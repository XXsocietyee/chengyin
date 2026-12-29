// 背包预览、提交和共享提示共用同一题的实例。仅打开提示后才需要的规则在 coop-help-acts。
function int(v) { return Number.isSafeInteger(v) ? v : null; }

// 本题当前合作实例:同 questKey 下未完成、未取消的那一个(没有就取最后一个)
function question(cooperation, questKey) {
  const rows = cooperation && Array.isArray(cooperation.questions) ? cooperation.questions : [];
  const mine = rows.filter(q => q && q.questKey === questKey && q.runtimeInstance);
  return mine.find(q => !q.completedAt && !q.cancelledAt) || mine[mine.length - 1] || null;
}

// QUEST_RESOLVE(sharedPreview 与 command)只在有真实答对版本时追加 answerRevision + runtimeInstance
function resolveFields(cooperation, questKey) {
  const q = question(cooperation, questKey);
  if (!q || int(q.answerRevision) == null) return {};
  return { runtimeInstance: String(q.runtimeInstance), answerRevision: q.answerRevision };
}

module.exports = { int, question, resolveFields };
