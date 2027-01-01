'use strict'
// 新装的手机第一次点，后面要的两个大分包，票夹停好时就在后台取。票飞起来用不着它们（要的那一小块在 ../run），飞的时候接着取（wallet.js）。
// 图不在这儿等：票夹那半备好的时候，故事页要的图也都下来了（末世 MAPS.back 都在 MAPS.front 里，宠物是同一张）。
const SLICE = 8
const RETRY = 1000   // 没取到，隔这么久自己再取一次
// 小程序按需取普通分包只有 require.async；取里头一份小的，整个分包就下来了
const PACKS = {
  play: () => require.async('../../pages/play/utils/reading-motion.js'),   // 它没到就换页，微信会盖「加载中」再黑一阵
  warm: () => require.async('../../pages/play/utils/warm.js'),
  kit: () => require.async('../../pages/playkit/utils/reading-motion.js'),
  run: () => require.async('../../pages/playrun/entry.js'),
}
const asked = {}, here = {}, started = {}
const STALE = 20000   // 与票夹等分包的时限相同；平台一直不回调，下次点击也要能重新取

/** 取一个分包 → Promise<到了没有>。到了的、正在取的不再取，没取到的下次再问会重新取 */
function pack(name) {
  if (asked[name] && (here[name] || Date.now() - started[name] < STALE)) return asked[name]
  started[name] = Date.now()
  const one = () => { try { return PACKS[name]() } catch (e) { return Promise.reject(e) } }
  const job = one().catch(() => new Promise((f) => setTimeout(f, RETRY)).then(one)).then(() => (here[name] = true), () => {
    if (asked[name] === job) asked[name] = null
    return false
  })
  return (asked[name] = job)
}
/** 故事页的代码先跑好，一次最多占 SLICE 毫秒，rest() 让一帧。跑过的不再跑；哪一份抛错都不管，进了故事页它自己会报 */
let todo = null, warmed = false
async function warm(rest, active) {
  if (!todo) { const list = await PACKS.warm().catch(() => null); if (!list) return; todo = todo || list.slice() }   // 分包没到：下次再跑
  if (active && !active()) return
  for (let t = Date.now(); todo.length;) {
    if (Date.now() - t >= SLICE) {
      await rest()
      if (active && !active()) return
      t = Date.now()
    }
    try { const f = todo.shift(); if (f) f() } catch (e) { /* 进了故事页它自己会报 */ }
  }
  warmed = true
}
/** 手里有一张还没开局的掷骰票，票夹还没打开：先用到的先取，这一套的图、骰子的分包、故事页的分包。没取到不要紧，进票夹还会再取 */
async function fetch(json) {
  const { early, palOf } = require('./stuff.js'), look = lookOf(json)
  early({ style: look, who: require('../../utils/pet-choice.js').current(), kit: require('./run.js').kit(look), pal: palOf(json) })
  await Promise.all([pack('run'), pack('play')])
}
/** look_json → 哪一套，和票夹页的 lookStyle 一个口径 */
function lookOf(json) {
  let s = ''
  try { s = String((JSON.parse(json || '{}') || {}).style || '').toUpperCase() } catch (e) { s = '' }
  return ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER'].includes(s) ? s : 'STARDUST'
}
// 只下载角宠第一张小图，不建画布、不启动动作队列。
async function idle(pet) {
  try {
    const [images, art] = await Promise.all([require.async('../../pages/playrun/components/run-pet/store.js'),
      require.async('../../pages/playrun/skins/assets-manifest.js')])
    await images.store.get(art.petArt(pet, 'idle', 'small').url)
  } catch (_) { /* 舞台仍可按原路径取图 */ }
}

// 只省去屏外且高度确定的完成卡。下方已有一屏内容才替换，换行摘要和选项保留原排版。
// 两种高度沿用 story-stop 的 37 × 1.4 / 454 和下距 76.92。
function trim(d, cards) {
  if (!d.enterIn?.on || d.sky || d.carol || !d.dice.on || d.order !== 'gate' && d.order !== 'read') return
  const { windowWidth, windowHeight } = wx.getWindowInfo()
  const keep = windowHeight * 750 / windowWidth
  let below = 0
  const scan = rows => {
    for (let i = rows.length - 1; i >= 0; --i) {
      const row = rows[i]
      if (row.kind === 'text' && row.text) {
        // 只用全宽汉字估算最少行数，不用估值做占位。
        below += 65 * Math.max(1, Math.ceil((row.text.match(/[\u3000-\u9fff\uff01-\uff60]/g) || []).length / 19)) + 42
      }
      if (row.kind !== 'stopdone') continue
      const m = cards[row.nodeId]
      if (!m?.done || m.fold || m.told?.length || m.covered) continue
      const full = m.img || m.review || m.type && (m.bits?.length || m.holes?.length || ['branch', 'match', 'classify'].includes(m.type))
      if (!full && (m.addr || m.result || m.line || m.mapTitle)) continue
      const gap = full ? 530.92 : 128.72
      if (below >= keep) cards[row.nodeId] = { covered: true, gap }
      below += gap
    }
  }
  scan(d.chapterParas)
  for (let i = d.chapterPrior.length - 1; i >= 0; --i) scan(d.chapterPrior[i].items)
}

// 只传本地烘出的底图和主题色，票面和局数据不进样式。
const color = (style, palette) => require('../run/skins/index.js').skin(style.toLowerCase(), (palette || 'default').toLowerCase()).bg
async function prepare(style, record, active, step, show) {
  const data = record?.nodes || Promise.resolve(null)
  const run = record?.state || Promise.resolve(null)
  const fonts = async () => {
    const f = await require.async('../../pages/playrun/core/fonts.js')
    if (active()) await f.loadFonts(style.toLowerCase())
  }
  // 只拆本章到本站的文字，玩家变量、条件和已完成站仍由游玩页按本局解释。
  const prepareRead = async () => {
    const [reply, state, font] = await Promise.all([data, run, require.async('../../pages/play/utils/story-font.js')])
    const d = reply?.data, route = d?.routeState, r = state?.data, road = r?.road
    if (!active() || !route?.sessionId || String(route.sessionId) !== String(r?.sessionId) ||
        !r.enabled || r.phase !== 'PLAY' || !r.stat || !Array.isArray(r.zero) || r.zero.length ||
        !road?.nodeId || road.over || route.opening || !d.diceRun?.enabled || d.carol || Number(d.mode) !== 1) return
    const same = (a, b) => String(a) === String(b)
    const chapter = d.chapters?.find(c => same(c.chapterId ?? c.id, road.chapterId))
    if (!Array.isArray(chapter?.blocks) || !d.nodes?.some(n => n.done) ||
        !d.nodes.some(n => same(n.nodeId, road.nodeId) && same(n.chapterId, road.chapterId) && !n.done && !n.locked)) return
    const lines = new Map()
    for (const b of chapter.blocks) {
      if (b?.type === 'node' && same(b.nodeId, road.nodeId)) break
      if (b?.type === 'text' && !b.optional && b.content)
        lines.set(b.content, b.content.split(/\n+/).map(s => font.handPara(s.trim())))
    }
    record.draft = { lines, trim, seat: road.nodeId, chapter: road.chapterId, version: route.version }
  }
  const background = async () => {
    const [theme, world, story, nodes, state] = await Promise.all([
      require.async('../../pages/play/utils/theme-look.js'), require.async('../../pages/play/utils/proto-world.js'),
      require.async('../../pages/playrun/story/look.js'), data, run])
    if (!active()) return
    const d = nodes?.data
    const look = theme.normalizeLook(d?.look || { style })
    look.dice = true
    const id = state?.data?.road?.chapterId
    const i = d?.chapters?.findIndex(c => String(c.chapterId ?? c.id) === String(id)) ?? -1
    const pal = d?.chapters?.[i]?.atmospherePreset
    if (theme.PALETTES.some(([k]) => k === pal)) look.palette = pal
    const bg = color(look.style, look.palette)
    if (!world.handles(look)) return bg
    const weather = theme.chapterLook(look, Math.max(i, 0)).weather
    const url = await story.prepare(world, look, weather)
    const size = look.style === 'PAPER' ? 'calc(100% + 16px) 100%' : 'calc(100% + 64px) calc(100% + 64px)'
    return url ? bg + ' url("' + url + '") center/' + size + ' no-repeat' : bg
  }
  fonts().catch(() => null)
  await Promise.all([background().then(show).catch(() => null), prepareRead().catch(() => null), data.then(step), run.then(step)])
}

module.exports = { idle, prepare, color, fetch, lookOf, warm, get warmed() { return warmed }, pack, has: (name) => !!here[name], RETRY }
