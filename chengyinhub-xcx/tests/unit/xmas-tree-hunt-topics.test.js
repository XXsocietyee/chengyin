'use strict'

/* 圣诞寻树 16 个官方主题(2026-12-07 起只收今年的树;2026-12-08 xmasroutes 按小红书笔记放开青岛/天津/西安:10 城 16 路线,只剩哈尔滨隐藏;文件名沿用 sql/draft_20261207_xmas_tree_hunt_31_topics.sql)与路线选择数据的护栏:
   生成物与生成器一致、数量、必填字段、业主文字规则(讲述人不自称 / 禁用人名;宗教词 2026-12-12 起按朗读稿保留)、每个站点都有坐标、
   结局块一律对象形 when、分支选项挂 ADD_TAG。规则与原型 tools/audit_xmas.py 同口径。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const REPO = path.resolve(__dirname, '../../..')
const gen = require(path.join(REPO, 'scripts/xmas/build-xmas-topics.js'))
const SQL_FILE = path.join(REPO, 'sql/draft_20261207_xmas_tree_hunt_31_topics.sql')
const clientData = require('../../subpackageJourney/data/xmas-tree-hunt.js')
const playTopics = require('../../pages/play/utils/xmas-topics.js')

const BANNED_NAMES = /弗雷德|鲍勃|老斯|小斯|斯克鲁奇|斯克掳奇/
const NARRATOR_SELF = /阿姨|奶奶/
const TAG_RE = /^tag\.[a-z][a-z0-9_]{0,47}$/

/* 最小 SQL 字面量切分:'...' 里 '' 与 \\ 转义(MySQL 默认 sql_mode) */
function sqlStrings(sql) {
  const out = []
  for (let i = 0; i < sql.length; i++) {
    if (sql[i] === '-' && sql[i + 1] === '-') { while (i < sql.length && sql[i] !== '\n') i++; continue }
    if (sql[i] !== "'") continue
    let s = ''
    for (i++; i < sql.length; i++) {
      const c = sql[i]
      if (c === '\\') { const n = sql[++i]; s += n === 'n' ? '\n' : n === '0' ? '\0' : n; continue }
      if (c === "'") { if (sql[i + 1] === "'") { s += "'"; i++; continue } break }
      s += c
    }
    out.push(s)
  }
  return out
}

/* 一条 INSERT … SELECT … FROM seed_xmas_one WHERE NOT EXISTS (SELECT 1 FROM <table> WHERE id=…) 语句(正文里可以有换行) */
function statements(sql, table) {
  const re = new RegExp('^INSERT INTO ' + table + ' \\([\\s\\S]*?FROM seed_xmas_one WHERE NOT EXISTS \\(SELECT 1 FROM ' + table + ' WHERE id=\\d+\\);$', 'gm')
  return sql.match(re) || []
}

const built = gen.build()
const routes = built.routes
const cities = new Set(routes.map((b) => b.city.name))

test('生成物与生成器一致(改数据请重跑 node scripts/xmas/build-xmas-topics.js)', () => {
  for (const [file, body] of built.files) {
    assert.ok(fs.existsSync(file), 'missing ' + path.relative(REPO, file))
    assert.equal(fs.readFileSync(file, 'utf8'), body, 'stale ' + path.relative(REPO, file))
  }
})

test('16 条路线 = 16 个主题,id 在新号段且不重叠', () => {
  assert.equal(routes.length, 16)
  const all = []
  for (const b of routes) {
    assert.ok(b.T >= gen.ID_BASE && b.T <= gen.ID_LAST)
    all.push(b.T, ...b.chapters.map((c) => c.id), ...b.endings.map((c) => c.id), ...b.nodes.map((n) => n.id), ...b.nodes.map((n) => n.tplId))
    assert.ok(b.nodes.length <= 20)
    for (const n of b.nodes) { assert.ok(n.id < b.T + 40 && n.tplId < b.T + 60) }
  }
  assert.equal(new Set(all).size, all.length)
  assert.equal(Object.keys(playTopics.byId).length, 16)
})

test('SQL:每条 INSERT 的 JSON 字面量都能解析,数量对得上,上架状态为 0,价格 9.90', () => {
  const sql = fs.readFileSync(SQL_FILE, 'utf8')
  const count = (re) => (sql.match(re) || []).length
  assert.equal(count(/^INSERT INTO cms_topic \(/gm), 16)
  assert.equal(count(/^INSERT INTO cms_topic_chapter \(/gm), 16 * 6)
  const stops = routes.reduce((a, b) => a + b.nodes.length, 0)
  assert.equal(count(/^INSERT INTO cms_topic_node \(/gm), stops)
  assert.equal(count(/^INSERT INTO cms_member_template \(/gm), stops)
  assert.equal(count(/^INSERT INTO product_role \(/gm), 16)
  // runner --transaction 包整段;文件内不得自带事务控制,只许 INSERT / UPDATE / 临时表
  assert.match(sql, /^-- runner: requires=transaction$/m)
  assert.doesNotMatch(sql, /^(START TRANSACTION|COMMIT|ROLLBACK|DELETE |TRUNCATE |ALTER |DROP TABLE)/m)
  assert.match(sql, /-- {3}UPDATE cms_topic SET status=1, user_status=1/)
  assert.doesNotMatch(sql, /^UPDATE [^;]*\b(status|user_status|del_flag)\s*=/m, '上架 UPDATE 只能以注释出现')
  // 图片登记(第 8 段):玩家接口只下发登记过、已审的图;本种子的图都登记为 APPROVED,各行改引用 media-asset:<id>
  const updates = sql.match(/^UPDATE .*$/gm) || []
  assert.ok(updates.length > 0)
  for (const u of updates) assert.match(u, /^UPDATE (cms_topic|cms_topic_chapter|cms_topic_node|cms_member_template) SET (\w+ = REPLACE\(\w+, '[^']+', CONCAT\('media-asset:', \(SELECT id FROM app_media_asset WHERE object_key = '[^']+' ORDER BY id LIMIT 1\)\)\)(, )?)+ WHERE id BETWEEN 9920001 AND 9923100 AND create_by='seed_xmas_tree_hunt_20261207' AND /, u.slice(0, 120))
  const assets = sql.match(/^INSERT INTO app_media_asset .*'APPROVED'.*WHERE NOT EXISTS \(SELECT 1 FROM app_media_asset WHERE object_key = 'upload\/xfer-20261207\/xmas\/[^']+'\);$/gm) || []
  assert.equal(assets.length, count(/^INSERT INTO app_media_asset /gm))
  assert.ok(assets.length >= 7, 'Rackham 插画 + 封面都要登记')
  let jsonLiterals = 0
  for (const s of sqlStrings(sql)) {
    if (!/^[[{]/.test(s)) continue
    JSON.parse(s); jsonLiterals++
  }
  assert.ok(jsonLiterals > 16 * 6)
  const topicRows = statements(sql, 'cms_topic')
  assert.equal(topicRows.length, 16)
  for (const row of topicRows) {
    assert.match(row, /, '0', 0, 0, 0, 0, 1, 9\.90, NULL, /, 'is_template=0 status=0 user_status=0 merchant_status=0 self_play=1 price 9.90')
  }
})

test('每个主题:城市 adcode、look STARDUST+XMAS、两结局(结局一带 HAS_TAG,结局二兜底)、结局卡', () => {
  const sql = fs.readFileSync(SQL_FILE, 'utf8')
  const lits = sqlStrings(sql)
  const looks = lits.filter((s) => s.indexOf('"style"') >= 0).map((s) => JSON.parse(s))
  assert.equal(looks.length, 16)
  for (const l of looks) { assert.equal(l.style, 'STARDUST'); assert.equal(l.palette, 'XMAS') }
  const journeys = lits.filter((s) => s.indexOf('"ending":{"endings"') >= 0).map((s) => JSON.parse(s))
  assert.equal(journeys.length, 16)
  for (const j of journeys) {
    const [e1, e2] = j.ending.endings
    assert.deepEqual(e1.when, [{ op: 'HAS_TAG', value: gen.TAG_FUTURE }])
    assert.equal(e2.fallback, true)
    assert.ok(e1.chapterId && e2.chapterId && e1.chapterId !== e2.chapterId)
  }
  const runtimes = lits.filter((s) => s.indexOf('"card":{"cover"') >= 0).map((s) => JSON.parse(s))
  assert.equal(runtimes.length, 32, 'theme_runtime_config_json + published 副本')
  for (const r of runtimes) {
    // 12-14:运行时结局条件不认 HAS_TAG(整页「op 选项不支持」),结果卡只留 card,结局取 journey
    assert.equal('endings' in r, false)
    for (const f of r.card.fields) assert.ok(['scene', 'ending', 'hp', 'luck', 'actions', 'medals', 'items', 'story', 'rescue'].includes(f))
  }
  for (const c of ['310100', '810000', '820000', '110100', '440300', '440100', '510100', '370200', '120100', '610100']) {
    assert.ok(sql.indexOf(", 1, 1, '" + c + "', ") > 0, 'city_code ' + c)
  }
  // 12-14:开局要求 published_config_version>0;拍照站须有 fail 反馈;站点卡标题不带内部路线号
  assert.equal((sql.match(/config_version, published_config_version, create_by/g) || []).length, 16)
  const cfgs = lits.filter((s) => s.indexOf('"photoCheck"') === 0 || s.indexOf('{"schemaVersion":1,"photoCheck"') === 0).map((s) => JSON.parse(s))
  assert.ok(cfgs.length >= 55)
  for (const c of cfgs) assert.ok(c.outcomeRules.pass && c.outcomeRules.fail && c.outcomeRules.fail.reply)
  assert.equal(/圣诞寻树 · [a-z]{2}-[a-z]/.test(sql), false)
  for (const c of ['230100']) {   // hidden city (哈尔滨): no topic
    assert.ok(sql.indexOf(", 1, 1, '" + c + "', ") < 0, 'hidden city_code ' + c)
  }
})

test('章节块:4 节 + 2 结局;结局章每块都带对象形 when;节点块指向本主题的站;每章 ≤200 块、≤64 KB、单段 ≤5000 字', () => {
  for (const b of routes) {
    assert.equal(b.chapters.length, 4)
    assert.equal(b.endings.length, 2)
    const nodeIds = new Set(b.nodes.map((n) => n.id))
    const seen = new Set()
    for (const ch of b.chapters.concat(b.endings)) {
      assert.ok(ch.blocks.length <= 200, ch.name)
      assert.ok(Buffer.byteLength(JSON.stringify(ch.blocks)) <= 64 * 1024, ch.name)
      const keys = new Set()
      for (const blk of ch.blocks) {
        assert.ok(blk.key && !keys.has(blk.key), 'block key ' + blk.key); keys.add(blk.key)
        assert.ok(['text', 'image', 'cap', 'node'].includes(blk.type))
        if (blk.type === 'node') { assert.ok(nodeIds.has(blk.nodeId)); assert.ok(!seen.has(blk.nodeId)); seen.add(blk.nodeId) }
        if (blk.type === 'text' || blk.type === 'cap') assert.ok(blk.content && blk.content.length <= 5000)
        if (blk.type === 'image') assert.match(blk.url, /^https:\/\/chengyin-oss\.oss-cn-shanghai\.aliyuncs\.com\/upload\/xfer-20261207\/xmas\/img\//)
        if ('when' in blk) { assert.equal(Array.isArray(blk.when), false); assert.equal(blk.when.op, 'HAS_TAG'); assert.match(blk.when.value, TAG_RE) }
      }
    }
    assert.equal(seen.size, nodeIds.size, b.route.id + ': every stop sits in the story')
    for (const e of b.endings) for (const blk of e.blocks) assert.ok(blk.when && !Array.isArray(blk.when), e.name + ' ' + blk.key)
    assert.equal(b.endings[0].blocks[0].when.value, gen.TAG_FUTURE)
    assert.equal(b.endings[1].blocks[0].when.value, gen.TAG_PAST)
  }
})

test('站点:每站有坐标(内地 GCJ-02 有偏移、港澳 WGS 原值),拍照站 RECORD + 徽章,路过站无玩法,最后一站是 ADD_TAG 选择', () => {
  for (const b of routes) {
    const last = b.nodes[b.nodes.length - 1]
    assert.equal(last.choice, true)
    for (const n of b.nodes) {
      if (n.choice) continue
      assert.ok(Number.isFinite(n.tree.lng) && Number.isFinite(n.tree.lat), n.tree.id)
      const [lng, lat] = ['hk', 'mo'].includes(b.city.id) ? [n.tree.lng, n.tree.lat] : gen.wgsToGcj(n.tree.lng, n.tree.lat)
      assert.ok(lng > 73 && lng < 136 && lat > 18 && lat < 54)
      if (!['hk', 'mo'].includes(b.city.id)) assert.ok(Math.abs(lng - n.tree.lng) > 1e-4, 'mainland point offset to GCJ-02')
    }
    assert.ok(b.nodes.filter((n) => n.badge).length >= 1 && b.nodes.filter((n) => n.badge).length <= 8)   // 2026-12-12:朗读稿里每段圣诞树都是拍照点,共 8 段
  }
  const sql = fs.readFileSync(SQL_FILE, 'utf8')
  const lits = sqlStrings(sql).filter((s) => /^\{"schemaVersion":1,"(photoCheck|branch)"/.test(s)).map((s) => JSON.parse(s))
  const photos = lits.filter((c) => c.photoCheck), branches = lits.filter((c) => c.branch)
  assert.equal(photos.length, routes.reduce((a, b) => a + b.nodes.filter((n) => n.badge).length, 0))
  assert.equal(branches.length, 16)
  for (const p of photos) {
    assert.equal(p.photoCheck.mode, 'RECORD')
    assert.ok(p.photoCheck.title.length <= 64 && p.photoCheck.requirement.length <= 60 && p.photoCheck.maxTries >= 1)
  }
  for (const c of branches) {
    const opts = c.branch.steps[0].options
    assert.equal(opts.length, 2)
    assert.deepEqual(opts.map((o) => o.effects[0]), [{ op: 'ADD_TAG', value: gen.TAG_FUTURE }, { op: 'ADD_TAG', value: gen.TAG_PAST }])
    assert.deepEqual(c.branch.steps.filter((s) => s.terminal).map((s) => s.outcomeCode), ['XMAS_FUTURE', 'XMAS_PAST'])
  }
  const nodeRows = statements(sql, 'cms_topic_node')
  assert.equal(nodeRows.length, routes.reduce((a, b) => a + b.nodes.length, 0))
  for (const l of nodeRows) assert.match(l, /, '\d{2,3}\.\d{6}', '\d{2}\.\d{6}', /, 'longitude/latitude 6 位小数')
})

// 业主 2026-12-12:正文以朗读稿为准,宗教词按原稿保留,不再检查。
test('文字规则:讲述人不自称阿姨/奶奶、不出现弗雷德/鲍勃/斯克鲁奇、故事正文不点城市名', () => {
  for (const b of routes) {
    for (const ch of b.chapters.concat(b.endings)) {
      for (const blk of ch.blocks) {
        const t = [blk.content, blk.altText, blk.who, ch.name, ch.description].filter(Boolean).join(' ')
        assert.doesNotMatch(t, BANNED_NAMES, b.route.id + ' ' + blk.key)
        if (blk.who === '歇一歇') continue   // 路线自己的歇脚建议,允许写店名
        assert.doesNotMatch(String(blk.content || ''), NARRATOR_SELF, b.route.id + ' ' + blk.key)
        for (const c of cities) assert.ok(String(blk.content || '').indexOf(c) < 0, b.route.id + ' ' + blk.key + ' names ' + c)
      }
    }
  }
  const sql = fs.readFileSync(SQL_FILE, 'utf8')
  for (const s of sqlStrings(sql)) assert.doesNotMatch(s, BANNED_NAMES)
})

test('路线选择数据:16 条路线 topicId 与 SQL 一致,每条有折线与有序站点,站点坐标齐全', () => {
  const ids = new Set(routes.map((b) => b.T))
  let n = 0
  for (const c of clientData.cities) {
    assert.ok(c.routes.length >= 1 && c.trees.length >= 2)
    for (const r of c.routes) {
      n++
      assert.ok(ids.has(r.topicId))
      assert.ok(r.line.length >= 2)
      assert.ok(r.stops.length >= 2 && r.stops.every((i) => Number.isInteger(i) && c.trees[i]))
      assert.match(r.colour, /^#[0-9A-F]{6}$/)
    }
    for (const t of c.trees) assert.ok(Number.isFinite(t.lng) && Number.isFinite(t.lat))
  }
  assert.equal(n, 16)
  assert.ok(Buffer.byteLength(fs.readFileSync(require.resolve('../../subpackageJourney/data/xmas-tree-hunt.js'))) < 80 * 1024)
})

test('图片:每张引用的图都在 assets/xfer-20261207/xmas/img,并在 CREDITS 与 OSS 清单里', () => {
  const credits = fs.readFileSync(path.join(REPO, 'assets/xfer-20261207/xmas/CREDITS.md'), 'utf8')
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO, 'docs/handoff/xfer-20261207-oss-manifest-xmas.json'), 'utf8'))
  const sql = fs.readFileSync(SQL_FILE, 'utf8')
  const urls = new Set(sql.match(/https:\/\/chengyin-oss\.oss-cn-shanghai\.aliyuncs\.com\/upload\/xfer-20261207\/xmas\/img\/(xhs\/)?[\w.-]+\.jpg/g))
  // 2026-12-13 逛街找树:站点没有指定的树,不再引用树照片;仍引用的图(城市封面等)照旧核对
  /* 2026-12-08 xmasroutes:小红书照片(img/xhs/<笔记id>-<k>.jpg)不进仓库,由负责人按 docs/handoff/proto-parity-1208/XMAS-ROUTES-2026.md 的清单放进来再上传 */
  const xhsList = fs.readFileSync(path.join(REPO, 'docs/handoff/proto-parity-1208/XMAS-ROUTES-2026.md'), 'utf8')
  for (const u of urls) {
    const file = u.slice(u.indexOf('/xmas/img/') + 6)
    if (file.indexOf('img/xhs/') === 0) assert.ok(xhsList.indexOf('`' + file.slice(4) + '`') >= 0, 'export list ' + file)
    else assert.ok(fs.existsSync(path.join(REPO, 'assets/xfer-20261207/xmas', file)), file)
    assert.ok(credits.indexOf('| ' + file + ' |') >= 0, 'credit ' + file)
    assert.equal(manifest.files['assets/xfer-20261207/xmas/' + file], 'upload/xfer-20261207/xmas/' + file)
  }
  for (const row of credits.split('\n').filter((l) => /^\| img\//.test(l))) assert.doesNotMatch(row, /（未记录） \| （未记录）/, row)
})

test('生产分片:sql/xmas-seed-parts-20261210 与种子一致(scripts/xmas/split-xmas-seed.py --check)', () => {
  const out = require('node:child_process').execFileSync('python3', [path.join(REPO, 'scripts/xmas/split-xmas-seed.py'), '--check'], { encoding: 'utf8' })
  assert.match(out, /parts up to date \(\d+\)/)
})
