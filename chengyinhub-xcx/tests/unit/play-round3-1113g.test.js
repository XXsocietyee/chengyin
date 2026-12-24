const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const pops = require('../../pages/play/utils/play-stage-pops.js')
const { keepNumerals, tidyText } = require('../../pages/play/utils/keep-numerals.js')
const chapterTrail = require('../../pages/play/utils/chapter-trail.js')
const read = (p) => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8')

test('站名只去掉开头序号,不再只剩「1」', () => {
  assert.equal(pops.stationLabel('1 · 老门'), '老门')
  assert.equal(pops.stationLabel('02. 外滩'), '外滩')
  assert.equal(pops.stationLabel('老门'), '老门')
  assert.equal(pops.stationLabel('3'), '3')
  const src = read('pages/play/index.js')
  assert.match(src, /'首达 · ' \+ \(stationLabel\(ordered\[0\]\.name\)/)
  assert.match(src, /const cut = tag\.indexOf\(' · '\)/)
})

test('完成页成就行只在第一个「 · 」处拆开', () => {
  const src = read('pages/play/index.js')
  const fn = src.match(/function achievementRows\(tags, ordered\) \{[\s\S]*?\n\}/)[0]
  const rows = new Function(fn + '; return achievementRows;')()({ 7: '首达 · 老门' }, [{ nodeId: 7, name: '1 · 老门' }])
  assert.equal(rows[0].sub, '老门')
})

test('判定文字:汉字数字不断行、句间双空格并成一个', () => {
  const out = tidyText('拍摄于一九一四年。  门牌清晰')
  assert.equal(out.replace(/⁠/g, ''), '拍摄于一九一四年。门牌清晰')   // 1113h:中文句号后的空格一并去掉
  assert.notEqual(out, '拍摄于一九一四年。门牌清晰')
  assert.equal(keepNumerals('一个人'), '一个人')
  assert.match(read('pages/playkit/components/playkit-photocheck/index.js'), /tidyText\(String\(lastReason/)
  assert.match(read('pages/play/utils/playkit-view.js'), /answerText: seg\.finished \? tidyText\(/)
})

test('答完只留一个「继续」:内嵌时只留故事流那一颗「继续」', () => {
  assert.match(read('pages/playkit/components/playkit-hangman/index.wxml'), /done-tap="\{\{solved && !inline\}\}"/)   // 2026-11-24:整屏点一下继续,不再画钮
  assert.match(read('pages/playkit/components/playkit-qa/index.wxml'), /inline && \(passed \|\| finished \|\| ctaLabel === '继续'\)/)
})

test('结算「继续」不去空故事页:只回看有正文的已完成章', () => {
  assert.equal(chapterTrail.hasReadableStory([{ type: 'node', nodeId: 1 }]), false)
  assert.equal(chapterTrail.hasReadableStory([{ type: 'node', nodeId: 1 }, { type: 'text', content: '后来' }]), true)
  assert.match(read('pages/play/utils/play-stage-pops.js'), /chapterTrail\.hasReadableStory\(/)
})

test('逐字猜词没有题面时用站名', () => {
  assert.match(read('pages/play/index.js'), /picked\.type === 'hangman' && placeNode\) Object\.assign\(picked, hangmanStationText\(picked, this\._solvedPassNode\(placeNode, picked\.solved === true\), stationLabel\(/)
})

test('章节门:说明超长补省略号;章节印已去掉(2026-11-22 业主)', () => {
  const src = read('pages/play/index.js')
  const fn = src.match(/function introLine\(desc\) \{[\s\S]*?\n\}/)[0]
  const introLine = new Function(fn + '; return introLine;')()
  const long = '这是一段很长很长的说明文字它一直写一直写一直写一直写一直写一直写一直写一直写一直写一直写一直写完了吗'
  assert.equal(introLine(long), long.slice(0, 40) + '…')
  assert.equal(introLine('一句话。'), '一句话。')
  const flip = read('pages/playkit/components/chapter-flip/index.js')
  assert.match(flip, /this\._decode\(info, fromEnd \? RM\.READ_RISE_MS : RM\.READ_STAGGER_MS\)/)
  assert.doesNotMatch(flip, /_placeSeal|_buildSeal|SEAL/, '章节印整个去掉')
})

test('浅色纸面:退出叉、打字、答对回执条读外观墨色,暗色外观不变', () => {
  const tokens = read('pages/play/look-tokens.wxss')
  assert.match(tokens, /look--paper\.look-palette--white[^{]*\{ --pk-embed-back:var\(--lk-ink\); --pk-embed-typed:var\(--lk-ink\); --pk-embed-fb-bg:/)
  assert.equal(read('pages/publish/fabu/look-tokens.wxss'), require('../../scripts/gen-shared-copies.js').expectedCopy('pages/publish/fabu/look-tokens.wxss', 'pages/play/look-tokens.wxss'))
  assert.match(read('pages/playkit/components/play-stage/index.wxss'), /\.skin-qadark:not\(\.st--verdict\):not\(\.st--look\) \.st__back \{ --cyb-ink: var\(--pk-embed-back, var\(--cy-color-play-accent\)\)/)   // proto/nav-r7b:有外观(.st--look)时返回钮墨色只跟台面 --gk-ink,题皮不再改
  const qa = read('pages/playkit/components/playkit-qa/index.wxss')
  // 2026-12-07 业主「与 HTML 一模一样」(kitsA):输入框与回执读卡面墨色 --gk-ink(浅色纸面的卡面 token 在 gk-looks.wxss 里就是深色墨),回执是原型 .gres--quiet 的一句话
  assert.match(qa, /\.qa__input \{[\s\S]{0,500}?color: var\(--gk-ink\);/)
  assert.match(qa, /\.qa__fb--ok \{ background: transparent; color: var\(--gk-ink\); \}/)
})

test('拍照检查:新一次尝试与通过都清掉旧的上传失败', () => {
  const pc = read('pages/playkit/components/playkit-photocheck/index.js')
  assert.match(pc, /uploadFail: passed \? '' : this\.data\.uploadFail/)
  assert.match(pc, /busy: false, uploadFail: ''/)   // camera-r7b:整屏取景层(framing)退场
  assert.match(read('pages/playkit/components/playkit-photocheck/index.wxml'), /uploadFail && !verdict && !passed/)
})

test('本局档案照片说明单行省略,不再孤字换行', () => {
  // z54 业主「结局一屏」:照片说明随档案压成一行摘要,摘要两行都单行省略
  assert.match(read('pages/play/index.wxss'), /\.life-arc__s1\{[^}]*white-space:nowrap; overflow:hidden; text-overflow:ellipsis;/)
  assert.match(read('pages/play/index.wxss'), /\.life-arc__s2\{[^}]*white-space:nowrap; overflow:hidden; text-overflow:ellipsis;/)
})
