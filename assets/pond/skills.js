/* Paper sky lanterns for "What I work with": paints each lantern, then lights, bobs and nudges them. */
(() => {
  const lamps = [...document.querySelectorAll('#skills .lamp')], section = document.getElementById('skills');
  if (!lamps.length) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const TINT = { // crown, belly, foot, edge
    ivory: ['#f6d9ae', '#fff1d4', '#fffbe4', '#c98a55'],
    peach: ['#f0a982', '#ffd0a8', '#fff0c8', '#bd6c49'],
    gold: ['#efb25a', '#ffd985', '#fff5c2', '#b7762c'],
    vermilion: ['#e98a6c', '#ffb596', '#ffeabd', '#ad4f38']
  };
  const seeded = s => () => (s = s * 16807 % 2147483647) / 2147483647;

  /* ---------- painting ---------- */
  function paint(cv, w, h, tint, seed, emblem, lead) {
    const d = Math.min(devicePixelRatio || 1, 2), r = seeded(seed * 7919 + 13), j = a => (r() - .5) * 2 * a;
    cv.width = Math.round((w + 20) * d); cv.height = Math.round((h + 26) * d);
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 10 * d, 10 * d);
    const [crown, belly, foot, edge] = TINT[tint];
    const cx = w / 2 + j(w * .015), by = h * .93, bl = w * (.21 + j(.025)), br = w * (.79 + j(.025)),
      sl = h * (.33 + j(.05)), sr = h * (.33 + j(.05)), top = h * .015;
    const shape = new Path2D();
    shape.moveTo(bl, by);
    shape.bezierCurveTo(w * .11, h * .77, -w * .005, h * .57, w * .005, sl);
    shape.bezierCurveTo(w * .015, h * .09, w * .23, top, cx, top);
    shape.bezierCurveTo(w * .78, top + j(2), w * .985, h * .09, w * .995, sr);
    shape.bezierCurveTo(w * 1.005, h * .57, w * .89, h * .77, br, by);
    shape.quadraticCurveTo(w / 2, by + h * .045, bl, by); shape.closePath();

    let f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, crown); f.addColorStop(.42, belly); f.addColorStop(.72, belly); f.addColorStop(1, foot);
    g.fillStyle = f; g.fill(shape);
    g.save(); g.clip(shape);
    const blob = (x, y, rx, ry, c0, c1) => { g.save(); g.translate(x, y); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, c0); q.addColorStop(1, c1); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
    // watercolour pooling
    for (let i = 0; i < 14; i++) blob(r() * w, r() * h * .8, w * (.1 + r() * .22), h * (.07 + r() * .16), i % 2 ? 'rgba(255,250,226,.3)' : edge + '24', 'rgba(255,240,210,0)');
    // flame light from inside, strongest low down
    blob(cx, h * .95, w * .62, h * .55, 'rgba(255,253,220,.98)', 'rgba(255,224,130,0)');
    blob(cx, h * .5, w * .42, h * .42, 'rgba(255,248,215,.55)', 'rgba(255,240,200,0)');
    // shaded flank, the hard-edged cel shadow of painted backgrounds
    const side = r() < .5 ? -1 : 1, ex = side < 0 ? 0 : w;
    g.beginPath(); g.moveTo(cx + side * w * .2, 0);
    g.bezierCurveTo(cx + side * w * .46, h * .22, cx + side * w * .44, h * .6, cx + side * w * .2, h);
    g.lineTo(ex + side * 20, h); g.lineTo(ex + side * 20, 0); g.closePath();
    g.fillStyle = edge + '30'; g.fill();
    // bamboo ribs showing through the paper
    for (const k of [-.66 + j(.05), -.26 + j(.05), .27 + j(.05), .67 + j(.05)]) {
      const rib = o => { g.beginPath(); g.moveTo(cx + o, top + 2); g.bezierCurveTo(cx + k * w * .58 + o, h * .1, cx + k * w * .6 + o + j(1), h * .55, cx + k * (br - bl) / 2 + o, by + 4); g.stroke(); };
      g.lineWidth = 2.4; g.strokeStyle = edge + '30'; rib(0);
      g.lineWidth = 1.1; g.strokeStyle = 'rgba(255,252,232,.6)'; rib(2);
    }
    // creases, fibres and grain
    for (let i = 0; i < 16; i++) {
      const x = r() * w, y = r() * h, L = 6 + r() * w * .22, a = j(.5);
      g.lineWidth = .7; g.strokeStyle = i % 2 ? 'rgba(255,255,240,.55)' : edge + '2e';
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + L * .5, y + j(4), x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
    }
    for (let i = 0, n = w * h / 26; i < n; i++) { g.fillStyle = r() < .5 ? 'rgba(255,255,245,.4)' : edge + '24'; g.fillRect(r() * w, r() * h, .6 + r() * 1.3, .6 + r() * .8); }
    // glued paper band near the foot
    g.lineWidth = 1.2; g.strokeStyle = edge + '50'; g.beginPath(); g.moveTo(0, h * .775); g.quadraticCurveTo(cx, h * .81 + j(2), w, h * .775); g.stroke();
    // rim light on the other flank
    g.lineWidth = 7; g.strokeStyle = 'rgba(255,253,236,.5)'; g.translate(side * 4, 1); g.stroke(shape);
    g.restore();
    // painted outline: two loose passes
    g.lineJoin = 'round'; g.lineWidth = 1.3; g.strokeStyle = edge + 'b0'; g.stroke(shape);
    g.save(); g.translate(j(1.2), j(1)); g.lineWidth = .8; g.strokeStyle = edge + '55'; g.stroke(shape); g.restore();

    // open mouth with bamboo hoop and flame
    const mx = w / 2, my = by + h * .008, rx = (br - bl) / 2, ry = Math.max(4.5, h * .042);
    g.beginPath(); g.ellipse(mx, my, rx, ry, 0, 0, 7);
    f = g.createRadialGradient(mx, my + 1, 1, mx, my, rx); f.addColorStop(0, '#fffef0'); f.addColorStop(.45, '#ffe58a'); f.addColorStop(1, '#f08a3c');
    g.fillStyle = f; g.fill();
    g.lineWidth = 2.8; g.strokeStyle = '#8a5530'; g.stroke();
    g.lineWidth = 1; g.strokeStyle = '#f2c27c'; g.beginPath(); g.ellipse(mx, my - .6, rx, ry, 0, .25, 2.9); g.stroke();
    const fh = Math.max(9, h * .085), fy = my + ry * .5;
    g.fillStyle = 'rgba(255,150,50,.9)'; g.beginPath(); g.moveTo(mx, fy - fh); g.bezierCurveTo(mx + fh * .55, fy - fh * .35, mx + fh * .4, fy + 2, mx, fy + 2); g.bezierCurveTo(mx - fh * .4, fy + 2, mx - fh * .55, fy - fh * .35, mx, fy - fh); g.fill();
    g.fillStyle = '#fffbd8'; g.beginPath(); g.ellipse(mx, fy - fh * .2, fh * .16, fh * .3, 0, 0, 7); g.fill();
    trim(g, shape, w, h, edge, seed, r);
    if (emblem) crest(g, emblem, w / 2, h * (lead ? .31 : .3), w * (lead ? .16 : .145));
  }

  /* a different painted border and a few blossoms on every lantern */
  function trim(g, shape, w, h, edge, seed, r) {
    g.save(); g.clip(shape); g.lineCap = 'round';
    const y = h * .835, kind = seed % 3, step = w / 11;
    g.strokeStyle = edge + '99'; g.fillStyle = edge + '99'; g.lineWidth = 1.1;
    for (let x = step * .5; x < w; x += step) {
      const yy = y + Math.sin(x / w * Math.PI) * h * .022;
      if (kind === 0) for (const R of [step * .5, step * .27]) { g.beginPath(); g.arc(x, yy, R, Math.PI, 0); g.stroke(); }
      else if (kind === 1) { g.beginPath(); g.arc(x, yy, 1.7, 0, 7); g.fill(); g.beginPath(); g.arc(x + step / 2, yy - 4, 1, 0, 7); g.fill(); }
      else { g.beginPath(); g.moveTo(x - 3, yy - 3); g.lineTo(x + 3, yy + 3); g.moveTo(x + 3, yy - 3); g.lineTo(x - 3, yy + 3); g.stroke(); }
    }
    const side = seed % 2 ? 1 : -1;
    for (let i = 0; i < 4; i++) {
      const x = w / 2 + side * w * (.27 + r() * .16), yy = h * (.1 + r() * .28), R = w * (.018 + r() * .016), a0 = r() * 7;
      g.fillStyle = 'rgba(226,104,104,.5)';
      for (let k = 0; k < 5; k++) { const a = a0 + k * 1.2566; g.beginPath(); g.ellipse(x + Math.cos(a) * R, yy + Math.sin(a) * R, R * .85, R * .55, a, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(255,240,190,.95)'; g.beginPath(); g.arc(x, yy, R * .4, 0, 7); g.fill();
    }
    g.restore();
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

  /* ---------- dressing each lantern ---------- */
  const flocks = [...section.querySelectorAll('.flock')];
  const L = lamps.map((el, i) => {
    const text = el.firstElementChild, sway = document.createElement('span');
    const halo = document.createElement('span'), art = document.createElement('canvas'), hot = document.createElement('span');
    sway.className = 'sway'; halo.className = 'halo'; art.className = 'art'; hot.className = 'hot';
    for (const n of [halo, art, hot]) n.setAttribute('aria-hidden', 'true');
    sway.append(halo, art, hot, text); el.append(sway);
    el.tabIndex = 0;
    const r = seeded(i * 131 + 7), o = {
      el, sway, halo, hot, art, flock: flocks.indexOf(el.closest('.flock')), lead: el.classList.contains('lead'),
      ph: r() * 6.28, sp: .55 + r() * .5, depth: .35 + r() * .65, tilt: (r() - .5) * 11, seed: i + 1,
      born: -1, tap: 0, hover: false, focus: false, flare: 0, want: 0, swing: 0, vs: 0, nx: 0, ny: 0, cx: 0, cy: 0, key: ''
    };
    return o;
  });
  const still = () => calm.matches;
  const dark = () => window.__pondNight || 0;            // 0 by day, 1 at night: the paper glows more strongly after dark

  function draw(o) {
    const w = o.el.offsetWidth, h = o.el.offsetHeight, key = w + 'x' + h;
    if (!w || o.key === key) return; o.key = key;
    paint(o.art, w, h, o.el.dataset.tint, o.seed, o.el.dataset.emblem, o.lead);
    o.el.classList.add('painted');
  }
  function measure() {
    const s = section.getBoundingClientRect();
    for (const o of L) { const r = o.el.getBoundingClientRect(); o.cx = r.left - s.left + r.width / 2; o.cy = r.top - s.top + r.height / 2; }
    return s;
  }
  const ro = new ResizeObserver(es => { es.forEach(e => { const o = L.find(o => o.el === e.target); if (o) draw(o); }); measure(); rest(); });
  L.forEach(o => ro.observe(o.el));

  /* resting pose: used for reduced motion */
  function rest() { if (still()) for (const o of L) { o.sway.style.transform = `rotate(${o.tilt * .5}deg)`; o.sway.style.opacity = 1; o.halo.style.opacity = .7 + .14 * dark(); o.halo.style.transform = `scale(${1 + .1 * dark()})`; o.hot.style.opacity = o.hover || o.focus ? 1 : .3 * dark(); } }

  /* ---------- one loop ---------- */
  let raf = 0, seen = false, last = 0, clock = 0, px = 0, spx = 0;
  const next = flocks.map(() => 0);
  const ease = t => 1 - Math.pow(1 - t, 3);
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; clock += dt;
    const top = section.getBoundingClientRect().top, vh = innerHeight, dk = dark();
    spx += (px - spx) * (1 - Math.exp(-dt * 3));
    // each lantern is released as it comes into view, one after another, the lead first
    for (const o of L) if (o.born < 0 && top + o.cy < vh * .98) {
      o.born = Math.max(clock, next[o.flock]); next[o.flock] = o.born + (o.lead ? .32 : .1);
    }
    for (const o of L) {
      const age = o.born < 0 ? 0 : Math.max(0, Math.min(1, (clock - o.born) / 1.25)), a = ease(age);
      o.want = o.hover || o.focus || clock < o.tap ? 1 : 0;
      o.flare += (o.want - o.flare) * (1 - Math.exp(-dt * 8));
      o.vs += (-o.swing * 38 - o.vs * 3.2) * dt; o.swing += o.vs * dt;
      let tx = 0, ty = 0;
      for (const h of L) if (h !== o && h.flare > .02) {
        const dx = o.cx - h.cx, dy = o.cy - h.cy, dist = Math.hypot(dx, dy) || 1;
        if (dist < 250) { const push = (1 - dist / 250) * 16 * h.flare; tx += dx / dist * push; ty += dy / dist * push; }
      }
      const k = 1 - Math.exp(-dt * 6); o.nx += (tx - o.nx) * k; o.ny += (ty - o.ny) * k;
      const off = (top + o.cy - vh * .55) / vh;                       // 0 at mid screen
      const par = Math.max(-1, Math.min(1, off)) * 14 * o.depth - Math.max(0, -off - .1) * 34 * o.depth;
      const x = o.nx + Math.sin(clock * o.sp * .6 + o.ph * 2) * 3 + spx * 7 * o.depth;
      const y = (1 - a) * 70 + Math.sin(clock * o.sp + o.ph) * (o.lead ? 4 : 5) + par + o.ny - o.flare * 9;
      const rot = o.tilt * .5 + Math.sin(clock * o.sp * .8 + o.ph) * 1.8 + o.swing;
      o.sway.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${rot.toFixed(2)}deg) scale(${(.86 + .14 * a + o.flare * .06).toFixed(3)})`;
      o.sway.style.opacity = a.toFixed(3);
      const flick = Math.sin(clock * 5.3 * o.sp + o.ph) * .04 + Math.sin(clock * 8.1 + o.ph * 3) * .025;
      const ignite = Math.sin(age * Math.PI) * .8;
      o.halo.style.opacity = Math.min(1, .68 + dk * .14 + flick + o.flare * .32 + ignite * .3).toFixed(3);
      o.halo.style.transform = `scale(${(1 + o.flare * .14 + ignite * .12 + dk * .10).toFixed(3)})`;
      o.hot.style.opacity = Math.min(1, dk * .34 + o.flare * .9 + ignite + Math.max(0, flick) * 2).toFixed(3);
    }
    raf = seen && !still() ? requestAnimationFrame(frame) : 0;
  }
  function run() {
    if (still()) { cancelAnimationFrame(raf); raf = 0; rest(); }
    else if (seen && !raf) { last = performance.now(); measure(); raf = requestAnimationFrame(frame); }
  }
  // hidden until released, so nothing flashes before it rises
  if (!still()) L.forEach(o => o.sway.style.opacity = 0);
  new IntersectionObserver(e => { seen = e[0].isIntersecting; if (!seen) { cancelAnimationFrame(raf); raf = 0; } else run(); }).observe(section);
  calm.addEventListener('change', run);
  addEventListener('pondhour', rest);

  L.forEach(o => {
    const kick = () => { if (!o.want && !still()) o.vs += (o.seed % 2 ? 1 : -1) * 34; };
    o.el.addEventListener('pointerenter', e => { if (e.pointerType === 'touch') return; kick(); o.hover = true; rest(); });
    o.el.addEventListener('pointerleave', () => { o.hover = false; o.want = 0; rest(); });
    o.el.addEventListener('focus', () => { kick(); o.focus = true; if (o.born < 0 || o.born > clock) o.born = clock; o.want = 1; rest(); });
    o.el.addEventListener('blur', () => { o.focus = false; o.want = 0; rest(); });
    o.el.addEventListener('click', e => { e.stopPropagation(); kick(); o.tap = clock + 1.8; });
  });
  addEventListener('pointermove', e => { if (e.pointerType !== 'touch') px = e.clientX / innerWidth * 2 - 1; }, { passive: true });
})();
