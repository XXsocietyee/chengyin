'use strict'
// 上网页下小程序的并排图。页面、骰子、宠物都是真的，用 M7-n 的整屏对照工具开页面，这里只换状态和拼法。
// 用法：tests/playrun/m7-n 还没并进来就先 git checkout origin/dice/m7-n -- chengyinhub-xcx/tests/playrun/m7-n（只借用，不提交），再
//   node tests/playrun/m7-u/shots.js [--state 进题] [--look paper] [--out 目录]
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const TOOL = path.join(__dirname, '../m7-n/shoot.js'), STATES = require('./states.js'), CN = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }
if (!fs.existsSync(TOOL)) { console.error('先取 M7-n 的工具，见文件开头'); process.exit(1) }
const pick = (k) => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1].split(',') }
const OUT = path.resolve((pick('--out') || [path.join(__dirname, 'shots')])[0]), names = pick('--state') || Object.keys(STATES), looks = pick('--look')
global.M7U = { async sheet(br, name, look, web, mini) {
  const [x, y, w, h] = STATES[name].cut, k = w > 300 && h > 600 ? 0.62 : 0.8, p = await br.newPage({ viewport: { width: 200, height: 200 }, deviceScaleFactor: 1.5 })
  const row = (who, a) => (a && a.length ? `<div style="display:flex;gap:8px;margin-top:8px">${a.map(([t, b, z]) => `<div><div style="padding:0 0 4px">${who} · ${t}</div><div style="width:${w * k}px;height:${h * k}px;overflow:hidden;position:relative"><img src="data:image/png;base64,${b.toString('base64')}" style="position:absolute;width:${390 * k}px;left:${-x * k}px;top:${-(y + (z || 0)) * k}px"></div></div>`).join('')}</div>` : '')
  await p.setContent(`<body style="margin:0;background:#555;color:#fff;font:12px sans-serif"><div id="a" style="display:inline-block;padding:10px"><b>${name} · ${CN[look]}</b>${row('网页', web)}${row('小程序', mini)}</div>`)
  await p.waitForFunction(() => [...document.images].every((i) => i.complete)); const file = path.join(OUT, `${name}-${look}.jpg`)
  for (let q = 84; q > 20; q -= 8) { await p.locator('#a').screenshot({ path: file, type: 'jpeg', quality: q }); if (fs.statSync(file).size <= 98e3) break } await p.close(); console.log(path.basename(file), Math.round(fs.statSync(file).size / 1024) + 'KB')
} }
// 「边走边听」那颗 M7-n 的打包表里是空着的，这里要看它，放回来
const PACK = path.join(path.dirname(TOOL), 'pack.js'), run = (file, code) => { const m = new Module(file, module); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file)); require.cache[file] = m; m._compile(code, file) }
run(PACK, fs.readFileSync(PACK, 'utf8').replace('cy-walk-player|', ''))
let s = fs.readFileSync(TOOL, 'utf8')
const swap = (a, b) => { if (!s.includes(a)) throw new Error('M7-n 的工具变了，找不到：' + a); s = s.replace(a, () => b) }
swap("require('./states.js')", "require('../m7-u/states.js')")
swap('await st.mini(m)', "const frames = []; const f = async (t) => { await page.evaluate(() => window.SHOT.run(0)); await page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)) })); frames.push([t, await page.screenshot()]) }; await st.mini(m, f)")
swap("return { png: await page.screenshot(), notes: { lost: [...lost]", 'return { frames, png: null, notes: { lost: [...lost]')
swap('await st.web(w)', "w.is = (c) => page.evaluate((q) => !!new Function('return (' + q + ')')(), c); const frames = [], f = async (t) => { await page.evaluate(async () => { await window.__vt.paint(); await window.__vt.paint() }); frames.push([t, await page.screenshot({ clip: await w.box() })]) }; await st.web(w, f)")
swap("return { png: await page.screenshot({ clip: await w.box() }), notes", 'return { frames, png: null, notes')
swap('await sheet(br, ', 'await global.M7U.sheet(br, s, l, a && a.frames, b && b.frames); if (0) await sheet(br, ')
swap('for (const l of o.looks) {', 'for (const l of o.looks) { if (!STATES[s].looks.includes(l)) continue;')
fs.mkdirSync(OUT, { recursive: true })
process.argv = [process.argv[0], TOOL, '--state', names.join(','), '--out', OUT].concat(looks ? ['--look', looks.join(',')] : [])
run(TOOL, s)
