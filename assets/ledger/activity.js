/* Activity: one statement you can ask questions of. Whatever you pick (a month, a category, a word) the
   total, the month bars and the list all answer the same question. Tap a row to fix it in place. */
import * as S from './store.js';
import { newsLink } from './news.js';
import { html, raw, $, cash, round, signed, pct, tone, date, icon, badge, pills } from './ui.js';
import { fold } from './move.js';
import { columns, css } from './charts.js';

export const glyph = d => raw(`<svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="${d}"/></svg>`);
export const DOWN = 'M5 7.5l5 5 5-5';
/* every row that opens in place ends with this */
export const chev = raw('<svg class="i chev" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 7.5l5 5 5-5"/></svg>');
const FUNNEL = 'M3.5 6h13M6.500 10h7M9 14h2', BARS = 'M4.500 16v-5M10 16V4M15.500 16V8.500';
const isYear = m => m?.length === 4;
const thisYear = () => S.today().slice(0, 4);
export const monthName = m => date(m, m.slice(0, 4) === thisYear() ? 'm' : 'my');
/* Month or Year, beside the heading on Home and here. On a narrow phone the month's name is shortened to make room */
export const spans = (act, now) => pills(act, [['month', 'Month'], ['year', 'Year']], now, 'Month or year');
export const monthLabel = m => m.length === 4 ? m : html`<span class="m-long">${date(m, 'm')}</span><span class="m-short">${date(m, 'ms').replace('.', '')}</span> ${m.slice(0, 4)}`;
/* the month is the title of the page, with a step either side */
export const monthTitle = (page, label, act, prev, next, extra = '', unit = 'month') => html`<div class="m-nav"><h1><span class="sr">${page}: </span>${label}</h1><span class="m-steps"><button type="button" class="icon m-prev" data-act="${act}" data-v="${prev || ''}" aria-label="Previous ${unit}" ${prev ? '' : raw('disabled')}>${icon('back')}</button><button type="button" class="icon m-next" data-act="${act}" data-v="${next || ''}" aria-label="Next ${unit}" ${next ? '' : raw('disabled')}>${icon('next')}</button></span>${extra}</div>`;
/* redraw without the thing under your finger moving */
export function steady(sel, fn) { const top = () => $(sel)?.getBoundingClientRect().top, a = top(); fn(); const b = top(); if (a != null && b != null && Math.abs(b - a) > 1) scrollBy({ top: b - a, behavior: 'instant' }); }
/* new prices redraw the page: whoever was on a row by keyboard stays on it */
export function held(root, draw) {
  const d = root.contains(document.activeElement) && document.activeElement.dataset, at = d && d.act && d.id && `[data-act="${d.act}"][data-id="${CSS.escape(d.id)}"]${d.v ? `[data-v="${CSS.escape(d.v)}"]` : ''}`;
  draw(); if (at && !root.contains(document.activeElement)) $(at, root)?.focus({ preventScroll: true });
}
/* a row that opens near the bottom brings its end above the tab bar while it opens, as one movement. It starts gently, so a double tap still lands on the row */
let going = 0;
export function fit(sel) {
  const e = $(sel); if (!e) return; const now_ = e.getBoundingClientRect(), p = e.querySelector('[data-full]:not([data-gone])'), r = { top: now_.top, bottom: now_.bottom + (p ? p.dataset.full - p.getBoundingClientRect().height : 0) }, nav = $('#nav')?.getBoundingClientRect(), end = nav && nav.top > innerHeight / 2 ? nav.top : innerHeight, by = Math.min(r.bottom + 12 - end, r.top - (phone() ? 56 : 130));
  if (by <= 4) return; if (matchMedia('(prefers-reduced-motion: reduce)').matches) return scrollBy({ top: by, behavior: 'instant' });
  const me = ++going, t0 = performance.now(); let done = 0; const stop = () => { if (going === me) going++; }; for (const k of ['wheel', 'touchmove', 'keydown']) addEventListener(k, stop, { once: true, passive: true });
  const step = now => { if (going !== me) return; const x = Math.min(1, Math.max(0, (now - t0) / 320)), to = by * (x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2); scrollBy({ top: to - done, behavior: 'instant' }); done = to; if (x < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
}
const phone = () => matchMedia('(max-width:760px)').matches;
const look = t => t.type === 'transfer' ? ['transfer', 'none'] : t.type === 'income' ? ['income', 'kept'] : t.type === 'adjust' ? ['adjust', 'none'] : [t.category, S.groupOf(t.category)];
const sum = t => t.type === 'transfer' || t.type === 'expense' ? cash(t.amount) : signed(t.amount);
const where = t => t.type === 'transfer' ? `${S.accountName(t.account)} to ${S.accountName(t.to)}` : t.type === 'adjust' ? 'Balance update' : S.refundOf(t) ? `Refund for ${S.refundOf(t)}` : t.category;
const KINDS = { out: 'expense', in: 'income', move: 'transfer' }, WAYS = [['', 'Everything'], ['out', 'Money out'], ['in', 'Money in'], ['move', 'Transfers']];

/* Home and Activity look at the same month or year: picking one on either sets both, except a month still ahead, which only Activity shows. The month is kept while a year is open, to go back to */
export function period(ui, v) { ui.when = v; if (v.length === 4) ui.year = v; else if (v && v <= S.monthOf(S.today())) { ui.month = v; ui.year = ''; } }
export const monthIn = (ui, y) => ui.month?.startsWith(y) ? ui.month : S.months().filter(m => m.startsWith(y)).pop();

export default function (ctx) {
  const { ui, main } = ctx;
  let opened = null; // the row that was just tapped, so only it unfolds
  const asking = () => ui.q.trim().toLowerCase();
  /* a search looks through every month unless you narrow it to one */
  const scope = () => asking() && !ui.only ? '' : ui.when || '';
  /* a row whose category was just changed stays where it is until the filter changes */
  const view0 = () => JSON.stringify([scope(), ui.cat, ui.way, ui.acct, asking()]);
  const hold = id => { if (!ui.cat && !asking()) return; const key = view0(); if (ui.kept?.key !== key) ui.kept = { key, ids: [] }; ui.kept.ids.push(id); };
  const done = t => t.date <= S.today(); // dated ahead: listed, but not counted yet
  const narrowed = () => !!(asking() || ui.cat || ui.acct || ui.way);

  /* everything on screen comes from this one pass */
  function ask() {
    const q = asking(), n = parseFloat(q.replace(/[$,]/g, '')), m = scope();
    const base = S.db.tx.filter(t => (!ui.acct || t.account === ui.acct || t.to === ui.acct) && (!ui.way || t.type === KINDS[ui.way] || KINDS[ui.way] === 'expense' && S.refundOf(t))
      && (!q || `${t.desc} ${t.notes || ''} ${t.category}`.toLowerCase().includes(q) || (n > 0 && Math.abs(t.amount - n) < .5)));
    const mine = ui.cat ? base.filter(t => (t.category === ui.cat || S.refundOf(t) === ui.cat) && t.type !== 'transfer') : base, here = l => m ? l.filter(t => t.date.startsWith(m)) : l; // a month or a whole year
    const kind = KINDS[ui.way] || (mine.some(S.isSpend) || S.SPEND_CATS.includes(ui.cat) || !mine.some(t => t.type === 'income') ? 'expense' : 'income');
    const kept = ui.kept?.key === view0() ? ui.kept.ids : [], set = new Set(mine), shown = kept.length ? S.db.tx.filter(t => set.has(t) || kept.includes(t.id)) : mine;
    /* what an entry adds to the figure: a refund comes off what went out, and only what is left of it came in */
    const back = S.takenOff(ui.acct ? S.db.tx.filter(t => t.account === ui.acct) : undefined), adds = (t, k = kind) => k === 'expense' ? S.isSpend(t) ? t.amount : -(back.get(t.id) || 0) : t.type === k ? t.amount - (back.get(t.id) || 0) : 0, sum = (l, k) => Math.round(S.earnedOrSpent(l).reduce((s, t) => s + adds(t, k), 0) * 100) / 100;
    return { m, kind, adds, sum, base: S.earnedOrSpent(here(base).filter(done)), mine: S.earnedOrSpent(mine.filter(done)), counted: S.earnedOrSpent(here(mine)), list: [...here(shown)].reverse().sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0) };
  }

  const inOut = (m, a) => { const l = S.db.tx.filter(t => t.date.startsWith(m) && done(t)); return { inn: a.sum(l, 'income'), out: a.sum(l, 'expense') }; };

  /* ---------- the answer: a total, a few words, the months ---------- */
  function head(a) {
    const all = S.months(), last = all[all.length - 1], ys = S.years(), y = isYear(a.m);
    return html`${monthTitle('Activity', a.m ? monthLabel(a.m) : 'All months', 'when', a.m && (y ? a.m > ys[0] && a.m - 1 : a.m > all[0] && S.shiftMonth(a.m, -1)), a.m && (y ? a.m < ys[ys.length - 1] && +a.m + 1 : a.m < last ? S.shiftMonth(a.m, 1) : after(a.m)), all.length > 1 ? html`${spans('aspan', a.m && (y ? 'year' : 'month'))}${ys.length > 1 ? html`<button type="button" class="link a-all" data-act="when" data-v="${a.m ? '' : last}">${a.m ? 'All months' : 'Latest month'}</button>` : ''}` : '', y ? 'year' : 'month')}${new Set(S.db.tx.filter(done).map(t => S.monthOf(t.date))).size > 1 ? html`<a class="quiet a-year ${a.m && !y ? 'a-wide' : 'a-one'}" href="#/activity/year" aria-label="Compare months">${glyph(BARS)}<span>Compare<span class="a-long"> months</span></span></a>` : ''}`;
  }
  /* what is dated ahead has its own months after this one, reached with Next */
  const after = m => S.db.tx.reduce((x, t) => { const k = S.monthOf(t.date); return k > m && (!x || k < x) ? k : x; }, '');
  function answer(a) {
    const now = S.monthOf(S.today()), later = !!a.m && !isYear(a.m) && a.m > now || asking() && a.counted.length > 0 && !a.counted.some(done), of = a.counted.filter(t => (t.type === a.kind || a.adds(t)) && (later || done(t))), total = a.sum(of), plain = !ui.cat && !asking() && !ui.acct, all = inOut(a.m, a);
    const words = `${later ? a.kind === 'transfer' ? 'set to move' : a.kind === 'income' ? 'set to come in' : 'set to go out' : a.kind === 'transfer' ? 'moved between accounts' : a.kind === 'income' ? ui.cat ? `came in as ${ui.cat}` : 'came in' : ui.cat ? `went to ${ui.cat}` : 'went out'}${asking() ? `, matching “${ui.q.trim()}”` : ''}${ui.acct && a.kind !== 'transfer' ? ` ${a.kind === 'income' ? 'to' : 'from'} ${S.accountName(ui.acct)}` : ''}${a.m === now || a.m === now.slice(0, 4) ? ' so far' : ''}`, yr = isYear(a.m) && a.kind === 'expense' && S.yearFigures(a.m);
    const usual = ui.cat && a.kind === 'expense' && !asking() && !ui.acct ? S.typical(ui.cat) : 0;
    const facts = later ? '' : plain && a.kind !== 'transfer'
      ? html`<div><dt>${a.kind === 'income' ? 'Money out' : 'Money in'}</dt><dd><button type="button" class="link" data-act="way" data-v="${a.kind === 'income' ? '' : 'in'}">${cash(a.kind === 'income' ? all.out : all.inn)}</button></dd></div><div><dt>Left over</dt><dd>${signed(all.inn - all.out)}</dd></div>${yr && yr.count > 1 ? html`<div><dt>Average month</dt><dd>${cash(yr.avgOut)}</dd></div>` : ''}${yr?.heavy ? html`<div><dt>Heaviest month</dt><dd><button type="button" class="link" data-act="when" data-v="${yr.heavy.m}">${date(yr.heavy.m, 'm')}</button></dd></div>` : ''}`
      : html`<div><dt>Transactions</dt><dd>${of.length}</dd></div>${usual ? html`<div><dt>Usual month</dt><dd>${round(usual)}</dd></div>` : of.length > 1 ? html`<div><dt>Each, on average</dt><dd>${cash(total / of.length)}</dd></div>` : ''}`;
    return html`<div class="a-sum"><p class="a-figure ${total >= 1e6 ? 'a-big' : ''}">${cash(total)}</p><p class="a-words">${words}</p></div><dl class="a-facts ${yr ? 'four' : ''}">${facts}</dl>${ui.cat && !asking() ? newsLink(ui.cat, 'link a-news') : ''}${rail(a, now)}`;
  }
  function rail(a, now) {
    const ms = S.months(); if (ms.length < 2) return '';
    const by = {}; a.mine.forEach(t => { const n = a.adds(t); if (n) { const k = S.monthOf(t.date); by[k] = (by[k] || 0) + n; } });
    const max = Math.max(1, ...ms.map(m => by[m] || 0));
    return html`<div class="rail" role="group" aria-label="Pick a month">${S.years().length > 1 ? html`<button type="button" class="r-all" data-act="when" data-v="" aria-pressed="${String(!a.m)}">All<span class="sr"> months</span></button>` : ''}<span class="r-tip" id="r-tip" aria-hidden="true"></span><div class="r-months" id="rail">${ms.map((m, i) => html`<button type="button" class="${isYear(a.m) && m.startsWith(a.m) ? 'in' : ''}" data-act="when" data-v="${m}" aria-pressed="${String(m === a.m)}" aria-label="${date(m, 'my')}: ${cash(by[m] || 0)}" data-tip="${date(m, 'm')} ${cash(by[m] || 0)}"><span class="r-bar"><i style="height:${((by[m] || 0) / max * 100).toFixed(1)}%"></i></span><span class="r-mo">${m.endsWith('-01') && i ? m.slice(0, 4) : html`${date(m, 'ms')[0]}<span class="r-rest">${date(m, 'ms').replace('.', '').slice(1)}</span>`}</span></button>`)}</div></div>`;
  }
  function cats(a) {
    if (a.kind === 'transfer') return '';
    const by = {}; a.base.forEach(t => { const n = a.adds(t), c = a.kind === 'expense' && S.refundOf(t) || t.category; if (n) by[c] = (by[c] || 0) + n; });
    const rows = Object.entries(by).filter(r => r[1] > .005).sort((x, y) => y[1] - x[1]), all = rows.reduce((s, r) => s + r[1], 0); if (rows.length < 2 && !ui.cat) return '';
    if (ui.cat && !by[ui.cat]) rows.push([ui.cat, 0]);
    return html`<h2 class="sr">Categories</h2><ul class="c-list" id="cats">${rows.map(([c, v]) => html`<li><button type="button" data-act="cat" data-v="${ui.cat === c ? '' : c}" aria-pressed="${String(ui.cat === c)}"><span class="c-nm">${c}</span><small>${!all ? '' : v / all < .005 ? 'under 1%' : Math.round(v / all * 100) + '%'}</small><b>${round(v)}</b>${ui.cat === c ? icon('close') : ''}<span class="c-bar"><i class="${a.kind === 'income' ? 'kept' : S.groupOf(c)}" style="width:${(v / (all || 1) * 100).toFixed(1)}%"></i></span></button></li>`)}</ul>`;
  }

  /* ---------- the statement ---------- */
  function view() {
    /* until a month is picked, show this one as soon as it has something in it */
    if (ui.when == null && S.db.tx.some(t => S.monthOf(t.date) === S.monthOf(S.today()))) ui.when = S.monthOf(S.today());
    if (!S.db.tx.length) { ui.when = null; main.innerHTML = html`<div class="wrap page"><div class="m-nav"><h1><span class="sr">Activity: </span>${date(S.monthOf(S.today()), 'my')}</h1></div><section class="p-start"><h2>Nothing recorded yet.</h2><p>Upload a statement, a receipt or a screenshot, or type your first one.</p><div class="row"><button class="solid" data-act="import">Upload a file</button><button class="quiet" data-act="add">Add a transaction</button><a class="quiet" href="#/start">Show me how</a></div></section></div>`; return; }
    main.innerHTML = html`<div class="wrap page"><div class="a-head" id="a-head"></div>
      <div class="a-grid"><div class="a-side"><section id="a-answer" aria-label="Summary"></section><section id="a-cats" aria-label="Categories"></section></div>
      <section class="panel sheet" aria-label="Transactions"><div class="a-ask"><label class="a-find">${icon('search')}<span class="sr">Search every month</span><input type="search" id="f-q" placeholder="Search" autocomplete="off" enterkeyhint="search" value="${ui.q}"></label>
        <button type="button" class="quiet a-tool" data-act="filters" aria-label="Filter" aria-expanded="${String(!!ui.filt)}" aria-controls="a-filt">${glyph(FUNNEL)}<span>Filter</span></button><button type="button" class="quiet a-tool" data-act="import" aria-label="Upload a file">${icon('upload')}<span>Upload</span></button></div>
        <div id="a-filt"></div><div id="a-tags"></div><div id="list"></div></section></div></div>`;
    $('#f-q').addEventListener('input', e => { ui.q = e.target.value; if (!asking()) ui.only = false; ui.shown = 60; ui.sel = null; redraw(); });
    /* what a month came to, beside its bar, before you pick it */
    const box = $('#a-answer'), tip = e => { const b = e.target.closest?.('.r-months button'), t = $('#r-tip'); if (!t) return; if (!b || e.pointerType === 'touch' || e.type === 'focusin' && !b.matches(':focus-visible')) { t.classList.remove('on'); return; }
      t.textContent = b.dataset.tip; t.classList.add('on'); const r = b.getBoundingClientRect(), p = t.offsetParent.getBoundingClientRect(), w = t.offsetWidth / 2; t.style.left = Math.max(w, Math.min(p.width - w, r.left + r.width / 2 - p.left)) + 'px'; };
    box.addEventListener('pointerover', tip); box.addEventListener('focusin', tip);
    for (const k of ['pointerleave', 'focusout']) box.addEventListener(k, () => $('#r-tip')?.classList.remove('on'));
    redraw();
  }
  function redraw() {
    const old = ctx.before(), a = ask(), slid = $('#cats')?.scrollLeft || 0, rx = $('#rail')?.scrollLeft;
    $('#a-head').innerHTML = head(a); $('#a-answer').innerHTML = answer(a); $('#a-cats').innerHTML = cats(a);
    const row = $('#cats'), dark = row?.querySelector('[aria-pressed=true]'); if (row) row.scrollLeft = slid;
    if (dark && row.scrollWidth > row.clientWidth && (dark.offsetLeft < row.scrollLeft || dark.offsetLeft + dark.offsetWidth > row.scrollLeft + row.clientWidth)) row.scrollLeft = dark.offsetLeft - 14;
    const r = $('#rail'); if (r) { const on = r.querySelector('[aria-pressed=true]') || [...r.querySelectorAll('.in')].pop(); r.scrollLeft = rx ?? r.scrollWidth; if (on && (on.offsetLeft < r.scrollLeft || on.offsetLeft + on.offsetWidth > r.scrollLeft + r.clientWidth)) r.scrollLeft = on.offsetLeft - r.clientWidth / 2 + on.offsetWidth / 2; }
    filters(); tags(a); list(a); ctx.slide(); ctx.after(old);
  }
  const choice = (act, items, now) => items.map(([v, l]) => html`<button type="button" class="pick-one" data-act="${act}" data-v="${v}" aria-pressed="${String(v === now)}">${l}</button>`);
  function filters() {
    $('#a-filt').innerHTML = ui.filt ? html`<div class="a-filt"><div role="group" aria-label="Kind">${choice('way', WAYS, ui.way)}</div>${S.db.accounts.length > 1 ? html`<div role="group" aria-label="Account">${choice('acct', [['', 'Every account'], ...S.db.accounts.map(a => [a.id, a.name])], ui.acct)}</div>` : ''}</div>` : '';
    $('[data-act=filters]').setAttribute('aria-expanded', String(!!ui.filt));
  }
  function tags(a) {
    const on = [ui.cat && ['cat', ui.cat], ui.way && ['way', WAYS.find(w => w[0] === ui.way)[1]], ui.acct && ['acct', S.accountName(ui.acct)]].filter(Boolean);
    const n = a.counted.length, count = asking() && !a.m ? `${n} found in all months` : `${n} ${n === 1 ? 'transaction' : 'transactions'}`;
    $('#a-tags').innerHTML = html`<div class="a-tags ${!narrowed() ? 'sr' : ui.cat && on.length === 1 && !asking() ? 'just-cat' : ''}"><span role="status">${count}</span>${on.map(([k, l]) => html`<button type="button" class="tag" data-act="${k}" data-v=""><span class="sr">Stop filtering by </span>${l}${icon('close')}</button>`)}${asking() && ui.when ? html`<button type="button" class="link" data-act="only">${ui.only ? 'Search every month' : `Only ${isYear(ui.when) ? ui.when : monthName(ui.when)}`}</button>` : ''}${on.length > 1 || on.length && asking() ? html`<button type="button" class="link" data-act="clearfilters">Clear</button>` : ''}</div>`;
  }

  function list(a = ask()) {
    const hit = a.list, t0 = S.today(), y = S.addDays(t0, -1), months = new Map();
    hit.slice(0, ui.shown).forEach(t => { const m = S.monthOf(t.date); if (!months.has(m)) months.set(m, new Map()); const d = months.get(m); if (!d.has(t.date)) d.set(t.date, []); d.get(t.date).push(t); });
    const day = ([d, tx]) => html`<section class="day d-day"><h3 class="gut"><span class="sr">${d === t0 ? 'Today, ' : d === y ? 'Yesterday, ' : ''}${date(d, 'wd')}</span><b aria-hidden="true">${+d.slice(8)}</b><small aria-hidden="true">${d === t0 ? 'Today' : new Intl.DateTimeFormat('en-CA', { weekday: 'short' }).format(S.day(d)).replace('.', '')}</small></h3><ul>${tx.map(row)}</ul></section>`;
    const name = m => { const l = a.counted.filter(t => S.monthOf(t.date) === m && (t.type === a.kind || a.adds(t)) && done(t)); return html`<h2 class="d-month"><span>${date(m, 'my')}</span><span>${l.length ? cash(a.sum(l)) : ''}</span></h2>`; };
    $('#list').innerHTML = html`${hit.length ? '' : html`<div class="d-none"><p>${narrowed() ? 'Nothing matches.' : `Nothing recorded in ${isYear(a.m) ? a.m : date(a.m, 'my')}.`}</p>${narrowed() ? html`<button type="button" class="quiet" data-act="clearfilters">Clear search and filters</button>` : html`<button type="button" class="quiet" data-act="add">Add a transaction</button>`}</div>`}
      ${[...months].map(([m, days]) => html`${a.m && !isYear(a.m) ? '' : name(m)}${[...days].map(day)}`)}
      ${a.m === S.monthOf(t0) && !narrowed() && after(a.m) ? html`<button type="button" class="quiet d-more" data-act="when" data-v="${after(a.m)}">Set for ${date(after(a.m), 'my')}${icon('next')}</button>` : ''}
      ${hit.length > ui.shown ? html`<button type="button" class="quiet d-more" data-act="more">Show ${Math.min(100, hit.length - ui.shown)} more</button>` : ''}`;
    opened = null;
  }
  const sameDay = t => { const l = S.earnedOrSpent(S.db.tx).filter(x => x.date === t.date && x.type !== 'transfer' && x.type !== 'adjust'), net = l.reduce((s, x) => s + (x.type === 'income' ? x.amount : -x.amount), 0); return l.length > 1 && money(t) ? ` The day came to ${signed(net)}.` : ''; };
  const money = t => t.type === 'income' || t.type === 'expense';
  const forTrade = t => money(t) && S.tradeEntries().has(t.id) ? 'Trade money, not counted' : ''; // the list stays whole; the figures leave it out
  const under = t => `${forTrade(t) || where(t)}${t.date > S.today() ? '. Not counted yet' : ''}${t.notes ? `. ${t.notes}` : ''}`;
  const opening = t => `${date(t.date, t.date.slice(0, 4) === thisYear() ? 'md' : 'mdy')}, ${t.type === 'income' ? 'into' : 'from'} ${S.accountName(t.account)}`; // open, the category has its own line below
  const row = t => { const [i, g] = look(t), on = t.id === ui.sel; return html`<li class="${on ? 't-open' : ''}"><button type="button" class="t-row" data-act="pick" data-id="${t.id}" aria-expanded="${String(on)}">${badge(i, g)}<span class="t-d">${t.desc}<small>${on && money(t) ? `${opening(t)}${forTrade(t) && `. ${forTrade(t)}`}` : under(t)}</small></span><span class="t-acct">${t.type === 'transfer' ? '' : S.accountName(t.account)}</span><b class="${t.type === 'income' ? 'up' : t.type === 'transfer' ? 'mute' : ''}">${sum(t)}</b>${chev}</button>${on ? detail(t) : ''}</li>`; };

  /* ---------- one transaction, opened in place ---------- */
  /* every category, the ones used most first, so a change is never more than three taps from the list */
  function choices(t) {
    const all = t.type === 'income' ? S.INCOME_CATS : S.SPEND_CATS, n = {}; S.db.tx.forEach(x => { if (x.type === t.type) n[x.category] = (n[x.category] || 0) + 1; });
    return (all.includes(t.category) ? [...all] : [...all, t.category]).sort((a, b) => (n[b] || 0) - (n[a] || 0));
  }
  function detail(t) {
    const [, g] = look(t), same = S.sameMerchant(t), counts = money(t), picking = counts && ui.allcats === t.id, others = counts ? S.db.tx.filter(x => x.type === t.type && x.id !== t.id && x.category !== t.category && S.merchant(x.desc) === S.merchant(t.desc)) : [];
    const ms = Array.from({ length: 6 }, (_, k) => S.shiftMonth(S.monthOf(S.today()), k - 5)), v = ms.map(m => S.total(same.list.filter(x => S.monthOf(x.date) === m))), max = Math.max(1, ...v), often = counts && same.list.length > 1, trend = often && v.filter(Boolean).length > 2;
    const past = `${often ? `${same.list.length} times in the past year, ${cash(same.total)} in total and ${cash(same.avg)} on average.` : counts ? '' : `${date(t.date, 'wd')}, ${t.date.slice(0, 4)}.`}${t.date > S.today() ? ` It counts from ${date(t.date)}.` : ''}${sameDay(t)}`.trim();
    return html`<div class="t-more ${opened === t.id ? 'unfold' : ''} ${trend ? 't-trend' : ''}" data-tx="${t.id}">
      ${counts ? html`<button type="button" class="t-cat" data-act="allcats" data-id="${t.id}" aria-expanded="${String(picking)}"><span class="sr">Category: </span><span>${t.category}</span><span>${picking ? 'Cancel' : 'Change'}</span></button>` : ''}
      ${picking ? html`<div class="t-cats" role="group" aria-label="Category">${choices(t).map(c => html`<button type="button" class="pick-one" data-act="setcat" data-id="${t.id}" data-v="${c}" aria-pressed="${String(c === t.category)}">${icon(t.type === 'income' ? 'income' : c === 'Other' || !S.SPEND_CATS.includes(c) ? 'Other' : c)}${c === 'Refunds' ? 'Refund or paid back' : c}</button>`)}</div>` : html`${t.type === 'income' && t.category === 'Refunds' ? html`<label class="t-for"><span>For</span><select data-txfor="${t.id}"><option value="">Nothing in particular</option>${S.SPEND_CATS.filter(c => c !== 'Investing').map(c => html`<option ${c === t.of ? 'selected' : ''}>${c}</option>`)}</select></label>` : ''}
      ${others.length ? html`<button type="button" class="link t-same" data-act="samecat" data-id="${t.id}">Use ${t.category} for ${others.length === 1 ? 'the other one' : `all ${others.length} others`} like this</button>` : ''}
      ${t.type === 'adjust' ? html`<p class="t-past">You corrected this balance to match your bank.</p>` : html`<label class="t-note"><span class="sr">Note</span><input data-txnote="${t.id}" value="${t.notes || ''}" maxlength="200" placeholder="Add a note"></label>`}
      ${past ? html`<p class="t-past">${past}</p>` : ''}
      <div class="t-acts">${t.type === 'adjust' ? '' : html`<button type="button" class="quiet" data-act="edit" data-id="${t.id}">${icon('edit')}Edit</button><button type="button" class="quiet" data-act="again" data-id="${t.id}">${icon('plus')}Add again</button>${counts && !S.recurring().some(b => S.merchant(b.desc) === S.merchant(t.desc)) ? html`<button type="button" class="quiet" data-act="tobill" data-id="${t.id}">${icon('again')}${t.type === 'income' ? 'Make it my pay' : 'Make it a bill'}</button>` : ''}`}<button type="button" class="quiet danger" data-act="droptx" data-id="${t.id}">${icon('trash')}Delete</button></div>
      ${trend ? html`<div class="t-mini" role="img" aria-label="Last six months: ${ms.map((m, k) => `${date(m, 'm')} ${round(v[k])}`).join(', ')}">${ms.map((m, k) => html`<span><em>${v[k] ? round(v[k]) : ''}</em><i class="${g}" style="height:${(v[k] / max * 40).toFixed(0)}px"></i>${date(m, 'ms').replace('.', '')}</span>`)}</div>` : ''}`}</div>`;
  }
  const rowOf = id => `.t-row[data-id="${CSS.escape(id)}"]`, focus = sel => $(sel)?.focus({ preventScroll: true });

  /* ---------- a year side by side ---------- */
  function year() {
    if (!S.db.tx.length) { main.innerHTML = html`<div class="wrap page"><a class="crumb" href="#/activity">${icon('back')}Activity</a><h1>Compare months</h1><section class="panel blank"><h2>Nothing here yet</h2><p>Upload a statement, a receipt or a screenshot, or type your first one, and each month lines up here.</p><div class="row"><button class="solid" data-act="import">Upload a file</button><button class="quiet" data-act="add">Add a transaction</button></div></section></div>`; return; }
    const end = S.monthOf(S.today()), ms = Array.from({ length: 12 }, (_, i) => S.shiftMonth(end, i - 11)), f = ms.map(S.monthFigures), cats = S.SPEND_CATS.filter(c => f.some(x => x.cats[c])), used = Math.max(1, f.filter(x => x.income || x.spent || x.invested).length), avg = c => f.reduce((s, x) => s + (x.cats[c] || 0), 0) / used;
    const max = Math.max(1, ...cats.filter(c => c !== 'Housing').flatMap(c => f.map(x => x.cats[c] || 0))), inn = f.reduce((s, x) => s + x.income, 0), kept = f.reduce((s, x) => s + x.left, 0), inv = f.reduce((s, x) => s + x.invested, 0), cat = cats.includes(ui.yearcat) ? ui.yearcat : '', v = f.map(x => x.cats[cat] || 0), top = Math.max(1, ...v), k = n => n >= 1e4 ? Math.round(n / 1e3) + 'k' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : Math.round(n);
    const heat = n => `--k:${Math.min(1, n / max).toFixed(3)}`, put = kept + inv;
    main.innerHTML = html`<div class="wrap page"><a class="crumb" href="#/activity">${icon('back')}Activity</a><div class="y-top"><h1>Compare months</h1><p class="y-say">${!inn ? 'No income is recorded in the last twelve months.' : kept >= 0 ? inv > 0 ? html`You saved <b>${round(kept)}</b> and put <b>${round(inv)}</b> into investments, together ${pct(put / inn * 100, false)} of what you earned.` : html`You saved <b>${round(kept)}</b>, which is ${pct(put / inn * 100, false)} of what you earned.` : put >= 0 ? html`You put <b>${round(inv)}</b> into investments, ${round(-kept)} more than you had left over.` : html`You spent <b>${round(-put)}</b> more than you earned.`}</p></div>
      <section class="panel sheet y-chart" id="y-chart"><div class="head"><h2>${cat || 'Money in and out'}</h2>${cat ? html`<button type="button" class="link" data-act="yearcat" data-v="">Back to in and out</button>` : html`<div class="legend"><span><i style="background:${css('--action')}"></i>In</span><span><i style="background:${css('--g-kept')}"></i>Out, with investing</span></div>`}</div>
        ${cat ? html`<p class="y-avg">${S.typical(cat) ? `${round(S.typical(cat))} in a usual month, from your last three full months. ` : ''}The most was ${round(top)} in ${date(ms[v.indexOf(top)] || end, 'm')}.</p><div class="y-bars">${ms.map((m, i) => html`<a href="#/activity?cat=${encodeURIComponent(cat)}&when=${m}" aria-label="${date(m, 'my')}: ${cash(v[i])}"><span class="y-b"><em>${v[i] ? k(v[i]) : ''}</em><i class="${S.groupOf(cat)}" style="height:${(v[i] / top * 100).toFixed(1)}%"></i></span><span>${date(m, 'ms').replace('.', '')}</span></a>`)}</div>` : html`<div id="cols"></div>`}</section>
      ${cats.length ? html`<section class="panel sheet"><h2>Every category</h2><p class="y-hint">Averages are across the whole year. Pick a category to see it month by month.</p>
        <ul class="y-list"><li class="y-ms" aria-hidden="true">${ms.map(m => html`<span>${date(m, 'ms')[0]}</span>`)}</li>${cats.map(c => html`<li><button type="button" data-act="yearcat" data-v="${c}" aria-pressed="${String(c === cat)}"><span>${c}</span><b>${round(avg(c))}<small> a month</small></b><span class="y-cells" aria-hidden="true">${f.map(x => html`<i style="${heat(x.cats[c] || 0)}"></i>`)}</span></button></li>`)}<li class="y-left"><span>Left over</span><b>${round(kept / used)}<small> a month</small></b></li></ul>
        <div class="scroll y-table" tabindex="0" role="region" aria-label="Spending by category and month"><table class="heat"><thead><tr><th>Category</th>${ms.map(m => html`<th class="n">${date(m, 'ms')}</th>`)}<th class="n">Average</th></tr></thead><tbody>
        ${cats.map(c => html`<tr><th scope="row"><button type="button" data-act="yearcat" data-v="${c}" aria-pressed="${String(c === cat)}">${c}</button></th>${ms.map((m, i) => { const n = f[i].cats[c] || 0; return html`<td class="n" style="${heat(n)}">${n ? html`<a href="#/activity?cat=${encodeURIComponent(c)}&when=${m}">${Math.round(n).toLocaleString('en-CA')}</a>` : ''}</td>`; })}<td class="n avg">${round(avg(c))}</td></tr>`)}
        <tr class="tot"><th scope="row">Left over</th>${f.map((x, i) => html`<td class="n">${ms[i] < S.months()[0] ? '' : Math.round(x.left).toLocaleString('en-CA').replace('-', '−')}</td>`)}<td class="n avg">${round(kept / used)}</td></tr></tbody></table></div></section>` : ''}</div>`;
    if ($('#cols')) columns($('#cols'), { rows: ms.map((m, i) => ({ name: date(m, 'ms'), full: date(m, 'my'), v: [f[i].income, f[i].spent + f[i].invested] })), names: ['in', 'out'], colors: [css('--action'), css('--g-kept')], height: phone() ? 200 : 250, label: 'Money in and out by month' });
  }

  const reset = () => { ui.shown = 60; ui.sel = ui.allcats = null; ui.kept = null; };
  const act = {
    /* Year opens the year of the month on screen; Month goes back to it, or to the last one in the year being looked at */
    aspan: b => { const y = (ui.when || S.today()).slice(0, 4); if (b.dataset.v === 'year') { if (ui.when && !isYear(ui.when)) ui.month = ui.when; period(ui, y); } else if (isYear(ui.when) || !ui.when) period(ui, monthIn(ui, y)); ui.only = !!asking(); reset(); redraw(); focus(`[data-act=aspan][data-v=${b.dataset.v}]`); },
    when: b => { const step = b.classList.contains('m-prev') ? '.m-prev' : b.classList.contains('m-next') ? '.m-next' : ''; const was = ui.when; period(ui, b.dataset.v); ui.only = !!(asking() && ui.when); reset(); redraw(); ctx.shift(was && ui.when && was.length === ui.when.length ? (ui.when > was ? 1 : ui.when < was ? -1 : 0) : 0); const to = step && $(step); to && !to.disabled ? to.focus({ preventScroll: true }) : b.classList.contains('a-all') ? focus('.a-all') : focus(`.rail [data-v="${ui.when}"]`); },
    only: () => { ui.only = !ui.only; reset(); redraw(); focus('[data-act=only]'); },
    filters: () => { ui.filt = !ui.filt; filters(); },
    way: b => { ui.way = b.dataset.v; ui.cat = ''; reset(); redraw(); focus(b.classList.contains('pick-one') ? `.a-filt [data-act=way][data-v="${ui.way}"]` : '.a-facts .link'); },
    acct: b => { ui.acct = b.dataset.v; reset(); redraw(); focus(`.a-filt [data-act=acct][data-v="${ui.acct}"]`); },
    cat: b => { const c = b.dataset.v || ui.cat; ui.cat = b.dataset.v; reset(); redraw(); focus(`#cats [data-v="${CSS.escape(ui.cat === c ? '' : c)}"]`); },
    clearfilters: () => { ui.q = ui.cat = ui.acct = ui.way = ''; ui.only = false; reset(); view(); focus('#f-q'); },
    more: () => { const n = ui.shown; ui.shown += 100; list(); focus(`#list .t-row[data-id="${CSS.escape(ask().list[n]?.id || '')}"]`); },
    pick: b => { const id = b.dataset.id; opened = ui.sel === id ? null : id; ui.sel = opened; ui.allcats = null; steady(rowOf(id), () => fold(main, () => list())); focus(rowOf(id)); if (opened !== null || ui.sel) fit('.t-open'); },
    allcats: b => { ui.allcats = ui.allcats === b.dataset.id ? null : b.dataset.id; steady(rowOf(ui.sel), () => list()); focus('.t-cat'); if (ui.allcats) fit('.t-open'); },
    setcat: b => { const t = S.db.tx.find(x => x.id === b.dataset.id), was = t?.category, of = t?.of, to = b.dataset.v; if (!t || to === was) return; ui.allcats = null; const put = c => { t.category = c; if (c === 'Refunds') t.of = of || S.refundFor(t.desc) || undefined; else delete t.of; S.learn(t); }; hold(t.id); put(to); steady(rowOf(t.id), () => ctx.commit(`Moved to ${to}`, () => { put(was); ctx.commit(); })); focus('.t-cat'); },
    tobill: b => { const { type, desc, amount, category, account, date: on } = S.db.tx.find(x => x.id === b.dataset.id), every = type === 'income' ? 'biweekly' : 'monthly'; ctx.billDialog(null, { type, desc, amount, category, account, every, next: S.upcoming(on, every, S.addDays(on > S.today() ? on : S.today(), 1)) }); },
    again: b => { const { id, notes, ...t } = S.db.tx.find(x => x.id === b.dataset.id); ctx.txDialog({ ...t, notes: '', date: S.today() }, true); },
    droptx: b => { const l = ask().list, i = l.findIndex(t => t.id === b.dataset.id), near = l[i + 1] || l[i - 1]; ui.sel = null; ctx.remove(b.dataset.id); if (near) focus(rowOf(near.id)); },
    samecat: b => { const t = S.db.tx.find(x => x.id === b.dataset.id), k = S.merchant(t.desc), was = S.db.tx.filter(x => x.type === t.type && S.merchant(x.desc) === k && x.category !== t.category).map(x => [x, x.category]); was.forEach(([x]) => { x.category = t.category; }); steady(rowOf(t.id), () => ctx.commit(`Moved ${was.length} to ${t.category}`, () => { was.forEach(([x, c]) => { x.category = c; }); ctx.commit(); })); focus(rowOf(t.id)); },
    yearcat: b => { ui.yearcat = b.dataset.v; ctx.keep(); ctx.grown('#y-chart'); const c = $('#y-chart'), top = c.getBoundingClientRect().top; if (top < 60) scrollTo({ top: scrollY + top - 130, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  };
  /* a note saves when you leave the box. The page is not redrawn, so whatever you clicked next still works */
  function change(e) {
    const c = e.target.dataset, t = S.db.tx.find(x => x.id === (c.txcat || c.txnote || c.txfor)); if (!t) return;
    if (c.txfor) { const was = t.of, to = e.target.value, put = v => { if (v) t.of = v; else delete t.of; }; hold(t.id); put(to); steady(rowOf(t.id), () => ctx.commit(to ? `Taken off ${to}` : 'Counted as money in', () => { put(was); ctx.commit(); })); return focus(`[data-txfor="${CSS.escape(t.id)}"]`); }
    if (c.txcat) { hold(t.id); t.category = e.target.value; S.learn(t); ctx.commit(`Moved to ${t.category}`); return; }
    const was = t.notes || '', now = e.target.value.trim(); if (was === now) return;
    t.notes = now; S.save(); const small = $(`${rowOf(t.id)} .t-d small`); if (small && !money(t)) small.textContent = under(t);
    ctx.toast(now ? 'Note saved' : 'Note removed', () => { t.notes = was; ctx.commit(); });
  }
  return { view: () => held(main, view), year, act, change };
}
