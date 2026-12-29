require('../helpers/loaded-acts.js');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { pickPlayKit } = require('../../pages/play/utils/playkit-view.js');
const runtime = require('../../pages/play/utils/r5-player-runtime.js');

global.Behavior = value => value;
const sent = [];
let response = { code: 200, data: {} };
const app = { getUserID: () => 99, globalData: { features: {} }, isDevEnv: () => false,
  sendRequest(options) { sent.push(options); options.success(response); } };
global.wx = { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, getSystemInfoSync: () => ({ statusBarHeight: 20 }) };
global.getApp = () => app;
let pageSpec;
global.Page = value => { pageSpec = value; };
require('../../pages/play/index.js');

function setData(patch, cb) {
  this.patches.push(patch);
  for (const [key, value] of Object.entries(patch)) {
    const keys = key.split('.'); let target = this.data;
    for (const part of keys.slice(0, -1)) target = target[part] || (target[part] = {});
    target[keys.at(-1)] = value;
  }
  if (cb) cb();
}
function component(name, props = {}) {
  let spec;
  const pkg = fs.existsSync(path.join(__dirname, '../../pages/play/components', name)) ? 'play' : 'playkit'; // 2026-11-21 玩法组件移到 pages/playkit 分包
  const filename = require.resolve('../../pages/' + pkg + '/components/' + name + '/index.js');
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), {
    Component: value => { spec = value; }, getApp: () => app, wx: global.wx,
    require: p => p === '../../utils/stage-verdict.js' ? require('../../pages/playkit/utils/stage-verdict.js') : p.includes('play-action-key') || p.includes('playkit-view') || p.includes('orient-score-view') ? require(path.resolve(path.dirname(filename), p)) : { haptic() {}, safeUserMessage: (_, fallback) => fallback },
    Date, setTimeout, clearTimeout, setInterval, clearInterval,
  });
  const data = { ...spec.data };
  for (const [key, property] of Object.entries(spec.properties)) data[key] = property.value;
  const events = [];
  const c = { ...spec.methods, data: { ...data, ...props }, patches: [], setData,
    triggerEvent(name, detail) { events.push({ name, detail }); }, selectComponent: () => null };
  return { c, spec, events };
}
function page(props = {}) {
  return { ...pageSpec, data: { ...JSON.parse(JSON.stringify(pageSpec.data)), topicId: 19, activityId: 9, ...props },
    patches: [], setData, refreshThemeBackpack: () => Promise.resolve(true) };
}
// AdvancedGameRuntimeServiceImpl.toView + PlayCheckReceipt, with current actor projection.
function checkDto(check = {}, ownerType = 1) {
  return { sessionId: 51, nodeId: 29, version: 0, ownerType, status: 'RUNNING', present: 'fullscreen',
    config: { schemaVersion: 1, outcomeRulesVersion: 1, check: { enabled: true, tier: 'medium' } },
    check: { attemptId: 'advanced:51:3', allowedActions: ['ROLL_CHECK'], disabledReason: '', rerollRemaining: 0, ...check } };
}
function rollDto(check = {}) {
  return checkDto({ dice: [12], kept: 12, total: 12, dc: 13, tier: 'medium', success: false,
    luck: 2, rerolled: false, settled: false, allowedActions: ['SUBMIT_CHECK', 'REROLL_CHECK'], rerollRemaining: 1, ...check });
}
function typeDto(r5, deadlineAt = null) {
  return { sessionId: 51, version: 2, deadlineAt, config: r5 ? { outcomeRulesVersion: 1 } : { schemaVersion: 1 },
    playKit: { typeIn: { title: '输入', target: 'hi', seconds: 3, tries: 0, attempts: 0, started: true, passed: false } } };
}

test('Page R5 check uses Advanced actions; legacy keeps existing endpoint', async () => {
  const p = page({ advancedPlay: { show: true, node: { nodeId: 29 } } });
  const actions = [];
  p.selectComponent = () => ({ data: { state: { sessionId: 51 } }, action: (name, payload) => { actions.push({ name, payload }); return true; } });
  p.onAdvancedSession({ detail: checkDto() });
  assert.equal(p.data.journeyCheck.tier, 'medium');
  await p.onJourneyCheckAction({ detail: { action: 'roll' } });
  p.onAdvancedSession({ detail: rollDto() });
  await p.onJourneyCheckAction({ detail: { action: 'reroll' } });
  await p.onJourneyCheckAction({ detail: { action: 'settle' } });
  assert.deepEqual(actions.map(row => row.name), ['ROLL_CHECK', 'REROLL_CHECK', 'SUBMIT_CHECK']);
  assert.deepEqual(actions[0].payload, {}, '客户端不提供骰点或成败');
  p.onAdvancedSession({ detail: { ...typeDto(true), nodeId: 29 } });
  assert.equal(p.data.journeyCheck.show, false, '切换R5玩法清理旧检定界面');
  sent.length = 0;
  p._routeState = { sessionId: '51' };
  p.data.journeyCheck = { show: true, checkId: 'legacy', nodeId: 29 };
  p.onJourneyCheckAction({ detail: { action: 'roll' } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent[0].url, '/api/play/check/roll');
});

test('Frozen R5 encounter opens Advanced session rather than legacy check, and check close returns to pending task', async () => {
  // 探测由打开节点卡触发:回包落地时节点卡仍开着这个未完成节点
  const p = page({ nodes: [{ nodeId: 29, done: false }], sheet: { show: true, node: { nodeId: 29 } } });
  response = { code: 200, data: { nodeId: 29, config: { outcomeRulesVersion: 1 }, allowedActions: ['check'], check: { checkId: 'c' } } };
  p._probeJourneyCheck({ nodeId: 29 });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(p.data.advancedPlay.show, true);
  assert.equal(p.data.journeyCheck.show, false);
  p.data.journeyCheck = runtime.checkView(rollDto({ submitted: true, allowedActions: [] }), {});
  p.closeJourneyCheck();
  assert.equal(p.data.advancedPlay.show, false);
  assert.equal(p.data.themeBackpackOpen, true);
  response = { code: 200, data: {} };
});

test('R5 real component buttons obey server permissions and exhaustion', () => {
  const view = runtime.checkView(rollDto({ allowedActions: ['SUBMIT_CHECK'], rerollRemaining: 0, rerolled: true }), {});
  const { c, spec, events } = component('playkit-journey-check', { ...view });
  spec.observers['show, tier, receipt'].call(c, true, view.tier, view.receipt);
  spec.observers['r5, allowedActions'].call(c, true, ['SUBMIT_CHECK']);
  c.onReroll();
  assert.equal(events.length, 0);
  assert.equal(c.data.rerollVisible, false);
  c.onSettle();
  assert.equal(events[0].detail.action, 'settle');
  c.data.receipt.pending = true;
  c.onSettle();
  assert.equal(events.length, 1);
});

test('Advanced refusal never replaces receipt with client success', async () => {
  const { c, events } = component('advanced-game', { state: checkDto(), node: { nodeId: 29 } });
  c.request = async () => ({ code: 409, msg: '幸运值不足', data: { view: checkDto() } });
  await c.action('REROLL_CHECK', {});
  assert.equal(c.data.state.check.dice, undefined);
  assert.equal(c.data.acting, false);
  assert.ok(events.some(event => event.name === 'actionfail'));
});

test('TEAM network unknown reads original identity without another write', async () => {
  const { c } = component('advanced-game', { state: checkDto({}, 2), node: { nodeId: 29 } });
  const requests = []; const receipt = rollDto().check;
  c.request = async (url, method, command) => {
    requests.push({ url, method, command: JSON.parse(JSON.stringify(command)) });
    if (requests.length === 1) throw new Error('response lost');
    return { code: 200, data: { sessionId: String(command.sessionId), idempotencyKey: command.idempotencyKey, view: { ...checkDto(receipt, 2), version: 1 } } };
  };
  c.syncTimer = () => {};
  await c.action('ROLL_CHECK', {});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests.length, 2);
  assert.equal(requests[1].method, 'GET');
  assert.equal(requests[1].url, '/api/play/advanced/receipt');
  assert.deepEqual(requests[1].command, { sessionId: requests[0].command.sessionId, idempotencyKey: requests[0].command.idempotencyKey });
  assert.ok(requests[0].command.idempotencyKey);
  assert.deepEqual(c.data.state.check.dice, [12]);
  assert.equal(c.data.unknown, false);
});

test('R5 and legacy typeIn route timer props from server DTO, never old seconds for R5', () => {
  const unlimited = pickPlayKit(typeDto(true));
  assert.equal(unlimited.r5, true); assert.equal(unlimited.deadlineAt, 0);
  const deadline = Date.now() + 20000;
  const limited = pickPlayKit(typeDto(true, deadline));
  assert.equal(limited.deadlineAt, deadline);
  assert.equal(pickPlayKit(typeDto(false, deadline)).r5, false);
  assert.equal(pickPlayKit(typeDto(false)).seconds, 3);
});

test('R5 timeout never auto-submits; legacy timeout still submits input', () => {
  for (const r5 of [true, false]) {
    const { c, events } = component('playkit-typein', { r5, phase: 'run', typed: 'h', canSubmit: true });
    c.onVerdict({ detail: { timedOut: true } });
    assert.equal(events.filter(row => row.name === 'submit').length, r5 ? 0 : 1);
    c.onDeadline();
    assert.equal(events.filter(row => row.name === 'refresh').length, r5 ? 1 : 0);
  }
});

test('R5 typeIn reentry keeps server deadline, started input never resends START_CHALLENGE', () => {
  const deadline = Date.now() + 10000;
  const { c, spec, events } = component('play-stage', { show: true, deadlineAt: deadline, limitSeconds: 0 });
  spec.observers['show, deadlineAt'].call(c, true, deadline);
  assert.ok(c.data.limitLeft <= 10);
  spec.pageLifetimes.hide.call(c);
  spec.pageLifetimes.show.call(c);
  assert.equal(c.data.deadlineAt, deadline);
  assert.ok(c.data.limitLeft <= 10);
  c.data.deadlineAt = Date.now() - 1;
  spec.observers['show, deadlineAt'].call(c, true, c.data.deadlineAt);
  assert.equal(c.data.verdict, '');
  assert.equal(events.at(-1).name, 'deadline');
  const input = component('playkit-typein', { r5: true, startConfirmed: true });
  input.c.onStart();
  assert.equal(input.c.data.phase, 'run');
  assert.equal(input.events.length, 0);
  const p = page({ playKit: { kit: { r5: true, type: 'typein' } } });
  let reads = 0; p.selectComponent = () => ({ refreshState() { reads++; } });
  p.onPlayKitAction({ detail: { type: 'typein', action: 'refresh' } });
  assert.equal(reads, 1);
});

test('PASS/FAIL and option-local replies only come from SETTLED receipts, one stable slot across polling/reentry', () => {
  for (const outcome of ['PASS', 'FAIL']) {
    const receipt = { attemptId: 'advanced:51:3', outcome, settled: true, status: 'SETTLED', reply: '选项对应的回复' };
    const p = page();
    p._applyR5OutcomeView({ sessionId: 99, lastOutcome: receipt });
    const count = p.patches.length;
    p._applyR5OutcomeView({ sessionId: 99, lastOutcome: { ...receipt } });
    assert.equal(p.patches.length, count);
    assert.equal(p.data.r5OutcomeReply.reply, receipt.reply);
    assert.equal(p.data.r5OutcomeReply.outcome, outcome);
    const reentry = page(); reentry._applyR5OutcomeView({ sessionId: 99, lastOutcome: receipt });
    assert.deepEqual(reentry.data.r5OutcomeReply, p.data.r5OutcomeReply);
  }
});

test('PENDING/BLOCKED_COST and wrong-attempt settled receipts cannot settle current check', () => {
  const view = rollDto({ submitted: true, allowedActions: [] });
  for (const status of ['PENDING', 'BLOCKED_COST']) {
    const outcome = { attemptId: 'advanced:51:3', outcome: 'PASS', settled: false, status, reply: '未结算不显示' };
    assert.equal(runtime.outcomeReply({ lastOutcome: outcome }).reply, '');
    assert.equal(runtime.checkView(view, { lastOutcome: outcome }).receipt.pending, true);
  }
  const receipt = { attemptId: 'advanced:51:2', outcome: 'PASS', settled: true, status: 'SETTLED', reply: '上一局' };
  assert.equal(runtime.checkView(view, { lastOutcome: receipt }).receipt.settled, false);
  receipt.attemptId = 'advanced:51:3';
  assert.equal(runtime.checkView(view, { lastOutcome: receipt }).receipt.text, '上一局');
  const untrusted = runtime.checkView(rollDto({ settled: true, text: '骰点不是结算回复' }), {});
  assert.equal(untrusted.receipt.settled, false);
  assert.equal(untrusted.receipt.text, '');
  receipt.outcome = 'FAIL';
  assert.equal(runtime.checkView(rollDto({ success: true }), { lastOutcome: receipt }).receipt.success, false, '结算后的成败只认最终回执');
  for (const active of [
    { activeQuest: 'quest:29', quests: [{ questKey: 'quest:29', trustedPass: true }] },
    { activeOperation: { operationKey: 'tool:29', verified: true } },
  ]) {
    const pending = runtime.outcomeReply({ sessionId: 99, ...active, lastOutcome: receipt });
    assert.equal(pending.settled, false); assert.equal(pending.reply, ''); assert.equal(pending.statusText, '待确认结果');
  }
});

test('R5 expired Advanced readback does not keep polling or recursively refreshing a fixed deadline', () => {
  const { c } = component('advanced-game', { state: { ...typeDto(true, Date.now() - 1), status: 'EXPIRED' } });
  let reads = 0; c.refreshState = () => { reads++; };
  c.syncTimer();
  assert.equal(reads, 0); assert.equal(c._timer, undefined);
});

test('TEAM resultCard fixture stays on existing card path, no reply fabricated from a terminal card', () => {
  const fixture = require('../../../docs/delivery/gg-r5-zeroview-fixtures/team-hp-zero-result-card.json');
  assert.ok(fixture.resultCard);
  assert.equal(runtime.outcomeReply(fixture), null);
  const p = page(); p._applyThemeTeamView = pageSpec._applyThemeTeamView;
  p._applyThemeView = view => { assert.deepEqual(view.resultCard, fixture.resultCard); };
  p._applyThemeTeamView(fixture, { sessionId: 50, activityId: 70, revision: 1, status: 'RUNNING', availableActions: [] });
});


test('零血失败与未完成恢复次数的检定不遮住明确挑战入口，也不自动start', () => {
  for (const status of ['FAILED', 'EXPIRED', 'COMPLETED']) {
    const p = page({ advancedPlay: { show: true, node: { nodeId: 29 } }, journeyCheck: { show: true, r5: true } });
    p._themeChallengeNodeId = 29;
    let starts = 0;
    p.selectComponent = () => ({ start() { starts++; } });
    p.onAdvancedSession({ detail: { sessionId: 42, nodeId: 29, version: 3, status, ownerType: 2, canRetry: true,
      challenge: { instanceId: 'old', retry: true }, config: { outcomeRulesVersion: 1, check: { enabled: true } },
      playKit: { reaction: {} } } });
    assert.equal(starts, 0);
    assert.equal(p.data.journeyCheck.show, false);
    assert.equal(p.data.playKit.kit.terminal, true);
    assert.equal(p.data.playKit.kit.canRetry, true);
    assert.equal(p.data.playKit.readyForBase, false);
  }
});

test('hidden check projection suppresses numeric side channels and keeps the attempt usable', () => {
  const hidden = runtime.checkView(rollDto({ hidden: true, dice: [], total: 19, dc: 13, mods: [{ label: 'secret', value: 7 }] }), {});
  assert.ok(hidden.receipt, 'hidden rolled attempt is not an unrolled check');
  assert.equal(hidden.receipt.detailsHidden, true);
  assert.equal(hidden.receipt.total, null);
  assert.equal(hidden.receipt.dc, null);
  assert.deepEqual(hidden.receipt.mods, []);
  assert.deepEqual(hidden.mods, []);
});

test('R5 parent never sends another check action while Advanced is UNKNOWN', async () => {
  const p = page(); p.data.journeyCheck = runtime.checkView(rollDto(), {});
  let calls = 0;
  p.selectComponent = () => ({ data: { unknown: true, state: { sessionId: 51 } }, action() { calls++; } });
  await p._r5CheckAction('settle');
  assert.equal(calls, 0); assert.match(p.data.journeyCheck.disabledReason, /待确认/);
});

test('late R5 completion cannot clear a new check loading state', async () => {
  const p = page(); p.data.journeyCheck = runtime.checkView(rollDto(), {});
  let finish;
  p.selectComponent = () => ({ data: { state: { sessionId: 51 } }, action: () => new Promise(resolve => { finish = resolve; }) });
  const work = p._r5CheckAction('settle');
  p.data.journeyCheck = { show: true, r5: true, sessionId: 99, loading: true };
  finish(true); await work;
  assert.equal(p.data.journeyCheck.loading, true);
});

test('hidden or absent total never produces a margin from null as zero', () => {
  for (const receipt of [{ total: null, dc: 13 }, { total: null, dc: null, detailsHidden: true }]) {
    const { c, spec } = component('playkit-journey-check', { receipt, show: true });
    spec.observers['show, tier, receipt'].call(c, true, 'medium', receipt);
    // 2026-12-07 kitsC:原型判定行只有一行可见字,marginText 不再单独 setData(只进读屏算死字段);同一函数仍须对空总数给空
    assert.equal(spec.methods._marginText(receipt), '');
    assert.doesNotMatch(c.data.verdictLine || '', /差|过线 \d/);
  }
});

test('late R5 readback cannot unlock a replaced check; confirmed same check clears pending explanation', async () => {
  const p = page();
  p.data.journeyCheck = { show: true, r5: true, sessionId: 51, unknown: true, disabledReason: '待确认' };
  let finish;
  const game = { data: { state: { sessionId: 51 }, unknown: true }, resolveUnknown: () => new Promise(resolve => { finish = resolve; }) };
  p.selectComponent = () => game;
  const first = p.onJourneyCheckAction({ detail: { action: 'recover' } });
  p.data.journeyCheck = { ...p.data.journeyCheck, sessionId: 99, disabledReason: '新局待确认' };
  game.data.unknown = false; finish(true); await first;
  assert.equal(p.data.journeyCheck.unknown, true);
  assert.equal(p.data.journeyCheck.disabledReason, '新局待确认');
  p.data.journeyCheck = { show: true, r5: true, sessionId: 51, unknown: true, disabledReason: '待确认' };
  game.data.unknown = true;
  const second = p.onJourneyCheckAction({ detail: { action: 'recover' } });
  game.data.unknown = false; finish(true); await second;
  assert.equal(p.data.journeyCheck.unknown, false);
  assert.equal(p.data.journeyCheck.disabledReason, '');
});

// 真机 z42 Q91c:拍照站「不拍照，继续」过关后,作者的通过回复还在说那张照片(「周伯瞄了一眼你的照片」)。没拍(textConfirmed 且无照片地址)→ 不提照片的一句
test('Q91c 不拍照过关:通过回复换成不提照片的一句;拍了照 / 没过 / 别的玩法照旧用作者原话', () => {
  const author = '第一张街角手账卡贴好了。周伯瞄了一眼你的照片：“没错，走吧。”';
  const run = (kit, outcome) => {
    const p = page({ playKit: { show: false, kit } });
    p._applyR5OutcomeView({ sessionId: 99 });   // 进页第一份视图只记下
    p._applyR5OutcomeView({ sessionId: 99, lastOutcome: { attemptId: 'advanced:7:1', outcome, settled: true, status: 'SETTLED', reply: author } });
    return p.data.r5Verdict && p.data.r5Verdict.text;
  };
  const skipped = run({ type: 'photocheck', mode: 'CARD', textConfirmed: true, lastUrl: '' }, 'PASS');
  assert.ok(skipped && !/照片|拍/.test(skipped.replace('没拍照', '')), '不拍照过关不再提那张照片:' + skipped);
  assert.match(skipped, /没拍照/);
  assert.equal(run({ type: 'photocheck', mode: 'CARD', textConfirmed: false, lastUrl: 'https://x/1.jpg' }, 'PASS'), author, '拍了照:作者原话');
  assert.equal(run({ type: 'photocheck', mode: 'CARD', textConfirmed: true, lastUrl: '' }, 'FAIL'), author, '没过:作者原话');
  assert.equal(run({ type: 'qa', textConfirmed: true }, 'PASS'), author, '别的玩法照旧');
});

// 真机 z45 Q98a:① 夜巡 st6「不拍照，继续」后完成卡 / 迟到的通用局回执仍是作者那句拍了照的「存照刚落」;② 分类答错写死「有一条放错了栏」(放错三条也这么说)
test('Q98a 不拍照:点「不拍照」记一笔 → 完成卡写「没拍照，照样算过」;玩法已收起后才到的通过回执也换成不提照片的一句', () => {
  const flowWalk = require('../../pages/play/utils/flow-walk.js');
  const node = { nodeId: 6, name: '6 · 东门外', reveal: '存照刚落，这一角永远是你的。', done: true };
  const card = flowWalk.doneStopCard(node, [node], '', { t: '', noPhoto: true });
  assert.equal(card.result, '没拍照，照样算过'); assert.equal(card.ans, ''); assert.equal(card.mine, '');
  assert.equal(flowWalk.doneStopCard(node, [node], '', { t: '', img: 'https://x/1.jpg' }).result, node.reveal, '拍了照的照旧写揭示');
  const p = page({ playKit: { show: false, kit: null } });
  const noted = [];
  p._noteMine = (id, v) => noted.push([id, v]);
  p.data.advancedPlay = { node: { nodeId: 6 } };
  p._noteKitMine({ type: 'photocheck', sessionId: 51 }, 'textconfirm', {});
  assert.deepEqual(noted, [[6, { t: '', noPhoto: true }]], '点「不拍照」那一下记下');
  p._applyR5OutcomeView({ sessionId: 99 });
  p._applyR5OutcomeView({ sessionId: 99, lastOutcome: { attemptId: 'advanced:51:1', outcome: 'PASS', settled: true, status: 'SETTLED', reply: '存照刚落，这一角永远是你的。' } });
  assert.match(p.data.r5Verdict.text, /没拍照/, '玩法收起后才到的回执:按会话号认出这一局没拍');
  const other = page({ playKit: { show: false, kit: null } }); other._noPhotoSession = '51';
  other._applyR5OutcomeView({ sessionId: 99 });
  other._applyR5OutcomeView({ sessionId: 99, lastOutcome: { attemptId: 'advanced:52:1', outcome: 'PASS', settled: true, status: 'SETTLED', reply: '别的站拍了照' } });
  assert.equal(other.data.r5Verdict.text, '别的站拍了照', '别的会话照旧');
});

test('Q98a 分类答错:开头「有一条放错了栏」换成不数条数的「有放错栏的」,作者的提示留着;别的玩法不动', () => {
  const kit = (seg) => pickPlayKit({ sessionId: 1, version: 1, status: 'RUNNING', playKit: { classify: Object.assign({ prompt: 'p', bins: [], items: [], attempts: 1, passed: false }, seg) } }, new Date());
  assert.equal(kit({ lastFeedback: '有一条放错了栏。记住梅姑的尺子。' }).feedback, '有放错栏的。记住梅姑的尺子。');
  assert.equal(kit({ lastFeedback: '有3条放错了。再看看。' }).feedback, '有放错栏的。再看看。');
  assert.equal(kit({ lastFeedback: '看看墙上有没有。' }).feedback, '看看墙上有没有。', '没数条数的原样');
  const sort = pickPlayKit({ sessionId: 1, version: 1, status: 'RUNNING', playKit: { sort: { prompt: 'p', items: [], attempts: 1, passed: false, lastFeedback: '有一条放错了栏。' } } }, new Date());
  assert.equal(sort.feedback, '有一条放错了栏。', '排序不动');
});
