'use strict';
// 仅用合成章节和内存回执。独立运行 node --test tests/playrun/dice-config-contract.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { publishIssue } = require('../../pages/publish/fabu/theme-dice-run.js');
const form = require('../../pages/publishkit/components/run-rules/form.js');
const preview = require('../../pages/publishkit/components/run-try/fake.js');
const stage = require('../../pages/publishkit/components/run-try/stage.js');
const { dress } = require('../../pages/playrun/components/run-stage/engine/dress.js');
const { bag } = require('../../pages/playrun/components/panel-items/index.js');
const ball = require('../../pages/playrun/components/run-ball/engine/fields.js');
const { RUN } = require('../../pages/playrun/components/run-ball/demo.js');
const { readbackIssue } = require('../../pages/publish/utils/publish/server-draft.js');
const contract = require('../../../contract/dice-run/rules.js');

function sample() {
  return {
    enabled: true, afterStop: 1, afterLine: 1, afterKey: 't1',
    side: { title: '支线', lines: ['测试段'] },
    petPaper: 'card', petStops: {
      1: { thing: 'clock', play: 'ask', ask: { items: [{ q: '问', say: '回应', give: { id: 'giftA', name: '甲' } }] } },
      2: { thing: 'rail', play: 'catch', count: 7, part: 'rope' },
    },
    safeStops: [1], noBallStops: [2], heal: { hp: 4, sta: 5, hits: 2 },
    loseGive: { mid: { id: 'giftB', name: '乙' }, end: { id: 'giftC', name: '丙' } },
    sayEnd: '默认', sayEndIf: { ok: '路上赢', no: '路上输' },
  };
}

let config;
global.Page = c => { config = c; };
global.getApp = () => ({
  globalData: {}, getAuthorization: () => '', getUserID: () => 0, getSession: () => ({ getRevision: () => 0 }),
  getNickname: () => '', getAvatar: () => '', getUserInfo: () => null, getToken: () => '',
  sendRequest() {}, tips() {}, getRequestErrorMessage: e => e.message,
});
global.wx = {
  getStorageSync() {}, setStorageSync() {}, removeStorageSync() {}, nextTick: fn => fn(),
  getSystemInfoSync: () => ({ windowWidth: 390 }), createMapContext: () => ({}), showToast() {}, pageScrollTo() {},
};
require('../../pages/publish/fabu/index.js');
delete global.Page;

function open(run = sample(), editScope = 'FULL') {
  const page = { ...config, data: structuredClone(config.data) };
  page.data.editingTopicId = '77';
  page.setData = function (patch, cb) {
    for (const [key, value] of Object.entries(patch)) {
      const parts = key.replace(/\[(\d+)\]/g, '.$1').split('.');
      const field = parts.pop();
      parts.reduce((obj, k) => obj[k], this.data)[field] = value;
    }
    if (cb) cb();
  };
  const ids = [1, 2, 3];
  const journeyRulesJson = JSON.stringify({ schemaVersion: 1, diceRun: run });
  page.applyEditingTopic({
    editScope, isDraft: editScope === 'FULL', tickets: [],
    topic: { id: 77, name: '合成主题', productType: 2, publishMode: 'pro', journeyRulesJson },
    chapters: [{
      id: 11, name: '合成章', required: 1,
      cmsTopicNodeList: ids.map(id => ({ id, name: '站' + id, nodeTime: 20 })),
      blocks: ids.flatMap(id => [
        { type: 'node', key: 'n' + id, nodeId: id },
        { type: 'text', key: 't' + id, content: '段' + id },
      ]),
    }],
  });
  page.openTopicDetail();
  assert.deepEqual(page.data.diceStops.map(s => s.name), ['站1', '站2', '站3']);
  return page;
}

function save(page) {
  const payload = page._buildSubmitPayload({ draft: true });
  assert.ok(payload);
  return { payload, run: JSON.parse(payload.journeyRules).diceRun };
}

function editClue(page) {
  const m = form.read(page.data.diceRun, page.data.diceStops);
  form.put(m, 'clue', '新线索');
  page.onDiceRunChange({ detail: { value: form.write(m) } });
}

test('只改线索保留完整宠物问话、两次赠物、条件台词和旧恢复值', () => {
  const input = sample();
  const page = open(input);
  editClue(page);
  const { run } = save(page);
  assert.equal(run.clue, '新线索');
  for (const key of ['petStops', 'petPaper', 'loseGive', 'sayEndIf', 'heal']) assert.deepEqual(run[key], input[key], key);
});

test('自由探索拖动第一站后，按实际提交的章节核对站点身份', () => {
  const page = open();
  const ch = page.data.formData.chapters[0];
  page._moveNodeToIndex(ch._localId, ch.nodes[0]._localId, 1);
  assert.deepEqual(page.data.formData.chapters[0].nodes.map(n => n.id), [2, 1, 3]);
  const { payload, run } = save(page);
  const id = n => payload.chapters[0].nodes[n - 1].id;
  const pets = Object.fromEntries(Object.entries(run.petStops).map(([n, p]) => [id(n), p.thing]));
  assert.deepEqual({ after: id(run.afterStop), safe: run.safeStops.map(id), noBall: run.noBallStops.map(id), pets },
    { after: 1, safe: [1], noBall: [2], pets: { 1: 'clock', 2: 'rail' } });
});

test('关闭掷骰时，草稿中超出当前站数的宠物配置仍须随稿保存', () => {
  const run = sample();
  run.enabled = false;
  run.petStops[7] = { thing: 'tree', play: 'hide', cover: 'tree' };
  const saved = save(open(run)).run;
  assert.equal(saved.enabled, false);
  assert.deepEqual(saved.petStops, run.petStops);
});

test('只改线索不能在发请求前抹掉其它对象的扩展字段', () => {
  const input = sample();
  input.future = 1;
  input.side.future = 2;
  input.heal.future = 3;
  const page = open(input);
  editClue(page);
  const { run } = save(page);
  assert.equal(run.clue, '新线索');
  assert.deepEqual([run.future, run.side.future, run.heal.future], [1, 2, 3]);
});

test('发送后才丢的字段由回读核对拦截，服务端补字段允许', () => {
  const input = sample();
  input.loseGive.mid.future = 1;
  const sent = { journeyRules: save(open(input)).payload.journeyRules };
  const back = JSON.parse(sent.journeyRules);
  const check = () => readbackIssue(sent, { isDraft: true, topic: { journeyRulesJson: JSON.stringify(back) }, chapters: [] }, true);
  back.diceRun.startNeed = 11;
  assert.equal(check(), '');
  delete back.diceRun.loseGive.mid.future;
  assert.match(check(), /旅程规则/);
});

// DiceRunRules.ask / give 对草稿允许缺栏，publishProblems 要求补齐。
for (const [field, omit] of [
  ['petStops.ask.items[].say', run => { delete run.petStops[1].ask.items[0].say; }],
  ['loseGive.end.name', run => { delete run.loseGive.end.name; }],
]) {
  test(field + ' 缺失时能存草稿，发布前应提示缺项', () => {
    const input = sample();
    omit(input);
    const page = open(input);
    const { run } = save(page);
    assert.deepEqual(run.petStops, input.petStops);
    assert.deepEqual(run.loseGive, input.loseGive);
    const { diceRun, diceStops, diceEndings, formData } = page.data;
    const errors = form.check(form.read(diceRun, diceStops), diceStops, diceEndings);
    assert.ok(Object.keys(errors).length || publishIssue(formData), field);
  });
}

for (const scope of ['WHITELIST', 'SELLING_FROZEN', 'NONE']) {
  test(scope + ' 范围不应把掷骰改动写入本机表单', () => {
    const page = open(sample(), scope);
    const before = page.data.formData.journeyRules;
    editClue(page);
    assert.equal(JSON.parse(page.data.formData.journeyRules).diceRun.clue, undefined);
    assert.equal(page.data.formData.journeyRules, before);
  });
}

// 两端走相同的两站。固定开局 10，路上与结尾可选 1 或 20，不用随机数。
function round() {
  const rules = sample();
  let face;
  const game = preview.create({ rules, pet: 'peng', die: () => face });
  const ref = contract.create({ ...rules, hasSide: true, hasClue: false, hasSideQuestion: false }, 2);
  function act(op, args = {}, n = 1) {
    face = n;
    contract.step(ref, { op, ...args }, () => face);
    const actual = preview.act(game, op, args);
    const expected = contract.view(ref);
    assert.equal(actual.canRoll, expected.canRoll);
    return { actual, expected };
  }
  act('start', { pet: 'peng' }, 10);
  const first = act('points', { hp: 4, sta: 6, luck: 0 });
  return { act, first };
}

test('玩家组件消费合同态，宠物交互不泄露礼物，掷输纪念品不占格且不能用或丢', () => {
  const { act, first } = round();
  const { leg } = dress({ name: 'run-pet-mode', data: {} }, first.expected);
  assert.equal(leg.carry, 'card');
  assert.equal(leg.ask.items[0].say, '回应');
  assert.ok(!('give' in leg.ask.items[0]));
  act('stop', { stop: 1 });
  act('roll', { at: 'mid' });
  const { expected } = act('accept', { at: 'mid' });
  const panel = bag({}, { ...expected, caps: contract.CAP }, { nodes: [], art: () => '' });
  assert.equal(panel.used, 0);
  assert.deepEqual(panel.items.map(i => [i.name, i.slotCost, i.canUse, i.canDiscard]), [['乙', 0, false, false]]);
});

test('预览当前站应使用合同的 leg，问话赠物不提前展示', () => {
  const { first: { expected, actual } } = round();
  assert.equal(expected.leg.play, 'ask');
  assert.ok(!('give' in expected.leg.ask.items[0]));
  assert.deepEqual(actual.leg, expected.leg);
});

test('两次掷输只在各自确认后进包，重复确认不重复发放', () => {
  const { act } = round();
  const seen = [], wanted = [];
  for (const [stop, at] of [[1, 'mid'], [2, 'end']]) {
    act('stop', { stop });
    for (const op of ['roll', 'accept', 'accept']) {
      const { actual, expected } = act(op, { at });
      seen.push(actual.items.map(i => [i.from, i.id, i.in]));
      wanted.push(expected.items.map(i => [i.from, i.id, i.in]));
    }
  }
  assert.deepEqual(wanted.map(items => items.length), [0, 1, 1, 1, 2, 2]);
  assert.deepEqual(seen, wanted);
});

for (const win of [true, false]) {
  test('试玩结尾按路上结果读取 sayEndIf.' + (win ? 'ok' : 'no'), () => {
    const { act } = round();
    act('stop', { stop: 1 });
    const { actual } = act('roll', { at: 'mid' }, win ? 20 : 1);
    assert.equal(actual.mid.ok, win);
    if (!win) act('accept', { at: 'mid' });
    const end = act('stop', { stop: 2 }).actual;
    assert.equal(end.canRoll, 'end');
    assert.equal(stage.view(end, stage.blankPlay()).say, win ? '路上赢' : '路上输');
  });
}

test('旧恢复配置仍能合并提交，当前玩家按 healTo.ball 分场，每场只补一点', () => {
  const old = ball.job(RUN.oldAll), current = ball.job(RUN.all);
  assert.deepEqual(ball.pay(old), { what: 'all', seq: 3 });
  assert.deepEqual(old.parts.map(p => p.n), [2, 3]);
  assert.deepEqual(ball.pay(current), { what: 'hp', seq: 1, ball: 1 });
  assert.deepEqual(current.parts.map(p => p.n), [1]);
  assert.equal(current.need, 60);
});

test('同一配置归零，试玩占位、试玩组件与当前玩家的次数和恢复量应一致', () => {
  const game = preview.create({ rules: sample(), pet: 'peng' });
  const zero = preview.jump(game, 'zero', 'hp');
  const flat = stage.view(zero, stage.blankPlay()).ball;
  const live = ball.job(zero);
  const current = ball.job({ ...zero, healTo: { ...zero.healTo, ball: RUN.hp.healTo.ball } });
  const healed = preview.act(game, 'heal', ball.pay(live));
  assert.deepEqual({ flat: flat.need, live: live.need, hp: healed.stat.hp },
    { flat: current.need, live: current.need, hp: current.parts[0].n });
});
