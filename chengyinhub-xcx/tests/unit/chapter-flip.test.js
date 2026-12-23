// 2026-10-28 章节翻转过场:画布几何、方块取样、过场数据(只写真读数)。
const assert = require('node:assert/strict')
const { test } = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.join(__dirname, '..', '..')
const E = require(path.join(ROOT, 'pages/playkit/components/chapter-flip/engine.js'))
const { buildGateFlip, buildFinale, faceLabel, sheetFrom } = require(path.join(ROOT, 'pages/play/utils/chapter-flip-data.js'))
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8')

test('三棱锥:转到 i*120 度时第 i 面正对观者,背面不画', () => {
  for (const i of [0, 1, 2]) {
    assert.equal(E.faceRel(i, i * 120), 0)
    assert.equal(E.facing(E.faceQuad(i, i * 120, 195, 281, 1)), true, `第 ${i} 面正对时要画`)
  }
  assert.equal(E.facing(E.faceQuad(0, 180, 195, 281, 1)), false, '转到背后的面不画')
  const q = E.faceQuad(0, 0, 195, 281, 1)
  assert.ok(q[0][1] < q[1][1] && Math.abs(q[1][1] - q[2][1]) < 0.01, '顶点在上,底边水平')
  assert.ok(Math.abs((q[0][0] - 195)) < 0.01, '正对时顶点在中线上')
})

test('三棱锥:仿射矩阵把面图三个角正好贴到屏幕三角上', () => {
  const q = E.faceQuad(1, 150, 200, 300, 1.1)
  const [a, b, c, d, e, f] = E.affine(360, 378, q)
  const map = (u, v) => [a * u + c * v + e, b * u + d * v + f]
  ;[[180, 0, q[0]], [0, 378, q[1]], [360, 378, q[2]]].forEach(([u, v, p]) => {
    const m = map(u, v)
    assert.ok(Math.abs(m[0] - p[0]) < 1e-6 && Math.abs(m[1] - p[1]) < 1e-6)
  })
})

test('方块取样:只取遮罩不透明的格心', () => {
  const w = 20, h = 10, mask = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < 10; x++) mask[(y * w + x) * 4 + 3] = 255
  const pts = E.gridPoints(mask, w, h, 5, 100, 50)
  assert.deepEqual(pts.map(p => [p.x, p.y]), [[100, 50], [105, 50], [100, 55], [105, 55]])
})

test('面标签取章节名「·」前那段', () => {
  assert.equal(faceLabel('01', '提篮桥 · 五个地点'), '01 · 提篮桥')
  assert.equal(faceLabel('02', ''), '02')
})

const cards = [
  { id: 1, title: '提篮桥 · 五个地点', cover: 'https://x/a.jpg,https://x/b.jpg', mileage: '1.2km', timeText: '40 分钟', nodeCount: 2 },
  { id: 2, title: '延伸 · 四个小任务', cover: '', nodeCount: 0 },
]
const nodes = [
  { nodeId: 11, chapterId: 1, done: true, imgUrl: 'https://x/p1.jpg' },
  { nodeId: 12, chapterId: 1, done: false },
  { nodeId: 21, chapterId: 2, done: false, imgUrl: 'https://x/p2.jpg,https://x/p3.jpg' },
]

test('章节开场:上一章玩过才先出「上一章完成」,成绩只写真读数', () => {
  const g = buildGateFlip({ cards, chapterId: 2, nodes, topicCover: 'https://x/t.jpg', topicName: '海上方舟', desc: '舟山路一带。' })
  assert.equal(g.endInfo.number, '01')
  assert.equal(g.endInfo.kicker, '第 1 章完成')
  assert.deepEqual(g.endInfo.stats, [{ v: '1/2', k: '站' }], '没有解谜题就不出解谜分格,不拿 0 凑')
  assert.equal(g.info.kicker, '第 2 章 / 共 2 章')
  assert.deepEqual(g.info.stats, [{ v: '1', k: '站' }], '没配里程/时长的格子不出')
  assert.equal(g.faces.length, 3)
  assert.equal(g.faces[0].cover, 'https://x/a.jpg', '第一面 = 上一章封面(取第一张)')
  assert.equal(g.faces[0].style, 'riso')
  assert.equal(g.faces[1].style, 'engrave')
  assert.deepEqual(g.faces[1].photos, [], 'F07:未到达、未完成的站不进翻页')
  assert.deepEqual(g.faces[0].photos, ['https://x/p1.jpg'], '已完成的站照常进翻页')
  const arrivedNodes = nodes.map(n => n.nodeId === 21 ? Object.assign({}, n, { arrived: true }) : n)
  assert.deepEqual(buildGateFlip({ cards, chapterId: 2, nodes: arrivedNodes }).faces[1].photos, ['https://x/p2.jpg'], '已到达的站可以进翻页')
  const hidden = nodes.map(n => n.nodeId === 21 ? Object.assign({}, n, { imgUrl: null, imgHidden: true, arrived: true }) : n)
  assert.deepEqual(buildGateFlip({ cards, chapterId: 2, nodes: hidden }).faces[1].photos, [], '服务端遮掉的图不补')
  assert.equal(g.faces[2].style, 'gold')

  const first = buildGateFlip({ cards, chapterId: 1, nodes, desc: '' })
  assert.equal(first.endInfo, null, '第一章没有上一章完成页')
  assert.deepEqual(first.info.stats.map(s => s.k), ['站', '距离', '预计'])
  assert.equal(first.info.stats[1].v, '1.2 km')

  const untouched = buildGateFlip({ cards, chapterId: 2, nodes: nodes.map(n => Object.assign({}, n, { done: false })) })
  assert.equal(untouched.endInfo, null, '上一章一站没做(例如直接跳章)不放完成页')
})

test('通关:三面落在金色面,合计不造 0', () => {
  const f = buildFinale({ cards, nodes, topicCover: '', topicName: '海上方舟', doneCount: 9, elapsed: '1:07:24', score: 2680, puzzle: { score: 70, count: 1 } })
  assert.equal(f.faces[2].style, 'gold')
  assert.equal(f.faces[2].cover, '', '主题和最后一章都没封面时面图走渐变底')
  assert.deepEqual(f.info.stats, [{ v: '9', k: '站' }, { v: '1:07:24', k: '用时' }, { v: '2,680', k: '探索值' }])
  assert.equal(f.card.score, 70, '分数条用谜题总分,不用探索值')
  assert.equal(f.card.max, 100)
  assert.equal(f.card.line, '走得稳，看得细。有几处你停下来多看了一眼，我都记着。')
  assert.equal(f.card.achievements, undefined)
  assert.equal(f.card.keeps, undefined)
  const kept = buildFinale({ cards, nodes, topicName: '海上方舟', score: 2680, puzzle: { score: 210, count: 3 }, line: '作者写的' })
  assert.equal(kept.card.line, '作者写的', '调用方写了评语就留那句')
  assert.equal(kept.card.score, 210)
  assert.equal(kept.info.stats.find((s) => s.k === '探索值').v, '2,680')
  const noXp = buildFinale({ cards, nodes, topicName: 'x', doneCount: 0, elapsed: '', score: 0, puzzle: { score: 70, count: 1 } })
  assert.deepEqual(noXp.info.stats, [{ v: '70', k: '解谜分' }], '探索值拿不到就退到解谜分;都没有的格子不出')
})

test('结算单:谜题 210/300 出分数条和走得稳;没有谜题时评语留空', () => {
  const hit = buildFinale({ cards, nodes, topicName: '海上方舟', puzzle: { score: 210, count: 3 } })
  assert.equal(hit.card.score, 210)
  assert.equal(hit.card.max, 300)
  assert.equal(hit.card.line, '走得稳，看得细。有几处你停下来多看了一眼，我都记着。')
  assert.equal(hit.card.achievements, undefined)
  assert.equal(hit.card.keeps, undefined)
  const sheet = sheetFrom(hit.card)
  assert.equal(sheet.score.total, '210')
  assert.equal(sheet.score.of, '分 / 300')
  assert.equal(sheet.score.w, '70.0%')
  assert.equal(sheet.who, '')
  const none = buildFinale({ cards, nodes, topicName: '海上方舟', score: 2680 })
  assert.equal(none.card.line, undefined)
  assert.equal(none.card.score, undefined)
  assert.equal(none.card.max, undefined)
  assert.equal(sheetFrom(none.card).score, null)
  assert.equal(sheetFrom(none.card).line, '')
  const quiet = buildFinale({ cards, nodes, topicName: '海上方舟', puzzle: { count: 0, score: 40 } })
  assert.equal(quiet.card.line, undefined)
  assert.equal(quiet.card.score, undefined)
})

test('过场组件:通关期间不出字,按钮最后才出;盖在通关勋章页之上', () => {
  const js = read('pages/playkit/components/chapter-flip/index.js')
  const wxml = read('pages/playkit/components/chapter-flip/index.wxml')
  const wxss = read('pages/playkit/components/chapter-flip/index.wxss')
  assert.match(js, /this\.setData\(\{ quiet: true \}\)/, '触发通关后文字全部隐去')
  assert.match(js, /setData\(\{ quiet: false, cta: true \}\)/, '标志拼好后才出主题名与按钮')
  assert.match(js, /LOGO_SRC = '\/images\/cy_logo_mark\.png'/, '方块拼成城瘾标志')
  assert.match(js, /silver: true, cell: 5/, '标志用银色细方块(业主:缝要看得出)')
  assert.match(wxml, /aria-label="保存足迹卡"/)   // review-1221 P2-1:与完成面板「保存足迹卡」同名
  assert.match(wxss, /\.cf--finale \{ z-index: 320;/)
  const page = read('pages/play/index.wxml')
  assert.doesNotMatch(page, /mode="finale"/, 'z54 Q111c:结局 → 完成面板两屏,游玩页不再叠纪念卡(组件的 finale 模式与 buildFinale 保留)')
})

test('通关:拿不到主题名时标题用「主题通关」,不留空', () => {
  assert.equal(buildFinale({ cards: [], nodes: [], topicName: '' }).info.title, '主题通关')
})

test('r2-finish 章节完成卡:用时只写真读数,本章得分只在有计分题时出,下一站取本章第一个没完成的节点', () => {
  const ns = [
    { nodeId: 11, chapterId: 1, done: true, puzzleScore: 80 },
    { nodeId: 21, chapterId: 2, done: false, name: '南京东路站' },
  ]
  const g = buildGateFlip({ cards, chapterId: 2, nodes: ns, elapsed: '12:30' })
  assert.deepEqual(g.endInfo.rows, [{ k: '用时', v: '12:30' }, { k: '本章得分', v: '80' }, { k: '站', v: '1/1' }])
  assert.equal(g.endInfo.next, '南京东路站')
  const noClock = buildGateFlip({ cards, chapterId: 2, nodes: nodes })
  assert.deepEqual(noClock.endInfo.rows.map(r => r.k), ['站'], '没有跑表、没有计分题就只剩坐标,不拿 0 凑')
  assert.equal(noClock.endInfo.next, '', '下一站没有名字就不写')
})
