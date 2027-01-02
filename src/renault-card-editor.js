// ── renault-card-editor (visual editor, built on HA's ha-form) ───────────────
// Creates the editor's ha-form once (shared by both editors).
import { pickerDefine } from "./card-picker.js";
import { rnCurrencySymbol, rnIntlLang, rnPickerLang, rnResolveLang, rnT } from "./i18n-helpers.js";
import { RN_TYRE_UNITS } from "./diagnostics.js";
import { RN_LANGUAGE_FIELD, RN_ONSTAR_FILTER, RN_OVERRIDABLE, RN_PLATFORMS, rnPhotoEntity, rnPhotoUrl, rnVehicles, rnVolvoPicture } from "./entity-discovery.js";
import { RN_SEVERITY } from "./lease-tracking.js";
import { RN_LEASE_FIGS, RN_TILES } from "./renault-card.js";
import { RenaultCard } from "./illustrated-header.js";
import { RnI18n } from "./i18n/tables.js";
import { rnCarId } from "./catalogue.js";
import { RN_PLATE_COUNTRIES, RN_PLATE_REGIONS, rnPlateCountry } from "./french-licence-plate.js";

export function rnEnsureForm(editor) {
  if (editor._form) return;
  editor._form = document.createElement('ha-form');
  editor._form.addEventListener('value-changed', (ev) => editor._valueChanged(ev));
  editor.appendChild(editor._form);
}

// The options of a vehicle's picture: an address, or a car of the catalogue and its paint.
export function rnPictureOf(o) {
  return o?.image ? { image: o.image } : rnCarId(o) ? Object.assign({ car: rnCarId(o) }, o.paint != null && { paint: o.paint }) : {};
}

// The same, as written in the YAML: the car is `model`.
export function rnPictureYaml(value) {
  var { car, ...rest } = value;
  return car ? Object.assign({ model: car }, rest) : rest;
}

export var RN_EDITOR_DEFAULTS = { profile: 'auto', range_modes: 'folded', rides: 'folded', illustration: true, animations: true, illustration_theme: 'auto', show_title: true, show_subtitle: true, show_logo: true, show_image: true, show_plate: true, show_chips: true, show_location: true, show_actions: true, show_charge_limit: false, show_vehicle_buttons: true, show_diagnostics: true, tyre_diagram: false, tyre_unit: 'auto', show_data_plan: true, low_range: 100, driving_timeout: 5, freshness: false, freshness_max_age: 24, expand_lease: false, show_lease_margin: true, plate_country: 'F', plate_ev: false };

// The devices the editor offers: any device with a device_tracker, and the ones the card finds by itself — a sensor of a
// supported integration, which may give no location (vag_connect reading only the EU Data Act portal). Not Tesla's:
// they also have energy sites and wall connectors, with sensors, and their cars have a device_tracker.
export var RN_TESLA = ['tesla_fleet', 'teslemetry', 'tessie'];
export var RN_VEHICLE_FILTER = [{ domain: 'device_tracker' }].concat(RN_PLATFORMS.filter((p) => RN_TESLA.indexOf(p) < 0).map((integration) => ({ integration, domain: 'sensor' })), RN_ONSTAR_FILTER);

// The bike's sections are named in the editor as on the card.
export var RN_BIKE_LABELS = { range_modes: 'bike_modes', rides: 'bike_rides' };

export class RenaultCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = Object.assign({}, config);
    this._render();
  }

  set hass(hass) {
    var prevLang = this._hass?.language;
    this._hass = hass;
    if (this._form && prevLang === (hass?.language)) {
      this._form.hass = hass;
      this._top.hass = hass;
      this._setupPicker();
    } else {
      this._render();
    }
  }

  _lang() {
    return rnResolveLang(RnI18n, this._hass?.language);
  }

  // The options left out of the YAML at these values (the mini card's editor adds its detail button).
  _defaults() {
    return RN_EDITOR_DEFAULTS;
  }

  // The mini card's own switches (its detail button), beside the full card's.
  _ownSwitches() {
    return [];
  }

  // The vehicle and its name, on top; its picture has its own part of the editor, right after them (_picker).
  _topSchema() {
    return [
      { name: 'device_id', selector: { device: { entity: RN_VEHICLE_FILTER } } },
      { name: 'name', selector: { text: {} } },
    ];
  }

  // A folded section of options, kept at the top level of the YAML (no name of its own).
  _section(title, icon, schema) {
    return { type: 'expandable', name: '', title, icon, schema };
  }

  _sections() {
    var t = (k) => rnT(this._lang(), k);
    var domains = { mileage: 'sensor', fuel_autonomy: 'sensor', fuel_quantity: 'sensor', battery_level: 'sensor',
      battery_autonomy: 'sensor', total_range: 'sensor', outside_temperature: 'sensor', location: 'device_tracker',
      plugged_in: 'binary_sensor', lock: ['lock', 'binary_sensor'], oil_life: 'sensor', brake_fluid: ['sensor', 'binary_sensor'], washer_fluid: ['sensor', 'binary_sensor'],
      car_battery: ['sensor', 'binary_sensor'], last_update: 'sensor', tyre_front_left: 'sensor', tyre_front_right: 'sensor', tyre_rear_left: 'sensor', tyre_rear_right: 'sensor' };
    return [
      this._section(t('sec_display'), 'mdi:palette-outline', [
        {
          type: 'grid', name: '', schema: [
            { name: 'illustration', selector: { boolean: {} } },
            { name: 'animations', selector: { boolean: {} } },
            { name: 'illustration_theme', selector: { select: { mode: 'dropdown', options: ['auto', 'day', 'night'].map((v) => ({ value: v, label: t(`theme_${v}`) })) } } },
          ],
        },
        {
          type: 'grid', name: '', schema: [
            { name: 'show_title', selector: { boolean: {} } },
            { name: 'show_subtitle', selector: { boolean: {} } },
            { name: 'show_logo', selector: { boolean: {} } },
            { name: 'show_image', selector: { boolean: {} } },
            { name: 'show_chips', selector: { boolean: {} } },
            { name: 'show_location', selector: { boolean: {} } },
            { name: 'flat', selector: { boolean: {} } },
            ...this._ownSwitches(),
          ],
        },
        { name: 'image_height', selector: { number: { min: 40, max: 400, step: 10, mode: 'box', unit_of_measurement: 'px' } } },
      ]),
      this._section(t('ed_tiles'), 'mdi:view-grid-outline', [
        { name: 'tiles', selector: { select: { multiple: true, mode: 'list', options: RN_TILES.map((x) => ({ value: x[0], label: t(x[1]) })) } } },
        // extra_tiles in the editor while it is a list of entity IDs; with names or icons (objects) it is YAML only.
        ...((this._config?.extra_tiles || []).every((x) => typeof x === 'string') ? [{ name: 'extra_tiles', selector: { entity: { multiple: true } } }] : []),
        {
          type: 'grid', name: '', schema: [
            { name: 'show_diagnostics', selector: { boolean: {} } },
            { name: 'tyre_diagram', selector: { boolean: {} } },
            { name: 'tyre_unit', selector: { select: { mode: 'dropdown', options: [{ value: 'auto', label: t('ed_tyre_unit_auto') }, ...Object.values(RN_TYRE_UNITS).map((u) => ({ value: u[1].toLowerCase(), label: u[1] }))] } } },
            { name: 'freshness', selector: { boolean: {} } },
            { name: 'freshness_max_age', selector: { number: { min: 1, max: 720, step: 1, mode: 'box', unit_of_measurement: 'h' } } },
          ],
        },
      ]),
      this._section(t('ed_show_plate'), 'mdi:card-text-outline', [
        { name: 'show_plate', selector: { boolean: {} } },
        {
          type: 'grid', name: '', schema: [
            { name: 'plate_country', selector: { select: { mode: 'dropdown', custom_value: true, options: this._plateCountries() } } },
            { name: 'plate', selector: { text: {} } },
            ...(rnPlateCountry(this._config?.plate_country) === 'F' ? [{ name: 'plate_department', selector: { text: {} } }] : []),
            ...(RN_PLATE_COUNTRIES[rnPlateCountry(this._config?.plate_country)]?.ev ? [{ name: 'plate_ev', selector: { boolean: {} } }] : []),
          ],
        },
      ]),
      this._section(t('sec_limits'), 'mdi:gauge', [
        {
          type: 'grid', name: '', schema: [
            { name: 'fuel_tank_capacity', selector: { number: { min: 0, max: 150, step: 1, mode: 'box', unit_of_measurement: 'L' } } },
            { name: 'low_range', selector: { number: { min: 0, max: 500, step: 10, mode: 'box', unit_of_measurement: 'km' } } },
            { name: 'driving_timeout', selector: { number: { min: 0, max: 60, step: 1, mode: 'box', unit_of_measurement: 'min' } } },
            { name: 'low_tyre_pressure', selector: { number: { min: 0, max: 5, step: 0.1, mode: 'box', unit_of_measurement: 'bar' } } },
          ],
        },
        ...['battery_severity', 'fuel_severity'].filter((k) => !Array.isArray(this._config?.[k])).map((k) => ({
          type: 'expandable', name: k, title: t(`ed_${k}`), flatten: false, icon: k === 'fuel_severity' ? 'mdi:gas-station' : 'mdi:battery-high',
          schema: [{ type: 'grid', name: '', schema: RN_SEVERITY.map((x) => ({ name: x[0], selector: { number: { min: 0, max: 100, step: 1, mode: 'box', unit_of_measurement: '%' } } })) }],
        })),
      ]),
      this._section(t('sec_actions'), 'mdi:gesture-tap-button', [
        { type: 'grid', name: '', schema: ['show_actions', 'show_vehicle_buttons', 'show_charge_limit'].map((name) => ({ name, selector: { boolean: {} } })) },
        // buttons in the editor while it is a list of entity IDs; with names or icons (objects) it is YAML only.
        ...((this._config?.buttons || []).some?.((x) => typeof x !== 'string') ? [] : [{ name: 'buttons', selector: { entity: { multiple: true, domain: ['button', 'input_button', 'switch', 'input_boolean', 'script', 'scene', 'automation', 'lock', 'climate', 'light', 'fan', 'cover'] } } }]),
        {
          type: 'grid', name: '', schema: [
            { name: 'tap_action', selector: { ui_action: { default_action: 'more-info' } } },
            { name: 'hold_action', selector: { ui_action: { default_action: 'none' } } },
          ],
        },
      ]),
      this._section(t('ed_lease'), 'mdi:file-sign', [
        {
          // Named: its fields are written under `lease`. One column, its rows have their own grids.
          type: 'grid', name: 'lease', flatten: false, column_min_width: '100%',
          schema: [
            { name: 'start_date', selector: { date: {} } },
            {
              type: 'grid', name: '', schema: [
                { name: 'duration', selector: { number: { min: 1, max: 120, step: 1, mode: 'box', unit_of_measurement: t('ed_duration_unit') } } },
                { name: 'km_per_year', selector: { number: { min: 0, max: 100000, step: 1000, mode: 'box', unit_of_measurement: 'km' } } },
              ],
            },
            {
              type: 'grid', name: '', schema: [
                { name: 'start_mileage', selector: { number: { min: 0, max: 1000000, step: 1, mode: 'box', unit_of_measurement: 'km' } } },
                { name: 'extra_km_cost', selector: { number: { min: 0, max: 5, step: 0.01, mode: 'box', unit_of_measurement: `${rnCurrencySymbol(rnIntlLang(RnI18n, this._lang(), this._hass), this._hass?.config?.currency || 'EUR')}/km` } } },
              ],
            },
            {
              name: 'forecast', selector: { select: { mode: 'dropdown', options: [
                { value: 'contract', label: t('forecast_contract') }, { value: '90', label: t('forecast_90') }, { value: '30', label: t('forecast_30') },
              ] } },
            },
          ],
        },
        { name: 'lease_figs', selector: { select: { multiple: true, mode: 'list', options: RN_LEASE_FIGS.map((x) => ({ value: x[0], label: t(x[1]) })) } } },
        {
          type: 'grid', name: '', schema: [
            { name: 'expand_lease', selector: { boolean: {} } },
            { name: 'show_lease_margin', selector: { boolean: {} } },
          ],
        },
      ]),
      this._section(t('data_plan'), 'mdi:access-point-network', [
        { name: 'show_data_plan', selector: { boolean: {} } },
        { name: 'data_plan_device_id', selector: { device: { integration: 'orange_internet_on_the_move' } } },
      ]),
      this._section(t('profile_bike'), 'mdi:bicycle-electric', [
        { name: 'profile', selector: { select: { mode: 'dropdown', options: ['auto', 'car', 'bike'].map((v) => ({ value: v, label: t(`profile_${v}`) })) } } },
        { type: 'grid', name: '', schema: ['range_modes', 'rides'].map((name) => ({ name, selector: { select: { mode: 'dropdown', options: ['folded', 'open', 'none'].map((v) => ({ value: v, label: t(`fold_${v}`) })) } } })) },
      ]),
      {
        type: 'expandable', name: 'entities', title: t('ed_entities'), icon: 'mdi:tune', flatten: false,
        schema: RN_OVERRIDABLE.map((r) => ({ name: r, selector: { entity: r === 'outside_temperature' ? { domain: 'sensor', device_class: 'temperature' } : { domain: domains[r] } } })),
      },
      RN_LANGUAGE_FIELD,
    ];
  }

  _schema() {
    return this._topSchema().concat(this._sections());
  }

  // plate_country: each country's sign and its name in the user's language (France, the default, then by name), then the
  // plate with no band.
  _plateCountries() {
    var lang = rnIntlLang(RnI18n, this._lang(), this._hass), names = null;
    try { names = new Intl.DisplayNames([lang], { type: 'region' }); } catch (e) { names = null; }
    var name = (k) => names?.of(RN_PLATE_REGIONS[k]) || RN_PLATE_REGIONS[k];
    var signs = Object.keys(RN_PLATE_REGIONS).sort((a, b) => (b === 'F') - (a === 'F') || name(a).localeCompare(name(b), lang));
    var opts = signs.map((k) => ({ value: k, label: `${k} · ${name(k)}` }));
    opts.push({ value: 'NONE', label: rnT(this._lang(), 'ed_plate_country_none') });
    return opts;
  }

  _render() {
    if (!this._config || !this._hass) return;
    this._build();
    rnEnsureForm(this);
    var lang = this._lang();
    this._form.hass = this._hass;
    this._form.schema = this._sections();
    this._form.computeLabel = (s) => (RN_BIKE_LABELS[s.name] ? rnT(lang, RN_BIKE_LABELS[s.name]) : /^tyre_(front|rear)_/.test(s.name) ? `${rnT(lang, 'tyres')} · ${rnT(lang, `at_${s.name.replace(/tyre_(\w)\w+_(\w)\w+/, '$1$2')}`)}` : RN_OVERRIDABLE.indexOf(s.name) >= 0 ? rnT(lang, `en_${s.name}`) : rnT(lang, `ed_${s.name}`));
    this._form.computeHelper = (s) => {
      var key = `ed_${s.name}_helper`;
      var txt = rnT(lang, key);
      return txt === key ? undefined : txt;
    };
    var data = Object.assign({}, this._defaults(), this._config);
    if (!Array.isArray(data.tiles)) data.tiles = RN_TILES.map((x) => x[0]);
    if (!Array.isArray(data.lease_figs)) data.lease_figs = RN_LEASE_FIGS.map((x) => x[0]);
    if (data.lease) data.lease = Object.assign({}, data.lease, { forecast: data.lease.forecast ? String(data.lease.forecast) : 'contract' });
    this._form.data = data;
    this._top.hass = this._hass;
    this._top.schema = this._topSchema();
    this._top.computeLabel = this._form.computeLabel;
    this._top.computeHelper = this._form.computeHelper;
    this._top.data = data;
    this._setupPicker();
  }

  // The vehicle and its name, its picture, then the form with everything else.
  _build() {
    if (this._top) return;
    this._top = document.createElement('ha-form');
    this._top.addEventListener('value-changed', (ev) => this._valueChanged(ev));
    this._picker = document.createElement('vehicle-picture-picker');
    this._picker.style.margin = '16px 0';
    this._picker.addEventListener('picture-changed', (ev) => {
      ev.stopPropagation();
      var value = Object.assign({}, this._config);
      ['image', 'model', 'car', 'paint'].forEach((k) => { delete value[k]; });
      this._send(Object.assign(value, rnPictureYaml(ev.detail.value)));
    });
    this.append(this._top, this._picker);
  }

  _setupPicker() {
    var c = this._config, hass = this._hass, found = this._found;
    // The registry is walked again only when it changes, not at every state.
    if (found?.entities !== hass.entities || found.device_id !== c.device_id || found.entity !== c.entity) {
      var id = c.device_id || (c.entity && hass.entities?.[c.entity]?.device_id) || rnVehicles(hass)[0];
      found = this._found = { entities: hass.entities, device_id: c.device_id, entity: c.entity, id, photo: rnPhotoEntity(hass, id),
        volvo: Object.values(hass.entities || {}).some((e) => e.device_id === id && e.platform === 'volvo') };
    }
    this._again = this._again || (() => this._setupPicker());
    var device = hass.devices?.[found.id];
    this._picker.hass = hass;
    this._picker.setup?.({ lang: this._lang(), device, auto: rnPhotoUrl(hass, found.photo) || (found.volvo ? rnVolvoPicture(hass, device, this._again) : null), name: c.name || device?.name_by_user || device?.name, value: rnPictureOf(c) });
  }

  _send(value) {
    this._config = value;
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: value }, bubbles: true, composed: true }));
  }

  _valueChanged(ev) {
    ev.stopPropagation();
    var value = Object.assign({}, ev.detail.value);
    // Keep the YAML short: drop options left empty or at their default.
    Object.keys(value).forEach((key) => {
      if (value[key] === '' || value[key] === null || value[key] === undefined) delete value[key];
    });
    var defaults = this._defaults();
    Object.keys(defaults).forEach((key) => {
      if (value[key] === defaults[key]) delete value[key];
    });
    ['battery_severity', 'fuel_severity'].forEach((k) => {
      if (!value[k] || Array.isArray(value[k])) return;
      var sv = {};
      RN_SEVERITY.forEach((x) => { var v = value[k][x[0]]; if (v !== '' && v != null) sv[x[0]] = v; });
      if (Object.keys(sv).length) value[k] = sv; else delete value[k];
    });
    // Every tile checked is the default: no tiles option (an empty list, no tile, is kept).
    if (Array.isArray(value.tiles) && RN_TILES.every((x) => value.tiles.indexOf(x[0]) >= 0)) delete value.tiles;
    if (Array.isArray(value.extra_tiles) && !value.extra_tiles.length) delete value.extra_tiles;
    // Same for the lease figures: every one checked is the default, so no lease_figs option (an empty list is kept).
    if (Array.isArray(value.lease_figs) && RN_LEASE_FIGS.every((x) => value.lease_figs.indexOf(x[0]) >= 0)) delete value.lease_figs;
    if (value.entities) {
      var e = Object.assign({}, value.entities);
      Object.keys(e).forEach((k) => { if (!e[k]) delete e[k]; });
      if (Object.keys(e).length) value.entities = e; else delete value.entities;
    }
    if (value.lease) {
      var l = Object.assign({}, value.lease);
      Object.keys(l).forEach((k) => { if (l[k] === '' || l[k] === null || l[k] === undefined) delete l[k]; });
      if (l.forecast === 'contract') delete l.forecast;
      else if (l.forecast) l.forecast = Number(l.forecast);
      if (Object.keys(l).length) value.lease = l; else delete value.lease;
    }
    if (!value.show_data_plan && value.show_data_plan !== undefined) delete value.data_plan_device_id;
    // The department band is French only: a plate of another country drops it.
    if (rnPlateCountry(value.plate_country) !== 'F') delete value.plate_department;
    // And only some countries write an electric car's plate in its own colour.
    if (!RN_PLATE_COUNTRIES[rnPlateCountry(value.plate_country)]?.ev) delete value.plate_ev;
    if (this._config.type) value = Object.assign({ type: this._config.type }, value);
    this._send(value);
  }
}

if (!customElements.get('renault-card-editor')) {
  pickerDefine('renault-card-editor', RenaultCardEditor);
}

// The mini card's editor: the full card's options (its expanded view uses them) and the detail button.
export class RenaultMiniCardEditor extends RenaultCardEditor {
  _defaults() {
    return Object.assign({}, RN_EDITOR_DEFAULTS, { zoom: true });
  }

  _ownSwitches() {
    return [{ name: 'zoom', selector: { boolean: {} } }];
  }
}

if (!customElements.get('renault-mini-card-editor')) {
  pickerDefine('renault-mini-card-editor', RenaultMiniCardEditor);
}

// vehicle-… since the cards cover every brand; renault-… (their former name) stays defined for the dashboards that use it.
if (!customElements.get('vehicle-card')) {
  pickerDefine('vehicle-card', class extends RenaultCard {});
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'vehicle-card',
    name: rnT(rnPickerLang(), 'card_name'),
    description: rnT(rnPickerLang(), 'card_desc'),
    preview: true,
    documentationURL: 'https://github.com/juju35/ha-vehicle-card',
  });
}
if (!customElements.get('renault-card')) pickerDefine('renault-card', class extends RenaultCard {});
