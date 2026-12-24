'use strict';
// 慢网时骰子接着滚：真的较量流程 + 真的总控流程 + 真的 run-api + 合同里的假服务器，钟是假的。
// 骰子和输赢用替身（多久停、多久演完），别的一行都没替。接法照 run-stage/index.js 抄。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const at = (p) => path.resolve(__dirname, '../../pages/playrun', p);
const flow = require(at('components/run-stage/engine/flow.js')), wire = require(at('components/run-stage/engine/wire.js'));
const { createFlow } = require(at('components/run-duel/engine/flow.js')), { NET } = require(at('components/run-duel/engine/beat.js'));
const { createRunApi } = require(at('core/run-api.js')), { call } = require(path.resolve(__dirname, '../../../contract/dice-run/mock-server.js'));
const src = require('node:fs').readFileSync(at('components/run-stage/index.js'), 'utf8');
const [, SLOW, HOLD] = /const SLOW = (\d+), HOLD = (\d+);/.exec(src).map(Number), WAITS = [500, 3000, 8000, 9200, 15000, 26000, 29000, 34000], STEP = 50;
const SLOT = { first: 'start', mid: 'mid', end: 'end' }, DICE = ['start', 'roll', 'reroll', 'accept'];
const flush = async () => { for (let i = 0; i < 30; i += 1) await null; };
let users = 0;

/** 一局：走到 kind 该掷的地方，假服务器接下来掷出 dice */
async function table(t, kind, dice, how) {
  const user = `w${users += 1}`, q = { posts: [], reads: 0, out: [], notes: [], how, hidden: false, inAir: new Set() }, T = { topicId: 4 };
  const now = () => Date.now(), t0 = now(), raw = (m, u, d) => JSON.parse(JSON.stringify(call(user, m, u, Object.fromEntries(Object.entries({ ...T, ...d }).map(([k, v]) => [k, String(v)])))));
  const R = '/api/play/check/run/', state = () => raw('GET', `${R}state`).data;
  if (kind !== 'first') {
    raw('GET', '/dev/dice', { n: 14 }); raw('POST', `${R}start`, { pet: 'mian' }); raw('POST', `${R}points`, state().suggest);
    for (let i = 0; i < 9 && state().canRoll !== kind; i += 1) { if (state().canRoll === 'mid') { raw('GET', '/dev/dice', { n: 20 }); raw('POST', `${R}roll`, { at: 'mid' }); } raw('GET', '/dev/stop', { clean: 0 }); }
    assert.equal(state().canRoll, kind);
  }
  raw('GET', '/dev/dice', { n: dice.join() });
  // 请求：how(哪一个, 第几次, 掷出去多久) → {ms} 多久回；down 没送到；eaten 做了但断了；hang 一直不回
  const send = (url, method, data) => new Promise((resolve) => {
    const op = url.split('/').pop(), post = method === 'POST'; if (post) q.posts.push({ op, id: JSON.stringify([url, data]), t: now() }); else q.reads += 1;
    const p = q.how(op, post ? q.posts.filter((x) => x.op === op).length : q.reads, now() - (q.at || t0)) || { ms: 60 }, lost = { code: 'fail', netFail: true, msg: '' };
    const job = { cut: () => { q.inAir.delete(job); resolve(lost); } }; q.inAir.add(job);
    const back = (r) => { if (q.inAir.delete(job)) resolve(r); };
    if (p.down) { setTimeout(back, 50, lost); return; }
    const res = p.body || raw(method, url, data); // 服务器收到就做
    if (p.eaten) setTimeout(back, p.ms || 50, lost); else if (!p.hang) { setTimeout(back, p.ms || 60, res); if (p.twice) setTimeout(() => q.duel.receive(res.data), (p.ms || 60) + 900); }
  });
  const jobs = [], later = (ms, fn) => jobs.push({ at: now() + ms, fn });
  let gen = 0, s = null, api = null, fails = 0;
  const go = (ev) => {
    const r = flow.next(s, ev), was = s; s = r.state; q.v = r.view;
    if (r.view.notice) q.notes.push({ t: now(), text: r.view.notice.text });
    if (q.duel && (s.run !== was.run || s.reads !== was.reads)) q.duel.receive(s.run);
    if (r.view.fails !== fails) { fails = r.view.fails; if (q.duel) q.duel.fail(r.view.why); }
    if (r.ask) wire.run(api, r.ask, SLOW).then((res) => go({ type: 'answer', id: r.ask.id, res }));
  };
  s = flow.create({ pet: 'mian' });
  api = createRunApi({ send, ...T, slow: SLOW, hold: HOLD, onRun: (run) => go({ type: 'run', run }) });
  q.duel = null; go({ type: 'begin' });
  q.run = async (ms) => { for (let i = 0; i < ms; i += STEP) { t.mock.timers.tick(STEP); await flush(); if (q.hidden) continue; if (q.duel) q.duel.tick(); for (const j of jobs.splice(0)) if (j.at <= now()) j.fn(); else jobs.push(j); } };
  await q.run(200);
  if (kind !== 'first') { go({ type: 'page', name: 'open-roll', payload: { kind, from: null } }); await q.run(200); }
  q.duel = createFlow({ kind, now, who: 'mian', emit(who, what, ...a) {
    q.out.push({ t: now(), who, what, a });
    if (who === 'act') { if (DICE.includes(what)) q.at = now(); go({ type: 'act', name: what, payload: a[0] }); }
    if (who === 'die' && what === 'throw') gen += 1;
    if (who === 'die' && what === 'land') { const g = gen; later(1500, () => g === gen && q.duel.settled()); }
    if (who === 'die' && what === 'abort') { gen += 1; later(400, () => q.duel.back()); }
    if (who === 'win' && what === 'play') later(2000, () => q.duel.won());
  } });
  q.duel.open(s.run); q.state = state; q.of = (w, k) => q.out.filter((x) => x.who === w && x.what === k);
  q.until = async (st, max = 9000) => { for (let i = 0; i < max && ![].concat(st).includes(q.duel.st); i += STEP) await q.run(STEP); assert.ok([].concat(st).includes(q.duel.st), `没走到 ${st}，停在 ${q.duel.st}`); };
  /** 切后台：钟停住，请求被微信掐断；回来总控重读，较量那边把这一段刨掉 */
  q.away = async (ms) => { q.hidden = true; t.mock.timers.setTime(now() + ms); q.inAir.forEach((j) => j.cut()); q.hidden = false; q.duel.nap(ms); go({ type: 'page', name: 'stopped' }); await flush(); };
  await q.until('wait'); return q;
}
/** 走到要按的那一下，按下去。回这一下之前已经有的东西，后面只看新的 */
const LOW = { mid: 6, end: 6 };
async function press(t, kind, what, how) {
  let on = false; const quick = () => ({ ms: 60 }), q = await table(t, kind, what === 'roll' ? [20] : [LOW[kind], 18], (...a) => (on ? how(...a) : quick()));
  if (what !== 'roll') { q.duel.cast(); await q.until('ask'); if (what === 'reroll') { q.duel.again(); await q.until('wait'); } }
  on = true; q.posts.length = q.out.length = q.notes.length = 0; q.op = what === 'roll' && kind === 'first' ? 'start' : what; q.kind = kind; q.what = what; q.press = Date.now();
  for (let i = 0; i < 5; i += 1) if (what === 'accept') q.duel.accept(); else q.duel.cast(); // 连点
  assert.equal(q.duel.st, 'net', '按下去没有马上反应'); return q;
}
const CASES = [['first', 'roll'], ...['mid', 'end'].flatMap((k) => ['roll', 'reroll', 'accept'].map((w) => [k, w]))];
/** 每一种都要成立的 */
async function good(q, tag, posts = 1) {
  await q.until('done', 60000); const d = q.state()[SLOT[q.kind]], land = q.of('die', 'land').map((x) => x.a[0]);
  assert.deepEqual(q.notes, [], `${tag} 出了提示`); assert.equal(q.of('die', 'abort').length, 0, `${tag} 回到手里了`); assert.ok(!q.out.some((x) => x.what === 'retry' && x.a[0]), `${tag} 出了再试一次`);
  assert.equal(new Set(q.posts.map((p) => p.id)).size, 1, `${tag} 不止一个编号`); assert.equal(q.posts.length, posts, `${tag} 发了几次`); assert.equal(q.posts[0].op, q.op);
  assert.equal(q.out.filter((x) => x.who === 'done').length, 1, tag);
  if (q.what === 'accept') assert.deepEqual(land, [], tag); else { assert.deepEqual(land, [d.n], `${tag} 停在别的面上`); assert.equal(q.of('die', 'throw').length, 1, `${tag} 扔了两次`); }
  assert.equal(q.duel.result.n, d.n, tag); assert.equal(q.duel.result.rerolled, q.what === 'reroll', tag); assert.equal(d.final, true, tag);
}
const clock = (t) => t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e6 });

test('两边等一样久，都比 30 秒长；别的动作还是 8 秒', () => { assert.equal(HOLD, NET.wait); assert.ok(HOLD > 34000); assert.equal(SLOW, 8000); });
for (const [kind, what] of CASES) {
  test(`${kind} ${what}：结果在 0.5～34 秒到，都接着等，只发一次，停在对的那一面`, async (t) => {
    clock(t);
    for (const ms of WAITS) { const q = await press(t, kind, what, () => ({ ms })); if (ms > 1000) { await q.run(ms - 200); assert.equal(q.duel.st, 'net', `${ms} 提前收了`); } await good(q, `${kind} ${what} ${ms}`); }
  });
  test(`${kind} ${what}：断网 5 秒后好；结果到两次；等的时候切后台 10 秒`, async (t) => {
    clock(t);
    const a = await press(t, kind, what, (op, n, ms) => (ms < 5000 ? { down: 1 } : { ms: 300 })); await a.run(4000); assert.equal(a.duel.st, 'net'); await good(a, '没送到，补发', 2);
    const b = await press(t, kind, what, (op, n, ms) => (ms < 5000 ? (DICE.includes(op) ? { eaten: 1 } : { down: 1 }) : { ms: 300 })); await good(b, '送到了、回执丢了：重读就看到，不补发', 1);
    const c = await press(t, kind, what, () => ({ ms: 9200, twice: 1 })); await good(c, '到两次');
    const d = await press(t, kind, what, () => ({ ms: 20000 })); await d.run(4000); d.how = () => ({ ms: 300 }); await d.away(10000); await good(d, '切后台');
  });
  test(`${kind} ${what}：36 秒才到，或者断网一直不好：满 35 秒才收，晚到的直接演`, async (t) => {
    clock(t);
    const q = await press(t, kind, what, (op) => (DICE.includes(op) ? { ms: 36000 } : { hang: 1 })); await q.run(34800); assert.equal(q.duel.st, 'net'); assert.deepEqual(q.notes, []); await q.run(700); assert.notEqual(q.duel.st, 'net');
    await q.until('done', 20000); const d = q.state()[SLOT[kind]]; assert.equal(q.duel.result.n, d.n); assert.equal(q.posts.length, 1, '又掷了一次'); assert.equal(q.of('die', 'land').length, what === 'accept' ? 0 : 1);
    const x = await press(t, kind, what, () => ({ down: 1 })); await x.run(34800); assert.equal(x.duel.st, 'net'); assert.deepEqual(x.notes, []); assert.equal(x.reads >= 4, true); await x.run(1500);
    assert.equal(x.duel.st, what === 'accept' ? 'ask' : 'wait'); assert.equal(x.notes[0].text, '断网了'); if (what !== 'accept') assert.equal(x.of('ui', 'retry').pop().a[0], true);
    const n = x.posts.length; x.how = () => ({ ms: 100 }); await x.run(9000); assert.equal(x.posts.length, n, '骰子都回手里了，后台还在补发'); if (what === 'accept') x.duel.accept(); else x.duel.cast(); await x.until('done'); assert.equal(new Set(x.posts.map((p) => p.id)).size, 1); assert.equal(x.state()[SLOT[kind]].n, x.duel.result.n);
  });
}
test('服务器明说不行的照旧马上说：登录过期、要更新、已经关了', async (t) => {
  clock(t);
  for (const [body, text] of [[{ code: 401, errorCode: 'DR_LOGIN' }, '登录过期了'], [{ code: 409, errorCode: 'DR_NEED_UPDATE' }, '小程序要更新']]) {
    const q = await press(t, 'mid', 'roll', () => ({ ms: 300, body })); await q.run(1500); assert.notEqual(q.duel.st, 'net'); assert.equal(q.notes[0].text, text); assert.ok(q.notes[0].t - q.press < 1000);
    const r = await press(t, 'mid', 'roll', (op) => (op === 'roll' ? { down: 1 } : { ms: 100, body })); await r.run(3000); assert.equal(r.notes[0].text, text, '重读时才知道的也马上说');
  }
  const q = await press(t, 'mid', 'roll', () => ({ ms: 300, body: { code: 409, errorCode: 'DR_OFF' } })); await q.run(1500); assert.equal(q.v.scene, 'off');
});
test('别的动作照旧 8 秒：分点', async (t) => {
  clock(t); let r = null; const api = createRunApi({ topicId: 1, slow: SLOW, hold: HOLD, send: () => new Promise(() => {}) }); api.points({ hp: 1, sta: 1, luck: 1 }).then((x) => { r = x; });
  t.mock.timers.tick(7900); await flush(); assert.equal(r, null); t.mock.timers.tick(200); await flush(); assert.equal(r.why, 'slow');
});
test('请求自己也不提前断：只有掷、再掷、认了放长到 60 秒', () => {
  const { patient } = require('../../pages/play/utils/dice-plain.js'), R = '/api/play/check/run/'; DICE.forEach((k) => assert.equal(patient(R + k), 60000)); ['state', 'points', 'heal', 'check', 'side', 'hint', 'item', 'ask', 'deed'].forEach((k) => assert.equal(patient(R + k), undefined)); assert.equal(patient('/api/play/answer'), undefined);
  assert.match(require('node:fs').readFileSync(path.resolve(__dirname, '../../pages/play/index.js'), 'utf8'), /app\.sendRequest\(\{\s*timeout: dicePlain\.patient\(url\), url,/);
});

/** 按钮版：真的 dice-plain.js 的方法，页面用最小的替身 */
async function plainTable(t, how) {
  const plain = require('../../pages/play/utils/dice-plain.js'), user = `p${users += 1}`, T = { topicId: 4 }, posts = [], toasts = [], seen = []; const t0 = { at: 0 };
  call(user, 'GET', '/dev/dice', { ...T, n: '15' }); await flush();
  const req = (url, method, data) => new Promise((resolve) => {
    const op = url.split('/').pop(); if (method === 'POST') posts.push(JSON.stringify([url, data]));
    const p = how(op, Date.now() - t0.at, t0.at) || { ms: 60 }, lost = { code: 'fail', netFail: true }; if (p.down) { setTimeout(resolve, 50, lost); return; }
    const res = JSON.parse(JSON.stringify(call(user, method, url, Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]))))); setTimeout(resolve, p.ms || 60, p.eaten ? lost : res);
  });
  const page = { data: { topicId: 4, dice: { pet: 'mian', plain: null, wait: false }, chapterParas: [], chapter: {} }, ...plain.methods(req, { toast: (x) => toasts.push(x) }), _diceSet(p) { Object.assign(this.data.dice, p); if ('wait' in p) seen.push(p.wait); }, _diceSpot() {}, _dicePanels() {}, _freeBagJob() {}, _orderDone() {}, _diceRejoin() {}, _orderUp() {}, _diceOff() {}, _taleRun() {} };
  const run = async (ms) => { for (let i = 0; i < ms; i += STEP) { t.mock.timers.tick(STEP); await flush(); } };
  page._plainGo(); await run(300); const tap = () => page.onPlainTap({ currentTarget: { dataset: { b: 0, i: 0 } } });
  return { page, posts, toasts, seen, run, tap: () => { t0.at = Date.now(); for (let i = 0; i < 5; i += 1) tap(); }, state: () => call(user, 'GET', '/api/play/check/run/state', T).data };
}
test('按钮版：0.5～34 秒到都等着，不出提示，只发一次；断网 5 秒后好就补上；一直不好满 35 秒才说', async (t) => {
  clock(t);
  for (const ms of WAITS) { const q = await plainTable(t, (op) => (op === 'start' ? { ms } : null)); q.tap(); assert.equal(q.page.data.dice.wait, true, '按下去没反应'); await q.run(ms - 100); assert.equal(q.page.data.dice.wait, true, `${ms} 提前放开了`); await q.run(400); assert.equal(q.page.data.dice.wait, false); assert.deepEqual(q.toasts, []); assert.equal(q.posts.length, 1); assert.equal(q.page.data.dice.plain[0].num, String(q.state().start.n)); }
  for (const [op1, n] of [['down', 2], ['eaten', 1]]) { const q = await plainTable(t, (op, ms, on) => (on && ms < 5000 ? { [op === 'start' ? op1 : 'down']: 1 } : null)); q.tap(); await q.run(9000); assert.deepEqual(q.toasts, []); assert.equal(q.posts.length, n); assert.equal(new Set(q.posts).size, 1); assert.equal(q.page.data.dice.plain[0].num, String(q.state().start.n)); assert.equal(q.page.data.dice.wait, false); }
  const q = await plainTable(t, (op, ms, on) => (on ? { down: 1 } : null)); q.tap(); await q.run(34500); assert.deepEqual(q.toasts, []); assert.equal(q.page.data.dice.wait, true); await q.run(1500); assert.deepEqual(q.toasts, ['断网了']); assert.equal(q.page.data.dice.wait, false); assert.equal(new Set(q.posts).size, 1);
  const late = await plainTable(t, (op) => (op === 'start' ? { ms: 36000 } : null)); late.tap(); await late.run(35300); assert.deepEqual(late.toasts, ['还没回来']); await late.run(1500); assert.equal(late.page.data.dice.plain[0].num, String(late.state().start.n), '晚到的没画出来'); assert.equal(late.posts.length, 1);
});
test('掷出去以后，别的重读没读到（net、slow）不把骰子收回来；明说不行的才收', () => {
  const run = { enabled: true, sessionId: '1', stateVersion: 1, phase: 'PLAY', canRoll: 'mid', stat: { hp: 1, sta: 1, luck: 1 }, need: { mid: 16 }, say: {} };
  for (const [code, st] of [['net', 'net'], ['slow', 'net'], ['refused', 'in'], ['conflict', 'in'], ['login', 'in']]) { let ms = 0; const d = createFlow({ kind: 'mid', now: () => ms, emit() {} }); d.open(run); for (; ms < 2000; ms += 50) d.tick(); assert.equal(d.cast(), true); ms += 3000; d.tick(); d.fail(code); assert.equal(d.st, st, code); }
});
