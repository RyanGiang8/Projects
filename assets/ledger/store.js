/* My Budget: data model, storage, migration, sample data and every calculation. Nothing in here touches the page. */

import { KINDS, kindFrom, guessRegion } from './region.js'; import { boardFor } from './tickers.js';
const KEY = 'ledger_v3', MARKET = 'ledger_market';

/* ---------- dates (local time, never UTC) ---------- */
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const day = s => new Date(s + 'T12:00:00');
export const today = () => iso(new Date());
export const addDays = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
export const addMonths = (s, n) => { const d = day(s), dom = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(dom, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return iso(d); };
export const daysBetween = (a, b) => Math.round((day(b) - day(a)) / 864e5);
export const monthOf = s => s.slice(0, 7);
export const daysIn = m => new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
export const shiftMonth = (m, n) => monthOf(addMonths(m + '-01', n));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- categories ---------- */
export const GROUPS = [
  { id: 'home', name: 'Home and bills', cats: ['Housing', 'Utilities', 'Insurance', 'Subscriptions'] },
  { id: 'living', name: 'Essentials', cats: ['Groceries', 'Transportation', 'Health', 'Education', 'Other'] },
  { id: 'fun', name: 'Lifestyle', cats: ['Food & Dining', 'Entertainment', 'Shopping', 'Travel'] },
  { id: 'invested', name: 'Invested', cats: ['Investing'] },
  { id: 'kept', name: 'Left over', cats: [] }
];
export const SPEND_CATS = GROUPS.flatMap(g => g.cats);
export const INCOME_CATS = ['Salary', 'Freelance', 'Investment income', 'Gifts', 'Refunds', 'Other income'];
/* money back on something you bought lowers what that category cost. t.of names the category; without one, or for money from the government, it is income */
const REFUNDABLE = SPEND_CATS.filter(c => c !== 'Investing');
export const refundOf = t => t.type === 'income' && t.category === 'Refunds' && REFUNDABLE.includes(t.of) ? t.of : '';
export function refundFor(desc) {
  const d = String(desc || ''); if (/\b(gst|hst|cra|irs|tax|carbon|climate|rebate|cash ?back|reimburs\w*|deposit)\b/i.test(d)) return '';
  const c = guessCategory(d.replace(/\b(refund(ed)?|returned|returns?|reversal|remboursement|money back|back from|from|credit)\b/gi, ' ').replace(/\s+/g, ' ').trim()); return c !== 'Other' && REFUNDABLE.includes(c) ? c : '';
}
export const groupOf = cat => (GROUPS.find(g => g.cats.includes(cat)) || GROUPS[1]).id;

/* Whole words only, read top to bottom, so a phrase that would mislead a later line comes first. Accents are taken off before matching */
const HINTS = [
  // names that hold a word meaning something else
  ['Other', /\b(animal|veterinary|vet|pet) (hospital|clinic|care)\b/],
  ['Travel', /\b(rent[ -]a[ -]car|car rentals?|truck rentals?|enterprise rent\w*|budget rent\w*|u[ -]?haul)\b/],
  ['Transportation', /\b(gas (bar|station)|(costco|canadian tire|superstore|walmart|safeway|loblaws|sobeys|co[ -]?op) (gas\w*|fuel)|(bell|rogers|hospital|airport|metro|hotel|university|college) parking|indigo park\w*|pay ?by ?phone|metro transit|metrolinx|parking|esso|ultramar|petro[ -]?canada)\b/],
  ['Entertainment', /\b((rogers|bell|scotiabank|canadian tire) (centre|center|arena|place|mts place)|sports? tickets?)\b/],
  ['Food & Dining', /\b(uber ?eats|taco bell|sports bar|harvey'?s)\b/],
  ['Education', /\b((campus|university|college) book\w*|bar exam|driving school)\b/],
  ['Subscriptions', /\b(amazon prime|prime member\w*|amazon web services|aws|xbox game pass|playstation plus)\b/],
  ['Shopping', /\b((shoe|book|hardware|department|computer|phone) store|golf town|dollar (tree|store|general|mart)|water store)\b/],
  // the usual words
  ['Housing', /\b(rent|mortgage|condo fees?|strata|property (tax|taxes|management|mgmt)|landlord|apartments?)\b/],
  ['Insurance', /\b(insurance|assurances?|intact|belair\w*|sun ?life|manulife|canada life|blue cross|co[ -]?operators|wawanesa|aviva|state farm|allstate|geico|desjardins ins)\b/],
  ['Utilities', /\b(hydro|enbridge|electric|electricity|water bill|utility|utilities|internet|bell|rogers|telus|fido|koodo|phone|virgin (plus|mobile)|(freedom|public|lucky|t)[ -]?mobile|videotron|cogeco|shaw (cable|communications|direct)|eastlink|sasktel|teksavvy|epcor|enmax|fortis\w*|alectra|verizon|comcast|xfinity|at&t|heat)\b/],
  ['Subscriptions', /\b(netflix|spotify|disney|crave|hulu|paramount\+?|icloud|apple\.com\/bill|apple (music|tv|one)|google (one|storage|workspace)|youtube\w*|adobe|microsoft|patreon|substack|prime video|audible|chatgpt|openai|claude|anthropic|canva|github|dropbox|squarespace|godaddy|quickbooks|duolingo|1password|nordvpn|globe and mail|nytimes|subscription)\b/],
  ['Groceries', /\b(grocer\w*|epicerie|loblaws?|metro|farm boy|sobeys|no ?frills|food ?basics|freshco|costco|superstore|walmart|wal-mart|t&t|whole ?foods|bakery|boulangerie|longo'?s|fortinos|zehrs|valu ?mart|your independent|safeway|save[ -]on[ -]foods|iga|provigo|maxi|super c|foodland|bulk barn|trader joe'?s|kroger|publix|aldi|wegmans|supermarkets?|supermarche|marche|farmers'? market|fruiterie|butcher|instacart|7[ -]?eleven|circle k|couche[ -]?tard|convenience|depanneur)\b/],
  ['Food & Dining', /\b(coffee|cafe|tim hortons?|starbucks|bridgehead|second cup|restaurants?|lunch|dinner|brunch|breakfast|pizza|pizzeria|sushi|shawarma|pho|mcdonald'?s?|a&w|wendy'?s|burgers?|subway|kfc|popeyes|dairy queen|chipotle|swiss chalet|st[ -]hubert|the keg|domino'?s|dunkin\w*|panera|chick-fil-a|taco\w*|noodles?|ramen|poke|thai|bistro|grill|diner|eatery|steakhouse|donuts?|bubble tea|gelato|ice cream|doordash|skip|skipthedishes|grubhub|takeout|catering|bar|pub|brewery|brewing|beer)\b/],
  ['Transportation', /\b(gas|gasoline|fuels?|petro|petro-?canada|petrol|esso|shell|mobil|chevron|exxon\w*|sunoco|ultramar|uber|lyft|taxi|cabs?|parkade|impark|tolls?|407 ?etr|oc transpo|transit|ttc|stm|translink|presto|compass card|bus|train|via rail|amtrak|bixi|communauto|zipcar|car ?wash|oil change|mr\.? lube|jiffy lube|kal tire|auto (parts|repair|service|glass|body))\b/],
  ['Health', /\b(pharmac\w*|pharma|pharmaprix|pharmasave|jean coutu|shoppers|rexall|london drugs|cvs|walgreens|drug ?(mart|store)|dentists?|dental|doctor|medical|clinic|hospital|gym|goodlife|fit4less|fitness|yoga|pilates|ymca|physio\w*|chiro\w*|therapy|massage|optometr\w*|optical|glasses|vitamins?)\b/],
  ['Entertainment', /\b(movies?|cineplex|cinemas?|imax|theat(re|er)s?|concerts?|ticket\w*|steam|steamgames|nintendo|playstation|xbox|games?|gaming|arcade|bowling|golf|books?|bookstore|bookshop|librairie|museum|musee|zoo|aquarium|eventbrite|lcbo|saq|liquor|cannabis|casino|lottery)\b/],
  ['Education', /\b(tuition|courses?|udemy|coursera|textbooks?|cpa|exam|tutor\w*|university|universite|college|school)\b/],
  ['Travel', /\b(flights?|air canada|westjet|porter|air transat|flair air\w*|(delta|united|american) air\w*|airlines?|airways|hotels?|motel|inn|hostel|resort|marriott|hilton|hyatt|best western|airbnb|vrbo|booking\.com|expedia|hertz|avis)\b/],
  ['Investing', /\b(questrade|wealthsimple|qtrade|brokerage|robinhood|vanguard|tfsa|rrsp|fhsa|invest\w*)\b/],
  ['Shopping', /\b(amazon\w*|amzn|ikea|winners|homesense|marshalls|tj ?maxx|best ?buy|staples|dollarama|hardware|rona|reno[ -]depot|lowe'?s|lee valley|canadian tire|home depot|old navy|h&m|zara|uniqlo|lululemon|aritzia|sephora|nordstrom|clothes|clothing|shoes?|footwear|apparel|jewell?er\w*|furniture|wayfair|structube|value village|thrift|etsy|ebay|aliexpress|temu|shein|michaels|toys?|sport ?chek|sports?|sporting goods|decathlon|mec|apple store|memory express|canada computers|giant tiger|pet valu|petsmart|petland|pets?|florist|flowers?|plants|garden cent(re|er))\b/],
  // names that are only sometimes what they look like, so everything clearer has been tried
  ['Transportation', /\b(pioneer|husky|irving|macewen)\b/],
  ['Entertainment', /\b(indigo|chapters|coles|ski|skating)\b/],
  ['Groceries', /\bco[ -]?op\b/],
  ['Shopping', /\b(gap|roots|simons|the bay|target)\b/]
];
const INCOME_HINTS = [['Salary', /\b(pay ?che(ck|que)|payroll|salary|wages|direct deposit)\b/i], ['Refunds', /\b(refund\w*|returns?(?! (of|on)\b)|returned|reimburse\w*|back from|reversal|remboursement|rebate|gst|cra|cash ?back)\b/i], ['Freelance', /\b(freelance|invoice|client|gig|photo shoot|session)\b/i], ['Investment income', /\b(dividend|interest|distribution)\b/i], ['Gifts', /\b(gift|birthday)\b/i], ['Salary', /\bgot paid\b|^(my )?pay$|^(\w+ )?bonus\b|^tips$/i]];
const EARNED = /\b(pay ?che(ck|que)|payroll|salary|wages|direct deposit|refund|rebate|gst|cra|tax return|cash ?back|got paid|reimburse(d|ment)|dividends?|gift from|paid me|birthday money|interest (earned|received|paid)|savings interest|earned interest|side gig|client paid|child benefit|scholarship|bursary|pension|winnings|back from)\b|^(my )?pay$|^(\w+ )?bonus$|^tips$|^(received|sold|earned)\b|^freelance( \w+)?$/i; // typed words that mean money came in
/* something sent back is money in too. "Return" alone may be a flight or a trip */
const sentBack = d => /^returned (?!(to|from)\b)|\breturn$/i.test(d) && !/\b(flight|trip|ticket|train|bus|ferry|cab|taxi|uber|via|air|westjet|porter|via rail|go)\b/i.test(d);
const merchantOf = s => { const all = String(s || '').toLowerCase(); return all.replace(/[#*]?\d{3,}/g, ' ').replace(/[^\p{L}\p{M}& ]+/gu, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 3).join(' ') || all.trim().slice(0, 40); }; // a name with no letters in it, like 407, is itself
const names = new Map(); export const merchant = s => { let m = names.get(s); if (m === undefined) { if (names.size > 2e4) names.clear(); names.set(s, m = merchantOf(s)); } return m; };
export function guessCategory(desc, type = 'expense') {
  const m = merchant(desc);
  const learned = m && db.rules[type + ':' + m];
  if (learned) return learned;
  const said = String(desc || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u2019/g, "'").toLowerCase();
  // money sent to a person: the name may be Bell or Porter, so only rent is read from it
  const list = type === 'income' ? INCOME_HINTS : /\be-?\s?transfers?\b|\be-?tfr\b/.test(said) ? HINTS.filter(([c]) => c === 'Housing') : HINTS;
  return (list.find(([, re]) => re.test(said)) || [type === 'income' ? 'Other income' : 'Other'])[0];
}
/* nothing in the name says what it was, and nobody has said so either */
export const unsure = (desc, type) => !db.rules[type + ':' + merchant(desc)] && /^Other/.test(guessCategory(desc, type));
export const learn = tx => { const m = merchant(tx.desc); if (m && tx.category) db.rules[tx.type + ':' + m] = tx.category; };

/* "tim hortons" is a name, so each word gets its capital. "gas for the car" is a phrase, and only starts with one */
const titled = s => /^[\p{Ll}\p{M}' &-]+$/u.test(s) && s.split(' ').length < 4 && !/\b(for|with|and|at|from|to|the|of|in|on|my|a|an|by)\b/.test(s) ? s.replace(/(^| )\p{L}/gu, c => c.toUpperCase()) : s[0].toUpperCase() + s.slice(1);

/* ---------- typed entry: "farm boy 82.10 yesterday" ---------- */
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_SAID = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const dated = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate() ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '';
const EACH = { month: 'monthly', mo: 'monthly', week: 'weekly', wk: 'weekly', year: 'yearly', yr: 'yearly' };
/* one amount as people write it: 1,200.50  1 200,50  45,99  45.678  .75 */
const figure = t => { const n = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) ? t.replace(/,/g, '') : t.replace(/\s/g, '').replace(',', '.'); return Math.round(+n * 100) / 100; };
export function parseEntry(text) {
  let s = ' ' + text.trim().replace(/\s+/g, ' ') + ' ', date = today(), every = '', weekly = false;
  const trade = tradeSaid(s); if (trade) s = trade.rest;
  const take = (re, fn) => { const m = s.match(re); if (m && fn(m) !== false) s = s.replace(m[0], ' '); };
  take(/\s(\d{4}-\d{2}-\d{2})\s/, m => isNaN(day(m[1])) ? false : void (date = m[1]));
  take(/\s(today|tonight|this morning|this afternoon|this evening|yesterday|last night|tomorrow)(?=\s)/i, m => { date = addDays(today(), /^(y|last)/i.test(m[1]) ? -1 : /^tom/i.test(m[1]) ? 1 : 0); });
  take(/\slast week(?=\s)/i, () => { date = addDays(today(), -7); });
  // 12/03 or 3/12/2026 can be read two ways: the one that is nearest behind today
  take(/\s(?:on\s)?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?=\s)/, m => {
    if (!m[3] && !/\d/.test(s.replace(m[0], ' '))) return false;
    const both = [[+m[1], +m[2]], [+m[2], +m[1]]], now = today(), yr = +now.slice(0, 4), gap = d => Math.abs(daysBetween(d, now)), nearest = l => l.filter(Boolean).sort((a, b) => gap(a) - gap(b))[0];
    if (m[3]) { const y = +(m[3].length === 2 ? '20' + m[3] : m[3]); date = nearest(both.map(([mo, d]) => dated(y, mo, d)).filter(d => d <= now)) || nearest(both.map(([mo, d]) => dated(y, mo, d))) || ''; if (!date) { date = now; return false; } return; }
    const every_ = y => both.map(([mo, d]) => dated(y, mo, d)).filter(Boolean), past = [...every_(yr), ...every_(yr - 1)];
    // the last four months first, then just into the new year, then whatever is nearest behind
    date = nearest(past.filter(d => d <= addDays(now, 1) && d >= addDays(now, -120))) || every_(yr + 1).find(d => d <= addDays(now, 60)) || nearest(past.filter(d => d <= now)) || ''; if (!date) { date = now; return false; }
  });
  take(/\s(a|an|one|two|three|\d{1,2}) (day|week)s? ago\s/i, m => { const n = { a: 1, an: 1, one: 1, two: 2, three: 3 }[m[1].toLowerCase()] || +m[1]; date = addDays(today(), -n * (/w/i.test(m[2]) ? 7 : 1)); });
  const said = (mo, d, y) => { const n = MONTHS.indexOf(mo.slice(0, 3).toLowerCase()) + 1, now = +today().slice(0, 4), k = dated(+y || now, n, +d); if (!k) return false; const next = !y && dated(now + 1, n, +d); date = !y && k > addDays(today(), 1) ? dated(now - 1, n, +d) || k : next && k < addDays(today(), -300) && next <= addDays(today(), 60) ? next : k; }; // around New Year, "jan 5" is next week and not eleven months ago
  take(new RegExp(`\\s(?:on\\s)?(${MONTH_SAID})\\.?\\s(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s(20\\d\\d))?,?(?=\\s)`, 'i'), m => said(m[1], m[2], m[3]));
  take(new RegExp(`\\s(?:on\\s)?(?:the\\s)?(\\d{1,2})(?:st|nd|rd|th)?\\s(?:of\\s)?(${MONTH_SAID})\\.?(?:,?\\s(20\\d\\d))?(?=\\s)`, 'i'), m => said(m[2], m[1], m[3]));
  take(/\s(on\s|last\s)?(sun|mon|tue|wed|thu|fri|sat)(s|r|rs|day|sday|nesday|rsday|urday)?(?=\s)/i, m => {
    if (!m[1] && !m[3] && /^s?un$|^mon$|^sun$/i.test(m[2]) && /^\s+[a-z]/i.test(s.slice(m.index + m[0].length))) return false; // Sun Life, sun screen
    const want = WEEKDAYS.findIndex(w => w.startsWith(m[2].toLowerCase()));
    date = addDays(today(), -(((new Date().getDay() - want) + 7) % 7 || 7)); weekly = true;
  });
  // "due jan 6" is ahead, not last January
  if (/\sdue\s/i.test(' ' + text + ' ')) { s = s.replace(/\sdue(?: on)?\s/i, ' '); while (date < today()) date = weekly ? addDays(date, 7) : onDay(shiftMonth(monthOf(date), 12), +date.slice(8)); }
  take(/\s(?:every (?:two|2|other|second) weeks?|bi-?weekly|fortnightly|every fortnight)(?=\s)/i, () => { every = 'biweekly'; });
  take(/\s(?:twice (?:a|per|every) month|(?:semi|bi)-?monthly|two times a month)(?=\s)/i, () => { every = pairFor(date); });
  take(/\s(?:quarterly|every (?:3|three) months|every quarter)(?=\s)/i, () => { every = 'quarterly'; });
  take(/\s(?:every (?:6|six) months|semi-?annually|twice a year)(?=\s)/i, () => { every = 'halfyear'; });
  take(/\s(?:every|each) (month|week|year)(?=\s)/i, m => { every = EACH[m[1].toLowerCase()]; });
  take(/^\s(monthly|weekly|yearly)(?=\s)|\s(monthly|weekly|yearly)\s$/i, m => { every = (m[1] || m[2]).toLowerCase(); });
  // how often, and the words around an amount: "1200 a month", "about 4 bucks". What is left of them is a $ on the amount
  s = s.replace(/(\d\$?)\s?(?:\/\s?|per |an? |each |every )(month|mo|week|wk|year|yr)\b/i, (_, n, e) => { every = EACH[e.toLowerCase()]; return n.replace('$', '') + '$ '; })
    .replace(/(\d\$?) (monthly|weekly|yearly)\b/i, (_, n, e) => { every = e.toLowerCase(); return n.replace('$', '') + '$ '; })
    .replace(/(\d)\s?(?:bucks?|dollars?)\b/i, '$1$').replace(/\s(?:for |about |around |roughly |maybe |like )+(?=[$+]?\s?\.?\d)/i, ' ');
  if (trade) return { date, amount: Math.round(trade.shares * trade.price * 100) / 100, desc: `${trade.type === 'sell' ? 'Sold' : 'Bought'} ${trade.shares} ${trade.name}`, type: 'expense', category: 'Investing', trade };
  // "60, parking 12": each part names something and ends in its own amount, so together they are one total. "Split 3 ways" is a share
  let amount = null, plus = false, ways = 1;
  take(/\s(?:split|divided|shared)(?: it)?(?: (?:between|by|among))? (\d{1,2}|two|three|four|five|six)(?: (?:ways|people|of us))?(?=\s)|\ssplit in half(?=\s)/i, m => { ways = m[1] ? { two: 2, three: 3, four: 4, five: 5, six: 6 }[m[1].toLowerCase()] || +m[1] : 2; });
  const parts = s.trim().split(/,\s+(?:and\s+)?|\s+(?:and|plus|\+)\s+/i), each = parts.map(p => p.match(/^([^\d]*[\p{L}][^\d]*?)\s\$?(\d+(?:[.,]\d{1,2})?)\$?$/u));
  if (parts.length > 1 && each.every(Boolean)) s = ` ${each.map(m => m[1].trim()).join(', ')} ${each.reduce((n, m) => n + figure(m[2]), 0).toFixed(2)} `;
  s = s.replace(/(\d),(?=\s)/g, '$1 ').replace(/\s\$?(\d+(?:\.\d+)?)k(?=\s)/i, (_, n) => ` ${Math.round(n * 1000)}$ `);
  let abroad = ''; s = s.replace(/([€£¥])\s?(\d[\d.,]*)|(\d[\d.,]*)\s?([€£¥]|eur(?:os?)?|gbp|jpy|yen|usd|us dollars|cad)(?=\s)/i, (_, a, n, n2, b) => { const c = { '€': 'EUR', '£': 'GBP', '¥': 'JPY', e: 'EUR', g: 'GBP', j: 'JPY', y: 'JPY', u: 'USD', c: 'CAD' }[(a || b)[0].toLowerCase()]; if (c !== home()) abroad = c; return ` ${n || n2}$ `; });
  const nums = [...s.matchAll(/\s([+-])?\s?(\$)?\s?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d{1,2}(?: \d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d+)?|\.\d{1,2})\s?(\$)?(?=\s)/g)];
  if (!nums.length) nums.push(...s.matchAll(/([+-])?(\$)?(\d+(?:[.,]\d{1,2})?)()(?=\s)/g)); // joined to a word: "coffee5.50"
  const pick = nums.find(m => m[1] === '+' || m[2] || m[4]) || nums.find(m => /[.,]/.test(m[3])) || nums[nums.length - 1];
  if (pick) { amount = Math.round(figure(pick[3]) / ways * 100) / 100; plus = pick[1] === '+'; s = s.slice(0, pick.index) + ' ' + s.slice(pick.index + pick[0].length); }
  const desc = s.replace(/\s+/g, ' ').trim(), move = !plus && moveSaid(desc);
  if (move) return { date, amount, type: 'transfer', category: '', ...move };
  const type = plus || EARNED.test(desc) || sentBack(desc) ? 'income' : 'expense', account = accountSaid(desc, type);
  const kept = account && desc.replace(/ from (my )?savings?( account)?$/i, ''), name_ = kept || desc;
  return { ...(abroad ? { abroad } : {}), date, amount, desc: name_ && titled(name_), type, category: guessCategory(name_, type), ...(every ? { every } : {}), ...(account ? { account } : {}) };
}
/* "bought 5 xeqt at 44.80": a trade, when the name is a ticker the app knows or is written like one */
function tradeSaid(s) {
  const m = s.match(/\s(bought|buy|sold|sell)\s(\d+(?:\.\d+)?)\s(shares? (?:of )?|units? (?:of )?)?([a-z][a-z0-9.-]{0,9})\s(?:at|@|for)\s?\$?(\d+(?:[.,]\d+)?)(?: (?:each|a share|per share))?(?=\s)/i); if (!m) return;
  const [all, side, n, shares, said, at] = m, up = said.toUpperCase(), known = [...db.holdings.map(h => h.symbol), ...db.watch, ...boardFor(region()).map(b => b[0])].filter(x => !/[=^]/.test(x)), hit = known.find(x => x === up) || known.find(x => x.replace(/\.(TO|V|NE|CN)$|-(CAD|USD)$/, '') === up);
  if (!hit && !shares && said !== up || !(+n > 0)) return;
  return { type: /^s/i.test(side) ? 'sell' : 'buy', shares: +n, symbol: hit || '', name: up, price: +at.replace(',', '.'), rest: s.replace(all, ' ') };
}
/* "moved 200 to savings", "paid off visa 450": your own money changing accounts, which is not spending. Only when both accounts are clear */
export const everyday = () => db.accounts.find(a => a.kind === 'cash' && !/saving/i.test(a.name)) || db.accounts.find(a => a.kind === 'cash');
function moveSaid(desc) {
  const said = ' ' + desc.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '; if (/ e ?transfer| etransfer| interac /.test(said)) return;
  const plain = a => a.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), only = l => l.length === 1 ? l[0] : undefined;
  const find = w => { w = w.replace(/^(my|the|our) /, '').replace(/ (account|card)$/, '').replace(/^master card$/, 'mastercard').trim(); if (!w) return;
    return only(db.accounts.filter(a => plain(a) === w)) || only(db.accounts.filter(a => (' ' + plain(a) + ' ').includes(' ' + w + ' ')))
      || (/^savings?$/.test(w) ? only(db.accounts.filter(a => a.kind === 'cash' && /saving/i.test(a.name))) : /^(credit|visa|mastercard|amex)$/.test(w) ? cardFor(w) : /^(chequing|checking|chequings|bank|debit)$/.test(w) ? everyday() : undefined); };
  const from = said.match(/ (?:from|out of) (.+?)(?= to | into | for | on | $)/)?.[1], to = said.match(/ (?:to|into|in|on|towards?) (.+?)(?= from | out of | for | $)/)?.[1];
  const moving = / (moved?|moving|transfer(?:red|ring)?|put|sent|deposit(?:ed)?|saved?) /.test(said), paying = / (paid|pay|paying|payment) /.test(said);
  let a, b;
  if (moving || / (to|into) (my )?savings /.test(said)) { b = to && find(to); a = from ? find(from) : everyday(); if (!b && from && a) b = a === everyday() ? undefined : everyday(); if (!to && !from) return; }
  else if (paying && !/ for /.test(said)) { const strip = s => s.replace(/ (?:from|out of) .+/, ' ').replace(/ (paid|pay|paying|payment|off|down|bill|balance|to|on) /g, ' ').replace(/ (paid|pay|paying|payment|off|down|bill|balance|to|on) /g, ' ').trim(), card = to && find(to) || find(strip(said)); if (card?.kind === 'debt' && !/loan|mortgage/i.test(card.name)) { b = card; a = from && find(from) || everyday(); } }
  else if (from && / (took|withdrew|out) /.test(said)) { a = find(from); b = everyday(); }
  if (!a || !b || a === b) return;
  return { account: a.id, to: b.id, desc: b.kind === 'debt' ? b.name + ' payment' : `${a.name} to ${b.name}` };
}
const cardFor = word => { const name = a => a.name.toLowerCase().replace(/master card/, 'mastercard'), cards = db.accounts.filter(a => a.kind === 'debt' && !/loan|mortgage|line of credit/.test(name(a))), brand = BRANDS.includes(word) && word, l = brand && cards.some(a => name(a).includes(brand)) ? cards.filter(a => name(a).includes(brand)) : cards.filter(a => !brand || !BRANDS.some(b => b !== brand && name(a).includes(b))); return l.length === 1 ? l[0] : undefined; };
/* "gas 60 visa": the account a common word points to, only when exactly one fits. Otherwise the usual account stays */
const BRANDS = ['visa', 'mastercard', 'amex'];
function accountSaid(desc, type) {
  if (type === 'expense' && / from (my )?savings?( account)?$/i.test(desc)) { const l = db.accounts.filter(a => a.kind === 'cash' && /saving/i.test(a.name)); return l.length === 1 ? l[0].id : undefined; }
  const word = desc.match(/\b(visa|master ?card|amex|credit|debit|savings)\b/i)?.[1].toLowerCase().replace(' ', '');
  if (!word || /\b(payment|transfer|pay off|to savings|from savings|credit union)\b/i.test(desc)) return;
  const card = word !== 'debit' && word !== 'savings';
  if (card && type !== 'expense') return;
  const name = a => a.name.toLowerCase().replace(/master card/, 'mastercard');
  const named = db.accounts.filter(a => name(a).includes(word) && (!card || a.kind === 'debt'));
  if (named.length) return named.length === 1 ? named[0].id : undefined;
  if (word === 'savings') return;
  const fits = db.accounts.filter(a => card
    ? a.kind === 'debt' && !/loan|mortgage|line of credit/.test(name(a)) && !BRANDS.some(b => b !== word && word !== 'credit' && name(a).includes(b))
    : a.kind === 'cash' && !/saving/.test(name(a)));
  return fits.length === 1 ? fits[0].id : undefined;
}

/* ---------- storage ---------- */
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const blanks = new WeakSet(); // made here rather than read from a file, so balances in it were just typed
export const blank = (where, home) => {
  const d = {
    v: 3, sample: false, accounts: [{ id: 'main', name: where === 'us' ? 'Checking' : 'Chequing', kind: 'cash', opening: 0 }],
    tx: [], budgets: {}, limitPast: {}, goals: [], holdings: [], bills: [], notBills: [], skips: {}, rules: {}, watch: [], saved: [], alerts: [], screens: [], folios: [], settings: { ...(where ? { region: where } : {}), ...(home === 'USD' ? { home } : {}) }
  };
  blanks.add(d); return d;
};
export let db = blank();
const noMarket = () => ({ quotes: {}, history: {}, at: 0, historyAt: 0, rates: null });
export let market = noMarket();
export const saveMarket = () => write(MARKET, market);
/* Erase everything also takes what was kept beside the numbers: prices of what was owned, a damaged copy, the first Ledger's entries, news. Returns the way back, for undo */
export function wipe() {
  const had = [], was = market, hurt = damaged;
  try { for (const k of Object.keys(localStorage)) if (/^(ledger_|finance_|mb_)/.test(k) && k !== KEY) { had.push([k, localStorage.getItem(k)]); localStorage.removeItem(k); } } catch { /* storage is off: nothing was kept */ }
  market = noMarket(); damaged = null;
  return () => { market = was; damaged = hurt; try { had.forEach(([k, v]) => localStorage.setItem(k, v)); } catch { /* prices are fetched again */ } };
}

/* What a restored backup replaced stays here until the next one, so newer numbers can still be brought back. Erasing removes it too */
const BEFORE = 'ledger_before';
export const setBefore = d => { try { localStorage.setItem(BEFORE, JSON.stringify({ on: today(), d })); } catch { /* no room: Undo is still there */ } };
export const before = () => { try { const x = JSON.parse(localStorage.getItem(BEFORE)); return x?.d?.v === 3 ? x : null; } catch { return null; } };

/* ---------- keeping two open tabs together ---------- */
/* Before a save, whatever another tab stored since this one last looked is taken in record by record.
   Three versions are compared: the text this tab was last in step with, this tab, and what is stored now. */
const copy = v => JSON.parse(JSON.stringify(v));
const same = (a, b) => a === b || (!!a && !!b && typeof a === 'object' && typeof b === 'object' && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => k in b && same(a[k], b[k])));
const TOGETHER = [['next', 'day', 'dayFor', 'paid'], ['type', 'category', 'to'], ['opening', 'on']];
/* one record both tabs have. Fields this tab changed stay, the rest follow the other. The object stays the same object, so undo still finds it */
function record(b = {}, m, t) {
  const changed = k => !same(m[k], b[k]), keys = new Set([...Object.keys(m), ...Object.keys(t)]);
  const ours = new Set([...keys].filter(changed));
  TOGETHER.forEach(g => { if (g.some(changed)) g.forEach(k => ours.add(k)); });
  for (const k of keys) {
    if (k === 'trades' || k === 'divs') m[k] = list(b[k], m[k], t[k], x => x.id);
    else if (!ours.has(k)) { if (k in t) m[k] = t[k]; else delete m[k]; }
  }
  return m;
}
function keyed(items, key) {
  const map = new Map();
  for (const x of items) { let k = key(x); while (map.has(k)) k += '+'; map.set(k, x); }
  return map;
}
/* added on either side is kept, deleted on either side stays deleted */
function list(before, mine, theirs, key, join = record) {
  const B = keyed(before || [], key), M = keyed(mine || [], key), T = keyed(theirs || [], key);
  // a holding removed in one tab but traded in the other stays: a trade is never thrown away
  const traded = (k, x) => !!x.trades && x.trades.some(t => !B.get(k).trades?.some(o => o.id === t.id));
  const out = [], at = new Map();
  for (const [k, x] of T) {
    const m = M.get(k), v = M.has(k) ? join(B.get(k), m, x) : !B.has(k) || traded(k, x) ? x : undefined;
    if (v !== undefined) { out.push(v); at.set(k, v); }
  }
  let last;
  for (const [k, x] of M) {
    if (at.has(k)) { last = at.get(k); continue; }
    if (T.has(k) || (B.has(k) && !traded(k, x))) continue;
    out.splice(last === undefined ? 0 : out.indexOf(last) + 1, 0, x); last = x;
  }
  return out;
}
/* puts `theirs` into `mine`, given what both started from */
function merge(before, mine, theirs) {
  const b = before || {}, had = { mine: [...mine.accounts], theirs: [...theirs.accounts] }, sampled = { mine: mine.sample, theirs: theirs.sample };
  for (const k of ['accounts', 'tx', 'goals', 'bills', 'alerts', 'screens', 'folios']) mine[k] = list(b[k], mine[k], theirs[k], x => x.id);
  mine.holdings = list(b.holdings, mine.holdings, theirs.holdings, h => h.custom ? h.id : h.symbol);
  mine.saved = list(b.saved, mine.saved, theirs.saved, x => x.link);
  for (const k of ['watch', 'notBills']) mine[k] = list(b[k], mine[k], theirs[k], x => x, (_, m) => m);
  const pick = (names) => {
    const keys = new Set([theirs, mine].flatMap(side => names.flatMap(n => Object.keys(side[n] || {}))));
    const out = names.map(() => ({}));
    for (const k of keys) {
      const from = names.every(n => same(mine[n]?.[k], b[n]?.[k])) ? theirs : mine;
      names.forEach((n, i) => { const v = from[n]?.[k]; if (v !== undefined) out[i][k] = v; });
    }
    names.forEach((n, i) => { mine[n] = out[i]; });
  };
  pick(['budgets', 'limitPast']); pick(['rules']); pick(['skips']); pick(['settings']);
  if (same(mine.sample, b.sample)) mine.sample = theirs.sample;
  // an entry whose account was removed in the other tab brings it back. A sample account does not follow into real numbers
  const named = [...mine.tx.flatMap(t => [[t, 'account'], [t, 'to']]), ...mine.holdings.flatMap(h => h.trades.map(t => [t, 'money']))];
  for (const [t, f] of named) {
    const id = t[f]; if (!id || mine.accounts.some(a => a.id === id)) continue;
    const side = ['mine', 'theirs'].find(s => had[s].some(a => a.id === id) && (!sampled[s] || mine.sample));
    if (side) mine.accounts.push(had[side].find(a => a.id === id)); else if (f === 'money') delete t[f]; else if (mine.accounts[0]) t[f] = mine.accounts[0].id;
  }
  return mine;
}

/* ---------- damaged rows ---------- */
/* Saved text or a backup file can be damaged. Each row is checked for what the screens need: a bad one is left out
   and the rest stay. A gap that changes no number, such as a note, is filled in. Returns how many rows were bad. */
const obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const str = x => typeof x === 'string' && x !== '';
const isDate = x => typeof x === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x);
const num = x => (typeof x === 'number' || (typeof x === 'string' && x.trim() !== '')) && Number.isFinite(+x);
function clean(d) {
  let bad = 0;
  const spoilt = () => { bad++; return false; };
  const text = (o, k, v = '') => { if (typeof o[k] !== 'string') o[k] = v; };
  const optional = (o, k, ok) => { if (o[k] !== undefined && !ok(o[k])) { delete o[k]; bad++; } };
  const rows = (list, fix) => {
    if (list == null) return [];
    if (!Array.isArray(list)) { bad++; return []; }
    const good = list.filter(x => obj(x) && fix(x) !== false); bad += list.length - good.length;
    return good.length === list.length ? list : good;
  };
  const table = (map, ok) => { const o = obj(map) ? map : {}; if (map != null && !obj(map)) bad++; for (const k of Object.keys(o)) if (!ok(o[k], k, o)) { delete o[k]; bad++; } return o; };

  // an account keeps its place whenever it can be told apart: entries point to it
  d.accounts = rows(d.accounts, a => {
    if (!str(a.id)) return false;
    if (!str(a.name)) { a.name = 'Account'; bad++; }
    if (a.opening === undefined) a.opening = 0; else if (!num(a.opening)) { a.opening = 0; bad++; } else a.opening = +a.opening;
    if (!['cash', 'debt', 'asset'].includes(a.kind)) a.kind = 'cash';
    optional(a, 'on', isDate);
  });
  if (!d.accounts.length) d.accounts = blank().accounts;
  d.tx = rows(d.tx, t => {
    if (!str(t.id) || !isDate(t.date) || !['expense', 'income', 'transfer', 'adjust'].includes(t.type) || !num(t.amount) || !str(t.account) || (t.type === 'transfer' && !str(t.to))) return false;
    t.amount = +t.amount; text(t, 'desc'); text(t, 'notes'); text(t, 'category', t.type === 'expense' ? 'Other' : t.type === 'income' ? 'Other income' : '');
    optional(t, 'start', Number.isFinite); optional(t, 'place', x => typeof x === 'string'); optional(t, 'due', isDate); optional(t, 'of', str);
    optional(t, 'read', x => obj(x) && (x.date === '' || isDate(x.date)) && num(x.amount) && typeof x.desc === 'string' && str(x.account));
  });
  d.goals = rows(d.goals, g => {
    if (!str(g.id) || !num(g.target) || !(+g.target > 0)) return false;
    g.target = +g.target; text(g, 'name', 'Goal'); text(g, 'account'); if (!isDate(g.date)) g.date = '';
    optional(g, 'saved', num); if (g.saved !== undefined) g.saved = +g.saved;
  });
  const holdings = rows(d.holdings, h => {
    if (!str(h.symbol) || !Array.isArray(h.trades)) return false;
    text(h, 'id', 'h-' + h.symbol); text(h, 'name', h.symbol); text(h, 'sector'); text(h, 'account'); text(h, 'currency', 'CAD');
    if (h.manual != null && !num(h.manual)) { h.manual = null; bad++; } if (h.cash) { h.cash = h.custom = true; h.manual = 1; if (!/^[A-Z]{3}$/.test(h.currency)) h.currency = 'CAD'; }
    const had = h.trades.length;
    h.trades = rows(h.trades, t => {
      if (!str(t.id) || !isDate(t.date) || !['buy', 'sell'].includes(t.type) || !num(t.shares) || !num(t.price)) return false;
      t.shares = +t.shares; t.price = +t.price;
      optional(t, 'fee', num); if (t.fee !== undefined) t.fee = +t.fee;
      optional(t, 'money', str); optional(t, 'by', str); optional(t, 'cashCur', x => /^[A-Z]{3}$/.test(x)); optional(t, 'cashAmt', num); optional(t, 'seen', str); optional(t, 'nosplit', isDate); optional(t, 'typed', x => obj(x) && /^[A-Za-z]{3}$/.test(x.cur) && num(x.price)); optional(t, 'split', x => obj(x) && isDate(x.on) && x.to > 0 && x.from > 0);
    });
    if (!h.cash) h.trades.forEach(t => { if (typeof t.place !== 'string') t.place = h.account; }); // which account a trade is in used to be said once for the whole holding
    if (h.divs !== undefined) h.divs = rows(h.divs, x => { if (!str(x.id) || !isDate(x.date) || !num(x.amount) || !(+x.amount > 0) || !/^[A-Z]{3}$/.test(x.cur)) return false; x.amount = +x.amount; text(x, 'place'); });
    if (had && !h.trades.length) h.gone = true;
  });
  d.holdings = holdings.some(h => h.gone) ? holdings.filter(h => !h.gone) : holdings;
  d.bills = rows(d.bills, b => {
    if (!str(b.id) || !['expense', 'income'].includes(b.type) || !num(b.amount) || !isEvery(b.every) || !isDate(b.next)) return false;
    b.amount = +b.amount; text(b, 'desc', 'Bill'); text(b, 'category', b.type === 'income' ? 'Salary' : 'Other'); text(b, 'account');
    optional(b, 'day', num); optional(b, 'dayFor', isDate); optional(b, 'also', str);
    if (b.paid !== undefined) b.paid = rows(b.paid, r => isDate(r.due) && isDate(r.after) && r.after > r.due && (r.skip === true || str(r.id)));
  });
  d.budgets = table(d.budgets, (v, k, o) => { if (!num(v) || +v < 0) return false; o[k] = +v; return true; });
  d.limitPast = table(d.limitPast, (v, k, o) => { if (!Array.isArray(v)) return false; o[k] = rows(v, r => /^\d{4}-\d\d$/.test(r.until) && num(r.limit)); return o[k].length > 0; });
  d.skips = table(d.skips, v => Array.isArray(v) && v.every(isDate));
  d.rules = table(d.rules, str);
  for (const k of ['notBills', 'watch']) { const list = d[k] == null ? [] : Array.isArray(d[k]) ? d[k] : (bad++, []), good = list.filter(str); bad += list.length - good.length; d[k] = good; }
  if (Array.isArray(d.saved) && d.saved.some(x => x === true || x === null)) d.saved = d.saved.filter(x => x !== true && x !== null); // left by an earlier version, holding nothing: dropped without a word
  d.saved = rows(d.saved, x => {
    if (!str(x.link) || !/^https?:\/\//i.test(x.link)) return false; // a story opens a web page, never anything else
    text(x, 'title', x.link); text(x, 'source'); if (!Number.isFinite(x.time)) x.time = 0; if (x.about !== undefined && !Array.isArray(x.about)) x.about = [];
  });
  d.alerts = rows(d.alerts, a => {
    if (!str(a.id) || !str(a.symbol) || !['above', 'below'].includes(a.way) || !num(a.price) || !(+a.price > 0)) return false;
    a.price = +a.price; if (!isDate(a.made)) a.made = today(); optional(a, 'hit', x => obj(x) && num(x.price) && isDate(x.on));
  });
  d.screens = rows(d.screens, x => { if (!str(x.id) || !str(x.scr) || !['us', 'ca'].includes(x.where)) return false; text(x, 'name', 'Saved search'); x.f = obj(x.f) ? x.f : {}; text(x, 'sort'); });
  if (!obj(d.settings)) { if (d.settings != null) bad++; d.settings = {}; } optional(d.settings, 'valueIn', v => /^[A-Z]{3}$/.test(v)); optional(d.settings, 'region', v => ['ca', 'us', 'both'].includes(v)); optional(d.settings, 'home', v => v === 'CAD' || v === 'USD');
  d.folios = rows(d.folios, f => { if (!str(f.id) || !str(f.name)) return false; if (f.kind && !Object.hasOwn(KINDS, f.kind)) f.kind = ''; });
  for (const k of ['growth', 'fire']) if (d.settings[k] != null) d.settings[k] = table(d.settings[k], num);
  d.sample = !!d.sample;
  return bad;
}
/* what is in a backup, and how many of its rows would be left out or reset if it were restored */
export const checkFile = d => {
  const x = { ...blank(), ...copy(d) }, bad = clean(x), n = (l, one, more = one + 's') => l.length ? `${l.length.toLocaleString('en')} ${l.length === 1 ? one : more}` : '';
  return { bad, has: [n(x.tx.filter(t => t.type !== 'adjust'), 'transaction'), n(x.holdings, 'holding'), n(x.bills, 'bill'), n(x.goals, 'goal')].filter(Boolean) };
};

/* state.unreadable is 'blocked' or 'damaged' when saved data exists or may exist but cannot be read. state.failed: the last save did not stick.
   state.setAside: rows that could not be read; the text they were in is kept whole for download */
export const state = { unreadable: '', failed: false, setAside: 0 };
let base = null, held = false, damaged = null;
const known = new Set(); // accounts and balance updates already on file: their balances were not typed just now
const know = d => [...d.accounts, ...d.tx].forEach(x => known.add(x.id));
const open = s => { try { const d = JSON.parse(s); if (d?.v !== 3 || !['tx', 'accounts'].every(k => !(k in d) || Array.isArray(d[k]))) return null; const all = { ...blank(), ...d }, bad = clean(all); return { d: all, bad }; } catch { return null; } };
const parse = s => open(s)?.d ?? null;
/* rows were left out of `text`: put all of it by before anything is written over it. If that fails, nothing is written */
function setAside(text, bad) {
  state.setAside = bad; damaged = text;
  try { localStorage.setItem(KEY + '_damaged', text); localStorage.setItem(KEY + '_aside', bad); }
  catch { held = true; state.unreadable = 'damaged'; }
}
/* the copy has been downloaded, or the numbers it came from were replaced: stop saying so */
export function asideSeen() { state.setAside = 0; try { localStorage.removeItem(KEY + '_aside'); } catch {} }
export const damagedText = () => damaged;
const listeners = [], savers = [];
export const onChange = fn => { listeners.push(fn); };
export const onSave = fn => { savers.push(fn); };
function told(ok) { state.failed = !ok; savers.forEach(f => f(ok)); return ok; }
function take() {
  const text = localStorage.getItem(KEY);
  if (text == null || text === base) return false;
  const got = open(text); if (!got) return false;
  if (got.bad) { setAside(text, got.bad); if (held) return false; }
  const theirs = got.d;
  know(theirs); merge(base == null ? {} : parse(base), db, theirs); base = text; // even if the write fails next, this much is now ours
  return true;
}
/* has another tab removed this record since this one last looked? `has` finds it in a set of numbers */
export function removedElsewhere(has) {
  try {
    const text = localStorage.getItem(KEY); if (held || text == null || text === base || base == null) return false;
    const theirs = parse(text); return !!theirs && !has(theirs) && has(parse(base));
  } catch { return false; }
}
/* take in what another tab saved. Call it only while nothing is being typed, then redraw. True if anything came in */
export function sync() { if (held) return false; try { return take(); } catch { return false; } }
/* a balance that was just typed is true from today: note the day on a new account, and the figure on a balance update */
function stamp() {
  const now = today();
  for (const a of db.accounts) if (!known.has(a.id)) { known.add(a.id); if (!db.sample && a.opening && !a.on) a.on = now; }
  for (const t of db.tx) {
    if (known.has(t.id)) continue;
    known.add(t.id);
    const acc = t.type === 'adjust' && t.start === undefined && t.date === now && db.accounts.find(a => a.id === t.account);
    if (!acc) continue;
    const typed = balance(acc); t.start = 0;
    t.start = cents(typed - movesOf(acc.id).reduce((s, [d, e]) => d === now ? s + e : s, 0));
  }
}
/* false when it did not reach storage. The change stays in memory either way */
/* A trade can be paid from, or into, the cash of the account it is in. That cash follows from the trades, so it is worked out again
   on every save, and a trade changed, deleted or put back takes its money with it. `by` names the trade a line of cash came from */
export const INSIDE = '@cash';
/* `cashCur` is set when a US share was paid for with home money: that much of it, at the day's rate, leaves instead */
export const inside = (h, t) => { const cur = currencyOf(h), p = cur === 'GBp'; if (t.cashCur && t.cashCur !== (p ? 'GBP' : cur)) return { cur: t.cashCur, amount: t.cashCur === home() ? (t.type === 'sell' ? 1 : -1) * tradeMoney(t, cur) : t.cashAmt || 0 }; return { cur: p ? 'GBP' : cur, amount: Math.round((t.shares * t.price + (t.type === 'sell' ? -1 : 1) * (t.fee || 0)) * (p ? 1 : 100)) / 100 }; };
export const cashIn = (place, cur) => { const h = db.holdings.find(x => x.cash && x.currency === cur && (x.account || '').toLowerCase() === place.toLowerCase()); return h ? position(h).shares : 0; };
/* which cash a trade uses: its own currency first, then home money when only that is there. `was` is the trade before a change, so its
   money counts as back. `has` is what the cash comes to now, `free` the least it comes to from that trade's day on */
export function cashFor(h, n, was) {
  const place = (n.place || '').toLowerCase(), held = cur => {
    const l = (db.holdings.find(x => x.cash && x.currency === cur && (x.account || '').toLowerCase() === place)?.trades || []).filter(t => !was || t.by !== was.id); let sum = 0, free = null;
    for (const t of ordered(l)) { if (t.date > n.date && free == null) free = sum; sum += t.type === 'buy' ? t.shares : -t.shares; if (t.date > n.date) free = Math.min(free, sum); }
    return { has: cents(sum), free: cents(free ?? sum) };
  };
  const [a, b] = [...new Set([inside(h, { ...n, cashCur: '' }).cur, home()])].map(cur => { const x = inside(h, { ...n, cashCur: cur }); return { ...x, ...held(x.cur) }; });
  return !b || a.free + .005 >= a.amount && n.type !== 'sell' || n.type === 'sell' && (a.has > 0 || !(b.has > 0)) ? a : n.type === 'sell' || b.free + .005 >= b.amount || !(a.has > 0) && b.has > 0 ? b : a;
}
/* would this change leave some account's cash spent before it was there? Tried on a copy. Accounts already like that are not counted */
const cashGaps = () => new Set(db.holdings.filter(h => h.cash && oversold(h.trades.map(t => t.type === 'sell' ? { ...t, shares: t.shares - .005 } : t))).map(h => h.currency + ' ' + (h.account || '').toLowerCase()));
export function cashShort(change) {
  const keep = db.holdings;
  try { db.holdings = structuredClone(keep); settleCash(); const had = cashGaps(); change(db.holdings); settleCash(); return [...cashGaps()].some(k => !had.has(k)); } finally { db.holdings = keep; }
}
function settleCash() {
  for (const h of db.holdings) if (h.cash) h.trades = h.trades.filter(t => !t.by);
  const into = (t, type, cur, amount) => {
    const place = t.place || '';
    let c = db.holdings.find(x => x.cash && x.currency === cur && (x.account || '').toLowerCase() === place.toLowerCase());
    if (!c) db.holdings.push(c = { id: uid(), symbol: 'Cash ' + uid(), name: 'Cash', sector: 'Cash', type: 'Cash', currency: cur, account: place, manual: 1, custom: true, cash: true, trades: [] });
    c.trades.push({ id: 'in-' + t.id, by: t.id, type, shares: amount, price: 1, fee: 0, date: t.date, ...(t.fx && t.fxFor === cur ? { fx: t.fx, fxOn: t.fxOn, fxFor: cur, ...(t.fxTo ? { fxTo: t.fxTo } : {}) } : {}) });
  };
  for (const h of [...db.holdings]) if (!h.cash) {
    for (const t of h.trades) if (t.money === INSIDE) { const { cur, amount } = inside(h, t); if (!(amount > 0)) continue; if (t.cashCur === home()) t.cashAmt = amount; /* kept, for when home changes */ into(t, t.type === 'sell' ? 'buy' : 'sell', cur, amount); }
    for (const x of h.divs || []) if (x.cash) into(x, 'buy', x.cur, x.amount); // a dividend that stayed in the account
  }
  if (db.holdings.some(h => h.cash && !h.trades.length)) db.holdings = db.holdings.filter(h => !h.cash || h.trades.length);
}
/* prices and headlines can be fetched again, so they make room when storage is full */
function put(text) { try { localStorage.setItem(KEY, text); } catch { for (const k of [MARKET, 'mb_news']) localStorage.removeItem(k); localStorage.setItem(KEY, text); } }
export function save() {
  settleCash();
  db.bills.forEach(reconcile); // an entry that paid a bill may just have been deleted, or put back
  if (held) return told(false);
  stamp();
  try { take(); if (held) return told(false); const text = JSON.stringify(db); put(text); base = text; return told(true); }
  catch { return told(false); }
}
/* What a person added while the samples were showing. The samples are all made in one moment, and an id starts with when it was made */
const born = x => parseInt(String(x.id).slice(0, 8), 36) || 0;
export function joined(d) {
  if (!d.sample) return null;
  const made = [...d.tx, ...d.goals, ...d.holdings.flatMap(h => [h, ...h.trades])].map(born).filter(n => n > 15e11), first = made.length ? Math.min(...made) : 0, own = x => born(x) > first + 1500, list = sample(d.settings.region).watch;
  const holdings = d.holdings.map(h => own(h) ? h : { ...h, trades: h.trades.filter(own) }).filter(h => h.trades.length && !oversold(h.trades));
  const got = { tx: d.tx.filter(t => own(t) && t.type !== 'adjust'), goals: d.goals.filter(own), bills: d.bills.filter(own), holdings, watch: d.watch.filter(s => !list.includes(s)), saved: d.saved || [], alerts: d.alerts || [], screens: d.screens || [], folios: d.folios || [], rules: d.rules || {} };
  return { ...got, count: got.tx.length + got.goals.length + got.bills.length + holdings.length };
}
/* puts those into another set of numbers. The sample accounts go to the ones that stand for them */
export function carry(got, next) {
  if (!got) return 0;
  const c = copy(got), has = id => next.accounts.some(a => a.id === id), to = id => has(id) || id === INSIDE ? id : id === 'visa' && has('card') ? 'card' : next.accounts[0].id;
  for (const t of c.tx) { t.account = to(t.account); if (t.to) { t.to = to(t.to); if (t.to === t.account) continue; } next.tx.push(t); }
  c.bills.forEach(b => { b.account = to(b.account); next.bills.push(b); });
  c.goals.forEach(g => { if (g.account && !has(g.account)) { g.saved = 0; g.account = ''; } next.goals.push(g); });
  c.holdings.forEach(h => { h.trades.forEach(t => { if (t.money) t.money = to(t.money); }); const same = next.holdings.find(x => x.symbol === h.symbol); if (same) { same.trades.push(...h.trades); if (h.divs) same.divs = [...same.divs || [], ...h.divs]; } else next.holdings.push(h); });
  c.watch.forEach(s => { if (!next.watch.includes(s)) next.watch.push(s); });
  for (const k of ['saved', 'alerts', 'screens', 'folios']) next[k] = [...(next[k] || []), ...c[k].filter(x => !(next[k] || []).some(y => same(x, y)))];
  next.rules = { ...c.rules, ...next.rules };
  return c.count;
}
const swaps = new WeakMap(); // what each replaced set of numbers was replaced with, for undo
export function replaceAll(next) {
  if (held && damaged == null) return told(false);
  held = false; sync();
  const out = db, typed = blanks.has(next) && !next.sample;
  // undoing an earlier replace keeps whatever was added after it
  const made = swaps.get(next); if (made) merge(made, next, db);
  db = { ...blank(), ...next }; clean(db);
  if (typed) db.accounts.forEach(a => { if (a.opening && !a.on) a.on = today(); });
  know(db);
  try { const text = JSON.stringify(db); swaps.set(out, JSON.parse(text)); put(text); base = text; state.unreadable = ''; asideSeen(); return told(true); }
  catch { swaps.set(out, copy(db)); return told(false); }
}
if (typeof addEventListener === 'function') {
  addEventListener('storage', e => { if (e.key === KEY && e.newValue !== base) listeners.forEach(f => f()); });
  // moving to another page is a safe moment to catch up, unless a window is open over this one
  addEventListener('hashchange', () => { if (!document.querySelector('dialog[open]')) sync(); });
}

const OLD_CATS = { 'Investments (transfers)': 'Investing', Investments: 'Investment income', Other: 'Other' };
/* The previous Ledger kept five finance_* keys. They are read, never changed, so the old page still works. */
export function fromOld(o) {
  const next = blank();
  next.tx = (o.finance_transactions || []).filter(Boolean).map(t => ({
    id: uid(), date: t.date, desc: t.description, amount: +t.amount || 0, type: t.type, account: 'main', notes: t.notes || '',
    category: t.type === 'income' ? (t.category === 'Other' ? 'Other income' : OLD_CATS[t.category] || t.category) : OLD_CATS[t.category] || t.category
  }));
  for (const [c, v] of Object.entries(o.finance_budgets || {})) if (v > 0) next.budgets[OLD_CATS[c] || c] = v;
  next.holdings = (o.finance_holdings || []).filter(Boolean).map(h => {
    let symbol = String(h.ticker || '').trim().toUpperCase();
    if (h.assetType === 'Crypto' && !symbol.includes('-')) symbol += '-CAD';
    return { id: uid(), symbol, name: symbol, type: h.assetType, currency: 'CAD', sector: '', account: '', manual: +h.currentPrice || null, trades: [{ id: uid(), date: '2000-01-01', type: 'buy', shares: +h.shares, price: +h.avgCost, opening: true }] };
  });
  const s = o.finance_settings || {};
  next.settings = { growth: s.calcInputs ? { initial: s.calcInputs.initial, monthly: s.calcInputs.monthly, rate: s.calcInputs.rate, years: s.calcInputs.years } : null, fire: s.fireInputs || null };
  return next;
}
function looksLikeOldSample(tx) { return tx.length === 36 && tx.every((t, i) => t?.id === i + 1) && tx[0].description === 'Paycheck'; }

export function load() {
  market = { ...market, ...(read(MARKET) || {}) };
  for (const k of ['quotes', 'history']) market[k] = Object.fromEntries(Object.entries(obj(market[k]) ? market[k] : {}).filter(([, v]) => v && typeof v === 'object'));
  let text;
  try { text = localStorage.getItem(KEY); }
  catch { held = true; state.unreadable = 'blocked'; db = blank(); return 'unreadable'; }
  if (text != null) {
    const got = open(text);
    if (got) {
      db = got.d; base = text; know(db);
      if (got.bad) setAside(text, got.bad);
      else try { const n = +localStorage.getItem(KEY + '_aside'), was = localStorage.getItem(KEY + '_damaged'); if (n > 0 && was != null) { state.setAside = n; damaged = was; } } catch {}
      return 'ready';
    }
    // never write a fresh start over data that is there. A copy is set aside before anything can replace it
    held = true; state.unreadable = 'damaged'; db = blank();
    try { localStorage.setItem(KEY + '_damaged', text); damaged = text; } catch {}
    return 'unreadable';
  }
  const old = Object.fromEntries(['transactions', 'budgets', 'holdings', 'networth_history', 'settings'].map(k => ['finance_' + k, read('finance_' + k)]));
  if (Array.isArray(old.finance_transactions) && old.finance_transactions.length && !looksLikeOldSample(old.finance_transactions)) { db = fromOld(old); clean(db); save(); return 'moved'; }
  db = sample(); save(); return 'sample';
}

/* ---------- transactions ---------- */
export const isSpend = t => t.type === 'expense';
/* A bank entry that is a trade's money moves its account, but the money was not earned or spent: it stays in Activity
   and out of every month figure, so the order the two were recorded in makes no difference */
export function tradeEntries() {
  const out = new Set();
  for (const h of db.holdings) for (const t of h.trades) if (t.money && inActivity(t)) out.add(t.seen);
  return out;
}
export const earnedOrSpent = list => { const skip = tradeEntries(); return skip.size ? list.filter(t => !skip.has(t.id)) : list; };
export const inMonth = m => earnedOrSpent(db.tx.filter(t => monthOf(t.date) === m));
/* how much of each refund comes off its category: never more than was spent there that month, and the rest is income. By entry id */
export function takenOff(list = db.tx) {
  const now = today(), out = new Map(), back = list.filter(t => t.date <= now && refundOf(t)); if (!back.length) return out;
  const spent = {}; earnedOrSpent(list).forEach(t => { if (isSpend(t) && t.date <= now) { const k = monthOf(t.date) + t.category; spent[k] = (spent[k] || 0) + t.amount; } });
  for (const t of back) { const k = monthOf(t.date) + refundOf(t), n = Math.round(Math.min(t.amount, spent[k] || 0) * 100) / 100; if (n > 0) { out.set(t.id, n); spent[k] -= n; } }
  return out;
}
export const total = list => earnedOrSpent(list).reduce((s, t) => s + t.amount, 0);
export function monthFigures(m, upto = today()) {
  const now = upto < today() ? upto : today(), tx = inMonth(m).filter(t => t.date <= now), back = takenOff(tx), off = [...back.values()].reduce((s, n) => s + n, 0), income = total(tx.filter(t => t.type === 'income')) - off, out = tx.filter(isSpend);
  const invested = total(out.filter(t => t.category === 'Investing')), spent = total(out) - invested - off;
  const cats = {}, sources = {};
  out.forEach(t => { cats[t.category] = (cats[t.category] || 0) + t.amount; });
  tx.filter(t => t.type === 'income').forEach(t => { sources[t.category] = (sources[t.category] || 0) + t.amount; });
  tx.forEach(t => { const n = back.get(t.id); if (!n) return; const c = refundOf(t); cats[c] -= n; sources.Refunds -= n; if (cats[c] < .005) delete cats[c]; if (sources.Refunds < .005) delete sources.Refunds; });
  // whole cents, so a month where the same came in and went out leaves exactly nothing
  const cents = n => Math.round(n * 100) / 100 || 0, i = cents(income), s = cents(spent), v = cents(invested); for (const o of [cats, sources]) for (const k in o) o[k] = cents(o[k]);
  return { income: i, spent: s, invested: v, left: cents(i - s - v), cats, sources };
}
export const months = () => { const first = monthOf(db.tx.reduce((a, t) => t.date < a ? t.date : a, today())), out = []; for (let m = monthOf(today()); m >= first && out.length < 240; m = shiftMonth(m, -1)) out.push(m); return out.reverse(); }; // counted back from now, so this month is always one of them

/* A year is its months added up, never counted another way. The year under way runs to today.
   The best and the heaviest month are picked from months that have ended, once there are two of them.
   before: the same days a year earlier, given only when records reach back that far. */
export const years = () => [...new Set(months().map(m => m.slice(0, 4)))];
export function yearFigures(y) {
  const now = today(), cents = n => Math.round(n * 100) / 100, all = months(), list = all.filter(m => m.startsWith(y)).map(m => ({ m, ...monthFigures(m) })), sum = k => cents(list.reduce((s, x) => s + x[k], 0));
  const fold = k => { const o = {}; list.forEach(x => { for (const c in x[k]) o[c] = cents((o[c] || 0) + x[k][c]); }); return o; };
  const used = list.filter(x => x.income || x.spent || x.invested), ended = used.filter(x => x.m < monthOf(now)), most = by => ended.length < 2 ? null : ended.reduce((a, x) => by(x) > by(a) ? x : a);
  const income = sum('income'), spent = sum('spent'), invested = sum('invested'), out = cents(spent + invested), n = used.length || 1, last = String(y - 1); let before = null;
  if (all[0] <= last + '-01') { const end = y === now.slice(0, 4) ? last + (now.slice(4) === '-02-29' ? '-02-28' : now.slice(4)) : last + '-12-31', t = earnedOrSpent(db.tx.filter(x => x.date.startsWith(last) && x.date <= end)), i = total(t.filter(x => x.type === 'income')), o = total(t.filter(isSpend)); before = { income: cents(i), out: cents(o), left: cents(i - o), end }; }
  return { y, income, spent, invested, out, left: cents(income - out), cats: fold('cats'), sources: fold('sources'), months: list, count: used.length, avgIn: income / n, avgOut: out / n, best: most(x => x.left), heavy: most(x => x.spent + x.invested), before };
}

/* ---------- accounts and net worth ---------- */
export const effect = (t, id) => t.type === 'transfer' ? (t.account === id ? -t.amount : 0) + (t.to === id ? t.amount : 0) : t.account !== id ? 0 : t.type === 'expense' ? -t.amount : t.amount;
/* A balance someone typed is true on the day they typed it: the account's `on` day, or a balance update carrying the
   figure the day started at (`start`). Entries dated before that day change what the account held earlier, never what
   it holds from then on. Accounts with no such day are the opening figure plus everything, as they always were. */
const anchored = t => t.type === 'adjust' && typeof t.start === 'number';
const cents = n => Math.round(n * 100) / 100 || 0;
/* Everything that moves an account: its entries, and trades that were paid from it or into it.
   A trade's money is worked out from the trade each time, so editing, deleting or undoing it moves the money with it.
   It is not an entry, so it is never income or spending. */
function movesOf(id) {
  const moves = [];
  for (const t of db.tx) if (!anchored(t)) { const e = effect(t, id); if (e) moves.push([t.date, e]); }
  for (const h of db.holdings) for (const t of h.trades) if (t.money === id && !inActivity(t)) { const e = tradeMoney(t, currencyOf(h)); if (e) moves.push([t.date, e]); }
  return moves;
}
export function tradeMoney(t, cur) {
  const rate = keptRate(t) ? t.fx : fx(cur);
  if (rate == null) return 0;
  return cents((t.type === 'buy' ? -(t.shares * t.price + (t.fee || 0)) : t.shares * t.price - (t.fee || 0)) * rate);
}
/* A trade's money can also be in Activity, from the bank. `seen` names that entry: while it is there, the entry is what
   moves the account and the trade does not, so nothing counts twice. Delete the entry and the trade moves it again. */
export const inActivity = t => !!t.seen && db.tx.some(x => x.id === t.seen && !!effect(x, t.money));
const DAYS = 5;
/* the same money: same direction, within a few days, to the cent; a traded currency may differ by the bank's exchange rate */
const sameMoney = (a, b, foreign) => Math.sign(a) === Math.sign(b) && Math.abs(Math.abs(a) - Math.abs(b)) <= (foreign ? Math.abs(b) * .03 : .005);
const nearness = (x, date) => Math.abs(daysBetween(x.date, date));
const claimed = except => new Set(db.holdings.flatMap(h => h.trades).filter(t => t.seen && t.id !== except).map(t => t.seen));
const closest = (list, date, amount) => list.sort((a, b) => nearness(a, date) - nearness(b, date) || Math.abs(a.amount - amount) - Math.abs(b.amount - amount))[0] || null;
/* the entry already in Activity that looks like this trade's money. One entry stands for one trade */
export function entryFor(trade, cur) {
  const m = trade.money ? tradeMoney(trade, cur) : 0; if (!m) return null;
  const taken = claimed(trade.id);
  return closest(db.tx.filter(x => !x.holding && x.type !== 'adjust' && !taken.has(x.id) && nearness(x, trade.date) <= DAYS && sameMoney(effect(x, trade.money), m, cur !== home())), trade.date, Math.abs(m));
}
export function dividendEntry(amount, date, account) {
  const taken = claimed();
  return closest(db.tx.filter(x => x.type === 'income' && !x.holding && x.account === account && !taken.has(x.id) && nearness(x, date) <= DAYS && sameMoney(x.amount, amount)), date, amount);
}
/* marks the rows of a bank file that are money already recorded on a holding: one row for one trade or dividend, nearest first */
/* What a file said about a line stays with its entry (t.read), so the line is known again after its amount, date, name
   or account was corrected. Each entry answers for one line only: two equal purchases on a day are two entries. */
const forms = x => x.read ? [x.read, x] : [x], firstWord = s => merchant(s).split(' ')[0];
export function markKnown(rows, account, unsigned) {
  const list = db.tx.filter(t => !t.holding && (t.account === account || t.to === account || t.read?.account === account)), used = new Set(), left = new Map();
  const here = t => forms(t).filter(f => f === t ? t.account === account || t.to === account : f.account === account);
  for (const t of list) for (const f of here(t)) { const k = f.date + '|' + (+f.amount).toFixed(2); if (!left.has(k)) left.set(k, []); left.get(k).push({ t, f }); }
  const inn = (t, f) => f === t ? effect(t, account) > 0 : f.way === 'in', rowIn = r => r.read ? r.read.way === 'in' : r.type === 'income';
  // what the file says is tried before what was typed over it. Same name first, then the very same line in a file that
  // doesn't say which way the money went, then the date and amount alone
  for (const typed of [false, true]) for (const over of [false, true]) for (const near of [2, 1, 0]) for (const r of rows) {
    if (r.dup || typed && !r.read) continue;
    const a = typed || !r.read ? r : r.read, found = left.get(a.date + '|' + (+a.amount).toFixed(2))?.find(({ t, f }) => !used.has(t) && (f === t) === over
      && (near === 1 ? unsigned && !over && f.desc === a.desc : inn(t, f) === rowIn(r) && (near === 2 ? firstWord(f.desc) === firstWord(a.desc) : !!a.date)));
    if (found) { used.add(found.t); r.dup = true; r.has = found.t; }
  }
  alreadyRecorded(rows, account);
  return used;
}
function alreadyRecorded(rows, account) {
  const have = [], pairs = [];
  for (const h of db.holdings) {
    const cur = currencyOf(h);
    for (const t of h.trades) if (t.money === account && !inActivity(t)) { const m = tradeMoney(t, cur); if (m) have.push({ date: t.date, m, foreign: cur !== home(), match: { kind: t.type, shares: t.shares, symbol: h.symbol, date: t.date } }); }
  }
  for (const x of db.tx) if (x.holding && x.type === 'income' && x.account === account) have.push({ date: x.date, m: x.amount, foreign: false, match: { kind: 'dividend', symbol: x.holding, date: x.date } });
  for (const r of rows) if (!r.dup) for (const c of have) {
    const signed = r.type === 'income' ? r.amount : -r.amount, apart = nearness(r, c.date);
    if (apart <= DAYS && sameMoney(signed, c.m, c.foreign)) pairs.push({ r, c, apart, off: Math.abs(r.amount - Math.abs(c.m)) });
  }
  const used = new Set();
  for (const { r, c } of pairs.sort((a, b) => a.apart - b.apart || a.off - b.off)) if (!r.dup && !used.has(c)) { used.add(c); r.dup = true; r.match = c.match; }
}
/* was this balance typed on a day after `date`? Then it already includes whatever happened that day */
export const typedSince = (id, date) => db.accounts.some(a => a.id === id && a.on > date) || db.tx.some(t => anchored(t) && t.account === id && t.date > date);
function holds(acc) {
  const moves = movesOf(acc.id), typed = acc.on ? [{ date: acc.on, id: '', start: acc.opening }] : [];
  for (const t of db.tx) if (anchored(t) && t.account === acc.id) typed.push(t);
  typed.sort((a, b) => a.date + ' ' + a.id < b.date + ' ' + b.id ? -1 : 1);
  return until => {
    let a = typed[0];
    for (const x of typed) if (x.date <= until) a = x;
    let sum = a ? a.start : acc.opening;
    for (const [d, e] of moves) { if (d <= until) sum += e; if (a && d < a.date) sum -= e; }
    return cents(sum);
  };
}
/* the last day someone, or a statement, said what an account held */
export const saidOn = acc => db.tx.reduce((a, t) => t.type === 'adjust' && t.account === acc.id && t.date > a ? t.date : a, acc.on || '');
/* what a statement says the account held at the end of a day */
export function holdAt(acc, date, figure) {
  const by = cents(figure - balance(acc, date)); if (!by) return null;
  const t = { id: uid(), date, desc: 'Balance update', amount: by, type: 'adjust', category: '', account: acc.id, notes: '', start: 0 }; known.add(t.id); db.tx.push(t);
  t.start = cents(figure - movesOf(acc.id).reduce((s, [d, e]) => d === date ? s + e : s, 0)); return t;
}
/* moves an account by an amount, at every point its balance was typed */
export function shiftBalance(acc, by) { acc.opening = cents(acc.opening + by); for (const t of db.tx) if (anchored(t) && t.account === acc.id) t.start = cents(t.start + by); }
/* today's balance: something dated ahead stays listed but has not happened yet */
export const balance = (acc, until = today()) => holds(acc)(until);
export const accountName = id => id === INSIDE ? 'cash' : db.accounts.find(a => a.id === id)?.name || '';

/* ---------- currency and prices ---------- */
export const quote = s => market.quotes[s];
/* the money everything is counted in: what accounts and entries are typed in, and what holdings are turned into */
export const home = () => db.settings.home === 'USD' ? 'USD' : 'CAD';
export const region = () => db.settings.region || 'ca';
export function fx(cur) {
  if (!cur || cur === home()) return 1;
  const q = quote(rateSymbol(cur)); if (q?.price) return q.price * (cur === 'GBp' ? 0.01 : 1);
  const back = cur === 'CAD' && quote('USDCAD=X'); return back?.price ? 1 / back.price : null; // no rate, no number
}
export const listedSymbol = h => !h.custom && /^[A-Z0-9^][A-Z0-9.^=-]{0,14}$/.test(h.symbol);
export const rateSymbol = cur => !cur || cur === home() ? null : (cur === 'GBp' ? 'GBP' : cur) + home() + '=X';
export const currencyOf = h => quote(h.symbol)?.currency || h.currency || 'CAD';
/* A trade keeps the CAD value of one unit of its currency on its own day: fx, with the date and currency it is for.
   A kept rate stops counting when either changes. fxAbout: today's rate stood in because that day's was not to hand. */
export const inHome = x => (x.fxTo || 'CAD') === home(); // a rate says which money it leads to; the ones from before that was a choice lead to CAD
export const toHome = () => home() === 'CAD' ? {} : { fxTo: home() };
export const keptRate = t => t.fx > 0 && t.fxOn === t.date && !!t.fxFor && inHome(t);
const settled = (t, cur) => keptRate(t) && t.fxFor === cur && !t.fxAbout;
export function tradeRate(t, cur) {
  if (!cur || cur === home()) return { rate: 1, rough: false };
  if (settled(t, cur)) return { rate: t.fx, rough: false };
  return { rate: keptRate(t) && t.fxFor === cur ? t.fx : fx(cur), rough: t.date < today() };
}
/* dividends read from a broker's file, in another currency. One kept as cash has its rate already */
const ownDivs = h => (h.divs || []).filter(x => !x.cash && x.cur !== home() && x.date <= today());
/* today's rate stands in, and stays put, on every trade whose own day's rate is not to hand yet */
export function standIn() { for (const h of db.holdings) { const cur = currencyOf(h), rate = cur === home() ? null : fx(cur); if (rate) for (const t of h.trades) if (!t.opening && t.date <= today() && !settled(t, cur)) { t.fx = rate; t.fxOn = t.date; t.fxFor = cur; delete t.fxTo; Object.assign(t, toHome(), t.date < today() ? { fxAbout: true } : {}); } for (const x of ownDivs(h)) { const r = fx(x.cur); if (r && !settled(x, x.cur)) { x.fx = r; x.fxOn = x.date; x.fxFor = x.cur; delete x.fxTo; Object.assign(x, toHome(), x.date < today() ? { fxAbout: true } : {}); } } } }
/* days whose rate is still to be fetched, by rate symbol. A starting position has no real date, so it has no rate */
export function ratesWanted() {
  const out = {}, now = today();
  for (const h of db.holdings) {
    const cur = currencyOf(h), s = rateSymbol(cur);
    for (const t of h.trades) {
      if (t.opening || t.date >= now) continue; if (s && !settled(t, cur)) (out[s] ||= new Set()).add(t.date);
      const p = t.typed && t.typed.cur !== cur && rateSymbol(t.typed.cur); if (p && (!t.typed.fx || t.typed.about)) (out[p] ||= new Set()).add(t.date);
    }
    for (const x of ownDivs(h)) if (x.date < now && !settled(x, x.cur)) (out[rateSymbol(x.cur)] ||= new Set()).add(x.date);
  }
  return out;
}
/* got: { symbol: { date: rate } } as the feed gave them. True if any trade changed */
export function keepRates(got) {
  let changed = false; const steady = db.settings.steady ? db.accounts.map(x => balance(x)) : null; // the home currency was just changed: balances were settled then, so a rate that comes in later must not move them
  for (const h of db.holdings) {
    const cur = currencyOf(h), rates = got[rateSymbol(cur)];
    for (const t of h.trades) {
      const own = t.typed && got[rateSymbol(t.typed.cur)]?.[t.date]; if (own > 0 && !t.opening && (!t.typed.fx || t.typed.about)) { t.typed.fx = own * (t.typed.cur === 'GBp' ? 0.01 : 1); delete t.typed.fxTo; Object.assign(t.typed, toHome()); delete t.typed.about; changed = true; }
      if (t.opening || settled(t, cur) || !(rates?.[t.date] > 0)) continue;
      t.fx = rates[t.date] * (cur === 'GBp' ? 0.01 : 1); t.fxOn = t.date; t.fxFor = cur; delete t.fxTo; Object.assign(t, toHome()); delete t.fxAbout; changed = true;
    }
    for (const x of ownDivs(h)) { const r = got[rateSymbol(x.cur)]?.[x.date]; if (r > 0 && !settled(x, x.cur)) { x.fx = r; x.fxOn = x.date; x.fxFor = x.cur; delete x.fxTo; Object.assign(x, toHome()); delete x.fxAbout; changed = true; } }
  }
  if (changed) settleTyped(true);
  if (steady) { db.accounts.forEach((x, i) => { const off = cents(steady[i] - balance(x)); if (off) shiftBalance(x, off); }); if (!Object.keys(ratesWanted()).length) { delete db.settings.steady; changed = true; } }
  return changed;
}
/* A price can be typed in another currency than the one it trades in. What was typed is kept as it was, in t.typed, and the trade's
   own price is worked out from it at that day's rate */
export function typedPrice(typed, cur, rate) {
  if (typed.cur === cur) return { price: +typed.price, fee: +typed.fee || 0 };
  const from = typed.cur === home() ? 1 : typed.fx && inHome(typed) ? typed.fx : fx(typed.cur), to = cur === home() ? 1 : rate || fx(cur); if (!from || !to) return null;
  const k = from / to, n = v => +(v * k).toPrecision(12); return { price: n(+typed.price), fee: n(+typed.fee || 0) };
}
export function settleTyped(all) {
  let changed = false;
  for (const h of db.holdings) for (const t of h.trades) {
    if (!t.typed || t.typed.done && (!all || !t.typed.fx && t.typed.cur !== home() || t.typed.fx && !inHome(t.typed) || !keptRate(t) && currencyOf(h) !== home())) continue; const cur = currencyOf(h), got = typedPrice(t.typed, cur, keptRate(t) && t.fxFor === cur ? t.fx : null);
    if (got) { Object.assign(t, got); t.typed.done = true; changed = true; }
  }
  return changed;
}
const ordered = trades => [...trades].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.type === 'buy' ? -1 : 1));
/* cost and realised are in the trade currency. With `cur`, costCad and realisedCad take each buy and sale at its own day's
   rate (null when there is none at all), and the rough flags say today's rate stood in somewhere. */
export function position(h, until = '9999', cur) {
  const by = new Map(); if (!h.cash) for (const t of h.trades) { const k = t.place || ''; if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
  if (by.size < 2) return lot(h.trades, until, cur);
  // the same thing in two accounts is two positions, each with its own cost. The whole is what they add up to, so the parts always do
  const l = [...by.values()].map(x => lot(x, until, cur)), sum = k => l.reduce((s, x) => s + x[k], 0), all = k => l.some(x => x[k] == null) ? null : sum(k), any = k => l.some(x => x[k]), shares = sum('shares'), cost = sum('cost');
  return { shares, cost, realised: sum('realised'), avg: shares ? cost / shares : 0, costCad: all('costCad'), realisedCad: all('realisedCad'), costRough: any('costRough'), realisedRough: any('realisedRough') };
}
function lot(trades, until, cur) {
  let shares = 0, cost = 0, realised = 0, costCad = 0, realisedCad = 0, costRough = false, realisedRough = false, costLost = false, realisedLost = false;
  for (const t of ordered(trades)) {
    if (t.date > until) break;
    const { rate, rough } = tradeRate(t, cur), fee = t.fee || 0;
    if (t.type === 'buy') { shares += t.shares; cost += t.shares * t.price + fee; costRough ||= rough; if (rate == null) costLost = true; else costCad += (t.shares * t.price + fee) * rate; }
    else {
      const n = Math.min(t.shares, shares), avg = shares ? cost / shares : 0, avgCad = shares ? costCad / shares : 0;
      realised += n * (t.price - avg) - fee; realisedRough ||= rough || costRough; if (rate == null || costLost) realisedLost = true; else realisedCad += (n * t.price - fee) * rate - n * avgCad;
      shares -= n; cost -= n * avg; costCad -= n * avgCad;
    }
    if (shares < 1e-9) { shares = cost = costCad = 0; costRough = costLost = false; }
  }
  return { shares, cost, realised, avg: shares ? cost / shares : 0, costCad: costLost ? null : costCad, realisedCad: realisedLost ? null : realisedCad, costRough, realisedRough };
}
/* the first sale that asks for more than was held at the time */
export function oversold(trades) { // each account on its own
  const n = {};
  for (const t of ordered(trades)) { const k = t.place || ''; n[k] ||= 0; if (t.type === 'buy') n[k] += t.shares; else { if (t.shares > n[k] + 1e-9) return t; n[k] -= t.shares; } }
  return null;
}
/* Which day a quote's move belongs to, read in its exchange's own time zone */
const dayIn = (ms, zone) => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms); } catch { return iso(new Date(ms)); } };
const zoneOf = q => q.tz || (/^(CRYPTOCURRENCY|CURRENCY)$/.test(q.type) ? 'UTC' : q.currency === 'CAD' || q.currency === 'USD' ? 'America/Toronto' : undefined);
export const sessionOf = q => q?.time ? dayIn(q.time, zoneOf(q)) : '';
export const isToday = q => !!q?.time && sessionOf(q) === dayIn(Date.now(), zoneOf(q));
/* What the shares really held gained on that day, in the trade currency. Shares bought that day count from the price paid,
   shares sold that day up to the sale, and shares bought after it not at all. base is what was at stake.
   A price the market was nowhere near that day means shares owned already, entered without their real date */
function dayMove(h, q, day) {
  if (q?.change == null) return null;
  const before = q.price - q.change, real = p => p >= Math.min(before, q.price) * .8 && p <= Math.max(before, q.price) * 1.25;
  let start = 0, end = 0, bought = 0, sold = 0;
  for (const t of ordered(h.trades)) {
    if (t.date > day) break;
    const way = t.type === 'buy' ? 1 : -1, n = way > 0 ? t.shares : Math.min(t.shares, end);
    end += way * n;
    if (t.date < day) start = end; else if (way > 0 && !real(t.price)) start += n; else if (way > 0) bought += n * t.price; else sold += n * t.price;
  }
  return { gain: end * q.price + sold - bought - start * before, base: start * before + bought };
}
/* ---------- portfolios: one for each investment account ---------- */
/* The accounts are the names said on trades and cash, plus any that were set up and are still empty. '' is what has no account */
export const placeOf = (h, t) => (h.cash ? h.account : t.place) || '';
export const heldAt = name => name == null ? db.holdings : db.holdings.map(h => h.cash ? (h.account || '') === name ? h : null : { ...h, trades: h.trades.filter(t => (t.place || '') === name) }).filter(h => h?.trades.length);
export const kindOf = name => db.folios.find(f => f.name === name)?.kind || kindFrom(name, region());
export function folios() {
  const used = new Set(db.holdings.flatMap(h => h.trades.map(t => placeOf(h, t)))), order = k => { const i = Object.keys(KINDS).indexOf(k); return i < 0 ? 99 : i; };
  const names = [...new Set([...db.folios.map(f => f.name), ...used])].filter(Boolean).sort((a, b) => order(kindOf(a)) - order(kindOf(b)) || (a < b ? -1 : 1));
  return [...names, ...(used.has('') ? [''] : [])].map(name => ({ name, kind: name ? kindOf(name) : '', empty: !used.has(name) }));
}
export function renameFolio(from, to, kind) {
  for (const h of db.holdings) if (h.cash) { if ((h.account || '') === from) h.account = to; } else { if ((h.account || '') === from) h.account = to; for (const t of [...h.trades, ...h.divs || []]) if ((t.place || '') === from) t.place = to; }
  for (const t of db.tx) if (t.holding && t.place === from) t.place = to;
  const f = db.folios.find(x => x.name === from); if (f) Object.assign(f, { name: to, kind }); else if (to) db.folios.push({ id: uid(), name: to, kind });
  const seen = new Set(); db.folios = db.folios.filter(x => !seen.has(x.name) && seen.add(x.name));
}
/* every amount that was typed in the home currency, moved to another at one rate */
export function convertHome(k) {
  const m = (o, ...ks) => ks.forEach(x => { if (typeof o[x] === 'number') o[x] = cents(o[x] * k); });
  db.accounts.forEach(a => m(a, 'opening')); db.tx.forEach(t => { m(t, 'amount', 'start'); if (t.read) t.read.amount = cents(t.read.amount * k); }); db.bills.forEach(b => m(b, 'amount')); db.goals.forEach(g => m(g, 'target', 'saved'));
  for (const c in db.budgets) db.budgets[c] = cents(db.budgets[c] * k); for (const c in db.limitPast) db.limitPast[c].forEach(x => m(x, 'limit'));
  const { growth, fire: f, income } = db.settings; if (growth) m(growth, 'initial', 'monthly'); if (f) m(f, 'savings', 'income', 'expenses'); if (income) db.settings.income = Math.round(income * k);
}
/* basis says where a price came from: 'live' feed, 'last' saved quote, 'set' by the person, or 'paid' (nothing but what they paid).
   value, costCad, gain and dayGain are null when they cannot be known, and totals leave those rows out. */
export function valued(place) {
  const rows = heldAt(place).map(h => {
    const q = quote(h.symbol), cur = currencyOf(h), rate = fx(cur), p = position(h, '9999', cur);
    const own = db.sample && !h.custom && !h.quoted ? null : h.manual ?? null;
    const price = q?.price ?? own ?? p.avg, basis = h.cash ? 'set' : q ? 'live' : own == null ? 'paid' : h.quoted && !h.custom ? 'last' : 'set';
    const value = rate == null ? null : p.shares * price * rate, cost = rate == null ? null : p.costCad;
    const gain = value == null || basis === 'paid' || h.cash ? null : value - cost;
    const session = sessionOf(q), move = rate != null ? dayMove(h, q, session) : null;
    return { h, ...p, price, cur, live: !!q, basis, native: p.shares * price, value, costCad: cost, gain, gainPct: gain == null || !cost ? null : gain / cost * 100, dayPct: q?.changePct ?? null, session, today: isToday(q), around: q?.type === 'CRYPTOCURRENCY', dayGain: move ? move.gain * rate : null, dayBase: move ? move.base * rate : null, name: q?.name || h.name || h.symbol, spark: q?.spark || [], type: kindName(q?.type) || h.type || 'Other' };
  });
  const open = rows.filter(r => r.shares > 0).sort((a, b) => !!a.h.cash - !!b.h.cash || (b.value || 0) - (a.value || 0)), sum = (list, k) => list.reduce((s, r) => s + (r[k] || 0), 0);
  const counted = open.filter(r => r.value != null), missing = open.filter(r => r.value == null), unpriced = counted.filter(r => r.basis === 'paid');
  const value = sum(counted, 'value'), cash = sum(counted.filter(r => r.h.cash), 'value'), cost = sum(counted.filter(r => !r.h.cash), 'costCad'), gain = unpriced.length ? null : sum(counted, 'gain'), costRough = counted.some(r => !r.h.cash && r.shares && r.costRough), realisedRough = rows.some(r => !r.h.cash && r.realisedRough);
  // one day's figure holds one day's moves: the latest stock day. What last moved on another day is left out and named
  const quoted = rows.filter(r => listedSymbol(r.h) && (r.shares > 0 || !!r.session && r.h.trades.some(t => t.date >= r.session)));
  const latest = list => list.reduce((a, r) => r.session > a ? r.session : a, ''), session = latest(quoted.filter(r => !r.around)) || latest(quoted);
  const moving = quoted.filter(r => !r.session || r.session === session), left = quoted.filter(r => r.session && r.session !== session && r.shares > 0);
  const known_ = moving.length && moving.every(r => r.dayGain != null), base = known_ ? sum(moving, 'dayBase') : 0, gained = known_ ? sum(moving, 'dayGain') : 0;
  // cash waiting in the account is part of what the day's move is a share of, as a broker counts it
  const whole = base && cash ? Math.max(base, sum(moving.filter(r => r.shares > 0), 'value') + cash - gained) : base;
  const dayGain = known_ && (base || gained) ? gained : null, sessionToday = moving.some(r => r.session === session && r.today);
  open.forEach(r => { r.weight = value && r.value != null ? r.value / value * 100 : 0; });
  return { rows: open, closed: rows.filter(r => !r.shares && !r.h.cash), value, cash, cost, gain, gainPct: gain == null || !cost ? null : gain / cost * 100, dayGain, dayPct: dayGain == null ? null : whole ? dayGain / whole * 100 : 0, session, sessionToday, left, realised: rows.some(r => !r.h.cash && r.realised && r.realisedCad == null) ? null : sum(rows.filter(r => !r.h.cash), 'realisedCad'), missing, unpriced, costRough, realisedRough };
}
const kindName = t => ({ EQUITY: 'Stock', ETF: 'ETF', CRYPTOCURRENCY: 'Crypto', MUTUALFUND: 'Fund' })[t];
export const worth = () => {
  const cash = db.accounts.filter(a => a.kind !== 'debt').reduce((s, a) => s + balance(a), 0), debt = db.accounts.filter(a => a.kind === 'debt').reduce((s, a) => s + balance(a), 0), v = valued();
  return { cash, debt, invested: v.value, net: cash + debt + v.value, missing: v.missing, unpriced: v.unpriced };
};
/* price lookup on a past date, from a year of real closes */
function pricer(symbol) {
  const pts = market.history[symbol]?.points;
  if (!pts?.length) return null;
  const days = pts.map(p => iso(new Date(p[0])));
  let i = 0;
  return d => { while (i < days.length - 1 && days[i + 1] <= d) i++; return pts[i][1]; }; // callers move forward in time
}
/* out.complete is false when a past price or exchange rate is not there: draw nothing then, never a stand-in */
export function series(from, trades, place) {
  const end = today(), first = (trades ? heldAt(place).flatMap(h => h.trades) : db.tx).reduce((a, t) => t.date < a ? t.date : a, end);
  let d = from > first ? from : first;
  const now = valued(place), rows = [...now.rows, ...now.closed].map(r => ({ r, price: pricer(r.h.symbol), rate: pricer(rateSymbol(r.cur)), unit: r.cur === 'GBp' ? 0.01 : 1 }));
  let complete = true;
  for (const { r, price, rate } of rows) {
    if (!position(r.h, end).shares && !r.h.trades.some(t => t.date >= d)) continue; // sold before this range began
    const foreign = r.cur !== home();
    if ((listedSymbol(r.h) && !price) || (foreign && (!rate || fx(r.cur) == null))) { complete = false; continue; }
    // history only goes back so far: start the line where real prices start
    for (const s of [listedSymbol(r.h) && r.h.symbol, foreign && rateSymbol(r.cur)]) {
      const start = s && iso(new Date(market.history[s].points[0][0]));
      if (start && start > d && position(r.h, addDays(start, -1)).shares) d = start;
    }
  }
  if (daysBetween(d, end) < 2) d = addDays(end, -2);
  const accounts = db.accounts.map(holds), out = [];
  // what is held only changes on a day something was traded, so it is worked out again on those days and kept in between
  const kept = (h, cur) => { const days = h.trades.map(t => t.date).sort(); let k = -1, p = null; return on => { let n = Math.max(k, 0); while (n < days.length && days[n] <= on) n++; if (n !== k) { k = n; p = position(h, on, cur); } return p; }; };
  rows.forEach(x => { x.held = kept(x.r.h, x.r.cur); });
  for (; d <= end; d = addDays(d, 1)) {
    const cash = accounts.reduce((s, at) => s + at(d), 0);
    let value = 0, cost = 0;
    for (const { r, price, rate, unit, held } of rows) {
      const p = held(d); if (!p.shares) continue;
      const f = r.cur === home() ? 1 : d === end || !rate ? fx(r.cur) : rate(d) * unit;
      const each = price && (d !== end || r.basis === 'paid') ? price(d) : r.price;
      value += p.shares * each * (f || 0); cost += p.costCad || 0;
    }
    out.push({ d, x: +day(d), net: cash + value, value, cost });
  }
  out.complete = complete;
  return out;
}
/* How the holdings themselves moved, beside the two markets, each from 0% and in the home currency. Every day compares what was
   already held the evening before, so money added or taken out never looks like a gain or a loss. Prices only: no dividends on any side.
   What has no market price is left out */
export const rivals = () => region() === 'us' ? ['sp', 'nq'] : ['sp', 'tsx'];
export const RIVAL = { sp: ['^GSPC', 'USD'], nq: ['^IXIC', 'USD'], tsx: ['^GSPTSE', 'CAD'] };
export function against(from, place) {
  const end = today(), now = valued(place), all = [...now.rows, ...now.closed].filter(r => listedSymbol(r.h));
  if (!all.length) return { points: [], complete: true };
  const marks = rivals().map(k => [k, RIVAL[k][0], rateSymbol(RIVAL[k][1]), RIVAL[k][1]]), first = all.flatMap(r => r.h.trades).reduce((a, t) => t.date < a ? t.date : a, end);
  let d = from > first ? from : first;
  for (const s of [...marks.flatMap(m => [m[1], m[2]]), ...all.filter(r => position(r.h, end).shares || r.h.trades.some(t => t.date >= d)).flatMap(r => [r.h.symbol, rateSymbol(r.cur)])].filter(Boolean)) {
    const pts = market.history[s]?.points; if (!pts?.length) return { points: [], complete: false };
    const start = iso(new Date(pts[0][0])); if (start > d && (/^\^|=X$/.test(s) || all.some(r => r.h.symbol === s && position(r.h, addDays(start, -1)).shares))) d = start;
  }
  if (marks.some(m => fx(m[3]) == null || !quote(m[1]))) return { points: [], complete: false };
  const rows = all.map(r => ({ r, price: pricer(r.h.symbol), rate: pricer(rateSymbol(r.cur)), unit: r.cur === 'GBp' ? 0.01 : 1 })).filter(x => x.price && (x.r.cur === home() || x.rate)), bench = marks.map(([k, s, c, cur]) => ({ k, s, cur, price: pricer(s), rate: c && pricer(c) }));
  const eachAt = on => new Map(rows.map(x => [x.r.h.id, on === end && x.r.basis === 'live' ? x.r.price * (fx(x.r.cur) ?? 0) : x.price(on) * (x.r.cur === home() ? 1 : x.rate(on) * x.unit)]));
  const markAt = on => Object.fromEntries(bench.map(b => [b.k, on === end ? quote(b.s).price * fx(b.cur) : b.price(on) * (b.rate ? b.rate(on) : 1)]));
  let before = eachAt(d), base = markAt(d), grew = 1; const points = [{ x: +day(d), you: 0, ...Object.fromEntries(marks.map(m => [m[0], 0])) }];
  for (let on = addDays(d, 1), was = d; on <= end; was = on, on = addDays(on, 1)) {
    const each = eachAt(on), at = markAt(on); let a = 0, b = 0;
    for (const { r } of rows) { const n = position(r.h, was).shares; if (n) { a += n * before.get(r.h.id); b += n * each.get(r.h.id); } }
    if (a > 0) grew *= b / a; before = each;
    points.push({ x: +day(on), you: (grew - 1) * 100, ...Object.fromEntries(marks.map(([k]) => [k, (at[k] / base[k] - 1) * 100])) });
  }
  return { points, complete: true, from: d };
}
/* ---------- splits ----------
   Trades are written down as they were made; every price the feed gives already counts later splits. A trade from before a split is
   brought in line once. Whether it still needs it is read from its own price: one that already matches the feed's was entered afterwards */
const realSplit = x => x.to <= 100 && x.from <= 100 && Math.abs(Math.log(x.to / x.from)) > .19; // small odd ratios are spin-offs and paper dividends, not splits
/* until December 2026 a starting position could be multiplied by splits from before it was added. These still carry that, and only their owner knows if the count was put right since */
export const oldSplits = () => db.holdings.flatMap(h => h.trades.filter(t => t.opening && t.split && !t.nosplit).map(t => { const k = t.split.to / t.split.from; return { h, t, now: t.shares, then: +(t.shares / k).toPrecision(12), k }; }));
export function settleOld(l, back) {
  for (const { t, then, k } of l) { if (back) { t.shares = then; t.price = +(t.price * k).toPrecision(12); if (t.typed) t.typed.price = +(t.typed.price * k).toPrecision(12); delete t.split; } t.nosplit = today(); }
}
export function applySplits(got) {
  const done = [];
  for (const { symbol, splits, closes } of got) {
    const h = db.holdings.find(x => x.symbol === symbol && !x.custom), list = splits.filter(realSplit); if (!h || !list.length || !closes.length) continue;
    const touched = [];
    for (const t of h.trades) {
      if (t.opening && !t.split && !t.nosplit) { t.nosplit = today(); continue; } // copied from a statement or typed as held now, so it already counts every split until then
      const last = [t.split?.on, t.nosplit].filter(Boolean).sort().pop() || '', later = list.filter(x => x.date > t.date && x.date > last && x.date <= today()); if (!later.length || !(t.price > 0)) continue;
      const at = +day(t.date), near = closes.reduce((a, c) => c[0] <= at ? c : a, closes[0])[1]; let best = 1, off = Math.abs(Math.log(t.price / near)), k = 1;
      for (let i = later.length - 1; i >= 0; i--) { k *= later[i].to / later[i].from; const o = Math.abs(Math.log(t.price / (near * k))); if (o < off) { off = o; best = k; } }
      if (t.opening) best = k; // it has no real date to read a price from, and a split since it was added always counts
      if (best === 1) { t.nosplit = later[later.length - 1].date; continue; }
      const was = { shares: t.shares, price: t.price, ...(t.typed ? { typed: { ...t.typed } } : {}) }; if (t.typed) t.typed.price = +(t.typed.price / best).toPrecision(12); touched.push([t, was]); t.shares = +(t.shares * best).toPrecision(12); t.price = +(t.price / best).toPrecision(12);
      const x = later[later.length - 1]; t.split = { on: x.date, to: +(best >= 1 ? best : 1).toPrecision(6), from: +(best >= 1 ? 1 : 1 / best).toPrecision(6) };
    }
    for (const a of db.alerts) if (a.symbol === symbol && !a.hit) for (const x of list) if (x.date > a.made) { a.price = +(a.price * x.from / x.to).toPrecision(6); a.made = x.date; }
    if (touched.length) { const x = list.filter(s => s.date <= today()).pop(); done.push({ symbol, split: x, n: touched.length, undo: () => touched.forEach(([t, was]) => { Object.assign(t, was); t.nosplit = t.split.on; delete t.split; }) }); }
  }
  return done;
}
/* ---------- price alerts ---------- */
/* an alert goes off once: at the price now, or at a day's close that passed it while the app was shut */
export function checkAlerts() {
  const news = [];
  for (const a of db.alerts) {
    if (a.hit) continue; const q = quote(a.symbol), over = p => a.way === 'above' ? p >= a.price : p <= a.price; if (!q?.price) continue;
    const past = (market.history[a.symbol]?.points || []).find(p => iso(new Date(p[0])) > a.made && over(p[1]));
    if (over(q.price)) a.hit = { on: sessionOf(q) || today(), price: q.price }; else if (past) a.hit = { on: iso(new Date(past[0])), price: past[1] }; else continue;
    news.push(a);
  }
  return news;
}
/* ---------- coming up: results and dividends for what is held, soonest first ---------- */
export function ahead(place) {
  const out = [], now = today();
  for (const r of valued(place).rows) {
    const a = market.ahead?.[r.h.symbol]; if (!a) continue;
    if (a.results?.date >= now) out.push({ kind: 'results', date: a.results.date, symbol: r.h.symbol, name: r.name, about: a.results.about, when: a.results.when });
    const v = a.dividend; if (!v || v.pay < now) continue;
    const held = v.ex && v.ex <= now, shares = held ? position(r.h, addDays(v.ex, -1)).shares : r.shares, rate = fx(v.currency); if (!shares) continue;
    out.push({ kind: 'dividend', date: v.pay, symbol: r.h.symbol, name: r.name, amount: rate == null ? null : shares * v.amount * rate, each: v.amount, currency: v.currency, by: held || !v.ex ? '' : addDays(v.ex, -1) });
  }
  return out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
}
/* Each payment of the past year times what was held the day before it, or the amount itself where it was recorded.
   `going` is what the shares held now would bring in over a year: the yield is worked out from that */
export function dividends(place) {
  const cut = Date.now() - 365 * 864e5, from = iso(new Date(cut)), rows = [], open = valued(place), now = today(); let older = 0; // recorded more than a year ago
  for (const r of [...open.rows, ...open.closed]) {
    const past = (market.history[r.h.symbol]?.dividends || []).filter(x => x[0] > cut), rate = fx(r.cur || currencyOf(r.h)), shares = r.shares || 0;
    const full = db.holdings.find(h => h.id === r.h.id) || r.h, places = [...new Set(full.trades.map(t => t.place || ''))], here = l => place == null ? l : l.filter(x => x.place === place);
    const told_ = [...db.tx.filter(t => t.type === 'income' && t.holding === r.h.symbol && t.date <= now), ...(full.divs || []).filter(x => x.date <= now).map(x => ({ date: x.date, place: x.place, amount: x.amount * ((x.cur === home() ? 1 : keptRate(x) ? x.fx : fx(x.cur)) || 0) }))], typed = told_.filter(t => t.date >= from), used = new Set(), at_ = t => places.includes(t.place) ? t.place : places.length === 1 ? places[0] : null;
    older += told_.filter(t => t.date < from && (place == null || at_(t) === place)).reduce((s, t) => s + t.amount, 0);
    if (rate == null || !past.length && !typed.length) continue;
    let year = 0, times = 0, last = null;
    for (const [at, each] of past) {
      const ex = iso(new Date(at)), by = addDays(ex, -1), due = places.map(p => ({ place: p, sum: position({ ...full, trades: full.trades.filter(t => (t.place || '') === p) }, by).shares * each * rate, on: ex })), all = due.reduce((s, x) => s + x.sum, 0);
      for (const t of typed) {
        const gap = daysBetween(ex, t.date); if (used.has(t) || gap < 0 || gap > 45) continue;
        // recorded without saying where: the account it comes closest to, or every account's together
        let p = at_(t); if (p == null) { const near = [{ place: null, sum: all }, ...due.filter(x => x.sum > 0)].reduce((a, b) => Math.abs(b.sum - t.amount) < Math.abs(a.sum - t.amount) ? b : a); p = near.place; }
        const mine = due.filter(x => p == null ? !x.own : x.place === p && !x.own); if (!mine.length) continue; used.add(t);
        const base = mine.reduce((s, x) => s + x.sum, 0); mine.forEach(x => { x.sum = base ? t.amount * x.sum / base : t.amount / mine.length; x.own = true; x.on = t.date; });
      }
      const got = here(due).filter(x => x.sum > 0); if (!got.length) continue;
      year += got.reduce((s, x) => s + x.sum, 0); times++; last = got.reduce((a, x) => x.on > a ? x.on : a, '');
    }
    for (const t of typed) if (!used.has(t) && (place == null || at_(t) === place)) { year += t.amount; times++; if (!last || t.date > last) last = t.date; }
    const each = past.reduce((s, x) => s + x[1], 0);
    if (times || shares) rows.push({ symbol: r.h.symbol, name: r.name, times, year, going: each * shares * rate, yieldPct: r.price ? each / r.price * 100 : 0, last, shares });
  }
  const ready = open.rows.filter(r => listedSymbol(r.h)).every(r => market.history[r.h.symbol] && fx(r.cur) != null);
  return { rows: rows.sort((a, b) => b.year - a.year || b.going - a.going), year: rows.reduce((s, r) => s + r.year, 0), going: rows.reduce((s, r) => s + r.going, 0), older, before: open.rows.concat(open.closed).some(r => !r.h.cash && r.h.trades.some(t => t.date < from)), ready };
}

/* ---------- bills and paydays: found in your history ---------- */
const EVERY = { weekly: 7, biweekly: 14 }, STEP = { monthly: 1, quarterly: 3, halfyear: 6, yearly: 12 };
/* twice a month carries its two days in its name, as in twice:1-15. 31 is the last day of any month */
export const twoDays = every => { const m = /^twice:(\d\d?)-(\d\d?)$/.exec(every || ''), a = m && +m[1], b = m && +m[2]; return m && a >= 1 && a < b && b <= 31 ? [a, b] : null; };
export const isEvery = e => Object.hasOwn(EVERY, e) || Object.hasOwn(STEP, e) || !!twoDays(e);
export const pairFor = d => { const n = +d.slice(8); return n === 1 ? 'twice:1-15' : n === 15 || n >= 28 ? 'twice:15-31' : n < 15 ? `twice:${n}-${n + 15}` : `twice:${n - 15}-${n}`; };
const nth = n => n === 31 ? 'last day' : n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
export const daysSaid = e => { const p = twoDays(e); return p ? `${nth(p[0])} and ${nth(p[1])}` : ''; };
export const everySaid = e => twoDays(e) ? `on the ${daysSaid(e)}` : { weekly: 'every week', biweekly: 'every two weeks', monthly: 'every month', quarterly: 'every three months', halfyear: 'every six months', yearly: 'every year' }[e] || '';
export const HOW_OFTEN = [['weekly', 'Every week'], ['biweekly', 'Every two weeks'], ['twice', 'Twice a month'], ['monthly', 'Every month'], ['quarterly', 'Every three months'], ['halfyear', 'Every six months'], ['yearly', 'Every year']];
/* the pairs of days people are usually paid on, with any other one already in use */
export const dayPairs = (...also) => [...new Set(['twice:1-15', 'twice:15-31', 'twice:5-20', 'twice:7-22', 'twice:10-25', ...also.filter(twoDays)])].map(e => [e, daysSaid(e).replace(/^./, c => c.toUpperCase())]);
function twiceOn(d, [a, b], n) {
  for (let k = 0; k < Math.abs(n); k++) { const m = monthOf(d), l = [onDay(m, a), onDay(m, b)]; d = n > 0 ? l.find(x => x > d) || onDay(shiftMonth(m, 1), a) : l.reverse().find(x => x < d) || onDay(shiftMonth(m, -1), b); }
  return d;
}
/* Schedules keep the day of the month they were set on: the 31st is the 28th or 29th in February, then the 31st again. */
const onDay = (m, dom) => `${m}-${String(Math.min(dom, daysIn(m))).padStart(2, '0')}`;
export const nextDate = (d, every, dom = +d.slice(8), n = 1) => EVERY[every] ? addDays(d, EVERY[every] * n) : twoDays(every) ? twiceOn(d, twoDays(every), n) : onDay(shiftMonth(monthOf(d), (STEP[every] || 1) * n), dom);
/* the first of its days on or after a date */
export const firstOf = (every, from = today()) => twoDays(every) ? twiceOn(addDays(from, -1), twoDays(every), 1) : from;
/* the first date on or after `now` in a schedule that started on d */
export function upcoming(d, every, now = today(), dom = +d.slice(8)) {
  if (twoDays(every)) return d >= now ? firstOf(every, d) : firstOf(every, now);
  for (let k = 0, at = d; k < 3000; at = nextDate(d, every, dom, ++k)) if (at >= now) return at;
  return d;
}
/* A bill typed by hand carries its day (b.day) and the due date that day was last checked against (b.dayFor). */
function anchor(b) {
  if (!b.next || (b.dayFor === b.next && b.day)) return b;
  if (b.day && b.dayFor && b.next === nextDate(b.dayFor, b.every)) b.next = nextDate(b.dayFor, b.every, b.day); // moved on by one without the day
  else if (!(b.day && b.dayFor === nextDate(b.next, b.every, b.day))) { // not simply a payment taken back
    // new, edited, or saved before bills had a day. A month-end date may have been shortened, so look at what was paid
    const dom = +b.next.slice(8), key = b.type + ':' + merchant(b.desc);
    b.day = dom === daysIn(monthOf(b.next)) ? db.tx.reduce((a, t) => t.type + ':' + merchant(t.desc) === key ? Math.max(a, +t.date.slice(8)) : a, dom) : dom;
  }
  b.dayFor = b.next; return b;
}
/* A bill typed by hand keeps which entry paid each date (b.paid). Delete that entry and the date is unpaid again;
   undo brings the entry back and the date is paid again. */
function reconcile(b) {
  if (!b.paid?.length || !b.next) return b;
  const have = new Set(db.tx.map(t => t.id)), done = r => r.skip || have.has(r.id);
  let next = b.next;
  for (const r of b.paid) if (!done(r) && r.due < next) next = r.due;
  for (let i = 0; i < b.paid.length; i++) { const r = b.paid.find(x => x.due === next && done(x)); if (!r) break; next = r.after; }
  if (next !== b.next) b.next = b.dayFor = next;
  return b;
}
function moveOn(b, how) {
  const due = b.next;
  b.next = b.dayFor = nextDate(due, b.every, b.day);
  if (how) b.paid = [...(b.paid || []).filter(r => r.due !== due), { ...how, due, after: b.next }].slice(-6);
  reconcile(b);
}
/* one occurrence of a bill typed by hand has been paid. Call it after the entry is in db.tx */
export function settle(b) {
  reconcile(anchor(b));
  const used = new Set((b.paid || []).map(r => r.id)), t = db.tx.findLast(x => x.due === b.next && x.type === b.type && !used.has(x.id));
  moveOn(b, t && { id: t.id });
  return b.next;
}
/* "Skip this one": on to the next date with no money recorded. Takes an item from recurring() and returns what puts it back */
export function skip(item) {
  const b = item.manual && db.bills.find(x => x.id === item.id);
  if (b) {
    reconcile(anchor(b));
    const was = { next: b.next, day: b.day, dayFor: b.dayFor }, paid = b.paid;
    moveOn(b, { skip: true });
    return () => { const o = db.bills.find(x => x.id === item.id); if (!o) return; Object.assign(o, was); if (paid) o.paid = paid; else delete o.paid; };
  }
  const had = db.skips[item.id];
  db.skips[item.id] = [...(had || []), item.next].slice(-12);
  return () => { if (had) db.skips[item.id] = had; else delete db.skips[item.id]; };
}
/* For bills found in history: the schedule most payments follow, then each payment settles one date on it.
   A payment made from Bills says which date (t.due). Any other settles the date it is nearest to, or the one
   after that if the nearest is already paid. So paying early never moves the schedule. */
function schedule(list, every) {
  const dates = list.map(t => t.due || t.date), gap = EVERY[every], two = twoDays(every), span = gap || (two ? 15.22 : 30.44 * (STEP[every] || 1));
  const fits = gap ? d => Math.round(day(d) / 864e5) % gap : null, tried = new Map();
  for (const d of [...dates].reverse()) tried.set(gap ? fits(d) : +d.slice(8), 0); // newest first, so it wins a tie
  for (const c of tried.keys()) tried.set(c, dates.filter(d => gap ? fits(d) === c : d === onDay(monthOf(d), c)).length);
  const best = [...tried].sort((a, b) => b[1] - a[1] || (gap ? 0 : b[0] - a[0]))[0][0];
  const near = d => { const a = firstOf(every, d), b = nextDate(a, every, 0, -1); return daysBetween(d, a) <= daysBetween(b, d) ? a : b; };
  const from = two ? near(dates[dates.length - 1]) : [...dates].reverse().find(d => gap ? fits(d) === best : d === onDay(monthOf(d), best)), dom = gap || two ? 0 : best;
  const at = k => k ? nextDate(from, every, dom, k) : from;
  const nearest = d => { const k = Math.round(daysBetween(from, d) / span); return [k + 1, k, k - 1].reduce((a, b) => Math.abs(daysBetween(at(b), d)) < Math.abs(daysBetween(at(a), d)) ? b : a); };
  let paid = null, before = null;
  for (const t of list) {
    const d = t.due || t.date; let k = nearest(d);
    const onTime = !t.due && Math.abs(daysBetween(at(k), d)) <= Math.min(3, span * .15);
    if (onTime) paid = k;
    else {
      if (!t.due && paid != null && k <= paid && daysBetween(before, t.date) >= span * .3) k = paid + 1;
      // one date is still unpaid and this arrived before the one after it: a late payment of that one, not an early one
      if (!t.due && paid != null && k === paid + 2 && t.date < at(k)) k = paid + 1;
      paid = paid == null ? k : Math.max(paid, k);
    }
    before = t.date;
  }
  return { next: at(paid + 1), day: dom };
}
const likeName = (m, key) => !!m && !!key && (` ${m} `.includes(` ${key} `) || ` ${key} `.includes(` ${m} `));
/* an entry that may be a bill or payday under another name, or early, but is never taken as one without asking */
export function couldBe(b, t) {
  if (!b.next || t.type !== b.type || t.due || t.holding || t.date > today()) return false;
  const off = daysBetween(b.next, t.date), wide = b.every === 'weekly' ? 3 : 8; if (off < -wide || off > 12) return false; // the day first: it rules out nearly everything, and costs least
  if (db.bills.some(o => o.paid?.some(r => r.id === t.id) || o !== b && merchant(o.desc) === merchant(t.desc))) return false;
  const close = Math.abs(t.amount - b.amount), named = likeName(merchant(t.desc), merchant(b.desc));
  return b.type === 'income' ? close <= b.amount * .05 || named : named && close <= b.amount * .35 || t.category === b.category && t.category !== 'Other' && close < .005;
}
export const askedOf = b => (b = db.bills.find(x => x.id === b.id)) && b.next && (([from, to]) => db.tx.findLast(t => t.date >= from && t.date <= to && couldBe(b, t)))([addDays(b.next, -12), addDays(b.next, 12)]);
export function paidWith(id, tx) { const b = db.bills.find(x => x.id === id); if (!b) return; reconcile(anchor(b)); const due = b.next, day_ = db.tx.find(t => t.id === tx)?.date; moveOn(b, { id: tx });
  const r = b.paid.find(x => x.due === due); if (day_ && /^(bi)?weekly$/.test(b.every) && Math.abs(daysBetween(due, day_)) > 2 && nextDate(day_, b.every) > (day_ > due ? due : '')) { b.next = b.dayFor = r.after = nextDate(day_, b.every); } // a day or two is a weekend; more is another week
  return b; }
/* paid on the same two days of each month, a little early when one falls on a weekend. Two weeks apart to the day is something else */
function twiceSeen(dates, gaps) {
  if (dates.length < 4 || gaps.some(g => g < 11 || g > 19) || gaps.every(g => g % 7 === 0)) return '';
  const day_ = l => { const n = l.map(d => +d.slice(8)), top = Math.max(...n); return top - Math.min(...n) > 3 ? 0 : top >= 28 ? 31 : top; };
  const p = [day_(dates.filter((_, i) => i % 2)), day_(dates.filter((_, i) => !(i % 2)))].sort((a, b) => a - b), e = `twice:${p[0]}-${p[1]}`; return p[0] && twoDays(e) ? e : '';
}
const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
/* A bill typed by hand as "Rent" shows up in the bank's file as "RENT E-TRANSFER", and "Phone" as "ROGERS WIRELESS". The hand-typed one takes
   it over when nothing was ever recorded under its own name, the account, how often, kind and day agree, and either the names share a word or
   one of the last payments was the very amount typed. When only the rest agrees it is asked: two bills can look alike */
const COMMON = /^(the|and|bill|bills|payment|payments|monthly|insurance|services?|canada|company|account|plan|pre|auth|authorized|debit|online|transfer)$/;
function sameBill(x, found, own, amounts) {
  const apart = (a, b) => { const n = Math.abs(+a.slice(8) - +b.slice(8)); return Math.min(n, 30 - n); }, words = s => merchant(s).split(' ').filter(w => w.length > 2 && !COMMON.test(w)), mine = words(own.slice(own.indexOf(':') + 1));
  const l = db.bills.filter(b => b.type === x.type && !b.also && b.every === x.every && (!b.account || b.account === x.account) && ![...found.keys()].some(k => k !== own && k.startsWith(b.type + ':') && likeName(k.slice(b.type.length + 1), merchant(b.desc)))
    && (x.type === 'income' ? Math.abs(b.amount - x.amount) <= b.amount * .05 : b.category === x.category && b.category !== 'Other' && Math.abs(b.amount - x.amount) <= b.amount * .15 && (['weekly', 'biweekly'].includes(b.every) || apart(b.next, x.next) <= 5)));
  if (l.length !== 1) return null; // two could be it: better to show one too many than to hide one
  const b = l[0]; return { bill: b, sure: x.type === 'income' || words(b.desc).some(w => mine.includes(w)) || amounts.some(a => Math.abs(a - b.amount) <= b.amount * .01 + .005) };
}
/* "Yes, that is my Phone bill" */
export function joinBill(id, key) { const b = db.bills.find(x => x.id === id); if (b) b.also = key.slice(key.indexOf(':') + 1); return b; }
/* a page asks for the bills several times while it is drawn, and nothing changes in between: they are worked out once for all of it.
   Outside a drawing they are worked out every time, so a change is never answered with what was true before it */
let drawing = 0, billsNow = null;
export function whileDrawing(draw) { drawing++; billsNow = null; try { return draw(); } finally { drawing--; billsNow = null; } }
export function recurring() { return drawing ? [...billsNow ||= findBills()] : findBills(); }
function findBills() {
  const now = today(), found = new Map();
  // nothing moves on by itself: a payday or bill stays late until it is marked. Pay already recorded around a payday counts for it
  const used = new Set(), flow = earnedOrSpent(db.tx);
  for (const b of db.bills) {
    reconcile(anchor(b));
    const key = merchant(b.desc), pay = b.type === 'income', early = pay || b.every === 'weekly' ? 3 : 5, late = pay || b.every === 'weekly' ? 3 : 12, twin = db.bills.some(o => o !== b && o.type === b.type && merchant(o.desc) === key);
    const near = t => Math.abs(t.amount - b.amount) <= b.amount * .05, named = m => m === b.also || likeName(m, key);
    // pay: by name or by amount. A bill: by name, when the amount is anywhere near. An entry named after another bill is that one's.
    // The same kind and amount under another name is only asked about (couldBe): two bills can cost the same
    const fits = t => { const m = merchant(t.desc); if (m !== key && db.bills.some(o => o !== b && o.type === b.type && merchant(o.desc) === m)) return false; return pay ? m === key || m === b.also || near(t) : named(m) && (twin ? near(t) : Math.abs(t.amount - b.amount) <= b.amount * .35); };
    for (let n = 0; n < 60 && b.next <= addDays(now, early); n++) {
      const from = addDays(b.next, -late), to = addDays(b.next, late), got = flow.find(t => { if (t.type !== b.type || t.date < from || t.date > to) return false; const off = daysBetween(b.next, t.date); return t.type === b.type && !t.due && !t.holding && !used.has(t) && !db.bills.some(o => o.paid?.some(r => r.id === t.id)) && t.date <= now && off >= -early && off <= late && fits(t); });
      if (!got) break;
      used.add(got); moveOn(b, { id: got.id });
    }
  }
  for (const t of flow) {
    if (t.type !== 'expense' && t.type !== 'income') continue;
    const k = t.type + ':' + merchant(t.desc);
    if (!found.has(k)) found.set(k, []);
    found.get(k).push(t);
  }
  const out = db.bills.map(b => {
    // a new price is only offered once it has been charged twice running
    const l = b.type === 'expense' ? flow.filter(t => t.type === b.type && t.date <= now && (merchant(t.desc) === b.also || merchant(t.desc) === merchant(b.desc))).sort((x, y) => x.date < y.date ? 1 : -1).slice(0, 2) : [];
    return { ...b, manual: true, now: l.length === 2 && l[0].amount === l[1].amount && Math.abs(l[0].amount - b.amount) > .005 && Math.abs(l[0].amount - b.amount) <= b.amount * .35 ? l[0].amount : null };
  });
  for (const [key, list] of found) {
    if (db.notBills.includes(key) || list.length < 3 || db.bills.some(b => b.type + ':' + merchant(b.desc) === key || b.also && b.type + ':' + b.also === key)) continue;
    const due = t => t.due || t.date; // gaps are measured between the dates settled, so paying early does not look irregular
    list.sort((a, b) => due(a) < due(b) ? -1 : 1);
    const recent = list.slice(-6), gaps = recent.slice(1).map((t, i) => daysBetween(due(recent[i]), due(t))), g = median(gaps);
    const every = twiceSeen(recent.map(due), gaps) || (g >= 6 && g <= 8 ? 'weekly' : g >= 13 && g <= 15 ? 'biweekly' : g >= 27 && g <= 33 ? 'monthly' : g >= 88 && g <= 94 ? 'quarterly' : g >= 178 && g <= 187 ? 'halfyear' : g >= 355 && g <= 375 ? 'yearly' : null);
    // one gap in three or more may be odd: that is what paying once early or late looks like
    if (!every || gaps.filter(x => Math.abs(x - g) > 4).length > (gaps.length >= 3 ? Math.max(1, Math.floor(gaps.length / 4)) : 0)) continue;
    const amts = recent.map(t => t.amount), mid = median(amts);
    if (every !== 'yearly' && amts.some(a => Math.abs(a - mid) > mid * 0.35)) continue;
    const last = recent[recent.length - 1];
    let { next, day: dom } = schedule(list.slice(-8), every);
    while (db.skips?.[key]?.some(d => Math.abs(daysBetween(d, next)) <= 3)) next = nextDate(next, every, dom || undefined);
    if (daysBetween(next, now) > (EVERY[every] || 30) * 0.7) continue; // stopped
    const hand = sameBill({ type: last.type, account: last.account, category: last.category, amount: last.amount, every, next }, found, key, amts); if (hand?.sure) { hand.bill.also = key.slice(key.indexOf(':') + 1); return findBills(); }
    out.push({ id: key, key, desc: last.desc, amount: every === 'monthly' ? last.amount : mid, category: last.category, type: last.type, account: last.account, every, next, day: dom, was: new Set(amts).size === 2 && amts[0] !== last.amount ? amts[0] : null, maybe: hand ? { id: hand.bill.id, desc: hand.bill.desc } : null });
  }
  return out.sort((a, b) => a.next < b.next ? -1 : 1);
}
export const monthlyCost = b => b.amount * (twoDays(b.every) ? 2 : { weekly: 52 / 12, biweekly: 26 / 12, monthly: 1, quarterly: 1 / 3, halfyear: 1 / 6, yearly: 1 / 12 }[b.every]);
/* due holds every occurrence before payday, so a weekly bill can be in it more than once. Each carries its own date as `next`. */
export function untilPayday() {
  const all = recurring(), after = addDays(today(), 1);
  // a payday still waiting to be marked does not hide the one coming
  // a yearly bonus is not the payday that bills wait for, when there is a regular one
  const paid = all.filter(b => b.type === 'income'), often = paid.filter(b => !['quarterly', 'halfyear', 'yearly'].includes(b.every));
  const pay = (often.length ? often : paid).map(b => b.next < after ? { ...b, next: upcoming(b.next, b.every, after, b.day || undefined) } : b).sort((a, b) => b.amount - a.amount)[0];
  const until = pay ? pay.next : addDays(today(), 14), due = [];
  for (const b of all) if (b.type === 'expense') for (let d = b.next, n = 0; d < until && n < 400; d = nextDate(d, b.every, b.day || undefined), n++) due.push({ ...b, next: d });
  // one set to pay on its due date is settled, but the money has not left yet
  for (const t of db.tx) if (t.due && t.type === 'expense' && t.date > today() && t.date < until) due.push({ id: 'set:' + t.id, desc: t.desc, amount: t.amount, type: t.type, category: t.category, account: t.account, next: t.date, set: true });
  due.sort((a, b) => a.next < b.next ? -1 : 1);
  return { pay, until, due, owing: Math.round(due.reduce((s, b) => s + b.amount, 0) * 100) / 100 };
}

/* what the bills before payday take from some of the accounts. One that goes on a card, or out of another account, isn't theirs to cover */
export const owedFrom = (due, ids) => Math.round(due.filter(b => ids.includes(b.account) || !db.accounts.some(a => a.id === b.account)).reduce((s, b) => s + b.amount, 0) * 100) / 100;
/* What the everyday account has once the bills due before payday are paid from it. Only when someone has said what is in it */
export function afterBills() {
  const a = everyday(); if (!a || !(a.opening || a.on || db.tx.some(t => anchored(t) && t.account === a.id))) return null;
  const p = untilPayday(), owing = owedFrom(p.due, [a.id]);
  return { account: a, free: Math.round((balance(a) - owing) * 100) / 100, owing, until: p.until, pay: !!p.pay, days: Math.max(1, daysBetween(today(), p.until)) };
}

/* ---------- budgets ---------- */
/* A change to a limit starts this month. db.limitPast keeps what it was before: months earlier than `until` had `limit`. */
export const limitOn = (cat, m) => db.limitPast?.[cat]?.find(x => m < x.until)?.limit ?? db.budgets[cat] ?? 0;
export function setLimit(cat, v) {
  const now = monthOf(today()), past = db.limitPast[cat] || [], had = db.budgets[cat] || 0;
  if (v === had) return;
  if (!past.some(x => x.until >= now)) db.limitPast[cat] = [...past, { until: now, limit: had }];
  if (v > 0) db.budgets[cat] = v; else delete db.budgets[cat];
}
/* call before changing a limit; the function returned puts it back, history and all */
export function holdLimit(cat) {
  const had = db.budgets[cat], past = db.limitPast[cat];
  return () => { if (had) db.budgets[cat] = had; else delete db.budgets[cat]; if (past) db.limitPast[cat] = past; else delete db.limitPast[cat]; };
}
export function budgets(m) {
  const { cats } = monthFigures(m), now = today(), passed = m === monthOf(now) ? +now.slice(8) / daysIn(m) : m < monthOf(now) ? 1 : 0;
  const fixed = new Set(recurring().filter(b => b.type === 'expense').map(b => b.category));
  return SPEND_CATS.filter(c => limitOn(c, m) > 0 || cats[c]).map(c => {
    const limit = limitOn(c, m), spent = cats[c] || 0;
    const ahead = limit && passed < 1 && !['Housing', 'Investing', 'Insurance', 'Subscriptions', 'Utilities'].includes(c) && spent > limit * passed * 1.12;
    return { cat: c, limit, spent, passed, state: !limit ? 'none' : spent > limit + 0.005 ? 'over' : ahead ? 'fast' : 'ok', fixed: fixed.has(c) };
  });
}
/* flexible categories are the ones a person can still decide on this month */
export function leftToSpend(m) {
  const now = today(), rows = budgets(m).filter(r => r.limit && !['Housing', 'Utilities', 'Insurance', 'Subscriptions', 'Investing'].includes(r.cat));
  const limit = rows.reduce((s, r) => s + r.limit, 0), spent = rows.reduce((s, r) => s + r.spent, 0), days = m === monthOf(now) ? daysIn(m) - +now.slice(8) + 1 : 0;
  // someone who set up partway through a month has already spent some of it elsewhere, so a daily figure would be too high
  const fresh = days && +now.slice(8) > 5 && db.accounts.length && db.accounts.every(a => a.on && monthOf(a.on) === m) && !db.tx.some(t => t.type !== 'adjust' && monthOf(t.date) < m);
  return { limit, spent, left: limit - spent, cats: rows.map(r => r.cat), days, fresh: !!fresh, perDay: days ? Math.max(0, limit - spent) / days : 0 };
}
/* average of the last three full months that have anything recorded */
export function typical(cat) {
  const now = monthOf(today()), ms = [1, 2, 3].map(n => shiftMonth(now, -n)).filter(m => inMonth(m).length);
  return ms.length ? ms.reduce((s, m) => s + (monthFigures(m).cats[cat] || 0), 0) / ms.length : 0;
}
export const suggested = () => Object.fromEntries(SPEND_CATS.map(c => [c, Math.ceil(typical(c) / 10) * 10]).filter(([c, v]) => v > 0 && !db.budgets[c]));
/* every bill in a month: the ones already in your history, and the ones still to come */
export function billCalendar(m) {
  const end = `${m}-${String(daysIn(m)).padStart(2, '0')}`, out = [], listed = new Set();
  for (const b of recurring()) {
    const key = b.type + ':' + merchant(b.desc);
    inMonth(m).filter(t => !listed.has(t.id) && t.type + ':' + merchant(t.desc) === key).forEach(t => listed.add(t.id) && out.push({ d: t.date, desc: t.desc, amount: t.amount, type: t.type, category: t.category, paid: true }));
    for (let d = b.next, n = 0; d <= end && n < 120; d = nextDate(d, b.every, b.day || undefined), n++) if (monthOf(d) === m) out.push({ d, desc: b.desc, amount: b.amount, type: b.type, category: b.category, paid: false });
  }
  return out.sort((a, b) => a.d < b.d ? -1 : 1);
}
/* everything with the same merchant over the past year */
export function sameMerchant(t) {
  const m = merchant(t.desc), now = today(), from = addMonths(now, -12), list = earnedOrSpent(m ? db.tx.filter(x => x.type === t.type && x.date > from && x.date <= now && merchant(x.desc) === m) : [t]);
  return { list, total: total(list), avg: list.length ? total(list) / list.length : 0 };
}
export const goalPlan = g => {
  // goals that follow the same account share what is in it, the earliest first
  const ahead = g.account ? db.goals.filter(x => x.account === g.account && x !== g && ((x.date || '9') < (g.date || '9') || (x.date || '9') === (g.date || '9') && db.goals.indexOf(x) < (db.goals.indexOf(g) + 1 || 1e9))).reduce((s, x) => s + x.target, 0) : 0;
  const saved = g.account ? Math.round(Math.max(0, balance(db.accounts.find(a => a.id === g.account) || { opening: 0, id: '' }) - ahead) * 100) / 100 : g.saved || 0, left = Math.max(0, g.target - saved);
  const n = g.date ? Math.max(1, Math.round(daysBetween(today(), g.date) / 30.4)) : null;
  return { saved, left, pct: Math.min(100, saved / g.target * 100), perMonth: n ? left / n : null, months: n };
};

/* ---------- projections ---------- */
export function grow({ initial, monthly, rate, years }) {
  const r = (1 + rate / 100) ** (1 / 12) - 1, out = [{ year: 0, balance: initial, paid: initial }]; let b = initial, p = initial;
  for (let y = 1; y <= years; y++) { for (let m = 0; m < 12; m++) { b = b * (1 + r) + monthly; p += monthly; } out.push({ year: y, balance: b, paid: p }); }
  return out;
}
/* All in today's dollars: the return used is after inflation. */
export function fire({ age, savings, income, expenses, returnRate, swr, inflation, retireAge }) {
  const real = r => (1 + r / 100) / (1 + inflation / 100) - 1, target = expenses / (swr / 100), adds = Math.max(0, income - expenses);
  const run = (r, add) => { const a = [savings]; for (let y = 1; y <= 60; y++) a.push(a[y - 1] * (1 + real(r)) + add); return a; };
  const hit = (a, t) => { const i = a.findIndex(v => v >= t); return i < 0 ? null : i; };
  const mid = run(returnRate, adds), low = run(returnRate - 2, adds), high = run(returnRate + 2, adds), coast = run(returnRate, 0);
  const n = Math.max(1, retireAge - age), rr = real(returnRate), growth = Math.pow(1 + rr, n), factor = Math.abs(rr) < 1e-9 ? n : (growth - 1) / rr;
  return {
    target, adds, mid, low, high, years: hit(mid, target), lowYears: hit(low, target), highYears: hit(high, target), needed: Math.max(0, (target - savings * growth) / factor / 12), atRetire: mid[Math.min(60, n)],
    kinds: [['Lean', .75], ['Regular', 1], ['Comfortable', 1.5]].map(([name, k]) => ({ name, spend: expenses * k, target: target * k, years: hit(mid, target * k) })).concat({ name: 'Coast (stop adding today)', spend: expenses, target, years: hit(coast, target) })
  };
}

/* ---------- bank CSV ---------- */
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  const head = text.slice(0, 2000), sep = (head.match(/;/g) || []).length > (head.match(/,/g) || []).length ? ';' : ',';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter(r => r.some(Boolean));
}
/* one amount cell. null when it is not clearly a number, so nothing is guessed */
function amountText(s) {
  let t = String(s ?? '').replace(/[\s\u00a0\u202f']/g, '').replace(/\u2212/g, '-').replace(/CAD|USD|CA\$|US\$|C\$/gi, ''), neg = false;
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
  if (/(DR|CR)$/i.test(t)) { neg = neg || /DR$/i.test(t); t = t.slice(0, -2); }
  t = t.replace(/\$/g, '');
  if (/^[-+]|[-+]$/.test(t)) { neg = neg || /^-|-$/.test(t); t = t.replace(/^[-+]|[-+]$/g, ''); }
  return /^(\d[\d.,]*|[.,]\d+)$/.test(t) ? { neg, t } : null;
}
/* commaFile: this file writes 12,50 for twelve dollars fifty, so a lone full stop there groups thousands */
export function money(s, commaFile) {
  const a = amountText(s); if (!a) return null;
  let { t } = a; const dot = t.lastIndexOf('.'), comma = t.lastIndexOf(',');
  const decimal = dot >= 0 && comma >= 0 ? (dot > comma ? '.' : ',') : comma >= 0 ? (/^\d{1,3}(,\d{3})+$/.test(t) ? '' : ',') : commaFile && /^\d{1,3}(\.\d{3})+$/.test(t) ? '' : '.';
  t = decimal === ',' ? t.replace(/\./g, '').replace(',', '.') : decimal === '.' ? t.replace(/,/g, '') : t.replace(/[.,]/g, '');
  const n = Number(t); return Number.isFinite(n) ? (a.neg ? -n : n) : null;
}
function dateReader(values) {
  const parts = values.map(v => v.match(/^(\d{1,4})[/\-. ](\d{1,2}|[A-Za-z]{3})[a-z]*[/\-. ,]+(\d{1,4})/)).filter(Boolean);
  const dayFirst = parts.some(p => +p[1] > 12 && p[1].length < 3) && !parts.some(p => +p[2] > 12);
  return s => {
    s = String(s || '').trim(); let m;
    const make = (y, mo, d) => { y = +y < 100 ? 2000 + +y : +y; return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null; };
    if ((m = s.match(/^(\d{4})[/\-.]?(\d{2})[/\-.]?(\d{2})/))) return make(m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{1,2})[/\-. ]([A-Za-z]{3})[a-z]*[/\-. ,]+(\d{2,4})/))) return make(m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
    if ((m = s.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/))) return make(m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]);
    if ((m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/))) return dayFirst ? make(m[3], +m[2], +m[1]) : make(m[3], +m[1], +m[2]);
    return null;
  };
}
const DIR = /^(debit|credit|dr|cr|withdrawal|deposit)$/i;
/* a file with no header row: work out which column is which from what is in it, and say so when that cannot be told */
function columns(body) {
  const width = Math.max(...body.map(r => r.length)), all = [...Array(width).keys()], values = i => body.map(r => r[i] || '').filter(Boolean);
  const isDate = i => { const v = values(i), to = dateReader(v.slice(0, 200)); return v.length >= body.length * .8 && v.filter(x => to(x)).length >= v.length * .8; };
  const date = all.find(isDate);
  const missing = { error: 'No date, description and amount columns were found. Export the file as CSV from your bank and try again.' };
  if (date === undefined) return missing;
  const to = dateReader(values(date).slice(0, 200)), rows = body.filter(r => to(r[date])); // title lines and footers do not vote
  const cells = i => rows.map(r => r[i] || ''), filled = i => cells(i).filter(Boolean), numeric = i => i !== date && filled(i).every(x => amountText(x));
  const way = all.find(i => i !== date && filled(i).length === rows.length && filled(i).every(x => DIR.test(x))) ?? -1;
  const desc = all.filter(i => i !== date && i !== way && !numeric(i) && filled(i).some(x => /[a-z\u00c0-\u00ff]/i.test(x)));
  let found = all.filter(i => numeric(i) && filled(i).length);
  // cheque and card numbers have no cents: leave them out when other columns do
  const hasCents = i => filled(i).some(x => /[.,]\d{2}\D*$/.test(x));
  if (found.some(hasCents)) found = found.filter(hasCents);
  const commaFile = found.some(i => filled(i).some(x => /,\d{1,2}$/.test(amountText(x).t)));
  const num = x => x ? money(x, commaFile) || 0 : 0;
  const base = { date, desc, amt: -1, out: -1, in: -1, way };
  // money out and money in, side by side, one of the two on every row (TD, CIBC)
  for (const i of all.slice(0, -1)) {
    const j = i + 1;
    if (!numeric(i) || !numeric(j) || !rows.every(r => !num(r[i]) !== !num(r[j]))) continue;
    const both = filled(i).length && filled(j).length, plain = rows.every(r => num(r[i]) >= 0 && num(r[j]) >= 0);
    if (both || plain) return { ...base, out: i, in: j };
  }
  if (found.length === 1) return { ...base, amt: found[0] };
  // an amount and a running balance: the balance is the column that moves by the other one, row after row
  if (found.length === 2 && rows.length > 1) {
    const first = to(rows[0][date]), last = to(rows[rows.length - 1][date]); // oldest first or newest first; if every date is the same, try both
    const fits = [];
    for (const [a, bal] of [found, [...found].reverse()]) for (const newest of first < last ? [false] : first > last ? [true] : [false, true]) {
      // signs[n] is how row n moved the balance. The oldest row has nothing before it to compare with
      const signs = rows.map((r, n) => { const prev = rows[newest ? n + 1 : n - 1]; if (!prev) return 0; const d = num(r[bal]) - num(prev[bal]); return Math.abs(Math.abs(d) - Math.abs(num(r[a]))) < .005 ? Math.sign(d) : NaN; });
      if (!signs.some(Number.isNaN)) fits.push({ a, signs });
    }
    if (fits.length === 1) {
      const { a, signs } = fits[0], signed = way >= 0 || rows.some(r => num(r[a]) < 0);
      return { ...base, amt: a, signs: signed ? undefined : body.map(r => signs[rows.indexOf(r)] || 0) };
    }
  }
  return found.length ? { error: 'This file has no column names, and it isn\u2019t clear which number is the amount. Add a first line such as Date,Description,Amount and choose it again.' } : missing;
}
export function readBank(text, { account, flip }) {
  const rows = parseCsv(text); if (!rows.length) return { error: 'This file is empty.' };
  // a header names its columns: no date or amount of its own
  const at = rows.findIndex(r => r.some(c => /date/i.test(c)) && r.length > 2 && !r.some(c => amountText(c) || /^\d{1,4}[/\-.]\d{1,2}[/\-.]\d{1,4}/.test(c))), head = at >= 0 && at < 12 ? rows[at].map(c => c.toLowerCase()) : null, body = head ? rows.slice(at + 1) : rows;
  const col = (...res) => { if (!head) return -1; for (const re of res) { const i = head.findIndex(c => re.test(c)); if (i >= 0) return i; } return -1; };
  let c;
  if (head) c = { date: col(/transaction date|^date$/, /date/), desc: head.map((h, i) => /desc|payee|merchant|details|name|memo/.test(h) ? i : -1).filter(i => i >= 0), amt: col(/^amount/, /cad\$|amount/), out: col(/debit|withdraw|money out|funds? out|paid out/), in: col(/credit|deposit|money in|funds? in\b|paid in/) };
  else {
    c = columns(body);
    if (c.error) return c;
  }
  if (c.out >= 0 && c.in >= 0 && c.out !== c.in) c.amt = -1;
  if (!c.desc.length || (c.amt < 0 && c.out < 0)) return { error: 'No date, description and amount columns were found. Export the file as CSV from your bank and try again.' };
  const toDate = dateReader(body.slice(0, 200).map(r => r[c.date] || ''));
  const out = [], cells = [c.amt, c.out, c.in].filter(i => i >= 0);
  const commaFile = body.some(r => cells.some(i => /,\d{1,2}$/.test(amountText(r[i])?.t || '')));
  // a column that says Debit or Credit on each row gives the sign that the amount leaves out
  const way = head && c.amt >= 0 ? head.findIndex((h, i) => /type|debit|credit|dr.?cr/.test(h) && i !== c.amt && body.some(r => r[i]) && body.every(r => !r[i] || DIR.test(r[i]))) : c.way ?? -1;
  let unsigned = c.amt >= 0 && way < 0 && !c.signs, unclear = 0;
  for (const [n, r] of body.entries()) {
    const date = toDate(r[c.date]), desc = c.desc.map(i => r[i]).filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 80);
    let v;
    if (c.amt >= 0) { v = money(r[c.amt], commaFile); if (v != null && way >= 0) v = !r[way] ? null : Math.abs(v) * (/^(debit|dr|withdrawal)$/i.test(r[way]) ? -1 : 1); }
    else {
      const read = i => i >= 0 && r[i] ? money(r[i], commaFile) : 0, i = read(c.in), o = read(c.out);
      v = i == null || o == null ? null : Math.round((Math.abs(i) - Math.abs(o)) * 100) / 100;
    }
    if (date && v && c.signs) { if (!c.signs[n]) { unclear++; continue; } v = Math.abs(v) * c.signs[n]; }
    if (!date || !v) continue;
    if (v < 0) unsigned = false;
    if (flip) v = -v;
    const type = v > 0 ? 'income' : 'expense', amount = Math.abs(v);
    out.push({ id: uid(), date, desc: desc || 'No description', amount, type, category: guessCategory(desc, type), account, notes: '', dup: false });
  }
  markKnown(out, account, unsigned && !flip);
  const skipped = body.length - out.length;
  return out.length ? { rows: out, skipped, unclear, unsigned: unsigned && !flip } : { error: skipped ? `No transactions could be read: ${skipped === 1 ? 'the row has' : `all ${skipped} rows have`} no readable date or amount.` : 'This file has no transactions in it.' };
}

/* ---------- sample data ---------- */
export function sample(where = guessRegion()) {
  const us = where === 'us';
  let seed = 42; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, between = (a, b) => +(a + rnd() * (b - a)).toFixed(2), of = a => a[Math.floor(rnd() * a.length)];
  const s = blank(), end = today(), start = addMonths(monthOf(end) + '-01', -11), tx = [];
  s.sample = true; s.settings.region = where; if (us) s.settings.home = 'USD';
  s.accounts = [
    { id: 'main', name: us ? 'Checking' : 'Chequing', kind: 'cash', opening: 3150 }, { id: 'save', name: 'Savings', kind: 'cash', opening: 6400 },
    { id: 'visa', name: 'Visa', kind: 'debt', opening: -820 }, { id: 'loan', name: 'Student loan', kind: 'debt', opening: -9200 }
  ];
  const add = (date, desc, amount, type, category, account = 'visa', to) => { if (date <= end) tx.push({ id: uid(), date, desc, amount, type, category, account, notes: '', ...(to ? { to } : {}) }); };
  for (let i = 0; i < 12; i++) {
    const m = monthOf(addMonths(start, i)), on = n => `${m}-${String(Math.min(n, daysIn(m))).padStart(2, '0')}`, rand = (a = 2, b = 27) => on(Math.floor(between(a, b)));
    // pay comes before the spending it covers, so the sample month is ahead on any day someone opens it
    for (const d of [1, 15]) add(on(d), 'Payroll deposit', 2140, 'income', 'Salary', 'main');
    add(on(1), 'Rent', 1725, 'expense', 'Housing', 'main');
    add(on(9), us ? 'Electric bill' : 'Hydro Ottawa', between(68, 88), 'expense', 'Utilities', 'main'); add(on(14), 'Internet', i < 7 ? 70 : 78, 'expense', 'Utilities'); add(on(18), 'Phone plan', 45, 'expense', 'Utilities');
    add(on(5), us ? 'Renters insurance' : 'Tenant insurance', 29.5, 'expense', 'Insurance'); add(on(11), 'Netflix', 18.99, 'expense', 'Subscriptions'); add(on(20), 'Spotify', 12.69, 'expense', 'Subscriptions'); add(on(16), 'Gym membership', 54.99, 'expense', 'Health');
    for (let w = 0; w < 5; w++) add(on(3 + w * 6), of(us ? ['Trader Joe’s', 'Whole Foods', 'Kroger', 'Costco'] : ['Farm Boy', 'Loblaws', 'Metro', 'Costco']), between(48, 132), 'expense', 'Groceries');
    for (let w = 0; w < 5; w++) add(rand(), of(us ? ['Coffee', 'Tacos', 'Dinner out', 'Chipotle', 'Brunch', 'Pizza night'] : ['Coffee', 'Shawarma', 'Dinner out', 'Pho', 'Brunch', 'Pizza night']), between(6, 68), 'expense', 'Food & Dining');
    for (let w = 0; w < 3; w++) add(rand(), of(us ? ['Shell', 'Parking', 'Metro transit', 'Uber'] : ['Petro-Canada', 'Parking', 'OC Transpo', 'Uber']), between(9, 64), 'expense', 'Transportation');
    add(rand(), of([us ? 'Movie tickets' : 'Cineplex', 'Concert tickets', 'Used books', 'Board game']), between(18, 92), 'expense', 'Entertainment');
    add(rand(), of(['Amazon', 'Uniqlo', 'IKEA', us ? 'Target' : 'Canadian Tire']), between(24, 165), 'expense', 'Shopping');
    if (i === 6) { add(on(12), us ? 'Delta flight' : 'Porter flight', 312.4, 'expense', 'Travel'); add(on(15), us ? 'Hotel in Boston' : 'Hotel in Halifax', 486.2, 'expense', 'Travel'); }
    if (i % 2 || i === 10) add(on(3), 'Freelance invoice', of([420, 560, 700]), 'income', 'Freelance', 'main');
    add(on(16), 'Brokerage deposit', 500, 'expense', 'Investing', 'main');
    add(on(7), 'To savings', 400, 'transfer', '', 'main', 'save'); add(on(8), 'Loan payment', 210, 'transfer', '', 'main', 'loan');
    if (i) { const pm = shiftMonth(m, -1); add(on(12), 'Visa payment', +total(tx.filter(t => t.account === 'visa' && t.type === 'expense' && monthOf(t.date) === pm)).toFixed(2), 'transfer', '', 'main', 'visa'); }
    else add(on(12), 'Visa payment', 820, 'transfer', '', 'main', 'visa');
  }
  s.tx = tx;
  s.budgets = { Housing: 1725, Utilities: 210, Insurance: 30, Subscriptions: 35, Groceries: 560, 'Food & Dining': 180, Transportation: 130, Health: 80, Entertainment: 70, Shopping: 120, Investing: 500 };
  s.goals = [{ id: uid(), name: 'Emergency fund', target: 15000, date: addMonths(end, 10), account: 'save' }, { id: uid(), name: 'Trip to Japan', target: 5200, saved: 1850, date: addMonths(end, 9) }];
  const hold = (symbol, name, sector, currency, account, ...t) => ({ id: uid(), symbol, name, sector, currency, account, type: '', manual: t[t.length - 1][2], trades: t.map(([ago, shares, price, type = 'buy']) => ({ id: uid(), date: addDays(end, -ago), type, shares, price, place: account })) });
  s.holdings = us ? [
    hold('VTI', 'Vanguard Total Stock Market ETF', '', 'USD', '401(k)', [420, 28, 268], [210, 8, 292], [90, 6, 318]), hold('MSFT', 'Microsoft', 'Technology', 'USD', 'Roth IRA', [400, 6, 418]),
    hold('XOM', 'Exxon Mobil', 'Energy', 'USD', 'Brokerage', [390, 20, 109], [150, 5, 113]), hold('NVDA', 'NVIDIA', 'Technology', 'USD', 'Roth IRA', [380, 22, 128], [60, 6, 136, 'sell']),
    hold('AAPL', 'Apple', 'Technology', 'USD', 'Brokerage', [370, 9, 228]), hold('BTC-USD', 'Bitcoin', 'Crypto', 'USD', 'Brokerage', [300, 0.02, 69000])
  ] : [
    hold('XEQT.TO', 'iShares Core Equity ETF', '', 'CAD', 'TFSA', [420, 260, 35.4], [210, 60, 40.2], [90, 45, 42.6]), hold('RY.TO', 'Royal Bank of Canada', 'Financial Services', 'CAD', 'TFSA', [400, 18, 172.5]),
    hold('ENB.TO', 'Enbridge', 'Energy', 'CAD', 'RRSP', [390, 55, 58.1], [150, 15, 63.4]), hold('SHOP.TO', 'Shopify', 'Technology', 'CAD', 'Non-registered', [380, 26, 142], [60, 6, 176, 'sell']),
    hold('AAPL', 'Apple', 'Technology', 'USD', 'RRSP', [370, 9, 228]), hold('BTC-CAD', 'Bitcoin', 'Crypto', 'CAD', 'Non-registered', [300, 0.03, 96000])
  ];
  s.watch = us ? ['GOOGL', 'VOO', 'COST'] : ['CNR.TO', 'VFV.TO', 'NVDA'];
  return s;
}
