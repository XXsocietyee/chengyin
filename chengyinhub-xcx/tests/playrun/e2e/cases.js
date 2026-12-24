'use strict'
const { Player, must, same, NAMES } = require('./player.js')
const ns = (r) => [r.start.n, r.mid && r.mid.n, r.end.n].join()
// 一局把每一种请求都用到：开局赢、路上没过重掷、支线、小游戏、归零、结尾没过认了
const ALL = { dice: [15, 6, 12, 6], how: { clean: true, deeds: true, side: true, reroll: ['mid'] } }
const OPS = ['start', 'points', 'deed', 'roll', 'reroll', 'side', 'heal', 'accept']
const play = (call, user, dice, how, o) => { const p = new Player(call, Object.assign({ user }, o)); p.dice(...dice); p.finish(how); return p }

// 每条：[编号, 说的是什么, 怎么查]。查法里不对就抛，返回的字写进表里
module.exports = [
  ['1 全赢', '圆满版，三颗骰子和掷的一样，写过的话还在', (c, t) => {
    const p = play(c, 'win', [15, 18, 19], { clean: true, side: true, deeds: true }), r = p.run
    must(r.ending.version === 'whole', '结局是 ' + r.ending.version); must(ns(r) === '15,18,19', '骰子是 ' + ns(r))
    must(r.start.ok && r.mid.ok && r.end.ok && r.side.done && r.side.gift && r.clue, '赢了却少了线索、支线或回礼')
    must(r.echo.some((e) => e.stop === 0) && r.echo.some((e) => e.stop > 0), '玩家写过的话不全')
    must(r.card.serial && r.card.completedAt, '纪念卡没有编号或时间')
    t.whole = r.ending.lines; t.log = p.log; return p.log.length + ' 步'
  }],
  ['2 全输', '补到 6，路上接一句没支线，遗憾版，不提圆满版', (c, t) => {
    const p = play(c, 'lose', [3, 5, 4], {}), r = p.run
    must(r.start.base === 6 && r.start.extra === 3, '没补到 6'); must(r.miss && !r.side, '路上没过，却没接那一句或给了支线')
    must(r.ending.version === 'regret', '结局是 ' + r.ending.version); must(ns(r) === '3,5,4', '骰子是 ' + ns(r))
    const s = JSON.stringify(r); (t.whole || []).forEach((l) => must(!s.includes(l), '遗憾版里带出了圆满版的字'))
    return p.log.length + ' 步'
  }],
  ['2 全输', '作者没写遗憾版（plain）：原结局照给，什么都不接', (c, t) => {
    const r = play(c, 'plain', [3, 5, 4], {}, { topic: 6 }).run; must(r.ending.version === 'plain', '结局是 ' + r.ending.version); must(!r.ending.replace && !(r.ending.lines || []).length, '接了东西或换了结局')
    const s = JSON.stringify(r); (t.whole || []).forEach((l) => must(!s.includes(l), '带出了圆满版的字'))
  }],
  ['2 全输', '走分支绕过骰子那一站：不等它，直接到结尾', (c) => {
    const p = new Player(c, { user: 'fork', topic: 5 }); p.dice(15, 19); p.get(); p.step({}); p.step({}); let n = 0
    while (!p.run.road.over) { must(n++ < 12, '一直走不完'); p.run.zero.length ? p.step({}) : p.stop(n === 2 ? { to: 4 } : {}) }
    p.done = p.stops; while (p.run.phase !== 'DONE') p.step({}); must(!p.run.mid && !p.run.side, '绕过了还有路上那一掷或支线'); return '走了 ' + n + ' 步'
  }],
  ['2 全输', '四站的短主题也能走完', (c) => { const p = play(c, 'short', [2, 6, 5], {}, { topic: 4 }); must(p.done === 4, '站数不对'); return p.log.length + ' 步' }],
  ['3 骰面', '掷出 20 直接赢', (c) => { const r = play(c, 'crit', [20, 20, 20], {}).run; must(['start', 'mid', 'end'].every((k) => r[k].crit && r[k].ok) && r.end.total === 20, '20 没算赢') }],
  ['3 骰面', '落在幸运面算赢，三颗都带 lucky', (c) => {
    const r = play(c, 'lucky', [15, 1, 1], { side: true }).run
    must(r.mid.ok && r.mid.lucky && r.end.ok && r.end.lucky, '幸运面没赢'); must(['start', 'mid', 'end'].every((k) => typeof r[k].lucky === 'boolean'), '有骰子没有 lucky')
  }],
  ['3 骰面', '再掷：一次花 1 点体力，幸运不动，同一次重发只算一次，用完就不能再掷', (c) => {
    const p = new Player(c, { user: 'reroll' }); p.dice(15, 7, 8); p.get()
    while (p.run.phase !== 'ASK') p.step({})
    const was = p.run.stat; p.post('reroll', { at: 'mid', seq: 0 })
    must(p.run.stat.sta === was.sta - 1 && p.run.stat.luck === was.luck && p.run.mid.rerolls === 1 && p.run.mid.first.n === 7, '没扣 1 点体力，或动了幸运，或没留下上一颗')
    const now = p.run; p.dice(20); p.post('reroll', { at: 'mid', seq: 0 }); must(same(now, p.run), '重发的又掷了一次'); p.dice(7, 7, 7, 7, 7, 7)
    while (p.run.mid.canReroll) p.post('reroll', { at: 'mid', seq: p.run.mid.rerolls })
    must(p.run.stat.sta === 0 && !p.run.mid.final && p.run.phase === 'ASK', '体力用完该停在问你那里'); p.dice(15); p.finish()
  }],
  ['4 归零', '答错到 0，恢复后回到原来那一步', (c) => {
    const p = new Player(c, { user: 'hp0' }); p.dice(15, 18, 19); p.get()
    while (p.done < 3) p.step({})
    must(p.run.canRoll === 'mid', '第三站后应该能掷')
    while (p.run.stat.hp) p.wrong({ stop: 4 })
    must(p.screen()[1] === 'heal' && !p.run.canRoll, '归零没出恢复球'); must(p.raw('POST', 'roll', { at: 'mid' }).errorCode === 'DR_ZERO', '归零还能掷')
    p.step({}); must(p.run.canRoll === 'mid' && p.run.stat.hp === p.run.healTo.hp, '恢复后没回到原来那一步'); p.finish()
  }],
  ['4 归零', '两样一起归零，一颗球补齐；归零时照样能到站', (c) => {
    const p = new Player(c, { user: 'both0' }); p.dice(3, 5, 4); p.get(); p.step({}); p.step({})
    while (p.run.stat.hp) p.wrong({ stop: 1 })
    p.stop({}); p.stop({}); must(p.run.zero.length === 2 && p.done === 2, '没有两样都归零，或归零挡了到站')
    p.step({}); must(!p.run.zero.length && p.run.heals.hp === 1 && p.run.heals.sta === 1, '一颗球没补齐'); p.finish()
  }],
  ['4 归零', '连着归零三次以上仍到结局', (c) => {
    const p = new Player(c, { user: 'zero3' }); p.dice(3, 5, 4); p.get()
    while (p.run.phase !== 'DONE') { if (p.run.stat && p.left && !p.run.zero.length && p.run.heals.hp < 4) { while (p.run.stat.hp) p.wrong({ stop: p.done + 1 }) } p.step({}) }
    must(p.run.heals.hp >= 3, '只归零了 ' + p.run.heals.hp + ' 次'); return '生命归零 ' + p.run.heals.hp + ' 次'
  }],
  ['5 断网', '每个请求断一次，两种断法，不重掷不多扣不多给', (c) => {
    const base = play(c, 'net', ALL.dice, ALL.how), used = new Set(); let n = 0
    for (let i = 0; i < base.posts; i++) {
      for (const code of ['DROP', 'LOST']) {
        const p = new Player(c, { user: 'net' + code + i }); let k = 0; p.dice(...ALL.dice)
        p.finish(ALL.how, (op, a) => {
          used.add(op); if (k++ !== i) return p.post(op, a)
          const was = p.run; p.dev('fail', { code, times: 1 }); must(p.post(op, a).drop, '没断成'); p.get(); n++
          if (code === 'DROP') { must(same(was, p.run), op + ' 没发出去，状态却变了'); return p.post(op, a) }
          must(!same(was, p.run), op + ' 服务器做了，重新读却看不到'); const now = p.run; p.post(op, a); must(same(now, p.run), op + ' 重发又做了一遍')
        })
        must(same(base.run, p.run), `第 ${i + 1} 个请求 ${code} 以后，结果和没断过的不一样`)
      }
    }
    OPS.forEach((op) => must(used.has(op), '没试到 ' + op)); return n + ' 次断网'
  }],
  ['6 重进', '每一步都杀掉重进、换手机，落在同一屏', (c) => {
    const base = play(c, 'in', ALL.dice, ALL.how); let p = new Player(c, { user: 'in2' }), n = 0; const seen = new Set(); p.dice(...ALL.dice); p.get()
    while (p.run.phase !== 'DONE') {
      p.step(ALL.how); const q = new Player(c, { user: 'in2', done: p.done }); q.get()
      must(same(p.run, q.run), '重进后状态不一样，在 ' + p.screen()[0]); must(p.screen()[0] === q.screen()[0], '重进落在别的屏'); seen.add(q.screen()[0]); p = q; n++
    }
    must(same(base.run, p.run), '最后结果不一样'); must(p.run.echo.length >= 2, '玩家写过的话没了')
    ;['分点', '要不要重掷', '路上一掷', '结尾一掷', '恢复球', '故事', '结局'].forEach((s) => must(seen.has(s), '没在「' + s + '」重进过')); return n + ' 次重进'
  }],
  ['7 重复', '每个请求连发十次，和发一次一样', (c) => {
    const base = play(c, 'ten', ALL.dice, ALL.how), p = new Player(c, { user: 'ten2' }); p.dice(...ALL.dice)
    p.finish(ALL.how, (op, a) => { for (let i = 0; i < 10; i++) p.post(op, a) }); must(same(base.run, p.run), '连点十次以后结果变了')
  }],
  ['7 重复', '两台手机一起交，两台看到一样的', (c) => {
    const base = play(c, 'two', ALL.dice, ALL.how), a = new Player(c, { user: 'two2' }), b = new Player(c, { user: 'two2' }); a.dice(...ALL.dice); b.get()
    a.finish(ALL.how, (op, x) => { a.post(op, x); b.done = a.done; b.post(op, x); must(same(a.run, b.run), op + ' 以后两台不一样') }); must(same(base.run, a.run), '结果变了')
  }],
  ['7 重复', 'DR_CONFLICT 什么都不改', (c) => {
    const p = new Player(c, { user: 'conf' }); p.dice(15); p.get(); const was = p.run; p.dev('fail', { code: 'DR_CONFLICT', times: 1 })
    must(p.raw('POST', 'start', { pet: 'peng' }).errorCode === 'DR_CONFLICT', '没回 DR_CONFLICT'); p.get(); must(same(was, p.run), '冲突了还是改了')
  }],
  ['8 别人的局', '拿别人的局号，读和写都被拒，对方不变', (c) => {
    const p = new Player(c, { user: 'owner' }); p.dice(15, 7); p.get(); while (p.run.phase !== 'ASK') p.step({})
    const x = new Player(c, { user: 'thief' }), id = { sessionId: p.run.sessionId }
    must(x.raw('GET', 'state', id).errorCode === 'DR_NOT_YOURS', '读到了别人的局')
    ;[...OPS].forEach((op) => must(x.raw('POST', op, Object.assign({ pet: 'peng', at: 'mid', what: 'all', seq: 0, stop: 1, hp: 1, sta: 4, luck: 1, payload: '{}' }, id)).errorCode === 'DR_NOT_YOURS', op + ' 动了别人的局'))
    const was = p.run; p.get(); must(same(was, p.run), '对方的局变了')
  }],
  ['9 旧主题', '没配置：只有 enabled=false，写请求全被拒', (c) => {
    const p = new Player(c, { user: 'old', topic: 0 }); p.get(); must(!p.run.enabled && Object.keys(p.run).sort().join() === 'enabled,v', '多了字段 ' + Object.keys(p.run)); must(p.screen()[0] === '今天的样子', '出现了掷骰')
    OPS.forEach((op) => must(p.raw('POST', op, { at: 'mid' }).errorCode === 'DR_OFF', op + ' 没拒绝'))
  }],
  ['9 旧主题', '急停：中途的局关掉，关了急停接着走', (c) => {
    const p = new Player(c, { user: 'halt' }); p.dice(15, 18, 19); p.get(); while (p.done < 2) p.step({})
    const was = p.run; p.dev('off', { on: 1 })
    try { p.get(); must(!p.run.enabled, '急停了还在掷'); must(p.raw('POST', 'deed', { stop: 1 }).errorCode === 'DR_OFF', '急停了还能写') } finally { p.dev('off', { on: 0 }) }
    p.run = null; p.get(); must(same(was, p.run), '急停前后的局不一样'); p.finish()
  }],
  ['9 旧主题', '急停：已经掷完的局照旧显示（合同第 7 节）', (c) => {
    const p = play(c, 'halt2', [15, 18, 19], {}), was = p.run; p.dev('off', { on: 1 })
    try { p.run = null; p.get() } finally { p.dev('off', { on: 0 }) }
    must(p.run.enabled && same(was, p.run), '掷完的局也被关掉了，纪念卡看不到')
  }],
  ['10 宠物', '五个各走一局，名字对，中途换不影响', (c) => {
    Object.keys(NAMES).forEach((pet) => {
      const p = new Player(c, { user: 'pet-' + pet, pet }); p.dice(3, 18, 19); p.get(); p.step({}); p.pet = pet === 'peng' ? 'mian' : 'peng'; p.post('start', { pet: p.pet }); p.finish({ side: true })
      must(p.run.pet === pet, '变成了 ' + p.run.pet); must(JSON.stringify(p.run).includes(NAMES[pet]), '整局没提到 ' + NAMES[pet])
    })
  }],
  ['11 道具', '一次答对送一件，用一次加一次，满了不收', (c) => {
    const p = new Player(c, { user: 'item' }); p.dice(15, 18, 19); p.get(); p.step({}); p.step({}); p.stop({ kind: 'choice', clean: 1 })
    const it = p.run.items[0], sta = p.run.stat.sta; must(it && it.in === 'bag' && it.stat === 'sta', '第一站没送桂花糕')
    p.dev('fail', { code: 'LOST', times: 1 }); must(p.post('item', { do: 'use', stop: 1 }).drop, '没断成')
    for (let i = 0; i < 10; i++) p.post('item', { do: 'use', stop: 1 })
    must(p.run.stat.sta === Math.min(p.run.caps.sta, sta + it.d) && !p.run.items.length, '用一次却加了不止一次，或用完还在')
    p.finish({ clean: true })
  }],
  ['11 道具', '背包满了先放着，丢一件才装得进；已经是满的不收', (c) => {
    const p = new Player(c, { user: 'bag' }); p.dice(15, 18, 19); p.get(); while (p.left) p.step({ clean: true })
    const wait = p.run.items.filter((i) => i.in === 'wait'), bag = p.run.items.filter((i) => i.in === 'bag'); must(bag.length === 6 && wait.length === 2, `背包 ${bag.length} 件，等着 ${wait.length} 件`)
    must(p.raw('POST', 'item', { do: 'take', stop: wait[0].stop }).errorCode === 'DR_BAG_FULL', '满了还装')
    must(p.run.stat.luck === p.run.caps.luck, '幸运应该满了'); const was = p.run, charm = bag.find((i) => i.stat === 'luck')
    must(p.raw('POST', 'item', { do: 'use', stop: charm.stop }).errorCode === 'DR_FULL', '满的还让用'); p.get(); must(same(was, p.run), '被拒了东西却少了')
    p.post('item', { do: 'drop', stop: bag[0].stop }); p.post('item', { do: 'take', stop: wait[0].stop }); must(p.run.items.find((i) => i.stop === wait[0].stop).in === 'bag', '丢了一件还是装不进'); p.finish()
  }],
  ['12 幸运换提示', '扣一点得一条，重发不多扣，没幸运不给换', (c) => {
    const p = new Player(c, { user: 'swap' }); p.dice(3); p.get(); p.step({}); p.step({ points: { hp: 2, sta: 3, luck: 1 } }); p.dev('hint', { stop: 1, on: 1 }); p.dev('hint', { stop: 2, on: 1 })
    for (let i = 0; i < 5; i++) p.post('hint', { stop: 1, seq: 0 })
    must(p.run.stat.luck === 0 && p.run.swaps === 1 && p.run.passes[1] === 1, '扣的或给的不对'); p.dev('look', { stop: 1 }); p.get(); must(!p.run.passes[1], '看过了还算没看')
    p.stop({}); must(p.raw('POST', 'hint', { stop: 2, seq: 1 }).errorCode === 'DR_NO_LUCK', '没幸运也换了')
  }],
  ['13 逐项判题', '连线错一对扣一颗心，重发不多扣，重进照原样摆回', (c) => {
    const p = new Player(c, { user: 'judge' }); p.dice(15, 18, 19); p.get(); p.step({}); p.step({}); const hp = p.run.stat.hp
    let seq = 0; const put = (a, b) => { const r = p.post('check', { stop: 1, seq, payload: JSON.stringify({ pair: [a, b] }) }); return r }
    put('a', '1'); must(p.run.judge.result === 'step', '对的一对没认'); seq = p.run.judge.seq
    for (let i = 0; i < 5; i++) put('b', '3')
    must(p.run.judge.result === 'wrong' && p.run.judge.bad.join() === 'b,3', '没说清错在哪'); must(p.run.stat.hp === hp - 1 && p.run.tally.wrong === 1, '错一次扣了 ' + (hp - p.run.stat.hp))
    const q = new Player(c, { user: 'judge' }); q.get(); must(JSON.stringify(q.run.judge.done.pairs) === '[["a","1"]]', '重进后连好的线没了')
    seq = p.run.judge.seq; [['b', '2'], ['c', '3'], ['d', '4']].forEach((x) => { put(...x); seq = p.run.judge.seq }); must(p.run.judge.result === 'solved', '全对了却没完'); p.stop({ kind: 'match', clean: 0 }); p.finish()
  }],
]
