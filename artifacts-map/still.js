// 静止路线图：四套各画 8 站、30 站（390×844）；同样输入画两次比一次。node still.js 出图.jpg [场景图目录]（没给就用底色）
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), http = require('http'), ROOT = path.resolve(__dirname, '..'), [out, far] = process.argv.slice(2)
const { url } = require('../chengyinhub-xcx/pages/playrun/components/scene-pic/scene.js')
;(async () => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url), f = u.startsWith('/far/') ? path.join(far, u.slice(5)) : path.join(ROOT, u); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200); r.end(e ? '' : d) }) }).listen(0); await new Promise((ok) => srv.on('listening', ok))
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1640, height: 900 } }), base = 'http://127.0.0.1:' + srv.address().port; await p.goto(base + '/artifacts-map/page.html')
  const bad = await p.evaluate(async (F) => {
    const { drawRoute } = load('/chengyinhub-xcx/pages/playkit/utils/route-still.js'), NAME = ['钟楼下的长椅', '旧书摊', '桥头', '没有名字的小巷子', '灯塔', '渡口', '雨棚', '天台'], bad = []; document.body.innerHTML = ''; document.body.style.cssText = 'background:#444;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px'
    for (const n of [8, 30]) for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
      const at = Math.floor(n * .4), o = { w: 390, h: 844, dpr: 2, look, pal: 'default', stops: Array.from({ length: n }, (_, i) => ({ name: NAME[i % 8], state: i < at ? 'done' : i === at ? 'next' : 'todo' })), bg: F[look] ? await image(F[look]) : null, make: (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c } }
      const go = () => { const c = document.createElement('canvas'); c.width = 780; c.height = 1688; c.style.width = '100%'; const t = performance.now(), r = drawRoute(c.getContext('2d'), o); c.ms = Math.round(performance.now() - t); c.r = r; return c }, c = go(), d = go(); if (c.toDataURL() !== d.toDataURL() || JSON.stringify(c.r) !== JSON.stringify(d.r)) bad.push(look + n + ' 两次不一样'); document.body.appendChild(c); bad.push(`${look} ${n} 站 ${d.ms} 毫秒 半径 ${c.r.spots[0].r}`)
    } return bad
  }, far ? { stardust: '/far/' + url('stardust', 'default', 'far').split('/').pop(), cyber: '/far/' + url('cyber', 'default', 'far').split('/').pop() } : {})
  console.log(bad.join('\n')); await p.screenshot({ path: out, type: 'jpeg', quality: 85, fullPage: true }); await b.close(); srv.close(); process.exit(bad.some((x) => /不一样/.test(x)) ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
