'use strict';
/* 每种外观一道章节门(xfer-20261207,原型 web/src/world/gates.js / paper.js / xmasgame.js xmFlipUp)。
 * 这里只放纯函数(选哪道门、点阵坐标、中文章序、印章 / 雾 / 毛笔字的画法),画布循环仍在 index.js;
 * 全是 canvas 2d 或 transform,不加 @keyframes,不动布局。
 *   星尘  → pyramid:真 CSS 3D 三棱锥,面 = 章节图;第一章升起,之后每章转一面(utils/wxs/gate-prism.wxs)
 *   城市  → board:  站牌式 5×7 大点阵章节号,暗格也画出来
 *   纸本  → brush:  「第N章」毛笔竖写(每字 620ms、间隔 520ms),再按上一方白文石印(原型 paper.js 覆盖了 gates.js 的折信)
 *   末世  → fog:    一层本天气的天色,章节号像闪电一样被写出,然后雾散一半
 *   圣诞  → knit:   只在第一章:整块毛衣针织面从底边翻起(原型 xmFlipUp)、标题卡 +「出发」,翻走以后接星尘三棱锥(原型 xmStart → chapterGate);之后各章直接是三棱锥
 *   老主题 / 没配外观 → dots:原来的圆点章节号 */

/** look = { style, palette, legacy }。四档外观各走自己的门,不掉回圆点;没配 style / 老主题才是 dots。圣诞仍是针织翻面,不改成逐行织。 */
function variantFor(look) {
  if (!look || look.legacy) return 'dots';
  const st = String(look.style || '').trim().toUpperCase(), pal = String(look.palette || '').trim().toUpperCase();
  if (st === 'STARDUST') return pal === 'XMAS' ? 'knit' : 'pyramid';
  if (st === 'CYBER') return 'board';
  if (st === 'PAPER') return 'brush';
  if (st === 'SURVIVAL') return 'fog';
  return 'dots';
}

const CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
/** 1 → 一,10 → 十,12 → 十二,20 → 二十,35 → 三十五(章序最多两位) */
function chineseNo(n) {
  n = Math.max(0, Math.floor(Number(n) || 0));
  if (n < 10) return CN[n];
  if (n < 20) return '十' + (n % 10 ? CN[n % 10] : '');
  if (n < 100) return CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : '');
  return String(n);
}

/* 站牌点阵:真 5×7 字面,大格子(原型 gateDots,cell 21 / 390 宽稿) */
const FONT = { 0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111',
  3: '11111000100010000010000011000101110', 4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110',
  6: '00110010001000011110100011000101110', 7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110',
  9: '01110100011000101111000010001001100' };
/** text = '03' 之类;返回 { on:[{x,y}], ghost:[{x,y}], cell }(390 宽稿坐标,以 cx / cy 为中心,s = 屏宽 / 390) */
function boardPoints(text, cx, cy, s) {
  const txt = String(text || '').replace(/\D/g, '').padStart(2, '0').slice(-2);
  const cell = 21 * (s || 1), gw = 5 * cell, gap = cell, tw = txt.length * gw + (txt.length - 1) * gap;
  const x0 = cx - tw / 2 + cell / 2, y0 = cy - 7 * cell / 2 + cell / 2, on = [], ghost = [];
  Array.from(txt).forEach((d, k) => {
    const bits = FONT[d];
    for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) {
      const p = { x: x0 + k * (gw + gap) + q * cell, y: y0 + r * cell, k: (k * 5 + q) };
      (bits[r * 5 + q] === '1' ? on : ghost).push(p);
    }
  });
  return { on, ghost, cell };
}

/** 石印:红色印泥方块、白文刻字(destination-out 挖掉)、内框、不匀的着墨与一角磨损(原型 paper.js sealCanvas)。画在 (x,y) 起 size 见方。 */
function drawSeal(g, text, size, rnd) {
  const s = size, r = rnd || Math.random, pad = s * 0.06;
  g.save();
  g.fillStyle = 'rgb(186,38,30)';
  g.beginPath();
  for (let k = 0; k < 40; k++) {
    const t = k / 40, side = Math.floor(t * 4), u = (t * 4) % 1, j = (r() - 0.5) * s * 0.025;
    const pts = [[pad + u * (s - 2 * pad), pad + j], [s - pad + j, pad + u * (s - 2 * pad)], [s - pad - u * (s - 2 * pad), s - pad + j], [pad + j, s - pad - u * (s - 2 * pad)]][side];
    if (k) g.lineTo(pts[0], pts[1]); else g.moveTo(pts[0], pts[1]);
  }
  g.closePath(); g.fill();
  const chars = Array.from(String(text || '城印')).slice(0, 4);
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.strokeStyle = '#000';   /* ds-ok 挖字遮罩,不上屏 */
  const cols = chars.length > 2 ? 2 : 1, rows = Math.ceil(chars.length / cols), cw = (s - pad * 4) / cols, rh = (s - pad * 4) / rows;
  g.font = '900 ' + Math.round(Math.min(cw, rh) * 0.92) + 'px "STKaiti","Kaiti SC","KaiTi","Songti SC",serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  chars.forEach((ch, i) => { const col = cols - 1 - Math.floor(i / rows), row = i % rows; g.fillText(ch, pad * 2 + cw * (col + 0.5), pad * 2 + rh * (row + 0.5) + 2); });
  g.lineWidth = s * 0.025; g.strokeRect(pad * 1.9, pad * 1.9, s - pad * 3.8, s - pad * 3.8);
  for (let i = 0; i < 120; i++) { const rr = Math.pow(r(), 3) * s * 0.02; g.beginPath(); g.arc(r() * s, r() * s, rr, 0, 6.29); g.fill(); }
  g.restore();
}

/** 雾门的天色:取外观底色,上浅下深三段(原型 gateFog 的 sky 三段)。返回 ['rgb()',...] */
function fogSky(bgHex) {
  const n = parseInt(String(bgHex || '#10172A').replace('#', ''), 16) || 0;
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const mix = (k) => 'rgb(' + c.map((v) => Math.max(0, Math.min(255, Math.round(v * k + (k > 1 ? 18 : 0))))).join(',') + ')';
  return [mix(1.35), mix(1), mix(0.6)];
}

/* 原型 weather.js WX[WEATHER_OF[palette]].sky:末世雾门的天色按配色取对应天气(黄=晴 蓝=雪 默认=暴雨 白=雾;红 = 雨,weather.js:11 WEATHER_OF.red = 'rain') */
const WX_SKY = { clear: ['#2D5A9C', '#4E7DBC', '#A6C0E2'], snow: ['#AFC4DF', '#7D93AF', '#5C7390'], storm: ['#1A2233', '#10172A', '#090D18'], rain: ['#7C98B6', '#557290', '#3D566F'], fog: ['#BDB9AE', '#C1C5C4', '#7B8784'] }; /* ds-ok 原型天色 */
const WEATHER_OF = { YELLOW: 'clear', BLUE: 'snow', DEFAULT: 'storm', RED: 'rain', WHITE: 'fog' };
function fogSkyFor(look, bgHex) {
  const pal = String((look && look.palette) || '').toUpperCase();
  return WX_SKY[WEATHER_OF[pal] || 'storm'].slice();   /* 原型 gateFog:查不到天气就用暴雨天色,不再拿外观底色推 */
}

/** 毛笔逐字:第 i 个字从 at(i) 起写,每字 per 毫秒;返回 0..1 的写出比例。reduced = 全部写好。 */
function brushProgress(i, elapsed, per, start, reduced) {
  if (reduced) return 1;
  const t = (elapsed - start - i * per) / per;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

/* 圣诞开场的两张针织图(原型 xmas.js knitFabric 导出;仓库根 assets/xfer-20261208/gates/,清单 docs/handoff/xfer-20261208-oss-manifest-gates.json) */
const KNIT_BASE = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261208/gates/';
const KNIT = { fabric: KNIT_BASE + 'xmas-knit-fabric.jpg', band: KNIT_BASE + 'xmas-knit-band.jpg', up: 1100, go: 400, hold: 2600, holdReduced: 2400, away: 520 };
/** 圣诞开场标题卡:主题名按「 · 」拆,第一段是大字,其余是小字(原型:'圣诞颂歌' / 城市 · 路线) */
function knitTitle(topicName, fallback) {
  const parts = String(topicName || '').split(/\s*·\s*/).filter(Boolean);
  return { title: parts[0] || String(fallback || ''), sub: parts.slice(1).join(' · ') };
}
/* 原型的震动是 navigator.vibrate 的节拍([震, 停, 震 …] 毫秒);微信只有 vibrateShort 三档,这里按同样的间隔连发:
 * ≤10ms → light,≤18ms → medium,更长 → heavy。返回 [{ at, type }] */
function pulses(pattern) {
  const list = Array.isArray(pattern) ? pattern : [pattern], out = []; let at = 0;
  list.forEach((ms, i) => { if (i % 2 === 0) out.push({ at, type: ms <= 10 ? 'light' : ms <= 18 ? 'medium' : 'heavy' }); at += Number(ms) || 0; });
  return out;
}
/** 按节拍震;减动效或不支持震动时不震。返回定时器 id(组件卸载时可清) */
function buzz(pattern, reduced) {
  if (reduced || typeof wx === 'undefined' || typeof wx.vibrateShort !== 'function') return [];
  const fire = (type) => { try { const r = wx.vibrateShort({ type, fail() {} }); if (r && typeof r.catch === 'function') r.catch(() => {}); } catch (e) { /* 不支持震动 */ } };
  return pulses(pattern).map((p) => (p.at ? setTimeout(() => fire(p.type), p.at) : (fire(p.type), 0)));
}
const HAPTIC = { flag: [10, 50, 10, 50, 30], dissolve: [8, 30, 8], seal: [6, 30, 14], cardLand: [10, 40, 20], cardSnap: [6], cardFlip: [8], pokeLots: [8, 40, 8], pokeAway: [6, 30, 6, 30, 6], press: [6] };   /* 原型 map3d.js:85 / finale.js:20,66,68 / paper.js:115 / pet3d.js:227-231 */
/** 通关屏的底(原型 finale 的 World 画布):末世 = 这一档天气的天色三段;其余外观用自己的底色 / 纸纹(样式里) */
function finaleBackdrop(look) {
  if (variantFor(look) !== 'fog') return '';
  const sky = fogSkyFor(look, '');
  return 'background:linear-gradient(180deg,' + sky[0] + ',' + sky[1] + ' 50%,' + sky[2] + ');';
}
/** 「第N章」几个字(原型 '第' + chapterNo(ci) + '章') */
function brushChars(n) { return Array.from('第' + chineseNo(Math.max(1, n || 1)) + '章'); }
/** 纸本门的时刻(原型 paper.js gatePaper):第 i 字 300 + i·520 起写、写 620;印 300 + 字数·520 + 200 按下;章首 +900 */
function brushTimes(count) { const end = 300 + count * 520; return { start: 300, per: 520, write: 620, seal: end + 200, caption: end + 900 }; }
/** 白文石印的排字(原型 sealCanvas):最多四字;三字以上两列,自右向左、每列自上而下。返回 { n, cols:[[右列...],[左列...]] } */
function sealLayout(text) {
  const chars = Array.from(String(text || '城印')).slice(0, 4), cols = chars.length > 2 ? 2 : 1, rows = Math.ceil(chars.length / cols), out = [];
  for (let c = 0; c < cols; c++) out.push(chars.slice(c * rows, c * rows + rows));
  return { n: chars.length, cols: out };
}
/** 站牌亮点的起飞(原型 gateDots):从落点下方 260-460px、左右 ±30px 起,延迟 = 随机 0-350ms + (位 × 5 + 列) × 30ms */
function boardScatter(p, rnd) { const r = rnd || Math.random; return { dx: Math.round((r() - 0.5) * 60), dy: Math.round(260 + r() * 200), d: Math.round(r() * 350 + p.k * 30) }; }
/** 雾门的时刻:500 起写(原型每帧 14 点,一位数 ≈ 450ms 写完)→ 再 500 整层淡到 .5(1.6s)→ 再 400 章首 */
const FOG = { write: 500, wrote: 950, clear: 1450, caption: 1850 };

/** 章首文字浮上的时刻(ms,原型每道门的 cap.classList.add('on')):
 *  三棱锥第一章升起 1100、之后转一面 380+260;站牌点阵 1700+30;纸本盖印后(字数·520+1200);雾散开后 400;圣诞针织翻起 1100 */
function captionAt(variant, n) {
  if (variant === 'pyramid') return n > 1 ? 640 : 1100;
  if (variant === 'brush') return brushTimes(brushChars(n).length).caption;
  return { board: 1730, fog: FOG.caption, knit: 1100 }[variant] || 1100;
}

/* ---------- 星尘:真 CSS 3D 三棱锥(xfer-gates,原型 prism.js pyramid(250, {tiltX:-10}) + gates.js gatePyramid) ----------
 * 面 i 的 3D 变换写死在 WXML 行内(rotateY(i·120) translateZ(r) rotateX(tilt)),转动交给 utils/wxs/gate-prism.wxs。
 * 三面 = [上一章, 这一章, 下一章] 各落在 (k mod 3) 号面;这里拿到的是 [上一章, 这一章, 主题封面](chapter-flip-data 的 faces),
 * 下一章那面用主题封面(数据里没有下一章照片)。 */
function prismGeom(S) {
  const a = 250 * (S || 1), Hh = a * 1.02, r = a / (2 * Math.sqrt(3)), s = Math.hypot(Hh, r), tilt = Math.atan(r / Hh) * 180 / Math.PI;
  return { a, Hh, r, s, tilt };
}
function prismLayout(faces, ci, S) {
  const g = prismGeom(S), list = Array.isArray(faces) ? faces : [], src = (f) => (f && f.cover) || '';
  const slot = ['', '', ''];
  slot[((ci - 1) % 3 + 3) % 3] = src(list[0]);
  slot[ci % 3] = src(list[1]);
  slot[(ci + 1) % 3] = src(list[2]) || src(list[1]);
  const px = (v) => v.toFixed(2) + 'px';
  return {
    rise: ci === 0,
    style: 'width:' + px(g.a) + ';height:' + px(g.Hh) + ';',
    faces: slot.map((img, i) => ({ i, img,
      style: 'width:' + px(g.a) + ';height:' + px(g.s) + ';left:' + px(-g.a / 2) + ';top:' + px(-g.s) + ';transform:rotateY(' + (i * 120) + 'deg) translateZ(' + px(g.r) + ') rotateX(' + g.tilt.toFixed(3) + 'deg);' })),
  };
}
/** 第一章:正对第 0 面、整体升起,不转;之后每章 380ms 后从上一章那面转一面到这一章(650ms,原型 easeInOutCubic) */
function prismMotion(ci, S, rm) {
  const g = prismGeom(S), first = ci === 0;
  return { on: true, from: first ? 0 : (ci - 1) % 3, to: ci % 3, delay: first ? 0 : 380, ms: first ? 0 : 650, h: Number(g.Hh.toFixed(2)), x: -10, rm: !!rm };
}

/* 星尘门的尘:150 粒被引力吸进锥心,成形后(ms)引力降到 .12 慢慢绕,再 6 秒停画(原型 gateDust,rng(5) 固定种子) */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function dustField(W, H, ms, t0) {
  const S = (W || 390) / 390, cx = (W || 390) / 2, cy = (H || 844) * 0.4, r = rng(5);
  const P = Array.from({ length: 150 }, () => { const a = r() * 6.283, d = (160 + r() * 340) * S, v = (40 + r() * 50) * S;
    return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.8, vx: -Math.sin(a) * v, vy: Math.cos(a) * v, s: (1 + r() * 1.8) * S, a: 0.45 + r() * 0.5, in: false }; });
  return { P, cx, cy, S, ms, t0, last: t0 };
}
/** 画一帧;过了 ms + 6000 返回 false(不再画) */
function drawDust(ctx, f, now) {
  const dt = Math.min(0.05, Math.max(0, (now - f.last) / 1000)), t = now - f.t0, pull = t < f.ms ? 1 : 0.12, G3 = 160000 * f.S * f.S * f.S;
  f.last = now;
  for (const p of f.P) {
    const dx = f.cx - p.x, dy = f.cy - p.y, d = Math.hypot(dx, dy) + 20 * f.S, g = G3 * pull / (d * d);
    p.vx += dx / d * g * dt; p.vy += dy / d * g * dt; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt;
    if (d < 46 * f.S && t < f.ms) p.in = true;
    const al = p.in ? Math.max(0, p.a - 0.04) : p.a; if (p.in) p.a = al;
    if (al <= 0) continue;
    ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(255,248,232,' + al.toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.283); ctx.fill();
  }
  return t < f.ms + 6000;
}

module.exports = { pulses, buzz, HAPTIC, finaleBackdrop, KNIT, knitTitle, brushChars, brushTimes, sealLayout, boardScatter, FOG, captionAt, variantFor, chineseNo, boardPoints, drawSeal, fogSky, fogSkyFor, brushProgress, FONT, prismGeom, prismLayout, prismMotion, dustField, drawDust };
