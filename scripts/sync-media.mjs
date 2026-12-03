// Pulls the Media ratings from your Google Sheet into src/data/media.json before each build.
//
// The sheet link lives in src/data/site.json → site.mediaSheet (set it in the editor's
// Media ratings tab). The sheet must be shared "Anyone with the link → Viewer".
// It reads two tabs by name:
//   Total  — Type | Artist / By | Title | Rating | Date | Status | Photo | Note | Link (| Released, optional)
//   Tracks — Artist | Album | # | Track | Rating | Tag | Note
// Photo links are downloaded and resized into public/media-covers/.
// If anything goes wrong (no internet, sheet not shared…) the existing media.json is kept.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SITE = path.join(ROOT, 'src/data/site.json');
const OUT = path.join(ROOT, 'src/data/media.json');
const COVERS = path.join(ROOT, 'public/media-covers');

const TYPES = { album: 'albums', albums: 'albums', book: 'books', books: 'books', movie: 'movies', movies: 'movies', film: 'movies', tv: 'tv', show: 'tv', artist: 'music', music: 'music', art: 'art' };

export function sheetId(link) {
  return String(link || '').match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/)?.[1] || (/^[a-zA-Z0-9_-]{30,}$/.test(link) ? link : null);
}

/** RFC-4180 CSV → array of rows */
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') row.push(cell), (cell = '');
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell), rows.push(row), (row = []), (cell = '');
    } else cell += c;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  return rows.filter((r) => r.some((x) => x.trim()));
}

/** rows → objects keyed by simplified header names */
const table = (rows) => {
  const [head, ...body] = rows;
  const keys = head.map((h) => h.toLowerCase().replace(/[^a-z#]+/g, ' ').trim().split(' ')[0]);
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
};
const num = (v) => {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? Math.max(0, Math.min(10, n)) : undefined;
};
const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));

/** Turn the two tabs into the media.json shape the site uses */
export function build(totalRows, trackRows) {
  const out = { albums: [], music: [], art: [], books: [], movies: [], tv: [] };
  const tracks = trackRows ? table(trackRows) : [];
  for (const r of table(totalRows)) {
    const key = TYPES[(r.type || '').toLowerCase()];
    if (!key) continue;
    const title = r.title || (key === 'music' ? r.artist : '');
    if (!title) continue;
    const item = clean({ title, by: key === 'music' ? undefined : r.artist, rating: num(r.rating), date: r.date, released: r.released || r.release, status: r.status, note: r.note, link: r.link, photo: r.photo });
    if (key === 'albums') {
      const mine = tracks.filter(
        (t) => t.album && t.album.toLowerCase() === title.toLowerCase() && (!t.artist || !r.artist || t.artist.toLowerCase() === r.artist.toLowerCase()),
      );
      mine.sort((a, b) => (parseFloat(a['#']) || 999) - (parseFloat(b['#']) || 999));
      item.tracks = mine.map((t) => clean({ name: t.track, rating: num(t.rating), tag: t.tag, note: t.note })).filter((t) => t.name);
    }
    out[key].push(item);
  }
  return out;
}

const csvUrl = (id, tab) => `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(tab)}`;

/** Google Drive share links → a direct image link */
const directImage = (url) => {
  const id = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:.*&)?id=)([\w-]{20,})/)?.[1];
  return id ? `https://drive.google.com/uc?export=download&id=${id}` : url;
};

async function covers(data) {
  let sharp;
  try {
    sharp = (await import('sharp')).default;
  } catch {}
  fs.mkdirSync(COVERS, { recursive: true });
  for (const [key, list] of Object.entries(data))
    for (const it of list) {
      if (!it.photo || !/^https?:\/\//.test(it.photo)) continue;
      const name = `${key}-${slug(`${it.by || ''}-${it.title}`)}`.slice(0, 90);
      try {
        const res = await fetch(directImage(it.photo), { redirect: 'follow' });
        if (!res.ok || !/^image\//.test(res.headers.get('content-type') || '')) throw new Error(`HTTP ${res.status} ${res.headers.get('content-type')}`);
        const buf = Buffer.from(await res.arrayBuffer());
        if (sharp) await sharp(buf).rotate().resize(800, 800, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(COVERS, `${name}.webp`));
        else fs.writeFileSync(path.join(COVERS, `${name}.webp`), buf);
        it.photo = `/media-covers/${name}.webp`;
      } catch (e) {
        console.warn(`  photo for "${it.title}" skipped (${e.message}) — is it shared "Anyone with the link"?`);
        delete it.photo;
      }
    }
}

async function main() {
  const link = JSON.parse(fs.readFileSync(SITE, 'utf8')).site?.mediaSheet;
  const id = sheetId(link);
  if (!id) return console.log('[media] no Google Sheet linked — using src/data/media.json as is');
  try {
    const get = async (tab) => {
      const res = await fetch(csvUrl(id, tab));
      const text = await res.text();
      if (!res.ok || /^\s*</.test(text)) throw new Error(`couldn't read the "${tab}" tab (HTTP ${res.status}). Is the sheet shared "Anyone with the link"?`);
      return parseCsv(text);
    };
    const total = await get('Total');
    const trackRows = await get('Tracks').catch(() => null);
    const data = build(total, trackRows);
    const n = Object.values(data).reduce((a, l) => a + l.length, 0);
    if (!n) throw new Error('the Total tab is empty');
    await covers(data);
    fs.writeFileSync(OUT, JSON.stringify(data, null, 2) + '\n');
    console.log(`[media] synced ${n} items (${data.albums.length} albums) from Google Sheets`);
  } catch (e) {
    console.warn(`[media] Google Sheet sync failed — keeping the last media.json. ${e.message}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) main();
