// The catalogue of drawings (src/catalogue.js) and the pictures chosen in the options.
import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { source } from "./source.mjs";

const SVG = '<svg data-paint="a1a5ab"><stop stop-color="#a1a5ab"/><stop stop-color="#bdc0c4"/><path fill="#112233"/></svg>';

function load(reply) {
  const defined = {};
  const asked = [];
  const blobs = [];
  const ctx = {
    HTMLElement: class { dispatchEvent(ev) { (this.events ||= []).push(ev); } },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    customElements: { get: (n) => defined[n], define: (n, c) => { defined[n] = c; } },
    document: { documentElement: { lang: "en" }, createElement: () => ({}), querySelector: () => null, addEventListener() {}, removeEventListener() {} },
    location: { href: "http://localhost/" },
    console: { info() {} },
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    fetch: (url) => { asked.push(url); return reply(url); },
    Blob: class { constructor(parts) { this.text = parts.join(""); } },
    URL: Object.assign(function URL() {}, { createObjectURL: (b) => `blob:${blobs.push(b.text)}` }),
    Intl,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(source, ctx);
  return { ctx, defined, asked, blobs };
}
const ok = () => Promise.resolve({ ok: true, text: () => Promise.resolve(SVG) });
const settle = () => new Promise((resolve) => { setImmediate(resolve); });

test("a card without `car` asks nothing to the catalogue", () => {
  const { ctx, asked } = load(ok);
  assert.equal(ctx.rnChosenPicture({}), undefined);
  assert.equal(ctx.rnChosenPicture({ paint: "#1e3f6d" }), undefined);
  assert.equal(ctx.rnChosenPicture({ image: "/local/car.png", car: "renault-espace" }), "/local/car.png", "image wins over car");
  assert.equal(ctx.rnChosenPicture({ car: "../../evil" }), undefined, "only a plain id");
  assert.deepEqual(asked, []);
});

test("a car in its own paint is the file itself, another paint is recomputed once", async () => {
  const { ctx, asked, blobs } = load(ok);
  assert.equal(ctx.rnChosenPicture({ car: "renault-espace" }), `${ctx.RN_CATALOGUE}cars/renault-espace.svg`);
  assert.deepEqual(asked, []);
  let redrawn = 0;
  const done = () => { redrawn += 1; };
  const night = { car: "renault-espace", paint: "#1E3F6D" };
  assert.equal(ctx.rnChosenPicture(night, done), null, "loading");
  assert.equal(ctx.rnChosenPicture(night, done), null, "asked once");
  await settle();
  assert.equal(asked.length, 1);
  assert.ok(redrawn >= 1);
  assert.equal(ctx.rnChosenPicture(night), "blob:1");
  assert.match(blobs[0], /#1e3f6d/);
  assert.match(blobs[0], /#627999/, "the light tone follows");
  assert.match(blobs[0], /#112233/, "other colours stay");
  assert.doesNotMatch(blobs[0], /stop-color="#(a1a5ab|bdc0c4)"/);
});

test("jsDelivr unreachable: the integration's picture is shown, the drawing is asked again later", async () => {
  const { ctx, asked } = load(() => Promise.reject(new Error("offline")));
  const o = { car: "renault-espace", paint: "1e3f6d" };
  assert.equal(ctx.rnChosenPicture(o), null);
  await settle();
  assert.equal(ctx.rnChosenPicture(o), undefined, "falls back");
  assert.equal(asked.length, 1, "not at once");
  ctx.rnCarPictures["renault-espace/1e3f6d"].retryAt = 0;
  assert.equal(ctx.rnChosenPicture(o), null);
  assert.equal(asked.length, 2);
});

test("paint: with or without #, a number of the YAML, nothing else", () => {
  const { ctx } = load(ok);
  assert.equal(ctx.rnPaint("#1E3F6D"), "1e3f6d");
  assert.equal(ctx.rnPaint(3000), "003000");
  for (const bad of ["red", "#fff", "", null, undefined, '1e3f6d"']) assert.equal(ctx.rnPaint(bad), null);
});

test("a drawing with its own tones", () => {
  const { ctx } = load(ok);
  assert.equal(ctx.rnRepaint('<svg data-paint="646464" data-tones="1,0 0.5,0"><a b="#646464" c="#323232" d="#707070"/></svg>', "c80000"),
    '<svg data-paint="646464" data-tones="1,0 0.5,0"><a b="#c80000" c="#640000" d="#707070"/></svg>');
});

test("the car that looks like the device comes first, the longest model wins", () => {
  const { ctx } = load(ok);
  const cars = [["renault-5", "Renault", "5"], ["renault-captur", "Renault", "Captur"], ["tesla-model-3", "Tesla", "Model 3"], ["mercedes-benz-glc", "Mercedes-Benz", "GLC"], ["mercedes-benz-glc-coupe", "Mercedes-Benz", "GLC Coupé"]]
    .map(([id, brand, model]) => ({ id, brand, model }));
  const hint = (manufacturer, model) => ctx.rnSuggestCar(cars, { manufacturer, model });
  assert.equal(hint("Renault", "Captur ii").car.id, "renault-captur");
  assert.equal(hint("Mercedes-Benz", "GLC Coupé 300e").car.id, "mercedes-benz-glc-coupe");
  assert.equal(hint("Renault", "Twingo").car, null);
  assert.equal(hint("Renault", "Twingo").brand, "Renault");
  assert.equal(ctx.rnSuggestCar(cars, undefined).brand, "");
});

test("editor: a new picture replaces the former one, the other options stay", () => {
  const { ctx } = load(ok);
  assert.equal(JSON.stringify(ctx.rnPictureOf({ name: "Car", car: "renault-espace", paint: "#1e3f6d" })), '{"car":"renault-espace","paint":"#1e3f6d"}');
  assert.equal(JSON.stringify(ctx.rnPictureOf({ image: "/a.png", car: "x" })), '{"image":"/a.png"}');
  assert.equal(JSON.stringify(ctx.rnPictureOf(undefined)), "{}");
});

test("map card editor: pictures are kept per vehicle, and removed with the last one", () => {
  const { defined } = load(ok);
  const ed = new defined["renault-map-card-editor"]();
  ed._config = { type: "custom:vehicle-map-card" };
  ed._setupPickers = () => {};
  ed._setPicture("dev1", { car: "renault-espace" });
  assert.equal(JSON.stringify(ed._config.pictures), '{"dev1":{"car":"renault-espace"}}');
  ed._setPicture("dev1", {});
  assert.equal(ed._config.pictures, undefined);
});
