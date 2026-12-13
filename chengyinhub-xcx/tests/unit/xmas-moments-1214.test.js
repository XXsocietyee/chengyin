'use strict'

/* 圣诞颂歌 · 章内时刻(Lane A,2026-12-14):story.json chapters[].moments → 不带坐标的故事玩法节点。
   护栏:每条路线 16 个时刻、id 另起 T+60 / T+80 两段不碰已上线的站;块只「插入」不改原块(voice 等字段靠 JSON_ARRAY_INSERT 原样保留);
   sort_id 让服务端线性顺序(章 sort → 节点 sort_id → id)与正文顺序一致;每个玩法配置满足 AdvancedGameConfigValidator 的字段与上限;
   迁移只含 INSERT / UPDATE / 临时表;游玩页不把时刻当树。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const REPO = path.resolve(__dirname, '../../..')
const gen = require(path.join(REPO, 'scripts/xmas/build-xmas-topics.js'))
const MIG = fs.readFileSync(path.join(REPO, 'sql/draft_20261214_xmas_moments.sql'), 'utf8')
const story = JSON.parse(fs.readFileSync(path.join(REPO, 'assets/xfer-20261207/xmas/data/story.json'), 'utf8'))
const XP = require('../../pages/play/utils/xmas-play.js')

const { routes } = gen.build()
const BANNED_NAMES = /弗雷德|鲍勃|老斯|小斯|斯克鲁奇|斯克掳奇/

test('每条路线 16 个时刻,节点 T+60..、模板 T+80..,不与已上线的站 / 模板 / 章重叠', () => {
  for (const b of routes) {
    const L = b.moments.list
    assert.equal(L.length, 16, b.route.id)
    L.forEach((m, j) => { assert.equal(m.id, b.T + 60 + j); assert.equal(m.tplId, b.T + 80 + j) })
    const old = new Set(b.nodes.map((n) => n.id).concat(b.nodes.map((n) => n.tplId), b.chapters.map((c) => c.id), b.endings.map((c) => c.id)))
    L.forEach((m) => { assert.ok(!old.has(m.id) && !old.has(m.tplId), b.route.id + ' ' + m.key) })
    assert.ok(Math.max(...b.nodes.map((n) => n.tplId)) < b.T + 60)
  }
})

/* 集成 2026-12-14:幽灵提前时第三、四节的时刻组 = [所选幽灵前一句 g?-bmNN] + node + [后一句 g?-amNN],都带 HAS_TAG when */
const MOMENT_KEY = /^(g[fp]-[ba])?m\d\d$/
test('块只插入不改:去掉时刻组后与种子里的章逐块相同;时刻块紧跟锚点段落(或所选幽灵的前一句),带 locationRequired:false', () => {
  for (const b of routes) {
    b.moments.chapters.forEach((c, ci) => {
      assert.deepEqual(c.blocks.filter((x) => !MOMENT_KEY.test(x.key)), b.chapters[ci].blocks)
      assert.equal(new Set(c.blocks.map((x) => x.key)).size, c.blocks.length, '块 key 唯一')
      c.blocks.forEach((x, i) => {
        if (!/^m\d\d$/.test(x.key)) return
        assert.deepEqual(Object.keys(x), ['key', 'type', 'nodeId', 'locationRequired'])
        assert.equal(x.locationRequired, false)
        const ins = c.inserts.find((y) => y.key === x.key)
        let k = i - 1
        while (/^g[fp]-bm\d\d$/.test(c.blocks[k].key)) { assert.equal(c.blocks[k].when.op, 'HAS_TAG'); assert.ok(ci >= 2, '幽灵句只在选完之后的两节'); k -= 1 }
        assert.equal(c.blocks[k].content, ins.anchor)
      })
    })
  }
})

test('服务端线性顺序(RoutePlayOrder:章 sort → 节点 sort_id → id)= 正文里节点出现的顺序', () => {
  for (const b of routes) {
    const all = b.nodes.map((n) => ({ id: n.id, ch: n.ci, sort: n.sort }))   // 已有站用 Lane B 的走序
      .concat(b.moments.list.map((m) => ({ id: m.id, ch: m.ci, sort: m.sort })))
    const play = all.slice().sort((x, y) => x.ch - y.ch || x.sort - y.sort || x.id - y.id).map((x) => x.id)
    const flow = [].concat(...b.moments.chapters.map((c) => c.blocks.filter((x) => x.type === 'node').map((x) => x.nodeId)))
    assert.deepEqual(play, flow, b.route.id)
    // 前置节点 = 正文里的前一个节点
    b.moments.list.forEach((m) => { const i = flow.indexOf(m.id); assert.equal(m.unlockAfter || null, i ? flow[i - 1] : null) })
  }
})

test('节奏:不算树,时刻之间的正文 ≤ 约 10 分钟(按 380 字/分),每节至少 3 个', () => {
  const b = routes.find((r) => r.nodes.length === 3)   // 最短的路线:只有第一棵树和最后一棵树
  b.moments.chapters.forEach((c) => {
    assert.ok(c.inserts.length >= 3)
    let acc = 0, worst = 0
    c.blocks.forEach((x) => { if ((x.type === 'text' || x.type === 'cap') && !x.when) acc += String(x.content).length; else if (/^m\d\d$/.test(x.key)) { worst = Math.max(worst, acc); acc = 0 } })
    assert.ok(worst / 380 <= 10.5, '第 ' + (c.ci + 1) + ' 节最长一段 ' + Math.round(worst / 380) + ' 分钟')
  })
})

/* AdvancedGameConfigValidator 的字段与上限(kit 审计:qa 1395-1470 / sort 1788-1830 / photoCheck 2189-2232 / note 2266-2292 /
   quietHold 2999 / compass 3011-3034 / shout 3037;hangman 在 HangmanGameplay;hintLadder 1522-1640) */
function checkKit(cfg, where) {
  const on = Object.keys(cfg).filter((k) => cfg[k] && cfg[k].enabled === true)
  assert.equal(on.length, 1, where + ' 恰好一个主玩法')
  const k = on[0], c = cfg[k]
  const len = (s, max, min) => { assert.equal(typeof s, 'string', where); assert.ok(s.length >= (min || 1) && s.length <= max, where + ' ' + s) }
  if (k === 'qa') {
    assert.equal(c.mode, 'PICK'); len(c.title, 120)
    assert.ok(c.options.length >= 2 && c.options.length <= 4)
    c.options.forEach((o) => { len(o.label, 32); assert.match(o.id, /^[a-z]$/); len(o.fb, 120) })
    assert.equal(c.maxTries, 0, '不限次数:答不对不会卡住')
    if (c.judge === false) {   // 没有对错的选择(校验器 1443):每一项都算完成,不配提示、不配 fail
      assert.equal(c.options.filter((o) => o.correct).length, 0); assert.equal(cfg.hintLadder, undefined); assert.equal(cfg.outcomeRules.fail, undefined); return
    }
    assert.equal(c.options.filter((o) => o.correct).length, 1)
    assert.ok(cfg.hintLadder.length === 3); cfg.hintLadder.forEach((h, i) => { assert.equal(h.level, i + 1); assert.ok(['TEXT', 'ANSWER'].includes(h.type)); len(h.payload, 200) })
  } else if (k === 'sort') {
    len(c.prompt, 200); assert.ok(c.items.length >= 2 && c.items.length <= 8)
    c.items.forEach((x) => { assert.match(x.id, /^[A-Za-z0-9_-]{1,32}$/); len(x.label, 40) })
    assert.deepEqual(c.answerOrder.slice().sort(), c.items.map((x) => x.id).sort()); assert.equal(c.maxAttempts, 0)
  } else if (k === 'photoCheck') {
    assert.equal(c.mode, 'RECORD'); len(c.title, 64); len(c.requirement, 60); len(c.shotNote, 120)
    assert.equal(c.fallback, 'pass'); assert.ok(c.maxTries >= 1 && c.maxTries <= 10); assert.match(c.shotNote, /别拍陌生人/)
  } else if (k === 'note') {
    len(c.title, 64); len(c.prompt, 120); assert.ok(c.maxLength >= 1 && c.maxLength <= 40)
    assert.ok(c.presets.length <= 6); c.presets.forEach((p) => assert.ok(p.length <= c.maxLength, p))
  } else if (k === 'quietHold' || k === 'shout') {
    assert.ok(Number.isInteger(c.seconds) && c.seconds >= 5 && c.seconds <= 300); len(c.kicker, 32); assert.equal(c.allowSkip, true)
  } else if (k === 'compass') {
    assert.ok(Number.isInteger(c.bearing) && c.bearing >= 0 && c.bearing <= 359, where + ' bearing ' + c.bearing)
    assert.ok(c.tolerance >= 5 && c.tolerance <= 90); assert.ok(c.holdSeconds >= 1 && c.holdSeconds <= 10)
    len(c.kicker, 32); len(c.hint, 60); assert.equal(c.allowSkip, true)
  } else if (k === 'hangman') {
    len(c.answer, 40); assert.equal(c.inputMode, 'pool'); assert.ok(c.pool.length <= 30)
    c.pool.forEach((ch) => assert.equal([...ch].length, 1)); [...c.answer].forEach((ch) => assert.ok(c.pool.includes(ch)))
  } else assert.fail(where + ' 未审计的玩法 ' + k)
  const o = cfg.outcomeRules
  assert.equal(o.version, 1); len(o.pass.reply, 2000)
  assert.equal(!!o.fail, k !== 'note', where + ' 完成型(note)不配 fail,其余配')
}

test('玩法配置:字段与上限按校验器;答案只在服务端配置里,反馈用故事口吻', () => {
  for (const b of routes) {
    for (const m of b.moments.list) {
      const cfg = gen.momentConfig(m)
      assert.equal(cfg.schemaVersion, 1)
      checkKit(cfg, b.route.id + ' ' + m.key)
      assert.ok(m.m.name.length <= 12 && m.m.hook.length <= 20)
    }
    const c = b.moments.list.find((m) => m.kit.compass).kit.compass
    assert.match(c.hint, /^大致朝着.+的方向$/)
  }
})

test('文字规则:时刻文案不出现禁用人名,不让玩家拍陌生人', () => {
  const txt = JSON.stringify(story.chapters.map((c) => c.moments))
  assert.doesNotMatch(txt, BANNED_NAMES)
  assert.doesNotMatch(txt.replace(/别拍陌生人/g, ''), /拍.{0,6}(陌生人|路人)/)
})

test('迁移:只有 INSERT / UPDATE / 临时表;每章 UPDATE 带插入前 key 序列守卫;JSON 字面量能解析;不出现 DDL', () => {
  const body = MIG.split('\n').filter((l) => !l.startsWith('--') && l.trim())
  const heads = body.filter((l) => /^[A-Z]/.test(l)).map((l) => l.split(' ').slice(0, 2).join(' '))
  heads.forEach((h) => assert.ok(/^(INSERT INTO|UPDATE cms_topic_chapter|UPDATE cms_topic|DROP TEMPORARY|CREATE TEMPORARY|SELECT \d)/.test(h) || /^SELECT/.test(h), h))
  assert.doesNotMatch(MIG.replace(/^--.*$/gm, ''), /\b(ALTER|TRUNCATE|DELETE FROM|DROP TABLE|CREATE TABLE)\b/)
  assert.match(MIG, /^-- runner: requires=transaction$/m)
  const ups = MIG.match(/^UPDATE cms_topic_chapter SET blocks = JSON_ARRAY_INSERT\(.*\n WHERE .*$/gm) || []
  assert.equal(ups.length, routes.length * 4)
  ups.forEach((u) => assert.match(u, /JSON_EXTRACT\(blocks, '\$\[\*\]\.key'\) = CAST\('\[/))
  for (const m of MIG.matchAll(/CAST\('((?:[^']|'')*)' AS JSON\)/g)) JSON.parse(m[1].replace(/''/g, "'").replace(/\\\\/g, '\\'))
  assert.equal((MIG.match(/^INSERT INTO cms_topic_node /gm) || []).length, routes.length * 16)
  assert.equal((MIG.match(/^INSERT INTO cms_member_template /gm) || []).length, routes.length * 16)
})

test('游玩页:时刻节点(T+60..T+99)不画树站卡、不进花环 / 照片卡、不记图鉴', () => {
  const T = 9920001
  const nodes = [{ nodeId: T + 20, name: '某棵树', done: true, lat: 31, lng: 121 }, { nodeId: T + 60, name: '难道没有监狱吗', done: true },
    { nodeId: T + 22, name: '最后一棵树', done: false, lat: 31, lng: 121 }, { nodeId: T + 23, name: '跟哪个幽灵走？', hookText: '这一站在故事里：跟哪个幽灵走？' }]
  assert.equal(XP.isMoment(nodes[1], T), true)
  assert.equal(XP.isMoment(nodes[0], T), false)
  assert.deepEqual(XP.treeNodes(nodes, T).map((n) => n.nodeId), [T + 20, T + 22, T + 23])
  const info = XP.infoFor(T, '圣诞颂歌', nodes)
  assert.deepEqual(XP.tiles(XP.treeNodes(nodes, T), info).map((t) => t.key), [String(T + 20), String(T + 22)])
  assert.equal(XP.toolsModel(XP.treeNodes(nodes, T).filter((n) => Number(n.nodeId) !== Number(info.choice)), info).next, '最后一棵树')
})

test('集成:第二节的时刻都在幽灵选择之前;第三、四节每个时刻两个幽灵各有前后一句,只在选了它的局里下发', () => {
  for (const b of routes) {
    const c2 = b.moments.chapters[1].blocks, at = c2.findIndex((x) => x.type === 'node' && b.nodes.find((n) => n.id === x.nodeId && n.choice))
    assert.ok(at > 0, b.route.id + ' 选择站在第二节')
    c2.forEach((x, i) => { if (/^m\d\d$/.test(x.key)) assert.ok(i < at, b.route.id + ' ' + x.key) })
    b.moments.chapters.slice(2).forEach((c) => c.inserts.forEach((ins) => {
      const g = ins.group.filter((x) => x.when).map((x) => x.key.slice(0, 4) + '|' + x.when.value).sort()
      assert.deepEqual(g, ['gf-a|tag.xmas_future', 'gf-b|tag.xmas_future', 'gp-a|tag.xmas_past', 'gp-b|tag.xmas_past'], b.route.id + ' ' + ins.key)
    }))
    b.moments.chapters.slice(0, 2).forEach((c) => c.inserts.forEach((ins) => assert.equal(ins.group.length, 1)))
  }
})
