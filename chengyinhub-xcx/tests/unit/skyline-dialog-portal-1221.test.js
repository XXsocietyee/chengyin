'use strict'
/* 真机 z38 Skyline Q79a(乐队重聚 st4 拍照):提交后「照片模型处理」单独同意弹窗开在整屏取景面板后面(只露标题和 ×);
 * 拍照玩法里的「⋯」选项菜单同样被压在取景面板下。
 * 原因:Skyline「z-index 不支持层叠上下文,只对兄弟节点生效」(skyline/wxss.html);modal.show 走的 cy-modal-host 在页面 .play 根里,
 * 整屏玩法宿主 cy-playkit#playKit 是页根上更靠后的兄弟;「⋯」是玩法组件里的 cy-option-sheet,与取景面板同在玩法子树里。
 * 修法:cy-modal-host(proto-pop / cy-modal / cy-danger-confirm 三条路一起)与 cy-sheet(cy-option-sheet 及玩法里直接用的面板都随它)整块包 <root-portal enable="{{_sky}}">,
 * 官方 root-portal「使整个子树从页面中脱离出来,类似于在 CSS 中使用 fixed position 的效果。主要用于制作弹窗、弹出层等」,
 * 渲染框架支持 Skyline / WebView,基础库 2.25.2 起(enable 2.26.1 起)。WebView 上 enable=false 不脱离,原样。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

test('cy-modal-host:整块包在 root-portal 里,只在 Skyline 脱离到页根', () => {
  const wxml = read('components/cy/modal-host/index.wxml').replace(/<!--[\s\S]*?-->/g, '').trim()
  assert.ok(wxml.startsWith('<root-portal enable="{{_sky}}">') && wxml.endsWith('</root-portal>'))
  assert.equal((wxml.match(/<root-portal\b/g) || []).length, 1, '不套娃')
  assert.match(read('components/cy/modal-host/index.js'), /attached\(\) \{ if \(this\.renderer === 'skyline'\) this\.setData\(\{ _sky: true \}\); \}/)
})

test('cy-sheet:wxs 之后整块包在 root-portal 里(_sky 来自 reduced-motion behavior);cy-option-sheet 随 cy-sheet 一起,自己不再包', () => {
  const wxml = read('components/cy/sheet/index.wxml').replace(/<!--[\s\S]*?-->/g, '').replace(/<wxs [^>]*\/>\s*/g, '').trim()
  assert.ok(wxml.startsWith('<root-portal enable="{{_sky}}">') && wxml.endsWith('</root-portal>'))
  assert.equal((wxml.match(/<root-portal\b/g) || []).length, 1)
  assert.match(read('components/cy/sheet/index.js'), /behaviors: \[reducedMotionBehavior,/)
  assert.match(read('behaviors/reduced-motion.js'), /if \(this\.renderer === 'skyline'\) this\.setData\(\{ _sky: true \}\)/)
  const os = read('components/cy/option-sheet/index.wxml')
  assert.doesNotMatch(os, /root-portal/, '外层 option-sheet 再包会套娃')
  assert.match(os, /^<cy-sheet\b/)
})

test('modal-host 三条渲染路(主题 proto-pop / cy-modal / 危险写三段式)都在同一个 root-portal 里', () => {
  const wxml = read('components/cy/modal-host/index.wxml')
  const open = wxml.indexOf('<root-portal'), close = wxml.lastIndexOf('</root-portal>')
  for (const tag of ['<proto-pop', '<cy-modal ', '<cy-danger-confirm']) {
    const i = wxml.indexOf(tag)
    assert.ok(i > open && i < close, tag)
  }
})

test('Skyline 标记只在 renderer === skyline 时置真(WebView 的 enable 恒为 false)', () => {
  for (const c of ['modal-host']) {
    let config = null
    const src = read(`components/cy/${c}/index.js`)
    const fn = new Function('Component', 'require', 'getApp', 'wx', src)
    try { fn((o) => { config = o }, () => ({}), () => ({ globalData: {} }), {}) } catch (e) { /* 依赖缺省:只要拿到 config */ }
    assert.ok(config, c + " 能载入")
    for (const renderer of ['webview', 'skyline']) {
      const patches = []
      const self = { renderer, data: {}, setData(p) { patches.push(p) } }
      config.lifetimes.attached.call(self)
      assert.deepEqual(patches, renderer === 'skyline' ? [{ _sky: true }] : [], `${c} @ ${renderer}`)
    }
  }
})
