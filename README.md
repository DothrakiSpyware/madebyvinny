# Made by Vinny

My personal site: hobbies, projects, photos and the stuff I'm into.

Built with [Astro](https://astro.build) and hosted free on GitHub Pages. Every change —
whether from the editor or a file edit — rebuilds the site automatically in about a minute.

## The editor (`/admin`)

Go to **yoursite.com/admin** to:

- **Photos** — create photo stacks, add/remove/reorder photos, pick the cover, write the
  title/date/note, move a stack to another tab, or delete it.
  iPhone **HEIC** photos work: they're converted to JPG in your browser before uploading.
  Photos are resized to 2400px, and their location is kept only roughly (~100 m) for the map.
- **Site text** — welcome text, About boxes, scrolling words, contact links, résumé PDF.
- **Hobbies & tabs** — rename hobbies and tabs, add new ones, reorder, change colors.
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

## "Under construction" screen

Visitors see an "under construction" screen first (once per visit) with a button to look around.
Turn it off or change the message in the editor: **Site text → Under construction page**.

## Run it on your computer (optional)

```bash
npm install
npm run dev
```

Then open http://localhost:4321.

## Where things live

| What | File / folder |
| --- | --- |
| Site text, hobbies and tabs | `src/data/site.json` |
| Media ratings | `src/data/media.json` |
| Photo stacks | `src/content/gallery/<hobby>/<tab>/<stack>/` |
| Colors and fonts | `src/styles/global.css` |
| Editor code | `src/admin/` |
| Which repo the editor saves to | `src/data/repo.js` |

A stack folder holds photos plus an optional `note.md` (free writing; a first line `# Title`
and a date line like `11-30-2026` are picked up automatically) and a `photos.json` the
editor writes (photo order + date/location). You can also drop photos — HEIC included —
straight into a folder on github.com; they're converted when the site builds.

## The example content

The sample stacks (`kayaking-2026-11-30`, `fall-hike-2026-10-12`, `sunday-sauce`,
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
