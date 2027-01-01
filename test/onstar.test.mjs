// The cars of OnStar2MQTT (#156), and what came with them: tyres, diagnostics, chosen buttons, last update. The entity IDs
// are those its discovery gives (English names, no translation keys), from the diagnostics of its own sample files.
import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { source } from "./source.mjs";

const defined = {};
const ctx = {
  HTMLElement: class { dispatchEvent() {} },
  CustomEvent: class {},
  customElements: { get: (n) => defined[n], define: (n, c) => { defined[n] = c; } },
  document: { documentElement: { lang: "en" }, createElement: () => ({}), querySelector: () => null, addEventListener() {}, removeEventListener() {} },
  location: { href: "http://localhost/" }, console: { info() {} }, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Intl,
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(`${source}\n;Object.assign(window, { rnDiagnostics, rnHasTracker });`, ctx);
const plain = (v) => JSON.parse(JSON.stringify(v));

const P = "2016_gmc_terrain";
const ok = { status_color: "GREEN" };
const house = (changes = {}) => {
  const entities = {};
  const states = {};
  const put = (id, state, attributes = {}, device_id = "car") => {
    entities[id] = { entity_id: id, platform: "mqtt", ...(device_id ? { device_id } : {}) };
    states[id] = { entity_id: id, state: String(state), attributes };
  };
  put(`sensor.${P}_ev_trip_odometer`, 12);
  put(`sensor.${P}_trip_a_odo`, 425, { device_class: "distance" });
  put(`sensor.${P}_odo_read`, 32150, { device_class: "distance", unit_of_measurement: "km" });
  put(`sensor.${P}_fuel_used`, 3250, { device_class: "volume_storage", state_class: "measurement", unit_of_measurement: "L" });
  put(`sensor.${P}_fuel_capacity`, 60, { device_class: "volume_storage", unit_of_measurement: "L" });
  put(`sensor.${P}_fuel_remaining`, 42, { device_class: "volume_storage", unit_of_measurement: "L" });
  put(`sensor.${P}_fuel_level_status`, "GOOD");
  put(`sensor.${P}_fuel_level`, 70, { unit_of_measurement: "%", ...ok });
  put(`sensor.${P}_fuel_range`, 485, { device_class: "distance", unit_of_measurement: "km" });
  for (const [at, kpa, psi] of [["left_front", 240, 35], ["left_rear", 241, 35], ["right_front", 242, 35], ["right_rear", 243, 35]]) {
    put(`sensor.${P}_${at}_tire_pressure_in_psi`, psi, { unit_of_measurement: "psi", ...ok });
    put(`sensor.${P}_${at}_tire_pressure`, kpa, { unit_of_measurement: "kPa", ...ok });
    put(`sensor.${P}_${at}_tire_pressure_status`, "TPM_STATUS_NOMINAL", ok);
    put(`sensor.${P}_${at}_tire_pressure_valid`, 0);
  }
  put(`sensor.${P}_eol_read`, 72.5, { unit_of_measurement: "%", ...ok });
  put(`sensor.${P}_brake_fluid_low`, "FALSE", ok);
  put(`sensor.${P}_washer_fluid_low`, "TRUE", { status_color: "YELLOW" });
  put(`sensor.${P}_lv_battery_status`, "GOOD");
  put(`device_tracker.${P}`, "home", { latitude: 1, longitude: 2 }, null);
  put(`sensor.${P}_command_status_monitor_sensors_polling_status_timestamp`, new Date(Date.now() - 20 * 60000).toISOString(), {}, "status");
  put(`binary_sensor.${P}_command_status_monitor_sensors_polling_status_successful`, "off", {}, "status");
  for (const b of ["LockDoor", "Start", "DumpDiagnostics", "GetWarrantyInfo"]) put(`button.${P}_command_${b.toLowerCase()}`, "unknown", { friendly_name: `2016 GMC Terrain Command ${b}` });
  put("script.warm_up", "off", { friendly_name: "Warm up" }, null);
  put("sensor.plug_power", 5, {}, "plug");
  for (const [id, [state, attributes]] of Object.entries(changes)) states[id] = { entity_id: id, state, attributes: { ...states[id]?.attributes, ...attributes } };
  return {
    language: "en", entities, states, callService: async () => {},
    devices: {
      plug: { id: "plug", name: "Plug", model: "P110", manufacturer: "Tapo" },
      car: { id: "car", name: "2016 GMC Terrain", model: "2016 Terrain", manufacturer: "GMC" },
      status: { id: "status", name: "2016 GMC Terrain Command Status Monitor Sensors", model: "2016 Terrain", manufacturer: "GMC" },
    },
  };
};
const make = (config = {}, hass = house()) => {
  const card = Object.create(defined["vehicle-card"].prototype);
  card._config = { show_actions: true, show_location: true, show_chips: true, ...config };
  card._hass = hass;
  card._had = new Map();
  card.shadowRoot = { innerHTML: "", activeElement: null, querySelector: () => null, querySelectorAll: () => [] };
  let html = "";
  card._setHtml = (h) => { html = h; };
  card._update();
  return { card, html: html.replace(/<style>[\s\S]*?<\/style>/g, ""), ent: plain(card._r.ent) };
};
const text = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("the car is found among the devices of MQTT, with the entity of each role", () => {
  assert.deepEqual(plain(ctx.rnVehicles(house())), ["car"]);
  const { ent } = make();
  assert.deepEqual([ent.mileage, ent.fuel_autonomy, ent.fuel_quantity, ent.fuel_level].map((x) => x.slice(8 + P.length)), ["odo_read", "fuel_range", "fuel_remaining", "fuel_level"]);
  assert.equal(ent.location, `device_tracker.${P}`);
  assert.deepEqual(ent.tyres.map((x) => x.slice(8 + P.length)), ["left_front", "right_front", "left_rear", "right_rear"].map((x) => `${x}_tire_pressure`));
  assert.equal(ctx.rnHasTracker(house(), "car"), true);
  assert.equal(ctx.rnVehicle(house(), "car").lat, 1, "on the map");
});

test("another MQTT device of the same maker, without a year, is not a car", () => {
  const hass = house();
  hass.devices.car.model = "Charger";
  hass.devices.status.model = "Charger";
  assert.deepEqual(plain(ctx.rnVehicles(hass)), []);
});

test("its diagnostics, by the car's own verdict", () => {
  const { card, html } = make();
  assert.deepEqual(plain(ctx.rnDiagnostics(card, card._r.ent)).map((d) => [d.key, d.level, d.text]), [
    ["oil_life", "ok", "73 %"], ["brake_fluid", "ok", "OK"], ["washer_fluid", "warn", "Low"], ["car_battery", "ok", "OK"],
  ]);
  assert.match(text(html), /Oil life 73 %.*Washer fluid Low/);
  assert.doesNotMatch(make({ show_diagnostics: false }).html, /class="diag"/);
  // Set by hand on any car, a binary sensor included; nothing is said of a value without a verdict
  const own = make({ entities: { oil_life: "sensor.plug_power", brake_fluid: "binary_sensor.leak" } }, house({ "binary_sensor.leak": ["on", {}] }));
  assert.deepEqual(plain(ctx.rnDiagnostics(own.card, own.card._r.ent)).slice(0, 2).map((d) => d.level), ["", "warn"]);
});

test("a tyre: the car's verdict, then the threshold; the units", () => {
  const low = house({ [`sensor.${P}_left_rear_tire_pressure`]: ["180", { status_color: "RED" }] });
  const { html } = make({}, low);
  assert.match(html, /Low tyre pressure/);
  assert.match(html, /class="tyre low"><span class="tpos">RL/);
  assert.doesNotMatch(make().html, /Low tyre pressure/);
  assert.match(make({ low_tyre_pressure: 2.5 }).html, /Low tyre pressure/);
  assert.match(make({ tyre_unit: "psi" }).html, /Tyres \(psi\)[\s\S]*FL<\/span> 35</);
  assert.match(make({ tyre_unit: "bar" }).html, /Tyres \(bar\)[\s\S]*FL<\/span> 2\.4</);
  const around = make({ tyre_diagram: true, tyre_unit: "kpa" }, low).html;
  assert.match(around, /class="tp crit"[^>]*><span>rear left<\/span><b>180 <small>kPa/);
  assert.match(around, /<rect class="wheel crit" x="58" y="22"/);
  assert.doesNotMatch(around, /class="val tyres"/, "in place of the tile");
});

test("tyres set by hand take their place", () => {
  const { ent, html } = make({ tyre_diagram: true, entities: { tyre_rear_right: "sensor.plug_power" } });
  assert.equal(ent.tyres.length, 4);
  assert.equal(ent.tyres[3], "sensor.plug_power");
  assert.match(html, /data-more="sensor\.plug_power"[^>]*><span>rear right/);
});

test("the last update, and its failure", () => {
  assert.match(text(make().html), /Last update 20 min/);
  const id = `binary_sensor.${P}_command_status_monitor_sensors_polling_status_successful`;
  assert.match(text(make({}, house({ [id]: ["on", {}] })).html), /Update failed 20 min/);
  assert.doesNotMatch(make({ tiles: ["mileage"] }).html, /Last update/);
});

test("buttons: the documents are left out, names and icons are chosen, and the list may be the only one", () => {
  const names = (html) => [...html.matchAll(/data-press="([^"]+)"[\s\S]*?<ha-icon icon="([^"]*)"><\/ha-icon><span>([^<]*)/g)].map((m) => [m[1].split("_").at(-1), m[3]]);
  assert.deepEqual(names(make().html), [["lockdoor", "Lock Door"], ["start", "Start"]]);
  const start = { entity: `button.${P}_command_start`, name: "<b>Go</b>", icon: 'mdi:x"y' };
  assert.deepEqual(names(make({ buttons: [start, "script.warm_up"] }).html), [["lockdoor", "Lock Door"], ["start", "&lt;b&gt;Go&lt;/b&gt;"], ["up", "Warm up"]]);
  const only = make({ show_vehicle_buttons: false, buttons: ["script.warm_up", start, `button.${P}_command_dumpdiagnostics`] }).html;
  assert.deepEqual(names(only).map((x) => x[0]), ["up", "start", "dumpdiagnostics"]);
  assert.match(only, /icon="mdi:x&quot;y"/);
});

test("the editor: list of buttons while it has no objects, its own labels for the tyres", () => {
  const ed = Object.create(defined["vehicle-card-editor"]?.prototype || defined["renault-card-editor"].prototype);
  ed._hass = { language: "en" };
  const has = (buttons) => { ed._config = { buttons }; return JSON.stringify(ed._schema()).includes('"name":"buttons"'); };
  assert.equal(has(["script.a"]), true);
  assert.equal(has([{ entity: "script.a", name: "A" }]), false);
});
