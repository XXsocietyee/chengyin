'use strict';
// 路线静止图：大地图传 project 时沿用演出站位，缺坐标或太挤时用示意图。底和分完点那张（route-fly）是同一份画法（run-map/land-*.js），只画一次，没有循环，不碰页面和组件。
//   drawRoute(ctx, { w, h, dpr, look, pal, project, stops: [{ name, lat, lng, state: 'done' | 'next' | 'todo' }], bg, pad, make }) → { spots: [{ i, x, y, r }] }
//   ctx   二维画布，离屏、在屏都行；大小由叫的人先设好（w×dpr、h×dpr），这里不改
//   bg    可选，已经解好的场景远景（星尘、城市才垫，压暗）；没有就用这一套的底色
//   pad   { top: 88, bottom: 160 }；make(宽, 高) 离屏画布，不给就用 wx.createOffscreenCanvas
//   spots 每一站的圆心和能点的半径，css 像素；h 不小于 need(站数, w) 时半径不小于 22，再矮就挤
const LANDS = { stardust: () => require('../components/run-map/land-stardust.js'), paper: () => require('../components/run-map/land-paper.js'), survival: () => require('../components/run-map/land-survival.js'), cyber: () => require('../components/run-map/land-cyber.js') };
const way = require('../components/run-map/way.js');
const { CONF } = require('../components/run-map/film.js');
const { hash } = require('../components/run-map/board.js');
const { colorsFor } = require('./look-colors.js');
const { has, fold, dimOf } = require('./far.js');
const { MAX_SIDE } = require('../../../utils/canvas-scale.js');
const SIDE = 40, GAP = 56, COL = 56, TALL = 118, SINK = 6;   // 两边留多少；上下、左右两站至少隔多少；站少的时候最多拉多开；一排里高低错开多少
const PAD = { top: 88, bottom: 160 };
const FONT = { paper: '"Songti SC","STSong",serif', '': '"PingFang SC",-apple-system,sans-serif' };

/** 一排放几站：能一站一排就一站一排，摆不下再多放 */
function grid(n, w, room) {
  const most = Math.max(1, Math.floor((w - SIDE * 2) / COL) + 1);
  let c = 1; while (c < most && (Math.ceil(n / c) - 1) * GAP > room) c += 1;
  return { c, rows: Math.ceil(n / c) };
}
/** n 站在 w 宽里最矮要多高 */
const need = (n, w, pad) => { const p = Object.assign({}, PAD, pad), most = Math.max(1, Math.floor((w - SIDE * 2) / COL) + 1); return p.top + p.bottom + (Math.ceil(n / most) - 1) * GAP; };

/** 每一站在哪：从下往上走。一站一排时左右弯着走，一排几站时来回折 */
function place(n, w, h, pad) {
  const p = Object.assign({}, PAD, pad), room = Math.max(0, h - p.top - p.bottom), { c, rows } = grid(n, w, room), step = rows > 1 ? Math.min(TALL, room / (rows - 1)) : 0, low = p.top + room / 2 + step * (rows - 1) / 2;
  return { c, step, at: Array.from({ length: n }, (_, i) => {
    if (c === 1) return { x: w / 2 + (n > 1 ? Math.sin(i * 1.9 + 0.6) * w * 0.2 : 0), y: low - i * step };
    const row = Math.floor(i / c), k = i % c, col = row % 2 ? c - 1 - k : k;
    return { x: SIDE + (w - SIDE * 2) * col / (c - 1), y: low - row * step + (k % 2 ? -SINK : SINK) * (rows > 1 ? 0.5 : 1) };
  }) };
}
/** 复用结局演出的投影。至少两处不同位置才按坐标摆；缺失点由 meters 插值。 */
function layout(stops, w, h, pad, project) {
  if (!project) return place(stops.length, w, h, pad);
  const p = Object.assign({}, PAD, pad), coords = stops.map((s) => ({ lat: Number(s.lat), lng: Number(s.lng) }));
  const valid = coords.filter(way.located);
  if (valid.some((q) => q.lat !== valid[0].lat || q.lng !== valid[0].lng)) {
    const at = way.place(way.meters(coords), w, h, { l: SIDE, r: w - SIDE, t: p.top, b: h - p.bottom });
    let step = h;
    for (let i = 1; i < at.length; i++) for (let j = 0; j < i; j++) {
      const dy = Math.abs(at[i].y - at[j].y);
      if (Math.hypot(at[i].x - at[j].x, dy) < 44.2) return place(stops.length, w, h, pad); // 热区直径 44，给坐标取整留余量
      step = Math.min(step, dy);
    }
    return { at, c: 1, step };
  }
  return place(stops.length, w, h, pad);
}
/** 站和站之间连成圆滑的一条，回每一小点和它属于第几段 */
function curve(at) {
  const out = [], q = (i) => at[Math.max(0, Math.min(at.length - 1, i))];
  for (let i = 0; i < at.length - 1; i++) { const a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2), m = Math.max(6, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / 5)), T = 0.3;
    for (let j = i ? 1 : 0; j <= m; j++) { const t = j / m, u = 1 - t, x1 = b.x + (c.x - a.x) * T / 2, y1 = b.y + (c.y - a.y) * T / 2, x2 = c.x - (d.x - b.x) * T / 2, y2 = c.y - (d.y - b.y) * T / 2;
      out.push({ x: u * u * u * b.x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * c.x, y: u * u * u * b.y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * c.y, s: i }); } }
  return out.length ? out : [{ x: at[0].x, y: at[0].y, s: 0 }];
}
const trace = (x, p) => { x.beginPath(); p.forEach((q, i) => (i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y))); };
const disc = (x, r) => { x.beginPath(); x.arc(0, 0, r, 0, 7); };

/* 城市的倒影：接缝那一小截和上面对得上，往下换成左右错开、拉长、压暗、糊一点的那张（同 run-map/gl.js） */
function wet(x, w, h, { far, W, H, put, make }) {
  const flip = (g) => { g.translate(0, h); g.scale(1, -1); }, dark = x.createLinearGradient(0, h, 0, h * 1.4); [[0, 0], [0.5, 0.28], [1, 0.55]].forEach(([at, a]) => dark.addColorStop(at, `rgba(0,0,0,${a})`));
  x.save(); x.translate(0, h); x.beginPath(); x.rect(0, 0, w, h); x.clip();
  if (!make) { flip(x); put(x); } else {
    const low = make(56, 40), near = make(Math.ceil(w), Math.ceil(h * 0.2)), l = low.getContext('2d'), n = near.getContext('2d'), fade = n.createLinearGradient(0, 0, 0, near.height);
    l.drawImage(far, 0, 0, low.width, low.height); x.imageSmoothingQuality = 'high'; x.save(); x.translate(0, H * 1.35); x.scale(1, -1.35);
    for (const s of [0, 1]) { x.save(); x.translate((w - W) / 2 + W * 0.2, 0); if (s) x.scale(-1, 1); x.drawImage(low, 0, 0, W, H); x.restore(); } x.restore();   // 左边露出来的那一条接一截翻过来的
    n.save(); flip(n); put(n); n.restore(); fade.addColorStop(0, '#000000'); fade.addColorStop(1, 'rgba(0,0,0,0)'); n.globalCompositeOperation = 'destination-in'; n.fillStyle = fade; n.fillRect(0, 0, near.width, near.height);   /* ds-ok 只取 alpha */
    x.drawImage(near, 0, 0); low.width = low.height = near.width = near.height = 0;
  }
  x.restore(); x.fillStyle = dark; x.fillRect(0, h, w, h);
}
/* 底：远景（星尘图底下那截地平线裁掉；城市下半是倒影）或这一套的底色，再盖上没走过的路 */
function ground(x, o, look, pts, at) {
  const { w, h, bg } = o, Q = CONF[look], far = has(look) && bg && bg.width ? bg : null, C = Q.tint;
  x.fillStyle = far ? '#000000' : `rgb(${C.bg.join(',')})`; x.fillRect(0, 0, w, h);   /* ds-ok 画布里的底色 */
  const make = o.make || (typeof wx !== 'undefined' && wx.createOffscreenCanvas ? (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height }) : null);
  if (far) { const two = fold(look), hh = two ? h / 2 : h, k = Math.max(w / far.width, hh * (two ? 1 : 1.18) / far.height), W = far.width * k, H = far.height * k, put = (g) => { g.save(); g.beginPath(); g.rect(0, 0, w, hh); g.clip(); g.drawImage(far, (w - W) / 2, two ? hh - H : 0, W, H); g.restore(); };
    put(x); if (two) wet(x, w, hh, { far, W, H, put, make });
    x.fillStyle = `rgba(0,0,0,${dimOf(look, o.pal)})`; x.fillRect(0, 0, w, h); }
  if (!make) return;   // 画不了纹理就只有底色，线和站照样有
  const k = Math.min(o.dpr, MAX_SIDE * 1.5 / Math.max(w, h)), old = [], canvas = (a, b) => { const c = make(Math.max(1, Math.round(a)), Math.max(1, Math.round(b))); old.push(c); return c; };
  const v = { W: w, H: h, dpr: k, seed: hash(o.stops.map((s) => s.name).join('|') || look), pts, stops: at, tint: C, sky: Q.sky, clear: !!far, make: canvas, tile: [0, Math.round(h * k)], at: (q) => q.setTransform(k, 0, 0, k, 0, 0), keep: (f) => f() };
  x.drawImage(LANDS[look]()(v)(false), 0, 0, w, h); old.forEach((c) => { c.width = c.height = 0; });
}
/** 走过的一截、还没走的一截 */
function road(x, look, glow, done, rest) {
  x.lineCap = x.lineJoin = 'round';
  rest.forEach((p) => { if (look === 'paper' || look === 'cyber') return; trace(x, p); x.setLineDash([2, 8]); x.lineWidth = 2; x.strokeStyle = look === 'survival' ? 'rgba(30,42,60,.45)' : 'rgba(255,236,206,.4)'; x.stroke(); x.setLineDash([]); });   // 纸本的虚线、城市没通电的管子，底里已经有了
  done.forEach((p) => {
    if (look === 'paper') { trace(x, p); x.lineWidth = 3; x.strokeStyle = '#2c221a'; x.stroke(); return; }   /* ds-ok 墨 */
    if (look === 'survival') { let far = 0, side = 1; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; far += l; if (far < 8) continue; far = 0; side = -side; x.save(); x.translate(b.x - (b.y - a.y) / l * 4 * side, b.y + (b.x - a.x) / l * 4 * side); x.rotate(Math.atan2(b.y - a.y, b.x - a.x)); for (const [o, w, c] of [[1, .7, 'rgba(255,255,255,.95)'], [0, 0, 'rgba(48,64,90,.95)']]) { x.fillStyle = c; x.beginPath(); x.ellipse(o * .6, o, 4 + w, 2.2 + w, 0, 0, 7); x.fill(); } x.restore(); } return; }   /* ds-ok 踩进去的：里面暗，下沿一道亮边 */
    const warm = look === 'stardust' ? '#ffd696' : glow, core = look === 'stardust' ? '#ffe8c4' : '#ffffff';   /* ds-ok 光 */
    for (const [lw, a] of [[18, 0.1], [11, 0.2], [6, 0.9]]) { trace(x, p); x.globalAlpha = a; x.lineWidth = lw; x.strokeStyle = warm; x.stroke(); } x.globalAlpha = 1; trace(x, p); x.lineWidth = 2.4; x.strokeStyle = core; x.stroke();
  });
}
/** 一站的牌子。走过的是实的、带勾；下一站大一号、外面一圈；没到的是空的、小一号 */
function pin(x, look, glow, n, state) {
  const on = state !== 'todo', next = state === 'next', r = next ? 18 : on ? 15 : 13; x.save();
  if (next) { x.strokeStyle = look === 'paper' ? '#9e2c1e' : look === 'stardust' ? '#ffe9c4' : glow; x.lineWidth = 2; disc(x, r + 6); x.stroke(); }   /* ds-ok */
  if (look === 'paper') { x.save(); if (on) x.rotate(-0.12); x.fillStyle = on ? '#eedebc' : 'rgba(238,222,188,.55)'; x.fillRect(-r, -r, r * 2, r * 2); x.strokeStyle = on ? '#9e2c1e' : 'rgba(60,42,28,.5)'; x.lineWidth = on ? 2 : 1.3; x.strokeRect(-r + 1, -r + 1, r * 2 - 2, r * 2 - 2); if (on) { x.lineWidth = 0.9; x.strokeRect(-r + 4, -r + 4, r * 2 - 8, r * 2 - 8); } x.restore(); }   /* ds-ok 戳 */
  else if (look === 'survival') { x.fillStyle = '#3b2b1f'; x.fillRect(-1.5, r * 0.6, 3, 12); x.fillStyle = on ? '#8a6440' : '#5c4a3a'; x.fillRect(-r - 2, -r * 0.72, r * 2 + 4, r * 1.44); x.fillStyle = '#f2f7fc'; x.fillRect(-r - 2, -r * 0.72 - 2, r * 2 + 4, 2.4); if (on) { x.strokeStyle = glow; x.lineWidth = 1.5; x.strokeRect(-r - 2, -r * 0.72, r * 2 + 4, r * 1.44); } }   /* ds-ok 路牌 */
  else if (look === 'stardust') { if (on) { const g = x.createRadialGradient(0, 0, r * 0.6, 0, 0, r + 12); g.addColorStop(0, 'rgba(255,214,150,.55)'); g.addColorStop(1, 'rgba(255,214,150,0)'); x.fillStyle = g; disc(x, r + 12); x.fill(); const q = x.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, '#ffffff'); q.addColorStop(0.46, '#ffe9c4'); q.addColorStop(1, '#f0c98a'); x.fillStyle = q; } else x.fillStyle = '#141622'; disc(x, r); x.fill(); if (!on) { x.strokeStyle = 'rgba(255,236,206,.5)'; x.lineWidth = 1; x.stroke(); } }   /* ds-ok 灯 */
  else { x.fillStyle = '#0c0d14'; disc(x, r); x.fill(); x.strokeStyle = on ? glow : '#4a4e5e'; x.lineWidth = 2.5; disc(x, r - 1.2); x.stroke(); }   /* ds-ok 管子圈 */
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${next ? 16 : on ? 14 : 12}px ${FONT['']}`; x.fillStyle = look === 'paper' ? (on ? '#9e2c1e' : 'rgba(60,42,28,.75)') : look === 'survival' ? '#fff6e4' : look === 'stardust' ? (on ? '#2a1c0c' : '#e6e8f4') : on ? glow : '#a4a8ba'; x.fillText(String(n), 0, 0.5);   /* ds-ok */
  if (state === 'done') { x.translate(r * 0.86, -r * 0.86); x.fillStyle = look === 'paper' ? '#9e2c1e' : '#ffffff'; disc(x, 6); x.fill(); x.strokeStyle = look === 'paper' ? '#ffffff' : '#111111'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(-2.6, 0.2); x.lineTo(-0.7, 2.1); x.lineTo(2.8, -1.9); x.stroke(); }   /* ds-ok 勾 */
  x.restore();
}
/** 站名：写在离邻站远的那一侧，放不下就收短；太挤的不画（底下有卡） */
function names(x, look, w, at, stops) {
  x.font = `600 13px ${FONT[look] || FONT['']}`; x.textBaseline = 'middle'; x.lineJoin = 'round';
  at.forEach((p, i) => { const a = at[i - 1] || at[i + 1] || p, b = at[i + 1] || at[i - 1] || p, right = at.length === 1 || p.x >= (a.x + b.x) / 2, room = (right ? w - 12 - p.x : p.x - 12) - 28; let t = String(stops[i].name || ''); if (!t || room < 40) return;
    if (x.measureText(t).width > room) { const c = [...t]; while (c.length > 1 && x.measureText(c.join('') + '…').width > room) c.pop(); t = c.join('') + '…'; }
    x.textAlign = right ? 'left' : 'right'; const X = p.x + (right ? 28 : -28), lt = look === 'paper'; x.lineWidth = 4; x.strokeStyle = lt ? 'rgba(238,222,188,.9)' : 'rgba(6,8,14,.75)'; x.strokeText(t, X, p.y); x.fillStyle = lt ? '#2a1a16' : '#ffffff'; x.fillText(t, X, p.y); });   /* ds-ok */
}

function drawRoute(ctx, opt) {
  const o = Object.assign({ dpr: 1, stops: [] }, opt), look = LANDS[String(o.look).toLowerCase()] ? String(o.look).toLowerCase() : 'stardust', { w, h, stops } = o, n = stops.length; o.pal = String(o.pal || 'default').toLowerCase();
  const glow = colorsFor({ style: look, palette: o.pal, dice: true }).a, { c, step, at } = n ? layout(stops, w, h, o.pad, o.project) : { c: 1, step: 0, at: [] }, pts = n ? curve(at) : [];
  ctx.save(); ctx.setTransform(o.dpr, 0, 0, o.dpr, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ground(ctx, o, look, pts, at);
  /* 两头都走过的那一段才是走过的；连着的并成一条 */
  const done = [], rest = [];
  for (let i = 0; i < n - 1; i++) { const list = stops[i].state === 'done' && stops[i + 1].state === 'done' ? done : rest, p = pts.filter((q) => q.s === i), all = i ? [pts.filter((q) => q.s === i - 1).pop(), ...p] : p, last = list[list.length - 1]; if (last && last.to === i) { last.push(...p); last.to = i + 1; } else { all.to = i + 1; list.push(all); } }
  road(ctx, look, glow, done, rest);
  if (c === 1 && (n < 2 || step >= 44)) names(ctx, look, w, at, stops);
  at.forEach((p, i) => { ctx.save(); ctx.translate(p.x, p.y); pin(ctx, look, glow, stops[i].no || i + 1, stops[i].state); ctx.restore(); });
  ctx.restore();
  let near = 60; at.forEach((a, i) => { for (let j = 0; j < i; j++) near = Math.min(near, Math.hypot(a.x - at[j].x, a.y - at[j].y)); });
  return { spots: at.map((p, i) => ({ i, x: +p.x.toFixed(1), y: +p.y.toFixed(1), r: Math.floor(near / 2 * 10) / 10 })) };
}
module.exports = { drawRoute, place, need, PAD };
