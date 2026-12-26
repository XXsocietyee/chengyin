'use strict'
// 手机没有「算边缘」（OES_standard_derivatives）时进场照样演：四套编着色器都过 enter/noder.js。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const E = path.join(__dirname, '../../subpackagePass/enter'), noder = require(path.join(E, 'noder.js'))
const SRC = '#extension GL_OES_standard_derivatives : enable\nprecision highp float;varying float x;void main(){gl_FragColor=vec4(fwidth(x));}'

test('有这项功能：原样不动；没有：不提它，fwidth / dFdx / dFdy 自己给', () => {
  assert.equal(noder({ getExtension: () => ({}) })(SRC), SRC)
  const out = noder({ getExtension: () => null })(SRC)
  assert.doesNotMatch(out, /#extension/)
  ;['#define NODER', '#define fwidth(v)', '#define dFdx(v)', '#define dFdy(v)'].forEach((d) => assert.ok(out.indexOf(d) >= 0 && out.indexOf(d) < out.indexOf('void main')))
})
test('四套编着色器都走这一道，没有一套缺了功能就抛错', () => {
  ;['star-gl.js', 'cyber-gl.js', 'paper-gl.js', 'survival-gl.js'].forEach((f) => {
    const s = fs.readFileSync(path.join(E, f), 'utf8')
    assert.match(s, /shaderSource\(\w, fit\(s\)\)/, f)
    assert.doesNotMatch(s, /OES_standard_derivatives['"]\)\)\s*throw/, f)
  })
  assert.doesNotMatch(fs.readFileSync(path.join(E, 'survival.js'), 'utf8'), /!!o\.gl\.getExtension/)
})
test('用 dFdx 算面朝向的两处另有写法：零向量归一会整片发黑', () => {
  ;['cyber-gl.js', 'paper-glsl.js'].forEach((f) => assert.match(fs.readFileSync(path.join(E, f), 'utf8'), /#ifdef NODER\n[^\n]+\n#else\n[^\n]*dFdx/, f))
})
