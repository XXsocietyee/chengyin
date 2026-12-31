'use strict'
// 用仓库的 WXML 展开器比对定帧。仅加载页面定义，不发请求或运行微信原生控件。
const fs = require('node:fs')
const path = require('node:path')
const { page } = require('../../lib/wxml-nodes')
const read = f => fs.readFileSync(f, 'utf8')
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
const cache = new Map()
function definition(base) {
  if (cache.has(base)) return cache.get(base)
  let def
  global.Page = global.Component = d => { def = d }
  global.Behavior = d => d
  global.getApp = () => ({ globalData: {}, getImgUrl: s => s })
  global.wx = {
    getStorageSync() {}, getDeviceInfo: () => ({ platform: 'devtools' }),
    getWindowInfo: () => ({ windowWidth: 366, windowHeight: 814, statusBarHeight: 24 })
  }
  delete require.cache[require.resolve(base + '.js')]
  require(base + '.js')
  if (!def) throw Error('未注册 ' + base)
  cache.set(base, def)
  return def
}

function render(root, [name, route, input, children = {}], width) {
  const resolve = (dir, file) => file.startsWith('/') ? path.join(root, file) : path.resolve(dir, file)
  const px = s => s.replace(/(-?[\d.]+)rpx/g, (_, n) => Number(n) * width / 750 + 'px')
  const css = file => fs.existsSync(file) ? read(file).replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@import\s+['"]([^'"]+)['"]\s*;?/g, (_, p) => css(resolve(path.dirname(file), p))) : ''
  const styles = new Map()
  function source(file) {
    return read(file).replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(?:include|import)\s+src="([^"]+)"\s*\/>/g, (_, p) => source(resolve(path.dirname(file), p)))
  }
  function component(base, props, slots, depth) {
    if (depth > 20) throw Error('组件递归 ' + base)
    const def = definition(base)
    const config = JSON.parse(read(base + '.json'))
    const data = { ...def.data }
    for (const [k, v] of Object.entries(def.properties || {})) data[k] = v?.value
    Object.assign(data, { statusBarHeight: 24, navBarHeight: 44 }, props)
    if (data.dice && !data.dice.seat) data.dice = { ...data.dice, seat: {} }
    if (name === 'notice' && !depth) data.doc = require(path.join(root, 'utils/agreement-docs')).getDoc('deregister')
    if (base.endsWith('/timeline/index')) {
      def.observers['nodes, mode'].call({ ...def.methods, setData: p => Object.assign(data, p) }, data.nodes, data.mode)
    }
    if (base.endsWith('/cy/sheet/index')) data._render = !!data.show
    const dir = path.dirname(base)
    const tree = page(source(base + '.wxml'), dir)(data)
    const id = 'c' + (styles.get(base)?.index ?? styles.size)
    if (!styles.has(base)) styles.set(base, { index: styles.size, body: css(base + '.wxss').replaceAll(':host', ':scope') })
    function one(n) {
      if (typeof n === 'string') return esc(n)
      const [tag, a, kids] = n
      if (tag === 'slot') return slots[a.name || ''] || ''
      const attr = (a.hidden ? ' hidden' : '') + ' class="' + esc(a.class || '') + '" style="' + esc(px(a.style || '')) + '"'
      const target = config.usingComponents?.[tag]
      if (target) {
        const pass = {}, inside = {}
        for (const [key, v] of Object.entries(a)) pass[key.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v
        for (const child of kids) {
          const key = child[1]?.slot || ''
          inside[key] = (inside[key] || '') + one(child)
        }
        const inner = component(resolve(dir, target), { ...pass, ...children[tag] }, inside, depth + 1)
        return '<wx-host' + attr + '>' + inner + '</wx-host>'
      }
      if (tag === 'image') {
        const file = resolve(dir, a.src || '')
        const src = a.src && fs.existsSync(file) && fs.statSync(file).isFile()
          ? 'data:image/' + (file.endsWith('.svg') ? 'svg+xml' : path.extname(file).slice(1)) + ';base64,' + fs.readFileSync(file).toString('base64') : ''
        return '<img' + attr + (src ? ' src="' + src + '"' : '') + ' data-mode="' + esc(a.mode) + '">'
      }
      const html = ({ view: 'div', text: 'span', 'scroll-view': 'wx-scroll', button: 'button' })[tag] || 'wx-' + tag
      return '<' + html + attr + '>' + (tag === 'input' || tag === 'textarea' ? esc(a.value || a.placeholder || '') : kids.map(one).join('')) + '</' + html + '>'
    }
    return '<wx-part class="' + id + '">' + tree.map(one).join('') + '</wx-part>'
  }
  const entry = route.endsWith('/xmas-finale/index')
    ? resolve(root, require(path.join(root, 'pages/play/index.json')).usingComponents['xmas-finale']) : path.join(root, route)
  const content = component(entry, input, {}, 0)
  const app = css(path.join(root, 'app.wxss'))
  const sheets = [...styles.values()].map(({ index, body }) => '@scope (.c' + index + ') to (wx-part) {' + body + '}')
  return '<!doctype html><meta charset="UTF-8"><style>[hidden]{display:none!important}body{margin:0}page,wx-scroll,wx-swiper,wx-swiper-item,wx-input,wx-textarea{display:block}page{min-height:100vh}wx-part,wx-host{display:contents}img[data-mode=aspectFill]{object-fit:cover}img[data-mode=aspectFit]{object-fit:contain}' +
    px(app + sheets.join('\n')) + '</style><page class="theme-dark">' + content + '</page>'
}
const current = path.resolve(__dirname, '../../..')
if (require.main === module) {
  for (const test of Object.values(require('./cases')).flat()) for (const root of [current, process.argv[2]]) {
    try {
      const html = render(root, test, 366)
      console.log(test[0], html.split('</style>').pop().replace(/<[^>]+>/g, '').slice(0, 50))
    } catch (e) { console.error(test[0], e.message, e.stack.split('\n')[1]); process.exitCode = 1 }
  }
}
module.exports = { render, current }
