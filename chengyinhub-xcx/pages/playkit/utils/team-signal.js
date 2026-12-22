'use strict';
// r17 L34 队友互动(纯函数):GET /api/team/signal/state → 面板数据。席位号只在本队有意义;谁能看到什么由服务端定。

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const list = (v) => (Array.isArray(v) ? v : []);

// [按钮, 收到, 发出]
const KIND = {
  help: [(n) => '向' + n + '求助', (n) => n + ' 向你求助', (n) => '你向 ' + n + ' 求助'],
  hint: [(n) => '请' + n + '提示', (n) => n + ' 请你提示', (n) => '你请 ' + n + ' 提示'],
  ready: [(n) => '告诉' + n + '准备好了', (n) => n + ' 准备好了', (n) => '你告诉 ' + n + ' 准备好了'],
  thanks: [(n) => '送' + n + '感谢星', (n) => n + ' 送你感谢星', (n) => '你送 ' + n + ' 感谢星'],
};
const REASONS = [['HARASSMENT', '骚扰'], ['SPAM', '刷屏'], ['INAPPROPRIATE', '内容不当']];

/** pick=选中的席位(退队后自动落到第一位);seen=上次看过的最新一条收到的编号;reporting=正在选举报原因的那条。 */
function signalView(state, pick, seen, reporting) {
  if (!state || state.available !== true || !list(state.peers).length) return { show: false };
  const muted = list(state.mutedSlots);
  const peers = list(state.peers).map((p) => ({ slot: p.slot, name: text(p.name) || '队友' }));
  const to = peers.find((p) => p.slot === pick) || peers[0];
  const name = (slot) => (peers.find((p) => p.slot === slot) || { name: '队友' }).name;
  const log = list(state.signals).filter((s) => s && KIND[s.kind]).map((s) => {
    const mine = s.fromSlot === state.mySlot, who = name(mine ? s.toSlot : s.fromSlot);
    return { id: String(s.id), mine, line: KIND[s.kind][mine ? 2 : 1](who), reported: s.reported === true, canReport: !mine && s.reported !== true,
      reasons: !mine && String(s.id) === reporting ? REASONS.map(([code, label]) => ({ code, label: '举报' + who + label })) : [] };
  }).reverse();
  const last = log.find((s) => !s.mine);
  return {
    show: true, peers, slot: to.slot, name: to.name, log,
    acts: Object.keys(KIND).filter((k) => state.ended !== true || k === 'thanks').map((k) => ({ kind: k, label: KIND[k][0](to.name) })),
    muted: muted.includes(to.slot),
    muteText: (muted.includes(to.slot) ? '恢复接收' : '不再接收') + to.name + '的互动',
    phrases: list(state.phrases).map((p) => ({ id: text(p && p.id), text: text(p && p.text) })).filter((p) => p.id && p.text),
    last: last ? last.id : '',
    fresh: last && last.id !== seen ? last.line : '',
  };
}

/** scroll-view 高度(px):按行估,封顶窗口 58%,同 team-social 的 panelBodyHeight。 */
function signalBodyHeight(v, phraseOpen, win) {
  const R = 116;
  const r = (v.peers.length > 1 ? Math.ceil(v.peers.length / 3) * 88 : 0) + Math.ceil(v.acts.length / 2) * R + R
    + (v.phrases.length ? R * (1 + (phraseOpen ? v.phrases.length : 0)) : 0)
    + v.log.reduce((n, s) => n + 80 + s.reasons.length * R, 0) + 24;
  return Math.floor(Math.min(r * ((win && win.windowWidth) || 375) / 750, ((win && win.windowHeight) || 667) * 0.58));
}

/** 幂等请求号:服务端按 UUID 收。 */
const requestId = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

module.exports = { signalView, signalBodyHeight, requestId };
