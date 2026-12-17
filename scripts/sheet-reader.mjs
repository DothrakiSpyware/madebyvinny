// Reads a Google Sheet's .xlsx download into plain rows of text, one list per tab.
// Values come out the way they look in the sheet: formulas as their result, dates as M/D/YYYY,
// numbers as typed. Empty rows and columns are kept, so positions match the sheet (row 1 = rows[0],
// column A = row[0]).
import { unzipSync, strFromU8 } from 'fflate';

const decode = (s) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
const attr = (tag, name) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
const texts = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decode(m[1])).join('');

/** "B12" → [11, 1] (row, column, both from 0) */
function ref(r) {
  const [, letters, num] = r.match(/^([A-Z]+)(\d+)$/);
  let col = 0;
  for (const ch of letters) col = col * 26 + (ch.charCodeAt(0) - 64);
  return [Number(num) - 1, col - 1];
}

const DATE_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
const isDateFormat = (code) => /[dmy]/i.test(String(code).replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''));

/** a spreadsheet day number → M/D/YYYY (or with the time, if there is one) */
function serialToDate(n) {
  const ms = Math.round((n - 25569) * 864e5);
  const d = new Date(ms);
  const day = `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`;
  return n % 1 && n > 1 ? `${day} ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}` : day;
}

/** a number as it would read in the sheet, without float noise (6.037500001 → 6.04) */
const tidy = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : v;
};

/** xlsx bytes → [{ name, hidden, rows: string[][] }] in tab order */
export function readXlsx(bytes) {
  const zip = unzipSync(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  const file = (p) => (zip[p] ? strFromU8(zip[p]) : '');
  const shared = [...file('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));

  // which cell styles are dates
  const styles = file('xl/styles.xml');
  const fmts = Object.fromEntries([...styles.matchAll(/<numFmt\b[^>]*>/g)].map((m) => [attr(m[0], 'numFmtId'), decode(attr(m[0], 'formatCode') || '')]));
  const xfs = styles.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] || '';
  const dateStyle = [...xfs.matchAll(/<xf\b[^>]*>/g)].map((m) => {
    const id = Number(attr(m[0], 'numFmtId') || 0);
    return DATE_IDS.has(id) || (fmts[id] != null && isDateFormat(fmts[id]));
  });

  const rels = Object.fromEntries(
    [...file('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map((m) => [attr(m[0], 'Id'), attr(m[0], 'Target')]),
  );
  const sheets = [...file('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)].map((m) => ({
    name: decode(attr(m[0], 'name') || ''),
    hidden: /hidden/i.test(attr(m[0], 'state') || ''),
    target: rels[attr(m[0], 'r:id')] || '',
  }));

  return sheets.map(({ name, hidden, target }) => {
    const xml = file(`xl/${target.replace(/^\/?xl\//, '').replace(/^\//, '')}`);
    const rows = [];
    for (const c of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const a = c[1];
      const body = c[2] || '';
      const r = attr(a, 'r');
      if (!r) continue;
      const t = attr(a, 't');
      const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let val = '';
      if (t === 's') val = shared[Number(v)] ?? '';
      else if (t === 'inlineStr') val = texts(body);
      else if (t === 'str' || t === 'e') val = v != null ? decode(v) : '';
      else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
      else if (v != null) val = dateStyle[Number(attr(a, 's') || 0)] ? serialToDate(Number(v)) : tidy(v);
      if (t === 'e') val = ''; // #DIV/0! and friends: treat as blank
      const [ri, ci] = ref(r);
      (rows[ri] ||= [])[ci] = val;
    }
    // fill the holes so every row is a plain list of strings
    const width = Math.max(0, ...rows.filter(Boolean).map((r) => r.length));
    const full = Array.from({ length: rows.length }, (_, i) => Array.from({ length: width }, (_, j) => (rows[i]?.[j] ?? '').trim()));
    return { name, hidden, rows: full };
  });
}
