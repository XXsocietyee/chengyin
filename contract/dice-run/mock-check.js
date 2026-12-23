/* 假服务器自检：真的发请求，从开局玩到结局，再试断网、重发、别人的局。node contract/dice-run/mock-check.js */
'use strict'
const assert = require('assert'), S = require('./samples.json'), { server, call } = require('./mock-server.js')
server.listen(0, '127.0.0.1', async () => {
  const B = 'http://127.0.0.1:' + server.address().port, H = { 'content-type': 'application/x-www-form-urlencoded' }
  const post = async (op, p = {}, h = {}) => (await fetch(B + '/api/play/check/run/' + op, { method: 'POST', headers: { ...H, ...h }, body: new URLSearchParams({ topicId: '1', ...p }) })).json()
  const get = async (p = 'topicId=1') => (await fetch(B + '/api/play/check/run/state?' + p)).json(), dev = async p => (await fetch(B + '/dev/' + p)).json()
  const keys = o => Object.keys(o).sort().join()
  let n = 0; const ok = (name, c) => { assert(c, name); n++; console.log('过 ' + name) }
  try {
    const seen = {}; const look = d => { seen[d.phase] = d; return d }
    look((await get()).data); await dev('dice?n=15,7,12,3')
    let a = await post('start', { pet: 'mian' }); look(a.data); ok('开局掷 15，宠物定成绵绵', a.data.start.n === 15 && a.data.pet === 'mian')
    ok('重发开局不再掷', JSON.stringify((await post('start', { pet: 'peng' })).data) === JSON.stringify(a.data))
    ok('分点不对', (await post('points', { hp: 5, sta: 5, luck: 0 })).errorCode === 'DR_POINTS')
    a = await post('points', { hp: 4, sta: 10, luck: 1 }); look(a.data); ok('分点', a.data.phase === 'PLAY')
    await dev('hint?stop=1'); a = await post('deed', { stop: 1 }); ok('小游戏给提示', a.data.gifts[0].k === 'hint')
    a = await post('check', { stop: 1, seq: 0, payload: '{"pair":["a","1"]}' }); ok('连线判对一对', a.data.judge.result === 'step' && a.data.stat.hp === 4)
    a = await post('check', { stop: 1, seq: 1, payload: '{"pair":["b","3"]}' }); const b2 = await post('check', { stop: 1, seq: 1, payload: '{"pair":["b","3"]}' }); ok('连线错一对扣一颗，重发不多扣', a.data.stat.hp === 3 && a.data.judge.bad.join() === 'b,3' && b2.data.stat.hp === 3 && b2.data.log[0].text === '答错 -1')
    ok('没有提示不能换', (await post('hint', { stop: 1, seq: 0 })).errorCode !== undefined)
    ok('没轮到不能掷', (await post('roll', { at: 'mid' })).errorCode === 'DR_ORDER')
    for (let i = 0; i < 3; i++) await dev('stop?kind=image')
    a = await post('roll', { at: 'mid' }); look(a.data); ok('路上没过，问要不要重掷', a.data.phase === 'ASK' && a.data.mid.canReroll)
    await dev('fail?code=LOST'); let lost = false; try { await post('reroll', { at: 'mid' }) } catch (_) { lost = true }
    a = await get(); ok('断网：做了没回，重新读能看到结果', lost && a.data.mid.rerolled && a.data.mid.n === 12 && a.data.side)
    ok('支线：没选不收', (await post('side', { seq: 0, payload: '{}' })).errorCode === 'DR_BAD_REQUEST')
    a = await post('side', { seq: 0, payload: '{"optionId":"a"}' }); ok('支线做完有回礼，名字换成绵绵', a.data.side.done && a.data.side.gift.includes('绵绵') && a.data.echo[0].text.includes('绵绵'))
    for (let i = 0; i < 5; i++) await dev('stop?kind=image')
    a = await post('roll', { at: 'end' }); look(a.data); ok('结尾没过，没有幸运，直接遗憾', a.data.phase === 'DONE' && a.data.ending.version === 'regret' && a.data.card.serial)
    ok('整局没有漏掉没换的名字', !JSON.stringify(a.data).includes('{pet}'))
    ok('每个阶段的字段和样例一样', Object.values(seen).every(d => { const s = Object.values(S).find(x => x.phase === d.phase); return keys(s) === keys(d) && (!d.start || keys(s.start) === keys(d.start)) }) && Object.keys(seen).length === 5)
    ok('别人看不到这一局', (await post('accept', { at: 'end', sessionId: a.data.sessionId }, { 'x-mock-user': 'other' })).errorCode === 'DR_NOT_YOURS')
    ok('没开掷骰的主题', (await get('topicId=0')).data.enabled === false && (await post('start', { topicId: 0 })).errorCode === 'DR_OFF')
    ok('换成样例', (await dev('sample?name=' + encodeURIComponent('圆满'))).data.ending.version === 'whole' && (await get()).data.good === undefined)
    ok('不开端口直接叫，结果一样', JSON.stringify(call('me', 'GET', '/api/play/check/run/state', { topicId: 1 }).data) === JSON.stringify((await get()).data) && call('me', 'GET', '/api/play/check/run/state', { topicId: 0 }).data.enabled === false)
    await dev('off'); ok('急停', (await get()).data.enabled === false)
    console.log(n + ' 条全过')
  } catch (e) { console.log('没过 ' + e.message); process.exitCode = 1 } finally { server.closeAllConnections(); server.close() }
})
