'use strict';

// 只存题组件原本就能还原的手势。不保存判定、请求、倒计时和奖励。
// key 来自故事页的账号、场次和局号，题目、步骤或服务端判题序号变化后旧稿失效。
function valid(kind, s) {
  if (!s || typeof s !== 'object') return false;
  switch (kind) {
    case 'choice': case 'choice-dot': case 'image': return Array.isArray(s.on);
    case 'order': return Array.isArray(s.order) && s.moved === true;
    case 'spell': return !!s.picks && Array.isArray(s.wet) && !s.wait;
    case 'sorting': return !!s.lines && Object.values(s.lines).every(row => row && typeof row === 'object');
    case 'match': return Array.isArray(s.slots) && Array.isArray(s.wait) && s.wait.every(x => Array.isArray(x) && !x[2]);
    case 'story': return Number.isFinite(s.at) && s.at > 0;
    default: return false;
  }
}

function open(data, kind, run) {
  const { draftKey: key, node, kit, stop } = data;
  if (kind === 'table' || !key || !node || !kit || !kit.sessionId) return null;
  const id = JSON.stringify([node, kit.sessionId, kit.type, kit.mode, kind, kit.stepId]);
  const judge = run && run.judges && run.judges[run.enabled ? stop : node];
  const revision = JSON.stringify([kit.version, kit.attempts, judge && judge.seq]);
  const app = typeof getApp === 'function' && getApp();
  const session = app?.getSession?.();
  const epoch = session?.getPlayDraftEpoch();
  if (session && !key.includes(':m' + session.getUserID() + ':')) return null;
  function read() {
    const rows = wx.getStorageSync(key);
    return Array.isArray(rows) ? rows.filter(r => r && r.id) : [];
  }
  let saved;
  try { saved = read().find(r => r.id === id); } catch (_) {}
  function write(state) {
    try {
      if (session && session.getPlayDraftEpoch() !== epoch) return false;
      const rows = read().filter(r => r.id !== id);
      if (state) rows.push({ id, revision, state });
      if (rows.length) wx.setStorageSync(key, rows.slice(-12));
      else wx.removeStorageSync(key);
      return true;
    } catch (_) { return false; } // 可以继续答题，自救时不能丢稿重开
  }
  if (saved && (saved.revision !== revision || !valid(kind, saved.state))) { write(null); saved = null; }
  let last = saved && JSON.stringify(saved.state);
  return {
    keep: saved && saved.state,
    save(state) {
      // ready 也会在刚挂载时触发，空选择不占草稿，取消最后一项时删除。
      if (state && ['choice', 'choice-dot', 'image'].includes(kind) && !state.on?.length) state = null;
      if (state && kind === 'spell' && !Object.keys(state.picks || {}).length) state = null;
      if (state && kind === 'order' && !state.moved) state = null;
      if (state && kind === 'match' && !state.wait?.length) state = null;
      if (state && kind === 'sorting' && !Object.values(state.lines || {}).some(row => Object.keys(row).length)
          && !Object.keys(state.placed || {}).length) state = null;
      const text = state && JSON.stringify(state);
      if (text === last || (!last && !text)) return;
      if (!write(state)) return false;
      last = text;
    },
  };
}

module.exports = { open };
