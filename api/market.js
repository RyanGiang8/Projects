'use strict';
/* My Budget market data: prices and news from free public feeds, no API keys.
   GET /api/market?op=quotes|history|chart|bars|about|map|screen|ahead|splits|search|fx|rates|figures|dates|news|story
   Only ticker symbols, topic names, search words and the address of a story being opened ever reach this function; balances and transactions stay in the browser. */

const YAHOO = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];
const MIN = 60e3, HOUR = 60 * MIN;
const memory = new Map();

/* everyone asking for the same thing at once shares one request. An answer with a part missing (in `thin`) is asked for again after a minute */
const pending = new Map(), thin = new WeakSet();
async function cached(key, ttl, load) {
  const hit = memory.get(key);
  if (hit && Date.now() - hit.at < (hit.thin ? Math.min(ttl, 60e3) : ttl)) return hit.value;
  if (!pending.has(key)) pending.set(key, load().then(value => {
    if (memory.size > 600) memory.delete(memory.keys().next().value);
    memory.set(key, { at: Date.now(), value, thin: value && typeof value === 'object' && thin.has(value) });
    return value;
  }).finally(() => pending.delete(key)));
  try { return await pending.get(key); } catch (err) {
    if (hit) return hit.value; // stale beats nothing
    throw err;
  }
}

async function get(url, as = 'json', ms = 8000) {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: '*/*' }, signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return as === 'json' ? res.json() : res.text();
}
async function yahoo(path) {
  let last;
  for (const host of YAHOO) { try { return await get(host + path); } catch (e) { last = e; } }
  throw last;
}

/* ---------- prices ---------- */
const SYMBOL = /^[A-Z0-9^][A-Z0-9.^=-]{0,14}$/;
function symbolList(raw, max) {
  return [...new Set(String(raw || '').toUpperCase().split(',').map(s => s.trim()).filter(s => SYMBOL.test(s)))].slice(0, max);
}
/* the last daily close before the day of the latest trade */
function closeBefore(meta, times, closes) {
  const at = t => Math.floor((t + (meta.gmtoffset || 0)) / 86400), today = at(meta.regularMarketTime || 0);
  for (let i = (times?.length || 0) - 1; i >= 0; i--) if (closes?.[i] != null && at(times[i]) < today) return closes[i];
  return null;
}
/* change and changePct always describe the same move as price. Yahoo's fulldayChange counts after-hours trading, so it is not used. */
const PLACES = { NasdaqGS: 'Nasdaq', NasdaqGM: 'Nasdaq', NasdaqCM: 'Nasdaq', NYSEArca: 'NYSE Arca', CCC: '', CCY: '', SNP: '', LSE: 'London' };
function describe(meta, prev) {
  const price = meta.regularMarketPrice;
  let pct = meta.regularMarketChangePercent ?? null, change = pct == null ? null : price - price / (1 + pct / 100);
  // the reported percent is rounded; the close itself gives the cents exactly, when the two agree.
  // For coins the reported percent can contradict the price outright, so the close always wins.
  if (prev && (meta.instrumentType === 'CRYPTOCURRENCY' || pct != null && Math.abs((price / prev - 1) * 100 - pct) < 0.01)) { change = price - prev; pct = change / prev * 100; }
  return {
    symbol: meta.symbol, name: (meta.longName || meta.shortName || meta.symbol).replace(meta.instrumentType === 'CRYPTOCURRENCY' ? / (CAD|USD)$/ : /$^/, ''), currency: meta.currency,
    type: meta.instrumentType, exchange: PLACES[meta.fullExchangeName] ?? meta.fullExchangeName, tz: meta.exchangeTimezoneName, price, changePct: pct,
    change,
    time: (meta.regularMarketTime || 0) * 1000, high52: meta.fiftyTwoWeekHigh, low52: meta.fiftyTwoWeekLow
  };
}
async function quotes(symbols) {
  const chunks = [];
  for (let i = 0; i < symbols.length; i += 15) chunks.push(symbols.slice(i, i + 15));
  const parts = await Promise.all(chunks.map(c => cached('q:' + c.join(), 25e3, async () => {
    const d = await yahoo(`/v7/finance/spark?symbols=${encodeURIComponent(c.join(','))}&range=1mo&interval=1d`);
    return (d.spark?.result || []).filter(r => r.response?.[0]?.meta?.regularMarketPrice != null).map(r => {
      const x = r.response[0];
      return { ...describe(x.meta, closeBefore(x.meta, x.timestamp, x.indicators?.quote?.[0]?.close)), symbol: r.symbol && c.includes(r.symbol) ? r.symbol : x.meta.symbol === 'CAD=X' && c.includes('USDCAD=X') ? 'USDCAD=X' : x.meta.symbol, spark: daily(x) };
    });
  })));
  return parts.flat();
}
/* ---------- one ruler for every move over time ----------
   A month, six months, a year or five years are measured from the last close on or before the same date that long ago in Toronto, five days
   from the close before the last five sessions. Both chart styles, comparing, the key numbers and the map all read it here, so they agree */
const RANGES = { '1d': '5m', '5d': '30m', '1mo': '1d', '6mo': '1d', '1y': '1d', '5y': '1wk' }, MONTHS = { '1mo': 1, '6mo': 6, '1y': 12, '5y': 60 };
const monthsBack = n => { const [y, m, d] = toronto(Date.now()).split('-').map(Number), last = new Date(Date.UTC(y, m - n, 0)).getUTCDate(); return new Date(Date.UTC(y, m - 1 - n, Math.min(d, last))).toISOString().slice(0, 10); };
/* the day a bar belongs to where it trades. A currency's daily bar is stamped at midnight in London, which in summer is the evening before in UTC */
const tradingDay = (meta, t) => new Date((t + (/=X$/.test(meta.symbol) ? 7200 : meta.gmtoffset || 0)) * 1000).toISOString().slice(0, 10);
const lastBy = (days, target) => { let at = -1; for (let i = 0; i < days.length && days[i] <= target; i++) at = i; return at; };
const barsOf = r => { const q = r.indicators?.quote?.[0] || {}, n = v => +v.toPrecision(7); return (r.timestamp || []).map((t, i) => { const c = q.close?.[i], or = v => v > 0 ? n(v) : n(c); return c > 0 ? [t * 1000, or(q.open?.[i]), or(q.high?.[i]), or(q.low?.[i]), n(c), q.volume?.[i] || 0] : null; }).filter(Boolean); };
/* two years of days, asked for once and shared by everything that needs them */
function daysOf(symbol) {
  return cached('d:' + symbol, 10 * MIN, async () => {
    const d = await yahoo(`/v8/finance/chart/${encodeURIComponent(symbol)}?range=2y&interval=1d&events=div`), r = d.chart?.result?.[0]; if (!r?.meta) throw new Error('No prices for ' + symbol);
    const bars = barsOf(r), on = bars.map(b => tradingDay(r.meta, b[0] / 1000)), now = r.meta.regularMarketTime, today = now && tradingDay(r.meta, now);
    // the sessions, with the latest one added while its own bar is still to come
    const sessions = bars.map((b, i) => [on[i], b[4]]); if (today && sessions.length && today > sessions[sessions.length - 1][0]) sessions.push([today, r.meta.regularMarketPrice]);
    return { meta: r.meta, bars, on, sessions, dividends: Object.values(r.events?.dividends || {}).map(v => [v.date * 1000, v.amount]).sort((a, b) => a[0] - b[0]) };
  });
}
/* every bar with its open, high, low and volume, reaching further back than is shown so an average has its full run-up from the first bar.
   base: the price the move is measured from. whole: false when it has not traded for that long, so the move is since its first day */
const REACH = { '1d': ['5d', '5m'], '5d': ['1mo', '30m'], '5y': ['10y', '1wk'] };
function bars(symbol, range) {
  return cached(`b:${symbol}:${range}`, range === '1d' ? 2 * MIN : 10 * MIN, async () => {
    if (!REACH[range]) {
      const d = await daysOf(symbol), at = lastBy(d.on, monthsBack(MONTHS[range])), keep = range === '1mo' ? Math.max(0, d.bars.length - 252) : 0, from = Math.max(0, at); if (!d.bars.length) throw new Error('No prices for ' + symbol);
      return { ...describe(d.meta), symbol, bars: d.bars.slice(keep), from: Math.max(0, from - keep), base: d.bars[from][4], whole: at >= 0 };
    }
    const [reach, step] = REACH[range], [d, days] = await Promise.all([yahoo(`/v8/finance/chart/${encodeURIComponent(symbol)}?range=${reach}&interval=${step}`), range === '5d' ? daysOf(symbol) : null]);
    const r = d.chart?.result?.[0], all = r ? barsOf(r) : []; if (!all.length) throw new Error('No prices for ' + symbol);
    if (range === '5y') { const n = all.length, a = all[n - 2], b = all[n - 1]; if (a && b[0] - a[0] < 6 * 864e5) all.splice(n - 2, 2, [a[0], a[1], Math.max(a[2], b[2]), Math.min(a[3], b[3]), b[4], Math.max(a[5], b[5])]); } // the feed adds today as a bar of its own
    const out = { ...describe(r.meta), symbol, bars: all };
    if (range === '5y') { // a week's bar carries its Monday, and closes on its Friday, or its Sunday for a coin
      const ends = all.map(b => tradingDay(r.meta, b[0] / 1000 + (r.meta.instrumentType === 'CRYPTOCURRENCY' ? 6 : 4) * 86400)), at = lastBy(ends, monthsBack(60)), from = Math.max(0, at); return { ...out, from, base: all[from][4], whole: at >= 0 };
    }
    const on = all.map(b => tradingDay(r.meta, b[0] / 1000)), each = [...new Set(on)];
    if (range === '1d') return { ...out, from: on.indexOf(each[each.length - 1]) };
    const l = days.sessions, was = l[l.length - 6], from = Math.max(0, was ? on.findIndex(x => x > was[0]) : 0); return { ...out, from, base: was ? was[1] : all[from][1], whole: !!was };
  });
}
/* the same bars as a line of closes, so the two chart styles can never disagree */
async function chart(symbol, range) {
  const { bars: all, from, ...rest } = await bars(symbol, range), points = all.slice(from).map(b => [b[0], b[4]]);
  if (range === '5d' && rest.whole) points.unshift([all[from - 1]?.[0] ?? points[0][0] - 18e5, rest.base]);
  return { ...rest, points };
}
async function history(symbol) { const d = await daysOf(symbol), c = await chart(symbol, '1y'); return { symbol, points: c.points, dividends: d.dividends.filter(x => x[0] >= c.points[0][0]) }; }

/* what stands behind one price: the day so far, how busy it is, dividends, and for a company its shares and its yearly profit.
   Size and P/E are worked out from these in the app, with the price it is showing */
function about(symbol) {
  return cached('about:' + symbol, 10 * MIN, async () => {
    const at = encodeURIComponent(symbol), now = Math.floor(Date.now() / 1000), d = await daysOf(symbol), year = lastBy(d.on, monthsBack(12)), paid = d.dividends.filter(x => x[0] > (now - 365 * 86400) * 1000);
    const m = d.meta, vol = d.bars.slice(0, -1).map(b => b[5]).filter(v => v > 0).slice(-63);
    const out = { symbol, low: num(m.regularMarketDayLow), high: num(m.regularMarketDayHigh), volume: m.regularMarketVolume || null, usual: vol.length > 20 ? Math.round(vol.reduce((a, b) => a + b, 0) / vol.length) : null, yearAgo: year >= 0 ? d.bars[year][4] : null, dividend: num(paid.reduce((s, x) => s + (x[1] || 0), 0)) || null };
    if (m.instrumentType !== 'EQUITY') return out;
    try {
      const t = await yahoo(`/ws/fundamentals-timeseries/v1/finance/timeseries/${at}?symbol=${at}&type=quarterlyOrdinarySharesNumber,trailingNetIncome&period1=${now - 5e7}&period2=${now}`), last = k => (t.timeseries?.result || []).find(x => x[k])?.[k]?.filter(Boolean).pop();
      const n = last('quarterlyOrdinarySharesNumber')?.reportedValue?.raw, p = last('trailingNetIncome'), cap = n * m.regularMarketPrice / (m.currency === 'GBp' ? 100 : 1) / 1e6;
      // some companies count only one class of their shares. Where the size is known from elsewhere, the two have to agree
      // A foreign company's US listing often stands for several of its shares, or for part of one, so there the count alone says nothing about size
      const isUs = !/[.=^]/.test(symbol), live = isUs ? (await sizes()).of(symbol) : 0, known = live || SAVED.us.find(x => x[0] === symbol)?.[3] || (SAVED.ca.find(x => x[0] === symbol)?.[3] || 0) * 1.4, unit = m.regularMarketPrice / (m.currency === 'GBp' ? 100 : 1), cur = p?.currencyCode;
      const fits = known ? known / cap < 1.35 && cap / known < 1.35 : !isUs || !OVERSEAS.has(symbol), shares = n > 0 && fits ? n : live ? live * 1e6 / unit : null;
      if (shares) Object.assign(out, { shares, profit: p?.reportedValue?.raw ?? null, profitCur: p?.currencyCode || null, profitTo: p?.asOfDate || null });
    } catch { /* the rest still stands */ }
    try { const q = isAmerican(symbol) ? (await american()).get(symbol) : /\.(TO|V)$/.test(symbol) ? (await canada()).find(x => x.symbol === symbol) : null; if (q) Object.assign(out, { size: num(q.marketCap), pe: q.trailingPE > 0 ? num(q.trailingPE) : null, ahead: q.forwardPE > 0 ? num(q.forwardPE) : null, eps: num(q.epsTrailingTwelveMonths) });
      else if (isAmerican(symbol)) { const x = (await screen()).rows[symbol]; if (x?.[3]) Object.assign(out, { size: x[3], pe: x[6] > 0 ? x[6] : null, ahead: x[7] > 0 ? x[7] : null }); } // a smaller company: the same figures Research shows for it
    } catch { thin.add(out); /* worked out from the reports instead */ }
    return out;
  });
}
const isAmerican = s => /^[A-Z]+(-[A-Z])?$/.test(s);

/* ---------- the business: what it sells and what it keeps, year by year, as the company reported it ---------- */
function business(symbol) {
  return cached('business:' + symbol, 12 * HOUR, async () => {
    const at = encodeURIComponent(symbol), now = Math.floor(Date.now() / 1000), want = ['annualOperatingRevenue', 'annualNetIncome', 'annualFreeCashFlow', 'quarterlyTotalDebt', 'quarterlyCashCashEquivalentsAndShortTermInvestments'];
    const t = await yahoo(`/ws/fundamentals-timeseries/v1/finance/timeseries/${at}?symbol=${at}&type=${want.join()}&period1=${now - 2e8}&period2=${now}`), of = k => ((t.timeseries?.result || []).find(x => x[k])?.[k] || []).filter(x => x?.reportedValue && x.asOfDate);
    const sales = of(want[0]), v = (l, d) => l.find(x => x.asOfDate === d)?.reportedValue.raw ?? null, last = l => l[l.length - 1], cur = last(sales)?.currencyCode, profit = of(want[1]), free = of(want[2]), debt = last(of(want[3])), cash = last(of(want[4]));
    const years = sales.filter(x => x.currencyCode === cur && x.reportedValue.raw > 0).slice(-5).map(x => ({ end: x.asOfDate, sales: x.reportedValue.raw, profit: v(profit, x.asOfDate), free: v(free, x.asOfDate) }));
    // the parts are shown only when they are all there: together they come to the year's sales
    const y = last(sales), l = (y?.businessSegmentData || []).filter(p => p.segmentType === 'Business' && p.segmentName && p.dataValue), sum = l.reduce((s, p) => s + p.dataValue, 0), whole = l.length > 1 && l.every(p => p.dataValue > 0) && Math.abs(sum / y.reportedValue.raw - 1) < .03;
    const both = debt && cash && debt.asOfDate === cash.asOfDate && debt.currencyCode === cur && cash.currencyCode === cur;
    return { symbol, cur: cur || null, years, parts: whole ? l.map(p => [String(p.segmentName).slice(0, 60), p.dataValue]).sort((a, b) => b[1] - a[1]) : [], debt: both ? debt.reportedValue.raw : null, cash: both ? cash.reportedValue.raw : null, at: both ? debt.asOfDate : null };
  });
}

/* ---------- research ---------- */
/* Ready-made lists from Yahoo's public screener. One answer carries every list, so moving between them needs no further request */
const LISTS = { gainers: 'day_gainers', losers: 'day_losers', active: 'most_actives', value: 'undervalued_large_caps', growth: 'growth_technology_stocks', fair: 'undervalued_growth_stocks', small: 'small_cap_gainers', shorted: 'most_shorted_stocks' };
const num = v => typeof v === 'number' && Number.isFinite(v) ? +v.toPrecision(6) : null;
const brief = q => [q.longName || q.shortName || q.symbol, num(q.regularMarketPrice), num(q.regularMarketChangePercent), num(q.marketCap), num(q.regularMarketVolume), num(q.averageDailyVolume3Month), num(q.trailingPE), num(q.forwardPE), num(q.dividendYield), num(q.fiftyTwoWeekHigh), num(q.fiftyTwoWeekLow), num(q.fiftyDayAverage), num(q.twoHundredDayAverage)];
/* Canada: Yahoo keeps one long list of what trades there, with size, profit and dividend for each. The other lists are worked out from it.
   Shares on the smaller boards that repeat a Toronto or Venture listing are left out, and so are the Canadian receipts for US companies (CDRs) */
function canada() {
  return cached('canada', 3 * MIN, async () => {
    const page = (id, start) => yahoo(`/v1/finance/screener/predefined/saved?scrIds=${id}&count=250&start=${start}`).then(d => d.finance?.result?.[0]?.quotes || []);
    const got = await Promise.allSettled([page('most_actives_ca', 0), page('most_actives_ca', 250), page('most_actives_ca', 500), page('day_gainers_ca', 0), page('day_losers_ca', 0)]);
    if (got[0].status === 'rejected') throw got[0].reason;
    const all = new Map(); got.forEach(g => (g.value || []).forEach(q => { if (q.quoteType === 'EQUITY' && q.regularMarketPrice > 0 && q.currency === 'CAD' && /\.(TO|V)$/.test(q.symbol) && SYMBOL.test(q.symbol) && !/\bCDR\b/.test(`${q.shortName} ${q.longName}`)) all.set(q.symbol, q); }));
    return [...all.values()];
  });
}
async function screenCa() {
  const l = await canada(), rows = {}, by = (ok, key, up) => l.filter(ok).sort((a, b) => up ? key(a) - key(b) : key(b) - key(a)).slice(0, 100).map(q => q.symbol), cap = q => q.marketCap || 0, chg = q => q.regularMarketChangePercent || 0, pe = q => q.trailingPE, grows = q => q.epsTrailingTwelveMonths > 0 && q.epsForward > 0 ? q.epsForward / q.epsTrailingTwelveMonths - 1 : -1;
  l.forEach(q => { rows[q.symbol] = brief(q); });
  return { rows, time: Math.max(...l.map(q => q.regularMarketTime || 0)) * 1000, lists: {
    gainers: by(q => cap(q) >= 1e8 && chg(q) > 0, chg), losers: by(q => cap(q) >= 1e8 && chg(q) < 0, chg, true), active: by(q => q.regularMarketVolume > 0 && cap(q) >= 1e8, q => q.regularMarketVolume),
    value: by(q => cap(q) >= 2e9 && pe(q) > 0 && pe(q) < 15, cap), growth: by(q => cap(q) >= 3e8 && grows(q) >= .25 && grows(q) < 5, cap), fair: by(q => cap(q) >= 3e8 && grows(q) >= .1 && grows(q) < 5 && q.forwardPE > 0 && q.forwardPE < 18, cap),
    small: by(q => cap(q) >= 5e7 && cap(q) < 2e9 && chg(q) > 0, chg)
  } };
}

/* ---------- what is coming up: the next results and the next dividend that has been declared. A date nobody has given is left out ---------- */
const dayOf = s => { const m = /^(\d\d?)\/(\d\d?)\/(\d{4})/.exec(s || ''); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : /^\d{4}-\d\d-\d\d/.test(s || '') ? s.slice(0, 10) : null; };
const toronto = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
async function tmx(symbol) {
  const res = await fetch('https://app-money.tmx.com/graphql', { method: 'POST', signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0', 'Content-Type': 'application/json', Origin: 'https://money.tmx.com', locale: 'en' },
    body: JSON.stringify({ query: 'query d($symbol:String!){dividends:getDividendsForSymbol(symbol:$symbol,page:1,batch:4){dividends{exDate amount currency payableDate}}}', variables: { symbol } }) });
  if (!res.ok) throw new Error('TMX answered ' + res.status);
  return (await res.json()).data?.dividends?.dividends || [];
}
/* the largest US listings, from Yahoo's public lists by industry: size, profit, the past year and the next results for each */
const FIELDS = 'basic_materials communication_services consumer_cyclical consumer_defensive energy financial_services healthcare industrials real_estate technology utilities'.split(' ');
const KEEP = 'symbol,longName,shortName,quoteType,currency,regularMarketPrice,regularMarketChangePercent,regularMarketVolume,regularMarketTime,averageDailyVolume3Month,marketCap,trailingPE,forwardPE,dividendYield,fiftyTwoWeekHigh,fiftyTwoWeekLow,fiftyTwoWeekChangePercent,fiftyDayAverage,twoHundredDayAverage,earningsTimestamp,earningsTimestampStart,isEarningsDateEstimate,epsTrailingTwelveMonths', KEPT = KEEP.split(',');
function american() {
  return cached('us', 15 * MIN, async () => {
    const got = await Promise.allSettled(FIELDS.map(f => yahoo(`/v1/finance/screener/predefined/saved?scrIds=ms_${f}&count=250&fields=${KEEP}`))), m = new Map();
    got.forEach(g => (g.value?.finance?.result?.[0]?.quotes || []).forEach(q => { if (q.quoteType === 'EQUITY' && q.currency === 'USD' && q.regularMarketPrice > 0 && SYMBOL.test(q.symbol)) m.set(q.symbol, Object.fromEntries(KEPT.map(k => [k, q[k]]))); }));
    if (got.some(g => g.status === 'rejected')) thin.add(m); if (m.size < 1000) throw new Error('Too few companies'); return m;
  });
}
const nextResults = (q, now) => { const t = [q?.earningsTimestampStart, q?.earningsTimestamp].map(x => x && toronto(x * 1000)).filter(d => d && d >= now).sort()[0]; return t ? { date: t, about: q.isEarningsDateEstimate !== false, when: '' } : null; };
function ahead(symbol) {
  return cached('ahead:' + symbol, 6 * HOUR, async () => {
    const now = toronto(Date.now()), ca = /\.(TO|V)$/.test(symbol), us = /^[A-Z]+(-[A-Z])?$/.test(symbol) && !/-(CAD|USD)$/.test(symbol), out = { symbol, results: null, dividend: null }; if (!ca && !us) return out;
    const pick = l => l.filter(x => x.pay && x.pay >= now && x.amount > 0).sort((a, b) => a.pay < b.pay ? -1 : 1)[0] || null;
    const bare = symbol.replace(/\.(TO|V)$/, '').replace(/-/g, '.');
    const jobs = [
      ca ? canada().then(l => { out.results = nextResults(l.find(x => x.symbol === symbol), now); }) : american().then(m => { out.results = nextResults(m.get(symbol), now); }),
      tmx(ca ? bare : bare + ':US').then(l => { out.dividend = pick(l.map(x => ({ ex: dayOf(x.exDate), pay: dayOf(x.payableDate), amount: +x.amount, currency: x.currency || (ca ? 'CAD' : 'USD') }))); })
    ];
    const done = await Promise.allSettled(jobs); if (done.some(j => j.status === 'rejected')) thin.add(out); if (done.every(j => j.status === 'rejected')) throw new Error('No dates right now');
    return out;
  });
}
/* past splits, with weekly closes to tell whether a trade was written down before or after one. The closes already count every split */
function splits(symbol) {
  return cached('split:' + symbol, 12 * HOUR, async () => {
    const d = await yahoo(`/v8/finance/chart/${encodeURIComponent(symbol)}?range=10y&interval=1wk&events=split`), r = d.chart?.result?.[0]; if (!r) throw new Error('No prices for ' + symbol);
    const list = Object.values(r.events?.splits || {}).map(x => ({ date: new Date((x.date + (r.meta.gmtoffset || 0)) * 1000).toISOString().slice(0, 10), to: x.numerator, from: x.denominator })).filter(x => x.to > 0 && x.from > 0).sort((a, b) => a.date < b.date ? -1 : 1), close = r.indicators?.quote?.[0]?.close || [];
    return { symbol, splits: list, closes: list.length ? (r.timestamp || []).map((t, i) => [t * 1000, num(close[i])]).filter(x => x[1]) : [] };
  });
}
function screen() {
  return cached('screen', 90e3, async () => {
    const rows = {}, lists = {}; let time = 0;
    const got = await Promise.allSettled(Object.entries(LISTS).map(async ([id, scr]) => {
      const d = await yahoo(`/v1/finance/screener/predefined/saved?scrIds=${scr}&count=${id === 'active' ? 200 : 100}`);
      const l = (d.finance?.result?.[0]?.quotes || []).filter(q => q.quoteType === 'EQUITY' && q.regularMarketPrice > 0 && q.currency === 'USD' && SYMBOL.test(q.symbol));
      lists[id] = l.map(q => q.symbol); l.forEach(q => { rows[q.symbol] = brief(q); time = Math.max(time, q.regularMarketTime || 0); });
    }));
    if (got.every(r => r.status === 'rejected')) throw got[0].reason;
    try { // what people are looking up right now; only shares, with the figures from the lists where they are known
      const t = (await yahoo('/v1/finance/trending/US?count=40')).finance?.result?.[0]?.quotes || [], want = t.map(q => q.symbol).filter(x => SYMBOL.test(x) && !/[=^]|-USD$|-CAD$/.test(x));
      const more = (await quotes(want.filter(x => !rows[x]))).filter(q => q.type === 'EQUITY' && q.currency === 'USD');
      more.forEach(q => { rows[q.symbol] = [q.name, num(q.price), num(q.changePct), null, null, null, null, null, null, num(q.high52), num(q.low52), null, null]; });
      lists.trending = want.filter(x => rows[x]);
    } catch { /* that one list is left out */ }
    try { for (const q of (await american()).values()) if (q.marketCap >= 1e10 && !rows[q.symbol]) rows[q.symbol] = brief(q); } catch { /* the lists still stand on their own */ }
    return { lists, rows, time: time * 1000 };
  });
}
/* the largest companies by industry, for the heatmap. Prices and sizes are live, or sizes come from the copy saved with the app when those lists cannot be reached */
const SAVED = require('../assets/ledger/sizes.json'), OVERSEAS = new Set((SAVED.abroad || '').split(' '));
const sizes = () => american().then(m => ({ at: new Date().toISOString().slice(0, 10), of: ny => (m.get(String(ny || '').replace('/', '-'))?.marketCap || 0) / 1e6 }), () => ({ at: SAVED.at, of: () => 0 }));
/* the month's daily closes, always ending on the day the price is from: the feed can be late to add the current day */
function daily(x) {
  const close = x.indicators?.quote?.[0]?.close || [], at = x.timestamp || [], off = x.meta.gmtoffset || 0, dayOf = t => Math.floor((t + off) / 86400), out = []; let last = 0;
  close.forEach((v, i) => { if (v != null) { out.push(v); last = at[i] || last; } });
  if (last && x.meta.regularMarketTime && dayOf(x.meta.regularMarketTime) > dayOf(last)) out.push(x.meta.regularMarketPrice);
  return out;
}
/* where each company stood a month and a year ago, for many at once. These only change with the date */
async function longAgo(symbols) {
  const m = monthsBack(1), y = monthsBack(12), out = new Map(), chunks = []; for (let i = 0; i < symbols.length; i += 15) chunks.push(symbols.slice(i, i + 15));
  const got = await Promise.allSettled(chunks.map(c => cached(`ago:${y}:${c.join()}`, 3 * HOUR, async () => {
    const d = await yahoo(`/v7/finance/spark?symbols=${encodeURIComponent(c.join(','))}&range=13mo&interval=1d`);
    return (d.spark?.result || []).filter(r => r.response?.[0]?.meta).map(r => { const x = r.response[0], close = x.indicators?.quote?.[0]?.close || [], l = (x.timestamp || []).map((t, i) => [tradingDay(x.meta, t), close[i]]).filter(p => p[1] > 0), days = l.map(p => p[0]), at = d => l[lastBy(days, d)]?.[1] ?? null; return [r.symbol, { month: at(m), year: at(y) }]; });
  })));
  got.forEach(g => (g.value || []).forEach(([s, v]) => out.set(s, v))); out.whole = got.every(g => g.status === 'fulfilled'); return out;
}
function map(where) {
  return cached('map:' + where, 60e3, async () => {
    const list = SAVED[where], [z, q, ago] = await Promise.all([sizes(), quotes(list.map(x => x[0])), longAgo(list.map(x => x[0]))]), by = new Map(q.map(x => [x.symbol, x]));
    const newest = Math.max(...q.map(x => x.time)); // a price the source stopped updating is left off, or an old move would pass for the latest one
    const items = list.map(([s, name, group, cap, ny]) => { const x = by.get(s), c = x?.spark || []; if (!x || x.changePct == null || newest - x.time > 5 * 24 * HOUR) return null; const since = v => v > 0 ? num((x.price / v - 1) * 100) : null, a = ago.get(s); return [s, name, group, Math.round(z.of(ny) || cap), num(x.price), num(x.changePct), since(c[c.length - 6]), since(a?.month), since(a?.year)]; }).filter(Boolean);
    if (items.length < list.length / 2) throw new Error('Too few prices');
    const out = { items, sizes: z.at, time: Math.max(...q.map(x => x.time)) }; if (!ago.whole) thin.add(out); return out;
  });
}
/* the Canadian dollar close of a currency on given past days, from the same feed. A day with nothing within the six
   before it is left out: no rate is ever filled in. */
const PAIR = /^[A-Z]{3}(CAD|USD)=X$/, DAY = /^\d{4}-\d{2}-\d{2}$/, SECONDS = 86400;
async function fx(pair, dates) {
  const at = d => Date.parse(d + 'T00:00:00Z') / 1000, from = at(dates[0]) - 10 * SECONDS, to = at(dates[dates.length - 1]) + 2 * SECONDS;
  const closes = await cached(`fx:${pair}:${dates[0]}:${dates[dates.length - 1]}`, 12 * HOUR, async () => {
    const d = await yahoo(`/v8/finance/chart/${encodeURIComponent(pair)}?period1=${from}&period2=${to}&interval=1d`);
    const r = d.chart?.result?.[0];
    if (!r) throw new Error('No rates for ' + pair);
    const close = r.indicators?.quote?.[0]?.close || [];
    // daily bars are stamped at midnight in London, which in summer is 23:00 the day before in UTC
    return (r.timestamp || []).map((t, i) => [new Date((t + 7200) * 1000).toISOString().slice(0, 10), close[i]]).filter(p => p[1] > 0);
  });
  const out = {};
  for (const date of dates) {
    let hit;
    for (const p of closes) { if (p[0] > date) break; hit = p; }
    if (hit && at(date) - at(hit[0]) <= 6 * SECONDS) out[date] = +hit[1].toPrecision(7);
  }
  return out;
}
/* Canadian companies that also trade in New York. In Canada the Toronto listing comes first; Apple and the like keep their own */
const CROSS = new Set('RY TD ENB SHOP BMO BNS CM BN BAM CNQ CP CNR TRP SU TRI ABX AEM FNV WPM MFC SLF NTR IMO CVE T BCE RCI-B GIB-A QSR MG TECK-B FTS EMA AQN OTEX GFL WCN CCO K PPL CLS DOO ATZ GIL STN CAE BB LSPD IVN LUN FM PAAS BTE OVV TFII'.split(' '));
function search(q, near) {
  return cached('s:' + (near || '') + q.toLowerCase(), 12 * HOUR, async () => {
    const l = await looked(q), pref = x => /-P[A-Z]?[A-Z]?\.(TO|V)$|-P[A-Z]?$/.test(x.symbol);
    // a bank's name can bring up only its preferred shares, so the ordinary ones are asked for too
    const base = [...new Set(l.filter(pref).map(x => x.symbol.replace(/-P[A-Z]*(?=\.|$)/, '')))].filter(s => !l.some(x => x.symbol === s)).slice(0, 2);
    if (base.length) l.unshift(...(await quotes(base).catch(() => [])).filter(x => x.price).map(x => ({ symbol: x.symbol, name: x.name || x.symbol, type: x.type, exchange: x.exchange || '', sector: '', industry: '' })));
    const rank = x => pref(x) || x.exchange === 'OTC Markets' ? 2 : near === 'ca' && /\.TO$/.test(x.symbol) && CROSS.has(x.symbol.slice(0, -3)) ? 0 : 1;
    return l.map((x, i) => [x, rank(x), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]);
  });
}
function looked(q) {
  return cached('look:' + q.toLowerCase(), 12 * HOUR, async () => {
    const d = await yahoo(`/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`);
    return (d.quotes || []).filter(x => x.symbol && ['EQUITY', 'ETF', 'CRYPTOCURRENCY', 'MUTUALFUND', 'INDEX'].includes(x.quoteType))
      .map(x => ({ symbol: x.symbol, name: x.longname || x.shortname || x.symbol, type: x.quoteType, exchange: x.exchDisp, sector: x.sector || '', industry: x.industry || '' }));
  });
}
function rates() {
  return cached('rates', HOUR, async () => {
    const d = await get('https://www.bankofcanada.ca/valet/observations/V39079/json?recent=5');
    const o = d.observations.filter(x => x.V39079).sort((a, b) => a.d < b.d ? 1 : -1)[0];
    return { policyRate: +o.V39079.v, asOf: o.d };
  });
}

/* ---------- key numbers and release dates, straight from the Bank of Canada and Statistics Canada ---------- */
const TABLE = id => `https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=${id}01`;
const CPI = 18100004;
// yoy: the change from the same month a year before, as Statistics Canada reports it. Otherwise the published level.
const FIGURES = [
  { id: 'inflation', name: 'Inflation', table: CPI, at: '2.2', yoy: true },
  { id: 'food', name: 'Groceries', table: CPI, at: '2.4', yoy: true },
  { id: 'dining', name: 'Restaurants', table: CPI, at: '2.75', yoy: true },
  { id: 'rent', name: 'Rent', table: CPI, at: '2.81', yoy: true },
  { id: 'gas', name: 'Regular gas', table: 18100001, at: '20.2', unit: '¢/L' },
  { id: 'mortgage', name: '5-year mortgage rate', table: 34100145, at: '1', unit: '%' },
  { id: 'jobs', name: 'Unemployment', table: 14100287, at: '1.7.1.1.1.1', unit: '%' }
];
async function figures() {
  const policy = cached('policy', HOUR, async () => {
    const d = await get('https://www.bankofcanada.ca/valet/observations/V39079/json?recent=260');
    const o = d.observations.filter(x => x.V39079).sort((a, b) => a.d < b.d ? 1 : -1), now = +o[0].V39079.v, i = o.findIndex(x => +x.V39079.v !== now);
    return { id: 'rate', name: 'Bank of Canada rate', value: now, unit: '%', was: i > 0 ? +o[i].V39079.v : null, since: i > 0 ? o[i - 1].d : null, asOf: o[0].d, source: 'Bank of Canada', link: 'https://www.bankofcanada.ca/core-functions/monetary-policy/key-interest-rate/' };
  });
  const prices = cached('statcan', 3 * HOUR, async () => {
    const res = await fetch('https://www150.statcan.gc.ca/t1/wds/rest/getDataFromCubePidCoordAndLatestNPeriods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(9000),
      body: JSON.stringify(FIGURES.map(f => ({ productId: f.table, coordinate: f.at + '.0'.repeat(10 - f.at.split('.').length), latestN: f.yoy ? 14 : 2 }))) });
    if (!res.ok) throw new Error('Statistics Canada answered ' + res.status);
    const got = (await res.json()).filter(x => x.status === 'SUCCESS').map(x => x.object);
    const out = FIGURES.map(f => { // answers come back in their own order, so each is matched by table and row
      const want = f.at + '.0'.repeat(10 - f.at.split('.').length), v = new Map((got.find(o => o.productId === f.table && o.coordinate === want)?.vectorDataPoint || []).filter(p => p.value != null).map(p => [p.refPer.slice(0, 7), p.value]));
      const months = [...v.keys()].sort(), last = months.at(-1), before = months.at(-2);
      const read = m => { if (!m) return null; if (!f.yoy) return v.get(m); const y = v.get(`${m.slice(0, 4) - 1}-${m.slice(5)}`); return y ? Math.round((v.get(m) / y - 1) * 1000) / 10 : null; };
      const value = read(last); if (value == null) return null;
      return { id: f.id, name: f.name, value, unit: f.yoy ? '% in a year' : f.unit, was: read(before), asOf: last, source: 'Statistics Canada', link: TABLE(f.table) };
    }).filter(Boolean);
    if (!out.length) throw new Error('No figures'); return out;
  });
  const got = await Promise.allSettled([policy, prices]);
  if (got.every(r => r.status === 'rejected')) throw new Error('No figures answered');
  return got.flatMap(r => r.status === 'fulfilled' ? r.value : []);
}
const TORONTO = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' });
const RELEASE = { 'Consumer Price Index': ['Inflation and grocery prices', 'prices'], 'Labour Force Survey': ['Jobs and unemployment', 'jobs'], 'Gross domestic product by industry': ['Economic growth', 'economy'], 'Retail trade': ['Retail sales', 'economy'], 'New Housing Price Index': ['New home prices', 'housing'] };
function dates() {
  return cached('dates', 6 * HOUR, async () => {
    const today = TORONTO.format(new Date()), end = TORONTO.format(new Date(Date.now() + 60 * 24 * HOUR));
    const bank = get('https://www.bankofcanada.ca/content_type/upcoming-events/feed/', 'text').then(xml => (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || []).map(it => ({ date: plain(tag(it, 'cb:occurrenceDate')).slice(0, 10), title: plain(tag(it, 'title')), link: plain(tag(it, 'link')) }))
      .filter(e => /interest rate announcement/i.test(e.title)).map(e => ({ ...e, title: 'Bank of Canada rate decision', kind: 'rate', source: 'Bank of Canada' })));
    const stats = get('https://www150.statcan.gc.ca/n1/dai-quo/ssi/homepage/schedule-key_indicators-eng.json').then(l => l.filter(e => Object.hasOwn(RELEASE, e.title))
      .map(e => ({ date: String(e.date).slice(0, 10), title: RELEASE[e.title][0], about: e.description || '', kind: RELEASE[e.title][1], source: 'Statistics Canada', link: 'https://www150.statcan.gc.ca/n1/dai-quo/cal2-eng.htm' })));
    const got = await Promise.allSettled([bank, stats]);
    if (got.every(r => r.status === 'rejected')) throw new Error('No calendar answered');
    return got.flatMap(r => r.status === 'fulfilled' ? r.value : []).filter(e => DAY.test(e.date) && e.date >= today && e.date <= end && /^https:\/\//.test(e.link)).sort((a, b) => a.date < b.date ? -1 : 1);
  });
}

/* the same for the United States: prices and jobs from the Bureau of Labor Statistics, the Fed's target from the New York Fed, mortgages from Freddie Mac */
const BLS = [
  { id: 'inflation', name: 'Inflation', at: 'CUUR0000SA0', yoy: true }, { id: 'food', name: 'Groceries', at: 'CUUR0000SAF11', yoy: true }, { id: 'dining', name: 'Restaurants', at: 'CUUR0000SEFV', yoy: true }, { id: 'rent', name: 'Rent', at: 'CUUR0000SEHA', yoy: true },
  { id: 'gas', name: 'Regular gas', at: 'APU000074714', unit: '$/gal' }, { id: 'jobs', name: 'Unemployment', at: 'LNS14000000', unit: '%' }
];
const BLS_PAGE = { inflation: 'https://www.bls.gov/cpi/', food: 'https://www.bls.gov/cpi/', dining: 'https://www.bls.gov/cpi/', rent: 'https://www.bls.gov/cpi/', gas: 'https://www.bls.gov/charts/consumer-price-index/consumer-price-index-average-price-data.htm', jobs: 'https://www.bls.gov/cps/' };
async function figuresUs() {
  const policy = cached('fedrate', HOUR, async () => {
    const l = (await get('https://markets.newyorkfed.org/api/rates/unsecured/effr/last/260.json')).refRates.filter(x => x.targetRateTo > 0).sort((a, b) => a.effectiveDate < b.effectiveDate ? 1 : -1), now = l[0].targetRateTo, i = l.findIndex(x => x.targetRateTo !== now);
    return { id: 'rate', name: 'Federal Reserve rate, top of its range', value: now, unit: '%', was: i > 0 ? l[i].targetRateTo : null, since: i > 0 ? l[i - 1].effectiveDate : null, asOf: l[0].effectiveDate, source: 'New York Fed', link: 'https://www.newyorkfed.org/markets/reference-rates/effr' };
  });
  const home = cached('pmms', 6 * HOUR, async () => {
    const l = (await get('https://www.freddiemac.com/pmms/docs/PMMS_history.csv', 'text')).trim().split(/\r?\n/).slice(-2).map(x => x.split(',')), day = d => { const [m, n, y] = d.split('/'); return `${y}-${m.padStart(2, '0')}-${n.padStart(2, '0')}`; };
    if (!(+l[1]?.[1] > 0)) throw new Error('No mortgage rate'); return { id: 'mortgage', name: '30-year mortgage rate', value: +l[1][1], unit: '%', was: +l[0][1] || null, asOf: day(l[1][0]), source: 'Freddie Mac', link: 'https://www.freddiemac.com/pmms' };
  });
  const prices = cached('bls', 8 * HOUR, async () => { // the open door allows a few dozen questions a day, so an answer is kept for hours
    const res = await fetch('https://api.bls.gov/publicAPI/v1/timeseries/data/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(9000), body: JSON.stringify({ seriesid: BLS.map(f => f.at) }) });
    if (!res.ok) throw new Error('The Bureau of Labor Statistics answered ' + res.status); const got = (await res.json()).Results?.series || [];
    const out = BLS.map(f => {
      const v = new Map((got.find(x => x.seriesID === f.at)?.data || []).filter(d => /^M(0[1-9]|1[0-2])$/.test(d.period) && +d.value > 0).map(d => [`${d.year}-${d.period.slice(1)}`, +d.value])), months = [...v.keys()].sort(), last = months.at(-1), before = months.at(-2);
      const read = m => { if (!m) return null; if (!f.yoy) return v.get(m); const y = v.get(`${m.slice(0, 4) - 1}-${m.slice(5)}`); return y ? Math.round((v.get(m) / y - 1) * 1000) / 10 : null; }, value = read(last); if (value == null) return null;
      return { id: f.id, name: f.name, value, unit: f.yoy ? '% in a year' : f.unit, was: read(before), asOf: last, source: 'Bureau of Labor Statistics', link: BLS_PAGE[f.id] };
    }).filter(Boolean);
    if (!out.length) throw new Error('No figures'); return out;
  });
  const got = await Promise.allSettled([policy, prices, home]); if (got.every(r => r.status === 'rejected')) throw new Error('No figures answered');
  return got.flatMap(r => r.status === 'fulfilled' ? r.value : []);
}
function datesUs() {
  return cached('datesus', 6 * HOUR, async () => {
    const today = TORONTO.format(new Date()), end = TORONTO.format(new Date(Date.now() + 60 * 24 * HOUR));
    const fed = get('https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm', 'text').then(t => [...t.matchAll(/(20\d\d) FOMC Meetings([\s\S]*?)(?=20\d\d FOMC Meetings|$)/g)].flatMap(([, y, part]) => [...part.replace(/<[^>]+>|\s+/g, ' ').split(/ Note: /)[0].matchAll(/\b(January|February|March|April|May|June|July|August|September|October|November|December) +(\d{1,2})-(\d{1,2})\*?/g)].map(([, m, a, b]) => { const n = new Date(`${m} 1, 2000`).getMonth() + 1 + (+b < +a ? 1 : 0); return { date: `${y}-${String(n).padStart(2, '0')}-${b.padStart(2, '0')}`, title: 'Federal Reserve rate decision', about: '', kind: 'rate', source: 'Federal Reserve', link: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm' }; })));
    const bea = get('https://apps.bea.gov/API/signup/release_dates.json').then(d => [['Gross Domestic Product', 'Economic growth', 'economy'], ['Personal Income and Outlays', 'Inflation, income and spending', 'prices']].flatMap(([k, title, kind]) => (d[k]?.release_dates || []).map(x => ({ date: x.slice(0, 10), title, about: '', kind, source: 'Bureau of Economic Analysis', link: 'https://www.bea.gov/news/schedule' }))));
    const got = await Promise.allSettled([fed, bea]); if (got.every(r => r.status === 'rejected')) throw new Error('No calendar answered');
    return got.flatMap(r => r.status === 'fulfilled' ? r.value : []).filter(e => DAY.test(e.date) && e.date >= today && e.date <= end).sort((a, b) => a.date < b.date ? -1 : 1);
  });
}

/* ---------- news ---------- */
const cnbc = id => ({ source: 'CNBC', url: `https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=${id}` });
const globe = path => ({ source: 'The Globe and Mail', url: `https://www.theglobeandmail.com/arc/outboundfeeds/rss/category/${path}/?outputType=xml` });
const yh = (symbols, ca) => ({ source: 'Yahoo Finance', url: `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(symbols)}&region=${ca ? 'CA' : 'US'}&lang=en-${ca ? 'CA' : 'US'}` });
const google = q => ({ source: 'Google News', url: `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-CA&gl=CA&ceid=CA:en` });
const DESKS = '(site:reuters.com OR site:bnnbloomberg.ca OR site:financialpost.com OR site:ctvnews.ca/business)';
// headline words only: a plain search also matches sidebars and unrelated pages
const canadian = words => google(`(${words.split(' OR ').map(w => 'intitle:' + w).join(' OR ')}) ${DESKS} when:7d`);
/* everyday money: general Canadian desks, kept only where the headline is on the subject */
const CBC = { source: 'CBC News', url: 'https://www.cbc.ca/webfeed/rss/rss-business' }, CTV = { source: 'CTV News', url: 'https://www.ctvnews.ca/arc/outboundfeeds/rss/category/business/' }, GLOBAL = { source: 'Global News', url: 'https://globalnews.ca/money/feed/' };
const POST = { source: 'Financial Post', url: 'https://financialpost.com/feed' }, BANK = { source: 'Bank of Canada', url: 'https://www.bankofcanada.ca/content_type/press-releases/feed/' }, DAILY = { source: 'Statistics Canada', url: 'https://www150.statcan.gc.ca/n1/rss/dai-quo/0-eng.atom' };
const DESK = [CBC, CTV, GLOBAL, POST, globe('business'), globe('investing/personal-finance'), DAILY];
// Canadian newsrooms only: these are about a household here, not about companies or other countries
const HOME = ['cbc.ca', 'ctvnews.ca', 'globalnews.ca', 'financialpost.com', 'bnnbloomberg.ca', 'thestar.com', 'moneysense.ca', 'citynews.ca'];
const PRESS = /^(cbc|ctv|global news|financial post|bnn bloomberg|the globe and mail|toronto star|the star|moneysense|citynews|the canadian press|national post|ottawa citizen|vancouver sun|calgary herald|edmonton journal|montreal gazette|winnipeg free press|bank of canada|statistics canada)/i;
// Google drops the site list from long searches, so these stay short and what comes back is checked against PRESS
const household = phrases => { const l = phrases.split(' OR '), out = []; for (let i = 0; i < l.length; i += 4) out.push(google(`(${l.slice(i, i + 4).map(w => w.includes(' ') ? `intitle:"${w}"` : 'intitle:' + w).join(' OR ')}) (${HOME.map(h => 'site:' + h).join(' OR ')}) when:30d`)); return out; };
const ABROAD = /\b(u\.?s\.?|us|american?s?|uk|u\.k\.|britain|british|london|euro(pe|pean)?|eu|china|chinese|ind(ia|ian)|ital(y|ian)|japan(ese)?|austral\w+|german\w*|french|france|vietnam\w*|brazil\w*|mexic\w+|singapore|hong kong|zillow|fed)\b/i;
const CRIME = /\b(job fair|satire|bitcoin|reit|councillors?|mnas?|wsib|quebecor|data breach|reopens?|gifts?|display|charity (on|loses|status)|clear consensus|guilty|sentenced|murder|kill(ed|ing)|convicted|stabb\w+|shooting|suspects?|thefts?|thie(f|ves)|robber\w*|shoplift\w*|police|opp|rcmp|arrest\w*|lotto|on demand|fraud\w*|dies|died|dead|fire|launder\w*|allegedly|announces? (his |her |their )?retirement|nhl|nfl|cfl|mlb|christmas tree|annual (reinvested )?capital gains distributions?)\b/i;
const only = (words, more) => ({ feeds: [...DESK, ...more], only: words, home: true });
const EVERYDAY = {
  economy: { feeds: [BANK, DAILY, { source: 'US Federal Reserve', url: 'https://www.federalreserve.gov/feeds/press_all.xml' }, cnbc(20910258), globe('business/economy'), globe('business'), CTV, POST], only: /\b(interest rates?|rates?|bank of canada|fed(eral reserve)?|central banks?|inflation|cpi|pce|prices? (rise|fall|growth|pressures?)|econom(y|ic|ies|ists?)|gdp|recession|unemployment|jobs?|payrolls?|labou?r|wages?|tariffs?|trade (deal|truce|war|deficit|surplus|talks|balance)|exports?|imports?|budget|deficit|debt|bonds?|yields?|loonie|dollar|currency|consumer (spending|confidence|price)|retail (sales|trade)|manufacturing|productivity|housing (starts|market|price)|price index|stimulus)\b/i },
  markets: { feeds: [google('(intitle:TSX OR intitle:loonie) (site:bnnbloomberg.ca OR site:ctvnews.ca OR site:financialpost.com) when:7d'), CTV, POST, globe('investing'), cnbc(100003114), cnbc(15839069), { source: 'MarketWatch', url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories' }, yh('^GSPTSE')], only: /\b(tsx|s&p|dow|nasdaq|stocks?|shares|equit(y|ies)|markets?|wall street|bay street|bonds?|yields?|treasur(y|ies)|futures|ipos?|loonie|dollar|gold|oil|crude|bitcoin|commodit(y|ies)|etfs?|earnings|dividends?|investors?|rally|sell-?off|index)\b/i },
  canada: { feeds: [globe('business'), POST, CBC, CTV, GLOBAL, google('(intitle:Canada OR intitle:Canadian OR intitle:Ottawa) site:bnnbloomberg.ca when:7d')], only: /\b(business|compan(y|ies)|ceo|deals?|merger|acqui(re|res|red|sition)|bid|takeover|bank(s|ing)?|rates?|tariffs?|trade|econom\w*|gdp|inflation|prices?|jobs?|layoffs?|strike|union|workers?|pilots?|sales|retail\w*|consumers?|shoppers?|profits?|earnings|revenue|quarter|shares|stocks?|tsx|markets?|invest\w*|billion|million|oil|gas|pipeline|energy|hydro|min(e|es|ing)|gold|copper|sawmills?|lumber|autos?|factor(y|ies)|plant|airlines?|air canada|westjet|telus|rogers|bell|bce|loblaw|shopify|bombardier|rail|cn|cpkc|housing|condo|mortgages?|tax(es)?|budget|regulator|competition bureau|osfi|cyber\w*|ai|startups?|tech)\b/i },
  top: { feeds: [CBC, CTV, GLOBAL, POST, globe('business'), globe('business/economy'), globe('investing/personal-finance'), BANK, DAILY], only: /\b(interest rates?|rate (cut|hike|increase|decision)|bank of canada|inflation|cost of living|prices?|econom(y|ic)|gdp|recession|jobs?|unemployment|layoffs?|wages?|tariffs?|trade|tax(es)?|cra|tfsa|rrsp|fhsa|pensions?|cpp|mortgages?|housing|homes?|rents?|grocer(y|ies)|food|gas(oline)?|hydro|bills?|fees?|banks?|savings?|debt|credit|budget|loonie|dollar|tsx|stocks?|markets?|retail|consumers?)\b/i, rank: true },
  housing: only(/\b(mortgages?|(housing|home|condo|real estate) (market|prices?|sales|starts|affordability|buyers?|owners?|loans?)|homebuyers?|homeowners?|new housing price index|rents?|renters?|rentals?|landlords?|tenants?|property tax(es)?)\b/i, [...household('mortgage OR mortgages OR rent OR rents OR tenants OR home sales OR home prices OR housing market'), globe('real-estate')]),
  groceries: only(/\b(grocer(y|ies|s)?(?=.*\b(prices?|pricing|costs?|bills?|inflation|afford\w*|tax(es)?|cheaper|savings?|save|spend(ing)?|relief|code of conduct|tariffs?)\b)|(prices?|costs?|cheaper|afford\w*|relief|sales tax|tariffs?)\b.*\bgrocer(y|ies|s)?|food (prices?|inflation|costs?|banks?|bills?|insecurity)|(loblaws?|sobeys|metro|no frills|costco|walmart)(?=.*\b(prices?|tax|discount|fees?|bread)\b)|restaurant prices|(beef|coffee|egg|milk|dairy|butter|chicken|produce) prices|price of (beef|coffee|eggs|food)|(dinner|holiday meal)(?=.*\b(cost|price|spend)\w*)|consumer price index|shrinkflation)\b/i, [...household('grocery OR groceries OR grocer OR grocers OR food prices OR food inflation OR Loblaw OR beef prices OR coffee prices')]),
  bills: only(/\b((hydro|electricity|energy|heating|phone|internet|power|utility|cellphone|wireless|streaming|roaming) (bills?|plans?|prices?|rates?|costs?|fees?|customers?)|(home|car|auto|tenant|property|house) insurance(?=.*\b(rates?|premiums?|costs?|freeze|cover\w*|cheaper|hike|bills?|double\w*|claims?)\b)|(rates?|premiums?|costs?)\b.*\b(home|car|auto|tenant|property) insurance|insurance (premiums?|rates?|costs?)|subscription (prices?|fees?|costs?)|junk fees|crtc)\b/i, [...household('hydro rates OR hydro bills OR electricity rates OR electricity prices OR phone plans OR wireless prices OR internet prices OR home insurance OR car insurance OR auto insurance OR insurance premiums OR CRTC')]),
  driving: only(/\b(gas(oline)? prices?|price of gas|fuel (prices?|costs?|surcharge)|pump prices?|carbon (tax|price)|(car|auto) (insurance|prices?|loans?|payments?)|(new|used) (cars?|vehicles?)|ev (rebates?|prices?|sales)|electric vehicles?|transit fares?|transit pass(es)?|parking (fees?|rates?)|airfares?|air passengers?)\b/i, [...household('gas prices OR gasoline prices OR car insurance OR used cars OR car prices OR EV rebate OR electric vehicles OR transit fares OR airfares')]),
  work: only(/\b(unemployment|layoffs?|lay(s|ing)? off|job (cuts?|losses|market|seekers?|vacancies)|jobs? (report|numbers)|jobs and salaries|(average|hourly|real|median|higher|rising|falling) (wages?|salar(y|ies)|pay)|(wages?|salar(y|ies)) (growth|rise|rose|gains?|outlook|increases?|fell|fall)|hiring|labour force|payroll employment|minimum wage|living wage|employment insurance)\b/i, [...household('unemployment rate OR jobs report OR labour market OR job losses OR unemployment OR job market OR job cuts OR layoffs OR wages OR minimum wage OR salaries OR employment insurance')]),
  saving: only(/\b(tfsas?|rrsps?|fhsas?|resps?|savings? (rates?|accounts?)|save money|gics|gic rates?|pensions?|cpp|oas|retire(d|es|e)?|retirement (savings|funds?|income|plan(s|ning)?|age|benefits?)|interest rates?|(household|consumer|credit card|personal) debts?|credit cards?|credit scores?|bank fees?)\b/i, [...household('TFSA OR RRSP OR FHSA OR RESP OR GICs OR savings account OR household debt OR credit scores OR retirement savings OR CPP')]),
  taxes: only(/\b((income|sales|federal|provincial|carbon|property|capital gains) tax(es)?|tax (credits?|returns?|refunds?|season|bills?|brackets?|breaks?|claims?|cuts?|changes?|filing|deductions?)|save taxes|taxpayers?|cra (benefits?|payments?|refunds?|debts?|my account|deadline|changes?|says|warns)|canada revenue|gst|hst|child benefit|rebates?|capital gains)\b/i, [...household('CRA OR tax return OR tax refund OR tax credit OR tax brackets OR GST OR HST OR child benefit OR capital gains')])
};
const TOPICS = {
  technology: [cnbc(19854910), globe('business/technology'), yh('XLK')],
  financials: [cnbc(10000664), canadian('bank OR banks OR insurer OR RBC OR CIBC OR Scotiabank'), yh('XLF')],
  energy: [cnbc(19836768), globe('business/industry-news/energy-and-resources'), yh('XLE')],
  materials: [{ source: 'The Northern Miner', url: 'https://www.northernminer.com/feed/' }, canadian('mining OR gold OR copper'), yh('XLB')],
  industrials: [cnbc(10000101), canadian('manufacturing OR railway OR airline OR Bombardier OR CN OR CPKC'), yh('XLI')],
  consumer: [cnbc(10000116), canadian('retailer OR retail OR grocery OR Loblaw OR consumer'), yh('XLY,XLP')],
  healthcare: [cnbc(10000108), canadian('drug OR pharma OR biotech OR drugmaker'), yh('XLV')],
  realestate: [globe('real-estate'), cnbc(10000115), yh('XLRE')],
  utilities: [canadian('utility OR hydro OR electricity OR Fortis OR grid'), yh('XLU')],
  communications: [cnbc(10000110), canadian('telecom OR Rogers OR BCE OR Telus'), yh('XLC')],
  crypto: [canadian('bitcoin OR crypto'), yh('BTC-USD,ETH-USD')]
};

/* the United States: American newsrooms, the same subjects */
const googleUs = q => ({ source: 'Google News', url: `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en` });
const NPR = { source: 'NPR', url: 'https://feeds.npr.org/1006/rss.xml' }, CBSN = { source: 'CBS News', url: 'https://www.cbsnews.com/latest/rss/moneywatch' }, NYT = { source: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Business.xml' }, NYTM = { source: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/YourMoney.xml' };
const FEDS = { source: 'US Federal Reserve', url: 'https://www.federalreserve.gov/feeds/press_monetary.xml' }, WATCH = { source: 'MarketWatch', url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories' }, PF = cnbc(21324812);
const DESK_US = [CBSN, NPR, PF, NYTM, NYT, cnbc(10000664)], HOME_US = ['cnbc.com', 'cbsnews.com', 'npr.org', 'apnews.com', 'nbcnews.com', 'usatoday.com', 'cnn.com', 'abcnews.go.com'];
const PRESS_US = /^(cnbc|cbs|npr|the new york times|ap news|associated press|the associated press|nbc|usa today|cnn|abc news|marketwatch|the wall street journal|us federal reserve|yahoo finance|reuters|bloomberg)/i;
const ABROAD_US = /\b(canad(a|ian)s?|ottawa|toronto|uk|u\.k\.|britain|british|euro(pe|pean|zone)?|eu|china|chinese|india|indian|ital(y|ian)|japan(ese)?|austral\w+|german\w*|france|french|vietnam\w*|brazil\w*|mexic\w+|singapore|hong kong|greece|greek|spain|spanish|turk\w+|russia\w*|ukrain\w+)\b/i;
// shopping guides, letters to a columnist and pages that are redone every day are not news
const NOISE_US = /^(the |\d+ |our )?(best|top|cheapest)\b|\b(affiliate|gift guide|pet insurance|coupons?|promo codes?|best (credit cards?|savings accounts?|cd rates|checking))\b|^(tracking|graphic|chart|map|poll):?\b|\bupdated daily\b|^[‘'"“]?(i['’]?m|i['’]ve|i|my|we['’]re|our)\b/i;
const householdUs = phrases => { const l = phrases.split(' OR '), out = []; for (let i = 0; i < l.length; i += 4) out.push(googleUs(`(${l.slice(i, i + 4).map(w => w.includes(' ') ? `intitle:"${w}"` : 'intitle:' + w).join(' OR ')}) (${HOME_US.map(h => 'site:' + h).join(' OR ')}) when:30d`)); return out; };
const like = (k, words, more = '') => ({ feeds: [...DESK_US, ...householdUs(words)], only: more ? new RegExp(EVERYDAY[k].only.source + '|\\b(' + more + ')\\b', 'i') : EVERYDAY[k].only, home: true });
const EVERYDAY_US = {
  economy: { feeds: [FEDS, cnbc(20910258), NYT, NPR, CBSN, WATCH], only: EVERYDAY.economy.only },
  markets: { feeds: [cnbc(100003114), cnbc(15839069), WATCH, { source: 'The Wall Street Journal', url: 'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain' }, NYT], only: EVERYDAY.markets.only },
  business: { feeds: [cnbc(10001147), NYT, CBSN, NPR, WATCH], only: EVERYDAY.canada.only },
  top: { feeds: [CBSN, NPR, NYT, PF, cnbc(20910258), cnbc(100003114), WATCH, FEDS], only: new RegExp(EVERYDAY.top.only.source + '|\\b(fed|federal reserve|irs|401\\(?k|social security|medicare|roth|treasur(y|ies)|s&p|nasdaq|dow)\\b', 'i'), rank: true },
  housing: like('housing', 'mortgage OR mortgages OR rent OR rents OR renters OR home sales OR home prices OR housing market'),
  groceries: like('groceries', 'grocery OR groceries OR food prices OR food inflation OR egg prices OR beef prices OR coffee prices', 'grocery (stores?|chains?) .*prices?|snap benefits'),
  bills: like('bills', 'electric bills OR electricity prices OR power bills OR energy bills OR phone plans OR internet prices OR home insurance OR car insurance OR insurance premiums OR streaming prices', 'electric (bills?|rates?)|(aca|health insurance) (premiums?|subsid\\w+)'),
  driving: like('driving', 'gas prices OR gasoline prices OR car insurance OR used cars OR car prices OR auto loans OR electric vehicles OR airfares'),
  work: like('work', 'unemployment rate OR jobs report OR labor market OR job market OR job cuts OR layoffs OR wages OR minimum wage OR salaries OR jobless claims', 'jobless claims|labor (market|department)|nonfarm payrolls?|payrolls'),
  saving: like('saving', '401(k) OR Roth IRA OR retirement savings OR Social Security OR savings account OR CD rates OR credit card debt OR credit scores OR emergency fund', '401\\(?k\\)?s?|roth|iras?|social security|cd rates?|high-yield savings|emergency (fund|savings)|medicare'),
  taxes: like('taxes', 'IRS OR tax refund OR tax return OR tax credit OR tax brackets OR tax deduction OR child tax credit OR capital gains', 'irs|1099|standard deduction|salt (cap|deduction)')
};
const deskUs = words => googleUs(`(${words.split(' OR ').map(w => 'intitle:' + w).join(' OR ')}) (site:reuters.com OR site:cnbc.com OR site:apnews.com OR site:marketwatch.com) when:7d`);
const TOPICS_US = {
  technology: [cnbc(19854910), { source: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml' }, yh('XLK')], financials: [cnbc(10000664), deskUs('bank OR banks OR insurer OR JPMorgan OR Citi'), yh('XLF')], energy: [cnbc(19836768), deskUs('oil OR gas OR Exxon OR Chevron'), yh('XLE')],
  materials: [deskUs('mining OR gold OR copper OR steel'), yh('XLB')], industrials: [cnbc(10000101), deskUs('manufacturing OR railroad OR airline OR Boeing OR Caterpillar'), yh('XLI')], consumer: [cnbc(10000116), deskUs('retailer OR retail OR Walmart OR Target OR consumer'), yh('XLY,XLP')],
  healthcare: [cnbc(10000108), deskUs('drug OR pharma OR biotech OR drugmaker'), yh('XLV')], realestate: [cnbc(10000115), yh('XLRE')], utilities: [deskUs('utility OR electricity OR grid OR power'), yh('XLU')], communications: [cnbc(10000110), deskUs('telecom OR Verizon OR Comcast OR streaming'), yh('XLC')], crypto: [deskUs('bitcoin OR crypto'), yh('BTC-USD,ETH-USD')]
};
const PLACE_US = /\b(alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york( city)?|nyc|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|west virginia|wisconsin|wyoming|los angeles|san francisco|chicago|boston|seattle|houston|dallas|miami|atlanta|philadelphia|denver|phoenix)(?=\W|$)/i;

const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…', eacute: 'é' };
const point = n => { try { return String.fromCodePoint(n); } catch { return ''; } };
const decode = s => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, x, d, n) => x ? point(parseInt(x, 16)) : d ? point(+d) : ENTITY[n] ?? m);
const plain = s => decode(decode(String(s || '').replace(/<!\[CDATA\[|\]\]>/g, '')).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const tag = (xml, name) => (xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i')) || [])[1] || '';
const clip = (s, n) => s.length <= n ? (!s || /[.!?…”"')]$/.test(s) ? s : s + '…') : s.slice(0, n).replace(/\s+\S*$/, '') + '…';

const PICKS = /motley fool|zacks|insider monkey|simply wall|24\/7 wall|tipranks|benzinga|gurufocus|stockstory|seeking alpha|investorplace|barchart|marketbeat|trefis/i;
const JUNK = /^(sector update|exchange-traded funds|stock market (news for|today)|equities? (mostly )?(rise|fall|higher|lower|mixed))|(out|under)perform(s|ed|ing|ance)?\b|stock performance compared|bullish or bearish|analyst estimates|\bXL[A-Z]{1,2}\b|^SPDR|interactive stock chart|latest stock news|stock price, news|\bquiz\b|newsletter|^(business|morning|evening) (brief|update|news)\b|news of the day|cease and desist|enforcement action|prohibition order|consent order|top 10 (homes|stories)|profile and biography|expression of interest|^(watch|photos?|video):|stock price (&|and|,)|\bhoroscope\b/i;
const RELEASE_TITLE = /\breceives (tsx|approval|conditional)|normal course issuer bid|\bto (speak|present) at\b|\bcompletes (acquisition|medium term|offering|exchange)|\bannounces? (final|estimated|quarterly|closing|completion|the closing)|join forces to help|\bto (host|webcast|release) .{0,30}(results|call)\b/i;
const RELEASES = /globenewswire|pr newswire|business ?wire|newsfile|accesswire|access newswire|cnw|newswire/i;
const OFFICIAL = /bank of canada|federal reserve|statistics canada/i;
const PICK_TITLE = /\b(which (stock|etf|bank|one) (is|offers|has|looks|should|wins)|which (ai |dividend |bank |tech |energy )?stock\b|breakthrough year for|(stronger|better) dividend|when to buy|buy,? (hold|sell)|bull case|bear case|could (soar|skyrocket|double|triple)|^prediction:|next leg down|steer clear|the one to watch|outpac\w+ bitcoin|\d+ etf moves|didn't spare the|history says|(best|top) .{0,30}(etfs?|stocks?|funds?)|top picks|millions of investors|warren buffett|what is going on with|too cheap to ignore|needs? to be true to buy|favou?rite stocks|stock picks|how to trade|says buy|passing up|make the stock a buy|a buy\b|top (stock|dividend) |stocks? (for|under) |worth buying|i'd buy|how much to invest|compelling case|income investors:|turned \$[\d,.]+|into more strength|what you should know|stocks? to (buy|watch|own)|(should|could) you (buy|sell|invest)|(is|are) .{2,60} (a (good )?buy|undervalued|overvalued)|good buy|better buy|buy (now|today|and hold)|here'?s (why|what) (i|you)|millionaire|undervalued|high-beta|no-brainer|\d+ .{0,40}(stocks|etfs)\b|if you('d)? invested|here'?s how i|how (to|i|i'd|couples|retirees|investors) .{0,40}(earn|turn|build|income|tfsa|rrsp|retire)|\$[\d,]+ in .{2,40}(stock|vs)|could be worth|passive income|dividend stocks?\b|best[- ]performing|catch up|top \d+|surprising call|own more than you|stock at \$|outperformed? the|price target|bull case|bought \$[\d,]+)/i;
function kindOf(source, title) {
  if (OFFICIAL.test(source)) return 'official';
  if (RELEASES.test(source) || RELEASE_TITLE.test(title)) return 'release';
  if (PICKS.test(source) || PICK_TITLE.test(title.replace(/’/g, "'"))) return 'picks';
  return 'reporting';
}
// the few releases that speak to a household, out of hundreds
const STATS = /^(consumer price index|labour force survey|gross domestic product by industry|retail trade|new housing price index|national balance sheet|payroll employment)/i;
function parseFeed(xml, feed) {
  if (feed === DAILY) return (xml.match(/<entry>[\s\S]*?<\/entry>/gi) || []).slice(0, 60).filter(e => STATS.test(plain(tag(e, 'title')))).map(e =>
    ({ title: plain(tag(e, 'title')), link: (e.match(/<link href="([^"]+)"/) || [])[1] || '', source: feed.source, dek: clip(plain(tag(e, 'summary')), 200), time: Date.parse(tag(e, 'updated')) || 0, tickers: [], about: [] }));
  return (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || []).slice(0, 40).map(it => {
    let title = plain(tag(it, 'title')), source = feed.source;
    if (source === 'Google News') {
      source = plain(tag(it, 'source')) || source;
      if (title.endsWith(' - ' + source)) title = title.slice(0, -source.length - 3);
      title = title.replace(/ - National$/, '');
    }
    const dek = feed.source === 'Google News' ? '' : clip(plain(tag(it, 'description')), 150);
    return { title, link: plain(tag(it, 'link')), source, dek: dek === title ? '' : dek, time: Date.parse(plain(tag(it, 'pubDate') || tag(it, 'dc:date'))) || 0, tickers: [], about: [] };
  });
}
/* a newsroom that has just failed is left alone for a minute and a half; its last headlines stand in if there are any */
const resting = new Map();
const loadFeed = feed => {
  const key = 'f:' + feed.url; if ((resting.get(key) || 0) > Date.now()) return memory.has(key) ? Promise.resolve(memory.get(key).value) : Promise.reject(new Error(feed.source + ' is resting'));
  return cached(key, 5 * MIN, async () => { try { const l = parseFeed(await get(feed.url, 'text', 5000), feed); if (!l.length) throw new Error(feed.source + ' sent nothing'); resting.delete(key); return l; } catch (e) { resting.set(key, Date.now() + 90e3); throw e; } });
};
/* backups: other newsrooms' own feeds, asked only when too few of the usual ones answer in time */
const own = (source, url) => ({ source, url }), BNN = own('BNN Bloomberg', 'https://www.bnnbloomberg.ca/arc/outboundfeeds/rss/?outputType=xml'), SENSE = own('MoneySense', 'https://www.moneysense.ca/feed/'), STAR = own('Toronto Star', 'https://www.thestar.com/search/?f=rss&t=article&c=business*&l=50&s=start_time&sd=desc');
const SPARE_US = [own('BBC News', 'https://feeds.bbci.co.uk/news/business/rss.xml'), NYT, NPR, CBSN, WATCH, PF];
const SPARE_CA = [BNN, SENSE, STAR, CTV, GLOBAL, CBC, globe('business')], SPARE_WORLD = [BNN, own('The Wall Street Journal', 'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain'), own('BBC News', 'https://feeds.bbci.co.uk/news/business/rss.xml'), own('CBS News', 'https://www.cbsnews.com/latest/rss/moneywatch'), own('Financial Times', 'https://www.ft.com/markets?format=rss'), cnbc(100003114), globe('business')];
const ABOUT = { technology: 'tech technology ai chip software apple microsoft google nvidia', financials: 'bank banks insurer loan credit visa rbc cibc', energy: 'oil gas energy crude opec pipeline', materials: 'gold copper mining metal lumber steel', industrials: 'airline railway manufacturing factory freight boeing bombardier', consumer: 'retail retailer consumer walmart amazon grocery shoppers', healthcare: 'drug pharma health biotech vaccine hospital', realestate: 'housing home mortgage real estate property', utilities: 'electricity power hydro utility grid', communications: 'telecom wireless media streaming netflix rogers telus', crypto: 'bitcoin crypto ether token' };
const pause = ms => new Promise(r => setTimeout(r, ms));
/* everyone is asked at once. The slow ones get two seconds, not eight; if that leaves too little to show, the backups are asked as well. Late answers are kept for the next reader */
async function gather(feeds, spare, keep, enough = 6, keepSpare = keep) {
  const got = new Map(), ask = (l, sift) => Promise.all(l.map(f => loadFeed(f).then(v => { got.set(f.url, sift(v)); }, () => {}))), all = [ask(feeds, keep)], has = () => [...got.values()].reduce((n, l) => n + l.length, 0) >= enough;
  await Promise.race([all[0], pause(2000)]);
  if (!has()) { const more = spare.filter(f => !feeds.some(x => x.url === f.url)); all.push(ask(more, keepSpare)); await Promise.race([Promise.all(all), pause(2500)]); }
  if (!got.size) await Promise.all(all); if (!got.size) throw new Error('No news source answered');
  return { lists: [...got.values()], short: feeds.some(f => !got.has(f.url)) };
}
const marked = (l, short) => { if (short) thin.add(l); return l; };

function tidy(lists, limit) {
  const seen = new Map(), oldest = Date.now() - 45 * 24 * HOUR;
  for (const it of lists.flat()) {
    if (!it.title || JUNK.test(it.title) || !/^https:\/\//.test(it.link) || it.time < oldest || it.time > Date.now() + HOUR) continue;
    const key = it.title.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 70);
    const had = seen.get(key);
    if (had) { // same story twice: keep the named publisher, merge the tickers
      had.tickers = [...new Set([...had.tickers, ...it.tickers])];
      had.about = [...new Set([...(had.about || []), ...(it.about || [])])];
      if (had.source === 'Yahoo Finance' && it.source !== 'Yahoo Finance') had.source = it.source;
      had.dek = had.dek || it.dek;
    } else seen.set(key, { ...it, tickers: [...it.tickers] });
  }
  return [...seen.values()].map(it => ({ ...it, kind: kindOf(it.source, it.title), ...(/\/(opinion|commentary)\//.test(it.link) || /^(opinion|commentary|hey,)\b/i.test(it.title) ? { opinion: true } : {}) })).sort((a, b) => b.time - a.time).slice(0, limit);
}

/* what headlines call some companies besides the start of their registered name */
const KNOWN_AS = {
  RY: ['RBC', 'Royal Bank'], TD: ['TD Bank', 'TD'], BMO: ['BMO', 'Bank of Montreal'], BNS: ['Scotiabank'], CM: ['CIBC'], NA: ['National Bank'],
  ENB: ['Enbridge'], SHOP: ['Shopify'], AAPL: ['Apple', 'iPhone'], CNR: ['CN', 'CN Rail'], CP: ['CPKC', 'Canadian Pacific'], BCE: ['BCE', 'Bell Canada'], T: ['Telus'],
  GOOG: ['Google', 'Alphabet'], GOOGL: ['Google', 'Alphabet'], META: ['Meta', 'Facebook', 'Instagram'], AMZN: ['Amazon'], MSFT: ['Microsoft'], NVDA: ['Nvidia']
};
/* first words shared by many companies and everyday speech: these need the word after them too */
const COMMON = /^(royal|canadian|national|bank|first|american|general|united|great|new|power|global|north|south|west|east|cdn|toronto|brookfield)$/i;
const FILLER = /\b(inc|corp|corporation|company|co|ltd|limited|plc|holdings|group|the|class [a-z]|cad|usd)\b\.?/gi;
async function forSymbol(symbol) {
  const crypto = symbol.match(/^([A-Z0-9]+)-(CAD|USD)$/);
  const meta = (await Promise.race([quotes([symbol]).catch(() => []), pause(1000).then(() => [])]))[0], bare = symbol.replace(/[.-].*$/, ''); // the name only sharpens the search, so nobody waits long for it
  const name = (meta?.name || KNOWN_AS[bare]?.[0] || bare).replace(FILLER, ' ').replace(/[^\w&' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const lead = (name.split(' ')[0] || '').toLowerCase();
  const company = !!meta && (meta.type === 'EQUITY' || meta.type === 'CRYPTOCURRENCY');
  const jobs = [loadFeed(yh(crypto ? crypto[1] + '-USD' : symbol, /\.(TO|V|NE|CN)$/.test(symbol)))];
  // Yahoo's search names the real publisher. Match on company name: bare tickers collide (T is AT&T, T.TO is Telus).
  if (company && lead.length > 2) jobs.push(cached('n:' + name, 5 * MIN, async () => {
    const d = await yahoo(`/v1/finance/search?q=${encodeURIComponent(name)}&quotesCount=0&newsCount=12`);
    return (d.news || []).filter(n => (n.relatedTickers || []).includes(symbol) || n.title.toLowerCase().includes(lead))
      .map(n => ({ title: plain(n.title), link: n.link, source: n.publisher, dek: '', time: n.providerPublishTime * 1000, tickers: [] }));
  }));
  /* Yahoo first. Google News joins in when Yahoo is slow, fails or has next to nothing */
  const got = []; let failed = 0; const asked = jobs.map(j => j.then(v => { got.push(v); }, () => { failed++; }));
  await Promise.race([Promise.all(asked), pause(1500)]);
  if (got.flat().length < 3) await Promise.race([Promise.all([...asked, loadFeed(google(`"${name}"${crypto ? '' : ' (stock OR shares OR earnings OR ETF)'} when:14d`)).then(v => { got.push(v); }, () => { failed++; })]), pause(2000)]);
  const short = got.length < jobs.length;
  // "about" marks stories that name the holding in the headline, not just ones filed under it. Tickers count only in capitals
  const base = symbol.replace(/[.-].*$/, ''), words = name.split(' ');
  const called = company && lead.length > 2 ? (COMMON.test(words[0]) ? words.slice(0, 2).join(' ') : words[0]).replace(/[^\w& ]/g, '') : '';
  const names = [called, ...(company || !meta && !crypto ? KNOWN_AS[base] || [] : [])].filter(Boolean);
  const byName = names.length ? new RegExp(`\\b(${names.filter(n => n.length > 3 || !/^[A-Z]+$/.test(n)).join('|') || '(?!)'})\\b`, 'i') : null;
  const exact = [base.length > 1 ? base : null, ...names.filter(n => n.length <= 4 && /^[A-Z]+$/.test(n))].filter(Boolean);
  const byTicker = new RegExp(`\\b(${exact.join('|') || symbol.replace(/[^\w]/g, '.')})\\b`);
  const named = { test: t => !!byName?.test(t) || byTicker.test(t) };
  // neither of them answered: the other newsrooms' headlines, kept only where they name the company
  if (!got.flat().length && failed) { const more = await gather([...SPARE_WORLD, CTV, POST], [], l => l.filter(i => named.test(i.title)), 1).catch(() => null); if (!more) throw new Error('No news source answered'); got.push(more.lists.flat()); }
  // a headline that spells out some other company's ticker, like "Rayonier (RYN)", was filed here by mistake
  const other = t => { const m = [...t.matchAll(/\((?:[A-Za-z]+: ?)?([A-Z]{2,5})(?:\.[A-Z]+)?\)/g)].map(x => x[1]).filter(x => !/^(ETFS?|CEO|CFO|AI|TFSA|RRSP|FHSA|IPO|EV|EVS|US|UK|EU|GDP|CPI|CRA|SEC|FDA|CAD|USD)$/.test(x)); return m.length && !m.includes(base); };
  return marked(got.flat().map(it => ({ ...it, tickers: [symbol], about: named.test(it.title) ? [symbol] : [] })).filter(it => it.about.length || !other(it.title)), short);
}
/* What several newsrooms report at once, and what is new, comes first. Order only: nothing is written or reworded. */
const STOP = new Set('a an and are as at be by for from has have how in into is it its new of on or over says than that the their this to up was what why will with canada canadian after more year amid could'.split(' '));
const words = t => new Set(t.toLowerCase().replace(/[^a-z0-9$% ]+/g, ' ').split(' ').filter(w => w.length > 2 && !STOP.has(w)).map(w => w.replace(/(ies|es|s)$/, '')));
const alike = (a, b) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n >= 3 && n / Math.min(a.size, b.size) >= 0.4; };
/* a story about one place says so, so the briefing can prefer what applies across the country. Ottawa on its own usually means the federal government. */
const PLACE = /\b(newfoundland|labrador|st\.? john's|nova scotia|n\.s\.|halifax|cape breton|new brunswick|n\.b\.|moncton|fredericton|saint john|p\.e\.i\.|prince edward island|charlottetown|maritime(s|rs)|qu[eé]bec( city)?|que\.|montr[eé]al|laval|gatineau|saint-henri|ontario|ont\.|toronto|gta|mississauga|hamilton|london(ers)?|windsor|kitchener|waterloo|guelph|peterborough|thunder bay|sudbury|kingston|manitoba(ns)?|man\.|winnipeg|saskatchewan|sask\.|regina|saskatoon|alberta|alta\.|calgary|edmonton|british columbia|b\.c\.|vancouver|surrey|victoria|kelowna|yukon|nunavut|whitehorse|yellowknife)(?=\W|$)/i;
/* surely the same story, so its key points can stand in when the first newsroom's page can't be read */
const ROUNDUP = /\b(tsx|s&p|dow|nasdaq|wall street|stocks?|markets?|futures|bitcoin)\b/i; // two reports on the market are rarely about the same hours
const twin = (a, b) => alike(a.w, b.w) && Math.abs(a.i.time - b.i.time) < 24 * HOUR && !ROUNDUP.test(a.i.title) && !ROUNDUP.test(b.i.title);
const alts = (own, others) => { const l = [...new Set(others.filter(b => b.i.source !== own.i.source && b.i.kind === 'reporting' && safe(b.i.link) && twin(own, b)).map(b => b.i.link))].slice(0, 2); return l.length ? { alt: l } : {}; };
/* one story told twice in a topic is shown once, newest first */
function once(items) { const kept = []; for (const i of items) { const w = words(i.title), k = kept.find(k => alike(k.w, w)); if (k) k.same.push({ i, w }); else kept.push({ i, w, same: [] }); } return kept.map(k => ({ ...k.i, ...alts(k, k.same) })); }
const SHUT = { 'The Globe and Mail': 2.5, 'Financial Post': 1 }; // mostly for subscribers, so a story anyone can open and preview goes ahead of these
function lead(items, limit) {
  const l = items.filter(i => i.kind !== 'picks' && i.kind !== 'release' && Date.now() - i.time < 3 * 24 * HOUR).map(i => ({ i, w: words(i.title) }));
  for (const a of l) { a.same = l.filter(b => b !== a && alike(a.w, b.w)); a.score = 2 * new Set(a.same.map(b => b.i.source).filter(s => s !== a.i.source)).size + (a.i.kind === 'official' ? 1 : 0) - (SHUT[a.i.source] || 0) - (Date.now() - a.i.time) / (10 * HOUR); }
  l.sort((a, b) => b.score - a.score);
  const out = [], gone = new Set();
  for (const a of l) { if (gone.has(a)) continue; a.same.forEach(b => gone.add(b)); out.push({ ...a.i, also: [...new Set(a.same.map(b => b.i.source).filter(s => s !== a.i.source))], ...alts(a, a.same) }); }
  return out.slice(0, limit);
}
async function everyday({ feeds, only, rank, home }, us) {
  const press = us ? PRESS_US : PRESS, abroad = us ? ABROAD_US : ABROAD;
  const got = await gather(feeds, us ? SPARE_US : home || rank ? SPARE_CA : SPARE_WORLD, l => l.filter(i => only.test(i.title) && !(us && NOISE_US.test(i.title)) && !(home && (!press.test(i.source) || abroad.test(i.title) || CRIME.test(i.title)))), home ? 3 : 8);
  const items = tidy(got.lists, rank ? 200 : 80).filter(i => (!home && !rank) || i.kind !== 'release');
  return marked((rank ? lead(items, 20) : once(items)).map(i => { const at = i.title.match(us ? PLACE_US : PLACE); return at ? { ...i, place: at[0] } : i; }), got.short);
}
async function news({ symbols, topic, q, where = 'ca' }) {
  if (where === 'both' && !symbols) { // one from each country in turn, so neither crowds the other out
    const only = topic === 'business' ? ['us'] : topic === 'canada' ? ['ca'] : q ? ['ca'] : ['ca', 'us'], got = await Promise.allSettled(only.map(w => news({ topic, q, where: w }))), l = got.filter(r => r.status === 'fulfilled').map(r => r.value); if (!l.length) throw got[0].reason;
    const out = [], had = new Set(); for (let i = 0; i < Math.max(...l.map(x => x.length)); i++) for (const x of l) if (x[i] && !had.has(x[i].link)) { had.add(x[i].link); out.push(x[i]); }
    return marked(out, l.length < only.length || l.some(x => thin.has(x)));
  }
  const us = where === 'us', daily = us ? EVERYDAY_US : EVERYDAY, industry = us ? TOPICS_US : TOPICS;
  if (!symbols && !q && Object.hasOwn(daily, topic || '')) return everyday(daily[topic], us);
  if (symbols) {
    const list = symbolList(symbols, 20);
    if (!list.length) throw new Error('No valid symbols');
    const got = await Promise.allSettled(list.map(forSymbol)), lists = got.filter(r => r.status === 'fulfilled').map(r => r.value), short = lists.length < got.length || lists.some(l => thin.has(l));
    if (!lists.length) throw new Error('No news source answered'); if (list.length === 1) return marked(tidy(lists, 40), short);
    // a busy ticker shouldn't drown the rest: up to eight reported stories each, headline mentions first
    return marked(tidy(lists.map(l => { const t = tidy([l], 60), good = t.filter(i => i.kind !== 'picks' && i.kind !== 'release').sort((a, b) => b.about.length - a.about.length || b.time - a.time).slice(0, 8); return [...good, ...t.filter(i => i.kind === 'picks' || i.kind === 'release').slice(0, 6)]; }), 120), short);
  }
  const feeds = q ? [(us ? googleUs : google)(`${q} (stock OR shares OR economy OR market) when:14d`)] : Object.hasOwn(industry, topic || '') ? industry[topic] : null;
  if (!feeds) throw new Error('Unknown topic');
  /* a backup for an industry or a search is only worth showing if it is on the subject */
  const about = words(q || ABOUT[topic] || ''), got = await gather(feeds, SPARE_WORLD, l => l, 5, l => l.filter(i => [...words(i.title)].some(w => about.has(w)))), items = tidy(got.lists, 80);
  return marked(q ? items.sort((a, b) => (a.kind === 'picks') - (b.kind === 'picks')) : once(items), got.short);
}

/* ---------- one story: what the newsroom says it is about, and three short sentences from it. Never the article itself ---------- */
const https = require('node:https'), zlib = require('node:zlib');
const ROOMS = { 'bnnbloomberg.ca': 'BNN Bloomberg', 'ctvnews.ca': 'CTV News', 'cbc.ca': 'CBC', 'globalnews.ca': 'Global News', 'financialpost.com': 'Financial Post', 'theglobeandmail.com': 'The Globe and Mail', 'thestar.com': 'Toronto Star', 'cnbc.com': 'CNBC', 'cbsnews.com': 'CBS News', 'finance.yahoo.com': 'Yahoo Finance', 'ca.finance.yahoo.com': 'Yahoo Finance', 'marketwatch.com': 'MarketWatch', 'northernminer.com': 'The Northern Miner', 'bankofcanada.ca': 'Bank of Canada', 'statcan.gc.ca': 'Statistics Canada', 'federalreserve.gov': 'US Federal Reserve' };
const roomOf = host => Object.hasOwn(ROOMS, host) ? host : Object.keys(ROOMS).find(r => host === 'www.' + r || host === 'www150.' + r) || null;
const safe = s => { try { const u = new URL(s); return u.protocol === 'https:' && !u.port && !u.username && roomOf(u.hostname) ? u : null; } catch { return null; } };
/* opens a page from the list above and nowhere else, redirects included. Yahoo sends more header than fetch accepts, hence https */
function open(u, hops = 3) {
  return new Promise((done, fail) => {
    const req = https.get(u, { maxHeaderSize: 131072, timeout: 8000, headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html,application/xml', 'Accept-Encoding': 'gzip, br' } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume(); let next = null; try { next = safe(new URL(res.headers.location, u).href); } catch { /* not an address */ }
        return next && hops ? open(next, hops - 1).then(done, fail) : fail(new Error('blocked'));
      }
      if (res.statusCode !== 200) { res.resume(); return fail(new Error(res.statusCode === 404 || res.statusCode === 410 ? 'not found' : 'blocked')); }
      const enc = res.headers['content-encoding'], body = enc === 'br' ? res.pipe(zlib.createBrotliDecompress()) : enc === 'gzip' ? res.pipe(zlib.createGunzip()) : res, parts = []; let size = 0;
      body.on('data', d => { size += d.length; if (size > 4e6) { req.destroy(); fail(new Error('blocked')); } else parts.push(d); });
      body.on('end', () => done({ url: u.href, text: Buffer.concat(parts).toString('utf8') })); body.on('error', () => fail(new Error('blocked')));
    });
    req.on('timeout', () => req.destroy(new Error('blocked'))); req.on('error', () => fail(new Error('blocked')));
    setTimeout(() => { req.destroy(); fail(new Error('blocked')); }, 9000).unref?.();
  });
}
/* a Google News link hides the newsroom's address, so the story is looked up by day and headline in the newsroom's own site map */
const DAYMAPS = {
  'BNN Bloomberg': d => [`https://www.bnnbloomberg.ca/arc/outboundfeeds/sitemap/${d || 'latest'}/?outputType=xml`],
  'CTV News': d => [`https://www.ctvnews.ca/arc/outboundfeeds/sitemap/${d || 'latest'}/?outputType=xml`],
  'Financial Post': d => d ? [`https://financialpost.com/sitemap.xml?yyyy=${d.slice(0, 4)}&mm=${d.slice(5, 7)}&dd=${d.slice(8)}`] : ['https://financialpost.com/news-sitemap.xml'],
  'Global News': d => d ? [] : ['https://globalnews.ca/news-sitemap.xml'],
  CBC: d => d ? [] : ['https://www.cbc.ca/webfeed/rss/rss-business', 'https://www.cbc.ca/webfeed/rss/rss-canada']
};
const wordsOf = s => plain(s).toLowerCase().replace(/[’']s\b/g, '').replace(/(\w)\.(?=\w\b)/g, '$1').replace(/[’'.,]/g, '').split(/[^a-z0-9à-ÿ]+/).filter(w => w.length > 2 && !/^(the|and|for|with|that|this|from|says?|are|was|how|why|what|its|has|have|will|into|out)$/.test(w));
async function direct({ title, source, time }) {
  const maps = Object.hasOwn(DAYMAPS, source || '') && DAYMAPS[source], want = new Set(wordsOf(title || '')); if (!maps || want.size < 3) return null;
  const day = n => new Date((+time || Date.now()) + n * 864e5).toISOString().slice(0, 10), days = [day(0), day(-1), day(1)].filter(d => d <= new Date().toISOString().slice(0, 10));
  const got = await Promise.all([null, ...days].flatMap(d => maps(d)).map(u => cached('m:' + u, 30 * MIN, async () => [...(await open(new URL(u))).text.matchAll(/<(?:loc|link)>\s*(?:<!\[CDATA\[)?\s*(https:[^<\]\s]+)/g)].map(m => decode(m[1]))).catch(() => [])));
  let best = null, top = 0;
  for (const link of new Set(got.flat())) {
    const slug = link.split('?')[0].replace(/\/$/, '').split('/').pop().replace(/-?\d+\.\d+$/, '').replace(/^article-/, ''), w = wordsOf(slug.replace(/-/g, ' ')); if (w.length < 3) continue;
    const hit = w.filter(x => want.has(x)).length, share = hit / w.length, cover = hit / want.size, s = share + cover; if (hit >= 3 && share >= .7 && cover >= .35 && s > top) { top = s; best = link; }
  }
  return best;
}
const meta = (h, name) => { const m = h.match(new RegExp(`<meta[^>]*(?:property|name)=["']${name}["'][^>]*>`, 'i')); return m ? plain((m[0].match(/content=(["'])([\s\S]*?)\1/i) || [])[2]) : ''; };
function linked(h) { // the facts a newsroom states about its own story
  const out = [], walk = n => { if (Array.isArray(n)) n.forEach(walk); else if (n && typeof n === 'object') { if (/article|report|blogposting/i.test(String(n['@type']))) out.push(n); if (n['@graph']) walk(n['@graph']); if (n.mainEntity) walk(n.mainEntity); } };
  for (const m of h.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { walk(JSON.parse(m[1].replace(/[\u0000-\u001f]+/g, ' '))); } catch { /* not readable */ } }
  return out.find(n => n.articleBody) || out[0] || {};
}
const FLUFF = /^(read more|more from|related|watch|listen|recommended|sign up|subscribe|with files|by |photo|image|file photo|editor|this (report|story|article|content) (by|was|is)|published|updated|the canadian press|reuters|©|copyright|share this|advertisement|join the|click here|correction|disclosure|download|have a (tip|question))|\b(newsletter|sign up|subscribe|all rights reserved|privacy policy|terms of (use|service)|cookies?|cp24\.com|ctvnews\.ca|not be published, broadcast|(this|our) (site|website|browser)|javascript|contributed to this report|follow (us|him|her) on|\d+% off|at checkout|free trial|limited time|bookmark this page|visit our|our (ai|model|portfolio|picks|experts|newsletter|app)|(stock )?portfolio is beating|readers:|promo code|sponsored|measures changes over time|detailed specifications|is (now )?available (for|at)|are (now )?available (for|at|in|on)|data in this release|revised data|table \d|one and only|more information on|catalogue number|will discontinue|will be released on)\b/i;
const ABBR = /(?:\b(?:[A-Z]|[ap]\.m|Mr|Mrs|Ms|Dr|St|Sask|Ont|Que|Alta|Man|Inc|Corp|Ltd|Co|vs|No|Jan|Feb|Aug|Sept?|Oct|Nov|Dec|Gov|Sen|Rep)\.|\b(?:[A-Z]\.){2,})\s*$/;
function sentences(text) {
  const out = []; for (const { segment } of new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)) { if (out.length && ABBR.test(out[out.length - 1])) out[out.length - 1] += segment; else out.push(segment); }
  return out.map(s => s.replace(/\s+/g, ' ').replace(/ ([.,;:!?)])/g, '$1').replace(/\( /g, '(').trim());
}
function keyPoints(paras, title, summary) {
  const want = new Set(wordsOf(title)), seen = [new Set(wordsOf(summary)), want], same = (a, b) => { const n = a.filter(w => b.has(w)).length; return n / Math.max(1, Math.min(a.length, b.size)); };
  const all = paras.flatMap((p, i) => sentences(p).map((s, k) => ({ s, i, k }))).slice(0, 80);
  const scored = all.map((o, at) => {
    const { s } = o, w = wordsOf(s); if (s.length < 45 || s.length > 230 || w.length < 6 || !/[.!”"]$/.test(s) || !/^[“"]?[A-Z0-9$]/.test(s) || FLUFF.test(s) || /\?|---|^first off|\w=RR?\b/i.test(s) || /[,”"] (he|she|they) (said|says|added|told|wrote)\b/.test(s)) return null;
    const open = (s.match(/[“]/g) || []).length !== (s.match(/[”]/g) || []).length || (s.match(/"/g) || []).length % 2; if (open) return null;
    let v = 3 * Math.exp(-at / 14) + 1.6 * w.filter(x => want.has(x)).length / Math.max(3, want.size) * 3;
    if (/\d/.test(s)) v += .9; if (/(\$|%|per cent|percentage point|basis points|billion|million)/i.test(s)) v += .8;
    if (/^(he|she|they|it|that|this|these|those|but|and|so|however|meanwhile|also|still|instead|there|his|her|their|its|we|i|you|yet|then|here|such|both|in addition|for example|on the (other hand|local level)|as elsewhere|elsewhere)\b/i.test(s)) v -= 2.2;
    const the = s.match(/^The ([a-z]+) (is|was|are|were|has|have|had|will|would|could|may|can|works?|comes?|costs?|retails?|includes?|follows?|means?)\b/); if (the) v -= want.has(the[1]) ? 1.2 : 1.8; // “The dinner retails for…”: which dinner?
    if (/^.{0,45}\b([A-Z][a-z]{3,})\s+(?:[A-Z]\w+\s+)?\1\b/.test(s)) v -= 4; // a subheading run into its sentence
    if (/^[“"]/.test(s)) v -= 1.2; if (/\b(I|we|you|our|your)\b/.test(s)) v -= .8;
    return { ...o, at, w, v };
  }).filter(Boolean).sort((a, b) => b.v - a.v), pick = [];
  for (const o of scored) { if (pick.length === 3 || o.v < 1) break; if ([...seen.slice(0, 1), ...pick.map(p => new Set(p.w))].some(b => b.size && same(o.w, b) > .6)) continue; pick.push(o); }
  return pick.sort((a, b) => a.at - b.at).map(o => o.s);
}
function readStory({ url, text: h }) {
  const ld = linked(h), host = roomOf(new URL(url).hostname), title = plain(ld.headline) || meta(h, 'og:title') || plain(tag(h, 'title')), summary = clip(meta(h, 'og:description') || meta(h, 'description') || plain(ld.description), 260);
  const paid = /"isAccessibleForFree"\s*:\s*"?false/i.test(h) || /<meta[^>]*content_tier[^>]*(locked|metered)/i.test(h);
  const names = [ld.author].flat().filter(Boolean).map(a => plain(typeof a === 'string' ? a : a.name)).filter(n => n && n.length < 60 && !/^https?:/.test(n)), by = [...new Set(names)].slice(0, 3).join(', ');
  let paras = [];
  if (!paid) {
    const clean = h.replace(/<(script|style|noscript|figure|figcaption|aside|nav|footer|header|form|table)\b[\s\S]*?<\/\1>/gi, ' '), inside = (clean.match(/<article\b[\s\S]*<\/article>/i) || [clean])[0];
    const from = x => [...x.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(m => plain(m[1].replace(/<\/?(a|b|i|em|strong|span|u|mark|abbr|sup|sub|small|time)\b[^>]*>/gi, ''))).filter(p => p.length > 40);
    paras = ld.articleBody ? [plain(ld.articleBody).replace(/\s*-{3,}[\s\S]*$/, '')] : from(inside); if (!ld.articleBody && paras.join('').length < 400) paras = from(clean);
  }
  const long = paras.join(' ').split(/\s+/).length, found = long > 90 ? keyPoints(paras, title, summary) : [], points = OFFICIAL.test(ROOMS[host]) && !found.some(p => /\d%|\$\d/.test(p)) ? [] : found;
  if (!points.length && !summary) return { ok: false, why: paid ? 'paywall' : 'not found', url };
  return { ok: true, url, site: ROOMS[host], title, byline: by === ROOMS[host] ? '' : by, published: Date.parse(ld.datePublished || meta(h, 'article:published_time')) || 0, minutes: points.length ? Math.max(1, Math.round(long / 230)) : 0, summary, points: points.length > 1 ? points : [], figures: [], how: points.length > 1 ? 'article' : 'summary', paid };
}
async function story({ alt, ...p }) {
  const first = await one(p); if (first.points?.length) return first;
  for (const u of String(alt || '').split(' ').filter(safe).slice(0, 2)) {
    const b = await one({ url: u }); if (!b.points?.length) continue;
    return { ...(first.ok ? first : { ok: true, url: first.url, site: '', title: '', byline: '', published: 0, minutes: 0, summary: '', figures: [], paid: false }), points: b.points, how: 'article', from: b.site, fromUrl: b.url };
  }
  return first;
}
async function one({ url, title, source, time }) {
  let u = safe(url);
  if (!u) { let g = null; try { g = new URL(url); } catch { /* not an address */ } if (g?.hostname !== 'news.google.com') return { ok: false, why: 'unsupported' }; u = safe(await direct({ title: String(title || '').slice(0, 200), source, time }) || ''); if (!u) return { ok: false, why: 'unsupported' }; }
  return cached('story:' + u.href, HOUR, async () => readStory(await open(u))).catch(e => ({ ok: false, why: /not found/.test(e.message) ? 'not found' : 'blocked', url: u.href }));
}

/* ---------- handler ---------- */
module.exports = async function handler(req, res) {
  const p = Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  const send = (code, body, maxAge, late = 600) => {
    res.statusCode = code;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    // browsers always ask again; Vercel's edge holds the answer so the sources aren't hammered
    res.setHeader('Cache-Control', maxAge ? 'no-cache' : 'no-store');
    if (maxAge) res.setHeader('Vercel-CDN-Cache-Control', `public, s-maxage=${maxAge}, stale-while-revalidate=${late}`);
    res.end(JSON.stringify(body));
  };
  const sendAll = (body, maxAge, late) => thin.has(body) ? send(200, body, 45, 15) : send(200, body, maxAge, late);
  if (req.method !== 'GET') return send(405, { error: 'GET only' });
  try {
    if (p.op === 'quotes') return send(200, { quotes: await quotes(symbolList(p.symbols, 90)) }, 25, 20); // a price is never handed out long after it was fetched
    if (p.op === 'history') {
      const got = await Promise.allSettled(symbolList(p.symbols, 30).map(history));
      return send(200, { history: got.filter(r => r.status === 'fulfilled').map(r => r.value) }, 1200);
    }
    if (p.op === 'chart') {
      const [symbol] = symbolList(p.symbol, 1);
      if (!symbol || !Object.hasOwn(RANGES, p.range || '')) return send(400, { error: 'Unknown symbol or range' });
      return send(200, await chart(symbol, p.range), 120);
    }
    if (p.op === 'bars') {
      const [symbol] = symbolList(p.symbol, 1);
      if (!symbol || !Object.hasOwn(RANGES, p.range || '')) return send(400, { error: 'Unknown symbol or range' });
      return send(200, await bars(symbol, p.range), 120);
    }
    if (p.op === 'about') { const [symbol] = symbolList(p.symbol, 1); return symbol ? sendAll(await about(symbol), 300) : send(400, { error: 'Unknown symbol' }); }
    if (p.op === 'business') { const [symbol] = symbolList(p.symbol, 1); return symbol ? send(200, await business(symbol), 3600, 86400) : send(400, { error: 'Unknown symbol' }); }
    if (p.op === 'screen') return !p.where || p.where === 'us' ? send(200, await screen(), 90, 60) : p.where === 'ca' ? send(200, await screenCa(), 90, 60) : send(400, { error: 'Unknown market' });
    if (p.op === 'ahead' || p.op === 'splits') {
      const got = await Promise.allSettled(symbolList(p.symbols, 30).map(p.op === 'ahead' ? ahead : splits));
      const l = got.filter(r => r.status === 'fulfilled').map(r => r.value); return send(200, { [p.op]: l }, l.length < got.length || l.some(v => thin.has(v)) ? 60 : 3600, 60);
    }
    if (p.op === 'map') return ['us', 'ca'].includes(p.where) ? sendAll(await map(p.where), 60, 60) : send(400, { error: 'Unknown market' });
    if (p.op === 'search') {
      const q = String(p.q || '').trim().slice(0, 60);
      return send(200, { results: q ? await search(q, p.near === 'ca' ? 'ca' : '') : [] }, 3600);
    }
    if (p.op === 'fx') {
      const pair = String(p.pair || '').toUpperCase(), now = new Date().toISOString().slice(0, 10);
      const dates = [...new Set(String(p.dates || '').split(','))].filter(d => DAY.test(d) && d >= '1990-01-01' && d <= now && !Number.isNaN(Date.parse(d))).sort().slice(0, 200);
      if (!PAIR.test(pair) || !dates.length) return send(400, { error: 'Unknown currency or dates' });
      return send(200, { pair, rates: await fx(pair, dates) }, 3600);
    }
    if (p.op === 'rates') return send(200, await rates(), 3600);
    if (p.op === 'figures') return send(200, { figures: p.where === 'us' ? await figuresUs() : await figures() }, 3600);
    if (p.op === 'dates') return send(200, { dates: p.where === 'us' ? await datesUs() : await dates() }, 3600);
    if (p.op === 'news') { // after a quiet spell the last page is handed over at once and a new one is made behind it; one with a newsroom missing is made again sooner
      const items = await news({ symbols: p.symbols, topic: p.topic, where: ['us', 'both'].includes(p.where) ? p.where : 'ca', q: String(p.q || '').trim().slice(0, 80) }); return send(200, { items, at: Date.now() }, thin.has(items) ? 45 : 300, 7200);
    }
    if (p.op === 'story') { const got = await story(p); return send(200, got, got.ok ? 3600 : 300); }
    return send(400, { error: 'Unknown request' });
  } catch (err) {
    return send(502, { error: String(err.message || err) });
  }
};
