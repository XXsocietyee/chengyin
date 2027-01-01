'use strict';
// 1.06 游玩页开页挂载与圣诞颂歌一次一层,放主包省 pages/play 体积
const PARA_STEP = 16;

function readable(d) {
  return !d.carol && d.chapterFull && !d.loading && !d.bootHold && (d.kitReady || d.kitGrace) &&
    (!d.order || d.order === 'read') && !d.chWait && !d.enterIn?.on && !d.storyIntro?.show &&
    !d.routeFly?.show && !d.chapterGate?.show && !d.dice?.veil;
}
const visibleLine = p => p.kind === 'text' && p.in && p.text;

// read 提交后票夹盖图可能还在，正文也可能尚未进入视口。无文字章节以画面为准。
function afterRead(page) {
  const book = page._bookAfterRead, d = page.data;
  if (!book?.painted) return;
  if (page._playDisposed || page._playLeft || !d.dice.on || book.epoch !== page._playLoadEpoch ||
      book.session !== page._routeState?.sessionId || !page._isPlayAccountCurrent()) {
    page._bookAfterRead = null;
    return;
  }
  if (!readable(d) || !d.chapterParas?.length ||
      (!d.chapterParas.some(visibleLine) && d.chapterParas.some(p => p.kind === 'text' && p.text))) return;
  page._bookAfterRead = null;
  page._probeCasebook(book);
}

function wrapParaLimit(page) {
  const raw = page.setData;
  let fontFrame = 0;
  page.setData = function (patch, cb) {
    if (patch && (patch.chapterGameAnchor || patch.chapterParas)) {
      if (page._chapterFont && patch.chapterFull && patch.chapterParas?.length && page.data.dice.on && !page.data.carol) {
        patch = { ...patch, pfCls: page._chapterFont((patch.chapter || page.data.chapter).id) };
      }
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
    // 正文、出发页和断网重试都不依赖玩法包。掷骰的空底不算正文，保留原进场顺序。
    if (patch && !page.data.kitReady && !page.data.kitGrace && !page.data.carol && !patch.carol &&
        (patch.chapterFull && patch.chapterParas && patch.chapterParas.length || patch.storyIntro && patch.storyIntro.show || patch.nodeFailure)) {
      patch = Object.assign({}, patch, { kitGrace: true });
    }
    // r17-L21(c5 P1-3):首屏数据到了,玩法分包最多再等 1.2s;没到就先出正文,玩法组件走占位
    if (patch && patch.loading === false && !page.data.kitReady && !page._kitGraceT) page._kitGraceT = setTimeout(() => { if (!page._playDisposed && !page.data.kitReady) page.setData({ kitGrace: true }); }, 1200);
    const t0 = Date.now(), bar = page._diceLook && patch && ['routeNotice', 'timeBanner', 'netOff', 'routeCopy', 'navMap'].some((k) => k in patch && !patch[k] !== !page.data[k]);   // 掷骰：提示条、小地图来了、走了，正文上沿跟着让
    // 开局、续玩由总控按服务端状态决定。等对应画面真正交付再放行手写字。
    const wake = page._fontFrame;
    const frame = (wake || page._mapAfterRead || page._bookAfterRead?.painted) && patch && Object.keys(patch).some(k => /^(chapter|order|chWait|chEnter|enterIn|storyIntro|routeFly|dice|loading|bootHold|kit)/.test(k)) && ++fontFrame;
    const chapter = page.data.chapter?.id, done = page.data.doneCount;
    const out = raw.call(page, patch, frame ? function () {
      if (cb) cb.call(page);
      if (frame !== fontFrame) return;
      if (page._bookAfterRead?.painted) afterRead(page);
      if (wake && wake === page._fontFrame) wake();
      // 不让开场底和首行争线程。读到正文、舞台接回后，仍给换章保留断网时的备用底。
      const id = page._mapAfterRead, d = page.data;
      if (id && d.order === 'read' && d.chapterFull && !d.chWait && !d.enterIn?.on && d.dice.scene !== 'boot') {
        page._mapAfterRead = null;
        const pending = () => !page._playLeft && !page._playDisposed && page._flyFor === id && !page._flyTold;
        if (pending()) page._flyLate = setTimeout(() => {
          if (pending()) { page._flyWhy = 'manifest slow'; page._flyDraw(); }
        }, 2000);
      }
    } : cb);
    page._qPatch?.(patch, chapter, done);
    position(page, patch, chapter !== page.data.chapter?.id || done !== page.data.doneCount);
    if (bar && page._diceLook) page._diceLook.view();
    if (page._pp) page._pp.record(page, patch, Date.now() - t0);
    return out;
  };
}

// WebView 在锁住、解锁、重铺时都可能把 scrollTop 写回 0。多层遮盖共用最外层的读点。
function position(p, patch = {}, moved) {
  const d = p.data;
  if (d.sky || p._playLeft || p._playDisposed) return;
  const a = p._readPoint, id = d.chapter?.id, run = p._routeState?.sessionId;
  const held = !!(p._themeHidden || d.dice?.lock || d.dice?.veil || d.diceReview || !noOverlayOpen(p));
  const changed = held !== !!p._readCovered;
  if (changed) p._q332?.('cover', held);
  p._readCovered = held;
  // 进退题由题壳对位。换章、跳转和新进度也有自己的落点。
  if (moved || !d.chapterFull || p._quizNow || p._quizPlace || d.quiz?.returning || (d.playKit?.quiz && d.playKit.show) || patch.chapterGameAnchor ||
      a && (a.id !== id || a.run !== run || a.done !== d.doneCount || a.touch !== p._storyTouchAt)) {
    if (a) p._qReason?.(a, patch, moved);
    p._readPoint = null;
    return;
  }
  if (!a && !(p._storyTop > 0)) {
    p._qSkip?.(patch, changed, held);
    return;
  }
  const layout = patch.chapterParas || patch.chapterPrior || 'netOff' in patch || 'runState' in patch || 'routeCopy' in patch;
  if (held ? !changed : !layout && !(changed && a)) return;
  const mark = p._readPoint = { id, run, done: d.doneCount, touch: p._storyTouchAt, top: a ? a.top : p._storyTop };
  p._q332?.('mark', held, a?.top);
  clearTimeout(p._readTimer);
  if (held) return;
  // 第一次测量可能早于原生归零。复量只补偏差，手碰过正文就让开。
  const valid = () => p._readPoint === mark && !p._storyTouching && p._storyTouchAt === mark.touch && p._routeState?.sessionId === run;
  function check(n) {
    if (p._readPoint !== mark) return;
    if (!valid() || !n) { p._qEnd?.(mark); p._readPoint = null; return; }
    p._readTimer = setTimeout(() => check(n - 1), 90);
    const q = p.createSelectorQuery().select('.chfull__scroll').fields({ node: true, size: true, scrollOffset: true });
    measure(p, q, ([box]) => {
      p._q332?.('measure', box?.scrollTop, box?.height, n);
      if (valid() && box?.height && box.node?.scrollTo && Math.abs(box.scrollTop - mark.top) > 1) {
        p._q332?.('scrollTo', 'restore', mark.top, false);
        box.node.scrollTo({ top: mark.top, animated: false });
      }
    });
  }
  p._readTimer = setTimeout(() => check(4), 16);
}

function onScroll(page, e) {
  const d = (e && e.detail) || {};
  const all = (page.data.chapterParas || []).length;
  if (page.data.chapterFull && page.data.paraLimit < all && d.scrollHeight && d.scrollHeight - (d.scrollTop || 0) < 2000) {
    page.setData({ paraLimit: page.data.paraLimit + PARA_STEP });
  }
}

// 原生队列可能迟迟不回。转发函数只持有入口，页面卸载时断开整批回调。
// 用弱键让已经送达、外面不再持有的函数随时可回收，滚动测量不累积。
function relay(scope) {
  return function reply(...args) { return scope.jobs?.get(reply)?.(...args); };
}
function untilLeft(page, fn) {
  if (page.data.carol) return fn;
  if (page._playLeft || page._playDisposed) return () => {};
  const scope = page._playReplies || (page._playReplies = { jobs: new WeakMap() });
  const reply = relay(scope);
  scope.jobs.set(reply, fn);
  return reply;
}

function measure(page, query, receive) { query.exec(untilLeft(page, receive)); }

function loadKit(page, n) {
  n = n || 0;
  if (page._playLeft || page._playDisposed || page.data.kitReady) return;
  const done = untilLeft(page, function done() {
    if (!page._playLeft && !page._playDisposed && !page.data.kitReady) page.setData({ kitReady: true });
  });
  if (typeof require.async !== 'function') { page._kitLoadT = setTimeout(done, 0); return; }
  require.async('../../playkit/utils/reading-motion.js').then(done, untilLeft(page, () => {
    if (page._playLeft || page._playDisposed) return;
    if (n < 3) page._kitLoadT = setTimeout(() => loadKit(page, n + 1), 800);
    else { kitFail(page, n); done(); }
  }));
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

/** 只在卸载时收掉进场画布和页面计时器。临时隐藏还要接着演。 */
function left(page) {
  page._playLeft = true;
  if (page._readPoint) page._q332?.('drop', 'left');
  page._readPoint = null; clearTimeout(page._readTimer);
  if (page._playReplies) page._playReplies.jobs = null;
  clearTimeout(page._leaveAgainT);
  if (page._firstClock) { clearTimeout(page._firstPulse); page._firstClock.stop(); }
  clearTimeout(page._kitLoadT); clearTimeout(page._kitGraceT); clearTimeout(page._bootHoldT);
  if (page._enter && page._enter.off) {
    try { page._enter.off(); } catch (e) { /* 进场画布已拆 */ }
    page._enter = null;
  }
  page._enterOn = false;
  // 还没读到最后一句时，台词观察器不会自行断开。先作废排队的 nextTick。
  const eye = page._castEye;
  page._castEye = page._castPending = null;
  if (eye) { try { eye.disconnect(); } catch (e) { /* 节点已拆 */ } }
  if (page._tailSet) page._tailOff();
  if (page._skyOff) page._skyOff();
  if (page._readingOff) page._readingOff();
}

// 只在手动计时的一次打开内观察页面，事件名称不取自接口或用户内容。
function watch(page, clock) {
  const { mark } = clock
  page._firstClock = clock
  mark('playBoot')
  let done = false, frame = 0
  // 定时器晚醒能说明回调排队，不能单靠它归因给某个函数。
  function pulse() {
    const due = Date.now() + 50
    page._firstPulse = setTimeout(() => {
      if (done || page._playDisposed || page._playLeft || getApp().globalData._firstClock !== clock) return
      const late = Date.now() - due
      if (late >= 80) mark('loopLag', late)
      pulse()
    }, 50)
  }
  pulse()
  for (const [key, label] of [['loadData', 'nodes'], ['_applyStoryVars', 'nodesReady'], ['_flyPrep', 'map'], ['_flyDraw', 'mapFallback'], ['_maybeLeg', 'mapReady'],
    ['_diceGot', 'dicePack'], ['_diceSend', 'stageSend'], ['onDiceView', 'stageView'],
    ['openChapterFull', 'chapterBuild'], ['_landCurrent', 'land'], ['_diceLaid', 'cardLay'], ['_orderSpot', 'spot']]) {
    const fn = page[key]
    if (fn) page[key] = function (...args) {
      if (done && key !== '_maybeLeg' && key !== '_flyDraw' && key !== '_diceGot' && key !== '_diceSend' && key !== 'onDiceView') return fn.apply(this, args)
      if (key !== '_maybeLeg' || page._flyTold) mark(label)
      const start = Date.now(), result = fn.apply(this, args), ms = Date.now() - start
      if (!done && ms >= 16) mark(label + 'JS', ms)
      return result
    }
  }
  const read = page._diceRead
  if (read) page._diceRead = function (...args) {
    const state = args[0] === '/api/play/check/run/state'
    if (state) mark('state')
    const job = read.apply(this, args)
    if (state) job.then(() => mark('stateReady'), () => mark('stateFail'))
    return job
  }
  const set = page.setData
  page.setData = function (patch, cb) {
    if (page._playDisposed || !patch) return set.call(this, patch, cb)
    if (patch['dice.ready']) {
      mark('diceReady')
      const after = cb
      cb = function () { mark('diceFrame'); if (after) after.call(page) }
    }
    if (done) return set.call(this, patch, cb)
    if (patch.loading === false) mark('nodesApplied')
    if (patch.kitReady) mark('kitReady')
    if (patch.dice?.on) mark('dice')
    if (patch['dice.scene'] === 'open') mark('roll')
    if (patch['dice.scene'] === 'points') mark('points')
    if (patch.chapterGate?.show) mark('gate')
    if (patch.routeFly?.show || patch['routeFly.show']) mark('fly')
    if (patch.order === 'read') mark('read')
    if (patch.chapterParas?.length) mark('paragraphs')
    const d = page.data
    // 数据先于画面更新。上一帧的回调不能用下一帧刚写进去的 read 提前报首行。
    if (!(patch.chapterFull || d.chapterFull) || !Object.keys(patch).some(k => /^(chapter|order|chWait|enterIn|storyIntro|routeFly|dice|loading|bootHold|kit)/.test(k))) return set.call(this, patch, cb)
    const current = ++frame
    return set.call(this, patch, function () {
      if (patch.chapterParas?.length) mark('paragraphFrame')
      if (current === frame && !done && !page._playDisposed && readable(d) && d.chapterParas?.some(visibleLine)) {
        done = true
        mark('firstLine')
      }
      if (cb) cb.call(page)
    })
  }
}

function boot(page) {
  loadKit(page);
  wrapParaLimit(page);
  const clock = typeof getApp === 'function' && getApp()?.globalData?._firstClock;
  if (clock) watch(page, clock);
  else loadProbe(page);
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

function leaveAgain(page) {
  clearTimeout(page._leaveAgainT);
  page._leaveAgainT = setTimeout(untilLeft(page, () => {
    const ps = getCurrentPages();
    if (!page._playDisposed && ps[ps.length - 1] === page) wx.navigateBack();
  }), 700);
}

module.exports = { position, afterRead, measure, untilLeft, left, kitFail, wrapParaLimit, leaveAgain, PARA_STEP, mins, boot, onScroll, loadKit, noOverlayOpen, carolMedal, carolSkipIntro };
