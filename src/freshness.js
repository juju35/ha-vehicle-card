// ── Freshness of each value (freshness: true) ────────────────────────────────
// When the car really measured a value, read only from a date its integration exposes. Home Assistant's own
// last_changed / last_updated / last_reported are never used: a restart or a poll of cached values moves them.
// Read only: nothing here calls a service, so the car is never woken up.
import { rnEsc } from "./i18n-helpers.js";

export var RN_FRESH_MAX_AGE = 24; // hours
// The values that get an age: the keys of `tiles`, and the location.
export var RN_FRESH_KEYS = ['battery_level', 'battery_autonomy', 'fuel_autonomy', 'fuel', 'mileage', 'outside_temperature', 'tyres', 'location'];

// The "Last updated" attribute of Stellantis Vehicles is named in Home Assistant's language (its translations/*.json).
export var RN_STELLANTIS_UPDATED = ['last_updated', 'Last updated', 'Dernière mise à jour', 'Zuletzt aktualisiert', 'Última actualización', 'Ultimo aggiornamento',
  'Laatst bijgewerkt', 'Ostatnia aktualizacja', 'Zadnja posodobitev', 'Senast uppdaterad', 'Viimeksi päivitetty'];

// Per integration, what dates which value, from its source code:
//   by      value → translation_key of the timestamp sensor of the same device that covers it
//   attrs   attributes of the value's own entity (whatever the value); locationAttrs: those of the device_tracker
//   held    true when the integration says that it kept the value without a new reading
//   poll    sensor of the start of the last poll: a date within the minute after it may be the poll's, not the car's
//   unless  no `by` when the device has an entity of this translation_key
// A value left out has no date of its own there (Renault's mileage and fuel, for example).
export var RN_FRESH_RULES = {
  renault: {
    by: { battery_level: 'battery_last_activity', battery_autonomy: 'battery_last_activity', outside_temperature: 'hvac_last_activity', location: 'location_last_activity' },
    held: (a) => a.assumed_state === true,
  },
  // Not the odometer: in some regions it comes from another request than the dated status. The library dates a
  // status without a date with the time of the poll.
  kia_uvo: {
    by: { battery_level: 'last_updated_at', battery_autonomy: 'last_updated_at', fuel: 'last_updated_at', fuel_autonomy: 'last_updated_at',
      outside_temperature: 'last_updated_at', location: 'location_last_updated_at' },
    poll: { last_updated_at: 'last_scanned_at' },
  },
  polestar_api: {
    by: { battery_level: 'polestar_last_updated_battery_data', battery_autonomy: 'polestar_last_updated_battery_data', mileage: 'polestar_last_updated_odometer_data' },
  },
  // For an electric car, two statuses are merged under the newer date: it may not be that of the value.
  uconnect: {
    by: { mileage: 'timestamp_info', fuel: 'timestamp_info', fuel_autonomy: 'timestamp_info', tyres: 'timestamp_info', location: 'last_location_update' },
    unless: { timestamp_info: 'state_of_charge' },
  },
  stellantis_vehicles: { attrs: RN_STELLANTIS_UPDATED, locationAttrs: ['position_updated_at'] },
  mbapi2020: { attrs: ['timestamp'], locationAttrs: ['timestamp'] },
  volkswagencarnet: { attrs: ['last_updated'], locationAttrs: ['last_updated'] },
  vag_connect: {
    attrs: ['data_captured_at'], locationAttrs: ['position_captured_at'],
    held: (a) => a.freshness_source === 'carried' || a.position_is_stale === true,
  },
  // OnStar2MQTT: the car's own date on each value.
  mqtt: { attrs: ['last_updated'] },
  toyota: { locationAttrs: ['location_timestamp'] },
  subaru: { locationAttrs: ['Position timestamp'] },
};

// Milliseconds a time zone is ahead of UTC at a given time; 0 when it is unknown.
export function rnZoneOffset(ms, timeZone) {
  try {
    var p = {};
    new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
      .formatToParts(new Date(ms)).forEach((x) => { p[x.type] = Number(x.value); });
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
  } catch (_e) { return 0; }
}

// A date and time as an integration writes it → milliseconds; null for anything else, and for a date in the future
// (a wrong clock or time zone tells nothing). Without an offset (mbapi2020, input_datetime) it is Home Assistant's time.
export function rnStamp(value, timeZone) {
  var m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?\s*(Z|[+-]\d\d:?\d\d)?$/.exec(String(value ?? '').trim());
  if (!m) return null;
  var ms = Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6] || 0);
  if (!m[7]) {
    var guess = ms - rnZoneOffset(ms, timeZone);
    ms -= rnZoneOffset(guess, timeZone);
  } else if (m[7] !== 'Z') {
    var o = m[7].replace(':', '');
    ms -= (o[0] === '-' ? -1 : 1) * (Number(o.slice(1, 3)) * 60 + Number(o.slice(3))) * 60000;
  }
  var now = Date.now();
  if (Number.isNaN(ms) || ms > now + 300000) return null;
  return Math.min(ms, now);
}

// The device's entities by translation_key, for the `by` rules: resolved once with the card's other entities.
export function rnFreshSensors(regs) {
  var out = {};
  regs.forEach((e) => { if (RN_FRESH_RULES[e.platform] && e.translation_key) out[`${e.platform}.${e.translation_key}`] = e.entity_id; });
  return out;
}

// The date of one entity's value, and whether the integration says it kept it.
export function rnFreshOne(card, r, key, id) {
  var hass = card._hass, zone = hass.config?.time_zone;
  var a = hass.states[id]?.attributes || {};
  var reg = hass.entities?.[id];
  var rule = RN_FRESH_RULES[reg?.platform];
  var held = !!rule?.held?.(a);
  // freshness_entities: the user's own date for this value, alone (no fallback when it has no date).
  var own = card._config.freshness_entities?.[key];
  if (own) {
    var s = hass.states[typeof own === 'string' ? own : own.entity];
    // An unavailable entity vouches for nothing, even when it still carries the attribute.
    if (s?.state === 'unavailable') return { at: null, held };
    return { at: rnStamp(own.attribute ? s?.attributes?.[own.attribute] : s?.state, zone), held };
  }
  // A sensor of the car dates the car's own entities only, not one set in `entities` from another device.
  if (!rule || reg.device_id !== r.deviceId) return { at: null, held };
  var names = (key === 'location' ? rule.locationAttrs : rule.attrs) || [];
  var name = names.find((n) => a[n]);
  if (name) return { at: rnStamp(a[name], zone), held };
  var by = rule.by?.[key];
  var read = (k) => rnStamp(hass.states[r.stamps?.[`${reg.platform}.${k}`]]?.state, zone);
  if (!by || (rule.unless?.[by] && r.stamps?.[`${reg.platform}.${rule.unless[by]}`])) return { at: null, held };
  var at = read(by);
  if (at != null && rule.poll?.[by]) {
    var poll = read(rule.poll[by]);
    if (poll != null && at >= poll - 1000 && at <= poll + 60000) at = null;
  }
  return { at, held };
}

// { level, at, held } of a value (several entities for the tyres: the oldest date, none if one has none), or null when
// the option is off. level: recent, old (over freshness_max_age hours, or kept by the integration), undated, off.
export function rnFreshness(card, key, ids, r = card._r) {
  if (card._config?.freshness !== true || !r || RN_FRESH_KEYS.indexOf(key) < 0) return null;
  var list = [].concat(ids).filter((id) => card._avail(id));
  if (!list.length) return { level: 'off', at: null, held: false };
  var all = list.map((id) => rnFreshOne(card, r, key, id));
  var held = all.some((x) => x.held);
  var at = all.some((x) => x.at == null) ? null : Math.min(...all.map((x) => x.at));
  var hours = Number(card._config.freshness_max_age);
  if (!(hours > 0)) hours = RN_FRESH_MAX_AGE;
  var old = held || (at != null && Date.now() - at > hours * 3600000);
  return { level: old ? 'old' : at == null ? 'undated' : 'recent', at, held };
}

export function rnFreshText(card, f) {
  if (f.level === 'off') return card._t('fresh_off');
  if (f.level === 'undated') return card._t('fresh_undated');
  if (f.at == null) return card._t('fresh_last_undated');
  var t = card._relative(new Date(f.at));
  return f.level === 'old' ? card._t('fresh_last', { t }) : t;
}

export var RN_FRESH_ICONS = { recent: 'mdi:clock-check-outline', old: 'mdi:history', undated: 'mdi:clock-outline', off: 'mdi:cloud-off-outline' };
// The line under a value; its tooltip says recent or old, with the exact date.
export function rnFreshHtml(card, f, cls = '') {
  if (!f) return '';
  var text = rnFreshText(card, f), title = text;
  if (f.at != null) {
    var date = new Date(f.at).toLocaleString(card._intl(), { dateStyle: 'medium', timeStyle: 'short', timeZone: card._hass.config?.time_zone });
    title = `${card._t(f.level === 'old' ? 'fresh_old' : 'fresh_recent')} · ${date}`;
  }
  return `<span class="${cls}age ${f.level}" title="${rnEsc(title)}"><ha-icon icon="${RN_FRESH_ICONS[f.level]}"></ha-icon><span>${rnEsc(text)}</span></span>`;
}

// The ages shown, for the render signature: an attribute or the clock alone can change them.
export function rnFreshSig(card, r) {
  if (card._config?.freshness !== true) return '';
  var e = r.ent;
  return RN_FRESH_KEYS.map((key) => {
    var f = rnFreshness(card, key, key === 'fuel' ? [e.fuel_quantity, e.fuel_level].find((id) => card._avail(id)) : key === 'tyres' ? e.tyres || [] : e[key], r);
    return `${f.level}:${f.at}:${rnFreshText(card, f)}`;
  }).join('|');
}

export var RN_FRESH_STYLE =
  '.age { display: flex; align-items: flex-start; gap: 3px; min-width: 0; font-size: 11px; line-height: 14px; color: var(--secondary-text-color); }' +
  '.age > span { min-width: 0; overflow-wrap: break-word; }' +
  '.age ha-icon, .tile.warn .age ha-icon { --mdc-icon-size: 13px; width: 13px; height: 14px; flex: none; color: inherit; }' +
  '.when.age { justify-content: flex-end; }' +
  '@container (max-width: 360px) { .row .when.age { justify-content: flex-start; } }';
