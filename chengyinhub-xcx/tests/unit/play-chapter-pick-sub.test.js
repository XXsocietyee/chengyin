// REV-AUTO(AUDIT-1122 L01-089 回归):选章行小字不能留一个悬空的「 · 」。
// proto/pop-1208:选章改成原型的居中弹窗(walk.js「切换章节」pop--list)。原型的行只有「第 N 章　章名」,
// 这里行尾只写状态一个词,地点数 / 里程不再拼在后面 —— 悬空分隔符从结构上不会再出现;本测试改为盯住这一点。
const test = require('node:test');
const assert = require('node:assert/strict');
const { chapterPickActs } = require('../../pages/play/utils/play-stage-pops.js');

const note = (state, card) => chapterPickActs([Object.assign({ meta: '第 1 章', title: '序章' }, card)], [state], 0, '')[0].note;

test('L01-089 已完成的 0 处地点章只写「已完成」,不留悬空分隔符', () => {
  assert.equal(note('completed', { nodeCount: 0, mileage: '' }), '已完成');
  assert.equal(note('completed', { nodeCount: 0, mileage: '1.2km' }), '已完成');
  assert.equal(note('completed', { nodeCount: 3, mileage: '1.2km' }), '已完成');
});

test('L01-089 未完成的章行尾不写字;锁定的写清楚状态', () => {
  assert.equal(note('open', { nodeCount: 0, mileage: '' }), '');
  assert.equal(note('open', { nodeCount: 2, mileage: '1.2km' }), '');
  assert.equal(note('locked', {}), '未解锁');
  assert.equal(note('visit', {}), '到访后解锁');
  for (const st of ['completed', 'open', 'locked', 'visit']) assert.doesNotMatch(note(st, { nodeCount: 0 }), /·/);
});

test('行文案照原型:「第 N 章　章名」;占位名(标题本身就是第 N 章)不重复序数', () => {
  assert.equal(chapterPickActs([{ meta: '第 2 章', title: '老银行' }], ['open'], 0, '')[0].text, '第 2 章\u3000老银行');
  assert.equal(chapterPickActs([{ meta: '', title: '第 2 章' }], ['open'], 0, '')[0].text, '第 2 章');
});
