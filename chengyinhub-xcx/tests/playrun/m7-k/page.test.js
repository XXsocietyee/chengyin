'use strict'
// 真的故事页 + 真的 run-stage、run-pet、run-pet-mode（run-stage/index.json 里那两行这里先换成真组件的路径），对着合同里的假服务器走。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'), readFile = fs.readFileSync
fs.readFileSync = (f, ...a) => { const s = readFile(f, ...a); return typeof s === 'string' && /run-stage[\\/]index\.json$/.test(String(f)) ? s.replace(/("run-pet(-mode)?": *")[^"]*"/g, (_, h, m) => h + '../run-pet' + (m || '') + '/index"') : s }
// 假小程序的查询没有 node()，换成它有的 fields()，拿到的都是「没有画布」
const Module = require('node:module'), compile = Module.prototype._compile
Module.prototype._compile = function (src, file) { return compile.call(this, /playrun[\\/]components[\\/]run-(pet|ground)[\\/]/.test(file) ? src.replace(/\.node\(\)/g, '.fields({ node: true })') : src, file) }
const { open, fetched, sleep } = require('../story-page/kit.js'), W = require('../pet/lib/wxml.js')
const page = ['index.wxml', 'dice-top.wxml'].map((f) => readFile(path.join(X, 'pages/play', f), 'utf8')).reduce((a, b) => { assert.ok(a.includes('<include src="dice-top.wxml" />')); return a.replace('<include src="dice-top.wxml" />', () => b) })

async function opening(w, held) {
  // 页面给总控的资料变了，照小程序那样送过去
  const set = w.page.setData; w.page.setData = (p, cb) => { if (held && held.on && 'chEnter' in p) p = { ...p, chEnter: 'on' }; set(p, cb); if (w.stage.c && Object.keys(p).some((k) => k.startsWith('dice.page'))) w.stage.c.setData({ page: w.page.data.dice.page }) }
  await w.enter(); if (held) w.page.setData({ reducedMotion: false }); await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出'); if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); if (held) w.page.setData({ chEnter: 'on' }); await w.tap('run-points'); await w.until(() => w.scene === 'story', '进故事')
}
const kid = (w, n) => w.stage.c.kids[n], spy = (c, log) => { for (const n of ['act', 'say', 'enter', 'tuck']) { const f = c[n]; c[n] = (...a) => { log.push([n, ...a]); return f.apply(c, a) } } }
/** 这一屏真的画出来的节点（只看故事页自己的 wxml） */
const drawn = (src, data) => { const out = []; W.walk(W.expand(W.parse(src), { ...data, plim: { head: (l) => l, end: () => true, go: () => false }, img: { one: (x) => x, fit: (x) => x }, lk: { rows: () => [] }, hud: { topBanner: () => '' }, helpHere: { on: () => false }, slines: {}, pfall: {}, ring: { svg: () => '' } }), (n) => { if (n.text != null) { out.push(n.text); return } const at = {}; for (const k in n.at) { const v = typeof n.at[k] === 'string' ? n.at[k].replace(/\s+/g, ' ').trim() : n.at[k]; if (v !== '' && v != null) at[k] = v } out.push(n.tag + JSON.stringify(at)) }); return out }
const find = (data, re) => drawn(page, data).filter((s) => re.test(s))

test('没开掷骰：节点、样式、字一个不多一个不少，不取分包、不发请求', async (t) => {
  const n = fetched.length, w = await open({ topic: 9, dice: false }); t.after(() => w.close()); await w.enter()
  assert.equal(fetched.length, n); assert.deepEqual(w.log.filter((l) => l.includes('/check/run/')), []); assert.equal(w.page.data.dice.on, false); assert.deepEqual(Object.keys(w.page.data.dice).filter((k) => !['on', 'look', 'pal', 'leads', 'cards', 'seat', 'maps', 'mini'].includes(k)), []); assert.equal(w.page._dicePet, undefined)
  // 把所有认 dice 的写法从模板里抹掉，就是没加这些以前的模板；两份画出来要一样
  // 章名那一处是三元：没开掷骰走的就是 chapter.name，抹回原来的写法
  const own = page.replace(/ dice="\{\{[^"]*dice\.on[^"]*\}\}"/g, ''), clean = own.replace(/!dice\.on \|\| carol \|\| dice\.storyTitle == null \? chapter\.name : dice\.storyTitle/g, 'chapter.name').replace(/!carol && chapterCards\.length > 1 \? '，切换章节' : dice\.on \? '，看护照' : ''/g, "!carol && chapterCards.length > 1 ? '，切换章节' : ''").replace(/ && !dice\.on/g, '').replace(/dice\.sum \|\| /g, '').replace(/\{\{!dice\.way\}\}/g, '{{true}}').replace(/ (bindtouchstart|bindtouchend)="\{\{dice[^"]*"/g, '').replace(/\{\{((?!\}\})[\s\S])*?\}\}/g, (m) => (/\bdice\./.test(m) && !/dice\.(mid|end|side|more|echo|ready|lock|look|seat|cards|leads|maps|mini)\b/.test(m) ? (/^\{\{!?dice/.test(m) || /\? /.test(m) ? '' : m) : m)).replace(/wx:if=""/g, 'wx:if="{{false}}"')
  assert.ok(clean.length < page.length - 900)
  const d = { ...w.page.data, lookOn: true, lookClass: 'look--cyber', companionInfo: { name: '伴', idle: 'a.png' }, storyMap: false, sky: false, kitReady: true, walkPill: { voice: 'v', on: 1, min: true } }
  const a = drawn(own, d), b = drawn(clean, d); assert.deepEqual(a, b); assert.ok(a.length > 40); assert.deepEqual(a.filter((s) => /dice-|onDice/.test(s) && !s.includes('dice-card.wxml')), [])
  // 滑、点、返回都走原来的
  w.page.onChapterScroll({ detail: { scrollTop: 10, scrollHeight: 900 } }); w.page.openLeaveConfirm(); assert.equal(w.page.data.leavePop.show, true); assert.equal(w.page.data.dice.on, false); assert.deepEqual(Object.keys(w.page.data.dice).filter((k) => !['on', 'look', 'pal', 'leads', 'cards', 'seat', 'maps', 'mini'].includes(k)), []); assert.equal(fetched.length, n)
})

test('进出、收起、进宠物模式、返回两次', async (t) => {
  const w = await open({ rolls: [15, 19] }); t.after(() => w.close()); const held = { on: true }; await opening(w, held); const d = () => w.page.data.dice, p = w.page, log = []
  assert.equal(d().fade, 'opacity:0', '还没走进来先不露出来'); const c = kid(w, 'run-pet'); assert.ok(c, '真组件挂上了'); spy(c, log)
  p.setData({ chEnter: 'on' }); await sleep(80); assert.equal(log.length, 0, '章首的字还在写，它先不进来'); p.setData({ chapterGate: { ...p.data.chapterGate, show: true } }); held.on = false; p.setData({ chEnter: '' }); await sleep(260); assert.equal(log.length, 0, '章首的门还盖着，它在底下走玩家看不到'); p.setData({ 'chapterGate.show': false })
  await w.until(() => d().fade === '', '露出来'); assert.ok(!log.some((l) => l[0] === 'enter'), '它就在站点卡上，不另外走进来'); assert.equal(d().name, '阿蓬'); assert.match(d().face, /peng\/idle@small\.webp/)
  assert.equal(find(p.data, /onDicePet.*和阿蓬玩/).length, 0, '入口只在站点卡上'); assert.equal(find({ ...p.data, companionInfo: { name: '伴' } }, /fx-story__chr is-none/).length, 1, '原来的角色按钮收起')
  await sleep(320); log.length = 0; p.onChapterScroll({ detail: { scrollTop: 10, scrollHeight: 900 } }); assert.deepEqual(log[0], ['act', 'walk', 420])
  // 收起 → 掷骰 → 回来还是收着
  c.onFold(); assert.equal(c.data.tucked, true); await w.stop(); await w.until(() => w.run.canRoll === 'mid' || w.run.road.now > 1, '走一站'); let g = 0; while (w.run.canRoll !== 'mid' && g++ < 6) await w.stop()
  p.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } }); await w.until(() => w.scene === 'duel', '掷骰'); assert.equal(d().hud, 'is-dz'); { const up = drawn(page, p.data), i = up.findIndex((x) => /chfull is-proto dice-bar/.test(x)); assert.ok(i > 0 && up.slice(i).some((x) => x.includes(p.data.chapter.name)), '掷骰的画面盖着，主题名和章名在上面还看得见') } assert.match(d().ghost, /rotate\(-16deg\)/); assert.equal(find(p.data, /fx-story__hd is-dz|fx-story__hd[^"]*is-dz/).length, 1); assert.deepEqual(d().page.petAt, { tucked: true })
  await sleep(60); assert.equal(d().ghost, ''); await w.tap('run-duel'); await w.until(() => w.run.mid, '掷出'); if (!w.run.mid.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.until(() => w.scene === 'story', '回故事'); assert.equal(d().hud, '')
  assert.notEqual(kid(w, 'run-pet'), c); assert.equal(kid(w, 'run-pet').data.tucked, true, '回来还收着'); kid(w, 'run-pet').onTap(); assert.equal(kid(w, 'run-pet').data.tucked, false)
  // 往左划进宠物模式
  const at = (type, x, y) => ({ type, currentTarget: { dataset: {} }, touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] })
  p.onDicePet(at('touchstart', 300, 400)); p.onDicePet(at('touchend', 250, 400)); assert.equal(w.scene, 'story'); p.onDicePet(at('touchstart', 300, 400)); p.onDicePet(at('touchend', 200, 480)); assert.equal(w.scene, 'story', '斜着划不算'); p.onDicePet(at('touchstart', 200, 400)); p.onDicePet(at('touchend', 320, 400)); assert.equal(w.scene, 'story', '往右划不算')
  p.onDicePet(at('touchstart', 300, 400)); p.onDicePet(at('touchend', 200, 420)); await w.until(() => w.scene === 'pet', '宠物模式')
  assert.equal(d().name, '阿蓬'); assert.equal(d().hud, 'is-pt', '故事那一条马上让位'); assert.equal(d().fade, 'opacity:0'); await sleep(20); assert.equal(d().fade, 'opacity:1;transition:opacity 0.45s'); assert.ok(kid(w, 'run-pet-mode').data.on); assert.ok(kid(w, 'run-pet-mode').data.top >= p.data.chrome.contentTop + 64, '组件自己的那一排在顶栏下面')
  // 顶栏：名字、罗盘和米数、背包、故事、齿轮；没有「更多」、没有地点名
  p.setData({ storyDistText: '180 米', flowCompass: { needle: 40, state: 'far', text: '180 米' }, nextNode: { ...p.data.nextNode, name: '某某书店' } })
  const all = drawn(page, p.data), i = all.findIndex((s) => s.includes('chfull is-proto dice-bar')), bar = all.slice(i); assert.ok(i > 0)
  for (const k of ['阿蓬', '故事', '"aria-label":"背包"', '"aria-label":"设置"', '"data-k":"settings"', 'openPSheet', 'flow-needle']) assert.ok(bar.some((s) => s.includes(k)), '顶栏缺 ' + k)
  assert.ok(!bar.some((s) => /某某书店|游玩工具|更多/.test(s)), '出现了不该有的'); p.openPSheet({ currentTarget: { dataset: { k: 'settings' } } }); assert.equal(p.data.pSheet, 'settings'); p.setData({ pSheet: '' })
  // 「故事」回正文；正在收的时候再点不算
  p.onDicePet({ currentTarget: { dataset: { do: 'close' } } }); assert.equal(p.data.leavePop.show, false); assert.match(d().fade, /opacity:0.*\.45s/); assert.equal(d().veil, false); assert.equal(d().bar, '', '顶栏当场换回故事那一条'); assert.equal(d().hud, ''); p.onDicePet({ currentTarget: { dataset: { do: 'close' } } }); assert.equal(p.data.leavePop.show, false, '正在收的时候再点不算')
  await w.until(() => w.scene === 'story', '回故事'); assert.equal(d().bar, ''); assert.equal(d().hud, ''); p.openLeaveConfirm(); assert.equal(p.data.leavePop.show, true)
})

test('挖到零件：出「获得」、记住、下次进来不再挖；下一站的东西跟着换', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w); const p = w.page, d = () => p.data.dice; await w.until(() => d().name, '资料到了')
  const run = { ...w.run, leg: { stop: 1, thing: 'gate', part: 'key', play: 'strike', count: 5, paper: 'note' }, deeds: [] }
  p.setData({ nextNode: { ...p.data.nextNode, lat: 31.2, lng: 121.4 } }); p._loc = { latitude: 31.202, longitude: 121.4 }; p._dicePet.run(run)
  const leg = d().page.petMode.leg; assert.deepEqual([leg.thing, leg.part, leg.carry, leg.stop, leg.got, leg.done, leg.arrived], ['gate', 'key', 'note', 1, false, false, false]); assert.ok(leg.m > 200 && leg.m < 240); assert.equal(leg.m0, leg.m)
  p._loc = { latitude: 31.201, longitude: 121.4 }; p._dicePet.locate(); assert.ok(d().page.petMode.leg.m < 120); assert.equal(d().page.petMode.leg.m0, leg.m, '一共几米不变')
  p.onDicePet({ currentTarget: { dataset: { do: 'open' } } }); await w.until(() => w.scene === 'pet', '宠物模式');
  p.onDicePage({ detail: { type: 'pet.take', payload: { stop: 1, part: 'key' } } }); await w.until(() => d().got, '获得'); { const { k, ...card } = d().got; assert.ok(k); assert.deepEqual(card, { t: '获得 铜钥匙', s: '第 1 站用 · 已装进背包', g: '铜' }) } { const all = drawn(page, { ...p.data, dice: { ...d(), scene: 'pet' } }); assert.ok(all.findIndex((x) => /^proto-sheets/.test(x) && x.includes('铜钥匙')) > all.findIndex((x) => x.includes('id":"diceStage')), '提示挂在宠物模式上面') } assert.equal(d().page.petMode.leg.got, true)
  p._dicePet.run({ ...run, deeds: [1] }); assert.equal(d().page.petMode.leg.done, true); p._dicePet.run({ ...run, leg: null, road: { ...run.road, now: null, over: true } }); assert.equal(d().page.petMode.leg, null)
})

test('没定位也开得了小游戏：一次都没量到算到了；量到过又丢了照上一次的；都不记到站', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w); const p = w.page; await w.until(() => p.data.dice.name, '资料到了')
  const run = { ...w.run, leg: { stop: 1, thing: 'gate', part: 'key', play: 'strike', count: 5, paper: 'note' }, deeds: [] }, sent = w.log.length, came = (w.arrived || []).length
  p.setData({ nextNode: { ...p.data.nextNode, lat: 31.2, lng: 121.4 } })
  const at = (m, state) => { p.setData({ 'flowCompass.state': state || 'far' }); p._loc = m == null ? null : { latitude: 31.2 + m / 111195, longitude: 121.4 }; p._dicePet.run(run); const l = p.data.dice.page.petMode.leg; return [l.arrived, l.m] }
  assert.deepEqual(at(null), [true, null])
  const far = at(300); assert.equal(far[0], false); assert.ok(Math.abs(far[1] - 300) < 3)
  assert.deepEqual(at(null), far, '丢了定位忽然变成到了')
  const near = at(40, 'here'); assert.equal(near[0], true); assert.ok(Math.abs(near[1] - 40) < 3); assert.deepEqual(at(null), near)
  assert.deepEqual(w.log.slice(sent).filter((l) => /arrive/.test(l)), []); assert.equal((w.arrived || []).length, came)
})

test('下一站卡片右边：有图才让出位置，只在下一站那张', async () => {
  const w = await open({ rolls: [15] }); await opening(w); const base = { ...w.page.data, sky: false }, n = base.nextNode.nodeId, para = [{ kind: 'game', nodeId: n, text: '甲', go: '去' }, { kind: 'game', nodeId: 1, text: '乙', go: '去' }]; w.close()
  const on = { ...base, chapterParas: para, paraLimit: 99, dice: { ...base.dice, at: n, obj: 'o-gate.webp', what: '大门', room: 'padding-right:104px;' } }
  // 一站只有一个入口：平时在站点卡上；正文最后那一格（dice.seat）摆了这一站，站点卡就收成 0 高，图跟到那一格；章末不再单摆一张
  const count = (d) => [find(d, /^image.*dice-obj.*大门/).length, find(d, /padding-right:104px/).length, find(d, /height:0;min-height:0/).length]
  assert.deepEqual(count(on), [1, 1, 0]); const seat = { ...on, dice: { ...on.dice, seat: { id: n, name: '甲', addr: '样例', h: 90, see: true, own: true, map: true } } }
  assert.deepEqual(count(seat), [2, 2, 1]); assert.deepEqual(count({ ...seat, dice: { ...seat.dice, seat: { ...seat.dice.seat, own: false } } }), [1, 1, 1], '那一格是别处给的按钮，图不再摆一遍')
  assert.deepEqual(count({ ...seat, dice: { ...seat.dice, at: 999 } }), [0, 0, 1], '图是别的站的，都不摆')
  assert.equal(find({ ...on, dice: base.dice }, /padding-right:104px|dice-obj/).length, 0)
})

test('五只都换得过来：名字、头像、顶栏都跟着，不出现别只', async (t) => {
  for (const [id, name] of [['douya', '豆芽'], ['gudu', '咕嘟'], ['mashu', '麻薯'], ['mian', '绵绵']]) {
    const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w); const p = w.page; p._dicePet.run({ ...w.run, pet: id }); await w.until(() => p.data.dice.name === name, name)
    assert.match(p.data.dice.face, new RegExp(id + '/idle@small')); p.onDicePet({ currentTarget: { dataset: { do: 'open' } } }); await w.until(() => w.scene === 'pet', '宠物模式'); assert.equal(p.data.dice.name, name); assert.ok(!JSON.stringify([p.data.dice.bar, p.data.dice.face, p.data.dice.ghost]).match(/阿蓬|peng/)); w.close()
  }
})

test('减弱动态：不淡，直接到位；关掉以后不留定时器写页面', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); w.page.setData({ reducedMotion: true }); await opening(w); const p = w.page; p.setData({ reducedMotion: true }); await w.until(() => p.data.dice.name, '资料到了')
  p.onDicePet({ currentTarget: { dataset: { do: 'open' } } }); await w.until(() => w.scene === 'pet', '宠物模式'); assert.equal(p.data.dice.fade, 'transition:none'); assert.ok(!p.data.dice.ghost); p.onDicePet({ currentTarget: { dataset: { do: 'close' } } }); assert.equal(w.scene, 'story', '当场回来')
  p._diceOff(); assert.equal(p.data.dice.on, false); assert.deepEqual(Object.keys(p.data.dice).filter((k) => !['on', 'look', 'pal', 'leads', 'cards', 'seat', 'maps', 'mini'].includes(k)), []); await sleep(120); assert.equal(p.data.dice.on, false); assert.deepEqual(Object.keys(p.data.dice).filter((k) => !['on', 'look', 'pal', 'leads', 'cards', 'seat', 'maps', 'mini'].includes(k)), [])
})

test('骰子起不来换成按钮路：宠物、头像、顶栏一起收干净，原来的角色按钮回来', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w); const p = w.page; await w.until(() => p.data.dice.name, '资料到了')
  p.onDicePet({ currentTarget: { dataset: { do: 'open' } } }); await w.until(() => p.data.dice.bar, '宠物模式'); p._diceFail(true); await sleep(80)
  for (const k of ['face', 'name', 'bar', 'backFx', 'hud', 'shade', 'ghost', 'fade', 'got']) assert.ok(!p.data.dice[k], k + ' 还留着')
  assert.equal(p._dicePet, null); assert.equal(find({ ...p.data, companionInfo: { name: '伴' } }, /is-none/).length, 0); p.openLeaveConfirm(); assert.equal(p.data.leavePop.show, true)
})

test('刚点开宠物模式、组件还没挂好就点「故事」：等它好了回故事', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w); const p = w.page; await w.until(() => p.data.dice.name, '资料到了')
  const pick = p._diceStage.selectComponent; let hide = true; p._diceStage.selectComponent = function (id) { return hide && id === '#run-pet-mode' ? null : pick.call(this, id) }
  p.onDicePet({ currentTarget: { dataset: { do: 'open' } } }); await w.until(() => w.scene === 'pet', '宠物模式'); for (let i = 0; i < 2; i += 1) p.onDicePet({ currentTarget: { dataset: { do: 'close' } } }); assert.equal(p.data.leavePop.show, false)
  await sleep(60); assert.equal(w.scene, 'pet'); hide = false; await w.until(() => w.scene === 'story', '自己回故事'); assert.equal(p.data.leavePop.show, false)
})
