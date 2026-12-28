// ── Catalogue: the drawings of juju35/vehicle-images, served by jsDelivr ─────
// Nothing is asked to jsDelivr before a car is chosen (`car`), or the catalogue opened in the visual editor. A card loads
// the one drawing it shows; the browser keeps it.
import { RN_PICTURE_RETRY } from "./entity-discovery.js";

export var RN_CATALOGUE = 'https://cdn.jsdelivr.net/gh/juju35/vehicle-images@1/';
// An empty picture, in the place of a drawing that loads.
export var RN_BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
export var RN_CATALOGUE_REQUEST = 'https://github.com/juju35/vehicle-images/issues/new?template=model_request.yml';

// The lights and shades of a drawing, as tones of its paint: a * channel + b (README of vehicle-images).
export var RN_TONES = [[1, 0], [0.98, 5.1], [0.93, 17.85], [0.89, 0], [0.75, 63.75], [0.7, 76.5], [0.64, 0], [0.53, 119.85], [0.51, 0]];

export function rnTone(paint, tone) {
  return `#${[0, 2, 4].map((i) => Math.max(0, Math.min(255, Math.round(tone[0] * parseInt(paint.slice(i, i + 2), 16) + tone[1]))).toString(16).padStart(2, '0')).join('')}`;
}

// The drawing in another paint (6 hex digits): each tone of its own paint becomes the same tone of the new one.
export function rnRepaint(svg, paint) {
  var from = /data-paint="([0-9a-f]{6})"/.exec(svg)?.[1];
  if (!from || !paint || from === paint) return svg;
  var own = /data-tones="([\d., ]+)"/.exec(svg)?.[1];
  var tones = own ? own.trim().split(/ +/).map((pair) => pair.split(',').map(Number)) : RN_TONES;
  var map = new Map(tones.map((t) => [rnTone(from, t), rnTone(paint, t)]));
  return svg.replace(/#[0-9a-f]{6}\b/g, (c) => map.get(c) || c);
}

// `paint` as written in the YAML: "#1e3f6d", 1e3f6d, or a number when it only has digits (003000 loses its zeros).
export function rnPaint(paint) {
  var hex = String(paint ?? '').trim().replace(/^#/, '').toLowerCase();
  if (typeof paint === 'number') hex = hex.padStart(6, '0');
  return /^[0-9a-f]{6}$/.test(hex) ? hex : null;
}

export function rnCarFile(car) {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(car ?? '')) ? `${RN_CATALOGUE}cars/${car}.svg` : null;
}

// The picture of a car of the catalogue: its address, null while the drawing loads for the first time (done() is called
// once it is there or has failed), or undefined when there is none, so that the card falls back to the integration's
// picture. done must be the same function at every call of a card: it is kept once.
export var rnCarPictures = {};
export function rnCarPicture(car, paint, done) {
  var file = car ? rnCarFile(car) : null, hex = rnPaint(paint);
  if (!file) return undefined;
  var key = `${car}/${hex || ''}`, hit = rnCarPictures[key];
  if (hit?.url) return hit.url;
  if (!hit) {
    // In its own paint, the browser loads the file itself (rnCarFailed is told when it cannot).
    if (!hex) return file;
    hit = rnCarPictures[key] = { waiters: new Set(), fails: 0 };
    rnAskCar(key, file, hex);
  }
  if (done) hit.waiters.add(done);
  // Failed once: the picture shown instead stays until the drawing is really there.
  return hit.fails ? undefined : null;
}

// Failed: asked again after 2 s, then less and less often.
function rnAskCar(key, file, hex) {
  var hit = rnCarPictures[key];
  var load = hex
    ? fetch(file).then((res) => (res.ok ? res.text() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((svg) => URL.createObjectURL(new Blob([rnRepaint(svg, hex)], { type: 'image/svg+xml' })))
    : new Promise((resolve, reject) => {
      var img = new Image();
      img.onload = () => resolve(file);
      img.onerror = reject;
      img.src = file;
    });
  load.then((url) => {
    rnCarPictures[key] = { url };
    hit.waiters.forEach((fn) => { fn(); });
  }, () => {
    rnCarRetry(key, file, hex);
    if (hit.fails === 1) hit.waiters.forEach((fn) => { fn(); });
  });
}
function rnCarRetry(key, file, hex) {
  var hit = rnCarPictures[key];
  setTimeout(() => rnAskCar(key, file, hex), RN_PICTURE_RETRY[Math.min(hit.fails, RN_PICTURE_RETRY.length - 1)] * 1000);
  hit.fails += 1;
}

// A picture of the page did not load: true when it is a drawing of the catalogue in its own paint, which is then asked
// again here while the card (done) shows its integration's picture.
export function rnCarFailed(url, done) {
  var car = String(url).startsWith(`${RN_CATALOGUE}cars/`) ? url.slice(RN_CATALOGUE.length + 5, -4) : null;
  if (!car) return false;
  var key = `${car}/`;
  if (!rnCarPictures[key]?.waiters) {
    rnCarPictures[key] = { waiters: new Set(), fails: 0 };
    rnCarRetry(key, url, null);
  }
  if (!rnCarPictures[key].waiters.has(done)) {
    rnCarPictures[key].waiters.add(done);
    done();
  }
  return true;
}

// Picture chosen for a vehicle: an address (image), else a car of the catalogue (model, paint). undefined: none chosen.
export function rnChosenPicture(o, done) {
  return o?.image || rnCarPicture(rnCarId(o), o?.paint, done);
}

// Its id in the options: `model`, or `car`, its name before 3.19.
export function rnCarId(o) {
  return o?.model || o?.car;
}

// Every car, read once per page and only by the visual editor.
export var rnCatalogueLoad = null;
export function rnCatalogue() {
  rnCatalogueLoad = rnCatalogueLoad || fetch(`${RN_CATALOGUE}cars.json`)
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((data) => {
      var order = new Intl.Collator('en', { numeric: true });
      return data.cars.filter((c) => rnCarFile(c.id)).map((c) => Object.assign({ key: rnFold(c.brand + c.model) }, c))
        .sort((a, b) => order.compare(a.brand, b.brand) || order.compare(a.model, b.model));
    });
  // Asked again the next time the catalogue is opened.
  rnCatalogueLoad.catch(() => { rnCatalogueLoad = null; });
  return rnCatalogueLoad;
}

export function rnFold(s) {
  return String(s ?? '').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');
}

// "renault-espace" → "Renault Espace", until the catalogue is there with the real names.
export function rnCarLabel(id) {
  return String(id).split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

// The car the device looks like (its manufacturer and model): only a suggestion, put first in the catalogue.
export function rnSuggestCar(cars, device) {
  var maker = rnFold(device?.manufacturer), text = rnFold(`${device?.manufacturer || ''}${device?.model || ''}`);
  var best = null;
  cars.forEach((c) => {
    var brand = rnFold(c.brand), model = rnFold(c.model);
    if (!text.includes(brand) || !rnFold(device?.model).includes(model)) return;
    if (!best || model.length > rnFold(best.model).length) best = c;
  });
  return { car: best, brand: best?.brand || cars.find((c) => maker && (maker.includes(rnFold(c.brand)) || rnFold(c.brand).startsWith(maker)))?.brand || '' };
}
