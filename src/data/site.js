// The site's text and hobby list live in site.json so the /admin editor can change them.
// You can still edit site.json by hand if you like.
import data from './site.json';

export const site = data.site;

// The media tabs come straight from the Google Sheet's tabs (written by scripts/sync-media.mjs).
// A tab goes to the media hobby that already has a tab with that name, otherwise to the first one,
// so a new tab in the sheet (say "Songs") shows up on the site by itself.
const tabFile = import.meta.glob('./media-tabs.json', { eager: true, import: 'default' });
export const mediaTabs = Object.values(tabFile)[0] || null;
const mediaCats = data.categories.filter((c) => c.type === 'media');
const ownerOf = (t) => mediaCats.find((c) => (c.subs || []).some((s) => s.slug === t.key)) || mediaCats[0];
export const categories = mediaTabs
  ? data.categories.map((c) =>
      c.type === 'media' ? { ...c, subs: mediaTabs.filter((t) => ownerOf(t) === c).map((t) => ({ slug: t.key, name: t.name })) } : c,
    )
  : data.categories;
export const getCategory = (slug) => categories.find((c) => c.slug === slug);

import { withDefaults } from './screen.js';
/** every word on the front screen (see screen.js for what each one is) */
export const screen = withDefaults(data.screen);
/** the world's settings from the editor: the cabin's message, and pieces moved in Scene layout */
export const world = data.world || {};
