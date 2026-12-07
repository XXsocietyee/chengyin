// parity-20261207:阅读面背景,1:1 移植自 HTML 原型 web/src/world/world.js 的 World(星尘 / 纸本 / 末世三种外观)。
// 原型里背景跟着阅读动:p = 读到本章的几成(0..1),v = 滚动速度(±80)。
//   星尘:三维星盒里相机往前飞,滚得越快飞得越快;读得越深镜头越往下(camY = -p·120);远处一团星云慢转;偶尔一颗流星。
//   纸本:一张纸(底色 + 40 团明暗 + 1400 根纤维 + 噪点 + 暗角),静止。
//   末世:玻璃后面是本章照片(随阅读下移 p·40),盖本天气的光色与「阅读垫」,再下这天的天气(晴:光斑 + 飞叶;雪;雷暴:斜雨 + 闪电;雾:雾团),
//         最上面一层玻璃纹理(原型 GL 玻璃的 2D 近似:细点阵 + 磨砂边 + 斜高光;小程序不用 WebGL)。
// ⚠️ 画布在开发者工具里压在正文之上(同层渲染的层级不可靠),所以拆两半:静的(底色 / 星云 / 纸 / 照片 + 天光 + 玻璃)
//    用 backdrop() 画一次、导成 JPEG 当 .chfull 的背景图;动的(星星 / 流星 / 雪 / 雨 / 闪电 / 飞叶 / 雾团)每帧画在透明画布上。
// 城市(CYBER)仍由 look-city 静帧负责;老主题(legacy)不走这里。不 setData、不碰 DOM;页面每帧调 draw。
'use strict';
const LC = require('./look-colors.js');

const SKY = { clear: ['#2D5A9C', '#4E7DBC', '#A6C0E2'], snow: ['#AFC4DF', '#7D93AF', '#5C7390'], storm: ['#1A2233', '#10172A', '#090D18'], fog: ['#BDB9AE', '#C1C5C4', '#7B8784'] }; /* ds-ok 原型 weather.js WX 天色 */
const PAPER_BASE = { DEFAULT: [28, 26, 24], BLUE: [210, 178, 134], RED: [242, 234, 216], YELLOW: [228, 208, 166], WHITE: [244, 240, 230] }; /* 原型 paper.js PAPER.base */
const WEATHER_OF = { YELLOW: 'clear', BLUE: 'snow', DEFAULT: 'storm', RED: 'storm', WHITE: 'fog' };

function rng(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function rgbOf(hex) { const n = parseInt(String(hex || '#0A0A0A').replace('#', ''), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const rgba = (c, a) => 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';

/** 这一外观由本模块画吗(星尘非圣诞 / 纸本 / 末世) */
function handles(look) {
  if (!look || look.legacy || !look.style) return false;
  const st = String(look.style).toUpperCase(), pal = String(look.palette || '').toUpperCase();
  return st === 'STARDUST' || st === 'PAPER' || st === 'SURVIVAL';
}
/** 字后面那层漂浮物(utils/wxs/story-lines.wxs 用 view 画,压在正文之下):星尘 = 原型 fx.js 14 颗;圣诞 = 26 片静雪;末世雪天 = 雪 */
function particlesFor(look) {
  if (!handles(look)) return '';
  const st = String(look.style).toUpperCase(), pal = String(look.palette || '').toUpperCase();
  if (st === 'STARDUST') return pal === 'XMAS' ? 'xmas' : 'star';
  if (st === 'SURVIVAL' && WEATHER_OF[pal] === 'snow') return 'snow';
  return '';
}

function offscreen(w, h) { return wx.createOffscreenCanvas({ type: '2d', width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }); }

/** look, W, H(画布 CSS 尺寸), o = { img: 本章照片 URL, canvas: 用来 createImage 的画布节点 } */
function create(look, W, H, o) {
  const st = String(look.style).toUpperCase(), pal = String(look.palette || 'DEFAULT').toUpperCase();
  const fam = st === 'PAPER' ? 'paper' : st === 'SURVIVAL' ? 'survival' : pal === 'XMAS' ? 'xmas' : 'stardust';
  const col = LC.colorsFor(look);
  const w = { fam, W, H, p: 0, v: 0, t: 0, z: 0, last: 0, r: rng(7),
    C: { bg: rgbOf(col.bg), ink: rgbOf(col.ink), acc: rgbOf(col.a), light: LC.luminance(col.bg) > LC.luminance(col.ink) },
    weather: WEATHER_OF[pal] || 'storm' };
  // parity2:纸本的纸色按原型 paper.js PAPER[pal].base(乌金笺 / 牛皮纸 / 红格信笺 / 旧纸 / 宣纸),不是外观底色
  if (fam === 'paper' && PAPER_BASE[pal]) w.C.bg = PAPER_BASE[pal];
  init(w); prep(w);
  if (fam === 'survival' && o && o.img && o.canvas && o.canvas.createImage) {
    const img = o.canvas.createImage();
    img.onload = () => { w.img = img; if (w.onImg) w.onImg(); };
    img.src = o.img;
  }
  return w;
}

function init(w) {
  const r = w.r, W = w.W, H = w.H;
  if (w.fam === 'stardust') {
    w.stars = Array.from({ length: 220 }, () => ({ x: (r() - 0.5) * 3200, y: (r() - 0.5) * 3200, z: r() * 3000, b: Math.pow(r(), 3), tw: r() * 6.28, warm: r() < 0.08 }));
    w.shoot = null; w.nextShoot = 5;
  } else if (w.fam === 'survival') {
    w.rain = Array.from({ length: 220 }, () => ({ x: r() * W * 1.4, y: r() * H, l: 14 + r() * 28, s: 14 + r() * 12, z: 0.3 + r() * 0.7 }));
    w.fog = Array.from({ length: 8 }, () => ({ x: r() * W, y: H * (0.2 + r() * 0.7), r: 160 + r() * 240, v: 0.1 + r() * 0.25 }));
    w.flashAt = 3 + r() * 4; w.flashT = -9;
    const r2 = rng(31);
    w.leaves = Array.from({ length: 26 }, () => ({ x: r2() * W, y: r2() * H, s: 6 + r2() * 13, v: 90 + r2() * 160, ph: r2() * 6.28, rot: r2() * 6.28 }));
    w.flakes = Array.from({ length: 220 }, () => ({ x: r2() * W, y: r2() * H, z: r2(), ph: r2() * 6.28 }));
  }
}

function prep(w) {
  const W = w.W, H = w.H, C = w.C, r = rng(3);
  try {
    if (w.fam === 'stardust') {
      const c = offscreen(W * 1.4, H * 1.4), x = c.getContext('2d');
      const base = C.light ? [60, 66, 80] : [150, 160, 190];
      x.globalCompositeOperation = C.light ? 'multiply' : 'lighter';
      for (let i = 0; i < 40; i++) {
        const px = c.width * (0.2 + r() * 0.6 + Math.sin(i) * 0.12), py = c.height * (0.15 + r() * 0.7), rad = c.width * (0.08 + r() * 0.3), al = 0.02 + r() * 0.03;
        const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, rgba(i % 5 ? base : C.acc, al)); g.addColorStop(1, rgba(base, 0)); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
      }
      x.globalCompositeOperation = 'source-over'; w.neb = c;
    } else if (w.fam === 'paper') {
      const c = offscreen(W, H), x = c.getContext('2d');
      x.fillStyle = rgba(C.bg, 1); x.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) { const px = r() * W, py = r() * H, rad = 60 + r() * 180, g = x.createRadialGradient(px, py, 0, px, py, rad), d = (r() - 0.5) * 0.07; g.addColorStop(0, d > 0 ? 'rgba(255,255,255,' + d + ')' : 'rgba(60,40,20,' + (-d) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
      for (let i = 0; i < 1400; i++) { const a = r() * 6.28, l = 3 + r() * 14, px = r() * W, py = r() * H; x.strokeStyle = r() < 0.5 ? 'rgba(' + (C.light ? '90,70,40' : '255,255,255') + ',' + (0.05 + r() * 0.06) + ')' : 'rgba(0,0,0,' + (0.03 + r() * 0.04) + ')'; x.lineWidth = 0.5 + r() * 0.5; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * l * 0.5 + r() * 2, py + Math.sin(a) * l * 0.5, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
      try { const id = x.getImageData(0, 0, W, H), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; } x.putImageData(id, 0, 0); } catch (e) { /* 旧基础库取不到像素:只少一层噪点 */ }
      const v = x.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.8); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, C.light ? 'rgba(90,60,20,.2)' : 'rgba(0,0,0,.4)'); x.fillStyle = v; x.fillRect(0, 0, W, H);
      w.bgc = c;
    } else {
      const c = offscreen(W, H), x = c.getContext('2d');
      for (let yy = 0; yy < H; yy += 3) for (let xx = 0; xx < W; xx += 3) { const n = r(); x.fillStyle = 'rgba(255,255,255,' + (0.02 + n * 0.035) + ')'; x.fillRect(xx, yy, 2, 2); x.fillStyle = 'rgba(0,0,0,' + (0.015 + n * 0.02) + ')'; x.fillRect(xx + 2, yy + 2, 1, 1); }
      const fr = x.createRadialGradient(W / 2, H * 0.45, H * 0.18, W / 2, H * 0.45, H * 0.78); fr.addColorStop(0, 'rgba(235,242,245,0)'); fr.addColorStop(1, 'rgba(235,242,245,.22)'); x.fillStyle = fr; x.fillRect(0, 0, W, H);
      const sp = x.createLinearGradient(0, 0, W, H); sp.addColorStop(0, 'rgba(255,255,255,.10)'); sp.addColorStop(0.35, 'rgba(255,255,255,0)'); sp.addColorStop(0.7, 'rgba(255,255,255,0)'); sp.addColorStop(1, 'rgba(255,255,255,.06)'); x.fillStyle = sp; x.fillRect(0, 0, W, H);
      w.glass = c;
    }
  } catch (e) { /* 离屏画布不可用:各层退回纯色 */ }
}

/** 原型 World.set:p 读到几成,v 滚动速度(px/帧,夹在 ±80) */
function set(w, p, v) { w.p = clamp(p || 0, 0, 1); w.v = clamp(v || 0, -80, 80); }

/** 静的一层:画在 c(W×H)上,调用方随后导出成图片做背景 */
function backdrop(w, c) {
  const W = w.W, H = w.H, C = w.C;
  c.save();
  if (w.fam === 'stardust') {
    c.fillStyle = rgba(C.bg, 1); c.fillRect(0, 0, W, H);
    if (w.neb) { c.globalAlpha = 0.9; c.translate(W / 2, H / 2); c.drawImage(w.neb, -W * 0.7, -H * 0.7, W * 1.4, H * 1.4); }
  } else if (w.fam === 'paper') paper(w, c);
  else if (w.fam === 'xmas') { c.restore(); return false; }
  else {
    const wx = w.weather;
    c.fillStyle = '#20262a'; c.fillRect(0, 0, W, H);   /* ds-ok 原型玻璃后的底 */
    if (w.img) cover(c, w.img, W + 60, H + 80, 1.05, -30, -40);
    c.fillStyle = { clear: 'rgba(255,214,150,.14)', snow: 'rgba(160,185,215,.22)', storm: 'rgba(3,6,18,.82)', fog: 'rgba(210,218,222,.42)' }[wx]; c.fillRect(0, 0, W, H);
    c.fillStyle = { clear: 'rgba(18,12,4,.4)', snow: 'rgba(12,22,40,.48)', fog: 'rgba(236,240,243,.46)' }[wx] || 'rgba(0,0,0,0)'; c.fillRect(0, 0, W, H);
    if (wx === 'clear') { const g = c.createRadialGradient(W * 0.82, H * 0.08, 0, W * 0.82, H * 0.08, W * 0.9); g.addColorStop(0, 'rgba(255,240,200,.55)'); g.addColorStop(1, 'rgba(255,240,200,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    // 原型 GL 玻璃的磨砂 + 阅读纱(frost / veil):整片蒙上本天气的天色,照片只隐约透出来
    const sky = SKY[wx] || SKY.storm, sg = c.createLinearGradient(0, 0, 0, H); sg.addColorStop(0, sky[0]); sg.addColorStop(0.5, sky[1]); sg.addColorStop(1, sky[2]);
    c.globalAlpha = 0.78; c.fillStyle = sg; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
    if (w.glass) c.drawImage(w.glass, 0, 0, W, H);
  }
  c.restore();
}

/** 动的一层(透明底):每帧 clearRect 之后调 */
function draw(w, c, now, reduced) {
  const t = now / 1000, dt = w.last ? Math.min(0.05, t - w.last) : 0.016; w.last = t; w.t = t; w.dt = reduced ? 0 : dt;
  c.save();
  // 画布压在字上(开发者工具):只画星星这种针尖小点;雪 / 雨 / 飞叶 / 雾团不再画在这里(owner 12-07「雪挡字」),
  // 雪改由 story-lines.wxs 在正文之下画;末世只留打闪的一下亮
  if (w.fam === 'stardust') stardust(w, c, true); else if (w.fam === 'survival') flashOnly(w, c);
  c.restore();
  w.v *= 0.9;
}

function stardust(w, c, live) {
  const W = w.W, H = w.H, t = w.t, C = w.C, dt = w.dt;
  if (!live) { c.fillStyle = rgba(C.bg, 1); c.fillRect(0, 0, W, H); }
  const speed = 60 + Math.abs(w.v) * 40;
  w.z += speed * dt; const camX = 0, camY = -w.p * 120, F = 300;
  if (w.neb && !live) { c.save(); c.globalAlpha = 0.9; c.translate(W / 2 - camX * 0.05, H / 2 - camY * 0.05); c.rotate(t * 0.004); c.drawImage(w.neb, -W * 0.7, -H * 0.7, W * 1.4, H * 1.4); c.restore(); }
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

function flashOnly(w, c) {
  if (w.weather !== 'storm' || !w.dt) return;
  const t = w.t; if (w.tb == null) w.tb = t;
  if (t - w.tb > w.flashAt) { w.flashT = t; w.flashAt = t - w.tb + 3 + Math.random() * 5; }
  const fl = t - w.flashT;
  if (fl < 0.55) { const k = fl < 0.06 ? 1 : fl < 0.12 ? 0.25 : fl < 0.2 ? 0.85 : 0.7 * (1 - fl / 0.55); c.fillStyle = 'rgba(200,214,255,' + (0.22 * k).toFixed(3) + ')'; c.fillRect(0, 0, w.W, w.H); }
}

function cover(c, img, W, H, s, ox, oy) { const k = Math.max(W / img.width, H / img.height) * (s || 1); const iw = img.width * k, ih = img.height * k; c.drawImage(img, (W - iw) / 2 + (ox || 0), (H - ih) / 2 + (oy || 0), iw, ih); }

function survival(w, c) {
  const W = w.W, H = w.H, t = w.t, wx = w.weather, dt = w.dt;
  if (wx === 'clear') {
    for (let i = 0; i < 5; i++) { const x = (i * 97 + t * 40) % (W + 200) - 100, y = H * (0.15 + (i * 0.17) % 0.7); const g2 = c.createRadialGradient(x, y, 0, x, y, 90); g2.addColorStop(0, 'rgba(255,236,190,' + (0.08 + 0.06 * Math.sin(t * 2 + i)) + ')'); g2.addColorStop(1, 'rgba(255,236,190,0)'); c.fillStyle = g2; c.fillRect(x - 90, y - 90, 180, 180); }
    c.fillStyle = 'rgba(46,58,30,.92)';
    w.leaves.forEach((l) => { l.x += l.v * dt; l.y += Math.sin(t * 3 + l.ph) * 40 * dt + 18 * dt; l.rot += dt * 6; if (l.x > W + 20) { l.x = -20; l.y = Math.random() * H; } if (l.y > H + 10) l.y = -10;
      c.save(); c.translate(l.x, l.y); c.rotate(l.rot); c.scale(1, Math.abs(Math.cos(l.rot * 0.7)) * 0.6 + 0.2); c.beginPath(); c.ellipse(0, 0, l.s, l.s * 0.45, 0, 0, 6.29); c.fill(); c.restore(); });
  }
  if (wx === 'snow') w.flakes.forEach((f) => { f.y += (14 + f.z * 50) * dt; f.x += Math.sin(t * 0.8 + f.ph) * 14 * dt * (0.4 + f.z); if (f.y > H + 6) { f.y = -6; f.x = Math.random() * W; }
    c.fillStyle = 'rgba(255,255,255,' + (0.35 + f.z * 0.55) + ')'; c.beginPath(); c.arc(f.x, f.y, 0.6 + f.z * 2.6, 0, 6.29)   /* 原型近处大片画在玻璃那层(字后);这里画布在字上,只留远处的小片 */; c.fill(); });
  if (wx === 'storm') {
    if (w.tb == null) w.tb = t;
    if (dt && t - w.tb > w.flashAt) { w.flashT = t; w.flashAt = t - w.tb + 3 + Math.random() * 5; const r = Math.random; let x = W * (0.2 + r() * 0.6), y = 0; w.bolt = [[x, y]]; while (y < H * 0.7) { y += 18 + r() * 30; x += (r() - 0.5) * 46; w.bolt.push([x, y]); } }
    const fl = t - w.flashT;
    if (fl < 0.55) { const k = fl < 0.06 ? 1 : fl < 0.12 ? 0.25 : fl < 0.2 ? 0.85 : 0.7 * (1 - fl / 0.55); c.fillStyle = 'rgba(200,214,255,' + 0.5 * k + ')'; c.fillRect(0, 0, W, H);
      if (w.bolt && fl < 0.25) { c.save(); c.strokeStyle = 'rgba(240,245,255,' + k + ')'; c.shadowColor = 'rgba(180,200,255,1)'; c.shadowBlur = 24; c.lineWidth = 2.2; c.beginPath(); w.bolt.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); c.restore(); } }
    w.rain.forEach((d) => { d.y += d.s * d.z * 90 * dt; d.x -= d.s * 0.4 * d.z * 90 * dt; if (d.y > H + 20) { d.y = -30; d.x = Math.random() * W * 1.4; }
      c.strokeStyle = 'rgba(200,215,235,' + (0.14 + d.z * 0.22) + ')'; c.lineWidth = d.z * 1.3; c.beginPath(); c.moveTo(d.x, d.y); c.lineTo(d.x + d.l * 0.4, d.y - d.l * d.z * 1.3); c.stroke(); });
  }
  if (wx === 'fog') w.fog.forEach((f) => { f.x += f.v * 60 * dt; if (f.x - f.r > W) f.x = -f.r; const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r); g.addColorStop(0, 'rgba(220,228,232,.35)'); g.addColorStop(1, 'rgba(220,228,232,0)'); c.fillStyle = g; c.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2); });
}

/** 字后静止的雪 / 星点(原型 fx.js 的数量与大小:圣诞 26 片 0.6~2.1px、星尘 14 颗 0.7~2.6px、末世雪 40 片);固定种子,每次一样 */
function dotsFor(kind) {
  const N = { xmas: 26, star: 14, snow: 40 }[kind] || 0, r = rng(13), out = [];
  for (let i = 0; i < N; i++) { const z = 0.2 + r() * 0.8, rad = kind === 'star' ? 0.7 + z * 1.9 : 0.6 + z * 1.5; out.push({ i, x: +(r() * 100).toFixed(2), y: +(r() * 100).toFixed(2), d: +(rad * 2).toFixed(1), o: +(kind === 'star' ? 0.35 + z * 0.5 : 0.22 + z * 0.38).toFixed(2) }); }
  return out;
}

module.exports = { handles, particlesFor, dotsFor, create, set, draw, backdrop, WEATHER_OF };
