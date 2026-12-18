'use strict'
/* Lane B 2026-12-14 · 幽灵提前:「跟哪个幽灵走」挪到第二节末尾,第三、四节每站前后各一句只给所选幽灵的条件正文。
   护栏:节点 id 不动(线上已有这些行)、原有块的 key / 正文不动(线上块挂着配音)、每句幽灵句都是对象形 when(服务端按本局标签下发)、
   选择站之后的站都有两个幽灵的前后句、选完不先念结局;合并工具把线上配音一条不丢地搬到新块;客户端站卡认出所选幽灵。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')

global.wx = global.wx || { getStorageSync: () => '', setStorageSync() {} }
const REPO = path.resolve(__dirname, '../../..')
const gen = require(path.join(REPO, 'scripts/xmas/build-xmas-topics.js'))
const carry = require(path.join(REPO, 'scripts/xmas/carry-voice.js'))
const XP = require('../../pages/play/utils/xmas-play.js')
const SC = require('../../pages/play/utils/story-continuous.js')

const data = gen.loadData()
const plain = Object.assign({}, data, { ghosts: null })
const pairs = []
let k = 0
for (const c of data.trees.cities) for (const r of c.routes) { pairs.push([gen.buildRoute(plain, c, r, k), gen.buildRoute(data, c, r, k)]); k++ }
const TAGS = [gen.TAG_FUTURE, gen.TAG_PAST]

test('ghosts.json 打开了幽灵提前,16 条路线都生成', () => {
  assert.equal(data.ghosts.early, true)
  assert.equal(pairs.length, 17)   // 2026-12-18 +上海愚园路
  pairs.forEach(([, e]) => assert.equal(e.early, true))
})

test('节点 id / 模板 id 与老种子一模一样;选择站仍是最后一个 id,只是换到第二节', () => {
  for (const [p, e] of pairs) {
    assert.deepEqual(e.nodes.map((n) => [n.id, n.tplId, !!n.choice]), p.nodes.map((n) => [n.id, n.tplId, !!n.choice]), e.route.id)
    const c = e.nodes[e.nodes.length - 1]
    assert.equal(c.choice, true)
    assert.equal(c.ci, 1, e.route.id + ' 选择站在第二节')
    const ch2 = e.chapters[1].blocks
    assert.equal(ch2[ch2.length - 1].nodeId, c.id, '选择站是第二节最后一块')
    e.nodes.filter((n) => !n.choice).forEach((n) => assert.equal(n.ci, p.nodes.find((x) => x.id === n.id).ci, '树站不换章'))
  }
})

test('走的顺序:sort_id 连续,unlock_after 串成一条链,选择站排在第二节最后一站之后、第三节第一站之前', () => {
  for (const [, e] of pairs) {
    e.walk.forEach((n, q) => { assert.equal(n.sort, q + 1); assert.equal(n.after0, q ? e.walk[q - 1].id : null) })
    const at = e.walk.findIndex((n) => n.choice)
    assert.ok(e.walk.slice(0, at).every((n) => n.ci <= 1) && e.walk.slice(at + 1).every((n) => n.ci >= 2), e.route.id)
    assert.ok(e.walk.length - at - 1 >= 1, '选完至少还剩最后一棵树')
  }
})

test('原有块一块不改:除了搬走的选择站,每章非幽灵块的 key / 类型 / 正文都与老种子相同(配音挂在这些块上)', () => {
  for (const [p, e] of pairs) {
    const choiceId = e.nodes[e.nodes.length - 1].id
    e.chapters.forEach((ch, i) => {
      const keep = (b) => !/^g[fpc]/.test(b.key) && !(b.type === 'node' && b.nodeId === choiceId)
      const sig = (bs) => bs.filter(keep).map((b) => [b.key, b.type, b.content || b.url || b.nodeId])
      assert.deepEqual(sig(ch.blocks), sig(p.chapters[i].blocks), e.route.id + ' 第' + (i + 1) + '节')
    })
    assert.deepEqual(e.endings.map((x) => x.blocks), p.endings.map((x) => x.blocks), '结局章不变')
    const last = p.chapters[3].blocks.filter((b) => b.type === 'text').pop()
    assert.ok(e.chapters[3].blocks.some((b) => b.key === last.key && b.content === last.content && !b.when), '「两个幽灵都在等着」那块原地留着')
  }
})

test('幽灵句:每句都是对象形 HAS_TAG,key 合法不重复;选择站之后的每一站前后两个幽灵各一句;第二节选择之前没有条件块', () => {
  for (const [, e] of pairs) {
    const choiceId = e.nodes[e.nodes.length - 1].id
    e.chapters.forEach((ch, i) => {
      const keys = ch.blocks.map((b) => b.key)
      assert.equal(new Set(keys).size, keys.length)
      keys.forEach((x) => assert.match(x, /^[A-Za-z0-9_-]{1,64}$/))
      ch.blocks.filter((b) => b.when).forEach((b) => {
        assert.equal(b.type, 'text')
        assert.equal(b.when.op, 'HAS_TAG')
        assert.ok(TAGS.includes(b.when.value))
        assert.ok(b.content && b.content.length <= 200, '短句')
        assert.ok(i >= 2, e.route.id + ':条件句只在选完之后')
      })
    })
    e.walk.slice(e.walk.findIndex((n) => n.choice) + 1).forEach((n) => {
      const bs = e.chapters[n.ci].blocks, at = bs.findIndex((b) => b.type === 'node' && b.nodeId === n.id)
      for (const tag of TAGS) {
        assert.ok(bs.slice(0, at).some((b) => b.when && b.when.value === tag && b.key.includes('-bn')), e.route.id + ' 站前 ' + tag)
        assert.ok(bs.slice(at + 1).some((b) => b.when && b.when.value === tag && b.key.includes('-an')), e.route.id + ' 站后 ' + tag)
      }
    })
    for (const tag of TAGS) assert.ok(e.chapters[3].blocks.some((b) => b.key.endsWith('-end') && b.when.value === tag), '第四节末尾答上那个问题')
    assert.ok(e.chapters[1].blocks.some((b) => b.key === 'gc1' && !b.when), '选择前的那句人人都读')
    assert.ok(!e.chapters[3].blocks.some((b) => b.nodeId === choiceId))
  }
})

test('分支:选项仍挂 ADD_TAG,终点这一步不先念结局摘要', () => {
  const [, e] = pairs[0]
  const n = e.nodes.find((x) => x.choice)
  const sql = require('node:fs').readFileSync(path.join(REPO, 'sql/draft_20261207_xmas_tree_hunt_31_topics.sql'), 'utf8')
  assert.ok(sql.includes('跟未来之灵走'), '种子已按幽灵提前重新生成')
  const choice = gen.choiceTexts(data, e, n)
  const steps = choice.config.branch.steps
  assert.deepEqual(steps[0].options.map((o) => o.effects[0].value), TAGS)
  steps.slice(1).forEach((s) => {
    assert.equal(s.terminal, true)
    assert.ok(!/2027|2026/.test(s.body), '终点不剧透结局:' + s.body)
    assert.match(s.outcomeLabel, /^结局/)
  })
  assert.equal(choice.hook, '这一站在故事里：跟哪个幽灵走？', '客户端按 hook 认选择站')
})

test('合并工具:配音按正文搬(t### 重新编号也认),配不上按 key,搬不了的列出来;media-asset 图片沿用', () => {
  const prod = [
    { key: 'plate', type: 'image', url: 'media-asset:7' },
    { key: 't001', type: 'text', content: '甲', voice: 'media-asset:1' },
    { key: 't002', type: 'text', content: '乙', voice: 'media-asset:2' },
    { key: 't003', type: 'text', content: '丙', voice: 'media-asset:3' },
  ]
  const next = [
    { key: 'plate', type: 'image', url: 'https://x/rk.jpg' },
    { key: 'gf-o3', type: 'text', content: '幽灵', when: { op: 'HAS_TAG', value: gen.TAG_FUTURE } },
    { key: 't002', type: 'text', content: '甲' },
    { key: 't003', type: 'text', content: '乙(改过)' },
  ]
  const r = carry.carryVoice(prod, next)
  assert.equal(r.blocks[0].url, 'media-asset:7')
  assert.equal(r.blocks[1].voice, undefined)
  assert.equal(r.blocks[2].voice, 'media-asset:1', '按正文')
  assert.equal(r.blocks[3].voice, 'media-asset:3', '按 key 兜底')
  assert.deepEqual(r.lost, ['t002'])
  assert.equal(next[2].voice, undefined, '不改入参')
})

test('合并工具:拿老种子当线上导出(每站后第一段挂配音),幽灵提前后一条配音都不丢', () => {
  const rows = []
  for (const [p] of pairs) for (const ch of p.chapters.concat(p.endings)) {
    let after = false
    const blocks = ch.blocks.map((b) => {
      const x = Object.assign({}, b)
      if (x.type === 'node') after = true
      else if (after && x.type === 'text') { x.voice = 'media-asset:v' + ch.id + x.key; after = false }
      return x
    })
    rows.push({ id: ch.id, blocks: JSON.stringify(blocks) })
  }
  const voices = rows.reduce((a, r) => a + (r.blocks.match(/"voice"/g) || []).length, 0)
  const out = carry.buildUpdate(rows, { routes: pairs.map(([, e]) => e) })
  assert.deepEqual(out.lost, [])
  assert.equal((out.sql.match(/"voice":/g) || []).length, voices)
  assert.equal(out.chapters, 17 * 3, '每条路线改第二、三、四节')
  assert.ok(!/DELETE|INSERT/.test(out.sql), '只 UPDATE')
  out.sql.split('\n').filter((l) => /^UPDATE/.test(l)).forEach((l) => assert.match(l, /create_by = 'seed_xmas_tree_hunt_20261207';$/))
})

test('客户端:章节块里出现哪个幽灵的 when 就是选了谁;选择站之后的站卡带上幽灵', () => {
  assert.equal(XP.ghostOf([{ blocks: [{ type: 'text' }] }]), '')
  assert.equal(XP.ghostOf([{ blocks: [] }, { blocks: [{ type: 'text', when: { op: 'HAS_TAG', value: 'tag.xmas_past' } }] }]), '过去之灵')
  assert.equal(XP.ghostOf([{ blocks: [{ type: 'text', when: { op: 'HAS_TAG', value: 'tag.xmas_future' } }] }]), '未来之灵')
  const T = 9920001, nodes = [{ nodeId: T + 20 }, { nodeId: T + 24 }, { nodeId: T + 22 }, { nodeId: T + 23 }]
  assert.deepEqual(XP.afterChoice(nodes, { choice: T + 24 }), { [T + 22]: true, [T + 23]: true })
  assert.deepEqual(XP.afterChoice(nodes, { choice: T + 99 }), {})
  const info = { badges: { [T + 22]: '圣诞早晨的橱窗' }, choice: T + 24 }
  assert.equal(XP.stopCard({ nodeId: T + 22, name: '树' }, info, 2, true, '未来之灵').ghost, '未来之灵')
  assert.equal(XP.stopCard({ nodeId: T + 20, name: '树' }, info, 1, false).ghost, '')
})

test('客户端:站卡页面混入按章节块与节点顺序给选择站之后的站挂幽灵', () => {
  const T = 9920001
  const page = Object.assign({ data: {
    topicId: T, topicName: '圣诞颂歌', isPreview: false,
    nodes: [
      { nodeId: T + 20, done: true, hookText: '拍下这里，得徽章「街角的枞树」' },
      { nodeId: T + 24, done: true, hookText: '这一站在故事里：跟哪个幽灵走？' },
      { nodeId: T + 22, done: false, hookText: '拍下这里，得徽章「圣诞早晨的橱窗」' },
      { nodeId: T + 23, done: false, hookText: '拍下这里，得徽章「最后一棵树」' },
    ],
    chapterCards: [{ id: T + 13, blocks: [{ key: 'gp-o3', type: 'text', content: '光', when: { op: 'HAS_TAG', value: 'tag.xmas_past' } }] }],
  }, setData(o) { Object.assign(this.data, o) }, _routeState: {} }, XP.methods())
  page._xmasLight = () => {}
  page._xmasStops()
  assert.equal(page.data.xmasStops[T + 20].ghost, '')
  assert.equal(page.data.xmasStops[T + 22].ghost, '过去之灵')
  assert.equal(page.data.xmasStops[T + 23].ghost, '过去之灵')
  assert.equal(page.data.xmasStops[T + 24], undefined, '选择站不画站卡')
})

test('前几章回看:服务端按本局标签筛过的 HAS_TAG 句留着,形状不对的条件仍不猜', () => {
  const card = { blocks: [
    { key: 't001', type: 'text', content: '正文' },
    { key: 'gf-o3', type: 'text', content: '未来之灵没有走。', when: { op: 'HAS_TAG', value: 'tag.xmas_future' } },
    { key: 'x', type: 'text', content: '坏条件', when: {} },
  ] }
  const texts = SC.chapterItems(card, [], null, {}).map((x) => x.text)
  assert.deepEqual(texts, ['正文', '未来之灵没有走。'])
})

test('实走 12-14:第二节末的幽灵选择站借上一站坐标 —— 换章时不出 0 米的路线卡,直接进章', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../pages/play/utils/play-fly.js'), 'utf8')
  assert.match(src, /if \(leg\.meters != null && leg\.meters < 20\) return 'skip';/)
})

test('实走 12-14:幽灵选择站借第一棵树的坐标 —— 不占地点号(第二棵树的半屏仍写「第 2 站」),地图不另挂序号,半屏写「故事」', () => {
  const fs = require('node:fs'), path = require('node:path')
  const src = fs.readFileSync(path.join(__dirname, '../../pages/play/index.js'), 'utf8')
  assert.match(src, /x\.sameSpot = inStory \|\| ll === prevLL; if \(!inStory\) prevLL = ll; if \(x\.sameSpot\) \{ x\.placeNum = 0; return; \} placeK \+= 1;/)
  assert.match(src, /num: mode === 2 \|\| x\.sameSpot \? '' :/)
  assert.match(fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxml'), 'utf8'), /sheet\.node\.lat && !sheet\.node\.sameSpot \? '第 ' \+ sheet\.node\.num \+ ' 站' : '故事'/)
})
