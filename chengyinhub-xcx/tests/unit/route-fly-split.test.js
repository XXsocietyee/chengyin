'use strict'
// 飞越地图拆成两半：布局留在 pages/play，镜头和时间线跟组件在 playkit。两边都有的几条算法必须是同一份字
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.join(__dirname, '../..')
const LAY = require('../../pages/play/utils/route-fly.js')
const CAM = require('../../pages/playkit/components/route-fly/timeline.js')

test('两边都有的算法逐字相同', () => {
  for (const k of ['routePos', 'routeDist', 'heading']) assert.equal(String(CAM[k]), String(LAY[k]), k)
})
test('组件在 playkit，页面异步引用，占位不渲染；组件不引用 pages/play 的文件', () => {
  const page = JSON.parse(fs.readFileSync(path.join(ROOT, 'pages/play/index.json'), 'utf8'))
  assert.equal(page.usingComponents['cy-route-fly'], '/pages/playkit/components/route-fly/index')
  assert.equal(page.componentPlaceholder['cy-route-fly'], 'cy-kit-hold')
  assert.ok(!fs.existsSync(path.join(ROOT, 'pages/play/components/route-fly/index.js')))
  const dir = path.join(ROOT, 'pages/playkit/components/route-fly')
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/require(?:\.async)?\('([^']+)'\)/g)) {
      const to = path.relative(ROOT, path.resolve(dir, m[1]))
      assert.ok(!to.startsWith('pages/play/'), f + ' → ' + to)
      assert.ok(fs.existsSync(path.join(ROOT, to)), f + ' → ' + to)
    }
  }
})
test('分包没下到：三秒后当作飞完，照常进章；下到了就不碰', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const methods = require('../../pages/play/utils/play-fly.js').methods()
  const run = (comp) => {
    let went = 0
    const page = Object.assign({}, methods, { data: { routeFly: { show: true } }, selectComponent: () => comp, onRouteFlyGo() { went++ } })
    page._flyGuard(); t.mock.timers.tick(3001)
    return went
  }
  assert.equal(run({}), 1)
  assert.equal(run(null), 1)
  assert.equal(run({ seek() {} }), 0)
})
