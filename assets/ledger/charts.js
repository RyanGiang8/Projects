/* My Budget: hand-drawn charts. No library. */
import { html, axis, cash, round, date, icon, $, tell } from './ui.js';
const NS = 'http://www.w3.org/2000/svg';
const el = (n, a = {}, parent) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); parent?.append(e); return e; };
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Text made larger, by the browser's own font size or by its text zoom. One hidden line of 1rem and one of 16px show how much, whichever way it is done.
   --t is the whole enlargement and --a the part that text zoom multiplies by itself, so a size capped to the screen is divided by it.
   .big is set only when the enlarged text no longer suits the screen, and screens.css stacks things then. At the usual size nothing here applies. */
const root = document.documentElement, ruler = document.createElement('div');
ruler.setAttribute('aria-hidden', 'true'); ruler.style.cssText = 'position:absolute;top:0;visibility:hidden;pointer-events:none';
ruler.innerHTML = '<i style="display:block;font-size:1rem;line-height:1">x</i><i style="display:block;font-size:16px;line-height:1">x</i>'; document.body.append(ruler);
const big = () => root.classList.contains('big');
let grown = 1;
function measure() {
  const [t, a] = [...ruler.children].map(e => Math.max(1, e.offsetHeight / 16)), large = t > 1.05 && innerWidth / t < 376, was = grown + '|' + big();
  grown = t; root.classList.toggle('big', large); root.classList.toggle('lift', t > 1.2); root.classList.toggle('mid', t > 1.05 && innerWidth > 760 && innerWidth / t <= 860); if (t > 1) { root.style.setProperty('--t', t); root.style.setProperty('--a', a); } else { root.style.removeProperty('--t'); root.style.removeProperty('--a'); }
  if (was !== grown + '|' + large) { dispatchEvent(new Event('textsize')); dispatchEvent(new Event('resize')); }
}
measure(); addEventListener('resize', measure);
{ const ro = new ResizeObserver(measure); [...ruler.children].forEach(e => ro.observe(e)); }
/* how much larger the text in a chart is drawn; on a narrow screen it stops where the labels would meet */
const chartText = () => big() ? Math.max(1, Math.min(grown, innerWidth * .054 / 12)) : grown;

/* redraw on width change, stop when the element leaves the page */
function live(node, draw) {
  let w = Math.round(node.clientWidth); if (w) draw(w); // drawn at once, so the page has its real height before anything measures it
  const again = () => { if (!node.isConnected) return gone(); if (w) draw(w); }, gone = () => { ro.disconnect(); removeEventListener('textsize', again); }; // a chart that left the page lets go of everything
  const ro = new ResizeObserver(() => { if (!node.isConnected) return gone(); const n = Math.round(node.clientWidth); if (n && n !== w) { w = n; requestAnimationFrame(() => { if (node.isConnected) draw(n); }); } });
  ro.observe(node);
  addEventListener('textsize', again);
}
function niceTicks(lo, hi, n = 4) {
  const span = hi - lo || Math.abs(hi) || 1, raw = span / n, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => s >= raw), out = [];
  for (let v = Math.floor(lo / step) * step; v <= hi + step * 0.999; v += step) out.push(+v.toFixed(8));
  return out;
}

/* gridlines that round to the same label say nothing, so they are written out until each one differs */
function labelled(ticks, fmt) {
  const shown = s => { const m = String(s).match(/([\d,.]+)([KMB]?)/); return m ? +m[1].replace(/,/g, '') * ({ K: 1e3, M: 1e6, B: 1e9 }[m[2]] || 1) : NaN; };
  const full = n => '$' + n.toLocaleString('en-CA', { maximumFractionDigits: 8 });
  const f = [fmt, round, cash, full].find(f => new Set(ticks.map(t => f(t))).size === ticks.length && ticks.every(t => !(Math.abs(shown(f(t)) - Math.abs(t)) > Math.abs(ticks[1] - ticks[0]) * .05))) || fmt;
  return ticks.map(t => f(t));
}

/* ---------- the money as threads: each line is one note, carried from pay to purchase. The lines twist together in the middle and part again ---------- */
const NOTES = [5, 10, 20, 50, 100, 250, 500, 1000, 2000, 5000, 10000];
const noteFor = (total, max) => NOTES.find(n => total / n <= max) || Math.ceil(total / max / 10000) * 10000;
function allot(items, count) { // whole lines per item, largest remainder, never zero
  const sum = items.reduce((s, x) => s + x.amount, 0) || 1, a = items.map(x => { const e = x.amount / sum * count; return { e, n: Math.max(1, Math.floor(e)) }; });
  let left = count - a.reduce((s, o) => s + o.n, 0);
  for (const o of [...a].sort((p, q) => (q.e - q.n) - (p.e - p.n))) { if (left <= 0) break; o.n++; left--; }
  while (left < 0) { const o = a.reduce((m, p) => p.n > m.n ? p : m); if (o.n < 2) break; o.n--; left++; }
  return a.map(o => o.n);
}
/* the one picked stands in front; the rest fade together as one picture, so their crossings don't show through */
function strands(g, lines, of, hot, one, w, h) {
  if (!hot) return lines.forEach(one);
  lines.filter(l => of(l) !== hot).forEach(one);
  g.globalCompositeOperation = 'destination-out'; g.globalAlpha = .84; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
  lines.filter(l => of(l) === hot).forEach(one);
}
/* run: how far along its opening the picture is. It is kept by the caller, so a redraw in the middle carries on instead of starting over. pour: the threads stream in; otherwise only the wave runs through them */
export function flow(node, { sources: every, dests, groups = [], run, room, onHover, onUnit }) {
  const total = Math.max(1, dests.reduce((s, d) => s + d.amount, 0));
  let hot = null, raf = 0, shown = '';
  const draw = width => {
    cancelAnimationFrame(raf); node.classList.remove('drawing');
    const large = grown > 1.05 && width < 560 * grown, wide = Math.max(1, Math.min(grown, width / 560)); let need = null;
    node.classList.toggle('stacked', large);
    if (large) { // names in full above their amounts, in a column as wide as the longest one
      node.innerHTML = html`${dests.map(d => html`<span class="flow-dest"><i></i><span>${d.name}</span><b>${cash(d.amount)}</b></span>`)}`;
      const l = [...node.children]; need = { w: Math.ceil(Math.max(...l.map(e => e.offsetWidth))), h: Math.ceil(Math.max(...l.map(e => e.offsetHeight))) };
    }
    const lots = !large && width < 560 && groups.length > 0; // on a phone the threads land in a handful of groups, so they get the room; pick one to see what is in it
    const own = every[every.length - 1]?.had && every[every.length - 1], sources = lots && every.length > 2 ? own ? [{ name: 'Money in', amount: every.slice(0, -1).reduce((s, x) => s + x.amount, 0) }, own] : [every[0], { name: 'Everything else', amount: every.slice(1).reduce((s, x) => s + x.amount, 0) }] : every; // two at most on a phone, one above the threads and one below
    const D = lots ? groups.map(x => ({ id: x.id, name: x.name, group: x.id, items: dests.filter(d => d.group === x.id) })).filter(x => x.items.length).map(x => ({ ...x, color: x.items[0].color, amount: x.items.reduce((s, d) => s + d.amount, 0) })) : dests;
    const label = d => html`<i style="background:${d.color}"></i><span>${d.name}</span><b>${cash(d.amount)}${lots ? icon(d.items[1] ? 'down' : 'next') : ''}</b>`; node.classList.toggle('lots', lots);
    if (lots) { node.innerHTML = D.map(d => `<span class="flow-dest">${label(d)}</span>`).join(''); const l = [...node.children]; need = { w: Math.ceil(Math.max(...l.map(e => e.getBoundingClientRect().width))) + 1, h: Math.ceil(Math.max(...l.map(e => e.offsetHeight))) + 6 }; }
    const small = large || width < 640, unit = noteFor(total, small ? 110 : 250), N = Math.max(D.length, sources.length, Math.round(total / unit));
    const right = allot(D, N), left = allot(sources, right.reduce((a, b) => a + b, 0)); onUnit?.(unit);
    const gap = small ? 2.4 : 1.36, padL = small ? 0 : 158 * wide, padR = need ? Math.min(width - 60, need.w + 14) : small ? 188 : 236 * wide, minH = need ? need.h + 12 : small ? 36 : 27 * wide;
    let y = 6, prev = null;
    const slots = D.map((d, i) => { if (prev && prev !== d.group) y += small ? 7 : 18; prev = d.group; const h = Math.max(minH, right[i] * gap + 8), s = { d, top: y, h, mid: y + h / 2 }; y += h; return s; });
    if (lots && room && slots.length > 1) { const more = room(y + 6); if (more > 0) { slots.forEach((o, i) => { const d = more * i / (slots.length - 1); o.top += d; o.mid += d; }); y += more; } } // a little taller when that lets the first screen end cleanly
    const srcGap = small ? 56 : 34, srcH = left.reduce((s, n) => s + n * gap, 0) + srcGap * (sources.length - 1), H = Math.ceil(Math.max(y + 6, large ? 0 : small ? slots.length < 4 ? srcH + 92 : 0 : 48)), low = (H - y - 6) / 2;
    if (low > 1) slots.forEach(o => { o.top += low; o.mid += low; });
    let sy = (H - srcH) / 2;
    const src = sources.map((s, i) => { const h = left[i] * gap, o = { s, top: sy, h, mid: sy + h / 2 }; sy += h + srcGap; return o; });
    const yl = src.flatMap((o, i) => Array.from({ length: left[i] }, (_, k) => o.top + k * gap));
    const lines = slots.flatMap((o, i) => Array.from({ length: right[i] }, (_, k) => ({ c: o.d.color, id: o.d.id, href: o.d.href, yr: o.mid + (k - (right[i] - 1) / 2) * gap })));
    const n = lines.length, x0 = padL, W = width - padR - x0, waist = small ? .8 : .5, cy = H / 2, amp = Math.min(small ? 16 : 34, H * .09), STEPS = Math.max(50, Math.round(W / 7));
    const ease = t => t * t * t * (t * (t * 6 - 15) + 10), clamp = t => t < 0 ? 0 : t > 1 ? 1 : t;
    /* each thread is a resting course plus a wave. The wave is kept as two halves (a sine and a cosine), so it can travel along the thread and come to rest without working the whole shape out again */
    lines.forEach((l, i) => {
      const yw = cy + (i - n / 2) * waist, a = i / n * Math.PI * 2, from = yl[i] ?? yl[yl.length - 1]; l.base = new Float64Array(STEPS + 1); l.sin = new Float64Array(STEPS + 1); l.cos = new Float64Array(STEPS + 1); l.y = new Float64Array(STEPS + 1);
      for (let s = 0; s <= STEPS; s++) {
        const t = s / STEPS, k = amp * Math.sin(Math.PI * clamp((t - .04) / .8)) ** 2 * (.55 + .45 * Math.cos(a * 2 + t * 6)), at = t * Math.PI * 5 + a * 3;
        l.base[s] = t < .42 ? from + (yw - from) * ease(t / .42) : yw + (l.yr - yw) * ease(clamp((t - .42) / .58)); l.sin[s] = k * Math.sin(at); l.cos[s] = k * Math.cos(at); l.y[s] = l.base[s] + l.sin[s];
      }
      l.late = 380 * i / n + 420 * ((i * .618034) % 1); // no two neighbours set off together
    });
    const drawing = html`<canvas aria-hidden="true"></canvas>
      ${large ? '' : src.map((o, i) => html`<div class="flow-src" style="top:${!small ? o.mid : i && i === src.length - 1 ? o.top + o.h + 5 : o.top - 45}px"><b>${cash(o.s.amount)}</b><span>${o.s.name}</span></div>`)}
      ${slots.map(o => lots && !o.d.items[1] ? html`<a class="flow-dest" href="${o.d.items[0].href}" data-id="${o.d.id}" style="top:${o.top}px;height:${o.h}px;width:${padR - 10}px">${label(o.d)}</a>` : lots ? html`<button type="button" class="flow-dest" data-id="${o.d.id}" aria-expanded="false" aria-controls="flow-cats" style="top:${o.top}px;height:${o.h}px;width:${padR - 10}px">${label(o.d)}</button>` : html`<a class="flow-dest" href="${o.d.href}" data-id="${o.d.id}" style="top:${o.top}px;height:${o.h}px;width:${padR - 10}px"><i style="background:${o.d.color}"></i><span>${o.d.name}</span><b>${cash(o.d.amount)}</b></a>`)}`;
    // large text has no room beside the threads, so where the money came from is said above them
    node.innerHTML = large ? html`<div class="flow-from">${sources.map(s => html`<p><b>${cash(s.amount)}</b> ${s.name}</p>`)}</div>` + `<div class="flow-in" style="height:${H}px">${drawing}</div>` : lots ? `<div class="flow-in" style="height:${H}px">${drawing}</div><div class="flow-cats" id="flow-cats"><div></div></div>` : drawing;
    node.style.height = large || lots ? '' : H + 'px';
    const cv = $('canvas', node), dpr = Math.min(3, Math.max(2, devicePixelRatio || 1)), g = cv.getContext('2d'); // never under two dots a point, or the threads run together
    cv.width = Math.round(width * dpr); cv.height = Math.round(H * dpr); cv.style.width = width + 'px'; cv.style.height = H + 'px';
    const paint = e => { // e: how long it has been flowing, in ms; without it, the picture at rest
      const moving = e != null, q = moving ? 1 - clamp(e / whole) : 0, turn = -8 * q * q, swell = 1 + (pour ? .9 : .5) * q * q, cs = Math.cos(turn) * swell, sn = Math.sin(turn) * swell;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, width, H); g.lineWidth = .9; g.lineJoin = 'round';
      const one = l => {
        const t = moving && pour ? clamp((e - l.late) / 1500) : 1; if (t <= 0) return;
        const head = (1 - (1 - t) ** 2.4) * STEPS, upto = Math.floor(head), Y = s => moving ? l.base[s] + l.sin[s] * cs + l.cos[s] * sn : l.y[s];
        g.globalAlpha = .82; g.strokeStyle = l.c; g.beginPath(); g.moveTo(x0, Y(0)); for (let s = 1; s <= upto; s++) g.lineTo(x0 + s / STEPS * W, Y(s));
        if (upto < STEPS) { const a = Y(upto), b = Y(upto + 1), r = head - upto; g.lineTo(x0 + head / STEPS * W, a + (b - a) * r); }
        g.stroke();
      };
      strands(g, lines, l => l.id, hot, one, width, H);
    };
    const pour = !!run?.pour, whole = pour ? 2700 : 1300, tags = [...node.querySelectorAll('.flow-dest')], ends = [...node.querySelectorAll('.flow-src')];
    const land = slots.map(o => 950 + Math.min(...lines.filter(l => l.id === o.d.id).map(l => l.late)));
    const show = e => { tags.forEach((a, i) => { const t = clamp((e - land[i]) / 420); a.style.opacity = t; a.firstElementChild.style.transform = `scaleY(${1 - (1 - t) ** 3})`; }); ends.forEach(a => { a.style.opacity = clamp(e / 350); }); };
    const rest = () => { if (run) run.over = true; node.classList.remove('drawing'); [...tags, ...ends, ...tags.map(a => a.firstElementChild)].forEach(a => { a.style.opacity = a.style.transform = ''; }); paint(); };
    if (run && !run.over && !calm()) {
      let was = 0; run.e ||= 0; if (pour) { node.classList.add('drawing'); show(run.e); } paint(run.e);
      const step = now => {
        if (!node.isConnected) return; const over = document.querySelector('dialog[open]'); if (node.getBoundingClientRect().bottom < 0) { was = 0; raf = requestAnimationFrame(step); return; } // scrolled past: it waits, so the scrolling gets the whole frame
        if (was && !(over && !over.contains(node))) run.e += Math.min(now - was, 50); was = now; // it waits while a pop-up covers it, and a page left in the background picks up where it was
        if (run.e >= whole) return rest(); if (pour) show(run.e); paint(run.e); raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    } else rest();
    const set = id => { if (hot === id) return; hot = id; node.classList.toggle('hot', !!id); node.querySelectorAll('.flow-dest').forEach(a => a.classList.toggle('on', a.dataset.id === id)); if (!run || run.over || calm()) paint(); onHover?.(id); };
    const near = e => { const s = Math.round(clamp((e.offsetX - x0) / W) * STEPS); if (e.offsetX < x0 - 4) return null; let best = null, d = 7; for (const l of lines) { const q = Math.abs(l.y[s] - e.offsetY); if (q < d) { d = q; best = l; } } return best; };
    if (lots) {
      const box = $('.flow-cats', node), pick = (id, still) => {
        const x = D.find(o => o.id === id), had = box.offsetHeight; shown = x ? id : ''; set(x ? id : null); box.inert = !x; box.classList.toggle('open', !!x); node.querySelectorAll('button.flow-dest').forEach(a => a.setAttribute('aria-expanded', a.dataset.id === shown));
        if (x) box.firstElementChild.innerHTML = html`<ul>${x.items.map(d => html`<li><a href="${d.href}"><span>${d.name}</span><b>${cash(d.amount)}</b>${icon('next')}</a></li>`)}</ul>`;
        if (!x || still) return;
        // the page moves along with the list, to where its end will be
        const full = box.firstElementChild.scrollHeight, nav = $('#nav')?.getBoundingClientRect(), end = nav && nav.top > innerHeight / 2 ? nav.top : innerHeight, by = box.getBoundingClientRect().top + full + 14 - end; if (by > 0) scrollBy({ top: by, behavior: calm() ? 'auto' : 'smooth' });
        if (had > 4 && full !== had && !calm()) box.animate([{ height: had + 'px', overflow: 'hidden' }, { height: full + 'px', overflow: 'hidden' }], { duration: 280, easing: 'cubic-bezier(.22,1,.36,1)' });
      };
      node.querySelectorAll('button.flow-dest').forEach(a => { a.onclick = () => pick(shown === a.dataset.id ? '' : a.dataset.id); });
      cv.onclick = e => { const l = near(e), only = l && D.find(o => o.id === l.id).items; if (only && !only[1]) location.hash = only[0].href; else pick(l && l.id !== shown ? l.id : ''); }; pick(shown, true); return;
    }
    cv.onpointermove = e => { if (e.pointerType !== 'mouse') return; const l = near(e); cv.style.cursor = l ? 'pointer' : ''; set(l ? l.id : null); };
    cv.onpointerleave = () => set(null); cv.onclick = e => { const l = near(e); if (l) location.hash = l.href; };
    node.querySelectorAll('.flow-dest').forEach(a => { const on = () => set(a.dataset.id), off = () => set(null); a.onpointerenter = e => { if (e.pointerType === 'mouse') on(); }; a.onfocus = () => { if (a.matches(':focus-visible')) on(); }; a.onpointerleave = a.onblur = off; });
  };
  live(node, draw);
  /* the groups' column is as wide as its words, so it is measured again once the real letters are in */
  document.fonts?.addEventListener('loadingdone', function again() { if (!node.isConnected) return document.fonts.removeEventListener('loadingdone', again); if (node.classList.contains('lots')) draw(Math.round(node.clientWidth)); });
  /* from the beginning once more: used when the introduction closes. It starts a moment late, so the pop-up is out of the way */
  node.replay = () => { if (!run || calm()) return; Object.assign(run, { pour: true, e: -240, over: false }); draw(Math.round(node.clientWidth)); };
}

/* ---------- line chart: crosshair, arrow keys, optional headline pins ---------- */
/* another range of the same chart: the line that is there bends into the new one, instead of going blank and being drawn again.
   What each chart shows is kept as heights at 100 steps across, so a second tap carries on from the shape on screen */
const shapes = new Map(), AT = 100;
export const unshape = () => shapes.clear(); // a new page: nothing on it was there before
const sampled = pts => { if (pts.length < 2 || pts.some(p => p[1] == null)) return null; let i = 0; const a = pts[0][0], b = pts[pts.length - 1][0]; return Array.from({ length: AT }, (_, k) => { const x = a + (b - a) * k / (AT - 1); while (i < pts.length - 2 && pts[i + 1][0] < x) i++; const [p, q] = [pts[i], pts[i + 1]]; return p[1] + (q[1] - p[1]) * (q[0] - p[0] ? Math.min(1, (x - p[0]) / (q[0] - p[0])) : 0); }); };
export function bend(svg) {
  const s = shapes.get(svg.parentNode?.id); if (s?.svg === svg && s.going) return true; if (!s?.from || s.svg !== svg || s.from.length !== s.to.length || s.from.some(v => !v) || s.to.some(v => !v)) return false;
  const lines = [...svg.querySelectorAll('.ln,.lnd')], fills = [...svg.querySelectorAll('.ar')], ring = svg.querySelector(':scope>.ring'), ends = [...lines, ...fills].map(p => p.getAttribute('d')), cy = ring?.getAttribute('cy'), t0 = performance.now(), { x0, x1, base } = s;
  const d = ys => 'M' + ys.map((y, k) => (x0 + (x1 - x0) * k / (AT - 1)).toFixed(1) + ' ' + y.toFixed(1)).join('L'), from = s.from;
  svg.querySelectorAll('text').forEach(e => e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 })); svg.querySelectorAll('.pin,.ref').forEach(e => e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: 200, fill: 'backwards' }));
  const step = now => {
    if (!svg.isConnected || s.svg !== svg) return; const t = Math.min(1, Math.max(0, (now - t0) / 320)), e = 1 - (1 - t) ** 4; s.live = s.to.map((l, i) => l.map((y, k) => from[i][k] + (y - from[i][k]) * e));
    if (t === 1) { s.live = null; [...lines, ...fills].forEach((p, i) => p.setAttribute('d', ends[i])); ring?.setAttribute('cy', cy); return; }
    lines.forEach((p, i) => s.live[i] && p.setAttribute('d', d(s.live[i]))); fills.forEach((p, i) => p.setAttribute('d', d(s.live[i]) + `L${x1} ${base}L${x0} ${base}Z`)); ring?.setAttribute('cy', s.live[0][AT - 1]); requestAnimationFrame(step);
  };
  s.going = true; step(t0); return true; // asked twice for one tap: the second would take the half-way line for the final one
}
export function line(node, { series, height = 240, label, yFmt = axis, vFmt = cash, xFmt = x => date(x), tipX = x => date(x, 'mdy'), xTicks, zero, refs: marks_ = [], pins = [], band, floor }) {
  const xs = series[0]?.points.map(p => p[0]) || [];
  if (xs.length < 2) { node.innerHTML = '<p class="empty">Not enough history to draw yet.</p>'; return []; }
  /* a chart from zero makes room for its marks. Any other is scaled to its own line, and a mark is drawn only if it lands on that scale, so it never flattens the line; the ones left out are returned */
  const own = [...series.flatMap(s => s.points.map(p => p[1])), ...marks_.filter(r => r.keep).map(r => r.y)].filter(v => v != null), low = Math.min(...own), high = Math.max(...own), scale = niceTicks(low, high, height < 200 ? 3 : 4);
  const refs = zero ? marks_ : marks_.filter(r => r.y >= scale[0] && r.y <= scale[scale.length - 1]), off = marks_.filter(r => !refs.includes(r)).map(r => ({ ...r, way: r.y < low ? 'below' : 'above' }));
  live(node, width => {
    const all = [...series.flatMap(s => s.points.map(p => p[1])), ...refs.map(r => r.y), ...(band ? [...band.lo, ...band.hi] : [])].filter(v => v != null);
    let lo = Math.min(...all), hi = Math.max(...all); if (zero) lo = Math.min(0, lo); if (floor != null) lo = Math.max(floor, lo);
    const ticks = niceTicks(lo, hi, height < 200 ? 3 : 4); lo = ticks[0]; hi = ticks[ticks.length - 1];
    const z = chartText(), says = labelled(ticks, yFmt), m = { t: pins.length ? 26 * z : 12, r: 14, b: 6 + 20 * z, l: 12 + Math.max(...says.map(s => s.length)) * 7.6 * z }, W = width - m.l - m.r, h = height - m.t - m.b;
    const xa = xs[0], xb = xs[xs.length - 1], X = x => m.l + (x - xa) / (xb - xa) * W, Y = y => m.t + (1 - (y - lo) / (hi - lo || 1)) * h;
    node.replaceChildren(); node.classList.add('chart');
    const svg = el('svg', { width, height, viewBox: `0 0 ${width} ${height}`, role: 'img', tabindex: 0, 'aria-label': `${label}. ${series.map(s => { const v = s.points.map(p => p[1]).filter(x => x != null); return v.length ? `${s.name}: ${vFmt(v[0])} at the start, ${vFmt(v[v.length - 1])} at the end, lowest ${vFmt(Math.min(...v))}, highest ${vFmt(Math.max(...v))}` : ''; }).filter(Boolean).join('. ')}. Arrow keys read each point.` }, node);
    ticks.forEach((t, i) => { el('line', { x1: m.l, x2: width - m.r, y1: Y(t), y2: Y(t), class: 'grid' }, svg); el('text', { x: m.l - 8, y: Y(t) + 4 * z, 'text-anchor': 'end' }, svg).textContent = says[i]; });
    const n = xTicks ? 0 : Math.max(2, Math.min(6, Math.floor(W / (105 * z)))), marks = xTicks || [...new Set(Array.from({ length: Math.min(n, xs.length) }, (_, i) => xs[Math.round(i * (xs.length - 1) / (Math.min(n, xs.length) - 1))]))];
    marks.forEach((x, i) => { el('text', { x: X(x), y: height - 6, 'text-anchor': i === 0 ? 'start' : i === marks.length - 1 ? 'end' : 'middle' }, svg).textContent = xFmt(x); });
    const path = pts => 'M' + pts.filter(p => p[1] != null).map(p => X(p[0]).toFixed(1) + ' ' + Y(Math.min(hi, p[1])).toFixed(1)).join('L');
    if (band) el('path', { d: path(xs.map((x, i) => [x, band.hi[i]])) + 'L' + path(xs.map((x, i) => [x, band.lo[i]]).reverse()).slice(1) + 'Z', fill: band.color, opacity: .12 }, svg);
    const own_ = refs.length ? series.flatMap(s => s.points.filter(p => p[1] != null).map(p => [X(p[0]), Y(p[1])])) : [];
    refs.forEach(r => { el('line', { x1: m.l, x2: width - m.r, y1: Y(r.y), y2: Y(r.y), class: 'ref' }, svg); // its words go above it, or below when a line runs through that spot
      const far = m.l + 6 + r.label.length * 7 * z, hits = (a, b) => own_.filter(([x, y]) => x < far && y > a && y < b).length, up = Y(r.y) - 7, under = Y(r.y) + 9 + 6 * z;
      el('text', { x: m.l + 6, y: hits(up - 11 * z, up + 3) > hits(under - 11 * z, under + 3) && under < height - m.b ? under : up, class: 'reftext' }, svg).textContent = r.label; });
    series.forEach(s => { if (s.area && lo === 0 || s.fill) el('path', { d: path(s.points) + `L${X(xb)} ${Y(lo)}L${X(xa)} ${Y(lo)}Z`, fill: s.color, opacity: .1, class: 'ar' }, svg); });
    series.forEach(s => el('path', { d: path(s.points), fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', class: s.dash ? 'lnd' : 'ln', ...(s.dash ? { 'stroke-dasharray': '2 5' } : {}) }, svg));
    if (node.id) { const old = shapes.get(node.id), flat = l => l && l.map(y => Y(Math.min(hi, y))); shapes.set(node.id, { svg, from: old && old.width === width && old.height === height ? old.live || old.to : null, to: series.map(s => flat(sampled(s.points))), x0: m.l, x1: width - m.r, base: Y(lo), width, height }); if (old?.live) queueMicrotask(() => bend(svg)); } // new prices came while it was still bending: it carries on
    const last = series[0].points[xs.length - 1]; el('circle', { cx: X(last[0]), cy: Y(last[1]), r: 4.5, fill: series[0].color, class: 'ring' }, svg);
    const cross = el('g', { class: 'cross', visibility: 'hidden' }, svg), v = el('line', { y1: m.t, y2: m.t + h }, cross), dots = series.map(s => el('circle', { r: 4.5, fill: s.color, class: 'ring' }, cross));
    const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; node.append(tip);
    const nearest = x => { let a = 0, b = xs.length - 1; while (b - a > 1) { const c = (a + b) >> 1; xs[c] < x ? a = c : b = c; } return x - xs[a] < xs[b] - x ? a : b; };
    // pins: stories sit on the line at the day they were published
    const byX = new Map(); let lastPin = -1;
    [...pins].sort((a, b) => b.x - a.x).forEach(p => { if (p.x < xa - 864e5) return; let i = nearest(p.x); if (lastPin >= 0 && X(xs[lastPin]) - X(xs[i]) < 22 * z) i = lastPin; lastPin = i; if (!byX.has(i)) byX.set(i, []); byX.get(i).push(p); });
    byX.forEach((list, i) => { const g = el('g', { class: 'pin' }, svg), y = Y(series[0].points[i][1]); el('line', { x1: X(xs[i]), x2: X(xs[i]), y1: m.t - 10 * z, y2: y - 5 }, g); el('circle', { cx: X(xs[i]), cy: m.t - 13 * z, r: list.length > 1 ? 9 * z : 5 }, g); if (list.length > 1) el('text', { x: X(xs[i]), y: m.t - 9 * z, 'text-anchor': 'middle' }, g).textContent = list.length; });
    let at = -1;
    const show = i => {
      at = i; const x = X(xs[i]); cross.setAttribute('visibility', 'visible'); v.setAttribute('x1', x); v.setAttribute('x2', x);
      tip.replaceChildren(); const head = document.createElement('span'); head.className = 'tip-x'; head.textContent = tipX(xs[i]); tip.append(head);
      series.forEach((s, k) => { const y = s.points[i]?.[1]; dots[k].setAttribute('visibility', y == null ? 'hidden' : 'inherit'); if (y == null) return; dots[k].setAttribute('cx', x); dots[k].setAttribute('cy', Y(Math.min(hi, y))); const r = document.createElement('div'), key = document.createElement('i'), b = document.createElement('b'), nm = document.createElement('span'); key.style.background = s.color; b.textContent = vFmt(y); nm.textContent = s.name; r.append(key, b, nm); tip.append(r); });
      (byX.get(i) || []).slice(0, 3).forEach(p => { const q = document.createElement('p'); q.textContent = p.title; tip.append(q); });
      tip.hidden = false; const w = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(width - w, touch ? x - w / 2 : x + (x > width / 2 ? -w - 12 : 12))) + 'px'; tip.style.top = (touch ? Math.min(m.t, m.t - tip.offsetHeight + 4) : m.t) + 'px';
    };
    let touch = false, down = null;
    const hide = () => { cross.setAttribute('visibility', 'hidden'); tip.hidden = true; at = -1; };
    // a finger may only be passing on its way down the page: it reads the chart once it taps, or moves sideways
    svg.onpointerdown = svg.onpointermove = svg.onpointerup = e => {
      touch = e.pointerType === 'touch'; if (e.type === 'pointerdown') down = [e.clientX, false]; if (e.type === 'pointerup' && !touch) return;
      if (touch && e.type !== 'pointerup' && !(down && (down[1] ||= Math.abs(e.clientX - down[0]) > 6))) return;
      const r = svg.getBoundingClientRect(); show(nearest(xa + (e.clientX - r.left - m.l) / W * (xb - xa)));
    };
    svg.onpointercancel = hide;
    // a finger lifting is not a mouse leaving: what was tapped stays until the next tap somewhere else
    svg.onpointerleave = e => { if (e.pointerType !== 'touch') hide(); }; svg.onblur = hide; const elsewhere = e => { if (!svg.isConnected) document.removeEventListener('pointerdown', elsewhere); else if (!svg.contains(e.target)) hide(); }; document.addEventListener('pointerdown', elsewhere, { passive: true });
    svg.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(Math.max(0, Math.min(xs.length - 1, (at < 0 ? xs.length - 1 : at) + d))); tell([tipX(xs[at]), ...series.filter(s => s.points[at]?.[1] != null).map(s => `${s.name} ${vFmt(s.points[at][1])}`), ...(byX.get(at) || []).slice(0, 3).map(p => p.title)].join(', ')); } if (e.key === 'Escape') hide(); };
  });
  return off;
}

/* ---------- paired columns: money in and out by month ---------- */
export function columns(node, { rows, names, colors, height = 230, label }) {
  live(node, width => {
    const ticks = niceTicks(0, Math.max(1, ...rows.flatMap(r => r.v)), 3), hi = ticks[ticks.length - 1], z = chartText(), says = labelled(ticks, axis), m = { t: 10, r: 4, b: 4 + 20 * z, l: 12 + Math.max(...says.map(s => s.length)) * 7.6 * z };
    const W = width - m.l - m.r, h = height - m.t - m.b, slot = W / rows.length, bw = Math.min(20, Math.max(3, slot * .32)), Y = v => m.t + (1 - v / hi) * h;
    node.replaceChildren(); node.classList.add('chart');
    const svg = el('svg', { width, height, viewBox: `0 0 ${width} ${height}`, role: 'group', 'aria-label': label }, node), tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true;
    ticks.forEach((t, i) => { el('line', { x1: m.l, x2: width - m.r, y1: Y(t), y2: Y(t), class: 'grid' }, svg); el('text', { x: m.l - 8, y: Y(t) + 4 * z, 'text-anchor': 'end' }, svg).textContent = says[i]; });
    rows.forEach((r, i) => {
      const cx = m.l + slot * (i + .5), g = el('g', { class: 'col', tabindex: 0, role: 'img', 'aria-label': `${r.full}: ${r.v.map((v, k) => names[k] + ' ' + cash(v)).join(', ')}` }, svg);
      el('rect', { x: cx - slot / 2, y: m.t, width: slot, height: h, class: 'hit' }, g);
      r.v.forEach((v, k) => { const x = cx + (k ? 1 : -bw - 1), y = Y(v), bh = m.t + h - y, q = Math.min(4, bw / 2, bh); if (bh > .5) el('path', { d: `M${x} ${m.t + h}V${y + q}Q${x} ${y} ${x + q} ${y}H${x + bw - q}Q${x + bw} ${y} ${x + bw} ${y + q}V${m.t + h}Z`, fill: colors[k] }, g); });
      if (slot > 30 * z || i % 2 === rows.length % 2 - 1 || (slot <= 30 * z && i % 2)) el('text', { x: cx, y: height - 6, 'text-anchor': 'middle' }, svg).textContent = r.name;
      const show = () => { tip.replaceChildren(); const s = document.createElement('span'); s.className = 'tip-x'; s.textContent = r.full; tip.append(s); r.v.forEach((v, k) => { const d = document.createElement('div'), key = document.createElement('i'), b = document.createElement('b'), nm = document.createElement('span'); key.style.background = colors[k]; b.textContent = cash(v); nm.textContent = names[k]; d.append(key, b, nm); tip.append(d); }); tip.hidden = false; const w = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(width - w, cx - w / 2)) + 'px'; tip.style.top = '0px'; };
      g.onpointerenter = g.onfocus = show; g.onpointerleave = g.onblur = () => { tip.hidden = true; };
    });
    node.append(tip);
  });
}
export function spark(values) {
  if (values.length < 2) return '';
  const lo = Math.min(...values), hi = Math.max(...values), pts = values.map((v, i) => `${(i / (values.length - 1) * 76 + 2).toFixed(1)} ${(22 - (v - lo) / (hi - lo || 1) * 20).toFixed(1)}`).join('L');
  return `<svg class="spark" viewBox="0 0 80 24" aria-hidden="true"><path class="ln" d="M${pts}"/></svg>`;
}
export { css, niceTicks, el as chartEl };
/* a chart that is drawn again whenever its width changes */
export const stage = (node, draw) => live(node, width => { node.replaceChildren(); node.classList.add('chart'); draw(width, chartText()); });
/* a chart fills in from left to right: the line draws itself, the colour under it rises, candles open one after another, and what is written on top comes last */
export function drawIn(svg, quick = false, delay = 0) {
  const OUT = 'cubic-bezier(.22,.8,.24,1)', all = quick ? 620 : 950, go = (e, from, to, o) => e.animate([from, to], { easing: OUT, fill: 'backwards', ...o });
  svg.querySelectorAll('.ln').forEach((p, i) => { const n = p.getTotalLength(); if (n) go(p, { strokeDasharray: `${n} ${n}`, strokeDashoffset: n }, { strokeDasharray: `${n} ${n}`, strokeDashoffset: 0 }, { duration: all, delay: delay + i * 90, easing: 'cubic-bezier(.45,.05,.25,1)' }); });
  svg.querySelectorAll('.ar').forEach(p => { p.style.transformBox = 'fill-box'; p.style.transformOrigin = 'bottom'; go(p, { transform: 'scaleY(0)', opacity: 0 }, { transform: 'none', opacity: getComputedStyle(p).opacity }, { duration: all, delay: delay + all * .3 }); });
  const ks = svg.querySelectorAll('.k,.vb'), half = Math.max(1, svg.querySelectorAll('.k').length); let k = 0, v = 0;
  ks.forEach(e => { const vol = e.classList.contains('vb'), i = vol ? v++ : k++; e.style.transformBox = 'fill-box'; e.style.transformOrigin = vol ? 'bottom' : 'center'; go(e, { transform: 'scaleY(0)', opacity: 0 }, { transform: 'none', opacity: vol ? .34 : 1 }, { duration: 340, delay: delay + i / half * all * .75 }); });
  svg.querySelectorAll('.lnd,.lv,.nowtag,.pin,.reftext,.ref,:scope>.ring').forEach(e => go(e, { opacity: 0 }, { opacity: 1 }, { duration: 320, delay: delay + all * .8 }));
}
