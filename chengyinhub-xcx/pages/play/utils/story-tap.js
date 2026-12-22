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
// d = 页面 data(isPreview / isMock / chapter.ending / nextNode / nodes)。true = 死胡同。
// 「点了有去处」照 continueChapterStory 的判法:nextNode 只是上次 loadData 的快照(可能旧),完成与否以 d.nodes 里同 id 的那一项为准;nodes 里没有 ⇒ 点了被挡(storyNextBlocked),不算去处。
// 本机演示(isMock)同试玩:假数据,不归这条管(不补卡、不上报)。
function flowDeadEnd(paras, cutId, d) {
  const next = d.nextNode;
  if (cutId == null || d.isPreview || d.isMock || paras.some((p) => PENDING_KINDS.indexOf(p.kind) >= 0 && !p.done)) return false;
  const live = next && next.nodeId != null && (d.nodes || []).find((n) => String(n.nodeId) === String(next.nodeId));
  return !(!(d.chapter || {}).ending && storyEndReady(paras) && live && !live.done);
}

const b36 = (v) => Number(v).toString(36);   // 实时日志会把 7 位以上数字打码,id 换 36 进制留得住
// openChapterFull 收尾调用(从 pages/play/index.js 挪出,守 pages/play 体积):cut = 截断的未完成站 { nodeId, n }(只读传 false),entry(n) = 该站站卡。
// 死胡同 ⇒ 记一条实时日志 client_error / flow_dead_end(按局 + 章去重,字段不含玩家信息;不走埋点队列:新事件名在旧服务端会整批被拒,c6-P0-1)并补这一站的站卡(点它走到站流程)。
function guardFlowDeadEnd(page, items, cut, chap, entry) {
  if (!cut || items.some((it) => it && it.kind === 'gostart') || !flowDeadEnd(items, cut.nodeId, page.data)) return false;   // integ/r17:r17-L06「去起点」卡本身就是这一站的出口
  const k = String((page._routeState || {}).sessionId || '') + '|' + chap.id, seen = (page._deadEndSeen = page._deadEndSeen || {});
  if (!seen[k]) { seen[k] = 1; require('../../../utils/client-error.js').reportClientError('flow_dead_end', [b36(page.data.topicId), b36(chap.id), b36(cut.nodeId), (items[items.length - 1] || {}).kind].join(' ')); }
  if (typeof page._flowDeadEnd === 'function') page._flowDeadEnd(cut.nodeId, (items[items.length - 1] || {}).kind, true);   // integ/r17:r17-L22 c6 C2 埋点 flow_dead_end 也从这一处发,实时日志上面已写
  if (cut.n) items.push(Object.assign(entry(cut.n), { sheet: 1 }));
  return true;
}

module.exports = { storyEndReady, flowDeadEnd, guardFlowDeadEnd, PENDING_KINDS };
