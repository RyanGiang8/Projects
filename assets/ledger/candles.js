/* My Budget: the advanced price chart. Candles, volume, moving averages, and the levels and slopes where the price has turned around. */
import { css, stage, chartEl as el, niceTicks } from './charts.js';
import { cash } from './ui.js';

export const AVERAGES = [[20, '--g-living'], [50, '--g-invested'], [200, '--g-fun']];
const mean = (bars, n) => { let sum = 0; return bars.map((b, i) => { sum += b[4]; if (i >= n) sum -= bars[i - n][4]; return i >= n - 1 ? sum / n : null; }); };

/* turning points: a high above, or a low below, everything near it on both sides */
function turns(bars, k) {
  const hi = [], lo = [];
  for (let i = k; i < bars.length - k; i++) {
    const near = bars.slice(i - k, i + k + 1);
    if (bars[i][2] >= Math.max(...near.map(b => b[2])) && hi[hi.length - 1]?.[0] !== i - 1) hi.push([i, bars[i][2]]);
    if (bars[i][3] <= Math.min(...near.map(b => b[3])) && lo[lo.length - 1]?.[0] !== i - 1) lo.push([i, bars[i][3]]);
  }
  return { hi, lo };
}
/* levels: prices where it turned at least twice, the nearest strong ones either side of the last price.
   slopes: a line through turning points that the price has not closed beyond since */
export function levels(bars) {
  const n = bars.length; if (n < 24) return { flat: [], slopes: [] };
  const span = bars.reduce((s, b) => s + b[2] - b[3], 0) / n, last = bars[n - 1][4], tol = Math.max(span * .7, last * .003), { hi, lo } = turns(bars, Math.max(2, Math.round(n / 36)));
  const groups = []; [...hi, ...lo].sort((a, b) => a[1] - b[1]).forEach(p => { const g = groups[groups.length - 1]; if (g && p[1] - g.y <= tol) { g.pts.push(p); g.y = g.pts.reduce((s, x) => s + x[1], 0) / g.pts.length; } else groups.push({ y: p[1], pts: [p] }); });
  const strong = groups.filter(g => g.pts.length > 1).map(g => ({ y: g.y, touches: g.pts.length, from: Math.min(...g.pts.map(p => p[0])), score: g.pts.length + Math.max(...g.pts.map(p => p[0])) / n - Math.abs(g.y / last - 1) * 6 }));
  const pick = l => l.sort((a, b) => b.score - a.score).reduce((o, g) => o.length < 2 && o.every(x => Math.abs(x.y - g.y) > tol * 2.5) ? [...o, g] : o, []);
  const flat = [...pick(strong.filter(g => g.y > last + tol * .3)).map(g => ({ ...g, kind: 'Resistance' })), ...pick(strong.filter(g => g.y < last - tol * .3)).map(g => ({ ...g, kind: 'Support' }))];
  const slope = (pts, side) => { let best = null;
    for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) {
      const [i, y] = pts[a], [j, w] = pts[b]; if (j - i < n / 4) continue; const m = (w - y) / (j - i), at = x => y + m * (x - i);
      let whole = true; for (let x = i; x < n && whole; x++) if ((bars[x][4] - at(x)) * side > tol * .5) whole = false; if (!whole) continue;
      const touches = pts.filter(p => p[0] >= i && Math.abs(p[1] - at(p[0])) < tol * .6).length, score = touches * 2 + (j - i) / n + j / n; if (touches > 2 && Math.abs(at(n - 1) / last - 1) < .1 && (!best || score > best.score)) best = { i, y, to: n - 1, end: at(n - 1), touches, score };
    } return best; };
  return { flat, slopes: [slope(hi, 1), slope(lo, -1)].filter(Boolean) };
}

export function candles(node, { bars, from, height, xFmt, tipX, label, legend, unit, cost, fmt = cash }) {
  const shown = bars.slice(from), n = shown.length, ma = AVERAGES.map(([k, c]) => ({ k, color: css(c), v: mean(bars, k).slice(from) })).filter(a => a.v.filter(v => v != null).length > 1), { flat, slopes } = levels(shown);
  const money = fmt, upC = css('--up'), downC = css('--down');
  const say = i => { legend.innerHTML = ma.map(a => a.v[i] == null ? '' : `<span><i style="background:${a.color}"></i>${a.k} ${unit} <b>${money(a.v[i])}</b></span>`).join(''); };
  stage(node, (width, z) => {
    const volH = Math.round(height * .17), foot = 20 * z + 6, near = v => v != null && v > lowest - reach && v < highest + reach;
    const lowest = Math.min(...shown.map(b => b[3])), highest = Math.max(...shown.map(b => b[2])), reach = (highest - lowest) * .12 || 1;
    const all = [lowest, highest, ...ma.flatMap(a => a.v.filter(near))], lo = Math.min(...all) - reach * .2, hi = Math.max(...all) + reach * .2, inside = k => niceTicks(lo, hi, k).filter(t => t >= lo && t <= hi), ticks = [5, 7, 9, 12].map(inside).find(t => t.length > 3) || inside(5), dec = ticks[1] - ticks[0] < 1 ? 2 : 0;
    const says = ticks.map(t => { const f = fmt(t); return dec || /\.\d{3,}/.test(f) ? f : f.replace(/\.00(?=p?$)/, ''); }), right = 17 + Math.max(...says.map(s => s.length), fmt(shown[n - 1][4]).length) * 7 * z, W = width - right, h = height - foot - volH - 10, slot = W / n, bw = Math.max(1, Math.min(13, slot * .66));
    const X = i => slot * (i + .5), Y = v => 6 + (1 - (v - lo) / (hi - lo)) * (h - 6), most = Math.max(1, ...shown.map(b => b[5])), base = height - foot;
    const svg = el('svg', { width, height, viewBox: `0 0 ${width} ${height}`, role: 'img', tabindex: 0, 'aria-label': `${label}. ${flat.map(l => `${l.kind} near ${money(l.y)}`).join(', ')}` }, node);
    ticks.forEach((t, i) => { el('line', { x1: 0, x2: W, y1: Y(t), y2: Y(t), class: 'grid' }, svg); if (Math.abs(Y(t) - Y(shown[n - 1][4])) > 21 * z) el('text', { x: W + 9, y: Y(t) + 4 * z }, svg).textContent = says[i]; });
    const marks = Math.max(2, Math.min(6, Math.floor(W / (92 * z)))); for (let k = 0; k < marks; k++) { const i = Math.round(k * (n - 1) / (marks - 1)); el('text', { x: k === 0 ? 0 : k === marks - 1 ? W : X(i), y: height - 5, 'text-anchor': k === 0 ? 'start' : k === marks - 1 ? 'end' : 'middle' }, svg).textContent = xFmt(shown[i][0]); }
    shown.forEach((b, i) => { const c = b[4] >= b[1] ? upC : downC, x = X(i), vh = b[5] / most * volH, top = Y(Math.max(b[1], b[4])), body = Math.max(1, Math.abs(Y(b[1]) - Y(b[4])));
      if (vh > .3) el('rect', { x: x - bw / 2, y: base - vh, width: bw, height: vh, fill: c, class: 'vb' }, svg);
      const g = el('g', { class: 'k' }, svg); if (slot > 2.2) el('line', { x1: x, x2: x, y1: Y(b[2]), y2: Y(b[3]), stroke: c, 'stroke-width': 1 }, g); el('rect', { x: x - bw / 2, y: top, width: bw, height: body, fill: c, rx: bw > 6 ? 1.5 : 0 }, g); });
    ma.forEach(a => { let d = '', pen = 'M'; a.v.forEach((v, i) => { if (!near(v)) { pen = 'M'; return; } d += pen + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); pen = 'L'; }); if (d) el('path', { d, fill: 'none', stroke: a.color, 'stroke-width': 1.6, 'stroke-linejoin': 'round', class: 'ln' }, svg); });
    slopes.forEach(s => { const m = (s.end - s.y) / (s.to - s.i || 1), stop = m > 0 ? (hi - s.y) / m : m < 0 ? (lo - s.y) / m : Infinity, to = Math.min(s.to, s.i + Math.max(0, stop)); el('line', { x1: X(s.i), y1: Y(s.y), x2: X(to), y2: Y(s.y + m * (to - s.i)), class: 'lv sl' }, svg); }); // it ends where the chart does
    /* a line's name goes where nothing is drawn behind it: along the line, above or below, the first clear stretch. With none, the line stands alone */
    const taken = [], name = (g, words, y, x0) => {
      const t = el('text', { x: 0, y: 0 }, g); t.textContent = words; const w = (t.getComputedTextLength?.() || words.length * 6.4 * z) + 8, tall = 14 * z;
      for (const top of [y - tall - 3, y + 3]) for (let x = Math.max(2, 0); x + w < W; x += Math.max(6, slot)) {
        if (top < 0 || top + tall > h + 8) break; const a = Math.max(0, Math.floor(x / slot) - 1), b = Math.min(n - 1, Math.ceil((x + w) / slot) + 1); let free = !taken.some(q => x < q.x + q.w && q.x < x + w && top < q.top + tall && q.top < top + tall);
        for (let i = a; i <= b && free; i++) if (Y(shown[i][2]) < top + tall + 2 && Y(shown[i][3]) > top - 2 || ma.some(m => near(m.v[i]) && Y(m.v[i]) > top - 2 && Y(m.v[i]) < top + tall + 2)) free = false;
        if (free && x + w >= x0) { taken.push({ x, w, top }); t.setAttribute('x', x + 4); t.setAttribute('y', top + tall - 3 * z); return; }
      }
      t.remove();
    };
    flat.forEach(l => { const y = Y(l.y); if (y < 4 || y > h + 4) return; const g = el('g', { class: 'lv' }, svg); el('line', { x1: X(l.from), x2: W, y1: y, y2: y }, g);
      name(g, `${l.kind} ${money(l.y)}`, y, X(l.from)); });
    if (cost && cost > lo && cost < hi) { const g = el('g', { class: 'lv ct' }, svg); el('line', { x1: 0, x2: W, y1: Y(cost), y2: Y(cost) }, g); name(g, 'Your average cost', Y(cost), 0); }
    const now = shown[n - 1], ny = Y(now[4]), tag = el('g', { class: 'nowtag' }, svg); el('rect', { x: W + 3, y: ny - 11 * z, width: right - 3, height: 22 * z, rx: 6, fill: css('--ink') }, tag); el('text', { x: W + 9, y: ny + 4.5 * z }, tag).textContent = fmt(now[4]);
    const cross = el('g', { class: 'cross', visibility: 'hidden' }, svg), v = el('line', { y1: 0, y2: base }, cross), tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; node.append(tip); let at = -1; say(n - 1);
    const show = i => { at = i; const b = shown[i], x = X(i), ch = i || from ? (b[4] / bars[from + i - 1][4] - 1) * 100 : null; cross.setAttribute('visibility', 'visible'); v.setAttribute('x1', x); v.setAttribute('x2', x); say(i);
      const row = (k, val) => `<div><b>${val}</b><span>${k}</span></div>`; tip.innerHTML = `<span class="tip-x">${tipX(b[0])}</span>` + row('open', fmt(b[1])) + row('high', fmt(b[2])) + row('low', fmt(b[3])) + row(`close${ch == null ? '' : `, ${ch > 0 ? 'up' : 'down'} ${Math.abs(ch).toFixed(2)}%`}`, fmt(b[4])) + (b[5] ? row('shares traded', Intl.NumberFormat('en-CA', { notation: 'compact', maximumFractionDigits: 1 }).format(b[5])) : '');
      tip.hidden = false; const w = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(width - w, x + (x > W / 2 ? -w - 14 : 14))) + 'px'; tip.style.top = '6px'; };
    const hide = () => { cross.setAttribute('visibility', 'hidden'); tip.hidden = true; at = -1; say(n - 1); };
    svg.onpointermove = svg.onpointerdown = e => show(Math.max(0, Math.min(n - 1, Math.floor((e.clientX - svg.getBoundingClientRect().left) / slot)))); svg.onpointerleave = svg.onblur = hide;
    svg.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(Math.max(0, Math.min(n - 1, (at < 0 ? n - 1 : at) + d))); } if (e.key === 'Escape') hide(); };
  });
  return { flat, slopes, ma };
}
