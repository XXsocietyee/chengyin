'use strict';
// 故事流「点屏幕往下走」(2026-11-24 业主:故事流里除了到站「我已到达」和答题确认,不留按钮)。
// 章末能不能点一下就进下一章 / 下一站 / 结局:最后一块是还没玩完的玩法(game / kit / encounter 检定 / 行内选项)时不能 ——
// 那一块自己就是下一步。原来这条写在 wxml 的「继续探索」显示条件里,按钮撤了以后由 onStoryTap 读这里。
const PENDING_KINDS = ['game', 'kit', 'journeyCheck', 'choice'];

function storyEndReady(paras) {
  const last = (paras || [])[(paras || []).length - 1];
  return !last || PENDING_KINDS.indexOf(last.kind) < 0 || !!last.done;
}

// r17-L03(路线图 #3 / c6-C2)渲染不变量 flow_dead_end:章在未完成的站(cutId)截断(设计 §7.1)时,流末必须有下一步 ——
//   ① 未完成的站卡(game / kit / journeyCheck / choice),或 ② 章末「轻点 · 去下一站」(wxml .nxd,Skyline 与 WebView 同一条件)且点了有去处(未完成的 nextNode)。
// 两样都没有 = 死胡同(12-21 圣诞颂歌事故)。只看数据不看渲染层,两个渲染器同一结论;只读由调用方排除,补卡和上报也由调用方做。
// d = 页面 data(isPreview / chapter.ending / nextNode)。true = 死胡同。
function flowDeadEnd(paras, cutId, d) {
  const next = d.nextNode;
  if (cutId == null || d.isPreview || paras.some((p) => PENDING_KINDS.indexOf(p.kind) >= 0 && !p.done)) return false;
  return !(!(d.chapter || {}).ending && storyEndReady(paras) && next && next.nodeId != null && !next.done);
}

module.exports = { storyEndReady, flowDeadEnd, PENDING_KINDS };
