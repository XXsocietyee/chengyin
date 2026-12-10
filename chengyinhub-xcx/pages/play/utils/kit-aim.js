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
    });
  };
  page._kitReaimTimer = setTimeout(tick, 200);
}

module.exports = { reaimWhenSettled };
