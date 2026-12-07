'use strict';
/* 原型 xmasgame.js xmKnitAnim:毛衣从最下一行往上织,每行 34ms,一针是两瓣带明暗的线圈。
   织完树顶星星弹出来,雪落在画布上(字是画布外面的一层,盖在雪上)。
   减少动态效果:调用方直接跳过这一屏;paint 的 reduced 仍一帧画完,给单测 / 终态用。
   不加 @keyframes。 */
const COL = { n: '#1F2B5E', w: '#EFE7D6', r: '#B8333A', g2: '#EFE7D6', b: '#8A6A4A', o1: '#D9454D', o2: '#E9B85A', o3: '#9FD0FF', s: '#F2CC6B' }; /* ds-ok 原型 XK_COL */
const BG = '#0D1430'; /* ds-ok 针缝间的底 */
const NEEDLE = 'rgba(255,236,190,.85)'; /* ds-ok 织针的光 */
const STAR = '#F2CC6B'; /* ds-ok 树顶星 */
const S = 15;
const R = 13;
const ROW_MS = 34;

function rgb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16));
}
const RGB = {};
Object.keys(COL).forEach((k) => { RGB[k] = rgb(COL[k]); });
function shade(a, k) {
  return 'rgb(' + a.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join(',') + ')';
}

/** 费尔岛色带 + 十字绣圣诞树(原型 xmKnitChart)。mode=end 时树下多一枚怀表。 */
function chart(cols, rows, mode) {
  const g = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) row.push('n');
    g.push(row);
  }
  const put = (r, c, v) => { if (r >= 0 && r < rows && c >= 0 && c < cols) g[r][c] = v; };
  const band = (r0, flip) => {
    for (let c = 0; c < cols; c++) {
      put(r0, c, 'r');
      put(r0 + 1, c, c % 4 === 1 ? 'w' : 'r');
      put(r0 + 2, c, 'r');
      const k = c % 6;
      const hh = k < 3 ? k : 6 - k;
      put(flip ? r0 - 1 - hh : r0 + 3 + hh, c, 'w');
    }
  };
  band(1, false);
  band(rows - 4, true);
  const cx = cols >> 1;
  const top = Math.round(rows * 0.2);
  [[0, 5, 1], [5, 11, 3], [11, 18, 5]].forEach((tier) => {
    const a = tier[0];
    const b = tier[1];
    const w0 = tier[2];
    for (let r = a; r < b; r++) {
      const half = w0 + (r - a);
      for (let c = -half; c <= half; c++) put(top + r, cx + c, 'g2');
    }
  });
  for (let r = 18; r < 21; r++) for (let c = -1; c <= 1; c++) put(top + r, cx + c, 'b');
  for (let r = 2; r < 18; r++) {
    const half = r < 5 ? 1 + r : r < 11 ? 3 + r - 5 : 5 + r - 11;
    const c = -half + ((r * 3) % (half * 2 + 1));
    if (r % 3 === 0) put(top + r, cx + c, ['o1', 'o2', 'o3'][(r / 3) % 3]);
  }
  [[3, -1, 'o1'], [7, 2, 'o2'], [9, -4, 'o3'], [13, 4, 'o1'], [15, -3, 'o2'], [16, 7, 'o3'], [12, -7, 'o2']].forEach((p) => put(top + p[0], cx + p[1], p[2]));
  if (mode === 'end') {
    const r0 = top + 28;
    const R0 = 5;
    for (let r = -R0 - 1; r <= R0 + 1; r++) {
      for (let c = -R0 - 1; c <= R0 + 1; c++) {
        const d = Math.hypot(c, r * 1.15);
        if (d <= R0 + 0.6) put(r0 + r, cx + c, d > R0 - 0.6 ? 'o2' : 'w');
      }
    }
    for (let r = 1; r <= 4; r++) put(r0 - r, cx, 'n');
    put(r0, cx, 'n');
    for (let r = top + 21; r < r0 - R0 - 1; r++) put(r, cx, 'o2');
  }
  return { g, cx, top };
}

function create(w, h, mode) {
  const cols = Math.max(1, Math.ceil(w / S));
  const rows = Math.max(1, Math.ceil(h / R));
  const ch = chart(cols, rows, mode || 'start');
  const flakes = [];
  for (let i = 0; i < 40; i++) flakes.push({ x: Math.random() * w, y: Math.random() * h, z: Math.random() });
  return { w: w, h: h, cols: cols, rows: rows, g: ch.g, cx: ch.cx, top: ch.top, t0: 0, starAt: 0, flakes: flakes };
}

function stitch(ctx, g, r, c, lit) {
  const v = g[r][c];
  const base = RGB[v] || RGB.n;
  const cxp = c * S + S / 2 + (r % 2 ? 0.5 : -0.5);
  const cyp = r * R + R / 2;
  const glow = v.charAt(0) === 'o' || v === 's' ? lit : 0;
  const k = 1 + glow * 0.35;
  for (let side = -1; side <= 1; side += 2) {
    ctx.save();
    ctx.translate(cxp + side * S * 0.23, cyp);
    ctx.rotate(side * -0.5);
    const gr = ctx.createLinearGradient(0, -R * 0.75, 0, R * 0.75);
    gr.addColorStop(0, shade(base, 1.3 * k));
    gr.addColorStop(0.45, shade(base, 1.03 * k));
    gr.addColorStop(1, shade(base, 0.62 * k));
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.ellipse(0, 0, S * 0.27, R * 0.8, 0, 0, 6.29);
    ctx.fill();
    ctx.restore();
  }
}

/** 画一帧。织完返回 true(之后每帧只是星星轻转 + 雪)。reduced 时所有行一次画完。 */
function paint(ctx, m, now, reduced) {
  if (!m.t0) m.t0 = now;
  const t = now - m.t0;
  const doneRows = reduced ? m.rows : Math.min(m.rows, Math.floor(t / ROW_MS));
  const part = reduced ? 1 : (t % ROW_MS) / ROW_MS;
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, m.w, m.h);
  const lit = doneRows >= m.rows ? 0.5 + 0.5 * Math.sin(now / 260) : 0;
  for (let r = m.rows - 1; r >= m.rows - doneRows; r--) {
    for (let c = 0; c < m.cols; c++) stitch(ctx, m.g, r, c, lit * (0.6 + 0.4 * Math.sin(now / 300 + c * 1.7 + r)));
  }
  if (doneRows < m.rows) {
    const r = m.rows - 1 - doneRows;
    const upto = Math.floor(part * m.cols);
    for (let c = 0; c < upto; c++) stitch(ctx, m.g, r, c, 0);
    const nx = upto * S;
    const ny = r * R + R / 2;
    const q = ctx.createRadialGradient(nx, ny, 0, nx, ny, 40);
    q.addColorStop(0, NEEDLE);
    q.addColorStop(1, 'rgba(255,236,190,0)'); /* ds-ok 织针光晕收到 0 */
    ctx.fillStyle = q;
    ctx.fillRect(nx - 40, ny - 40, 80, 80);
    return false;
  }
  if (!m.starAt) m.starAt = now;
  const k = reduced ? 1 : Math.min(1, (now - m.starAt) / 650);
  const e = 1 - Math.pow(1 - k, 3) * Math.cos(k * 7);
  ctx.save();
  ctx.translate(m.cx * S + S / 2, (m.top - 2) * R);
  ctx.scale(e, e);
  ctx.rotate(Math.sin(now / 900) * 0.08);
  ctx.fillStyle = STAR;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rr = i % 2 ? 9 : 22;
    const x = Math.cos(a) * rr;
    const y = Math.sin(a) * rr;
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  for (let i = 0; i < m.flakes.length; i++) {
    const f = m.flakes[i];
    if (!reduced) {
      f.y += 0.4 + f.z * 1.2;
      f.x += Math.sin(now / 900 + f.z * 9) * 0.3;
      if (f.y > m.h) { f.y = -4; f.x = Math.random() * m.w; }
    }
    ctx.globalAlpha = 0.35 + f.z * 0.55;
    ctx.fillStyle = '#FFFFFF'; /* ds-ok 雪 */
    ctx.beginPath();
    ctx.arc(f.x, f.y, 1 + f.z * 2.2, 0, 6.29);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return true;
}

module.exports = { create, paint, chart, ROW_MS };
