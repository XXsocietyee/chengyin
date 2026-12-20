function summarizePuzzleScores(nodes) {
  return (nodes || []).reduce((summary, node) => {
    if (!node || !node.done || node.puzzleScore == null) return summary
    // routes16 K11:跳过的站服务端记 0 分,不算「解过的题」—— 否则只跳过一站、其余都没打分的章会写「本章得分 0」
    if (node.completionMode === 'SKIPPED') { summary.skippedCount += 1; return summary }
    const score = Math.max(0, Math.min(100, Number(node.puzzleScore) || 0))
    summary.score += score
    summary.count += 1
    if (node.completionMode === 'REVEALED') summary.revealedCount += 1
    return summary
  }, { score: 0, count: 0, revealedCount: 0, skippedCount: 0 })
}

module.exports = { summarizePuzzleScores }
