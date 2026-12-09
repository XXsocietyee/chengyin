'use strict'
/* pages/play 体积闸(play-package-split-guard ≤ 1950KB):章节门 / 通关卡 chapter-flip 异步分包到 pages/playkit。
 * 钉住新布局:游玩页按 componentPlaceholder 引用、占位与组件根同层同底色、组件只 require playkit 内的副本、play 包留足余量。 */
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

test('chapter-flip 在 pages/playkit,游玩页异步引用并有同层占位', () => {
  const page = JSON.parse(read('pages/play/index.json'))
  assert.equal(page.usingComponents['cy-chapter-flip'], '/pages/playkit/components/chapter-flip/index')
  assert.equal(page.componentPlaceholder['cy-chapter-flip'], 'cy-chapter-flip-hold')
  assert.equal(page.usingComponents['cy-chapter-flip-hold'], '/pages/play/components/chapter-flip-hold/index')
  assert.ok(!fs.existsSync(path.join(ROOT, 'pages/play/components/chapter-flip')))
  const app = JSON.parse(read('app.json'))
  assert.ok(app.preloadRule['pages/play/index'].packages.includes('subpackagePlaykit'), '进游玩页即预下载 playkit')
  const hold = read('pages/play/components/chapter-flip-hold/index.wxss'), cf = read('pages/playkit/components/chapter-flip/index.wxss')
  assert.match(cf, /^\.cf \{ position: fixed; inset: 0; z-index: 130;/m)
  assert.match(cf, /^\.cf--finale \{ z-index: 320; background: var\(--lk-bg, #1F1F21\);/m)
  assert.match(hold, /\.cfh \{ position: fixed; left: 0; top: 0; right: 0; bottom: 0; z-index: 130; background: var\(--lk-bg, #1F1F21\); \}/)
  assert.match(hold, /\.cfh--finale \{ z-index: 320; \}/)
  const comp = JSON.parse(read('pages/playkit/components/chapter-flip/index.json'))
  assert.equal(comp.componentPlaceholder['cy-illus'], 'view')
})

test('chapter-flip 只 require 自己目录与 playkit/utils 的副本(分包间不能互相 require)', () => {
  const dir = 'pages/playkit/components/chapter-flip'
  for (const f of fs.readdirSync(path.join(ROOT, dir)).filter((x) => /\.(js|wxs|wxml)$/.test(x))) {
    const src = read(dir + '/' + f)
    for (const m of src.matchAll(/(?:require\(|src=)['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const target = path.posix.normalize(path.posix.join(dir, m[1]))
      assert.ok(target.startsWith('pages/playkit/'), f + ' → ' + target)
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
