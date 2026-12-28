// 判定那一下的点阵波(2026-12-08 kitsB,原型 web/src/world/dither.js ditherWave 逐值搬运)。
//
//   对:一圈彩色点阵(橙 → 红 → 品红 → 紫 → 蓝,4×4 有序抖动)从刚按下的那个控件往外扫过整张卡,1050ms;
//       内容同时软软地弹一下(弹簧 x .985 / y 1.02 → 1,k 200 / c 9)。
//   错:同一种语言,更快(520ms)、全红、铺满整块;内容横着顶一下(x 1.03 / y .985,初速 -3,k 420 / c 13)。
// play-stage 的临时 2D 画布。只画波和弹簧，不参与判定或触感。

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

// 同一节点被复用时，先收掉旧帧。宿主超时摘画布时，下一帧可能永远不来。
const active = new WeakMap();
function run(canvas, box, press, bad, done) {
  const { width: W, height: H } = box || {};
  const dpr = box?.dpr > 0 ? box.dpr : 1;
  const speed = motionScale(), dur = (bad ? DUR_BAD : DUR_OK) * speed;
  let ctx, id, timer, t0, o, g, useRAF, app;
  function stop() {
    const c = canvas;
    canvas = ctx = done = null;
    if (!c) return;
    active.delete(c);
    clearTimeout(timer);
    try { app?.offAppHide(finish); } catch {}
    try { if (id != null) useRAF ? c.cancelAnimationFrame(id) : clearTimeout(id); } catch {}
    try { c.width = 1; } catch {}
    try { c.height = 1; } catch {}
  }
  function finish() {
    const cb = done;
    stop();
    if (cb) cb();
  }
  function next() {
    id = useRAF ? canvas.requestAnimationFrame(step) : setTimeout(step, 16);
  }
  function step() {
    if (!ctx) return;
    id = null;
    try {
      const now = Date.now();
      if (t0 == null) t0 = now;
      const t = clamp((now - t0) / dur, 0, 1);
      paint(ctx, W, H, t, o, g, bad);
      if (t < 1) return next();
    } catch { /* 画布已失效 */ }
    finish();
  }
  active.get(canvas)?.();
  try {
    const w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (w > 0 && h > 0 && Number.isFinite(w + h)) ctx = canvas?.getContext('2d');
    if (ctx) {
      canvas.width = w;
      canvas.height = h;
      if (dpr !== 1) {
        if (ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        else ctx.scale?.(dpr, dpr);
      }
      o = origin(box, press);
      g = band(W, H, o, bad);
      active.set(canvas, stop);
      useRAF = !!(canvas.requestAnimationFrame && canvas.cancelAnimationFrame);
      if (typeof wx !== 'undefined' && wx.onAppHide && wx.offAppHide) {
        app = wx;
        try { app.onAppHide(finish); } catch {}
      }
      timer = setTimeout(finish, dur + 600 * speed);
      next();
      return stop;
    }
  } catch { /* 初始化失败也收回像素 */ }
  finish();
  return stop;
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
