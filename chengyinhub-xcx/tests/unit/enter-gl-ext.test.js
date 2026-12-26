'use strict'
// 有的安卓手机少几样显卡功能。缺了只少那一点效果（算边缘也一样，见 enter/noder.js），不许整段不演。
// 真跑一遍在 artifacts-gl/看（all.sh、parts.sh），这里挡住新加的硬要。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.resolve(__dirname, '../..'), HARD = 'OES_standard_derivatives'
// 别的可以问，问到没有要自己换写法
const SOFT = ['EXT_texture_filter_anisotropic', 'KHR_parallel_shader_compile', 'WEBGL_lose_context', 'EXT_shader_texture_lod', 'OES_texture_half_float', 'OES_texture_float']
const files = []
const walk = (d) => fs.readdirSync(path.join(X, d), { withFileTypes: true }).forEach((f) => { const p = d + '/' + f.name; if (f.isDirectory()) { if (f.name !== 'test') walk(p) } else if (/\.js$/.test(f.name)) files.push([p, fs.readFileSync(path.join(X, p), 'utf8')]) })
;['pages/playrun', 'pages/playkit/components', 'subpackagePass/enter', 'subpackagePass/run-passport', 'subpackageMember/signup'].forEach(walk)

test('进场什么功能都不硬要（护照只许硬要算边缘）；名字要在「可以没有」的单子上', () => {
  let n = 0
  files.forEach(([p, s]) => {
    for (const [, name] of s.matchAll(/(?:getExtension|both)\(\s*['"](\w+)['"]/g)) { n += 1; assert.ok(name === HARD || SOFT.includes(name), `${p} 用了 ${name}：没有它的手机也要能演，写好退路再加进单子`) }
    for (const [, name] of s.matchAll(/if\s*\(!\s*\w+\.getExtension\(['"](\w+)['"]\)\)\s*(?:throw|return)/g)) assert.ok(name === HARD && p.startsWith('subpackagePass/run-passport/'), `${p} 硬要 ${name}`)
    for (const [line] of s.matchAll(/^.*#extension.*$/gm)) if (/:\s*require/.test(line)) assert.fail(`${p} 着色器里硬要：${line.slice(0, 120)}`)
  })
  assert.ok(n >= 8, '没扫到东西：' + n)
})
test('借画布烤骰子，收场时画笔要留着：还掉了整块画布就废了', () => {
  const bad = files.filter(([p, s]) => p.startsWith('subpackagePass/enter/') && /createScene\(/.test(s) && /\bS\.free\(\)/.test(s)).map(([p]) => p)
  assert.deepEqual(bad, [])
})
