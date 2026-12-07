// Native Canvas 2D rasterizes a real, perspective-projected icosahedron.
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
      if (dot(normal, center) < 0) { points.reverse(); normal = normal.map((x) => -x); }
      const up = unit(sub(points[0], center));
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

function createD20Renderer(canvas, width, height, count, pixelRatio, onDone, onError) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建骰子画布');
  const dpr = Math.min(pixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  let poses = Array.from({ length: count }, (_, i) => orientFace(i ? 7 : 20));
  let frame = null;
  let disposed = false;
  let started = 0;
  let phase = '';
  let from = poses;
  let targets = poses;
  let selected = -1;
  let focus = 0;
  let charge = 0;      // 按住摇骰的蓄力(0–1):越满转得越快、抖得越凶
  let gold = false;    // 天然 20 落定后整颗镀金;只是演出,成败仍按点数判
  const light = unit([-1, 2, 3]);

  function draw(lift) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const baseRadius = Math.min(height * .31, width / count * .33);
    poses.forEach((q, i) => {
      const chosen = selected === i;
      if (selected >= 0 && !chosen && focus === 1) return;
      const radius = baseRadius + (chosen ? focus * (Math.min(height * .4, width * .27) - baseRadius) : 0);
      const startX = width * (i + .5) / count;
      const x = startX + (chosen ? (width / 2 - startX) * focus : 0);
      ctx.save();
      ctx.globalAlpha = selected >= 0 && !chosen ? 1 - focus : 1;
      const y = height * .46 - lift * radius;
      const project = (p) => [x + p[0] * radius * 4 / (4 - p[2]), y - p[1] * radius * 4 / (4 - p[2])];
      ctx.save();
      ctx.translate(x, height * .85);
      ctx.scale(radius, radius * .18);
      const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      shadow.addColorStop(0, 'rgba(0,0,0,.65)');
      shadow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = shadow;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
      faces.forEach((face) => {
        const normal = rotate(q, face.normal);
        const center = rotate(q, face.center);
        if (dot(normal, sub([0, 0, 4], center)) <= 0) return;
        const points = face.points.map((p) => project(rotate(q, p)));
        const shade = Math.round(85 + 140 * Math.max(0, dot(normal, light)));
        ctx.beginPath();
        ctx.moveTo(points[0][0], points[0][1]);
        points.slice(1).forEach((p) => ctx.lineTo(p[0], p[1]));
        ctx.closePath();
        // ds-ok: native canvas material follows the player's neutral palette; natural 20 turns it gold.
        ctx.fillStyle = gold ? 'rgb(' + Math.min(255, shade + 30) + ',' + Math.min(255, shade + 8) + ',' + Math.max(0, shade - 70) + ')'
          : 'rgb(' + shade + ',' + shade + ',' + (shade + 3) + ')';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.28)';
        ctx.lineWidth = .8;
        ctx.stroke();
        const origin = project(center);
        const right = project(rotate(q, face.center.map((v, j) => v + face.right[j] * .4)));
        const down = project(rotate(q, face.center.map((v, j) => v - face.up[j] * .4)));
        ctx.save();
        ctx.clip();
        ctx.transform((right[0] - origin[0]) / 24, (right[1] - origin[1]) / 24,
          (down[0] - origin[0]) / 24, (down[1] - origin[1]) / 24, origin[0], origin[1]);
        ctx.fillStyle = '#16161a'; // ds-ok: engraved numeral, same neutral material.
        ctx.font = '600 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(face.value), 0, 0);
        if (face.value === 6 || face.value === 9) ctx.fillRect(-5, 13, 10, 1.5);
        ctx.restore();
      });
      ctx.restore();
    });
  }
  function stop() {
    if (frame !== null) canvas.cancelAnimationFrame(frame);
    frame = null;
    phase = '';
  }
  function tick() {
    try { animate(); }
    catch (error) { stop(); onError(error); }
  }
  function animate() {
    if (disposed || !phase) return;
    const elapsed = Date.now() - started;
    const t = Math.min(1, elapsed / 1150);
    if (phase === 'settle') {
      const eased = 1 - Math.pow(1 - t, 3);
      poses = from.map((q, i) => multiply(axisAngle([1, 1.6, .4], 4 * Math.PI * (1 - eased)), slerp(q, targets[i], eased)));
      draw(Math.sin(Math.PI * t) * .28);
      if (t === 1) {
        poses = targets;
        if (selected >= 0) { phase = 'focus'; started = Date.now(); }
        else { stop(); onDone(); return; }
      }
    } else if (phase === 'focus') {
      const progress = Math.min(1, Math.max(0, (elapsed - 220) / 650));
      focus = progress * progress * (3 - 2 * progress);
      draw(0);
      if (progress === 1) { stop(); onDone(); return; }
    } else if (phase === 'charge') {
      // 蓄力:转速随蓄力涨,骰子离地越来越高、左右发颤;不设超时,松手由调用方接 roll()
      poses = poses.map((q, i) => multiply(axisAngle([1, 1.6, .4 + i], .03 + charge * .38), q));
      draw(.06 + charge * .18 + Math.sin(elapsed / 60) * .02 * charge);
    } else {
      poses = from.map((q, i) => multiply(axisAngle([1, 1.6, .4 + i], elapsed / 140), q));
      draw(Math.abs(Math.sin(elapsed / 220)) * .25);
      // A failed request must not leave the button locked; retries are server-idempotent.
      if (elapsed >= 8000) { stop(); onDone(); return; }
    }
    frame = canvas.requestAnimationFrame(tick);
  }
  draw(0);
  return {
    /** 按住摇骰:level 0–1。第一次调用起动画,之后只改蓄力;减少动态时不转 */
    charge(level, reducedMotion) {
      charge = Math.max(0, Math.min(1, Number(level) || 0));
      if (reducedMotion || phase === 'charge') return;
      stop(); selected = -1; focus = 0; gold = false; started = Date.now(); phase = 'charge'; tick();
    },
    setGold(on) { gold = !!on; if (!phase) draw(0); },
    roll(reducedMotion) {
      stop(); selected = -1; focus = 0; charge = 0; gold = false; draw(0); from = poses; started = Date.now(); phase = 'roll';
      if (!reducedMotion) tick();
    },
    settle(values, kept, immediate) {
      if (!Array.isArray(values) || values.length !== count) throw new Error('D20 骰点数量异常');
      targets = values.map(orientFace);
      stop(); selected = count === 2 ? values.indexOf(kept) : -1; focus = 0;
      if (immediate) { poses = targets; focus = selected >= 0 ? 1 : 0; draw(0); onDone(); return; }
      from = poses; started = Date.now(); phase = 'settle'; tick();
    },
    dispose() { disposed = true; stop(); },
  };
}


/* ---------- 六面骰与硬币(2026-12-07 原型 web/src/world/dice3d.js → 正式) ----------
   同一套「凸多面体 + 背面剔除 + 四元数姿态 + 落到服务端给的那一面」,换两种网格:
     D6   —— 倒角立方体 + 点位(相对两面之和为 7,+z 是 1);
     硬币 —— 48 边圆盘 + 滚花侧壁,两面压「正 / 反」浮雕,绕横轴翻(绕竖轴那是转陀螺)。
   结果永远来自服务端(ROLL_DICE / FLIP_COIN 幂等),这里只把它演出来。不加 @keyframes,全在画布里逐帧算。 */
const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const rgb = (c, a) => 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (a == null ? 1 : a) + ')';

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
  return { faces: list, size: .8 };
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

/* 材质:骰子是象牙白配深色点,硬币是冷银(照参考视频:银不是金)。都是玩法道具色。 */
const IVORY = [238, 236, 230];   // ds-ok 骰子材质
const SILVER = [200, 205, 212];  // ds-ok 硬币材质
const INK = [22, 22, 26];        // ds-ok 点位 / 浮雕暗部
const D6_PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };   // 1 在正中、2 走对角,与真骰子一致
function paintD6(ctx, face) {
  ctx.fillStyle = rgb(INK);
  (D6_PIPS[face.value] || []).forEach((k) => {
    ctx.beginPath();
    ctx.arc((k % 3 - 1) * 16.5, (Math.floor(k / 3) - 1) * 16.5, face.value === 1 ? 7.4 : 5.6, 0, TAU);
    ctx.fill();
  });
}
/* 压印浮雕:同一形状画三遍 —— 右下暗、左上亮、中间本体 */
function relief(ctx, draw) {
  const body = SILVER.map((v, i) => mix(v, INK[i], .6));
  [[.55, .55, rgb(INK, .6)], [-.55, -.55, rgb(SILVER, .55)], [0, 0, rgb(body, .92)]].forEach((layer) => {
    ctx.save(); ctx.translate(layer[0], layer[1]); ctx.fillStyle = layer[2]; ctx.strokeStyle = layer[2]; draw(); ctx.restore();
  });
}
function paintCoin(ctx, face) {
  const dash = (d) => { if (typeof ctx.setLineDash === 'function') ctx.setLineDash(d); };
  const circle = (r, w, d) => { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.lineWidth = w; dash(d || []); ctx.stroke(); dash([]); };
  relief(ctx, () => {
    circle(55.6, 2.6); circle(52.6, .7); circle(48.2, 3, [4.2, 1.8, 1.5, 1.8, 6, 2.4, 1.8, 1.8, 3.6, 2.1, 1.2, 1.8]);
    circle(44.2, .7); circle(41.2, 2, [1.8, 1.2, 4.8, 1.8, 1.2, 1.2, 3, 2.4, 1.2, 1.5]); circle(37.6, .7);
  });
  if (face.value === 2) {
    relief(ctx, () => {
      for (let i = 0; i < 4; i++) {
        ctx.save(); ctx.rotate(i * Math.PI / 2 + Math.PI / 4);
        ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(2, -30.5); ctx.lineTo(0, -27); ctx.lineTo(-2, -30.5); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    });
  }
  ctx.font = '800 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  relief(ctx, () => ctx.fillText(face.value === 1 ? '正' : '反', 0, 1.5));
}

/** 画一块凸多面体:透视投影 + 背面剔除 + 平面明暗,面上的记号按面自己的「上 / 右」贴上去 */
function drawSolid(ctx, mesh, q, x, y, radius, material, paint) {
  const project = (p) => [x + p[0] * radius * 4 / (4 - p[2]), y - p[1] * radius * 4 / (4 - p[2])];
  const light = unit([-1, 2, 3]);
  mesh.faces.forEach((face) => {
    const normal = rotate(q, face.normal);
    const center = rotate(q, face.center);
    if (dot(normal, sub([0, 0, 4], center)) <= 0) return;
    const points = face.points.map((p) => project(rotate(q, p)));
    const L = Math.max(0, dot(normal, light));
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    const col = material.map((v) => Math.min(255, v * (.36 + .66 * L) * face.tone));
    ctx.fillStyle = rgb(col);
    ctx.fill();
    if (face.rim) { ctx.strokeStyle = rgb(col); ctx.lineWidth = .7; ctx.stroke(); return; }
    ctx.strokeStyle = 'rgba(255,255,255,.28)';   // ds-ok 棱线高光
    ctx.lineWidth = .8;
    ctx.stroke();
    if (!face.value || !paint) return;
    const origin = project(center);
    const right = project(rotate(q, face.center.map((v, j) => v + face.right[j] * .4)));
    const down = project(rotate(q, face.center.map((v, j) => v - face.up[j] * .4)));
    ctx.save();
    ctx.clip();
    ctx.transform((right[0] - origin[0]) / 24, (right[1] - origin[1]) / 24, (down[0] - origin[0]) / 24, (down[1] - origin[1]) / 24, origin[0], origin[1]);
    paint(ctx, face);
    ctx.restore();
  });
}
/** 接触阴影:离桌面越高越小越淡 */
function drawShadow(ctx, x, y, base, lift) {
  const k = 1 - Math.min(.5, lift * .5);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(base * k, base * .18 * k);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, 'rgba(0,0,0,' + (.6 * (1 - Math.min(.6, lift * .7))).toFixed(3) + ')');   // ds-ok 阴影
  shadow.addColorStop(1, 'rgba(0,0,0,0)');   // ds-ok 阴影
  ctx.fillStyle = shadow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}
function surfaceOf(canvas, width, height, pixelRatio) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建画布');
  const dpr = Math.min(pixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  return { ctx, dpr };
}

const D6_SETTLE_MS = 1150;
/**
 * 六面骰:roll() 先转起来(请求在路上),settle(values) 落到服务端给的点数。
 * 颗数跟着 values 走(1 或 2);减少动态效果时 roll 不转,settle 直接落定。
 */
function createD6Renderer(canvas, width, height, count, pixelRatio, onDone, onError) {
  const { ctx, dpr } = surfaceOf(canvas, width, height, pixelRatio);
  const mesh = meshD6();
  const target = (v) => {
    const face = mesh.faces.find((f) => f.value === v);
    if (!face) throw new Error('D6 点数必须为 1–6');
    return multiply(mesh.tilt, orientSolid(face));
  };
  let n = count === 2 ? 2 : 1;
  let poses = Array.from({ length: n }, () => target(1));
  let from = poses, targets = poses, frame = null, phase = '', started = 0, disposed = false;
  function draw(lift) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const base = Math.min(height * .31, width / n * .33) * mesh.size;
    poses.forEach((q, i) => {
      const x = width * (i + .5) / n;
      drawShadow(ctx, x, height * .46 + base * 1.22, base, lift);
      drawSolid(ctx, mesh, q, x, height * .46 - lift * base, base, IVORY, paintD6);
    });
  }
  function stop() { if (frame !== null) canvas.cancelAnimationFrame(frame); frame = null; phase = ''; }
  function tick() { try { animate(); } catch (error) { stop(); onError(error); } }
  function animate() {
    if (disposed || !phase) return;
    const elapsed = Date.now() - started;
    if (phase === 'settle') {
      const t = Math.min(1, elapsed / D6_SETTLE_MS), eased = 1 - Math.pow(1 - t, 3);
      poses = from.map((q, i) => multiply(axisAngle(mesh.axis, 4 * Math.PI * (1 - eased)), slerp(q, targets[i], eased)));
      draw(mesh.hop(t));
      if (t === 1) { poses = targets; draw(0); stop(); onDone(); return; }
    } else {
      poses = from.map((q, i) => multiply(axisAngle([1, .35 + i * .4, .6], elapsed / 140), q));
      draw(Math.abs(Math.sin(elapsed / 220)) * .25);
      if (elapsed >= 8000) { stop(); draw(0); return; }   // 回执一直没来:停转,按钮由组件的兜底解锁
    }
    frame = canvas.requestAnimationFrame(tick);
  }
  draw(0);
  return {
    roll(reducedMotion) {
      stop(); from = poses; started = Date.now(); phase = 'roll';
      if (!reducedMotion) tick();
    },
    settle(values, immediate) {
      if (!Array.isArray(values) || !values.length || values.length > 2) throw new Error('D6 骰点数量异常');
      targets = values.map(target);
      if (values.length !== n) { n = values.length; poses = targets.map(() => target(1)); }
      stop();
      if (immediate) { poses = targets; draw(0); onDone(); return; }
      from = poses; started = Date.now(); phase = 'settle'; tick();
    },
    dispose() { disposed = true; stop(); },
  };
}

const COIN_FLIP_MS = 2200;
const COIN_EASE = bezier(.2, .62, .14, 1);
/**
 * 硬币:idle() 停着时慢慢自转(看得出有两面),flip(face) 翻 6–8 圈落到服务端给的那一面,
 * rest(face) 不动画直接摆好(重开时已有结果)。face = 'HEADS' | 'TAILS'。
 */
function createCoinRenderer(canvas, width, height, pixelRatio, onDone, onError) {
  const { ctx, dpr } = surfaceOf(canvas, width, height, pixelRatio);
  const mesh = meshCoin();
  const QY = axisAngle([0, 1, 0], -.16), REST = -.2;
  let ang = REST, a0 = 0, a1 = 0, frame = null, phase = '', started = 0, last = 0, disposed = false;
  const endOf = (face) => (face === 'TAILS' ? Math.PI : 0) + REST;
  function draw(lift, scale) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const base = Math.min(height * .31, width * .33) * mesh.size;
    drawShadow(ctx, width / 2, height * .46 + base * 1.22, base, lift);
    drawSolid(ctx, mesh, multiply(QY, axisAngle([1, 0, 0], ang)), width / 2, height * .46 - lift * base, base * (scale || 1), SILVER, paintCoin);
  }
  function stop() { if (frame !== null) canvas.cancelAnimationFrame(frame); frame = null; phase = ''; }
  function tick() { try { animate(); } catch (error) { stop(); onError(error); } }
  function animate() {
    if (disposed || !phase) return;
    const now = Date.now();
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (phase === 'idle') {
      ang += dt * TAU / 9;
      draw(0, 1);
    } else {
      const t = Math.min(1, (now - started) / COIN_FLIP_MS);
      ang = a0 + (a1 - a0) * COIN_EASE(t);
      /* 离桌面朝你飞起,70% 时间落回,小弹一下,最后半圈慢慢转平 */
      const u = t / .7, arc = t < .7 ? 4 * u * (1 - u) : Math.sin(Math.PI * (t - .7) / .3) * .07;
      draw(arc * .6, 1 + arc * .14);
      if (t === 1) { ang = a1 % TAU; draw(0, 1); stop(); onDone(); return; }
    }
    frame = canvas.requestAnimationFrame(tick);
  }
  draw(0, 1);
  return {
    idle(reducedMotion) {
      if (phase === 'flip') return;
      stop();
      if (reducedMotion) { draw(0, 1); return; }
      phase = 'idle'; last = Date.now(); tick();
    },
    flip(face, immediate) {
      stop();
      const end = endOf(face);
      if (immediate) { ang = end; draw(0, 1); onDone(); return; }
      /* 6–8 整圈,每次圈数不同,再落到那一面 */
      a0 = ang; a1 = (Math.ceil(a0 / TAU) + 6 + Math.floor(Math.random() * 3)) * TAU + end;
      started = Date.now(); last = started; phase = 'flip'; tick();
    },
    rest(face) { stop(); ang = endOf(face); draw(0, 1); },
    dispose() { disposed = true; stop(); },
  };
}

module.exports = {
  createD20Renderer, faces, orientFace, rotate,
  createD6Renderer, createCoinRenderer, meshD6, meshCoin, orientSolid,
};
