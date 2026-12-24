/* Sections rise into place the first time you scroll to them, and their bars and charts draw as they arrive.
   Runs on opacity and transform only, so scrolling stays smooth. New prices never replay it. */
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const WHAT = '.plate h1,.lede,.head.big h1,.panel,.flow-note,.as-table,.day,.news-day,.story,.steps>li,.how>*,.nudge,.start-top>*,.h-left,.h-pay,.h-moves,.ahead li,.a-side>section,.p-hero,.p-start,.p-sec,.p-cover,.k-cal,.f-out,.y-top,.n-lead,.n-next,.n-band h2,.n-band li,.n-foot>section,.n-read header,.n-read aside>section,.h-news article';
const OUT = 'cubic-bezier(.22,.8,.24,1)';
let io = null, seen = 0;

/* what is already on screen when a page opens: settled within about 450ms, barely moving */
const opening = new WeakSet();
function arrive(el, delay) {
  const now = opening.has(el);
  el.classList.remove('pre');
  el.animate([{ opacity: 0, transform: `translate3d(0,${now ? 8 : el.matches('.day,.story,li,article') ? 16 : 30}px,0)` }, { opacity: 1, transform: 'none' }], { duration: now ? 220 : 640, delay, easing: OUT, fill: 'backwards' });
  const grow = (sel, from, origin) => el.querySelectorAll(sel).forEach((i, k) => { if (i.closest('.pre')) return; i.style.transformOrigin = origin; i.animate([{ transform: from }, { transform: 'none' }], { duration: now ? 320 : 760, delay: now ? 40 + Math.min(k, 6) * 12 : delay + 140 + Math.min(k, 14) * 26, easing: OUT, fill: 'backwards' }); });
  grow('.track i,.bars i,.meter i,.c-bar i', 'scaleX(0)', 'left'); grow('.cols i,.mini i,.col path,.r-bar i,.y-b i,.t-mini i', 'scaleY(0)', 'bottom');
  el.querySelectorAll('.mix,.chart>svg:not(:has(.col))').forEach(s => s.animate([{ clipPath: 'inset(-30px 100% -30px -30px)' }, { clipPath: 'inset(-30px)' }], { duration: now ? 400 : 1000, delay: now ? 40 : delay + 140, easing: OUT, fill: 'backwards' }));
}

/* fresh: a new screen. Otherwise the same screen redrawn, where only parts not reached yet still wait */
export function reveal(root, fresh) {
  io?.disconnect(); if (calm.matches) return;
  if (fresh) seen = 0; else seen = Math.max(seen, scrollY + innerHeight);
  io = new IntersectionObserver(list => {
    seen = Math.max(seen, scrollY + innerHeight);
    list.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left).forEach((e, i) => { io.unobserve(e.target); arrive(e.target, opening.has(e.target) ? 0 : Math.min(i, 7) * 55); });
  }, { rootMargin: '0px 0px -5% 0px' });
  const wait = [...root.querySelectorAll(WHAT)].filter(el => el.getBoundingClientRect().top + scrollY >= seen); // measure first, then change
  if (fresh) wait.filter(el => el.getBoundingClientRect().top < innerHeight).forEach(el => opening.add(el));
  wait.forEach(el => { el.classList.add('pre'); io.observe(el); });
}
