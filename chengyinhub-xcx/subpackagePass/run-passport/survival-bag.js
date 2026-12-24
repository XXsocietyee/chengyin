// 末世那本清点的那一跨页。上半页：背包里的东西，一件一枚硬纸签，有图就把图印在签上；没有东西放各站的图。下半页：撕下来的线索、三颗骰子的印、结局那句话（直接印在纸上）。少哪样别的排开。
// lay 只算摆在哪（页宽的单位，左上角是这半页的角），art 画一样东西。落到纸上、影子、翻，照 print-gl.js 的来
const { SANS, fat, HEX, random, RAD } = require('./kit.js');
const { SPAN } = require('./print-gl.js');
const { plate, whole, phrase, write, clock, TINY } = require('./survival-stop.js');
const P = require('./survival-paint.js');
const { freeCanvas } = require('./lib/core/canvas.js');
const tone = require('./skins/passport-survival.js');

const MOST = 12, SAY = 1.42;

// 几件东西排成几格：试每一种列数，取签最大的；最后一行居中
function grid(n, x, y, w, h, wide, tall, gap) {
  let best = null;
  for (let c = 1; c <= n; c += 1) { const r = Math.ceil(n / c), cw = (w - gap * (c - 1)) / c, ch = (h - gap * (r - 1)) / r, a = Math.min(cw, ch * wide), b = Math.min(ch, a * tall); if (!best || a * b > best.a * best.b * 1.01) best = { c, r, cw, ch, a, b }; }
  const { c, r, a, b } = best, gx = Math.min(gap * 2.4, c > 1 ? (w - a * c) / (c - 1) : 0), gy = r > 1 ? Math.min(gap * 1.8, (h - b * r) / (r - 1)) : 0, y0 = y + (h - b * r - gy * (r - 1)) / 2;
  return Array.from({ length: n }, (_, i) => { const row = Math.floor(i / c), m = row === r - 1 ? n - c * (r - 1) : c, x0 = x + (w - a * m - gx * (m - 1)) / 2; return { x: x0 + (i % c) * (a + gx), y: y0 + row * (b + gy), w: a, h: b }; });
}
// 几颗骰子放进 w × h，两两隔开 g，怎么转都碰不到。回 {z 一颗的框多大, at: 每颗正中离左上角多远}。一颗的墨转起来是个直径 INK 的圆
const INK = .97;
function loose(n, w, h, g) {
  if (n < 2) return { z: Math.min(w, h) / INK, at: [[w / 2, h / 2]] };
  if (n > 2) { const d = Math.min((w - g) / 2, (h - g * .87) / 1.87), s = (d + g) / 2, t = s * 1.74, y = (h - t) / 2; return { z: d / INK, at: [[w / 2 - s, y], [w / 2 + s, y], [w / 2, y + t]] }; }
  let d = 0, b = Math.min(w, h); for (let i = 0; i < 24; i += 1) { const v = (d + b) / 2; if (Math.hypot(w - v, h - v) >= v + g) d = v; else b = v; } return { z: d / INK, at: [[d / 2, d / 2], [w - d / 2, h - d / 2]] };
}
// 摆在哪、几点落。items 几件、stubs 几张站上的图（有东西就不放）、clue 线索几个字、dice 几颗、said 那句话几个字
function lay({ W, H, items, stubs, clue, dice, said, seed }) {
  const R = random(seed + 41), L = [], pad = W * .05, top = H * .085, n = Math.min(MOST, items || stubs), kind = items ? 'item' : 'stub', tilt = (d) => (R() - .5) * d; let at = 0;
  if (n) { const dt = Math.min(110, 620 / n); grid(n, pad, top, W - pad * 2, H * .84, items ? 1.9 : .86, items ? 1.02 : 1.2, W * .02).forEach((q, i) => { const s = n > 6 ? .97 : .95; L.push({ kind, n: i, up: 1, x: q.x + q.w * (1 - s) / 2, y: q.y + q.h * (1 - s) / 2, w: q.w * s, h: q.h * s, rot: tilt(n > 6 ? 2.6 : 4), at: i * dt, z: 1.8 }); }); at = n * dt + 130; }
  // 那句话印在最底下，字多就高一点；没有就喷日期和主题名。线索和骰子分上面剩的
  const bare = !clue && !dice, sh = bare ? H * .8 : H * (said > 44 ? .36 : said > 22 ? .29 : .22), say = { x: pad, y: H * .93 - sh, w: W * .86, h: sh }, h = H * .93 - sh - top * .8, y = top * .8;
  if (clue) { const w = dice ? W * .54 : W * .8, b = Math.min(h * .96, w * (clue > 24 ? .60 : .46)); L.push({ kind: 'note', n: 0, up: 0, x: dice ? pad : (W - w) / 2, y: y + (h - b) / 2, w, h: b, rot: -1.6 + tilt(1.4), at, z: 2 }); at += 260; }
  if (dice) {
    // 旁边有线索就排成品字，没有就排成一行，都不碰
    const x0 = clue ? pad + W * .57 : pad, w = W - pad - x0, z1 = Math.min(h / 1.05, w / (dice * 1.08), W * .27), q = clue ? loose(dice, w, h, W * .014) : { z: z1, at: Array.from({ length: dice }, (_, i) => [w / 2 + (i - (dice - 1) / 2) * z1 * 1.053, h / 2 + (i % 2 ? 1 : -1) * .047 * z1]) };
    q.at.forEach(([a, b], i) => L.push({ kind: 'die', n: i, up: 0, x: x0 + a - q.z / 2, y: y + b - q.z / 2, w: q.z, h: q.z, rot: tilt(24), at: at + i * 90, z: 0 }));
  }
  const last = Math.max(0, ...L.map((q) => q.at)), k = last > SPAN - 280 ? (SPAN - 280) / last : 1; L.forEach((q) => { q.at *= k; });
  return { list: L, say };
}

/* ---------- 画 ---------- */
// 纸的毛：一点点深浅，再加几道压痕
function grain(x, w, h, R, D) { x.save(); x.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 90; i += 1) { x.fillStyle = R() < .5 ? tone.old.crack((R() * .16).toFixed(3)) : tone.tape.dirt((R() * .10).toFixed(3)); x.beginPath(); x.ellipse(R() * w, R() * h, (1 + R() * 9) * D, .4 * D, R() * .5 - .25, 0, 7); x.fill(); } const g = x.createLinearGradient(0, 0, w * .5, h); tone.old.fade.forEach((c, i) => g.addColorStop(i, c)); x.fillStyle = g; x.fillRect(0, 0, w, h); x.restore(); }
// 硬纸签：左边切角、一个铆了铁圈的孔、一截麻线；字是印的。有图：图印在左边，名字在右边
async function tag(q, it, D, W, o) {
  const m = Math.round(q.w * D), n = Math.round(q.h * D), c = o.make(m, n), x = c.getContext('2d'), R = random(o.seed + q.n * 31), w = q.w, h = q.h, cut = Math.min(h * .2, w * .11), e = Math.min(w, h) * .055, hole = [cut * .62, h / 2];
  x.scale(m / w, n / h); x.fillStyle = q.n % 3 === 1 ? tone.stub.paper : tone.print.white; x.beginPath(); [[cut, 0], [w, 0], [w, h], [cut, h], [0, h - cut], [0, cut]].forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.closePath(); x.fill();
  x.save(); x.clip(); x.fillStyle = tone.old.wash; x.fillRect(0, 0, w, h); x.setTransform(1, 0, 0, 1, 0, 0); grain(x, m, n, R, D); x.restore();
  const a = cut * 1.35, box = [a, e * 1.5, w - a - e * 1.6, h - e * 3], g = W * .0035;
  [[tone.orange(.42), 0], [tone.green(.6), g]].forEach(([s, d]) => { x.strokeStyle = s; x.lineWidth = W * .0022; x.strokeRect(a - e * .4 + d, e + d * .6, w - a - e * .8, h - e * 2); });
  let [tx, ty, tw, th] = box;
  if (it.image) { const len = [...(it.name || '')].length, pw = !len ? tw : Math.min(th * 1.2, tw * (len > 5 ? .60 : .70)), k = plate(it.image, pw, th, W, { k: D, make: o.make, rest: o.rest, seed: o.seed + q.n, fine: .62 }); const p = await k; x.drawImage(p, tx, ty, pw, th); freeCanvas(p); tx += pw + e; tw -= pw + e; }
  // 有图的签，名字竖着写在旁边，最多两行
  if (it.name && it.image) { const s = [...it.name], c2 = s.length > 5 ? 2 : 1, per = Math.ceil(s.length / c2), f = Math.min(W * .075, th / per / 1.08, tw / c2 / 1.1), cx = tx + tw / 2 + (c2 - 1) * f * .55; x.font = `900 ${f}px ${fat}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = tone.ink; s.forEach((ch, i) => { const l = Math.floor(i / per), m = Math.min(per, s.length - l * per); x.fillText(ch, cx - l * f * 1.1, ty + th / 2 + (i % per - (c2 > 1 ? per : m) / 2 + .5) * f * 1.08 + f * .37); }); } else if (it.name) { const t = phrase(x, it.name, tw * .94, th * .94, Math.min(W * .1, h * .4), W * TINY, 1.16), y = ty + (th - t.h) / 2; write(x, { ...t }, tx + tw / 2 + g * .8, y + g * .6, tone.orange(.45), .5, fat, 900, 1.16); write(x, t, tx + tw / 2, y, tone.ink, .5, fat, 900, 1.16); }
  // 孔和铁圈
  const r = Math.min(cut * .34, W * .012); x.strokeStyle = tone.clip.wire[1][2]; x.lineWidth = r * .7; x.beginPath(); x.arc(...hole, r * 1.35, 0, 7); x.stroke(); x.strokeStyle = tone.clip.wire[2][2]; x.lineWidth = r * .2; x.beginPath(); x.arc(...hole, r * 1.5, 2.6, 4.6); x.stroke(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = tone.solid; x.beginPath(); x.arc(...hole, r, 0, 7); x.fill();
  return c;
}
// 没拾到的：纸上只留一枚签的浅印，不写名字
function trace(q, D, W, o) {
  const m = Math.round(q.w * D), n = Math.round(q.h * D), c = o.make(m, n), x = c.getContext('2d'), { w, h } = q, cut = Math.min(h * .2, w * .11), e = W * .004; x.scale(m / w, n / h);
  [[tone.orange(.30), W * .003], [tone.green(.38), 0]].forEach(([s, d]) => { x.strokeStyle = s; x.lineWidth = W * .0026; x.setLineDash([W * .012, W * .008]); x.beginPath(); [[cut, e], [w - e, e], [w - e, h - e], [cut, h - e], [e, h - cut], [e, cut]].forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0] + d, p[1] + d * .6)); x.closePath(); x.stroke(); x.setLineDash([]); x.beginPath(); x.arc(cut * .62 + d, h / 2, Math.min(cut * .34, W * .012), 0, 7); x.stroke(); }); return c;
}
// 站上的图：切角的站牌，图印在里头
async function stub(q, it, D, W, o) {
  const m = Math.round(q.w * D), n = Math.round(q.h * D), c = o.make(m, n), x = c.getContext('2d'), e = q.w * .08; x.fillStyle = tone.stub.paper; P.plaque(x, m, n); x.globalCompositeOperation = 'source-atop'; grain(x, m, n, random(o.seed + q.n * 31), D);
  x.save(); x.scale(m / q.w, n / q.h); const p = await plate(it.image, q.w - e * 2, q.h * .84 - e, W, { k: D, make: o.make, rest: o.rest, seed: o.seed + q.n, fine: .75 }); x.drawImage(p, e, q.h * .16, q.w - e * 2, q.h * .84 - e); freeCanvas(p); x.restore(); return c;
}
// 线索：从本子上撕下来的一条，横线，下边撕得不齐
function note(q, text, D, W, o) {
  const m = Math.round(q.w * D), n = Math.round(q.h * D), c = o.make(m, n), x = c.getContext('2d'), R = random(o.seed + 7), { w, h } = q, b = W * .012; x.scale(m / w, n / h);
  x.fillStyle = tone.snap.white; x.beginPath(); x.moveTo(0, b * .4); x.lineTo(w, 0); x.lineTo(w, h - b); for (let i = 40; i >= 0; i -= 1) x.lineTo(w * i / 40, h - b * (.2 + R() * .9)); x.closePath(); x.fill();
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = tone.old.wash; x.fillRect(0, 0, w, h); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); grain(x, m, n, R, D); x.restore(); x.globalCompositeOperation = 'source-atop';
  const pad = W * .03, line = 1.5, t = whole(x, text, w - pad * 1.9, h - pad * 2.1, W * .056, W * TINY, SANS, 600, line), y = pad * 1.15 + (h - pad * 2.1 - t.h) / 2, s = t.f * line;
  x.strokeStyle = tone.green(.26); x.lineWidth = W * .0016; x.beginPath(); for (let v = y + s; v > pad * .6; v -= s) { x.moveTo(0, v); x.lineTo(w, v); } for (let v = y + s * 2; v < h; v += s) { x.moveTo(0, v); x.lineTo(w, v); } x.stroke();
  x.strokeStyle = tone.orange(.5); x.beginPath(); x.moveTo(pad * .55, 0); x.lineTo(pad * .55, h); x.stroke(); write(x, t, pad * .98, y, tone.ink, 0, SANS, 600, line); return c;
}
// 骰子：盖上去的一枚小印，三角朝上，中间是掷出的数，墨有断的地方
function die(q, v, D, o) {
  const m = Math.round(q.w * D), c = o.make(m, m), x = c.getContext('2d'), R = random(o.seed + q.n), r = m * .455, V = HEX.map((p) => [p[0] * r, p[1] * r]), T = [0, 2, 4].map((i) => [V[i][0] * .62, V[i][1] * .62]); x.translate(m / 2, m / 2); x.strokeStyle = x.fillStyle = tone.ink; x.lineJoin = 'round';
  const ln = (l, w, z) => { x.lineWidth = m * w; x.beginPath(); l.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); if (z) x.closePath(); x.stroke(); }; ln(V, .038, 1); ln(T, .024, 1); T.forEach((p, i) => [2 * i, 2 * i + 1, (2 * i + 5) % 6].forEach((j) => ln([p, V[j]], .017)));
  x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(0, m * .035, m * .225, 0, 7); x.fill(); x.globalCompositeOperation = 'source-over'; x.font = `900 ${m * .30}px ${fat}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(String(v), 0, m * .145);
  x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i += 1) { const a = R() * 7, s = Math.sqrt(R()) * m * .5, u = Math.cos(a) * s, w = Math.sin(a) * s, near = Math.hypot(u, w) < m * .2; x.globalAlpha = .3 + R() * .6; x.beginPath(); x.arc(u, w, m * (.002 + R() * R() * (near ? .005 : .014)), 0, 7); x.fill(); } return c;
}
// 影子烘进画布，照 print-gl 的光：左上来
function shade(c, D, z, make) { const s = z / .636, b = 1.5 + z * .85, m = Math.ceil((.62 * s + b * 2.4) * D), o = make(c.width + m * 2, c.height + m * 2), x = o.getContext('2d'); x.shadowColor = tone.shadow(.5); x.shadowBlur = b * 1.6 * D; x.shadowOffsetX = .46 * s * D; x.shadowOffsetY = .62 * s * D; x.drawImage(c, m, m); freeCanvas(c); return { c: o, pad: m / D }; }

const NAMES = { stub: '站牌', note: '线索' };
// t：{items, stubs 各站的图, clue, dice, said}。回 {list 给 print-gl 摆的, say 那句话印在哪, big(id, 倍数) 单独画大的一张}
async function pack(t, { W, H, k, make, rest, seed }) {
  const o = { seed: seed + 60, make, rest }, { list, say } = lay({ W, H, items: t.items.length, stubs: t.stubs.length, clue: [...t.clue].length, dice: t.dice.length, said: [...t.said].length, seed }), R = random(seed + 77);
  const art = (q, D) => (q.kind === 'item' ? tag(q, t.items[q.n], D, W, o) : q.kind === 'stub' ? stub(q, { image: t.stubs[q.n] }, D, W, o) : q.kind === 'note' ? note(q, t.clue, D, W, o) : die(q, t.dice[q.n].n, D, o)), out = [];
  for (const q of list) {
    if (q.kind === 'item' && t.items[q.n].missed) { const id = `item${q.n}`; out.push({ ...q, id, of: id, missed: true, name: '', c: trace(q, k, W, o), pad: 0 }); await rest(); continue; } // of：点不着
    const c = await art(q, k), s = q.z ? shade(c, k, q.z, make) : { c, pad: 0 }, id = q.kind + q.n; out.push({ ...q, ...s, id, name: q.kind === 'item' ? t.items[q.n].name || '东西' : q.kind === 'die' ? `掷出 ${t.dice[q.n].n}` : NAMES[q.kind] });
    // 签多的时候只有几枚夹着、粘着；线索一条胶带
    const pin = (p, dx, dy, rot) => { const r = q.rot * RAD; out.push({ of: id, id: `${id}-pin`, up: q.up, w: p.w, h: p.h, x: q.x + q.w / 2 + dx * Math.cos(r) - dy * Math.sin(r) - p.w / 2, y: q.y + q.h / 2 + dx * Math.sin(r) + dy * Math.cos(r) - p.h / 2, rot: q.rot + rot, at: q.at + 110, pad: 0, c: p.c }); };
    if (q.kind === 'note') pin(P.tape(make, k, W * .15, W * .038, R), q.w * .30, -q.h / 2 + W * .002, 4); else if (q.kind !== 'die' && q.n % 3 === (list.length > 5 ? 1 : 0)) pin(P.clip(make, W * .62, k), q.w * (q.kind === 'item' ? -.355 : .3), -q.h / 2 + W * .02, 4); else if (q.kind !== 'die' && list.length < 9) pin(P.tape(make, k, Math.min(W * .11, q.w * .4), W * .032, R), q.w * .2, -q.h / 2 + W * .003, (R() - .5) * 12);
    await rest();
  }
  return { list: out, say, big: async (id, D) => { const q = list.find((v) => v.kind + v.n === id); return q && art(q, D); } };
}
// 结局那句话：印在纸上，左边一道橘红的竖线
function words(x, s, b, W) { const t = whole(x, s, b.w - W * .03, b.h, b.h > W * .3 ? W * .085 : W * .06, W * TINY, fat, 900, SAY), y = b.y + (b.h - t.h) / 2; x.fillStyle = tone.orange(.6); x.fillRect(b.x, y + t.f * .22, W * .0065, t.h - t.f * .44); x.fillStyle = tone.green(.6); x.fillRect(b.x + W * .0045, y + t.f * .3, W * .0025, t.h - t.f * .44); write(x, t, b.x + W * .026, y, tone.ink, 0, fat, 900, SAY); }

// 没有那句话：日期和主题名，喷漆漏版。b 和那句话同一块
function sign(x, date, name, b, W, seed) { const R = random(seed), s = [date, name].filter(Boolean), one = phrase(x, s.join('  '), b.w, b.h, W * .075, W * TINY); if (s.length < 2 || (one.L.length === 1 && one.f > W * .045)) { clock(x, s.join('  '), W / 2, b.y + b.h / 2, one.f, W, R, .5); return; } s.forEach((v, i) => clock(x, v, W / 2, b.y + b.h * (i ? .76 : .26), phrase(x, v, b.w, b.h * .5, W * .075, W * TINY).f, W, R, .5)); }

module.exports = { pack, lay, words, sign, INK };
