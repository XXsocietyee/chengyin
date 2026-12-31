'use strict'
/* r17 L15 组队社交层(roadmap #19):互补线索 / 集合点 / 团队指认 / 内鬼模式 / 队友进度 / 导演台接管。
 * 纯函数逐条测 + 接线源码契约(页面 / 指认组件 / 导演台 / 服务端路径逐字对齐)。 */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const ROOT = path.resolve(__dirname, '../..')
const REPO = path.resolve(ROOT, '..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const { roleCardView } = require('../../pages/play/utils/role-card-view.js')
const { meetView } = require('../../pages/play/utils/team-social.js')
const { socialView, layerOf, panelBodyHeight } = require('../../pages/playkit/utils/team-social.js')

const view = (id, body) => ({ roleId: id, label: id + '角色', body, items: [] })

test('互补线索:一人多块全画,底部写手上几块;别人那块不补', () => {
  const card = roleCardView({ role: 'A', roleLabel: '门牌前半', views: [view('A', '甲'), view('C', '丙')], requiredFragments: { total: 4, held: 2 } })
  assert.equal(card.mode, 'team')
  assert.deepEqual(card.sections.map((s) => s.body), ['甲', '丙'])
  assert.deepEqual(card.sections.map((s) => s.label), ['A角色', 'C角色'])
  assert.equal(card.footer, '你手上 2/4 块线索，和队友交换才能作答')
  const one = roleCardView({ role: 'B', views: [view('B', '乙')], requiredFragments: { total: 4, held: 1 } })
  assert.equal(one.sections.length, 1)
  assert.match(one.footer, /1\/4/)
  // 老形状(没有 requiredFragments)一字不变
  const legacy = roleCardView({ role: 'A', views: [view('A', '甲')] })
  assert.equal(legacy.footer, '队友在看另一份')
  assert.equal(roleCardView({ role: 'SOLO', views: [view('A', '甲'), view('B', '乙')], requiredFragments: { total: 2, held: 2 } }).mode, 'solo')
})

test('集合卡:没到齐列出还在路上的人和最多等几分钟;到齐 / 等满才有正文', () => {
  const wait = meetView({ open: false, total: 3, arrived: 2, waiting: ['丙'], waitSeconds: 300 })
  assert.equal(wait.open, false)
  assert.equal(wait.title, '集合点 · 2/3 人已到')
  assert.equal(wait.body, '还在路上：丙')
  assert.equal(wait.note, '最多再等 5 分钟')
  const open = meetView({ open: true, timedOut: true, title: '钟楼下', body: '全员到齐' })
  assert.deepEqual(open, { open: true, title: '钟楼下', body: '全员到齐', note: '等满时间了，先到的人先看' })
  assert.equal(meetView({ open: true }), null, '到齐但作者没写正文:不画空卡')
  assert.equal(meetView(null), null)
})

const base = (over) => Object.assign({ available: true, teamId: 1, isLeader: false, memberCount: 3,
  imposter: { on: false, managed: false }, recap: [] }, over)

test('队伍面板:不在队伍不画;每个队友一行 —— 头像、名字、已到 / 在路上 / 未出发 / 已走完、章节和站、做完几站', () => {
  assert.equal(socialView({ available: false }).show, false)
  assert.equal(socialView(null).show, false)
  const v = socialView(base({ members: [
    { name: '甲', avatar: 'https://img/1.png', leader: true, me: false, status: 'ARRIVED', chapter: '第二章', station: '钟楼', done: 3 },
    { name: '乙', status: 'MOVING', station: '外滩', done: 2 },
    { name: '', status: 'NOT_STARTED', done: 0 },
    { name: '丁', status: 'DONE', done: 7 },
    { name: '戊', status: '将来的新状态' },
  ] }))
  assert.deepEqual(v.members[0], { k: 0, name: '甲', avatar: 'https://img/1.png', leader: true, status: '已到', tone: 'ok', where: ' · 第二章 · 钟楼', done: 3 })
  assert.deepEqual(v.members.map((m) => m.status + m.where), ['已到 · 第二章 · 钟楼', '在路上 · 外滩', '未出发', '已走完', '未出发'])
  assert.deepEqual(v.members.map((m) => m.tone), ['ok', 'go', 'idle', 'ok', 'idle'])
  assert.equal(v.members[2].name, '队友')
  assert.equal(v.members[4].done, 0)
  assert.deepEqual(socialView(base({})).members, [], '面板没打开时服务端不带进度')
})

test('内鬼:路线没配就什么都没有;目标只给内鬼本人;玩家没有开关;导演台接管后领队不能开会', () => {
  const off = socialView(base({ isLeader: true })).imp
  assert.equal(off.on, false); assert.equal(off.secret, ''); assert.equal(off.canVote, false)
  assert.ok(!('canToggle' in off), '玩家不能开关内鬼')
  assert.equal(socialView(base({ imposter: { on: true, role: 'IMPOSTER', goal: '坚持到终点都不被指认' } })).imp.secret, '你是内鬼：坚持到终点都不被指认')
  assert.equal(socialView(base({ imposter: { on: true, role: 'CREW' } })).imp.secret, '你是队员，队里藏着一名内鬼')
  assert.equal(socialView(base({ isLeader: true, imposter: { on: true, role: 'CREW', revealed: false } })).imp.canVote, true)
  assert.equal(socialView(base({ isLeader: true, imposter: { on: true, managed: true } })).imp.canVote, false)
  assert.equal(socialView(base({ imposter: { on: true, role: 'CREW' } })).imp.canVote, false, '队员不能开会')
})

test('投票:公布前只有票数和自己的选择;公布后复盘谁投了谁,内鬼轮揭晓', () => {
  const open = socialView(base({ vote: { id: 'v1', kind: 'ACCUSE', closed: false, voted: 2, total: 3, myChoice: 's2',
    options: [{ id: 's1', label: '管家' }, { id: 's2', label: '厨师' }] } }))
  assert.equal(open.vote.title, '全队指认')
  assert.equal(open.vote.progress, '已投 2/3')
  assert.deepEqual(open.vote.options.map((o) => o.mine), [false, true])
  assert.equal(open.vote.result, null)
  const done = socialView(base({ vote: { id: 'v2', kind: 'IMPOSTER', closed: true, total: 3, voted: 3, result: {
    choice: 's0', label: '甲', tie: false, tally: [{ id: 's0', label: '甲', count: 2 }], ballots: [{ name: '乙', label: '甲' }],
    imposter: { name: '甲', goal: '坚持到终点都不被指认', caught: true } } } }))
  assert.equal(done.vote.result.head, '全队选了：甲')
  assert.deepEqual(done.vote.result.ballots.map((b) => b.line), ['乙 → 甲'])
  assert.equal(done.vote.result.imposter, '抓到了！内鬼是 甲，目标：坚持到终点都不被指认')
  const tie = socialView(base({ vote: { id: 'v3', kind: 'ACCUSE', closed: true, result: { tie: true, tally: [], ballots: [] } } }))
  assert.equal(tie.vote.result.head, '票数相同，没有结论')
  assert.equal(tie.vote.choice, '')
})

test('接线:encounter 声明 social=1,集合未齐 8 秒重问,卸载清计时器', t => {
  const js = read('pages/play/index.js')
  const probe = js.slice(js.indexOf('  _probeJourneyCheck(node) {'), js.indexOf('  _isJourneyCheckIntentCurrent(intent) {'))
  assert.match(probe, /nodeId: node\.nodeId, social: 1 \}/)
  assert.match(probe, /meetView\(r\.data\.rendezvous\)/)
  // 自检(第 8 条):成功、非 200、网络失败三条路都交给 _meetRetry,失败不会停在「还在路上」
  assert.match(probe, /\|\| !r\.data\) return this\._meetRetry\(node\);/)
  assert.match(probe, /clearTimeout\(this\._meetT\); this\._meetRetry\(node\);/)
  assert.match(probe, /\}\)\.catch\(\(\) => this\._meetRetry\(node\)\);/)
  assert.ok(probe.indexOf('stationMeet') < probe.indexOf('r5PlayerRuntime.isR5(r.data)'), 'R5 主题也出集合卡')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { page } = require('../lib/play-page').loadPlay()
  let retried = false
  page._meetT = setTimeout(() => { retried = true }, 8000)
  page.onUnload()
  t.mock.timers.tick(8000)
  assert.equal(retried, false)
  assert.equal(page._meetT, null)
})

test('接线:队伍面板在 playkit 分包异步加载,只在场次局出现;页面接 vote / state / layer 三个事件', () => {
  const json = JSON.parse(read('pages/play/index.json'))
  assert.equal(json.usingComponents['cy-team-social'], '/pages/playkit/components/team-social/index')
  assert.equal(json.componentPlaceholder['cy-team-social'], 'view')
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /<cy-team-social wx:if="\{\{activityId && !isPreview && !isMock\}\}" id="teamSocial"[^>]*bind:vote="onTeamVote" bind:state="onTeamState" bind:layer="onTeamLayer" \/>/)
  const js = read('pages/play/index.js')
  for (const m of ['onTeamState(e)', 'onTeamVote(e)']) assert.ok(js.includes('  ' + m + ' {'), m)
  assert.match(js, /case 'teamvote': \{ const ts = this\.selectComponent\('#teamSocial'\); if \(ts\) ts\.openAccuse\(detail\.options, this\._kit\(\)\.nodeId\); return; \}/)
  // 分包之间不能互相 require:面板只 require 自己分包的 utils 与主包
  const comp = read('pages/playkit/components/team-social/index.js')
  for (const m of comp.matchAll(/require\('([^']+)'\)/g)) assert.ok(!/pages\/play\//.test(path.posix.join('pages/playkit/components/team-social', m[1])), m[1])
  assert.ok(!/wx\.showToast|wx\.showModal/.test(comp), '轻提示走 utils/toast.js')
  assert.match(comp, /pageLifetimes: \{ show\(\) \{ this\._restart\(\); \}, hide\(\) \{ this\._stop\(\); \} \}/, '页面隐藏即停轮询')
})

test('接线:指认组件只翻到全队选的那一位,结案仍走原 submit;这一站配了、且是领队才有「全队投票」', () => {
  const js = read('pages/playkit/components/playkit-accusation/index.js')
  assert.match(js, /teamVote: \{ type: Boolean, value: false \}/)
  assert.match(js, /'teamPick, suspects': function \(pick, list\)/)
  assert.match(js, /this\.triggerEvent\('teamvote', \{ options \}\)/)
  assert.equal((read('pages/playkit/components/playkit-accusation/index.wxml').match(/bindtap="onTeamVote"/g) || []).length, 2, '内嵌与整屏两处底栏')
  assert.match(read('pages/playkit/components/playkit/index.wxml'), /team-vote="\{\{!!kit\.teamVote\}\}" team-pick="\{\{kit\.teamPick \|\| ''\}\}" bind:teamvote="onTeamVote"/)
  const { accusationKit } = require('../../pages/play/utils/playkit-questo.js')
  assert.equal(accusationKit({ accusation: { enabled: true } }, {}, (x) => x).teamVoteOn, false, '缺省关')
  assert.equal(accusationKit({ accusation: { enabled: true, teamVote: true } }, {}, (x) => x).teamVoteOn, true)
  const page = read('pages/play/index.js'), i = page.indexOf('  onTeamState(e) {')
  const { onTeamState } = eval('({' + page.slice(i, page.indexOf('\n  },', i) + 4) + '})')
  const run = (kit, detail) => { const c = { data: { playKit: { kit } }, set: null, setData(o) { this.set = o } }; onTeamState.call(c, { detail }); return c.set }
  const leader = { available: true, isLeader: true }
  assert.deepEqual(run({ type: 'accusation', teamVoteOn: true }, leader), { 'playKit.kit.teamVote': true })
  assert.equal(run({ type: 'accusation', teamVoteOn: false }, leader), null, '没配:领队也没有')
  assert.equal(run({ type: 'accusation', teamVoteOn: true }, { available: true, isLeader: false }), null, '队员没有')
  assert.deepEqual(run({ type: 'accusation', teamVoteOn: true, teamVote: true }, { available: false }), { 'playKit.kit.teamVote': false }, '离队就收起')
  assert.match(read('pages/playkit/components/playkit/index.js'), /onTeamVote\(e\) \{ this\._emit\('teamvote', e\.detail\); \}/)
})

test('接线:导演台读写同一个 /api/team/social/director,改目标走 modal 校验 60 字', () => {
  const js = read('pages/club/topic-detail/director.js')
  assert.match(js, /url: '\/api\/team\/social\/director', method: method, data: data/)
  assert.match(js, /this\._socialSend\('GET', \{ clubId: clubId, activityId: activityId \}\)/)
  assert.match(js, /this\._socialSend\('POST', body\)/)
  assert.match(js, /t\.length <= 60/)
  const wxml = read('pages/club/topic-detail/index.wxml')
  for (const act of ["item.on ? 'OFF' : 'ON'", 'GOAL', 'OPEN_VOTE', 'CLOSE_VOTE', 'ASSIGN']) assert.ok(wxml.includes('data-act="' + (act.includes('?') ? '{{' + act + '}}' : act) + '"'), act)
})

test('旧后端没有队伍接口(404):停轮询、不标「网络不稳」;断网照旧接着问', () => {
  let def; const prev = { C: global.Component, g: global.getApp }
  let reply = { code: 404, msg: '请求路径不存在' }
  global.Component = (d) => { def = d }; global.getApp = () => ({ sendRequest: (o) => o.fail(reply) })
  const file = path.join(ROOT, 'pages/playkit/components/team-social/index.js'); delete require.cache[file]; require(file)
  const make = () => Object.assign({ data: { activityId: 5, open: false, offline: false, v: { show: false } }, setData(p) { Object.assign(this.data, p) }, triggerEvent() {}, _t: setInterval(() => {}, 1e6) }, def.methods)
  try {
    const a = make(); a._read(); assert.equal(a._t, null); assert.equal(a._idle, true); assert.equal(a.data.offline, false)
    reply = {}; const b = make(); b._read(); assert.ok(b._t); assert.equal(b.data.offline, true); clearInterval(b._t)
  } finally { global.Component = prev.C; global.getApp = prev.g }
})

test('服务端路径与客户端逐字对齐', () => {
  const ctl = fs.readFileSync(path.join(REPO, 'chengyinhub-admin/src/main/java/com/chengyinhub/web/controller/api/ApiTeamSocialController.java'), 'utf8')
  assert.match(ctl, /@RequestMapping\("\/api\/team\/social"\)/)
  for (const p of ['/state', '/vote/open', '/vote/cast', '/vote/close', '/director']) assert.ok(ctl.includes('Mapping("' + p + '")'), p)
  const comp = read('pages/playkit/components/team-social/index.js')
  for (const p of ['vote/open\'', 'vote/cast\'', 'vote/close\'', 'state\'']) assert.ok(comp.includes("'/api/team/social/" + p), p)
  for (const p of ['/sync', '/imposter']) assert.ok(!ctl.includes('Mapping("' + p + '")') && !comp.includes('social' + p), '已撤:' + p)
  const enc = fs.readFileSync(path.join(REPO, 'chengyinhub-admin/src/main/java/com/chengyinhub/web/controller/api/ApiPlayEncounterController.java'), 'utf8')
  assert.match(enc, /social != null && social\.intValue\(\) == 1/)
})

// ---- 自检(2026-12-22):Skyline 上队伍按钮 / 队伍面板要压过故事;面板能滚、小屏放得下 ----
const team = (over) => Object.assign({ available: true, isLeader: false, memberCount: 3, imposter: {} }, over)

test('自检:宿主层级 —— 面板打开铺满,平时只占右下按钮,不在队伍不占位', () => {
  assert.equal(layerOf(socialView(null), false), 'none')
  assert.equal(layerOf(socialView(null), true), 'none')
  assert.equal(layerOf(socialView(team()), false), 'bar')
  assert.equal(layerOf(socialView(team()), true), 'full')
})

test('自检:队伍面板高度 —— 8 个选项在 iPhone SE 上封顶 58% 屏高可滚;内容少时按内容', () => {
  const opts = Array.from({ length: 8 }, (_, i) => ({ id: 's' + i, label: '嫌疑人' + i }))
  const v = socialView(team({ isLeader: true, vote: { id: 'v1', kind: 'ACCUSE', options: opts, voted: 1, total: 3 } }))
  const se = { windowWidth: 375, windowHeight: 667 }
  const h = panelBodyHeight(v, se)
  assert.equal(h, Math.floor(667 * 0.58), '小屏封顶,剩下的靠 scroll-view 滚')
  assert.ok(h + 120 < 667, '面板标题和故事顶部还露得出来')
  const loading = panelBodyHeight(socialView(team()), se)
  assert.equal(loading, panelBodyHeight(socialView(team({ members: [{}, {}, {}] })), se), '进度没回来先按人数占好位,不跳高')
  assert.ok(loading > 180 && loading < 220, '3 个队友三行:' + loading)
  assert.equal(panelBodyHeight(v, { windowWidth: 430, windowHeight: 932 }) <= 932 * 0.58, true)
})

test('自检:Skyline 规则 —— 宿主 fixed + 字面 z-index;组件里没有 fixed / overflow-y:auto / var() 层级 / gap,面板内容在 scroll-view', () => {
  const page = read('pages/play/index.wxss')
  assert.match(page, /\.ts-host\{ position:fixed; z-index:900; display:block; \}/)
  assert.match(page, /\.ts-host--full\{ top:0; right:0; bottom:0; left:0; \}/)
  assert.match(read('pages/play/index.wxml'), /<cy-team-social [^>]*class="ts-host ts-host--\{\{teamLayer \|\| 'none'\}\}"/)
  assert.ok(read('pages/play/index.js').includes("  onTeamLayer(e) { const l = (e.detail && e.detail.layer) || 'none'; if (l !== this.data.teamLayer) this.setData({ teamLayer: l }); }"))
  const css = read('pages/playkit/components/team-social/index.wxss')
  assert.ok(!/position:\s*fixed/.test(css), '组件里不许 fixed(压不过 .chfull,且 fixed 套 fixed 在 Skyline 不上屏)')
  assert.ok(!/overflow-y\s*:\s*auto/.test(css), 'Skyline 的 overflow-y:auto 不滚,用 scroll-view')
  assert.ok(!/z-index/.test(css), '层级只在宿主上写字面量')
  assert.ok(!/\bgap\s*:/.test(css) && !/\b(min|max)\(/.test(css))
  const wxml = read('pages/playkit/components/team-social/index.wxml')
  assert.match(wxml, /<scroll-view class="ts-body" scroll-y [^>]*style="height:\{\{bodyH\}\}px">/)
  assert.ok(!/root-portal/.test(wxml))
  assert.match(wxml, /<view class="ts-panel">/, '面板不 catchtouchmove,不挡 scroll-view 滚动')
  const comp = read('pages/playkit/components/team-social/index.js')
  assert.match(comp, /this\.triggerEvent\('layer', \{ layer: this\._layer = layer \}\)/)
})

test('自检:集合卡重问 —— 还在等且站卡开着才 8 秒再问(失败后也接着问);到齐 / 换站 / 收起不再问', () => {
  const js = read('pages/play/index.js')
  const i = js.indexOf('  _meetRetry(node) {')
  const src = js.slice(i, js.indexOf('\n  },', i) + 4)
  const page = eval('({' + src + '})')
  const timers = []
  const realSet = global.setTimeout, realClear = global.clearTimeout
  global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length }
  global.clearTimeout = () => {}
  try {
    const probed = []
    const ctx = (meet, sheet) => Object.assign(Object.create(page), { data: { stationMeet: meet, sheet }, _probeJourneyCheck: (n) => probed.push(n.nodeId) })
    const node = { nodeId: 7 }
    ctx({ nodeId: 7, open: false }, { show: true, node: { nodeId: '7' } })._meetRetry(node)
    assert.equal(timers.length, 1); assert.equal(timers[0].ms, 8000)
    timers[0].fn(); assert.deepEqual(probed, [7])
    ctx({ nodeId: 7, open: true }, { show: true, node: { nodeId: 7 } })._meetRetry(node)
    ctx({ nodeId: 7, open: false }, { show: false, node: { nodeId: 7 } })._meetRetry(node)
    ctx({ nodeId: 7, open: false }, { show: true, node: { nodeId: 8 } })._meetRetry(node)
    ctx(null, { show: true, node: { nodeId: 7 } })._meetRetry(node)
    assert.equal(timers.length, 1, '到齐 / 收起 / 换站 / 没有集合卡都不再问')
  } finally { global.setTimeout = realSet; global.clearTimeout = realClear }
})

test('业主 12-22:游玩页不要快捷动作 —— 队伍层只读:没有求助 / 感谢星 / 短句,也没有暂停 / 跟上领队 / 开关内鬼', () => {
  const dir = 'pages/playkit/components/team-social/index'
  const src = read(dir + '.js') + read(dir + '.wxml')
  assert.doesNotMatch(src, /team\/signal|找队友|求助|请提示|感谢星|短句|暂停|跟上|social\/sync|social\/imposter|内鬼模式/)
  assert.equal(fs.existsSync(path.join(REPO, 'chengyinhub-admin/src/main/java/com/chengyinhub/web/controller/api/ApiTeamSignalController.java')), false)
})
