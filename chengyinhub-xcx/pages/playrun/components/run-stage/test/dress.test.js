const test = require('node:test'), assert = require('node:assert'), { dress } = require('../engine/dress.js');
const PART = { name: 'run-pet-mode', data: { focus: 'pet' } }, LEG = { stop: 4, thing: 'rail', part: 'rope', play: 'catch', count: 7, paper: 'card' };
const go = (run, page) => dress(PART, { deeds: [], road: { over: false }, ...run }, page);

test('服务器给的这一站进得了宠物模式：故事页什么都不给，也有东西、能玩', () => {
  const d = go({ leg: LEG });
  assert.deepStrictEqual(d, { focus: 'pet', leg: { ...LEG, carry: 'card', arrived: true } });
});
test('故事页给了米数：照它的，没到就是没到；到了也认', () => {
  assert.deepStrictEqual(go({ leg: LEG }, { petMode: { way: { m: 120, m0: 300, turn: 30 } } }).leg, { ...LEG, carry: 'card', arrived: false, m: 120, m0: 300, turn: 30 });
  assert.strictEqual(go({ leg: LEG }, { petMode: { way: { m: 120, arrived: true } } }).leg.arrived, true);
});
test('做成过的站不再刨、不再玩', () => {
  const { got, done } = go({ leg: LEG, deeds: [1, 4] }).leg;
  assert.deepStrictEqual([got, done], [true, true]);
  assert.strictEqual(go({ leg: LEG, deeds: [1] }).leg.done, undefined);
});
test('没配、走完了：只剩宠物和一块地；走完了告诉它', () => {
  assert.deepStrictEqual(go({ leg: null }), { focus: 'pet' });
  assert.deepStrictEqual(go({ road: { over: true } }), { focus: 'pet', over: true });
});
test('纪念卡上站着选中的宠物：圆满高兴，遗憾难过；页面给了就用页面的', () => {
  const card = (version, page) => dress({ name: 'run-card', data: {} }, { ending: { version, lines: ['灯还开着。'] }, echo: [] }, page).pet;
  assert.deepStrictEqual([card('whole'), card('regret'), card('')], [{ mood: 'cheer' }, { mood: 'sad' }, { mood: 'cheer' }]);
  assert.deepStrictEqual(card('whole', { card: { pet: { id: 'mian', mood: 'sad' } } }), { id: 'mian', mood: 'sad' });
});
test('手机倾斜：只在纪念卡那一屏从故事页递到卡上，别的时候给空', () => {
  const fs = require('node:fs'), path = require('node:path'), read = f => fs.readFileSync(path.join(__dirname, '../../../../..', f), 'utf8');
  assert.match(read('pages/play/index.wxml'), /<run-stage id="diceStage"[^>]* tilt="\{\{dice\.scene === 'card' \? tilt : ''\}\}"/);
  assert.match(read('pages/playrun/components/run-stage/index.wxml'), /<run-card [^>]*tilt="\{\{tilt\}\}"/);
  assert.match(read('pages/playrun/components/run-card/index.wxml'), /tilt="\{\{reduced \? '' : tilt\}\}" change:tilt="\{\{turn\.tilt\}\}"/);
});
