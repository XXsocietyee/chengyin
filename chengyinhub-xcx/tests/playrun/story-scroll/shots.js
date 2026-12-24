'use strict'
// 故事页每张图揭开的连续帧、停住的三屏、底下留白和字的对比。真 pages/play 在浏览器里跑，reveal.wxs 真跑，假时间一格 16 毫秒。390×844，2 倍。
// 用法：BG=<20 张故事底图的目录，名字是 套-色.webp> node ../m7-q/shoot.js --more shots.js --tool <dice/m7-n 那份检出>/chengyinhub-xcx/tests/playrun/m7-n --proto <dice/web-one 的 proto> --state 揭开,停住 --look all --only mini --out <放哪>
// 底图：git show origin/scene/{star,paper,surv,city}:artifacts-scene/成品/story-<色>.webp，sha256 前八位和 scene.js 里的一样，就是线上那 20 张。浏览器画的，Skyline 和真机没有验。
const fs = require('node:fs'), path = require('node:path'), S = require('../../../pages/playrun/components/scene-pic/scene.js')
const PIC = 'https://shot.test/assets/', COVER = PIC + 'dream/cover.jpg'
const PICS = { 横: PIC + 'photo/waitan-river.jpg', 竖: PIC + 'dream/any/portrait.jpg', 站: PIC + 'sample/counter.jpg' }

function states(STATES, z) {
  const OUT = path.resolve(process.argv[process.argv.indexOf('--out') + 1]), notes = []
  const prep = (srv) => {
    z.prep('spell', true)(srv); const old = srv.answer
    srv.answer = (r) => { const res = old(r); if (r.url === '/api/play/nodes') { const c = res.data.chapters[0]; if (/停住/.test(process.argv.join()) && !process.env.CARD) c.blocks.filter((b) => b.type === 'node')[1].locationRequired = true; if (process.env.BARE) res.data.nodes.forEach((n) => { n.address = '' }); c.cover = COVER; const at = c.blocks.findIndex((b) => b.type === 'node'); c.blocks.splice(at + 1, 0, { type: 'image', key: 'p1', url: PICS.横, altText: '柜台上的照片' }, { type: 'text', key: 'p2', content: '照片背面有一行铅笔字。' }, { type: 'image', key: 'p3', url: PICS.竖, altText: '门口的人' }) } return res }
  }
  const enter = async (m) => {
    await m.until("d.dice.scene === 'story' && d.chapterFull && d.chapterParas.length", '进故事'); await m.adv(2600, 32); if (await m.is('d.chapterGate.show')) await m.ev(() => window.M7N.self.continueChapterGate()); await m.until("!d.chapterGate.show && (!d.order || d.order === 'read') && !d.chEnter", '读正文'); await m.adv(1500, 32)
    await m.ev((u) => { const s = window.M7N.self, n = s.data.nodes[0].nodeId; s._quizSaid = { [n]: { lines: ['它把照片推了过来。'], images: [u] } }; s.setData({ paraLimit: 99 }); s.openChapterFull() }, PICS.站); await m.adv(1500, 32)
    await m.page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))
  }
  const look = (m) => m.ev(() => (/look--(\w+)/.exec(window.M7N.self.data.lookClass) || [])[1])
  const shot = (m) => m.page.screenshot({ type: 'png' })
  /** 每一张图：上沿在屏高几成、揭到几成 */
  const seen = (m) => m.ev(() => { const r = document.querySelector('#phone .chfull__scroll').getBoundingClientRect(); return [...document.querySelectorAll('#phone .sp')].map((e) => { const b = e.getBoundingClientRect(), s = e.inst || e.owner, w = e.querySelector('.sp__w'); return { y: +((b.top - r.top) / r.height).toFixed(3), h: Math.round(b.height), 满: !w, 类: e.className.replace(/\s+/g, ' ') } }) })
  const roll = async (m, to, ms) => { const from = await m.ev(() => document.querySelector('#phone .chfull__scroll').scrollTop), n = Math.round(ms / 16); for (let i = 1; i <= n; i += 1) { await m.ev((t) => { document.querySelector('#phone .chfull__scroll').scrollTop = t }, from + (to - from) * i / n); await m.adv(16, 16) } }
  STATES.错动 = { prep, async mini(m) {   // 合完那一下，窗里那张和底下那张要在同一个地方
    await enter(m); const { y, H } = await topOf(m, 1); await roll(m, y - 0.9 * H, 400); await roll(m, y - 0.66 * H, 240); const q = () => m.ev(() => { const e = document.querySelectorAll('#phone .sp')[1], t = (s) => { const x = e.querySelector(s); return x && Math.round(x.getBoundingClientRect().top * 10) / 10 }; return [t('.sp__im'), t('.sp__c'), document.querySelector('#phone .chfull__scroll').scrollTop, e.getBoundingClientRect().top] })
    for (let i = 0; i < 38; i += 1) { if (i % 6 === 0 || i > 32) console.log(i * 16, JSON.stringify(await q())); await m.adv(16, 16) } } }
  STATES.查 = { prep, async mini(m) { await enter(m); console.log(await look(m), JSON.stringify(await seen(m)), JSON.stringify(await m.ev(() => ({ bg: window.M7N.self.data.worldBg, fit: window.M7N.self.data.worldFit, city: window.M7N.self.data.lookCity, paras: window.M7N.self.data.chapterParas.map((p) => [p.kind, p.pic && p.pic.id, p.pic && p.pic.r]) })))) } }
  const { spawnSync } = require('node:child_process'), os = require('node:os')
  /** 连续帧拼一条：每格写停手以后的毫秒（负的是手还在动） */
  const strip = (name, shots, cols, w) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'story-scroll-')); shots.forEach(([, b], i) => fs.writeFileSync(path.join(dir, String(i).padStart(3, '0') + '.png'), b)); fs.mkdirSync(OUT, { recursive: true })
    const mark = shots.map(([t], i) => `drawtext=fontfile=/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc:text='${t}':enable='eq(n,${i})':x=6:y=h-24:fontsize=18:fontcolor=yellow:box=1:boxcolor=black@0.7`).join(',')
    const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '10', '-i', path.join(dir, '%03d.png'), '-vf', `scale=${w}:-2,${mark},tile=${cols}x${Math.ceil(shots.length / cols)}:padding=4:color=gray`, '-frames:v', '1', '-q:v', '5', path.join(OUT, name + '.jpg')]); if (r.status) throw new Error(String(r.stderr).slice(0, 400)); fs.rmSync(dir, { recursive: true })
  }
  const topOf = (m, i) => m.ev((k) => { const r = document.querySelector('#phone .chfull__scroll'), e = (document.querySelectorAll('#phone .sp')[k] || document.querySelectorAll('#phone .hero')[k]).getBoundingClientRect(); return { y: r.scrollTop + e.top - r.getBoundingClientRect().top, H: r.clientHeight } }, i)
  const ready = (m) => m.page.evaluate(() => { const g = document.querySelector('#phone .pw-bg'), u = g && (/url\("?([^")]+)/.exec(g.getAttribute('style')) || [])[1], to = u && window.M7N.R.url(u, ''); if (to && to !== u) { g.base = g.base.split(u).join(to); g.wear() } window.SHOT.run(0); const bg = new Image(); if (to) bg.src = to; return Promise.all([...document.images, ...(to ? [bg] : [])].map((i) => i.decode().catch(() => {}))) })
  // 揭开：章首图、站的配图、正文里的图各一条，跟手到一半停手，看它自己合完
  STATES.揭开 = { prep, async mini(m) {
    await enter(m); const l = await look(m), n = (await seen(m)).length
    for (const [i, name] of [[1, '站的配图'], [2, '正文里的图']]) {
      const shots = [], cut = async (t) => { await ready(m); shots.push([t, await shot(m)]) }
      const { y, H } = await topOf(m, i); await roll(m, y - 0.9 * H, 400); for (const [r, t] of [[0.8, -240], [0.74, -160], [0.68, -80], [0.66, 0]]) { await roll(m, y - r * H, 80); await cut(t) }
      let t = 0; for (const at of [192, 256, 320, 384, 448, 560, 592]) { await m.adv(at - t, 16); t = at; await cut(at) }
      const s = (await seen(m))[i]; console.log(l, name, '停手 592 毫秒：' + (s.满 ? '满' : '没满'), JSON.stringify(s)); if (!s.满) throw new Error(name + '没满'); strip('揭开-' + name + '-' + l, shots, 11, 200)
    }
    if (n < 4) throw new Error('图少了')
  },
  // 网页的章首图，同一只手。图上面垫一截空，从没揭开始滑；假时间里浏览器不按时发滚动事件，scroll.js 监听里做的那一步（记下刚动过、叫醒）直接替它做
  async web(w) {
    await w.page.addStyleTag({ content: '#ph .rd .hero{margin-top:420px!important}' }); await w.go('pic'); await w.adv(5600)
    const l = await w.ev(() => document.querySelector('#ph [data-look]')?.dataset.look || document.querySelector('#ph').dataset.look || document.querySelector('[data-look]').dataset.look), shots = [], cut = async (t) => { await w.ev(async () => { await window.__vt.paint(); await window.__vt.paint() }); shots.push([t, await w.page.screenshot({ clip: await w.box() })]) }
    const to = async (r, ms) => { for (let i = Math.round(ms / 16); i > 0; i -= 1) { await w.ev(([v, k]) => { const rd = document.querySelector('#ph .rd'), h = rd.querySelector('.hero'), z = rd.getBoundingClientRect().height / rd.clientHeight, y = (h.getBoundingClientRect().top - rd.getBoundingClientRect().top) / z; rd.scrollTop += (y - v * rd.clientHeight) / k }, [r, i]); await w.ev(() => { document.querySelector('#ph .rd')._mv = performance.now(); LENS.kick() }); await w.adv(16) } }
    await to(0.95, 400); await w.adv(800); await w.ev(() => { const s = document.querySelector('#ph .rd .lens'); (0, eval)('S').t0 += 1; s._p = s._to = 0; s.classList.remove('lens--on') }); await to(0.9, 400); for (const [r, t] of [[0.8, -240], [0.74, -160], [0.68, -80], [0.66, 0]]) { await to(r, 80); await cut(t) }
    let t = 0; for (const at of [192, 256, 320, 384, 448, 560, 592]) { await w.adv(at - t); t = at; await cut(at) } console.log(l, '网页停手 592 毫秒揭到', await w.ev(() => document.querySelector('#ph .rd .lens')._p)); strip('网页-' + l, shots, 11, 200)
  } }
  // 停住：开头、中间、最底下。顺手量最底下的留白
  STATES.停住 = { prep, async mini(m) {
    await enter(m); const l = await look(m), pal = process.argv[process.argv.indexOf('--pal') + 1], shots = []
    await m.ev(() => { document.querySelector('#phone .chfull__scroll').scrollTop = 0 }); await m.adv(1600, 32); await ready(m); await m.adv(800, 32); await ready(m); shots.push(['开头', await shot(m)])
    const { y, H } = await topOf(m, 1); await roll(m, y - 0.6 * H, 600); await m.adv(1600, 32); await ready(m); shots.push(['中间', await shot(m)])
    await roll(m, 1e5, 900); await m.adv(2400, 32); await ready(m); shots.push(['底下', await shot(m)])
    console.log(l, '底下', JSON.stringify(await m.ev(() => { const r = document.querySelector('#phone .chfull__scroll'), R = r.getBoundingClientRect(), q = (s) => [...r.querySelectorAll(s)].filter((e) => e.getBoundingClientRect().height), b = (e) => { const x = e && e.getBoundingClientRect(); return x && [Math.round(x.top - R.top), Math.round(x.bottom - R.top)] }, P = q('.chfull__para'), d = window.M7N.self.data; return { 屏高: R.height, 正文: P.slice(-3).map((e) => [e.innerText.slice(0, 12), ...b(e), getComputedStyle(e).opacity]), 去下一站: b(q('#diceNext')[0]), 卡: b(q('.stp, .ss, story-stop, wx-host')[0]), 那行字: b(q('#diceNext .nxd__t')[0] || q('.chfull__fsentry-title')[0]), 字色: getComputedStyle(q('#diceNext .nxd__t')[0] || q('.chfull__fsentry-title')[0] || r).color, 尾巴: q('.chfull__pad').map(b), 两头: d.dice.edge, 骰: b(q('story-die,[id=diceMid]')[0]), 露着: [...r.children].slice(-4).map((e) => [e.className.slice(0, 24), ...(b(e) || [])]) } })))
    strip('停住-' + l + (pal && pal !== 'default' ? '-' + pal : ''), shots, 3, 390)
  } }
  return { OUT, notes, enter, look, shot, seen, roll, prep }
}
const patch = () => {
  const tool = path.resolve(process.argv[process.argv.indexOf('--tool') + 1] || process.env.TOOL || '.'), bg = path.resolve(process.env.BG || '.'), map = {}
  for (const l of Object.keys(S.SETS)) for (const p of Object.keys(S.SETS[l].pals)) if (S.hasStory(l, p)) map[S.url(l, p, 'story')] = `/fs${bg}/${l}-${p}.webp`
  return { [path.join(process.env.TOOL, 'shoot.js')]: [['!/：Skyline /.test(t)', '!/：Skyline |截图工具没实现|chapter-flip.index 的画布/.test(t)'], ["[oss + 'pets5-1/']: SITE + '/pets/'", "[oss + 'pets5-1/']: SITE + '/pets/', 'https://shot.test/': SITE + '/site/', ...Object.fromEntries(Object.entries(" + JSON.stringify(map) + ").map(([a, b]) => [a, SITE + b]))"]] }
}
module.exports = { states, patch, H: 844, wx: 'getFileSystemManager: () => null' }
