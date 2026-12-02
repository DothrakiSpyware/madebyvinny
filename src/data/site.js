// The site's text and hobby list live in site.json so the /admin editor can change them.
// You can still edit site.json by hand if you like.
import data from './site.json';

export const site = data.site;
export const categories = data.categories;
export const getCategory = (slug) => categories.find((c) => c.slug === slug);
