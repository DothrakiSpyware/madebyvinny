// ─────────────────────────────────────────────────────────────────────────────
//  THE SCENE — where every piece of art sits, how big it is, and what it does.
//
//  The art itself lives in public/art/ (see ART-README.md). This file only says
//  where to put it. Edit numbers, save, and the site rebuilds with the change.
//
//  The world is a 1920 × 1080 canvas. x / y are the TOP-LEFT corner of a piece
//  on that canvas, in pixels (0,0 is the top-left of the world). w is how wide
//  the piece is drawn; its height follows your image's shape automatically
//  (set h too if you want to squash or stretch it).
//
//  Plain values only (numbers, 'text', true/false) so it stays easy to edit.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * LAYERS — back to front. "depth" is how much a layer moves with the camera:
 * 0 = stays put (very far away), 1 = moves fully (right at your feet).
 * That difference is what makes the world feel 3-D when the camera moves.
 */
export const layers = [
  { id: 'sky', depth: 0.03 },
  { id: 'far', depth: 0.12 }, //  distant mountains
  { id: 'near', depth: 0.25 }, // closer mountains (Hikes & Climbs)
  { id: 'lake', depth: 0.4 },
  { id: 'mid', depth: 0.6 }, //   the cabin and its patch of ground
  { id: 'yard', depth: 1 }, //    the foreground yard and the things in it
];

/**
 * PIECES — every picture in the world, drawn in this order (later = on top).
 *
 *   id      a name for the piece (zones below point at these)
 *   file    the art file in public/art/, WITHOUT the extension (.svg/.png/.webp/.jpg are found automatically)
 *   layer   one of the layer ids above
 *   x, y    top-left corner on the 1920 × 1080 world
 *   w       width it's drawn at (h is optional: height follows the image's shape)
 *
 * Optional:
 *   anim    a gentle loop: 'drift-a' | 'drift-b' | 'drift-c' (clouds), 'smoke', 'roll' (the ball),
 *           'shimmer' (water), 'flicker' (glows), 'bob'
 *   tod     only show at these times of day: ['day'], ['dusk', 'night'] …  (Stamford time)
 *   glow    true = stays bright at night (lights, screens, fire). It's drawn above the night shade.
 *   res     sharpness multiplier for the picture the site makes from your file (default: 2,
 *           or 3 for small things you zoom close to). Higher = sharper but heavier.
 *   count   for 'smoke': how many puffs
 *   link    makes the piece a plain link (used by the secret editor cloud)
 */
export const pieces = [
  // ── sky: three skies crossfade with the time of day ──
  { id: 'sky-day', file: 'sky/sky-day', layer: 'sky', x: 0, y: 0, w: 1920, h: 1080, tod: ['day'] },
  { id: 'sky-dusk', file: 'sky/sky-dusk', layer: 'sky', x: 0, y: 0, w: 1920, h: 1080, tod: ['dusk'] },
  { id: 'sky-night', file: 'sky/sky-night', layer: 'sky', x: 0, y: 0, w: 1920, h: 1080, tod: ['night'] },
  { id: 'sun', file: 'sky/sun', layer: 'sky', x: 1420, y: 120, w: 220, tod: ['day', 'dusk'] },
  { id: 'moon', file: 'sky/moon', layer: 'sky', x: 1440, y: 110, w: 160, tod: ['night'] },
  { id: 'cloud-1', file: 'sky/cloud-1', layer: 'sky', x: 160, y: 130, w: 320, anim: 'drift-a' },
  { id: 'cloud-2', file: 'sky/cloud-2', layer: 'sky', x: 720, y: 70, w: 240, anim: 'drift-b' },
  { id: 'cloud-3', file: 'sky/cloud-3', layer: 'sky', x: 1020, y: 230, w: 360, anim: 'drift-a' },
  // the secret way into the editor: a small cloud just above the sun
  { id: 'cloud-key', file: 'sky/cloud-key', layer: 'sky', x: 1470, y: 60, w: 150, anim: 'drift-c', link: '/admin/' },

  // ── mountains ──
  { id: 'mountain-far', file: 'mountains/mountain-far', layer: 'far', x: 0, y: 250, w: 1920, h: 380 },
  { id: 'mountain-near', file: 'mountains/mountain-near', layer: 'near', x: 0, y: 270, w: 1920, h: 400 },

  // ── the lake behind the cabin ──
  { id: 'lake', file: 'water/lake', layer: 'lake', x: 0, y: 600, w: 1920, h: 100 },
  { id: 'shimmer', file: 'water/shimmer', layer: 'lake', x: 0, y: 600, w: 1920, h: 100, anim: 'shimmer' },

  // ── middle distance: the cabin, with the kayak leaning on it ──
  { id: 'ground-mid', file: 'ground/ground-mid', layer: 'mid', x: 0, y: 640, w: 1920, h: 240 },
  { id: 'cabin', file: 'cabin/cabin', layer: 'mid', x: 700, y: 470, w: 360 },
  { id: 'cabin-glow', file: 'cabin/cabin-windows-glow', layer: 'mid', x: 700, y: 470, w: 360, glow: true, tod: ['dusk', 'night'] },
  { id: 'kayak', file: 'objects/kayak', layer: 'mid', x: 1046, y: 568, w: 90 },

  // ── the yard (foreground) ──
  { id: 'ground-near', file: 'ground/ground-near', layer: 'yard', x: 0, y: 770, w: 1920, h: 320 },
  { id: 'easel', file: 'objects/easel', layer: 'yard', x: 190, y: 760, w: 180 },
  { id: 'workbench', file: 'objects/workbench', layer: 'yard', x: 420, y: 820, w: 300 },
  { id: 'crt-glow', file: 'objects/crt-glow', layer: 'yard', x: 420, y: 820, w: 300, glow: true, anim: 'flicker' },
  { id: 'grill', file: 'objects/grill', layer: 'yard', x: 1110, y: 800, w: 180 },
  { id: 'grill-glow', file: 'objects/grill-glow', layer: 'yard', x: 1110, y: 800, w: 180, glow: true, anim: 'flicker' },
  { id: 'smoke', file: 'objects/smoke', layer: 'yard', x: 1236, y: 780, w: 46, anim: 'smoke', count: 4 },
  { id: 'ball', file: 'objects/ball', layer: 'yard', x: 720, y: 960, w: 56, anim: 'roll' },
  { id: 'radio', file: 'objects/radio', layer: 'yard', x: 1340, y: 860, w: 170 },
  { id: 'radio-glow', file: 'objects/radio-glow', layer: 'yard', x: 1340, y: 860, w: 170, glow: true, tod: ['dusk', 'night'] },
  { id: 'tv', file: 'objects/tv', layer: 'yard', x: 1530, y: 810, w: 210 },
  { id: 'tv-glow', file: 'objects/tv-glow', layer: 'yard', x: 1530, y: 810, w: 210, glow: true, anim: 'flicker' },
];

/**
 * OBJECTS YOU CAN CLICK — a hobby (in the editor's "World & zones") picks one of these names
 * as its spot in the world. Each one points at a piece above.
 *
 *   piece   which piece is the clickable thing
 *   zoom    how close the camera gets when you go in (1 = not at all, 3 = very close)
 *   hit     optional clickable rectangle [x, y, width, height] on the world, instead of the
 *           whole picture (the mountains use it so clicking empty sky doesn't count)
 *   locked  always "under construction" (shows `lockedMessage` from the editor)
 *   label   the name in the editor's list
 *
 * To merge the TV into the radio later: give the Music hobby the TV's tabs in the editor
 * (or the other way round) and set the spare hobby to "Not on the map". No code changes.
 */
export const objects = {
  mountains: { piece: 'mountain-near', zoom: 1.6, hit: [300, 330, 1300, 270], label: 'Mountains' },
  kayak: { piece: 'kayak', zoom: 2.4, hit: [1030, 560, 120, 220], label: 'Kayak (by the cabin)' },
  cabin: {
    piece: 'cabin',
    zoom: 2,
    locked: true,
    label: 'Cabin',
    // Reserved for later: the cabin's inside. When it's built, this becomes its own little scene
    // (layers + pieces + objects, same format as this file) that the camera steps into.
    interior: null,
  },
  workbench: { piece: 'workbench', zoom: 2.8, label: 'Workbench & CRT' },
  easel: { piece: 'easel', zoom: 2.8, label: 'Easel' },
  grill: { piece: 'grill', zoom: 2.8, label: 'Grill' },
  ball: { piece: 'ball', zoom: 2.4, hit: [700, 930, 410, 110], label: 'Soccer ball' },
  radio: { piece: 'radio', zoom: 3, label: 'Radio' },
  tv: { piece: 'tv', zoom: 2.8, label: 'TV' },
};

/**
 * THE INTRO — the cardboard box you tear open (once per visit, home page only).
 * Its art is in public/art/intro/ (box-flap-left, box-flap-right, box-tear-strip, box-tab).
 */
export const intro = {
  enabled: true,
  text: 'made by vinny', // printed on the box. Set to '' if your box art has its own lettering.
  hint: 'scroll to open', // printed lower down, same size. '' to hide.
  font: 'Courier Prime', // any Google Font name
  strip: 0.58, //           where the tear strip runs, from the top (0–1)
  scrollDistance: 900, //   how far you scroll to open it fully, in pixels (bigger = slower)
};
