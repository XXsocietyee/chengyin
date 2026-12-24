// 并排图：左网页，右小程序，390×844 不缩放，一张图一帧（jpg）。打开浏览器、编译页面、走到那一步都用 m7-bag 的，这里换四样：
// 云上取不到的图从原型现画一份顶上（按云地址拦请求，代码里的地址不动）；网页那框不缩小；每帧顺手量一遍两边的数（写进 out/量.json）；拆出去的 wxml 里的 <template> 也认。
// 用法：node shoot.js --tool <dice/m7-n 检出>/chengyinhub-xcx/tests/playrun/m7-n --proto <原型检出>/proto [--state 背包物品] [--look stardust] [--pal red] [--size 320x568 --only mini] [--big 存两倍大的 png] --out 目录
'use strict'
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), Module = require('node:module'), X = path.join(__dirname, '../../..')
const take = (k) => { const i = process.argv.indexOf(k); return i < 0 ? '' : process.argv.splice(i, 2)[1] }
const film = take('--film'), size = take('--size') || '390x844', big = take('--big'), [W, H] = size.split('x').map(Number), arg = (k) => process.argv[process.argv.indexOf(k) + 1]
const PAL = process.argv.includes('--pal') ? { red: '红格', blue: '牛皮纸', yellow: '旧纸', white: '宣纸' }[arg('--pal')] : ''
const TOOL = path.resolve(arg('--tool')), CACHE = path.join(os.tmpdir(), 'm7look-stand')
const put = (f, exports) => { const m = new Module(f); Object.assign(m, { filename: f, loaded: true, exports }); require.cache[f] = m }
const BAG = require('../m7-bag/states.js'); if (film) BAG.录像 = require('./film.js').state(BAG.背包物品, path.resolve(film), arg('--look'))   // 只录一套：--look 给一个
put(require.resolve('../m7-aa/states.js'), require('./measure.js').wrap(BAG, arg('--out')))
const { SITE } = require(path.join(X, 'scripts/dice-shot/browser.js'))
delete require.cache[path.join(X, 'scripts/dice-shot/browser.js')]
const PATCH = {
  [path.join(X, 'components/cy/back-guard/index.wxml')]: [['<page-container', '<view']],
  [path.join(X, 'scripts/dice-shot/runtime.js')]: [['const SILENT = /^(hover-.*', 'const SILENT = /^(hover-.*|max-lines|overflow|show|duration|overlay|custom-style'],
    // 手机上 change:fit 在下一次 setData 之前就跑了;截图工具晚一拍,记到的是换完以后的高,卡高就不滑
    ["Promise.resolve().then(() => guard(() => fn(now, old, handle(v.owner.el), handle(v.el))));", "const go = () => guard(() => fn(now, old, handle(v.owner.el), handle(v.el))); if (k === 'fit') go(); else Promise.resolve().then(go);"]],
  [path.join(X, 'scripts/dice-shot/browser.js')]: [['lost.add(url.href); return route.abort()', 'const own = global.STAND(url.href); if (own) return route.fulfill(own); lost.add(url.href); return route.abort()']],
  [path.join(X, 'scripts/dice-shot/wxml.js')]: [["bad('<include> 要写 src')); out.push", "bad('<include> 要写 src')); collectTpl(t, tpls); out.push"]],
  [path.join(TOOL, 'shoot.js')]: [['W = 390, H = 844', `W = ${W}, H = ${H}`], ['ctx.pets = await pets(ctx.proto, br)', 'ctx.pets = await pets(ctx.proto, br); await STANDS(br, openPage, ctx.proto)'], ["window.RP.set(0, l, p), [look, o.pal])", "{ document.documentElement.style.setProperty('--fit', 1); window.RP.set(0, l, p) }, [look, o.pal])"]],
}
const swap = (f, s) => (PATCH[f] || []).reduce((t, [a, b]) => { if (!t.includes(a)) throw new Error('截图工具变了，找不到：' + a); return t.split(a).join(b) }, String(s))
const read = fs.readFileSync; fs.readFileSync = (f, ...a) => (PATCH[f] ? swap(f, read(f, ...a)) : read(f, ...a))
const js = Module._extensions['.js']; Module._extensions['.js'] = (m, f) => (PATCH[f] ? m._compile(fs.readFileSync(f, 'utf8').replace(/^#!.*/, ''), f) : js(m, f))

/** 物品的小立体图、弹层的纸：原型自己画的那几张，存成文件 */
global.STANDS = async (br, openPage, P) => {
  if (fs.existsSync(CACHE + '/ok')) return
  fs.mkdirSync(CACHE, { recursive: true }); const v = await openPage(br, { w: 1440, h: 1000, mounts: { '/': path.join(P, 'run/site') } })
  await v.page.goto(SITE + '/index.html'); await v.page.waitForFunction(() => window.RP && window.THREE, null, { timeout: 20000 })
  const out = await v.page.evaluate(() => Object.fromEntries([...['cake', 'charm', 'ticket', 'plaster', 'tea'].map((id) => [id + '.png', item3dPicture(id)]), ...['default', 'red', 'yellow', 'blue', 'white'].map((k) => ['pop-paper-' + k + '.jpg', popPaperTile(k)])]))
  for (const [f, u] of Object.entries(out)) { if (!u) throw new Error('原型没画出 ' + f); fs.writeFileSync(path.join(CACHE, f), Buffer.from(u.split(',')[1], 'base64')) }
  await v.close(); fs.writeFileSync(CACHE + '/ok', '')
}
global.STAND = (url) => {
  const f = [/\/items\/(\w+\.png)$/, /\/pop\/(pop-paper-\w+\.jpg)$/].map((r) => r.exec(url)).filter(Boolean).map((m) => path.join(CACHE, m[1]))[0] || (/\/pets5-1\/(.+)$/.exec(url) && path.join(os.tmpdir(), 'm7n-pets', /\/pets5-1\/(.+)$/.exec(url)[1]))
  return f && fs.existsSync(f) ? { contentType: { '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' }[path.extname(f)], body: read(f) } : null
}
/** 一帧一张 */
async function rows(br, out, title, cells) {
  const of = (n) => (cells.find((c) => c[0] === n) || [])[2] || [], web = of('网页'), mini = of('小程序'), look = PAL || path.basename(out).replace(/\.\w+$/, '').split('-').pop()
  for (const n of new Set([...web, ...mini].map((f) => f[0]))) {
    const two = [['网页', web], ['小程序', mini]].map(([who, l]) => [who, (l.find((q) => q[0] === n) || [])[1]]).filter((q) => q[1])
    if (big) two.forEach(([who, b]) => { fs.mkdirSync(big, { recursive: true }); fs.writeFileSync(path.join(big, `${look}-${n}-${who}.png`), b) })
    const p = await br.newPage({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 1 })
    await p.setContent(`<body style="margin:0"><div id="a" style="display:inline-flex;gap:8px;background:#555">${two.map(([, b]) => `<img style="width:${W}px;height:${H}px;display:block" src="data:image/png;base64,${b.toString('base64')}">`).join('')}</div>`)
    await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await p.locator('#a').screenshot({ path: path.join(path.dirname(out), `${look}-${n}${W === 390 ? '' : '-' + W}.jpg`), type: 'jpeg', quality: 86 }); await p.close()
  }
}
Object.defineProperty(global, 'ROWS', { get: () => rows, set() {} })
require('../m7-aa/shoot.js')
