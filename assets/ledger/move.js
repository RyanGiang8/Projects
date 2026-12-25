/* My Budget: how things move. Pages come from the side of the tab that was picked, figures roll to their new value,
   pop-ups leave the way they came, and the title bar takes over the page's main figure once it has scrolled away.
   Opacity and transform only. With reduced motion switched on, everything is simply there. */
const calm = matchMedia('(prefers-reduced-motion: reduce)'), phone = matchMedia('(max-width:760px)'), OUT = 'cubic-bezier(.22,.8,.24,1)';
const TABS = ['overview', 'activity', 'plan', 'portfolio', 'research', 'news', 'start'];

/* which way the next page lies: 1 to the right or deeper in, -1 to the left or back out */
const spot = () => { const [tab, ...in_] = location.hash.replace(/^#\/?/, '').split('?')[0].split('/'); return [Math.max(0, TABS.indexOf(tab || 'overview')), in_.filter(Boolean).length]; };
let was = spot();
export function heading() { const now = spot(), d = Math.sign(now[0] - was[0]) || Math.sign(now[1] - was[1]); was = now; return d; }

/* an icon draws its own line when its tab is picked */
export function draw(el) {
  if (calm.matches) return;
  el?.querySelectorAll('svg path').forEach(p => { const n = p.getTotalLength?.(); if (n) p.animate([{ strokeDasharray: `${n} ${n}`, strokeDashoffset: n }, { strokeDasharray: `${n} ${n}`, strokeDashoffset: 0 }], { duration: 520, easing: OUT }); });
}

/* ---------- figures ---------- */
const FIG = '.plate h1,.h-left b,.figure,.p-figure,.a-figure,.h-due,.a-facts dd', NUM = /\d[\d,.]*\d|\d/g;
export const figures = root => calm.matches ? null : [...root.querySelectorAll(FIG)].map(e => e.textContent);
/* only the digits that changed move, up for more and down for less, and the plain text is put back afterwards */
export function roll(root, old) {
  const all = old ? [...root.querySelectorAll(FIG)] : []; if (!all.length || all.length !== old.length) return;
  all.forEach((el, n) => {
    if (el.textContent === old[n]) return;
    const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
    const before = old[n].match(NUM) || []; let k = 0; const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), texts = []; while (walk.nextNode()) texts.push(walk.currentNode);
    for (const t of texts) {
      const parts = document.createDocumentFragment(), wraps = []; let at = 0, m; NUM.lastIndex = 0;
      while ((m = NUM.exec(t.data))) {
        const a = before[k++] || '', b = m[0]; if (a === b) continue;
        const up = +b.replace(/,/g, '') >= +a.replace(/,/g, '') ? 1 : -1, w = document.createElement('span'); w.className = 'roll'; let i = 0;
        [...b].forEach((c, j) => { if (!/\d/.test(c) || a[a.length - b.length + j] === c) return w.append(c); const s = document.createElement('span'); s.textContent = c; w.append(s); s.animate([{ transform: `translateY(${up * 48}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: i++ * 26, easing: OUT, fill: 'backwards' }); });
        parts.append(t.data.slice(at, m.index), w); at = m.index + b.length; wraps.push(w);
      }
      if (!wraps.length) continue;
      parts.append(t.data.slice(at)); t.replaceWith(parts);
      setTimeout(() => wraps.forEach(w => { const p = w.parentNode; if (p) { w.replaceWith(w.textContent); p.normalize(); } }), 760);
    }
  });
}

/* another month: what is listed comes in from the side it lies on */
export function shift(root, dir) {
  if (calm.matches) return;
  const seen = [...root.querySelectorAll('#list .day,#a-cats li,.b-sheet>ul>li,.a-side .rail,.h-bills li')].filter(e => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0 && !e.classList.contains('pre'); });
  seen.slice(0, 32).forEach((e, i) => e.animate([{ opacity: 0, transform: `translate3d(${dir * 22}px,${dir ? 0 : 8}px,0)` }, { opacity: 1, transform: 'none' }], { duration: 300, delay: Math.min(i, 8) * 22, easing: OUT, fill: 'backwards' }));
}

/* ---------- pop-ups ---------- */
/* closed for good already; what is left on screen only plays its way out and cannot be touched */
export function leave(d, top = 0) {
  if (calm.matches || d.dataset.pulled) { delete d.dataset.pulled; return d.remove(); }
  const dim = document.createElement('i'), sheet = phone.matches, ms = sheet ? 220 : 150; dim.className = 'bye-dim'; d.before(dim);
  d.dataset.bye = ''; d.inert = true; d.scrollTop = top;
  d.animate([{ opacity: 1, transform: 'none' }, sheet ? { opacity: 1, transform: 'translateY(100%)' } : { opacity: 0, transform: 'translateY(10px) scale(.98)' }], { duration: ms, easing: 'cubic-bezier(.4,0,.8,.4)', fill: 'forwards' });
  dim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: 'forwards' });
  setTimeout(() => { dim.remove(); if ('bye' in d.dataset) { stay(d); d.remove(); } }, ms);
}
export function stay(d) { delete d.dataset.bye; d.inert = false; d.getAnimations().forEach(a => a.cancel()); }

/* ---------- title bar ---------- */
let io = null;
const now = root => {
  const t = s => root.querySelector(s)?.textContent.trim() || '', money = s => t(s).match(/[-–−]?\$[\d,.]+\d/)?.[0] || '';
  if (root.querySelector('.plate h1')) return /^You saved/.test(t('.plate h1')) ? [money('.plate h1'), 'saved'] : [];
  if (root.querySelector('.a-figure')) return [money('.a-figure'), /^went out/.test(t('.a-words')) ? 'out' : ''];
  if (root.querySelector('.v-name')) return [t('.v-name b,.v-name h1').split(/\s/)[0], money('.p-figure')];
  if (root.querySelector('.p-figure')) return [money('.p-figure'), root.querySelector('#port') ? '' : /over/.test(t('.p-say')) ? 'over' : 'left'];
  return [];
};
export function title(root) {
  const bar = document.querySelector('#bar'), el = root.querySelector('.plate h1,.a-figure,.p-figure'), [big, word] = now(root), slot = bar.querySelector('.now'); io?.disconnect();
  if (!slot) return; if (!el || !big) return bar.classList.remove('past');
  slot.replaceChildren(Object.assign(document.createElement('b'), { textContent: big }), Object.assign(document.createElement('span'), { textContent: word ? ' ' + word : '' }));
  io = new IntersectionObserver(l => { const e = l.at(-1); if (!el.isConnected) return; bar.classList.toggle('past', !e.isIntersecting && e.boundingClientRect.top < 200); }, { rootMargin: '-104px 0px 0px 0px' }); io.observe(el);
}
/* a hairline under what stays put, once something passes beneath it */
addEventListener('scroll', () => document.documentElement.classList.toggle('down', scrollY > 300), { passive: true });
/* the tab you are on, or the figure in the title bar, takes you back to the top */
document.addEventListener('click', e => {
  const a = e.target.closest('nav.mainnav a[aria-current],.bar.past .brand'); if (!a || e.metaKey || e.ctrlKey || scrollY < 8) return;
  if (!a.matches('.brand') && a.getAttribute('href') !== (location.hash || '#/overview')) return;
  e.preventDefault(); scrollTo({ top: 0, behavior: calm.matches ? 'instant' : 'smooth' });
});
