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
  reserved?: boolean;
  // show the whole photo instead of cropping it to the 3:4 box
  full?: boolean;
  // private note, never shown on the page
  todo?: string;
};

const root = join(import.meta.dirname, "..");
const photosDir = join(root, "ac-photos");
const outDir = join(root, "src/ac");
const imgDir = join(outDir, "img");
// same sharp settings as endopedia's optimize-images.js (webp q90, fit inside, no enlargement)
const sizes = { thumb: 600, full: 1600 };

const imageExt = /\.(jpe?g|png|webp)$/i;
// NFC: macOS can return decomposed umlauts, which would not match dolls.json
const allFiles = (await readdir(photosDir)).filter((f) => !f.startsWith(".")).map((f) => f.normalize("NFC"));
const photos = allFiles.filter((f) => imageExt.test(f)).sort();
for (const f of allFiles) {
  if (f !== "dolls.json" && !imageExt.test(f)) {
    console.warn(`WARN: ${f} skipped (only jpg/png/webp supported, export HEIC as jpg)`);
  }
}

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
for (const doll of dolls) {
  for (const [label, px] of Object.entries(sizes)) {
    const name = `${slugs.get(doll.file)}-${label}.webp`;
    expected.add(name);
    await sharp(join(photosDir, doll.file))
      .autoOrient()
      .resize(px, px, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 90 })
      .toFile(join(imgDir, name));
  }
  console.log(`  ${doll.file}`);
}
// remove generated images of photos that were deleted
for (const f of await readdir(imgDir)) {
  if (/-(thumb|full)\.webp$/.test(f) && !expected.has(f)) await rm(join(imgDir, f));
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

const cards = dolls
  .map((d) => {
    const base = `img/${slugs.get(d.file)}`;
    const caption =
      d.description || d.price
        ? `<figcaption>${d.description ? `<p>${esc(d.description)}</p>` : ""}${
            d.price ? `<span class="AC-price">${esc(d.price)}</span>` : ""
          }</figcaption>`
        : "";
    return `<figure class="AC-card${d.full ? " AC-card--full" : ""}" data-file="${esc(d.file)}">
  <button class="AC-img" data-full="${base}-full.webp"><img src="${base}-thumb.webp" alt="${esc(d.description ?? "Puppe")}" loading="lazy">${
    d.reserved ? `<span class="AC-badge">reserviert</span>` : ""
  }</button>
  ${caption}
</figure>`;
  })
  .join("\n");

const html = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>DodaDolls | Austrian Fashion Doll Convention</title>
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
.AC-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 16px; }
@media (min-width: 700px) { .AC-grid { grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 20px; } }
.AC-card { margin: 0; background: rgba(255,255,255,.1); border-radius: 6px; overflow: hidden; }
.AC-img { position: relative; display: block; width: 100%; padding: 0; border: 0; background: none; cursor: zoom-in; aspect-ratio: 3/4; }
.AC-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
.AC-card--full .AC-img img { object-fit: contain; }
.AC-badge { position: absolute; bottom: 10px; right: 10px; background: hotpink; color: #fff; font-size: .95rem; font-weight: bold;
  text-transform: uppercase; letter-spacing: .04em; padding: 5px 12px; border-radius: 14px; box-shadow: 0 2px 6px rgba(0,0,0,.25); }
.AC-card figcaption { background: #fff; color: rgba(0,0,0,.8); padding: 8px 10px 10px; font-family: "Baloo Tamma 2", cursive; line-height: 1.25; }
.AC-card figcaption p { margin: 2px 0 0; font-size: .95rem; }
.AC-price { display: inline-block; font-family: apercu-pro, -apple-system, system-ui, sans-serif; font-weight: 800; font-size: 1.15rem;
  color: #fff; background: #300bb5; padding: 2px 10px; border-radius: 12px; margin-top: 4px; }
.AC-foot { text-align: center; margin-top: 32px; font-family: "Baloo Tamma 2", cursive; opacity: .85; }
.AC-foot a { color: #fff; }
dialog { border: 0; padding: 0; background: none; max-width: 95vw; max-height: 95vh; }
dialog::backdrop { background: rgba(0,0,0,.8); }
dialog img { max-width: 95vw; max-height: 90vh; display: block; }
</style>
</head>
<body>
<main class="AC">
<a class="AC-ig" href="https://instagram.com/dodadollstore" target="_blank" rel="noopener">Kaufanfragen: @dodadollstore</a>
<header class="AC-head">
  <h1>Austrian Fashion Doll Convention</h1>
  <p>Diese Puppen habe ich bei der Convention mit - komm vorbei und sag Hallo!</p>
</header>
<section class="AC-grid">
${cards}
</section>
<footer class="AC-foot">Kaufanfragen: <a href="https://instagram.com/dodadollstore" target="_blank" rel="noopener">@dodadollstore</a><br>Mehr Puppen &amp; News auf Instagram: <a href="https://instagram.com/dodadolls" target="_blank" rel="noopener">@dodadolls</a></footer>
</main>
<dialog id="lb"><img id="lbimg" alt=""></dialog>
<script>
  document.querySelector(".AC-grid").addEventListener("click", function (e) {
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
