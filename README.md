# Made by Vinny

My personal site: hobbies, projects, photos and the stuff I'm into.

Built with [Astro](https://astro.build). It's a static site, so it's free to host and very fast.

## Run it on your computer

```bash
npm install
npm run dev
```

Then open http://localhost:4321.

## Where things live

| What | File / folder |
| --- | --- |
| Words on the home page, contact links, the list of hobbies and tabs | `src/data/site.js` |
| Photo stacks | `src/content/gallery/` |
| Media ratings (albums, books, movies…) | `src/data/media.yaml` |
| Colors and fonts | `src/styles/global.css` |

## Adding a photo stack

A **stack** is a folder of photos. Put it under the hobby and tab it belongs to:

```
src/content/gallery/outdoors/kayaking/lake-day-2026-11-30/
    IMG_0001.jpg
    IMG_0002.jpg
    note.md        ← optional
```

That's it — photos alone are enough. The site will:

- use the folder name as the title (`lake-day-2026-11-30` → "Lake Day")
- pull a date out of the folder name, or else from when the photos were taken
- show a map if your photos have location info (rounded to about 100 m)

Hobbies without tabs (like Soccer) skip the middle folder:
`src/content/gallery/soccer/<stack-folder>/`

### The note (optional)

`note.md` is just free writing. Two optional shortcuts at the very top:

```
# Kayaking
11-30-2026

Out on the lake with Jake. Write whatever you want here.
```

- A first line starting with `# ` becomes the title.
- A line that's only a date becomes the date.
- Everything else is the description. You can skip either shortcut, or the whole file.

### Uploading from your phone or the browser

On github.com, go to the folder, click **Add file → Upload files**, drag your
photos in and type a new folder name in the path (e.g. `kayaking/lake-day-2026-11-30/`).
If the site is hooked up to a host (below), it rebuilds automatically.

> iPhone photos: HEIC files aren't supported yet. Upload as JPG
> (Settings → Camera → Formats → Most Compatible, or share/export as JPG).

## Tabs and hobbies

Edit the `categories` list in `src/data/site.js` to add, rename or remove hobbies and
their tabs. The folder names in `src/content/gallery` must match the `slug`s there.

## The example content

The sample stacks (`kayaking-2026-11-30`, `fall-hike-2026-10-12`, `sunday-sauce`,
`first-landscape`, `sunday-league`) are placeholders made by `scripts/make-samples.mjs`.
Delete those folders (and that script) once you add real photos.

## Hosting

Any static host works. The easiest is **Netlify**, **Vercel** or **Cloudflare Pages**:

1. Sign in with GitHub and import this repo.
2. Build command: `npm run build` — output folder: `dist`.
3. Add your custom domain in the host's settings, then update `site` in `astro.config.mjs`.

Every push to the main branch redeploys the site.
