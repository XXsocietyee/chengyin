// 分完点那张图：真的故事页走到点「出发」，截 6 格，路上每 40 毫秒量一次「我」、旗、「起点」「终点」、站号有没有叠（真的方块，不是算的）。
// node six.js look 输出目录 [宽 高 pal tiny]   tiny：远景没下来，垫包里那张。环境变量 ENTER_ART、ENTER_SITE、ENTER_SCENE 见 artifacts-enter/all/看/lib.js
const L = require('../artifacts-enter/all/看/lib.js'), fs = require('fs'), [look, out, w = 390, h = 844, pal = 'default', tiny] = process.argv.slice(2)
;(async () => {
  fs.mkdirSync(out, { recursive: true }); const T = await L.open({ look, pal, w: +w, h: +h, scale: 2 })
  await T.pg.evaluate(() => { window.WX.request = (o) => { if (/maps\//.test(o.url)) setTimeout(() => o.success({ statusCode: 404, data: 'x' }), 120) } })
  await T.go('/pages/play/index?topicId=1'); await T.until("d.dice&&d.dice.scene==='open'", '开局', 9000); await T.run(1600)
  // 验收台没有手机的文件，store 记不住下好的那张：照线上的地址补上
  const { url } = require('../chengyinhub-xcx/pages/playrun/components/scene-pic/scene.js')
  await T.page('(()=>{const k=p._diceKit,f=k.behind;p._diceKit=Object.assign({},k,{behind:(...q)=>{const r=f(...q);return r&&Object.assign(r,{src:a})}})})()', tiny ? '' : url({ star: 'stardust', surv: 'survival' }[look] || look, pal, 'far'))
  const call = (id, m) => T.page(`(()=>{const c=p.selectComponent('#diceStage').selectComponent('#${id}');if(!c||!c.${m})return 0;c.${m}();return 1})()`)
  await call('run-duel', 'onCast'); for (let i = 0; i < 200 && await T.page('d.dice.scene') === 'open'; i++) { await T.run(100); await call('run-open', 'onKeep') }
  await T.until("(p.selectComponent('#diceStage').selectComponent('#run-points')||{data:{}}).data.ready", '能点出发', 8000, 100); await T.run(400); await call('run-points', 'onGo')
  await T.until("d.routeFly.show&&p.selectComponent('#routeFly')&&p.selectComponent('#routeFly')._begun", '起飞', 8000, 20)
  const now = () => T.page("(()=>{const c=p.selectComponent('#routeFly');return c._t0?c._now():-1})()"), far = await T.page('d.routeFly.bleed.far'), bad = [], n = await T.page('d.routeFly.layout.stopPts.length')
  // 起点、开走、到一站、半路、到终点、停下来看全程（路线卡出来以前）
  const AT = await T.page("(()=>{const l=p.selectComponent('#routeFly')._tl,on=(k)=>{for(let t=0;t<l.T_END;t+=10)if(l.frameAt(t).lit>=k)return t},m=l.frameAt(0).pins;return [0,on(1)-120,on(2)+60,on(Math.ceil(m*.6))+180,l.rideEnd+40,l.cardAt-150]})()"), END = AT[5]
  const rects = () => T.pg.evaluate(() => { const q = (s) => [...document.querySelectorAll(s)].map((e) => { const r = e.getBoundingClientRect(); return r.width > 2 ? [r.left, r.top, r.right, r.bottom] : null }).filter(Boolean); return { me: q('.m3me')[0], pins: q('.m3pin'), lab: q('.m3start .m3lab'), dot: q('.m3start__i'), flag: q('.m3flag__svg'), end: q('.m3flag .m3lab') } })
  const lap = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.5 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.5
  const round = (m, r) => { const x = (m[0] + m[2]) / 2, y = (m[1] + m[3]) / 2, dx = Math.max(r[0] - x, 0, x - r[2]), dy = Math.max(r[1] - y, 0, y - r[3]); return Math.hypot(dx, dy) < (m[2] - m[0]) / 2 - 0.5 }
  let i = 0, seen = 0
  for (let t = await now(); i < AT.length && t < END + 500; t = await now()) {
    const r = await rects(); seen++
    if (r.me) ['pins', 'lab', 'dot', 'flag', 'end'].forEach((k) => r[k].forEach((b, j) => { if (round(r.me, b)) bad.push(`${Math.round(t)}ms 我×${k}${j + 1}`) }))
    ;['lab', 'end', 'flag'].forEach((k) => r[k].forEach((b) => r.pins.forEach((q, j) => { if (t > END - 300 && lap(b, q)) bad.push(`${Math.round(t)}ms ${k}×${j + 1}`) })))
    if (t >= AT[i]) await T.shot(`${out}/${look}-${pal}-${w}${tiny ? '-tiny' : ''}-${i++}.png`)
    await T.run(END > 5000 ? 60 : 40)
  }
  console.log(look, pal, w, '点', n, '远景', JSON.stringify(far), '量', seen, '次', bad.length ? '叠：' + bad.join('，').slice(0, 700) : '没有叠', T.errors.slice(0, 3)); await T.close(); process.exit(bad.length || T.errors.length ? 1 : 0)
})().catch((e) => { console.error(look, e.message); process.exit(1) })
