/* "What I work with": two garlands. Each is a rope carried by a pair of folded-paper cranes, with the group's name on a small
   wooden sign and five paper lanterns hung from it, every one with its own name tag. This paints them; the swaying is plain CSS. */
(() => {
  const section = document.getElementById('skills'), flocks = [...document.querySelectorAll('#skills .flock')];
  if (!flocks.length) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const TINT = { // rim, belly, heart, edge
    ivory: ['#efc994', '#ffedca', '#fffbe4', '#b8794a'],
    peach: ['#ea9468', '#ffc79c', '#fff0c8', '#ad5a3a'],
    gold: ['#e8a040', '#ffd277', '#fff5c2', '#a5681f'],
    vermilion: ['#dd6f50', '#ffa585', '#ffeabd', '#9c3f2a']
  };
  const seeded = s => () => (s = s * 16807 % 2147483647) / 2147483647;
  const DARK = '#4a2a2a', FRAME = '#8a5536', LINE = '#5a3226', RED = '#c8472f';

  /* a canvas laid over an element, with room (pad) around it for whatever sticks out */
  function sheet(cv, w, h, pad) {
    const d = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round((w + pad * 2) * d); cv.height = Math.round((h + pad * 2) * d);
    cv.style.cssText = `left:${-pad}px;top:${-pad}px;width:${w + pad * 2}px;height:${h + pad * 2}px`;
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, pad * d, pad * d); g.lineCap = g.lineJoin = 'round'; return g;
  }

  /* ---------- one round paper lantern, w across and w tall ---------- */
  function lantern(cv, w, tint, seed, emblem) {
    const g = sheet(cv, w, w, 4), r = seeded(seed * 7919 + 13), j = a => (r() - .5) * 2 * a, [rim, belly, heart, edge] = TINT[tint];
    const cx = w / 2, t = w * .09, b = w * .91, m = w / 2, shape = new Path2D();
    shape.moveTo(w * .30, t); shape.bezierCurveTo(w * .10, t + w * .05, w * .005, w * .30, w * .01 + j(.5), m);
    shape.bezierCurveTo(w * .015, w * .72, w * .12, b - w * .05, w * .31, b); shape.lineTo(w * .69, b);
    shape.bezierCurveTo(w * .88, b - w * .05, w * .985, w * .72, w * .99 + j(.5), m); shape.bezierCurveTo(w * .995, w * .30, w * .90, t + w * .05, w * .70, t); shape.closePath();
    let f = g.createRadialGradient(cx, w * .58, w * .05, cx, w * .52, w * .54);
    f.addColorStop(0, heart); f.addColorStop(.45, belly); f.addColorStop(.8, belly); f.addColorStop(1, rim); g.fillStyle = f; g.fill(shape);
    g.save(); g.clip(shape);
    // pooled watercolour, then the hard-edged shade of painted backgrounds down one flank
    for (let i = 0; i < 9; i++) { const x = r() * w, y = r() * w, R = w * (.1 + r() * .16), q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, i % 2 ? 'rgba(255,250,226,.34)' : edge + '26'); q.addColorStop(1, 'rgba(255,240,210,0)'); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2) }
    g.fillStyle = edge + '34'; g.beginPath(); g.moveTo(w * .74, 0); g.bezierCurveTo(w * .92, w * .28, w * .92, w * .70, w * .72, w); g.lineTo(w, w); g.lineTo(w, 0); g.fill();
    // bamboo hoops, seen a little from below
    for (let i = 1; i < 8; i++) { const y = t + (b - t) * i / 8 + j(.4), k = (i - 4.6) * w * .012;
      g.lineWidth = 1.3; g.strokeStyle = edge + '55'; g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(cx, y + k * 2, w, y); g.stroke();
      g.lineWidth = .8; g.strokeStyle = 'rgba(255,252,232,.55)'; g.beginPath(); g.moveTo(0, y + 1.3); g.quadraticCurveTo(cx, y + 1.3 + k * 2, w, y + 1.3); g.stroke() }
    for (let i = 0, n = w * w / 22; i < n; i++) { g.fillStyle = r() < .5 ? 'rgba(255,255,245,.4)' : edge + '24'; g.fillRect(r() * w, r() * w, .6 + r() * 1.2, .6 + r() * .7) }
    g.lineWidth = 4; g.strokeStyle = 'rgba(255,253,236,.5)'; g.beginPath(); g.moveTo(w * .22, w * .15); g.quadraticCurveTo(w * .01, w * .36, w * .06, w * .62); g.stroke();
    g.restore();
    g.lineWidth = 1.4; g.strokeStyle = edge; g.stroke(shape);
    // turned wooden caps with a line of gilt
    for (const [y, q] of [[w * .015, 1], [w * .895, -1]]) { g.fillStyle = DARK; g.beginPath(); g.roundRect(w * .28, y, w * .44, w * .09, 2); g.fill(); g.strokeStyle = '#d79a57'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(w * .30, y + (q > 0 ? w * .065 : w * .025)); g.lineTo(w * .70, y + (q > 0 ? w * .065 : w * .025)); g.stroke() }
    crest(g, emblem, cx, w * .5, w * .222);
  }

  /* ---------- the group's sign: the ship's board in small, a papered panel under a red roof beam ---------- */
  function board(cv, w, h, seed) {
    const g = sheet(cv, w, h, 8), r = seeded(seed * 977 + 5), y = h * .16;
    g.fillStyle = FRAME; g.strokeStyle = LINE; g.lineWidth = 1.5; g.beginPath(); g.moveTo(4, y); g.lineTo(w - 4, y); g.lineTo(w - 3.4, h - .4); g.lineTo(3.4, h); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fbdda6'; g.fillRect(8, y, w - 16, h - y - 4); g.fillStyle = '#f8d596'; g.fillRect(8, h * .56, w - 16, h * .44 - 4);
    g.lineWidth = 1; g.strokeStyle = 'rgba(150,96,58,.38)'; g.beginPath(); g.moveTo(8, h * .56); g.lineTo(w - 8, h * .56); g.stroke();
    g.fillStyle = 'rgba(220,174,116,.45)'; for (let i = 0; i < w / 26; i++) { const x = 12 + r() * (w - 70), yy = h * .3 + r() * h * .55, L = 20 + r() * 34; g.beginPath(); g.moveTo(x, yy); g.quadraticCurveTo(x + L / 2, yy - 1.4, x + L, yy + .4); g.quadraticCurveTo(x + L / 2, yy + 1.6, x, yy); g.fill() }
    const roof = (a, z) => { g.beginPath(); g.moveTo(-5, a); g.quadraticCurveTo(3, a + 5, 16, a + 5); g.lineTo(w - 16, a + 5); g.quadraticCurveTo(w - 3, a + 5, w + 5, a); if (z) { g.lineTo(w + 5.6, a + 6.4); g.quadraticCurveTo(w - 2, a + 11, w - 16, a + 11); g.lineTo(16, a + 11); g.quadraticCurveTo(2, a + 11, -5.6, a + 6.4); g.closePath() } };
    roof(-3, 1); g.fillStyle = RED; g.fill(); g.strokeStyle = '#7c2a20'; g.lineWidth = 1.2; g.stroke(); roof(-4.4); g.strokeStyle = DARK; g.lineWidth = 2.6; g.stroke();
    g.strokeStyle = '#d79a57'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-5, -3.4); g.lineTo(-5, 3); g.moveTo(w + 5, -3.4); g.lineTo(w + 5, 3); g.stroke();
  }

  /* ---------- the rope and the two cranes that carry it. Drawn on a 440-wide plan, u pixels to the unit ---------- */
  function rope(cv, w) {
    const u = w / 440, g = sheet(cv, w, 60 * u, 30); g.scale(u, u);
    for (const [c, lw, dash] of [['#6b3f28', 4, 0], ['#c98f56', 2.4, 0], ['#8a5a36', 2.4, 1]]) { g.strokeStyle = c; g.lineWidth = lw; g.setLineDash(dash ? [1.2, 4.6] : []); g.beginPath(); g.moveTo(22, 16); g.quadraticCurveTo(220, 68, 418, 16); g.stroke() }
    g.setLineDash([]);
    for (const s of [1, -1]) { g.save(); g.translate(s > 0 ? 22 : 418, 6); g.scale(s, 1); g.rotate(.06);
      const facet = (c, ...q) => { g.fillStyle = c; g.strokeStyle = '#a5684a'; g.lineWidth = 1; g.beginPath(); q.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); g.stroke() };
      facet('#e9bf95', [2, 1], [12, 2], [15, -25]);                         // far wing
      facet('#f4d9b2', [5, 9], [9, 2], [27, -9]);                           // tail
      facet('#fff3da', [-6, 8], [-9, 2], [-21, -11], [-18, -12]);           // neck
      facet(RED, [-21, -11], [-18, -12], [-28, -7]);                        // head
      facet('#fff8e6', [-9, 3], [0, 12], [2, 0]); facet('#f0cfa4', [2, 0], [0, 12], [10, 3]);   // body
      facet('#fffaf0', [-8, 3], [3, 4], [-6, -26]); facet('#f6dcb6', [3, 4], [9, 3], [-6, -26]); // near wing
      g.restore() }
  }

  /* original brush emblems, drawn in a 40 x 40 box */
  function crest(g, kind, x, y, s) {
    g.save(); g.translate(x, y); g.lineCap = g.lineJoin = 'round';
    g.fillStyle = 'rgba(255,251,232,.82)'; g.beginPath(); g.arc(0, 0, s * 1.32, 0, 7); g.fill();
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(160,66,40,.55)'; g.beginPath(); g.arc(0, 0, s * 1.32, -1.2, 4.6); g.stroke();
    g.scale(s / 20, s / 20);
    const red = '#b4432b', ink = '#5a2b1a', teal = '#2f7f76', gold = '#e0a038', cream = '#fff4d6';
    const poly = (pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); g.fill(); };
    const line = (d, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.stroke(new Path2D(d)); };
    const dot = (a, b, R, c) => { g.fillStyle = c; g.beginPath(); g.arc(a, b, R, 0, 7); g.fill(); };
    const box = (a, b, c, d, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(a, b, c, d, 2); g.fill(); g.strokeStyle = ink; g.lineWidth = 1.5; g.stroke(); };
    if (kind === 'leaf') {
      const half = [[0, -19], [4, -11], [9, -13], [7.5, -3], [14, -9], [15, -5], [20, -6], [17, 1], [19, 3], [9, 9], [10, 13], [1.5, 11.5]];
      poly([...half, ...[...half].reverse().map(([a, b]) => [-a, b])], red);
      line('M0 10Q0 16 2 20', red, 2.4); line('M0 9V-12M0 6L11-3M0 6L-11-3', 'rgba(255,214,170,.75)', 1);
    } else if (kind === 'abacus') {
      box(-19, -15, 38, 30, cream); line('M-19-5H19M-12-15V15M-4-15V15M4-15V15M12-15V15', ink, 1.2);
      [[-12, [-10, 0, 9]], [-4, [-10, 4, 10]], [4, [-10, 0, 5]], [12, [-10, 5, 10]]].forEach(([a, bs]) => bs.forEach((b, i) => { g.fillStyle = i ? red : teal; g.beginPath(); g.ellipse(a, b, 3.6, 2.6, 0, 0, 7); g.fill(); }));
    } else if (kind === 'gear' || kind === 'chip') {          // semiconductor chip (the markup still says "gear")
      line([-6, 0, 6].map(k => `M${k}-12V-18M${k} 12V18M-12 ${k}H-18M12 ${k}H18`).join(''), ink, 2.4);
      box(-13, -13, 26, 26, teal); box(-6.5, -6.5, 13, 13, cream); dot(0, 0, 2.6, red);
      line('M6.5 0H10M0 6.5V10M-6.5-3H-8.5L-10-4.5', gold, 1.3); line('M-10-7V-10H-6', 'rgba(220,250,235,.8)', 1.6);
    } else if (kind === 'scroll') {
      box(-13, -15, 26, 29, cream); box(-17, -18, 34, 6, gold); box(-17, 12, 34, 6, gold);
      line('M-8-7H8M-8-2H8M-8 3H1', ink, 1.6); line('M9.500 8.500L14 13.500', red, 3); dot(6, 5, 5.4, red); dot(6, 5, 3.5, '#d3ecea'); line('M4 4.500A2.300 2.300 0 0 1 6 2.900', '#fff', 1);
    } else if (kind === 'globe') {
      dot(0, 0, 17, '#8cc9c2'); line('M-14-6Q-6-13 1-9Q3-3-4-1Q-6 6-10 5M4 3Q12 0 15 5Q10 13 5 12Z', teal, 4);
      line('M0-17A17 17 0 1 1-.1-17M0-17Q-11 0 0 17Q11 0 0-17M-17 0H17', ink, 1.3);
    } else if (kind === 'ledger') {
      box(-15, -18, 30, 36, red); box(-9, -18, 24, 36, cream); line('M-4-10H10M-4-4H10M-4 2H10M-4 8H10M4-12V11', 'rgba(90,43,26,.75)', 1.2);
      poly([[6, -18], [11, -18], [11, -5], [8.5, -8], [6, -5]], teal);
    } else if (kind === 'moon') {
      box(-16, -13, 32, 30, cream); poly([[-16, -13], [16, -13], [16, -5], [-16, -5]], red); line('M-8-17V-10M8-17V-10', ink, 2.6);
      dot(0, 5.5, 8, gold); dot(4, 2.5, 7, cream);
    } else if (kind === 'grid') {
      box(-18, -15, 36, 30, cream); poly([[-18, -15], [18, -15], [18, -7], [-18, -7]], teal); poly([[-6, 0], [6, 0], [6, 8], [-6, 8]], gold);
      line('M-18-7H18M-18 0H18M-18 8H18M-6-15V15M6-15V15', ink, 1.2);
    } else if (kind === 'pie') {
      const slice = (a, b, c, ox, oy) => { g.fillStyle = c; g.beginPath(); g.moveTo(ox, oy); g.arc(ox, oy, 16, a, b); g.closePath(); g.fill(); g.strokeStyle = ink; g.lineWidth = 1.3; g.stroke(); };
      slice(0, 2.3, teal, -1, 1); slice(2.3, 4.7, gold, -1, 1); slice(4.7, 6.28, red, 3, -3);
    } else if (kind === 'snake') {
      const body = 'M11 14C-8 20-19 9-7 5S15 2 9-4S-12-4-8-11Q-5-17 5-14';
      line(body, teal, 7.5); line(body, '#bfe0b4', 1.6); line('M11 14Q15 13 18 9', teal, 3.5);
      g.fillStyle = teal; g.beginPath(); g.ellipse(7, -13, 7.5, 5.4, .25, 0, 7); g.fill();
      dot(9, -15, 1.7, cream); dot(9.4, -15, .9, ink); line('M14-12L19-10M17-10.800L19-13', red, 1.2);
    } else if (kind === 'drums') {
      for (const [b, c] of [[9, teal], [0, gold], [-9, red]]) {
        g.fillStyle = c; g.strokeStyle = ink; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-15, b - 3); g.lineTo(-15, b + 4); g.ellipse(0, b + 4, 15, 5, 0, Math.PI, 0, true); g.lineTo(15, b - 3); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(0, b - 3, 15, 5, 0, 0, 7); g.fill(); g.stroke();
      }
      line('M-9-13Q0-16 9-13', cream, 1.4);
    } else if (kind === 'nodes') {
      line('M-11 9Q-14-6-2-12M5-11Q17-4 12 8M9 13Q0 19-8 13', ink, 1.8);
      for (const [a, b, c] of [[1, -12, red], [12, 11, teal], [-12, 11, gold]]) { dot(a, b, 6.4, c); dot(a - 1.8, b - 2, 1.8, cream); line(`M${a} ${b - 6.4}A6.4 6.4 0 1 1 ${a - .1} ${b - 6.4}`, ink, 1.3); }
    }
    g.restore();
  }

  /* ---------- hanging them up ---------- */
  const paintings = new Map(), add = (host, first, fn) => { const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); first ? host.prepend(cv) : host.append(cv); paintings.set(host, { cv, fn, key: '' }) };
  let n = 0;
  for (const flock of flocks) {
    const line = document.createElement('div'), sign = flock.querySelector('h3'); line.className = 'rope'; flock.prepend(line);
    add(line, true, (cv, w) => rope(cv, w)); add(sign, true, (cv, w, h) => board(cv, w, h, ++n));
    flock.querySelectorAll('.lamp').forEach((el, i) => {
      const seed = ++n, sway = document.createElement('div'), body = document.createElement('div'), tag = el.firstElementChild;
      sway.className = 'sway'; body.className = 'body'; tag.className = 'tag'; sway.append(body, tag); el.append(sway);
      el.style.setProperty('--i', i); sway.style.animationDuration = (3.6 + seed % 5 * .37) + 's'; sway.style.animationDelay = -(seed * 1.31 % 5) + 's';
      add(body, true, (cv, w) => lantern(cv, w, el.dataset.tint, seed, el.dataset.emblem));
      // a passing hand sets one swinging, and its flame flares
      const nudge = () => { if (calm.matches) return; const k = seed % 2 ? 1 : -1; el.classList.add('lit'); el.animate([0, 7, -5, 3, -1.5, 0].map(a => ({ transform: `rotate(${a * k}deg)`, easing: 'ease-in-out' })), { duration: 2200 }).onfinish = () => el.classList.remove('lit') };
      el.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') nudge() }); el.addEventListener('click', nudge);
    });
  }
  const ro = new ResizeObserver(es => { for (const { target } of es) { const p = paintings.get(target), w = target.offsetWidth, h = target.offsetHeight, key = w + 'x' + h + '@' + devicePixelRatio; if (w && p.key !== key) { p.key = key; p.fn(p.cv, w, h) } } });
  for (const host of paintings.keys()) ro.observe(host);
  section.classList.add('strung');

  /* each garland is let down once as it comes into view; nothing sways while it is out of sight */
  const seen = new IntersectionObserver(es => es.forEach(e => { e.target.classList.toggle('on', e.isIntersecting); if (e.intersectionRatio > .25) e.target.classList.add('in') }), { threshold: [0, .3] });
  flocks.forEach(f => seen.observe(f));
})();
