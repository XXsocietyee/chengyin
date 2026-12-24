'use strict'
// 背包「线索」页后半：念头、人物、代价。真组件、真 wxml；接线照 wire.js（HOOK.md 里同一份）。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const rig = require('../m7-f/rig.js'), { tree } = require('../m7-f/wxml-tree.js'), S = require('./story.js'), { bagWxml, TAG } = require('./wire.js')
const DIR = 'pages/playrun/components/panel-items/book', read = (f) => fs.readFileSync(rig.at(f), 'utf8'), LOOKS = ['stardust', 'paper', 'survival', 'cyber']
const cls = (l, p) => `look--${l} look-palette--${p || 'default'} look-dice`
const put = (book, lookClass) => rig.mount(DIR + '/index.js', { book, lookClass: lookClass || cls('stardust') })
const text = (c) => JSON.stringify(c.tree()), at = (s, ...w) => w.map((x) => s.indexOf(x))
const { pics } = require(rig.at(DIR + '/pics.js')), { groups } = require(rig.at(DIR + '/model.js'))

test('不给 book、给空的：什么都不画，也没有外壳', () => {
  for (const b of [undefined, null, {}, { thoughts: [], relations: [], costs: [] }, { thoughts: null }]) { const c = put(b); assert.equal(c.data.pic, null); assert.doesNotMatch(text(c), /cb|念头|人物|代价/) }
  assert.doesNotMatch(text(put({ costs: [{ label: ' ' }, null, {}] })), /代价/)
})
test('三组按念头、人物、代价排；空的整组不出，标题也不出', () => {
  const s = text(put(S.all)), i = at(s, '"念头"', '"人物"', '"代价"'); assert.ok(i[0] > 0 && i[0] < i[1] && i[1] < i[2], String(i))
  for (const [k, on] of [['thoughts', '念头'], ['relations', '人物'], ['costs', '代价']]) { const one = text(put({ [k]: S.all[k] })); for (const t of ['念头', '人物', '代价']) assert.equal(one.includes(`"${t}"`), t === on, k + t) }
})
test('没想通的不剧透：画面和组件数据里都没有那句话；想通的是全文加 +1', () => {
  const [a, b] = S.T, c = put({ thoughts: [a, { ...b, desc: '剧透的那一句' }] })
  assert.doesNotMatch(text(c) + JSON.stringify(c.data.thoughts), /剧透/); assert.ok(text(c).includes(a.desc)); assert.equal(text(c).split('"+1"').length, 2)
  assert.doesNotMatch(text(put({ thoughts: [b] })), /\+1/); assert.equal(groups({ thoughts: [{ name: 'x', desc: 'y', done: 'false' }] }).thoughts[0].done, false)
})
test('不写步数、百分比、分数、接口里的键名，没有拉丁字母', () => {
  const seen = []; const walk = (t) => { if (typeof t === 'string') seen.push(t); else if (Array.isArray(t)) (typeof t[0] === 'string' ? t.slice(2) : t).forEach(walk) }
  const c = put({ ...S.all, relations: S.R.map((r) => ({ ...r, value: 7, key: 'relation.a' })) }); walk(c.tree()); const s = seen.join('|')
  assert.ok(seen.length > 8, s); assert.doesNotMatch(s.replace('+1', ''), /[0-9%a-z]/i)
})
test('三种态度：图形两两不同，去掉颜色还是不同；认不出的当中立', () => {
  const p = pics('stardust', 'default'), line = ['ally', 'neutral', 'guarded'].map((k) => p[k].l); assert.equal(new Set(line).size, 3); assert.notEqual(p.open.b, p.shut.b); assert.notEqual(p.open.l, p.shut.l)
  const s = text(put({ relations: S.R })); ['信任', '中立', '戒备'].forEach((w) => assert.ok(s.includes(`"${w}"`), w)); assert.equal(groups({ relations: [{ name: '谁', state: 'x' }] }).people[0].mood, '中立')
})
test('转一手变成 {0:…} 的数组也认', () => { assert.deepEqual(groups({ thoughts: { ...S.T }, relations: { ...S.R }, costs: { ...S.C } }), groups(S.all)) })
test('四套外观各有各的材质和纸条；背包单独换过外观的认背包那套', () => {
  assert.equal(new Set(LOOKS.map((l) => pics(l, 'default').open.b)).size, 4); const css = read(DIR + '/index.wxss'), slip = LOOKS.filter((l) => l !== 'paper').map((l) => new RegExp(`\\.cb--${l} \\.cb-slip \\{ background: (#\\w+)`).exec(css)[1]); assert.equal(new Set(slip).size, 3)
  assert.equal(put(S.all, cls('cyber') + ' look-bag--paper').data.look, 'paper'); LOOKS.forEach((l) => assert.equal(put(S.all, cls(l)).data.look, l))
  assert.equal(put(S.all, cls('paper', 'yellow')).data.light, true); assert.equal(put(S.all, cls('paper')).data.light, false)
})
test('来了新的一条就多一张，没有另外的提醒；收走了就空', () => {
  const c = put({ thoughts: [S.T[1]] }); c.setData({ book: { thoughts: S.T } }); assert.equal(c.data.thoughts.length, 2); c.setData({ book: null }); assert.equal(c.data.pic, null); assert.deepEqual(c.events, [])
})
test('没有动画、不能点、不发请求；字不截、不定高，长了跟着背包那张卡滑', () => {
  const css = read(DIR + '/index.wxss'), js = ['index', 'model', 'pics'].map((f) => read(`${DIR}/${f}.js`)).join(''), wxml = read(DIR + '/index.wxml')
  assert.doesNotMatch(css, /animation|transition|ellipsis|nowrap|line-clamp|overflow:\s*hidden|clip-path|fixed/); assert.doesNotMatch(wxml, /bind|catch|max-lines/); assert.doesNotMatch(js, /\bwx\.|setTimeout|request/)
  const rules = (n) => [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => m[1].split(',').some((x) => x.trim().endsWith('.cb-' + n))).map((m) => m[2]).join(';')
  for (const n of ['n', 'd', 's']) assert.match(rules(n), /overflow-wrap: anywhere/, n)
  for (const n of ['card', 'c', 'slip', 'n', 'd', 's']) { assert.ok(rules(n), n); assert.doesNotMatch(rules(n), /(^|[; ])height:/, n) }
  assert.match(read('components/proto-pop/sheet/index.wxml'), /<scroll-view class="sh__b" scroll-y[\s\S]*<slot/)
})
test('接好以后：现有线索在前；没有 clueBook 时这一页和现在一字不差', () => {
  const src = read('pages/play/theme-backpack.wxml'), next = bagWxml(src); assert.ok(next.indexOf(TAG) > next.indexOf('class="pb-clues"') && next.indexOf(TAG) < next.indexOf('slot="tasks"'))
  const file = path.join(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cb-')), 'bag.wxml'); fs.writeFileSync(file, next.replace(/<include src="(theme-[^"]+)" \/>/g, (_, f) => `<include src="${path.relative(path.dirname(file), rig.at('pages/play/' + f))}" />`))
  const p = rig.page({ bagRunOn: true, themeBackpackTab: 'clues', clueBook: null }); assert.deepEqual(tree(file, p.data), rig.bagTree(p)); assert.match(JSON.stringify(rig.bagTree(p)), /还没有/)
  p.data.clueBook = S.all; const s = JSON.stringify(tree(file, p.data)); assert.match(s, /clue-book/); assert.doesNotMatch(s, /pb-cl-empty/)
})
test('panel-items 用的是 story-voice 那一份：线索小字带得上 tag', () => {
  const { clueRows } = require(rig.at('pages/playrun/components/panel-items/index.js')), { run } = require('../m7-f/story.js')
  assert.equal(clueRows(run('走故事'), [], [{ id: 'a', name: '念头', content: '一句话', tag: '想通了' }])[0].d, '念头 · 想通了')
})
