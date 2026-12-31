/* My Budget: small page helpers. html`` escapes everything unless wrapped in raw(). */
import { leave, stay } from './move.js';
/* The app's name lives here and in the page's header. */
export const APP = 'My Budget';
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Raw(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const put = v => v == null || v === false ? '' : Array.isArray(v) ? v.map(put).join('') : v instanceof Raw ? v.s : esc(v);
export const html = (parts, ...vals) => new Raw(parts.reduce((s, p, i) => s + put(vals[i - 1]) + p));
export const $ = (sel, root = document) => root.querySelector(sel);

const nf = (min, max) => new Intl.NumberFormat('en-CA', { minimumFractionDigits: min, maximumFractionDigits: max });
const two = nf(2, 2), zero = nf(0, 0), one = nf(1, 1), upTo4 = nf(0, 4);
/* a sign and its amount never part at the end of a line: an invisible joiner holds them */
const sign = n => n < 0 ? '−\u2060' : '';
export const cash = n => sign(Math.round(n * 100)) + '$' + two.format(Math.abs(n) || 0);
export const round = n => sign(Math.round(n)) + '$' + zero.format(Math.abs(n) || 0);
export const signed = (n, f = cash) => (n > 0 ? '+\u2060' : '') + f(n);
export const pct = (n, plus = true) => n == null ? '' : plus && Math.abs(n) < 0.005 ? '0.00%' : (n > 0 && plus ? '+\u2060' : sign(+n.toFixed(plus ? 2 : 1))) + (plus ? two : one).format(Math.abs(n)) + '%';
/* a price in the money it trades in: $345.67, £12.40, 127.05p, ¥3,552 */
const SIGNS = { EUR: '€', GBP: '£', JPY: '¥', CNY: '¥', INR: '₹', KRW: '₩', CHF: 'Fr\u00a0' };
/* what can be picked wherever money can be in another currency */
export const MONEY = { CAD: 'Canadian dollars', USD: 'US dollars', EUR: 'Euros', GBP: 'British pounds', JPY: 'Japanese yen', CHF: 'Swiss francs', AUD: 'Australian dollars', HKD: 'Hong Kong dollars' };
export const price = (n, cur) => cur === 'PTS' ? two.format(n || 0) : cur === 'GBp' ? two.format(n || 0) + 'p' : cur === 'JPY' || cur === 'KRW' ? SIGNS[cur] + Math.round(n || 0).toLocaleString('en-CA') : SIGNS[cur] ? SIGNS[cur] + two.format(n || 0) : Math.abs(n) > 0 && Math.abs(n) < 1 ? '$' + (+n).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : cash(n);
export const units = n => upTo4.format(n);
export const axis = n => { const a = Math.abs(n); return sign(n) + '$' + (a >= 1e6 ? +(a / 1e6).toFixed(2) + 'M' : a >= 1e4 ? +(a / 1e3).toFixed(1) + 'K' : zero.format(a)); };
export const tone = n => n > 0.004 ? 'up' : n < -0.004 ? 'down' : '';
const fmt = o => new Intl.DateTimeFormat('en-CA', o);
const F = { md: fmt({ month: 'short', day: 'numeric' }), mdy: fmt({ month: 'short', day: 'numeric', year: 'numeric' }), my: fmt({ month: 'long', year: 'numeric' }), m: fmt({ month: 'long' }), ms: fmt({ month: 'short' }), msy: fmt({ month: 'short', year: 'numeric' }), wd: fmt({ weekday: 'long', month: 'long', day: 'numeric' }), t: fmt({ hour: 'numeric', minute: '2-digit' }) };
export const date = (d, k = 'md') => F[k].format(typeof d === 'string' ? new Date((d.length === 7 ? d + '-01' : d) + 'T12:00:00') : new Date(d));

/* stay: true keeps it until it is closed or another one replaces it, for undoing something big; a number is how many ms it stays */
export function toast(text, undo, stay, more) {
  $('.toast:not(#unsaved)')?.remove();
  const t = document.createElement('div'); t.className = 'toast'; const say = document.createElement('span'); say.append(text); t.append(say); if (undo && more) t.classList.add('duo');
  /* where the person was, taken when they leave it for this message. A list may have been drawn again since, so its row is found by what it opens */
  let from = document.activeElement; const again = () => { const { act, id, v } = from?.dataset || {}; return act ? document.querySelector(`[data-act="${CSS.escape(act)}"]${id ? `[data-id="${CSS.escape(id)}"]` : ''}${v != null ? `[data-v="${CSS.escape(v)}"]` : ''}`) : null; };
  const home = () => { const at = from?.isConnected && from !== document.body ? from : again() || $('#main') || $('main'); at?.focus({ preventScroll: at.tagName === 'MAIN' }); };
  const button = (label, run) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = () => { const had = t.contains(document.activeElement); t.remove(); run?.(); if (had && document.activeElement === document.body) home(); }; t.append(b); };
  if (more) button(...more);
  if (undo) button('Undo', undo);
  if (stay === true) button('Dismiss');
  const bar = $('#unsaved'); if (bar) t.style.marginBottom = bar.offsetHeight + 8 + 'px';
  document.body.append(t); tell(say.textContent + (undo && keys ? '. Undo is the next Tab stop.' : ''));
  /* it waits while it is pointed at or focused, and longer for someone using the keyboard, whose next Tab goes to it */
  const all = [...t.querySelectorAll('button')], ms = stay || (undo || more ? keys ? 25000 : 12000 : 3200); let timer = 0;
  const go = () => { t.classList.add('away'); setTimeout(() => t.remove(), 200); }, wait = () => { clearTimeout(timer); if (stay !== true) timer = setTimeout(go, ms); };
  t.onpointerenter = t.onfocus = () => clearTimeout(timer); t.addEventListener('focusin', () => clearTimeout(timer)); t.onpointerleave = wait; t.addEventListener('focusout', wait); wait();
  if (all.length) { let been = false; const tab = e => { if (!t.isConnected) return document.removeEventListener('keydown', tab, true); if (e.key !== 'Tab' || $('dialog[open]')) return; const i = all.indexOf(document.activeElement); if (i < 0 && !been && !e.shiftKey) { been = true; e.preventDefault(); if (document.activeElement !== document.body) from = document.activeElement; all[0].focus(); } else if (i >= 0 && (e.shiftKey ? i === 0 : i === all.length - 1)) { e.preventDefault(); home(); } }; document.addEventListener('keydown', tab, true); }
}
/* read out, never shown. One place that is always on the page, since a screen reader can miss a message that arrives with its own box */
let teller = null, telling = 0, keys = false;
addEventListener('keydown', e => { if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ') keys = true; }, true); addEventListener('pointerdown', () => { keys = false; }, true);
export function tell(text) {
  if (!teller) { teller = document.createElement('div'); teller.className = 'sr'; teller.setAttribute('role', 'status'); }
  const top = [...document.querySelectorAll('dialog[open]:not([data-bye])')].pop() || document.body, moved = teller.parentNode !== top; if (moved) top.append(teller); // the page behind an open window is not read out
  teller.textContent = ''; clearTimeout(telling); telling = setTimeout(() => { teller.textContent = text; }, moved ? 160 : 80);
}
/* Back (a button, a key or a swipe on a phone) closes the pop-up and leaves the page behind it alone.
   An open pop-up holds one step in the browser's history, and one more for each question inside it. Closing it any other way takes those steps out again. */
let popup = null, leaving = false, after = null, popups = Date.now();
const held = () => history.state?.popup;
// the page must stay where it is scrolled to, so the browser is asked not to put it back itself
const hold = step => { history.scrollRestoration = 'manual'; history.pushState({ popup: { id: popup.id, step } }, ''); };
addEventListener('popstate', () => {
  const s = held(); if (!s) history.scrollRestoration = 'auto';
  if (leaving) { if (s) return history.back(); leaving = false; const go = after; after = null; if (popup) hold(0); go?.(); return; } // our own tidying up, just finished
  if (popup) { if (s?.id === popup.id) popup.show?.(s.step); else popup.away(); }
  else if (s) history.back(); // a step whose pop-up is gone: pass over it
});
if (held()) history.back(); // reloaded with a pop-up open
/* go to another page, once an open pop-up has given its steps back */
export function visit(hash) { if ((popup && held()) || leaving) after = () => { location.hash = hash; }; else location.hash = hash; }

/* a double tap on a window's last button must not press what was under it: for a moment, a tap in the same spot does nothing */
let spot = null; if (typeof addEventListener === 'function') addEventListener('pointerdown', e => { spot = [e.clientX, e.clientY]; }, true);
function once() {
  if (!spot) return; const [x, y] = spot, stop = e => { if (e.detail && Math.hypot(e.clientX - x, e.clientY - y) < 30) { e.preventDefault(); e.stopPropagation(); } };
  document.addEventListener('click', stop, true); setTimeout(() => document.removeEventListener('click', stop, true), 600);
}
/* One dialog at a time. onSubmit returns an error string, or [string, field name], to keep it open. */
export function dialog({ title, body, action, wide, cls, foot, onSubmit, ready, danger }) {
  const swap = popup && held()?.id === popup.id; $('dialog:not(.n-story)')?.remove(); // one opened from another takes over its step; a news story keeps its own place
  // the screen may be redrawn while the dialog is open, so remember how to find the control that opened it
  const from = document.activeElement?.dataset, back = from?.act && ['act', 'id', 'v'].filter(k => from[k] != null).map(k => `[data-${k}="${CSS.escape(from[k])}"]`).join('');
  const refocus = () => { if (back && (!document.activeElement || document.activeElement === document.body)) [...document.querySelectorAll(back)].find(e => e.offsetParent)?.focus({ preventScroll: true }); };
  const d = document.createElement('dialog'); d.className = cls || (wide ? 'wide' : '');
  d.setAttribute('aria-labelledby', 'dlg-title');
  d.innerHTML = html`<form method="dialog" novalidate><header><h2 id="dlg-title" tabindex="-1">${title}</h2><button type="button" class="icon" data-close aria-label="Close">${icon('close')}</button></header>
    <div class="dlg-body">${body}</div><p class="error" role="alert" hidden></p>
    ${action ? html`<footer>${danger ? html`<button type="button" class="quiet danger" data-danger>${danger.label}</button>` : ''}<button type="button" class="quiet" data-close>Cancel</button><button class="solid">${action}</button></footer>` : foot ? html`<footer>${foot}</footer>` : ''}</form>`;
  const form = $('form', d), id = ++popups, me = { id, away: () => away() };
  const open = over => { popup = me; d.style.transform = d.style.animation = ''; stay(d); document.body.append(d); d.showModal(); if (over) history.replaceState({ popup: { id, step: 0 } }, ''); else if (!leaving) hold(0); };
  const close = () => {
    if (popup !== me) return; popup = null; const top = d.scrollTop, { transform, opacity } = getComputedStyle(d); d.close(); leave(d, top, { transform, opacity }); setTimeout(refocus);
    const s = held(); if (s?.id === id) { leaving = true; history.go(-s.step - 1); }
  };
  // closed without saving: whatever was typed can be brought back as it was
  const away = () => { close(); if (dirty) toast('Closed without saving.', null, 12000, ['Reopen', () => { $('dialog[open]') || (open(), me.show?.(0)); }]); };
  const fail = (m, name) => {
    const e = $('.error', d); e.textContent = m; e.hidden = !m; e.style.bottom = ($('footer', form)?.offsetHeight || 0) + 'px'; // stays in sight, just above the buttons
    form.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
    const bad = name && form.elements[name], row = bad?.closest?.('.dlg-body') && [...$('.dlg-body', d).children].find(x => x.contains(bad)); e.classList.toggle('near', !!(m && row)); if (m && row) row.after(e); else if (e.parentNode !== form) $('.dlg-body', d).after(e); // right under what needs fixing
    if (bad) { bad.setAttribute('aria-invalid', 'true'); bad.focus(); }
  };
  // the backdrop closes only on a press and release that both land on it, and never over typed changes
  let outside = false, dirty = false; const since = performance.now(); // the second tap of a double tap lands on the backdrop: not a wish to close
  d.addEventListener('pointerdown', e => { outside = e.target === d && performance.now() - since > 400; });
  d.addEventListener('pointerup', e => { outside = outside && e.target === d; });
  d.addEventListener('click', e => { if (e.target.closest('header [data-close]')) away(); else if (e.target.closest('[data-close]')) away(); else if (e.target === d && outside && !dirty) close(); });
  form.addEventListener('input', e => { if (action) dirty = true; e.target.removeAttribute('aria-invalid'); });
  d.addEventListener('cancel', e => { if (e.target !== d) return; e.preventDefault(); away(); }); // leaving a file picker sends one too, from its input
  d.addEventListener('close', () => { if (popup === me && !d.open) away(); }); // the browser may close it without asking
  // reloading or leaving with something half typed asks first
  const going = e => { if (!d.isConnected) return removeEventListener('beforeunload', going); if (popup === me && dirty) e.preventDefault(); }; addEventListener('beforeunload', going);
  if (danger) $('[data-danger]', d).onclick = () => { close(); danger.run(); };
  form.addEventListener('submit', e => { e.preventDefault(); if (!onSubmit) return; const bad = onSubmit(Object.fromEntries(new FormData(form)), form); if (Array.isArray(bad)) fail(...bad); else if (typeof bad === 'string') fail(bad); else { close(); once(); } });
  /* for a pop-up with several questions: each is a step that Back returns from */
  const steps = show => { me.show = show; return n => { const s = held(); if (s?.id !== id) return show(n); if (n < s.step) return history.go(n - s.step); if (n > s.step) hold(n); show(n); }; };
  /* on a phone: pull the sheet down by its title to close it, and keep its buttons above the keyboard */
  const phone = matchMedia('(max-width:760px)'), vv = window.visualViewport, head = $('header', d); let y0 = null, path = [];
  head.addEventListener('pointerdown', e => {
    if (!phone.matches || e.pointerType === 'mouse' || e.target.closest('button')) return;
    const at = new DOMMatrix(getComputedStyle(d).transform).m42; // caught mid-way, it stays where the finger found it
    d.getAnimations().forEach(a => a.cancel()); d.style.animation = 'none'; d.style.transform = at ? `translateY(${at}px)` : ''; y0 = e.clientY - at; path = [[e.timeStamp, e.clientY]]; head.setPointerCapture(e.pointerId);
  });
  head.addEventListener('pointermove', e => { if (y0 == null) return; path.push([e.timeStamp, e.clientY]); d.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; });
  const letGo = e => {
    if (y0 == null) return; const dy = Math.max(0, e.clientY - y0), then = path.find(p => e.timeStamp - p[0] <= 80) || path[path.length - 1], v = (e.clientY - then[1]) / Math.max(8, e.timeStamp - then[0]); y0 = null;
    if (e.type === 'pointerup' && dy > 8 && dy + v * 120 > 110 && v > -.2) return away(); // it leaves from where it was let go
    const from = d.style.transform; d.style.transform = ''; if (from && dy && !matchMedia('(prefers-reduced-motion: reduce)').matches) d.animate([{ transform: from }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.22,1,.36,1)' });
  };
  head.addEventListener('pointerup', letGo); head.addEventListener('pointercancel', letGo);
  const lift = () => { if (!d.isConnected) return vv.removeEventListener('resize', lift); const under = phone.matches && vv.scale === 1 ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0; d.style.marginBottom = under > 60 ? under + 'px' : ''; d.style.maxHeight = under > 60 ? vv.height - 12 + 'px' : ''; };
  vv?.addEventListener('resize', lift);
  open(swap); ready?.(form, { close, fail, steps });
  return { form, close, fail };
}

const P = {
  close: 'M5 5l10 10M15 5L5 15', plus: 'M10 4v12M4 10h12', back: 'M12.5 4.5L7 10l5.5 5.5', down: 'M4.500 7.500L10 13l5.500-5.500', next: 'M7.5 4.5L13 10l-5.5 5.5', edit: 'M4 16h3.2L16 7.2 12.8 4 4 12.8V16z',
  gear: 'M8.7 2.500h2.600l.4 2.100 1.200.500 1.800-1.200 1.800 1.800-1.200 1.800.5 1.200 2.100.400v2.600l-2.100.400-.5 1.200 1.200 1.800-1.800 1.800-1.800-1.200-1.200.5-.4 2.100H8.700l-.4-2.100-1.200-.5-1.800 1.200-1.800-1.800 1.200-1.800-.5-1.200-2.1-.4V9.100l2.1-.4.5-1.200-1.200-1.800 1.800-1.800 1.800 1.200 1.200-.5zM10 7.700a2.700 2.700 0 1 0 0 5.400 2.700 2.700 0 0 0 0-5.400z', save: 'M6 3.5h8v13l-4-3.2-4 3.2v-13z', refresh: 'M15.5 8A6 6 0 1 0 16 11.5M16 4v4h-4',
  research: 'M8.6 14a5.4 5.4 0 1 0 0-10.8 5.4 5.4 0 0 0 0 10.8zM12.6 12.6L17 17M6.4 9.6V8M8.6 9.6V6.4M10.8 9.6V7.4', download: 'M10 3v9.5M6 8.8l4 4 4-4M4 16.5h12', upload: 'M10 12.500V3.500M6.500 7L10 3.500 13.500 7M4 13.500V16h12v-2.500', scan: 'M3.5 7V4.500a1 1 0 0 1 1-1H7M13 3.500h2.500a1 1 0 0 1 1 1V7M16.500 13v2.500a1 1 0 0 1-1 1H13M7 16.500H4.500a1 1 0 0 1-1-1V13M6.500 8h7M6.500 11.500h4.500',
  help: 'M7.4 7.6a2.7 2.7 0 1 1 3.9 2.4c-.9.5-1.3 1-1.3 2M10 14.8h.01M10 2.500a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15z', check: 'M4.500 10.500l3.700 3.700L15.500 6.500', trash: 'M4.500 6h11M8 6V4h4v2M6 6l.7 10h6.600L14 6', again: 'M4 9a5 5 0 0 1 5-4h6M13 2.800L15.300 5 13 7.200M16 11a5 5 0 0 1-5 4H5M7 12.800L4.700 15 7 17.200', search: 'M9 3.500a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11zM13 13l4 4', file: 'M10 3v9M6.500 8.500L10 12l3.500-3.500M4 13.500V16h12v-2.500',
  'Housing': 'M3.500 9.500L10 4l6.500 5.500M5.500 8.200V16h9V8.200', 'Utilities': 'M11 3L5 11.300h4.500L9 17l6-8.300h-4.500z', 'Insurance': 'M10 3l6 2.200v4.600c0 3.400-2.600 5.900-6 7.200-3.400-1.300-6-3.800-6-7.200V5.200z', 'Subscriptions': 'M4 9a5 5 0 0 1 5-4h6M13 2.800L15.300 5 13 7.200M16 11a5 5 0 0 1-5 4H5M7 12.800L4.700 15 7 17.200',
  'Groceries': 'M3 8.200h14L15.500 16h-11zM6.800 8L9 3.800M13.200 8L11 3.800', 'Transportation': 'M4 13.500v-3L5.600 6h8.800l1.600 4.500v3zM4 10.500h12M6 13.500v2M14 13.500v2', 'Health': 'M10 16.200S3.500 12.500 3.500 8.100A3.400 3.400 0 0 1 10 6.700a3.400 3.400 0 0 1 6.500 1.400c0 4.400-6.500 8.100-6.500 8.100z', 'Education': 'M10 5.500C8 4.200 5.500 4 3.500 4.500V15c2-.5 4.500-.3 6.500 1 2-1.300 4.500-1.500 6.500-1V4.500c-2-.5-4.500-.3-6.500 1zM10 5.500V16',
  'Shopping': 'M5 7h10l1 9.500H4zM7.500 9V6a2.500 2.500 0 0 1 5 0v3', 'Other': 'M4 4h6l6.500 6.500-6 6L4 10zM7.200 7.200h.01', 'Food & Dining': 'M5.500 3.500v4a2.200 2.200 0 0 0 4.400 0v-4M7.700 3.500v13M14.500 16.500v-13c-1.700.8-2.300 3-2.300 6h2.300', 'Entertainment': 'M3.500 6h13v2.500a1.500 1.500 0 0 0 0 3V14h-13v-2.500a1.500 1.500 0 0 0 0-3zM12 6.500v7', 'Travel': 'M3 10.500L17 4l-5.500 13-2.300-5.200z', 'Investing': 'M3 14.500l4.500-5 3.500 3 6-7M13 5.500h4v4',
  star: 'M10 3.500l2 4.200 4.600.600-3.400 3.200.900 4.600L10 13.800l-4.100 2.300.900-4.600L3.400 8.300 8 7.700z',
  income: 'M10 4v11.500M5 10.500l5 5 5-5', transfer: 'M4 7h12M13 4l3 3-3 3M16 13H4M7 10l-3 3 3 3', adjust: 'M4 7.500h12M4 12.500h12',
  globe: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM3 10h14M10 3c2 2 3 4.300 3 7s-1 5-3 7c-2-2-3-4.300-3-7s1-5 3-7z',
  overview: 'M3 6c5 0 5 8 14 8M3 10h14M3 14c5 0 5-8 14-8', activity: 'M4 5.5h12M4 10h12M4 14.5h7', plan: 'M3.5 7h13M3.5 13h13M8 5v4M13 11v4', portfolio: 'M3 14.5l4.5-5 3.5 3 6-7', news: 'M4 4.5h12v11H4zM7 8h6M7 11.5h6'
};
export const icon = n => raw(`<svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="${P[n]}"/></svg>`);
export const options = (list, sel) => list.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return html`<option value="${v}" ${v === sel ? raw('selected') : ''}>${l}</option>`; });
export const field = (label, control, hint) => html`<label class="field"><span>${label}</span>${control}${hint ? html`<small>${hint}</small>` : ''}</label>`;
export const badge = (name, group, big) => html`<span class="badge ${group} ${big ? 'big' : ''}">${icon(P[name] ? name : 'Other')}</span>`;
export const tabs = (items, now, label) => html`<nav class="tabs" aria-label="${label}">${items.map(([href, name]) => html`<a href="${href}" ${href === now ? raw('aria-current="page"') : ''}>${name}</a>`)}</nav>`;
export const pills = (act, items, now, label) => html`<div class="pills" role="group" aria-label="${label}">${items.map(([v, name]) => html`<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${String(v === now)}">${name}</button>`)}</div>`;

/* flat stand-ins that hold a chart's or a list's place while it loads. Still on purpose: nothing pulses or shimmers.
   live: waiting on prices, so the page is drawn again when that ends either way */
const bones = (kind, says, inner, live) => html`<div class="ghost ${kind} ${live ? 'live' : ''}"><span class="sr">${says}</span>${inner}</div>`;
export const ghost = {
  chart: (height, live) => bones('g-chart', 'Loading prices', html`<div aria-hidden="true" style="height:${height}px">${[0, 1, 2, 3].map(() => raw('<i></i>'))}</div>`, live),
  figure: says => html`<p class="figure"><span class="ghost live g-fig"><span class="sr">${says}</span></span></p>`,
  lines: (n, says = 'Loading headlines') => bones('g-lines', says, Array.from({ length: n }, () => raw('<div aria-hidden="true"><i></i><i></i><i></i></div>'))),
  moves: n => bones('g-moves', 'Loading prices', Array.from({ length: n }, () => raw('<div aria-hidden="true"><i></i><i></i><i></i><i></i></div>')), true)
};

/* Opened from a link in another app, a page runs in that app's own small browser, and what it stores stays there. The name of the app, or '' */
const agent = navigator.userAgent;
export const inApp = /LinkedInApp/.test(agent) ? 'LinkedIn' : /Instagram/.test(agent) ? 'Instagram' : /FBAN|FBAV|FB_IAB/.test(agent) ? 'Facebook' : /Twitter/.test(agent) ? 'X' : /; wv\)/.test(agent) ? 'another app' : '';
/* Safari may clear a site that has not been opened for a week, unless it was put on the Home Screen or in the Dock */
export const safariTab = !inApp && (/iPhone|iPad/.test(agent) || /Macintosh/.test(agent) && navigator.maxTouchPoints > 1) && !navigator.standalone || !inApp && /Macintosh.*Version\/[\d.]+ Safari/.test(agent) && !matchMedia('(display-mode: standalone)').matches;
export const onMac = /Macintosh/.test(agent) && !(navigator.maxTouchPoints > 1);
