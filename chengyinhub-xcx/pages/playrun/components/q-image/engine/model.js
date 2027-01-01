'use strict';
// 选图的手和状态。手指贴在图里是看：镜片在手指上方打开。绕着一张图走一圈是认：圈合上就是回答。
// 不画、不碰 wx。长度都是画布里的 px，时间是秒。画的人读 g。
const { clamp, mix, smooth } = require('../../q-kit/u.js');
const { breath, demos } = require('../../q-kit/still.js');
const S = require('./shape.js');
const { lead } = require('../../q-kit/lead.js');

const MATS = { stardust: 0, paper: 1, survival: 2, cyber: 3 };
const TILT = { 1: [-1.5, 1.1, 0.8, -1.2], 3: [1.1, -0.9, -0.6, 1.3] };
const K = 0.5;        // 场一格是两个页面像素，边上的过渡由贴图自己补
const LENS = 62;
const SPOIL = [0.3, 0.5, 0.5, 0.6];   // 圈错过的图留下多少痕迹
const GAP = 0.14;     // 没交上时圈松开多少

/**
 * o = { n, look, W, H, y0, y1, up, room, reduced, seed, now() 秒, kick(), answer(i), settle({ok, at?}), feel(name), busy(on), step(n) }
 * y0～y1 是摆图的地方；镜片最多能到 y = -up；room 是推近以后图和那几句话一共能占多高；floor 是「继续」上面 20，top 是 y = 0 在屏幕上的高。
 */
function createModel(o) {
  const m = MATS[o.look] || 0;
  const { W, H, n } = o;
  const side = lead(o.W, o.dice);   // 示范起笔离左右屏边至少这么远
  const rim = o.dice ? 5 : 11;      // 自己画的圈离图边多远：图挨得近，圈画在图边上
  const rm = !!o.reduced;
  const sky = LENS - (o.up || -6);
  const fw = Math.ceil(W * K);
  const fh = Math.ceil(H * K);
  const N = fw * fh;
  const F = new Uint8Array(N * 4);      // R 笔迹的距离  G 走到圈的哪里  B 看过多少
  const seen = new Float32Array(N);     // 手刚刚看到的
  const V = new Float32Array(N);        // 现在显出来的
  const floor = new Float32Array(N);    // 一直亮着的：取不到图、写着字的那几张
  const g = {
    m, n, W, H, fw, fh, zw: fw / K, zh: fh / K, F, dirty: true, R: [], ph: 'load', bad: new Array(n).fill(0),
    lens: { r: 0, to: 0, x: 0, y: 0, fx: 0, fy: 0, tx: 0, ty: 0, hold: 0 }, ink: 1, inn: 0, touch: 0, tube: 0, pick: -1, win: 0, badT: 0, oth: 1, wait: 0,
    cam: [0, 0, 1], join: [0, 0], fin: [0, 0], edge: null,
  };
  let T = 0;
  let t1 = 0;
  let born = null;
  let shown = -9;         // 图是什么时候出来的：看清了再示范
  let st = null;          // 正按着的这一笔
  let ring = null;        // 合上的圈 {Q, u}
  let end = null;
  let fade = false;
  let wetT = false;
  let dm = null;          // 示范 {k:'lens'|'ring'|'gap', t, P, i}
  let owed = false;       // 图还没到就叫了示范
  let first = true;
  const shows = demos(o.dice === true);
  let half = -1;          // 圈到一半松了手的是哪张：示范接着绕它，绕到合上（开了掷骰）
  let cyc = Math.floor(((o.seed == null ? Math.random() : o.seed) % 1) * n);
  let slip = 0;           // 圈松开了多少
  let slipTo = 0;
  let drops = null;
  let bits = null;
  let last = null;        // {over} 这次错了以后还能不能再来
  let from = null;        // 图从占位的地方挪到摆好的地方
  let tail = '';
  const modern = typeof o.multi === 'string', many = !!o.multi;  // 多选：圈可以有好几道，合上了就留着，点一下圈着的那张就擦掉；按了外壳的按钮才算交
  let rings = [];          // [{i, Q, u}]
  let label = '';
  let lost = false;
  g.grid = n === 4 && modern;
  if (many) g.me = new Array(n).fill(false);
  if (o.dice) { g.here = new Array(n).fill(false); g.on = new Array(n).fill(0); }   // here 哪几张到了，只在等图的时候有；on 每张淡进来多少，没到的一点不画

  /* ---------- 场。最外一圈格子永远空着：镜头拉远时贴图边上的值会被一直拉长 ---------- */
  function seg(a, b, pa, pb, rad) {
    const R = rad || 46;
    const x0 = Math.max(1, Math.floor((Math.min(a[0], b[0]) - R) * K));
    const x1 = Math.min(fw - 2, Math.floor((Math.max(a[0], b[0]) + R) * K));
    const y0 = Math.max(1, Math.floor((Math.min(a[1], b[1]) - R) * K));
    const y1 = Math.min(fh - 2, Math.floor((Math.max(a[1], b[1]) + R) * K));
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L = dx * dx + dy * dy || 1e-6;
    for (let y = y0; y <= y1; y += 1) {
      const py = (y + 0.5) / K - a[1];
      for (let x = x0, i = (y * fw + x0) * 4; x <= x1; x += 1, i += 4) {
        let ex = (x + 0.5) / K - a[0];
        let t = (ex * dx + py * dy) / L;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        ex -= dx * t;
        const ey = py - dy * t;
        const v = (1 - (Math.sqrt(ex * ex + ey * ey) - (a[2] + (b[2] - a[2]) * t) + 8) / 56) * 255;
        if (v > F[i]) { F[i] = v; F[i + 1] = (pa + (pb - pa) * t) * 255; }
      }
    }
    g.dirty = true;
  }
  function clean() { for (let i = 0; i < F.length; i += 4) { F[i] = 0; F[i + 1] = 0; } g.dirty = true; }
  function wipe() { clean(); g.ink = 1; fade = false; ring = null; slip = 0; slipTo = 0; if (many) rings.forEach((r) => { for (let i = 1; i < r.Q.length; i += 1) seg(r.Q[i - 1], r.Q[i], r.u[i - 1], r.u[i]); }); }
  // 画合上的圈，留 cut 这么长的口子
  function trace(cut) {
    const { Q, u } = ring;
    clean();
    for (let i = 1; i < Q.length && u[i - 1] < 1 - cut; i += 1) seg(Q[i - 1], Q[i], u[i - 1], u[i]);
  }
  function wet(px, py, r, f) {
    const x0 = Math.max(1, Math.floor((px - r) * K));
    const x1 = Math.min(fw - 2, Math.floor((px + r) * K));
    const y0 = Math.max(1, Math.floor((py - r) * K));
    const y1 = Math.min(fh - 2, Math.floor((py + r) * K));
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const q = 1 - (((x + 0.5) / K - px) ** 2 + ((y + 0.5) / K - py) ** 2) / (r * r);
        const i = y * fw + x;
        if (q > 0) seen[i] = Math.max(seen[i], Math.min(1, q * 1.7) * f);
      }
    }
    wetT = true;
  }
  // 看过的地方怎么留：药水慢慢显出来就不退；水会干；灰擦掉就没了；灯一走就暗
  function seenStep(dt) {
    if (!wetT) return;
    let any = false;
    const a = 1 - Math.exp(-dt * 2.6);
    for (let i = 0; i < N; i += 1) {
      const s = seen[i];
      let v = V[i];
      if (m === 0) {
        if (s <= v) continue;
        if (s - v > 0.02) any = true;
        v += (s - v) * a;
      } else if (m === 2) {
        if (s <= v) continue;
        v = s;
      } else {
        if (s <= 0 && v <= floor[i]) continue;
        v = s > v ? v + (s - v) * Math.min(1, dt * (m === 1 ? 9 : 22)) : v - dt * (m === 1 ? 0.17 * (0.35 + v * 0.9) : 2.4 * (0.3 + v));
        seen[i] = Math.max(0, s - dt * (m === 1 ? 0.9 : 9));
        v = Math.max(v, floor[i]);
        if (v < 0.004) v = 0; else if (v > floor[i]) any = true;
      }
      V[i] = v;
      F[i * 4 + 2] = v * 255;
    }
    wetT = any;
    g.dirty = true;
  }
  function light(list) {
    for (let i = 0; i < N; i += 1) if (floor[i]) { floor[i] = 0; V[i] = 0; seen[i] = 0; }
    list.forEach((on, k) => {
      if (!on) return;
      for (let y = 0; y < fh; y += 1) for (let x = 0; x < fw; x += 1) { const l = S.loc(g.R[k], [(x + 0.5) / K, (y + 0.5) / K]); if (Math.abs(l[0]) < 1.04 && Math.abs(l[1]) < 1.04) floor[y * fw + x] = 1; }
    });
    for (let i = 0; i < N; i += 1) { V[i] = Math.max(V[i], floor[i]); F[i * 4 + 2] = V[i] * 255; }
    g.dirty = true;
  }

  /* ---------- 图 ---------- */
  function place(ar) {
    const R = S.layout(ar, o.y0, o.y1, W, o.dice, modern);
    if (!g.grid) R.forEach((r, i) => { r.a = ((TILT[m] || [])[i] || 0) * (o.dice ? 0.4 : 1) * (Math.PI / 180); });
    return R;
  }
  /** 到了一张：先摆出来，还不能动手。here 哪几张到了，plain 哪几张是写着字的 */
  function part(R, here, plain) {
    if (g.ph !== 'load') return;
    const old = g.R;
    g.R = R;
    light(plain);
    from = null;
    if (!rm && g.on.some((v) => v > 0)) { from = { R: old, to: R, t: T }; g.R = old; }   // 一张都还没露面：直接摆好，不看着它挪
    if (g.inn === 0) here.forEach((v, i) => { if (v) g.on[i] = 1; });   // 很快就到的：跟着整张一起浮上来
    g.here = here.slice();
    o.kick();
  }
  // 图到齐了（或者等够了）。ar 每张宽比高，plain 哪几张是写着字的
  function ready(ar, plain, R, immediate) {
    if (g.ph !== 'load') return;
    const old = g.R;
    g.R = R || place(ar);
    if (g.on && g.inn === 0) g.on.fill(1);
    light(plain || []);
    from = null;   // 上一次还没挪完的作废，不然下一帧又摆回没到齐时的框
    if (!immediate && !rm && g.inn > 0.2 && (!g.on || g.on.some((v) => v > 0))) { from = { R: old, to: g.R, t: T }; g.R = old; }
    g.here = null;
    g.ph = 'play';
    shown = T;
    if (tail) { const x = tail; tail = ''; restore(x); } else if (owed) demo();
    o.kick();
  }

  /* ---------- 手 ---------- */
  function look(p) {
    const L = g.lens;
    let y = p[1] - LENS - 26;
    let x = p[0];
    if (y < sky) { y = sky; x += (p[0] < W / 2 ? 1 : -1) * smooth(LENS + 30, LENS - 30, p[1] - y) * (LENS + 34); }
    L.tx = clamp((x - 10 - LENS * 0.7) / (W - 20 - LENS * 1.4)) * (W - 20 - LENS * 1.4) + 10 + LENS * 0.7;
    L.ty = y;
    if (L.r < 3) { L.x = p[0]; L.y = p[1] - 10; }
    L.fx = p[0];
    L.fy = p[1];
    L.to = LENS;
    L.hold = 0;
    wet(p[0], p[1], m === 1 ? 27 : 25, 1);
  }
  function down(id, p) {
    if (g.ph === 'bad' && T - t1 > 0.8) settle();   // 错的那一下还没演完，手已经画下一笔：让手先走
    if ((g.ph !== 'play' && g.ph !== 'off') || st || from) return false;
    shows.touch();
    stopDemo();
    const i = S.hit(g.R, p);
    st = { id, p: [[p[0], p[1], S.nib(m, 0, 0)]], m: i >= 0 && S.ell(g.R[i], p) < 0.8 ? 'look' : '', t: T, len: 0, at: p, v: 0, void: false };
    g.fin = p;
    if (st.m) look(p);
    o.busy(true);
    o.kick();
    return true;
  }
  function move(id, p) {
    const s = st;
    if (!s || s.id !== id) return;
    if (modern) { s.len = Math.max(s.len, Math.hypot(p[0] - s.at[0], p[1] - s.at[1])); return; }
    const q = s.p[s.p.length - 1];
    const v = Math.hypot(p[0] - q[0], p[1] - q[1]);
    g.fin = p;
    g.touch = 1;
    o.kick();
    if (!s.m && Math.hypot(p[0] - s.p[0][0], p[1] - s.p[0][1]) > 5) { s.m = 'pen'; wipe(); g.pick = -1; g.ph = 'play'; o.feel('touch'); }
    if (s.m === 'look') look(p);
    if (v < 2.6) return;
    const e = [p[0], p[1], mix(q[2], S.nib(m, v, s.p.length), 0.35)];
    s.p.push(e);
    s.len += v;
    s.v = v;
    if (s.m === 'pen') { seg(q, e, 0.5, 0.5); if (m === 1) wet(p[0], p[1], 12, 0.8); g.tube = 1; }
    if (s.m === 'look' && s.len < 200) return;
    const c = S.loopOf(g.R, s.p, 5.75, s.m === 'look' ? 0.62 : 0.42);
    if (c === -2) s.void = true; else if (c && !s.void) shut(c);
  }
  function up(id) {
    const s = st;
    if (!s || s.id !== id) return;
    st = null;
    o.busy(false);
    o.kick();
    if (modern) { g.lens.to = 0; if (s.len < 12) choose(S.hit(g.R, s.at)); return; }
    if (s.m === 'pen') {
      const c = s.void ? null : S.loopOf(g.R, s.p, 4.95, 0.42);
      if (c && c !== -2) { st = s; shut(c); } else { fade = true; if (o.dice) half = around(s.p); }
      return;
    }
    if (T - s.t < 0.26 && s.len < 12) {
      const i = S.hit(g.R, s.at);
      if (g.ph === 'off' && i >= 0 && i === g.pick) { rejoin(true); return; }   // 没交上，点一下圈着的那张，圈重新合上
      if (many && rings.some((r) => r.i === i)) { drop(i); return; }
      if (i >= 0) look(s.at);
      g.lens.hold = T + 1.3;
    } else g.lens.to = 0;
  }
  // 这一笔绕着的是哪张：笔迹的正中离哪张最近
  function around(P) {
    const x = P.reduce((a, p) => a + p[0], 0) / P.length, y = P.reduce((a, p) => a + p[1], 0) / P.length;
    return g.R.reduce((a, r, i) => (Math.hypot(r.x - x, r.y - y) < Math.hypot(g.R[a].x - x, g.R[a].y - y) ? i : a), 0);
  }
  // 来电、下拉：这一笔不算
  function cancel() {
    if (!st) return;
    fade = st.m === 'pen';
    st = null;
    g.lens.to = 0;
    o.busy(false);
    o.kick();
  }

  // 圈合上，就是回答
  function close(P, i) {
    const Q = S.tidy(P, g.R[i]);
    if (o.multi === 'one') rings = [];
    if (many) { rings = rings.filter((r) => r.i !== i).concat({ i, Q, u: S.along(Q) }); g.join = [Q[0][0], Q[0][1]]; wipe(); return; }
    wipe();
    ring = { Q, u: S.along(Q) };
    trace(0);
    g.join = [Q[0][0], Q[0][1]];
    g.pick = i;
  }
  function shut(c) {
    const P = st.p.slice(c.from);
    st = null;
    g.lens.to = 0;
    g.lens.hold = 0;
    g.tube = 0;
    close(P, c.i);
    o.busy(false);
    hand();
  }
  function hand() { half = -1; if (many) { g.ph = 'play'; changed(); o.feel('snap'); return; } shows.done(); g.ph = 'wait'; t1 = T; o.feel('snap'); o.step(1); o.answer(g.pick); o.kick(); }
  function rejoin(send) { if (g.ph !== 'off') return; dm = null; slipTo = 0; if (send) hand(); else { g.ph = 'wait'; t1 = T; o.kick(); } }
  const picks = () => rings.map((r) => r.i).sort((a, b) => a - b);
  function tell() { const s = !many || g.ph !== 'play' || !rings.length ? '' : lost ? '重试' : '提交'; if (s !== label) { label = s; o.ready(s); } }
  function changed() { lost = false; tell(); o.changed(picks()); o.step(rings.length); o.kick(); }
  function drop(i) { rings = rings.filter((r) => r.i !== i); g.lens.to = 0; g.lens.hold = 0; wipe(); o.feel('touch'); changed(); }
  function submit() { if (!many || g.ph !== 'play' || !rings.length) return; cancel(); stopDemo(); wipe(); lost = false; shows.done(); g.ph = 'wait'; t1 = T; tell(); o.feel('snap'); o.answer(picks()); o.kick(); }
  const circle = (list) => { rings = []; list.forEach((i) => { if (i >= 0 && i < n) close(S.ring(g.R[i], i, 90, m, null, rim), i); }); wipe(); };
  // 不用手指画：读屏点一下就圈上
  function choose(i) { if ((g.ph !== 'play' && g.ph !== 'off') || from || !(i >= 0 && i < n)) return; shows.touch(); stopDemo(); if (many && rings.some((r) => r.i === i)) { drop(i); return; } cancel(); close(S.ring(g.R[i], i, 90, m, null, rim), i); hand(); }

  /* ---------- 回来了 ---------- */
  function receive(r) {
    if (many) { receiveMany(r); return; }
    if (r.kind === 'win') {
      if (g.ph === 'win' || g.ph === 'end') return;
      if (g.ph === 'load') { tail = { right: r.pick, play: true }; return; }
      cancel();
      stopDemo();
      if (!ring || (r.pick >= 0 && r.pick !== g.pick)) { const i = r.pick >= 0 ? r.pick : g.pick; if (i < 0) { g.ph = 'end'; o.settle({ ok: true, at: null }); return; } close(S.ring(g.R[i], i, 90, m, null, rim), i); }
      slipTo = 0; if (slip) { slip = 0; trace(0); }
      g.ph = 'win'; t1 = T; g.wait = 0; end = shape(); o.feel('right');
    } else if (r.kind === 'wrong') {
      // 说了没交上以后判错才到：圈还在就照样坏掉；手已经在画下一笔，只记下圈错的是哪张，马上交代
      if (g.ph === 'play') { if (r.pick >= 0) g.bad[r.pick] = SPOIL[m]; if (r.over) { cancel(); g.ph = 'end'; } o.settle({ ok: false, pick: r.pick }); o.kick(); return; }
      if ((g.ph !== 'wait' && g.ph !== 'off') || !ring) return;
      cancel(); stopDemo();
      last = { over: !!r.over };
      g.ph = 'bad'; t1 = T; g.wait = 0;
      if (slip) { slip = 0; slipTo = 0; trace(0); }
      drops = m === 1 ? S.drips(ring.Q) : null;
      bits = m === 2 ? S.shards(ring.Q) : null;
      o.feel('wrong');
    } else if (g.ph === 'wait') { g.ph = 'off'; slipTo = GAP; shows.touch(); }
    o.kick();
  }
  function mark() { g.me.fill(false); rings.forEach(q => { g.me[q.i] = true; }); }
  function receiveMany(r) {
    if (g.ph === 'win' || g.ph === 'end') return;
    if (r.kind === 'win') {
      if (g.ph === 'load') { tail = { picks: r.picks, play: true }; return; }
      cancel(); stopDemo();
      if (r.picks.length && r.picks.join() !== picks().join()) circle(r.picks);
      if (!rings.length) { g.ph = 'end'; o.settle({ ok: true, at: null }); return; }
      wipe(); mark();
      g.ph = 'win'; t1 = T; g.wait = 0; end = shape(); o.feel('right');
    } else if (r.kind === 'wrong') {
      if (g.ph !== 'wait' && !(g.ph === 'play' && rings.length)) { if (g.ph === 'play') o.settle({ ok: false }); return; }
      cancel(); stopDemo(); wipe();
      mark();
      last = { over: !!r.over, answers: r.answers || [] };
      g.ph = 'bad'; t1 = T; g.wait = 0;
      drops = m === 1 ? [].concat(...rings.map((q) => S.drips(q.Q))) : null;
      bits = m === 2 ? [].concat(...rings.map((q) => S.shards(q.Q))) : null;
      o.feel('wrong');
    } else if (g.ph === 'wait') { g.ph = 'play'; lost = true; shows.touch(); }
    tell();
    o.kick();
  }
  // 几张一起的外框：镜头推到装得下它们
  function group() {
    const c = { l: 1e9, t: 1e9, r: -1e9, b: -1e9 };
    rings.forEach((q) => { const r = g.R[q.i]; const w = r.w * Math.abs(Math.cos(r.a)) + r.h * Math.abs(Math.sin(r.a)); const h = r.w * Math.abs(Math.sin(r.a)) + r.h * Math.abs(Math.cos(r.a)); c.l = Math.min(c.l, r.x - w); c.r = Math.max(c.r, r.x + w); c.t = Math.min(c.t, r.y - h); c.b = Math.max(c.b, r.y + h); });
    return { x: (c.l + c.r) / 2, y: (c.t + c.b) / 2, w: (c.r - c.l) / 2, h: (c.b - c.t) / 2, a: 0 };
  }
  // 一次停在读回复的位置：有话就贴着上沿，没话就停在「继续」上面那块的正中，收场不再移一次
  function shape() {
    const said = o.say ? o.say() : 0;
    const top = o.peak == null ? o.y0 : Math.max(o.peak, -(o.up || 0));
    const put = (y) => S.closeUp(many ? group() : g.R[g.pick], many ? [].concat(...rings.map((q) => q.Q)) : ring.Q, W, y, Math.min(460, Math.max(120, (o.room || H - o.y0 - 90) - said)));
    const e = put(top);
    if (said || !o.floor) return e;
    const mid = (o.top + o.floor - e.at.h) / 2 - o.top;
    return mid > top ? put(mid) : e;
  }
  // 重进、换配色：直接是那个样子，不重演。right 是第几张，wrong 是圈错过的那几张
  function restore(x) {
    if (g.ph === 'load') { tail = x; return; }
    if (many) {
      if (x.play) { receiveMany({ kind: 'win', picks: x.picks }); return; }
      circle(x.picks || []);
      if (x.done && !rings.length) { g.ph = 'end'; o.settle({ ok: true, at: null }); } else if (x.done) { mark(); end = shape(); finish(); }
      tell();
      o.kick();
      return;
    }
    (x.wrong || []).forEach((i) => { if (i >= 0) g.bad[i] = SPOIL[m]; });
    if (x.right >= 0) {
      if (x.play) { receive({ kind: 'win', pick: x.right }); return; }
      close(S.ring(g.R[x.right], x.right, 90, m, null, rim), x.right);
      end = shape();
      finish();
    } else if (x.right === -1 && x.done) { g.ph = 'end'; o.settle({ ok: true, at: null }); }
    o.kick();
  }
  function settle() {
    if (many) {
      drops = null; bits = null; g.badT = 0; g.me.fill(false);
      if (g.ph !== 'show') { rings = []; wipe(); }
      if (g.ph === 'bad' && last.over && last.answers.length) { circle(last.answers); g.ph = 'show'; t1 = T; o.feel('snap'); return; }
      g.ph = last.over ? 'end' : 'play';
      changed();
      o.settle({ ok: false });
      return;
    }
    const { pick } = g;
    g.bad[pick] = SPOIL[m];
    g.badT = 0;
    g.pick = -1;
    drops = null;
    bits = null;
    wipe();
    g.ph = last && last.over ? 'end' : 'play';
    o.step(0);
    o.settle({ ok: false, pick });
  }
  function finish() {
    from = null;
    if (g.on) g.on.fill(1);
    g.inn = 1; g.win = 3; g.oth = 0; g.cam = [end.x, end.y, end.z]; g.ph = 'end';
    const M = 12;
    const x = Math.max(0, end.at.x - M);
    const y = Math.max(-(o.up || 0), end.at.y - M);
    g.edge = [x, y, Math.min(W, end.at.x + end.at.w + M) - x, Math.min(H, end.at.y + end.at.h + M) - y];
    o.settle({ ok: true, at: { x: g.edge[0], y: g.edge[1], w: g.edge[2], h: g.edge[3] } });
  }
  function skip() {
    if (g.ph === 'bad') settle();
    else if (g.ph === 'win') finish();
    o.kick();
  }

  /* ---------- 示范 ---------- */
  // 头一次：镜片从第一张滑到第二张，再绕一张走大半圈，自己退掉。以后只走大半圈，按顺序换下一张，不泄题。
  // 没交上时：圈合拢一下，又松开
  function demo() {
    if (!shows.can()) return;
    if (g.ph === 'load' || from) { owed = true; return; }
    if (st || dm || (g.ph !== 'play' && g.ph !== 'off')) return;
    owed = false;
    shows.did();
    dm = { k: g.ph === 'off' ? 'gap' : first && !rm && half < 0 ? 'lens' : 'ring', t: Math.max(T, shown + 0.55), at: 0, i: free(half >= 0 ? half : cyc % n), all: half >= 0 };
    if (g.ph === 'play') first = false;
    o.kick();
  }
  function nudge() {
    if (g.ph === 'load' || from || st || dm || g.ph !== 'play') return false;
    dm = { k: 'ring', t: T, at: 0, i: free(half >= 0 ? half : cyc % n), all: half >= 0 };
    o.kick();
    return true;
  }
  // 示范找一张还没圈的
  function free(i) { for (let k = 0; many && k < n; k += 1) if (!rings.some((r) => r.i === (i + k) % n)) return (i + k) % n; return i; }
  function stopDemo() { owed = false; if (!dm) return; if (dm.k === 'gap') slipTo = GAP; else { g.lens.to = 0; fade = dm.k === 'ring'; if (dm.k === 'ring') cyc += 1; } dm = null; }
  function demoStep() {
    const t = T - dm.t;
    if (t < 0) return;
    if (dm.k === 'gap') { slipTo = t < (rm ? 1.2 : 0.75) ? 0 : GAP; if (t > 1.3) dm = null; return; }
    if (dm.k === 'lens') {
      if (t < 1.5) { const a = g.R[0]; const b = g.R[1]; const u = smooth(0.25, 1.3, t); look([mix(Math.max(side, a.x - a.w * 0.3), b.x + b.w * 0.2, u), mix(a.y, b.y, u)]); return; }
      g.lens.to = 0;
      dm = { k: 'ring', t: T, at: 0, i: dm.i };
      return;
    }
    if (!dm.P) { dm.P = S.ring(g.R[dm.i], dm.i, 90, m, side && [side, W - side], rim); wipe(); }
    const most = dm.all ? 90 : 64, k = rm ? most : Math.floor(smooth(-0.15, 1.2, t) * most);
    while (dm.at < k) { seg(dm.P[dm.at], dm.P[dm.at + 1], 0.5, 0.5); dm.at += 1; g.fin = dm.P[dm.at].slice(0, 2); if (!rm) { g.touch = Math.max(g.touch, 0.4); g.tube = 1; } }
    if (t > (rm ? 1.6 : 1.45)) stopDemo();
  }

  /* ---------- 坏掉 ---------- */
  function fall(t) {
    clean();
    bits.forEach((h) => {
      const u = Math.max(0, t - 0.14 - h.d);
      const a = h.w * u * u * 1.6;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const X = h.c[0] + h.vx * u * u;
      const Y = h.c[1] + h.g * u * u;
      const e = Math.max(0.2, 1 - u * 0.75);
      const z = h.p.map((p) => [X + p[0] * c - p[1] * s, Y + p[0] * s + p[1] * c, p[2] * e]);
      for (let j = 1; j < z.length; j += 1) seg(z[j - 1], z[j], 0.5, 0.5, 16);
    });
  }
  function drip(t) {
    drops.forEach((d) => {
      const u = clamp((t - 0.1 - d.d) * d.v);
      const y = d.s + d.l * (1 - (1 - u) ** 2.4);
      if (y - d.y < 0.8 || d.z) return;
      const X = (v) => d.x + Math.sin(v * 0.09 + d.q) * 1.1;
      const w = (v) => d.w * (1.25 - 0.5 * clamp((v - d.s) / d.l));
      seg([X(d.y), d.y, w(d.y)], [X(y), y, w(y)], 0.5, 0.5);
      d.y = y;
      if (u >= 1) { d.z = true; seg([X(y), y - 1, d.w * 1.25], [X(y), y + 1.5, d.w * 1.55], 0.5, 0.5); }
    });
  }

  /* ---------- 一帧。还要再来就回 true ---------- */
  function step(dt, now) {
    T = now;
    if (born == null) born = T;
    const L = g.lens;
    let go = false;
    if (g.on) g.on.forEach((v, i) => { if (v < 1 && (!g.here || g.here[i])) { g.on[i] = rm ? 1 : Math.min(1, v + dt * 2.6); go = true; } });
    if (g.ph === 'load') {
      // 图很快就到的话，占位的样子不露面；减弱动态时不明暗。开了掷骰的没有占位，没到就只有题目
      if (T - born > 0.25) g.inn = Math.min(1, g.inn + dt * 2.6);
      if (g.here && g.inn > 0) g.oth = 1; else g.oth = rm ? 0.5 : 0.5 + 0.2 * Math.sin((T - born) * 3.4);
      if (!from) return (!rm && !g.on) || g.inn < 1 || go;
    }
    if (from) {
      const u = smooth(0, 0.4, T - from.t);
      g.R = from.to.map((b, i) => { const a = from.R[i]; return { x: mix(a.x, b.x, u), y: mix(a.y, b.y, u), w: mix(a.w, b.w, u), h: mix(a.h, b.h, u), a: b.a }; });
      if (u >= 1) { g.R = from.to; from = null; if (owed) demo(); }
      go = true;
      if (g.ph === 'load') return true;
    }
    if (g.inn < 1) { g.inn = Math.min(1, g.inn + dt * (rm ? 99 : 2.6)); go = true; }
    if (g.ph !== 'win' && g.ph !== 'end' && g.oth < 1) { g.oth = Math.min(1, g.oth + dt * 3); go = true; }
    if (dm) { demoStep(); go = true; }
    if (st) {
      go = true;
      if (!st.m && T - st.t > 0.17 && S.hit(g.R, st.at) >= 0) { st.m = 'look'; look(g.fin); }
    }
    const w = g.ph === 'wait' ? (rm ? 0 : breath(T - t1)) : Math.max(0, g.wait - dt * 6);      // 等久了整圈一起慢慢明暗，没有东西跑
    if (w !== g.wait || (g.ph === 'wait' && !rm)) go = true;
    g.wait = w;
    if (slip !== slipTo && ring) {
      const v = slip + Math.sign(slipTo - slip) * dt * (rm ? 99 : 0.7);
      slip = slipTo > slip ? Math.min(slipTo, v) : Math.max(slipTo, v);
      trace(slip);
      go = true;
    }
    if (L.hold && T > L.hold) { L.to = 0; L.hold = 0; }
    if (L.hold) go = true;
    if (L.to || L.r > 0.5) {
      const k = 1 - Math.exp(-dt * (rm ? 99 : L.to ? 13 : 20));
      L.r += (L.to - L.r) * k;
      if (L.to) { L.x += (L.tx - L.x) * k; L.y += (L.ty - L.y) * k; } else L.y += (L.fy - 10 - L.y) * k * 0.5;
      go = true;
    } else L.r = 0;
    if (fade && many) { wipe(); go = true; }   // 别的圈还在，这一笔直接收掉
    if (g.ph === 'show') { if (T - t1 > 1.6) settle(); go = true; }
    if (fade) { g.ink -= dt * (m === 3 ? 4 : 2.1); if (g.ink <= 0) wipe(); go = true; }
    if (g.touch > 0) { g.touch = st ? 1 : Math.max(0, g.touch - dt * 4); go = true; }
    if (g.tube > 0 && !(st && st.m === 'pen')) { g.tube = Math.max(0, g.tube - dt * 3); go = true; }
    const t = T - t1;
    if (g.ph === 'bad') {
      g.badT = rm ? 0.9 : Math.max(0.001, t);
      if (drops) drip(rm ? 9 : t);
      if (bits) fall(rm ? 0.3 : t);
      if (t > (rm ? 0.9 : 1.65)) settle();
      go = true;
    }
    if (g.ph === 'win') {
      g.win = rm ? 3 : Math.max(0.001, t);
      g.oth = 1 - smooth(0.5, 1.25, g.win);
      let e = 1 - (1 - clamp((g.win - 0.95) / 1.25)) ** 3;
      e = mix(e, smooth(0, 1, e), 0.5);
      const z = end.z ** e;
      const f = Math.abs(end.z - 1) < 1e-4 ? e : (z - 1) / (end.z - 1);
      g.cam = [end.x * f, end.y * f, z];
      if (g.win >= 2.75) finish(); else go = true;
    }
    seenStep(dt);
    return go || wetT;
  }

  // 圈是顺着画的还是倒着画的
  const cw = () => !!ring && ring.Q.reduce((s, a, i) => { const b = ring.Q[(i + 1) % ring.Q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) > 0;
  // 现在看得见的那条线，只给没有 webgl 时的画法用
  function line() {
    if (many) return st && st.m === 'pen' ? st.p : dm && dm.P ? dm.P.slice(0, dm.at + 1) : [];
    if (ring) return ring.Q.filter((_, i) => ring.u[i] <= 1 - slip);
    if (st && st.m === 'pen') return st.p;
    return dm && dm.P ? dm.P.slice(0, dm.at + 1) : [];
  }

  // 画面停着时不走帧，T 也停着。外面叫进来先对一次钟：不然停了几秒以后的第一笔会当成按住不动的「看」，示范一闪就过
  const fresh = (fn) => (...a) => { if (o.now && born != null) T = Math.max(T, o.now()); return fn(...a); };
  g.R = place(new Array(n).fill(o.dice ? 4 / 3 : 1));   // 图还没到的占位
  const lines = () => rings.map((r) => r.Q).concat([line()]);
  return { g, cw, line, lines, picks, submit: fresh(submit), place, part: fresh(part), ready: fresh(ready), light, down: fresh(down), move: fresh(move), up: fresh(up), cancel, choose: fresh(choose), rejoin: fresh(rejoin), receive: fresh(receive), restore: fresh(restore), demo: fresh(demo), nudge: fresh(nudge), skip, step, now: () => T, home: () => (from ? from.to : g.R), low: () => Math.max(...g.R.map((r) => r.y + r.h)) };
}

module.exports = { createModel, MATS, TILT };
