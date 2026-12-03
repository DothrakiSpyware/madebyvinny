# Made by Vinny

My personal site: a calm retro-futurist yard by a lake that you explore. Every hobby lives at a
spot in the scene (mountains = Hikes & Climbs, workbench = Builds, easel = Art, grill = Cooking,
radio = Music, TV = TV & Media, kayak = Paddles, soccer ball = Soccer & Sports; the cabin is locked
"under construction"). Click something and the camera flies in and a CRT terminal shows the
entries. Esc / back zooms out. "List view" is the plain index.

All the art is swappable: one file per piece in `public/art/`, placed by `src/scene.config.ts`.
See **[ART-README.md](ART-README.md)**. What changed in the redesign: **[CHANGES.md](CHANGES.md)**.

Built with [Astro](https://astro.build) and hosted free on GitHub Pages. Every change —
whether from the editor or a file edit — rebuilds the site automatically in about a minute.

## The editor (`/admin`)

It's hidden in the sky: click the **small cloud just above the sun**. (Or go straight to
**yoursite.com/admin**.) There you can:

- **Unsorted** — bulk upload: pick hundreds of photos at once (phone or desktop, or drag a
  folder in), sort them later. They're grouped by the day they were taken; select a day (or
  click one and shift-click another) and **Move to a stack** — a new one, or add to an existing
  one (e.g. a painting's next stage). Photos are saved every 20, so if the upload gets
  interrupted, pick the same photos again and the ones already up are skipped. Unsorted photos
  sit in `src/content/inbox/` and aren't on the site, but the repo is public, so anyone
  browsing it on GitHub could see them.
  GitHub allows roughly 400–500 uploads an hour; past that the upload pauses and carries on by itself.
- **Photo stacks** — create entries ("stacks"), add/remove/reorder photos, pick the cover, write the
  title/date/note, fill in the zone's filter boxes (e.g. State, Difficulty), move or delete it.
  iPhone **HEIC** photos work: they're converted to JPG in your browser before uploading.
  Photos are resized to 2400px, and their location is kept only roughly (~100 m) for the map.
- **Site text** — the "changes in progress" line, About text, contact links, résumé PDF.
- **World & zones** — where each hobby sits in the world, Live vs Coming soon, its tabs
  (on/off switches) and filters (dials), and what the locked cabin says.
- **Media ratings** — add albums, books, movies… with a rating and a note.

### How the login works

There's no server, so the editor saves straight to this GitHub repo using a **GitHub token**.
You paste the token **once**, pick a password, and the token is stored on the site encrypted
with that password (`public/editor-key.json`). After that, **any device just needs the password**,
and each device stays signed in until you press **Lock**. Use a password you don't use anywhere
else; anyone who knew it could edit the site.

To change the password, or when the token expires, click "Change password / new GitHub token"
on the sign-in screen.

**Make the token** (once):

1. GitHub → your profile picture → **Settings → Developer settings → Personal access tokens →
   Fine-grained tokens → Generate new token**.
2. Name: `madebyvinny editor`. Expiration: whatever you like (you'll make a new one when it expires).
3. **Repository access → Only select repositories →** `madebyvinny`.
4. **Permissions → Repository permissions:**
   - **Contents: Read and write** (required)
   - **Actions: Read-only** (optional — lets the editor show "Publishing… / Live ✓")
5. Generate, copy it, paste it into `/admin`. Don't share it or put it anywhere else.

Forgot the password? Click "Change password / new GitHub token" and paste the token
(or generate a new one).

## Media ratings from Google Sheets

Ratings can live in a Google Sheet instead of the editor. The starter sheet ("Made by Vinny — Media
ratings" in Google Drive) has tabs **Albums, Books, Movies, TV, Music, Art** (you type here),
**Tracks** (one row per song; Album must match the album's Title), and **Total** (fills itself
with formulas; the site reads this one). Keep the tab names and row-1 headers as they are.

1. In the sheet: **Share → General access → Anyone with the link → Viewer**. Copy the link.
2. Editor → **Media ratings → Google Sheet** → paste the link → **Link sheet**.
3. Done. The site re-reads the sheet every 6 hours; **Sync now** pulls immediately.

Photo column: any image link (Google Drive images work if shared "Anyone with the link").
If the sheet can't be read, the site keeps the last ratings it had (`scripts/sync-media.mjs`).

## The entrance and the "changes in progress" line

The home page opens with a cardboard box you scroll (or swipe) to tear open; click or Enter opens it
for you. Once per visit; links straight to a zone skip it. Words and font: `intro` in `src/scene.config.ts`.
The "changes are being made" line at the bottom is in **Site text → Under construction notice**.

## Run it on your computer (optional)

```bash
npm install
npm run dev
```

Then open http://localhost:4321.

## Where things live

| What | File / folder |
| --- | --- |
| Site text, zones, tabs, filters | `src/data/site.json` |
| The world art (one file per piece) | `public/art/` — see ART-README.md |
| Where each piece sits / what it does | `src/scene.config.ts` |
| Camera / terminal / intro code | `src/components/world/`, `src/scripts/world.js`, `src/styles/world.css` |
| Media ratings | `src/data/media.json` |
| Entries (photo stacks) | `src/content/gallery/<zone>/<tab>/<entry>/` |
| Colors and fonts | `src/styles/global.css` |
| Editor code | `src/admin/` |
| Which repo the editor saves to | `src/data/repo.js` |

A stack folder holds photos plus an optional `note.md` (free writing; a first line `# Title`
and a date line like `11-30-2026` are picked up automatically) and a `photos.json` the
editor writes (photo order, date/location, and the filter values under `"facts"`). You can also drop photos — HEIC included —
straight into a folder on github.com; they're converted when the site builds.

## The example content

The sample entries (`fall-hike-2026-10-12`, the three Builds, `kayaking-2026-11-30`, `sunday-sauce`,
`first-landscape`, `sunday-league`) and the "Example …" media entries are placeholders.
Delete them from the editor once you add your own.

## Hosting setup (GitHub Pages + your domain)

See the step-by-step in the "Going live" section of the setup notes in the chat, or:

1. **Pages on:** repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.
   (Free GitHub accounts can only use Pages on **public** repos.)
2. **Run it:** **Actions** tab → "Publish site" → **Run workflow** (or push anything).
   The site appears at `https://dothrakispyware.github.io/madebyvinny/`.
3. **Domain (Spaceship):** in Spaceship's DNS for your domain add
   - `A` records for `@` → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - `CNAME` record for `www` → `dothrakispyware.github.io`

   Then in **Settings → Pages → Custom domain** enter your domain, save, and tick
   **Enforce HTTPS** once it allows it (can take up to a day).
