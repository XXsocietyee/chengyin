'use strict';
// r17 L11:#12 多槽指认 + closeHint,#13 分支 remember + 章节条件 ENV_IN。客户端只搬运服务端事实。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const questo = require('../../pages/playkit/utils/playkit-questo.js');
const view = require('../../pages/play/utils/playkit-view.js');
const vocabulary = require('../../pages/publish/utils/publish/story-vocabulary.js');
const route = require('../../pages/publish/utils/publish/topic-route-graph.js');

test('#12 指认 kit 带出陈述槽(服务端公开面原样)与「≤N 处错」那一句', () => {
  const slots = [{ id: 'how', label: '怎么做到的', options: [{ id: 'h1', label: '换药' }, { id: 'h2', label: '翻窗' }] }];
  const kit = view.pickPlayKit({ status: 'RUNNING', accusation: { enabled: true, suspects: [{ id: 'o1', name: '甲' }], slots, closeHint: 2 },
    playKit: { qa: { mode: 'PICK', options: [{ id: 'o1', label: '甲' }], attempts: 1 } } }, new Date());
  assert.equal(kit.type, 'accusation');
  assert.deepEqual(kit.slots, slots);
  assert.equal(kit.closeLine, '很接近了：2 处或更少错误');
  const legacy = view.pickPlayKit({ status: 'RUNNING', accusation: { enabled: true, suspects: [], closeHint: 7 },
    playKit: { qa: { mode: 'PICK', options: [] } } }, new Date());
  assert.deepEqual(legacy.slots, []);
  assert.equal(legacy.closeLine, '');
  assert.deepEqual(questo.accusationKit({ accusation: {} }, {}, null).slots, []);
});

test('#12 多槽指认走 SUBMIT_ACCUSATION,旧的只选人仍是 SUBMIT_QA', () => {
  assert.equal(view.serverAction('accusation', 'accuse'), 'SUBMIT_ACCUSATION');
  assert.equal(view.serverAction('accusation', 'submit'), 'SUBMIT_QA');
  assert.deepEqual(view.serverPayload('accusation', 'accuse', { suspectId: 'o2', slots: { how: 'h1', why: 'w2' } }),
    { suspectId: 'o2', slots: { how: 'h1', why: 'w2' } });
});

test('#12 closeHint 接在排序 / 分类 / 连线的失败回复后面;答对不出', () => {
  const base = { status: 'RUNNING' };
  const sort = view.pickPlayKit(Object.assign({}, base, { playKit: { sort: { prompt: '排', items: [{ id: 'a' }, { id: 'b' }], attempts: 1, lastCorrect: false, closeHint: 2 } } }), new Date());
  assert.equal(sort.type, 'sort');
  assert.match(sort.feedback, /2 处或更少错误/);
  const passed = view.pickPlayKit(Object.assign({}, base, { playKit: { classify: { prompt: '分', bins: [], items: [], passed: true, closeHint: 2 } } }), new Date());
  assert.equal(passed.type, 'classify');
  assert.doesNotMatch(passed.feedback || '', /处或更少/);
});

test('#12 指认组件:陈述槽没选齐不能确认;选齐抛 accuse', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit-accusation/index.js'), 'utf8');
  assert.match(src, /if \(n && !this\.data\.slotsReady \|\| !holdSubmit\(this\)\) return;/);
  assert.match(src, /triggerEvent\(n \? 'accuse' : 'submit', n \? \{ suspectId: pick\.id, slots: this\._picks \|\| \{\} \} : \{ optionId: pick\.id \}\)/);
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit/index.wxml'), 'utf8');
  assert.match(wxml, /slot-list="\{\{kit\.slots\}\}" close-line="\{\{kit\.closeLine\}\}"[\s\S]*bind:accuse="onAccuse"/);
});

test('#13 分支 remember → 「X会记住这件事」,没写就不出', () => {
  const step = { id: 's2', title: '', body: '', options: [{ id: 'a', label: 'A' }] };
  const kit = view.pickPlayKit({ status: 'RUNNING', playKit: { branch: { currentStepId: 's2', currentStep: step, remember: '老周' } } }, new Date());
  assert.equal(kit.type, 'branch');
  assert.equal(kit.remember, '老周会记住这件事');
  const none = view.pickPlayKit({ status: 'RUNNING', playKit: { branch: { currentStepId: 's2', currentStep: step } } }, new Date());
  assert.equal(none.remember, '');
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit-branch/index.wxml'), 'utf8');
  assert.match(wxml, /wx:if="\{\{remember\}\}"/);
});

test('#13 story-vocabulary 补 ENV_IN:形状校验与预演求值同服务端(缺快照 = unknown)', () => {
  assert.ok(vocabulary.conditions.includes('ENV_IN'));
  const errors = [];
  vocabulary.validateCondition({ op: 'ENV_IN', key: 'weather', values: ['rain'] }, 'c', 0, new Set(), (p, m) => errors.push(m), () => {});
  assert.deepEqual(errors, []);
  vocabulary.validateCondition({ op: 'ENV_IN', key: 'mood', values: ['RAIN', 'RAIN'] }, 'c', 0, new Set(), (p, m) => errors.push(m), () => {});
  assert.equal(errors.length, 2);
  const cond = { op: 'ENV_IN', key: 'weather', values: ['rain', 'unknown'] };
  assert.equal(vocabulary.conditionValue(cond, { environment: { weather: 'rain' } }), true);
  assert.equal(vocabulary.conditionValue(cond, {}), true, '缺快照按 unknown');
  assert.equal(vocabulary.conditionValue({ op: 'ENV_IN', key: 'weather', values: ['sunny'] }, {}), false);
  const graph = { schemaVersion: 1, startNodeId: '11', terminalNodeIds: ['12'], variables: {},
    edges: [{ id: 'go', fromNodeId: '11', toNodeId: '12', trigger: { type: 'CHOICE', outcomeCode: 'GO' }, conditions: [cond], effects: [] }], fallbacks: [] };
  assert.equal(route.validate(graph, [{ id: '11' }, { id: '12' }]).valid, true);
});

// ── r17 L11 自检(2026-12-22):Skyline 确认层陈述槽折行 / 小屏高度 / 描边色 ──
function loadAccusation() {
  let def = null;
  const prev = global.Component;
  global.Component = (d) => { def = d; };
  const rel = require.resolve('../../pages/playkit/components/playkit-accusation/index.js');
  try { delete require.cache[rel]; require(rel); } finally { global.Component = prev; }
  return def;
}
function fitOnPhone(info, measuredPx) {
  const prevWx = global.wx;
  global.wx = { getWindowInfo: () => info };
  try {
    const def = loadAccusation();
    const slots = [1, 2, 3].map((k) => ({ id: 's' + k, label: '槽' + k, options: [1, 2, 3, 4, 5, 6].map((j) => ({ id: 'o' + j, label: '很长的一条陈述' + j })) }));
    const ctx = { data: { slotCount: 3, slots, confirmOpen: true, slH: 0 }, setData(p) { Object.assign(this.data, p); },
      createSelectorQuery: () => ({ select: () => ({ boundingClientRect(cb) { return { exec: () => cb({ height: measuredPx }) }; } }) }) };
    def.methods._fitSlots.call(ctx);
    return ctx.data.slH;
  } finally { global.wx = prevWx; }
}

test('评审(3):小屏(320×568)上陈述槽区被夹到可用高度,确认按钮不被挤出;大屏按实测内容', () => {
  const small = fitOnPhone({ windowWidth: 320, windowHeight: 568 }, 1000);
  assert.ok(small >= 220 && small <= 440, 'SE 尺寸槽区 ≤ 面板余量:' + small);
  const big = fitOnPhone({ windowWidth: 375, windowHeight: 812 }, 1000);
  assert.equal(big, 640, '大屏也有上限');
  assert.equal(fitOnPhone({ windowWidth: 375, windowHeight: 812 }, 100), 200, '内容少 = 实测高(100px → 200rpx),不留空白');
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit-accusation/index.wxml'), 'utf8');
  assert.match(wxml, /<scroll-view wx:if="\{\{slotCount\}\}" class="ac-sl__box" scroll-y style="height:\{\{slH\}\}rpx"><view class="ac-sl__in">/);
  const wxss = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit-accusation/index.wxss'), 'utf8');
  assert.doesNotMatch(wxss.match(/\.ac-sl[^{]*\{[^}]*\}/g).join('\n'), /overflow-y|min\(|max\(/, '槽区不用 overflow 滚动 / min() / max()');
});

test('评审(2):Skyline 门挂在 .ac-cf 自己身上(门户档),陈述槽行给定宽才折行', () => {
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit-accusation/index.wxml'), 'utf8');
  const cf = wxml.match(/<view class="ac-cf \{\{cfVars[^"]*"/)[0];
  assert.match(cf, /\{\{_sky\?'k--sky':''\}\}/, '确认层 .ac-cf 自带 k--sky');
  const wxss = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit-accusation/index.wxss'), 'utf8');
  assert.match(wxss, /\.ac-cf\.k--sky \.ac-sl, \.ac-cf\.k--sky \.ac-sl__row \{ width: 100%; \}/);
  assert.doesNotMatch(wxss, /\.ac(?!-cf)[\w-]*\.k--sky \.ac-sl|^\.k--sky \.ac-sl/m, '不能挂在根 .ac 上(门户档管不到)');
});

test('评审(3):陈述胶囊描边写明颜色(不靠缺省 currentColor)', () => {
  const wxss = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit-accusation/index.wxss'), 'utf8');
  const rule = wxss.match(/\.ac-sl__o \{[^}]*\}/)[0];
  assert.match(rule, /border: 2rpx solid rgba\(/);
  assert.doesNotMatch(wxss, /border: \d+rpx solid;/);
});
