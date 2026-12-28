// The catalogue of drawings (src/catalogue.js) and the pictures chosen in the options.
import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { source } from "./source.mjs";

const SVG = '<svg data-paint="a1a5ab"><stop stop-color="#a1a5ab"/><stop stop-color="#bdc0c4"/><path fill="#112233"/></svg>';

function load(reply, image = () => Promise.resolve()) {
  const later = [];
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
    setTimeout: (fn, ms) => later.push({ fn, ms }), clearTimeout() {},
    Image: class { set src(url) { asked.push(url); image(url).then(() => this.onload(), () => this.onerror()); } }, setInterval: () => 0, clearInterval() {},
    fetch: (url) => { asked.push(url); return reply(url); },
    Blob: class { constructor(parts) { this.text = parts.join(""); } },
    URL: Object.assign(function URL() {}, { createObjectURL: (b) => `blob:${blobs.push(b.text)}` }),
    Intl,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(source, ctx);
  return { ctx, defined, asked, blobs, later };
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

test("jsDelivr unreachable: the integration's picture is shown and stays until the drawing is there", async () => {
  let online = false;
  const { ctx, asked, later } = load(() => (online ? ok() : Promise.reject(new Error("offline"))));
  const o = { car: "renault-espace", paint: "1e3f6d" };
  let redrawn = 0;
  const done = () => { redrawn += 1; };
  assert.equal(ctx.rnChosenPicture(o, done), null);
  await settle();
  assert.equal(ctx.rnChosenPicture(o, done), undefined, "falls back");
  assert.equal(redrawn, 1);
  for (const ms of [2000, 5000, 15000]) {
    const retry = later.pop();
    assert.equal(retry.ms, ms, "less and less often");
    retry.fn();
    assert.equal(ctx.rnChosenPicture(o, done), undefined, "no empty place while it is asked again");
    await settle();
  }
  assert.equal(redrawn, 1, "nothing changed on the card: not drawn again");
  assert.equal(asked.length, 4);
  online = true;
  later.pop().fn();
  await settle();
  assert.equal(redrawn, 2);
  assert.equal(ctx.rnChosenPicture(o, done), "blob:1");
});

test("a drawing in its own paint that does not load falls back too, then comes back", async () => {
  let online = false;
  const { ctx, later } = load(ok, () => (online ? Promise.resolve() : Promise.reject(new Error("offline"))));
  const o = { car: "renault-espace" };
  const file = ctx.rnChosenPicture(o);
  let redrawn = 0;
  const done = () => { redrawn += 1; };
  assert.equal(ctx.rnCarFailed("/local/car.png", done), false, "another picture");
  assert.equal(ctx.rnCarFailed(file, done), true);
  assert.equal(ctx.rnCarFailed(file, done), true, "the picture of the header, the same one");
  assert.equal(redrawn, 1);
  assert.equal(ctx.rnChosenPicture(o, done), undefined);
  later.pop().fn();
  await settle();
  assert.equal(redrawn, 1);
  online = true;
  later.pop().fn();
  await settle();
  assert.equal(redrawn, 2);
  assert.equal(ctx.rnChosenPicture(o, done), file);
});

test("a card that awaits its drawing is drawn once when it comes, whatever the states received meanwhile", async () => {
  const { ctx } = load(ok);
  let redrawn = 0;
  const done = () => { redrawn += 1; };
  for (let i = 0; i < 20; i++) ctx.rnChosenPicture({ car: "renault-espace", paint: "#1e3f6d" }, done);
  await settle();
  assert.equal(redrawn, 1);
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
  assert.equal(JSON.stringify(ctx.rnPictureOf({ model: "renault-espace", car: "x" })), '{"car":"renault-espace"}', "model, else its former name car");
  assert.equal(JSON.stringify(ctx.rnPictureYaml({ car: "renault-espace", paint: "#1e3f6d" })), '{"model":"renault-espace","paint":"#1e3f6d"}', "written as model");
  assert.equal(JSON.stringify(ctx.rnPictureYaml({ image: "/a.png" })), '{"image":"/a.png"}');
  assert.equal(ctx.rnChosenPicture({ model: "renault-espace" }), ctx.rnChosenPicture({ car: "renault-espace" }));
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
