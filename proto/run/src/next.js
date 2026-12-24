/* 罗盘卡：去一站从头到尾只有这一件东西。
   它平时是左上角的罗盘；该走了，罗盘自己长成一张小卡；正文读到底，它从罗盘飞下来，落在最后一句后面。
   三个地方是同一个元素（.nc），所以永远不会同时出现两张。
   外形不是贴图：每一帧按四条边的位置重新画一条轮廓，圆的罗盘和方的卡是同一条线。
   四条边、针各是一根弹簧，半路改主意也接得上，不会跳。 */
const NEXT = (() => {
  const still = () => DICE.still(), D0 = 46, GAP = 6, IDLE = 6000, READ = 3000, SCROLL = 14, WALK_M = 80;
  const W = () => ph().offsetWidth, z = () => ph().getBoundingClientRect().width / W(), rel = (e, o) => { const r = e.getBoundingClientRect(), k = o.getBoundingClientRect(), q = z(); return {x: (r.left - k.left) / q, y: (r.top - k.top) / q, w: r.width / q, h: r.height / q}; };
  /* 弹簧：w 是快慢，c 是阻尼（1 = 不回弹），late 是晚多久动（毫秒） */
  const OPEN = {b: [23, .8, 0], t: [22, .92, 35], r: [20, .88, 50], l: [22, 1, 0]}, SHUT = {r: [32, 1, 0], b: [31, 1, 15], t: [33, 1, 30], l: [32, 1, 0]}, FLY = {t: [15, .88, 0], b: [15.5, .84, 20], r: [18, .9, 0], l: [16, 1, 0]}, PIN = [10.5, .34];
  const step = (c, dt) => { const a = c.w * c.w * (c.to - c.x) - 2 * c.c * c.w * c.v; c.v += a * dt; c.x += c.v * dt; };
  let held = null; const now = () => held == null ? performance.now() : held;   /* 截连拍用：NEXT.adv(毫秒) 手动往前走 */
  let C = null; /* 当前这一章的那一张 */

  /* ---------- 轮廓 ---------- */
  const f1 = v => v.toFixed(1), NOI = Array.from({length: 512}, (_, i) => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); }), noi = x => { const i = Math.floor(x), t = x - i, a = NOI[i & 511], b = NOI[(i + 1) & 511]; return a + (b - a) * t * t * (3 - 2 * t); };
  function round(w, h, r, cut) { const q = r * (1 - .5523 * (1 - cut) - cut / 3), P = (x, y) => f1(x) + ' ' + f1(y);   /* cut 0 = 圆角，1 = 切角，中间连续 */
    const c1 = r - q, a = r - c1; return `M${P(r, 0)}L${P(w - r, 0)}C${P(w - a, cut * c1)} ${P(w - cut * c1, a)} ${P(w, r)}L${P(w, h - r)}C${P(w - cut * c1, h - a)} ${P(w - a, h - cut * c1)} ${P(w - r, h)}L${P(r, h)}C${P(a, h - cut * c1)} ${P(cut * c1, h - a)} ${P(0, h - r)}L${P(0, r)}C${P(cut * c1, a)} ${P(a, cut * c1)} ${P(r, 0)}Z`; }
  /* 旧地图的撕边：上边和左边裁得齐，右边和下边是撕开的，右下角少一块。毛边跟着位置走，长大的时候像在一路撕开 */
  function torn(w, h, r, k, inset) { const p = [], n = (s, a) => ((noi(s * .17 + a) - .5) * 5 + (noi(s * .61 + a * 3) - .5) * 2.6) * k, add = (x, y) => p.push(f1(x) + ' ' + f1(y)), R = r, i = inset || 0, bite = 15 * k;
    const arc = (cx, cy, a0) => { for (let j = 0; j <= 5; j++) { const a = a0 + j / 5 * Math.PI / 2; add(cx + Math.cos(a) * (R - i), cy + Math.sin(a) * (R - i)); } };
    arc(R, R, Math.PI); for (let x = R + 7; x < w - R; x += 7) add(x, i + n(x, 9) * .22 + .6 * k);
    arc(w - R, R, -Math.PI / 2); for (let y = R + 4; y < h - R - bite; y += 4) add(w - i - 1.8 * k + n(y, 31) * .8, y);
    if (k > .02) { add(w - i - 2 * k - bite * .3, h - R - bite * .75); add(w - i - bite * .75, h - bite * .62 - R * .6); add(w - R - bite * 1.25, h - i - bite * .2); } else arc(w - R, h - R, 0);
    for (let x = w - R - bite * 1.5; x > R; x -= 4) add(x, h - i - 2 * k + n(x, 57) * .9);
    arc(R, h - R, Math.PI / 2); return 'M' + p.join('L') + 'Z'; }
  const RAD = {stardust: [26, 0], survival: [9, 0], cyber: [14, 1], paper: [3, 0]};
  function outline(c, w, h, k, inset) { const lk = ph().dataset.look, [r1, cut] = RAD[lk] || RAD.stardust, r = lerp(D0 / 2, r1, k); return lk === 'paper' ? torn(w, h, r, k, inset) : round(w, h, Math.min(r, w / 2, h / 2), cut * k); }

  /* ---------- 罗盘盘面：四套材料各一张，都是 60 的盘子 ---------- */
  const tick = (n, r0, r1, skip) => Array.from({length: n}, (_, i) => { if (skip && i % skip === 0) return ''; const a = i / n * 6.2832, s = Math.sin(a), c = -Math.cos(a); return `M${f1(30 + s * r0)} ${f1(30 + c * r0)}L${f1(30 + s * r1)} ${f1(30 + c * r1)}`; }).join('');
  const FACE = {
    stardust: `<circle class="a" cx="30" cy="30" r="24.500"/><path class="t" d="${tick(48, 22, 23.4, 4)}"/><path class="n" d="${tick(12, 20.6, 23.6)}"/><path class="u" d="M30 2.600 32.600 7.400H27.400Z"/>`,
    paper: `<circle class="a" cx="30" cy="30" r="25"/><circle class="t" cx="30" cy="30" r="22.600"/><path class="r" d="M30 9 32.800 27.200 45 15 32.800 27.200 51 30 32.800 32.800 45 45 32.800 32.800 30 51 27.200 32.800 15 45 27.200 32.800 9 30 27.200 27.200 15 15 27.200 27.200Z"/><path class="n" d="${tick(32, 22.8, 24.8)}"/><path class="u" d="M30 1.800 33 7.600 30 6.200 27 7.600Z"/>`,
    survival: `<circle class="a" cx="30" cy="30" r="25.500"/><circle class="i" cx="30" cy="30" r="22"/><path class="t" d="${tick(36, 19, 21.6, 9)}"/><path class="n" d="${tick(4, 16.4, 21.6)}"/><path class="u" d="M27.400 1.600H32.600V7H27.400Z"/>`,
    cyber: `<path class="a" d="M30 5A25 25 0 0 1 53.500 21.500M55 30A25 25 0 0 1 38.500 53.500M30 55A25 25 0 0 1 6.500 38.500M5 30A25 25 0 0 1 21.500 6.500"/><path class="t" d="${tick(24, 19, 21, 6)}"/><path class="n" d="${tick(4, 16, 21)}"/><path class="u" d="M30 1.500 33 6.500H27Z"/>`
  };
  const PINS = {
    stardust: '<path class="p" d="M30 9.500 33.400 30H26.600Z"/><path class="q" d="M30 47 26.600 30H33.400Z"/><circle class="c" cx="30" cy="30" r="1.800"/>',
    paper: '<path class="p" d="M30 8.500C31.200 17 33 24 34 30H26C27 24 28.800 17 30 8.500Z"/><path class="q" d="M30 49C28.900 42 27 36 26 30H34C33 36 31.100 42 30 49Z"/><circle class="c" cx="30" cy="30" r="2.200"/>',
    survival: '<path class="p" d="M30 10 35 25 34 32H26L25 25Z"/><path class="q" d="M27.200 32H32.800L32 46H28Z"/><circle class="c" cx="30" cy="30" r="4.600"/><path class="s" d="M27.400 28.200 32.600 31.800"/>',
    cyber: '<path class="p" d="M30 9 36 27 30 23.500 24 27Z"/><path class="q" d="M30 33V46"/><circle class="c" cx="30" cy="30" r="2.400"/>'
  };

  /* ---------- 盘子底下那一角地图：人在盘心，路往外走 ---------- */
  function chart(c) {
    const L = cityLayout(S.g), i = S.si, A = L.stopPts[Math.min(i, L.stopPts.length - 1)], s = .46, cx = c.pad + c.ds / 2, cy = c.h / 2, w = c.w, h0 = c.h, X = p => cx + (p.x - A.x) * s, Y = p => cy + (p.y - A.y) * s, seg = []; const on = p => X(p) > -90 && X(p) < w + 90 && Y(p) > -90 && Y(p) < h0 + 90;
    if (L.J) for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const p = L.J[a][b]; [[a + 1, b], [a, b + 1]].forEach(([m, n]) => { if (m >= N || n >= N) return; const q = L.J[m][n]; if (on(p) || on(q)) seg.push(`M${f1(X(p))} ${f1(Y(p))}L${f1(X(q))} ${f1(Y(q))}`); const u = {x: (p.x + q.x) / 2, y: (p.y + q.y) / 2}, k = L.J[Math.min(N - 1, m === a ? a + 1 : a)][Math.min(N - 1, m === a ? b : b + 1)]; if (on(u)) c.fine.push(`M${f1(X(u))} ${f1(Y(u))}L${f1(X(u) + (k.x - p.x) * s)} ${f1(Y(u) + (k.y - p.y) * s)}`); }); }
    const d0 = routeDist(L, i), d1 = routeDist(L, i + 1), pts = [routePos(L, d0)]; L.cum.forEach((d, j) => { if (d > d0 + .01 && d < d1 - .01) pts.push(L.path[j]); }); pts.push(routePos(L, d1));
    return {streets: seg.join(''), fine: c.fine.join(''), route: 'M' + pts.map(p => f1(X(p)) + ' ' + f1(Y(p))).join('L')};
  }
  /* 下一站在哪一边：从现在这一站看过去的方位，正上方是北 */
  const bearing = () => { const L = cityLayout(S.g), a = L.stopPts[Math.min(S.si, L.stopPts.length - 1)], b = L.stopPts[Math.min(S.si + 1, L.stopPts.length - 1)]; return Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI + 90; };

  /* ---------- 一张卡 ---------- */
  const cur = () => { const s = S && S.next(); return s && s.ci === S.ci && !S.inEnding ? s : null; }, home = () => !!(S && (S._home || (S.route[S.ci] || {}).home)), loc = () => !S ? 'far' : S._walk ? 'near' : S._noloc ? 'noloc' : 'far';
  const mins = st => Math.max(1, Math.ceil(st.m / WALK_M));
  const busy = () => !SCR || !C || JN.X() || S._sheetOpen || SCR.classList.contains('cin') || SCR.classList.contains('in-ai') || document.querySelector('#ph.dz-on,#ph.jn-on,#ph.bb-on,#ph .sheetw,#ph .shw,#ph .popw,#ph .walk,#ph .gfull,#ph .rwd,#ph .toast,#ph .lbx,#ph .nc-far') || [...SCR.querySelectorAll('.eggb')].some(e => e.offsetWidth);
  const talking = () => !!(SCR && SCR.querySelector('.pt__bub.on'));

  function mount(scr) {
    const rd = scr.querySelector('.rd'), nav = scr.querySelector('.navbox'); if (!rd || !nav) return null;
    const NSV = 'http://www.w3.org/2000/svg', svg = (c, html) => { const e = document.createElementNS(NSV, 'svg'); e.setAttribute('class', c); e.setAttribute('aria-hidden', 'true'); e.innerHTML = html; return e; };
    const lk = ph().dataset.look, face = svg('nc__face', FACE[lk] || FACE.stardust), pin = svg('nc__pin', PINS[lk] || PINS.stardust); [face, pin].forEach(e => e.setAttribute('viewBox', '0 0 60 60'));
    const map = svg('nc__map', '<path class="f"/><path class="m"/>'), way = svg('nc__map nc__way', '<path class="g"/>'), rim = svg('nc__rim', '<defs><linearGradient id="ncg" x1="0" y1="0" x2="1" y2="1"><stop offset="0"/><stop offset=".45"/><stop offset="1"/></linearGradient></defs><path/><path/>');
    const dial = h('button', {class: 'nc__dial', type: 'button'}, face, h('i', {class: 'nc__here'}), pin), name = h('b', {class: 'nc__n'}), time = h('span', {class: 'nc__m'}), go = h('button', {class: 'nc__go', type: 'button'}), me = h('button', {class: 'nc__me', type: 'button', text: '我到了'});
    const clip = h('div', {class: 'nc__clip'}, h('div', {class: 'nc__skin'}), map, way, h('div', {class: 'nc__in'}, h('div', {class: 'nc__t'}, name, time), h('div', {class: 'nc__a'}, me, go)), dial), el = h('div', {class: 'nc', 'data-m': 'dial'}, h('i', {class: 'nc__sh'}), clip, rim), lab = h('span', {class: 'nc__lab', 'aria-hidden': 'true'});
    const c = {scr, rd, nav, el, clip, dial, pin, map, way, rim, name, time, go, me, lab, mode: 'dial', st: null, w: 0, h: 88, ds: 60, pad: 13, ch: {}, a: {x: 0, v: 0, to: 0, w: PIN[0], c: PIN[1]}, raf: 0, seen: 0, fine: []};
    nav.classList.add('has-nc'); scr.append(h('i', {class: 'nc-seat'}), lab, el); rest(c, true);
    go.onclick = e => { e.stopPropagation(); loc() === 'near' ? enter(c) : leave(c); }; me.onclick = e => { e.stopPropagation(); enter(c); };
    dial.onclick = e => { e.stopPropagation(); if (c.st && !home() && c.mode === 'dial') { c.by = 1; return open(c); } if (c.mode !== 'dial' && loc() === 'near') return enter(c); mapPopup(); };
    el.addEventListener('click', e => { if (c.mode !== 'dial' && loc() === 'near' && !e.target.closest('button')) enter(c); });
    el.addEventListener('pointerdown', () => { c.touch = performance.now(); el.classList.add('is-down'); }); ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => el.addEventListener(n, () => el.classList.remove('is-down')));
    scr.addEventListener('pointerdown', e => { if (c.mode === 'open' && !e.target.closest('.nc')) { shut(c); if (!e.target.closest('.tophd,.hud2,.pt')) c.eat = performance.now(); } }, true); scr.addEventListener('click', e => { if (performance.now() - (c.eat || -1e9) < 600) { c.eat = 0; e.stopPropagation(); e.preventDefault(); } }, true);   /* 点别处只是收起来，不顺手点开底下的图 */
    rd.addEventListener('scroll', () => { const y = rd.scrollTop; if (c.mode === 'open') { if (Math.abs(y - c.y0) > SCROLL) shut(c); } else c.y0 = c.y0 == null ? y : c.y0; if (y > c.top0 + 24) c.moved = 1; c.last = performance.now(); place(c); }, {passive: true});
    return c;
  }
  /* 四条边现在该在哪儿 */
  const seat = c => { const r = rel(c.nav, c.scr); return {l: 16, t: r.y, r: 16 + D0, b: r.y + D0}; };
  const slot = c => c.st && c.rd.querySelector('.nx[data-i="' + c.st.i + '"].is-seat');
  function goal(c) { const s = seat(c); if (c.mode === 'dial') return s; if (c.mode === 'open') return {l: 16, r: 16 + c.w, t: s.b + GAP, b: s.b + GAP + c.h}; const e = slot(c); if (!e) return s; const q = rel(e, c.scr); return {l: q.x, r: q.x + c.w, t: q.y, b: q.y + c.h}; }
  function rest(c, first) { const g = goal(c); 'ltrb'.split('').forEach(k => { c.ch[k] = {x: g[k], v: 0, to: g[k], w: 16, c: 1, at: 0}; }); paint(c); if (first) { c.a.x = c.a.to = 0; turn(c); } }
  function run(c, P) { const g = goal(c), t = now(); unseat(c); for (const k in P) Object.assign(c.ch[k], {to: g[k], w: P[k][0], c: P[k][1], at: t + P[k][2]}); c.moving = 1; if (still()) { rest(c); c.moving = 0; settled(c); return turnTo(c); } kick(c); }
  const kick = c => { if (!c.raf && held == null) { c.t = now(); c.raf = requestAnimationFrame(() => tickc(c)); } };
  function tickc(c) {
    c.raf = 0; if (!c.el.isConnected) return; const n = now(), dt = Math.min(.05, (n - c.t) / 1000); c.t = n; let more = 0;
    if (c.moving) { if (c.mode === 'end') { const g = goal(c); 'ltrb'.split('').forEach(k => { c.ch[k].x += g[k] - c.ch[k].to; c.ch[k].to = g[k]; }); }
      const m = Math.max(1, Math.ceil(dt / .004)); let rest_ = 1; for (const k in c.ch) { const q = c.ch[k]; if (n >= q.at) for (let i = 0; i < m; i++) step(q, dt / m); if (n < q.at || Math.abs(q.to - q.x) > .3 || Math.abs(q.v) > 6) rest_ = 0; }
      if (rest_) { 'ltrb'.split('').forEach(k => { c.ch[k].x = c.ch[k].to; c.ch[k].v = 0; }); c.moving = 0; settled(c); } else more = 1; paint(c); }
    const a = c.a; if (Math.abs(a.to - a.x) > .15 || Math.abs(a.v) > 1.5) { const m = Math.max(1, Math.ceil(dt / .004)); for (let i = 0; i < m; i++) step(a, dt / m); more = 1; } else { a.x = a.to; a.v = 0; } turn(c);
    if (more) kick(c);
  }
  const turn = c => { c.pin.style.transform = `rotate(${c.a.x.toFixed(2)}deg)`; };
  /* 针：转过去的时候带着惯性，过头一点再回来；没有定位就不转 */
  function turnTo(c, push) { if (!c.st || loc() === 'noloc' || home()) return; let b = bearing(); while (b - c.a.x > 180) b -= 360; while (b - c.a.x < -180) b += 360; c.a.to = b; if (still()) { c.a.x = b; c.a.v = 0; return turn(c); } if (push) c.a.v += push * (Math.abs(b - c.a.x) < 20 ? 1 : 0); kick(c); }
  function paint(c) {
    const {l, t, r, b} = c.ch, w = Math.max(D0 * .8, r.x - l.x), hh = Math.max(D0 * .8, b.x - t.x), kh = clamp((hh - D0) / Math.max(1, c.h - D0), 0, 1), kw = clamp((w - D0) / Math.max(1, c.w - D0), 0, 1), k = Math.min(1, kw * 1.15), d = outline(c, w, hh, k), kd = Math.min(kh, clamp(kw * 4, 0, 1)), sc = lerp(D0 / c.ds, 1, kd), pad = c.pad * kd, s = c.el.style;
    if (!c.seated) s.transform = `translate(${l.x.toFixed(2)}px,${t.x.toFixed(2)}px)`; s.width = w.toFixed(2) + 'px'; s.height = hh.toFixed(2) + 'px'; s.setProperty('--k', k.toFixed(3)); s.setProperty('--w', c.w + 'px'); s.setProperty('--h', c.h + 'px');
    c.clip.style.clipPath = `path("${d}")`; const p = c.rim.querySelectorAll(':scope>path'); p[0].setAttribute('d', d); p[1].setAttribute('d', d);
    c.dial.style.transform = `translate(${pad.toFixed(2)}px,${((hh - c.ds * sc) / 2).toFixed(2)}px) scale(${sc.toFixed(4)})`;
    const q = c.go.parentNode, tx = c.name.parentNode, a1 = clamp((k - .42) / .4, 0, 1), two = c.el.dataset.s === 'noloc', a2 = clamp((k - (two ? .62 : .8)) / .2, 0, 1), dx = two ? 0 : Math.min(0, w - c.w); tx.style.opacity = a1.toFixed(3); tx.style.transform = `translateX(${((1 - a1) * -14).toFixed(1)}px)`; q.style.opacity = a2.toFixed(3); q.style.transform = `translateX(${dx.toFixed(1)}px) scale(${(.9 + .1 * a2).toFixed(3)})`;
    const g = c.way.firstElementChild; g.style.strokeDashoffset = c.len ? (c.len * (1 - clamp((k - .2) / .8, 0, 1))).toFixed(1) : 0;
    c.lab.style.opacity = c.mode === 'dial' ? clamp(1 - k * 12, 0, 1) : 0;
  }
  /* 落在正文里以后就是正文的一部分，跟着一起滑，不再逐帧追 */
  function settled(c) { if (c.mode === 'end') { const e = slot(c); if (e && !c.seated) { c.seated = 1; c.el.style.transform = 'none'; e.append(c.el); } } c.el.classList.toggle('is-set', c.mode !== 'dial'); STAGE.edges(); }
  function unseat(c) { if (!c.seated) return; const q = rel(c.el, c.scr); c.seated = 0; c.scr.append(c.el); const g = {l: q.x, t: q.y, r: q.x + q.w, b: q.y + q.h}; for (const k in g) { c.ch[k].x = g[k]; c.ch[k].v = 0; } paint(c); }

  function fill(c) {
    const st = c.st, s = home() ? 'home' : loc(), W0 = W(), small = W0 < 360; c.w = W0 - 32; c.ds = small ? 52 : 60; c.pad = small ? 10 : 13; c.h = small ? 84 : 88; c.el.dataset.s = s; c.el.classList.toggle('is-small', small); c.dial.style.width = c.dial.style.height = c.ds + 'px';
    c.el.classList.toggle('is-back', !!(S && S._back && s === 'noloc')); if (!st) { c.lab.textContent = S.inEnding ? '' : '走完了'; c.dial.setAttribute('aria-label', '地图'); return; }
    if (s === 'noloc') c.h = small ? 116 : 108;
    c.name.textContent = st.n.name; c.time.textContent = s === 'far' ? '走过去 ' + mins(st) + ' 分钟' : ''; c.time.hidden = s !== 'far'; c.go.textContent = s === 'near' ? '到了' : '去这里'; c.me.hidden = s !== 'noloc';
    c.lab.textContent = s === 'near' ? '到了' : s === 'far' ? mins(st) + ' 分钟' : ''; c.dial.setAttribute('aria-label', s === 'home' ? '地图' : '下一站：' + st.n.name + (s === 'near' ? '，到了' : s === 'far' ? '，走过去 ' + mins(st) + ' 分钟' : ''));
    c.fine = []; const m = chart(c), p = c.map.children; p[0].setAttribute('d', m.fine); p[1].setAttribute('d', m.streets); c.way.firstElementChild.setAttribute('d', s === 'noloc' ? '' : m.route); c.len = s === 'noloc' ? 0 : c.way.firstElementChild.getTotalLength(); c.way.firstElementChild.style.strokeDasharray = c.len ? c.len + ' ' + c.len : 'none'; const e = slot(c); if (e) { e.style.setProperty('--sh', c.h + 'px'); e.style.setProperty('--sw', c.w + 'px'); }
  }
  const mark = (c, m) => { c.mode = m; c.el.dataset.m = m; c.scr.classList.toggle('nc-on', m !== 'dial'); c.scr.classList.toggle('nc-end', m === 'end'); c.scr.classList.toggle('nc-open', m === 'open'); c.el.classList.remove('is-set'); [c.go, c.me].forEach(b => { b.tabIndex = m === 'dial' ? -1 : 0; }); };
  function open(c) { if (!c.st || home() || c.mode !== 'dial') return; c.seen = 1; mark(c, 'open'); c.y0 = c.rd.scrollTop; c.touch = performance.now(); c.t = now(); vibrate(6); run(c, OPEN); turnTo(c, 260); STAGE.edges(); }
  function shut(c) { if (c.mode !== 'open') return; mark(c, 'dial'); run(c, SHUT); turnTo(c, -160); STAGE.edges(); }
  function land(c) { if (!c.st || home() || c.mode === 'end') return; c.seen = 1; mark(c, 'end'); run(c, FLY); turnTo(c, 260); STAGE.edges(); }
  function lift(c) { if (c.mode !== 'end') return; mark(c, 'dial'); run(c, SHUT); turnTo(c, -160); STAGE.edges(); }
  /* 正文读到底了没有：位子整个露出来，才从罗盘里出来落下去；滑回上面，它就回罗盘 */
  function place(c) {
    if (!c.st || JN.X() || S._sheetOpen || c.scr.classList.contains('cin')) return; const e = slot(c); if (!e || !e.offsetParent) return; const q = rel(e, c.scr), H = c.scr.clientHeight, low = H - (parseFloat(c.rd.style.getPropertyValue('--rb')) || 150), end = c.rd.scrollTop + c.rd.clientHeight >= c.rd.scrollHeight - 4;
    if (home()) return; if (c.mode !== 'end') { if (q.y > seat(c).b && (q.y + c.h <= low + 6 || end) && performance.now() > (c.calm || 0) && !busy() && !talking()) land(c); } else if (q.y > low - 14 && !end) lift(c);
  }

  /* ---------- 点下去 ---------- */
  function press(c, b) { b.classList.add('is-hit'); setTimeout(() => b.classList.remove('is-hit'), 260); vibrate(12); }
  function leave(c) { if (c.away) return; c.away = 1; press(c, c.go); const st = c.st; setTimeout(() => { away(c, st); }, still() ? 0 : 90); }
  /* 到了：点一下就是题。这一站自己的话接在正文后面，题从最后一句里长出来 */
  function enter(c) { const st = c.st; if (!st || c.gone || JN.X()) return; c.gone = 1; press(c, loc() === 'near' ? c.go : c.me); setTimeout(() => { if (SCR !== c.scr) return; mark(c, 'dial'); unseat(c); rest(c); c.el.classList.add('is-gone'); RUN.now = 1; openStop(st, null, true); RUN.now = 0; setTimeout(() => { c.gone = 0; c.el.classList.remove('is-gone'); }, 900); }, still() ? 0 : 130); }
  /* 假的过场：已经离开这里，到微信地图里去了。走完一格回来 */
  function away(c, st) {
    const L = cityLayout(S.g), Wd = W(), Hd = ph().offsetHeight, m0 = performance.now(), T = still() ? 900 : 2300, d0 = routeDist(L, S.si), d1 = routeDist(L, S.si + 1), nl = S._noloc; let out = 0;
    const cv = flatCanvas(Wd, Hd, (ctx, w, hh) => { const u = clamp((performance.now() - m0 - 300) / (T - 700), 0, 1), e = nl ? 0 : u * u * (3 - 2 * u), p = routePos(L, lerp(d0, d1, e)), v = legView(L, S.si, S.si + 1, w, hh, 170); drawFlat(ctx, w, hh, L, 'light', v, {leg: [lerp(d0, d1, e), d1], next: S.si + 1, player: {x: p.x, y: p.y}}); });
    const el = h('button', {class: 'nc-far', type: 'button', 'aria-label': '回到故事'}, cv, h('span', {class: 'nc-far__t'}, h('b', {text: st.n.name}), h('span', {text: nl ? '微信地图' : '微信地图 · 步行 ' + mins(st) + ' 分钟'}))); ph().insertBefore(el, $('.sb', ph())); ph().classList.add('nc-out'); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    const sb = !ph().classList.contains('light-sb'); if (sb) ph().classList.add('light-sb'); const back = () => { if (out) return; out = 1; if (sb) ph().classList.remove('light-sb'); c.demo = performance.now() + 1100; el.classList.remove('on'); ph().classList.remove('nc-out'); if (nl) S._back = 1; else S._walk = 1; c.away = 0; if (c.mode === 'open') { mark(c, 'dial'); rest(c); } fill(c); if (c.mode === 'end') run(c, FLY); else paint(c); setTimeout(() => { el.remove(); if (SCR === c.scr && c.mode === 'dial') open(c); }, still() ? 0 : 340); }; el.onclick = back; setTimeout(back, T);
  }

  /* ---------- 什么时候自己出来 ---------- */
  function watch() {
    const c = C; if (!c || SCR !== c.scr || !S) return; const n = performance.now(), st = cur(); c.scr.classList.toggle('is-home', home());
    if (st !== c.st) { if (c.st) { c.calm = c.st.done ? n + 1700 : 0; S._walk = 0; S._back = 0; if (c.mode !== 'dial') { mark(c, 'dial'); unseat(c); run(c, SHUT); } } c.st = st; c.seen = 0; c.moved = 0; c.at = n; c.top0 = c.rd.scrollTop; c.free = 0; fill(c); paint(c); if (st) turnTo(c); }
    if (!st) return; const b = busy() || talking() || n < (c.calm || 0); if (b) { c.free = 0; if (c.mode === 'open') c.touch = Math.max(c.touch, n - IDLE + 1500); c.at = Math.max(c.at, n - 1200); return; } if (!c.free) c.free = n; 
    if (home()) { const e = slot(c), end = c.rd.scrollTop + c.rd.clientHeight >= c.rd.scrollHeight - 8, q = e && rel(e, c.scr); if (end && q && q.y < c.scr.clientHeight && n - (c.last || 0) > 500 && c.moved && !c.gone) { c.gone = 1; openStop(st, null, true); setTimeout(() => { c.gone = 0; }, 1500); } return; }
    place(c); if (c.mode === 'open' && loc() !== 'near' && !c.moving && n - c.touch > IDLE) return shut(c);
    const grp = slot(c) && slot(c).closest('.grp'), ln = grp && grp.querySelector('.ln'); if (c.seen || c.mode !== 'dial' || n - c.free < 450 || ln && !ln._revealed) { if (ln && !ln._revealed) c.at = n; return; }
    if (c.moved && n - (c.last || 0) > 160 || n - c.at > READ) open(c);
  }
  setInterval(watch, 100);

  /* 正文里只留一个位子：没走完时是空的，等罗盘卡落进来；做完了还是原来那个小记号 */
  const _nc = nextCard; nextCard = function (st) { const el = _nc(st); if (S.g.xmas) return el; const k = el.cloneNode(false); k.append(el.querySelector('.nx__b'), h('span', {class: 'nx__seat', 'aria-hidden': 'true'})); k.removeAttribute('role'); k.removeAttribute('tabindex'); k._st = st; k._paint = () => { paintCard(k, st); k.classList.toggle('is-seat', !st.done); }; k._paint(); return k; };
  const _oc = openChapter; openChapter = function () { const r = _oc.apply(this, arguments); C = null; if (!S || S.g.xmas || !SCR || !SCR.querySelector('.rd')) return r; C = mount(SCR); if (C) { C.y0 = null; C.top0 = 0; C.at = performance.now(); C.st = cur(); fill(C); rest(C, true); } STAGE.edges(); return r; };

  /* 宠物要说的话等这张卡收了再说；它自己被点出来的不等 */
  const wait = []; const hold = f => { if (!C || SCR !== C.scr || JN.X()) return false; if (C.demo > performance.now()) return true; if ( !(C.mode === 'open' || C.mode === 'end' && C.moving)) return false; if (wait.length < 1) wait.push([f, performance.now()]); return true; };
  setInterval(() => { if (!wait.length || C && (C.mode === 'open' || C.moving)) return; const [f, t] = wait.shift(); if (performance.now() - t < 9000) f(); }, 400);

  /* ---------- 控制台：RP.next('open'|'near'|'noloc'|'home'|'end') ---------- */
  function demo(k) { const scr = SCR, c = C; if (!c) return; S._noloc = k === 'noloc'; S._walk = k === 'near' ? 1 : 0; S._home = k === 'home'; S._back = 0; c.seen = 1; c.scr.classList.toggle('is-home', S._home); fill(c); paint(c);
    let n = 0; const w = setInterval(() => { if (SCR !== scr || ++n > 90) return clearInterval(w); if (n === 3) scr.dispatchEvent(new Event('pointerdown')); if (scr.classList.contains('cin') ) return; clearInterval(w); scr.querySelectorAll('.pt__bub.on').forEach(e => e.classList.remove('on')); c.demo = performance.now() + 2500; scr.querySelectorAll('.rd .ln').forEach(l => { l._revealed = true; }); const rd = c.rd, bot = k === 'end' || k === 'home'; rd.scrollTop = bot ? rd.scrollHeight : 150; rd.dispatchEvent(new Event('scroll')); if (bot) { c.moved = 1; setTimeout(() => { if (SCR === scr) rd.scrollTop = rd.scrollHeight; }, 500); return; } setTimeout(() => { if (SCR === scr) { c.a.x = c.a.to = 0; open(c); } }, 260); }, 100); }
  const adv = ms => { if (held == null) { held = performance.now(); if (C) { cancelAnimationFrame(C.raf); C.raf = 0; C.t = held; } } for (let i = 0; i < ms; i += 4) { held += 4; tickc(C); } return {moving: !!C.moving, a: C.a.x, l: C.ch.l.x, r: C.ch.r.x, t: C.ch.t.x, b: C.ch.b.x}; }, flow = () => { held = null; if (C) { C.t = now(); kick(C); } };
  return {demo, hold, adv, flow, open: () => C && open(C), shut: () => C && shut(C), arrived() { if (S) { S._walk = 1; if (C) { fill(C); C.mode === 'dial' ? open(C) : paint(C); } } }, bottom: () => C && C.mode === 'open' && SCR === C.scr ? seat(C).b + GAP + C.h : 0, OPEN, SHUT, FLY, PIN, get c() { return C; }};
})();
window.NEXT = NEXT;
window.legP = p => S && S.g.xmas ? p : S && S._walk ? 1 : 0;
