'use strict'
// 真机第 97、98 条是没开掷骰的城市线：长选项描到一半停手不能整句退回；答完那句话一行一块，不靠 white-space。
const test = require('node:test'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'), C = path.join(X, 'pages/playrun/components')
const { kinds } = require('../q-edge/starts.js')
const K = kinds(), LONG = ['把门留着，等她自己推开再开灯', '先敲三下门，报上你自己的名字', '什么也不说，把那张字条塞进去']

test('没开掷骰：长选项描到七成停手 5 秒，还在原处', () => {
  const s = K.story('cyber', 390, false, LONG), r = s.m.z.m.o[0]
  s.m.down([r.lines[0].x, r.y + r.lh / 2])
  for (let x = r.lines[0].x; x < r.lines[0].x + r.lines[0].w * 0.7; x += 4) { s.m.move([x, r.y + r.lh / 2]); s.c.go(1 / 60) }
  s.m.up(); const at = r.s; A.ok(at > r.s0 + 40, '没描上'); s.c.go(5); A.ok(Math.abs(r.s - at) < 0.5, `退了 ${at} → ${r.s}`); A.deepEqual(s.got, [])
})
test('没开掷骰：题面、正文、回话都一行一块，不直接铺整段', () => {
  for (const f of ['q-shell', 'q-story']) {
    const x = fs.readFileSync(path.join(C, f, 'index.wxml'), 'utf8')
    for (const v of ['stem.q', 'q.body', 'st.msg', 'step.q', 'step.prev', 'hint', 'item.t']) A.ok(!new RegExp('wx:else>\\{\\{' + v.replace('.', '\\.') + '\\}\\}').test(x), f + ' ' + v)
    A.ok(x.includes('ln.rows('), f)
  }
})
