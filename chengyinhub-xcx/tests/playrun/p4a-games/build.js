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
    const scenes = {}
    for (const n of names) for (const reduced of [false, true]) {
      scenes[n + (reduced ? '-still' : '')] = { component: true, props: { ...props(n), reduced } }
    }
    fs.writeFileSync(path.join(host, 'demo.js'), 'const scenes = ' + JSON.stringify(scenes) + '\n' +
      'for (const s of Object.values(scenes)) s.wx = { setNavigationBarColor() {}, getStorageSync(key) { if (key === "play_reduced_motion") return s.props.reduced } }\nmodule.exports = { scenes }')
    const page = require(path.join(tool, 'page')).buildPage(host, true)
    if (page.problems.length) console.log('Skyline', [...new Set(page.problems)])
    return page.html
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
}
module.exports = { build }
