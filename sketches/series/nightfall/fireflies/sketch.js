/**
 * Fireflies
 *
 * Nightfall #1.
 *
 * A meadow at dusk, full of fireflies. Every firefly carries its own clock
 * and flashes when the clock runs out. Whenever it sees a neighbour flash
 * nearby, it nudges its own clock forward a little (pulse-coupled
 * oscillators, the model Mirollo and Strogatz used for fireflies). Nobody
 * conducts them: at first the field twinkles at random, then flashes start
 * to travel in waves, and by nightfall whole patches blink together. When the
 * meadow has synchronised, a new evening starts on a new seed.
 *
 * Printed as a risograph: pink and blue screens for the dusk sky, the pines
 * and the grass in solid navy, and every flash knocked out of the dark and
 * printed in yellow.
 *
 * Controls:
 * - Press S to save a PNG
 * - Press SPACE for a new seed
 */


// ---------------------------------------------------------------------------
// Risograph print. Every ink is a density map stored in one colour channel
// of a texture (t0.rgb, t1.rgb). The shader prints each one as a rotated
// halftone screen (or a solid pass), shifted by its own small misregistration,
// and multiplies the inks onto the paper the way riso inks overlap.
// ---------------------------------------------------------------------------
let PAPER = [246, 240, 230];
const INK = { pink: [255, 72, 176], aqua: [0, 169, 224], sun: [255, 181, 17], yellow: [255, 232, 0], blue: [0, 120, 191], violet: [118, 91, 167], red: [241, 80, 96], teal: [0, 131, 138], orange: [255, 108, 47], navy: [50, 85, 164] };

const RISO_VERT = `
attribute vec3 aPosition;
void main() { vec4 p = vec4(aPosition, 1.0); p.xy = p.xy * 2.0 - 1.0; gl_Position = p; }`;

const RISO_FRAG = `
precision highp float;
uniform sampler2D t0; uniform sampler2D t1;
uniform vec2 res; uniform vec3 paper;
uniform vec3 inks[6]; uniform float angs[6]; uniform float cells[6];
uniform float solid[6]; uniform vec2 offs[6]; uniform float chA[6]; uniform float chB[6];
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float chan(float c, vec2 uv) {
  if (c < -0.5) return 0.0;
  vec3 a = texture2D(t0, uv).rgb, b = texture2D(t1, uv).rgb;
  if (c < 0.5) return a.r; if (c < 1.5) return a.g; if (c < 2.5) return a.b;
  if (c < 3.5) return b.r; if (c < 4.5) return b.g; return b.b;
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec3 col = paper + (hash(px) - 0.5) * 0.04;
  for (int i = 0; i < 6; i++) {
    if (chA[i] < -0.5) continue;
    vec2 q = px - offs[i];
    float cov;
    if (solid[i] > 0.5) {
      cov = clamp(chan(chA[i], q / res) + chan(chB[i], q / res), 0.0, 1.0);
    } else {
      float a = angs[i], c = cells[i], ca = cos(a), sa = sin(a);
      vec2 g = vec2(q.x * ca + q.y * sa, -q.x * sa + q.y * ca) / c;
      vec2 k = floor(g) + 0.5;
      vec2 cp = vec2(k.x * ca - k.y * sa, k.x * sa + k.y * ca) * c;
      vec2 uv = clamp(cp / res, 0.0, 1.0);
      float d = clamp(chan(chA[i], uv) + chan(chB[i], uv), 0.0, 1.0);
      cov = d > 0.0 ? clamp(0.78 * c * sqrt(d) - length(g - k) * c + 0.5, 0.0, 1.0) : 0.0;
    }
    cov *= 0.86 + 0.14 * hash(px + float(i) * 17.0);
    col *= 1.0 - cov * (1.0 - inks[i]);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

let risoShader, risoOffs = [];

function risoSetup() {
  risoShader = createShader(RISO_VERT, RISO_FRAG);
}

// misregistration: every ink pass lands a pixel or two away from the others
function risoRegister() {
  risoOffs = [];
  for (let i = 0; i < 6; i++) risoOffs.push(round(random(-2, 2)), round(random(-2, 2)));
}

// passes: [{ ch, ch2?, ink, angle (degrees), cell, solid? }] in print order
function risoPrint(t0, t1, passes) {
  const inks = [], angs = [], cells = [], solid = [], chA = [], chB = [];
  for (let i = 0; i < 6; i++) {
    const p = passes[i];
    inks.push(...(p ? p.ink.map(v => v / 255) : [1, 1, 1]));
    angs.push(p ? (p.angle || 0) * PI / 180 : 0);
    cells.push(p ? p.cell || 4.5 : 4.5);
    solid.push(p && p.solid ? 1 : 0);
    chA.push(p ? p.ch : -1);
    chB.push(p && p.ch2 !== undefined ? p.ch2 : -1);
  }
  shader(risoShader);
  risoShader.setUniform('t0', t0); risoShader.setUniform('t1', t1 || t0);
  risoShader.setUniform('res', [width, height]); risoShader.setUniform('paper', PAPER.map(v => v / 255));
  risoShader.setUniform('inks', inks); risoShader.setUniform('angs', angs); risoShader.setUniform('cells', cells);
  risoShader.setUniform('solid', solid); risoShader.setUniform('offs', risoOffs);
  risoShader.setUniform('chA', chA); risoShader.setUniform('chB', chB);
  noStroke(); rect(0, 0, width, height);
}

function pickSeed() {
  // read ?seed first: seed.js only leaves randomSeed() unmixed for sketches that read it
  const p = new URLSearchParams(location.search), q = parseInt(p.get('seed'), 10);
  // the gallery's seed.js provides the default seed (or ?seed) as window.__seed
  if (Number.isFinite(window.__seed)) return window.__seed;
  return Number.isFinite(q) ? q : Math.floor(Math.random() * 1e6);
}

function keyPressed() {
  if (key === 's' || key === 'S') saveCanvas(`${document.title.toLowerCase().replace(/\s+/g, '-')}-${seed}`, 'png');
  if (key === ' ') restart(Math.floor(Math.random() * 1e6));
}

// ---------------------------------------------------------------------------

// a pine: a trunk along a spine plus jagged tiers of branches, drawn into graphics g
function pine(g, spine, sc, k) {
  g.noStroke(); g.fill(255);
  g.beginShape(); for (const [x, y] of spine) g.vertex(x - 0.6 * sc, y); for (let i = spine.length - 1; i >= 0; i--) g.vertex(spine[i][0] + 0.6 * sc, spine[i][1]); g.endShape(CLOSE);
  const n = spine.length;
  for (let s = Math.floor(n * 0.12); s < n - 3; s += Math.max(2, Math.floor(n / 22))) {
    const f = 1 - s / n, [sx, sy, a] = spine[s], [tx, ty] = spine[Math.min(n - 1, s + Math.max(3, Math.floor(n / 7)))], [ux, uy] = spine[Math.min(n - 1, s + 1)];
    const w = (2 + 13 * f) * sc * k, nx = -Math.sin(a), ny = Math.cos(a);
    g.triangle(tx, ty, sx + nx * w, sy + ny * w + w * 0.35, ux, uy); g.triangle(tx, ty, sx - nx * w, sy - ny * w + w * 0.35, ux, uy);
  }
}
function straightSpine(x, y, h, steps) { const s = []; for (let i = 0; i <= steps; i++) s.push([x, y - h * i / steps, -Math.PI / 2]); return s; }
function smoothstep(a, b, x) { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); }
function dot(d, cx, cy, r, v) {
  for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
    if (x < 0 || y < 0 || x >= RES || y >= RES) continue;
    const q = Math.hypot(x - cx, y - cy); if (q < r + 0.5) d[y * RES + x] = Math.min(1, d[y * RES + x] + v * Math.min(1, r + 0.5 - q));
  }
}
const W = 800, H = 800, RES = 400, N = 320, R = 48, EPS = 0.05, FLASH = 0.07, HOLD = 240;
let seed, t, hor, flies, scene, img, img2, glow, dots, tmp, syncedAt;

function setup() {
  pixelDensity(1);
  const c = createCanvas(W, H, WEBGL);
  c.parent('canvas-container');
  risoSetup();
  img = createImage(RES, RES); img2 = createImage(RES, RES);
  glow = new Float32Array(RES * RES); dots = new Float32Array(RES * RES); tmp = new Float32Array(RES * RES);
  restart(pickSeed());
}

function restart(s) {
  seed = s; randomSeed(seed); noiseSeed(seed); risoRegister();
  hor = random(215, 260);
  flies = [];
  for (let i = 0; i < N; i++) {
    const y = hor - 30 + Math.pow(random(), 0.6) * (RES - hor + 20);
    flies.push({ x: random(RES), y, ph: random(), w: random(0.0155, 0.0175), a: random(TWO_PI), fl: 0 });
  }
  // the meadow, drawn once: far pines, a ground line and grass bent by the wind
  const g = createGraphics(RES, RES); g.pixelDensity(1); g.background(0);
  g.noStroke(); g.fill(128); g.beginShape(); g.vertex(0, RES); for (let x = 0; x <= RES; x += 4) g.vertex(x, hor + 9 * noise(x * 0.008)); g.vertex(RES, RES); g.endShape(CLOSE);
  for (let i = 0; i < 18; i++) { const x = random(RES), h = random(40, 100) * random([1, 1, 0.6, 1.4]); pine(g, straightSpine(x, hor + 5, h, 40), random(0.6, 0.9), 1); }
  g.stroke(255); g.noFill();
  for (let i = 0; i < 700; i++) {
    const x = random(RES), y = hor + random(0, RES - hor), h = random(14, 55) * (0.5 + (y - hor) / (RES - hor)); g.strokeWeight(random(0.5, 1.1));
    g.beginShape(); for (let k = 0; k <= 8; k++) { const b = (noise(x * 0.006, 5) - 0.4) * 1.6 * (k / 8) ** 2; g.vertex(x + b * h * 0.5, y - h * k / 8); } g.endShape();
  }
  g.loadPixels();
  scene = new Float32Array(RES * RES);
  // features (pines, grass) are solid; the ground itself darkens towards the viewer
  for (let i = 0; i < RES * RES; i++) {
    const v = g.pixels[i * 4] / 255, y = Math.floor(i / RES);
    scene[i] = v > 0.75 ? v : v > 0.3 ? 0.35 + 0.65 * smoothstep(hor, RES, y) : v;
  }
  g.remove();
  t = 0; syncedAt = -1;
}

function draw() {
  // clocks run; a flash nudges every neighbour within R forward (more if it is further along)
  const flashing = [];
  for (const f of flies) {
    f.ph += f.w; f.fl = Math.max(0, f.fl - 1 / (FLASH / f.w));
    if (f.ph >= 1) { f.ph -= 1; f.fl = 1; flashing.push(f); }
    // a slow wander over the meadow
    f.a += (noise(f.x * 0.02, f.y * 0.02, t * 0.004) - 0.5) * 0.3;
    f.x += Math.cos(f.a) * 0.15; f.y += Math.sin(f.a) * 0.08;
    if (f.x < 0) f.x += RES; if (f.x >= RES) f.x -= RES; f.y = constrain(f.y, hor - 30, RES - 2);
  }
  for (const a of flashing) for (const b of flies) {
    if (b === a || b.fl > 0) continue;
    if (Math.abs(a.x - b.x) < R && Math.abs(a.y - b.y) < R && Math.hypot(a.x - b.x, a.y - b.y) < R) {
      b.ph += EPS * b.ph;
      if (b.ph >= 1) { b.ph = 0; b.fl = 1; }
    }
  }
  glow.fill(0); dots.fill(0);
  for (const f of flies) {
    if (f.fl > 0) { dot(glow, f.x, f.y, 3 + 6 * f.fl, 0.9 * f.fl); dot(dots, f.x, f.y, 1.5, 1); }
    else dot(dots, f.x, f.y, 0.7, 0.8);
  }
  boxBlur(glow, 2);
  img.loadPixels(); img2.loadPixels();
  const A = img.pixels, B = img2.pixels;
  for (let y = 0; y < RES; y++) for (let x = 0; x < RES; x++) {
    const i = y * RES + x, p = i * 4, k = y / hor, gl = Math.min(1, glow[i] * 1.8 + dots[i]);
    const sky = y < hor + 25 ? (0.25 + 0.65 * Math.max(0, 1 - k) ** 1.3) : 0, pk = y < hor + 25 ? smoothstep(0.35, 1, k) * 0.9 : 0;
    A[p] = pk * (1 - gl) * 255;                      // pink dusk
    A[p + 1] = sky * (1 - gl) * 255;                 // blue sky
    A[p + 2] = scene[i] * (1 - gl) * 255;            // navy meadow
    B[p] = scene[i] * 0.7 * (1 - gl) * 255;          // violet screen on the meadow
    B[p + 1] = Math.min(1, glow[i] * 1.8) * 255;     // yellow glow
    B[p + 2] = dots[i] * 255;                         // the fireflies
    A[p + 3] = 255; B[p + 3] = 255;
  }
  img.updatePixels(); img2.updatePixels();
  risoPrint(img, img2, [
    { ch: 0, ink: INK.pink, angle: 15, cell: 5 },
    { ch: 1, ink: INK.blue, angle: 45, cell: 5 },
    { ch: 2, ink: INK.navy, solid: true },
    { ch: 3, ink: INK.violet, angle: 30, cell: 5 },
    { ch: 4, ink: INK.yellow, angle: 75, cell: 4.5 },
    { ch: 5, ink: INK.yellow, solid: true },
  ]);
  t++;
  // synchronised: more than 70% of the field flashed within one short window
  if (syncedAt < 0 && flies.filter(f => f.fl > 0).length > N * 0.7) syncedAt = t;
  if ((syncedAt > 0 && t - syncedAt > HOLD) || t > 5400) restart(floor(random(1e6)));
}

function boxBlur(d, r) {
  const n = 2 * r + 1;
  for (let y = 0; y < RES; y++) {
    let s = 0; const o = y * RES;
    for (let x = -r; x <= r; x++) s += d[o + Math.max(0, Math.min(RES - 1, x))];
    for (let x = 0; x < RES; x++) { tmp[o + x] = s / n; s += d[o + Math.min(RES - 1, x + r + 1)] - d[o + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < RES; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[Math.max(0, Math.min(RES - 1, y)) * RES + x];
    for (let y = 0; y < RES; y++) { d[y * RES + x] = Math.max(0, s / n); s += tmp[Math.min(RES - 1, y + r + 1) * RES + x] - tmp[Math.max(0, y - r) * RES + x]; }
  }
}
