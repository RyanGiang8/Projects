/* About My Budget: the page's two live pieces, both the app's own. The money drawn as threads, and typing a purchase the way you'd say it.
   Nothing here reads or writes what someone keeps in the app. */
import { parseEntry, groupOf, GROUPS } from './store.js';
import { html, $, cash, date, badge } from './ui.js';
import { flow, css } from './charts.js';
import './bar.js';

const DESTS = [['Housing', 1725, 'home'], ['Utilities', 208.57, 'home'], ['Subscriptions', 31.68, 'home'], ['Insurance', 29.5, 'home'], ['Groceries', 482.49, 'living'], ['Transportation', 75.98, 'living'], ['Shopping', 67.71, 'living'], ['Health', 54.99, 'living'], ['Food & Dining', 123.51, 'fun'], ['Entertainment', 76.04, 'fun'], ['Investing', 500, 'invested'], ['Left over', 1464.53, 'kept']];
const box = $('#threads'), dark = matchMedia('(prefers-color-scheme:dark)'); let run = { pour: true };
const draw = () => flow(box, { run, groups: GROUPS, sources: [{ name: 'Salary', amount: 4280 }, { name: 'Freelance', amount: 560 }], dests: DESTS.map(([name, amount, group]) => ({ id: name, name, amount, group, color: css('--g-' + group), href: '/my-budget' })) });
draw(); dark.addEventListener('change', () => { run = { over: true }; draw(); });
box.addEventListener('click', e => { if (e.target.closest('canvas') && !box.classList.contains('lots')) e.stopPropagation(); }, true); // in the app a thread opens its transactions; here there are none. On a phone it opens its group

const typed = $('#typed'), out = $('#typed-out');
const show = () => {
  const p = typed.value.trim() ? parseEntry(typed.value) : null;
  out.innerHTML = !p ? html`<p>Type what you bought and what it cost.</p>` : html`${badge(p.category, groupOf(p.category))}<span><b>${p.desc || 'No name yet'}</b><small>${p.category}, ${date(p.date)}</small></span><b>${p.amount == null ? 'No amount yet' : (p.type === 'income' ? '+' : '') + cash(p.amount)}</b>`;
};
typed.addEventListener('input', show); show();
document.querySelectorAll('[data-say]').forEach(b => { b.onclick = () => { typed.value = b.textContent; show(); }; });

if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const seen = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.rise').forEach(e => { if (e.getBoundingClientRect().top > innerHeight) { e.classList.add('wait'); seen.observe(e); } });
}
