// Opens the pages of this site without reloading, so the net behind them never stops.
// Anything unusual (a failed request, a page with formulas, a file) is left to the browser.
const still = matchMedia('(prefers-reduced-motion: reduce)');
const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)'; // --ease-out
const $ = (selector, root = document) => root.querySelector(selector);

const pages = new Map();
function load(path) {
  if (!pages.has(path)) {
    const page = fetch(path).then((r) => (r.ok && !r.redirected ? r.text() : Promise.reject(r.status)));
    page.catch(() => pages.delete(path));
    pages.set(path, page);
  }
  return pages.get(path);
}

/** The address behind a link, when it is another page of this site. */
function pageOf(event) {
  const link = event.target.closest?.('a[href]');
  if (!link || link.origin !== location.origin || link.target || link.hasAttribute('download') || !link.pathname.endsWith('/')) return null;
  return new URL(link.href);
}

/** 1 when the new page is further along the menu (or deeper inside a part of it), -1 when it is before. */
function direction(from, to) {
  const links = [...document.querySelectorAll('.top nav a')].map((a) => a.pathname);
  const place = (path) => links.findLastIndex((link) => path.startsWith(link)) * 100 + path.split('/').length;
  return place(to) < place(from) ? -1 : 1;
}

// The parts move one by one, not as a whole: fading <main> would switch off the blur of its glass panels.
// The footer only fades. Each animation gives one end; the other is how the part looks by itself.
const PARTS = '.intro > *, .stage, main > section:not(.intro) > *, .page > *, .entry > *, footer';
function slide(way, distance, duration, offset) {
  const parts = [...document.querySelectorAll(PARTS)].filter((part) => {
    const { top, bottom } = part.getBoundingClientRect();
    return top < innerHeight && bottom > 0;
  });
  return parts.map((part) => part.animate(
    [{ offset, opacity: 0, ...(part.matches('footer') ? {} : { transform: `translateX(${way * distance}px)` }) }],
    { duration, easing: EASE, fill: 'both' },
  ));
}
const leave = (way) => slide(-way, 36, 150, 1);
const enter = (way) => slide(way, 56, 340, 0);

function swap(next) {
  document.title = next.title;
  document.documentElement.lang = next.documentElement.lang;
  document.body.className = next.body.className;
  const links = next.querySelectorAll('.top nav a');
  document.querySelectorAll('.top nav a').forEach((a, i) => {
    const current = links[i].getAttribute('aria-current');
    if (current) a.setAttribute('aria-current', current); else a.removeAttribute('aria-current');
  });
  const main = document.adoptNode($('main', next));
  $('main').replaceWith(main);
  for (const script of main.querySelectorAll('script[type="module"][src]')) import(script.src).then((module) => module.open?.());
  main.tabIndex = -1;
  main.focus({ preventScroll: true }); // keyboard and screen readers continue from the new page
  dispatchEvent(new Event('pagechange'));
}

const scrolls = new Map(); // where each step of the history was left
let turn = 0, shown = location.pathname, step = history.state?.step ?? 0, running = [];
history.replaceState({ step }, '');
history.scrollRestoration = 'manual';
addEventListener('pagehide', () => { history.scrollRestoration = 'auto'; });
addEventListener('pageshow', () => { history.scrollRestoration = 'manual'; });

async function go(url, back) {
  const mine = ++turn;
  let next;
  try { next = new DOMParser().parseFromString(await load(url.pathname), 'text/html'); } catch { next = null; }
  if (mine !== turn) return; // another link was chosen meanwhile
  if (!next || !$('main', next) || $('script[src*="katex"]', next)) { if (back) location.reload(); else location.href = url.href; return; }

  const way = direction(shown, url.pathname);
  dispatchEvent(new Event('pageleave'));
  if (!still.matches) {
    running = leave(way);
    await Promise.allSettled(running.map((a) => a.finished));
    if (mine !== turn) return;
  }
  scrolls.set(step, scrollY);
  if (back) step = history.state?.step ?? 0;
  else history.pushState({ step: ++step }, '', url.href);
  shown = url.pathname;
  running.forEach((a) => a.cancel());
  swap(next);
  const target = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));
  if (target) target.scrollIntoView({ behavior: 'instant' });
  else scrollTo({ top: back ? scrolls.get(step) ?? 0 : 0, behavior: 'instant' });
  if (still.matches) return;
  running = enter(way);
  await Promise.allSettled(running.map((a) => a.finished));
  if (mine === turn) running.forEach((a) => a.cancel()); // leave nothing behind on the page
}

addEventListener('click', (event) => {
  if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const url = pageOf(event);
  if (!url || (url.pathname === shown && url.hash)) return;
  event.preventDefault();
  if (url.pathname === shown) { turn++; scrollTo({ top: 0 }); return; }
  go(url, false);
});
addEventListener('popstate', () => { if (location.pathname !== shown) go(new URL(location.href), true); });
// Fetch a page as soon as its link is pointed at.
for (const type of ['pointerover', 'focusin', 'touchstart']) addEventListener(type, (event) => {
  const url = pageOf(event);
  if (url && url.pathname !== shown) load(url.pathname).catch(() => {});
}, { passive: true });
