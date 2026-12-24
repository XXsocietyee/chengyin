// 并排图：左网页原型，右小程序真的 pages/play（没开掷骰的主题；最后一组是开了掷骰的）。同一道题、同一句话，出自原型的《最后一件失物》。
// 用法：node shoot.js --tool <M7-n 那份检出>/chengyinhub-xcx/tests/playrun/m7-n [--state 选字-打开] [--look stardust] --out 目录    运行环境、拼图都是 M7-n 的 shoot.js，这里只给状态和现有玩法接口的假服务器
// 要先有 origin/proto/dice-run。
'use strict'
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), Module = require('node:module'), { execFileSync } = require('node:child_process')
const X = path.join(__dirname, '../../..'), { server, same } = require('./server.js')
const at = process.argv.indexOf('--tool'); if (at < 0) throw new Error('要给 --tool'); const TOOL = path.resolve(process.argv.splice(at, 2)[1]); process.argv.push('--root', X)

// 题面照原型那八站
const pa = process.argv.indexOf('--proto'), box = { GAMES: [], EXTRA: {}, THEME_REWARD: {}, LEGS: { R: {} }, RUNS: {} }
vm.runInNewContext(pa > 0 ? fs.readFileSync(path.join(process.argv[pa + 1], 'run/src/mock.js'), 'utf8') : execFileSync('git', ['show', 'origin/proto/dice-run:proto/run/src/mock.js'], { cwd: X, encoding: 'utf8' }), box)
// 这一站自己的话（网页开题前接在前文后面、题从里面长出来的那几行）：小程序里作者把它写在站卡前面
const OWN = Object.values(box.GAMES[0].nodes).map((n) => (n._jn && typeof n._jn.s === 'string' && n._jn.s) || n.story || '')
const J = Object.values(box.GAMES[0].nodes).map((n) => n._jn), S = 'abcdefgh', mix = (a) => a.map((_, i) => a[(i * 3 + 1) % a.length]), rows = (a) => a.map((label, i) => ({ id: S[i], label }))
const pick = (q, img) => { const id = img ? q.a : q.o.findIndex((o) => o[1]); return { seg: 'qa', yes: q.ok, no: q.no, ok: (p) => p.optionId === S[id], right: { index: id }, wrong: { index: id ? 0 : 1 },
  face: () => ({ mode: 'PICK', title: q.q, options: img ? q.im.map((u, i) => ({ id: S[i], label: '', img: 'https://shot.test/' + u, imageUrl: 'https://shot.test/' + u, alt: '第' + (i + 1) + '张' })) : q.o.map((o, i) => ({ id: S[i], label: o[0] })) }) } }
const word = Array.from(J[1].ans), order = rows(J[2].o), left = rows(J[3].o.map((x) => x[0])), right = J[3].o.map((x, i) => ({ id: String(i + 1), label: x[1] })), items = rows(J[4].o.map((x) => x[0])), bins = J[4].b.map((label, i) => ({ id: 'xyz'[i], label })), put = Object.fromEntries(J[4].o.map((x, i) => [S[i], 'xyz'[x[1]]]))
const slots = (t) => ({ picks: Object.fromEntries(t.map((c, i) => [i, c])) }), pairs = left.map((l, i) => [l.id, String(i + 1)]), st = J[7].s
const DEFS = { image: pick(J[0], 1), choice: pick(J[5]), dot: pick(J[6]),
  spell: { seg: 'hangman', yes: J[1].ok, no: J[1].no, text: word, ok: (p) => same(Object.values(p.slots), word), right: slots(word), wrong: slots(['山', '上']), face: () => ({ title: '', inputMode: 'pool', length: 2, blankCount: 2, slots: word.map((_, i) => ({ i, kind: 'BLANK' })), pool: mix(J[1].pool) }) },
  order: { seg: 'sort', yes: J[2].ok, no: J[2].no, ok: (p) => same(p.order, order.map((o) => o.id)), right: { order: order.map((o) => o.id) }, wrong: { order: mix(order).map((o) => o.id) }, face: () => ({ prompt: J[2].q, items: mix(order) }) },
  match: { seg: 'match', yes: J[3].ok, no: J[3].no, ok: (p) => same(p.pairs, pairs), right: { pairs }, wrong: { pairs }, face: () => ({ prompt: J[3].q, left, right: [2, 3, 0, 1].map((i) => right[i]) }) },
  sorting: { seg: 'classify', yes: J[4].ok, no: J[4].no, ok: (p) => same(p.placement, put), right: { placement: put }, wrong: { placement: put }, face: () => ({ prompt: J[4].q, bins, items }) },
  story: { seg: 'branch', next: (step, p) => { const o = st.go.o[S.indexOf(p.optionId)], e = st[o[1]]; return { id: o[1], title: e.t, body: e.b, terminal: true, options: [] } }, face: () => ({ currentStep: { id: 's1', title: st.go.t, body: st.go.b, options: st.go.o.map((o, i) => ({ id: S[i], label: o[0] })) } }) } }
const STOP = { image: 1, spell: 2, order: 3, match: 4, sorting: 5, choice: 6, dot: 7, story: 8 }

const R9 = Object.values(box.LEGS.R)[0], LEG = R9 ? R9.stops.map((x) => ({ thing: x.o, part: x.part, play: x.play, paper: R9.carry })) : []

/** 没掷骰的这一局走到哪了 */
const route = (srv) => { const ids = Object.values(STOP), next = ids.find((i) => !srv.done.has(i)); return { routeMode: 'LINEAR', status: next ? 'ACTIVE' : 'COMPLETED', sessionId: '71', version: srv.done.size + 1, currentNodeId: next ? 9000 + next : null, recommendedNodeId: next ? 9000 + next : null, nodeStates: Object.fromEntries(ids.map((i) => [9000 + i, srv.done.has(i) ? 'COMPLETED' : 'PLAYABLE'])), thoughts: [], opening: null } }
/** 走到第 n 站。没开掷骰就把 diceRun 拿掉 */
const prep = (kind, dice) => (srv) => {
  const n = STOP[kind], adv = server({ kinds: ['image', 'spell', 'order', 'match', 'sorting', 'choice', 'dot', 'story'], defs: DEFS, hints: [{ type: 'TEXT', text: '船停靠的地方。' }] }), old = srv.answer.bind(srv)
  if (dice) { srv.dice(15); let r = srv.run(); srv.op('start', { pet: 'peng', seq: 0 }); r = srv.run(); if (r.start && !r.start.final) srv.op('accept', { at: 'start', seq: 1 }); r = srv.run(); srv.op('points', Object.assign({ seq: 0 }, FILM ? { hp: 5, sta: 8, luck: 2 } : r.suggest)); if (n > 1) srv.stop(n - 1); if (FILM && srv.run().canRoll === 'mid') { srv.dice(2); srv.op('roll', { at: 'mid' }); if (!srv.run().mid.final) srv.op('accept', { at: 'mid' }) } } else for (let i = 1; i < n; i += 1) srv.done.add(i)
  srv.adv = adv
  srv.answer = (r) => {
    if (/^\/api\/play\/(advanced|help)/.test(r.url) || !dice && /^\/api\/play\/check\/run\//.test(r.url)) { let out = null; adv.serve({ method: r.method, url: r.url, data: r.data, success: (x) => { out = x }, fail() {}, successStatusAbnormal: (x) => { out = x } }); return out }
    if (process.env.FILM_LOG) console.log('请求', r.method, r.url)
    // 收尾照真的走：先读一次路线状态，再报到站，下一站放开，故事接着往下走
    if (!dice && r.url === '/api/play/route-state') return { code: 200, data: route(srv) }
    if (!dice && r.url === '/api/play/action-context') return { code: 200, data: { routeSessionId: '71', expectedRouteVersion: srv.done.size + 1 } }
    if (!dice && r.url === '/api/play/arrive') { const q = typeof r.data === 'string' ? JSON.parse(r.data) : r.data; srv.done.add(Number(q.nodeId) - 9000); return { code: 200, intentTerminal: true, data: { nodeId: Number(q.nodeId), done: srv.done.size, firstTime: true, completionMode: 'SOLVED', routeState: route(srv) } } }
    // 开着掷骰：到站也照真的走。先记下这一站（掷骰那一局和路线一起往前），再把新的路线给页面
    if (dice && FILM && r.url === '/api/play/arrive') { const q = typeof r.data === 'string' ? JSON.parse(r.data) : r.data, at = Number(q.nodeId) - 9000; srv.stop(at, kind); return { code: 200, intentTerminal: true, data: { nodeId: Number(q.nodeId), done: srv.done.size, firstTime: true, completionMode: 'SOLVED', routeState: srv.answer({ method: 'GET', url: '/api/play/nodes' }).data.routeState } } }
    if (dice && FILM && r.url === '/api/play/action-context') return { code: 200, data: { routeSessionId: srv.answer({ method: 'GET', url: '/api/play/nodes' }).data.routeState.sessionId, expectedRouteVersion: srv.done.size + 1 } }
    const res = old(r)
    if (FILM && res && res.data && res.data.road && LEG[res.data.road.now - 1]) res.data.leg = Object.assign({ stop: res.data.road.now }, LEG[res.data.road.now - 1])   // 下一站立着什么、宠物带着什么，照原型那条路线
    if (dice && FILM && r.url === '/api/play/check/run/check') { adv.sent.push(['check', r.data]); const j = res && res.data && res.data.judge; if (j && j.text) j.text = DEFS[kind].no }   // 答错那句用原型这一站自己的
    // 录像要「边走边听」：每一段都有配音的地址，音频是假的，不出声
    if (FILM && dice && r.url === '/api/play/nodes') res.data.chapters.forEach((c) => c.blocks.forEach((b, i) => { if (b.type === 'text') b.voice = 'https://shot.test/v' + c.chapterId + '-' + i + '.mp3' }))
    if (r.url === '/api/play/nodes') { if (!dice) delete res.data.diceRun; if (!dice) res.data.routeState.sessionId = '71'; res.data.chapters.forEach((c) => c.blocks.forEach((b) => { if (b.type === 'node') b.locationRequired = !!(FILM && dice) && b.nodeId !== 9000 + n })); if (FILM) res.data.chapters.forEach((c) => { c.blocks = c.blocks.filter((b) => !/^own/.test(b.key)).flatMap((b) => { const own = b.type === 'node' && !b.locationRequired && OWN[b.nodeId - 9001]; return own ? [{ type: 'text', key: 'own' + b.nodeId, content: own }, b] : [b] }) }); res.data.nodes.forEach((x, i) => { const k = Object.keys(STOP)[i]; x.advancedConfigJson = JSON.stringify({ [DEFS[k].seg]: { enabled: true } }); if (FILM && dice && i + 1 !== n) Object.assign(x, { latitude: 31.2 + i * 0.001, longitude: 121.4 + i * 0.001 }); if (k === 'spell') x.question = J[1].q }) }
    return res
  }
}
const SHELL = "(M.self.selectComponent('#qShell') || (M.stage() && M.stage().selectComponent('#q-shell')))", PH = `(${SHELL} && ${SHELL}._m.view().ph)`
/** 从出发页进故事，读完这一站的话，题自己打开 */
const enter = (kind) => async (m) => {
  await m.until('d.storyIntro.show || d.dice.on && d.chapterParas.length', '出发页或故事'); if (await m.is('d.storyIntro.show')) await m.tap('.st-intro__go');   // 开了掷骰不出「看路线，出发」
    await m.until("d.chapterFull && d.chapterParas.some((p) => String(p.nodeId) === '" + (9000 + STOP[kind]) + "' && /^(game|kit)$/.test(p.kind))", '读到这一站')
  await m.adv(2600, 32); if (await m.ev(() => window.M7N.self.data.chapterGate.show)) { await m.tap('.cf__go'); await m.until('!d.chapterGate.show', '翻开这一章'); await m.adv(1200, 32) }
  await m.ev((id) => window.M7N.self._autoInline(id), 9000 + STOP[kind]); await m.until(PH + " === 'play'", '题打开', 14000); await m.adv(2600, 32)
}
const give = async (m, kind, ok) => { await m.ev(([sh, a]) => { const M = window.M7N; new Function('M', 'a', 'return ' + sh)(M, a).onAnswer({ detail: { answer: a } }) }, [SHELL, DEFS[kind][ok ? 'right' : 'wrong']]) }
const web = (kind) => async (w) => { await w.page.evaluate((k) => window.RP.q(k), kind === 'dot' ? 'choice-dot' : kind); await w.until("typeof JN !== 'undefined' && JN.X() && JN.X().ph === 'play'", '题打开'); await w.adv(2600) }
const webGive = (kind, ok, ms) => async (w) => { await web(kind)(w); await w.page.evaluate((a) => { window.QUIZ ? QUIZ.play(a) : (0, eval)('QUIZ').play(a) }, ok); await w.adv(ms) }

const STATES = {}, NAME = { image: '选图', spell: '选字', order: '排序', match: '连线', sorting: '分类', choice: '选择竹简', dot: '选择句号', story: '剧情' }
Object.keys(STOP).forEach((k) => { STATES[NAME[k] + '-打开'] = { prep: prep(k), mini: enter(k), web: web(k) } })
STATES['选字-掷骰的主题'] = { prep: prep('spell', true), mini: enter('spell'), web: web('spell') }
STATES['选字-判错'] = { prep: prep('spell'), async mini(m) { await enter('spell')(m); await give(m, 'spell', false); await m.adv(3200, 32) }, web: webGive('spell', false, 5200) }
STATES['选字-读回复'] = { prep: prep('spell'), async mini(m) { await enter('spell')(m); await give(m, 'spell', true); await m.until(PH + " === 'read'", '读回复', 16000); await m.adv(3500, 32) }, web: webGive('spell', true, 9000) }

// 整条路逐帧：进题、答错、答对到落回故事。每一帧存原尺寸图，同时把两边量到的位置记进 frames.json。--film 目录
const fa = process.argv.indexOf('--film'), FILM = fa < 0 ? '' : path.resolve(process.argv.splice(fa, 2)[1])
if (FILM) require('./film.js').states(STATES, { FILM, NAME, STOP, DEFS, SHELL, PH, prep, give })

// 别的目录自己写的状态。--more 文件
const ma = process.argv.indexOf('--more'), more = ma < 0 ? null : require(path.resolve(process.argv.splice(ma, 2)[1])); if (more) more.states(STATES, { NAME, STOP, DEFS, SHELL, PH, prep, give })

const put_ = (file, exports) => { const m = new Module(file); m.filename = file; m.loaded = true; m.exports = exports; require.cache[file] = m }
put_(path.join(TOOL, 'states.js'), STATES)
// 只在内存里换几处，文件不动：M7-n 拍骰子，把现有玩法那个组件空着，这里要它；写在页面里层的 <template> 也要认；原型里跟着滚动走的动画没有时刻可拨，跳过
const swap = (s, list) => list.reduce((t, [a, b]) => { if (!t.includes(a) && a !== 'this.id') throw new Error('截图工具变了，找不到：' + a); return t.split(a).join(b) }, s)
const PATCH = { [path.join(TOOL, 'shoot.js')]: [...(more ? [['H = 844', 'H = ' + more.H]] : []), ['!/：Skyline /.test(t)', '!/：Skyline |截图工具没实现|chapter-flip.index 的画布/.test(t)'], ["[oss + 'pets5-1/']: SITE + '/pets/'", "[oss + 'pets5-1/']: SITE + '/pets/', 'https://shot.test/': SITE + '/site/'"]],   // 量内嵌面板高度的跨组件选择器、翻章那张画布（原来就有），和题没关系
  ...(more && more.patch ? more.patch(X) : {}),
  [path.join(TOOL, 'inpage.js')]: more && more.wx ? [['getSetting: (o)', more.wx + ', getSetting: (o)']] : [],
  [path.join(TOOL, 'pack.js')]: [['|cy-advanced-game', ''], ['|cy-walk-player', '']],
  [path.join(X, 'pages/playrun/components/q-dot/index.js')]: [['this.id', 'this.askId']],   // 组件把题号存进 this.id，截图工具里这个名字是只读的节点 id，存不进去，题就不画。PR 里已经请 questions 组改名，改了删掉这一行
  [path.join(X, 'scripts/dice-shot/wxml.js')]: [["kids.filter((n) => n.tag === 'template' && n.attrs.name)", "(function deep(k) { return k.flatMap((n) => (n.tag === 'template' && n.attrs.name ? [n] : n.kids ? deep(n.kids) : [])); })(kids)"]],
  [path.join(X, 'scripts/dice-shot/runtime.js')]: [...(more ? [["[{ route: 'pages/play/index', options: {} }]", "[{ route: 'pages/play/index', options: {}, data: window.M7N.self.data, selectComponent: (s) => window.M7N.self.selectComponent(s) }]"]] : []),   // 弹窗用页面自己挂的那个，才拍得到
    [': copy(patch[k]));', ": k === 'advancedPlay' ? patch[k] : copy(patch[k]));"],   // 故事页收尾认的是同一个对象（onAdvancedReady 的 advancedPlay !== closed），截图工具每次都抄一份，收尾走不下去
    ['    Object.assign(self, def.methods);\n    inst.self = self;', "    self.animate = (sel, frames, ms, cb) => { find(inst, sel).forEach((e) => e.animate(frames.map((f) => ({ offset: f.offset, opacity: f.opacity, easing: f.ease || 'linear' })), { duration: ms })); if (cb) R.vt.setTimeout(cb, ms); }; self.clearAnimation = () => {};\n    Object.assign(self, def.methods);\n    inst.self = self;"]],   // 题面让开那一下走组件自己的 animate（run-stage/engine/dim.js），这里只用到透明度   // 故事页收尾认的是同一个对象（onAdvancedReady 的 advancedPlay !== closed），截图工具每次都抄一份，收尾走不下去
  [path.join(X, 'scripts/dice-shot/vtime.js')]: [['document.getAnimations().forEach((a) => {', 'document.getAnimations().filter((a) => !a.timeline || a.timeline === document.timeline).forEach((a) => {']] }
const read = fs.readFileSync; fs.readFileSync = (f, ...a) => (PATCH[f] ? swap(read(f, 'utf8'), PATCH[f]) : read(f, ...a))
const js = Module._extensions['.js']; Module._extensions['.js'] = (m, f) => (PATCH[f] ? m._compile(fs.readFileSync(f, 'utf8').replace(/^#!.*/, ''), f) : js(m, f))
require(path.join(TOOL, 'shoot.js'))
