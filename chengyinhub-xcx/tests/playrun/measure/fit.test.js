'use strict';
/* 宠物的话一个字都不许被切：每一句 × 五只 × 四种屏宽 × 微信字体标准和最大 × 四套字体，字的边都在框里；最多四行、不小于 13、不出「…」、拆开也一字不少。
   「真的多宽」取 table.json（真字体在浏览器里量的），不是 core/measure.js 自己算的。四套外观的气泡用同一份大小，外观只在 dom.test.js 里过。不是真机。 */
const test = require('node:test'), A = require('node:assert/strict'), T = require('./table.json'), { PETS, texts, A40, A80 } = require('./corpus.js');
const P = '../../../pages/playrun/', M = require(P + 'core/measure.js'), duel = require(P + 'components/run-duel/engine/bubble.js').layout, { layout, web } = require(P + 'components/run-pet/bubble.js'), { bubble } = require(P + 'components/run-ground/talk.js'), BL = require(P + 'components/run-ball/engine/layout.js'), BJ = require(P + 'components/run-ball/engine/fields.js').job(require(P + 'components/run-ball/demo.js').RUN.hp);
const real = (font, t, size, w) => { let n = 0; for (const s of t.match(/\d+|\D+/g) || []) for (const c of s) { const v = T[`${font}|${/\d/.test(c) ? 800 : w}`][c]; n += v === undefined ? 1 : v; } return n * size; };
/* 照这套字体量字的假画布 */
const pen = font => ({ font: '', measureText(t) { const [, w, z] = /^(\d+) ([\d.]+)px/.exec(this.font); let n = 0; for (const c of t) { const v = T[`${font}|${w}`][c]; n += v === undefined ? 1 : v; } return { width: n * z }; } });
const FONTS = ['ios', 'android', 'noto', 'wqy'], WIDE = [360, 390, 407, 430], ALL = [...new Set(PETS.flatMap(texts))], squash = s => s.replace(/\s/g, '');
const DOT = { right: 98, max: 86, size: 14, lh: 1.35, pad: [6, 8] }, SIDE = { left: 130, bottom: 55, max: 149 };
const ground = (t, W, kind, top, body) => { const b = bubble(t, { x: W / 2, top, body, W, H: 844, kind }), q = { ...b, l: b.left, lh: 1.5 }; A.ok(b.top + b.h <= top + body * 0.05 + 0.5 || b.top >= top + body * 0.5 - 1 || b.left >= W / 2 + body * 0.3 - 1 || b.left + b.w <= W / 2 - body * 0.3 + 1, `盖脸 ${kind} ${W} ${t}`); return q; };
const PLACES = {
  掷骰: { w: 500, f: (t, W) => { const b = duel(t, { W, bottom: 300, top: 60, cap: { left: W - 97, bottom: 90 } }); A.ok(b.right <= W - 12); return { ...b, l: b.right - b.w }; } },
  故事角落: { w: 600, f: (t, W) => layout(t, { x: W - 57.5, y: 823, tall: 93, W, H: 844, place: 'head' }) },
  做题旁边: { w: 600, f: (t, W) => layout(t, { x: W - 73, y: 746, tall: 95, W, H: 844, place: 'side' }) },
  做题气泡: { w: 600, f: (t, W) => web(t, null, { x: W - 70, y: 748, s: 0.92, W, H: 844 }) },
  句号那题: { w: 600, f: (t, W) => web(t, DOT, { x: W - 90, y: 800, s: 0.9, W, H: 844 }) },
  左边那只: { w: 600, f: (t, W) => web(t, SIDE, { x: 60, y: 800, s: 0.72, W, H: 844 }) },
  继续上面: { w: 600, f: (t, W) => layout(t, { x: W - 41.5, y: 780, tall: 60, W, H: 844, place: 'low', box: { max: W - 63, right: 35, least: 104, bottom: 120, roof: 230 } }) },
  地面掷骰: { w: 500, f: (t, W) => ground(t, W, '', 330, 200) },
  宠物模式: { w: 500, f: (t, W) => ground(t, W, 'pop', 420, 230) },
  小游戏: { w: 500, f: (t, W) => ground(t, W, 'small', 300, 230) },
  占满屏: { w: 500, f: (t, W) => ground(t, W, 'pop', 190, 420) },
  恢复球: { w: 600, f: (t, W) => { const l = BL.layout(W, 844, 2, BJ), b = BL.talkAt(l, t); return { lines: b.lines, size: b.size, w: b.wide, h: b.high, px: 18, py: 13, lh: 1.5, text: b.text, rest: b.rest, l: b.l * l.k }; } }
};
/* 一句话一路说完，回每一屏。bad 收毛病 */
function say(place, text, W, font, bad) {
  const q = PLACES[place], out = []; let left = text;
  while (left) {
    const b = q.f(left, W), tag = `${place} ${W} ${font} ${M.big()} 「${b.lines.join('/')}」`; out.push(b); if (out.length > 9) { bad.push(tag + ' 说不完'); break; }
    const need = Math.max(...b.lines.map(l => real(font, l, b.size, q.w))) + b.px * 2, lh = b.lh > 5 ? b.lh : b.size * (b.lh || 1.4), high = b.lines.length * lh + b.py * 2;
    if (need > b.w + 0.01) bad.push(`${tag} 字宽 ${need.toFixed(1)} 框 ${b.w}`); if (high > b.h + 0.02) bad.push(`${tag} 字高 ${high} 框 ${b.h}`); if (b.lines.length > 4) bad.push(tag + ' 五行'); if (b.size < 13) bad.push(tag + ' 字 ' + b.size); if (b.l < 11.5 || b.l + b.w > W - 11.5) bad.push(`${tag} 离屏边 ${b.l} ${W - b.l - b.w}`);
    if (squash(b.lines.join('')) !== squash(b.text)) bad.push(tag + ' 少了字'); left = b.rest;
  }
  if (squash(out.map(b => b.text).join('')) !== squash(text)) bad.push(`${place} 「${text}」拆开对不上`); return out;
}
const run = (font, measured) => { const bad = []; let n = 0; for (const k of [1, 1.3]) { M.usePen(measured ? pen(font) : null); M.setBig(k); for (const p of Object.keys(PLACES)) for (const W of WIDE) for (const t of ALL) { say(p, t, W, font, bad); n++; } } M.usePen(null); M.setBig(1); return [bad, n]; };
for (const f of FONTS) {
  test(`量着排：${f}`, () => { const [bad, n] = run(f, true); A.deepEqual(bad.slice(0, 12), [], `${n} 句里 ${bad.length} 句不对`); A.ok(n > 40000, String(n)); });
  test(`量不了、靠估：${f}`, () => { const [bad, n] = run(f, false); A.deepEqual(bad.slice(0, 12), [], `${n} 句里 ${bad.length} 句不对`); });
}
test('40 字一次说得完或拆成两句，80 字两三句；都在句号逗号那儿断', () => { for (const k of [1, 1.3]) { M.usePen(pen('ios')); M.setBig(k); for (const p of ['掷骰', '故事角落']) for (const W of WIDE) for (const [t, most] of [[A40, 2], [A80, 3]]) { const o = say(p, t, W, 'ios', []); A.ok(o.length <= most, `${p} ${W} ${k} ${o.length}`); o.slice(0, -1).forEach(b => A.match(b.text, /[，。！？]$/)); } } M.usePen(null); M.setBig(1); });
test('把旧的估法放回去，这张表会红', () => { const old = c => (/[\x20-\x7e]/.test(c) ? (/[ ilj.,;:!'|]/.test(c) ? 0.3 : /[mwMW@]/.test(c) ? 0.9 : c === '1' ? 0.5 : 0.58) : 1), n = t => [...t].reduce((a, c) => a + old(c), 0); let red = 0; for (const t of ALL) for (const f of FONTS) if (real(f, t, 16, 500) > Math.ceil(n(t) * 16)) red++; A.ok(red > 0); });
test('故事角落，字调到最大：画出来比量的宽 4%，离屏边也还有 11', () => {
  const bad = []; M.usePen(pen('wqy')); M.setBig(1.3);
  for (const W of WIDE) for (const t of ALL.concat(A40, A80, '给信得过的人打个电话，或者拨 12356，有人会听你说。')) for (const b of say('故事角落', t, W, 'wqy', bad)) { const l = b.l - 0.045 * (b.w - 2 * b.px); if (l < 11) bad.push(`${W} ${l.toFixed(1)} ${b.lines.join('/')}`); }
  M.setBig(1); A.deepEqual(bad, []);
});
