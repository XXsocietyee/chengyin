const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const ROOT = path.resolve(__dirname, '../..')
const ENTRY_PATHS = ['app.js', 'pages', 'components', 'subpackageA', 'subpackageP3', 'subpackageRoam', 'utils']
const SKIP_DIRS = new Set(['ec-canvas', 'miniprogram_npm', 'tests', 'scripts'])

function jsFiles(entry) {
  const absolute = path.join(ROOT, entry)
  if (!fs.existsSync(absolute)) return []
  const stat = fs.statSync(absolute)
  if (stat.isFile()) return absolute.endsWith('.js') ? [absolute] : []
  return fs.readdirSync(absolute, { withFileTypes: true }).flatMap(item => {
    if (item.isDirectory() && SKIP_DIRS.has(item.name)) return []
    return jsFiles(path.relative(ROOT, path.join(absolute, item.name)))
  })
}

// 唯一例外(lead 1220 要的真机可筛日志):开发版 Skyline 诊断打 wx:for 数据源路径。路径只取自 for-src.js 的
// 冻结字面量清单(代码标识符,不是数据),下面的单测逐条核对清单内容;别的第二参数仍然一律不许。
const EXCEPTIONS = [{ file: 'pages/play/utils/story-sky.js', line: "if (!Array.isArray(v)) { seen[src] = 1; console.info('[sky-diag] for-undefined', src); }" },
  // lead 1221 P0 临时:内嵌分类诊断,第二参数只有布尔与固定枚举(skyline-wp-b-1220 单测逐键核对)
  { file: 'pages/play/utils/kit-open-diag.js', line: "const out = () => { console.info('[sky-diag] kit-open', Object.assign({}, rec)); };" }]

test('for-undefined 诊断的第二参数只来自冻结的标识符路径清单', () => {
  const list = require(path.join(ROOT, 'pages/play/utils/for-src.js'))
  assert.ok(Object.isFrozen(list) && list.length > 0)
  for (const s of list) assert.match(s, /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/, s)
  const src = fs.readFileSync(path.join(ROOT, 'pages/play/utils/story-sky.js'), 'utf8')
  assert.match(src, /const FOR_SRC = require\('\.\/for-src\.js'\);/)
  assert.match(src, /for \(const src of FOR_SRC\) \{/)
  assert.equal(src.split('\n').filter((l) => l.includes("console.info('[sky-diag] for-undefined'")).length, 1)
})

test('生产代码 console 只能输出固定标签，禁止异常/响应/身份等动态值进入开发者日志', () => {
  const violations = []
  for (const file of ENTRY_PATHS.flatMap(jsFiles)) {
    const relative = path.relative(ROOT, file)
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/)
    lines.forEach((line, index) => {
      const source = line.trim()
      if (!source || source.startsWith('//') || !/console\.(?:log|warn|error|info|debug)\s*\(/.test(source)) return
      if (EXCEPTIONS.some((e) => e.file === relative.split(path.sep).join('/') && e.line === source)) return
      // 固定字符串标签可用于定位故障；任何第二参数、拼接或对象都可能把 URL、token、
      // openid、手机号、服务端响应或堆栈带进微信开发者日志。
      if (!/console\.(?:log|warn|error|info|debug)\s*\(\s*(['"])(?:\\.|(?!\1).)*\1\s*\)\s*;?/.test(source)) {
        violations.push(`${relative}:${index + 1}`)
      }
    })
  }
  assert.deepEqual(violations, [], `发现动态 console 输出:\n${violations.join('\n')}`)
})
