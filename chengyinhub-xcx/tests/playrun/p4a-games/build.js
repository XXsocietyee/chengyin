'use strict'

const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { root, names, props } = require('./cases')

// 用分发器原文件、原路径和组件图，demo 只提供公开题面。原生相机和 XR 仅量外框。
function build() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p4a-'))
  try {
    for (const name of ['components', 'utils', 'behaviors', 'style', 'images', 'assets']) {
      fs.symlinkSync(path.join(root, name), path.join(dir, name), 'dir')
    }
    const place = 'pages/playkit/components/playkit'
    const host = path.join(dir, place)
    fs.mkdirSync(host, { recursive: true })
    for (const base of ['pages', 'pages/playkit', 'pages/playkit/components']) {
      for (const n of fs.readdirSync(path.join(root, base))) {
        const dest = path.join(dir, base, n)
        if (!fs.existsSync(dest)) fs.symlinkSync(path.join(root, base, n), dest)
      }
    }
    fs.cpSync(path.join(root, place), host, { recursive: true })
    const tool = path.join(dir, 'scripts/dice-shot')
    fs.cpSync(path.join(root, 'scripts/dice-shot'), tool, { recursive: true })
    const compiler = path.join(tool, 'wxml.js')
    const xr = fs.readFileSync(path.join(root, place + '-scan/ar/index.wxml'), 'utf8')
    const native = ['camera', ...new Set(xr.match(/xr-[a-z-]+/g))]
    fs.writeFileSync(compiler, fs.readFileSync(compiler, 'utf8')
      .replace('const LEAF', JSON.stringify(native) + '.forEach(tag => BUILTIN.add(tag));\nconst LEAF')
      .replaceAll('path.resolve(path.dirname(f), n.attrs.src', "path.resolve(path.dirname(f), n.attrs.src?.startsWith('/') ? path.join(__dirname, '../..', n.attrs.src) : n.attrs.src")
      .replaceAll('path.resolve(path.dirname(f), a.src', "path.resolve(path.dirname(f), a.src?.startsWith('/') ? path.join(__dirname, '../..', a.src) : a.src"))
    // 这批题的 sheet 没有联动页签。遇到真的 relations 目标仍须补实现才能跑。
    const runtime = path.join(tool, 'runtime.js')
    const tokens = fs.readFileSync(path.join(root, 'style/tokens.wxss'), 'utf8').replace(/\bpage\s*\{/g, '#phone {')
    const source = fs.readFileSync(runtime, 'utf8')
      .replace('const fsUrl =', () => `document.querySelector('#p4a-theme').textContent = units(${JSON.stringify(tokens)})
  const fsUrl =`)
      .replace('const take = (d) => {', `const take = (d) => {
        if (d.relations) {
          for (const key of Object.keys(d.relations)) {
            const target = join(pack.dir, key)
            if (Object.values(PACK.comps).some(c => c.dir + '/index' === target)) throw nope('需要实现组件联动 ' + target)
          }
          def.relations = d.relations
        }`)
      .replace("['properties', 'data', 'observers'", "['relations', 'properties', 'data', 'observers'")
      .replace("['animate', 'clearAnimation', 'applyAnimatedStyle'", `const animations = new Map()
    self.clearAnimation = selector => { for (const a of animations.get(selector) || []) a.cancel(); animations.delete(selector) }
    self.animate = (selector, frames, duration, done) => {
      self.clearAnimation(selector)
      const list = frames.map(({ scale, ...frame }) => scale == null ? frame : { ...frame, transform: 'scale(' + scale + ')' })
      animations.set(selector, [...el.querySelectorAll(selector)].map(e => e.animate(list, { duration, fill: 'forwards' })))
      if (done) vt.setTimeout(() => { if (!inst.dead) done() }, duration)
    }
    ;['applyAnimatedStyle'`)
      .replace("if (k === 'class') el.wxClass(x)", `if (v.t === 'textarea' && k === 'fixed') el.dataset.fixed = String(x)
      else if (v.t === 'page-container' && k === 'custom-style') el.style.cssText = units(x)
      else if (v.t === 'page-container' && ['show','overlay','duration'].includes(k)) el.setAttribute(k, x)
      else if (v.t === 'camera' && ['flash','device-position'].includes(k)) el.setAttribute(k, x)
      else if (k === 'class') el.wxClass(x)`)
    fs.writeFileSync(runtime, source)
    // 内嵌计步和全屏走不同的布局，直接取故事流给宿主的变量。
    const inline = fs.readFileSync(path.join(root, 'pages/play/index.wxss'), 'utf8').match(/\.chfull__kit\s*\{([^}]+)\}/)[1]
    const scenes = {}
    for (const n of names) for (const reduced of [false, true]) {
      scenes[n + (reduced ? '-still' : '')] = { component: true, host: n === 'steps' ? inline : undefined, props: { ...props(n), reduced } }
    }
    fs.writeFileSync(path.join(host, 'demo.js'), 'const scenes = ' + JSON.stringify(scenes) + '\n' +
      'for (const s of Object.values(scenes)) s.wx = { isVKSupport() { return false }, getSetting(o) { o.success({ authSetting: { "scope.camera": false } }) }, setNavigationBarColor() {}, getStorageSync(key) { if (key === "play_reduced_motion") return s.props.reduced } }\n' +
      'for (const s of [scenes.scan, scenes["scan-still"]]) { s.wx.canIUse = key => key === "camera.mode.scanCode"; s.app = { getUserID() { return null }, _loginEpoch: 0 } }\nmodule.exports = { scenes }')
    const page = require(path.join(tool, 'page')).buildPage(host, true)
    if (page.problems.length) console.log('Skyline', [...new Set(page.problems)])
    return page.html.replaceAll(dir, root).replace('<style>', '<style id="p4a-theme"></style><style>')
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
}
module.exports = { build }
