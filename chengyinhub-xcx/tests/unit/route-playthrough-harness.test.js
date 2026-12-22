'use strict';
/* r17-L26 路线走查(小程序):每条城市路线 / 圣诞颂歌路线(ci/route-playthrough/routes.fixture.json,从 sql/ 种子与迁移重放)
 * 喂给真的 pages/play:每一步 rebuild → openChapterFull,按 index.wxml 里现有的站卡 / 章末一行数「下一步入口」,
 * 必须恰好一个;点它(站卡 = 去这一站;章末一行 = onStoryDone 换章或打开下一站半屏),先答错一次(入口不变)再答对,直到走完;
 * 结局章按结局播放时章末必须恰好一个「完成」。
 * 负对照:把 12-21 颂歌热修那一行章末「轻点」从 WXML 里去掉,深圳 9920901 第 3 章整章读完必须当场报死路。
 * 覆盖写到 ci/route-playthrough/out/mini-coverage.json(不入库;docs/delivery/r17/L26.md 的表从这里汇总)。 */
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
      endingChaptersShown: r.endingsShown, allDone: r.allDone, violations: r.violations };
    assert.deepEqual(r.violations, [], r.violations.join('\n'));
  });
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
