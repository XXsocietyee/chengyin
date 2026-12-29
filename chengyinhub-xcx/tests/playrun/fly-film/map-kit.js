'use strict'
// 结局后的路线图拿片子最后一格当底：真的总控、路线图、护照在无头浏览器里走。站画在 camera 写的地方，对不上就走抽象路线
// 分三份文件跑（CI 没有显卡，装一起超过 240 秒）：done 走完收给护照，size 三种屏，其余在 map.test.js
const test = require('node:test'), assert = require('node:assert/strict'), { launch, sample, open, S } = require('./rig.js')
let has = true; try { require('playwright') } catch (e) { has = false }
const MS = 4000
module.exports = (only) => test(`结局路线图（${{ done: '走完收给护照', size: '三种屏' }[only] || '停下来和退路'}）`, { skip: has ? false : '没有 playwright', timeout: 240000 }, async (t) => {
  const b = await launch(); t.after(() => b.close()); const files = await sample(b)
  const walk = async (o = {}, look) => {
    const p = await open(b, { files, ...o }); let r
    try {
      await p.until(() => { const l = window.FLY._flyLayout; return l && (window.FLY.data.pal === 'red' || (l.film && (l.film.map || l.film.end))) }, '清单'); await p.go(300); await p.at(() => window.FLY.last()); await p.go(400)
      await p.until(() => (window.FLY.job() || {}).full, '底备好', 40000); r = await p.at((MS) => { const j = window.FLY.job(); return { credit: j.credit, at: j.full.at(MS), box: j.full.boxes() } }, MS); if (look) await look(p, r)
    } finally { await p.close() }   // 出错那一项也关页
    assert.deepEqual(p.errs, []); return r
  }
  const done = () => [
    t.test('走完照旧收给护照，时长一样，画布、切开的图都还掉', () => walk({}, async (p) => {
      const ms = await p.at(() => window.FLY.job().full.ms); assert.equal(ms, 4620); await p.at(() => window.FLY.take()); await p.go(100); assert.equal(await p.at(() => window.FLY.selectComponent('#stage').selectComponent('#run-map').data.credit), true)
      await p.at(() => { window.JOB = window.FLY.job() }); for (let i = 0; i < 200 && await p.at(() => !!window.FLY.job()); i++) await p.go(60); assert.equal((await p.at(() => window.FLY.state())).scene, 'passport'); assert.ok(await p.at(() => window.JOB.sheets.every((c) => c.width <= 1)), '画布没还')
    })),
  ]
  const size = () => [
    ...[[390, 844], [320, 568], [430, 932]].map(([w, h]) => t.test(`站画在 camera 写的地方，都在屏里：${w}×${h}`, async () => {
      const { credit, at, box } = await walk({ w, h }); assert.equal(credit, true, '没用上真底')
      const last = S.shot(S.FRAMES - 1).stops, H = Math.round(2340 * 0.95), z = Math.max(1, h / (w * H / 1080)), k = w * z   // 图宽铺多少像素
      const d = at.map((q, i) => [q[0] - last[i][0] * k, q[1] - last[i][1] * k * 2340 / 1080]); d.forEach((q) => { assert.ok(Math.hypot(q[0] - d[0][0], q[1] - d[0][1]) < 5, '站和图错开了 ' + d.join(' / ')) })
      assert.ok(d[0][0] <= 0.5 && d[0][0] >= w - k - 0.5, '左右露边'); assert.ok(d[0][1] <= 0.5 && d[0][1] >= h - k * H / 1080 - 0.5, '上下露边'); at.forEach(([x, y]) => assert.ok(x > 12 && x < w - 12 && y > 44 && y < h - 34, `站出屏 ${x},${y}`)); box.forEach((r) => assert.ok(r[0] >= 0 && r[2] <= w && r[1] >= 44 && r[3] <= h))
    })),
  ]
  const rest = () => [
    t.test('停下来小图不压着阿蓬；到站的小图是真的站图，没图那一站写站名', () => walk({}, async (p, r) => {
      const [x, y] = r.at[S.N - 1], pet = [x - 82 * .3, y - 82 * .8, x + 82 * .3, y]; r.box.forEach((q, i) => assert.ok(Math.min(q[2], pet[2]) <= Math.max(q[0], pet[0]) + 1 || Math.min(q[3], pet[3]) <= Math.max(q[1], pet[1]) + 1, `停下来第 ${i + 1} 站的小图压着阿蓬`))
      assert.equal(await p.at(() => window.FLY.job().pics.filter((im) => /\/pic\//.test(im.src) && im.naturalWidth).length), S.N - 1)
    })),
    t.test('没走过的站不亮、不立小图，走过的照旧', async () => { const n = S.nodes().map((q) => ({ ...q, imgUrl: '' })); n[2].done = false
      /* 停下来那一格，每枚小图的地方最暗有多暗：立着的是深色的牌，没立的是纸 */
      let dark; const r = await walk({ nodes: n }, async (p) => { dark = await p.at(() => { const j = window.FLY.job(), g = j.gl, k = g.drawingBufferWidth / 390, px = new Uint8Array(4); j.full.frame(1e6, 0); return j.full.boxes().map((q) => { let m = 255; for (const u of [0.25, 0.4, 0.6, 0.75]) for (const v of [0.2, 0.35, 0.5]) { g.readPixels(Math.round((q[0] + (q[2] - q[0]) * u) * k), Math.round(g.drawingBufferHeight - (q[1] + (q[3] - q[1]) * v) * k), 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); m = Math.min(m, (px[0] + px[1] + px[2]) / 3) } return Math.round(m) }) }) })
      assert.ok(dark.every((v, i) => (i === 2 ? v > 150 : v < 130)), '各站小图 ' + dark); assert.equal(r.credit, true); assert.equal(r.at.length, S.N, '站少了，后面的就挪位了') }),
    t.test('片子的站数和这条线对不上：走抽象路线，照样演', async () => { const r = await walk({ files: { ...files, 'maps/a-camera.json': JSON.stringify(S.camera(S.N - 1)) } }); assert.equal(r.credit, false); assert.equal(r.at.length, S.N) }),
    t.test('不带线那张没下来、配色不对：走抽象路线，照样演', async () => { for (const o of [{ files: { ...files, 'maps/a-map.jpg': 404 } }, { pal: 'red' }]) assert.equal((await walk(o)).credit, false) }),
  ]
  await Promise.all(({ done, size }[only] || rest)())
})
