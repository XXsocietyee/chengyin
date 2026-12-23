'use strict';
// M8-a 发布者填掷骰的表:读写、检查、机会,以及组件的事件和「关掉再打开还在」。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.resolve(__dirname, '../../pages/publishkit/components/run-rules');
const form = require(path.join(DIR, 'form.js'));
const { scenes } = require(path.join(DIR, 'demo.js'));
const wxml = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8');
const { value: FULL, stops: STOPS, endings: ENDINGS } = scenes.full.props;

function mount(props) {
  let cfg;
  global.Component = (c) => { cfg = c; };
  const file = path.join(DIR, 'index.js');
  delete require.cache[file];
  require(file);
  delete global.Component;
  const events = [];
  const vm = {
    ...cfg.methods,
    data: structuredClone(Object.assign({}, cfg.data, { value: null, stops: [], endings: [], readonly: false }, props)),
    setData(patch, done) {
      Object.keys(patch).forEach((k) => { this.data[k] = patch[k]; });
      if (done) done();
    },
    triggerEvent(name, detail) { events.push({ name, detail: structuredClone(detail) }); },
  };
  const watch = Object.values(cfg.observers)[0];
  const give = (next) => { Object.assign(vm.data, structuredClone(next)); watch.call(vm, vm.data.value); };
  watch.call(vm, vm.data.value);
  const last = () => events.filter((e) => e.name === 'change').pop().detail.value;
  return { vm, cfg, events, give, last };
}
const at = (dataset, detail) => ({ currentTarget: { dataset }, detail: detail || {} });
const type = (vm, key, value) => { vm.onText(at({ key }, { value })); vm.onBlur(); };

test('写出来的就是合同第 6 节那个对象,读进来再写一次不变', () => {
  const out = form.write(form.read(FULL, STOPS));
  assert.deepEqual(out, FULL);
  assert.deepEqual(form.write(form.read(out, STOPS)), out);
});

test('刚打开:默认值直接在框里,写回去是空串;没填的可选项不出现', () => {
  const m = form.read(null, STOPS);
  assert.equal(m.lead, '跟我摇骰子\n决定你的点数');
  assert.equal(m.sayStart, '掷到 11，我给你看样东西。');
  const out = form.write(m);
  assert.deepEqual([out.startNeed, out.midNeed, out.endNeed], [11, 16, 22]);
  assert.deepEqual([out.lead, out.sayStart, out.sayMid, out.sayEnd, out.miss], ['', '', '', '', '']);
  assert.deepEqual([out.afterStop, out.afterLine, out.afterChapter, out.afterKey], [3, 1, 'c3', 'b4']);
  assert.deepEqual(out.heal, { hp: 2, sta: 3, hits: 3 });
  assert.deepEqual([out.staStops, out.luckStops, out.itemStops, out.safeStops, out.quietStops, out.noBallStops], [null, null, null, [], [], []]);
  for (const k of ['side', 'win', 'lose', 'bad']) assert.ok(!(k in out), k);
  assert.deepEqual(form.check(m, STOPS, ENDINGS), {});
});

test('改门槛:没动过的那句台词跟着变,自己写的不动', () => {
  const m = form.read(null, STOPS);
  form.setNeed(m, 'startNeed', 14);
  assert.equal(m.sayStart, '掷到 14，我给你看样东西。');
  assert.equal(form.write(m).sayStart, '');
  m.sayStart = '来，试试手气。';
  form.setNeed(m, 'startNeed', 9);
  assert.equal(m.sayStart, '来，试试手气。');
});

test('机会和原型 run.js 的 odds 算出来一样', () => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const proto = (need, b, re) => { const p = clamp((21 - (need - b)) / 20, 0, 1); return re ? 1 - (1 - p) * (1 - p) : p; };
  for (let n = 5; n <= 30; n += 1) for (const [b, re] of [[0], [6, 1], [9, 1], [1, 1]]) assert.equal(form.odds(n, b, re), Math.round(proto(n, b, re) * 100) + '%');
  const v = form.view(form.read(null, STOPS), STOPS, ENDINGS);
  assert.deepEqual(v.needs[0].odds, ['一上来就过 50%']);
  assert.deepEqual(v.needs[1].odds, ['小心走 80%', '随便走 51%']);
});

test('骰子放在哪:终点站和没有正文的站选不到;存段落 key;收起时看得到那句话', () => {
  const stops = STOPS.concat();
  stops[1] = { name: '旧书店', lines: [] };
  const v = form.view(form.read(FULL, stops), stops, ENDINGS);
  assert.deepEqual(v.stopRows.map((r) => r.n), [1, 3, 4]);
  assert.equal(v.lineText, '你听见楼上有脚步声。');
  const m = form.read(FULL, STOPS);
  form.placeAt(m, STOPS, 2, 1);
  assert.deepEqual([m.afterStop, m.afterLine, m.afterChapter, m.afterKey], [2, 2, 'c2', 'b3']);
  assert.match(form.check(Object.assign(m, { afterKey: 'x' }), STOPS, ENDINGS).line, /重新选/);
  assert.match(form.check(Object.assign(m, { afterStop: 5 }), STOPS, ENDINGS).stop, /终点站/);
  assert.match(form.check(Object.assign(m, { afterStop: 9 }), STOPS, ENDINGS).stop, /没有了/);
  const two = STOPS.map((s, i) => Object.assign({}, s, { end: i === 3 || i === 4 }));
  assert.match(form.check(Object.assign(m, { afterStop: 4 }), two, ENDINGS).stop, /终点站/, '终点站可能有几个');
});

test('点选站:三种默认每一站,全选回 null,全去掉是空数组;另外三种默认哪站都不', () => {
  const m = form.read(null, STOPS);
  form.toggleStop(m, 'staStops', 2, STOPS);
  assert.deepEqual(m.staStops, [1, 3, 4], '走到终点站不扣体力,不在里面');
  assert.deepEqual(form.view(m, STOPS, ENDINGS).sets[0].chips.map((c) => c.n), [1, 2, 3, 4]);
  form.toggleStop(m, 'staStops', 2, STOPS);
  assert.equal(m.staStops, null);
  for (let n = 1; n <= 5; n += 1) { form.toggleStop(m, 'itemStops', n, STOPS); form.toggleStop(m, 'safeStops', n, STOPS); }
  assert.deepEqual(m.itemStops, []);
  assert.deepEqual(m.safeStops, [1, 2, 3, 4, 5]);
  m.quietStops = [2, 9];
  assert.ok(form.check(m, STOPS, ENDINGS).quietStops);
  form.toggleStop(m, 'quietStops', 9, STOPS);
  assert.deepEqual(m.quietStops, [2], '已经没有的站点一下去掉');
});

test('填错当场知道是哪一栏', () => {
  const { value } = scenes.wrong.props;
  assert.deepEqual(Object.keys(form.check(form.read(value, STOPS), STOPS, ENDINGS)).sort(), ['bad:gone', 'hp', 'line', 'safeStops', 'side', 'startNeed', 'title']);
  for (const [key, min, max] of [['startNeed', 5, 20], ['midNeed', 8, 26], ['endNeed', 8, 30], ['hp', 1, 5], ['sta', 1, 5], ['hits', 1, 6]]) {
    const bad = (n) => key in form.check(Object.assign(form.read(null, STOPS), { [key]: n }), STOPS, ENDINGS);
    assert.deepEqual([min - 1, min, max, max + 1].map(bad), [true, false, false, true], key);
  }
});

test('支线名字最多 40 字,和后端一样', () => {
  const m = form.read(FULL, STOPS), err = (n) => form.check(Object.assign(m, { title: '字'.repeat(n) }), STOPS, ENDINGS).title;
  assert.equal(err(40), undefined);
  assert.equal(err(41), '最多 40 字');
  assert.match(wxml, /value="\{\{m\.title\}\}" maxlength="40"/);
});

test('排序题的大词写进那道题自己的配置,别的题型没有这一栏', () => {
  const { value } = scenes.order.props, m = form.read(value, STOPS);
  assert.equal(form.view(m, STOPS, ENDINGS).hasWord, true);
  assert.equal(m.word, '开门');
  m.word = '回家';
  assert.equal(form.write(m).side.question.config.word, '回家');
  m.word = '';
  assert.ok(!('word' in form.write(m).side.question.config));
  m.word = '一二三四五六七';
  assert.ok(form.check(m, STOPS, ENDINGS).word);
  assert.equal(form.view(form.read(FULL, STOPS), STOPS, ENDINGS).hasWord, false);
});

test('组件:关掉给 null,再打开刚才填的还在', () => {
  const { vm, give, last } = mount({ stops: STOPS, endings: ENDINGS });
  vm.onSwitch(at({}, { value: true }));
  give({ value: last() });
  type(vm, 'clue', '半张船票');
  give({ value: last() });
  assert.equal(last().clue, '半张船票');
  vm.onSwitch(at({}, { value: false }));
  assert.equal(last(), null);
  give({ value: null });
  assert.equal(vm.data.on, false);
  vm.onSwitch(at({}, { value: true }));
  assert.equal(last().clue, '半张船票');
});

test('组件:打字时不发,离开那一栏才发;外面的更新不冲掉正在打的字,支线题照样收进来', () => {
  const { vm, events, give, last } = mount(scenes.full.props);
  vm.onText(at({ key: 'gift' }, { value: '一张旧照片' }));
  assert.equal(events.length, 0);
  const question = { kind: 'choice', kit: 'x', config: { a: 1 } };
  give({ value: Object.assign({}, FULL, { side: Object.assign({}, FULL.side, { question }) }) });
  vm.onBlur();
  assert.equal(last().side.gift, '一张旧照片');
  assert.deepEqual(last().side.question, question);
  type(vm, 'bad:keep', '抽屉里空了。\n\n 钟停了。');
  assert.deepEqual(last().bad, FULL.bad.concat({ endingId: 'keep', lines: ['抽屉里空了。', '钟停了。'] }));
});

test('组件:关半屏时把还没写回的字写回', () => {
  const { vm, events, last } = mount(scenes.full.props);
  vm.onOpen();
  vm.onText(at({ key: 'clue' }, { value: '一把伞' }));
  vm.onClose();
  assert.equal(last().clue, '一把伞');
  assert.deepEqual(events.filter((e) => e.name === 'sheetchange').map((e) => e.detail.open), [true, false]);
});

test('组件:只看的时候什么都不发', () => {
  const { vm, events } = mount(scenes.readonly.props);
  vm.onSwitch(at({}, { value: false }));
  type(vm, 'clue', 'x');
  vm.onNeed(at({ key: 'midNeed' }, { value: 20 }));
  vm.onChip(at({ key: 'safeStops', n: 2 }));
  assert.deepEqual(events, []);
  assert.equal(vm.data.on, true);
});

test('模板:每一栏都在、都标得出错、都避让键盘;不发请求;留了支线题的位置', () => {
  for (const k of ['lead', 'sayStart', 'sayMid', 'sayEnd', 'clue', 'miss', 'title', 'side', 'gift', 'win', 'lose', 'word']) {
    assert.ok(wxml.includes(`data-key="${k}"`), k);
    assert.ok(wxml.includes(`title="{{err.${k}}}"`), k);
  }
  assert.ok(wxml.includes('data-key="bad:{{item.id}}"'));
  assert.ok(wxml.includes('<slot name="question">'));
  for (const tag of wxml.match(/<(textarea|input)[^>]*>/g)) assert.ok(/cursor-spacing="140" adjust-position="\{\{true\}\}"/.test(tag), tag);
  assert.doesNotMatch(fs.readFileSync(path.join(DIR, 'index.js'), 'utf8'), /sendRequest|wx\.request/);
});

test('段落的章和 key 一起存;两章有同名的段落,认章', () => {
  const two = [
    { name: '钟表铺', lines: [{ chapter: 'c1', key: 'cap-end', text: '一。' }, { chapter: 'c2', key: 'cap-end', text: '二。' }] },
    { name: '码头', end: true, lines: [] },
  ];
  const saved = { enabled: true, afterStop: 1, afterLine: 2, afterChapter: 'c2', afterKey: 'cap-end' };
  const m = form.read(saved, two);
  assert.equal(form.view(m, two, []).lineText, '二。');
  assert.equal(form.write(m).afterChapter, 'c2');
  form.placeAt(m, two, 1, 0);
  assert.deepEqual([m.afterChapter, m.afterKey], ['c1', 'cap-end']);
});
