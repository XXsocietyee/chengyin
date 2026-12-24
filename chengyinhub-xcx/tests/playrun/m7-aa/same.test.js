'use strict'
// 没开掷骰的四套主题、圣诞颂歌：一处不变。
// ① 同一串操作（进故事、刚滑停点图、滑、点一下、走三站、翻回前一章、按返回、重进），每一步的页面数据、请求、滚动、念到哪和原分支上录的逐字一样；② 页面 wxml 改过的几行，掷骰关着时算出来的东西和原来一样。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { walk, CASES, sum } = require('./trace.js'), { fetched, X } = require('./kit.js'), BASE = require('./trace.base.json')

for (const k of Object.keys(CASES)) test(k + '：每一步都和原来一样，不取掷骰的分包', async () => { const n = fetched.length, got = await walk(CASES[k]); if (!CASES[k].reduced) assert.ok(got.some((x) => x.data.heroBox.show) && got.some((x) => x.data.chapterPrior.length) && got.some((x) => x.data.chapterParas.some((p) => p.chars)), '这一串没走到该走的地方'); assert.deepEqual(sum(got), BASE[k]); assert.equal(fetched.length, n) })

test('wxml：加的东西每一处都由掷骰开关管着，关着就是空的', () => {
  const L = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8').split('\n'), off = { dice: { on: false }, reducedMotion: false, item: { chars: [1], voiceKey: 'a', k: 0 }, c: { id: 1 }, narrKey: 'a' }, val = (e) => new Function('d', 'with(d){return (' + e + ')}')(off)
  const ADD = { 173: ["dice.fold === 'in'", "dice.fold && !reducedMotion ? ';transition:opacity .22s' : ''"], 251: ["dice.fold && !reducedMotion ? 'transition:opacity .3s;' : ''"], 254: ['dice.past && dice.past.c === c.id && dice.past.k === item.k'], 258: ["dice.on && item.chars && narrKey && item.voiceKey === narrKey ? ' is-readch' : ''"], 2110: ["dice.fold === 'in' ? ';visibility:hidden' : ''"] }
  Object.entries(ADD).forEach(([n, list]) => list.forEach((e) => { assert.ok(L[n - 1].includes(e), n + ' 行没有 ' + e); assert.ok(!val(e), n + ' 行关着也有东西') }))
  assert.equal(L[253].split('dice.past').length - 1, 10, '254 行多了没管着的'); assert.match(L[360], /wx:if="\{\{dice\.side && dice\.side\.at === index\}\}"[^>]*><story-side id="diceSide"/)
})
