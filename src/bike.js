// ── E-bike profile ───────────────────────────────────────────────────────────
// A bike shown by the same cards as a car: found from its integration (or `profile: bike` for any other device), with
// its own roles, and its own sections in the body (service, alarm, range by mode, rides).
import { rnBikeDrawing } from "./bike-scene.js";
import { RN_KM_PER_MILE, RN_MINUTES, RN_ROLES, rnDc, rnPlatformOf } from "./entity-discovery.js";
import { rnEsc } from "./i18n-helpers.js";

export var RN_BIKE_PLATFORMS = ['cowboy', 'stromer', 'specialized_turbo', 'ha_bosch_ebike', 'mysmartbike'];

export function rnIsBike(hass, deviceId, config) {
  if (config?.profile === 'bike' || config?.profile === 'car') return config.profile === 'bike';
  return RN_BIKE_PLATFORMS.indexOf(rnPlatformOf(hass, deviceId)) >= 0;
}

export var RN_BIKE_ROLES = {
  battery_level: { domain: 'sensor', keys: ['battery_state_of_charge', 'battery_soc', 'state_of_charge', 'battery_charge_percent', 'battery_level', 'battery'],
    id: /(state_of_charge|battery_soc|battery_level|remaining_battery)$/, test: (s) => s.attributes.device_class === 'battery' && !/(health|pcb|cycle)/.test(s.entity_id) },
  battery_autonomy: { domain: 'sensor', keys: ['remaining_range', 'estimated_range_current', 'range_short', 'range'], id: /(remaining_range|estimated_range_current|_range)$/ },
  mileage: { domain: 'sensor', keys: ['total_distance', 'odometer', 'odometry', 'lifetime_distance', 'mileage'], id: /(total_distance|odometer|odometry|mileage)$/,
    test: (s) => s.attributes.device_class === 'distance' && s.attributes.state_class === 'total_increasing' },
  // Not every speed sensor: Cowboy's "displayed speed" is the bike's speed limit.
  speed: { domain: 'sensor', keys: ['bike_speed', 'speed', 'current_speed'], id: /(bike_speed|current_speed)$/ },
  moving: RN_ROLES.moving,
  assist: { domain: 'sensor', keys: ['assist_level', 'assistance_level', 'last_ride_mode'], id: /(assist_level|assistance_level)$/ },
  location: RN_ROLES.location,
  lock: RN_ROLES.lock,
  // Stromer: on = locked, the other way round from a lock binary sensor.
  lock_flag: { domain: 'binary_sensor', keys: ['lock_flag'] },
  lock_status: { domain: 'binary_sensor', keys: ['lock_status'], test: rnDc('lock') },
  charging: RN_ROLES.charging,
  charging_remaining_time: { domain: 'sensor', keys: ['charging_remaining_time', 'time_remaining_100'] },
  theft: { domain: 'binary_sensor', keys: ['stolen', 'theft_flag', 'theft_reported'], id: /(_stolen|_theft)$/ },
  crash: { domain: 'binary_sensor', keys: ['crashed'], id: /_crashed$/ },
  alarm: { domain: 'alarm_control_panel', keys: ['alarm'], test: () => true },
  service_distance: { domain: 'sensor', keys: ['service_due_in_km'] },
  service_days: { domain: 'sensor', keys: ['service_due_in_days'] },
  trip_distance: { domain: 'sensor', keys: ['last_trip_distance', 'trip_distance'], id: /trip_distance$/ },
  trip_time: { domain: 'sensor', keys: ['last_trip_duration', 'trip_time'], id: /trip_(duration|time)$/ },
  trip_end: { domain: 'sensor', keys: ['last_trip_ended_at'] },
};
export var RN_BIKE_MODE_KEYS = ['reachable_range', 'range_short', 'range_long'];
// The device's own controls worth a button: its lock and its light (not the imports, exports and resets).
export var RN_BIKE_CONTROLS = { switch: ['lock', 'light'], lock: null, light: null };

// The entities only a bike has, beside its roles.
export function rnBikeLists(list) {
  var domain = (e) => e.entity_id.split('.')[0];
  return {
    modes: list.filter((e) => domain(e) === 'sensor' && RN_BIKE_MODE_KEYS.indexOf(e.translation_key) >= 0).map((e) => e.entity_id),
    buttons: list.filter((e) => {
      var keys = RN_BIKE_CONTROLS[domain(e)];
      return keys !== undefined && (keys === null || keys.indexOf(e.translation_key) >= 0);
    }).map((e) => e.entity_id),
    tyres: [],
    doors: [],
  };
}

// Low: the range under low_range (15 km by default for a bike), else 15 % of battery.
export function rnBikeLow(card, ent) {
  var own = card._ownLowRange;
  var low = own == null ? 15 : Number(own) || 0;
  if (!low) return false;
  var range = card._num(ent.battery_autonomy);
  if (range != null) {
    var unit = String(card._st(ent.battery_autonomy).attributes.unit_of_measurement || '').toLowerCase();
    return range < (unit === 'mi' ? low / RN_KM_PER_MILE : low);
  }
  var pct = card._num(ent.battery_level);
  return pct != null && pct <= 15;
}

// What the drawings show.
export function rnBikeLook(card, ent) {
  var on = (id) => card._val(id) === 'on';
  var lock = card._lockState(ent);
  var state = on(ent.theft) || on(ent.crash) ? 'alarm' : card._driving(ent) ? 'ride' : rnBikeLow(card, ent) ? 'low' : lock && !lock.unlocked ? 'lock' : 'park';
  return { state: state, level: (card._num(ent.battery_level) ?? 70) / 100 };
}

export function rnBikeDrawn(card, ent, night, name) {
  return `<div class="image">${rnBikeDrawing({ uid: card._uid, night: night, label: rnEsc(name), ...rnBikeLook(card, ent) })}</div>`;
}

// "Tour · 21 km/h" while riding; the place at rest.
export function rnBikeText(card, ent, riding) {
  if (!riding) return card._avail(ent.location) ? card._fmtState(ent.location) : '';
  return [card._avail(ent.assist) ? card._fmtState(ent.assist) : '', card._num(ent.speed) != null ? card._withUnit(ent.speed) : ''].filter(Boolean).join(' · ');
}

// ── Sections ──
function bkRow(id, icon, tone, title, sub, badge) {
  return `<div class="row bk-row"${id ? ` data-more="${rnEsc(id)}" role="button" tabindex="0"` : ''}><ha-icon class="${tone}" icon="${icon}"></ha-icon>` +
    `<div class="row-text"><span class="val">${rnEsc(title)}</span>${sub ? `<span class="lbl">${rnEsc(sub)}</span>` : ''}</div>` +
    `${badge ? `<span class="bk-badge ${badge[1]}">${rnEsc(badge[0])}</span>` : ''}</div>`;
}

function bkFold(card, key, title, sub, body) {
  var how = card._config[key] || 'folded';
  if (how === 'none' || !body) return '';
  var open = card._bikeFolds?.[key] ?? how === 'open';
  return `<div class="bk-sec"><div class="bk-fold" data-fold="${key}" role="button" tabindex="0" aria-expanded="${open}"><span class="plan-title">${rnEsc(title)}</span>` +
    `<span class="when">${rnEsc(sub)}</span><ha-icon class="chev lease-chev${open ? '' : ' closed'}" icon="mdi:chevron-down"></ha-icon></div>${open ? body : ''}</div>`;
}

function bkUnit(card, n, unit, digits) {
  return `${card._fmtNum(n, digits)} ${unit || 'km'}`;
}

function bkService(card, ent) {
  var km = card._num(ent.service_distance);
  var days = card._num(ent.service_days);
  if (km == null && days == null) return '';
  var due = (km != null && km <= 0) || (days != null && days <= 0);
  var soon = due || (km != null && km <= 100) || (days != null && days <= 14);
  var left = [km != null ? card._withUnit(ent.service_distance) : '', days != null ? new Intl.NumberFormat(card._intl(), { style: 'unit', unit: 'day', unitDisplay: 'long' }).format(Math.round(days)) : ''].filter(Boolean).join(' · ');
  return bkRow(km != null ? ent.service_distance : ent.service_days, 'mdi:wrench-clock', due ? 'err' : soon ? 'warn' : '', card._t(due ? 'bike_service_due' : 'bike_service'), due ? '' : card._t('bike_left', { t: left }));
}

function bkAlarm(card, ent) {
  if (!card._avail(ent.alarm)) return '';
  var on = /^(on|armed_\w+|arming|pending|triggered)$/.test(card._val(ent.alarm));
  var at = new Date(card._st(ent.alarm).last_changed || '');
  var since = Number.isNaN(at.getTime()) ? '' : card._t('bike_since', { t: at.toLocaleString(card._intl(), at.toDateString() === new Date().toDateString() ? { hour: 'numeric', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) });
  return bkRow(ent.alarm, on ? 'mdi:shield-check' : 'mdi:shield-off-outline', on ? 'ok' : '', card._t(on ? 'bike_alarm_on' : 'bike_alarm_off'), since);
}

// [{ id, name, v, unit }], the shortest range first: `modes` of the options, else those of the integration.
export function rnBikeModes(card, ent) {
  var own = Array.isArray(card._config.modes) ? card._config.modes : null;
  var list = own ? own.map((m) => (typeof m === 'string' ? { entity: m } : m || {})) : (ent.modes || []).map((id) => ({ entity: id }));
  return list.filter((m) => card._num(m.entity) != null).map((m) => {
    var a = card._st(m.entity).attributes;
    return { id: m.entity, name: String(m.name || a.assist_mode || card._entityLabel(m.entity, card._bikeName)), v: card._num(m.entity), unit: a.unit_of_measurement || 'km' };
  }).sort((a, b) => a.v - b.v);
}

// Can the bike go there and back? A distance in the unit of the ranges.
function bkDestination(card, dest, modes, range) {
  var d = Number(dest?.distance);
  if (!(d > 0) || (!modes.length && range == null)) return '';
  var short = modes.filter((m) => m.v < d);
  var badge = !modes.length ? (range >= d ? ['bike_ok', 'ok'] : ['bike_far', 'err']) : !short.length ? ['bike_every', 'ok'] : short.length === modes.length ? ['bike_far', 'err'] : ['bike_not', 'warn'];
  return bkRow(null, dest.icon || 'mdi:map-marker', badge[1], String(dest.name || ''), card._t('bike_return', { d: bkUnit(card, d, modes[0]?.unit, 1) }), [card._t(badge[0], { m: short.map((m) => m.name).join(', ') }), badge[1]]);
}

function bkRanges(card, ent) {
  var modes = rnBikeModes(card, ent);
  var dests = (Array.isArray(card._config.destinations) ? card._config.destinations : []).map((d) => bkDestination(card, d, modes, card._num(ent.battery_autonomy))).join('');
  if (!modes.length && !dests) return '';
  var top = modes.at(-1);
  var now = card._avail(ent.assist) ? card._val(ent.assist).toLowerCase() : null;
  var rows = modes.map((m) => `<div class="bk-mode${now === m.name.toLowerCase() ? ' on' : ''}" data-more="${rnEsc(m.id)}" role="button" tabindex="0"><span>${rnEsc(m.name)}</span>` +
    `${card._bar(top.v ? m.v / top.v * 100 : 0, 'var(--rn-accent)')}<b>${rnEsc(bkUnit(card, m.v, m.unit))}</b></div>`).join('');
  var sub = modes.length > 1 ? card._t('bike_between', { a: card._fmtNum(modes[0].v), b: bkUnit(card, top.v, top.unit) }) : top ? bkUnit(card, top.v, top.unit) : '';
  return bkFold(card, 'range_modes', card._t(modes.length ? 'bike_modes' : 'battery_autonomy'), sub, `<div class="bk-list">${rows}${dests}</div>`);
}

// The distance of each of the last seven days, from the daily statistics of the mileage (asked again after 30 min).
function bkWeek(card, ent) {
  var id = ent.mileage;
  if (!id || !card._hass.callWS) return null;
  var from = new Date();
  from.setHours(0, 0, 0, 0);
  from.setDate(from.getDate() - 6);
  var key = `${id}|${from.getTime()}`;
  var hit = card._bikeWeek;
  if ((!hit || hit.key !== key || Date.now() - hit.at > 1800000) && card._bikeAsking !== key) {
    card._bikeAsking = key;
    var unit = card._st(id)?.attributes.unit_of_measurement;
    card._hass.callWS({ type: 'recorder/statistics_during_period', start_time: from.toISOString(), statistic_ids: [id], period: 'day', types: ['change'], ...(unit ? { units: { distance: unit } } : {}) })
      .then((res) => res?.[id] || [], () => [])
      .then((rows) => {
        var days = new Array(7).fill(0);
        rows.forEach((row) => {
          var at = new Date(row.start);
          at.setHours(0, 0, 0, 0);
          var i = Math.round((at.getTime() - from.getTime()) / 86400000);
          if (i >= 0 && i < 7) days[i] = Math.max(0, Number(row.change) || 0);
        });
        card._bikeWeek = { key: key, at: Date.now(), from: from, days: rows.length ? days : null };
        card._bikeAsking = null;
        card._update();
      });
  }
  return hit?.key === key && hit.days ? hit : null;
}

function bkLast(card, ent) {
  var km = card._num(ent.trip_distance);
  if (!km) return '';
  var time = card._num(ent.trip_time);
  var min = time == null ? null : time * (RN_MINUTES[String(card._st(ent.trip_time).attributes.unit_of_measurement || 'min').toLowerCase()] || 1);
  var unit = card._st(ent.trip_distance).attributes.unit_of_measurement || 'km';
  var end = card._avail(ent.trip_end) ? new Date(card._val(ent.trip_end)) : null;
  var sub = [min ? card._duration(min) : '', min >= 1 ? `${card._fmtNum(km / min * 60, 1)} ${unit === 'mi' ? 'mph' : 'km/h'}` : '', end && !Number.isNaN(end.getTime()) ? card._relative(end) : ''].filter(Boolean).join(' · ');
  return bkRow(ent.trip_distance, 'mdi:map-marker-path', '', `${card._t('bike_last')} · ${bkUnit(card, km, unit, 1)}`, sub);
}

function bkRides(card, ent) {
  if (card._config.rides === 'none') return '';
  var week = bkWeek(card, ent);
  var last = bkLast(card, ent);
  if (!week && !last) return '';
  var unit = card._st(ent.mileage)?.attributes.unit_of_measurement || 'km';
  var bars = '';
  if (week) {
    var top = Math.max(...week.days, 1);
    bars = `<div class="bk-week">${week.days.map((v, i) => {
      var day = new Date(week.from);
      day.setDate(day.getDate() + i);
      return `<div title="${rnEsc(`${day.toLocaleDateString(card._intl(), { weekday: 'long' })} · ${bkUnit(card, v, unit, 1)}`)}"><span class="lbl">${v ? rnEsc(card._fmtNum(v, v < 10 ? 1 : 0)) : ''}</span><i style="height:${Math.max(2, v / top * 44).toFixed(0)}px"${v ? '' : ' class="none"'}></i><span class="lbl">${rnEsc(day.toLocaleDateString(card._intl(), { weekday: 'narrow' }))}</span></div>`;
    }).join('')}</div>`;
  }
  return bkFold(card, 'rides', card._t('bike_rides'), week ? card._t('bike_week', { d: bkUnit(card, week.days.reduce((a, b) => a + b, 0), unit, 1) }) : '', bars + last);
}

// Under the tiles: what needs a look first, then the two folded sections.
export function rnBikeBody(card, ent, deviceName) {
  card._bikeName = deviceName;
  return bkService(card, ent) + bkAlarm(card, ent) + bkRanges(card, ent) + bkRides(card, ent);
}

// The time-dependent and folded parts, for the render signature.
export function rnBikeSig(card) {
  return `${JSON.stringify(card._bikeFolds || {})}|${card._bikeWeek?.key}|${card._bikeWeek?.at}`;
}

export var RN_BIKE_STYLE =
  '.bk-big { width: min(100%, 330px); max-height: 180px; display: block; }' +
  // The mini card's title reaches over them.
  'ha-card.mini .bk-moon { display: none; }' +
  '.bk-row > ha-icon { color: var(--rn-accent); } .bk-row > ha-icon.ok { color: var(--success-color, #43a047); }' +
  ' .bk-row > ha-icon.warn { color: var(--warning-color, #ffa600); } .bk-row > ha-icon.err { color: var(--error-color, #db4437); }' +
  '.bk-row:not([data-more]) { cursor: default; }' +
  '.bk-row .val, .bk-row .lbl { white-space: normal; }' +
  '.bk-badge { --c: var(--success-color, #43a047); flex: none; max-width: 45%; font-size: 11px; font-weight: 500; padding: 2px 8px; border-radius: 12px; text-align: center;' +
    ' background: color-mix(in srgb, var(--c) 15%, transparent); color: color-mix(in srgb, var(--c) 60%, var(--primary-text-color)); }' +
  '.bk-badge.warn { --c: var(--warning-color, #ffa600); } .bk-badge.err { --c: var(--error-color, #db4437); }' +
  '.bk-sec { display: flex; flex-direction: column; gap: 8px; }' +
  '.bk-fold { display: flex; align-items: center; gap: 6px; cursor: pointer; padding: 2px; border-radius: 6px; } .bk-fold .when { flex: 0 1 auto; }' +
  '.bk-fold:focus-visible { outline: 2px solid var(--rn-accent); }' +
  '.bk-list { display: flex; flex-direction: column; gap: 6px; }' +
  '.bk-mode { display: grid; grid-template-columns: minmax(48px, 24%) minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 2px; font-size: 13px; cursor: pointer; }' +
  '.bk-mode > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--secondary-text-color); } .bk-mode.on > span { color: var(--primary-text-color); font-weight: 500; }' +
  '.bk-mode b { font-weight: 500; min-width: 48px; text-align: right; }' +
  '.bk-week { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; align-items: end; padding: 8px 10px; border-radius: 10px; background: var(--secondary-background-color, rgba(128,128,128,0.1)); }' +
  '.bk-week > div { display: flex; flex-direction: column; align-items: center; gap: 3px; min-width: 0; }' +
  '.bk-week i { width: 100%; max-width: 22px; border-radius: 4px 4px 2px 2px; background: var(--rn-accent); } .bk-week i.none { opacity: .3; }' +
  '.vc-wind { animation: vc-wind 1.2s linear infinite; } .vc-waves { animation: vc-blink 1s ease-in-out infinite; }' +
  '@keyframes vc-wind { from { translate: 10px 0; opacity: 0; } 40% { opacity: 1; } to { translate: -14px 0; opacity: 0; } }' +
  '@media (prefers-reduced-motion: reduce) { .vc-wind, .vc-waves { animation: none !important; } }';
