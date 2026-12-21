const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const source = fs.readFileSync(
  path.resolve(__dirname, '../../src/views/business/audit/StudioTrialDesk.vue'), 'utf8'
)
const script = source.match(/<script>([\s\S]*?)<\/script>/)[1]
const code = script.slice(script.indexOf('const dimensions ='))
  .replace('export default', 'const component =') +
  '\n;({ component, fresh, progress, action, generate, register, fileText, parseFile, body, lock })'

function harness(api = {}) {
  return vm.runInNewContext(code, api, { timeout: 1000 })
}

const h = harness()
const id = '11111111-1111-4111-8111-111111111111'
const digest = 'a'.repeat(64)
const registration = 'b'.repeat(64)
const proof = 'c'.repeat(64)
const commit = 'd'.repeat(40)

function ids() {
  let n = 0
  return () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
}

function status(overrides = {}) {
  return {
    result: { submissionId: id, digest, stage: 'REGISTERED', assessment: null },
    organizer: true, voted: false, reviewCount: 0, needsReconciliation: false,
    registration, ...overrides
  }
}

function registrationForm() {
  const s = h.fresh()
  s.p = h.progress(status({ registration: null, organizer: false }), id)
  Object.assign(s.plan, {
    appCommit: commit, serverCommit: commit, siteProof: proof, roster: h.generate(ids())
  })
  s.plan.protocols.forEach(r => Object.assign(r, {
    protocolDigest: proof, minimumSample: '20', minimum: '0', maximum: '10'
  }))
  s.saved = h.fileText(h.register(s.p, s.plan))
  s.ack = true
  return s
}

function reviewForm() {
  return Object.assign(h.fresh(), {
    p: h.progress(status(), id), independent: true, proof,
    scores: ['0', '10.00', '8.25', '7.50', '6', '5', '4', '3', '2', '1']
  })
}

function sealForm() {
  const s = h.fresh()
  s.p = h.progress(status({ reviewCount: 2, voted: true }), id)
  s.saved = registrationForm().saved
  s.plan = h.parseFile(s.saved, s.p)
  s.plan.roster.forEach((r, i) => Object.assign(r, {
    completed: false, explainsPlace: false,
    explainsPartner: r.players.length === 1 ? null : false,
    nextDay: false, lost: false, proof: (100 + i).toString(16).padStart(64, "0")
  }))
  s.plan.protocols.forEach((r, i) => Object.assign(r, { actualSample: '20', result: '0', proof: String(i).repeat(64) }))
  return Object.assign(s, { originalsChecked: true, ack: true, blockers: '0', auditProof: 'd'.repeat(64) })
}

test('两轮各六单六双，36 个随机号唯一，匿名表严格绑定版本、角色和登记字段', () => {
  const s = registrationForm()
  const plan = h.body(s, 'register')
  assert.equal(plan.roster.length, 24)
  assert.equal(new Set(plan.roster.flatMap(r => r.players)).size, 36)
  for (let i = 0; i < 24; i++) {
    const r = plan.roster[i]
    assert.equal(r.slot, `R${i < 12 ? 1 : 2}-G${String(i % 12 + 1).padStart(2, '0')}`)
    assert.equal(r.players.length, i % 12 < 6 ? 1 : 2)
    r.players.forEach(u => assert.match(u, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/))
  }
  assert.throws(() => h.generate(() => id))
  assert.throws(() => h.generate(() => '00000000-0000-1000-8000-000000000001'))
  const p = h.progress(status({ reviewCount: 2 }), id)
  assert.equal(h.fileText(h.register(p, h.parseFile(s.saved, p))), s.saved)
  for (const change of [
    f => { f.role = 'reviewer' },
    f => { f.plan.digest = proof },
    f => { f.plan.submissionId = ids()() },
    f => { f.plan.roster[0].name = '不允许的字段' },
    f => { f.plan.roster[1].players[0] = f.plan.roster[0].players[0] },
    f => { f.plan.roster[0].slot = 'R1-G00' },
    f => { f.plan.protocols[1].name = 'PXI' },
    f => { f.plan.appCommit = 'A'.repeat(40) },
    f => { f.plan.siteProof = 'f'.repeat(63) }
  ]) {
    const file = JSON.parse(s.saved)
    change(file)
    assert.throws(() => h.parseFile(JSON.stringify(file), p))
  }
  assert.throws(() => h.parseFile(s.saved, { ...p, organizer: false }))
  assert.throws(() => h.parseFile(s.saved, { ...p, reviewCount: 1 }))
})

test('登记人可独立评一次，缺失进度、重复评分、越权封存均被拒绝', () => {
  const s = reviewForm()
  assert.equal(h.action(s.p), 'review')
  assert.equal(h.action(h.progress(status({ organizer: false, reviewCount: 1 }), id)), 'review')
  s.p = h.progress(status({ voted: true, reviewCount: 1 }), id)
  assert.equal(h.action(s.p), '')
  assert.throws(() => h.body(s, 'review'))
  assert.equal(h.action(h.progress(status({ organizer: false, reviewCount: 2 }), id)), '')
  assert.equal(h.action(h.progress(status({ reviewCount: 2, voted: false }), id)), 'seal')
  for (const field of ['organizer', 'voted', 'reviewCount', 'needsReconciliation', 'registration']) {
    const raw = status()
    delete raw[field]
    assert.throws(() => h.progress(raw, id))
  }
  assert.throws(() => h.progress(status({ reviewCount: 3 }), id))
  assert.throws(() => h.progress(status({ registration: null, reviewCount: 1 }), id))
  assert.throws(() => h.progress(status(), ids()()))
  const raw = status({ reviewCount: 2 })
  raw.result.assessment = { status: 'FAIL', reviews: [8, 7], surveys: [5, 4], reasons: [] }
  const p = h.progress(raw, id)
  assert.equal(h.action(p), '')
  assert.equal(p.conclusion, 'FAIL')
  assert.equal('reviews' in p, false)
  assert.equal('assessment' in p, false)
})

test('十项评分保留零值和两位小数，拒绝缺项、非有限数、精度丢失及无独立确认', () => {
  const s = reviewForm()
  const b = h.body(s, 'review')
  assert.deepEqual(Array.from(b.review.dimensions), [0, 10, 8.25, 7.5, 6, 5, 4, 3, 2, 1])
  assert.deepEqual(Object.keys(b).sort(), ['digest', 'independent', 'registration', 'review', 'submissionId'])
  assert.equal(b.registration, registration)
  for (const x of ['', null, undefined, false, NaN, Infinity, '1e1', '-0.01', '10.01', '8.001', '9.99999999999999999']) {
    s.scores[0] = x
    assert.throws(() => h.body(s, 'review'))
  }
  s.scores[0] = '0'
  s.independent = false
  assert.throws(() => h.body(s, 'review'))
  s.independent = true
  s.proof = proof.toUpperCase()
  assert.throws(() => h.body(s, 'review'))
  s.proof = proof
  s.scores.pop()
  assert.throws(() => h.body(s, 'review'))
  const r = registrationForm()
  r.plan.protocols[0].minimum = '0.10000000000000001'
  assert.throws(() => h.register(r.p, r.plan))
})

test('封存保留原计划和必需的空字段，逐组核对流失、复核、证据和原件', () => {
  const s = sealForm()
  const b = h.body(s, 'seal')
  assert.equal(b.groups.length, 24)
  assert.equal(b.groups[0].explainsPartner, null)
  assert.equal(b.groups[6].explainsPartner, false)
  assert.equal(b.groups[0].completed, false)
  assert.equal(b.reconciliation, null)
  assert.equal(b.attritionReview, null)
  assert.equal(b.blockers, 0)
  assert.equal(b.originalsChecked, true)
  assert.equal(b.instruments[0].result, 0)
  assert.equal(b.instruments[0].actualSample, 20)
  assert.equal(b.instruments[0].minimumSample, 20)
  assert.equal('status' in b, false)
  assert.equal('requestId' in b, false)
  for (const change of [
    x => { x.originalsChecked = false },
    x => { x.ack = false },
    x => { x.plan.roster[0].completed = null },
    x => { x.plan.roster[6].explainsPartner = null },
    x => { x.plan.roster[0].proof = '' },
    x => { x.plan.roster[0].lost = true },
    x => { x.plan.protocols[0].minimumSample = 21 },
    x => { x.plan.protocols[0].actualSample = 1.5 },
    x => { x.plan.protocols[0].actualSample = 19 },
    x => { x.auditProof = x.plan.protocols[0].proof },
    x => { x.auditProof = x.plan.siteProof },
    x => { x.plan.roster[0].proof = x.plan.siteProof },
    x => { x.plan.protocols[1].result = '' },
    x => { x.blockers = '' },
    x => { x.blockers = -1 },
    x => { x.p.needsReconciliation = true },
    x => { x.p.organizer = false }
  ]) {
    const candidate = sealForm()
    change(candidate)
    assert.throws(() => h.body(candidate, 'seal'))
  }
  s.plan.roster[0].lost = true
  s.attritionReview = 'e'.repeat(64)
  assert.throws(() => h.body(s, 'seal'))
  s.plan.roster[0].lost = false
  s.p.needsReconciliation = true
  s.reconciliation = digest
  assert.equal(h.body(s, 'seal').reconciliation, digest)
  assert.equal(h.body(s, 'seal').attritionReview, s.attritionReview)
  s.plan.roster[0].lost = true
  s.plan.roster[0].nextDay = true
  assert.throws(() => h.body(s, 'seal'))
})

test('确认期间防重复提交，失败后锁定原参数和操作编号，成功回读且销毁后不再提交', async () => {
  const writes = [], reads = [], confirmations = []
  let issued = 0
  const make = ids()
  const { component } = harness({
    studioId() { issued++; return make() },
    async studioRead(route, params) {
      reads.push([route, params.submissionId])
      return writes.length < 2 ? status() : status({ voted: true, reviewCount: 1 })
    },
    async studioWrite(route, payload) {
      writes.push([route, JSON.stringify(payload)])
      if (writes.length === 1) throw new Error('模拟结果未知')
    }
  })
  function instance() {
    const ctx = {
      ...component.data(),
      ...component.methods,
      id, s: reviewForm(),
      $store: { getters: { permissions: ['business:audit:review'] } },
      $confirm(message) { confirmations.push(message); return Promise.resolve() }
    }
    for (const [key, get] of Object.entries(component.computed)) {
      Object.defineProperty(ctx, key, { get: get.bind(ctx) })
    }
    return ctx
  }
  const ctx = instance()
  await Promise.all([ctx.submit(), ctx.submit()])
  assert.equal(writes.length, 1)
  assert.equal(writes[0][0], 'trial/review')
  assert.equal(issued, 1)
  assert.ok(Object.isFrozen(ctx.s.retry))
  const requestId = ctx.s.retry.requestId
  ctx.s.scores[0] = '9'
  await ctx.submit()
  assert.deepEqual(writes[0], writes[1])
  assert.equal(issued, 1)
  assert.ok(confirmations.every(message => message.includes(requestId)))
  assert.deepEqual(reads, [['trial/status', id], ['trial/status', id]])
  assert.equal(ctx.s.retry, null)
  assert.equal(ctx.s.p.voted, true)
  assert.equal(ctx.kind, '')
  assert.equal(ctx.s.proof, '')
  const denied = instance()
  denied.$store.getters.permissions = []
  await denied.submit()
  assert.equal(writes.length, 2)
  const pending = instance()
  let confirm
  pending.$confirm = () => new Promise(resolve => { confirm = resolve })
  const task = pending.submit()
  component.beforeDestroy.call(pending)
  confirm()
  await task
  assert.equal(writes.length, 2)
  const switched = instance()
  switched.$confirm = () => new Promise(resolve => { confirm = resolve })
  const old = switched.submit()
  switched.reset(make())
  confirm()
  await old
  assert.equal(switched.s.p, null)
  assert.equal(switched.s.saved, '')
  assert.equal(writes.length, 2)
})

test('证据文件留在浏览器，拒绝空文件，切换任务不回填前一份摘要', async () => {
  const crypto = require('node:crypto')
  const a = harness({ window: { crypto: crypto.webcrypto } })
  const ctx = { s: a.fresh() }
  const select = file => a.component.methods.evidence.call(ctx, { target: { files: [file] } })
  const bytes = Buffer.from('studio evidence')
  await select({ size: bytes.length, arrayBuffer: async () => bytes })
  assert.equal(ctx.s.evidence, crypto.createHash('sha256').update(bytes).digest('hex'))
  await select({ size: 0 })
  assert.match(ctx.s.evidence, /非空/)
  const pending = select({ size: bytes.length, arrayBuffer: async () => bytes })
  ctx.s = a.fresh()
  await pending
  assert.equal(ctx.s.evidence, '')
})
