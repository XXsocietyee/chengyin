'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const { createRunApi } = require(path.join(ROOT, 'pages/playrun/core/run-api.js'));
const { ACTIONS, BASE, verdict, isStale } = require(path.join(ROOT, 'pages/playrun/core/contract.js'));
const { connectionFailure } = require(path.join(ROOT, 'pages/play/utils/play-net-fail.js'));
const { fromHttpStatusAbnormal } = require(path.join(ROOT, 'utils/transport/failure-envelope.js'));
const { call } = require(path.join(ROOT, '../contract/dice-run/mock-server.js'));

const later = (ms) => new Promise((r) => { setTimeout(r, ms); });
let users = 0;

// 和故事页的 req 一样：从不 reject，断网回 netFail
function setup(opts = {}) {
  users += 1;
  const user = `net${users}`;
  const sent = [];
  const net = { up: true, lost: false, wait: 0 };
  const dev = (op, params) => call(user, 'GET', `/dev/${op}`, { topicId: 4, ...params }).data;
  const send = async (url, method, data) => {
    sent.push({ url, method, data });
    if (net.wait && method === 'POST') await later(net.wait);
    if (!net.up) return connectionFailure({ errMsg: 'request:fail timeout' });
    const res = call(user, method, url, data);
    if (net.lost && method === 'POST') return connectionFailure({ errMsg: 'request:fail timeout' });
    return res;
  };
  const posts = (name) => sent.filter((x) => x.method === 'POST' && (!name || x.url === BASE + name));
  return { api: createRunApi({ send, topicId: 4, slow: 60, ...opts }), dev, posts, net };
}

test('req 断网不抛错也认得：回 net，不当成被拒', async () => {
  const s = setup();
  await s.api.state();
  s.net.up = false;
  const r = await s.api.start('peng');
  assert.deepEqual([r.ok, r.why, s.api.pending()], [false, 'net', 'start']);
});

test('req 说断网、其实做成了：重读后当成功', async () => {
  const s = setup();
  await s.api.state();
  s.net.lost = true;
  const r = await s.api.start('peng');
  assert.equal(r.ok, true);
  assert.equal(s.posts().length, 1);
  assert.equal(s.api.pending(), '');
});

test('网回来：分点接着交原来那一份，同时叫几次也只交一次', async () => {
  const s = setup();
  s.dev('dice', { n: 14 });
  await s.api.state();
  await s.api.start('mian');
  const { suggest } = s.api.run();
  s.net.up = false;
  assert.equal((await s.api.points(suggest)).why, 'net');
  assert.equal((await s.api.resume()).why, 'net');
  assert.equal(s.api.pending(), 'points');
  s.net.up = true;
  const [a, b] = await Promise.all([s.api.resume(), s.api.resume()]);
  assert.equal(a, b);
  assert.equal(a.run.phase, 'PLAY');
  assert.deepEqual(a.run.stat, suggest);
  assert.equal(s.posts('points').length, 2);
  assert.equal(s.api.pending(), '');
});

test('网回来：掷骰没做成就等玩家再扔，不替他掷', async () => {
  const s = setup();
  await s.api.state();
  s.net.up = false;
  await s.api.start('peng');
  s.net.up = true;
  const r = await s.api.resume();
  assert.deepEqual([r.ok, r.why, r.run.phase], [false, 'net', 'START']);
  assert.equal(s.posts().length, 1);
  assert.equal(s.api.pending(), '');
});

test('太久没回来，后来到了：不再欠着，也不重发', async () => {
  const s = setup();
  await s.api.state();
  s.net.wait = 100;
  assert.equal((await s.api.start('peng')).why, 'slow');
  assert.equal(s.api.pending(), 'start');
  await later(80);
  assert.equal(s.api.pending(), '');
  assert.ok(s.api.run().start.n);
  assert.equal(s.posts().length, 1);
});

test('同一份回执来两次只报一次；离开以后不再报', async () => {
  const seen = [];
  const s = setup({ onRun: (r) => seen.push(r.stateVersion) });
  await s.api.state();
  await s.api.start('peng');
  const count = seen.length;
  await s.api.start('peng');
  await s.api.state();
  assert.equal(seen.length, count);
  s.api.free();
  await s.api.points(s.api.run().suggest);
  assert.equal(seen.length, count);
});

test('已经开局了，晚到的「还没开局」不盖掉它', async () => {
  const bodies = [{ enabled: true, sessionId: '1', stateVersion: 1 }, { enabled: true, sessionId: null, stateVersion: 0 }];
  const api = createRunApi({ topicId: 1, send: async () => ({ code: 200, data: bodies.shift() }) });
  await api.state();
  await api.state();
  assert.equal(api.run().sessionId, '1');
  assert.equal(isStale({ enabled: false }, api.run()), false);
});

test('回应的意思：没登录、服务器出错、没送到、被拒分得开', () => {
  assert.equal(verdict({ code: 200, data: {} }), 'ok');
  assert.equal(verdict({ code: 401, msg: '认证失败' }), 'login');
  assert.equal(verdict({ code: 409, errorCode: 'DR_NEED_UPDATE' }), 'update');
  assert.equal(verdict({ code: 409, errorCode: 'DR_ZERO' }), 'refused');
  assert.equal(verdict({ code: 500, msg: '出错' }), 'unknown');
  assert.equal(verdict(fromHttpStatusAbnormal({ code: 502 })), 'unknown');
  assert.equal(verdict(fromHttpStatusAbnormal({ code: 401 })), 'login');
  assert.equal(verdict(fromHttpStatusAbnormal('<html>')), 'unknown');
  assert.equal(verdict(connectionFailure({ errMsg: 'request:fail timeout' })), 'unknown');
  assert.equal(verdict(connectionFailure({ errMsg: 'ERR_INTERNET_DISCONNECTED' })), 'unsent');
  assert.equal(verdict(undefined), 'unknown');
});

test('服务器出错又没做成：把它的话交出去', async () => {
  const api = createRunApi({ topicId: 1, send: async (url, method) => (method === 'POST'
    ? { code: 500, msg: '忙' } : { code: 200, data: { enabled: true, sessionId: '1', stateVersion: 1, start: null } }) });
  const r = await api.start('peng');
  assert.deepEqual([r.ok, r.why, r.msg], [false, 'refused', '忙']);
});

test('中途急停：交代 off', async () => {
  const api = createRunApi({ topicId: 1, send: async (url, method) => (method === 'POST'
    ? connectionFailure({ errMsg: 'timeout' }) : { code: 200, data: { v: 1, enabled: false } }) });
  assert.equal((await api.start('peng')).why, 'off');
});

test('编号从一局状态里来：恢复、支线、逐项判题、换提示、道具', () => {
  const run = { heals: { hp: 1, sta: 2 }, side: { tries: 3 }, judge: { stop: 5, seq: 2 }, swaps: 4,
    items: [{ stop: 1, in: 'bag' }, { stop: 6, in: 'wait' }] };
  const step = (name, ...a) => { const p = ACTIONS[name].params(run, ...a); return { p, done: (r) => ACTIONS[name].landed({ ...run, ...r }, p) }; };
  assert.deepEqual(step('heal', 'all').p, { what: 'all', seq: 3 });
  assert.equal(step('heal', 'hp').done({ heals: { hp: 2, sta: 2 } }), true);
  assert.deepEqual(step('side', { a: 1 }).p, { seq: 3, payload: '{"a":1}' });
  assert.deepEqual(step('check', 5, { pair: ['a', '1'] }).p, { stop: 5, seq: 2, payload: '{"pair":["a","1"]}' });
  assert.equal(step('check', 6, {}).p.seq, 0);
  assert.equal(step('check', 5, {}).done({}), false);
  assert.equal(step('check', 5, {}).done({ judge: { stop: 5, seq: 3 } }), true);
  assert.deepEqual(step('hint', 5).p, { stop: 5, seq: 4 });
  assert.equal(step('hint', 5).done({ swaps: 5 }), true);
  assert.deepEqual(step('item', 'use', 1).p, { do: 'use', stop: 1 });
  assert.equal(step('item', 'use', 1).done({}), false);
  assert.equal(step('item', 'use', 1).done({ items: [] }), true);
  assert.equal(step('item', 'take', 6).done({}), false);
  assert.equal(step('item', 'take', 6).done({ items: [{ stop: 6, in: 'bag' }] }), true);
});

test('接口名字都在合同里；路径只写在 contract.js 一处', () => {
  const md = fs.readFileSync(path.join(ROOT, '../contract/dice-run/README.md'), 'utf8');
  for (const name of Object.keys(ACTIONS)) assert.ok(md.includes(`| POST | \`${name}\``), name);
  const core = path.join(ROOT, 'pages/playrun/core');
  const has = fs.readdirSync(core).filter((f) => f.endsWith('.js') && fs.readFileSync(path.join(core, f), 'utf8').includes('/api/'));
  assert.deepEqual(has, ['contract.js']);
});

test('主线题做一半去做支线，回来序号接得上，不多扣生命', async () => {
  const s = setup();
  s.dev('dice', { n: 14 });
  await s.api.state();
  await s.api.start('peng');
  await s.api.points(s.api.run().suggest);
  for (let i = 0; i < 3; i += 1) s.dev('stop', { clean: '1' });
  let run = await s.api.state();
  assert.equal(run.canRoll, 'mid');
  const stop = run.road.now;
  await s.api.check(stop, { pair: ['a', '1'] });
  s.dev('dice', { n: 20 });
  await s.api.roll('mid');
  assert.equal((await s.api.check(0, { pair: ['a', '1'] })).ok, true);
  run = (await s.api.check(0, { pair: ['b', '3'] })).run;
  assert.equal(run.judge.stop, 0);
  const { hp } = run.stat;
  const back = await s.api.check(stop, { pair: ['b', '3'] });
  assert.equal(back.ok, true);
  assert.equal(back.run.judges[stop].seq, 2);
  assert.equal(back.run.stat.hp, hp - 1);
  assert.deepEqual(back.run.judges[stop].done, { pairs: [['a', '1']] });
  // 换到支线再回来断网：重读认的是这一站自己的序号
  await s.api.check(0, { pair: ['b', '3'] });
  s.net.lost = true;
  const lost = await s.api.check(stop, { pair: ['b', '3'] });
  assert.equal(lost.ok, true);
  assert.equal(lost.run.stat.hp, hp - 3);
  assert.deepEqual(s.posts('check').map((x) => [x.data.stop, x.data.seq]),
    [[stop, 0], [0, 0], [0, 1], [stop, 1], [0, 2], [stop, 2]]);
});
