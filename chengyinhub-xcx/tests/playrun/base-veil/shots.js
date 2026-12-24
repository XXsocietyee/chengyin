'use strict'
// 出图：node shots.js [改之前的 chengyinhub-xcx]。四套主题 × 有底图、没底图，真页面数据 + 真 wxml / wxss + 真 model.js 烘的那张；给了改之前的目录就多一排旧的横条。照 Skyline 摆，不是真机。
const fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright'), clock = { setTimeout, now: Date.now }
const { page: layout, style } = require('../m7-i/render.js'), { open, sleep, X } = require('../story-page/kit.js'), { bundle } = require('../../../scripts/dice-shot/bundle.js'), { put } = require('./veil.js')
const OLD = process.argv[2] && require(path.resolve(process.argv[2], 'pages/playrun/components/story-veil/model.js')), OUT = path.join(__dirname, 'shots'), LOOKS = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }, H = 844, E = { top: 165, bottom: 149 }
const TEXT = ['你只要做一件事：天亮以前，把架子上的东西送走。', '阿蓬说它也能帮忙。它挑了最轻的那把伞。', '架子最底下压着一盘带子，标签掉了。', '它把耳朵贴上去，一动不动。', '是个姑娘的声音，后面全是沙沙声。', '你把录音机的音量拧到最大。', '她在说一条河。', '说到一半，带子到头了。', '窗外的灯一盏一盏灭了。', '阿蓬打了个哈欠。', '还剩三个小时。', '你把灯拧亮了一点。', '架子上还有六件东西。']
async function data(look) {
  const w = await open({ rolls: [15], look: { style: look.toUpperCase(), palette: 'DEFAULT' }, body: (d) => { d.chapters[0].blocks.splice(1, 0, ...TEXT.map((content, i) => ({ type: 'text', key: 'x' + i, content }))) } })
  await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '掷'); await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分'); await w.tap('run-points'); await w.until(() => w.scene === 'story' && w.page.data.chapterParas.length > 9, '正文', 9000); await sleep(60)
  const p = w.page; p._clearChapterEntrance(); p.setData({ chEnter: '', chShift: 0, chapterParas: p.data.chapterParas.map((x) => Object.assign({}, x, { in: true, chars: null })), 'chapterGate.show': false, 'dice.rise': false }); const d = JSON.parse(JSON.stringify(p.data)); w.close(); return d
}
;(async () => {
  const D = {}; for (const l of Object.keys(LOOKS)) D[l] = await data(l); global.setTimeout = clock.setTimeout; Date.now = clock.now; fs.mkdirSync(OUT, { recursive: true })
  const br = await chromium.launch(), css = style(), city = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(X, '../assets/xfer-20261207/city/city-default-0.jpg')).toString('base64'), cell = {}
  async function one(look, img, old) {
    const p = await (await br.newContext({ viewport: { width: 390, height: H }, deviceScaleFactor: 2 })).newPage(); await p.route('http*://**', (r) => r.abort())
    const bg = img && look !== 'cyber' ? await p.evaluate(([src, l]) => { window.wx = { createOffscreenCanvas: (o) => Object.assign(document.createElement('canvas'), { width: o.width, height: o.height }) }; (0, eval)(src); const c = document.createElement('canvas'); c.width = 390; c.height = 844; const x = c.getContext('2d'), w = WORLD.create({ style: l.toUpperCase(), palette: 'DEFAULT' }, 390, 844, {}); WORLD.backdrop(w, x); WORLD.draw(w, x, 0, true); return c.toDataURL('image/jpeg', 0.86) }, [bundle(path.join(X, 'pages/play/utils/proto-world.js'), 'WORLD'), look]) : ''
    const d = Object.assign({}, D[look], { worldBg: bg, lookCityVideo: '', lookCity: look === 'cyber' && img ? city : '' }); d.dice = Object.assign({}, d.dice, { edge: null })
    await p.setContent('<style>' + css + '\nhtml,body{margin:0;height:100%;overflow:hidden}.play{position:absolute;inset:0;height:844px}.chfull__scroll{overflow-y:scroll;scrollbar-width:none;-webkit-mask-image:none!important;mask-image:none!important}img[data-fit=aspectFill]{object-fit:cover}img{max-width:none}</style>' + layout(d, 'chfull'))
    await p.evaluate(() => { document.querySelector('.chfull__scroll').scrollTop = 330 })
    if (old) { const { theme } = require(path.join(X, 'pages/playrun/components/run-ground/themes.js')); await p.evaluate(([b, url, tone]) => { const v = document.createElement('div'); v.style.cssText = 'position:absolute;inset:0;overflow:hidden;z-index:3'; v.innerHTML = b.map((q) => `<div style="position:absolute;left:0;right:0;overflow:hidden;top:${q.y}px;height:${q.h}px;opacity:${q.o};background:${tone}">${url ? `<div style="position:absolute;left:-32px;width:454px;top:${-32 - q.y}px;height:908px;background:url(${url});background-size:100% 100%"></div>` : ''}</div>`).join(''); document.querySelector('.chfull').append(v) }, [OLD.bands(E, H), bg, `rgb(${theme(look, 'default', 'duel').low.join(',')})`]) }
    else await put(p, { edge: E, H, look, pal: 'default', img: bg, host: '.chfull' })
    await p.waitForTimeout(250); cell[[look, img, old].join()] = (await p.screenshot()).toString('base64'); await p.context().close()
  }
  const jobs = []; for (const l of Object.keys(LOOKS)) { jobs.push([l, 1, 0], [l, 0, 0]); if (OLD) jobs.push([l, 1, 1]) }
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await one(...jobs.shift()) }))
  const rows = [[1, 1, '改之前：有底图'], [1, 0, '改之后：有底图'], [0, 0, '改之后：没底图']].filter((r) => OLD || !r[1]), p = await br.newPage({ viewport: { width: 1300, height: 400 }, deviceScaleFactor: 1 })
  const crop = (b, top) => `<div style="width:312px;height:150px;overflow:hidden;position:relative;margin-bottom:4px"><img style="position:absolute;left:0;top:${top}px;width:312px" src="data:image/png;base64,${b}"></div>`
  await p.setContent('<body style="margin:0;background:#666;color:#fff;font:14px sans-serif"><div id="a" style="display:inline-block;padding:10px">' + rows.map(([i, o, t]) => `<div style="margin:6px 0">${t}（星尘、纸本、末世、城市；上半截是顶上那头，下半截是底下那头）</div><div style="display:flex;gap:8px">` + Object.keys(LOOKS).map((l) => { const b = cell[[l, i, o].join()]; return '<div>' + crop(b, -90) + crop(b, -480) + '</div>' }).join('') + '</div>').join('') + '</div>')
  await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await p.locator('#a').screenshot({ path: path.join(OUT, '两头的渐隐.jpg'), type: 'jpeg', quality: 80 }); await br.close(); process.exit(0)
})().catch((e) => { console.error(e); process.exit(1) })
