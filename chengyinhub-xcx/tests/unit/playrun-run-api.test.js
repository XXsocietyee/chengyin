'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { createRunApi } = require(path.resolve(__dirname, '../../pages/playrun/core/run-api.js'));
const { call } = require(path.resolve(__dirname, '../../../contract/dice-run/mock-server.js'));

let users = 0;
function setup(opts = {}) {
  users += 1;
  const user = `u${users}`;
  const sent = [];
  const dev = (op, params) => call(user, 'GET', `/dev/${op}`, { topicId: 4, ...params }).data;
  const send = async (url, method, data) => {
    sent.push({ url, method, data });
    if (opts.before) await opts.before(url, method);
    const res = call(user, method, url, data);
    if (res.drop) throw { errMsg: 'request:fail' };
    if (res.code !== 200 && opts.rejectBody) throw { errMsg: 'http', data: res };
    return res;
  };
  return { api: createRunApi({ send, topicId: 4, slow: 60, ...opts.api }), dev, sent };
}

async function toPlay({ api, dev }, n = 14) {
  dev('dice', { n });
  await api.state();
  await api.start('mian');
  const { suggest } = api.run();
  return api.points(suggest);
}

test('从开局走到结局，每一步的状态都来自服务器', async () => {
  const s = setup();
  const r = await toPlay(s);
  assert.equal(r.ok, true);
  assert.equal(r.run.phase, 'PLAY');
  assert.equal(r.run.pet, 'mian');
  for (let i = 0; i < 4; i += 1) {
    s.dev('stop', { clean: '1' });
    let run = await s.api.state();
    if (run.canRoll === 'mid') {
      s.dev('dice', { n: 20 });
      run = (await s.api.roll('mid')).run;
      assert.equal(run.mid.crit, true);
    }
  }
  s.dev('dice', { n: 20 });
  const end = await s.api.roll('end');
  assert.equal(end.run.phase, 'DONE');
  assert.equal(end.run.ending.version, 'whole');
});

test('连点十次只发一次', async () => {
  const s = setup();
  await s.api.state();
  const all = await Promise.all(Array.from({ length: 10 }, () => s.api.start('peng')));
  assert.equal(s.sent.filter((x) => x.method === 'POST').length, 1);
  assert.equal(new Set(all.map((r) => r.run.start.n)).size, 1);
});

test('做成了但回应丢了：重读后当成功，不再掷', async () => {
  const s = setup();
  await s.api.state();
  s.dev('fail', { code: 'LOST' });
  const r = await s.api.start('peng');
  assert.equal(r.ok, true);
  assert.ok(r.run.start.n >= 1);
  assert.equal(s.sent.filter((x) => x.method === 'POST').length, 1);
});

test('断网没做成：告诉玩家再扔，再扔能成', async () => {
  const s = setup();
  await s.api.state();
  s.dev('fail', { code: 'DROP' });
  const r = await s.api.start('peng');
  assert.deepEqual([r.ok, r.why], [false, 'net']);
  assert.equal((await s.api.start('peng')).ok, true);
});

test('太久没回来先放手，再扔拿到的是同一个数', async () => {
  let wait = 0;
  const s = setup({ before: (url, method) => method === 'POST' && wait && new Promise((r) => { setTimeout(r, wait); }) });
  await s.api.state();
  wait = 120;
  const r = await s.api.start('peng');
  assert.equal(r.why, 'slow');
  await new Promise((done) => { setTimeout(done, 100); });
  const first = s.api.run().start.n;
  wait = 0;
  assert.equal((await s.api.start('peng')).run.start.n, first);
});

test('两边同时改了：重新读一次，不自动重发', async () => {
  const s = setup();
  await toPlay(s);
  s.dev('stop', { clean: '1' });
  await s.api.state();
  const posts = () => s.sent.filter((x) => x.method === 'POST').length;
  const before = posts();
  s.dev('fail', { code: 'DR_CONFLICT' });
  const r = await s.api.deed(2);
  assert.equal(r.why, 'conflict');
  assert.equal(posts(), before + 1);
});

test('请求函数把错误体丢出来时也认得', async () => {
  const s = setup({ rejectBody: true });
  await s.api.state();
  const r = await s.api.points({ hp: 1, sta: 1, luck: 1 });
  assert.equal(r.ok, false);
  assert.equal(r.why, 'refused');
  assert.ok(r.msg);
});

test('晚到的旧状态不盖掉新的', async () => {
  const seen = [];
  const bodies = [{ enabled: true, sessionId: '1', stateVersion: 5 }, { enabled: true, sessionId: '1', stateVersion: 3 }];
  const api = createRunApi({ topicId: 1, send: async () => ({ code: 200, data: bodies.shift() }), onRun: (r) => seen.push(r.stateVersion) });
  await api.state();
  await api.state();
  assert.equal(api.run().stateVersion, 5);
  assert.deepEqual(seen, [5]);
});

test('没开掷骰：enabled 为 false，原样交出去', async () => {
  const s = setup({ api: { topicId: 0 } });
  assert.deepEqual(await s.api.state(), { v: 1, enabled: false });
});

test('一步一问：序号自己接着数，丢了回应不多扣', async () => {
  const s = setup();
  await toPlay(s);
  const { hp } = s.api.run().stat;
  const a = await s.api.check(1, { pair: ['a', '1'] });
  assert.equal(a.run.judge.result, 'step');
  s.dev('fail', { code: 'LOST' });
  const b = await s.api.check(1, { pair: ['b', '3'] });
  assert.equal(b.ok, true);
  assert.deepEqual(b.run.judge.bad, ['b', '3']);
  assert.equal(b.run.stat.hp, hp - 1);
  assert.deepEqual(s.sent.filter((x) => /check\/run\/check$/.test(x.url)).map((x) => x.data.seq), [0, 1]);
});

test('幸运换提示：丢了回应只扣一次', async () => {
  const s = setup();
  await toPlay(s);
  s.dev('hint', { stop: 1 });
  const { luck } = s.api.run().stat;
  s.dev('fail', { code: 'LOST' });
  const r = await s.api.hint(1);
  assert.equal(r.ok, true);
  assert.equal(r.run.stat.luck, luck - 1);
  assert.equal(r.run.swaps, 1);
});

test('道具：用掉、丢掉，丢了回应也认得做成了', async () => {
  const s = setup();
  await toPlay(s);
  s.dev('stop', { clean: '1' });
  s.dev('stop', { clean: '1' });
  await s.api.state();
  const [one, two] = s.api.run().items;
  s.dev('fail', { code: 'LOST' });
  const r = await s.api.item('use', one.stop);
  assert.equal(r.ok, true);
  assert.ok(!r.run.items.some((i) => i.stop === one.stop));
  assert.equal((await s.api.item('drop', two.stop)).run.items.length, 0);
});

test('支线提示：点一次多一条，不花幸运', async () => {
  const s = setup();
  await toPlay(s);
  for (let i = 0; i < 4 && !(s.api.run().side || {}).question; i += 1) {
    s.dev('stop', { clean: '1' });
    if ((await s.api.state()).canRoll === 'mid') {
      s.dev('dice', { n: 20 });
      await s.api.roll('mid');
    }
  }
  const { stat, side } = s.api.run();
  assert.equal(side.hints.length, 0);
  const all = side.hintLeft;
  assert.ok(all > 1);
  for (let i = 1; i <= all; i += 1) {
    const r = await s.api.hint(0);
    assert.deepEqual([r.ok, r.run.side.hints.length, r.run.side.hintLeft], [true, i, all - i]);
  }
  assert.equal(s.api.run().stat.luck, stat.luck);
});

test('问话送的东西和答对送的分开认；问了没东西也算问过', () => {
  const { ACTIONS } = require(path.resolve(__dirname, '../../pages/playrun/core/contract.js'));
  const run = { items: [{ stop: 2, in: 'bag' }, { stop: 2, from: 'ask', in: 'over' }] };
  assert.deepEqual(ACTIONS.item.params(run, 'take', 2, 'ask'), { do: 'take', stop: 2, from: 'ask' });
  assert.deepEqual(ACTIONS.item.params(run, 'use', 2), { do: 'use', stop: 2 });
  assert.equal(ACTIONS.item.landed(run, { do: 'take', stop: 2, from: 'ask' }), false);
  assert.equal(ACTIONS.item.landed(run, { do: 'take', stop: 2 }), true);
  assert.equal(ACTIONS.ask.landed(run, { stop: 2, i: 0 }), true);
  assert.equal(ACTIONS.ask.landed(run, { stop: 3, i: 0 }), false);
});

test('掷骰等得比别的久：过了 slow 还接着等，过了 roll 才放手；别的动作照旧', async () => {
  let wait = 0;
  const s = setup({ api: { slow: 40, roll: 200 }, before: (url, method) => method === 'POST' && wait && new Promise((r) => { setTimeout(r, wait); }) });
  await s.api.state();
  wait = 110;
  assert.equal((await s.api.start('peng')).ok, true, '服务器慢，不是没成');
  assert.equal((await s.api.points(s.api.run().suggest)).why, 'slow');
  await new Promise((r) => { setTimeout(r, 90); });
  s.dev('stop', { clean: '1' }); s.dev('stop', { clean: '1' }); s.dev('stop', { clean: '1' });
  await s.api.state();
  wait = 260;
  assert.equal((await s.api.roll(s.api.run().canRoll)).why, 'slow');
});

test('等着的时候再试一次：同一份再发一遍，先回来的算；刚发过的不再发，没在等的不发', async () => {
  let lost = true;
  const s = setup({ api: { slow: 40, roll: 400, gap: 30 }, before: (url, method) => method === 'POST' && lost && new Promise(() => {}) });
  await s.api.state();
  assert.equal(s.api.again('start'), null);
  const job = s.api.start('peng');
  assert.equal(s.api.again('start'), null, '刚发过');
  await new Promise((r) => { setTimeout(r, 40); });
  lost = false;
  assert.equal(s.api.again('start'), job);
  assert.equal((await job).ok, true);
  const posts = s.sent.filter((x) => x.method === 'POST');
  assert.equal(posts.length, 2);
  assert.deepEqual(posts[0], posts[1], '两次交的一模一样');
});

test('断网马上说：在路上的那一掷当场放手，晚到的回应照样收', async () => {
  const s = setup({ api: { slow: 40, roll: 5000 }, before: (url, method) => method === 'POST' && new Promise((r) => { setTimeout(r, 60); }) });
  await s.api.state();
  const job = s.api.start('peng'), t = Date.now();
  s.api.cut();
  const r = await job;
  assert.deepEqual([r.ok, r.why, s.api.pending()], [false, 'net', 'start']);
  assert.ok(Date.now() - t < 50);
  await new Promise((done) => { setTimeout(done, 90); });
  assert.ok(s.api.run().start.n >= 1); assert.equal(s.api.pending(), '');
});
