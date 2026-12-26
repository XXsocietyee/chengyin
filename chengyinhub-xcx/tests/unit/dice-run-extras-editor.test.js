'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const page = require('../../pages/publish/fabu/theme-dice-run.js');
const refs = require('../../pages/publish/fabu/theme-dice-refs.js');
const { errors } = require('../../pages/publish/fabu/theme-dice-extras.js');
const form = require('../../pages/publishkit/components/run-rules/form.js');
const fake = require('../../pages/publishkit/components/run-try/fake.js');
const stage = require('../../pages/publishkit/components/run-try/stage.js');
const game = require('../../pages/playrun/components/run-pet-mode/games/index.js');
const ball = require('../../pages/playrun/components/run-ball/engine/fields.js');
const dir = path.resolve(__dirname, '../../pages/publishkit/components/run-rules');
let cfg;
global.Component = c => { cfg = c; };
require(path.join(dir, 'index.js'));
delete global.Component;

const stops = ['甲', '乙', '丙'].map(name => ({ name, lines: [{ key: name, text: '示例' }] }));
const chapters = order => [{ id: 1, nodes: order.map(name => ({ _localId: name, name })),
  blocks: order.flatMap(name => [{ type: 'node', nodeKey: name }, { type: 'text', key: name, content: '示例' }]) }];
const event = (key, value, i) => ({ currentTarget: { dataset: { key, i } }, detail: { value } });
function mount(value = { enabled: true }, readonly = false) {
  const data = { ...structuredClone(cfg.data), value, readonly, stops, endings: [], pet: 'mian', pics: [{ url: '/demo.png', alt: '图' }] };
  const watch = Object.values(cfg.observers)[0];
  const changes = [];
  const vm = {
    data, ...cfg.methods, setData(patch, done) { Object.assign(data, patch); if (done) done(); },
    triggerEvent(name, detail) {
      if (name !== 'change') return;
      changes.push(detail.value);
      data.value = detail.value;
      sync();
    },
  };
  function sync() {
    data.problems = errors(data.value, stops.length);
    watch.call(vm, data.value);
  }
  sync();
  vm.onOpen();
  const field = key => data.fields.find(x => x.key === key);
  const edit = (key, v) => {
    const f = field(key);
    assert.ok(f, key);
    if (f.type === 'text') { vm.onText(event('extra:' + key, v)); vm.onBlur(); return; }
    const i = f.options && f.options.findIndex(o => o.id === v);
    if (f.options) assert.ok(i >= 0, key + '/' + v);
    vm.onExtra(event(key, v, i));
  };
  return { data, vm, changes, field, edit, open: k => vm.onFold(event(k)) };
}
test('逐站点选覆盖玩家组件的全部玩法，切换时只清理不再适用的字段', () => {
  const { open, edit, field, data } = mount({ enabled: true, petStops: { 1: { extension: 8 } } });
  open('petPaper');
  edit('petPaper', 'ticket');
  open('petStops.1');
  const play = 'petStops.1.play';
  assert.deepEqual(field(play).options.slice(1).map(x => x.id).sort(), game.list().sort());
  edit('petStops.1.word', '示例');
  edit('petStops.1.thing', 'clock');
  edit('petStops.1.part', 'coin');
  for (const g of game.list()) {
    edit(play, g);
    if (g === 'toss' || g === 'catch') {
      edit('petStops.1.count', 20);
      edit('petStops.1.item', 'sketch');
    }
    if (g === 'hide') edit('petStops.1.cover', 'tree');
    if (g === 'd20') { edit('petStops.1.dc:dc'); edit('petStops.1.dc', 2); }
    if (g !== 'ask') assert.deepEqual(data.problems, {});
    const s = data.value.petStops[1];
    assert.equal(s.play, g);
    assert.equal(s.word, undefined);
    assert.equal(s.extension, 8);
    assert.equal(s.count, ['toss', 'catch'].includes(g) ? 20 : undefined);
    assert.equal(s.cover, g === 'hide' ? 'tree' : undefined);
    assert.equal(s.dc, g === 'd20' ? 2 : undefined);
  }
  edit(play, '');
  assert.deepEqual(data.value.petStops[1], { extension: 8, thing: 'clock', part: 'coin' });
  edit('petStops.1:remove');
  assert.equal(data.value.petStops, undefined);
  assert.equal(data.value.petPaper, 'ticket');
});

test('问话、回应、赠物、回声从空表填完，重排、保存、重开、只读试玩隔离', () => {
  const { vm, data, edit, open, field } = mount();
  open('petStops.1');
  edit('petStops.1.play', 'ask');
  assert.match(data.problems['petStops.1'], /问话/);
  const items = 'petStops.1.ask.items', a = items + '.0', b = items + '.1';
  edit('petStops.1.ask.open', '你好');
  edit('petStops.1.ask.more', '再聊聊');
  edit(a + '.q', '甲');
  edit(a + '.say', '乙');
  for (let i = 0; i < 3; i++) {
    edit(a + '.back:add');
    edit(a + '.back.' + i + '.t', '回应' + i);
    edit(a + '.back.' + i + '.say', '回话' + i);
  }
  assert.ok(!field(a + '.back:add'));
  edit(a + '.back.1:up');
  edit(a + '.back.2:remove');
  edit(a + '.give:give');
  edit(a + '.give.name', '{pet}的笔');
  edit(a + '.give.img', '/demo.png');
  edit(a + '.give.stat', 'luck');
  edit(a + '.give.d', 3);
  edit(items + ':add');
  assert.ok(!field(b + '.give:give'));
  edit(b + '.q', '丙');
  edit(b + '.say', '丁');
  edit(b + ':up');
  const gift = data.value.petStops[1].ask.items[1].give;
  assert.equal(gift.d, 3);
  assert.equal(data.value.petStops[1].ask.items[1].back[0].t, '回应1');
  for (const at of ['mid', 'end']) {
    const k = 'loseGive.' + at;
    open(k);
    edit(k + ':give');
    assert.ok(!field(k + '.stat'));
    edit(k + '.name', at);
  }
  open('sayEndIf');
  edit('sayEndIf.ok', '好');
  vm.onText(event('extra:sayEndIf.no', '再见'));
  vm.onClose();
  assert.equal(new Set([gift.id, data.value.loseGive.mid.id, data.value.loseGive.end.id]).size, 3);
  assert.deepEqual(data.problems, {});
  const original = chapters(['甲', '乙', '丙']);
  const draft = { chapters: chapters(['乙', '甲', '丙']), diceRefs: refs.current(original), journeyRules: JSON.stringify({ other: 1, diceRun: data.value }) };
  const raw = JSON.parse(page.rulesForSave(draft));
  assert.equal(raw.other, 1);
  assert.equal(page.publishIssue(draft), '');
  assert.deepEqual(raw.diceRun.petStops, { 2: data.value.petStops[1] });
  assert.deepEqual(raw.diceRun.sayEndIf, { ok: '好', no: '再见' });
  const read = mount(raw.diceRun, true);
  read.open('petStops.2');
  assert.equal(read.field('petStops.2.ask.items.1.give.img').value, '图');
  read.edit('petStops.2.play', 'turn');
  read.edit('petStops.2.ask.items.1.q', '不写入');
  read.edit('petStops.2:remove');
  read.vm.onPetTry();
  const p = read.data.preview;
  assert.ok(game.can(p.data.leg));
  assert.ok(!p.data.leg.ask.items[1].give);
  const act = (type, payload) => read.vm.onPetAct({ detail: { type, payload: { ...payload, stop: 2 } } });
  act('pet.ask', { i: 1 });
  act('pet.ask', { i: 1 });
  act('pet.play', { win: true });
  act('pet.play', { win: true });
  assert.deepEqual(read.data.preview.run.items.map(x => x.name), ['绵绵的笔']);
  assert.deepEqual(read.data.preview.run.deeds, [2]);
  read.vm.onPetDone();
  read.vm.onPetTry();
  assert.deepEqual(read.data.preview.run.items, []);
  assert.equal(read.changes.length, 0);
});

test('校验与发布共用规则，草稿保留未填完的句子，关闭后不拦发布', () => {
  const ask = { play: 'ask', ask: { items: [{ q: '问', say: '答', give: { id: 'gift', name: '纸' } }] } };
  const gift = { id: 'm', name: '笔' };
  const invalid = [
    { play: 'other' }, { thing: 'clock', word: '字' }, { word: '一二三四五' }, { play: 'turn', dc: 3 },
    { play: 'catch', count: 2 }, { play: 'toss', count: 21 }, { play: 'catch', item: 'none' },
    { play: 'd20', dc: 2.5 }, { play: 'hide', cover: 'gate' }, { play: 'ask' },
    ...[[], [{}], [{ q: '问' }], [{ q: '问', say: '答', back: [{}] }], Array(11).fill({ q: '问', say: '答' }),
      Array(2).fill(ask.ask.items[0]), [{ q: '问', say: '答', give: { ...gift, stat: 'hp', d: 4 } }]].map(items => ({ play: 'ask', ask: { items } })),
  ];
  for (const s of invalid) assert.ok(errors({ petStops: { 1: s } }, 1)['petStops.1']);
  for (const v of [{ id: 'gift' }, { id: 'hand' }, { id: 'cake' }, { id: 'e' }, { id: '' }, { stat: 'luck' }, { img: '//invalid' }, { name: '笔'.repeat(13) }]) {
    assert.ok(errors({ petStops: { 1: ask }, loseGive: { mid: { ...gift, ...v }, end: { id: 'e', name: '末' } } }, 1)['loseGive.mid'] ||
      v.id === 'e' && errors({ loseGive: { mid: v, end: { ...gift, id: 'e' } } }, 1)['loseGive.end']);
  }
  assert.ok(errors({ sayEndIf: { no: '字'.repeat(601) } }, 1).sayEndIf);
  const diceRun = { enabled: true, petStops: { 1: { play: 'ask', ask: { items: [{}] } } } };
  const draft = { journeyRules: JSON.stringify({ diceRun }), chapters: chapters(['甲', '乙']) };
  assert.match(page.publishIssue(draft), /第 1 站/);
  assert.deepEqual(JSON.parse(page.rulesForSave(draft)).diceRun.petStops, diceRun.petStops);
  diceRun.enabled = false;
  assert.equal(page.publishIssue({ ...draft, journeyRules: JSON.stringify({ diceRun }) }), '');
});

test('改别的字段不丢旧恢复设置和多层扩展，清空可选项不留空壳', () => {
  const value = { enabled: true, custom: [1], heal: { hp: 4, sta: 1, hits: 6, extra: 7 },
    side: { title: '支线', lines: ['文'], extra: 2 }, bad: [{ endingId: 'keep', lines: ['文'], extra: 3 }],
    petStops: { 1: { play: 'ask', ask: { items: [{ q: '问', say: '答', extra: 4 }] } } },
    sayEndIf: { no: '甲', extra: 5 }, loseGive: { mid: { id: 'm', name: '笔', extra: 6 } } };
  const { edit, open, data } = mount(value);
  open('sayEndIf');
  edit('sayEndIf.no', '');
  assert.deepEqual(data.value.sayEndIf, { extra: 5 });
  for (const k of ['custom', 'heal', 'bad', 'petStops', 'loseGive']) assert.deepEqual(data.value[k], value[k]);
  assert.equal(data.value.side.extra, 2);
  open('loseGive.mid');
  edit('loseGive.mid:remove');
  assert.ok(!data.value.loseGive);
  const wxml = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8');
  assert.doesNotMatch(wxml, /onHeal|每一格撞几下/);
  assert.match(wxml, /60 进度恢复 1 点/);
  assert.deepEqual(form.write(form.read(value, stops)).heal, value.heal);
});

test('试玩按最终输赢送一次物品并切换回声，恢复球和玩家读同一份参数', () => {
  const rules = { enabled: true, afterStop: 1, clue: '示例', midNeed: 26, endNeed: 30, heal: { hp: 5, sta: 5, hits: 6 },
    sayEnd: '默认', sayEndIf: { ok: '通过', no: '{pet}再试' }, loseGive: { mid: { id: 'm', name: '笔' }, end: { id: 'e', name: '纸' } } };
  const newGame = n => fake.create({ rules, pet: 'mian', die: () => n });
  const g = newGame(6);
  assert.equal(fake.jump(g, 'mid').canRoll, 'mid');
  const rolling = fake.act(g, 'roll', { at: 'mid' });
  assert.equal(rolling.say.end, '', '结尾前不下发台词');
  const fallback = fake.create({ rules: { ...rules, sayEndIf: {} }, die: () => 6 });
  assert.equal(fake.jump(fallback, 'end').say.end, '默认');
  assert.deepEqual(rolling.items, []);
  fake.act(g, 'accept', { at: 'mid' });
  const lost = fake.act(g, 'accept', { at: 'mid' });
  assert.equal(lost.say.end, '');
  assert.deepEqual(lost.items.map(x => x.id), ['m']);
  assert.equal(fake.act(g, 'stop', { stop: 2 }).say.end, '绵绵再试');
  fake.act(g, 'roll', { at: 'end' });
  const end = fake.act(g, 'accept', { at: 'end' });
  assert.deepEqual(end.items.map(x => x.from), ['mid', 'end']);
  assert.ok(stage.view(end, stage.blankPlay()).lines.includes('获得「纸」'));
  const won = newGame(20);
  fake.jump(won, 'mid');
  assert.equal(fake.act(won, 'roll', { at: 'mid' }).say.end, '');
  assert.equal(fake.act(won, 'stop', { stop: 2 }).say.end, '通过');
  const zero = newGame(20);
  const run = fake.jump(zero, 'zero', 'sta'), job = ball.job(run);
  assert.deepEqual([job.need, job.parts[0].n], [60, 1]);
  const pay = ball.pay(job, false);
  assert.equal(fake.act(zero, 'heal', pay).stat.sta, 1);
  assert.equal(fake.act(zero, 'heal', pay).stat.sta, 1);
  const old = newGame(20);
  fake.jump(old, 'zero', 'sta');
  assert.equal(fake.act(old, 'heal', { what: 'sta', seq: 0 }).stat.sta, 5);
});

test('失效站号可清除，扩展空值不丢，整份配置按 UTF-8 字节数提示', () => {
  const value = { enabled: true, future: { empty: '' }, petStops: { 1: { play: 'turn', note: '' }, 9: { play: 'hide' } } };
  const { data, open, edit } = mount(value);
  assert.ok(data.problems['petStops.9']);
  open('orphan:9');
  edit('orphan:9:remove');
  const draft = { chapters: chapters(['甲', '乙', '丙']), journeyRules: JSON.stringify({ diceRun: data.value }) };
  const saved = JSON.parse(page.rulesForSave(draft)).diceRun;
  assert.deepEqual(saved.petStops, { 1: value.petStops[1] });
  assert.deepEqual(saved.future, value.future);
  const items = Array.from({ length: 10 }, () => ({ q: '问', say: '答'.repeat(120) }));
  const petStops = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, { play: 'ask', ask: { items } }]));
  assert.match(errors({ petStops }, 12).size, /40 KB/);
});
