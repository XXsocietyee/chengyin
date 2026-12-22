const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('../helpers/ui-sandbox-vm.js') // node:vm + 沙箱里装真 utils/toast.js·loading.js

const ROOT = path.resolve(__dirname, '../..')
const read = relativePath => fs.readFileSync(path.join(ROOT, relativePath), 'utf8')
const source = () => read('subpackageMember/signup/index.js')
const wxml = () => read('subpackageMember/signup/index.wxml').replace(/<!--[\s\S]*?-->/g, '')

function setPath(target, dotted, value) {
  const parts = dotted.replace(/\[(\d+)\]/g, '.$1').split('.')
  let cursor = target
  for (let index = 0; index < parts.length - 1; index += 1) {
    cursor = cursor[parts[index]] || (cursor[parts[index]] = {})
  }
  cursor[parts.at(-1)] = value
}

function loadPage(js = source()) {
  const sandbox = { requests: [], navigations: [], toasts: [] }
  const app = {
    getImgUrl: name => '/images/' + name,
    getPageSize: () => 10,
    getTotalPage: (total, size) => Math.ceil(Number(total || 0) / size),
    getRequestErrorMessage: (response, fallback) => (response && response.msg) || fallback,
    // PR10 F-W1-12:本文件的失败用例都是「已登录账号读失败」;无会话时票夹改给登录引导(见 pr10-review-ui-fixes)。
    getUserID: () => '1001',
    // DEC-F12 B:同伴席位一路(claim-phone → mine)由 dec-f12-seat-transfer.test.js 单测,这里不计入
    sendRequest(options) { if (!/\/api\/play\/seat-invitations\//.test(options.url)) sandbox.requests.push(options) },
  }
  const context = {
    getApp: () => app,
    Page(config) { sandbox.config = config },
    setTimeout(fn, ms) { sandbox.timer = { fn, ms }; return 1 },
    clearTimeout() { sandbox.timer = null },
    wx: {
      createVideoContext(id) {
        assert.equal(id, 'skyFilm')
        return { pause() { sandbox.paused = true }, play() { sandbox.paused = false } }
      },
      navigateTo(options) { sandbox.navigations.push(Object.assign({}, options)) },
      showToast(options) { sandbox.toasts.push(options && options.title) },
    },
    console,
    require(request) {
      if (request === '../../utils/play-engine.js') return require('../../utils/play-engine.js')
      // PR10 F-W1-12:页面新依赖登录引导判定(真模块,无副作用)
      if (request.endsWith('/utils/session/login-reload.js')) return require('../../utils/session/login-reload.js')
      if (request.endsWith('/utils/ticket-expiry.js')) return require('../../utils/ticket-expiry.js')
      throw new Error('unexpected require: ' + request)
    },
  }
  vm.createContext(context)
  vm.runInContext(js, context, { filename: 'subpackageMember/signup/index.js' })

  const page = Object.assign({}, sandbox.config)
  page.data = JSON.parse(JSON.stringify(sandbox.config.data))
  page.setData = (patch, callback) => {
    Object.entries(patch).forEach(([key, value]) => setPath(page.data, key, value))
    if (callback) callback()
  }
  page._walletOwner = app.getUserID()
  return { page, sandbox }
}

test('颂歌开场按媒体时间融票，切后台取消，失败或重复回调只进一次', () => {
  for (const mode of ['hide', 'error', 'end']) {
    const { page, sandbox } = loadPage()
    page.data.ticketList = [{ id: 21, kind: 'topic', ownerId: 9920001, registrationStatus: 2, paymentStatus: 2, wCarol: 'sky/' }]
    page.goTicket({ currentTarget: { dataset: { index: 0, go: '1' } } })
    page.onSkyTime({ detail: { currentTime: 2.9 } })
    assert.equal(page.data.carolStage, 1)
    if (mode !== 'error') {
      assert.equal(page.data.skyMuted, false)
      page.toggleCarol({ type: 'tap' })
      page.toggleCarol({ type: 'pause' })
      page.onSkyTime({ detail: { currentTime: 3.1 } })
      assert.equal(sandbox.paused, true)
      assert.equal(sandbox.timer, null)
      assert.equal(page.data.carolStage, 1)
      page.toggleCarol({ type: 'tap' })
      assert.equal(sandbox.paused, false)
      page.onSkyTime({ detail: { currentTime: 3.1 } })
      assert.equal(page.data.carolStage, 2)
      page.onSkyTime({ detail: { currentTime: 4.2 } })
      assert.equal(page.data.carolStage, 3)
    }
    assert.equal(sandbox.navigations.length, 0)
    if (mode === 'hide') page.onHide()
    page.finishCarol({ type: mode === 'end' ? 'ended' : 'error' })
    page.finishCarol()
    assert.equal(!!page._playedIntro, mode === 'end')
    if (sandbox.navigations.length) sandbox.navigations[0].fail()
    assert.equal(!!page._playedIntro, false)
    assert.equal(sandbox.navigations.length, mode === 'hide' ? 0 : 1)
  }
})

/* 2026-09-09 票夹合并「路线 / 场次」两个 tab(用户裁决),这个 helper 随之重写。

   原来它钉三件事,都是为「两个 tab」而设:
     ① ready 主容器只由**当前 tab** 自己的 state 与列表控制
     ② 不能让 inactive tab 的数据拉起当前 tab 的 ready 容器
     ③ tabs 必须在 ready 容器外,当前 tab 为空时仍能切到另一类票

   合并之后 ①②③ 都不再是可能出错的形态 —— 只有一个 walletState、一条 ticketList,
   没有「当前 tab / 另一类票」这回事。但它们背后的**性质**要留住,换成合并后的说法:
     · 四态互斥:loading / error / empty / ready 只能有一个成立(用 wx:if + wx:elif 串起来)
     · 首载不闪空态:两路都还在 loading 时,walletState 必须是 loading 而不是 empty
       (这条在 rebuildTicketList 里,由下面那个 test 用真实状态跑出来验)
*/
function assertWalletStatesAreExclusive(template) {
  assert.match(
    template,
    /wx:elif="\{\{walletState === 'loading'\}\}"/,
    '原票定位状态后，普通票夹loading仍由walletState控制',
  )
  for (const state of ['error', 'empty']) {
    assert.match(
      template,
      new RegExp(`wx:elif="\\{\\{walletState === '${state}'\\}\\}"`),
      `${state} 必须挂在 wx:elif 上 —— 四态用 if/elif 串起来才互斥，并列 wx:if 会同时出现两块`,
    )
  }
  assert.match(
    template,
    /class="flex-a flex-col main"\s+wx:if="\{\{walletState === 'ready' && \(!focusState \|\| focusState === 'ready'\)\}\}"/,
    'ready票夹只有无定位请求或原票已定位时才可显示',
  )
  assert.doesNotMatch(
    template,
    /activeTab2|ticketTabs|<cy-tabs/,
    '票夹不再分 tab:残留的 tab 变量或组件说明合并没做干净',
  )
}

test('票夹首载两路保持 loading，当前 tab 不闪真实空态', () => {
  const { page, sandbox } = loadPage()

  page.onLoad({})

  // 两条支线的状态挂在实例上,不进 data:wxml 渲染的只有合成后的 walletState,
  // 原料也 setData 一遍会被 U4 死数据字段门禁判红。断言跟着搬,保护的性质不变。
  assert.equal(page._topic.state, 'loading')
  assert.equal(page._activity.state, 'loading')
  // 2 → 3:2026-09-06 补了队伍入口,onLoad 多一条 /api/team/my。
  // 这里原来只数条数,数条数说不清「多的那条是什么」——改成点名:两条票列表必须都在,
  // 队伍那条必须是 silentError(它挂了只该让那一行不出,不该在票夹上盖个全局报错)。
  assert.equal(sandbox.requests.length, 3)
  assert.ok(sandbox.requests.find((r) => r.data && r.data.owner_type === 1), '缺路线票列表请求')
  assert.ok(sandbox.requests.find((r) => r.data && r.data.owner_type === 2), '缺场次票列表请求')
  const teamRequest = sandbox.requests.find((r) => r.url === '/api/team/my')
  assert.ok(teamRequest, '缺我的队伍请求')
  assert.equal(teamRequest.silentError, true, '队伍拉不到只影响那一行，不许弹全局错')

  const template = wxml()
  const components = JSON.parse(read('subpackageMember/signup/index.json')).usingComponents
  assert.equal(components['cy-state-shell'], '/components/cy/state-shell/index')
  assert.equal(components['cy-skeleton'], '/components/cy/skeleton/index')
  // 2026-09-09 合并两个 tab 之后:一套骨架、一套空态,不再分「路线票 / 场次票」两句文案。
  assert.match(template, /class="davidwu w-sk" wx:elif="\{\{walletState === 'loading'\}\}"[^>]*aria-label="正在加载我的票">\s*<view class="w-sk__card"><\/view>/)   // 1.06:骨架按票夹真页排
  assert.doesNotMatch(template, /kind="loading"/, '票券结构已知，首载应使用同构票券骨架而不是通用转圈')
  assert.match(template, /walletState === 'empty'[\s\S]{0,240}还没有票/)
  // 空态文案要把两条来路都说清 —— 合并之后用户不知道票该从哪来
})

test('票券 skeleton 保留票面与票根轮廓，加载完成时不会产生大幅布局跳变', () => {
  const skeletonWxml = read('components/cy/skeleton/index.wxml')
  const skeletonWxss = read('components/cy/skeleton/index.wxss')
  assert.match(skeletonWxml, /type === 'ticket'[\s\S]*class="sk-ticket"/)
  assert.match(skeletonWxml, /class="sk-ticket-face"[\s\S]*class="sk-ticket-stub"/)
  assert.match(skeletonWxss, /\.sk-ticket\s*\{[^}]*border-radius:\s*var\(--cy-radius-lg\)/s)
  assert.match(skeletonWxss, /\.sk-ticket-stub\s*\{[^}]*border-top:\s*2rpx dashed/s)

  const mutated = skeletonWxml.replace(/<view wx:elif="\{\{type === 'ticket'\}\}"[\s\S]*?<\/view>\n\n<!-- 卡片骨架/, '<!-- 卡片骨架')
  assert.notEqual(mutated, skeletonWxml, '变异锚点失效：未找到 ticket skeleton 分支')
  assert.throws(() => assert.match(mutated, /type === 'ticket'[\s\S]*class="sk-ticket"/), assert.AssertionError)
})

test('票夹两路只把有效非空响应标为 ready，有效空列表标为 empty', () => {
  const { page, sandbox } = loadPage()
  page.onLoad({})
  const topicRequest = sandbox.requests.find(request => request.data.owner_type === 1)
  const activityRequest = sandbox.requests.find(request => request.data.owner_type === 2)

  topicRequest.success({
    code: 200,
    data: { rows: [{ id: 11, cmsTopic: { name: '梧桐路线' } }], total: 1 },
  })
  activityRequest.success({ code: 200, data: { rows: [], total: 0 } })

  assert.equal(page._topic.state, 'ready')
  assert.equal(page._topic.list.length, 1)
  assert.equal(page._activity.state, 'empty')
  assert.equal(page._activity.list.length, 0)
})

test('票夹两路失败各自进入 error，不会停在 loading 或伪装成 empty', () => {
  const { page, sandbox } = loadPage()
  page.onLoad({})
  const topicRequest = sandbox.requests.find(request => request.data.owner_type === 1)
  const activityRequest = sandbox.requests.find(request => request.data.owner_type === 2)

  topicRequest.success({ code: 200, data: null, msg: '路线票数据异常' })
  activityRequest.fail({ errMsg: 'request:fail timeout' })

  assert.equal(page._topic.state, 'error')
  assert.equal(page._activity.state, 'error')
  // 2026-09-09 合并后:两路都 error,合成的 walletState 才是 error。
  // 只有一路失败时不判死整页(那一路的票拿不到,另一路照常显示)——见 rebuildTicketList。
  assert.equal(page.data.walletState, 'error')
  assert.match(page._topic.err, /路线票数据异常|路线票加载失败/)
  assert.match(page._activity.err, /timeout|网络/)
})

/* 2026-09-09 原 test 是「inactive tab 有票时,当前 empty 仍只显示自己的空态并可切换」。
   合并两个 tab 之后没有「当前 / 另一类」了,那个场景不存在。
   但它保护的性质更要紧,而且合并之后**更容易踩**:一路空、一路有票时,
   整页必须是 ready 并且把有票那些显示出来 —— 绝不能因为「路线票为空」就整页空态。 */
test('一路空一路有票:合起来是 ready,有票的那些照常显示', () => {
  const { page, sandbox } = loadPage()
  page.onLoad({})
  const topicRequest = sandbox.requests.find(request => request.data.owner_type === 1)
  const activityRequest = sandbox.requests.find(request => request.data.owner_type === 2)

  topicRequest.success({ code: 200, data: { rows: [], total: 0 } })
  activityRequest.success({
    code: 200,
    data: { rows: [{ id: 22, registrationStatus: 2, paymentStatus: 2, cmsActivity: { name: '周末场次' } }], total: 1 },
  })

  assert.equal(page._topic.state, 'empty')
  assert.equal(page._activity.state, 'ready')
  assert.equal(page.data.walletState, 'ready', '一路空不该把整页判成空')
  assert.equal(page.data.ticketList.length, 1)
  assert.equal(page.data.ticketList[0].wTitle, '周末场次')
  assert.equal(page.data.ticketList[0].kind, 'activity', 'kind 决定点开跳哪，不能丢')
  assertWalletStatesAreExclusive(wxml())
})

test('一路空一路失败不能显示没有票，重试只补失败支线', () => {
  for (const failedType of [1, 2]) {
    const { page, sandbox } = loadPage()
    page.onLoad({})
    const failed = sandbox.requests.find(request => request.data.owner_type === failedType)
    const empty = sandbox.requests.find(request => request.data.owner_type === 3 - failedType)
    failed.fail({ errMsg: '请求超时' })
    assert.equal(page.data.walletState, 'loading', '另一条尚未落定时仍等结果')
    empty.success({ code: 200, data: { rows: [], total: 0 } })
    assert.equal(page.data.walletState, 'error', '失败支线没有证明无票')
    assert.equal(page.data.walletErrorMsg, '请求超时')
    const count = sandbox.requests.length
    page.retryWallet()
    assert.equal(sandbox.requests.length, count + 1)
    assert.equal(sandbox.requests[count].data.owner_type, failedType)
    sandbox.requests[count].success({ code: 200, data: { rows: [], total: 0 } })
    assert.equal(page.data.walletState, 'empty')
    assert.equal(page.data.walletErrorMsg, '')
  }
})

test('一路失败另一路有票仍显示有效票，不被整页错误遮住', () => {
  const { page, sandbox } = loadPage()
  page.onLoad({})
  sandbox.requests.find(request => request.data.owner_type === 1).fail({ errMsg: '请求超时' })
  sandbox.requests.find(request => request.data.owner_type === 2).success({ code: 200, data: { rows: [{ id: 22, registrationStatus: 2, paymentStatus: 2, cmsActivity: { name: '正常票' } }], total: 1 } })
  assert.equal(page.data.walletState, 'ready')
  assert.deepEqual(Array.from(page.data.ticketList, item => item.id), [22])
})

test('负控：把 empty 从 wx:elif 改成并列 wx:if 时，互斥契约必须判红', () => {
  const template = wxml()
  const mutated = template.replace(
    `wx:elif="{{walletState === 'empty'}}"`,
    `wx:if="{{walletState === 'empty'}}"`,
  )
  assert.notEqual(mutated, template, '变异锚点失效：未找到 empty 的 wx:elif')
  assert.throws(() => assertWalletStatesAreExclusive(mutated), assert.AssertionError)
})

test('待支付和已取消票不得进 play，报名成功才带齐 id 开玩', () => {
  const { page, sandbox } = loadPage()
  const tap = (index) => ({ currentTarget: { dataset: { index } } })

  /* 2026-09-09 合并两个 tab 后入口从 goInfo 换成 goTicket,读的是合成后的 ticketList。
     ★ 这条钉的性质一个字没改:待支付 / 已取消的票**不许进 play**。
       它是资损闸 —— 让没付钱或已退的票开玩,等于白送一次体验。 */
  page.data.ticketList = [
    { id: 11, kind: 'topic', registrationStatus: 1, cmsTopic: { id: 501 } },
    { id: 12, kind: 'topic', registrationStatus: 3, cmsTopic: { id: 502 } },
    { id: 13, kind: 'topic', registrationStatus: 2, paymentStatus: 2, cmsTopic: {} },
    { id: 14, kind: 'topic', registrationStatus: 2, paymentStatus: 2, cmsTopic: { id: 990059 }, wTitle: '已经改名的四站试玩版' },
    { id: 15, kind: 'topic', registrationStatus: 2, paymentStatus: 2, cmsTopic: { id: 504 }, wTitle: '预制人生 · 同名普通活动' },
  ]

  page.goTicket(tap(0))
  assert.match(sandbox.navigations[0].url, /orderinfo\?id=11/)
  // 双击只进一次:navigateTo 在途(及落地后 600ms)再点被忽略。沙盒的 setTimeout 不执行回调,下面逐张票之间手动放闩。
  page.goTicket(tap(0))
  assert.equal(sandbox.navigations.length, 1, '在途再点同一张不得重复跳转')
  page._navigating = false
  page.goTicket(tap(1))
  assert.equal(sandbox.navigations.length, 1)
  assert.ok(sandbox.toasts.includes('票已取消'))
  page.goTicket(tap(2))
  assert.equal(sandbox.navigations.length, 1)
  page.goTicket(tap(3))
  // 主题 id / 名字都不再决定去哪个页:所有票一律进通用 play。专用分包 subpackagePrefab 已拆除
  // (曾按 /^预制人生/ 标题、后按 topicId 990059 换轨),作者配出来的《预制人生》不许再被硬编码版顶掉。
  assert.equal(sandbox.navigations[1].url, '/pages/play/index?topicId=990059&registrationId=14&entry=ticket&topicName=' + encodeURIComponent('已经改名的四站试玩版'))
  page._navigating = false
  page.goTicket(tap(4))
  assert.match(sandbox.navigations[2].url, /^\/pages\/play\/index\?topicId=504&/)
})

test('票夹只放能用的票:待支付 / 已取消 / 已过期不进票夹;已核验的票留下(F13 不限游玩次数)', () => {
  const { page, sandbox } = loadPage()
  const order = { id: 990058, ownerId: 930007, registrationStatus: 2, paymentStatus: 2,
    verificationStatus: 0, firstSuccessfulScanAt: '2026-10-01 18:16:47' }
  page._topic = { list: [], state: 'empty' }
  page._activity = { list: [order, { ...order, id: 990059, firstSuccessfulScanAt: null },
    { ...order, id: 990060, registrationStatus: 1 }, { ...order, id: 990061, registrationStatus: 3 },
    { ...order, id: 990062, registrationStatus: 4 }, { ...order, id: 990063, verificationStatus: 1 },
    { ...order, id: 990064, cmsActivity: { endTime: '2000-01-01 00:00:00' } }], state: 'ready' }
  page.rebuildTicketList()
  assert.deepEqual(Array.from(page.data.ticketList, item => item.id), [990058, 990059, 990063])
  assert.equal(page.data.walletState, 'ready')
  assert.doesNotMatch(page.data.ticketList[0].wSub, /待使用|待支付|已核验|已过期|已取消/)
  page.goTicket({ currentTarget: { dataset: { index: 0 } } })
  assert.match(sandbox.navigations[0].url, /activityId=930007&registrationId=990058&entry=ticket/)
})

test('票夹只剩过期 / 已用的票时整页是空态', () => {
  const { page } = loadPage()
  page._topic = { list: [{ id: 1, registrationStatus: 4 }], state: 'ready' }
  page._activity = { list: [{ id: 2, registrationStatus: 2, verificationStatus: 1 }], state: 'ready' }
  page.rebuildTicketList()
  assert.equal(page.data.walletState, 'empty')
})

test('报名已成功但付款未确认、关闭、退款或缺失时，不显示有效票也不能进 play', () => {
  const { page, sandbox } = loadPage()
  const rows = [0, 1, 3, 4, null, undefined].map((paymentStatus, index) => ({
    id: 800 + index, registrationStatus: 2, paymentStatus, ownerId: 63, kind: 'activity',
  }))
  page._topic = { list: [], state: 'empty' }
  page._activity = { list: rows, state: 'ready' }
  page.rebuildTicketList()
  assert.deepEqual(Array.from(page.data.ticketList), [])
  assert.equal(page.data.walletState, 'empty')
  page.data.ticketList = rows
  rows.forEach((row, index) => page.goTicket({ currentTarget: { dataset: { index } } }))
  assert.deepEqual(sandbox.navigations, [])
})

test('P-03:探索票核销一家后仍留在票夹,卡面写已核销几家;F13 全部核销 / 已核销也不再离开(不限次数)', () => {
  const { page, sandbox } = loadPage()
  page.onLoad({})
  sandbox.requests.find(request => request.data.owner_type === 1).success({ code: 200, data: { rows: [], total: 0 } })
  sandbox.requests.find(request => request.data.owner_type === 2).success({
    code: 200,
    data: { rows: [
      { id: 31, registrationStatus: 2, paymentStatus: 2, verificationStatus: 1, purchaseKind: 3,
        exploreProgress: { redeemed: 1, required: 4, completed: false, ended: false, active: true }, cmsActivity: { name: '弄堂咖啡地图' } },
      { id: 32, registrationStatus: 2, paymentStatus: 2, verificationStatus: 1, purchaseKind: 3,
        exploreProgress: { redeemed: 4, required: 4, completed: true, ended: false, active: false }, cmsActivity: { name: '已集齐的那张' } },
      { id: 33, registrationStatus: 2, paymentStatus: 2, verificationStatus: 1, cmsActivity: { name: '已核销的普通场次' } },
    ], total: 3 },
  })
  assert.equal(JSON.stringify(page.data.ticketList.map(t => t.id)), '[31,32,33]')
  assert.match(page.data.ticketList[0].wSub, /已核销 1\/4 家/)
})

test('P-27:场次票卡面写开场时间与地点,不写「场次 · 今天过期」', () => {
  const { page, sandbox } = loadPage()
  page.onLoad({})
  sandbox.requests.find(request => request.data.owner_type === 1).success({ code: 200, data: { rows: [], total: 0 } })
  sandbox.requests.find(request => request.data.owner_type === 2).success({
    code: 200,
    data: { rows: [{ id: 41, registrationStatus: 2, paymentStatus: 2,
      cmsActivity: { name: '外滩钟声', startDate: '2099-11-02 13:35:00', endDate: '2099-11-02 23:59:59', addressName: '外滩源 33 号门前' } }], total: 1 },
  })
  assert.equal(page.data.ticketList[0].wSub, '11月2日 13:35 · 外滩源 33 号门前')
})

test('P-27 / F13:城市定向通关后卡上标签写「已通关」(标签不是筛选),底部按钮是「查看记录」', () => {
  const { page, sandbox } = loadPage()
  page.onLoad({})
  sandbox.requests.find(request => request.data.owner_type === 1).success({ code: 200, data: { rows: [], total: 0 } })
  sandbox.requests.find(request => request.data.owner_type === 2).success({
    code: 200,
    data: { rows: [{ id: 51, registrationStatus: 2, paymentStatus: 2, topicCompleted: true,
      cmsActivity: { name: '外滩钟声', startDate: '2099-11-02 13:35:00', endDate: '2099-11-02 23:59:59' } }], total: 1 },
  })
  assert.equal(page.data.ticketList[0].wTag, '已通关')
  assert.equal(page.data.ticketList[0].wSub, '11月2日 13:35')
  assert.equal(page.data.ticketList[0].wGo, '查看记录')   // review-1221 P1-2:按钮字改由 walletCard 算(wGo),模板只读它
  assert.match(wxml(), /\{\{ticketList\[currentSwiperTicket\]\.wGo\}\}/)
})

test('L09-040:setData 的票只留模板和票动作要读的字段,空列表保持空', () => {
  const { page, sandbox } = loadPage()
  page._topic = { list: [], state: 'empty' }
  page._activity = { list: [], state: 'empty' }
  page.rebuildTicketList()
  assert.deepEqual(page.data.ticketList, [])
  assert.equal(page.data.walletState, 'empty')

  page._topic = { list: [{ id: 1, registrationStatus: 1, ownerId: 9,
    cmsTopic: { id: 9, name: '未付', chapters: [{ id: 1 }], intro: '整段介绍' } }], state: 'ready' }
  page.rebuildTicketList()
  assert.deepEqual(page.data.ticketList, [], '未付票滤掉后不补占位票')

  page._topic = { list: [{
    id: 11, registrationStatus: 2, paymentStatus: 2, ownerId: 7, memberId: 99,
    exploreProgress: { redeemed: 1, required: 2 },
    cmsTopic: { id: 501, name: '梧桐路线', imgUrl: 'cover.jpg', productType: 1, intro: '整段介绍', chapters: [{ id: 1 }] },
  }], state: 'ready' }
  page._activity = { list: [{
    id: 22, registrationStatus: 2, paymentStatus: 2, ownerId: 8,
    cmsActivity: { id: 63, name: '周末场次', topicId: 0, templateId: 0, intro: '场次介绍', chapters: [{ id: 2 }] },
  }], state: 'ready' }
  page._seat = { list: [{ invitationId: 12, ownerType: 1, ownerId: 41, topicId: 41, topicName: '老城夜游', topicCover: 'c.jpg', usableUntil: '2099-01-01 00:00:00' }] }
  page.rebuildTicketList()
  const topic = page.data.ticketList.find(item => item.id === 11)
  const activity = page.data.ticketList.find(item => item.id === 22)
  const seat = page.data.ticketList.find(item => item.wKey === 'seat-12')
  assert.deepEqual(Object.keys(topic).sort(), ['id', 'kind', 'ownerId', 'paymentStatus', 'registrationStatus', 'topicCompleted', 'wColor', 'wExpiry', 'wGo', 'wImg', 'wKey', 'wLocked', 'wSub', 'wTag', 'wTitle'])
  assert.equal(topic.wTitle, '梧桐路线')
  assert.equal(topic.wImg, 'cover.jpg')
  assert.equal(topic.ownerId, 501, '点票用 cmsTopic.id,不退回报名 ownerId')
  assert.equal(topic.cmsTopic, undefined)
  assert.deepEqual(Object.keys(activity).sort(), ['id', 'kind', 'ownerId', 'paymentStatus', 'registrationStatus', 'topicCompleted', 'wColor', 'wExpiry', 'wGo', 'wImg', 'wKey', 'wLocked', 'wNoGame', 'wSub', 'wTag', 'wTitle'])
  assert.equal(activity.wNoGame, true)
  assert.equal(activity.ownerId, 63)
  assert.equal(activity.cmsActivity, undefined)
  assert.equal(seat.wSeat, true)
  assert.equal(seat.ownerId, 41)
  assert.equal(seat.topicId, 41)
  assert.equal(seat.cmsTopic, undefined)
  page._myTeams = { '2:63': { id: 7, title: '队' } }
  page.data.currentSwiperTicket = page.data.ticketList.indexOf(activity)
  page.syncCurrentTeam()
  assert.equal(page.data.currentTeam.id, 7)
  page.goTicket({ currentTarget: { dataset: { index: page.data.ticketList.indexOf(topic) } } })
  assert.equal(sandbox.navigations[0].url, '/pages/play/index?topicId=501&registrationId=11&entry=ticket&topicName=' + encodeURIComponent('梧桐路线'))
  page._navigating = false
  page.goTicket({ currentTarget: { dataset: { index: page.data.ticketList.indexOf(seat) } } })
  assert.equal(sandbox.navigations[1].url, '/pages/play/index?topicId=41&entry=ticket&topicName=' + encodeURIComponent('老城夜游'))
})

function loadDeckPage() {
  const timers = []
  const writes = []
  const app = {
    getImgUrl: name => name,
    getPageSize: () => 10,
    getTotalPage: (total, size) => Math.ceil(Number(total || 0) / size),
    getRequestErrorMessage: (response, fallback) => (response && response.msg) || fallback,
    getUserID: () => '1001',
    sendRequest() {},
  }
  const context = {
    getApp: () => app,
    Page(config) { context.config = config },
    setTimeout(fn) {
      const id = timers.length + 1
      timers.push({ id, fn, cleared: false })
      return id
    },
    clearTimeout(id) {
      const timer = timers.find(item => item.id === id)
      if (timer) timer.cleared = true
    },
    wx: { showToast() {}, navigateTo() {}, getStorageSync() { return false } },
    console,
  }
  vm.createContext(context)
  vm.runInContext(source(), context, { filename: 'subpackageMember/signup/index.js' })
  const page = Object.assign({}, context.config)
  page.data = JSON.parse(JSON.stringify(context.config.data))
  page.setData = (patch) => {
    writes.push(patch)
    Object.entries(patch).forEach(([key, value]) => setPath(page.data, key, value))
  }
  page._cw = 200
  page._walletOwner = '1001'
  return { page, timers, writes }
}

// 2026-12-05 peek 卡带:翻页 / 进场不再由逻辑层计时器驱动(_settle / _armDeck / deckPoses 整套删除,动画在视图层 deck.wxs 的
// requestAnimationFrame 里跑,页面隐藏时随视图层停)。原断言「离开后计时器不再改卡面」改成更强的一条:翻页和进场根本不挂计时器。
test('离开票夹后，翻页和进场计时器不再改卡面', () => {
  const { page, timers, writes } = loadDeckPage()
  page.data.ticketList = [{ id: 1, wImg: 'a' }, { id: 2, wImg: 'b' }]
  page.data.currentSwiperTicket = 0
  page._playEnter(false)
  page.onDeckIndex({ index: 1 })
  assert.equal(typeof page._settle, 'undefined')
  assert.equal(typeof page._armDeck, 'undefined')
  assert.deepEqual(timers, [], '翻页 / 进场不挂逻辑层计时器')
  page.data.flipped = true
  page.onHide()
  assert.equal(page.data.flipped, false)
  writes.length = 0
  timers.forEach(timer => timer.fn())
  assert.deepEqual(writes, [])
})
