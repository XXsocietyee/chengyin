'use strict'
/* r17 L15 组队社交层(roadmap #19):互补线索 / 集合点 / 团队指认 / 内鬼模式 / 同步会话 / 导演台接管。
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
const { socialView } = require('../../pages/playkit/utils/team-social.js')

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
  sync: { paused: false, leaderName: '甲', leaderNodeId: null }, imposter: { eligible: true, on: false, managed: false }, recap: [] }, over)

test('队伍面板:不在队伍不画;队员看到暂停与「跟上领队」,领队自己不显示跟随', () => {
  assert.equal(socialView({ available: false }).show, false)
  assert.equal(socialView(null).show, false)
  const v = socialView(base({ sync: { paused: true, leaderName: '甲', leaderNodeId: 102, leaderNodeName: '钟楼' } }), 101)
  assert.equal(v.paused, true)
  assert.equal(v.pauseText, '领队 甲 暂停了，等领队继续')
  assert.deepEqual(v.follow, { nodeId: 102, text: '领队在「钟楼」' })
  assert.equal(socialView(base({ sync: { leaderNodeId: 102 } }), 102).follow, null, '已在同一站')
  assert.equal(socialView(base({ isLeader: true, sync: { leaderNodeId: 102 } }), 101).follow, null)
})

test('内鬼:目标只给内鬼本人;队员只知道有内鬼;导演台接管后领队不能开关 / 开会', () => {
  assert.equal(socialView(base({ imposter: { on: true, role: 'IMPOSTER', goal: '坚持到终点都不被指认' } })).imp.secret, '你是内鬼：坚持到终点都不被指认')
  assert.equal(socialView(base({ imposter: { on: true, role: 'CREW' } })).imp.secret, '你是队员，队里藏着一名内鬼')
  const lead = socialView(base({ isLeader: true, imposter: { eligible: true, on: true, role: 'CREW', revealed: false } }))
  assert.equal(lead.imp.canToggle, true)
  assert.equal(lead.imp.canVote, true)
  const managed = socialView(base({ isLeader: true, imposter: { eligible: true, on: true, managed: true } }))
  assert.equal(managed.imp.canToggle, false)
  assert.equal(managed.imp.canVote, false)
  assert.equal(socialView(base({ isLeader: true, imposter: { eligible: false } })).imp.canToggle, false, '陌生人队不给开')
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

test('接线:encounter 声明 social=1,集合未齐 8 秒重问,卸载清计时器', () => {
  const js = read('pages/play/index.js')
  const probe = js.slice(js.indexOf('  _probeJourneyCheck(node) {'), js.indexOf('  _isJourneyCheckIntentCurrent(intent) {'))
  assert.match(probe, /nodeId: node\.nodeId, social: 1 \}/)
  assert.match(probe, /meetView\(r\.data\.rendezvous\)/)
  assert.match(probe, /if \(meet && !meet\.open\) this\._meetT = setTimeout\(\(\) => \{ this\._meetT = null; this\._probeJourneyCheck\(node\); \}, 8000\)/)
  assert.ok(probe.indexOf('stationMeet') < probe.indexOf('r5PlayerRuntime.isR5(r.data)'), 'R5 主题也出集合卡')
  assert.match(js.slice(js.indexOf('  onUnload() {'), js.indexOf('  onUnload() {') + 400), /clearTimeout\(this\._meetT\)/)
})

test('接线:队伍面板在 playkit 分包异步加载,只在场次局出现;页面接 follow / vote / state 三个事件', () => {
  const json = JSON.parse(read('pages/play/index.json'))
  assert.equal(json.usingComponents['cy-team-social'], '/pages/playkit/components/team-social/index')
  assert.equal(json.componentPlaceholder['cy-team-social'], 'view')
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /<cy-team-social wx:if="\{\{activityId && !isPreview && !isMock\}\}" id="teamSocial"[^>]*bind:follow="onTeamFollow" bind:vote="onTeamVote" bind:state="onTeamState" \/>/)
  const js = read('pages/play/index.js')
  for (const m of ['onTeamFollow(e)', 'onTeamState(e)', 'onTeamVote(e)']) assert.ok(js.includes('  ' + m + ' {'), m)
  assert.match(js, /case 'teamvote': \{ const ts = this\.selectComponent\('#teamSocial'\); if \(ts\) ts\.openAccuse\(detail\.options, this\._kit\(\)\.nodeId\); return; \}/)
  // 分包之间不能互相 require:面板只 require 自己分包的 utils 与主包
  const comp = read('pages/playkit/components/team-social/index.js')
  for (const m of comp.matchAll(/require\('([^']+)'\)/g)) assert.ok(!/pages\/play\//.test(path.posix.join('pages/playkit/components/team-social', m[1])), m[1])
  assert.ok(!/wx\.showToast|wx\.showModal/.test(comp), '轻提示走 utils/toast.js')
  assert.match(comp, /pageLifetimes: \{ show\(\) \{ this\._restart\(\); \}, hide\(\) \{ this\._stop\(\); \} \}/, '页面隐藏即停轮询')
})

test('接线:指认组件只翻到全队选的那一位,结案仍走原 submit;领队才有「全队投票」', () => {
  const js = read('pages/playkit/components/playkit-accusation/index.js')
  assert.match(js, /teamVote: \{ type: Boolean, value: false \}/)
  assert.match(js, /'teamPick, suspects': function \(pick, list\)/)
  assert.match(js, /this\.triggerEvent\('teamvote', \{ options \}\)/)
  assert.equal((read('pages/playkit/components/playkit-accusation/index.wxml').match(/bindtap="onTeamVote"/g) || []).length, 2, '内嵌与整屏两处底栏')
  assert.match(read('pages/playkit/components/playkit/index.wxml'), /team-vote="\{\{!!kit\.teamVote\}\}" team-pick="\{\{kit\.teamPick \|\| ''\}\}" bind:teamvote="onTeamVote"/)
  assert.match(read('pages/playkit/components/playkit/index.js'), /onTeamVote\(e\) \{ this\._emit\('teamvote', e\.detail\); \}/)
})

test('接线:导演台读写同一个 /api/team/social/director,改目标走 modal 校验 60 字', () => {
  const js = read('pages/club/topic-detail/director.js')
  assert.match(js, /'\/director\?clubId=' \+ clubId \+ '&activityId=' \+ activityId/)
  assert.match(js, /this\._socialSend\('POST', '\/director', body\)/)
  assert.match(js, /t\.length <= 60/)
  const wxml = read('pages/club/topic-detail/index.wxml')
  for (const act of ["item.on ? 'OFF' : 'ON'", 'GOAL', 'OPEN_VOTE', 'CLOSE_VOTE', 'RESUME', 'ASSIGN']) assert.ok(wxml.includes('data-act="' + (act.includes('?') ? '{{' + act + '}}' : act) + '"'), act)
})

test('服务端路径与客户端逐字对齐', () => {
  const ctl = fs.readFileSync(path.join(REPO, 'chengyinhub-admin/src/main/java/com/chengyinhub/web/controller/api/ApiTeamSocialController.java'), 'utf8')
  assert.match(ctl, /@RequestMapping\("\/api\/team\/social"\)/)
  for (const p of ['/state', '/sync', '/imposter', '/vote/open', '/vote/cast', '/vote/close', '/director']) assert.ok(ctl.includes('Mapping("' + p + '")'), p)
  const comp = read('pages/playkit/components/team-social/index.js')
  for (const p of ["'/sync'", "'/imposter'", "'/vote/open'", "'/vote/cast'", "'/vote/close'", "'/state?activityId='"]) assert.ok(comp.includes(p), p)
  const enc = fs.readFileSync(path.join(REPO, 'chengyinhub-admin/src/main/java/com/chengyinhub/web/controller/api/ApiPlayEncounterController.java'), 'utf8')
  assert.match(enc, /social != null && social\.intValue\(\) == 1/)
})
