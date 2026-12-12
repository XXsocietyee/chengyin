// WEATHER-LIVE 1211(业主 12-11「天气是死的」):原型 web/src/world/weather.js 的天,在阅读面远景画布(#stBack,字的下面)上现画。
// 五种天:晴(呼吸的太阳、风线、光尘、几片叶子)、雨(两层景深的斜雨丝)、雷暴(整屏频闪 + 一道带分叉的闪电 + 远处云里的闪)、
// 雪(三层大小、左右摆)、雾(两层慢慢漂的霾)。云是两层离屏烘好的云带,每帧只平移。颜色、节奏、密度照原型。
// 比原型多的只有三样便宜的:雨有阵性(疏密和斜度慢慢变)、近处的雨丝落到屏底溅一下、云带首尾接得上(原型每漂一屏会跳一下)。
//
// 两种画法:sky = 末世,整张天(天色、太阳、云、雨雪、顶部压暗带、阅读纱)都画,盖住底下那张静帧;
//          不是 sky = 别的风格设了天气,只画会动的(云、雨雪、闪电、风、雾),底还是各风格自己的。
// 这个文件不起任何定时器、不 setData:step() 只算、draw() 只画,帧由 pages/play 的粒子循环给(它在被盖住 / 进后台时自己停)。
// 放在 playkit 分包、由 pages/play/utils/play-look.js 按需 require.async,不占 pages/play 体积;没载到或离屏画布不可用,
// 页面照旧用静帧 + 字下的 CSS 粒子(wfx)。WX / VEIL 与 pages/play/utils/proto-world.js 是同一份口径(单测钉住)。
'use strict';
const LC = require('./look-colors.js');

/* ds-ok 原型 weather.js WX */
const WX = {
  clear: { sky: ['#2D5A9C', '#4E7DBC', '#A6C0E2'], cloud: null, sun: true },
  snow: { sky: ['#AFC4DF', '#7D93AF', '#5C7390'], cloud: ['#EEF3FA', '#C9D4E3', 0.34], snow: 1 },
  storm: { sky: ['#1A2233', '#10172A', '#090D18'], cloud: ['#4A5672', '#161D2E', 0.44], rain: 1, bolt: true },
  rain: { sky: ['#7C98B6', '#557290', '#3D566F'], cloud: ['#C3CFDC', '#7A8EA3', 0.3], rain: 0.32, light: true },
  fog: { sky: ['#BDB9AE', '#C1C5C4', '#7B8784'], cloud: null, haze: true },
};
const VEIL = { clear: [13, 31, 66, 0.34], snow: [13, 23, 41, 0.42], storm: [4, 6, 14, 0.22], rain: [14, 26, 40, 0.3], fog: [240, 242, 240, 0.6] };   // 雾:阅读纱 .34 → .6(1211 业主:白字 / 深字在雾上对比不够,正文 ≥ 4.5:1)
/** 帧率上限:粒子循环距上一帧不到 FRAME_MS 就跳过(60Hz 屏 = 30 帧) */
const FRAME_MS = 30;
/** 画布像素比上限 */
const MAX_DPR = 2;
/** 一次打闪里每一下亮多久(秒):前 0.03 全亮,之后线性落到 0 */
const PULSE = 0.2;
const REF_AREA = 390 * 844;
/** 云带往上多烘的一条:手机倾时云带上下挪(±4px),不露顶 */
const CLOUD_LIFT = 6;
/** 别的风格(不铺天色、没有阅读纱)上,云和霾淡到几成 */
const OVER_CLOUD = 0.4, OVER_HAZE = 0.7;

function rng(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const wrap = (x, n) => ((x % n) + n) % n;
function rgbOf(hex) { const n = parseInt(String(hex).replace('#', ''), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

/** 粒子数:原型的数是按 390×844 的手机写的,这里按屏幕面积缩放(0.6–1.5 倍),低端机再乘 0.6;云的软盘数只跟机型走。 */
function counts(weather, W, H, lite) {
  const P = WX[weather] || WX.storm, clear = weather === 'clear';
  const k = clamp((W * H) / REF_AREA, 0.6, 1.5) * (lite ? 0.6 : 1), n = (base) => Math.max(1, Math.round(base * k));
  return {
    drops: P.rain ? n(170 * P.rain) : 0, flakes: P.snow ? n(230) : 0,
    motes: clear ? n(46) : 0, leaves: clear ? (lite ? 4 : 7) : 0, streams: clear ? (lite ? 4 : 6) : 0,
    discs: P.cloud ? (lite ? 170 : 260) : 0, haze: P.haze ? (lite ? 60 : 90) : 0, splashes: P.rain ? (lite ? 8 : 16) : 0,
  };
}

/** 一次打闪亮到几成(0..1)。fl = 距这次打闪开始的秒数,strobe = 每一下的起点(原型:六成是三连闪 [0, .09–.15, .26–.36],其余两连 [0, .12])。 */
function strobeK(fl, strobe) {
  let k = 0;
  (strobe || []).forEach((s0) => { const d = fl - s0; if (d >= 0 && d < PULSE) k = Math.max(k, d < 0.03 ? 1 : 1 - (d - 0.03) / (PULSE - 0.03)); });
  return k;
}

/** 造一场天气。o = { sky, light(浅底:雨雪用深色), lite(低端机), rnd(测试注入), offscreen(w,h)(离屏画布工厂;没有就不烘云) }。 */
function create(weather, W, H, o) {
  o = o || {};
  const wx = WX[weather] ? weather : 'storm', P = WX[wx], r = rng(31), rnd = o.rnd || Math.random, N = counts(wx, W, H, !!o.lite);
  const m = { wx, P, W, H, N, sky: !!o.sky, light: !!o.light, lite: !!o.lite, rnd, t: 0, last: 0, paused: false, dt: 0,
    gx: 0, gy: 0, wgust: 1, gustR: 0, k: 0, glow: 0, glowX: 0, litAt: 0, splashes: [],
    flashAt: 4 + r() * 4, flashT: -9, glowAt: 0, glowT: -9, strobe: null, bolt: null, forks: [] };
  // 景深:z 近 0 = 远(小、淡),近 1 = 近(大、软、亮)。雨按 z 排好,画的时候分五档一档一笔。
  m.drops = Array.from({ length: N.drops }, () => ({ x: r() * W * 1.5, y: r() * H, z: Math.pow(r(), 2.2) })).sort((a, b) => a.z - b.z);
  m.flakes = Array.from({ length: N.flakes }, () => ({ x: r() * W, y: r() * H, z: Math.pow(r(), 1.8), ph: r() * 6.28 }));
  m.leaves = Array.from({ length: N.leaves }, () => ({ x: r() * W, y: r() * H, s: 4 + r() * 5, v: 70 + r() * 110, ph: r() * 6.28, rot: r() * 6.28 }));
  m.motes = Array.from({ length: N.motes }, () => ({ x: r() * W, y: r() * H, z: r(), ph: r() * 6.28 }));
  m.streams = Array.from({ length: N.streams }, () => ({ y: H * (0.12 + r() * 0.7), x: -W * r() * 2, len: 160 + r() * 260, sp: 160 + r() * 200, a: 0.08 + r() * 0.08, wob: r() * 6.28 }));
  if (o.offscreen) bake(m, o.offscreen);
  return m;
}

/* ---------- 离屏:只画一次,之后每帧平移 ---------- */
/** 云带:几百个软盘,上亮下暗;宽 2W、首尾相接(靠边的盘在另一头补画一份)。drop = 整带往下错几 px(原型近层低 14px;错在离屏里,贴的时候不露被裁的上沿)。 */
function cloudBank(mk, W, H, top, base, cover, seed, discs, drop) {
  const cw = Math.round(W * 2), h0 = Math.round(H * cover + 120), ch = h0 + drop, c = mk(cw, ch), x = c.getContext('2d'), r = rng(seed), A = rgbOf(top), B = rgbOf(base);
  for (let i = 0; i < discs; i++) {
    const px = r() * cw, y0 = Math.pow(r(), 1.6) * (h0 - 80) + 10, rad = 26 + r() * 90 * (1 - y0 / h0 * 0.5), t = Math.min(1, y0 / h0 * 1.25), al = 0.16 + r() * 0.14, py = y0 + drop;
    const col = A.map((v, j) => Math.round(v + (B[j] - v) * t)).join(',');
    [0, px < rad ? cw : px > cw - rad ? -cw : null].forEach((dx) => {
      if (dx === null) return;
      const g = x.createRadialGradient(px + dx, py - rad * 0.3, rad * 0.1, px + dx, py, rad);
      g.addColorStop(0, 'rgba(' + col + ',' + al.toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
      x.fillStyle = g; x.fillRect(px + dx - rad, py - rad, rad * 2, rad * 2);
    });
  }
  const fade = x.createLinearGradient(0, drop, 0, ch);
  fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(0.72, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
  x.globalCompositeOperation = 'destination-out'; x.fillStyle = fade; x.fillRect(0, 0, cw, ch); x.globalCompositeOperation = 'source-over';
  return c;
}
/** 霾:一屏宽的斑驳烟尘,左右接得上 */
function hazeSheet(mk, W, H, n) {
  const c = mk(W, H), x = c.getContext('2d'), r = rng(77);
  for (let i = 0; i < n; i++) {
    const px = r() * W, py = r() * H, rad = 60 + r() * 160, d = r() < 0.5;
    [0, px < rad ? W : px > W - rad ? -W : null].forEach((dx) => {
      if (dx === null) return;
      const g = x.createRadialGradient(px + dx, py, 0, px + dx, py, rad);
      g.addColorStop(0, d ? 'rgba(120,124,116,.10)' : 'rgba(240,236,222,.12)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(px + dx - rad, py - rad, rad * 2, rad * 2);
    });
  }
  return c;
}
/** 太阳不动的部分:过曝的光团、22° 晕环、两个镜头鬼影。四边多 SUN_PAD,跟手机倾挪动时不露边。 */
const SUN_PAD = 16;
function sunSheet(mk, W, H) {
  const c = mk(W + SUN_PAD * 2, H + SUN_PAD * 2), x = c.getContext('2d'), sx = W * 0.84 + SUN_PAD, sy = H * 0.075 + SUN_PAD, w = c.width, h = c.height;
  let g = x.createRadialGradient(sx, sy, 0, sx, sy, W * 0.75);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.07, 'rgba(255,253,246,.95)'); g.addColorStop(0.16, 'rgba(236,242,255,.5)'); g.addColorStop(0.45, 'rgba(200,220,255,.14)'); g.addColorStop(1, 'rgba(200,220,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  const R0 = W * 0.58;
  g = x.createRadialGradient(sx, sy, R0 * 0.86, sx, sy, R0 * 1.06);
  g.addColorStop(0, 'rgba(120,170,255,0)'); g.addColorStop(0.35, 'rgba(150,190,255,.10)'); g.addColorStop(0.55, 'rgba(170,230,200,.09)'); g.addColorStop(0.72, 'rgba(255,230,170,.11)'); g.addColorStop(0.86, 'rgba(255,190,160,.08)'); g.addColorStop(1, 'rgba(255,190,160,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  [[0.78, 22, 'rgba(210,226,255,.16)', 'rgba(190,210,255,.12)', 'rgba(190,210,255,0)'], [1.25, 9, 'rgba(255,235,200,.14)', 'rgba(255,235,200,.07)', 'rgba(255,235,200,0)']].forEach((f) => {
    const fx = sx + (W * 0.5 + SUN_PAD - sx) * f[0], fy = sy + (H * 0.32 + SUN_PAD - sy) * f[0], fg = x.createRadialGradient(fx, fy, 0, fx, fy, f[1]);
    fg.addColorStop(0, f[2]); fg.addColorStop(0.8, f[3]); fg.addColorStop(1, f[4]);
    x.fillStyle = fg; x.beginPath(); x.arc(fx, fy, f[1], 0, 6.29); x.fill();
  });
  return c;
}
/** 一片软雪(近处的雪片用它缩放着贴,不每片每帧建渐变) */
function flakeSprite(mk, rgb) {
  const c = mk(48, 48), x = c.getContext('2d'), g = x.createRadialGradient(24, 24, 0, 24, 24, 24);
  g.addColorStop(0, 'rgba(' + rgb + ',1)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
  x.fillStyle = g; x.fillRect(0, 0, 48, 48);
  return c;
}
function bake(m, mk) {
  const P = m.P, W = Math.max(1, Math.round(m.W)), H = Math.max(1, Math.round(m.H));
  if (P.cloud) { m.far = cloudBank(mk, W, H, P.cloud[0], P.cloud[1], P.cloud[2], 11, m.N.discs, CLOUD_LIFT); m.near = cloudBank(mk, W, H, P.cloud[0], P.cloud[1], P.cloud[2] * 0.8, 23, m.N.discs, CLOUD_LIFT + 14); }
  if (P.haze) m.hz = hazeSheet(mk, W, H, m.N.haze);
  if (P.sun && m.sky) m.sun = sunSheet(mk, W, H);
  if (P.snow) m.flake = flakeSprite(mk, m.light ? '90,104,124' : '255,255,255');
}

/* ---------- 每帧:先算 ---------- */
function strike(m) {
  const r = m.rnd, W = m.W, H = m.H;
  m.flashT = m.t; m.flashAt = m.t + 14 + r() * 12; m.litAt = Date.now();
  m.strobe = r() < 0.6 ? [0, 0.09 + r() * 0.06, 0.26 + r() * 0.1] : [0, 0.12];
  let x = W * (0.2 + r() * 0.65), y = 0; m.bolt = [[x, y]]; m.forks = [];
  while (y < H * 0.92) {
    y += 14 + r() * 24; x += (r() - 0.5) * 34; m.bolt.push([x, y]);
    if (r() < 0.3) { const f = [[x, y]]; let fx = x, fy = y; for (let j = 0; j < 4; j++) { fx += (r() < 0.5 ? -1 : 1) * (10 + r() * 22); fy += 16 + r() * 22; f.push([fx, fy]); } m.forks.push(f); }
  }
}
function pause(m) { m.paused = true; }
/** 接着走:不补停掉的那段时间(闪电、雨都从停下的那一帧继续) */
function resume(m) { m.paused = false; m.last = 0; }

/** 推进一帧。now = 毫秒时钟;o = { reduced(减弱动态 = 不动), v(这一帧正文滚了多少 px,当一阵风), gx, gy(手机倾 -1..1) }。 */
function step(m, now, o) {
  o = o || {};
  const still = m.paused || !!o.reduced, W = m.W, H = m.H, P = m.P, r = m.rnd;
  const dt = still ? 0 : (m.last ? clamp((now - m.last) / 1000, 0, 0.1) : 0.016);
  m.last = still ? 0 : now; m.dt = dt; m.t += dt;
  const t = m.t;
  if (o.gx != null) m.gx = o.gx; if (o.gy != null) m.gy = o.gy;
  if (dt) m.wgust += (1 + Math.min(3, Math.abs(o.v || 0) / 18) - m.wgust) * Math.min(1, dt * 3);   // 滚字 = 一阵风,之后缓回去
  if (P.bolt) {
    if (dt && t > m.flashAt) strike(m);
    if (dt && t > m.glowAt) { m.glowAt = t + 3 + r() * 4; m.glowT = t; m.glowX = W * r(); }
    const gl = t - m.glowT; m.glow = gl >= 0 && gl < 0.22 ? 0.16 * (1 - gl / 0.22) : 0;   // 业主 12-11:不能一直打闪,读不了字 —— 远处云闪 3–7s 一次、更淡
    m.k = strobeK(t - m.flashT, m.strobe);
  }
  if (!dt) return m;
  if (m.drops.length) {
    m.gustR = Math.sin(t * 0.31) * 0.6 + Math.sin(t * 0.83 + 1.7) * 0.4;   // 阵雨:-1..1 慢慢起伏
    const slant = (m.wx === 'rain' ? 0.16 : 0.5) * (1 + 0.22 * m.gustR); m.slant = slant;
    m.shown = Math.round(m.drops.length * Math.min(1, 0.9 + 0.14 * m.gustR));   // 最密 = 原型的密度,最疏七成六
    m.drops.forEach((d) => {
      const sp = (P.light ? 380 + d.z * 520 : 620 + d.z * 1000) * dt; d.y += sp; d.x -= sp * slant;
      if (d.y > H + 40) {
        if (d.z > 0.5 && m.splashes.length < m.N.splashes && r() < 0.5) m.splashes.push({ x: d.x + (d.y - H) * slant, t0: t, z: d.z });
        d.y = -60; d.x = r() * W * 1.5;
      }
    });
    m.splashes = m.splashes.filter((s) => t - s.t0 < 0.22);
  }
  m.flakes.forEach((f) => { f.y += (18 + f.z * 60) * dt; f.x += Math.sin(t * 0.7 + f.ph) * (6 + f.z * 18) * dt; if (f.y > H + 12) { f.y = -12; f.x = r() * W; } });
  const wg = m.wgust;
  m.streams.forEach((s) => { s.x += s.sp * wg * dt; if (s.x > W + 40) { s.x = -s.len - r() * W; s.y = H * (0.1 + r() * 0.72); } });
  m.motes.forEach((p) => { p.x += (24 + p.z * 50) * wg * dt; p.y += Math.sin(t * 1.3 + p.ph) * 8 * dt - 3 * dt; if (p.x > W + 6) { p.x = -6; p.y = r() * H; } if (p.y < -6) p.y = H + 6; });
  m.leaves.forEach((l) => { l.x += l.v * wg * dt; l.y += Math.sin(t * 2.6 + l.ph) * 30 * dt + 14 * dt; l.rot += dt * 4; if (l.x > W + 30) { l.x = -30; l.y = r() * H; } });
  return m;
}

/* ---------- 每帧:再画 ---------- */
function lin(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s) => g.addColorStop(s[0], s[1])); return g; }
function tile(c, img, off, period, y) { const o = wrap(off, period); c.drawImage(img, -o, y); c.drawImage(img, period - o, y); }

/** 画 step() 之后的这一帧。sky 画法先铺满天色(不透明),否则调用方已清过画布。 */
function draw(m, c) {
  const W = m.W, H = m.H, P = m.P, t = m.t, wx = m.wx, gx = m.gx * -10, gy = m.gy * -8;
  c.save();
  if (m.sky) { c.fillStyle = lin(c, 0, 0, 0, H, [[0, P.sky[0]], [0.5, P.sky[1]], [1, P.sky[2]]]); c.fillRect(0, 0, W, H); }
  if (P.sun) sun(m, c, W * 0.84 + gx, H * 0.075 + gy, gx, gy);
  if (P.haze) {
    if (m.sky) { const sx = W * 0.55, sy = H * 0.16, g = c.createRadialGradient(sx, sy, 0, sx, sy, W * 0.5); g.addColorStop(0, 'rgba(253,247,221,.9)'); g.addColorStop(0.35, 'rgba(253,247,221,.35)'); g.addColorStop(1, 'rgba(253,247,221,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    if (m.hz) { const ha = m.sky ? 1 : OVER_HAZE; c.globalAlpha = 0.9 * ha; tile(c, m.hz, t * 6, W, 0); c.globalAlpha = 0.55 * ha; tile(c, m.hz, W * 0.5 - t * 2.5, W, Math.sin(t * 0.11) * 10); c.globalAlpha = 1; }   // 两层霾,一快一慢、方向相反
  }
  if (m.far) {
    const top = gy * 0.5 - CLOUD_LIFT; if (!m.sky) c.globalAlpha = OVER_CLOUD;
    tile(c, m.far, t * 4 + m.gx * 12, W * 2, top);
    if (m.near) tile(c, m.near, t * 9 + m.gx * 22, W * 2, top);   // 近层低的那 14px 烘在离屏里
    c.globalAlpha = 1;
  }
  if (m.sky) { const dark = wx !== 'fog'; c.fillStyle = lin(c, 0, 0, 0, H * 0.42, [[0, dark ? 'rgba(14,22,34,.16)' : 'rgba(244,242,236,.2)'], [1, dark ? 'rgba(14,22,34,0)' : 'rgba(244,242,236,0)']]); c.fillRect(0, 0, W, H * 0.42); }
  if (P.bolt) lightning(m, c);
  if (m.drops.length) rain(m, c);
  if (m.flakes.length) snow(m, c);
  if (m.streams.length) wind(m, c);
  if (m.leaves.length) leaves(m, c);
  const v = m.sky && VEIL[wx];
  if (v) { const a = (k) => 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + k + ')'; c.fillStyle = lin(c, 0, 0, 0, H, [[0, a(0)], [0.2, a(v[3] * 0.35)], [0.4, a(v[3])], [1, a(v[3])]]); c.fillRect(0, 0, W, H); }
  c.restore();
}

/** 晴:光团(离屏)、慢慢转的光芒、一口一口呼吸的亮。非 sky 只留很淡的一团呼吸光。 */
function sun(m, c, sx, sy, gx, gy) {
  const W = m.W, t = m.t, breath = 0.5 + 0.5 * Math.sin(t * 0.6);
  if (m.sun) c.drawImage(m.sun, gx - SUN_PAD, gy - SUN_PAD);
  c.save(); c.globalCompositeOperation = 'lighter';
  const R = W * (0.3 + 0.05 * breath), g = c.createRadialGradient(sx, sy, 0, sx, sy, R), a = (m.sky ? 0.05 : 0.07) + (m.sky ? 0.11 : 0.08) * breath;
  g.addColorStop(0, 'rgba(255,250,235,' + a.toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,250,235,0)');
  c.fillStyle = g; c.fillRect(sx - R, sy - R, R * 2, R * 2);
  if (m.sky) {
    c.translate(sx, sy); c.rotate(t * 0.02); c.globalAlpha = 0.8 + 0.2 * breath;
    for (let k = 0; k < 10; k++) {
      const L = k % 2 ? 60 : 95;
      c.fillStyle = lin(c, 0, 0, L, 0, [[0, 'rgba(255,250,235,.055)'], [1, 'rgba(255,250,235,0)']]);
      c.beginPath(); c.moveTo(0, -14); c.quadraticCurveTo(L * 0.5, -2, L, 0); c.quadraticCurveTo(L * 0.5, 2, 0, 14); c.fill(); c.rotate(Math.PI / 5);
    }
  }
  c.restore();
}

/** 雷暴:远处云里闪一下(0.22s);打闪时整屏提亮(最多 .62),闪电主干 + 分叉只在亮着的时候画。 */
function lightning(m, c) {
  const W = m.W, H = m.H, k = m.k;
  if (m.glow > 0) { const g = c.createRadialGradient(m.glowX, H * 0.12, 0, m.glowX, H * 0.12, W * 0.7); g.addColorStop(0, 'rgba(170,185,255,' + m.glow.toFixed(3) + ')'); g.addColorStop(1, 'rgba(170,185,255,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H * 0.5); }
  if (!(k > 0)) return;
  c.fillStyle = 'rgba(205,214,255,' + (0.18 * k).toFixed(3) + ')'; c.fillRect(0, 0, W, H);   // 整屏只亮一层薄光(原 .62 整屏发白,字看不清)
  if (!m.bolt) return;
  const line = (pts, w, style) => { c.lineWidth = w; c.strokeStyle = style; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); };
  const white = 'rgba(255,255,255,' + k.toFixed(3) + ')';
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
  if (m.lite) {   // 低端机不用 shadowBlur:几笔由宽到窄的淡蓝当光晕
    [[18, 0.07], [10, 0.14]].forEach((s) => line(m.bolt, s[0], 'rgba(190,205,255,' + (s[1] * k).toFixed(3) + ')'));
    line(m.bolt, 4.2, white); m.forks.forEach((f) => line(f, 1.4, white));
  } else {
    c.shadowColor = 'rgba(190,205,255,1)'; c.shadowBlur = 34; line(m.bolt, 4.2, white);
    c.shadowBlur = 0; line(m.bolt, 1.8, white);
    c.shadowBlur = 18; m.forks.forEach((f) => line(f, 1.4, white));
  }
  c.restore();
}

/** 雨:远的短、细、淡,近的长、软;按景深分五档,一档一笔。近处的落到屏底溅两小撇。 */
function rain(m, c) {
  const P = m.P, H = m.H, slant = m.slant == null ? (m.wx === 'rain' ? 0.16 : 0.5) : m.slant, n = m.shown == null ? m.drops.length : m.shown, col = m.light ? '60,70,84' : '225,233,242';
  const stride = m.drops.length / n, bins = 5, per = Math.ceil(n / bins);
  c.lineCap = 'butt';
  for (let b = 0; b < bins; b++) {
    let z = 0, cnt = 0; c.beginPath();
    for (let i = b * per; i < Math.min(n, (b + 1) * per); i++) {
      const d = m.drops[Math.min(m.drops.length - 1, Math.floor(i * stride))], L = P.light ? 9 + d.z * 22 : 18 + d.z * 60;
      c.moveTo(d.x, d.y); c.lineTo(d.x + L * slant, d.y - L); z += d.z; cnt++;
    }
    if (!cnt) continue;
    z /= cnt;
    c.strokeStyle = 'rgba(' + col + ',' + (0.12 + z * 0.22).toFixed(3) + ')'; c.lineWidth = P.light ? 0.5 + z * 0.6 : 0.7 + z * 1.3; c.stroke();
  }
  if (!m.splashes.length) return;
  c.lineWidth = 0.8; c.beginPath();
  m.splashes.forEach((s) => { const a = (m.t - s.t0) / 0.22, w = 2 + a * 5 * s.z, h = (2 + 4 * s.z) * Math.sin(a * 3.14); c.moveTo(s.x - w, H - 1 - h); c.lineTo(s.x, H - 1); c.lineTo(s.x + w, H - 1 - h); });
  c.strokeStyle = 'rgba(' + col + ',.3)'; c.stroke();
}

/** 雪:远的小圆点;中、近两层是软的(贴离屏那一片),最近的几片最大最虚。 */
function snow(m, c) {
  const rgb = m.light ? '90,104,124' : '255,255,255';
  c.fillStyle = 'rgb(' + rgb + ')';
  m.flakes.forEach((f) => {
    const rad = f.z < 0.55 ? 1 + f.z * 2.4 : f.z < 0.9 ? 2.6 + (f.z - 0.55) * 9 : 6 + (f.z - 0.9) * 70;
    if (f.z > 0.55 && m.flake) { c.globalAlpha = f.z > 0.9 ? 0.55 : 0.8; c.drawImage(m.flake, f.x - rad, f.y - rad, rad * 2, rad * 2); return; }
    c.globalAlpha = f.z > 0.55 ? 0.3 : 0.55 + f.z * 0.4; c.beginPath(); c.arc(f.x, f.y, rad, 0, 6.29); c.fill();
  });
  c.globalAlpha = 1;
}

/** 风:几道很淡的长气流扫过去,上面漂着被太阳照亮的微尘 */
function wind(m, c) {
  const t = m.t, col = m.light ? '70,78,90' : '255,255,255', mote = m.light ? '120,100,60' : '255,252,236';
  c.lineWidth = 1.2;
  m.streams.forEach((s) => {
    const y = s.y + Math.sin(t * 0.8 + s.wob) * 6;
    c.strokeStyle = lin(c, s.x, 0, s.x + s.len, 0, [[0, 'rgba(' + col + ',0)'], [0.5, 'rgba(' + col + ',' + s.a.toFixed(3) + ')'], [1, 'rgba(' + col + ',0)']]);
    c.beginPath(); c.moveTo(s.x, y); c.bezierCurveTo(s.x + s.len * 0.3, y - 8, s.x + s.len * 0.6, y + 8, s.x + s.len, y - 2); c.stroke();
  });
  m.motes.forEach((p) => {
    const a = (0.25 + 0.45 * p.z) * (0.6 + 0.4 * Math.sin(t * 3 + p.ph));
    c.fillStyle = 'rgba(' + mote + ',' + a.toFixed(3) + ')'; c.beginPath(); c.arc(p.x, p.y, 0.6 + p.z * 1.2, 0, 6.29); c.fill();
  });
}

function leaves(m, c) {
  c.fillStyle = 'rgba(214,170,92,.75)';
  m.leaves.forEach((l) => {
    c.save(); c.translate(l.x, l.y); c.rotate(l.rot); c.scale(1, (Math.abs(Math.cos(l.rot * 0.7)) * 0.6 + 0.2) * 0.42);
    c.beginPath(); c.arc(0, 0, l.s, 0, 6.29); c.fill(); c.restore();
  });
}

/* ---------- 页面这一头(pages/play 的远景画布循环每帧调) ---------- */
function liteDevice() {
  const info = (typeof wx !== 'undefined' && wx.getDeviceInfo && wx.getDeviceInfo()) || {}, level = Number(info.benchmarkLevel);
  return level > 0 && level < 20;   // 与 play-look readLiteDevice 同口径
}
function off(page, L) {
  L.on = false;
  if (page.data.wfxOff) page.setData({ wfxOff: false });
  return false;
}
/**
 * 画这一帧的活天气;画了返回 true。返回 false = 这里不画(没设天气 / 减弱动态 / 圣诞自己的雪 / 离屏画布不可用),页面走原来的静帧 + wfx。
 * L = 页面上的一格状态({ w: 这场天气, on: 正在画, at: 上一帧时刻, top, gx, gy });skyWeather = 末世这一章的天气('' = 别的风格,读本章天气)。
 * 活着的时候把 data.wfxOff 置真:字下的 CSS 雨雪让位给画布。
 */
function frame(page, L, ctx, W, H, skyWeather, over) {
  const skyMode = !!skyWeather && !over;   // over:只借天气种类,不铺整张天(末世 1211)
  const d = page.data || {}, look = page._look;
  const w = d.reducedMotion || d.wfxKind === 'xmas' || L.dead || !look || look.legacy ? '' : String(skyWeather || page._chapterWeather() || '').toLowerCase();
  if (!WX[w]) return off(page, L);
  const key = [w, W, H, skyMode ? 1 : 0, page._lookKey].join('|');
  if (!L.w || L.w.key !== key) {
    L.w = null;
    if (typeof wx === 'undefined' || typeof wx.createOffscreenCanvas !== 'function') { L.dead = true; return off(page, L); }
    const C = LC.colorsFor(look), mk = (cw, ch) => wx.createOffscreenCanvas({ type: '2d', width: Math.max(1, Math.round(cw)), height: Math.max(1, Math.round(ch)) });
    try {
      L.w = create(w, W, H, { sky: skyMode, light: !skyMode && LC.luminance(C.bg) > LC.luminance(C.ink), lite: liteDevice(), offscreen: mk });
    } catch (_) {   // 旧基础库的离屏画布缺接口:记下原因,这一页改走静帧 + wfx,不再重试
      L.dead = true; console.warn('[weather-live] offscreen bake failed, fallback to still');
      return off(page, L);
    }
    L.w.key = key;
  }
  const m = L.w, now = Date.now(); if (now - (L.at || 0) > 500) resume(m);   // 被盖住 / 进后台回来:从停下的那一帧接着走
  const top = page._storyTop || 0, tilt = page._tiltCb && page._tiltRaw ? page._tiltRaw : null;
  L.gx = (L.gx || 0) + ((tilt ? clamp(+tilt.x || 0, -1, 1) : 0) - (L.gx || 0)) * 0.12; L.gy = (L.gy || 0) + ((tilt ? clamp(+tilt.y || 0, -1, 1) : 0) - (L.gy || 0)) * 0.12;
  step(m, now, { v: L.top == null ? 0 : clamp((top - L.top) / 2, -80, 80), gx: L.gx, gy: L.gy });
  L.top = top;
  draw(m, ctx);
  if (m.litAt) page._lookLightUp(m.litAt);
  if (!d.wfxOff) page.setData({ wfxOff: true });
  L.on = true; L.at = now;
  return true;
}

module.exports = { WX, VEIL, FRAME_MS, MAX_DPR, PULSE, counts, strobeK, create, bake, step, draw, pause, resume, frame };
