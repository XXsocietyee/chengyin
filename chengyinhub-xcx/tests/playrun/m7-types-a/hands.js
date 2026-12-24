// 选字、排序、分类的手势，加进 ../m7-q/film.js 的两张表。左网页右小程序同一只手：同一帧按下、同样的路线和时长，
// 都是真的触摸从屏幕上那个点派下去，碰到谁就是谁；不调题里的放字、排好、撕开。没做到位就报错，不替手点。
// 开着掷骰录。题面、答案、先后和网页那份一样，假服务器也按这份判（shoot.js 换的）。
'use strict'
const { execFileSync } = require('node:child_process'), { stubs } = require('../spell-2/stubs.js')
const STEP = 33, ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2), KINDS = ['spell', 'order', 'sorting']

/* ---------- 手 ---------- */
/** 沿一串点走到 u（0～1），按路程算 */
function along(P) {
  const L = [0]; for (let i = 1; i < P.length; i += 1) L[i] = L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])
  return (u) => { const s = u * L[L.length - 1]; let i = 1; while (i < P.length - 1 && L[i] < s) i += 1; const k = L[i] > L[i - 1] ? (s - L[i - 1]) / (L[i] - L[i - 1]) : 1; return [0, 1].map((j) => P[i - 1][j] + (P[i][j] - P[i - 1][j]) * k) }
}
/** 第 n 下：等到和网页同一帧才按，走 ms，停 66 毫秒松手，再等 264 */
async function stroke(r, side, n, P, ms) {
  const d = (r.downs[n] || 0) - STEP; if (d > r.now()) await r.roll(d - r.now()); else if (r.downs.length && r.now() - d > 0) console.log('第 ' + (n + 1) + ' 下比网页晚 ' + (r.now() - d) + ' 毫秒')
  const at = along(P), N = Math.round(ms / STEP); await side.hand('down', at(0))
  for (let j = 1; j <= N; j += 1) { await side.hand('move', at(ease(j / N))); await r.roll(STEP) }
  await r.roll(66); await side.hand('up', at(1)); await r.roll(264)
}
const must = async (r, ms, f, why) => { if (await f()) return; if (!await r.roll(ms, f)) throw new Error(why) }

/* ---------- 三种题：两边同一份步骤，side 只管量位置 ---------- */
const DO = {
  // 答错：第一个字对、第二个字放「上」；把字拖进缺口，再来回擦一遍。答对：换成「口」，只擦第二格
  async spell(r, side, ok) {
    let n = 0; const put = async (c, v) => { const [a, b] = await side.ask('put', c, v); await stroke(r, side, n, [a, [b[0], b[1] + 26]], 560); n += 1; if (await side.ask('at', v) !== c) throw new Error('「' + c + '」没放进第 ' + (v + 1) + ' 格') }
    if (!ok) await put('渡', 0); await put(ok ? '口' : '上', 1)
    const P = await side.ask('rub', ok ? [1] : [0, 1]), was = await side.ask('sent'); await stroke(r, side, n, P, ok ? 1100 : 2200)
    await must(r, 1500, async () => await side.ask('sent') > was, '擦完了没有判')
  },
  // 答错：挪一条，还有缝接不上，从头捋到尾。答对：接着把剩下的挪好再捋
  async order(r, side, ok) {
    let n = 0; const swap = async (i, k) => { const P = await side.ask('row', i, k); await stroke(r, side, n, P, 460); n += 1; if (await side.ask('slot', i) !== k) throw new Error('第 ' + (i + 1) + ' 句没挪到第 ' + (k + 1) + ' 条') }
    await must(r, 2500, () => side.ask('still'), '开场没演完')
    const want = [0, 1, 2, 3], now = async () => (await side.ask('all'))
    for (let k = 0; k < 4; k += 1) { if ((await now()).indexOf(want[k]) === k) continue; await swap(want[k], k); if (!ok && String(await now()) !== String(want)) break }
    if ((String(await now()) === String(want)) !== ok) throw new Error('挪完是 ' + await now())
    await must(r, 1500, () => side.ask('still'), '还不能捋'); const was = await side.ask('sent')
    await stroke(r, side, n, await side.ask('tool'), 1500); await must(r, 1500, async () => await side.ask('sent') > was, '捋完了没有判')
  },
  // 答错：第三句划到另一边，往外拉，裂到那里拽住。答对：从留下的线头接着划，再拉开
  async sorting(r, side, ok) {
    const V = [1, -1, 1, -1]; if (!ok) V[2] = -1
    await must(r, 1500, () => side.ask('draw'), '还不能划'); const was = await side.ask('sent'), [P, ms] = await side.ask('line', V); await stroke(r, side, 0, P, ms)
    const s = await side.ask('sides'); if (String(s) !== String(V)) throw new Error('线划成了 ' + s)
    await stroke(r, side, 1, await side.ask('pull'), 1300); await must(r, 1500, async () => await side.ask('sent') > was, '拉完了没有判')
  },
}

/* ---------- 量位置：题里自己的数，换成屏幕上的点 ---------- */
// 分类那条线走的弯和网页自带的示范（kinds/sorting/pet.js）同一条
const LINE = 'const line = (R, lock, tip, top, V) => { const P = [tip.slice()]; if (tip[1] > top + 8) P.push([tip[0], top]); for (let i = lock; i < R.length; i += 1) { const r = R[i], h = r.w / 2, m = Math.min(62, 154 - h), x = r.cx + V[i] * Math.max(56, Math.min(155, h - m + 25)); P.push([x, r.y0 - 9], [x, r.y1 + 6]) } P.push([P[P.length - 1][0], R[R.length - 1].y1 + 22]); return [P, 500 + 380 * (R.length - lock)] }, tug = (n, k, y) => { const far = 32 * (n + 1 - k) + 40; return [[212, y], [372, y + Math.sqrt(Math.max(0, far * far - 25600))]] };'
const ZIG = 'const zig = (x, y, w, h) => [0, 1, 2, 3, 4, 5, 6].map((j) => [x + w * (j % 2 ? .97 : .03), y + h * (.04 + .92 * j / 6)]);'
const MINI = {
  spell: `const { B, L } = q.play.state(), M0 = q.play.model, o = document.querySelector('#phone .qs').getBoundingClientRect(), D = B.RW / B.W, gap = (v) => [o.left + B.x + (v.x + B.cw / 2) / D, o.top + B.y + (v.y + B.ch / 2) / D]; ${ZIG}
    return ({ put: (c, v) => { const k = M0.tiles.findIndex((t) => t.t === c && !t.v), p = L.at(k); return [[o.left + p.x + L.size / 2, o.top + p.y + L.size / 2], gap(M0.vs[v])] }, at: (v) => M0.char(M0.vs[v]), rub: (l) => l.flatMap((i) => { const v = M0.vs[i]; return zig(o.left + B.x + v.x / D, o.top + B.y + v.y / D, B.cw / D, B.ch / D) }) })`,
  order: `const { model: { g }, layout: L } = q.game, o = document.querySelector('#phone .q-order').getBoundingClientRect(), i0 = (i) => g.s.find((s) => s.id === 'abcd'[i]);
    return ({ all: () => g.s.slice().sort((a, b) => a.slot - b.slot).map((s) => 'abcd'.indexOf(s.id)), slot: (i) => i0(i).slot, row: (i, k) => { const s = i0(i).slot, y = o.top + L.top + L.h * (s + .5); return [[o.left + 250, y], [o.left + 258, y - L.h * (s - k)]] }, still: () => g.ph === 'play' && !g.clr, tool: () => [[o.left + g.tool.x, o.top + g.tool.y - 8], [o.left + g.tool.x, o.top + g.end + 30]] })`,
  sorting: `const G = q._e.model.G, R = G.L.rows, o = document.querySelector('#phone .qso').getBoundingClientRect(), put = (P) => P.map((p) => [o.left + p[0], o.top + p[1] - G.scroll]); ${LINE}
    return ({ draw: () => G.ph === 'draw', sides: () => R.map((r) => r.side), line: (V) => { const [P, ms] = line(R, G.lock, [G.tip[0], Math.min(G.tip[1], G.L.bot)], G.lock ? R[G.lock - 1].y1 + 9 : G.L.top + G.L.hh, V); return [put(P), ms] }, pull: () => put(tug(R.length, G.k, G.L.top + 40)) })`,
}
const WEB = {
  spell: `const G = JN.test.spell.G(), cv = G.x.live.querySelector('canvas'), r = JN.u.rect(cv), k = r.w / cv.width; ${ZIG}
    return ({ put: (c, v) => { const b = G.bl.find((x) => x.t === c && !x.v), e = JN.u.rect(b.e), g = G.vs[v]; return [[e.x + e.w / 2, e.y + e.h / 2], [r.x + (g.x + G.cw / 2) * k, r.y + (g.y + G.ch / 2) * k]] }, at: (v) => G.vs[v].ch && G.vs[v].ch.t, rub: (l) => l.flatMap((i) => zig(r.x + G.vs[i].x * k, r.y + G.vs[i].y * k, G.cw * k, G.ch * k)), sent: () => (G.said || G.won ? 1 : 0) })`,
  order: `const G = JN._od.G(), i0 = (i) => G.s.find((s) => s.i === i);
    return ({ all: () => G.s.slice().sort((a, b) => a.slot - b.slot).map((s) => s.i), slot: (i) => i0(i).slot, row: (i, k) => { const s = i0(i).slot, y = G.top + G.h * (s + .5); return [[250, y], [258, y - G.h * (s - k)]] }, still: () => G.ph === 'play' && !(G.clr > 0), tool: () => [[G.tool.x, G.tool.y - 8], [G.tool.x, G.end + 30]], sent: () => (G.over || G.ph === 'win' ? 1 : 0) })`,
  sorting: `const G = JN.test.sorting.G(), R = G.L.rows; ${LINE}
    return ({ draw: () => G.ph === 'draw', sides: () => R.map((r) => r.side), line: (V) => line(R, G.lock, [G.tip[0], Math.min(G.tip[1], G.L.bot)], G.lock ? R[G.lock - 1].y1 + 9 : G.L.top + G.L.hh, V), pull: () => tug(R.length, G.k, G.L.top + 40), sent: () => (0, eval)('S').wrong + (G.ph === 'done' ? 1 : 0) })`,
}
const miniSide = (m, z, kind) => ({
  ask: (what, ...a) => (what === 'sent' ? m.srv.adv.sent.filter((x) => x[0] === 'check').length : m.ev(([sh, js, w, b]) => { const q = new Function('M', 'return ' + sh)(window.M7N)._kid(); return new Function('q', js)(q)[w](...b) }, [z.SHELL, MINI[kind], what, a])),
  hand: (name, p) => m.ev(([n, [x, y]]) => { const f = window.M7N.R.finger(); if (n !== 'move') window.__hand = n === 'down' ? 1 : 0; if (n === 'up') f.up(); else f[n](x, y) }, [name, p]),
})
const webSide = (w, kind) => ({
  ask: (what, ...a) => w.ev(([js, x, b]) => (0, eval)('(function () {' + js + '})')()[x](...b), [WEB[kind], what, a]),
  // 指针事件派给手指按下时碰到的那个东西，之后都归它，和真的触摸一样
  hand: (name, p) => w.ev(([n, [x, y]]) => {
    const b = document.querySelector('#ph').getBoundingClientRect(), X = b.left + x, Y = b.top + y; if (n !== 'move') window.__hand = n === 'down' ? 1 : 0
    if (n === 'down') { window.__el = document.elementFromPoint(X, Y); window.__el.setPointerCapture = window.__el.releasePointerCapture = () => {} }
    window.__el.dispatchEvent(new PointerEvent('pointer' + n, { pointerId: 91, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, button: 0, buttons: n === 'up' ? 0 : 1, clientX: X, clientY: Y }))
  }, [name, p]),
})

/** 接到 film.js 上：手势加进它的两张表，题面的先后换成网页那一份，局改成开着掷骰 */
function plug(film) {
  // 网页的心数改成和小程序那一局一样多
  for (const k of KINDS) { film.PULL[k] = (m, z, r, ok) => DO[k](r, miniSide(m, z, k), ok); film.WEBPULL[k] = (w, r, ok) => w.ev((x) => { if (!x) Object.assign((0, eval)('ST()'), { hp: 4 }) }, ok).then(() => r.roll(495)).then(() => DO[k](r, webSide(w, k), ok)) }
  const states = film.states; film.states = (STATES, z) => { faces(z); states(STATES, z); KINDS.forEach((k) => { const s = STATES[z.NAME[k] + '-整条路'], mini = s.mini; s.mini = (m) => mini(walking(m)) }) }
}
/** 前几站是假服务器先走完的，页面当成重进：停在章首、没做完的这一站不自己开（_diceTop）。录的是一口气走下来的那条路：
 *  开题前先像读的人那样一屏一屏滚到这一站，再去掉那个记号 */
const walking = (m) => Object.assign({}, m, { ev: async (f, a) => {
  if (typeof a !== 'number' || a <= 9000) return m.ev(f, a)
  for (let i = 0; !await m.ev((n) => { const r = document.querySelector('#phone .chfull__scroll'), e = document.querySelector('#phone #chapter-game-' + n), d = e ? e.getBoundingClientRect().top - 480 : 1e9; if (d > 1) { r.scrollTop += Math.min(240, d); r.dispatchEvent(new Event('scroll')) } return d <= 1 || r.scrollTop + r.clientHeight >= r.scrollHeight - 1 && !!e }, a); i += 1) { if (i > 60) throw new Error('滚不到这一站'); await m.adv(200, 40) }
  await m.adv(1200, 40); await m.ev((n) => { const s = window.M7N.self; [s._autoInlined, s._quizDid].forEach((x) => { if (x) delete x[n] }) }, a)
  return m.ev(f, a)
} })
function faces(z) {
  const spell = z.DEFS.spell.face(), pool = []; spell.pool.forEach((c, i) => { pool[(i * 3 + 1) % spell.pool.length] = c }); z.DEFS.spell.face = () => stubs(Object.assign({}, spell, { pool: pool.slice() }), '渡口')   // 缺口外露着的那几笔，后端 SpellStubs 的原样
  // 排序：网页按题目的字算出一个固定的先后，拿它自己那段来算
  const src = execFileSync('git', ['show', 'origin/proto/dice-run:proto/kinds/order/kind.js'], { cwd: __dirname, encoding: 'utf8', maxBuffer: 1 << 26 }).match(/function shuffle\(n, seed\).*\n/)[0], o = z.DEFS.order.face(), sorted = o.items.slice().sort((a, b) => (a.id < b.id ? -1 : 1))
  let sd = 0; Array.from(o.prompt + '末班船').forEach((c) => { sd = (sd * 31 + c.charCodeAt(0)) >>> 0 }); const ord = new Function(src + 'return shuffle')()(4, sd)
  z.DEFS.order.face = () => Object.assign({}, o, { items: ord.map((i) => sorted[i]), hasWord: true })
  const prep = z.prep; z.prep = (kind) => { const p = prep(kind, KINDS.includes(kind)); return KINDS.includes(kind) ? (srv) => { p(srv); const a = srv.answer; srv.answer = (r) => { if (/check\/run\/check$/.test(r.url)) srv.adv.sent.push(['check', r.data])
    // 收尾照真的走：读路线、报到站、这一站记上，故事接着往下走（m7-q/shoot.js 没掷骰的那份同一套）
    const now = () => a({ method: 'GET', url: '/api/play/nodes', data: {} }).data.routeState
    if (r.url === '/api/play/route-state') return { code: 200, data: now() }
    if (r.url === '/api/play/action-context') return { code: 200, data: { routeSessionId: now().sessionId, expectedRouteVersion: srv.done.size + 1 } }
    if (r.url === '/api/play/arrive') { const n = Number((typeof r.data === 'string' ? JSON.parse(r.data) : r.data).nodeId) - 9000; srv.call('GET', '/dev/stop', { stop: n, kind: ['image', 'spell', 'order', 'match', 'sorting'][n - 1] }); srv.done.add(n); return { code: 200, intentTerminal: true, data: { nodeId: 9000 + n, done: srv.done.size, firstTime: true, completionMode: 'SOLVED', routeState: now() } } }
    return a(r) } } : p }
}
module.exports = { plug, KINDS }
