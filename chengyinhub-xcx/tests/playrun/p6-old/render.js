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

function render(root, [name, route, input, children = {}], width, master) {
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
    if (!depth && route === 'pages/activity/baoming/baoming') {
      def.refreshPaymentState.call({ ...def, data, setData: p => Object.assign(data, p) })
      if (!!data.canPay !== (name === 'checkout')) throw Error('付款前置条件与参与人状态不符')
    }
    if (data.dice && !data.dice.seat) data.dice = { ...data.dice, seat: {} }
    if (base.endsWith('/carol-end/index') && data.msgShow) {
      const to = data.to
      def.methods.setTo.call({ setData: p => Object.assign(data, p) }, { currentTarget: { dataset: { to } } })
    }
    if (!depth && name === 'detail-loaded' && root !== master) {
      const url = read(base + '.js').match(/farImg\.fill\(this, \{ cover: '([^']+)'/)
      data.far = { cover: url[1] }
    }
    if (base.endsWith('/proto-bag/index') && data.show) {
      const inst = { ...def.methods, data, setData: p => Object.assign(data, p) }
      def.observers['bag, lookClass, nodes, city'].call(inst, data.bag, data.lookClass, data.nodes, data.city)
      if (!data.gridItems.some(row => row.id === 'sh-camera')) throw Error('缺少胶片相机')
      if (data.tabs[data.tabIndex].key !== data.tab) throw Error('背包页签错位')
    }
    if (base.endsWith('/cy/agreement-sheet/index') && data.show) {
      def.observers['show, type'].call({ setData: p => Object.assign(data, p) }, data.show, data.type)
      if (data.type !== 'deregister') throw Error('协议类型不符')
    }
    if (name.startsWith('notice') && !depth) data.doc = require(path.join(root, 'utils/agreement-docs')).getDoc('deregister')
    if (base.endsWith('/timeline/index')) {
      def.observers['nodes, mode'].call({ ...def.methods, setData: p => Object.assign(data, p) }, data.nodes, data.mode)
    }
    if (base.endsWith('/cy/sheet/index')) data._render = !!data.show
    const dir = path.dirname(base)
    // 微信模板共享文件作用域内的 WXS。展开器的模板入参需显式带上这些模块。
    const xml = source(base + '.wxml')
    const modules = [...xml.matchAll(/<wxs\b[^>]*\bmodule="(\w+)"/g)].map(m => m[1])
    const scoped = modules.length ? xml.replace(/(<template\s+[^>]*?data="\{\{)/g, '$1' + modules.join(',') + ',') : xml
    if (/\/playkit-(qa|hangman|sort|match|classify|branch|scan|walk)\/index$/.test(base) && data.show) {
      const instance = { ...def.methods, data, properties: data, selectComponent: () => null, setData(patch, done) { Object.assign(data, patch); if (done) done.call(this) } }
      for (const [keys, observe] of Object.entries(def.observers || {})) {
        if (keys.startsWith('show,') && (!base.includes('playkit-scan') || keys === 'show, kind, title')) observe.apply(instance, keys.split(/,\s*/).map(k => data[k]))
      }
    }
    const tree = page(scoped, dir)(data)
    const id = 'c' + (styles.get(base)?.index ?? styles.size)
    if (!styles.has(base)) styles.set(base, { index: styles.size, body: css(base + '.wxss').replaceAll(':host', ':scope') })
    function one(n) {
      if (typeof n === 'string') return esc(n)
      const [tag, a, kids] = n
      if (tag === 'slot') return slots[a.name || ''] || ''
      // 微信的插槽内容用提供内容的组件样式。恢复被嵌套 wx-part 截断的作用域。
      if (tag === 'proto-sheet' && base.endsWith('/proto-bag/index')) {
        // wxml-nodes 会丢掉布尔 false。背包已经有自己的标题。
        if (!xml.includes('head="{{false}}"')) throw Error('背包标题绑定已变')
        a.head = false
      }
      // 减弱动效打开时 morph.wxs 同步加 shm-in，静态展开器不调用 WXS 事件。
      if (base.endsWith('/proto-pop/sheet/index') && data._ready && data.reducedMotion && a.class?.split(' ').includes('shm')) {
        a.class += ' shm-in'
      }
      const attr = (a.hidden ? ' hidden' : '') + ' class="' + esc(a.class || '') + '" style="' + esc(px(a.style || '')) + '"'
      const target = config.usingComponents?.[tag]
      if (target) {
        const pass = {}, inside = {}
        for (const [key, v] of Object.entries(a)) pass[key.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v
        for (const child of kids) {
          const key = child[1]?.slot || ''
          inside[key] = (inside[key] || '') + one(child)
        }
        for (const key of Object.keys(inside)) {
          if (depth) inside[key] = '<wx-part class="' + id + '">' + inside[key] + '</wx-part>'
        }
        const inner = component(resolve(dir, target), { ...pass, ...children[tag] }, inside, depth + 1)
        return '<wx-host' + attr + '>' + inner + '</wx-host>'
      }
      if (tag === 'image') {
        if (typeof a.src === 'string' && a.src.startsWith('data:image/')) return '<img' + attr + ' src="' + esc(a.src) + '">'
        let file = resolve(dir, a.src || '')
        if (name.endsWith('-loaded') && /^https:/.test(a.src)) {
          if (/club-apply-hero-/.test(a.src)) file = path.join(master, 'pages/club/images/club_apply_hero.jpg')
          if (/club_cover_default-/.test(a.src)) file = path.join(master, 'pages/club/images/club_cover_default.png')
          if (/mer1-/.test(a.src)) file = path.join(master, 'subpackageMember/images/mer1.jpg')
        }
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
  const sheets = [...styles.values()].map(({ index, body }) =>
    index === 0 ? body : '@scope (.c' + index + ') to (wx-part) {' + body + '}')
  return '<!doctype html><meta charset="UTF-8"><style>[hidden]{display:none!important}body{margin:0}page,wx-scroll,wx-swiper,wx-swiper-item,wx-input,wx-textarea{display:block}page{min-height:100vh}wx-part,wx-host{display:contents}img[data-mode=aspectFill]{object-fit:cover}img[data-mode=aspectFit]{object-fit:contain}' +
    px(app + sheets.join('\n')) + '</style><page class="theme-dark">' + content + '</page>'
}
const current = path.resolve(__dirname, '../../..')
if (require.main === module) {
  for (const test of Object.values(require('./cases')).flat()) for (const root of [current, process.argv[2]]) {
    try {
      const html = render(root, test, 366, process.argv[2])
      console.log(test[0], html.split('</style>').pop().replace(/<[^>]+>/g, '').slice(0, 50))
    } catch (e) { console.error(test[0], e.message, e.stack.split('\n')[1]); process.exitCode = 1 }
  }
}
module.exports = { render, current }
