/* My Budget: finds transactions in bank exports, statements, receipts and screenshots.
   Pure reading: words with their places on the page go in, rows come out. Nothing in here touches the page or the network.
   A row is { date, desc, amount, move, notes, flags }. amount is below zero for money out. Whatever can't be told for sure
   is left empty or named in flags; no figure is ever filled in. */
import { readBank, parseCsv, home } from './store.js';

const cents = n => Math.round(n * 100) / 100 || 0;
const pad = n => String(n).padStart(2, '0');
const isoOf = (y, m, d) => { const x = new Date(y, m - 1, d, 12); return x.getMonth() === m - 1 && x.getDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null; };
const shift = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return isoOf(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
const plain = s => String(s ?? '').normalize('NFKC').replace(/[\u2212\u2013\u2014\u2010\u2011]/g, '-').replace(/[\u2018\u2019]/g, '\'').replace(/\s+/g, ' ');
const flat = s => plain(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const dollars = n => '$' + Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/* ---------- words and lines ---------- */
/* text kept in columns by spaces, as if every letter were 6 wide and every line 12 high. For tests and pasted text */
export function pageFromText(text) {
  const words = [];
  text.replace(/\t/g, '    ').split(/\r?\n/).forEach((l, n) => { for (const m of l.matchAll(/\S+/g)) words.push({ s: plain(m[0]), x0: m.index * 6, x1: (m.index + m[0].length) * 6, y0: n * 12, y1: n * 12 + 10, c: 100 }); });
  return { width: 600, words };
}
/* the text items of a PDF page, already turned to the page's own way up: { str, x, y, w, h } with y at the baseline from the top */
export function pageFromPdf(items, width) {
  const words = [], seen = new Set();
  for (const it of items) {
    const str = plain(it.str); if (!str.trim() || !it.h) continue;
    // widths are only known for the whole item, so share them out by letter
    const wide = c => /[ilI.,:;'|!()\-\s]/.test(c) ? .55 : /[MWmw@%]/.test(c) ? 1.45 : 1, all = [...str].reduce((s, c) => s + wide(c), 0) || 1;
    let at = 0, w = null;
    const flush = () => { if (!w) return; const k = `${w.s}|${Math.round(w.x0)}|${Math.round(w.y0)}`; if (!seen.has(k)) { seen.add(k); words.push(w); } w = null; };
    for (const c of str) {
      const x0 = it.x + it.w * at / all; at += wide(c); const x1 = it.x + it.w * at / all;
      if (c === ' ') flush(); else if (w) { w.s += c; w.x1 = x1; } else w = { s: c, x0, x1, y0: it.y - it.h * .8, y1: it.y + it.h * .2, c: 100 };
    }
    flush();
  }
  // some makers set every letter on its own: letters that touch are one word
  words.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const out = [];
  for (const w of words) {
    const p = out[out.length - 1], h = w.y1 - w.y0;
    if (p && Math.abs(p.y0 - w.y0) < h * .15 && w.x0 - p.x1 < h * .09 && w.x0 - p.x1 > -h * .3) { p.s += w.s; p.x1 = w.x1; } else out.push(w);
  }
  return { width, words: out };
}
const CENT = /\d[.,]\d{2}(?!\d)/;
const mid = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
export function linesOf(page, n = 0) {
  const words = page.words.filter(w => /[\p{L}\p{N}$+\-()]/u.test(w.s)), h = mid(words.map(w => w.y1 - w.y0)) || 10, lines = [];
  for (const w of words.map(w => ({ ...w, y: (w.y0 + w.y1) / 2 })).sort((a, b) => a.y - b.y)) {
    // a line is a run of words whose middles sit level. Look back a little: neighbours can differ in size
    const l = lines.slice(-3).reverse().find(l => Math.abs(l.y - w.y) < Math.max(h, Math.min(l.h, w.y1 - w.y0)) * .45);
    if (l) { l.words.push(w); l.y += (w.y - l.y) / l.words.length; l.h = Math.max(l.h, w.y1 - w.y0); } else lines.push({ y: w.y, h: w.y1 - w.y0, words: [w] });
  }
  // how far apart words stand here, so a wider gap can be told from an ordinary space
  const gaps = lines.flatMap(l => { const s = [...l.words].sort((a, b) => a.x0 - b.x0); return s.slice(1).map((w, i) => w.x0 - s[i].x1).filter(g => g > 0 && g < h * 1.6); }), wide = Math.max(h * 1.15, mid(gaps) * 1.9);
  return lines.sort((a, b) => a.y - b.y).map(l => dress(l.words, n, l.y, l.h, h, wide));
}
function dress(words, page, y, h, typical, wide = typical * 1.15) {
  words = [...words].sort((a, b) => a.x0 - b.x0);
  let text = ''; const at = [];
  words.forEach((w, i) => {
    if (i) { const gap = w.x0 - words[i - 1].x1, s = gap > wide ? '  ' : ' '; for (const _ of s) at.push(i); text += s; }
    for (const _ of w.s) at.push(i); text += w.s;
  });
  return { words, text, at, page, y, h, typical, wide, x0: words[0].x0, x1: words[words.length - 1].x1 };
}
const cells = l => { const out = []; let c = null; l.words.forEach((w, i) => { if (c && w.x0 - l.words[i - 1].x1 <= l.wide) c.push(w); else out.push(c = [w]); }); return out; };

/* ---------- amounts ---------- */
const CODES = 'USD|EUR|GBP|JPY|AUD|MXN|CHF|HKD|CNY|INR|NZD|SEK|DKK|NOK|THB|KRW|PHP|VND';
const EN = String.raw`(?:\d{1,3}(?:,\s?\d{3})+|\d+)\.\d{2}`, FR = String.raw`(?:\d{1,3}(?:[ .]\d{3})+|\d+),\d{2}`;
const moneyRe = comma => new RegExp(String.raw`(?<![\d.,#A-Za-z])(\(|[-+]\s?(?=\$)|[-+])?((?:CA|US|C)?\$|CAD ?\$?)?\s?([-+](?=\d))?(${comma ? FR : EN})(?![\d%]|\s?%|[.,]\d)(\s?\$)?(\))?(\s?-(?=\s|$))?(\s{0,3}(?:CR|DR|CT|DT)(?![A-Za-z]))?`, 'g');
/* foreign: an amount in another currency, printed beside the one that was charged */
function moneys(l, comma) {
  const out = [];
  for (const m of l.text.matchAll(moneyRe(comma))) {
    const from = m.index, to = from + m[0].trimEnd().length, digits = from + m[0].indexOf(m[4]);
    const before = l.text.slice(0, from), after = l.text.slice(to);
    const n = comma ? +m[4].replace(/[ .]/g, '').replace(',', '.') : +m[4].replace(/[,\s]/g, ''), last = l.words[l.at[digits + m[4].length - 1]];
    const minus = m[1]?.includes('-') || m[1] === '(' && m[6] || m[3] === '-' || m[7] || /D[RT]/.test(m[8] || ''), plus = m[1]?.includes('+') || m[3] === '+' || /C[RT]/.test(m[8] || '');
    out.push({
      n, sign: minus ? '-' : plus ? '+' : '', credit: /C[RT]/.test(m[8] || ''), from, to, x0: l.words[l.at[from]].x0, x1: last.x1, c: Math.min(...l.words.slice(l.at[digits], l.at[digits + m[4].length - 1] + 1).map(w => w.c)), y: l.y, h: last.y1 - last.y0,
      foreign: new RegExp(`(?:^|[^A-Za-z])(?:${CODES})\\s*$|@\\s*$|DOLLARS?(?: US)?\\s*$`, 'i').test(before) && !/^US/.test(m[2] || '') || new RegExp(`^\\s{0,3}(?:${CODES}|@|X\\s?\\d)`, 'i').test(after)
    });
  }
  // the only amount on a dated line is the one that was charged, whatever currency it names
  if (out.length && out.every(m => m.foreign) && dateAt(l.text)) out[out.length - 1].foreign = false;
  return out;
}

/* ---------- dates ---------- */
const MON = String.raw`(jan(?:v(?:ier)?|uary)?|f[eé]v(?:r(?:ier)?)?|feb(?:ruary)?|mar(?:s|ch)?|avr(?:il)?|apr(?:il)?|mai|may|juin|june?|juil(?:let)?|july?|ao[uû]t?|aug(?:ust)?|sept?(?:ember|embre)?|oct(?:ober|obre)?|nov(?:ember|embre)?|d[eé]c(?:ember|embre)?)(?![a-zà-ÿ])`;
const monthNo = s => { const f = flat(s); return { ja: 1, fe: 2, av: 4, ap: 4, ao: 8, au: 8, se: 9, oc: 10, no: 11, de: 12 }[f.slice(0, 2)] || (f.startsWith('mar') ? 3 : f.startsWith('ma') ? 5 : /^jui?l/.test(f) ? 7 : 6); };
const DAYNAME = String.raw`(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|dim|lun|mar|mer|jeu|ven|sam)(?:day|anche|di|credi|dredi|edi)?\.?,?\s+`;
const D1 = new RegExp(`^(20\\d\\d)[-/.](\\d{1,2})[-/.](\\d{1,2})(?!\\d)`), D2 = new RegExp(`^${MON}\\.?\\s?(\\d{1,2})(?:st|nd|rd|th)?(?!\\d|[.:]\\d)(?:,?\\s?'?(20\\d\\d)(?!\\d))?`, 'i'), D3 = new RegExp(`^(\\d{1,2})(?:er)?[\\s-]?${MON}\\.?(?:[,\\s-]{0,2}(20\\d\\d)(?!\\d))?`, 'i'), D4 = /^(\d{1,2})([/-])(\d{1,2})(?:\2(20\d\d|\d\d))?(?![\d/]|[.:]\d)/;
/* the date a piece of text starts with: { m, d, y, len }. a and b, instead of m and d, when either could be the month */
export function dateAt(s) {
  const lead = s.match(new RegExp('^' + DAYNAME, 'i'));
  if (lead) { const x = dateAt(s.slice(lead[0].length)); if (x) return { ...x, len: x.len + lead[0].length }; }
  let m;
  const ok = (y, mo, d, len) => mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? { y: y ? +y : null, m: mo, d, len } : null;
  if ((m = s.match(D1))) return ok(m[1], +m[2], +m[3], m[0].length);
  if ((m = s.match(D2))) return ok(m[3], monthNo(m[1]), +m[2], m[0].length);
  if ((m = s.match(D3))) return ok(m[3], monthNo(m[2]), +m[1], m[0].length);
  if ((m = s.match(D4))) {
    const a = +m[1], b = +m[3], y = m[4] ? (m[4].length === 2 ? 2000 + +m[4] : +m[4]) : null;
    if (!a || !b || a > 31 || b > 31 || a > 12 && b > 12) return null;
    return a > 12 ? ok(y, b, a, m[0].length) : b > 12 || a === b ? ok(y, a, b, m[0].length) : { y, a, b, len: m[0].length };
  }
  return null;
}
function datesIn(text) { const out = []; for (let i = 0; i < text.length;) { const start = i === 0 || /[^A-Za-zÀ-ÿ0-9]/.test(text[i - 1]), d = start && /\S/.test(text[i]) && dateAt(text.slice(i)); if (d) { out.push({ ...d, at: i }); i += d.len; } else i++; } return out; }
/* which number is the month in 03/04: settled once for the whole file */
const settle = (d, dayFirst) => d && d.a ? { ...d, m: dayFirst ? d.b : d.a, d: dayFirst ? d.a : d.b } : d;
/* a date with no year: the last such day that isn't after `end` */
function withYear(d, end, slack = 7) {
  if (d.y) return isoOf(d.y, d.m, d.d);
  const last = shift(end, slack);
  for (let y = +last.slice(0, 4), n = 0; n < 5; n++, y--) { const s = isoOf(y, d.m, d.d); if (s && s <= last) return s; }
  return null;
}
/* "Nov 24 to Dec 23, 2026", "NOV 28/25 - DEC 31/25", "August 1 - 31, 2026", "du 24 nov. 2026 au 23 déc. 2026" */
function periodOf(lines) {
  const tail = String.raw`(?:st|nd|rd|th)?(?:\s?[,/]\s?'?|\s)?(20\d\d|\d\d(?!\d|[.,/]\d))?`, to = String.raw`\s*(?:-|to|through|thru|au|a|à)\s*`;
  const md = MON + String.raw`\.?\s?(\d{1,2})` + tail, dm = String.raw`(\d{1,2})(?:er)?\s?` + MON + String.raw`\.?` + tail;
  const year = y => y ? (y.length === 2 ? 2000 + +y : +y) : null;
  const make = (m1, d1, y1, m2, d2, y2) => { y2 = year(y2) ?? year(y1); if (!y2 || y2 < 2000 || y2 > 2100) return null; y1 = year(y1) ?? (m1 > m2 ? y2 - 1 : y2); const start = isoOf(y1, m1, +d1), end = isoOf(y2, m2, +d2); return start && end && start < end && (new Date(end) - new Date(start)) / 864e5 < 400 ? { start, end } : null; };
  const text = lines.map(l => l.text.replace(/\s+/g, ' '));
  for (let i = 0; i < text.length; i++) for (const t of [text[i], text[i] + ' ' + (text[i + 1] || '')]) {
    let m, p = null;
    if ((m = t.match(new RegExp(md + to + md, 'i')))) p = make(monthNo(m[1]), m[2], m[3], monthNo(m[4]), m[5], m[6]);
    if (!p && (m = t.match(new RegExp(dm + to + dm, 'i')))) p = make(monthNo(m[2]), m[1], m[3], monthNo(m[5]), m[4], m[6]);
    if (!p && (m = t.match(new RegExp(MON + String.raw`\.?\s?(\d{1,2})\s?(?:-|to)\s?(\d{1,2}),?\s(20\d\d)`, 'i')))) p = make(monthNo(m[1]), m[2], m[4], monthNo(m[1]), m[3], m[4]);
    if (!p && (m = t.match(/(20\d\d)[-/](\d\d)[-/](\d\d)\s*(?:-|to|au|through)\s*(20\d\d)[-/](\d\d)[-/](\d\d)/i))) p = make(+m[2], m[3], m[1], +m[5], m[6], m[4]);
    if (!p && (m = t.match(/(\d\d?)\/(\d\d?)\/(20\d\d|\d\d)\s*(?:-|to|au|through)\s*(\d\d?)\/(\d\d?)\/(20\d\d|\d\d)/i))) p = +m[1] > 12 || +m[4] > 12 ? make(+m[2], m[1], m[3], +m[5], m[4], m[6]) : make(+m[1], m[2], m[3], +m[4], m[5], m[6]);
    if (p) return p;
  }
  for (const t of text) if (/statement (closing )?date|closing date|date du releve|date de cloture|statement period|for the (month|period) ending|period ending/.test(flat(t))) {
    const d = datesIn(t).find(x => x.y && x.m); if (d) return { start: null, end: isoOf(d.y, d.m, d.d) };
  }
  return null;
}

/* ---------- names ---------- */
const GENERIC = /^(?:(?:point of sale|pos)(?: purchase)?(?: -)?(?: interac)?|(?:contactless )?interac(?: retail)? purchase|(?:retail|debit card|card|visa debit(?: retail)?|idp|opos|fpos|mini-?wm|contactless) purchase|achat(?: par carte| interac| sans contact)?|purchase authorized on \d\d\/\d\d|recurring payment authorized on \d\d\/\d\d|purchase|achat interac|debit purchase)\b[\s:/-]*/i;
const KEEP = new Set('ON QC BC AB MB SK NS NB NL PE YT NT NU LCBO IKEA IGA KFC CRA GST HST RBC TD CIBC BMO TFSA RRSP FHSA ATM SAQ UPS DHL ABM NSF USA AMEX EQ PC EFT AFT TTC STM NY CA TX WA SAAQ ESSO'.split(' '));
/* the shop's name without what the bank wrapped around it */
export function tidyName(s) {
  let t = plain(s).replace(/^[\s*#.,:;|/_-]+|[\s*#,:;|/_-]+$/g, '').trim();
  for (let i = 0; i < 3; i++) { const u = t.replace(GENERIC, '').replace(/^\d{4,}\s+/, ''); if (u === t || !/[a-zà-ÿ]{2}/i.test(u)) break; t = u; }
  t = t.replace(/\s+(?:\d{3,6}\s+)?(?:contactless )?(?:interac |visa debit |debit )(?:retail )?purchase(?:\s*-\s*\d{3,6})?$/i, ''); // the same words, when the bank puts them after the shop
  t = t.replace(/\s+[A-Z]?\d{7,}[A-Z]?(?=\s|$)/g, '').replace(/\s+/g, ' ').trim();
  if (/[A-Z]{3}/.test(t) && !/[a-zà-ÿ]/.test(t)) t = t.replace(/[A-ZÀ-Þ][A-ZÀ-Þ']*/g, w => KEEP.has(w) || w.length < 6 && !/[AEIOUYÀ-Þ]/.test(w) ? w : w[0] + w.slice(1).toLowerCase());
  return t.slice(0, 80);
}
const DOLLARS = 'These look like US dollars. The app counts in Canadian dollars, so change the amounts where that matters.', homely = () => home() === 'USD';
const has = (re, s) => re.test(flat(s));
const PAID = /\b(payment|paiement|pymt|pmt|autopay|merci|thank you)\b/, BACK = /\b(refund|return|remboursement|reversal|rebate|cash ?back|credit voucher)\b/;
const OWN = /\b(transfer|tfr|trf|virement|xfer)\b/, PERSON = /e-?(transfer|tfr|trf)|virement interac|interac|etransfer|funds transfer|\b(pay|payroll|paie)\b/;
const CARDS = /\b(visa|master ?card|m\/c|mc|amex|american express|credit card|carte de credit)\b/;
/* Some card statements never say so: purchases are plain and only what came back has a minus. `back` is the lines with a minus, `rest` the others.
   It takes a payment that is thanked for or received, nothing with a minus that a bank account would pay out, and nothing among the rest that only a bank account is paid. */
const cardByLines = (back, rest) => back.length > 0 && back.length < rest.length && back.some(s => has(PAID, s) && has(/thank you|merci|received|recu/, s)) && back.every(s => has(PAID, s) && !has(CARDS, s) || has(BACK, s) || has(/credit\b/, s) && !has(CARDS, s)) && !rest.some(s => has(/payroll|salary|deposit|depot|\bpaie\b|e-?transfer|interest (paid|earned)|\bgst\b|govt|gouv/, s));
/* money moved between the person's own accounts rather than spent or earned. `to` is the word that names the other side */
function moved(row, kind) {
  const d = flat(row.desc);
  if (kind === 'card') return row.amount > 0 && PAID.test(d) && !BACK.test(d) ? { side: 'from' } : null;
  if (row.amount < 0 && CARDS.test(d) && (PAID.test(d) || OWN.test(d)) && !/visa debit/.test(d)) return { side: 'to', word: d.match(CARDS)[0].replace('m/c', 'mastercard').replace(/^mc$/, 'mastercard').replace('master card', 'mastercard').replace('american express', 'amex') };
  if (OWN.test(d) && !PERSON.test(d)) return { side: row.amount < 0 ? 'to' : 'from', word: d.match(/savings|epargne|chequing|cheque|tfsa|celi/)?.[0] };
  return null;
}
const BANKS = [['RBC', /\brbc\b|royal bank/], ['TD', /\btd (canada|visa|bank|cash|aeroplan|all)|toronto-dominion|\btd\b/], ['Scotiabank', /scotia/], ['BMO', /\bbmo\b|bank of montreal/], ['CIBC', /\bcibc\b/], ['National Bank', /national bank|banque nationale/], ['Tangerine', /tangerine/], ['EQ Bank', /\beq bank/], ['Simplii', /simplii/], ['Wealthsimple', /wealthsimple/], ['Desjardins', /desjardins/], ['American Express', /american express|\bamex\b/], ['Rogers', /rogers bank|rogers.{0,20}mastercard/], ['PC Financial', /pc financial|pc mastercard|president's choice/], ['Triangle', /triangle|canadian tire bank/], ['Capital One', /capital one/], ['Neo', /\bneo financial/], ['Chase', /\bchase\b/], ['Bank of America', /bank of america/], ['Wells Fargo', /wells fargo/], ['Citi', /citibank|\bciti\b/], ['Discover', /discover (it|card|bank)/]];
function whose(text) {
  const top = flat(text.slice(0, 1500)), all = flat(text), head = flat(text.split('\n').slice(0, 4).join(' ').slice(0, 400));
  const bank = BANKS.map(([n, re]) => [n, top.search(re)]).filter(x => x[1] >= 0).sort((a, b) => a[1] - b[1])[0]?.[0] || '';
  const brand = /master ?card/.test(all) ? 'Mastercard' : /american express|\bamex\b/.test(all) ? 'Amex' : /\bvisa\b/.test(all) ? 'Visa' : '';
  return { bank, brand, saving: /\b(savings?|epargne|tfsa|celi)\b/.test(head) && !/\b(chequing|checking|cheques?)\b/.test(head) };
}

/* ---------- statements ---------- */
const VOCAB = new Set('date dates transaction transactions trans tran trx post posted posting description descriptions detail details particulars activity amount amounts withdrawn withdrawal withdrawals deposit deposits deposited cheque cheques check checks debit debits credit credits deducted added from to your account balance balances money in out paid reference ref number no cad spend category categories subtractions additions other ending daily running of merchant name or value effective processed and et les operation operations de du la le au a un ou libelle descriptif retrait retraits depot depots montant montants solde inscription j m code frais compte en aux d funds card city type payee charges purchases l'.split(' '));
const NOTHEAD = /\b(due|minimum|limit|echeance|available|rate|points|interest)\b/;
const wordsOf = c => c.flatMap(w => { const p = flat(w.s).split(/[/&]/); return p.map(t => ({ t: t.replace(/[^a-z0-9']/g, ''), x0: w.x0, x1: w.x1 })); }).filter(x => x.t);
/* what each column of a table holds, from the words above it */
function heads(l) {
  if (CENT.test(l.text) || NOTHEAD.test(flat(l.text)) || datesIn(l.text).length) return null;
  const roles = [], cs = cells(l); let any = 0;
  for (const c of cs) {
    const ws = wordsOf(c); if (!ws.length) continue;
    if (!ws.every(w => VOCAB.has(w.t) || w.t.length < 3 && c[0].c < 100)) return null; // "($)" is easily misread
    any++;
    const ext = { x0: c[0].x0, x1: c[c.length - 1].x1 }, found = [];
    ws.forEach((w, i) => {
      const next = ws[i + 1]?.t, prev = ws[i - 1]?.t; let r = null;
      if (/^(withdraw|debits?$|retrait|deducted|charges|subtractions)/.test(w.t) || /^(cheques|checks)$/.test(w.t) && next !== 'number' || w.t === 'out') r = 'out';
      else if (/^(deposit|credits?$|depots?$|added|additions)/.test(w.t) || w.t === 'in' && /^(money|paid|funds)$/.test(prev || '')) r = 'in';
      else if (/^(amounts?|montants?)$/.test(w.t)) r = 'amt'; else if (/^(balances?|solde)$/.test(w.t)) r = 'bal';
      else if (/^dates?$/.test(w.t) || /^j[il1]?$/.test(w.t)) r = 'date'; else if (/^categor|^spend$/.test(w.t)) r = 'cat'; else if (/^(reference|ref|number|no)$/.test(w.t)) r = 'ref';
      else if (/^(description|descriptif|details?|particulars|activity|libelle|merchant|payee)/.test(w.t) || /^(transactions?|operations?)$/.test(w.t) && next !== 'date' && prev !== 'de' && next !== 'post') r = 'desc';
      if (r) found.push({ r, x0: w.x0, x1: w.x1 });
    });
    const kinds = new Set(found.map(f => f.r));
    if (kinds.has('amt') && (kinds.has('out') || kinds.has('in'))) kinds.delete('amt'); // "Amounts withdrawn"
    if (kinds.size === 1) roles.push({ r: [...kinds][0], ...ext }); else found.filter(f => kinds.has(f.r)).forEach(f => roles.push(f));
  }
  return any && roles.length ? { roles, cells: cs.length, jm: /\bj[il1]?\s+m\b/.test(flat(l.text)) } : null;
}
function columnsFrom(parts) {
  const roles = parts.flatMap(p => p.roles), pick = r => { const f = roles.filter(x => x.r === r); return f.length ? { x0: Math.min(...f.map(x => x.x0)), x1: Math.max(...f.map(x => x.x1)) } : null; };
  const c = { date: pick('date'), desc: pick('desc'), out: pick('out'), in: pick('in'), amt: pick('amt'), bal: pick('bal'), cat: pick('cat'), ref: pick('ref'), jm: parts.some(p => p.jm) };
  if (c.out && c.in && c.amt) c.amt = null;
  if ((c.out ? 1 : 0) + (c.in ? 1 : 0) === 1 && c.amt) c.out = c.in = null; // "Charges" beside one amount column
  if (!(c.date || c.desc) || !(c.amt || c.out && c.in) || !(c.desc || c.out || parts.length > 1)) return null;
  c.numbers = Math.min(...['out', 'in', 'amt', 'bal'].map(k => c[k]?.x0 ?? Infinity));
  return c;
}
const OPENING = /\b(opening|starting|beginning|previous|prior)( statement| account| total| ledger)?( period)? balance|balance (brought |carried )?forward|balance on (your )?last statement|solde (d.ouverture|precedent|reporte|initial|au debut|du dernier releve)|ancien solde/;
const CLOSING = /\b(closing|ending|final|new|total)( statement| account| total| ledger)? balance|total (amount )?owing|nouveau solde|solde (de (cloture|fermeture|fin)|final|a la fin|courant)/;
const TOTAL = /^\W*(closing totals?|sub-?total|totals?|totaux|total des|grand total|net amount)\b/;
/* a heading made only of these words names a part of the statement, whatever order a bank puts them in */
const PART_IN = /^(deposits?|credits?|additions?|refunds?|depots?|received)$/, PART_OUT = /^(withdrawals?|debits?|checks?|cheques?|fees?|purchases?|charges?|subtractions?|retraits?|achats?)$/, PART = /^(electronic|automatic|automated|other|atm|debit|card|account|online|paper|and|&|service|bank|cash|direct|pos|bill|payments?|et|your|paid|continued|transfers?|out|in|wire|ach)$/;
const sectionOf = t => { const w = t.replace(/[(),\/-]/g, ' ').split(/\s+/).filter(Boolean); if (!w.length || w.length > 8 || !w.every(x => PART.test(x) || PART_IN.test(x) || PART_OUT.test(x))) return 0; const i = w.some(x => PART_IN.test(x)), o = w.some((x, k) => PART_OUT.test(x) && !(x === 'debit' && w[k + 1] === 'card')); return i === o ? 0 : i ? 1 : -1; };
const SECTION_IN = /^(your )?(payments?( received)?( (and|&) (other )?(credits|adjustments))?|deposits?( (and|&) (other )?(credits|additions))?|(other )?credits|refunds?( (and|&) credits)?|money in|vos paiements|paiements( et credits)?|depots( et credits)?|electronic deposits)( \(?(continued|suite)\)?)?$/;
const SECTION_OUT = /^(your )?((new )?(charges|purchases)( (and|&) (credits|debits|adjustments|other charges|cash advances))?|withdrawals?( (and|&) (other )?(debits|subtractions))?|electronic withdrawals|(other )?withdrawals, debits (and|&) service charges|atm (and|&) debit card (withdrawals|subtractions)|checks( paid)?|(service )?fees|fees (and|&) interest( charged)?|interest( charged| charges)?|cash advances|money out|achats|retraits|vos achats|frais( et interets)?|purchases|transactions|new transactions( for .*)?)( \(?(continued|suite)\)?)?$/;
const SKIP = /\b(rewards?|points|(air miles|aeroplan|scene).{0,20}(points|earned|summary|balance|activity)|cash ?back (earned|summary|balance)|recompenses?|remises?|upcoming|scheduled|interest rates?|taux d.interet|instal?lments?|versements egaux|exchange rates?|daily (ending |ledger )?balances?|overdraft|how to|account summary|sommaire|payment (information|options|coupon)|credit bureau|spend report|year.to.date)\b/;
const FURNITURE = /\b(page \d+|\d+ (of|de|sur) \d+|continued|suite (a|au|de)|www\.|\.com\b.{0,3}$|customer service|1[- ]?8\d\d[- ]\d{3})/;

function signFrom(v, kind) { return v.sign === '-' ? -1 : v.sign === '+' ? 1 : 0; }
function statement(lines, opt) {
  const text = lines.map(l => l.text).join('\n'), low = flat(text), who = whose(text);
  const comma = (text.match(/\d,\d{2}(?!\d)/g) || []).length > (text.match(/\d\.\d{2}(?!\d)/g) || []).length;
  const period = periodOf(lines), end = period?.end || opt.today;
  const cash = lines.map(l => moneys(l, comma));
  // which number is the month: any date that settles it, else whichever keeps the most dates inside the period
  const nums = lines.flatMap(l => datesIn(l.text)).filter(d => d.a), inside = f => nums.filter(d => { const s = withYear(settle(d, f), end); return s && s <= shift(end, 1) && (!period?.start || s >= shift(period.start, -14)); }).length;
  const sure = [...text.matchAll(/(?<![\d/-])(\d{1,2})[/-](\d{1,2})(?:[/-](?:20)?\d\d)?(?![\d/])/g)], first = sure.some(m => +m[1] > 12 && +m[1] < 32 && +m[2] < 13), second = sure.some(m => +m[2] > 12 && +m[2] < 32 && +m[1] < 13);
  const dayFirst = first !== second ? first : inside(true) > inside(false), unsureDay = nums.length > 0 && first === second && inside(true) === inside(false);

  const cardWords = /\b(credit limit|available credit|minimum (payment|amount)|payment due|cash advance|limite de credit|paiement minimum|credit disponible)\b/.test(low);
  let cols = null, buffer = [], seenPage = -1, date = null, section = 0, skip = -99, gap = [], open = null, two = 0;
  const rows = [], raw = [];
  // first pass: does the amount sit on the first line of a transaction or on its last?
  const strip = (l, ms) => ms.reduceRight((s, m) => s.slice(0, m.from) + ' '.repeat(m.to - m.from) + s.slice(m.to), l.text);
  const lead = l => { let s = l.text, off = 0; const ref = s.match(new RegExp(`^\\d{1,4}\\s+(?=${MON}|\\d{1,2}\\s?${MON})`, 'i')); if (ref && !dateAt(s)) { off = ref[0].length; s = s.slice(off); } const a = dateAt(s); if (!a) return null; const rest = s.slice(a.len), sp = rest.match(/^\s*/)[0].length, b = dateAt(rest.slice(sp)); const near = b && (a.y ? b.y : !b.y || true) ? b : null; return { first: a, two: !!near, to: off + a.len + (near ? sp + near.len : 0) }; };
  const firstLine = lines.reduce((s, l, i) => s + (lead(l) ? (cash[i].some(m => !m.foreign) ? 1 : -1) : 0), 0) >= 0;

  // lines left hanging when a table ends belong to its last row
  const hang = () => { const last = rows[rows.length - 1]; gap.filter(Boolean).slice(0, 2).forEach(p => { if (last && p.page === last.page) last.parts.push(p); }); gap = []; open = null; };
  lines.forEach((l, i) => {
    const ms = cash[i], t = flat(l.text).trim(), prev = lines[i - 1], near = prev && prev.page === l.page && l.y - prev.y < l.typical * 2.8;
    if (l.page !== seenPage) { seenPage = l.page; buffer = []; hang(); if (cols) cols = { ...cols, old: true }; }
    // column names, over one line or a few
    const h = heads(l);
    if (h) {
      buffer = near ? [...buffer.slice(-3), h] : [h];
      const c = columnsFrom(buffer);
      if (c && (h.cells > 1 || buffer.length > 1)) { cols = c; if (i - skip > 3 || Math.abs(lines[skip]?.x0 - l.x0) > l.h * 4 || /post|activity|trans\b|withdraw|retrait/.test(t) || c.out) skip = -99; gap = []; open = null; buffer.used = true; return; }
      if (h.cells > 1) return;
    } else buffer = [];
    const bare = t.replace(/[:*]/g, '').trim();
    const part = SECTION_IN.test(bare) ? 1 : SECTION_OUT.test(bare) ? -1 : sectionOf(bare);
    if (!ms.length && part && !lead(l)) { section = part; skip = -99; date = null; hang(); return; }
    if (!ms.length && !lead(l) && SKIP.test(bare) && bare.split(' ').length < 10 && !/\d\.\d{3}/.test(bare)) { skip = i; date = null; hang(); return; }
    if (skip >= 0 && i > skip) { if (lead(l)?.two && ms.length) skip = -99; else return; }

    // the date, at the start of the line or under a Date heading further along
    let at = null, cut = strip(l, ms);
    if (cols?.jm) { const m = l.text.match(/^(\d\d)\s+(\d\d)\s+(?:(\d\d)\s+(\d\d)\s+)?/); if (m && +m[1] <= 31 && +m[2] <= 12) { at = { m: +m[2], d: +m[1], y: null }; cut = ' '.repeat(m[0].length) + cut.slice(m[0].length); } }
    if (!at) { const d = lead(l); if (d) { at = settle(d.first, dayFirst); two += d.two ? 1 : 0; cut = ' '.repeat(d.to) + cut.slice(d.to); } }
    if (!at && cols?.date) for (const d of datesIn(l.text)) { const w = l.words[l.at[d.at]]; if (w.x0 < cols.date.x1 + l.h * 2 && w.x1 > cols.date.x0 - l.h * 2) { at = settle(d, dayFirst); cut = cut.slice(0, d.at) + ' '.repeat(d.len) + cut.slice(d.at + d.len); break; } }
    if (!at && !cols) { const d = datesIn(l.text); if (d.length === 1 && ms.length && /\s{2}$/.test(l.text.slice(0, d[0].at))) { at = settle(d[0], dayFirst); cut = cut.slice(0, d[0].at) + ' '.repeat(d[0].len) + cut.slice(d[0].at + d[0].len); } }
    const label = flat(cut).replace(/\s+/g, ' ').trim();
    if (OPENING.test(label) && label.search(OPENING) < 12 || CLOSING.test(label) && label.search(CLOSING) < 12 || TOTAL.test(label) && (!at || /^closing/.test(label))) {
      if (OPENING.test(label)) { const v = ms[ms.length - 1]; if (v) raw.push({ bal: v }); if (at) date = withYear(at, end); } else { date = null; }
      hang(); return;
    }

    // amounts by the column they stand under
    let amt = null, bal = null, way = 0;
    const own = ms.filter(m => !m.foreign);
    if (cols && (cols.amt || cols.out)) {
      for (const m of own) {
        if (m.x1 < cols.numbers - l.h * 4 && !(cols.old && cols.numbers > l.x1)) continue;
        const best = ['out', 'in', 'amt', 'bal'].filter(k => cols[k]).map(k => ({ k, off: Math.max(0, cols[k].x0 - m.x1, m.x0 - cols[k].x1) + Math.abs(cols[k].x1 - m.x1) * .05 })).sort((a, b) => a.off - b.off)[0].k;
        if (best === 'bal') bal = m; else { amt = m; way = best === 'out' ? -1 : best === 'in' ? 1 : 0; }
      }
    } else if (own.length) { const ends = own.filter(m => l.text.slice(m.to).replace(/[\s$*]/g, '').length < 3 || own.indexOf(m) < own.length - 1); if (ends.length > 1) { bal = ends[ends.length - 1]; amt = ends[ends.length - 2]; } else amt = ends[0] || null; }

    // the name: what is left between the date and the amounts
    const used = new Set(); [...cut].forEach((c, n) => { if (c !== ' ') used.add(l.at[n]); });
    const stray = w => w.c < 100 && w.s.length < 3 && cols?.desc && w.x1 < cols.desc.x0 - l.h * .5 || own.length && w.x0 > own[own.length - 1].x1 && (cols || w.s.length < 3); // specks beside the table
    const name = l.words.filter((w, n) => used.has(n) && !stray(w) && !(cols?.cat && w.x0 > cols.cat.x0 - l.h * .8 && w.x1 < (cols.amt || cols.out).x0) && !(cols?.ref && cols.ref.x0 > (cols.desc?.x0 ?? 0) && /^\d+$/.test(w.s) && w.x1 > cols.ref.x0 - l.h && w.x0 < cols.ref.x1 + l.h)).map(w => w.s).join(' ').trim();
    const foreign = ms.find(m => m.foreign) || new RegExp(`\\b(?:${CODES}|DOLLAR US|US DOLLAR|UNITED STATES DOLLAR|exchange rate|taux de change)\\b`, 'i').test(l.text) && !own.length;
    const piece = { name, foreign: foreign ? l.text.replace(/\s+/g, ' ').trim() : '', c: Math.min(100, ...l.words.filter(w => /[a-z]/i.test(w.s)).map(w => w.c)), y: l.y, page: l.page };
    const letters = /[a-zà-ÿ]{2}/i.test(name);

    if (at) { date = withYear(at, end); if (!amt) { if (open) gap = []; open = { date, parts: [piece] }; gap = []; return; } }
    if (!amt) {
      if (bal && !letters && rows.length && !rows[rows.length - 1].bal && !at) { rows[rows.length - 1].bal = bal; return; }
      if (!rows.length && !open || FURNITURE.test(t)) return;
      const under = cols?.desc ? l.x0 > cols.desc.x0 - l.h * 3 && l.x1 < cols.numbers + l.h * 6 : true, last = gap[gap.length - 1] || (open ? open.parts[open.parts.length - 1] : rows[rows.length - 1].last);
      if (under && (letters || foreign) && last && last.page === l.page && l.y - last.y < l.typical * 2.6) (open ? open.parts : gap).push(piece); else if (!open) gap.push(null);
      return;
    }
    // text since the last amount belongs to the row before it, or to this one when amounts close a transaction
    const loose = gap.filter(Boolean); gap = [];
    if (!at && !open && loose.length && (!firstLine || !letters)) open = { date, parts: loose }; else if (loose.length && rows.length) rows[rows.length - 1].parts.push(...loose.slice(0, 3));
    const inherits = date && (!cols?.old);
    if (!at && !open && !inherits) { open = null; return; }
    const parts = [...(open && !at || open && open.date === date && !letters ? open.parts : []), piece];
    open = null;
    if (!parts.some(p => /[a-zà-ÿ]{2}/i.test(p.name))) { if (at && !cols) return; }
    const r = { date, parts, amt, bal, way, section, last: piece, page: l.page, y: l.y };
    rows.push(r); raw.push({ row: r, bal });
  });
  hang();

  let kind = cols && (cols.out || cols.bal) ? (cardWords && !cols.bal ? 'card' : 'bank') : cardWords || two > rows.length * .6 && !rows.some(r => r.bal) ? 'card' : 'bank';
  const minus = rows.some(r => r.amt.sign === '-'), said_ = r => r.parts.map(p => p.name).join(' ');
  if (kind === 'bank' && !cols?.out && !cols?.bal && minus && !rows.some(r => r.bal || r.way || r.amt.sign === '+') && (cardByLines(rows.filter(r => signFrom(r.amt) < 0).map(said_), rows.filter(r => signFrom(r.amt) >= 0).map(said_)) || /\b(credit card|card) (account )?statement\b/.test(low) && !/\bdebit card statement\b/.test(low))) kind = 'card';
  const out = rows.map(r => {
    const names = r.parts.map(p => p.foreign ? p.name.replace(new RegExp(`\\b(${CODES}|UNITED STATES DOLLARS?|US DOLLARS?|DOLLARS? US|FOREIGN CURRENCY|exchange rate|taux de change)\\b.*`, 'i'), '').replace(/[\s@*=\d.,$-]+$/, '') : p.name).filter(s => /[a-zà-ÿ0-9]/i.test(s));
    const s = signFrom(r.amt); let sign, guess = false;
    if (r.way) sign = r.way * (s < 0 && !r.amt.credit ? -1 : 1);
    else if (kind === 'card') sign = s ? 1 : r.section > 0 && !minus ? 1 : -1;
    else if (s) sign = s; else if (minus) sign = 1; else if (r.section) sign = r.section; else { guess = true; sign = has(/deposit|payroll|depot|paie\b|e-?transfer received|interest paid|refund|credit/, names.join(' ')) ? 1 : -1; }
    if (kind === 'card' && r.amt.sign === '+' && !r.amt.credit) sign = -1;
    const row = { date: r.date, desc: tidyName(names.join(' ')), amount: cents(sign * r.amt.n), notes: r.parts.find(p => p.foreign)?.foreign.slice(0, 80) || '', flags: [], guess, bal: r.bal ? cents((r.bal.sign === '-' ? -1 : 1) * r.bal.n) : null };
    if (r.amt.c < 70) row.flags.push('The amount was hard to read');
    if (!row.desc) row.flags.push('No name could be read');
    if (!row.date) row.flags.push('No date could be read');
    else if (period && (row.date > shift(period.end, 1) || period.start && row.date < shift(period.start, -75))) row.flags.push('The date is outside this statement');
    r.out = row; return row;
  }).filter(r => r.amount);

  /* the balances printed on the page, used to check the rows and to settle which way unsigned amounts went */
  const said = re => { const v = []; lines.forEach((l, i) => { const t = flat(l.text), k = t.search(re); if (k < 0 || /\b(points|minimum|rewards)\W*$/.test(t.slice(0, k))) return; const word = l.words[l.at[Math.min(k, l.at.length - 1)]], near = cash[i].filter(m => m.from >= k - 1); let m = near[0]; if (!m) for (const n of [i + 1, i + 2]) m = m || lines[n]?.page === l.page && cash[n].find(c => c.x1 > word.x0 - l.h && c.x0 < l.x1 + l.h * 4 && lines[n].y - l.y < l.typical * 5); if (m) v.push(cents((m.sign === '-' || m.credit && kind === 'card' ? -1 : 1) * m.n)); }); return [...new Set(v)]; };
  const opens = said(OPENING), closes = said(CLOSING);
  if (kind === 'bank' && out.some(r => r.bal != null)) { if (owes(out)) kind = 'card'; else solve(out, opens[0] ?? null); }
  let guessed = out.filter(r => r.guess).length;
  const sum = cents(out.reduce((s, r) => s + r.amount, 0)), k = kind === 'card' ? -1 : 1;
  let pair = null; for (const o of opens) for (const c of closes) if (!pair && Math.abs(o + k * sum - c) < .005) pair = [o, c];
  const o = pair ? pair[0] : opens[0] ?? null, c = pair ? pair[1] : closes[closes.length - 1] ?? (kind === 'bank' ? [...out].reverse().find(r => r.bal != null)?.bal : null) ?? null;
  let check = null; const run = kind === 'bank' && out.length > 1 && out.slice(opens.length ? 0 : 1).every(r => r.fits), last = [...out].reverse().find(r => r.bal != null)?.bal;
  if (out.length && o != null && c != null) check = { ok: Math.abs(o + k * sum - c) < .005, off: cents(Math.abs(o + k * sum - c)), opening: o, closing: c, last: run && last !== c ? last : null };
  if (check?.ok && guessed) { out.forEach(r => { r.guess = false; }); guessed = 0; }
  // nothing on the page says which way these went, so the wording gives a first guess and every one is still marked to check
  if (guessed) out.forEach(r => { if (r.guess && r.amount < 0 && kind === 'bank' && has(/\b(deposit|dep|payroll|salary|refund|rev|reversal|govt|gouv|gst|received|interest (paid|earned)|depot|paie)\b|\bpay$/, r.desc)) r.amount = -r.amount; });
  if (guessed) out.forEach(r => { if (r.guess) r.flags.push('Check if this was money in or out'); });
  if (unsureDay) out.forEach(r => r.flags.push('Check the day and month'));
  const notes = []; if (!period && out.length && lines.some(l => { const d = dateAt(l.text); return d && !d.y; })) notes.push('The statement doesn’t show its year, so the most recent one was used.');
  if (/chase|bank of america|wells fargo|citi|discover/i.test(who.bank) || /\b(us dollars?|u\.s\. dollars?|usd) (account|chequing|checking|savings)|currency:? ?usd/.test(low)) { if (!homely()) notes.push(DOLLARS); }
  return finish({ kind, ...who, period, rows: out, check, notes });
}
/* on a card the balance is what is owed: it goes up when money goes out */
function owes(rows) {
  let up = 0, down = 0; const n = rows.length;
  for (const [a, b] of [[0, 1], [1, 0]]) for (let i = 1; i < n; i++) { const p = rows[i - 1], q = rows[i], r = [p, q][b]; if (p.bal == null || q.bal == null || r.guess) continue; const d = b ? q.bal - p.bal : p.bal - q.bal; if (Math.abs(d - r.amount) < .005) up++; else if (Math.abs(d + r.amount) < .005) down++; }
  return down > up;
}
/* walk the running balance. Between two printed balances the rows must add up to the difference */
function solve(rows, opening) {
  const fits = list => { let prev = null, n = 0; for (const r of list) { if (r.bal != null && prev != null && Math.abs(Math.abs(cents(r.bal - prev)) - Math.abs(r.amount)) < .005) n++; prev = r.bal ?? null; } return n; };
  const back = [...rows].reverse(), list = fits(back) > fits(rows) ? back : rows;
  let prev = list === rows ? opening : null, group = [];
  for (const r of list) {
    group.push(r); if (r.bal == null) continue;
    if (prev != null) {
      const diff = cents(r.bal - prev), sum = cents(group.reduce((s, g) => s + g.amount, 0));
      if (Math.abs(diff - sum) < .005) group.forEach(g => { g.guess = false; g.fits = true; g.flags = g.flags.filter(x => !x.startsWith('The amount was')); });
      else {
        const ways = []; if (group.length <= 12) for (let m = 1; m < 1 << group.length; m++) if (Math.abs(cents(group.reduce((s, g, i) => s + (m >> i & 1 ? -g.amount : g.amount), 0)) - diff) < .005) ways.push(m);
        if (ways.length === 1) group.forEach((g, i) => { if (ways[0] >> i & 1) g.amount = -g.amount; g.guess = false; });
        else group.forEach(g => { g.guess = false; g.flags.push(group.length === 1 ? `The balance moved by ${dollars(diff)}, not ${dollars(g.amount)}` : 'These don’t match the balance beside them'); });
      }
    }
    prev = r.bal; group = [];
  }
}

/* ---------- screenshots of an account's list ---------- */
const WEEK = [['sunday', 'dimanche'], ['monday', 'lundi'], ['tuesday', 'mardi'], ['wednesday', 'mercredi'], ['thursday', 'jeudi'], ['friday', 'vendredi'], ['saturday', 'samedi']];
/* a line that is only a date, maybe with that day's total at its end: { date, told } or { word } when it leans on the day the picture was taken */
function dayLine(text, taken) {
  const t = flat(text).replace(/[|>:]/g, ' ').replace(/\s+/g, ' ').trim(), rel = t.match(/^(today|yesterday|aujourd'hui|hier)\b/);
  if (rel) return { date: /^(t|a)/.test(rel[0]) ? taken : shift(taken, -1), leans: true, rest: t.slice(rel[0].length).trim(), len: rel[0].length };
  const w = WEEK.findIndex(n => n.some(x => t === x)); if (w >= 0) { let d = taken; for (let i = 0; i < 7; i++) { d = shift(d, -1); if (new Date(d + 'T12:00:00').getDay() === w) break; } return { date: d, leans: true, rest: '' }; }
  const s = plain(text).trim(), d = dateAt(s); return d ? { d, rest: s.slice(d.len).replace(/^[\s|,.•·-]+/, ''), len: d.len } : null;
}
const PENDING = /\b(pending|en attente|processing|authorized|en cours)\b/;
const NOTROW = /\b(available|balance|solde|credit limit|total|owing|owed|spent|due|minimum|limit|this month|ce mois|disponible|net worth)\b/;
function list(lines, opt) {
  const text = lines.map(l => l.text).join('\n'), who = whose(text), low = flat(text), taken = opt.taken || opt.today;
  const comma = (text.match(/\d,\d{2}(?!\d)/g) || []).length > (text.match(/\d\.\d{2}(?!\d)/g) || []).length;
  const right = Math.max(...lines.map(l => l.x1)), left = Math.min(...lines.map(l => l.x0)), w = right - left, items = [], texts = [];
  // a round badge with a letter or a picture in it, left of the name, is read as a stray letter
  lines = lines.map(l => { const n = l.words.findIndex((x, i) => x.s.replace(/[^\p{L}\p{N}$]/gu, '').length > 2 || moneys(dress(l.words.slice(i), l.page, l.y, l.h, l.typical, l.wide), comma)[0]?.from === 0 || dateAt(l.text.slice(l.at.indexOf(i)))), keep = l.words.slice(n), p = l.words[n - 1]; return n > 0 && keep[0].x0 - p.x1 > l.typical * .7 ? dress(keep, l.page, l.y, l.h, l.typical, l.wide) : l; });
  // does a date head the rows under it, or sit inside its row beneath the name? The closer neighbour tells
  let above = 0, below = 0;
  lines.forEach((l, i) => { const p = lines[i - 1], q = lines[i + 1], cut = l.text.search(moneyRe(comma)), d = dayLine(cut > 0 ? l.text.slice(0, cut) : l.text, taken); if (!d || d.leans || /[a-z]{3}/i.test(d.rest) || !p || !q) return; const a = l.y - p.y, b = q.y - l.y; if (a < b * .8 && !dayLine(p.text, taken)) above++; else below++; });
  const inside = above > below;
  let head = null, pending = false, started = false, leans = false;
  lines.forEach((l, i) => {
    const ms = moneys(l, comma).filter(m => !m.foreign && m.x1 > left + w * .6), bare = flat(ms.reduceRight((s, m) => s.slice(0, m.from) + s.slice(m.to), l.text)).replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (/^\d{1,2} ?\d{2}( ?(am|pm))?( .{0,12})?$/.test(bare) && !ms.length && i < 2) return; // the clock at the top of the phone
    if (!ms.length && PENDING.test(bare) && bare.split(' ').length <= 3) { pending = true; started = true; head = { date: null }; texts.push({ wall: true, y: l.y }); return; }
    if (!ms.length && /^(posted|completed|settled|recent|past)( transactions)?$|^transactions( recentes| recent)?$|^(recent )?activity$/.test(bare)) { pending = false; if (/posted|completed|settled/.test(bare)) head = null; texts.push({ wall: true, y: l.y }); return; }
    const day = dayLine(ms.length ? l.text.slice(0, ms[0].from) : l.text, taken);
    // a date alone on its line heads the rows below. A date with small print beside it belongs to the row it is in
    if (day && !/[a-z]{3}/i.test(day.rest) && l.x0 < left + w * .25) {
      const d = day.d ? withYear(settle(day.d, false), taken, 1) : day.date;
      if (!inside) { head = { date: d, leans: day.leans }; pending = false; started = true; texts.push({ wall: true, y: l.y }); return; }
      texts.push({ y: l.y, s: '', date: d, h: l.h, leans: day.leans }); const p = items[items.length - 1];
      if (ms.length) { if (p && p.bal == null) p.bal = ms[0]; else items.push({ m: ms[0], y: l.y, h: ms[0].h, head, pending, early: false }); }
      started = started || !!items.length; return;
    }
    if (ms.length) {
      const m = ms[ms.length - 1];
      if (NOTROW.test(bare) && !(started && head)) { texts.push({ wall: true, y: l.y }); return; }
      const name = l.words.filter(x => x.x1 < m.x0).map(x => x.s).join(' ').trim(), c = Math.min(100, ...l.words.filter(x => x.x1 < m.x0 && /[a-z]/i.test(x.s)).map(x => x.c));
      const prev = items[items.length - 1];
      // a smaller figure right under an amount, with nothing beside it but small print, is the balance after it
      if (prev && prev.bal == null && l.y - prev.y < Math.max(prev.h, m.h) * 2.4 && (m.h < prev.h * .93 || /\b(bal|balance|solde)\b/.test(bare) || !name)) { prev.bal = m; if (name && !/^(bal|balance|solde)/i.test(name)) texts.push({ y: l.y, s: name, h: l.h, c }); return; }
      items.push({ m, y: l.y, h: m.h, head, pending, early: !started });
      if (name) texts.push({ y: l.y, s: name, h: l.h, c, same: true });
      return;
    }
    texts.push({ y: l.y, s: l.text.replace(/\s+/g, ' ').trim(), h: l.h, c: Math.min(100, ...l.words.map(x => x.c)) });
  });
  // figures above the first date are the account's balance, not a transaction
  const real = started && !inside && items.some(i => !i.early) ? items.filter(i => !i.early) : items;
  const pitch = mid(real.slice(1).map((r, i) => r.y - real[i].y)) || 80;
  for (const t of texts) if (!t.wall) {
    const near = real.map(r => ({ r, off: Math.abs(r.y - t.y) })).filter(x => x.off < pitch * .8 && !texts.some(q => q.wall && (q.y - t.y) * (q.y - x.r.y) < 0)).sort((a, b) => a.off - b.off)[0];
    if (near) (near.r.texts ||= []).push(t);
  }
  const minus = real.some(r => r.m.sign === '-'), plus = real.some(r => r.m.sign === '+');
  const cardLike = /\b(credit card|visa|mastercard|amex|credit limit|available credit|carte de credit|statement balance|minimum payment)\b/.test(low) && !/visa debit/.test(low) || minus && !plus && cardByLines(real.filter(r => r.m.sign === '-').map(r => (r.texts || []).map(t => t.s).join(' ')), real.filter(r => r.m.sign !== '-').map(r => (r.texts || []).map(t => t.s).join(' ')));
  // on a card, a list may mark payments with a minus and purchases with nothing
  const paid = real.filter(r => r.m.sign === '-'), flipped = cardLike && minus && !plus && paid.length < real.length / 2 && paid.every(r => (r.texts || []).some(t => has(PAID, t.s) || has(BACK, t.s) || has(/credit/, t.s)));
  const rows = real.map(r => {
    const beside = (r.texts || []).some(t => t.same), ts = (r.texts || []).filter(t => !beside || r.y - t.y < r.h * 2.2).sort((a, b) => a.y - b.y), named = ts.filter(t => /[a-zà-ÿ0-9]/i.test(t.s) && !/^[a-z]$/i.test(t.s)), flags = [];
    const main = named.find(t => !PENDING.test(flat(t.s)) || t.s.length > 14) || named[0];
    let own = ts.find(t => t.date)?.date; const wait = r.pending || ts.some(t => has(PENDING, t.s));
    for (const t of ts) if (!own && t !== main) { const d = datesIn(t.s).map(x => settle(x, false))[0]; if (d) own = withYear(d, taken, 1); else { const x = dayLine(t.s.split(/[•·|,]/)[0], taken); if (x?.leans) { own = x.date; leans = true; } } }
    const date = own || r.head?.date || null; if (!own && r.head?.leans) leans = true;
    let s = r.m.sign === '-' ? -1 : r.m.sign === '+' ? 1 : 0, guess = false;
    if (flipped) s = s < 0 ? 1 : -1; else if (!s) { s = plus && !minus ? -1 : minus && !plus ? 1 : cardLike || plus ? -1 : (guess = true, -1); }
    if (guess && main && has(/\b(deposit|payroll|refund|received|interest earned|depot|remboursement)\b/, main.s)) s = 1;
    if (r.m.c < 70) flags.push('The amount was hard to read');
    if (!main) flags.push('No name could be read'); else if (main.c < 45) flags.push('The name was hard to read');
    if (!date) flags.push(wait ? 'Pending, with no date shown' : 'No date shown');
    if (guess) flags.push('Check if this was money in or out');
    return { date, desc: tidyName(main?.s || ''), amount: cents(s * r.m.n), notes: '', flags, pending: wait, leans: !own && !!r.head?.leans, bal: r.bal ? cents((r.bal.sign === '-' ? -1 : 1) * r.bal.n) : null };
  }).filter(r => r.amount);
  if (rows.filter(r => r.bal != null).length > 1) solve(rows, null);
  if (rows.some(r => r.leans)) leans = true;
  return finish({ kind: cardLike ? 'card' : 'bank', view: 'list', ...who, rows, check: null, notes: [], leans, taken });
}

/* ---------- receipts ---------- */
const TOTALS = /\b(grand total|total (due|cad|amount|paid|a payer|payable|\(cad\))|amount (due|paid|charged)|montant (du|total|a payer)|balance due|total)\b/, NOTTOTAL = /\b(sub ?-?total|sous ?-?total|total (tax|taxes|savings|saved|items?|discount|qty|number|points|avant)|items? total|tax total|you saved|points|total before)\b|sub-total|s\/total/;
const TAXES = /\b(hst|gst|pst|qst|tvh|tps|tvq|rst|tax(es|e)?|taxe)\b/, SUBS = /sub ?-?total|sous ?-?total|total before|total avant/, EXTRA = /\b(tip|gratuity|pourboire|delivery|service fee|service charge|livraison)\b/, HANDED = /\b(cash|change|tender(ed)?|comptant|monnaie|rounding|arrondi)\b/;
const CARDLINE = /\b(visa|master ?card|debit|interac|amex|credit|approved|purchase|payment|paid|paye|amount)\b/;
function receipt(lines, opt) {
  const text = lines.map(l => l.text).join('\n'), comma = (text.match(/\d,\d{2}(?!\d)/g) || []).length > (text.match(/\d\.\d{2}(?!\d)/g) || []).length;
  const flags = [], cash = lines.map(l => moneys(l, comma)), low = lines.map(l => flat(l.text).replace(/\s+/g, ' '));
  // the figure on a label's own line, or alone on the next one
  const beside = i => cash[i][cash[i].length - 1] || (cash[i + 1]?.length === 1 && !/[a-z]{3}/i.test(lines[i + 1].text.replace(/\b(CAD|USD)\b/g, '')) ? cash[i + 1][0] : null);
  const pick = (yes, no) => low.map((t, i) => yes.test(t) && !(no && no.test(t)) ? { i, m: beside(i), t } : null).filter(x => x?.m);
  const totals = pick(TOTALS, new RegExp(`${NOTTOTAL.source}|${HANDED.source}`)), subs = pick(SUBS), taxes = pick(TAXES, /total|included|incl\b|inclus|no\.|number|reg/), extras = pick(EXTRA);
  const sub = subs[0]?.m.n ?? null, added = sub == null ? null : cents(sub + taxes.reduce((s, x) => s + x.m.n, 0)), withTip = added == null ? null : cents(added + extras.reduce((s, x) => s + x.m.n, 0));
  const paid = low.map((t, i) => CARDLINE.test(t) && !HANDED.test(t) && !NOTTOTAL.test(t) ? cash[i][cash[i].length - 1] : null).filter(Boolean);
  // cash handed over, less the change, is the total to the nearest nickel
  const till = re => { const i = low.findIndex(t => re.test(t) && !/total/.test(t)); return i >= 0 ? cash[i][cash[i].length - 1]?.n : null; }, handed = till(/\b(cash|comptant|tender(ed)?)\b/), returned = till(/\b(change|monnaie)\b/), change = handed != null && returned != null ? cents(handed - returned) : null;
  let total = null, sure = false;
  if (totals.length) {
    const strong = totals.filter(x => /grand|due|payer|paid|charged/.test(x.t)), by = v => v != null && totals.find(x => Math.abs(x.m.n - v) < .005);
    const hit = by(withTip) || by(added); total = (hit || strong[strong.length - 1] || totals[totals.length - 1]).m;
    if (hit) { sure = true; const more = totals.filter(x => x.m.n > hit.m.n + .004); if (more.length && !extras.length) { total = more[more.length - 1].m; sure = paid.some(p => Math.abs(p.n - total.n) < .005); } }
    else if (sub != null && total.n >= sub && total.n - sub <= sub * .16 && low.some(t => TAXES.test(t)) || change != null && Math.abs(change - total.n) < .03) sure = true;
    else sure = paid.some(p => p !== total && Math.abs(p.n - total.n) < .005) || totals.filter(x => Math.abs(x.m.n - total.n) < .005).length > 1;
  }
  if (!total) {
    const all = cash.flat().filter(m => !m.foreign);
    const twin = all.filter(m => all.some(o => o !== m && o.n === m.n)).sort((a, b) => b.n - a.n)[0];
    total = twin || null; if (total) flags.push('No total line could be read. Check the amount');
  } else if (!sure && (sub != null || total.c < 80)) flags.push('The total doesn’t match the lines above it. Check the amount');
  else if (total.c < 60 && !sure) flags.push('The amount was hard to read');
  // the day: with a time beside it or the word Date first
  const near = opt.taken || opt.today, days = [];
  lines.forEach((l, i) => { if (/\b(expir|exp\b|valid|return by|avant le)/.test(low[i])) return; for (const d of datesIn(l.text.replace(/(\d)\s?[/-]\s?(\d)/g, '$1/$2'))) {
    if (!d.y && !/\d:\d\d|date/i.test(l.text)) continue;
    const opts = d.a ? [settle(d, false), settle(d, true)] : [d], ok = opts.map(x => withYear(x, near, 1)).filter(s => s && s <= shift(opt.today, 1) && s > shift(near, -1100)); if (!ok.length) continue;
    ok.sort((a, b) => Math.abs(new Date(a) - new Date(near)) - Math.abs(new Date(b) - new Date(near)));
    days.push({ s: ok[0], both: ok.length > 1 && ok[0] !== ok[1], rank: (/\d:\d\d/.test(l.text) ? 2 : 0) + (/date/i.test(l.text) ? 1 : 0) });
  } });
  days.sort((a, b) => b.rank - a.rank); const date = days[0]?.s || null;
  if (!date) flags.push('No date could be read'); else if (days[0].both) flags.push('Check the day and month');
  // the shop: the first line at the top that reads like a name, and the biggest of those
  const stop = Math.min(...[lines.length, ...low.map((t, i) => cash[i].length || /\b(subtotal|total|qty|cashier|order|invoice|receipt|table|server)\b/.test(t) ? i : lines.length)]);
  const top = lines.slice(0, Math.max(1, Math.min(stop, 7))).map((l, i) => ({ l, i, t: l.text.replace(/\s+/g, ' ').trim() })).filter(x => /[a-zà-ÿ]{3}/i.test(x.t) && !dateAt(x.t) && !/\b(welcome|bienvenue|thank|merci|receipt|recu|tel|phone|www|http|street|st\.|ave|avenue|road|rd\b|blvd|unit|store ?#|gst|hst|order|invoice|[a-z]\d[a-z] ?\d[a-z]\d)\b/.test(flat(x.t)) && !/^\d+ /.test(x.t) && !/\.(com|ca)\b/i.test(x.t));
  const best = top.sort((a, b) => (b.l.h - a.l.h > a.l.h * .25 ? 1 : a.l.h - b.l.h > b.l.h * .25 ? -1 : a.i - b.i))[0];
  const desc = tidyName((best?.t || '').replace(/[^\p{L}\p{N}&'.\-+# ]/gu, ' ')), c = best ? Math.min(...best.l.words.filter(w => /[a-z]/i.test(w.s)).map(w => w.c)) : 0;
  if (!desc) flags.push('No shop name could be read'); else if (c < 65) flags.push('Check the shop’s name');
  const back = low.some(t => /\b(refund|remboursement|return total)\b/.test(t) && !/policy|within|days|politique|jours/.test(t));
  const rows = total ? [{ date, desc, amount: cents((back || total.sign === '-' ? 1 : -1) * total.n), notes: '', flags }] : [];
  return finish({ kind: 'receipt', bank: '', brand: /master ?card/.test(low.join(' ')) ? 'Mastercard' : /\bvisa\b(?! debit)/.test(low.join(' ')) ? 'Visa' : /amex|american express/.test(low.join(' ')) ? 'Amex' : '', rows, check: null, notes: [] });
}

/* ---------- putting it together ---------- */
/* a line read again after its direction was turned */
export const moveOf = moved;
function finish(doc) {
  if (doc.kind === 'bank') doc.brand = '';
  for (const r of doc.rows) { r.move = doc.kind === 'receipt' ? null : moved(r, doc.kind); delete r.guess; delete r.fits; }
  return doc;
}
/* a zero read as the letter O, where only a digit can be */
function mend(w) {
  if (!(w.c < 100)) return w;
  const s = w.s.replace(/^((?:jan|feb|fev|mar|apr|avr|may|mai|jun|jui|jul|aug|aou|sep|oct|nov|dec)\.?)([oO]\d|\d[oO])$/i, (_, m, d) => m + d.replace(/o/i, '0')).replace(/^([-+(]?\$?)([\d,oO@]*[oO@][\d,oO@]*)([.,]\d\d\)?)$/, (_, a, b, c) => a + b.replace(/[oO@]/g, '0') + c);
  return s === w.s ? w : { ...w, s, c: /[.,]/.test(s) ? Math.min(w.c, 65) : w.c };
}
/* pages: [{ width, words }]. opt: today, taken (the day a picture was taken, if known), picture */
/* a decimal point lost in a photo ("685" for 6.85) is put back only where the balance beside it moved by exactly that much */
function points(page) {
  let prev = null; const amount = w => /^\$?[\d,]+\.\d{2}$/.test(w?.s || '') ? +w.s.replace(/[$,]/g, '') : null;
  for (const l of linesOf(page)) {
    const last = l.words[l.words.length - 1], bal = amount(last), w = l.words[l.words.length - 2]; if (bal == null) continue;
    if (prev != null && w && /^\d{3,7}$/.test(w.s) && Math.abs(Math.abs(bal - prev) - w.s / 100) < .005) { const fixed = (w.s / 100).toFixed(2), real = page.words.find(x => x === w || x.x0 === w.x0 && x.y0 === w.y0 && x.s === w.s); if (real) real.s = fixed; }
    prev = bal;
  }
}
export function readPages(pages, opt) {
  pages = pages.map(p => ({ ...p, words: p.words.map(mend) }));
  pages.forEach(p => points(p));
  const lines = pages.flatMap((p, i) => linesOf(p, i)); if (!lines.length) return { rows: [], kind: 'none', notes: [], check: null, words: 0 };
  const low = lines.map(l => flat(l.text)), count = pages.reduce((s, p) => s + p.words.length, 0);
  const dated = lines.filter((l, i) => dateAt(l.text) && CENT.test(l.text) && /[a-z]{3}.*\d/i.test(l.text.slice(dateAt(l.text).len))).length, table = lines.some(l => { const h = heads(l); return h && columnsFrom([h]); });
  const till = low.filter(t => SUBS.test(t) || TAXES.test(t) && CENT.test(t)).length, total = low.some(t => TOTALS.test(t) && !NOTTOTAL.test(t));
  const heading = lines.filter(l => { const d = dayLine(l.text, opt.today); return d && !/[a-z]{3}/i.test(d.rest); }).length;
  const order = dated >= 3 || table ? [statement, list, receipt] : till && total && heading < 3 ? [receipt, statement, list] : opt.picture ? (heading || !total ? [list, statement, receipt] : [receipt, list, statement]) : heading ? [statement, receipt, list] : [statement, receipt];
  // a statement's own totals must never pass for a receipt
  if (low.some(t => /credit limit|limite de credit|minimum payment|paiement minimum|(opening|closing|previous|new) balance|solde (precedent|reporte|d.ouverture)|nouveau solde|releve de compte|statement period/.test(t))) order.splice(order.indexOf(receipt), 1);
  // several ways of reading can find something. The one with the most whole rows wins; `order` settles a tie
  const worth = d => d.rows.reduce((s, r) => s + (r.date && r.desc ? 1 : .2) - (r.flags.length ? .3 : 0), 0) + (d.check?.ok ? 5 : 0) + (d.kind === 'receipt' && d.rows.length && till && heading < 3 ? 2.5 : 0);
  let best = null, top = -1;
  for (const read of order) { const d = read(lines, opt), v = d.rows.length ? worth(d) : 0; if (v > top + .01) { top = v; best = d; } }
  return { ...best, words: count };
}

/* ---------- bank exports ---------- */
const field = v => { v = String(v ?? ''); return /[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
/* "Cedar Hardware Ottawa ON" is shown as "Cedar Hardware". Only a town known here is taken off, and only from the end */
const TOWNS = new Set(`ottawa|toronto|montreal|vancouver|calgary|edmonton|winnipeg|quebec|quebec city|hamilton|kitchener|waterloo|cambridge|guelph|london|halifax|dartmouth|victoria|windsor|oshawa|whitby|ajax|pickering|saskatoon|regina|st johns|st. john's|st john's|saint john|moncton|fredericton|charlottetown|barrie|kelowna|abbotsford|sudbury|kingston|saguenay|trois-rivieres|sherbrooke|laval|longueuil|gatineau|hull|aylmer|kanata|nepean|orleans|gloucester|stittsville|barrhaven|manotick|carp|arnprior|almonte|carleton place|rockland|vanier|mississauga|brampton|markham|vaughan|richmond hill|richmond|oakville|burlington|milton|newmarket|aurora|scarborough|etobicoke|north york|east york|thornhill|woodbridge|concord|bolton|caledon|burnaby|surrey|coquitlam|port coquitlam|langley|delta|new westminster|north vancouver|west vancouver|nanaimo|kamloops|prince george|vernon|penticton|red deer|lethbridge|medicine hat|airdrie|st albert|sherwood park|fort mcmurray|grande prairie|brandon|thunder bay|sault ste marie|north bay|timmins|peterborough|belleville|brockville|cornwall|niagara falls|st catharines|welland|brantford|stratford|sarnia|chatham|orillia|collingwood|brossard|terrebonne|repentigny|blainville|levis|drummondville|granby|rimouski|dorval|pointe-claire|kirkland|verdun|westmount|chelsea|cantley|smiths falls|perth|pembroke|petawawa|whitehorse|yellowknife|iqaluit|banff|whistler|canmore|new york|brooklyn|buffalo|boston|chicago|seattle|san francisco|los angeles|san jose|san diego|las vegas|miami|orlando|austin|houston|dallas|denver|portland|philadelphia|atlanta|detroit|washington`.split('|'));
const PEOPLE = /^(london|victoria|hamilton|kingston|regina|windsor|surrey|milton|vernon|stratford|cambridge|aurora|concord|richmond|perth|chelsea|kirkland|vanier|brandon|austin|houston|dallas|denver|washington|delta|orleans|carp|hull|chatham|aylmer|bolton|jackson|gloucester|aldershot|cornwall|sherbrooke|granby)$/;
const PLACE = /^(ON|QC|PQ|BC|AB|MB|SK|NS|NB|NL|NF|PE|PEI|YT|NT|NU|NY|CA|WA|IL|MA|TX|FL|NV|CO|OR|PA|GA|MI|DC|ME|NJ|OH)$/;
export function shortName(desc) {
  let w = String(desc || '').trim().split(/\s+/); const was = w.join(' '); if (/transfer|\btfr\b/i.test(was)) return was;
  if (w.length > 3 && /^(CA|CAN|CANADA|USA|US)$/i.test(w[w.length - 1]) && PLACE.test(w[w.length - 2].toUpperCase())) w = w.slice(0, -1);
  const last = w[w.length - 1], place = PLACE.test(last), body = place ? w.slice(0, -1) : w;
  for (const n of [3, 2, 1]) {
    if (body.length <= n || !place && body.length - n < 2) continue; const town = flat(body.slice(-n).join(' ')), rest = body.slice(0, -n), end = flat(rest[rest.length - 1]);
    if (!TOWNS.has(town) || !place && PEOPLE.test(town) || /^(of|de|du|des|in|a|the|la|le|les|for|to|from|and|et|&|via|st|north|south|east|west|hotel)$/.test(end) || !/[a-z]{2}/.test(flat(rest.join(' ')))) continue;
    return rest.join(' ').replace(/[\s,/-]+$/, '');
  }
  return was;
}
/* rows as the plain CSV that readBank knows, so duplicates, trades and categories work the same for every kind of file */
export const toCsv = rows => 'Date,Description,Amount\n' + rows.map(r => [r.date, field(r.desc || 'No description'), r.amount.toFixed(2)].join(',')).join('\n');
export function readOfx(text) {
  const tag = (b, n) => { const m = b.match(new RegExp(`<${n}>([^<\\r\\n]*)`, 'i')); return m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&apos;|&#39;/g, '\'').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim() : ''; };
  const card = /<CCSTMTRS>|<CCACCTFROM>/i.test(text), who = whose(tag(text, 'ORG') + ' ' + tag(text, 'FI'));
  const rows = [...text.matchAll(/<STMTTRN>([\s\S]*?)(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>)/gi)].map(([, b]) => {
    const d = tag(b, 'DTPOSTED').match(/^(\d{4})(\d\d)(\d\d)/), amount = Number(tag(b, 'TRNAMT').replace(/^(-?\d+),(\d\d)$/, '$1.$2')), name = tag(b, 'NAME'), memo = tag(b, 'MEMO');
    return { date: d ? isoOf(+d[1], +d[2], +d[3]) : null, desc: tidyName(memo && !name.includes(memo) && (!name || GENERIC.test(name + ' ')) ? `${name} ${memo}` : name || memo || tag(b, 'TRNTYPE')), amount: cents(amount), notes: '', flags: [] };
  }).filter(r => r.date && r.amount);
  return finish({ kind: card ? 'card' : 'bank', ...who, saving: /SAVINGS/i.test(tag(text, 'ACCTTYPE')), rows, check: null, notes: /^USD$/i.test(tag(text, 'CURDEF')) && !homely() ? [DOLLARS] : [] });
}
const HEADS = [[/date de (la )?transaction|date d.operation/, 'Transaction date'], [/date d.inscription/, 'Posted date'], [/^debits?( \(\$\))?$|^retraits?( \(\$\))?$/, 'Debit'], [/^credits?( \(\$\))?$|^depots?( \(\$\))?$/, 'Credit'], [/^montant/, 'Amount'], [/^solde/, 'Balance'], [/^(libelle|descriptif)/, 'Description']];
export function readCsv(text, name = '') {
  const rows = parseCsv(text), none = error => ({ kind: 'bank', rows: [], error, notes: [], check: null });
  if (!rows.length) return none('This file is empty.');
  let at = rows.findIndex((r, i) => i < 15 && r.length > 2 && r.some(c => /date/i.test(c)) && !r.some(c => /\d/.test(c) && /^[\d$.,/\s-]+$/.test(c)));
  let body = at >= 0 ? rows.slice(at) : rows, card = false;
  if (at >= 0) {
    let head = body[0].map(h => { const f = flat(h).trim(); return HEADS.find(([re]) => re.test(f))?.[1] || h; });
    const low = head.map(flat), shop = low.findIndex(h => /^merchant( name)?$/.test(h));
    card = low.some(h => /card|merchant|posted date|posting date|date processed|^type$/.test(h)) && !low.some(h => /balance|funds|withdraw|cheque|first bank/.test(h));
    // columns that name a person, a place or a kind of shop aren't what was bought
    const drop = low.map((h, i) => /holder|name on|member|merchant (category|city|state|country|postal|zip)|^category|postal|country|reference|^filter$|status|rewards|^time$|cheque number|account number|card (number|no|#)|usd\$/.test(h) || shop >= 0 && i !== shop && /description|merchant/.test(h));
    const day = low.findIndex(h => /^(transaction |trans\.? )?date$/.test(h)); if (day >= 0) low.forEach((h, i) => { if (i !== day && /date/.test(h)) drop[i] = true; });
    body = [head, ...body.slice(1)].map((r, n) => r.map((c, i) => n && drop[i] ? '' : n ? c : drop[i] ? 'x' : c));
  } else if (rows.length > 2) {
    // no column names: a column that says the same thing on every row is the branch or the account
    const width = Math.max(...rows.map(r => r.length)), same = [...Array(width).keys()].filter(i => rows.every(r => (r[i] || '') === (rows[0][i] || '')) && !/\d[.,]\d\d$/.test(rows[0][i] || '') && !/\d{4}/.test(rows[0][i] || '') && rows[0][i]);
    body = rows.map(r => r.map((c, i) => same.includes(i) ? '' : /^[\d*Xx]{8,}$/.test(c) && /[*Xx]/.test(c) ? '' : c));
  }
  body = body.filter(r => !r.some(c => /^(beginning|opening|ending|closing) balance/i.test(c)));
  const got = readBank(body.map(r => r.map(field).join(',')).join('\n'), { account: '\u0000' });
  if (got.error) return none(got.error);
  const who = whose(rows.slice(0, Math.max(at, 0) + 1).flat().join(' ') + ' ' + name); if (/credit|visa|mastercard|amex|\bcard\b/i.test(name.replace(/credit[ _-]*union/gi, '')) && !/cheq|check|saving/i.test(name)) card = true;
  const out = got.rows.map(r => ({ date: r.date, desc: tidyName(r.desc), amount: r.type === 'income' ? r.amount : -r.amount, notes: '', flags: [] })), notes = [];
  // a card's own export often lists purchases as plus and payments as minus. The payments tell which way round it is
  const paid = out.filter(r => has(PAID, r.desc) && !has(/bill|loan|mortgage|payroll|facture/, r.desc) && (card || has(/thank you|merci|received|recu/, r.desc) && !has(CARDS, r.desc))), ups = out.filter(r => r.amount > 0).length;
  const looksCard = card || paid.length && !out.some(r => has(/payroll|salary|withdrawal|atm|e-?transfer|deposit|transfer (to|from)|loan|mortgage/, r.desc) || has(CARDS, r.desc) && has(PAID, r.desc)) && !(at >= 0 && body[0].some(h => /balance|withdraw|funds/i.test(h)));
  let ask = false;
  if (looksCard && (paid.length ? paid.filter(r => r.amount < 0).length > paid.length / 2 : ups > out.length / 2)) { out.forEach(r => { r.amount = -r.amount; }); card = true; if (!paid.length && got.unsigned) ask = true; }
  else if (got.unsigned) { ask = true; }
  if (looksCard) card = true;
  if (ask) notes.push(card ? 'The file doesn’t say which way the money went. These were taken as purchases.' : 'The file doesn’t mark money going out, so every line shows as money in.');
  if (got.skipped > got.unclear) { const n = got.skipped - got.unclear; notes.push(`${n === 1 ? '1 line was' : `${n} lines were`} left out: no readable date or amount.`); }
  if (got.unclear) notes.push(`${got.unclear === 1 ? '1 line was' : `${got.unclear} lines were`} left out: the file doesn’t show if ${got.unclear === 1 ? 'it is' : 'they are'} money in or out.`);
  return { ...finish({ kind: card ? 'card' : 'bank', ...who, rows: out, check: null, notes }), swap: ask };
}
export const readText = (text, name) => /<OFX>|OFXHEADER/i.test(text) ? readOfx(text) : readCsv(text, name);

/* the day a picture was taken, from its name or from what the camera wrote in it. null when neither says */
export function takenOn(name, bytes) {
  const n = String(name || '').match(/(20\d\d)[-_.]?(0[1-9]|1[0-2])[-_.]?([0-2]\d|3[01])(?!\d{3})/); if (n) return isoOf(+n[1], +n[2], +n[3]);
  if (bytes) { const s = new TextDecoder('latin1').decode(bytes.subarray(0, 200000)), m = s.match(/(20\d\d):(\d\d):(\d\d) \d\d:\d\d:\d\d/); if (m) return isoOf(+m[1], +m[2], +m[3]); }
  return null;
}
