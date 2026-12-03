/**
 * Star Trails
 *
 * Nightfall #2.
 *
 * A long exposure of the night sky above a ridge of pines. A thousand stars
 * are scattered at random, each with its own brightness and colour (aqua for
 * hot stars, yellow for sun-like ones, pink for cool ones). The shutter stays
 * open while the sky turns about the celestial pole, and every star keeps
 * printing where it is, so each one draws an arc of the same angle around the
 * same centre. Nobody draws the circles: they are the Earth's rotation
 * recorded on paper. When the exposure ends, a new night starts on a new seed.
 *
 * Printed as a risograph: a navy and pink sky screen, the trails knocked out
 * of it in solid aqua, yellow and pink, and the pines in solid navy.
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
// a deeper blue for the pines, so they read against the screened sky
const MIDNIGHT = [40, 44, 92];
const W = 800, H = 800, RES = 400, EXPOSE = 600, HOLD = 150, STARS = 1100;
let seed, t, hor, pole, sweep, stars, ridge, trails, img, img2;

function setup() {
  pixelDensity(1);
  const c = createCanvas(W, H, WEBGL);
  c.parent('canvas-container');
  risoSetup();
  img = createImage(RES, RES); img2 = createImage(RES, RES);
  trails = [0, 1, 2].map(() => new Float32Array(RES * RES));
  restart(pickSeed());
}

function restart(s) {
  seed = s; randomSeed(seed); noiseSeed(seed); risoRegister();
  hor = random(280, 320); pole = [random(125, 275), random(60, 130)]; sweep = random(0.7, 1.3) * random([-1, 1]);
  stars = [];
  for (let i = 0; i < STARS; i++) {
    const mag = Math.pow(random(), 3);
    stars.push({ r: Math.sqrt(random()) * 560, a: random(TWO_PI), w: 0.45 + 1.1 * mag, c: random() < 0.45 ? 0 : random() < 0.6 ? 1 : 2 });
  }
  // the ridge, drawn once
  const g = createGraphics(RES, RES); g.pixelDensity(1); g.background(0);
  const gy = x => hor + 12 * noise(x * 0.012);
  g.noStroke(); g.fill(255); g.beginShape(); g.vertex(0, RES); for (let x = 0; x <= RES; x += 3) g.vertex(x, gy(x)); g.vertex(RES, RES); g.endShape(CLOSE);
  for (let i = 0; i < 28; i++) { const x = random(RES), h = random(45, 150); pine(g, straightSpine(x, gy(x) + 3, h, 50), random(0.8, 1.2), random(0.8, 1.1)); }
  g.loadPixels();
  ridge = new Float32Array(RES * RES);
  for (let i = 0; i < RES * RES; i++) ridge[i] = g.pixels[i * 4] / 255;
  g.remove();
  for (const tr of trails) tr.fill(0);
  t = 0;
}

function draw() {
  // the shutter is open: every star prints where the turning sky has carried it
  if (t < EXPOSE) {
    const da = sweep / EXPOSE;
    for (const s of stars) {
      // sub-steps so the fastest outer stars still draw a continuous line
      const n = Math.max(1, Math.ceil(s.r * Math.abs(da) / 0.7));
      for (let k = 0; k < n; k++) {
        const a = s.a + da * (t + k / n), x = pole[0] + Math.cos(a) * s.r, y = pole[1] + Math.sin(a) * s.r;
        if (x > -2 && y > -2 && x < RES + 2 && y < hor + 20) dot(trails[s.c], x, y, s.w, 1);
      }
    }
  }
  img.loadPixels(); img2.loadPixels();
  const A = img.pixels, B = img2.pixels;
  for (let y = 0; y < RES; y++) for (let x = 0; x < RES; x++) {
    const i = y * RES + x, p = i * 4, k = y / hor, rd = ridge[i];
    const st = Math.min(1, trails[0][i] + trails[1][i] + trails[2][i]) * (1 - rd);
    A[p] = smoothstep(0.55, 1.05, k) * 0.85 * (1 - st * 0.8) * (1 - rd) * 255;   // pink horizon
    A[p + 1] = (0.3 + 0.5 * Math.max(0, 1 - k)) * (1 - st) * (1 - rd) * 255;      // navy sky
    A[p + 2] = trails[0][i] * (1 - rd) * 255;                                       // aqua stars
    B[p] = trails[1][i] * (1 - rd) * 255;                                           // yellow stars
    B[p + 1] = trails[2][i] * (1 - rd) * 255;                                       // pink stars
    B[p + 2] = rd * 255;                                                            // pines
    A[p + 3] = 255; B[p + 3] = 255;
  }
  img.updatePixels(); img2.updatePixels();
  risoPrint(img, img2, [
    { ch: 0, ink: INK.pink, angle: 15, cell: 5 },
    { ch: 1, ink: INK.navy, angle: 45, cell: 5 },
    { ch: 2, ink: INK.aqua, solid: true },
    { ch: 3, ink: INK.yellow, solid: true },
    { ch: 4, ink: INK.pink, solid: true },
    { ch: 5, ink: MIDNIGHT, solid: true },
  ]);
  t++;
  if (t >= EXPOSE + HOLD) restart(floor(random(1e6)));
}
