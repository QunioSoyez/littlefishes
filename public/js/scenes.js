// Built-in backgrounds and foregrounds.
// floorY = where the sand line is, as a fraction of the image height
// (crawlers walk on it, pellets settle on it).

export const DEFAULT_FLOOR_Y = 0.85; // used for pictures picked from the phone

export const BACKGROUNDS = [
  { id: 'reef', name: 'Reef', src: 'assets/backgrounds/reef.webp',
    thumb: 'assets/backgrounds/thumbs/reef.webp', floorY: 0.87 },
];

export const FOREGROUNDS = [
  { id: 'reef-coral', name: 'Reef coral', src: 'assets/foregrounds/reef-coral.webp',
    thumb: 'assets/foregrounds/thumbs/reef-coral.webp' },
];

export const findBackground = id => BACKGROUNDS.find(b => b.id === id) ?? null;
export const findForeground = id => FOREGROUNDS.find(f => f.id === id) ?? null;
