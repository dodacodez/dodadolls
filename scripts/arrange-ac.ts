// Local-only arrange mode for the convention page: drag dolls into order (within loose/boxed), toggle "whole photo",
// save writes ac-photos/dolls.json and rebuilds src/ac. Never published.
// Run: npm run ac:arrange  (stop with Ctrl+C)
import { createServer } from "node:http";
import { readFile, writeFile, readdir } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";

type Doll = Record<string, unknown> & { file: string; full?: boolean };
type Placement = { file: string; full: boolean };

const root = join(import.meta.dirname, "..");
const photosDir = join(root, "ac-photos");
const jsonPath = join(photosDir, "dolls.json");
const outDir = join(root, "src/ac");
const port = 4321;
const origin = `http://127.0.0.1:${port}`;
const run = promisify(execFile);

async function build() {
  const { stdout, stderr } = await run(process.execPath, [join(root, "scripts/build-ac.ts")]);
  process.stdout.write(stdout + stderr);
}

const arrangeCss = `
.AC-card { position: relative; cursor: grab; }
.AC-card.AR-dragging { opacity: .3; }
.AR-toggle { position: absolute; top: 6px; left: 6px; z-index: 2; font: inherit; font-size: .8rem; padding: 3px 8px;
  border: 0; border-radius: 10px; background: rgba(0,0,0,.6); color: #fff; cursor: pointer; }
.AR-bar { position: fixed; bottom: 16px; right: 16px; z-index: 10; display: flex; gap: 10px; align-items: center;
  background: #300bb5; color: #fff; padding: 10px 14px; border-radius: 14px; box-shadow: 0 4px 14px rgba(0,0,0,.3); }
.AR-bar button { font: inherit; font-weight: bold; padding: 6px 12px; border: 0; border-radius: 10px; background: hotpink; color: #fff; cursor: pointer; }
.AR-bar button:disabled { opacity: .5; cursor: default; }
`;

const arrangeJs = `
var main = document.querySelector(".AC");
var dragged = null;

var bar = document.createElement("div");
bar.className = "AR-bar";
bar.innerHTML = '<span id="ar-status">Arrange-Modus</span><button id="ar-save">Speichern</button>';
document.body.append(bar);

// no lightbox while arranging
document.addEventListener("click", function (e) { if (e.target.closest(".AC-img")) e.stopPropagation(); }, true);

function label(card) { return card.classList.contains("AC-card--full") ? "ganzes Foto" : "zugeschnitten"; }
for (const card of main.querySelectorAll(".AC-card")) {
  card.draggable = true;
  var t = document.createElement("button");
  t.type = "button";
  t.className = "AR-toggle";
  t.textContent = label(card);
  t.addEventListener("click", function (e) {
    var c = e.target.closest(".AC-card");
    c.classList.toggle("AC-card--full");
    e.target.textContent = label(c);
    changed();
  });
  card.prepend(t);
}

function changed() { document.getElementById("ar-status").textContent = "Nicht gespeichert"; }

main.addEventListener("dragstart", function (e) {
  dragged = e.target.closest(".AC-card");
  dragged.classList.add("AR-dragging");
  e.dataTransfer.setData("text/plain", "");
});
main.addEventListener("dragend", function () { dragged.classList.remove("AR-dragging"); dragged = null; });
main.addEventListener("dragover", function (e) {
  e.preventDefault();
  var over = e.target.closest(".AC-card");
  // loose/boxed is decided by the folder (ac-photos/boxed), so only reorder within a section
  if (!dragged || !over || over === dragged || over.parentNode !== dragged.parentNode) return;
  var r = over.getBoundingClientRect();
  over.parentNode.insertBefore(dragged, e.clientX < r.left + r.width / 2 ? over : over.nextSibling);
  changed();
});

document.getElementById("ar-save").addEventListener("click", async function (e) {
  var status = document.getElementById("ar-status");
  e.target.disabled = true;
  status.textContent = "Speichert + baut Seite neu...";
  var order = [...main.querySelectorAll(".AC-card")].map(function (c) {
    return { file: c.dataset.file, full: c.classList.contains("AC-card--full") };
  });
  var res = await fetch("/save", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(order) });
  e.target.disabled = false;
  status.textContent = res.ok ? "Gespeichert" : "Fehler: " + (await res.text());
});
`;

await build();

createServer(async (req, res) => {
  try {
    // only this browser tab may talk to the server (blocks other websites / DNS rebinding)
    if (req.headers.host !== `127.0.0.1:${port}`) {
      res.writeHead(403).end();
      return;
    }
    if (req.method === "GET" && req.url === "/") {
      const page = await readFile(join(outDir, "index.html"), "utf8");
      res
        .writeHead(200, { "content-type": "text/html; charset=utf-8" })
        .end(page.replace("</body>", `<style>${arrangeCss}</style><script>${arrangeJs}</script></body>`));
      return;
    }
    const img = req.url?.match(/^\/img\/([a-z0-9_-]+-(?:thumb|full)\.webp)$/);
    if (req.method === "GET" && img) {
      res.writeHead(200, { "content-type": "image/webp" }).end(await readFile(join(outDir, "img", img[1])));
      return;
    }
    if (
      req.method === "POST" &&
      req.url === "/save" &&
      req.headers.origin === origin &&
      req.headers["content-type"] === "application/json"
    ) {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 1_000_000) throw new Error("request too big");
      }
      const order: Placement[] = JSON.parse(body);
      const photos = [
        ...(await readdir(photosDir)),
        ...(await readdir(join(photosDir, "boxed")).catch(() => [] as string[])),
      ].map((f) => f.normalize("NFC"));
      if (!Array.isArray(order) || order.some((o) => typeof o.file !== "string" || !photos.includes(o.file))) {
        res.writeHead(400).end("unknown photo, reload the page");
        return;
      }
      const listed: Doll[] = JSON.parse(await readFile(jsonPath, "utf8"));
      const next: Doll[] = order.map((o) => {
        const { full: _, ...entry } = listed.find((d) => String(d.file).normalize("NFC") === o.file) ?? { file: o.file };
        return o.full ? { ...entry, full: true } : entry;
      });
      // keep entries whose photo is missing (typos) so their text isn't lost
      next.push(...listed.filter((d) => !order.some((o) => o.file === String(d.file).normalize("NFC"))));
      await writeFile(jsonPath, JSON.stringify(next, null, 2) + "\n");
      await build();
      res.writeHead(200).end("ok");
      return;
    }
    res.writeHead(404).end();
  } catch (e) {
    console.error(e);
    res.writeHead(500).end(String(e));
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`Arrange mode: ${origin}  (stop with Ctrl+C)`);
  execFile("open", [origin]);
});
