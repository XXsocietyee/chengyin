'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const XCX_ROOT = path.resolve(__dirname, '../..')
const REPO_ROOT = path.resolve(XCX_ROOT, '..')

const storyCopy = require('../../pages/topic/utils/topic-story-copy.js')
const chapterCards = require('../../pages/topic/utils/chapter-cards.js')
const motion = require('../../pages/topic/utils/topic-motion.js')

const EXPECTED_TOPICS = [
  '9913001', '9913101', '9913201', '9913301', '9913401',
  '9913501', '9913601', '9913701', '9913801', '9913901',
  '9914001', '9914101', '9914201', '9914301', '9914401',
  '9914501', '9914601', '9914701', '9914801', '9915101',
]

const BLAND_TITLES = new Set(['到底哪一版', '那算了', '两个园区', '点名', '九成新', '纸条', '月亮', '蓝盒', '交片', '收件人'])
const ROBOT_PREFIX = /^[A-Z]\d+\s*/
const ORDINAL_PREFIX = /^(第\s*[0-9一二三四五六七八九十]+\s*章|结局|终章|序章|尾声)/
const PUZZLE_MARK = /【\s*(题目|观察位置|谜题|提示|线索|密码表?|密文|答案)[^】]*】|密码表|对照表/

function loadTopicPage(app) {
  let config
  global.getApp = () => app
  global.Page = (c) => { config = c }
  global.wx = { getSystemInfoSync: () => ({}), getMenuButtonBoundingClientRect: () => ({}) }
  delete require.cache[require.resolve('../../pages/topic/index/index.js')]
  require('../../pages/topic/index/index.js')
  return config
}

test('走查2 剧本杀章节文案：覆盖全部 20 套官方主题共 68 个非结局剧情章', () => {
  assert.deepEqual(storyCopy.TOPICS_COVERED.slice().sort(), EXPECTED_TOPICS.slice().sort())
  const allEntries = Object.values(storyCopy.CHAPTER_COPY_BY_ID)
  assert.equal(allEntries.length, 68)
})

test('走查2 剧本杀章节文案：标题 2-12 字句式多样、导读 26-50 字含「你」、零感叹号与剧透', () => {
  const titleLengths = new Set()
  for (const [cid, entry] of Object.entries(storyCopy.CHAPTER_COPY_BY_ID)) {
    const { name, description } = entry
    assert.ok(name && name.length >= 2 && name.length <= 12, `章节 ${cid} 标题长度异常(${name.length}): ${name}`)
    titleLengths.add(name.length)
    assert.ok(description && description.length >= 26 && description.length <= 50, `章节 ${cid} 导读长度异常(${description.length}): ${description}`)
    assert.ok(description.includes('你'), `章节 ${cid} 导读缺少第二人称「你」: ${description}`)
    assert.doesNotMatch(name, /[！!]/, `章节 ${cid} 标题不应含感叹号: ${name}`)
    assert.doesNotMatch(description, /[！!]/, `章节 ${cid} 导读不应含感叹号: ${description}`)
    assert.doesNotMatch(name, ROBOT_PREFIX, `章节 ${cid} 标题不应含机器人编号: ${name}`)
    assert.doesNotMatch(name, ORDINAL_PREFIX, `章节 ${cid} 标题不应含重复章序或结局前缀: ${name}`)
    assert.ok(!BLAND_TITLES.has(name), `章节 ${cid} 仍为平淡旧标题: ${name}`)
    assert.doesNotMatch(description, PUZZLE_MARK, `章节 ${cid} 导读不应含谜题标记: ${description}`)
    assert.doesNotMatch(description, /^结局/, `章节 ${cid} 导读不应含结局剧透: ${description}`)
  }
  assert.ok(titleLengths.size >= 5, `章节标题长度应有至少 5 种变化以打破雷同，当前仅 ${titleLengths.size} 种`)
})

test('走查2 剧本杀章节文案：结局章（含乐队重聚无前缀结局）一律不被覆盖', () => {
  const endingSamples = [
    { id: 9913014, topicId: 9913001, name: '结局 · 封海 · 烟墩再明', description: '原结局文案' },
    { id: 9915161, topicId: 9915101, name: '结局 · 第二次日出', description: '原结局文案' },
    { id: 9914715, topicId: 9914701, name: '下一次仍可缺席', description: '“下次想试的时候，再一起定吗？”' },
    { id: 9914719, topicId: 9914701, name: '备注一起转发', description: '这一次，说明跟着文件一起走。' },
  ]
  for (const ch of endingSamples) {
    assert.equal(storyCopy.lookupChapterCopy(ch, 0, ch.topicId), null, `结局章 ${ch.id} 不应被替换`)
  }
})

test('走查2 五声线主题导读：覆盖全部 20 套主题与 5 种风格声线，轻喜/治愈声线禁用阴沉侦探套话', () => {
  assert.deepEqual(Object.keys(storyCopy.TOPIC_INTROS).sort(), EXPECTED_TOPICS.slice().sort())
  const voicesSeen = new Set()
  const GLOOMY_CLICHE = /尘封|悄然|暗藏猫腻|步步逼近|幕后真身|水落石出/
  for (const [tid, intro] of Object.entries(storyCopy.TOPIC_INTROS)) {
    assert.ok(intro.voice && storyCopy.VOICE_PROFILES[intro.voice], `主题 ${tid} 缺少有效声线`)
    voicesSeen.add(intro.voice)
    assert.ok(intro.tagline && intro.tagline.length >= 10 && intro.tagline.length <= 24, `主题 ${tid} tagline 长度异常(${intro.tagline.length}): ${intro.tagline}`)
    assert.ok(intro.storyIntro && intro.storyIntro.length >= 40 && intro.storyIntro.length <= 75, `主题 ${tid} storyIntro 长度异常(${intro.storyIntro.length}): ${intro.storyIntro}`)
    assert.doesNotMatch(intro.tagline, /[！!]/, `主题 ${tid} tagline 不应含感叹号: ${intro.tagline}`)
    assert.doesNotMatch(intro.storyIntro, /[！!]/, `主题 ${tid} storyIntro 不应含感叹号: ${intro.storyIntro}`)
    if (intro.voice === 'comedy_roast' || intro.voice === 'whimsical_cozy') {
      assert.doesNotMatch(intro.storyIntro, GLOOMY_CLICHE, `轻喜/治愈主题 ${tid} 导读不应含阴沉套话`)
      for (const ch of storyCopy.TOPIC_CHAPTERS[tid]) {
        assert.doesNotMatch(ch.name, GLOOMY_CLICHE, `轻喜/治愈章节 ${ch.id} 标题不应含阴沉套话`)
        assert.doesNotMatch(ch.description, GLOOMY_CLICHE, `轻喜/治愈章节 ${ch.id} 导读不应含阴沉套话`)
      }
    }
  }
  assert.equal(voicesSeen.size, 5, '应完整覆盖 5 大声线分类')
  const distinctLabels = new Set(Object.values(storyCopy.TOPIC_INTROS).map((x) => x.voiceLabel))
  assert.equal(distinctLabels.size, 20, '20 套主题应各自拥有独立的写作风格人格标签')
  assert.equal(storyCopy.lookupTopicIntro('9913401').voice, 'comedy_roast')
  assert.equal(storyCopy.lookupTopicIntro('9914601').voice, 'whimsical_cozy')
  assert.equal(storyCopy.lookupTopicIntro('9914701').voice, 'youth_band')
  assert.equal(storyCopy.lookupTopicIntro('9913201').voice, 'vintage_cinema')
  assert.equal(storyCopy.lookupTopicIntro('9915101').voice, 'hardcore_thriller')
})

test('走查2 剧本杀章节文案：详情页 Story Tab 与 Route Tab 立即生效且支持无 id 下标兜底', () => {
  const config = loadTopicPage({ globalData: {}, getImgUrl: (v) => v })
  const page = {
    _topicId: '9915101',
    data: { id: '9915101' },
    formatTimeToChinese: () => '30分钟',
  }
  const chapters = config.processChaptersList.call(page, [
    { id: 9915111, name: 'A1 最后的广播', description: '旧文案', templateCount: 2, totalTime: 1800, nodes: [] },
    { id: 9915112, name: 'A2 被删除的记录', description: '旧文案2', templateCount: 2, totalTime: 1800, nodes: [] },
    { id: 9915161, name: '结局 · 第二次日出', description: '原结局', templateCount: 0, totalTime: 0, nodes: [] },
  ], '')

  assert.equal(chapters[0].name, '红警03:21')
  assert.match(chapters[0].chapLabel, /红警03:21/)
  assert.ok(chapters[0].description.includes('你眼前的7号传感器却亮起刺目红警'))
  assert.equal(chapters[1].name, '倒置的档案')
  assert.equal(chapters[2].name, '结局 · 第二次日出')
  assert.equal(chapters[2].isEnding, true)

  const cards = chapterCards.buildChapterCards(chapters, '', (v) => v)
  assert.equal(cards.length, 2)
  assert.equal(cards[0].name, '红警03:21')
  assert.equal(cards[0].description, chapters[0].description)

  const storyCards = motion.buildStoryCards({ productType: 1, chaptersList: chapters.slice(0, 2) }, [])
  assert.equal(storyCards[0].title, '红警03:21')
  assert.equal(storyCards[0].excerpt, chapters[0].description)

  // 无 id 时按 topicId + 下标兜底
  const fallbackHit = storyCopy.lookupChapterCopy({ name: '到底哪一版', description: '旧' }, 0, '9914701')
  assert.equal(fallbackHit.name, '四份“最终版”')
})

test('走查2 SQL 迁移文件：幂等精确更新 68 个非结局章、含预检回读注释且与前端文案一致', () => {
  const sqlPath = path.join(REPO_ROOT, 'sql/migration_20261203_zoucha2_20topics_chapters_jubensha.sql')
  assert.ok(fs.existsSync(sqlPath), '缺少 SQL 迁移文件')
  const sql = fs.readFileSync(sqlPath, 'utf8')
  assert.match(sql, /只读预检/)
  assert.match(sql, /回读校验/)

  const updates = sql.match(/^UPDATE cms_topic_chapter SET /gm) || []
  assert.equal(updates.length, 68, 'UPDATE 语句应精确为 68 条')

  for (const [cid, entry] of Object.entries(storyCopy.CHAPTER_COPY_BY_ID)) {
    const pattern = new RegExp(
      `UPDATE cms_topic_chapter SET name = '${entry.name}', description = '${entry.description.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}' WHERE id = ${cid} AND topic_id = ${entry.topicId};`
    )
    assert.match(sql, pattern, `SQL 缺少或不一致的章节 ${cid}`)
  }

  for (const endingId of ['9913014', '9914715', '9914719', '9915161']) {
    assert.doesNotMatch(sql, new RegExp(`WHERE id = ${endingId}\\b`), `SQL 不应更新结局章 ${endingId}`)
  }
})
