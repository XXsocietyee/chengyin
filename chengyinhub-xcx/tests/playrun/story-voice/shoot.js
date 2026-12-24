'use strict'
// 故事里的声音和念头：真故事页在浏览器里跑，拍四屏一张、出字六格一张。浏览器画的，Skyline 和真机没有验。
// 用法：SIZE=390x844 node shoot.js --tool <dice/m7-n 那份检出>/chengyinhub-xcx/tests/playrun/m7-n [--look paper] --out <放哪>    要先有 origin/proto/dice-run
// 四屏：读到（HP 3、幸运 0）｜HP 1、幸运 5｜得到念头｜想通了。FRAMES=1 只拍出字六格
// TWO=1 只拍两张单屏：声音出完停住｜背包「线索」里想通了的念头、人物、代价（两倍像素）
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), Module = require('node:module'), { spawnSync } = require('node:child_process')
const X = path.join(__dirname, '../../..'), at = process.argv.indexOf('--tool'); if (at < 0) throw new Error('要给 --tool')
const TOOL = path.resolve(process.argv.splice(at, 2)[1]), OUT = path.resolve(process.argv[process.argv.indexOf('--out') + 1]), [W, H] = (process.env.SIZE || '390x844').split('x').map(Number), CN = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }
const LONG = '规矩要是太长，就照正文的宽折到下一行，字还是一样大。', THOUGHT = { key: 'door', name: '门后', desc: '有人来过。', need: 100, progress: 0, done: false }
const voice = (key, who, content) => ({ type: 'voice', key, who, content }), text = (key, content, who) => ({ type: 'text', key, content, who })
const BLOCKS = (hp) => [text('p1', '占位的旁白，讲路上看见的。写长一点，看折到第二行的时候左边齐不齐。'), voice('v1', '规矩', '先敲门。'), text('p2', '占位的旁白。'), voice('v2', '窗外', '雨小了。'), text('p3', '占位的话，是人物在说。', '某人'), voice('v3', '心', hp === 1 ? '还剩一口气，别回头。' : '别回头。'), voice('v4', '规矩', LONG), { type: 'thought', key: 'h', thoughtKey: 'door' }, text('p4', '占位的旁白，念头下面这一段。'), text('p5', '占位的旁白，再下面一段。')]
function one(o) {
  return {
    prep(srv) {
      srv.dice(15); srv.op('start', { pet: 'peng' }); if (!srv.run().start.final) srv.op('accept', { at: 'start' }); srv.op('points', srv.run().suggest)
      let route, mine = []; srv.know = (t) => { mine = t }; const old = srv.answer
      srv.answer = (r) => {
        if (r.url === '/api/play/journey/thought/sync') { const q = typeof r.data === 'string' ? JSON.parse(r.data) : r.data; if ((q.claim || []).length && !mine.length) mine = [THOUGHT]; return { code: 200, data: Object.assign({}, route, { thoughts: mine, thoughtCount: 1 }) } }
        if (r.url === '/api/play/journey/casebook') return { code: 200, data: { relations: [{ name: '某人', state: 'ally' }], costs: [{ label: '占位的代价。' }] } }
        const a = old(r)
        if (r.url === '/api/play/nodes') { const c = a.data.chapters[0]; if (c.blocks[0].key !== 'p1') c.blocks = BLOCKS(o.hp).concat(c.blocks); route = Object.assign(a.data.routeState, { thoughts: mine, thoughtCount: 1 }) }
        if (/check\/run\//.test(r.url) && a.data && a.data.stat) a.data.stat = { hp: o.hp, sta: 6, luck: o.luck }
        return a
      }
    },
    async mini(m) {
      const top = (sel, y) => m.ev(([s, t]) => { const r = document.querySelector('#phone .chfull__scroll'), e = [...document.querySelectorAll('#phone ' + s)].pop(); if (!e) throw new Error('没有 ' + s); r.scrollTop += e.getBoundingClientRect().top - t; r.dispatchEvent(new Event('scroll')) }, [sel, y])
      const snap = async () => { await m.ev(() => window.SHOT.run(0)); await m.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); return m.page.screenshot({ type: 'jpeg', quality: 90 }) }
      const look = await m.ev(() => (/look--(\w+)/.exec(window.M7N.self.data.lookClass) || [])[1])
      await m.until("d.dice.scene === 'story' && d.chapterFull", '进故事'); await m.adv(2600, 32)
      if (await m.is('d.chapterGate.show')) await m.ev(() => window.M7N.self.continueChapterGate())
      await m.until("!d.chapterGate.show && d.order === 'read' && !d.chEnter && d.chapterParas.some((p) => p.v)", '读正文'); await m.adv(1500, 32)
      if (process.env.FRAMES) {   // 从看不见到看见：第 0、130、260、390、560、900 毫秒
        const at = [0, 130, 260, 390, 560, 900], shots = []; let t = 0; const sel = '.sv', box = () => m.ev((h) => { const e = [...document.querySelectorAll('#phone .sv')].find((x) => /^心/.test(x.getAttribute('aria-label'))), r = e.getBoundingClientRect(); return { x: 0, y: Math.max(0, r.top - 90), width: h[0], height: 190 } }, [W])
        await m.ev(() => { const s = window.M7N.self; s.setData({ 'dice.veil': false }) }); await m.ev(() => { const r = document.querySelector('#phone .chfull__scroll'), e = [...document.querySelectorAll('#phone .sv')].find((x) => /^心/.test(x.getAttribute('aria-label'))); r.scrollTop += e.getBoundingClientRect().top - window.innerHeight * 0.55; r.dispatchEvent(new Event('scroll')) })
        for (let i = 0; i < 40 && !(await m.is("[...document.querySelectorAll('#phone .sv')].some((e) => /^心/.test(e.getAttribute('aria-label')) && /is-on/.test(e.className))")); i += 1) await m.adv(16, 16)
        for (const ms of at) { while (t < ms) { await m.adv(10, 10); t += 10 } await m.ev(() => window.SHOT.run(0)); shots.push(await m.page.screenshot({ type: 'jpeg', quality: 92, clip: await box() })) }
        keep(o.name + '-' + look, shots, at.map((x) => x + ' ms')); void sel; return
      }
      if (o.name === '停住') { await top('.sv', H * (look === 'survival' ? 0.44 : 0.464)); await m.adv(7000, 64); await one2(m, '声音停住', look); return }
      if (o.name === '线索') {
        await top('.th', H * 0.45); await m.adv(4400, 64); m.srv.know([Object.assign({}, THOUGHT, { progress: 100, done: true, bonus: [{ k: 'luck', n: 1 }] })]); await m.ev(() => window.M7N.self.loadData()); await m.until("d.chapterParas.some((p) => p.v && p.v.done)", '想通了'); await m.ev(() => window.M7N.self.setData({ pReward: null })); await m.adv(4000, 64)   // 截图台每重画一次就把「获得」卡重传一遍，早收掉的又滑出来：真机不会，拍之前清掉
        await m.tap('.fx-story__act[aria-label="背包"]'); await m.adv(1500); await m.tap('.pb-tab[aria-label="线索"]'); await m.adv(1200); console.log(look, '线索页', JSON.stringify(await m.ev(() => { const d = window.M7N.self.data, all = [...document.querySelectorAll('#phone .cb-n, #phone .tb-name, #phone .tb-clue-copy')].map((e) => e.textContent); return { thoughts: (d.clueBook || {}).thoughts, names: all } }))); await one2(m, '背包线索', look); return
      }
      if (o.name === '想通') { await top('.th', H * 0.45); await m.adv(1200, 32); await m.adv(3200, 64); m.srv.know([Object.assign({}, THOUGHT, { progress: 100, done: true })]); await m.ev(() => window.M7N.self.loadData()); await m.until("d.chapterParas.some((p) => p.v && p.v.done)", '想通了'); await m.adv(1400, 32) }
      const at = { 读到: ['.sv', H * 0.62], 剩一: ['.sv', H * 0.62], 念头: ['.th', H * 0.6], 想通: ['.th', H * 0.5] }[o.name]
      if (o.name === '念头') await m.ev(() => window.M7N.self.setData({ kitReady: true }))
      if (o.name !== '想通') await top(...at); await m.adv(o.name === '念头' ? 700 : 2200, 32); fs.writeFileSync(path.join(TMP, look + '-' + o.name + '.jpg'), await snap())
      console.log(look, o.name, JSON.stringify(await m.ev(() => { const d = window.M7N.self.data; return { gain: (d.pReward || {}).t, low: d.dice.low, lit: d.dice.lit, rows: [...document.querySelectorAll('#phone .sv, #phone .th')].map((e) => { const r = e.getBoundingClientRect(), p = [...document.querySelectorAll('#phone .chfull__para:not(.chfull__para--wide)')][0].getBoundingClientRect(); return [e.className.replace(/\s+/g, ' ').trim(), e.getAttribute('aria-label').slice(0, 8), Math.round(r.left - p.left), Math.round(r.height), Math.round(p.right - r.right)] }) } })))
      if (o.name === '想通') join(look)
    },
  }
}
const one2 = async (m, name, look) => { await m.ev(() => window.SHOT.run(0)); await m.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); fs.writeFileSync(path.join(OUT, name + '-' + CN[look] + '.jpg'), await m.page.screenshot({ type: 'jpeg', quality: 88 })) }
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'story-voice-')); fs.mkdirSync(OUT, { recursive: true })
function tile(files, out, vf) { let r; for (const q of [3, 5, 7, 9, 12]) { r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex', vf, '-q:v', String(q), out]); if (r.status) throw new Error(String(r.stderr)); if (fs.statSync(out).size < 480e3) return } }
function join(look) { const f = ['读到', '剩一', '念头', '想通'].map((n) => path.join(TMP, look + '-' + n + '.jpg')); if (f.every((x) => fs.existsSync(x))) tile(f, path.join(OUT, CN[look] + '-' + W + 'x' + H + '.jpg'), 'hstack=4') }
function keep(name, shots) { const f = shots.map((s, i) => { const p = path.join(TMP, name + i + '.jpg'); fs.writeFileSync(p, s); return p }); tile(f, path.join(OUT, '出字-' + name.replace(/\w+$/, (l) => CN[l]) + '.jpg'), '[0][1][2]hstack=3[a];[3][4][5]hstack=3[b];[a][b]vstack') }
const STATES = process.env.TWO ? { 停住: one({ name: '停住', hp: 3, luck: 0 }), 线索: one({ name: '线索', hp: 3, luck: 1 }) } : process.env.FRAMES ? { 心: one({ name: '心', hp: 3, luck: 0 }), 心剩一: one({ name: '心剩一', hp: 1, luck: 0 }) } : { 读到: one({ name: '读到', hp: 3, luck: 0 }), 剩一: one({ name: '剩一', hp: 1, luck: 5 }), 念头: one({ name: '念头', hp: 3, luck: 0 }), 想通: one({ name: '想通', hp: 3, luck: 0 }) }
const file = path.join(TOOL, 'shoot.js'), st = path.join(TOOL, 'states.js'), mod = new Module(st); mod.filename = st; mod.loaded = true; mod.exports = STATES; require.cache[st] = mod
const HOLE = path.join(X, 'subpackagePass/run/components/run-die/engine/body.js')   // base-9 里票夹那份骰子少拷了 shadow.js，截图台打不了包：拍的时候借正文那份
// 截图工具不认返回守卫那个 0 尺寸的 page-container，面板会整张空着：同 m7-bag/shoot.js，读进来的时候换成 view
const GUARD = path.join(X, 'components/cy/back-guard/index.wxml'), RT = path.join(X, 'scripts/dice-shot/runtime.js')
const real = fs.readFileSync; fs.readFileSync = (f, ...a) => { let s = real(f, ...a); if (process.env.TWO && f === GUARD) s = String(s).split('<page-container').join('<view'); if (process.env.TWO && f === RT) s = String(s).replace('const SILENT = /^(hover-.*', 'const SILENT = /^(hover-.*|max-lines|overflow|show|duration|overlay|custom-style'); if (f === file) s = String(s).replace('W = 390, H = 844', 'W = ' + W + ', H = ' + H).replace(/await sheet\(br,/g, 'void (0 &&'); if (f === HOLE) s = String(s).replace("'./shadow'", "'../../../../../pages/playrun/components/run-die/engine/shadow'"); return s }
process.argv.push('--root', X, '--only', 'mini')
const js = Module._extensions['.js']; Module._extensions['.js'] = (m, f) => (f === file ? m._compile(fs.readFileSync(f, 'utf8').replace(/^#!.*/, ''), f) : js(m, f))
require(file)
