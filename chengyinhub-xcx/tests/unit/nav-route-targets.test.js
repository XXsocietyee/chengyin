const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

/**
 * 导航目标页面必须真实存在于 app.json。
 *
 * 为什么要有这道门禁:2026-08-07 主包瘦身把 19 个页面目录搬进分包
 * (pages/member/order → subpackageMember/order 等)。此前**没有任何东西**检查
 * `wx.navigateTo({url:'/pages/...'})` 指向的页面还在不在 —— 死链门禁管的是
 * wxml 的事件绑定有没有对应方法,管不到导航目标。
 *
 * 而这类断裂的表现是「点了没反应」:navigateTo 到不存在的页面会 fail,
 * 绝大多数调用点没写 fail 回调 ⇒ 用户侧静默、日志里也没有,
 * 跟 memory 里「{ok:true} ≠ 真跳过去了」是同一类坑。
 *
 * ⚠️ 它守的是「路径存在」,不是「跳过去好用」—— 后者静态检查证明不了。
 */

const ROOT = path.resolve(__dirname, '../..')
const knownRoutes = require('../helpers/known-routes')
// 只看页面路径:/pages/xxx 或 /subpackageXxx/yyy。/api/... 之类一律不是导航目标。
// url 是 wx API 常用字段；path/focusPath 是搜索等导航数据的真实消费入口。
const PAGE_TARGET = /\b(url|path|focusPath)\s*:\s*(['"`])(\/(?:pages|subpackage[A-Za-z0-9]*)\/[^'"`]*)/g
const SKIP_DIRS = new Set(['node_modules', 'miniprogram_npm', '.git', '.serena', 'docs', 'scripts', '.mcp-artifacts', '.impeccable'])
const EXPECTED_DYNAMIC_NAV = []

function sourceFiles() {
  const out = []
  const walk = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name)); continue }
      if (/\.(js|wxml)$/.test(e.name)) out.push(path.join(dir, e.name))
    }
  }
  walk(ROOT)
  return out
}

/** @returns {{hits: Array, dynamic: Array}} hits=可静态判定的;dynamic=拼接的,必须进显式盘点 */
function collect(sources) {
  const hits = [], dynamic = []
  const entries = sources || sourceFiles().map((file) => ({
    rel: path.relative(ROOT, file),
    source: fs.readFileSync(file, 'utf8'),
  }))
  for (const { rel, source } of entries) {
    if (rel.startsWith('tests/')) continue
    source.split('\n').forEach((line, i) => {
      if (/^\s*(\/\/|\*|<!--)/.test(line)) return   // 注释里的旧路径不算(搬迁说明会提到)
      for (const m of line.matchAll(PAGE_TARGET)) {
        const field = m[1]
        const raw = m[3]
        const route = raw.split('?')[0]
        // 分包内的静态图片(如 /pages/publish/images/x.jpg,2026-11-22 主包瘦身后随使用方下沉)不是导航目标
        if (/\.(png|jpe?g|gif|svg|webp)$/i.test(route)) continue
        const concatenated = /['"`]\s*\+/.test(line.slice(m.index))
        const afterLiteral = line.slice(m.index + m[0].length + 1)
        // 仅认“字面查询串或空串”，未知后缀及继续拼接仍按动态路径处理。
        const optionalQuery = /^\s*\+\s*\([^?]+\?\s*(['"])\?[^'"]*\1\s*:\s*(['"])\2\s*\)\s*[,}]/.test(afterLiteral)
        // 查询参数可以动态,但路由 path 必须能静态回读；只把 path 本身拼接的列入盘点。
        if (route.includes('${') || (!raw.includes('?') && concatenated && !optionalQuery)) {
          dynamic.push({ rel, line: i + 1, field, raw })
          continue
        }
        hits.push({ rel, line: i + 1, field, route })
      }
    })
  }
  return { hits, dynamic }
}

function assertRoutesExist(routes, hits) {
  const dead = hits.filter(h => !routes.has(h.route))
    .map(h => `${h.rel}:${h.line} ${h.field} → ${h.route}`)
  assert.deepEqual(dead, [],
    '导航指向了 app.json 里不存在的页面 —— 用户点了没反应，且线上零告警')
}

function dynamicKey(item) {
  return `${item.rel}:${item.field}:${item.raw}`
}

function assertDynamicInventory(dynamic, expected = EXPECTED_DYNAMIC_NAV) {
  assert.deepEqual(dynamic.map(dynamicKey).sort(), expected.slice().sort(),
    '动态导航清单发生漂移 —— 新增/改动须人工确认目标并更新显式盘点')
}

test('所有静态导航目标都在 app.json 里真实存在', () => {
  const routes = knownRoutes()
  const { hits } = collect()
  assertRoutesExist(routes, hits)
})

test('这道门禁确实扫到了导航调用(不是零命中的橡皮图章)', () => {
  const { hits } = collect()
  assert.ok(hits.length > 50,
    `只扫到 ${hits.length} 处导航，正则或扫描范围多半失效了 —— 那这条测试恒绿等于没有`)
})

test('动态拼接的导航路径逐条列出,不静默放过', () => {
  const { dynamic } = collect()
  assertDynamicInventory(dynamic)
})

test('negative control：url/path/focusPath 坏路径必须经真实 source scanner 判红', () => {
  const routes = knownRoutes()
  for (const field of ['url', 'path', 'focusPath']) {
    const { hits } = collect([{
      rel: `fixtures/${field}.js`,
      source: `const target = { ${field}: '/pages/this-page-does-not-exist/index' }`,
    }])
    assert.equal(hits.length, 1, `${field} 坏路径必须先被 source scanner 命中`)
    assert.throws(() => assertRoutesExist(routes, hits), {
      name: 'AssertionError',
      message: /导航指向了 app\.json 里不存在的页面/,
    })
  }
})

test('negative control：未盘点的模板串导航必须判红', () => {
  const { dynamic } = collect([{
    rel: 'fixtures/template.js',
    source: 'const target = { url: `/pages/member/${memberId}` }',
  }])
  assert.equal(dynamic.length, 1, '模板串必须先被 source scanner 命中')
  assert.throws(() => assertDynamicInventory(dynamic, []), {
    name: 'AssertionError',
    message: /动态导航清单发生漂移/,
  })
})

test('固定路径的可选查询串仍查路由，路径后缀和追加拼接仍须盘点', () => {
  const route = '/subpackageA/pages/myproject/index'
  const source = (suffix) => [{ rel: 'fixtures/scope.js', source: `wx.redirectTo({ url: '${route}' + ${suffix} });` }]
  const fixed = collect(source("(scope === 'MERCHANT' ? '?scope=MERCHANT' : '')"))
  assert.deepEqual(fixed.dynamic, [])
  assert.equal(fixed.hits[0].route, route)
  assertRoutesExist(knownRoutes(), fixed.hits)
  assert.throws(() => assertRoutesExist(new Set(), fixed.hits), /导航指向了/)
  for (const suffix of ["(scope ? '/detail' : '')", "(scope ? '?scope=MERCHANT' : '') + extra", "unknownSuffix"]) {
    const actual = collect(source(suffix))
    assert.equal(actual.hits.length, 0)
    assert.throws(() => assertDynamicInventory(actual.dynamic, []), /动态导航清单发生漂移/)
  }
})

test('negative control：搬迁前的旧路径必须判红', () => {
  const routes = knownRoutes()
  // 这两个是 2026-08-07 真的搬走了的,拿它们当哨兵:哪天有人把页面搬回主包又忘了这里,也会红
  for (const old of ['/pages/member/order/order', '/pages/roam/session/index']) {
    assert.equal(routes.has(old), false, `${old} 应该已经搬进分包了`)
  }
})

test('退役孤儿页不得重新注册', () => {
  const routes = knownRoutes()
  const retired = [
    '/pages/activity/official-publish/index',
    '/pages/hezuozhe/hezuozhe',
    '/subpackageTemplate/topicdetail/index',
    // 2026-09-06 三端审核孤儿页清理(#10-2):
    '/pages/explore/index',
    '/pages/play/stopwatch/play/index',
    '/pages/merchant/discover/index',
    '/pages/club/dissolution-blockers/index',
    '/pages/publish/biaoqian/biaoqian',
    // 2026-11-22 孤儿页清理:我的模板由 /subpackageA/pages/myproject/index?type=template 取代
    '/subpackageMember/mytemplate/mytemplate',
  ]
  for (const route of retired) {
    assert.equal(routes.has(route), false, `${route} 已退役，不应重新注册`)
  }
})
