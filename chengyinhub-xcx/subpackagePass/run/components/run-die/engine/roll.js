/* 一把：手一松就按真的力气往外飞，这时不知道点数。物理全在 sim.js 的 heft，这里只管把它接到骰子的身子、灯和场景上。
   点数来了：骰子飞在最高、转得最快的时候，编号换一套等价的（二十面体转一个对称角度外形不变），停下来朝人的那一面写着的就是 n。没有任何一下硬扭、硬挪。
   停了还没来：宠物伸手拨（beat 先 reach 后 flick），它竖着转起来（spin），再等。绝不自己越弹越高。和网页 die.js 的 rollBody 同一套。 */
const {clamp, ease, INR, qn, pose, facing, rng, READ} = require('./geom');
const {heft, launch, spot, PLAN} = require('./sim');
const {now} = require('./glyph');
const RAD = 2.05;

/* 场子：aim 想停多远，zone 能停在多远到多远，cap(d) 在 d 那么远时中心最高能到哪（不压顶栏）。四条看不见的边都在能停的地方外面 */
const pullBack = pw => 4 + 7 * pw;   // 出手时镜头往后让这么多，越用力让得越多，抛得再高也在画里。顶栏两头是按钮、中间是空的：走正中的可以高到 60 像素，偏了就收到 92 以下
function field(V, o) {
  o = o || {}; const f = V.f, hz = V.hz, k = (V.W / 2 - 20) / f, L = Math.hypot(1, k), dist = y => 9.6 * f / Math.max(20, y - hz), D = o.D || dist(V.Y(.93)), aim = o.aim || D + 2.2, near = o.near || D - .3, far = o.far || dist(V.Y(.62));
  return {cam: {f, w: V.W, eye: 9.6}, aim, zone: {near, far, mid: aim}, cap: (d, pw, x) => { d += .93 * pullBack(pw); return 9.6 + (hz - (Math.abs(x) * f / d > 13 ? 92 : 60)) * d / f - RAD * .95; }, walls: [[1 / L, -k / L, 0], [-1 / L, -k / L, 0], [0, 1, -far - 1.8 - RAD], [0, -1, D - 1.5 * RAD]]};
}
/* 原地抛起来、落回自己那一圈：对手那颗、小游戏那颗。d x 是那一圈的正中 */
function pen(V, R, d, x, w) {
  let [l, rt, n, f] = w || [2.6, 2.6, 2.6, 2.6]; const lim = (V.W / 2 - 18) * (d - (n - 1) * R) / V.f; l = Math.max(1.05, Math.min(l, (lim + x) / R)); rt = Math.max(1.05, Math.min(rt, (lim - x) / R));   // 左右近远各让几个半径，左右再近也不出画
  const F = field(V, {D: d, near: d - .8 * R, far: d + .8 * R, aim: d}); F.cam.w = 1e4; F.pen = x; F.walls = [[1, 0, x - l * R], [-1, 0, -x - rt * R], [0, 1, -d - f * R], [0, -1, d - n * R]];
  return {field: F, loose: true, launch: (v, p, R1, r) => ({power: .4, v: [(x - p[0]) * .8 + (r() - .5) * 2, Math.sqrt(2 * PLAN.g * 1.8 * R), (-d - p[2]) * .8 + (r() - .5) * 2], w: [(r() - .5) * 18, (r() - .5) * 18, (r() - .5) * 18]})};
}
/* 末世的字：出手后 up 秒从暗刻里烧起来；还剩 hi 弧度时别的面开始暗，剩 lo 就暗好。照网页 die.js 的 BURN */
const BURN = {up: .15, lo: .06, hi: .5};
/* 另外三套滚着不烧：离停住还剩 hi 秒，要停的那一面开始压暗、字先亮，剩 lo 秒已经点满。停稳那一刻不再换。照网页 die.js 的 FACE */
const FACE = {hi: .5, lo: .1};
/* 最后一翻按回执给的悬念调播放速度，物理步长和落点不变。 */
const EDGE = {before: .34, after: .12, speed: .5, most: .28};

/* B：身子。o: {v, vel 手里那颗这一刻的速度, w 转速, field, avoid, launch?, loose?, still, crown, beat(kind, data), random?} */
function createRoll(S, B, o) {
  const V = S.view, R = B.R, F = o.field, FL = INR * R, r = rng(Math.floor((o.random || Math.random)() * 1e9)), put = (p, q) => { B.p = p; B.q = q; };   // 坐标以镜头平时站的地方为原点。镜头这一刻退着、压着都不管，骰子的地方不跟着动
  const vel = o.vel || [0, 0, 0], fire = B.U.kind === 2 && !o.still, front = o.crown && B.U.kind !== 2; let n = null, done = false, rush = false, lit = false, ms = 0, res, spare = EDGE.most, speed = EDGE.speed;
  const promise = new Promise(q => { res = q; }), beat = (k, d) => { if (k === 'hit') { B.kick(.25 + .75 * d.k); } else if (k === 'slow') B.want('heat', .12, 5); else if (k === 'flick') B.kick(.8); o.beat(k, d); };
  const H = o.still ? null : (o.heft || heft)({v: o.v, x: [B.p[0], Math.max(FL, B.p[1]), B.p[2], ...vel, ...(o.w || [0, 0, 0]), ...qn(B.q)], R, F, avoid: o.avoid, used: o.used, r, beat, now, launch: o.launch, loose: o.loose}), log = H ? H.log : {}; B.U.rf = 0;
  if (H) { log.power = H.l.power; o.beat('throw', {power: H.l.power, up: H.l.v[1]}); B.kick(.3 + .4 * H.l.power); }
  /* 最后真正朝着人的是哪一面：从画出来的朝向反算，不是把 n 抄一遍 */
  const read = () => { const az = Math.atan2(-B.p[0], -B.p[2]); return facing(B.q, [Math.sin(az) * Math.cos(READ), Math.sin(READ), Math.cos(az) * Math.cos(READ)])[0]; };
  const end = () => {
    if (done || n == null) return;
    if (H) { if (!H.done && !H.skip()) return; put(...H.pose()); } else { const to = F.pen == null ? spot({R, cam: F.cam, zone: F.zone, avoid: o.avoid}, B.p[0], -B.p[2], FL) : {x: B.p[0], d: -B.p[2]}; put([to.x, FL, -to.d], pose(n, Math.atan2(-to.x, to.d))); }
    done = true; B.face(n); if (front) B.lit(1); log.ms = ms; const face = read(); o.beat('settle', {n}); res({n, face});
  };
  /* 这一格放几倍。慢掉的时间记在 spare 里，用完就照常：手机再卡也停得下来。两颗一起掷的（pair.js）是一份算好的，不放慢 */
  const pace = dt => {
    const left = H.edgeIn;
    if (n == null || left == null || spare <= 0 || dt <= 0) return 1;
    // 窗口按人看到的时间算。跨边界的一帧，只放慢落在窗口里的那一段。
    const start = Math.max(0, left - EDGE.before * speed);
    const end = Math.min(dt, start + (left - start) / speed + EDGE.after);
    const cut = Math.min(spare, Math.max(0, end - start) * (1 - speed));
    spare -= cut;
    return 1 - cut / dt;
  };
  // 亮面按播放时间倒数。只补上停稳前还没播完的慢放，不消耗减速额度。
  const faceLeft = () => {
    const left = H.left, edge = H.edgeIn;
    if (left >= FACE.hi || edge == null || spare <= 0) return left;
    const start = Math.max(0, edge - EDGE.before * speed);
    const slow = Math.max(0, Math.min(left, edge + EDGE.after * speed) - start);
    return left + Math.min(spare, slow * (1 / speed - 1));
  };
  return {
    promise, log, heft: H, get done() { return done; }, get n() { return n; },
    land(k, q) {
      if (n != null) return promise;
      if (q && Number.isFinite(q.tense)) speed = .7 - .25 * clamp(q.tense, 0, 1);
      n = k; if (H) H.num(k); if (rush || o.still) end(); return promise;
    },
    skip() { rush = true; end(); },
    step(dt) {
      if (done || o.still) return; ms += dt; H.step(dt * pace(dt)); put(...H.pose()); if (H.face) B.U.rf = H.face;
      if (fire) { const up = ease(clamp(ms / BURN.up, 0, 1)), ro = Math.min(up, ease(clamp((H.rem() - BURN.lo) / (BURN.hi - BURN.lo), 0, 1))); B.burn(up, ro); if (ro < up) B.want('heat', .22 + .28 * ro, 6); }
      if (front) { const u = ease(clamp((FACE.hi - faceLeft()) / (FACE.hi - FACE.lo), 0, 1)); if (u) { B.face(n); B.lit(u); } }
      if (o.crown && !lit && n === 20 && H.left < .13) { lit = true; B.face(20); B.want('cr', 1, 30); }   // 停稳那一帧就要读得出，所以早一口气亮
      if (H.done) end();
    }
  };
}
module.exports = {createRoll, field, pen, launch, pullBack, PLAN, EDGE};
