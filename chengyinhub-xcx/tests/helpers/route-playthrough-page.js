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
  loop.split('\n').forEach((line) => {
    const m = /wx:(?:el)?if="\{\{item\.kind === '([A-Za-z]+)'\}\}"[^>]*(?:catchtap|bindtap)="([A-Za-z]+)"/.exec(line);
    if (m && m[2] !== 'noop') tappableKinds.add(m[1]);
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
  return { plim, blockingKinds, tappableKinds, endCues, flowDoneKinds };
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
    cues.push({ type: 'card', kind: last.kind, nodeId: last.nodeId != null ? last.nodeId : null, label: '站卡 · ' + last.kind });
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
  page.selectComponent = () => null;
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
  page.openSheet = (node) => { page.sheets.push(node); };
  page.finishes = 0;
  page.openFinish = () => { page.finishes += 1; };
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
  page.data.chapterCards = page.buildChapterCards({ chapters: apiChapters(route) }, {});
  const firstCard = page.data.chapterCards.find((c) => c.blocks && c.blocks.some((b) => b && b.type === 'node')) || page.data.chapterCards[0];
  page.data.chapter = page._chapterFromCard(page.data.chapterCards[0] || firstCard);
  const doneIds = new Set();
  const out = { steps: [], violations: [], chapterEnds: 0, stationCards: 0, sheetHandoffs: 0, chapterTurns: 0, wrongRetries: 0, flowAliases: 0 };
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
      stationId = cue.nodeId != null ? Number(cue.nodeId) : (page.data.nextNode && Number(page.data.nextNode.nodeId));
      out.stationCards += 1;
    } else {
      // 点章末一行:onStoryDone → continueChapterStory(换章 / 打开下一站半屏 / 结局收尾)
      const beforeChapter = String((page.data.chapter || {}).id);
      const sheetsBefore = page.sheets.length;
      await page.onStoryDone();
      if (o.flush) await o.flush();
      if (page.sheets.length > sheetsBefore) {
        stationId = Number(page.sheets[page.sheets.length - 1].nodeId);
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
      out.violations.push(where() + ':下一步指向站 ' + stationId + ',但服务端的下一站是 ' + (expected && expected.id));
      break;
    }
    // 先答错一次:服务端局状态不变,重拉后入口必须还是同一个(重答)
    reload(page, route, ordered, doneIds);
    const again = cuesOf(page.data, model);
    if (again.length !== 1 || again[0].label !== cue.label) {
      out.violations.push(where() + ':答错之后入口变了(' + again.map((c) => c.label).join(' / ') + ')');
      break;
    }
    out.wrongRetries += 1;
    // 再答对:这一站完成,重拉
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

module.exports = { loadFixture, wxmlModel, cuesOf, installGlobals, loadPageConfig, walkRoute, playOrder, PLAY, WXML };
