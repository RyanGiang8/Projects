/* The selected pill in tabs and the main bar slides from where it last was when another tab is picked. When its own tab only changes size it goes there at once. */
const last = new Map();
/* a tab that changes size after the pill was placed (a web font arriving, a count appearing) moves the pill with it */
const moved = g => { const on = g.querySelector('[aria-pressed=true],[aria-current]'), was = last.get(g.getAttribute('aria-label')); return on && was && on.offsetWidth && (on.offsetLeft !== was.x || on.offsetWidth !== was.w || on.offsetTop !== was.y || on.offsetHeight !== was.h); };
const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(list => { if (list.some(e => e.target.isConnected && moved(e.target.parentNode))) slide(); }) : null;
export function slide(root = document) {
  root.querySelectorAll('.pills,.tabs,nav.mainnav').forEach(g => {
    g.querySelectorAll(':scope>a,:scope>button').forEach(x => sizes?.observe(x));
    const on = g.querySelector('[aria-pressed=true],[aria-current]'), key = g.getAttribute('aria-label'); let t = g.querySelector('.thumb');
    if (!on) { t?.remove(); last.delete(key); return; }
    if (!t) { t = document.createElement('i'); t.className = 'thumb'; t.setAttribute('aria-hidden', 'true'); g.prepend(t); }
    const now = { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight, tab: on.dataset.v || on.getAttribute('href') || on.textContent }, was = last.get(key), live = t.getAnimations()[0];
    const from = live && was ? { ...was, ...(() => { const m = new DOMMatrix(getComputedStyle(t).transform); return { x: m.e, w: t.offsetWidth }; })() } : was;
    live?.cancel();
    Object.assign(t.style, { width: now.w + 'px', height: now.h + 'px', transform: `translate(${now.x}px,${now.y}px)` }); last.set(key, now);
    if (from && (live || was.tab !== now.tab) && now.w && from.w && (from.x !== now.x || from.w !== now.w) && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      t.animate([{ transform: `translate(${from.x}px,${now.y}px)`, width: from.w + 'px' }, { transform: `translate(${now.x}px,${now.y}px)`, width: now.w + 'px' }], { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
  });
}
/* a switch in a window (Spent, Received, Moved) slides the same way. The pill that moves is only there while it does */
const picked = new WeakMap();
document.addEventListener('change', e => {
  const g = e.target.type === 'radio' && e.target.closest('.seg:not(:has(legend:not(.sr)))'); if (!g) return;
  const o = g.getBoundingClientRect(), spot = i => { const r = i?.nextElementSibling?.getBoundingClientRect(); return r && { x: r.left - o.left - g.clientLeft, y: r.top - o.top - g.clientTop, w: r.width, h: r.height }; };
  const from = spot(picked.get(g) || [...g.querySelectorAll('input')].find(i => i.defaultChecked)), to = spot(e.target); picked.set(g, e.target); g.querySelector('.thumb')?.remove();
  if (!from?.w || !to.w || Math.abs(from.y - to.y) > 1 || from.x === to.x || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const t = document.createElement('i'); t.className = 'thumb'; t.setAttribute('aria-hidden', 'true'); Object.assign(t.style, { width: to.w + 'px', height: to.h + 'px' }); g.append(t); g.classList.add('sliding');
  t.animate([{ transform: `translate(${from.x}px,${from.y}px)`, width: from.w + 'px' }, { transform: `translate(${to.x}px,${to.y}px)`, width: to.w + 'px' }], { duration: 280, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' }).onfinish = () => { t.remove(); g.classList.remove('sliding'); };
});
