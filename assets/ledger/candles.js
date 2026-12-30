/* My Budget: the advanced price chart. Candles, volume, moving averages, and the levels and slopes where the price has turned around. */
import { css, stage, chartEl as el, niceTicks } from './charts.js';
import { cash, pct, tell } from './ui.js';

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

/* when a candle would be thinner than a hair, days are gathered into weeks and weeks into months, so each one can be read */
const GATHER = { week: t => Math.floor((Math.floor(t / 864e5) + 3) / 7), month: t => new Date(t).toISOString().slice(0, 7) };
function gather(bars, by) {
  const out = []; let last; bars.forEach((b, i) => { const k = by ? GATHER[by](b[0]) : i, g = out[out.length - 1]; if (g && k === last) { g.b = [g.b[0], g.b[1], Math.max(g.b[2], b[2]), Math.min(g.b[3], b[3]), b[4], g.b[5] + b[5]]; g.z = i; } else out.push({ b: [...b], a: i, z: i }); last = k; }); return out;
}
const few = Intl.NumberFormat('en-CA', { notation: 'compact', maximumFractionDigits: 1 });

/* off: what the reader has switched off. wider: what to gather into when there is no room. step: told how much time one candle covers */
export function candles(node, { bars, from, height, xFmt, tipX, label, read, keys, unit, cost, fmt = cash, off = [], wider, step }) {
  const shown = bars.slice(from), n = shown.length, all_ = AVERAGES.map(([k, c]) => ({ k, color: css(c), v: mean(bars, k).slice(from) })).filter(a => a.v.filter(v => v != null).length > 1), ma = all_.filter(a => !off.includes(String(a.k))), found = levels(shown), flat = off.includes('levels') ? [] : found.flat, slopes = off.includes('slopes') ? [] : found.slopes;
  const money = fmt, upC = css('--up'), downC = css('--down'), key = (v, inner) => `<button type="button" data-act="layer" data-v="${v}" aria-pressed="${!off.includes(String(v))}">${inner}</button>`;
  keys.innerHTML = all_.map(a => key(a.k, `<i style="background:${a.color}"></i><span>${a.k} ${unit}</span> <b data-ma="${a.k}"></b>`)).join('') + (found.flat.length ? key('levels', '<i class="d r"></i><i class="d s"></i><span>Resistance, support</span>') : '') + (found.slopes.length ? key('slopes', '<i class="sl"></i><span>Trend lines</span>') : '') + (cost ? key('cost', `<i class="ct"></i><span>Your average cost</span> <b>${fmt(cost)}</b>`) : '');
  stage(node, (width, z) => {
    const volH = Math.round(height * .15), foot = 20 * z + 6, near = v => v != null && v > lowest - reach && v < highest + reach;
    const lowest = Math.min(...shown.map(b => b[3])), highest = Math.max(...shown.map(b => b[2])), reach = (highest - lowest) * .12 || 1;
    const all = [lowest, highest, ...ma.flatMap(a => a.v.filter(near))], lo = Math.min(...all) - reach * .2, hi = Math.max(...all) + reach * .2, inside = k => niceTicks(lo, hi, k).filter(t => t >= lo && t <= hi), ticks = [5, 7, 9, 12].map(inside).find(t => t.length > 3) || inside(5), dec = ticks[1] - ticks[0] < 1 ? 2 : 0;
    const says = ticks.map(t => { const f = fmt(t); return dec || /\.\d{3,}/.test(f) ? f : f.replace(/\.00(?=p?$)/, ''); }), right = 17 + Math.max(...says.map(s => s.length), fmt(shown[n - 1][4]).length, ...flat.map(l => money(l.y).length)) * 7 * z, W = width - right, h = height - foot - volH - 14, slot = W / n, by = wider && slot < 3.1 ? wider : '', G = gather(shown, by), wide = slot * n / G.length, bw = Math.max(1, Math.min(13, wide * .68));
    const X = i => slot * (i + .5), top_ = 12 * z, Y = v => top_ + (1 - (v - lo) / (hi - lo)) * (h - top_), at = g => X((g.a + g.z) / 2), most = Math.max(1, ...G.map(g => g.b[5])), base = height - foot; step?.(by);
    const svg = el('svg', { width, height, viewBox: `0 0 ${width} ${height}`, role: 'img', tabindex: 0, 'aria-label': `${label(by)}. ${fmt(shown[0][1])} at the start, ${fmt(shown[n - 1][4])} at the end, lowest ${fmt(lowest)}, highest ${fmt(highest)}. Arrow keys read each candle. ${found.flat.map(l => `${l.kind} near ${money(l.y)}`).join(', ')}` }, node);
    /* prices on the right: today's first, then the levels, then the scale wherever there is room left */
    const ny = Y(shown[n - 1][4]), taken = [ny], clear = (y, gap = 20) => y > 10 * z && y < h + 6 && taken.every(t => Math.abs(t - y) >= gap * z);
    const tags = flat.map(l => ({ ...l, py: Y(l.y) })).filter(l => l.py > 4 && l.py < h + 4).sort((a, b) => Math.abs(a.py - ny) - Math.abs(b.py - ny)).map(l => { let y = l.py; if (Math.abs(y - ny) < 21 * z) y = l.kind === 'Resistance' ? ny - 21 * z : ny + 21 * z; if (!clear(y, 19)) return { ...l, tag: null }; taken.push(y); return { ...l, tag: y }; });
    ticks.forEach((t, i) => { el('line', { x1: 0, x2: W, y1: Y(t), y2: Y(t), class: 'grid' }, svg); if (clear(Y(t))) el('text', { x: W + 9, y: Y(t) + 4 * z }, svg).textContent = says[i]; });
    const marks = Math.max(2, Math.min(7, Math.floor(W / (92 * z)))); for (let k = 0; k < marks; k++) { const i = Math.round(k * (n - 1) / (marks - 1)); el('text', { x: k === 0 ? 0 : k === marks - 1 ? W : X(i), y: height - 5, 'text-anchor': k === 0 ? 'start' : k === marks - 1 ? 'end' : 'middle' }, svg).textContent = xFmt(shown[i][0]); }
    G.forEach(g => { const b = g.b, c = b[4] >= b[1] ? upC : downC, x = at(g), w = Math.max(1, Math.min(bw, (g.z - g.a + 1) * slot * .9)), vh = b[5] / most * volH, top = Y(Math.max(b[1], b[4])), body = Math.max(1.2, Math.abs(Y(b[1]) - Y(b[4])));
      if (vh > .3) el('rect', { x: x - w / 2, y: base - vh, width: w, height: vh, fill: c, class: 'vb' }, svg);
      const e = el('g', { class: 'k' }, svg); el('line', { x1: x, x2: x, y1: Y(b[2]), y2: Y(b[3]), stroke: c, 'stroke-width': w > 6 ? 1.3 : 1 }, e); el('rect', { x: x - w / 2, y: top, width: w, height: body, fill: c, rx: w > 6 ? 1.5 : 0 }, e); });
    slopes.forEach(s => { const m = (s.end - s.y) / (s.to - s.i || 1), stop = m > 0 ? (hi - s.y) / m : m < 0 ? (lo - s.y) / m : Infinity, to = Math.min(s.to, s.i + Math.max(0, stop)); el('line', { x1: X(s.i), y1: Y(s.y), x2: X(to), y2: Y(s.y + m * (to - s.i)), class: 'lv sl' }, svg); }); // it ends where the chart does
    ma.forEach(a => { let d = '', pen = 'M'; a.v.forEach((v, i) => { if (!near(v)) { pen = 'M'; return; } d += pen + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); pen = 'L'; }); if (d) el('path', { d, fill: 'none', stroke: a.color, 'stroke-width': 1.7, 'stroke-linejoin': 'round', class: 'ln' }, svg); });
    tags.forEach(l => { const g = el('g', { class: `lv ${l.kind === 'Resistance' ? 'rs' : 'sp'}` }, svg); el('line', { x1: X(l.from), x2: W, y1: l.py, y2: l.py }, g); if (l.tag != null) { el('rect', { x: W + 3.5, y: l.tag - 9.5 * z, width: right - 4, height: 19 * z, rx: 5 }, g); el('text', { x: W + 9, y: l.tag + 4 * z }, g).textContent = money(l.y); } });
    const paid = cost > lo && cost < hi, chip = keys.querySelector('[data-v=cost]'); if (chip) chip.hidden = !paid; if (paid && !off.includes('cost')) el('line', { x1: 0, x2: W, y1: Y(cost), y2: Y(cost) }, el('g', { class: 'lv ct' }, svg));
    const now = shown[n - 1], tag = el('g', { class: 'nowtag' }, svg); el('rect', { x: W + 3, y: ny - 11 * z, width: right - 3, height: 22 * z, rx: 6, fill: css('--ink') }, tag); el('text', { x: W + 9, y: ny + 4.5 * z }, tag).textContent = fmt(now[4]);
    /* pointing at a candle: its numbers are read out above the chart, so nothing covers it */
    const cross = el('g', { class: 'cross', visibility: 'hidden' }, svg), v = el('line', { y1: 0, y2: base }, cross), u = el('line', { x1: 0, x2: W }, cross), box = el('rect', { x: W + 3, width: right - 3, height: 20 * z, rx: 5 }, cross), says_ = el('text', { x: W + 9 }, cross); let on = -1;
    const say = i => { const g = G[i], b = g.b, was = g.a + from > 0 ? bars[from + g.a - 1][4] : null, ch = was ? (b[4] / was - 1) * 100 : null, cell = (k, val) => `<span><small>${k}</small><b>${val}</b></span>`;
      read.innerHTML = `<span><small>${tipX(b[0], by)}</small><b class="${ch > .004 ? 'up' : ch < -.004 ? 'down' : ''}">${ch == null ? '' : pct(ch)}</b></span>` + cell('Open', fmt(b[1])) + cell('High', fmt(b[2])) + cell('Low', fmt(b[3])) + cell('Close', fmt(b[4])) + (b[5] ? cell('Shares', few.format(b[5])) : '');
      all_.forEach(a => { const e = keys.querySelector(`[data-ma="${a.k}"]`); if (e) e.textContent = a.v[g.z] == null ? '' : money(a.v[g.z]); }); };
    const show = (i, py) => { on = i; const b = G[i].b, x = at(G[i]), y = py == null ? Y(b[4]) : Math.max(4, Math.min(h + 2, py)); cross.setAttribute('visibility', 'visible'); v.setAttribute('x1', x); v.setAttribute('x2', x); u.setAttribute('y1', y); u.setAttribute('y2', y); box.setAttribute('y', y - 10 * z); says_.setAttribute('y', y + 4 * z); says_.textContent = py == null ? fmt(b[4]) : fmt(lo + (1 - (y - top_) / (h - top_)) * (hi - lo)); say(i); };
    const hide = () => { cross.setAttribute('visibility', 'hidden'); on = -1; say(G.length - 1); }; say(G.length - 1);
    svg.onpointermove = svg.onpointerdown = e => { const r = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left) / slot))); show(G.findIndex(g => g.z >= i), e.pointerType === 'mouse' ? e.clientY - r.top : null); }; svg.onpointerleave = svg.onblur = hide;
    svg.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(Math.max(0, Math.min(G.length - 1, (on < 0 ? G.length - 1 : on) + d))); const b = G[on].b; tell(`${tipX(b[0], by)}, open ${fmt(b[1])}, high ${fmt(b[2])}, low ${fmt(b[3])}, close ${fmt(b[4])}`); } if (e.key === 'Escape') hide(); };
  });
  return { flat, slopes, ma };
}
