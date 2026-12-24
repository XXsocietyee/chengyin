'use strict'
// 真的 pages/play：哪些图接了 story-pic、各是哪一种、看过没有、取不到怎么办、底下留多少；没开掷骰的一处不变。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { open, sleep, X } = require('../story-page/kit.js')
const wxml = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), wxss = fs.readFileSync(path.join(X, 'pages/play/index.wxss'), 'utf8'), IMG = (n) => 'https://example.invalid/' + n + '.jpg'
const body = (d) => d.chapters.forEach((c, i) => { c.cover = IMG('cover' + i); c.description = '柜台'; c.blocks.splice(1, 0, { type: 'image', key: 'im' + i, url: IMG('paper' + i), altText: '证据' }, { type: 'gallery', key: 'g' + i, images: [{ url: IMG('g' + i) }] }) })
async function enter(o) { const w = await open(Object.assign({ rolls: [15], look: { style: 'CYBER', palette: 'DEFAULT' }, body }, o)); w.page.loadData(true); await sleep(80); return w }
async function opening(w) {
  await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出'); if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points'); await w.until(() => w.scene === 'story' && w.page.data.chapterParas.length, '正文'); await sleep(60)
}
const pics = (l) => l.filter((x) => x.kind === 'image' || x.kind === 'cover'), say = (w, at, type, more) => w.page.onStoryPic({ currentTarget: { id: '', dataset: { at } }, detail: { type, payload: Object.assign({ id: find(w, at).pic.id }, more) } })
const find = (w, at) => at.split(/[.[\]]+/).filter(Boolean).reduce((o, k) => o[k], w.page.data)

test('当前章：章首图 4:3，正文和图组的图放全，站的配图和章首图一样；重铺、换章、重进都记得看过的', async (t) => {
  const w = await enter(); t.after(() => w.close()); await opening(w)
  let list = pics(w.page.data.chapterParas); assert.equal(list.length, 3); assert.ok(list.every((x) => x.pic && x.pic.src === x.url && !x.pic.seen))
  assert.deepEqual(list.map((x) => [x.kind, !!x.pic.fit]).sort(), [['cover', false], ['image', true], ['image', true]]); assert.equal(new Set(list.map((x) => x.pic.id)).size, 3)
  const i = w.page.data.chapterParas.findIndex((x) => x.url === IMG('paper0')), at = 'chapterParas[' + i + ']'
  say(w, at, 'pic-size', { r: 1.4 }); assert.equal(find(w, at).pic.r, 1.4); say(w, at, 'pic-seen'); assert.equal(find(w, at).pic.seen, true, '这一格拆了再建也不盖')
  w.page._quizSaid = { 9001: { lines: ['好。'], images: [IMG('said')] } }; await w.stop()
  list = w.page.data.chapterParas; const said = list.find((x) => x.url === IMG('said')), paper = list.find((x) => x.url === IMG('paper0')); assert.ok(said.pic && !said.pic.fit); assert.equal(paper.pic.seen, true); assert.equal(paper.pic.r, 1.4, '重铺时框一开始就是对的高')
  const id = said.pic.id; await w.stop(); await w.until(() => { if (w.page.data.chapterPrior.length) return true; w.page._chapterTrailNext && w.page.continueChapterStory(); return false }, '换到第二章', 6000).catch(() => {})
  require(path.join(X, 'pages/play/utils/story-continuous.js')).noteMine(w.page._runSessionScope(), 9001, { t: '伞', echo: {}, said: w.page._quizSaid[9001] }); 
  w.page.setData({ chapter: Object.assign({}, w.page.data.chapter, { id: w.page.data.chapterCards[1].id }) }); w.page._syncPrior(false)
  const old = pics(w.page.data.chapterPrior[0].items); assert.equal(old.length, 3); assert.ok(old.every((x) => x.pic)); assert.equal(old.find((x) => x.url === IMG('paper0')).pic.seen, true, '前几章里还是揭开的'); assert.equal(old.find((x) => x.url === IMG('said')).pic.id, id); assert.ok(!old.find((x) => x.url === IMG('said')).pic.fit)
  const j = w.page.data.chapterPrior[0].items.findIndex((x) => x.url === IMG('g0')), p = `chapterPrior[0].items[${j}]`; let sets = 0; const set = w.page.setData; say(w, p, 'pic-seen'); assert.equal(find(w, p).pic.seen, true)
  w.page.setData = function (d, cb) { if (d.chapterPrior) sets += 1; return set.call(this, d, cb) }; w.page._syncPrior(false); assert.equal(sets, 0, '只是看过了，不整章重传')
})
test('取不到：小图换原图，原图也没有就不占地方；别的图照旧', async (t) => {
  const w = await enter(); t.after(() => w.close()); await opening(w)
  const i = w.page.data.chapterParas.findIndex((x) => x.url === IMG('paper0')), at = 'chapterParas[' + i + ']', n = w.page.data.chapterParas.length
  w.page.setData({ [at + '.pic.src']: IMG('small') }); say(w, at, 'pic-fail'); assert.equal(find(w, at).pic.src, IMG('paper0')); say(w, at, 'pic-fail'); assert.equal(find(w, at).pic.gone, true)
  assert.equal(w.page.data.chapterParas.length, n); w.page.openChapterFull(); await sleep(30); assert.equal(find(w, at).pic.gone, true); assert.equal(pics(w.page.data.chapterParas).filter((x) => x.pic.gone).length, 1)
})
test('没开掷骰：一个字段不多', async (t) => {
  const w = await enter({ topic: 9, dice: false }); t.after(() => w.close()); w.page.startStoryIntro(); await w.until(() => w.page.data.chapterParas.length, '正文'); w.page._syncPrior(false)
  const list = pics(w.page.data.chapterParas); assert.equal(list.length, 3); assert.ok(list.every((x) => !('pic' in x) && !('said' in x))); assert.ok(!('worldShade' in w.page.data)); assert.equal(w.page.data.dice.edge, undefined)
})
test('接线：两处都只在看得见的时候揭；滑动里不缩放；底下按量好的留；压的那层两头也压', () => {
  const nodes = wxml.match(/<story-pic [^>]*>/g); assert.equal(nodes.length, 2)
  nodes.forEach((n) => { assert.match(n, /show="\{\{!chEnter && \(!order \|\| order === 'read'\)\}\}"/); assert.match(n, /off="\{\{!!\(imgOff \|\| item\.far\)\}\}"/) })
  assert.match(wxss, /\.is-pic:not\(\.ch-cin__hide\) \{ opacity: 1 !important; transform: none !important; \}/); assert.match(wxss, /\.st-line\.is-pic \{ filter: none !important; \}/)
  assert.match(wxml, /dice\.edge \? 'height:' \+ \(dice\.edge\.bottom \+ 44\) \+ 'px'/); assert.match(wxml, /id="diceWay" foot="\{\{dice\.edge \? dice\.edge\.bottom \+ 44 : 0\}\}"/)
  assert.match(wxml, /class="pw-shade" style="background-color:\{\{worldShade\}\}"/); assert.match(wxml, /<story-veil [^>]*shade="\{\{worldShade \|\| ''\}\}"/)
  const S = require(path.join(X, 'pages/playrun/components/scene-pic/scene.js')); assert.equal(S.shadeOf('survival', 'white'), null); assert.match(S.tones('paper', 'blue').shade, /^rgba\(238,226,209,0\.32\)$/); assert.equal(S.tones('stardust', 'red').shade, '')
})
test('最后一屏的字不跟着变淡（只在掷骰的主题里）', () => {
  const m = { exports: {} }; new Function('module', 'getDate', fs.readFileSync(path.join(X, 'pages/play/utils/wxs/story-lines.wxs'), 'utf8'))(m, () => new Date())
  const at = (dice, top) => { let o = null; const el = { hasClass: () => false, getBoundingClientRect: () => ({ top: 600, height: 30 }), getState: () => ({}), setStyle: (s) => { if (s.opacity) o = +s.opacity } }, host = { getDataset: () => ({ star: '1', rm: 0, dice }), getBoundingClientRect: () => ({ top: 0, height: 800 }) }
    m.exports.scroll({ instance: host, detail: { scrollTop: top, scrollHeight: 3000 } }, { selectAllComponents: (s) => (s === '.chfull__para' ? [el] : []), callMethod() {}, requestAnimationFrame() {} }); return o }
  assert.ok(at(0, 2200) < 0.7); assert.equal(at(1, 2200), 1); assert.equal(at(1, 1000), at(0, 1000), '还没到底和原来一样')
})
