// Unit tests for the pure parts of the bundled card source (test/source.mjs), loaded in a VM with minimal browser stubs.
// Run with: npm test
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { source } from "./source.mjs";

function loadCard(lang = "en") {
  const defined = {};
  const listeners = [];
  const ctx = {
    HTMLElement: class {
      dispatchEvent(ev) {
        (this.events ||= []).push(ev);
      }
    },
    CustomEvent: class {
      constructor(type, init) {
        this.type = type;
        this.detail = init?.detail;
      }
    },
    customElements: {
      get: (n) => defined[n],
      define: (n, c) => {
        defined[n] = c;
      },
    },
    document: {
      documentElement: { lang },
      createElement: () => ({}),
      querySelector: () => null,
      addEventListener: (type, fn) => listeners.push({ type, fn, on: true }),
      removeEventListener: (type, fn) => {
        for (const l of listeners) if (l.type === type && l.fn === fn) l.on = false;
      },
    },
    location: { href: "http://localhost/" },
    console: { info() {} },
    setTimeout: () => 0,
    clearTimeout() {},
    setInterval: () => 0,
    clearInterval() {},
    Intl,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(source, ctx);
  return { ctx, defined, listeners };
}

const { ctx, defined, listeners } = loadCard();
const RenaultCard = defined["renault-card"];
const RenaultMapCard = defined["renault-map-card"];
const DAY = 86400000;

const lease = { start_date: "2026-06-15", duration: 36, km_per_year: 12000, start_mileage: 100 };

test("rnLeaseStatus returns null while the lease has not started", () => {
  const before = new Date(2026, 5, 1).getTime();
  assert.equal(ctx.rnLeaseStatus(lease, 150, before, []), null);
  assert.equal(ctx.rnLeaseStatus(lease, 150, new Date(2026, 5, 14, 23).getTime(), []), null);
});

test("rnLeaseStatus on the start day and later has a positive monthly quota", () => {
  const start = new Date(2026, 5, 15).getTime();
  const st = ctx.rnLeaseStatus(lease, 100, start, []);
  assert.ok(st);
  assert.equal(st.state, "ok");
  assert.ok(st.month.allowed > 0);
  const later = ctx.rnLeaseStatus(lease, 1100, start + 100 * DAY, []);
  assert.equal(later.driven, 1000);
  assert.equal(later.allowed, 36000);
  assert.ok(later.deviation < 0);
});

test("buttons and tiles escape icons and entity ids", () => {
  const card = Object.create(RenaultCard.prototype);
  const evil = 'x"><img src=x onerror=alert(1)>';
  const html = card._tile(evil, evil, "Label", "1 km");
  assert.ok(!html.includes("<img"), html);
  assert.ok(html.includes("&quot;&gt;&lt;img"), html);
});

test("Enter on a more-info element opens the more-info dialog", () => {
  const card = new RenaultCard();
  let handler;
  card.attachShadow = () => {
    card.shadowRoot = { addEventListener: (t, fn) => t === "keydown" && (handler = fn), innerHTML: "" };
    return card.shadowRoot;
  };
  card._update = () => {};
  card.setConfig({});
  let prevented = false;
  handler({ key: "Enter", target: { dataset: { more: "sensor.mileage" }, getAttribute: () => "button" }, preventDefault: () => (prevented = true) });
  assert.ok(prevented);
  assert.equal(card.events[0].type, "hass-more-info");
  assert.equal(card.events[0].detail.entityId, "sensor.mileage");
});

test("entity resolution is cached while the registries keep the same reference", () => {
  const card = Object.create(RenaultCard.prototype);
  let calls = 0;
  card._resolve = () => {
    calls++;
    return { deviceId: "d1", ent: { mileage: "sensor.m", tyres: [] } };
  };
  const entities = {};
  const devices = {};
  card._config = {};
  card._hass = { entities, devices, states: { "sensor.m": { state: "1" } } };
  card._resolved();
  card._hass = { entities, devices, states: { "sensor.m": { state: "2" } } };
  card._resolved();
  assert.equal(calls, 1);
  card._hass = { entities: {}, devices, states: { "sensor.m": { state: "2" } } };
  card._resolved();
  assert.equal(calls, 2);
  // An entity without a state yet (states loading): resolve again on the next update.
  card._hass = { entities: card._hass.entities, devices, states: {} };
  card._resolved();
  card._resolved();
  assert.equal(calls, 4);
});

test("map card adds the full screen listeners back after being re-attached, once", () => {
  const card = new RenaultMapCard();
  card._map = {};
  card._fsLink = {};
  card._bindFs();
  const active = () => listeners.filter((l) => l.on).length;
  assert.equal(active(), 3);
  card.disconnectedCallback();
  assert.equal(active(), 0);
  card.connectedCallback();
  assert.equal(active(), 3);
  card.connectedCallback();
  assert.equal(active(), 3);
  card.disconnectedCallback();
});

test("map markers are updated in place so an open popup survives a state change", () => {
  const added = [];
  const removed = [];
  const L = {
    divIcon: (o) => o,
    latLngBounds: (p) => p,
    marker: (ll) => {
      const m = {
        ll,
        on() {
          return this;
        },
        bindPopup(c) {
          this.popup = c;
          return this;
        },
        addTo() {
          added.push(m);
          return m;
        },
        setLatLng(x) {
          this.ll = x;
        },
        setIcon(i) {
          this.icon = i;
        },
        setPopupContent(c) {
          this.popup = c;
        },
      };
      return m;
    },
  };
  const card = Object.create(RenaultMapCard.prototype);
  card._config = { show_name: true, show_picture: false, show_home: false };
  card._hass = { states: {}, language: "en" };
  card._layer = { removeLayer: (m) => removed.push(m) };
  card._fitted = true;
  card._markerSet = "d1";
  card._fit = () => {};
  card._popup = (v) => `popup ${v.lat}`;
  const v = (lat) => ({ deviceId: "d1", ent: {}, name: "Car", lat, lon: 2, tracker: { state: "home", attributes: {} } });
  card._drawMarkers(L, [v(48)]);
  card._drawMarkers(L, [v(49)]);
  assert.equal(added.length, 1);
  assert.equal(removed.length, 0);
  assert.deepEqual([...added[0].ll], [49, 2]);
  assert.equal(added[0].popup, "popup 49");
  card._drawMarkers(L, []);
  assert.equal(removed.length, 1);
});

test("rnLeaseStatus over the allowance: cost of the kilometres driven, and projected cost", () => {
  const start = new Date(2026, 5, 15).getTime();
  const l = { ...lease, extra_km_cost: 0.1 };
  // 100 km allowed over 12 months, 1000 km driven after 200 days: 900 km over now, more projected.
  const st = ctx.rnLeaseStatus({ ...l, km_per_year: 100, duration: 12 }, 1100, start + 200 * DAY, []);
  assert.equal(st.state, "over");
  assert.equal(st.driven, 1000);
  assert.equal(st.costNow, (1000 - 100) * 0.1);
  assert.ok(st.cost > st.costNow);
  const ok = ctx.rnLeaseStatus(l, 1100, start + 100 * DAY, []);
  assert.equal(ok.costNow, null);
});

test("lease status text uses the same kilometres as its cost", () => {
  const card = Object.create(RenaultCard.prototype);
  const start = new Date();
  start.setDate(start.getDate() - 200);
  const d = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
  card._config = { lease: { start_date: d, duration: 12, km_per_year: 100, extra_km_cost: 1 } };
  card._hass = { language: "en", config: { currency: "EUR" }, states: { "sensor.m": { state: "1000", attributes: {} } } };
  card._leaseFetch = () => {};
  const html = card._leaseHtml({ mileage: "sensor.m" });
  assert.match(html, /Allowance exceeded by 900 km · ≈ €900/);
});

test("lease_figs chooses which lease information is shown", () => {
  const start = new Date();
  start.setDate(start.getDate() - 200);
  const d = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
  const render = (extra) => {
    const card = Object.create(RenaultCard.prototype);
    card._config = { expand_lease: true, lease: { start_date: d, duration: 36, km_per_year: 12000 }, ...extra };
    card._hass = { language: "en", config: { currency: "EUR" }, states: { "sensor.m": { state: "6000", attributes: {} } } };
    card._leaseFetch = () => {};
    card._leaseHist = { key: `sensor.m|${d}`, at: Date.now(), points: [[start.getTime(), 0], [Date.now(), 6000]] };
    return card._leaseHtml({ mileage: "sensor.m" });
  };
  // By default every figure and the chart are shown.
  const all = render();
  for (const lbl of ["Target today", "Per month", "Pace", "End of lease", "Year 1", "Mileage tracking"]) assert.match(all, new RegExp(lbl));
  // Only the chosen ones remain; the others, and the status bar, stay.
  const some = render({ lease_figs: ["budget", "projection"] });
  assert.match(some, /Per month/);
  assert.match(some, /End of lease/);
  assert.doesNotMatch(some, /Target today/);
  assert.doesNotMatch(some, /Left this month/);
  assert.doesNotMatch(some, /Pace/);
  assert.doesNotMatch(some, /Year 1/);
  assert.doesNotMatch(some, /Mileage tracking/);
  // An empty list hides them all; the lease block itself still renders.
  const none = render({ lease_figs: [] });
  for (const lbl of ["Target today", "Per month", "Pace", "End of lease", "Year 1", "Mileage tracking"]) assert.doesNotMatch(none, new RegExp(lbl));
  assert.match(none, /class="lease /);
});

test("the lease cost shows the euro sign in Romanian, Hungarian and Ukrainian, not Intl's EUR code", () => {
  for (const lang of ["ro", "hu", "uk"]) {
    const card = Object.create(RenaultCard.prototype);
    card._config = { language: lang };
    card._hass = { language: lang, config: { currency: "EUR" }, states: {} };
    assert.equal(card._money(900).replace(/\s/g, " "), "900 €");
  }
});

test("_num returns null for a non numeric state", () => {
  const card = Object.create(RenaultCard.prototype);
  card._hass = { states: { "sensor.a": { state: "abc" }, "sensor.b": { state: "12.5" }, "sensor.c": { state: "unknown" } } };
  assert.equal(card._num("sensor.a"), null);
  assert.equal(card._num("sensor.b"), 12.5);
  assert.equal(card._num("sensor.c"), null);
});

test("rnRelative formats in the given language", () => {
  assert.equal(ctx.rnRelative("en", new Date(Date.now() - 5 * 60000)), "5 minutes ago");
  assert.equal(ctx.rnRelative("fr", new Date(Date.now() - 2 * 3600000)), "il y a 2 heures");
});

test("disconnecting the card cancels the armed button, call feedback and hold timers", () => {
  const cleared = [];
  const card = Object.create(RenaultCard.prototype);
  const orig = ctx.clearTimeout;
  ctx.clearTimeout = (t) => cleared.push(t);
  card._armTimer = 42;
  card._resultTimer = 43;
  card._holdTimer = 44;
  card._limitTimer = 45;
  card._armed = "button.horn";
  card._result = { id: "button.horn", ok: true, msg: "" };
  card.disconnectedCallback();
  ctx.clearTimeout = orig;
  assert.deepEqual(cleared, [42, 43, 44, 45]);
  assert.equal(card._armed, null);
  assert.equal(card._result, null);
});

test("map editor offers the language option", () => {
  const Editor = defined["renault-map-card-editor"];
  const ed = Object.create(Editor.prototype);
  ed._config = {};
  ed._hass = { language: "en" };
  const lang = ed._schema().find((s) => s.name === "language");
  assert.equal(lang.selector.select.options.map((o) => o.value).join(","), "fr,en,de,es,sr,sr-Latn,it,nl,pt,pl,ro,da,sv,bg,ru,uk,hu,sk,cs,sl,lv,el");
  assert.equal(ctx.RnMapI18n.en.editor.language, "Language");
});

test("card editor offers fr, en, de, es, sr, sr-Latn, it, nl, pt, pl and the 12 languages added in 2.8.8", () => {
  const Editor = defined["renault-card-editor"];
  const ed = Object.create(Editor.prototype);
  ed._config = {};
  ed._hass = { language: "de" };
  const lang = ed._schema().find((s) => s.name === "language");
  assert.equal(lang.selector.select.options.map((o) => o.value).join(","), "fr,en,de,es,sr,sr-Latn,it,nl,pt,pl,ro,da,sv,bg,ru,uk,hu,sk,cs,sl,lv,el");
  assert.equal(ed._lang(), "de");
});

test("card editor: a vehicle of a supported integration without a device_tracker can be picked", () => {
  const ed = Object.create(defined["renault-card-editor"].prototype);
  ed._config = {};
  ed._hass = { language: "en" };
  const { entity } = ed._schema().find((f) => f.name === "device_id").selector.device;
  assert.ok(entity.some((f) => f.domain === "device_tracker" && !f.integration));
  assert.ok(entity.some((f) => f.integration === "vag_connect" && f.domain === "sensor"));
  assert.ok(!entity.some((f) => /^tes/.test(f.integration || "")), "Tesla's energy sites left out");
});

test("card editor: device_id picker, entity stays YAML only and is kept by an edit", () => {
  const Editor = defined["renault-card-editor"];
  const ed = Object.create(Editor.prototype);
  ed._config = { entity: "sensor.car_battery" };
  ed._hass = { language: "en" };
  const names = ed._schema().flatMap((s) => (s.type === "grid" ? s.schema : [s])).map((s) => s.name);
  assert.ok(names.includes("device_id"));
  assert.ok(!names.includes("entity"));
  let sent;
  ed.dispatchEvent = (ev) => (sent = ev.detail.config);
  ed._valueChanged({ stopPropagation() {}, detail: { value: { entity: "sensor.car_battery", name: "Car" } } });
  assert.equal(sent.entity, "sensor.car_battery");
});

test("language option labels European Portuguese explicitly", () => {
  const Editor = defined["renault-card-editor"];
  const ed = Object.create(Editor.prototype);
  ed._config = {};
  ed._hass = { language: "en" };
  const pt = ed._schema().find((s) => s.name === "language").selector.select.options.find((o) => o.value === "pt");
  assert.equal(pt.label, "Português (Portugal)");
});

test("Intl gets Home Assistant's full locale when it matches the card language, pt-PT for bare pt", () => {
  assert.equal(ctx.rnIntlLang(ctx.RnI18n, "pt", { language: "pt" }), "pt-PT");
  assert.equal(ctx.rnIntlLang(ctx.RnI18n, "pt", { language: "pt-BR" }), "pt-BR");
  assert.equal(ctx.rnIntlLang(ctx.RnI18n, "nl", { language: "nl", locale: { language: "nl-BE" } }), "nl-BE");
  assert.equal(ctx.rnIntlLang(ctx.RnI18n, "fr", { language: "pt" }), "fr");
  assert.equal(ctx.rnIntlLang(ctx.RnMapI18n, "en", undefined), "en");
  const card = Object.create(RenaultCard.prototype);
  card._config = {};
  card._hass = { language: "pt" };
  assert.equal(card._fmtNum(12345), (12345).toLocaleString("pt-PT"));
  card._config = { language: "fr" };
  assert.equal(card._intl(), "fr");
});

// Every language has exactly the English keys (nested objects included) and the same placeholders.
function i18nPaths(obj, prefix = "") {
  return Object.keys(obj).flatMap((k) =>
    obj[k] && typeof obj[k] === "object" ? i18nPaths(obj[k], `${prefix + k}.`) : [prefix + k],
  ).sort();
}
function i18nGet(obj, path) {
  return path.split(".").reduce((o, k) => o[k], obj);
}
for (const [name, table] of [["RnI18n", ctx.RnI18n], ["RnMapI18n", ctx.RnMapI18n]]) {
  test(`I18N parity: ${name} has en, fr, de, es, sr, sr-Latn, it, nl, pt, pl, ro, da, sv, bg, ru, uk, hu, sk, cs, sl, lv and el with the same keys, placeholders and no empty value`, () => {
    const ref = i18nPaths(table.en);
    for (const lang of ["fr", "de", "es", "sr", "sr-Latn", "it", "nl", "pt", "pl", "ro", "da", "sv", "bg", "ru", "uk", "hu", "sk", "cs", "sl", "lv", "el"]) {
      assert.ok(table[lang], `${name}.${lang} is missing`);
      assert.deepEqual(i18nPaths(table[lang]), ref, `${name}.${lang} keys differ from en`);
      for (const path of ref) {
        const ph = (s) => (String(s).match(/\{[a-z]+\}/g) || []).sort().join();
        assert.equal(ph(i18nGet(table[lang], path)), ph(i18nGet(table.en, path)), `${name}.${lang}.${path} placeholders`);
        assert.ok(String(i18nGet(table[lang], path)).trim(), `${name}.${lang}.${path} is empty`);
      }
      for (const path of i18nPaths(table.en).map((p) => p.replace(/\.\d+$/, "")).filter((p, i, a) => a.indexOf(p) === i)) {
        const v = i18nGet(table.en, path);
        if (Array.isArray(v)) assert.equal(i18nGet(table[lang], path).length, v.length, `${name}.${lang}.${path} length`);
      }
    }
  });

  // Serbian: no Latin letter in sr and no Cyrillic one in sr-Latn, apart from brands, proper nouns and units.
  test(`I18N script: ${name}.sr is Cyrillic and ${name}.sr-Latn is Latin`, () => {
    const allowed = /Orange Internet On the move|Home Assistant|OpenStreetMap France|OpenStreetMap|OpenTopoMap|CyclOSM|MyRenault|Renault Picture|Renault|Tesla|Volvo|Stellantis|VW|Kia|Hyundai|Toyota|Mercedes|Esri|IGN|URL|\/local\/renault\/clio\.png|\/local\/auto\.png|\bpx\b|\{[a-z]+\}/g;
    for (const path of i18nPaths(table.en)) {
      const sr = String(i18nGet(table.sr, path)).replace(allowed, "");
      assert.doesNotMatch(sr, /[A-Za-z\u00C0-\u024F]/, `${name}.sr.${path} has Latin letters: ${sr}`);
      assert.doesNotMatch(String(i18nGet(table["sr-Latn"], path)), /[\u0400-\u04FF]/, `${name}.sr-Latn.${path} has Cyrillic letters`);
    }
  });
}

test("rnResolveLang: full tag, then the part before the dash, then English", () => {
  for (const table of [ctx.RnI18n, ctx.RnMapI18n]) {
    assert.equal(ctx.rnResolveLang(table, "fr-FR"), "fr");
    assert.equal(ctx.rnResolveLang(table, "sr-Latn"), "sr-Latn");
    assert.equal(ctx.rnResolveLang(table, "sr"), "sr");
    assert.equal(ctx.rnResolveLang(table, "pt-BR"), "pt");
    assert.equal(ctx.rnResolveLang(table, undefined), "en");
  }
});

test("rnResolveLang: it-IT, nl-BE, pt, pt-BR (European Portuguese), pl-PL, sr-Latn and ja", () => {
  const cases = { "it-IT": "it", "nl-BE": "nl", pt: "pt", "pt-BR": "pt", "pl-PL": "pl", "sr-Latn": "sr-Latn", ja: "en" };
  for (const table of [ctx.RnI18n, ctx.RnMapI18n]) {
    for (const [tag, want] of Object.entries(cases)) assert.equal(ctx.rnResolveLang(table, tag), want, tag);
  }
  const card = Object.create(RenaultCard.prototype);
  card._config = {};
  card._hass = { language: "pt-BR" };
  assert.equal(card._t("locked"), "Trancado");
  card._hass = { language: "pl-PL" };
  assert.equal(card._t("locked"), "Zablokowany");
  const map = Object.create(RenaultMapCard.prototype);
  map._hass = { language: "nl-BE" };
  map._config = {};
  assert.equal(map._mt().fullscreen, "Volledig scherm");
  map._config = { language: "it" };
  assert.equal(map._mt().fullscreen, "Schermo intero");
});

test("rnResolveLang: the 12 languages added in 2.8.8, with and without a region", () => {
  const cases = { "ro-RO": "ro", "da-DK": "da", "sv-SE": "sv", "sv-FI": "sv", bg: "bg", "ru-RU": "ru", uk: "uk", "hu-HU": "hu", "sk-SK": "sk", "cs-CZ": "cs", "sl-SI": "sl", "lv-LV": "lv", "el-GR": "el", "el-CY": "el" };
  for (const table of [ctx.RnI18n, ctx.RnMapI18n]) {
    for (const [tag, want] of Object.entries(cases)) assert.equal(ctx.rnResolveLang(table, tag), want, tag);
  }
  const card = Object.create(RenaultCard.prototype);
  card._config = {};
  card._hass = { language: "cs" };
  assert.equal(card._t("locked"), "Zamčeno");
  card._hass = { language: "el-GR" };
  assert.equal(card._t("locked"), "Κλειδωμένο");
  const map = Object.create(RenaultMapCard.prototype);
  map._hass = { language: "uk" };
  map._config = {};
  assert.equal(map._mt().fullscreen, "Повноекранний режим");
  map._config = { language: "sv" };
  assert.equal(map._mt().fullscreen, "Helskärm");
});

test("language option labels the 12 languages added in 2.8.8 with their native names", () => {
  const Editor = defined["renault-card-editor"];
  const ed = Object.create(Editor.prototype);
  ed._config = {};
  ed._hass = { language: "en" };
  const opts = ed._schema().find((s) => s.name === "language").selector.select.options;
  const label = (v) => opts.find((o) => o.value === v).label;
  assert.deepEqual(
    ["ro", "da", "sv", "bg", "ru", "uk", "hu", "sk", "cs", "sl", "lv", "el"].map(label),
    ["Română", "Dansk", "Svenska", "Български", "Русский", "Українська", "Magyar", "Slovenčina", "Čeština", "Slovenščina", "Latviešu", "Ελληνικά"],
  );
});

test("Home Assistant in sr-Latn picks sr-Latn on the cards and editors; the card language comes first", () => {
  const card = Object.create(RenaultCard.prototype);
  card._hass = { language: "sr-Latn" };
  card._config = {};
  assert.equal(card._lang(), "sr-Latn");
  assert.equal(card._t("locked"), "Zaključano");
  card._config = { language: "fr" };
  assert.equal(card._lang(), "fr");
  card._config = {};
  card._hass = { language: "sr" };
  assert.equal(card._t("locked"), "Закључано");
  const ed = Object.create(defined["renault-card-editor"].prototype);
  ed._hass = { language: "sr-Latn" };
  assert.equal(ed._lang(), "sr-Latn");
  const map = Object.create(RenaultMapCard.prototype);
  map._hass = { language: "sr-Latn" };
  map._config = {};
  assert.equal(map._lang(), "sr-Latn");
  assert.equal(map._mt().fullscreen, "Ceo ekran");
  map._config = { language: "sr" };
  assert.equal(map._mt().fullscreen, "Цео екран");
  map._config = { language: "ja" };
  assert.equal(map._lang(), "en");
  assert.equal(ctx.rnMapLang({ language: "sr-Latn" }), "sr-Latn");
});

test("Intl output for sr-Latn is in the Latin script, sr in Cyrillic", () => {
  const latin = [
    ctx.rnRelative("sr-Latn", new Date(Date.now() - 5 * 60000)),
    new Date(2026, 10, 1).toLocaleDateString("sr-Latn", { day: "numeric", month: "long" }),
    new Date(2026, 10, 1).toLocaleDateString("sr-Latn", { month: "short", year: "numeric" }),
  ];
  for (const s of latin) assert.doesNotMatch(s, /[\u0400-\u04FF]/, s);
  assert.match(latin[0], /[a-z]/);
  assert.match(ctx.rnRelative("sr", new Date(Date.now() - 5 * 60000)), /[\u0400-\u04FF]/);
});

// Registries as Home Assistant sends them: unchanged (same references) while states come and go,
// e.g. when the config entry is reloaded.
function renaultRegistry() {
  const reg = (entity_id, translation_key) => ({ entity_id, device_id: "d1", platform: "renault", translation_key });
  const entities = {
    "sensor.car_mileage": reg("sensor.car_mileage", "mileage"),
    "sensor.car_battery_level": reg("sensor.car_battery_level", "battery_level"),
    "device_tracker.car_location": reg("device_tracker.car_location", "location"),
  };
  return { entities, devices: { d1: { id: "d1", name: "Car", model: "Espace" } } };
}

function renaultStates(which) {
  const all = {
    "sensor.car_mileage": { state: "1000", attributes: {} },
    "sensor.car_battery_level": { state: "80", attributes: { device_class: "battery" } },
    "device_tracker.car_location": { state: "home", attributes: { latitude: 48.1, longitude: -1.7 } },
  };
  return Object.fromEntries(which.map((id) => [id, all[id]]));
}

for (const config of [{ device_id: "d1" }, {}]) {
  test(`entities are resolved once their states come back with the same registries (${config.device_id ? "device_id" : "auto"})`, () => {
    const { entities, devices } = renaultRegistry();
    const card = Object.create(RenaultCard.prototype);
    card._config = config;
    // Only the mileage has a state at first, then nothing (entry reloading), then the states come
    // back one at a time.
    card._hass = { entities, devices, states: renaultStates(["sensor.car_mileage"]) };
    card._resolved();
    card._hass = { entities, devices, states: {} };
    card._resolved();
    card._hass = { entities, devices, states: renaultStates(["sensor.car_mileage"]) };
    card._resolved();
    card._hass = { entities, devices, states: renaultStates(Object.keys(entities)) };
    const r = card._resolved();
    assert.equal(r.deviceId, "d1");
    assert.equal(r.ent.mileage, "sensor.car_mileage");
    assert.equal(r.ent.battery_level, "sensor.car_battery_level");
    assert.equal(r.ent.location, "device_tracker.car_location");
    // Then cached while nothing is missing.
    let calls = 0;
    const resolve = card._resolve;
    card._resolve = function () {
      calls++;
      return resolve.call(this);
    };
    card._hass = { entities, devices, states: renaultStates(Object.keys(entities)) };
    card._resolved();
    assert.equal(calls, 0);
  });
}

test("map card finds the vehicle once its states come back with the same registries", () => {
  const { entities, devices } = renaultRegistry();
  const card = Object.create(RenaultMapCard.prototype);
  card._config = {};
  card._hass = { entities, devices, states: {} };
  assert.equal(card._vehicles().length, 0);
  card._hass = { entities, devices, states: renaultStates(["sensor.car_mileage"]) };
  assert.equal(card._vehicles().length, 0);
  card._hass = { entities, devices, states: renaultStates(Object.keys(entities)) };
  const v = card._vehicles();
  assert.equal(v.length, 1);
  assert.equal(v[0].ent.battery_level, "sensor.car_battery_level");
});

test("map card does not walk the registry again for a configured vehicle without a tracker", () => {
  const { entities, devices } = renaultRegistry();
  delete entities["device_tracker.car_location"];
  const card = Object.create(RenaultMapCard.prototype);
  card._config = { devices: ["d1"] };
  card._hass = { entities, devices, states: renaultStates(["sensor.car_mileage", "sensor.car_battery_level"]) };
  const first = card._discovered();
  card._hass = { entities, devices, states: renaultStates(["sensor.car_mileage", "sensor.car_battery_level"]) };
  assert.equal(card._discovered(), first);
});

test("no statistics request before the lease has started", () => {
  const card = Object.create(RenaultCard.prototype);
  const start = new Date();
  start.setDate(start.getDate() + 30);
  const d = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
  card._config = { lease: { start_date: d, duration: 36, km_per_year: 12000 } };
  card._hass = { language: "en", states: { "sensor.m": { state: "10", attributes: {} } } };
  let fetched = 0;
  card._leaseFetch = () => fetched++;
  assert.equal(card._leaseHtml({ mileage: "sensor.m" }), "");
  assert.equal(fetched, 0);
});

test("map card clears stale markers when no vehicle has a position any more", () => {
  const card = Object.create(RenaultMapCard.prototype);
  card._config = {};
  card._hass = { states: {}, language: "en", devices: { d1: { manufacturer: "Renault" } } };
  card._discovered = () => ({ ids: ["d1"] });
  card._ensureShell = () => {};
  card._reloadTilesIfNeeded = () => {};
  card._darkTiles = () => false;
  const el = () => ({ style: {}, classList: { toggle() {} }, hidden: true });
  const header = el();
  const mapEl = el();
  const message = el();
  card._root = { querySelector: (s) => (s === ".header" ? header : s === ".map" ? mapEl : message) };
  card._vehicles = () => [];
  let cleared = 0;
  card._layer = { clearLayers: () => cleared++ };
  card._markers = { d1: {} };
  card._homeMarker = {};
  card._markerSet = "d1";
  card._bounds = [[48, 2]];
  card._update();
  assert.equal(cleared, 1);
  assert.deepEqual(Object.keys(card._markers), []);
  assert.equal(card._homeMarker, null);
  assert.equal(card._bounds, null);
  assert.equal(message.hidden, false);
});

test("rnPhotoEntity resolves the entity once; rnPhotoUrl only reads its state", () => {
  const entities = {
    "sensor.car_picture": { entity_id: "sensor.car_picture", device_id: "d1", platform: "renault_picture" },
  };
  assert.equal(ctx.rnPhotoEntity({ entities }, "d1"), "sensor.car_picture");
  assert.equal(ctx.rnPhotoEntity({ entities }, "d2"), null);
  assert.equal(ctx.rnPhotoEntity({}, "d1"), null);
  const hass = { states: { "sensor.car_picture": { state: "available", attributes: { picture_large: "/large.png" } } } };
  assert.equal(ctx.rnPhotoUrl(hass, "sensor.car_picture"), "/large.png");
  assert.equal(ctx.rnPhotoUrl(hass, null), null);
  assert.equal(ctx.rnPhotoUrl({ states: {} }, "sensor.car_picture"), null);
});

test("rnMyRenaultPhoto returns the renault_picture URL of the device, or null", () => {
  const entities = {
    "sensor.car_mileage": { entity_id: "sensor.car_mileage", device_id: "d1", platform: "renault" },
    "sensor.car_picture": { entity_id: "sensor.car_picture", device_id: "d1", platform: "renault_picture" },
    "sensor.other_picture": { entity_id: "sensor.other_picture", device_id: "d2", platform: "renault_picture" },
  };
  const url = "https://myrenault.example/large.png";
  // picture_large wins.
  let hass = { entities, states: { "sensor.car_picture": { state: "available", attributes: { picture_large: url, entity_picture: "/small.png" } } } };
  assert.equal(ctx.rnMyRenaultPhoto(hass, { deviceId: "d1" }), url);
  // falls back to entity_picture when picture_large is absent.
  hass = { entities, states: { "sensor.car_picture": { state: "available", attributes: { entity_picture: "/small.png" } } } };
  assert.equal(ctx.rnMyRenaultPhoto(hass, { deviceId: "d1" }), "/small.png");
  // unavailable → null.
  hass = { entities, states: { "sensor.car_picture": { state: "unavailable", attributes: { picture_large: url } } } };
  assert.equal(ctx.rnMyRenaultPhoto(hass, { deviceId: "d1" }), null);
  // no URL attribute → null.
  hass = { entities, states: { "sensor.car_picture": { state: "available", attributes: {} } } };
  assert.equal(ctx.rnMyRenaultPhoto(hass, { deviceId: "d1" }), null);
  // only the matching device is used (d2's picture is ignored for d1).
  hass = { entities, states: { "sensor.other_picture": { state: "available", attributes: { picture_large: url } } } };
  assert.equal(ctx.rnMyRenaultPhoto(hass, { deviceId: "d1" }), null);
  // defensive: missing hass pieces or deviceId never throw.
  assert.equal(ctx.rnMyRenaultPhoto(undefined, { deviceId: "d1" }), null);
  assert.equal(ctx.rnMyRenaultPhoto({}, { deviceId: "d1" }), null);
  assert.equal(ctx.rnMyRenaultPhoto({ entities, states: {} }, {}), null);
});

test("map signature changes when the MyRenault photo arrives after the tracker", () => {
  const { entities, devices } = renaultRegistry();
  entities["sensor.car_picture"] = { entity_id: "sensor.car_picture", device_id: "d1", platform: "renault_picture" };
  const states = {
    ...renaultStates(Object.keys(renaultRegistry().entities)),
    "sensor.car_picture": { state: "unknown", attributes: {} },
  };
  const card = Object.create(RenaultMapCard.prototype);
  card._config = { language: "en" };
  card._hass = { entities, devices, states };
  const before = card._signature();
  const disc = card._discovered();
  assert.equal(disc.photos.d1, "sensor.car_picture");
  card._hass = {
    entities,
    devices,
    states: { ...states, "sensor.car_picture": { state: "ok", attributes: { picture_large: "/car.png" } } },
  };
  assert.equal(card._discovered(), disc);
  assert.notEqual(card._signature(), before);
  assert.equal(card._vehicles()[0].image, "/car.png");
});

test("leaving the view in pseudo full screen removes the full screen classes", () => {
  const card = new RenaultMapCard();
  const classes = new Set(["fullscreen", "pseudo"]);
  const haCard = { classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) } };
  card._root = { querySelector: () => haCard };
  card._pseudoFs = true;
  card.disconnectedCallback();
  assert.equal(card._pseudoFs, false);
  assert.equal(classes.size, 0);
});

test("map popup falls back to the tracker time when the last activity is unavailable", () => {
  const card = Object.create(RenaultMapCard.prototype);
  card._config = { language: "en", show_picture: false };
  const updated = new Date(Date.now() - 5 * 60000).toISOString();
  card._hass = { language: "en", states: { "sensor.last": { state: "unavailable", attributes: {} } } };
  const html = card._popup({
    ent: { location: "device_tracker.car", location_last_activity: "sensor.last" },
    tracker: { state: "home", last_updated: updated, attributes: {} },
    name: "Car",
    lat: 48,
    lon: 2,
  });
  assert.match(html, /5 minutes ago/);
});

test("refreshed lease statistics with the same key are rendered", () => {
  const card = Object.create(RenaultCard.prototype);
  card._config = {};
  card._hass = { language: "en", states: {} };
  card.shadowRoot = { activeElement: null };
  card._resolved = () => ({ deviceId: "d1", ent: {} });
  card._timeSig = () => "";
  let renders = 0;
  card._render = () => renders++;
  card._leaseHist = { key: "k", at: 1, points: [] };
  card._update();
  card._update();
  assert.equal(renders, 1);
  card._leaseHist = { key: "k", at: 2, points: [[0, 1]] };
  card._update();
  assert.equal(renders, 2);
});

// Leaflet that cannot be loaded (vehicle-card.js copied alone, network error): fake <script> tags fail.
function failingScripts() {
  const head = [];
  const saved = { head: ctx.document.head, createElement: ctx.document.createElement, base: ctx.rnBaseUrl };
  ctx.rnBaseUrl = "/local/";
  ctx.document.head = {
    appendChild: (s) => {
      head.push(s);
      s.remove = () => head.splice(head.indexOf(s), 1);
      queueMicrotask(() => s.onerror?.());
    },
  };
  ctx.document.createElement = () => ({});
  let appended = 0;
  const append = ctx.document.head.appendChild;
  ctx.document.head.appendChild = (s) => {
    appended++;
    append(s);
  };
  return {
    head,
    appended: () => appended,
    restore() {
      ctx.document.head = saved.head;
      ctx.document.createElement = saved.createElement;
      ctx.rnBaseUrl = saved.base;
      ctx.rnLeafletFailedAt = 0;
      ctx.rnLeafletPromise = null;
    },
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function mapCardWithVehicle() {
  const card = Object.create(RenaultMapCard.prototype);
  card._config = {};
  card._hass = { states: {}, language: "en", devices: { d1: { manufacturer: "Renault" } } };
  card._discovered = () => ({ ids: ["d1"] });
  card._ensureShell = () => {};
  card._reloadTilesIfNeeded = () => {};
  card._darkTiles = () => false;
  card._vehicles = () => [{ deviceId: "d1", name: "Captur", model: "Captur II", ent: { location: "device_tracker.captur" }, tracker: { state: "home" } }];
  const el = () => ({ style: {}, classList: { toggle() {} }, hidden: true });
  const els = { ".header": el(), ".map": el(), ".message": el() };
  card._root = { querySelector: (s) => els[s] };
  return { card, message: els[".message"] };
}

test("map card does not inject a new leaflet.js tag on every update after a failed load", async () => {
  const s = failingScripts();
  try {
    const { card, message } = mapCardWithVehicle();
    card._update();
    await flush();
    assert.equal(message.hidden, false);
    for (let i = 0; i < 4; i++) {
      card._update();
      await flush();
    }
    assert.equal(s.appended(), 1);
    // The failed tag is not left behind in <head>.
    assert.equal(s.head.length, 0);
    // A second map card on the same dashboard does not retry either.
    const other = mapCardWithVehicle();
    other.card._update();
    await flush();
    assert.equal(s.appended(), 1);
    assert.equal(other.message.hidden, false);
  } finally {
    s.restore();
  }
});

test("map card keeps the Leaflet error visible during the next updates", async () => {
  const s = failingScripts();
  try {
    const { card, message } = mapCardWithVehicle();
    card._update();
    await flush();
    const text = message.textContent;
    assert.match(text, /leaflet\.js/);
    card._update();
    // Synchronously after the update, before the promise settles: no flicker.
    assert.equal(message.hidden, false);
    await flush();
    assert.equal(message.hidden, false);
    assert.equal(message.textContent, text);
  } finally {
    s.restore();
  }
});

test("map card retries loading Leaflet once the retry delay has passed", async () => {
  const s = failingScripts();
  try {
    const { card } = mapCardWithVehicle();
    card._update();
    await flush();
    assert.equal(s.appended(), 1);
    ctx.rnLeafletFailedAt = Date.now() - ctx.RN_LEAFLET_RETRY_MS - 1;
    card._update();
    await flush();
    assert.equal(s.appended(), 2);
  } finally {
    s.restore();
  }
});

test("map card hides the Leaflet error once Leaflet loads", async () => {
  const s = failingScripts();
  try {
    const { card, message } = mapCardWithVehicle();
    card._update();
    await flush();
    assert.equal(message.hidden, false);
    card._ensureMap = () => {};
    card._drawMarkers = () => {};
    ctx.L = { map() {} };
    card._update();
    await flush();
    assert.equal(message.hidden, true);
  } finally {
    delete ctx.L;
    s.restore();
  }
});

test("map card hides the no-vehicle message as soon as a vehicle has a position", () => {
  const { card, message } = mapCardWithVehicle();
  const vehicles = card._vehicles;
  card._vehicles = () => [];
  card._update();
  assert.equal(message.hidden, false);
  card._vehicles = vehicles;
  const saved = ctx.rnLoadLeaflet;
  ctx.rnLoadLeaflet = () => new Promise(() => {});
  try {
    card._update();
    assert.equal(message.hidden, true);
  } finally {
    ctx.rnLoadLeaflet = saved;
  }
});

// Fake Leaflet whose markers record their event handlers, so a test can open a popup.
function leafletWithEvents() {
  const added = [];
  const L = {
    divIcon: (o) => o,
    latLngBounds: (p) => p,
    marker: (ll) => {
      const m = {
        ll,
        handlers: {},
        on(type, fn) {
          (this.handlers[type] ||= []).push(fn);
          return this;
        },
        fire(type) {
          for (const fn of this.handlers[type] || []) fn({ target: this });
        },
        bindPopup(c) {
          this.popup = c;
          return this;
        },
        addTo() {
          added.push(m);
          return m;
        },
        setLatLng(x) {
          this.ll = x;
        },
        setIcon(i) {
          this.icon = i;
        },
        setPopupContent(c) {
          this.popup = c;
        },
      };
      return m;
    },
  };
  return { L, added };
}

function mapCardForPopups(hass) {
  const card = Object.create(RenaultMapCard.prototype);
  card._config = { language: "en", show_name: true, show_picture: false, show_home: false };
  card._hass = hass;
  card._layer = { removeLayer() {} };
  card._fitted = true;
  card._markerSet = "d1";
  card._fit = () => {};
  return card;
}

const parkedCar = (lat = 48) => ({
  deviceId: "d1",
  ent: { location: "device_tracker.car", location_last_activity: "sensor.last" },
  tracker: { state: "home", attributes: {} },
  name: "Car",
  lat,
  lon: 2,
});

test("map popup shows the current relative time when opened, without any state change", () => {
  const VmDate = vm.runInContext("Date", ctx);
  const realNow = VmDate.now;
  const start = realNow();
  try {
    const hass = { language: "en", states: { "sensor.last": { state: new Date(start - 2 * 60000).toISOString(), attributes: {} } } };
    const card = mapCardForPopups(hass);
    const { L, added } = leafletWithEvents();
    card._drawMarkers(L, [parkedCar()]);
    assert.match(added[0].popup, /2 minutes ago/);
    // Three hours later, nothing changed in Home Assistant: the user opens the popup.
    VmDate.now = () => start + 3 * 3600000;
    added[0].fire("popupopen");
    assert.match(added[0].popup, /3 hours ago/);
  } finally {
    VmDate.now = realNow;
  }
});

test("map popup opened after a redraw uses the latest vehicle, with one handler per marker", () => {
  const hass = { language: "en", states: { "sensor.last": { state: new Date().toISOString(), attributes: {} } } };
  const card = mapCardForPopups(hass);
  const { L, added } = leafletWithEvents();
  card._drawMarkers(L, [parkedCar(48)]);
  card._drawMarkers(L, [parkedCar(49)]);
  assert.equal(added.length, 1);
  assert.equal(added[0].handlers.popupopen.length, 1);
  added[0].popup = "";
  added[0].fire("popupopen");
  assert.match(added[0].popup, /destination=49%2C2/);
  // The vehicle lost its position and its marker was removed: a late popupopen must not throw.
  card._drawMarkers(L, []);
  assert.doesNotThrow(() => added[0].fire("popupopen"));
});

test("lease ending in a shorter month ends on its last day, not in the next month", () => {
  const ymd = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];
  const lease13 = { start_date: "2024-01-31", duration: 13, km_per_year: 10000 };
  assert.deepEqual(ymd(ctx.rnLeaseDates(lease13).end), [2025, 2, 28]);
  // Leap year: 31 January + 1 month is 29 February.
  assert.deepEqual(ymd(ctx.rnLeaseDates({ ...lease13, duration: 1 }).end), [2024, 2, 29]);
  // A start day that exists in every month is unchanged.
  assert.deepEqual(ymd(ctx.rnLeaseDates({ ...lease13, start_date: "2024-01-15" }).end), [2025, 2, 15]);
  const lease37 = { start_date: "2023-10-31", duration: 37, km_per_year: 10000, start_mileage: 0 };
  assert.deepEqual(ymd(ctx.rnLeaseDates(lease37).end), [2026, 11, 30]);
  // Last contract year: from 31 October 2026 to 30 November 2026.
  const st = ctx.rnLeaseStatus(lease37, 30000, new Date(2026, 10, 15).getTime(), [[new Date(2026, 9, 30).getTime(), 29000]]);
  assert.equal(st.year.index, 4);
  assert.deepEqual(ymd(st.year.start), [2026, 10, 31]);
  assert.deepEqual(ymd(st.year.end), [2026, 11, 30]);
  // Contract year boundaries from a 30 August start: 28 February of the following years is not skipped.
  const st2 = ctx.rnLeaseStatus({ start_date: "2024-08-30", duration: 36, km_per_year: 10000 }, 100, new Date(2025, 8, 1).getTime(), [[new Date(2025, 7, 29).getTime(), 90]]);
  assert.deepEqual(ymd(st2.year.start), [2025, 8, 30]);
});

// Fake shadow root: setting innerHTML replaces the focusable elements, as a real re-render does.
function fakeShadow(html) {
  const parse = (h) =>
    [...h.matchAll(/<(\w+)[^>]*?(data-press|data-more|data-lease-toggle)(?:="([^"]*)")?[^>]*>/g)]
      .filter((m) => m[2] !== "data-lease-toggle" || /class="lease-head"/.test(m[0]))
      .map((m) => {
        const el = { tagName: m[1].toUpperCase(), dataset: {}, className: (m[0].match(/class="([^"]*)"/) || [])[1] || "" };
        const key = { "data-press": "press", "data-more": "more", "data-lease-toggle": "leaseToggle" }[m[2]];
        el.dataset[key] = m[3] ?? "";
        el.focus = (opts) => {
          root.activeElement = el;
          root.focusOptions = opts;
        };
        return el;
      });
  const root = {
    activeElement: null,
    els: parse(html),
    get innerHTML() {
      return "";
    },
    set innerHTML(h) {
      root.els = parse(h);
      root.activeElement = null;
    },
    querySelectorAll: () => root.els,
  };
  return root;
}

test("the focused button, tile or lease header keeps the focus across a re-render", () => {
  const card = Object.create(RenaultCard.prototype);
  const page = (armed) =>
    '<div class="tile" data-more="sensor.a" role="button" tabindex="0"></div>' +
    '<div class="lease" data-lease-toggle><div class="lease-head" data-lease-toggle role="button" tabindex="0"></div></div>' +
    '<button class="btn" data-press="button.flash"></button>' +
    `<button class="btn${armed ? " armed" : ""}" data-press="button.horn"></button>`;
  card.shadowRoot = fakeShadow(page(false));
  for (const pick of [(e) => e.dataset.press === "button.horn", (e) => e.dataset.more === "sensor.a", (e) => e.dataset.leaseToggle !== undefined]) {
    const target = card.shadowRoot.els.find(pick);
    target.focus();
    card._setHtml(page(true));
    const now = card.shadowRoot.activeElement;
    assert.ok(now, "focus lost");
    assert.notEqual(now, target);
    assert.ok(pick(now));
    // A hass update must not scroll the dashboard to the card: the focus comes back without scrolling.
    assert.equal(card.shadowRoot.focusOptions?.preventScroll, true);
  }
  // Nothing focused in the card: nothing is focused after the render either.
  card.shadowRoot.activeElement = null;
  card._setHtml(page(false));
  assert.equal(card.shadowRoot.activeElement, null);
  // The focused button is gone (the entity was removed): no error, no focus.
  card.shadowRoot.els.find((e) => e.dataset.press === "button.horn").focus();
  card._setHtml('<button class="btn" data-press="button.flash"></button>');
  assert.equal(card.shadowRoot.activeElement, null);
});

test("card styles declare no transition, which the full re-render could never play", () => {
  const card = Object.create(RenaultCard.prototype);
  assert.doesNotMatch(card._styles(), /transition/);
});

test("map controls follow the theme instead of Leaflet's fixed white", () => {
  const css = RenaultMapCard._styles();
  const rule = (sel) => css.split("}").find((r) => r.trim().startsWith(`${sel} {`)) || "";
  assert.match(rule(".leaflet-container .leaflet-bar a"), /background-color: var\(--card-background-color/);
  assert.match(rule(".leaflet-container .leaflet-bar a"), /color: var\(--primary-text-color/);
  assert.match(rule(".leaflet-container .leaflet-control-attribution"), /var\(--card-background-color/);
  assert.match(rule(".leaflet-container .leaflet-control-attribution"), /color: var\(--primary-text-color/);
  assert.doesNotMatch(css, /#333/);
});

// ── Review pass 9 ────────────────────────────────────────────────────────────

// A lease of `months` months ending `days` days from today (midnight), as the card config reads it.
function leaseEndingIn(days, months = 36) {
  const end = new Date();
  end.setHours(0, 0, 0, 0);
  end.setDate(end.getDate() + days);
  const start = new Date(end.getFullYear(), end.getMonth() - months, end.getDate());
  const iso = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
  return { start_date: iso, duration: months, km_per_year: 20000 };
}
function leaseLine(lang, days) {
  const card = Object.create(RenaultCard.prototype);
  card._config = { lease: leaseEndingIn(days), language: lang };
  card._hass = { language: lang, config: { currency: "EUR" }, states: { "sensor.m": { state: "1000", attributes: {} } } };
  card._leaseFetch = () => {};
  return card._leaseHtml({ mileage: "sensor.m" });
}

test("lease end line: one month left is singular, not '1 months'", () => {
  const html = leaseLine("en", 40);
  assert.match(html, /· 1 month</);
  assert.match(leaseLine("en", 70), /· 2 months</);
  assert.match(leaseLine("de", 40), /· 1 Monat</);
  assert.match(leaseLine("es", 40), /· 1 mes</);
});

test("lease end line: under a month shows the days left instead of '0 months'", () => {
  const html = leaseLine("en", 10);
  assert.doesNotMatch(html, /0 months/);
  assert.match(html, /· \d+ d</);
  assert.match(leaseLine("fr", 10), /· \d+ j</);
});

test("lease months left: plural forms for 1, 2, 5, 21 and 22 in every language", () => {
  const card = Object.create(RenaultCard.prototype);
  const want = {
    en: ["1 month", "2 months", "5 months", "21 months", "22 months"],
    fr: ["1 mois", "2 mois", "5 mois", "21 mois", "22 mois"],
    de: ["1 Monat", "2 Monate", "5 Monate", "21 Monate", "22 Monate"],
    es: ["1 mes", "2 meses", "5 meses", "21 meses", "22 meses"],
    it: ["Manca 1 mese", "Mancano 2 mesi", "Mancano 5 mesi", "Mancano 21 mesi", "Mancano 22 mesi"],
    pt: ["Falta 1 mês", "Faltam 2 meses", "Faltam 5 meses", "Faltam 21 meses", "Faltam 22 meses"],
    // Abbreviations, the same for every number.
    nl: ["1 mnd", "2 mnd", "5 mnd", "21 mnd", "22 mnd"],
    pl: ["1 mies.", "2 mies.", "5 mies.", "21 mies.", "22 mies."],
    sr: ["1 мес.", "2 мес.", "5 мес.", "21 мес.", "22 мес."],
    "sr-Latn": ["1 mes.", "2 mes.", "5 mes.", "21 mes.", "22 mes."],
    da: ["1 måned", "2 måneder", "5 måneder", "21 måneder", "22 måneder"],
    sv: ["1 månad", "2 månader", "5 månader", "21 månader", "22 månader"],
    bg: ["1 месец", "2 месеца", "5 месеца", "21 месеца", "22 месеца"],
    el: ["1 μήνας", "2 μήνες", "5 μήνες", "21 μήνες", "22 μήνες"],
    hu: ["1 hónap", "2 hónap", "5 hónap", "21 hónap", "22 hónap"],
    ru: ["1 мес.", "2 мес.", "5 мес.", "21 мес.", "22 мес."],
    uk: ["1 міс.", "2 міс.", "5 міс.", "21 міс.", "22 міс."],
    sk: ["1 mes.", "2 mes.", "5 mes.", "21 mes.", "22 mes."],
    cs: ["1 měs.", "2 měs.", "5 měs.", "21 měs.", "22 měs."],
    sl: ["1 mes.", "2 mes.", "5 mes.", "21 mes.", "22 mes."],
    lv: ["1 mēn.", "2 mēn.", "5 mēn.", "21 mēn.", "22 mēn."],
    // The number after a label, the same for every number.
    ro: ["Luni rămase: 1", "Luni rămase: 2", "Luni rămase: 5", "Luni rămase: 21", "Luni rămase: 22"],
  };
  for (const [lang, texts] of Object.entries(want)) {
    card._config = { language: lang };
    card._hass = { language: lang };
    [1, 2, 5, 21, 22].forEach((n, i) => {
      assert.equal(card._leaseLeft({ ended: false, monthsLeft: n, daysLeft: Math.round(n * 30.44) }), texts[i], `${lang} ${n}`);
    });
  }
});

test("rnLeaseStatus gives the whole days left", () => {
  const start = new Date(2026, 5, 15).getTime();
  const end = new Date(2026, 6, 15).getTime();
  const st = ctx.rnLeaseStatus({ ...lease, duration: 1 }, 100, end - 10 * DAY - 3600000, []);
  assert.equal(st.daysLeft, 11);
  assert.equal(ctx.rnLeaseStatus({ ...lease, duration: 1 }, 100, start, []).daysLeft, 30);
});

// WCAG contrast of the coloured texts, with Home Assistant's default themes.
const THEMES = {
  light: { card: "#ffffff", sec: "#e5e5e5", primary: "#212121" },
  dark: { card: "#1c1c1c", sec: "#282828", primary: "#e1e1e1" },
};
const STATE = { warning: "#ffa600", success: "#43a047", error: "#db4437" };
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, p) => a.map((x, i) => x * p + b[i] * (1 - p));
const lum = (c) => {
  const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
// Resolves a CSS colour made of var(--x-color, …) and color-mix(in srgb, A p%, B) for a theme.
function resolve(expr, theme) {
  const t = THEMES[theme];
  const v = (name) => (name === "primary-text-color" ? hex(t.primary) : hex(STATE[name.replace("-color", "")]));
  const s = expr.trim();
  const m = s.match(/^color-mix\(in srgb, var\(--([\w-]+)[^)]*\) (\d+)%, var\(--([\w-]+)[^)]*\)\)$/);
  if (m) return mix(v(m[1]), v(m[3]), Number(m[2]) / 100);
  const w = s.match(/^var\(--([\w-]+)/);
  assert.ok(w, `unexpected colour ${s}`);
  return v(w[1]);
}
function ruleColor(css, selector) {
  const rule = css.split("}").find((r) => r.trim().startsWith(`${selector} {`) || r.includes(`, ${selector} {`));
  assert.ok(rule, `no rule for ${selector}`);
  return rule.match(/(?:^|[ ;{])color: ([^;]+);/)[1];
}

test("coloured texts reach 4.5:1 in the light and dark themes", () => {
  const css = Object.create(RenaultCard.prototype)._styles();
  for (const theme of ["light", "dark"]) {
    const t = THEMES[theme];
    for (const [sel, state] of [[".chip.warn", "warning"], [".chip.ok", "success"]]) {
      const bg = mix(hex(STATE[state]), hex(t.card), 0.15);
      const r = ratio(resolve(ruleColor(css, sel), theme), bg);
      assert.ok(r >= 4.5, `${sel} ${theme}: ${r.toFixed(2)}`);
    }
    for (const sel of [".tile.warn .val", ".fig.warn .val"]) {
      const r = ratio(resolve(ruleColor(css, sel), theme), hex(t.sec));
      assert.ok(r >= 4.5, `${sel} ${theme}: ${r.toFixed(2)}`);
    }
  }
});

test("lease status and figure sub-texts are inked, the bar keeps the state colour", () => {
  const card = Object.create(RenaultCard.prototype);
  const start = new Date();
  start.setDate(start.getDate() - 200);
  const d = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
  card._hass = { language: "en", config: { currency: "EUR" }, states: { "sensor.m": { state: "1000", attributes: {} } } };
  card._leaseFetch = () => {};
  // over (error), warn (warning) and ok (success) leases.
  for (const kmYear of [100, 1500, 100000]) {
    card._config = { lease: { start_date: d, duration: 12, km_per_year: kmYear } };
    const html = card._leaseHtml({ mileage: "sensor.m" });
    const status = html.match(/class="lease-status" style="color:([^"]+)"/)[1];
    for (const theme of ["light", "dark"]) {
      const r = ratio(resolve(status, theme), hex(THEMES[theme].sec));
      assert.ok(r >= 4.5, `lease status ${kmYear} ${theme}: ${r.toFixed(2)}`);
    }
    for (const [, sub] of html.matchAll(/class="sub" style="color:([^"]+)"/g)) {
      for (const theme of ["light", "dark"]) {
        const figBg = mix(hex(THEMES[theme].primary), hex(THEMES[theme].sec), 0.07);
        const r = ratio(resolve(sub, theme), figBg);
        assert.ok(r >= 4.5, `figure sub ${theme}: ${r.toFixed(2)}`);
      }
    }
    assert.match(html, /class="fill" style="width:[\d.]+%;background:var\(--(error|warning|success)-color/);
  }
});

// Narrow cards (6 columns of the Sections view, about 240 px): the rules that keep the vehicle name and
// the location visible. The measured widths are in the pull request; this guards the CSS.
function cssRule(css, selector) {
  return css.split("}").filter((r) => r.trim().startsWith(`${selector} {`)).join(" ");
}

test("header: the plate shrinks instead of squeezing the vehicle name to nothing", () => {
  const css = Object.create(RenaultCard.prototype)._styles();
  const plate = cssRule(css, ".plate");
  assert.doesNotMatch(plate, /flex-shrink: 0/);
  assert.match(plate, /flex: 0 1 auto/);
  assert.match(plate, /min-width: 0/);
  assert.match(plate, /max-width: 4\d%/);
  const titles = cssRule(css, ".titles");
  // Basis 0: the name block does not claim its full text width before the plate gets its share.
  assert.match(titles, /flex: 1 1 0/);
  assert.match(titles, /min-width: \dch/);
  assert.match(cssRule(css, ".model"), /text-overflow: ellipsis/);
});

test("location row: the place keeps its share next to 'updated X ago'", () => {
  const css = Object.create(RenaultCard.prototype)._styles();
  assert.match(cssRule(css, ".row-text"), /flex: 1 1 auto/);
  assert.match(cssRule(css, ".row-text"), /min-width: 0/);
  const when = cssRule(css, ".when");
  assert.match(when, /flex: 0 1 auto/);
  assert.match(when, /min-width: 0/);
});

test("lease figure labels wrap instead of being cut", () => {
  const css = Object.create(RenaultCard.prototype)._styles();
  assert.match(cssRule(css, ".fig .lbl"), /white-space: normal/);
});

test("lease end line edge cases: 30 days is one month, 29 days in days, ended, unknown locale", () => {
  const card = Object.create(RenaultCard.prototype);
  card._config = { language: "en" };
  card._hass = { language: "en" };
  assert.equal(card._leaseLeft({ ended: false, monthsLeft: 1, daysLeft: 30 }), "1 month");
  assert.equal(card._leaseLeft({ ended: false, monthsLeft: 1, daysLeft: 29 }), "29 d");
  assert.equal(card._leaseLeft({ ended: false, monthsLeft: 0, daysLeft: 0 }), "0 d");
  assert.equal(card._leaseLeft({ ended: true, monthsLeft: 0, daysLeft: 0 }), "Ended");
  // Polish "few" / "many" and an Intl that rejects the locale fall back to _other.
  assert.equal(ctx.rnPlural("pl", "pl", "lease_months_left", 3), "3 mies.");
  assert.equal(ctx.rnPlural("en", "not a locale!", "lease_months_left", 1), "1 months");
  assert.equal(ctx.rnPlural("xx", "en", "lease_months_left", 1), "1 month");
});

test("narrow card: 'updated X ago' goes under the place and tiles get two columns", () => {
  const css = Object.create(RenaultCard.prototype)._styles();
  assert.match(cssRule(css, "ha-card"), /container-type: inline-size/);
  const narrow = css.slice(css.indexOf("@container (max-width: 360px)"));
  assert.match(narrow, /\.row \{ display: grid;/);
  assert.match(narrow, /\.row \.when \{ grid-column: 2; grid-row: 2;/);
  assert.match(narrow, /\.tiles \{ grid-template-columns: repeat\(auto-fit, minmax\(max\(100px, calc\(50% - 3px\)\), 1fr\)\); \}/);
});

test("armed button: inked text, accent icon", () => {
  const css = Object.create(RenaultCard.prototype)._styles();
  assert.match(cssRule(css, ".btn.armed"), /color: color-mix\(in srgb, var\(--rn-accent\) 40%, var\(--primary-text-color/);
  assert.match(cssRule(css, ".btn.armed ha-icon"), /color: var\(--rn-accent\)/);
  const map = RenaultMapCard._styles();
  assert.match(cssRule(map, ".leaflet-container .pbtn"), /; color: color-mix\(in srgb, var\(--primary-color, #03a9f4\) 40%, var\(--primary-text-color/);
});

test("map header: the title is an ellipsed, escaped span; no title, no span", () => {
  const css = RenaultMapCard._styles();
  const rule = css.split("}").find((r) => r.trim().startsWith(".header .title {")) || "";
  assert.match(rule, /min-width: 4ch/);
  assert.match(rule, /text-overflow: ellipsis/);
  const { card } = mapCardWithVehicle();
  const header = card._root.querySelector(".header");
  card._config = { title: "<b>Cars</b>", show_icon: true, illustration: false };
  try {
    card._update();
  } catch (_e) {
    // Only the header matters here; the map part needs Leaflet.
  }
  assert.match(header.innerHTML, /<span class="brand"[^>]*><\/span><span class="title">&lt;b&gt;Cars&lt;\/b&gt;<\/span>/);
  card._config = { title: "", show_icon: false, illustration: false };
  try {
    card._update();
  } catch (_e) {}
  assert.equal(header.innerHTML, "");
  assert.equal(header.hidden, true);
});

test("map header: illustrated by default, as the vehicle card's (scene, road, status icon, pill)", () => {
  const { card } = mapCardWithVehicle();
  const header = card._root.querySelector(".header");
  card._config = { ...ctx.RN_MAP_DEFAULTS, title: "<b>Cars</b>" };
  card._hass.formatEntityState = (s) => (s.state === "home" ? "Home" : s.state);
  try {
    card._update();
  } catch (_e) {}
  assert.equal(header.hidden, false);
  assert.match(header.innerHTML, /^<div class="banner"><div class="g-road"><\/div><svg class="vc-scene"/);
  assert.doesNotMatch(header.innerHTML, /undefined-glow/);
  assert.match(header.innerHTML, /<div class="vc-icon st-ok"><ha-icon icon="mdi:map-marker"><\/ha-icon><span class="bbadge">/);
  assert.match(header.innerHTML, /<div class="name">&lt;b&gt;Cars&lt;\/b&gt;<\/div><span class="bchip st-ok"[^>]*data-more="device_tracker.captur"/);
  assert.match(header.innerHTML, /<div class="model" title="Captur II">Captur II<\/div>/);
  // Night: forced, or the sun below the horizon.
  card._config = { ...card._config, illustration_theme: "night" };
  try {
    card._update();
  } catch (_e) {}
  assert.match(header.innerHTML, /^<div class="banner night">/);
  // Its styles: the vehicle card's scene, edge to edge above the map.
  const css = RenaultMapCard._styles();
  assert.ok(css.includes(ctx.RN_SCENE_STYLE) && css.includes(ctx.RN_PILL_STYLE));
  assert.match(cssRule(css, ".banner"), /margin: 0/);
  assert.match(cssRule(css, "ha-card"), /container-type: inline-size/);
});

test("map header status: zone of one vehicle, how many at home for several, charging post", () => {
  const card = Object.create(RenaultMapCard.prototype);
  card._config = { language: "en" };
  card._hass = { language: "en", states: { "binary_sensor.c": { state: "on" } } };
  const v = (state, extra) => ({ name: state, model: "M", ent: {}, tracker: { state }, ...extra });
  assert.equal(card._mapStatus([v("home")]).level, "ok");
  assert.equal(card._mapStatus([v("Work")]).level, "active");
  assert.equal(card._mapStatus([v("not_home")]).level, "idle");
  assert.equal(card._mapStatus([v("home", { ent: { charging: "binary_sensor.c" } })]).charger, "charging");
  const two = card._mapStatus([v("home"), v("not_home")]);
  assert.equal(two.pill, "Home · 1/2");
  assert.equal(two.level, "idle");
  assert.equal(two.text, "home, not_home");
  assert.equal(card._mapStatus([v("home"), v("home")]).level, "ok");
});

test("phone width (6 columns, about 156 px): the plate goes under the name, which keeps 4 letters", () => {
  const css = Object.create(RenaultCard.prototype)._styles();
  const q = css.indexOf("@container (max-width: 210px)");
  assert.ok(q > 0, "no narrow header query");
  const narrow = css.slice(q, css.indexOf(" }", css.indexOf("}", q) + 1) + 2);
  assert.match(narrow, /\.header \{ flex-wrap: wrap;/);
  assert.match(narrow, /\.plate \{[^}]*order: 3;[^}]*max-width: 100%;/);
});

test("lease status: wraps between words beside the title, under it when narrow, never letter by letter", () => {
  const css = Object.create(RenaultCard.prototype)._styles();
  const status = cssRule(css, ".lease-status");
  assert.doesNotMatch(status, /overflow-wrap: anywhere/);
  assert.match(status, /overflow-wrap: break-word/);
  assert.match(cssRule(css, ".lease-head"), /display: grid; grid-template-columns: auto auto minmax\(min-content, 1fr\) auto;/);
  assert.match(cssRule(css, ".lease-head .plan-title"), /white-space: nowrap/);
  const narrow = css.slice(css.indexOf("@container (max-width: 300px)"));
  assert.ok(narrow.length < css.length, "no narrow lease query");
  // Narrow: the status gets the whole width of the head and its column no longer has a min-content floor.
  assert.match(narrow, /\.lease-head \{ grid-template-columns: auto minmax\(0, 1fr\) auto; \}/);
  assert.match(narrow, /\.lease-status \{ grid-column: 1 \/ -1; grid-row: 2; justify-content: flex-start; text-align: left; \}/);
  assert.doesNotMatch(cssRule(css, ".when"), /overflow-wrap: anywhere/);
});

test("data plan percentage stays on one line", () => {
  const css = Object.create(RenaultCard.prototype)._styles();
  assert.match(cssRule(css, ".pct"), /white-space: nowrap/);
  assert.match(cssRule(css, ".pct"), /flex: none/);
});

test("tiles are at least 100 px so 'Akumulator' or 'Kilometraža' is not cut at 361-420 px", () => {
  const css = Object.create(RenaultCard.prototype)._styles();
  assert.match(cssRule(css, ".tiles"), /grid-template-columns: repeat\(auto-fit, minmax\(100px, 1fr\)\)/);
});

test("in an auto-width container the card keeps a width that is no minimum, without contain-intrinsic-*", () => {
  // container-type: inline-size makes the card's intrinsic width 0. contain-intrinsic-inline-size gave it
  // 300 px but also made that its min-content width: wrapped in a div or hui-card in a 1fr grid track the
  // card overflowed. The empty ::before grid gives 300 px max-content and 0 min-content (see
  // intrinsic-width.render.test.mjs for the rendered widths).
  for (const css of [Object.create(RenaultCard.prototype)._styles(), RenaultMapCard._styles()]) {
    assert.doesNotMatch(css, /contain-intrinsic/);
    assert.match(cssRule(String(css).replace(/^<style>/, ""), ":host::before"), /display: grid; grid-template-columns: minmax\(0, 300px\); height: 0;/);
    const host = cssRule(String(css).replace(/^<style>/, ""), ":host");
    assert.match(host, /min-width: 0;/);
    assert.doesNotMatch(host, /min-width: [1-9]/);
  }
  assert.match(cssRule(Object.create(RenaultCard.prototype)._styles(), "ha-card"), /container-type: inline-size;/);
  assert.match(cssRule(RenaultMapCard._styles(), "ha-card"), /contain: inline-size;/);
});

test("phone width: 'updated X ago' takes the whole row and the tile labels get 4 px more under about 236 px", () => {
  // At 156-178 px the column beside the icon and the chevron is 54-76 px: "zaktualizowano" was cut in two.
  // At 234 px "Kilometraža" missed 2 px in a two-column tile.
  const css = Object.create(RenaultCard.prototype)._styles();
  const q = css.indexOf("@container (max-width: 210px)");
  const narrow = css.slice(q, css.indexOf("} }", q) + 3);
  assert.match(narrow, /\.row > ha-icon, \.row \.chev \{ grid-row: 1; \}/);
  assert.match(narrow, /\.row \.when \{ grid-column: 1 \/ -1; \}/);
  assert.match(narrow, /\.tile \{ padding-left: 8px; padding-right: 8px; \}/);
});

// ── Service call errors ──────────────────────────────────────────────────────

// A rendered card with a horn button and a charge mode select, whose callService is `call`.
function cardWithActions(call) {
  const { entities, devices } = renaultRegistry();
  const reg = (entity_id, translation_key) => ({ entity_id, device_id: "d1", platform: "renault", translation_key });
  entities["button.car_horn"] = reg("button.car_horn", "start_horn");
  entities["select.car_charge_mode"] = reg("select.car_charge_mode", "charge_mode");
  const states = {
    ...renaultStates(Object.keys(renaultRegistry().entities)),
    "button.car_horn": { state: "unknown", attributes: { friendly_name: "Car Horn" } },
    "select.car_charge_mode": { state: "always", attributes: { options: ["always", "scheduled"] } },
  };
  const card = Object.create(RenaultCard.prototype);
  card._config = { device_id: "d1", show_actions: true };
  card._hass = { entities, devices, states, language: "en", callService: call };
  const root = {
    html: "",
    activeElement: null,
    querySelectorAll: () => [],
    get innerHTML() {
      return root.html;
    },
    set innerHTML(h) {
      root.html = h;
    },
  };
  card.shadowRoot = root;
  card._update();
  const press = () => card._onClick({ composedPath: () => [{ tagName: "BUTTON", dataset: { press: "button.car_horn" } }] });
  const select = () => card._onChange({ target: { dataset: { select: "select.car_charge_mode" }, value: "scheduled", blur() {} } });
  const button = () => root.html.match(/<button[^>]*data-press="button\.car_horn"[^>]*>.*?<\/button>/)[0];
  const selectTag = () => root.html.match(/<select[^>]*>/)[0];
  return { card, press, select, button, selectTag };
}

test("a failed button press shows the error on the button, without an unhandled rejection", async () => {
  const unhandled = [];
  const onUnhandled = (e) => unhandled.push(e);
  process.on("unhandledRejection", onUnhandled);
  try {
    const calls = [];
    const c = cardWithActions((...a) => {
      calls.push(a);
      return Promise.reject({ code: "home_assistant_error", message: "Vehicle unreachable" });
    });
    assert.match(c.button(), /Car Horn|Horn/);
    c.press();
    assert.equal(calls.length, 0, "the first tap only arms the button");
    assert.match(c.button(), /class="btn armed"/);
    c.press();
    await flush();
    assert.equal(calls.length, 1);
    assert.equal(JSON.stringify(calls[0]), JSON.stringify(["button", "press", { entity_id: "button.car_horn" }]));
    const b = c.button();
    assert.match(b, /class="btn err"/);
    assert.match(b, /title="Failed: Vehicle unreachable"/);
    assert.match(b, /aria-label="Failed: Vehicle unreachable"/);
    assert.match(b, /mdi:alert-circle-outline/);
    // A synchronous throw is caught too.
    const s = cardWithActions(() => {
      throw new Error("Not connected");
    });
    s.press();
    s.press();
    await flush();
    assert.match(s.button(), /title="Failed: Not connected"/);
    await flush();
    assert.deepEqual(unhandled, []);
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
});

test("a successful button press briefly shows a check, then the label comes back", async () => {
  const c = cardWithActions(async () => {});
  c.press();
  c.press();
  await flush();
  assert.match(c.button(), /class="btn ok"/);
  assert.match(c.button(), /mdi:check/);
  assert.match(c.button(), /aria-label="Done"/);
  c.card._result = null;
  c.card._update();
  assert.doesNotMatch(c.button(), /class="btn (ok|err)"|title=/);
});

test("charge mode select: failure and success are shown on the select", async () => {
  const unhandled = [];
  const onUnhandled = (e) => unhandled.push(e);
  process.on("unhandledRejection", onUnhandled);
  try {
    const bad = cardWithActions(() => Promise.reject(new Error("Renault API error")));
    bad.select();
    await flush();
    assert.match(bad.selectTag(), /class="err"/);
    assert.match(bad.selectTag(), /title="Failed: Renault API error"/);
    assert.match(bad.selectTag(), /aria-invalid="true"/);
    // The select shows the entity's real (unchanged) option again.
    assert.match(bad.card.shadowRoot.html, /<option value="always" selected>/);
    const good = cardWithActions(async () => {});
    good.select();
    await flush();
    assert.match(good.selectTag(), /class="ok"/);
    await flush();
    assert.deepEqual(unhandled, []);
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
});

test("button feedback colours reach 4.5:1 in the light and dark themes", () => {
  const css = Object.create(RenaultCard.prototype)._styles();
  for (const theme of ["light", "dark"]) {
    for (const [sel, state] of [[".btn.ok", "success"], [".btn.err", "error"]]) {
      const bg = mix(hex(STATE[state]), hex(THEMES[theme].card), 0.15);
      const r = ratio(resolve(ruleColor(css, sel), theme), bg);
      assert.ok(r >= 4.5, `${sel} ${theme}: ${r.toFixed(2)}`);
    }
  }
});

// ── renault-mini-card ──
const RenaultMiniCard = defined["renault-mini-card"];

function miniCard(config = {}) {
  const { entities, devices } = renaultRegistry();
  const reg = (entity_id, translation_key) => ({ entity_id, device_id: "d1", platform: "renault", translation_key });
  const extra = {
    "sensor.car_battery_autonomy": [reg("sensor.car_battery_autonomy", "battery_autonomy"), { state: "38", attributes: { unit_of_measurement: "km" } }],
    "sensor.car_fuel_autonomy": [reg("sensor.car_fuel_autonomy", "fuel_autonomy"), { state: "512", attributes: { unit_of_measurement: "km" } }],
    "binary_sensor.car_plugged_in": [reg("binary_sensor.car_plugged_in", "plugged_in"), { state: "on", attributes: { device_class: "plug" } }],
    "binary_sensor.car_charging": [reg("binary_sensor.car_charging", "charging"), { state: "on", attributes: { device_class: "battery_charging" } }],
    "sensor.car_charging_remaining_time": [reg("sensor.car_charging_remaining_time", "charging_remaining_time"), { state: "45", attributes: { device_class: "duration" } }],
    "sensor.car_picture": [{ entity_id: "sensor.car_picture", device_id: "d1", platform: "renault_picture" }, { state: "available", attributes: { entity_picture: "/pic.webp" } }],
  };
  const states = renaultStates(Object.keys(entities));
  for (const [id, [r, s]] of Object.entries(extra)) {
    entities[id] = r;
    states[id] = s;
  }
  devices.d1.name = "AB123CD";
  const card = new RenaultMiniCard();
  const attrs = {};
  card.setAttribute = (n, v) => (attrs[n] = v);
  const root = { html: "", activeElement: null, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null };
  Object.defineProperty(root, "innerHTML", { get: () => root.html, set: (h) => (root.html = h) });
  card.attachShadow = () => (card.shadowRoot = root);
  card.setConfig({ device_id: "d1", ...config });
  card.hass = { entities, devices, states, language: "en" };
  return { card, root, attrs, states };
}

const outsideClick = (path) => ({ composedPath: () => path });

test("mini card: picture, battery level, battery range and charging state, with a detail button and no plate", () => {
  const { card, root, attrs } = miniCard();
  assert.equal(attrs.mini, "");
  const html = root.html;
  assert.match(html, /<ha-card class="mini">/);
  assert.match(html, /<span class="brand"/, "the header keeps its 40 px icon");
  assert.match(html, /<button class="zoom" title="Show the full card"/);
  assert.match(html, /<div class="mimg"><img src="\/pic.webp"/);
  assert.match(html, /data-more="sensor.car_battery_level"/);
  assert.match(html, /data-more="sensor.car_battery_autonomy"/);
  assert.doesNotMatch(html, /sensor.car_fuel_autonomy/, "the battery range comes first");
  assert.match(html, /Charging · 45 min left/);
  assert.doesNotMatch(html, /class="plate"/);
  assert.doesNotMatch(html, /sensor.car_mileage/, "the full card's other tiles stay hidden");
  assert.deepEqual(JSON.parse(JSON.stringify(card.getGridOptions())), { columns: 6, min_columns: 6, rows: "auto" });
  assert.equal(card.getCardSize(), 3);
});

test("mini card: the plug state when not charging, the fuel range without a battery range, the car icon without logo", () => {
  const { card, root, states } = miniCard({ show_logo: false, illustration: false });
  states["binary_sensor.car_charging"] = { state: "off", attributes: {} };
  delete states["sensor.car_battery_autonomy"];
  card.hass = { ...card._hass, states: { ...states } };
  assert.match(root.html, /mdi:power-plug"><\/ha-icon>Plugged in/);
  assert.match(root.html, /data-more="sensor.car_fuel_autonomy"/);
  assert.match(root.html, /<div class="badge"><ha-icon icon="mdi:car">/);
});

test("mini card: the detail button shows the full card, a click outside (not in a dialog) folds it back", () => {
  const { card, root } = miniCard();
  card.connectedCallback();
  // A tap elsewhere: the press and the release outside (caught on the pointer, as on iOS a tap sends no click).
  const last = (type) => listeners.filter((l) => l.on && l.type === type).at(-1).fn;
  const [down, up] = [last("pointerdown"), last("pointerup")];
  const outside = (ev) => {
    down(ev);
    up(ev);
  };
  card._onClick({ composedPath: () => [{ classList: { contains: (c) => c === "zoom" } }], stopPropagation() {}, detail: 1 });
  assert.match(root.html, /<ha-card>/);
  assert.match(root.html, /class="plate"/);
  assert.match(root.html, /data-more="sensor.car_mileage"/);
  assert.match(root.html, /<button class="zoom" title="Back to the compact view"/);
  assert.equal(card.getCardSize(), 6);
  assert.deepEqual(JSON.parse(JSON.stringify(card.getGridOptions())), { columns: 12, min_columns: 6 });
  outside(outsideClick([card]));
  outside(outsideClick([{ localName: "ha-more-info-dialog" }]));
  assert.match(root.html, /<ha-card>/, "a click in the card or in a dialog keeps it open");
  outside(outsideClick([{ localName: "div" }]));
  assert.match(root.html, /<ha-card class="mini">/);
  card.disconnectedCallback();
  assert.ok(!listeners.some((l) => l.on && (l.fn === down || l.fn === up)));
  // Left while unfolded: back in the compact view on the page again.
  card.connectedCallback();
  card._onClick({ composedPath: () => [{ classList: { contains: (c) => c === "zoom" } }], stopPropagation() {}, detail: 1 });
  assert.match(root.html, /<ha-card>/);
  card.disconnectedCallback();
  card.connectedCallback();
  card._update();
  assert.match(root.html, /<ha-card class="mini">/);
  card.disconnectedCallback();
});

test("mini card styles: 240 px in an auto-width container, an unfilled detail button", () => {
  const css = Object.create(RenaultMiniCard.prototype)._styles();
  assert.match(css, /:host\(\[mini\]\)::before \{ grid-template-columns: minmax\(0, 240px\); \}/);
  assert.match(cssRule(css, ".zoom"), /all: unset;/);
  assert.equal(css.match(/<\/style>/g).length, 1);
});

// ── Range, charging time, tyres, card picker ──
function fullCard(config = {}, extra = {}) {
  const { entities, devices } = renaultRegistry();
  const states = renaultStates(Object.keys(entities));
  for (const [id, [key, s]] of Object.entries(extra)) {
    entities[id] = { entity_id: id, device_id: "d1", platform: "renault", translation_key: key };
    states[id] = s;
  }
  const card = new RenaultCard();
  const root = { html: "", activeElement: null, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null };
  Object.defineProperty(root, "innerHTML", { get: () => root.html, set: (h) => (root.html = h) });
  card.attachShadow = () => (card.shadowRoot = root);
  card.setConfig({ device_id: "d1", show_image: false, ...config });
  card.hass = { entities, devices, states, language: "en" };
  return { card, root };
}
const km = (v) => ({ state: String(v), attributes: { unit_of_measurement: "km" } });
const tileOf = (html, id) => html.match(new RegExp(`<div class="tile[^"]*" data-more="${id.replace(".", "\\.")}"`))?.[0] || "";

test("lease section: a tap elsewhere (not in the card, not in a dialog) folds it back to its default", () => {
  const { card } = fullCard();
  card.connectedCallback();
  const last = (type) => listeners.filter((l) => l.on && l.type === type).at(-1).fn;
  const [down, up] = [last("pointerdown"), last("pointerup")];
  const tap = (path) => {
    down(outsideClick(path));
    up(outsideClick(path));
  };
  card._leaseOpen = true;
  tap([card]);
  tap([{ localName: "ha-more-info-dialog" }]);
  assert.equal(card._leaseOpen, true, "a tap in the card or in a dialog keeps it");
  tap([{ localName: "div" }]);
  assert.equal(card._leaseOpen, null);
  card.disconnectedCallback();
  assert.ok(!listeners.some((l) => l.on && (l.fn === down || l.fn === up)));
});

test("plug-in hybrid: an empty battery alone is not a low range; fuel plus battery under low_range is", () => {
  let { root } = fullCard({}, { "sensor.car_battery_autonomy": ["battery_autonomy", km(38)], "sensor.car_fuel_autonomy": ["fuel_autonomy", km(512)] });
  assert.doesNotMatch(root.html, /Low range/);
  assert.doesNotMatch(tileOf(root.html, "sensor.car_battery_autonomy"), /warn/);
  ({ root } = fullCard({}, { "sensor.car_battery_autonomy": ["battery_autonomy", km(20)], "sensor.car_fuel_autonomy": ["fuel_autonomy", km(60)] }));
  assert.match(root.html, /Low range/);
  assert.match(tileOf(root.html, "sensor.car_fuel_autonomy"), /tile warn/);
  assert.doesNotMatch(tileOf(root.html, "sensor.car_battery_autonomy"), /warn/);
});

test("electric car: the battery range under low_range warns", () => {
  const { root } = fullCard({}, { "sensor.car_battery_autonomy": ["battery_autonomy", km(38)] });
  assert.match(root.html, /Low range/);
  assert.match(tileOf(root.html, "sensor.car_battery_autonomy"), /tile warn/);
});

test("low_range (km) is converted when the range sensor reads miles", () => {
  const mi = (v) => ({ state: String(v), attributes: { unit_of_measurement: "mi" } });
  // 70 mi is about 113 km: over the default 100 km.
  let { root } = fullCard({}, { "sensor.car_battery_autonomy": ["battery_autonomy", mi(70)] });
  assert.doesNotMatch(root.html, /Low range/);
  // 55 mi is about 89 km: under it.
  ({ root } = fullCard({}, { "sensor.car_battery_autonomy": ["battery_autonomy", mi(55)] }));
  assert.match(root.html, /Low range/);
  assert.match(tileOf(root.html, "sensor.car_battery_autonomy"), /tile warn/);
});

test("mini card: a plug-in hybrid under low_range warns on the battery range tile it shows", () => {
  const { card, root, states } = miniCard();
  assert.doesNotMatch(tileOf(root.html, "sensor.car_battery_autonomy"), /warn/);
  states["sensor.car_battery_autonomy"] = { state: "20", attributes: { unit_of_measurement: "km" } };
  states["sensor.car_fuel_autonomy"] = { state: "60", attributes: { unit_of_measurement: "km" } };
  card.hass = { ...card._hass, states: { ...states } };
  assert.match(tileOf(root.html, "sensor.car_battery_autonomy"), /tile warn/);
  // The full card keeps the warning on the fuel range.
  card._setZoom(true);
  assert.match(tileOf(root.html, "sensor.car_fuel_autonomy"), /tile warn/);
  assert.doesNotMatch(tileOf(root.html, "sensor.car_battery_autonomy"), /warn/);
});

test("photo: the renault_picture image entity wins over its sensor, and its rotating token does not re-render", () => {
  const sensor = { entity_id: "sensor.car_picture", device_id: "d1", platform: "renault_picture" };
  const image = { entity_id: "image.car_picture", device_id: "d1", platform: "renault_picture" };
  const both = { "image.car_picture": image, "sensor.car_picture": sensor };
  const served = { state: "2026-11-08T10:00:00", attributes: { entity_picture: "/api/image_proxy/image.car_picture?token=t1" } };
  assert.equal(ctx.rnPhotoEntity({ entities: both, states: { "image.car_picture": served } }, "d1"), "image.car_picture");
  // No picture served (unavailable, disabled): the sensor's URL.
  assert.equal(ctx.rnPhotoEntity({ entities: both, states: { "image.car_picture": { state: "unavailable", attributes: {} } } }, "d1"), "sensor.car_picture");
  assert.equal(ctx.rnPhotoEntity({ entities: both, states: {} }, "d1"), "sensor.car_picture");
  // The time of the picture is in its URL: a new picture is redrawn.
  assert.equal(ctx.rnPhotoUrl({ states: { "image.car_picture": served } }, "image.car_picture"), "/api/image_proxy/image.car_picture?token=t1&state=2026-11-08T10%3A00%3A00");
  assert.equal(ctx.rnPhotoEntity({ entities: { "image.car_picture": image } }, "d1"), "image.car_picture");
  assert.equal(ctx.rnPhotoKey("/api/image_proxy/image.car_picture?token=abc"), "/api/image_proxy/image.car_picture");
  assert.equal(ctx.rnPhotoKey("/x?a=1&token=abc&b=2"), "/x?a=1&b=2");
  assert.equal(ctx.rnPhotoKey("/x?a=1&token=abc"), "/x?a=1");
  assert.equal(ctx.rnPhotoKey(null), null);

  // Image entity only: a new token keeps the main card and the map signature.
  const { entities, devices } = renaultRegistry();
  entities["image.car_picture"] = image;
  const pic = (token) => ({ state: "2026-11-08T10:00:00", attributes: { entity_picture: `/api/image_proxy/image.car_picture?token=${token}` } });
  const states = { ...renaultStates(Object.keys(renaultRegistry().entities)), "image.car_picture": pic("t1") };
  const card = new RenaultCard();
  let renders = 0;
  const root = { html: "", activeElement: null, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null };
  Object.defineProperty(root, "innerHTML", { get: () => root.html, set: (h) => { renders++; root.html = h; } });
  card.attachShadow = () => (card.shadowRoot = root);
  card.setConfig({ device_id: "d1" });
  card.hass = { entities, devices, states, language: "en" };
  assert.match(root.html, /token=t1/);
  const before = renders;
  card.hass = { entities, devices, states: { ...states, "image.car_picture": pic("t2") }, language: "en" };
  assert.equal(renders, before);

  const map = Object.create(RenaultMapCard.prototype);
  map._config = { language: "en" };
  map._hass = { entities, devices, states };
  const sig = map._signature();
  map._hass = { entities, devices, states: { ...states, "image.car_picture": pic("t2") } };
  assert.equal(map._signature(), sig);
});

test("photo: a picture that failed to load is asked again, with the current token", () => {
  const on = {};
  const root = { addEventListener: (type, fn, capture) => { assert.equal(capture, true); on[type] = fn; } };
  const card = { _hass: { states: { "image.car": { state: "T", attributes: { entity_picture: "/api/image_proxy/image.car?token=new" } } } } };
  const picture = (localName, attr, url) => ({
    localName, isConnected: true, attrs: { [attr]: url }, sets: 0,
    getAttribute(n) { return this.attrs[n] ?? null; },
    removeAttribute(n) { delete this.attrs[n]; },
    setAttribute(n, v) { this.attrs[n] = v; this.sets++; },
  });
  const delays = [];
  let run = null;
  const { setTimeout: before } = ctx;
  ctx.setTimeout = (fn, ms) => { run = fn; delays.push(ms); return 1; };
  try {
    ctx.rnWatchPictures(card, root);
    const img = picture("img", "src", "/api/image_proxy/image.car?token=old&state=T");
    on.error({ target: img });
    run();
    assert.equal(img.attrs.src, "/api/image_proxy/image.car?token=new&state=T");
    on.error({ target: img });
    assert.deepEqual(delays, [2000, 5000]);
    on.load({ target: img });
    assert.equal(img._rnFails, 0);
    // Any other URL is asked again as it is; off the page, once the card is back.
    const scene = picture("image", "href", "https://example.com/car.png");
    on.error({ target: scene });
    scene.isConnected = false;
    run();
    assert.equal(scene.sets, 0);
    ctx.rnRetryPictures(card, { querySelectorAll: () => [img, scene] });
    assert.equal(scene.sets, 1);
    assert.equal(scene.attrs.href, "https://example.com/car.png");
    assert.equal(img.sets, 1);
  } finally {
    ctx.setTimeout = before;
  }
});

test("charging remaining time follows the sensor's unit (s, min, h, d, none)", () => {
  for (const [state, unit, text] of [["2700", "s", "45 min"], ["45", "min", "45 min"], ["1.5", "h", "1 h 30"], ["0.125", "d", "3 h 00"], ["20", undefined, "20 min"]]) {
    const { root } = fullCard({}, {
      "binary_sensor.car_charging": ["charging", { state: "on", attributes: { device_class: "battery_charging" } }],
      "sensor.car_charging_remaining_time": ["charging_remaining_time", { state, attributes: { device_class: "duration", unit_of_measurement: unit } }],
    });
    assert.match(root.html, new RegExp(`Charging · ${text} left`), `${state} ${unit}`);
  }
});

test("charging: the end stays put between two readings, and is read from a time too (juju35/ha-vehicle-panel#55)", () => {
  const at = (ms) => new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" }).format(ms);
  const chip = (state, attributes, readAgo) => {
    const { root } = fullCard({}, {
      "binary_sensor.car_charging": ["charging", { state: "on", attributes: { device_class: "battery_charging" } }],
      "sensor.car_time_to_full_charge": ["charge_state_minutes_to_full_charge", { state, attributes, last_updated: readAgo == null ? undefined : new Date(Date.now() - readAgo * 60000).toISOString() }],
    });
    return root.html.match(/mdi:battery-charging"><\/ha-icon>([^<]*)</)[1];
  };
  const min = { device_class: "duration", unit_of_measurement: "min" };
  const end = Date.now() + 28 * 60000;
  assert.ok([end, end + 60000].some((x) => chip("38", min, 10) === `Charging · 28 min left · done at ${at(x)}`));
  assert.match(chip("38", min, 60), /^Charging · 38 min left/, "past its own end: counted from now");
  assert.match(chip(new Date(Date.now() + 76 * 60000).toISOString(), { device_class: "timestamp" }), /^Charging · 1 h 16 left · done at /, "Tesla gives the time itself");
  for (const state of ["0", "unknown"]) assert.equal(chip(state, min), "Charging", state);
});

test("a duration that is not the charge's is no charging time", () => {
  const { root } = fullCard({}, {
    "binary_sensor.car_charging": ["charging", { state: "on", attributes: { device_class: "battery_charging" } }],
    "sensor.car_last_trip_duration": ["last_trip_duration", { state: "25", attributes: { device_class: "duration", unit_of_measurement: "min" } }],
  });
  assert.doesNotMatch(root.html, /25 min left/);
});

test("tyres: labelled by position in FL, FR, RL, RR order; low_tyre_pressure (bar) warns on the tile and a chip", () => {
  const p = (v) => ({ state: v, attributes: { device_class: "pressure", unit_of_measurement: "kPa" } });
  const tyres = {
    "sensor.car_rear_right_pressure": ["rear_right_pressure", p("240")],
    "sensor.car_front_left_pressure": ["front_left_pressure", p("250")],
    "sensor.car_rear_left_pressure": ["rear_left_pressure", p("170")],
    "sensor.car_front_right_pressure": ["front_right_pressure", p("250")],
  };
  let { root } = fullCard({}, tyres);
  const tile = root.html.match(/<div class="tile[^"]*" data-more="[^"]*pressure"[\s\S]*?<\/span><\/span><\/div>/)[0];
  assert.deepEqual([...tile.matchAll(/class="tpos">(\w+)</g)].map((m) => m[1]), ["FL", "FR", "RL", "RR"]);
  assert.match(tile, /Tyres \(kPa\)/);
  assert.doesNotMatch(tile, /warn|low/, "no threshold, no warning");
  assert.doesNotMatch(root.html, /Low tyre pressure/);
  ({ root } = fullCard({ low_tyre_pressure: 2 }, tyres));
  assert.match(root.html, /<div class="tile warn" data-more="sensor.car_rear_left_pressure"/);
  assert.match(root.html, /<span class="tyre low"><span class="tpos">RL<\/span> 170<\/span>/);
  assert.equal((root.html.match(/tyre low/g) || []).length, 1);
  // The header pill says "Low tyre pressure" and opens the tyre: the chip saying the same is hidden (.pill-echo), and
  // comes back only on a card so narrow that the pill keeps just its dot.
  assert.match(root.html, /<span class="bchip st-warn" title="Low tyre pressure" aria-label="Low tyre pressure" data-more="sensor.car_rear_left_pressure" data-tile="status" role="button" tabindex="0">/);
  assert.match(root.html, /<span class="chip pill-echo warn" data-more="sensor.car_rear_left_pressure" role="button" tabindex="0"><ha-icon icon="mdi:car-tire-alert"><\/ha-icon>Low tyre pressure/);
  assert.match(root.html, /\.chips\.pill-echo, \.chip\.pill-echo \{ display: none; \}/);
  assert.match(root.html, /@container \(max-width: 200px\) \{ \.chips\.pill-echo \{ display: flex; \} \.chip\.pill-echo \{ display: inline-flex; \} \}/);
  // The pill keeps its dot alone at 200 px or less, or when the header has no room for its label (.titles.dotonly).
  assert.match(root.html, /@container \(max-width: 200px\) \{ \.titles \.trow > \.bchip \{ padding: 4px; \} \.titles \.trow > \.bchip \.bchip-text \{ display: none; \} \}/);
  assert.match(root.html, /ha-card:has\(\.titles\.dotonly\) \.chips\.pill-echo \{ display: flex; \}/);
});

test("card editor offers low_tyre_pressure in bar", () => {
  const editor = new defined["renault-card-editor"]();
  editor._hass = { language: "en" };
  const field = JSON.stringify(editor._schema()).match(/\{"name":"low_tyre_pressure"[^}]*\}\}\}/);
  assert.ok(field);
  assert.match(field[0], /"unit_of_measurement":"bar"/);
});

test("card picker: names and descriptions in the page language", () => {
  const en = ctx.customCards.filter((c) => c.type !== "vehicle-map-card");
  assert.deepEqual([...en.map((c) => c.name)], ["Vehicle Card", "Vehicle Mini Card"]);
  // The former renault-* elements still work for existing dashboards, without a picker entry.
  assert.equal(ctx.customCards.some((c) => c.type.indexOf("renault") === 0), false);
  const fr = loadCard("fr").ctx.customCards;
  assert.equal(fr.find((c) => c.type === "vehicle-card").name, "Carte Véhicule");
  assert.equal(fr.find((c) => c.type === "vehicle-mini-card").name, "Mini-carte Véhicule");
  assert.match(fr.find((c) => c.type === "vehicle-mini-card").description, /^Carte compacte/);
  assert.equal(loadCard("de-AT").ctx.customCards[0].name, "Fahrzeugkarte");
});

test("multi-brand: the vehicle-* elements are the cards, renault-* stay as aliases", () => {
  for (const n of ["vehicle-card", "vehicle-mini-card", "vehicle-map-card", "renault-card", "renault-mini-card", "renault-map-card"]) assert.ok(defined[n], n);
  // Both extend the same card class, so they behave alike.
  assert.equal(Object.getPrototypeOf(defined["vehicle-card"]), Object.getPrototypeOf(defined["renault-card"]));
  assert.equal(Object.getPrototypeOf(defined["vehicle-map-card"]), Object.getPrototypeOf(defined["renault-map-card"]));
});

test("multi-brand: the brand comes from the manufacturer, else from the integration", () => {
  const hass = {
    entities: {
      "device_tracker.t": { entity_id: "device_tracker.t", device_id: "t", platform: "teslemetry" },
      "device_tracker.r": { entity_id: "device_tracker.r", device_id: "r", platform: "renault" },
    },
  };
  assert.equal(ctx.rnBrandKey(hass, "x", { manufacturer: "Škoda" }), "skoda");
  assert.equal(ctx.rnBrandKey(hass, "x", { manufacturer: "Volkswagen AG" }), "volkswagen");
  assert.equal(ctx.rnBrandKey(hass, "x", { manufacturer: "DS" }), "dsautomobiles");
  assert.equal(ctx.rnBrandKey(hass, "x", { manufacturer: "PEUGEOT" }), "peugeot");
  assert.equal(ctx.rnBrandKey(hass, "t", {}), "tesla");
  assert.equal(ctx.rnBrandKey(hass, "x", { manufacturer: "Lada" }), null);
  assert.equal(ctx.rnModelLabel(hass, "r", { manufacturer: "Renault", model: "Espace vi" }), "Renault Espace VI");
  // Only Renault's models are recased: the others keep the maker's own spelling.
  assert.equal(ctx.rnModelLabel(hass, "x", { manufacturer: "Peugeot", model: "e-208" }), "Peugeot e-208");
  assert.equal(ctx.rnModelLabel(hass, "t", { model: "Model 3" }), "Tesla Model 3");
  assert.equal(ctx.rnModelLabel(hass, "x", { manufacturer: "Kia", model: "Kia EV6" }), "Kia EV6");
  assert.equal(ctx.rnModelLabel(hass, "x", {}), "");
});

test("multi-brand: every brand of RN_BRANDS has its logo in images/brands", () => {
  const files = readdirSync(new URL("../images/brands", import.meta.url)).filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4)).sort();
  assert.deepEqual([...ctx.RN_BRANDS].sort(), files);
});

test("multi-brand: header logo — Renault bundled, others once vehicle-card-brands.js is loaded, else the car icon", () => {
  assert.match(ctx.rnBrandHtml("renault", () => {}), /class="brand"/);
  assert.equal(ctx.rnBrandHtml(null, () => {}), null);
  assert.equal(ctx.rnBrandHtml("lada", () => {}), null);
  ctx.__rnBrands = { tesla: { t: "Tesla", d: "M0 0h24" } };
  try {
    assert.equal(ctx.rnBrandHtml("tesla", () => {}), '<svg class="brand-svg" viewBox="0 0 24 24" role="img" aria-label="Tesla"><path d="M0 0h24"/></svg>');
  } finally {
    delete ctx.__rnBrands;
  }
});

test("multi-brand: picture from renault_picture, else an image entity (not kia_uvo's cameras), else the tracker's picture", () => {
  const e = (entity_id, platform, translation_key) => ({ entity_id, device_id: "d1", platform, translation_key });
  const states = { "device_tracker.car": { state: "home", attributes: { entity_picture: "/car.png" } } };
  assert.equal(ctx.rnPhotoEntity({ states, entities: { "image.render": e("image.render", "vag_connect", "vehicle_render"), "device_tracker.car": e("device_tracker.car", "vag_connect") } }, "d1"), "image.render");
  assert.equal(ctx.rnPhotoEntity({ states, entities: { "image.svm": e("image.svm", "kia_uvo"), "device_tracker.car": e("device_tracker.car", "kia_uvo") } }, "d1"), "device_tracker.car");
  assert.equal(ctx.rnPhotoEntity({ states: {}, entities: { "device_tracker.car": e("device_tracker.car", "tesla_fleet") } }, "d1"), null);
});

test("multi-brand: Volvo's picture comes from volvo.get_image_url, asked once", async () => {
  const calls = [];
  const hass = {
    services: { volvo: { get_image_url: {} } },
    callWS: (msg) => {
      calls.push(msg);
      return Promise.resolve({ response: { images: [{ type: "exterior_front_left", url: "https://volvo/ex.png" }] } });
    },
  };
  let redrawn = 0;
  const dev = { config_entries: ["entry1"] };
  assert.equal(ctx.rnVolvoPicture(hass, dev, () => redrawn++), null);
  assert.equal(ctx.rnVolvoPicture(hass, dev, () => redrawn++), null);
  await flush();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].service_data.entry, "entry1");
  assert.equal(calls[0].return_response, true);
  assert.equal(redrawn, 2);
  assert.equal(ctx.rnVolvoPicture(hass, dev, () => {}), "https://volvo/ex.png");
  assert.equal(ctx.rnVolvoPicture({ ...hass, services: {} }, { config_entries: ["e2"] }, () => {}), null);
});

test("buttons option: extra entities join the actions; a tap presses, runs, locks or toggles them", async () => {
  assert.deepEqual([...ctx.rnPressService("button.x")], ["button", "press"]);
  const icon = (k) => ctx.RN_BUTTON_ICONS.find((p) => p[0].test(k))?.[1];
  assert.equal(icon("charge_stop"), "mdi:power-plug-off");
  assert.equal(icon("doors_unlock"), "mdi:lock-open-variant-outline");
  assert.equal(icon("remote_start"), "mdi:engine");
  assert.equal(icon("btn_preheat_start_now"), "mdi:air-conditioner");
  assert.equal(icon("force_refresh"), "mdi:refresh");
  assert.deepEqual([...ctx.rnPressService("script.x")], ["script", "turn_on"]);
  assert.deepEqual([...ctx.rnPressService("lock.x", { state: "locked" })], ["lock", "unlock"]);
  assert.deepEqual([...ctx.rnPressService("lock.x", { state: "unlocked" })], ["lock", "lock"]);
  assert.deepEqual([...ctx.rnPressService("switch.x", { state: "on" })], ["homeassistant", "toggle"]);
  assert.equal(ctx.rnIsOn("script.x", { state: "off" }), null);
  assert.equal(ctx.rnIsOn("climate.x", { state: "heat_cool" }), true);
  const calls = [];
  const c = cardWithActions((...a) => {
    calls.push(a);
    return Promise.resolve();
  });
  c.card._hass.states["switch.preheat"] = { state: "on", attributes: { friendly_name: "Preheat" } };
  c.card._config = { ...c.card._config, buttons: ["switch.preheat", { entity: "switch.missing" }] };
  c.card._sig = null;
  c.card._res = null;
  c.card._update();
  const html = c.card.shadowRoot.innerHTML;
  assert.match(html, /<button class="btn on" data-press="switch\.preheat" aria-pressed="true" title="Preheat · On"/);
  assert.doesNotMatch(html, /switch\.missing/);
  for (let i = 0; i < 2; i++) c.card._onClick({ composedPath: () => [{ tagName: "BUTTON", dataset: { press: "switch.preheat" } }] });
  await flush();
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [["homeassistant", "toggle", { entity_id: "switch.preheat" }]]);
});

test("connected services (VW group) row and the offline chip (Teslemetry)", () => {
  const { entities, devices } = renaultRegistry();
  const reg = (entity_id, translation_key) => ({ entity_id, device_id: "d1", platform: "vag_connect", translation_key });
  entities["sensor.car_subscription"] = reg("sensor.car_subscription", "subscription_expiry_at");
  entities["binary_sensor.car_subscription_active"] = reg("binary_sensor.car_subscription_active", "subscription_active");
  entities["binary_sensor.car_cellular"] = reg("binary_sensor.car_cellular", "cellular");
  entities["binary_sensor.car_wifi"] = reg("binary_sensor.car_wifi", "wifi");
  const states = {
    ...renaultStates(Object.keys(renaultRegistry().entities)),
    "sensor.car_subscription": { state: new Date(Date.now() + 10 * 86400000).toISOString(), attributes: { device_class: "timestamp" } },
    "binary_sensor.car_subscription_active": { state: "on", attributes: {} },
    "binary_sensor.car_cellular": { state: "off", attributes: {} },
    "binary_sensor.car_wifi": { state: "off", attributes: {} },
  };
  const card = Object.create(RenaultCard.prototype);
  card._config = { device_id: "d1", show_data_plan: true, show_actions: true };
  card._hass = { entities, devices, states, language: "en" };
  const root = { html: "", activeElement: null, querySelectorAll: () => [] };
  Object.defineProperty(root, "innerHTML", { get: () => root.html, set: (h) => { root.html = h; } });
  card.shadowRoot = root;
  card._update();
  assert.match(root.html, /<div class="row warn" data-more="sensor\.car_subscription"[^>]*>.*Connected services.*10 d/);
  assert.match(root.html, /access-point-network-off"><\/ha-icon>Offline/);
  states["binary_sensor.car_wifi"] = { state: "on", attributes: {} };
  states["sensor.car_subscription"] = { state: new Date(Date.now() + 200 * 86400000).toISOString(), attributes: {} };
  card._sig = null;
  card._update();
  assert.doesNotMatch(root.html, /Offline/);
  assert.match(root.html, /<div class="row" data-more="sensor\.car_subscription"/);
});

test("show_title / show_subtitle hide the name and the model; a model equal to the name shows once", () => {
  const header = (config, name, model) => {
    const card = Object.create(RenaultCard.prototype);
    card._config = { show_logo: false, illustration: false, ...config };
    return card._header(name, model, null, "/car.png");
  };
  const both = header({}, "Espace", "Espace E-Tech");
  assert.match(both, /class="name">Espace</);
  assert.match(both, /class="model"[^>]*>Espace E-Tech</);
  const noTitle = header({ show_title: false }, "Espace", "Espace E-Tech");
  assert.doesNotMatch(noTitle, /class="name"/);
  assert.match(noTitle, /class="model"[^>]*>Espace E-Tech</);
  const noSubtitle = header({ show_subtitle: false }, "Espace", "Espace E-Tech");
  assert.match(noSubtitle, /class="name">Espace</);
  assert.doesNotMatch(noSubtitle, /class="model"/);
  const neither = header({ show_title: false, show_subtitle: false }, "Espace", "Espace E-Tech");
  assert.doesNotMatch(neither, /class="(name|model)"/);
  assert.match(neither, /class="titles"><\/div>/);
  const same = header({}, "Model 3", "model 3");
  assert.equal(same.match(/class="(name|model)"/g).length, 1);
  // Without the title, the model is the only text left: it stays
  assert.match(header({ show_title: false }, "Model 3", "Model 3"), /class="model"[^>]*>Model 3</);
});

test("card editor offers show_title and show_subtitle, on by default", () => {
  const editor = Object.create(defined["renault-card-editor"].prototype);
  editor._hass = { language: "en" };
  const names = JSON.stringify(editor._schema());
  assert.match(names, /"show_title"/);
  assert.match(names, /"show_subtitle"/);
  assert.equal(ctx.RN_EDITOR_DEFAULTS.show_title, true);
  assert.equal(ctx.RN_EDITOR_DEFAULTS.show_subtitle, true);
});

test("tiles, show_chips and image_height: a card showing only the lease (#79)", () => {
  const { entities, devices } = renaultRegistry();
  const states = renaultStates(Object.keys(entities));
  const render = (config) => {
    const card = Object.create(RenaultCard.prototype);
    card._config = { device_id: "d1", ...config };
    card._hass = { entities, devices, states, language: "en" };
    const root = { html: "", activeElement: null, querySelectorAll: () => [] };
    Object.defineProperty(root, "innerHTML", { get: () => root.html, set: (h) => { root.html = h; } });
    card.shadowRoot = root;
    card._leaseFetch = () => {};
    card._update();
    return root.html;
  };
  const all = render({});
  assert.match(all, /<div class="tiles">/);
  assert.match(all, /Mileage/);
  // Only the mileage tile
  const mileage = render({ tiles: ["mileage"] });
  assert.match(mileage, /<div class="tiles"><div class="tile" data-more="[^"]*mileage[^"]*"[^>]*>(?:(?!<div class="tile[ "]).)*<\/div><\/div>/);
  // No tiles, no chips: the lease stays
  const leaseOnly = render({ tiles: [], show_chips: false, show_location: false, show_actions: false, show_data_plan: false, show_image: false, lease });
  assert.doesNotMatch(leaseOnly, /<div class="tiles">/);
  assert.doesNotMatch(leaseOnly, /<div class="chips">/);
  assert.match(leaseOnly, /<div class="lease lease-/);
  // Picture height
  assert.match(render({ show_image: true, image: "/car.png", image_height: 220 }), /<img src="\/car\.png" alt="[^"]*" style="max-height:220px">/);
  assert.doesNotMatch(render({ show_image: true, image: "/car.png" }), /style="max-height/);
});

test("card editor: every tile checked by default, no tiles option kept in the YAML then", () => {
  const editor = Object.create(defined["renault-card-editor"].prototype);
  editor._hass = { language: "en" };
  editor._config = { type: "custom:vehicle-card" };
  const names = JSON.stringify(editor._schema());
  assert.match(names, /"tiles"/);
  assert.match(names, /"show_chips"/);
  assert.match(names, /"image_height"/);
  const all = ctx.RN_TILES.map((x) => x[0]);
  const out = (value) => {
    editor.dispatchEvent = (ev) => { editor.last = ev.detail.config; };
    editor._valueChanged({ stopPropagation() {}, detail: { value } });
    return editor.last;
  };
  assert.equal(out({ tiles: all }).tiles, undefined);
  assert.deepEqual([...out({ tiles: ["mileage"] }).tiles], ["mileage"]);
  assert.deepEqual([...out({ tiles: [] }).tiles], []);
  assert.equal(out({ show_chips: true }).show_chips, undefined);
});

function renderCard(config, Card = RenaultCard) {
  const { entities, devices } = renaultRegistry();
  const states = renaultStates(Object.keys(entities));
  const card = Object.create(Card.prototype);
  card._config = { device_id: "d1", ...config };
  card._hass = { entities, devices, states, language: "en" };
  const root = { html: "", activeElement: null, querySelectorAll: () => [] };
  Object.defineProperty(root, "innerHTML", { get: () => root.html, set: (h) => { root.html = h; } });
  card.shadowRoot = root;
  card._leaseFetch = () => {};
  card._update();
  return { card, html: root.html };
}

test("tile_options renames a tile and changes its icon (#81)", () => {
  const { html } = renderCard({ tile_options: { battery_level: { name: "Traction battery", icon: "mdi:car-battery" }, mileage: { name: "Odometer" } } });
  assert.match(html, /data-tile="battery_level"[^>]*><div class="tile-head"><ha-icon icon="mdi:car-battery"><\/ha-icon><span class="lbl">Traction battery</);
  assert.match(html, /<span class="lbl">Odometer</);
  assert.doesNotMatch(html, /<span class="lbl">Mileage</);
});

test("tap_action / hold_action: more-info by default, none, Home Assistant actions, per tile (#81)", () => {
  const el = (more, tile) => ({ dataset: tile ? { more, tile } : { more } });
  const tap = (config, target) => {
    const card = Object.create(RenaultCard.prototype);
    card._config = config;
    card.events = [];
    card._onClick({ composedPath: () => [target] });
    return card.events;
  };
  const battery = el("sensor.car_battery_level", "battery_level");
  let ev = tap({}, battery);
  assert.equal(ev.length, 1);
  assert.equal(ev[0].type, "hass-more-info");
  assert.equal(ev[0].detail.entityId, "sensor.car_battery_level");
  assert.equal(tap({ tap_action: { action: "none" } }, battery).length, 0);
  // A chip or row (no tile) follows the card's tap_action too
  assert.equal(tap({ tap_action: { action: "none" } }, el("device_tracker.car_location")).length, 0);
  ev = tap({ tap_action: { action: "navigate", navigation_path: "/energy" } }, battery);
  assert.equal(ev[0].type, "hass-action");
  assert.equal(ev[0].detail.action, "tap");
  assert.equal(ev[0].detail.config.entity, "sensor.car_battery_level");
  assert.equal(ev[0].detail.config.tap_action.navigation_path, "/energy");
  // The tile's own action wins over the card's
  const cfg = { tap_action: { action: "none" }, tile_options: { battery_level: { tap_action: { action: "more-info" } } } };
  assert.equal(tap(cfg, battery)[0].type, "hass-more-info");
  assert.equal(tap(cfg, el("sensor.car_mileage", "mileage")).length, 0);
  // Hold: nothing by default, the configured action otherwise
  const card = Object.create(RenaultCard.prototype);
  card._config = {};
  assert.equal(card._actionCfg(battery, "hold"), null);
  card._config = { hold_action: { action: "more-info" } };
  card.events = [];
  card._runAction(battery, "hold");
  assert.equal(card.events[0].type, "hass-more-info");
  // The click ending a hold does not run the tap action as well
  card._held = true;
  card._onClick({ composedPath: () => [battery] });
  assert.equal(card.events.length, 1);
});

test("battery_severity / fuel_severity colour the bars; unchanged without them (#82)", () => {
  const c = ctx.rnSeverityColor;
  const gauge = { green: 50, yellow: 20, red: 0 };
  assert.match(c(gauge, 80), /success-color/);
  assert.match(c(gauge, 50), /success-color/);
  assert.match(c(gauge, 35), /warning-color/);
  assert.match(c(gauge, 10), /error-color/);
  assert.match(c({ green: 50, red: 20 }, 5), /error-color/); // under the lowest: the lowest colour
  assert.equal(c(undefined, 50), null);
  assert.equal(c({}, 50), null);
  assert.equal(c([{ from: 60, color: "#00c853" }, { from: 0, color: "rgb(255, 0, 0)" }], 70), "#00c853");
  assert.equal(c([{ from: 60, color: "#00c853" }, { from: 0, color: "rgb(255, 0, 0)" }], 30), "rgb(255, 0, 0)");
  assert.equal(c([{ from: 0, color: 'red" onload="x' }], 30), null);
  const bar = (html) => html.match(/data-tile="battery_level".*?class="fill" style="width:[^;]+;background:([^"]+)"/)[1];
  assert.equal(bar(renderCard({}).html), "var(--rn-accent)");
  assert.match(bar(renderCard({ battery_severity: gauge }).html), /success-color/);
  assert.match(bar(renderCard({ battery_severity: { green: 90, yellow: 50 } }).html), /warning-color/);
  // The fuel option leaves the battery bar alone
  assert.equal(bar(renderCard({ fuel_severity: { red: 100 } }).html), "var(--rn-accent)");
});

test("card editor: severity panels, kept short, YAML only for a list (#82)", () => {
  const editor = Object.create(defined["renault-card-editor"].prototype);
  editor._hass = { language: "en" };
  editor._config = {};
  assert.match(JSON.stringify(editor._schema()), /"fuel_severity".*"green".*"yellow".*"red"/);
  editor.dispatchEvent = (ev) => { editor.last = ev.detail.config; };
  editor._valueChanged({ stopPropagation() {}, detail: { value: { fuel_severity: { green: 50, yellow: "", red: undefined }, battery_severity: {} } } });
  assert.deepEqual({ ...editor.last.fuel_severity }, { green: 50 });
  assert.equal(editor.last.battery_severity, undefined);
  editor._config = { fuel_severity: [{ from: 0, color: "red" }] };
  const names = JSON.stringify(editor._schema());
  assert.doesNotMatch(names, /"fuel_severity"/);
  assert.match(names, /"battery_severity"/);
});

test("card editor: show_lease_margin is a toggle, left out of the YAML at its default", () => {
  const editor = Object.create(defined["renault-card-editor"].prototype);
  editor._hass = { language: "en" };
  editor._config = {};
  assert.match(JSON.stringify(editor._schema()), /"name":"show_lease_margin","selector":\{"boolean"/);
  editor.dispatchEvent = (ev) => {
    editor.last = ev.detail.config;
  };
  editor._valueChanged({ stopPropagation() {}, detail: { value: { show_lease_margin: true } } });
  assert.equal(editor.last.show_lease_margin, undefined);
  editor._valueChanged({ stopPropagation() {}, detail: { value: { show_lease_margin: false } } });
  assert.equal(editor.last.show_lease_margin, false);
});

test("full card: the subtitle leaves out the range and the chips the body shows; the compact mini card keeps them", () => {
  // Charging: the compact mini card's subtitle gives the time left.
  const mini = miniCard();
  assert.match(mini.root.html, /class="model"[^>]*>45 min left</);
  // Zoomed (the full card): the charge chip says the time left: the subtitle gives the model instead.
  mini.card._setZoom(true);
  assert.match(mini.root.html, /Charging · 45 min left · done at [^<]+<\/span>/);
  assert.match(mini.root.html, /class="model"[^>]*>Renault Espace</);
  // Plugged in, not charging (the pill says "Plugged in"): the range in the compact subtitle; the full card shows it
  // in a tile, so its subtitle gives the model.
  const parked = miniCard();
  parked.states["binary_sensor.car_charging"] = { state: "off", attributes: {} };
  parked.card.hass = { ...parked.card._hass, states: { ...parked.states } };
  assert.match(parked.root.html, /class="model"[^>]*>550 km</);
  parked.card._setZoom(true);
  assert.match(parked.root.html, /class="model"[^>]*>Renault Espace</);
  // Without the range tiles and the chips, the full card's subtitle says them again.
  const bare = miniCard({ tiles: [], show_chips: false });
  bare.states["binary_sensor.car_charging"] = { state: "off", attributes: {} };
  bare.card.hass = { ...bare.card._hass, states: { ...bare.states } };
  bare.card._setZoom(true);
  assert.match(bare.root.html, /class="model"[^>]*>550 km</);
});

test("illustrated header: car picture on the scene, status subtitle and icon colour, plate in the body", () => {
  const { card, root, states } = miniCard();
  assert.match(root.html, /<div class="banner">/);
  assert.match(root.html, /<div class="g-road"><\/div>/);
  assert.match(root.html, /<image href="\/pic.webp"/, "the car's own picture is parked on the scene");
  assert.match(root.html, /class="mimg"><img src="\/pic.webp"/, "and stays in the card");
  assert.match(root.html, /class="vc-icon st-ok"[^>]*><ha-icon icon="mdi:car">/, "charging: green icon");
  assert.match(root.html, /class="trow"><div class="name">[^<]*<\/div><span class="bchip st-ok" title="Charging"[^>]*><span class="dot"><\/span><span class="bchip-text">Charging</, "status pill right after the title");
  assert.match(root.html, /class="model"[^>]*>45 min left</, "the subtitle does not repeat the pill");
  assert.match(root.html, /class="vc-led charging"/);
  assert.match(root.html, /class="bbadge"><span class="brand"/, "Renault's logo in a badge on the icon");
  states["binary_sensor.car_charging"] = { state: "off", attributes: {} };
  card.hass = { ...card._hass, states: { ...states } };
  assert.doesNotMatch(root.html, /vc-led charging/);
  assert.doesNotMatch(root.html, /class="vc-icon st-ok"/);
  // The full card: no plate in the header, the plate above the picture in the body
  card._onClick({ composedPath: () => [{ classList: { contains: (c) => c === "zoom" } }], stopPropagation() {}, detail: 1 });
  const banner = root.html.slice(root.html.indexOf('<div class="banner'), root.html.indexOf('<div class="image'));
  assert.doesNotMatch(banner, /class="plate"/);
  assert.match(root.html, /<div class="image with-plate"><svg class="plate"/);
});

test("illustrated header: night from illustration_theme or the dark theme alone; unique ids per card", () => {
  const { card, root, states } = miniCard({ illustration_theme: "night" });
  assert.match(root.html, /<div class="banner night">/);
  const id = root.html.match(/radialGradient id="([^"]+)"/)[1];
  card.setConfig({ device_id: "d1", illustration_theme: "day" });
  assert.match(root.html, /<div class="banner">/);
  card.setConfig({ device_id: "d1" });
  const sunDown = { ...states, "sun.sun": { state: "below_horizon", attributes: {} } };
  card.hass = { ...card._hass, states: sunDown, themes: { darkMode: false } };
  assert.match(root.html, /<div class="banner">/, "light theme after sunset: day");
  card.hass = { ...card._hass, states: sunDown, themes: { darkMode: true } };
  assert.match(root.html, /<div class="banner night">/, "dark theme after sunset: night");
  card.hass = { ...card._hass, states: { ...states }, themes: { darkMode: true } };
  assert.match(root.html, /<div class="banner night">/);
  const sunUp = { ...states, "sun.sun": { state: "above_horizon", attributes: {} } };
  card.hass = { ...card._hass, states: sunUp, themes: { darkMode: true } };
  assert.match(root.html, /<div class="banner night">/, "dark theme while the sun is up: night");
  card.hass = { ...card._hass, states: sunUp, themes: { darkMode: false } };
  assert.match(root.html, /<div class="banner">/, "light theme while the sun is up: day");
  card.setConfig({ device_id: "d1", illustration_theme: "day" });
  card.hass = { ...card._hass, states: sunUp, themes: { darkMode: true } };
  assert.match(root.html, /<div class="banner">/, "forced day wins over the dark theme");
  card.setConfig({ device_id: "d1", illustration_theme: "night" });
  card.hass = { ...card._hass, states: sunUp, themes: { darkMode: false } };
  assert.match(root.html, /<div class="banner night">/, "forced night wins over the light theme");
  const other = miniCard();
  assert.notEqual(other.root.html.match(/radialGradient id="([^"]+)"/)[1], id);
  const classic = miniCard({ illustration: false });
  assert.doesNotMatch(classic.root.html, /class="banner/);
});

test("outside temperature: the device_class fallback skips coolant, engine, battery and cabin sensors (#99)", () => {
  const temp = (id) => [{ entity_id: id }, { entity_id: id, attributes: { device_class: "temperature" } }];
  const find = (ids) => {
    const list = ids.map((id) => temp(id)[0]);
    const states = Object.fromEntries(ids.map((id) => [id, temp(id)[1]]));
    return ctx.rnFindRole({ states }, list, ctx.RN_ROLES.outside_temperature);
  };
  assert.equal(find(["sensor.car_coolant_temperature"]), undefined);
  assert.equal(find(["sensor.car_engine_temperature", "sensor.car_battery_temperature", "sensor.car_cabin_temperature",
    "sensor.car_kuhlmitteltemperatur", "sensor.car_inside_temperature"]), undefined);
  assert.equal(find(["sensor.car_coolant_temperature", "sensor.car_temperature"]), "sensor.car_temperature");
  assert.equal(find(["sensor.car_coolant_temperature", "sensor.car_aussentemperatur"]), "sensor.car_aussentemperatur");
});

test("outside temperature can be forced from the editor's Entities panel, any temperature sensor (#99)", () => {
  const Editor = defined["renault-card-editor"] || defined["vehicle-card-editor"];
  const ed = Object.create(Editor.prototype);
  ed._config = {};
  ed._hass = { language: "en", config: {} };
  const panel = ed._schema().find((s) => s.name === "entities");
  const field = panel.schema.find((s) => s.name === "outside_temperature");
  assert.deepEqual(JSON.parse(JSON.stringify(field.selector)), { entity: { domain: "sensor", device_class: "temperature" } });
  assert.equal(ctx.rnT("de", "en_outside_temperature"), "Außentemperatur");
});

test("mini card: zoom: false removes the detail button; the mini editor offers it, left out of the YAML at true", () => {
  assert.doesNotMatch(miniCard({ zoom: false }).root.html, /class="zoom"/);
  assert.match(miniCard({ zoom: true }).root.html, /<button class="zoom"/);
  assert.equal(RenaultMiniCard.getConfigElement.toString().includes("renault-mini-card-editor"), true);
  const mini = Object.create(defined["renault-mini-card-editor"].prototype);
  mini._hass = { language: "en" };
  mini._config = {};
  assert.match(JSON.stringify(mini._schema()), /"name":"zoom","selector":\{"boolean"/);
  mini.dispatchEvent = (ev) => {
    mini.last = ev.detail.config;
  };
  mini._valueChanged({ stopPropagation() {}, detail: { value: { zoom: true } } });
  assert.equal(mini.last.zoom, undefined);
  mini._valueChanged({ stopPropagation() {}, detail: { value: { zoom: false } } });
  assert.equal(mini.last.zoom, false);
  // The full card's editor has no detail button.
  const full = Object.create(defined["renault-card-editor"].prototype);
  full._hass = { language: "en" };
  full._config = {};
  assert.doesNotMatch(JSON.stringify(full._schema()), /"name":"zoom"/);
});

test("status pill: at the right end of the title's row, at the start of its own line below", () => {
  const { root } = miniCard();
  assert.match(root.html, /\.titles \.trow > \.bchip \{ flex: none; max-width: none; margin: 0 0 0 auto;/);
  assert.match(root.html, /\.titles\.below \.trow > \.bchip \{ order: 9; max-width: 100%; margin: 2px 0 0;/);
});

test("a push for another entity of the instance costs no signature; a change of the car's does", () => {
  const { card, root, states } = miniCard();
  const VmJSON = vm.runInContext("JSON", ctx);
  const stringify = VmJSON.stringify;
  let calls = 0;
  VmJSON.stringify = (...a) => {
    calls++;
    return stringify(...a);
  };
  try {
    const hass = card._hass;
    card.hass = { ...hass, states: { ...states, "light.kitchen": { state: "on", attributes: {} } } };
    assert.equal(calls, 0);
    const before = root.html;
    card.hass = { ...hass, states: { ...states, "sensor.car_battery_level": { ...states["sensor.car_battery_level"], state: "12" } } };
    assert.ok(calls > 0);
    assert.notEqual(root.html, before);
  } finally {
    VmJSON.stringify = stringify;
  }
});

test("extra_tiles: one tile per entity after the card's own, with its name, icon, state and a bar for a %", () => {
  const card = Object.create(RenaultCard.prototype);
  card._config = {
    extra_tiles: [
      "alarm_control_panel.car_alarm",
      { entity: "sensor.car_fuel_level", name: "Diesel", icon: "mdi:fuel" },
      { entity: "sensor.car_battery_soh", bar: false },
      "sensor.missing",
    ],
  };
  card._hass = {
    language: "en",
    entities: {},
    states: {
      "alarm_control_panel.car_alarm": { state: "armed_away", attributes: { friendly_name: "Peugeot 3008 Alarm" } },
      "sensor.car_fuel_level": { state: "42", attributes: { friendly_name: "Peugeot 3008 Fuel level", unit_of_measurement: "%" } },
      "sensor.car_battery_soh": { state: "97", attributes: { friendly_name: "Battery health", unit_of_measurement: "%" } },
    },
    formatEntityState: (s) => (s.state === "armed_away" ? "Armed away" : `${s.state} ${s.attributes.unit_of_measurement}`),
  };
  const tiles = card._extraTiles("Peugeot 3008");
  assert.equal(tiles.length, 3);
  // Name without the vehicle's name, the domain's icon, the formatted state, its own key for patching and actions.
  assert.match(tiles[0], /data-more="alarm_control_panel.car_alarm" data-tile="extra-0"/);
  assert.match(tiles[0], /icon="mdi:shield-car"/);
  assert.match(tiles[0], />Alarm</);
  assert.match(tiles[0], />Armed away</);
  assert.doesNotMatch(tiles[0], /class="bar"/);
  // The entry's name and icon win; a state in % gets a bar, unless bar: false.
  assert.match(tiles[1], />Diesel</);
  assert.match(tiles[1], /icon="mdi:fuel"/);
  assert.match(tiles[1], /class="fill" style="width:42%/);
  assert.doesNotMatch(tiles[2], /class="bar"/);
});

test("extra_tiles: each tile takes its own tap_action / hold_action, else the card's", () => {
  const card = Object.create(RenaultCard.prototype);
  card._config = {
    tap_action: { action: "none" },
    extra_tiles: ["sensor.a", { entity: "sensor.b", tap_action: { action: "navigate", navigation_path: "/car" } }],
  };
  assert.equal(card._actionCfg({ dataset: { tile: "extra-0" } }, "tap"), null);
  assert.equal(card._actionCfg({ dataset: { tile: "extra-1" } }, "tap").navigation_path, "/car");
  assert.equal(card._tileOpt("extra-7").name, undefined);
});

test("plate option: a typed registration, French SIV with its dashes, others as typed", () => {
  assert.equal(ctx.rnPlateOption("ab123cd"), "AB-123-CD");
  assert.equal(ctx.rnPlateOption(" b-ab 1234 "), "B-AB 1234");
  assert.equal(ctx.rnPlateOption(""), null);
  assert.equal(ctx.rnPlateOption(undefined), null);
  // A French plate keeps the regulation width; a shorter registration is not stretched across the plate.
  assert.match(ctx.rnPlateSvg("AB-123-CD"), /textLength="400"/);
  assert.match(ctx.rnPlateSvg("AB 12"), /textLength="285"/);
});

test("plate country: each country's colours, bands and format; any other EU code on an EU band; French by default", () => {
  assert.equal(ctx.rnPlateCountry(undefined), "F");
  assert.equal(ctx.rnPlateCountry("lu"), "L");
  assert.equal(ctx.rnPlateCountry("GB"), "UK");
  assert.equal(ctx.rnPlateCountry("cz"), "CZ");
  assert.equal(ctx.rnPlateCountry("not a code"), "F");
  assert.equal(ctx.rnPlateOption("1abc234", "B"), "1-ABC-234");
  assert.equal(ctx.rnPlateOption("ab123cd", "I"), "AB 123 CD");
  assert.equal(ctx.rnPlateOption("1234abc", "E"), "1234 ABC");
  assert.equal(ctx.rnPlateOption("ab12cde", "UK"), "AB12 CDE");
  assert.equal(ctx.rnPlateOption("m ab 1234", "D"), "M AB 1234");
  // Luxembourg: yellow with black characters, EU band "L", no French department band.
  const lu = ctx.rnPlateSvg("AB 1234", "35", "L");
  assert.match(lu, /fill="#ffd200"\/>/);
  assert.match(lu, />L<\/text>/);
  assert.doesNotMatch(lu, />35</);
  // Belgium: dark red characters.
  assert.match(ctx.rnPlateSvg("1-ABC-234", null, "B"), /fill="#a6192e"[^>]*>1-ABC-234</);
  // Italy and Portugal: blank right band; Switzerland: no EU band; NONE: no band at all.
  assert.match(ctx.rnPlateSvg("AB 123 CD", null, "I"), /M470 5 H511/);
  assert.doesNotMatch(ctx.rnPlateSvg("ZH 123", null, "CH"), /M9 5 H50/);
  assert.doesNotMatch(ctx.rnPlateSvg("ABC", null, "NONE"), /M9 5 H50|M470 5/);
  assert.match(ctx.rnPlateSvg("1AB 2345", null, "CZ"), />CZ<\/text>/);
  // The French plate is unchanged when no country is set.
  assert.equal(ctx.rnPlateSvg("AB-123-CD", "35"), ctx.rnPlateSvg("AB-123-CD", "35", "F"));
  // The device name gives the plate only for formats a model name cannot match.
  assert.equal(ctx.rnPlateFromName("GW782EN"), "GW-782-EN");
  assert.equal(ctx.rnPlateFromName("1ABC234", "B"), "1-ABC-234");
  assert.equal(ctx.rnPlateFromName("EV6", "CH"), null);
  assert.equal(ctx.rnPlateFromName("MODEL3", "P"), null);
});

test("plate of a country outside the EU: its flag or its code alone, no stars; green for an electric Ukrainian car", () => {
  const stars = (svg) => (svg.match(/<polygon/g) || []).length;
  for (const [code, sign] of [["SE", "S"], ["fi", "FIN"], ["NO", "N"], ["RS", "SRB"], ["MK", "NMK"], ["LI", "FL"], ["UA", "UA"]]) assert.equal(ctx.rnPlateCountry(code), sign);
  const ua = ctx.rnPlateSvg("AA 1234 BB", "35", "UA");
  assert.match(ua, /#0057b7/);
  assert.match(ua, />UA<\/text>/);
  assert.doesNotMatch(ua, />35<|#008a3e/);
  assert.equal(stars(ua), 0);
  assert.match(ctx.rnPlateSvg("AA 1234 BB", "", "UA", true), /fill="#008a3e"[^>]*>AA 1234 BB</);
  assert.equal(ctx.rnPlateSvg("AB-123-CD", "35", "F", true), ctx.rnPlateSvg("AB-123-CD", "35"), "green in Ukraine only");
  const tr = ctx.rnPlateSvg("34 ABC 123", "", "TR");
  assert.match(tr, />TR<\/text>/);
  assert.equal(stars(tr), 0);
  assert.equal(stars(ctx.rnPlateSvg("ABC 123", "", "S")), 12);
});

test("card editor: plate country with the countries' names and a custom code; the department only for a French plate", () => {
  const Editor = defined["renault-card-editor"];
  const find = (schema, n) => schema.flatMap((s) => (s.schema ? [find(s.schema, n)] : [s])).flat().find((s) => s?.name === n);
  const ed = new Editor();
  ed._config = { type: "custom:vehicle-card" };
  const sel = find(ed._schema(), "plate_country").selector.select;
  assert.equal(sel.custom_value, true);
  // France, the default, then every country by name, then the plate with no band.
  const values = [...sel.options.map((o) => o.value)];
  assert.equal(values.length, 49);
  assert.deepEqual([values[0], values.at(-1)], ["F", "NONE"]);
  const names = [...sel.options.slice(1, -1).map((o) => o.label.split(" · ")[1])];
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, "en")));
  assert.match(sel.options.find((o) => o.value === "L").label, /^L · Luxembourg/);
  assert.ok(find(ed._schema(), "plate_department"));
  ed._config = { type: "custom:vehicle-card", plate_country: "L" };
  assert.ok(!find(ed._schema(), "plate_department"));
  // Another country drops the French department.
  ed._valueChanged({ stopPropagation() {}, detail: { value: { type: "custom:vehicle-card", plate_country: "L", plate_department: "35" } } });
  assert.deepEqual(Object.keys(ed._config), ["type", "plate_country"]);
  ed._valueChanged({ stopPropagation() {}, detail: { value: { type: "custom:vehicle-card", plate_department: "35" } } });
  assert.equal(ed._config.plate_department, "35");
  // The electric car only with Ukraine.
  assert.ok(!find(ed._schema(), "plate_ev"));
  ed._valueChanged({ stopPropagation() {}, detail: { value: { type: "custom:vehicle-card", plate_country: "UA", plate_ev: true } } });
  assert.ok(find(ed._schema(), "plate_ev"));
  assert.equal(ed._config.plate_ev, true);
  ed._valueChanged({ stopPropagation() {}, detail: { value: { type: "custom:vehicle-card", plate_country: "L", plate_ev: true } } });
  assert.deepEqual(Object.keys(ed._config), ["type", "plate_country"]);
  // F is the default: left out of the YAML.
  ed._valueChanged({ stopPropagation() {}, detail: { value: { type: "custom:vehicle-card", plate_country: "F" } } });
  assert.deepEqual(Object.keys(ed._config), ["type"]);
});

test("card editor: extra_tiles is an entity list while it holds entity IDs, YAML only with objects; an empty list is dropped", () => {
  const Editor = defined["renault-card-editor"];
  const names = (schema) => schema.flatMap((s) => (s.schema ? names(s.schema) : [s.name]));
  const ed = new Editor();
  ed._config = { extra_tiles: ["sensor.a"] };
  assert.ok(names(ed._schema()).includes("extra_tiles"));
  assert.ok(names(ed._schema()).includes("plate"));
  ed._config = { extra_tiles: [{ entity: "sensor.a", name: "A" }] };
  assert.ok(!names(ed._schema()).includes("extra_tiles"));
  ed._config = { type: "custom:vehicle-card" };
  ed._valueChanged({ stopPropagation() {}, detail: { value: { extra_tiles: [], plate: "" } } });
  assert.deepEqual(Object.keys(ed._config), ["type"]);
});

// ── Driving status (issue #122) ──
const notCharging = (config) => {
  const m = miniCard(config);
  delete m.states["binary_sensor.car_plugged_in"];
  m.states["binary_sensor.car_charging"] = { state: "off", attributes: {} };
  m.push = (patch = {}) => {
    Object.assign(m.states, patch);
    m.card.hass = { ...m.card._hass, states: { ...m.states } };
  };
  m.push();
  return m;
};
const pillOf = (html) => {
  const m = /<span class="bchip st-(\w+)" title="([^"]*)"([^>]*)>/.exec(html);
  return [m[0], m[1], m[2], /data-more="([^"]*)"/.exec(m[3])?.[1]];
};

test("status pill: Driving after the mileage rises, back to Parked once driving_timeout has passed", () => {
  // The card runs in its own context: its own Date.
  const CardDate = vm.runInContext("Date", ctx);
  const realNow = CardDate.now;
  let now = realNow();
  CardDate.now = () => now;
  try {
    const m = notCharging();
    assert.equal(pillOf(m.root.html)[2], "Parked", "the mileage seen once tells nothing");
    assert.equal(pillOf(m.root.html)[3], "device_tracker.car_location", "Parked opens the car's position");
    m.push({ "sensor.car_mileage": { state: "987654", attributes: {} } });
    const pill = pillOf(m.root.html);
    assert.equal(pill[2], "Driving");
    assert.equal(pill[1], "active");
    assert.equal(pill[3], "device_tracker.car_location");
    assert.match(m.root.html, /data-more="device_tracker.car_location" data-tile="status"/);
    now += 4 * 60000;
    m.card._update();
    assert.equal(pillOf(m.root.html)[2], "Driving");
    now += 2 * 60000;
    m.card._update();
    assert.equal(pillOf(m.root.html)[2], "Parked", "5 minutes without a rise: parked");
    // A lower mileage (a reset or another car) is not driving.
    m.push({ "sensor.car_mileage": { state: "1000", attributes: {} } });
    assert.equal(pillOf(m.root.html)[2], "Parked");
  } finally {
    CardDate.now = realNow;
  }
});

test("status pill: driving_timeout 0 turns the mileage detection off", () => {
  const m = notCharging({ driving_timeout: 0 });
  m.push({ "sensor.car_mileage": { state: "1001", attributes: {} } });
  m.push({ "sensor.car_mileage": { state: "1002", attributes: {} } });
  assert.equal(pillOf(m.root.html)[2], "Parked");
  m.push({ "sensor.car_mileage": { state: "1000", attributes: {} } });
});

test("status pill: a moving binary sensor or a speed sensor of the car wins over the mileage", () => {
  const m = notCharging();
  const reg = (entity_id, translation_key) => ({ entity_id, device_id: "d1", platform: "renault", translation_key });
  const entities = { ...m.card._hass.entities, "binary_sensor.car_moving": reg("binary_sensor.car_moving", "moving") };
  m.states["binary_sensor.car_moving"] = { state: "on", attributes: { device_class: "moving" } };
  m.card.hass = { ...m.card._hass, entities, states: { ...m.states } };
  m.card._res = null;
  m.card._update();
  const pill = pillOf(m.root.html);
  assert.equal(pill[2], "Driving");
  assert.equal(pill[3], "binary_sensor.car_moving");
  m.push({ "binary_sensor.car_moving": { state: "off", attributes: { device_class: "moving" } }, "sensor.car_mileage": { state: "999999", attributes: {} } });
  assert.equal(pillOf(m.root.html)[2], "Parked", "the moving sensor says off");
  m.push({ "sensor.car_mileage": { state: "1000", attributes: {} } });

  const s = notCharging({ entities: { speed: "sensor.car_speed" } });
  s.push({ "sensor.car_speed": { state: "42", attributes: { device_class: "speed" } } });
  s.card._res = null;
  s.card._update();
  assert.equal(pillOf(s.root.html)[2], "Driving");
  s.push({ "sensor.car_speed": { state: "0", attributes: { device_class: "speed" } } });
  assert.equal(pillOf(s.root.html)[2], "Parked");
});

test("status pill: tile_options.status sets its own tap_action", () => {
  const m = notCharging({ tile_options: { status: { tap_action: { action: "navigate", navigation_path: "#map" } } } });
  const el = { dataset: { more: "device_tracker.car_location", tile: "status" } };
  assert.deepEqual(m.card._actionCfg(el, "tap"), { action: "navigate", navigation_path: "#map" });
  let sent = null;
  m.card.dispatchEvent = (ev) => (sent = ev);
  m.card._runAction(el, "tap");
  assert.equal(sent.type, "hass-action");
  assert.equal(sent.detail.config.tap_action.navigation_path, "#map");
});

test("charter: no filled button — the action buttons and the map popup's are outlined on a see-through face", () => {
  // Every rule of the bundle that styles a button (outside of hover) leaves its face see-through.
  for (const [, sel, body] of source.matchAll(/'([^'{}]*\.(?:btn|pbtn)\b[^'{}]*)\{([^}']*)\}/g)) {
    if (/:hover/.test(sel)) continue;
    const bg = body.match(/background(?:-color)?:\s*([^;]+)/);
    if (bg) assert.equal(bg[1].trim(), "transparent", `${sel.trim()} is filled: ${bg[1]}`);
  }
  assert.match(source, /' padding: 6px 11px; border-radius: 18px; background: transparent; border: 1px solid color-mix\(in srgb, var\(--primary-text-color, #212121\) 18%, transparent\);/);
  assert.match(source, /'\.btn\.armed \{ border-color: color-mix\(in srgb, var\(--rn-accent\) 60%, transparent\);/);
});

test("the map is freed once the card has left the page, and kept when it comes straight back", () => {
  const { ctx: page, defined: cards } = loadCard();
  const timers = new Map();
  page.setTimeout = (fn, ms) => {
    timers.set(timers.size + 1, { fn, ms });
    return timers.size;
  };
  page.clearTimeout = (id) => timers.delete(id);
  const teardown = () => [...timers.values()].filter((t) => t.ms === 1000);
  const card = new cards["renault-map-card"]();
  let removed = 0;
  const map = { remove: () => removed++ };
  Object.assign(card, { _map: map, _layer: {}, _markers: { d1: {} }, _markerSet: "d1", _fitted: true, isConnected: false });
  card.disconnectedCallback();
  assert.equal(teardown().length, 1);
  // Straight back: the map is kept
  card.isConnected = true;
  card.connectedCallback();
  assert.equal(teardown().length, 0);
  assert.equal(card._map, map);
  // Gone for good: freed
  card.isConnected = false;
  card.disconnectedCallback();
  teardown()[0].fn();
  assert.equal(removed, 1);
  assert.equal(card._map, null);
  assert.equal(Object.keys(card._markers).length, 0);
  // Back on the page later: built again
  let updates = 0;
  Object.assign(card, { _config: {}, _hass: {}, _update: () => updates++, isConnected: true });
  card.connectedCallback();
  assert.equal(updates, 1);
});

test("map card: a trackpad pinch zooms around the pointer, the plain wheel is left to the page", () => {
  const frames = [];
  const timers = [];
  const saved = ctx.setTimeout;
  Object.assign(ctx, { requestAnimationFrame: (run) => frames.push(run), cancelAnimationFrame() {}, setTimeout: (run) => timers.push(run) });
  const point = { subtract: () => point, divideBy: () => point };
  const calls = [];
  const card = Object.create(RenaultMapCard.prototype);
  card._map = {
    options: { zoomSnap: 0.25 }, getZoom: () => 13, getMinZoom: () => 0, getMaxZoom: () => 14, _limitZoom: (z) => Math.round(z * 4) / 4,
    _stop() {}, mouseEventToContainerPoint: () => point, containerPointToLatLng: () => point, getSize: () => point, project: () => point, unproject: () => point,
    _moveStart: () => calls.push("start"), _move: (_c, z) => calls.push(z), _animateZoom: (_c, z) => calls.push(["end", z]),
  };
  const heard = {};
  card._listenPinch({ addEventListener: (type, run) => { heard[type] = run; } });
  const event = (more) => ({ prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {}, ...more });
  const plain = event({ deltaY: -10 });
  heard.wheel(plain);
  assert.deepEqual([plain.prevented, calls.length], [false, 0]);
  const pinch = event({ deltaY: -20, deltaMode: 0, ctrlKey: true });
  heard.wheel(pinch);
  frames.shift()();
  timers.shift()();
  assert.deepEqual([pinch.prevented, calls], [true, ["start", 13.3, ["end", 13.25]]]);
  // Safari's own events, up to the last zoom level.
  calls.length = 0;
  heard.gesturestart(event());
  heard.gesturechange(event({ scale: 8 }));
  heard.gestureend(event());
  assert.deepEqual(calls, ["start", ["end", 14]]);
  ctx.setTimeout = saved;
});

test("what is open and the alarm: chips, pill and the car seen from above (juju35/ha-vehicle-panel#55)", () => {
  const list = [
    ["binary_sensor.b_1", "vehicle_cabin_door_row1_passenger_isopen", "on", { device_class: "opening" }],
    ["binary_sensor.b_2", "vehicle_cabin_door_row2_driver_isopen", "off", { device_class: "opening" }],
    ["sensor.b_3", "vehicle_cabin_window_row2_driver_status", "intermediate", { options: ["closed", "intermediate", "open", "invalid"] }],
    ["binary_sensor.b_4", "vehicle_body_trunk_islocked", "on", { device_class: "lock" }],
    ["binary_sensor.b_5", "vehicle_body_hood_isopen", "unavailable", { device_class: "opening" }],
    ["sensor.b_6", "vehicle_vehicle_antitheftalarmsystem_alarm_armstatus", "doorstiltcabin", {}],
    ["sensor.b_7", "vehicle_cabin_door_status", "unlocked", {}],
    ["device_tracker.b", "car", "home", { latitude: 48, longitude: 11 }],
  ];
  const states = Object.fromEntries(list.map(([entity_id, , state, attributes]) => [entity_id, { entity_id, state, attributes }]));
  const entities = Object.fromEntries(list.map(([entity_id, translation_key]) => [entity_id, { entity_id, translation_key, device_id: "bmw", platform: "bavariandata" }]));
  const make = (config = {}, country = "DE") => {
    const card = Object.create(RenaultCard.prototype);
    card._config = { language: "en", ...config };
    card._hass = { states, entities, devices: { bmw: { id: "bmw", name: "BMW 530e", manufacturer: "BMW" } }, language: "en", config: { country } };
    card._r = card._resolve();
    return [card, card._r.ent];
  };
  const [card, ent] = make();
  assert.deepEqual([...ent.openings], ["binary_sensor.b_1", "binary_sensor.b_2", "sensor.b_3", "binary_sensor.b_5", "sensor.b_6"]);
  const chips = card._bodyChips(ent).join("");
  for (const text of ["Door open: front right", "Window open: rear left", "Alarm armed"]) assert.ok(chips.includes(`</ha-icon>${text}</span>`), text);
  assert.ok(chips.includes('data-more="binary_sensor.b_1"') && !chips.includes("</ha-icon>Door open</span>"));
  assert.equal(card._status(ent).pill, "Door open");
  const plan = card._planHtml(ent);
  assert.match(plan, /aria-label="Door open: front right · Window open: rear left"/);
  assert.equal(plan.match(/class="door"/g).length, 1);
  assert.equal(plan.match(/class="glass open"/g).length, 1);
  assert.match(plan, /class="lock open"/);
  assert.equal(make({ show_chips: false })[0]._planHtml(ent), "");
  // The driver on the right: the passenger's door is the left one
  assert.ok(make({}, "GB")[0]._bodyChips(ent).join("").includes("Door open: front left"));
  // A window alone does not make the status, and nothing open draws nothing
  states["binary_sensor.b_1"].state = "off";
  assert.notEqual(card._status(ent).pill, "Door open");
  assert.ok(card._planHtml(ent));
  states["sensor.b_3"].state = "closed";
  assert.equal(card._planHtml(ent), "");
});

test("BavarianData: a BMW plug-in hybrid's fuel, ranges, cable, charging, lock and tyres; entities set by hand", () => {
  const list = [
    ["sensor.b_used", "vehicle_drivetrain_fuelsystem_consumptionoverlifetime_overall_fuel", 640, { device_class: "volume", state_class: "total_increasing" }],
    ["sensor.b_fuel", "vehicle_drivetrain_fuelsystem_level", 81, { unit_of_measurement: "%" }],
    ["sensor.b_range", "vehicle_drivetrain_lastremainingrange", 615, { device_class: "distance", unit_of_measurement: "km" }],
    ["sensor.b_ev", "vehicle_drivetrain_electricengine_kombiremainingelectricrange", 15, { device_class: "distance", unit_of_measurement: "km" }],
    ["sensor.b_soc", "vehicle_drivetrain_batterymanagement_header", 22, { device_class: "battery", unit_of_measurement: "%" }],
    ["sensor.b_doors", "vehicle_cabin_door_status", "secured", {}],
    ["sensor.b_charging", "vehicle_drivetrain_electricengine_charging_status", "chargingactive", {}],
    ["binary_sensor.b_trunk", "vehicle_body_trunk_islocked", "on", { device_class: "lock" }],
    ["binary_sensor.b_cable", "charging_cable", "on", { device_class: "plug" }],
    ["sensor.b_hr", "vehicle_chassis_axle_row2_wheel_right_tire_pressure", 240, { device_class: "pressure" }],
    ["sensor.b_vl", "vehicle_chassis_axle_row1_wheel_left_tire_pressure", 230, { device_class: "pressure" }],
    ["sensor.b_vl_soll", "vehicle_chassis_axle_row1_wheel_left_tire_pressuretarget", 250, { device_class: "pressure" }],
    ["device_tracker.b", "car", "home", { latitude: 48, longitude: 11 }],
  ];
  const states = Object.fromEntries(list.map(([entity_id, , state, attributes]) => [entity_id, { entity_id, state: String(state), attributes }]));
  states["binary_sensor.my_lock"] = { entity_id: "binary_sensor.my_lock", state: "on", attributes: { device_class: "lock" } };
  const entities = Object.fromEntries(list.map(([entity_id, translation_key]) => [entity_id, { entity_id, translation_key, device_id: "bmw", platform: "bavariandata" }]));
  const make = (over, ents = entities) => {
    const card = Object.create(RenaultCard.prototype);
    card._config = { entities: over };
    card._hass = { states, entities: ents, devices: { bmw: { id: "bmw", name: "BMW 530e", manufacturer: "BMW" } }, language: "en" };
    return [card, card._resolve().ent];
  };
  assert.deepEqual([...ctx.rnVehicles({ states, entities })], ["bmw"]);
  const [card, ent] = make();
  assert.equal(ent.fuel_quantity, undefined, "the fuel used is no level");
  assert.equal(ent.fuel_level, "sensor.b_fuel");
  assert.equal(ent.battery_level, "sensor.b_soc");
  assert.equal(card._totalRange(ent), 615, "the battery's range is not counted twice");
  assert.match(card._rangeTile(ent, "fuel_autonomy"), /600 km/);
  assert.equal(ctx.rnCharging(card._val(ent.charging)), true);
  assert.equal(ent.plugged_in, "binary_sensor.b_cable");
  assert.deepEqual({ ...card._lockState(ent) }, { id: "sensor.b_doors", unlocked: false });
  assert.deepEqual([...ent.tyres], ["sensor.b_vl", "sensor.b_hr"]);
  const [other, picked] = make({ lock: "binary_sensor.my_lock" });
  assert.deepEqual({ ...other._lockState(picked) }, { id: "binary_sensor.my_lock", unlocked: true });
  // A total set by hand wins over a fuel range found, not over one set too
  states["sensor.b_wrong"] = { ...states["sensor.b_range"], entity_id: "sensor.b_wrong" };
  const wrong = { ...entities, "sensor.b_wrong": { entity_id: "sensor.b_wrong", translation_key: "fuel_range", device_id: "bmw", platform: "bavariandata" } };
  const range = (over) => {
    const [c, e] = make(over, wrong);
    return c._totalRange(e);
  };
  assert.equal(range({ total_range: "sensor.b_range" }), 615);
  assert.equal(range({ total_range: "sensor.b_range", fuel_autonomy: "sensor.b_wrong" }), 630);
  // Electric: the total is the battery's
  const electric = Object.fromEntries(Object.entries(entities).filter(([id]) => !["sensor.b_fuel", "sensor.b_ev"].includes(id)));
  const [ev, evEnt] = make(undefined, electric);
  assert.equal(evEnt.fuel_autonomy, undefined);
  assert.equal(ev._totalRange(evEnt), 615);
});

test("a tile shown stays with a dash while its entity is away: the page gets no shorter", () => {
  const list = [
    ["sensor.leon_fuel_level", "fuel_level", "62", { unit_of_measurement: "%" }],
    ["sensor.leon_km", "odometer_km", "82958", { unit_of_measurement: "km" }],
    ["sensor.leon_fl", "front_left_pressure", "2.4", { unit_of_measurement: "bar", device_class: "pressure" }],
    ["sensor.leon_fr", "front_right_pressure", "2.5", { unit_of_measurement: "bar", device_class: "pressure" }],
  ];
  const states = (away = []) => Object.fromEntries(list.map(([entity_id, , state, attributes]) => [entity_id, { entity_id, state: away.includes(entity_id) ? "unavailable" : state, attributes }]));
  const entities = Object.fromEntries(list.map(([entity_id, translation_key]) => [entity_id, { entity_id, translation_key, device_id: "seat", platform: "vag_connect" }]));
  const all = list.map(([id]) => id);
  const open = (config = {}) => {
    const card = Object.create(RenaultCard.prototype);
    card._config = config;
    const tiles = (away) => {
      card._hass = { states: states(away), entities, devices: { seat: { id: "seat", name: "Leon", manufacturer: "SEAT" } }, language: "en", locale: {} };
      let html = "";
      card._setHtml = (h) => { html = h; };
      card._render(card._resolve());
      return html.slice(html.lastIndexOf('<div class="tiles"'));
    };
    return tiles;
  };
  const count = (html) => [(html.match(/class="tile[ "]/g) || []).length, (html.match(/class="bar"/g) || []).length];
  const tiles = open();
  const before = tiles();
  assert.deepEqual(count(before), [3, 1]);
  const after = tiles(all);
  assert.deepEqual(count(after), [3, 1], "same tiles, same bar");
  assert.equal(after.match(/—/g).length, 4);
  assert.doesNotMatch(after, /NaN|navailable/);
  assert.equal(tiles(), before, "back with its values");
  // Away since the card was opened: not shown, as before
  assert.deepEqual(count(open()(all)), [0, 0]);
});

test("VW Group: the engine oil, the AdBlue and the last fill-up are not the fuel in the tank (#145)", () => {
  const litres = { unit_of_measurement: "L", device_class: "volume_storage", state_class: "measurement" };
  const resolve = (list) => {
    const card = Object.create(RenaultCard.prototype);
    card._config = {};
    card._hass = {
      states: Object.fromEntries(list.map(([entity_id, , state, attributes]) => [entity_id, { entity_id, state: String(state), attributes }])),
      entities: Object.fromEntries(list.map(([entity_id, translation_key]) => [entity_id, { entity_id, translation_key, device_id: "seat", platform: "vag_connect" }])),
      devices: { seat: { id: "seat", name: "Leon", manufacturer: "SEAT" } }, language: "en",
    };
    return card._resolve().ent;
  };
  const others = [
    ["sensor.leon_niveau_d_huile", "oil_level_liters", 1, litres],
    ["sensor.leon_adblue", undefined, 9, litres],
    ["sensor.leon_olstand", undefined, 1, litres],
    ["sensor.leon_last_refuel_quantity", "last_refuel_quantity", 38, { unit_of_measurement: "L" }],
  ];
  const ent = resolve([...others, ["sensor.leon_fuel_level", "fuel_level", 62, { unit_of_measurement: "%" }], ["device_tracker.leon", "vehicle", "home", {}]]);
  assert.equal(ent.fuel_quantity, undefined);
  assert.equal(ent.fuel_level, "sensor.leon_fuel_level");
  // Any other volume is still found, whatever its name
  assert.equal(resolve([...others, ["sensor.leon_reservoir", undefined, 31, litres]]).fuel_quantity, "sensor.leon_reservoir");
});
