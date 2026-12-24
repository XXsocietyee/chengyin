// Native Canvas 2D rasterizes real, perspective-projected dice (D20 / D6) and a coin.
// ponytail: convex mesh needs only back-face culling; no engine or physics dependency.
const dot = (a, b) => a.reduce((n, x, i) => n + x * b[i], 0);
const sub = (a, b) => a.map((x, i) => x - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => v.map((x) => x / Math.hypot.apply(null, v));
const phi = (1 + Math.sqrt(5)) / 2;
const vertices = [
  [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
  [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
  [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
].map(unit);
const edge = dot(sub(vertices[0], vertices[1]), sub(vertices[0], vertices[1]));
const adjacent = (a, b) => Math.abs(dot(sub(a, b), sub(a, b)) - edge) < 1e-8;
const faces = [];
for (let a = 0; a < 12; a++) {
  for (let b = a + 1; b < 12; b++) {
    for (let c = b + 1; c < 12; c++) {
      const points = [vertices[a], vertices[b], vertices[c]];
      if (!adjacent(points[0], points[1]) || !adjacent(points[1], points[2]) || !adjacent(points[2], points[0])) continue;
      const center = points[0].map((_, i) => (points[0][i] + points[1][i] + points[2][i]) / 3);
      let normal = unit(cross(sub(points[1], points[0]), sub(points[2], points[0])));
      // 2026-12-08 kitsB:面上的「上」取翻转绕序之前的第一个顶点(原型 dice3d.js mkFace 不翻点序)。
      // 以前先 reverse 再取 points[0],有一半的面「上」差了 120°:数字朝向、落定后邻面的排布都和原型对不上(逐像素比过)。
      const up = unit(sub(points[0], center));
      if (dot(normal, center) < 0) { points.reverse(); normal = normal.map((x) => -x); }
      faces.push({ points, center, normal, up, right: cross(up, normal), value: 0 });
    }
  }
}
let value = 1;
faces.forEach((face) => {
  if (face.value) return;
  face.value = value++;
  faces.find((other) => dot(face.normal, other.normal) < -.999).value = 21 - face.value;
});

function multiply(a, b) {
  const v = cross(a, b).map((x, i) => x + a[i] * b[3] + b[i] * a[3]);
  return v.concat(a[3] * b[3] - dot(a.slice(0, 3), b.slice(0, 3)));
}
function rotate(q, point) {
  const t = cross(q, point).map((x) => x * 2);
  const c = cross(q, t);
  return point.map((x, i) => x + q[3] * t[i] + c[i]);
}
function axisAngle(axis, angle) {
  return unit(axis).map((x) => x * Math.sin(angle / 2)).concat(Math.cos(angle / 2));
}
function orientFace(number) {
  const face = faces.find((f) => f.value === number);
  if (!face) throw new Error('D20 点数必须为 1–20');
  const n = face.normal;
  const q = n[2] < -.999999 ? [1, 0, 0, 0] : unit([n[1], -n[0], 0, 1 + n[2]]);
  const up = rotate(q, face.up);
  return multiply(axisAngle([0, 0, 1], Math.atan2(up[0], up[1])), q);
}
function slerp(a, b, t) {
  let cosine = dot(a, b);
  if (cosine < 0) { b = b.map((x) => -x); cosine = -cosine; }
  if (cosine > .9995) return unit(a.map((x, i) => x + (b[i] - x) * t));
  const angle = Math.acos(Math.min(1, cosine));
  return a.map((x, i) => (x * Math.sin((1 - t) * angle) + b[i] * Math.sin(t * angle)) / Math.sin(angle));
}

/* ---------- 2026-12-07 kitsC:与原型 web/src/world/dice3d.js 逐项对齐 ----------
   同一套「凸多面体 + 背面剔除 + 四元数姿态 + 落到服务端给的那一面」,三种网格:
     D20  —— 二十面体(检定 / 自定 DC);
     D6   —— 倒角立方体 + 点位(相对两面之和为 7,+z 是 1);
     硬币 —— 48 边圆盘 + 滚花侧壁,两面压「正 / 反」浮雕,绕横轴翻(绕竖轴那是转陀螺)。
   材质跟玩家的外观走:画布自己的 color = 墨色、border-color = 底色、outline-color = 强调色(组件用
   createSelectorQuery 的 computedStyle 读回来交给 setPalette),深色外观上是浅色骰子、浅色外观上是深色骰子。
   动作也照原型:按住蓄力(越满转得越快、浮得越高、抖得越凶)→ 掷出 ROLL_MS = 220π 毫秒 → 1150ms 落定带一跳。
   结果永远来自服务端,这里只把它演出来。不加 @keyframes,全在画布里逐帧算。 */
const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const rgb = (c, a) => 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (a == null ? 1 : a) + ')';
// 慢放(MOTION-GAMES):渲染时钟除以 getApp().globalData.motionScale,整段蓄力 / 掷出 / 落定 / 翻硬币同倍放慢
const { motionScale, noAnim } = require('./motion-scale.js');
const clock = () => Date.now() / motionScale();
const ROLL_MS = 220 * Math.PI;
const SETTLE_MS = 1150;
const ROLL_TIMEOUT_MS = 8000;   // 回执一直没来:停转,按钮由组件的兜底解锁
const FONT = '-apple-system,BlinkMacSystemFont,"PingFang SC","Helvetica Neue",sans-serif';

/* ---------- 调色:原型 readCols ---------- */
function parseColor(s) {
  const str = String(s || '').trim();
  const hex = str.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split('').map((c) => c + c).join('') : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  const m = str.match(/-?[\d.]+/g);
  if (!m || m.length < 3) return null;
  // 全透明(rgba(…, 0) / transparent 读回来的值)不是一种颜色:当它是黑的话,浅色外观上记号和骰子会糊成一团。交给兜底色
  if (/^rgba\(/.test(str) && m.length >= 4 && Number(m[3]) === 0) return null;
  const k = /^color\(/.test(str) ? 255 : 1;
  return m.slice(0, 3).map((x) => Math.max(0, Math.min(255, Number(x) * k)));
}
const lum = (c) => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
/** style: { color, borderTopColor, outlineColor }(computedStyle 读回来的字符串);缺省 = 星尘黑 */
function paletteOf(style) {
  const st = style || {};
  const ink = parseColor(st.color) || [240, 240, 238];   // ds-ok 原型 readCols 兜底墨色
  const bg = parseColor(st.borderTopColor) || [14, 14, 14];   // ds-ok 原型 readCols 兜底底色
  const acc = parseColor(st.outlineColor) || ink;
  const light = lum(ink) >= lum(bg);
  return { ink, bg, light, hi: light ? ink : bg, lo: light ? bg : ink, gold: Math.abs(lum(acc) - lum(bg)) > 46 ? acc : ink };
}

/* ---------- 网格 ---------- */
function solidFace(points, value, up, normal) {
  const n = points.length;
  const center = [0, 1, 2].map((i) => points.reduce((s, p) => s + p[i], 0) / n);
  let nrm = normal || unit(cross(sub(points[1], points[0]), sub(points[2], points[0])));
  if (dot(nrm, center) < 0) nrm = nrm.map((x) => -x);
  const u = up || unit(sub(points[0], center));
  return { points, center, normal: nrm, up: u, right: cross(u, nrm), value: value || 0, tone: 1 };
}
/** 任一面转到正对镜头(+z),面上的「上」朝屏幕上方 —— 与 orientFace 同一算法,作用在任意网格的面上 */
function orientSolid(face) {
  const n = face.normal;
  const q = n[2] < -.999999 ? [1, 0, 0, 0] : unit([n[1], -n[0], 0, 1 + n[2]]);
  const up = rotate(q, face.up);
  return multiply(axisAngle([0, 0, 1], Math.atan2(up[0], up[1])), q);
}
const MESH_D20 = { faces, size: 1, axis: [1, 1.6, .4], hop: (t) => Math.sin(Math.PI * t) * .28 };
function meshD6() {
  const a = .66, b = .53, AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], list = [];
  const P = (...terms) => [0, 1, 2].map((i) => terms.reduce((s, t) => s + t[0][i] * t[1], 0));
  const VAL = { '2,1': 1, '2,-1': 6, '1,1': 2, '1,-1': 5, '0,1': 3, '0,-1': 4 };
  for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
    const n = AX[i], u = AX[(i + 1) % 3], w = AX[(i + 2) % 3];
    list.push(solidFace([P([n, s * a], [u, b], [w, b]), P([n, s * a], [u, -b], [w, b]), P([n, s * a], [u, -b], [w, -b]), P([n, s * a], [u, b], [w, -b])],
      VAL[i + ',' + s], i === 1 ? AX[2] : AX[1]));
  }
  /* 倒角:十二条棱带 + 八个角三角,读起来是模压骰子而不是纸盒 */
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) for (const si of [1, -1]) for (const sj of [1, -1]) {
    const n1 = AX[i], n2 = AX[j], t = AX[3 - i - j];
    list.push(solidFace([P([n1, si * a], [n2, sj * b], [t, b]), P([n1, si * a], [n2, sj * b], [t, -b]), P([n1, si * b], [n2, sj * a], [t, -b]), P([n1, si * b], [n2, sj * a], [t, b])]));
  }
  for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) list.push(solidFace([[sx * a, sy * b, sz * b], [sx * b, sy * a, sz * b], [sx * b, sy * b, sz * a]]));
  /* 落定时朝玩家微微倾一点:掷出的那面最大,旁边两面还看得见 */
  const tilt = multiply(axisAngle([1, 0, 0], .36), axisAngle([0, 1, 0], .31));
  return { faces: list, size: 1.16, tilt, axis: [1, .35, .6],
    hop: (t) => (t < .58 ? Math.sin(Math.PI * t / .58) * .5 : Math.sin(Math.PI * (t - .58) / .42) * .15) };
}
function meshCoin() {
  const N = 48, th = .075, ring = (z) => Array.from({ length: N }, (_, i) => [Math.cos(i / N * TAU), Math.sin(i / N * TAU), z]);
  const top = ring(th), bot = ring(-th), list = [];
  list.push(solidFace(top, 1, [0, 1, 0], [0, 0, 1]));     // 正
  list.push(solidFace(bot, 2, [0, -1, 0], [0, 0, -1]));   // 反:绕横轴翻过来以后字是正的
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, f = solidFace([top[i], bot[i], bot[j], top[j]]);
    f.rim = true; f.tone = i % 2 ? .74 : 1;   // 滚花:明暗相间的齿
    list.push(f);
  }
  return { faces: list, size: .8, sheen: true };
}
/* cubic-bezier,硬币用原来那条 2.2s cubic-bezier(.2,.62,.14,1) */
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  return (x) => {
    let t = x;
    for (let i = 0; i < 8; i++) {
      const f = ((ax * t + bx) * t + cx) * t - x, d = (3 * ax * t + 2 * bx) * t + cx;
      if (Math.abs(d) < 1e-6) break;
      t -= f / d;
    }
    return ((ay * t + by) * t + cy) * t;
  };
}

/* ---------- 面上画什么(局部单位:24 = 0.4 个网格单位,x 向右、y 向下);记号一律用底色 ---------- */
function paintD20(ctx, face, C) {
  ctx.fillStyle = rgb(C.bg);
  ctx.font = '700 24px ' + FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(face.value), 0, 1);
  if (face.value === 6 || face.value === 9) ctx.fillRect(-5, 13, 10, 1.6);
}
const D6_PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };   // 1 在正中、2 走对角,与真骰子一致
function paintD6(ctx, face, C) {
  ctx.fillStyle = rgb(C.bg);
  (D6_PIPS[face.value] || []).forEach((k) => {
    ctx.beginPath();
    ctx.arc((k % 3 - 1) * 16.5, (Math.floor(k / 3) - 1) * 16.5, face.value === 1 ? 7.4 : 5.6, 0, TAU);
    ctx.fill();
  });
}
/* 压印浮雕:同一形状画三遍 —— 右下暗、左上亮、中间本体 */
function relief(ctx, C, draw) {
  const body = C.ink.map((v, i) => mix(v, C.bg[i], .6));
  [[.55, .55, rgb(C.lo, .6)], [-.55, -.55, rgb(C.hi, .55)], [0, 0, rgb(body, .92)]].forEach((layer) => {
    ctx.save(); ctx.translate(layer[0], layer[1]); ctx.fillStyle = layer[2]; ctx.strokeStyle = layer[2]; draw(); ctx.restore();
  });
}
function paintCoin(ctx, face, C) {
  const dash = (d) => { if (typeof ctx.setLineDash === 'function') ctx.setLineDash(d); };
  const circle = (r, w, d) => { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.lineWidth = w; dash(d || []); ctx.stroke(); dash([]); };
  relief(ctx, C, () => {
    circle(55.6, 2.6); circle(52.6, .7); circle(48.2, 3, [4.2, 1.8, 1.5, 1.8, 6, 2.4, 1.8, 1.8, 3.6, 2.1, 1.2, 1.8]);
    circle(44.2, .7); circle(41.2, 2, [1.8, 1.2, 4.8, 1.8, 1.2, 1.2, 3, 2.4, 1.2, 1.5]); circle(37.6, .7);
  });
  if (face.value === 2) {
    relief(ctx, C, () => {
      for (let i = 0; i < 4; i++) {
        ctx.save(); ctx.rotate(i * Math.PI / 2 + Math.PI / 4);
        ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(2, -30.5); ctx.lineTo(0, -27); ctx.lineTo(-2, -30.5); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    });
  }
  ctx.font = '800 40px ' + FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  relief(ctx, C, () => ctx.fillText(face.value === 1 ? '正' : '反', 0, 1.5));
}

/** 接触阴影:离桌面越高越小越淡;深色外观上淡一些(原型 sa = light ? .62 : .26) */
function drawShadow(ctx, C, x, y, base, lift) {
  const k = 1 - Math.min(.5, lift * .5);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(base * k, base * .18 * k);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, 'rgba(0,0,0,' + ((C.light ? .62 : .26) * (1 - Math.min(.6, lift * .7))).toFixed(3) + ')');   // ds-ok 阴影
  shadow.addColorStop(1, 'rgba(0,0,0,0)');   // ds-ok 阴影
  ctx.fillStyle = shadow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}
/** 画一块凸多面体:透视投影 + 背面剔除 + 平面明暗,面上的记号按面自己的「上 / 右」贴上去(原型 scene.draw) */
function drawSolid(ctx, C, mesh, q, x, y, R, gold, paint) {
  const project = (p) => [x + p[0] * R * 4 / (4 - p[2]), y - p[1] * R * 4 / (4 - p[2])];
  const light = unit([-1, 2, 3]);
  const mat = gold ? C.gold : C.ink;
  mesh.faces.forEach((face) => {
    const normal = rotate(q, face.normal);
    const center = rotate(q, face.center);
    if (dot(normal, sub([0, 0, 4], center)) <= 0) return;
    const points = face.points.map((p) => project(rotate(q, p)));
    const L = Math.max(0, dot(normal, light));
    const tone = face.tone == null ? 1 : face.tone;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    /* 浅色材质(深色外观):墨色按光照压暗;深色材质(浅色外观):墨色往底色提 */
    const col = C.light ? mat.map((v) => v * (.36 + .62 * L) * tone)
      : mat.map((v, i) => mix(v, C.bg[i], .05 + .36 * L) * (tone < 1 ? .86 : 1));
    ctx.fillStyle = rgb(col);
    ctx.fill();
    if (face.rim) { ctx.strokeStyle = rgb(col); ctx.lineWidth = .7; ctx.stroke(); return; }
    if (mesh.sheen) {
      const g = ctx.createLinearGradient(x - R, y - R, x + R, y + R);
      g.addColorStop(0, rgb(C.hi, .3 * L + .06)); g.addColorStop(.5, rgb(C.hi, 0)); g.addColorStop(1, rgb(C.lo, .28));
      ctx.fillStyle = g; ctx.fill();
    }
    ctx.strokeStyle = rgb(C.hi, .28);   // 棱线高光
    ctx.lineWidth = .8;
    ctx.stroke();
    if (!face.value || !paint) return;
    const origin = project(center);
    const right = project(rotate(q, face.center.map((v, j) => v + face.right[j] * .4)));
    const down = project(rotate(q, face.center.map((v, j) => v - face.up[j] * .4)));
    ctx.save();
    ctx.clip();
    ctx.transform((right[0] - origin[0]) / 24, (right[1] - origin[1]) / 24, (down[0] - origin[0]) / 24, (down[1] - origin[1]) / 24, origin[0], origin[1]);
    paint(ctx, face, C);
    ctx.restore();
  });
}
function surfaceOf(canvas, width, height, pixelRatio) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建画布');
  const dpr = Math.min(pixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  return { ctx, dpr };
}

/**
 * 一排骰子(1 或 2 颗)的共用动作,原型 dieCtl 的四段:
 *   charge(level)  按住蓄力:转速 (.03 + level × .38) × 60 rad/s,离地 .06 + level × .18,抖动随蓄力加大;
 *   roll()         掷出:角速度从 mix(10, 26, 蓄力) 降到 7.1 rad/s,ROLL_MS 后若点数已到就落定;
 *   settle(values) 点数(服务端)到了:1150ms 内 slerp 到那一面,外加 4π 余转与一跳(网格的 hop);
 *   二十面骰两颗(优势 / 劣势)时落定后被取用的那颗移到中间放大,另一颗淡出。
 */
function createDiceRow(canvas, width, height, count, pixelRatio, mesh, paint, targetOf, startValue, onDone, onError) {
  const { ctx, dpr } = surfaceOf(canvas, width, height, pixelRatio);
  let n = count === 2 ? 2 : 1;
  let poses = Array.from({ length: n }, (_, i) => targetOf(startValue(i)));
  let from = poses, targets = poses, frame = null, disposed = false, phase = '', started = 0, last = 0;
  let selected = -1, focus = 0, charge = 0, gold = false, lift = 0, lift0 = 0, w0 = 10, waiting = false;
  let C = paletteOf(null);
  const axisOf = (i) => [mesh.axis[0], mesh.axis[1] + (i ? .4 : 0), mesh.axis[2] + i];
  function draw(l) {
    lift = l;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const base = Math.min(height * .31, width / n * .33) * mesh.size;
    poses.forEach((q, i) => {
      const chosen = selected === i;
      if (selected >= 0 && !chosen && focus === 1) return;
      const R = base + (chosen ? focus * (Math.min(height * .4, width * .27) * mesh.size - base) : 0);
      const startX = width * (i + .5) / n;
      const x = startX + (chosen ? (width / 2 - startX) * focus : 0);
      ctx.save();
      ctx.globalAlpha = selected >= 0 && !chosen ? 1 - focus : 1;
      drawShadow(ctx, C, x, height * .46 + R * 1.22, R, l);
      drawSolid(ctx, C, mesh, q, x, height * .46 - l * R, R, gold, paint);
      ctx.restore();
    });
  }
  function stop() { if (frame !== null) canvas.cancelAnimationFrame(frame); frame = null; phase = ''; }
  function tick() { try { animate(); } catch (error) { stop(); onError(error); } }
  function go(p) { phase = p; started = last = clock(); if (frame === null) tick(); }
  function beginSettle() { waiting = false; from = poses; phase = 'settle'; started = last = clock(); }
  function animate() {
    frame = null;
    if (disposed || !phase) return;
    const now = clock();
    const el = Math.max(0, now - started);
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (phase === 'charge') {
      // 蓄力:转速随蓄力涨,骰子离地越来越高、左右发颤;不设超时,松手由调用方接 roll()
      poses = poses.map((q, i) => multiply(axisAngle(axisOf(i), (.03 + charge * .38) * 60 * dt), q));
      draw(mix(lift0, .06 + charge * .18 + Math.sin(el / 60) * .02 * charge, Math.min(1, el / 160)));
    } else if (phase === 'roll') {
      const k = Math.min(1, el / ROLL_MS);
      poses = poses.map((q, i) => multiply(axisAngle(axisOf(i), mix(w0, 7.1, k) * dt), q));
      draw(mix(lift0, Math.abs(Math.sin(el / 220)) * .25, Math.min(1, el / 150)));
      if (k === 1 && waiting) beginSettle();
      else if (el >= ROLL_TIMEOUT_MS) { stop(); draw(0); onDone(); return; }   // 回执一直没来:停转并解锁
    } else if (phase === 'settle') {
      const t = Math.min(1, el / SETTLE_MS), e = 1 - Math.pow(1 - t, 3);
      poses = from.map((q, i) => multiply(axisAngle(mesh.axis, 4 * Math.PI * (1 - e)), slerp(q, targets[i], e)));
      draw(mesh.hop(t));
      if (t === 1) {
        poses = targets;
        if (selected >= 0) { phase = 'focus'; started = last = clock(); }
        else { stop(); draw(0); onDone(); return; }
      }
    } else if (phase === 'focus') {
      const progress = Math.min(1, Math.max(0, (el - 220) / 650));
      focus = progress * progress * (3 - 2 * progress);
      draw(0);
      if (progress === 1) { stop(); onDone(); return; }
    }
    frame = canvas.requestAnimationFrame(tick);
  }
  draw(0);
  return {
    /** 按住摇骰:level 0–1。第一次调用起动画,之后只改蓄力;减少动态时不转 */
    charge(level, reducedMotion) {
      charge = Math.max(0, Math.min(1, Number(level) || 0));
      if (reducedMotion || phase) return;
      selected = -1; focus = 0; gold = false; lift0 = lift; go('charge');
    },
    roll(reducedMotion) {
      if (phase === 'settle' || phase === 'focus') stop();
      selected = -1; focus = 0; gold = false; waiting = false;
      w0 = mix(10, 26, charge); charge = 0; lift0 = lift;
      if (reducedMotion) { stop(); draw(0); return; }
      if (phase === 'charge') { phase = 'roll'; started = last = clock(); return; }
      go('roll');
    },
    /** values = 服务端点数;kept = 两颗时取用的那颗(只有二十面骰有) */
    settle(values, kept, immediate) {
      targets = values.map(targetOf);
      if (values.length !== n) { n = values.length; poses = targets.slice(); }
      selected = n === 2 && kept != null ? values.indexOf(kept) : -1; focus = 0;
      if (immediate) { stop(); poses = targets; focus = selected >= 0 ? 1 : 0; draw(0); onDone(); return; }
      if (phase === 'roll' && clock() - started < ROLL_MS) { waiting = true; return; }   // 掷出那一段走满再落
      stop(); from = poses; go('settle');
    },
    setGold(on) { gold = !!on; if (!phase) draw(lift); },
    /** 外观色(computedStyle 读回来的 color / borderTopColor / outlineColor) */
    setPalette(style) { C = paletteOf(style); if (!phase) draw(lift); },
    /** gone:组件拆了,画布也还掉;只是收起时画面还要留着 */
    dispose(gone) { disposed = true; stop(); if (gone) canvas.width = canvas.height = 0; },
  };
}

/** 二十面骰:count = 1 或 2(优势 / 劣势);settle(values, kept, immediate) */
function createD20Renderer(canvas, width, height, count, pixelRatio, onDone, onError) {
  const row = createDiceRow(canvas, width, height, count, pixelRatio, MESH_D20, paintD20, (v) => {
    if (!faces.some((f) => f.value === v)) throw new Error('D20 点数必须为 1–20');
    return orientFace(v);
  }, (i) => (i ? 7 : 20), onDone, onError || (() => {}));
  const settle = row.settle;
  row.settle = (values, kept, immediate) => {
    if (!Array.isArray(values) || values.length !== (count === 2 ? 2 : 1)) throw new Error('D20 骰点数量异常');
    settle(values, kept, immediate);
  };
  return row;
}

/** 六面骰:颗数跟着 values 走(1 或 2);settle(values, immediate) */
function createD6Renderer(canvas, width, height, count, pixelRatio, onDone, onError) {
  const mesh = meshD6();
  const row = createDiceRow(canvas, width, height, count, pixelRatio, mesh, paintD6, (v) => {
    const face = mesh.faces.find((f) => f.value === v);
    if (!face) throw new Error('D6 点数必须为 1–6');
    return multiply(mesh.tilt, orientSolid(face));
  }, () => 1, onDone, onError || (() => {}));
  const settle = row.settle;
  row.settle = (values, immediate) => {
    if (!Array.isArray(values) || !values.length || values.length > 2) throw new Error('D6 骰点数量异常');
    settle(values, null, immediate);
  };
  return row;
}

const COIN_FLIP_MS = 2200;
const COIN_EASE = bezier(.2, .62, .14, 1);
/**
 * 硬币:idle() 停着时正面朝人静止(r7 评审),flip(face) 翻 6–8 圈落到服务端给的那一面,
 * rest(face) 不动画直接摆好(重开时已有结果)。face = 'HEADS' | 'TAILS'。
 */
function createCoinRenderer(canvas, width, height, pixelRatio, onDone, onError) {
  const { ctx, dpr } = surfaceOf(canvas, width, height, pixelRatio);
  const mesh = meshCoin();
  const QY = axisAngle([0, 1, 0], -.16), REST = -.2;
  let ang = REST, a0 = 0, a1 = 0, frame = null, phase = '', started = 0, disposed = false;
  let C = paletteOf(null);
  const endOf = (face) => (face === 'TAILS' ? Math.PI : 0) + REST;
  function draw(lift, scale) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const base = Math.min(height * .31, width * .33) * mesh.size;
    drawShadow(ctx, C, width / 2, height * .46 + base * 1.22, base, lift);
    drawSolid(ctx, C, mesh, multiply(QY, axisAngle([1, 0, 0], ang)), width / 2, height * .46 - lift * base, base * (scale || 1), false, paintCoin);
  }
  function stop() { if (frame !== null) canvas.cancelAnimationFrame(frame); frame = null; phase = ''; }
  function tick() { try { animate(); } catch (error) { stop(); (onError || (() => {}))(error); } }
  function animate() {
    frame = null;
    if (disposed || !phase) return;
    const t = Math.min(1, (clock() - started) / COIN_FLIP_MS);
    ang = a0 + (a1 - a0) * COIN_EASE(t);
    /* 离桌面朝你飞起,70% 时间落回,小弹一下,最后半圈慢慢转平 */
    const u = t / .7, arc = t < .7 ? 4 * u * (1 - u) : Math.sin(Math.PI * (t - .7) / .3) * .07;
    draw(arc * .6, 1 + arc * .14);
    if (t === 1) { ang = a1 % TAU; draw(0, 1); stop(); onDone(); return; }
    frame = canvas.requestAnimationFrame(tick);
  }
  draw(0, 1);
  return {
    /* r7 评审:停着时正面整个朝人(一枚圆的「正」),只有抛出去才翻;不再慢慢自转成一条侧边 */
    idle() {
      if (phase === 'flip') return;
      stop();
      ang = REST; draw(0, 1);
    },
    flip(face, immediate) {
      stop();
      const end = endOf(face);
      if (immediate) { ang = end; draw(0, 1); onDone(); return; }
      /* 6–8 整圈,每次圈数不同,再落到那一面 */
      a0 = ang; a1 = (Math.ceil(a0 / TAU) + 6 + Math.floor(Math.random() * 3)) * TAU + end;
      started = clock(); phase = 'flip'; tick();
    },
    rest(face) { stop(); ang = endOf(face); draw(0, 1); },
    setPalette(style) { C = paletteOf(style); if (!phase) draw(0, 1); },
    /** gone:组件拆了,画布也还掉;只是收起时画面还要留着 */
    dispose(gone) { disposed = true; stop(); if (gone) canvas.width = canvas.height = 0; },
  };
}

/**
 * 落定那一下的压扁回弹(原型 dice3d.js thud:SPR.set(el, {x:1.07, y:.93}) → springTo(el, 1, 1, 300, 11))。
 * 弹簧照原型 spring.js springStep 的积分(1/240s 子步;y 轴刚度 ×.82、阻尼 ×.9),每 1/30s 记一帧,
 * 交给组件的 this.animate(selector, frames, duration) 播在画布节点上 —— 不加 @keyframes。纯函数,可单测。
 */
function thudFrames() {
  const s = { x: 1.07, y: .93, vx: 0, vy: 0 }, k = 300, c = 11, dt = 1 / 240;
  const pts = [[s.x, s.y]];
  let n = 0;
  while (n < 360) {
    const ax = -k * (s.x - 1) - c * s.vx, ay = -k * .82 * (s.y - 1) - c * .9 * s.vy;
    s.vx += ax * dt; s.vy += ay * dt; s.x += s.vx * dt; s.y += s.vy * dt; n++;
    if (Math.abs(s.x - 1) + Math.abs(s.y - 1) + Math.abs(s.vx) + Math.abs(s.vy) < .0015) break;
    if (n % 8 === 0) pts.push([s.x, s.y]);
  }
  pts.push([1, 1]);
  const last = pts.length - 1, r4 = (v) => Math.round(v * 10000) / 10000;
  return { duration: Math.round(n / 240 * 1000 * motionScale()), frames: pts.map((p, i) => ({ offset: i / last, scale: [r4(p[0]), r4(p[1])] })) };
}
/** 在组件的画布节点上播一次压扁回弹;基础库没有 this.animate 时返回 false,调用方落回 wxss 的类切换 */
function playThud(component, selector) {
  if (!component || noAnim(component)) return false;
  try {
    const t = thudFrames();
    component.animate(selector, t.frames, t.duration, () => {
      component.clearAnimation(selector, { scale: true });
    });
    return true;
  } catch (error) { return false; }
}

/** 组件读外观色:画布的 color / border-top-color / outline-color(wxss 里分别挂墨色 / 底色 / 强调色) */
const PALETTE_FIELDS = ['color', 'borderTopColor', 'outlineColor'];

module.exports = {
  createD20Renderer, faces, orientFace, rotate,
  createD6Renderer, createCoinRenderer, meshD6, meshCoin, orientSolid,
  paletteOf, PALETTE_FIELDS, ROLL_MS,
  /** 时长 × 慢放倍数,给骰子 / 硬币组件的停拍用(组件不另 require motion-scale) */
  slowMs: (n) => n * motionScale(), SETTLE_MS, COIN_FLIP_MS, thudFrames, playThud, noAnim,
};
