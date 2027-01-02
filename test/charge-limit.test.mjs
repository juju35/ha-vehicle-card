// The charge limit (juju35/ha-vehicle-panel#77): found, drawn, asked, sent.
import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { source } from "./source.mjs";

const defined = {};
const ctx = {
  HTMLElement: class {},
  CustomEvent: class {},
  customElements: { get: (n) => defined[n], define: (n, c) => { defined[n] = c; } },
  document: { documentElement: { lang: "en" }, createElement: () => ({}), querySelector: () => null, addEventListener() {}, removeEventListener() {} },
  location: { href: "http://localhost/" },
  console: { info() {} },
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Intl,
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(source, ctx);

const LIMIT = { unit_of_measurement: "%", min: 40, max: 100, step: 10 };
function draw({ id = "number.car_soc", key = "target_soc", attributes = LIMIT, state = "80", config = {}, call } = {}) {
  const card = Object.create(defined["vehicle-card"].prototype);
  const calls = [];
  const s = (entity_id, st, a = {}) => ({ entity_id, state: st, attributes: a, last_changed: "2026-12-01T10:00:00Z", last_updated: "2026-12-01T10:00:00Z" });
  card._config = { device_id: "car", show_actions: true, illustration: false, ...config };
  card._hass = {
    language: "en", devices: { car: { id: "car", name: "Car <i>" } },
    entities: { "sensor.car_battery": { entity_id: "sensor.car_battery", device_id: "car", translation_key: "battery_level" }, [id]: { entity_id: id, device_id: "car", translation_key: key } },
    states: { "sensor.car_battery": s("sensor.car_battery", "64", { unit_of_measurement: "%", device_class: "battery" }), [id]: s(id, state, attributes) },
    callService: call || (async (...a) => { calls.push(a); }),
  };
  const root = { html: "", activeElement: null, querySelectorAll: () => [] };
  Object.defineProperty(root, "innerHTML", { get: () => root.html, set: (h) => { root.html = h; } });
  card.shadowRoot = root;
  card._update();
  const html = () => root.html.replace(/<style>[\s\S]*?<\/style>/g, "");
  const slide = (value, done) => card._onLimit({ dataset: { limit: id }, value: String(value), setAttribute() {}, closest: () => null }, done);
  const click = (limitAct) => card._onClick({ composedPath: () => [{ tagName: "BUTTON", dataset: { limitAct } }] });
  return { card, calls, html, slide, click, id };
}
const settled = () => new Promise((r) => setImmediate(r));

test("a slider within the bounds of the entity, over the battery level", () => {
  const html = draw().html();
  assert.match(html, /<input type="range" data-limit="number.car_soc" min="40" max="100" step="10" value="80"/);
  assert.match(html, /Charge limit <b data-limit-value>80 %<\/b><\/span>40 to 100 %/);
  assert.match(html, /limit-track"><div class="bar"><div class="fill" style="width:64%/);
  assert.doesNotMatch(html, /limit-ask|<i>/);
});

test("letting go asks; Cancel and the same value ask nothing; Set sends it and waits for the car", async () => {
  const c = draw();
  c.slide(90, false);
  c.card._update();
  assert.match(c.html(), /value="90"/, "a drawing while dragging keeps the value chosen");
  assert.doesNotMatch(c.html(), /limit-ask/);
  c.slide(90, true);
  assert.match(c.html(), /Charge limit: 80 % → 90 %\?/);
  c.click("cancel");
  assert.match(c.html(), /value="80"/);
  c.slide(80, true);
  assert.doesNotMatch(c.html(), /limit-ask/);
  assert.equal(c.calls.length, 0);
  c.slide(90, true);
  c.click("set");
  c.click("set");
  await settled();
  assert.deepEqual(JSON.parse(JSON.stringify(c.calls)), [["number", "set_value", { entity_id: c.id, value: 90 }]], "sent once");
  assert.match(c.html(), /90 %<\/b><\/span>Sent to the car/);
  c.card._hass.states[c.id] = { ...c.card._hass.states[c.id], state: "90" };
  c.card._update();
  assert.match(c.html(), /90 %<\/b><\/span>40 to 100 %/);
});

test("a refusal is said, escaped, and can be tried again", async () => {
  const c = draw({ call: async () => { throw new Error("<b>asleep"); } });
  c.slide(60, true);
  c.click("set");
  await settled();
  assert.match(c.html(), /80 % → 60 %\?[\s\S]*data-limit-act="set"[\s\S]*Failed: &lt;b&gt;asleep/);
});

test("found by its key, its ID or `entities`, in % only, and hidden with the actions", () => {
  const has = (o) => /data-limit="/.test(draw(o).html());
  for (const key of ["target_soc", "charge_limit", "charge_limit_target", "charge_state_charge_limit_soc", "ev_charge_limits_ac"]) assert.ok(has({ key }), key);
  for (const id of ["number.mg4_soc_cible", "number.model_3_charge_limit", "number.id_3_target_state_of_charge"]) assert.ok(has({ id, key: null }), id);
  assert.ok(has({ key: null, config: { entities: { charge_limit: "number.car_soc" } } }));
  for (const o of [{ key: null }, { id: "number.x_charge_limit_min", key: null }, { attributes: { ...LIMIT, unit_of_measurement: "A" } }, { attributes: { ...LIMIT, min: 100 } }, { config: { show_actions: false } }]) assert.ok(!has(o), JSON.stringify(o));
  const away = draw({ state: "unavailable" }).html();
  assert.match(away, /data-limit-value>—</);
  assert.doesNotMatch(away, /data-limit="/);
});

test("show_charge_limit: the target on the battery tile, to read only, with the actions hidden (#163)", () => {
  const tile = (o) => draw({ ...o, config: { show_actions: false, show_charge_limit: true, ...o?.config } }).html();
  const html = tile();
  assert.match(html, /<span class="goal">Target 80 %<\/span><div class="bar marked">[\s\S]*?<div class="goal-mark" style="left:80%"><\/div>/);
  assert.doesNotMatch(html, /data-limit=|data-press=/, "nothing to send");
  const away = tile({ state: "unavailable" });
  assert.match(away, /<span class="goal">Target —<\/span>/);
  assert.doesNotMatch(away, /class="goal-mark"/);
  for (const o of [{ config: { show_charge_limit: undefined } }, { key: null }, { attributes: { ...LIMIT, unit_of_measurement: "A" } }]) assert.doesNotMatch(tile(o), /class="goal"/, JSON.stringify(o));
});
