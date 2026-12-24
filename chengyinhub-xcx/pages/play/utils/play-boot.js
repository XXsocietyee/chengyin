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

/** 页面走了：天上漂浮物的钟停掉 */
function left(page) {
  page._playLeft = true; if (page._skyOff) page._skyOff();
}

/* 只给真机分步对照，不进正式包。globalData.diceOff 写一个名字，或用逗号连几个；空着就是原样。offHit 记真的拦下几次
   start 回来那一拍的（改在 index.wxml 的 diag.*）：guard 返回守卫那几个原生容器 | scroll 列表照样许滚 | still 星点和打闪不停钟 | kit 旧面板组件不拆 | cover 故事整层不换样子 | seat 空位不藏
   loc 定位确认 | card 罗盘卡退场 | fade 正文整片褪掉 | lines 只不藏会动的那几行 | dim 只不把整片调成透明 | air 星点和雾（进页前设） | entry 进场画布 | kid 答题区画布 | pets 题旁宠物 | canvas 上面三块画布都不挂 */
function steps(page) {
  const g = (getApp() || {}).globalData; if (!g) return;
  const off = (k) => String(g.diceOff || '').split(',').indexOf(k) >= 0, hit = (k) => { const h = g.offHit = g.offHit || {}; h[k] = (h[k] || 0) + 1; };
  const over = (name, f) => { const was = page[name]; if (typeof was !== 'function' || was._step) return; page[name] = function () { return f(was.bind(page), arguments); }; page[name]._step = true; };
  const quiz = () => page._going || page._quizNow || (page.data.advancedPlay || {}).show, bare = () => off('canvas') || off('kid');
  const wrap = () => {
    if (page._playLeft || page._playDisposed) { clearInterval(t); return; }
    const s = String(g.diceOff || ''), mine = ['guard', 'scroll', 'still', 'kit', 'cover', 'seat'].filter(off);
    if (page._diagS !== s) { page._diagS = s; page.setData({ diag: mine.reduce((o, k) => Object.assign(o, { [k]: true }), {}) }); }
    over('_quizOpen', (was, a) => { ['guard', 'scroll', 'still', 'kit', 'cover', 'seat'].filter((k) => (page.data.diag || {})[k]).forEach(hit); return was(...a); });
    over('_startAsk', (was, a) => { if (!off('loc')) return was(...a); hit('loc'); return false; });
    over('_goRun', (was, a) => {
      const x = a[0], n = (page.data.nodes || []).find((v) => String(v.nodeId) === x.id);
      if (!off('loc') || x.ran || !n) return was(...a);
      hit('loc'); x.ran = true; page._quizGo(n);
    });
    over('_quizVeil', (was, a) => {
      const q = a[0]; if (q.veil) return;
      if (off('fade')) { q.veil = true; hit('fade'); return; }
      if (off('lines')) { q.veil = true; hit('lines'); page.setData({ 'quiz.veil': true, 'quiz.ms': 300 }); return; }
      if (off('dim')) { q.veil = true; hit('dim'); if (q.lo != null) page.setData({ 'quiz.lo': q.lo, 'quiz.hi': q.hi }); return; }
      return was(...a);
    });
    over('_diceSet', (was, a) => {
      const p = Object.assign({}, a[0]);
      if (off('air') && p.air) { delete p.air; hit('air'); }
      if (off('card') && quiz()) { let n = 0; ['next', 'soft', 'seatH', 'edge'].forEach((k) => { if (k in p) { delete p[k]; n += 1; } }); if (n) hit('card'); }
      return was(p, ...Array.prototype.slice.call(a, 1));
    });
    over('_quizBack', (was, a) => (bare() && a[0] === true ? undefined : was(...a)));   // 没画布不算没开出来，不许自己退回故事
    over('_quizWatch', (was, a) => { if (!bare()) return was(...a); const q = a[0]; setTimeout(() => { if (page._quizNow === q) page._quizUp(q); }, 700); });
  };
  const t = setInterval(wrap, 100); wrap();
}

function boot(page) {
  steps(page);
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
