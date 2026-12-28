'use strict';
// 总控 run-stage：流程纯函数接真的 run-api 和假服务器，机器人照画面上现有的按钮一步一步点。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const at = (p) => path.resolve(__dirname, '../../pages/playrun', p);
const flow = require(at('components/run-stage/engine/flow.js'));
const wire = require(at('components/run-stage/engine/wire.js'));
const { dress } = require(at('components/run-stage/engine/dress.js'));
const { moves } = require(at('components/run-stage/test/moves.js'));
const { createRunApi } = require(at('core/run-api.js'));
const { call } = require(path.resolve(__dirname, '../../../contract/dice-run/mock-server.js'));

// 画面上这个组件现在能做的几件事
function can(t, p) {
  return p.hidden ? [] : moves(p.name, dress(p, t.s.run), t.s.run);
}

let users = 0;
function table(opts = {}) {
  users += 1;
  const user = opts.user || `s${users}`;
  const topicId = opts.topicId === undefined ? 4 : opts.topicId;
  const t = { user, log: [], pages: [], sent: [], net: () => '', holds: [] };
  t.dev = (op, p) => {
    const q = Object.fromEntries(Object.entries(p || {}).map(([k, v]) => [k, String(v)]));
    return call(user, 'GET', `/dev/${op}`, { ...q, topicId }).data;
  };
  const send = (url, method, data) => {
    const op = url.split('/').pop();
    t.sent.push(op);
    const how = t.net(op, t.sent.length);
    if (how === 'down') return Promise.reject({ errMsg: 'request:fail' });
    if (how && how.errorCode) return Promise.resolve(how);
    const res = JSON.parse(JSON.stringify(call(user, method, url, data)));
    if (how === 'lost') return Promise.reject({ errMsg: 'request:fail' });
    if (how === 'late') return new Promise((resolve) => { t.holds.push(() => resolve(res)); });
    if (how === 'race') return new Promise((resolve) => { setTimeout(resolve, Math.random() * 3, res); });
    return Promise.resolve(res);
  };
  t.open = (state) => {
    const api = createRunApi({ send, topicId, slow: opts.slow || 8000, onRun: (run) => { if (t.api === api) t.go({ type: 'run', run }); } });
    t.api = api;
    t.s = { ...flow.create({ pet: opts.pet || 'mian', taleDone: opts.taleDone }), ...state, remote: !!opts.remote };
    t.busy = 0;
    t.go({ type: 'begin' });
    return t.rest();
  };
  t.go = (ev) => {
    const r = flow.next(t.s, ev);
    t.s = r.state;
    t.v = r.view;
    check(t, ev);
    t.pages.push(...r.tell);
    if (!r.ask) return;
    const { api } = t;
    t.busy += 1;
    wire.run(api, r.ask, opts.slow || 8000).then((res) => {
      if (t.api !== api) return;
      t.busy -= 1;
      t.go({ type: 'answer', id: r.ask.id, res });
      if (opts.twice) t.go({ type: 'answer', id: r.ask.id, res });
    });
  };
  t.rest = async () => { do await new Promise((r) => { setImmediate(r); }); while (t.busy); return t; };
  t.page = (name, payload) => { t.go({ type: 'page', name, payload }); return t.rest(); };
  t.does = (part, i = 0) => {
    const p = t.v.parts.find((x) => x.name === part);
    assert.ok(p, `${part} 不在画面上，现在是 ${t.v.scene}/${t.v.step}`);
    const m = can(t, p)[i];
    assert.ok(m, `${part} 没有第 ${i} 个动作`);
    t.go(m.on === 'act' ? { type: 'act', name: m.name, payload: m.payload } : { type: 'done', part, detail: m.detail });
    return t.rest();
  };
  t.press = (on, name) => { t.go({ type: 'press', on, do: name }); return t.rest(); };
  t.tick = (what) => {
    const x = t.v.timers.find((q) => q.do === what);
    assert.ok(x, `没有 ${what} 这个钟`);
    t.go({ type: 'tick', key: x.key });
    return t.rest();
  };
  /** 该等的都等到点：题里那一下、收题、来球 */
  t.wait = async () => { for (let x; (x = t.v.timers.find((q) => ['free', 'star', 'due', 'rest'].includes(q.do)));) { t.go({ type: 'tick', key: x.key }); await t.rest(); } };
  /** 来球的钟，一个一个走完，回每个多长 */
  t.dues = async () => { const ms = []; for (let x; (x = t.v.timers.find((q) => q.do === 'due'));) { ms.push(x.ms); await t.tick('due'); } return ms; };
  t.told = (type) => t.pages.filter((m) => m.type === type);
  return t;
}

const FOCUS = ['notice', 'story', 'wait', 'still', 'clue', 'watch', 'die', 'points', 'ask', 'ball', 'question', 'pet', 'passport', 'memento', 'ending-text', 'start-die', 'mid-die', 'end-die', 'side', 'stop'];
// 每走一步都要成立的事
function check(t, ev) {
  const { v, s } = t;
  const why = `${ev.type} ${ev.name || ev.part || ''} 之后 ${v.scene}/${v.step}`;
  assert.ok(FOCUS.includes(v.focus), `${why}：focus=${v.focus}`);
  // 题开着：碎心、拼星那两秒多一块；球盖在题上再多球和宠物两块。球来的时候心还没碎完，也多一块。别处还是两块
  assert.ok(v.canvas <= (v.scene === 'ball' ? 3 : v.scene !== 'quiz' ? 2 : v.step === 'ball' ? 5 : 3), `${why}：画布 ${v.canvas} 块`);
  if (!s.run) return;
  if (v.scene === 'points') assert.ok(s.run.start, `${why}：没掷就分点`);
  if (['story', 'duel', 'ball', 'quiz', 'pet', 'ending', 'read', 'passport'].includes(v.scene) && !(v.scene === 'story' && s.parked)) assert.ok(s.run.stat, `${why}：跳过了开局或分点`);
  if (['ending', 'read', 'passport'].includes(v.scene)) assert.equal(s.run.phase, 'DONE', why);
  if (s.lock) assert.equal(v.pet, s.lock, `${why}：宠物中途变了`);
  if (s.remote && !['story', 'read', 'off'].includes(v.scene)) assert.deepEqual([v.parts.length, v.canvas, v.timers.filter((x) => x.do !== 'notice').length], [0, 0, 0], why);
  if (v.scene === 'story' && v.focus !== 'notice' && !s.parked) assert.equal(s.run.phase, 'PLAY', `${why}：该演的没演`);
  if (['open', 'points', 'duel'].includes(v.scene) && s.seen !== s.run) assert.ok(s.seen.stateVersion <= s.run.stateVersion);
}

async function opening(t, n = 14) {
  t.dev('dice', { n });
  await t.open();
  await t.does('run-duel');
  await t.does('run-duel');
  await t.does('run-open');
  await t.does('run-points');
  return t.does('run-points');
}
async function walk(t, p) {
  t.dev('stop', p);
  await t.page('stopped');
  while (t.v.parts.some((x) => x.name === 'run-feel')) await t.does('run-feel');
  await t.wait();
}
async function throwDie(t, kind, n) {
  t.dev('dice', { n });
  await t.page('open-roll', { kind, from: { x: 1, y: 2, w: 40 } });
  await t.does('run-duel');
}
const land = async (t) => { await t.does('run-duel'); return t.tick('leave'); };

test('全赢：线索、支线、圆满、纪念卡', async () => {
  const t = table();
  await t.open();
  assert.deepEqual([t.v.scene, t.v.focus], ['open', 'die']);
  t.dev('dice', { n: 20 });
  await t.does('run-duel');
  assert.equal(t.v.focus, 'watch');
  assert.equal(t.s.seen.start, null, '还没演完，故事页看不到点数');
  await t.does('run-duel');
  assert.equal(t.v.focus, 'clue');
  await t.does('run-open');
  assert.deepEqual([t.v.scene, t.v.focus], ['points', 'points']);
  await t.does('run-points');
  await t.does('run-points');
  assert.deepEqual([t.v.scene, t.v.focus], ['story', 'stop']);
  for (let i = 0; i < 3; i += 1) await walk(t, { clean: 1 });
  assert.equal(t.v.focus, 'mid-die');
  await throwDie(t, 'mid', 20);
  assert.equal(t.s.seen.mid, null, '路上那颗没落定，正文先不变');
  await land(t);
  assert.equal(t.s.seen.mid.ok, true);
  assert.equal(t.v.focus, 'side');
  await t.page('question', { stop: 0 });
  assert.equal(t.v.scene, 'quiz');
  await t.does('q-shell');
  await t.does('q-shell');
  assert.equal(t.v.parts[0].hidden, true, '先飞回故事再拆');
  await t.tick('leave');
  assert.equal(t.told('question-done')[0].payload.stop, 0);
  assert.equal(t.s.run.side.done, true);
  await walk(t, { clean: 1 });
  assert.equal(t.v.focus, 'end-die');
  await throwDie(t, 'end', 20);
  await land(t);
  assert.deepEqual([t.v.scene, t.v.step], ['ending', 'solo']);
  await t.does('story-ending');
  assert.deepEqual([t.v.scene, t.v.focus], ['read', 'ending-text']);
  await t.page('ending-bottom');
  await t.does('story-ending');
  assert.equal(t.v.scene, 'passport');
  assert.equal(t.s.run.ending.version, 'whole');
  await t.page('back');
  assert.equal(t.v.focus, 'memento');
  await t.page('memento');
  assert.equal(t.v.scene, 'passport');
});

test('体力用完还没过：去摇一颗，补完回到掷骰，又能再掷；半路返回也回掷骰', async () => {
  const t = await opening(table(), 2);
  for (let i = 0; i < 3; i += 1) await walk(t, { skip: 1 });
  await throwDie(t, 'mid', 3);
  while (t.s.run.mid.canReroll) { t.dev('dice', { n: 4 }); await t.does('run-duel', 0); }
  assert.deepEqual([t.v.scene, t.s.run.phase, t.s.run.zero], ['duel', 'ASK', ['sta']]);   // 不自己弹出来盖住掷骰
  t.go({ type: 'act', name: 'ball', payload: { what: 'sta' } });
  assert.deepEqual([t.v.scene, t.v.parts.map((p) => p.name)], ['ball', ['run-ball', 'run-pet']]);
  assert.equal(t.v.parts[0].data.what, 'sta');
  await t.page('back');
  assert.equal(t.v.scene, 'duel');
  t.go({ type: 'act', name: 'ball', payload: { what: 'sta' } });
  while (t.v.scene === 'ball') await t.does('run-ball');
  assert.deepEqual([t.v.scene, t.v.kind, t.s.run.mid.canReroll, t.s.run.mid.final], ['duel', 'mid', true, false]);
});

test('全输：补到 6、没有支线、遗憾版先读放不下的那几段再到最后一屏', async () => {
  const t = await opening(table(), 2);
  assert.equal(t.s.run.start.extra, 4);
  for (let i = 0; i < 3; i += 1) await walk(t, { skip: 1 });
  await throwDie(t, 'mid', 3);
  assert.deepEqual([t.v.focus, t.s.run.phase], ['ask', 'ASK']);
  t.dev('dice', { n: 4 });
  const was = t.s.run.stat;
  await t.does('run-duel', 0);
  assert.deepEqual(t.s.run.stat, { ...was, sta: was.sta - 1 });
  assert.equal(t.s.run.mid.final, false);
  await t.does('run-duel', 1);
  await land(t);
  assert.equal(t.s.run.mid.ok, false);
  assert.equal(t.s.run.side, null);
  await walk(t, { skip: 1 });
  await throwDie(t, 'end', 4);
  await t.does('run-duel', 1);
  await land(t);
  await t.does('story-ending');
  assert.deepEqual([t.v.scene, t.v.step], ['read', 'text']);
  await t.page('ending-bottom');
  assert.deepEqual([t.v.scene, t.v.step, t.s.run.ending.version], ['ending', 'last', 'regret']);
});

test('结局讲到一半退出：重进先接着讲，遗憾版也一样，讲完到最后一屏；讲完了的直接到最后一屏', async () => {
  const run = async (topicId, points) => {
    const t = await opening(table({ topicId }), points);
    for (let i = 0; i < 8; i += 1) await walk(t, { skip: 1 });
    await throwDie(t, 'mid', 3);
    await t.does('run-duel', 1);
    await land(t);
    await throwDie(t, 'end', 3);
    await t.does('run-duel', 1);
    await land(t);
    return t;
  };
  const again = (t, topicId, taleDone) => table({ user: t.user, topicId, taleDone }).open();
  for (const [topicId, replace] of [[6, false], [4, true]]) {
    const one = await run(topicId, 4);
    assert.equal(!!one.s.run.ending.replace, replace);
    const half = await again(one, topicId, false);
    assert.deepEqual([half.v.scene, half.v.step], ['read', 'text']);
    await half.page('ending-bottom');
    assert.deepEqual([half.v.scene, half.v.step], ['ending', 'last']);
    for (const told of [true, undefined]) {
      const t = await again(one, topicId, told);
      assert.deepEqual([t.v.scene, t.v.step], ['ending', 'last']);
    }
  }
});

test('认了、作者没写遗憾版、绕过骰子那一站', async () => {
  const a = await opening(table({ topicId: 6 }), 4);
  for (let i = 0; i < 8; i += 1) await walk(a, { skip: 1 });
  await throwDie(a, 'mid', 3);
  await a.does('run-duel', 1);
  await land(a);
  await throwDie(a, 'end', 3);
  await a.does('run-duel', 1);
  await land(a);
  assert.equal(a.s.run.ending.version, 'plain');
  const b = await opening(table({ topicId: 5 }), 14);
  await walk(b, { skip: 1 });
  await walk(b, { skip: 1, to: 4 });
  await walk(b, { skip: 1 });
  await walk(b, { skip: 1 });
  await walk(b, { skip: 1 });
  assert.equal(b.v.focus, 'end-die');
  assert.equal(b.s.run.mid, null);
});

test('路上没掷随时能补；不掷就掷不了结尾', async () => {
  const t = await opening(table());
  for (let i = 0; i < 4; i += 1) await walk(t, { skip: 1 });
  assert.equal(t.s.run.road.over, true);
  assert.equal(t.v.focus, 'mid-die');
  await t.page('open-roll', { kind: 'end' });
  assert.equal(t.v.scene, 'story');
  assert.equal(t.told('die-idle')[0].payload.kind, 'end');
  await throwDie(t, 'mid', 20);
  await land(t);
  assert.equal(t.s.run.canRoll, 'end');
});

test('归零：生命、体力、两样一起；要掷的先恢复，恢复完接着掷', async () => {
  const t = await opening(table(), 6);
  while (t.s.run.stat.hp > 0) { t.dev('wrong', { stop: 1 }); await t.page('stopped'); if (t.v.parts.some((p) => p.name === 'run-feel')) await t.does('run-feel'); }
  assert.equal(t.v.scene, 'story', '先等一下');
  assert.deepEqual(await t.dues(), [900, 500]);
  assert.deepEqual([t.v.scene, t.v.focus], ['ball', 'ball']);
  await t.does('run-ball');
  assert.equal(t.s.run.stat.hp, t.s.run.healTo.hp);
  await t.does('run-ball');
  assert.equal(t.v.scene, 'story');

  const b = table({ topicId: 1 });
  b.dev('dice', { n: 6 });
  await b.open();
  await b.does('run-duel'); await b.does('run-duel'); await b.does('run-open');
  b.go({ type: 'act', name: 'points', payload: { hp: 1, sta: 3, luck: 2 } });
  await b.rest();
  await b.does('run-points');
  b.dev('stop', {}); b.dev('stop', {});
  b.dev('wrong', { stop: 3 });
  b.dev('stop', {});
  await b.page('stopped');
  await b.does('run-feel');
  await b.wait();
  assert.equal(b.v.scene, 'ball');
  assert.deepEqual(b.s.run.zero, ['hp', 'sta']);
  await b.does('run-ball');
  assert.deepEqual(b.s.run.heals, { hp: 1, sta: 1 });
  assert.equal(b.v.scene, 'ball', '补上了也等组件演完');
  await b.does('run-ball');
  assert.equal(b.v.focus, 'mid-die');
});

test('作者说这一站的路上不弹球：先走着；玩家要掷就先恢复', () => {
  const run = (over) => ({ enabled: true, sessionId: '1', stateVersion: 5, phase: 'PLAY', canRoll: '', zero: ['sta'], road: { now: 5, over: false }, place: { noBall: [5], quiet: [5] }, stat: { hp: 1, sta: 0, luck: 0 }, heals: { hp: 0, sta: 0 }, echo: [], side: null, ...over });
  let r = flow.next(flow.create(), { type: 'run', run: run() });
  assert.equal(r.view.scene, 'story');
  assert.equal(r.view.parts.length, 0, '安静的站宠物不出来');
  r = flow.next(r.state, { type: 'page', name: 'open-roll', payload: { kind: 'mid' } });
  assert.equal(r.view.scene, 'ball');
  r = flow.next(r.state, { type: 'run', run: run({ stateVersion: 6, zero: [], canRoll: 'mid', stat: { hp: 1, sta: 3, luck: 0 }, heals: { hp: 0, sta: 1 } }) });
  r = flow.next(r.state, { type: 'done', part: 'run-ball' });
  assert.deepEqual([r.view.scene, r.view.kind], ['duel', 'mid']);
});

test('题里心没了：当场碎，0.9 加 1.9 秒后当场进恢复球，补完回到同一道题', async () => {
  const t = await opening(table(), 6);
  await t.page('question', { stop: 1, kit: { mark: 7 } });
  const wrong = async () => { t.go({ type: 'act', name: 'check', payload: { stop: 99, payload: {} } }); await t.rest(); t.dev('wrong', { stop: 1 }); await t.page('stopped'); };
  const feel = () => t.v.parts.find((p) => p.name === 'run-feel').data;
  while (t.s.run.stat.hp > 1) {
    await wrong();
    assert.equal(feel().event, null, '服务器先说错了：等题里的东西真的坏掉');
    t.go({ type: 'seen', what: 'wrong' });
    assert.equal(feel().event.type, 'lose');
    await t.does('run-feel');
  }
  assert.ok(t.v.parts.some((p) => p.name === 'run-feel'), '只剩一颗：一直挂着，它要接着跳');
  assert.equal(feel().over, false);
  await wrong();
  assert.ok(!t.v.timers.some((x) => x.do === 'due'), '还没碎，球的钟不走');
  t.go({ type: 'seen', what: 'wrong' });
  const { visit, quiz } = t.s;
  assert.deepEqual(await t.dues(), [900, 1900]);
  assert.deepEqual([t.v.scene, t.v.step, t.v.focus], ['quiz', 'ball', 'ball']);
  assert.deepEqual(t.v.parts.map((p) => p.name), ['q-shell', 'run-ball', 'run-pet', 'run-feel'], '题没拆，球盖在上面');
  await t.does('run-ball');
  assert.equal(t.s.run.stat.hp, t.s.run.healTo.hp);
  assert.deepEqual(t.s.feels.filter((f) => f.type === 'gain'), [], '球里补的不再演一遍');
  await t.does('run-ball');
  assert.deepEqual([t.v.scene, t.v.step, t.v.focus], ['quiz', '', 'question']);
  assert.equal(t.s.visit, visit);
  assert.equal(t.s.quiz, quiz, '还是那一份题');
  t.dev('stop', { stop: 1 });
  await t.page('stopped');
  await t.does('q-shell');
  await t.tick('leave');
  assert.equal(t.v.scene, 'story');
  await t.page('question', { stop: 2, kit: {} });
  assert.equal(t.v.scene, 'quiz', '下一站能走');
});

test('题里心没了：减弱动态 0.9 加 0.5 秒；题先坏、服务器后说的马上演', async () => {
  const t = await opening(table(), 6);
  t.s = { ...t.s, reduced: true };
  await t.page('question', { stop: 1, kit: {} });
  while (t.s.run.stat.hp > 0) {
    t.go({ type: 'act', name: 'kitaction', payload: {} });
    t.go({ type: 'seen', what: 'wrong' });
    t.dev('wrong', { stop: 1 });
    await t.page('stopped');
    assert.equal(t.v.parts.find((p) => p.name === 'run-feel').data.event.type, 'lose');
    await t.does('run-feel');
  }
  assert.deepEqual(await t.dues(), [900, 500]);
});

test('题一直没说坏掉、中途退出：掉心不会卡住，球照样来', async () => {
  for (const how of ['free', 'close']) {
    const t = await opening(table(), 6);
    await t.page('question', { stop: 1, kit: {} });
    while (t.s.run.stat.hp > 0) { t.dev('wrong', { stop: 1 }); await t.page('stopped'); }
    if (how === 'free') await t.wait(); else { t.go({ type: 'act', name: 'close' }); await t.rest(); assert.deepEqual([t.v.step, t.v.timers.find((x) => x.do === 'gone').ms], ['back', 900], '先倒着收;画面没说收完,九百毫秒的钟也会收'); await t.tick('gone'); assert.equal(t.v.scene, 'story'); await t.wait(); }
    assert.deepEqual([t.v.scene, t.v.step], how === 'free' ? ['quiz', 'ball'] : ['ball', ''], how);
    assert.equal(t.v.focus, 'ball');
  }
});

test('题里球演到一半组件坏了：给静态画面，补完还是那道题；杀掉重进先补', async () => {
  const t = await opening(table(), 6);
  await t.page('question', { stop: 1, kit: {} });
  while (t.s.run.stat.hp > 0) { t.dev('wrong', { stop: 1 }); await t.page('stopped'); }
  await t.wait();
  const at = t.s;
  t.go({ type: 'broken', part: 'run-ball' });
  assert.deepEqual([t.v.still.do, t.v.still.btn], ['heal', '再试一次']);
  const sent = t.sent.length;
  await t.press('still', 'heal');
  assert.deepEqual([t.v.scene, t.v.step, t.v.still, t.s.run.stat.hp], ['quiz', 'ball', null, 0]);
  t.go({ type: 'act', name: 'heal', payload: { what: 'hp', ball: 2 } });
  assert.equal(t.sent.length, sent, '重试和旧的免摇请求都不能补点');
  await t.does('run-ball'); await t.does('run-ball');
  assert.deepEqual([t.v.scene, t.v.step, t.v.still], ['quiz', '', null]);
  t.dev('wrong', { stop: 1 }); t.dev('wrong', { stop: 1 });
  await t.open();
  assert.deepEqual([t.v.scene, t.v.focus, at.scene], ['ball', 'ball', 'quiz'], '重进不等，直接补');
  await t.does('run-ball');
  await t.does('run-ball');
  assert.equal(t.v.scene, 'story');
});

test('体力没了：题做完不在题里弹，从点「继续」起 1.7 秒', async () => {
  const t = table();
  t.dev('dice', { n: 6 });
  await t.open();
  await t.does('run-duel'); await t.does('run-duel'); await t.does('run-open');
  t.go({ type: 'act', name: 'points', payload: { hp: 3, sta: 1, luck: 2 } });
  await t.rest();
  await t.does('run-points');
  await t.page('question', { stop: 1, kit: {} });
  t.dev('stop', { stop: 1 });
  await t.page('stopped');
  assert.deepEqual(t.s.run.zero, ['sta']);
  assert.deepEqual([t.v.scene, t.v.step], ['quiz', '']);
  await t.does('q-shell');
  const rest = t.v.timers.find((x) => x.do === 'rest');
  assert.equal(rest.ms, 1700);
  await t.tick('leave');
  assert.deepEqual([t.v.scene, t.v.focus], ['story', 'watch']);
  assert.equal(t.v.timers.find((x) => x.do === 'rest').key, rest.key, '同一个钟接着走，不从头数');
  await t.tick('rest');
  assert.equal(t.v.scene, 'ball');
});

test('得星：收好以后 650 毫秒当场拼，到站真给的时候不演第二遍；满着也亮；答错过、剧情题没有', async () => {
  for (const [luck, wrong, clean] of [[1, 0, true], [5, 0, true], [5, 1, true], [1, 0, false]]) {
    const t = table(), why = `${luck} ${wrong} ${clean}`;
    t.dev('dice', { n: 14 });
    await t.open();
    await t.does('run-duel'); await t.does('run-duel'); await t.does('run-open');
    t.go({ type: 'act', name: 'points', payload: { hp: 4, sta: 10 - luck, luck } });
    await t.rest();
    await t.does('run-points');
    await t.page('question', { stop: 1, kit: {} });
    if (wrong) { t.dev('wrong', { stop: 1 }); await t.page('stopped'); await t.wait(); await t.does('run-feel'); }
    const feel = () => (t.v.parts.find((p) => p.name === 'run-feel') || { data: {} }).data;
    t.go({ type: 'seen', what: 'read', clean });
    assert.equal(feel().event, null);
    assert.equal(feel().over, true, '剩一颗的不再跳');
    assert.equal(t.v.timers.find((x) => x.do === 'star').ms, 650);
    await t.tick('star');
    const e = feel().event;
    if (wrong || !clean) { assert.equal(e, null, why); continue; }
    assert.deepEqual([e.type, e.k, e.from, e.to], ['gain', 'luck', luck, Math.min(5, luck + 1)], why);
    await t.does('run-feel');
    await t.does('q-shell', 2).catch(() => {}); // 还没到站，替身不会说演完
    t.dev('stop', { stop: 1, clean: 1 });
    await t.page('stopped');
    assert.equal(t.s.run.stat.luck, Math.min(5, luck + 1));
    assert.deepEqual(t.s.feels, [], `${why}：又演了一遍`);
    t.dev('stop', { stop: 2, clean: 1 });
    await t.page('stopped');
    assert.equal(t.s.feels.length, luck === 5 ? 0 : 1, '后面真的又得一颗照演');
  }
});

test('宠物模式赢了算一件事，回来接着走', async () => {
  const t = await opening(table());
  await t.does('run-pet');
  assert.equal(t.v.scene, 'pet');
  await t.does('run-pet-mode');
  assert.deepEqual(t.s.run.deeds, [1]);
  await t.does('run-pet-mode');
  assert.equal(t.v.scene, 'story');
});

test('宠物模式里花 1 点幸运摸一件：一站一次，连点只发一回，数字照服务器；故事页上不认', async () => {
  const t = await opening(table());
  const stop = t.s.run.road.now;
  const { luck } = t.s.run.stat;
  const touch = () => t.go({ type: 'act', name: 'touch', payload: { stop } });
  const mode = () => t.v.parts.find((p) => p.name === 'run-pet-mode').data;
  assert.equal(t.s.run.canTouch, true);
  touch();
  await t.rest();
  assert.equal(t.sent.includes('touch'), false);
  await t.does('run-pet');
  assert.equal(mode().touchFail, 0);
  touch();
  touch();
  await t.rest();
  assert.equal(t.sent.filter((x) => x === 'touch').length, 1);
  assert.deepEqual([t.s.run.stat.luck, t.s.run.touched.map((q) => q.stop), t.s.run.canTouch, mode().touchFail], [luck - 1, [stop], false, 0]);
});

test('没摸成就告诉宠物一声；断了再摸，服务器只扣一次', async () => {
  for (const how of ['down', 'lost']) {
    const t = await opening(table());
    const stop = t.s.run.road.now;
    const { luck } = t.s.run.stat;
    await t.does('run-pet');
    let bad = 1;
    t.net = (op) => (op === 'touch' && bad ? how : '');
    t.go({ type: 'act', name: 'touch', payload: { stop } });
    await t.rest();
    if (how === 'down') assert.equal(t.v.parts.find((p) => p.name === 'run-pet-mode').data.touchFail, 1);
    bad = 0;
    t.go({ type: 'act', name: 'touch', payload: { stop } });
    await t.rest();
    assert.deepEqual([t.s.run.stat.luck, t.s.run.touched.length], [luck - 1, 1], how);
  }
});

test('差一点就花幸运：补一次加一，够了就算过；同一次重发只扣一回', async () => {
  const t = await opening(table(), 14);
  for (let i = 0; i < 3; i += 1) await walk(t, { clean: 1 });
  await throwDie(t, 'mid', 7);
  assert.equal(t.v.focus, 'ask');
  const far = t.s.run.need.mid - t.s.run.mid.total;
  const { luck } = t.s.run.stat;
  assert.equal(t.s.run.mid.canNudge, far <= luck);
  t.go({ type: 'act', name: 'nudge', payload: { at: 'mid', seq: 0 } });
  t.go({ type: 'act', name: 'nudge', payload: { at: 'mid', seq: 0 } });
  await t.rest();
  assert.equal(t.sent.filter((x) => x === 'nudge').length, 1);
  assert.deepEqual([far, t.s.run.mid.nudges, t.s.run.mid.ok, t.s.run.stat.luck], [3, 1, false, luck - 1]);
  for (const seq of [1, 2]) { t.go({ type: 'act', name: 'nudge', payload: { at: 'mid', seq } }); await t.rest(); }
  assert.deepEqual([t.s.run.mid.nudges, t.s.run.mid.ok, t.s.run.stat.luck], [3, true, luck - 3]);
});

test('没开掷骰、急停：什么都不出现，急停解除接着走', async () => {
  const t = await table({ topicId: 0 }).open();
  assert.deepEqual([t.v.scene, t.v.parts.length, t.told('off').length], ['off', 0, 1]);
  const b = await opening(table());
  b.dev('off', { on: 1 });
  try {
    await b.page('open-roll', { kind: 'mid' });
    await b.page('stopped');
    assert.equal(b.v.scene, 'off');
  } finally { b.dev('off', { on: 0 }); }
  b.go({ type: 'online' });
  b.go({ type: 'begin' });
  await b.rest();
  assert.equal(b.v.scene, 'story');
});

test('断网：开局读不到、掷骰没成、做了没回、网回来', async () => {
  const t = table();
  t.net = () => 'down';
  await t.open();
  assert.deepEqual([t.v.scene, t.v.focus, t.v.notice.why], ['boot', 'notice', 'net']);
  t.net = () => '';
  t.go({ type: 'online' });
  await t.rest();
  assert.equal(t.v.scene, 'open');
  t.net = () => 'down';
  await t.does('run-duel');
  assert.deepEqual([t.v.focus, t.v.notice.text, t.v.fails], ['die', '断网了', 1]);
  t.net = (op) => (op === 'start' ? 'lost' : '');
  await t.does('run-duel');
  assert.ok(t.s.run.start, '做了没回：重读就看到');
  assert.equal(t.v.notice, null);
  assert.equal(t.v.focus, 'watch');
});

test('8 秒没回来停回手里；晚到的结果照样接上，不多掷', async () => {
  const t = table({ slow: 15 });
  await t.open();
  t.net = (op) => (op === 'start' ? 'late' : '');
  await t.does('run-duel');
  assert.deepEqual([t.v.notice.why, t.v.focus], ['slow', 'die']);
  t.holds.shift()();
  await t.rest();
  assert.equal(t.v.notice, null, '其实成了，提示收掉');
  const { n } = t.s.run.start;
  assert.equal(t.v.focus, 'watch');
  t.net = () => '';
  t.go({ type: 'act', name: 'start', payload: {} });
  await t.rest();
  assert.equal(t.s.run.start.n, n);
});

test('没有组件接手的一步：再试一次先重读，做成了就不再发', async () => {
  const t = await opening(table({ slow: 15 }));
  t.dev('hint', { stop: 1 });
  t.net = (op) => (op === 'hint' ? 'late' : '');
  await t.page('act', { op: 'hint', args: { stop: 1 } });
  assert.deepEqual([t.v.focus, t.v.notice.do], ['notice', 'retry']);
  const before = t.sent.filter((x) => x === 'hint').length;
  t.holds.length = 0;
  t.net = () => '';
  await t.press('notice', 'retry');
  assert.equal(t.sent.filter((x) => x === 'hint').length, before);
  assert.equal(t.s.run.swaps, 1);
  t.net = () => 'down';
  await t.page('act', { op: 'item', args: { do: 'drop', stop: 9 } });
  t.net = () => '';
  await t.press('notice', 'retry');
  assert.equal(t.v.notice.why, 'refused', '真没做成才再发一次');
});

test('每一种 why 都有画面，也都走得出去', async () => {
  const no = (code, errorCode, msg) => ({ code, errorCode, msg });
  const cases = [[no(401, 'DR_LOGIN', ''), 'login', 'login'], [no(409, 'DR_NEED_UPDATE', ''), 'update', 'update'], [no(409, 'DR_CONFLICT', ''), 'conflict', ''], [no(409, 'DR_ORDER', '还没到这一步'), 'refused', '']];
  for (const [res, why, press] of cases) {
    const t = table();
    await t.open();
    t.net = (op) => (op === 'start' ? res : '');
    await t.does('run-duel');
    assert.equal(t.v.notice.why, why);
    assert.ok(t.v.notice.text);
    if (press) {
      assert.equal(t.v.focus, 'notice');
      await t.press('notice', press);
      assert.equal(t.told(press).length, 1);
    } else {
      assert.equal(t.v.focus, 'die');
      await t.tick('notice');
      assert.equal(t.v.notice, null);
    }
    t.net = () => '';
    await t.does('run-duel');
    assert.ok(t.s.run.start);
  }
  const t = table();
  await t.open();
  t.net = () => no(409, 'DR_OFF', '');
  await t.does('run-duel');
  assert.equal(t.v.scene, 'off');
  const b = table();
  b.net = () => no(404, 'DR_NOT_YOURS', '找不到这一局');
  await b.open();
  assert.equal(b.v.notice.text, '找不到这一局');
  await b.press('notice', 'leave');
  assert.equal(b.told('leave').length, 1);
});

test('连点只发一次；回执来两次不多走一步；旧状态不盖新的', async () => {
  const t = table({ twice: true });
  await t.open();
  for (let i = 0; i < 10; i += 1) t.go({ type: 'act', name: 'start', payload: {} });
  await t.rest();
  assert.equal(t.sent.filter((x) => x === 'start').length, 1);
  const old = JSON.parse(JSON.stringify(t.s.run));
  await t.does('run-duel'); await t.does('run-open'); await t.does('run-points');
  t.go({ type: 'run', run: old });
  assert.ok(t.s.run.stat);
  assert.equal(t.v.scene, 'points');
});

test('开局和分点跳不过去', async () => {
  const t = await table().open();
  t.go({ type: 'done', part: 'run-duel' });
  t.go({ type: 'done', part: 'run-open' });
  t.go({ type: 'done', part: 'run-points' });
  await t.page('question', { stop: 1, kit: {} });
  await t.page('pet-open');
  await t.page('open-roll', { kind: 'mid' });
  await t.page('memento');
  assert.deepEqual([t.v.scene, t.v.focus], ['open', 'die']);
});

test('走到一半点进度：护照翻开在最近那一站，合上、按返回都回故事，搁着的球不自己弹', async () => {
  const t = table(); await opening(t); await walk(t, { clean: 1 });
  const sent = t.sent.length;
  await t.page('book');
  assert.deepEqual([t.v.scene, t.v.focus, t.v.parts.map((p) => p.name)], ['book', 'watch', ['run-passport']]);
  const [p] = t.v.parts; assert.deepEqual([p.data.open, p.data.seen], [true, true]);
  const nodes = [{ nodeId: 1, name: '一', done: true, doneAt: 1767000000000 }, { nodeId: 2, name: '二', done: false }];
  const [trip] = dress(p, t.s.run, { passport: { play: { nodes } } }).trips;
  assert.equal(trip.open, true); assert.equal(trip.total, 2);
  t.go({ type: 'act', name: 'close' }); assert.equal(t.v.scene, 'story');
  await t.page('book'); await t.page('back'); assert.equal(t.v.scene, 'story');
  await t.page('question', { stop: t.s.run.road.now, kit: {} }); await t.page('book'); assert.equal(t.v.scene, 'quiz', '题开着点不到');
  await t.page('question-close');
  await t.page('book'); t.go({ type: 'broken', part: 'run-passport' }); assert.equal(t.v.scene, 'story', '画不出来就回故事');
  await t.page('book'); assert.equal(t.v.scene, 'story');
  assert.ok(!t.sent.slice(sent).some((op) => op !== 'state'), '看一眼不改这一局');
  t.s.broken = {}; t.s.parked = { hold: true, at: t.s.run.road.now }; const held = t.s.parked;
  await t.page('book'); t.go({ type: 'act', name: 'close' }); assert.deepEqual(t.s.parked, held);
});

test('看过护照的再进来：直接是翻开盖好章的那一页，返回再点还是它；编号没到先空着，读不到给重试', async () => {
  const run = require('../../../contract/dice-run/samples.json')['圆满'], open = (r, more) => { let s = flow.next(flow.create({ taleDone: true, book: false, ...more }), { type: 'begin' }); s = flow.next(s.state, { type: 'answer', id: s.ask.id, res: { ok: true, run: r } }); return s; };
  let q = open(run); const say = (e) => { q = flow.next(q.state, e); return q.view; };
  assert.deepEqual([q.view.scene, q.view.parts[0].data.seen, q.view.notice], ['passport', true, null]);
  assert.equal(say({ type: 'act', name: 'back' }).scene, 'read'); assert.equal(say({ type: 'page', name: 'memento' }).scene, 'passport'); assert.equal(q.view.parts[0].data.seen, true);
  assert.equal(open(run, { taleDone: false }).view.scene, 'read', '结局没讲完的先接着讲'); assert.equal(open(run, { book: true }).view.scene, 'ending', '没看过的不直接给');
  q = open({ ...run, card: null }); assert.deepEqual([q.view.scene, q.view.notice, q.view.parts.length, q.ask.op], ['passport', null, 1, 'state'], '先出空页，自己再要一次');
  say({ type: 'answer', id: q.ask.id, res: { ok: true, run: { ...run, card: null } } }); assert.equal(q.view.notice.btn, '再试一次');
  say({ type: 'press', on: 'notice', do: 'reread' }); assert.equal(q.view.notice, null); assert.equal(say({ type: 'answer', id: q.ask.id, res: { ok: false, why: 'net' } }).notice.btn, '再试一次');
  say({ type: 'press', on: 'notice', do: 'reread' }); say({ type: 'answer', id: q.ask.id, res: { ok: true, run } }); assert.deepEqual([q.view.scene, q.view.notice], ['passport', null]);
  // 第一次演完、票夹没走成退回来的，再点是看过的那一页
  q = open(run, { book: true }); say({ type: 'page', name: 'passport' }); assert.equal(q.view.parts[0].data.seen, false); say({ type: 'done', part: 'run-passport' }); assert.equal(q.view.parts[0].data.seen, false, '停在票夹那一格时不换'); say({ type: 'page', name: 'back' }); say({ type: 'page', name: 'memento' }); assert.equal(q.view.parts[0].data.seen, true);
});

test('子组件坏了：静态画面一步不少走到护照', async () => {
  const t = await table().open();
  ['run-duel', 'run-open', 'run-points', 'run-ball', 'q-shell', 'story-ending', 'run-passport', 'run-feel', 'run-pet', 'run-pet-mode'].forEach((part) => t.go({ type: 'broken', part }));
  const seen = [];
  t.dev('dice', { n: '4,3,2,20' });
  for (let i = 0; i < 60 && t.v.scene !== 'passport'; i += 1) {
    if (t.v.focus === 'ball' && !t.v.still) {
      assert.deepEqual(t.v.parts.map((p) => p.name), ['run-ball']);
      await t.does('run-ball'); await t.does('run-ball');
      continue;
    }
    assert.equal(t.v.parts.length, 0);
    if (t.v.still) {
      seen.push(`${t.v.scene}:${t.v.still.do}`);
      const { do: action } = t.v.still, sent = t.sent.length;
      await t.press('still', action);
      if (action === 'heal') {
        assert.equal(t.sent.length, sent); assert.equal(t.v.focus, 'ball');
        assert.deepEqual(t.v.parts.map((p) => p.name), ['run-ball']);
      }
    } else if (t.v.timers.some((x) => x.do === 'leave')) await t.tick('leave');
    else if (t.v.timers.some((x) => ['free', 'due', 'rest'].includes(x.do))) await t.wait();
    else if (t.v.focus.endsWith('-die')) await t.page('open-roll', { kind: t.v.focus.slice(0, 3) });
    else if (t.v.focus === 'ending-text') await t.page('ending-bottom');
    else if (t.s.run.road.now) {
      await t.page('question', { stop: t.s.run.road.now, kit: {} });
      if (t.s.run.road.now === 1) t.dev('wrong', { stop: 1 }), t.dev('wrong', { stop: 1 });
      t.dev('stop', {});
      await t.page('stopped');
    }
  }
  assert.equal(t.v.scene, 'passport');
  ['open:start', 'open:next', 'points:points', 'ball:heal', 'duel:roll', 'duel:reroll', 'duel:next', 'ending:memento'].forEach((x) => assert.ok(seen.includes(x), `没走到 ${x}`));
  assert.ok(t.told('question-fallback').length > 0);
});

test('组件一直不说演完：到点换静态画面', async () => {
  const t = await table().open();
  t.dev('dice', { n: 8 });
  await t.does('run-duel');
  await t.tick('stuck');
  assert.equal(t.v.still.do, 'next');
  await t.press('still', 'next');
  await t.tick('stuck');
  await t.press('still', 'next');
  assert.equal(t.v.scene, 'points');
});

// ---------- 随机走 ----------
const rnd = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
async function wander(i) {
  const r = rnd(i * 7919 + 1);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const topicId = pick([1, 4, 4, 5, 6]);
  const t = table({ topicId, twice: r() < 0.2 });
  const flaky = r() < 0.4;
  t.net = () => (flaky && r() < 0.15 ? pick(['down', 'lost', 'race']) : '');
  t.dev('hint', { stop: 1 + Math.floor(r() * 4) });
  await t.open();
  let last = 0;
  for (let k = 0; k < 400; k += 1) {
    const { v, s } = t;
    if (s.run && s.run.stateVersion < last) assert.fail('状态倒退');
    last = s.run ? s.run.stateVersion : 0;
    if (v.scene === 'passport') return { t, k };
    if (r() < 0.03) { await t.open(); continue; } // 杀掉重进
    if (r() < 0.02 && v.parts.length) { t.go({ type: 'broken', part: pick(v.parts).name }); await t.rest(); continue; }
    if (v.notice && v.notice.btn) { await t.press('notice', v.notice.do); continue; }
    if (v.still) { await t.press('still', v.still.do2 && r() < 0.5 ? v.still.do2 : v.still.do); continue; }
    const out = ['leave', 'gone'].find((d) => v.timers.some((x) => x.do === d));
    if (out) { await t.tick(out); continue; }
    const soon = v.timers.filter((x) => ['free', 'star', 'due', 'rest'].includes(x.do));
    if (soon.length && r() < 0.5) { t.go({ type: 'tick', key: pick(soon).key }); await t.rest(); continue; }
    if (v.scene === 'quiz' && !v.step && r() < 0.3) { t.go({ type: 'seen', what: pick(['wrong', 'read']) }); await t.rest(); continue; }
    const front = v.parts.slice().reverse().find((p) => p.name !== 'run-pet' && can(t, p).length);
    const part = front && front.name;
    if (part === 'q-shell' && s.quiz.stop !== 0 && !s.run.answers.some((a) => a.stop === s.quiz.stop)) {
      const x = r();
      if (x < 0.4) t.dev('wrong', { stop: s.quiz.stop });
      else if (x < 0.5) { await t.does('q-shell', 2); continue; } else t.dev('stop', { stop: s.quiz.stop, clean: r() < 0.5 ? 1 : 0, ...(topicId === 5 && s.quiz.stop === 2 ? { to: pick([3, 4]) } : {}) });
      await t.page('stopped');
      continue;
    }
    if (part) {
      const n = can(t, front).length;
      await t.does(part, Math.floor(r() * n));
      continue;
    }
    if (v.scene === 'read') { await t.page(v.focus === 'ending-text' ? 'ending-bottom' : 'memento'); continue; }
    if (v.scene !== 'story') { assert.fail(`没有能做的事：${v.scene}/${v.step} ${v.focus}`); }
    const x = r();
    if (x < 0.08) await t.page('pet-open');
    else if (s.run.side && !s.run.side.done && x < 0.5) await t.page('question', { stop: 0 });
    else if (s.run.canRoll && (s.run.road.over || x < 0.7)) { await t.page('open-roll', { kind: s.run.canRoll }); } else if (s.run.road.now) {
      if (t.s.broken['q-shell']) { t.dev('stop', {}); await t.page('stopped'); } else await t.page('question', { stop: s.run.road.now, kit: {} });
    } else await t.page('stopped');
  }
  return assert.fail(`第 ${i} 局 400 步没走完：${t.v.scene}/${t.v.step} ${t.v.focus}`);
}

test('随机走 2000 局：没有死路，没有跳步', async () => {
  const ends = {};
  for (let i = 0; i < 2000; i += 1) {
    const { t } = await wander(i);
    const { run } = t.s;
    assert.ok(run.start && run.stat && run.end.final && run.ending && run.card, `第 ${i} 局少了一步`);
    ends[run.ending.version] = (ends[run.ending.version] || 0) + 1;
  }
  ['whole', 'regret', 'plain'].forEach((k) => assert.ok(ends[k] > 20, `${k} 只出现 ${ends[k]} 次`));
});

// ---------- 接线：真的 index.js 和占位替身，放进一个最小的组件环境 ----------
function runtime() {
  const defs = {};
  const live = new Set();
  let cur = '';
  const old = { Component: global.Component, Behavior: global.Behavior, wx: global.wx };
  const hooks = {};
  const storage = {};
  global.Behavior = (b) => b;
  global.Component = (d) => { defs[cur] = d; };
  global.wx = {
    onError: (f) => { hooks.error = f; }, offError: () => { hooks.error = null; }, onNetworkStatusChange: (f) => { hooks.net = f; }, offNetworkStatusChange: () => { hooks.net = null; },
    getStorageSync: (k) => storage[k], getMenuButtonBoundingClientRect: () => ({ left: 290, top: 48, bottom: 80 }), getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, statusBarHeight: 44 }),
  };
  ['stage', 'ph'].forEach((k) => { cur = k; const f = at(`components/run-stage/${k === 'ph' ? 'test/stand-in' : 'index'}.js`); delete require.cache[f]; require(f); });
  const all = (d, k) => Object.assign({}, ...(d.behaviors || []).map((b) => b[k] || {}), d[k] || {});
  const make = (kind, props, on) => {
    const d = defs[kind];
    const c = { ...all(d, 'methods'), dataset: {}, data: { ...d.data } };
    Object.entries(all(d, 'properties')).forEach(([k, p]) => { c.data[k] = p.value; });
    Object.assign(c.data, props);
    c.setData = (o, cb) => { Object.assign(c.data, JSON.parse(JSON.stringify(o))); if (c.painted) c.painted(); if (cb) cb(); };
    c.triggerEvent = (name, detail) => on(name, detail);
    c.watch = () => Object.values(d.observers || {}).forEach((f) => f.call(c, c.data.look, c.data.pal));
    c.life = (k) => d.lifetimes[k] && d.lifetimes[k].call(c);
    c.page = (k) => d.pageLifetimes[k].call(c);
    live.add(c);
    return c;
  };
  return { make, hooks, storage, end: () => Object.assign(global, old) };
}

function mountStage(rt, user, opts = {}) {
  const out = { run: [], view: [], page: [] };
  const kids = {};
  const missing = new Set(opts.missing || []);
  const stage = rt.make('stage', { look: 'paper', pal: 'yellow', pet: 'gudu', remote: !!opts.remote }, (name, detail) => out[name].push(detail));
  stage.selectComponent = (id) => kids[id === '#pet' ? 'run-pet' : id.slice(1)] || null;
  // 照 index.wxml：有 d[名字] 才挂，数据变了传进去，事件交给同名方法
  stage.painted = () => {
    Object.keys(kids).forEach((k) => { if (!stage.data.d[k]) delete kids[k]; });
    Object.keys(stage.data.d).forEach((k) => {
      if (missing.has(k)) return;
      const born = !kids[k];
      if (born) {
        const target = { dataset: { part: k } };
        const on = { act: 'onAct', done: 'onDone', feel: 'onFeel' };
        kids[k] = rt.make('ph', {}, (name, detail) => stage[on[name]]({ detail, currentTarget: target }));
        kids[k].dataset.part = k;
      }
      Object.assign(kids[k].data, { run: stage.data.run, data: stage.data.d[k] });
      if (born) kids[k].life('attached'); else kids[k].watch();
    });
  };
  stage.watch();
  stage.life('attached');
  const send = async (url, method, data) => { if (opts.down && opts.down()) throw { errMsg: 'request:fail' }; return JSON.parse(JSON.stringify(call(user, method, url, data))); };
  stage.start({ send, topicId: 4, state: opts.state });
  const wait = async () => { for (let i = 0; i < 12; i += 1) await new Promise((r) => { setImmediate(r); }); };
  const tap = async (k, i = 0) => { assert.ok(kids[k], `${k} 没挂上`); kids[k].onTap({ currentTarget: { dataset: { i } } }); await wait(); };
  return { stage, kids, out, wait, tap };
}

test('接线：真的 index.js 走到分点；断网等满 35 秒才提示；出错换静态画面；拆掉不留东西', async (t) => {
  const rt = runtime();
  try {
    rt.storage.play_reduced_motion = true;
    let down = false;
    const q = mountStage(rt, 'wire1', { down: () => down });
    await q.wait();
    const last = () => q.out.view[q.out.view.length - 1];
    assert.equal(q.stage.data.reduced, true);
    assert.equal(last().focus, 'die');
    assert.match(q.stage.data.vars, /--pr-bg:/);
    let fails = 0;
    q.kids['run-duel'].fail = (why) => { assert.equal(why, 'net'); fails += 1; };
    down = true;
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    const pass = async (n) => { for (let i = 0; i < n; i += 1) { t.mock.timers.tick(1000); for (let k = 0; k < 30; k += 1) await null; } };
    q.tap('run-duel');
    await pass(33);
    assert.deepEqual([fails, q.stage.data.notice], [0, null]);
    await pass(3);
    t.mock.timers.reset();
    assert.equal(fails, 1);
    assert.equal(q.stage.data.notice.text, '断网了');
    down = false;
    await q.tap('run-duel');
    assert.equal(q.stage.data.notice, null);
    assert.ok(q.stage.data.run.start);
    assert.equal(q.out.run[q.out.run.length - 1].run.start, null, '没演完不告诉故事页');
    rt.hooks.error('TypeError: x\n at playrun/components/run-duel/index.js:3');
    assert.equal(q.stage.data.still.do, 'next');
    assert.equal(q.kids['run-duel'], undefined);
    q.stage.onPress({ currentTarget: { dataset: { on: 'still', do: 'next' } } });
    await q.tap('run-open');
    await q.tap('run-points');
    await q.tap('run-points');
    assert.equal(last().scene, 'story');
    assert.equal(last().pet, 'gudu');
    q.stage.page('hide');
    assert.equal(Object.keys(q.stage._bells).length, 0);
    q.stage.page('show');
    await q.wait();
    q.stage.life('detached');
    assert.equal(rt.hooks.error, null);
    assert.equal(rt.hooks.net, null);
  } finally { rt.end(); }
});

test('接线：子组件三秒还没挂上，换静态画面', async (t) => {
  const rt = runtime();
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try {
    const q = mountStage(rt, 'wire2', { missing: ['run-duel'] });
    await q.wait();
    for (let i = 0; i < 260; i += 1) { t.mock.timers.tick(16); await Promise.resolve(); }
    await q.wait();
    assert.equal(q.stage.data.still.do, 'start');
    q.stage.life('detached');
  } finally { rt.end(); }
});

test('demo：全赢、全输、归零、断网、重进，都一口气走到护照', async () => {
  const { scenes } = require(at('components/run-stage/demo.js'));
  const { fakeClock } = require(at('core/clock.js'));
  for (const name of ['全赢', '全输', '归零', '断网', '重进']) {
    const clock = fakeClock();
    const live = await scenes[name].mount({ clock, pet: 'peng', root: { innerHTML: '' }, text() {} });
    for (let i = 0; i < 100 && live.now().v.scene !== 'passport'; i += 1) { clock.adv(400); for (let k = 0; k < 4; k += 1) await new Promise((r) => { setImmediate(r); }); }
    assert.equal(live.now().v.scene, 'passport', `${name}：${live.trail.join(' ')}`);
    if (name === '归零') assert.ok(live.trail.includes('ball'));
    live.free();
    clock.free();
  }
});

// ---------- remote：故事页拿不到画布，另一个总控在普通页面里从 state 接着演 ----------
const AT_HOME = ['story', 'read', 'off'];
const visits = (t) => t.told('visit').map((m) => m.payload.state);
const plain = (v) => JSON.parse(JSON.stringify(v));
// quit(场景) 为真就半路返回
async function visitor(home, state, quit = () => false) {
  const t = table({ user: home.user });
  await t.open(state);
  const seen = [t.v.scene];
  let left = false;
  for (let k = 0; k < 80 && !AT_HOME.includes(t.v.scene); k += 1) {
    if (quit(t.v.scene)) { left = true; break; }
    if (t.v.scene === 'passport') break;
    if (t.v.timers.some((x) => x.do === 'leave')) await t.tick('leave');
    else if (t.v.timers.some((x) => ['free', 'due', 'rest'].includes(x.do))) await t.wait();
    else {
      const p = t.v.parts.slice().reverse().find((x) => x.name !== 'run-pet' && can(t, x).length);
      if (p.name === 'q-shell' && p.data.stop !== 0 && !t.s.run.answers.some((a) => a.stop === p.data.stop)) {
        t.dev('stop', { stop: p.data.stop, clean: 1 });
        await t.page('stopped');
      } else await t.does(p.name, t.v.focus === 'ask' ? 1 : 0);
    }
    if (seen[seen.length - 1] !== t.v.scene) seen.push(t.v.scene);
  }
  return { state: plain(flow.pack(t.s)), left, seen, last: t.v.scene, sent: t.sent.filter((x) => x !== 'state') };
}

async function twoPages({ dice, quit, pet = 0, wrong = 0 }) {
  const home = table({ remote: true });
  home.dev('dice', { n: dice });
  await home.open();
  const steps = [];
  const sent = [];
  const left = { pet, wrong };
  let done = 0;
  for (let k = 0; k < 160; k += 1) {
    const all = visits(home);
    if (all.length > done) {
      assert.equal(all.length, done + 1, '一步只发一次 visit');
      const r = await visitor(home, plain(all[done]), quit);
      done += 1;
      steps.push(r.seen.join('>'));
      sent.push(...r.sent);
      if (r.last === 'passport' && !r.left) return { home, steps, sent };
      const gone = home.told('leave').length;
      home.go({ type: 'resume', state: r.state, left: r.left });
      await home.rest();
      await home.page('stopped');
      if (r.left) assert.equal(visits(home).length, done, `${r.last} 半路返回，马上又发`);
      if (home.told('leave').length > gone) await home.open(); // 故事页跟着离开了，再进来
      continue;
    }
    const { run } = home.s;
    if (home.v.parts.some((p) => p.name === 'run-feel')) await home.does('run-feel');
    else if (home.v.timers.some((x) => ['free', 'due', 'rest'].includes(x.do))) await home.wait();
    else if (home.v.scene === 'read') await home.page(home.v.focus === 'ending-text' ? 'ending-bottom' : 'memento');
    else if (left.pet > 0) { left.pet -= 1; await home.page('pet-open'); } else if (home.v.focus.endsWith('-die')) await home.page('open-roll', { kind: home.v.focus.slice(0, 3), from: { x: 1, y: 2, w: 3 } });
    else if (home.v.focus === 'side') await home.page('question', { stop: 0 });
    else if (left.wrong > 0) { left.wrong -= 1; home.dev('wrong', { stop: run.road.now }); await home.page('stopped'); } else await home.page('question', { stop: run.road.now, kit: {} });
  }
  return assert.fail(`没走完：${steps.join(' ')}，停在 ${home.v.scene}/${home.v.focus}`);
}

test('remote：两个总控接同一局，从开局走到护照，不丢步、同一个动作不重复发', async () => {
  const { home, steps, sent } = await twoPages({ dice: '20,20,20' });
  assert.deepEqual(steps, ['open>points>story', 'quiz>story', 'quiz>story', 'quiz>story', 'duel>story', 'quiz>story', 'quiz>story', 'duel>ending>read', 'ending>passport']);
  assert.deepEqual(sent, ['start', 'points', 'roll', 'side', 'roll']);
  assert.deepEqual(home.sent.filter((x) => x !== 'state'), [], '故事页自己一个动作都不发');
  const v = visits(home);
  assert.deepEqual([v[4].scene, v[4].kind, v[4].from], ['duel', 'mid', { x: 1, y: 2, w: 3 }]);
  v.forEach((x) => assert.deepEqual([x.flight, x.queue, x.reading, x.dirty], [null, [], 0, true]));
});

test('remote：每个场景半路返回一次，再进都走得完，不来回弹', async () => {
  for (const scene of ['open', 'points', 'duel', 'ball', 'quiz', 'pet', 'ending', 'passport']) {
    for (const after of [0, 1]) { // 刚进去就返回；做了一下才返回
      let hit = 0;
      let seen = 0;
      const quit = (now) => {
        if (now !== scene || hit) return false;
        seen += 1;
        if (seen <= after) return false;
        hit += 1;
        return true;
      };
      const { sent } = await twoPages({ dice: '4,20,20', quit, pet: 1, wrong: 2 });
      if (after === 0) assert.equal(hit, 1, `没走到 ${scene}`);
      ['start', 'points'].forEach((x) => assert.equal(sent.filter((y) => y === x).length, 1, `${scene}：${x}`));
      assert.equal(sent.filter((x) => x === 'roll').length, 2, `${scene}：roll`);
    }
  }
});

test('remote：开局返回就离开；掷出去没等到回应就返回，重读到了也不弹', async () => {
  const a = table({ remote: true });
  await a.open();
  a.go({ type: 'resume', state: visits(a)[0], left: true });
  await a.rest();
  assert.deepEqual([a.told('leave').length, visits(a).length], [1, 1]);

  const t = table({ remote: true });
  t.dev('dice', { n: '3,3,3' });
  await t.open();
  t.go({ type: 'resume', state: (await visitor(t, visits(t)[0])).state, left: false });
  await t.rest();
  for (let i = 0; i < 4; i += 1) { t.dev('stop', { skip: 1 }); await t.page('stopped'); }
  for (const kind of ['mid', 'end']) {
    const n = visits(t).length;
    await t.page('open-roll', { kind, from: null });
    assert.equal(visits(t).length, n + 1);
    const state = visits(t)[n];
    assert.equal(state.seen[kind], null);
    call(t.user, 'POST', '/api/play/check/run/roll', { topicId: 4, at: kind }); // 那边发出去了，回应没等到
    t.go({ type: 'resume', state, left: true });
    await t.rest();
    assert.equal(visits(t).length, n + 1, `${kind} 重读到以后又弹`);
    assert.deepEqual([t.v.scene, t.v.focus, t.s.run.phase], ['story', `${kind}-die`, 'ASK']);
    await t.page('open-roll', { kind, from: null });
    const back = await visitor(t, visits(t)[n + 1]);
    assert.deepEqual(back.sent, ['accept']);
    t.go({ type: 'resume', state: back.state, left: false });
    await t.rest();
  }
  assert.equal(t.s.run.phase, 'DONE');
});

test('remote 接线：真的 index.js 不建子组件、不开钟，visit 交给故事页', async () => {
  const rt = runtime();
  try {
    const q = mountStage(rt, 'wire3', { remote: true });
    await q.wait();
    assert.equal(q.out.page.length, 1);
    assert.deepEqual([q.out.page[0].type, q.out.page[0].payload.state.scene], ['visit', 'open']);
    assert.deepEqual([Object.keys(q.stage.data.d), Object.keys(q.stage._bells)], [[], []]);
    const away = mountStage(rt, 'wire3', { state: q.out.page[0].payload.state });
    await away.wait();
    q.stage.page('hide');
    await away.tap('run-duel');
    assert.ok(away.stage.state().run.start);
    assert.equal(away.stage.state().seen.start, null, '没演完，带回来也不露点数');
    q.stage.page('show');
    q.stage.resume(away.stage.state(), false);
    await q.wait();
    assert.equal(q.out.page.length, 1);
    assert.equal(q.stage.data.still.do, 'visit');
    assert.equal(q.out.run[q.out.run.length - 1].run.start, null);
    away.stage.life('detached');
    assert.equal(away.stage.state(), null);
    q.stage.onPress({ currentTarget: { dataset: { on: 'still', do: 'visit' } } });
    assert.equal(q.stage._s.away, true);
    q.stage.resume(null, false); // 那边什么都没带回来
    await q.wait();
    assert.equal(q.stage._s.away, false);
    assert.equal(q.stage.data.still.do, 'visit', '能再点一次');
    q.stage.life('detached');
  } finally { rt.end(); }
});

// ---------- 逐项判题、剧情选择的新格式 ----------
test('主线题做一半，去支线做一步，再回主线：序号接得上，做对的还在，能做完', async () => {
  const t = await opening(table({ topicId: 1 }), 20);
  for (let i = 0; i < 3; i += 1) await walk(t, { skip: 1 });
  await throwDie(t, 'mid', 20);
  await land(t);
  const step = (stop, payload) => { t.go({ type: 'act', name: 'check', payload: { stop, payload } }); return t.rest(); };
  await t.page('question', { stop: 4, kit: {} });
  await step(4, { pair: ['a', '1'] });
  await step(4, { pair: ['b', '2'] });
  assert.equal(t.s.run.judges[4].seq, 2);
  await t.page('question-close');
  await t.page('question', { stop: 0 });
  await step(0, { text: '等他来' });
  assert.equal(t.s.run.judges[0].seq, 1);
  await t.page('question-close');
  await t.page('question', { stop: 4, kit: {} });
  assert.deepEqual(t.s.run.judges[4].done.pairs, [['a', '1'], ['b', '2']]);
  await step(4, { pair: ['c', '3'] });
  assert.equal(t.s.run.judges[4].seq, 3);
  t.net = (op) => (op === 'check' ? 'lost' : '');
  await step(4, { pair: ['d', '4'] });
  assert.deepEqual([t.s.run.judges[4].seq, t.s.run.judges[4].result, t.v.notice], [4, 'solved', null], '回应丢了，重读认得出已经做成');
});

test('支线的剧情选择：题面转成外壳认的 kit', () => {
  const kit = (config) => dress({ name: 'q-shell', data: { stop: 0 } }, { side: { title: '支线', tries: 1, done: false, question: { kind: 'story', kit: 'branch', config } } }).kit;
  const now = kit({ enabled: true, steps: [{ id: 's2', title: '规矩', body: '正文', terminal: false, options: [{ id: 'a', label: '甲' }, { id: 'b', label: '乙' }] }] });
  assert.deepEqual([now.type, now.stepId, now.title, now.body, now.ended, now.options], ['branch', 's2', '规矩', '正文', false, [{ id: 'a', t: '甲' }, { id: 'b', t: '乙' }]]);
});

test('接线：重读回来内容没变，也告诉 run-duel 一声；没读到也告诉它', async () => {
  const rt = runtime();
  try {
    let down = false;
    const q = mountStage(rt, 'wire4', { down: () => down });
    await q.wait();
    const duel = q.kids['run-duel'];
    let heard = 0;
    let fails = 0;
    duel.watch = () => { heard += 1; };
    duel.fail = () => { fails += 1; };
    duel.fireAct('refresh');
    await q.wait();
    assert.equal(heard, 1);
    down = true;
    duel.fireAct('refresh');
    await q.wait();
    assert.equal(fails, 1);
    q.stage.life('detached');
  } finally { rt.end(); }
});

// ---------- 按返回：先回故事，不离开主题，做过的都在 ----------
const goBack = async (t) => {
  await t.page('back');
  assert.ok(t.v.parts.length && t.v.parts.every((p) => p.name === 'run-feel' || p.data.back), '退场这一段组件还在，知道是往回走');
  assert.ok(t.v.timers.some((x) => x.do === 'leave' && x.ms === 600));
  await t.tick('leave');
  assert.equal(t.told('leave').length, 0, '不离开主题');
};
const stays = async (t, focus) => {
  assert.deepEqual([t.v.scene, t.v.focus], ['story', focus]);
  for (const ev of ['stopped', 'stopped']) { await t.page(ev); assert.deepEqual([t.v.scene, t.v.focus], ['story', focus], '重读到了也不自己再开'); }
};

test('返回：开局、分点还没有故事可回，总控不动，离不离开由故事页定；再打开接着来', async () => {
  const t = table();
  t.dev('dice', { n: 14 });
  await t.open();
  const still = async (scene) => { await t.page('back'); assert.deepEqual([t.v.scene, t.v.step === 'leave', t.told('leave').length, t.told('die-idle').length], [scene, false, 0, 0]); };
  await still('open');
  await t.does('run-duel'); await t.does('run-duel'); await t.does('run-open');
  await still('points');
  const again = table({ user: t.user });
  await again.open();
  assert.deepEqual([again.v.scene, again.s.run.start.n], ['points', 14], '掷过的不再掷');
  await again.does('run-points'); await again.does('run-points');
  assert.deepEqual([again.v.scene, again.v.focus], ['story', 'stop']);
});

test('返回：开局的骰子正滚着按返回，照滚，点数算数，接着分点', async () => {
  const t = table();
  t.dev('dice', { n: 14 });
  await t.open();
  t.net = (op) => (op === 'start' ? 'late' : '');
  const p = t.v.parts.find((x) => x.name === 'run-duel');
  const m = can(t, p)[0];
  t.go({ type: 'act', name: m.name, payload: m.payload });
  t.go({ type: 'page', name: 'back' });
  assert.ok(t.v.scene === 'open' && !t.v.timers.some((x) => x.do === 'leave'));
  t.holds.forEach((f) => f());
  await t.rest();
  assert.equal(t.s.run.start.n, 14, '掷出去的算数');
  await t.does('run-duel'); await t.does('run-open');
  assert.deepEqual([t.v.scene, t.sent.filter((x) => x === 'start').length], ['points', 1]);
});

test('返回：刚扔出去、还没来得及问就走，那一掷照问；手上别的不算', async () => {
  const t = await opening(table({ topicId: 1 }), 20);
  for (let i = 0; i < 3; i += 1) await walk(t, { skip: 1 });
  await t.page('open-roll', { kind: 'mid', from: null });
  await t.page('back');
  t.go({ type: 'act', name: 'reroll', payload: { at: 'mid' } });
  assert.equal(t.sent.includes('reroll'), false);
  t.go({ type: 'act', name: 'roll', payload: { at: 'mid' } });
  await t.rest();
  assert.ok(t.s.run.mid, '掷出去的算数');
  await t.tick('leave');
  assert.equal(t.v.scene, 'story');
});

test('返回：路上那颗、恢复球、支线题、宠物，都先回故事，点了接着来', async () => {
  const t = await opening(table({ topicId: 1 }), 20);
  await t.page('pet-open');
  await goBack(t);
  await stays(t, 'stop');
  await t.page('question', { stop: 1, kit: {} });
  await t.page('back');
  await t.tick('gone');
  assert.deepEqual(t.told('question-closed').pop().payload, { stop: 1 });
  await stays(t, 'stop');
  for (let i = 0; i < 3; i += 1) await walk(t, { skip: 1 });
  await t.page('open-roll', { kind: 'mid', from: null });
  await goBack(t);
  await stays(t, 'mid-die');
  await throwDie(t, 'mid', 20);
  await land(t);
  assert.equal(t.v.focus, 'side');
});

test('返回：恢复球收起来不再弹，走到下一站再说', async () => {
  const t = await opening(table(), 5);
  for (let i = 0; i < 12 && t.v.scene !== 'ball'; i += 1) {
    t.dev('wrong', { stop: t.s.run.road.now });
    await t.page('stopped');
    while (t.v.parts.some((x) => x.name === 'run-feel')) await t.does('run-feel');
    if (!t.s.run.stat.hp) await t.wait();
  }
  assert.equal(t.v.scene, 'ball');
  await t.page('back');
  t.go({ type: 'act', name: 'keep', payload: { part: 'ball', state: { at: 'x', hits: [2] } } });
  await t.tick('leave');
  await t.page('stopped');
  assert.equal(t.v.scene, 'story', '停着');
  t.dev('stop', { skip: 1 });
  await t.page('stopped');
  while (t.v.parts.some((x) => x.name === 'run-feel')) await t.does('run-feel');
  await t.wait();
  assert.equal(t.v.scene, 'ball', '到了下一站再弹');
  assert.deepEqual(t.v.parts.find((x) => x.name === 'run-ball').data.kept, { at: 'x', hits: [2] }, '撞了几下还给它');
});

test('返回：连按两下只算一下；在故事里不归它管', async () => {
  const t = await opening(table());
  const { visit } = t.s;
  await t.page('back');
  assert.equal(t.s.visit, visit);
  await t.page('pet-open');
  await t.page('back'); await t.page('back');
  assert.equal(t.v.timers.filter((x) => x.do === 'leave').length, 1);
  await t.tick('leave');
  assert.equal(t.v.scene, 'story');
});

test('宠物挖到的零件：进背包一件，故事页照样弹「获得」；重发、连点不多给，丢不掉用不了；重进不再挖；断网先不打断，网好了补发', async () => {
  const panel = require(at('components/panel-items/index.js'));
  const nodes = Array.from({ length: 8 }, (_, i) => ({ nodeId: `${i + 1}`, name: `第${i + 1}处` }));
  const bagOf = (t) => panel.bag({}, t.s.run, { nodes, art: () => '' });
  for (const how of ['', 'down', 'lost']) {
    const t = await opening(table({ topicId: 9 }));
    await t.page('pet-open');
    const { stop, part } = t.s.run.leg;
    assert.ok(part);
    let bad = how;
    t.net = (op) => (op === 'take' && bad ? bad : '');
    const dig = () => t.go({ type: 'act', name: 'pet.take', payload: { stop, part, art: 'x' } });
    dig(); dig();
    await t.rest();
    assert.ok(t.pages.some((q) => q.type === 'pet.take'));
    assert.equal(t.v.notice, null, how);
    if (how === 'down') {
      assert.equal(t.s.run.items.length, 0);
      bad = '';
      t.go({ type: 'page', name: 'refresh' }); t.go({ type: 'act', name: 'refresh' });
      await t.rest();
    }
    bad = ''; dig(); await t.rest();
    const mine = t.s.run.items.filter((i) => i.from === 'part');
    assert.deepEqual(mine.map((i) => [i.stop, i.id, i.in, i.part]), [[stop, part, 'bag', true]], how);
    assert.equal(dress({ name: 'run-pet-mode', data: {} }, t.s.run).leg.got, true);
    const row = bagOf(t).items[0];
    assert.deepEqual([row.canUse, row.canDiscard, row.fx], [false, false, `第 ${stop} 站用`]);
    assert.match(row.image, new RegExp(`/pic/p-${part}\\.webp$`));
    for (const op of ['use', 'drop']) { t.go({ type: 'page', name: 'act', payload: { op: 'item', args: { do: op, stop, from: 'part' } } }); await t.rest(); }
    assert.equal(t.s.run.items.filter((i) => i.from === 'part').length, 1);
  }
});
