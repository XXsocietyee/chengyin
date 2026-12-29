// parity-20261207:阅读面背景,对照 HTML 原型 web/src/world/(world.js 的星尘、paper.js 的五种纸、weather.js 的五种天)。
// 原型里背景跟着阅读动:p = 读到本章的几成(0..1),v = 这一帧滚了多少(±80)。
//   星尘:相机往前飞,速度 60+|v|·40;读得越深镜头越往下(camY = -p·120)。活的星星画在透明画布上。
//   纸本:按配色烘一张纸(乌金笺金箔 / 牛皮纸短纤维 / 红格信笺 / 旧纸锈斑 / 宣纸长纤维)。两侧朱丝栏和行下朱线在 index.wxss。
//   末世:weather.js 的天。黄晴(太阳)、蓝雪、默认雷暴、红雨(WEATHER_OF.red = rain,不再是沙尘)、白雾。
//         天色渐变 + 右上太阳 + 上沿云银 + 本章照片随 p 上移(oy = -40 - p·40)。雨和雪不画在画布上(画布在开发者工具里会压住字),
//         交给字下面的 wfx,位置由 wxs/story-lines.wxs 在视图层每帧写。
// WEATHER-LIVE 1211:天气现在是活的 —— pages/playkit/utils/weather-live.js 在同一张远景画布上现画(云漂、雨雪、闪电、风、雾),
//         这里的静帧天 + 闪电 + wfx 雨雪只在它没载到、离屏画布不可用或减弱动态时用(WX / VEIL 两边同一份,单测钉住)。
// 静的一层 backdrop() 导成 JPEG 当 .chfull 背景;动的一层每帧 draw()。城市仍由 city-bg.js 的分时段静帧负责。不碰 DOM。
'use strict';
const LC = require('./look-colors.js');

/* ds-ok 原型 weather.js WX:晴 / 雪 / 雷暴 / 雨 / 雾。云银只在雪、雷暴、雨的上沿。 */
const WX = {
  clear: { sky: ['#2D5A9C', '#4E7DBC', '#A6C0E2'], cloud: null, sun: true },
  snow: { sky: ['#AFC4DF', '#7D93AF', '#5C7390'], cloud: ['#EEF3FA', '#C9D4E3', 0.34], snow: 1 },
  storm: { sky: ['#1A2233', '#10172A', '#090D18'], cloud: ['#4A5672', '#161D2E', 0.44], rain: 1, bolt: true },
  rain: { sky: ['#7C98B6', '#557290', '#3D566F'], cloud: ['#C3CFDC', '#7A8EA3', 0.3], rain: 0.32, light: true },
  fog: { sky: ['#BDB9AE', '#C1C5C4', '#7B8784'], cloud: null, haze: true },
};
const VEIL = { clear: [13, 31, 66, 0.34], snow: [13, 23, 41, 0.42], storm: [4, 6, 14, 0.22], rain: [14, 26, 40, 0.3], fog: [240, 242, 240, 0.6] };   // 雾:阅读纱 .34 → .6(1211 业主:白字 / 深字在雾上对比不够,正文 ≥ 4.5:1)
/* 原型 weather.js 把红从沙尘改成雨。配色就是天气:黄晴、蓝雪、默认雷暴、红雨、白雾。 */
const WEATHER_OF = { YELLOW: 'clear', BLUE: 'snow', DEFAULT: 'storm', RED: 'rain', WHITE: 'fog' };
/* 原型 paper.js PAPER。牛皮纸纤维原型是 3000 根,这里烘一次最多 1600,仍是最密、最短的一种。 */
const PAPER = {
  DEFAULT: { base: [28, 26, 24], light: false, cloud: 0.035, grain: 3, fibN: 240, fibL: [6, 26], fibA: [0.05, 0.10], fibC: [86, 74, 58], fibW: [120, 108, 86], gold: 70 },
  BLUE: { base: [210, 178, 134], light: true, cloud: 0.03, grain: 2.5, fibN: 1600, fibL: [2, 10], fibA: [0.10, 0.20], fibC: [140, 104, 64], fibW: [236, 212, 176], speck: 90 },
  RED: { base: [242, 234, 216], light: true, cloud: 0.025, grain: 1.6, fibN: 700, fibL: [8, 34], fibA: [0.07, 0.14], fibC: [190, 174, 144], fibW: [255, 252, 244] },
  YELLOW: { base: [228, 208, 166], light: true, cloud: 0.045, grain: 2, fibN: 900, fibL: [4, 18], fibA: [0.08, 0.15], fibC: [170, 140, 96], fibW: [244, 232, 204], fox: true },
  WHITE: { base: [244, 240, 230], light: true, cloud: 0.055, grain: 1.2, fibN: 800, fibL: [24, 96], fibA: [0.06, 0.12], fibC: [180, 170, 150], fibW: [255, 255, 255], xuan: true },
};

function rng(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function rgbOf(hex) { const n = parseInt(String(hex || '#0A0A0A').replace('#', ''), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const rgba = (c, a) => 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';
function mixRgb(a, b, t) { return a.map((v, i) => Math.round(v + (b[i] - v) * t)); }

/** 这一外观由本模块画吗(星尘含圣诞 / 纸本 / 末世) */
function handles(look) {
  if (!look || look.legacy || !look.style) return false;
  const st = String(look.style).toUpperCase();
  return st === 'STARDUST' || st === 'PAPER' || st === 'SURVIVAL';
}
/* motion-depth 1/4:手机倾 1 个单位时,烘好的背景层挪多少 px(原型 GR 系数)。星尘 = 星云跟相机 camX·0.05 / camY·0.05
 * (world.js:105-106,camX = GR.x·150、camY = GR.y·100);末世 = 玻璃后的景 GR·-28 / -22(world.js:138);纸 -4 / -4(paper.js:95)。 */
const DEPTH = { stardust: [-7.5, -5], survival: [-28, -22], paper: [-4, -4], xmas: [-3, 0] };
function famOf(look) {
  const st = String(look.style).toUpperCase(), pal = String(look.palette || 'DEFAULT').toUpperCase();
  return st === 'PAPER' ? 'paper' : st === 'SURVIVAL' ? 'survival' : pal === 'XMAS' ? 'xmas' : 'stardust';
}
function depthOf(look) { return handles(look) ? DEPTH[famOf(look)] : [0, 0]; }
/* 作者设的天气(theme-look WEATHERS,主题级或每章)→ 字后漂浮物;晴 / 雾不撒粒子(雾是 index.wxss 的 .look-wx--fog 薄雾) */
const WX_PARTICLES = { SNOW: 'snow', RAIN: 'rain', STORM: 'pour', CLEAR: '', FOG: '' };
/** 字后面那层漂浮物。星尘 = 14 颗星;圣诞 = 26 片雪;末世雪 / 雨 / 雷暴的雨丝也在这层,不画到会压住字的画布上。
 *  weather = 这一章实际的天气(theme-look chapterLook):proto-1208 theme 车道起任何风格设了天气都按天气撒(星尘晴天仍是星)。 */
function particlesFor(look, weather) {
  if (!look || look.legacy || !look.style) return '';
  const st = String(look.style).toUpperCase(), pal = String(look.palette || '').toUpperCase(), w = String(weather || '').toUpperCase();
  if (st === 'STARDUST' && pal === 'XMAS') return 'xmas';
  if (w && w in WX_PARTICLES) return WX_PARTICLES[w] || (st === 'STARDUST' && w === 'CLEAR' ? 'star' : '');
  if (!handles(look)) return '';
  if (st === 'STARDUST') return 'star';
  if (st !== 'SURVIVAL') return '';
  const wx = WEATHER_OF[pal] || 'storm';
  if (wx === 'snow') return 'snow';
  if (wx === 'rain') return 'rain';
  if (wx === 'storm') return 'pour';
  return '';
}

function offscreen(w, h) { return wx.createOffscreenCanvas({ type: '2d', width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }); }

/** look, W, H(画布 CSS 尺寸), o = { img: 本章照片 URL, canvas: 用来 createImage 的画布节点 } */
function create(look, W, H, o) {
  const pal = String(look.palette || 'DEFAULT').toUpperCase();
  const fam = famOf(look);
  const col = LC.colorsFor(look);
  const sheet = PAPER[pal] || PAPER.WHITE;
  const w = { fam, pal, W, H, p: 0, v: 0, t: 0, z: 0, last: 0, r: rng(7), tx: 0, ty: 0, gx: 0, gy: 0,
    C: { bg: rgbOf(col.bg), ink: rgbOf(col.ink), acc: rgbOf(col.a), light: LC.luminance(col.bg) > LC.luminance(col.ink) },
    weather: (o && o.weather && WX[String(o.weather).toLowerCase()]) ? String(o.weather).toLowerCase() : (WEATHER_OF[pal] || 'storm') };   // 末世:本章设了天气用本章的天色
  if (fam === 'paper') w.C.bg = sheet.base;
  init(w); if (!o || !o.colorsOnly) prep(w);
  return w;
}

function init(w) {
  const r = w.r;
  if (w.fam === 'stardust') {
    w.stars = Array.from({ length: 220 }, () => ({ x: (r() - 0.5) * 3200, y: (r() - 0.5) * 3200, z: r() * 3000, b: Math.pow(r(), 3), tw: r() * 6.28, warm: r() < 0.08 }));
    w.shoot = null; w.nextShoot = 5;
  } else if (w.fam === 'survival') {
    w.flashAt = 4 + r() * 4; w.flashT = -9; w.bolt = null;
  }
}

function prep(w) {
  try {
    if (w.fam === 'stardust') w.neb = nebula(w);
    else if (w.fam === 'paper') w.bgc = paperCanvas(w);
    else if (w.fam === 'survival') w.glass = glassCanvas(w);
  } catch (e) { /* 离屏画布不可用:各层退回纯色 */ }
}

function nebula(w) {
  const W = w.W, H = w.H, C = w.C, r = rng(3);
  const c = offscreen(W * 1.4, H * 1.4), x = c.getContext('2d');
  const base = C.light ? [60, 66, 80] : [150, 160, 190];
  x.globalCompositeOperation = C.light ? 'multiply' : 'lighter';
  for (let i = 0; i < 40; i++) {
    const px = c.width * (0.2 + r() * 0.6 + Math.sin(i) * 0.12), py = c.height * (0.15 + r() * 0.7), rad = c.width * (0.08 + r() * 0.3), al = 0.02 + r() * 0.03;
    const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, rgba(i % 5 ? base : C.acc, al)); g.addColorStop(1, rgba(base, 0)); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
  }
  x.globalCompositeOperation = 'source-over';
  return c;
}

function paperCanvas(w) {
  const W = Math.max(1, Math.round(w.W)), H = Math.max(1, Math.round(w.H)), P = PAPER[w.pal] || PAPER.WHITE, r = rng(11);
  const c = offscreen(W, H), x = c.getContext('2d');
  const area = Math.max(0.35, Math.min(1.4, (W * H) / (390 * 844)));
  x.fillStyle = 'rgb(' + P.base.join(',') + ')'; x.fillRect(0, 0, W, H);
  const nCloud = Math.round(16 + P.cloud * 220);
  for (let i = 0; i < nCloud; i++) {
    const px = r() * W, py = r() * H, rad = 40 + r() * 150, d = (r() - 0.5) * P.cloud * 2.2;
    const g = x.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, d > 0 ? 'rgba(255,255,255,' + d.toFixed(3) + ')' : 'rgba(40,28,16,' + (-d).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  const fibs = Math.round(Math.min(P.fibN, 1600) * area);
  for (let i = 0; i < fibs; i++) {
    const px = r() * W, py = r() * H, L = P.fibL[0] + Math.pow(r(), 1.6) * (P.fibL[1] - P.fibL[0]), a0 = r() * 6.28, bend = (r() - 0.5) * (P.xuan ? 0.5 : 0.7);
    const al = P.fibA[0] + r() * (P.fibA[1] - P.fibA[0]), col = r() < 0.55 ? P.fibC : P.fibW;
    x.strokeStyle = 'rgba(' + col.join(',') + ',' + al.toFixed(3) + ')';
    x.lineWidth = 0.5 + r() * (P.xuan ? 0.5 : 0.6);
    x.beginPath(); x.moveTo(px, py);
    x.quadraticCurveTo(px + Math.cos(a0 + bend) * L * 0.5, py + Math.sin(a0 + bend) * L * 0.5, px + Math.cos(a0) * L, py + Math.sin(a0) * L);
    x.stroke();
  }
  if (P.speck) for (let i = 0, n = Math.round(P.speck * area); i < n; i++) {
    x.fillStyle = 'rgba(78,52,26,' + (0.12 + r() * 0.2).toFixed(3) + ')';
    const s = 0.4 + r() * 0.9; x.fillRect(r() * W, r() * H, s, s * (0.5 + r()));
  }
  if (P.fox) {
    [[0, 1], [W, -1]].forEach(([x0, s]) => {
      const g = x.createLinearGradient(x0, 0, x0 + s * 34, 0);
      g.addColorStop(0, 'rgba(150,104,48,.20)'); g.addColorStop(0.45, 'rgba(160,114,56,.07)'); g.addColorStop(1, 'rgba(160,114,56,0)');
      x.fillStyle = g; x.fillRect(Math.min(x0, x0 + s * 34), 0, 34, H);
    });
    for (let i = 0, n = Math.round(46 * area); i < n; i++) {
      const side = r() < 0.5, dist = Math.pow(r(), 1.8) * 26, px = side ? dist : W - dist, py = r() * H, rad = 1.2 + Math.pow(r(), 3) * 10;
      const g = x.createRadialGradient(px, py, 0, px, py, rad);
      g.addColorStop(0, 'rgba(146,92,40,' + (0.10 + r() * 0.14).toFixed(3) + ')'); g.addColorStop(0.55, 'rgba(156,104,48,.05)'); g.addColorStop(1, 'rgba(156,104,48,0)');
      x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
  }
  if (P.gold) for (let i = 0, n = Math.round(P.gold * area); i < n; i++) {
    const px = r() * W, py = r() * H, s = 0.5 + Math.pow(r(), 5) * 4.5;
    x.fillStyle = 'rgba(' + ((206 + r() * 30) | 0) + ',' + ((164 + r() * 30) | 0) + ',' + ((80 + r() * 30) | 0) + ',' + (0.35 + r() * 0.45).toFixed(2) + ')';
    x.beginPath();
    const k = 3 + ((r() * 3) | 0);
    for (let j = 0; j < k; j++) {
      const a = j / k * 6.28 + r(), rr = s * (0.4 + r() * 0.8);
      const X = px + Math.cos(a) * rr, Y = py + Math.sin(a) * rr;
      if (j) x.lineTo(X, Y); else x.moveTo(X, Y);
    }
    x.closePath(); x.fill();
  }
  try {
    const id = x.getImageData(0, 0, W, H), d = id.data;
    for (let i = 0; i < d.length; i += 16) { const n = (r() - 0.5) * P.grain; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    x.putImageData(id, 0, 0);
  } catch (e) { /* 旧基础库取不到像素:只少一层纸齿 */ }
  const v = x.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.85);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, P.light ? 'rgba(90,60,20,.12)' : 'rgba(0,0,0,.28)');
  x.fillStyle = v; x.fillRect(0, 0, W, H);
  return c;
}

function glassCanvas(w) {
  const W = Math.max(1, Math.round(w.W)), H = Math.max(1, Math.round(w.H)), r = rng(3);
  const c = offscreen(W, H), x = c.getContext('2d');
  // 细颗粒:每 3 点一格,左上 2×2 淡白、右下 1 点淡黑。以前一格画两个小方块,整屏七万多次画布调用,手机上脚本要停好几秒;直接写像素,结果逐点一样
  const id = x.createImageData(W, H), d = id.data, dot = (X, Y, v, al) => { if (X >= W || Y >= H) return; const i = (Y * W + X) * 4; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = Math.round(al * 255); };
  for (let yy = 0; yy < H; yy += 3) for (let xx = 0; xx < W; xx += 3) {
    const n = r(), al = 0.02 + n * 0.035;
    dot(xx, yy, 255, al); dot(xx + 1, yy, 255, al); dot(xx, yy + 1, 255, al); dot(xx + 1, yy + 1, 255, al); dot(xx + 2, yy + 2, 0, 0.015 + n * 0.02);
  }
  x.putImageData(id, 0, 0);
  const fr = x.createRadialGradient(W / 2, H * 0.45, H * 0.18, W / 2, H * 0.45, H * 0.78);
  fr.addColorStop(0, 'rgba(235,242,245,0)'); fr.addColorStop(1, 'rgba(235,242,245,.22)'); x.fillStyle = fr; x.fillRect(0, 0, W, H);
  const sp = x.createLinearGradient(0, 0, W, H);
  sp.addColorStop(0, 'rgba(255,255,255,.10)'); sp.addColorStop(0.35, 'rgba(255,255,255,0)'); sp.addColorStop(0.7, 'rgba(255,255,255,0)'); sp.addColorStop(1, 'rgba(255,255,255,.06)');
  x.fillStyle = sp; x.fillRect(0, 0, W, H);
  return c;
}

/** 原型 World.set:p 读到几成,v 滚动速度(px/帧,夹在 ±80) */
function set(w, p, v) { w.p = clamp(p || 0, 0, 1); w.v = clamp(v || 0, -80, 80); }
/** 陀螺仪目标(-1..1,原型 TILT);draw() 每帧往它插 0.06 成 gx / gy(原型 GR) */
function tilt(w, x, y) { w.tx = clamp(+x || 0, -1, 1); w.ty = clamp(+y || 0, -1, 1); }

/** 静的一层:画在 c(W×H)上,调用方随后导出成图片做背景。圣诞不烘(返回 false)。 */
function backdrop(w, c) {
  const W = w.W, H = w.H, C = w.C;
  c.save();
  if (w.fam === 'stardust') {
    c.fillStyle = rgba(C.bg, 1); c.fillRect(0, 0, W, H);
    if (w.neb) { c.globalAlpha = 0.9; c.translate(W / 2, H / 2); c.drawImage(w.neb, -W * 0.7, -H * 0.7, W * 1.4, H * 1.4); }
  } else if (w.fam === 'paper') paper(w, c);
  else if (w.fam === 'xmas') { c.restore(); return false; }
  else paintSky(w, c);
  c.restore();
}

/** 动的一层(透明底):每帧 clearRect 之后调。雪和雨不在这里画。 */
function draw(w, c, now, reduced) {
  const t = now / 1000, dt = w.last ? Math.min(0.05, t - w.last) : 0.016; w.last = t; w.t = t; w.dt = reduced ? 0 : dt;
  if (reduced) { w.gx = 0; w.gy = 0; } else { w.gx += (w.tx - w.gx) * 0.06; w.gy += (w.ty - w.gy) * 0.06; }
  c.save();
  if (w.fam === 'stardust') stardust(w, c, true); else if (w.fam === 'survival') flashOnly(w, c);
  c.restore();
  w.v *= 0.9;
}

function stardust(w, c, live) {
  const W = w.W, H = w.H, t = w.t, C = w.C, dt = w.dt;
  if (!live) { c.fillStyle = rgba(C.bg, 1); c.fillRect(0, 0, W, H); }
  const speed = 60 + Math.abs(w.v) * 40;
  w.z += speed * dt; const camX = (w.gx || 0) * 150, camY = (w.gy || 0) * 100 - w.p * 120, F = 300;   // 手机倾 = 镜头四下看(原型 world.js:105)
  if (w.neb && !live) { c.save(); c.globalAlpha = 0.9; c.translate(W / 2, H / 2 - camY * 0.05); c.rotate(t * 0.004); c.drawImage(w.neb, -W * 0.7, -H * 0.7, W * 1.4, H * 1.4); c.restore(); }
  const star = C.light ? [30, 34, 48] : [235, 240, 255], warm = C.light ? [80, 60, 30] : [255, 228, 196];
  for (const s of w.stars) {
    let z = (s.z - w.z) % 3000; if (z < 0) z += 3000; z += 1;
    const x = (s.x - camX) / z * F + W / 2, y = (s.y - camY) / z * F + H / 2; if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
    const near = 1 - z / 3000, size = 0.35 + near * near * 3.2 + s.b * 1.1, a = clamp(0.18 + near * 1.2, 0, 1) * (0.6 + 0.4 * Math.sin(t * 1.3 + s.tw)) * (0.6 + s.b * 0.4);
    c.fillStyle = rgba(s.warm ? warm : star, a.toFixed(2));
    c.beginPath(); c.arc(x, y, size > 1.6 ? Math.min(size, 2.4) * 0.55 : size, 0, 6.29); c.fill();
  }
  if (!w.dt) return;
  if (w.t0 == null) w.t0 = t;
  const el = t - w.t0;
  if (!w.shoot && el > w.nextShoot) { w.shoot = { x: W * (0.3 + Math.random() * 0.7), y: H * Math.random() * 0.45, t0: t }; w.nextShoot = el + 8 + Math.random() * 10; }
  if (w.shoot) { const s = w.shoot, k = (t - s.t0) / 1.1; if (k > 1 || k < 0) w.shoot = null; else { const x = s.x - k * 260, y = s.y + k * 130, g = c.createLinearGradient(x, y, x + 120, y - 60); g.addColorStop(0, rgba(star, 0.85 * (1 - k))); g.addColorStop(1, rgba(star, 0)); c.strokeStyle = g; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 120, y - 60); c.stroke(); } }
}

function paper(w, c) {
  const W = w.W, H = w.H;
  c.fillStyle = rgba(w.C.bg, 1); c.fillRect(0, 0, W, H);
  if (w.bgc) c.drawImage(w.bgc, 0, 0, W, H);
  c.fillStyle = 'rgba(0,0,0,.05)'; c.fillRect(W - 6, 0, 6, H);
}

/** 天:渐变、本章照片(随阅读上移)、晴天的太阳、雾的霾、上沿云银、阅读纱、一层薄玻璃。雨雪不在这张静帧里。 */
function paintSky(w, c) {
  const W = w.W, H = w.H, wx = w.weather, P = WX[wx] || WX.storm;
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, P.sky[0]); g.addColorStop(0.5, P.sky[1]); g.addColorStop(1, P.sky[2]);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // proto-1208(lead r2:末世是一片平的深灰):原型 weather.js 的 d_survival 只有天色渐变、云、雨雪,不叠本章照片(那是被它替换掉的 world.js 旧版)
  if (P.sun) paintSun(c, W, H);
  if (P.haze) paintHaze(c, W, H);
  if (P.cloud) paintClouds(c, W, H, P.cloud);
  const hg = c.createLinearGradient(0, 0, 0, H * 0.42), dark = wx !== 'fog';
  hg.addColorStop(0, dark ? 'rgba(14,22,34,.16)' : 'rgba(244,242,236,.2)');
  hg.addColorStop(1, dark ? 'rgba(14,22,34,0)' : 'rgba(244,242,236,0)');
  c.fillStyle = hg; c.fillRect(0, 0, W, H * 0.42);
  const veil = VEIL[wx];
  if (veil) {
    const vg = c.createLinearGradient(0, 0, 0, H);
    const v = (a) => 'rgba(' + veil[0] + ',' + veil[1] + ',' + veil[2] + ',' + a + ')';
    vg.addColorStop(0, v(0)); vg.addColorStop(0.2, v(veil[3] * 0.35)); vg.addColorStop(0.4, v(veil[3])); vg.addColorStop(1, v(veil[3]));
    c.fillStyle = vg; c.fillRect(0, 0, W, H);
  }
  if (w.glass) { c.save(); c.globalAlpha = 0.4; c.drawImage(w.glass, 0, 0, W, H); c.restore(); }
}

function paintSun(c, W, H) {
  const sx = W * 0.84, sy = H * 0.075;
  const g = c.createRadialGradient(sx, sy, 0, sx, sy, W * 0.75);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.07, 'rgba(255,253,246,.95)'); g.addColorStop(0.16, 'rgba(236,242,255,.5)'); g.addColorStop(0.45, 'rgba(200,220,255,.14)'); g.addColorStop(1, 'rgba(200,220,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.save(); c.translate(sx, sy);
  for (let k = 0; k < 8; k++) {
    const L = k % 2 ? 60 : 95, rg = c.createLinearGradient(0, 0, L, 0);
    rg.addColorStop(0, 'rgba(255,250,235,.055)'); rg.addColorStop(1, 'rgba(255,250,235,0)');
    c.fillStyle = rg; c.beginPath(); c.moveTo(0, -14); c.quadraticCurveTo(L * 0.5, -2, L, 0); c.quadraticCurveTo(L * 0.5, 2, 0, 14); c.fill();
    c.rotate(Math.PI / 4);
  }
  c.restore();
  const R0 = W * 0.58, hg = c.createRadialGradient(sx, sy, R0 * 0.86, sx, sy, R0 * 1.06);
  hg.addColorStop(0, 'rgba(120,170,255,0)'); hg.addColorStop(0.55, 'rgba(170,230,200,.09)'); hg.addColorStop(0.72, 'rgba(255,230,170,.11)'); hg.addColorStop(1, 'rgba(255,190,160,0)');
  c.fillStyle = hg; c.fillRect(0, 0, W, H);
}

function paintHaze(c, W, H) {
  const sx = W * 0.55, sy = H * 0.16, g = c.createRadialGradient(sx, sy, 0, sx, sy, W * 0.5);
  g.addColorStop(0, 'rgba(253,247,221,.9)'); g.addColorStop(0.35, 'rgba(253,247,221,.35)'); g.addColorStop(1, 'rgba(253,247,221,0)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  const r = rng(77);
  for (let i = 0; i < 40; i++) {
    const px = r() * W, py = r() * H, rad = 50 + r() * 140, d = r() < 0.5;
    const hg = c.createRadialGradient(px, py, 0, px, py, rad);
    hg.addColorStop(0, d ? 'rgba(120,124,116,.10)' : 'rgba(240,236,222,.12)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = hg; c.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
}

function paintClouds(c, W, H, cloud) {
  const top = rgbOf(cloud[0]), base = rgbOf(cloud[1]), ch = H * cloud[2] + 48, r = rng(11);
  for (let i = 0; i < 90; i++) {
    const px = r() * W, py = Math.pow(r(), 1.6) * ch + 8, rad = 22 + r() * 70 * (1 - py / (ch + 1) * 0.5);
    const col = mixRgb(top, base, Math.min(1, py / (ch + 1) * 1.25));
    const g = c.createRadialGradient(px, py - rad * 0.3, rad * 0.1, px, py, rad);
    g.addColorStop(0, 'rgba(' + col.join(',') + ',' + (0.16 + r() * 0.14).toFixed(2) + ')');
    g.addColorStop(1, 'rgba(' + col.join(',') + ',0)');
    c.fillStyle = g; c.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
}

/** 雷暴:整屏亮一下,再画一道短闪电。litAt 给页面把字也照亮。雨本身在字下的 wfx。 */
function flashOnly(w, c) {
  if (w.weather !== 'storm' || !w.dt) return;
  const t = w.t; if (w.tb == null) w.tb = t;
  if (t - w.tb > w.flashAt) {
    w.flashT = t; w.flashAt = t - w.tb + 14 + Math.random() * 12; w.litAt = Date.now();
    const rnd = Math.random; let x = w.W * (0.2 + rnd() * 0.6), y = 0; w.bolt = [[x, y]];
    while (y < w.H * 0.72) { y += 18 + rnd() * 30; x += (rnd() - 0.5) * 46; w.bolt.push([x, y]); }
  }
  const fl = t - w.flashT;
  if (fl < 0.55) {
    const k = fl < 0.06 ? 1 : fl < 0.12 ? 0.25 : fl < 0.2 ? 0.85 : 0.7 * (1 - fl / 0.55);
    c.fillStyle = 'rgba(205,214,255,' + (0.42 * k).toFixed(3) + ')'; c.fillRect(0, 0, w.W, w.H);
    if (w.bolt && fl < 0.22) {
      c.save(); c.strokeStyle = 'rgba(255,255,255,' + k.toFixed(3) + ')'; c.lineWidth = 2; c.beginPath();
      w.bolt.forEach((pt, i) => (i ? c.lineTo(pt[0], pt[1]) : c.moveTo(pt[0], pt[1]))); c.stroke(); c.restore();
    }
  }
}


/** 字后的雪 / 星 / 雨丝。雨的 d 是丝的长度(px),雪和星的 d 是直径。 */
function dotsFor(kind) {
  const spec = { xmas: 26, star: 14, snow: 40, rain: 36, pour: 48 }[kind];
  if (!spec) return [];
  const r = rng(13), out = [], light = kind === 'rain';
  for (let i = 0; i < spec; i++) {
    const z = kind === 'snow' ? Math.pow(r(), 1.8) : 0.2 + r() * 0.8;
    let d, o;
    if (kind === 'rain' || kind === 'pour') { d = +((light ? 9 : 18) + z * (light ? 22 : 42)).toFixed(1); o = +(0.12 + z * 0.22).toFixed(2); }
    else if (kind === 'star') { d = +((0.7 + z * 1.9) * 2).toFixed(1); o = +(0.35 + z * 0.5).toFixed(2); }
    else { const rad = z < 0.55 ? 0.6 + z * 1.5 : 1.4 + z * 2.4; d = +(rad * 2).toFixed(1); o = +(0.22 + z * 0.38).toFixed(2); }
    const x = +(r() * 100).toFixed(2);
    out.push({ i, x, y: +(r() * 100).toFixed(2), d, o, z: +z.toFixed(3) });
  }
  return out;
}

/** BUG-17:离屏层缩到 0(原生位图不等 GC) */
function free(w) { if (w) ['neb', 'bgc', 'glass'].forEach((k) => { const c = w[k]; if (c) { try { c.width = c.height = 0; } catch (e) { /* 已释放 */ } w[k] = null; } }); }

module.exports = { free, handles, particlesFor, dotsFor, create, set, tilt, depthOf, DEPTH, draw, backdrop, WEATHER_OF, WX, PAPER };
