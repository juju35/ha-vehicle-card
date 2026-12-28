// ── French licence plate (SVG, 520 × 110 mm proportions) ────────────────────
// Department → traditional public-domain emblem drawn in the territorial band.
// Official modern region logos are protected designs and are not reproduced;
// departments whose region has no traditional emblem show the number only.
import { rnEsc } from "./i18n-helpers.js";

export var RN_DEPT_EMBLEM = {};
(() => {
  var m = {
    bzh: ['22', '29', '35', '56'],
    occ: ['09', '11', '12', '30', '31', '32', '34', '46', '48', '65', '66', '81', '82'],
    idf: ['75', '77', '78', '91', '92', '93', '94', '95'],
    prv: ['04', '05', '06', '13', '83', '84'],
    cor: ['2A', '2B', '20'],
    bgn: ['21', '25', '39', '58', '70', '71', '89', '90'],
  };
  for (var k in m) for (var i = 0; i < m[k].length; i++) RN_DEPT_EMBLEM[m[k][i]] = k;
})();

export function rnStar(cx, cy, r) {
  var pts = [];
  for (var i = 0; i < 10; i++) {
    var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.4 : r;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return `<polygon points="${pts.join(' ')}"/>`;
}

// Gwenn-ha-du: 9 stripes, ermine canton.
export function rnBreizhFlag(x, y, w, h) {
  var out = `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>`;
  var sh = h / 9;
  for (var i = 0; i < 9; i += 2) out += `<rect x="${x}" y="${(y + i * sh).toFixed(2)}" width="${w}" height="${sh.toFixed(2)}" fill="#000"/>`;
  var cw = w * 0.42, ch = sh * 5;
  out += `<rect x="${x}" y="${y}" width="${cw.toFixed(2)}" height="${ch.toFixed(2)}" fill="#fff"/>`;
  for (var r = 0; r < 3; r++) for (var c2 = 0; c2 < 3; c2++) {
    if ((r + c2) % 2) continue;
    out += `<circle cx="${(x + cw * (c2 + 0.5) / 3).toFixed(2)}" cy="${(y + ch * (r + 0.5) / 3).toFixed(2)}" r="${(sh * 0.45).toFixed(2)}" fill="#000"/>`;
  }
  return `${out}<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#fff" stroke-width="0.8"/></g>`;
}

// Croix occitane: yellow cross pattée with 12 pommels on red.
export function rnOccitanFlag(x, y, w, h) {
  var cx = x + w / 2, cy = y + h / 2, s = Math.min(w, h);
  var arm = s * 0.16, L = s * 0.4, flare = s * 0.3, r = s * 0.055;
  var out = `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#c8102e"/><g transform="translate(${cx} ${cy})" fill="#ffd200">`;
  for (var i = 0; i < 4; i++) {
    out += `<g transform="rotate(${i * 90})"><path d="M ${-arm / 2} 0 L ${-flare / 2} ${-L} L ${flare / 2} ${-L} L ${arm / 2} 0 Z"/>`;
    out += `<circle cx="${-flare / 2}" cy="${-L - r * 1.4}" r="${r}"/><circle cx="0" cy="${-L - r * 1.4}" r="${r}"/><circle cx="${flare / 2}" cy="${-L - r * 1.4}" r="${r}"/></g>`;
  }
  return `${out}</g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#fff" stroke-width="0.8"/></g>`;
}

// Heraldic fleur-de-lys, drawn in a 10 × 12 box centred on (0, 0).
export var RN_LYS = '<path d="M0,-6 C1.4,-4 1.4,-1.6 0,0.6 C-1.4,-1.6 -1.4,-4 0,-6 Z' +
  ' M-4.6,-2.4 C-2.4,-2.6 -1.2,-1 -0.9,0.6 L-3,0.6 C-4.6,-0.2 -5.2,-1.2 -4.6,-2.4 Z' +
  ' M4.6,-2.4 C2.4,-2.6 1.2,-1 0.9,0.6 L3,0.6 C4.6,-0.2 5.2,-1.2 4.6,-2.4 Z' +
  ' M-3.4,1.4 H3.4 V2.6 H-3.4 Z M-1,3.4 C-0.4,4.6 0.4,4.6 1,3.4 L1.2,5.6 H-1.2 Z"/>';

// Île-de-France: azure, three gold fleurs-de-lys (2 + 1).
export function rnIdfFlag(x, y, w, h) {
  var out = `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#003da5"/><g fill="#ffd200">`;
  var pts = [[0.27, 0.3], [0.73, 0.3], [0.5, 0.73]];
  for (var i = 0; i < 3; i++) out += `<g transform="translate(${(x + w * pts[i][0]).toFixed(2)} ${(y + h * pts[i][1]).toFixed(2)}) scale(${(h / 23).toFixed(3)})">${RN_LYS}</g>`;
  return `${out}</g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#fff" stroke-width="0.8"/></g>`;
}

// Provence: or, four pallets gules.
export function rnProvenceFlag(x, y, w, h) {
  var out = `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffd200"/>`;
  var pw = w / 9;
  for (var i = 0; i < 4; i++) out += `<rect x="${(x + pw * (2 * i + 1)).toFixed(2)}" y="${y}" width="${pw.toFixed(2)}" height="${h}" fill="#c8102e"/>`;
  return `${out}<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#fff" stroke-width="0.8"/></g>`;
}

// Corsica: white, black Moor's head with white bandana.
export function rnCorsicaFlag(x, y, w, h) {
  var s = h / 32;
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>` +
    `<g transform="translate(${(x + w / 2).toFixed(2)} ${(y + h / 2).toFixed(2)}) scale(${s.toFixed(3)})">` +
    '<path fill="#000" d="M0,-11 C6,-11 9,-6.5 9,-1.5 C9,3.5 7,7 5,8.5 L5,11 L-3,11 C-3,9.5 -3.4,8.4 -4.2,7.4 L-7,7.4 L-5.2,4.8 C-7.4,4.2 -8.6,2.6 -8.2,0.8 L-9.6,-0.4 L-8,-1.2 L-8.8,-3 L-7,-3.2 C-6,-8 -3.6,-11 0,-11 Z"/>' +
    '<path fill="#fff" d="M-8.6,-5.6 L8.8,-8 L9.2,-4.6 L-8.2,-2.2 Z M8,-7.6 L12,-9.8 L12.4,-6.6 L8.4,-4.4 Z"/>' +
    `</g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#bbb" stroke-width="0.8"/></g>`;
}

// Burgundy (ancient): bendy of six, or and azure, within a bordure gules.
export function rnBurgundyFlag(x, y, w, h) {
  var out = `<g><clipPath id="rn-bgn"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath>` +
    `<g clip-path="url(#rn-bgn)"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffd200"/>`;
  var bw = (w + h) / 6;
  for (var i = 0; i < 7; i += 2) {
    var x0 = x - h + i * bw;
    out += `<path d="M${x0.toFixed(2)} ${y + h} l${h} ${-h} l${bw.toFixed(2)} 0 l${-h} ${h} Z" fill="#003da5"/>`;
  }
  return `${out}</g><rect x="${(x + 1).toFixed(2)}" y="${(y + 1).toFixed(2)}" width="${w - 2}" height="${h - 2}" fill="none" stroke="#c8102e" stroke-width="2.4"/>` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#fff" stroke-width="0.8"/></g>`;
}

export function rnDeptEmblem(dept, x, y, w, h) {
  switch (RN_DEPT_EMBLEM[dept]) {
    case 'bzh': return rnBreizhFlag(x, y, w, h);
    case 'occ': return rnOccitanFlag(x, y, w, h);
    case 'idf': return rnIdfFlag(x, y, w, h);
    case 'prv': return rnProvenceFlag(x, y, w, h);
    case 'cor': return rnCorsicaFlag(x, y, w, h);
    case 'bgn': return rnBurgundyFlag(x, y, w, h);
    default: return '';
  }
}

// Plate styles by country (plate_country): the EU distinguishing sign, the background and character colours, and the
// bands each country draws. Plates keep the 520 × 110 mm proportions of the French one (1 unit = 1 mm).
//   band: 'eu' (EU band with the code), 'uk' (Union flag over UK), 'ch' (Swiss flag), 'flag' (blue band with the code, under
//   `flag` when the flag is only stripes or a Nordic cross: one with arms or finer details is left out), none (no left band)
//   ev: the characters of an electric car (plate_ev)
//   right: 'blue' | 'yellow' (blank right band), 'dept' (French department band)
export var RN_PLATE_COUNTRIES = {
  F: { band: 'eu', right: 'dept' },
  B: { band: 'eu', fg: '#a6192e' },
  L: { band: 'eu', bg: '#ffd200' },
  D: { band: 'eu' },
  NL: { band: 'eu', bg: '#ffd200' },
  I: { band: 'eu', right: 'blue' },
  E: { band: 'eu' },
  P: { band: 'eu', right: 'yellow' },
  A: { band: 'eu', stripes: '#c8102e' },
  PL: { band: 'eu' },
  UK: { band: 'uk' },
  CH: { band: 'ch' },
  UA: { band: 'flag', flag: ['h', '#0057b7', '#ffd700'], ev: '#008a3e' },
  N: { band: 'flag', flag: ['nordic', '#ba0c2f', '#ffffff', '#00205b'] },
  IS: { band: 'flag', flag: ['nordic', '#02529c', '#ffffff', '#dc1e35'] },
  MC: { band: 'flag', flag: ['h', '#ce1126', '#ffffff'] },
  MD: { band: 'flag', flag: ['v', '#0046ae', '#ffd200', '#cc092f'] },
  SRB: { band: 'flag', flag: ['h', '#c6363c', '#0c4076', '#ffffff'] },
  RUS: { band: 'flag', flag: ['h', '#ffffff', '#0039a6', '#d52b1e'] },
  BY: { band: 'flag', flag: ['h', '#c8313e', '#4aa657'] },
  AM: { band: 'flag', flag: ['h', '#d90012', '#0033a0', '#f2a800'] },
  AZ: { band: 'flag', flag: ['h', '#00b5e2', '#ef3340', '#509e2f'] },
  AND: { band: 'flag', flag: ['v', '#10069f', '#fedf00', '#d50032'] },
  FL: { band: 'flag', flag: ['h', '#002b7f', '#cf142b'] },
  RSM: { band: 'flag', flag: ['h', '#ffffff', '#5eb6e4'] },
  AL: { band: 'flag' },
  BIH: { band: 'flag' },
  GE: { band: 'flag' },
  MNE: { band: 'flag' },
  NMK: { band: 'flag' },
  TR: { band: 'flag' },
  NONE: {},
};
// ISO 3166 codes accepted for the signs that differ from them.
export var RN_PLATE_ALIASES = { FR: 'F', BE: 'B', LU: 'L', DE: 'D', IT: 'I', ES: 'E', PT: 'P', AT: 'A', GB: 'UK',
  EE: 'EST', FI: 'FIN', HU: 'H', IE: 'IRL', MT: 'M', SE: 'S', SI: 'SLO',
  NO: 'N', RS: 'SRB', RU: 'RUS', AD: 'AND', LI: 'FL', SM: 'RSM', BA: 'BIH', ME: 'MNE', MK: 'NMK', GENERIC: 'NONE', OTHER: 'NONE' };
// The ISO region of each sign, for the country's name in the visual editor (Intl.DisplayNames).
export var RN_PLATE_REGIONS = { F: 'FR', B: 'BE', L: 'LU', D: 'DE', NL: 'NL', I: 'IT', E: 'ES', P: 'PT', A: 'AT', PL: 'PL', UK: 'GB', CH: 'CH',
  BG: 'BG', HR: 'HR', CY: 'CY', CZ: 'CZ', DK: 'DK', EST: 'EE', FIN: 'FI', GR: 'GR', H: 'HU', IRL: 'IE', LV: 'LV', LT: 'LT', M: 'MT', RO: 'RO', SK: 'SK', SLO: 'SI', S: 'SE',
  UA: 'UA', N: 'NO', IS: 'IS', MC: 'MC', MD: 'MD', SRB: 'RS', RUS: 'RU', BY: 'BY', AM: 'AM', AZ: 'AZ', AND: 'AD', FL: 'LI', RSM: 'SM', AL: 'AL', BIH: 'BA', GE: 'GE', MNE: 'ME', NMK: 'MK', TR: 'TR' };

// The plate_country option → its sign: a known country, NONE (no band), or any other 1-3 letter code (EU band
// with that code). Empty → F, the French plate the card always drew.
export function rnPlateCountry(value) {
  var c = String(value == null ? '' : value).trim().toUpperCase();
  if (!c) return 'F';
  c = RN_PLATE_ALIASES[c] || c;
  return (RN_PLATE_COUNTRIES[c] || /^[A-Z]{1,3}$/.test(c)) ? c : 'F';
}

// A registration written as on that country's plates, when it matches its usual format; null otherwise.
export var RN_PLATE_FORMATS = {
  F: [/^([A-Z]{2})(\d{3})([A-Z]{2})$/, '$1-$2-$3'],
  B: [/^(\d)([A-Z]{3})(\d{3})$/, '$1-$2-$3'],
  L: [/^([A-Z]{2})(\d{4})$/, '$1 $2'],
  I: [/^([A-Z]{2})(\d{3})([A-Z]{2})$/, '$1 $2 $3'],
  E: [/^(\d{4})([A-Z]{3})$/, '$1 $2'],
  P: [/^([A-Z0-9]{2})([A-Z0-9]{2})([A-Z0-9]{2})$/, '$1-$2-$3'],
  UK: [/^([A-Z]{2}\d{2})([A-Z]{3})$/, '$1 $2'],
  CH: [/^([A-Z]{2})(\d{1,6})$/, '$1 $2'],
};
export function rnPlateFormat(text, country) {
  var f = RN_PLATE_FORMATS[country || 'F'];
  var t = String(text || '').replace(/[\s-]/g, '').toUpperCase();
  return f && f[0].test(t) ? t.replace(f[0], f[1]) : null;
}

// Union flag (simplified), for the UK band.
export function rnUnionFlag(x, y, w, h) {
  var c = `x="${x}" y="${y}" width="${w}" height="${h}"`;
  return `<g><clipPath id="rn-uk"><rect ${c}/></clipPath><g clip-path="url(#rn-uk)"><rect ${c} fill="#012169"/>` +
    `<path d="M${x} ${y} L${x + w} ${y + h} M${x + w} ${y} L${x} ${y + h}" stroke="#fff" stroke-width="${(h / 5).toFixed(2)}"/>` +
    `<path d="M${x} ${y} L${x + w} ${y + h} M${x + w} ${y} L${x} ${y + h}" stroke="#c8102e" stroke-width="${(h / 15).toFixed(2)}"/>` +
    `<path d="M${x + w / 2} ${y} V${y + h} M${x} ${y + h / 2} H${x + w}" stroke="#fff" stroke-width="${(h / 3).toFixed(2)}"/>` +
    `<path d="M${x + w / 2} ${y} V${y + h} M${x} ${y + h / 2} H${x + w}" stroke="#c8102e" stroke-width="${(h / 5).toFixed(2)}"/></g></g>`;
}

// Swiss flag: white cross on red, square.
export function rnSwissFlag(x, y, s) {
  var a = s / 32;
  return `<g><rect x="${x}" y="${y}" width="${s}" height="${s}" fill="#da291c"/><path fill="#fff" d="M${x + 13 * a} ${y + 6 * a} h${6 * a} v${7 * a} h${7 * a} v${6 * a} h${-7 * a} v${7 * a} h${-6 * a} v${-7 * a} h${-7 * a} v${-6 * a} h${7 * a} Z"/></g>`;
}

// A flag made of equal stripes, horizontal ('h') or vertical ('v'), or of a Nordic cross ('nordic': field, cross, inner cross).
export function rnBandFlag(spec, x, y, w, h) {
  var kind = spec[0], cols = spec.slice(1), n = cols.length;
  var rect = (rx, ry, rw, rh, col) => `<rect x="${rx.toFixed(2)}" y="${ry.toFixed(2)}" width="${rw.toFixed(2)}" height="${rh.toFixed(2)}" fill="${col}"/>`;
  var out;
  if (kind === 'nordic') {
    var bar = (col, t) => rect(x, y + (h - t) / 2, w, t, col) + rect(x + w * 0.38 - t / 2, y, t, h, col);
    out = rect(x, y, w, h, cols[0]) + bar(cols[1], h * 0.22) + bar(cols[2], h * 0.1);
  } else {
    out = cols.map((col, i) => (kind === 'h' ? rect(x, y + i * h / n, w, h / n, col) : rect(x + i * w / n, y, w / n, h, col))).join('');
  }
  return `<g>${out}<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#fff" stroke-width="0.8"/></g>`;
}

// Regulation dimensions (arrêté du 9 février 2009, 520 × 110 mm plate, 1 unit = 1 mm):
// usable area 510 × 100 (5 mm border), blue bands 45 × 100 flush with the usable
// edges (spacing 0), characters ≈ 76 mm high with ≥ 5 mm clearance to bands/edges.
// Other countries keep these proportions with their own colours and bands (rnPlateCountry).
export function rnPlateSvg(plate, dept, country, ev) {
  var code = rnPlateCountry(country);
  var spec = RN_PLATE_COUNTRIES[code] || { band: 'eu' };
  var blue = '#003da5', yellow = '#ffd200', bg = spec.bg || '#fff', fg = (ev && spec.ev) || spec.fg || '#111';
  var left = '';
  if (spec.band === 'eu' || spec.band === 'flag') {
    // EU emblem: ring of 12 stars centred in the 45 mm euroband, the country's sign below; its flag outside the EU.
    var stars = '';
    if (spec.band === 'eu') for (var i = 0; i < 12; i++) {
      var a = i * Math.PI / 6;
      stars += rnStar(27.5 + 13 * Math.cos(a), 31 + 13 * Math.sin(a), 3.4);
    }
    left = '<path d="M9 5 H50 V105 H9 a4 4 0 0 1 -4 -4 V9 a4 4 0 0 1 4 -4 Z" fill="' + blue + '"/>' +
      (stars ? '<g fill="' + yellow + '">' + stars + '</g>' : spec.flag ? rnBandFlag(spec.flag, 12, 13, 31, 24) : '') +
      '<text x="27.5" y="96" text-anchor="middle" fill="#fff" font-size="' + (code.length > 1 ? 34 : 42) + '" font-weight="700" font-family="Arial,sans-serif"' +
      (code.length > 1 ? ' textLength="' + (code.length > 2 ? 38 : 34) + '" lengthAdjust="spacingAndGlyphs"' : '') + '>' + rnEsc(code) + '</text>';
  } else if (spec.band === 'uk') {
    left = rnUnionFlag(10, 14, 35, 24) +
      '<text x="27.5" y="92" text-anchor="middle" fill="' + fg + '" font-size="34" font-weight="700" font-family="Arial,sans-serif" textLength="34" lengthAdjust="spacingAndGlyphs">UK</text>';
  } else if (spec.band === 'ch') {
    left = rnSwissFlag(12, 39, 32);
  }
  var right = '';
  if (spec.right === 'dept') {
    right = '<path d="M470 5 H511 a4 4 0 0 1 4 4 V101 a4 4 0 0 1 -4 4 H470 Z" fill="' + blue + '"/>';
    if (dept) {
      var d = String(dept).toUpperCase();
      var emblem = rnDeptEmblem(d, 474, 11, 37, 26);
      right += emblem +
        '<text x="492.5" y="' + (emblem ? 90 : 72) + '" text-anchor="middle" fill="#fff" font-size="' + (emblem ? 42 : 50) + '" font-weight="700"' +
        ' font-family="\'Roboto Condensed\',\'Arial Narrow\',Arial,sans-serif" textLength="' + (d.length > 2 ? 37 : 32) + '" lengthAdjust="spacingAndGlyphs">' + rnEsc(d) + '</text>';
    }
  } else if (spec.right) {
    right = '<path d="M470 5 H511 a4 4 0 0 1 4 4 V101 a4 4 0 0 1 -4 4 H470 Z" fill="' + (spec.right === 'yellow' ? yellow : blue) + '"/>';
  }
  var stripes = spec.stripes
    ? '<clipPath id="rn-plate-in"><rect x="5" y="5" width="510" height="100" rx="4"/></clipPath><g clip-path="url(#rn-plate-in)" fill="' + spec.stripes + '">' +
      '<rect x="5" y="5" width="510" height="12"/><rect x="5" y="93" width="510" height="12"/></g>'
    : '';
  // Registration: ≈ 76 mm cap height (smaller between Austria's stripes), centred between the bands with ≥ 5 mm clearance.
  var x0 = spec.band ? 50 : 5, x1 = right ? 470 : 515, room = x1 - x0 - 20;
  var size = stripes ? 88 : 107, y = stripes ? 87 : 93;
  return '<svg class="plate" viewBox="0 0 520 110" role="img" aria-label="' + rnEsc(plate) + '" xmlns="http://www.w3.org/2000/svg">' +
    '<rect x="0" y="0" width="520" height="110" rx="8" fill="#111"/>' +
    '<rect x="5" y="5" width="510" height="100" rx="4" fill="' + bg + '"/>' + stripes + left + right +
    '<text x="' + (x0 + x1) / 2 + '" y="' + y + '" text-anchor="middle" fill="' + fg + '" font-size="' + size + '" font-weight="700"' +
    ' font-family="\'Roboto Condensed\',\'Arial Narrow\',\'DIN Condensed\',Arial,sans-serif" textLength="' + Math.min(room, Math.max(1, String(plate).length) * (stripes ? 47 : 57)) + '" lengthAdjust="spacingAndGlyphs">' + rnEsc(plate) + '</text>' +
    '</svg>';
}

// French SIV plate "GW782EN" → "GW-782-EN"
export function rnPlate(text) {
  return rnPlateFormat(text, 'F');
}

// The plate read from the device name: only for the formats too specific to be mistaken for a model name
// (Portugal's, Luxembourg's and Switzerland's would match "MODEL3", "EV6"…).
export var RN_PLATE_FROM_NAME = ['F', 'B', 'I', 'E', 'UK'];
export function rnPlateFromName(name, country) {
  var c = rnPlateCountry(country);
  return RN_PLATE_FROM_NAME.indexOf(c) >= 0 ? rnPlateFormat(name, c) : null;
}

// The plate option, typed by hand for an integration that does not give it: a registration in the country's usual
// format is written as on its plates (French SIV with its dashes…), any other is shown as typed (in capitals).
export function rnPlateOption(text, country) {
  var t = String(text == null ? '' : text).trim().toUpperCase();
  return t ? (rnPlateFormat(t, rnPlateCountry(country)) || t) : null;
}

// extra_tiles: entity IDs, or { entity, name, icon, bar, tap_action, hold_action }.
export function rnExtraTiles(config) {
  return (Array.isArray(config.extra_tiles) ? config.extra_tiles : [])
    .map((x) => (typeof x === 'string' ? { entity: x } : x && typeof x === 'object' ? x : null))
    .filter((x) => x && typeof x.entity === 'string' && x.entity);
}

// An extra tile's icon when neither the tile, the entity nor the registry gives one.
export var RN_CLASS_ICONS = {
  speed: 'mdi:speedometer', temperature: 'mdi:thermometer', battery: 'mdi:battery', distance: 'mdi:map-marker-distance',
  pressure: 'mdi:gauge', voltage: 'mdi:flash', current: 'mdi:current-ac', power: 'mdi:flash', energy: 'mdi:lightning-bolt',
  volume: 'mdi:gas-station', volume_storage: 'mdi:gas-station', duration: 'mdi:timer-outline', timestamp: 'mdi:clock-outline',
  door: 'mdi:car-door', lock: 'mdi:lock', window: 'mdi:car-door', problem: 'mdi:alert-circle-outline', safety: 'mdi:shield-alert-outline',
  connectivity: 'mdi:wifi', moving: 'mdi:car-arrow-right', plug: 'mdi:power-plug', battery_charging: 'mdi:battery-charging',
};
export var RN_DOMAIN_ICONS = {
  alarm_control_panel: 'mdi:shield-car', lock: 'mdi:lock', device_tracker: 'mdi:map-marker', switch: 'mdi:toggle-switch-outline',
  binary_sensor: 'mdi:checkbox-blank-circle-outline', climate: 'mdi:air-conditioner', number: 'mdi:ray-vertex', select: 'mdi:format-list-bulleted',
};
export function rnEntityIcon(id, st, reg) {
  return st?.attributes.icon || reg?.icon || RN_CLASS_ICONS[st?.attributes.device_class] || RN_DOMAIN_ICONS[String(id).split('.')[0]] || 'mdi:information-outline';
}

export var RN_BUTTON_ICONS = [
  [/(horn|honk|klaxon|buzzer)/, 'mdi:bullhorn'],
  [/(flash|light|phare|hazard)/, 'mdi:car-light-high'],
  [/(engine_stop|remote_stop)/, 'mdi:engine-off'],
  [/(engine_start|remote_start)/, 'mdi:engine'],
  [/(air_conditioner|climatisation|climati[sz]ation|hvac|preheat|precondition)/, 'mdi:air-conditioner'],
  [/(stop_charge|charge_stop|arreter_la_charge)/, 'mdi:power-plug-off'],
  [/(start_charge|charge)/, 'mdi:ev-station'],
  [/unlock/, 'mdi:lock-open-variant-outline'],
  [/lock/, 'mdi:lock-outline'],
  [/(refresh|wake)/, 'mdi:refresh'],
];
