// 较量掷一半退出重进、旧回执、交不上。只用 flow.js 状态机，哪一支都能跑。QROOT 指那份代码
const path = require('path'), D = path.join(process.env.QROOT, 'chengyinhub-xcx/pages/playrun/components/run-duel'), { createFlow } = require(path.join(D, 'engine/flow.js')), { createServer, CASES } = require(path.join(D, 'demo.js'))
let now = 0; const mk = (run, kind) => { const out = [], f = createFlow({ kind, from: false, reduced: false, now: () => now, emit: (...a) => { out.push(a); if (a[0] === 'die' && a[1] === 'land') setTimeout0.push(() => f.settled(a[2])); if (a[0] === 'win' && a[1] === 'play') setTimeout0.push(() => f.won()); if (a[0] === 'die' && a[1] === 'abort') setTimeout0.push(() => f.back()) } }); f.open(run); return { f, out, acts: () => out.filter((a) => a[0] === 'act').map((a) => a[1]) } }
let setTimeout0 = []; const go = (x, ms) => { for (let t = 0; t < ms; t += 16) { now += 16; x.f.tick(); const q = setTimeout0; setTimeout0 = []; q.forEach((g) => g()) } }
const until = (x, st, ms = 20000) => { for (let t = 0; t < ms && ![].concat(st).includes(x.f.st); t += 16) go(x, 16); return x.f.st }
const J = (o) => JSON.parse(JSON.stringify(o)), row = (...a) => console.log(...a)
// 1 重掷发出去就退：服务器已经掷过。重进带的是旧的那份（还在问）
{ const v = createServer({ ...CASES['mid-again'] }); v.act('roll', { at: 'mid' }); const old = J(v.state()); v.act('reroll', { at: 'mid' }); const fresh = J(v.state()); const x = mk(old, 'mid'); row('1 重进拿到旧的', until(x, 'ask')); x.f.receive(fresh); row('  新的到了 →', until(x, 'done'), '点数', x.f.result && x.f.result.total, '动作', x.acts().join()) }
// 2 重进后先点再掷，扔出去以后收到的还是旧回执
{ const v = createServer({ ...CASES['mid-again'] }); v.act('roll', { at: 'mid' }); const old = J(v.state()); const x = mk(old, 'mid'); until(x, 'ask'); x.f.again(); row('2 再掷', until(x, 'wait')); x.f.cast(); go(x, 100); x.f.receive(old); go(x, 200); row('  收到旧回执', x.f.st); x.f.fail('DR_CONFLICT'); go(x, 2500); x.f.receive(old); row('  冲突后回手里', until(x, ['wait', 'done'], 6000)); x.f.cast(); go(x, 200); row('  再扔', x.acts().join()); v.act('reroll', { at: 'mid' }); x.f.receive(J(v.state())); row('  →', until(x, 'done'), x.f.result && x.f.result.total) }
// 3 头一掷交不上：断网、一直不回、连着三次
for (const how of ['NET', 'TIMEOUT', 'DR_CONFLICT']) { const v = createServer({ ...CASES['mid-win'] }), x = mk(J(v.state()), 'mid'); const log = []; for (let i = 0; i < 3; i++) { log.push(until(x, 'wait', 15000)); x.f.cast(); go(x, 100); if (how !== 'TIMEOUT') x.f.fail(how); go(x, 9000) } log.push(until(x, 'wait', 15000)); row('3 交不上', how, log.join('→'), x.acts().join()) }
// 4 认了交不上
{ const v = createServer({ ...CASES['mid-again'] }); v.act('roll', { at: 'mid' }); const x = mk(J(v.state()), 'mid'); until(x, 'ask'); x.f.accept(); go(x, 100); x.f.fail('NET'); go(x, 100); row('4 认了没交上 →', x.f.st, x.f.again(), until(x, 'wait')) }
