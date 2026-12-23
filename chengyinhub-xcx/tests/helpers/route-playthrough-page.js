'use strict';
/**
 * r17-L26 路线走查(小程序):把 ci/route-playthrough/routes.fixture.json 里的每条路线喂给真的 pages/play 页面,
 * 按玩家的走法一步步推进(rebuild → openChapterFull → 读 WXML 里的章末 / 站卡入口 → 点它),每一步数「下一步入口」。
 *
 * 入口从 pages/play/index.wxml 现读,不在这里抄一份:
 *   · 故事流里的站卡:plim.end 认作「挡住章末」的那几种段(game / kit / journeyCheck / choice)且 WXML 里给它画了可点的卡;
 *   · 章末一行:每个绑了 onStoryDone 的元素,用它那一行的 wx:if 表达式按页面数据求值(「完成」/「轻点 · 去下一站」)。
 * 所以把 WXML 里的章末一行删掉,这里就数不到入口 —— 12-21 颂歌死路这样的回归会当场红。
 */
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const XCX = path.resolve(__dirname, '../..');
const REPO = path.resolve(XCX, '..');
const PLAY = path.join(XCX, 'pages/play/index.js');
const WXML = path.join(XCX, 'pages/play/index.wxml');
const FIXTURE = path.join(REPO, 'ci/route-playthrough/routes.fixture.json');

function loadFixture() { return JSON.parse(fs.readFileSync(FIXTURE, 'utf8')); }

// ------------------------------------------------------------------ WXML 入口模型

function wxmlModel(text) {
  const src = text == null ? fs.readFileSync(WXML, 'utf8') : text;
  const wxs = /<wxs module="plim">([\s\S]*?)<\/wxs>/.exec(src);
  if (!wxs) throw new Error('index.wxml 里找不到 plim 模块');
  const mod = { exports: {} };
  new Function('module', wxs[1])(mod);   // eslint-disable-line no-new-func
  const plim = mod.exports;
  const blocking = (/\[([^\]]*)\]\.indexOf\(l\.kind\)/.exec(wxs[1]) || [])[1];
  const blockingKinds = blocking ? blocking.split(',').map((s) => s.trim().replace(/^"|"$/g, '')) : [];
  // 故事流循环里画了可点卡片的段种类
  const loopStart = src.indexOf('plim.head(chapterParas');
  const loopEnd = src.indexOf('chfull__done', loopStart);
  const loop = loopStart >= 0 && loopEnd > loopStart ? src.slice(loopStart, loopEnd) : '';
  const tappableKinds = new Set();
  const cardTaps = {};   // 段种类 → { handler, dataset:{键: WXML 表达式或字面量} }:点站卡时按这一行真调页面方法
  loop.split('\n').forEach((line) => {
    const m = /wx:(?:el)?if="\{\{item\.kind === '([A-Za-z]+)'\}\}"[^>]*(?:catchtap|bindtap)="([A-Za-z]+)"/.exec(line);
    if (m && m[2] !== 'noop') {
      tappableKinds.add(m[1]);
      const gt = line.indexOf('>', line.indexOf(m[2]));
      const open = gt < 0 ? line : line.slice(0, gt + 1);   // 开标签可能折到下一行(故事流站卡就是)
      const dataset = {};
      open.replace(/\sdata-([a-z]+)="([^"]*)"/g, (_, k, v) => { dataset[k] = v; return ''; });
      cardTaps[m[1]] = { handler: m[2], dataset };
    }
    const c = /wx:elif="\{\{item\.kind === '(choice|journeyCheck)'\}\}"/.exec(line);
    if (c) tappableKinds.add(c[1]);   // 分支选择 / 检定:卡内各项各自可点
  });
  // 故事流循环里、按段种类画出来又绑了 onStoryDone 的卡(r17 L06「去起点」卡上的「我到起点了」):
  // 它和章末那一行是同一个动作(onStoryDone 不读事件参数),记成流内别名,不能按「行首第一个 wx:if」当章末行求值
  // (那会拿到卡里某个子元素的 wx:if,用页面作用域求 item.* 直接抛错)。
  const loopFrom = loopStart >= 0 ? src.slice(0, loopStart).split('\n').length : 0;
  const loopTo = loopEnd > loopStart && loopStart >= 0 ? src.slice(0, loopEnd).split('\n').length : 0;
  const flowDoneKinds = [];
  // 章末:每个绑了 onStoryDone 的元素所在行的第一个 wx:if
  const endCues = [];
  src.split('\n').forEach((line, i) => {
    if (!/(?:catchtap|bindtap)="onStoryDone"/.test(line)) return;
    const k = /wx:(?:el)?if="\{\{item\.kind === '([A-Za-z]+)'\}\}"/.exec(line);
    if (k && i + 1 >= loopFrom && i + 1 <= loopTo) { flowDoneKinds.push({ kind: k[1], line: i + 1 }); return; }
    const m = /wx:if="\{\{([^"]*)\}\}"/.exec(line);
    if (!m) return;
    const label = /完成/.test(line) && /chapter\.ending/.test(m[1]) ? '完成' : (/轻点/.test(line) ? '轻点 · 去下一站 / 下一章' : 'onStoryDone@' + (i + 1));
    endCues.push({ line: i + 1, expr: m[1], label });
  });
  return { plim, blockingKinds, tappableKinds, cardTaps, endCues, flowDoneKinds };
}

function evalWxml(expr, data, plim) {
  // WXML 表达式就是 JS 子集;页面数据作用域 + plim 模块
  return new Function('d', 'plim', 'with (d) { return (' + expr + '); }')(data, plim);   // eslint-disable-line no-new-func
}

/** 当前画面上的「下一步入口」 */
function cuesOf(data, model) {
  const cues = [];
  const paras = data.chapterParas || [];
  const last = paras[paras.length - 1];
  if (last && model.blockingKinds.includes(last.kind) && !last.done && model.tappableKinds.has(last.kind)) {
    cues.push({ type: 'card', kind: last.kind, item: last, nodeId: last.nodeId != null ? last.nodeId : null, label: '站卡 · ' + last.kind });
  }
  for (const c of model.endCues) {
    let on = false;
    try { on = !!evalWxml(c.expr, data, model.plim); } catch (e) { throw new Error('WXML 第 ' + c.line + ' 行表达式求值失败:' + e.message); }
    if (on) cues.push({ type: 'storyDone', label: c.label, line: c.line });
  }
  // 流内别名:看得见的那几段(plim.head(chapterParas, paraLimit))里有这种卡 → 也能点到 onStoryDone。
  // 与章末行同一个动作,所以章末行已在时不另算一个下一步;章末行不在时它自己就是那个入口。
  const shown = paras.slice(0, data.paraLimit == null ? paras.length : data.paraLimit);
  const aliases = (model.flowDoneKinds || []).filter((f) => shown.some((p) => p && p.kind === f.kind));
  const lineCue = cues.find((c) => c.type === 'storyDone');
  if (aliases.length && lineCue) lineCue.aliases = aliases.map((f) => f.kind);
  else if (aliases.length) cues.push({ type: 'storyDone', label: '流内 · ' + aliases[0].kind + ' → 章末同一动作', line: aliases[0].line, alias: true });
  return cues;
}

// ------------------------------------------------------------------ 页面装载

function installGlobals() {
  const store = new Map();
  global.getApp = () => ({ globalData: {}, getUserID: () => 1, sendRequest: () => {} });
  global.wx = {
    getSystemInfoSync: () => ({ windowWidth: 375, windowHeight: 812, statusBarHeight: 20, platform: 'devtools' }),
    getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, statusBarHeight: 20 }),
    getMenuButtonBoundingClientRect: () => ({ top: 20, height: 32, left: 280, width: 87 }),
    getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''),
    setStorageSync: (k, v) => { store.set(k, JSON.stringify(v)); },
    removeStorageSync: (k) => { store.delete(k); },
    getStorageInfoSync: () => ({ keys: Array.from(store.keys()) }),
    showToast: () => {}, hideToast: () => {}, showLoading: () => {}, hideLoading: () => {}, vibrateShort: () => {},
    getSetting: ({ success }) => success && success({ authSetting: {} }),
    nextTick: (fn) => fn(),
    setNavigationBarColor: () => {}, setKeepScreenOn: () => {}, onMemoryWarning: () => {},
    createSelectorQuery: () => { const q = { in: () => q, selectAll: () => q, select: () => q, boundingClientRect: () => q, scrollOffset: () => q, fields: () => q, exec: () => {} }; return q; },
    createInnerAudioContext: () => ({ play() {}, pause() {}, stop() {}, seek() {}, onPlay() {}, onPause() {}, onStop() {}, onEnded() {}, onError() {}, onWaiting() {}, onCanplay() {}, onTimeUpdate() {}, offTimeUpdate() {}, destroy() {} }),
    getBackgroundAudioManager: () => ({ play() {}, pause() {}, stop() {}, onEnded() {}, onError() {}, onStop() {}, onPause() {}, onPlay() {} }),
    request: () => ({ abort() {} }),
    // 玩家在开局定位那一步点「允许」:说明弹窗确认、授权通过、给一个新鲜定位
    showModal: (o) => { if (o && o.success) o.success({ confirm: true, cancel: false }); },
    authorize: (o) => { if (o && o.success) o.success({}); },
    getLocation: (o) => { if (o && o.success) o.success({ latitude: 31.2, longitude: 121.4, accuracy: 10, timestamp: Date.now() }); },
    startLocationUpdate: (o) => { if (o && o.success) o.success({}); }, stopLocationUpdate: () => {}, onLocationChange: () => {}, offLocationChange: () => {},
    openSetting: (o) => { if (o && o.success) o.success({ authSetting: { 'scope.userLocation': true } }); },
  };
  return store;
}

/**
 * 装载 pages/play/index.js,返回它交给 Page() 的配置。
 * jsSource 给了就用改过的源码(负对照:模拟「没有那次修复」),仍以真实路径编译,相对 require 照常解析。
 */
function loadPageConfig(jsSource) {
  let captured = null;
  global.Page = (config) => { captured = config; };
  for (const k of Object.keys(require.cache)) if (k.indexOf(path.join(XCX, 'pages/play')) === 0) delete require.cache[k];
  if (jsSource == null) {
    require(PLAY);
  } else {
    const m = new Module(PLAY, module);
    m.filename = PLAY;
    m.paths = Module._nodeModulePaths(path.dirname(PLAY));
    m._compile(jsSource, PLAY);
  }
  if (!captured) throw new Error('pages/play/index.js 没有调用 Page()');
  return captured;
}

function setAtPath(target, rawPath, value) {
  const parts = rawPath.replace(/\[(\d+)\]/g, '.$1').split('.');
  let cur = target;
  for (let i = 0; i < parts.length - 1; i += 1) { if (cur[parts[i]] == null) cur[parts[i]] = {}; cur = cur[parts[i]]; }
  cur[parts[parts.length - 1]] = value;
}

// ------------------------------------------------------------------ 点站卡 / 交答案

/** 当前打开的是哪一站:玩法面板 / 老任务页 / 到站半屏 */
function openedStation(page) {
  const ap = page.data.advancedPlay || {};
  if (ap.show && ap.node) return Number(ap.node.nodeId);
  if (page.data.screen === 'gamePlay' && page.data.game && page.data.game.nodeId != null) return Number(page.data.game.nodeId);
  if (page.data.sheet && page.data.sheet.show && page.data.sheet.node) return Number(page.data.sheet.node.nodeId);
  return null;
}

function resetOpen(page) {
  page.arrivals.length = 0;
  page.setData({ advancedPlay: { show: false, node: null }, playKit: { show: false, kit: null }, 'sheet.show': false, screen: '', 'kitStart.show': false });
  page._advancedReadyNodeId = null;
  page._playKitNodeId = null;
}

/** 点故事流站卡:按 WXML 这张卡绑的方法与 data-* 真调;弹了开始卡就再点开始卡上的「开始」(play-stage.wxml confirmKitStart) */
async function tapStationCard(page, model, cue, o) {
  resetOpen(page);
  const tap = model.cardTaps[cue.kind];
  if (!tap || typeof page[tap.handler] !== 'function') return null;
  const dataset = {};
  for (const [k, v] of Object.entries(tap.dataset)) {
    const m = /^\{\{(.*)\}\}$/.exec(v);
    dataset[k] = m ? new Function('item', 'return (' + m[1] + ');')(cue.item) : v;   // eslint-disable-line no-new-func
  }
  await page[tap.handler]({ currentTarget: { dataset }, target: { dataset } });
  if (o.flush) await o.flush();
  if (page.data.kitStart && page.data.kitStart.show) {
    page.setData({ lkMo: { on: false, out: false } });
    page.confirmKitStart();
    if (o.flush) await o.flush();
  }
  return openedStation(page);
}

/** 半屏上的「开始任务」(index.wxml:data-origin="sheet" bindtap="openKitStart");半屏没有玩法时就是半屏这一站本身 */
async function tapSheetStart(page, o) {
  const node = page.data.sheet && page.data.sheet.node;
  if (!node) return null;
  const arrivalsBefore = page.arrivals.length;
  // 有玩法:横卡 / 「开始任务」(openKitStart origin=sheet);没有(线性路线的 mode 1 节点服务端不下发 hasGame):「开始 / 我已到达」(onSheetGoTap)
  if (node.hasGame) await page.openKitStart({ currentTarget: { dataset: { origin: 'sheet' } } });
  else await page.onSheetGoTap();
  if (o.flush) await o.flush();
  const ap = page.data.advancedPlay || {};
  if (ap.show && ap.node) return Number(ap.node.nodeId);
  if (page.arrivals.length > arrivalsBefore) return page.arrivals[page.arrivals.length - 1];   // 到站请求发出 = 进了这一站(服务端收尾)
  return null;
}

/** 这一站能交「错答案」的玩法段(按页面 KIT_PRIORITY 选它会显示的那一段):选择题 / 排序 / 连线 / 分类 */
function answerPlan(gameplay) {
  if (!gameplay) return null;
  const K = require(path.join(XCX, 'pages/play/utils/playkit-view.js'));
  const segment = K.KIT_PRIORITY.find((k) => gameplay[k] && gameplay[k].enabled !== false);
  const g = segment && gameplay[segment];
  if (!g) return null;
  const type = K.TYPE_OF[segment];
  const plan = (right, wrong) => (wrong ? { segment, type, right: { action: 'submit', detail: right }, wrong: { action: 'submit', detail: wrong } } : null);
  if (segment === 'qa' && (!g.mode || g.mode === 'PICK') && Array.isArray(g.options)) {
    const ok = g.options.filter((x) => x.correct).map((x) => x.id);
    const bad = g.options.find((x) => !x.correct);
    if (!ok.length || !bad) return null;
    return g.multi ? plan({ optionIds: ok }, { optionIds: [bad.id] }) : plan({ optionId: ok[0] }, { optionId: bad.id });
  }
  if (segment === 'sort' && Array.isArray(g.answerOrder) && g.answerOrder.length > 1) {
    return plan({ order: g.answerOrder.slice() }, { order: g.answerOrder.slice().reverse() });
  }
  if (segment === 'match' && Array.isArray(g.pairs) && g.pairs.length > 1) {
    const rights = g.pairs.map((p) => p[1]);
    return plan({ pairs: g.pairs.map((p) => p.slice()) }, { pairs: g.pairs.map((p, i) => [p[0], rights[(i + 1) % rights.length]]) });
  }
  if (segment === 'classify' && g.answer && Array.isArray(g.bins) && g.bins.length > 1) {
    const first = Object.keys(g.answer)[0];
    const other = g.bins.find((b) => b.id !== g.answer[first]);
    return plan(Object.assign({}, { placement: Object.assign({}, g.answer) }), { placement: Object.assign({}, g.answer, { [first]: other.id }) });
  }
  if (segment === 'qa' && g.mode === 'TYPE' && typedAnswers(g).length) return plan({ input: typedAnswers(g)[0] }, { input: '走查错答' });
  if (segment === 'hangman' && g.answer) return plan({ input: String(g.answer) }, { input: Array.from(String(g.answer)).reverse().join('') === g.answer ? '走查错答' : Array.from(String(g.answer)).reverse().join('') });
  if (segment === 'estimate') {
    const far = [g.min, g.max].find((v) => Math.abs(v - g.answer) > (g.tolerance || 0));
    return far == null ? null : plan({ guess: g.answer }, { guess: far });
  }
  if (segment === 'compare' && Array.isArray(g.answer)) {
    const other = [].concat((g.left || {}).items || [], (g.right || {}).items || []).find((x) => !g.answer.includes(x.id));
    return other ? plan({ marked: g.answer.slice() }, { marked: [other.id] }) : null;
  }
  if (segment === 'mixer' && Array.isArray(g.tracks)) {
    const other = g.tracks.find((t) => t.id !== g.answer);
    return other ? plan({ trackId: g.answer, unmuted: [g.answer] }, { trackId: other.id, unmuted: [other.id] }) : null;
  }
  return null;
}

/** 填空题交作者写的整串答案(后端 AnswerPolicy.answerTextCandidates 认它;各个别名由后端走查判) */
function typedAnswers(qa) { return [String(qa.answerText || '').trim()].filter(Boolean); }

/** 假服务端判题(网络边界;真判题由后端走查 RoutePlaythroughHarnessTest 用生产 AdvancedActionJudgement 证明同一份答案) */
function fakeServerJudge(node, name, payload) {
  const g = (node && node.gameplay) || {};
  const p = payload || {};
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (name === 'SUBMIT_QA' && g.qa && g.qa.mode === 'TYPE') return typedAnswers(g.qa).includes(p.input);
  if (name === 'SUBMIT_HANGMAN' && g.hangman) return p.input === String(g.hangman.answer);
  if (name === 'SUBMIT_ESTIMATE' && g.estimate) return Math.abs(p.value - g.estimate.answer) <= (g.estimate.tolerance || 0);
  if (name === 'SUBMIT_COMPARE' && g.compare) return same((p.marked || []).slice().sort(), g.compare.answer.slice().sort());
  if (name === 'SUBMIT_MIXER' && g.mixer) return p.trackId === g.mixer.answer && (p.unmuted || []).includes(g.mixer.answer);
  if (name === 'SUBMIT_QA' && g.qa) {
    const ok = g.qa.options.filter((x) => x.correct).map((x) => x.id).sort();
    if (p.optionIds) return same(p.optionIds.slice().sort(), ok);
    return ok.length === 1 && p.optionId === ok[0];
  }
  if (name === 'SUBMIT_SORT' && g.sort) return same(p.order, g.sort.answerOrder);
  if (name === 'SUBMIT_MATCH' && g.match) return same((p.pairs || []).map((x) => x.join('|')).sort(), g.match.pairs.map((x) => x.join('|')).sort());
  if (name === 'SUBMIT_CLASSIFY' && g.classify) return Object.keys(g.classify.answer).every((k) => (p.placement || {})[k] === g.classify.answer[k]);
  return null;   // 不认识的动作:不算判过也不算判错
}

/** 玩家在玩法里交一次:会话视图里的 kit(sessionId / version / 类型)→ 页面真的 onPlayKitAction(index.wxml bind:kitaction) */
async function submitKit(page, node, plan, answer, o) {
  const sessionId = 'adv-' + node.id;
  page._fakeGame.data.state = { sessionId, version: page._advVersion, nodeId: node.id };
  page.setData({ playKit: { show: false, kit: { type: plan.type, sessionId, version: page._advVersion, nodeId: node.id, present: 'inline', passed: false }, readyForBase: false } });
  const before = page.serverLog.length;
  page.onPlayKitAction({ detail: { type: plan.type, action: answer.action, detail: JSON.parse(JSON.stringify(answer.detail)) } });
  if (o.flush) await o.flush();
  const sent = page.serverLog[before];
  if (!sent) return { sent: false, why: '页面没有发出 ' + plan.type + ':' + answer.action };
  if (sent.nodeId !== node.id) return { sent: false, why: '发到了站 ' + sent.nodeId };
  return { sent: true, name: sent.name, payload: sent.payload, verdict: sent.verdict };
}

/** 生产游玩顺序(与后端 RoutePlayOrder 同一口径:章 sort → 站 sort → id;后端那条测试已证明它就是引擎顺序) */
function playOrder(route) {
  const rank = new Map(route.chapters.slice().sort((a, b) => (a.sortId - b.sortId) || (a.id - b.id)).map((c, i) => [c.id, i]));
  return route.nodes.slice().sort((a, b) => ((rank.has(a.chapterId) ? rank.get(a.chapterId) : -1) - (rank.has(b.chapterId) ? rank.get(b.chapterId) : -1))
    || ((a.sortId == null ? -Infinity : a.sortId) - (b.sortId == null ? -Infinity : b.sortId)) || (a.id - b.id));
}

function makePage(config, route) {
  const page = Object.assign({}, config);
  page.data = JSON.parse(JSON.stringify(config.data));
  Object.assign(page.data, { mode: 1, topicId: route.topicId, carol: route.kind === 'carol', reducedMotion: true, lookOn: false, isPreview: false, isMock: false });
  page.setData = function setData(patch, cb) { Object.keys(patch || {}).forEach((k) => setAtPath(page.data, k, patch[k])); if (cb) cb.call(page); };
  // #advancedGame:页面交答案的出口(真组件里是 POST /api/play/advanced/action)。这里是网络边界:
  // 收下页面翻译好的动作名 + 载荷,交给 fakeServerJudge 判;判过就像真组件一样抛 ready(页面 onAdvancedReady)。
  page.serverLog = [];
  page._advVersion = 1;
  const game = { data: { state: null, acting: false, unknown: false } };
  game.action = (name, payload) => {
    const node = page._walkNodes.get(Number((page.data.advancedPlay.node || {}).nodeId));
    const verdict = fakeServerJudge(node, name, payload);
    page.serverLog.push({ nodeId: node && node.id, name, payload, verdict });
    page._advVersion += 1;
    if (game.data.state) game.data.state = Object.assign({}, game.data.state, { version: page._advVersion });
    if (verdict === true) setTimeout(() => page.onAdvancedReady({ detail: { nodeId: page.data.advancedPlay.node.nodeId } }), 0);
    return Promise.resolve(true);
  };
  page._fakeGame = game;
  page.selectComponent = (sel) => (sel === '#advancedGame' ? game : null);
  page.refreshRouteState = () => Promise.resolve(true);   // 网络:答题不改线性局,权威版本不变
  page.createSelectorQuery = () => global.wx.createSelectorQuery();
  page.createIntersectionObserver = () => ({ relativeToViewport: function () { return this; }, relativeTo: function () { return this; }, observe() {}, disconnect() {} });
  page.measureChapter = () => {};
  page._runSessionScope = () => ({ memberId: '7', activityId: '', topicId: String(route.topicId), routeSessionId: 'walk-' + route.topicId });
  page._isPlayAccountCurrent = () => true;
  page._boundPlayOwner = () => 'walk';
  page._playOwner = 'walk';
  page._sessionKey = () => 'walk-' + route.topicId;
  page._startStoryDust = () => {}; page._stopStoryDust = () => {};
  page._startThemeBgm = () => {};
  page.playChapterAudio = () => {}; page.playChapterVideo = () => false;
  page._refreshNavRim = () => {}; page._measureDeal = () => {};
  page.diegetic = () => {};
  page.sheets = [];
  // 到站半屏:记下打开了哪一站,并像真 openSheet 一样把它放进 sheet(半屏上的「开始任务」读 sheet.node)
  // 到站半屏:记下打开了哪一站,再交给真的 openSheet(它把节点整理成半屏用的样子:hasGame = hasTemplate 等)
  page.openSheet = function openSheet(node) { page.sheets.push(node); return config.openSheet.apply(page, arguments); };
  page.finishes = 0;
  page.openFinish = () => { page.finishes += 1; };
  page.arrivals = [];
  page.arrive = (nodeId) => { page.arrivals.push(Number(nodeId)); };   // 网络边界:POST /api/play/arrive
  require(path.join(XCX, 'pages/play/utils/play-boot.js')).boot(page);   // 真页 onLoad 装的分页(paraLimit)包装
  return page;
}

function apiChapters(route) {
  return route.chapters.map((c) => ({ chapterId: c.id, name: c.name, description: '', blocks: c.blocks, sortId: c.sortId }));
}

function apiNodes(route, ordered, doneIds) {
  return ordered.map((n, i) => ({
    nodeId: n.id, chapterId: n.chapterId, sortId: i + 1, name: n.name || ('第 ' + (i + 1) + ' 站'),
    latitude: n.lat, longitude: n.lng, hookText: n.hookText || '', done: doneIds.has(n.id),
    advancedConfigJson: n.gameplay ? JSON.stringify(n.gameplay) : null,
  }));
}

/** 服务端线性局投影:当前站 = 游玩顺序第一个没完成的站 */
function routeState(ordered, doneIds) {
  const next = ordered.find((n) => !doneIds.has(n.id));
  const nodeStates = {};
  ordered.forEach((n) => { nodeStates[String(n.id)] = doneIds.has(n.id) ? 'COMPLETED' : (next && n.id === next.id ? 'PLAYABLE' : 'DISCOVERED_LOCKED'); });
  return { routeMode: 'LINEAR', status: next ? 'ACTIVE' : 'COMPLETED', sessionId: 'walk', version: 1,
    currentNodeId: next ? next.id : null, recommendedNodeId: next ? next.id : null, nodeStates, thoughts: [], opening: null };
}

/** 玩家把这一章往下读到底:用页面自己的滚动分页(pages/play/utils/play-boot.js onScroll)一屏屏放出后面的段 */
function readToEnd(page) {
  const playBoot = require(path.join(XCX, 'pages/play/utils/play-boot.js'));
  for (let i = 0; i < 200 && page.data.paraLimit < (page.data.chapterParas || []).length; i += 1) {
    playBoot.onScroll(page, { detail: { scrollHeight: 100000, scrollTop: 99500 } });
  }
}

/** 一次「重拉」:服务端节点 / 局状态换新,页面 rebuild(选当前章),故事流重铺,玩家读到章末 */
function reload(page, route, ordered, doneIds) {
  page._routeState = routeState(ordered, doneIds);
  page.data.nodes = apiNodes(route, ordered, doneIds).map((n, i) => page.normNode(n, i, 1));
  page.rebuild();
  page.openChapterFull();
  readToEnd(page);
}

/**
 * 走一条路线。branchPick:分支站选哪个终点不影响小程序故事流(选择在玩法里),只影响结局章;这里按结局章逐个走。
 * 返回 { steps:[{chapterId, done, cues}], violations:[…], endingsShown:[…] }
 */
async function walkRoute(config, model, routeIn, opts) {
  const o = opts || {};
  // withCoords:夹具里城市站没有坐标(快照不含),给每站补一个假坐标再走一遍,覆盖只在有坐标时才出现的入口(r17 L06「去起点」卡等)
  const route = o.withCoords ? Object.assign({}, routeIn, { nodes: routeIn.nodes.map((n, i) => Object.assign({}, n, { lat: n.lat || 31.2 + i * 0.001, lng: n.lng || 121.4 })) }) : routeIn;
  const ordered = playOrder(route);
  const page = makePage(config, route);
  page._walkNodes = new Map(route.nodes.map((n) => [Number(n.id), n]));
  page.data.chapterCards = page.buildChapterCards({ chapters: apiChapters(route) }, {});
  const firstCard = page.data.chapterCards.find((c) => c.blocks && c.blocks.some((b) => b && b.type === 'node')) || page.data.chapterCards[0];
  page.data.chapter = page._chapterFromCard(page.data.chapterCards[0] || firstCard);
  const doneIds = new Set();
  // 玩家站在当前这一站:有真坐标的路线,开局定位闸要量到起点的距离(固定的假定位会一直「还没到起点 · 重新定位」)
  global.wx.getLocation = (q) => {
    const here = ordered.find((n) => !doneIds.has(n.id) && n.lat && n.lng) || { lat: 31.2, lng: 121.4 };
    if (q && q.success) q.success({ latitude: Number(here.lat), longitude: Number(here.lng), accuracy: 10, timestamp: Date.now() });
  };
  const out = { steps: [], violations: [], chapterEnds: 0, stationCards: 0, sheetHandoffs: 0, chapterTurns: 0, wrongRetries: 0, noWrongAnswer: 0, answerKinds: {}, flowAliases: 0 };
  const where = () => route.topicId + ' ' + route.subtitle + ' · 第 ' + ((page.data.chapterCards || []).findIndex((c) => String(c.id) === String((page.data.chapter || {}).id)) + 1) + ' 章 · 已完成 ' + doneIds.size + '/' + ordered.length + ' 站';
  reload(page, route, ordered, doneIds);
  for (let guard = 0; guard < 400; guard += 1) {
    if (doneIds.size === ordered.length) break;
    const cues = cuesOf(page.data, model);
    out.steps.push({ chapterId: (page.data.chapter || {}).id, done: doneIds.size, cues: cues.map((c) => c.label) });
    if (cues.some((c) => c.alias || (c.aliases && c.aliases.length))) out.flowAliases += 1;
    if (cues.length !== 1) {
      out.violations.push(where() + ':' + (cues.length ? '同时有 ' + cues.length + ' 个下一步(' + cues.map((c) => c.label).join(' / ') + ')' : '章末没有任何下一步入口(死路)'));
      if (!cues.length) break;
    }
    const cue = cues[0];
    const expected = ordered.find((n) => !doneIds.has(n.id));
    let stationId = null;
    if (cue.type === 'card') {
      // 点站卡:按 WXML 里这张卡绑的方法和 data-* 真调(故事流站卡 = openKitStart,origin=story)
      stationId = await tapStationCard(page, model, cue, o);
      out.stationCards += 1;
    } else {
      // 点章末一行:onStoryDone → continueChapterStory(换章 / 打开下一站半屏 / 结局收尾)
      const beforeChapter = String((page.data.chapter || {}).id);
      const sheetsBefore = page.sheets.length;
      await page.onStoryDone();
      if (o.flush) await o.flush();
      if (page.sheets.length > sheetsBefore) {
        // 半屏打开了:再点半屏上的「开始任务」(WXML 绑 openKitStart,origin=sheet)
        stationId = await tapSheetStart(page, o);
        out.sheetHandoffs += 1;
      } else if (String((page.data.chapter || {}).id) !== beforeChapter) {
        out.chapterTurns += 1;
        readToEnd(page);
        continue;   // 换章:新一章已在回调里铺好,回到循环再数入口
      } else {
        out.violations.push(where() + ':点了「' + cue.label + '」什么也没发生(死路)');
        break;
      }
      out.chapterEnds += 1;
    }
    if (stationId == null || !expected || stationId !== expected.id) {
      out.violations.push(where() + ':点了「' + cue.label + '」' + (stationId == null ? '没有打开任何一站' : '打开的是站 ' + stationId) + ',但服务端的下一站是 ' + (expected && expected.id));
      break;
    }
    // 先交一个真的错答案(页面 onPlayKitAction → _submitPlayKitAction → #advancedGame.action → 服务端判错),
    // 页面必须留在这一站可重答;服务端局状态不变,重拉后入口必须还是同一个
    const plan = answerPlan(expected.gameplay);
    if (plan && page.data.advancedPlay && page.data.advancedPlay.show) {
      const wrong = await submitKit(page, expected, plan, plan.wrong, o);
      if (!wrong.sent) { out.violations.push(where() + ':错答案没有发到服务端(' + wrong.why + ')'); break; }
      if (wrong.verdict !== false) { out.violations.push(where() + ':交了错答案服务端却判过(' + JSON.stringify(wrong.payload) + ')'); break; }
      if (!page.data.advancedPlay.show || page._advancedReadyNodeId === expected.id) { out.violations.push(where() + ':答错之后页面把这一站收掉了(不能重答)'); break; }
      // 服务端局状态不变,重拉:故事流里仍然恰好一个入口,而且还是这一站(玩法开着时是就地展开的那块 kit,否则是原来的站卡 / 章末一行)
      reload(page, route, ordered, doneIds);
      const again = cuesOf(page.data, model);
      const sameStation = again.length === 1 && (again[0].label === cue.label || (again[0].nodeId != null && Number(again[0].nodeId) === expected.id));
      if (!sameStation) {
        out.violations.push(where() + ':答错之后入口变了(' + again.map((c) => c.label).join(' / ') + ')');
        break;
      }
      // 重答:玩法还开着就在原处再交;收起了就从这个入口重新进
      const stillOpen = page.data.advancedPlay.show && Number((page.data.advancedPlay.node || {}).nodeId) === expected.id;
      const back = stillOpen ? expected.id : (again[0].type === 'card' ? await tapStationCard(page, model, again[0], o) : (await page.onStoryDone(), o.flush && await o.flush(), page.sheets.length ? await tapSheetStart(page, o) : null));
      if (back !== expected.id || !page.data.advancedPlay.show) { out.violations.push(where() + ':答错后从原入口回不到这一站(' + back + ')'); break; }
      const right = await submitKit(page, expected, plan, plan.right, o);
      if (!right.sent || right.verdict !== true) { out.violations.push(where() + ':交了对的答案没过(' + (right.why || JSON.stringify(right.payload)) + ')'); break; }
      if (page.data.advancedPlay.show || page._advancedReadyNodeId !== expected.id) { out.violations.push(where() + ':答对之后页面没有收起玩法进收尾'); break; }
      out.wrongRetries += 1;
      out.answerKinds[plan.segment] = (out.answerKinds[plan.segment] || 0) + 1;
    } else {
      out.noWrongAnswer += 1;   // 拍照 / 罗盘 / 分支 / 留言 / 无玩法:没有「错答案」可交(后端走查覆盖跳过与保底)
    }
    // 这一站完成(服务端到站收尾),重拉
    doneIds.add(stationId);
    page.sheets.length = 0;
    reload(page, route, ordered, doneIds);
  }
  out.allDone = !!page.data.allDone;
  if (doneIds.size !== ordered.length) out.violations.push(where() + ':没走完所有站(' + doneIds.size + '/' + ordered.length + ')');
  else if (!out.allDone) out.violations.push(where() + ':所有站都完成了,页面却没进入走完状态(没有通关入口)');
  // 结局章:作为结局播放时章末必须恰好一个「完成」
  out.endingsShown = [];
  for (const c of route.chapters.filter((x) => x.ending)) {
    const endPage = page;
    endPage._afterEndingChapter = null;
    let finished = false;
    endPage._playEndingChapter({ chapterId: c.id, name: c.name, blocks: c.blocks }, () => { finished = true; }, () => true);
    if (endPage._carolCinema && typeof endPage.openChapterFull === 'function' && !endPage.data.chapterFull) endPage.openChapterFull();
    readToEnd(endPage);
    const cues = cuesOf(endPage.data, model);
    if (cues.length !== 1 || cues[0].label !== '完成') {
      out.violations.push(route.topicId + ' ' + route.subtitle + ' · 结局章 ' + c.id + ':' + (cues.length ? '入口是 ' + cues.map((x) => x.label).join(' / ') : '没有「完成」入口'));
      continue;
    }
    await endPage.onStoryDone();
    if (o.flush) await o.flush();
    if (!finished) out.violations.push(route.topicId + ' ' + route.subtitle + ' · 结局章 ' + c.id + ':点「完成」没有进结局卡');
    else out.endingsShown.push(c.id);
  }
  return out;
}

module.exports = { makePage, readToEnd, loadFixture, wxmlModel, cuesOf, installGlobals, loadPageConfig, walkRoute, playOrder, answerPlan, fakeServerJudge, PLAY, WXML };
