'use strict';
/* r17-L26 路线走查(小程序):每条城市路线 / 圣诞颂歌路线(ci/route-playthrough/routes.fixture.json,从 sql/ 种子与迁移重放)
 * 喂给真的 pages/play:每一步 rebuild → openChapterFull,按 index.wxml 里现有的站卡 / 章末一行数「下一步入口」,
 * 必须恰好一个;真点它(站卡 = WXML 绑的 openKitStart → 开始卡「开始」;章末一行 = onStoryDone → 半屏「开始 / 开始任务」),
 * 能交错答案的站先经页面 onPlayKitAction 交一个真的错答案(服务端判错、站不收、入口不变),再交对的,直到走完;
 * 结局章按结局播放时章末必须恰好一个「完成」。
 * 负对照:把 12-21 颂歌热修那一行章末「轻点」从 WXML 里去掉,深圳 9920901 第 3 章整章读完必须当场报死路。
 * 覆盖写到 ci/route-playthrough/out/mini-coverage.json(不入库;docs/delivery/r17/L26.md 的表从这里汇总)。 */
require('../helpers/loaded-acts.js');
const assert = require('node:assert/strict');
const { test, mock, before, after } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const H = require('../helpers/route-playthrough-page');

const fixture = H.loadFixture();
const coverage = {};

before(() => { mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }); });
after(() => {
  mock.timers.reset();
  const dir = path.resolve(__dirname, '../../../ci/route-playthrough/out');
  try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'mini-coverage.json'), JSON.stringify(coverage, null, 1)); } catch (e) { /* 只读环境不写覆盖 */ }
});

async function flush() {
  for (let i = 0; i < 40; i += 1) { mock.timers.tick(2000); await Promise.resolve(); await Promise.resolve(); }
}

function setup(wxmlText, jsSource) {
  H.installGlobals();
  return { config: H.loadPageConfig(jsSource), model: H.wxmlModel(wxmlText) };
}

test('夹具与 WXML 入口模型可用:37 条路线;章末两行(完成 / 轻点)与站卡种类都从 index.wxml 读到', () => {
  assert.ok(fixture.routes.length >= 37, '路线数');
  const model = H.wxmlModel();
  assert.deepEqual(model.endCues.map((c) => c.label).sort(), ['完成', '轻点 · 去下一站 / 下一章'].sort());
  assert.ok(model.tappableKinds.has('game') && model.tappableKinds.has('kit'), '站卡 game / kit 可点');
  assert.ok(model.blockingKinds.includes('game'), 'plim.end 认 game 挡住章末');
});

for (const route of fixture.routes) {
  test('走查 ' + route.topicId + ' ' + route.kind + ' ' + route.subtitle + ':每一步恰好一个下一步,走得到通关 / 结局', async () => {
    const { config, model } = setup();
    const r = await H.walkRoute(config, model, route, { flush });
    coverage[route.topicId] = { kind: route.kind, subtitle: route.subtitle, states: r.steps.length, stationCards: r.stationCards,
      chapterEndTaps: r.chapterEnds, chapterTurns: r.chapterTurns, sheetHandoffs: r.sheetHandoffs, wrongRetries: r.wrongRetries,
      wrongAnswerKinds: r.answerKinds, noWrongAnswer: r.noWrongAnswer,
      endingChaptersShown: r.endingsShown, allDone: r.allDone, violations: r.violations };
    assert.deepEqual(r.violations, [], r.violations.join('\n'));
  });
  if (route.kind === 'city') {
    test('走查(补坐标)' + route.topicId + ':站点有坐标时(开局定位 / 第一章末「去起点」卡)仍每一步恰好一个下一步', async () => {
      const { config, model } = setup();
      const r = await H.walkRoute(config, model, route, { flush, withCoords: true });
      coverage[route.topicId].withCoords = { states: r.steps.length, flowAliases: r.flowAliases, violations: r.violations };
      assert.deepEqual(r.violations, [], r.violations.join('\n'));
    });
  }
}

test('负对照:去掉章末「轻点」那一行(12-21 颂歌热修 / routes16 K8),深圳 9920901 无站章整章读完 → 走查报死路', async () => {
  const wxml = fs.readFileSync(H.WXML, 'utf8');
  const lines = wxml.split('\n');
  const k8 = lines.findIndex((l) => /catchtap="onStoryDone"/.test(l) && /轻点/.test(l));
  assert.ok(k8 >= 0, 'index.wxml 里应有章末「轻点」一行');
  const broken = lines.filter((_, i) => i !== k8).join('\n');
  const { config, model } = setup(broken);
  const shenzhen = fixture.routes.find((r) => r.topicId === 9920901);
  assert.ok(shenzhen, '夹具里有深圳 9920901');
  const r = await H.walkRoute(config, model, shenzhen, { flush });
  assert.ok(r.violations.some((v) => /章末没有任何下一步入口/.test(v)), '没有那一行时必须报死路;实际:' + JSON.stringify(r.violations));
  // 同一份 WXML 恢复那一行,同一条路线走得通
  const ok = setup();
  const good = await H.walkRoute(ok.config, ok.model, shenzhen, { flush });
  assert.deepEqual(good.violations, []);
});

test('流内卡绑 onStoryDone(r17 L06「去起点」卡「我到起点了」):记成章末同一动作的别名,不当章末行求值、不多算一个下一步', () => {
  const wxml = fs.readFileSync(H.WXML, 'utf8');
  const card = '        <view wx:elif="{{item.kind === \'gostartx\'}}" class="nxd"><text class="gos__t" wx:if="{{item.far}}">{{item.far}}</text><cy-btn catchtap="onStoryDone">我到起点了</cy-btn></view>';
  const lines = wxml.split('\n');
  const at = lines.reduce((x, l, i) => (/wx:elif="\{\{item\.kind === 'stopdone'\}\}"/.test(l) ? i : x), -1);   // 读过的章里也有 stopdone，最后那处才是正在读的这一章
  assert.ok(at > 0, '故事流循环里有 stopdone 段');
  lines.splice(at, 0, card);
  const model = H.wxmlModel(lines.join('\n'));
  assert.deepEqual(model.endCues.map((c) => c.label).sort(), ['完成', '轻点 · 去下一站 / 下一章'].sort(), '章末行仍只有两行');
  assert.ok(model.flowDoneKinds.some((f) => f.kind === 'gostartx'), '流内别名读到');
  const paras = [{ kind: 'text' }, { kind: 'gostartx', nodeId: 1 }];
  const base = { carol: false, badgeNextHeld: false, medal: {}, rewardDrop: {}, kitReady: true, chapter: { ending: false }, isPreview: false, chapterParas: paras, paraLimit: 10, nextNode: { name: '甲' }, dice: { on: false } };
  assert.deepEqual(H.cuesOf(base, model).map((c) => c.type), ['storyDone'], '章末行在:别名不另算');
  const k8 = lines.findIndex((l) => /catchtap="onStoryDone"/.test(l) && /轻点/.test(l));
  const noK8 = H.wxmlModel(lines.filter((_, i) => i !== k8).join('\n'));
  const alone = H.cuesOf(base, noK8);
  assert.equal(alone.length, 1, '章末行不在:别名自己是那个入口');
  assert.ok(alone[0].alias);
  assert.deepEqual(H.cuesOf(Object.assign({}, base, { paraLimit: 1 }), noK8), [], '卡还没放出来(分页外)时不算');
});

test('夹具来源只重放线上已执行的 SQL:每份来源都有执行依据;未执行的草稿(含 r17 L11)不在夹具里', () => {
  const B = require('../../../ci/route-playthrough/build-fixture.js');
  for (const src of fixture.sources) {
    if (/^reconcile:/.test(src.file)) continue;
    assert.ok(B.appliedReason(src.file), src.file + ':夹具重放了一份没有执行依据的 SQL');
  }
  const replayed = new Set(fixture.sources.map((s) => s.file));
  for (const f of ['sql/draft_20261222_r17_mystery_meta_finale.sql', 'sql/draft_20261207_stopgames_content.sql', 'sql/draft_20261220_match_fail_reply_count_neutral.sql']) {
    assert.equal(replayed.has(f), false, f + ' 是未执行草稿,不该重放');
    assert.equal(B.appliedReason(f), null);
  }
  assert.ok(B.appliedReason('sql/xmas-routes-20261213-applied/part-1-find-trees-shopping-routes.sql'));
  assert.ok(B.appliedReason('chengyinhub-admin/sql/migration_20261216_xmas_shanghai_route.sql'));
  // 名字还叫 draft_ 的只有逐份登记了证据的那几份
  for (const src of fixture.sources) if (/\/draft_/.test(src.file)) assert.ok(B.APPLIED_BY_EVIDENCE[src.file], src.file);
});

test('错答案 / 对答案:每个能交错答案的站,错答案经页面翻译成服务端载荷后判错、对答案判过', () => {
  const K = require('../../pages/play/utils/playkit-view.js');
  let n = 0;
  for (const route of fixture.routes) for (const node of route.nodes) {
    const plan = H.answerPlan(node.gameplay);
    if (!plan) continue;
    const name = K.serverAction(plan.type, 'submit');
    assert.ok(name, plan.type + ':submit 在服务端动作表里');
    assert.equal(H.fakeServerJudge(node, name, K.serverPayload(plan.type, 'submit', plan.wrong.detail)), false, route.topicId + '/' + node.id + ' 错答案');
    assert.equal(H.fakeServerJudge(node, name, K.serverPayload(plan.type, 'submit', plan.right.detail)), true, route.topicId + '/' + node.id + ' 对答案');
    n += 1;
  }
  assert.ok(n >= 100, '能交错答案的站数 ' + n);
});

test('负对照(真点站卡):站卡的点击处理什么都不做时,走查报「没有打开任何一站」,不再拿卡上的 nodeId 当作已进站', async () => {
  const { config, model } = setup();
  const tap = model.cardTaps.game;
  assert.equal(tap.handler, 'openKitStart', 'WXML 故事流站卡绑 openKitStart');
  config[tap.handler] = function deadTap() {};
  const route = fixture.routes.find((r) => r.topicId === 9913001);
  const r = await H.walkRoute(config, model, route, { flush });
  assert.ok(r.violations.some((v) => /没有打开任何一站/.test(v)), JSON.stringify(r.violations));
});

test('负对照(真交错答案):页面把玩家的答案吞掉(_submitPlayKitAction 不发)时,走查报「错答案没有发到服务端」', async () => {
  const { config, model } = setup();
  config._submitPlayKitAction = function swallow() {};
  const route = fixture.routes.find((r) => r.topicId === 9913001);
  const r = await H.walkRoute(config, model, route, { flush });
  assert.ok(r.violations.some((v) => /错答案没有发到服务端/.test(v)), JSON.stringify(r.violations));
});

test('负对照(真交错答案):答错就把这一站收掉(当成过了)时,走查报「答错之后页面把这一站收掉了」', async () => {
  const { config, model } = setup();
  const submit = config._submitPlayKitAction;
  config._submitPlayKitAction = function closeOnAnything(action, detail) { submit.call(this, action, detail); this.setData({ advancedPlay: { show: false, node: null } }); };
  const route = fixture.routes.find((r) => r.topicId === 9913001);
  const r = await H.walkRoute(config, model, route, { flush });
  assert.ok(r.violations.some((v) => /答错之后页面把这一站收掉了/.test(v)), JSON.stringify(r.violations));
});

test('接线:两套走查都由 Main CI 跑到且不是零条;零条测试 / 漏了 backend 触发路径都判红', () => {
  const W = require('../../../ci/route-playthrough/check-wiring.js');
  const root = path.resolve(__dirname, '../../..');
  assert.deepEqual(W.check(root).problems, []);
  const javaZero = W.check(root, { [W.JAVA_TEST]: 'class RoutePlaythroughHarnessTest { void walk() {} }' }).problems;
  assert.ok(javaZero.some((p) => /一个 @Test/.test(p)), JSON.stringify(javaZero));
  assert.ok(W.check(root, { [W.JAVA_TEST]: '' }).problems.some((p) => /找不到/.test(p)));
  const miniZero = W.check(root, { ['chengyinhub-xcx/' + W.MINI_TEST]: "'use strict';\n" }).problems;
  assert.ok(miniZero.some((p) => /一条 test/.test(p)), JSON.stringify(miniZero));
  const ci = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8').replace("              - 'ci/route-playthrough/**'\n", '');
  assert.ok(W.check(root, { '.github/workflows/ci.yml': ci }).problems.some((p) => /backend 过滤/.test(p)));
});
