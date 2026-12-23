'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const DIR = '../../../pages/playrun/components/story-ending/';
const M = require(DIR + 'model.js'), F = require(DIR + 'flow.js'), D = require(DIR + 'draw.js'), S = require(DIR + 'deps.js').skin, { states } = require(DIR + 'demo.js');
const SCREENS = [[320, 568, 56, 0], [360, 640, 64, 0], [375, 667, 56, 0], [390, 844, 87, 34], [430, 932, 99, 34]];
const { LOOKS } = require('../../../pages/playrun/core/look.js');
const die = { kind: 'end', n: 16, total: 23, need: 22, ok: true };
const flat = (t) => t.join('').replace(/\s/g, '');

test('断句：引号里的句号不断开', () => {
  assert.deepEqual(M.split('窗台上有人说：「听得见。」他没有回头。'), ['窗台上有人说：「听得见。」', '他没有回头。']);
  assert.deepEqual(M.split('「阿禾的。不急，等你回来拿。」'), ['「阿禾的。不急，等你回来拿。」']);
  assert.deepEqual(M.split('“好。走吧。”她说。'), ['“好。走吧。”', '她说。']);
  assert.deepEqual(M.split('他写着「失物」两个字。'), ['他写着「失物」两个字。'], '引号不是句尾就不断');
});
test('断句：省略号、问号叹号连用算一处', () => {
  assert.deepEqual(M.split('等等……你听！？还有人。'), ['等等……', '你听！？', '还有人。']);
  assert.deepEqual(M.split('真的吗？！（没有。）好'), ['真的吗？！', '（没有。）', '好']);
  assert.deepEqual(M.split(''), []); assert.deepEqual(M.split('没有标点'), ['没有标点']);
});
test('断句和原型同一结果', () => {
  const split = (t) => { const o = []; let q = 0, s = ''; [...t].forEach((c, i, a) => { s += c; if ('「“『（'.includes(c)) q++; if ('」”』）'.includes(c)) q = Math.max(0, q - 1); if (!q && /[。！？!?…」”』]/.test(c) && (/[。！？!?…]/.test(c) || /[。！？…]/.test(a[i - 1] || '')) && !/[。！？!?…」”』）]/.test(a[i + 1] || '')) { o.push(s.trim()); s = ''; } }); if (s.trim()) o.push(s.trim()); return o; };
  Object.values(states).forEach((st) => (st.data ? st.data.lines : []).forEach((t) => assert.deepEqual(M.split(t), split(t))));
});
test('宠物名：五个都换得上，页面给了名字以页面为准', () => {
  assert.equal(M.fillPet('{pet}看着{pet}', '', 'gudu'), '咕嘟看着咕嘟'); assert.equal(M.fillPet('{pet}', '小黑', 'mian'), '小黑');
});
test('换行：不丢字，标点不在行首', () => {
  const t = '后来每年的这一天，都有人在那间早餐铺的窗台上放一枝水草，水是渡口的。';
  for (let w = 200; w < 380; w += 7) { const r = M.wrap(t, 21, w); assert.equal(r.join(''), t); r.forEach((q) => { assert.ok(!/^[，。、」]/.test(q), q); assert.ok(M.measure(q, 21) <= w); }); }
});

/* 五种屏 × 两版（加普通）× 最长文字 */
test('高度预算：每一屏一屏放下，正文不小于 15，不截断', () => {
  const s20 = '他把灯关了又开，对岸也跟着亮了一下又灭了。';
  const texts = { 样例: states.圆满.data.lines, 最长样例: states.最长遗憾.data.lines, 四句: [s20 + s20 + s20 + s20], 十二句: Array(12).fill(s20), 一句九十六字: ['水'.repeat(95) + '。'], 一句三百字: [('车开出去很远很远，').repeat(33) + '停了。'], 没标点三百字: ['水'.repeat(300)], 英文: ['The recorder kept playing on the windowsill until somebody across the river finally answered. Nobody ever asked who it was.'], 空: [] };
  let n = 0;
  SCREENS.forEach(([W, H, top, bottom]) => ['whole', 'regret', ''].forEach((version) => Object.keys(texts).forEach((k) => ['收下最后一张签', '收下《最后一件失物和它没有写完的那一张很长很长的签》的纪念'].forEach((take) => {
    const at = [W, H, version, k].join(' '), l = M.last({ W, H, top, bottom, version, lines: texts[k], die, take });
    assert.ok(l.h <= l.room && l.total <= H, at + ' ' + l.total);
    assert.ok(l.top >= top, at); assert.ok(l.take.h >= 44 && l.take.fs >= 15, at);
    l.paras.forEach((q) => { assert.ok(q.fs >= 15, at); assert.equal(q.die > 0, !!version && q.last, at); q.rows.forEach((r) => assert.ok(M.measure(r, q.fs) <= W - l.side * 2, at)); });
    assert.equal(flat(l.head.concat(l.paras.map((q) => q.text))), flat(texts[k]), at + ' 字不能少');
    assert.equal(flat(l.paras.map((q) => q.rows.join(''))), flat(l.paras.map((q) => q.text)), at);
    assert.ok(l.paras.length <= 4 && (l.paras.length > 0) === (texts[k].length > 0));
    n++;
  }))));
  assert.equal(n, 5 * 3 * 9 * 2);
});
test('遗憾一句比一句远；圆满不散', () => {
  const lines = ['一。二。三。四。'], at = (version) => M.last({ W: 390, H: 844, top: 87, bottom: 34, version, lines, take: '收下' }).paras.map((q) => q.mt);
  const r = at('regret'); assert.ok(r[1] < r[2] && r[2] < r[3], r.join()); const w = at('whole'); assert.equal(w[1], w[2]);
});
test('第一屏：五种屏、长短不一的话都放得下，画布不超过 1365', () => {
  ['走', '抱上录音机，给她送过河去', states.最长圆满.data.said.text, '水'.repeat(120)].forEach((text) => SCREENS.forEach(([W, H, top, bottom]) => {
    const box = M.soloBox({ W, H, top, bottom }), b = D.inkBox({ text }, box, false), at = W + ' ' + text.length;
    assert.ok(b.l.h <= box.height && b.l.w <= box.width + 1, at + ' ' + b.l.h + '/' + box.height); assert.ok(b.l.fs >= 15);
    [2, 3, 4].forEach((dpr) => { const k = D.scaleFor(b.w, b.h, dpr); assert.ok(b.w * k <= 1365.01 && b.h * k <= 1365.01); });
  }));
});

test('归一：版本只认 data.version；没给就是普通结局，没有骰子', () => {
  assert.equal(M.normalize(null), null);
  const m = M.normalize({ lines: '一句。', die }); assert.equal(m.version, ''); assert.equal(m.die, null); assert.deepEqual(m.lines, ['一句。']); assert.equal(m.said, null);
  assert.equal(M.normalize({ version: 'whole', die: { ok: false, total: 3 } }).version, 'whole', '骰子和版本对不上也不改版本');
  assert.equal(M.normalize({ name: '甲' }).take, '收下《甲》的纪念'); assert.equal(M.normalize({ said: { text: '  ' } }).said, null);
});
test('接口状态 → data', () => {
  const run = { echo: [{ stop: 8, text: '把门留着' }, { stop: 0, text: '支线的话' }], end: Object.assign({ final: true }, die), ending: { version: 'whole', replace: false, lines: ['好。'] } };
  const d = M.fromRun(run, { name: '甲', inks: { 8: { text: '把门留着', fs: 30, dwell: '12' } } });
  assert.equal(d.said.fs, 30); assert.deepEqual(d.lines, ['好。']); assert.equal(d.die.total, 23); assert.equal(d.still, false);
  assert.equal(M.fromRun({ ending: null }, {}), null);
  assert.equal(M.fromRun(Object.assign({}, run, { end: Object.assign({}, die, { final: false }) }), {}), null, '还没算定不显示');
  const p = M.fromRun(Object.assign({}, run, { ending: { version: 'plain', lines: [] } }), { closing: '原来的最后一段。', resumed: true });
  assert.equal(p.version, ''); assert.equal(p.die, null); assert.deepEqual(p.lines, ['原来的最后一段。']); assert.equal(p.still, true);
});
test('正文对比度 ≥ 4.5，四主题 × 五配色', () => {
  const lum = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  LOOKS.forEach((k) => ['default', 'red', 'yellow', 'blue', 'white'].forEach((p) => { const t = S.tone(k, p), a = lum(t.ink), b = lum(t.bg); assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5, k + p); }));
});

test('计时：最长的话加四句，从头到能点 ≤ 4 秒', () => {
  for (let c = 0; c <= 60; c++) for (let n = 0; n <= 4; n++) { const t = F.timeline({ solo: c > 0, chars: c, lines: n }), all = (c ? t.lead + t.write + t.hold : 0) + t.ready; assert.ok(all <= 4000, c + ' ' + n + ' ' + all); }
});
const flow = (o, tl) => F.create(Object.assign({ tl: F.timeline(Object.assign({ solo: true, chars: 12, lines: 2 }, tl)), solo: true, last: true }, o));
const runTo = (f, from, to) => { const out = []; for (let t = from; t <= to; t += 50) out.push(...f.tick(t)); return out; };
test('自己带过去；玩家先动手就停在那句话上，往上推才走', () => {
  let f = flow(); assert.deepEqual(f.start(0), []); assert.equal(f.s.at, 'solo'); assert.deepEqual(runTo(f, 0, 4000), ['drift', 'done']); assert.equal(f.s.at, 'last');
  f = flow(); f.start(0); f.touch(500); assert.deepEqual(runTo(f, 500, 5400), []); assert.equal(f.s.at, 'solo'); assert.equal(f.s.hint, 0); runTo(f, 5450, 5600); assert.equal(f.s.hint, 1, '五秒没动示范一次');
  assert.deepEqual(f.swipe(true, 6000), ['drift']); assert.deepEqual(runTo(f, 6000, 9000), ['done']);
});
test('点一下立即到最后；收下只有一次；示范每五秒一次、碰了重新数', () => {
  const f = flow(); f.start(0); assert.deepEqual(f.tap(300), ['drift', 'done']); assert.equal(f.s.at, 'last'); assert.equal(f.ink(300), 1); assert.deepEqual(f.tap(350), []);
  runTo(f, 350, 700); assert.equal(f.s.hint, 1); runTo(f, 750, 5550); assert.equal(f.s.hint, 1); runTo(f, 5600, 5700); assert.equal(f.s.hint, 2);
  f.touch(6000); runTo(f, 6000, 10950); assert.equal(f.s.hint, 2); runTo(f, 11000, 11050); assert.equal(f.s.hint, 3);
  assert.deepEqual(f.take(12000), ['memento']); assert.deepEqual(f.take(12001), []); assert.equal(f.due(), null); runTo(f, 12000, 30000); assert.equal(f.s.hint, 3);
});
test('最后一屏往下拉能回去看那句话，done 不会再发', () => {
  const f = flow(); f.start(0); f.tap(10); f.swipe(false, 900); assert.equal(f.s.at, 'solo'); assert.deepEqual(f.swipe(true, 1500), []); assert.equal(f.s.at, 'last'); assert.deepEqual(f.swipe(true, 2600), ['memento']);
});
