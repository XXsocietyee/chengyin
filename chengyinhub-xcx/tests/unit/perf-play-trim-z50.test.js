'use strict'
// z50 体积闸(pages/play ≤ 1925KB):结算分享卡 route-card / route-card-map 搬到 pages/playkit,结算时 require.async 再走原流程。
// 行为不变:_routeCardFile 仍同步清空;模块取不回(含基础库没有 require.async)走原有「失败 + 连线图 + 重试」兜底。
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const root = path.join(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')
const graph = require('../../scripts/lib/package-graph.js')

test('分享卡两个模块只在 playkit,游玩页只按需 require.async,且经 require.async 计入 playkit 体积', () => {
  const js = read('pages/play/index.js')
  const g = graph.build()
  for (const f of ['route-card.js', 'route-card-map.js']) {
    assert.ok(!fs.existsSync(path.join(root, 'pages/play/utils', f)))
    assert.doesNotMatch(js, new RegExp("require\\('\\./utils/" + f.replace('.', '\\.') + "'\\)"))
    assert.match(js, new RegExp("require\\.async\\('\\.\\./playkit/utils/" + f.replace('.', '\\.') + "'\\)"))
    const rel = 'pages/playkit/utils/' + f
    assert.equal(g.files.get(rel).owner, 'pages/playkit')
    assert.ok(g.shipped.has(rel))
  }
  assert.match(js, /const rcKit = \(\) => \{ try \{ return Promise\.all\(/)
})

function run(kit) {
  const js = read('pages/play/index.js')
  const src = js.slice(js.indexOf('  _startRouteCard() {'), js.indexOf('  onRouteMapUpdated()'))
  const fn = new Function('routeCardMap', 'routeCard', 'wx', 'setTimeout', 'rcKit', 'return ({' + src + '})._startRouteCard;')(
    { includePoints: (r) => r, styleFor: () => ({}), polyline: () => [] }, {}, {}, setTimeout, kit)
  let thumbs = 0
  const page = { data: { finishSnap: '' }, _routeCardFile: 'old.jpg', _captureFinishArtwork: () => ({}), _isFinishArtworkCurrent: () => true,
    _routeCardModel: () => ({ route: [{ lat: 31, lng: 121 }] }), paintRouteThumb() { thumbs++ }, setData(p) { Object.assign(this.data, p) } }
  fn.call(page)
  return { page, thumbs: () => thumbs }
}

test('分包取不回 / 基础库没有 require.async:同步清旧文件,走原失败兜底', async () => {
  for (const kit of [() => Promise.reject(new Error('load failed')), () => { try { throw new TypeError('no require.async') } catch (e) { return Promise.reject(e) } }]) {
    const h = run(kit)
    assert.equal(h.page._routeCardFile, '')
    await new Promise((r) => setImmediate(r))
    assert.deepEqual(h.page.data.routeCard, { on: true, ready: false, error: true })
    assert.equal(h.thumbs(), 1)
  }
})

test('模块取回后走原流程(点数不足照旧收起);取回前不提前写卡片状态', async () => {
  const h = run(() => Promise.resolve())
  assert.equal(h.page.data.routeCard, undefined)
  await new Promise((r) => setImmediate(r))
  assert.deepEqual(h.page.data.routeCard, { on: false, ready: false })
})
