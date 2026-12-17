// Pulls the Media ratings from your Google Sheet into src/data/media.json before each build.
//
// The sheet link lives in src/data/site.json → site.mediaSheet (set it in the editor's
// Media ratings tab). The sheet must be shared "Anyone with the link → Viewer".
//
// Every tab becomes a tab on the site (Albums, TV, Movies, Books… and any tab you add later),
// except "How it works" and tabs whose name starts with _ or #. Two layouts:
//   Album blocks — a cell starting "Released" with "Listened" under it starts an album:
//       B: Artist          C: Released 11/7/2025
//       B: Album           C: Listened 11/11/2025   D: score   E: note
//       B: extra (opt.)                             D: 1st listen
//                          C: Song name             D: 8.4     E: note     (until an empty C)
//   One row per item — row 1 is headers. A: name, B: creator (shown under it), C: rating (0–10).
//       Every other column is shown under the item by its header (blanks hidden). Columns
//       named Notes, Link, Status or Photo are used for those; a Watched / Finished / Date Read
//       column is the date it sorts by, Year / Released the release date.
// Older sheets with a "Total" + "Tracks" tab still work the old way.
// Photo links are downloaded and resized into public/media-covers/.
// If anything goes wrong (no internet, sheet not shared…) the existing media.json is kept.
import fs from 'node:fs';
import path from 'node:path';
import { readXlsx } from './sheet-reader.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SITE = path.join(ROOT, 'src/data/site.json');
const OUT = path.join(ROOT, 'src/data/media.json');
const TABS = path.join(ROOT, 'src/data/media-tabs.json');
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

/* ───────── the one-sheet layout: every tab is a section ───────── */

const SKIP_TAB = (name) => /^(how it works|read ?me|notes?)$/i.test(name.trim()) || /^[_#]/.test(name.trim());
const DATE_COLS = ['date read', 'finished', 'watched', 'listened', 'completed', 'date'];
const RELEASE_COLS = ['year', 'released', 'release date', 'release'];
const cut = (v, word) => String(v || '').replace(new RegExp(`^\\s*${word}\\s*:?\\s*`, 'i'), '').trim();
const isExample = (s) => /m\/d\/y/i.test(s) || /^(album name|artist|song \d+)$/i.test(s.trim());

/** album blocks anywhere on a tab (see the top of this file) */
export function albumBlocks(rows) {
  const out = [];
  for (let r = 0; r < rows.length; r++)
    for (let c = 1; c < (rows[r] || []).length; c++) {
      const cell = rows[r][c] || '';
      if (!/^released\b/i.test(cell) || !/^listened\b/i.test(rows[r + 1]?.[c] || '')) continue;
      const by = rows[r][c - 1] || '';
      const title = rows[r + 1][c - 1] || '';
      if (!title || isExample(cell) || isExample(title)) continue;
      const tracks = [];
      for (let i = r + 3; i < rows.length; i++) {
        const name = rows[i]?.[c] || '';
        if (!name || /^released\b/i.test(name)) break;
        if (isExample(name)) continue;
        tracks.push(clean({ name, rating: num(rows[i][c + 1]), note: rows[i][c + 2] || undefined }));
      }
      out.push(
        clean({
          title,
          by: by || undefined,
          released: cut(cell, 'released') || undefined,
          date: cut(rows[r + 1][c], 'listened') || undefined,
          rating: num(rows[r + 1][c + 1]),
          note: rows[r + 1][c + 2] || undefined,
          extra: rows[r + 2]?.[c - 1] || undefined,
          tracks,
        }),
      );
    }
  return out;
}

/** one row per item: A name, B creator, C rating, the rest by header */
export function rowItems(rows) {
  const head = (rows[0] || []).map((h) => String(h || '').trim());
  const items = [];
  for (const r of rows.slice(1)) {
    const title = (r[0] || '').trim();
    if (!title) continue;
    const it = { title, by: (r[1] || '').trim() || undefined, rating: num(r[2]) };
    const fields = [];
    for (let i = 3; i < head.length; i++) {
      const v = (r[i] || '').trim();
      const h = head[i].toLowerCase();
      if (!v || !h) continue;
      if (/^notes?$/.test(h)) it.note = v;
      else if (h === 'link' || h === 'url') it.link = v;
      else if (h === 'status') it.status = v;
      else if (/^(photo|cover|image|poster)$/.test(h)) it.photo = v;
      else {
        fields.push({ label: head[i], value: v });
        if (!it.date && DATE_COLS.includes(h)) (it.date = v), (it.dateCol = head[i]);
        if (!it.released && RELEASE_COLS.includes(h)) it.released = v;
      }
    }
    if (fields.length) it.fields = fields;
    items.push(clean(it));
  }
  return { items, byLabel: head[1] || '' };
}

/** all tabs → { media: { key: items }, tabs: [{ key, name, byLabel, layout }] } */
export function buildTabs(sheets) {
  const media = {};
  const tabs = [];
  for (const { name, hidden, rows } of sheets) {
    if (hidden || SKIP_TAB(name)) continue;
    const key = slug(name);
    if (!key || media[key]) continue;
    const albums = albumBlocks(rows);
    if (albums.length) {
      media[key] = albums;
      tabs.push({ key, name: name.trim(), byLabel: 'Artist', layout: 'albums' });
    } else {
      const { items, byLabel } = rowItems(rows);
      media[key] = items;
      tabs.push({ key, name: name.trim(), byLabel, layout: 'rows' });
    }
  }
  return { media, tabs };
}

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
    const res = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`, { redirect: 'follow' });
    const type = res.headers.get('content-type') || '';
    if (!res.ok || /text\/html/.test(type)) throw new Error(`couldn't download the sheet (HTTP ${res.status}). Is it shared "Anyone with the link → Viewer"?`);
    const sheets = readXlsx(new Uint8Array(await res.arrayBuffer()));
    const byName = (n) => sheets.find((s) => s.name.trim().toLowerCase() === n)?.rows.filter((r) => r.some((x) => x));
    let data, tabs;
    if (byName('total')) {
      data = build(byName('total'), byName('tracks') || null); // the older two-tab sheet
      tabs = null;
    } else ({ media: data, tabs } = buildTabs(sheets));
    const n = Object.values(data).reduce((a, l) => a + l.length, 0);
    if (!n) throw new Error('found no items in the sheet');
    await covers(data);
    fs.writeFileSync(OUT, JSON.stringify(data, null, 2) + '\n');
    if (tabs) fs.writeFileSync(TABS, JSON.stringify(tabs, null, 2) + '\n');
    else fs.rmSync(TABS, { force: true });
    const counts = Object.entries(data).map(([k, l]) => `${l.length} ${k}`).join(', ');
    console.log(`[media] synced from Google Sheets: ${counts}`);
  } catch (e) {
    console.warn(`[media] Google Sheet sync failed — keeping the last media.json. ${e.message}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) main();
