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
  global.Component = (c) => { cfg = c; };
  const file = path.join(DIR, 'index.js');
  delete require.cache[file];
  require(file);
  delete global.Component;
  const events = [];
  const vm = {
    ...cfg.methods,
    data: structuredClone(Object.assign({}, cfg.data, { value: null, rules: null, look: 'stardust', pal: 'default', pet: 'peng', pics: [], endings: [], readonly: false }, props)),
    setData(patch) { Object.assign(this.data, structuredClone(patch)); },
    triggerEvent(name, detail) { events.push({ name, detail: structuredClone(detail) }); },
  };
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
  const numbers = (v) => ({ phase: v.phase, canRoll: v.canRoll, stat: v.stat, zero: v.zero, heals: v.heals, now: v.road.now, over: v.road.over, tally: v.tally, misses: v.misses, log: v.log.map((l) => [l.k, l.n, l.why]),
    dice: ['start', 'mid', 'end'].map((k) => v[k] && Object.fromEntries(['n', 'need', 'total', 'ok', 'crit', 'lucky', 'final', 'canReroll', 'extra', 'base', 'luck', 'bonus', 'first', 'rerolled'].map((x) => [x, v[k][x]]))),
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
        ['start', {}], ['points', s], ['stop', { stop: v.road.now }, { clean: false, kind: 'photo' }], ['stop', { stop: v.road.now }, { clean: false, kind: 'photo' }], ['roll', { at: 'mid' }], ['roll', { at: 'end' }], ['reroll', { at: rnd(2) ? 'mid' : 'end' }], ['accept', { at: rnd(2) ? 'mid' : 'end' }],
        ['heal', { what: ['hp', 'sta', 'all'][rnd(3)], seq: rnd(3) }],
        ['check', { stop: 0, seq, payload: { pair: [l, r] } }, { kind: 'match', pair: [l, r], answer: c.pairs }], ['check', { stop: 0, seq, payload: { pair: [l, r] } }, { kind: 'match', pair: [l, r], answer: c.pairs }],
        ['side', { seq: v.side ? v.side.tries : 0, payload: { pairs: whole } }, { kind: 'match', right: whole === right }],
        ['hint', { stop: 0, seq: rnd(3) }],
      ][rnd(13)];
      if (op === 'stop' && !args.stop) continue;
      let a = '', b = '';
      // 参考实现每错一步扣一次;任务书定的是一道题错几步只算一次,所以这道题里第二次起的错,把参考那边的数放回去
      const again = mine.hit && (op === 'check' || op === 'side'), keep = again && structuredClone([ref.stat, ref.tally, ref.misses, ref.log]);
      try { R.step(ref, Object.assign({ op }, args, extra), () => dieNow); } catch (e) { a = e.code; }
      if (again && !a && ref.tally.wrong > keep[1].wrong) [ref.stat, ref.tally, ref.misses, ref.log] = keep;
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

/** 一路点到底,只点画面上有的东西 */
function playOut(vm, answer) {
  for (let i = 0; i < 200; i += 1) {
    const s = vm.data.s, run = vm._run;
    if (run.phase === 'DONE') return run;
    if (s.q) { answer(vm, s.q); continue; }
    assert.ok(s.main && !s.main.off, '卡住了:' + run.phase);
    vm.onMain(at({}));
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
  while (vm._run.phase !== 'DONE') vm.onMain(at({}));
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

test('给正式题组件的 kit 和现有玩法的样子一样;选择题的样子跟主题走,页面上没有给发布者选的地方', () => {
  const types = { story: 'branch', spell: 'hangman', order: 'sort', match: 'match', sorting: 'classify', choice: 'qa', image: 'qa' };
  for (const kind of KINDS) {
    const { vm } = mount(scenes[kind].props);
    vm.onTry(at({ step: 'side' }));
    assert.equal(vm.data.kit.type, types[kind]);
  }
  for (const [look, want] of [['stardust', 'dot'], ['survival', 'dot'], ['paper', 'strip'], ['cyber', 'strip']]) {
    const { vm } = mount(Object.assign({}, scenes.choice.props, { look }));
    vm.onTry(at({ step: 'side' }));
    assert.equal(vm.data.s.q.look, want);
  }
  assert.doesNotMatch(form.KINDS.map((k) => k.name).join(), /句号|竹简|卷轴/);
});

test('不发请求、不用定时器;每个绑定都有对应的方法', () => {
  const js = ['index.js', 'form.js', 'fake.js', 'stage.js'].map((f) => fs.readFileSync(path.join(DIR, f), 'utf8')).join('\n');
  assert.doesNotMatch(js, /wx\.|sendRequest|setTimeout|require\([^)]*(demo|contract\/)/);
  const { cfg } = mount({});
  const wxml = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8');
  for (const m of wxml.matchAll(/bind:?[a-z]+="(?:\{\{[^']*'')?[^"]*?(on[A-Z]\w+)/g)) assert.equal(typeof cfg.methods[m[1]], 'function', m[1]);
  assert.equal(endings.length, 2);
});
