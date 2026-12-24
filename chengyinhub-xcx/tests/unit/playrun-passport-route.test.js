'use strict'
// 护照里路线卡那一面：每一站（圆心加半径）整个在看得见的框里，不进淡出的边，不压在中缝上
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs')
const X = path.join(__dirname, '../..'), D = path.join(X, 'subpackagePass/run-passport'), Kit = require(path.join(D, 'kit.js')), FIT = require(path.join(D, 'sum-fit.js')), LAY = require(path.join(D, 'sum-lay.js')), { place } = require(path.join(X, 'pages/playkit/utils/route-still.js'))
const src = fs.readFileSync(path.join(D, 'lib/card.js'), 'utf8'), CARD = new Function('return ' + /const CARD = (\{.*?\} \})/.exec(src)[1])(), PIN = +/const PIN = (\d+)/.exec(src)[1]
const SIZES = [[390, 844], [320, 568], [375, 667], [430, 932]], STOPS = [1, 2, 3, 5, 8, 12, 20, 30], SAID = ['', '伞还了回去，雨也停了。', '你把它还给了那个一直在等的人。门关上以后，灯还亮着，桌上多了一张没有署名的车票，日期写的是明天。'], TITLE = '旧城区第三失物招领处分部'
const count = (s) => [...s].length
/** 真的画法给的站，挂在一张同样大小的图上 */
const image = (n) => ({ width: CARD.w * 3, height: CARD.h * 3, spots: place(n, CARD.w, CARD.h, CARD.pad).at.map((p) => ({ x: p.x / CARD.w, y: p.y / CARD.h, r: PIN / CARD.w })) })
const set = (s, w, h, most, rows) => { let best = { f: 0, L: [s], h: 0 }; for (let r = 1; r <= rows; r += 1) { const n = Math.ceil(count(s) / r), f = Math.min(most, w / n, h / r / 1.3); if (f > best.f + .3) best = { f, L: Array.from({ length: r }, (_, i) => [...s].slice(i * n, i * n + n).join('')), h: f * 1.3 * r }; } return best }
const tell = (W) => (s, w, h, hi) => { let f = hi; for (; f > W * LAY.LEAST; f *= .95) if (Math.ceil(count(s) * f / w) * f * 1.4 <= h) break; return { h: Math.ceil(count(s) * f / w) * f * 1.4 } }
// 各套淡出的边、刻线占多宽，从各自的画法里抄
const LOOKS = {
  城市: (im, said, Z) => ({ pic: FIT.lay({ image: im, said, title: TITLE }, Z, set, { side: Z.W * .012, top: Z.W * .012, bottom: Z.W * (.0105 * 4 + .012) }).pic, rim: { side: 0, top: 0, bottom: Z.W * .0105 * 4 } }),
  纸本: (im, said, Z) => { const { pic } = FIT.lay({ image: im, said, title: TITLE }, Z, set, { side: Z.W * .004, top: Z.W * .004, bottom: Z.W * .004, rim: .03 }); return { pic, rim: { side: pic.w * .03, top: pic.h * .03, bottom: pic.h * .03 } } },
  末世星尘: (im, said, Z) => ({ pic: LAY.card(im, { said, title: TITLE }, Z.W, Z.H * 2, tell(Z.W)).pic, rim: { side: 0, top: 0, bottom: 0 } }),
}
for (const [name, lay] of Object.entries(LOOKS)) test(`${name}：1 到 30 站、话长话短、四种屏，没有一站被切、被淡掉、压在中缝上`, () => {
  for (const size of SIZES) for (const n of STOPS) for (const said of SAID) {
    const Z = Kit.measure(...size), im = image(n), who = `${size} ${n} 站 话 ${count(said)}`, { pic: p, rim } = lay(im, said, Z), kx = p.w / p.from.w, ky = p.h / p.from.h
    assert.ok(Math.abs(kx - ky) < kx * .01, who + ' 图被拉变形'); assert.ok(p.x >= -.01 && p.y >= -.01 && p.x + p.w <= Z.W + .01 && p.y + p.h <= 2 * Z.H, who + ' 图出了页'); assert.ok(p.w > Z.W * .5, `${who} 缩得太小 ${(p.w / Z.W).toFixed(2)}`)
    im.spots.forEach((q, i) => {
      const x = p.x + (q.x * im.width - p.from.x) * kx, y = p.y + (q.y * im.height - p.from.y) * ky, r = q.r * im.width * kx, at = `${who} 第 ${i + 1} 站`
      assert.ok(x - r >= p.x + rim.side - .5 && x + r <= p.x + p.w - rim.side + .5, at + ' 左右'); assert.ok(y - r >= p.y + rim.top - .5, at + ' 上边'); assert.ok(y + r <= p.y + p.h - rim.bottom + .5, at + ' 下边'); assert.ok(Math.abs(y - Z.H) >= r, at + ' 压在中缝上')
    })
  }
})
test('淡出的那一圈、刻线几道，和上面抄的是同一个数；没带站的图照原来的摆法', () => {
  const read = (f) => fs.readFileSync(path.join(D, f), 'utf8')
  assert.match(read('city-sum.js'), /n = card\.image\.spots \? 4 : 7/); assert.match(read('city-sum.js'), /bottom: W \* \(\.0105 \* n \+ \.012\)/); assert.match(read('paper-sum.js'), /rim = card\.image\.spots \? \.03 : 0/); assert.match(read('paper-stop.js'), /a = line\.rim \|\| \.10, b = line\.rim \|\| \.14/)
  const Z = Kit.measure(390, 844), { pic } = FIT.lay({ image: { width: 750, height: 1000 }, said: SAID[1], title: TITLE }, Z, set); assert.equal(pic.from, undefined)
})
