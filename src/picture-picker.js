// ── vehicle-picture-picker (visual editor) ───────────────────────────────────
// The picture of one vehicle: its integration's (the default), a car of the catalogue in one of its paints, or the user's
// own. Used by the editors of the vehicle, mini and map cards.
//   hass, lang, device: the vehicle's device
//   auto: address of the picture its integration gives, or null
//   value: { image } | { car, paint } | {} (the integration's)
// Fires "picture-changed" with the new value.
import { pickerDefine } from "./card-picker.js";
import { rnBrandHtml, rnBrandKey } from "./entity-discovery.js";
import { rnEsc, rnT } from "./i18n-helpers.js";
import { rnMorph } from "./illustrated-header.js";
import { RN_CATALOGUE, RN_CATALOGUE_REQUEST, rnCarFailed, rnCarFile, rnCarLabel, rnCarPicture, rnCatalogue, rnFold, rnPaint, rnSuggestCar } from "./catalogue.js";

export var RN_PICKER_PAGE = 24;
export var RN_PICKER_STYLE = `
  :host { display: block; }
  * { box-sizing: border-box; }
  .box { border: 1px solid var(--divider-color); border-radius: 14px; padding: 12px; display: flex; flex-direction: column; gap: 12px; color: var(--primary-text-color); font-size: 14px; line-height: 1.4; }
  .head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .shot { width: 140px; height: 68px; flex: none; display: grid; place-items: center; color: var(--secondary-text-color); --mdc-icon-size: 40px; }
  .shot img { width: 100%; height: 100%; object-fit: contain; }
  .who { flex: 1 1 130px; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .who b { font-size: 15px; font-weight: 500; overflow-wrap: anywhere; }
  .muted, .who span { font-size: 12.5px; color: var(--secondary-text-color); }
  button, .btn { font: inherit; color: inherit; cursor: pointer; }
  .btn { display: inline-flex; align-items: center; justify-content: center; min-height: 40px; padding: 0 16px; border: 0; border-radius: 20px; font-weight: 500; text-decoration: none;
    background: color-mix(in srgb, var(--primary-color) 14%, transparent); color: color-mix(in srgb, var(--primary-color) 75%, var(--primary-text-color)); }
  .btn.quiet { background: color-mix(in srgb, var(--secondary-text-color) 14%, transparent); color: var(--primary-text-color); }
  :focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  .acts { display: flex; gap: 8px; flex-wrap: wrap; }
  .tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border-bottom: 1px solid var(--divider-color); }
  .tabs button { min-height: 44px; padding: 0 4px; border: 0; border-bottom: 2px solid transparent; background: none; font-weight: 500; color: var(--secondary-text-color); }
  .tabs button[aria-selected="true"] { color: var(--primary-text-color); border-color: var(--primary-color); }
  .panel, .paints { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  input[type="search"], input[type="text"] { width: 100%; min-height: 44px; padding: 0 12px; border: 1px solid var(--divider-color); border-radius: 10px; background: var(--card-background-color); color: inherit; font: inherit; font-size: 16px; }
  .brands { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: thin; padding: 2px 2px 6px; }
  .brands button { flex: none; display: flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 12px; border: 1px solid var(--divider-color); border-radius: 20px; background: none; font-size: 13px; }
  .brands button[aria-pressed="true"] { border-color: var(--primary-color); background: color-mix(in srgb, var(--primary-color) 14%, transparent); }
  .brands svg { width: 18px; height: 18px; fill: currentColor; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 8px; max-height: 270px; overflow-y: auto; scrollbar-width: thin; padding: 2px; }
  .grid button { display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; padding: 8px 4px; border: 1px solid transparent; border-radius: 10px; background: color-mix(in srgb, var(--secondary-text-color) 8%, transparent); font-size: 12.5px; line-height: 1.25; }
  .grid button[aria-pressed="true"] { border-color: var(--primary-color); background: color-mix(in srgb, var(--primary-color) 14%, transparent); }
  .grid img { width: 92px; max-width: 100%; height: 45px; object-fit: contain; object-position: 50% 100%; }
  .grid .btn { grid-column: 1 / -1; justify-self: center; flex-direction: row; font-size: 14px; padding: 0 16px; border-radius: 20px; }
  .paints { border-top: 1px solid var(--divider-color); padding-top: 10px; }
  .row { display: flex; flex-wrap: wrap; gap: 10px; padding: 4px; max-height: 108px; overflow-y: auto; scrollbar-width: thin; }
  .row button { width: 36px; height: 36px; padding: 0; border: 1px solid #8a939c; border-radius: 50%; background: var(--c); }
  .row button[aria-pressed="true"] { box-shadow: 0 0 0 2px var(--card-background-color), 0 0 0 4px var(--primary-color); }
  .custom { display: flex; align-items: center; gap: 10px; min-height: 40px; cursor: pointer; width: fit-content; }
  .custom input { width: 44px; height: 36px; padding: 2px; border: 1px solid var(--divider-color); border-radius: 10px; background: none; cursor: pointer; }
  .drop { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; min-height: 96px; padding: 12px; border: 1.5px dashed var(--secondary-text-color); border-radius: 12px; text-align: center; font-weight: 500; }
  .drop input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .drop:focus-within { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  .field { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: var(--secondary-text-color); }
  .field input { color: var(--primary-text-color); }
  .bad { color: var(--error-color); }
  [hidden] { display: none !important; }`;

export class RnPicturePicker extends HTMLElement {
  constructor() {
    super();
    this._value = {};
    this._open = false;
    this._shown = RN_PICKER_PAGE;
    this._query = '';
    this._note = '';
    this._redraw = () => this._render();
    // The logos come one by one: drawn together.
    this._soon = () => { cancelAnimationFrame(this._frame); this._frame = requestAnimationFrame(this._redraw); };
  }

  set hass(hass) { this._hass = hass; }

  // Set together: the picker is drawn once.
  setup(o) {
    var before = this._key;
    this.lang = o.lang;
    this._device = o.device;
    this._auto = o.auto || null;
    this._name = o.name || '';
    this._value = o.value || {};
    this._key = JSON.stringify([o.lang, o.device?.id, this._name, this._auto && this._auto.split('?')[0], this._value]);
    if (this._key === before) return;
    if (this._deviceId !== o.device?.id) {
      this._deviceId = o.device?.id;
      this._tab = null;
      this._brand = null;
      this._first = null;
      this._query = '';
    }
    this._render();
  }

  connectedCallback() { this._render(); }

  _t(key) { return rnT(this.lang, key); }

  _source() { return this._value.image ? 'own' : this._value.car ? 'catalogue' : 'auto'; }

  _set(value) {
    this._value = value;
    this._render();
    this.dispatchEvent(new CustomEvent('picture-changed', { detail: { value }, bubbles: true, composed: true }));
  }

  _carOf() { return this._cars?.find((c) => c.id === this._value.car); }

  _load() {
    if (this._cars || this._loading) return;
    this._loading = true;
    this._error = false;
    rnCatalogue().then((cars) => { this._cars = cars; }, () => { this._error = true; }).then(() => {
      this._loading = false;
      this._render();
    });
  }

  _render() {
    if (!this._deviceId && !this._key) return;
    if (!this.shadowRoot) {
      this.attachShadow({ mode: 'open' });
      this.shadowRoot.innerHTML = `<style>${RN_PICKER_STYLE}</style><div class="box"><div class="head"></div><div class="body"></div></div>`;
      this.shadowRoot.addEventListener('click', (ev) => this._click(ev));
      this.shadowRoot.addEventListener('input', (ev) => this._input(ev));
      this.shadowRoot.addEventListener('change', (ev) => this._change(ev));
      this.shadowRoot.addEventListener('error', (ev) => {
        var url = ev.target.closest?.('.shot') && ev.target.getAttribute('src');
        if (!url || rnCarFailed(url, this._redraw)) return;
        this._failed = url;
        this._render();
      }, true);
    }
    // Changed in place: a button being pressed, the scrolling of the lists and what is typed stay.
    var root = this.shadowRoot, active = root.activeElement, at = active?.dataset?.focus;
    rnMorph(root.querySelector('.head'), this._headHtml());
    rnMorph(root.querySelector('.body'), this._open ? this._bodyHtml() : '');
    root.querySelector('.body').hidden = !this._open;
    root.querySelectorAll('input[value]').forEach((el) => {
      if (el.value !== el.getAttribute('value') && (el !== root.activeElement || el.type !== 'text')) el.value = el.getAttribute('value');
    });
    // The focused button is at another place, or gone.
    if (at && root.activeElement?.dataset?.focus !== at) [...root.querySelectorAll('[data-focus]')].find((el) => el.dataset.focus === at)?.focus({ preventScroll: true });
  }

  // Another list: from its start.
  _toStart() {
    var grid = this.shadowRoot.querySelector('.grid');
    if (grid) grid.scrollTop = 0;
  }

  _headHtml() {
    var source = this._source(), car = this._carOf(), hex = rnPaint(this._value.paint);
    var url = source === 'own' ? this._value.image : source === 'catalogue' ? rnCarPicture(this._value.car, this._value.paint, this._redraw) : this._auto;
    var paint = car && (car.colors.find((c) => c[1] === (hex || car.paint))?.[0] || `#${hex}`);
    var sub = source === 'own' ? this._t('pic_own') : source === 'auto' ? this._t(this._auto ? 'pic_from_auto' : 'pic_none')
      : car ? `${car.brand} ${car.model} · ${paint}` : rnCarLabel(this._value.car);
    return `<div class="shot">${url && url !== this._failed ? `<img src="${rnEsc(url)}" alt="">` : '<ha-icon icon="mdi:car"></ha-icon>'}</div>` +
      `<div class="who"><b>${rnEsc(this._name || this._t('ed_show_image'))}</b><span>${rnEsc(sub)}</span></div>` +
      `<div class="acts"><button class="btn" data-act="open" data-focus="open" aria-expanded="${this._open}">${rnEsc(this._t(this._open ? 'pic_close' : 'pic_change'))}</button>` +
      (source === 'auto' ? '' : `<button class="btn quiet" data-act="reset" data-focus="reset">${rnEsc(this._t('pic_reset'))}</button>`) + '</div>';
  }

  _bodyHtml() {
    var tab = this._tab || this._source();
    var tabs = [['auto', 'pic_auto'], ['catalogue', 'pic_catalogue'], ['own', 'pic_own']];
    return `<div class="panel"><div class="tabs" role="tablist">${tabs.map((x) => `<button role="tab" data-tab="${x[0]}" data-focus="tab-${x[0]}" aria-selected="${tab === x[0]}">${rnEsc(this._t(x[1]))}</button>`).join('')}</div>` +
      (tab === 'auto' ? `<span class="muted">${rnEsc(this._t('pic_auto_help'))}</span>` : tab === 'own' ? this._ownHtml() : this._catalogueHtml()) + '</div>';
  }

  _ownHtml() {
    return `<label class="drop"><span>${rnEsc(this._t('pic_choose'))}</span><input type="file" accept="image/*" data-focus="file" aria-label="${rnEsc(this._t('pic_choose'))}"></label>` +
      (this._note ? `<span class="bad" role="alert">${rnEsc(this._note)}</span>` : '') +
      `<label class="field">${rnEsc(this._t('pic_url'))}<input type="text" data-url data-focus="url" placeholder="/local/car.png" value="${rnEsc(this._value.image || '')}"></label>` +
      `<span class="muted">${rnEsc(this._t('pic_own_help'))}</span>`;
  }

  _catalogueHtml() {
    if (this._error) return `<span class="bad" role="alert">${rnEsc(this._t('pic_error'))}</span><button class="btn" data-act="retry" data-focus="retry">${rnEsc(this._t('pic_retry'))}</button>`;
    if (!this._cars) {
      this._load();
      return '<span class="muted" role="status">…</span>';
    }
    return `<input type="search" data-focus="search" aria-label="${rnEsc(this._t('pic_search'))}" placeholder="${rnEsc(this._t('pic_search'))}" value="${rnEsc(this._query)}" autocomplete="off">` +
      `<div class="results panel">${this._resultsHtml()}</div>`;
  }

  // Apart from the search field, which stays in place while the user types.
  _resultsHtml() {
    var hint = rnSuggestCar(this._cars, this._device), chosen = this._carOf();
    if (this._brand == null) this._brand = chosen?.brand || hint.brand;
    var q = rnFold(this._query), brand = this._brand;
    var found = this._cars.filter((c) => (q ? c.key.includes(q) : !brand || c.brand === brand));
    // The car chosen before, else the one that looks like the device, comes first; one picked now stays where it is.
    var first = this._first = this._first || chosen || hint.car;
    if (!q && first && found.includes(first)) found = [first].concat(found.filter((c) => c !== first));
    var brands = [...new Set(this._cars.map((c) => c.brand))];
    if (hint.brand) brands = [hint.brand].concat(brands.filter((b) => b !== hint.brand));
    var chip = (name) => `<button data-brand="${rnEsc(name)}" data-focus="brand-${rnEsc(name)}" aria-pressed="${!q && brand === name}">${(name && rnBrandHtml(this._logo(name), this._soon)) || ''}${rnEsc(name || this._t('pic_all'))}</button>`;
    return `<div class="brands">${[''].concat(brands).map(chip).join('')}</div>` +
      (found.length ? `<div class="grid">${found.slice(0, this._shown).map((c) => this._tileHtml(c, !!q || !brand)).join('')}` +
        (found.length > this._shown ? `<button class="btn" data-act="more" data-focus="more">${rnEsc(this._t('pic_more'))} (${found.length - this._shown})</button>` : '') + '</div>'
        : `<span role="status">${rnEsc(this._t('pic_empty'))}</span><a class="btn" target="_blank" rel="noopener" href="${RN_CATALOGUE_REQUEST}&amp;model=${encodeURIComponent(this._query.trim())}">${rnEsc(this._t('pic_request'))}</a>`) +
      (chosen ? this._paintsHtml(chosen) : '') +
      `<span class="muted">${rnEsc(this._t('pic_cdn').replace('{h}', new URL(RN_CATALOGUE).host))}</span>`;
  }

  // The key of the brand's logo among those of the cards; Renault's own is a mask of the card, left out here.
  _logo(name) {
    var key = rnBrandKey(null, null, { manufacturer: name });
    return key === 'renault' ? null : key;
  }

  _tileHtml(c, withBrand) {
    return `<button data-car="${rnEsc(c.id)}" data-focus="car-${rnEsc(c.id)}" aria-pressed="${c.id === this._value.car}"><img loading="lazy" decoding="async" alt="" src="${rnEsc(rnCarFile(c.id))}">` +
      `<span>${rnEsc(c.model)}</span>${withBrand ? `<span class="muted">${rnEsc(c.brand)}</span>` : ''}</button>`;
  }

  _paintsHtml(car) {
    var hex = rnPaint(this._value.paint) || car.paint;
    return `<div class="paints"><div class="row" role="group" aria-label="${rnEsc(car.model)}">` +
      car.colors.map((c) => `<button style="--c:#${rnEsc(rnPaint(c[1]) || '888888')}" data-paint="${rnEsc(c[1])}" data-focus="paint-${rnEsc(c[1])}" title="${rnEsc(c[0])}" aria-label="${rnEsc(c[0])}" aria-pressed="${c[1] === hex}"></button>`).join('') +
      `</div><label class="custom"><input type="color" data-custom data-focus="custom" value="#${hex}">${rnEsc(this._t('pic_other_paint'))}</label></div>`;
  }

  // The car's own paint is not written in the YAML.
  _paintCar(hex) {
    var car = this._carOf();
    this._set(car && hex === car.paint ? { car: car.id } : { car: this._value.car, paint: `#${hex}` });
  }

  _click(ev) {
    var el = ev.target.closest?.('button');
    if (!el) return;
    var d = el.dataset;
    if (d.car) this._set({ car: d.car });
    else if (d.paint) this._paintCar(d.paint);
    else if (d.act === 'reset') this._set({});
    else {
      if (d.act === 'open') {
        this._open = !this._open;
        this._first = null;
      }
      else if (d.act === 'more') this._shown += RN_PICKER_PAGE;
      else if (d.tab) {
        this._tab = d.tab;
        this._note = '';
        // The integration's picture is a choice by itself; the two others need a car or a picture first.
        if (d.tab === 'auto' && this._source() !== 'auto') {
          this._set({});
          return;
        }
      } else if (d.brand !== undefined) {
        this._brand = d.brand;
        this._first = null;
        this._query = '';
        this._shown = RN_PICKER_PAGE;
      }
      // "retry": the catalogue is asked again by the drawing below.
      this._error = false;
      if (this._open && !this._cars && this._value.car) this._load();
      this._render();
      if (d.brand !== undefined) this._toStart();
    }
  }

  _input(ev) {
    if (ev.target.type !== 'search') return;
    this._query = ev.target.value;
    this._shown = RN_PICKER_PAGE;
    rnMorph(this.shadowRoot.querySelector('.results'), this._resultsHtml());
    this._toStart();
  }

  _change(ev) {
    var el = ev.target;
    if (el.dataset.custom !== undefined) this._paintCar(rnPaint(el.value));
    else if (el.dataset.url !== undefined) this._set(el.value.trim() ? { image: el.value.trim() } : {});
    else if (el.type === 'file' && el.files?.[0]) {
      this._note = '';
      this._upload(el.files[0]).then((image) => this._set({ image }), (err) => {
        this._note = this._t('call_failed').replace('{e}', err?.message || err);
        this._render();
      });
    }
  }

  // Kept by Home Assistant (its own picture upload, as for a person's picture). It takes PNG, JPEG and GIF: any picture the
  // browser reads (WebP, SVG) is sent as a PNG, 1024 px at most, with its transparent background.
  async _upload(file) {
    var url = URL.createObjectURL(file), blob;
    try {
      var img = new Image();
      img.src = url;
      await img.decode();
      var w = img.naturalWidth || 1024, h = img.naturalHeight || 512, k = Math.min(1, 1024 / Math.max(w, h));
      var canvas = document.createElement('canvas');
      canvas.width = Math.round(w * k);
      canvas.height = Math.round(h * k);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/png'); });
    } finally {
      URL.revokeObjectURL(url);
    }
    var body = new FormData();
    body.append('file', new File([blob], `${file.name.replace(/\.[^.]*$/, '') || 'car'}.png`, { type: 'image/png' }));
    var res = await this._hass.fetchWithAuth('/api/image/upload', { method: 'POST', body });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return `/api/image/serve/${(await res.json()).id}/512x512`;
  }
}

if (!customElements.get('vehicle-picture-picker')) pickerDefine('vehicle-picture-picker', RnPicturePicker);
