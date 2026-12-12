# Convention page (dodadolls.com/ac)

One-page gallery of the dolls for the Austrian Fashion Doll Convention.
Standalone page (no site menu), German, hidden from Google (`noindex`), reached via QR code.

## Quick steps

1. Copy doll photos into `ac-photos/` (loose dolls) or `ac-photos/boxed/` (boxed dolls)
2. Write descriptions/prices in `ac-photos/dolls.json` (optional)
3. In the terminal, in the `dodadolls` folder: `npm run ac`
4. Check the page: open `src/ac/index.html` in the browser
5. Publish as usual: `./publish`
6. Scan the QR code with your phone to test

## Folders and files

| Path | What | Online? |
|---|---|---|
| `ac-photos/` | your original photos of loose dolls (jpg, png, webp) | no (gitignored) |
| `ac-photos/boxed/` | your original photos of boxed dolls | no (gitignored) |
| `ac-photos/stand/` | photos of jewelry/clothes/stickers, shown under "Am Stand außerdem" (no price, not counted as dolls) | no (gitignored) |
| `ac-photos/originals/` | uncropped originals, never used or published | no (gitignored) |
| `ac-photos/dolls.json` | order, descriptions, prices | no (only in git) |
| `scripts/build-ac.ts` | the build script | no |
| `scripts/arrange-ac.ts` | arrange mode (local only) | no |
| `src/ac/index.html` | generated page - don't edit by hand, gets overwritten | yes |
| `src/ac/img/` | generated shrunk photos (webp) | yes |
| `ac-qr/ac-qr.svg` | QR code for print | no (only in git) |
| `ac-qr/ac-qr.png` | QR code 2000px for socials/flyers | no (only in git) |
| `package.json` | lists `sharp` (image shrinker), `npm run ac` command | no |

## Photos

- Formats: jpg, jpeg, png, webp. **iPhone HEIC is skipped** - export as jpg first.
- File names can be anything (umlauts, spaces ok). The script makes web-safe names.
- Photos in `ac-photos/boxed/` go into the "OVP" section below the loose dolls. As soon as there is one, the page gets two jump buttons at the top ("Lose Puppen" / "OVP").
- **Every photo in `ac-photos/` and `ac-photos/boxed/` goes online**, even if not listed in `dolls.json`. Don't keep private photos there.
- Two photos with too-similar names (e.g. `midge.jpg` + `midge.png`) stop the script - rename one.
- Each photo becomes 2 webp files: 600px (grid) and 1600px (tap to enlarge). Location/camera data is removed.
- By default the grid fills each 3:4 box (same shape as the camera photos) (edges may be cut). Dolls marked `"full": true` show the whole photo (see-through background around it). Easiest to set in arrange mode.
- Originals are NOT backed up on GitHub - keep your own copy.

## dolls.json

A list. The order here = order on the page.

```json
[
  {
    "file": "Steffie Pink.jpg",
    "description": "Reroot mit Mohair, handgenähtes Kleid",
    "price": "45 EUR"
  },
  { "file": "midge-90s.jpg", "price": "30 EUR" },
  { "file": "whitney.jpg" }
]
```

- `file` - required, exact photo file name incl. extension
- `description` - optional, German text, umlauts ok
- `price` - optional, any text, e.g. `"45 EUR"` - shown big and bold below the description
- `todo` - optional private note (never shown on the page). `npm run ac` lists all open todos - delete the line when done.
- `rare` - optional, `true` shows a blue "RAR!" tag on the photo (bottom right). Use for a few dolls only
- `zoom` - optional number, zooms into the middle of the grid photo, e.g. `1.3` = 30% closer. Tap-to-enlarge still shows the whole photo
- `sold` - optional, `true` greys the doll out, shows "Verkauft" instead of the price and hides the "RAR!" tag
- `reserved` - optional, `true` shows "Reserviert" instead of the price (photo stays in color)
- `full` - optional, `true` shows the whole photo instead of filling the box (for full-body/dress shots)
- Boxed dolls: just the file name, no `boxed/` in front (e.g. `"file": "allan_repro_silkstone.webp"`)
- Photos not in the list appear at the end of the loose dolls (alphabetical), without text
- Watch the commas: every `{ ... }` except the last one needs a `,` after it. No comma after the last field inside `{ }`.
- Empty list = `[]`

## Arrange mode (order + whole photo, on the laptop)

1. `npm run ac:arrange` - builds the page and opens it in the browser (http://127.0.0.1:4321)
2. Drag dolls with the mouse to reorder. Dolls can only move within their section (loose or boxed). Tip: make the browser window narrow to see the phone layout (2 columns).
3. Button on each photo top-left: "zugeschnitten" (box filled) / "ganzes Foto" (whole photo)
4. "Speichern" (bottom right) - writes the order + whole-photo choice into `dolls.json` and rebuilds the page (takes a few seconds)
5. Stop with `Ctrl+C` in the terminal, then `./publish`

- Only runs on your laptop, nothing goes online until you publish.
- Descriptions/prices are kept when saving. Edit those in `dolls.json` as before - to see them in arrange mode, restart it.
- New photos added while it runs: stop (`Ctrl+C`) and start it again.
- Saving rewrites `dolls.json` with its own neat formatting.

## Messages from the script

- `WARN: ... skipped (only jpg/png/webp supported...)` - wrong format, export as jpg
- `WARN: dolls.json lists "x.jpg" but no such photo` - typo in `file` or photo missing
- `Error: "a" and "b" are too similar, rename one` - rename a photo
- `SyntaxError ... JSON` - broken `dolls.json`, usually a missing/extra comma or quote
- `Built src/ac/index.html with N dolls` - done

## Changing texts or look

Header text, Instagram links, colors: in `scripts/build-ac.ts` (the `html` part at the bottom). Change there, then `npm run ac` again. Editing `src/ac/index.html` directly gets overwritten.

## Setup notes

- Needs Node (already installed). First time on a new computer: `npm install` in the `dodadolls` folder.
- `sharp` is pinned to 0.35.5 (older 0.34 has a security issue).
- The QR code points to `https://dodadolls.com/ac`. It was made once and is not part of `npm run ac`.
