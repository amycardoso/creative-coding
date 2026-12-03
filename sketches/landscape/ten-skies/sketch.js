/**
 * Ten Skies
 *
 * One day, ten skies, none of them picked by hand. Every run draws a place on
 * Earth (a latitude) and a date. The sun's position is worked out for that
 * place and moment, and the colour of every strip comes from a single-
 * scattering model of the atmosphere (Rayleigh for the air, Mie for the haze):
 * the same physics that makes noon blue and sunset orange. Each strip looks
 * from the zenith down to the horizon, turned toward the sun, and runs its own
 * clock 48 minutes ahead of the one before, so a sunrise or a sunset sweeps
 * across the row from strip to strip. Time slows down while any strip is near
 * the horizon and hurries through the night and the middle of the day.
 *
 * Every strip names itself from the sun's height (night, astronomical, nautical
 * and blue hour, golden hour, high noon) and reads out its four colour stops
 * as swatches and hex codes. A sky is never set by eye: the eye adapts, and
 * the exposure follows the brightest point of each strip, as a camera would.
 *
 * Printed as a four-ink risograph: navy for darkness, aqua for daylight blue,
 * fluorescent pink for warmth, yellow for golden light. Stars are bare paper
 * where no ink lands. The labels are printed in navy too.
 *
 * Inspired by "Sky Gradient Palettes" by Ercan (@ercankeskinx).
 *
 * Controls:
 * - Press S to save a PNG
 * - Press SPACE for a new place and date
 */

// ---------------------------------------------------------------------------
// Risograph print. Ink densities live in texture channels: t0.rgb (navy, aqua,
// pink) and t1.rgb (yellow, sun disc, unused) at half resolution, and t2.r
// (labels) at full resolution. The shader prints each as a rotated halftone
// screen or a solid pass, misregistered a little, multiplied onto the paper.
// ---------------------------------------------------------------------------
const PAPER = [246, 240, 230];
const INK = { navy: [50, 85, 164], aqua: [0, 169, 224], pink: [255, 72, 176], yellow: [255, 232, 0], sun: [255, 181, 17] };

const RISO_VERT = `
attribute vec3 aPosition;
void main() { vec4 p = vec4(aPosition, 1.0); p.xy = p.xy * 2.0 - 1.0; gl_Position = p; }`;

const RISO_FRAG = `
precision highp float;
uniform sampler2D t0; uniform sampler2D t1; uniform sampler2D t2;
uniform vec2 res; uniform vec3 paper;
uniform vec3 inks[6]; uniform float angs[6]; uniform float cells[6];
uniform float solid[6]; uniform vec2 offs[6]; uniform float chA[6];
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float chan(float c, vec2 uv) {
  if (c < -0.5) return 0.0;
  vec3 a = texture2D(t0, uv).rgb, b = texture2D(t1, uv).rgb;
  if (c < 0.5) return a.r; if (c < 1.5) return a.g; if (c < 2.5) return a.b;
  if (c < 3.5) return b.r; if (c < 4.5) return b.g; if (c < 5.5) return b.b;
  return texture2D(t2, uv).r;
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec3 col = paper + (hash(px) - 0.5) * 0.04;
  for (int i = 0; i < 6; i++) {
    if (chA[i] < -0.5) continue;
    vec2 q = px - offs[i];
    float cov;
    if (solid[i] > 0.5) {
      cov = clamp(chan(chA[i], q / res), 0.0, 1.0);
    } else {
      float a = angs[i], c = cells[i], ca = cos(a), sa = sin(a);
      vec2 g = vec2(q.x * ca + q.y * sa, -q.x * sa + q.y * ca) / c;
      vec2 k = floor(g) + 0.5;
      vec2 cp = vec2(k.x * ca - k.y * sa, k.x * sa + k.y * ca) * c;
      vec2 uv = clamp(cp / res, 0.0, 1.0);
      float d = clamp(chan(chA[i], uv), 0.0, 1.0);
      cov = d > 0.0 ? clamp(0.78 * c * sqrt(d) - length(g - k) * c + 0.5, 0.0, 1.0) : 0.0;
    }
    cov *= 0.86 + 0.14 * hash(px + float(i) * 17.0);
    col *= 1.0 - cov * (1.0 - inks[i]);
  }
  // stars: bare paper (t2.g knocks every ink out)
  col = mix(col, paper + (hash(px) - 0.5) * 0.04, texture2D(t2, px / res).g);
  gl_FragColor = vec4(col, 1.0);
}`;

let risoShader, risoOffs = [];

function risoRegister() {
  risoOffs = [];
  for (let i = 0; i < 6; i++) risoOffs.push(round(random(-2, 2)), round(random(-2, 2)));
}

// passes: [{ ch, ink, angle (degrees), cell, solid? }] in print order; ch 6 = labels texture
function risoPrint(t0, t1, t2, passes) {
  const inks = [], angs = [], cells = [], solid = [], chA = [];
  for (let i = 0; i < 6; i++) {
    const p = passes[i];
    inks.push(...(p ? p.ink.map(v => v / 255) : [1, 1, 1]));
    angs.push(p ? (p.angle || 0) * PI / 180 : 0);
    cells.push(p ? p.cell || 4 : 4);
    solid.push(p && p.solid ? 1 : 0);
    chA.push(p ? p.ch : -1);
  }
  shader(risoShader);
  risoShader.setUniform('t0', t0); risoShader.setUniform('t1', t1); risoShader.setUniform('t2', t2);
  risoShader.setUniform('res', [width, height]); risoShader.setUniform('paper', PAPER.map(v => v / 255));
  risoShader.setUniform('inks', inks); risoShader.setUniform('angs', angs); risoShader.setUniform('cells', cells);
  risoShader.setUniform('solid', solid); risoShader.setUniform('offs', risoOffs); risoShader.setUniform('chA', chA);
  noStroke(); rect(0, 0, width, height);
}

function pickSeed() {
  const p = new URLSearchParams(location.search), q = parseInt(p.get('seed'), 10);
  if (Number.isFinite(window.__seed)) return window.__seed;
  return Number.isFinite(q) ? q : Math.floor(Math.random() * 1e6);
}

function keyPressed() {
  if (key === 's' || key === 'S') saveCanvas(`ten-skies-${seed}`, 'png');
  if (key === ' ') restart(Math.floor(Math.random() * 1e6));
}

// ---------------------------------------------------------------------------
// The atmosphere: single scattering (Nishita). Directions are [x, y, z], y up.
// ---------------------------------------------------------------------------
const RE = 6360e3, RA = 6420e3, HR = 7994, HM = 1200, BR = [5.8e-6, 13.5e-6, 33.1e-6];
let BM = 21e-6;
const GM = 0.76;

function skyRGB(v, s) {
  const oy = RE + 2, b0 = oy * v[1], tmax = -b0 + Math.sqrt(b0 * b0 - (oy * oy - RA * RA)), N = 12, L = 5, ds = tmax / N;
  const mu = v[0] * s[0] + v[1] * s[1] + v[2] * s[2];
  const pR = 3 / (16 * Math.PI) * (1 + mu * mu);
  const pM = 3 / (8 * Math.PI) * ((1 - GM * GM) * (1 + mu * mu)) / ((2 + GM * GM) * Math.pow(1 + GM * GM - 2 * GM * mu, 1.5));
  let odR = 0, odM = 0; const sR = [0, 0, 0], sM = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) * ds, px = v[0] * t, py = oy + v[1] * t, pz = v[2] * t, r = Math.hypot(px, py, pz), h = r - RE;
    const hr = Math.exp(-h / HR) * ds, hm = Math.exp(-h / HM) * ds; odR += hr; odM += hm;
    const bq = (px * s[0] + py * s[1] + pz * s[2]), tl = -bq + Math.sqrt(bq * bq - (r * r - RA * RA)), dl = tl / L;
    let lR = 0, lM = 0, lit = true;
    for (let j = 0; j < L; j++) {
      const tj = (j + 0.5) * dl, hq = Math.hypot(px + s[0] * tj, py + s[1] * tj, pz + s[2] * tj) - RE;
      if (hq < 0) { lit = false; break; }
      lR += Math.exp(-hq / HR) * dl; lM += Math.exp(-hq / HM) * dl;
    }
    if (!lit) continue;
    for (let c = 0; c < 3; c++) { const a = Math.exp(-(BR[c] * (odR + lR) + BM * 1.1 * (odM + lM))); sR[c] += a * hr; sM[c] += a * hm; }
  }
  return [0, 1, 2].map(c => 20 * (sR[c] * BR[c] * pR + sM[c] * BM * pM));
}

// sun position for latitude (deg), day of year and solar hour -> { alt, az } in radians (az from south, west positive)
function sunPos(lat, day, hour) {
  const f = lat * Math.PI / 180, d = -23.44 * Math.PI / 180 * Math.cos(2 * Math.PI * (day + 10) / 365), H = (hour - 12) * Math.PI / 12;
  return {
    alt: Math.asin(Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(H)),
    az: Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(f) - Math.tan(d) * Math.cos(f)),
  };
}
function dirFrom(alt, az) { return [Math.cos(alt) * Math.sin(az), Math.sin(alt), Math.cos(alt) * Math.cos(az)]; }
function sstep(a, b, x) { const t = constrain((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

// one strip of sky, zenith to 1° below the horizon, with auto exposure and a night factor
function skyColumn(sp, rows) {
  const sd = dirFrom(sp.alt, sp.az), viewAz = sp.az + 0.35, rad = [];
  for (let r = 0; r <= rows; r++) rad.push(skyRGB(dirFrom(Math.max((90 - 91 * r / rows) * Math.PI / 180, 0.004), viewAz), sd));
  let mx = 1e-9; for (const c of rad) mx = Math.max(mx, 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]);
  const ex = constrain(1.4 / mx, 0.6, 400), night = 1 - sstep(-18, -5, sp.alt * 180 / Math.PI);
  return rad.map(c => { const v = c.map(x => Math.pow(1 - Math.exp(-x * ex), 1 / 2.2)); v.night = night; return v; });
}

// colour -> four inks, continuously: navy = darkness, aqua = day blue, pink = warmth, yellow = golden light
function separate(c, n) {
  const [r, g, b] = c, L = 0.3 * r + 0.59 * g + 0.11 * b, day = 1 - n;
  return [
    constrain(Math.pow(constrain(1 - L * 1.1, 0, 1), 1.1) * 0.95 * day + 0.93 * n, 0, 1),
    constrain((b - r) * 1.7 * Math.min(1, L * 1.4), 0, 1) * day,
    constrain((r - g) * 2.6 + (r - b) * 0.5, 0, 1) * day * (1 - 0.5 * n),
    constrain((g - b) * 2.3 + (r - b) * 0.3 - 0.1, 0, 1) * day,
  ];
}

function nameOf(altDeg, hour, noonAlt) {
  const am = hour < 12;
  if (altDeg < -18) return ['Night'];
  if (altDeg < -12) return ['Astronomical', am ? 'Dawn' : 'Dusk'];
  if (altDeg < -6) return ['Nautical', am ? 'Dawn' : 'Dusk'];
  if (altDeg < -0.8) return ['Blue', 'Hour'];
  if (altDeg < 1) return [am ? 'Sunrise' : 'Sunset'];
  if (altDeg < 6) return ['Golden', 'Hour'];
  if (altDeg > noonAlt - 3) return ['High', 'Noon'];
  return [am ? 'Morning' : 'Afternoon'];
}

const pad2 = n => String(n).padStart(2, '0');
function hhmm(h) { const m = Math.floor((((h % 24) + 24) % 24) * 60); return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60); }
function hexOf(c) { return '#' + c.map(v => pad2(Math.round(constrain(v, 0, 1) * 255).toString(16))).join('').toUpperCase(); }
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

// ---------------------------------------------------------------------------

const W = 800, H = 800, RES = 400, SC = W / RES;
const NS = 10, X0 = 30, GAP = 8, SW = Math.floor((W - 2 * X0 - (NS - 1) * GAP) / NS);
const Y0 = 96, Y1 = 640, ROWS = 90, SWY0 = 662, SWY1 = 686;
const DAY_FRAMES = 1800; // one day per loop while running live
const STEP = 0.8; // hours between neighbouring strips: the ten together span a little over seven hours
let seed, lat, day, noonAlt, stars, warp, img0, img1, labels, frame = 0, captureT = null;

function setup() {
  pixelDensity(1);
  const c = createCanvas(W, H, WEBGL);
  c.parent('canvas-container');
  risoShader = createShader(RISO_VERT, RISO_FRAG);
  img0 = createImage(RES, RES); img1 = createImage(RES, RES);
  labels = createGraphics(W, H); labels.pixelDensity(1);
  restart(pickSeed());

  // inert while viewing; the recorder calls it once per frame (phase i of n = one day)
  window.__captureFrame = (i, n) => { captureT = (((i % n) + n) % n) / n; redraw(); };
  const p = new URLSearchParams(location.search);
  if (p.has('f') && p.has('n')) { noLoop(); window.__captureFrame(parseInt(p.get('f'), 10), Math.max(1, parseInt(p.get('n'), 10))); }
}

function restart(s) {
  seed = s; randomSeed(seed); noiseSeed(seed); risoRegister();
  lat = random(-55, 62); day = floor(random(365)); BM = random(14, 34) * 1e-6;
  noonAlt = sunPos(lat, day, 12).alt * 180 / PI;
  // stars sit in each strip's sky and fade in one by one as night deepens
  stars = [];
  for (let s = 0; s < NS; s++) for (let k = 0; k < 22; k++) stars.push({ s, x: random(3, SW - 3) / SC, y: random(0.02, 0.8), th: random(0.45, 1), r: random(2, 4.5) });
  // time runs slower while some strip is near the horizon (twilight) and faster through the night and midday;
  // the warp is a monotonic map of loop phase -> hour, so the loop stays seamless
  const K = 960, cum = [0];
  for (let k = 0; k < K; k++) {
    const h = (k + 0.5) / K * 24; let w = 0.12;
    for (let s = 0; s < NS; s++) { const a = sunPos(lat, day, h + s * STEP).alt * 180 / PI; w += Math.exp(-sq((a + 4) / 9)); }
    cum.push(cum[k] + w);
  }
  warp = cum.map(v => v / cum[K]);
  frame = 0;
}

function hourAt(phase) {
  let lo = 0, hi = warp.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (warp[m] <= phase) lo = m; else hi = m; }
  const t = (phase - warp[lo]) / Math.max(1e-9, warp[hi] - warp[lo]);
  return (lo + t) / (warp.length - 1) * 24;
}

function draw() {
  const phase = captureT !== null ? captureT : (frame++ % DAY_FRAMES) / DAY_FRAMES;
  const A = (img0.loadPixels(), img0.pixels), B = (img1.loadPixels(), img1.pixels);
  A.fill(0); B.fill(0);
  for (let i = 3; i < A.length; i += 4) { A[i] = 255; B[i] = 255; }

  labels.clear(); labels.background(0); labels.fill(255, 0, 0); labels.noStroke(); labels.textFont('Courier New');
  labels.textSize(11); labels.textAlign(LEFT, BASELINE);
  labels.text(`TEN SKIES · ${abs(lat).toFixed(1)}°${lat < 0 ? 'S' : 'N'} · ${pad2(new Date(2026, 0, 1 + day).getDate())} ${MONTHS[new Date(2026, 0, 1 + day).getMonth()]} · seed ${seed}`, X0, 40);
  labels.textSize(8); labels.textAlign(RIGHT, BASELINE); labels.text('one day, ten skies', W - X0, 40);

  const night = [];
  for (let s = 0; s < NS; s++) {
    const hour = (hourAt(phase) + s * STEP) % 24, sp = sunPos(lat, day, hour), altDeg = sp.alt * 180 / PI;
    const col = skyColumn(sp, ROWS), n = col[0].night; night.push(n);
    const x0 = X0 + s * (SW + GAP), px0 = Math.round(x0 / SC), px1 = Math.round((x0 + SW) / SC);
    for (let py = Math.round(Y0 / SC); py < Math.round(Y1 / SC); py++) {
      const f = (py * SC - Y0) / (Y1 - Y0) * ROWS, r0 = Math.min(ROWS - 1, Math.floor(f)), t = f - r0, c0 = col[r0], c1 = col[r0 + 1];
      const ink = separate([0, 1, 2].map(k => c0[k] + (c1[k] - c0[k]) * t), n);
      for (let px = px0; px < px1; px++) { const i = (py * RES + px) * 4; A[i] = ink[0] * 255; A[i + 1] = ink[1] * 255; A[i + 2] = ink[2] * 255; B[i] = ink[3] * 255; }
    }
    // the sun, where it stands in this strip
    if (altDeg > -1) {
      const cy = constrain(Y0 + (90 - altDeg) / 91 * (Y1 - Y0), Y0 + 12, Y1 - 10), cx = x0 + SW / 2;
      for (let py = Math.floor((cy - 11) / SC); py <= Math.ceil((cy + 11) / SC); py++) for (let px = Math.floor((cx - 11) / SC); px <= Math.ceil((cx + 11) / SC); px++) {
        const d = Math.hypot(px * SC - cx, py * SC - cy); if (d < 10 && py * SC < Y1) B[(py * RES + px) * 4 + 1] = 255 * constrain(10 - d, 0, 1);
      }
    }
    // four stops as swatches
    [0, 30, 60, 90].forEach((r, j) => {
      const ink = separate(col[r], n), sx0 = x0 + j * SW / 4;
      for (let py = Math.round(SWY0 / SC); py < Math.round(SWY1 / SC); py++) for (let px = Math.round((sx0 + 1) / SC); px < Math.round((sx0 + SW / 4 - 1) / SC); px++) {
        const i = (py * RES + px) * 4; A[i] = ink[0] * 255; A[i + 1] = ink[1] * 255; A[i + 2] = ink[2] * 255; B[i] = ink[3] * 255;
      }
    });
    // labels
    labels.textAlign(LEFT, BASELINE);
    labels.textSize(8); labels.text(`${pad2(s + 1)}/${NS}`, x0 + 1, Y0 - 32);
    labels.textSize(15); labels.text(hhmm(hour), x0 + 1, Y0 - 12);
    labels.textSize(8.5); nameOf(altDeg, hour, noonAlt).forEach((w, j) => labels.text(w.toUpperCase(), x0 + 1, 708 + j * 11));
    labels.textSize(7.5); labels.text(hexOf(col[0]), x0 + 1, 748); labels.text(hexOf(col[ROWS]), x0 + 1, 758);
    labels.text(`${altDeg >= 0 ? '+' : ''}${altDeg.toFixed(0)}°`, x0 + 1, 770);
  }
  // stars: bare paper where no ink lands (green channel of the labels layer)
  labels.fill(0, 255, 0);
  for (const st of stars) if (night[st.s] >= st.th) labels.circle(X0 + st.s * (SW + GAP) + st.x * SC, Y0 + st.y * (Y1 - Y0), st.r);
  img0.updatePixels(); img1.updatePixels();
  risoPrint(img0, img1, labels, [
    { ch: 3, ink: INK.yellow, angle: 0 },
    { ch: 2, ink: INK.pink, angle: 75 },
    { ch: 1, ink: INK.aqua, angle: 15 },
    { ch: 0, ink: INK.navy, angle: 45 },
    { ch: 4, ink: INK.sun, solid: true },
    { ch: 6, ink: INK.navy, solid: true },
  ]);
}
