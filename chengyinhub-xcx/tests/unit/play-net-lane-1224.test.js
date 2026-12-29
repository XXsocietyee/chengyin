'use strict';
// 12-24 net 第 3 到 6 条:真的 pages/play 从 onLoad 走起,数请求、数 setData。时间是假的,每条请求 400 毫秒回来。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { open } = require('../helpers/net-page.js');
const { CALM, MAX } = require('../../pages/play/utils/net-lane.js');
const BATCH = 'POST /api/analytics/events/batch';
const reads = (w, from = 0) => w.names().slice(from).filter(n => n !== BATCH);

/* 进页的名单,写死。多一条、换了先后就红。first = 这一屏要的(最多 4 条);later = 画面稳了一条一条发。
 * later 每一条为什么能等(到达判定、考题、锁、续玩都由服务器定,不靠这几条):
 *   theme/state  只有活动局往后放:任务和背包的显示;能不能到站、能不能开题由服务器判,玩家点开背包就马上发
 *   history      走完的前几章的回看;正读到哪一章、哪一段由 nodes 和本机书签定
 *   casebook     顶栏那颗案件册出不出(只有活动局往后放)
 *   character    顶栏第二行的属性;点开角色卡就马上发
 *   scoring      「…」里的得分和名次
 *   festival     节日的那句话 */
const ENTRY = {
  主题局: { o: {}, first: ['GET /api/play/nodes', 'GET /api/play/journey/casebook', 'GET /api/play/run-session', 'GET /api/play/theme/state'],
    later: ['GET /api/play/history', 'GET /api/play/character', 'GET /api/orient/scoring/session/N'] },
  活动局: { o: { activityId: '31' }, first: ['GET /api/play/nodes', 'GET /api/play/run-session', 'GET /api/club/lead/team-progress', 'GET /api/game/session/view'],
    later: ['GET /api/play/theme/state', 'GET /api/play/history', 'GET /api/play/journey/casebook', 'GET /api/play/character', 'GET /api/orient/scoring/session/N'] },
};
// 开骰页的探测等首屏。夹具不挂舞台，4 秒后按钮兜底再读一次 state，单独核对它的顺序。
const DICE = {
  主题局: { first: ['GET /api/play/nodes', 'GET /api/play/run-session', 'GET /api/play/theme/state'],
    later: ['GET /api/play/history', 'GET /api/play/character', 'GET /api/orient/scoring/session/N'] },
  活动局: { first: ['GET /api/play/nodes', 'GET /api/play/run-session', 'GET /api/club/lead/team-progress', 'GET /api/game/session/view'],
    later: ['GET /api/play/theme/state', 'GET /api/play/history', 'GET /api/play/character', 'GET /api/orient/scoring/session/N'] },
};
const STATE = 'GET /api/play/check/run/state';
let run = 1000;
for (const [name, entry] of Object.entries(ENTRY)) for (const dice of [false, true]) test(name + (dice ? '(开了掷骰)' : '') + ':进页请求的名单、条数、先后写死', async () => {
  const want = dice ? DICE[name] : entry;
  const w = open({ ...entry.o, dice, sessionId: String(++run) });
  try {
    await w.wait(6000);
    const expected = want.first.concat(want.later);
    assert.deepEqual(reads(w), dice ? [expected[0], STATE, ...expected.slice(1), STATE] : expected);
    assert.ok(want.first.length <= 4);
    const rows = w.log.filter(r => want.later.includes(r.method + ' ' + r.url)), lastFirst = Math.max(...w.log.filter(r => want.first.includes(r.method + ' ' + r.url)).map(r => r.end));
    assert.equal(rows[0].at, lastFirst + CALM, '画面稳了才开始');
    rows.slice(1).forEach((r, i) => assert.ok(r.at >= rows[i].end, '一条一条发'));
    assert.equal(w.page.data.loading, false);
  } finally { w.close(); }
});

test('同一条在路上不发第二条:两次读 nodes 一条;交过动作以后照样重新读', async () => {
  const w = open({ sessionId: String(++run) });
  try {
    w.page.loadData(true); w.page.loadData(false); await w.wait(100);
    assert.deepEqual(reads(w), ['GET /api/play/nodes']);
    await w.wait(6000); assert.equal(w.page.data.nodes.length, 4);
    const n = w.log.length; w.page.data.activityId = 31; w.page._leadOperationContext = () => ({ activityId: 31 }); w.page._isLeadOperationContextCurrent = () => false;
    w.page.loadData(false); w.page.leadStart(); w.page.loadData(false); await w.wait(50);
    assert.equal(reads(w, n).filter(x => x === 'GET /api/play/nodes').length, 2, '动作前后各读一份,不拿旧的充数');
  } finally { w.close(); }
});

const lead = (w) => { w.page.data.activityId = 31; w.page._leadOperationContext = () => ({ activityId: 31 }); w.page._isLeadOperationContextCurrent = () => false; w.page.leadStart(); return w.log.at(-1); };
test('动作在路上时后台的都不发,回来再一条一条发', async () => {
  const w = open({ sessionId: String(++run), hold: r => r.url === '/api/club/lead/start' });
  try {
    await w.wait(500); const act = lead(w); assert.equal(act.url, '/api/club/lead/start');
    const n = w.log.length; await w.wait(5000);
    assert.deepEqual(w.names().slice(n), [], '历史、得分、角色、埋点都等着');
    act.back(() => act.r.success({ code: 200 })); await w.wait(5000);
    assert.deepEqual(reads(w, n), ENTRY.主题局.later);
  } finally { w.close(); }
});

test('最多等 10 秒:动作一直不回来,后台的也发出去', async () => {
  const w = open({ sessionId: String(++run), hold: r => r.url === '/api/club/lead/start' });
  try {
    await w.wait(500); const at = w.now; lead(w); const n = w.log.length;
    await w.wait(MAX - 200); assert.deepEqual(reads(w, n), []);
    await w.wait(400); assert.deepEqual(reads(w, n).sort(), ENTRY.主题局.later.slice().sort());
    assert.ok(w.log.slice(n).every(r => r.at - at <= MAX));
  } finally { w.close(); }
});

test('玩家点了就不排队:角色卡还排着时点开,马上发,而且只发一次', async () => {
  const w = open({ sessionId: String(++run) });
  try {
    await w.wait(900); assert.ok(!w.names().includes('GET /api/play/character'));
    w.page.openCharOverlay(); assert.equal(w.log.at(-1).url, '/api/play/character');
    await w.wait(6000); assert.equal(w.names().filter(n => n === 'GET /api/play/character').length, 1);
  } finally { w.close(); }
});

test('换账号、离开页面:排着的不拿新账号去问', async () => {
  for (const leave of [w => { w.user = 8; }, w => w.page.onUnload()]) {
    const w = open({ sessionId: String(++run) });
    try { await w.wait(900); leave(w); const n = w.log.length; await w.wait(15000); assert.deepEqual(reads(w, n).filter(x => !/run-session/.test(x)), []); } finally { w.close(); }
  }
});

/* ---------- 动作的上下文先备好 ---------- */
const ctx = (w, d) => ({ code: 200, data: { routeSessionId: String(w.sid), expectedRouteVersion: w.done.size + 1, ...d } });
async function station(o = {}) {
  const sid = String(++run); let w;
  w = open({ sessionId: sid, ...o, serve: r => (o.serve && o.serve(r, w)) || (r.url === '/api/play/action-context' ? ctx(w, o.ctx) : null) });
  w.sid = sid; await w.wait(6000);
  w.page._loc = { latitude: 31.2, longitude: 121.4, accuracy: 10, timestamp: Date.now() };
  w.page._withThoughtSync = (f) => f();
  return w;
}
const node1 = w => w.page.data.nodes.find(n => n.nodeId === 9001);
const acts = (w, n) => w.log.slice(n).filter(r => /action-context|play\/arrive/.test(r.url));
test('站点打开时先问好,点到站只走一趟;带的局号、版本、动作号和以前一样', async () => {
  const w = await station();
  try {
    let n = w.log.length; w.page.openSheet(node1(w)); await w.wait(1000);
    assert.deepEqual(acts(w, n).map(r => r.url), ['/api/play/action-context']);
    n = w.log.length; w.page.arrive(9001); await w.wait(0);
    const [post] = acts(w, n); assert.equal(post.url, '/api/play/arrive');
    assert.equal(post.data.routeSessionId, w.sid); assert.equal(post.data.expectedRouteVersion, 1); assert.ok(post.data.routeActionId);
    await w.wait(300); assert.equal(acts(w, n).length, 1);
  } finally { w.close(); }
});
test('还在路上就点了:等那一条,不再问第二条', async () => {
  const w = await station();
  try { const n = w.log.length; w.page.openSheet(node1(w)); await w.wait(100); w.page.arrive(9001); await w.wait(350); assert.deepEqual(acts(w, n).map(r => r.url), ['/api/play/action-context', '/api/play/arrive']); } finally { w.close(); }
});
const old = ['/api/play/action-context', '/api/play/arrive'];
for (const [why, o, change] of [
  ['局号变了', {}, w => { w.page._routeState.sessionId = '9' + w.sid; w.sid = '9' + w.sid; }],
  ['路线版本变了', {}, w => { w.page._routeState.version = 5; }],
  ['换了登录', {}, w => { w.app._loginEpoch = 1; w.page._playLoginContext = w.page._capturePlayLoginContext(); }],
  ['备好的和手上的局对不上', { ctx: { routeSessionId: '4' } }, w => { w.sid = w.page._routeState.sessionId; }],
  ['团队共用的局', { ctx: { runtimeInstance: 'team-1', authorityEpoch: 2 } }, () => {}],
]) test('作废:' + why + ' → 照旧先问再交', async () => {
  const w = await station(o);
  try { w.page.openSheet(node1(w)); await w.wait(1000); change(w); const n = w.log.length; w.page.arrive(9001); await w.wait(1000); assert.equal(acts(w, n)[0].url, old[0]); } finally { w.close(); }
});
test('服务器说备好的过期(没有执行):重问一次再交,同一个动作号;只重来一次', async () => {
  let refuse = 1;
  const w = await station({ serve: r => r.url === '/api/play/arrive' && refuse-- > 0 ? { code: 409, errorCode: 'INTENT_STALE_STATE', intentNotExecuted: true, refreshRequired: true, msg: '原动作状态已过期' } : null });
  try {
    w.page.openSheet(node1(w)); await w.wait(1000); const n = w.log.length; w.page.arrive(9001); await w.wait(1100);
    const got = acts(w, n); assert.deepEqual(got.map(r => r.url), ['/api/play/arrive', ...old]);
    assert.equal(got[0].data.routeActionId, got[2].data.routeActionId);
  } finally { w.close(); }
  const x = await station({ serve: r => r.url === '/api/play/arrive' ? { code: 409, errorCode: 'INTENT_STALE_STATE', intentNotExecuted: true, msg: '原动作状态已过期' } : null });
  try { x.page.openSheet(node1(x)); await x.wait(1000); const n = x.log.length; x.page.arrive(9001); await x.wait(8000); assert.equal(acts(x, n).filter(r => r.url === '/api/play/arrive').length, 2); } finally { x.close(); }
});
test('结果未知(断网)不自动重交', async () => {
  const w = await station({ hold: r => r.url === '/api/play/arrive' });
  try { w.page.openSheet(node1(w)); await w.wait(1000); const n = w.log.length; w.page.arrive(9001); await w.wait(0); const p = w.log.at(-1); p.back(() => p.r.fail({ errMsg: 'request:fail timeout' })); await w.wait(5000); assert.equal(acts(w, n).filter(r => r.url === '/api/play/arrive').length, 1); } finally { w.close(); }
});

/* ---------- 滑动 ---------- */
test('滑 3 秒:每 40 毫秒一格,故事页只写一次;纸本 Skyline 也只写一次,WebView 每秒最多十次', async () => {
  for (const [look, sky, most] of [['stardust', false, 1], ['stardust', true, 1], ['paper', true, 1], ['paper', false, 31]]) {
    const w = open({ sessionId: String(++run) });
    try {
      await w.wait(3000); w.page.startStoryIntro(); await w.wait(6000); if (w.page.data.chapterGate.show) w.page.continueChapterGate(); await w.wait(5000);
      Object.assign(w.page.data, { lookClass: 'look--' + look, sky, reducedMotion: false }); w.page._sky = sky; const styled = [];
      global.wx.worklet = { shared: value => ({ value }), timing: v => v, Easing: { out: x => x } }; w.page.applyAnimatedStyle = s => styled.push(s);
      const n = w.sets, r = w.log.length;
      for (let y = 40; y <= 3000; y += 40) { w.page.onChapterScroll({ detail: { scrollTop: y, scrollHeight: 90000 } }); await w.wait(40); }
      assert.ok(w.sets - n <= most, look + sky + ' ' + (w.sets - n)); assert.equal(w.log.length, r);
      if (look === 'paper' && sky) assert.deepEqual(styled.slice(0, 3), ['.plift', '.pcurl--t', '.pcurl--b']);
      await w.wait(3000); assert.equal(w.page.data.chapStory.barAway, false);
      if (look === 'paper') assert.equal(w.page.data.paperLift, '0.000', '停下来归零');
    } finally { w.close(); }
  }
});
test('滑着的时候不卸图,停下来一起卸;又滑回来的不卸', async () => {
  const w = open({ sessionId: String(++run) });
  try {
    await w.wait(3000); const img = u => ({ kind: 'image', url: u }), p = w.page; p.data.chapterParas = [img('a'), img('b')]; p._storyAt = Date.now();
    p._imgFar({ p: 'chapterParas[0]', u: 'a', far: 1, h: 9 }); p._imgFar({ p: 'chapterParas[1]', u: 'b', far: 1, h: 9 }); p._imgFar({ p: 'chapterParas[1]', u: 'b', far: 0, h: 9 });
    assert.equal(p.data.chapterParas[0].far, undefined); await w.wait(400);
    assert.deepEqual(p.data.chapterParas.map(x => !!x.far), [true, false]);
  } finally { w.close(); }
});
