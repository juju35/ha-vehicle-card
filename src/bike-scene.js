// ── E-bike drawings ──────────────────────────────────────────────────────────
// The bike of the header and of the card's body, and the street it is parked in. Day or night, and four states:
// lock (at a stand, padlock closed), ride, alarm (leaning, with sound waves) and low (its battery almost empty).
import { Ink } from "./ink.js";

const BK_FRAME = ["#36b795", "#1c7f68", "#125a4b"];
const BK_SHINE = "#a5ecd5";

const bkWheel = (k, cx, night, ride) => {
  const steel = night ? "#c7d0da" : "#9aa6b3";
  k.circle(cx, 85, 30, "none", { s: "#161b22", w: 5.4 });
  k.circle(cx, 85, 32.4, "none", { s: night ? "#4c5766" : "#3b434e", w: 0.8 });
  k.circle(cx, 85, 26.4, "none", { s: k.lg(["#eef2f6", "#8e9aa7"]), w: 1.8 });
  if (ride) k.circle(cx, 85, 25, "#b9c6d4", { o: 0.22 });
  let spokes = "";
  for (let a = 0; a < 20; a++) {
    const q = (a * Math.PI) / 10;
    const q2 = q + (a % 2 ? 0.24 : -0.24);
    spokes += `M${(cx + 4 * Math.cos(q2)).toFixed(1)} ${(85 + 4 * Math.sin(q2)).toFixed(1)}L${(cx + 26 * Math.cos(q)).toFixed(1)} ${(85 + 26 * Math.sin(q)).toFixed(1)}`;
  }
  k.path(spokes, "none", { s: steel, w: 0.45, o: ride ? 0.5 : 0.95 });
  k.circle(cx, 85, 8, "none", { s: "#aeb9c5", w: 1.5 });
  k.circle(cx, 85, 4.2, k.lg(["#eef2f6", "#76828f"]));
  k.circle(cx, 85, 1.5, "#242c36");
};

const bkLuggage = (k, night) => {
  k.line("M12 46H72M22 46L39 82M52 46L42 82", night ? "#8b97a6" : "#3a434e", 2);
  k.path("M20 49H52Q54 49 53.500 52L51 72Q50.500 75 47.500 75H25Q22 75 21.600 72L18.500 52Q18 49 20 49Z", k.lg(["#b77f4c", "#7c4f2a"]));
  k.path("M19 50H53L51.500 60Q36 64 20.500 60Z", k.lg(["#cb935d", "#94602f"]));
  k.line("M28 50V66M44 50V66", "#5d3a1c", 2);
  k.rect(26, 63.5, 4, 4, "#e2bd6b", 0.8);
  k.rect(42, 63.5, 4, 4, "#e2bd6b", 0.8);
  k.rect(6, 45, 6, 9, "#d8392e", 2);
  k.circle(9, 49.5, 8, k.glow("#ff5a4d", 0.6));
};

const bkFrame = (k, night, level) => {
  const green = k.lg(BK_FRAME);
  for (const d of ["M5 77A35.500 35.500 0 0 1 67 62", "M130 66A35.500 35.500 0 0 1 185 60"]) {
    k.line(d, BK_FRAME[1], 3.4);
    k.line(d, BK_SHINE, 0.7, { o: 0.7 });
  }
  k.line("M94 86L40 85M80 44L40 85", BK_FRAME[1], 4);
  k.line("M94 85L42 84", BK_SHINE, 0.7, { o: 0.6 });
  k.line("M92 86L77 33", green, 6);
  k.line("M80 45Q112 47 143 36", BK_FRAME[0], 5.4);
  k.line("M83 44Q112 45.500 141 35.500", BK_SHINE, 1, { o: 0.8 });
  // The battery in the down tube, one light per fifth.
  k.line("M145 45L95 84", green, 12);
  k.line("M141 43L95 79", BK_SHINE, 1.2, { o: 0.8 });
  k.line("M138.500 51L104 78", "#0f141a", 7);
  k.line("M137 49.800L104 75.600", "#4a5663", 0.8, { o: 0.9 });
  const light = level > 0.2 ? "#5fe0a0" : "#ffb648";
  for (let i = 0; i < 5; i++) {
    const [x, y] = [109 + i * 6, 74.2 - i * 4.7];
    const on = i === 0 || (i + 0.5) / 5 < level;
    if (on) k.circle(x, y, 4, k.glow(light));
    k.circle(x, y, 1.6, on ? light : "#47505d");
  }
  k.line("M141.500 29L147 50", green, 8);
  k.line("M147 49Q152 66 160 85", night ? "#9aa6b3" : "#59646f", 4.6);
  k.line("M148 52Q152.500 67 159 82", "#e6ebf0", 0.9, { o: 0.8 });
};

const bkFront = (k, night) => {
  const dark = night ? "#77828f" : "#242c36";
  k.line("M141.500 30L138.500 17Q132 11 121 15.500", night ? "#97a3b0" : "#39424d", 3.2);
  k.line("M131 13L119 16.500", "#8a5a33", 5.6);
  k.line("M130 12L121 14.600", "#c58f5e", 0.9);
  k.line("M137 18Q150 24 149 44M137 18Q158 30 154 62", dark, 0.8, { o: 0.8 });
  k.rect(134.5, 8.6, 11, 6.6, "#12181f", 1.8, { t: "rotate(10 140 12)" });
  k.rect(136, 9.8, 8, 4, "#7fe3ff", 0.8, { t: "rotate(10 140 12)" });
  k.path("M151 24H181L177 46H156Z", k.lg(["#d9ab72", "#a87440"]));
  let wicker = "";
  for (let i = 0; i < 5; i++) wicker += `M${(153.5 + i * 6.2).toFixed(1)} 25L${(157 + i * 4.7).toFixed(1)} 45.5`;
  k.line(wicker, "#7f5429", 0.7);
  for (let i = 0; i < 4; i++) k.line(`M${152 + i} ${(29 + i * 4.6).toFixed(1)}H${180 - i}`, "#efca97", 0.8, { o: 0.8 });
  k.line("M150.500 24H181.500", "#8b5c2f", 2.2);
  for (const [x, y, c] of [[157, 20, "#ff9fb0"], [164, 17, "#ffd766"], [171, 19.5, "#ffffff"], [176, 17.5, "#c8a5ff"], [161, 14.5, "#ffffff"]]) {
    k.line(`M${x} ${y}L165 26`, "#3f8a5a", 0.8);
    for (let a = 0; a < 5; a++) k.circle(x + 1.9 * Math.cos(a * 1.2566), y + 1.9 * Math.sin(a * 1.2566), 1.6, c);
    k.circle(x, y, 1.2, "#f2a93b");
  }
  k.path("M151 47H158Q161 49.500 158 53H151Q149 50 151 47Z", night ? "#5b6672" : "#242c36");
  k.oval(159, 50, 1.8, 2.8, "#fff3c4");
};

const bkSeatAndDrive = (k, night, ride) => {
  k.line("M77 34L75 26", "#c7d0da", 3.8);
  k.path("M56 22Q66 16.500 78 20.500Q88 22 93 24.500Q95 28 88 28.300Q76 27.500 68 31Q57 31.500 56 22Z", k.lg(["#b06f3e", "#6f4122"]));
  k.line("M59 22.500Q67 18.800 77 22", "#e0a473", 0.9);
  k.line("M40 80.500L92 76M40 89.500L92 96", "#67727e", 1.4, { da: "1.8 1.1" });
  k.path("M50 79L90 73.500Q97 73.500 98 80L52 82.500Z", k.lg(BK_FRAME), { o: 0.95 });
  k.circle(94, 86, 11, k.lg(["#4e5a67", "#1a2027"]));
  k.circle(94, 86, 11, "none", { s: "#c7d0da", w: 1.2, da: "1.6 1.3" });
  k.circle(94, 86, 2.4, "#dfe6ec");
  k.line("M94 86L105 101", "#c7d0da", 3.4);
  k.rect(99, 100.5, 13, 4, night ? "#8895a3" : "#2b333d", 1.4);
  if (!ride) k.line("M66 86L56 114", "#7c8894", 2.4);
};

// The bike alone, about 190 × 118.
export const bkBike = (k, { night, level, state }) => {
  const ride = state === "ride";
  bkWheel(k, 40, night, ride);
  bkWheel(k, 160, night, ride);
  bkLuggage(k, night);
  bkFrame(k, night, level);
  bkFront(k, night);
  bkSeatAndDrive(k, night, ride);
  if (state !== "lock") return;
  k.line("M26 64A25 25 0 0 1 54 64", "#11161c", 6.6);
  k.line("M27 62.500A25 25 0 0 1 52 62.500", "#5d6a78", 1);
  k.rect(48, 60, 10.5, 12.5, k.lg(["#ffdc7d", "#c78a1f"]), 2.4);
  k.circle(53.2, 65.5, 1.7, "#5a3c08");
  k.rect(52.5, 66, 1.5, 3.6, "#5a3c08");
};

const bkHouse = (k, night, [x, w, h, day, dark, roof, shop]) => {
  const top = 79 - h;
  const tiles = night ? ["#2b3352", "#20263f"] : roof;
  const trim = night ? "#77839c" : "#ffffff";
  k.rect(x, top, w, h, k.lg(night ? dark : day));
  k.path(shop ? `M${x - 1} ${top}L${x + 3} ${top - 8}H${x + w - 3}L${x + w + 1} ${top}Z` : `M${x - 1.2} ${top}L${x + w / 2} ${top - 10}L${x + w + 1.2} ${top}Z`, k.lg(tiles));
  k.rect(x + w - 8, top - 11, 3.6, 7, night ? "#5c3b3a" : "#b4694f");
  const n = w < 30 ? 2 : 3;
  for (let y = top + 5, j = 0; y < 61; y += 12, j++) {
    for (let i = 0; i < n; i++) {
      const wx = x + (w / n) * (i + 0.5) - 2.6;
      const lit = (i * 2 + j * 3 + x) % 5 < 3;
      k.rect(wx - 0.4, y - 0.4, 6, 7.8, trim, 0.3);
      k.rect(wx + 0.3, y + 0.3, 4.6, 6.4, night ? (lit ? "#ffd27a" : "#25304a") : "#a9cbe6");
    }
  }
  if (!shop) return k.rect(x + w / 2 - 3, 67, 6, 12, tiles[1], 0.8);
  k.rect(x + 2, 65, w - 4, 14, night ? "#1a2230" : "#2f3d4c", 0.5);
  k.rect(x + 3, 67.5, w - 13, 11, night ? "#ffe3a6" : "#d6e8f3", 0.3);
  const a = (w - 2) / 6;
  for (let i = 0; i < 6; i++) k.path(`M${(x + 1 + i * a).toFixed(1)} 63h${a.toFixed(2)}v4.5a${(a / 2).toFixed(2)} 1.6 0 0 1 -${a.toFixed(2)} 0Z`, i % 2 ? "#f6efe0" : shop);
};
// x, width, height, walls by day, walls by night, roof, the shop's awning
const BK_HOUSES = [
  [238, 26, 42, ["#f7dcc0", "#eac3a0"], ["#5b4f6e", "#453c5b"], ["#6d7f95", "#4e5e73"]],
  [264, 34, 50, ["#f4eee2", "#dfd5c2"], ["#5a6080", "#434a68"], ["#5f7388", "#43566a"], "#2f7f78"],
  [298, 25, 38, ["#c6dbe0", "#a3c2cb"], ["#465a78", "#344762"], ["#8b5b4c", "#6b4438"]],
  [323, 34, 47, ["#f3c9b6", "#e0a891"], ["#66506c", "#4d3d57"], ["#5f7388", "#43566a"], "#b8483d"],
  [357, 40, 43, ["#f8e8bd", "#e8d195"], ["#5d5a70", "#46445c"], ["#6d7f95", "#4e5e73"]],
];

const bkTree = (k, x, scale, night) =>
  k.group({ t: `translate(${x} 79) scale(${scale})` }, () => {
    k.path("M-1.200 0L-.7 -14H.7L1.200 0Z", "#6d4c34");
    const leaf = k.lg(night ? ["#3d6a5c", "#1c3c38"] : ["#8cc48f", "#3f8a63"]);
    for (const [cx, cy, r] of [[-5, -15, 6.5], [5.5, -15.5, 6.2], [0, -21, 7.5], [0, -14, 6]]) k.circle(cx, cy, r, leaf);
  });

const bkSky = (k, night) => {
  if (night) {
    for (const [x, y, r] of [[196, 9, 0.6], [208, 22, 0.5], [222, 6, 0.8], [233, 17, 0.5], [251, 7, 0.6], [283, 5, 0.7], [312, 10, 0.5], [336, 5, 0.6], [372, 9, 0.7]]) k.circle(x, y, r, "#fff", { cls: r > 0.6 ? "vc-star tw" : "vc-star" });
    return k.group({ cls: "bk-moon" }, () => {
      k.circle(208, 13, 14, k.glow("#e6ebff", 0.5));
      k.path("M209 8A6 6 0 1 0 214 17A5 5 0 0 1 209 8Z", "#f3f5ff");
    });
  }
  k.group({ t: "translate(208 14)", cls: "bk-moon" }, () => k.path("M-14,4 C-17,4 -18,0 -14.5,-1 C-14,-5 -8,-6 -6,-3 C-4,-8 4,-8 5,-2 C9,-3 12,0 10,4 Z", "#fff", { cls: "vc-cloud" }));
};

// The street of the header, on the vehicle scene's 200 × 80 frame, its foot on the road strip.
export function rnBikeScene({ uid, night, level, state }) {
  const k = new Ink(`${uid}-b`);
  bkSky(k, night);
  // The street fades out towards the title.
  k.defs.push(`<mask id="${uid}-bm" maskUnits="userSpaceOnUse" x="180" y="0" width="230" height="90"><rect x="180" y="0" width="230" height="90" fill="${k.lg([["#ffffff", 0], ["#ffffff", 1], ["#ffffff", 1], ["#ffffff", 1]], { h: true })}"/></mask>`);
  k.body.push(`<g mask="url(#${uid}-bm)">`);
  for (const h of BK_HOUSES) bkHouse(k, night, h);
  // A haze between the houses and the bike.
  k.rect(180, 22, 200, 58, k.lg(night ? [["#1c2750", 0], ["#1c2750", 0.74]] : [["#ffffff", 0], ["#fdf6ec", 0.74]]));
  bkTree(k, 228, 0.74, night);
  bkTree(k, 371, 0.98, night);
  k.rect(180, 78.6, 200, 4.2, k.lg(night ? ["#59607a", "#434961"] : ["#e9e4da", "#cfc8ba"]));
  k.body.push("</g>");
  k.group({ cls: "vc-lamp" }, () => {
    const post = night ? "#8c99b5" : "#33404f";
    k.line("M238 79V34Q238 29 243 29", post, 1.5);
    k.path("M241 29H248L246.600 33H242.400Z", post);
    if (night) k.path("M242 33H247L260 79H229Z", k.lg([["#ffe6a6", 0.45], ["#ffe6a6", 0.02]]));
  });
  k.oval(308, 84.6, 64, 2.2, "#0a1018", { o: 0.38 });
  if (state === "lock" || state === "low") k.line("M292 82V62Q292 57 297 57H310Q315 57 315 62V82", night ? "#a8b4c6" : "#8894a3", 2.6);
  if (state === "ride") {
    k.group({ cls: "vc-wind" }, () => {
      for (const [x, y, w] of [[224, 38, 20], [214, 52, 26], [220, 66, 18], [206, 76, 24]]) k.line(`M${x} ${y}h${w}`, night ? "#ffffff" : "#5f8fbd", 1.5, { o: 0.65 });
    });
    k.path("M344 43L396 34V84H382Z", k.lg([["#ffeeb0", 0.7], ["#ffeeb0", 0]], { h: true }));
  }
  if (state === "alarm") k.circle(308, 48, 58, k.glow("#ff4a3a", 0.55));
  k.group({ t: `translate(246 12) scale(.62)${state === "alarm" ? " rotate(-6 40 115)" : ""}` }, () => bkBike(k, { night, level, state }));
  if (state === "alarm") {
    k.group({ cls: "vc-waves" }, () => {
      for (const r of [0, 1]) k.line(`M${242 - r * 6} ${55 - r * 3}Q${235 - r * 7} 64 ${242 - r * 6} ${73 + r * 3}`, night ? "#ff8f82" : "#e0382b", 2, { o: r ? 0.65 : 1 });
    });
  }
  return `<svg class="vc-scene" viewBox="180 2.6 200 80" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">${k.svg()}</svg>`;
}

// The big bike of the card's body, when there is no picture of it.
export function rnBikeDrawing({ uid, night, level, state, label }) {
  const k = new Ink(`${uid}-d`);
  k.oval(100, 117, 92, 3.2, "#0a1018", { o: night ? 0.5 : 0.16 });
  bkBike(k, { night, level, state });
  return `<svg class="bk-big" viewBox="0 4 200 118" role="img" aria-label="${label}">${k.svg()}</svg>`;
}
