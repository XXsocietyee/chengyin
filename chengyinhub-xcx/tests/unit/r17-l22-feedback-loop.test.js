'use strict'
// r17-L22 玩家反馈闭环:遇到问题半屏的请求体 / 工单 / 客服卡片,play-feedback 的埋点(开局完局、死胡同、切后台、判定久等、满意度)。
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')

const ROOT = path.join(__dirname, '../..')
const M = require('../../pages/playkit/components/play-report/model.js')

// play-feedback 依赖 analytics / client-error:替成桩,只看它发了什么
const tracked = []
const errors = []
const origLoad = Module._load
Module._load = function (req, parent, isMain) {
  if (/utils\/analytics\.js$/.test(req)) return { track: (n, p) => { tracked.push([n, p]); return true } }
  if (/utils\/client-error\.js$/.test(req)) return { reportClientError: (...a) => { errors.push(a); return true } }
  return origLoad.apply(this, arguments)
}
const fb = require('../../pages/play/utils/play-feedback.js')
Module._load = origLoad

function page(data) {
  const p = Object.assign({ data: Object.assign({ topicId: '42', routeSessionId: '123456789012345678', chapter: { id: 5 }, nextNode: { nodeId: 7 } }, data || {}) }, fb.methods())
  p.setData = (patch) => { for (const k of Object.keys(patch)) { if (k.includes('.')) { const [a, b] = k.split('.'); p.data[a] = Object.assign({}, p.data[a], { [b]: patch[k] }) } else p.data[k] = patch[k] } }
  return p
}
beforeEach(() => { tracked.length = 0; errors.length = 0 })

test('分类同时对应埋点 issueKind 与反馈接口 category;STUCK 在服务端白名单里', () => {
  const server = fs.readFileSync(path.join(ROOT, '../chengyinhub-admin/src/main/java/com/chengyinhub/web/controller/api/ApiAnalyticsController.java'), 'utf8')
  const kinds = /STAGE_ISSUE_KINDS = new HashSet<>\(Arrays\.asList\(([\s\S]*?)\)\);/.exec(server)[1]
  for (const c of M.CHOICES) {
    assert.ok(['PLACE', 'QUESTION', 'OTHER'].includes(c.fb), c.code)
    if (c.code !== 'OTHER') assert.ok(kinds.includes('"' + c.code + '"'), c.code)
  }
  const stage = require('../../pages/play/utils/stage-events.js')
  assert.ok(stage.ISSUE_CATEGORIES.some((c) => c.code === 'STUCK'))
})

test('反馈请求体:有局号才写;没写话用分类名;局号与站号是数字串', () => {
  const stuck = M.CHOICES[0]
  const ctx = { topicId: '42', runId: '123456789012345678', nodeId: '7', chapterId: '5', surface: 'chapter_end' }
  assert.deepEqual(M.feedbackBody(ctx, stuck, '  ', 'rpt-abc12345'), { runId: '123456789012345678', category: 'OTHER', content: stuck.label, requestId: 'rpt-abc12345', nodeId: '7' })
  assert.equal(M.feedbackBody(Object.assign({}, ctx, { runId: '' }), stuck, 'x', 'rpt-abc12345'), null)
  assert.equal(M.feedbackBody(ctx, M.CHOICES[3], 'x'.repeat(900), 'r').content.length, 500)
  assert.match(M.requestId(1, 0.5), /^[A-Za-z0-9._:-]{8,64}$/)   // 服务端 requestId 正则
})

test('埋点:有站按站归因,章末按章归因;OTHER 不发;properties 不带局号', () => {
  const e1 = M.issueEvent({ topicId: '42', nodeId: '7', chapterId: '5', surface: 'menu', runId: '99' }, M.CHOICES[1])
  assert.deepEqual(e1, { bizType: 'topic_node', bizId: '7', properties: { issueKind: 'NOT_FOUND', surface: 'menu', topicId: '42', chapterId: '5' } })
  const e2 = M.issueEvent({ topicId: '42', chapterId: '5', surface: 'chapter_end' }, M.CHOICES[0])
  assert.equal(e2.bizType, 'topic_chapter'); assert.equal(e2.bizId, '5')
  assert.equal(M.issueEvent({ topicId: '42' }, M.CHOICES[4]), null)
})

test('工单正文带路线 / 章 / 站 / 局 / 入口;客服卡片落公开主题详情、不带局号', () => {
  const ctx = { topicId: '42', runId: '9', nodeId: '7', chapterId: '5', surface: 'finale' }
  assert.equal(M.ticketContent(ctx, M.CHOICES[0], '点继续没反应'), '[路线 42 · 章 5 · 站 7 · 局 9 · 结局] 卡住了，点了没反应：点继续没反应')
  assert.equal(M.ticketContent({ topicId: 'x' }, null, ''), '[路线 ? · 游玩] 想联系客服')
  assert.deepEqual(M.contactCard(ctx), { title: '游玩遇到问题 · 路线 42', path: '/pages/topic/index/index?id=42' })
})

test('开局 / 完局按局号幂等,只在整局走完时记完局', () => {
  const p = page()
  p._fbRunStart(); p._fbRunStart()
  assert.equal(tracked.length, 1)
  assert.match(tracked[0][1].idempotencyKey, /^123456789012345678:start:[0-9a-z]+$/)
  assert.deepEqual(tracked[0], ['play_start', { bizType: 'topic', bizId: '42', idempotencyKey: tracked[0][1].idempotencyKey, properties: { topicId: '42' } }])
  p._fbRunFinish()
  assert.equal(tracked.length, 1, '没走完不记 route_finish')
  p.data.allDone = true; p._fbRunFinish(); p._fbRunFinish()
  assert.equal(tracked[1][0], 'route_finish'); assert.match(tracked[1][1].idempotencyKey, /^123456789012345678:finish:[0-9a-z]+$/); assert.equal(tracked.length, 2)
  page({ isPreview: true })._fbRunStart()
  assert.equal(tracked.length, 2, '预览不记')
})

test('故事流死胡同:每局每章每站只记一次,同时写一条 dead_end 实时日志', () => {
  const p = page()
  p._flowDeadEnd(7, 'para'); p._flowDeadEnd('7', 'para')
  assert.equal(tracked.length, 1)
  assert.equal(tracked[0][0], 'flow_dead_end')
  assert.deepEqual(tracked[0][1].properties, { topicId: '42', chapterId: '5', nodeId: '7', lastKind: 'para' })
  assert.equal(errors.length, 1); assert.equal(errors[0][0], 'dead_end')
  assert.deepEqual(errors[0][3], { topicId: '42', chapterId: '5', nodeId: '7', runId: '123456789012345678' })
})

test('故事流截断分支接上了死胡同记录(只记录,不改原来的 break)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'pages/play/index.js'), 'utf8')
  assert.match(src, /else if \(n && this\.data\.carol && !readOnly\) items\.push\(storyGameEntry\(n, curMood\)\);[^\n]*\n\s*else this\._flowDeadEnd\(b\.nodeId, [^\n]*\n\s*break;/)
})

test('满意度:分值 1–3、按局号幂等、不带站;组件选「不太好」请页面打开遇到问题', () => {
  const sv = M.surveyEvent({ topicId: '42', chapterId: '5', runId: '123456789012345678', nodeId: '7' }, 1)
  assert.match(sv.idempotencyKey, /^survey:123456789012345678:[0-9a-z-]+$/)
  assert.deepEqual(sv, { bizType: 'topic', bizId: '42', idempotencyKey: sv.idempotencyKey, properties: { score: 1, topicId: '42', chapterId: '5' } })
  assert.equal(M.surveyEvent({ topicId: '42' }, 4), null)
  assert.equal(M.surveyEvent({ topicId: '' }, 2), null)
  const js = fs.readFileSync(path.join(ROOT, 'pages/playkit/components/play-report/index.js'), 'utf8')
  assert.match(js, /if \(score === 1\) this\.triggerEvent\('report', \{ surface: 'survey' \}\)/)
  const p = page(); p.openPlayReport({ currentTarget: { dataset: { s: 'survey' } } })
  assert.deepEqual(p.data.rpt, { show: true, surface: 'survey', nodeId: '7', chapterId: '5' })
})

test('打开遇到问题:收起工具菜单;结局入口不挂站;切后台记在屏时长;离开记 node_abandon', () => {
  const p = page({ sessionToolsOpen: true })
  p.openPlayReport({ currentTarget: { dataset: { s: 'finale' } } })
  assert.equal(p.data.sessionToolsOpen, false)
  assert.equal(p.data.rpt.nodeId, '')
  p._fbShownAt = Date.now() - 5000; p._fbPlayHide()
  assert.equal(tracked[0][0], 'play_hide'); assert.ok(tracked[0][1].properties.msOnScreen >= 5000)
  p._fbLeave()
  assert.deepEqual(tracked[1], ['node_abandon', { bizType: 'topic', bizId: '42', properties: { nodeId: '7', chapterId: '5', via: 'leave' } }])
})

test('判定久等:30s / 120s 各记一次,回包即停表', () => {
  page()._fbPlayShow()
  const timers = []
  const deps = { setTimeout: (fn, ms) => { timers.push({ fn, ms, on: true }); return timers.length - 1 }, clearTimeout: (i) => { timers[i].on = false } }
  const stop = fb.watchVerdict('/api/play/photo', { nodeId: 7 }, deps)
  assert.deepEqual(timers.map((t) => t.ms), fb.WAIT_MS)
  timers[0].fn()
  assert.equal(tracked[0][0], 'verdict_wait')
  assert.deepEqual(tracked[0][1].properties, { topicId: '42', chapterId: '5', nodeId: '7', kind: 'photo', waitedMs: 30000 })
  assert.match(tracked[0][1].idempotencyKey, /^vw:123456789012345678:7:photo:[0-9a-z]+:30000$/)
  stop()
  assert.equal(timers[1].on, false)
  assert.equal(fb.verdictKind('/api/play/sensor-result'), 'sensor_result')
})

test('入口都接上了:工具菜单一行、章末 / 结局小旗、离开确认链接、完成页满意度、半屏组件、投诉页路径写死', () => {
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/play/index.wxml'), 'utf8')
  assert.match(wxml, /bindtap="openPlayReport" data-s="menu"/)
  assert.match(wxml, /class="rpt-flag"[^>]*data-s="\{\{showFinish \? 'finale' : 'chapter_end'\}\}"/)
  assert.match(wxml, /bindtap="onLeaveReport"/)
  assert.match(wxml, /<cy-play-report wx:if="\{\{\(allDone \|\| topicCompleted\)[^>]*mode="survey"[^>]*data-s="survey" bind:report="openPlayReport"/)
  assert.match(wxml, /<cy-play-report wx:if="\{\{rpt\.show\}\}"/)
  const json = require('../../pages/play/index.json')
  assert.equal(json.usingComponents['cy-play-report'], '/pages/playkit/components/play-report/index')
  assert.equal(json.componentPlaceholder['cy-play-report'], 'view')
  const comp = fs.readFileSync(path.join(ROOT, 'pages/playkit/components/play-report/index.wxml'), 'utf8')
  assert.match(comp, /open-type="contact" show-message-card="\{\{true\}\}" send-message-title="\{\{card\.title\}\}" send-message-path="\{\{card\.path\}\}"/)
  const js = fs.readFileSync(path.join(ROOT, 'pages/playkit/components/play-report/index.js'), 'utf8')
  assert.match(js, /\/api\/play\/feedback\/submit/)
  assert.match(js, /\/api\/support\/ticket/)
  assert.match(js, /url: '\/subpackageMember\/complaint\/index', success/)
})

// ── r17-L22 自检(2026-12-22)补的回归 ──

test('自检 8:提交失败后原样重试沿用 requestId(幂等),改了分类或那句话换新号(不撞服务端 409)', () => {
  const stuck = M.CHOICES[0], place = M.CHOICES[1]
  assert.equal(M.attemptKey(stuck, ' 点了没反应 '), M.attemptKey(stuck, '点了没反应'))
  assert.notEqual(M.attemptKey(stuck, '点了没反应'), M.attemptKey(stuck, '点了没反应，换了一句'))
  assert.notEqual(M.attemptKey(stuck, ''), M.attemptKey(place, ''))
  // 组件里按内容键换号:同键不换,换键才换
  const js = fs.readFileSync(path.join(ROOT, 'pages/playkit/components/play-report/index.js'), 'utf8')
  assert.match(js, /if \(this\._ridKey !== key\) \{ this\._rid = M\.requestId\(\); this\._ridKey = key; \}/)
  // 失败时只解开 busy,不留下「不能再提交」的状态
  assert.match(js, /const end = \(ok, msg\) => \{ this\.setData\(\{ busy: false, done: ok \}\)/)
})

test('自检 6:半屏不套 cy-sheet,根节点 fixed + 字面 z-index 高于圣诞收尾,里层不再有 fixed(Skyline)', () => {
  const dir = path.join(ROOT, 'pages/playkit/components/play-report')
  const wxml = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8')
  const wxss = fs.readFileSync(path.join(dir, 'index.wxss'), 'utf8')
  const json = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'))
  const js = fs.readFileSync(path.join(dir, 'index.js'), 'utf8')
  assert.match(js, /virtualHost: true/, '根节点要直接挂在页面根下,字面 z-index 才和故事层是兄弟')
  assert.equal(json.usingComponents['cy-sheet'], undefined)
  assert.doesNotMatch(wxml, /<cy-sheet|root-portal|style="--cy-z-/)
  const rpw = /\.rpw \{([^}]*)\}/.exec(wxss)[1]
  assert.match(rpw, /position: fixed/)
  const z = Number(/z-index: (\d+)/.exec(rpw)[1])
  const xf = fs.readFileSync(path.join(ROOT, 'pages/playkit/components/xmas-finale/index.wxss'), 'utf8')
  assert.ok(z > Number(/\.xf \{[^}]*z-index: (\d+)/.exec(xf)[1]), '要盖住圣诞收尾')
  assert.ok(z < 990, '低于分档天花板')
  const fixedCount = (wxss.match(/position: fixed/g) || []).length
  assert.equal(fixedCount, 1, '只有外壳一个 fixed,里层 absolute')
  assert.doesNotMatch(wxss, /\b(min|max)\(/)
})

test('自检:满意度「不太好」经事件 detail 带入口码(virtualHost 宿主 data-* 拿不到时也归到 survey)', () => {
  const p = page(); p.openPlayReport({ currentTarget: { dataset: {} }, detail: { surface: 'survey' } })
  assert.equal(p.data.rpt.surface, 'survey')
})

test('round-2 自检 2:GPS 站(有坐标、非圣诞颂歌)走罗盘 / 到站流程,不算死胡同;核验卡 / 玩法层开着也不算', () => {
  const p = page()
  p._flowDeadEnd(7, 'para', { nodeId: 7, lat: 31.2, lng: 121.4 })
  assert.equal(tracked.length, 0, 'GPS 站不报'); assert.equal(errors.length, 0)
  page({ journeyCheck: { show: true } })._flowDeadEnd(8, 'para', { nodeId: 8 })
  page({ playKit: { show: true } })._flowDeadEnd(9, 'para', { nodeId: 9 })
  assert.equal(tracked.length, 0, '流外入口开着不报')
  page({ carol: true })._flowDeadEnd(10, 'para', { nodeId: 10, lat: 31.2, lng: 121.4 })
  assert.equal(tracked.length, 1, '圣诞颂歌罗盘藏着:有坐标也照报(真死胡同)')
  page()._flowDeadEnd(11, 'para', { nodeId: 11 })
  assert.equal(tracked.length, 2, '无坐标、无入口 → 报')
  assert.equal(fb.reachable(null, {}), false)
  const src = fs.readFileSync(path.join(ROOT, 'pages/play/index.js'), 'utf8')
  assert.match(src, /else this\._flowDeadEnd\(b\.nodeId, [^\n]*, n\);/, '调用处把节点传进去')
})

test('round-2 自检 3:每次发生各自唯一的幂等键(重复发生不被服务端 uk 吞掉),同一次的 30s / 120s 共用前缀', () => {
  const timers = []
  const deps = { setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length - 1 }, clearTimeout: () => {} }
  page()._fbPlayShow()
  fb.watchVerdict('/api/play/answer', { nodeId: 7 }, deps)
  fb.watchVerdict('/api/play/answer', { nodeId: 7 }, deps)   // 答错再提交一次
  timers.forEach((t) => t.fn())
  const keys = tracked.map((t) => t[1].idempotencyKey)
  assert.equal(new Set(keys).size, 4, keys.join(' '))
  assert.equal(keys[0].replace(/:30000$/, ''), keys[1].replace(/:120000$/, ''))
  tracked.length = 0
  page()._flowDeadEnd(7, 'para'); page()._flowDeadEnd(7, 'para')   // 重进页面再撞到同一处
  page()._fbRunStart(); page()._fbRunStart()
  const k2 = tracked.map((t) => t[1].idempotencyKey)
  assert.equal(tracked.length, 4); assert.equal(new Set(k2).size, 4)
  const s1 = M.surveyEvent({ topicId: '42', runId: '9' }, 2), s2 = M.surveyEvent({ topicId: '42', runId: '9' }, 2)
  assert.notEqual(s1.idempotencyKey, s2.idempotencyKey)
  for (const k of keys.concat(k2, [s1.idempotencyKey])) assert.ok(k.length <= 120, '服务端 varchar(120)')
  // 断网重发:埋点队列按原对象重发,同一事件对象的键不变(analytics.track 同名同键去重)
  const an = fs.readFileSync(path.join(ROOT, 'utils/analytics.js'), 'utf8')
  assert.match(an, /item\.eventName === event\.eventName && item\.idempotencyKey === event\.idempotencyKey/)
})
