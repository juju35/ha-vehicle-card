// The e-bike profile: detection, roles of each integration, sections and states.
import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { source } from "./source.mjs";

const defined = {};
const ctx = {
  HTMLElement: class {
    attachShadow() {
      const listeners = {};
      this.shadowRoot = { innerHTML: "", listeners, addEventListener: (t, fn) => { listeners[t] = fn; }, querySelectorAll: () => [], querySelector: () => null };
      return this.shadowRoot;
    }
    dispatchEvent(ev) {
      (this.events ||= []).push(ev);
    }
  },
  CustomEvent: class {
    constructor(type, init) {
      Object.assign(this, { type, detail: init?.detail });
    }
  },
  customElements: { get: (n) => defined[n], define: (n, c) => { defined[n] = c; } },
  document: { documentElement: { lang: "en" }, createElement: () => ({ addEventListener() {} }), querySelector: () => null, addEventListener() {}, removeEventListener() {} },
  location: { href: "http://localhost/" },
  console: { info() {} },
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Intl,
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(source, ctx);

const NOW = Date.now();
const KM = { unit_of_measurement: "km", device_class: "distance" };
const ODO = { ...KM, state_class: "total_increasing" };
const BATT = { unit_of_measurement: "%", device_class: "battery" };
const build = (platform, list, extra = {}) => {
  const entities = {};
  const states = {};
  for (const [entity_id, translation_key, state, attributes = {}, device_id = "bike"] of list) {
    entities[entity_id] = { entity_id, device_id, platform: device_id === "bike" ? platform : "other", translation_key };
    states[entity_id] = { entity_id, state, attributes: { friendly_name: `City ${entity_id.split(".")[1].replace(/^city_/, "").replaceAll("_", " ")}`, ...attributes }, last_changed: new Date(NOW - 3600000).toISOString(), last_updated: new Date(NOW).toISOString() };
  }
  return { entities, states, devices: { bike: { id: "bike", name: "City", model: "ST5" } }, language: "en", locale: { language: "en" }, themes: {}, ws: [], callWS(msg) { this.ws.push(msg); return Promise.resolve(extra.stats || {}); }, ...extra };
};
const make = async (hass, config = {}, type = "vehicle-card") => {
  const el = new defined[type]();
  el.setConfig(config);
  el.hass = hass;
  for (let i = 0; i < 5; i++) await null;
  return el;
};
const body = (el) => el.shadowRoot.innerHTML.replace(/<style>[\s\S]*?<\/style>/, "");
const pill = (el) => /class="bchip st-(\w+)" title="([^"]*)"/.exec(body(el)).slice(1);
const click = (el, dataset) => el.shadowRoot.listeners.click({ composedPath: () => [{ dataset }], detail: 1, stopPropagation() {} });

const STROMER = (o = {}) => [
  ["sensor.city_battery", "battery_soc", o.battery ?? "72", BATT],
  ["sensor.city_battery_health", "battery_health", "94", { unit_of_measurement: "%" }],
  ["sensor.city_total_distance", "total_distance", "1248", ODO],
  ["sensor.city_speed", "bike_speed", o.speed ?? "0", { unit_of_measurement: "km/h" }],
  ["sensor.city_assistance_level", "assistance_level", "Tour"],
  ["sensor.city_atmospheric_pressure", "atmospheric_pressure", "1.01", { device_class: "pressure", unit_of_measurement: "bar" }],
  ["sensor.city_trip_distance", "trip_distance", "6.2", KM],
  ["sensor.city_trip_time", "trip_time", "1140", { unit_of_measurement: "s" }],
  ["binary_sensor.city_lock", "lock_flag", o.lock ?? "on"],
  ["binary_sensor.city_theft", "theft_flag", o.theft ?? "off"],
  ["switch.city_lock", "lock", "on"],
  ["switch.city_light", "light", "off"],
  ["button.city_reset_trip", "reset_trip_data", "unknown"],
  ["device_tracker.city_location", undefined, "home", {}],
];

test("a bike is found from its integration, and shown as a bike", async () => {
  const el = await make(build("stromer", STROMER()));
  assert.equal(el._r.bike, true);
  assert.deepEqual(pill(el), ["idle", "Locked"]);
  assert.match(body(el), /mdi:bicycle-electric/);
  assert.match(body(el), /class="bk-big"/);
  assert.doesNotMatch(body(el), /mdi:car-tire-alert/, "the air pressure is not a tyre's");
  assert.match(body(el), /data-press="switch\.city_lock"/);
  assert.match(body(el), /data-press="switch\.city_light"/);
  assert.doesNotMatch(body(el), /button\.city_reset_trip/, "no button that clears data");
  assert.doesNotMatch(body(el), /undefined|NaN|null/);
});

test("states: riding, unlocked, low, theft", async () => {
  const riding = await make(build("stromer", STROMER({ speed: "21", lock: "off" })));
  assert.deepEqual(pill(riding), ["active", "Riding"]);
  assert.match(body(riding), /Tour · 21 km\/h/);
  assert.match(body(riding), /vc-wind/);
  assert.doesNotMatch(body(riding), /ocked/, "an open lock on the way is neither locked nor an alert");
  assert.deepEqual(pill(await make(build("stromer", STROMER({ lock: "off" })))), ["warn", "Unlocked"]);
  assert.deepEqual(pill(await make(build("stromer", STROMER({ battery: "12" })))), ["warn", "Low range"]);
  const theft = await make(build("stromer", STROMER({ theft: "on", speed: "20" })));
  assert.deepEqual(pill(theft), ["err", "Theft alert"]);
  assert.match(body(theft), /vc-waves/);
});

test("low range: 15 km by default for a bike, low_range when it is set", async () => {
  const list = [["sensor.city_range", "remaining_range", "54", KM], ["sensor.city_soc", "battery_state_of_charge", "72", BATT]];
  assert.deepEqual(pill(await make(build("cowboy", list))), ["idle", "Parked"]);
  assert.deepEqual(pill(await make(build("cowboy", list), { low_range: 60 })), ["warn", "Low range"]);
  assert.deepEqual(pill(await make(build("cowboy", [["sensor.city_range", "remaining_range", "9", KM]]))), ["warn", "Low range"]);
  assert.deepEqual(pill(await make(build("cowboy", [["sensor.city_range", "remaining_range", "9", KM]]), { low_range: 0 })), ["idle", "Parked"]);
});

test("Cowboy: the speed limit is not the speed, the PCB is not the battery, a crash is an alert", async () => {
  const list = [
    ["sensor.city_internal", "pcb_battery_state_of_charge", "99", BATT],
    ["sensor.city_remaining_battery", "battery_state_of_charge", "61", BATT],
    ["sensor.city_speed_limit", "displayed_speed", "25", { device_class: "speed", unit_of_measurement: "km/h" }],
    ["binary_sensor.city_battery", "battery_inserted", "on", { device_class: "plug" }],
  ];
  const el = await make(build("cowboy", list));
  assert.equal(el._r.ent.battery_level, "sensor.city_remaining_battery");
  assert.equal(el._r.ent.speed, undefined);
  assert.deepEqual(pill(el), ["idle", "Parked"]);
  assert.deepEqual(pill(await make(build("cowboy", [...list, ["binary_sensor.city_crashed", "crashed", "on"]]))), ["err", "Crash detected"]);
});

const MODES = ["Turbo:29", "Eco:82", "Tour:54"].map((m) => [`sensor.city_reachable_${m.split(":")[0].toLowerCase()}`, "reachable_range", m.split(":")[1], { ...KM, assist_mode: m.split(":")[0] }]);

test("range by mode: folded, sorted, and whether a destination is within reach", async () => {
  const el = await make(build("ha_bosch_ebike", MODES), { destinations: [{ name: "Work", distance: 12.4 }, { name: "Family", distance: 38 }, { name: "Sea", distance: 120 }] });
  assert.match(body(el), /Range by mode<\/span><span class="when">29 to 82 km/);
  assert.doesNotMatch(body(el), /bk-mode/);
  click(el, { fold: "range_modes" });
  const html = body(el);
  assert.ok(html.indexOf(">Turbo<") < html.indexOf(">Tour<") && html.indexOf(">Tour<") < html.indexOf(">Eco<"));
  for (const text of ["Every mode", "Not in Turbo", "Too far", "38 km there and back"]) assert.ok(html.includes(text), text);
  click(el, { fold: "range_modes" });
  assert.doesNotMatch(body(el), /class="bk-mode/);
  assert.doesNotMatch(body(await make(build("ha_bosch_ebike", MODES), { range_modes: "none" })), /Range by mode/);
});

test("rides: seven days of the mileage and the last ride", async () => {
  const day = (n) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return d.getTime(); };
  const stats = { "sensor.city_total_distance": [{ start: day(6), change: 12.4 }, { start: day(1), change: 14.7 }, { start: day(0), change: -3 }] };
  const hass = build("stromer", STROMER(), { stats });
  const el = await make(hass, { rides: "open" });
  assert.equal(hass.ws.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(hass.ws[0].units)), { distance: "km" });
  assert.match(body(el), /27\.1 km in 7 days/);
  assert.equal(body(el).split("<i ").length - 1, 7);
  assert.match(body(el), /Last ride · 6\.2 km/);
  assert.match(body(el), /19 min · 19\.6 km\/h/);
  el.hass = { ...hass };
  assert.equal(hass.ws.length, 1, "not asked at each update");
});

test("service and alarm rows", async () => {
  const list = [["sensor.city_due", "service_due_in_km", "252", KM], ["sensor.city_days", "service_due_in_days", "40"], ["switch.garage_alarm", undefined, "on", {}, "garage"]];
  const el = await make(build("ha_bosch_ebike", list), { entities: { alarm: "switch.garage_alarm" } });
  assert.match(body(el), /Next service<\/span><span class="lbl">252 km · 40 days left/);
  assert.match(body(el), /Alarm on/);
  assert.match(body(await make(build("ha_bosch_ebike", [["sensor.city_due", "service_due_in_km", "-10", KM]]))), /Service due/);
});

test("profile: any device as a bike, and a bike as a car", async () => {
  const list = [["sensor.city_battery", undefined, "50", BATT], ["device_tracker.city", undefined, "home"]];
  assert.equal((await make(build("mqtt", list), { device_id: "bike" }))._r.bike, false);
  assert.equal((await make(build("mqtt", list), { device_id: "bike", profile: "bike" }))._r.bike, true);
  assert.equal((await make(build("stromer", STROMER()), { profile: "car" }))._r.bike, false);
});

test("mini card: the scene, the battery and no big drawing", async () => {
  const html = body(await make(build("stromer", STROMER()), {}, "vehicle-mini-card"));
  assert.match(html, /class="vc-scene" viewBox="180/);
  assert.doesNotMatch(html, /bk-big/);
  assert.match(html, /72 %/);
});

test("the picture of the bike takes the drawing's place", async () => {
  const html = body(await make(build("stromer", STROMER()), { image: "/local/bike.png" }));
  assert.doesNotMatch(html, /bk-big/);
  assert.match(html, /src="\/local\/bike\.png"/);
});

test("the names given by the user are escaped", async () => {
  const html = body(await make(build("ha_bosch_ebike", MODES), { name: "<b>x", range_modes: "open", destinations: [{ name: "<img src=x>", distance: 10 }] }));
  assert.doesNotMatch(html, /<img src=x|<b>x/);
});
