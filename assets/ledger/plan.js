/* Plan: one page that answers "am I all right?" What is left, what is due, what you are saving for, where it leads.
   Limits change where they sit. Bills, goals and the future each have a room of their own behind it. */
import * as S from './store.js';
import { newsLink } from './news.js';
import { html, raw, $, cash, round, pct, date, icon, badge, pills, options } from './ui.js';
import { fold } from './move.js';
import { line, css } from './charts.js';
import { glyph, DOWN, chev, fit, held, monthTitle, steady } from './activity.js';

const SET = ['Housing', 'Utilities', 'Insurance', 'Subscriptions', 'Investing']; // decided already, so they stay out of the way
const MOST = 1000000; // no one budgets more than this in a category, so a bigger number is a slip
export const paint = r => r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min || 1) * 100).toFixed(2) + '%');
/* a slider and a number box that always agree */
export const dial = (name, label, value, { min = 0, max = 100, step = 1, pre = '', post = '', hi = '' } = {}) => html`<div class="dial"><label for="d-${name}">${label}</label><span class="box">${pre}<input id="d-${name}" type="number" name="${name}" value="${value}" min="${min}" max="${hi}" step="any" inputmode="decimal">${post}</span><input type="range" data-dial="${name}" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${Math.min(max, value || 0)}"></div>`;
export function dials(root, onChange) {
  root.querySelectorAll('[data-dial]').forEach(r => {
    const n = root.querySelector(`[name="${r.dataset.dial}"]`); paint(r);
    r.addEventListener('input', () => { n.value = r.value; paint(r); onChange?.(); });
    n.addEventListener('input', () => { r.value = Math.min(r.max, +n.value || 0); paint(r); onChange?.(); });
  });
}

export default function (ctx) {
  const { ui, main } = ctx, col = g => css('--g-' + g), focus = sel => $(sel)?.focus({ preventScroll: true });
  const back = (title, extra = '') => html`<a class="crumb" href="#/plan">${icon('back')}Plan</a><div class="p-top"><h1>${title}</h1>${extra}</div>`;
  let opened = ''; // what was just tapped, so only it unfolds
  let dueNow = [], paidAt = 0; // every occurrence before payday, and when a bill was last marked paid
  const times = id => dueNow.filter(x => x.id === id).length;

  /* ---------- the month's money ---------- */
  function money() {
    const now = S.monthOf(S.today()), m = ui.planMonth && ui.planMonth <= now ? ui.planMonth : now, live = m === now, rows = S.budgets(m), flex = S.leftToSpend(m), set = rows.filter(r => r.limit), pool = flex.limit ? flex : { limit: S.total(set.map(r => ({ amount: r.limit }))), spent: S.total(set.map(r => ({ amount: r.spent }))), days: 0, perDay: 0 };
    const outside = rows.filter(r => !r.limit && !(flex.limit && SET.includes(r.cat))).reduce((s, r) => s + r.spent, 0);
    const cats = flex.limit ? flex.cats : [], only = cats.length && cats.length < 3 ? cats.join(' and ') : '';
    return { now, m, live, rows, set, outside, cats, only, limit: pool.limit, spent: pool.spent, left: pool.limit - pool.spent, days: flex.days, perDay: flex.limit && !flex.fresh ? flex.perDay : 0, passed: live ? +S.today().slice(8) / S.daysIn(m) : 1 };
  }
  /* past a limit the bar is everything spent, broken where the limit was, so the red part is as long as the overspend is large */
  const gauge = (spent, limit, state, mark = '') => state === 'over' ? html`<span class="m-in" style="width:${Math.max(1.5, limit / spent * 100).toFixed(1)}%"></span><i class="over"></i>` : html`<i class="${state}" style="width:${limit ? Math.min(100, spent / limit * 100).toFixed(1) : 0}%"></i>${mark}`;
  const RANK = { over: 0, fast: 1, ok: 2, none: 3 };
  function hero(b) {
    if (!b.set.length && !b.live) return html`<p class="p-figure">${cash(b.outside)}</p><p class="p-say">spent in ${date(`${b.m}-01`, 'm')}, before you had limits.</p>`;
    const over = b.left < -.005, end = date(`${b.m}-${S.daysIn(b.m)}`);
    return html`<p class="p-figure ${over ? 'down' : ''}">${cash(Math.abs(b.left))}</p>
      <p class="p-say">${over ? `over your ${b.live ? b.only ? b.only + (b.cats.length > 1 ? ' limits' : ' limit') : 'everyday limits' : 'limits that month'}` : b.live ? `left ${b.only ? 'for ' + b.only : ctx.tightness(S.leftToSpend(b.m))?.free <= .5 ? 'in your limits' : 'to spend'}` : 'was left over from your limits'}${b.live && !over && b.perDay >= 1 && !ctx.tightness(S.leftToSpend(b.m)) ? html`, about <b>${round(b.perDay)} a day</b> until ${end}` : ''}.</p>
      <div class="p-meter ${b.live && !over ? '' : 'p-bare'}">${b.live && !over ? html`<span class="p-today" style="left:clamp(18px,${(b.passed * 100).toFixed(1)}%,calc(100% - 18px))" aria-hidden="true">Today</span>` : ''}<div class="meter ${over ? 'm-over' : ''}" role="img" aria-label="${cash(b.spent)} spent of ${cash(b.limit)}">${gauge(b.spent, b.limit, over ? 'over' : '', b.live ? html`<em style="left:${(b.passed * 100).toFixed(1)}%"></em>` : '')}</div>
      <p class="p-ends">${over ? html`<span>${round(b.limit)} limit</span><span>${round(b.spent)} spent</span>` : html`<span>${round(b.spent)} spent</span><span>${round(b.limit)} limit</span>`}</p></div>
      ${b.outside > .5 ? html`<p class="p-outside">Not counted here: ${round(b.outside)} spent where there is no limit.</p>` : ''}${b.live && !over ? ctx.shortOf(S.leftToSpend(b.m)) : ''}`;
  }
  /* the day this month's pace would use the limit up */
  const lasts = r => { const d = Math.max(+S.today().slice(8), Math.min(S.daysIn(S.monthOf(S.today())), Math.floor(r.limit / (r.spent / +S.today().slice(8))))); return date(`${S.monthOf(S.today())}-${String(d).padStart(2, '0')}`); };
  function limitRow(r, live) {
    const left = r.limit - r.spent, on = ui.bud === r.cat;
    return html`<li class="b-item ${on ? 'b-open' : ''}"><button type="button" class="b-row ${r.state}" data-act="budget" data-v="${r.cat}" aria-expanded="${String(on)}">${limitBody(r, live, left)}</button>${on ? editor(r) : ''}</li>`;
  }
  const limitBody = (r, live, left = r.limit - r.spent, fine = r.limit && Math.abs(left) > .005 && Math.abs(left) < 5 ? cash : round) => html`${badge(r.cat, S.groupOf(r.cat))}<span class="b-nm">${r.cat}</span><span class="b-left ${r.state === 'over' ? 'down' : ''}">${!r.limit ? 'Set a limit' : left < -.005 ? `${fine(-left)} over` : Math.abs(left) > .005 ? `${fine(left)} left` : r.spent ? 'All used' : `${round(left)} left`}</span>
    ${chev}<span class="meter ${r.state === 'over' ? 'm-over' : ''}">${gauge(r.spent, r.limit, r.state, live && r.limit && !SET.includes(r.cat) ? html`<em style="left:${(r.passed * 100).toFixed(1)}%"></em>` : '')}</span><small class="b-of">${fine(r.spent)}${r.limit ? ` of ${round(r.limit)}` : ' spent'}${live && r.state === 'fast' ? html`<span class="warn">. Runs out around ${lasts(r)} at this pace</span>` : ''}</small>`;
  function editor(r) {
    const cat = r.cat, has = S.db.budgets[cat] || 0, avg = Math.round(S.typical(cat)), prev = S.shiftMonth(S.monthOf(S.today()), -1), last = S.monthFigures(prev).cats[cat] || 0, start = has || Math.ceil(avg / 10) * 10 || 100, max = Math.max(200, Math.ceil(Math.max(start, avg, last) * 2 / 50) * 50);
    const ideas = [[avg, 'My usual'], [Math.round(avg * .9 / 5) * 5, '10% less'], [Math.round(avg * .75 / 5) * 5, '25% less']].filter(([v]) => v > 0);
    return html`<form class="b-edit ${opened === cat ? 'unfold' : ''}" data-cat="${cat}" data-has="${has}" novalidate>${dial('limit', 'Limit each month', start, { max, step: 5, pre: '$' })}<p class="f-err" role="alert" hidden></p>
      ${avg ? html`<div class="ideas">${ideas.map(([v, l]) => html`<button type="button" class="pick-one" data-idea="${v}">${l} <b>$${v.toLocaleString('en-CA')}</b></button>`)}</div><p>You spend ${round(avg)} in a usual month, and spent ${round(last)} in ${date(prev, 'm')}.</p>` : html`<p>No history for this one yet, so start with a guess.</p>`}
      ${money().live ? '' : html`<p>Changes start in ${date(money().now, 'm')}. ${date(money().m, 'm')} keeps the limit it had.</p>`}
      <div class="row">${has ? html`<button type="submit" class="solid">Done</button>` : html`<button type="submit" class="solid">Set limit</button>`}<a class="quiet" href="#/activity?cat=${encodeURIComponent(cat)}&when=${money().m}">See transactions</a>${newsLink(cat, 'quiet')}${has ? html`<button type="button" class="quiet danger" data-act="nolimit" data-v="${cat}">Remove</button>` : ''}</div></form>`;
  }
  function limits(b) {
    /* over first, by dollars over. Then the ones going fast, then the rest by how much of the limit is gone */
    const worst = (x, y) => RANK[x.state] - RANK[y.state] || (x.state === 'over' ? (y.spent - y.limit) - (x.spent - x.limit) : 0);
    const free = b.rows.filter(r => !SET.includes(r.cat)).sort((x, y) => worst(x, y) || y.spent / (y.limit || 1e9) - x.spent / (x.limit || 1e9)), set = b.rows.filter(r => SET.includes(r.cat)).sort((x, y) => x.state === 'over' || y.state === 'over' ? worst(x, y) : 0), sl = set.reduce((s, r) => s + r.limit, 0), ss = set.reduce((s, r) => s + r.spent, 0), late = set.filter(r => r.state === 'over');
    if (ui.bud && !b.rows.some(r => r.cat === ui.bud)) (SET.includes(ui.bud) ? set : free).push({ cat: ui.bud, limit: 0, spent: 0, passed: 0, state: 'none' });
    const off = S.SPEND_CATS.filter(c => ![...free, ...set].some(r => r.cat === c)), ideas = Object.keys(S.suggested()), can = ideas.length, all = b.set.reduce((s, r) => ({ l: s.l + r.limit, s: s.s + r.spent }), { l: 0, s: 0 });
    return html`${can && b.set.length ? html`<p class="b-hint">${can < 3 ? `${ideas.join(' and ')} ${can === 1 ? 'has' : 'have'}` : `${can} categories have`} enough history to suggest a limit. <button type="button" class="link" data-act="autobudget">Suggest ${can === 1 ? 'one' : 'them'}</button></p>` : ''}
      ${free.length ? html`<ul>${free.map(r => limitRow(r, b.live))}</ul>` : ''}
      ${set.length ? html`<details class="b-set" id="b-set" ${(ui.setOpen ??= late.length > 0 || SET.includes(ui.bud)) ? raw('open') : ''}><summary><span>Bills and investing<small class="${late.length ? 'down' : ''}">${late.length ? late.length > 2 ? `${late.length} limits are over` : `${late.map(r => r.cat).join(' and ')} ${late.length === 1 ? 'is' : 'are'} over` : ''}</small></span><b>${round(ss)}<small>${sl ? ` of ${round(sl)}` : ' spent'}</small></b>${glyph(DOWN)}</summary><ul>${set.map(r => limitRow(r, b.live))}</ul></details>` : ''}
      ${off.length ? html`<div class="b-off"><span>Set a limit for</span>${off.map(c => html`<button type="button" class="pick-one" data-act="budget" data-v="${c}">${c}</button>`)}</div>` : ''}
      ${b.set.length && set.length && free.length ? html`<p class="b-all"><span>All your limits</span><b class="${all.s > all.l + .005 ? 'down' : ''}">${round(all.s)}<small> of ${round(all.l)}</small></b></p>` : ''}`;
  }

  /* ---------- bills ---------- */
  const until = d => { const n = S.daysBetween(S.today(), d); return n < 0 ? `${-n} ${n === -1 ? 'day' : 'days'} late` : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`; };
  const gut = d => html`<span class="gut"><b>${+d.slice(8)}</b><small>${date(d, 'ms').replace('.', '')}</small></span>`;
  /* is there enough in the account payday lands in? With no payday yet, all cash counts */
  function cover() {
    const p = S.untilPayday(); dueNow = p.due; const acct = p.pay && S.db.accounts.find(a => a.id === p.pay.account && a.kind === 'cash'), cashes = S.db.accounts.filter(a => a.kind === 'cash'), billed = cashes.filter(a => p.due.some(b => b.account === a.id)), from = acct ? [acct] : billed.length ? billed : cashes, have = from.reduce((s, a) => s + S.balance(a), 0), known = from.some(a => a.opening) || have > 0, theirs = S.owedFrom(p.due, from.map(a => a.id));
    return { ...p, have, known, name: acct ? acct.name : from.length === 1 ? from[0].name : 'Your cash', id: (acct || from[0])?.id, theirs, spare: Math.round((have - theirs) * 100) / 100, by: p.pay ? `before payday on ${date(p.until).replace(' ', '\u00a0')}` : 'in the next two weeks' };
  }
  const setAside = l => !l.length ? '' : l.length === 1 ? ` That includes ${cash(l[0].amount)} for ${l[0].desc}, set for ${date(l[0].next)}.` : ` That includes ${cash(l.reduce((s, b) => s + b.amount, 0))} you set to pay later.`;
  const covered = c => html`${coveredBy(c)}${setAside(c.due.filter(b => b.set))}`;
  const coveredBy = c => { const due = c.due.some(b => b.next < S.today()) ? 'is late or due' : 'is due'; return !c.due.length ? html`Nothing is due ${c.by}.` : !c.known ? html`<b>${cash(c.owing)}</b> ${due} ${c.by}. <button type="button" class="link" data-act="account" data-id="${c.id || ''}">Add your balance</button> to see if it’s covered.` : c.spare >= 0 ? html`<b>${cash(c.owing)}</b> ${due} ${c.by}. <span class="up">You’re covered</span>.` : html`<b>${cash(c.owing)}</b> ${due} ${c.by}. ${c.name} has ${cash(c.have)}${c.theirs < c.owing ? ` for its ${cash(c.theirs)} of that` : ''}, which is <span class="down">${cash(-c.spare)} short</span>.`; };
  function billRow(b) {
    const on = ui.bill === b.id, inn = b.type === 'income', n = S.daysBetween(S.today(), b.next), soon = n <= 3;
    const late = n < 0, choose = late || (!inn && n > 3); // then it asks which day, so one press cannot put money in the wrong month
    const was = b.manual && S.askedOf(b);
    return html`<li class="u-item ${on ? 'u-open' : ''}"><div class="u-line"><button type="button" class="u-row" data-act="billopen" data-v="${b.id}" aria-expanded="${String(on)}">${gut(b.next)}<span class="u-d">${b.desc}<small class="${n < 0 ? 'down' : ''}">${!on && b.maybe ? `Is this your ${b.maybe.desc}?` : !on && was ? `Was it ${was.desc} on ${date(was.date)}?` : inn && late ? `Expected ${-n} ${n === -1 ? 'day' : 'days'} ago` : until(b.next)}${b.now ? html`. <span class="warn">Now ${cash(b.now)}</span>` : ''}${!inn && times(b.id) > 1 ? `. ${times(b.id)} payments, ${cash(times(b.id) * b.amount)}` : ''}</small></span><b class="${inn ? 'up' : ''}">${inn ? '+' : ''}${cash(b.amount)}</b>${chev}</button>${soon && !on ? html`<button type="button" class="u-tick" data-act="${late ? 'billopen' : 'billpaid'}" data-v="${b.id}" aria-label="Mark ${b.desc} ${inn ? 'received' : 'paid'}">${icon('check')}</button>` : ''}</div>
      ${on ? html`<div class="u-more ${opened === b.id ? 'unfold' : ''}">${b.maybe ? html`<button type="button" class="quiet u-was" data-act="billsame" data-v="${b.id}">${icon('check')}Yes, this is ${b.maybe.desc}</button>` : ''}${was ? html`<button type="button" class="quiet u-was" data-act="billwas" data-v="${b.id}">${icon('check')}${was.desc}, ${cash(was.amount)} on ${date(was.date)} was this</button>` : ''}<p>${S.everySaid(b.every).replace(/^./, c => c.toUpperCase())}, ${inn ? 'into' : 'from'} ${S.accountName(b.account) || 'your account'}.${b.was ? ` It went ${b.amount > b.was ? 'up' : 'down'} from ${cash(b.was)}.` : ''}</p>${b.now ? html`<button type="button" class="quiet u-was" data-act="billnow" data-v="${b.id}">${icon('check')}Update to ${cash(b.now)}, the last two payments</button>` : ''}<div class="row">${choose ? html`<button type="button" class="solid" data-act="billpaid" data-v="${b.id}">${icon('check')}${inn ? 'Received today' : 'Paid today'}</button><button type="button" class="quiet" data-act="billpaid" data-v="${b.id}" data-on="due">On ${date(b.next)}</button>` : html`<button type="button" class="solid" data-act="billpaid" data-v="${b.id}">${icon('check')}${inn ? 'Received' : 'Mark paid'}</button>`}<button type="button" class="quiet" data-act="billskip" data-v="${b.id}">Skip this one</button><button type="button" class="quiet" data-act="paybill" data-id="${b.id}">Different amount</button>${b.manual ? html`<button type="button" class="quiet" data-act="bill" data-id="${b.id}">Edit</button>` : html`<button type="button" class="quiet" data-act="notbill" data-id="${b.key}">Not a bill</button>`}</div></div>` : ''}</li>`;
  }
  function comingUp() {
    // bills, and any payday that has passed without being marked
    const all = S.recurring().filter(b => b.type === 'expense' || b.next < S.today()), c = cover(), show = all.filter(b => b.next < c.until), list = [...show, ...all.filter(b => b.next >= c.until)].slice(0, Math.max(3, Math.min(5, show.length)));
    return html`<section class="p-sec" id="p-bills"><h2><a href="#/plan/bills">Bills${icon('next')}</a>${all.length ? html`<button type="button" class="link h-add" data-act="bill" aria-label="Add a bill or your pay">${icon('plus')}Add</button>` : ''}</h2>${all.length ? html`<p>${covered(c)}</p><ul>${list.map(billRow)}</ul>${justPaid()}` : html`<p>Add rent, your phone or anything that repeats, and see if it’s covered before payday.</p><button type="button" class="quiet" data-act="bill">${icon('plus')}Add a bill</button>`}</section>`;
  }

  /* ---------- goals ---------- */
  /* a goal opens like every other row. Add money is the same few amounts for all of them; one that follows an account records a transfer */
  const payers = g => S.db.accounts.filter(a => a.kind === 'cash' && a.id !== g.account);
  function goalRow(x) {
    const p = S.goalPlan(x), on = ui.fund === x.id, more = p.left > 0, from = x.account ? payers(x) : [], stuck = x.account && !from.length, step = p.perMonth ? Math.ceil(p.perMonth / 5) * 5 : 0, picks = [...new Set([step, 50, 100, 200].filter(n => n && n <= Math.max(p.left, 1)))].slice(0, 3).sort((a, b) => a - b);
    const how = !x.account ? "This updates the goal. It doesn’t move money between accounts." : from.length > 1 ? html`<label>Recorded as a transfer to ${S.accountName(x.account)} from <select name="from">${options(from.map(a => [a.id, a.name]), from[0].id)}</select></label>` : `Recorded as a transfer from ${from[0]?.name} to ${S.accountName(x.account)}.`;
    return html`<li class="g-item ${on ? 'g-open' : ''}"><button type="button" class="g-row" data-act="fund" data-id="${x.id}" aria-expanded="${String(on)}"><span class="g-nm">${x.name}</span><b>${round(p.saved)}<small> of ${round(x.target)}</small></b>${chev}<span class="meter"><i class="goal" style="width:${p.pct.toFixed(1)}%"></i></span></button>
      <div class="g-foot"><p>${!more ? 'You made it.' : p.perMonth ? html`<b>${round(p.perMonth)} a month</b> gets you there by ${date(x.date, 'my')}.` : html`<b>${round(p.left)}</b> to go.`}</p>${more && !on ? html`<button type="button" class="quiet" data-act="fund" data-id="${x.id}">Add money</button>` : ''}</div>
      ${on ? html`<form class="g-fund ${opened === x.id ? 'unfold' : ''}" data-goal="${x.id}" novalidate>${!more ? '' : stuck ? html`<p>This goal follows ${S.accountName(x.account)}. Update its balance when you add to it.</p>` : html`<div class="g-picks" role="group" aria-label="Amount to add">${picks.map(n => html`<button type="button" class="pick-one" data-act="fundadd" data-id="${x.id}" data-n="${n}">$${n.toLocaleString('en-CA')}</button>`)}<span class="g-other"><label><span class="sr">Other amount</span><input name="n" type="number" min="0" step="0.01" inputmode="decimal" placeholder="Other"></label><button class="solid">Add</button></span></div><p class="f-err" role="alert" hidden></p><p>${how}</p>`}
        <div class="row">${more && stuck ? html`<button type="button" class="solid" data-act="account" data-id="${x.account}">Update balance</button>` : ''}<button type="button" class="quiet" data-act="goal" data-id="${x.id}">${icon('edit')}Edit goal</button></div></form>` : ''}</li>`;
  }
  const savingFor = () => html`<section class="p-sec"><h2><a href="#/plan/goals">Goals${icon('next')}</a>${S.db.goals.length ? html`<button type="button" class="link h-add" data-act="goal" aria-label="Add a goal">${icon('plus')}Add</button>` : ''}</h2>${S.db.goals.length ? html`<ul>${S.db.goals.slice(0, 3).map(goalRow)}</ul>${S.db.goals.length > 3 ? html`<p><a class="link" href="#/plan/goals">${S.db.goals.length - 3} more</a></p>` : ''}` : html`<p>Name something you’re saving for and see what to set aside each month.</p><button type="button" class="quiet" data-act="goal">${icon('plus')}Add a goal</button>`}</section>`;
  function addTo(id, n) {
    const g = S.db.goals.find(x => x.id === id), e = $(`.g-fund[data-goal="${CSS.escape(id)}"] .f-err`);
    if (!g || !(n >= .005 && n <= 1e8)) { if (e) { e.textContent = n > 1e8 ? 'Enter a smaller amount.' : 'Enter an amount above zero.'; e.hidden = false; } focus('.g-fund input'); return; }
    const at = `.g-row[data-id="${CSS.escape(id)}"]`, sum = Math.round(n * 100) / 100; let undo;
    if (g.account) {
      const from = $('.g-fund select')?.value || payers(g)[0]?.id; if (!from) return;
      const t = { id: S.uid(), date: S.today(), desc: `To ${g.name}`, amount: sum, type: 'transfer', category: '', account: from, to: g.account, notes: '' }; S.db.tx.push(t); undo = () => { S.db.tx = S.db.tx.filter(x => x.id !== t.id); };
    } else { const was = g.saved || 0; g.saved = Math.round((was + sum) * 100) / 100; undo = () => { g.saved = was; }; }
    ui.fund = null; steady(at, () => ctx.commit(`Added ${cash(sum)} to ${g.name}`, () => { undo(); ctx.commit(); })); focus(at);
  }

  /* ---------- what it could become ---------- */
  const recent = k => { const ms = S.months().slice(-7, -1).map(S.monthFigures).filter(f => f.income); return ms.length ? ms.reduce((s, f) => s + f[k], 0) / ms.length : 0; };
  const seedGrow = () => S.db.settings.growth || { initial: Math.round(S.valued().value / 100) * 100 || 10000, monthly: Math.round(recent('invested') / 50) * 50 || 300, rate: 6, years: 20 };
  const seedFire = () => { const w = S.worth(); return S.db.settings.fire || { age: 30, retireAge: 55, savings: Math.max(0, Math.round((w.invested + w.cash) / 100) * 100), income: Math.round(recent('income') * 12 / 100) * 100 || 60000, expenses: Math.round(recent('spent') * 12 / 100) * 100 || 40000, returnRate: 6, swr: 4, inflation: 2.1 }; };
  function ahead() {
    const g = seedGrow(), s = S.grow(g), e = s[s.length - 1], own = S.db.settings.growth || S.db.holdings.length;
    return html`<section class="p-sec"><h2><a href="#/plan/future">Looking ahead${icon('next')}</a></h2><p>${own ? html`${+g.initial ? html`${round(g.initial)} now plus ${round(g.monthly)} a month` : html`${round(g.monthly)} a month`} at ${g.rate}% growth would come to <b>${round(e.balance)}</b> in ${g.years} ${g.years === 1 ? 'year' : 'years'}.` : 'See what a little each month could add up to, and when work becomes optional.'}</p></section>`;
  }

  /* ---------- Plan itself ---------- */
  function home() {
    const b = money(), all = S.months(), can = Object.keys(S.suggested()).length;
    const kept = b.set.length || Object.keys(S.db.budgets).length; // a month from before there were limits still steps
    main.innerHTML = html`<div class="wrap page">${kept ? monthTitle('Plan', date(b.m, 'my'), 'planmonth', b.m > all[0] && S.shiftMonth(b.m, -1), b.m < b.now && S.shiftMonth(b.m, 1)) : html`<div class="p-top"><h1>Plan</h1></div>`}
      <div class="p-grid"><div class="p-main">${kept ? html`<section class="p-hero" id="p-hero" aria-label="Left to spend">${hero(b)}</section>` : html`<section class="p-start"><h2>Set your limits</h2><p>${can ? 'Your last three months are enough to suggest a limit for each category. You can change any of them after.' : 'Pick a category and choose a monthly limit. You will see what is left as you go.'}</p>${can ? html`<button type="button" class="solid" data-act="autobudget">Suggest my limits</button>` : ''}</section>`}
        <section class="panel sheet b-sheet" aria-label="Limits">${limits(b)}</section></div>
      <div class="p-side">${comingUp()}${savingFor()}${ahead()}</div></div></div>`;
    wire();
  }
  function wire() {
    $('#b-set')?.addEventListener('toggle', e => { ui.setOpen = e.target.open; });
    main.querySelectorAll('.g-fund').forEach(f => f.addEventListener('submit', e => { e.preventDefault(); addTo(f.dataset.goal, +f.elements.n?.value); }));
    const f = $('.b-edit'); opened = ''; if (!f) return;
    const cat = f.dataset.cat, was = +f.dataset.has, r = $('[data-dial]', f), box = f.elements.limit; let bounced = false;
    const back = S.holdLimit(cat), from = () => money().live ? '' : `, from ${date(money().now, 'm')}`;
    const value = () => { const v = Math.round((+box.value || 0) * 100) / 100; return v > 0 && v <= MOST ? v : 0; };
    const say = m => { const e = $('.f-err', f); e.textContent = m; e.hidden = !m; if (m) box.setAttribute('aria-invalid', 'true'); else box.removeAttribute('aria-invalid'); };
    /* the bar, the row and the total at the top show a number before it is saved */
    const show = v => {
      const held = S.db.budgets[cat]; if (v) S.db.budgets[cat] = v;
      const b = money(), row = b.rows.find(x => x.cat === cat), btn = $('.b-row', f.parentElement);
      if (row) { btn.className = 'b-row ' + row.state; btn.innerHTML = limitBody(row, b.live); } $('#p-hero') && ($('#p-hero').innerHTML = hero(b));
      if (held == null) delete S.db.budgets[cat]; else S.db.budgets[cat] = held;
    };
    r.addEventListener('pointerdown', () => r.focus({ preventScroll: true }));
    dials(f, () => { bounced = false; say(''); if (was && money().live) show(value() || S.db.budgets[cat]); });
    /* only a finished number is saved: the slider let go, the box left, or Enter */
    const finish = () => {
      const v = value(), kept = S.db.budgets[cat];
      if (!v) {
        bounced = true; say((+box.value > MOST ? 'Enter an amount under $1,000,000.' : 'Enter an amount above zero.') + (kept ? ` Your limit is still ${round(kept)}.` : ''));
        if (kept) { box.value = kept; r.value = Math.min(r.max, kept); paint(r); show(kept); } return;
      }
      if (!was || v === kept) return;
      S.setLimit(cat, v); const stored = S.save(); show(v); if (stored) ctx.toast(`${cat}: ${round(v)} a month${from()}`, () => { back(); ctx.commit(); });
    };
    box.addEventListener('change', finish); r.addEventListener('change', finish);
    f.querySelectorAll('[data-idea]').forEach(b => { b.onclick = () => { box.value = b.dataset.idea; box.dispatchEvent(new Event('input')); box.dispatchEvent(new Event('change')); }; });
    f.addEventListener('submit', e => {
      e.preventDefault(); const v = value();
      if (bounced || !v) { if (!bounced) finish(); bounced = false; box.focus(); return; }
      const quiet = v === S.db.budgets[cat], note = `${cat}: ${round(v)} a month${from()}`; S.setLimit(cat, v); ui.bud = null; steady(`.b-row[data-v="${cat}"]`, () => ctx.commit(quiet ? '' : note, () => { back(); ctx.commit(); })); focus(`.b-row[data-v="${cat}"]`);
    });
  }

  /* ---------- rooms: bills, goals, future ---------- */
  function bills() {
    const all = S.recurring(), now = S.today(), hidden = S.db.notBills.length, add = html`<button type="button" class="quiet" data-act="bill">${icon('plus')}Add a bill</button>`;
    const shown = hidden ? html`<p class="u-hidden">${hidden} ${hidden === 1 ? 'payment is' : 'payments are'} marked as not a bill. <button type="button" class="link" data-act="unhide">Bring ${hidden === 1 ? 'it' : 'them'} back</button></p>` : '';
    if (!all.length) { main.innerHTML = html`<div class="wrap page">${back('Bills')}<section class="panel blank"><h2>Know what’s coming</h2><p>Add rent, your phone or anything that repeats. Payments that show up three times in your activity are added for you.</p><button type="button" class="solid" data-act="bill">Add a bill</button></section>${shown}</div>`; return; }
    const c = cover(), out = all.filter(b => b.type === 'expense'), month = out.reduce((s, b) => s + S.monthlyCost(b), 0), late = all.filter(b => b.next < now), rest = all.filter(b => !late.includes(b));
    const sets = [['Late', late], [c.pay ? `Before payday on ${date(c.until)}` : 'Next two weeks', rest.filter(b => b.next < c.until)], [c.pay ? 'Payday and after' : 'Later', rest.filter(b => b.next >= c.until)]].filter(x => x[1].length);
    main.innerHTML = html`<div class="wrap page">${back('Bills', add)}<p class="p-cover">${covered(c)}</p>${justPaid()}
      <div class="u-grid"><section class="panel sheet" aria-label="Every bill">${sets.map(([n, l]) => { const due = l.filter(b => b.type === 'expense').reduce((s, b) => s + b.amount * (n === 'Late' ? c.due.filter(x => x.id === b.id && x.next < now).length : times(b.id) || 1), 0); return html`<h2 class="d-month"><span>${n}</span><span>${due ? `${cash(due)} in bills` : ''}</span></h2><ul>${l.map(billRow)}</ul>`; })}</section>
      <div class="u-side">${calendar()}<p class="u-total"><b>${round(month)}</b> a month in regular bills, or ${round(month * 12)} a year.</p>${shown}</div></div></div>`;
    opened = '';
  }
  function calendar() {
    const now = S.today(), m = (ui.cal ||= S.monthOf(S.recurring().find(b => b.type === 'expense')?.next || now)), cal = S.billCalendar(m), first = S.day(m + '-01').getDay(), cells = [...Array(first).fill(0), ...Array.from({ length: S.daysIn(m) }, (_, i) => i + 1)], on = ui.calday && ui.calday.startsWith(m) ? ui.calday : '', due = cal.filter(x => x.type === 'expense' && !x.paid).reduce((s, x) => s + x.amount, 0), day = cal.filter(x => x.d === on), when = m === S.monthOf(now) ? 'this month' : `in ${date(m + '-01', 'm')}`;
    return html`<section class="k-cal" aria-label="Calendar"><div class="k-head"><h2>${date(m, 'my')}</h2><span class="m-steps"><button type="button" class="icon m-prev" data-act="cal" data-v="${S.shiftMonth(m, -1)}" aria-label="Previous month">${icon('back')}</button><button type="button" class="icon m-next" data-act="cal" data-v="${S.shiftMonth(m, 1)}" aria-label="Next month" ${m >= S.shiftMonth(S.monthOf(now), 11) ? raw('disabled') : ''}>${icon('next')}</button></span></div>
      <div class="k-grid">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => html`<span class="k-dow" aria-hidden="true">${d}</span>`)}${cells.map(n => { if (!n) return html`<span></span>`; const d = `${m}-${String(n).padStart(2, '0')}`, l = cal.filter(x => x.d === d), cls = `k-day ${d === now ? 'now' : ''}`; return l.length ? html`<button type="button" class="${cls}" data-act="calday" data-v="${on === d ? '' : d}" aria-pressed="${String(on === d)}" aria-label="${date(d)}: ${l.map(x => `${x.desc} ${cash(x.amount)}${x.paid ? ', done' : ''}`).join('; ')}">${n}<span class="k-dots">${l.slice(0, 3).map(x => html`<i class="${x.type === 'income' ? 'in' : ''} ${x.paid ? 'done' : ''}"></i>`)}</span></button>` : html`<span class="${cls}">${n}</span>`; })}</div>
      ${day.length ? html`<ul class="k-list" aria-live="polite">${day.map(x => html`<li><span>${x.desc}<small>${x.paid ? x.d > now ? 'Set for this day' : 'Done' : 'To come'}</small></span><b class="${x.type === 'income' ? 'up' : ''}">${x.type === 'income' ? '+' : ''}${cash(x.amount)}</b></li>`)}</ul>` : html`<p class="k-say">${due ? `${cash(due)} still to pay ${when}.` : m < S.monthOf(now) ? 'Tap a day to see what was paid.' : `Nothing left to pay ${when}.`}</p>`}</section>`;
  }
  function goals() {
    const add = html`<button type="button" class="quiet" data-act="goal">${icon('plus')}Add a goal</button>`;
    if (!S.db.goals.length) { main.innerHTML = html`<div class="wrap page">${back('Goals')}<section class="panel blank"><h2>What are you saving for?</h2><p>Name it, add what it costs, and you’ll see how much to set aside each month.</p><button type="button" class="solid" data-act="goal">Add a goal</button></section></div>`; return; }
    const p = S.db.goals.map(S.goalPlan), need = p.reduce((s, x) => s + (x.perMonth || 0), 0), by_ = new Map(), saved = (p.forEach((x, i) => { const a = S.db.goals[i].account || i; by_.set(a, Math.max(by_.get(a) || 0, x.saved)); }), [...by_.values()].reduce((s, x) => s + x, 0)); // two goals can follow one account: its money is there once
    main.innerHTML = html`<div class="wrap page p-narrow">${back('Goals', add)}<p class="p-cover"><b>${round(saved)}</b> saved so far.${need ? html` Setting aside <b>${round(need)} a month</b> keeps ${S.db.goals.length === 1 ? 'it' : 'everything'} on time.` : ''}</p><section class="panel sheet g-sheet"><ul>${S.db.goals.map(goalRow)}</ul></section></div>`;
    wire();
  }
  function future() {
    const work = ui.ahead === 'work', up = (v, n) => Math.max(n, Math.ceil(v * 2 / n) * n), g = seedGrow(), r = seedFire(), small = matchMedia('(max-width:760px)').matches;
    main.innerHTML = html`<div class="wrap page">${back('Looking ahead', pills('ahead', [['', 'Investing'], ['work', 'Stopping work']], work ? 'work' : '', 'What to look at'))}
      <div class="f-grid"><section class="f-out" aria-live="polite"><p class="p-figure" id="f-fig"></p><p class="p-say" id="f-say"></p>${work ? '' : html`<div class="legend"><span><i class="ln" style="background:var(--action)"></i>Balance</span><span><i class="ln dots"></i>What you put in</span></div>`}<div id="f-chart"></div></section>
      <form class="panel sheet f-in" id="f-form" aria-label="Your numbers">${work ? html`${dial('age', 'Your age', r.age, { min: 16, max: 80, hi: 100 })}${dial('retireAge', 'Age you want to stop', r.retireAge, { min: 20, max: 80, hi: 100 })}${dial('savings', 'Saved so far', r.savings, { max: up(r.savings, 100000), step: 1000, pre: '$', hi: 1e8 })}${dial('income', 'Yearly take-home', r.income, { max: up(r.income, 100000), step: 1000, pre: '$', hi: 1e8 })}${dial('expenses', 'Yearly spending', r.expenses, { max: up(r.expenses, 100000), step: 1000, pre: '$', hi: 1e8 })}<details><summary>Change the assumptions${glyph(DOWN)}</summary>${dial('returnRate', 'Yearly return', r.returnRate, { max: 12, step: .25, post: '%', hi: 20 })}${dial('inflation', 'Inflation', r.inflation, { max: 8, step: .1, post: '%', hi: 15 })}${dial('swr', 'Yearly withdrawal', r.swr, { min: 1, max: 8, step: .1, post: '%', hi: 15 })}</details>`
        : html`${dial('initial', 'Starting with', g.initial, { max: up(g.initial, 50000), step: 500, pre: '$', hi: 1e8 })}${dial('monthly', 'Adding each month', g.monthly, { max: up(g.monthly, 2000), step: 25, pre: '$', hi: 1e7 })}${dial('years', 'For', g.years, { min: 1, max: 50, post: 'years', hi: 60 })}${dial('rate', 'Growing each year', g.rate, { max: 12, step: .25, post: '%', hi: 20 })}`}</form>
      ${work ? html`<section class="f-more"><h2>Other lifestyles</h2><table class="plain"><thead><tr><th>Lifestyle</th><th class="n">A year</th><th class="n">You need</th><th class="n">Age</th></tr></thead><tbody id="f-rows"></tbody></table><p class="hint">In today's dollars. The shaded band is a return two points lower or higher. This is arithmetic, not advice.</p></section>` : ''}</div></div>`;
    const f = $('#f-form'), within = (k, v) => { const n = f.elements[k]; return Math.min(+n.max || Infinity, Math.max(+n.min || 0, Number(v) || 0)); }, vals = () => Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, within(k, v)])), fresh = () => { const o = $('#f-chart'), n = o.cloneNode(false); o.replaceWith(n); return n; }, tall = small ? 210 : 340;
    const grow = () => { const v = vals(); v.years = Math.max(1, Math.min(60, Math.round(v.years))); S.db.settings.growth = v; S.save(); const s = S.grow(v), e = s[s.length - 1];
      $('#f-fig').textContent = round(e.balance); $('#f-say').textContent = `in ${v.years} ${v.years === 1 ? 'year' : 'years'}. You put in ${round(e.paid)}, and growth adds ${round(e.balance - e.paid)}.`;
      line(fresh(), { series: [{ name: 'Balance', color: 'var(--action)', area: true, points: s.map(p => [p.year, p.balance]) }, { name: 'What you put in', color: 'var(--ink2)', dash: true, points: s.map(p => [p.year, p.paid]) }], height: tall, zero: true, xFmt: x => x ? 'Year ' + x : 'Now', tipX: x => x ? 'Year ' + x : 'Now', vFmt: round, label: 'Projected balance by year' }); };
    const stop = () => { const v = vals(); v.swr = Math.max(.5, v.swr); S.db.settings.fire = v; S.save(); const p = S.fire(v), N = Math.min(60, Math.max(v.retireAge - v.age, p.years ?? 40) + 5), xs = Array.from({ length: Math.max(3, N + 1) }, (_, i) => v.age + i), cut = a => a.slice(0, xs.length);
      if (p.years != null && v.age + p.years > 100) p.years = null; // beyond a working life
      $('#f-fig').textContent = p.years == null ? 'Not at this pace' : p.years === 0 ? 'Already there' : `At ${v.age + p.years}`;
      $('#f-say').textContent = p.years == null ? `You would not reach ${round(p.target)} by ${Math.min(100, v.age + 60)}. Spending less moves it most.` : p.years === 0 ? `You have the ${round(p.target)} this lifestyle needs.` : `you would have the ${round(p.target)} you need. ${p.needed > p.adds / 12 + 1 ? `Stopping at ${v.retireAge} takes ${round(p.needed)} a month, and you put away ${round(p.adds / 12)}.` : `That is on or ahead of your plan to stop at ${v.retireAge}.`}`;
      line(fresh(), { series: [{ name: 'Your savings', color: col('kept'), points: xs.map((x, i) => [x, p.mid[i]]) }], band: { lo: cut(p.low), hi: cut(p.high), color: col('kept') }, refs: [{ y: p.target, label: 'Needed: ' + round(p.target) }], height: tall, zero: true, xFmt: x => 'Age ' + x, tipX: x => 'Age ' + x, vFmt: round, label: 'Savings by age compared with the amount needed' });
      $('#f-rows').innerHTML = html`${p.kinds.map(k => html`<tr><td>${k.name}</td><td class="n">${round(k.spend)}</td><td class="n">${round(k.target)}</td><td class="n">${k.years == null || v.age + k.years > 100 ? 'Past ' + Math.min(100, v.age + 60) : v.age + k.years}</td></tr>`)}`; };
    const run = work ? stop : grow; f.addEventListener('submit', e => e.preventDefault()); dials(f, run); run();
    f.querySelectorAll('input[type=number]').forEach(n => n.addEventListener('change', () => { n.value = within(n.name, n.value); n.dispatchEvent(new Event('input')); }));
  }

  /* ---------- actions ---------- */
  function auto() {
    const add = S.suggested(), n = Object.keys(add).length; if (!n) return; const back = Object.keys(add).map(S.holdLimit); Object.entries(add).forEach(([c, v]) => S.setLimit(c, v)); ui.bud = null;
    ctx.commit(`Set ${n} ${n === 1 ? 'limit' : 'limits'} from your last three months`, () => { back.forEach(put => put()); ctx.commit(); });
  }
  /* saved in one tap, at the usual amount. "Different amount" opens the full form */
  function paid(id, onDue) {
    if (performance.now() - paidAt < 800) return; // the list has just moved: a second tap would pay whatever slid under the finger
    const x = S.recurring().find(r => r.id === id); if (!x) return; const now = S.today(), bill = x.manual && S.db.bills.find(b => b.id === id), inn = x.type === 'income';
    const was = bill && { next: bill.next, day: bill.day, dayFor: bill.dayFor };
    const t = { id: S.uid(), date: onDue ? x.next : now, due: x.next, desc: x.desc, amount: x.amount, type: x.type, category: x.category, account: S.db.accounts.some(a => a.id === x.account) ? x.account : S.db.accounts[0].id, notes: '' };
    S.db.tx.push(t); if (bill) S.settle(bill); ui.bill = null; paidAt = performance.now();
    const did = t.date > now ? `set for ${date(t.date)}` : inn ? 'received' : 'paid';
    (ui.justPaid ||= []).push({ tx: t.id, bill: id, desc: x.desc, amount: x.amount, did, was });
    steady($('#p-bills h2') ? '#p-bills h2' : '.u-grid', () => ctx.commit(`${x.desc} ${did}, ${cash(x.amount)}`, () => unpay(t.id))); focus(`.u-row[data-v="${CSS.escape(id)}"]`);
  }
  function was(id) {
    const x = S.recurring().find(r => r.id === id), t = x && S.askedOf(x); if (!t) return; const had = structuredClone(S.db.bills); S.paidWith(id, t.id); ui.bill = null; paidAt = performance.now();
    steady($('#p-bills h2') ? '#p-bills h2' : '.u-grid', () => ctx.commit(`${x.desc} marked ${x.type === 'income' ? 'received' : 'paid'}`, () => { S.db.bills = had; ctx.commit(); })); focus(`.u-row[data-v="${CSS.escape(id)}"]`);
  }
  function skip(id) {
    if (performance.now() - paidAt < 800) return;
    const x = S.recurring().find(r => r.id === id); if (!x) return; const back = S.skip(x); ui.bill = null; paidAt = performance.now();
    steady($('#p-bills h2') ? '#p-bills h2' : '.u-grid', () => ctx.commit(`Skipped ${x.desc} for ${date(x.next)}`, () => { back(); ctx.commit(); })); focus(`.u-row[data-v="${CSS.escape(id)}"]`);
  }
  function unpay(tx) {
    const p = ui.justPaid?.find(x => x.tx === tx); if (!p) return;
    const bill = p.was && S.db.bills.find(b => b.id === p.bill); if (bill) Object.assign(bill, p.was);
    S.db.tx = S.db.tx.filter(t => t.id !== tx); ui.justPaid = ui.justPaid.filter(x => x !== p); const y = scrollY; ctx.commit(); scrollTo(0, y);
  }
  /* what was marked paid since the app was opened. The newest payment of each bill can be taken back */
  function justPaid() {
    const list = (ui.justPaid || []).filter((p, i, all) => S.db.tx.some(t => t.id === p.tx) && !all.slice(i + 1).some(q => q.bill === p.bill && S.db.tx.some(t => t.id === q.tx)));
    return list.length ? html`<ul class="u-done" aria-label="Just marked">${list.slice(-4).map(p => html`<li><span>${p.desc} ${p.did}, ${cash(p.amount)}</span><button type="button" class="link" data-act="unpay" data-v="${p.tx}" aria-label="Undo ${p.desc}">Undo</button></li>`)}</ul>` : '';
  }
  function fund(id) {
    ui.fund = opened = ui.fund === id ? '' : id; const at = `.g-row[data-id="${CSS.escape(id)}"]`; steady(at, () => fold(main, ctx.keep)); focus(at); if (ui.fund) fit('.g-open');
  }
  const act = {
    planmonth: b => { const s = b.classList.contains('m-prev') ? '.m-prev' : '.m-next'; ui.planMonth = b.dataset.v; ui.bud = null; ctx.keep(); const to = $(s)?.disabled ? $('.m-steps .icon:not(:disabled)') : $(s); to?.focus({ preventScroll: true }); },
    budget: b => { const c = b.dataset.v; ui.bud = opened = ui.bud === c ? '' : c; if (SET.includes(c) && ui.bud) ui.setOpen = true; if (!/^#\/plan\/?$/.test(location.hash)) { location.hash = '#/plan'; return; } const at = `.b-row[data-v="${c}"]`, near = $(at); steady(at, () => fold(main, ctx.keep)); if (near) { focus(at); if (ui.bud) fit('.b-open'); } else if (ui.bud) { $(at)?.scrollIntoView({ block: 'center' }); focus(at); } else focus(`[data-act=budget][data-v="${c}"]`); },
    nolimit: b => { const c = b.dataset.v, back = S.holdLimit(c), note = `${c} limit removed${money().live ? '' : ` from ${date(money().now, 'm')}`}`; S.setLimit(c, 0); ui.bud = null; const y = scrollY; ctx.commit(note, () => { back(); ctx.commit(); }); scrollTo(0, y); focus(`[data-act=budget][data-v="${c}"]`); },
    autobudget: auto, fund: b => fund(b.dataset.id), fundadd: b => addTo(b.dataset.id, +b.dataset.n),
    billopen: b => { const id = b.dataset.v; ui.bill = opened = ui.bill === id ? '' : id; const at = `.u-row[data-v="${CSS.escape(id)}"]`; steady(at, () => fold(main, ctx.keep)); focus(at); if (ui.bill) fit('.u-open'); },
    billsame: b => { const x = S.recurring().find(o => o.id === b.dataset.v); if (!x?.maybe) return; const had = structuredClone(S.db.bills); S.joinBill(x.maybe.id, x.key); ui.bill = null; ctx.commit(`${x.desc} is your ${x.maybe.desc}`, () => { S.db.bills = had; ctx.commit(); }); focus(`.u-row[data-v="${CSS.escape(x.maybe.id)}"]`); },
    billnow: b => { const x = S.db.bills.find(o => o.id === b.dataset.v), to = S.recurring().find(o => o.id === b.dataset.v)?.now, was_ = x?.amount; if (!x || !to) return; x.amount = to; ctx.commit(`${x.desc} is now ${cash(to)}`, () => { x.amount = was_; ctx.commit(); }); focus(`.u-row[data-v="${CSS.escape(x.id)}"]`); },
    billpaid: b => paid(b.dataset.v, b.dataset.on === 'due'), billskip: b => skip(b.dataset.v), billwas: b => was(b.dataset.v), unpay: b => unpay(b.dataset.v),
    unhide: () => { const was = S.db.notBills; S.db.notBills = []; ctx.commit('Back in your bills', () => { S.db.notBills = was; ctx.commit(); }); },
    cal: b => { const s = b.classList.contains('m-prev') ? '.m-prev' : '.m-next'; ui.cal = b.dataset.v; ui.calday = ''; ctx.keep(); focus(`.k-head ${s}`); },
    calday: b => { const d = b.dataset.v || ui.calday; ui.calday = b.dataset.v; ctx.keep(); focus(`.k-day[data-v="${ui.calday ? '' : d}"]`); },
    ahead: b => { ui.ahead = b.dataset.v; ctx.keep(); }
  };
  return { view: a => held(main, { bills, goals, future }[a] || home), act };
}
