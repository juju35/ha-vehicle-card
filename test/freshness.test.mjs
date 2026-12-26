// The age of each value (freshness: true): which date of which integration covers what, and nothing else.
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

const HOUR = 3600000;
const ago = (hours) => new Date(Date.now() - hours * HOUR).toISOString();
const reg = (platform, list) => Object.fromEntries(list.map(([id, key, , , device = "car"]) => [id, { entity_id: id, device_id: device, platform, translation_key: key }]));
// list: [entity_id, translation_key, state, attributes, device]. last_updated is always now: it must never be shown.
const now = () => new Date().toISOString();
function draw(platform, list, config = {}, type = "vehicle-card", extra = {}) {
  const card = Object.create(defined[type].prototype);
  const calls = [];
  card._config = { device_id: "car", show_location: true, show_actions: true, illustration: false, freshness: true, ...config };
  card._hass = {
    language: "en", config: { time_zone: "Europe/Paris" }, devices: { car: { id: "car", name: "Car" } },
    entities: { ...reg(platform, list), ...extra.entities },
    states: { ...Object.fromEntries(list.map(([id, , state, attributes]) => [id, { entity_id: id, state, attributes: attributes || {}, last_changed: now(), last_updated: now(), last_reported: now() }])), ...extra.states },
    callService: (...a) => calls.push(a), callWS: (...a) => { calls.push(a); return Promise.resolve({}); },
  };
  const root = { html: "", renders: 0, activeElement: null, querySelectorAll: () => [] };
  Object.defineProperty(root, "innerHTML", { get: () => root.html, set: (h) => { root.html = h; root.renders++; } });
  card.shadowRoot = root;
  card._update();
  const age = (key) => {
    const at = key === "location" ? root.html.indexOf('class="row"') : root.html.indexOf(`data-tile="${key}"`);
    if (at < 0) return "no tile";
    const m = /<span class="(?:when )?age (\w+)"[^>]*><ha-icon[^>]*><\/ha-icon><span>([^<]*)</.exec(root.html.slice(at, root.html.indexOf("</div>", root.html.indexOf('class="val', at) + 200)));
    return m ? `${m[1]}: ${m[2]}` : "no age";
  };
  return { card, root, age, calls };
}
const km = { device_class: "distance", unit_of_measurement: "km" };
const batt = { device_class: "battery", unit_of_measurement: "%" };

const renault = (over = {}) => [
  ["sensor.car_battery_level", undefined, "72", { ...batt, ...over.battery }],
  ["sensor.car_battery_autonomy", "battery_autonomy", "210", km],
  ["sensor.car_mileage", "mileage", "12000", { ...km, state_class: "total_increasing" }],
  ["sensor.car_outside_temperature", "outside_temperature", "9", { device_class: "temperature", unit_of_measurement: "°C" }],
  ["device_tracker.car_location", "location", "home", {}],
  ["sensor.car_battery_last_activity", "battery_last_activity", ago(2), { device_class: "timestamp" }],
  ["sensor.car_hvac_last_activity", "hvac_last_activity", ago(72), { device_class: "timestamp" }],
  ["sensor.car_location_last_activity", "location_last_activity", ago(5), { device_class: "timestamp" }],
];

test("off by default: nothing changes, and a value unavailable keeps no tile", () => {
  const list = renault();
  list[2][2] = "unavailable";
  const { root } = draw("renault", list, { freshness: undefined });
  assert.doesNotMatch(root.html, /class="(when )?age|\.age \{/);
  assert.doesNotMatch(root.html, /data-tile="mileage"/);
});

test("Renault: each date covers its own endpoint only; the mileage has none", () => {
  const { age, calls } = draw("renault", renault());
  assert.equal(age("battery_level"), "recent: 2 hours ago");
  assert.equal(age("battery_autonomy"), "recent: 2 hours ago");
  assert.equal(age("outside_temperature"), "old: Last known · 3 days ago");
  assert.equal(age("mileage"), "undated: No date");
  assert.equal(age("location"), "recent: 5 hours ago");
  assert.deepEqual(calls, []);
});

test("Renault: last activity sensors disabled (their default) give no date, never Home Assistant's", () => {
  const { age, root } = draw("renault", renault().slice(0, 5));
  assert.equal(age("battery_level"), "undated: No date");
  assert.equal(age("location"), "undated: No date");
  assert.doesNotMatch(root.html, /updated now|updated 0/);
});

test("Renault throttled: the value kept by the integration is said to be the last known one", () => {
  const { age } = draw("renault", renault({ battery: { assumed_state: true } }));
  assert.equal(age("battery_level"), "old: Last known · 2 hours ago");
});

test("freshness_max_age moves the limit; a wrong one falls back to 24 h", () => {
  assert.equal(draw("renault", renault(), { freshness_max_age: 1 }).age("battery_level"), "old: Last known · 2 hours ago");
  assert.equal(draw("renault", renault(), { freshness_max_age: 100 }).age("outside_temperature"), "recent: 3 days ago");
  assert.equal(draw("renault", renault(), { freshness_max_age: "x" }).age("outside_temperature"), "old: Last known · 3 days ago");
});

test("an entity without a value says so, with no value nor zero in its place", () => {
  const list = renault();
  list[0][2] = "unavailable";
  list[2][2] = "unknown";
  for (const type of ["vehicle-card", "vehicle-mini-card"]) {
    const { age, root } = draw("renault", list, {}, type);
    assert.equal(age("battery_level"), "off: Unavailable");
    assert.match(root.html, /data-tile="battery_level".*?<span class="val">—<\/span><span class="age off"/);
    assert.doesNotMatch(root.html, /data-tile="battery_level"(?:(?!class="age).)*class="bar"/);
  }
  assert.equal(draw("renault", list).age("mileage"), "off: Unavailable");
});

test("dates given as attributes of the value: Mercedes, VW, VW Group, Stellantis", () => {
  // mbapi2020 writes naive dates, in Home Assistant's time zone.
  const naive = (h) => new Date(Date.now() - h * HOUR).toLocaleString("sv-SE", { timeZone: "Europe/Paris" }).replace(" ", "T");
  assert.equal(draw("mbapi2020", [["sensor.car_soc", "soc", "80", { ...batt, timestamp: naive(3) }]]).age("battery_level"), "recent: 3 hours ago");
  assert.equal(draw("volkswagencarnet", [["sensor.car_battery_level", undefined, "80", { ...batt, last_updated: ago(3) }]]).age("battery_level"), "recent: 3 hours ago");
  assert.equal(draw("volkswagencarnet", [["device_tracker.car_position", undefined, "home", { last_updated: "Unknown" }]]).age("location"), "undated: No date");
  const vag = draw("vag_connect", [
    ["sensor.car_battery_soc", "battery_soc", "80", { ...batt, data_captured_at: ago(1), freshness_source: "point" }],
    ["sensor.car_electric_range_km", "electric_range_km", "300", { ...km, freshness_source: "carried", carried_since: ago(4) }],
    ["sensor.car_odometer_km", "odometer_km", "9000", { ...km, state_class: "total_increasing", freshness_source: "dataset" }],
    ["sensor.car_last_seen_at", "last_seen_at", ago(1), {}],
    ["device_tracker.car_position", "position", "home", { position_captured_at: ago(30), last_seen_at: ago(1) }],
  ]);
  assert.equal(vag.age("battery_level"), "recent: 1 hour ago");
  assert.equal(vag.age("battery_autonomy"), "old: Last known value");
  assert.equal(vag.age("mileage"), "undated: No date");
  assert.equal(vag.age("location"), "old: Last known · yesterday");
  for (const label of ["last_updated", "Dernière mise à jour", "Zuletzt aktualisiert"]) {
    const st = draw("stellantis_vehicles", [["sensor.car_battery", "battery", "80", { ...batt, [label]: ago(3) }], ["device_tracker.car", "vehicle", "home", { position_updated_at: ago(2) }]]);
    assert.equal(st.age("battery_level"), "recent: 3 hours ago");
    assert.equal(st.age("location"), "recent: 2 hours ago");
  }
});

test("Kia / Hyundai: the car's date, unless it may be that of the poll; not the odometer", () => {
  const kia = (updated, scanned) => draw("kia_uvo", [
    ["sensor.car_ev_battery_percentage", "ev_battery_percentage", "80", batt],
    ["sensor.car_odometer", "odometer", "9000", { ...km, state_class: "total_increasing" }],
    ["sensor.car_last_updated_at", "last_updated_at", updated, {}],
    ["sensor.car_last_scanned_at", "last_scanned_at", scanned, {}],
  ]);
  assert.equal(kia(ago(3), ago(0.1)).age("battery_level"), "recent: 3 hours ago");
  assert.equal(kia(ago(3), ago(0.1)).age("mileage"), "undated: No date");
  assert.equal(kia(ago(0.1), new Date(Date.now() - 0.1 * HOUR - 3000).toISOString()).age("battery_level"), "undated: No date");
});

test("Uconnect: the status date, except for an electric car, whose statuses are merged; Polestar: one date per event", () => {
  const list = [["sensor.car_odometer", "odometer", "9000", { ...km, state_class: "total_increasing" }], ["sensor.car_timestamp_info", "timestamp_info", ago(3), {}]];
  assert.equal(draw("uconnect", list).age("mileage"), "recent: 3 hours ago");
  assert.equal(draw("uconnect", [...list, ["sensor.car_soc", "state_of_charge", "80", batt]]).age("mileage"), "undated: No date");
  const pole = draw("polestar_api", [
    ["sensor.car_battery", "polestar_battery_charge_level", "80", batt],
    ["sensor.car_current_odometer", "polestar_current_odometer", "9000", { ...km, state_class: "total_increasing" }],
    ["sensor.car_updated_battery", "polestar_last_updated_battery_data", ago(1), {}],
    ["sensor.car_updated_odometer", "polestar_last_updated_odometer_data", ago(48), {}],
  ]);
  assert.equal(pole.age("battery_level"), "recent: 1 hour ago");
  assert.equal(pole.age("mileage"), "old: Last known · 2 days ago");
});

test("fetch and door dates date nothing: Toyota, MySkoda, Tesla", () => {
  const toyota = draw("toyota", [
    ["sensor.car_fuel_level", "fuel_level", "50", { unit_of_measurement: "%" }],
    ["sensor.car_last_successful_fetch", "last_successful_fetch", ago(0), {}],
    ["sensor.car_status_last_reported", "status_last_reported", ago(1), {}],
    ["device_tracker.car", "parking_location", "home", { location_timestamp: ago(6) }],
  ]);
  assert.equal(toyota.age("fuel"), "undated: No date");
  assert.equal(toyota.age("location"), "recent: 6 hours ago");
  assert.equal(draw("myskoda", [["sensor.car_battery", "battery_percentage", "80", batt], ["sensor.car_captured", "car_captured", ago(1), {}]]).age("battery_level"), "undated: No date");
  assert.equal(draw("teslemetry", [["sensor.car_b", "charge_state_battery_level", "80", batt]]).age("battery_level"), "undated: No date");
});

test("a sensor of the car does not date an entity of another device", () => {
  const extra = { entities: { "sensor.garden": { entity_id: "sensor.garden", device_id: "garden", platform: "mqtt" } }, states: { "sensor.garden": { state: "11", attributes: { unit_of_measurement: "°C" } } } };
  assert.equal(draw("renault", renault(), { entities: { outside_temperature: "sensor.garden" } }, "vehicle-card", extra).age("outside_temperature"), "undated: No date");
});

test("freshness_entities: the user's date, by state or attribute, alone", () => {
  const extra = { states: { "sensor.odo_date": { state: ago(4), attributes: {} }, "sensor.api": { state: "ok", attributes: { "Car time": ago(50), bad: "soon" } } } };
  const { age } = draw("renault", renault(), { freshness_entities: { mileage: "sensor.odo_date", battery_level: { entity: "sensor.api", attribute: "Car time" }, battery_autonomy: { entity: "sensor.api", attribute: "bad" }, location: "sensor.missing" } }, "vehicle-card", extra);
  assert.equal(age("mileage"), "recent: 4 hours ago");
  assert.equal(age("battery_level"), "old: Last known · 2 days ago");
  assert.equal(age("battery_autonomy"), "undated: No date");
  assert.equal(age("location"), "undated: No date");
});

test("freshness_entities: an unavailable entity dates nothing, even with its attribute kept; an unknown one still does", () => {
  const src = (state) => ({ states: { "sensor.api": { state, attributes: { time: ago(1) } } } });
  const config = { freshness_entities: { battery_level: { entity: "sensor.api", attribute: "time" } } };
  assert.equal(draw("renault", renault(), config, "vehicle-card", src("unavailable")).age("battery_level"), "undated: No date");
  assert.equal(draw("renault", renault(), config, "vehicle-card", src("unknown")).age("battery_level"), "recent: 1 hour ago");
});

test("the tyres show the oldest date, and none when one has none", () => {
  const tyres = (dates) => ["front_left", "front_right", "rear_left", "rear_right"].map((p, i) => [`sensor.car_${p}`, p, "2.4", { device_class: "pressure", unit_of_measurement: "bar", ...(dates[i] ? { timestamp: dates[i] } : {}) }]);
  assert.equal(draw("mbapi2020", tyres([ago(1), ago(5), ago(2), ago(1)])).age("tyres"), "recent: 5 hours ago");
  assert.equal(draw("mbapi2020", tyres([ago(1), ago(5), null, ago(1)])).age("tyres"), "undated: No date");
});

test("a new date alone redraws the card", () => {
  const { card, root, age } = draw("mbapi2020", [["sensor.car_soc", "soc", "80", { ...batt, timestamp: ago(3) }]]);
  const before = root.renders;
  card._update();
  assert.equal(root.renders, before);
  card._hass = { ...card._hass, states: { "sensor.car_soc": { state: "80", attributes: { ...batt, timestamp: ago(1) } } } };
  card._update();
  assert.equal(age("battery_level"), "recent: 1 hour ago");
});

test("rnStamp: offsets, naive dates across a clock change, future and malformed dates", () => {
  const utc = (iso) => Date.parse(iso);
  assert.equal(ctx.rnStamp("2026-01-10T08:00:00+01:00", "UTC"), utc("2026-01-10T07:00:00Z"));
  assert.equal(ctx.rnStamp("2026-01-10T08:00:00.123456-0530", "UTC"), utc("2026-01-10T13:30:00Z"));
  assert.equal(ctx.rnStamp("2026-01-10T08:00:00", "Europe/Paris"), utc("2026-01-10T07:00:00Z"));
  assert.equal(ctx.rnStamp("2026-03-29T03:30:00", "Europe/Paris"), utc("2026-03-29T01:30:00Z"));
  for (const bad of [new Date(Date.now() + HOUR).toISOString(), "unknown", "", null, undefined, "2026-01-10", "1767000000", 0]) assert.equal(ctx.rnStamp(bad, "UTC"), null);
});
