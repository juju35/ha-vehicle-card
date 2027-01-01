// ── Doors, windows, boot, bonnet, sunroof and alarm ──
// Found among the car's own entities by their translation key, else their entity ID, in any order of the words:
// "window_front_left" (Volvo), "driver_door_status" (Renault), "vehicle_cabin_door_row2_passenger_isopen" (BMW)…
// The same in ha-vehicle-card (openings.js, prefix rn) and ha-vehicle-panel (openings.js, prefix vp).
import { rnEsc } from "./i18n-helpers.js";

// Tesla's short names: front or rear, driver or passenger; its two boots are covers
const RN_TESLA_OPENINGS = {
  vehicle_state_df: ["door", "front", "driver"], vehicle_state_pf: ["door", "front", "passenger"], vehicle_state_dr: ["door", "rear", "driver"], vehicle_state_pr: ["door", "rear", "passenger"],
  vehicle_state_ft: ["bonnet"], vehicle_state_rt: ["boot"],
  vehicle_state_fd_window: ["window", "front", "driver"], vehicle_state_fp_window: ["window", "front", "passenger"], vehicle_state_rd_window: ["window", "rear", "driver"], vehicle_state_rp_window: ["window", "rear", "passenger"],
};
// Where the driver sits on the right: "driver" is then the right side
const RN_DRIVER_RIGHT = ["AU", "BD", "CY", "GB", "HK", "ID", "IE", "IN", "JP", "KE", "LK", "MT", "MY", "NZ", "PK", "SG", "TH", "ZA"];
// Named after a door or a window, but not whether it is open
const RN_NOT_OPENING = /lock|verrou|heat|chauff|defrost|degivr|child|warning|windshield|windscreen|fuel|tank|charg|shade|position|count/;
const RN_OPEN_STATES = { on: true, open: true, intermediate: true, open_tilt: true, intermediate_tilt: true, tilted: true, off: false, closed: false };
export const RN_PLACES = ["fl", "fr", "rl", "rr"];

/** What a name tells: ["door" | "window", "fl" | "fr" | "rl" | "rr"], ["boot"], ["bonnet"], ["sunroof"], or null. */
const rnOpeningPlace = (name, driverRight) => {
  if (!name || RN_NOT_OPENING.test(name)) return null;
  const tesla = RN_TESLA_OPENINGS[name];
  if (tesla?.length === 1) return tesla;
  const window = /window|vitre|fenetre/.test(name);
  if (/sunroof|toit_ouvrant/.test(name)) return ["sunroof"];
  if (/(^|_)(hood|bonnet|capot)(_|$)/.test(name)) return ["bonnet"];
  // The glass of a tailgate that opens alone is none of the four windows
  if (/trunk|(^|_)boot(_|$)|tailgate|hatch|coffre/.test(name)) return window ? null : ["boot"];
  const kind = tesla ? tesla[0] : window ? "window" : /door|porte(_|$)|portiere/.test(name) ? "door" : null;
  if (!kind) return null;
  const driver = tesla ? tesla[2] === "driver" : /driver|conducteur/.test(name);
  const passenger = tesla ? tesla[2] === "passenger" : /passenger|passager/.test(name);
  const rear = tesla ? tesla[1] === "rear" : /(^|_)(rear|back|row2|arriere)(_|$)/.test(name);
  const front = tesla ? tesla[1] === "front" : /(^|_)(front|row1|avant)(_|$)/.test(name) || (!rear && (driver || passenger));
  const left = /(^|_)(left|gauche)(_|$)/.test(name) || (driver && !driverRight) || (passenger && driverRight);
  const right = /(^|_)(right|droite?)(_|$)/.test(name) || (driver && driverRight) || (passenger && !driverRight);
  return front === rear || left === right ? null : [kind, (rear ? "r" : "f") + (left ? "l" : "r")];
};

/** The part of a car's alarm an entity tells: armed (its panel, or how it is armed) or ringing; null for any other. */
const rnAlarmPart = (e) => {
  if (e.entity_id.startsWith("alarm_control_panel.")) return "panel";
  const key = e.translation_key || "";
  if (/antitheft.*armstatus$/.test(key)) return "armed";
  return /antitheft.*alarm_ison$/.test(key) ? "ringing" : null;
};

/** Where an entity belongs (see rnOpeningPlace, or ["alarm", part]); null when it is none of these. */
export const rnOpeningOf = (hass, e) => {
  const alarm = rnAlarmPart(e);
  if (alarm) return ["alarm", alarm];
  const [domain, id] = e.entity_id.split(".");
  const s = hass.states?.[e.entity_id];
  if (!s) return null;
  const key = e.translation_key || "";
  if (RN_NOT_OPENING.test(key)) return null;
  if (domain === "cover") return RN_TESLA_OPENINGS[key]?.length === 1 ? RN_TESLA_OPENINGS[key] : null;
  if (domain === "binary_sensor") {
    if (!["door", "window", "opening", "garage_door", undefined].includes(s.attributes?.device_class)) return null;
  } else if (domain !== "sensor" || !(s.attributes?.options?.includes("closed") || (s.state !== "on" && s.state !== "off" && s.state in RN_OPEN_STATES))) return null;
  const right = RN_DRIVER_RIGHT.includes(hass.config?.country);
  return rnOpeningPlace(key, right) || rnOpeningPlace(id, right);
};

/**
 * The openings of a car among its registry entries: door and window ({ fl, fr, rl, rr }), boot, bonnet and sunroof, each
 * { id, open } (open null while unknown), and its alarm { id, state }: "on", "off" or "ringing".
 */
export const rnOpenings = (hass, entries) => {
  const out = { door: {}, window: {} };
  const alarm = {};
  for (const e of entries) {
    const place = rnOpeningOf(hass, e);
    if (!place) continue;
    const state = hass.states?.[e.entity_id]?.state;
    if (place[0] === "alarm") {
      alarm[place[1]] = { id: e.entity_id, state };
      continue;
    }
    const open = Object.hasOwn(RN_OPEN_STATES, state) ? RN_OPEN_STATES[state] : null;
    const [into, at] = place[1] ? [out[place[0]], place[1]] : [out, place[0]];
    // Several entities for one opening (the two parts of a tailgate): open when one is
    if (!into[at] || (into[at].open !== true && open != null)) into[at] = { id: e.entity_id, open };
  }
  const { panel, armed, ringing } = alarm;
  const known = (a) => a && !["unknown", "unavailable", "", undefined].includes(a.state);
  if (ringing?.state === "on" || panel?.state === "triggered") out.alarm = { id: (ringing?.state === "on" ? ringing : panel).id, state: "ringing" };
  else if (known(armed)) out.alarm = { id: armed.id, state: armed.state === "unarmed" ? "off" : "on" };
  else if (known(panel)) out.alarm = { id: panel.id, state: panel.state === "disarmed" ? "off" : "on" };
  return out;
};

/** What is open, in words: [{ kind, id, text }], the doors first, one line per kind. */
export const rnOpenList = (o, t) => {
  const list = [];
  for (const kind of ["door", "window"]) {
    const at = RN_PLACES.filter((k) => o[kind][k]?.open);
    if (at.length) list.push({ kind, id: o[kind][at[0]].id, text: t(`open_${kind}`, { p: at.map((k) => t(`at_${k}`)).join(", ") }) });
  }
  for (const kind of ["boot", "bonnet", "sunroof"]) if (o[kind]?.open) list.push({ kind, id: o[kind].id, text: t(`open_${kind}`) });
  return list;
};

/**
 * The car seen from above, its front to the right, with what is open in amber; `locked` is true, false or null. `tyres`
 * tells the tyres to look at: { fl, fr, rl, rr }, each "warn" or "crit".
 */
export const rnOpenPlan = (o, locked, label, tyres = {}) => {
  const on = (x) => (x?.open ? " open" : "");
  // One side (y mirrored for the right one): its two windows, the line between its doors, its doors when open
  const side = (s) => {
    const y = (v) => (s === "l" ? v : 120 - v);
    const door = (k, x, w) => (o.door[k]?.open ? `<path class="gap" d="M${x - w} ${y(28)}H${x}"/><path class="door" d="M${x} ${y(30)}L${x - 34} ${y(4)}L${x - 38} ${y(9)}L${x - 6} ${y(32)}Z"/>` : "");
    return (
      `<path class="glass${on(o.window[`r${s}`])}" d="M64 ${y(33)}H106V${y(40)}H62Z"/><path class="glass${on(o.window[`f${s}`])}" d="M110 ${y(33)}H166L158 ${y(40)}H110Z"/>` +
      `<path class="line" d="M108 ${y(28)}V${y(41)}M170 ${y(28)}V${y(38)}"/>${door(`r${s}`, 108, 46)}${door(`f${s}`, 170, 60)}`
    );
  };
  const wheels = [58, 180].flatMap((x) => [22, 90].map((y) => `<rect class="wheel ${tyres[(x > 100 ? "f" : "r") + (y < 60 ? "l" : "r")] || ""}" x="${x}" y="${y}" width="30" height="8" rx="3"/>`)).join("");
  const lock = locked == null ? "" : `<g class="lock${locked ? "" : " open"}" transform="translate(101 48)"><rect x="0" y="10" width="17" height="12" rx="2.4"/><path d="M3.5 10V6.5a5 5 0 0 1 10 0${locked ? "V10" : ""}"/></g>`;
  return (
    `<svg class="carplan" viewBox="0 0 260 120" role="img" aria-label="${rnEsc(label)}">${wheels}` +
    '<path class="body" d="M40 28H196C222 28 236 40 236 60S222 92 196 92H40C30 92 26 84 26 60S30 28 40 28Z"/>' +
    `${o.bonnet?.open ? '<path class="lid" d="M182 34H196C218 34 229 44 229 60S218 86 196 86H182C192 74 192 46 182 34Z"/>' : ""}${o.boot?.open ? '<path class="lid" d="M27 38L12 34C8 44 8 76 12 86L27 82C25 70 25 50 27 38Z"/>' : ""}` +
    '<path class="glass" d="M178 36C188 44 188 76 178 84L160 78V42Z"/><path class="glass" d="M44 38L58 43V77L44 82C38 74 38 46 44 38Z"/>' +
    `<rect class="roof${on(o.sunroof)}" x="60" y="43" width="98" height="34" rx="6"/>${side("l")}${side("r")}${lock}</svg>`
  );
};

export const RN_PLAN_STYLE = `
  .carplan-box { background:color-mix(in srgb, var(--primary-text-color, #212121) 6%, transparent); border-radius:12px; padding:8px; }
  .carplan { display:block; width:100%; height:112px; }
  .carplan .body { fill:color-mix(in srgb, var(--primary-text-color, #212121) 17%, var(--ha-card-background, var(--card-background-color, #fff))); stroke:color-mix(in srgb, var(--primary-text-color, #212121) 38%, var(--ha-card-background, var(--card-background-color, #fff))); stroke-width:1.2; }
  .carplan .roof { fill:color-mix(in srgb, var(--primary-text-color, #212121) 9%, var(--ha-card-background, var(--card-background-color, #fff))); stroke:color-mix(in srgb, var(--primary-text-color, #212121) 25%, var(--ha-card-background, var(--card-background-color, #fff))); }
  .carplan .wheel { fill:color-mix(in srgb, var(--primary-text-color, #212121) 78%, var(--ha-card-background, var(--card-background-color, #fff))); }
  .carplan .wheel.warn { fill:#f0a13a; } .carplan .wheel.crit { fill:#db4437; }
  .carplan .glass { fill:#3b4a5c; } .carplan .line { stroke:color-mix(in srgb, var(--primary-text-color, #212121) 38%, var(--ha-card-background, var(--card-background-color, #fff))); fill:none; }
  .carplan .glass.open, .carplan .roof.open, .carplan .door, .carplan .lid { fill:#f0a13a; } .carplan .door, .carplan .lid { stroke:#b86f10; stroke-width:1.2; stroke-linejoin:round; }
  .carplan .gap { stroke:#b86f10; stroke-width:2.6; fill:none; }
  .carplan .lock { --l:#23855a; fill:none; stroke:var(--l); stroke-width:2.2; } .carplan .lock.open { --l:#b86f10; } .carplan .lock rect { fill:var(--l); }
`;

export const RN_OPEN_ICONS = { door: "mdi:car-door", window: "mdi:car-door", boot: "mdi:car-back", bonnet: "mdi:car", sunroof: "mdi:car-select" };
