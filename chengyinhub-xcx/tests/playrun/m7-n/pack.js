'use strict'
// 把真的 pages/play（app.wxss、index.wxss、index.wxml 和它 include 的、index.js）当成一个大组件，交给 scripts/dice-shot 编译。
// 只在读文件时换几处：Page 换成 Component、页面特有的标签换成 view、截图工具编不了的无关子组件换成空的（打印名字）。源文件不动。
const fs = require('node:fs'), path = require('node:path')
const at = process.argv.indexOf('--root'), X = at > 0 ? path.resolve(process.argv[at + 1]) : path.join(__dirname, '../../..'),   // --root：拍另一份检出的 chengyinhub-xcx
  PLAY = path.join(X, 'pages/play'), SHOT = path.join(X, 'scripts/dice-shot'), EMPTY = path.join(PLAY, '__empty')
const { buildPage } = require(path.join(SHOT, 'page.js')), { compile } = require(path.join(SHOT, 'compile.js'))
const over = new Map(), read = fs.readFileSync, exists = fs.existsSync, raw = (f) => read(f, 'utf8')
fs.readFileSync = (f, ...a) => (over.has(f) ? over.get(f) : read(f, ...a))
fs.existsSync = (f) => over.has(f) || exists(f)
// 这些和掷骰、正文都没关系，还要整套地图 / 视频 / 相机，直接空着
const SKIP = /^(free-map|cy-scene-|cy-playkit|cy-map-|cy-carol|xmas-|cy-advanced-game|cy-walk-player|cy-team-social|cy-theme-records|cy-ai-score-card|finish-loop|cy-finish-medals|cy-medal-screen|cy-celebrate|cy-privacy-gate|cy-route-fly|cy-play-report)/

function wxmls(f, seen = new Set()) { if (seen.has(f)) return seen; seen.add(f); for (const m of raw(f).matchAll(/<(?:include|import)\s+src="([^"]+)"/g)) wxmls(path.resolve(path.dirname(f), m[1]), seen); return seen }
const shim = (s) => s.replace(/<(\/?)(map|video|swiper|swiper-item|cover-view|cover-image|page-container|img|root-portal|open-data|navigator)(?=[\s>/])/g, '<$1view')
  .replace(/<wxs((?:(?!\/?>)[^>])*)\/>/g, '<wxs$1></wxs>')
// 写在根节点里面的 <template name>，截图工具只认文件最外层的：挪到文件末尾，内容不动
const hoist = (s) => { const own = []; return s.replace(/<template\s+name=[\s\S]*?<\/template>/g, (t) => { own.push(t); return '' }) + '\n' + own.join('\n') }

function build() {
  const files = [...wxmls(path.join(PLAY, 'index.wxml'))], used = new Set(), notes = []
  files.forEach((f) => { const s = hoist(shim(raw(f))); over.set(f, s); for (const m of s.matchAll(/<([a-z][\w-]*)/g)) used.add(m[1]) })
  const json = JSON.parse(raw(path.join(PLAY, 'index.json'))), using = {}
  Object.entries({ [EMPTY + '.json']: '{"component":true}', [EMPTY + '.wxml']: '', [EMPTY + '.js']: 'Component({ options: { virtualHost: true } })' }).forEach(([k, v]) => over.set(k, v))
  const all = Object.assign({}, JSON.parse(raw(path.join(X, 'app.json'))).usingComponents, json.usingComponents)
  Object.entries(all).filter(([t]) => used.has(t)).forEach(([tag, p]) => {
    const base = p[0] === '/' ? path.join(X, p) : path.resolve(PLAY, p)
    if (SKIP.test(tag)) { using[tag] = '/pages/play/__empty'; return }
    try { const demo = path.join(path.dirname(base), 'demo.js'), had = exists(demo); if (!had) over.set(demo, 'module.exports={}'); try { if (path.basename(base) === 'index') compile(path.dirname(base), true) } finally { if (!had) over.delete(demo) } using[tag] = p } catch (e) { notes.push(`空着 <${tag}>：${e.message.split('\n')[0].slice(0, 140)}`); using[tag] = '/pages/play/__empty' }
  })
  over.set(path.join(PLAY, 'index.json'), JSON.stringify({ component: true, usingComponents: using }))
  over.set(path.join(PLAY, 'index.js'), raw(path.join(PLAY, 'index.js')).replace(/^Page\(/m, 'M7N_PAGE('))
  over.set(path.join(PLAY, 'demo.js'), 'module.exports={scenes:{play:{component:true}}}')
  // page{…} 是页面的根，换成组件的根
  const { blank } = require(path.join(SHOT, 'wxss.js')), css = (f) => blank(raw(f)).replace(/(^|[},\s])page(?=\s*[,{])/g, '$1:host')
  const walk = (f) => { if (over.has(f)) return; over.set(f, css(f)); for (const m of blank(raw(f)).matchAll(/@import\s+(?:url\()?["']([^"']+)["']/g)) walk(m[1][0] === '/' ? path.join(X, m[1]) : path.resolve(path.dirname(f), m[1])) }
  walk(path.join(X, 'app.wxss')); walk(path.join(PLAY, 'index.wxss'))
  over.set(path.join(PLAY, 'index.wxss'), '@import "/app.wxss";\n' + over.get(path.join(PLAY, 'index.wxss')))
  const r = buildPage(PLAY, true)
  // 页面的生命周期照小程序的先后叫；wx 里截图工具没有的，给一个什么都不做的
  const head = `<script>${raw(path.join(__dirname, 'inpage.js')).replace(/<\/script/g, '<\\/script')}</script>`
  over.clear()
  const swap = (h, a, b) => { if (!h.includes(a)) throw new Error('dice-shot 变了，找不到：' + a); return h.replace(a, () => b) }
  // 页面上有些属性（max-lines 之类）截图工具没实现：记一条，不停下
  r.html = swap(r.html, 'throw nope(`${v.owner.def.name}：截图工具没实现 <${v.t}> 的 ${k}`)', 'warn(`${v.owner.def.name}：没画 <${v.t}> 的 ${k}`)')
  return { html: r.html.replace('<div id="phone"></div>', '<div id="phone"></div>' + head).replace('M7N_PAGE(', '(M7N.page(Component))('), notes: notes.concat(r.notes.filter((n) => /playrun/.test(n))), problems: r.problems.filter((n) => /playrun/.test(n)) }
}
module.exports = { build, X }
