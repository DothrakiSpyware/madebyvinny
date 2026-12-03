# Redesign pass: what changed and why

Branch: `redesign-pass`. Nothing here is on `main` yet. Each **Decision** below was a judgement call
made while you were away; all of them are easy to change.

## 1. The scene: calmer, one focal point

- Rebuilt the world as a quiet yard by a lake. Two ranges of mountains sit behind. The **cabin** is
  in the middle distance and is the focal point (centered, the biggest thing past the yard). The
  yard objects sit along the foreground.
- **Removed:** power lines, string lights and bulbs, the water tower, the dock, the scrap pile, the
  haze layer and the stars layer.
- Six depth layers: sky, far mountains, near mountains, lake, cabin ground, yard. Each one moves at
  its own rate when the camera moves.
- **Decision:** the mountains are one click target (Hikes & Climbs) covering the near range only.
  Clicking empty sky does nothing.
- **Decision:** the yard runs, left to right: easel, workbench + CRT, soccer ball, grill, radio, TV.
  The kayak leans on the cabin's right wall.
- Time of day (Stamford time) still sets the scene: a separate sky picture for day, dusk and night
  that crossfade, a sun or moon, and a night shade. Glowing pieces (cabin windows, CRT, grill, radio
  dial, TV) are drawn above the shade so they stay lit.

## 2. Zones

| Object | Zone | Status now |
| --- | --- | --- |
| Mountains | Hikes & Climbs | coming soon (as before) |
| Cabin | — | locked, "still building…" |
| Kayak | Paddles | coming soon (was the dock) |
| Soccer ball | **Soccer & Sports** (renamed from Soccer) | live |
| Grill | Cooking | as before |
| Radio | **Music**: Albums, Music tabs | live |
| TV | **TV & Media** (new): TV, Movies, Books, Art tabs | live |
| Workbench + CRT | Builds | as before |
| Easel | Art | as before |

- **Decision:** I split the old Music & Media zone in two. The radio keeps albums and songs; the new
  TV & Media zone holds TV, movies, books and art ratings. Album pages are only made for zones that
  have an Albums tab.
- To merge them back into one, use config only: give one hobby both sets of tabs in the editor and set
  the other to "Not on the map". Instructions are in the comment above `objects` in
  `src/scene.config.ts`.
- **Decision:** I left the **Art** ratings tab under TV & Media, because that's where the media sheet
  puts it. Your Art *zone* (the easel, with the painting stacks) is separate. You might prefer to
  drop the Art tab from TV & Media.
- **The cabin interior** is reserved: `objects.cabin.interior` (currently `null`) is where its own
  inner scene will go. Nothing is wired to routing yet, so it stays locked.
- Zones without content show their object as normal scenery. Clicking it gives the same "coming soon"
  blip as before.

## 3. Interaction

- Click to zoom, Esc / back to zoom out, and URLs per zone all work as before. On phones: tap twice
  to go in, swipe to look around.
- There's no video and no cinematic transitions. The only ambient motion: clouds drift, grill smoke
  rises, the soccer ball rolls slowly across the yard and back, the lake shimmers, and the screens
  flicker. All of it stops while you're zoomed into a zone.
- **Decision:** the ball's click area is a fixed strip covering its whole path, so it's easy to
  click while it moves.
- The "latest update" beacon now sits above whichever object's zone was updated last.

## 4. The cardboard box intro (replaces the zipper)

- A plain gray box fills the screen. A vertical tape seam runs down the middle and a perforated tear
  strip crosses it. Scrolling or swiping scrubs the opening. The first ~40% tears the strip off
  sideways; the rest swings the two flaps outward (3-D fold, transforms only). Click, tap or Enter
  plays the rest by itself. Esc does too.
- "made by vinny" and "scroll to open" are printed on the box in **Courier Prime** (a free Google
  font), flat black, all the same size.
  - **Decision:** this is real text, not part of the drawing, so screen readers can read it and you
    can change the words in `scene.config.ts`. If your box art has its own lettering, set `text: ''`.
- It plays once per browser session. Links straight to a zone skip it. With reduced motion on, any
  input simply fades it.
- **Decision on art files:** the box is `box-flap-left`, `box-flap-right`, `box-tear-strip` and
  `box-tab` (the pull tab). There's no separate "front", because the two flaps *are* the front.
- **Decision on swipe direction:** a finger moving *up* the screen opens it, like scrolling down.

## 5. Performance

- Big pieces (skies, mountains, ground, lake) are turned into **WebP at 2× their drawn size** at
  build time (`scripts/build-art.mjs`, using sharp). Small pieces you zoom into get 3×. All 33
  pictures together come to about 400 KB. Unchanged art isn't re-rendered.
- The big pieces are preloaded. Zone content (photos) still loads only when you open a zone.
- Animations only move transform and opacity. `will-change` is used only on the camera layers and the
  box parts.
- **Removed** the CRT terminal's backdrop blur (an expensive effect while the scene moves behind it).
  The screen is a little more opaque to make up for it.
- **Removed** the brightness-filter animation on terminal power-on/off (opacity now).
- The hover glow is a simple drop-shadow on small objects only. Big ones just lift slightly.
- **Decision:** the night/dusk shade is a plain tinted overlay instead of a "multiply" blend.
  Blending a full-screen layer cost more than it was worth.
- **Still worth watching:** in my headless test (software rendering, no GPU) a zoom ran at a median of
  33 ms per frame. That number isn't representative of a real browser with a GPU, where it should be
  smooth. Check it on your phone. If anything feels heavy, the first thing to try is lowering
  `res` on the skies in `scene.config.ts`.

## 6. Swappable art

- Every piece is its own file in `public/art/<group>/<name>.svg`. Replace it with a `.png`, `.webp`
  or `.jpg` of the same name and it's picked up at build time (priority png → webp → jpg → svg).
- Position, size, order, layer, animation and time of day for everything are in one commented file:
  **`src/scene.config.ts`**.
- Full guide: **ART-README.md** (folders, names, canvas sizes, transparency, scanning tips).
- The placeholders are flat, simple shapes that are meant to be replaced.
- The old `src/world/` folder of per-layer SVGs is gone, and so is the svgo dependency.
- **Needs Node 22.18+** to run the build locally, because the art script reads the `.ts` config
  directly. The GitHub build already uses Node 22.

## 7. Kept

The CRT terminal, List view, keyboard access, screen-reader labels, reduced motion and the editor all
work as before. No Fallout material: no Vault Boy, Pip-Boy or Vault-Tec names, logos, assets or fonts.

## Editor changes

- The "Where on the map" picker lists the new objects (mountains, kayak, cabin, workbench, easel,
  grill, ball, radio, TV), read from `scene.config.ts`.

## Needs your input

1. **Real art.** Everything in `public/art/` is a placeholder. ART-README.md has the sizes.
2. **The Music / TV & Media split.** Do you want the zone names, tab choices and the Art tab
   placement as they are? Statuses: Paddles and Hikes are still "coming soon".
3. **The box text.** Is "made by vinny" + "scroll to open" in Courier Prime right, or do you want
   other words or another typewriter font?
4. **Ball speed and path** (16 s each way, 330 px). Change the numbers in `world.css` under "the
   soccer ball" if it's too slow or too busy.
5. Check the **frame rate on your phone** (see section 5).
