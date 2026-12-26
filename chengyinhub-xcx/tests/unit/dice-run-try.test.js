'use strict';
// M8-b 支线的题和当场试玩:写出来的是不是现有玩法的配置、候选字、试玩的假服务器和参考实现对拍、组件的事件。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.resolve(__dirname, '../../pages/publishkit/components/run-try');
const CONTRACT = path.resolve(__dirname, '../../../contract/dice-run');
const form = require(path.join(DIR, 'form.js'));
const pool = require('../../utils/letter-pool.js');
const fake = require(path.join(DIR, 'fake.js'));
const stage = require(path.join(DIR, 'stage.js'));
const { scenes, questions, rules, pics, endings } = require(path.join(DIR, 'demo.js'));
const R = require(path.join(CONTRACT, 'rules.js'));
const SAMPLES = require(path.join(CONTRACT, 'samples.json'));
const editor = require('../../pages/publish/utils/publish/advanced-game-config.js');
const KINDS = form.KINDS.map((k) => k.kind);

function mount(props) {
  let cfg;
  global.Component = (c) => { cfg = c; c.methods = Object.assign({}, ...c.behaviors.map((b) => b.methods), c.methods); };
  global.Behavior = (b) => b;
  const file = path.join(DIR, 'index.js');
  delete require.cache[file];
  require(file);
  delete global.Component;
  delete global.Behavior;
  const events = [];
  const vm = {
    ...cfg.methods,
    data: structuredClone(Object.assign({}, cfg.data, { value: null, rules: null, look: 'stardust', pal: 'default', pet: 'peng', pics: [], endings: [], readonly: false }, props)),
    setData(patch) { Object.assign(this.data, structuredClone(patch)); },
    triggerEvent(name, detail) { events.push({ name, detail: structuredClone(detail) }); },
  };
  vm._live = function flat() { this._fall(); }; // 这里测占位的画面;真画面在文件最后
  cfg.observers.value.call(vm, vm.data.value);
  cfg.lifetimes.attached.call(vm);
  const give = (value) => { vm.data.value = structuredClone(value); cfg.observers.value.call(vm, vm.data.value); };
  const last = () => events.filter((e) => e.name === 'change').pop().detail;
  return { vm, cfg, events, give, last };
}
const at = (dataset, detail) => ({ currentTarget: { dataset }, detail: detail || {} });
const type = (vm, key, value) => { vm.onText(at({ key }, { value })); vm.onBlur(); };

test('题目和回话:选字的题目写 q,四种题的回话写 ok、no,空的不写;超长标出来;答错答对从 side.reply 回', () => {
  const q = form.create('spell');
  assert.ok(q.q && q.no && !('ok' in q));
  form.setText(q, 'ok', '对了');
  form.setText(q, 'q', '');
  assert.ok(q.ok === '对了' && !('q' in q));
  form.setText(q, 'q', '字'.repeat(61)); form.setText(q, 'ok', '字'.repeat(301)); form.setText(q, 'no', '字'.repeat(61));
  assert.deepEqual(Object.keys(form.check(q)), ['q', 'ok', 'no']);
  for (const kind of ['choice', 'image', 'story']) assert.ok(!('no' in form.create(kind, pics)), kind);
  const g = fake.create({ rules, question: questions.spell, die: () => 15 });
  assert.equal(fake.jump(g, 'side').side.question.q, questions.spell.q);
  assert.equal(fake.act(g, 'check', { stop: 0, seq: 0, payload: { text: '渡山' } }).side.reply, questions.spell.no);
  fake.act(g, 'check', { stop: 0, seq: 1, payload: { text: '渡口' } });
  assert.equal(fake.act(g, 'side', { seq: 0, payload: { text: '渡口' } }).side.reply, questions.spell.ok);
});

test('错项各有自己的话:一项一栏,改一处别的不动;换答案、删选项也不动', () => {
  const q = structuredClone(questions.choice), fb = () => q.config.options.map((o) => o.fb);
  q.config.options.forEach((o, i) => { o.fb = '话' + i; });
  assert.deepEqual(form.view(q).foot.map((f) => f.key), ['fb.ok', 'fb.0', 'fb.1', 'fb.3', 'hint.0', 'hint.1']);
  form.setText(q, 'fb.1', '改了');
  assert.deepEqual(fb(), ['话0', '改了', '话2', '话3']);
  form.setText(q, 'fb.ok', '对');
  assert.deepEqual(fb(), ['话0', '改了', '对', '话3']);
  form.mark(q, 0);
  assert.deepEqual(fb(), ['对', '改了', '话0', '话3']);
  form.remove(q, 'options', 0);
  assert.deepEqual(fb(), ['对', '话0', '话3']);
  assert.deepEqual(form.read(q), q);
});

test('一段里有换行的:打开、不改、碰一下输入框再离开,前后相等', () => {
  const list = Object.values(questions).map((q) => structuredClone(q));
  list[0].config.steps.forEach((s) => { s.body = '第一行\n\n  第二行 \n第三行'; });
  list.forEach((q) => { q.ok = '一\n二'; q.no = '三\n四'; q.hints = ['五\n六', '七']; (q.config.options || []).forEach((o) => { o.fb = '八\n九' + o.id; }); });
  for (const q of list) {
    assert.deepEqual(form.read(q), q, q.kind);
    const { vm, last } = mount({ value: q });
    const v = vm.data.v, all = v.foot.concat(v.title || [], v.groups.flatMap((g) => [g.body, ...g.rows.flatMap((r) => [r.a, r.b])]).filter(Boolean));
    all.forEach((f) => type(vm, f.key, f.value));
    assert.deepEqual(last().value, q, q.kind);
  }
});

test('支线的提示:最多两条、每条 60 字,空的不写;试玩里点一下给一条,不扣东西', () => {
  const q = form.create('order');
  assert.ok(!('hints' in q));
  form.setText(q, 'hint.1', '只填了第二条');
  assert.deepEqual(q.hints, ['只填了第二条']);
  form.setText(q, 'hint.1', '字'.repeat(61));
  assert.deepEqual(Object.keys(form.check(q)), ['hint.1']);
  form.setText(q, 'hint.0', ''); form.setText(q, 'hint.0', '');
  assert.ok(!('hints' in q));
  const { vm } = mount(scenes.spell.props);
  vm.onTry(at({ step: 'side' }));
  const stat = vm._run.stat;
  assert.deepEqual([vm.data.s.q.hints, vm.data.s.q.more], [[], true]);
  vm.onHint();
  assert.deepEqual(vm._run.side.hints, ['船停靠的地方。']);
  vm.onHint(); vm.onHint();
  assert.deepEqual([vm.data.s.q.hints.length, vm.data.s.q.more, vm._run.side.hintLeft], [2, false, 0]);
  assert.deepEqual(vm._run.stat, stat);
  const none = mount(scenes.match.props).vm;
  none.onTry(at({ step: 'side' }));
  assert.equal(none.data.s.q.more, false);
});

test('连线多出来的:右边连同它最多 7 条,混着下发,连到它算错,左边全对上就算完', () => {
  const q = form.read(questions.match);
  for (let i = 0; i < 9; i += 1) form.add(q, 'extra');
  assert.equal(q.config.right.length + q.config.extra.length, 7);
  form.add(q, 'left');
  assert.equal(q.config.left.length, 4, '占满了就加不了对');
  while (q.config.extra) form.remove(q, 'extra', 0);
  assert.ok(!('extra' in q.config));
  const g = fake.create({ rules, question: questions.match, die: () => 15 }), run = fake.jump(g, 'side');
  assert.equal(run.side.question.config.right.length, 5);
  assert.equal('extra' in run.side.question.config, false);
  assert.equal(fake.act(g, 'check', { stop: 0, seq: 0, payload: { pair: ['left_1', 'extra_1'] } }).judge.result, 'wrong');
  questions.match.config.pairs.forEach((pair, i) => fake.act(g, 'check', { stop: 0, seq: i + 1, payload: { pair } }));
  assert.equal(fake.state(g).judge.result, 'solved');
});

test('剧情选择一次只给现在这一步,样子和合同样例一样', () => {
  const s = fake.jump(fake.create({ rules, question: questions.story, die: () => 15 }), 'side').side.question, want = SAMPLES['支线做完'].side.question;
  assert.deepEqual(Object.keys(s.config), Object.keys(want.config));
  assert.equal(s.config.steps.length, 1);
  assert.deepEqual(Object.keys(s.config.steps[0]), Object.keys(want.config.steps[0]));
  assert.deepEqual(Object.keys(s.config.steps[0].options[0]), Object.keys(want.config.steps[0].options[0]));
});

test('七种题各写成现有玩法那一段,现有编辑器的校验全过', () => {
  assert.deepEqual(form.KINDS.map((k) => k.kind + ':' + k.kit), ['story:branch', 'spell:hangman', 'order:sort', 'match:match', 'sorting:classify', 'choice:qa', 'image:qa']);
  for (const kind of KINDS) {
    const q = form.create(kind, pics);
    assert.deepEqual(Object.keys(q), ['kind', 'kit', 'config', 'q', 'ok', 'no'].filter((k) => k in q));
    assert.equal(q.config.enabled, true);
    assert.deepEqual(form.check(q), {}, kind);
    const model = Object.assign(editor.defaultConfig(), { [q.kit]: q.config });
    assert.equal(editor.validate(model), '', kind);
  }
});

test('读进来不改就写回原样;作者以前配的别的字段(大词 word、effects)不丢', () => {
  for (const kind of KINDS) assert.deepEqual(form.read(questions[kind]), questions[kind], kind);
  const q = structuredClone(questions.order);
  q.config.effects = [{ op: 'x' }];
  const out = form.add(form.read(q), 'items');
  assert.equal(out.config.word, '末班船');
  assert.deepEqual(out.config.effects, [{ op: 'x' }]);
  assert.equal(form.read({ kind: 'order', kit: 'qa', config: {} }), null);
  assert.equal(form.read(null), null);
});

test('别处存的排序、连线,答案和录入顺序不一样时照答案排好', () => {
  const o = structuredClone(questions.order);
  o.config.answerOrder = ['item_3', 'item_1', 'item_2', 'item_4'];
  assert.deepEqual(form.read(o).config.answerOrder, o.config.answerOrder);
  const m = structuredClone(questions.match);
  m.config.pairs = [['left_1', 'right_2'], ['left_2', 'right_1'], ['left_3', 'right_3'], ['left_4', 'right_4']];
  assert.deepEqual(form.read(m).config.pairs, m.config.pairs);
});

test('候选字:去空格标点、去重、补进答案的字;答案里重复的字留够份数;太薄就标出来', () => {
  const q = form.create('spell');
  form.setText(q, 'answer', '等她来');
  form.setText(q, 'pool', '走 走，开。 来 等');
  assert.deepEqual(q.config.pool, ['走', '开', '来', '等', '她']);
  assert.equal(pool.thin(q.config), 6);
  assert.match(form.view(q).cand.err, /至少 6 个/);
  form.setText(q, 'pool', '走开来等明天');
  assert.equal(q.config.pool.length, 7);
  assert.equal(pool.thin(q.config), 0);
  form.setText(q, 'answer', '天天 向上');
  assert.equal(q.config.pool.filter((c) => c === '天').length, 2);
  assert.equal(pool.blanks(q.config).length, 4);
  // 预先写好的格子不占候选字;换了答案,格子和别的写法一起去掉
  const f = form.read({ kind: 'spell', kit: 'hangman', config: { answer: '失物招领处', format: ['失', '_', '招', '_', '处'], aliases: ['失物招令处'], pool: ['物'] } });
  assert.deepEqual(f.config.pool, ['物', '领', '令']);
  form.setText(f, 'answer', '渡口');
  assert.ok(!('format' in f.config) && !('aliases' in f.config));
  form.setText(f, 'pool', Array.from({ length: 40 }, (_, i) => String.fromCharCode(0x4e00 + i)).join(''));
  assert.match(form.check(f).pool.msg, /30/);
});

test('换答案:旧答案的字拿走,干扰字留着;一截一截地换也不攒;答案没变就不动', () => {
  const q = form.create('spell');
  form.setText(q, 'answer', '渡口');
  form.setText(q, 'pool', '渡口山上桥头');
  for (const half of ['d', 'du', '渡船', '末班', '末班船']) form.setText(q, 'answer', half);
  assert.deepEqual(q.config.pool, Array.from('末班船山上桥头'));
  const same = structuredClone(q);
  form.setText(q, 'answer', '末班船');
  assert.deepEqual(q, same);
});

test('选择和选图:只有一个对的,回话跟着对错走;选图点一下进题、再点定答案、再点拿走,最多六张', () => {
  const q = form.read(questions.choice);
  form.mark(q, 0);
  assert.deepEqual(q.config.options.map((o) => o.correct), [true, false, false, false]);
  assert.equal(q.config.options[0].fb, '那天她早来了一个钟头。');
  assert.equal(q.config.options[2].fb, '对岸的灯还亮着。');
  form.remove(q, 'options', 0);
  assert.equal(q.config.options.filter((o) => o.correct).length, 1);
  const p = form.create('image', []);
  assert.ok(form.check(p).options);
  pics.forEach((x, i) => form.tapPic(p, x, i));
  assert.equal(p.config.options.length, 5);
  ['/a.jpg', '/b.jpg'].forEach((url, i) => form.tapPic(p, { url }, 5 + i));
  assert.equal(p.config.options.length, 6);
  assert.deepEqual(form.check(p), {});
  const four = form.read(questions.choice); form.add(four, 'options');
  assert.equal(four.config.options.length, 4, '没图的选择题还是 4 个');
  form.tapPic(p, { url: '/a.jpg' }, 5); form.tapPic(p, { url: '/a.jpg' }, 5);
  assert.ok(p.config.options.every((o) => o.alt && o.label && o.img));
  form.tapPic(p, pics[1], 1);
  assert.equal(p.config.options.find((o) => o.correct).img, pics[1].url);
  form.tapPic(p, pics[1], 1);
  assert.equal(p.config.options.length, 4);
  assert.equal(p.config.options.filter((o) => o.correct).length, 1);
});

test('分类删了类、剧情删了段:指着它的那几条变成未选并标出来;绕不出来的剧情拦下', () => {
  const s = form.remove(form.read(questions.sorting), 'bins', 1);
  assert.equal(s.config.bins.length, 2, '最少两类,删不掉');
  form.add(s, 'bins'); form.remove(s, 'bins', 0);
  assert.ok(form.check(s)['bin.0'].blank);
  const b = form.read(questions.story);
  form.remove(b, 'step', 0);
  assert.equal(b.config.steps.length, 3, '开头删不掉');
  form.remove(b, 'step', 1);
  assert.ok(form.check(b)['to.0.0']);
  const loop = form.read(questions.story);
  [1, 2].forEach((i) => { form.add(loop, 'opt', i); form.setText(loop, 'opt.' + i + '.0', '回去'); form.pick(loop, 'to.' + i + '.0', 's1'); });
  assert.match(form.check(loop)['step.0'].msg, /绕不出来/);
  assert.ok(loop.config.steps.every((x) => !x.terminal && !x.outcomeCode));
});

test('假服务器回的字段和合同样例一个不多一个不少', () => {
  const g = fake.create({ rules, question: questions.story, pet: 'mian', endingId: 'e1', die: () => 15 });
  const keys = Object.keys(SAMPLES['走故事']).sort();
  for (const step of ['start', 'mid', 'side', 'zero', 'end']) assert.deepEqual(Object.keys(fake.jump(fake.create({ rules, question: questions.story, die: () => 15 }), step)).sort(), keys, step);
  const s = fake.jump(g, 'side');
  assert.deepEqual(Object.keys(s.side).sort(), Object.keys(SAMPLES['支线做完'].side).sort());
  assert.deepEqual(Object.keys(s.mid).sort(), Object.keys(SAMPLES['支线做完'].mid).sort());
  assert.ok(!JSON.stringify(s).includes('{pet}'));
  assert.ok(JSON.stringify(s).includes('绵绵'));
});

test('题下发时没有答案', () => {
  for (const kind of KINDS) {
    const s = fake.jump(fake.create({ rules, question: form.read(questions[kind]), die: () => 15 }), 'side');
    assert.doesNotMatch(JSON.stringify(s.side), /"(correct|fb|ok|no|extra|answer|answerOrder|pairs|word|outcomeCode|nextStepId)"/, kind);
  }
  assert.doesNotMatch(JSON.stringify(fake.jump(fake.create({ rules, question: questions.story, die: () => 15 }), 'side')), /端端正正/);
});

test('随机走 400 局,每一步的数和参考实现 rules.js 一样', () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
  const numbers = (v) => ({ phase: v.phase, canRoll: v.canRoll, canTouch: v.canTouch, touched: v.touched, next: v.next, stat: v.stat, zero: v.zero, heals: v.heals, now: v.road.now, over: v.road.over, tally: v.tally, misses: v.misses, log: v.log.map((l) => [l.k, l.n, l.why]),
    dice: ['start', 'mid', 'end'].map((k) => v[k] && Object.fromEntries(['n', 'need', 'total', 'ok', 'crit', 'lucky', 'final', 'canReroll', 'extra', 'base', 'luck', 'bonus', 'first', 'rerolled', 'rerolls', 'nudges', 'canNudge'].map((x) => [x, v[k][x]]))),
    side: v.side && [v.side.tries, v.side.done, Array.isArray(v.side.hints) ? v.side.hints.length : v.side.hints], judge: v.judge && [v.judge.seq, v.judge.result, v.judge.bad, v.judge.done] });
  const c = questions.match.config;
  let steps = 0;
  for (let game = 0; game < 400; game += 1) {
    const my = Object.assign({}, rules, { startNeed: 5 + rnd(16), midNeed: 8 + rnd(19), endNeed: 8 + rnd(23), afterStop: 1 + rnd(9), clue: rnd(3) ? '线索' : '', staStops: rnd(2) ? null : [1, 2] });
    let dieNow = 1;
    const mine = fake.create({ rules: my, question: Object.assign({ hints: ['一', '二'] }, questions.match), die: () => dieNow });
    const ref = R.create({ startNeed: my.startNeed, midNeed: my.midNeed, endNeed: my.endNeed, afterStop: my.afterStop, heal: my.heal, hasClue: !!my.clue, hasSide: true, hasSideQuestion: true, sideHints: 2, staStops: my.staStops }, my.afterStop + 1);
    for (let k = 0; k < 60; k += 1) {
      dieNow = 1 + rnd(20);
      const v = R.view(ref), j = ref.judges[0], seq = j ? j.seq : 0, l = c.left[rnd(4)].id, r = c.right[rnd(4)].id, right = c.pairs.map((p) => p.slice()), whole = rnd(2) ? right : right.map((p, i) => [p[0], right[(i + 1) % 4][1]]);
      const s = v.start ? R.suggest(v.start.base) : { hp: 1, sta: 4, luck: 1 };
      const [op, args, extra] = [
        ['start', {}], ['points', s], ['stop', { stop: v.road.now }, { clean: false, kind: 'photo' }], ['stop', { stop: v.road.now }, { clean: false, kind: 'photo' }], ['roll', { at: 'mid' }], ['roll', { at: 'end' }], ['reroll', { at: rnd(2) ? 'mid' : 'end', seq: rnd(3) }], ['accept', { at: rnd(2) ? 'mid' : 'end' }],
        ['nudge', { at: rnd(2) ? 'mid' : 'end', seq: rnd(3) }],
        ['heal', { what: ['hp', 'sta', 'all'][rnd(3)], seq: rnd(3) }],
        ['check', { stop: 0, seq, payload: { pair: [l, r] } }, { kind: 'match', pair: [l, r], answer: c.pairs }], ['check', { stop: 0, seq, payload: { pair: [l, r] } }, { kind: 'match', pair: [l, r], answer: c.pairs }],
        ['side', { seq: v.side ? v.side.tries : 0, payload: { pairs: whole } }, { kind: 'match', right: whole === right }],
        ['hint', { stop: 0, seq: rnd(3) }],
      ][rnd(14)];
      if (op === 'stop' && !args.stop) continue;
      let a = '', b = '';
      try { R.step(ref, Object.assign({ op }, args, extra), () => dieNow); } catch (e) { a = e.code; }
      try { fake.act(mine, op, args); } catch (e) { if (!e.code) throw e; b = e.code; }
      assert.equal(!!b, !!a, op + ' ' + a + '/' + b);
      assert.deepEqual(numbers(fake.state(mine)), numbers(Object.assign({}, R.view(ref))), 'game ' + game + ' ' + op);
      steps += 1;
    }
  }
  assert.ok(steps > 15000);
});

test('四种逐项判和参考实现一样', () => {
  const answers = { match: questions.match.config.pairs, order: questions.order.config.answerOrder, spell: '渡口', sorting: { cats: ['bin_1', 'bin_2'], placement: questions.sorting.config.answer } };
  const ids = ['item_1', 'item_2', 'item_3', 'item_4'];
  const tries = {
    match: [{ pair: ['left_1', 'right_2'] }, { pair: ['left_1', 'right_1'] }],
    order: [{ order: ['item_2', 'item_1', 'item_3', 'item_4'] }, { order: ids }],
    spell: [{ text: '渡山' }, { text: '口渡' }, { text: '渡口' }],
    sorting: [{ cat: 'bin_1', rows: ids, in: ['item_1'] }, { cat: 'bin_1', rows: ids, in: ['item_1', 'item_2', 'item_3'] }, { cat: 'bin_1', rows: ids, in: ['item_1', 'item_3'] }],
  };
  for (const kind of Object.keys(tries)) {
    const g = fake.create({ rules, question: questions[kind], die: () => 15 });
    fake.jump(g, 'side');
    const done = { match: { pairs: [] }, order: { order: [] }, spell: { text: '' }, sorting: { placement: {}, cats: {} } }[kind];
    tries[kind].forEach((p, seq) => {
      const want = R.JUDGE[kind](answers[kind], done, p), run = fake.act(g, 'check', { stop: 0, seq, payload: p });
      assert.deepEqual(run.judge.bad, want.bad, kind);
      assert.equal(run.judge.result, want.bad.length ? 'wrong' : want.solved ? 'solved' : 'step', kind);
    });
    assert.throws(() => fake.act(fake.create({ rules, question: questions[kind], die: () => 15 }), 'check', { stop: 0, seq: 0, payload: {} }), { code: 'DR_ORDER' });
  }
});

const tired = (run) => run.phase === 'ASK' && run[run.end ? 'end' : 'mid'].rerolls > 1; // 再掷过两次还没过,就认了
/** 一路点到底,只点画面上有的东西 */
function playOut(vm, answer) {
  for (let i = 0; i < 200; i += 1) {
    const s = vm.data.s, run = vm._run;
    if (run.phase === 'DONE') return run;
    if (s.q) { answer(vm, s.q); continue; }
    assert.ok(s.main && !s.main.off, '卡住了:' + run.phase);
    vm.onMain(at(tired(run) ? { other: true } : {}));
  }
  assert.fail('200 步还没到结局');
}
const tap = (vm, what, id) => vm.onPress(at({ what, id }));
const SOLVE = {
  story: (vm, q) => tap(vm, 'opt', q.items[0].id),
  choice: (vm) => tap(vm, 'opt', 'opt_3'),
  image: (vm) => tap(vm, 'opt', 'opt_3'),
  spell: (vm, q) => Array.from('渡口').forEach((c) => tap(vm, 'key', q.keys.find((k) => k.text === c).id)),
  match: (vm, q) => { const n = q.left.find((x) => !x.no).id.slice(-1); tap(vm, 'left', 'left_' + n); tap(vm, 'right', 'right_' + n); },
  order: (vm, q) => { const i = q.items.findIndex((x, k) => x.id !== 'item_' + (k + 1)); if (i < 0) return tap(vm, 'go'); tap(vm, 'item', q.items[i].id); return tap(vm, 'item', 'item_' + (i + 1)); },
  sorting: (vm) => { tap(vm, 'item', 'item_1'); tap(vm, 'item', 'item_3'); tap(vm, 'go'); },
};

test('试玩:七种题都能从开局点到圆满,也能一路没掷过点到遗憾', () => {
  for (const kind of KINDS) {
    const { vm } = mount(scenes[kind].props);
    vm.onTry(at({ step: 'start' }));
    assert.equal(vm._run.phase, 'START');
    vm.onDice(at({ key: 'ok' }));
    const win = playOut(vm, SOLVE[kind]);
    assert.equal(win.ending.version, 'whole', kind);
    assert.ok(win.side.done && win.side.gift, kind);
    vm.onAgain();
    vm.onDice(at({ key: 'no' }));
    const lose = playOut(vm, SOLVE[kind]);
    assert.equal(lose.ending.version, 'regret');
    assert.equal(lose.ending.replace, true);
    assert.equal(lose.side, null);
    assert.ok(lose.miss.startsWith('阿蓬'));
  }
});

function twoStops(mid = 1) {
  const dice = [10, mid, 1];
  const input = { enabled: true, afterStop: 1, petPaper: 'card', side: { title: '支线', lines: ['合成'] },
    petStops: { 1: { thing: 'clock', play: 'ask', ask: { items: [{ q: '问', say: '答', give: { id: 'giftA', name: '甲' } }] } } },
    loseGive: { mid: { id: 'giftB', name: '乙' }, end: { id: 'giftC', name: '丙' } },
    sayEnd: '默认', sayEndIf: { ok: '成功回声', no: '失败回声' }, heal: { hp: 4, sta: 5, hits: 2 } };
  const game = fake.create({ rules: input, die: () => dice.shift() });
  fake.act(game, 'start');
  fake.act(game, 'points', { hp: 4, sta: 6, luck: 0 });
  return { input, game };
}

test('12 两站试玩投影当前站，隐藏未获得的问话物品，旧局和新编辑隔离', () => {
  const { input, game } = twoStops();
  const leg = { stop: 1, thing: 'clock', play: 'ask', paper: 'card', ask: { items: [{ q: '问', say: '答' }] } };
  assert.deepEqual(fake.state(game).leg, leg);
  assert.equal(input.petStops[1].ask.items[0].give.id, 'giftA');
  input.petStops[1].thing = 'rail';
  assert.deepEqual(fake.state(game).leg, leg);
  assert.equal(fake.act(game, 'stop', { stop: 1 }).leg, null);
  assert.equal(fake.state(fake.create({ rules: { ...input, quietStops: [1] } })).leg, null);
  assert.equal('leg' in fake.state(fake.create({ rules: {} })), false);
});

test('13 两站各掷一，确认才进背包，重复确认不重复发放', () => {
  const { game } = twoStops(), counts = [];
  for (const [stop, at] of [[1, 'mid'], [2, 'end']]) {
    fake.act(game, 'stop', { stop });
    for (const type of ['roll', 'accept', 'accept']) {
      const state = fake.act(game, type, { at });
      assert.equal(state[at].n, 1);
      counts.push(state.items.length);
    }
  }
  assert.deepEqual(counts, [0, 1, 1, 1, 2, 2]);
  assert.deepEqual(fake.state(game).items, [
    { stop: 1, from: 'mid', id: 'giftB', name: '乙', stat: null, d: 0, in: 'bag' },
    { stop: 2, from: 'end', id: 'giftC', name: '丙', stat: null, d: 0, in: 'bag' },
  ]);
});

test('14 路上掷二十或一，确认后到结尾展示对应回声', () => {
  for (const mid of [20, 1]) {
    const { game } = twoStops(mid);
    fake.act(game, 'stop', { stop: 1 });
    fake.act(game, 'roll', { at: 'mid' });
    fake.act(game, 'accept', { at: 'mid' });
    const run = fake.act(game, 'stop', { stop: 2 });
    assert.equal(run.canRoll, 'end');
    assert.equal(stage.view(run, stage.blankPlay()).say, mid === 20 ? '成功回声' : '失败回声');
  }
});

test('15 旧配置下占位与玩家恢复球均为六十进度补一点，无 ball 的恢复请求仍按原配置', () => {
  const ball = require('../../pages/playrun/components/run-ball/engine/fields.js');
  const { game } = twoStops();
  game.stat.hp = 0;
  const run = fake.state(game), job = ball.job(run);
  assert.deepEqual(run.healTo, { hp: 4, sta: 5, hits: 2, ball: { hits: 60, n: 1, wait: 12 } });
  assert.deepEqual([stage.view(run, stage.blankPlay()).ball.need, job.need, job.parts[0].n], [60, 60, 1]);
  const pay = ball.pay(job, false);
  assert.equal(fake.act(game, 'heal', pay).stat.hp, 1);
  assert.equal(fake.act(game, 'heal', pay).stat.hp, 1);
  const old = twoStops().game;
  old.stat.hp = 0;
  assert.equal(fake.act(old, 'heal', { what: 'hp', seq: 0 }).stat.hp, 4);
});

test('17 试玩组件用旧配置归零，进度满六十才补一点生命', () => {
  const { vm } = mount({ rules: twoStops().input });
  vm.onTry(at({ step: 'zero' }));
  assert.equal(vm.data.s.ball.need, 60);
  for (let i = 0; i < 5; i += 1) vm.onMain(at({}));
  assert.equal(vm._run.stat.hp, 0);
  assert.equal(vm.data.s.ball.pct, 83);
  vm.onMain(at({}));
  assert.equal(vm._run.stat.hp, 1);
  assert.equal(vm._run.heals.hp, 1);
});

test('试玩:答错掉心、错的标出来;心掉光先撞回来,题还在,接着做', () => {
  const { vm } = mount(scenes.choice.props);
  vm.onTry(at({ step: 'side' }));
  const hp = vm._run.stat.hp;
  tap(vm, 'opt', 'opt_1');
  assert.equal(vm._run.stat.hp, hp - 1);
  assert.ok(vm.data.s.q.items.find((x) => x.id === 'opt_1').bad);
  assert.equal(vm.data.s.q.reply, '对岸的灯还亮着。');
  for (let i = 1; i < hp; i += 1) tap(vm, 'opt', 'opt_1');
  assert.deepEqual(vm._run.zero, ['hp']);
  assert.equal(vm.data.s.q, null);
  assert.equal(vm.data.s.ball.need, 60);
  for (let i = 0; i < 5; i += 1) vm.onMain(at({}));
  assert.equal(vm._run.stat.hp, 0);
  vm.onMain(at({}));
  assert.equal(vm._run.stat.hp, 1);
  assert.ok(vm.data.s.q);
  // 再错一次，模拟没有 healTo.ball 的旧局回包。走原来的恢复请求，题仍保留。
  tap(vm, 'opt', 'opt_1');
  assert.deepEqual(vm._run.zero, ['hp']);
  const legacy = structuredClone(vm._run);
  delete legacy.healTo.ball;
  vm._show(legacy);
  for (let i = 0; i < 6; i += 1) vm.onMain(at({}));
  assert.equal(vm._run.stat.hp, 2);
  assert.ok(vm.data.s.q);
  tap(vm, 'opt', 'opt_3');
  assert.equal(vm._run.side.done, true);
  const s = mount(scenes.spell.props).vm;
  s.onTry(at({ step: 'side' }));
  Array.from('渡山').forEach((c) => tap(s, 'key', s.data.s.q.keys.find((k) => k.text === c).id));
  assert.deepEqual(s.data.s.q.cells.map((c) => c.bad), [false, true]);
});

test('试玩:每一步都站得到;归零有没心和没体力两种;结局能换着看;没写遗憾版就给原来的', () => {
  const { vm, events } = mount(scenes.story.props);
  vm.onTry(at({ step: 'end' }));
  assert.equal(vm._run.canRoll, 'end');
  assert.equal(vm.data.ends.length, 2);
  vm.onStep(at({ key: 'zero' }));
  assert.deepEqual(vm._run.zero, ['hp']);
  vm.onStep(at({ key: 'zero' }));
  assert.deepEqual(vm._run.zero, ['sta']);
  vm.onStep(at({ key: 'mid' }));
  assert.equal(vm._run.canRoll, 'mid');
  vm.onDice(at({ key: 'no' }));
  vm.onEnding(at({ code: 'e2' }));
  while (vm._run.phase !== 'DONE') vm.onMain(at(tired(vm._run) ? { other: true } : {}));
  assert.deepEqual([vm._run.ending.version, vm.data.s.ends], ['plain', '原来的结局']);
  vm.onClose();
  assert.deepEqual(events.map((e) => e.name), ['sheetchange', 'sheetchange', 'close']);
});

test('支线、线索都没写,没有题,也能走到结局', () => {
  for (const r of [null, { enabled: true }, { enabled: true, afterStop: 14 }, { enabled: true, clue: '线索' }]) {
    const { vm } = mount({ rules: r });
    for (const step of ['start', 'mid', 'zero', 'end']) {
      vm.onTry(at({ step }));
      assert.equal(playOut(vm, () => assert.fail('不该有题')).ending.version, vm._run.end.ok ? 'whole' : 'plain');
    }
  }
});

test('想看没掷过就一定没掷过(门槛做得到的时候)', () => {
  for (const want of [true, false]) for (let need = 12; need <= 26; need += 1) {
    const g = fake.create({ rules: Object.assign({}, rules, { midNeed: need }), question: null, die: () => 15 });
    fake.jump(g, 'mid');
    const n = fake.pickDie(g, 'mid', want);
    g.die = () => n;
    assert.equal(fake.act(g, 'roll', { at: 'mid' }).mid.ok, want, need + ' ' + want);
  }
});

test('组件:即改即发 change;换题型再换回来还在;不出题发 null;只看时改不动但能试玩', () => {
  const { vm, last, events, give } = mount(scenes.story.props);
  assert.equal(events.length, 0);
  type(vm, 'opt.0.1', '蹲下来');
  assert.equal(last().value.config.steps[0].options[1].label, '蹲下来');
  vm.onKind(at({ kind: 'match' }));
  assert.equal(last().value.kit, 'match');
  vm.onKind(at({ kind: '' }));
  assert.equal(last().value, null);
  vm.onKind(at({ kind: 'story' }));
  assert.equal(last().value.config.steps[0].options[1].label, '蹲下来');
  // 外面把同一份传回来不重置;打到一半外面更新,正在打的字还在
  const n = events.length;
  give(last().value);
  vm.onText(at({ key: 'body.0' }, { value: '打到一半' }));
  const other = structuredClone(last().value); other.config.steps[1].body = '外面改的';
  give(other);
  assert.equal(events.length, n);
  assert.deepEqual(vm.data.v.groups.slice(0, 2).map((g) => g.body.value), ['打到一半', '外面改的']);
  const ro = mount(scenes.readonly.props);
  type(ro.vm, 'body.0', '改');
  ro.vm.onKind(at({ kind: 'choice' }));
  assert.equal(ro.events.length, 0);
  ro.vm.onTry(at({ step: 'side' }));
  assert.ok(ro.vm.data.s.q);
});

test('没填完点试玩支线:不进去,标出是哪一栏;还没点之前不标红', () => {
  const { vm, last } = mount(scenes.order.props);
  vm.onAdd(at({ k: 'items', i: 0 }));
  assert.equal(last().issues, 1);
  assert.ok(vm.data.v.groups[0].rows.every((r) => !r.a.err));
  vm.onTry(at({ step: 'side' }));
  assert.equal(vm.data.open, false);
  assert.ok(vm.data.v.groups[0].rows[4].a.err);
});

test('选择题的样子跟主题走,页面上没有给发布者选的地方', () => {
  for (const [look, want] of [['stardust', 'dot'], ['survival', 'dot'], ['paper', 'strip'], ['cyber', 'strip']]) {
    const { vm } = mount(Object.assign({}, scenes.choice.props, { look }));
    vm.onTry(at({ step: 'side' }));
    assert.equal(vm.data.s.q.look, want);
  }
  assert.doesNotMatch(form.KINDS.map((k) => k.name).join(), /句号|竹简|卷轴/);
});

test('不发请求;表单和假服务器不碰 wx、不用定时器;每个绑定都有对应的方法', () => {
  const js = ['index.js', 'form.js', 'fake.js', 'stage.js'].map((f) => fs.readFileSync(path.join(DIR, f), 'utf8')).join('\n');
  assert.doesNotMatch(js, /wx\.|sendRequest|setTimeout|require\([^)]*(demo|contract\/)/);
  assert.doesNotMatch(fs.readFileSync(path.join(DIR, 'live.js'), 'utf8'), /request|uploadFile/i);
  const css = fs.readFileSync(path.join(DIR, 'index.wxss'), 'utf8') + fs.readFileSync(path.join(DIR, 'live.js'), 'utf8');
  assert.deepEqual([...new Set(css.match(/Cy[A-Z]\w+/g))].sort(), ['CyMaShan', 'CyWenKai']);
  const { cfg } = mount({});
  const wxml = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8');
  for (const m of wxml.matchAll(/bind:?[a-z]+="(?:\{\{[^']*'')?[^"]*?(on[A-Z]\w+)/g)) assert.equal(typeof cfg.methods[m[1]], 'function', m[1]);
  assert.equal(endings.length, 2);
});

/* ---------- 判题:每错一步都算 ---------- */
test('每错一步掉一颗心、记一次,对的一步不算;重来以后接着算;选择题每交一次算一次', () => {
  const g = fake.create({ rules, question: questions.match, die: () => 15 });
  let run = fake.jump(g, 'side');
  const hp = run.stat.hp, pair = (l, r) => { run = fake.act(g, 'check', { stop: 0, seq: run.judge ? run.judge.seq : 0, payload: { pair: ['left_' + l, 'right_' + r] } }); };
  pair(1, 2); pair(1, 3); pair(1, 1); pair(2, 3);
  assert.deepEqual([run.stat.hp, run.tally.wrong, run.misses[0], run.judge.result], [hp - 3, 3, 3, 'wrong']);
  run = fake.act(g, 'check', { stop: 0, seq: run.judge.seq, payload: { again: true } });
  assert.deepEqual([run.judge.done.pairs, run.judge.seq, run.stat.hp], [[], 5, hp - 3]);
  pair(1, 2); pair(1, 3);
  assert.deepEqual([run.stat.hp, run.tally.wrong], [Math.max(0, hp - 5), 5]);
  [1, 2, 3, 4].forEach((n) => pair(n, n));
  assert.equal(run.judge.result, 'solved');
  run = fake.act(g, 'side', { seq: 0, payload: { pairs: run.judge.done.pairs } });
  assert.deepEqual([run.side.done, run.stat.hp], [true, Math.max(0, hp - 5)]);
  const c = fake.create({ rules, question: questions.choice, die: () => 15 });
  fake.jump(c, 'side');
  fake.act(c, 'side', { seq: 0, payload: { optionId: 'opt_1' } });
  assert.equal(fake.act(c, 'side', { seq: 1, payload: { optionId: 'opt_2' } }).tally.wrong, 2);
});

test('排序排错、又填了大词才给看一眼,和参考实现一样', () => {
  const ids = questions.order.config.answerOrder, order = [ids[2], ids[3], ids[0], ids[1]];
  for (const word of ['末班船', '']) {
    const q = structuredClone(questions.order); q.config.word = word;
    const g = fake.create({ rules, question: q, die: () => 15 });
    fake.jump(g, 'side');
    const want = R.JUDGE.order(ids, { order: [] }, { order, word }), run = fake.act(g, 'check', { stop: 0, seq: 0, payload: { order } });
    assert.deepEqual(run.judge.peek, want.peek);
    assert.ok(!('peek' in fake.act(g, 'check', { stop: 0, seq: 1, payload: { order: ids } }).judge));
  }
});

/* ---------- 打开不改写答案 ---------- */
test('连线右边写得比左边多、排序答案只写了一部分:打开不动、改字不动,加删挪了才重写;试玩都做得完', () => {
  const m = structuredClone(questions.match);
  delete m.config.extra;
  m.config.right.splice(1, 0, { id: 'spare', label: '雨伞' });
  m.config.pairs.reverse();
  const got = form.read(m);
  assert.deepEqual(got.config.pairs, m.config.pairs);
  assert.deepEqual(got.config.right.map((x) => x.id), ['right_1', 'right_2', 'right_3', 'right_4', 'spare']);
  assert.deepEqual(form.check(got), {});
  assert.equal(form.view(got).groups[1].rows[0].a.value, '雨伞', '多的那条看得见');
  form.setText(got, 'right.4', '伞');
  assert.deepEqual(got.config.pairs, m.config.pairs);
  form.add(got, 'left');
  assert.deepEqual(got.config.right.map((x) => x.label), ['收音机', '台灯', '邮票', '录音带', '', '伞']);
  assert.deepEqual(got.config.pairs[4], [got.config.left[4].id, got.config.right[4].id]);
  form.remove(got, 'left', 4);
  form.remove(got, 'right', 4);
  assert.deepEqual(got.config.pairs, questions.match.config.pairs);
  assert.equal(got.config.right.length, 4);

  const o = structuredClone(questions.order);
  o.config.answerOrder = ['item_3', 'item_1'];
  const part = form.read(o);
  assert.deepEqual(part.config.answerOrder, ['item_3', 'item_1']);
  assert.deepEqual(part.config.items.map((x) => x.id), ['item_3', 'item_1', 'item_2', 'item_4']);
  form.setText(part, 'items.0', '改字');
  assert.deepEqual(part.config.answerOrder, ['item_3', 'item_1']);
  assert.deepEqual(form.playable(part).config.answerOrder, ['item_3', 'item_1', 'item_2', 'item_4']);
  assert.deepEqual(part.config.answerOrder, ['item_3', 'item_1']);
  form.up(part, 1);
  assert.deepEqual(part.config.answerOrder, ['item_1', 'item_3', 'item_2', 'item_4']);
  const none = structuredClone(questions.match); none.config.pairs = [['left_2', 'right_1']];
  assert.deepEqual(form.playable(form.read(none)).config.pairs.map((p) => p[1]), ['right_2', 'right_1', 'right_3', 'right_4']);
  assert.deepEqual(form.playable(form.read(questions.match)), questions.match);
});

/* ---------- 真画面:总控的流程、请求、题的合同都是真的,只有画画的那层换成机器人 ---------- */
const PLAY = path.resolve(__dirname, '../../pages/playrun');
const flow = require(path.join(PLAY, 'components/run-stage/engine/flow.js'));
const wire = require(path.join(PLAY, 'components/run-stage/engine/wire.js'));
const { dress } = require(path.join(PLAY, 'components/run-stage/engine/dress.js'));
const { moves } = require(path.join(PLAY, 'components/run-stage/test/moves.js'));
const { createRunApi } = require(path.join(PLAY, 'core/run-api.js'));
const contract = require(path.join(PLAY, 'components/q-shell/contract.js'));

function fakeStage(vm, canvas) {
  const st = { busy: 0,
    start({ send, topicId, state }) {
      const api = st.api = createRunApi({ send, topicId, onRun: (run) => { if (st.api === api) st.go({ type: 'run', run }); } });
      st.s = Object.assign(flow.create({ pet: vm.data.pet }), state);
      st.go({ type: 'begin' });
    },
    go(ev) {
      if (st.dead) return;
      const r = flow.next(st.s, ev);
      st.s = r.state; st.v = r.view;
      canvas();
      if (st.s.seen !== st.seen) { st.seen = st.s.seen; vm.onStageRun({ detail: { run: structuredClone(st.seen) } }); }
      vm.onStageView({ detail: { scene: st.v.scene, step: st.v.step, focus: st.v.focus, canvas: st.v.canvas } });
      r.tell.forEach((m) => vm.onStagePage({ detail: m }));
      if (!r.ask) return;
      st.busy += 1;
      const { api } = st;
      wire.run(api, r.ask).then((res) => { st.busy -= 1; if (st.api === api) st.go({ type: 'answer', id: r.ask.id, res }); });
    },
    tell(name, payload) { st.go({ type: 'page', name, payload }); },
  };
  return st;
}

function mountLive(props, { pack = 'ok', canvas = true, stageUp = true } = {}) {
  let cfg;
  const wx = { getWindowInfo: () => ({ statusBarHeight: 44 }) }, node = { getContext: () => ({}) }, cache = {}, log = { most: 0, stages: 0, bakes: [], air: [] };
  const load = (file) => {
    if (cache[file]) return cache[file].exports;
    const m = cache[file] = { exports: {} }, dir = path.dirname(file), req = (p) => (/^\.\/(live|stage|fake|form)\.js$/.test(p) ? load(path.resolve(dir, p)) : require(path.resolve(dir, p)));
    req.async = (p) => { assert.ok(fs.existsSync(path.resolve(dir, p)), p); return pack === 'ok' ? Promise.resolve(p.includes('scene-pic') ? { setOf: (look, pal) => { log.bakes.push(look + '.' + pal); assert.equal(st, null, '铺背景时总控还没上来'); return {}; } } : p.includes('fonts') ? { loadFonts: () => Promise.resolve(['CyMaShan']) } : p.includes('haptic') ? { play() {} } : require(path.resolve(dir, p))) : pack === 'fail' ? Promise.reject(new Error('no pack')) : new Promise(() => {}); };
    new Function('module', 'exports', 'require', 'wx', 'Component', 'Behavior', fs.readFileSync(file, 'utf8'))(m, m.exports, req, wx, (c) => { cfg = c; c.methods = Object.assign({}, ...c.behaviors.map((b) => b.methods), c.methods); }, (b) => b);
    return m.exports;
  };
  load(path.join(DIR, 'index.js'));
  const events = [];
  let st = null;
  const vm = Object.assign({}, cfg.methods, {
    data: structuredClone(Object.assign({}, cfg.data, { look: 'paper', pal: 'yellow', pet: 'mian', pics: [], endings: [], readonly: false }, props)),
    setData(patch, cb) {
      if ('live' in patch) log.air.push([patch.live, vm.data.air]);
      Object.assign(vm.data, structuredClone(patch));
      if (st && !vm.data.staged) { st.dead = true; st.api = null; st = null; }
      if (!st && vm.data.staged && stageUp) { st = fakeStage(vm, count); log.stages += 1; }
      count();
      if (cb) cb();
    },
    triggerEvent(name, detail) { events.push({ name, detail }); },
    selectComponent: (sel) => (sel === '.rt-stage' ? st || {} : null),
    createSelectorQuery: () => ({ select: () => ({ fields: () => ({ exec: (cb) => cb([canvas ? { node } : null]) }) }) }),
  });
  // 现在一共几块画布:试的那块 1、总控报的、角落的宠物 1、题 2
  function count() { const n = (vm.data.probe ? 1 : 0) + (st && st.v ? st.v.canvas : 0) + (vm.data.pets ? 1 : 0) + (vm.data.quiz ? 2 : 0); log.most = Math.max(log.most, n); }
  cfg.observers.value.call(vm, vm.data.value);
  cfg.lifetimes.attached.call(vm);
  return { vm, log, events, stage: () => st, drop: () => cfg.lifetimes.detached.call(vm), rest: async () => { do for (let i = 0; i < 4; i += 1) await new Promise((r) => { setImmediate(r); }); while (st && st.busy); } };
}

const RIGHT = { choice: 2, image: 2, story: 0 };
/** 答一步:照玩家的合同出题、交题。right 假就故意答错 */
function answer(vm, right) {
  const run = vm._run, d = contract.question(vm.data.qkit, vm.data.lk, { run, stop: 0 }), send = (x) => vm.onQuizAct({ detail: x.via === 'check' ? { type: 'check', payload: { stop: 0, payload: x.payload } } : { type: 'side', payload: x.detail } });
  if (!d) { assert.ok(vm.data.qkit.ended); return; }
  const c = vm._g.q.config, k = d.kind.replace('-dot', ''), say = (a) => { const x = contract.submit(d, a); assert.ok(x, d.kind); send(x); };
  if (k === 'choice' || k === 'image') { const yes = d.options.findIndex((o) => o.id === c.options[RIGHT[k]].id); say({ index: right ? yes : (yes + 1) % d.options.length }); }
  if (k === 'story') say({ index: 0 });
  if (k === 'spell') { const a = Array.from(c.answer); say({ picks: right ? { 0: a[0], 1: a[1] } : { 0: a[1], 1: a[0] } }); }
  if (k === 'order') say({ order: right ? c.answerOrder : c.answerOrder.slice().reverse() });
  if (k === 'match') { const left = c.pairs.filter((p) => !d.done.pairs.some((x) => x[0] === p[0])), spare = d.right.find((x) => !c.pairs.some((p) => p[1] === x.id)); say({ pairs: [right ? left[0] : [left[0][0], spare.id]] }); }
  if (k === 'sorting') { const rows = d.items.filter((x) => !d.done.placement[x.id]).map((x) => x.id), yes = rows.filter((i) => c.answer[i] === 'bin_1'); say({ bin: 'bin_1', rows, in: right ? yes : [] }); }
  const more = contract.finish(d, vm._run.judges[0]);
  if (more) send(more);
}
/** 机器人走一步,只做画面上现在能做的。回做了什么,'' = 没有东西可做 */
function robot(h, rnd) {
  const { vm } = h, st = h.stage(), d = vm.data;
  if (d.quiz) {
    if (contract.sideKit(vm._run).ended || vm._run.side.done) { vm.onQuizEnd(); return 'done'; }
    if (rnd(8) === 0) { vm.onQuizEnd(); return 'close'; }
    answer(vm, rnd(3) > 0);
    return 'answer';
  }
  assert.ok(st && !d.flat, '真画面掉了');
  const timer = st.v.timers.find((t) => t.do === 'leave');
  if (timer) { st.go({ type: 'tick', key: timer.key }); return 'tick'; }
  assert.equal(st.v.notice, null);
  assert.equal(st.v.still, null);
  if (d.tale) {
    const t = d.tale, die = [t.mid, t.end].find((x) => x && x.state === 'idle');
    if (die) { vm.onDieAct({ detail: { type: 'open-roll', payload: { kind: die.kind, from: null } } }); return 'die'; }
    if (t.side && t.side.state === 'idle') { vm.onSideAct({ detail: { type: 'open-question' } }); return 'side'; }
    if (t.act) { vm.onGo(); return t.act; }
    const wait = st.v.timers.find((x) => ['due', 'rest', 'free'].includes(x.do)); // 归零等球、做完题歇一下、掉星飞完:有钟在走才算等,没有就是死路
    if (wait) { st.go({ type: 'tick', key: wait.key }); return 'wait'; }
    return '';
  }
  for (const p of st.v.parts.slice().reverse()) {
    const list = moves(p.name, dress(p, st.s.run, vm.data.stagePage), st.s.run).filter((m) => m.name !== 'share');
    if (!list.length) continue;
    const m = list[rnd(list.length)];
    st.go(m.on === 'act' ? { type: 'act', name: m.name, payload: m.payload } : { type: 'done', part: p.name, detail: m.detail });
    return p.name;
  }
  return '';
}

test('真画面随机走 500 局:七种题、各种门槛,没有死路,同时最多两块画布', async () => {
  let seed = 11;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
  const seen = {}, one = async (i) => {
    const kind = i % 8 === 7 ? '' : KINDS[i % 8], my = Object.assign({}, rules, { startNeed: 5 + rnd(16), midNeed: 8 + rnd(12), endNeed: 8 + rnd(23), afterStop: 1 + rnd(9), clue: rnd(3) ? '线索' : '', noBallStops: rnd(4) ? [] : [1, 2, 3], side: kind || rnd(2) ? rules.side : { title: '', lines: [] } });
    const h = mountLive({ value: kind ? questions[kind] : null, rules: my, endings, look: ['stardust', 'paper', 'survival', 'cyber'][i % 4] });
    h.vm.onTry(at({ step: kind || i % 3 ? ['start', 'mid', 'side', 'zero', 'end'][rnd(kind ? 5 : 2)] : 'start' }));
    if (i % 5 === 0) h.vm.onDice(at({ key: 'ok' }));
    await h.rest();
    for (let k = 0; ; k += 1) {
      assert.ok(k < 300, '走不完 ' + i);
      if (h.stage() && h.stage().v.scene === 'passport') break;
      const did = robot(h, rnd);
      assert.ok(did, '死路 ' + i + ' ' + kind + ' ' + JSON.stringify([h.stage() && h.stage().v.scene, h.vm.data.tale]));
      seen[did] = (seen[did] || 0) + 1;
      await h.rest();
    }
    assert.equal(h.vm._run.phase, 'DONE');
    assert.ok(h.log.most <= 2, '画布 ' + h.log.most);
    h.vm.onClose();
    assert.deepEqual([h.vm.data.live, h.vm.data.staged, h.stage()], [false, false, null]);
  };
  for (let i = 0; i < 500; i += 50) await Promise.all(Array.from({ length: 50 }, (_, k) => one(i + k)));
  for (const k of ['die', 'side', 'walk', 'answer', 'close', 'ending-bottom', 'run-ball', 'run-points', 'run-duel', 'run-open']) assert.ok(seen[k] > 20, k + ' ' + seen[k]);
});

test('外观、配色、宠物照传进来的;大写也认', async () => {
  const h = mountLive({ value: questions.choice, rules, look: 'CYBER', pal: 'RED', pet: 'gudu' });
  h.vm.onTry(at({ step: 'start' }));
  await h.rest();
  assert.deepEqual([h.vm.data.lk, h.vm.data.pl], ['cyber', 'red']);
  assert.ok(h.vm.data.paint.includes(require(path.join(PLAY, 'skins/index.js')).skin('cyber', 'red').bg));
  assert.ok(h.vm.data.paint.includes('--lk-ink:' + require(path.join(PLAY, 'skins/index.js')).skin('cyber', 'red').ink), '支线的字色跟着配色,不是写死的浅色');
  h.stage().go({ type: 'act', name: 'start', payload: {} });
  await h.rest();
  assert.equal(h.vm._g.pet, 'gudu');
  h.vm.onClose();
  const wxml = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8').split('class="rt-live"')[1];
  for (const tag of ['run-stage', 'q-try', 'run-pet']) assert.match(wxml, new RegExp('<' + tag + ' [^>]*look="{{lk}}" pal="{{pl}}" pet="{{pet}}"'), tag);
  assert.doesNotMatch(['live.js', 'stage.js', 'index.wxml'].map((f) => fs.readFileSync(path.join(DIR, f), 'utf8')).join(), /阿蓬/);
});

test('底下的背景:照主题先烘好,做题时停着,关掉时先停再拆', async () => {
  const h = mountLive(Object.assign({}, scenes.choice.props, { look: 'survival', pal: 'default' }));
  h.vm.onTry(at({ step: 'side' }));
  await h.rest();
  assert.deepEqual([h.log.bakes, h.vm.data.back, h.vm.data.air], [['survival.default'], true, true]);
  h.vm.onClose();
  assert.deepEqual([h.vm.data.back, h.vm.data.live, h.log.air.pop()], [false, false, [false, false]]);
  assert.match(fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8'), /<run-backdrop wx:if="{{back}}"[^>]*reduced="{{reduced \|\| quiz \|\| !air}}"/);
});

test('分包没下到、等太久、画布起不来、总控没换上:退回占位,七种题都做得完', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const wait = async (h) => { for (let i = 0; i < 60; i += 1) { t.mock.timers.tick(100); for (let k = 0; k < 6; k += 1) await Promise.resolve(); } assert.equal(h.vm.data.live, false); };
  for (const opt of [{ pack: 'fail' }, { pack: 'wait' }, { canvas: false }, { stageUp: false }]) for (const kind of KINDS) {
    const h = mountLive(Object.assign({}, scenes[kind].props), opt);
    h.vm.onTry(at({ step: 'start' }));
    await wait(h);
    assert.deepEqual([h.vm.data.flat, h.vm.data.probe, h.vm.data.staged, h.vm._timers.length], [true, false, false, 0]);
    h.vm.onDice(at({ key: 'ok' }));
    assert.ok(playOut(h.vm, SOLVE[kind]).side.done, kind);
  }
});

test('题的外壳起不来:从判到的那一步退回占位,接着做完', async () => {
  for (const kind of KINDS) {
    const h = mountLive(Object.assign({}, scenes[kind].props));
    h.vm.onTry(at({ step: 'side' }));
    await h.rest();
    h.vm._ask();
    if (kind === 'match') answer(h.vm, true);
    h.vm.onQuizFall();
    assert.deepEqual([h.vm.data.flat, h.vm.data.live, h.vm.data.quiz], [true, false, false]);
    assert.ok(h.vm.data.s.q, kind);
    h.vm.onDice(at({ key: 'ok' }));
    assert.ok(playOut(h.vm, SOLVE[kind]).side.done, kind);
  }
});

test('连点、快速开关、换题型再试:画布收干净,没有表还在走,最多两块', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const h = mountLive(Object.assign({}, scenes.choice.props)), turn = async () => { for (let k = 0; k < 6; k += 1) await Promise.resolve(); };
  for (let i = 0; i < 40; i += 1) {
    h.vm.onKind(at({ kind: KINDS[i % 7] }));
    h.vm.onTry(at({ step: 'side' }));
    if (i % 3) await h.rest();
    h.vm._ask(); h.vm._ask();
    if (i % 4 === 0) { h.vm.onQuizEnd(); h.vm.onQuizEnd(); await turn(); }
    h.vm.onBack(); h.vm.onResume(); h.vm.onResume();
    if (i % 2) await turn();
    h.vm.onClose();
    assert.deepEqual(['live', 'probe', 'staged', 'quiz', 'pets', 'tale'].map((k) => h.vm.data[k]), [false, false, false, false, false, null], String(i));
    assert.equal(h.vm._timers.length, 0);
    assert.equal(h.stage(), null);
  }
  await h.rest();
  assert.equal(h.vm.data.live, false, '晚到的不会再请出来');
  assert.ok(h.log.most <= 2);
  h.vm.onTry(at({ step: 'start' }));
  h.drop();
  assert.equal(h.vm._timers.length, 0);
});

test('题照玩家的合同出:七种题 × 四个主题外壳都接;返回再接着玩,这一局还在', async () => {
  for (const kind of KINDS) for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
    const h = mountLive(Object.assign({}, scenes[kind].props, { look }));
    h.vm.onTry(at({ step: 'side' }));
    await h.rest();
    h.vm.onSideAct({ detail: { type: 'open-question' } });
    assert.equal(contract.kindOf(h.vm.data.qkit, h.vm.data.lk), kind === 'choice' && ['stardust', 'survival'].includes(look) ? 'choice-dot' : kind);
    assert.doesNotMatch(JSON.stringify(h.vm.data.qkit), /"(correct|fb|extra|answer|answerOrder|pairs|word)"/);
    if (kind === 'choice') { answer(h.vm, false); const hp = h.vm._run.stat.hp; h.vm.onQuizEnd(); await h.rest(); h.vm.onBack(); h.vm.onResume(); await h.rest(); assert.equal(h.vm._run.stat.hp, hp); assert.equal(h.vm.data.tale.side.state, 'idle'); }
    h.vm.onClose();
  }
});
