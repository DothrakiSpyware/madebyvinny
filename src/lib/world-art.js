// Reads the world's artwork from src/world/ — one SVG file per piece, one folder per layer —
// and turns each file into a snippet that can sit inside its layer of the scene.
//
// What happens to each file:
//  • its artboard (viewBox) is mapped onto the 1920×1080 world, so a piece lands where you drew it
//  • layer / object names (the id attributes your drawing app writes) become classes like
//    "w-smoke" or "w-hit", which is what the site's animations and click areas look for
//  • ids and style classes are prefixed with the file name, so two files can't clash
import { optimize } from 'svgo';
import layers from '../world/layers.json';

const W = 1920;
const H = 1080;

// every SVG under src/world, as text, at build time
const files = import.meta.glob('../world/**/*.svg', { query: '?raw', import: 'default', eager: true });

/** "10-cabin.svg" → "cabin" */
export const nameOf = (file) =>
  file
    .split('/')
    .pop()
    .replace(/\.svg$/i, '')
    .replace(/^\d+[-_ ]+/, '')
    .toLowerCase();

/** Illustrator writes "drift-a" as "drift_x2D_a" and adds "_2_" to repeated names; undo that */
const tokens = (id) =>
  id
    .replace(/_x([0-9a-f]{2})_/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .toLowerCase()
    .split(/[\s_,]+/)
    .map((t) => t.replace(/[^a-z0-9-]/g, ''))
    .filter((t) => t && !/^\d+$/.test(t));

const walk = (node, fn) => {
  for (const c of node.children || []) {
    if (c.type === 'element') fn(c);
    walk(c, fn);
  }
};

function prepare(svg, file) {
  const prefix = 'art-' + file.replace(/^.*\/world\//, '').replace(/\.svg$/i, '').replace(/[^a-zA-Z0-9]+/g, '-');
  const named = {
    name: 'layerNamesToClasses',
    fn: (root) => {
      // ids that something points at (gradients, clip paths, masks…) have to stay ids
      const refs = new Set();
      walk(root, (el) => {
        for (const v of Object.values(el.attributes)) for (const m of String(v).matchAll(/url\(\s*['"]?#([^'")\s]+)|^#(.+)$/g)) refs.add(m[1] || m[2]);
        if (el.name === 'style') for (const c of el.children) for (const m of String(c.value || '').matchAll(/url\(\s*['"]?#([^'")\s]+)/g)) refs.add(m[1]);
      });
      walk(root, (el) => {
        const id = el.attributes.id;
        if (!id) return;
        const own = id.startsWith(`${prefix}__`) ? id.slice(prefix.length + 2) : id;
        const cls = tokens(own).map((t) => `w-${t}`);
        if (cls.length) el.attributes.class = [el.attributes.class, ...cls].filter(Boolean).join(' ');
        if (!refs.has(id)) delete el.attributes.id;
      });
      return {};
    },
  };
  const { data } = optimize(svg, {
    multipass: false,
    plugins: [
      'removeDoctype',
      'removeXMLProcInst',
      'removeComments',
      'removeMetadata',
      'removeEditorsNSData',
      'removeTitle',
      'removeDesc',
      { name: 'prefixIds', params: { prefix, delim: '__' } },
      named,
    ],
  });
  const open = data.match(/^<svg\b[^>]*>/)?.[0] || '';
  const inner = data.slice(open.length).replace(/<\/svg>\s*$/, '');
  const attr = (n) => open.match(new RegExp(`\\s${n}="([^"]*)"`))?.[1];
  let [x, y, w, h] = (attr('viewBox') || '').split(/[\s,]+/).map(Number);
  if (![x, y, w, h].every(Number.isFinite)) [x, y, w, h] = [0, 0, parseFloat(attr('width')) || W, parseFloat(attr('height')) || H];
  const fit = Math.abs(x) > 0.01 || Math.abs(y) > 0.01 || Math.abs(w - W) > 0.5 || Math.abs(h - H) > 0.5;
  return fit ? `<g transform="scale(${W / w} ${H / h}) translate(${-x} ${-y})">${inner}</g>` : inner;
}

/** [{ folder, depth, aboveShade, pieces: [{ name, file, svg }] }] in drawing order */
let cache;
export function getWorldArt() {
  return (cache ??= layers.map((l) => ({
    ...l,
    pieces: Object.keys(files)
      .filter((f) => f.split('/').at(-2) === l.folder)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .map((f) => {
        try {
          return { name: nameOf(f), file: f.replace(/^.*\/world\//, ''), svg: prepare(files[f], f) };
        } catch (e) {
          console.warn(`\n[world] SKIPPED ${f.replace(/^.*\/world\//, 'src/world/')} — it isn't a readable SVG (${e.message}). The rest of the world still builds.`);
          return null;
        }
      })
      .filter(Boolean),
  })));
}
