'use strict'
// AUDIT-SYSTEM(业主 12-09「照原型」):纸本外观用原型的文楷(games.css:812-813 @font-face "CY WenKai")。
// 只在纸本外观载一次(global),失败回落系统楷体;四处纸本字体栈把 CyWenKai 排在 "Kaiti SC" 前。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const pf = require('../../pages/play/utils/paper-font.js')

test('只有纸本外观才载,只载一次,global 注册 CyWenKai(地址填上之后)', () => {
  // 1221 审查 E3:wenkai-sub.woff2 没上传(OSS 404),地址先空着 —— 空 = 不发请求,系统楷体
  pf._reset()
  const calls = []
  const api = { loadFontFace(o) { calls.push(o); o.success() } }
  if (!pf.URL) {
    assert.equal(pf.ensurePaperFont('play look--paper pal--sepia', api), false)
    assert.equal(calls.length, 0, '地址空着不发请求')
    return
  }
  assert.match(pf.URL, /^https:\/\/chengyin-oss\.oss-cn-shanghai\.aliyuncs\.com\//)
  assert.equal(pf.ensurePaperFont('look--stardust pal--x', api), false)
  assert.equal(pf.ensurePaperFont('look--paper-x', api), false, '只认整词 look--paper')
  assert.equal(pf.ensurePaperFont('play look--paper pal--sepia', api), true)
  assert.equal(pf.ensurePaperFont('look--paper', api), false, '只载一次')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].global, true)
  assert.equal(calls[0].family, 'CyWenKai')
  assert.equal(calls[0].source, 'url("' + pf.URL + '")')
  assert.equal(pf._state(), 'loaded')
})

test('载入失败 / 没有 loadFontFace 不抛', () => {
  pf._reset()
  pf.ensurePaperFont('look--paper', { loadFontFace(o) { o.fail() } })
  assert.notEqual(pf._state(), 'loaded')
  pf._reset()
  assert.equal(pf.ensurePaperFont('look--paper', {}), false)
  pf._reset()
})

test('纸本字体栈:CyWenKai 在 "Kaiti SC" 前;外观一换上就调用', () => {
  const stacks = [
    ['pages/play/flow.wxss', '.look--paper { --gk-t-font:'],
    ['pages/play/index.wxss', '.play.look--paper .chfull.is-proto .chh__t,'],
    // theme-settings-1208:正文楷体只在字体「跟随风格」(story-font--hand)时强制,作者选的宋 / 黑 / 粗斜才能生效
    ['pages/play/index.wxss', '.play.look--paper.story-font--hand .chfull.is-proto .chfull__para:not(.chfull__para--wide) {'],
    ['pages/play/index.wxss', '.play.look--paper .chfull.is-proto .chfull__opt-p {'],
    ['pages/playkit/style/gk-looks.wxss', '.gk-look--paper { --gk-t-font:'],
  ]
  stacks.forEach(([f, start]) => {
    const line = read(f).split('\n').find((l) => l.startsWith(start) || l.includes(', ' + start))   // STORY-FLOW 1211:前几章 .chprior__p 并列在同一条规则的前面
    assert.ok(line, f + ' ' + start)
    assert.match(line, /"CyWenKai", "Kaiti SC"/, f + ' ' + start)
  })
  assert.match(read('pages/play/utils/play-look.js'), /paperFont\.ensurePaperFont\(this\.data\.lookClass\);/)
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, '../docs/handoff/xfer-20261208-oss-manifest-audit-system.json'), 'utf8'))
  // 1221 审查 E3:清单里的地址就是要上传到的位置;上传前 pf.URL 空着,上传后必须正好填它
  if (pf.URL) assert.equal(man.base + man.files['assets/xfer-20261208/audit-system/wenkai-sub.woff2'], pf.URL)
  assert.ok(fs.existsSync(path.join(ROOT, '../assets/xfer-20261208/audit-system/wenkai-sub.woff2')))
})
