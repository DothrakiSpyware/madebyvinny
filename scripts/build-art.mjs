// Turns the art in public/art/ into WebP pictures the site can move around smoothly.
// Runs before every build (and before `npm run dev`).
//
// For every piece in src/scene.config.ts it:
//   1. finds the file by its name, whatever the extension (.png, .webp, .jpg or .svg)
//   2. renders it at `res` × the size it's drawn (2× by default) as a WebP in public/_art/
//   3. records its size in src/data/art-manifest.json for the page to use
// A missing or broken file is reported and skipped; the rest of the site still builds.
// Unchanged files are not re-rendered.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { pieces } from '../src/scene.config.ts';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ART = path.join(ROOT, 'public/art');
const OUT = path.join(ROOT, 'public/_art');
const MANIFEST = path.join(ROOT, 'src/data/art-manifest.json');
// If two files share a name, this one wins (a new PNG/WebP beats an old placeholder SVG).
const EXT = ['.png', '.webp', '.jpg', '.jpeg', '.svg'];
const MAX = 4096; // longest side of any rendered picture

const INTRO = [
  { file: 'intro/box-flap-left', w: 960, h: 1080, res: 1.5 },
  { file: 'intro/box-flap-right', w: 960, h: 1080, res: 1.5 },
  { file: 'intro/box-tear-strip', w: 1920, res: 1.5 },
  { file: 'intro/box-tab', w: 72, res: 3 },
];

const old = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {};
const manifest = {};

function find(file) {
  const dir = path.join(ART, path.dirname(file));
  const base = path.basename(file).toLowerCase();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => {
      const ext = path.extname(f).toLowerCase();
      return EXT.includes(ext) && path.basename(f, path.extname(f)).toLowerCase() === base;
    })
    .sort((a, b) => EXT.indexOf(path.extname(a).toLowerCase()) - EXT.indexOf(path.extname(b).toLowerCase()))
    .map((f) => path.join(dir, f));
}

async function render(p) {
  const found = find(p.file);
  if (!found.length) return console.warn(`[art] MISSING public/art/${p.file} (.png, .webp, .jpg or .svg) — that piece is left out.`);
  if (found.length > 1) console.warn(`[art] public/art/${p.file}: found ${found.map((f) => path.basename(f)).join(' + ')}; using ${path.basename(found[0])}.`);
  const src = found[0];
  const buf = fs.readFileSync(src);
  const isSvg = src.toLowerCase().endsWith('.svg');
  const res = p.res || (p.w * (p.h || p.w) < 120000 ? 3 : 2);
  const hash = crypto.createHash('sha1').update(buf).update(JSON.stringify([p.w, p.h, res])).digest('hex').slice(0, 10);
  const outRel = `${p.file}.webp`;
  const out = path.join(OUT, outRel);
  if (old[p.file]?.hash === hash && fs.existsSync(out)) return (manifest[p.file] = old[p.file]);

  // the image's own shape decides the height unless the config sets one
  let meta = await sharp(buf).metadata();
  const aspect = (meta.height || 1) / (meta.width || 1);
  const w = Math.min(MAX, Math.round(p.w * res));
  const h = Math.min(MAX, Math.round((p.h || p.w * aspect) * res));
  let img = isSvg ? sharp(buf, { density: Math.min(2400, Math.max(72, (72 * w) / (meta.width || w))) }) : sharp(buf);
  img = img.rotate().resize(w, h, { fit: p.h ? 'fill' : 'inside', withoutEnlargement: !isSvg });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const info = await img.webp({ quality: 86, alphaQuality: 90, effort: 5 }).toFile(out);
  manifest[p.file] = { src: `/_art/${outRel}?v=${hash}`, aspect: +aspect.toFixed(5), px: [info.width, info.height], from: path.relative(ROOT, src), hash };
  console.log(`[art] ${path.relative(ART, src)} → ${info.width}×${info.height}`);
}

const all = [...pieces, ...INTRO];
const seen = new Set();
for (const p of all) {
  const key = `${p.file}|${p.w}|${p.h}|${p.res}`;
  if (seen.has(key) || manifest[p.file]) continue;
  seen.add(key);
  try {
    await render(p);
  } catch (e) {
    console.warn(`[art] COULDN'T READ public/art/${p.file}: ${e.message} — that piece is left out.`);
  }
}
fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1) + '\n');
console.log(`[art] ${Object.keys(manifest).length} pictures ready`);
