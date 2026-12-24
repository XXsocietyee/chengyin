/* 纪念卡正面：一份排版，屏幕和分享图都照它摆。坐标是 300×420 的卡面，不依赖微信。
 *   layout(ctx, data, skin) → plan        plan 里每样东西的位置、字、颜色都定好了
 *   paintArt(ctx, plan, tools)            只画手写字和骰子（屏幕上叠在图和普通文字之间的那一层）
 *   paintFront(ctx, plan, pics, tools)    整张正面（分享图） */
const mini = require('./die-mini.js');
const tint = require('./tint.js');
const INK = require('../story-echo/ink.js');
const { NARROW, boxOf: cellOf } = require('../run-pet/clips.js');

const W = 300;
const H = 420;
const PHOTO = { x: 0, y: 0, w: W, h: 158, fade: 0.62 };
const WORDS = { x: 23, y: 140, w: 254, h: 120, fit: 116, tall: 206, tallFit: 190 };
/* 宠物：脚踩在图渐隐的那条线上。body = 身子占一格的高，sole = 脚底在一格里的高度 */
const PET = { right: 12, foot: 140, h: 84, body: 0.7, edge: 0.9, sole: { cheer: 0.95, sad: 0.985 } };
const DICE = { x: 10, y: 272, big: 88, small: 60 };
const FOOT = { x: 22, w: 256, y1: 368, h1: 18, y2: 393, h2: 11, gap: 10 };
const UI = '-apple-system, "PingFang SC", "Helvetica Neue", sans-serif';
const SONG = '"Songti SC", "Noto Serif SC", serif';
const MONO = 'Menlo, "SF Mono", monospace';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* 三颗骰子落在哪、转多少度，由这一局的点数定。同样的点数永远同样的样子。最险的那颗最大 */
function place(list) {
  const dice = (list || []).filter(Boolean).slice(0, 3);
  const n = dice.length;
  const v = dice.map((d) => mini.value(d) || 0);
  const sum = v.reduce((s, x) => s * 7 + x, 3);
  const near = dice.map((d, i) => (mini.value(d) !== null && Number.isFinite(+d.need) && d.need !== null ? Math.abs(v[i] - d.need) : Infinity));
  const top = near.indexOf(Math.min.apply(null, near));
  return dice.map((die, i) => {
    const k = ((v[i] * 37 + sum * 11 + i * 53) % 100) / 100;
    const k2 = ((v[i] * 71 + sum * 3 + i * 29) % 100) / 100;
    return {
      die,
      x: DICE.x + clamp((280 / n) * (i + 0.5) + (k - 0.5) * (n > 2 ? 20 : 60), 44, 240),
      y: DICE.y + 41 + (k2 - 0.5) * 14,
      rot: (k * 2 - 1) * 24,
      size: i === top ? DICE.big : DICE.small,
      top: i === top,
    };
  });
}

/* 放不下就从尾巴收，屏幕和分享图用的是同一串字 */
function clip(measure, text, width) {
  if (measure(text) <= width) return text;
  const cs = Array.from(text);
  while (cs.length && measure(cs.join('') + '…') > width) cs.pop();
  return cs.length ? cs.join('').replace(/[\s·，。]+$/, '') + '…' : '';
}

function footRows(ctx, d, skin) {
  const measure = (font, ls) => (t) => { ctx.font = font; return ctx.measureText(t).width + Array.from(t).length * ls; };
  const font = { title: '800 15px ' + (skin.look === 'paper' ? SONG : UI), end: '500 13px ' + UI, place: '600 11px ' + MONO, no: '700 11px ' + MONO };
  const right = FOOT.x + FOOT.w;
  const rows = [];
  const put = (id, text, side, y, h, ls, color, max) => {
    if (!text || max <= 0) return 0;
    const m = measure(font[id], ls);
    const t = clip(m, text, max);
    const w = Math.ceil(m(t));
    if (t) rows.push({ id, text: t, x: side === 'left' ? FOOT.x : right - w, y, w, h, ls, color, font: font[id], side });
    return t ? w + FOOT.gap : 0;
  };
  const a = put('end', d.endingName, 'right', FOOT.y1, FOOT.h1, 0, skin.acc, 128);
  put('title', d.title, 'left', FOOT.y1, FOOT.h1, 0, skin.ink, FOOT.w - a);
  const b = put('no', d.serial, 'right', FOOT.y2, FOOT.h2, 0, skin.mute, 110);
  /* 地名太长收地名，日期留全 */
  const tail = d.date ? (d.place ? ' · ' : '') + d.date : '';
  const m = measure(font.place, 1.2);
  const spot = d.place ? clip(m, d.place, FOOT.w - b - m(tail)) : '';
  put('place', spot ? spot + tail : d.date, 'left', FOOT.y2, FOOT.h2, 1.2, skin.mute, FOOT.w - b);
  return rows;
}

/* 能放下的最大字号；小一点（不低于 85%）就能少一行的，宁可少一行，免得把词拆开 */
function bestFs(measure, said, o) {
  const top = INK.fit(measure, said, o);
  const rows = (fs) => INK.layout(measure, said, { fs, width: o.width }).lines.length;
  const n = rows(top);
  for (let fs = top - 1; fs >= Math.max(o.min, top * 0.85); fs -= 1) if (rows(fs) < n) return fs;
  return top;
}

/* 主角：写过的话；没写过就用结局最后一句，印刷体 */
function words(ctx, d, skin, dice) {
  const box = { x: WORDS.x, y: WORDS.y, w: WORDS.w, h: dice ? WORDS.h : WORDS.tall };
  const height = dice ? WORDS.fit : WORDS.tallFit;
  const at = (l) => ({ x: box.x, y: box.y + (box.h - l.h) / 2 });
  if (d.said) {
    const measure = INK.measurer(ctx, d.font, skin.look);
    const fs = bestFs(measure, d.said, { width: box.w, height, max: 46, min: 14 });
    const l = INK.layout(measure, d.said, { fs, width: box.w });
    return Object.assign({ kind: 'ink', text: d.said.text, plan: l, w: l.w, h: l.h, lh: l.lh || l.fs * 1.42, fs: l.fs, lines: l.lines, font: d.font }, at(l));
  }
  if (!d.closing) return null;
  const family = skin.look === 'paper' ? SONG : UI;
  const measure = (t, fs) => { ctx.font = '700 ' + fs + 'px ' + family; return ctx.measureText(t).width; };
  const short = Array.from(d.closing).length <= 20;
  const max = dice ? (short ? 25 : 19) : (short ? 30 : 24);
  const said = { text: d.closing };
  const fs = bestFs(measure, said, { width: box.w, height: height * 0.946, max, min: 12 });
  const l = INK.layout(measure, said, { fs, width: box.w });
  const lines = l.lines.map((r, i) => ({ text: r.text, w: r.w, y: i * fs * 1.5 }));
  const h = lines.length * fs * 1.5;
  return Object.assign({ kind: 'print', text: d.closing, w: l.w, h, lh: fs * 1.5, fs, lines, family }, at({ h }));
}

/* 一格：frame 是第几格（8 列 2 行的序列图），或 {col,row,cols,rows}；没有 frame 就当 img 是单独一张 */
function petBox(p) {
  if (!p || !p.img) return null;
  const right = W - PET.right;
  if (p.frame === null || p.frame === undefined || p.frame === '') {
    return { img: p.img, name: p.name || '', x: right - PET.h, y: PET.foot - PET.h, w: PET.h, h: PET.h, sheet: null };
  }
  const f = typeof p.frame === 'object' ? p.frame : { col: p.frame % 8, row: Math.floor(p.frame / 8), cols: 8, rows: 2 };
  /* 有的动作用方格（f.w、f.h 说是哪种）：个头、脚、身子的中线都和窄格子一样，只是四边多一圈空 */
  const cell = f.w ? cellOf(f.w, f.h) : NARROW;
  const u = PET.h / PET.body / NARROW.h;
  const w = cell.w * u;
  const h = cell.h * u;
  const sole = (PET.sole[p.mood] || PET.sole.cheer) * NARROW.h + cell.foot - NARROW.foot;
  return { img: p.img, name: p.name || '', x: Math.min(W - w, right - (NARROW.w * (PET.edge - 0.5) + cell.w / 2) * u), y: PET.foot - sole * u, w, h, sheet: { col: f.col, row: f.row, cols: f.cols || 8, rows: f.rows || 2 } };
}

/* 主字不改色：卡面是中间调、字看不清时，把卡面往反方向压一点（末世的蓝天上就是这样），再让次要的字跟上 */
function skinOf(card, die) {
  const away = tint.lum(card.ink) > tint.lum(card.face[1]) ? '#000000' : '#ffffff';
  let face = card.face;
  for (let i = 0; i < 12 && Math.min(tint.contrast(card.ink, face[0]), tint.contrast(card.ink, face[1])) < 5; i += 1) face = face.map((c) => tint.mix(c, away, 0.05));
  const fix = (c) => tint.readable(c, face, 4.5, card.ink);
  return Object.assign({}, card, { face, mute: fix(card.mute), acc: fix(card.acc), mid: tint.mix(face[0], face[1], 0.6), dice: mini.palette(die, 'card') });
}

function layout(ctx, d, skin) {
  const dice = place(d.dice);
  return { w: W, h: H, skin, pal: d.pal, photo: d.photo ? Object.assign({ src: d.photo }, PHOTO) : null, pet: petBox(d.pet), words: words(ctx, d, skin, dice.length), dice, rows: footRows(ctx, d, skin) };
}

/* ---------- 画 ---------- */
function paintWords(ctx, plan, tools) {
  const q = plan.words;
  if (!q) return;
  ctx.save();
  ctx.translate(q.x, q.y);
  if (q.kind === 'ink') {
    INK.paint(ctx, q.plan, { look: plan.skin.look, pal: plan.pal, colors: { ink: plan.skin.ink, bg: plan.skin.mid }, p: 1, font: q.font, off: tools && tools.off, scale: tools && tools.scale });
  } else {
    ctx.fillStyle = plan.skin.ink;
    ctx.font = '700 ' + q.fs + 'px ' + q.family;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    q.lines.forEach((l) => ctx.fillText(l.text, 0, l.y + q.lh / 2));
  }
  ctx.restore();
}
const paintDice = (ctx, plan) => plan.dice.slice().sort((a, b) => a.size - b.size).forEach((d) => mini.paint(ctx, d, d.die, plan.skin.dice));

function paintArt(ctx, plan, tools) {
  if (plan.words && plan.words.kind === 'ink') paintWords(ctx, plan, tools);
  paintDice(ctx, plan);
}

/* CSS 和画布同一张卡面 */
function faceCss(skin) {
  const f = skin.face;
  if (skin.shape === 'radial') return 'radial-gradient(120% 80% at 50% 0%, ' + f[0] + ', ' + f[1] + ')';
  if (skin.shape === 'slant') return 'linear-gradient(160deg, ' + f[0] + ', ' + f[1] + ')';
  return 'linear-gradient(180deg, ' + f[0] + ', ' + f[1] + ')';
}
function paintFace(ctx, skin) {
  let g;
  ctx.save();
  if (skin.shape === 'radial') {
    ctx.fillStyle = skin.face[1];
    ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2, 0);
    ctx.scale(W * 1.2, H * 0.8);
    g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  } else if (skin.shape === 'slant') {
    const a = 160 * Math.PI / 180;
    const r = (Math.abs(W * Math.sin(a)) + Math.abs(H * Math.cos(a))) / 2;
    const dx = Math.sin(a) * r;
    const dy = -Math.cos(a) * r;
    g = ctx.createLinearGradient(W / 2 - dx, H / 2 - dy, W / 2 + dx, H / 2 + dy);
  } else g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, skin.face[0]);
  g.addColorStop(1, skin.face[1]);
  ctx.fillStyle = g;
  if (skin.shape === 'radial') ctx.fillRect(-0.5, 0, 1, 1.25); else ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
/* 图没有或没下来：顶上铺一层强调色，不留死黑 */
const washCss = (skin) => 'linear-gradient(180deg, ' + tint.alpha(skin.acc, 0.16) + ', ' + tint.alpha(skin.acc, 0) + ')';
function paintWash(ctx, skin) {
  const g = ctx.createLinearGradient(0, 0, 0, PHOTO.h);
  g.addColorStop(0, tint.alpha(skin.acc, 0.16));
  g.addColorStop(1, tint.alpha(skin.acc, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, PHOTO.h);
}

/* 图铺满、居中裁；下半截渐隐。要一张离屏画布先裁再擦，借不到就在上面盖卡面色 */
function paintPhoto(ctx, plan, img, tools) {
  const p = PHOTO;
  const s = Math.max(p.w / img.width, p.h / img.height);
  const sw = p.w / s;
  const sh = p.h / s;
  const src = [(img.width - sw) / 2, (img.height - sh) / 2, sw, sh];
  const k = (tools && tools.scale) || 1;
  const cv = tools && tools.off ? tools.off(Math.ceil(p.w * k), Math.ceil(p.h * k)) : null;
  const x = cv && cv.getContext('2d');
  if (x) {
    x.drawImage(img, src[0], src[1], src[2], src[3], 0, 0, cv.width, cv.height);
    const g = x.createLinearGradient(0, 0, 0, cv.height);
    g.addColorStop(p.fade, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.globalCompositeOperation = 'destination-in';
    x.fillStyle = g;
    x.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(cv, 0, 0, cv.width, cv.height, p.x, p.y, p.w, p.h);
    return;
  }
  ctx.drawImage(img, src[0], src[1], src[2], src[3], p.x, p.y, p.w, p.h);
  const g = ctx.createLinearGradient(0, p.h * p.fade, 0, p.h);
  g.addColorStop(0, tint.alpha(plan.skin.face[0], 0));
  g.addColorStop(1, plan.skin.face[0]);
  ctx.fillStyle = g;
  ctx.fillRect(0, p.h * p.fade, p.w, p.h * (1 - p.fade) + 1);
}
function paintPet(ctx, b, img) {
  if (!b.sheet) {
    const s = Math.min(b.w / img.width, b.h / img.height);
    ctx.drawImage(img, 0, 0, img.width, img.height, b.x + b.w - img.width * s, b.y + b.h - img.height * s, img.width * s, img.height * s);
    return;
  }
  const w = img.width / b.sheet.cols;
  const h = img.height / b.sheet.rows;
  ctx.drawImage(img, b.sheet.col * w, b.sheet.row * h, w, h, b.x, b.y, b.w, b.h);
}
function paintRows(ctx, rows) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  rows.forEach((r) => {
    ctx.font = r.font;
    ctx.fillStyle = r.color;
    if (!r.ls) { ctx.fillText(r.text, r.x, r.y + r.h / 2); return; }
    let x = r.x;
    Array.from(r.text).forEach((c) => { ctx.fillText(c, x, r.y + r.h / 2); x += ctx.measureText(c).width + r.ls; });
  });
  ctx.restore();
}

function paintFront(ctx, plan, pics, tools) {
  paintFace(ctx, plan.skin);
  if (plan.photo && pics.photo) paintPhoto(ctx, plan, pics.photo, tools); else paintWash(ctx, plan.skin);
  if (plan.pet && pics.pet) paintPet(ctx, plan.pet, pics.pet);
  paintWords(ctx, plan, tools);
  paintDice(ctx, plan);
  paintRows(ctx, plan.rows);
}

module.exports = { W, H, PHOTO, WORDS, PET, DICE, FOOT, INK, place, clip, petBox, skinOf, layout, paintArt, paintFront, paintDice, paintWords, faceCss, washCss };
