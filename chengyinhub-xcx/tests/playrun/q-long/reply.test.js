'use strict'
// 第 98 条：手动断开的话不靠 white-space。Skyline 只有 normal、nowrap，写 pre-wrap 靠 \n：真机上整句不折、冲出右边，\n 画成一个空格。量宽的在 look.js（浏览器）。
// 第 99 条：普通和掷骰都由宠物回应，题面保留作者回话，不重复宠物的话。
const test = require('node:test'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, KINDS } = require('../m7-q/kit.js'), C = path.join(__dirname, '../../../pages/playrun/components'), read = (f) => fs.readFileSync(path.join(C, f), 'utf8')

test('断行：一行一块，块里没有换行符，拼回来一个字不多', () => {
  const m = { exports: {} }; new Function('module', read('q-shell/ln.wxs'))(m); const { tail } = require(path.join(C, 'q-shell/layout.js'))
  for (const w of [280, 334, 374]) for (const t of ['灯亮了，他在最后一页上盖了章，然后把门锁好。', '他说：“第 17 封信，寄到 1998 年。”她没有回答——只是笑。', '「等一等。」他把 3 枚硬币排成一行……又收了回去。']) for (let n = 8; n <= t.length; n += 1) {
    const s = t.slice(0, n), rows = m.exports.rows(tail(s, w, 16.5)).map((r) => r.t); A.equal(rows.join(''), s); A.ok(rows.every((l) => l && !/\n/.test(l)))
  }
  A.deepEqual(m.exports.rows(undefined), [{ k: 0, t: '' }])
  A.deepEqual(m.exports.rows('好\n好').map((r) => r.k), [0, 1])   // 两行字一样，key 也不撞
})
test('开了掷骰的，题面、那句话、回复、普通文字的剧情都一行一块，自己写明能折', () => {
  for (const [f, cls, n] of [['q-shell', 'qs__row', 6], ['q-story', 'qst__r', 7]]) {
    const x = read(f + '/index.wxml'), css = read(f + '/index.wxss'); A.equal(x.split('class="' + cls + '"').length - 1, n); A.match(css, new RegExp('\\.' + cls + ' ?\\{[^}]*white-space: ?normal'))
    if (f === 'q-story') A.deepEqual([...x.matchAll(/ln\.rows\(([^)]+)\)/g)].map(m => m[1]), ['step.prev', 'step.q', 'item.t', 'hint', 'item.t', 'item.text', 'item.text'])
    A.ok(x.includes('<wxs module="ln"')); for (const v of ['stem.q', 'q.body', 'st.msg', 'step.q', 'hint']) x.split('>{{' + v + '}}').slice(0, -1).forEach((l) => A.match(l, /<block wx:else$/, v))
  }
})

for (const kind of Object.keys(KINDS)) for (const dice of [false, true]) test(kind === 'story' ? `story，${dice ? '开了' : '没开'}掷骰：行内续写，不报对错` : `${kind}，${dice ? '开了' : '没开'}掷骰：宠物回应，题面不重复说话`, async (t) => {
  const w = await open({ kinds: [kind], dice, rolls: dice ? [15] : null, mute: true }); t.after(() => w.close()); if (dice) await w.opening(); else await w.enter()
  await w.start(1)
  if (kind === 'story') {
    A.equal(w.kit.quiz, 'told'); A.equal(w.shell, null); A.equal(w.page.data.dice.on, dice)
    await w.give(kind, false); A.equal(w.kit.told.prev.length, 1); A.deepEqual(w.verdicts, [])
    return
  }
  await w.until(() => w.shell.data.kind, '题出来')
  const shell = w.shell, pet = () => shell.selectComponent('.qs__pet')
  A.equal(shell.data.pets, true)
  A.equal(pet().data.plain, !dice)
  const cues = [], dispatch = shell._do
  shell._do = function (x) {
    if (x.t === 'pet' && x.m === 'bad') cues.push(x)
    return dispatch.call(this, x)
  }
  const said = []; const v = () => w.shell._m.view(), set = w.shell.setData; w.shell.setData = function (p, cb) { const r = set.call(this, p, cb); const s = w.shell.data; if (s.st.msg) said.push(s.st.msg); if (s.receipt && s.receipt.text) said.push(s.receipt.text); return r }
  await w.give(kind, false); await w.until(() => v().ph === 'play', '又能动'); A.equal(w.shell.data.pets, true)
  A.ok(pet().live)
  A.ok(cues.length, '答错没有通知宠物')
  const { petOf } = require(path.join(C, 'q-shell/kinds.js')), own = petOf(kind).bad
  A.ok(!said.some((s) => own.includes(s)), '题面替宠物说了')
})
test('圆形句号、证据表也有一句；作者写了就用作者的；次数用完那一下不替它说；开了掷骰的不说', () => {
  const { Machine } = require(path.join(C, 'q-shell/machine.js'))
  for (const [look, kind, extra] of [['paper', 'choice', {}], ['survival', 'choice-dot', {}]]) for (const [petOff, text, terminal, want] of [[true, '', false, '它装得真像。'], [true, '再看看窗外。', false, '再看看窗外。'], [true, '', true, null], [false, '', false, '']]) {
    const kit = Object.assign({ type: 'qa', mode: 'pick', sessionId: '1', version: 1, title: '哪一样？', options: [{ id: 'a', t: '灯' }, { id: 'b', t: '伞' }], attempts: 0 }, extra), m = Machine(); m.open({ kit, look, petOff, noEntry: true }, 0); m.answer({ index: 0 }, 10); m.update({ kit: Object.assign({}, kit, { attempts: 1, version: 2, feedback: text, lastOptionId: 'a', terminal, finished: terminal }) }, 50)
    A.ok(m.view().receipt.seq === 1); if (want !== null) A.equal(m.view().receipt.text, want, kind + petOff); else A.ok(!m.view().receipt.text.includes('装得'))
  }
  A.ok(require(path.join(C, 'q-shell/kinds.js')).petOf('table').bad.some((s) => !s.includes('我')))
})
test('没开掷骰，作者写了回话：只说作者那句', async (t) => {
  const w = await open({ r5: true, mute: true }); t.after(() => w.close()); await w.enter(); await w.start(1); w.answer(KINDS.choice.wrong); await w.until(() => w.shell._m.view().msg, '说话'); A.equal(w.shell._m.view().msg, '不是这一张。'); A.equal(w.shell.data.receipt.text, '不是这一张。')
})

test('L4-087 剧情回复长到能滚：整块算挡着，找不到空处就不出宠物，不压字', () => {
  const L = require(path.join(C, 'q-shell/layout.js'))
  for (const [w, h] of [[320, 568], [390, 844]]) {
    const f = { w, h, side: 24, goTop: h - 100 }, top = 200, box = [0, w, top, f.goTop - 20], pic = [24, w - 24, 90, 180]
    A.equal(L.stand(f, box[3], true, [box, pic]).low, true, w + '')
    const t = L.stand(f, 260, true, [[0, w, top, 260]]), feet = h - t.bottom; A.equal(t.low, false); A.ok(feet - 112 * t.by >= 260 || feet - 4 <= top, '压着字 ' + JSON.stringify(t))
  }
  A.match(read('q-shell/index.js'), /more \|\| !ps && paras \? \[\[0, f\.w, r\.textTop, r\.textTop \+ max\]\]/)
})
