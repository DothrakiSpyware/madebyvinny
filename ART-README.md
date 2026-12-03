# Swapping the art

Every picture in the world is its own file in `public/art/`. Replace a file with your own drawing,
keeping the same name, and the site picks it up on the next build. You don't need to change any code.
Where each picture sits, and how big it is, is set in **`src/scene.config.ts`**.

The art that's there now is flat placeholder art. It's meant to be replaced.

## Folder layout

```
public/art/
  sky/        sky-day, sky-dusk, sky-night   full backgrounds, one per time of day
              sun, moon, cloud-1, cloud-2, cloud-3
              cloud-key                       the small cloud that links to the editor
  mountains/  mountain-far, mountain-near     the near range is the Hikes & Climbs click
  water/      lake, shimmer                   shimmer = the light streaks that pulse on the lake
  ground/     ground-mid, ground-near         the patch the cabin sits on, and the yard
  cabin/      cabin, cabin-windows-glow       glow = just the lit windows, everything else transparent
  objects/    kayak, easel, workbench, crt-glow, grill, grill-glow, smoke,
              ball, radio, radio-glow, tv, tv-glow
  intro/      box-flap-left, box-flap-right, box-tear-strip, box-tab
```

## Names and file types

- Keep the **name** and change whatever you like about the file. `objects/radio.svg` can become
  `objects/radio.png`, `radio.webp` or `radio.jpg`, and the site finds it.
- If two files share a name, the site uses them in this order: **.png → .webp → .jpg → .svg**.
  A new PNG beats the old placeholder SVG, but delete the old one anyway to keep things tidy.
  The build prints a warning when it sees two.
- Upper or lower case doesn't matter. Spaces are fine, but plain names are easier to manage.
- To **add** a new piece, drop the file in any folder and add a line for it in `pieces` in
  `src/scene.config.ts`.

## How big to draw

Each piece is drawn at its `w` (width, in world pixels) from `scene.config.ts`. The world is
1920 × 1080. The site renders your file at **2× that width** (3× for small pieces the camera zooms
close to), so draw at least that big:

| Piece | Drawn at | Make your file at least |
| --- | --- | --- |
| sky-day / dusk / night | 1920 × 1080 | 3840 × 2160 |
| mountain-far / near | 1920 wide | 3840 wide |
| lake, ground-mid, ground-near | 1920 wide | 3840 wide |
| cabin | 360 | 720–1080 |
| tv, workbench | 210 / 300 | 630 / 900 |
| easel, grill, radio | ~170–180 | 540 |
| kayak | 90 | 270 |
| ball | 56 | 170 (a square) |
| clouds | 150–360 | 2× their `w` |
| intro flaps | 960 × 1080 each | 1440 × 1620 |
| intro tear strip | 1920 wide, thin | 2880 wide |
| intro tab | 72 | 216 |

Bigger is fine, because the site scales it down. The **shape** you draw sets the height
(the piece keeps your proportions), unless the config also gives an `h`.

**SVGs** are the exception to "bigger is better": they're rendered sharp at any size.

## Transparent backgrounds

Everything except the three skies needs a **transparent background**: PNG or WebP with alpha, or an
SVG with no background rectangle. A JPG has no transparency, so only use one for the skies.

Trim the empty space around your drawing. The picture's edge is where `x`/`y` place it, and the
whole picture is clickable unless the config gives a `hit` rectangle.

**Glow pieces** (`cabin-windows-glow`, `crt-glow`, `grill-glow`, `radio-glow`, `tv-glow`) are drawn
on top of the night shading so they stay bright. Draw only the light (windows, screen, fire) at the
same canvas size as the object it belongs to, with everything else transparent, so the two line up.

## Drawing on paper? Scanning tips

1. Scan at **600 dpi** (300 for big pieces), in color, even for black ink.
2. Use even light and no shadows. A flatbed scanner beats a phone photo.
3. Remove the paper: in Photoshop, Procreate or Photopea (free, in the browser) use
   *Select → Color Range* on the white, delete it, and save as **PNG**. Or trace it to SVG with
   Illustrator's Image Trace / Inkscape's *Trace Bitmap*.
4. Crop tight to the drawing.
5. Rename it to the piece's name and drop it into the folder.

## Moving and resizing things: `src/scene.config.ts`

That one file holds the position, size and order of every piece, with comments throughout.

- `x`, `y`: the top-left corner on the 1920 × 1080 world. `w`: the width.
- Order: later lines are drawn on top.
- `layer`: how far away it is. `yard` moves fully with the camera, `sky` hardly at all.
- `anim`: a gentle loop (`drift-a/b/c`, `smoke`, `roll`, `shimmer`, `flicker`, `bob`).
- `tod`: only show at certain times of day, e.g. `['night']`.
- `glow: true`: stays bright at night.
- `objects`: which pieces are clickable, how close the camera zooms (`zoom`), and an optional
  `hit` rectangle.
- `intro`: the words printed on the box, the font (any Google Font) and how far you scroll.

You can edit it right on GitHub (open the file → pencil icon → *Commit changes*). The site rebuilds
in about a minute. A missing art file never breaks the build; that piece is just left out, with a
warning in the build log.

## Trying it on your computer (optional)

```bash
npm run art   # re-render the art only
npm run dev   # run the site at http://localhost:4321 (renders the art first)
```

The rendered copies go to `public/_art/` (not saved in git). Never edit those; edit `public/art/`.
