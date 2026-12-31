/* Sections rise into place the first time you scroll to them, and their bars and charts draw as they arrive.
   Runs on opacity and transform only, so scrolling stays smooth. New prices never replay it. */
import { drawIn, bend } from './charts.js';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const WHAT = '.plate h1,.lede,.head.big h1,.panel,.v-sheet>ul>li,.b-sheet>ul>li,.h-accts li,.v-watch li,.v-facts>*,.flow-note,.as-table,.day,.news-day,.story,.steps>li,.how>*,.nudge,.start-top>*,.h-left,.h-pay,.h-moves,.ahead li,.a-side>section,.p-hero,.p-start,.p-sec,.p-cover,.k-cal,.f-out,.y-top,.n-lead,.n-next,.n-band h2,.n-band li,.n-foot>section,.r-hero,.r-map,.n-read header,.n-read aside>section,.h-news article';
const OUT = 'cubic-bezier(.22,.8,.24,1)';
let io = null, ahead = null, seen = 0, way = 0;
const phone = matchMedia('(max-width:760px)');
/* how fast the page is moving, in px per ms, eased over the last few frames */
let pace = 0, lastY = 0, lastT = 0;
addEventListener('scroll', () => { const t = performance.now(), dt = t - lastT, v = Math.abs(scrollY - lastY) / Math.max(1, dt); pace = dt > 160 ? 0 : pace * .5 + v * .5; lastY = scrollY; lastT = t; if (near.size && fast()) near.forEach(there); }, { passive: true });
/* a flick outruns any entrance, so what lies up to a screen ahead is simply there when it arrives */
const near = new Set(), there = el => { near.delete(el); io?.unobserve(el); ahead?.unobserve(el); el.classList.remove('pre'); };
const fast = () => performance.now() - lastT < 160 && pace > 2;

/* what is already on screen when a page opens: settled within about 450ms, barely moving */
const opening = new WeakSet();
function arrive(el, delay) {
  const now = opening.has(el), from = now && way ? `translate3d(${way * 24}px,0,0)` : `translate3d(0,${now ? 8 : el.matches('.day,.story,li,article') ? 18 : 32}px,0)`;
  el.classList.remove('pre');
  if (!now && phone.matches) { // on a phone: shorter, closer, and only what the eye can follow, so a thumb never waits for the page
    el.animate([{ opacity: 0, transform: `translate3d(0,${el.matches('.day,.story,li,article') ? 14 : 22}px,0)` }, { opacity: 1, transform: 'none' }], { duration: 460, delay, easing: OUT, fill: 'backwards' }); grown(el, false, delay - 60);
    return el.querySelectorAll('.badge,.ic').forEach((i, k) => { if (k < 4 && !i.closest('.pre')) i.animate([{ transform: 'scale(.7)' }, { transform: 'none' }], { duration: 380, delay: delay + 60 + k * 30, easing: 'cubic-bezier(.3,1.4,.5,1)', fill: 'backwards' }); });
  }
  el.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: 'none' }], { duration: now ? 300 : 640, delay, easing: OUT, fill: 'backwards' });
  grown(el, now, delay);
  if (!now) el.querySelectorAll('.badge,.ic').forEach((i, k) => { if (!i.closest('.pre')) i.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 460, delay: delay + 90 + Math.min(k, 8) * 40, easing: 'cubic-bezier(.3,1.4,.5,1)', fill: 'backwards' }); });
}
/* bars grow and lines draw. Also used when another range is picked and only the chart is new */
export function grown(el, now = false, delay = 0) {
  if (calm.matches || !el) return;
  const grow = (sel, from, origin) => el.querySelectorAll(sel).forEach((i, k) => { if (i.closest('.pre')) return; i.style.transformOrigin = origin; i.animate([{ transform: from }, { transform: 'none' }], { duration: now ? 320 : 760, delay: now ? 40 + Math.min(k, 6) * 12 : delay + 140 + Math.min(k, 14) * 26, easing: OUT, fill: 'backwards' }); });
  grow('.track i,.bars i,.meter i,.c-bar i', 'scaleX(0)', 'left'); grow('.cols i,.mini i,.col path,.r-bar i,.y-b i,.t-mini i', 'scaleY(0)', 'bottom');
  el.querySelectorAll('.chart>svg,svg.spark').forEach(s => { if (!s.closest('.pre')) drawIn(s, now, now ? 40 : delay + 140); });
  el.querySelectorAll('.mix').forEach(s => s.animate([{ clipPath: 'inset(-30px 100% -30px -30px)' }, { clipPath: 'inset(-30px)' }], { duration: now ? 400 : 1000, delay: now ? 40 : delay + 140, easing: OUT, fill: 'backwards' }));
}

/* another range was picked: what is there turns into it where it can, and is drawn afresh where it can't */
export function turned(el, now) {
  if (calm.matches || !el) return; const s = [...el.querySelectorAll('.chart>svg')]; if (s.length && s.every(bend)) return; grown(el, now);
}

/* fresh: a new screen. Otherwise the same screen redrawn, where only parts not reached yet still wait */
export function reveal(root, fresh, dir = 0) {
  way = dir; io?.disconnect(); ahead?.disconnect(); ahead = null; near.clear(); if (calm.matches) return;
  if (fresh) seen = 0; else seen = Math.max(seen, scrollY + innerHeight);
  io = new IntersectionObserver(list => {
    seen = Math.max(seen, scrollY + innerHeight);
    list.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left).forEach((e, i) => { io.unobserve(e.target); ahead?.unobserve(e.target); near.delete(e.target); if (!e.target.classList.contains('pre')) return; arrive(e.target, opening.has(e.target) ? Math.min(i, 4) * 20 : phone.matches ? Math.min(i, 4) * 40 : Math.min(i, 7) * 55); });
  }, { rootMargin: phone.matches ? '0px 0px -2% 0px' : '0px 0px -5% 0px' });
  if (phone.matches) ahead = new IntersectionObserver(list => { const quick = fast(); list.forEach(e => { const el = e.target; if (!e.isIntersecting || !el.classList.contains('pre')) near.delete(el); else if (quick) there(el); else near.add(el); }); }, { rootMargin: '0px 0px 110% 0px' });
  const wait = [...root.querySelectorAll(WHAT)].filter(el => el.getBoundingClientRect().top + scrollY >= seen); // measure first, then change
  if (fresh) wait.filter(el => el.getBoundingClientRect().top < innerHeight).forEach(el => opening.add(el));
  wait.forEach(el => { el.classList.add('pre'); io.observe(el); ahead?.observe(el); });
}
