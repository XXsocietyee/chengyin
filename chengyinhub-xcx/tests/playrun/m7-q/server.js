'use strict'
const R = require('../../../../contract/dice-run/rules.js')
// 现有玩法接口的假服务器和七种题的样例，测试（kit.js）和截图（shoot.js）共用。不碰 wx、不碰时间。
// o.defs 换成别的题（截图用原型那份《最后一件失物》），不给就用 KINDS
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

/** 逐项判要的答案，照题自己的对的那一份 */
const answerOf = (kind, K) => (kind === 'match' ? K.right.pairs : kind === 'order' ? K.right.order : kind === 'sorting' ? { cats: K.face().bins.map((b) => b.id), placement: K.right.placement } : (K.text || TEXT).join(''))

/** 现有玩法接口的假服务器 */
function server(o) {
  const D = o.defs || KINDS
  const s = { on: true, sent: [], sessions: {}, helps: [], seq: 0, cut: null }
  const view = (g) => {
    const seg = {}; g.segs.forEach((k) => { seg[D[k] ? D[k].seg : k] = Object.assign({}, g.state[k]) })
    const v = { sessionId: g.id, nodeId: g.nodeId, version: g.version, status: g.status || 'RUNNING', canRetry: !!g.canRetry, present: o.present || 'inline', playKit: seg, readyForBase: g.segs.every((k) => g.done[k]), config: o.r5 || o.defs && g.segs.indexOf('story') < 0 ? { outcomeRulesVersion: 1 } : {} }
    if (g.outcome) v.outcomeFeedback = g.outcome
    if (g.trust) { v.trustChanged = g.trust; g.trust = null }
    return v
  }
  const start = (nodeId) => {
    if (!s.sessions[nodeId] || s.sessions[nodeId].dead) {
      const segs = [].concat(o.kinds[(nodeId - 9001) % o.kinds.length]), state = {}
      segs.forEach((k) => { state[k] = D[k] ? Object.assign({ enabled: true, attempts: 0, passed: false, finished: false }, D[k].face(), (o.face || {})[k]) : { enabled: true } })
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
    const k = g.segs.find((x) => !g.done[x]), K = D[k], st = g.state[k], p = body.payload
    if (!K) { g.done[k] = true; return { code: 200, data: view(g) } }
    if (k === 'story' && K.next) { st.currentStep = K.next(st.currentStep, p); if (st.currentStep.terminal) g.done[k] = true } else if (k === 'story') {
      const last = st.currentStep.id === 's2'
      st.currentStep = last ? { id: 's3', title: '走出门', body: '天亮了。', terminal: true, options: [] } : { id: 's2', title: '门开了', body: '外面没有人。', options: [{ id: 'm', label: '出去' }, { id: 'n', label: '等天亮' }].slice(0, o.single ? 1 : 2) }
      if (last) g.done[k] = true
    } else {
      st.attempts += 1; const ok = K.ok(p); st.lastCorrect = ok; st.passed = st.finished = ok; st.lastOptionId = p.optionId
      if (ok) g.done[k] = true
      if (k === 'spell' && ok) { st.solved = true; st.display = (K.text || TEXT).join(''); st.slots = (K.text || TEXT).map((ch, i) => ({ i, kind: 'FILLED', ch })) }
      const say = o.mute ? '' : ok ? K.yes || '就是这张船票。' : K.no || '再想想。'
      if (k === 'spell' && ok) st.feedback = say; else st.lastFeedback = say
      if (o.r5) g.outcome = { outcome: ok ? 'PASS' : 'FAIL', reply: ok ? '她把船票收好了。' : '不是这一张。', images: ok ? ['https://x.test/p1.jpg', 'https://x.test/p2.jpg', 'https://x.test/p3.jpg', 'https://x.test/p4.jpg'] : [] }
      if (o.defs && ok && K.yes) g.outcome = { outcome: 'PASS', reply: K.yes, images: [] }   // 连线、分类、排序整份过了，作者写的那句从结果反馈来（playkit-view.js failReply 过了就不带）
      if (ok && o.trust) g.trust = ['c1']
      if (o.limit && !ok && st.attempts >= o.limit) { st.finished = true; g.status = 'FAILED'; g.canRetry = true }
    }
    return { code: 200, data: view(g) }
  }
  /** 不掷骰的逐项判：判断用合同里那一份 rules.js。每判一步版本号加一，第一次错算一次，和后端 StepCheck 一样。o.whole 是没有这个接口的老后端 */
  s.check = (r, q) => {
    if (o.whole) return { code: 404, msg: '没有' }
    const g = s.sessions[q.nodeId], off = { v: 1, enabled: false }
    if (!g) return r.method === 'GET' ? { code: 200, data: off } : { code: 500, errorCode: 'DR_ORDER' }
    const p = g.plain || (g.plain = { judges: {}, tries: 0, limit: o.limit || 0, over: false, hit: false, missed: false })
    if (r.method === 'GET') return { code: 200, data: Object.keys(p.judges).length ? R.plainView(p) : off }
    const c = JSON.parse(q.payload), kind = c.again ? '' : c.pair ? 'match' : c.rows ? 'sorting' : c.text !== undefined ? 'spell' : 'order', was = p.tries
    try { R.plainCheck(p, Object.assign({}, c, { nodeId: String(q.nodeId), seq: Number(q.seq), kind, fail: kind && D[kind].no || '', word: '', wait: 0, answer: kind && answerOf(kind, D[kind]) })) } catch (e) { return { code: 500, errorCode: e.code || e.message } }
    g.version += 1; if (p.tries > was) g.state[g.segs.find((k) => !g.done[k])].attempts += 1
    return { code: 200, data: R.plainView(p) }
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
    if (!o.dice && r.url.startsWith('/api/play/check/run/')) {
      if (s.cut && s.cut(r)) { r.fail({ errMsg: 'request:fail' }); return true }
      const a = s.check(r, q); if (r.method === 'POST') s.sent.push(['check', q]); if (a.code === 200) r.success(a); else r.successStatusAbnormal(a, a.code)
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
module.exports = { server, KINDS, same }
