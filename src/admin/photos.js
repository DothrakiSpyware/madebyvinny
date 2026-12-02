// Turns any photo you pick (JPG, PNG, iPhone HEIC…) into a web-friendly JPG in the browser,
// and keeps its date + rough location (the JPG itself carries no hidden location data).
import exifr from 'exifr';

const MAX_EDGE = 2400;

const isHeic = (file) => /\.(heic|heif)$/i.test(file.name) || /image\/hei[cf]/i.test(file.type);

async function decode(file) {
  if (!isHeic(file)) return createImageBitmap(file);
  try {
    return await createImageBitmap(file); // Safari can read HEIC natively
  } catch {
    const { heicTo } = await import('heic-to'); // loaded only when needed (~1 MB)
    const jpg = await heicTo({ blob: file, type: 'image/jpeg', quality: 0.95 });
    return createImageBitmap(jpg);
  }
}

export async function processPhoto(file) {
  const exif = await exifr
    .parse(file, { gps: true, pick: ['DateTimeOriginal', 'CreateDate', 'GPSLatitude', 'GPSLongitude', 'GPSLatitudeRef', 'GPSLongitudeRef'] })
    .catch(() => null);

  const bmp = await decode(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));

  const taken = exif?.DateTimeOriginal || exif?.CreateDate;
  const meta = {};
  if (taken instanceof Date && !isNaN(taken)) meta.taken = taken.toISOString();
  if (typeof exif?.latitude === 'number' && typeof exif?.longitude === 'number') {
    // ~100 m precision — enough for "where", never an exact spot.
    meta.lat = +exif.latitude.toFixed(3);
    meta.lon = +exif.longitude.toFixed(3);
  }

  const base =
    file.name
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'photo';

  return { blob, url: URL.createObjectURL(blob), name: `${base}.jpg`, meta };
}

export const slugify = (s) =>
  String(s)
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Same rules as the site: optional "# Title" first line, optional date line, then the note. */
export function parseNote(raw = '') {
  const lines = raw.replace(/\r/g, '').split('\n');
  let i = 0;
  let title = '';
  let date = '';
  while (i < lines.length && !lines[i].trim()) i++;
  if (lines[i]?.startsWith('# ')) title = lines[i++].slice(2).trim();
  while (i < lines.length && !lines[i].trim()) i++;
  const d = lines[i]?.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$|^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (d) {
    date = d[1]
      ? `${d[1]}-${d[2].padStart(2, '0')}-${d[3].padStart(2, '0')}`
      : `${d[6].length === 2 ? '20' + d[6] : d[6]}-${d[4].padStart(2, '0')}-${d[5].padStart(2, '0')}`;
    i++;
  }
  return { title, date, body: lines.slice(i).join('\n').trim() };
}

export function buildNote({ title, date, body }) {
  const out = [];
  if (title.trim()) out.push(`# ${title.trim()}`);
  if (date) {
    const [y, m, d] = date.split('-');
    out.push(`${m}-${d}-${y}`);
  }
  if (body.trim()) out.push((out.length ? '\n' : '') + body.trim());
  return out.length ? out.join('\n') + '\n' : '';
}
