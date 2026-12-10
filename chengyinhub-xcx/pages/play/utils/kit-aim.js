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
    });
  };
  page._kitReaimTimer = setTimeout(tick, 200);
}

/* ---------- 主按钮露出来 ----------
 * 块(.chfull__kit,id = kitblk-<nodeId>)的下内边距已经让过 Home 条;故事流底边还有一段 135rpx 的渐隐(index.wxss .is-proto 遮罩)。
 * 块底减去下内边距 = 最后一个按钮的底;它要落在「屏高 − 渐隐」之上。不够就往下多滚这一截 ——
 * 但块顶最多滚到故事流顶(卡高过一屏时先保住按钮,题目往上滑就能回看;原型这张卡同样高过一屏,只能滚)。 */
const LIFT_AFTER_MS = 450;          // scroll-into-view 带动画那一段走完
const FADE_RPX = 135;               // ds-ok 与 index.wxss .chfull.is-proto .chfull__scroll 遮罩 calc(100% - 135rpx) 同值
const GAP_PX = 8;

/** 纯函数:要多滚多少(px,≥0)。block = { top, bottom, padBottom },viewH = 故事流可见高,fade = 底部渐隐 px */
function liftBy(block, viewH, fade) {
  if (!block || !(viewH > 0)) return 0;
  const actionBottom = block.bottom - (block.padBottom || 0);
  const need = actionBottom - (viewH - fade - GAP_PX);
  if (!(need > 0)) return 0;
  return Math.max(0, Math.min(need, block.top));
}

function liftAction(page, anchor, t0) {
  if (!page || page._playDisposed || !page.data || !page.data.chapterFull) return;
  if ((page._storyTouchAt || 0) > t0) return;
  if (typeof page.createSelectorQuery !== 'function') return;
  const id = String(anchor || '').replace(/^chapter-kit-/, '');
  if (!id) return;
  let rpx = 0.5;
  try { const w = (typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowWidth; if (w > 0) rpx = w / 750; } catch (e) { /* 取不到屏宽:按 375 宽 */ }
  page.createSelectorQuery()
    .select('.chfull__scroll').fields({ node: true, size: true, scrollOffset: true, rect: true })
    .select('#kitblk-' + id).fields({ rect: true, computedStyle: ['paddingBottom'] })
    .exec((res) => {
      const box = res && res[0], blk = res && res[1];
      if (!box || !blk || !box.node || typeof box.node.scrollTo !== 'function') return;
      const top0 = box.top || 0;
      const by = liftBy({ top: blk.top - top0, bottom: blk.bottom - top0, padBottom: parseFloat(blk.paddingBottom) || 0 }, box.height, FADE_RPX * rpx);
      if (by > 0) box.node.scrollTo({ top: box.scrollTop + Math.round(by), animated: !page.data.reducedMotion });
    });
}

/** 就地开的内嵌玩法:等卡排好(选项 / 音频条异步到)再看两次;已经露着就什么都不做 */
const LIFT_SOON_MS = [700, 1600];
function liftSoon(page, anchor) {
  const t0 = Date.now();
  (page._kitLiftSoon || []).forEach(clearTimeout);
  page._kitLiftSoon = LIFT_SOON_MS.map((ms) => {
    const fn = () => liftAction(page, anchor, t0);
    fn.kitLift = true;   // 只量、只滚故事流,不推进剧情(单测据此把它和「自动继续」分开)
    return setTimeout(fn, ms);
  });
}

module.exports = { reaimWhenSettled, liftBy, liftAction, liftSoon, FADE_RPX, LIFT_SOON_MS };
