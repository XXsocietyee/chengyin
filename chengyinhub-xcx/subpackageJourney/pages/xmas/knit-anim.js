'use strict';
/* 原型 xmFlipUp 的毛衣面(xmas.js knitFabric / knitChart + xmasgame.js xmSnow),逐值搬过来:
   一针 = 两瓣带明暗和纤维丝的线圈(S 9 × R 8),藏青平针铺满,上下各一条费尔岛花带(红条 / 圆点 / 雪花,下面那条上下颠倒),
   雪另画一层。坐标按原型的 390 宽逻辑屏,调用方把画布缩放到实际屏宽。不加 @keyframes。 */
const KNIT = { S: 9, R: 8 };
const YOKE_H = KNIT.R * 20;
const COL = { n: '#1F2B5E', w: '#EFE7D6', r: '#B8333A' }; /* ds-ok 原型 KNIT_COL */
const GAP = '#0D1430'; /* ds-ok 线圈之间的暗缝 */
const FLAKE = ['...w...', '.w.w.w.', '..www..', 'wwwwwww', '..www..', '.w.w.w.', '...w...'];

/** 原型 core.js rng(mulberry32):同一个种子织出同一块毛衣 */
function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function rgb(hex) { return [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16)); }
function shade(a, k) { return 'rgb(' + a.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join(',') + ')'; }

/** 每一针的颜色字母(原型 knitChart)。yoke = 费尔岛花带,否则整块藏青。 */
function chart(cols, rows, yoke) {
  const ch = [];
  for (let r = 0; r < rows; r++) { const row = []; for (let c = 0; c < cols; c++) row.push('n'); ch.push(row); }
  if (!yoke) return ch;
  const put = (r, f) => { if (r >= 0 && r < rows) for (let c = 0; c < cols; c++) ch[r][c] = f(c); };
  put(0, () => 'r'); put(1, (c) => (c % 4 === 1 ? 'w' : 'r')); put(2, () => 'r');
  put(4, (c) => ((c % 6 === 0 || c % 6 === 3) ? 'w' : 'n'));
  for (let k = 0; k < 7; k++) put(6 + k, (c) => (FLAKE[k][(c % 10) - 1] === 'w' && (c % 10) >= 1 && (c % 10) <= 7 ? 'w' : 'n'));
  put(14, (c) => ((c % 6 === 0 || c % 6 === 3) ? 'w' : 'n'));
  put(16, () => 'r'); put(17, (c) => (c % 4 === 3 ? 'w' : 'r')); put(18, () => 'r');
  return ch;
}

/** 在 ctx 的 (0, 0)–(W, Hc) 织一块(原型 knitFabric);flipY = 上下颠倒(原型 .xflip__band--b 的 scaleY(-1))。 */
function fabric(ctx, W, Hc, yoke, flipY) {
  const S = KNIT.S, R = KNIT.R, cols = Math.ceil(W / S) + 1, rows = Math.round(Hc / R), ch = chart(cols, rows, yoke), rnd = rng(yoke ? 78 : 77);
  ctx.save();
  if (flipY) { ctx.translate(0, Hc); ctx.scale(1, -1); }
  ctx.fillStyle = GAP; ctx.fillRect(0, 0, W, Hc);
  for (let r = 0; r < rows; r++) {
    for (let q = 0; q < cols; q++) {
      const k = ch[r][q], base = rgb(COL[k]), plain = k === 'n', hi = plain ? 1.14 : 1.28, lo = plain ? 0.8 : 0.62;
      const cx = q * S + S / 2 + (r % 2 ? 0.4 : -0.4), cy = r * R + R / 2, j = 0.94 + rnd() * (plain ? 0.08 : 0.16);
      for (let side = -1; side <= 1; side += 2) {
        ctx.save(); ctx.translate(cx + side * S * 0.23, cy); ctx.rotate(side * -0.5);
        const g = ctx.createLinearGradient(0, -R * 0.75, 0, R * 0.75);
        g.addColorStop(0, shade(base, hi * j)); g.addColorStop(0.45, shade(base, j)); g.addColorStop(1, shade(base, lo * j));
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, S * 0.27, R * 0.78, 0, 0, 6.29); ctx.fill();
        if (!plain) {   // 纤维丝:原型每针都画;藏青平针上是 0.35px、10% 的线,看不出来,手机上省掉这 2.7 万笔,只留花带的
          ctx.strokeStyle = shade(base, 1.35); ctx.globalAlpha = 0.18; ctx.lineWidth = 0.35;
          for (let f = 0; f < 3; f++) { const o = (f - 1) * S * 0.08; ctx.beginPath(); ctx.moveTo(o, -R * 0.6); ctx.quadraticCurveTo(o + S * 0.06, 0, o, R * 0.6); ctx.stroke(); }
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

/** 整面翻板:平针铺满 + 上花带(顶 96 + 安全区)+ 下花带(底 150 + 安全区,颠倒)。原型 .xflip__knit / .xflip__band / .xflip__band--b。 */
function panel(ctx, W, H, safeTop, safeBottom) {
  fabric(ctx, W, H, false, false);
  ctx.save(); ctx.translate(0, 96 + (safeTop || 0)); fabric(ctx, W, YOKE_H, true, false); ctx.restore();
  ctx.save(); ctx.translate(0, H - 150 - (safeBottom || 0) - YOKE_H); fabric(ctx, W, YOKE_H, true, true); ctx.restore();
}

/** 原型 xmSnow:n 片雪,z 越大越近(更大、更亮、落得更快) */
function flakes(n, W, H) {
  const f = [];
  for (let i = 0; i < n; i++) f.push({ x: Math.random() * W, y: Math.random() * H, z: 0.3 + Math.random() * 0.7 });
  return f;
}
/** 画一帧雪(不清屏:调用方先铺好毛衣)。still = 减少动态效果,雪停在原地。 */
function snow(ctx, f, W, H, still) {
  ctx.fillStyle = '#FFFFFF'; /* ds-ok 雪 */
  for (let i = 0; i < f.length; i++) {
    const p = f[i];
    if (!still) { p.y += 0.5 + p.z * 1.4; p.x += Math.sin((p.y + p.z * 99) / 60) * 0.4; if (p.y > H) { p.y = -4; p.x = Math.random() * W; } }
    ctx.globalAlpha = 0.35 + p.z * 0.55; ctx.beginPath(); ctx.arc(p.x, p.y, 1 + p.z * 2.2, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

module.exports = { KNIT, YOKE_H, chart, fabric, panel, flakes, snow };
