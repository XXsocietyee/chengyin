const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const source = fs.readFileSync(path.resolve(__dirname, '../../src/views/business/audit/StudioPublishDesk.vue'), 'utf8')
const script = source.match(/<script>([\s\S]*?)<\/script>/)[1]
  .replace(/import \{ studioRead, studioWrite, studioId \} from '@\/api\/business\/studioTest'/, '')
  .replace('export default {', 'globalThis.component = {')
const copy = value => JSON.parse(JSON.stringify(value))
const submissionId = '11111111-2222-4333-8444-555555555555'
const requestId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const digest = 'a'.repeat(64)
const document = JSON.stringify({
  title: '测试原稿',
  scenes: [{ body: '<script>不可执行</script>', choices: ['左', '右'], hints: ['看路标'], score: 0 }],
  roles: [{ name: '角色甲', privateDraft: '角色私有稿内容' }]
})
const entry = { id: 30, submissionId, version: 0, submittedAt: '2026-01-01T09:00:00' }
const initialDetail = { submissionId, version: 0, submittedAt: entry.submittedAt, digest, document }
const grant = { grantId: 22, status: 'PENDING', registered: true, appliedAt: 0, expiresAt: null }
const ticket = { reviewId: 19, submissionId, version: 0, status: 'PENDING', digest, appliedAt: 0 }
const publicDetail = { reviewId: 19, submissionId, version: 0, grantId: 22, digest, document,
  materialsAuthorized: true, privacyAuthorized: true }
const events = [{ actorType: 'MEMBER', operation: 'APPLY', resultStatus: 'PENDING', reason: '', createdAt: 0 }]

function setup(options = {}) {
  const reads = []
  const writes = []
  const messages = []
  let ids = 0
  const responses = {
    'submission-review/queue': { items: [copy(entry)], nextBeforeId: null },
    'submission-review/detail': copy(initialDetail),
    'publisher-review/queue': { items: [copy(grant)], hasMore: false },
    'publisher-review/audit': copy(events),
    'public-review/queue': { items: [copy(ticket)], hasMore: false },
    'public-review/detail': copy(publicDetail),
    'public-review/audit': copy(events)
  }
  const env = {
    studioId() { ids++; return options.id ? options.id() : requestId },
    async studioRead(route, query) {
      reads.push([route, copy(query)])
      if (options.read) return options.read(route, query, responses)
      assert.ok(Object.hasOwn(responses, route))
      return copy(responses[route])
    },
    async studioWrite(route, body) {
      writes.push([route, body])
      if (options.write) return options.write(route, body, writes.length)
      const status = route.endsWith('/revoke') ? 'REVOKED' : body.status
      if (route.startsWith('submission-')) return { submissionId: body.submissionId, digest: body.digest, feedback: body.feedback, status }
      if (route.startsWith('publisher-')) return { grantId: body.grantId, reason: body.reason, status }
      return { reviewId: body.reviewId, reason: body.reason, status }
    }
  }
  vm.runInNewContext(script + '\nglobalThis.helpers = { modes, first, author, publish, pageOf, taskOf, validId, validNote, manuscript, makeIntent, receiptMatches }', env)
  const c = env.component
  const record = msg => messages.push(msg)
  const ctx = Object.assign(c.data(), c.methods, {
    $store: { getters: { permissions: ['business:audit:review'] } },
    $message: { error: record, warning: record, success: record }
  })
  for (const [key, getter] of Object.entries(c.computed)) {
    Object.defineProperty(ctx, key, { get: getter.bind(ctx) })
  }
  async function open(tab = 0) {
    ctx.tab = tab
    await ctx.load()
    assert.equal(ctx.rows.length, 1)
    await ctx.load(ctx.rows[0])
  }
  return { ctx, c, h: env.helpers, responses, reads, writes, messages, open, ids: () => ids }
}

function deferred() {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}

test('仅显式读取，写按钮受权限限制，原稿使用文本插值', () => {
  const { reads, writes } = setup()
  assert.equal(reads.length, 0)
  assert.equal(writes.length, 0)
  assert.doesNotMatch(source, /v-html|localStorage|sessionStorage|console\.|dangerouslyUseHTMLString/)
  assert.match(source, /<pre>{{ task\.text }}<\/pre>/)
  const buttons = source.match(/<el-button\b[^>]*@click="(?:prepare|submit)\([^"]*\)"[^>]*>/g)
  assert.equal(buttons.length, 9)
  for (const button of buttons) assert.match(button, /v-hasPermi="\['business:audit:review'\]"/)
})

test('无权限不读不写，权限撤销立即清空当前任务', async () => {
  const { ctx, c, reads, writes, open } = setup()
  ctx.$store.getters.permissions = []
  await ctx.load()
  ctx.prepare('APPROVED')
  await ctx.submit()
  assert.equal(reads.length, 0)
  ctx.$store.getters.permissions = ['business:audit:review']
  await open()
  ctx.note = '已核对'
  ctx.prepare('APPROVED')
  const count = reads.length
  ctx.$auth = { hasPermi: () => false }
  await ctx.submit()
  assert.equal(reads.length, count)
  c.watch.allowed.call(ctx, false)
  assert.equal(ctx.task, null)
  assert.equal(ctx.intent, null)
  assert.equal(ctx.note, '')
  assert.equal(writes.length, 0)
})

test('首审使用服务端游标，保留零版本和逐场原稿内容', async () => {
  const { ctx, responses, reads, h } = setup()
  responses['submission-review/queue'].nextBeforeId = '29'
  await ctx.load()
  assert.deepEqual(reads[0], ['submission-review/queue', {}])
  assert.equal(ctx.next, '29')
  responses['submission-review/queue'] = { items: [{ ...entry, id: 28 }], nextBeforeId: null }
  await ctx.load(null, [ctx.next])
  assert.deepEqual(reads.at(-1), ['submission-review/queue', { beforeId: '29' }])
  await ctx.load(ctx.rows[0])
  assert.deepEqual(reads.at(-1), ['submission-review/detail', { submissionId }])
  assert.match(ctx.caption(ctx.task.row), /第0版/)
  for (const text of ['第1场', '正文', '选项', '提示', '角色私有稿内容', '<script>', 'score　0']) {
    assert.ok(ctx.task.text.includes(text))
  }
  assert.throws(() => h.manuscript('{"scenes":[]}'))
  assert.throws(() => h.manuscript('{'))
  assert.throws(() => h.manuscript('  '))
  assert.equal(h.manuscript('纯文本原稿'), '纯文本原稿')
})

test('资格和复审分页分别使用末项真实编号，拒绝不安全编号和倒退游标', () => {
  const { h } = setup()
  const large = '9223372036854775807'
  for (const [tab, row, key] of [[1, grant, 'grantId'], [3, ticket, 'reviewId']]) {
    const page = h.pageOf(h.modes[tab], { items: [{ ...row, [key]: large }, row], hasMore: true })
    assert.equal(page.next, row[key])
    assert.throws(() => h.pageOf(h.modes[tab], { items: [], hasMore: true }))
    assert.throws(() => h.pageOf(h.modes[tab], { items: [row], hasMore: true }, row[key]))
    assert.throws(() => h.pageOf(h.modes[tab], { items: [row] }))
    assert.throws(() => h.pageOf(h.modes[tab], { items: [{ ...row, status: 'REJECTED' }], hasMore: false }))
  }
  for (const v of [0, -1, 1.5, '0', '01', '', null, Number.MAX_SAFE_INTEGER + 1, '9223372036854775808']) {
    assert.equal(h.validId(v), false)
  }
  assert.equal(h.validId(large), true)
})

test('审核意见按码点计数，区分首审和公开审核的控制符及敏感内容限制', () => {
  const { h } = setup()
  assert.equal(h.validNote('😀'.repeat(1000), true), true)
  assert.equal(h.validNote('😀'.repeat(1001), true), false)
  assert.equal(h.validNote('😀'.repeat(200), false), true)
  assert.equal(h.validNote('😀'.repeat(201), false), false)
  assert.equal(h.validNote('第一行\n第二行', true), true)
  assert.equal(h.validNote('第一行\n第二行', false), false)
  assert.equal(h.validNote('含\t制表符', true), false)
  for (const text of ['', '含\u0085控制符', '１３８００００００００', '123456789012345', '身份证号', '私 信', '微信号', 'https://example.invalid']) {
    assert.equal(h.validNote(text, false), false)
  }
})

test('首审通过与退回均需意见及二次确认，成功后重读队列', async () => {
  for (const status of ['APPROVED', 'REJECTED']) {
    const { ctx, open, writes, reads, ids } = setup()
    await open()
    ctx.note = '  '
    ctx.prepare(status)
    assert.equal(ctx.intent, null)
    assert.equal(ids(), 0)
    ctx.note = '  已核对原稿  '
    ctx.prepare(status)
    assert.equal(writes.length, 0)
    assert.equal(ids(), 1)
    await ctx.submit()
    assert.deepEqual(copy(writes), [['submission-review/decide', { submissionId, digest, requestId, status, feedback: '已核对原稿' }]])
    assert.deepEqual(reads.at(-1), ['submission-review/queue', {}])
    assert.equal(ctx.task, null)
    assert.equal(ctx.note, '')
    assert.equal(ctx.intent, null)
  }
})

test('个人资格以队列真值和审核记录为依据，只允许正确的决定或撤销参数', async () => {
  for (const status of ['ACTIVE', 'REJECTED', 'REVOKED']) {
    const { ctx, responses, reads, writes, open } = setup()
    const revoke = status === 'REVOKED'
    if (revoke) responses['publisher-review/queue'].items[0].status = 'ACTIVE'
    await open(revoke ? 2 : 1)
    assert.deepEqual(reads[0], ['publisher-review/queue', { status: revoke ? 'ACTIVE' : 'PENDING' }])
    assert.deepEqual(reads.at(-1), ['publisher-review/audit', { grantId: 22 }])
    assert.equal(ctx.timeOf(ctx.task.row), 0)
    assert.match(ctx.task.events, /作者/)
    ctx.note = '核对登记记录'
    ctx.prepare(revoke ? 'ACTIVE' : 'REVOKED')
    assert.equal(ctx.intent, null)
    ctx.prepare(status)
    await ctx.submit()
    const body = { grantId: 22, reason: '核对登记记录', requestId }
    if (!revoke) body.status = status
    assert.deepEqual(copy(writes), [[revoke ? 'publisher-review/revoke' : 'publisher-review/decide', body]])
  }
})

test('版本复审从详情取得资格编号、摘要和授权，撤销不传状态或作品编号', async () => {
  for (const status of ['APPROVED', 'REJECTED', 'REVOKED']) {
    const { ctx, responses, reads, writes, open } = setup()
    const revoke = status === 'REVOKED'
    if (revoke) responses['public-review/queue'].items[0].status = 'APPROVED'
    await open(revoke ? 4 : 3)
    assert.deepEqual(reads[0], ['public-review/queue', { status: revoke ? 'APPROVED' : 'PENDING' }])
    assert.deepEqual(reads.slice(-2), [['public-review/detail', { reviewId: 19 }], ['public-review/audit', { reviewId: 19 }]])
    assert.equal(ctx.task.grantId, 22)
    assert.equal(ctx.task.materialsAuthorized, true)
    assert.equal(ctx.task.privacyAuthorized, true)
    ctx.note = '核对授权材料'
    ctx.prepare(status)
    await ctx.submit()
    const body = { reviewId: 19, grantId: 22, digest, reason: '核对授权材料', requestId }
    if (!revoke) body.status = status
    assert.deepEqual(copy(writes), [[revoke ? 'public-review/revoke' : 'public-review/decide', body]])
  }
})

test('申诉关联原单和人工理由，确认只处理当前审核单且不展示举报人', async () => {
  const { ctx, responses, open, writes } = setup()
  const parent = '18'
  const priorReason = '场地资料有待核实'
  Object.assign(responses['public-review/detail'], { appealOf: parent, priorReason, reporterId: 'private-id' })
  const event = responses['public-review/audit'][0]
  Object.assign(event, { operation: 'APPEAL', reason: '申诉复核原单 #18', reporterId: 'private-id' })
  await open(3)
  assert.equal(ctx.task.appealOf, parent)
  assert.equal(ctx.task.priorReason, priorReason)
  assert.match(ctx.task.events, /申诉复核原单 #18/)
  assert.doesNotMatch(JSON.stringify(ctx.task), /reporterId|private-id/)
  assert.ok(source.includes('{{ task.priorReason }}'))
  assert.match(source, /作者手动重新上架/)
  ctx.note = '复核场地及授权记录'
  ctx.prepare('APPROVED')
  await ctx.submit()
  assert.deepEqual(copy(writes), [['public-review/decide',
    { reviewId: 19, grantId: 22, digest, reason: '复核场地及授权记录', requestId, status: 'APPROVED' }]])
})

test('普通复审兼容历史详情，拒绝申诉号倒置、审核记录错单和提交前原理由变更', async () => {
  const { h, ctx, responses, open, writes } = setup()
  const detail = { ...publicDetail, appealOf: 18, priorReason: '原稿风险' }
  const audit = [{ ...events[0], operation: 'APPEAL', reason: '申诉复核原单 #18' }]
  const task = (d, history) => h.taskOf(h.publish, ticket, d, history)
  assert.deepEqual(copy(task(publicDetail, events)), copy(task({ ...publicDetail, appealOf: null, priorReason: null }, events)))
  for (const appealOf of [0, '01', -1, 19, '20', 1.5, null]) {
    assert.throws(() => task({ ...detail, appealOf }, [{ ...audit[0], reason: '申诉复核原单 #' + appealOf }]))
  }
  assert.throws(() => task({ ...detail, priorReason: null }, audit))
  assert.throws(() => task(publicDetail, audit))
  for (const history of [[], events, [...events, ...audit], [{ ...audit[0], reason: '申诉复核原单 #17' }]]) {
    assert.throws(() => task(detail, history))
  }
  responses['public-review/detail'] = detail
  responses['public-review/audit'] = audit
  await open(3)
  ctx.note = '重新复核原稿'
  ctx.prepare('APPROVED')
  assert.ok(ctx.intent)
  detail.priorReason = '处理记录已变化'
  await ctx.submit()
  assert.equal(writes.length, 0)
  assert.equal(ctx.task, null)
})

test('登记或授权不足不能通过，缺失详情、记录或关键字段时不能审核', async () => {
  for (const [tab, route, key] of [
    [1, 'publisher-review/queue', 'registered'],
    [3, 'public-review/detail', 'materialsAuthorized'],
    [3, 'public-review/detail', 'privacyAuthorized']
  ]) {
    const { ctx, responses, open, writes } = setup()
    const data = tab === 1 ? responses[route].items[0] : responses[route]
    data[key] = false
    await open(tab)
    assert.equal(ctx.canPass, false)
    ctx.note = '材料不足'
    ctx.prepare(ctx.mode.api.pass)
    assert.equal(ctx.intent, null)
    assert.equal(writes.length, 0)
    ctx.prepare('REJECTED')
    assert.equal(ctx.intent.status, 'REJECTED')
  }
  for (const [tab, route, value] of [
    [0, 'submission-review/detail', { ...initialDetail, digest: 'x' }],
    [0, 'submission-review/detail', { ...initialDetail, version: 1 }],
    [1, 'publisher-review/audit', []],
    [3, 'public-review/detail', null],
    [3, 'public-review/detail', { ...publicDetail, reviewId: 20 }],
    [3, 'public-review/detail', { ...publicDetail, grantId: 0 }],
    [3, 'public-review/detail', { ...publicDetail, digest: 'b'.repeat(64) }],
    [3, 'public-review/detail', { ...publicDetail, privacyAuthorized: undefined }],
    [3, 'public-review/detail', { ...publicDetail, document: '' }]
  ]) {
    const { ctx, responses, open, writes } = setup()
    responses[route] = value
    await open(tab)
    assert.equal(ctx.task, null)
    ctx.note = '不能提交'
    ctx.prepare('REJECTED')
    await ctx.submit()
    assert.equal(writes.length, 0)
  }
})

test('拒绝自行构造的列表行，确认前重新核对队列、详情和授权', async () => {
  const fake = setup()
  await fake.ctx.load()
  await fake.ctx.load({ ...entry })
  assert.equal(fake.reads.length, 1)
  assert.equal(fake.ctx.task, null)
  for (const change of [
    r => { r['public-review/queue'].items = [] },
    r => { r['public-review/queue'].items[0].version++ },
    r => { r['public-review/detail'].grantId++ },
    r => { r['public-review/detail'].materialsAuthorized = false },
    r => { r['public-review/detail'].document = '原稿发生变化' },
    r => { r['public-review/audit'].push({ operation: 'WITHDRAW' }) }
  ]) {
    const { ctx, responses, open, writes } = setup()
    await open(3)
    ctx.note = '核对完成'
    ctx.prepare('APPROVED')
    change(responses)
    await ctx.submit()
    assert.equal(writes.length, 0)
    assert.equal(ctx.task, null)
    assert.equal(ctx.intent, null)
    assert.equal(ctx.note, '')
  }
})

test('重复确认和失败重试锁定同一请求编号、参数及操作', async () => {
  const gate = deferred()
  const started = deferred()
  const { ctx, open, writes, ids } = setup({
    async write(route, body, count) {
      if (count === 1) {
        started.resolve()
        await gate.promise
        throw new Error('请求超时')
      }
      return { reviewId: body.reviewId, status: body.status, reason: body.reason }
    }
  })
  await open(3)
  ctx.note = '原意见'
  ctx.prepare('APPROVED')
  const locked = ctx.intent
  assert.ok(Object.isFrozen(locked))
  assert.ok(Object.isFrozen(locked.body))
  const sending = ctx.submit()
  await started.promise
  await ctx.submit()
  await ctx.load()
  assert.equal(writes.length, 1)
  gate.resolve()
  await sending
  assert.equal(ctx.attempted, true)
  assert.equal(ctx.intent, locked)
  ctx.note = '改写意见'
  ctx.prepare('REJECTED')
  await ctx.submit()
  assert.equal(ids(), 1)
  assert.equal(writes.length, 2)
  assert.equal(writes[0][1], writes[1][1])
  assert.equal(writes[1][1].reason, '原意见')
  assert.equal(writes[1][1].status, 'APPROVED')
  assert.equal(ctx.intent, null)
})

test('编号生成失败或不符合安全编号格式时不提交，不匹配的回执不视为成功', async () => {
  for (const id of [() => { throw new Error('生成失败') }, () => '错误编号', () => requestId.replace('4ccc', '1ccc')]) {
    const { ctx, open, writes } = setup({ id })
    await open()
    ctx.note = '已核对'
    ctx.prepare('APPROVED')
    await ctx.submit()
    assert.equal(ctx.intent, null)
    assert.equal(writes.length, 0)
  }
  const { ctx, open, messages } = setup({ write: () => ({ grantId: 99, status: 'ACTIVE', reason: '核对' }) })
  await open(1)
  ctx.note = '核对'
  ctx.prepare('ACTIVE')
  await ctx.submit()
  assert.equal(ctx.attempted, true)
  assert.ok(ctx.intent)
  assert.ok(!messages.includes('审核结果已确认。'))
})

test('切换队列清空原稿和意见，迟到的详情不能覆盖新队列', async () => {
  const gate = deferred()
  const started = deferred()
  const { ctx, reads } = setup({
    async read(route, query, responses) {
      if (route === 'public-review/detail') {
        started.resolve()
        await gate.promise
      }
      return copy(responses[route])
    }
  })
  ctx.tab = 3
  await ctx.load()
  const opening = ctx.load(ctx.rows[0])
  await started.promise
  ctx.tab = 1
  await ctx.load()
  gate.resolve()
  await opening
  assert.equal(ctx.task, null)
  assert.equal(ctx.rows[0].grantId, 22)
  assert.equal(reads.some(([route]) => route === 'public-review/audit'), false)
  await ctx.load(ctx.rows[0])
  ctx.note = '旧任务意见'
  ctx.prepare('ACTIVE')
  ctx.tab = 0
  await ctx.load()
  assert.equal(ctx.task, null)
  assert.equal(ctx.intent, null)
  assert.equal(ctx.note, '')
  assert.equal(ctx.rows[0].submissionId, submissionId)
})

test('确认期间销毁组件或失去权限，停止后续读取和写入', async () => {
  for (const destroy of [true, false]) {
    const gate = deferred()
    const started = deferred()
    let hold = false
    const { ctx, c, open, reads, writes } = setup({
      async read(route, query, responses) {
        if (hold && route === 'public-review/queue') {
          started.resolve()
          await gate.promise
        }
        return copy(responses[route])
      }
    })
    await open(3)
    ctx.note = '已核对'
    ctx.prepare('APPROVED')
    hold = true
    const sending = ctx.submit()
    await started.promise
    const count = reads.length
    if (destroy) c.beforeDestroy.call(ctx)
    else {
      ctx.$store.getters.permissions = []
      c.watch.allowed.call(ctx, false)
    }
    gate.resolve()
    await sending
    assert.equal(reads.length, count)
    assert.equal(writes.length, 0)
    assert.equal(ctx.task, null)
    assert.equal(ctx.note, '')
    assert.equal(ctx.intent, null)
  }
})

const reported = { id: 48, reportId: '75fc64c0-e446-4f7f-8fda-4fa86a13b7fe',
  workId: '6b3ea771-6d68-436a-a721-7c59a2df3890', revision: 9, version: 3, title: '旧车站',
  reviewId: 19, reason: 'UNSAFE_SITE', reportedAt: 1765000000000, current: true }
const original = JSON.stringify({ format: 'chein.studio/1', story: { title: reported.title, style: 'paper',
  scenes: [{ id: 'f86f2509-c0e6-4fa4-9885-a29919d467ff', game: 'quiz', prompt: '列车开往哪一站？',
    items: '南站\n北站', route: 'both', hint: '对照车票', clueA: '', clueB: '', payoff: '已找到站台' }] } })
const resultOf = status => ({ reportId: reported.reportId, workId: reported.workId,
  revision: reported.revision, reason: reported.reason, status })

function reportDesk(current = true, options = {}) {
  const desk = setup({ write: (_, body) => resultOf(body.status), ...options })
  desk.ctx.$store.getters.permissions.push('business:audit:list')
  desk.ctx.tab = 5
  desk.responses['release-review/queue'] = { items: [{ ...reported, current }], hasMore: false }
  desk.responses['public-review/detail'] = { ...publicDetail, version: reported.version, document: original }
  return desk
}

function echoStory() {
  const doc = JSON.parse(original)
  doc.format = 'chein.studio/2'
  const [scene] = doc.story.scenes
  const fork = { ...scene, id: requestId, game: 'fork', prompt: '先去哪一站？' }
  doc.story.scenes = [
    scene, fork,
    { ...scene, id: submissionId, route: 'first' },
    { ...scene, id: reported.workId, route: 'second' },
    { ...scene, id: reported.reportId, echo: { source: requestId.toUpperCase(),
      first: '你在南站留下的明信片到了。', second: '你在北站寄出的信有了回音。' } }
  ]
  return doc
}

const clipReceipt = '0b'.repeat(32)
function clipStory(video = false) {
  const doc = video ? echoStory() : JSON.parse(original)
  const scene = doc.story.scenes[doc.story.scenes.length - 1]
  Object.assign(scene, { game: 'field', items: 'clip', prompt: '月台上传来什么？',
    clueA: (video ? 'video:9223372036854775807:12:' : 'audio:81:0:') + clipReceipt,
    clueB: '两声短笛\n北站 <候车室> & {{ 消息 }}' })
  return doc
}

test('音视频首审、复审和在架举报保留等价文字及分支回应，不展示声明凭据或请求媒体预览', async () => {
  for (const video of [false, true]) {
    for (const tab of [0, 3, 4, 5]) {
      const { ctx, open, reads, responses, writes } = tab === 5 ? reportDesk() : setup()
      if (tab === 4) responses['public-review/queue'].items[0].status = 'APPROVED'
      responses[tab === 0 ? 'submission-review/detail' : 'public-review/detail'].document = JSON.stringify(clipStory(video))
      await open(tab)
      const text = ctx.task.text
      assert.ok(text.includes(video ? '素材类型　视频' : '素材类型　音频'))
      assert.ok(text.includes(video ? '素材编号　9223372036854775807' : '素材编号　81'))
      assert.ok(text.includes(video ? '素材版本　12' : '素材版本　0'))
      assert.ok(text.includes('玩家可见的等价文字　两声短笛\n北站 <候车室> & {{ 消息 }}'))
      if (video) assert.match(text, /第5场[\s\S]*关联分支　第2场/)
      assert.equal(JSON.stringify(ctx.task).includes(clipReceipt), false)
      assert.equal(reads.some(([path]) => /clip|media|preview/i.test(path)), false)
      assert.equal(writes.length, 0)
    }
  }
})

test('音视频审核拒绝非标准引用、溢出、空等价文字与旧格式夹带的凭据', () => {
  const { h } = setup()
  const doc = clipStory()
  const scene = doc.story.scenes[0]
  const render = () => h.manuscript(JSON.stringify(doc))
  const key = scene.clueA
  for (const value of ['VIDEO:1:0:', 'image:1:0:', 'audio:0:0:', 'video:01:0:', 'audio:+1:0:',
    'audio:1:01:', 'audio:1:-1:', 'video:9223372036854775808:1:', 'audio:1:9223372036854775808:']) {
    scene.clueA = value + clipReceipt
    assert.throws(render)
  }
  for (const value of [key.toUpperCase(), key.slice(0, -1), key + ':x', key + '\n', '']) {
    scene.clueA = value
    assert.throws(render)
  }
  scene.clueA = key
  for (const value of [' \n', key, clipReceipt]) {
    scene.clueB = value
    assert.throws(render)
  }
  scene.clueB = '🚂'.repeat(4095 - Array.from(scene.prompt).length)
  assert.ok(render().includes(scene.clueB))
  scene.clueB += '车'
  assert.throws(render)
  assert.throws(() => h.manuscript(JSON.stringify(doc.story)))
  assert.throws(() => h.manuscript(key))
})

test('审核提交前仅音视频声明凭据改变也终止，原件不附在提交体内', async () => {
  for (const changed of [false, true]) {
    const { ctx, open, responses, writes } = setup()
    const detail = responses['public-review/detail']
    detail.document = JSON.stringify(clipStory())
    await open(3)
    ctx.note = '已复核等价文字'
    ctx.prepare('APPROVED')
    assert.ok(ctx.intent)
    assert.equal(JSON.stringify(ctx.intent).includes(clipReceipt), false)
    if (changed) detail.document = detail.document.replace(clipReceipt, 'c'.repeat(64))
    await ctx.submit()
    assert.equal(writes.length, changed ? 0 : 1)
    assert.equal(JSON.stringify(writes).includes(clipReceipt), false)
  }
})

test('首审、复审与在架举报均显示回应对应的原始场号，两种选择均为纯文本', async () => {
  const doc = echoStory()
  const echo = doc.story.scenes[4].echo
  echo.first = '🚂'.repeat(300)
  echo.second = '信上写着 <北站> & {{ 消息 }}'
  for (const tab of [0, 3, 4, 5]) {
    const { ctx, open, responses, writes } = tab === 5 ? reportDesk() : setup()
    if (tab === 4) responses['public-review/queue'].items[0].status = 'APPROVED'
    responses[tab === 0 ? 'submission-review/detail' : 'public-review/detail'].document = JSON.stringify(doc)
    await open(tab)
    assert.ok(ctx.task)
    const text = ctx.task.text
    assert.match(text, /第5场[\s\S]*关联分支　第2场/)
    assert.ok(text.includes('选择第一项后的回应　' + echo.first))
    assert.ok(text.includes('选择第二项后的回应　' + echo.second))
    assert.equal(writes.length, 0)
  }
})

test('有多次分支时，按场景编号关联较早的选择，不默认取最近一次', () => {
  const { h } = setup()
  const doc = echoStory()
  const scenes = doc.story.scenes
  const [fork, left, right] = scenes.slice(1, 4)
  const later = [fork, left, right].map(s => ({ ...s, id: '9' + s.id.slice(1) }))
  scenes.splice(4, 0, ...later)
  assert.match(h.manuscript(JSON.stringify(doc)), /第8场[\s\S]*关联分支　第2场/)
  scenes[7].echo.source = later[0].id
  assert.match(h.manuscript(JSON.stringify(doc)), /第8场[\s\S]*关联分支　第5场/)
})

test('工作室文件格式与回应字段严格互认，原稿、场景与回应均不接收额外字段', () => {
  const { h } = setup()
  assert.match(h.manuscript(original), /列车开往哪一站/)
  const render = doc => h.manuscript(JSON.stringify(doc))
  for (const format of ['chein.studio/1', 'chein.studio/4', '', null, undefined]) {
    assert.throws(() => render({ ...echoStory(), format }))
  }
  for (const mutate of [
    doc => { doc.secret = 'extra' },
    doc => { doc.story.privateId = 'extra' },
    (_, scenes) => { scenes[1].extra = '' },
    (_, scenes) => { delete scenes[4].echo },
    (_, scenes) => { delete scenes[4].clueB },
    (_, scenes) => { scenes[3].hint = null },
    (_, scenes) => { scenes[4].echo = null },
    (_, scenes) => { scenes[4].echo = [] },
    (_, scenes) => { scenes[4].echo.privateId = 'extra' },
    (_, scenes) => { delete scenes[4].echo.first },
    (_, scenes) => { scenes[4].echo.second = null },
    (_, scenes) => { scenes[4].echo.source = 1 }
  ]) {
    const doc = echoStory()
    mutate(doc, doc.story.scenes)
    assert.throws(() => render(doc))
  }
  const old = JSON.parse(original)
  old.story.scenes[0].echo = null
  assert.throws(() => render(old))
})

test('仅允许共同非分支场回应较早的共同分支，同号、错场、指向后文均拒绝', () => {
  const { h } = setup()
  for (const mutate of [
    s => { s[4].route = 'first' },
    s => { s[4].game = 'fork' },
    s => { s[1].route = 'second' },
    s => { s[4].echo.source = s[0].id },
    s => { s[4].echo.source = s[4].id },
    s => { s[4].echo.source = 'not-a-uuid' },
    s => { s[4].echo.source = requestId.replace(/^a/, 'b') },
    s => { s[2].id = requestId.toUpperCase() },
    s => { s.unshift(s.pop()) }
  ]) {
    const doc = echoStory()
    mutate(doc.story.scenes)
    assert.throws(() => h.manuscript(JSON.stringify(doc)))
  }
})

test('回应限制按 Unicode 标量核对，格式不符的举报原件不能产生决定', async () => {
  for (const value of ['', '   ', '🚂'.repeat(301), '甲\n乙', '甲\u0085乙', '甲\u2028乙', '甲\u2029乙',
    '\u0000', '\ud800', '\u2066甲', '甲\u202e乙', 'https://example.invalid', 'ｗｗｗ．站', 'example.invalid',
    'mailto:foo', 'file:///test', '　你在北站寄出的信有了回音。 ']) {
    const { ctx, open, responses, writes } = reportDesk()
    const doc = echoStory()
    doc.story.scenes[4].echo.first = value
    responses['public-review/detail'].document = JSON.stringify(doc)
    await open(5)
    assert.equal(ctx.task, null)
    ctx.prepare('REVOKED')
    assert.equal(ctx.intent, null)
    assert.equal(writes.length, 0)
  }
})

test('举报确认前再读两份回应，任一变化均停止提交', async () => {
  for (const option of ['first', 'second']) {
    const { ctx, open, responses, writes } = reportDesk()
    const doc = echoStory()
    const detail = responses['public-review/detail']
    detail.document = JSON.stringify(doc)
    await open(5)
    ctx.prepare('DISMISSED')
    assert.ok(ctx.intent)
    doc.story.scenes[4].echo[option] += '新内容'
    detail.document = JSON.stringify(doc)
    await ctx.submit()
    assert.equal(writes.length, 0)
    assert.equal(ctx.task, null)
  }
})

test('版本举报和挑战异议复用 TEST 请求门禁，仅放行队列读取和决定写入', async () => {
  const transport = fs.readFileSync(path.resolve(__dirname, '../../src/api/business/studioTest.js'), 'utf8')
    .replace(/^import .*$/gm, '').replace(/^export /gm, '')
  const calls = []
  const env = { NODE_ENV: 'development', VUE_APP_STUDIO_TEST_PORT: '8132', VUE_APP_BASE_API: '/dev-api' }
  const client = vm.runInNewContext(transport + '\n;({studioRead, studioWrite})', {
    process: { env }, location: { hostname: '127.0.0.1' },
    request: async config => { calls.push(config); return { code: 200, data: {} } }
  })
  const body = { reportId: reported.reportId, requestId, status: 'DISMISSED' }
  await client.studioRead('release-review/queue', { before: 48 })
  await client.studioWrite('release-review/decide', body)
  await assert.rejects(client.studioRead('release-review/decide'))
  await assert.rejects(client.studioWrite('release-review/queue', body))
  await assert.rejects(client.studioRead('release-review/detail'))
  const decision = { claimId: submissionId, requestId, status: 'UPHELD' }
  await client.studioRead('season-review/queue', { before: 39 })
  await client.studioWrite('season-review/decide', decision)
  await assert.rejects(client.studioRead('season-review/decide'))
  await assert.rejects(client.studioWrite('season-review/queue', decision))
  await assert.rejects(client.studioRead('season-review/detail'))
  env.NODE_ENV = 'production'
  await assert.rejects(client.studioWrite('release-review/decide', body))
  await assert.rejects(client.studioWrite('season-review/decide', decision))
  await assert.rejects(client.studioRead('season-review/queue'))
  assert.deepEqual(copy(calls), [
    { method: 'get', url: '/business/studio/release-review/queue', params: { before: 48 } },
    { method: 'post', url: '/business/studio/release-review/decide', data: body, headers: { repeatSubmit: false } },
    { method: 'get', url: '/business/studio/season-review/queue', params: { before: 39 } },
    { method: 'post', url: '/business/studio/season-review/decide', data: decision, headers: { repeatSubmit: false } }
  ])
})

const challenge = { id: 39, claimId: reported.reportId, scene: 6, bindingRevision: 3,
  seasonStart: 1765000000000, expiresAt: 1765604800000, won: false, firstAt: 1765000000123,
  claimedAt: 1765000000123, appealedAt: 1765000000456, reason: 'ORDER' }
function seasonDesk(options = {}) {
  const desk = setup({ write: (_, { claimId, status }) => ({ claimId, status }), ...options })
  desk.ctx.$store.getters.permissions.push('business:audit:list')
  desk.ctx.tab = 6
  desk.responses['season-review/queue'] = { items: [copy(challenge)], hasMore: false }
  return desk
}

test('异议队列只保留原次序证据，按原排位解释同毫秒记录，不显示身份和位置', async () => {
  const { ctx, reads, responses } = seasonDesk()
  const queue = responses['season-review/queue']
  Object.assign(queue.items[0], { member: 7, winner: 5, owner: 2, placeId: 12, location: '不展示' })
  queue.hasMore = true
  await ctx.load()
  const row = ctx.rows[0]
  assert.deepEqual(copy(row), challenge)
  assert.equal(ctx.next, challenge.id)
  assert.equal(ctx.timeLabel, '异议时间')
  for (const field of [row.claimId, '第6场', '绑定版本 3', '席位取得次序']) assert.ok(ctx.caption(row).includes(field))
  assert.match(ctx.seasonTime(row.firstAt), /\.123 UTC$/)
  assert.match(ctx.timeOf(row), /\.456 UTC$/)
  assert.match(source, /task\.row\.won \? '本次挑战取得席位' : '已有其他挑战先取得席位'/)
  assert.match(source, /不改变原排位，不发放奖励或现实权益/)
  queue.items = [{ ...challenge, id: 37, claimId: submissionId, reason: 'ELIGIBILITY', won: true }]
  queue.hasMore = false
  await ctx.load(null, [ctx.next])
  await ctx.load(ctx.rows[0])
  assert.match(ctx.caption(ctx.task.row), /挑战资格/)
  assert.deepEqual(reads, [['season-review/queue', {}], ['season-review/queue', { before: 39 }],
    ['season-review/queue', { before: 39 }]])
})

test('受理编号、原因、排位和时间证据不完整或游标异常时不开放异议操作', () => {
  const { ctx, h } = seasonDesk()
  const page = (items, hasMore = false) => h.pageOf(ctx.mode, { items, hasMore })
  for (const delta of [{ claimId: 'invalid' }, { reason: 'toString' }, { reason: 'OTHER' }, { won: 'false' },
    { scene: 0 }, { scene: 129 }, { bindingRevision: 0 }, { seasonStart: 0 }, { expiresAt: challenge.seasonStart },
    { firstAt: null }, { claimedAt: challenge.firstAt - 1 }, { appealedAt: challenge.claimedAt - 1 }]) {
    assert.throws(() => page([{ ...challenge, ...delta }]))
  }
  assert.throws(() => page([challenge, { ...challenge, id: 35, claimId: challenge.claimId.toUpperCase() }]))
  assert.throws(() => page([challenge, { ...challenge, id: 42, claimId: submissionId }]))
  assert.throws(() => page([], true))
  assert.throws(() => page([challenge], 'true'))
  assert.throws(() => page(Array.from({ length: 21 }, (_, i) =>
    ({ ...challenge, id: 40 - i, claimId: submissionId.slice(0, -2) + String(i).padStart(2, '0') }))))
})

test('异议须独立确认，复读原排位且只提交本单决定，回执对应后显示结论', async () => {
  for (const [status, label] of [['UPHELD', '异议成立'], ['DISMISSED', '驳回异议']]) {
    const { ctx, open, reads, writes, messages } = seasonDesk()
    await open(6)
    ctx.note = '不应传给服务端'
    for (const invalid of ['REVOKED', 'APPROVED', 'REJECTED', 'STALE']) {
      ctx.prepare(invalid)
      assert.equal(ctx.intent, null)
    }
    ctx.prepare(status)
    assert.equal(ctx.intent.label, label)
    assert.equal(writes.length, 0)
    await ctx.submit()
    assert.deepEqual(copy(writes), [['season-review/decide', { claimId: challenge.claimId, status, requestId }]])
    assert.deepEqual(reads, Array.from({ length: 4 }, () => ['season-review/queue', {}]))
    assert.ok(messages.at(-1).includes(challenge.claimId) && messages.at(-1).includes(label))
    assert.equal(ctx.task, null)
  }
})

test('挑战证据漂移、失权或回执不匹配均不宣称成功，重试复用受理编号和原请求', async () => {
  for (const delta of [{ won: true }, { reason: 'ELIGIBILITY' }, { claimId: submissionId },
    { bindingRevision: 4 }, { firstAt: challenge.firstAt - 1 }, { appealedAt: challenge.appealedAt + 1 }]) {
    const { ctx, open, writes, responses } = seasonDesk()
    await open(6)
    ctx.prepare('UPHELD')
    Object.assign(responses['season-review/queue'].items[0], delta)
    await ctx.submit()
    assert.equal(writes.length, 0)
    assert.equal(ctx.task, null)
  }
  for (const mismatch of [{ claimId: submissionId }, { status: 'DISMISSED' }]) {
    const { ctx, open, writes, messages, ids } = seasonDesk({
      write: (_, body, count) => ({ ...body, ...(count === 1 ? mismatch : {}) })
    })
    await open(6)
    ctx.prepare('UPHELD')
    await ctx.submit()
    assert.match(messages.at(-1), /未确认/)
    ctx.prepare('DISMISSED')
    await ctx.submit()
    assert.equal(ids(), 1)
    assert.equal(writes.length, 2)
    assert.equal(writes[0][1], writes[1][1])
    assert.match(messages.at(-1), /异议成立/)
  }
  const { ctx, c, reads, open, writes } = seasonDesk()
  for (const permission of ['business:audit:list', 'business:audit:review']) {
    ctx.$store.getters.permissions = [permission]
    await ctx.load()
    assert.equal(reads.length, 0)
  }
  ctx.$store.getters.permissions = ['business:audit:list', 'business:audit:review']
  await open(6)
  ctx.prepare('UPHELD')
  ctx.$store.getters.permissions.pop()
  await ctx.submit()
  c.watch.allowed.call(ctx, false)
  assert.equal(ctx.task, null)
  assert.equal(writes.length, 0)
})

test('版本举报以工单游标翻页，限制队列字段、原因和身份信息', async () => {
  const { ctx, reads, responses, h } = reportDesk()
  const queue = responses['release-review/queue']
  Object.assign(queue.items[0], { owner: '作者身份', reporter: '举报人身份', count: 999 })
  queue.hasMore = true
  await ctx.load()
  assert.deepEqual(reads, [['release-review/queue', {}]])
  assert.deepEqual(copy(ctx.rows), [reported])
  const caption = ctx.caption(ctx.rows[0])
  for (const field of ['旧车站', '第3版', '目录修订 9', reported.workId, '地点安全风险']) assert.ok(caption.includes(field))
  assert.equal(ctx.next, reported.id)
  queue.items = []
  queue.hasMore = false
  await ctx.load(null, [ctx.next])
  assert.deepEqual(reads.at(-1), ['release-review/queue', { before: reported.id }])
  const page = item => h.pageOf(ctx.mode, { items: [{ ...reported, ...item }], hasMore: false })
  for (const reason of ['UNSAFE_SITE', 'INAPPROPRIATE', 'PRIVACY', 'RIGHTS', 'BROKEN']) {
    assert.equal(page({ reason }).items[0].reason, reason)
  }
  for (const item of [{ current: undefined }, { current: 'false' }, { reportId: 'x' }, { revision: 0 },
    { workId: 'x' }, { version: 0 }, { reviewId: -1 }, { reason: 'toString' }, { reportedAt: -1 }]) {
    assert.throws(() => page(item))
  }
})

test('仅按被举报的复审号读原件，人工确认后重核同版并只写本单', async () => {
  for (const status of ['REVOKED', 'DISMISSED']) {
    const { ctx, open, writes, reads, messages } = reportDesk()
    await open(5)
    assert.match(ctx.task.text, /列车开往哪一站/)
    assert.deepEqual(reads.at(-1), ['public-review/detail', { reviewId: reported.reviewId }])
    ctx.prepare('STALE')
    assert.equal(ctx.intent, null)
    ctx.prepare(status)
    assert.equal(writes.length, 0)
    assert.equal(ctx.intent.status, status)
    await ctx.submit()
    assert.deepEqual(copy(writes), [['release-review/decide', { reportId: reported.reportId, status, requestId }]])
    assert.deepEqual(reads.slice(-3), [['release-review/queue', {}],
      ['public-review/detail', { reviewId: reported.reviewId }], ['release-review/queue', {}]])
    assert.ok(messages.includes('审核结果已确认。'))
    assert.equal(ctx.task, null)
  }
})

test('失效举报不读原件，不撤销或驳回，只有显式确认归档才能写入', async () => {
  const { ctx, open, reads, writes } = reportDesk(false)
  await open(5)
  assert.equal(ctx.task.text, undefined)
  assert.match(ctx.caption(ctx.task.row), /已失效/)
  for (const status of ['REVOKED', 'DISMISSED', 'APPROVED', 'REJECTED']) {
    ctx.prepare(status)
    assert.equal(ctx.intent, null)
  }
  ctx.prepare('STALE')
  assert.equal(writes.length, 0)
  await ctx.submit()
  assert.deepEqual(copy(writes), [['release-review/decide', { reportId: reported.reportId, status: 'STALE', requestId }]])
  assert.ok(reads.every(([route]) => route === 'release-review/queue'))
})

test('失效、换版、同名错稿、缺少授权、正文和摘要变更都使原确认失效', async () => {
  for (const mutate of [
    row => { row.current = false }, row => { row.revision++ }, row => { row.reason = 'BROKEN' },
    row => { row.reportId = submissionId }, (_, d) => { d.reviewId++ }, (_, d) => { d.version++ },
    (_, d) => { d.document = original.replace('旧车站', '新车站') },
    (_, d) => { d.privacyAuthorized = false }, (_, d) => { d.digest = 'b'.repeat(64) },
    (_, d) => { d.document = original.replace('南站', '西站') }
  ]) {
    const { ctx, open, responses, writes } = reportDesk()
    await open(5)
    ctx.prepare('REVOKED')
    assert.ok(ctx.intent)
    mutate(responses['release-review/queue'].items[0], responses['public-review/detail'])
    await ctx.submit()
    assert.equal(writes.length, 0)
    assert.equal(ctx.task, null)
    assert.equal(ctx.intent, null)
  }
})

test('举报回执逐项匹配，未确认只能按原号重试，已离队列不冒报成功', async () => {
  for (const wrong of [{ status: 'STALE' }, { reason: 'RIGHTS' }, { revision: 10 },
    { reportId: submissionId }, { workId: submissionId }]) {
    const { ctx, open, writes, ids, messages } = reportDesk(true, {
      write: (_, body, count) => ({ ...resultOf(body.status), ...(count === 1 ? wrong : {}) })
    })
    await open(5)
    ctx.prepare('REVOKED')
    await ctx.submit()
    assert.equal(ctx.attempted, true)
    assert.ok(!messages.includes('审核结果已确认。'))
    ctx.prepare('DISMISSED')
    await ctx.submit()
    assert.equal(ids(), 1)
    assert.equal(writes.length, 2)
    assert.equal(writes[0][1], writes[1][1])
    assert.ok(messages.includes('审核结果已确认。'))
  }
  const { ctx, open, writes, messages, responses } = reportDesk(true, { write: () => { throw new Error('超时') } })
  await open(5)
  ctx.prepare('DISMISSED')
  await ctx.submit()
  responses['release-review/queue'].items = []
  await ctx.submit()
  assert.equal(writes.length, 1)
  assert.match(messages.at(-1), /未重发/)
  assert.ok(!messages.includes('审核结果已确认。'))
})

test('版本举报须同时具备列表与审核权限，撤权后迟到的原稿不再展示', async () => {
  const gate = deferred()
  const { ctx, c, responses, reads, writes } = reportDesk(true, {
    read: (route, query, data) => route === 'public-review/detail' ? gate.promise : copy(data[route])
  })
  for (const allowed of ['business:audit:list', 'business:audit:review']) {
    ctx.$store.getters.permissions = [allowed]
    await ctx.load()
    assert.equal(reads.length, 0)
  }
  ctx.$store.getters.permissions = ['business:audit:list', 'business:audit:review']
  await ctx.load()
  const opening = ctx.load(ctx.rows[0])
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(reads.at(-1)[0], 'public-review/detail')
  ctx.$store.getters.permissions = ['business:audit:list']
  c.watch.allowed.call(ctx, false)
  gate.resolve(responses['public-review/detail'])
  await opening
  assert.equal(ctx.task, null)
  assert.equal(writes.length, 0)
})

const credit = { workId: '256a1033-bd53-462c-8837-30a59ee008d1', revision: 9, version: 2 }

test('初审、公开复审与在审举报显示平台的匿名来源，提交动作不带来源', async () => {
  assert.match(source, /v-if="task\.source"/)
  for (const field of Object.keys(credit)) assert.ok(source.includes('{{ task.source.' + field + ' }}'))
  for (const tab of [0, 3, 4, 5]) {
    const desk = tab === 5 ? reportDesk() : setup()
    const { ctx, responses, writes } = desk
    const key = tab === 0 ? 'submission-review/detail' : 'public-review/detail'
    if (tab === 4) responses['public-review/queue'].items[0].status = 'APPROVED'
    responses[key].source = copy(credit)
    await desk.open(tab)
    assert.deepEqual(copy(ctx.task.source), credit)
    assert.ok(Object.isFrozen(ctx.task.source))
    ctx.note = '已核对原作许可与本稿素材'
    ctx.prepare(tab === 5 ? 'DISMISSED' : tab === 4 ? 'REVOKED' : 'APPROVED')
    await ctx.submit()
    assert.equal(writes.length, 1)
    assert.equal(Object.hasOwn(writes[0][1], 'source'), false)
    assert.equal(JSON.stringify(writes).includes(credit.workId), false)
  }
})

test('历史详情无来源可读，错误编号、超限版本、额外身份或自我引用拒绝加载', async () => {
  const { h } = setup()
  for (const make of [
    value => h.taskOf(h.first, entry, { ...initialDetail, source: value }),
    value => h.taskOf(h.publish, ticket, { ...publicDetail, source: value }, events)
  ]) {
    assert.deepEqual(copy(make(null)), copy(make(undefined)))
    for (const invalid of [false, '', [], {}, { ...credit, memberId: 9 }, { ...credit, workId: submissionId },
      { ...credit, workId: '00000000-0000-0000-0000-000000000000' }, { ...credit, workId: '错误编号' },
      { ...credit, workId: credit.workId + '\n' }]) assert.throws(() => make(invalid))
    for (const field of ['version', 'revision']) {
      for (const n of [undefined, null, 0, -1, 0.5, '2', true, 2147483648]) {
        assert.throws(() => make({ ...credit, [field]: n }))
      }
    }
  }
  const report = reportDesk()
  report.responses['public-review/detail'].source = { ...credit, workId: reported.workId.toUpperCase() }
  await report.open(5)
  assert.equal(report.ctx.task, null)
})

test('确认前复读发现来源更换、消失或新增时终止提交', async () => {
  for (const tab of [0, 3]) {
    for (const [before, after] of [[credit, { ...credit, version: 3 }], [credit, null], [null, credit]]) {
      const { ctx, responses, open, writes } = setup()
      const detail = responses[tab === 0 ? 'submission-review/detail' : 'public-review/detail']
      detail.source = before
      await open(tab)
      ctx.note = '已核对材料'
      ctx.prepare('APPROVED')
      assert.ok(ctx.intent)
      detail.source = after
      await ctx.submit()
      assert.equal(writes.length, 0)
      assert.equal(ctx.task, null)
      assert.equal(ctx.intent, null)
    }
  }
})

function displayStory() {
  const doc = echoStory()
  doc.format = 'chein.studio/3'
  const scene = doc.story.scenes[0]
  Object.assign(scene, {
    chapter: { number: 1, title: '雾港启程' },
    place: { name: '示例码头', latitude: 30.25, longitude: 120.5, radius: 60 },
    styles: [{ in: 'prompt', from: 0, length: 2, style: 'heading' }, { in: 'payoff', from: 0, length: 1, style: 'letter' }],
    lines: [{ in: 'payoff', from: 0, length: 1, speaker: '守塔人' }],
    pictures: [],
    clues: [{ in: 'payoff', title: '潮汐表', body: '退潮在六点。' }]
  })
  return doc
}

test('chein.studio/3 审核台展示章节、地点、排版段落、说话人和回应侧线索卡', () => {
  const { h } = setup()
  const doc = displayStory()
  const text = h.manuscript(JSON.stringify(doc))
  const scene = doc.story.scenes[0]
  for (const shown of ['第1章　雾港启程', '示例码头', '30.25', '120.5', '60', '守塔人', '潮汐表', '退潮在六点。',
    '回应（解题后才给玩家）', '小标题　剧情第1至2字「' + Array.from(scene.prompt).slice(0, 2).join('') + '」', '信件']) {
    assert.ok(text.includes(shown), shown)
  }
  // /3 needs no echo; plain /3 renders like the same /2 scenes.
  const plain = JSON.parse(original)
  plain.format = 'chein.studio/3'
  assert.match(h.manuscript(JSON.stringify(plain)), /列车开往哪一站/)
})

test('chein.studio/3 审核台拒收未知键、越界范围、插图和旧格式里的展示字段', () => {
  const { h } = setup()
  const render = doc => h.manuscript(JSON.stringify(doc))
  for (const mutate of [
    s => { s.chapter.color = 'red' },
    s => { s.chapter.number = '1' },
    s => { s.chapter.number = 1.5 },
    s => { s.place.radius = 10 },
    s => { s.styles[0].length = 999 },
    s => { s.styles[0].style = 'red' },
    s => { s.lines[0].in = 'hint' },
    s => { s.pictures = [{ in: 'prompt', at: 0, picture: 1, caption: '图' }] },
    s => { s.clues[0].body = ' ' },
    s => { s.extra = 1 }
  ]) {
    const doc = displayStory()
    mutate(doc.story.scenes[0])
    assert.throws(() => render(doc))
  }
  for (const format of ['chein.studio/1', 'chein.studio/2']) {
    const doc = displayStory()
    doc.format = format
    assert.throws(() => render(doc))
  }
})
