'use strict';
// 1.06 游玩页开页挂载与圣诞颂歌一次一层,放主包省 pages/play 体积
const PARA_STEP = 16;

function wrapParaLimit(page) {
  const raw = page.setData;
  page.setData = function (patch, cb) {
    if (patch && (patch.chapterGameAnchor || patch.chapterParas)) {
      const paras = patch.chapterParas || page.data.chapterParas || [];
      let lim = patch.chapterParas ? PARA_STEP : (page.data.paraLimit || PARA_STEP);
      const a = String(patch.chapterGameAnchor || '');
      let need = -1;
      if (a.indexOf('chapter-block-') === 0) need = Number(a.slice(14));
      else if (a.indexOf('chapter-game-') === 0) need = paras.findIndex((it) => it && String(it.nodeId) === a.slice(13));
      if (need >= 0) lim = Math.max(lim, need + 15);
      if (patch.chapterParas) lim = Math.max(lim, paras.filter((it) => it && it.in).length + 10);
      if (lim !== page.data.paraLimit) patch = Object.assign({}, patch, { paraLimit: lim });
    }
        if (page.data.bootHold && patch) {
      if (patch.chapterFull === true || patch.showFinish === true || (patch.storyIntro && patch.storyIntro.show) || patch.emptyTip) patch = Object.assign({}, patch, { bootHold: false });
      else if (patch.loading === false && !page._bootHoldT) page._bootHoldT = setTimeout(() => { if (!page._playDisposed && page.data.bootHold) page.setData({ bootHold: false }); }, 3500);
    }
    // r17-L21(c5 P1-3):首屏数据到了,玩法分包最多再等 1.2s;没到就先出正文,玩法组件走占位
    if (patch && patch.loading === false && !page.data.kitReady && !page._kitGraceT) page._kitGraceT = setTimeout(() => { if (!page._playDisposed && !page.data.kitReady) page.setData({ kitGrace: true }); }, 1200);
    const t0 = Date.now();
    const out = raw.call(page, patch, cb);
    if (page._pp) page._pp.record(page, patch, Date.now() - t0);
    return out;
  };
}

function onScroll(page, e) {
  const d = (e && e.detail) || {};
  const all = (page.data.chapterParas || []).length;
  if (page.data.chapterFull && page.data.paraLimit < all && d.scrollHeight && d.scrollHeight - (d.scrollTop || 0) < 2000) {
    page.setData({ paraLimit: page.data.paraLimit + PARA_STEP });
  }
}

function loadKit(page, n) {
  n = n || 0;
  if (page.data.kitReady) return;
  const done = () => { if (!page._playDisposed && !page.data.kitReady) page.setData({ kitReady: true }); };
  if (typeof require.async !== 'function') { setTimeout(done, 0); return; }
  require.async('../../playkit/utils/reading-motion.js').then(done, () => { if (n < 3) setTimeout(() => loadKit(page, n + 1), 800); else { kitFail(page, n); done(); } });
}

// r17-L04:分包重试用尽(之后照样放行 kitReady)先留痕:kit_fail{subpkg_load} + 实时日志;只记录,不改行为
function kitFail(p, n) {
  const d = p.data || {}, runId = String((p._routeState || {}).sessionId || '');
  if (d.isPreview || d.isMock) return;
  try { require('../../../utils/analytics.js').track('kit_fail', { bizType: 'topic', bizId: +d.topicId || null, idempotencyKey: 'kit_fail:' + (runId || d.topicId),
    properties: { topicId: String(d.topicId || ''), runId, kitKey: 'playkit', code: 'subpkg_load', attempt: n } }); require('../../../utils/client-error.js').reportClientError('kit_fail', 'subpkg_load'); } catch (e) {}
}

function loadProbe(page) {
  let env = 'release';
  try { env = wx.getAccountInfoSync().miniProgram.envVersion; } catch (e) { env = 'release'; }
  if (env === 'release' || typeof require.async !== 'function') return;
  require.async('../../playkit/utils/perf-probe.js').then((m) => { if (!page._playDisposed) { page._pp = m; m.attach(page); } }, () => {});
}

/** 画布收的时候要知道这一页是不是正在走（pages/playrun/core/canvas.js going）。拆页和 onUnload 谁先谁后没写明，页面栈也留着看 */
/* 只给真机对照的记录版，不进正式包。getApp().globalData.diceRec = 1 打开；每一步当场存进手机，崩了重进读 wx.getStorageSync('_rec')。
   一行：几毫秒 谁 做了什么。谁 = 页3（第 3 次进的游玩页）、壳3、台3；离开以后还在动的后面带「走了」 */
let turn = 0;
function recorder(g) {
  if (g.recTap) return;
  const ring = [];
  let t0 = 0;
  const line = (who, what) => {
    if (!g.diceRec) return;
    if (!t0) t0 = Date.now();
    ring.push((Date.now() - t0) + ' ' + who + ' ' + what); if (ring.length > 90) ring.shift();
    try { wx.setStorageSync('_rec', ring.join('\n')); } catch (e) { /* 存不下就算了 */ }
  };
  const brief = (d) => Object.keys(d || {}).slice(0, 9).map((k) => { const v = d[k]; return k + (v === null || typeof v === 'number' || typeof v === 'boolean' ? '=' + v : typeof v === 'string' && v.length < 16 ? '=' + v : ''); }).join(' ');
  g.recLine = line;
  /* globalData.noBind = 一段正则：名字对得上的一律不挂动画，'.' 就是全都不挂。拿来对半找是哪一处 */
  g.bindTo = (o, name, sel, ...rest) => {
    const off = g.noBind && new RegExp(g.noBind).test(name + ' ' + sel);
    line(name + turn + (o._playLeft || o._recGone ? ' 走了' : ''), (off ? '不挂 ' : '挂 ') + sel);
    return off ? undefined : o.applyAnimatedStyle(sel, ...rest);
  };
  g.recTap = (o, name) => {
    const n = turn, who = () => name + n + (o._playLeft || o._recGone ? ' 走了' : '');
    [['setData', (d) => '写 ' + brief(d)], ['clearAnimatedStyle', (s) => '摘动画 ' + s]].forEach(([k, say]) => {
      const was = o[k]; if (typeof was !== 'function') return;
      try { o[k] = function (...a) { line(who(), say(a[0])); return was.apply(o, a); }; } catch (e) { line(name + n, '包不住 ' + k); }
    });
  };
}
function mark(page) {
  const g = typeof getApp === 'function' && typeof getCurrentPages === 'function' && (getApp() || {}).globalData;
  if (!g) return;
  g.playPage = page; turn += 1; recorder(g); g.recTap(page, '页'); g.recLine('页' + turn, '进页');
  setTimeout(() => { if (g.playPage === page && !page._playLeft && getCurrentPages().indexOf(page) < 0) g.playPage = null; }, 1000);   // 栈里认不出这一页的基础库：当没这回事，照旧收
}
function left(page) {
  const g = typeof getApp === 'function' && (getApp() || {}).globalData;
  if (g && g.recLine) g.recLine('页', '离开'); page._playLeft = true; if (page._skyOff) page._skyOff();
  setTimeout(() => { if (g && g.playPage === page) g.playPage = null; }, 3000);
}

function boot(page) {
  mark(page);
  loadKit(page);
  wrapParaLimit(page);
  loadProbe(page);
}

function noOverlayOpen(page) {
  const d = page.data || {}, on = (x) => !!(x && x.show);
  return !(on(d.chapterGate) || on(d.sheet) || on(d.leavePop) || (d.leavePop && d.leavePop.keep) || on(d.chapterPick) || on(d.mapPopup) || d.sessionToolsOpen || d.themeBackpackOpen
    || on(d.playKit) || on(d.advancedPlay) || on(d.journeyCheck) || on(d.helpPanel) || on(d.charOv) || on(d.heroBox) || on(d.briefGreet) || on(d.storyIntro) || on(d.routeFly)
    || d.carolFilm || d.carolNotice || d.carolWaiting || page._carolPicking || d.pSheet || d.showFinish || on(d.xmasFinale) || on(d.album) || d.storyMap || d.screen === 'gamePlay');
}

function carolMedal(page, node, medalRank, effectContext) {
  if (medalRank) (page._wonMedals = page._wonMedals || []).push({ nodeId: node.nodeId, name: node.medalName || '专属徽章', img: node.medalImg || '', rank: medalRank });
  page._medalCompletionContext = effectContext;
  page.closeMedal();
}

function carolSkipIntro(page, seen, storyResume) {
  if (!page.data.carol || seen || page.data.isPreview) return false;
  storyResume.patch(page._runSessionScope(), { intro: true });
  if (!page._castGate(() => page.openChapterFull())) page.openChapterFull();
  return true;
}

/** 用时「15 分钟 / 2 小时 5 分」 */
// 隔夜再玩:用时含暂停,≥10 小时只写小时、≥1 天写天,不折行
function mins(m) { return m < 60 ? m + ' 分钟' : m >= 1440 ? Math.floor(m / 1440) + ' 天' : m >= 600 ? Math.floor(m / 60) + ' 小时' : Math.floor(m / 60) + ' 小时' + (m % 60 ? ' ' + (m % 60) + ' 分' : ''); }

function leaveAgain(page) { setTimeout(() => { const ps = getCurrentPages(); if (!page._playDisposed && ps[ps.length - 1] === page) wx.navigateBack(); }, 700); }

module.exports = { left, kitFail, leaveAgain, PARA_STEP, mins, boot, onScroll, loadKit, noOverlayOpen, carolMedal, carolSkipIntro };
