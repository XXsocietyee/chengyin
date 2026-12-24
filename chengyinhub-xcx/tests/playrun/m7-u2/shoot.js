// 并排图和录像：左网页原型、右小程序真的 pages/play，390×844 不缩放。一格一行；会动的几条另存 mp4，33 毫秒一帧。
// 用法：node shoot.js --tool <dice/m7-n 那份检出>/chengyinhub-xcx/tests/playrun/m7-n [--proto 原型目录] [--state 名字] [--look paper] [--pal white] [--film] [--out 目录]
// 开浏览器、编译页面、假服务器都是 M7-n 的 shoot.js；这里给状态，另加「拍一格」f(名字)、「录一段」f.film(名字, 毫秒) 和拼图。
'use strict'
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), Module = require('node:module'), { execFileSync } = require('node:child_process')
const X = path.join(__dirname, '../../..'), take = (k, n) => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv.splice(i, n)[n - 1] }
const at = take('--tool', 2); if (!at) throw new Error('要给 --tool'); const FILM = !!take('--film', 1), TOOL = path.resolve(at), MS = 33; process.argv.push('--root', X)
const pal = process.argv.includes('--pal') ? '-' + process.argv[process.argv.indexOf('--pal') + 1] : ''
if (!process.argv.includes('--out')) process.argv.push('--out', path.join(__dirname, 'shots'))
const STATES = require('./states.js'), file = path.join(TOOL, 'shoot.js'), m0 = new Module(path.join(TOOL, 'states.js')); m0.filename = m0.id; m0.loaded = true; m0.exports = STATES; require.cache[m0.id] = m0
/** 给一边的把手装上 f。shot() 出一张图 */
global.HAND = (z, shots, films, shot) => { const f = async (n) => { if (!FILM) shots.push([n, await shot()]) }; f.on = FILM; f.film = async (n, ms) => { if (!FILM) { await z.adv(ms); return } const L = films[n] = []; for (let t = 0; t <= ms; t += MS) { L.push(await shot('jpeg')); await z.adv(MS, 11) } }; return f }
global.SHEET = async (br, out, title, web, mini) => {
  if (FILM) {
    for (const n of Object.keys((mini || web).films)) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm7u2-')), sides = [web, mini].map((s, k) => { const L = s && s.films[n] || []; L.forEach((b, i) => fs.writeFileSync(path.join(dir, k + '-' + String(i).padStart(4, '0') + '.jpg'), b)); return L.length }); if (!sides[0] || !sides[1]) throw new Error(title + ' ' + n + ' 有一边没录到 ' + sides)
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-threads', '2', ...[0, 1].flatMap((k) => ['-framerate', '1000/33', '-i', path.join(dir, k + '-%04d.jpg')]), '-filter_complex', '[0:v]scale=390:844,pad=398:844[a];[1:v]scale=390:844[b];[a][b]hstack,format=yuv420p', '-c:v', 'libx264', '-crf', '24', '-movflags', '+faststart', out.replace(/\.jpg$/, (n === '全程' ? '' : '-' + n) + '.mp4')]); fs.rmSync(dir, { recursive: true }); console.log(path.basename(out), n, sides.join('/') + ' 帧')
    } return
  }
  const names = [...new Set([...(web ? web.shots : []), ...(mini ? mini.shots : [])].map((f) => f[0]))], one = (s, n) => { const f = s && s.shots.find((q) => q[0] === n); return f ? `<img style="width:390px;height:844px;display:block" src="data:image/png;base64,${f[1].toString('base64')}">` : '<div style="width:390px;height:844px;background:#333">没有</div>' }
  const p = await br.newPage({ viewport: { width: 800, height: 900 }, deviceScaleFactor: 1 })
  await p.setContent(`<body style="margin:0"><div id="a" style="display:inline-block;background:#555;color:#fff;font:14px sans-serif">${names.map((n) => `<div style="padding:6px">${title} · ${n}　左网页 右小程序</div><div style="display:flex;gap:8px">${one(web, n)}${one(mini, n)}</div>`).join('')}</div>`)
  await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await p.locator('#a').screenshot({ path: out, type: 'jpeg', quality: 80 }); await p.close()
}
const PATCH = { [file]: [
  ['await st.mini(m);', "const films = {}, shots = []; await st.mini(m, global.HAND(m, shots, films, async (t) => { await page.evaluate(() => window.SHOT.run(0)); await page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)) })); return page.screenshot(t ? { type: t, quality: 92 } : {}) }));"],
  ['return { png: await page.screenshot(), notes: { lost', 'return { png: 1, shots, films, notes: { lost'],
  ['await st.web(w)', "w.is = (c) => page.evaluate((q) => !!new Function('return (' + q + ')')(), c); const films = {}, shots = []; await st.web(w, global.HAND(w, shots, films, async (t) => { await page.evaluate(async () => { await window.__vt.paint(); await window.__vt.paint() }); return page.screenshot({ clip: await w.box(), ...(t ? { type: t, quality: 92 } : {}) }) }))"],
  ['return { png: await page.screenshot({ clip: await w.box() }), notes', 'return { png: 1, shots, films, notes'],
  ['await sheet(br,', 'if ((a && a.bad) || (b && b.bad)) continue; await global.SHEET(br,'], ["[a && ['网页', a.png], b && ['小程序', b.png]].filter(Boolean)", 'a, b'],
  ['`${String(Object.keys(STATES).indexOf(s) + 1).padStart(2, \'0\')}-${s}-${l}.jpg`', '`${s}-${CN[l]}' + pal + '.jpg`'],
  ['for (const l of o.looks) {', 'for (const l of o.looks) { if (STATES[s].looks && !STATES[s].looks.includes(l)) continue;'],
], [path.join(TOOL, 'pack.js')]: [['cy-walk-player|', '']],   // 「边走边听」那颗打包表里空着，这里要看它
}
const read = fs.readFileSync, js = Module._extensions['.js']
fs.readFileSync = (f, ...a) => { let s = read(f, ...a); if (PATCH[f]) PATCH[f].forEach(([x, y]) => { if (!String(s).includes(x)) throw new Error('截图工具变了，找不到：' + x); s = String(s).split(x).join(y) }); return s }
Module._extensions['.js'] = (m, f) => (PATCH[f] ? m._compile(fs.readFileSync(f, 'utf8').replace(/^#!.*/, ''), f) : js(m, f))
require(file)
