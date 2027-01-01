// ── What the car says of itself: tyres, oil, fluids, battery ──
// A car of OnStar2MQTT gives its own verdict with each value ("status_color": GREEN, YELLOW or RED), and TRUE or FALSE for
// its fluids. Nothing is guessed: a value with neither says itself, without a colour.
import { rnBar, rnTyrePos } from "./entity-discovery.js";
import { rnEsc } from "./i18n-helpers.js";
import { RN_ERR, RN_OK, RN_WARN, rnInk } from "./lease-tracking.js";
import { RN_PLACES, rnOpenPlan } from "./openings.js";

/** The car's own verdict on a value: "ok", "warn", "crit", or null when it gives none. */
export const rnVerdict = (s) => {
  const c = String(s?.attributes?.status_color || s?.attributes?.message || "").toLowerCase();
  return { green: "ok", yellow: "warn", amber: "warn", orange: "warn", red: "crit" }[c] || null;
};

/** A tyre: "crit" or "warn" when the car says so, "warn" under low_tyre_pressure (bar), else null. */
export const rnTyreLevel = (s, low) => {
  const said = rnVerdict(s);
  if (said === "crit" || said === "warn") return said;
  return low > 0 && s.state !== "" && rnBar(Number(s.state), s.attributes.unit_of_measurement) < low ? "warn" : null;
};

// tyre_unit: the pressures in another unit than their sensors'; [value, unit, decimals].
export const RN_TYRE_UNITS = { bar: [1, "bar", 1], psi: [0.0689476, "psi", 0], kpa: [0.01, "kPa", 0] };
export const rnPressure = (s, unit) => {
  const to = RN_TYRE_UNITS[String(unit || "").toLowerCase()];
  const own = s.attributes.unit_of_measurement || "";
  const n = Number(s.state);
  return to ? [rnBar(n, own) / to[0], to[1], to[2]] : [n, own, 1];
};

/** The place of a tyre (index): the one it is set for in `entities`, else what its name tells. */
export const rnTyreAt = (card, id) => {
  const over = card._config.entities || {};
  const k = ["tyre_front_left", "tyre_front_right", "tyre_rear_left", "tyre_rear_right"].findIndex((key) => over[key] === id);
  return k >= 0 ? k : rnTyrePos(card._hass.entities?.[id], id);
};

/** tyre_diagram: the four pressures around the car seen from above, its front to the right, with what is open. */
export const rnTyrePlan = (card, tyres, openings, locked) => {
  const at = {};
  for (const id of tyres) at[RN_PLACES[rnTyreAt(card, id)]] ??= id;
  const levels = {};
  const cell = (k) => {
    const id = at[k];
    if (!id) return "<span></span>";
    const s = card._st(id);
    const there = card._avail(id);
    const [n, unit, digits] = rnPressure(s, card._config.tyre_unit);
    levels[k] = there ? rnTyreLevel(s, Number(card._config.low_tyre_pressure) || 0) : null;
    return `<div class="tp ${levels[k] || ""}" data-more="${rnEsc(id)}" data-tile="tyres" role="button" tabindex="0"><span>${rnEsc(card._t(`at_${k}`))}</span><b>${there ? `${rnEsc(card._fmtNum(n, digits))} <small>${rnEsc(unit)}</small>` : "—"}</b></div>`;
  };
  // The car looks to the right: its left side is the upper one
  const [rl, fl, rr, fr] = ["rl", "fl", "rr", "fr"].map(cell);
  return `<div class="carplan-box tyred">${rl}${fl}${rnOpenPlan(openings, locked, card._t("tyres"), levels)}${rr}${fr}</div>`;
};

const RN_DIAG = [["oil_life", "mdi:oil"], ["brake_fluid", "mdi:car-brake-fluid-level"], ["washer_fluid", "mdi:wiper-wash"], ["car_battery", "mdi:car-battery"]];

/** The diagnostics a car gives: [{ key, id, icon, level, text }]; level is "ok", "warn", "crit" or "" (not told). */
export const rnDiagnostics = (card, ent) =>
  RN_DIAG.filter(([key]) => card._shown(ent[key])).map(([key, icon]) => {
    const id = ent[key];
    const s = card._st(id);
    const v = String(s.state).toLowerCase();
    if (!card._avail(id)) return { key, id, icon, level: "", text: "—" };
    const said = rnVerdict(s);
    if (v === "true" || v === "on") return { key, id, icon, level: said === "crit" ? "crit" : "warn", text: card._t("diag_low") };
    if (v === "false" || v === "off") return { key, id, icon, level: said || "ok", text: card._t(said && said !== "ok" ? "diag_check" : "diag_ok") };
    if (v !== "" && Number.isFinite(Number(v))) return { key, id, icon, level: said || "", text: card._withUnit(id, 0) };
    if (["good", "ok", "okay", "nominal", "normal"].includes(v)) return { key, id, icon, level: said || "ok", text: card._t("diag_ok") };
    return { key, id, icon, level: said || "", text: said && said !== "ok" ? card._t("diag_check") : card._fmtState(id) };
  });

export const rnDiagnosticsHtml = (card, ent) => {
  const list = card._config.show_diagnostics === false ? [] : rnDiagnostics(card, ent);
  if (!list.length) return "";
  return `<div class="diag">${list.map((d) => `<div class="dg ${d.level}" data-more="${rnEsc(d.id)}" role="button" tabindex="0"><ha-icon icon="${d.icon}"></ha-icon><span class="lbl">${rnEsc(card._t(`en_${d.key}`))}</span><b>${rnEsc(d.text)}</b></div>`).join("")}</div>`;
};

export const RN_DIAG_STYLE =
  ".diag { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 2px 14px; padding: 8px 10px; border-radius: 10px; background: var(--secondary-background-color, rgba(128,128,128,0.1)); }" +
  ".dg { display: flex; align-items: center; gap: 6px; min-width: 0; min-height: 26px; cursor: pointer; font-size: 12px; }" +
  ".dg ha-icon { --mdc-icon-size: 18px; flex: none; color: var(--secondary-text-color); } .dg .lbl { flex: 1 1 auto; min-width: 0; font-size: 12px; } .dg b { flex: none; font-weight: 500; }" +
  `.dg.ok ha-icon { color: ${rnInk(RN_OK)}; } .dg.warn :is(ha-icon, b) { color: ${rnInk(RN_WARN)}; } .dg.crit :is(ha-icon, b) { color: ${rnInk(RN_ERR)}; }` +
  ".carplan-box.tyred { display: grid; grid-template-columns: 1fr 1fr; gap: 0 12px; } .tyred .carplan { grid-column: 1 / -1; height: 84px; }" +
  ".tp { display: flex; align-items: baseline; justify-content: center; flex-wrap: wrap; gap: 0 6px; cursor: pointer; font-size: 11px; color: var(--secondary-text-color); min-width: 0; text-align: center; }" +
  `.tp b { font-size: 15px; font-weight: 500; color: var(--primary-text-color); white-space: nowrap; } .tp small { font-size: 11px; font-weight: 400; } .tp.warn b { color: ${rnInk(RN_WARN)}; } .tp.crit b { color: ${rnInk(RN_ERR)}; }`;
