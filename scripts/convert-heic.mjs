// Converts iPhone HEIC/HEIF photos in src/content/gallery to JPG before the site builds,
// so you can drop HEIC files straight into the repo (e.g. via GitHub's upload button).
// Output goes to heic-cache/ (not committed). The site reads it as if the JPG were in place.
// Photos uploaded through /admin are already converted in the browser and skip this.
import fs from 'node:fs';
import path from 'node:path';
import convert from 'heic-convert';
import exifr from 'exifr';

const SRC = 'src/content/gallery';
const OUT = 'heic-cache/gallery';

const walk = (dir) =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]))
    : [];

const heics = walk(SRC).filter((f) => /\.(heic|heif)$/i.test(f));
const wanted = new Set();
let converted = 0;

for (const file of heics) {
  const rel = path.relative(SRC, file);
  const out = path.join(OUT, rel.replace(/\.(heic|heif)$/i, '.jpg'));
  const metaFile = out + '.json';
  wanted.add(out).add(metaFile);
  if (fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(file).mtimeMs) continue;

  fs.mkdirSync(path.dirname(out), { recursive: true });
  const input = fs.readFileSync(file);
  const jpg = await convert({ buffer: input, format: 'JPEG', quality: 0.88 });
  fs.writeFileSync(out, Buffer.from(jpg));
  // JPG conversion drops the photo's date/location, so keep them next to it.
  const m = await exifr.parse(input, { gps: true, pick: ['DateTimeOriginal', 'CreateDate', 'GPSLatitude', 'GPSLongitude', 'GPSLatitudeRef', 'GPSLongitudeRef'] }).catch(() => null);
  fs.writeFileSync(
    metaFile,
    JSON.stringify({
      taken: m?.DateTimeOriginal || m?.CreateDate || null,
      lat: typeof m?.latitude === 'number' ? +m.latitude.toFixed(3) : null,
      lon: typeof m?.longitude === 'number' ? +m.longitude.toFixed(3) : null,
    }),
  );
  converted++;
}

// Remove converted files whose HEIC was deleted.
for (const f of walk(OUT)) if (!wanted.has(f)) fs.rmSync(f);

if (heics.length) console.log(`[heic] ${heics.length} HEIC photo(s), ${converted} newly converted`);
