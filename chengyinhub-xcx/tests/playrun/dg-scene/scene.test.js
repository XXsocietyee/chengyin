'use strict'
// 宠物模式站在场景图上：脚下不全黑，往前走用镜头压近，不再让地往后退。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const XCX = path.join(__dirname, '../../..'), C = path.join(XCX, 'pages/playrun/components'), LOOKS = ['stardust', 'paper', 'survival', 'cyber'], PALS = ['default', 'red', 'yellow', 'blue', 'white']
const { createEnv } = require(path.join(XCX, 'tests/playrun/pet/lib/host.js')), { theme } = require(path.join(C, 'run-ground/themes.js')), RUN = { v: 1, enabled: true, stat: { hp: 4, sta: 6, luck: 2 }, deeds: [], gifts: [], pet: 'peng' }
const leg = (m, o) => ({ play: 'strike', stop: 3, thing: 'clock', part: 'hand', carry: 'card', m, m0: 300, got: true, ...o }), at = (m, o) => ({ leg: leg(m, o), anchor: 1, seed: 5, art: { base: 'x' } })
function open(p) {
  const e = createEnv({ root: XCX }), i = e.make('pages/playrun/components/run-pet-mode/index', { show: true, look: 'survival', pal: 'default', run: RUN, data: at(300), ...p }), said = [], tell = i.self.tell
  i.self.tell = function (m, ...a) { if (/^(road|gaze|to)$/.test(m)) said.push([m, ...a]); return tell.call(this, m, ...a) }
  return { e, i, s: i.self, said, ground: () => i.self.selectComponent('#pet').data, ok: () => assert.deepEqual(e.errors.map(String), []), of: (m) => said.filter((q) => q[0] === m) }
}
test('四套五色：脚下都看得见地和影子，没有一色是全黑的', async () => {
  for (const look of LOOKS) for (const pal of PALS) {
    const x = open({ look, pal }); await x.e.clock.wait(1500); const g = x.ground(), T = theme(look, g.pal, g.mode, g.scene); x.ok()
    assert.equal(g.pic, look !== 'paper', look + ' ' + pal); assert.equal(g.dim, 0.2); assert.notEqual(T.kind, 'space', look + ' ' + pal + ' 又是一片黑'); assert.ok(T.so > 0.2, '没有影子'); assert.ok(!T.float, '飘着')
    const back = x.s.data.vars.match(/^background:([^;]+)/)[1]; assert.equal(back.startsWith('rgb('), look !== 'paper', '图露出来以前的底色')
  }
})
for (const reduced of [false, true]) test('往前走：镜头一点点压近，不退地' + (reduced ? '；减弱动态直接到位' : '；走几步再回来，停下以后一动不动'), async () => {
  const x = open({ reduced }); await x.e.clock.wait(4000); assert.deepEqual(x.of('gaze').map((q) => q[1].dz), [0]); assert.equal(x.of('road').length, 0); let last = 0
  for (const m of [240, 180, 120, 60, 0]) { x.i.props({ data: at(m, { arrived: !m }) }); await x.e.clock.wait(5000); const z = x.of('gaze').at(-1)[1].dz; assert.ok(z > last && z <= 1.2, m + ' 米 ' + z); last = z }
  const all = x.of('gaze').map((q) => q[1].dz); all.reduce((a, b) => { assert.ok(b >= a, '往回退了'); if (!reduced) assert.ok(b - a < 0.05, '跳了 ' + (b - a)); return b }); assert.equal(last, 1.2); assert.equal(x.of('road').length, 0); if (!reduced) assert.ok(x.of('to').some((q) => q[1].near < 0.9), '没走')
  const n = x.of('gaze').length; await x.e.clock.wait(3000); assert.equal(x.of('gaze').length, n); x.ok()
})
test('没有场景图的主题照旧让地往后退；中途换主题两边都接得上', async () => {
  const x = open({ look: 'paper' }); await x.e.clock.wait(3000); x.i.props({ data: at(200) }); await x.e.clock.wait(3000); assert.ok(x.of('road').length > 1); assert.equal(x.of('gaze').length, 0)
  x.i.props({ look: 'cyber' }); await x.e.clock.wait(500); const n = x.of('road').length; x.i.props({ data: at(100) }); await x.e.clock.wait(3000); x.i.props({ data: at(50) }); await x.e.clock.wait(3000); assert.equal(x.of('road').length, n); assert.ok(x.of('gaze').at(-1)[1].dz > 0); x.ok()
})
