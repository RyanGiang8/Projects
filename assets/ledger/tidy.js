/* My Budget on a phone: each page leads with its main thing, and the tail of a long list folds behind one button.
   Nothing is taken away, and wider screens are left as they are. To switch it off, remove the call to tidy() in app.js. */
const phone = matchMedia('(max-width:760px)'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const open = new Set(); // what was unfolded stays unfolded during this visit
/* where, what is counted, how many stay, what the button says */
const FOLDS = [
  ['accounts', '.h-accts', 'li', 0, n => `See all ${n} accounts`],
  ['moves', '#movers', 'li', 2, n => `${n} more holdings`],
  ['morenews', '#h-news .h-three', 'article', 1, () => 'More headlines'],
  ['limits', '.b-sheet>ul', 'li', 4, n => `${n} more limits`],
  ['split', '.p-side .bars:not(#biz .bars)', 'li', 3, n => `${n} smaller ones`],
  ['paid', '.v-div', 'li', 2, n => `${n} more payers`],
  ['key', '#key .v-facts', 'div', 5, () => 'All key numbers'],
  ['years', '#biz .b-years tbody', 'tr', 2, () => 'Earlier years'],
  ['parts', '#biz .bars', 'li', 3, n => `${n} more`],
  ['figures', '#n-figs .n-figs', 'li', 2, n => `${n} more figures`],
  ['dates', '#n-up .n-dates', 'li', 3, n => `${n} more dates`]
];
export function tidy(root) {
  if (!phone.matches) return;
  for (const [id, where, what, keep, says] of FOLDS) root.querySelectorAll(where).forEach(list => {
    const all = [...list.children].filter(e => e.matches(what)), rest = all.slice(keep), holder = list.tagName === 'TBODY' ? list.parentNode : list, had = holder.nextElementSibling?.matches('.fold-b') ? holder.nextElementSibling : null;
    if (rest.length < 2) { had?.remove(); return all.forEach(e => e.classList.remove('fold-in')); } // a button in place of one row saves nothing
    const shown = open.has(id); all.forEach((e, i) => e.classList.toggle('fold-in', i >= keep && !shown));
    const b = had || Object.assign(document.createElement('button'), { type: 'button', className: 'link fold-b' }), text = shown ? 'Show less' : says(rest.length || all.length);
    if (b.textContent !== text) b.textContent = text; b.setAttribute('aria-expanded', String(shown)); if (!had) holder.after(b);
    b.onclick = () => {
      const top = b.getBoundingClientRect().top; if (open.has(id)) open.delete(id); else open.add(id); tidy(root);
      if (open.has(id)) { if (!calm.matches) rest.forEach((e, i) => e.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: Math.min(i, 6) * 30, easing: 'cubic-bezier(.22,.8,.24,1)', fill: 'backwards' })); }
      else scrollBy({ top: b.getBoundingClientRect().top - top, behavior: 'instant' }); // folding up keeps the button under the thumb
    };
  });
}
/* parts of a page that arrive later are folded before they are ever drawn */
export function keepTidy(root) {
  let busy = false; new MutationObserver(() => { if (busy || !phone.matches) return; busy = true; tidy(root); queueMicrotask(() => { busy = false; }); }).observe(root, { childList: true, subtree: true });
}
