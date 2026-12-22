// ── Drawing ──────────────────────────────────────────────────────────────────
// A small pen for the illustrated headers: shapes and gradients gathered in one SVG fragment, with ids unique to the
// card (`uid`), so that several cards on a page never share a gradient. The last argument of each shape holds its
// optional attributes: s stroke, w width, o opacity, da dashes, cap, t transform, cls class.
const INK_ATTR = { s: "stroke", w: "stroke-width", o: "opacity", da: "stroke-dasharray", cap: "stroke-linecap", j: "stroke-linejoin", t: "transform", cls: "class" };
const inkAttrs = (k = {}) => Object.entries(k).map(([a, v]) => ` ${INK_ATTR[a]}="${v}"`).join("");
const ink1 = (v) => Math.round(v * 10) / 10;

export class Ink {
  constructor(uid) {
    this.uid = uid;
    this.defs = [];
    this.body = [];
  }

  _id() {
    return `${this.uid}${this.defs.length}`;
  }

  // A gradient from top to bottom ({ h: true }: left to right); a stop is a colour, or [colour, opacity].
  lg(stops, { h = false } = {}) {
    const id = this._id();
    const dots = stops.map((c, i) => {
      const at = ink1(i / (stops.length - 1));
      return Array.isArray(c) ? `<stop offset="${at}" stop-color="${c[0]}" stop-opacity="${c[1]}"/>` : `<stop offset="${at}" stop-color="${c}"/>`;
    });
    this.defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="${h ? 1 : 0}" y2="${h ? 0 : 1}">${dots.join("")}</linearGradient>`);
    return `url(#${id})`;
  }

  // A soft light around a point.
  glow(color, o = 0.8) {
    const id = this._id();
    const stop = (at, op) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${op}"/>`;
    this.defs.push(`<radialGradient id="${id}">${stop(0, o)}${stop(0.45, ink1(o * 3.5) / 10)}${stop(1, 0)}</radialGradient>`);
    return `url(#${id})`;
  }

  path(d, fill, k) {
    this.body.push(`<path d="${d}" fill="${fill}"${inkAttrs(k)}/>`);
  }

  line(d, color, w = 1, k = {}) {
    this.path(d, "none", { s: color, w, cap: "round", j: "round", ...k });
  }

  rect(x, y, w, h, fill, rx = 0, k = {}) {
    this.body.push(`<rect x="${ink1(x)}" y="${ink1(y)}" width="${w}" height="${h}" fill="${fill}"${rx ? ` rx="${rx}"` : ""}${inkAttrs(k)}/>`);
  }

  circle(x, y, r, fill, k) {
    this.body.push(`<circle cx="${ink1(x)}" cy="${ink1(y)}" r="${r}" fill="${fill}"${inkAttrs(k)}/>`);
  }

  oval(x, y, a, b, fill, k) {
    this.body.push(`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${fill}"${inkAttrs(k)}/>`);
  }

  // Everything drawn by `draw` in a group.
  group(attrs, draw) {
    this.body.push(`<g${inkAttrs(attrs)}>`);
    draw();
    this.body.push("</g>");
  }

  svg() {
    return `<defs>${this.defs.join("")}</defs>${this.body.join("")}`;
  }
}
