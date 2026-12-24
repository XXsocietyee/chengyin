'use strict'
// 落地：进场收掉以前 0.16 秒那一格，和同一刻底下的掷骰屏逐点比，四套平均差都不超过 3 级（0–255）。场景图用包里的小图；UP=真图目录 可以换成真的
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFile, execFileSync } = require('node:child_process')
let has = true
try { require('playwright') } catch (e) { has = false }
const ROOT = path.join(__dirname, '../../../..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'enter-land-')), run = (cmd, args, env) => new Promise((ok, no) => execFile(cmd, args, { env, maxBuffer: 1e7 }, (e, out, err) => (e ? no(new Error(out + err)) : ok(out))))
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }))
test('进场最后一格和掷骰屏是同一个画面', { skip: has ? false : '没有 playwright' }, async () => {
  const env = Object.assign({}, process.env, { UP: process.env.UP || path.join(ROOT, 'artifacts-wire/upload') })
  if (!env.ENTER_ART) { env.ENTER_ART = path.join(TMP, 'art'); execFileSync('python3', [path.join(__dirname, 'art.py'), env.ENTER_ART]) }
  if (!env.ENTER_SITE) env.ENTER_SITE = path.join(TMP, 'site')
  await run('node', ['-e', `require(${JSON.stringify(path.join(ROOT, 'artifacts-enter/all/看/lib.js'))}).site()`], env)
  await Promise.all(['star', 'cyber', 'paper', 'surv'].map(async (look) => {
    const dir = path.join(TMP, look); await run('node', [path.join(ROOT, 'artifacts-smooth/land.js'), look, dir], env)
    const d = Number(await run('python3', ['-c', 'import sys;from PIL import Image,ImageChops,ImageStat;a,b=[Image.open(sys.argv[1]+k).convert("RGB") for k in ("/a.png","/b.png")];print(sum(ImageStat.Stat(ImageChops.difference(a,b)).mean)/3)', dir], env))
    assert.ok(d <= 3, `${look} 平均差 ${d.toFixed(2)} 级`); console.log(look, d.toFixed(2))
  }))
})
