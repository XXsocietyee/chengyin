'use strict'
// 打包前跑：用微信开发者工具自带的 Skyline 模板编译器，把每份 .wxml 编一遍，看产物是不是合法的 JS。
// 只读工具安装包，不开窗口。GitHub 上没有这个编译器，那边由 tests/unit/wxml-node-budget.test.js 数节点。
// 用法：node scripts/skyline-compile-check.js [小程序目录] [app.asar]
const fs = require('fs')
const os = require('os')
const path = require('path')
const vm = require('vm')

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'))
const ASAR = process.argv[3] || '/Applications/wechatwebdevtools.app/Contents/Resources/app.asar'
const PART = ['node_modules', 'glass-easel-template-compiler', 'glass_easel_template_compiler.js']

function compiler() {
  const f = fs.openSync(ASAR, 'r'), read = (at, n) => { const b = Buffer.alloc(n); fs.readSync(f, b, 0, n, at); return b }
  const head = read(0, 16), json = JSON.parse(read(16, head.readUInt32LE(12)).toString('utf8'))
  const e = PART.reduce((n, k) => n.files[k], json), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cy-ge-')), out = path.join(dir, 'ge.js')
  fs.writeFileSync(out, read(8 + head.readUInt32LE(4) + Number(e.offset), e.size)); fs.closeSync(f)
  try { return require(out).TmplGroup } finally { fs.rmSync(dir, { recursive: true }) }
}
function list(dir, out = []) {
  for (const f of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if (/^(node_modules|tests|scripts|test|\..*)$/.test(f.name)) continue
    const p = path.join(dir, f.name); if (f.isDirectory()) list(p, out); else if (/\.(wxml|wxs)$/.test(f.name)) out.push(p)
  }
  return out
}

const TmplGroup = compiler(), group = new TmplGroup(), all = list('.'), bad = []
for (const f of all) group[f.endsWith('.wxs') ? 'addScript' : 'addTmpl'](f.replace(/\.\w+$/, ''), fs.readFileSync(path.join(ROOT, f), 'utf8'))
const pages = all.filter((f) => f.endsWith('.wxml'))
for (const f of pages) try { new vm.Script('(' + group.getTmplGenObject(f.replace(/\.wxml$/, '')) + '\n)') } catch (e) { bad.push(f + '：' + e.message) }
if (!pages.length) bad.push('没找到模板')
console.log(bad.length ? '编不过：\n' + bad.join('\n') : pages.length + ' 份模板都编得过')
process.exitCode = bad.length ? 1 : 0
