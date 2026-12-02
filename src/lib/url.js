// Prefix internal links with the site's base path (needed while the site lives at
// username.github.io/madebyvinny before a custom domain is connected).
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
export const u = (p = '/') => (/^[a-z]+:/i.test(p) || p.startsWith('#') ? p : BASE + (p.startsWith('/') ? p : '/' + p));
