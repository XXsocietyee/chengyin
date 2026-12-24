// 一站的答案，写成玩家自己的那句；没有记录就写「已完成」
function seek(v, id) {
  if (!v || typeof v !== 'object') return '';
  if (Array.isArray(v)) {
    const at = v.findIndex((o) => o && [o.id, o.key, o.k].includes(id));
    if (at >= 0) return v[at].text || v[at].label || v[at].t || v[at].v || `第 ${at + 1} 张`;
  }
  return Object.values(v).reduce((hit, x) => hit || seek(x, id), '');
}

function answerOf(run, node, stop) {
  const own = run.echo.concat(run.words).find((e) => e.stop === stop);
  if (own) return own.text;
  const { kind, payload } = run.answers.find((a) => a.stop === stop) || {};
  const p = payload || {};
  const cfg = node.advancedConfig || {};
  const ids = p.optionIds || [p.optionId || p.pickId || p.optionKey];
  const picked = ids.map((id) => id && seek([kind === 'story' ? cfg.branch : cfg.qa, cfg, node.options], id)).filter(Boolean);
  if (picked.length) return picked.join('、');
  if (p.pairs) return '全部连上';
  if (p.placement) return `分清 ${Object.keys(p.placement).length} 条`;
  return String(p.text || p.input || Object.values(p.slots || {}).join('') || (p.value === undefined ? '已完成' : p.value));
}
module.exports = { answerOf };
