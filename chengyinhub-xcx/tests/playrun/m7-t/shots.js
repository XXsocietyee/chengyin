'use strict'
// 截图：左网页右小程序，每个状态一张。node tests/playrun/m7-t/shots.js <原型目录> [状态,…]，在 chengyinhub-xcx 下跑。
const fs = require('node:fs'), path = require('node:path'), os = require('node:os')
const X = path.join(__dirname, '../../..'), BOX = path.join(__dirname, 'page-box'), GEN = path.join(BOX, 'index.wxss'), OUT = path.join(__dirname, 'shots')
const { pair } = require(path.join(X, 'scripts/dice-shot/pair.js')), { launch } = require(path.join(X, 'scripts/dice-shot/browser.js')), { LOOKS } = require(path.join(X, 'pages/playrun/core/look.js'))
// 截图工具没有 page 这个节点：把全局颜色、字号挂到最外层
const css = ['style/tokens.wxss', 'style/lib.wxss'].map((f) => fs.readFileSync(path.join(X, f), 'utf8').replace(/^@import.*$/gm, '').replace(/^page(?=[ ,{.])/gm, '.box')).join('\n')
// 原型的滚动动画按进度走，截图工具的假时钟设不了它的时间：拷一份原型，让它跳过这种动画
const site = fs.mkdtempSync(path.join(os.tmpdir(), 'm7t-site-')), from = ['', 'proto/run/site'].map((p) => path.join(process.argv[2] || '', p)).find((d) => fs.existsSync(path.join(d, 'index.html')))
fs.cpSync(from, site, { recursive: true })
const SKIP = '<script>(()=>{const d=Object.getOwnPropertyDescriptor(Animation.prototype,"currentTime");Object.defineProperty(Animation.prototype,"currentTime",{configurable:true,get:d.get,set(v){if(!this.timeline||this.timeline instanceof DocumentTimeline)d.set.call(this,v)}})})()</script>'
fs.writeFileSync(path.join(site, 'index.html'), fs.readFileSync(path.join(from, 'index.html'), 'utf8').replace(/<head>|<meta/i, (m) => (m === '<head>' ? m + SKIP : SKIP + m)))
;(async () => {
  const all = Object.keys(require(path.join(BOX, 'demo.js')).scenes), want = process.argv[3] ? process.argv[3].split(',') : all, b = await launch()
  fs.writeFileSync(GEN, '@import "/app.wxss";\n@import "/pages/play/index.wxss";\n' + css); fs.mkdirSync(OUT, { recursive: true })
  try {
    for (const s of want) {
      const out = fs.mkdtempSync(path.join(os.tmpdir(), 'm7t-'))
      const r = await pair(b, { dir: BOX, proto: site, how: {}, looks: LOOKS, pals: ['default'], pet: 'peng', out, w: 390, h: 844, force: [], loose: true, scenes: [s], width: 200 })
      r.errors.filter((e) => e.includes('·')).forEach((e) => console.log(e))
      const p = await b.newPage(); await p.setContent('<body style="margin:0"><img src="data:image/png;base64,' + fs.readFileSync(r.file).toString('base64') + '">'); const f = path.join(OUT, s + '.jpg')
      await p.locator('img').screenshot({ path: f, type: 'jpeg', quality: 80 }); await p.close(); fs.rmSync(out, { recursive: true }); console.log(s, Math.round(fs.statSync(f).size / 1024) + 'KB')
    }
  } finally { fs.rmSync(GEN, { force: true }); fs.rmSync(site, { recursive: true, force: true }); await b.close() }
})().catch((e) => { console.error(e); process.exitCode = 1 })
