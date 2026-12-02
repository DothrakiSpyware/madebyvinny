// Loads the Media ratings list from src/data/media.json (edited through /admin).
// Ratings are out of 10. Albums can have a track-by-track list.
import { marked } from 'marked';
import data from '../data/media.json';
import { parseLooseDate, formatDate } from './gallery.js';

const score = (r) => (r == null || r === '' || isNaN(Number(r)) ? null : Math.max(0, Math.min(10, Number(r))));

export function getMedia() {
  const out = {};
  for (const [sub, items] of Object.entries(data)) {
    out[sub] = (items || []).map((it) => {
      const date = parseLooseDate(it.date);
      const tracks = (it.tracks || []).map((t) => ({ ...t, rating: score(t.rating) }));
      return {
        ...it,
        sub,
        rating: score(it.rating),
        noteHtml: it.note ? marked.parseInline(String(it.note)) : '',
        date,
        dateLabel: formatDate(date),
        tracks,
        ratedTracks: tracks.filter((t) => t.rating != null).length,
      };
    });
  }
  return out;
}
