'use strict'
// 角落里的宠物：故事页什么时候叫它做什么（网页 proto/run/site/pet.js:28-51、174-182）。它自己怎么动在 run-pet 里。
// 只有 dice.on 时由 dice-run.js 建。guide 是纯逻辑，钟和宠物都从外面给，能在 node 里测。
const { meters } = require('./play-topbar.js')
const { canAutoArrive } = require('./play-accuracy.js')
const { isStaleFix } = require('./play-location-once.js')
const { id } = require('./orient-score-view.js')
const { alignRows } = require('./story-rows.js')
const { petBar, lum } = require('./dice-bar.js')

const STOP = 420        // 手停这么久，脚也停
const SLEEP = 22000     // 这么久没人理就趴下
const NEAR = 90         // 还剩这么多米开始闻
const BEAT = 120        // 滑的时候最多多久叫它一次
const ENTER = 2700      // 走进来 1.4 秒、戳一下 1.2 秒
// 下一站那样东西的整张图：地址在公共清单的 PROP_BASE（宠物组合进来才有），没有就不放图、不留位置。会动的几样，整张的名字多一截 -all
const ALL = 'boat clock gate gramo meter projector radio robot safe seal sign telegraph tree well'.split(' ')
const propPic = (base, id) => base + 'pic/o-' + id + (ALL.includes(id) ? '-all' : '') + '.webp'
const HIDE = 'opacity:0'
const ROOM = 'position:relative;box-sizing:border-box;min-height:84px;padding-right:104px;display:flex;align-items:center;'   // 网页 hands.css:160
const LEFT = 'transform:translateX(calc(-50vw + 88rpx - 50%));'   // 「边走边听」收成小圆后去左边 46 像素，不和它挤（网页 pet.css:60）

const LOW = 'bottom:50rpx;'   // 离屏底 26 像素，不再加安全区：正文收边（playrun/story/page-edges.js PILL）、宠物的话让不让它，都按这个高度算

/** pet(方法, 参数)；line(哪一类) 给一句写好的话 */
function guide({ now, later, drop, pet, line, wait }) {
  let on = false, busy = 0, quiet = now(), moved = -1e9, skip = 0, beat = -1e9, asleep = false, pose = 'idle', leg = null, game = false, timer = 0, owed = false, due = 0, mute = 0
  const said = {}
  const plan = (ms) => { drop(timer); timer = later(settle, Math.max(20, ms)) }
  const act = (name, ms, text, hold) => { busy = now() + ms; pose = 'idle'; pet('act', [name, ms]); if (text) pet('say', [text, { ms: hold || 2800 }]); plan(ms + 20) }
  const steady = (name) => { if (pose !== name) { pose = name; pet('act', [name]) } }
  const once = (k, name, ms, kind, hold) => { const id = leg.stop + k; if (said[id]) return false; said[id] = 1; act(name, ms, line(kind), hold); return true }

  /** 走近下一站：半路说一句，90 米闻，到了欢呼。每站各一次 */
  function remind() {
    if (!leg || game) return false
    if (leg.here) return once('c', 'cheer', 1900, 'here')
    if (leg.m == null) return false
    if (leg.m <= NEAR) return once('b', 'sniff', 3200, 'near')
    return leg.m < leg.m0 * 0.5 && once('a', 'talk', 1900, 'walk', 3600)
  }
  function settle() {
    const t = now()
    if (!on) return
    if (t < Math.max(busy, mute)) { plan(Math.max(busy, mute) - t); return }
    if (owed && t < due) { plan(due - t); return }
    if (wait && wait()) { plan(300); return }   // 徽章、获得提示先演完，它再开口
    if (owed) { owed = false; act('cheer', 2800, line('ok')); return }
    if (remind()) return
    if (t - moved < STOP) { plan(moved + STOP - t); return }
    if (t - quiet >= SLEEP) { asleep = true; steady('sleep'); return }
    steady(!game && leg && !leg.here && leg.m != null && leg.m <= NEAR ? 'sniff' : 'idle')
    plan(quiet + SLEEP - t)
  }
  const look = () => { if (on && !asleep && now() >= busy) settle() }
  return {
    /** 它在屏上了。first：这一局头一回，从右边走进来 */
    show(first) { on = true; asleep = false; pose = 'idle'; quiet = now(); busy = 0; if (first) { busy = now() + ENTER; pet('enter', [{ from: 'right' }]) } plan(first ? ENTER : 20) },
    hide() { on = false; drop(timer) },
    scroll() {
      const t = now()
      if (!on || t < skip) return
      moved = quiet = t; asleep = false
      if (t < busy) return
      if (t - beat >= BEAT) { beat = t; pose = 'idle'; pet('act', ['walk', STOP]) }
      plan(STOP)
    },
    /** 点了页面任何地方 */
    touch() {
      if (!on) return
      quiet = now()
      if (asleep) { asleep = false; steady('idle'); if (!game && quiet >= mute) pet('say', [line('wake')]) } else if (quiet >= busy && pose === 'idle' && quiet - moved >= STOP) pet('act', ['idle'])
      if (quiet >= busy) plan(STOP)
    },
    leg(next) { leg = next; look() },
    /** 做完一站：0.35 秒后欢呼，页面自己滚的 0.9 秒不算 */
    done() { skip = now() + 900; quiet = now(); asleep = false; owed = true; due = now() + 350; if (on) plan(Math.max(350, busy - now())) },
    /** 正文里的声音在说：这么久不冒话，说着的收掉，该说的排到后面 */
    hush(ms) { mute = now() + ms; if (on) { pet('hush', []); plan(ms) } },
    skip(ms) { skip = now() + ms },
    game(v) { if (game !== v) { game = v; look() } },
  }
}

/** 离下一站多远。下一站不在这一章、没有下一站、没有定位：都是 null */
function distance(d, loc) {
  const n = d.nextNode, ch = d.chapter || {}
  if (!n || d.allDone || ch.ending || (n.chapterId != null && ch.id != null && String(n.chapterId) !== String(ch.id))) return null
  const here = d.flowCompass.state === 'here', lat = +n.lat, lng = +n.lng
  if (!loc || !lat || !lng) return { id: n.nodeId, m: null, here }
  const raw = meters({ lat: +loc.latitude, lng: +loc.longitude }, { lat, lng })
  return { id: n.nodeId, m: Math.round(raw), here, canShow: canAutoArrive(loc.accuracy) && !isStaleFix(loc) && raw <= 20 }
}

// 头像从待机图第 17 格裁脸：脸框左上角 x y、边长，按一格 340×360 算。阿蓬的数照网页 pet.css:10；另外四只对着 dice/pet-art 的待机图量的
const FACE = { peng: [93, 88, 160], douya: [102, 86, 135], gudu: [103, 142, 134], mashu: [93, 147, 155], mian: [104, 150, 140] }
/** 底和圆角照网页 pet.css:10-12：圆的，城市主题是 8 像素圆角 */
function faceStyle(pet, url, look) {
  const [x, y, s] = FACE[pet], p = (n) => (n * 100).toFixed(2) + '%'
  return `background-color:#E9D9B8;background-image:url(${url});background-position:${p(x / (2720 - s))} ${p((720 + y) / (1440 - s))};background-size:${p(2720 / s)} ${p(1440 / s)};${look === 'cyber' ? 'border-radius:8px' : ''}`   // ds-ok 头像的底，网页写死的 #e9d9b8
}

// 在故事页合并已知内容。只给问话区选项和核对用的字段，不传物品原文、未领内容或发奖配置。
function askChoices(run, theme, nameOf) {
  const text = v => typeof v === 'string' && v.trim()
  const bag = Array.isArray(run.items) ? run.items.filter(x => x && x.in === 'bag' && !x.pending &&
    text(x.id) && Number.isInteger(x.stop) && x.stop > 0 && text(x.name)) : []
  const choices = bag.map(x => {
    const same = bag.filter(b => b.name === x.name)
    const here = same.filter(b => b.stop === x.stop)
    let t = same.length > 1 ? x.name + ' · ' + x.stop : x.name
    if (here.length > 1 && (x.from || here.filter(b => !b.from).length > 1)) {
      const origin = here.filter(b => b.from === x.from).length === 1 && { ask: '问话', part: '零件', touch: '触摸' }[x.from]
      t += ' · ' + (origin || here.indexOf(x) + 1)
    }
    const part = x.from === 'part', stat = nameOf(x.stat), at = '第' + x.stop + '站'
    const use = part ? at + '用的零件。' : stat && x.d > 0 ? stat + ' +' + x.d : '留作纪念吧。'
    return { i: [x.stop, x.from, x.id].join(':'), label: t, t: '出示「' + x.name + '」',
      key: JSON.stringify([x.stop, x.from, x.id, x.name, x.stat, x.d]),
      say: '还记得这件东西吗？', back: [
        { t: '哪儿来的？', say: at + (part ? '挖到的。' : x.from === 'ask' ? '聊着聊着拿到的。' : x.from === 'touch' ? '摸到的。' : '拿到的。') },
        { t: part ? '在哪儿用？' : stat ? '能补什么？' : '能用掉吗？', say: use }
      ] }
  })
  choices.push(...theme)
  const { clue, side } = run
  if (text(clue)) choices.push({ i: 'clue', key: 'clue:' + clue, t: '线索说了什么？', say: clue })
  if (side && side.done === true && text(side.gift)) choices.push({ i: 'side', key: 'side:' + side.gift, t: '支线留下了什么？', say: side.gift })
  return choices
}

/** page 故事页；put 写 dice.*；soon 给分包入口带出来的 petKit（句子、东西的名字、地的颜色、图的网址） */
function create(page, put, soon) {
  let cheered = 0   // 刚从题里回来，已经替这一站高兴过了
  let K, lines, last, run, key, closing, tucked, dead, scene = '', first = true, turn = 0, sheet = false, want = false   // want：点了头像，总控这会儿还不能开（成品图在往回飞），记着
  try { tucked = !!wx.getStorageSync('dice.pet.tuck') } catch (e) { tucked = false }   // 上次收着，这次进来还收着（run-pet 存的）
  const m0 = {}   // 每一站头一次量到有多远，当这一段的全长
  const seen = {}   // 每一站最后一次量到的：定位丢了接着用，不忽然变成到了
  const got = {}   // 这一趟捡到过哪几站的零件。和网页一样只记在手机里，关掉就忘
  const timers = new Set(), d = () => page.data.dice
  const later = (f, ms) => { const id = setTimeout(() => { timers.delete(id); f() }, ms); timers.add(id); return id }
  const drop = (id) => { clearTimeout(id); timers.delete(id) }
  const part = (id) => page._diceStage && page._diceStage.selectComponent(id)
  const still = () => page.data.reducedMotion, calm = () => (still() ? 'transition:none' : '')
  const pet = (name, args) => { const c = scene === 'story' && part('#pet'); if (c && c[name]) { last = c; c[name](...args) } }
  const g = guide({ now: Date.now, later, drop, pet, line: (k) => (lines ? lines(k) : ''),
    wait: () => !!(page._chapterBlocked && page._chapterBlocked()) || page.data.badgeNextHeld || !!page.data.storyCue || !!page._gainTimer || !!page._stampFly })

  /** 设置、背包这些浮在宠物模式上面时，它停在那一格；收起来接着走。开关面板的地方很多，所以在宠物模式里每 0.1 秒看一眼 */
  function watch(mine) {
    if (mine !== turn) return
    const offer = (d().page.petMode || {}).offer
    if (offer && (!page._loc || isStaleFix(page._loc) || offer.session !== askSession() || offer.themeVersion != null && !currentBag())) locate()
    const c = part('#run-pet-mode'), p = page.data, on = !!(p.pSheet || p.themeBackpackOpen || p.leavePop?.show || ['charOv', 'helpPanel', 'journeyRewards'].some((k) => (p[k] || {}).show))
    if (c && c.freeze) c.freeze(on)
    heard()
    topBar(true)
    later(() => watch(mine), 100)
  }

  /** 手机状态栏的字：宠物模式里看地面顶上亮不亮，黑白两个挑对比高的（不低于 4.5）；出来照旧 */
  function topBar(on) {
    const l = on && K && K.tones ? lum(K.tones(d().look, d().pal).top) : null
    page._petLight = l == null ? null : (l + 0.05) / 0.05 >= 1.05 / (l + 0.05)
    if (page._syncStatusBar) page._syncStatusBar()
  }

  /** 正文朗读：进宠物模式停下，回来接着读；owe 是还欠着它没接着读，玩家自己说了停、说了讲就按他的 */
  let owe = false
  const sound = () => page._storyNarration, voice = () => { const s = sound(); return s && s.held() ? (s.playing() ? 'on' : 'off') : '' }
  function heard() { const m = d().page.petMode || {}; if (scene === 'pet' && (m.voice || '') !== voice()) setPage({ petMode: { ...m, voice: voice() } }) }
  function retell() {
    const s = sound(), rows = (page.data.chapterParas || []).filter((p) => p && p.narrationVoice).map((p) => ({ key: p.voiceKey, url: p.narrationVoice })), i = rows.findIndex((r) => r.key === s.held())
    if (i < 0) { s.resume(); return }
    s.stop(); s.reveal(rows.slice(i), true)
  }
  function tell(what) {
    if (!voice()) return
    owe = false
    if (what === 'again') retell(); else sound()[what === 'pause' ? 'pause' : 'resume']()
    heard()
  }
  /** 这一章走完了：停在正文最后。没排出来的行量不准，过一会儿没人碰就再对一次 */
  function toEnd(more) {
    const t = Date.now()
    page.createSelectorQuery().select('.chfull__scroll').fields({ node: true, size: true, scrollOffset: true }).exec((r) => {
      const b = r && r[0], top = b ? b.scrollHeight - (page.data.tail || 0) - b.height : 0
      if (dead || !b || !b.node || !b.node.scrollTo || !(top > 0)) return
      if (Math.abs(top - b.scrollTop) > 2) { const o = { top, animated: !still() }; if (page._storyTo) page._storyTo(b.node, o); else { page._q332?.('scrollTo','dice-pet',o.top); b.node.scrollTo(o) } }   // 列表锁着直接滚会归零
      if (more) later(() => { if (scene === 'story' && !((page._storyTouchAt || 0) > t)) toEnd() }, 900)
    })
  }

  /** 宠物模式里点「回到故事」：滚到这一站；quiz 是刚玩完回来的，两块画布收掉以后开题 */
  function toStop({ go, quiz }) {
    // WebView 普通返回由正文恢复读点，只有玩完要开题才主动去站卡。
    if (page.data.sky || quiz) toEnd()
    if (quiz) later(() => openStop(go, 0), 350)
  }
  /** 走卡上「到了」那个入口（goStop）。只开已经到了的、有玩法的：没到的不开、不发到站请求 */
  function openStop(stop, tries) {
    const c = part('#run-pet-mode'), p = page.data
    if (dead || scene !== 'story') return
    if (c && c.data.on) { if (tries < 10) later(() => openStop(stop, tries + 1), 100); return }
    const n = p.nextNode && (p.nodes || []).find((x) => String(x.nodeId) === String(p.nextNode.nodeId))
    if (!n || !n.hasTemplate || stop !== (run.leg ? run.leg.stop : run.road.now) || (run.zero || []).length || (p.advancedPlay || {}).show) return
    if (!n.arrived) return   // 没点过「我到了」：停在那张卡片，等玩家自己点（开题那条路会记到站）
    page.goStop(n.nodeId)
  }

  const who = () => (run && run.pet) || d().pet
  const setPage = (more) => put({ page: { ...d().page, ...more } })

  /** 名字、头像、句子都按这一局的那一只来 */
  function dress() {
    const id = K && K.pets.idOf(who())
    if (!K || d().who === id) return
    lines = K.pets.createLines(id)
    put({ who: id, name: K.pets.PETS[id].name, face: faceStyle(id, K.art.petArt(id, 'idle', 'small').url, d().look) })
  }
  soon.then((kit) => { if (dead || !kit) return; K = kit; dress(); locate(); paper(); if (scene === 'pet' && !closing) petHeader() }, () => {})

  // 只保留本次问话可出示的摘要。退出只退订，背包操作仍由背包确认。
  let receipt, waiting, unsubscribe, revision = 0, owner, generation, topic, activity
  function askSession() {
    if (dead || scene !== 'pet' || !run || run.enabled !== true || !run.leg || run.leg.play !== 'ask' ||
        !page._playOwner || owner !== page._playOwner || generation !== (page._playLoginContext || {}).generation ||
        topic !== String(page.data.topicId) ||
        activity !== String(page.data.activityId || 0) || !page._isPlayAccountCurrent() || !page._routeState) return ''
    const session = id(run.sessionId)
    return session === id(page._routeState.sessionId || page._serverRunKey) ? session : ''
  }
  function currentBag() {
    return receipt && page._routeState && receipt.version >= run.stateVersion && receipt.version >= page._routeState.version
  }
  function stopItems() {
    if (unsubscribe) unsubscribe()
    unsubscribe = receipt = waiting = null
  }
  function syncItems() {
    if (!page._watchBagItems || !page.refreshThemeBackpack) return
    if (!unsubscribe) unsubscribe = page._watchBagItems((items, reading) => {
      waiting = reading && currentBag() ? visibleItems().map(q => q.key) : null
      if (receipt) revision++
      receipt = items
      locate()
    })
    page.refreshThemeBackpack()
  }
  function visibleItems() {
    if (!currentBag()) return []
    return receipt.items
      .map(({ id, name, quantity }, i, all) => ({
        i: 'theme:' + id + ':' + revision, key: JSON.stringify([id, name, quantity, receipt.version]),
        t: name + ' · 主题' + (all.some((x, j) => j !== i && x.name === name) ? i + 1 : ''),
        say: '还记得这件东西吗？', back: [{ t: '还有几件？', say: '背包里还有 ' + quantity + ' 件。' }]
      }))
  }

  /** 走到哪了：告诉角落里的它，也告诉宠物模式 */
  function locate() {
    if (!run) return
    const at = distance(page.data, page._loc), l = run.leg, stop = l ? l.stop : run.road && run.road.now
    if (at && at.m != null) { m0[at.id] = Math.max(m0[at.id] || 0, at.m, 1); seen[at.id] = at }
    const over = !at && !!(page.data.allDone || (page.data.chapter || {}).ending || page.data.nextNode || run.road && run.road.over)
    const sticker = at && l ? [run.sessionId, at.id, l.paper, l.thing].join('|') : ''
    if (sheet !== sticker) {
      drop(paste)
      const delay = sheet || Date.now() - cheered < 500 ? 350 : 500
      sheet = sticker
      if (K) put({ at: 0 })
      paste = sticker && later(() => { paste = null; paper() }, delay)
      paper()
    }
    g.leg(at && { stop: at.id, m: at.m, m0: m0[at.id] || 0, here: at.here })
    const near = at && (at.here ? at : seen[at.id] || { m: null, here: true })   // 一次都没量到过：宠物模式里算到了，小游戏开得了；只管它，不记到站
    const leg = at && stop ? { ...l, stop, carry: l?.paper || '', m: near.m, m0: m0[at.id] || null, arrived: near.here, turn: page.data.flowCompass.needle ?? null,
      got: !!got[run.sessionId + '-' + stop] || (run.deeds || []).includes(stop), done: (run.deeds || []).includes(stop) } : null
    // 旧小游戏可沿用上次距离，新增出示和追问必须有当前站的距离。
    const session = askSession()
    if (!session) receipt = waiting = null
    let offer = null
    if (session && at && at.canShow && id(at.id) && run.road && id(at.id) === id(run.road.nodeId)) {
      const theme = visibleItems()
      offer = { session, stop, waiting, themeVersion: theme.length ? receipt.version : null,
        items: askChoices(run, theme, page._diceKit.panelItems.nameOf) }
    }
    // nextNode 是精简卡片。只带当前站的题型，不把整份配置送进宠物模式。
    let defaultKind = ''
    if (leg && !page.data.carol && !('leg' in run) && run.road?.nodeId && String(at.id) === String(run.road.nodeId)) {
      const node = (page.data.nodes || []).find(n => String(n.nodeId) === String(at.id))
      const c = node?.advancedConfig
      if (node) defaultKind = c?.photoCheck?.enabled ? 'photoCheck' : c?.branch?.enabled ? 'branch' : 'other'
    }
    setPage({ petMode: { ...d().page.petMode, bar: true, inStory: true, leg, offer, over, defaultKind } })
  }

  /** 它头上那张纸：这一趟送的是什么。本章没有下一站就不顶 */
  let paste
  function paper() {
    if (!K) return
    const l = run && run.leg, at = sheet && !paste && distance(page.data, page._loc)
    pet('carry', [at && l && l.paper ? K.paper(l.paper) : ''])
    if (at && l && l.thing && K.art.PROP_BASE) put({ at: at.id, obj: propPic(K.art.PROP_BASE, l.thing), what: K.things.ON[l.thing], room: ROOM })
  }
  /** 先透明，下一拍再按给的样子淡进来 */
  function fadeIn(s) {
    const mine = turn
    put({ fade: calm() || HIDE })
    if (!still()) later(() => {
      if (mine === turn && !(scene === 'pet' && closing)) put({ fade: (scene === 'pet' ? 'opacity:1;' : '') + 'transition:opacity ' + s + 's' })
    }, 40)
  }
  /** 宠物模式自己的那一排（玩着的时候的 ✕、一句提示）让到页面顶栏下面，不叠在一起 */
  function under(mine, tries) {
    const c = part('#run-pet-mode'), top = page.data.chrome.contentTop + 64
    if (mine !== turn || tries > 20) return
    if (c && c.data.on) c.setData({ top }); else later(() => under(mine, tries + 1), 16)
  }
  /** 它的画布已经拿走了，用一张不动的图替它淡出：同屏不多开一块画布 */
  function ghost() {
    if (still() || !K) return
    const s = `background-image:url(${K.art.petArt(who(), 'idle', 'small').url});${tucked ? 'transform:translateX(92px) rotate(-16deg);' : ''}`   // 收着的样子照网页 hands.css:148
    put({ ghost: s }); later(() => put({ ghost: s + 'opacity:0;transition:opacity .25s' }), 34); later(() => put({ ghost: '' }), 400)
  }
  // 滚停和换站、换章都从这里过。Skyline 列表可能下一拍才挂好，上一站收高还要 24 + 500ms。
  let recheck
  function avoid() {
    if (dead || scene !== 'story' || page.data.carol || !page.data.chapterFull) return
    pet('avoid', [])
    drop(recheck)
    const mine = turn
    recheck = later(() => {
      if (mine === turn && !page._playDisposed && !page._themeHidden) pet('avoid', [])
    }, still() ? 160 : 550)
  }
  /** 章首的门还盖着、字还在一个个写：等写完它再走进来 */
  function arrive(mine, tries) {
    if (mine !== turn || scene !== 'story' || page._playDisposed) return
    const ready = K && part('#pet')
    if (page.data.chEnter || (page.data.chapterGate || {}).show || page._chEnterPending || !ready) {
      if (!ready && tries === 5) put({ fade: calm() })   // 安静的站没有它：别把提示条也一起藏着
      later(() => arrive(mine, tries + 1), tries > 20 ? 1000 : 200)
      return
    }
    paper()
    avoid()
    g.show(false)
    if (first) { first = false; put({ fade: calm() }) }
  }
  /** 收起来没有：它自己不说，趁它还在的时候记下，下次挂上时给回去 */
  function keep() { if (last) setPage({ petAt: { tucked: tucked = !!last.data.tucked } }) }
  function petHeader() {
    if (K) put({ ...petBar(K.ink.bar(d().look, d().pal), d().look), hud: 'is-pt' })
  }
  // 朗读段优先。Skyline 只量已渲染行，按 id 找回段落，不能按返回数组的下标猜。
  let reading
  function resumeReading(mark) {
    if (!mark || !page.createSelectorQuery) return
    const mine = turn, touched = page._storyTouchAt
    const current = () => !dead && mine === turn && reading === mark && scene === 'story' &&
      page._storyTouchAt === touched && page.data.chapter?.id === mark.chapter
    later(() => {
      const rows = page.data.chapterParas
      if (!current() || !rows?.length) return
      const visible = page._skyLineIds && page._skyLineIds(rows, true)
      const ids = visible?.length ? visible : null
      const q = page.createSelectorQuery().select('.chfull__scroll').fields({ node: true, rect: true, size: true, scrollOffset: true })
      if (ids) ids.forEach(id => q.select('#' + id).boundingClientRect())
      else q.selectAll('.chfull__para').boundingClientRect()
      q.exec(r => {
        const b = r && r[0]
        if (!current() || !b?.node?.scrollTo || !(b.height > 0)) return
        const list = alignRows(rows, ids ? r.slice(1).filter(Boolean) : r[1], true)
        const top = b.top || 0, height = wx.getWindowInfo && wx.getWindowInfo().windowHeight
        const aim = height ? height * .38 : top + b.height * .38
        const held = mark.key && list[rows.findIndex(p => p.voiceKey === mark.key)]
        const line = held || list.find(p => p && p.bottom > top + b.height * .22 && p.top < top + b.height)
        if (!line) return
        const from = b.scrollTop < 1 && page._storyTop > 0 ? page._storyTop : b.scrollTop
        const target = Math.max(0, Math.min(b.scrollHeight - b.height, from + line.top - aim))
        if (!(Math.abs(target - from) > 2)) return
        const opt = { top: target, animated: !still() }
        if (page._storyTo) page._storyTo(b.node, opt)
        else { page._q332?.('scrollTo','dice-pet',opt.top); b.node.scrollTo(opt) }
      })
    }, 16)
  }
  function view(v) {
    const was = scene, to = v.scene === 'quiz' && v.step === 'leave' ? 'story' : v.scene   // 成品图还在往回飞，它已经在角落里了
    if (to === was) return
    turn += 1
    if (was === 'story') { g.hide(); keep() }
    scene = to
    if (was === 'story' && /duel|pet|quiz/.test(scene)) ghost()
    dress()
    if (scene === 'pet') {
      if (askSession()) { locate(); syncItems() }
      reading = page.data.sky && page.data.chapter && { chapter: page.data.chapter.id, key: sound()?.held() }
      closing = false; owe = voice() === 'on'
      if (owe) sound().pause()
      heard()
      petHeader()
      put({ soft: still() ? '' : 'transition:opacity .3s;' })
      fadeIn(0.45); under(turn, 0); watch(turn)
    } else if (was === 'pet') {
      stopItems()
      topBar(false); put({ bar: '', backFx: '' })
      if (scene === 'story') resumeReading(reading)
      g.skip(1200); later(() => put({ soft: '' }), 400)
      if (owe) later(() => { if (scene === 'story' && voice() === 'off') sound().resume() }, 300)
      owe = false
    }
    if (scene === 'story') { if (first) put({ fade: calm() || HIDE }); else if (was !== 'ball' && v.scene !== 'quiz') fadeIn(0.3); arrive(turn, 0) } else if (scene !== 'pet') put({ fade: calm() })
    pill()
  }

  const keepTap = (on) => { if (want !== on) { want = on; put({ held: on }) } }
  /** 点头像。总控没马上开的只记一次，它能开了自己进；中途按了返回、去做别的就作废 */
  function open() {
    if (scene === 'story') { page._diceStage.tell('pet-open'); keepTap(scene === 'story') }
  }
  /** 总控说到哪一场了：等着的那一下这时候再试一次，还不行就算了 */
  function told(v) {
    view(v)
    if (!want) return
    if (scene !== 'story') keepTap(false)
    else if (v.scene === 'story') later(() => { if (want && scene === 'story') { page._diceStage.tell('pet-open'); keepTap(false) } }, 0)
  }
  /** 回故事：先一起淡，再让它自己收 */
  function close() {
    keepTap(false)
    const c = part('#run-pet-mode')
    if (closing) return true
    if (scene !== 'pet') return false
    page._q332?.('petClose')
    if (!c || !c.data.on) { closing = true; const mine = turn; later(() => { closing = false; if (mine === turn) close() }, 40); return true }   // 刚点开，它还没挂好：等它好了再收，不问要不要离开
    if (c.chatFold) c.chatFold()
    if (still()) return c.back() === true
    closing = true
    put({ fade: HIDE + ';pointer-events:none;transition:opacity .45s', veil: false, bar: '', backFx: '', hud: '' })   // 顶栏马上换回故事那一条，和网页一样
    later(() => { closing = false; if (scene === 'pet') c.back() }, 450)
    return true
  }
  /** 「获得」和背包的排同一队：宠物模式盖着时挂在它上面这一份，走完清掉（罗盘卡看见它还在就不出来） */
  page._gainOver = (card) => { if (card ? scene !== 'pet' : !page.data.dice.got) return false; put({ got: card }); return true }
  /** 题还开着、收着题，或者得星掉心正在演：「获得」等它们完了再出，同一刻只演一样 */
  page._gainBusy = () => { if (page.data.badgeNextHeld || page.data.storyCue || page._stampFly) return true; const c = page._diceStage, f = c && c.data.d && c.data.d['run-feel']; const m = scene === 'pet' && part('#run-pet-mode'); return !!c && (page.data.dice.scene === 'quiz' || !!(f && f.event)) || !!(m && m.busy && m.busy()) }
  function take({ stop, part: id, art }) {
    got[run.sessionId + '-' + stop] = 1
    const n = K && K.things.PN[id]
    const b = page.data.themeBag || {}
    if (n) page._showGains([{ t: '获得 ' + n, s: b.capacity > 0 && b.used >= b.capacity ? '背包满了，先放在待领取' : '第 ' + stop + ' 站用 · 已装进背包', g: n[0], ...(art ? { art } : null) }])   // 页面原来那一份在 Skyline 里会被宠物模式压住，这一份挂在它上面
    locate()
  }
  /** 「边走边听」：看故事时收成小圆就去左边，别的场面不出来；做题时页面自己把它淡掉（网页 run.css:29） */
  function pill() {
    const w = page.data.walkPill, ms = !/^(story|read|quiz)$/.test(scene) ? 'visibility:hidden;' : LOW + (w.min || w.held ? LEFT : '')
    if (w.on && (w.ms || '') !== ms) page.setData({ 'walkPill.ms': ms })
  }
  return {
    view: told, hush: g.hush, locate, open, close, pill,
    back() {
      if (scene !== 'pet' || page.data.carol) return close()
      const c = part('#run-pet-mode')
      if (c && c.chatFold) c.chatFold()
      page.setData({ 'leavePop.show': true, 'leavePop.keep': true })
      return true
    },
    bag: () => page.openThemeBackpack(),
    run(next) {
      const k = next && next.road ? next.road.now + ',' + next.road.over : key, moved = key && k !== key
      const before = askSession(), previous = run && run.stateVersion
      if (!next || !run || next.sessionId !== run.sessionId) {
        stopItems()
        revision = 0
        owner = page._playOwner
        generation = (page._playLoginContext || {}).generation
        topic = String(page.data.topicId)
        activity = String(page.data.activityId || 0)
      }
      run = next; key = k
      dress(); locate(); paper()
      const session = askSession()
      if (!session) stopItems()
      else if (before !== session || previous !== run.stateVersion && !currentBag()) syncItems()
      if (scene === 'story') keep()
      if (moved && Date.now() - cheered > 5000) g.done()
    },
    /** 成品图起飞，不等服务器那份回来（网页 JN.done 里就叫了） */
    landed() { cheered = Date.now(); g.done() },
    page(type, p) { if (type === 'pet.take') take(p); if (type === 'pet.story') tell(p.do); if (type === 'pet-done') { setPage({ petMode: { ...d().page.petMode, snack: p.snack } }); if (p.end || p.go != null) reading = null; if (p.end) toEnd(true); else if (p.go != null) toStop(p) } },
    avoid,
    scroll() { pet('avoid', []); g.game(!!(page.data.advancedPlay.inline && page.data.playKit.kit)); g.scroll(); pill() },
    touchstart() { g.touch() },
    free() { dead = true; stopItems(); if (page._petLight != null) topBar(false); g.hide(); timers.forEach(clearTimeout); if (page.data.walkPill.ms && !page._playDisposed) page.setData({ 'walkPill.ms': '' }) },
  }
}

module.exports = { create, guide, distance, faceStyle, propPic, askChoices, FACE, LEFT }
