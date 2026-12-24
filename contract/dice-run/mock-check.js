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
    ok('支线提示：点一次给一条，不扣东西', a.data.side.hintLeft === 2 && (a = await post('hint', { stop: 0, seq: 0 })).data.side.hints.length === 1 && a.data.side.hintLeft === 1 && a.data.swaps === 0)
    a = await post('side', { seq: 0, payload: '{"optionId":"a"}' }); ok('支线做完有回礼，名字换成绵绵', a.data.side.done && a.data.side.gift.includes('绵绵') && a.data.echo[0].text.includes('绵绵'))
    { const b0 = a.data.stat.luck; a = await post('reroll', { at: 'mid', seq: 0 }); ok('再掷重发不多扣，幸运也没扣', a.data.stat.luck === b0 && a.data.mid.rerolls === 1)
      const s0 = a.data.stat.sta, b1 = await post('heal', { what: 'sta', seq: 0, ball: 1 }), b2 = await post('heal', { what: 'sta', seq: 0, ball: 1 }), b3 = await post('heal', { what: 'sta', seq: 1, ball: 1 })
      ok('恢复球：一次一点，重发不多补，太快不收；还有的时候不许直接放行', b1.data.stat.sta === s0 + 1 && b2.data.stat.sta === s0 + 1 && b3.errorCode === 'DR_TOO_SOON' && (await post('heal', { what: 'sta', seq: 1, ball: 2 })).errorCode === 'DR_ORDER') }
    for (let i = 0; i < 5; i++) await dev('stop?kind=image')
    a = await post('roll', { at: 'end' }); look(a.data); ok('结尾没过，不自动定', a.data.phase === 'ASK' && a.data.end.canReroll); a = await post('accept', { at: 'end' }); look(a.data); ok('认了就是遗憾', a.data.phase === 'DONE' && a.data.ending.version === 'regret' && a.data.card.serial)
    ok('整局没有漏掉没换的名字', !JSON.stringify(a.data).includes('{pet}'))
    ok('每个阶段的字段和样例一样', Object.values(seen).every(d => { const s = Object.values(S).find(x => x.phase === d.phase); return keys(s) === keys(d) && (!d.start || keys(s.start) === keys(d.start)) }) && Object.keys(seen).length === 5)
    ok('别人看不到这一局', (await post('accept', { at: 'end', sessionId: a.data.sessionId }, { 'x-mock-user': 'other' })).errorCode === 'DR_NOT_YOURS')
    { const pl = (seq, pair, x) => post('check', { topicId: 0, nodeId: 7001, seq, payload: JSON.stringify({ pair }), ...x })
      const a1 = await pl(0, ['a', '1']), a2 = await pl(1, ['b', '3']), a3 = await pl(1, ['b', '3']), s1 = await get('topicId=0&nodeId=7001')
      ok('没有掷骰也能逐项判：只回对错和进度，重发一样，重进能摆回来', a1.data.judges[7001].result === 'step' && a2.data.judges[7001].bad.join() === 'b,3' && JSON.stringify(a3.data) === JSON.stringify(a2.data) && JSON.stringify(s1.data) === JSON.stringify(a2.data) && a2.data.enabled === false && !('stat' in a2.data) && a2.data.judges[7001].left === null)
      const q3 = { nodeId: 7002, limit: 3 }, again = (seq, x) => post('check', { topicId: 0, seq, payload: '{"again":true}', ...q3, ...x })
      let b; for (let k = 0; k < 3; k++) b = await pl(k, ['a', '2'], q3)
      ok('限三次，连错三步只用掉一次，还能接着做', b.data.judges[7002].left === 2 && (await pl(3, ['a', '1'], q3)).data.judges[7002].result === 'step')
      const w = await again(4, { wait: 5 }), n = await again(4), c2 = await pl(5, ['a', '2'], q3)
      ok('重新来过：冷却没过先等，说还要几秒；清空从头做，再错才再算一次', w.errorCode === 'DR_WAIT' && w.data.wait === 5 && n.data.judges[7002].done.pairs.length === 0 && n.data.judges[7002].seq === 5 && c2.data.judges[7002].left === 1)
      const o1 = await post('check', { topicId: 0, nodeId: 7003, seq: 0, payload: '{"order":["c","d","a","b"]}' }), o2 = await post('check', { topicId: 0, nodeId: 7003, seq: 1, payload: '{"order":["a","b","c","d"]}' })
      ok('排序排错才给一眼，只说每一截头一条该在第几；排对就没有了', JSON.stringify(o1.data.judges[7003].peek) === '{"text":"末班船","at":{"c":2,"a":0}}' && !('peek' in o2.data.judges[7003]))
      { const ord = (nodeId, seq, order, x) => post('check', { topicId: 0, nodeId, seq, payload: JSON.stringify(order ? { order } : { again: true }), ...x }), none = r => !JSON.stringify(r).includes('peek')
        const p0 = await get('topicId=0&nodeId=7004'), n1 = await ord(7004, 0, ['c', 'd', 'a', 'b'], { word: 0 }), n2 = await ord(7004, 1, ['b', 'a', 'c', 'd'], { word: 0 }), n3 = await get('topicId=0&nodeId=7004')
        ok('没填大词，排错几次、重进都不给那一眼；没排过也不给', none(p0) && n1.data.judges[7004].result === 'wrong' && n2.data.judges[7004].result === 'wrong' && none(n1) && none(n2) && none(n3))
        const f1 = await ord(7006, 0, ['b', 'a', 'c', 'd']), f2 = await ord(7006, 1, ['a', 'b', 'c', 'd']), f3 = await ord(7007, 0, ['b', 'a', 'c', 'd'], { fail: 0 })
        ok('排错回作者写的那句，排对就收掉；作者没写就没有', f1.data.judges[7006].text === '有一处接不上。' && !('text' in f2.data.judges[7006]) && !('text' in f3.data.judges[7007]))
        const w1 = await ord(7005, 0, ['c', 'd', 'a', 'b']), w2 = await get('topicId=0&nodeId=7005'), w3 = await ord(7005, 1), w4 = await get('topicId=0&nodeId=7005')
        ok('填了大词：排错以后重进还在，重新来过就收掉', !none(w1) && !none(w2) && w3.data.judges[7005].seq === 2 && none(w3) && none(w4)) }
      await again(6); const e = await pl(7, ['a', '2'], q3)
      ok('次数用完就不能再判，也不能再来', e.data.judges[7002].left === 0 && (await pl(8, ['a', '1'], q3)).errorCode === 'DR_ENDED' && (await again(8)).errorCode === 'DR_ENDED') }
    ok('没开掷骰的主题', (await get('topicId=0')).data.enabled === false && (await post('start', { topicId: 0 })).errorCode === 'DR_OFF')
    { const q = { topicId: 9 }; await dev('dice?n=14'); const s = await post('start', q); await post('points', { ...q, hp: 4, sta: 8, luck: 2 }); await dev('stop?kind=image&topicId=9')
      const l = (await get('topicId=9')).data; const g = await post('ask', { ...q, stop: 2, i: 1 }); const u = await post('item', { ...q, stop: 2, do: 'use', from: 'ask' })
      ok('宠物模式：只给现在这一站，不说哪一句有东西；问到才给，能用掉', s.data.leg.thing === 'mailbox' && l.leg.stop === 2 && !JSON.stringify(l.leg).includes('桂花糕') && g.data.items[0].from === 'ask' && u.data.stat.sta === 9 && u.data.items.length === 0)
      for (let i = 0; i < 4; i++) await dev('stop?kind=image&topicId=9'); ok('宠物模式：没配的站不给奖励；没配过的主题没有 leg', (await post('deed', { ...q, stop: 6 })).errorCode === 'DR_BAD_REQUEST' && !(await post('deed', { ...q, stop: 3 })).errorCode && !('leg' in (await get()).data))
      ok('做成的事记得是在什么东西上做的；没掷骰的局没有这个字段', JSON.stringify((await get('topicId=9')).data.made) === '[{"stop":3,"thing":"gramo","part":"crank"}]' && !('made' in (await get('topicId=0')).data)) }
    { const q = { topicId: 3 }, t = '&topicId=3', sum = d => d.bonus.reduce((s, b) => s + b.n, 0); await dev('dice?n=15,11,4,3,20,1'); await post('start', q); await post('points', { ...q, hp: 4, sta: 10, luck: 1 }); await post('deed', { ...q, stop: 1 })
      for (let i = 0; i < 3; i++) await dev('stop?kind=image' + t)
      const b0 = (await get('topicId=3')).data; await dev('story?tags=thought.umbrella.done' + t); const b1 = (await get('topicId=3')).data; a = await post('roll', { ...q, at: 'mid' })
      ok('掷之前看得见加值和优势，没想通的念头不说；掷出来的和看见的一样', !JSON.stringify(b0).includes('没人领的伞') && !JSON.stringify(b1).includes('磁带背面') && b1.ahead.mode === 'advantage' && b1.ahead.why === '登记簿翻过了' && sum(b1.ahead) === 6 && JSON.stringify(a.data.mid.bonus) === JSON.stringify(b1.ahead.bonus) && !('ahead' in a.data))
      ok('优势掷两颗留大的，加起来对得上', a.data.mid.rolls.join() === '11,4' && a.data.mid.n === 11 && a.data.mid.total === 17 && a.data.side)
      a = await post('side', { ...q, seq: 0, payload: '{"optionId":"a"}' }); await post('side', { ...q, seq: 0, payload: '{"optionId":"a"}' }); const st = await dev('story?x=1' + t)
      ok('掷过打了标签，支线选的也记上了，一样一次', st.data.story.tags.join() === 'thought.umbrella.done,tag.lost_item_found,tag.kept_letter' && !JSON.stringify(a.data).includes('tag.'))
      for (let i = 0; i < 5; i++) await dev('stop?kind=image' + t); const e0 = (await get('topicId=3')).data; await dev('story?tags=tag.door_shut' + t); const e1 = (await get('topicId=3')).data
      const s0 = S['有优势和念头，结尾可以掷']; ok('结尾有优势，和样例一样；又有劣势就抵消', JSON.stringify(e0.ahead) === JSON.stringify(s0.ahead) && JSON.stringify(e0.mid) === JSON.stringify(s0.mid) && keys(e0) === keys(s0) && !('mode' in e1.ahead))
      await dev('story?gone=tag.lost_item_found' + t); a = await post('roll', { ...q, at: 'end' }); ok('劣势留小的', a.data.end.n === 3 && a.data.end.rolls.join() === '3,20' && a.data.end.mode === 'disadvantage' && a.data.end.why === '门关上了')
      await dev('story?gone=tag.door_shut' + t); await dev('dice?n=1'); a = await post('reroll', { ...q, at: 'end', seq: 0 }); ok('再掷照现在的条件，只掷一颗；幸运面盖住 1 就没有记号', a.data.end.n === 1 && !('rolls' in a.data.end) && a.data.end.lucky && !('fumble' in a.data.end))
      ok('没配的主题一样都不多', !('ahead' in (await get()).data)) }
    const f5 = '&topicId=5'; await dev('dice?n=14,20'); await post('start', { topicId: 5 }); await post('points', { topicId: 5, hp: 5, sta: 8, luck: 1 })
    await dev('stop?kind=image' + f5); await dev('stop?kind=image&to=4' + f5); await dev('stop?kind=image' + f5); const mid5 = await post('roll', { topicId: 5, at: 'mid' }); await dev('stop?kind=image&to=8' + f5); const e5 = (await dev('stop?kind=image' + f5)).data
    ok('分支绕过骰子那一站，走到终点能掷结尾', mid5.errorCode === 'DR_ORDER' && e5.road.over && e5.canRoll === 'end' && e5.mid === null && (await post('roll', { topicId: 5, at: 'end' })).data.phase === 'DONE')
    await dev('off?on=1'); ok('急停后，已经结束的局照旧显示', (await get('topicId=5')).data.phase === 'DONE' && !(await get('topicId=77')).data.enabled); await dev('off?on=0')
    ok('换成样例', (await dev('sample?name=' + encodeURIComponent('圆满'))).data.ending.version === 'whole' && (await get()).data.good === undefined)
    ok('不开端口直接叫，结果一样', JSON.stringify(call('me', 'GET', '/api/play/check/run/state', { topicId: 1 }).data) === JSON.stringify((await get()).data) && call('me', 'GET', '/api/play/check/run/state', { topicId: 0 }).data.enabled === false)
    await dev('off'); ok('急停，没走完的局关掉', (await get('topicId=88')).data.enabled === false && (await post('start', { topicId: 88 })).errorCode === 'DR_OFF')
    console.log(n + ' 条全过')
  } catch (e) { console.log('没过 ' + e.message); process.exitCode = 1 } finally { server.closeAllConnections(); server.close() }
})
