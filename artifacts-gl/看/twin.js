'use strict'
// 改前改后同一刻各截一格逐点比（只截两页各几格）。用法：ENTER_ART=… node twin.js 外观 改前的 ENTER_SITE 改后的 ENTER_SITE 出图目录 [毫秒,逗号隔开]
const fs = require('fs'), path = require('path'), [look, a, b, out, at = '400,900,1400,1900,2300,2700,3200,3600,4100,4500'] = process.argv.slice(2), T0 = at.split(',').map(Number)
if (!process.env.TWIN) { const { spawnSync } = require('child_process'), run = (s, k) => new Promise((r) => { const c = require('child_process').spawn('node', process.argv.slice(1), { env: Object.assign({}, process.env, { TWIN: k, ENTER_SITE: s }), stdio: 'inherit' }); c.on('exit', r) }); void spawnSync
  fs.mkdirSync(out, { recursive: true }); Promise.all([run(a, 'a'), run(b, 'b')]).then(() => { const r = require('child_process').spawnSync('python3', ['-c', `
import sys,glob
from PIL import Image,ImageChops,ImageStat
d,look=sys.argv[1:]
for f in sorted(glob.glob(f'{d}/{look}-a-*.png')):
    x,y=Image.open(f).convert('RGB'),Image.open(f.replace('-a-','-b-')).convert('RGB'); e=ImageChops.difference(x,y); s=ImageStat.Stat(e); print(look,f[-8:-4],'avg %.3f max %d'%(sum(s.mean)/3,max(v[1] for v in s.extrema)))`, out, look], { encoding: 'utf8' }); console.log(r.stdout + r.stderr) }) } else (async () => {
  const L = require('../../artifacts-enter/all/看/lib.js'), T = await L.open({ look, before: 'let s = 7; Math.random = () => { s = s * 48271 % 2147483647; return s / 2147483647 }; ' + require('./have.js').patch('phone') })
  await T.go('/subpackageMember/signup/index'); await T.until('p._enter && p._enter.ready', '备好', 20000); await T.run(1000); await T.start(); let t = 0
  // 换页以后按进场自己走到第几毫秒对齐：备得快了，钟会错开，画面不该错
  for (const m of T0) { if (m <= 2200) { await T.skip(m - t > 60); if (m - t > 60) await T.run(m - t - 48); await T.skip(0); await T.run(m - t > 60 ? 48 : m - t); t = m } else while (!(await T.page("p.route.startsWith('pages') && d.enterIn && d.enterIn.pic === '' && !!p._enter && p._enter.t >= a", m))) { await T.skip(await T.page("p.route.startsWith('pages') && d.enterIn && d.enterIn.pic === '' && !!p._enter && p._enter.t < a - 40", m)); await T.run(16) }
    await T.shot(path.join(out, look + '-' + process.env.TWIN + '-' + String(m).padStart(4, '0') + '.png')) }
  if (T.errors.length) console.log(T.errors[0]); await T.close(); process.exit()
})().catch((e) => { console.log(e.message); process.exit(1) })
