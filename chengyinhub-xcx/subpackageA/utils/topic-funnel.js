// r17-L16 作者节点漏斗(契约 L16 §5)纯展示换算:按节点顺序,条宽 = 到达 / 开局;没有开局不除零
const n = v => Math.max(0, Math.floor(Number(v) || 0));
function funnel(d) {
  d = d || {};
  const runs = n(d.runs), fin = n(d.finished);
  return { runs, fin, rate: runs ? Math.round(fin * 100 / runs) + '%' : '-',
    nodes: (d.nodes || []).slice().sort((a, b) => n(a.order) - n(b.order)).map(x => ({ id: x.nodeId, t: String(x.title || '').replace(/^\s*\d+\s*[·.、:：]\s*/, '') || '节点 ' + n(x.order),   // 站名自带「1 · 」时去掉,行首已经编了号(r17 Test B「1. 1 · …」)
     
      r: n(x.reached), p: n(x.passed), h: n(x.hintUsed), d: n(x.dropAfter), w: runs ? Math.min(100, Math.round(n(x.reached) * 100 / runs)) : 0 })) };
}
module.exports = { funnel };
