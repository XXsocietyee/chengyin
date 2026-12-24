'use strict'
// 验收台：真的票夹页（subpackageMember/signup）和真的故事页（pages/play）在同一张网页里跑，中间用假的 wx 换页。
// 借 chengyinhub-xcx/scripts/dice-shot 的小运行时（真 wxml、wxss、js，假时钟），在一棵影子目录里给它补几样：页面、多页、少几个接口就当没有。
// 故事页用不到的玩法组件换成空壳；掷骰那一屏、路线地图、章节门是真的。
//   build(影子目录) → 网页
const fs = require('fs'), path = require('path')
const X = path.resolve(process.env.ENTER_XCX || path.join(__dirname, '../../../chengyinhub-xcx'))   // 换成别的那份代码就能和起点比
const link = (from, to) => fs.symlinkSync(from, to)
const REAL = /^\/?(pages\/playrun\/|pages\/playkit\/components\/(route-fly|chapter-flip)\/)/

const PAGE = `
const __life = ['onLoad','onShow','onReady','onHide','onUnload'];
const Page = (c) => { const m = {}, own = {}; Object.keys(c).forEach((k) => { if (k === 'data') return; if (typeof c[k] === 'function') m[k] = c[k]; else own[k] = c[k]; });
  Component({ data: c.data, methods: m, lifetimes: { created() { Object.assign(this, own); Object.defineProperty(this, 'renderer', { value: 'webview' }); ['applyAnimatedStyle', 'getOpenerEventChannel'].forEach((k) => { this[k] = () => ({ on() {}, emit() {} }); }); }, attached() { const p = wx.PAGES[wx.PAGES.length - 1]; p.self = this; this.route = p.route; this.options = p.options; if (m.onLoad) this.onLoad(p.options); if (m.onShow) this.onShow(); }, ready() { if (m.onReady) this.onReady(); }, detached() { if (m.onUnload) this.onUnload(); } } }); };
`

function shadow(dir) {
  fs.rmSync(dir, { recursive: true, force: true })
  const real = { '': ['pages', 'subpackageMember', 'scripts', 'components'], pages: ['play'], 'pages/play': ['index.js', 'index.json'], subpackageMember: ['signup'], 'subpackageMember/signup': ['index.js', 'index.json'], components: [] }
  const go = (rel) => { fs.mkdirSync(path.join(dir, rel), { recursive: true }); fs.readdirSync(path.join(X, rel)).forEach((f) => { if (!(real[rel] || []).includes(f)) link(path.join(X, rel, f), path.join(dir, rel, f)) }) }
  Object.keys(real).forEach((r) => { if (r !== 'components') go(r) })
  link(path.join(X, 'components'), path.join(dir, 'components'))
  // 空壳
  const stub = path.join(dir, 'stub'); fs.mkdirSync(stub)
  fs.writeFileSync(path.join(stub, 'index.json'), '{"component":true}'); fs.writeFileSync(path.join(stub, 'index.wxml'), '<slot />'); fs.writeFileSync(path.join(stub, 'index.js'), 'Component({ methods: {} })')
  ;['pages/play', 'subpackageMember/signup'].forEach((r) => {
    const j = JSON.parse(fs.readFileSync(path.join(X, r, 'index.json'), 'utf8')); j.component = true; delete j.componentPlaceholder
    if (r === 'pages/play') Object.keys(j.usingComponents).forEach((k) => { if (!REAL.test(j.usingComponents[k])) j.usingComponents[k] = '/stub/index' })
    else ['cy-toast', 'cy-loading-mask', 'cy-modal-host', 'cy-dot-qr', 'cy-illus', 'cy-empty', 'cy-state-shell', 'cy-skeleton', 'cy-tabs'].forEach((k) => { j.usingComponents[k] = '/stub/index' })
    fs.writeFileSync(path.join(dir, r, 'index.json'), JSON.stringify(j)); fs.writeFileSync(path.join(dir, r, 'index.js'), PAGE.replace(/\n/g, ' ') + fs.readFileSync(path.join(X, r, 'index.js'), 'utf8'))
  })
  // 小运行时：抄一份再补
  const sc = path.join(dir, 'scripts'); fs.mkdirSync(sc); fs.cpSync(path.join(X, 'scripts/dice-shot'), path.join(sc, 'dice-shot'), { recursive: true })
  const fix = (f, list) => { const p = path.join(sc, 'dice-shot', f); let s = fs.readFileSync(p, 'utf8'); list.forEach(([a, b]) => { if (!s.includes(a)) throw new Error(f + ' 里没有：' + a.slice(0, 60)); s = s.replace(a, b) }); fs.writeFileSync(p, s) }
  fix('runtime.js', [
    // 新装的手机：CFG.late 写了才有，分包晚几毫秒到，和本页同一个分包的不用等
    ['req.async = (k) => Promise.resolve().then(() => req(k));', 'req.async = (k) => (window.PACKAGE ? window.PACKAGE(PACK.files[deps[k]]) : Promise.resolve()).then(() => req(k));'],
    ["() => [{ route: 'pages/play/index', options: {} }]", '() => wx.PAGES.map((p) => p.self || p)'],
    ['throw nope(`选择器 ${sel} 跨组件，截图工具没实现`)', 'return []'],
    ["throw nope(`getApp().${k} 没有假的，在 demo.js 的场景里写 app: { ${k}: … }`)", 'return undefined'],
    ['throw nope(`${pack.name}：截图工具没实现 Component 的 ${k}`)', 'return'],
    ['throw nope(`${v.owner.def.name}：截图工具没实现 <${v.t}> 的 ${k}`)', 'warn(k)'],
    ['throw nope(`fields 的 ${k} 截图工具没实现`)', 'warn(k)'],
    ['if (R.started) flush();', 'if (R.started) flush(); if (window.WATCH) window.WATCH(inst);'],
  ])
  fix('wxml.js', [
    ['bad(`<${n.tag}> 没在 index.json 的 usingComponents 里登记，截图工具也没有这个内置组件`)', "n.tag = 'view'"],
    ['if (/^(wx|generic|model|let):/.test(k)) bad(`截图工具没实现 ${k}`);', 'if (/^(wx|generic|model|let):/.test(k)) return;'],
    // <template name> 写在别的标签里面也认（故事页的都包在最外那层 view 里）
    ["kids.filter((n) => n.tag === 'template' && n.attrs.name).forEach((n) => { own.set", "const all = (a) => a.reduce((r, n) => r.concat(n.tag === 'template' && n.attrs && n.attrs.name ? [n] : [], all(n.kids || [])), []); all(kids).forEach((n) => { own.set"],
    ["kids.filter((n) => n.tag === 'template' && n.attrs.name).forEach((n) => { if (!templates", "all(kids).forEach((n) => { if (!templates"],
  ])
  fix('runtime-wx.js', [
    ['return () => { throw R.nope(', 'if (/^(create|get)/.test(String(k))) { const box = new Proxy(function () {}, { get: (q, n) => (n === Symbol.toPrimitive ? () => 0 : n === "then" ? undefined : box), apply: () => box, set: () => true }); return () => box; } return (o) => { if (o && o.complete) later(o.complete, {}); return { abort() {} }; }; return () => { throw R.nope('],
    ["set(t, k) { throw R.nope(`不许改 wx.${String(k)}`); }", 'set(t, k, v) { t[k] = v; return true; }'],
    ['if (on > 2) R.warn(', 'R.most = Math.max(R.most || 0, on); if (on > 2) R.warn('],
    ['if (k === \'worklet\') { R.warn(\'有代码看了 wx.worklet；截图按 WebView 走（this.renderer 是 webview）\'); return undefined; }', "if (k === 'worklet' || k === 'loadSubpackage') return undefined;"],
  ])
  // 两页放在一个壳里
  const site = path.join(dir, 'site'); fs.mkdirSync(site)
  fs.writeFileSync(path.join(site, 'index.json'), JSON.stringify({ component: true, usingComponents: { wallet: '/subpackageMember/signup/index', play: '/pages/play/index' } }))
  fs.writeFileSync(path.join(site, 'index.wxml'), '<view class="site"><wallet wx:for="{{w}}" wx:key="k" /><play wx:for="{{p}}" wx:key="k" /></view>')
  // 全局样式只要变量：page { … } 换到壳上，往下继承
  const vars = ['app.wxss', 'style/tokens.wxss', 'style/lib.wxss'].map((f) => (fs.readFileSync(path.join(X, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').match(/(?:^|\})\s*page\s*\{[^}]*\}/g) || []).map((q) => q.replace(/^\}/, '').replace(/page/, '.site')).join('\n')).join('\n')
  fs.writeFileSync(path.join(site, 'index.wxss'), vars + '.site { position: absolute; left: 0; top: 0; width: 100%; height: 100%; background: #0b0; }')   // 空出来就是绿的，一眼看得见
  fs.writeFileSync(path.join(site, 'index.js'), `Component({ data: { w: [], p: [] }, lifetimes: { attached() { wx.SITE = this; } }, methods: { app() { return getApp().globalData; }, go(what, k) { this.setData({ w: what === 'w' ? [{ k }] : [], p: what === 'p' ? [{ k }] : [] }); } } });`)
  fs.copyFileSync(path.join(__dirname, 'demo.js'), path.join(site, 'demo.js'))
  return dir
}
function build(dir) {
  shadow(dir)
  const { buildPage } = require(path.join(dir, 'scripts/dice-shot/page.js'))
  return buildPage(path.join(dir, 'site'), true)
}
module.exports = { build, X }
if (require.main === module) { const r = build(process.argv[2]); fs.writeFileSync(path.join(process.argv[2], 'page.html'), r.html); console.log(r.html.length, r.problems.length) }
