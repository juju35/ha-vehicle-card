// The charge limit of a car (target SOC): a slider on a battery bar, for the `number` entity of the limit, in %. Letting
// go of it asks first, then it is sent. What is being chosen is kept on the card in `_limit`: {id, value, stage, error},
// the stages being drag, ask, busy, sent. The same as in ha-vehicle-panel (limit.js).
import { rnEsc } from "./entity-discovery.js";

// The entity, its value (null while away), lowest, highest and step; null without a limit in %.
export function rnChargeLimit(st, id) {
  if (!st || String(id).split('.')[0] !== 'number') return null;
  var a = st.attributes || {};
  var min = Number(a.min ?? 0), max = Number(a.max ?? 100);
  // A limit in kW or amperes has no place on the bar.
  if (a.unit_of_measurement !== '%' || !(min >= 0 && max <= 100 && min < max)) return null;
  var n = Number(st.state);
  return { id, value: st.state === '' || !Number.isFinite(n) ? null : n, min, max, step: Number(a.step) > 0 ? Number(a.step) : 1 };
}

export var RN_LIMIT_STYLE =
  '.limit { display: flex; flex-direction: column; gap: 2px; padding: 10px; border-radius: 10px; font-size: 12px; color: var(--secondary-text-color);' +
    ' background: var(--secondary-background-color, rgba(128,128,128,0.1)); }' +
  '.limit-head { display: flex; align-items: baseline; gap: 8px; }' +
  '.limit-head span { flex: 1; min-width: 0; font-size: 13px; } .limit-head b { font-weight: 500; color: var(--primary-text-color); }' +
  '.limit-track { position: relative; height: 32px; }' +
  '.limit-track .bar { position: absolute; left: 0; right: 0; top: 13px; background: color-mix(in srgb, var(--secondary-text-color) 18%, transparent); }' +
  // The thumb is centred on its value, over the scale of the bar.
  '.limit input { -webkit-appearance: none; appearance: none; position: absolute; top: 0; height: 32px; margin: 0; padding: 0; background: none; cursor: pointer; touch-action: pan-y;' +
    ' left: calc(var(--lo) * 1% - 11px); width: calc((var(--hi) - var(--lo)) * 1% + 22px); }' +
  '.limit input::-webkit-slider-runnable-track { background: none; }' +
  '.limit input::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 22px; height: 22px; box-sizing: border-box; border-radius: 50%; background: #fff; border: 2px solid var(--primary-color); box-shadow: 0 1px 4px rgba(0,0,0,.3); }' +
  '.limit input::-moz-range-track { background: none; }' +
  '.limit input::-moz-range-thumb { width: 22px; height: 22px; box-sizing: border-box; border-radius: 50%; background: #fff; border: 2px solid var(--primary-color); box-shadow: 0 1px 4px rgba(0,0,0,.3); }' +
  '.limit input:focus { outline: none; } .limit input:focus-visible::-webkit-slider-thumb { outline: 3px solid color-mix(in srgb, var(--primary-color) 45%, transparent); }' +
  '.limit input:focus-visible::-moz-range-thumb { outline: 3px solid color-mix(in srgb, var(--primary-color) 45%, transparent); }' +
  '.limit input:disabled { opacity: .6; cursor: default; }' +
  '.limit-ask { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px; padding-top: 4px; font-size: 13px; color: var(--primary-text-color); }' +
  '.limit-ask > span { flex: 1 1 auto; } .limit-ask .btn { flex: none; min-height: 36px; padding: 0 14px; } .limit-ask .err { flex-basis: 100%; color: var(--error-color, #db4437); }';

// The block of the card. card: what draws it (its texts, numbers, bar and `_limit`); pct: the battery's level.
export function rnLimitHtml(card, st, id, pct, name) {
  var limit = rnChargeLimit(st, id);
  if (!limit) return '';
  var t = (k, vars) => rnEsc(card._t(k, vars)), n = (x) => card._fmtNum(x, 1);
  var chosen = card._limit;
  // The value being chosen or just sent, until the car says so itself.
  if (chosen?.id !== id || (chosen.stage === 'sent' && chosen.value === limit.value)) chosen = null;
  var shown = chosen ? chosen.value : limit.value;
  var told = shown == null ? '—' : `${n(shown)} %`;
  var slider = limit.value == null ? '' :
    `<input type="range" data-limit="${rnEsc(id)}" min="${limit.min}" max="${limit.max}" step="${limit.step}" value="${shown}" style="--lo:${limit.min};--hi:${limit.max}"` +
    ` aria-label="${rnEsc(`${name ? `${name} · ` : ''}${card._t('charge_limit')}`)}" aria-valuetext="${rnEsc(told)}"${chosen?.stage === 'busy' ? ' disabled' : ''}>`;
  var ask = chosen && (chosen.stage === 'ask' || chosen.stage === 'busy')
    ? `<div class="limit-ask" role="group" aria-live="polite"><span>${t('ask_limit', { a: n(limit.value ?? 0), b: n(chosen.value) })}</span>` +
      `<button class="btn" data-limit-act="cancel"><span>${t('limit_cancel')}</span></button><button class="btn armed" data-limit-act="set"><span>${t('limit_set')}</span></button>` +
      (chosen.error ? `<div class="err">${t('call_failed', { e: chosen.error })}</div>` : '') + '</div>'
    : '';
  var note = chosen?.stage === 'sent' ? t('limit_sent') : t('limit_range', { a: n(limit.min), b: n(limit.max) });
  return `<div class="limit" data-tile="charge-limit"><div class="limit-head"><span>${t('charge_limit')} <b data-limit-value>${rnEsc(told)}</b></span>${note}</div>` +
    `<div class="limit-track">${card._bar(pct ?? 0, pct == null ? 'transparent' : 'var(--success-color, #43a047)')}${slider}</div>${ask}</div>`;
}
