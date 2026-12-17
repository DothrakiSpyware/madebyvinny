// Loads the Media ratings list from src/data/media.json (edited through /admin).
// Ratings are out of 10. Albums can have a track-by-track list.
import { marked } from 'marked';
import data from '../data/media.json';
import { parseLooseDate, formatDate } from './gallery.js';
import { u } from './url.js';
import { mediaTabs } from '../data/site.js';

/** tabs laid out as albums (with songs and their own page) */
export const isAlbumTab = (key) => (mediaTabs ? mediaTabs.some((t) => t.key === key && t.layout === 'albums') : key === 'albums');
/** every album, from every album tab */
export const allAlbums = (media) => Object.entries(media).flatMap(([k, l]) => (isAlbumTab(k) ? l : []));

const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';

const score = (r) => (r == null || r === '' || isNaN(Number(r)) ? null : Math.max(0, Math.min(10, Number(r))));

export function getMedia() {
  const out = {};
  for (const [sub, items] of Object.entries(data)) {
    const used = new Set();
    out[sub] = (items || []).map((it) => {
      let slug = slugify(it.title);
      if (used.has(slug)) slug = slugify(`${it.title}-${it.by || ''}`);
      for (let n = 2; used.has(slug); n++) slug = `${slugify(it.title)}-${n}`;
      used.add(slug);
      const date = parseLooseDate(it.date);
      const released = parseLooseDate(it.released) || (/^\d{4}$/.test(String(it.released || '').trim()) ? new Date(Date.UTC(+it.released, 0, 1, 12)) : null);
      const tracks = (it.tracks || []).map((t) => ({ ...t, rating: score(t.rating) }));
      return {
        ...it,
        sub,
        slug,
        photo: it.photo ? (/^https?:/.test(it.photo) ? it.photo : u(it.photo)) : '',
        rating: score(it.rating),
        noteHtml: it.note ? marked.parseInline(String(it.note)) : '',
        date,
        dateLabel: formatDate(date),
        released,
        releasedLabel: /^\d{4}$/.test(String(it.released || '').trim()) ? String(it.released).trim() : formatDate(released),
        tracks,
        fields: (it.fields || []).filter((f) => f && f.value),
        ratedTracks: tracks.filter((t) => t.rating != null).length,
      };
    });
  }
  return out;
}
