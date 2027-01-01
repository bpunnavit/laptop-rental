// Page changes: the old page slides away, then the parts of the new page
// arrive one after another. Visitors who ask for less motion get none.
const still = matchMedia('(prefers-reduced-motion: reduce)');
const SOFT = 'cubic-bezier(.2, .8, .2, 1)';
const BOUNCE = 'cubic-bezier(.3, 1.5, .5, 1)';

// direction: 1 when the new page is further right in the menu, -1 when left.
export function leave(main, direction) {
  if (still.matches || document.hidden) return null;
  const gone = main.animate([{}, { opacity: 0, transform: `translateX(${-32 * direction}px)` }], { duration: 150, easing: 'ease-in', fill: 'forwards' });
  // The timer covers a tab that is hidden halfway, where animations pause.
  return Promise.race([gone.finished.catch(() => {}), new Promise((done) => setTimeout(done, 250))]);
}

export function arrive(main, nav, direction) {
  main.getAnimations().forEach((a) => a.cancel());
  if (still.matches) return;
  const play = (items, from, { start = 0, step = 50, most = 500, duration = 450, easing = SOFT, origin } = {}) =>
    [...items].forEach((el, i) => {
      if (origin) el.style.transformOrigin = origin;
      el.animate([from, {}], { duration, easing, delay: start + Math.min(i * step, most), fill: 'backwards' });
    });
  const all = (selector) => main.querySelectorAll(selector);

  play(nav.querySelectorAll('.tab[aria-current] i'), { transform: 'scaleX(0)' }, { duration: 350 });
  // Large parts rise, in reading order.
  const parts = [...(main.firstElementChild?.children || [])]
    .flatMap((el) => (el.matches('section:not(.card, .results), .halves') ? [...el.children] : [el]));
  play(parts, { opacity: 0, transform: `translate(${24 * direction}px, 20px)` }, { step: 70 });
  // Rows slide in, keys drop into place.
  play(all('.result, .item'), { opacity: 0, transform: `translateX(${40 * direction}px)` }, { start: 150, step: 60 });
  play(all('.keypad .hour, .days .hour, .rent b'), { opacity: 0, transform: 'translateY(-22px)' }, { start: 180, step: 45, easing: BOUNCE });
  play(all('.strip i.yours'), { transform: 'scale(0)' }, { start: 350, step: 25, most: 400, duration: 350, easing: BOUNCE });
  // The battery fills up and the big laptop opens its lid.
  play(all('.battery i'), { transform: 'scaleY(0)' }, { start: 300, step: 110, easing: BOUNCE, origin: 'bottom' });
  play(all('.hero .laptop-icon rect'), { transform: 'scaleY(0)' }, { start: 250, duration: 650, easing: BOUNCE, origin: '50% 14.58px' });
  play(all('.photo-big .lid'), { transform: 'scaleY(0)' }, { start: 250, duration: 650, easing: BOUNCE, origin: '50% 226px' });
  play(nav.querySelectorAll('.tab em'), { transform: 'scale(0)' }, { start: 200, easing: BOUNCE });
}
