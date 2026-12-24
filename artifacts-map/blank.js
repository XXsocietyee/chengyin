// node blank.js look 输出目录 [slow]  从点「出发」起每 50 毫秒截一格：整屏一个颜色连着两格就红。
// slow：底图晚 6 秒才存好。环境变量 ENTER_ART、ENTER_SITE 见 artifacts-enter/all/看/lib.js
const L = require('../artifacts-enter/all/看/lib.js'), fs = require('fs'), cp = require('child_process'), [look, out, slow] = process.argv.slice(2)
const PY = `import sys,glob
from PIL import Image,ImageStat
run=0;bad=[]
for f in sorted(glob.glob(sys.argv[1]+'/*.png')):
    im=Image.open(f).convert('RGB').resize((78,168)); s=max(ImageStat.Stat(im).stddev); flat=s<4; run=run+1 if flat else 0
    if run==2: bad.append(f.split('/')[-1])
print('空屏',bad or '没有'); sys.exit(1 if bad else 0)`
;(async () => {
  fs.mkdirSync(out, { recursive: true }); const T = await L.open({ look })
  await T.pg.evaluate((slow) => { window.WX.request = (o) => { if (/maps\//.test(o.url)) setTimeout(() => o.success({ statusCode: 404, data: 'x' }), 120) }; const was = window.WX.canvasToTempFilePath; if (slow) window.WX.canvasToTempFilePath = (o) => setTimeout(() => was.call(window.WX, o), 6000) }, slow)
  await T.go('/pages/play/index?topicId=1'); await T.until("d.dice&&d.dice.scene==='open'", '开局', 9000); await T.run(1600)
  const call = (id, m) => T.page(`(()=>{const c=p.selectComponent('#diceStage').selectComponent('#${id}');if(!c||!c.${m})return 0;c.${m}();return 1})()`)
  await call('run-duel', 'onCast'); for (let i = 0; i < 200 && await T.page('d.dice.scene') === 'open'; i++) { await T.run(100); await call('run-open', 'onKeep') }
  await T.until("(p.selectComponent('#diceStage').selectComponent('#run-points')||{data:{}}).data.ready", '能点出发', 8000, 100); await T.run(slow ? 100 : 400); await call('run-points', 'onGo')
  const seen = []; let n = 0, fly = 0
  for (let i = 0; i < 90 && fly < 16; i++) { await T.run(50); const s = await T.page("[d.order,d.dice.scene,d.routeFly.show?1:0,d.routeFly.hold?1:0].join('-')"); if (/^fly/.test(s)) fly++; if (s !== seen[seen.length - 1]) seen.push(s); await T.shot(`${out}/${String(n++).padStart(3, '0')}.png`) }
  console.log(look, slow || '', seen.join(' | '), T.errors.slice(0, 2)); await T.close(); const r = cp.spawnSync('python3', ['-c', PY, out], { encoding: 'utf8' }); console.log(r.stdout, r.stderr); process.exit(r.status)
})().catch((e) => { console.error(look, e.message); process.exit(1) })
