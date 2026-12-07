/* ===== dice3d.js — the mini-program's dice, on the web.
   Ported from chengyinhub-xcx pages/playkit: utils/d20-renderer.js (a real, perspective-projected icosahedron rasterised
   on a 2D canvas: convex mesh + back-face culling, quaternion poses, land exactly on the rolled face) and the
   playkit-journey-check / playkit-diceroll / playkit-coinflip components (layout, wording, hold-to-charge, difficulty
   line, natural 20 / natural 1, luck reroll). The same small renderer draws three convex solids:
     D20  — icosahedron (check: 三档难度, d20: 自定 DC)
     D6   — chamfered cube with pips
     coin — a 48-sided disc with a knurled rim, 正 / 反 struck on the two faces
   Material follows the player's palette (read from --ink / --bg / --acc on the canvas), so it sits right on dark and
   light looks. No WebGL: nothing to leak, and it does not count against Safari's context limit. ===== */
(function () {
  /* ---------- vectors and quaternions ([x, y, z, w]) ---------- */
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = v => { const l = Math.hypot.apply(null, v) || 1; return v.map(x => x / l); };
  const qmul = (a, b) => { const v = cross(a, b); return [v[0] + a[0] * b[3] + b[0] * a[3], v[1] + a[1] * b[3] + b[1] * a[3], v[2] + a[2] * b[3] + b[2] * a[3], a[3] * b[3] - dot(a, b)]; };
  const qrot = (q, p) => { const t = cross(q, p), c = cross(q, t); return [p[0] + 2 * (q[3] * t[0] + c[0]), p[1] + 2 * (q[3] * t[1] + c[1]), p[2] + 2 * (q[3] * t[2] + c[2])]; };
  const qaxis = (axis, angle) => { const u = unit(axis), s = Math.sin(angle / 2); return [u[0] * s, u[1] * s, u[2] * s, Math.cos(angle / 2)]; };
  function qslerp(a, b, t) {
    let c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    if (c < 0) { b = b.map(x => -x); c = -c; }
    if (c > .9995) return unit(a.map((x, i) => x + (b[i] - x) * t));
    const ang = Math.acos(Math.min(1, c)), s = Math.sin(ang);
    return a.map((x, i) => (x * Math.sin((1 - t) * ang) + b[i] * Math.sin(t * ang)) / s);
  }
  const TAU = Math.PI * 2;
  const mix = (a, b, t) => a + (b - a) * t;
  const rm = () => typeof RM !== 'undefined' && RM.matches;
  /* cubic-bezier easing, for the coin's own curve (mini-program: 2.2s cubic-bezier(.2,.62,.14,1)) */
  function bez(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    return x => { let t = x; for (let i = 0; i < 8; i++) { const f = ((ax * t + bx) * t + cx) * t - x, d = (3 * ax * t + 2 * bx) * t + cx; if (Math.abs(d) < 1e-6) break; t -= f / d; } return ((ay * t + by) * t + cy) * t; };
  }

  /* ---------- meshes: every face knows its outward normal and an "up", so marks can be drawn on it ---------- */
  function mkFace(points, value, up, normal) {
    const n = points.length, center = [0, 1, 2].map(i => points.reduce((s, p) => s + p[i], 0) / n);
    let nrm = normal || unit(cross(sub(points[1], points[0]), sub(points[2], points[0])));
    if (dot(nrm, center) < 0) nrm = nrm.map(x => -x);
    const u = up || unit(sub(points[0], center));
    return {points, center, normal: nrm, up: u, right: cross(u, nrm), value: value || 0, tone: 1};
  }
  /* turn a face to the camera (+z) with its "up" pointing up the screen */
  function orient(f) {
    const n = f.normal, q = n[2] < -.999999 ? [1, 0, 0, 0] : unit([n[1], -n[0], 0, 1 + n[2]]);
    const up = qrot(q, f.up);
    return qmul(qaxis([0, 0, 1], Math.atan2(up[0], up[1])), q);
  }
  function meshD20() {
    const phi = (1 + Math.sqrt(5)) / 2;
    const V = [[-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0], [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi], [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]].map(unit);
    const d2 = (a, b) => { const d = sub(a, b); return dot(d, d); }, edge = d2(V[0], V[1]), adj = (a, b) => Math.abs(d2(a, b) - edge) < 1e-8;
    const faces = [];
    for (let a = 0; a < 12; a++) for (let b = a + 1; b < 12; b++) for (let c = b + 1; c < 12; c++) {
      if (adj(V[a], V[b]) && adj(V[b], V[c]) && adj(V[c], V[a])) faces.push(mkFace([V[a], V[b], V[c]]));
    }
    /* opposite faces add up to 21, like a real d20 */
    let v = 1; faces.forEach(f => { if (f.value) return; f.value = v++; faces.find(o => dot(f.normal, o.normal) < -.999).value = 21 - f.value; });
    return {faces, size: 1, start: 20, axis: [1, 1.6, .4], edges: true, hop: t => Math.sin(Math.PI * t) * .28};
  }
  function meshD6() {
    const a = .66, b = .53, AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], faces = [];
    const P = (...terms) => [0, 1, 2].map(i => terms.reduce((s, [v, k]) => s + v[i] * k, 0));
    /* opposite faces add up to 7; +z is the 1 */
    const VAL = {'2,1': 1, '2,-1': 6, '1,1': 2, '1,-1': 5, '0,1': 3, '0,-1': 4};
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
      const n = AX[i], u = AX[(i + 1) % 3], w = AX[(i + 2) % 3];
      faces.push(mkFace([P([n, s * a], [u, b], [w, b]), P([n, s * a], [u, -b], [w, b]), P([n, s * a], [u, -b], [w, -b]), P([n, s * a], [u, b], [w, -b])], VAL[i + ',' + s], i === 1 ? AX[2] : AX[1]));
    }
    /* chamfers: twelve edge strips and eight corner triangles, so it reads as a moulded die and not a box */
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) for (const si of [1, -1]) for (const sj of [1, -1]) {
      const n1 = AX[i], n2 = AX[j], t = AX[3 - i - j];
      faces.push(mkFace([P([n1, si * a], [n2, sj * b], [t, b]), P([n1, si * a], [n2, sj * b], [t, -b]), P([n1, si * b], [n2, sj * a], [t, -b]), P([n1, si * b], [n2, sj * a], [t, b])]));
    }
    for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) faces.push(mkFace([[sx * a, sy * b, sz * b], [sx * b, sy * a, sz * b], [sx * b, sy * b, sz * a]]));
    /* it comes to rest tipped a little toward you, so the rolled face is the big one and two neighbours still show */
    const tilt = qmul(qaxis([1, 0, 0], .36), qaxis([0, 1, 0], .31));
    return {faces, size: 1.16, start: 1, tilt, axis: [1, .35, .6], edges: true,
      hop: t => t < .58 ? Math.sin(Math.PI * t / .58) * .5 : Math.sin(Math.PI * (t - .58) / .42) * .15};
  }
  function meshCoin() {
    const N = 48, th = .075, ring = z => Array.from({length: N}, (_, i) => [Math.cos(i / N * TAU), Math.sin(i / N * TAU), z]);
    const top = ring(th), bot = ring(-th), faces = [];
    faces.push(mkFace(top, 1, [0, 1, 0], [0, 0, 1]));     /* 正 */
    faces.push(mkFace(bot, 2, [0, -1, 0], [0, 0, -1]));   /* 反: struck upright once the coin has turned over its horizontal axis */
    for (let i = 0; i < N; i++) { const j = (i + 1) % N, f = mkFace([top[i], bot[i], bot[j], top[j]]); f.rim = true; f.tone = i % 2 ? .74 : 1; faces.push(f); }   /* knurled edge */
    return {faces, size: .8, sheen: true};
  }

  /* ---------- palette: the material is the page's ink, the marks are the page's ground ---------- */
  function readCols(el) {
    const p = s => { const m = String(s || '').match(/-?[\d.]+/g); if (!m || m.length < 3) return null; const k = /^color\(/.test(s) ? 255 : 1; return m.slice(0, 3).map(x => Math.max(0, Math.min(255, Number(x) * k))); };
    let cs = null; try { cs = el.isConnected ? getComputedStyle(el) : null; } catch (e) {}
    const ink = (cs && p(cs.color)) || [240, 240, 238], bg = (cs && p(cs.borderTopColor)) || [14, 14, 14], acc = (cs && p(cs.outlineColor)) || ink;
    const lum = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2], light = lum(ink) >= lum(bg);
    return {ink, bg, light, hi: light ? ink : bg, lo: light ? bg : ink, gold: Math.abs(lum(acc) - lum(bg)) > 46 ? acc : ink, sig: ink.join() + '|' + bg.join() + '|' + acc.join()};
  }
  const rgb = (c, a) => 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (a == null ? 1 : a) + ')';
  const FONT = '-apple-system,BlinkMacSystemFont,"PingFang SC","Helvetica Neue","Noto Sans SC",sans-serif';

  /* ---------- what is drawn on a face (local units: 60 = one mesh unit, x right, y down) ---------- */
  function paintD20(x, f, C) {
    x.fillStyle = rgb(C.bg); x.font = '700 24px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(String(f.value), 0, 1);
    if (f.value === 6 || f.value === 9) x.fillRect(-5, 13, 10, 1.6);
  }
  const PIPS = {1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8]};   /* 1 in the middle, 2 on the diagonal — as on a real die */
  function paintD6(x, f, C) {
    x.fillStyle = rgb(C.bg);
    (PIPS[f.value] || []).forEach(k => { x.beginPath(); x.arc((k % 3 - 1) * 16.5, (Math.floor(k / 3) - 1) * 16.5, f.value === 1 ? 7.4 : 5.6, 0, TAU); x.fill(); });
  }
  /* struck relief: the same shape three times — dark down-right, light up-left, the body in between */
  function relief(x, C, draw) {
    const body = C.ink.map((v, i) => mix(v, C.bg[i], .6));
    [[.55, .55, rgb(C.lo, .6)], [-.55, -.55, rgb(C.hi, .55)], [0, 0, rgb(body, .92)]].forEach(([dx, dy, col]) => { x.save(); x.translate(dx, dy); x.fillStyle = x.strokeStyle = col; draw(); x.restore(); });
  }
  function paintCoin(x, f, C) {
    const circle = (r, w, dash) => { x.beginPath(); x.arc(0, 0, r, 0, TAU); x.lineWidth = w; x.setLineDash(dash || []); x.stroke(); x.setLineDash([]); };
    relief(x, C, () => { circle(55.6, 2.6); circle(52.6, .7); circle(48.2, 3, [4.2, 1.8, 1.5, 1.8, 6, 2.4, 1.8, 1.8, 3.6, 2.1, 1.2, 1.8]); circle(44.2, .7); circle(41.2, 2, [1.8, 1.2, 4.8, 1.8, 1.2, 1.2, 3, 2.4, 1.2, 1.5]); circle(37.6, .7); });
    if (f.value === 2) relief(x, C, () => { for (let i = 0; i < 4; i++) { x.save(); x.rotate(i * Math.PI / 2 + Math.PI / 4); x.beginPath(); x.moveTo(0, -34); x.lineTo(2, -30.5); x.lineTo(0, -27); x.lineTo(-2, -30.5); x.closePath(); x.fill(); x.restore(); } });
    x.font = '800 40px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle';
    relief(x, C, () => x.fillText(f.value === 1 ? '正' : '反', 0, 1.5));
  }

  /* ---------- the canvas: one convex solid, perspective-projected, flat-shaded, with a soft contact shadow ---------- */
  function scene(canvas, mesh, paint) {
    const x = canvas.getContext('2d'), LIGHT = unit([-1, 2, 3]);
    let W = 0, H = 0, dpr = 1, C = readCols(canvas), last = null, dead = false, seen = false, misses = 0;
    function measure() {
      const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return false;
      const d = Math.min(window.devicePixelRatio || 1, 2);
      if (w !== W || h !== H || d !== dpr) { W = w; H = h; dpr = d; canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
      return true;
    }
    function draw(q, lift, o) {
      last = [q, lift, o]; if (dead || !measure()) return;
      o = o || {}; lift = lift || 0;
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
      const base = Math.min(H * .31, W * .33) * mesh.size, R = base * (o.scale || 1), cx = W / 2 + (o.dx || 0) * base, cy = H * .46 - lift * base;
      const proj = p => [cx + p[0] * R * 4 / (4 - p[2]), cy - p[1] * R * 4 / (4 - p[2])];
      /* contact shadow: smaller and fainter the higher the piece is off the table */
      x.save(); x.translate(W / 2 + (o.dx || 0) * base, H * .46 + base * 1.22); x.scale(base * (1 - Math.min(.5, lift * .5)), base * .18 * (1 - Math.min(.5, lift * .5)));
      const sh = x.createRadialGradient(0, 0, 0, 0, 0, 1), sa = (C.light ? .62 : .26) * (1 - Math.min(.6, lift * .7));
      sh.addColorStop(0, 'rgba(0,0,0,' + sa.toFixed(3) + ')'); sh.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = sh; x.fillRect(-1, -1, 2, 2); x.restore();
      const mat = o.gold ? C.gold : C.ink;
      mesh.faces.forEach(f => {
        const n = qrot(q, f.normal), c = qrot(q, f.center);
        if (dot(n, sub([0, 0, 4], c)) <= 0) return;
        const pts = f.points.map(p => proj(qrot(q, p))), L = Math.max(0, dot(n, LIGHT));
        x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]); x.closePath();
        /* light material (dark looks): the ink dimmed by the light; dark material (light looks): the ink lifted toward the ground */
        const col = C.light ? mat.map(v => v * (.36 + .62 * L) * f.tone) : mat.map((v, i) => mix(v, C.bg[i], .05 + .36 * L) * (f.tone < 1 ? .86 : 1));
        x.fillStyle = rgb(col); x.fill();
        if (f.rim) { x.strokeStyle = rgb(col); x.lineWidth = .7; x.stroke(); return; }
        if (mesh.sheen) { const g = x.createLinearGradient(cx - R, cy - R, cx + R, cy + R); g.addColorStop(0, rgb(C.hi, .3 * L + .06)); g.addColorStop(.5, rgb(C.hi, 0)); g.addColorStop(1, rgb(C.lo, .28)); x.fillStyle = g; x.fill(); }
        x.strokeStyle = rgb(C.hi, .28); x.lineWidth = .8; x.stroke();
        if (!f.value || !paint) return;
        const O = proj(c), RT = proj(qrot(q, f.center.map((v, j) => v + f.right[j] * .4))), DN = proj(qrot(q, f.center.map((v, j) => v - f.up[j] * .4)));
        x.save(); x.clip();
        x.transform((RT[0] - O[0]) / 24, (RT[1] - O[1]) / 24, (DN[0] - O[0]) / 24, (DN[1] - O[1]) / 24, O[0], O[1]);
        paint(x, f, C); x.restore();
      });
    }
    const redraw = () => { if (last) draw(last[0], last[1], last[2]); };
    function dispose() { if (dead) return; dead = true; clearInterval(iv); ro && ro.disconnect(); }
    /* gone from the page → stop everything; never reached the page → give up after a while */
    function alive() { if (dead) return false; if (canvas.isConnected) { seen = true; return true; } if (seen || ++misses > 600) { dispose(); return false; } return true; }
    const ro = window.ResizeObserver ? new ResizeObserver(redraw) : null; ro && ro.observe(canvas);
    /* palette switched while the piece sits still → repaint in the new colours */
    const iv = setInterval(() => { if (!alive() || !canvas.isConnected) return; const c = readCols(canvas); if (c.sig !== C.sig) { C = c; redraw(); } }, 600);
    return {draw, redraw, alive, dispose, refresh() { C = readCols(canvas); }};
  }

  /* ---------- a die: hold to charge, let go to throw, land on the rolled face (d20-renderer's phases) ---------- */
  const ROLL_MS = 220 * Math.PI, SETTLE_MS = 1150, HOLD_FULL_MS = 1400;
  function dieCtl(canvas, mesh, paint) {
    const sc = scene(canvas, mesh, paint), tilt = mesh.tilt || [0, 0, 0, 1];
    const targetOf = v => qmul(tilt, orient(mesh.faces.find(f => f.value === v)));
    let pose = targetOf(mesh.start), phase = '', t0 = 0, last = 0, raf = 0, charge = 0, gold = false, lift = 0, lift0 = 0, w0 = 10, from = pose, target = pose, onLand = null;
    const show = l => { lift = l; sc.draw(pose, l, {gold}); };
    function step(now) {
      raf = 0; if (!sc.alive() || !phase) return;
      const el = Math.max(0, now - t0), dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
      if (phase === 'charge') {
        /* the fuller the charge, the faster it spins, the higher it floats and the more it trembles */
        pose = qmul(qaxis(mesh.axis, (.03 + charge * .38) * 60 * dt), pose);
        show(mix(lift0, .06 + charge * .18 + Math.sin(el / 60) * .02 * charge, Math.min(1, el / 160)));
      } else if (phase === 'roll') {
        const k = Math.min(1, el / ROLL_MS);
        pose = qmul(qaxis(mesh.axis, mix(w0, 7.1, k) * dt), pose);
        show(mix(lift0, Math.abs(Math.sin(el / 220)) * .25, Math.min(1, el / 150)));
        if (k === 1) { phase = 'settle'; t0 = now; from = pose; }
      } else {
        const t = Math.min(1, el / SETTLE_MS), e = 1 - Math.pow(1 - t, 3);
        pose = qmul(qaxis(mesh.axis, 4 * Math.PI * (1 - e)), qslerp(from, target, e));
        show(mesh.hop(t));
        if (t === 1) { pose = target; phase = ''; show(0); const f = onLand; onLand = null; f && f(); return; }
      }
      raf = requestAnimationFrame(step);
    }
    const go = p => { phase = p; t0 = last = performance.now(); if (!raf) raf = requestAnimationFrame(step); };
    show(0);
    return {
      /* 0–1; the first call starts the spin, later calls only change how hard it is charged */
      charge(level) { charge = Math.max(0, Math.min(1, Number(level) || 0)); if (rm() || phase === 'charge' || phase === 'roll' || phase === 'settle') return; gold = false; lift0 = lift; sc.refresh(); go('charge'); },
      /* resolves when the die has come to rest showing `value` */
      throwTo(value, immediate) {
        target = targetOf(value); gold = false; sc.refresh();
        return new Promise(res => {
          if (immediate) { phase = ''; pose = target; charge = 0; show(0); res(); return; }
          onLand = res; w0 = mix(10, 26, charge); lift0 = lift; charge = 0; go('roll');
        });
      },
      setGold(on) { gold = !!on; if (!phase) show(0); },
      dispose() { phase = ''; sc.dispose(); },
    };
  }

  /* ---------- the coin: turns over its horizontal axis (that is a toss; around the vertical one is a spinning top) ---------- */
  const FLIP_MS = 2200, FLIP_EASE = bez(.2, .62, .14, 1);
  function coinCtl(canvas) {
    const mesh = meshCoin(), sc = scene(canvas, mesh, paintCoin), QY = qaxis([0, 1, 0], -.16), REST = -.2;
    let ang = REST, phase = '', t0 = 0, last = 0, raf = 0, a0 = 0, a1 = 0, onLand = null;
    const show = (l, s) => sc.draw(qmul(QY, qaxis([1, 0, 0], ang)), l, {scale: s});
    function step(now) {
      raf = 0; if (!sc.alive() || !phase) return;
      const el = Math.max(0, now - t0), dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
      if (phase === 'idle') { ang += dt * TAU / 9; show(0, 1); }      /* at rest it turns slowly, so you can see it has two sides */
      else {
        const t = Math.min(1, el / FLIP_MS); ang = a0 + (a1 - a0) * FLIP_EASE(t);
        /* up off the table and toward you, back down by 70 % of the time, one small bounce, then the last slow half-turn */
        const u = t / .7, arc = t < .7 ? 4 * u * (1 - u) : Math.sin(Math.PI * (t - .7) / .3) * .07;
        show(arc * .6, 1 + arc * .14);
        if (t === 1) { ang = a1 % TAU; phase = ''; show(0, 1); const f = onLand; onLand = null; f && f(); return; }
      }
      raf = requestAnimationFrame(step);
    }
    const go = p => { phase = p; t0 = last = performance.now(); if (!raf) raf = requestAnimationFrame(step); };
    show(0, 1); if (!rm()) go('idle');
    return {
      flip(tails, immediate) {
        sc.refresh();
        return new Promise(res => {
          const end = (tails ? Math.PI : 0) + REST;
          if (immediate) { phase = ''; ang = end; show(0, 1); res(); return; }
          /* 6–8 full turns, a different count each time, then the face that was drawn */
          a0 = ang; a1 = (Math.ceil(a0 / TAU) + 6 + Math.floor(Math.random() * 3)) * TAU + end; onLand = res; go('flip');
        });
      },
      dispose() { phase = ''; sc.dispose(); },
    };
  }

  /* ---------- shared bits of UI ---------- */
  const stageOf = label => { const cv = h('canvas', {class: 'd3-cv', role: 'img', 'aria-label': label}); return [h('div', {class: 'd3-stage'}, cv), cv]; };
  /* the piece lands with a little squash, on the project's own springs */
  const thud = el => { if (rm() || typeof SPR === 'undefined') return; SPR.set(el, {x: 1.07, y: .93, vx: 0, vy: 0}); springTo(el, 1, 1, 300, 11); };
  const luckNow = () => { try { return typeof ST === 'function' && typeof S !== 'undefined' && S ? ST().luck : 0; } catch (e) { return 0; } };
  const d20Roll = () => 1 + Math.floor(Math.random() * 20);
  const trackPct = n => Math.max(0, Math.min(100, (Number(n) - 1) / 19 * 100));   /* 1–20 along the line; a total past 20 sits at the end */
  const signed = n => (n < 0 ? '−' : '+') + Math.abs(n);

  /* ---------- D20 check (journey-check): tiers or one fixed DC → hold to roll → result → luck reroll ---------- */
  function d20Game(box, d, api, tiers) {
    const attr = d.attr || [], name = attr[0] || '属性', bonus = Number(attr[1]) || 0;
    let tier = tiers ? Math.min(1, tiers.length - 1) : -1, dc = Number(tiers ? tiers[tier][1] : d.dc) || 10;
    let state = 'ready', holdAt = 0, holdTimer = 0, released = 0;
    const root = h('div', {class: 'd3 d3-check'});
    root.append(h('div', {class: 'd3-kick', text: '检定 · ' + name}));

    /* difficulty: three tiers to choose from (check) or the one line the author set (d20) */
    let tiersEl = null;
    const dcMark = h('b', {text: String(dc)}), dcEl = h('div', {class: 'd3-dc', style: {left: trackPct(dc) + '%'}}, dcMark);
    const setTier = i => { if (state !== 'ready') return; tier = i; dc = Number(tiers[i][1]); dcEl.style.left = trackPct(dc) + '%'; dcMark.textContent = String(dc);
      tiersEl.querySelectorAll('.d3-tier').forEach((b, j) => { b.classList.toggle('is-on', j === i); b.setAttribute('aria-checked', String(j === i)); }); vibrate(6); };
    if (tiers) {
      tiersEl = h('div', {class: 'd3-tiers', role: 'radiogroup', 'aria-label': '难度'}, ...tiers.map(([label, v], i) =>
        h('button', {class: 'd3-tier' + (i === tier ? ' is-on' : ''), type: 'button', role: 'radio', 'aria-checked': String(i === tier), onclick: () => setTier(i)}, h('span', {text: label}), h('small', {text: 'DC ' + v}))));
      root.append(tiersEl);
    } else root.append(h('div', {class: 'd3-meta'}, h('span', {text: '普通'}), h('span', {text: 'DC ' + dc}), h('span', {text: '加值 ' + signed(bonus)})));

    /* difficulty line: the tick is the DC, the bar grows to the total once the die has stopped */
    const fill = h('i', {class: 'd3-fill'});
    root.append(h('div', {class: 'd3-track', 'aria-hidden': 'true', 'data-noink': '1'}, h('div', {class: 'd3-bar'}, h('div', {class: 'd3-clip'}, fill), dcEl),
      h('div', {class: 'd3-ticks'}, ...[1, 5, 10, 15, 20].map(n => h('span', {text: String(n), style: {left: trackPct(n) + '%'}})))));

    const [stage, cv] = stageOf('二十面骰');
    root.append(stage);
    const out = h('div', {class: 'd3-out', 'aria-live': 'polite'});
    const modRows = () => { const l = luckNow(); return h('div', {class: 'd3-mods'}, h('div', {class: 'd3-mods__k', text: '加值'}),
      h('div', {class: 'd3-mod'}, h('span', {text: name}), h('b', {text: signed(bonus)})),
      h('div', {class: 'd3-mod'}, h('span', {text: '幸运值'}), h('b', {text: l > 0 ? l + ' 点 · 失败可重掷' : '0 点'}))); };
    out.append(modRows());
    root.append(out);

    const label = h('span', {class: 'd3-roll__t', text: '按住摇骰，松手掷出'});
    const btn = h('button', {class: 'sbtn2 pri w d3-roll', type: 'button', 'aria-label': '掷骰：按住蓄力后松手，或直接轻点'}, h('i', {class: 'd3-charge'}), label);
    root.append(btn);
    box.append(root);
    const die = dieCtl(cv, meshD20(), paintD20);

    const holdTick = () => { if (!holdAt || !btn.isConnected) return; die.charge((performance.now() - holdAt) / HOLD_FULL_MS); holdTimer = setTimeout(holdTick, 60); };
    btn.addEventListener('pointerdown', e => { if (state !== 'ready' || e.button > 0) return; try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      holdAt = performance.now(); btn.classList.add('is-hold'); label.textContent = '摇……松手掷出'; vibrate(8); holdTick(); });
    const holdEnd = () => { if (!holdAt) return; clearTimeout(holdTimer); die.charge((performance.now() - holdAt) / HOLD_FULL_MS); holdAt = 0; btn.classList.remove('is-hold'); released = performance.now(); throwNow(); };
    btn.addEventListener('pointerup', holdEnd); btn.addEventListener('pointercancel', holdEnd);
    /* a plain tap, the keyboard and screen readers roll too; the click that follows a release is the same throw, not a second one */
    btn.addEventListener('click', () => { if (released && performance.now() - released < 500) return; throwNow(); });
    btn.addEventListener('contextmenu', e => e.preventDefault());
    stage.addEventListener('click', () => throwNow());

    function throwNow() {
      if (state !== 'ready') return; state = 'rolling';
      tiersEl && tiersEl.classList.add('is-lock'); tiersEl && tiersEl.querySelectorAll('.d3-tier').forEach(b => { b.disabled = true; });
      btn.disabled = true; label.textContent = '骰子在转…'; out.replaceChildren(); cv.setAttribute('aria-label', '二十面骰旋转中');
      vibrate(20); const r = d20Roll(); die.throwTo(r, rm()).then(() => landed(r));
    }
    function landed(r) {
      if (!box.isConnected) return;
      state = 'landed'; btn.remove();
      const tot = r + bonus, crit = r === 20, fumble = r === 1, ok = crit || (!fumble && tot >= dc), diff = tot - dc;
      die.setGold(crit); stage.classList.toggle('is-crit', crit); stage.classList.toggle('is-fumble', fumble); thud(cv);
      cv.setAttribute('aria-label', '骰点 ' + r);
      fill.style.transform = 'translateX(' + (trackPct(tot) - 100) + '%)'; fill.className = 'd3-fill ' + (ok ? 'is-ok' : 'is-no'); dcEl.classList.toggle('is-ok', ok); dcEl.classList.toggle('is-no', !ok);
      const b = v => h('b', {text: String(v)});
      const nat = crit ? (tot >= dc ? '天然 20' : '天然 20 · 不看点数，直接成功') : fumble ? (tot < dc ? '天然 1 · 手滑了' : '天然 1 · 手滑了，直接失败') : '';
      const verdict = crit ? '大成功' : fumble ? '大失败' : diff > 0 ? '过线 ' + diff + ' 点' : diff === 0 ? '正好过线' : '差 ' + (-diff) + ' 点';
      out.replaceChildren(h('div', {class: 'd3-total', text: String(tot)}),
        h('div', {class: 'd3-line', 'aria-label': '骰面 ' + r + '，' + name + '加值 ' + bonus + '，总数 ' + tot + '，难度 ' + dc}, '骰面 ', b(r), bonus < 0 ? ' − ' : ' + ', name + ' ', b(Math.abs(bonus)), ' = ', b(tot), tot >= dc ? ' ≥ ' : ' < ', 'DC ', b(dc)),
        h('div', {class: 'd3-verdict ' + (ok ? 'is-ok' : 'is-no'), text: verdict}));
      if (nat) out.firstChild.after(h('div', {class: 'd3-nat' + (crit ? ' is-crit' : ''), text: nat}));
      const beat = rm() ? 120 : 720;
      const finish = () => { if (state !== 'landed' || !box.isConnected) return; state = 'settled'; const a = root.querySelector('.d3-acts'); a && a.remove(); const hn = out.querySelector('.d3-hint'); hn && hn.remove();
        if (ok) api.ok(crit ? '天然 20，大成功！' : '检定成功，' + (diff === 0 ? '正好过线' : '过线 ' + diff + ' 点'), 'D20 ' + tot);
        else api.ok(fumble ? '天然 1。失败了，但故事继续' : '失败了，但故事继续', 'D20 失败', true); };
      const luck = luckNow();
      if (ok || luck <= 0) { setTimeout(finish, beat); return; }
      /* failed with luck left: spend one point for another throw, or take the result (a failure still moves the story on) */
      vibrate(40);
      out.append(h('div', {class: 'd3-hint', text: '还剩 ' + luck + ' 点幸运值，可以花 1 点重掷'}));
      root.append(h('div', {class: 'acts d3-acts'}, sbtn('用 1 点幸运值重掷', () => reroll(), 'd3-reroll'), sbtn('接受结果', finish, 'pri d3-accept')));
    }
    function reroll() {
      if (state !== 'landed') return;
      const a = root.querySelector('.d3-acts');
      if (luckNow() <= 0 || !statAdd('luck', -1, '重掷')) { a && a.remove(); toast('幸运值用完了'); return; }
      state = "rolling"; a && a.remove();
      stage.classList.remove('is-crit', 'is-fumble'); fill.style.transform = ''; fill.className = 'd3-fill'; dcEl.classList.remove('is-ok', 'is-no');
      out.replaceChildren(h('div', {class: 'd3-hint d3-hint--mid', text: '花掉 1 点幸运值，再掷一次…'})); cv.setAttribute('aria-label', '二十面骰旋转中');
      vibrate(20); const r = d20Roll(); die.throwTo(r, rm()).then(() => landed(r));
    }
  }
  KIT.check = function (box, d, api) { d20Game(box, d, api, (d.dcs && d.dcs.length ? d.dcs : [['简单', 8], ['中等', 12], ['困难', 16]])); };

  /* ---------- 自定 DC: the same die against one line the author set ---------- */
  KIT_LABEL.d20 = '自定 DC 检定';
  if (!KIT_GROUPS[4][1].includes('d20')) KIT_GROUPS[4][1].push('d20');
  DEMO.d20 = () => ({title: '看清门楣上那行褪色的字？', dc: 13, attr: ['观察', 1]});
  KIT.d20 = function (box, d, api) { d20Game(box, d, api, null); };

  /* ---------- D6 (diceroll, the in-story composition): a row with one die and one button ---------- */
  KIT.dice = function (box, d, api) {
    const tasks = d.tasks || [], root = h('div', {class: 'd3 d3-dice'}), [stage, cv] = stageOf('六面骰');
    const out = h('div', {class: 'd3-out d3-out--short', 'aria-live': 'polite'}, h('div', {class: 'd3-sub', text: '点一下骰子或按钮，把它扔出去'}));
    let rolling = false;
    const btn = sbtn('掷骰子', () => roll(), 'pri w');
    stage.classList.add('d3-stage--tap'); stage.addEventListener('click', () => roll());
    root.append(stage, out, btnRow(btn)); box.append(root);
    const die = dieCtl(cv, meshD6(), paintD6);
    function roll() {
      if (rolling) return; rolling = true; btn.disabled = true; btn.textContent = '掷出去了…'; stage.classList.remove('d3-stage--tap'); cv.setAttribute('aria-label', '骰子旋转中');
      vibrate(20); const n = 1 + Math.floor(Math.random() * 6);
      die.throwTo(n, rm()).then(() => { if (!box.isConnected) return; thud(cv); cv.setAttribute('aria-label', '骰点 ' + n);
        out.replaceChildren(h('div', {class: 'd3-total', text: String(n)})); btn.parentNode && btn.parentNode.remove();
        setTimeout(() => { if (box.isConnected) api.ok('掷到 ' + n + (tasks[n - 1] ? '：' + tasks[n - 1] : ''), '骰子 ' + n); }, rm() ? 120 : 520); });
    }
  };

  /* ---------- coin (coinflip): toss once, take the result ---------- */
  KIT.coin = function (box, d, api) {
    const root = h('div', {class: 'd3 d3-coin'}), [stage, cv] = stageOf('硬币');
    const big = h('div', {class: 'd3-big', text: '正面还是反面？'}), lab = h('div', {class: 'd3-lab', text: '正面 · ' + (d.heads || '') + '\n反面 · ' + (d.tails || '')});
    let flipping = false;
    const btn = sbtn('抛硬币', () => flip(), 'pri w');
    stage.classList.add('d3-stage--tap', 'd3-stage--coin'); stage.addEventListener('click', () => flip());
    root.append(stage, h('div', {class: 'd3-out d3-out--short', 'aria-live': 'polite'}, big, lab), btnRow(btn)); box.append(root);
    const coin = coinCtl(cv);
    function flip() {
      if (flipping) return; flipping = true; btn.disabled = true; btn.textContent = '翻着…'; stage.classList.remove('d3-stage--tap'); big.textContent = '翻着…'; lab.textContent = ''; cv.setAttribute('aria-label', '硬币翻转中');
      vibrate(20); const heads = Math.random() < .5;
      coin.flip(!heads, rm()).then(() => { if (!box.isConnected) return; thud(cv); cv.setAttribute('aria-label', heads ? '正面朝上' : '反面朝上');
        big.textContent = heads ? '正面' : '反面'; big.classList.add('d3-pop'); btn.parentNode && btn.parentNode.remove();
        setTimeout(() => { if (box.isConnected) api.ok(heads ? '正面：' + d.heads : '反面：' + d.tails, heads ? '正面' : '反面'); }, rm() ? 120 : 520); });
    }
  };
})();
