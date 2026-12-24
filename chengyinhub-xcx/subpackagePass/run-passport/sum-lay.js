// 末世、星尘两套「数」「得到的」「路线卡」共用的排法：写什么、多大、摆在哪。不画，不碰 wx。
// 一句话切成几截 [字, 大小是这一句的几倍]，数大、单位小，写在同一条底线上
const { seat } = require('./route-seat.js');
const GAP = .06, BASE = .36;      // 截和截之间；底线离正中多远（都是字号的倍数）
const LEAST = .042;                                 // 这几页最小的字：页宽的倍数
const comma = (v) => (v < 1e4 ? String(v) : String(v).replace(/^\d+/, (s) => s.replace(/\B(?=(\d{3})+$)/g, ','))); // 上万才分节
const has = (v) => v != null && v !== '';
const left = (k, name) => (s) => [[name, .5], [comma(s[k]), 1]];
const SAY = {
  km: (s) => [[String(s.km), 1], ['公里', .27]],
  minutes: (s) => { const m = Math.max(0, Math.round(s.minutes)), h = Math.floor(m / 60); return [...(h ? [[String(h), 1], ['小时', .48]] : []), ...(m % 60 || !h ? [[String(m % 60), 1], ['分', .48]] : [])]; },
  done: (s) => (has(s.total) && s.total > s.done ? [[String(s.done), 1], [`/${s.total}`, .6], ['站', .48]] : [[String(s.done), 1], ['站', .48]]),
  steps: (s) => [[comma(s.steps), 1], ['步', .45]], score: (s) => [['解谜', .5], [comma(s.score), 1], ['分', .5]], best: (s) => [['个人最佳', .5], [comma(s.best), 1], ['分', .5]],
  hp: left('hp', 'HP'), stamina: left('stamina', '体力'), luck: left('luck', '幸运'),
};
const UP = ['km', 'minutes', 'done'], DOWN = ['steps', 'score', 'best', 'hp', 'stamina', 'luck'], LEFT = DOWN.slice(3), HEAVY = { km: 5, minutes: 1.6, steps: 2.2 };
const say = (sum, keys) => keys.filter((k) => has(sum[k])).map((k) => ({ k, p: SAY[k](sum) }));
// 这一面写哪几句。整跨页的：距离在上半，用时和站数在下半；只有一句就数在上、单位在下，两半都不空
function lines(side, sum, up) {
  if (side !== 'wide') return say(sum, side === 'up' ? UP : DOWN);
  const all = say(sum, UP); if (all.length > 1) return up ? all.slice(0, 1) : all.slice(1);
  const [q] = all; if (!q) return []; const n = q.p.length / 2, p = up ? q.p.slice(0, n) : q.p.slice(n); return [{ ...q, p: p.length > 1 ? p : [[p[0][0], 1]] }];
}
const wide = (x, p, font) => { x.font = `900 100px ${font}`; return p.reduce((w, [t, k]) => w + x.measureText(t).width / 100 * k, GAP * (p.length - 1)); };
/* 几句排成几行：先后不变，每种分法都试，挑重的那句最大、整块最满的。b = {x, y, w, h}，lead 行高，gap 同一行两句隔多远。
   回 [{k, p, x 左, y 正中, f 字号, w}]；一行一句居中，两句以上两头对齐 */
function pack(x, list, b, font, { lead = 1.02, gap = .7, most = 9e9 } = {}) {
  const W = list.map((q) => wide(x, q.p, font)), n = list.length, left = list.filter((q) => LEFT.includes(q.k)).length; let best = null; if (!n) return [];
  for (let m = 0; m < 1 << (n - 1); m += 1) {
    const R = [[0]]; for (let i = 1; i < n; i += 1) if (m >> (i - 1) & 1) R.push([i]); else R[R.length - 1].push(i);
    if (R.some((r) => r.some((i) => LEFT.includes(list[i].k)) && r.length !== left)) continue; // HP、体力、幸运总在一行，不和别的混
    const wt = R.map((r) => Math.max(...r.map((i) => HEAVY[list[i].k] || 1))), top = R.map((r) => Math.min(most, b.w / (r.reduce((s, i) => s + W[i], 0) + gap * (r.length - 1)))), km = R.findIndex((r) => r.some((i) => list[i].k === 'km')), size = (c) => { const F = top.map((f, i) => Math.min(f, c * Math.sqrt(wt[i]))); return km < 0 ? F : F.map((f, i) => (i === km ? f : Math.min(f, F[km] * .66))); }, row = R.map((r) => lead + (r.some((i) => list[i].p.some(([t]) => t.includes(','))) ? .12 : 0)), tall = (F) => F.reduce((s, f, i) => s + f * row[i], 0); // 逗号往下垂，那一行高一点
    let c = 1e4; if (tall(size(c)) > b.h) { let lo = 0; for (let i = 0; i < 40; i += 1) { const v = (lo + c) / 2; if (tall(size(v)) > b.h) c = v; else lo = v; } c = lo; }
    const F = size(c), mark = R.reduce((s, r, j) => s + r.reduce((a, i) => a + (HEAVY[list[i].k] || 1) * Math.log(F[j]), 0), 0); if (!best || mark > best.mark + 1e-9) best = { R, F, row, mark, tall: tall(F) };
  }
  const { R, F, row } = best, free = (b.h - best.tall) / (R.length + 1); let y = b.y + free; const out = [];
  R.forEach((r, j) => { const f = F[j], w = r.reduce((s, i) => s + W[i] * f, 0), g = r.length > 1 ? (b.w - w) / (r.length - 1) : 0; let a = r.length > 1 ? b.x : b.x + (b.w - w) / 2; r.forEach((i) => { out.push({ ...list[i], x: a, y: y + f * lead / 2, f, w: W[i] * f }); a += W[i] * f + g; }); y += f * row[j] + free; }); return out;
}
// 一截一截交给 put(字, 左, 底线, 字号, 是不是大的那截)
function each(x, q, font, put) { let a = q.x; for (const [t, k] of q.p) { const f = q.f * k; x.font = `900 ${f}px ${font}`; const w = x.measureText(t).width; put(t, a, q.y + q.f * BASE, f, k === 1); a += w + q.f * GAP; } }

/* 得到的。整跨页的：几样分两半放，只有一样就图在上、字在下。tally 上半还要写几枚，就少放一样 */
const halves = (all, up, tally) => { const n = Math[tally ? 'floor' : 'ceil'](all.length / 2); return up ? all.slice(0, n) : all.slice(n); };
// n 格排进 b，一格宽高比 r。最后一行居中。room 名字能写多宽
function cells(n, b, r, gap) {
  let best = null; for (let c = 1; c <= n; c += 1) { const q = Math.ceil(n / c), h = Math.min((b.h - gap * (q - 1)) / q, (b.w - gap * (c - 1)) / c / r); if (!best || h > best.h * 1.01) best = { c, q, h }; }
  const { c, q, h } = best, w = h * r, gx = c > 1 ? Math.min(w * .5, (b.w - w * c) / (c - 1)) : 0, gy = q > 1 ? (b.h - h * q) / (q - 1) : 0;
  return Array.from({ length: n }, (_, i) => { const l = Math.floor(i / c), m = l === q - 1 ? n - c * l : c; return { x: b.x + (b.w - w * m - gx * (m - 1)) / 2 + i % c * (w + gx), y: b.y + (q > 1 ? l * (h + gy) : (b.h - h) / 2), w, h, room: w + Math.min(gx * .68, gap * 1.6) }; });
}
// 路线卡的图摆在 b 里：能铺满就铺满；要裁掉一成二以上，就少裁一点，露出纸边，头尾的站不切掉
function place(im, b) { const a = b.w / im.width, c = b.h / im.height, k = Math.min(Math.max(a, c), Math.min(a, c) / .88), w = Math.min(b.w, im.width * k), h = Math.min(b.h, im.height * k); return { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h }; }
/* 路线卡：图在上头占满，结局那一句在图下面；没有那一句就把主题名写大。
   tell(字, 宽, 高, 最大) 回 {h}，由各套自己排字。回 {pic 图的框, text: {q, x, y}} */
function card(im, { said, title }, W, S, tell) {
  const E = W * .014; // 站离图边至少这么远
  const m = W * .035, w = W - m * 2, foot = S - W * .085, q = said ? tell(said, w, W * .24, W * .058) : title ? tell(title, w, W * .16, W * .105) : null;
  const top = foot - (q ? q.h + m * .9 : 0);
  const room = { x: m, y: m, w, h: top - m };
  return { pic: im.spots ? seat(im, room, S / 2, { side: E, top: E, bottom: E }, W * .008) : place(im, room), text: q && { q, x: m, y: foot - q.h - m * .2 } };
}
// 整跨页的画法按半页交：o.up 真画上半、假画下半、不给就两半一起。draw(半页, up) 里左上角是那半页的角
async function both(x, H, up, draw) { for (const u of up == null ? [true, false] : [!!up]) { x.save(); if (up == null && !u) x.translate(0, H); try { await draw(u); } finally { x.restore(); } } }

module.exports = { LEAST, lines, pack, each, wide, halves, cells, card, both };
