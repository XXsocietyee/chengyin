'use strict';
// r17 L15 组队社交层(纯函数):GET /api/team/social/state → 面板数据;集合卡在 pages/play/utils/team-social.js。
// ★ 秘密只在服务端:内鬼是谁只有本人拿得到 goal;公布前只有票数,公布后才有谁投了谁(复盘)。
// ★ 这里不判对错:团队指认只汇总意见,结案仍由每个人自己的指认组件交服务端判定。

const KIND = { ACCUSE: '全队指认', IMPOSTER: '找出内鬼' };

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const int = (v) => (Number.isSafeInteger(v) ? v : 0);

function resultView(r, kind) {
  if (!r || typeof r !== 'object') return null;
  const imp = r.imposter && typeof r.imposter === 'object' ? r.imposter : null;
  return {
    head: r.tie || !text(r.label) ? '票数相同，没有结论' : '全队选了：' + text(r.label),
    tally: (Array.isArray(r.tally) ? r.tally : []).map((t, k) => ({ k, label: text(t && t.label), count: int(t && t.count) })),
    ballots: (Array.isArray(r.ballots) ? r.ballots : []).map((b, k) => ({ k, line: text(b && b.name) + ' → ' + text(b && b.label) })),
    imposter: kind === 'IMPOSTER' && imp ? (imp.caught ? '抓到了！' : '内鬼逃脱了。') + '内鬼是 ' + (text(imp.name) || '队友') + '，目标：' + text(imp.goal) : '',
  };
}

/** state → { show, isLeader, paused, pauseId, mask, pauseText, follow, imp, vote };不在队伍里 show=false。
 * mask:队员被暂停才盖;本人限时站的服务端截止还在走(stationTimed)、或这一次暂停本人已点过「继续」(playOn = 那次的 pauseId)都不盖。 */
function socialView(state, nodeId, playOn) {
  if (!state || state.available !== true) return { show: false };
  const sync = state.sync || {};
  const imp = state.imposter || {};
  const v = state.vote && typeof state.vote === 'object' ? state.vote : null;
  const leaderNode = int(sync.leaderNodeId);
  const isLeader = state.isLeader === true;
  const pauseId = text(sync.pauseId) || 'now';   // 老后端没有编号:「继续」也必须按得动
  const out = {
    show: true, isLeader,
    paused: sync.paused === true,
    pauseId,
    mask: sync.paused === true && !isLeader && sync.stationTimed !== true && playOn !== pauseId,
    pauseText: '领队' + (text(sync.leaderName) ? ' ' + text(sync.leaderName) + ' ' : '') + '暂停了',
    follow: !isLeader && leaderNode > 0 && String(leaderNode) !== String(nodeId || '') ? { nodeId: leaderNode, text: '领队在「' + (text(sync.leaderNodeName) || '另一站') + '」' } : null,
    imp: {
      canToggle: isLeader && imp.eligible === true && imp.managed !== true,
      on: imp.on === true,
      secret: imp.on !== true ? '' : (imp.role === 'IMPOSTER' ? '你是内鬼：' + text(imp.goal) : '你是队员，队里藏着一名内鬼'),
      canVote: isLeader && imp.on === true && imp.revealed !== true && imp.managed !== true && !(v && !v.closed),
    },
    vote: null,
  };
  if (v) {
    const result = v.closed ? resultView(v.result, v.kind) : null;
    out.vote = {
      id: text(v.id), title: KIND[v.kind] || '投票', closed: v.closed === true,
      options: (Array.isArray(v.options) ? v.options : []).map((o) => ({ id: text(o && o.id), label: text(o && o.label), mine: !!o && o.id === v.myChoice })),
      progress: '已投 ' + int(v.voted) + '/' + int(v.total),
      canClose: isLeader && !v.closed && !(v.kind === 'IMPOSTER' && imp.managed === true),
      result,
      choice: v.closed && v.result && !v.result.tie ? text(v.result.choice) : '',
      kind: v.kind,
    };
  }
  return out;
}

/** 宿主层级:full 遮罩 / 面板铺满;bar 右下按钮条;none 不占位。 */
const layerOf = (v, open) => (!v || !v.show ? 'none' : v.mask || open ? 'full' : 'bar');

/** 面板 scroll-view 高度(px):按行估(rpx 同 index.wxss 间距),封顶窗口 58%(小屏也露出标题),最少一行。 */
function panelBodyHeight(v, win) {
  const R = 116, imp = v.imp || {}, vote = v.vote, res = vote && vote.closed && vote.result;
  let r = [v.isLeader, imp.on, imp.canToggle, imp.canVote].filter(Boolean).length * R;
  if (vote) r += 88 + (res ? 60 * (res.imposter ? 2 : 1) + 44 * (res.tally.length + res.ballots.length) : vote.closed ? 0 : (vote.options.length + (vote.canClose ? 1 : 0)) * R + 44);
  return Math.floor(Math.min(Math.max(R, r + 24) * ((win && win.windowWidth) || 375) / 750, ((win && win.windowHeight) || 667) * 0.58));
}

module.exports = { socialView, resultView, layerOf, panelBodyHeight };
