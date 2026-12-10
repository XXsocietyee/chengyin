'use strict'
/* pages/play 体积闸(play-package-split-guard ≤ 1950KB):章节门 / 通关卡 chapter-flip 异步分包到 pages/playkit。
 * 钉住新布局:游玩页按 componentPlaceholder 引用、组件只 require playkit 内的副本、play 包留足余量。 */
const assert = require('node:assert/strict')
const { zhSource } = require('../helpers/i18n-zh-source.js')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => zhSource(path.join(ROOT, rel))

test('chapter-flip 在 pages/playkit,游玩页按 componentPlaceholder 异步引用', () => {
  const page = JSON.parse(read('pages/play/index.json'))
  assert.equal(page.usingComponents['cy-chapter-flip'], '/pages/playkit/components/chapter-flip/index')
  // 自定义占位须在主包(组件路径门禁),主包 est 不许长;playkit 进游玩页即预下载,门 / 通关卡出现前组件已就绪,占位用 view
  assert.equal(page.componentPlaceholder['cy-chapter-flip'], 'view')
  assert.ok(!fs.existsSync(path.join(ROOT, 'pages/play/components/chapter-flip')))
  const app = JSON.parse(read('app.json'))
  assert.ok(app.preloadRule['pages/play/index'].packages.includes('subpackagePlaykit'), '进游玩页即预下载 playkit')
  const comp = JSON.parse(read('pages/playkit/components/chapter-flip/index.json'))
  assert.equal(comp.componentPlaceholder['cy-illus'], 'view')
})

test('chapter-flip 只 require 自己目录与 playkit/utils 的副本(分包间不能互相 require)', () => {
  const dir = 'pages/playkit/components/chapter-flip'
  for (const f of fs.readdirSync(path.join(ROOT, dir)).filter((x) => /\.(js|wxs|wxml)$/.test(x))) {
    const src = read(dir + '/' + f)
    for (const m of src.matchAll(/(?:require\(|src=)['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const target = path.posix.normalize(path.posix.join(dir, m[1]))
      // 主包的 i18n 运行时(utils/i18n.js)任何分包都可同步 require;禁止的是分包之间互相 require
      assert.ok(target.startsWith('pages/playkit/') || target === 'utils/i18n.js', f + ' → ' + target)
      assert.ok(fs.existsSync(path.join(ROOT, target)) || fs.existsSync(path.join(ROOT, target + '.js')), target)
    }
  }
  const fam = JSON.parse(read('scripts/shared-copies.json')).families.find((x) => x.name === 'chapter-flip-utils')
  assert.deepEqual(fam.copies, ['pages/playkit/utils'])
  for (const f of fam.files) assert.equal(read('pages/playkit/utils/' + f), read('pages/play/utils/' + f), f)
})

test('pages/play 留出 ≥ 25KB 余量', () => {
  const g = require('../../scripts/lib/package-graph.js')
  const kb = g.estimate(g.build())['pages/play'] / 1024
  assert.ok(kb <= 1925, 'pages/play est ' + kb.toFixed(1) + 'KB')
})
