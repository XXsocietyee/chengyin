'use strict'
/* pages/play 体积闸(play-package-split-guard ≤ 1950KB):章节门 / 通关卡 chapter-flip 异步分包到 pages/playkit。
 * 钉住新布局:游玩页按 componentPlaceholder 引用、组件只 require playkit 内的副本、play 包留足余量。 */
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

test('chapter-flip 在 pages/playkit,游玩页按 componentPlaceholder 异步引用', () => {
  const page = JSON.parse(read('pages/play/index.json'))
  assert.equal(page.usingComponents['cy-chapter-flip'], '/pages/playkit/components/chapter-flip/index')
  // 自定义占位须在主包(组件路径门禁),主包 est 不许长;playkit 进游玩页即预下载,门 / 通关卡出现前组件已就绪,占位用 view
  assert.equal(page.componentPlaceholder['cy-chapter-flip'], 'cy-kit-hold')   // 1.06 安卓真机:占位不渲染 slot(章节门底图不裸露)
  assert.ok(!fs.existsSync(path.join(ROOT, 'pages/play/components/chapter-flip')))
  const app = JSON.parse(read('app.json'))
  assert.ok(app.preloadRule['pages/play/index'].packages.includes('subpackagePlaykit'), '进游玩页即预下载 playkit')
  const comp = JSON.parse(read('pages/playkit/components/chapter-flip/index.json'))
  // integ/r17 包体:cy-illus 已挪进 pages/playkit,与 chapter-flip 同包 → 同步引用,不再写异步占位(组件路径门禁:同包占位判红)
  assert.equal(comp.usingComponents['cy-illus'], '/pages/playkit/components/cy-illus/index')
  assert.equal((comp.componentPlaceholder || {})['cy-illus'], undefined)
})

test('chapter-flip 只 require 自己目录、playkit/utils 的副本和主包 utils(分包间不能互相 require)', () => {
  const dir = 'pages/playkit/components/chapter-flip'
  for (const f of fs.readdirSync(path.join(ROOT, dir)).filter((x) => /\.(js|wxs|wxml)$/.test(x))) {
    const src = read(dir + '/' + f)
    for (const m of src.matchAll(/(?:require\(|src=)['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const target = path.posix.normalize(path.posix.join(dir, m[1]))
      assert.ok(target.startsWith('pages/playkit/') || target.startsWith('utils/'), f + ' → ' + target)
      assert.ok(fs.existsSync(path.join(ROOT, target)) || fs.existsSync(path.join(ROOT, target + '.js')), target)
    }
  }
  const fam = JSON.parse(read('scripts/shared-copies.json')).families.find((x) => x.name === 'chapter-flip-utils')
  assert.deepEqual(fam.copies, ['pages/playkit/utils'])
  for (const f of fam.files) assert.equal(read('pages/playkit/utils/' + f), require('../../scripts/gen-shared-copies.js').expectedCopy('pages/playkit/utils/' + f, 'pages/play/utils/' + f), f)
})

test('pages/play 不超过业主同意的估算上限', () => {
  const g = require('../../scripts/lib/package-graph.js')
  const kb = g.estimate(g.build())['pages/play'] / 1024
  // 2026-12-29 业主同意：估算比真打包大约 6%，真打包离微信 2MB 还有约 95KB
  assert.ok(kb <= require('../../scripts/baselines/package-size.json').est.playLimitBytes / 1024, 'pages/play est ' + kb.toFixed(1) + 'KB')
})
