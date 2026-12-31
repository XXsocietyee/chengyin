'use strict'
// story-page/kit.js 的真页面，再接上：真的 advanced-game（请求、版本、断网重发都是它自己的）、真的 q-shell（照 index.wxml 那一行挂）、现有玩法接口的假服务器。
// 假服务器只回接口里有的字段，答案不下发。手直接交题组件会交的那一份，其余都是真的。
const path = require('node:path'), fs = require('node:fs')
const base = require('../story-page/kit.js'), { component, sleep, now } = require('../story-page/mount.js')
const X = base.X, SHELL = path.join(X, 'pages/playrun/components/q-shell/index'), GAME = path.join(X, 'pages/play/components/advanced-game/index.js')
const { server, KINDS, same } = require('./server.js')

/** wxml 里那个标签的属性，按页面现在的数据算 */
const SRC = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8')
const calc = (e, d) => { try { return new Function('d', 'with(d){return (' + e + ')}')(d) } catch (x) { return undefined } }
function tag(name) {
  const m = new RegExp('(<view wx:if="\\{\\{([^"]*)\\}\\}" class="dice-stage[^>]*>)?<' + name + '\\s([^>]*?)/?>').exec(SRC), at = {}
  for (const a of m[3].matchAll(/([\w:-]+)="([^"]*)"/g)) at[a[1]] = a[2]
  return { cond: m[2], at }
}
const TAG = tag('q-shell')
/** 小程序的 advanced-game，照它自己的写法跑：observers 只有两条 */
function game(page, app) {
  let def; const was = global.Component; global.Component = (d) => { def = d }; global.getApp = () => app
  delete require.cache[GAME]; require(GAME); global.Component = was
  const g = Object.assign({}, def.methods); g.data = Object.assign(JSON.parse(JSON.stringify(def.data)), { show: false, node: null, activityId: '', topicId: page.data.topicId, preview: false, mock: false })
  g.setData = (p, cb) => { Object.keys(p).forEach((k) => { g.data[k] = p[k] }); if (cb) cb.call(g) }
  const on = { session: 'onAdvancedSession', ready: 'onAdvancedReady', close: 'onAdvancedClose', actionfail: 'onAdvancedActionFail', starterror: 'onAdvancedStartError', bgm: 'onAdvancedBgm' }
  g.triggerEvent = (n, detail) => { if (page[on[n]]) page[on[n]]({ detail }) }
  g.sync = () => { const a = page.data.advancedPlay || {}, k = a.show + '|' + ((a.node || {}).nodeId || ''); g.data.preview = !!page.data.isPreview; if (k === g.last) return; g.last = k; g.data.show = a.show; g.data.node = a.node; def.observers['show,node.nodeId'].call(g, a.show, (a.node || {}).nodeId) }
  return g
}

async function open(o) {
  o = Object.assign({ dice: false, topic: o && o.dice ? 1 : 9, kinds: ['choice'] }, o)
  const story = o.kinds.includes('story')
  let started = false
  const s = server(o), body = (d) => {
    if (!o.dice || story && started) d.routeState.sessionId = '71'; if (o.body) o.body(d)
    if (!o.placed) d.chapters.forEach((c) => c.blocks.forEach((b) => { if (b.type === 'node') b.locationRequired = false }))   // placed：真路线那样，站要走到，不是故事里的玩法
    d.nodes.forEach((n, i) => { const c = {}; [].concat(o.kinds[i % o.kinds.length]).forEach((k) => { c[KINDS[k] ? KINDS[k].seg : k] = { enabled: true } }); n.advancedConfigJson = JSON.stringify(c); if (o.question) n.question = o.question })
  }
  const w = await base.open(Object.assign({}, o, { body, serve: s.serve })), page = w.page, shell = { c: null }
  const look = o.lookClass || 'look--stardust'; page.data.lookClass = look
  w.srv = s; w.verdicts = []; w.game = game(page, w.app)
  const find = page.selectComponent
  page.selectComponent = (q) => (q === '#advancedGame' ? w.game : q === '#qShell' ? shell.c : find(q))
  // 量尺寸：正文每段给一个位置，别的都量不到
  page.createSelectorQuery = () => { const r = []; let all = ''; const q = { in: () => q, select: () => { all = ''; return q }, selectAll: (x) => { all = x; return q }, boundingClientRect: () => { r.push(null); return q }, scrollOffset: () => q, fields: () => { r.push(all === '.chfull__para' && !o.blind ? page.data.chapterParas.map((_, i) => ({ left: 24, top: 100 + i * 60, width: 342, height: 40, fontSize: '17px', lineHeight: '30px', fontWeight: '400', color: 'rgb(255, 255, 255)', opacity: '1' })) : null); return q }, exec: (f) => { setImmediate(() => f && f(r)) } }; return q }
  const draw = () => {
    if (!calc(TAG.cond, page.data) || o.noShell) { if (shell.c) { shell.c.gone(); shell.c = null } return }
    const pass = {}; Object.keys(TAG.at).forEach((k) => { if (!/^(id|bind)/.test(k)) pass[k] = JSON.parse(JSON.stringify(calc(TAG.at[k].slice(2, -2), page.data) ?? null)) })
    if (shell.c) { const diff = Object.fromEntries(Object.entries(pass).filter(([k, v]) => !same(shell.c.data[k], v))); if (Object.keys(diff).length) shell.c.setData(diff); return }
    const c = shell.c = component(SHELL, pass); if (!o.dead) c.onDead = () => {}; Object.keys(TAG.at).forEach((k) => { if (k.startsWith('bind:')) c.on[k.slice(5)] = (e) => page[TAG.at[k]](e) }); c.up()
  }
  const set = page.setData; let deep = 0, again = false
  page.setData = (p, cb) => { if (p.r5Verdict && p.r5Verdict.show) w.verdicts.push(p.r5Verdict); set(p, cb); again = true; if (deep) return; deep = 1; let n = 0; while (again && n++ < 50) { again = false; w.game.sync(); draw() } deep = 0 }
  // 到站：服务器收下，回执照现有的样子交给页面
  w.receive = (nodeId) => { const n = Number(nodeId) - 9000; w.arrived = (w.arrived || []).concat(n); if (o.dice) w.call('GET', '/dev/stop', { topicId: o.topic, stop: n, kind: [].concat(o.kinds[(n - 1) % o.kinds.length])[0] }); w.done.add(n)
    const st = (i) => (w.done.has(i) ? 'COMPLETED' : 'PLAYABLE'), next = [1, 2, 3, 4, 5, 6, 7, 8].find((i) => !w.done.has(i)); return { nodeId, done: w.done.size, firstTime: true, completionMode: 'SOLVED', routeState: { routeMode: 'LINEAR', status: next ? 'ACTIVE' : 'COMPLETED', sessionId: page._routeState.sessionId, version: w.done.size + 1, currentNodeId: next ? 9000 + next : null, recommendedNodeId: next ? 9000 + next : null, nodeStates: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((i) => [9000 + i, st(i)])), thoughts: [], opening: null } } }
  // 和 index.js 的 arrive 一样：判对那一刻先交的，回话交给页面收着，点了「继续」才办
  page.arrive = (nodeId) => {
    if (!page.beginArrivalWrite()) return
    const back = w.receive(nodeId)
    setImmediate(async () => {
      try {
        const r = page._quizSent === String(nodeId) ? await page._quizTook({ code: 200, data: back }) : { code: 200 }
        if (r.code === 200) page.onComplete(nodeId, back)
      } finally { page._arrivalWriteInFlight = false }
    })
  }
  Object.defineProperties(w, Object.getOwnPropertyDescriptors({
    /** 正开着的那个外壳：页面根上的，或者总控里的 */
    get shell() {
      if (shell.c?.live && shell.c.data.on) return shell.c
      const stage = w.stage.c, c = stage?.kids['q-shell']
      // 首掷就挂上画布，正文选择期间也在。只排除无题、不可见并已关闭的外壳。
      return c && (stage.data.d['q-shell'] || c.data.on || c._m.view().ph !== 'closed') ? c : null
    }, get root() { return shell.c },
    get kit() { return page.data.playKit || {} }, get ph() { const c = w.shell; return c ? c._m.view().ph : '' },
    old: () => { const k = page.data.playKit || {}; return !!k.kit && !k.quiz },
    read(n) { page._autoInline(9000 + n) }, card(n) { page.openKitStart({ currentTarget: { dataset: { nodeid: 9000 + n, origin: 'story' } } }) },
    at: (n) => w.until(() => w.paras().some((p) => p.kind === 'game' && String(p.nodeId) === String(9000 + n)), '故事铺到第 ' + n + ' 站', 6000),
    async start(n) {
      const inline = o.kinds[(n - 1) % o.kinds.length] === 'story'
      await w.at(n)
      if (inline) {
        if (page.data.chapterGate.show) page.continueChapterGate()
        await w.until(() => !page.data.chapterGate.show, '章门放行')
      }
      w.read(n); await sleep(60); page.onStoryTap({})
      if (inline) {
        await w.until(() => w.kit.told?.node === String(9000 + n) && w.kit.kit.writable, '正文能点', 6000)
        return
      }
      await w.until(() => w.ph === 'play', '题打开', 6000)
    },
    answer(a) { if (w.kit.told) return require('./told.js').pick(w, a.index); w.shell.onAnswer({ detail: { answer: a } }) },
    /** 掷骰的局里走到故事能读：开局、分点 */
    async opening() {
      await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出'); if (!w.run.start.final) await w.tap('run-duel', 1)
      await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.until(() => w.scene === 'story' || w.stage.c.data.d['run-points'], '分完'); if (w.scene !== 'story') await w.tap('run-points'); await w.until(() => w.scene === 'story', '进故事'); await w.until(() => !['dice', 'fly'].includes(w.page.data.order), '路线图放完')
      // 开局前没有局号。开局后的节点响应要像真实路线一样携带有效局号。
      if (story && !page.data.routeSessionId) {
        started = true
        page.loadData()
        await w.until(() => page.data.routeSessionId && page.data.chapterFull, '新局路线')
      }
    },
    /** 交这几份，每份等判完。做错的等回到能动，做对的等演完 */
    async give(kind, ok) {
      if (kind === 'story') {
        // 终步会自行到站。在真实 setData 那一拍读取回执，不能靠轮询撞上那一帧。
        const { token } = w.kit.told, set = page.setData
        let timer
        try {
          await new Promise((resolve, reject) => {
            timer = setTimeout(() => reject(new Error('没有收到服务端续写')), 60000)
            page.setData = function (patch, cb) {
              const result = set.call(this, patch, cb)
              if (w.kit.told?.token > token) resolve()
              return result
            }
            w.answer(KINDS.story[ok ? 'right' : 'wrong'])
          })
        } finally { clearTimeout(timer); page.setData = set }
        return
      }
      const K = KINDS[kind], list = w.step && K.steps ? K.steps[ok ? 'right' : 'wrong'] : [K[ok ? 'right' : 'wrong']]
      for (const a of list) { const q = w.shell._m.view().receipt.seq, id = (w.shell._m.view().data || {}).stepId; w.answer(a); await w.until(() => { if (!w.shell) return true; const v = w.shell._m.view(); return v.receipt.seq > q && v.ph !== 'judging' && v.ph !== 'wrong' || v.ph === 'read' || v.ph === 'right' || v.data && v.data.stepId !== id }, kind + (ok ? ' 判对' : ' 判错'), 8000) }
    },
    get step() { return !!(w.shell && w.shell._m.view().data || {}).step },
    async go() {
      if (!w.shell) return
      await w.until(() => !w.shell || w.ph === 'read' && w.shell._m.view().ready, '能点继续', 6000); if (w.shell) w.shell.onNext()
    },
    paras: () => page.data.chapterParas || [],
  }))
  const enter = w.enter; w.enter = async () => { await enter(); require(path.join(X, 'pages/play/utils/story-resume.js')).patch(page._runSessionScope(), { intro: true }) }   // 开场页看过了
  const close = w.close; w.close = () => { page._quizFree(); if (shell.c) shell.c.gone(); w.game._detached = true; w.game.clearLockTimer(); close() }
  return w
}
module.exports = { open, KINDS, sleep, now, fetched: base.fetched, X }
