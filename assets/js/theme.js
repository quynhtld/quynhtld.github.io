// Light and dark. Follows the system until the visitor chooses.
const root = document.documentElement;
const button = document.querySelector('.theme');
const system = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : system.matches);

function announce() {
  button.setAttribute('aria-label', isDark() ? 'Use light theme' : 'Use dark theme');
  button.classList.toggle('dark', isDark());
  dispatchEvent(new Event('themechange'));
}
button.hidden = false;
button.addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark';
  const apply = () => { root.dataset.theme = next; announce(); };
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(apply);
  else apply();
  try { localStorage.theme = next; } catch {} // private windows may refuse storage
});
system.addEventListener('change', announce);
announce();
