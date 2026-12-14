// Marks the titles on Home that are held at the top, so the glass behind them shows only then.
const titles = () => document.querySelectorAll('.home main > section > h2');
function check() {
  for (const title of titles()) title.classList.toggle('pinned', title.getBoundingClientRect().top <= parseFloat(getComputedStyle(title).top) + 0.5);
}
for (const type of ['scroll', 'resize', 'pagechange']) addEventListener(type, check, { passive: true });
check();
