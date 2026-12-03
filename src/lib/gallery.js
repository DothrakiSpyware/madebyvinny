// Loads photo "stacks" from src/content/gallery.
//
// Folder layout:
//   src/content/gallery/<hobby>/<sub-tab>/<stack-folder>/photo1.jpg ...
//   src/content/gallery/<hobby>/<stack-folder>/...        (hobbies with no sub-tabs, e.g. soccer)
//
// A stack folder only NEEDS photos. Optional extras:
//   note.md      — free-writing note (see README)
//   photos.json  — written by /admin: photo order, date/location for each photo,
//                  and "facts" (the filter values for the zone, e.g. { "difficulty": "Hard" })
// HEIC photos are converted to JPG into heic-cache/ by scripts/convert-heic.mjs.
import fs from 'node:fs';
import path from 'node:path';
import exifr from 'exifr';
import { marked } from 'marked';
import { categories } from '../data/site.js';
import { u } from './url.js';

const ROOT = '/src/content/gallery/';

const HEIC_ROOT = '/heic-cache/gallery/';

const imageModules = {
  ...import.meta.glob('/src/content/gallery/**/*.{jpg,jpeg,png,webp,avif,gif,JPG,JPEG,PNG,WEBP,AVIF,GIF}', {
    eager: true,
    import: 'default',
  }),
  ...import.meta.glob('/heic-cache/gallery/**/*.jpg', { eager: true, import: 'default' }),
};
const sidecars = import.meta.glob(['/src/content/gallery/**/photos.json', '/heic-cache/gallery/**/*.jpg.json'], {
  eager: true,
  import: 'default',
});
const noteModules = import.meta.glob('/src/content/gallery/**/note.{md,txt}', {
  eager: true,
  query: '?raw',
  import: 'default',
});

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Try to read a date out of free text: 2026-11-30, 11-30-2026, 11/30/26, Nov 30 2026, November 30, 2026 */
export function parseLooseDate(text) {
  if (!text) return null;
  const s = String(text).trim();
  let m;
  if ((m = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return mk(+m[1], +m[2], +m[3]);
  if ((m = s.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) {
    const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    return mk(y, +m[1], +m[2]);
  }
  if ((m = s.match(/([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/i))) {
    const mi = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    if (mi >= 0) return mk(+m[3], mi + 1, +m[2]);
  }
  return null;
}
function mk(y, mo, d) {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return new Date(Date.UTC(y, mo - 1, d, 12));
}

export const formatDate = (d) =>
  d
    ? `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}-${d.getUTCFullYear()}`
    : '';

const prettify = (s) =>
  s
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * A note is just free writing. Two optional conveniences:
 *   - a first line starting with "# " becomes the stack title
 *   - a line that is only a date (e.g. 11-30-2026) becomes the stack date
 * Everything else is shown as the description (Markdown works).
 */
function parseNote(raw) {
  const lines = String(raw).replace(/\r/g, '').split('\n');
  let title = null;
  let date = null;
  let i = 0;
  while (i < lines.length && !lines[i].trim()) i++;
  if (lines[i]?.startsWith('# ')) {
    title = lines[i].slice(2).trim();
    i++;
  }
  while (i < lines.length && !lines[i].trim()) i++;
  const maybeDate = lines[i]?.trim();
  if (maybeDate && maybeDate.length <= 24 && parseLooseDate(maybeDate) && !/[a-z]{10,}/i.test(maybeDate)) {
    date = parseLooseDate(maybeDate);
    i++;
  }
  const body = lines.slice(i).join('\n').trim();
  // first real paragraph, as plain text, for list rows
  const summary = (body.split(/\n\s*\n/).find((p) => !/^\*\*[^*]+\*\*$/.test(p.trim())) || '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return { title, date, html: body ? marked.parse(body) : '', summary };
}

async function readExif(key) {
  try {
    const buf = fs.readFileSync(path.join(process.cwd(), key));
    const data = await exifr.parse(buf, { gps: true, tiff: true, exif: true, pick: ['DateTimeOriginal', 'CreateDate', 'latitude', 'longitude', 'GPSLatitude', 'GPSLongitude', 'GPSLatitudeRef', 'GPSLongitudeRef'] });
    if (!data) return {};
    const taken = data.DateTimeOriginal || data.CreateDate || null;
    const hasGps = typeof data.latitude === 'number' && typeof data.longitude === 'number';
    return {
      taken: taken instanceof Date ? taken : null,
      // Rounded to ~100m so we never publish an exact spot.
      gps: hasGps ? { lat: +data.latitude.toFixed(3), lon: +data.longitude.toFixed(3) } : null,
    };
  } catch {
    return {};
  }
}

const toDate = (v) => (v ? new Date(v) : null);
const toGps = (m) => (m && typeof m.lat === 'number' && typeof m.lon === 'number' ? { lat: +m.lat.toFixed(3), lon: +m.lon.toFixed(3) } : null);

let cache;

/** @returns {Promise<Array<Stack>>} all stacks, newest first */
export function getAllStacks() {
  cache ??= build();
  return cache;
}

async function build() {
  const groups = new Map();

  for (const [key, img] of Object.entries(imageModules)) {
    const fromHeic = key.startsWith(HEIC_ROOT);
    const parts = key.slice((fromHeic ? HEIC_ROOT : ROOT).length).split('/');
    const file = parts.pop();
    const cat = categories.find((c) => c.slug === parts[0]);
    if (!cat || cat.type !== 'photos') continue;
    const hasSubs = cat.subs.length > 0;
    // hobby/sub/stack  or  hobby/stack
    if (hasSubs ? parts.length !== 3 : parts.length !== 2) continue;
    const sub = hasSubs ? parts[1] : null;
    if (hasSubs && !cat.subs.some((s) => s.slug === sub)) continue;
    const folder = parts.at(-1);
    const dir = ROOT + parts.join('/');
    if (!groups.has(dir)) groups.set(dir, { category: cat.slug, sub, folder, dir, files: [] });
    groups.get(dir).files.push({ key, file, img, fromHeic });
  }

  const stacks = [];
  for (const g of groups.values()) {
    const side = sidecars[`${g.dir}/photos.json`] || {};
    const order = side.order || [];
    const rank = (f) => (order.indexOf(f) === -1 ? Infinity : order.indexOf(f));
    g.files.sort((a, b) => rank(a.file) - rank(b.file) || a.file.localeCompare(b.file, undefined, { numeric: true }));
    const photos = await Promise.all(
      g.files.map(async ({ key, file, img, fromHeic }) => {
        const meta = fromHeic ? sidecars[`${key}.json`] : side.photos?.[file];
        const exif = fromHeic ? {} : await readExif(key);
        return { file, img, taken: exif.taken ?? toDate(meta?.taken), gps: exif.gps ?? toGps(meta) };
      }),
    );

    const noteRaw = noteModules[`${g.dir}/note.md`] ?? noteModules[`${g.dir}/note.txt`];
    const note = noteRaw ? parseNote(noteRaw) : { title: null, date: null, html: '', summary: '' };

    const folderDate = parseLooseDate(g.folder);
    const folderTitle = prettify(
      g.folder.replace(/(\d{4}[-_.]\d{1,2}[-_.]\d{1,2})|(\d{1,2}[-_.]\d{1,2}[-_.]\d{2,4})/g, ''),
    );
    const exifDates = photos.map((p) => p.taken).filter(Boolean).sort((a, b) => a - b);
    const date = note.date ?? folderDate ?? exifDates[0] ?? null;

    const gps = photos.map((p) => p.gps).filter(Boolean);
    let slug = g.folder.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    // URLs are /<zone>/<entry>/, so two tabs can't share an entry name
    if (stacks.some((s) => s.category === g.category && s.slug === slug)) slug += `-${g.sub}`;
    const facts = {};
    for (const [k, v] of Object.entries(side.facts || {})) if (v != null && String(v).trim()) facts[k] = String(v).trim();
    stacks.push({
      id: g.folder,
      slug,
      facts,
      summary: note.summary,
      year: date ? date.getUTCFullYear() : null,
      category: g.category,
      sub: g.sub,
      title: note.title || folderTitle || 'Untitled',
      date,
      dateLabel: formatDate(date),
      html: note.html,
      photos,
      cover: photos[0],
      gps,
    });
  }

  return stacks.sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));
}

export const stackUrl = (s) => u(`/${s.category}/${s.slug}/`);

/** OpenStreetMap embed covering every geotagged photo in a stack. */
export function mapEmbed(points) {
  if (!points.length) return null;
  const lats = points.map((p) => p.lat);
  const lons = points.map((p) => p.lon);
  const pad = 0.02;
  const bbox = [Math.min(...lons) - pad, Math.min(...lats) - pad, Math.max(...lons) + pad, Math.max(...lats) + pad].join(',');
  const c = points[0];
  return {
    embed: `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${c.lat},${c.lon}`,
    link: `https://www.openstreetmap.org/?mlat=${c.lat}&mlon=${c.lon}#map=13/${c.lat}/${c.lon}`,
  };
}
export const pointLink = (p) => `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=14/${p.lat}/${p.lon}`;
