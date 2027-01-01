// ── Entity discovery ─────────────────────────────────────────────────────────
// Each role is matched by the entity registry translation_key first (those of every supported integration: the
// keys do not clash from one to the other), then the entity_id suffix (English and French slugs, and the names of
// the integrations without translation keys), then attributes.
import { rnCarFailed } from "./catalogue.js";
import { rnEsc } from "./i18n-helpers.js";
import { rnLoadScript } from "./renault-map-card.js";

export function rnDc(v) { return (s) => s.attributes.device_class === v; }

// Temperature sensors of a car that are not the outside air.
export var RN_NOT_OUTSIDE = /(coolant|engine|motor|oil|battery|batterie|cabin|inside|interior|inner|indoor|habitacle|interieur|innen|kuhl|kuehl|refroidissement|liquide|water|charger|charging|hv_|inverter|brake|tyre|tire|seat|target|set_?point|consigne)/;

// Volumes of a car that are not the fuel left in its tank: the engine oil on the dipstick (VW Group), the AdBlue, the last fill-up…
export var RN_NOT_FUEL = /(^|[._ ])(oil|huile|olie|aceite|olio|oleo|olej|ol|oel|(motor)?(ol|oel)(stand|menge)|adblue|urea|coolant|water|washer|refuel|capacity|consumption|used)(?=[._ ]|$)/;

export var RN_ROLES = {
  mileage: { domain: 'sensor', keys: ['mileage', 'vehicle_state_odometer', 'odometer', 'odometer_km', 'vehicle_vehicle_travelleddistance'], id: /(mileage|kilometrage|odometer|odometer_km)$/,
    test: (s) => s.attributes.device_class === 'distance' && s.attributes.state_class === 'total_increasing' },
  fuel_autonomy: { domain: 'sensor', keys: ['fuel_autonomy', 'distance_to_empty_tank', 'fuel_driving_range', 'fuel_range', 'combustion_range_km'],
    id: /(fuel_autonomy|autonomie_en_carburant|autonomie_carburant|range_liquid|fuel_range|range_gas|driving_range_gas)$/ },
  // Any other volume, but not a counter: the fuel used since the car was built is no level
  fuel_quantity: { domain: 'sensor', keys: ['fuel_quantity', 'fuel_amount', 'fuel_level_liters', 'vehicle_drivetrain_fuelsystem_remainingfuel'],
    id: /[._](fuel_quantity|quantite_de_carburant)$/,
    test: (s, e) => ['volume', 'volume_storage'].indexOf(s.attributes.device_class) >= 0 && !/^total/.test(s.attributes.state_class || '') &&
      !RN_NOT_FUEL.test(`${e.translation_key || ''} ${e.entity_id}`) },
  // The fuel level in % of the tank (no volume): Stellantis, Kia / Hyundai, Toyota, VW Group, Mercedes, Subaru, BMW
  fuel_level: { domain: 'sensor', keys: ['fuel_level', 'fuel', 'vehicle_drivetrain_fuelsystem_level'], id: /(fuel_level|tanklevelpercent)$/ },
  battery_level: { domain: 'sensor', keys: ['battery_level', 'charge_state_battery_level', 'charge_state_usable_battery_level', 'battery_charge_level',
    'ev_battery_level', 'ev_battery_percentage', 'battery_soc', 'battery', 'vehicle_drivetrain_batterymanagement_header'],
    id: /(battery_level|niveau_de_batterie|niveau_de_la_batterie|state_of_charge|ev_battery_level|hvbattery_charge)$/, test: rnDc('battery') },
  // The fuel and the battery together, when the integration does not give the fuel alone (BMW): see rnShared
  total_range: { domain: 'sensor', keys: ['total_range', 'vehicle_drivetrain_lastremainingrange'] },
  battery_autonomy: { domain: 'sensor', keys: ['battery_autonomy', 'charge_state_battery_range', 'charge_state_est_battery_range', 'distance_to_empty_battery',
    'ev_range', 'ev_driving_range', 'battery_range', 'electric_range_km', 'autonomy', 'vehicle_drivetrain_electricengine_kombiremainingelectricrange'],
    id: /(battery_autonomy|autonomie_de_la_batterie|autonomie_batterie|range_electric|ev_range|electric_range)$/ },
  charging_remaining_time: { domain: 'sensor', keys: ['charging_remaining_time', 'charge_state_minutes_to_full_charge', 'estimated_charging_time',
    'ev_time_to_full_charge', 'remaining_charge_time', 'ev_estimated_current_charge_duration',
    'time_to_full_charge', 'estimated_charging_finish_time', 'charging_end_time', 'vehicle_drivetrain_electricengine_charging_timeremaining'],
    id: /(charging_remaining_time|time_to_full_charge|temps_de_charge_restant)$/,
    // Another duration of the car (its last trip's, say) is no charging time.
    test: (s, e) => s.attributes.device_class === 'duration' && /charg/.test(`${e.translation_key || ''} ${e.entity_id}`) },
  // The device_class fallback skips the car's other thermometers (coolant, engine, oil, battery, cabin…):
  // a vehicle with no outside sensor shows no tile rather than the coolant's temperature (issue #99).
  outside_temperature: { domain: 'sensor', keys: ['outside_temperature', 'climate_state_outside_temp', 'outside_temp', 'exterior_temperature', 'ambient_temperature'],
    id: /(outside_temperature|temperature_exterieure|outside_temp|exterior_temperature|ambient_temperature|aussentemperatur)$/,
    test: (s) => s.attributes.device_class === 'temperature' && !RN_NOT_OUTSIDE.test(s.entity_id) },
  location_last_activity: { domain: 'sensor', keys: ['location_last_activity'], id: /(location_last_activity|derniere_activite_de_localisation)$/ },
  location: { domain: 'device_tracker', keys: ['location', 'vehicle', 'parking_location', 'position'], test: () => true },
  plugged_in: { domain: 'binary_sensor', keys: ['plugged_in', 'charge_state_conn_charge_cable', 'ev_is_plugged_in', 'battery_plugged', 'ev_battery_is_plugged_in', 'charging_cable'],
    id: /(plugged_in|branche)$/, test: rnDc('plug') },
  charging: { domain: 'binary_sensor', keys: ['charging', 'is_charging', 'battery_charging', 'ev_battery_is_charging', 'chargingactive'],
    id: /(_charging|en_charge)$/, test: rnDc('battery_charging') },
  // The integrations that tell them as a text (BMW)
  charging_text: { domain: 'sensor', keys: ['vehicle_drivetrain_electricengine_charging_status'] },
  lock_text: { domain: 'sensor', keys: ['vehicle_cabin_door_status'] },
  lock_status: { domain: 'binary_sensor', keys: ['lock_status'], id: /(lock_status|verrouillage)$/, test: rnDc('lock') },
  // The integrations without a lock binary sensor have a lock entity: locked / unlocked
  lock: { domain: 'lock', keys: ['vehicle_state_locked', 'lock', 'door_locks', 'door_lock'], test: () => true },
  hvac_status: { domain: 'binary_sensor', keys: ['hvac_status', 'climate_state_is_preconditioning', 'preconditioning'], id: /(hvac_status|climatisation)$/ },
  // Driving: a moving binary sensor (a GPS tracker's, Tesla's…), else a speed sensor; else the card watches the mileage (issue #122).
  moving: { domain: 'binary_sensor', keys: ['moving', 'is_moving', 'vehicle_moving', 'driving', 'is_driving'], id: /(_moving|_driving|en_mouvement|en_deplacement)$/, test: rnDc('moving') },
  speed: { domain: 'sensor', keys: ['speed', 'vehicle_speed', 'drive_state_speed', 'current_speed'], id: /(_speed|_vitesse)$/, test: rnDc('speed') },
  // The level the charge stops at: MG / SAIC and BMW, Renault, Škoda, Tesla, Kia / Hyundai (on a home charger).
  charge_limit: { domain: 'number', keys: ['target_soc', 'charge_limit_target', 'charge_limit', 'charge_state_charge_limit_soc', 'ev_charge_limits_ac'],
    id: /(target_soc|soc_cible|ziel_soc|charge_limit|charge_limit_soc|target_state_of_charge|limite_de_charge|ladelimit)$/ },
  charge_mode: { domain: 'select', keys: ['charge_mode'], id: /(charge_mode|mode_de_charge)$/ },
  // The car's connected services (VW group: SEAT, CUPRA…) and its connection (Teslemetry).
  services_expiry: { domain: 'sensor', keys: ['subscription_expiry_at'] },
  services_active: { domain: 'binary_sensor', keys: ['subscription_active'] },
  cellular: { domain: 'binary_sensor', keys: ['cellular'] },
  wifi: { domain: 'binary_sensor', keys: ['wifi'] },
};

// The integrations of connected vehicles the card finds by itself (built in, then of the Marketplace). Any other
// device with a device_tracker can be picked in the editor, its values read by their names or set in `entities`.
export var RN_PLATFORMS = ['renault', 'tesla_fleet', 'teslemetry', 'tessie', 'volvo', 'skoda', 'subaru', 'nissan_leaf', 'stellantis_vehicles',
  'kia_uvo', 'mbapi2020', 'toyota', 'vag_connect', 'volkswagencarnet', 'myskoda', 'uconnect', 'polestar_api', 'fordpass', 'bavariandata',
  // e-bikes (bike.js)
  'cowboy', 'stromer', 'specialized_turbo', 'ha_bosch_ebike', 'mysmartbike'];

export var RN_TYRES = ['front_left_pressure', 'front_right_pressure', 'rear_left_pressure', 'rear_right_pressure'];
// Position of a tyre pressure sensor (index in RN_TYRES): its translation_key, else its entity_id
// suffix (English or French slug); -1 when neither tells.
export var RN_TYRE_IDS = [/front_left|left_front|avant_gauche|row1_wheel_left/, /front_right|right_front|avant_droit|row1_wheel_right/, /rear_left|left_rear|arriere_gauche|row2_wheel_left/, /rear_right|right_rear|arriere_droit|row2_wheel_right/];
export function rnTyrePos(reg, id) {
  var k = RN_TYRES.indexOf(reg?.translation_key);
  return k >= 0 ? k : RN_TYRE_IDS.findIndex((re) => re.test(id) || re.test(reg?.translation_key || ''));
}
// Bar per unit of the pressure units Home Assistant converts to (low_tyre_pressure is in bar).
export var RN_BAR = { pa: 1e-5, hpa: 1e-3, kpa: 0.01, cbar: 0.01, mbar: 1e-3, bar: 1, psi: 0.0689476, mmhg: 0.00133322, inhg: 0.0338639, inh2o: 0.00249089 };
export function rnBar(value, unit) {
  return value * (RN_BAR[String(unit || 'bar').toLowerCase()] || 1);
}
// Minutes per unit of a duration sensor (charging_remaining_time); minutes without a unit.
export var RN_MINUTES = { s: 1 / 60, min: 1, h: 60, d: 1440 };

// When a charge ends (ms), from its sensor: the time itself (Tesla), or what is left in s, min, h or d. What is left counts
// from the moment it was read, so the end stays put between two readings; from now once that is past. Null when unknown.
export const rnChargeEnd = (s, now) => {
  if (!s) return null;
  if (s.attributes?.device_class === 'timestamp') {
    const at = Date.parse(s.state);
    return at > now ? at : null;
  }
  const n = s.state === '' ? NaN : Number(s.state);
  if (!(n > 0)) return null;
  const u = String(s.attributes?.unit_of_measurement || 'min').toLowerCase();
  const ms = n * 60000 * (RN_MINUTES[u] || 1);
  const read = Date.parse(s.last_updated || '');
  return read <= now && read + ms > now ? read + ms : now + ms;
};
export var RN_KM_PER_MILE = 1.609344;
export var RN_DOORS = ['hatch_status', 'rear_left_door_status', 'rear_right_door_status', 'driver_door_status', 'passenger_door_status'];

export var RN_PLAN_ROLES = {
  start_date: /(start_date|date_de_debut)$/,
  expiry_date: /(expiry_date|date_d_expiration|date_dexpiration)$/,
  initial_data: /(initial_data|donnees_initiales)$/,
  left_data: /(left_data|donnees_restantes)$/,
  left_data_percentage: /(left_data_percentage|pourcentage)$/,
  plan_type: /(plan_type|type_de_forfait)$/,
};

// Editor field shared by the vehicle and map cards: the card language (fallback: Home Assistant's).
export var RN_LANGUAGE_FIELD = {
  name: 'language',
  selector: {
    select: {
      mode: 'dropdown',
      options: [
        { value: 'fr', label: 'Français' },
        { value: 'en', label: 'English' },
        { value: 'de', label: 'Deutsch' },
        { value: 'es', label: 'Español' },
        { value: 'sr', label: 'Српски' },
        { value: 'sr-Latn', label: 'Srpski (latinica)' },
        { value: 'it', label: 'Italiano' },
        { value: 'nl', label: 'Nederlands' },
        { value: 'pt', label: 'Português (Portugal)' },
        { value: 'pl', label: 'Polski' },
        { value: 'ro', label: 'Română' },
        { value: 'da', label: 'Dansk' },
        { value: 'sv', label: 'Svenska' },
        { value: 'bg', label: 'Български' },
        { value: 'ru', label: 'Русский' },
        { value: 'uk', label: 'Українська' },
        { value: 'hu', label: 'Magyar' },
        { value: 'sk', label: 'Slovenčina' },
        { value: 'cs', label: 'Čeština' },
        { value: 'sl', label: 'Slovenščina' },
        { value: 'lv', label: 'Latviešu' },
        { value: 'el', label: 'Ελληνικά' },
      ],
    },
  },
};
export var RN_OVERRIDABLE = ['mileage', 'fuel_autonomy', 'fuel_quantity', 'fuel_level', 'battery_level', 'battery_autonomy', 'total_range', 'outside_temperature', 'location', 'plugged_in', 'charge_limit', 'lock',
  'tyre_front_left', 'tyre_front_right', 'tyre_rear_left', 'tyre_rear_right', 'oil_life', 'brake_fluid', 'washer_fluid', 'car_battery', 'last_update'];

// The device's visible entities from the registry, with or without a state.
export function rnRegistryEntities(hass, deviceId) {
  if (!hass?.entities || !deviceId) return [];
  return Object.values(hass.entities).filter((e) => e.device_id === deviceId && !e.hidden);
}

// The same, limited to the entities that have a state (roles are matched on states too).
export function rnDeviceEntities(hass, deviceId) {
  return rnRegistryEntities(hass, deviceId).filter((e) => hass.states[e.entity_id]);
}

// The registry entities that had no state when the roles were resolved: a role may be missing
// only because its state was not there yet (states loading, config entry reloaded).
export function rnStateless(hass, regIds) {
  return regIds.filter((id) => !hass.states[id]);
}

// False as soon as one of those entities has a state: resolve the roles again then.
export function rnStillStateless(hass, ids) {
  return ids.every((id) => !hass.states[id]);
}

export function rnFindRole(hass, list, m) {
  var inDomain = list.filter((e) => e.entity_id.split('.')[0] === m.domain);
  var hit = inDomain.find((e) => m.keys.indexOf(e.translation_key) >= 0);
  if (!hit && m.id) hit = inDomain.find((e) => m.id.test(e.entity_id));
  if (!hit && m.test) hit = inDomain.find((e) => m.test(hass.states[e.entity_id], e));
  return hit ? hit.entity_id : undefined;
}

// The entities that stand for several roles, once found (ent) or set in the options (over):
// - the lock set by hand replaces what else tells it, and may be a binary sensor (on is unlocked);
// - the charging state told as a text stands for the binary sensor (rnCharging reads both);
// - the total range stands for the missing one: the battery's of a car without fuel, else the fuel's (rnFuelShare).
export function rnShared(ent, over) {
  if (over?.lock) {
    ent.lock_text = undefined;
    if (!over.lock_status) ent.lock_status = undefined;
    if (over.lock.indexOf('binary_sensor.') === 0) { ent.lock_status = over.lock; ent.lock = undefined; }
  } else if (over?.lock_status) ent.lock_text = undefined;
  if (!ent.charging) ent.charging = ent.charging_text;
  // A total set by hand: the fuel range found is left out, unless it is set too.
  if (over?.total_range && !over.fuel_autonomy) ent.fuel_autonomy = undefined;
  if (ent.total_range) {
    if (ent.fuel_quantity || ent.fuel_level) ent.fuel_autonomy = ent.fuel_autonomy || ent.total_range;
    else if (!ent.fuel_autonomy) ent.battery_autonomy = ent.battery_autonomy || ent.total_range;
  }
  return ent;
}

export function rnCharging(state) { return state === 'on' || state === 'chargingactive'; }

// The fuel range when only the total is known: what the battery leaves of it. Null when the entity tells it itself.
export function rnFuelShare(ent, num) {
  var total = ent.fuel_autonomy && ent.fuel_autonomy === ent.total_range ? num(ent.total_range) : null;
  return total == null ? null : Math.max(0, total - (num(ent.battery_autonomy) || 0));
}

// False while the vehicle or one of its resolved entities has no state yet, or once a registry
// entity of the vehicle (or of its data plan) that had no state at resolution time has one.
export function rnResolvedReady(hass, r) {
  if (!r.deviceId) return false;
  return rnStillStateless(hass, r.stateless || []) &&
    Object.keys(r.ent).every((k) => [].concat(r.ent[k]).every((id) => !id || hass.states[id]));
}

export function rnDevicesOf(hass, platform) {
  if (!hass?.entities) return [];
  var ids = [];
  Object.values(hass.entities).forEach((e) => {
    if (e.platform === platform && e.device_id && ids.indexOf(e.device_id) < 0) ids.push(e.device_id);
  });
  return ids;
}

// From the registry only, so that the vehicle is found even while its states are missing: the first vehicle of
// the supported integrations, in their order (Renault first).
export function rnFindVehicle(hass) {
  return rnVehicles(hass)[0];
}

// Every vehicle of the supported integrations: a device with a sensor or a device_tracker. Those of MQTT come last, once
// told from the other MQTT devices.
export function rnVehicles(hass) {
  var out = [];
  RN_PLATFORMS.forEach((p) => {
    rnDevicesOf(hass, p).forEach((id) => {
      if (out.indexOf(id) < 0 && rnRegistryEntities(hass, id).some((e) => e.entity_id.indexOf('device_tracker.') === 0 || e.entity_id.indexOf('sensor.') === 0)) out.push(id);
    });
  });
  return out.concat(rnDevicesOf(hass, 'mqtt').filter((id) => rnIsOnstar(hass, id)));
}

// The integration of a vehicle: that of its device_tracker, else of its first entity.
export function rnPlatformOf(hass, deviceId) {
  var list = rnRegistryEntities(hass, deviceId);
  var hit = list.find((e) => e.entity_id.indexOf('device_tracker.') === 0) || list[0];
  return hit ? hit.platform : null;
}

// Brand of a vehicle: its device's manufacturer, else the integration's own brand. The logos
// (Simple Icons, CC0) other than Renault's sit in vehicle-card-brands.js, loaded on first use.
export var RN_BRANDS = ['audi', 'bentley', 'bmw', 'chrysler', 'citroen', 'cupra', 'dacia', 'dsautomobiles', 'fiat', 'ford', 'hyundai', 'jeep', 'kia', 'maserati', 'mazda', 'mercedes', 'mg', 'mini', 'nissan', 'opel', 'peugeot', 'polestar', 'porsche', 'ram', 'renault', 'seat', 'skoda', 'smart', 'subaru', 'tesla', 'toyota', 'vauxhall', 'volkswagen', 'volvo', 'cadillac', 'chevrolet'];
export var RN_BRAND_ALIASES = { ds: 'dsautomobiles', vw: 'volkswagen', vwgroup: 'volkswagen', kiamotors: 'kia', mgmotor: 'mg', teslamotors: 'tesla' };
export var RN_PLATFORM_BRAND = { renault: 'renault', tesla_fleet: 'tesla', teslemetry: 'tesla', tessie: 'tesla', volvo: 'volvo', skoda: 'skoda', myskoda: 'skoda', subaru: 'subaru', nissan_leaf: 'nissan', polestar_api: 'polestar', fordpass: 'ford', toyota: 'toyota', mbapi2020: 'mercedes' };
export var RN_PLATFORM_MAKER = { renault: 'Renault', tesla_fleet: 'Tesla', teslemetry: 'Tesla', tessie: 'Tesla', volvo: 'Volvo', skoda: 'Škoda', myskoda: 'Škoda', subaru: 'Subaru', nissan_leaf: 'Nissan', polestar_api: 'Polestar', fordpass: 'Ford', toyota: 'Toyota', mbapi2020: 'Mercedes-Benz', cowboy: 'Cowboy', stromer: 'Stromer', specialized_turbo: 'Specialized' };

export function rnBrandKey(hass, deviceId, device) {
  var maker = String(device?.manufacturer || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (maker) {
    if (RN_BRAND_ALIASES[maker]) return RN_BRAND_ALIASES[maker];
    var hit = RN_BRANDS.find((b) => maker === b || maker.indexOf(b) === 0);
    if (hit) return hit;
  }
  return RN_PLATFORM_BRAND[rnPlatformOf(hass, deviceId)] || null;
}

// "Renault Espace VI": the maker before the model, unless the model already names it.
export function rnModelLabel(hass, deviceId, device) {
  if (!device?.model) return '';
  // Renault's API gives the model in lower case ("Espace vi"); the others give it as the maker writes it ("e-208").
  var platform = rnPlatformOf(hass, deviceId);
  var model = platform === 'renault' ? rnModel(device.model) : String(device.model).trim();
  var maker = String(device.manufacturer || RN_PLATFORM_MAKER[platform] || '').trim();
  if (!maker || model.toLowerCase().indexOf(maker.toLowerCase()) === 0) return model;
  return `${maker} ${model}`;
}

export var rnBrandsPromise = null;
export function rnLoadBrands() {
  if (!rnBrandsPromise) {
    rnBrandsPromise = rnLoadScript('vehicle-card-brands.js', () => !!window.__rnBrands).catch((err) => {
      setTimeout(() => { rnBrandsPromise = null; }, 30000);
      throw err;
    });
  }
  return rnBrandsPromise;
}

// The header logo: Renault's diamond (bundled), another brand's logo once vehicle-card-brands.js is
// there (redraw() runs when it arrives), else null for the car icon.
export function rnBrandHtml(key, redraw) {
  if (key === 'renault') return '<span class="brand" role="img" aria-label="Renault"></span>';
  if (!key || RN_BRANDS.indexOf(key) < 0) return null;
  var logo = window.__rnBrands?.[key];
  if (logo) return `<svg class="brand-svg" viewBox="0 0 24 24" role="img" aria-label="${rnEsc(logo.t)}"><path d="${rnEsc(logo.d)}"/></svg>`;
  rnLoadBrands().then(redraw, () => {});
  return null;
}

// "Espace vi" → "Espace VI"
export function rnModel(model) {
  return String(model || '').split(' ').map((w) => {
    if (/^(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/i.test(w)) return w.toUpperCase();
    return w.charAt(0).toUpperCase() + w.slice(1);
  }).join(' ');
}

// The data plan device is named after the car ("RENAULT Espace"): match on the model's first word.
export function rnFindDataPlan(hass, vehicleDevice) {
  if (!vehicleDevice || !hass.devices) return undefined;
  var word = String(vehicleDevice.model || '').split(' ')[0].toLowerCase();
  if (!word) return undefined;
  return rnDevicesOf(hass, 'orange_internet_on_the_move').find((id) => {
    var d = hass.devices[id];
    if (!d) return false;
    var text = [d.model, d.name, d.name_by_user].join(' ').toLowerCase();
    return text.indexOf(word) >= 0;
  });
}

// Official MyRenault photo exposed by the renault_picture integration, on the same device as the renault
// integration: an image entity, and a sensor holding the picture URL. The entity walk is split out so the main
// card can resolve it once (in _resolve, cached by _resolved) and only read its state afterwards.
// The image entity comes first: Home Assistant downloads the picture once and serves it, while the sensor's
// URL makes every browser ask Renault's 3D server, which does not always answer. Its access token changes
// every few minutes: see rnPhotoKey.
// Other integrations: an image entity of the car (the renders of vag_connect, the picture of
// uconnect; not the surround view cameras of kia_uvo), else the device tracker's entity_picture
// (stellantis_vehicles, toyota). Volvo only gives it through an action (rnVolvoPicture).
export var RN_PICTURE_SKIP = ['kia_uvo'];
export function rnPhotoEntity(hass, deviceId) {
  if (!hass?.entities || !deviceId) return null;
  var mine = Object.values(hass.entities).filter((e) => e.device_id === deviceId);
  var entries = mine.filter((e) => e.platform === 'renault_picture');
  var entry = entries.find((e) => e.entity_id.indexOf('image.') === 0 && rnPhotoUrl(hass, e.entity_id)) ||
    entries.find((e) => e.entity_id.indexOf('sensor.') === 0) || entries[0];
  if (entry) return entry.entity_id;
  var images = mine.filter((e) => e.entity_id.indexOf('image.') === 0 && RN_PICTURE_SKIP.indexOf(e.platform) < 0 && !e.disabled_by);
  var image = images.find((e) => /render|picture|image|vehicle|car/.test(`${e.translation_key || ''} ${e.entity_id}`)) || images[0];
  if (image) return image.entity_id;
  var tracker = mine.find((e) => e.entity_id.indexOf('device_tracker.') === 0 && hass.states?.[e.entity_id]?.attributes.entity_picture);
  return tracker ? tracker.entity_id : null;
}

// Volvo: the volvo.get_image_url action returns the picture URLs of the car (Home Assistant 2025.9+).
// Asked once per config entry and page; done() redraws the card when the answer comes.
export var rnVolvoPictures = {};
export function rnVolvoPicture(hass, device, done) {
  var entry = device?.config_entries?.[0];
  if (!entry || !hass.callWS || !hass.services?.volvo?.get_image_url) return null;
  var hit = rnVolvoPictures[entry];
  if (hit) {
    if (hit.url !== undefined) return hit.url;
    if (hit.waiters.indexOf(done) < 0) hit.waiters.push(done);
    return null;
  }
  rnVolvoPictures[entry] = { waiters: [done] };
  hass.callWS({ type: 'call_service', domain: 'volvo', service: 'get_image_url', service_data: { entry: entry, images: ['exterior_front_left', 'exterior_side_left', 'exterior_front'] }, return_response: true })
    .then((res) => {
      var images = res?.response?.images || [];
      return images.length ? images[0].url || null : null;
    }, () => null)
    .then((url) => {
      var waiters = rnVolvoPictures[entry].waiters;
      rnVolvoPictures[entry] = { url: url };
      if (url) waiters.forEach((fn) => { fn(); });
    });
  return null;
}

// The picture URL without its rotating access token, for render signatures: a new token alone
// shows the same picture and must not redraw the card or the map markers.
export function rnPhotoKey(url) {
  return url ? String(url).replace(/([?&])token=[^&#]*&?/, '$1').replace(/[?&]$/, '') : url;
}

export function rnPhotoUrl(hass, entityId) {
  var s = entityId && hass?.states ? hass.states[entityId] : null;
  if (!s || s.state === 'unavailable' || s.state === 'unknown') return null;
  var a = s.attributes || {};
  var url = a.picture_large || a.entity_picture || null;
  // The state of an image entity is the time of its picture: in the URL (as Home Assistant's own cards do), a new
  // picture is another URL, while a new token alone is not (rnPhotoKey).
  if (url && entityId.indexOf('image.') === 0 && url.indexOf('/api/image_proxy/') === 0) url += `${url.indexOf('?') < 0 ? '?' : '&'}state=${encodeURIComponent(s.state)}`;
  return url;
}

// A picture that failed to load (server not answering, network cut, expired token) stays blank in the browser: it is
// asked again, after 2 s, then less and less often. Image entities are asked with their current token.
export var RN_PICTURE_RETRY = [2, 5, 15, 30, 60, 300];
export function rnReloadPicture(card, el) {
  var attr = el.localName === 'image' ? 'href' : 'src';
  var url = el.getAttribute(attr);
  if (!url) return;
  var m = /^\/api\/image_proxy\/(image\.[^?]+)/.exec(url);
  var fresh = (m && rnPhotoUrl(card._hass, m[1])) || url;
  // Removed first: the same URL set again does not always load again.
  el.removeAttribute(attr);
  el.setAttribute(attr, fresh);
}
export function rnWatchPictures(card, root) {
  var isPicture = (el) => el?.localName === 'img' || el?.localName === 'image';
  // These events do not bubble: caught on the way down.
  root.addEventListener('error', (ev) => {
    var el = ev.target;
    if (!isPicture(el) || rnCarFailed(el.getAttribute(el.localName === 'image' ? 'href' : 'src'), card._redraw)) return;
    var n = el._rnFails || 0;
    el._rnFails = n + 1;
    clearTimeout(el._rnRetry);
    el._rnRetry = setTimeout(() => {
      // Off the page: asked again when the card is back (rnRetryPictures).
      if (el.isConnected) rnReloadPicture(card, el);
    }, RN_PICTURE_RETRY[Math.min(n, RN_PICTURE_RETRY.length - 1)] * 1000);
  }, true);
  root.addEventListener('load', (ev) => {
    if (!isPicture(ev.target)) return;
    clearTimeout(ev.target._rnRetry);
    ev.target._rnFails = 0;
  }, true);
}
// The card is back on the page: its failed pictures are asked again at once.
export function rnRetryPictures(card, root) {
  for (const el of root?.querySelectorAll?.('img, image') || []) {
    if (!el._rnFails) continue;
    clearTimeout(el._rnRetry);
    el._rnFails = 0;
    rnReloadPicture(card, el);
  }
}

export function rnMyRenaultPhoto(hass, r) {
  return rnPhotoUrl(hass, rnPhotoEntity(hass, r?.deviceId));
}

// ── OnStar2MQTT: the cars of General Motors, over MQTT ──
// The same in ha-vehicle-card (entity-discovery.js, prefix rn) and ha-vehicle-panel (discovery.js, prefix vp).
// No translation keys there: the car is told by its device (the maker, and "2016 Terrain" as a model), its entities by
// the end of their entity ID, always made from English names.
const RN_ONSTAR_MAKERS = ['buick', 'cadillac', 'chevrolet', 'gmc', 'holden', 'hummer'];
const RN_ONSTAR_IDS = {
  mileage: /_(odo_read|odometer)(_mi)?$/,
  fuel_range: /_(fuel|gas)_range(_mi)?$/,
  fuel_quantity: /_fuel_(remaining|amount|level_in_(lit|gal))(_gal)?$/,
  fuel_level: /_fuel_level$/,
  battery_level: /_(charge_state|ev_battery_level)$/,
  battery_range: /_ev_range(_mi)?$/,
  outside_temperature: /_ambient_air_temperature(_f)?$/,
  oil_life: /_(eol_read|oil_life)$/,
  brake_fluid: /_brake_fluid_low$/,
  washer_fluid: /_washer_fluid_low$/,
  car_battery: /_lv_battery_status$/,
};
// Its car in the pickers of the editors: the only device of MQTT with a picture, or nearly.
export const RN_ONSTAR_FILTER = { integration: 'mqtt', domain: 'image' };
export const RN_ONSTAR_TYRE = /(_(left|right)_(front|rear)_tire_pressure|_tire_pressure_(left|right)_(front|rear))(_in)?(_psi)?$/;
// Commands that only fetch a document, or that need a value: no buttons unless they are asked for.
export const RN_ONSTAR_HIDDEN = /_command_(dumpdiagnostics|getvehicledetails|getonstarplan|getevchargingmetrics|refreshevchargingmetrics|getvehiclerecallinfo|getwarrantyinfo|setchargeleveltarget)$/;

const rnSlug = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

// The sensors of the last poll and of the commands: a device of its own, named after the car's.
const RN_ONSTAR_STATUS = ' Command Status Monitor Sensors';

/** A car of OnStar2MQTT, among the devices of MQTT. */
export const rnIsOnstar = (hass, deviceId) => {
  const d = hass?.devices?.[deviceId];
  if (!d || !RN_ONSTAR_MAKERS.includes(String(d.manufacturer || '').toLowerCase()) || !/^\d{4} ./.test(d.model || '') || String(d.name || '').endsWith(RN_ONSTAR_STATUS)) return false;
  return rnRegistryEntities(hass, deviceId).some((e) => e.platform === 'mqtt' && e.entity_id.startsWith('sensor.'));
};

/** What OnStar2MQTT leaves out of the car's device: its tracker (no device at all), and its last poll (another device). */
export const rnOnstarOutside = (hass, deviceId) => {
  const name = hass.devices?.[deviceId]?.name;
  const out = {};
  if (!name) return out;
  const tracker = new RegExp(`^device_tracker\\.${rnSlug(name)}(_\\d+)?$`);
  for (const e of Object.values(hass.entities || {})) {
    if (e.platform !== 'mqtt') continue;
    if (!e.device_id && tracker.test(e.entity_id)) out.location = e.entity_id;
    else if (e.device_id === deviceId || (e.device_id && hass.devices[e.device_id]?.name === name + RN_ONSTAR_STATUS)) {
      if (/_polling_status_timestamp$/.test(e.entity_id)) out.last_update = e.entity_id;
      if (/_polling_status_successful$/.test(e.entity_id)) out.update_failed = e.entity_id;
    }
  }
  return out;
};

/** The sensor of a role of an OnStar2MQTT car (not the odometers of its trips nor of its charges), if it has one. */
export const rnOnstarRole = (list, role) =>
  list.find((e) => e.entity_id.startsWith('sensor.') && RN_ONSTAR_IDS[role].test(e.entity_id) && !/_ev_(trip|charging)_odometer$/.test(e.entity_id))?.entity_id;

/** Its four tyres, once each: the same pressure is told in kPa and in psi. */
export const rnOnstarTyres = (list) => {
  const at = new Map();
  const psi = (e) => Number(/_psi$/.test(e.entity_id));
  for (const e of list.filter((x) => x.entity_id.startsWith('sensor.') && RN_ONSTAR_TYRE.test(x.entity_id)).sort((a, b) => psi(a) - psi(b))) {
    const pos = rnTyrePos(e, e.entity_id);
    if (!at.has(pos)) at.set(pos, e.entity_id);
  }
  return [...at.values()];
};

// What the car says of itself (rnDiagnostics), and its last poll: found on the cars of OnStar2MQTT, or set in `entities`.
export const RN_TOLD = ['oil_life', 'brake_fluid', 'washer_fluid', 'car_battery', 'last_update'];

// The entity of each role, for the cards and the map: the one set in the options, else the one found.
export function rnFindRoles(hass, deviceId, list, roles, over = {}) {
  var ent = {}, onstar = rnIsOnstar(hass, deviceId);
  var outside = onstar ? rnOnstarOutside(hass, deviceId) : {};
  var names = { fuel_autonomy: 'fuel_range', battery_autonomy: 'battery_range' };
  Object.keys(roles).concat(RN_TOLD).forEach((role) => {
    var name = names[role] || role;
    ent[role] = over[role] || outside[role] || (onstar && RN_ONSTAR_IDS[name] ? rnOnstarRole(list, name) : roles[role] ? rnFindRole(hass, list, roles[role]) : undefined);
  });
  // The result of the last poll goes with its time only.
  if (ent.last_update === outside.last_update) ent.update_failed = outside.update_failed;
  return ent;
}

/** Whether a vehicle can be on the map: its device has a tracker, or OnStar2MQTT gives one apart. */
export const rnHasTracker = (hass, id) => rnRegistryEntities(hass, id).some((e) => e.entity_id.startsWith('device_tracker.')) || (rnIsOnstar(hass, id) && !!rnOnstarOutside(hass, id).location);
