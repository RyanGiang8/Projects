/* My Budget: holdings. Reads what someone owns from a brokerage statement, a screenshot of a broker's app, or an export.
   Columns are named differently everywhere, so a row is trusted when its own numbers agree: shares × price = value */
import { linesOf } from './read.js';

const CODE = /^(CAD|USD|EUR|GBP|GBX|AUD|JPY|CHF|HKD|SEK|DKK|NOK)$/, NOT = new Set('CAD USD EUR GBP GBX AUD JPY CHF HKD ETF INC CORP LTD PLC CO CL A B COM ADR REIT FUND SHS UNIT UNITS QTY TOTAL CASH TFSA RRSP FHSA RESP RRIF LIRA IRA ROTH BUY SELL DIV GAIN LOSS N/A NA NEW THE OF ON AND US CA'.split(' '));
const TICK = /^\^?[A-Z]{1,5}(?:[.\-/][A-Z]{1,3}){0,2}$/, NUM = /^\(?[-+]?(?:US|CA|C)?\$?[-+]?\d[\d,]*(?:\.\d+)?\)?%?$|^\(?[-+]?(?:US|CA|C)?\$?\.\d+\)?%?$/;
const SKIP = /^\W*(sub-?total|total|cash|money market|account (value|balance)|opening|closing|net (worth|assets)|page \d|encaisse|solde|book value|market value)\b/i, WORDS = [/\b(holdings?|positions?|portfolio|placements)\b/i, /\b(quantity|qty|shares|units|quantit[eé]|parts)\b/i, /\b(market|book|current|marchande?|comptable)\s+(value|price|cost)|valeur (marchande|comptable)/i, /\b(average|avg|unit|cost basis|co[uû]t)\b/i, /\b(symbol|ticker|cusip|security|securities|symbole|titre)\b/i, /\bunreali[sz]ed|gain\/loss/i];
const FIXED = /\bGIC\b|\bCPG\b|\bT-?BILLS?\b|\bBONDS?\b|\bDEBENTURE|\bDUE \d|\bMATUR|\d(?:\.\d+)?% .*20\d\d/i, OPTION = /\b(CALL|PUT)\b.*\d/i, DATED = /^\s*(20\d\d[-/]\d|\d{1,2}[-/]\d{1,2}\b|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2}\b)/i;
const n = s => { const v = +String(s).replace(/[^\d.]/g, ''); return /^\(|-/.test(s) ? -v : v; }, near = (q, p, v) => q > 0 && p > 0 && v > 0 && Math.abs(q * p - v) <= .02 + q * .0056 + p * .00006 + v * .0002;
const moneyOf = text => /\b(u\.?s\.? dollars?|usd|us\$|united states dollars?|dollars? am[eé]ricains?)\b|US\$/i.test(text) ? /\b(canadian dollars?|cad|dollars? canadiens?)\b|C\$/i.test(text) ? '' : 'USD' : /\b(canadian dollars?|cad|dollars? canadiens?)\b|(CA|C)\$/i.test(text) ? 'CAD' : /\b(euros?|eur)\b|€/i.test(text) ? 'EUR' : /\b(sterling|gbp|pence|gbx)\b|£/i.test(text) ? 'GBP' : '';
const tidy = s => s.replace(/\((USD|CAD|US|CA|EUR|GBP)\)/gi, ' ').replace(/\b(USD|CAD|EUR|GBP)\b/g, ' ').replace(/[|_~]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\W]+|[\s,;:.\-(]+$/g, '').trim();

/* which number is which. head: the order the columns are named in, when they are */
function sort(nums, head) {
  const trio = []; nums.forEach((q, i) => nums.forEach((p, j) => nums.forEach((v, k) => { if (i !== j && j !== k && i !== k && i < k && near(q, p, v)) trio.push({ i, j, k }); })));
  if (!trio.length) {
    // the share count was smudged, but cost and value each give it, and they agree
    for (let i = 0; i + 3 < nums.length; i++) { const [a, b, p, v] = nums.slice(i, i + 4), x = b / a, y = v / p; if (a > 0 && p > 0 && x > 0 && Math.abs(x - y) <= .01 / a + .01 / p + y * .0006) { const q = Math.abs(x - Math.round(x)) < .004 ? Math.round(x) : +((x + y) / 2).toFixed(4); return { shares: q, avg: a, price: p, value: v, sure: true, worked: true }; } }
    return null;
  }
  // the same two numbers multiplied the other way round: shares come first unless the headings say the price does
  const priceFirst = head && head.indexOf('price') >= 0 && head.indexOf('price') < head.indexOf('qty'), set = trio.filter(t => priceFirst ? t.i > t.j : t.i < t.j), use = set.length ? set : trio, qi = use[0].i, q = nums[qi], own = use.filter(t => t.i === qi).sort((a, b) => a.k - b.k);
  const costFirst = head ? !(head.indexOf('value') >= 0 && head.indexOf('cost') > head.indexOf('value')) : true;
  if (own.length > 1) { const [a, b] = own, c = costFirst ? a : b, m = costFirst ? b : a; return { shares: q, avg: nums[c.j], price: nums[m.j], value: nums[m.k], sure: !!head || nums.some(g => Math.abs(g - (nums[m.k] - nums[c.k])) < .03 && Math.abs(g) > .03) }; }
  // one pair of the row was misread. When the headings put the cost first and figures follow this pair, the pair is the cost
  const only = own[0], after = nums.slice(only.k + 1).filter(x => x > 0); if (head && head.includes('cost') && costFirst && after.length >= 2) { const v = after.find(x => x / q > nums[only.j] / 20 && x / q < nums[only.j] * 50 && x > nums[only.j]) ?? null; return { shares: q, avg: nums[only.j], price: v ? v / q : null, value: v, sure: true }; }
  const t = own[0], price = nums[t.j], value = nums[t.k], left = nums.filter((x, i) => ![t.i, t.j, t.k].includes(i) && x > 0), gain = nums.filter((x, i) => ![t.i, t.j, t.k].includes(i));
  // what is left may be the whole cost or the cost of one. A gain beside it settles which
  for (const c of left) { if (gain.some(g => g !== c && Math.abs(value - c - g) < .03)) return { shares: q, avg: c / q, price, value, sure: true }; if (gain.some(g => g !== c && Math.abs(value - c * q - g) < .05 + q * .006)) return { shares: q, avg: c, price, value, sure: true }; }
  if (left.length && (!head || head.includes('cost'))) { const c = left[0], whole = Math.abs(Math.log(c / value)), each = Math.abs(Math.log(c / price)); return { shares: q, avg: whole <= each ? c / q : c, price, value, sure: !!head && Math.abs(whole - each) > .7 }; }
  return { shares: q, avg: null, price, value, sure: true };
}
const COLS = [['qty', /quantity|qty|shares|units|quantit/i], ['cost', /average|avg|book|cost|co[uû]t|purchase price/i], ['value', /market value|current value|valeur marchande|\bvalue\b/i], ['price', /market price|last price|current price|closing price|\bprice\b|\bprix\b/i]];
function heading(text) {
  const at = []; let t = text; for (const [k, re] of COLS) { const m = re.exec(t); if (m) { at.push([k, m.index]); t = t.slice(0, m.index) + '#'.repeat(m[0].length) + t.slice(m.index + m[0].length); } }
  return at.length >= 2 && !/\d{2}/.test(text) ? at.sort((a, b) => a[1] - b[1]).map(x => x[0]) : null;
}
/* the ticker and the name in the words of a row */
function named(text, table) {
  const cells = text.split(/\s{2,}/).map(c => c.trim()).filter(Boolean), ok = s => TICK.test(s) && !NOT.has(s);
  let m = /\(?\b(TSXV?|TSE|NYSE|NASDAQ|CBOE|NEO|ARCA)\s?:\s?([A-Z.\-]{1,8})\)?/.exec(text), symbol = m ? m[2] : (/\(([A-Z][A-Z.\-]{0,7})\)/.exec(text) || [])[1]; if (symbol && !ok(symbol)) symbol = '';
  if (!symbol && table && cells.length > 1 && /^[A-Za-z]{2,5}$/.test(cells[0]) && ok(cells[0].toUpperCase())) { symbol = cells[0].toUpperCase(); cells[0] = symbol; }
  let toronto = m && /^(TSX|TSE)/.test(m[1]); if (!symbol) symbol = cells.find(ok) || '';
  const name = tidy(cells.filter(c => c !== symbol).join(' ').replace(m?.[0] || '\u0000', ' ').replace(symbol ? `(${symbol})` : '\u0000', ' '));
  return { symbol: symbol.replace('/', '-'), name, toronto };
}
const row = o => ({ symbol: '', name: '', shares: 0, avg: null, price: null, value: null, currency: '', trades: null, flags: [], fixed: false, on: true, ...o });

export function fromPages(pages) {
  const lines = pages.flatMap((p, i) => linesOf(p, i)), all = lines.map(l => l.text).join('\n'), told = WORDS.filter(w => w.test(all)).length; if (!lines.length) return null;
  if (!/market value|holdings|positions/i.test(all) && /sub-?total|\b(hst|gst|pst|tip|visa|debit)\b/i.test(all)) return null; // a receipt multiplies too
  const base = lines.map(l => /(all|values?|amounts?|reported|expressed|shown).{0,40}\b(canadian|cad|u\.?s\.?|usd)\b/i.test(l.text) ? moneyOf(l.text) : '').find(Boolean) || '';
  const rows = [], notes = []; let money = '', head = null, solid = 0, since = 0;
  lines.forEach((l, i) => {
    const text = l.text.replace(/\s+([.,]\d)/g, '$1'), tokens = text.split(/\s+/), has = /\d/.test(text); if (!tokens.length) return;
    const h = heading(text); if (h) { head = h; return; }
    if (/^\W*(dividends?|activity|transactions?|trades?|income|deposits)\b/i.test(text) && !has) head = null;
    if (!has || tokens.length < 12 && moneyOf(text) && !/\d+\.\d/.test(text)) { const c = moneyOf(text); if (c && /dollar|holding|account|securities|currency|devise|compte|^\W*(CAD|USD)\W*$/i.test(text)) money = c; if (!has) return; }
    if (/^\W*(sub-?|grand )?total\b/i.test(text)) { // the file's own total shows whether a row was missed
      const part = rows.slice(since).filter(r => r.value), sum = part.reduce((s, r) => s + r.value, 0), says = tokens.filter(t => NUM.test(t) && !/%/.test(t)).map(n).filter(x => x > 0); since = rows.length;
      if (part.length && says.length && !says.some(x => Math.abs(x - sum) <= .06 + sum * .0004)) notes.push([sum, says[says.length - 1]]);
      return;
    }
    if (SKIP.test(text) || DATED.test(text)) return;
    // a broker's app: the shares in words, the value on this line or the one above
    const said = /(\d[\d,]*(?:\.\d+)?)\s*(shares?|units?|actions|parts)\b/i.exec(text);
    if (said) {
      const up = lines[i - 1]?.text || '', cash = s => [...s.matchAll(/(?:US|CA|C)?\$\s?(\d[\d,]*\.\d{2})/g)].map(m => n(m[1])), here = cash(text), v = here[0] ?? cash(up)[0]; if (!v) return;
      const rest = text.replace(said[0], '  ').replace(/[-+]?\(?\$?[\d,.]+%?\)?/g, '  '), a = named(rest), b = named(up.replace(/(?:US|CA|C)?\$\s?[\d,.]+/g, '  ')), q = n(said[1]);
      rows.push(row({ symbol: a.symbol || b.symbol, name: b.name || a.name, shares: q, price: v / q, value: v, currency: moneyOf(up + ' ' + text) || money || base })); solid++; return;
    }
    // the figures are the run of numbers after the last word; a name may hold numbers of its own ("S&P 500")
    let from = 0; tokens.forEach((t, k) => { if (/[A-Za-z]/.test(t) && !NUM.test(t) && !CODE.test(t) || /^20\d\d-\d\d(-\d\d)?$/.test(t)) from = k + 1; });
    const after = tokens.slice(from), words = text.split(/(\s+)/), figures = l => l.filter(t => NUM.test(t) && !/%/.test(t)).map(n); let got = sort(figures(after), head), label = tokens.slice(0, from).join(' ');
    if (!got) { got = sort(figures(tokens), head); if (got) label = tokens.filter(t => !NUM.test(t)).join(' '); }
    if (!got && from && (head || told >= 3) && figures(after).filter(x => x > 0).length >= 3) got = { shares: figures(after)[0], avg: null, price: null, value: null, odd: true };
    if (!got || !from) return;
    let cut = '', c = 0; for (const w of words) { if (w.trim()) { if (c >= from) break; c++; } cut += w; } // keeps the gaps between columns
    const who = named(cut.trim(), !!head), currency = tokens.find(t => CODE.test(t)) || moneyOf(label) || money || base;
    if (!who.symbol && (who.name.length < 3 || got.odd)) return;
    if (got.odd) { rows.push(row({ ...who, ...got, currency, on: false, flags: ['These numbers don’t agree with each other. Check them, then tick it'] })); return; }
    if (got.sure && (told || who.symbol)) solid++; else if (who.symbol && currency) solid++;
    rows.push(row({ ...who, ...got, currency, fixed: FIXED.test(label), flags: got.worked ? ['The number of shares was hard to read, so it was worked out from the value and the price'] : got.avg != null && !got.sure ? ['Check the cost. The file doesn’t say which number it is'] : [], ...(OPTION.test(label) ? { on: false, option: true, symbol: '', flags: ['Options can’t be followed here, so it’s left out'] } : {}) }));
  });
  return rows.length && (told >= 2 || solid >= 2 && solid * 2 >= rows.length) ? { kind: 'holdings', rows, notes: [], off: notes } : null;
}

const HEAD = { account: /^(account|acct|registration|compte)( ?(type|name|nickname|number|no\.?|#))?$/i, symbol: /^(symbol|ticker|symbole)/i, name: /^(security|name|description|company|holding|investment|titre)/i, qty: /^(quantity|qty|shares|units|quantit)/i, avg: /(average|avg|unit).*(price|cost)|(price|cost).*(average|avg|per share|each)/i, cost: /cost basis|book (value|cost)|total cost/i, price: /^(last|market|current|closing)?\s*price|^prix/i, value: /market value|current value|^value$/i, currency: /currency|devise|^ccy$/i, action: /^(action|activity|type|transaction type|side|transaction)$/i, date: /date/i, fee: /commission|fee/i, amount: /^(net |total |gross |settlement )?(amount|proceeds)/i, exchange: /exchange|market$/i };
function table(text) {
  const out = []; let r = [''], q = false; const sep = (text.split('\n').find(l => /\d/.test(l) || l.includes(',')) || '').includes('\t') ? '\t' : /^[^,\n]*;[^\n]*;/m.test(text) ? ';' : ',';
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"') { if (text[i + 1] === '"') { r[r.length - 1] += '"'; i++; } else q = false; } else r[r.length - 1] += c; } else if (c === '"') q = true; else if (c === sep) r.push(''); else if (c === '\n') { out.push(r); r = ['']; } else if (c !== '\r') r[r.length - 1] += c; }
  out.push(r); return out.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
}
export function fromCsv(text) {
  const all = table(text.replace(/^\ufeff/, '')), at = all.findIndex((r, i) => i < 25 && r.some(c => HEAD.qty.test(c)) && r.some(c => HEAD.symbol.test(c) || HEAD.name.test(c))); if (at < 0) return null;
  const col = {}, held = []; all[at].forEach((h, i) => { if (HEAD.account.test(h)) return void held.push(i); for (const k of ['symbol', 'avg', 'cost', 'value', 'price', 'qty', 'currency', 'action', 'fee', 'exchange', 'date', 'amount', 'name']) if (col[k] === undefined && HEAD[k].test(h)) { col[k] = i; break; } });
  const sums = all[at].map((h, i) => HEAD.amount.test(h) ? [/^net/i.test(h) ? 0 : 1, i] : null).filter(Boolean).sort((a, b) => a[0] - b[0]).map(x => x[1]); // the net amount first: some files leave the others at zero
  const get = (r, k) => col[k] === undefined ? '' : r[col[k]] || '', num = s => /\d/.test(s) ? n(s.replace(/[^\d.,()\-]/g, '')) : null, body = all.slice(at + 1), notes = [], base = moneyOf(all.slice(0, at).flat().join(' ')); let rows = [];
  const who = r => ({ symbol: (get(r, 'symbol').toUpperCase().match(/[A-Z0-9][A-Z0-9.\-]*/) || [''])[0], name: tidy(get(r, 'name')), currency: get(r, 'currency').toUpperCase().match(/[A-Z]{3}/)?.[0] || moneyOf(r.join(' ')) || base, toronto: /TSX|toronto/i.test(get(r, 'exchange')), account: held.map(i => r[i] || '').join(' ').trim() });
  if (col.action !== undefined && col.date !== undefined) {
    // a list of trades: the holding is what they add up to
    const by = new Map(), divs = []; let other = 0;
    for (const r of body) {
      const act = get(r, 'action'), type = /buy|bought|achat|purchase|reinvest|drip/i.test(act) ? 'buy' : /sell|sold|vente/i.test(act) ? 'sell' : '', q = Math.abs(num(get(r, 'qty')) || 0), p = Math.abs(num(get(r, 'price')) || 0), d = get(r, 'date').match(/20\d\d-\d\d-\d\d/)?.[0] || day(get(r, 'date'));
      const w = who(r), k = (w.symbol || w.name) + w.currency + w.account, told = act + ' ' + get(r, 'name'), held_ = !type && /withh|retenue|\bnra\b/i.test(told) || !type && /\btax\b|imp[oô]t/i.test(act), paid = !type && (held_ || /dividend|distribution|\bdiv\b|dividende/i.test(act)) ? (v => held_ ? -Math.abs(v) : /revers|correct|cancel|annul/i.test(told) ? -Math.abs(v) : v)(sums.map(i => num(r[i] || '')).find(v => v) ?? num(get(r, 'value')) ?? q * p) : 0; // tax held back, or one taken back, comes off
      if (paid && d && (w.symbol || w.name)) { divs.push([k, { date: d, amount: Math.round(paid * 100) / 100 }, w]); continue; }
      if (!type || !q || !d || !(w.symbol || w.name)) { other++; continue; }
      if (!by.has(k)) by.set(k, row({ ...w, trades: [] })); by.get(k).trades.push({ date: d, type, shares: q, price: p, fee: Math.abs(num(get(r, 'fee')) || 0) });
    }
    const net = new Map(); for (const [k, x, w] of divs) { if (!net.has(k)) net.set(k, { w, l: [] }); const l = net.get(k).l, same = l.find(y => y.date === x.date && Math.sign(y.amount) !== Math.sign(x.amount)); if (same) same.amount = Math.round((same.amount + x.amount) * 100) / 100; else l.push(x); }
    for (const [k, { w, l }] of net) {
      for (const x of l.filter(x => x.amount < 0)) { const y = l.filter(y => y.amount >= -x.amount - .005 && y.date <= x.date).sort((a, b) => a.date < b.date ? 1 : -1)[0]; if (y) y.amount = Math.round((y.amount + x.amount) * 100) / 100; else other++; }
      const good = l.filter(x => x.amount > 0); if (!good.length) continue; if (!by.has(k)) by.set(k, row({ ...w, trades: [], only: true })); by.get(k).divs = good; // dividends on something bought before this file begins
    }
    rows = [...by.values()]; if (!rows.length) return null;
    for (const h of rows) { let s = 0, c = 0, short = false; h.trades.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.type === 'buy' ? -1 : 1); for (const t of h.trades) if (t.type === 'buy') { s += t.shares; c += t.shares * t.price + t.fee; } else { if (t.shares > s + 1e-6) short = true; c -= s ? c / s * Math.min(s, t.shares) : 0; s = Math.max(0, s - t.shares); } h.shares = +s.toFixed(6); h.avg = s ? c / s : 0; h.price = h.trades.at(-1)?.price ?? null; if (short) { h.on = false; h.flags.push('More was sold than bought here, so earlier trades are missing'); } }
    if (other) notes.push(`${other === 1 ? '1 line that isn’t a trade was' : `${other} lines that aren’t trades were`} left out, such as deposits.`);
    return { kind: 'holdings', rows, notes };
  }
  for (const r of body) {
    const w = who(r), q = num(get(r, 'qty')); if (!(q > 0) || !(w.symbol || w.name) || SKIP.test(w.symbol || w.name)) continue;
    const c = num(get(r, 'cost')), a = num(get(r, 'avg')), v = num(get(r, 'value')), p = num(get(r, 'price')) ?? (v ? v / q : null), label = w.name + ' ' + w.symbol;
    rows.push(row({ ...w, shares: q, avg: a ?? (c != null ? c / q : null), price: p, value: v ?? (p ? p * q : null), fixed: FIXED.test(label), ...(OPTION.test(label) ? { on: false, option: true, symbol: '', flags: ['Options can’t be followed here, so it’s left out'] } : {}) }));
  }
  return rows.length ? { kind: 'holdings', rows, notes } : null;
}
const day = s => { const t = Date.parse(s); if (Number.isNaN(t)) return ''; const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/* ---------- finding each one on an exchange ----------
   One ticker can be three different things: RY in New York, RY.TO in Toronto, AAPL as a Canadian receipt. The currency
   and the price printed on the statement tell them apart. feed: { quotes(symbols) → [quote], search(text) → [result] } */
const PRIVATE = /\d{5,}|\d{3,}[- ]\d{3,}|^\W*401\b|\b(TFSA|RR(SP|IF)|SRSP|RESP|FHSA|RDSP|LI(RA|F)|IRA|ROTH|401\(?K|ACCOUNT|A\/C|CLIENT)\b/i; // may name a person or an account: never sent out to be looked up
const CADS = ['.TO', '.NE', '.V', '.CN'];
export async function match(rows, feed) {
  const forms = r => { const s = r.symbol; if (!s || /^[A-Z]{0,3}\d{5,}(-\d+)?$/.test(s)) return []; /* an account number, not a ticker */ if (/\.(TO|NE|V|CN|L|PA|DE|AS)$|-(USD|CAD)$/.test(s)) return [s]; const b = s.replace(/\.(?=[A-Z]{1,3}$)/, '-'); return [...(r.currency === 'USD' || r.toronto ? [] : CADS.map(x => b + x)), ...(r.currency === 'CAD' ? [] : [b]), ...(r.toronto ? [b + '.TO'] : []), ...(r.currency === 'GBP' || r.currency === 'GBX' ? [b + '.L'] : [])]; };
  const book = new Map(), ask = async l => { l = [...new Set(l)].filter(s => !book.has(s)); for (let i = 0; i < l.length; i += 60) try { for (const q of await feed.quotes(l.slice(i, i + 60))) book.set(q.symbol, q); } catch { throw new Error('offline'); } };
  const fits = (r, q) => q && q.price > 0 && (!r.currency || q.currency === r.currency || r.currency === 'GBX' && q.currency === 'GBp'), far = (r, q) => r.price ? Math.abs(Math.log(q.price / r.price)) : .3;
  const best = (r, list) => list.map(s => book.get(s)).filter(q => fits(r, q)).map((q, i) => [Math.round(far(r, q) * 8), i, q]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0]?.[2];
  await ask(rows.filter(r => !r.fixed && !r.option).flatMap(forms));
  await Promise.all(rows.map(async r => {
    if (r.option) return;
    if (r.fixed) { r.custom = true; if (r.currency === 'GBX') r.currency = 'GBp'; return; }
    let q = best(r, forms(r)), guessed = false;
    if (!q || r.price && far(r, q) > 1) {
      const words = r.name.replace(/\b(INC|CORP|CORPORATION|LTD|CO|PLC|COM|CL(ASS)? [A-C]|SUB(ORDINATE)? ?V(TG|OTING)?|SHARES?|SHS|UNITS?|ORD|NEW|ADR)\b\.?/gi, ' ').replace(/[^\p{L}\p{N}&. ]/gu, ' ').replace(/\s+/g, ' ').trim(); let hits = [];
      for (const t of [words, words.split(' ').slice(0, 3).join(' ')]) { if (t.length < 3 || hits.length || PRIVATE.test(r.name)) continue; try { hits = (await feed.search(t)).filter(h => !/INDEX|CURRENCY|FUTURE/.test(h.type)).map(h => h.symbol); } catch { /* asked by hand below */ } }
      // the search favours New York. The same letters in Toronto are looked at too when the holding is in Canadian dollars
      const more = r.currency === 'CAD' ? hits.filter(s => !/\./.test(s)).slice(0, 4).map(s => s + '.TO') : []; await ask([...hits.slice(0, 8), ...more]);
      const g = best(r, [...hits, ...more]); if (g && (!q || far(r, g) < far(r, q))) { q = g; guessed = true; }
    }
    if (!q) { r.symbol ||= ''; r.lost = true; r.on = false; r.flags.unshift('Not found on an exchange. Enter its ticker, or leave it out'); return; }
    r.symbol = q.symbol; r.name = q.name || r.name; r.currency = q.currency; r.found = true;
    if (r.price && far(r, q) > .7) r.flags.unshift(`The file’s price is far from today’s. Check that ${q.symbol} is the right one`); else if (guessed) r.flags.unshift('Matched by its name. Check the ticker');
  }));
  // the same thing held in two accounts is one holding here
  const out = []; for (const r of rows) { const was = r.found && out.find(x => x.found && x.symbol === r.symbol && (x.account || '') === (r.account || '') && !x.trades && !r.trades); if (!was) { out.push(r); continue; } const s = was.shares + r.shares; was.avg = was.avg != null && r.avg != null ? (was.avg * was.shares + r.avg * r.shares) / s : null; was.shares = +s.toFixed(6); was.flags = [...new Set([...was.flags, ...r.flags, 'In more than one account, so the shares were added together'])]; }
  for (const r of out) if (r.avg == null && !r.trades) { r.avg = r.price; r.flags.push('No cost shown, so its gain starts from this price. Enter what you paid if you know it'); }
  return out;
}
