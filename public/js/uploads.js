// Pictures picked from the phone, kept in IndexedDB on this device.
// Ids look like "up:<time>-<random>" so they can't clash with built-in ones.

const DB = 'littlefishes', STORE = 'uploads', MAX_SIDE = 1600;

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const result = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(result?.result ?? result);
    t.onerror = () => reject(t.error);
  });
}

export const isUploadId = id => typeof id === 'string' && id.startsWith('up:');

/** Decode, shrink to <= 1600 px, store. Throws Error('decode') if the browser can't open it. */
export async function saveUpload(kind, file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('decode'); }
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const blob = await new Promise(r => canvas.toBlob(r, 'image/webp', 0.9));
  if (!blob) throw new Error('decode');
  const id = `up:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const name = (file.name || 'My picture').replace(/\.[^.]+$/, '').slice(0, 40);
  await tx('readwrite', s => s.put({ id, kind, name, blob, w, h }));
  return { id, name };
}

export async function listUploads(kind) {
  const all = await tx('readonly', s => s.getAll());
  return all.filter(u => u.kind === kind).map(u => ({ id: u.id, name: u.name, blob: u.blob }));
}

export async function getUploadImage(id) {
  const rec = await tx('readonly', s => s.get(id));
  if (!rec) throw new Error(`missing upload ${id}`);
  const url = URL.createObjectURL(rec.blob);
  const img = new Image();
  await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
  return img;
}

export async function deleteUpload(id) {
  await tx('readwrite', s => s.delete(id));
}
