/* 会翻的护照：盖完章、清点完以后，手来翻。【book-turn】任务书是 proto/run/TURN.md
   画面还是 book.js 那一块画布，这里只管每张纸现在翻到几度、弯多少，和手指碰到了什么。
   跨页 0 是照片和印，1 是清点。第 i 张纸的正面是跨页 i 的下页，背面是跨页 i+1 的上页。最后还有一张空的，只在翻到头时掀起一点。
   一张纸 = {m 平均几度, v 度/秒, b 弯多少（弧度，正的是外沿走在前面）, w 往哪边偏, goal 该停在哪, held}。中缝那头的角度 = m − b/2，弯度 = b / 页高。
   TURN.attach(o) 由 book.js 的 film 叫；{on, start, frame(n), stop, at 停在哪个跨页, before(f) 收拾好、翻回第二页再走}。时刻从 book-time.js 读 */
const TURN = (() => {
  const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mx = (a, b, u) => a + (b - a) * u, RAD = Math.PI / 180, sm = (a, b, v) => { v = cl((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const lift = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 2.6) / 2;   // 和自己翻过去那一下同一条
  const TAPMS = 640, SLOP = 8;
  function make(o) {
    const {W, H, F, Z, T, root, rm} = o, sw = Z.sw, sh = Z.sh, TOP = 180 - o.LIFT - .6, N = o.pages, el = document.createElement('div'); el.className = 'tn';
    const L = Array.from({length: N}, (_, i) => ({i, m: 0, v: 0, b: 0, w: 0, goal: 0, held: 0, s: null})), book = {a: 0, v: 0, to: 0}, P = o.pose(1, 0, Z);
    let on = false, tick = 0, last = 0, dirty = 1, ptr = null, hid = null, wait = null, fade = null, focus = [];
    /* 页上一点（x 从正中算，离中缝多远，离纸多高，这张纸转了几度）→ 屏幕 */
    const scr = p => { const q = P.go(p, F.s); return [q[0] + F.open[0] + sw / 2, q[1] + F.open[1] + sh / 2]; };
    const bend = q => { if (o.stiff) return 0; const k = Math.min(1.15, 2 * Math.min(q.m, TOP - q.m) * RAD); return cl(q.b, -k, k); };
    const edge = (q, v, x = 0) => { const b = bend(q), k = b / H * (1 + q.w * x / (W / 2)), t = q.m * RAD - b / 2, a = t + k * v; return Math.abs(k) < 1e-6 ? [x, Math.cos(t) * v, Math.sin(t) * v] : [x, (Math.sin(a) - Math.sin(t)) / k, (Math.cos(t) - Math.cos(a)) / k]; };
    const yOf = (q, m, v, x) => { const s = q.m; q.m = m; const y = scr(edge(q, v, x))[1]; q.m = s; return y; };
    /* 手指在 y：这张纸该翻到几度，捏着的那一点才正好在手指底下。快落平时纸比手指先到头，剩下的一小段慢慢压平 */
    const solve = (q, y, v, x) => { let lo = 0, hi = 0, best = 1e9; for (let i = 0; i <= 36; i++) { const m = TOP * i / 36, z = yOf(q, m, v, x); if (z < best) { best = z; hi = m; } } if (y <= best) return mx(hi, TOP, cl((best - y) / (H * .3)) * .9); if (y >= yOf(q, 0, v, x)) return 0; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; yOf(q, m, v, x) > y ? lo = m : hi = m; } return (lo + hi) / 2; };
    const real = L.slice(0, N - 1), moving = q => q.held || q.s || q.m !== q.goal, at = () => real.filter(q => q.goal > 0).length, busy = () => L.some(moving) || book.a || book.v;
    const snd = (n, q) => o.live && o.snd(n, q);

    /* ---------- 画 ---------- */
    const items = () => o.items().map(q => ({...q, on: hid && (q === hid || q.of && q.of === hid.of) ? 0 : 1, lift: 0}));
    function pose() { const top = real.filter(q => q.m >= TOP - 1e-3 && !moving(q)), mv = L.filter(q => moving(q) && q.m > .02), low = L.find(q => q.m <= .02 && !(moving(q) && q.m > .02)), t = top[top.length - 1];
      const A = [...(t ? [{q: t, rest: 1}] : []), ...mv.filter(q => q.m >= 90).sort((a, b) => a.i - b.i).map(q => ({q})), ...mv.filter(q => q.m < 90).sort((a, b) => b.i - a.i).map(q => ({q}))];
      /* 影子：在空中的那张落在下页上，还是上页上，落到多远 */ let ls = [0, 1, 0], us = [0, 1, 0]; for (const q of mv) { const e = edge(q, H), s = e[1] + .97 * e[2], f = Math.min(1, e[2] / (H * .12)), r = [Math.abs(s), H * .05 + e[2] * .26, .46 * f]; if (s > 0) { if (r[2] > ls[2]) ls = r; } const u = -(e[1] + .3 * e[2]); if (u > 0 && r[2] > us[2]) us = [u, H * .04 + e[2] * .3, .5 * f]; }
      return {a: o.LIFT + book.a, low: low ? low.i : N, cast: ls, shade: us, leaves: A.map(({q, rest}) => { const b = bend(q); return {i: q.i, t: q.m - b / 2 / RAD, k: b / H, tw: q.w, rest: !!rest}; }), lay: items(), hide: hid && hid.ci}; }
    const draw = () => { o.back && o.back({}); /* 桌面的钟一直走，不加重 */ o.shot(pose()); };

    /* ---------- 一格一格往前走 ---------- */
    function step(q, dt) { const m0 = q.m;
      if (q.held) { const tb = ptr.lead * 1.05 * Math.sin(Math.PI * cl(q.m / TOP)) + ptr.lead * .16; q.b += (tb - q.b) * (1 - Math.exp(-dt * 16)); q.w += (ptr.w - q.w) * (1 - Math.exp(-dt * 12)); const m = q.i === N - 1 ? 24 * (1 - Math.exp(-Math.max(0, ptr.y0 - ptr.y) / 150)) : solve(q, ptr.y + ptr.off, ptr.v, ptr.x); q.v = mx(q.v, (m - m0) / dt, 1 - Math.exp(-dt * 30)); q.m = m; return; }
      if (q.s) { const u = cl((q.s.t += dt * 1000) / q.s.ms), e = lift(u); q.m = mx(q.s.a, q.s.z, e); q.v = (q.m - m0) / Math.max(dt, .001); q.b = 1.15 * Math.sin(Math.PI * 2 * Math.pow(u, .9)) * q.s.d; if (u >= 1) { q.s = null; land(q); } return; }
      /* 松手：弹簧接着手指的速度往该去的那边收；外沿跟在后面，落下去的那一下压平 */
      const n = Math.max(1, Math.ceil(dt / .004)), h = dt / n; for (let i = 0; i < n && q.m !== q.goal; i++) { q.v += ((q.goal - q.m) * 105 - q.v * 14.5) * h; const z = q.m + q.v * h; if ((q.goal - z) * (q.goal - q.m) <= 0 || Math.abs(q.goal - z) < .25 && Math.abs(q.v) < 12) { q.m = q.goal; land(q); break; } q.m = z; }
      q.b += (cl(-q.v * .0019, -1, 1) - q.b) * (1 - Math.exp(-dt * 11)); q.w *= Math.exp(-dt * 7); }
    function land(q) { const hard = cl(Math.abs(q.v) / 700); q.m = q.goal; q.v = q.b = q.w = 0; if (q.i < N - 1) { snd('knock', {v: .16 + .26 * hard, rate: 1.12}); o.vib(6); } mark(); if (wait && !busy()) { const f = wait; wait = null; back1(f); } }
    function frame(n) { const dt = cl((n - last) / 1000, .001, .034); last = n; let mv = false; for (const q of L) if (moving(q)) { step(q, dt); mv = true; }
      if (book.a || book.v || book.to) { if (book.held) book.a = book.to; else { const k = Math.max(1, Math.ceil(dt / .004)), h = dt / k; for (let i = 0; i < k; i++) { book.v += (-book.a * 190 - book.v * 17) * h; book.a += book.v * h; } if (Math.abs(book.a) < .03 && Math.abs(book.v) < .5) { book.a = book.v = book.to = 0; if (wait && !busy()) { const f = wait; wait = null; back1(f); } } } mv = true; }
      tick++; if (mv || dirty || !rm && (!LIFT.cur || tick % 3 === 0)) { dirty = mv ? 1 : 0; draw(); } if (fade) fade(n); }

    /* ---------- 翻 ---------- */
    /* 往 d 那边翻的是哪一张：往后翻，是还没翻过去的最上面那张；往前翻，是最后翻过去的那张 */
    const pick = d => { const a = at(); return d > 0 ? L[a] : a ? L[a - 1] : null; };
    function go(d) { const q = pick(d); if (rm) return swap(d); if (!q || q.i === N - 1 && d > 0) { if (q) { q.v = 105; q.goal = 0; q.m = .4; q.b = .3; } else book.v = 130; snd('rub', {v: .1, rate: 1.3}); return; } const z = d > 0 ? TOP : 0; if (q.s && q.goal === z) return; q.goal = z; q.s = {t: 0, ms: TAPMS, a: q.m, z, d}; snd('rub', {v: .2, rate: 1.15}); mark(); }
    /* 停在第一页就要走：先翻回第二页，再交还 home */ const back1 = f => { if (at() > 0) return f(); if (rm) { swap(1); return f(); } wait = f; go(1); L[0].s.ms = BOOK_T.hand.settle; };
    /* 减弱动态：不翻，换过去，旧的那页淡掉 */
    function swap(d) { const q = pick(d); if (!q || q.i === N - 1) return; const c = document.createElement('canvas'), g = o.canvas; c.width = g.width; c.height = g.height; c.getContext('2d').drawImage(g, 0, 0); c.className = 'bk-gl'; g.after(c); q.goal = q.m = d > 0 ? TOP : 0; q.v = q.b = 0; dirty = 1; draw(); snd('rub', {v: .16, rate: 1.2}); mark(); c.animate([{opacity: 1}, {opacity: 0}], {duration: 200, easing: 'linear', fill: 'forwards'}).finished.then(() => c.remove()); }

    /* ---------- 手指 ---------- */
    const pt = e => { const b = root.getBoundingClientRect(), k = sw / b.width; return [(e.clientX - b.left) * k, (e.clientY - b.top) * k]; }, mid = () => scr([0, 0, 0])[1];
    const down = e => { if (!on || ptr || wait || e.button > 0 || typeof LIFT === 'object' && LIFT.cur) return; const [x, y] = pt(e); if (x < 22) return; try { el.setPointerCapture(e.pointerId); } catch (_) {} ptr = {id: e.pointerId, x0: x, y0: y, px: x, y, sx: x, sy: y, t: e.timeStamp /* 手指真正动的时刻，画面卡一下也不会算错快慢 */, vy: 0, q: null, drag: 0, lead: 0, w: 0, x: cl(x - sw / 2 - F.open[0], -W / 2, W / 2), off: 0, v: H * .9};
      /* 半空中的那张，手一按就停住 */ const q = L.filter(moving).sort((a, b) => Math.abs(a.m - TOP / 2) - Math.abs(b.m - TOP / 2))[0]; if (q && !rm) { ptr.caught = q; ptr.dir0 = q.goal > q.m ? 1 : -1; grab(q, y, ptr.dir0); } };
    function grab(q, y, d) { q.s = null; q.held = 1; q.v = 0; ptr.q = q; ptr.lead = d; ptr.y0 = y; /* 捏的是纸上哪一点：离手指最近的那一处，太靠中缝就往外挪 */ let best = null; for (let i = 0; i <= 14; i++) { const v = H * (.5 + .48 * i / 14), z = Math.abs(yOf(q, q.m, v, ptr.x) - y); if (!best || z < best[0]) best = [z, v]; } ptr.v = best[1]; ptr.off = yOf(q, q.m, ptr.v, ptr.x) - y; ptr.w = cl(ptr.x / (W / 2), -1, 1) * .42; ptr.y = y; }
    const move = e => { if (!ptr || e.pointerId !== ptr.id) return; const [x, y] = pt(e), n = e.timeStamp, dt = Math.max(1, n - ptr.t); ptr.vy = mx(ptr.vy, (y - ptr.y) / dt * 1000, 1 - Math.exp(-dt / 28)); ptr.t = n; ptr.y = y; ptr.px = x;
      if (!ptr.drag) { const dx = x - ptr.sx, dy = y - ptr.sy; if (Math.hypot(dx, dy) < SLOP) return; if (Math.abs(dx) > Math.abs(dy) * 1.6 && !ptr.q) { ptr.drag = -1; return; } const d = dy < 0 ? 1 : -1; ptr.drag = 1; if (rm) return; hot(null);
        /* 接住的那张已经快落到头了，又往同一边拖：让它自己落完，翻下一张 */ if (ptr.q) { const q = ptr.q, u = d > 0 ? q.m / TOP : 1 - q.m / TOP, nx = d > 0 ? L[q.i + 1] : L[q.i - 1]; if (u > .72 && d === ptr.dir0 && (d < 0 ? nx : nx && nx.i < N)) { q.held = 0; q.goal = d > 0 ? TOP : 0; q.v = d * 420; ptr.q = null; } else { ptr.lead = d; return; } }
        const q = pick(d); if (!q) { ptr.book = 1; book.held = 1; ptr.y0 = y; return; } grab(q, y, d); if (d > 0 && ptr.sy < mid() - 6 || d < 0 && ptr.sy > mid() + 6) ptr.gain = 1.5; snd('rub', {v: .13, rate: 1.25}); }
      else if (ptr.q && Math.abs(ptr.vy) > 40) ptr.lead = ptr.vy < 0 ? 1 : -1;
      if (ptr.gain && ptr.q) ptr.y = ptr.y0 + (y - ptr.y0) * ptr.gain; if (ptr.book) book.to = 15 * (1 - Math.exp(-Math.max(0, y - ptr.y0) / 140)); };
    const up = e => { if (!ptr || e.pointerId !== ptr.id) return; const p = ptr, q = p.q, [x, y] = pt(e), n = e.timeStamp, vy = n - p.t > 70 ? 0 : p.vy; ptr = null; if (p.book) { book.held = 0; return; }
      if (q) { q.held = 0; if (!p.drag) { /* 只是按了一下：接着走完 */ q.goal = p.dir0 > 0 ? TOP : 0; q.v = p.dir0 * 60; if (q.i === N - 1) q.goal = 0; mark(); return; }
        /* 过半落下，不过半弹回；甩得快，往哪边甩就去哪边 */ const w = -vy / (H * 1.1) / RAD * 1.1, fl = Math.abs(vy) > 380 && e.type !== 'pointercancel'; q.v = cl(w, -900, 900); q.goal = q.i === N - 1 ? 0 : (fl ? vy < 0 : q.m > TOP / 2) ? TOP : 0; mark(); return; }
      if (p.drag > 0 && rm && Math.abs(y - p.sy) > 40) return swap(y < p.sy ? 1 : -1);
      if (p.drag || e.type === 'pointercancel') return; const h = hit(x, y); if (h) return lift1(h); const m = mid(), a = scr([0, H, 0])[1], b = scr(o.foldP(0, H * 1.12, 0, o.LIFT * RAD))[1]; if (y > b && y < a + 14) go(y > m ? 1 : -1); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); ['pointerup', 'pointercancel'].forEach(k => el.addEventListener(k, up));
    el.addEventListener('wheel', e => { e.preventDefault(); if (!on || busy() || Math.abs(e.deltaY) < 8) return; go(e.deltaY > 0 ? 1 : -1); }, {passive: false});

    /* ---------- 页上的东西：在屏幕上的哪里 ---------- */
    const box = q => { const a = q.up ? (at() ? TOP : 180 - o.LIFT) : 0, f = (x, v) => scr(q.up ? [x, -v * Math.cos(o.LIFT * RAD), v * Math.sin(o.LIFT * RAD)] : [x, v, 0]), r = (q.up ? -1 : 1) * (q.rz || 0) * RAD, C = Math.cos(r), S = Math.sin(r), c = f(q.x, q.y), e = f(q.x + q.w / 2 * C, q.y + q.w / 2 * S), g = f(q.x - q.h / 2 * S, q.y + q.h / 2 * C); return {x: c[0], y: c[1], w: 2 * Math.hypot(e[0] - c[0], e[1] - c[1]), h: 2 * Math.hypot(g[0] - c[0], g[1] - c[1]), rz: Math.atan2(e[1] - c[1], e[0] - c[0]) / RAD}; };
    const here = () => o.hits().filter(q => q.s === at());
    /* 手指碰得到的地方至少 44 见方；挨着的几样，归中心最近的那一样 */
    function hit(x, y) { let best = null; for (const q of here()) { const b = box(q), t = -b.rz * RAD, dx = x - b.x, dy = y - b.y, u = Math.abs(dx * Math.cos(t) - dy * Math.sin(t)), v = Math.abs(dx * Math.sin(t) + dy * Math.cos(t)), hw = Math.max(22, b.w / 2), hh = Math.max(22, b.h / 2); if (u > hw || v > hh) continue; const z = (q.z || 0) * -9 + Math.max(u / hw, v / hh); if (!best || z < best[0]) best = [z, q]; } return best && best[1]; }
    let bs = []; const hot = q => bs.forEach(b => b.classList.toggle('on', b._q === q));
    /* 每样东西是一个有名字的按钮，键盘和读屏用；手指走上面那一套 */
    function mark() { if (!on) return; dirty = 1; const key = document.activeElement && document.activeElement._q; bs.forEach(b => b.remove()); bs = []; if (L.some(q => moving(q))) return; const add = (t, r, f, q) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'tn-b'; b.setAttribute('aria-label', t); b._q = q; Object.assign(b.style, r); b.onclick = e => { e.stopPropagation(); f(); }; el.append(b); bs.push(b); return b; }, px = v => v.toFixed(1) + 'px'; for (const q of here()) { const b = box(q), w = Math.max(44, b.w), h = Math.max(44, b.h), e = add(q.name, {left: px(b.x - w / 2), top: px(b.y - h / 2), width: px(w), height: px(h), transform: `rotate(${b.rz.toFixed(1)}deg)`}, () => lift1(q), q); if (key === q) e.focus({preventScroll: true}); }
      const a = at(), m = mid(); if (a) add('上一页', {left: px(sw / 2 - 22), top: px(m - 60), width: '44px', height: '44px'}, () => go(-1)).dataset.nav = 1; if (a < N - 1) add('下一页', {left: px(sw / 2 - 22), top: px(m + 16), width: '44px', height: '44px'}, () => go(1)).dataset.nav = 1; el.setAttribute('aria-label', `护照，第 ${a + 1} 页，共 ${N} 页`); }
    const key = e => { if (!on || LIFT.cur) return; const d = {ArrowUp: -1, PageUp: -1, ArrowDown: 1, PageDown: 1}[e.key]; if (d && !busy()) { e.preventDefault(); go(d); } };

    /* ---------- 揭起来 ---------- */
    async function lift1(q) { if (LIFT.cur || q.busy || busy()) return; q.busy = 1; let m; try { m = await q.make(); } catch (e) { console.error('turn', e); } q.busy = 0; if (!m || !on || LIFT.cur || busy()) return; const b = box(q), from = {x: b.x, y: b.y, w: b.w, h: b.h, rz: b.rz}, back = document.activeElement; snd('grab', {v: .35, rate: 1.2});
      LIFT.open({from, make: m, name: q.name, quiet: q.quiet, facts: q.facts || [], see: 1, T, fine: m.fine, hide() { root.parentNode.classList.add('tn-up'); hid = q.src || q; dirty = 1; }, show() { hid = null; dirty = 1; snd('tick', {v: .5}); }, back() { root.parentNode && root.parentNode.classList.remove('tn-up'); hid = null; dirty = 1; const f = bs.find(b => b._q === q); f && back && back._q === q && f.focus({preventScroll: true}); if (wait && !busy()) { const f = wait; wait = null; back1(f); } }}); }

    return {el, get on() { return on; }, get at() { return at(); }, L, TOP, book, box, here, hitsOf: s => o.hits().filter(q => q.s === s), set(s) { L.forEach((q, i) => { q.s = null; q.held = q.v = q.b = 0; q.goal = q.m = i < s ? TOP : 0; }); mark(); }, busy, go, draw, hit, lift: lift1, mark, wake() { dirty = 1; },
      start(s = 1) { if (on) return; on = true; last = performance.now(); L.forEach((q, i) => { q.goal = q.m = i < s ? TOP : 0; }); root.parentNode.append(el); addEventListener('keydown', key); mark(); }, frame,
      /* 收起来以前：手里的放回去，半空的落完 */
      before(f) { const q = L.find(q => q.held); if (q) { q.held = 0; q.goal = q.m > TOP / 2 && q.i < N - 1 ? TOP : 0; ptr = null; } book.held = 0; if (LIFT.cur) { wait = f; LIFT.cur.close(); } else if (busy()) wait = f; else back1(f); },
      stop() { on = false; ptr = null; el.remove(); removeEventListener('keydown', key); },
    };
  }
  /* 现在是两个跨页；第三个（徽章、结局）写好了先收着，业主看过再接：改成 3 就出来 */
  const PAGES = 2; let dbg = null;   // dbg：截图和录像用
  /* 接到书上：把第一页的照片、贴纸和第二页的东西登记成点得开的 */
  function attach(o) { const {W, H, T, B, X, LX, rm, things, thing, name} = o, more = [], pages = X.more && X.more.last ? PAGES : 2, S0 = [...(B.pics || []), ...B.cards].map((q, ci) => q.print || q.pet ? {s: 0, up: 1, ci, x: q.x - W / 2, y: -q.y, w: q.pw || q.w, h: q.ph || q.h, rz: q.r / RAD, z: q.print ? 0 : 2, ...PEEL.card(T, q, B, name)} : null).filter(Boolean); let H_ = null, nm = -1;
    const t = dbg = make({...o, stiff: LX && LX.stiff, pages, items: () => [...things, ...more], hits: () => { if (nm !== more.length) { nm = more.length; H_ = [...S0, ...[...things, ...more].filter(q => q.it).map(q => ({s: q.s, up: q.up, ...q.hit, src: q, ...q.it}))]; } return H_; }});
    if (pages > 2) (LX && LX.last || PEEL.last)(T, {w: W, h: H, rm, ink: B.ink}).then(L => { if (!X.dead) { L.forEach(q => more.push(thing(q, 2))); t.on && t.mark(); } }).catch(e => console.error('turn last', e)); return t; }
  return {PAGES, make, attach, get dbg() { return dbg; }};
})();
