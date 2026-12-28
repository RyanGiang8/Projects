/* the bar steps aside going down and comes back going up, the same as in the app */
let last = 0, way = 0; const bar = document.querySelector('.bar');
addEventListener('scroll', () => { const y = Math.max(0, Math.min(scrollY, document.documentElement.scrollHeight - innerHeight)), d = y - last; last = y; if (y < 80) { way = 0; return bar.classList.remove('away'); } way = Math.sign(d) === Math.sign(way) ? way + d : d; if (way > 24) bar.classList.add('away'); else if (way < -24) bar.classList.remove('away'); }, { passive: true });
bar.addEventListener('focusin', () => bar.classList.remove('away'));
