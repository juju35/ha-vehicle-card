# Changelog

## 3.27.0 - 2027-01-02

### Features
- **`show_charge_limit`** (off by default): the charge target on the battery tile (*Target 80 %*, and a mark on its bar), to read only. It stays with `show_actions: false`. In YAML and in the visual editor.

## 3.26.0 - 2027-01-02

### Features
- **GMC, Chevrolet, Buick and Cadillac** with [OnStar2MQTT](https://github.com/BigThunderSR/onstar2mqtt): the car is found by itself, with its fuel, range, mileage, location, picture, tyres, last update and buttons, on the three cards (#156)
- **Diagnostics**: what the car says of its oil life, brake fluid, washer fluid and 12 V battery, in green, amber or red. Found with OnStar2MQTT, or set in `entities` for any other car; `show_diagnostics: false` hides them (#156)
- **Tyres**: `tyre_unit` shows the pressures in bar, psi or kPa; `tyre_diagram` puts them around the car seen from above, in place of their tile; each tyre can be set in `entities` (`tyre_front_left`…). A tyre the car itself reports is in amber or red, with or without `low_tyre_pressure` (#156)
- **Buttons**: an entry of `buttons` can have its own `name` and `icon`, one of the car's buttons included; `show_vehicle_buttons: false` shows only the listed ones, in their order (#156)
- **Last update** tile (`last_update`): when the car was last asked, and whether that failed (OnStar2MQTT, or a date sensor of your own) (#156)
- The fuel tile has its gauge without `fuel_tank_capacity` when the car also gives the level in % (#156)

## 3.25.0 - 2027-01-01

### Features
- **`animations: false`**: stops everything that moves in one card, its animations and its transitions, and keeps its states and its buttons. In YAML and in the visual editor, for the three cards. Nothing changes without it, and the reduced motion setting of the system still stops them everywhere.

## 3.24.0 - 2027-01-01

### Features
- **Charge limit** (target SOC) of electric cars: a slider on a battery bar above the action buttons, when the integration has a `number` entity for it (Renault, Tesla, MG / SAIC, BMW, Škoda, Kia / Hyundai…), asked before it is sent. `show_actions: false` hides it with the buttons (juju35/ha-vehicle-panel#77)

### Performance
- The JavaScript files of the release are minified: they are about a quarter smaller, so dashboards download and read them faster. Nothing else changes.

## 3.23.0 - 2026-12-29

### Features
- **Doors, windows and alarm**: what is open, by name (*Door open: front right*, *Window open: rear left*, boot, bonnet, sunroof), with the car seen from above while something is, and whether the alarm is armed (juju35/ha-vehicle-panel#55). For the cars that tell: BMW and MINI (BavarianData), Renault, Volvo, Kia and Hyundai, Tesla…

## 3.22.0 - 2026-12-29

### Features
- **Charging: when it is done**, after the time left: *Charging · 45 min left · done at 13:16*, on the chip of the full and mini cards (juju35/ha-vehicle-panel#55). The end stays put between two readings of the car, and is also read from the cars that give the time itself (Tesla).

### Fixes
- **Volkswagen group**: the engine oil level, in litres, is no longer taken for the fuel in the tank; the fuel level in % is shown again (#145). The AdBlue and the litres of the last fill-up are left out too.
- A tile whose entity becomes unavailable for a while stays in place, with a dash, instead of leaving the card: a page scrolled to its end no longer moves up. An entity without a value since the card was opened is still not shown.

## 3.21.0 - 2026-12-29

### Features
- **BMW and MINI**: the vehicles of BavarianData are found by themselves, with their fuel level, ranges, battery, charging cable, charging state, door lock and tyre pressures (juju35/ha-vehicle-panel#48). The range of a plug-in hybrid counts the fuel once when the car only gives its total range.
- `entities` also takes `total_range`, `plugged_in` and `lock`, in the visual editor too.

### Fixes
- A counter of the fuel used since the car was built is no longer taken for the fuel in the tank.

## 3.20.0 - 2026-12-28

### Features
- **Plates of every European country**: `plate_country` draws the flag of a country outside the EU (Ukraine, Norway, Iceland, Serbia…), or its code alone when the flag is too detailed, instead of the EU stars. The visual editor lists them all, by name.
- **Electric vehicle** (`plate_ev`): the registration of a Ukrainian plate in green, off by default.

### Fixes
- The ISO code of every country gives its sign on the plate: `SE` draws S, `FI` draws FIN.

## 3.19.0 - 2026-12-28

### Features
- **A car of the catalogue is now `model`** (and `paint`), as in the other cards. `car`, its name in 3.18, still works; the visual editor writes `model` the next time the picture is changed.

## 3.18.1 - 2026-12-28

### Fixes
- A car of the catalogue no longer moves the page: its place is kept while the drawing loads, and the integration's picture stays shown, without blinking, while an unreachable jsDelivr is asked again.
- Without internet access, a car in its own paint falls back to the integration's picture too, as another paint did.
- The card is drawn again once when its drawing arrives, instead of once per state received meanwhile.
- Visual editor: the car picked stays in sight, "Close" works at the first click after an address is typed, the car's name replaces its id until the catalogue is loaded. The catalogue is no longer drawn again for each brand logo, nor the entity registry read at every state.

## 3.18.0 - 2026-12-28

### Features
- **Catalogue of 456 cars** from 38 brands, in their factory paints or any other colour: `car` and `paint` on the vehicle and mini cards, `pictures` (per vehicle) on the map card. The drawings are served by jsDelivr and loaded only when a car is chosen; without a choice nothing changes, the integration's picture is still shown.
- **Visual editor reworked**: the vehicle's picture has its own part (the integration's picture, the catalogue with search, brands and paints, or your own file, kept by Home Assistant), and the other options are in folded sections. Same options, same YAML. The map card's editor has one picture part per vehicle.

## 3.17.4 - 2026-12-27

### Fixes
- With the classic header (`illustration: false`), a page scrolled to its end no longer moves up when the card is drawn again.

## 3.17.3 - 2026-12-26

### Fixes
- Age of each value: when the entity given in `freshness_entities` is unavailable but still carries its date attribute, the value is shown without a date instead of as recent (#132).

## 3.17.2 - 2026-12-25

### Fixes
- Map card: pinching on a trackpad zooms the map, in Safari too, instead of the page. Scrolling with two fingers still scrolls the page.

## 3.17.1 - 2026-12-25

### Fixes
- Map card: the map and its WebGL context are freed when the card leaves the page (another dashboard or panel). Each map shown stayed in the browser's memory until the page was reloaded. Back on the page, the map is centred on the vehicles again.

## 3.17.0 - 2026-12-25

### Features
- **Age of each value** (`freshness: true`, off by default, #132): each tile and the location say when the car really measured the value, from the dates its integration exposes (Renault, Stellantis Vehicles, Mercedes-Benz, Volkswagen We Connect, VW Group Connect, Kia / Hyundai, Uconnect, Polestar; the location only for Toyota and Subaru), never from Home Assistant's own update times. Past `freshness_max_age` hours (24 by default), or when the integration kept it without a new reading, the value is marked as the last known one; without a date the card says so, and an entity without a value keeps its tile, marked unavailable. The car is never woken up nor refreshed.
- `freshness_entities` (YAML only) gives your own date for a value. `freshness` and `freshness_max_age` are in the visual editor, translated into the 22 languages.

## 3.16.0 - 2026-12-22

### Features
- The clouds of the illustrated header are redrawn in relief, day and night: rounded puffs, a light edge and a soft shade (the e-bike's street too).

## 3.15.0 - 2026-12-22

### Features
- **E-bikes**: a bike of Specialized Turbo, Cowboy, Stromer, Bosch eBike or MySmartBike is found and shown as a bike by the vehicle, mini and map cards; any other device with `profile: bike`. The illustrated header draws it in its street: locked at its stand, riding, almost empty, or leaning with a red light on a theft alert or a crash.
- For a bike, the card adds a large drawing when there is no picture, the next service, the alarm (`entities.alarm`), and the buttons of its lock and its light.
- **Range by mode** (`range_modes`), folded: each assist mode's range, and whether your `destinations` are within reach.
- **Rides** (`rides`), folded: the distance of each of the last seven days and the last ride.
- `profile`, `range_modes` and `rides` are in the visual editor, translated into the 22 languages. A bike's low range warning comes under 15 km by default. The map card with no vehicle picked also shows the bikes that have a location.

## 3.14.3 - 2026-12-21

### Fixes
- The visual editor also offers the vehicles of the supported integrations that give no location, such as a SEAT, CUPRA or Volkswagen that VW Group Connect reads through the EU Data Act portal only (juju35/ha-vehicle-panel#27). The card already showed them with `device_id` set in YAML. The map card still needs a location.

## 3.14.2 - 2026-12-21

### Fixes
- **The vehicle's picture no longer goes missing** (full, mini and map cards): with Renault Picture, the cards show its `image` entity, which Home Assistant downloads once and serves itself, instead of asking Renault's server from every browser; the sensor's URL is still used when that entity is missing or disabled.
- A picture that fails to load, of any brand, is asked again (after 2 s, then less and less often, and when the card comes back on screen) instead of staying blank until the page is reloaded.

## 3.14.1 - 2026-12-12

### Fixes
- Translations: a card built before its language had loaded (masonry view, a cached view, a cold start of the Home Assistant app) now switches to its language once the file is in, instead of staying in English; a language file that fails to load is fetched again a few times; the language picked in Home Assistant is fetched at once too.
- Buttons (the vehicle's actions, the map popup's): an outline on a see-through face instead of a grey or tinted face, rounder (18 px), the armed one or a press result outlined in its color, as on the other ha-* cards; same height.

## 3.14.0 - 2026-12-09

### Features
- **Driving status** (#122): the status pill says **Driving** while the car moves, instead of always **Parked**. The card reads a `moving` binary sensor of the car, else its speed sensor, else watches the mileage: Driving for `driving_timeout` minutes (5 by default, `0`: off) after it rises — only a rise seen with the dashboard open counts, not a restart of Home Assistant. `entities` takes a `moving` or `speed` sensor of another device (a GPS tracker). `driving_timeout` is in the visual editor, translated into the 22 languages.
- **Status pill action** (#122): a tap on the pill opens the car's position (its map) while driving or parked, the door, the air conditioning or the range when they set it, as before the lock, the charge…; `tile_options.status` gives it its own `tap_action` / `hold_action` (a pop-up, for example).

## 3.13.0 - 2026-12-03

### Features
- **Plate country** (#118): `plate_country` draws the plate of another country, with its colours, bands and usual format — Belgium (dark red characters), Luxembourg and the Netherlands (yellow), Germany, Italy (blue right band), Spain, Portugal (yellow right band), Austria (red stripes), Poland, the United Kingdom (Union flag and UK), Switzerland (Swiss flag), any other EU code on an EU band, or `NONE` for a plate with no band. French stays the default. A typed `plate` in the country's usual format is written as on its plates (`1ABC234` → `1-ABC-234` in Belgium). In the visual editor (**Plate country**, with the countries' names in your language and a custom code), translated into the 22 languages; the department field shows only for a French plate.

## 3.12.3 - 2026-11-24

### Maintenance
- The card source is split into ES modules: `src/` (entry `src/index.js`), cut at its sections, with the translations in one file per language (`i18n/<lang>.js`). `scripts/bundle.mjs` concatenates them back, in their original order, into the same single file and per-language files as before; the tests evaluate that bundle.

## 3.12.2 - 2026-11-22

### Performance
- Card picker: the previews are back (`preview: true`), and light. Each card's preview is drawn only once it scrolls into view of Home Assistant's card picker, which otherwise builds the preview of every card at once: until then it holds Home Assistant's state (no render, no history request, no animation). On a dashboard or in the card editor the card is drawn as before.

## 3.12.1 - 2026-11-22

### Performance
- Card picker: the cards no longer ask Home Assistant for a live preview (`preview: false` in `window.customCards`). The picker drew every card at once (history requests, animations), which made the list slow to open; it now shows each card's description instead.

## 3.12.0 - 2026-11-22

### Features
- **Extra tiles** (#104): `extra_tiles` adds any entity as a tile after the card's own (alarm, speed, fuel left, battery health…), of the car or of another device. Each tile takes its name (without the vehicle's name), icon and state from Home Assistant, a state in % gets a bar; an entry can set its own `name`, `icon`, `bar`, `tap_action` and `hold_action`. A list of entity IDs is in the visual editor (**Extra tiles**), translated into the 22 languages.
- **Licence plate typed by hand** (#104): `plate` shows the registration when the integration does not give it in the device name; a French one gets its dashes, any other is shown as typed (and no longer stretched across the plate). Also in the visual editor, translated into the 22 languages.

## 3.11.0 - 2026-11-20

### Features
- Visual editor: new **Show the lease kilometre margin** toggle (`show_lease_margin`), translated into the 22 languages; it was YAML only.
- Mini card: new `zoom` option (also in its visual editor, translated into the 22 languages) — `false` removes the detail button so the card stays compact, as on the other ha-* mini cards.

### Fixes
- Status pill: it now sits at the right end of the title's row (aligned with the title, as the ha-* charter asks) instead of right after the title, on the vehicle, mini and map cards; it still drops under the subtitle, then keeps its dot, when the title and the pill do not fit.
- A tap elsewhere on the page now folds the lease section back and brings the mini card back to its compact view on iOS too: it is caught on the pointer (a tap on something that is not clickable sends no click there), as in the other cards; a tap in a dialog (more-info) no longer folds the lease section.
- The mini card comes back in its compact view after leaving the page (another view, a conditional card hidden) while unfolded.
- A state update no longer makes the page jump: the vehicle and mini cards patched their whole content (stylesheet, vehicle photo, banner picture) by rewriting it on every change of one of their entities, so the photo could lose its height for a frame, the banner animations restarted and the sections grid reflowed. They now patch the existing nodes in place; the map card rewrites its header only when it changes and keeps a vehicle's pin (photo included) when the vehicle only moves.

### Performance
- A state change elsewhere in Home Assistant no longer serialises the vehicle's states: the card compares the state objects it reads (Home Assistant replaces one when it changes) and its other inputs first, and builds its signature only when one of them changed.

### Maintenance
- The commitlint config is an ES module (the package is `"type": "module"`): the local `commit-msg` hook no longer crashes.

## 3.10.0 - 2026-11-19

### Features
- **Outside temperature sensor of your choice** (#99): `entities: { outside_temperature: sensor.… }`, also in the visual editor's **Entities (advanced)** panel, which lists every temperature sensor — an outdoor sensor of the home works for a car that has none.

### Fixes
- The Outside tile no longer shows the coolant temperature: when no outside sensor is found by its key or entity ID, the temperature fallback now skips the car's other thermometers (coolant, engine, oil, battery, cabin…). German entity IDs (`…_aussentemperatur`) are recognised.

## 3.9.2 - 2026-11-18

### Fixes
- Illustrated header: `auto` now follows the Home Assistant theme alone — a light theme keeps the day picture after sunset, a dark theme still shows the night one.

## 3.9.1 - 2026-11-18

### Fixes
- Map card: the zoom and full screen buttons move to the bottom right of the map, joined in one bar above the attribution, as on ha-carburants-france, so they no longer sit under the illustrated header's title.

## 3.9.0 - 2026-11-17

### Features
- **Illustrated header on the map card**, forgotten by 3.8.0: the vehicle card's animated roadside scene with the car's own picture (the first vehicle that has one) and its charging post, the road strip, day or night. The title sits on the sky beside a round map-marker icon (the brand's logo in a badge when all the vehicles share a brand) whose colour follows a status pill: one vehicle's zone (green at home, accent in another zone, grey away), or how many vehicles are at home ("Home · 1/2", green when all of them). Below the title, the vehicle's model or the vehicles' names. `illustration: false` keeps the classic header, `illustration_theme: day | night` forces the picture; both are in the visual editor.

## 3.8.0 - 2026-11-17

### Features
- **Animated illustrated header** on the full and mini cards (90 px): the car's own picture (MyRenault photo or the integration's picture) parked on a roadside scene with a road strip edge to edge, its charging post for a car that charges (cable and blinking light while charging), drifting clouds, street lamp lit at night. The name and status ("Charging · 45 min left", "Locked · 806 km") sit on the sky beside a round car icon whose colour follows the status — green charging, accent with the air conditioning on, amber when unlocked, a door open, a low range or tyre, red offline, grey at rest — with the brand's logo in a badge. The licence plate moves to the body, at the top right of the picture. Night when `sun.sun` is below the horizon or the theme is dark, forced with `illustration_theme: day | night`; `illustration: false` keeps the classic header. Both options are in the visual editor; animations stop with reduced motion.
- Status pill (dot and status: Charging, Locked, Unlocked, Doors open, Offline, Parked…) on the illustrated and the classic header, in the colour of the header icon, placed by measurement in every language: on the title row right after the title only when the whole title and its whole label fit there, otherwise on its own line under the subtitle (cut to one line); only its dot when the banner has no room left above the road strip, and on a card of 200 px or less. The subtitle keeps the rest ("45 min left", "806 km"). The mini card's expand / collapse button is a 24 px frosted round button 5 px from the banner's top right corner.
- Night picture with the dark theme even while the sun is up.

### Fixes
- The body's status chips no longer repeat the header pill ("Locked" under a "Locked" pill, "Low tyre pressure", "Air conditioning on"…): the chip saying the same is hidden and comes back only when the pill keeps just its dot. The pill now opens the entity behind it (the lock, the tyre, the charge…), as that chip did. The full card's subtitle no longer repeats the body either: the range (shown in a range tile) and what a chip says (plugged in, the charge's time left…) give way to the model; the compact mini card keeps them.

## 3.7.0 - 2026-11-15

### Features
- **Flat background** (`flat: true`, in the visual editor too): drops the grey surface behind the inner blocks — tiles, rows, action buttons, lease and data plan — for a clean, uniform card. The status colours (confirm, ok, error, warning) stay, and neutral buttons and the charge-mode menu keep an outline so they still read as tappable ([#89](https://github.com/juju35/ha-vehicle-card/issues/89), suggested by @thomasfav28).

## 3.6.0 - 2026-11-15

### Features
- **Hide the lease margin** (`show_lease_margin: false`): hides the kilometre margin shown next to the lease status while you are within the allowance, which otherwise changes through the day. The over-allowance and warning messages still show, and the section still opens from the chevron to reveal the chart ([#86](https://github.com/juju35/ha-vehicle-card/issues/86), suggested by @thomasfav28).

## 3.5.0 - 2026-11-15

### Features
- **Tile actions and names**: `tap_action` and `hold_action` (Home Assistant's standard actions, also in the visual editor) for the tiles, chips and rows, `action: none` to open no dialog; `tile_options` (YAML only) renames a tile, changes its icon and gives it its own actions (#81, thanks @thomasfav28).
- **Bar colours by level**: `battery_severity` and `fuel_severity` set the thresholds of the battery and fuel bars, as in the gauge card (`green: 50`, `yellow: 20`, `red: 0`, also in the visual editor), or any colours with a list of `from` / `color` (YAML only). Without them, the bars keep their colours (#82, thanks @thomasfav28).

## 3.4.0 - 2026-11-14

### Features
- **Pick the lease information to show** with the `lease_figs` option (in the visual editor too): `target`, `month`, `budget`, `pace`, `projection`, `year` and `chart`. Keep only what matters — e.g. `lease_figs: [budget]` for the kilometres per month — or `[]` to reduce the section to its status bar; the status, the bar and the dates always stay (#83, thanks @thomasfav28).

## 3.3.0 - 2026-11-14

### Features
- **Pick the tiles to show** with the `tiles` option (battery, ranges, fuel, mileage, outside temperature, tyres), `show_chips: false` hides the status chips, and `image_height` sets the size of the vehicle picture; all three in the visual editor. With them and the existing `show_*` options, a card can show only the lease (#79, thanks @thomasfav28).

## 3.2.0 - 2026-11-14

### Features
- Mercedes-Benz logo in the header (34 brands), also picked from the `mbapi2020` integration when the device has no manufacturer (#77, thanks @briis).

## 3.1.1 - 2026-11-14

### Fixes
- README: `entity`, the alternative to `device_id`, is marked YAML only (the visual editor sets `device_id` and keeps an `entity` written in YAML).

## 3.1.0 - 2026-11-12

### Features
- `show_title` and `show_subtitle` options (also in the visual editor) hide the title (the name) and the subtitle (the model) of the header, separately, for a card placed under a section heading of its own (#72).

### Improvements
- A model that only repeats the name (a device named after its model) is no longer shown twice in the header.

## 3.0.6 - 2026-11-12

### Documentation
- The Orange Internet On the move section now points to [ha-orange-internet-on-the-move](https://github.com/juju35/ha-orange-internet-on-the-move), which replaces rexave's integration, no longer maintained (same domain, devices and entities: no change needed in the card).

## 3.0.5 - 2026-11-12

### Documentation
- Screenshots: Tesla's render of the Model 3 (card, mini card and map).

## 3.0.4 - 2026-11-12

### Documentation
- `show_picture` of the map card: the vehicle picture is the one the integration gives, else the `entity_picture` of its device tracker, which can be set with customize (the Tesla Model 3 of the map screenshots).

## 3.0.3 - 2026-11-12

### Features
- **CUPRA logo** next to the name of a CUPRA (the emblem, from Wikimedia Commons), instead of the car icon.

### Documentation
- The logos of the 33 brands at the top of the README.

## 3.0.2 - 2026-11-12

### Fixes
- The model keeps the maker's spelling ("Peugeot e-208", "Mercedes-Benz GLC 300 e"): only Renault's models, which its API gives in lower case, are recased.
- A CUPRA no longer shows the SEAT logo, but the car icon.
- Action buttons get a matching icon for more integrations: engine start and stop, preheating and climatization, locking, unlocking, refresh and wake up, hazard lights, charge stop (Stellantis), buzzer (Toyota).

### Documentation
- **Screenshots per brand**: a card and a mini card, light and dark, for Renault, Tesla, Volvo, Škoda, Subaru, Peugeot (Stellantis), Kia, Toyota, Volkswagen, CUPRA and Mercedes-Benz, each set up with its integration's own entities, to show what the card displays for each brand, with the makers' renders of the models.

## 3.0.1 - 2026-11-11

### Changes
- **`renault-card.js` is no longer shipped**: the file is `vehicle-card.js`, which the Marketplace now registers (`hacs.json`). If you added the dashboard resource by hand (`/local/renault-card.js`…), point it to `vehicle-card.js`, and remove any resource that still loads `renault-card.js`. The `custom:renault-card`, `custom:renault-mini-card` and `custom:renault-map-card` card types still work.

## 3.0.0 - 2026-11-11

**ha-renault-card is now ha-vehicle-card** ([#60](https://github.com/juju35/ha-vehicle-card/issues/60)): the cards work with connected cars of any brand. Existing dashboards keep working: `custom:renault-card`, `custom:renault-mini-card` and `custom:renault-map-card` are still defined with the same options, and `renault-card.js` is still shipped next to `vehicle-card.js`.

### Features
- **Any brand**: the vehicle is found and its entities matched for 18 integrations — Renault, Tesla Fleet, Teslemetry, Tessie, Volvo, Škoda and MySkoda, Subaru, Nissan Leaf (built in), and Stellantis Vehicles, Kia / Hyundai (kia_uvo), Mercedes-Benz (mbapi2020), Toyota, VW Group Connect, Volkswagen We Connect, Uconnect, Polestar and FordPass from the Marketplace. Range, battery, fuel, mileage, charging, plug, lock, air conditioning, outside temperature and location are read from each one's translation keys.
- New cards in the picker: **Vehicle Card** (`custom:vehicle-card`), **Vehicle Mini Card** (`custom:vehicle-mini-card`) and **Vehicle Map Card** (`custom:vehicle-map-card`); the vehicle selector lists the vehicles of every brand.
- **Brand logo** next to the name for 32 brands (from the device's manufacturer, else the integration), in the theme's text colour; Renault's stays in the bundle, the others ([Simple Icons](https://simpleicons.org)) are in `vehicle-card-brands.js`, loaded only when needed. The map card shows the brand's logo when all its vehicles are of one brand, a car icon otherwise.
- **Vehicle picture from the integration**: an `image` entity of the car (VW group renders, Uconnect), the picture of its `device_tracker` (Stellantis Vehicles, Toyota) or, for Volvo, the `volvo.get_image_url` action; Kia / Hyundai's surround view cameras are skipped. Renault Picture still comes first, and your `image` before everything.
- **Extra buttons** (`buttons`): any entities (switch, input boolean, script, scene, automation, lock, climate, light, fan, cover…) added after the vehicle's buttons, with the same confirmation tap: a tap presses, runs, locks or unlocks, or toggles them, and the ones that are on are highlighted.
- **Fuel level** tile (in %) for the cars that give a level rather than a volume, and a lock chip from a `lock` entity for the integrations without a lock binary sensor.
- **Connected services** row for the cars whose integration gives their subscription (VW Group Connect: SEAT, CUPRA…): end date and days left, in the warning colour when inactive or ending within 30 days. None of the car integrations exposes a data plan like Orange Internet On the move does.
- **Offline** chip when a car has neither mobile network nor Wi-Fi (Teslemetry).
- The model reads "Tesla Model 3", "Peugeot e-208"…, from the device's manufacturer.

### Other
- The Marketplace still installs and loads `renault-card.js` (the same bundle) in this version: it checks the file named in `hacs.json` against the latest release, which only has `vehicle-card.js` from 3.0.0 on. `hacs.json` points to `vehicle-card.js` in the next version.
- Screenshots: a Tesla Model 3 card with a Wallbox button, and the map with vehicles of two brands.
- Translations: the card names, descriptions and helpers no longer name Renault, in all 22 languages.

## 2.11.1 - 2026-11-09

### Fixes
- Translations: the cards are defined once the page's language file has arrived (at most 1.5 s; Home Assistant builds a card when its element gets defined), so the first render is already translated instead of English then redrawn; until a language file is in, a missing text reads the English one wherever the card has no fallback of its own.

## 2.11.0 - 2026-11-09

### Performance
- **Translations load on demand**: the bundle keeps English only (285 KB → 183 KB) and each other language is its own `renault-card.i18n.<lang>.js` file next to it, fetched the first time a card needs it. Home Assistant loads every dashboard resource on every dashboard, so each page used to download and parse all 22 languages to use one. Until a language file has arrived (a few milliseconds), texts fall back to English, and the cards redraw once it is there.

### Maintenance
- Build: `scripts/i18n-split.mjs` splits the built bundle and rebuilds every table from the split files to check them (the build fails on any difference); `src/` keeps every language as before.
- Release: every file of `dist/` is attached. Manual installation copies the translation files too.

## 2.10.1 - 2026-11-08

### Fixes
- The MyRenault picture uses the renault_picture sensor rather than its image entity, and a new access token in the image entity's address no longer redraws the card or the map markers every few minutes.
- `low_range` (km) is converted when the range sensor reads miles, and the mini card now shows the low range warning on the range tile it displays, plug-in hybrids included.

## 2.10.0 - 2026-11-07

### Added
- Tyre pressures are labelled with their position (front left, front right, rear left, rear right) and shown in that order.
- New `low_tyre_pressure` option (bar): below it, the tyre tile and the low tyre turn to the warning colour and a "Low tyre pressure" chip opens that tyre's details.
- The card picker shows the names and descriptions of the vehicle card and the mini card in your language.

### Fixes
- Plug-in hybrids no longer show "Low range" all the time: the warning compares the fuel plus battery range with `low_range`, and an empty battery alone no longer turns the battery range tile to the warning colour.
- The charging time left now follows the sensor's unit (seconds, minutes, hours or days) instead of always reading minutes.

## 2.9.0 - 2026-11-07

### Added
- New mini card (`custom:renault-mini-card`): the vehicle picture, battery level, range and charging or plug state in a compact card, with a button at the top right that shows the full card until you click outside it.

## 2.8.10 - 2026-11-07

### Fixes
- Action buttons and the charge mode selector now show whether the request worked: a check for a moment on success, or an error state with Home Assistant's message in the tooltip on failure, instead of failing silently with an unhandled error in the console.

## 2.8.9 - 2026-11-04

### Documentation
- README: images and links use absolute URLs, so the screenshots, icons, badges and links display in HACS (relative paths broke there).
- README: screenshots get a display size, so cards no longer show oversized in HACS and on GitHub.

## 2.8.8 - 2026-11-04

### Added
- Added Romanian, Danish, Swedish, Bulgarian, Russian, Ukrainian, Hungarian, Slovak, Czech, Slovenian, Latvian and Greek translations: `ro`, `da`, `sv`, `bg`, `ru`, `uk`, `hu`, `sk`, `cs`, `sl`, `lv` and `el` for the vehicle card, the map card and their editors.

## 2.8.7 - 2026-11-01

### Fixes
- Lease: the end line now says "1 month" instead of "1 months" (singular and plural in every language), and shows the days left in the last month instead of "0 months".
- Warning, success and error texts (low range, unlocked, lease status, lease figures, chart limit) the armed action button and the map popup buttons are now readable in the light theme: their text mixes the state colour with the text colour (5:1 or better in light and dark themes); gauges, bars and chart lines keep the pure colour.
- Narrow card (6 columns of a section, about 240 px): the licence plate shrinks so the vehicle name stays visible, the model no longer breaks word by word, and "updated X ago" goes under the location instead of squeezing it to nothing.
- Long tile and lease figure labels (Polish, Serbian…) are no longer cut on narrow cards: tiles use two columns there and figure labels wrap.
- Map card: a long title is shortened with an ellipsis.
- Phone widths (6 to 8 columns of a section, up to about 236 px): the licence plate moves under the vehicle name, which stays readable. Up to about 326 px the lease status takes its own line under the "Lease" title instead of being squeezed to a letter per line.
- Lease status and "updated X ago" wrap between words instead of letter by letter; on phone widths (up to about 236 px) "updated X ago" takes the whole width of the location row, so a long word such as "zaktualizowano" is no longer cut in two. The data plan percentage ("61 %") stays on one line.
- Tile labels such as "Kilometraža" are no longer cut by 2 px on cards of about 234 px.
- Tile labels such as "Akumulator" or "Kilometraža" are no longer cut on cards of 360 to 420 px: tiles are at least 100 px wide.
- In a container that sizes cards to their content (layout-card, a grid `auto` column, an inline block) the vehicle card no longer collapses to about 26 px and the map card no longer shrinks to its title: both keep a 300 px width there. That width is not a minimum: in a `1fr` grid column or a flex row the cards shrink to their share instead of overflowing, also when they are wrapped in another element (a layout-card grid places each card inside a `hui-card`).

### Maintenance
- The map screenshots are saved with a 256 colour palette: about 450 KB each instead of 1 MB.
- `npm run screenshots` only rewrites a screenshot or GIF when its decoded pixels change, so a rerun with another zlib or ffmpeg build no longer produces byte-only changes.

## 2.8.6 - 2026-11-01

### Added
- Added Italian, Dutch, European Portuguese and Polish translations: `it`, `nl`, `pt` and `pl` for the vehicle card, the map card and their editors. Home Assistant set to `pt-BR` uses European Portuguese (`pt`).

## 2.8.5 - 2026-11-01

### Added
- Added Serbian (Cyrillic and Latin) translations: `sr` and `sr-Latn` for the vehicle card, the map card and their editors. Home Assistant set to `sr-Latn` now picks the Latin script (the full language tag is tried before the part before the dash).

## 2.8.4

### Fixes
- Action buttons can now be confirmed with the keyboard: after Enter arms "Sound horn" or "Flash lights", the focus stays on the button so a second Enter presses it. Tiles and the lease header also keep the focus when the card refreshes.
- Lease: a contract starting on the 29th, 30th or 31st now ends on the last day of the target month (31 January + 13 months ends on 28 February, not in March). The end date, months left, monthly budget and contract years follow.
- Map card: the zoom, full screen and attribution controls follow the theme instead of staying white in dark mode.
- Removed two transitions (gauge fill, lease chevron) that could never play.

### Maintenance
- Screenshots are rendered at a fixed date, time zone and locale, so they only change when the cards do.
- Lint reads the Biome version from `.pre-commit-config.yaml` and checks that the hook package and `biome.json` schema use the same one; Dependabot now updates the pre-commit hooks.

## 2.8.3

### Fixes
- Map popup: "updated X ago" is now current every time you open the popup; it no longer stays at the value from the last state change while the car is parked (for example "2 minutes ago" three hours later).

## 2.8.2

### Fixes
- Map card: when `leaflet.js` cannot be loaded (only `renault-card.js` copied, network error), the card no longer requests it again on every state change; it retries after 30 seconds, and the error message stays on screen instead of flickering.

## 2.8.1

### Fixes
- Map card: the MyRenault photo now appears on the marker and in the popup as soon as it is available, instead of after the next vehicle state change.
- Map card: leaving the view while in pseudo full screen (iPhone) no longer leaves the map covering the dashboard on return.
- Map popup: when the last-activity sensor is unavailable, "updated …" falls back to the tracker time instead of disappearing.
- Orange Internet On the move: no more "0 %" with a red bar when the remaining data is unavailable.
- Lease chart: the hourly statistics refresh is drawn without waiting for another state change.
- Visual editor: the extra-kilometre cost unit follows the Home Assistant currency instead of always showing €.
- German: clearer "days left" abbreviation and "over the monthly allowance" wording; unused lease texts removed.
- Performance: the map card resolves the MyRenault photo entity once per registry change.

### Maintenance
- Screenshots workflow fails explicitly when the apt installs fail three times.
- Screenshots workflow re-runs the Lint, Validate and HACS checks (workflow_dispatch) after pushing a screenshot commit, since a GITHUB_TOKEN push does not trigger pull_request workflows.

## 2.8.0

### Features
- German and Spanish translations for the vehicle card, the map card and their visual editors; the `language` option accepts `de` and `es`.

## 2.7.1

### Fixes
- Map card: the old markers no longer stay visible under the "No Renault vehicle with a location found" message when no vehicle has a position any more.
- No low-range warning when the battery or fuel autonomy is available but not a number.
- Map card: the IGN aerial imagery attribution is in English like the other layers.
- Performance: the MyRenault photo entity is resolved once instead of on every state change, the relative-time and currency formatters are cached per language, and the minute timer re-renders the card only when a clock-dependent text changes.

### Maintenance
- Release gated on the unit tests as well as the build; unused Ruff tooling removed; Dependabot also follows npm; new Screenshots workflow.
- README: animated GIF of the lease section, the six regional plate emblems, HACS 2.x install steps, fixed lease captions.

## 2.7.0

### Changes
- Licence plate redrawn to the regulation dimensions of the arrêté du 9 février 2009 (520 × 110 mm): 510 × 100 usable area with a 5 mm border, 45 × 100 blue bands flush with the usable edges, ~76 mm registration characters with regulation clearances.
- The territorial band now shows a traditional regional emblem depending on `plate_department`: Brittany, Occitania, Île-de-France, Provence, Corsica and Burgundy. Other departments show the number only. (The official modern region logos are protected designs and are not reproduced.)

## 2.6.0

### Fixes
- Map card: the dark-theme inversion filter is now applied to the OpenStreetMap raster tiles when the Home Assistant vector base map is unavailable (HA < 2026.9 or no WebGL2) and the card falls back to raster. Previously the `ha` vector style short-circuited the fallback check, leaving a light map on a dark dashboard.

## 2.5.0

### Changes
- The model illustrations and the `prefer_illustration` option are removed. The picture is your `image`, or the MyRenault photo from the [Renault Picture](https://github.com/juju35/ha-renault-picture) integration; without either, the card shows the Renault logo next to the name (or the car icon with `show_logo: false`). A `prefer_illustration` left in a configuration is ignored.

## 2.4.0

### Changes
- The built-in Espace and Captur pictures are removed. The picture is now the official MyRenault photo from the [Renault Picture](https://github.com/juju35/ha-renault-picture) integration, or the model illustration without it; a custom `image` still takes priority. The map card markers and popup use the MyRenault photo too. The card file is about 60 KB lighter.
- Larger vehicle picture (up to 150 px high instead of 116 px), so the MyRenault photo, whose render has wide transparent margins, reads better; the illustrations follow.
- Larger licence plate in the header (32 px high instead of 26 px).

## 2.3.0

### Features
- The vehicle picture is now the official MyRenault photo when the [Renault Picture](https://github.com/juju35/ha-renault-picture) integration is installed: the card finds its sensor on the vehicle's device, with no new option. Order: custom `image`, then the illustration with `prefer_illustration`, then the MyRenault photo, the built-in picture, the illustration.

## 2.2.0
### Changes
- Header: the Renault logo fills the same 40 px box as the icons of the other ha-* cards, in the vehicle card and the map card; the car badge shown without logo or picture is 40 px with a 24 px icon.
- Action buttons (Sound horn, Flash lights…) use the neutral tile colour; the button waiting for its confirmation tap is tinted with the accent colour instead of filled. Map card popup: the Directions button is tinted, Details is neutral.
- Header: 8 px between the header and the first element of the card (picture, illustration or chips).

### Maintenance
- README screenshots: 16 px frame on the theme background, vehicle card at 460 px, English in every shot (the dark ones were in French); the screenshot script logs page errors.

## 2.1.0

### Features
- New `prefer_illustration` option (YAML and visual editor): shows the model illustration even when a built-in picture exists (Espace, Captur). A custom `image` still takes priority.

## 2.0.0

### Features
- The vehicle picture now falls back to a built-in illustration chosen by body style (city, SUV, sedan, monospace, ludospace, van) when no custom `image` is set and no built-in picture matches the model. Priority is unchanged: custom image, then built-in picture, then illustration, all under `show_image`. The illustrations are original inline SVG artwork.


## 1.15.1

### Fixes
- After a reload of the Renault integration, or when the states come back after the registry, the card no longer stays without location or battery and the map card no longer shows "no vehicle" until the page is reloaded.
- The lock, charging and plug chips can be reached with Tab and open their more-info dialog with Enter or Space.
- No statistics request is sent before the lease has started.

### Changes
- Map card: a configured vehicle without a tracker no longer runs the discovery again on every update.

### Maintenance
- Regression tests for the entity resolution and the lease statistics; duplication check skips the tests.

## 1.15.0

### Changes
- Lease: when the allowance is exceeded, the status line gives the cost of the kilometres already over, next to that number of kilometres (it showed the cost of the projected excess). The projected cost is still in the "End of lease" details.
- Lease: the section stays hidden until the lease has started, instead of showing wrong figures.
- Map card: new `language` option (Français / English), also in the visual editor.

### Fixes
- Map card: an open vehicle popup no longer closes on every sensor update.
- Map card: the full screen button keeps working after the card has been removed and added back to the page.
- Button icons and entity ids from the configuration are escaped before display.
- Enter and Space open the more-info dialog of tiles, the location row and the data plan block.
- The fuel gauge no longer breaks when the fuel level is not a number.

### Maintenance
- CI hardened: actions pinned by commit SHA, read-only token permissions, Dependabot for action updates, duplication report annotated on pull requests; no duplicated code left.
- Unit tests (`npm test`, run in CI); entity resolution cached and the map editor no longer rebuilt on every update; README documents that `tile_attribution` is rendered as HTML.

## 1.14.3

### Changes
- Map card: same compact header as the other ha-* cards (16 px title, 12 px padding).

### Maintenance
- Neutral user name in the screenshot mock data; screenshots regenerated.

## 1.14.2

### Maintenance
- README: screenshots of the map card, light and dark.
- `npm run screenshots` also renders the map card, from OpenStreetMap tiles kept in `scripts/tiles`, so the screenshots can be made again without network.

## 1.14.1

### Maintenance
- Tooling only, no functional change: Biome linting, pre-commit and a Lint CI (duplication checks). Card source modernized (optional chaining, template literals), identical behavior.

## 1.14.0

### Changes
- More compact layout with the same information, like the other ha-* cards: 12 px card padding, 36 px header icon, 16 px name and 12 px subtitle, 11 px pills, tighter tiles and sections.
- Vehicle picture 170 → 116 px high, four tiles per row instead of three, plate 30 → 26 px, lower tiles, rows and buttons.

## 1.13.1

### Changes
- The station names on the map markers and in their popup use the 500 weight of the other ha-* cards instead of 600.
- HACS now asks for Home Assistant 2024.8 or later, the version that brought the sections view the card supports; the README says so under **Prerequisites**.

## 1.13.0

### Changes
- Lease folds like the stations of ha-carburants-france: a tap anywhere on the lease section unfolds or folds it (not only the header), a tap in the unfolded details does nothing, and a click anywhere else on the page folds it back to its default (`expand_lease`).

## 1.12.0

### What's new
- `expand_lease: true` (or **Lease expanded by default** in the visual editor) shows the lease details and chart unfolded, like the sections of ha-dockhand-card.

### Changes
- Lease chevron as in ha-dockhand-card: pointing right when folded, down when unfolded, with a short rotation.

## 1.11.2

### Fixes
- Lease: the tiles are tinted from the theme text colour, so they stay visible on themes with a transparent card background.

## 1.11.1

### Changes
- Lease: the target mileage today, the kilometres left this month and the monthly budget until the end are shown as tiles instead of lines of text, matching the unfolded tiles; shorter labels and end date.

## 1.11.0

### What's new
- Lease: the theoretical mileage expected today (odometer on the allowance line) next to the gap to it.
- Lease: kilometres left this month, out of the monthly allowance (prorated in the first and last month of the lease), from the kilometres driven since the 1st.

## 1.10.0

### What's new
- Lease: the folded section now shows how far above or below the allowance line you are today, and the kilometres per month left until the end of the lease.
- Lease: optional `lease.forecast: 90` or `30` projects the end of the lease from the pace of the last 90 or 30 days instead of the average since the start.
- Lease: optional `lease.extra_km_cost` (per km, in the Home Assistant currency) adds the estimated cost of the excess to the status.
- Lease: the unfolded section shows the pace, the end-of-lease projection and the current contract year (kilometres driven against the yearly allowance, projection at the end of the contract year) above the chart.
- Lease: contract year ticks on the progress bar.

## 1.9.1

### Development
- The built card is no longer committed in `dist/`: CI builds it on every push, and the release workflow builds it and attaches it to the release, which is where HACS downloads it from. The map libraries are now kept in `vendor/` and copied next to the card by the build. Nothing changes for users.

## 1.9.0

### What's new
- Optional lease (LOA) tracking: set `lease.start_date`, `lease.duration` (months), `lease.km_per_year` and optionally `lease.start_mileage`. The card shows the kilometres driven against the allowance, where you should be today, your yearly pace, the projected mileage at the end of the lease, and a status that is always visible: within the allowance (with the margin), projected excess, or allowance exceeded.
- Tap the lease header to unfold the mileage chart (actual, allowance, projection) built from the mileage sensor's long-term statistics; it is folded by default.
- Lease tracking panel in the visual editor, labels in English and French.

## 1.8.0

### Changes
- Low fuel / battery, warning chips and charging chip colors come from the Home Assistant theme (`--error-color`, `--warning-color`, `--success-color`) with the Home Assistant defaults as fallbacks.
- Chips, tiles, rows and fields use the same sizes and radii as the other ha-* cards (12px pills, 10px tiles, 12px labels); 40px badge.
- Map card title in 18px with the same padding as the other cards.

### Development
- The card source moves to `src/renault-card.js`; `npm run build` stamps the version from `package.json` into `dist/renault-card.js`, and CI checks that `dist/` is up to date.
- `npm run screenshots` renders the README screenshots with mock Renault vehicles.
- Releases are published when `version` in `package.json` has no tag yet.

## 1.7.1

### Changes
- New built-in pictures for the Renault Espace (Gris Schiste) and Captur (blue with a white roof), both facing right.

## 1.7.0

### What's new
- Full screen button on the map card, under the zoom buttons, like ha-carburants-france. It uses the browser's full screen mode, or fills the window on iPhone (close with the same button or Escape). Hide it with `show_fullscreen: false` or from the visual editor.

## 1.6.1

### Changes
- New built-in picture for the Renault Captur, facing the same way as the Espace.

## 1.6.0

### What's new
- New map card, `custom:renault-map-card`: your Renault vehicles on a map with their picture, name and range, a popup with the details and Directions / Details buttons, and a home marker.
- Same base maps as ha-carburants-france: Home Assistant's own vector map (light or dark), OpenStreetMap, OpenStreetMap France, IGN map and aerial photos, OpenTopoMap, CyclOSM, Esri satellite, or a custom tile URL.
- Visual editor for the map card, labels in English and French.

### Maintenance
- Leaflet 1.9.4 and MapLibre GL 6.14.0 ship in `dist/` as `.js` files, so HACS installs them with the card; releases now attach every `dist/*.js` file.

## 1.5.0

### What's new
- Renault logo next to the vehicle name, in the theme text colour: black on light themes, white on dark themes. Hide it with `show_logo: false` or from the visual editor.

## 1.4.0

### What's new
- The licence plate now looks like a real French plate: black frame, EU band with the circle of stars and F, condensed characters, and a right band with the department number.
- New `plate_department` option, also in the visual editor; the Breton flag is shown for 22, 29, 35 and 56.

## 1.3.1

### Changes
- New built-in picture for the Renault Captur.

## 1.3.0

### What's new
- Built-in pictures for the Renault Espace and Captur, picked from the vehicle model: no `image` needed for these two. `image` still replaces them, and `show_image: false` hides the picture.

### Changes
- The Espace picture's ground shadow is now translucent, so it no longer shows as a light strip on dark themes.

## 1.2.0

### What's new
- Click the Orange logo to open the Orange Internet On the move customer area in a new tab.

## 1.1.0

### Changes
- Orange logo in the Orange Internet On the move section header, and an orange data bar to match.

## 1.0.1

### Changes
- The data plan section, editor labels and README now use the full service name: Orange Internet On the move.

## 1.0.0

First public release.

### What's new
- Vehicle card for the Renault integration: range, fuel level, battery and charging, mileage, outside temperature, tyre pressure, lock and door status, whatever your car exposes.
- Pick the vehicle once: every entity is found automatically from the device (English or French entity IDs), and the main ones can be overridden.
- Vehicle picture, French licence plate badge, fuel gauge when the tank capacity is set, and a low range warning.
- Location with the time of the last update; tap it to open the map.
- Action buttons for every button the integration provides (horn, flash lights, air conditioning, charge), pressed with a confirmation tap, and the charge mode picker for electric cars.
- Optional Orange Internet On the move section: data left, percentage, renewal or expiry date, found automatically from the vehicle model.
- Visual editor in the dashboard UI, labels in English and French.
- Light and dark theme compatible, installable via HACS.
