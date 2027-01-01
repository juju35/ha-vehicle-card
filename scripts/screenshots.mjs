// Renders the cards with mock data and saves the README screenshots and GIFs (lease, bike-wind, bike-alert).
// Usage: npm run build && npm run screenshots  (CHROMIUM_PATH=/path/to/chrome to use another browser;
// ffmpeg and ffprobe must be on the PATH: GIF, map shots' palette and the pixel comparison below).
// A file is only rewritten when its decoded pixels change: a rerun that renders the same image (another
// zlib or ffmpeg build gives other bytes for the same pixels) leaves the committed file untouched.
// The map card uses the OpenStreetMap tiles kept in scripts/tiles (committed, no network needed); a tile
// missing there, after a change of positions or zoom, is downloaded once and should be committed too.
import { execFileSync } from "node:child_process";
import { chromium, request } from "playwright";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Fixed date, time zone and locale: the mock data and the rendered texts (lease, "updated 32 min ago", days
// left) are the same on every run, so the screenshots only change when the cards do.
process.env.TZ = "Europe/Paris";
const NOW = new Date("2026-10-29T10:00:00+01:00").getTime();

const root = fileURLToPath(new URL("..", import.meta.url));
const cardJs = readFileSync(`${root}dist/vehicle-card.js`, "utf8");

const THEMES = {
  light: {
    "--primary-background-color": "#e8eaed",
    "--secondary-background-color": "#ececec",
    "--card-background-color": "#ffffff",
    "--primary-text-color": "#212121",
    "--secondary-text-color": "#727272",
    "--divider-color": "rgba(0,0,0,.12)",
  },
  dark: {
    "--primary-background-color": "#111111",
    "--secondary-background-color": "#282828",
    "--card-background-color": "#1c1c1c",
    "--primary-text-color": "#e1e1e1",
    "--secondary-text-color": "#9b9b9b",
    "--divider-color": "rgba(225,225,225,.12)",
  },
};
const COMMON = {
  "--primary-color": "#03a9f4",
  "--info-color": "#039be5",
  "--success-color": "#43a047",
  "--warning-color": "#ffa600",
  "--error-color": "#db4437",
  "--text-primary-color": "#ffffff",
};

// Minimal stand-ins for Home Assistant's <ha-card> and <ha-icon> (Material Design Icons paths below).
const haElements = (icons) => `
const ICONS = ${JSON.stringify(icons)};
customElements.define("ha-card", class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML =
      "<style>:host{display:block;background:var(--card-background-color);border-radius:12px;" +
      "border:1px solid var(--divider-color);color:var(--primary-text-color);overflow:hidden}</style><slot></slot>";
  }
});
customElements.define("ha-icon", class extends HTMLElement {
  static get observedAttributes() { return ["icon"]; }
  connectedCallback() { this._draw(); }
  attributeChangedCallback() { this._draw(); }
  _draw() {
    const path = ICONS[(this.getAttribute("icon") || "").replace("mdi:", "")] || "";
    this.style.display = "inline-flex";
    this.innerHTML = '<svg viewBox="0 0 24 24" style="width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px);fill:currentColor"><path d="' + path + '"/></svg>';
  }
});`;

const pageHtml = (theme, width) => `<!doctype html><html><head><meta charset="utf-8">
<style>
  :root { ${Object.entries({ ...THEMES[theme], ...COMMON }).map(([k, v]) => `${k}:${v};`).join("")} }
  body { margin: 0; padding: 16px; background: var(--primary-background-color); color: var(--primary-text-color);
         font-family: Roboto, "Segoe UI", Helvetica, Arial, sans-serif; width: ${width}px; }
</style></head><body><div id="root"></div></body></html>`;

// ── Map tiles ───────────────────────────────────────────────────────────────
// Pages come from this made-up origin: the map card finds Leaflet and MapLibre at /hacsfiles/ha-vehicle-card/
// (its default when its own <script> has no src), and the tiles at /tiles/.
const ORIGIN = "https://card.test";
const TILES = `${root}scripts/tiles`;
const USER_AGENT = "ha-vehicle-card screenshots (+https://github.com/juju35/ha-vehicle-card)";
let http = null;

// The catalogue, from a fixed release: a later one must not change the captures by itself.
const CATALOGUE = "https://cdn.jsdelivr.net/gh/juju35/vehicle-images@1/";
const CATALOGUE_RELEASE = CATALOGUE.replace("@1/", "@1.0.0/");
const drawings = new Map();
function catalogueFile(path) {
  if (!drawings.has(path)) {
    drawings.set(path, (async () => {
      http ??= await request.newContext({ extraHTTPHeaders: { "User-Agent": USER_AGENT } });
      const resp = await http.get(CATALOGUE_RELEASE + path, { timeout: 30000 });
      if (!resp.ok()) throw new Error(`${CATALOGUE_RELEASE}${path}: HTTP ${resp.status()}`);
      return resp.body();
    })());
  }
  return drawings.get(path);
}

// One OpenStreetMap tile, from scripts/tiles or downloaded once (tile usage policy: identify, cache).
async function osmTile(z, x, y) {
  const path = `${TILES}/${z}/${x}/${y}.png`;
  if (!existsSync(path)) {
    const url = `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
    http ??= await request.newContext({ extraHTTPHeaders: { "User-Agent": USER_AGENT } });
    let resp;
    try {
      resp = await http.get(url, { timeout: 30000 });
    } catch (err) {
      throw new Error(`${url}: ${err.message.split("\n")[0]}`);
    }
    if (!resp.ok()) throw new Error(`${url}: HTTP ${resp.status()}`);
    mkdirSync(`${TILES}/${z}/${x}`, { recursive: true });
    writeFileSync(path, await resp.body());
    console.log(`downloaded scripts/tiles/${z}/${x}/${y}.png`);
  }
  return readFileSync(path);
}

// Tile z/x/y at 512 px from its four children, drawn in a helper page, so the map stays sharp at 2x.
async function retinaTile(helper, z, x, y) {
  const children = [];
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    children.push([dx, dy, (await osmTile(z + 1, 2 * x + dx, 2 * y + dy)).toString("base64")]);
  }
  const data = await helper.evaluate(async (tiles) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext("2d");
    for (const [dx, dy, b64] of tiles) {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      ctx.drawImage(img, 256 * dx, 256 * dy);
    }
    return canvas.toDataURL("image/png").split(",")[1];
  }, children);
  return Buffer.from(data, "base64");
}

// Renders each shot { file, type, theme, width, config, hass?, after? } into screenshots/<file>.png.
// extra: more stand-in elements, as script source.
export async function render(shots, { icons = {}, hass = {}, extra = "" } = {}) {
  // --disable-partial-raster: whole tiles are redrawn, so anti-aliased edges never depend on the frames drawn before.
  const browser = await chromium.launch({
    args: ["--disable-partial-raster"],
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  });
  const context = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 1000, height: 2000 }, timezoneId: "Europe/Paris", locale: "en-US" });
  // Fake clock that keeps running (Leaflet fades the map tiles in with the current time), set back to NOW
  // before each shot.
  await context.clock.install({ time: NOW });
  const helper = await context.newPage();
  const errors = [];
  await context.route(`${ORIGIN}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    const tile = path.match(/^\/tiles\/(\d+)\/(\d+)\/(\d+)\.png$/);
    const lib = path.match(/^\/hacsfiles\/ha-vehicle-card\/([\w.-]+\.js)$/);
    const pic = path.match(/^\/pictures\/([\w.-]+\.webp)$/);
    try {
      if (tile) await route.fulfill({ body: await retinaTile(helper, ...tile.slice(1).map(Number)), contentType: "image/png" });
      else if (lib) await route.fulfill({ body: readFileSync(`${root}dist/${lib[1]}`), contentType: "text/javascript" });
      else if (pic) await route.fulfill({ body: readFileSync(`${root}scripts/pictures/${pic[1]}`), contentType: "image/webp" });
      else await route.fulfill({ body: pageHtml(path.slice(1) === "dark" ? "dark" : "light", Number(new URL(route.request().url()).searchParams.get("width")) || 420), contentType: "text/html" });
    } catch (err) {
      errors.push(err.message);
      await route.abort();
    }
  });
  await context.route(`${CATALOGUE}**`, async (route) => {
    const path = route.request().url().slice(CATALOGUE.length);
    try {
      await route.fulfill({ body: await catalogueFile(path), contentType: path.endsWith(".svg") ? "image/svg+xml" : "application/json", headers: { "Access-Control-Allow-Origin": "*" } });
    } catch (err) {
      errors.push(err.message);
      await route.abort();
    }
  });
  const page = await context.newPage();
  let current = "";
  page.on("pageerror", (err) => console.error(`${current}: ${err.message}`));
  for (const s of shots) {
    current = s.gif ? `${s.file}.gif` : s.file;
    await page.clock.setSystemTime(NOW);
    await page.goto(`${ORIGIN}/${s.theme}?width=${s.width}`);
    await page.addScriptTag({ content: haElements(icons) + extra });
    await page.addScriptTag({ content: cardJs });
    await page.evaluate(
      ({ type, config, setup, hass, dark }) => {
        const el = document.createElement(type);
        // setup: a part of the visual editor, which is not a card.
        if (setup) el.setup(setup);
        else el.setConfig({ type: `custom:${type}`, ...config });
        el.hass = { states: {}, entities: {}, devices: {}, language: "en", locale: { language: "en" },
                    themes: { darkMode: dark }, callService: async () => {},
                    callWS: async (msg) => (msg.type === "recorder/statistics_during_period" && hass.mockStatistics) ||
                      (msg.type === "call_service" && msg.service === "get_image_url" && hass.mockVolvoImage && { response: { images: [{ type: "exterior_front_left", url: hass.mockVolvoImage }] } }) || ({}), ...hass };
        document.getElementById("root").appendChild(el);
      },
      { type: s.type, config: s.config || {}, setup: s.setup, hass: { ...hass, ...(s.hass || {}) }, dark: s.theme === "dark" }
    );
    if (s.after) await s.after(page);
    if (s.type === "renault-map-card") {
      // Every tile loaded and the fit animation over; stops at the first tile that can't be had.
      const loaded = () => page.evaluate(() => {
        const tiles = [...document.querySelector("renault-map-card").shadowRoot.querySelectorAll(".leaflet-tile")];
        return tiles.length > 0 && tiles.every((t) => t.complete && t.classList.contains("leaflet-tile-loaded"));
      });
      for (let i = 0; !errors.length && !(await loaded()); i++) {
        if (i > 300) throw new Error(`${s.file}: map tiles still loading after 60 s`);
        await page.waitForTimeout(200);
      }
      await page.waitForTimeout(800);
    }
    if (errors.length) throw new Error(`Screenshots not made, map tiles or drawings unreachable: ${errors[0]}`);
    await page.waitForTimeout(400);
    if (s.gif) {
      await (s.record || leaseGif)(page, s);
      continue;
    }
    // The card with the 16 px page padding around it, on the theme background.
    const box = await page.locator("#root").boundingBox();
    const out = `${root}screenshots/${s.file}.png`;
    const tmp = `${out}.new.png`;
    await page.screenshot({
      path: tmp,
      clip: { x: 0, y: 0, width: s.width + 32, height: Math.ceil(box.height) + 32 },
      animations: "disabled",
    });
    if (s.type === "renault-map-card") quantize(tmp);
    replaceIfChanged(tmp, out);
  }
  await http?.dispose();
  await browser.close();
}

// Decoded RGBA pixels of every frame, with the size: PNG and GIF files with the same image compare equal
// whatever their bytes. A GIF also keeps its frame durations (a timing change is a change).
function pixels(file) {
  const probe = execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:frame=duration_time",
    "-of", "csv=p=0", file,
  ]).toString();
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", "rgba", "-"],
    { maxBuffer: 1 << 30 });
  return { probe, raw };
}

// Moves tmp onto out unless out already holds the same pixels, in which case tmp is dropped.
function replaceIfChanged(tmp, out) {
  const name = out.slice(root.length);
  if (existsSync(out)) {
    const a = pixels(tmp);
    const b = pixels(out);
    if (a.probe === b.probe && a.raw.equals(b.raw)) {
      rmSync(tmp);
      console.log(`${name} unchanged`);
      return;
    }
  }
  renameSync(tmp, out);
  console.log(name);
}

// The map shots are mostly map tiles: a 256 colour palette (no dithering, bit exact so a rerun gives the same
// file) brings them from about 1 MB to under 450 KB each with no visible change. Needs ffmpeg, like the GIF.
function quantize(file) {
  const tmp = `${file}.tmp.png`;
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error", "-i", file,
    "-vf", "split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=none",
    "-fflags", "+bitexact", "-flags:v", "+bitexact", "-pred", "mixed", tmp,
  ]);
  renameSync(tmp, file);
}

// Records the lease section folding and unfolding as a looping screenshots/<file>.gif (needs ffmpeg
// on the PATH). The card re-renders in place on each toggle, so the GIF alternates the two settled
// states: unfolded with the pace, projection and chart, then folded back. The canvas is sized on the
// unfolded card, the taller of the two.
// Records the bike's own animations (wind, alert waves) in the header as a looping screenshots/<file>.gif: each one
// goes through whole cycles of its own in BIKE_GIF_S seconds, set frame by frame (never the clock); the slow ones
// (clouds, stars) stay still, their cycle would not fit.
const BIKE_GIF_S = 2.4;
async function bikeGif(page, s) {
  const dir = mkdtempSync(join(tmpdir(), "rn-frames-"));
  const fps = 20;
  const frames = Math.round(BIKE_GIF_S * fps);
  const box = await page.locator("#root").boundingBox();
  const clip = { x: 0, y: 0, width: s.width + 32, height: Math.ceil(box.height) + 32 };
  for (let i = 0; i < frames; i++) {
    await page.evaluate(
      ({ type, part, ms }) => {
        for (const a of document.querySelector(type).shadowRoot.getAnimations()) {
          a.pause();
          const d = a.effect.getComputedTiming().duration;
          a.currentTime = /^vc-(wind|blink)$/.test(a.animationName) ? part * Math.round(ms / d) * d : 0;
        }
      },
      { type: s.type, part: i / frames, ms: BIKE_GIF_S * 1000 },
    );
    await page.screenshot({ path: join(dir, `${String(i).padStart(3, "0")}.png`), clip, animations: "allow" });
  }
  const out = `${root}screenshots/${s.file}.gif`;
  const tmp = `${out}.new.gif`;
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error", "-framerate", String(fps), "-i", join(dir, "%03d.png"),
    "-vf", `scale=${clip.width * 2}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=192[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`,
    "-fflags", "+bitexact", "-flags:v", "+bitexact", "-loop", "0", tmp,
  ]);
  rmSync(dir, { recursive: true });
  replaceIfChanged(tmp, out);
}

async function leaseGif(page, s) {
  const toggle = () => page.evaluate((type) => {
    document.querySelector(type).shadowRoot.querySelector("[data-lease-toggle]").click();
  }, s.type);
  const dir = mkdtempSync(join(tmpdir(), "rn-frames-"));
  await toggle();
  await page.waitForTimeout(800); // mileage statistics fetched, chart drawn
  const box = await page.locator("#root").boundingBox();
  const clip = { x: 0, y: 0, width: s.width + 32, height: Math.ceil(box.height) + 32 };
  await page.screenshot({ path: join(dir, "open.png"), clip, animations: "disabled" });
  await toggle();
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(dir, "closed.png"), clip, animations: "disabled" });
  // Folded 1.6 s, unfolded 2.8 s, looping. The last entry repeats so concat honours the duration.
  writeFileSync(join(dir, "frames.txt"),
    "file 'closed.png'\nduration 1.6\nfile 'open.png'\nduration 2.8\nfile 'open.png'\n");
  const out = `${root}screenshots/${s.file}.gif`;
  const tmp = `${out}.new.gif`;
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error", "-fflags", "+bitexact", "-f", "concat", "-safe", "0", "-i", join(dir, "frames.txt"),
    "-vf", `scale=${clip.width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`,
    "-flags:v", "+bitexact", "-loop", "0", tmp,
  ]);
  rmSync(dir, { recursive: true });
  replaceIfChanged(tmp, out);
}

const icons = {
  "access-point-network": "M4.93,3.93C3.12,5.74 2,8.24 2,11C2,13.76 3.12,16.26 4.93,18.07L6.34,16.66C4.89,15.22 4,13.22 4,11C4,8.79 4.89,6.78 6.34,5.34L4.93,3.93M19.07,3.93L17.66,5.34C19.11,6.78 20,8.79 20,11C20,13.22 19.11,15.22 17.66,16.66L19.07,18.07C20.88,16.26 22,13.76 22,11C22,8.24 20.88,5.74 19.07,3.93M7.76,6.76C6.67,7.85 6,9.35 6,11C6,12.65 6.67,14.15 7.76,15.24L9.17,13.83C8.45,13.11 8,12.11 8,11C8,9.89 8.45,8.89 9.17,8.17L7.76,6.76M16.24,6.76L14.83,8.17C15.55,8.89 16,9.89 16,11C16,12.11 15.55,13.11 14.83,13.83L16.24,15.24C17.33,14.15 18,12.65 18,11C18,9.35 17.33,7.85 16.24,6.76M12,9A2,2 0 0,0 10,11A2,2 0 0,0 12,13A2,2 0 0,0 14,11A2,2 0 0,0 12,9M11,15V19H10A1,1 0 0,0 9,20H2V22H9A1,1 0 0,0 10,23H14A1,1 0 0,0 15,22H22V20H15A1,1 0 0,0 14,19H13V15H11Z",
  "access-point-network-off": "M14.83,13.83C15.55,13.11 16,12.11 16,11C16,9.89 15.55,8.89 14.83,8.17L16.24,6.76C17.33,7.85 18,9.35 18,11C18,12.65 17.33,14.15 16.24,15.24L14.83,13.83M14,11A2,2 0 0,0 12,9C11.4,9 10.87,9.27 10.5,9.68L13.32,12.5C13.73,12.13 14,11.6 14,11M17.66,16.66L19.07,18.07C20.88,16.26 22,13.76 22,11C22,8.24 20.88,5.74 19.07,3.93L17.66,5.34C19.11,6.78 20,8.79 20,11C20,13.22 19.11,15.22 17.66,16.66M22,21.18V20H20.82L22,21.18M20.27,22L21,22.73L19.73,24L17.73,22H15A1,1 0 0,1 14,23H10A1,1 0 0,1 9,22H2V20H9A1,1 0 0,1 10,19H11V15.27L8.34,12.61C8.54,13.07 8.82,13.5 9.17,13.83L7.76,15.24C6.67,14.15 6,12.65 6,11C6,10.77 6,10.54 6.04,10.31L4.37,8.64C4.14,9.39 4,10.18 4,11C4,13.22 4.89,15.22 6.34,16.66L4.93,18.07C3.12,16.26 2,13.76 2,11C2,9.61 2.29,8.28 2.81,7.08L1,5.27L2.28,4L3.7,5.42L5.15,6.87L6.63,8.35V8.35L8.17,9.9L10.28,12L11,12.71L18.27,20H18.28L20.28,22H20.27M15.73,20L13,17.27V19H14A1,1 0 0,1 15,20H15.73Z",
  "clock-check-outline": "M23.5 17L18.5 22L15 18.5L16.5 17L18.5 19L22 15.5L23.5 17M13.1 19.9C12.7 20 12.4 20 12 20C7.6 20 4 16.4 4 12S7.6 4 12 4 20 7.6 20 12C20 12.4 20 12.7 19.9 13.1C20.6 13.2 21.2 13.4 21.8 13.7C21.9 13.1 22 12.6 22 12C22 6.5 17.5 2 12 2S2 6.5 2 12C2 17.5 6.5 22 12 22C12.6 22 13.2 21.9 13.7 21.8C13.4 21.3 13.2 20.6 13.1 19.9M15.6 14.1L12.5 12.3V7H11V13L14.5 15.1C14.8 14.7 15.2 14.4 15.6 14.1Z",
  "clock-outline": "M12,20A8,8 0 0,0 20,12A8,8 0 0,0 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20M12,2A10,10 0 0,1 22,12A10,10 0 0,1 12,22C6.47,22 2,17.5 2,12A10,10 0 0,1 12,2M12.5,7V12.25L17,14.92L16.25,16.15L11,13V7H12.5Z",
  "cloud-off-outline": "M19.8 22.6L17.15 20H6.5Q4.2 20 2.6 18.4T1 14.5Q1 12.58 2.19 11.08 3.38 9.57 5.25 9.15 5.33 8.95 5.4 8.76 5.5 8.57 5.55 8.35L1.4 4.2L2.8 2.8L21.2 21.2M6.5 18H15.15L7.1 9.95Q7.05 10.23 7.03 10.5 7 10.73 7 11H6.5Q5.05 11 4.03 12.03 3 13.05 3 14.5 3 15.95 4.03 17 5.05 18 6.5 18M11.13 14M21.6 18.75L20.15 17.35Q20.58 17 20.79 16.54 21 16.08 21 15.5 21 14.45 20.27 13.73 19.55 13 18.5 13H17V11Q17 8.93 15.54 7.46 14.08 6 12 6 11.33 6 10.7 6.16 10.07 6.33 9.5 6.68L8.05 5.23Q8.93 4.63 9.91 4.31 10.9 4 12 4 14.93 4 16.96 6.04 19 8.07 19 11 20.73 11.2 21.86 12.5 23 13.78 23 15.5 23 16.5 22.63 17.31 22.25 18.15 21.6 18.75M14.83 12.03Z",
  "history": "M13.5,8H12V13L16.28,15.54L17,14.33L13.5,12.25V8M13,3A9,9 0 0,0 4,12H1L4.96,16.03L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3",
  "check": "M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z",
  "engine": "M7,4V6H10V8H7L5,10V13H3V10H1V18H3V15H5V18H8L10,20H18V16H20V19H23V9H20V12H18V8H12V6H15V4H7Z",
  "engine-off": "M3.78,2.5L21.5,20.22L20.23,21.5L18,19.27V20H10L8,18H5V15H3V18H1V10H3V13H5V10L6.87,8.14L2.5,3.77L3.78,2.5M20,9V12H18V8H12V6H15V4H7.82L22.82,19H23V9H20Z",
  "refresh": "M17.65,6.35C16.2,4.9 14.21,4 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20C15.73,20 18.84,17.45 19.73,14H17.65C16.83,16.33 14.61,18 12,18A6,6 0 0,1 6,12A6,6 0 0,1 12,6C13.66,6 15.14,6.69 16.22,7.78L13,11H20V4L17.65,6.35Z",
  "arrow-expand": "M10,21V19H6.41L10.91,14.5L9.5,13.09L5,17.59V14H3V21H10M14.5,10.91L19,6.41V10H21V3H14V5H17.59L13.09,9.5L14.5,10.91Z",
  "arrow-collapse": "M19.5,3.09L15,7.59V4H13V11H20V9H16.41L20.91,4.5L19.5,3.09M4,13V15H7.59L3.09,19.5L4.5,20.91L9,16.41V20H11V13H4Z",
  "air-conditioner": "M6.59,0.66C8.93,-1.15 11.47,1.06 12.04,4.5C12.47,4.5 12.89,4.62 13.27,4.84C13.79,4.24 14.25,3.42 14.07,2.5C13.65,0.35 16.06,-1.39 18.35,1.58C20.16,3.92 17.95,6.46 14.5,7.03C14.5,7.46 14.39,7.89 14.16,8.27C14.76,8.78 15.58,9.24 16.5,9.06C18.63,8.64 20.38,11.04 17.41,13.34C15.07,15.15 12.53,12.94 11.96,9.5C11.53,9.5 11.11,9.37 10.74,9.15C10.22,9.75 9.75,10.58 9.93,11.5C10.35,13.64 7.94,15.39 5.65,12.42C3.83,10.07 6.05,7.53 9.5,6.97C9.5,6.54 9.63,6.12 9.85,5.74C9.25,5.23 8.43,4.76 7.5,4.94C5.37,5.36 3.62,2.96 6.59,0.66M5,16H7A2,2 0 0,1 9,18V24H7V22H5V24H3V18A2,2 0 0,1 5,16M5,18V20H7V18H5M12.93,16H15L12.07,24H10L12.93,16M18,16H21V18H18V22H21V24H18A2,2 0 0,1 16,22V18A2,2 0 0,1 18,16Z",
  "battery-charging": "M16.67,4H15V2H9V4H7.33A1.33,1.33 0 0,0 6,5.33V20.66C6,21.4 6.6,22 7.33,22H16.66C17.4,22 18,21.4 18,20.67V5.33C18,4.6 17.4,4 16.67,4M11,20V14.5H9L13,7V12.5H15",
  "battery-high": "M16 20H8V6H16M16.67 4H15V2H9V4H7.33C6.6 4 6 4.6 6 5.33V20.67C6 21.4 6.6 22 7.33 22H16.67C17.41 22 18 21.41 18 20.67V5.33C18 4.6 17.4 4 16.67 4M15 16H9V19H15V16M15 7H9V10H15V7M15 11.5H9V14.5H15V11.5Z",
  "bullhorn": "M12,8H4A2,2 0 0,0 2,10V14A2,2 0 0,0 4,16H5V20A1,1 0 0,0 6,21H8A1,1 0 0,0 9,20V16H12L17,20V4L12,8M21.5,12C21.5,13.71 20.54,15.26 19,16V8C20.53,8.75 21.5,10.3 21.5,12Z",
  "car": "M5,11L6.5,6.5H17.5L19,11M17.5,16A1.5,1.5 0 0,1 16,14.5A1.5,1.5 0 0,1 17.5,13A1.5,1.5 0 0,1 19,14.5A1.5,1.5 0 0,1 17.5,16M6.5,16A1.5,1.5 0 0,1 5,14.5A1.5,1.5 0 0,1 6.5,13A1.5,1.5 0 0,1 8,14.5A1.5,1.5 0 0,1 6.5,16M18.92,6C18.72,5.42 18.16,5 17.5,5H6.5C5.84,5 5.28,5.42 5.08,6L3,12V20A1,1 0 0,0 4,21H5A1,1 0 0,0 6,20V19H18V20A1,1 0 0,0 19,21H20A1,1 0 0,0 21,20V12L18.92,6Z",
  "car-multiple": "M8,11L9.5,6.5H18.5L20,11M18.5,16A1.5,1.5 0 0,1 17,14.5A1.5,1.5 0 0,1 18.5,13A1.5,1.5 0 0,1 20,14.5A1.5,1.5 0 0,1 18.5,16M9.5,16A1.5,1.5 0 0,1 8,14.5A1.5,1.5 0 0,1 9.5,13A1.5,1.5 0 0,1 11,14.5A1.5,1.5 0 0,1 9.5,16M19.92,6C19.71,5.4 19.14,5 18.5,5H9.5C8.86,5 8.29,5.4 8.08,6L6,12V20A1,1 0 0,0 7,21H8A1,1 0 0,0 9,20V19H19V20A1,1 0 0,0 20,21H21A1,1 0 0,0 22,20V12L19.92,6M14.92,3C14.71,2.4 14.14,2 13.5,2H4.5C3.86,2 3.29,2.4 3.08,3L1,9V17A1,1 0 0,0 2,18H3A1,1 0 0,0 4,17V12.91C3.22,12.63 2.82,11.77 3.1,11C3.32,10.4 3.87,10 4.5,10H4.57L5.27,8H3L4.5,3.5H15.09L14.92,3Z",
  "car-door": "M19,14H16V16H19V14M22,21H3V11L11,3H21A1,1 0 0,1 22,4V21M11.83,5L5.83,11H20V5H11.83Z",
  "car-light-high": "M13,4.8C9,4.8 9,19.2 13,19.2C17,19.2 22,16.5 22,12C22,7.5 17,4.8 13,4.8M13.1,17.2C12.7,16.8 12,15 12,12C12,9 12.7,7.2 13.1,6.8C16,6.9 20,8.7 20,12C20,15.3 16,17.1 13.1,17.2M2,5H9.5C9.3,5.4 9,5.8 8.9,6.4C8.8,6.6 8.8,6.8 8.7,7H2V5M8,11H2V9H8.2C8.1,9.6 8.1,10.3 8,11M8.7,17C8.9,17.8 9.2,18.4 9.6,19H2.1V17H8.7M8.2,15H2V13H8C8.1,13.7 8.1,14.4 8.2,15Z",
  "car-off": "M20.5,19.85L6.41,5.76L2.41,1.76L1.11,3L4.57,6.46L3,11V19A1,1 0 0,0 4,20H5A1,1 0 0,0 6,19V18H16.11L20.84,22.73L22.11,21.46L20.5,19.85M6.5,15A1.5,1.5 0 0,1 5,13.5A1.5,1.5 0 0,1 6.5,12A1.5,1.5 0 0,1 8,13.5A1.5,1.5 0 0,1 6.5,15M5,10L5.78,7.67L8.11,10H5M17.5,5.5L19,10H13.2L16.12,12.92C16.5,12.17 17.37,11.86 18.12,12.21C18.87,12.57 19.18,13.47 18.83,14.21C18.68,14.5 18.43,14.77 18.12,14.92L21,17.8V11L18.92,5C18.71,4.4 18.14,4 17.5,4H7.2L8.7,5.5H17.5Z",
  "car-tire-alert": "M11,13H13V15H11V13M11,5H13V11H11V5M17,4.76C18.86,6.19 20,8.61 20,11C20,14 18.33,16.64 15.86,18H8.14C5.67,16.64 4,14 4,11C4,8.61 5.09,6.17 7,4.76V2H5V3.86C3.15,5.68 2,8.2 2,11C2,13.8 3.15,16.32 5,18.14V22H7V20H9V22H11V20H13V22H15V20H17V22H19V18.14C20.85,16.32 22,13.8 22,11C22,8.2 20.85,5.68 19,3.86V2H17V4.76Z",
  "alert-circle-outline": "M11,15H13V17H11V15M11,7H13V13H11V7M12,2C6.47,2 2,6.5 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20Z",
  "check-circle-outline": "M12 2C6.5 2 2 6.5 2 12S6.5 22 12 22 22 17.5 22 12 17.5 2 12 2M12 20C7.59 20 4 16.41 4 12S7.59 4 12 4 20 7.59 20 12 16.41 20 12 20M16.59 7.58L10 14.17L7.41 11.59L6 13L10 17L18 9L16.59 7.58Z",
  "chevron-down": "M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z",
  "chevron-up": "M7.41,15.41L12,10.83L16.59,15.41L18,14L12,8L6,14L7.41,15.41Z",
  "file-sign": "M19.7 12.9L14 18.6H11.7V16.3L17.4 10.6L19.7 12.9M23.1 12.1C23.1 12.4 22.8 12.7 22.5 13L20 15.5L19.1 14.6L21.7 12L21.1 11.4L20.4 12.1L18.1 9.8L20.3 7.7C20.5 7.5 20.9 7.5 21.2 7.7L22.6 9.1C22.8 9.3 22.8 9.7 22.6 10C22.4 10.2 22.2 10.4 22.2 10.6C22.2 10.8 22.4 11 22.6 11.2C22.9 11.5 23.2 11.8 23.1 12.1M3 20V4H10V9H15V10.5L17 8.5V8L11 2H3C1.9 2 1 2.9 1 4V20C1 21.1 1.9 22 3 22H15C16.1 22 17 21.1 17 20H3M11 17.1C10.8 17.1 10.6 17.2 10.5 17.2L10 15H8.5L6.4 16.7L7 14H5.5L4.5 19H6L8.9 16.4L9.5 18.7H10.5L11 18.6V17.1Z",
  "chevron-right": "M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z",
  "counter": "M4,4H20A2,2 0 0,1 22,6V18A2,2 0 0,1 20,20H4A2,2 0 0,1 2,18V6A2,2 0 0,1 4,4M4,6V18H11V6H4M20,18V6H18.76C19,6.54 18.95,7.07 18.95,7.13C18.88,7.8 18.41,8.5 18.24,8.75L15.91,11.3L19.23,11.28L19.24,12.5L14.04,12.47L14,11.47C14,11.47 17.05,8.24 17.2,7.95C17.34,7.67 17.91,6 16.5,6C15.27,6.05 15.41,7.3 15.41,7.3L13.87,7.31C13.87,7.31 13.88,6.65 14.25,6H13V18H15.58L15.57,17.14L16.54,17.13C16.54,17.13 17.45,16.97 17.46,16.08C17.5,15.08 16.65,15.08 16.5,15.08C16.37,15.08 15.43,15.13 15.43,15.95H13.91C13.91,15.95 13.95,13.89 16.5,13.89C19.1,13.89 18.96,15.91 18.96,15.91C18.96,15.91 19,17.16 17.85,17.63L18.37,18H20M8.92,16H7.42V10.2L5.62,10.76V9.53L8.76,8.41H8.92V16Z",
  "directions": "M14,14.5V12H10V15H8V11A1,1 0 0,1 9,10H14V7.5L17.5,11M21.71,11.29L12.71,2.29H12.7C12.31,1.9 11.68,1.9 11.29,2.29L2.29,11.29C1.9,11.68 1.9,12.32 2.29,12.71L11.29,21.71C11.68,22.09 12.31,22.1 12.71,21.71L21.71,12.71C22.1,12.32 22.1,11.68 21.71,11.29Z",
  "ev-station": "M19.77,7.23L19.78,7.22L16.06,3.5L15,4.56L17.11,6.67C16.17,7.03 15.5,7.93 15.5,9A2.5,2.5 0 0,0 18,11.5C18.36,11.5 18.69,11.42 19,11.29V18.5A1,1 0 0,1 18,19.5A1,1 0 0,1 17,18.5V14A2,2 0 0,0 15,12H14V5A2,2 0 0,0 12,3H6A2,2 0 0,0 4,5V21H14V13.5H15.5V18.5A2.5,2.5 0 0,0 18,21A2.5,2.5 0 0,0 20.5,18.5V9C20.5,8.31 20.22,7.68 19.77,7.23M18,10A1,1 0 0,1 17,9A1,1 0 0,1 18,8A1,1 0 0,1 19,9A1,1 0 0,1 18,10M8,18V13.5H6L10,6V11H12L8,18Z",
  "gas-station": "M18,10A1,1 0 0,1 17,9A1,1 0 0,1 18,8A1,1 0 0,1 19,9A1,1 0 0,1 18,10M12,10H6V5H12M19.77,7.23L19.78,7.22L16.06,3.5L15,4.56L17.11,6.67C16.17,7 15.5,7.93 15.5,9A2.5,2.5 0 0,0 18,11.5C18.36,11.5 18.69,11.42 19,11.29V18.5A1,1 0 0,1 18,19.5A1,1 0 0,1 17,18.5V14C17,12.89 16.1,12 15,12H14V5C14,3.89 13.1,3 12,3H6C4.89,3 4,3.89 4,5V21H14V13.5H15.5V18.5A2.5,2.5 0 0,0 18,21A2.5,2.5 0 0,0 20.5,18.5V9C20.5,8.31 20.22,7.68 19.77,7.23Z",
  "gas-station-off-outline": "M1 4.27L2.28 3L6 6.72L21 21.72L19.73 23L17.72 21C16.56 20.85 15.65 19.94 15.5 18.78L14 17.27V21H4V7.27L1 4.27M19.77 7.23C20.22 7.68 20.5 8.31 20.5 9L20.5 18.67L19 17.18V11.29C18.69 11.42 18.36 11.5 18 11.5C16.62 11.5 15.5 10.38 15.5 9C15.5 7.93 16.17 7.03 17.11 6.67L15 4.56L16.06 3.5L19.78 7.22L19.77 7.23M11.82 10H12V5H6.82L5.06 3.24C5.34 3.09 5.66 3 6 3H12C13.1 3 14 3.9 14 5V12H15C16.1 12 17 12.9 17 14V15.18L11.82 10M6 10H6.73L6 9.27V10M6 12V19H12V15.27L8.73 12H6M18 10C18.55 10 19 9.55 19 9C19 8.45 18.55 8 18 8C17.45 8 17 8.45 17 9C17 9.55 17.45 10 18 10Z",
  "gesture-tap-button": "M13 5C15.21 5 17 6.79 17 9C17 10.5 16.2 11.77 15 12.46V11.24C15.61 10.69 16 9.89 16 9C16 7.34 14.66 6 13 6S10 7.34 10 9C10 9.89 10.39 10.69 11 11.24V12.46C9.8 11.77 9 10.5 9 9C9 6.79 10.79 5 13 5M20 20.5C19.97 21.32 19.32 21.97 18.5 22H13C12.62 22 12.26 21.85 12 21.57L8 17.37L8.74 16.6C8.93 16.39 9.2 16.28 9.5 16.28H9.7L12 18V9C12 8.45 12.45 8 13 8S14 8.45 14 9V13.47L15.21 13.6L19.15 15.79C19.68 16.03 20 16.56 20 17.14V20.5M20 2H4C2.9 2 2 2.9 2 4V12C2 13.11 2.9 14 4 14H8V12L4 12L4 4H20L20 12H18V14H20V13.96L20.04 14C21.13 14 22 13.09 22 12V4C22 2.9 21.11 2 20 2Z",
  "home": "M10,20V14H14V20H19V12H22L12,3L2,12H5V20H10Z",
  "home-map-marker": "M12,3L2,12H5V20H19V12H22L12,3M12,7.7C14.1,7.7 15.8,9.4 15.8,11.5C15.8,14.5 12,18 12,18C12,18 8.2,14.5 8.2,11.5C8.2,9.4 9.9,7.7 12,7.7M12,10A1.5,1.5 0 0,0 10.5,11.5A1.5,1.5 0 0,0 12,13A1.5,1.5 0 0,0 13.5,11.5A1.5,1.5 0 0,0 12,10Z",
  "information-outline": "M11,9H13V7H11M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17Z",
  "lock-open-variant-outline": "M10 13C11.1 13 12 13.89 12 15C12 16.11 11.11 17 10 17S8 16.11 8 15 8.9 13 10 13M18 1C15.24 1 13 3.24 13 6V8H4C2.9 8 2 8.9 2 10V20C2 21.1 2.9 22 4 22H16C17.1 22 18 21.1 18 20V10C18 8.9 17.1 8 16 8H15V6C15 4.34 16.34 3 18 3S21 4.34 21 6V8H23V6C23 3.24 20.76 1 18 1M16 10V20H4V10H16Z",
  "lock-outline": "M12,17C10.89,17 10,16.1 10,15C10,13.89 10.89,13 12,13A2,2 0 0,1 14,15A2,2 0 0,1 12,17M18,20V10H6V20H18M18,8A2,2 0 0,1 20,10V20A2,2 0 0,1 18,22H6C4.89,22 4,21.1 4,20V10C4,8.89 4.89,8 6,8H7V6A5,5 0 0,1 12,1A5,5 0 0,1 17,6V8H18M12,3A3,3 0 0,0 9,6V8H15V6A3,3 0 0,0 12,3Z",
  "map-marker": "M12,11.5A2.5,2.5 0 0,1 9.5,9A2.5,2.5 0 0,1 12,6.5A2.5,2.5 0 0,1 14.5,9A2.5,2.5 0 0,1 12,11.5M12,2A7,7 0 0,0 5,9C5,14.25 12,22 12,22C12,22 19,14.25 19,9A7,7 0 0,0 12,2Z",
  "map-marker-multiple": "M14,11.5A2.5,2.5 0 0,0 16.5,9A2.5,2.5 0 0,0 14,6.5A2.5,2.5 0 0,0 11.5,9A2.5,2.5 0 0,0 14,11.5M14,2C17.86,2 21,5.13 21,9C21,14.25 14,22 14,22C14,22 7,14.25 7,9A7,7 0 0,1 14,2M5,9C5,13.5 10.08,19.66 11,20.81L10,22C10,22 3,14.25 3,9C3,5.83 5.11,3.15 8,2.29C6.16,3.94 5,6.33 5,9Z",
  "map-marker-distance": "M6.5,8.11C5.61,8.11 4.89,7.39 4.89,6.5A1.61,1.61 0 0,1 6.5,4.89C7.39,4.89 8.11,5.61 8.11,6.5V6.5A1.61,1.61 0 0,1 6.5,8.11M6.5,2C4,2 2,4 2,6.5C2,9.87 6.5,14.86 6.5,14.86C6.5,14.86 11,9.87 11,6.5C11,4 9,2 6.5,2M17.5,8.11A1.61,1.61 0 0,1 15.89,6.5C15.89,5.61 16.61,4.89 17.5,4.89C18.39,4.89 19.11,5.61 19.11,6.5A1.61,1.61 0 0,1 17.5,8.11M17.5,2C15,2 13,4 13,6.5C13,9.87 17.5,14.86 17.5,14.86C17.5,14.86 22,9.87 22,6.5C22,4 20,2 17.5,2M17.5,16C16.23,16 15.1,16.8 14.68,18H9.32C8.77,16.44 7.05,15.62 5.5,16.17C3.93,16.72 3.11,18.44 3.66,20C4.22,21.56 5.93,22.38 7.5,21.83C8.35,21.53 9,20.85 9.32,20H14.69C15.24,21.56 16.96,22.38 18.5,21.83C20.08,21.28 20.9,19.56 20.35,18C19.92,16.8 18.78,16 17.5,16V16M17.5,20.5A1.5,1.5 0 0,1 16,19A1.5,1.5 0 0,1 17.5,17.5A1.5,1.5 0 0,1 19,19A1.5,1.5 0 0,1 17.5,20.5Z",
  "power-plug": "M16,7V3H14V7H10V3H8V7H8C7,7 6,8 6,9V14.5L9.5,18V21H14.5V18L18,14.5V9C18,8 17,7 16,7Z",
  "power-plug-off": "M20.84 22.73L15.31 17.2L14.5 18V21H9.5V18L6 14.5V9C6 8.7 6.1 8.41 6.25 8.14L1.11 3L2.39 1.73L22.11 21.46L20.84 22.73M18 14.5V9C18 8 17 7 16 7V3H14V7H10.2L17.85 14.65L18 14.5M10 3H8V4.8L10 6.8V3Z",
  "power-plug-off-outline": "M22.11 21.46L2.39 1.73L1.11 3L6.25 8.14C6.1 8.41 6 8.7 6 9V14.5L9.5 18V21H14.5V18L15.31 17.2L20.84 22.73L22.11 21.46M13.09 16.59L12.67 17H11.33L10.92 16.59L8 13.67V9.89L13.89 15.78L13.09 16.59M12.2 9L10.2 7H14V3H16V7C17 7 18 8 18 9V14.5L17.85 14.65L16 12.8V9.09C16 9.06 15.95 9 15.92 9H12.2M10 6.8L8 4.8V3H10V6.8Z",
  "battery-heart-variant": "M16.67 4H15V2H9V4H7.33A1.34 1.34 0 0 0 6 5.33V20.67A1.34 1.34 0 0 0 7.33 22H16.67A1.34 1.34 0 0 0 18 20.67V5.33A1.34 1.34 0 0 0 16.67 4M12.58 15.64L12 16.17L11.42 15.64C9.36 13.77 8 12.54 8 11A2.18 2.18 0 0 1 10.2 8.8A2.4 2.4 0 0 1 12 9.63A2.4 2.4 0 0 1 13.8 8.8A2.18 2.18 0 0 1 16 11C16 12.54 14.64 13.77 12.58 15.64Z",
  "shield-car": "M14.42 7.5L16 11H8L9.42 7.5H14.42M9 12C8.45 12 8 12.45 8 13S8.45 14 9 14 10 13.55 10 13 9.55 12 9 12M15 12C14.45 12 14 12.45 14 13S14.45 14 15 14 16 13.55 16 13 15.55 12 15 12M21 5V11C21 16.55 17.16 21.74 12 23C6.84 21.74 3 16.55 3 11V5L12 1L21 5M18 12L15.84 7C15.64 6.42 15.08 6 14.42 6H9.42C8.76 6 8.2 6.42 8 7L6 12V16C6 16.55 6.45 17 7 17H8C8.55 17 9 16.55 9 16V15H15V16C15 16.55 15.45 17 16 17H17C17.55 17 18 16.55 18 16V12Z",
  "speedometer": "M12,16A3,3 0 0,1 9,13C9,11.88 9.61,10.9 10.5,10.39L20.21,4.77L14.68,14.35C14.18,15.33 13.17,16 12,16M12,3C13.81,3 15.5,3.5 16.97,4.32L14.87,5.53C14,5.19 13,5 12,5A8,8 0 0,0 4,13C4,15.21 4.89,17.21 6.34,18.65H6.35C6.74,19.04 6.74,19.67 6.35,20.06C5.96,20.45 5.32,20.45 4.93,20.07V20.07C3.12,18.26 2,15.76 2,13A10,10 0 0,1 12,3M22,13C22,15.76 20.88,18.26 19.07,20.07V20.07C18.68,20.45 18.05,20.45 17.66,20.06C17.27,19.67 17.27,19.04 17.66,18.65V18.65C19.11,17.2 20,15.21 20,13C20,12 19.81,11 19.46,10.1L20.67,8C21.5,9.5 22,11.18 22,13Z",
  "thermometer": "M15 13V5A3 3 0 0 0 9 5V13A5 5 0 1 0 15 13M12 4A1 1 0 0 1 13 5V8H11V5A1 1 0 0 1 12 4Z",
  "bicycle-electric": "M19 7C18.44 7 17.91 7.11 17.41 7.28L14.46 1.5H11V3H13.54L14.42 4.72L12 10.13L10.23 5.95C10.5 5.85 10.74 5.58 10.74 5.25C10.74 4.84 10.41 4.5 10 4.5H8C7.58 4.5 7.24 4.84 7.24 5.25S7.58 6 8 6H8.61L10.86 11.25H9.92C9.56 8.85 7.5 7 5 7C2.24 7 0 9.24 0 12S2.24 17 5 17C7.5 17 9.56 15.15 9.92 12.75H12.5L15.29 6.43L16.08 7.96C14.82 8.87 14 10.34 14 12C14 14.76 16.24 17 19 17S24 14.76 24 12 21.76 7 19 7M5 15.5C3.07 15.5 1.5 13.93 1.5 12S3.07 8.5 5 8.5C6.67 8.5 8.07 9.68 8.41 11.25H4V12.75H8.41C8.07 14.32 6.67 15.5 5 15.5M19 15.5C17.07 15.5 15.5 13.93 15.5 12C15.5 10.92 16 9.97 16.77 9.33L18.57 12.85L19.89 12.13L18.1 8.63C18.39 8.56 18.69 8.5 19 8.5C20.93 8.5 22.5 10.07 22.5 12S20.93 15.5 19 15.5M11 20H7L13 23V21H17L11 18V20Z",
  "battery-alert": "M13 14H11V8H13M13 18H11V16H13M16.7 4H15V2H9V4H7.3C6.6 4 6 4.6 6 5.3V20.6C6 21.4 6.6 22 7.3 22H16.6C17.3 22 17.9 21.4 17.9 20.7V5.3C18 4.6 17.4 4 16.7 4Z",
  "wrench-clock": "M10 6.2C10 4.3 8.8 2.6 7 2V5.7H4V2C2.2 2.6 1 4.3 1 6.2C1 8.1 2.2 9.8 4 10.4V21.4C4 21.8 4.2 22 4.5 22H6.5C6.8 22 7 21.8 7 21.5V10.5C8.8 9.9 10 8.2 10 6.2M16 8C16 8 15.9 8 16 8C12.1 8.1 9 11.2 9 15C9 18.9 12.1 22 16 22S23 18.9 23 15 19.9 8 16 8M16 20C13.2 20 11 17.8 11 15S13.2 10 16 10 21 12.2 21 15 18.8 20 16 20M15 11V16L18.6 18.2L19.4 17L16.5 15.3V11H15Z",
  "shield-check": "M10,17L6,13L7.41,11.59L10,14.17L16.59,7.58L18,9M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1Z",
  "shield-off-outline": "M1,4.27L3,6.27V11C3,16.55 6.84,21.74 12,23C13.87,22.54 15.57,21.56 16.97,20.24L19.23,22.5L20.5,21.22L2.28,3L1,4.27M12,21C8.25,20 5,15.54 5,11.22V8.27L15.59,18.86C14.53,19.89 13.3,20.65 12,21M21,5V11C21,13.28 20.35,15.5 19.23,17.4L17.77,15.95C18.54,14.5 19,12.84 19,11.22V6.3L12,3.18L7.16,5.34L5.65,3.82L12,1L21,5Z",
  "map-marker-path": "M18,15A3,3 0 0,1 21,18A3,3 0 0,1 18,21C16.69,21 15.58,20.17 15.17,19H14V17H15.17C15.58,15.83 16.69,15 18,15M18,17A1,1 0 0,0 17,18A1,1 0 0,0 18,19A1,1 0 0,0 19,18A1,1 0 0,0 18,17M18,8A1.43,1.43 0 0,0 19.43,6.57C19.43,5.78 18.79,5.14 18,5.14C17.21,5.14 16.57,5.78 16.57,6.57A1.43,1.43 0 0,0 18,8M18,2.57A4,4 0 0,1 22,6.57C22,9.56 18,14 18,14C18,14 14,9.56 14,6.57A4,4 0 0,1 18,2.57M8.83,17H10V19H8.83C8.42,20.17 7.31,21 6,21A3,3 0 0,1 3,18C3,16.69 3.83,15.58 5,15.17V14H7V15.17C7.85,15.47 8.53,16.15 8.83,17M6,17A1,1 0 0,0 5,18A1,1 0 0,0 6,19A1,1 0 0,0 7,18A1,1 0 0,0 6,17M6,3A3,3 0 0,1 9,6C9,7.31 8.17,8.42 7,8.83V10H5V8.83C3.83,8.42 3,7.31 3,6A3,3 0 0,1 6,3M6,5A1,1 0 0,0 5,6A1,1 0 0,0 6,7A1,1 0 0,0 7,6A1,1 0 0,0 6,5M11,19V17H13V19H11M7,13H5V11H7V13Z",
  "briefcase": "M10,2H14A2,2 0 0,1 16,4V6H20A2,2 0 0,1 22,8V19A2,2 0 0,1 20,21H4C2.89,21 2,20.1 2,19V8C2,6.89 2.89,6 4,6H8V4C8,2.89 8.89,2 10,2M14,6V4H10V6H14Z",
  "home-heart": "M2,12L12,3L22,12H19V20H5V12H2M12,18L12.72,17.34C15.3,15 17,13.46 17,11.57C17,10.03 15.79,8.82 14.25,8.82C13.38,8.82 12.55,9.23 12,9.87C11.45,9.23 10.62,8.82 9.75,8.82C8.21,8.82 7,10.03 7,11.57C7,13.46 8.7,15 11.28,17.34L12,18Z",
  "lightbulb-outline": "M12,2A7,7 0 0,1 19,9C19,11.38 17.81,13.47 16,14.74V17A1,1 0 0,1 15,18H9A1,1 0 0,1 8,17V14.74C6.19,13.47 5,11.38 5,9A7,7 0 0,1 12,2M9,21V20H15V21A1,1 0 0,1 14,22H10A1,1 0 0,1 9,21M12,4A5,5 0 0,0 7,9C7,11.05 8.23,12.81 10,13.58V16H14V13.58C15.77,12.81 17,11.05 17,9A5,5 0 0,0 12,4Z",
};

// Mock Renault integration (Espace, fuel) and Orange Internet On the move data plan.
const entities = {};
const states = {};
const add = (device, platform, id, key, state, attributes = {}) => {
  entities[id] = { entity_id: id, device_id: device, platform, translation_key: key };
  states[id] = { entity_id: id, state, last_changed: new Date(NOW - 32 * 60000).toISOString(), attributes: { friendly_name: id, ...attributes } };
};
const R = (...a) => add("espace", "renault", ...a);
R("sensor.espace_mileage", "mileage", "34497", { device_class: "distance", state_class: "total_increasing", unit_of_measurement: "km" });
R("sensor.espace_fuel_autonomy", "fuel_autonomy", "806", { unit_of_measurement: "km" });
R("sensor.espace_fuel_quantity", "fuel_quantity", "45", { device_class: "volume", unit_of_measurement: "L" });
R("sensor.espace_location_last_activity", "location_last_activity", new Date(NOW - 32 * 60000).toISOString(), { device_class: "timestamp" });
R("device_tracker.espace_location", "location", "home", { latitude: 48.11, longitude: -1.68, friendly_name: "Espace Location" });
R("binary_sensor.espace_lock_status", "lock_status", "off", { device_class: "lock" });
for (const [pos, v] of [["front_left", "2.5"], ["front_right", "2.5"], ["rear_left", "2.4"], ["rear_right", "2.4"]]) {
  R(`sensor.espace_${pos}_pressure`, `${pos}_pressure`, v, { device_class: "pressure", unit_of_measurement: "bar" });
}
R("button.espace_sound_horn", "start_horn", "unknown", { friendly_name: "Espace Sound horn" });
R("button.espace_flash_lights", "start_lights", "unknown", { friendly_name: "Espace Flash lights" });
// Their picture: a car of the catalogue, as chosen in the visual editor.
const CHOSEN = { espace: { model: "renault-espace" }, captur: { model: "renault-captur", paint: "#335688" } };
const C = (...a) => add("captur", "renault", ...a);
C("sensor.captur_mileage", "mileage", "12804", { device_class: "distance", state_class: "total_increasing", unit_of_measurement: "km" });
C("sensor.captur_battery_level", "battery_level", "78", { device_class: "battery", unit_of_measurement: "%" });
C("sensor.captur_battery_autonomy", "battery_autonomy", "38", { unit_of_measurement: "km" });
C("sensor.captur_fuel_autonomy", "fuel_autonomy", "512", { unit_of_measurement: "km" });
C("binary_sensor.captur_plugged_in", "plugged_in", "on", { device_class: "plug" });
C("binary_sensor.captur_charging", "charging", "on", { device_class: "battery_charging" });
C("sensor.captur_charging_remaining_time", "charging_remaining_time", "45", { device_class: "duration", unit_of_measurement: "min" });
C("device_tracker.captur_location", "location", "home", { latitude: 48.11, longitude: -1.68, friendly_name: "Captur Location" });
C("sensor.captur_location_last_activity", "location_last_activity", new Date(NOW - 12 * 60000).toISOString(), { device_class: "timestamp" });
// Mock Teslemetry (Tesla Model 3): no picture from the integration, the Tesla logo in the header, and an extra
// button of the user's own (a wallbox switch) after the car's buttons.
const T = (...a) => add("tesla", "teslemetry", ...a);
T("sensor.model_3_odometer", "vehicle_state_odometer", "41260", { device_class: "distance", state_class: "total_increasing", unit_of_measurement: "km" });
T("sensor.model_3_battery_level", "charge_state_battery_level", "64", { device_class: "battery", unit_of_measurement: "%" });
T("sensor.model_3_battery_range", "charge_state_battery_range", "318", { device_class: "distance", unit_of_measurement: "km" });
T("sensor.model_3_outside_temperature", "climate_state_outside_temp", "9", { device_class: "temperature", unit_of_measurement: "°C" });
T("binary_sensor.model_3_charge_cable", "charge_state_conn_charge_cable", "on", { device_class: "plug" });
T("sensor.model_3_time_to_full_charge", "charge_state_minutes_to_full_charge", "95", { device_class: "duration", unit_of_measurement: "min" });
T("number.model_3_charge_limit", "charge_state_charge_limit_soc", "80", { unit_of_measurement: "%", min: 50, max: 100, step: 1, friendly_name: "Model 3 Charge limit" });
T("binary_sensor.model_3_charging", "charging", "on", { device_class: "battery_charging" });
T("lock.model_3_lock", "vehicle_state_locked", "locked", { friendly_name: "Model 3 Lock" });
T("device_tracker.model_3_location", "location", "home", { latitude: 48.11, longitude: -1.68, friendly_name: "Model 3 Location" });
T("button.model_3_honk_horn", "honk", "unknown", { friendly_name: "Model 3 Honk horn" });
T("button.model_3_flash_lights", "flash_lights", "unknown", { friendly_name: "Model 3 Flash lights" });
// Extra tiles (extra_tiles): entities of another device, so the e-208's own tiles stay as they are.
const XT = (...a) => add("e208_extra", "template", ...a);
// The page has no formatEntityState: the state is written as Home Assistant shows it.
XT("alarm_control_panel.e_208_alarm", "alarm", "Armed away", { friendly_name: "e-208 Alarm" });
XT("sensor.e_208_speed", "speed", "0", { friendly_name: "e-208 Speed", device_class: "speed", unit_of_measurement: "km/h" });
XT("sensor.e_208_battery_soh", "battery_soh", "96", { friendly_name: "e-208 Health", unit_of_measurement: "%", icon: "mdi:battery-heart-variant" });
add("wallbox", "wallbox", "switch.wallbox_pause_resume", "pause_resume", "on", { friendly_name: "Wallbox", icon: "mdi:ev-station" });
// One vehicle per car integration, with the translation keys (or, for mbapi2020, the entity IDs) the integration
// gives, to show what the card reads from each brand (README, "Screenshots"). The pictures are the makers' renders
// (scripts/pictures), given the way each integration
// gives its own: the Volvo action, an image entity (VW Group), the tracker's picture (Stellantis, Toyota), else the
// card's `image` option.
const photoUrl = (dev) => `${ORIGIN}/pictures/${dev}.webp`;
const tracker = (dev, platform, key, state, picture) =>
  add(dev, platform, `device_tracker.${dev}_location`, key, state, { latitude: 48.11, longitude: -1.68, friendly_name: "Location", ...(picture ? { entity_picture: photoUrl(dev) } : {}) });
const btn = (dev, platform, key, name) => add(dev, platform, `button.${dev}_${key}`, key, "unknown", { friendly_name: name });
const rangeKm = () => ({ device_class: "distance", unit_of_measurement: "km" });
const odo = { device_class: "distance", state_class: "total_increasing", unit_of_measurement: "km" };
const pct = { unit_of_measurement: "%" };
const batt = { device_class: "battery", unit_of_measurement: "%" };
// Volvo XC60 Recharge (volvo, built in): plug-in hybrid.
const V = (...a) => add("xc60", "volvo", ...a);
V("sensor.xc60_odometer", "odometer", "38210", odo);
V("sensor.xc60_distance_to_empty_tank", "distance_to_empty_tank", "520", rangeKm());
V("sensor.xc60_fuel_amount", "fuel_amount", "38", { device_class: "volume", unit_of_measurement: "L" });
V("sensor.xc60_battery_charge_level", "battery_charge_level", "85", batt);
V("sensor.xc60_distance_to_empty_battery", "distance_to_empty_battery", "62", rangeKm());
V("lock.xc60_lock", "lock", "locked", { friendly_name: "XC60 Lock" });
tracker("xc60", "volvo", "location", "home");
for (const [k, n] of [["climatization_start", "XC60 Start climatization"], ["honk_flash", "XC60 Honk and flash"], ["engine_start", "XC60 Start engine"]]) btn("xc60", "volvo", k, n);
// Škoda Octavia (myskoda): petrol.
const S = (...a) => add("octavia", "myskoda", ...a);
S("sensor.octavia_mileage", "mileage", "52310", odo);
S("sensor.octavia_fuel_level", "fuel_level", "64", pct);
S("sensor.octavia_outside_temperature", "outside_temperature", "11", { device_class: "temperature", unit_of_measurement: "°C" });
S("lock.octavia_door_lock", "door_lock", "unlocked", { friendly_name: "Octavia Door lock" });
tracker("octavia", "myskoda", "location", "Work");
for (const [k, n] of [["honk_flash", "Octavia Honk and flash"], ["flash", "Octavia Flash"], ["wakeup", "Octavia Wake up"]]) btn("octavia", "myskoda", k, n);
// Subaru Outback (subaru, built in): petrol.
const U = (...a) => add("outback", "subaru", ...a);
U("sensor.outback_odometer", "odometer", "61200", odo);
U("sensor.outback_fuel_level", "fuel_level", "48", pct);
U("lock.outback_door_locks", "door_locks", "locked", { friendly_name: "Outback Door locks" });
tracker("outback", "subaru", "location", "home");
for (const [k, n] of [["remote_start", "Outback Remote start"], ["remote_stop", "Outback Remote stop"]]) btn("outback", "subaru", k, n);
// Peugeot e-208 (stellantis_vehicles): electric, plugged in.
const P = (...a) => add("e208", "stellantis_vehicles", ...a);
P("sensor.e_208_mileage", "mileage", "22140", odo);
P("sensor.e_208_battery", "battery", "72", batt);
P("sensor.e_208_autonomy", "autonomy", "268", rangeKm());
P("binary_sensor.e_208_battery_plugged", "battery_plugged", "on", { device_class: "plug" });
P("binary_sensor.e_208_battery_charging", "battery_charging", "off", { device_class: "battery_charging" });
P("binary_sensor.e_208_preconditioning", "preconditioning", "on", {});
tracker("e208", "stellantis_vehicles", "vehicle", "home", true);
for (const [k, n] of [["horn", "e-208 Horn"], ["lights", "e-208 Lights"], ["charge_start", "e-208 Start charge"], ["doors_lock", "e-208 Lock doors"]]) btn("e208", "stellantis_vehicles", k, n);
// Kia EV6 (kia_uvo): electric, charging.
const K = (...a) => add("ev6", "kia_uvo", ...a);
K("sensor.ev6_odometer", "odometer", "30450", odo);
K("sensor.ev6_ev_battery_percentage", "ev_battery_percentage", "58", batt);
K("sensor.ev6_ev_driving_range", "ev_driving_range", "290", rangeKm());
K("sensor.ev6_ev_estimated_current_charge_duration", "ev_estimated_current_charge_duration", "75", { device_class: "duration", unit_of_measurement: "min" });
K("sensor.ev6_outside_temperature", "outside_temperature", "8", { device_class: "temperature", unit_of_measurement: "°C" });
K("binary_sensor.ev6_ev_battery_is_plugged_in", "ev_battery_is_plugged_in", "on", { device_class: "plug" });
K("binary_sensor.ev6_ev_battery_is_charging", "ev_battery_is_charging", "on", { device_class: "battery_charging" });
K("lock.ev6_door_lock", "door_lock", "locked", { friendly_name: "EV6 Door lock" });
tracker("ev6", "kia_uvo", "location", "home");
for (const [k, n] of [["force_refresh", "EV6 Force refresh"], ["start_hazard_lights", "EV6 Hazard lights"]]) btn("ev6", "kia_uvo", k, n);
// Toyota C-HR Hybrid (toyota): petrol hybrid.
const Y = (...a) => add("chr", "toyota", ...a);
Y("sensor.c_hr_odometer", "odometer", "44870", odo);
Y("sensor.c_hr_fuel_range", "fuel_range", "455", rangeKm());
Y("sensor.c_hr_fuel_level", "fuel_level", "70", pct);
Y("lock.c_hr_door_lock", "door_lock", "locked", { friendly_name: "C-HR Door lock" });
tracker("chr", "toyota", "parking_location", "Station", true);
for (const [k, n] of [["refresh_vehicle_status", "C-HR Refresh vehicle status"], ["sound_buzzer", "C-HR Sound buzzer"]]) btn("chr", "toyota", k, n);
// Volkswagen ID.4 (vag_connect): electric.
const W = (...a) => add("id4", "vag_connect", ...a);
W("sensor.id_4_odometer_km", "odometer_km", "18200", odo);
W("sensor.id_4_battery_soc", "battery_soc", "81", batt);
W("sensor.id_4_electric_range_km", "electric_range_km", "342", rangeKm());
W("sensor.id_4_outside_temp", "outside_temp", "7", { device_class: "temperature", unit_of_measurement: "°C" });
W("binary_sensor.id_4_is_charging", "is_charging", "off", { device_class: "battery_charging" });
W("lock.id_4_door_lock", "door_lock", "locked", { friendly_name: "ID.4 Door lock" });
tracker("id4", "vag_connect", "position", "home");
W("image.id_4_vehicle_render", "vehicle_render", new Date(NOW).toISOString(), { entity_picture: photoUrl("id4") });
for (const [k, n] of [["flash_button", "ID.4 Flash"], ["refresh_button", "ID.4 Refresh"], ["wake_button", "ID.4 Wake up"]]) btn("id4", "vag_connect", k, n);
// CUPRA Formentor e-HYBRID (vag_connect): plug-in hybrid, connected services ending in three weeks.
const X = (...a) => add("formentor", "vag_connect", ...a);
X("sensor.formentor_odometer_km", "odometer_km", "27630", odo);
X("sensor.formentor_combustion_range_km", "combustion_range_km", "610", rangeKm());
X("sensor.formentor_fuel_level", "fuel_level", "55", pct);
X("sensor.formentor_battery_soc", "battery_soc", "100", batt);
X("sensor.formentor_electric_range_km", "electric_range_km", "52", rangeKm());
X("sensor.formentor_subscription_expiry_at", "subscription_expiry_at", new Date(NOW + 21 * 86400000).toISOString(), { device_class: "timestamp" });
X("binary_sensor.formentor_subscription_active", "subscription_active", "on", {});
X("lock.formentor_door_lock", "door_lock", "locked", { friendly_name: "Formentor Door lock" });
tracker("formentor", "vag_connect", "position", "home");
X("image.formentor_vehicle_render", "vehicle_render", new Date(NOW).toISOString(), { entity_picture: photoUrl("formentor") });
for (const [k, n] of [["flash_button", "Formentor Flash"], ["refresh_button", "Formentor Refresh"]]) btn("formentor", "vag_connect", k, n);
// Mercedes-Benz GLC 300 e (mbapi2020): plug-in hybrid; its sensors have no translation keys, read by their entity IDs.
const M = (...a) => add("glc", "mbapi2020", ...a);
M("sensor.glc_odometer", undefined, "35980", odo);
M("sensor.glc_range_liquid", undefined, "480", rangeKm());
M("sensor.glc_fuel_level", undefined, "61", pct);
M("sensor.glc_state_of_charge", undefined, "47", batt);
M("sensor.glc_range_electric", undefined, "48", rangeKm());
M("binary_sensor.glc_charging_active", "chargingactive", "off", { device_class: "battery_charging" });
tracker("glc", "mbapi2020", undefined, "home");
for (const [k, n] of [["btn_preheat_start_now", "GLC Start preheating"], ["btn_sigpos_horn_start_now", "GLC Horn"]]) btn("glc", "mbapi2020", k, n);
// The integrations without a picture of the car get the card's `image` option.
// Age of each value: the ID.4 with the dates vag_connect gives (a recent one, an old one, a value it kept), a value
// without a date and one unavailable.
const capturedAt = (hours) => new Date(NOW - hours * 3600000).toISOString();
const dated = (id, attributes, state = states[id].state) => ({ [id]: { ...states[id], state, attributes: { ...states[id].attributes, ...attributes } } });
const freshHass = { states: { ...states,
  ...dated("sensor.id_4_battery_soc", { data_captured_at: capturedAt(2), freshness_source: "point" }),
  ...dated("sensor.id_4_electric_range_km", { data_captured_at: capturedAt(75), freshness_source: "point" }),
  ...dated("sensor.id_4_odometer_km", { freshness_source: "dataset" }),
  ...dated("sensor.id_4_outside_temp", {}, "unavailable"),
  ...dated("device_tracker.id4_location", { position_captured_at: capturedAt(2) }) } };
// A petrol GMC by OnStar2MQTT (MQTT discovery: English names, no translation keys, the car's verdict in the attributes).
const GM = (id, state, attributes = {}, device = "terrain") => add(device, "mqtt", id, undefined, state, { friendly_name: id, last_updated: new Date(NOW - 25 * 60000).toISOString(), ...attributes });
const GREEN = { status: "NOMINAL", status_color: "GREEN" };
GM("sensor.2016_gmc_terrain_odo_read", "32150.5", { ...odo, state_class: "total" });
GM("sensor.2016_gmc_terrain_trip_a_odo", "425.8", rangeKm());
GM("sensor.2016_gmc_terrain_fuel_range", "485", rangeKm());
GM("sensor.2016_gmc_terrain_fuel_remaining", "42.3", { device_class: "volume_storage", unit_of_measurement: "L" });
GM("sensor.2016_gmc_terrain_fuel_level", "70.5", { ...pct, ...GREEN });
for (const [at, kpa, psi, more] of [["left_front", "235", "34", GREEN], ["right_front", "238", "35", GREEN], ["left_rear", "188", "27", { status: "LOW", status_color: "YELLOW" }], ["right_rear", "231", "34", GREEN]]) {
  GM(`sensor.2016_gmc_terrain_${at}_tire_pressure`, kpa, { unit_of_measurement: "kPa", ...more });
  GM(`sensor.2016_gmc_terrain_${at}_tire_pressure_in_psi`, psi, { unit_of_measurement: "psi", ...more });
  GM(`sensor.2016_gmc_terrain_${at}_tire_pressure_status`, "TPM_STATUS_NOMINAL", more);
}
GM("sensor.2016_gmc_terrain_eol_read", "72.5", { ...pct, ...GREEN });
GM("sensor.2016_gmc_terrain_brake_fluid_low", "FALSE", GREEN);
GM("sensor.2016_gmc_terrain_washer_fluid_low", "TRUE", { status: "LOW", status_color: "YELLOW" });
GM("sensor.2016_gmc_terrain_lv_battery_status", "GOOD");
GM("device_tracker.2016_gmc_terrain", "home", { latitude: 48.11, longitude: -1.68 }, null);
GM("sensor.2016_gmc_terrain_command_status_monitor_sensors_polling_status_timestamp", new Date(NOW - 25 * 60000).toISOString(), { device_class: "timestamp" }, "terrain_status");
GM("binary_sensor.2016_gmc_terrain_command_status_monitor_sensors_polling_status_successful", "off", { device_class: "problem" }, "terrain_status");
for (const [name, icon] of [["LockDoor", "car-door-lock"], ["UnlockDoor", "car-door-lock-open"], ["Start", "car-key"], ["CancelStart", "car-off"], ["AlertFlash", "car-light-alert"], ["Diagnostics", "car-info"], ["DumpDiagnostics", "bug-outline"]])
  GM(`button.2016_gmc_terrain_command_${name.toLowerCase()}`, "unknown", { friendly_name: `2016 GMC Terrain Command ${name}`, icon: `mdi:${icon}` });
GM("script.warm_up_the_car", "off", { friendly_name: "Warm up the car", icon: "mdi:car-seat-heater" }, "scripts");

const brandConfig = (d) => ({ device_id: d, ...(["tesla", "octavia", "outback", "ev6", "glc"].includes(d) ? { image: photoUrl(d) } : {}) });
const O = (...a) => add("orange", "orange_internet_on_the_move", ...a);
O("sensor.orange_left_data_percentage", "left_data_percentage", "61", { unit_of_measurement: "%" });
O("sensor.orange_left_data", "left_data", "3.1", { unit_of_measurement: "GB" });
O("sensor.orange_initial_data", "initial_data", "5", { unit_of_measurement: "GB" });
O("sensor.orange_expiry_date", "expiry_date", new Date(NOW + 18 * 86400000).toISOString(), { device_class: "timestamp" });
O("sensor.orange_plan_type", "plan_type", "recurring");

const devices = {
  espace: { id: "espace", name: "AB123CD", name_by_user: "Espace", model: "Espace vi", manufacturer: "Renault" },
  captur: { id: "captur", name: "EF456GH", name_by_user: "Captur", model: "Captur ii", manufacturer: "Renault" },
  tesla: { id: "tesla", name: "Model 3", model: "Model 3", manufacturer: "Tesla" },
  wallbox: { id: "wallbox", name: "Wallbox", manufacturer: "Wallbox" },
  xc60: { id: "xc60", name: "XC60", model: "XC60 Recharge", manufacturer: "Volvo", config_entries: ["volvo_entry"] },
  octavia: { id: "octavia", name: "Octavia", model: "Octavia Combi", manufacturer: "Škoda" },
  outback: { id: "outback", name: "Outback", model: "Outback", manufacturer: "Subaru" },
  e208: { id: "e208", name: "e-208", model: "e-208", manufacturer: "Peugeot" },
  ev6: { id: "ev6", name: "EV6", model: "EV6", manufacturer: "Kia" },
  chr: { id: "chr", name: "C-HR", model: "C-HR Hybrid", manufacturer: "Toyota" },
  id4: { id: "id4", name: "ID.4", model: "ID.4 Pro", manufacturer: "Volkswagen" },
  formentor: { id: "formentor", name: "Formentor", model: "Formentor e-HYBRID", manufacturer: "CUPRA" },
  glc: { id: "glc", name: "GLC", model: "GLC 300 e", manufacturer: "Mercedes-Benz" },
  terrain: { id: "terrain", name: "2016 GMC Terrain", name_by_user: "Terrain", model: "2016 Terrain", manufacturer: "GMC" },
  terrain_status: { id: "terrain_status", name: "2016 GMC Terrain Command Status Monitor Sensors", model: "2016 Terrain", manufacturer: "GMC" },
  orange: { id: "orange", name: "RENAULT Espace", model: "Espace", manufacturer: "Orange" },
};
const hass = { states, entities, devices, user: { name: "Alex" }, services: { volvo: { get_image_url: {} } }, mockVolvoImage: `${ORIGIN}/pictures/xc60.webp` };

// Lease started 22 months ago: daily mileage statistics with weekday / weekend driving.
const leaseStart = new Date(NOW);
leaseStart.setMonth(leaseStart.getMonth() - 22, 1);
leaseStart.setHours(0, 0, 0, 0);
const lease = { start_date: `${leaseStart.getFullYear()}-${String(leaseStart.getMonth() + 1).padStart(2, "0")}-01`, duration: 37, km_per_year: 20000, start_mileage: 12, forecast: 90, extra_km_cost: 0.08 };
const rows = [];
let km = 12;
for (let t = leaseStart.getTime(); t < NOW - 86400000; t += 86400000) {
  const day = new Date(t);
  const summer = day.getMonth() === 7 ? 3 : 1;
  km += (day.getDay() % 6 ? 42 : 95) * summer * (0.6 + ((t / 86400000) * 7919 % 10) / 12);
  rows.push({ start: t, state: Math.round(km) });
}
const scale = (34497 - 12) / (km - 12);
rows.forEach((r) => { r.state = Math.round(12 + (r.state - 12) * scale); });
const leaseHass = { mockStatistics: { "sensor.espace_mileage": rows } };

// Map card: the Captur charging at home, the Espace parked in town, the Model 3 in the centre (vehicles of two
// brands: the car icon in the header). OpenStreetMap raster tiles (like
// map_style: osm) from scripts/tiles; the positions stay inside the area those tiles cover.
const MAP_CONFIG = { pictures: CHOSEN, devices: ["espace", "captur", "tesla"], zoom: 13, map_style: "custom", tile_url: `${ORIGIN}/tiles/{z}/{x}/{y}.png`, tile_attribution: "&copy; OpenStreetMap contributors" };
const mapHass = {
  states: {
    ...states,
    "device_tracker.espace_location": { ...states["device_tracker.espace_location"], state: "not_home", attributes: { ...states["device_tracker.espace_location"].attributes, latitude: 48.118, longitude: -1.6925 } },
    "device_tracker.captur_location": { ...states["device_tracker.captur_location"], attributes: { ...states["device_tracker.captur_location"].attributes, latitude: 48.104, longitude: -1.67 } },
    // Teslemetry gives no picture: the Model 3's tracker has an entity_picture set with customize.
    "device_tracker.model_3_location": { ...states["device_tracker.model_3_location"], attributes: { ...states["device_tracker.model_3_location"].attributes, entity_picture: photoUrl("tesla") } },
    "zone.home": { entity_id: "zone.home", state: "1", attributes: { latitude: 48.104, longitude: -1.67, friendly_name: "Home" } },
  },
};

// The XC60 with a door and a window open, unlocked, its alarm off.
const openHass = (() => {
  const h = { entities: { ...entities }, states: { ...states } };
  const put = (id, key, state, attributes = {}) => {
    h.entities[id] = { entity_id: id, device_id: "xc60", platform: "volvo", translation_key: key };
    h.states[id] = { ...states["lock.xc60_lock"], entity_id: id, state, attributes };
  };
  const open = ["door_front_right", "window_rear_left"];
  for (const kind of ["door", "window"]) for (const place of ["front_left", "front_right", "rear_left", "rear_right"]) put(`binary_sensor.xc60_${kind}_${place}`, `${kind}_${place}`, open.includes(`${kind}_${place}`) ? "on" : "off", { device_class: kind });
  put("alarm_control_panel.xc60_alarm", undefined, "disarmed");
  h.states["lock.xc60_lock"] = { ...states["lock.xc60_lock"], state: "unlocked" };
  return h;
})();

// An e-bike (Stromer, the integration's own keys), with what a bike of another integration adds: ranges by mode and
// the next service (Bosch), a remaining range, and an alarm of the user's own. Nothing gives a picture: the drawing.
const bikeHass = (o = {}) => {
  const list = {};
  const st = {};
  const put = (id, key, state, attributes = {}, device = "bike") => {
    list[id] = { entity_id: id, device_id: device, platform: device === "bike" ? "stromer" : "mqtt", translation_key: key };
    st[id] = { entity_id: id, state, last_changed: new Date(NOW - 3 * 3600000).toISOString(), last_updated: new Date(NOW - 12 * 60000).toISOString(), attributes: { friendly_name: id, ...attributes } };
  };
  put("sensor.city_bike_battery", "battery_soc", o.battery ?? "72", batt);
  put("sensor.city_bike_range", "remaining_range", o.range ?? "54", rangeKm());
  put("sensor.city_bike_distance", "total_distance", "1248", odo);
  put("sensor.city_bike_speed", "bike_speed", o.speed ?? "0", { unit_of_measurement: "km/h" });
  put("sensor.city_bike_assist", "assistance_level", "Tour");
  put("sensor.city_bike_service", "service_due_in_km", "252", rangeKm());
  put("sensor.city_bike_trip", "trip_distance", "6.2", rangeKm());
  put("sensor.city_bike_trip_time", "trip_time", "1140", { unit_of_measurement: "s" });
  for (const [mode, km] of [["Turbo", "29"], ["Sport", "41"], ["Tour", "54"], ["Eco", "82"]]) put(`sensor.city_bike_${mode.toLowerCase()}`, "reachable_range", km, { ...rangeKm(), assist_mode: mode });
  put("binary_sensor.city_bike_lock", "lock_flag", o.speed ? "off" : "on");
  put("binary_sensor.city_bike_theft", "theft_flag", o.theft ? "on" : "off");
  put("switch.city_bike_lock", "lock", "on", { friendly_name: "City bike Lock" });
  put("switch.city_bike_light", "light", "off", { friendly_name: "City bike Light", icon: "mdi:lightbulb-outline" });
  put("device_tracker.city_bike", undefined, o.speed ? "Town centre" : "Home", { friendly_name: "City bike" });
  put("switch.garage_alarm", undefined, "on", {}, "garage");
  const midnight = new Date(NOW).setHours(0, 0, 0, 0);
  const rides = [12.4, 13.1, 0, 18.2, 6.5, 14.7, 12.7].map((change, i) => ({ start: new Date(midnight).setDate(new Date(midnight).getDate() - 6 + i), change }));
  return { entities: list, states: st, devices: { bike: { id: "bike", name: "City bike", model: "ST5", manufacturer: "Stromer" } }, mockStatistics: { "sensor.city_bike_distance": rides } };
};
const bikeConfig = { device_id: "bike", entities: { alarm: "switch.garage_alarm" } };
const bikeRiding = { ...bikeConfig, range_modes: "open", destinations: [{ name: "Work", icon: "mdi:briefcase", distance: 12.4 }, { name: "Family", icon: "mdi:home-heart", distance: 38 }] };

// The visual editor's picture part, opened on the catalogue.
const openCatalogue = async (page) => {
  const picker = page.locator("vehicle-picture-picker");
  await picker.locator('[data-act="open"]').click();
  await picker.locator(".paints").waitFor();
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.querySelector("vehicle-picture-picker").shadowRoot.activeElement?.blur());
  await page.waitForTimeout(1500); // the drawings in sight
};

await render(
  [
    ...["light", "dark"].map((theme) => ({ file: `catalogue${theme === "dark" ? "-dark" : ""}`, type: "vehicle-picture-picker", theme, width: 460, after: openCatalogue,
      setup: { lang: "en", name: "Captur", device: { id: "captur", manufacturer: "Renault", model: "Captur ii" }, value: { car: CHOSEN.captur.model, paint: CHOSEN.captur.paint } } })),
    ...["light", "dark"].flatMap((theme) => {
      const d = theme === "dark" ? "-dark" : "";
      return [
        { file: `bike${d}`, type: "vehicle-card", theme, width: 460, config: { ...bikeConfig, rides: "open" }, hass: bikeHass() },
        { file: `bike-riding${d}`, type: "vehicle-card", theme, width: 460, config: bikeRiding, hass: bikeHass({ speed: "21" }) },
        { file: `mini-bike${d}`, type: "vehicle-mini-card", theme, width: 280, config: bikeConfig, hass: bikeHass() },
        { file: `mini-bike-low${d}`, type: "vehicle-mini-card", theme, width: 280, config: bikeConfig, hass: bikeHass({ battery: "9", range: "6" }) },
        { file: `mini-bike-theft${d}`, type: "vehicle-mini-card", theme, width: 280, config: bikeConfig, hass: bikeHass({ theft: true }) },
        { file: `bike-wind${d}`, gif: true, record: bikeGif, type: "vehicle-mini-card", theme, width: 280, config: bikeConfig, hass: bikeHass({ speed: "21" }) },
        { file: `bike-alert${d}`, gif: true, record: bikeGif, type: "vehicle-mini-card", theme, width: 280, config: bikeConfig, hass: bikeHass({ theft: true }) },
      ];
    }),
    { file: "espace", type: "vehicle-card", theme: "light", width: 460, config: { ...CHOSEN.espace, plate_department: "35" } },
    { file: "espace-dark", type: "vehicle-card", theme: "dark", width: 460, config: { ...CHOSEN.espace, plate_department: "35" } },
    { file: "lease", type: "vehicle-card", theme: "light", width: 460, config: { plate_department: "35", show_image: false, show_data_plan: false, show_actions: false, show_location: false, expand_lease: true, lease }, hass: leaseHass },
    { file: "lease-dark", type: "vehicle-card", theme: "dark", width: 460, config: { plate_department: "35", show_image: false, show_data_plan: false, show_actions: false, show_location: false, expand_lease: true, lease }, hass: leaseHass },
    { file: "lease", gif: true, type: "vehicle-card", theme: "light", width: 460, config: { plate_department: "35", show_image: false, show_data_plan: false, show_actions: false, show_location: false, lease }, hass: leaseHass },
    { file: "lease-dark", gif: true, type: "vehicle-card", theme: "dark", width: 460, config: { plate_department: "35", show_image: false, show_data_plan: false, show_actions: false, show_location: false, lease }, hass: leaseHass },
    ...["light", "dark"].map((theme) => ({ file: `freshness${theme === "dark" ? "-dark" : ""}`, type: "vehicle-card", theme, width: 460, config: { device_id: "id4", freshness: true, show_actions: false }, hass: freshHass })),
    { file: "openings", type: "vehicle-card", theme: "light", width: 460, config: { ...brandConfig("xc60"), show_actions: false }, hass: openHass },
    { file: "openings-dark", type: "vehicle-card", theme: "dark", width: 460, config: { ...brandConfig("xc60"), show_actions: false }, hass: openHass },
    { file: "captur", type: "vehicle-card", theme: "light", width: 460, config: { ...CHOSEN.captur, device_id: "captur", plate_department: "35", show_data_plan: false } },
    { file: "captur-dark", type: "vehicle-card", theme: "dark", width: 460, config: { ...CHOSEN.captur, device_id: "captur", plate_department: "35", show_data_plan: false } },
    { file: "tesla", type: "vehicle-card", theme: "light", width: 460, config: { ...brandConfig("tesla"), buttons: ["switch.wallbox_pause_resume"] } },
    { file: "tesla-dark", type: "vehicle-card", theme: "dark", width: 460, config: { ...brandConfig("tesla"), buttons: ["switch.wallbox_pause_resume"] } },
    { file: "mini-tesla", type: "vehicle-mini-card", theme: "light", width: 280, config: brandConfig("tesla") },
    { file: "mini-tesla-dark", type: "vehicle-mini-card", theme: "dark", width: 280, config: brandConfig("tesla") },
    ...["xc60", "octavia", "outback", "e208", "ev6", "chr", "id4", "formentor", "glc"].flatMap((d) => [
      { file: d, type: "vehicle-card", theme: "light", width: 460, config: brandConfig(d) },
      { file: `${d}-dark`, type: "vehicle-card", theme: "dark", width: 460, config: brandConfig(d) },
      { file: `mini-${d}`, type: "vehicle-mini-card", theme: "light", width: 280, config: brandConfig(d) },
      { file: `mini-${d}-dark`, type: "vehicle-mini-card", theme: "dark", width: 280, config: brandConfig(d) },
    ]),
    // Tyres around the car, diagnostics, and chosen buttons: names, icons, order, and a script (show_vehicle_buttons: false).
    ...["light", "dark"].flatMap((theme) => [
      { file: `terrain${theme === "dark" ? "-dark" : ""}`, type: "vehicle-card", theme, width: 460, config: { ...brandConfig("terrain"), tyre_diagram: true, tyre_unit: "psi", show_vehicle_buttons: false,
        buttons: [{ entity: "button.2016_gmc_terrain_command_start", name: "Remote start" }, { entity: "script.warm_up_the_car", icon: "mdi:heat-wave" }, { entity: "button.2016_gmc_terrain_command_lockdoor", name: "Lock", icon: "mdi:lock-outline" }] } },
      { file: `mini-terrain${theme === "dark" ? "-dark" : ""}`, type: "vehicle-mini-card", theme, width: 280, config: brandConfig("terrain") },
    ]),
    // Extra tiles after the card's own, and a plate typed by hand (the integration does not give it).
    ...["light", "dark"].map((theme) => ({
      file: theme === "dark" ? "extra-tiles-dark" : "extra-tiles", type: "vehicle-card", theme, width: 460,
      config: { ...brandConfig("e208"), plate: "AB-123-CD", show_actions: false, show_location: false,
        extra_tiles: ["alarm_control_panel.e_208_alarm", "sensor.e_208_speed", "sensor.e_208_battery_soh"] },
    })),
    // A plate of another country (plate_country): Luxembourg's, yellow with its EU band.
    ...["light", "dark"].map((theme) => ({
      file: theme === "dark" ? "plate-country-dark" : "plate-country", type: "vehicle-card", theme, width: 460,
      config: { ...CHOSEN.captur, device_id: "captur", plate: "AB1234", plate_country: "L", show_data_plan: false, show_actions: false, show_location: false },
    })),
    { file: "mini", type: "vehicle-mini-card", theme: "light", width: 280, config: { ...CHOSEN.captur, device_id: "captur" } },
    { file: "mini-dark", type: "vehicle-mini-card", theme: "dark", width: 280, config: { ...CHOSEN.captur, device_id: "captur" } },
    // The mini card expanded with its top right button: the full card, at the full card's width.
    ...["light", "dark"].map((theme) => ({
      file: theme === "dark" ? "mini-zoom-dark" : "mini-zoom", type: "vehicle-mini-card", theme, width: 460,
      config: { ...CHOSEN.captur, device_id: "captur", plate_department: "35", show_data_plan: false },
      after: (page) => page.evaluate(() => {
        const root = document.querySelector("vehicle-mini-card").shadowRoot;
        root.querySelector(".zoom").click();
        root.activeElement?.blur(); // a keyboard-like click keeps the focus ring on the button
      }),
    })),
    { file: "map", type: "vehicle-map-card", theme: "light", width: 420, config: MAP_CONFIG, hass: mapHass },
    { file: "map-dark", type: "vehicle-map-card", theme: "dark", width: 420, config: MAP_CONFIG, hass: mapHass },
    // One vehicle: its zone in the pill, its model under the title, its charging post in the scene.
    { file: "map-captur", type: "vehicle-map-card", theme: "light", width: 420, config: { ...MAP_CONFIG, devices: ["captur"], title: "Captur" }, hass: mapHass },
    { file: "map-captur-dark", type: "vehicle-map-card", theme: "dark", width: 420, config: { ...MAP_CONFIG, devices: ["captur"], title: "Captur" }, hass: mapHass },
  ],
  { icons, hass }
);
