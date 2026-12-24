// 图片、选择（竹简 / 圆形句号）、剧情选择的手，和开着掷骰时的假服务器。m7-q/film.js 用 FILM_HANDS 接进来。
// 两边同一只手：路线从各自画布上量出来，走法、时长一样，小程序照网页按下的那一帧按。没做到位就报错，不替手点。
'use strict'
const fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const STEP = 33, HOLD = 66, TAU = Math.PI * 2
const LATE = 9000                                  // 等题能动，最多等这么久
let Z = null
const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2)

/** 折线上走到 u（0～1）在哪 */
function along(P) {
  const L = [0]; for (let i = 1; i < P.length; i += 1) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]))
  return (u) => { const s = u * L[L.length - 1]; let i = 1; while (i < P.length - 1 && L[i] < s) i += 1; const k = L[i] > L[i - 1] ? (s - L[i - 1]) / (L[i] - L[i - 1]) : 1; return P[i - 1].map((v, j) => v + (P[i][j] - v) * k) }
}
const turn = (d) => { let v = d % TAU; if (v > Math.PI) v -= TAU; if (v <= -Math.PI) v += TAU; return v }

/** 每种题：量到的几何 → 手要走的几笔 [{ p: 折线, ms }]。g 两边字段一样，i 是要选第几个 */
const ROUTE = {
  // 从上往下压掉它上面的，再从下往上压掉它下面的。一句压扁剩 11，只走让出来的那一截（网页 kinds/choice/pet.js 那只手）
  choice(g, i) {
    const n = g.rows.length, len = (a, b) => g.rows.slice(a, b).reduce((s, r) => s + r.h - 11, 5), out = [], a = g.rows[0], b = g.rows[n - 1]
    if (i > 0) out.push({ p: [[230, a.y + 14], [230, a.y + 14 + len(0, i)]], ms: 420 + 220 * i })
    if (i < n - 1) out.push({ p: [[160, b.y + b.h - 14], [160, b.y + b.h - 14 - len(i + 1, n)]], ms: 420 + 220 * (n - 1 - i) })
    return out
  },
  // 按住圆心，绕着大圆拨到最底下，多走百分之二
  dot(g, i) {
    const a0 = g.at[i], n = turn(Math.PI / 2 - a0), p = []; for (let k = 0; k <= 16; k += 1) { const a = a0 + n * 1.02 * k / 16; p.push([195 + Math.cos(a) * g.RH, g.C + Math.sin(a) * g.RH]) }
    return [{ p, ms: 300 + Math.abs(n) * 300 }]
  },
  // 绕着那张图画一圈（网页 kinds/image/kind.js path）
  image(g, i) {
    const r = g.R[i], p = [], a0 = -2.2 + i * 0.4, c = Math.cos(r.a), s = Math.sin(r.a)
    for (let k = 0; k <= 60; k += 1) { const a = a0 + k / 60 * TAU, x = Math.cos(a), y = Math.sin(a), b = 1 + 0.018 * Math.sin(a * 3 + i) + 0.012 * Math.sin(a * 5), X = Math.sign(x) * Math.abs(x) ** 0.66 * (r.w + 11) * b, Y = Math.sign(y) * Math.abs(y) ** 0.66 * (r.h + 11) * b; p.push([r.x + X * c - Y * s + k / 60 * 2.5, r.y + X * s + Y * c - k / 60 * 2.5]) }
    return [{ p, ms: 1300 }]
  },
  // 顺着那句写到头，一行一笔
  story: (g, i) => g.lines[i].map((l) => ({ p: [[l.x + 4, l.y + g.lh[i] / 2], [l.x + l.w + 6, l.y + g.lh[i] / 2]], ms: Math.max(500, l.w * 4.2) })),
}
const KID = 'const sh = new Function("M", "return " + a.sh)(window.M7N), q = sh._kid();'
const MINI = {
  choice: { live: 'q && q.m && !q.m.g.intro && !q.m.g.state', geo: '{ rows: q.m.g.rows.map((r) => ({ y: r.y0, h: r.H })), names: q.data.data.options.map((o) => o.label) }' },
  dot: { live: 'q && q.scene && q.scene.g.ph === "play" && q.scene.g.now >= q.scene.g.full', geo: '{ RH: q.scene.g.RH, C: q.scene.g.C, at: q.scene.g.o.map((o) => o.a0), names: q.scene.g.o.map((o) => o.t) }' },
  image: { live: 'q && q.r && q.r.m.g.ph === "play" && q.r.m.g.inn >= 1', geo: '{ R: q.r.m.home().map((r) => ({ x: r.x, y: r.y + q.top, w: r.w, h: r.h, a: r.a })), names: q.data.data.options.map((o) => o.img || o.imageUrl) }' },
  story: { live: 'q && q.m && q.m.z.st === "go"', geo: '{ lines: q.m.z.m.o.map((r) => r.lines.map((l) => ({ x: l.x, y: l.y, w: l.w }))), lh: q.m.z.m.o.map((r) => r.lh), names: q.m.z.m.o.map((r) => r.text) }' },
}
const WEB = {
  choice: { g: 'JN.test.choice.G()', pad: 'G.x.live.querySelector("canvas")', live: 'G && !G.busy && !G.intro', geo: '{ rows: G.it.map((r) => ({ y: r.y0, h: r.H })), names: G.it.map((r) => r.o[0]) }', on: 'G.busy && G.sel === G.it[a.i]' },
  dot: { g: 'JN.play.G()', pad: 'G.v', live: 'G && G.ph === "play" && G.now >= G.full', geo: '{ RH: G.RH, C: G.C, at: G.o.map((o) => o.a0), names: G.o.map((o) => o.t) }', on: 'G.ph === "judge" && G.pk === G.o[a.i]' },
  image: { g: 'JN.kinds.image._.G()', pad: 'G.cv', live: 'G && G.ph === "play" && G.inn >= 1', geo: '{ R: G.R.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h, a: r.a })), names: G.x.data.im }', on: '(G.ph === "bad" || G.ph === "win") && G.pick === a.i' },
  story: { g: 'JN.story.z()', pad: 'G.pad', live: 'G && G.st === "go"', geo: '{ lines: G.m.o.map((r) => r.lines.map((l) => ({ x: l.x, y: l.y, w: l.w }))), lh: G.m.o.map((r) => r.lh), names: G.m.o.map((r) => r.text) }', on: 'G.st !== "go" && G.cur === G.m.o[a.i]' },
}
const face = (kind) => { const f = Z.DEFS[kind].face(), o = f.options || f.currentStep.options; return o.map((x) => x.img || x.label) }
const idx = (kind, ok) => (kind === 'story' ? 0 : Z.DEFS[kind][ok ? 'right' : 'wrong'].index)
/** 选项先后两边定死成一样：对着题面那一份比 */
function same(who, kind, names) { const tail = (s) => String(s).split('/').pop(), want = face(kind).map(tail).join('、'), got = names.map(tail).join('、'); if (want !== got) throw new Error(who + '的选项先后不一样：' + got + '，要 ' + want) }

/** 一笔：按下那一帧先不动，看有没有反应；再拖，到位停一下，松手 */
async function stroke(r, s, hand) {
  const at = along(s.p), n = Math.max(2, Math.round(s.ms / STEP))
  await hand('Down', at(0)); await r.roll(STEP)
  for (let j = 1; j <= n; j += 1) { await hand('Move', at(ease(j / n))); await r.roll(STEP) }
  await r.roll(HOLD); await hand('Up', at(1)); await r.roll(STEP)
}

const mini = {}, web = {}
Object.keys(ROUTE).forEach((kind) => {
  mini[kind] = async (m, z, r, ok) => {
    const ask = (js, a) => m.ev(([k, j, b]) => new Function('a', k + j)(b), [KID, js, Object.assign({ sh: z.SHELL }, a)]), M = MINI[kind], i = idx(kind, ok), sent = () => m.srv.adv.sent.filter((x) => x[0] === 'action'), n0 = sent().length
    if (!await r.roll(LATE, () => ask('return !!(' + M.live + ')'))) throw new Error(kind + '：小程序等不到能动')
    const g = await ask('return ' + M.geo); same('小程序', kind, g.names)
    const list = ROUTE[kind](g, i)
    for (let k = 0; k < list.length; k += 1) {
      const d = r.downs[k] - STEP; if (d > r.now()) await r.roll(d - r.now()); else if (r.downs.length && r.now() - d > STEP) console.log(kind + ' 第 ' + (k + 1) + ' 笔比网页晚 ' + (r.now() - d) + ' 毫秒')
      await stroke(r, list[k], (name, p) => ask((name === 'Move' ? '' : 'window.__hand = ' + (name === 'Down' ? 1 : 0) + ';') + 'const t = { identifier: 1, clientX: a.p[0], clientY: a.p[1] }; q["on" + a.name]({ changedTouches: [t], touches: a.name === "Up" ? [] : [t] })', { name, p }))
    }
    const out = sent().slice(n0), id = String.fromCharCode(97 + i); if (out.length !== 1 || out[0][1].payload.optionId !== id) throw new Error(kind + '：手没做到位，交出去的是 ' + JSON.stringify(out.map((x) => x[1].payload)))
  }
  web[kind] = async (w, r, ok) => {
    const W = WEB[kind], i = idx(kind, ok), ask = (js, a) => w.ev(([j, b]) => (0, eval)('(function (a) { ' + j + ' })')(b), ['const G = ' + W.g + ';' + js, Object.assign({ i }, a)])
    await r.roll(495); if (!await r.roll(LATE, () => ask('return !!(' + W.live + ')'))) throw new Error(kind + '：网页等不到能动')
    const g = await ask('return ' + W.geo); same('网页', kind, g.names)
    const list = ROUTE[kind](g, i)
    for (let k = 0; k < list.length; k += 1) {
      await stroke(r, list[k], (name, p) => ask('window.__hand = a.name === "Up" ? 0 : 1; const b = document.querySelector("#ph").getBoundingClientRect(), e = ' + W.pad + '; e.setPointerCapture = e.releasePointerCapture = () => {}; e.dispatchEvent(new PointerEvent("pointer" + a.name.toLowerCase(), { pointerId: 91, pointerType: "touch", isPrimary: true, bubbles: true, cancelable: true, button: 0, buttons: a.name === "Up" ? 0 : 1, clientX: b.left + a.p[0], clientY: b.top + a.p[1] }))', { name, p }))
      if (k < list.length - 1) await r.roll(132)
    }
    if (!await ask('return !!(' + W.on + ')')) throw new Error(kind + '：网页的手没做到位')
  }
})

/** 开着掷骰走到这一站：点数照网页 5、8、2；答错由现有接口扣心，假服务器分两份，这里替它扣；走到了也替它记一站 */
const prep = (kind, was) => (srv) => {
  const n = Z.STOP[kind], sent = kind === 'dot' ? 'choice' : kind, op = srv.op; let miss = 0
  srv.op = (k, q) => op(k, k === 'points' ? { hp: 5, sta: 8, luck: 2, seq: 0 } : q)
  const stop = srv.stop; srv.stop = (k) => { stop.call(srv, Math.min(3, k)); if (k > 3) { srv.dice(3); srv.op('roll', { at: 'mid', seq: 0 }); if (!srv.run().mid.final) srv.op('accept', { at: 'mid', seq: 1 }); stop.call(srv, k) } }   // 第三站后面那颗掷过了，不然它一直跟在下一站前面
  was(kind, true)(srv)
  const old = srv.answer, route = () => old({ method: 'GET', url: '/api/play/nodes', data: {} }).data.routeState
  srv.answer = (r) => {
    if (r.url === '/api/play/route-state') return { code: 200, data: route() }
    if (r.url === '/api/play/action-context') { const t = route(); return { code: 200, data: { routeSessionId: t.sessionId, expectedRouteVersion: t.version } } }
    if (r.url === '/api/play/arrive') {
      const q = typeof r.data === 'string' ? JSON.parse(r.data) : r.data, act = srv.adv.sent.filter((x) => x[0] === 'action').pop()
      if (Number(q.nodeId) !== 9000 + n) throw new Error('到的不是这一站 ' + q.nodeId)
      srv.call('GET', '/dev/stop', { stop: n, kind: sent, clean: miss ? 0 : 1, payload: JSON.stringify(act[1].payload) }); srv.done.add(n)
      return { code: 200, intentTerminal: true, data: { nodeId: Number(q.nodeId), done: srv.done.size, firstTime: true, completionMode: 'SOLVED', routeState: route() } }
    }
    const a = old(r)
    if (r.url === '/api/play/check/run/state' && a && a.data) (a.data.echo || []).forEach((e) => { if (e.stop === 8) e.after = [Z.DEFS.story.next(null, { optionId: 'a' }).body] })   // 假服务器给的是它自己的一句，换成这条故事里的
    if (/advanced\/action$/.test(r.url) && a && a.data && ((a.data.playKit || {}).qa || {}).lastCorrect === false) { miss += 1; srv.call('GET', '/dev/wrong', { stop: n, kind: sent }) }
    return a
  }
}
/** 截图从半路开进来，页面当成重进：停在章首，这一站要点了才开（dice-cover.js _diceTop）。录的是一路读过来的样子：先滚到这一站（长章的后半截滚到了才铺出来），再把那两个记号放掉 */
async function stand(m, id) {
  const there = () => m.ev((n) => { const box = document.querySelector('#phone .chfull__scroll'), e = document.querySelector('#phone #chapter-game-' + n); if (e) e.scrollIntoView({ block: 'end', behavior: 'instant' }); else box.scrollTop = box.scrollHeight; box.dispatchEvent(new Event('scroll')); return !!e }, id)
  for (let i = 0; !await there(); i += 1) { if (i > 40) throw new Error('滚不到这一站'); await m.adv(128, 32) }
  await m.adv(1600, 32); await there(); await m.adv(800, 32)
  await m.ev((n) => { const p = window.M7N.self; [p._autoInlined, p._quizDid].forEach((o) => { if (o) delete o[n] }) }, id)
}
/** 顶栏那颗宠物头像是背景图，截图工具不换背景图的网址：直接从缩好的那几张里给 */
const land = (m) => m.page.route(/\/pets5-1\//, (r) => { const f = path.join(os.tmpdir(), 'm7n-pets', r.request().url().split('/pets5-1/')[1].split('?')[0]); return fs.existsSync(f) ? r.fulfill({ contentType: 'image/webp', body: fs.readFileSync(f) }) : r.continue() })
/** 网页滚好等多久再点：字少的站到点会自己开题（run.js playStop 的 1200 + 字数 × 62），要赶在那以前点，两边才是从同一刻算起 */
const settle = async (w) => Math.min(2600, 1000 + 62 * await w.ev(() => (document.querySelector('#ph .jn-st') || { textContent: '' }).textContent.length))
/** 网页的点数和小程序一样；画布上的手写字（Rub）先装好，不然头一次画的是系统字 */
const site = (w) => w.ev(async (t) => { await document.fonts.load('400 28px Rub', t); (0, eval)('Object.assign(ST(), { hp: 5, sta: 8, luck: 2 }); S.run = Object.assign(S.run || {}, { start: { n: 15, ok: true, v: { hp: 5, sta: 8, luck: 2 } } }); paintStats()') }, ['choice', 'story'].map((k) => face(k).join('')).join(''))

/* 每一帧多量几样：那排心、红边、说的话、继续、宠物、题面、写的那句。[左, 上, 宽, 高, 透明度] */
const look = (root, S) => {
  const box = document.querySelector(root), o = box.getBoundingClientRect(), all = (s) => [...box.querySelectorAll(s)].filter((e) => getComputedStyle(e).visibility !== 'hidden')
  const op = (e) => { let v = 1; for (; e && e !== box; e = e.parentElement) v *= Number(getComputedStyle(e).opacity); return Math.round(v * 100) / 100 }
  const at = (s) => { const e = all(s).pop(); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left - o.left, r.top - o.top, r.width, r.height].map((v) => Math.round(v * 10) / 10).concat(op(e)) }
  const said = (s) => { const e = all(s).pop(); return e && op(e) > 0.05 ? e.textContent.trim() : '' }
  return { hp: at(S.hp), red: at(S.red), msg: said(S.msg), go: at(S.go), pet: at(S.pet), pop: said(S.pop), q: at(S.q), ink: at(S.ink), ans: at(S.ans), done: said(S.done), pic: at(S.pic) }
}
const eyes = {
  mini: ['#phone', { hp: '.rf__row', red: '.rf__hit', msg: '.qs__words, .qc__a, .qc__said', go: '.qs__go.is-next', pet: '.qs__pet .rp__pet', pop: '.qs__pet .rp__say', q: '.qs__q', ink: '.ec__ink', ans: '.ec__a', done: '.ec', pic: '.ec__pic' }],
  web: ['#ph', { hp: '.fl', red: '.fl-h', msg: '.jn-m, .ch-a', go: '.jn-go', pet: '.pt', pop: '.pt__bub.on', q: '.jn-q', ink: '.ec-ink', ans: '.ec-a', done: '.nx.ec .nx__r', pic: '.ec-pic' }],
}
/** 题自己演完进场、手能动了：第 1 段录到这一刻再多 0.8 秒 */
const up = {
  mini: (m, kind) => m.ev(([k, j, b]) => new Function('a', k + j)(b), [KID, 'return !!(' + MINI[kind].live + ')', { sh: Z.SHELL }]),
  web: (w, kind) => w.ev((j) => (0, eval)('(function () { ' + j + ' })')(), 'const G = ' + WEB[kind].g + '; return !!(' + WEB[kind].live + ')'),
}
module.exports = { up, mini, web, prep, stand, land, settle, site, look, eyes, start(z) { Z = z }, ROUTE, along }
