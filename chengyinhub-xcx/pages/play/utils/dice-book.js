// 护照要的这一局的数、得到的、路线卡图。只读结算面板和这一局现成的；没读到的键不出，不补 0
const { summarizePuzzleScores } = require('./play-puzzle-summary.js')
const { buildFinishMedals, themeMedals } = require('./finish-medals.js')

const some = (o) => Object.keys(o).reduce((r, k) => { if (o[k] !== undefined && o[k] !== null && o[k] !== '' && !Number.isNaN(o[k])) r[k] = o[k]; return r }, {})
const above = (v) => (Number(v) > 0 ? Number(v) : undefined)

// more：战报里的 book（steps、badgeTotal、cards），没有就是老后端
function sumOf(page, run, more) {
  const s = run && run.stat || {}, puzzle = summarizePuzzleScores(page.data.nodes)
  return some({
    km: above(page._reviewDistanceKm(page._reviewOrderedNodes())), minutes: above(Math.round(page._runElapsedSeconds() / 60)),
    steps: above(more && more.steps), score: puzzle.count ? puzzle.score : undefined, best: above(page._puzzlePersonalBest),
    hp: s.hp, stamina: s.sta, luck: s.luck,
  })
}

/** 奖励是服务器拼好的一句：「到店券:甲 · 勋章:乙 · 探索值 10」，或者作者自己写的一句。勋章归徽章那一格，探索值不是东西 */
function rewardsOf(rows) {
  return (rows || []).filter((r) => r && r.reward && r.status !== 'none' && (r.status === 'claimed' || r.claimableAt)).reduce((out, r) => {
    String(r.reward).split(' · ').forEach((t) => {
      if (/^(勋章[:：]|纪念勋章$|探索值 )/.test(t)) return
      const coupon = /^到店券[:：]?/.test(t)
      out.push({ name: t.replace(/^到店券[:：]/, ''), kind: coupon ? 'coupon' : 'item', taken: r.status === 'claimed' })
    })
    return out
  }, [])
}

function gotOf(page, rows, more) {
  const d = page.data, own = buildFinishMedals({ ending: page._endingBadge, allDone: !!d.allDone, reward: page._themeReward, won: page._wonMedals, nodes: d.nodes, theme: themeMedals(d.themeBag) })
  const badges = own.map((m) => ({ name: m.name, image: m.img })), rewards = rewardsOf(rows), total = above(more && more.badgeTotal), cards = ((more && more.cards) || []).filter((c) => c && c.name)
  return Object.assign({}, badges.length ? { badges } : null, rewards.length ? { rewards } : null, total ? { badgeTotal: Math.max(total, badges.length) } : null, cards.length ? { cards } : null)
}

/** 护照里那张路线卡，画法在护照的分包里：要它的时候护照正要出来。画不成回空，那一页就不出 */
const cardOf = (page, look) => Promise.resolve().then(() => require.async('../../../subpackagePass/run-passport/lib/card.js')).then((m) => m.cardOf(page, look)).catch(() => '')
module.exports = { sumOf, gotOf, rewardsOf, cardOf }
