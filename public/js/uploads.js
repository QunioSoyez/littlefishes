// Pictures picked from the phone, kept in IndexedDB on this device.
// Ids look like "up:<time>-<random>" so they can't clash with built-in ones.

const DB = 'littlefishes', STORE = 'uploads', MAX_SIDE = 1600, THUMB_SIDE = 320;

let dbPromise = null;
function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => { dbPromise = null; reject(req.error); };
    req.onblocked = () => { dbPromise = null; reject(new Error('blocked')); };
  });
  return dbPromise;
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const result = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(result?.result ?? result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error ?? new Error('abort')); // e.g. storage full
  });
}

export const isUploadId = id => typeof id === 'string' && id.startsWith('up:');

/** Decode a picture already shrunk to fit in `side` px (keeps memory down for big photos). */
async function decodeFitted(file, side) {
  // read the exact size first (an <img> load reads the header; it isn't drawn)
  const url = URL.createObjectURL(file);
  let nw, nh;
  try {
    const img = new Image();
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
    nw = img.naturalWidth; nh = img.naturalHeight;
  } finally { URL.revokeObjectURL(url); }
  if (!nw || !nh) throw new Error('decode');
  const aspect = nw / nh;
  const w = aspect >= 1 ? side : Math.round(side * aspect);
  const h = aspect >= 1 ? Math.round(side / aspect) : side;
  return createImageBitmap(file, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
}

function toBlob(bmp, side) {
  const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise(r => canvas.toBlob(r, 'image/webp', 0.9));
}

/** Decode, shrink to <= 1600 px, store with a small thumbnail.
 *  Throws Error('decode') if the browser can't open it, Error('save') if it can't be stored. */
export async function saveUpload(kind, file) {
  let bmp, blob, thumb;
  try {
    bmp = await decodeFitted(file, MAX_SIDE);
    blob = await toBlob(bmp, MAX_SIDE);
    thumb = await toBlob(bmp, THUMB_SIDE);
  } catch { throw new Error('decode'); }
  finally { bmp?.close?.(); }
  if (!blob || !thumb) throw new Error('decode');
  const id = `up:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const name = (file.name || 'My picture').replace(/\.[^.]+$/, '').slice(0, 40);
  try {
    await tx('readwrite', s => s.put({ id, kind, name, blob, thumb }));
  } catch { throw new Error('save'); }
  return { id, name };
}

/** Pictures of one kind, with a small thumbnail blob for the Scene panel. */
export async function listUploads(kind) {
  const all = await tx('readonly', s => s.getAll());
  return all.filter(u => u.kind === kind).map(u => ({ id: u.id, name: u.name, thumb: u.thumb ?? u.blob }));
}

export async function getUploadImage(id) {
  const rec = await tx('readonly', s => s.get(id));
  if (!rec) throw new Error(`missing upload ${id}`);
  const url = URL.createObjectURL(rec.blob);
  const img = new Image();
  try {
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
    await img.decode?.().catch(() => {});
  } finally {
    URL.revokeObjectURL(url); // the decoded picture stays usable for drawing
  }
  return img;
}

export async function deleteUpload(id) {
  await tx('readwrite', s => s.delete(id));
}
