'use strict';
/* 1.06 游玩页开页时挂上的三件事(放主包,不占 pages/play 体积):
 *  ① 故事流分批渲染:一次只画 PARA_STEP 段(185 段时每次 setData 51ms,真机点击排队十几秒);
 *     任何一次 setData 要滚到某段(chapterGameAnchor)先把那段画出来,换章时回到前 PARA_STEP 段 + 已读段。
 *  ② 等 subpackagePlaykit 真正下到本机再置 kitReady(require.async;wx.loadSubpackage 是小游戏 API)。
 *  ③ 体验版 / 开发版加载真机自报(pages/playkit/utils/perf-probe.js),正式版不加载。 */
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
    const t0 = Date.now();
    const out = raw.call(page, patch, cb);
    if (page._pp) page._pp.record(page, patch, Date.now() - t0);
    return out;
  };
}

/** 滚动时离底不到 2000px 就多画一批 */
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
  if (typeof require.async !== 'function') { setTimeout(done, 0); return; }   // 不在 onLoad 首帧里多一次 setData
  require.async('../pages/playkit/utils/reading-motion.js').then(done, () => { if (n < 3) setTimeout(() => loadKit(page, n + 1), 800); else done(); });
}

function loadProbe(page) {
  let env = 'release';
  try { env = wx.getAccountInfoSync().miniProgram.envVersion; } catch (e) { env = 'release'; }
  if (env === 'release' || typeof require.async !== 'function') return;
  require.async('../pages/playkit/utils/perf-probe.js').then((m) => { if (!page._playDisposed) { page._pp = m; m.attach(page); } }, () => {});
}

function boot(page) {
  loadKit(page);
  wrapParaLimit(page);
  loadProbe(page);
}

/** 圣诞颂歌一次只开一层:此刻有没有任何弹层 / 半屏 / 章节门 / 玩法开着 */
function noOverlayOpen(page) {
  const d = page.data || {}, on = (x) => !!(x && x.show);
  return !(on(d.chapterGate) || on(d.sheet) || on(d.leavePop) || (d.leavePop && d.leavePop.keep) || on(d.chapterPick) || on(d.mapPopup) || d.sessionToolsOpen || d.themeBackpackOpen
    || on(d.playKit) || on(d.advancedPlay) || on(d.journeyCheck) || on(d.helpPanel) || on(d.charOv) || on(d.heroBox) || on(d.briefGreet) || on(d.storyIntro) || on(d.routeFly)
    || d.carolFilm || d.carolNotice || d.carolWaiting || page._carolPicking || d.pSheet || d.showFinish || on(d.xmasFinale) || on(d.album) || d.storyMap || d.screen === 'gamePlay');
}

/** 背包「胶片相机 → 使用」:收起背包,这一站正等着拍照就开这一站的取景,否则开寻树相机 */
function bagCamera(page) {
  if (page.closeThemeBackpack) page.closeThemeBackpack();
  setTimeout(() => {
    if (page._playDisposed) return;
    const pk = page.data.playKit || {}, k = pk.kit || {};
    if (pk.cam && !k.passed && !k.finished && !k.done && page.openKitStart) { page.openKitStart({ currentTarget: { dataset: { origin: 'card' } } }); return; }
    const c = page.selectComponent('#carolTrees');
    if (c && c.openCamera) c.openCamera(0);
  }, 360);
}

/** 圣诞颂歌不要「徽章」屏和横滑「Woo!」:名次照记,直接走关勋章之后那一步 */
function carolMedal(page, node, medalRank, effectContext) {
  if (medalRank) (page._wonMedals = page._wonMedals || []).push({ nodeId: node.nodeId, name: node.medalName || '专属徽章', img: node.medalImg || '', rank: medalRank });
  page._medalCompletionContext = effectContext;
  page.closeMedal();
}

/** 圣诞颂歌不出「出发前」页:票夹开场片后直接三棱锥(自动进第一章)。接管了返回 true */
function carolSkipIntro(page, seen, storyResume) {
  if (!page.data.carol || seen || page.data.isPreview) return false;
  storyResume.patch(page._runSessionScope(), { intro: true });
  if (!page._castGate(() => page.openChapterFull())) page.openChapterFull();
  return true;
}

/** 寻树弹窗:正文停 2.5 秒、且没有任何别的层开着才弹(一次只开一层) */
function scheduleTrees(page) {
  clearTimeout(page._treesT);
  page._treesT = setTimeout(() => {
    const n = page.data || {};
    if (page._playDisposed || !n.chapterFull || n.carolTreesShow || !noOverlayOpen(page)) return;
    page.setData({ carolTreesShow: true });
  }, 2500);
}

module.exports = { PARA_STEP, boot, onScroll, wrapParaLimit, loadKit, noOverlayOpen, bagCamera, carolMedal, carolSkipIntro, scheduleTrees };
