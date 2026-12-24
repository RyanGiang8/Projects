/* The exchange board: a scrolling strip of real quotes. It never shows a number that did not come from the feed. */
import { $, html, date } from './ui.js';

export const BOARD = [
  ['^GSPTSE', 'TSX'], ['^GSPC', 'S&P 500'], ['^IXIC', 'NASDAQ'], ['^DJI', 'DOW'],
  ['NVDA'], ['AAPL'], ['MSFT'], ['SHOP.TO', 'SHOP'], ['GOOGL'], ['AMZN'], ['RY.TO', 'RY'], ['META'], ['AVGO'], ['TSLA'], ['TD.TO', 'TD'], ['BRK-B', 'BRK.B'], ['JPM'], ['ENB.TO', 'ENB'], ['LLY'], ['V'], ['WMT'], ['BN.TO', 'BN'], ['MA'], ['XOM'], ['COST'], ['CNR.TO', 'CNR'], ['NFLX'], ['ORCL'], ['BMO.TO', 'BMO'], ['CNQ.TO', 'CNQ'], ['BNS.TO', 'BNS'],
  ['USDCAD=X', 'USD/CAD'], ['BTC-CAD', 'BTC']
];
const SPEED = 60; // pixels a second: one whole pixel a frame on most screens, so the dots stay crisp
const num = (n, d = 2) => n.toLocaleString('en-CA', { minimumFractionDigits: d, maximumFractionDigits: d });
const priceOf = q => q.symbol === 'USDCAD=X' ? num(q.price, 4) : q.price >= 10000 ? num(q.price, 0) : num(q.price);
const moveOf = q => q.symbol === 'USDCAD=X' ? num(Math.abs(q.change), 4) : num(Math.abs(q.change), Math.abs(q.change) >= 1000 ? 0 : 2);
const way = q => q.changePct > 0.004 ? 'up' : q.changePct < -0.004 ? 'down' : 'flat';

export function board(node, quote) {
  const lane = $('.lane', node), track = $('.track-b', node), state = $('.board-state', node), hold = $('.board-hold', node);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let anim = null, width = 0, set = null, rate = 1, want = 1, raf = 0, stopped = false, over = false, press = null, drag = null, moved = 0, shown = '', queue = [], ticking = 0;

  const cell = ([s, label]) => { const q = quote(s); return html`<a class="q ${way(q)}" href="#/portfolio/${encodeURIComponent(s)}" data-s="${s}" draggable="false"><b>${label || s}</b><span class="p">${priceOf(q)}</span><span class="m"><i></i><span class="c">${moveOf(q)}</span><span class="k">${num(Math.abs(q.changePct))}%</span></span></a>`; };

  function build(list) {
    const at = progress();
    track.innerHTML = html`<div class="set">${list.map(cell)}</div>`; set = track.firstElementChild; stop();
    sizes.disconnect(); sizes.observe(set); sizes.observe(lane); fit(at);
  }
  /* one stop for the Tab key; the arrow keys go from price to price */
  const stop = (to = set?.firstElementChild) => { for (const c of set?.children || []) c.tabIndex = c === to ? 0 : -1; };
  /* one full strip, plus only as many repeats as the screen can show, so phones hold half the picture in memory */
  function fit(at = progress()) {
    if (!set) return;
    const w = set.getBoundingClientRect().width, cells = [...set.children]; if (!w) return;
    let need = 0; for (let x = 0; x < lane.clientWidth + 40; need++) x += cells[need % cells.length].offsetWidth || 1;
    let tail = track.children[1];
    if (tail?.children.length !== need) {
      tail?.remove(); tail = document.createElement('div'); tail.className = 'set'; tail.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < need; i++) { const c = cells[i % cells.length].cloneNode(true); c.tabIndex = -1; tail.append(c); }
      track.append(tail);
    }
    if (Math.abs(w - width) < .5 && anim) return;
    width = w; anim?.cancel(); anim = null;
    if (calm.matches) return;
    const ms = w / SPEED * 1000;
    anim = track.animate([{ transform: 'translate3d(0,0,0)' }, { transform: `translate3d(${-w}px,0,0)` }], { duration: ms, iterations: Infinity });
    anim.currentTime = ms * 1000 + at / SPEED * 1000; // far from zero, so dragging backwards never runs out
    anim.playbackRate = rate; if (!rate) anim.pause();
  }
  const progress = () => { if (!anim || !width) return 0; return (anim.currentTime % (width / SPEED * 1000)) * SPEED / 1000; }; // pixels already travelled
  const sizes = new ResizeObserver(() => requestAnimationFrame(() => fit()));

  /* speed eases toward its target, so stopping and starting never jerks */
  function ease() {
    cancelAnimationFrame(raf); let last = performance.now();
    const step = now => {
      const dt = Math.min(64, now - last); last = now; rate += (want - rate) * (1 - Math.exp(-dt / 190));
      if (Math.abs(want - rate) < .004) rate = want;
      if (anim) { if (rate === 0) anim.pause(); else { if (anim.playState === 'paused') anim.play(); anim.updatePlaybackRate(rate); } }
      if (rate !== want) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  const aim = () => { want = stopped || over ? 0 : 1; ease(); };
  lane.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { over = true; aim(); } });
  lane.addEventListener('pointerleave', () => { over = false; if (!drag) aim(); });
  lane.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) { over = true; aim(); } });
  lane.addEventListener('focusout', e => { over = false; aim(); if (!lane.contains(e.relatedTarget)) { lane.scrollLeft = 0; stop(); } }); // the browser scrolled the strip to show what had focus
  lane.addEventListener('keydown', e => {
    const c = e.target.closest('.q'), way = { ArrowRight: 'nextElementSibling', ArrowLeft: 'previousElementSibling' }[e.key], to = way && c?.parentElement === set && (c[way] || (e.key === 'ArrowRight' ? set.firstElementChild : set.lastElementChild));
    if (to) { e.preventDefault(); stop(to); to.focus(); }
  });

  /* a finger resting on the board slows it. It only takes hold once the finger moves sideways, so scrolling the page never snags on it */
  lane.addEventListener('pointerdown', e => { if (!anim || e.button) return; press = { x: e.clientX, id: e.pointerId }; moved = 0; if (e.pointerType !== 'mouse') { over = true; aim(); } });
  addEventListener('pointermove', e => {
    if (press && !drag && e.pointerId === press.id && Math.abs(e.clientX - press.x) > 5) { cancelAnimationFrame(raf); anim.pause(); drag = { x: e.clientX, id: e.pointerId, t: performance.now(), v: 0 }; moved = 7; }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, now = performance.now(), dt = Math.max(1, now - drag.t); moved += Math.abs(dx);
    anim.currentTime -= dx / SPEED * 1000; drag.v = drag.v * .6 + (dx / dt * 1000) * .4; drag.x = e.clientX; drag.t = now;
  });
  const drop = e => { if (!press || e.pointerId !== press.id) return; press = null; if (!drag) { if (e.pointerType !== 'mouse') { over = false; aim(); } return; } const v = performance.now() - drag.t > 90 ? 0 : drag.v; drag = null; rate = Math.max(-28, Math.min(28, -v / SPEED)); if (!anim) return; anim.play(); anim.playbackRate = rate || .001; if (e.pointerType !== 'mouse') over = false; aim(); };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  lane.addEventListener('click', e => { if (moved > 6) { e.preventDefault(); e.stopPropagation(); } }, true);
  lane.addEventListener('dragstart', e => e.preventDefault());

  hold.addEventListener('click', () => { stopped = !stopped; hold.setAttribute('aria-pressed', String(stopped)); hold.setAttribute('aria-label', stopped ? 'Start the board' : 'Pause the board'); aim(); });
  calm.addEventListener('change', () => { width = 0; anim?.cancel(); anim = null; fit(); });

  /* prices change one at a time, like a real floor, which also spares the phone from repainting the whole strip at once */
  function tick() {
    const s = queue.shift(), q = s && quote(s); ticking = 0; if (!q) return;
    const cells = track.querySelectorAll(`[data-s="${CSS.escape(s)}"]`);
    cells.forEach(a => { a.className = 'q blip ' + way(q); $('.p', a).textContent = priceOf(q); $('.c', a).textContent = moveOf(q); $('.k', a).textContent = num(Math.abs(q.changePct)) + '%'; });
    setTimeout(() => cells.forEach(a => a.classList.remove('blip')), 420);
    ticking = setTimeout(tick, 130);
  }

  return function update(online) {
    const ready = BOARD.filter(([s]) => quote(s)?.changePct != null && quote(s).change != null), traded = ([s]) => !/=|BTC/.test(s);
    // the feed sometimes slips one index back a day; leave it off rather than show Monday's close under Tuesday's date
    const latest = {}; ready.filter(traded).forEach(([s]) => { const q = quote(s); latest[q.currency] = Math.max(latest[q.currency] || 0, q.time); });
    const list = ready.filter(b => !traded(b) || latest[quote(b[0]).currency] - quote(b[0]).time < 20 * 36e5), key = list.map(x => x[0]).join();
    if (!list.length) { state.innerHTML = html`<i></i>${online == null ? 'Connecting' : 'No feed'}`; state.className = 'board-state off'; lane.classList.toggle('none', online != null); return; }
    lane.classList.remove('none');
    if (key !== shown) { shown = key; build(list); }
    else { queue = list.map(x => x[0]).filter(s => $('.p', set.querySelector(`[data-s="${CSS.escape(s)}"]`)).textContent !== priceOf(quote(s))); if (!ticking) tick(); }
    const t = Math.max(...list.filter(([s]) => !/[=]|BTC/.test(s)).map(([s]) => quote(s).time)), open = Date.now() - t < 25 * 6e4;
    state.className = 'board-state ' + (online === false ? 'off' : open ? 'on' : '');
    state.innerHTML = html`<i></i><span>${online === false ? 'Saved' : open ? 'Open' : 'Closed'}</span><span class="when">${open ? date(t, 't') : `${date(t)}, ${date(t, 't')}`}</span>`;
    state.title = online === false ? 'The feed is not answering, so these are the last prices saved on this device.' : open ? 'Stock markets are trading. Prices from Yahoo Finance, refreshed every 30 seconds.' : 'Stock markets are closed. These are the last traded prices.';
  };
}
