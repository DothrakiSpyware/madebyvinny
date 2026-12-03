// Joins src/scene.config.ts (where things go) with the rendered art (src/data/art-manifest.json,
// made by scripts/build-art.mjs) into what the page draws.
import { layers, pieces, objects, intro } from '../scene.config.ts';
import manifest from '../data/art-manifest.json';
import { u } from './url.js';

const W = 1920;
const H = 1080;

/** A piece with its final box on the world and the picture to show. null if its art is missing. */
const resolve = (p) => {
  const art = manifest[p.file];
  if (!art) return null;
  const h = p.h ?? Math.round(p.w * art.aspect);
  return { ...p, h, src: u(art.src) };
};

export function getScene(zones = []) {
  const placed = pieces.map(resolve).filter(Boolean);
  const byId = Object.fromEntries(placed.map((p) => [p.id, p]));
  const depthOf = Object.fromEntries(layers.map((l) => [l.id, l.depth]));

  // which hobby lives at which object (from site.json, edited in the editor)
  const objs = Object.entries(objects)
    .map(([name, o]) => {
      const p = byId[o.piece];
      if (!p) return null;
      const [hx, hy, hw, hh] = o.hit || [p.x, p.y, p.w, p.h];
      const zone = zones.find((z) => z.object === name);
      return {
        name,
        ...o,
        zone,
        hit: [hx, hy, hw, hh],
        // where the camera aims, on the object's own layer
        focus: { x: hx + hw / 2, y: hy + hh / 2, z: o.zoom || 2.5, d: depthOf[p.layer] ?? 1 },
        state: o.locked ? 'locked' : !zone ? 'prop' : zone.status === 'live' ? 'live' : 'soon',
      };
    })
    .filter(Boolean);
  const objOfPiece = Object.fromEntries(objs.map((o) => [o.piece, o]));

  const below = layers.map((l) => ({ ...l, pieces: placed.filter((p) => p.layer === l.id && !p.glow).map((p) => ({ ...p, obj: objOfPiece[p.id] })) }));
  const above = layers
    .map((l) => ({ ...l, pieces: placed.filter((p) => p.layer === l.id && p.glow) }))
    .filter((l) => l.pieces.length);

  // big pictures to fetch first (sky, mountains, ground, cabin…)
  const preload = placed.filter((p) => p.w * p.h > 150000 && (!p.tod || p.tod.length === 3)).map((p) => p.src);
  const introArt = Object.fromEntries(
    ['box-flap-left', 'box-flap-right', 'box-tear-strip', 'box-tab'].map((n) => [n, manifest[`intro/${n}`] ? u(manifest[`intro/${n}`].src) : null]),
  );

  return { W, H, below, above, objects: objs, preload, intro: { ...intro, art: introArt } };
}

/** Names a hobby can be placed at (for the editor), with their labels */
export const objectChoices = () =>
  Object.entries(objects)
    .filter(([, o]) => !o.locked)
    .map(([name, o]) => [name, o.label || name]);
