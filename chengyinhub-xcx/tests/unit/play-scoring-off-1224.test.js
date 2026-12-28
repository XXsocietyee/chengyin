'use strict';
// 12-24 net 第 2 条:没开放的功能这一局不再问;先问得分,得分没开就不问排名。跑真的 play-hud-overlays 与 pages/play。
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
let spec, sent = [], uid = 7;
const app = { getUserID: () => uid, globalData: { features: {} }, isDevEnv: () => false, sendRequest: o => sent.push(o) };
global.getApp = () => app; global.Page = x => { spec = x; }; global.Behavior = x => x;
global.wx = { getStorageSync: () => '', getSystemInfoSync: () => ({ statusBarHeight: 20 }) };
let realReq = null;
const ovMod = require('../../pages/play/utils/play-hud-overlays.js');
const origMethods = ovMod.methods;
ovMod.methods = (req, keyFactory) => { realReq = req; return origMethods(req, keyFactory); };
require('../../pages/play/index.js');
ovMod.methods = origMethods;
const ovActs = require('../helpers/play-acts.js').taken('play-hud-overlays', realReq, () => 'k');
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const calm = () => new Promise(r => setTimeout(r, 620));   // 得分是后台的读:前台的都回来 0.6 秒以后才发(net-lane.js)
const urls = () => sent.map(r => r.url.replace(/.*session\/\d+/, 'score'));
let run = 100;
function page(sessionId) {
  return { ...spec, ...ovActs, _playOwner: String(uid), _routeState: { sessionId: String(sessionId) },
    data: { ...structuredClone(spec.data), mode: 1, topicId: '17', activityId: 0 }, setData(patch) {
      for (const [k, v] of Object.entries(patch)) { const keys = k.split('.'); let o = this.data; for (const key of keys.slice(0, -1)) o = o[key]; o[keys.at(-1)] = v; } } };
}
beforeEach(() => { sent = []; run++; uid = 7; });

for (const code of ['ORIENT_SCORING_DISABLED', 'ORIENT_SCORING_NOT_APPLICABLE']) {
  test(code + ':只问一次得分,不问排名;重读、离开再进都不再问', async () => {
    const p = page(run);
    const first = p.loadSessionStats(); assert.deepEqual(urls(), ['score']);
    sent[0].success({ code: 500, msg: '暂未开放', errorCode: code }); await first;
    assert.equal(p.data.sessStats, null, '不出行、不算错');
    for (let i = 0; i < 16; i++) await p.loadSessionStats();
    await page(run).loadSessionStats();
    assert.deepEqual(urls(), ['score']);
    p.openBoard(); assert.equal(sent[1].url, '/api/play/leaderboard', '同行者榜直接读老榜'); sent[1].success({ code: 200, data: { list: [] } }); await calm();
  });
}

test('换一局、换账号要重新问', async () => {
  const p = page(run); const w = p.loadSessionStats(); sent[0].success({ code: 500, errorCode: 'ORIENT_SCORING_DISABLED' }); await w;
  page(++run).loadSessionStats(); assert.equal(sent.length, 2); sent[1].success({ code: 500 }); await flush();
  uid = 8; page(run - 1).loadSessionStats(); assert.equal(sent.length, 3); sent[2].success({ code: 500 }); await flush();
});

test('网络失败、没权限不算没开放,下次照问', async () => {
  const p = page(run);
  for (const r of [{ code: 500 }, { code: 403, errorCode: 'ORIENT_FORBIDDEN' }]) {
    const n = sent.length, w = p.loadSessionStats(); assert.equal(sent.length, n + 1);
    sent[n].success(r); await w; assert.equal(p.data.sessStats.state, 'error');
  }
});

test('得分开着:排在得分后面问排名;排名没开放的自动读不再问,玩家自己打开成绩才再问一次', async () => {
  const p = page(run), sid = String(run);
  const score = { code: 200, data: { sessionId: sid, status: 0, totalCenti: 23000, pendingReviewCount: 0, byDimension: { TASK: 23000, PUZZLE: 0, BONUS: 0, PENALTY: 0, ADJUSTMENT: 0 }, entries: [] } };
  let w = p.loadSessionStats(); sent[0].success(score); await flush();
  assert.deepEqual(urls(), ['score', 'score/leaderboard']);
  sent[1].success({ code: 500, errorCode: 'ORIENT_FORBIDDEN', msg: '主理人暂未开放本场排行榜' }); await w;
  assert.equal(p.data.sessStats.state, 'ok');
  w = p.loadSessionStats(); sent[2].success(score); await w;
  assert.equal(sent.length, 3);
  p.openScoreOverlay(); sent[3].success(score); await flush();
  assert.equal(urls()[4], 'score/leaderboard');
});
