'use strict';
// r17 L17:c1 玩家旅程复查(cloud-1-player-journey)里不归 wave-1 车道的条目。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { playWxml } = require('../lib/play-wxml.js');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('c1-P1-2 新页规则(业主 2026-12-22):不注册城市路线目录页,入口不指向未注册的页', () => {
  const app = JSON.parse(read('app.json'));
  const all = (app.pages || []).concat(...(app.subpackages || app.subPackages || []).map((p) => p.pages.map((x) => p.root.replace(/\/$/, '') + '/' + x)));
  assert.ok(!all.includes('pages/topic/routes/index'), 'app.json 不注册 pages/topic/routes/index');
  assert.ok(!fs.existsSync(path.join(ROOT, 'pages/topic/routes')), 'pages/topic/routes 不应存在');
  assert.doesNotMatch(read('pages/index/index.wxml'), /goCityRoutes|全部路线/);
  assert.doesNotMatch(read('pages/index/index.js'), /topic\/routes/);
  const signup = read('subpackageMember/signup/index.js');
  assert.match(signup, /goExplore\(\) \{ wx\.switchTab\(\{ url: '\/pages\/index\/index' \}\); \}/);
  assert.doesNotMatch(signup, /topic\/routes/);
});

test('自查(3):首页 press-release 选择器列表与 r16-z25 逐字一致,没有被改写', () => {
  const wxss = read('pages/index/index.wxss');
  assert.match(wxss, /\.v2-fcard:not\(\.cy-pressed\),\n\.v2-status-row\.flex-b\.last\.cy-addr-tap:not\(\.cy-pressed\),/);
  assert.doesNotMatch(wxss, /hx-all/);
});

test('自查(2):「去徽章墙 ›」文字包在 <text> 里、容器横排不换行(Skyline 无 inline 布局)', () => {
  const wxml = playWxml();
  assert.match(wxml, /class="fsec__more"[^>]*bindtap="openBadgeWall"[^>]*><text class="fsec__more-t">去徽章墙<\/text><cy-icon name="chevron-right"/);
  const rule = read('pages/play/index.wxss').match(/\n\.fsec__more \{([^}]*)\}/)[1];
  for (const d of ['display: flex', 'flex-direction: row', 'align-items: center', 'white-space: nowrap']) assert.ok(rule.includes(d), d);
});

test('自查(4):「遇到问题」button 行与 .drow 同形 —— 不用 inherit、内边距 / 最小高度照抄 .drow', () => {
  const rule = read('pages/play/index.wxss').match(/\n\.drow--btn \{([^}]*)\}/)[1];
  assert.doesNotMatch(rule, /inherit|padding: 0;/);
  const sheet = read('style/proto-sheet.wxss');
  assert.match(sheet, /\.drow\{[^}]*padding:29rpx 0; min-height:112rpx;/);
  for (const d of ['padding: 29rpx 0', 'min-height: 112rpx', 'width: 100%', 'flex-direction: row', 'justify-content: flex-start', 'background-color: transparent']) assert.ok(rule.includes(d), d);
  assert.match(read('pages/play/index.wxss'), /\.drow--btn::after \{ display: none; border: 0; \}/);
});

test('自查(6):skyline-webview-equiv 固定基线 PASS(新增无门样式都在本车道清单里写明理由)', () => {
  const { spawnSync } = require('node:child_process');
  // 2026-12-31 业主确认：旧基线的 300 个文件差异已分类（见「结果-Gemini.md」），从本提交起检查新增差异。
  const base = '6227497fe768f764f75b49abb52221b03697b33f';
  const ok = spawnSync('git', ['cat-file', '-e', base + '^{commit}'], { cwd: ROOT });
  assert.equal(ok.status, 0, '无法读取样式基线提交 ' + base);
  const r = spawnSync(process.execPath, ['scripts/skyline-webview-equiv.js', '--base', base], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /SKYLINE-WEBVIEW-EQUIV PASS/);
});

test('c1-P1-3 详情数据条:服务端给了难度才出「难度」格', () => {
  const { buildTopicStatBar } = require('../../pages/topic/utils/topic-detail-facts.js');
  assert.deepEqual(buildTopicStatBar({ difficulty: 'easy' }).map((c) => [c.label, c.value]), [['难度', '轻松']]);
  assert.deepEqual(buildTopicStatBar({ difficulty: 'weird' }), []);
});

test('c1-P1-4 结果未知只给一句:不再把「网络异常，请重试」拼进待确认', () => {
  const nf = require('../../pages/play/utils/play-net-fail.js');
  assert.equal(nf.unknownText('网络异常，请重试', nf.UNKNOWN_GAME_TEXT), nf.UNKNOWN_GAME_TEXT);
  assert.equal(nf.unknownText('核销服务暂不可用', 'X'), '核销服务暂不可用；X');
  assert.doesNotMatch(read('pages/play/index.js'), /请重新进入后查看，暂请勿重复提交/);
});

test('c1-P1-8 / P1-9 / P2-13:海报文案不承诺「从第一站开始」;菜单常驻客服行;收尾页链到徽章墙', () => {
  assert.doesNotMatch(read('pages/playkit/components/proto-sheets/index.wxml'), /扫码直接从第一站开始/);
  const wxml = playWxml();
  assert.match(wxml, /<button class="drow drow--btn" open-type="contact"[^>]*>[\s\S]{0,200}联系客服/);   // integ/r17:与 L22「遇到问题」反馈行并存,本行改称联系客服
  assert.match(wxml, /bindtap="openBadgeWall"/);
});

test('c1-P2-3 街面路线(无站点码)不提扫码', () => {
  const acc = require('../../pages/play/utils/play-accuracy.js');
  assert.match(acc.lowAccuracyHint(true), /扫码/);
  assert.doesNotMatch(acc.lowAccuracyHint(false), /扫码/);
});

test('c1-P2-5 普通作答提示计数写「下一条」,缺价不写 0 积分', () => {
  const { plainHintLabel, hintCostLabel } = require('../../pages/play/utils/puzzle-hint-label.js');
  assert.equal(plainHintLabel(0, 2), '1/2');
  assert.equal(plainHintLabel(1, 2), '2/2');
  assert.equal(plainHintLabel(2, 2), '2/2');
  assert.equal(hintCostLabel(0), '解锁');
  assert.equal(hintCostLabel(5), '5积分');
});

test('c1-P2-9 圣诞弹窗日期由开门日与首页收起日拼出,不再手写 12.20 — 12.26', () => {
  const hx = require('../../utils/index/home-xmas.js');
  assert.equal(hx.POP_SPAN, '12.15 — 1.3');
  assert.doesNotMatch(read('pages/index/index.wxml'), /12\.20 — 12\.26/);
});

test('c1-IMPROVE-4 剩余路程:直线累加 + 全程时长按剩余站数占比', () => {
  const { remainingText } = require('../../pages/playkit/utils/remaining-route.js');
  assert.equal(remainingText([{ lat: 31.23, lng: 121.47, done: true }, { lat: 31.24, lng: 121.47 }, { lat: 31.25, lng: 121.48 }], 5400), '还剩约 60 分钟 · 2.6 公里');
  assert.equal(remainingText([{ done: true }], 3600), '');
  assert.equal(remainingText([], 3600), '');
});

test('Round-2:剩余路程算法在 pages/playkit 分包,flow-walk 用 require.async 取;三步说明的本机记号在 flow-walk', () => {
  const fs = require('fs'); const path = require('path');
  const fw = fs.readFileSync(path.join(__dirname, '../../pages/play/utils/flow-walk.js'), 'utf8');
  assert.match(fw, /require\.async\('\.\.\/\.\.\/playkit\/utils\/remaining-route\.js'\)/);
  assert.ok(!fs.existsSync(path.join(__dirname, '../../pages/play/utils/remaining-route.js')), '不再占 pages/play');
  const kit = require('../../pages/play/utils/flow-walk.js');
  assert.equal(kit.INTRO_STEPS_KEY, 'cy_intro_steps_seen_v1');
  const store = {}; global.wx = { getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = v; } };
  try {
    assert.equal(kit.introStepsUnseen(), true);
    kit.markIntroStepsSeen();
    assert.equal(kit.introStepsUnseen(), false);
  } finally { delete global.wx; }
});
