// Loads the Media ratings list from src/data/media.yaml
import { parse } from 'yaml';
import { marked } from 'marked';
import raw from '../data/media.yaml?raw';
import { parseLooseDate, formatDate } from './gallery.js';

export function getMedia() {
  const data = parse(raw) || {};
  const out = {};
  for (const [sub, items] of Object.entries(data)) {
    out[sub] = (items || []).map((it) => {
      const date = parseLooseDate(it.date);
      return {
        ...it,
        sub,
        rating: it.rating == null ? null : Math.max(0, Math.min(5, Number(it.rating))),
        noteHtml: it.note ? marked.parseInline(String(it.note)) : '',
        date,
        dateLabel: formatDate(date),
      };
    });
  }
  return out;
}
