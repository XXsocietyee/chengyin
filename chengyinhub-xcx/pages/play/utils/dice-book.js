// 护照要的这一局的数、得到的、路线卡图。只读结算面板和这一局现成的；没读到的键不出，不补 0
const { summarizePuzzleScores } = require('./play-puzzle-summary.js')
const { buildFinishMedals, themeMedals } = require('./finish-medals.js')
const { stillScale } = require('../../../utils/canvas-scale.js')
const LONG = 8000   // 路线卡画到这么久还没好，这一页就不出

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

const load = (cv, src) => new Promise((give) => {
  if (!src) { give(null); return }
  const im = cv.createImage()
  im.onload = () => give(im); im.onerror = () => give(null); im.src = src
})
const local = (url) => (/^https?:/i.test(url || '') ? new Promise((give) => wx.getImageInfo({ src: url, success: (i) => give(i.path), fail: () => give('') })) : Promise.resolve(url || ''))

/** 路线卡上半截：这一局走过的路，和大地图、分完点那张同一份画法。画不成就留底色 */
const TOP = 50, LOW = 250   // 上下让开卡上的字
function ground(page, card, road) {
  const dice = page.data.dice, far = page._flyUnder && page._flyUnder().far || {}, w = card.W / 2, h = card.H / 2
  if (!road.length) return Promise.resolve(null)
  return require.async('../../playkit/utils/route-still.js').then((still) => {
    const dpr = stillScale(w, h), cv = wx.createOffscreenCanvas({ type: '2d', width: Math.round(w * dpr), height: Math.round(h * dpr) })
    return local(far.src || far.tiny).then((p) => load(cv, p)).then((bg) => {
      still.drawRoute(cv.getContext('2d'), { w, h, dpr, look: dice.look, pal: dice.pal, stops: road.map((n) => ({ name: String(n.name || ''), state: n.done ? 'done' : 'todo' })), bg, pad: { top: TOP, bottom: LOW } })
      return cv
    })
  }).catch(() => null)
}

/** 原来分享的那张路线卡，离屏画好回本机路径；画不成回空 */
function cardOf(page, sum, quote) {
  const late = new Promise((give) => setTimeout(() => give(''), LONG))
  const paint = Promise.resolve().then(() => page._routeCardReady()).then(() => { const model = page._routeCardModel(''); return Promise.all([model, require.async('../../playkit/utils/route-card.js'), page._routeCardExtras(model), local(model.medalImg)]) }).then(([model, card, [code, city], medal]) => {
    const road = (page.data.nodes || []).filter((n) => !n.skipped)
    const full = Object.assign({}, model, { city: card.cardModel({ city }).city }, sum.km ? { big: String(sum.km) } : null, sum.minutes ? { time: sum.minutes + ' 分钟' } : null, quote && !model.quote ? { quote } : null)
    const cv = wx.createOffscreenCanvas({ type: '2d', width: card.W * 2, height: card.H * 2 }), g = cv.getContext('2d')
    g.scale(2, 2)
    return Promise.all([local(code).then((p) => load(cv, p)), load(cv, medal), ground(page, card, road)]).then(([qr, badge, map]) => {
      card.drawCard(g, full, 1, qr, map, badge)
      if (map) map.width = map.height = 0
      return new Promise((give) => wx.canvasToTempFilePath({ canvas: cv, fileType: 'jpg', quality: 0.92, success: (r) => give(r.tempFilePath), fail: () => give('') }))
    })
  }).catch(() => '')
  return Promise.race([paint, late])
}
module.exports = { sumOf, gotOf, rewardsOf, cardOf }
