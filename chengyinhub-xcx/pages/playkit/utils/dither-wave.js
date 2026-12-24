// 判定那一下的点阵波(2026-12-08 kitsB,原型 web/src/world/dither.js ditherWave 逐值搬运)。
//
//   对:一圈彩色点阵(橙 → 红 → 品红 → 紫 → 蓝,4×4 有序抖动)从刚按下的那个控件往外扫过整张卡,1050ms;
//       内容同时软软地弹一下(弹簧 x .985 / y 1.02 → 1,k 200 / c 9)。
//   错:同一种语言,更快(520ms)、全红、铺满整块;内容横着顶一下(x 1.03 / y .985,初速 -3,k 420 / c 13)。
// 画在 cy-play-stage 的一张 2D 画布上(只在这一下存在),弹簧采样成 this.animate 的关键帧 —— 不加 @keyframes,不动布局。
// 没有声音;触感由判定方走 utils/motion.js。只管画,不碰任何判定。

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const CELL = 5;           // 原型 cell = 5px,每格画 4px
const { motionScale } = require('./motion-scale.js');   // 慢放(MOTION-GAMES)
const DUR_OK = 1050;
const DUR_BAD = 520;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

/** 波从哪儿起:刚按下的点(换算进卡里、夹在卡内);没有就从底边往上 24px 的正中(原型 ox = W/2, oy = H-24)。 */
function origin(box, press) {
  const W = box.width, H = box.height;
  if (press && typeof press.x === 'number' && typeof press.y === 'number') {
    return { x: clamp(press.x - (box.left || 0), 0, W), y: clamp(press.y - (box.top || 0), 0, H) };
  }
  return { x: W / 2, y: H - 24 };
}

/** 波的几何:最远角的距离 maxR、波带宽 bw(对 = max(90, maxR/2);错 = max(160, maxR·.95),一带就铺满)。 */
function band(W, H, o, bad) {
  const maxR = Math.max(Math.hypot(o.x, o.y), Math.hypot(W - o.x, o.y), Math.hypot(o.x, H - o.y), Math.hypot(W - o.x, H - o.y));
  return { maxR, bw: bad ? Math.max(160, maxR * 0.95) : Math.max(90, maxR * 0.5) };
}

/** 一格在 t(0–1)时画不画、画什么色。返回 '' = 不画。纯函数,供单测与 paint 共用。 */
function cellColor(i, j, t, o, g, bad) {
  const cx = i * CELL + CELL / 2, cy = j * CELL + CELL / 2;
  const e = 1 - Math.pow(1 - t, 2.2);
  const R = e * (g.maxR + g.bw);
  const u = (R - Math.hypot(cx - o.x, cy - o.y)) / g.bw;
  if (u <= 0 || u >= 1) return '';
  const k = Math.pow(Math.sin(u * Math.PI), 0.7) * (1 - t * 0.35);
  if (k <= BAYER4[(i & 3) + (j & 3) * 4]) return '';
  if (u < 0.06) return bad ? '#ffd9d6' : '#fff';
  if (bad) {
    const hue = (356 + u * 16 + Math.sin(cy * 0.03) * 5) % 360;
    return 'hsl(' + hue.toFixed(0) + ',92%,' + (36 + (1 - u) * 26).toFixed(0) + '%)';
  }
  const hue = ((38 - u * 190 + Math.sin(cx * 0.01 + t * 3) * 14) % 360 + 360) % 360;
  return 'hsl(' + hue.toFixed(0) + ',96%,' + (58 + (1 - u) * 10).toFixed(0) + '%)';
}

function paint(ctx, W, H, t, o, g, bad) {
  ctx.clearRect(0, 0, W, H);
  const cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const c = cellColor(i, j, t, o, g, bad);
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(i * CELL, j * CELL, CELL - 1, CELL - 1);
    }
  }
}

/** 在一张 2D 画布节点上跑一遍波。box = { width, height, left, top }(画布在屏上的位置),press = { x, y }(屏上坐标)或空。
 *  返回 stop():提前收掉(组件卸载 / 新的一下顶掉旧的)。跑完调 done()。 */
function run(canvas, box, press, bad, done) {
  const W = Math.round(box.width), H = Math.round(box.height);
  if (!canvas || !(W > 0) || !(H > 0) || typeof canvas.getContext !== 'function') { if (done) done(); return function () {}; }
  // 一格 5 个 CSS 像素(原型);画布按 dpr 出物理像素、坐标系缩回 CSS 像素,真机上点不糊
  const dpr = box.dpr > 0 ? box.dpr : 1;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) { if (done) done(); return function () {}; }
  if (dpr !== 1) { if (typeof ctx.setTransform === 'function') ctx.setTransform(dpr, 0, 0, dpr, 0, 0); else if (typeof ctx.scale === 'function') ctx.scale(dpr, dpr); }
  const o = origin({ width: W, height: H, left: box.left, top: box.top }, press);
  const g = band(W, H, o, bad);
  const dur = (bad ? DUR_BAD : DUR_OK) * motionScale();
  const raf = typeof canvas.requestAnimationFrame === 'function' ? (fn) => canvas.requestAnimationFrame(fn) : (fn) => setTimeout(fn, 16);
  const caf = typeof canvas.cancelAnimationFrame === 'function' ? (id) => canvas.cancelAnimationFrame(id) : (id) => clearTimeout(id);
  let t0 = 0;                               // 从第一帧起算(挂上那一拍布局还没好,不算进 1050 / 520ms)
  let id = 0, stopped = false;
  const step = () => {
    if (stopped) return;
    if (!t0) t0 = Date.now();
    const t = clamp((Date.now() - t0) / dur, 0, 1);
    paint(ctx, W, H, t, o, g, bad);
    if (t < 1) { id = raf(step); return; }
    canvas.width = canvas.height = 1;   // 放完就还,屏上本来就空了
    stopped = true;
    if (done) done();
  };
  id = raf(step);
  return function stop() { if (stopped) return; stopped = true; caf(id); try { canvas.width = canvas.height = 1; } catch (e) { /* 节点已卸载 */ } };
}

/** 内容那一下弹:把原型的弹簧(spring.js springStep,1/240s 子步;y 轴刚度 ×.82、阻尼 ×.9)采样成 this.animate 的关键帧。
 *  返回 { frames: [{ offset, scale: [x, y] }], duration }。 */
function wobble(bad) {
  const s = bad ? { x: 1.03, y: 0.985, vx: -3, vy: 0, k: 420, c: 13 } : { x: 0.985, y: 1.02, vx: 0, vy: 0, k: 200, c: 9 };
  const dt = 1 / 240, every = 8;     // 每 8 个子步(1/30s)记一帧
  const pts = [{ x: s.x, y: s.y }];
  let n = 0;
  while (n < 240 * 1.5) {
    const ax = -s.k * (s.x - 1) - s.c * s.vx, ay = -s.k * 0.82 * (s.y - 1) - s.c * 0.9 * s.vy;
    s.vx += ax * dt; s.vy += ay * dt; s.x += s.vx * dt; s.y += s.vy * dt; n++;
    const rest = Math.abs(s.x - 1) + Math.abs(s.y - 1) + Math.abs(s.vx) + Math.abs(s.vy) < 0.0015;
    if (rest) break;
    if (n % every === 0) pts.push({ x: s.x, y: s.y });
  }
  pts.push({ x: 1, y: 1 });
  const last = pts.length - 1;
  return {
    duration: Math.round((n / 240) * 1000 * motionScale()),
    frames: pts.map((p, i) => ({ offset: i / last, scale: [Math.round(p.x * 10000) / 10000, Math.round(p.y * 10000) / 10000] })),
  };
}

module.exports = { BAYER4, CELL, DUR_OK, DUR_BAD, origin, band, cellColor, paint, run, wobble };
