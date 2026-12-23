'use strict'
// 掷骰的表接进主题详情：真的 fabu 编辑页，站和结局随便挪、加、删、撤销、保存（服务器把章号站号全换新的），看存下去的号指的还是不是原来那一站、那个结局。
// 再验：带章末结语的章存完核对过不过、老主题一个字不变、保存途中又改了东西。只要 #641。
const path = require('node:path'), fs = require('node:fs'), Module = require('node:module'), assert = require('node:assert/strict')
const X = path.join(path.resolve(process.env.ROOT), 'chengyinhub-xcx'), F = path.join(X, 'tests/unit/dice-run-editor.test.js')
// 借它的假云端和开页的办法，不跑它的用例
const src = fs.readFileSync(F, 'utf8').replace("require('node:test')", '{ test() {}, beforeEach(f) { global.__fresh = f } }') + '\nmodule.exports = { open, openSaved, save, serve, detail, rulesOf, RUN, chapters, story, get requests() { return requests }, set requests(v) { requests = v }, get toasts() { return toasts } }'
const m = new Module(F, null); m.filename = F; m.paths = Module._nodeModulePaths(path.dirname(F)); m._compile(src, F); const T = m.exports
const timers = global.setTimeout; const copy = (v) => JSON.parse(JSON.stringify(v))
const PETS = { 2: { thing: 'rail' }, 3: { thing: 'clock' } }
const nodesOf = (p) => [].concat(...p.data.formData.chapters.map((c) => c.nodes || [])), endsOf = (p) => p.data.formData.chapters.filter((c) => c.ending)
const D = require(path.join(X, 'pages/publish/fabu/theme-dice-run.js'))
const diceOf = (p) => JSON.parse(D.rulesForSave(p.data.formData, p._routeGraph, true)).diceRun
/** 号 → 名字 */
function named(p) { const r = diceOf(p), n = nodesOf(p).map((x) => x.name), e = endsOf(p).map((x) => x.name), at = (i) => n[i - 1] || (i > 900 ? '没了' : '越界' + i); return { die: at(r.afterStop), luck: r.luckStops.map(at), safe: r.safeStops.map(at), pets: Object.fromEntries(Object.entries(r.petStops || {}).map(([k, v]) => [at(+k), v.thing])), bad: r.bad.map((b) => [(/^ending(\d+)$/.exec(b.endingId) || [])[1] ? e[RegExp.$1 - 1] || '越界' : '没了', b.lines[0]]) } }
function server(p, body) {   // 章、站全换新号；结局代码按先后重编（后端 withEndingChapters）
  const d = T.serve(body); const ends = body.chapters.map((c, i) => [c, d.chapters[i].id]).filter(([c]) => endsOf(p).some((x) => x.name === c.name)); d.topic.journeyStoryJson = JSON.stringify({ schemaVersion: 1, ending: { endings: ends.map(([c, id], i) => ({ code: 'ending' + (i + 1), title: c.name, chapterId: id, fallback: i === ends.length - 1, when: i === ends.length - 1 ? undefined : [{ op: 'HAS_TAG', value: 'tag.a' }] })) } }); return d
}
function store(p, during) {
  T.requests = []; p.saveServerDraft(); const w = T.requests.find((q) => /v2\/update$/.test(q.url)); if (!w) throw new Error('没送出去 ' + T.toasts.slice(-2)); const body = JSON.parse(w.data); if (during) during()
  w.success({ code: 200, data: { topicId: 77 } }); const back = T.requests.find((q) => /author-saved-detail$/.test(q.url)); back.success({ code: 200, data: server(p, body) }); return body
}
let bad = 0; const run = (name, f) => { if (process.argv[2] && !name.includes(process.argv[2])) return; global.__fresh(); let l, ok = true; try { l = f() } catch (e) { ok = false; bad += 1; l = process.env.V ? e.stack : e.message.split('\n').slice(0, 6).join(' ').slice(0, 500) } console.log((ok ? '好　' : '坏　') + name + '\n      ' + (l || '')) }
const page = () => T.openSaved(copy(T.RUN)), ch = (p) => p.data.formData.chapters
function take(p, ci, ni) { const c = ch(p)[ci], n = c.nodes.splice(ni, 1)[0], i = c.blocks.findIndex((b) => b.type === 'node' && b.nodeKey === n._localId), g = c.blocks.splice(i, 1); while (c.blocks[i] && c.blocks[i].type !== 'node') g.push(...c.blocks.splice(i, 1)); return { n, g } }
function drop(p, ci, ni, x) { const c = ch(p)[ci], at = c.nodes[ni], i = at ? c.blocks.findIndex((b) => b.type === 'node' && b.nodeKey === at._localId) : c.blocks.length; c.nodes.splice(ni, 0, x.n); c.blocks.splice(i, 0, ...x.g) }

run('随便挪、加、删、撤销、保存 400 轮：号始终指着原来那一站、那个结局', () => {
  let seed = 11; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 12) % n }; let saves = 0, ops = 0
  for (let round = 0; round < 400; round += 1) {
    global.__fresh(); const p = page(), want = named(p), log = [], undo = []; let lost = new Set(), extra = 0
    const seen = () => { p.openTopicDetail(); }
    for (let s = 0; s < 7; s += 1) {
      const k = rnd(8), c = rnd(2), len = ch(p)[c].nodes.length; ops += 1
      if (k < 2 && len) { const x = take(p, c, rnd(len)), to = rnd(2); drop(p, to, rnd(ch(p)[to].nodes.length + 1), x); log.push('挪 ' + x.n.name) } else if (k === 2 && len > 1) { const at = rnd(len), x = take(p, c, at); undo.push(['站', c, at, x]); log.push('删 ' + x.n.name) } else if (k === 3 && undo.length) { const u = undo.pop(); if (u[0] === '站') drop(p, u[1], Math.min(u[2], ch(p)[u[1]].nodes.length), u[3]); else ch(p).splice(u[1], 0, u[2]); log.push('撤销 ' + (u[3] ? u[3].n.name : u[2].name)) } else if (k === 4) { const id = 'zz' + round + (extra += 1); drop(p, c, rnd(len + 1), { n: { _localId: id, clientNodeKey: id, name: '新站' + extra, address: '街角', nodeTime: 20 }, g: [{ type: 'node', key: 'b' + id, nodeKey: id }] }); log.push('加站') } else if (k === 5) { const e = ch(p).splice(ch(p).length - 1, 1)[0]; ch(p).splice(2, 0, e); log.push('结局换先后') } else if (k === 6 && endsOf(p).length > 1) { const i = ch(p).findIndex((x) => x.ending), e = ch(p).splice(i, 1)[0]; undo.push(['章', i, e]); log.push('删结局 ' + e.name) } else if (k === 7) { undo.length = 0; if (!p._buildSubmitPayload({ draft: true, quiet: true })) { log.push('存不了'); continue } try { store(p) } catch (e) { throw new Error(log.join('、') + '：' + e.message) } if (p.data.themeSaveState !== 'saved') throw new Error(log.join('、') + '、保存没过：' + p.data.submitError); saves += 1; log.push('保存') }
      if (rnd(2)) seen(); const now = named(p), alive = new Set(nodesOf(p).map((x) => x.name)), eAlive = new Set(endsOf(p).map((x) => x.name)), keep = (n) => (alive.has(n) ? n : '没了')
      const w = { die: keep(want.die), luck: want.luck.map(keep).sort(), safe: want.safe.map(keep).sort(), pets: Object.fromEntries(Object.entries(want.pets).filter(([n]) => alive.has(n))), bad: want.bad.map(([n, l]) => [eAlive.has(n) ? n : '没了', l]) }
      assert.deepEqual({ ...now, luck: now.luck.sort(), safe: now.safe.sort() }, w, '第 ' + round + ' 轮：' + log.join('、'))
    }
  }
  return ops + ' 步，中间保存 ' + saves + ' 次'
})
run('删掉放骰子的那一站 → 存了一次（自动保存两秒就会存）→ 再撤销', () => {
  const p = page(); p._pushUndo(); const x = take(p, 0, 1); p.openTopicDetail(); store(p); assert.equal(p.data.themeSaveState, 'saved', p.data.submitError); const mid = named(p).die; p.undo(); p.openTopicDetail(); const end = named(p); assert.equal(end.die, '码头', '撤销以后骰子指着 ' + end.die); return '存完：' + mid + '；撤销后：' + end.die
})
run('站删掉、存过、退出重进：表里标出来，不指到别的站，发布拦下', () => { const p = page(); take(p, 0, 1); p.openTopicDetail(); const body = store(p); const q = T.open(body.journeyRules); q.openTopicDetail(); assert.equal(JSON.parse(body.journeyRules).diceRun.afterStop, 999); assert.equal(q.data.diceRun.afterStop, 999); return '存的是 999' })
for (const cap of [true, false]) run('章末' + (cap ? '有' : '没有') + '结语的章，存完核对' + (cap ? '（主线上就有的毛病，没有掷骰也一样）' : ''), () => {
  const out = []; for (const dice of [true, false]) { global.__fresh(); const p = T.open(T.rulesOf(dice ? T.RUN : null)); Object.assign(p.data, { editIsDraft: true, editLoaded: true }); Object.assign(p.data.formData, { imgUrl: 'media-asset:1', configVersion: 5 }); if (!cap) ch(p).forEach((c) => { c._capEnd = '' }); T.requests = []; p.saveServerDraft(); const w = T.requests.find((q) => /v2\/update$/.test(q.url)), body = JSON.parse(w.data); w.success({ code: 200, data: { topicId: 77 } }); const d = (() => { const r = JSON.parse(body.journeyRules || '{}'); if (r.diceRun) return server(p, body); body.journeyRules = JSON.stringify(Object.assign(r, { diceRun: {} })); const z = server(p, body); delete r.diceRun; z.topic.journeyRulesJson = JSON.stringify(r); return z })(); T.requests.find((q) => /author-saved-detail$/.test(q.url)).success({ code: 200, data: d }); out.push((dice ? '掷骰' : '没掷骰') + '：' + p.data.themeSaveState + (p.data.submitError ? '「' + p.data.submitError + '」' : '')) }
  if (cap) assert.ok(out.every((x) => /saved/.test(x)), out.join('；')); return out.join('；')
})
run('老主题：打开主题详情再存，规则和没打开一样，一个字不变', () => { const raw = T.rulesOf(null, { checkEnabled: true, note: ' 空 格 ' }), a = T.open(raw), b = T.open(raw); b.openTopicDetail(); b.closeTopicDetail(); const A = a._buildSubmitPayload({ draft: true }), B = b._buildSubmitPayload({ draft: true }); assert.equal(JSON.stringify(A), JSON.stringify(B)); assert.equal(B.journeyRules, a.data.formData.journeyRules); assert.ok(!('diceRefs' in b.data.formData) || !b.data.formData.diceRefs); return '整份要存的内容一样' })
const edits = { '改了掷骰的门槛': (p) => p.onDiceRunChange({ detail: { value: Object.assign({}, p.data.diceRun || T.RUN, { startNeed: 14 }) } }), '挪了一站': (p) => { drop(p, 1, 0, take(p, 0, 0)) }, '把支线写到一半': (p) => p.onDiceRunChange({ detail: { value: Object.assign({}, p.data.diceRun || T.RUN, { side: { title: '新名字', lines: [] } }) } }), '改了主题名': (p) => p.setData({ 'formData.name': '又改了' }) }
for (const [name, f] of Object.entries(edits)) run('正在保存时' + name + '：不丢，下一次存上去', () => {
  const p = page(); p.openTopicDetail(); let want; store(p, () => { f(p); want = JSON.stringify([named(p), p.data.formData.name, JSON.parse(p.data.formData.journeyRules).diceRun.side, JSON.parse(p.data.formData.journeyRules).diceRun.startNeed]) })
  const now = () => JSON.stringify([named(p), p.data.formData.name, JSON.parse(p.data.formData.journeyRules).diceRun.side, JSON.parse(p.data.formData.journeyRules).diceRun.startNeed]); assert.equal(now(), want, '存完丢了'); const st = p.data.themeSaveState; store(p); assert.equal(now(), want, '第二次存完丢了'); assert.equal(p.data.themeSaveState, 'saved', p.data.submitError); return '第一次存完：' + st + '，第二次：saved' })
for (const first of ['自动', '手动']) run(first + '保存在路上，改了一处，另一种保存又来：不丢，也不说假的「已存」', () => {
  const p = page(); p.openTopicDetail(); Object.assign(p, { _cloudAutosaveEnabled: true, _draftAutosaveReady: true, _hidden: false }); T.requests = []; const auto = { automatic: true }
  p.saveServerDraft(first === '自动' ? auto : undefined); const n = () => T.requests.filter((q) => /v2\/update$/.test(q.url)); assert.equal(n().length, 1, '第一份没送出去'); edits['改了掷骰的门槛'](p); p.saveServerDraft(first === '自动' ? undefined : auto); assert.equal(n().length, 1, '同时发了 ' + n().length + ' 份')
  const body = JSON.parse(n()[0].data); assert.equal(JSON.parse(body.journeyRules).diceRun.startNeed, 11); n()[0].success({ code: 200, data: { topicId: 77 } }); T.requests.find((q) => /author-saved-detail$/.test(q.url)).success({ code: 200, data: server(p, body) })
  assert.equal(diceOf(p).startNeed, 14, '改的丢了'); assert.notEqual(p.data.themeSaveState, 'saved', '云端还是旧的，却写着已存'); const st = p.data.themeSaveState, q = p._cloudAutosaveQueued; p._cancelCloudDraftAutosave(); store(p); assert.equal(p.data.themeSaveState, 'saved', p.data.submitError); assert.equal(diceOf(p).startNeed, 14); return '第一份回来：' + st + '，排着下一次自动保存 ' + q + '；再存：saved' })
console.log(bad ? '—— ' + bad + ' 条不对' : '—— 全过'); process.exit(bad ? 1 : 0)
