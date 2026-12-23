// CG-01-P2-7:本局已获「证据卡」回看。证据卡就是每站解开后给的那段文字反馈(模板「文字反馈」passText),
// 只收已完成的站;没写反馈的站不出卡。通用:任何主题、任何玩法都走这一份,不按路线写特例。
function evidenceCards(nodes) {
  return (nodes || []).filter((n) => n && n.done && String(n.passText || '').trim())
    .map((n, i) => ({ key: String(n.nodeId != null ? n.nodeId : i), name: String(n.name || ''), text: String(n.passText).trim() }));
}

// 原型 stop.js cluesList / evidence 的行(list-sheet:a 头像字 · t 一行 · d 小字)。
// 本局线索 = 完成的站(第几站 · 解开的那段话 · 站名)+ 收集到的线索(首字 · 名字 · 内容);证据卡 = 每张一行。
function clueText(c) {
  const parts = [String((c && c.content) || '').trim()].concat(((c && c.blocks) || []).map((b) => String((b && b.text) || '').trim()));
  return parts.filter(Boolean).join('\n');
}
/** dice = 页面的 _bagRun(掷骰局才有):行由 playrun 的 panel-items 排 */
function clueRows(nodes, clues, dice) {
  if (dice) return dice.panel.clueRows(dice.run, nodes || [], clues);
  const stops = [];
  (nodes || []).forEach((n, i) => { if (n && n.done) stops.push({ a: String(i + 1), t: String(n.passText || '').trim() || '已完成', d: String(n.name || '') }); });
  return stops.concat((clues || []).map((c) => { const name = String((c && c.name) || '线索'); return { a: name.slice(0, 1), t: name, d: clueText(c) }; }));
}
function evidenceRows(items) {
  return (items || []).map((e, i) => ({ a: String(i + 1), t: e.name, d: e.text }));
}

function methods() {
  // 写成 const 对象再返回:台账 / 处理器门禁只扫模块里 `const X = {` 的键
  const api = {
    openEvidenceCards() {
      const items = this._bagRun ? this._bagRun.panel.photos(this._bagRun.run, this.data.nodes) : evidenceCards(this.data.nodes);   // 掷骰局:拍过的照片
      this.setData({ sessionToolsOpen: false, evidence: { show: true, items, rows: this._bagRun ? items : evidenceRows(items), count: items.length } });
    },
    closeEvidenceCards() { this.setData({ 'evidence.show': false }); },
  };
  return api;
}

module.exports = { evidenceCards, clueRows, evidenceRows, methods, data: { evidence: { show: false, items: [], rows: [], count: 0 }, evidenceCount: 0 } };
