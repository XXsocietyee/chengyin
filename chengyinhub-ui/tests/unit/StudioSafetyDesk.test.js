// 按要求未访问工作区或执行测试，由主线运行 node --test。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const source = fs.readFileSync(
  path.resolve(__dirname, '../../src/views/business/audit/StudioSafetyDesk.vue'), 'utf8'
)
const script = source.match(/<script>([\s\S]*?)<\/script>/)[1]
  .replace(/import\s*\{[^}]*\}\s*from\s*['"]@\/api\/business\/studioTest['"]/, '')
  .replace('export default', 'const component =')
const code = new vm.Script(`${script}
  ;({ component, inspect, decision, pageOf, checkUntil, siteText, cursor, blank, utc })`)
const id = '12345678-1234-4234-8234-123456789012'
const other = '22345678-1234-4234-9234-123456789012'
const requestId = '32345678-1234-4234-a234-123456789012'
const now = 1800000000000
const limit = 60000
const plain = value => JSON.parse(JSON.stringify(value))
const permissions = ['business:audit:review', 'business:audit:list']

function create(api = {}) {
  const helpers = code.runInNewContext({
    atob, btoa, setTimeout: api.timer || (() => 1), clearTimeout: () => {},
    studioRead: api.read || (async () => ({ items: [], nextBeforeId: null })),
    studioWrite: api.write || (async () => ({})),
    studioId: api.id || (() => requestId)
  })
  const c = helpers.component
  const desk = {
    ...c.data(), ...c.methods,
    $store: { getters: { permissions: permissions.slice() } }
  }
  for (const [key, fn] of Object.entries(c.computed)) {
    Object.defineProperty(desk, key, { get: fn.bind(desk) })
  }
  return { ...helpers, desk }
}

function site(mode = 'candidate') {
  const row = { id: 12, bindingId: id, revision: 3, mode, validUntil: mode === 'reviewed' ? now : null }
  const detail = {
    landmark: '地标甲', catalogName: '目录甲', catalogAddress: '地址甲', matchesCatalog: true,
    binding: {
      bindingId: id, bindingRevision: 3, mode, placeId: 8, observation: '观察说明',
      accessibleAlternative: '替代路线', opensAt: '09:00', closesAt: '18:00',
      closedDates: [], canVisit: false, validUntil: row.validUntil, feedback: null
    }
  }
  return { row, detail }
}

function phrase(status = 'PENDING') {
  return { id: 15, phraseId: id, digest: 'a'.repeat(64), text: '短句样本', status }
}

function signal() {
  return {
    id: 20, reportId: id, reason: 'HARASSMENT', kind: '互动样本', scene: 0,
    sentAt: 0, reportedAt: '2026-01-01T12:00:00', status: 'PENDING'
  }
}

function deferred() {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

async function selectPhrase(desk, status = 'PENDING') {
  desk.tab = status === 'APPROVED' ? 'approved' : 'phrase'
  const row = phrase(status)
  desk.rows = [row]
  await desk.selectRow(row)
  desk.changeChoice('REJECTED')
  desk.form.reason = '复核后不符合发送要求'
}

test('地点核验使用真实绑定编号、版本、模式和 UTC 毫秒', () => {
  const { decision, blank, utc } = create()
  const form = { ...blank(), choice: 'reviewed', basis: ' 核对目录记录 ', until: String(now + limit) }
  const cmd = decision('site', site(), form, now)
  assert.deepEqual(plain(cmd), {
    path: 'site-binding/review',
    body: { bindingId: id, expectedRevision: 3, mode: 'reviewed', basis: '核对目录记录', validUntil: now + limit, feedback: null }
  })
  assert.equal(utc(0), '0（1970-01-01T00:00:00.000Z）')
  assert.throws(() => decision('site', site(), { ...form, choice: '' }, now))
  assert.throws(() => decision('site', site(), { ...form, choice: 'APPROVED' }, now))
  assert.throws(() => decision('site', site(), { ...form, basis: ' ' }, now))
})

test('有效期必须是可表示的未来毫秒，拒绝过期、浮点及不安全整数', () => {
  const { checkUntil, decision, blank } = create()
  assert.doesNotThrow(() => checkUntil(now + 1, now))
  assert.doesNotThrow(() => checkUntil(now + limit, now))
  for (const value of [now, now - 1, now + 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => checkUntil(value, now))
  }
  for (const until of ['', '1e12', '1800000000001.0', ' 1800000000001', '2027-01-01']) {
    assert.throws(() => decision('site', site(), { ...blank(), choice: 'reviewed', basis: '依据', until }, now))
  }
})

test('暂停要求反馈，清空有效期，允许处理目录已变化的地点', () => {
  const { decision, blank } = create()
  const task = site('reviewed')
  task.detail.matchesCatalog = false
  task.detail.catalogName = null
  task.detail.catalogAddress = null
  const form = { ...blank(), choice: 'suspended', basis: '目录记录有变化', feedback: '请重新绑定地点', until: String(now + 1) }
  assert.deepEqual(plain(decision('site', task, form, now).body), {
    bindingId: id, expectedRevision: 3, mode: 'suspended', basis: '目录记录有变化',
    validUntil: null, feedback: '请重新绑定地点'
  })
  assert.throws(() => decision('site', task, { ...form, feedback: ' ' }, now))
  assert.throws(() => decision('site', task, { ...form, choice: 'reviewed' }, now))
})

test('地点详情必须匹配选中记录，拒绝缺失字段和不可审核模式', () => {
  const { inspect } = create()
  for (const changes of [
    { bindingId: other }, { bindingRevision: 4 }, { mode: 'reviewed' }, { placeId: null },
    { observation: '' }, { accessibleAlternative: null }, { closedDates: null }, { canVisit: null }
  ]) {
    const { row, detail } = site()
    Object.assign(detail.binding, changes)
    assert.throws(() => inspect('site', row, detail))
  }
  for (const mode of ['archiveOnly', 'closures', 'suspended', 'unknown']) {
    const { row, detail } = site(mode)
    assert.throws(() => inspect('site', row, detail))
  }
  const { row, detail } = site()
  detail.matchesCatalog = undefined
  assert.throws(() => inspect('site', row, detail))
})

test('地点文字按 Unicode 码点计数，拦截明显的联系方式和链接', () => {
  const { siteText } = create()
  assert.equal(siteText('甲'.repeat(500), false).length, 500)
  assert.equal(Array.from(siteText('🌍'.repeat(500), false)).length, 500)
  assert.equal(siteText('  ', true), null)
  for (const value of ['🌍'.repeat(501), ' ', 'https://example.invalid', 'www.example.invalid',
    '13800000000', '１３８００００００００', '甲@乙', '<标签>', '12345678901234567X']) {
    assert.throws(() => siteText(value, false))
  }
})

test('举报保留零值证据，只提交举报编号和允许的决定', () => {
  const { inspect, decision } = create()
  const row = signal()
  const facts = inspect('signal', row, null)
  assert.equal(facts.find(pair => pair[0] === '场景')[1], 0)
  assert.match(facts.find(pair => pair[0] === '发送时间（UTC）')[1], /^0（/)
  for (const status of ['UPHELD', 'DISMISSED']) {
    assert.deepEqual(plain(decision('signal', { row }, { choice: status })), {
      path: 'signal-review/decide', body: { reportId: id, status }
    })
  }
  assert.throws(() => decision('signal', { row }, { choice: 'APPROVED' }))
  for (const patch of [{ reason: 'OTHER' }, { scene: null }, { status: 'UPHELD' }, { kind: '' }, { sentAt: null }]) {
    assert.throws(() => inspect('signal', { ...row, ...patch }, null))
  }
})

test('短句决定沿用摘要且不提交原文，已通过短句只能撤销', () => {
  const { decision, inspect } = create()
  const row = phrase()
  for (const status of ['APPROVED', 'REJECTED']) {
    const cmd = decision('phrase', { row }, { choice: status, reason: ' 已复核内容 ' })
    assert.deepEqual(plain(cmd), {
      path: 'crew-phrases/decide', body: { phraseId: id, digest: row.digest, status, reason: '已复核内容' }
    })
  }
  const approved = { row: phrase('APPROVED') }
  assert.throws(() => decision('approved', approved, { choice: 'APPROVED', reason: '复核' }))
  assert.equal(decision('approved', approved, { choice: 'REJECTED', reason: '撤销理由' }).body.status, 'REJECTED')
  assert.throws(() => decision('phrase', { row }, { choice: 'APPROVED', reason: ' ' }))
  assert.throws(() => inspect('approved', row))
  for (const patch of [{ digest: '' }, { text: null }, { phraseId: '无效' }, { id: null }]) {
    assert.throws(() => inspect('phrase', { ...row, ...patch }))
  }
})

test('分页使用真实游标，避免长整数精度丢失和重复翻页', () => {
  const { pageOf, cursor } = create()
  const long = '9223372036854775807'
  assert.equal(cursor(long), true)
  assert.equal(cursor('9223372036854775808'), false)
  assert.equal(cursor(Number.MAX_SAFE_INTEGER + 1), false)
  assert.equal(pageOf('site', { items: [{ id: long }], nextBeforeId: long }).next, long)
  assert.equal(pageOf('signal', { items: [{ id: 8 }, { id: 4 }], hasMore: true }).next, 4)
  assert.equal(pageOf('signal', { items: [{ id: 8 }], hasMore: false }).next, null)
  assert.throws(() => pageOf('signal', { items: [], hasMore: true }))
  assert.throws(() => pageOf('signal', { items: [], hasMore: 'false' }))
  assert.throws(() => pageOf('phrase', { items: [{ id: 5 }], nextBeforeId: 5 }, 5))
  assert.throws(() => pageOf('site', { items: [{ id: 8 }, { id: 8 }] }))
  assert.throws(() => pageOf('phrase', { items: [{ id: 0 }] }))
  assert.throws(() => pageOf('site', { items: [{ id: 9 }], nextBeforeId: 7 }))
  assert.throws(() => pageOf('signal', { items: [{ id: 8 }], hasMore: false }, 8))
  assert.throws(() => pageOf('phrase', { items: [{ id: 8 }, { id: 9 }] }))
})

test('各队列使用独立路径和参数，上一页恢复原游标', async () => {
  const calls = []
  const { desk } = create({
    read: async (route, params) => {
      calls.push([route, plain(params)])
      return route === 'signal-review/queue' ? { items: [], hasMore: false } : { items: [], nextBeforeId: null }
    }
  })
  await desk.load('site', [])
  await desk.load('signal', [30])
  await desk.load('phrase', [25, 12])
  await desk.load('phrase', desk.trail.slice(0, -1))
  await desk.load('approved', [])
  assert.deepEqual(calls, [
    ['site-binding/queue', {}],
    ['signal-review/queue', { beforeId: 30 }],
    ['crew-phrases/queue', { status: 'PENDING', beforeId: 12 }],
    ['crew-phrases/queue', { status: 'PENDING', beforeId: 25 }],
    ['crew-phrases/queue', { status: 'APPROVED' }]
  ])
})

test('切换队列后迟到的响应不能覆盖新任务', async () => {
  const old = deferred()
  const { desk } = create({
    read: route => route === 'site-binding/queue' ? old.promise : Promise.resolve({ items: [phrase()], nextBeforeId: null })
  })
  const first = desk.load('site', [])
  await desk.load('phrase', [])
  await desk.selectRow(desk.rows[0])
  desk.changeChoice('REJECTED')
  desk.form.reason = '当前理由'
  old.resolve({ items: [site().row], nextBeforeId: null })
  await first
  assert.equal(desk.tab, 'phrase')
  assert.equal(desk.task.row.phraseId, id)
  assert.equal(desk.form.reason, '当前理由')
  await desk.load('approved', [])
  assert.equal(desk.task, null)
  assert.equal(desk.form.reason, '')
  assert.equal(desk.form.choice, '')
})

test('地点详情按选中行读取，迟到详情和伪造行均不能替换选择', async () => {
  const old = deferred()
  const second = site()
  second.row.id = 13
  second.row.bindingId = other
  second.detail.binding.bindingId = other
  const calls = []
  const { desk } = create({
    read: (route, params) => {
      calls.push([route, plain(params)])
      return params.bindingId === id ? old.promise : Promise.resolve(second.detail)
    }
  })
  const first = site()
  desk.rows = [first.row, second.row]
  await desk.selectRow({ ...first.row })
  assert.equal(calls.length, 0)
  const initial = desk.selectRow(first.row)
  await desk.selectRow(second.row)
  old.resolve(first.detail)
  await initial
  assert.equal(desk.task.row.bindingId, other)
  assert.equal(desk.form.choice, '')
  assert.deepEqual(calls, [
    ['site-binding/detail', { bindingId: id }],
    ['site-binding/detail', { bindingId: other }]
  ])
})

test('准备阶段不写入，确认期间防重复，失败后复用冻结的参数和请求编号', async () => {
  const first = deferred()
  const writes = [], reads = []
  let ids = 0
  const { desk } = create({
    id: () => { ids++; return requestId },
    write: (route, body) => {
      writes.push([route, body])
      return writes.length === 1 ? first.promise : Promise.resolve({})
    },
    read: async (route, params) => {
      reads.push([route, plain(params)])
      return { items: [], nextBeforeId: null }
    }
  })
  await selectPhrase(desk, 'APPROVED')
  await desk.submit()
  assert.equal(writes.length, 0)
  desk.prepare()
  desk.prepare()
  assert.equal(ids, 1)
  assert.equal(writes.length, 0)
  assert.ok(Object.isFrozen(desk.pending.body))
  const saving = desk.submit()
  await desk.submit()
  desk.cancel()
  await desk.load('signal', [])
  assert.equal(writes.length, 1)
  assert.equal(desk.tab, 'approved')
  first.reject(new Error('模拟连接中断'))
  await saving
  assert.ok(desk.pending)
  assert.equal(desk.attempted, true)
  desk.form.reason = '修改不应进入原请求'
  desk.prepare()
  await desk.submit()
  assert.equal(ids, 1)
  assert.equal(writes.length, 2)
  assert.equal(writes[0][0], 'crew-phrases/decide')
  assert.strictEqual(writes[0][1], writes[1][1])
  assert.deepEqual(plain(writes[1][1]), {
    phraseId: id, digest: 'a'.repeat(64), status: 'REJECTED',
    reason: '复核后不符合发送要求', requestId
  })
  assert.deepEqual(reads, [['crew-phrases/queue', { status: 'APPROVED' }]])
  assert.equal(desk.pending, null)
  assert.equal(desk.task, null)
  assert.equal(desk.form.reason, '')
  assert.equal(desk.noticeType, 'success')
})

test('写入成功后独立回读失败，不能再次提交旧决定', async () => {
  let writes = 0
  const { desk } = create({
    write: async () => { writes++ },
    read: async () => { throw new Error('回读失败') }
  })
  await selectPhrase(desk)
  desk.prepare()
  await desk.submit()
  assert.match(desk.notice, /提交成功.*刷新失败/)
  assert.equal(desk.pending, null)
  assert.equal(desk.task, null)
  assert.equal(desk.rows.length, 0)
  await desk.submit()
  assert.equal(writes, 1)
})

test('取消确认、生成编号失败和权限撤销均阻止写入', async () => {
  let writes = 0
  const write = async () => { writes++ }
  for (const generator of [() => { throw new Error('不可用') }, () => '错误编号', () => id.replace('-4234-', '-1234-')]) {
    const { desk } = create({ write, id: generator })
    await selectPhrase(desk)
    desk.prepare()
    assert.equal(desk.pending, null)
    await desk.submit()
  }
  const { desk, component } = create({ write })
  await selectPhrase(desk)
  desk.prepare()
  desk.cancel()
  await desk.submit()
  desk.prepare()
  desk.$store.getters.permissions = []
  await desk.submit()
  component.watch.allowed.call(desk, false)
  assert.equal(desk.task, null)
  assert.equal(desk.pending, null)
  assert.equal(desk.rows.length, 0)
  assert.equal(writes, 0)
})

test('缺少权限时拒绝读取与写入，销毁后忽略所有迟到响应', async () => {
  let reads = 0
  const waiting = deferred()
  const { desk, component } = create({ read: () => { reads++; return waiting.promise } })
  desk.$store.getters.permissions = undefined
  await desk.load('site', [])
  assert.equal(reads, 0)
  desk.$store.getters.permissions = ['*:*:*']
  const reading = desk.load('phrase', [])
  component.beforeDestroy.call(desk)
  waiting.resolve({ items: [phrase()], nextBeforeId: null })
  await reading
  assert.equal(reads, 1)
  assert.equal(desk.rows.length, 0)
  assert.equal(desk.task, null)
  assert.equal(desk.alive, false)
})

test('确认前重新检查有效期，失效时禁止发送', async () => {
  let writes = 0
  const { desk } = create({ write: async () => { writes++ } })
  desk.task = site()
  desk.form = { choice: 'reviewed', basis: '核对记录', feedback: '', until: String(Date.now() + 30000) }
  desk.prepare()
  assert.ok(desk.pending)
  desk.pending = { ...desk.pending, body: { ...desk.pending.body, validUntil: Date.now() - 1 } }
  await desk.submit()
  assert.equal(writes, 0)
  assert.match(desk.notice, /截止时间须晚于当前时间/)
})

function surveyed(observedAt = Date.now() - 1000) {
  const task = site()
  task.row.surveyState = 'PENDING'
  const photo = { assetId: 24, version: 0, observedAt, receipt: 'a'.repeat(64) }
  Object.assign(task.detail.binding, {
    surveyState: 'PENDING', photoAvailable: true,
    survey: { photo, coordinateSystem: 'GCJ-02', permissionBasis: '测试许可依据', indoorAlternative: '室内替代',
      safetyNotice: '测试避险说明', residentialDistanceM: 30, residentialBasis: '测试距离依据',
      publicAccess: true, permanent: true }
  })
  return task
}

const preview = {
  bindingId: id, revision: 3, receipt: 'a'.repeat(64), previewId: other,
  thumbnail: 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'
}

test('仅复核队列允许过滤后空页，分页仍必须严格前进', async () => {
  const calls = []
  const { desk, pageOf } = create({ read: async (route, params) => {
    calls.push([route, plain(params)])
    return { items: [], nextBeforeId: params.beforeId ? null : '11' }
  } })
  await desk.filterRecheck(true)
  assert.equal(desk.next, '11')
  await desk.load('site', [desk.next])
  assert.deepEqual(calls, [['site-binding/queue', { recheck: true }],
    ['site-binding/queue', { recheck: true, beforeId: '11' }]])
  assert.equal(pageOf('site', { items: [{ id: 12 }], nextBeforeId: '10' }, '15', true).next, '10')
  assert.throws(() => pageOf('site', { items: [], nextBeforeId: '11' }, '11', true))
  assert.throws(() => pageOf('site', { items: [{ id: 8 }], nextBeforeId: '10' }, '11', true))
})

test('过期、目录变化或撤销原图不能通过，暂停操作不带预览凭据', () => {
  const { decision, inspect } = create()
  const task = surveyed(now)
  const form = { choice: 'reviewed', basis: '测试依据', feedback: '请更新', until: String(now + 30 * 86400000) }
  const checked = { task, previewId: other, expires: now + 300000 }
  assert.throws(() => decision('site', task, form, now))
  assert.throws(() => decision('site', task, form, now, { ...checked, task: surveyed(now) }))
  assert.throws(() => decision('site', task, form, checked.expires, checked))
  assert.throws(() => decision('site', task, { ...form, until: String(+form.until + 1) }, now, checked))
  assert.equal(decision('site', task, form, now, checked).body.previewId, other)
  const b = task.detail.binding
  task.row.surveyState = 'RECHECK'
  assert.throws(() => inspect('site', task.row, task.detail))
  b.surveyState = 'RECHECK'
  b.photoAvailable = false
  assert.throws(() => decision('site', task, form, now, checked))
  const suspend = { ...form, choice: 'suspended' }
  assert.equal('previewId' in decision('site', task, suspend, now, checked).body, false)
  task.row.mode = b.mode = 'archiveOnly'
  task.row.validUntil = b.validUntil = now - 1
  b.checkedAt = now - 2
  assert.throws(() => decision('site', task, form, now, checked))
  assert.equal(decision('site', task, suspend, now, checked).body.mode, 'suspended')
})

test('查看照片须另具权限，拒绝错版、错图、外链、超大或迟到的缩略图', async () => {
  const waiting = deferred()
  let calls = 0, response = preview
  const { desk, component } = create({ write: async () => { calls++; return response } })
  desk.task = surveyed()
  await desk.openPhoto()
  assert.equal(calls, 0)
  desk.$store.getters.permissions.push('business:mediaReview:query')
  for (const patch of [{ bindingId: other }, { revision: 4 }, { receipt: 'b'.repeat(64) }, { previewId: 'x' },
    { thumbnail: 'https://example.invalid/image.webp' }, { thumbnail: preview.thumbnail + 'A'.repeat(700000) }]) {
    response = { ...preview, ...patch }
    await desk.openPhoto()
    assert.equal(desk.photo, null)
  }
  response = waiting.promise
  const operation = desk.openPhoto()
  desk.$store.getters.permissions.pop()
  component.watch.canPreview.call(desk, false)
  desk.$store.getters.permissions.push('business:mediaReview:query')
  waiting.resolve(preview)
  await operation
  assert.equal(desk.photo, null)
  assert.equal(desk.canApprove, false)
})

test('勘验须解码、主动确认、同版提交及独立回读，反馈不匹配时只能按原请求重试', async () => {
  const writes = [], reads = []
  const { row, detail } = surveyed()
  const until = Date.now() + limit
  const result = { ...detail.binding, bindingRevision: 4, mode: 'reviewed', surveyState: 'VERIFIED',
    checkedAt: Date.now(), validUntil: until, feedback: '测试反馈' }
  let wrong = true
  const { desk } = create({
    write: async (route, body) => {
      writes.push([route, body])
      return route === 'site-binding/photo' ? preview : result
    },
    read: async (route, params) => {
      reads.push([route, plain(params)])
      if (route === 'site-binding/queue') return { items: [] }
      if (reads.length === 1) return detail
      return { ...detail, binding: wrong ? { ...result, feedback: '其他记录' } : result }
    }
  })
  desk.$store.getters.permissions.push('business:mediaReview:query')
  desk.rows = [row]
  await desk.selectRow(row)
  assert.doesNotMatch(JSON.stringify(desk.task.facts), /aaaaaaa|data:image/)
  await desk.openPhoto()
  assert.deepEqual(plain(writes[0]), ['site-binding/photo', { bindingId: id, expectedRevision: 3 }])
  desk.form = { choice: 'reviewed', basis: '测试依据', feedback: '测试反馈', until: String(until) }
  desk.prepare()
  assert.equal(desk.pending, null)
  desk.photoLoaded({ target: { src: preview.thumbnail, naturalWidth: 1 } })
  assert.equal(desk.canApprove, false)
  desk.confirmed = true
  desk.prepare()
  assert.ok(desk.pending)
  await desk.submit()
  assert.deepEqual(plain(writes[1]), ['site-binding/review', {
    bindingId: id, expectedRevision: 3, mode: 'reviewed', basis: '测试依据', validUntil: until,
    feedback: '测试反馈', previewId: other, requestId
  }])
  assert.equal(desk.noticeType, 'warning')
  assert.ok(desk.pending)
  wrong = false
  await desk.submit()
  assert.strictEqual(writes[1][1], writes[2][1])
  assert.equal(reads.filter(([route]) => route === 'site-binding/detail').length, 3)
  assert.equal(desk.noticeType, 'success')
  assert.equal(desk.photo, null)
  assert.equal(desk.pending, null)
})

test('模板写入入口受权限指令限制，禁止原始 HTML、持久化及额外网络通道', () => {
  const buttons = source.match(/<el-button\b[^>]*@click="(?:prepare|submit)"[^>]*>/g)
  assert.equal(buttons.length, 2)
  for (const button of buttons) {
    assert.match(button, /v-hasPermi="\['business:audit:review'\]"/)
  }
  assert.doesNotMatch(source, /v-html|localStorage|sessionStorage|console\.|\bfetch\s*\(|XMLHttpRequest|sendBeacon/)
})
