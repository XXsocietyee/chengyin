// 句号题：手和状态。不碰 wx，时间由 step(秒) 往前走。
// ph：in 圆长出来 | play 能动 | judge 松手，转回去、开始胀 | wait 胀着等回执 | bad 瘪下去 | hit 胀破 | good 收成一个句号 | done
const { mix, clamp, ease } = require('../../q-kit/u.js');
const { breath, sit, demos } = require('../../q-kit/still.js');

const LAND = 0.34;
const { LX, LW, fit, opt, round, near, big, hang } = require('./type.js');
const { many } = require('./many.js');

const PI = Math.PI;
const END = PI / 2;                  // 最底下
const CX = 195;
const FROM = 1.02;                  // 外壳的进场走了这么多秒才轮到这里，接着原型的同一秒往下长
const IN = 2.05;
// 剩几个圆：[离圆心多远, 圆多大, 字最大多大]
const RING = [0, [96, 128, 54], [104, 100, 48], [118, 97, 44], [132, 88, 40], [138, 77, 34], [134, 63, 28]];
// n 个圆围一圈，横着最远只到 lim：摆好和拨到底两种停法，圆和圆都还隔着 TOUCH，最大能多大
const TOUCH = 4;
const hold = (x, m) => Math.max(-m, Math.min(m, x));
function snug(n, far, r0, lim) {
  const gap = (r, a0) => {
    const L = Array.from({ length: n }, (_, i) => { const a = a0 + ((2 * PI) / n) * i; return [hold(Math.cos(a) * far, lim - r), Math.sin(a) * far]; });
    return Math.min(...L.map((p, i) => Math.hypot(p[0] - L[(i + 1) % n][0], p[1] - L[(i + 1) % n][1]))) - r * 2;
  };
  let r = Math.min(r0, lim);
  while (n > 1 && r > r0 * 0.8 && Math.min(gap(r, END), gap(r, END + PI / n)) < TOUCH) r -= 0.25;
  return r;
}
// 最左最右那两个的圆心离屏边至少 side（宽 390 算）：离圆心多远收到刚好。五个、六个才用得着
const reach = (n, side) => {
  const far = Math.max(...Array.from({ length: n }, (_, i) => Math.abs(Math.cos(END + ((2 * PI) / n) * (i + 0.5)))));
  return side && far > 0.01 ? Math.min(RING[n][0], (CX - side) / far) : RING[n][0];
};
const { seg, out, back } = ease;
const expo = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? Math.pow(2, 18 * k - 9) / 2 : (2 - Math.pow(2, 9 - 18 * k)) / 2);
const turn = (d) => { let v = d % (2 * PI); if (v > PI) v -= 2 * PI; if (v <= -PI) v += 2 * PI; return v; };

// o.edge：圆离左右屏边至少多远（宽 390 算）。没给就是没开掷骰，照网页的数，圆会出屏一点。o.side：圆心离左右屏边至少多远，从圆心起手往底下拨不会变成返回
// o：S 画风（pack 的结果，要带 mc 量字）、data contract.question()、H 这一屏多高、top 标题从哪开始（都按宽 390 算）、reduced、emit(名字, 内容)
function Dot(o) {
  const S = o.S;
  const emit = o.emit || (() => {});
  const g = {
    S, H: o.H, top: o.top, q: o.data.q, ph: 'in', now: 0, pt: 0, rot: { x: 0, v: 0 }, hs: { x: 1, v: 0 },
    rf: -9, lt: -9, full: 0, held: null, pk: null, arm: null, lost: false, show: null, fl: 0, breath: null, tone: 0, seq: 0, fail: 0, moving: true,
    o: o.data.options.slice(0, 6).map((q, i) => ({ i, id: q.id, t: q.label, s: { x: 1, v: 0 }, sw: 0, dead: false })),
  };
  let hints = (o.data.hints || []).length;
  let next = '';
  let stepping = false;
  let sent = false;                  // 发出去了，还没收到回执
  let verdict = null;
  let tick = 0;
  let early = false;
  const shows = demos(o.again === true);
  const lim = o.edge ? CX - o.edge - (o.data.multi ? 3.2 : 0) : 0;   // 圆的外沿横着最远到哪；多选点亮了外面还有一圈边
  const inside = o.small ? near : round;   // 圆里的字，小屏按词断
  let lead = IN - FROM;               // 外壳从题装上就开始数示范，原型从圆长好才数：没碰过之前，每次晚这么多

  const live = () => g.o.filter((q) => !q.dead);
  const t = () => g.now - g.pt;
  // 一步里换阶段，等这一步走完才算数，不然后面的判断会拿着旧时间把动画跳过去
  function set(p) { if (stepping) next = p; else { g.ph = p; g.pt = g.now; } }
  // 对错那一下整屏不晃；城市的灯闪一下
  const flash = () => { g.fl = S.mat === 'cyber' ? 1 : 0; };
  const paint = (k) => { g.tone = k; emit('tone', k); };

  // 还剩几个圆，就重新围一圈；字号收齐，最大的不超过最小的 1.35 倍。k 是矮屏上圆缩多少
  function ring(k) {
    const a = live();
    const n = a.length;
    const v = [reach(n, o.side), RING[n][1], RING[n][2]].map((x) => x * k);
    const st = (2 * PI) / n;
    let m = 99;
    g.rot.x = g.rot.v = 0;
    g.RH = v[0];
    g.r = lim ? snug(n, v[0], v[1], lim) : v[1];
    g.C = g.H - 10 - (o.foot || 0) - v[0] - v[1];
    if (S.card && g.many && g.said !== undefined) {
      // 答错后，最下排圆给宠物和话留位置，点击仍用同一套圆心。
      const floor = g.H - (o.foot || 0) - (o.small ? 110 : 94);
      g.C = Math.min(g.C, floor - Math.cos(PI / n) * g.RH - g.r);
    }
    // 圆收小了字不跟着缩：还按原来那么大的圆排，四角真碰到圆边的才按收小的排
    const put = (q, z) => {
      const f = inside(S, q.t, v[1] * 1.46, v[1] * 1.2, z, 9.5);
      const mid1 = (f.L.length - 1) / 2;
      return g.r === v[1] || f.L.every((l, i) => Math.hypot(l[1] / 2, Math.abs(i - mid1) * f.lh + f.z / 2) <= g.r) ? f : inside(S, q.t, g.r * 1.46, g.r * 1.2, z, 9.5);
    };
    a.forEach((q, i) => { q.a0 = END + st * (i + 0.5); q.n = i; q.f = put(q, v[2]); m = Math.min(m, q.f.z); });
    m = Math.round(m * 1.35);
    a.forEach((q) => { if (q.f.z > m) q.f = put(q, m); });
    g.hy1 = g.C - g.RH * (n % 2 ? 1 : Math.cos(PI / n)) - v[1] - 14;
  }

  // 标题那一块。没话说时题目占满；有话时题目让小，话在下面，末尾的句号由瘪掉的那个圆来当
  function lay(say, dot) {
    const h = g.hy1 - g.top;
    if (!say) {
      const r = { say: '', q: big(S, g.q, h, 84, 13), over: 0 };
      // 开了掷骰、圆少题面又短：题面加圆不到一屏一半的，题面再放大
      if (o.again && live().length <= 3 && r.q.h + g.r * 2 < (g.H - g.top - (o.foot || 0)) * 0.5) { const more = big(S, g.q, h, 124, 13); if (more.L.length <= r.q.L.length + 1) r.q = more; }
      const l = r.q.L[r.q.L.length - 1];
      r.over = r.q.h - h;
      if (dot) r.dot = [LX + l[1] + r.q.z * 0.5, g.top + r.q.h - r.q.lh / 2 + r.q.z * 0.3, 0];
      return r;
    }
    const q = fit(S, g.q, LW, Math.min(110, h * 0.4), 22, 13);
    const own = dot && /。$/.test(say);
    const my = g.top + q.h + 18;
    const m = big(S, own ? say.slice(0, -1) : say, h - q.h - 18, 40, 13);
    const l = m.L[m.L.length - 1];
    const r = { say, q, m, my, over: q.h + 18 + m.h - h };
    if (dot) r.dot = [LX - hang(l[0]) * m.z + l[1] + m.z * 0.5, my + m.h - m.lh / 2 + m.z * 0.3, own ? m.z * 0.24 : 0];
    return r;
  }
  // 矮屏加长字：放不下就把圆缩一点，字不缩到看不清
  function arrange(say, dot, keep) {
    const rot = Object.assign({}, g.rot);
    let l;
    for (let k = 1; k > 0.7; k -= 0.07) { ring(k); l = lay(say, dot); if (l.over < 1) break; }
    if (keep) g.rot = rot;
    return l;
  }
  function swap(l, wait) { g.ol = g.lay; g.lay = l; g.lt = g.now + (wait || 0); g.full = g.lt + 0.8; g.moving = true; }

  const need = (q) => turn(END - q.a0);
  function pos(q) {
    const a = q.a0 + g.rot.x;
    const w = q.sw;
    const k = q.p0 ? expo(seg(g.now, g.rf, g.rf + 0.55)) : 1;
    const far = Math.cos(a) * g.RH;
    let x = CX + (lim ? hold(far, lim - g.r) : far);
    let y = g.C + Math.sin(a) * g.RH;
    let r = g.r * q.s.x;
    if (q.dead) [x, y, r] = q.p0;
    else if (k < 1) { x = mix(q.p0[0], x, k); y = mix(q.p0[1], y, k); r = mix(q.p0[2], r, k); }
    if (w) { x = mix(x, CX, w * 0.35); y = mix(y, g.C, w * 0.35); r *= 1 + w * 0.62; } else if (g.pk && g.pk !== q && g.pk.sw > 0) {
      const o1 = pos(g.pk);
      const d = Math.hypot(x - o1[0], y - o1[1]) || 1;
      const p = Math.max(0, o1[2] + r + 3 - d);
      x += ((x - o1[0]) / d) * p;
      y += ((y - o1[1]) / d) * p;
      const lo = g.hy1 + 8 + r;
      if (p && y < lo) {             // 顶上是字，挤不上去就往旁边滑
        const D = o1[2] + r + 3;
        const dy = lo - o1[1];
        y = lo;
        if (Math.abs(dy) < D) x = o1[0] + (x < o1[0] ? -1 : 1) * Math.max(Math.abs(x - o1[0]), Math.sqrt(D * D - dy * dy));
      }
    }
    return g.many ? g.many.pos(q, [x, y, r]) : [x, y, r];
  }

  // ---- 手 ----
  const angle = (p) => Math.atan2(p[1] - g.C, p[0] - CX);
  const open = () => g.ph === 'in' || g.ph === 'play';
  function down(p) {
    if (g.many) return g.many.down(p);
    g.show = null;
    early = false;
    lead = 0;
    shows.touch();
    if (!open() || g.held) return false;
    const q = live().find((x) => { const c = pos(x); return Math.hypot(c[0] - p[0], c[1] - p[1]) < c[2] + 4; });
    if (!q) return false;
    if (g.ph === 'in') set('play');
    if (g.arm !== q) { g.arm = null; g.lost = false; }
    g.held = q;
    g.pa = angle(p);
    g.w = 0;
    g.r1 = g.to = g.rot.x;
    g.nn = turn(END - q.a0 - g.rot.x);
    g.at = Math.abs(g.nn) < 0.12;
    tick = 0;
    q.s.v = -3;
    g.moving = true;
    emit('busy', true);
    emit('feel', 'touch');
    return true;
  }
  // 从哪一边绕下来都行
  function move(p) {
    if (g.many) { g.many.move(p); return; }
    if (!g.held) return;
    const a = angle(p);
    g.w += turn(a - g.pa);
    g.pa = a;
    const s = g.w < 0 ? -1 : 1;
    const N = g.nn * s >= 0 ? Math.abs(g.nn) : 2 * PI - Math.abs(g.nn);
    // 已经在最底下的，往哪边拨都是离开
    const v = Math.abs(g.nn) < 0.12 ? Math.abs(g.w) : Math.min(N, Math.abs(g.w));
    const was = g.at;
    g.at = Math.abs(g.nn) < 0.12 ? v < 0.24 : N - v < 0.12;
    g.to = g.r1 + (g.at ? g.nn + (g.nn * s >= 0 ? 0 : s * 2 * PI) : v * s);
    if (g.at && Math.abs(g.nn) < 0.12) g.to = g.r1 + g.nn;
    const k = Math.floor(v / 0.26);
    if (g.at !== was) { if (g.at) emit('feel', 'snap'); } else if (k !== tick) emit('feel', 'touch');
    tick = k;
  }
  function up(cancel) {
    if (g.many) { g.many.up(cancel); return; }
    const q = g.held;
    if (!q) return;
    g.held = null;
    emit('busy', false);
    if (g.at && !cancel) submit(q);
    else if (g.arm !== q || !g.at) { g.arm = null; g.lost = false; }
    g.at = false;
  }
  function submit(q) {
    g.arm = null;
    g.lost = false;
    g.pk = q;
    g.show = null;
    shows.done();
    g.r0 = g.rot.x;
    g.tt = 0.34 + Math.abs(g.r0) * 0.2;
    sent = true;
    set('judge');
    g.moving = true;
    emit('answer', { index: q.i });
    if (o.reduced) run(() => g.ph !== 'judge');
  }
  // 不拖的人：点一下它自己转到最底下，再点一下就是松手
  function tap(i) {
    if (g.many) { g.many.tap(i); return; }
    const q = g.o[i];
    if (!q || q.dead || g.held || !open()) return;
    shows.touch();
    g.show = null;
    early = false;
    lead = 0;
    if (g.ph === 'in') set('play');
    g.moving = true;
    if (g.arm === q) { g.rot.x = need(q); submit(q); return; }
    g.arm = q;
    g.lost = false;
    emit('feel', 'touch');
    if (o.reduced) { g.rot.x = need(q); g.rot.v = 0; }
  }
  // 读屏：每个选项一个按钮，按一下就选
  function choose(i) {
    if (g.many) { g.many.tap(i); return; }
    const q = g.o[i];
    if (!q || q.dead || g.held || !open()) return;
    if (g.arm !== q) tap(i);
    if (g.arm === q) tap(i);
  }
  // 示范：第一个圆往底下晃一截，底下那颗句号跟着鼓一下。数照网页 play.js 的 tz、7-dot.js 的 step 和 stop。不作答
  function demo() {
    if (!shows.can()) return false;
    if (g.many) return g.many.demoGo();
    if (g.ph === 'in') { early = true; return true; }      // 圆还没长好，长好了马上演
    if (g.ph !== 'play' || g.held || g.show || o.reduced || (g.arm && !o.again)) return false;
    shows.did();
    if (g.arm) { g.show = { q: g.arm, t: 0, press: true }; g.moving = true; return true; }   // 点过一下，停在最底下了：它自己按下去、弹起来，再点一下就是交
    g.show = { q: live()[0], t: -lead / 1.8 };
    g.moving = true;
    return true;
  }

  // ---- 回执 ----
  function receipt(r, phase) {
    if (g.many) { g.many.receipt(r, phase); return; }
    if (!r) return;
    const news = r.seq > g.seq;
    const lost = r.fail > g.fail;
    g.seq = Math.max(g.seq, r.seq);
    g.fail = Math.max(g.fail, r.fail);
    if (r.all && ['hit', 'good', 'done'].indexOf(g.ph) < 0) judged(r, true);
    else if (news && !r.all) judged(r, false);
    else if (sent && (lost || phase === 'play' || phase === 'off')) dropped();
    else if (!r.all && r.text && g.lay.say && g.said !== r.text && g.said !== undefined && !sent) { g.said = r.text; swap(lay(r.text, 1)); }
  }
  function judged(r, ok) {
    const q = (!sent && g.o.find((x) => x.id === r.pick)) || g.pk || g.arm || g.o.find((x) => x.id === r.pick) || (ok ? live()[0] : null);
    sent = false;
    lead = 0;
    g.held = g.arm = g.show = null;
    g.lost = false;
    if (!q || q.dead) { emit('settle', { seq: g.seq }); return; }
    if (g.ph !== 'judge' && g.ph !== 'wait') { g.pk = q; g.r0 = g.rot.x; g.tt = 0.34 + Math.abs(g.r0) * 0.2; set('judge'); }
    verdict = { ok, text: r.text || '' };
    g.moving = true;
    if (o.reduced) run(() => g.ph === 'done' || g.ph === 'play');
  }
  // 没交上：它回到最底下那颗句号上，空心，点一下或者松一下就再交一次
  function dropped() {
    sent = false;
    g.lost = true;
    shows.touch();
    g.arm = g.pk;
    g.rot.v = 0;
    g.moving = true;
    set('play');
    if (o.reduced) run(() => !g.pk && Math.abs(g.rot.x - need(g.arm)) < 0.002);
  }
  function fall() {
    const q = g.pk;
    const s0 = q.sw;
    q.sw = 0;
    g.o.forEach((x) => { if (!x.dead) x.p0 = pos(x).concat(x.f.z); });
    q.sw = s0;
    q.dead = true;
    if (!live().length) g.o.forEach((x) => { x.dead = x === q && g.o.length > 1; });
    g.said = verdict.text;
    g.rf = g.now + 0.46;
    swap(arrange(verdict.text, 1), 0.46);
    g.full = g.now + 1.6;
    g.hs.v = -5;
    g.sv = { x: s0, v: -7 };
    set('bad');
    flash();
    emit('feel', 'wrong');
  }

  // 走一步。返回还在不在动；不动了就可以停帧，换成清楚的普通文字
  function step(dt) {
    stepping = true;
    g.now += dt;
    g.fl *= Math.exp(-dt * 5);
    const T = t();
    g.o.forEach((q) => { sit(q.s, g.held === q ? (g.at ? 1.1 : 1.05) : g.show && g.show.press && g.show.q === q ? 1 - 0.16 * Math.sin(clamp(g.show.t) * 2 * PI) ** 2 : 1, dt, 0.002); });
    sit(g.hs, 1, dt, 0.002);
    if (g.ph === 'in' && T > IN - FROM) set('play');
    if (g.ph === 'play') {
      if (early) { early = false; if (demo()) g.show.t = 0; }
      if (g.pk) { g.pk.sw *= Math.exp(-dt * 9); if (g.pk.sw < 0.01) { g.pk.sw = 0; g.pk = null; } }
      let to = g.arm ? need(g.arm) : 0;
      if (g.show) {
        const w = g.show;
        w.t += dt / 1.8;
        if (!w.press) to = w.t < 0 ? 0 : Math.sin(clamp(w.t * 1.1) * Math.PI) * 0.42 * (need(w.q) < 0 ? -1 : 1);
        if (w.t >= 1) { g.show = null; if (!w.press) to = 0; }
      }
      if (g.held) g.rot.x += (g.to - g.rot.x) * (1 - Math.exp(-dt * 26));
      else sit(g.rot, to, dt, 0.008);
    }
    if (g.many) g.many.step(dt);
    if (g.ph === 'judge' || g.ph === 'wait') {
      let u = out(T / LAND);             // 转回去、胀起来一起走，LAND 秒停死；什么时候揭晓还照原来的数
      if (S.mat === 'survival') u = Math.floor(u * 7 + 0.3) / 7;
      if (g.ph === 'wait') u = 1;
      g.rot.x = g.r0 * (1 - u);
      g.rot.v = 0;
      const v = Math.floor((Math.abs(g.r0) * u) / 0.26);
      if (v !== tick) { tick = v; if (u < 1) emit('feel', 'touch'); }
      const w = g.ph === 'wait' ? 1 : clamp((T - g.tt) / 0.62);
      // 胀到顶就停住，等久了只有明暗；对和错在回执到之前一模一样
      g.pk.sw = g.ph === 'wait' ? 1 : out(T / LAND);
      g.breath = g.ph === 'wait' && !o.reduced ? breath(T + 0.6) : null;   // 胀满已经过了 0.6 秒
      if (w >= 1) {
        if (!verdict) { if (g.ph === 'judge') set('wait'); } else {
          g.breath = null;
          g.rot.x = 0;
          if (verdict.ok) { g.o0 = pos(g.pk); poster(); set('hit'); emit('feel', 'heal'); } else fall();   /* 胀破那一下两连震 [20,30,40] */
          verdict = null;
        }
      }
    }
    if (g.ph === 'bad') {
      sit(g.sv, 0, dt, 0.002);
      g.pk.sw = g.sv.x * (1 - seg(T, 0.4, 0.6));
      if (T > 1.2) { g.pk.sw = 0; g.pk = null; set('play'); emit('settle', { seq: g.seq }); }
    }
    if (g.ph === 'hit') {
      if (g.tone === 0 && T > 0.3) paint(1);
      if (T > 1.75) { g.pk.sw = 0; paint(-1); set('good'); flash(); emit('feel', 'right'); }
    }
    if (g.ph === 'good' && T > 1.4) set('done');
    stepping = false;
    if (next) { const p = next; next = ''; set(p); if (p === 'done') emit('settle', { seq: g.seq, at: { x: 0, y: g.py - 6, w: 390, h: g.ch + 12 } }); }
    const calm = (s, to) => Math.abs(s.v) < 0.02 && Math.abs(s.x - to) < 0.002;
    g.moving = !(g.ph === 'done' || (g.ph === 'play' && !early && !g.held && !(g.many && g.many.busy) && !g.arm && !g.show && !g.pk && g.now >= g.full && calm(g.rot, 0) && calm(g.hs, 1) && g.o.every((q) => calm(q.s, 1))));
    if (!g.moving && g.ph === 'play') { g.rot.x = g.rot.v = 0; g.hs.x = 1; g.o.forEach((q) => { q.s.x = 1; }); }
    return g.moving;
  }
  function run(till) { for (let i = 0; i < 900 && !till(); i += 1) { if (g.ph === 'wait' && !verdict) return; step(1 / 60); } }
  // 直接到这一段演完的样子
  function skip() { run(() => g.ph === 'done' || !g.moving); }

  // 页面又给了一份 data：题没换，只看有没有新提示
  function update(d) {
    const h = d.hints || [];
    if (h.length > hints && (g.ph === 'play' || g.ph === 'in')) { g.said = undefined; const l = arrange(h[h.length - 1], 0, true); swap(l); if (o.reduced) skip(); }
    hints = h.length;
  }

  // 收尾那一块的大小在画之前就要定：答案写在一个句号前面
  function tail(text) {
    const r = 50;
    const x = 390 - 26 - r;
    const w = x - r - LX - 18;
    const one = fit(S, text, w, 58, 46, 32);
    g.fe = one.L.length < 2 && one.w <= w ? one : opt(S, text, w, 132, 46, 14);
    g.ch = Math.max(r * 2 + 8, g.fe.h);
    g.ey = Math.round(g.H * 0.415);
    g.py = g.ey - g.ch / 2;
  }
  function poster() {
    if (g.pq) return;
    g.pq = fit(S, g.q, LW, 78, 19, 13);
    g.pa2 = big(S, g.pk.t, g.H - 204 - g.top - g.pq.h - 28, 150, 24);
    g.sx = 292;
    g.sy = Math.min(g.H - 96, Math.max(g.top + g.pq.h + 26 + g.pa2.h + 104, g.H - 204));
    tail(g.pk.t);
  }

  if (o.data.multi) g.many = many(g, o, { set, flash, shows, poster, swap, arrange, run, emit, find: (p) => live().find((x) => { const c = pos(x); return Math.hypot(c[0] - p[0], c[1] - p[1]) < c[2] + 4; }) });
  // 重进：错过的那一个已经退场；已经答对的直接是收尾的样子
  const r0 = o.receipt;
  if (r0) {
    g.seq = r0.seq;
    g.fail = r0.fail;
    const q = g.o.find((x) => x.id === r0.pick);
    if (r0.all) {
      g.pk = g.many ? g.many.final(r0.picks) : q || g.o[0];
      ring(1);
      g.lay = lay('');
      poster();
      g.ph = 'good';
      g.pt = -1.39;
      g.tone = -1;
      emit('tone', -1);
      g.now = 0;
    } else if (r0.seq > 0 && q && g.o.length > 1) { q.dead = true; q.p0 = [CX, g.H, 0, 10]; }
  }
  // 没做完就回过故事：坏过的不再出来，点亮过的还亮着
  const k0 = o.keep;
  if (k0 && !(r0 && r0.all)) {
    const L = g.o.filter((q) => k0.bad.indexOf(q.id) >= 0);
    if (L.length < g.o.length) L.forEach((q) => { q.dead = true; q.p0 = [CX, g.H, 0, 10]; });
    if (g.many) {
      live().forEach((q) => { q.on = k0.on.includes(q.id); q.lit = +q.on; });
      g.many.tell();
    }
  }
  if (!g.lay) { g.lay = arrange(''); emit('tone', 0); if (o.reduced) { g.ph = 'play'; g.lt = -9; } }

  return Object.assign(g, { live, t, need, pos, down, move, up, tap, choose, demo, receipt, step, skip, update, poster, expo, busy: () => sent });
}

// 进场时故事的字往哪几个圆里掉，给外壳的 gait({ holes }) 用：n 个选项、屏幕宽高 → [[x, y, 半径]]。side 同 o.side，页面像素
function holes(n, w, h, side) {
  const k = w / 390;
  const [, r] = RING[Math.min(6, n)], far = reach(Math.min(6, n), side ? side / k : 0);
  return Array.from({ length: Math.min(6, n) }, (_, i) => { const a = END + ((2 * PI) / Math.min(6, n)) * (i + 0.5); return [w / 2 + Math.cos(a) * far * k, h - (10 + far + r) * k + Math.sin(a) * far * k, r * k]; });
}

module.exports = { Dot, holes, CX, FROM, END, expo, seg, out, back };
