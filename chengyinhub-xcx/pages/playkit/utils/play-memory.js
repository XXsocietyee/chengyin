'use strict';
// 内存告警时游玩页让出能重建的东西(sky-wp-d,2026-12-20;BUG-17 挪进 playkit,游玩页 onLoad 用 require.async 装上,不占 pages/play)。
// 官方:wx.onMemoryWarning(developers.weixin.qq.com/miniprogram/dev/api/device/memory/wx.onMemoryWarning.html)
//   安卓回 level:5 = TRIM_MEMORY_RUNNING_MODERATE、10 = RUNNING_LOW、15 = RUNNING_CRITICAL;iOS 不带 level。
//   运行时内存优化 developers.weixin.qq.com/miniprogram/dev/framework/performance/tips/runtime_memory.html:
//   收到告警及时释放图片 / 画布等可重建资源,否则可能被系统回收(小程序被杀)。
// 一个全局监听(install 只注册一次),告警时找到页面栈里的每个游玩页(含被结算 / 战报盖住的)逐个让:
//   都做:平面图离屏画布 + 解出的底图(_flatImgObj,雷达下次重画时再建)、出发页烘好的天空 dataURL(没在屏上时)、
//         预取到本地的飞越底图路径引用;
//   被盖住的游玩页:正文图全卸(_imgSleep(true),onShow 已有 _imgSleep(false) 装回);
//   在屏上的游玩页、level ≥ 10 或 iOS:前几章(chapterPrior)的远图卸下(走 _imgFar 校验路径,不留空位),滚回去再装。
// 只调用页面上已有的方法 / 字段,不改正文、玩法、动画的代码(那三块归 sky-wp-a/b/c)。

const scale = require('../../../utils/canvas-scale.js');

const ROUTE = 'pages/play/index';
let installed = false;
let handler = null;

function freeCanvas(page) {
  const r = page._flatImgObj;
  if (r) {
    try { if (r.img) r.img.src = ''; } catch (e) { /* 已释放 */ }
    try { if (r.cv) { r.cv.width = 0; r.cv.height = 0; } } catch (e) { /* 已释放 */ }
    page._flatImgObj = null;
    page._radarKey = '';   // 雷达下次按时重画(会重建平面图)
  }
  page._flyLocal = '';     // 预取的本地底图:只丢引用,飞越再要时走网络地址
}

function priorImagesFar(page) {
  if (typeof page._imgFar !== 'function') return 0;
  const prior = (page.data && page.data.chapterPrior) || [];
  let n = 0;
  prior.forEach((c, ci) => (c && c.items || []).forEach((it, i) => {
    if (!page.data.carol && it && it.pic && (page._picAll || []).some(c => !c._gone && c._near && c._id === it.pic.id)) return;
    if (it && it.kind === 'image' && it.url && !it.far) { page._imgFar({ p: 'chapterPrior[' + ci + '].items[' + i + ']', u: it.url, far: 1, h: it.h || 0 }); n++; }
  }));
  return n;
}

// 已交给题目的下载仍要走完。只在没有题目时清预取，只有明确的严重告警停动画。
function quiet(page, level) {
  const critical = level >= 15;
  if (!page._quizNow && page._quizQuit) page._quizQuit();
  if (critical && page._airRest) page._airRest(true);
  const child = (c, sel) => c && c.selectComponent && c.selectComponent(sel);
  const stage = page._diceStage || child(page, '#diceStage');
  const shell = child(stage, '#q-shell') || child(page, '#qShell');
  [child(stage, '#pet'), child(shell, '.qs__pet')].forEach(pet => {
    if (pet && pet.restMemory) pet.restMemory(critical);
  });
}

/** 对一个游玩页执行释放;返回做了什么(给测试 / 诊断) */
function relieve(page, level, top) {
  const did = [];
  if (!page || page._playDisposed) return did;
  freeCanvas(page); did.push('canvas');
  if (page.data && !page.data.carol) quiet(page, level);
  const si = page.data && page.data.storyIntro;
  if (si && si.bg && !si.show) { page.setData({ 'storyIntro.bg': '' }); did.push('introBg'); }
  if (!top) { if (typeof page._imgSleep === 'function') { page._imgSleep(true); did.push('sleep'); } return did; }
  if (level === undefined || level >= 10) { const n = priorImagesFar(page); if (n) did.push('prior:' + n); }
  return did;
}

function onWarn(res) {
  const level = res && typeof res.level === 'number' ? res.level : undefined;
  let pages = [];
  try { pages = getCurrentPages(); } catch (e) { pages = []; }
  const top = pages[pages.length - 1];
  let hit = 0;
  scale.tight();
  pages.forEach((p) => { if (p && p.route === ROUTE) { relieve(p, level, p === top); hit++; } });
  try { const g = getApp().globalData; g.memWarn = { n: ((g.memWarn && g.memWarn.n) || 0) + 1, level: level == null ? -1 : level, at: Date.now(), plays: hit }; } catch (e) { /* 诊断用 */ }
  if (hit) console.info('[play-memory] 内存告警:游玩页已让出可重建资源');
}

/** 注册一次全局监听(游玩页 index.js 加载时调;重复调用无副作用) */
function install(w) {
  const api = w || (typeof wx !== 'undefined' ? wx : null);
  if (installed || !api || typeof api.onMemoryWarning !== 'function') return false;
  handler = onWarn; api.onMemoryWarning(handler); installed = true;
  return true;
}

/** 测试用:摘掉监听 */
function _reset(w) {
  const api = w || (typeof wx !== 'undefined' ? wx : null);
  if (installed && api && typeof api.offMemoryWarning === 'function' && handler) api.offMemoryWarning(handler);
  installed = false; handler = null;
}

module.exports = { install, relieve, onWarn, _reset };
