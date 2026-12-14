// The faint net of triangles behind every page. It shifts slowly, leaves space for the
// 3D points on Home, and stays still on posts and projects, or when less motion is asked for.
const SIZE = 128; // distance between points
const SPEED = 0.135; // lower is slower
const canvas = document.createElement('canvas');
canvas.className = 'mesh';
canvas.setAttribute('aria-hidden', 'true');
document.body.prepend(canvas);
const g = canvas.getContext('2d');

const still = matchMedia('(prefers-reduced-motion: reduce)');
let reading, text, stage, object, legend;
function look() { // what is on the page now
  reading = !!document.querySelector('.entry');
  text = document.querySelector('.intro, .page, .entry > header');
  stage = document.querySelector('[data-stage]');
  object = stage?.querySelector('canvas'); legend = stage?.querySelector('.legend');
  if (stage) new ResizeObserver(wake).observe(stage); // it appears a moment after the page
}

const hash = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
/** Smooth random value between -0.5 and 0.5 that changes with t; i and s pick which one. */
function wander(t, i, s) {
  const k = Math.floor(t), f = t - k, u = f * f * f * (f * (f * 6 - 15) + 10);
  const at = (n) => (hash(n, i, s) + hash(n, i + 1, s)) / 2;
  return at(k) + (at(k + 1) - at(k)) * u - 0.5;
}

function net(w, h, t) {
  const cols = Math.ceil(w / SIZE) + 3, rows = Math.ceil(h / SIZE) + 3;
  const points = Array.from({ length: rows }, (_, j) => Array.from({ length: cols }, (_, i) => [
    (i - 1 + (j % 2) * 0.5) * SIZE + 120 * wander(t + hash(i, j, 1) * 9, i * 1.7, j + 3),
    (j - 1) * SIZE + 120 * wander(t + hash(i, j, 2) * 9, i * 1.3, j + 70),
  ]));
  g.beginPath();
  points.forEach((row, j) => row.forEach((a, i) => {
    for (const b of [row[i + 1], points[j + 1]?.[i], points[j + 1]?.[j % 2 ? i + 1 : i - 1]]) if (b) { g.moveTo(...a); g.lineTo(...b); }
  }));
  g.stroke();
  g.beginPath();
  for (const row of points) for (const [x, y] of row) { g.moveTo(x + 2, y); g.arc(x, y, 2, 0, 7); }
  g.fill();
}

/** Make the net fainter behind words and clear it away behind the 3D points. */
let quiet = 1, quietTo = 1; // eases to 0 and back while the page changes
function quieten(w, h) {
  g.save();
  g.globalAlpha = quiet;
  g.globalCompositeOperation = 'destination-out';
  if (text) {
    const { left, right } = text.getBoundingClientRect(), a = left - 60, b = right + 60, edge = 60 / (b - a);
    const fade = g.createLinearGradient(a, 0, b, 0);
    for (const [at, alpha] of [[0, 0], [edge, 0.5], [1 - edge, 0.5], [1, 0]]) fade.addColorStop(at, `rgb(0 0 0 / ${alpha})`);
    g.fillStyle = fade; g.fillRect(a, 0, b - a, h);
  }
  if (object && !stage.hidden) {
    const circle = (box, rx, ry, inner, alpha) => {
      g.save();
      g.translate(box.left + box.width / 2, box.top + box.height / 2); g.scale(box.width * rx, box.height * ry);
      const fade = g.createRadialGradient(0, 0, inner, 0, 0, 1);
      fade.addColorStop(0, `rgb(0 0 0 / ${alpha})`); fade.addColorStop(1, 'transparent');
      g.fillStyle = fade; g.fillRect(-1, -1, 2, 2); g.restore();
    };
    circle(object.getBoundingClientRect(), 0.56, 0.6, 0.66, 1);
    if (stage.dataset.at === '0') circle(legend.getBoundingClientRect(), 0.75, 0.9, 0.5, 0.6);
  }
  g.restore();
}

let frame = 0, last = 0, clock = ((Date.now() / 1000) % 1e6) * SPEED, drawn = false; // the time of day sets the first shape
function draw(now) {
  frame = 0;
  if (document.hidden && drawn) { last = 0; return; }
  drawn = true;
  const moving = !still.matches && !reading, settling = quiet !== quietTo;
  if (!moving || settling || !last || now - last > 30) { // 30 drawings a second are enough at this speed
    const passed = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
    if (moving) clock += passed * SPEED;
    quiet = still.matches ? quietTo : quiet + Math.sign(quietTo - quiet) * Math.min(Math.abs(quietTo - quiet), passed / 0.16);
    last = moving || settling ? now : 0;
    const ratio = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight;
    const width = Math.round(w * ratio), height = Math.round(h * ratio);
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, w, h);
    g.strokeStyle = g.fillStyle = colour;
    net(w, h, clock);
    quieten(w, h);
  }
  if (moving || quiet !== quietTo) frame = requestAnimationFrame(draw);
}
let colour;
const wake = () => { frame ||= requestAnimationFrame(draw); };
const tint = () => { colour = getComputedStyle(canvas).color; };
const themed = () => { tint(); wake(); };
addEventListener('themechange', themed);
addEventListener('resize', wake);
addEventListener('scroll', wake, { passive: true });
document.addEventListener('visibilitychange', wake);
still.addEventListener('change', wake);
addEventListener('pageleave', () => { quietTo = 0; wake(); });
addEventListener('pagechange', () => { look(); quietTo = 1; wake(); });
look();
tint();
draw(performance.now()); // at once, so the first picture of the page already has it
