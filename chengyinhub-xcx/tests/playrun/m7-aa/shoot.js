// 并排图：左网页原型，右小程序真的 pages/play（掷骰的走真的 run-stage）。会动的一步拍几帧，一帧一行。
// 用法：node shoot.js --tool <dice/m7-n 那份检出>/chengyinhub-xcx/tests/playrun/m7-n [--state 名字] [--look stardust] --out 目录    要先有 origin/proto/dice-run。
// 打开浏览器、编译页面、假服务器都是 M7-n 的 shoot.js；这里给状态，另加「拍一帧」和按原尺寸拼 png。
'use strict'
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const X = path.join(__dirname, '../../..'), at = process.argv.indexOf('--tool'); if (at < 0) throw new Error('要给 --tool')
const TOOL = path.resolve(process.argv.splice(at, 2)[1]); process.argv.push('--root', X)
const file = path.join(TOOL, 'shoot.js'), put = (f, exports) => { const m = new Module(f); m.filename = f; m.loaded = true; m.exports = exports; require.cache[f] = m }
put(path.join(TOOL, 'states.js'), require('./states.js'))
/** 每一帧一行，左右各一张，不缩放 */
async function rows(br, out, title, cells) {
  const [web, mini] = ['网页', '小程序'].map((n) => (cells.find((c) => c[0] === n) || [])[2] || []), names = [...new Set([...web, ...mini].map((f) => f[0]))]
  const img = (list, n) => { const f = list.find((q) => q[0] === n); return f && f[1] ? `<img style="width:390px;height:844px;display:block" src="data:image/png;base64,${f[1].toString('base64')}">` : '<div style="width:390px;height:844px;background:#333">没有</div>' }
  const p = await br.newPage({ viewport: { width: 800, height: 900 }, deviceScaleFactor: 1 })
  await p.setContent(`<body style="margin:0"><div id="a" style="display:inline-block;background:#555;color:#fff;font:14px sans-serif">${names.map((n) => `<div style="padding:6px">${title} · ${n}　左网页 右小程序</div><div style="display:flex;gap:8px">${img(web, n)}${img(mini, n)}</div>`).join('')}</div>`)
  await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await p.locator('#a').screenshot({ path: out.replace(/\.jpg$/, '.png') }); await p.close()
}
const PATCH = { [file]: [
  ['const m = { srv, page,', "const shots = []; const m = { srv, page, async snap(n) { await page.evaluate(() => window.SHOT.run(0)); await page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)) })); shots.push([n, await page.screenshot()]) },"],
  ['return { png: await page.screenshot(), notes: { lost', 'if (!shots.length) await m.snap("停稳"); return { png: 1, shots, notes: { lost'],
  ['const w = { page, ev:', "const shots = []; const w = { page, async snap(n) { await page.evaluate(async () => { await window.__vt.paint(); await window.__vt.paint() }); shots.push([n, await page.screenshot({ clip: await page.locator('#ph').boundingBox() })]) }, ev:"],
  ['return { png: await page.screenshot({ clip: await w.box() }), notes', 'if (!shots.length) await w.snap("停稳"); return { png: 1, shots, notes'],
  ['await sheet(br,', 'await ROWS(br,'], ["['网页', a.png]", "['网页', 1, a.shots]"], ["['小程序', b.png]", "['小程序', 1, b.shots]"],
  ['`${String(Object.keys(STATES).indexOf(s) + 1).padStart(2, \'0\')}-${s}-${l}.jpg`', '`${s}-${CN[l]}.jpg`'],
] , [path.join(TOOL, 'inpage.js')]: [
  ['getSetting: (o) =>', 'getBackgroundAudioManager: () => window.__bg || quiet(), getSetting: (o) =>'],   // 听读：什么时候念完由状态说了算
  // 那边把 this.animate 直接落到最后一帧，这里照每一帧走，才看得到从原位长大
  ["els.forEach((e) => e.animate([{}, css], { duration: ms || 1, fill: 'forwards' }))", "const tf = (f) => ['translateX', 'translateY', 'scale'].filter((k) => k in f).map((k) => k + '(' + [].concat(f[k]).map((v) => (k === 'scale' ? v : v + 'px')).join(',') + ')').join(' '); els.forEach((e) => { const a = tf(last) ? e.animate(frames.map((f) => ({ offset: f.offset, transform: tf(f) })), { duration: ms || 1 }) : e.animate([{}, css], { duration: ms || 1, fill: 'forwards' }); return a })"],
] }
const read = fs.readFileSync
fs.readFileSync = (f, ...a) => { let s = read(f, ...a); if (PATCH[f]) PATCH[f].forEach(([x, y]) => { if (String(s).includes(x)) s = String(s).split(x).join(y); else throw new Error('截图工具变了，找不到：' + x) }); return s }
global.ROWS = rows
const js = Module._extensions['.js']; Module._extensions['.js'] = (m, f) => (PATCH[f] ? m._compile(fs.readFileSync(f, 'utf8').replace(/^#!.*/, ''), f) : js(m, f))
require(file)
