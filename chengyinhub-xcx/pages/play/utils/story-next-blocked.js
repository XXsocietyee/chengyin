// 故事流章末「轻点 · 去下一站 / 下一章」点了却走不下去时,别静默(review-1221 flow P0-2)。
// continueChapterStory 在两种情况下原来什么都不做:
//   ① 章节结束写不上(_endThemeChapter 返回 false:断网 / 被拒)—— 原来只在背包里记一句错(themeBagError);
//   ② 写上了但没有下一站(computeNext 返回 null:剩下的站都暂停 / 只等核销 / 线性路线未在进行或没有可玩站 / 分支解不出)。
// 这里说清楚原因并给一条出路(回到地图);整条路线走完(allDone)交给完成流程,不在这里弹。
const cyModal = require('../../../utils/modal.js');
const cyToast = require('../../../utils/toast.js');

/** ok = 章节结束是否写上;返回本次给玩家的提示文案(测试用),不提示时返回 '' */
function storyNextBlocked(page, ok) {
  if (!page || page._playDisposed) return '';
  // ① 写失败:背包那边已把原因记在 themeBagError(断网 / 服务端拒绝原话),在故事流里也说出来;其余返回 false 的情形(上一条未确认 / 主题已结束)
  //    那边已经 toast 过或本就不该写,不重复
  if (!ok) { const e = String((page.data && page.data.themeBagError) || ''); if (e) cyToast(e); return e; }
  const d = page.data || {};
  if (d.allDone) return '';
  const left = (d.nodes || []).filter((n) => n && !n.done);
  const content = left.length && left.every((n) => n.paused) ? '剩下的站暂时停用了，稍后再来看看。'
    : left.length && left.every((n) => n.paused || n.gameDone) ? '剩下的店只等核销，到店出示核销码就算完成。'
      : '下一站还没开放（可能还在准备或审核），稍后再来看看。';
  if (!(d.fmNodes || []).some((n) => n && n.lat && n.lng)) { cyModal.show({ title: '下一站还没开放', content, confirmText: '留在这里', showCancel: false }); return content; }   // 站没坐标，没有地图可回
  cyModal.show({ title: '下一站还没开放', content, confirmText: '回到地图', cancelText: '留在这里',
    success: (r) => { if (r && r.confirm && !page._playDisposed && typeof page.closeChapterFull === 'function') page.closeChapterFull(); } });
  return content;
}

module.exports = { storyNextBlocked };
