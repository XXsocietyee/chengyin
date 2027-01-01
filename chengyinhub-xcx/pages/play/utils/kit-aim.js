// 故事流里对准一张玩法卡(scroll-into-view = chapter-kit-<nodeId>)后,等章首入场走完再对准一次。
// 入场(chEnter: hold → arm → on → go → '')期间整段正文带着 chShift 偏移、上方段落逐个回来,
// 这时算出的滚动位置会多滚一截,卡片标题停到顶栏 / 雷达底下(业主 12-09 两次截图)。
// 固定 1200ms 再对准不够:入场最长约 3 秒(AUDIT-PLAY 1.2/1.5 起逐段回来 + 停顿按原型)。
// onStoryScroll 一滚就把 chapterGameAnchor 清空(对准自己引起的滚动也算),所以这里不要求锚点还在:
// 只在换成了别的锚点、或玩家碰过故事流(skipReveal 记 _storyTouchAt)之后放弃。
function reaimWhenSettled(page, anchor, stillWanted) {
  clearTimeout(page._kitReaimTimer);
  const t0 = Date.now();
  let tries = 0;
  const again = page.data.sky ? SKY_AGAIN_MS.slice() : [];   // Skyline(z33 夜巡 st1):屏外段量不到、卡挂载后长高 → 不量,隔这些毫秒再 scroll-into-view
  const tick = () => {
    const cur = page.data.chapterGameAnchor;
    if (page._playDisposed || !page.data.chapterFull || (cur && cur !== anchor)) return;
    if ((page._storyTouchAt || 0) > t0) return;
    if (stillWanted && !stillWanted()) return;
    if (page.data.chEnter && tries++ < 20) { page._kitReaimTimer = setTimeout(tick, 200); return; }
    page.setData({ chapterGameAnchor: '' }, () => {
      if (!page._playDisposed && page.data.chapterFull) page.setData({ chapterGameAnchor: anchor });
      // 对准后再看一眼底:主按钮不许停在底部渐隐里 / Home 条底下(lead 12-10 纸本 D20「按住摇骰」被压)
      page._kitLiftTimer = setTimeout(() => liftAction(page, anchor, t0), LIFT_AFTER_MS);
      if (again.length) page._kitReaimTimer = setTimeout(tick, again.shift());
    });
  };
  page._kitReaimTimer = setTimeout(tick, 200);
}

/* ---------- 主按钮露出来,卡顶不进顶栏 ----------
 * 块(.chfull__kit,id = kitblk-<nodeId>)的下内边距已经让过 Home 条;故事流底边还有一段 135rpx 的渐隐(index.wxss .is-proto 遮罩)。
 * 块里的锚点 chapter-kit-<nodeId> 就是「让出顶栏与渐隐」的那条线(对准时它贴在故事流顶,卡顶正好落在顶栏下沿)。
 *   ① 按钮底(块底 − 下内边距)要落在「屏高 − 渐隐 − 8px」之上:不够就往下多滚 ——
 *   ② 但锚点最多滚到故事流顶:卡顶永远不进顶栏(lead 12-10 回归:纸本 D20 卡头被抬到罗盘 / 0/4 / 背包底下)。
 *   ③ 滚到顶了按钮还被压着:把卡中段(检定 .jc__fit.kit-fit-body)压矮这一截、在里面滚,卡头与主按钮不动。
 *      问答选项不压(真机 1219 R6:三个选项只露两个,第三个藏在「确认」下面):让故事流滚,选项全露。
 *      页面在玩法组件宿主上给 --kit-fit-max + --kit-fit-ov:auto;没压时 visible,不裁发丝边。 */
const SKY_AGAIN_MS = [600, 900];
const LIFT_AFTER_MS = 450;          // scroll-into-view 带动画那一段走完
const FADE_RPX = 135;               // ds-ok 与 index.wxss .chfull.is-proto .chfull__scroll 遮罩 calc(100% - 135rpx) 同值
const GAP_PX = 8;
const FIT_MIN_PX = 120;             // 中段最少留这么高(再矮就没法滚着看了)

/** 纯函数。block = { bottom, padBottom }(相对故事流可见区顶),anchorTop = 锚点相对可见区顶,viewH,fade(px)。
 *  返回 { by: 多滚多少(≥0), rest: 滚完还压着多少(≥0,交给中段压矮) } */
function liftPlan(block, anchorTop, viewH, fade) {
  if (!block || !(viewH > 0)) return { by: 0, rest: 0 };
  const actionBottom = block.bottom - (block.padBottom || 0);
  const need = actionBottom - (viewH - fade - GAP_PX);
  if (!(need > 0)) return { by: 0, rest: 0 };
  const room = Math.max(0, Number(anchorTop) || 0);   // 锚点到顶就停:卡顶 ≥ 顶栏下沿
  const by = Math.min(need, room);
  return { by, rest: need - by };
}
/** 中段压到多高(px);0 = 不压 */
function fitHeight(bodyH, rest) {
  if (!(rest > 0) || !(bodyH > 0)) return 0;
  return Math.max(FIT_MIN_PX, Math.floor(bodyH - rest));
}

/** 题块自己的底边距（index.wxss .chfull__kit：--cy-space-6 的 64rpx + 32rpx + 安全区）。手机上带着字样去问要等 1 秒，照样式表算 */
const PAD_RPX = 96;
function padBottom(rpx) {
  let safe = 0;
  try { const w = wx.getWindowInfo(), a = w.safeArea; safe = a && a.bottom > 0 && w.screenHeight > a.bottom ? w.screenHeight - a.bottom : 0; } catch (e) { /* 取不到按没有安全区 */ }
  return PAD_RPX * rpx + safe;
}
function liftAction(page, anchor, t0) {
  if (!page || page._playDisposed || !page.data || !page.data.chapterFull) return;
  if ((page._storyTouchAt || 0) > t0) return;
  if (typeof page.createSelectorQuery !== 'function') return;
  const id = String(anchor || '').replace(/^chapter-kit-/, '');
  if (!id) return;
  let rpx = 0.5;
  try { const w = (typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowWidth; if (w > 0) rpx = w / 750; } catch (e) { /* 取不到屏宽:按 375 宽 */ }
  const sky = !!page.data.sky && !page.data.carol;   // 圣诞照原来的走
  page.createSelectorQuery()
    .select('.chfull__scroll').fields({ node: true, size: true, scrollOffset: true, rect: true })
    .select('#kitblk-' + id).fields(sky ? { rect: true } : { rect: true, computedStyle: ['paddingBottom'] })
    .select('#chapter-kit-' + id).boundingClientRect()
    // 卡中段:只压检定 .jc__fit。真机 1219 R6(抢稿 st9):问答选项压矮后第三个选项藏在「确认」下面的内滚里,看着像只有两个 ——
    // 选项是玩家必须看全的东西,不压,故事流照常往下滚
    .select('#kitblk-' + id + ' >>> .kit-fit-body').boundingClientRect()
    .exec((res) => {
      const box = res && res[0], blk = res && res[1], anc = res && res[2], body = res && res[3];
      if (!box || !blk || !box.node || typeof box.node.scrollTo !== 'function') return;
      if (sky && (page._playDisposed || (page._storyTouchAt || 0) > t0)) return;   // 问的这会儿玩家已经自己滑了，不拽他
      const top0 = box.top || 0;
      const plan = liftPlan({ bottom: blk.bottom - top0, padBottom: sky ? padBottom(rpx) : parseFloat(blk.paddingBottom) || 0 },
        anc ? anc.top - top0 : 0, box.height, FADE_RPX * rpx);
      if (plan.by > 0) {
        const top = box.scrollTop + Math.round(plan.by);
        page._q332?.('scrollTo','kit',top);
        box.node.scrollTo({ top, animated: !page.data.reducedMotion });
      }
      const fit = fitHeight(body && body.height, plan.rest);
      if (fit && (page.data.kitFitId !== id || page.data.kitFitPx !== fit)) page.setData({ kitFitId: id, kitFitPx: fit });
    });
}

/** 就地开的内嵌玩法:等卡排好(选项 / 音频条异步到)再看两次;已经露着就什么都不做 */
const LIFT_SOON_MS = [700, 1600];
function liftSoon(page, anchor) {
  const t0 = Date.now();
  (page._kitLiftSoon || []).forEach(clearTimeout);
  let tries = 0;
  // 真机 z31(爷爷的画 ch2 罗盘):章首入场(chEnter,最长约 3 秒)途中正文还带着偏移,700 / 1600ms 量出来的位置不准,
  // 卡停在一半在屏外;与 reaimWhenSettled 同口径,等入场走完再开始那两次
  const arm = () => {
    if (page.data && page.data.chEnter && tries++ < 20) { page._kitLiftSoon = [setTimeout(arm, 200)]; return; }
    page._kitLiftSoon = LIFT_SOON_MS.map((ms) => {
      const fn = () => liftAction(page, anchor, t0);
      fn.kitLift = true;   // 只量、只滚故事流,不推进剧情(单测据此把它和「自动继续」分开)
      return setTimeout(fn, ms);
    });
  };
  arm();
}

module.exports = { reaimWhenSettled, SKY_AGAIN_MS, liftPlan, fitHeight, padBottom, liftAction, liftSoon, FADE_RPX, LIFT_SOON_MS, FIT_MIN_PX };
