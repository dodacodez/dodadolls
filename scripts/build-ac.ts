// Builds the Austrian Fashion Doll Convention page (dodadolls.com/ac)
// Originals + dolls.json live in ./ac-photos (not published), output goes to ./src/ac
// Run: npm run ac
import { readdir, readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { join, parse } from "node:path";
import sharp from "sharp";

type Doll = {
  file: string;
  description?: string;
  price?: string;
  // show the whole photo instead of cropping it to the 3:4 box
  full?: boolean;
  // shows a "RAR!" tag on the photo
  rare?: boolean;
  // greys the doll out and shows "Verkauft" instead of the price
  sold?: boolean;
  // shows "Reserviert" instead of the price (photo stays in color)
  reserved?: boolean;
  // zooms into the middle of the grid photo, e.g. 1.3 (tap-to-enlarge still shows the whole photo)
  zoom?: number;
  // private note, never shown on the page
  todo?: string;
};

const root = join(import.meta.dirname, "..");
const photosDir = join(root, "ac-photos");
// photos in here go into the "OVP" section
const boxedDir = join(photosDir, "boxed");
// photos in here are shown under the "Am Stand außerdem" line, not as dolls
const standDir = join(photosDir, "stand");
// after the convention: thank-you page without prices and "Kaufanfragen".
// Set to false to revive the sales gallery for the next convention.
const archived = true;
const outDir = join(root, "src/ac");
const imgDir = join(outDir, "img");
// same sharp settings as endopedia's optimize-images.js (webp q90, fit inside, no enlargement)
const sizes = { thumb: 600, full: 1600 };

const imageExt = /\.(jpe?g|png|webp)$/i;
async function imageFiles({ dir }: { dir: string }) {
  // NFC: macOS can return decomposed umlauts, which would not match dolls.json
  const files = (await readdir(dir, { withFileTypes: true }).catch(() => []))
    .filter((e) => e.isFile() && !e.name.startsWith("."))
    .map((e) => e.name.normalize("NFC"));
  for (const f of files) {
    if (f !== "dolls.json" && !imageExt.test(f)) {
      console.warn(`WARN: ${f} skipped (only jpg/png/webp supported, export HEIC as jpg)`);
    }
  }
  return files.filter((f) => imageExt.test(f)).sort();
}
const loosePhotos = await imageFiles({ dir: photosDir });
const boxedPhotos = await imageFiles({ dir: boxedDir });
const standPhotos = await imageFiles({ dir: standDir });
const inBoth = loosePhotos.find((f) => boxedPhotos.includes(f));
if (inBoth) throw new Error(`"${inBoth}" is in ac-photos and in ac-photos/boxed, keep only one`);
const photos = [...loosePhotos, ...boxedPhotos];

const listed: Doll[] = JSON.parse(await readFile(join(photosDir, "dolls.json"), "utf8"));
if (!Array.isArray(listed)) throw new Error("dolls.json must be a list: [ {...}, {...} ]");
for (const d of listed) {
  d.file = String(d.file).normalize("NFC");
  if (d.description !== undefined) d.description = String(d.description);
  if (d.price !== undefined) d.price = String(d.price);
}
for (const d of listed) {
  if (!photos.includes(d.file)) console.warn(`WARN: dolls.json lists "${d.file}" but no such photo`);
  if (d.todo) console.warn(`TODO: ${d.file} - ${d.todo}`);
}
const dolls: Doll[] = [
  ...listed.filter((d) => photos.includes(d.file)),
  ...photos.filter((f) => !listed.some((d) => d.file === f)).map((file) => ({ file })),
];

// URL-safe ASCII output names, e.g. "Süße Midge #2.jpg" -> "s-e-midge-2"
const slugs = new Map<string, string>();
for (const d of dolls) {
  const slug = parse(d.file).name.toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
  const taken = [...slugs].find(([, s]) => s === slug);
  if (taken) throw new Error(`"${d.file}" and "${taken[0]}" are too similar, rename one`);
  slugs.set(d.file, slug);
}

await mkdir(imgDir, { recursive: true });
const expected = new Set<string>();
const standSources = standPhotos.map((f) => ({
  path: join(standDir, f),
  slug: `stand-${parse(f).name.toLowerCase().replace(/[^a-z0-9_-]+/g, "-")}`,
}));
const sources = [
  ...dolls.map((d) => ({
    path: join(boxedPhotos.includes(d.file) ? boxedDir : photosDir, d.file),
    slug: slugs.get(d.file),
  })),
  ...standSources,
];
for (const src of sources) {
  for (const [label, px] of Object.entries(sizes)) {
    const name = `${src.slug}-${label}.webp`;
    expected.add(name);
    await sharp(src.path)
      .autoOrient()
      .resize(px, px, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 90 })
      .toFile(join(imgDir, name));
  }
  console.log(`  ${src.path.slice(photosDir.length + 1)}`);
}
// remove generated images of photos that were deleted
for (const f of await readdir(imgDir)) {
  if (/-(thumb|full)\.webp$/.test(f) && !expected.has(f)) await rm(join(imgDir, f));
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function cards({ boxed }: { boxed: boolean }) {
  return dolls
    .filter((d) => boxedPhotos.includes(d.file) === boxed)
    .map((d) => {
      const base = `img/${slugs.get(d.file)}`;
      const price = d.sold ? "Verkauft" : d.reserved ? "Reserviert" : archived ? undefined : d.price;
      const caption =
        d.description || price
          ? `<figcaption>${d.description ? `<p>${esc(d.description)}</p>` : ""}${
              price ? `<span class="AC-price">${esc(price)}</span>` : ""
            }</figcaption>`
          : "";
      return `<figure class="AC-card${d.full ? " AC-card--full" : ""}${d.sold ? " AC-card--sold" : ""}" data-file="${esc(d.file)}">
  <button class="AC-img" data-full="${base}-full.webp"><img src="${base}-thumb.webp" alt="${esc(d.description ?? "Puppe")}" loading="lazy"${
    d.zoom ? ` style="transform: scale(${Number(d.zoom)})"` : ""
  }>${
    d.rare && !d.sold ? `<span class="AC-rare">rar!</span>` : ""
  }</button>
  ${caption}
</figure>`;
    })
    .join("\n");
}
const boxedCount = dolls.filter((d) => boxedPhotos.includes(d.file)).length;
const looseCount = dolls.length - boxedCount;

const html = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>DodaDolls | ${archived ? "Danke für Deinen Besuch!" : "Austrian Fashion Doll Convention"}</title>
<link rel="icon" type="image/jpeg" href="/images/favicon.jpg">
<link href="https://fonts.googleapis.com/css2?family=Baloo+Tamma+2&display=swap" rel="stylesheet">
<style>
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; color: white; line-height: 1.3;
  font-family: apercu-pro, -apple-system, system-ui, BlinkMacSystemFont, "Helvetica Neue", sans-serif;
  background-color: #8bae00; background-image: linear-gradient(to right top, #04d4f6, #8bae00); background-attachment: fixed; }
img { -webkit-user-select: none; user-select: none; -webkit-user-drag: none; -webkit-touch-callout: none; }
.AC { position: relative; max-width: 1100px; margin: 0 auto; padding: 24px 16px 64px; }
.AC-ig { position: absolute; top: 12px; right: 16px; color: #fff; font-family: "Baloo Tamma 2", cursive; font-size: .9rem;
  text-decoration: none; border: 1px solid rgba(255,255,255,.6); border-radius: 14px; padding: 3px 10px; }
.AC-head { text-align: center; margin-bottom: 24px; padding-top: 28px; }
.AC-head h1 { margin: 0 0 4px; font-size: 2rem; }
.AC-head p { margin: 0; font-family: "Baloo Tamma 2", cursive; font-size: 1.1rem; }
.AC-head--thanks h1 { font-size: 2.8rem; line-height: 1.1; }
.AC-head--thanks .AC-en { font-size: 1.4rem; margin-bottom: 12px; }
html { scroll-behavior: smooth; }
.AC-nav { display: flex; justify-content: center; flex-wrap: wrap; gap: 10px; margin-bottom: 24px; }
.AC-nav a { color: rgba(0,0,0,.8); background: #3effd8; text-decoration: none; font-weight: 800; padding: 8px 16px; border-radius: 16px;
  box-shadow: 0 2px 6px rgba(0,0,0,.2); }
.AC-section { scroll-margin-top: 16px; }
.AC-section + .AC-section { margin-top: 40px; }
.AC-section h2 { text-align: center; margin: 0 0 16px; font-size: 1.5rem; }
.AC-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 16px; }
@media (min-width: 700px) { .AC-grid { grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 20px; } }
.AC-card { margin: 0; background: #fff; border-radius: 6px; overflow: hidden; }
.AC-img { position: relative; overflow: hidden; display: block; width: 100%; padding: 0; border: 0; background: none; cursor: zoom-in; aspect-ratio: 3/4; }
.AC-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
.AC-card--full .AC-img img { object-fit: contain; }
.AC-card--sold .AC-img img { filter: grayscale(1); opacity: .5; }
.AC-card--sold figcaption { color: rgba(0,0,0,.4); }
.AC-rare { position: absolute; bottom: 10px; right: 10px; background: #300bb5; color: #fff; font-size: .95rem; font-weight: 800;
  text-transform: uppercase; letter-spacing: .04em; padding: 5px 12px; border-radius: 14px; box-shadow: 0 2px 6px rgba(0,0,0,.25); }
.AC-card figcaption { background: #fff; color: rgba(0,0,0,.8); padding: 8px 10px 10px; font-family: "Baloo Tamma 2", cursive; line-height: 1.25; }
.AC-card figcaption p { margin: 2px 0 0; font-size: .95rem; }
.AC-price { display: block; font-family: apercu-pro, -apple-system, system-ui, sans-serif; font-weight: 800; font-size: 1.15rem;
  margin-top: 4px; }
.AC-extra { text-align: center; margin: 40px 0 0; font-family: "Baloo Tamma 2", cursive; font-size: 1.2rem; font-weight: bold; }
.AC-stand { display: flex; justify-content: center; flex-wrap: wrap; gap: 16px; margin-top: 16px; }
.AC-stand .AC-img { width: 260px; aspect-ratio: 1; border-radius: 6px; }
.AC-foot { text-align: center; margin-top: 32px; font-family: "Baloo Tamma 2", cursive; color: #222; }
.AC-foot a { color: #300bb5; font-weight: bold; }
.AC-social { position: fixed; bottom: 1em; right: 1em; z-index: 1; padding: 5px; border-radius: 12px; color: #fff;
  background-color: #8bae00; background-image: linear-gradient(to right top, #04d4f6, #49c87b); box-shadow: 0 2px 12px 4px rgba(0,0,0,.1); }
.AC-social svg { display: block; width: 28px; height: 28px; }
dialog { border: 0; padding: 0; background: none; max-width: 95vw; max-height: 95vh; }
dialog::backdrop { background: rgba(0,0,0,.8); }
dialog img { max-width: 95vw; max-height: 90vh; display: block; }
</style>
</head>
<body>
<a class="AC-social" href="https://instagram.com/dodadolls" target="_blank" rel="noopener" aria-label="dodadolls auf Instagram">${await readFile(join(root, "src/images/instagram.svg"), "utf8")}</a>
<main class="AC">
${
  archived
    ? `<header class="AC-head AC-head--thanks">
  <h1>Danke für Deinen Besuch!</h1>
  <p class="AC-en">(Thank You)</p>
  <p>Das waren meine Puppen auf der Austrian Fashion Doll Convention 2026.</p>
</header>`
    : `<a class="AC-ig" href="https://instagram.com/dodadollstore" target="_blank" rel="noopener">Kaufanfragen: @dodadollstore</a>
<header class="AC-head">
  <h1>Austrian Fashion Doll Convention</h1>
  <p>Diese Puppen habe ich bei der Convention mit - komm vorbei und sag Hallo!</p>
</header>`
}
${
  boxedCount
    ? `<nav class="AC-nav">
  <a href="#lose">Lose Puppen (${looseCount})</a>
  <a href="#ovp">OVP (${boxedCount})</a>
</nav>`
    : ""
}
<section class="AC-section" id="lose">
${boxedCount ? "<h2>Lose Puppen</h2>" : ""}
<div class="AC-grid">
${cards({ boxed: false })}
</div>
</section>
${
  boxedCount
    ? `<section class="AC-section" id="ovp">
<h2>OVP</h2>
<div class="AC-grid">
${cards({ boxed: true })}
</div>
</section>`
    : ""
}
<p class="AC-extra">Am Stand ${archived ? "gab es außerdem" : "außerdem"}: Schmuck-Unikate, Kleidung &amp; Sticker</p>
${
  standSources.length
    ? `<div class="AC-stand">${standSources
        .map(
          (s) =>
            `<button class="AC-img" data-full="img/${s.slug}-full.webp"><img src="img/${s.slug}-thumb.webp" alt="Schmuck, Kleidung &amp; Sticker am Stand" loading="lazy"></button>`,
        )
        .join("")}</div>`
    : ""
}
<footer class="AC-foot">${
  archived
    ? `Instagram: <a href="https://instagram.com/dodadolls" target="_blank" rel="noopener">@dodadolls</a> · <a href="https://instagram.com/dodadollstore" target="_blank" rel="noopener">@dodadollstore</a>`
    : `Kaufanfragen: <a href="https://instagram.com/dodadollstore" target="_blank" rel="noopener">@dodadollstore</a><br>Mehr Puppen &amp; News auf Instagram: <a href="https://instagram.com/dodadolls" target="_blank" rel="noopener">@dodadolls</a>`
}</footer>
</main>
<dialog id="lb"><img id="lbimg" alt=""></dialog>
<script>
  document.querySelector(".AC").addEventListener("click", function (e) {
    const btn = e.target.closest(".AC-img");
    if (!btn) return;
    lbimg.src = btn.dataset.full;
    lb.showModal();
  });
  lb.addEventListener("click", function () { lb.close(); });
</script>
</body>
</html>
`;

await writeFile(join(outDir, "index.html"), html);
console.log(`Built src/ac/index.html with ${dolls.length} dolls`);
