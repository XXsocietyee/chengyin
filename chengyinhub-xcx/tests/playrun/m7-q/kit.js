'use strict'
// story-page/kit.js 的真页面，再接上：真的 advanced-game（请求、版本、断网重发都是它自己的）、真的 q-shell（照 index.wxml 那一行挂）、现有玩法接口的假服务器。
// 假服务器只回接口里有的字段，答案不下发。手直接交题组件会交的那一份，其余都是真的。
const path = require('node:path'), fs = require('node:fs')
const base = require('../story-page/kit.js'), { component, sleep, now } = require('../story-page/mount.js')
const X = base.X, SHELL = path.join(X, 'pages/playrun/components/q-shell/index'), GAME = path.join(X, 'pages/play/components/advanced-game/index.js')
const L = (ids) => ids.map((id) => ({ id, label: '第' + id + '条' }))
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// 每种题：配置段、题面（下发的样子）、判、错的和对的作答（题组件交的样子）
// 连线、分类、排序、选字的 id 和答案用 contract/dice-run/mock-server.js 那一份，掷骰的局里逐项判的就是它
const ORDER = ['a', 'b', 'c', 'd'], PAIRS = [['a', '1'], ['b', '2'], ['c', '3'], ['d', '4']], PLACE = { a: 'x', b: 'y', c: 'z', d: 'x', e: 'y' }, TEXT = ['等', '她', '来']
const MIX = ['d', 'b', 'a', 'c'], picks = (t) => ({ picks: Object.fromEntries(t.map((c, i) => [i, c])) })
const opt = (img) => ['a', 'b', 'c'].map((id) => Object.assign({ id, label: '选项' + id }, img ? { img: 'https://x.test/' + id + '.jpg', imageUrl: 'https://x.test/' + id + '.jpg', alt: '图' + id } : {}))
const KINDS = {
  choice: { seg: 'qa', face: () => ({ mode: 'PICK', title: '船票压在哪？', options: opt() }), ok: (p) => p.optionId === 'b', wrong: { index: 0 }, right: { index: 1 } },
  image: { seg: 'qa', face: () => ({ mode: 'PICK', title: '哪一张是码头？', options: opt(1) }), ok: (p) => p.optionId === 'b', wrong: { index: 0 }, right: { index: 1 } },
  spell: { seg: 'hangman', face: () => ({ title: '写下那个词', inputMode: 'pool', length: 3, blankCount: 3, slots: TEXT.map((_, i) => ({ i, kind: 'BLANK' })), pool: ['等', '她', '来', '灯', '海'] }), ok: (p) => same(p.slots, { 0: '等', 1: '她', 2: '来' }), wrong: picks(['灯', '海', '来']), right: picks(TEXT) },
  order: { seg: 'sort', face: () => ({ prompt: '排一排', items: L(MIX) }), ok: (p) => same(p.order, ORDER), wrong: { order: MIX }, right: { order: ORDER } },
  match: { seg: 'match', face: () => ({ prompt: '连一连', left: L(ORDER), right: L(['3', '1', '4', '2']) }), ok: (p) => same(p.pairs, PAIRS), wrong: { pairs: [['a', '2'], ['b', '1'], ['c', '3'], ['d', '4']] }, right: { pairs: PAIRS },
    steps: { wrong: [{ pairs: [['a', '2']] }], right: PAIRS.map((p) => ({ pairs: [p] })) } },
  sorting: { seg: 'classify', face: () => ({ prompt: '分一分', bins: L(['x', 'y', 'z']), items: L(['a', 'b', 'c', 'd', 'e']) }), ok: (p) => same(p.placement, PLACE), wrong: { placement: Object.assign({}, PLACE, { a: 'y' }) }, right: { placement: PLACE },
    steps: { wrong: [{ bin: 'x', rows: ['a', 'b', 'c', 'd', 'e'], in: ['a', 'b'] }], right: [{ bin: 'x', rows: ['a', 'b', 'c', 'd', 'e'], in: ['a', 'd'] }, { bin: 'y', rows: ['b', 'c', 'e'], in: ['b', 'e'] }] } },
  // 剧情没有对错：第一步往下走，第二步选完就到头
  story: { seg: 'branch', face: () => ({ currentStep: { id: 's1', title: '灯灭了', body: '你听见脚步声。', options: [{ id: 'x', label: '躲起来' }, { id: 'y', label: '应一声' }] } }), wrong: { index: 0 }, right: { index: 1 } },
}

/** 现有玩法接口的假服务器 */
function server(o) {
  const s = { on: true, sent: [], sessions: {}, helps: [], seq: 0, cut: null }
  const view = (g) => {
    const seg = {}; g.segs.forEach((k) => { seg[KINDS[k] ? KINDS[k].seg : k] = Object.assign({}, g.state[k]) })
    const v = { sessionId: g.id, nodeId: g.nodeId, version: g.version, status: g.status || 'RUNNING', canRetry: !!g.canRetry, present: o.present || 'inline', playKit: seg, readyForBase: g.segs.every((k) => g.done[k]), config: o.r5 ? { outcomeRulesVersion: 1 } : {} }
    if (g.outcome) v.outcomeFeedback = g.outcome
    if (g.trust) { v.trustChanged = g.trust; g.trust = null }
    return v
  }
  const start = (nodeId) => {
    if (!s.sessions[nodeId] || s.sessions[nodeId].dead) {
      const segs = [].concat(o.kinds[(nodeId - 9001) % o.kinds.length]), state = {}
      segs.forEach((k) => { state[k] = KINDS[k] ? Object.assign({ enabled: true, attempts: 0, passed: false, finished: false }, KINDS[k].face(), (o.face || {})[k]) : { enabled: true } })
      s.sessions[nodeId] = { id: String(5000 + (s.seq += 1)), nodeId, version: 1, segs, state, done: {} }
    }
    return s.sessions[nodeId]
  }
  const act = (body) => {
    const g = Object.values(s.sessions).find((x) => x.id === String(body.sessionId)), hit = g.keys && g.keys[body.idempotencyKey]
    if (hit) return { code: 200, data: view(g) }
    if (g.version !== body.version) return { code: 409, msg: '状态已更新', data: { view: view(g) } }
    if (body.action === 'RETRY') { s.sessions[g.nodeId].dead = true; const n = start(g.nodeId); n.id = g.id; n.version = g.version + 1; return { code: 200, data: view(n) } }
    g.keys = Object.assign({}, g.keys, { [body.idempotencyKey]: 1 }); g.version += 1
    const k = g.segs.find((x) => !g.done[x]), K = KINDS[k], st = g.state[k], p = body.payload
    if (!K) { g.done[k] = true; return { code: 200, data: view(g) } }
    if (k === 'story') {
      const last = st.currentStep.id === 's2'
      st.currentStep = last ? { id: 's3', title: '走出门', body: '天亮了。', terminal: true, options: [] } : { id: 's2', title: '门开了', body: '外面没有人。', options: [{ id: 'm', label: '出去' }, { id: 'n', label: '等天亮' }].slice(0, o.single ? 1 : 2) }
      if (last) g.done[k] = true
    } else {
      st.attempts += 1; const ok = K.ok(p); st.lastCorrect = ok; st.passed = st.finished = ok; st.lastOptionId = p.optionId
      if (ok) g.done[k] = true
      if (k === 'spell' && ok) { st.solved = true; st.display = TEXT.join(''); st.slots = TEXT.map((ch, i) => ({ i, kind: 'FILLED', ch })) }
      const say = o.mute ? '' : ok ? '就是这张船票。' : '再想想。'
      if (k === 'spell' && ok) st.feedback = say; else st.lastFeedback = say
      if (o.r5) g.outcome = { outcome: ok ? 'PASS' : 'FAIL', reply: ok ? '她把船票收好了。' : '不是这一张。', images: ok ? ['https://x.test/p1.jpg', 'https://x.test/p2.jpg', 'https://x.test/p3.jpg', 'https://x.test/p4.jpg'] : [] }
      if (ok && o.trust) g.trust = ['c1']
      if (o.limit && !ok && st.attempts >= o.limit) { st.finished = true; g.status = 'FAILED'; g.canRetry = true }
    }
    return { code: 200, data: view(g) }
  }
  s.serve = (r) => {
    const q = typeof r.data === 'string' ? JSON.parse(r.data) : r.data || {}
    if (r.url.startsWith('/api/play/advanced/')) {
      if (s.cut && s.cut(r)) { r.fail({ errMsg: 'request:fail' }); return true }
      const op = r.url.split('/').pop(); s.sent.push([op, q])
      if (op === 'start') r.success({ code: 200, data: view(start(Number(q.nodeId))) })
      else if (op === 'action') { const a = act(q); if (a.code === 200) r.success(a); else r.successStatusAbnormal(a, a.code) }
      else if (op === 'state') r.success({ code: 200, data: view(Object.values(s.sessions).find((x) => x.id === String(q.sessionId))) })
      else r.successStatusAbnormal({ code: 404 }, 404)
      return true
    }
    if (r.url.startsWith('/api/play/help')) {
      if (s.cut && s.cut(r)) { r.fail({ errMsg: 'request:fail' }); return true }
      const rows = o.hints || []; if (r.url.endsWith('/use')) s.helps.push(q)
      const used = (n) => s.helps.some((h) => h.level === n && String(h.nodeId) === String(q.nodeId))
      if (r.url.endsWith('/use')) r.success({ code: 200, data: { level: q.level, type: rows[q.level - 1].type, content: rows[q.level - 1].text } })
      else r.success({ code: 200, data: { enabled: !!rows.length, runId: q.runId, nodeId: q.nodeId, layers: rows.map((h, i) => ({ level: i + 1, type: h.type, usable: true, unlocked: used(i + 1), free: !h.cost, costPoints: h.cost || 0 })) } })
      return true
    }
    return false
  }
  return s
}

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
  const s = server(o), body = (d) => {
    if (!o.dice) d.routeState.sessionId = '71'; if (o.body) o.body(d)
    d.chapters.forEach((c) => c.blocks.forEach((b) => { if (b.type === 'node') b.locationRequired = false }))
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
  page.arrive = (nodeId) => { const n = Number(nodeId) - 9000; w.arrived = (w.arrived || []).concat(n); if (o.dice) w.call('GET', '/dev/stop', { topicId: o.topic, stop: n, kind: [].concat(o.kinds[(n - 1) % o.kinds.length])[0] }); w.done.add(n)
    const st = (i) => (w.done.has(i) ? 'COMPLETED' : 'PLAYABLE'), next = [1, 2, 3, 4, 5, 6, 7, 8].find((i) => !w.done.has(i)); setImmediate(() => page.onComplete(nodeId, { nodeId, done: w.done.size, firstTime: true, completionMode: 'SOLVED', routeState: { routeMode: 'LINEAR', status: next ? 'ACTIVE' : 'COMPLETED', sessionId: page._routeState.sessionId, version: w.done.size + 1, currentNodeId: next ? 9000 + next : null, recommendedNodeId: next ? 9000 + next : null, nodeStates: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((i) => [9000 + i, st(i)])), thoughts: [], opening: null } })) }
  Object.defineProperties(w, Object.getOwnPropertyDescriptors({
    /** 正开着的那个外壳：页面根上的，或者总控里的 */
    get shell() { return shell.c && shell.c.live && shell.c.data.on ? shell.c : w.stage.c && w.stage.c.kids['q-shell'] || null }, get root() { return shell.c },
    get kit() { return page.data.playKit || {} }, get ph() { const c = w.shell; return c ? c._m.view().ph : '' },
    old: () => { const k = page.data.playKit || {}; return !!k.kit && !k.quiz },
    read(n) { page._autoInline(9000 + n) }, card(n) { page.openKitStart({ currentTarget: { dataset: { nodeid: 9000 + n, origin: 'story' } } }) },
    at: (n) => w.until(() => w.paras().some((p) => p.kind === 'game' && String(p.nodeId) === String(9000 + n)), '故事铺到第 ' + n + ' 站', 6000),
    async start(n) { await w.at(n); w.read(n); await sleep(60); page.onStoryTap({}); await w.until(() => w.ph === 'play', '题打开', 6000) },
    answer(a) { w.shell.onAnswer({ detail: { answer: a } }) },
    /** 掷骰的局里走到故事能读：开局、分点 */
    async opening() {
      await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出'); if (!w.run.start.final) await w.tap('run-duel', 1)
      await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '进故事')
    },
    /** 交这几份，每份等判完。做错的等回到能动，做对的等演完 */
    async give(kind, ok) {
      const K = KINDS[kind], list = w.step && K.steps ? K.steps[ok ? 'right' : 'wrong'] : [K[ok ? 'right' : 'wrong']]
      for (const a of list) { const q = w.shell._m.view().receipt.seq, id = (w.shell._m.view().data || {}).stepId; w.answer(a); await w.until(() => { const v = w.shell._m.view(); return v.receipt.seq > q && v.ph !== 'judging' && v.ph !== 'wrong' || v.ph === 'read' || v.ph === 'right' || v.data && v.data.stepId !== id }, kind + (ok ? ' 判对' : ' 判错'), 8000) }
    },
    get step() { return !!(w.shell && w.shell._m.view().data || {}).step },
    async go() { await w.until(() => w.shell && w.ph === 'read' && w.shell._m.view().ready, '能点继续', 6000); w.shell.onNext() },
    paras: () => page.data.chapterParas || [],
  }))
  const enter = w.enter; w.enter = async () => { await enter(); require(path.join(X, 'pages/play/utils/story-resume.js')).patch(page._runSessionScope(), { intro: true }) }   // 开场页看过了
  const close = w.close; w.close = () => { page._quizFree(); if (shell.c) shell.c.gone(); w.game._detached = true; w.game.clearLockTimer(); close() }
  return w
}
module.exports = { open, KINDS, sleep, now, fetched: base.fetched, X }
