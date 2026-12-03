// After the build: delete full-size original photos that no page uses. The site only shows
// resized WebP copies, so this roughly halves the size of what gets published
// (GitHub Pages allows 1 GB in total).
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../dist');
const ASSETS = path.join(DIST, '_astro');
if (!fs.existsSync(ASSETS)) process.exit(0);

const texts = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(html|css|js|json|xml|txt|webmanifest)$/.test(e.name)) texts.push(fs.readFileSync(p, 'utf8'));
  }
};
walk(DIST);
const all = texts.join('\n');
let n = 0;
let bytes = 0;
for (const f of fs.readdirSync(ASSETS)) {
  if (!/\.(jpe?g|png|gif|heic|heif|tiff?)$/i.test(f) || all.includes(f)) continue;
  bytes += fs.statSync(path.join(ASSETS, f)).size;
  fs.unlinkSync(path.join(ASSETS, f));
  n++;
}
console.log(`[prune] removed ${n} unused original photo${n === 1 ? '' : 's'} (${(bytes / 1048576).toFixed(1)} MB)`);
