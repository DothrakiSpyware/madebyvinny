# The world's artwork

Everything you see in the landscape is drawn from the SVG files in this folder. Change a file,
commit it, and the site rebuilds with your drawing in about two minutes. You don't need to
touch any code.

```
src/world/
  layers.json        which folders are layers, back to front, and how fast each one moves
  1-sky/             01-sky, 02-stars, 03-sun, 04-haze, cloud-1 … cloud-4, admin-cloud
  2-far/             01-ridges, 02-power-lines, 03-water-tower
  3-mountains/       mountains            ← Hikes
  4-water/           01-lake, 02-shimmer, dock   ← Paddles
  5-ground/          01-ground, 02-string-lights, cabin, workbench ← Builds, easel ← Art,
                     grill ← Cooking, radio ← Music, scrap
  6-lights/          bulbs, workbench-screen, grill-fire, radio-dial (these glow at night)
```

## The one rule: every file is the whole world

Every file has a **1920 × 1080 artboard** that covers the entire scene, mostly transparent,
with the piece drawn where it sits in the world. Open `radio.svg` and you'll see the radio in
the bottom right of an empty canvas. Draw where you want it to be, and that's where it shows up.

- Keep the artboard at 1920 × 1080 (or any 16:9 size: 3840 × 2160 gets scaled down to fit).
- Move a piece by moving it on the artboard.
- To see where things sit, put a few files on top of each other in your app (place
  `01-ground.svg` under `radio.svg`, for example) and hide that reference layer before saving.

## Editing a piece

1. Download the file from GitHub (open it, then **⋯ → Download**), or work in a clone.
2. Open it in Illustrator, Figma, Inkscape or Affinity. Change anything: shapes, colours, add detail.
3. Save as SVG with the **same file name**.
   - **Illustrator:** File → Save As → SVG. Styling: *Internal CSS* or *Presentation attributes*
     (either works). Object IDs: **Layer Names**. Turn text into outlines first
     (Type → Create Outlines) so it looks the same everywhere.
   - **Figma:** select the 1920 × 1080 frame → Export → SVG, and tick **Include "id" attribute**.
   - **Inkscape:** File → Save As → *Plain SVG*.
4. On GitHub, open the folder → **Add file → Upload files** → drop the file in → **Commit changes**.
   Watch the **Actions** tab. When the run turns green, the site is live with your drawing.

If a file can't be read, the build skips just that file and puts a `[world] SKIPPED` line in the
Actions log. The rest of the world still goes live.

## Adding and removing pieces

- **Add:** drop a new `.svg` into a layer folder (for example `5-ground/bike.svg` or
  `1-sky/cloud-5.svg`).
- **Remove:** delete the file.
- **Order inside a layer:** files are drawn in name order, so `01-ground` goes first (at the
  back) and the rest draw on top. Number a file to push it back.
- **Make it a hobby spot:** any file whose name **doesn't start with a number** can be picked in
  the editor (World & zones → *Where in the world*). So a new `bike.svg` shows up there by itself
  after the next build. The camera zooms to the middle of its click area (see `hit` below).

## Layer names that do something

Name a layer or group in your drawing app with one of these names and the site animates it.
To give one thing two names, put a space or an underscore between them (`cloud drift-a`).
Everything else is just drawing, so name the rest however you like.

| Name | What it does |
| --- | --- |
| `hit` | The clickable area of a hobby spot. Draw a rough rectangle over the object, in any colour: it's invisible on the site. Leave it out and the drawing itself is clickable. The camera centres on it. |
| `cloud` | Turns orange at dusk and blue at night. |
| `drift-a`, `drift-b`, `drift-c` | Drifts slowly sideways (three speeds). |
| `sky-a`, `sky-b`, `sky-c` | Gradient stops (top, middle, bottom) that the site recolours at dusk and night. |
| `sun`, `sun-halo` | Recoloured at dusk and night. |
| `stars` | Only shows at night. |
| `haze` | Fades almost out at night. |
| `shimmer` | Water glints that slide back and forth. |
| `ripples` | Each shape inside rings out when you hover the spot. |
| `birds` | Fly off when you hover the spot. |
| `dust` | Hidden, then floats up when you hover the spot. |
| `sign` | Swings when you hover (the cabin's sign). |
| `brush` | Twitches when you hover (the easel). |
| `drip` | Hidden, then drips down when you hover. |
| `smoke` | Each shape inside is one puff rising from the grill, on a loop. |
| `bulbs` | Each shape inside is a light that switches on and twinkles at dusk and night. |
| `crt` | Green glow with a flicker. `crt-text` scrolls on hover, `crt-cursor` blinks. |
| `fire-strip`, `flame` | Glow and flicker. They flare up when you hover the grill. |
| `dial-glow` | Warm glow. `needle` sweeps when you hover the radio. |

## Night and dusk

A tinted overlay darkens every layer except `6-lights` (that's what makes the lights glow), so
draw everything in daylight colours. The names above (`cloud`, `sky-a`, `sun`…) take care of
the rest.

## Special files

- `1-sky/admin-cloud.svg` is the secret link to the editor. Redraw it however you like, but keep
  the file.
- `cabin` is always "under construction" (click it and you get the "keep out" message).

## layers.json

```json
{ "folder": "4-water", "depth": 0.7 }
```

`depth` is how much a layer moves with the camera: 0 stays put like a far-away sky, 1 moves
fully like the ground at your feet. `"aboveShade": true` keeps a layer bright at night. To add a
layer, make a folder and add a line here in the order it should stack.
