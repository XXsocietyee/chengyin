'use strict';
// 后端 #696 新给的字段：place.afterPara（第几段）、say.end 可以没有。故事页、按钮版、编辑页读法要一样。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const X = path.resolve(__dirname, '../..');
const place = require(path.join(X, 'pages/playrun/story/place.js'));
const plain = require(path.join(X, 'pages/play/utils/dice-plain.js'));
const view = require(path.join(X, 'pages/playrun/components/run-stage/engine/view.js'));
const form = require(path.join(X, 'pages/publishkit/components/run-rules/form.js'));

const text = (bk, t) => ({ kind: 'text', bk, text: t });
const PARAS = [text('b1', '开头'), { kind: 'stopdone', nodeId: 9 }, text('b2', '一'), text('b2', '二'), text('b2', '三'), text('b3', '后面'), { kind: 'stop', nodeId: 10 }, text('b4', '下一站后')];
const run = (at) => ({ answers: [{ stop: 1, nodeId: 9 }], road: { over: false }, canRoll: 'mid', mid: null, place: { afterStop: 1, afterLine: 1, afterChapter: '', afterKey: 'b2', ...at } });

for (const [name, midAt] of [['故事页', place.midAt], ['按钮版', plain.midAt]]) {
  test(`${name}：骰子放在那一块的第几段后面`, () => {
    for (const chapter of ['', '7']) {
      const at = (afterPara) => midAt(run({ afterChapter: chapter, ...(afterPara ? { afterPara } : {}) }), PARAS, '7');
      assert.deepEqual([at(1), at(2), at(3)], [2, 3, 4]);
      assert.equal(at(), 4, '没写就是最后一段');
      assert.equal(at(9), 4, '发布以后那一块改短了，还放在它的最后一段');
    }
  });
}

test('作者没写结尾那句：文字版和按钮版都说宠物自己的话', () => {
  const end = '最后一次，我陪你掷。';
  const r = { phase: 'ROAD', canRoll: 'end', zero: [], place: {}, road: { over: true }, end: null, say: { lead: '', start: '', mid: '' } };
  assert.deepEqual(plain.due(r).text, [end]);
  assert.deepEqual(plain.due({ ...r, say: { ...r.say, end: '来吧。\n别躲。' } }).text, ['来吧。', '别躲。']);
  const s = { scene: 'duel', step: 'wait', kind: 'end', run: r, broken: { 'run-duel': true }, tasks: {} };
  assert.equal(view.still(s).text, end);
  assert.equal(view.still({ ...s, run: { ...r, say: { ...r.say, end: '来吧。' } } }).text, '来吧。');
});

const STOPS = [
  { name: '钟表铺', lines: [{ chapter: 'c1', key: 'b1', text: '钟停了。\n\n  只有一只还在走。\n你听见脚步声。' }, { chapter: 'c1', key: 'b2', text: '灯亮了。' }] },
  { name: '码头', end: true, lines: [] },
];
const saved = (more) => ({ enabled: true, afterStop: 1, afterLine: 1, afterChapter: 'c1', afterKey: 'b1', ...more });
const pick = (value, i) => { const m = form.read(value, STOPS), r = form.view(m, STOPS, []).lineRows[i]; form.placeAt(m, STOPS, 1, r.i, r.para); return form.write(m); };

test('编辑页：一段一行，选到哪段存哪段，再打开还在', () => {
  const v = form.view(form.read(saved({ afterPara: 2 }), STOPS), STOPS, []);
  assert.deepEqual(v.lineRows.map((r) => [r.text, r.on]), [['钟停了。', false], ['只有一只还在走。', true], ['你听见脚步声。', false], ['灯亮了。', false]]);
  assert.equal(new Set(v.lineRows.map((r) => r.id)).size, 4, '列表的键不重复');
  assert.equal(v.lineText, '只有一只还在走。');
  assert.equal(form.write(form.read(saved({ afterPara: 3 }), STOPS)).afterPara, 3, '没动过的原样存回去');
  assert.equal(pick(saved(), 0).afterPara, 1);
  const last = pick(saved({ afterPara: 1 }), 2);
  assert.ok(!('afterPara' in last), '选最后一段就不写');
  assert.equal(form.view(form.read(last, STOPS), STOPS, []).lineRows[2].on, true);
  const other = pick(saved({ afterPara: 3 }), 3);
  assert.deepEqual([other.afterKey, 'afterPara' in other], ['b2', false], '换到别的块，旧的段号不能跟过去');
});

test('编辑页：那一块改短了，段号对不上要重选', () => {
  const m = form.read(saved({ afterPara: 4 }), STOPS);
  assert.match(form.check(m, STOPS, []).line, /重新选/);
  assert.equal(form.view(m, STOPS, []).lineText, '');
});

test('编辑页：结尾那句的默认和手机说的一样，没改就不写进去', () => {
  const m = form.read(saved(), STOPS);
  assert.equal(m.sayEnd, '最后一次，我陪你掷。');
  assert.equal(form.write(m).sayEnd, '');
});
