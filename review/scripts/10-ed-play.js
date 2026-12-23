'use strict'
// 编辑页当场试玩：真的编辑页（pages/publish/temp）+ 真的 q-try + 真的 q-shell，没保存、没填完、配错、退出、退回现有画面。
// 要带 #616 和 questions-integ。
const path = require('node:path'), Module = require('node:module'), fs = require('node:fs')
const X = path.join(path.resolve(process.env.ROOT), 'chengyinhub-xcx'), wait0 = global.setTimeout, date0 = Date.now, H = require(path.join(X, 'tests/helpers/route-playthrough-page.js')), sleep = (ms) => new Promise((r) => wait0(r, ms))
const { component, canvas } = require('./mount.js')
// 时间调快三倍
{ const t0 = date0.call(Date), T = date0.bind(Date); Date.now = () => t0 + (T() - t0) * 3; Date.now.fast = true; global.setTimeout = (f, ms, ...a) => wait0(f, (ms || 0) / 3, ...a) }
const read = fs.readFileSync   // 假小程序只认相对路径
fs.readFileSync = (f, ...a) => { const t = read(f, ...a); return typeof t === 'string' && /publishkit[\\/]components[\\/]q-try[\\/]index\.json$/.test(String(f)) ? '{"usingComponents":{"q-shell":"../../../playrun/components/q-shell/index"}}' : t }
const mode = { pack: 'ok', canvas: true }
const _c = Module.prototype._compile
Module.prototype._compile = function (src, file) {
  if (/publishkit[\\/]components[\\/]q-try[\\/]index\.js$/.test(file)) { global.__qt = (id) => (mode.pack === 'ok' ? Promise.resolve(require(path.join(path.dirname(file), id))) : mode.pack === 'fail' ? Promise.reject(new Error('没下到')) : new Promise(() => {})); src = 'require.async = global.__qt;' + src }
  return _c.call(this, /playrun[\\/]components[\\/]run-(pet|ground)[\\/]/.test(file) ? src.replace(/\.node\(\)/g, '.fields({ node: true })') : src, file)
}
const cfg = require(path.join(X, 'pages/publish/utils/publish/advanced-game-config.js'))
H.installGlobals(); Object.assign(global.wx, { createOffscreenCanvas: canvas, onError() {}, offError() {}, onNetworkStatusChange() {}, offNetworkStatusChange() {} })
let tips = []; const app = { globalData: {}, tips: (t) => tips.push(t), getAuthorization: () => 't', getUserID: () => 1, sendRequest: (r) => { tips.push('发了请求 ' + r.url) }, getRequestErrorMessage: (r, m) => m }
global.getApp = () => app
let def; global.Page = (d) => { def = d }; require(path.join(X, 'pages/publish/temp/index.js'))
const put = (o, k, v) => { const q = k.replace(/\[(\d+)\]/g, '.$1').split('.'); while (q.length > 1) { const s = q.shift(); o = o[s] = o[s] && typeof o[s] === 'object' ? o[s] : {} } o[q[0]] = v }
const copy = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)))
const rows = (p, l) => l.map((label, i) => ({ id: p + (i + 1), label }))
const SEG = {
  选择: { qa: { mode: 'PICK', title: '问一句', options: [{ id: 'a', label: '甲', fb: '对了', correct: true }, { id: 'b', label: '乙', correct: false }] } },
  选图: { qa: { mode: 'PICK', title: '问一句', options: [{ id: 'a', label: '甲', img: '/images/a.png', correct: false }, { id: 'b', label: '乙', img: '/images/b.png', correct: true }] } },
  选字: { hangman: { prompt: '少两个字', answer: '春夏秋', format: ['春', '_', '_'], inputMode: 'pool', pool: ['夏', '秋', '冬', '风'] } },
  排序: { sort: { prompt: '排一排', items: rows('s', ['一', '二', '三']), answerOrder: ['s1', 's2', 's3'] } },
  连线: { match: { prompt: '连一连', left: rows('l', ['甲', '乙']), right: rows('r', ['丙', '丁']), pairs: [['l1', 'r1'], ['l2', 'r2']] } },
  分类: { classify: { prompt: '分一分', bins: rows('b', ['留', '走']), items: rows('i', ['子', '丑']), answer: { i1: 'b1', i2: 'b2' } } },
  剧情: { branch: { startStepId: 'p1', steps: [{ id: 'p1', title: '开头', body: '选', options: [{ id: 'o1', label: '去', nextStepId: 'p2' }, { id: 'o2', label: '不去', nextStepId: 'p2' }] }, { id: 'p2', title: '完', body: '完了', terminal: true, options: [] }] } },
}
const RIGHT = { 选择: [{ index: 0 }], 选图: [{ index: 1 }], 选字: [{ picks: { 1: '夏', 2: '秋' } }], 排序: [{ order: ['s1', 's2', 's3'] }], 连线: [{ pairs: [['l1', 'r1']] }, { pairs: [['l1', 'r1'], ['l2', 'r2']] }], 分类: [{ bin: 'b1', rows: ['i1', 'i2'], in: ['i1'] }], 剧情: [{ index: 0 }] }
const WRONG = { 选择: { index: 1 }, 选图: { index: 0 }, 选字: { picks: { 1: '冬', 2: '秋' } }, 排序: { order: ['s2', 's1', 's3'] }, 连线: { pairs: [['l1', 'r2']] }, 分类: { bin: 'b1', rows: ['i1', 'i2'], in: ['i2'] } }
const made = (seg) => { const c = cfg.defaultConfig(); Object.entries(copy(seg)).forEach(([k, v]) => { c[k] = Object.assign({ enabled: true }, v) }); return c }

/** 编辑页开着，填了这份（没存过） */
function edit(adv) {
  tips = []
  const p = Object.assign(Object.create(def), { data: copy(def.data), sets: [] }); p.selectComponent = () => null; p.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec() {} }) }), exec() {} })
  const w = { p, q: null, thrown: [] }
  const sync = () => {
    const k = p.data.previewVisible && p.data.pvStepKey === 'challenge' && p.data.pvKit, on = !!(k && k.fresh)
    if (!on) { if (w.q) { w.q.gone(); w.q = null } return }
    const f = k.fresh, props = copy({ show: true, kit: k, look: f.look, pal: f.pal, reduced: false, hints: f.hints, answer: f.answer })
    if (w.q) { const diff = Object.fromEntries(Object.entries(props).filter(([n, v]) => JSON.stringify(w.q.data[n]) !== JSON.stringify(v))); if (Object.keys(diff).length) w.q.setData(diff); return }
    component.before = (n, c) => { if (n === 'q-shell') c.onDead = () => {} }
    const q = w.q = component(path.join(X, 'pages/publishkit/components/q-try/index'), props); q._probe = () => (mode.canvas ? Promise.resolve(true) : Promise.resolve(false))
    Object.assign(q.on, { kitaction: (e) => p.onPvQuestion(e), done: (e) => p.onPvQuestionDone(e), close: () => p.closePreview(), fall: (e) => { w.fell = e.detail.why; p.onPvQuestionFall(e) } }); q.up()
  }
  p.setData = (d, cb) => { Object.keys(d).forEach((k) => { p.sets.push(k); put(p.data, k, copy(d[k])) }); sync(); if (cb) cb.call(p) }
  p.setData({ advanced: adv, 'formData.title': '没存过的' }); p.sets.length = 0; w.saved = JSON.stringify([p.data.advanced, p.data.formData, p.data.dirty, p.data.gameKey])
  w.same = () => JSON.stringify([p.data.advanced, p.data.formData, p.data.dirty, p.data.gameKey]) === w.saved
  w.shell = () => w.q && w.q.kids['q-shell'] || w.q && Object.values(w.q.kids)[0]
  w.ph = () => { const s = w.shell(); return s && s._m ? s._m.view().ph : '' }
  w.until = async (f, why, ms = 6000) => { for (const t = process.hrtime.bigint(); !f();) { if (Number(process.hrtime.bigint() - t) / 1e6 > ms) throw new Error('等不到：' + why + '；阶段 ' + w.ph() + ' 退回 ' + (w.fell || '没有') + ' 提示 ' + tips) ; await sleep(5) } }
  return w
}
const give = (w, a) => w.shell().onAnswer({ detail: { answer: a } })
let bad = 0, tail = Promise.resolve(), no = 0; const only = process.argv[2], [pi, pn] = (process.env.PART || '1/1').split('/').map(Number)
const run = (name, fn) => { if (only && !name.includes(only) || no++ % pn !== pi - 1) return; tail = tail.then(async () => { let l, ok = true; mode.pack = 'ok'; mode.canvas = true; try { l = await fn() } catch (e) { ok = false; bad += 1; l = process.env.V ? e.stack : e.message.split('\n')[0].slice(0, 300) } console.log((ok ? '好　' : '坏　') + name + '\n      ' + (l || '')) }) }
const must = (v, why) => { if (!v) throw new Error(why) }

for (const k of Object.keys(SEG)) run(k + '：没存就试玩，答错一次、答对、读完回到编辑页，填的一个字没变', async () => {
  const w = edit(made(SEG[k])); w.p.tryCurrentGame(); await w.until(() => w.ph() === 'play', '能动手')
  if (WRONG[k]) { give(w, WRONG[k]); await w.until(() => w.ph() !== 'play', '判了'); await w.until(() => w.ph() === 'play', '错了还能再来', 9000) }
  for (const a of RIGHT[k]) { await w.until(() => w.ph() === 'play', '下一步', 9000); give(w, a); await sleep(30) }
  await w.until(() => w.ph() === 'read' || !w.p.data.previewVisible, '判对', 6000); if (w.p.data.previewVisible) { w.shell().onNext(); await w.until(() => { const s = w.shell(); if (s && s._m && s._m.view().ph === 'read') s.onNext(); return !w.p.data.previewVisible }, '回到编辑页', 6000) }
  must(w.same(), '改到了填的内容'); must(!tips.some((t) => /请求/.test(t)), tips.join()); must(!w.q, '题没收走'); return '好'
})
run('试玩到一半按左上角返回、按安卓返回：都回编辑页，内容和滚动都不动', async () => {
  const out = []; for (const how of ['shell', 'native']) { const w = edit(made(SEG.连线)); w.p.tryCurrentGame(); await w.until(() => w.ph() === 'play', '能动手'); give(w, { pairs: [['l1', 'r1']] }); await sleep(20); if (how === 'shell') w.shell().onClose(); else w.p.onNativeBackGuard(); await w.until(() => !w.p.data.previewVisible, '关掉', 3000); must(w.same(), '内容变了'); must(!w.p.sets.some((k) => /scroll/i.test(k)), '动了滚动 ' + w.p.sets); must(!w.q, '还挂着'); w.p.tryCurrentGame(); await w.until(() => w.ph() === 'play', '再开'); must(!(w.shell().data.q.done.pairs || []).length, '上次的还在'); out.push(how) } return out.join('、')
})
run('刚加一对、刚挪了一位、还没存就试玩：按新的判', async () => {
  const w = edit(made(SEG.连线)), p = w.p; p.addMatchPair(); p.data.advanced.match.left[2].label = '戊'; p.data.advanced.match.right[2].label = '己'; p.moveRowUp({ currentTarget: { dataset: { path: 'match.left', index: 1 } } }); const m = p.data.advanced.match, ok = m.left.map((x, i) => [x.id, m.right[i].id]); w.saved = JSON.stringify([p.data.advanced, p.data.formData, p.data.dirty, p.data.gameKey]); p.tryCurrentGame()
  for (let i = 0; i < 3; i += 1) { await w.until(() => w.ph() === 'play', '第 ' + (i + 1) + ' 对', 9000); give(w, { pairs: ok.slice(0, i + 1) }); await sleep(30) } await w.until(() => w.ph() === 'read' || w.ph() === 'right', '判对', 6000); must(w.same(), '改到了填的内容'); return '三对都认'
})
run('分类有一条没归：读完点「继续」能走掉', async () => { const s = copy(SEG.分类); s.classify.answer = { i1: 'b1' }; const w = edit(made(s)); w.p.tryCurrentGame(); await w.until(() => w.ph() === 'play', '能动手'); give(w, RIGHT.分类[0]); await w.until(() => w.ph() === 'read', '读回复', 9000); w.shell().onNext(); await w.until(() => !w.p.data.previewVisible, '点了「继续」没反应', 3000); return '好' })
run('从选玩法的半屏里点预览，退出回到半屏原来那一格', async () => { const w = edit(made({})); w.p.setData({ gameSheetOpen: true, sheetGroup: 'g', sheetPick: 'sort', sheetNavAnchor: 'x' }); w.p.previewGameFromSheet({ currentTarget: { dataset: { key: 'sort' } } }); must(w.p.data.previewVisible, '没开 ' + tips); await w.until(() => w.ph() === 'play' || w.fell, '出来'); w.p.closePreview(); must(w.p.data.gameSheetOpen && w.p.data.sheetPick === 'sort', '没回半屏'); must(w.same(), '真配置变了'); return '好' + (w.fell ? '（退回 ' + w.fell + '）' : '') })
for (const [name, set] of [['分包没下到', () => { mode.pack = 'fail' }], ['分包一直没消息', () => { mode.pack = 'never' }], ['画布拿不到', () => { mode.canvas = false }]]) run(name + '：退回现有试玩画面，内容不变', async () => { set(); const w = edit(made(SEG.排序)); w.p.tryCurrentGame(); await w.until(() => w.fell, '退回', 6000); must(w.p.data.previewVisible && w.p.data.pvKit && !w.p.data.pvKit.fresh && w.p.data.pvKit.type === 'sort', '没落回原来的画面'); w.p.onPvKitAction({ detail: { type: 'sort', action: 'submit', detail: { order: ['s1', 's2', 's3'] } } }); must(w.p.data.pvDone, '旧画面交了没反应'); w.p.closePreview(); must(w.same(), '内容变了'); return '退回：' + w.fell })

// 没填完、配错：要么出提示，要么能看能退，不能点了没反应
const X1 = (k, f) => { const s = copy(SEG[k]); f(Object.values(s)[0]); return s }
const HALF = {
  '选择 没标正确的': ['选择', X1('选择', (c) => c.options.forEach((o) => { o.correct = false })), { index: 0 }],
  '选择 只有一项': ['选择', X1('选择', (c) => { c.options.length = 1 }), null], '选择 全空': ['选择', { qa: { mode: 'PICK' } }, null], '选择 选项没写字': ['选择', X1('选择', (c) => c.options.forEach((o) => { o.label = '' })), { index: 0 }],
  '排序 没填正确次序': ['排序', X1('排序', (c) => { delete c.answerOrder }), { order: ['s1', 's2', 's3'] }], '排序 次序里少一条': ['排序', X1('排序', (c) => { c.answerOrder = ['s1', 's2'] }), { order: ['s1', 's2', 's3'] }],
  '连线 一条都没连': ['连线', X1('连线', (c) => { c.pairs = [] }), { pairs: [['l1', 'r1']] }], '连线 没有 pairs 这一栏': ['连线', X1('连线', (c) => { delete c.pairs }), { pairs: [['l1', 'r1']] }], '连线 只连了一条': ['连线', X1('连线', (c) => { c.pairs = [['l1', 'r1']] }), { pairs: [['l2', 'r2']] }],
  '分类 没填答案': ['分类', X1('分类', (c) => { delete c.answer }), { bin: 'b1', rows: ['i1', 'i2'], in: ['i1'] }], '分类 有一条没归': ['分类', X1('分类', (c) => { c.answer = { i1: 'b1' } }), { bin: 'b1', rows: ['i1', 'i2'], in: ['i1'] }],
  '选字 备选字里没有正确的字': ['选字', X1('选字', (c) => { c.pool = ['冬', '风'] }), { picks: { 1: '冬', 2: '风' } }], '选字 没写答案': ['选字', X1('选字', (c) => { c.answer = '' }), { picks: { 1: '夏', 2: '秋' } }], '选字 没有备选字': ['选字', X1('选字', (c) => { c.pool = [] }), null],
  '剧情 选项没接下一段': ['剧情', X1('剧情', (c) => { c.steps[0].options.forEach((o) => { delete o.nextStepId }) }), { index: 0 }], '剧情 起点写错': ['剧情', X1('剧情', (c) => { c.startStepId = 'zz' }), { index: 0 }],
}
for (const [name, [k, seg, a]] of Object.entries(HALF)) run('没填完：' + name, async () => {
  const w = edit(made(seg)); w.p.tryCurrentGame(); if (!w.p.data.previewVisible) { must(tips.length, '没开，也没有提示'); return '不开，提示「' + tips.join() + '」' }
  if (!w.p.data.pvKit.fresh) return '用现有画面'
  await w.until(() => w.ph() === 'play' || w.fell, '出来'); let say = ''
  if (w.fell) say = '退回现有画面（' + w.fell + '）'
  else { let err = ''; try { if (a) give(w, a) } catch (e) { err = e.message } const s = w.shell(); await sleep(60); const now = w.ph(); await sleep(4400); const later = w.ph(), txt = (s.data && s.data.say && (s.data.say.text || s.data.say)) || ''; say = '新题面；交了以后：' + now + ' → 过 13 秒 ' + later + (txt ? '「' + txt + '」' : '') + (err ? '；报错：' + err : ''); if (!w.p.data.previewVisible) { must(w.same(), '内容变了'); return say + '；已回编辑页' } const c = w.shell(); if (c) c.onClose(); await w.until(() => !w.p.data.previewVisible, '退得出去', 3000); must(!err, say) }
  if (w.p.data.previewVisible) w.p.closePreview(); must(w.same(), '改到了填的内容'); return say
})
tail.then(() => { console.log(bad ? '—— ' + bad + ' 条不对' : '—— 全过'); process.exit(bad ? 1 : 0) })
