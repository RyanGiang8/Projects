/* Get started: a checklist that ticks itself off, plus a short setup for people starting from zero. */
import * as S from './store.js';
import { html, raw, $, cash, round, signed, date, dialog, visit, icon, options, badge, APP, inApp, safariTab, onMac } from './ui.js';
import { flow } from './charts.js';
import { REGIONS } from './region.js';

export function steps() {
  const mine = !S.db.sample, tx = S.db.tx.filter(t => t.type !== 'adjust');
  return [
    { id: 'accounts', name: 'Add your accounts', done: mine && (S.db.accounts.length > 1 || S.db.accounts.some(a => a.opening || S.balance(a))) },
    { id: 'spending', name: 'Bring in your spending', done: mine && tx.length > 0 },
    { id: 'budgets', name: 'Set your limits', done: mine && Object.keys(S.db.budgets).length > 0 },
    { id: 'plan', name: 'Add your bills', done: mine && (S.db.bills.length > 0 || S.recurring().length > 0) },
    { id: 'invest', name: 'Follow your investments', optional: true, done: mine && (S.db.holdings.length > 0 || S.db.watch.length > 0) }
  ];
}
/* nothing of your own in here yet: the short setup may fill it without replacing anything */
export const untouched = () => !S.db.sample && !['tx', 'bills', 'goals', 'holdings', 'watch'].some(k => S.db[k].length) && !Object.keys(S.db.budgets).length && S.db.accounts.length < 2 && !S.db.accounts.some(a => a.opening);
/* shown on Home until the basics are in place */
export function nudge() {
  const l = steps(), need = l.filter(s => !s.optional), n = need.filter(s => s.done).length, next = need.find(s => !s.done);
  if (S.db.sample || S.db.settings.hideStart || !next || untouched()) return '';
  return html`<div class="wrap"><section class="panel nudge-start"><span class="pips" aria-hidden="true">${need.map((_, i) => html`<i class="${i < n ? 'on' : ''}"></i>`)}</span><p><b>${n} of ${need.length} set up.</b> Next: ${next.name.toLowerCase()}.</p><a class="solid" href="#/start">Continue</a><button type="button" class="icon" data-act="hidestart" aria-label="Hide setup">${icon('close')}</button></section></div>`;
}

/* where numbers are typed decides where they are kept, so it is said before the first one */
const theirs = inApp === 'another app' ? 'another app’s' : inApp + '’s';
const keepNote = () => inApp ? html`<div class="keep-note"><p><b>You’re in ${theirs} browser.</b> Numbers you add here stay in here. Open the link in Safari or Chrome first to keep them.</p><button type="button" class="quiet" data-act="copylink">Copy the link</button></div>` : safariTab ? html`<div class="keep-note"><p><b>Put ${APP} ${onMac ? 'in your Dock' : 'on your Home Screen'} before you type anything.</b> ${onMac ? 'Open the File menu and choose Add to Dock,' : 'Tap Share, then Add to Home Screen,'} and open it there. In Safari, your numbers can be cleared after about a week away.</p></div>` : '';

export default function (ctx) {
  const { ui, main } = ctx;
  const body = {
    accounts: () => html`<p>Add each bank account and card you use, with today’s balance. For a card or loan, enter what you owe. You never enter a password, and nothing connects to your bank.</p><ul class="lines">${S.db.accounts.map(a => html`<li><button type="button" data-act="account" data-id="${a.id}"><span>${a.name}</span><b>${cash(S.balance(a))}</b></button></li>`)}</ul><button type="button" class="solid" data-act="account">Add an account</button>`,
    spending: () => html`<div class="ways2"><div><h3>From your bank, all at once</h3><ol><li>Download a statement or a CSV from your bank, or take a screenshot of your bank’s app. A photo of a receipt works too.</li><li>Upload it here. Files are read on this device and never leave it.</li><li>Look over every line before it’s added.</li></ol><button type="button" class="solid" data-act="import">Upload a file</button></div>
      <div><h3>One at a time, as you spend</h3><p>Type it the way you’d say it. Try one:</p><label class="typed"><span class="sr">Try typing a purchase</span><input id="try" autocomplete="off" placeholder="farm boy 82.10 yesterday"></label><p id="try-out" class="try-out" aria-live="polite">The amount, date and category get filled in for you.</p></div></div>`,
    budgets: () => html`<p>A limit is what you want to spend in a category each month. Once you have some history, limits can be suggested from what you usually spend.</p><div class="row">${Object.keys(S.suggested()).length ? html`<button type="button" class="solid" data-act="autobudget">Suggest my limits</button>` : ''}<a class="quiet" href="#/plan">Set them myself</a></div>`,
    plan: () => html`<p>Bills show up on a calendar so you know what’s due before payday. Add a goal too if you’re saving for something.</p><div class="row"><button type="button" class="solid" data-act="bill">Add a bill</button><button type="button" class="quiet" data-act="goal">Add a goal</button></div>`,
    invest: () => html`<p>Search for a stock, fund or coin and enter what you paid. Prices, dividends and news follow on their own. If you don’t invest yet, skip this.</p><div class="row"><button type="button" class="solid" data-act="holding">Add a holding</button><button type="button" class="quiet" data-act="watch">Just watch one</button></div>`
  };
  /* the four questions setup() asks, in its order */
  const ASKS = [['What you have today', 'Your bank accounts, cards and loans.'], ['When you get paid', 'What lands in your account, and how often.'], ['What you pay every month', 'Rent, phone, internet and the like.'], ['What you’d like to spend', 'A monthly limit for the things you want to watch.']];
  const HOW = () => { const mouse = matchMedia('(hover:hover)').matches; return [
    ['Read the money flow', `On Home, your pay starts on the left and splits into everywhere it went. The more threads, the more money. ${mouse ? 'Point at a category to compare it with last month, or click it to see the transactions.' : innerWidth < 560 ? 'Tap a group to see what’s in it.' : 'Tap a category to see the transactions.'}`],
    ['Fix a category once', `In Activity, ${mouse ? 'click' : 'tap'} a transaction and change its category. The next one from the same place is sorted the same way.`],
    ['Check if you can afford it', 'Plan shows what’s left for everyday spending and how much that is per day until the month ends.'],
    ['Follow the market', `On Invest, Research and News, the board along the top shows real prices. Pause it with the button, drag it, or ${mouse ? 'click' : 'tap'} a name to see its chart and news.`],
    ['Keep your data safe', 'Everything is stored in this browser only. Download a backup from Settings now and then, and before you clear your browser or change computers.']
  ]; };
  function view() {
    const l = steps(), open = ui.step ?? (l.find(s => !s.done) || l[0]).id, n = l.filter(s => s.done).length;
    const sample = S.db.sample, zero = untouched();
    const [title, lede] = sample ? ['Make it yours', 'The numbers you see now are samples. Answer four short questions and your own replace them.'] : zero ? ['Get started', 'Answer four short questions to fill in the basics, or take the steps below one at a time.'] : n === l.length ? ['You are all set', 'Come back here any time you want a reminder of how something works.'] : ['Get started', 'Do these in order, or skip around. Each one ticks itself off.'];
    main.innerHTML = html`<div class="wrap page start"><div class="start-top"><h1>${title}</h1><p class="lede">${lede}</p>
      ${sample || zero ? html`<div class="row"><button type="button" class="solid large" data-act="setup">${sample ? 'Use my own numbers' : 'Answer the questions'}</button>${sample ? html`<a class="quiet large" href="#/overview">Keep looking around</a>` : ''}</div>` : ''}</div>
      <div class="startgrid">${sample ? html`<section class="ahead"><h2>The four questions</h2><ol>${ASKS.map(([q, d], i) => html`<li><span class="no">${i + 1}</span><div><h3>${q}</h3><p>${d}</p></div></li>`)}</ol></section>`
      : html`<ol class="steps panel">${l.map((s, i) => html`<li class="${s.done ? 'done' : ''}"><details ${s.id === open ? raw('open') : ''} data-step="${s.id}"><summary><span class="no">${s.done ? icon('check') : i + 1}</span><span>${s.name}${s.optional ? html`<small>Optional</small>` : ''}</span></summary><div class="step-body">${body[s.id]()}</div></details></li>`)}</ol>`}
      <section class="how"><div class="v-head"><h2>How it works</h2><button type="button" class="link" data-act="intro">Show the intro</button></div>${HOW().map(([t, d]) => html`<div><h3>${t}</h3><p>${d}</p></div>`)}</section></div></div>`;
    main.querySelectorAll('[data-step]').forEach(d => d.addEventListener('toggle', () => { if (d.open) { ui.step = d.dataset.step; main.querySelectorAll('[data-step]').forEach(o => { if (o !== d) o.open = false; }); } }));
    $('#try')?.addEventListener('input', e => {
      const p = S.parseEntry(e.target.value), o = $('#try-out');
      if (!e.target.value.trim()) { o.textContent = 'The amount, date and category get filled in for you.'; return; }
      o.innerHTML = html`<b>${p.desc || 'No name yet'}</b><span>${p.amount == null ? 'No amount yet' : p.type === 'income' ? signed(p.amount) : cash(p.amount)}</span><span>${date(p.date)}</span><span>${p.category}</span>${p.amount ? html`<button type="button" class="link" data-act="addtry">Add it</button>` : ''}`;
    });
  }

  function setup() {
    if (!S.db.sample && !untouched()) { visit('#/start'); return; } // never over real numbers
    let at = 0; const LAST = 3, money = (n, l, hint) => html`<label class="field"><span>${l}</span><input name="${n}" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00">${hint ? html`<small>${hint}</small>` : ''}</label>`, bill = (i, name) => html`<div class="billrow"><input name="b${i}" value="${name}" maxlength="60" aria-label="Bill name" placeholder="Another bill"><input name="a${i}" type="number" min="0" step="0.01" inputmode="decimal" placeholder="$ a month" aria-label="${name || 'Bill'} amount"><input name="n${i}" type="date" value="${S.addMonths(S.monthOf(S.today()) + '-01', 1)}" aria-label="${name || 'Bill'} next due"></div>`;
    dialog({
      title: 'Your numbers', wide: true, action: 'Next',
      body: html`<div class="pips" aria-hidden="true">${[0, 1, 2, 3].map(() => raw('<i></i>'))}</div>
        <section data-pane><h3>What do you have today?</h3><p>Leave anything that doesn’t apply blank.</p>${keepNote()}<div class="two">${money('main', S.region() === 'us' ? 'Checking' : 'Chequing')}${money('save', 'Savings')}${money('card', 'Owed on credit cards')}${money('loan', 'Owed on loans')}</div><label class="field"><span>Where your money is</span><select name="region">${options(Object.entries(REGIONS), S.region())}</select><small>Sets your currency, accounts and news.</small></label></section>
        <section data-pane hidden><h3>When do you get paid?</h3><p>Use what lands in your account after tax.</p><div class="two">${money('pay', 'Each pay')}<label class="field wide-s"><span>How often</span><select name="every">${options(S.HOW_OFTEN.slice(0, 4), 'biweekly')}</select></label><label class="field" data-for="pair" hidden><span>On the</span><select name="pair">${options(S.dayPairs(), 'twice:1-15')}</select></label><label class="field"><span>Next payday</span><input type="date" name="payday" value="${S.addDays(S.today(), 7)}" min="${S.today()}"></label></div></section>
        <section data-pane hidden><h3>What do you pay every month?</h3><p>Rent, phone, internet. The date is when it’s next due.</p>${['Rent', 'Phone', 'Internet', ''].map((n, i) => bill(i, n))}</section>
        <section data-pane hidden><h3>What would you like to spend?</h3><p id="room"></p><div class="two">${money('l-Groceries', 'Groceries')}${money('l-Food & Dining', 'Food & Dining')}${money('l-Transportation', 'Transportation')}${money('l-Shopping', 'Shopping')}</div><p>A guess is fine. You can change these any time in Plan.</p></section>
        <button type="button" class="quiet" data-back hidden>Back</button>`,
      ready: (f, { steps }) => {
        const panes = [...f.querySelectorAll('[data-pane]')], pips = [...f.querySelectorAll('.pips i')], next = f.querySelector('footer .solid');
        const show = n => { at = n; panes.forEach((p, i) => { p.hidden = i !== at; }); pips.forEach((p, i) => p.classList.toggle('on', i <= at)); next.textContent = at === LAST ? 'Finish' : 'Next'; $('[data-back]', f).hidden = !at;
          if (at === LAST) { const v = Object.fromEntries(new FormData(f)), pay = S.monthlyCost({ amount: +v.pay || 0, every: v.every === 'twice' ? v.pair : v.every }), out = [0, 1, 2, 3].reduce((s, i) => s + (+v['a' + i] || 0), 0); $('#room', f).textContent = pay ? pay > out ? `Your pay is about ${round(pay)} a month. After those bills, ${round(pay - out)} is left to split up.` : `Your pay is about ${round(pay)} a month, and those bills come to ${round(out)}.` : 'Set a monthly limit for the ones you want to watch.'; }
          // on a phone the keyboard would hide the question, and a screen reader should hear it before its first box
          const h = panes[at].querySelector('h3'); h.tabIndex = -1; h.setAttribute('aria-label', `${h.textContent}, ${at + 1} of ${panes.length}`); h.focus({ preventScroll: true }); };
        f.elements.every.addEventListener('change', e => { const two = e.target.value === 'twice'; $('[data-for=pair]', f).hidden = !two; f.elements.payday.closest('label').hidden = two; });
        f.querySelector('footer').prepend($('[data-back]', f)); f.go = steps(show); $('[data-back]', f).onclick = () => f.go(at - 1); show(0);
      },
      onSubmit: (v, f) => {
        if (v.every === 'twice') { v.every = v.pair; v.payday = S.firstOf(v.pair); }
        const wrong = [...f.querySelectorAll('[data-pane]')[at].querySelectorAll('input[type=number]')].find(i => i.validity.badInput || +i.value < 0);
        if (wrong) return ['Amounts can\u2019t be negative. Enter what you have or owe as a plain number.', wrong.name];
        if (at === 1 && +v.pay > 0 && !v.payday) return ['Pick your next payday, or clear the pay amount.', 'payday'];
        if (at === 2) for (let i = 0; i < 4; i++) if (+v['a' + i] > 0 && !v['n' + i]) return [`Add the next due date for ${v['b' + i].trim() || 'this bill'}, or clear its amount.`, 'n' + i];
        if (at < LAST) { f.go(at + 1); return ''; }
        if (!Object.keys(v).some(k => /^(main|save|card|loan|pay|a\d|l-.+)$/.test(k) && +v[k] > 0)) v.empty = true; // nothing typed is a clean start, not a mistake
        const old = S.db, was = S.region(), d = S.blank(v.region, v.region === 'us' ? 'USD' : v.region === 'ca' ? 'CAD' : S.home()), n = k => Math.round((+v[k] || 0) * 100) / 100; d.settings.theme = old.settings.theme;
        d.accounts[0].opening = n('main'); if (n('save')) d.accounts.push({ id: 'save', name: 'Savings', kind: 'cash', opening: n('save') }); if (n('card')) d.accounts.push({ id: 'card', name: 'Credit card', kind: 'debt', opening: -n('card') }); if (n('loan')) d.accounts.push({ id: 'loan', name: 'Loan', kind: 'debt', opening: -n('loan') });
        if (n('pay') && v.payday) d.bills.push({ id: S.uid(), type: 'income', desc: 'Pay', amount: n('pay'), every: v.every, next: S.upcoming(v.payday, v.every), category: 'Salary', account: 'main' });
        for (let i = 0; i < 4; i++) if (n('a' + i) && v['n' + i]) { const desc = v['b' + i].trim() || 'Bill'; d.bills.push({ id: S.uid(), type: 'expense', desc, amount: n('a' + i), every: 'monthly', next: S.upcoming(v['n' + i], 'monthly'), category: S.guessCategory(desc), account: 'main' }); }
        for (const k in v) if (k.startsWith('l-') && n(k)) d.budgets[k.slice(2)] = n(k);
        const added = S.carry(S.joined(old), d), said = `${v.empty ? 'Ready for your first entry' : 'Your numbers are in'}${added ? `, with the ${added === 1 ? 'one entry' : added + ' entries'} you added` : ''}`, kept = S.replaceAll(d); ui.month = ui.when = ui.sel = null; ui.year = ''; ui.step = null; ctx.banner(); if (v.region !== was) ctx.moved();
        const to = v.empty ? '#/start' : '#/overview'; if (location.hash === to) ctx.commit(kept && said, undo); else { visit(to); if (kept) ctx.toast(said, undo); } // their own first picture, or the steps when nothing was typed
        function undo() { S.replaceAll(old); if (v.region !== was) ctx.moved(); ui.when = ui.month = null; ui.year = ''; ctx.banner(); ctx.commit(); }
      }
    });
  }
  /* ---------- the introduction: what this is, shown with the app's own pieces ---------- */
  const PICTURE = { sources: [['Salary', 4280]], dests: [['Housing', 1725, 'home'], ['Groceries', 460, 'living'], ['Investing', 500, 'invested'], ['Left over', 1595, 'kept']] };
  function intro() {
    const own = !S.db.sample && !untouched(), panel = (title, says, art, cls = '') => html`<section class="in-p ${cls}"><div class="in-art" inert aria-hidden="true">${art}</div><div class="in-say"><h3>${title}</h3><p>${says}</p></div></section>`;
    dialog({
      title: `Welcome to ${APP}`, cls: 'intro',
      body: html`<div class="in-row">
        ${panel('See where your money goes', 'Each month as one picture, from what came in to where it went.', raw('<div class="flow" id="in-flow"></div>'), 'in-first')}
        ${panel('Add what you spend', 'Type a purchase, or upload a bank statement, a photo or a screenshot. You check every line before it’s added.', html`<div class="quiet scan">${icon('upload')}<span>Upload a receipt or statement<small>A photo, screenshot, PDF or CSV</small></span>${icon('next')}</div><div class="in-type">farm boy 82.10 yesterday</div><div class="t-row">${badge('Groceries', S.groupOf('Groceries'))}<span class="t-d">Farm Boy<small>Groceries</small></span><b>${cash(82.1)}</b></div>`)}
        ${panel('Plan ahead and invest', 'Set limits, bills and goals, and see what’s left for each day. Follow real prices and news for what you own.', html`<div class="in-limit">${badge('Shopping', S.groupOf('Shopping'))}<b>Shopping</b><span>${round(52)} left</span><div class="meter"><i style="width:57%"></i></div></div><div class="in-bill"><span class="gut"><b>1</b><small>Jan</small></span><span>Rent</span><b>${cash(1725)}</b></div><div class="board in-board"><span class="in-wait">Prices show here once they load</span></div>`)}
        ${panel(own ? 'Yours alone' : 'Make it yours', own ? 'Your numbers stay in this browser on this device. Download a backup from Settings now and then.' : 'The numbers you see are samples. Answer four short questions to use your own. They stay on this device.', html`<ol class="in-asks">${ASKS.map(([q], i) => html`<li><span class="no">${i + 1}</span>${q}</li>`)}</ol>`)}
      </div>`,
      foot: html`<div class="pips" aria-hidden="true">${[0, 1, 2, 3].map(i => html`<i class="${i ? '' : 'on'}"></i>`)}</div>${own ? '' : html`<button type="button" class="quiet" data-close>See sample numbers</button>`}<button type="button" class="solid in-next">Next</button><button type="${own ? 'button' : 'submit'}" class="solid in-go" ${own ? raw('data-close') : ''}>${own ? 'Done' : 'Get started'}</button>`,
      onSubmit: () => { ctx.pour(); setup(); },
      ready: f => {
        const d = f.closest('dialog'), row = $('.in-row', f), pips = [...f.querySelectorAll('.pips i')], calm = matchMedia('(prefers-reduced-motion: reduce)').matches, css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), at = () => Math.round(row.scrollLeft / (row.clientWidth || 1));
        const mark = () => { const n = at(); pips.forEach((p, i) => p.classList.toggle('on', i <= n)); d.classList.toggle('last', n === pips.length - 1); };
        row.addEventListener('scroll', mark, { passive: true }); d.addEventListener('close', () => ctx.pour());
        $('.in-next', f).onclick = () => { const n = at() + 1; row.scrollTo({ left: n * row.clientWidth, behavior: calm ? 'auto' : 'smooth' }); if (n >= pips.length - 1) setTimeout(() => $('.in-go', f)?.focus({ preventScroll: true }), calm ? 0 : 420); };
        flow($('#in-flow', f), { run: { pour: true }, sources: PICTURE.sources.map(([name, amount]) => ({ name, amount })), dests: PICTURE.dests.map(([name, amount, group]) => ({ id: name, name, amount, group, color: css('--g-' + group), href: '#/overview' })) });
        /* the strip is the real board's own first prices, or a plain line until they are in */
        const strip = () => { const q = [...document.querySelectorAll('#board .set:first-child .q')].slice(0, 4); if (q.length) $('.in-board', f).replaceChildren(...q.map(x => x.cloneNode(true))); return q.length; };
        if (!strip()) { const seen = new MutationObserver(() => { if (!d.isConnected || strip()) seen.disconnect(); }); seen.observe($('#board'), { childList: true, subtree: true }); }
        $('#dlg-title', f).focus({ preventScroll: true });
      }
    });
  }
  /* once, on a first visit that lands on Home with nothing but samples. A link to any other page opens that page */
  function greet() {
    const home = () => /^(#\/?(overview)?)?$/.test(location.hash) && !/[?&]story=/.test(location.href); let seen = true; try { seen = !!localStorage.getItem('mb_intro'); } catch { /* it cannot be remembered, so it is not shown by itself */ }
    if (seen || !S.db.sample || !home()) return;
    setTimeout(() => { if (!home() || $('dialog[open]') || !S.db.sample) return; try { localStorage.setItem('mb_intro', '1'); } catch { /* shown again next time */ } intro(); }, 700);
  }
  return { view, greet, act: { setup, intro, hidestart: () => { S.db.settings.hideStart = true; ctx.commit('Setup hidden. Find it under the question mark.'); }, addtry: () => ctx.txDialog(S.parseEntry($('#try').value), true) } };
}
