'use strict'
// 一行一块、长选项停手不退、起笔离屏边远一点，只在开了掷骰的主题里；没开的照原样。
const test = require('node:test'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const C = path.join(__dirname, '../../../pages/playrun/components')
const { kinds, LOOKS } = require('../q-edge/starts.js')
const K = kinds(), LONG = ['把门留着，等她自己推开再开灯', '先敲三下门，报上你自己的名字', '什么也不说，把那张字条塞进去']
function part(dice) {
  const s = K.story('cyber', 390, dice, LONG), r = s.m.z.m.o[0], l = r.lines[0], y = r.y + r.lh / 2
  s.m.down([l.x, y]); for (let x = l.x; x < l.x + l.w * 0.7; x += 4) { s.m.move([x, y]); s.c.go(1 / 60) }
  s.m.up(); const at = r.s; A.ok(at > r.s0 + 40, '没描上'); s.c.go(5); A.deepEqual(s.got, []); return [r.s, at, r.s0]
}
test('长选项描到一半停手：没开掷骰的退回去，开了的停在原处', () => {
  const [s, , s0] = part(false); A.ok(Math.abs(s - s0) < 1, `没退 ${s}`)
  const [d, at] = part(true); A.ok(Math.abs(d - at) < 0.5, `退了 ${at} → ${d}`)
})
test('没开掷骰：四套剧情题起笔还在 28', () => { for (const look of LOOKS) A.equal(K.story(look, 390, false).left, 28) })
test('一行一块都关在开了掷骰里，没开的直接铺整段', () => {
  for (const f of ['q-shell', 'q-story']) {
    const x = fs.readFileSync(path.join(C, f, 'index.wxml'), 'utf8'), n = x.split('ln.rows(').length - 1
    A.ok(n > 4, f); A.equal((x.match(/<block wx:if="\{\{dice\}\}"><view wx:for="\{\{ln\.rows\(/g) || []).length, n, f)
    A.equal((x.match(/<\/block><block wx:else>\{\{/g) || []).length, n, f)
  }
})
