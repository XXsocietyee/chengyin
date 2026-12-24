'use strict'
// Skyline 的模板编译器（glass-easel）给节点按顺序起短变量名：a、b … Z、A0 …，第 2192 个正好是 if。
// 一份 .wxml 用到它，整份就编成语法错，页面白屏，控制台只有一句 Unexpected token 'if'，没有文件名。
// 开发者工具的 WebView 编译不出这个错。这里照它的起名规则数一遍：节点多了就挪进单独的 .wxml 再 <include>（每份文件各数各的）。
// 数法和工具自带的那份编译器对过全仓 546 份模板：539 份一样，7 份多算 1。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '../..'), IF = 2192

const TOK = /<!--[\s\S]*?-->|<wxs\b(?:"[^"]*"|'[^']*'|[^>"'])*?(?:\/>|>[\s\S]*?<\/wxs>)|<(\/?)([\w-]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g
function tree(src) {
  const root = { tag: '', kids: [] }, up = [root]; let wxs = 0
  for (const m of src.matchAll(TOK)) {
    if (!m[2]) { if (m[0].startsWith('<wxs')) wxs++; continue }
    if (m[1]) { up.pop(); continue }
    const at = m[3].replace(/=\s*(?:"[^"]*"|'[^']*')/g, '=').split(/[\s=]+/).filter(Boolean), n = { tag: m[2], at, kids: [] }
    up[up.length - 1].kids.push(n); if (!m[4]) up.push(n)
  }
  return { root, wxs }
}
/** 返回 { end 这一层数到几, max 连循环里面的最多到几 } */
function walk(list, n, top) {
  let max = n
  const see = (k) => { if (k > max) max = k }
  const one = (e, from) => {
    let k = from
    if (e.tag === 'slot') return k
    if (e.tag === 'include') return k + 1
    if (e.tag === 'template') return k + 2
    const inner = (kids, at) => { const r = walk(kids, at); see(r.max); return r.end }
    const vars = e.at.filter((a) => a.startsWith('slot:')).length
    if (vars) { inner(e.kids, k + 1 + vars * 2 + 1); return k + 1 }   // 插槽带值：自己一层
    return inner(e.kids, k + (e.tag === 'block' && e.at.some((a) => /^wx:(if|elif|else|for)$/.test(a)) ? 0 : 1))
  }
  for (const e of list) {
    if (e.tag === 'template' && e.at.includes('name')) continue
    const cond = e.at.includes('wx:if') ? 2 : 0
    if (e.at.includes('wx:for')) { see(one(e, n + 1 + 5 + cond)); n += 1 } else n = one(e, n + cond)
    see(n)
  }
  return { end: n, max }
}
function names(src) {
  const { root, wxs } = tree(src), out = [walk(root.kids, wxs).max]
  const find = (l) => l.forEach((e) => { if (e.tag === 'template' && e.at.includes('name')) out.push(walk(e.kids, wxs).max); find(e.kids) }); find(root.kids)
  return Math.max(...out)
}

const files = (dir, out = []) => {
  for (const f of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if (/^(node_modules|tests|scripts|test|\..*)$/.test(f.name)) continue
    const p = path.join(dir, f.name); if (f.isDirectory()) files(p, out); else if (f.name.endsWith('.wxml')) out.push(p)
  }
  return out
}

test('每份模板都用不到第 2192 个名字（if）', () => {
  const all = files('.'); assert.ok(all.length > 400, '没扫到模板')
  const over = all.map((f) => [f, names(fs.readFileSync(path.join(ROOT, f), 'utf8'))]).filter((x) => x[1] >= IF)
  assert.deepEqual(over, [], '节点太多，Skyline 里会整页白屏。把一块挪进单独的 .wxml 再 <include>')
})

test('数法：和编译器对过的几种写法', () => {
  const n = (s) => names(s + '<view/>') - names('<view/>')
  assert.deepEqual([
    '<view>{{a}}</view>', '<view><text/><text/></view>', '<view wx:if="{{a}}"/>', '<view wx:if="{{a > 1}}"/><view wx:elif="{{b}}"/><view wx:else/>', '<block><view/></block>', '<block wx:if="{{a}}"><view/></block>',
    '<include src="x"/>', '<template is="x" data="{{a}}"/>', '<slot/>', '<!-- <view/> -->', '<wxs module="m">module.exports = {}</wxs>'].map(n), [1, 3, 3, 5, 2, 3, 1, 2, 0, 0, 1])
  assert.equal(names('<view wx:for="{{a}}" wx:key="k"><text/></view>'), 8)
  assert.ok(names('<view/>'.repeat(IF)) >= IF && names('<view/>'.repeat(IF - 2)) < IF)
})
