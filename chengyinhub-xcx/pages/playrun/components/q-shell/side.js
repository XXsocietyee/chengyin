'use strict';
// 支线那道题：后端合同的 run.side → 外壳认的 kit。剧情选择在合同里是整份步骤，先摊成「现在这一步」；别的题和现有下发格式一样，交给页面的 pickPlayKit。
const list = (v) => (Array.isArray(v) ? v : []);
/** side 是 run.side，pick 是 playkit-view.js 的 pickPlayKit。没有题回 null */
function sideKit(side, pick) {
  const q = side && side.question; if (!q || !q.config) return null;
  const c = q.config, tries = Number(side.tries) || 0;
  if (q.kit === 'branch' && c.steps) {
    const id = String(c.start || Object.keys(c.steps)[0] || ''), s = c.steps[id] || {};
    const kit = { type: 'branch', nodeId: 'side', sessionId: 'side', version: tries, title: String(c.title || side.title || ''), body: String(s.text || ''), stepId: id, ended: false, failureSeq: 0, options: list(s.options).map((o) => ({ id: String(o.id), t: String(o.text || o.label || '') })) };
    return side.done ? Object.assign(kit, { ended: true, title: '', body: String(side.reply || ''), options: [] }) : kit;
  }
  const kit = pick ? pick({ sessionId: 'side', version: tries, playKit: { [q.kit]: c } }) : null;
  return kit && Object.assign(kit, { nodeId: 'side', attempts: tries }, side.done ? { [kit.type === 'hangman' ? 'solved' : 'passed']: true } : {}, side.reply ? { feedback: String(side.reply) } : {});
}
module.exports = { sideKit };
