// The 3D points on Home. They start as a Gaussian process surface and rearrange into
// a new shape for each part of the page: steps, a photographed cup, a written page.
const SIDE = 84, N = SIDE * SIDE;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a, b, t) => a + (b - a) * t;

let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => Math.sqrt(-2 * Math.log(random() + 1e-9)) * Math.cos(6.283 * random());

// ---------- the surface: Gaussian process regression ----------
const truth = (x, z) => 0.55 * Math.exp(-5 * ((x - 0.3) ** 2 + (z + 0.2) ** 2)) - 0.3 * Math.exp(-6 * ((x + 0.45) ** 2 + (z - 0.4) ** 2)) + 0.1 * Math.sin(4 * x + 1) * Math.cos(3 * z);
const kernel = (ax, az, bx, bz) => Math.exp(-((ax - bx) ** 2 + (az - bz) ** 2) / (2 * 0.36 ** 2));
const PRIOR = 0.24; // standard deviation where nothing has been measured
const gridX = (i) => ((i % SIDE) / (SIDE - 1)) * 2 - 1;
const gridZ = (i) => (Math.floor(i / SIDE) / (SIDE - 1)) * 2 - 1;

/** Posterior mean and standard deviation at every grid point, given measured grid indices. */
export function fit(measured) {
  const n = measured.length, xs = measured.map(gridX), zs = measured.map(gridZ);
  const L = []; // Cholesky factor
  for (let i = 0; i < n; i++) {
    L.push(new Float64Array(n));
    for (let j = 0; j <= i; j++) {
      let s = kernel(xs[i], zs[i], xs[j], zs[j]) + (i === j ? 1e-4 : 0);
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      L[i][j] = i === j ? Math.sqrt(s) : s / L[j][j];
    }
  }
  const solve = (b) => { const v = new Float64Array(n); for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i][k] * v[k]; v[i] = s / L[i][i]; } return v; };
  const y = solve(measured.map((m) => truth(gridX(m), gridZ(m))));
  const mean = new Float32Array(N), sd = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const x = gridX(i), z = gridZ(i), v = solve(xs.map((_, j) => kernel(x, z, xs[j], zs[j])));
    let m = 0, q = 0;
    for (let k = 0; k < n; k++) { m += v[k] * y[k]; q += v[k] * v[k]; }
    mean[i] = m; sd[i] = PRIOR * Math.sqrt(Math.max(0, 1 - q));
  }
  return { mean, sd };
}

// ---------- the other shapes, each returns [x, y, z, highlighted] ----------
function steps(i) {
  const s = i % 5, w = 0.4, top = -0.62 + s * 0.31;
  const x = -1 + s * w, side = random();
  if (side < 0.55) return [x + random() * w, top, random() * 1.2 - 0.6, s === 4];
  if (side < 0.8) return [x + random() * w, mix(-0.85, top, random()), 0.6, s === 4];
  return [x, mix(top - 0.31, top, random()), random() * 1.2 - 0.6, s === 4];
}
function cup(i) {
  const pick = i / N, a = random() * 6.283;
  if (pick < 0.14) { // ten cameras looking at the cup
    const k = i % 10, yaw = (k / 10) * 6.283, up = k % 2 ? 0.35 : -0.05, edge = Math.floor(random() * 8), t = random();
    const corner = (c) => [[-1, -1], [1, -1], [1, 1], [-1, 1]][c % 4];
    const [p, q] = edge < 4 ? [corner(edge), corner(edge + 1)] : [corner(edge), corner(edge)];
    const u = mix(p[0], q[0], t) * 0.11, v = mix(p[1], q[1], t) * 0.085, d = edge < 4 ? 1 : t;
    const r = 1.12 - 0.17 * d, sx = edge < 4 ? u : u * d, sy = edge < 4 ? v : v * d;
    return [Math.sin(yaw) * r + Math.cos(yaw) * sx, up + sy, Math.cos(yaw) * r - Math.sin(yaw) * sx, true];
  }
  if (pick < 0.3) { // handle
    const b = random() * 3.1416 - 1.5708, r = 0.23 + 0.05 * Math.cos(a);
    return [0.4 + Math.cos(b) * r, Math.sin(b) * r * 1.1, 0.05 * Math.sin(a), false];
  }
  if (pick < 0.42) { const r = 0.4 * Math.sqrt(random()); return [Math.cos(a) * r, 0.36, Math.sin(a) * r, false]; }
  const y = random() * 0.95 - 0.5, r = 0.43 - 0.06 * clamp((-0.3 - y) / 0.2) ** 2;
  return [Math.cos(a) * r, y, Math.sin(a) * r, false];
}
function sheet(i) {
  const row = i % 22, t = random();
  const bend = (x, y) => 0.1 * Math.sin(x * 2.2 + 0.6) + 0.03 * y;
  if (row < 3) { // edge of the paper
    const e = Math.floor(random() * 4), x = [t, 1, t, 0][e] * 1.5 - 0.75, y = [0, t, 1, t][e] * 2 - 1;
    return [x, y, bend(x, y), false];
  }
  if (row < 8) { // a small plot in the middle
    const x = t * 1.1 - 0.55;
    if (row < 5) return [x, -0.32, bend(x, -0.32), false];
    const y = -0.28 + 0.4 * Math.exp(-14 * (x - 0.1) ** 2) + 0.12 * Math.exp(-30 * (x + 0.32) ** 2);
    return [x, y, bend(x, y), true];
  }
  const line = row - 8, y = line < 7 ? 0.84 - line * 0.1 : -0.44 - (line - 7) * 0.075;
  const x = -0.55 + t * [0.6, 1.1, 1.08, 1.1, 1.04, 1.1, 0.7][line % 7];
  return [x, y + gauss() * 0.006, bend(x, y), false];
}

// ---------- drawing ----------
const VERTEX = `
attribute vec3 a0, a1, a2, a3; attribute vec4 mark; attribute float delay;
uniform float at, gather, scale, aspect; uniform vec2 turn;
varying float vMark, vFade;
float phase(float edge) { return smoothstep(0.0, 1.0, clamp((at - edge) * 1.5 - delay * 0.5, 0.0, 1.0)); }
void main() {
  float t1 = phase(0.0), t2 = phase(1.0), t3 = phase(2.0);
  vec3 p = mix(mix(mix(a0, a1, t1), a2, t2), a3, t3);
  float flight = sin(3.1416 * t1) + sin(3.1416 * t2) + sin(3.1416 * t3);
  vec3 away = normalize(vec3(sin(delay * 91.0), cos(delay * 57.0), sin(delay * 33.0 + 1.0)));
  p += away * (0.28 * flight + 1.1 * gather * gather);
  vMark = mix(mix(mix(mark.x, mark.y, t1), mark.z, t2), mark.w, t3);
  float c = cos(turn.x), s = sin(turn.x), d = cos(turn.y), e = sin(turn.y);
  p = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
  p = vec3(p.x, d * p.y - e * p.z, d * p.z + e * p.y);
  float w = 4.2 - p.z;
  gl_Position = vec4(p.x * 2.75 / aspect, p.y * 2.75, 0.0, w);
  float measured = mark.x * (1.0 - t1);
  gl_PointSize = scale * (2.5 + 0.4 * vMark + 6.0 * measured) * 4.2 / w;
  vFade = (0.4 + 0.6 * smoothstep(-1.2, 1.1, p.z)) * (1.0 - gather);
}`;
const FRAGMENT = `
precision mediump float; uniform vec3 ink, accent; varying float vMark, vFade;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.36, r) * mix(vFade, max(vFade, 0.85 * step(0.01, vFade)), vMark);
  gl_FragColor = vec4(mix(ink, accent, vMark) * a, a);
}`;

function start(stage, seen) {
  const canvas = stage.querySelector('canvas');
  const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: true });
  if (!gl) return; // the stage stays hidden and the text stands alone
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  stage.hidden = false;

  const uniform = (name) => gl.getUniformLocation(program, name);
  const U = Object.fromEntries(['at', 'gather', 'scale', 'aspect', 'turn', 'ink', 'accent'].map((n) => [n, uniform(n)]));
  const attribute = (name, size, data) => {
    const buffer = gl.createBuffer(), where = gl.getAttribLocation(program, name);
    const set = (d) => { gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); };
    set(data); gl.enableVertexAttribArray(where); gl.vertexAttribPointer(where, size, gl.FLOAT, false, 0, 0);
    return set;
  };

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const noise = Float32Array.from({ length: N }, () => clamp(gauss(), -2.2, 2.2));
  const marks = new Float32Array(N * 4);
  const first = [[-0.8, -0.7], [-0.2, -0.75], [0.3, -0.2], [0.75, -0.6], [-0.5, 0], [-0.45, 0.45], [0.1, 0.3], [0.35, -0.75], [-0.85, 0.2], [0.65, 0.1], [-0.1, -0.3]];
  const index = ([x, z]) => Math.round(((z + 1) / 2) * (SIDE - 1)) * SIDE + Math.round(((x + 1) / 2) * (SIDE - 1));
  let measured = first.map(index), sd;

  function surface() {
    const g = fit(measured), p = new Float32Array(N * 3);
    sd = g.sd;
    for (let i = 0; i < N; i++) { p[i * 3] = gridX(i); p[i * 3 + 1] = g.mean[i] + sd[i] * noise[i] - 0.05; p[i * 3 + 2] = gridZ(i); marks[i * 4] = 0; }
    for (const m of measured) marks[m * 4] = 1;
    return p;
  }
  let from = surface(), to = from, shown = from.slice(), blend = 1;
  const shapes = [steps, cup, sheet].map((shape, s) => {
    const p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const q = shape(i); p.set(q.slice(0, 3), i * 3); marks[i * 4 + s + 1] = +q[3]; }
    return p;
  });
  const setSurface = attribute('a0', 3, shown);
  shapes.forEach((p, i) => attribute(`a${i + 1}`, 3, p));
  const setMarks = attribute('mark', 4, marks);
  attribute('delay', 1, Float32Array.from({ length: N }, random));
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // State. Everything eases towards its target, and drawing stops once it arrives.
  const parts = [...document.querySelectorAll('[data-part]')];
  const rest = [[0.5, 0.42], [0.42, 0.34], [0.5, 0.3], [-0.35, 0.06]]; // resting view of each shape
  const wide = matchMedia('(min-width: 60rem)');
  let target = 0, at = 0, gather = still.matches || seen ? 0 : 1, last = 0, frame = 0;
  let drag = [0, 0], dragShown = [0, 0], held = null;

  const wake = () => { frame ||= requestAnimationFrame(draw); };
  function scrolled() {
    // Beside the text the points follow the page; on small screens they stay a surface.
    target = wide.matches ? parts.slice(1).reduce((s, p) => s + clamp((0.8 * innerHeight - p.getBoundingClientRect().top) / (0.6 * innerHeight)), 0) : 0;
    wake();
  }
  function resized() {
    const ratio = Math.min(devicePixelRatio || 1, 2), box = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, box.width * ratio); canvas.height = Math.max(1, box.height * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    scrolled();
  }
  function themed() {
    const style = getComputedStyle(canvas);
    const rgb = (value) => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); c.fillStyle = value; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255); };
    gl.uniform3fv(U.ink, rgb(style.color)); gl.uniform3fv(U.accent, rgb(style.caretColor));
    wake();
  }
  function draw(now) {
    frame = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
    const ease = (rate) => (still.matches ? 1 : 1 - Math.exp(-rate * dt));
    at += (target - at) * ease(9);
    gather = still.matches ? 0 : Math.max(0, gather - dt / 1.3);
    for (const i of [0, 1]) dragShown[i] += (drag[i] - dragShown[i]) * ease(14);
    if (blend < 1) {
      blend = still.matches ? 1 : Math.min(1, blend + dt / 0.6);
      const t = 1 - (1 - blend) ** 3;
      for (let i = 0; i < shown.length; i++) shown[i] = mix(from[i], to[i], t);
      setSurface(shown);
    }
    const view = still.matches ? Math.round(at) : at, k = Math.min(2, Math.floor(view)), f = view - k;
    const turn = [0, 1].map((i) => mix(rest[k][i], rest[k + 1][i], f) + dragShown[i]);
    const width = canvas.width, height = canvas.height, fit = Math.min(1, width / height / 0.98);
    gl.uniform1f(U.at, view); gl.uniform1f(U.gather, 1 - (1 - gather) ** 1.5);
    gl.uniform1f(U.aspect, width / height / fit); gl.uniform1f(U.scale, height / 620 * Math.max(0.8, fit));
    gl.uniform2fv(U.turn, turn);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.POINTS, 0, N);
    stage.dataset.at = Math.round(at);
    const moving = Math.abs(target - at) > 0.0005 || gather > 0 || blend < 1 || drag.some((d, i) => Math.abs(d - dragShown[i]) > 0.0005);
    if (moving) wake(); else last = 0;
  }

  const rotate = (x, y) => { drag = [drag[0] + x, clamp(drag[1] + y, -0.9, 0.9)]; wake(); };
  canvas.addEventListener('pointerdown', (e) => { held = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!held) return; rotate((e.clientX - held[0]) * 0.008, (e.clientY - held[1]) * 0.006); held = [e.clientX, e.clientY]; });
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { held = null; });
  canvas.addEventListener('keydown', (e) => {
    const by = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key];
    if (by) { e.preventDefault(); rotate(...by); }
  });

  const button = stage.querySelector('[data-measure]');
  button.addEventListener('click', () => {
    if (measured.length >= 22) measured = first.map(index);
    else measured = [...measured, sd.reduce((best, v, i) => (v > sd[best] ? i : best), 0)]; // where it is least certain
    from = shown.slice(); to = surface(); blend = 0;
    setMarks(marks);
    button.textContent = measured.length >= 22 ? 'Start again' : 'Add a measurement';
    wake();
  });

  canvas.addEventListener('webglcontextlost', () => { stage.hidden = true; });
  const done = new AbortController(), { signal } = done;
  addEventListener('scroll', scrolled, { passive: true, signal });
  addEventListener('themechange', themed, { signal });
  const sized = new ResizeObserver(resized);
  sized.observe(canvas);
  addEventListener('pagechange', () => { // Home was left: free the graphics memory
    if (stage.isConnected) return;
    done.abort(); sized.disconnect(); cancelAnimationFrame(frame); frame = -1;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }, { signal });
  themed();
}

/** Start the points on the page, once. nav.js calls this when Home is opened again. */
export function open() {
  const stage = document.querySelector('[data-stage]:not([data-on])');
  if (!stage) return;
  stage.dataset.on = '';
  let seen = false; // the points gather once per visit, not each time Home opens
  try { seen = !!sessionStorage.gathered; sessionStorage.gathered = 1; } catch {}
  start(stage, seen);
}
if (typeof document !== 'undefined') open();
