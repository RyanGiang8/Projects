/* News: a daily briefing beside the person's own figures, and sections to read on by.
   A headline opens a preview here in the app; the story itself is read at the newsroom that wrote it.
   Every story keeps its source, its age and its link. Nothing here explains or advises: key points are the article's own sentences. */
import * as S from './store.js';
import { html, raw, $, cash, round, signed, pct, tone, date, icon, ghost, tell } from './ui.js';

/* ---------- sections ---------- */
export const TOPICS = { technology: ['Technology', 'Technology'], financials: ['Banks and finance', 'Financial Services'], energy: ['Energy', 'Energy'], materials: ['Mining and materials', 'Basic Materials'], industrials: ['Industrials and transport', 'Industrials'], consumer: ['Retail and consumer', 'Consumer Cyclical', 'Consumer Defensive'], healthcare: ['Health care', 'Healthcare'], realestate: ['Real estate', 'Real Estate'], utilities: ['Utilities', 'Utilities'], communications: ['Media and telecom', 'Communication Services'], crypto: ['Crypto', 'Crypto'] };
export const topicOf = sector => Object.keys(TOPICS).find(k => TOPICS[k].slice(1).includes(sector));
const BROAD = { canada: 'Canadian business', business: 'US business', markets: 'Markets', economy: 'Economy and rates' }, broad = () => Object.entries(BROAD).filter(([k]) => k !== (S.region() === 'us' ? 'canada' : S.region() === 'ca' ? 'business' : ''));
/* whose prices, rates and dates these are. Someone in both sees the figures of the country they count in and the dates of each */
const usa = () => S.region() === 'us' || S.region() === 'both' && S.home() === 'USD', land = () => usa() ? 'the US' : 'Canada';
/* everyday money: what it is called, the categories it goes with, the national figure for each, and the dates that touch it */
const MONEY = {
  housing: { name: 'Housing', core: /\b(rents?|renters?|tenants?|landlords?|mortgages?|housing|homes?)\b/i, cats: { Housing: 'rent' }, figures: ['rent', 'mortgage', 'rate'], kinds: ['rate', 'housing'] },
  groceries: { name: 'Groceries', core: /\b(food|grocer(y|ies|s)?)\b/i, cats: { Groceries: 'food', 'Food & Dining': 'dining' }, figures: ['food', 'dining', 'inflation'], kinds: ['prices'] },
  bills: { name: 'Bills', core: /\b(hydro|electricity|internet|wireless|phone|insurance|bills?)\b/i, cats: { Utilities: '', Insurance: '', Subscriptions: '' }, figures: ['inflation'], kinds: ['prices'] },
  driving: { name: 'Driving', core: /\b(gas prices?|gasoline|fuel|insurance|fares?)\b/i, cats: { Transportation: 'gas' }, figures: ['gas'], kinds: ['prices'] },
  work: { name: 'Work and pay', core: /\b(wages?|salar(y|ies)|jobs?|hiring|pay)\b/i, cats: {}, figures: ['jobs'], kinds: ['jobs'] },
  saving: { name: 'Saving', core: /\b(savings?|gics?|tfsas?|rrsps?|fhsas?|interest|cpp|401|roth|iras?|social security|retire\w*)\b/i, cats: { Investing: '' }, figures: ['rate', 'inflation'], kinds: ['rate'] },
  taxes: { name: 'Taxes', core: /\b(tax|taxes|cra|irs)\b/i, cats: {}, figures: [], kinds: [] }
};
/* one section covers several kinds of bill, so beside each a story has to be about that kind */
const KIND = { Utilities: /\b(hydro|electricity|power (bills?|rates?)|natural gas|heating|water (bills?|rates?)|utilit(y|ies)|energy (bills?|costs?))\b/i, Insurance: /\binsur(ance|ers?)\b/i, Subscriptions: /\b(internet|wireless|phone|cell|streaming|netflix|subscriptions?|crtc|rogers|bell|telus)\b/i };
/* the section that goes with a category, or nothing */
export const topicFor = cat => Object.keys(MONEY).find(k => cat in MONEY[k].cats) || (S.INCOME_CATS.includes(cat) ? 'work' : '');
/* the way from a category to its news, wherever a category is on screen */
export const newsLink = (cat, cls) => { const k = topicFor(cat); return k ? html`<a class="${cls}" href="#/news/topic/${k}">News on ${MONEY[k].name.toLowerCase()}</a>` : ''; };
export const topicName = k => [MONEY, BROAD, TOPICS].some(l => Object.hasOwn(l, k)) ? MONEY[k]?.name || BROAD[k] || TOPICS[k][0] : '';

/* ---------- words ---------- */
/* named as it is read: a story credited elsewhere that opens Yahoo's copy says so */
export const sourceOf = i => { let host = ''; try { host = new URL(i.link).hostname; } catch { /* named as credited */ } return /(^|\.)yahoo\.com$/.test(host) && !/yahoo/i.test(i.source) ? `${i.source} on Yahoo Finance` : i.source; };
export const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 2 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : date(t); };
/* a headline is shown with proper quotation marks. What is stored, linked and matched keeps the original */
export const curly = t => String(t ?? '').replace(/(^|[\s([{\u2014\u2013-])"/g, '$1\u201c').replace(/"/g, '\u201d').replace(/(^|[\s([{\u2014\u2013\u201c-])'(?=\d\ds?\b(?![^']*'))/g, '$1\u2019').replace(/(^|[\s([{\u2014\u2013\u201c-])'/g, '$1\u2018').replace(/'/g, '\u2019');
/* told: reported, so it may lead or stand beside someone's own money. Comment, stock picks and press releases never do */
const DAY = 864e5, fresh = (i, days) => Date.now() - i.time < days * DAY, told = i => !i.opinion && (i.kind === 'reporting' || i.kind === 'official');
const keyOf = i => i.title.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 60);
const two = n => n.toLocaleString('en-CA', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const inYear = f => /in a year/.test(f.unit), when = d => date(d, d.length === 7 ? 'ms' : 'md');
const amount = (f, v) => inYear(f) ? (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(v).toFixed(1) + '%' : f.unit === '%' ? v.toFixed(f.id === 'rate' || f.id === 'mortgage' ? 2 : 1) + '%' : f.unit === '\u00a2/L' ? two(v) + '\u00a2 a litre' : f.unit === '$/gal' ? '$' + v.toFixed(2) + ' a gallon' : two(v) + ' ' + f.unit;

export default function makeNews(ctx) {
  const { ui, main, api, listed, short, link } = ctx;

  /* ---------- the feed ---------- */
  /* an answer is kept for five minutes, and a question already on its way is not asked twice */
  const cache = new Map(), pause = ms => new Promise(r => setTimeout(r, ms));
  function ask(op, params = {}) {
    const k = op + JSON.stringify(params), hit = cache.get(k); if (hit && Date.now() - hit.at < 3e5) return hit.p;
    const at = S.region(), figs = usa() ? { where: 'us' } : {}, e = { at: Date.now(), p: op === 'news' && !params.symbols ? api(op, at === 'ca' ? params : { ...params, where: at }) : op === 'figures' ? api(op, figs) : op === 'dates' ? at === 'both' ? Promise.all([api(op), api(op, { where: 'us' })]).then(l => ({ dates: l.flatMap(x => x.dates || []).sort((a, b) => a.date < b.date ? -1 : 1) })) : api(op, figs) : api(op, params) }; cache.set(k, e);
    e.p.then(d => { e.d = d; }, () => { if (cache.get(k) === e) cache.delete(k); }); return e.p;
  }
  const known = new Map(), inTopic = new Map(); // every story that has come in, by its link, and the everyday sections it came with
  /* the last headlines that came in stay on this device. If the sources are slow or silent they are shown, with the time they are from */
  const SHELF = 'mb_news'; let from = 0;
  const shelf = () => { try { return JSON.parse(localStorage.getItem(SHELF)) || {}; } catch { return {}; } };
  const shelve = (k, d) => { if (!d.items?.length) return; const all = { ...shelf(), [k]: { at: d.at, items: d.items.slice(0, 40) } }, keep = Object.entries(all).filter(([, x]) => Date.now() - x.at < 3 * DAY).sort((a, b) => b[1].at - a[1].at).slice(0, 14); try { localStorage.setItem(SHELF, JSON.stringify(Object.fromEntries(keep))); } catch { try { localStorage.removeItem(SHELF); } catch { /* nothing is kept */ } } };
  const forget = () => { try { localStorage.removeItem(SHELF); } catch { /* nothing was kept */ } };
  function headlines(params) {
    const k = JSON.stringify(params), had = shelf()[k], old = had && Date.now() - had.at < 3 * DAY ? had : null;
    const now = ask('news', params).catch(e => { if (!navigator.onLine) throw e; return pause(900).then(() => ask('news', params)); }); // one more try
    now.then(d => { shelve(k, d); if (Date.now() - d.at > 6e5) setTimeout(() => { cache.delete('news' + k); ask('news', params).then(x => shelve(k, x)).catch(() => {}); }, 4000); }, () => {}); // handed over from store: the newer page is fetched for next time
    let done = false; now.then(() => { done = true; }, () => {}); const stored = () => { if (!done) { from = old.at; note_(); } return old; };
    return old ? Promise.race([now.then(d => d.items?.length ? d : old, stored), pause(4000).then(stored)]) : now;
  }
  const note_ = () => { const page = $('.n-page'); if (!page || !from || $('.n-old', page)) return; const p = document.createElement('p'); p.className = 'n-old'; p.setAttribute('role', 'status'); p.innerHTML = html`Headlines from ${S.iso(new Date(from)) === S.today() ? date(from, 't') : date(from)}, because the sources are slow to answer. <button type="button" class="link" data-act="reload">Try again</button>`; ($('.n-bar', page) || page.firstElementChild).after(p); };
  const get = params => headlines(params).then(d => { const l = d.items || []; l.forEach(i => { known.set(i.link, i); if (Object.hasOwn(MONEY, params.topic || '')) inTopic.set(i.link, [...(inTopic.get(i.link) || []), params.topic]); }); return l; });
  const clear = () => { cache.clear(); from = 0; };
  const quietly = p => p.catch(() => null);

  const about = i => i.about?.[0] || '';

  /* ---------- a story ---------- */
  const seen = new Set(); // opened during this visit
  /* a quote mark that opens a headline hangs outside the margin */
  const hangs = t => ({ '\u201c': 'hang', '\u2018': 'hang one' })[curly(t)[0]] || '';
  const link_ = (i, cls) => { known.set(i.link, i); return html`<a class="t ${cls || ''} ${hangs(i.title)} ${seen.has(i.link) ? 'seen' : ''}" href="${web(i.link)}" target="_blank" rel="noopener noreferrer" aria-haspopup="dialog">${curly(i.title)}</a>`; };
  const move = (s, p = S.quote(s)?.changePct) => html`<span class="${tone(p)}" data-day="${s}">${pct(p)}</span>`;
  const by = (i, extra = '') => html`<p class="by"><b>${sourceOf(i)}</b> <time datetime="${new Date(i.time).toISOString()}">${ago(i.time)}</time>${i.also?.length ? html` <span>Also in ${i.also.slice(0, 2).join(' and ')}</span>` : ''}${extra}</p>`;
  const tag = i => i.opinion ? html` <span class="tagk">Opinion</span>` : i.kind === 'official' ? html` <span class="tagk">Official</span>` : i.kind === 'picks' ? html` <span class="tagk">Stock pick</span>` : i.kind === 'release' ? html` <span class="tagk">Press release</span>` : '';
  const keepIt = i => { const kept = S.db.saved.some(s => s.link === i.link); return html`<button type="button" class="icon save" data-act="savestory" data-v="${i.link}" aria-pressed="${String(kept)}" aria-label="${kept ? 'Remove from saved' : 'Save for later'}">${icon('save')}</button>`; };
  function story(i, plain, first) {
    return html`<li class="story ${first ? 'first' : ''}"><div>${link_(i)}${i.dek && !plain ? html`<p>${curly(i.dek)}</p>` : ''}${by(i, html`${tag(i)}${plain ? '' : (i.about || []).map(t => html` <a class="tick" href="${link(t)}">${short(t)} ${move(t)}</a>`)}`)}</div>${keepIt(i)}</li>`;
  }

  /* ---------- the person's own side ---------- */
  const heldNow = () => S.valued().rows.filter(r => listed(r.h.symbol));
  /* what they spent, per everyday section: the month so far, or last month while this one is still empty */
  function mine() {
    const now = S.monthOf(S.today()), figures = m => S.monthFigures(m), has = f => Object.keys(f.cats).some(c => c !== 'Investing' && topicFor(c));
    let m = now, f = figures(now); if (!has(f)) { m = S.shiftMonth(now, -1); f = figures(m); }
    const rows = Object.entries(MONEY).filter(([k]) => k !== 'saving').map(([k, x]) => { const [cat, spent] = Object.entries(f.cats).filter(([c]) => c in x.cats).sort((a, b) => b[1] - a[1])[0] || []; return cat && { topic: k, only: KIND[cat], name: cat, value: cash(spent), n: spent, figure: x.cats[cat], href: `#/activity?cat=${encodeURIComponent(cat)}&when=${m}` }; }).filter(Boolean).sort((a, b) => b.n - a.n);
    return { month: m, rows };
  }
  /* a savings goal goes only with a story about savings or interest rates; without one its figure stands beside the rate */
  const goalRow = () => { const g = S.db.goals[0]; return g && { topic: 'saving', name: g.name, value: cash(S.goalPlan(g).saved), note: 'saved so far', figure: 'rate', href: '#/plan/goals', only: /\b(savings?|interest rates?|rate (hikes?|cuts?)|gics?)\b/i }; };

  /* ---------- the bar on every news page ---------- */
  const nav = (l, cls = '') => html`<ul class="${cls}">${l.map(x => html`<li><a href="${x.href}" ${x.on ? raw('aria-current="page"') : ''}><span>${x.name}</span>${x.side || ''}</a></li>`)}</ul>`;
  function sections(at) {
    const v = S.valued(), H = (k, a, name, side) => ({ href: `#/news/${k}${a ? '/' + encodeURIComponent(a) : ''}`, on: at === k + '/' + a, name, side });
    const weight = {}; v.rows.forEach(r => { const t = topicOf(r.h.sector); if (t) weight[t] = (weight[t] || 0) + r.weight; });
    const own = heldNow().map(r => H('holdings', r.h.symbol, short(r.h.symbol), move(r.h.symbol, r.dayPct))), watched = S.db.watch.map(s => H('holdings', s, short(s), move(s)));
    const order = mine().rows.map(r => r.topic), money = Object.keys(MONEY).sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)).map(k => H('topic', k, MONEY[k].name));
    const inds = Object.keys(TOPICS).sort((a, b) => (weight[b] || 0) - (weight[a] || 0)).map(k => H('topic', k, TOPICS[k][0], weight[k] ? html`<span title="Share of your portfolio">${pct(weight[k], false)}</span>` : ''));
    const wide = broad().map(([k, n]) => H('topic', k, n)), all = own.length ? [H('holdings', '', 'All you own')] : [], saved = H('saved', '', 'Saved', S.db.saved.length || '');
    /* the row holds the few read most. A section that is not among them joins it while it is open */
    const row = [{ href: '#/news', name: 'Briefing', on: at === '/' }, ...(own.length ? [{ ...H('holdings', '', 'What you own'), on: at.startsWith('holdings/') }] : []), ...money.slice(0, 3), ...wide, saved];
    if (!row.some(x => x.on)) { const here = [...money, ...inds, ...watched].find(x => x.on); if (here) row.splice(1, 0, { ...here, side: '' }); }
    return { own: [...all, ...own], watched, money, broad: wide, inds, saved, row };
  }
  const glass = icon('search'), day = () => { const [w, d] = date(S.today(), 'wd').split(', '); return d ? html`<span><span class="n-wd">${w}, </span>${d}</span>` : w; }; // a narrow phone has room for the date alone
  function bar(s, where, q = '') {
    const open = !!ui.newsAll, find = !!ui.newsFind || !!q;
    return html`<div class="n-bar ${find ? 'finding' : ''}"><div class="n-where">${where}</div><nav class="n-row" aria-label="News sections">${nav(s.row)}</nav>
      <div class="n-tools"><button type="button" class="icon n-mag" data-act="newsfind" aria-expanded="${String(find)}" aria-controls="news-q" aria-label="Search news">${glass}</button><button type="button" class="quiet n-more" data-act="newsall" aria-expanded="${String(open)}" aria-controls="n-all">Sections</button></div>
      <form id="news-q" role="search"><label class="a-find">${glass}<span class="sr">Search news</span><input type="search" name="q" placeholder="Search news" autocomplete="off" enterkeyhint="search" value="${q}"></label></form></div>
      <nav id="n-all" class="n-all" aria-label="All news sections" ${open ? '' : raw('hidden')}><div><h2>Everyday money</h2>${nav(s.money)}</div>${s.own.length || s.watched.length ? html`<div><h2>${s.own.length ? 'What you own' : 'Watching'}</h2>${nav(s.own.length ? s.own : s.watched)}${s.own.length && s.watched.length ? html`<h2>Watching</h2>${nav(s.watched)}` : ''}</div>` : ''}<div><h2>Markets</h2>${nav(s.broad)}<h2>Yours</h2>${nav([{ href: '#/news', name: 'Briefing', on: s.row[0].on }, s.saved])}</div><div><h2>Industries</h2>${nav(s.inds)}</div></nav>`;
  }
  const wire = () => {
    const row = $('.n-row'), on = $('[aria-current]', row); if (on && row.scrollWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - 14;
    $('#news-q').onsubmit = e => { e.preventDefault(); const q = new FormData(e.target).get('q').trim(); if (q) location.hash = '#/news/search/' + encodeURIComponent(q); };
  };

  /* ---------- national figures and dates ---------- */
  /* where most rows share a source it is named once above them, and only the others name their own. Every row opens its own table */
  const ext = (href, body, cls = '') => html`<a class="${cls}" href="${web(href)}" target="_blank" rel="noopener noreferrer">${body}</a>`;
  const shared = l => { const n = {}; l.forEach(x => { n[x.source] = (n[x.source] || 0) + 1; }); return Object.keys(n).find(k => n[k] > 1 && n[k] * 2 > l.length) || ''; };
  const against = f => f.was == null ? '' : `was ${amount(f, f.was)}`;
  const FULL = { food: 'Grocery prices', dining: 'Restaurant prices', rent: 'Rents', gas: 'Regular gas', inflation: 'Inflation' };
  const nameOf = f => FULL[f.id] || f.name, across = f => nameOf(f) + (/^(food|dining|rent|gas)$/.test(f.id) ? ` across ${land()}` : '');
  function figureList(l) {
    const src = shared(l), group = l.filter(f => f.source === src), month = group.length && group.every(f => f.asOf === group[0].asOf) ? group[0].asOf : '';
    const say = f => [f.source === src ? '' : f.source, f.source === src && f.asOf === month ? '' : f.since ? 'since ' + when(f.since) : when(f.asOf), against(f)].filter(Boolean).join(', ');
    return html`${src ? html`<p class="n-src">${src}${month ? `, ${date(month, month.length === 7 ? 'my' : 'mdy')}` : ''}</p>` : ''}<ul class="n-figs">${l.map(f => html`<li>${ext(f.link, html`<span>${nameOf(f)}<small>${say(f)}</small></span><b>${amount(f, f.value)}${inYear(f) ? html`<small>in a year</small>` : ''}</b>`)}</li>`)}</ul>`;
  }
  function ahead(dates, kinds, own) {
    const t = S.today(), far = S.addDays(t, 45), next = (dates || []).filter(d => d.date >= t && (!kinds || kinds.includes(d.kind))), few = next.filter(d => d.date <= far).slice(0, kinds ? 2 : 3);
    const rate = next.find(d => d.kind === 'rate'); if (rate && !few.includes(rate)) few.splice(kinds ? 1 : 2, 1, rate); // the next rate decision is always there
    const out = few.map(d => ({ d: d.date, name: d.title, note: d.about ? 'for ' + d.about.split(' ')[0] : '', source: d.source, link: d.link }));
    if (own) { const p = S.untilPayday(); out.push(...p.due.filter(b => b.next >= t).slice(0, 3).map(b => ({ d: b.next, name: b.desc, side: cash(b.amount), href: '#/plan/bills' })), ...(p.pay ? [{ d: p.pay.next, name: 'Payday', side: cash(p.pay.amount), href: '#/plan/bills' }] : [])); }
    return out.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  }
  const datesList = l => html`<ul class="n-dates">${l.map(x => html`<li><span class="gut"><b>${+x.d.slice(8)}</b><small>${date(x.d, 'ms')}</small></span>${x.href ? html`<a href="${x.href}"><span>${x.name}</span><b>${x.side}</b></a>` : ext(x.link, html`<span>${x.name}<small>${[x.source, x.note].filter(Boolean).join(', ')}</small></span>`)}</li>`)}</ul>`;

  /* ---------- the briefing ---------- */
  const failed = html`<div class="n-fail"><p>The news sources didn’t answer.</p><button type="button" class="quiet" data-act="reload">Try again</button></div>`;
  /* a headline that tells people what to buy or sell is not briefing material, whoever ran it */
  const pitch = i => /\b(buy|buying|invest in|sell|undervalued|overvalued|bargain|top stocks?|best stocks?|should you|worth it)\b/i.test(i.title);
  /* the newest that speaks to the section's own subject, or failing that the newest. A spending row takes no local story: without a national one it stands on its figure */
  function pickFrom(items, used, days = 7, core, only) {
    const l = (items || []).filter(i => told(i) && !pitch(i) && fresh(i, days) && !used.has(keyOf(i)) && (!only || only.test(i.title)) && !(core && i.place));
    const i = core && l.find(x => x.kind === 'reporting' && core.test(x.title)) || l.find(x => x.kind === 'reporting') || l[0]; if (i) used.add(keyOf(i)); return i;
  }
  /* the feed's own order, but one report on how the markets closed is enough */
  const wrapUp = i => /\b(tsx|s&p|nasdaq|dow|stocks?|equities|wall street|bay street|markets?)\b/i.test(i.title);
  function topOf(items, used) {
    const l = (items || []).filter(i => told(i) && !used.has(keyOf(i))), first = l.find(x => x.dek && x.kind === 'reporting' && fresh(x, 2)) || l[0]; if (!first) return [];
    const out = [first]; for (const i of l) { if (out.length > 3) break; if (i === first || i.kind !== 'reporting' || wrapUp(i) && out.some(wrapUp)) continue; out.push(i); }
    out.forEach(i => used.add(keyOf(i))); return out;
  }
  const rowNews = r => html`<a class="n-on" href="#/news/topic/${r.topic}">More on ${topicName(r.topic).toLowerCase()}</a>`;
  const rowSaid = (r, i) => i ? html`${link_(i)}${by(i, html` ${rowNews(r)}`)}` : rowNews(r);
  const rowFigure = f => f ? html`${ext(f.link, across(f))}<b>${amount(f, f.value)}</b> <small>${[/^(Statistics Canada|Bureau of Labor Statistics)$/.test(f.source) || f.name.startsWith(f.source) ? '' : f.source, inYear(f) ? 'in a year to ' + when(f.asOf) : [f.since ? 'since ' + when(f.since) : when(f.asOf), against(f)].filter(Boolean).join(', ')].filter(Boolean).join(', ')}</small>` : '';
  const bandRow = (r, n) => html`<li data-n="${n}"><div class="n-you">${r.value ? html`<a href="${r.href}">${r.name}</a><b>${r.value}</b>${r.note ? html`<small>${r.note}</small>` : ''}` : html`<span>${r.name}</span>`}</div><div class="n-said n-wait">${ghost.lines(1)}</div><div class="n-canada ${r.figure ? 'n-wait' : ''}"></div></li>`;
  function briefing() {
    const s = sections('/'), me = mine(), rows0 = me.rows.slice(0, 4), goal = goalRow(), known = rows0.length > 0;
    const rows = known ? [...rows0, ...(goal && rows0.length < 5 ? [goal] : [])] : ['housing', 'groceries', 'driving'].map(k => ({ topic: k, name: MONEY[k].name, figure: MONEY[k].figures[0] }));
    const held = heldNow(), here = location.hash, still = () => location.hash === here && $('#n-top');
    main.innerHTML = html`<div class="wrap page n-page n-front">${bar(s, html`<h1><span class="sr">News for </span>${day()}</h1>`)}
      <section id="n-top" class="n-top n-wait" aria-label="Top stories"><div class="n-lead">${ghost.lines(1)}</div><div class="n-next">${ghost.lines(3)}</div></section></div>
      <section class="n-band" id="n-band"><div class="wrap"><h2>${known ? `Your money in ${date(me.month, 'm')}` : 'Everyday money'}</h2><ul>${rows.map(bandRow)}</ul>${known ? '' : html`<p class="n-none">Add what you spend and your own figures sit beside these. <a href="#/start">Get started</a></p>`}</div></section>
      <div class="wrap n-foot"><section id="n-own" ${held.length ? '' : raw('hidden')}><h2><a href="#/news/holdings">What you own${icon('next')}</a></h2><ul class="n-own">${held.slice(0, 3).map(r => html`<li><a class="n-tick" href="${link(r.h.symbol)}"><b>${short(r.h.symbol)}</b>${move(r.h.symbol, r.dayPct)}</a><div>${ghost.lines(1)}</div></li>`)}</ul></section>
        <section id="n-figs"><h2>${usa() ? 'The US' : 'Canada'} in figures</h2>${ghost.lines(3, 'Loading figures')}</section><section id="n-up"><h2>Coming up</h2>${ghost.lines(3, 'Loading dates')}</section></div>`;
    wire();
    /* what is on screen first is asked for first. Every part fills in where it stands as its own answer comes, so a slow one holds up nothing else */
    const used = new Set(), band = $('#n-band'), li = n => $(`[data-n="${n}"]`, band);
    const top = quietly(get({ topic: 'top' })).then(items => {
      if (!still()) return; const l = topOf(items, used), box = $('#n-top'); box.classList.remove('n-wait');
      if (!l.length) { box.innerHTML = items ? html`<p class="empty">No money stories right now.</p>` : failed; return; }
      box.innerHTML = html`<article class="n-lead">${link_(l[0], 'big')}${l[0].dek ? html`<p class="n-dek">${curly(l[0].dek)}</p>` : ''}${by(l[0])}</article>${l.length > 1 ? html`<ul class="n-next">${l.slice(1).map(i => html`<li>${link_(i)}${by(i)}</li>`)}</ul>` : ''}`;
    });
    (async () => {
      await Promise.race([top, pause(1200)]); if (!still()) return;
      const figs = quietly(ask('figures')).then(d => {
        const l = d?.figures || []; if (!still()) return l; const mine_ = rows.map(r => r.figure).filter(Boolean);
        rows.forEach((r, n) => { const c = li(n) && $('.n-canada', li(n)); if (c) { c.classList.remove('n-wait'); c.innerHTML = rowFigure(l.find(f => f.id === r.figure)); } });
        
        const rest = l.filter(f => !mine_.includes(f.id)).slice(0, 5), box = $('#n-figs'); if (rest.length) box.innerHTML = html`<h2>${usa() ? 'The US' : 'Canada'} in figures</h2>${figureList(rest)}`; else box.remove(); return l;
      });
      const told_ = Promise.all(rows.map(async (r, n) => {
        const l = await quietly(get({ topic: r.topic })), i = pickFrom(l, used, 7, MONEY[r.topic].core, r.only) || pickFrom(l, used, 14, MONEY[r.topic].core, r.only); if (!still()) return false;
        if (!i && !(await figs).some(f => f.id === r.figure)) { li(n)?.remove(); return false; } // nothing recent and no figure: the row goes
        const box = li(n) && $('.n-said', li(n)); if (box) { box.classList.remove('n-wait'); box.innerHTML = rowSaid(r, i); } return true;
      })).then(l => { if (still() && !l.some(Boolean)) band.remove(); });
      await Promise.race([told_, pause(1500)]); if (!still()) return;
      quietly(ask('dates')).then(d => { if (!still()) return; const l = ahead(d?.dates, null, true), box = $('#n-up'); if (l.length) box.innerHTML = html`<h2>Coming up</h2>${datesList(l)}`; else box.remove(); });
      if (!held.length) return; const items = await quietly(get({ symbols: held.slice(0, 20).map(r => r.h.symbol).sort().join(',') })); if (!still()) return;
      const box = $('#n-own ul'), many = held.length > 2 ? 1 : 3, all = [...held].sort((a, b) => Math.abs(b.dayPct || 0) - Math.abs(a.dayPct || 0)).map(r => ({ r, l: Array.from({ length: many }, () => pickFrom((items || []).filter(i => about(i) === r.h.symbol), used, 3)).filter(Boolean) }));
      const said = all.filter(x => x.l.length).slice(0, 3), quiet = all.filter(x => !said.includes(x));
      box.innerHTML = html`${said.map(({ r, l }) => html`<li><a class="n-tick" href="${link(r.h.symbol)}"><b>${short(r.h.symbol)}</b>${move(r.h.symbol, r.dayPct)}</a><div>${l.map(i => html`<div>${link_(i)}${by(i)}</div>`)}</div></li>`)}${quiet.length ? html`<li class="n-quiet">${quiet.map(({ r }) => html`<a class="n-tick" href="${link(r.h.symbol)}"><b>${short(r.h.symbol)}</b>${move(r.h.symbol, r.dayPct)}</a>`)}</li>` : ''}`;
    })();
  }

  /* ---------- on Home: the lead as one line under the money, then three more at the foot. With nothing entered yet, the day's three lead stories ---------- */
  const homeLine = html`<div class="h-line" id="h-line"><h2><a class="h-in" href="#/news">News${icon('next')}</a></h2><span class="ghost" aria-hidden="true"></span></div>`;
  const homeNews = html`<section class="wrap h-news" id="h-news"><h2><a href="#/news">News${icon('next')}</a></h2><div class="h-three"><article>${ghost.lines(1)}</article><article>${ghost.lines(1)}</article><article>${ghost.lines(1)}</article></div></section>`;
  async function home(moversDone) {
    const box = $('#h-news'), row = $('#h-line'); if (!box) return;
    const big = mine().rows[0], month = mine().month, held = heldNow(), used = new Set();
    const asked = quietly(get({ topic: 'top' })), near_ = big ? quietly(get({ topic: big.topic })) : null, all = topOf(await asked, used); if (!box.isConnected) return;
    const first = row && all.shift(); if (first) row.innerHTML = html`<h2><a class="h-in" href="#/news">News${icon('next')}</a></h2>${link_(first)}<small>${sourceOf(first)}, ${ago(first.time)}</small>`; else row?.remove();
    if (first) $('h2 a', box).innerHTML = html`More news${icon('next')}`;
    const own = await near_; await moversDone; if (!box.isConnected) return;
    const moved = new Set([...document.querySelectorAll('#movers .why a')].map(a => keyOf({ title: a.textContent }))); moved.forEach(k => used.add(k)); // already told under today's moves
    const top = all.filter(i => !moved.has(keyOf(i))), lead = top[0], near = big && (pickFrom(own, used, 7, MONEY[big.topic].core, big.only) || pickFrom(own, used, 14, MONEY[big.topic].core, big.only));
    const items = held.length ? await quietly(get({ symbols: held.slice(0, 20).map(r => r.h.symbol).sort().join(',') })) : null; if (!box.isConnected) return;
    const i = pickFrom((items || []).filter(x => held.some(r => r.h.symbol === about(x))), used, 3), r = i && held.find(x => x.h.symbol === about(i));
    const parts = [lead && html`<article class="h-lead">${link_(lead)}${lead.dek ? html`<p class="n-dek">${curly(lead.dek)}</p>` : ''}${by(lead)}</article>`,
      near && html`<article><p class="h-for"><a href="#/news/topic/${big.topic}">${big.name}</a> ${big.value} in ${date(month, 'm')}</p>${link_(near)}${by(near)}</article>`,
      i && html`<article><p class="h-for"><a href="${link(r.h.symbol)}">${short(r.h.symbol)}</a> ${move(r.h.symbol, r.dayPct)}</p>${link_(i)}${by(i)}</article>`].filter(Boolean);
    for (const x of top.slice(1)) if (parts.length < 3) parts.push(html`<article>${link_(x)}${by(x)}</article>`); // nothing of theirs to show yet: the day's next stories
    if (parts.length) $('.h-three', box).innerHTML = html`${parts}`; else box.remove();
  }

  /* ---------- reading on ---------- */
  const pickKinds = items => ({ show: items.filter(i => (ui.picks || i.kind !== 'picks') && (ui.releases || i.kind !== 'release')), picks: items.filter(i => i.kind === 'picks').length, releases: items.filter(i => i.kind === 'release').length });
  /* newest first. More than two in a row about one company fold after the second, where they stand */
  const company = s => (S.quote(s)?.name || short(s)).replace(/ (CAD|USD)$/, '').replace(/,? (Inc|Corp|Corporation|Company|Ltd|Limited)\.?$/, '');
  let onScreen = [], loaded = '', nothing = ''; const openRuns = new Set();
  function runs(list, fold) {
    const out = []; for (const i of list) { const last = out[out.length - 1], who = about(i); if (last && who && last.who === who) last.items.push(i); else out.push({ who, items: [i] }); }
    return out.map(r => { const key = r.items[r.items.length - 1].link, all = !fold || !r.who || r.items.length < 4 || openRuns.has(key); return { ...r, key, show: all ? r.items : r.items.slice(0, 2), more: all ? 0 : r.items.length - 2 }; });
  }
  /* beside the stories: the person's own figure for the section, the national ones, what is coming, and the sections next to it */
  function beside(kind, arg, s) {
    const x = kind === 'topic' && Object.hasOwn(MONEY, arg) ? MONEY[arg] : null, m = mine().month;
    const spent = x ? Object.entries(S.monthFigures(m).cats).filter(([c, n]) => n > 0 && c in x.cats && c !== 'Investing').sort((a, b) => b[1] - a[1]).map(([c, n]) => ({ name: c, value: cash(n), href: `#/activity?cat=${encodeURIComponent(c)}&when=${m}` })) : [], goal = arg === 'saving' && goalRow(), one = spent.length === 1 ? spent[0] : goal;
    const list = kind === 'holdings' ? ['What you own', [...s.own, ...s.watched]] : x ? ['Everyday money', s.money] : kind === 'topic' && Object.hasOwn(TOPICS, arg) ? ['Industries', s.inds] : kind === 'topic' ? ['Markets', s.broad] : null;
    const wants = x ? x.figures : kind === 'topic' && (arg === 'economy' || arg === 'canada' || arg === 'business') ? ['rate', 'inflation', 'jobs', 'mortgage'] : arg === 'realestate' ? ['rent', 'mortgage'] : [], kinds = x ? x.kinds : arg === 'economy' ? ['rate', 'prices', 'jobs', 'economy'] : [];
    const near = (wants.length ? 2.9 + wants.length * 4.1 + (wants.length > 1 ? 1.3 : 0) : 0) + (kinds.length ? 6.6 + (kinds.length > 1 ? 4 : 0) : 0); // the room its rows will take, kept while they load
    return { wants, kinds,
      html: html`${one ? html`<section class="n-mine"><h2>${goal ? one.name : `Your ${one.name.toLowerCase()} in ${date(m, 'm')}`}</h2><p>${one.value}</p><a class="link" href="${one.href}">${goal ? 'See your goals' : 'See the transactions'}</a></section>` : spent.length ? html`<section class="n-mine n-many"><h2>Yours in ${date(m, 'm')}</h2><ul class="n-figs">${spent.map(c => html`<li><a href="${c.href}"><span>${c.name}</span><b>${c.value}</b></a></li>`)}</ul></section>` : ''}${near ? html`<section id="n-near" style="min-height:${near}rem">${ghost.lines(2, 'Loading figures')}</section>` : ''}${list && list[1].length > 1 ? html`<section class="n-kin"><h2>${list[0]}</h2>${nav(list[1])}</section>` : ''}` };
  }
  async function read(kind, arg) {
    const s = sections(kind + '/' + arg), held = heldNow().map(r => r.h.symbol), side = beside(kind, arg, s);
    const title = kind === 'saved' ? 'Saved' : kind === 'search' ? `Results for “${arg}”` : kind === 'topic' ? topicName(arg) || 'News' : arg ? S.quote(arg)?.name || arg : 'What you own';
    main.innerHTML = html`<div class="wrap page n-page">${bar(s, html`<a href="#/news">${day()}</a>`, kind === 'search' ? arg : '')}
      <div class="n-read"><header><h1>${title}</h1>${kind === 'holdings' && arg ? html`<p><a class="link" href="${link(arg)}">See its price</a></p>` : ''}<div id="news-filt"></div></header><div id="n-first">${kind === 'saved' || kind === 'holdings' && !arg ? '' : ghost.lines(1)}</div><aside>${side.html}</aside><div id="stories">${ghost.lines(6)}</div></div></div>`;
    wire(); const here = location.hash, was = place(), began = Date.now(); loaded = ''; many = was?.n || PAGE;
    if (side.wants.length || side.kinds.length) Promise.all([quietly(ask('figures')), quietly(ask('dates'))]).then(([f, d]) => {
      const box = $('#n-near'); if (location.hash !== here || !box) return; const figs = side.wants.map(id => (f?.figures || []).find(x => x.id === id)).filter(Boolean), l = side.kinds.length ? ahead(d?.dates, side.kinds) : [];
      box.style.minHeight = ''; if (!figs.length && !l.length) { box.remove(); return; } box.innerHTML = html`${figs.length ? html`<h2>Across ${land()}</h2>${figureList(figs)}` : ''}${l.length ? html`<h2>Coming up</h2>${datesList(l)}` : ''}`;
    });
    try { onScreen = kind === 'saved' ? S.db.saved : await get(kind === 'topic' ? { topic: arg } : kind === 'search' ? { q: arg } : { symbols: arg || held.slice(0, 20).sort().join(',') }); }
    catch { if (location.hash === here && $('#stories')) { $('#n-first').replaceChildren(); $('#stories').innerHTML = failed; } return; }
    if (location.hash !== here) return;
    if (kind === 'holdings') onScreen = onScreen.filter(i => arg ? i.about?.includes(arg) : i.about?.length); // only stories that name what you follow
    nothing = kind === 'holdings' ? `No recent headlines about ${arg ? company(arg) : 'what you own'}.` : kind === 'search' ? 'Nothing recent matches that.' : '';
    who_ = kind === 'holdings' && arg ? ' about ' + company(arg) : ''; loaded = here; stories(kind === 'saved'); if (was?.y && Date.now() - began < 1500) scrollTo(0, was.y); // the browser tries this itself before the stories are there, and lands elsewhere
  }
  function stories(all) {
    const box = $('#stories'); if (!box || loaded !== location.hash) return;
    const items = [...onScreen].sort((a, b) => b.time - a.time), k = all ? { show: items } : pickKinds(items), byDay = new Map(), t = S.today(), y = S.addDays(t, -1);
    const fold = /^#\/news(\/holdings\/?|\/topic\/.*)$/.test(location.hash) && new Set(k.show.map(about)).size > 1;
    /* a busy section goes day by day. A quiet one, a story every day or two, goes by the week, since each story says its date */
    const dayOf = i => S.iso(new Date(i.time)), thin = k.show.length < new Set(k.show.map(dayOf)).size * 3, week = S.addDays(t, -7);
    const kinds = [['picks', 'Stock picks', k.picks], ['releases', 'Press releases', k.releases]].filter(x => x[2]), none = !k.show.length;
    $('#news-filt').innerHTML = !all && kinds.length && !none ? html`<div role="group" aria-label="Also show">${kinds.map(([id, name, n]) => html`<button type="button" class="pick-one" data-act="kind" data-v="${id}" aria-pressed="${String(ui[id])}">${name} <b>${n}</b></button>`)}</div>` : '';
    /* the newest report leads and stands by itself, so on a phone it is the first thing under the title. What you own is many companies, so no one of them leads */
    const lead = !all && !/^#\/news\/holdings\/?$/.test(location.hash) && k.show.find(told) || null; $('#n-first').innerHTML = lead ? html`<ul class="stories">${story(lead, false, true)}</ul>` : '';
    k.show.forEach(i => { if (i === lead) return; let d = dayOf(i); if (thin && d < y) d = d > week ? 'Past week' : 'Earlier'; if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(i); });
    /* twenty at a time, counted as they are seen: a fold stays with the stories it belongs to */
    let n = lead ? 1 : 0, left = 0; const out = [];
    for (const [d, l] of byDay) {
      const rows = [];
      for (const run of runs(l, fold)) {
        const fit = run.show.filter(() => n < many && ++n); rows.push(...fit.map(i => story(i)));
        if (fit.length < run.show.length) left += run.show.length - fit.length + run.more;
        else if (run.more) rows.push(html`<li class="n-fold"><button type="button" class="link" data-act="morenews" data-v="${run.key}">${run.more} more on ${company(run.who)}</button></li>`);
      }
      if (rows.length) out.push([d, rows]);
    }
    const only = kinds.map(x => x[1].toLowerCase()).join(' and ');
    box.innerHTML = none ? html`<p class="empty">${all ? 'Save a story with the bookmark beside it and it stays here.' : only ? `Only ${only}${who_} right now.` : nothing || 'No recent reporting here.'}</p>${!all && only ? html`<div class="n-only">${kinds.map(([id, name, c]) => html`<button type="button" class="quiet" data-act="kind" data-v="${id}">Show ${c} ${c === 1 ? name.toLowerCase().slice(0, -1) : name.toLowerCase()}</button>`)}</div>` : ''}`
      : html`${out.map(([d, rows]) => html`<section class="news-day"><h2>${d === t ? 'Today' : d === y ? 'Yesterday' : /^\d/.test(d) ? date(d, 'wd') : d}</h2><ul class="stories">${rows}</ul></section>`)}${left ? html`<button type="button" class="quiet n-next20" data-act="newsmore">Show more</button>` : ''}`;
  }
  /* how far a section was opened and read is kept with its place in the browser's history, so Back returns to it and a new visit starts at the top */
  const PAGE = 20; let many = PAGE, who_ = '', noting = 0;
  const place = () => history.state?.news === location.hash ? history.state : null;
  const note = () => { if (loaded === location.hash && $('#stories')) history.replaceState({ ...history.state, news: location.hash, n: many, y: Math.round(scrollY) }, ''); };
  addEventListener('scroll', () => { clearTimeout(noting); if (loaded === location.hash) noting = setTimeout(note, 250); }, { passive: true });
  /* draw the list again where it stands and move focus to the first story that was not there */
  function grow() { const seen = new Set([...document.querySelectorAll('.story .t')].map(a => a.href)), y = scrollY; stories(location.hash === '#/news/saved'); scrollTo(0, y); [...document.querySelectorAll('.story .t')].find(a => !seen.has(a.href))?.focus({ preventScroll: true }); }

  /* ---------- a story's preview ---------- */
  /* It opens over the page: a sheet on a phone, a panel at the side on a wide screen. Its address is ?story=…, so Back closes it, a reload
     brings it back, and the page under it (which goes by the part after #) never notices */
  const opened = new Map(); let sheet = null, titled = '';
  const asked = () => new URLSearchParams(location.search).get('story') || '';
  const where = l => { const q = new URLSearchParams(location.search); if (l) q.set('story', l); else q.delete('story'); return location.pathname + (q.size ? '?' + q : '') + location.hash; };
  const web = l => reading(l) ? l : '#/news';
  const reading = l => { try { return /^https?:$/.test(new URL(l).protocol); } catch { return false; } };
  /* what the article itself says, asked once a visit. An answer that never came may be asked for again */
  function previewOf(i) {
    if (!opened.has(i.link)) opened.set(i.link, api('story', { url: i.link, ...(i.title ? { title: i.title, source: i.source, time: i.time } : {}), ...(i.alt?.length ? { alt: i.alt.join(' ') } : {}) }).then(d => d?.ok || d?.why ? d : Promise.reject(d)).catch(() => { opened.delete(i.link); return { ok: false }; }));
    return Promise.race([opened.get(i.link), pause(12000).then(() => ({ ok: false }))]);
  }
  const plainly = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ''), same = (a, b) => { const x = plainly(a).slice(0, 60), y = plainly(b).slice(0, 60); return !!x && !!y && (x.startsWith(y) || y.startsWith(x)); };
  /* only what is true of this person: money they spent on what the headline names, and what they own or watch that it is about */
  const DRIVES = /\b(gas prices?|gasoline|fuel|fares?|transit|(car|auto) insurance)\b/i;
  function yours(i) {
    const me = mine(), v = S.valued(), topics = inTopic.get(i.link) || [], day = v.sessionToday || !v.session ? 'today' : 'on ' + new Date(v.session + 'T12:00:00').toLocaleDateString('en-CA', { weekday: 'long' });
    const spent = me.rows.filter(r => { const re = r.topic === 'driving' ? DRIVES : r.only || MONEY[r.topic].core; return re.test(i.title) || topics.includes(r.topic) && re.test(i.dek || ''); }).slice(0, 2).map(r => ({ href: r.href, name: `${r.name} in ${date(me.month, 'm')}`, value: r.value }));
    const goal = goalRow(), saved = goal && goal.only.test(i.title) ? [{ href: goal.href, name: `${goal.name}, saved so far`, value: goal.value }] : [];
    const stock = (s, p, how, note) => ({ href: link(s), name: `${company(s)}, which you ${how}`, value: p == null ? '' : html`<span class="${tone(p)}">${pct(p)}</span>`, note: p == null ? '' : note });
    const own = v.rows.filter(r => i.about?.includes(r.h.symbol)).slice(0, 3).map(r => stock(r.h.symbol, r.dayPct, 'own', r.around ? 'in a day' : day));
    const watched = S.db.watch.filter(s => i.about?.includes(s) && S.quote(s) && !own.some(o => o.href === link(s))).slice(0, 2).map(s => stock(s, S.quote(s).changePct, 'watch', ''));
    return [...own, ...watched, ...spent, ...saved].slice(0, 4);
  }
  /* others already in the feed about the same company, or sharing at least two telling words in the headline */
  const COMMON = new Set('about after again ahead amid also another back been before being between bank billion business canada canadian canadians could december down during every expected first following from have help here high higher into investors just keep last latest less like lower make makes market markets million month months more most much need news next november over people percent plan price prices report says seen should show some still stock stocks than that their them these they this those through time today under until update were what when where which while will with without world would year years your'.split(' '));
  const telling = i => new Set(i.title.toLowerCase().replace(/[’']s\b/g, '').split(/[^a-z0-9&]+/).filter(w => w.length > 3 && !COMMON.has(w)).map(w => w.replace(/(ing|ies|es|s)$/, '')));
  function related(i) {
    const w = telling(i), a = about(i), have = new Set([keyOf(i)]);
    return [...known.values()].filter(x => x.link !== i.link && told(x) && !pitch(x) && fresh(x, 14)).map(x => ({ x, n: [...telling(x)].filter(t => w.has(t)).length + (a && about(x) === a ? 2 : 0) }))
      .filter(r => r.n > 1).sort((p, q) => q.n - p.n || q.x.time - p.x.time).filter(r => { const k = keyOf(r.x); return !have.has(k) && have.add(k); }).slice(0, 3).map(r => r.x);
  }
  /* the headlines on the page behind, in the order they are read: what Previous and Next go through */
  const lines = () => [...main.querySelectorAll('a[target=_blank]')].filter(a => a.offsetParent && known.has(a.getAttribute('href')));
  const onPage = () => [...new Set(lines().map(a => a.getAttribute('href')))], headline = l => lines().find(a => a.getAttribute('href') === l);

  function openStory(i) {
    if (sheet) { history.replaceState({ ...history.state, story: { ...history.state?.story, item: i } }, '', where(i.link)); return fill(i); }
    history.scrollRestoration = 'manual'; const { popup, ...st } = history.state || {}; // the page stays where it is, so the browser is asked not to move it
    history.pushState({ ...st, story: { own: true, item: i } }, '', where(i.link)); show(i);
  }
  /* closing takes the story's step out of the browser's history; opened by its address alone there is no step, only the address to clear */
  function shut() {
    if (!sheet || sheet.closing) return; if (history.state?.story?.own) { sheet.closing = true; return history.back(); }
    const { story, ...st } = history.state || {}; history.replaceState(st, '', where('')); putAway();
  }
  function putAway() {
    if (!sheet) return; const { d, from, now, go } = sheet; sheet = null; document.title = titled; history.scrollRestoration = 'auto'; d.classList.add('gone'); d.style.transform = '';
    const end = () => { d.close(); d.remove(); const a = headline(now) || headline(from); if (!go && !$('dialog[open]') && a) { a.focus({ preventScroll: true }); if (now !== from) a.scrollIntoView({ block: 'nearest' }); } if (go) location.hash = go; else if (location.hash === '#/news/saved') ctx.keep(); };
    if (go || matchMedia('(prefers-reduced-motion: reduce)').matches) end(); else setTimeout(end, 200);
  }
  function show(i) {
    if (sheet) return fill(i);
    const d = document.createElement('dialog'); d.className = 'n-story'; d.setAttribute('aria-labelledby', 'ns-title');
    d.innerHTML = html`<header><span class="ns-grab" aria-hidden="true"></span><button type="button" class="icon" data-step="-1" aria-label="Previous story">${icon('back')}</button><span class="ns-at"></span><button type="button" class="icon" data-step="1" aria-label="Next story">${icon('next')}</button><button type="button" class="icon ns-x" aria-label="Close">${icon('close')}</button></header><div class="ns-body"></div><footer></footer>`;
    titled = document.title; sheet = { d, from: i.link, now: i.link }; document.body.append(d); d.showModal();
    d.addEventListener('cancel', e => { e.preventDefault(); shut(); }); d.addEventListener('close', () => { if (sheet?.d === d) shut(); });
    let outside = false; const off = e => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
    d.addEventListener('pointerdown', e => { outside = off(e); });
    d.addEventListener('click', e => {
      const b = e.target.closest('button, a'); if (!b) { if (outside && off(e)) shut(); return; }
      if (b.matches('.ns-x')) shut(); else if (b.dataset.step) step(+b.dataset.step); else if (b.matches('.ns-save')) { if (keepStory(b.dataset.v)) savedNow(b.dataset.v); }
      else if (b.getAttribute('href')?.startsWith('#') && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); sheet.go = b.getAttribute('href'); shut(); }
    });
    d.addEventListener('keydown', e => { if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return; if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); });
    $('.ns-body', d).addEventListener('scroll', e => d.classList.toggle('ns-down', e.target.scrollTop > 4), { passive: true }); drag(d); fill(i);
  }
  /* in reach of a thumb: pull the sheet down to close it, swipe across for the next story */
  function drag(d) {
    let x = 0, y = 0, t = 0, way = 'no', top = false; const body = $('.ns-body', d);
    d.addEventListener('touchstart', e => { way = e.touches.length > 1 || !matchMedia('(max-width: 760px)').matches ? 'no' : ''; x = e.touches[0].clientX; y = e.touches[0].clientY; t = e.timeStamp; top = body.scrollTop <= 0 || !body.contains(e.target); }, { passive: true });
    d.addEventListener('touchmove', e => {
      if (way === 'no') return; const dx = e.touches[0].clientX - x, dy = e.touches[0].clientY - y;
      if (!way) { if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return; way = Math.abs(dx) > Math.abs(dy) * 1.4 && x > 24 && x < innerWidth - 24 ? 'x' : dy > Math.abs(dx) && top ? 'y' : 'no'; if (way === 'no') return; d.classList.add('held'); }
      if (e.cancelable) e.preventDefault(); if (way === 'y') d.style.transform = `translateY(${Math.max(0, dy)}px)`; else body.style.transform = `translateX(${dx * .45}px)`;
    }, { passive: false });
    const up = e => {
      if (!d.classList.contains('held')) return; d.classList.remove('held'); const p = e.changedTouches[0], dx = p.clientX - x, dy = p.clientY - y, fast = e.timeStamp - t < 260, done = e.type === 'touchend'; body.style.transform = '';
      if (done && way === 'y' && (dy > 130 || fast && dy > 45)) shut(); else d.style.transform = '';
      if (done && way === 'x' && (Math.abs(dx) > 80 || fast && Math.abs(dx) > 40)) step(dx < 0 ? 1 : -1);
    };
    d.addEventListener('touchend', up); d.addEventListener('touchcancel', up);
  }
  const beside_ = () => { const l = onPage(), n = l.indexOf(sheet.now); return n < 0 ? {} : { '-1': l[n - 1], 1: l[n + 1] }; };
  function step(n) { const to = sheet && beside_()[n]; if (!to) return; openStory(known.get(to)); const b = $('.ns-body', sheet.d); b.classList.remove('on1', 'on-1'); void b.offsetWidth; b.classList.add('on' + n); tell([$('.ns-at', sheet.d).textContent, $('h2', sheet.d).textContent].filter(Boolean).join('. ')); }
  const paging = () => {
    if (!sheet) return; const a = beside_(), l = onPage(), n = l.indexOf(sheet.now); $('.ns-at', sheet.d).textContent = n < 0 || l.length < 2 ? '' : `${n + 1} of ${l.length}`; $('header', sheet.d).classList.toggle('alone', !a[1] && !a['-1']);
    sheet.d.querySelectorAll('[data-step]').forEach(b => { const no = !a[b.dataset.step]; if (no && b === document.activeElement) $('h2', sheet.d).focus({ preventScroll: true }); b.disabled = no; });
  };
  const savedNow = l => { const on = S.db.saved.some(s => s.link === l); document.querySelectorAll('.save, .ns-save').forEach(b => { if (b.dataset.v !== l) return; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Remove from saved' : 'Save for later'); }); };
  const credit = (i, a) => html`<p class="by"><b>${sourceOf(i)}</b>${i.time ? html` <time datetime="${new Date(i.time).toISOString()}">${ago(i.time)}</time>` : ''}${a?.minutes ? html` <span>${a.minutes} min read</span>` : ''}${a?.byline ? html` <span>By ${curly(a.byline.replace(/^by\s+/i, ''))}</span>` : ''}${tag(i)}</p>`;
  /* the amounts in a sentence stand out, still inside the sentence they belong to */
  const amounts = t => curly(t).split(/((?:US|C)?\$\s?\d[\d,.]*\d?(?:[ -](?:thousand|million|billion|trillion))?|(?:[+\u2212]|\B-)?\d[\d,.]*(?:%| per cent))/).map((x, n) => n % 2 ? html`<b>${x}</b>` : x);
  async function fill(i) {
    const { d } = sheet, body = $('.ns-body', d), foot = $('footer', d), paged = sheet.full && document.activeElement?.dataset?.step; sheet.full = true; sheet.now = i.link; body.scrollTop = 0;
    const top = (a, dek) => html`<h2 id="ns-title" class="${hangs(i.title)}" tabindex="-1">${i.title ? curly(i.title) : html`<span class="sr">Loading the story</span>`}</h2>${i.title ? credit(i, a) : ''}${dek ? html`<p class="n-dek">${curly(dek)}</p>` : ''}`;
    const name = a => a?.ok && !a.from && a.url !== i.link && a.site || i.source; // found again at the newsroom itself: its own name
    const button = a => { foot.innerHTML = html`<a class="solid" href="${a?.url && a.url !== a.fromUrl && reading(a.url) ? a.url : web(i.link)}" target="_blank" rel="noopener noreferrer">Read at ${name(a)}</a><button type="button" class="icon ns-save" data-v="${i.link}">${icon('save')}</button>`; savedNow(i.link); };
    const open = () => { document.title = curly(i.title); seen.add(i.link); known.set(i.link, i); main.querySelectorAll('a[target=_blank]').forEach(a => { if (a.getAttribute('href') === i.link) a.classList.add('seen'); }); button(); };
    body.innerHTML = html`${top(null, i.dek)}<div class="ns-wait">${ghost.lines(3, 'Loading the key points')}</div>`; foot.replaceChildren(); if (i.title) open(); paging();
    if (!paged) $('h2', body).focus({ preventScroll: true });
    const a = await previewOf(i); if (sheet?.d !== d || sheet.now !== i.link) return;
    if (!i.title) { // opened by its address alone, with nothing about it in this browser: what the article says, else what the feed has, else only where it is
      const host = new URL(i.link).hostname.replace(/^www\./, '');
      if (a.ok && a.title) i = { link: i.link, title: a.title, source: a.site || host, time: +a.published || Date.parse(a.published) || 0, dek: '', tickers: [], about: [], kind: 'reporting' };
      else { if (!known.has(i.link)) await Promise.all(['top', 'canada', 'economy', 'markets'].map(topic => quietly(get({ topic })))); if (sheet?.d !== d || sheet.now !== i.link) return; i = known.get(i.link) || { ...i, source: host }; }
      if (!i.title) { body.innerHTML = html`<h2 id="ns-title" tabindex="-1">This story can only be read at ${host}</h2>`; button(); $('.ns-save', foot).remove(); d.classList.add('ns-bare'); $('h2', body).focus({ preventScroll: true }); return; }
      open(); history.replaceState({ ...history.state, story: { ...history.state?.story, item: i } }, '');
    }
    /* a description the feed cut short is given at full length when the article has it */
    const cut = String(i.dek || '').replace(/(…|\.\.\.)$/, ''), dek = a.ok && !a.from && a.summary && (!i.dek || same(a.summary, cut) && a.summary.length > cut.length + 1) ? a.summary : i.dek;
    const why = a.paid || a.why === 'paywall' ? `${i.source} keeps this story for its subscribers.` : a.why === 'blocked' ? `${i.source} keeps this story to its own site.` : a.ok || a.why ? `The rest of this story is at ${name(a)}.` : 'The key points didn’t load this time.';
    const points = a.ok && a.how === 'article' ? (a.points || []).filter(p => !same(p, dek)) : [], me = yours(i), more = related(i), all = onPage(), here = all.indexOf(i.link), at = body.scrollTop, on = document.activeElement?.id === 'ns-title';
    /* a story with little to show leaves room for the ones that come after it on the page */
    const next = points.length || here < 0 ? [] : all.slice(here + 1).map(l => known.get(l)).filter(x => !more.some(m => m.link === x.link)).slice(0, 4 - more.length), list = (name, l) => l.length ? html`<section class="ns-rel"><h3>${name}</h3><ul>${l.map(x => html`<li>${link_(x)}${by(x)}</li>`)}</ul></section>` : '';
    body.innerHTML = html`${top(a.ok && !a.from && a, dek)}${points.length ? html`<section><h3>Key points, from ${a.from || 'the article'}</h3><ul class="ns-points">${points.map(p => html`<li>${amounts(p)}</li>`)}</ul>${a.from && reading(a.fromUrl) ? html`<a class="link" href="${a.fromUrl}" target="_blank" rel="noopener noreferrer">Read it at ${a.from}</a>` : ''}</section>` : html`<p class="ns-why">${why}</p>`}
      ${me.length ? html`<section class="ns-you"><h3>Your side of it</h3><ul>${me.map(x => html`<li><a href="${x.href}"><span>${x.name}</span><b>${x.value}${x.note ? html` <small>${x.note}</small>` : ''}</b></a></li>`)}</ul></section>` : ''}
      ${list('Related', more)}${list('Up next', next)}`;
    button(a); body.scrollTop = at; if (on) $('h2', body).focus({ preventScroll: true }); paging();
  }
  /* any headline of ours, wherever it is on screen, opens here. A middle click, or one with a key held, goes to the newsroom as ever */
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('main a[target=_blank], .n-story .ns-body a[target=_blank]'), i = a && known.get(a.getAttribute('href')); if (i) { e.preventDefault(); openStory(i); }
  });
  const fromAddress = () => {
    const l = asked(); if (!l) return putAway(); if (!reading(l)) return history.replaceState(null, '', where(''));
    const kept = history.state?.story?.item; show(kept?.link === l ? kept : known.get(l) || S.db.saved.find(s => s.link === l) || { link: l, title: '', source: '', time: 0 });
  };
  addEventListener('popstate', () => { if (asked() || sheet) fromAddress(); });
  if (asked()) setTimeout(() => { fromAddress(); setTimeout(paging, 3000); }); // reloaded with a story open: the page under it is drawn first

  let was = '';
  function view(kind = '', arg = '') {
    if (was !== location.hash) { ui.newsAll = ui.newsFind = false; was = location.hash; }
    if (kind === 'holdings' && !arg && !heldNow().length || !['holdings', 'topic', 'search', 'saved'].includes(kind) || kind === 'topic' && !topicName(arg) || kind === 'search' && !arg) return briefing();
    return read(kind, arg);
  }
  /* saves a story, or takes it off again, and says which story it was */
  function keepStory(l) {
    const had = S.db.saved.find(s => s.link === l), item = had || known.get(l); if (!item) return null;
    S.db.saved = had ? S.db.saved.filter(s => s.link !== l) : [item, ...S.db.saved]; S.save();
    document.querySelectorAll('.n-page a[href="#/news/saved"]').forEach(a => { a.innerHTML = html`<span>Saved</span>${S.db.saved.length || ''}`; }); return item;
  }
  const act = {
    newsall: b => { ui.newsAll = !ui.newsAll; b.setAttribute('aria-expanded', String(ui.newsAll)); $('#n-all').hidden = !ui.newsAll; },
    newsfind: b => { const f = $('.n-bar'), on = f.classList.toggle('finding'); ui.newsFind = on; b.setAttribute('aria-expanded', String(on)); if (on) $('#news-q input').focus(); },
    savestory: b => {
      const l = b.dataset.v, item = keepStory(l); if (!item) return; savedNow(l);
      if (location.hash === '#/news/saved') { ctx.keep(); ctx.toast('Removed from saved', () => { if (!S.db.saved.some(s => s.link === l)) S.db.saved = [item, ...S.db.saved]; S.save(); ctx.keep(); }); }
    },
    morenews: b => { openRuns.add(b.dataset.v); grow(); },
    newsmore: () => { many += PAGE; grow(); note(); },
    kind: b => { const k = b.dataset.v; ui[k] = !ui[k]; stories(false); $(`#news-filt [data-v="${k}"], .n-only [data-v="${k}"]`)?.focus({ preventScroll: true }); }
  };
  return { view, act, get, clear, forget, story, pickKinds, home, homeNews, homeLine };
}
