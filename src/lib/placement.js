// Moving, resizing and hiding pieces of the world from the editor (Scene layout).
// Saved in site.json → world.items, keyed by art file:
//   { "5-ground/radio.svg": { "x": 40, "y": -10, "scale": 1.2, "ox": 1425, "oy": 1070, "hidden": false } }
// x / y: how far it moved, in world pixels (the world is 1920 × 1080)
// scale: its size (1 = as drawn), grown from (ox, oy): the bottom middle of the drawing
// Used by the site (Scene.astro, world.js) and by the editor, so both place things the same way.

// Glows drawn in their own files that should move with their object (by art name)
export const LINKS = {
  'radio-dial': 'radio',
  'grill-fire': 'grill',
  'workbench-screen': 'workbench',
  bulbs: 'string-lights',
};

/** pieces: [{ file, name }] → { file: the file whose settings it follows } */
export function leaders(pieces) {
  const byName = Object.fromEntries(pieces.map((p) => [p.name, p.file]));
  return Object.fromEntries(pieces.map((p) => [p.file, (LINKS[p.name] && byName[LINKS[p.name]]) || p.file]));
}

/** the settings that apply to each file (a glow gets its object's) */
export function resolve(items = {}, pieces) {
  const lead = leaders(pieces);
  return Object.fromEntries(pieces.map((p) => [p.file, items[lead[p.file]] || {}]));
}

export const isMoved = (it) => !!it && (!!+it.x || !!+it.y || (+(it.scale ?? 1) || 1) !== 1);

/** numbers for a move: [x, y, scale, ox, oy] */
export function nums(it = {}) {
  return [+it.x || 0, +it.y || 0, +(it.scale ?? 1) || 1, +it.ox || 0, +it.oy || 0];
}

/** an SVG transform attribute for the move */
export function transformOf(it) {
  const [x, y, k, ox, oy] = nums(it);
  const r = (n) => Math.round(n * 100) / 100;
  if (k === 1) return `translate(${r(x)} ${r(y)})`;
  return `translate(${r(x + ox * (1 - k))} ${r(y + oy * (1 - k))}) scale(${r(k)})`;
}
