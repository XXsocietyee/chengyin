#!/usr/bin/env node
'use strict'
// 截图。node shots.js --out 目录 [--dir 片子目录 --art 宠物图目录]
//   不给 --dir 用自己编的样片。给了就用那份真片子：maps/1.json（线路清单）、film/1.json（片子清单）、清单里写的文件、f/<第几格>.jpg、count（几格）、nodes.json、pics/。真片子的图不许放进公开仓库。
const { launch, sample, open, fs, path, S } = require('./rig.js')
const A = process.argv.slice(2), arg = (k, d) => (A.includes(k) ? A[A.indexOf(k) + 1] : d), OUT = path.resolve(arg('--out', 'out')), DIR = arg('--dir'), ART = arg('--art')
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f) : undefined), art = (k) => (ART ? read(`${ART}/${k}.webp`) : undefined)
async function sheet(b, name, list, cols = list.length, wide = 300) {
  const q = await b.newPage({ viewport: { width: cols * (wide + 8) + 8, height: 400 } }); await q.setContent(`<body style="margin:0;background:#3b3b3b;color:#fff;font:14px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${wide}px);gap:8px;padding:8px;align-items:start">${list.map(([k, d]) => `<div>${k}<img style="width:100%;display:block;margin-top:4px" src="data:image/jpeg;base64,${d.toString('base64')}"></div>`).join('')}</div>`)
  await q.waitForTimeout(150); await q.screenshot({ path: path.join(OUT, name), type: 'jpeg', quality: 86, fullPage: true }); await q.close(); console.log(name)
}
;(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b = await launch(), all = DIR ? null : await sample(b), files = DIR ? (u) => read(path.join(DIR, u)) : all
  const base = { files, art, scale: 2, ...(DIR ? { frames: Number(read(`${DIR}/count`)), nodes: JSON.parse(read(`${DIR}/nodes.json`)) } : {}) }, bad = []
  const has = (t) => t.until(() => { const f = (window.FLY._flyLayout || {}).film; return f && f.src && f.first && f.last && f.map && f.end }, '片子下好'), done = async (t, k) => { bad.push(...t.errs.map((e) => k + ' ' + e)); await t.close() }
  const GAP = Math.floor((base.frames || S.FRAMES) / 30 / 1.25 * 1000 / 5.2)
  const lift = async (t) => { await t.at(() => window.FLY.hold()); await t.until(() => window.FLY.set, '备好'); await t.at(() => window.FLY.fly()) }
  const runs = {
    async 开场() { const t = await open(b, base), l = []; await has(t); await lift(t); await t.go(40); for (let i = 0; i < 6; i++) { l.push([`开场 ${40 + i * GAP} 毫秒`, await t.shot()]); await t.go(i < 5 ? GAP : 0) } await sheet(b, '开场-6格.jpg', l); await t.until(() => window.FLY.selectComponent('#routeFly').data.filmEnd, '播完'); await t.go(160); const e = await t.shot(); await t.go(1700); await sheet(b, '播完和路线卡.jpg', [['播完，停在末格', e], ['路线卡浮上来', await t.shot()]], 2, 390); await done(t, '开场') },
    async 路线图() { const t = await open(b, base), l = []; await has(t); await t.at(() => window.FLY.last()); await t.go(400); await t.until(() => (window.FLY.job() || {}).full, '底备好', 30000); await t.at(() => window.FLY.take()); await t.go(40); let was = 40; for (const k of [900, 1600, 2400, 3200, 4000, 4700]) { await t.go(k - was); was = k; l.push([`路线图 ${k} 毫秒`, await t.shot()]) } await sheet(b, '结局路线图-6格.jpg', l); await done(t, '路线图') },
    async 三种屏() { const l = await Promise.all([[390, 844], [320, 568], [430, 932]].map(async ([w, h]) => { const t = await open(b, { ...base, w, h }); await has(t); await lift(t); await t.until(() => window.FLY.selectComponent('#routeFly').data.filmEnd, '播完'); await t.go(160); const e = await t.shot(); await t.at(() => window.FLY.last()); await t.go(400); await t.until(() => (window.FLY.job() || {}).full, '底备好', 30000); await t.at(() => window.FLY.take()); await t.go(4760); const m = await t.shot(); await done(t, w); return [[`开场末格 ${w}×${h}`, e], [`路线图停下来 ${w}×${h}`, m]] })); await sheet(b, '三种屏.jpg', [...l.map((q) => q[0]), ...l.map((q) => q[1])], 3, 330) },
    async 坏了() { const l = await Promise.all([['片子下来是一页报错的字', { files: (u) => (/\.mp4$/.test(u) ? Buffer.from('<html>oops</html>') : DIR ? files(u) : files[u]) }], ['片子没有（404）', { files: (u) => (/\.mp4$/.test(u) ? 404 : DIR ? files(u) : files[u]) }], ['播放器报错', { play: 'err' }], ['减弱动态：直接末格', { reduced: true }]].map(async ([k, more]) => { const t = await open(b, { ...base, ...more }); await t.until(() => (window.FLY._flyLayout || {}).film && window.FLY._flyLayout.film.last && window.FLY._flyLayout.film.first, '图下好'); if (more.play || more.reduced) await has(t); else await t.go(400); await lift(t); await t.go(1500); const s = await t.shot(); await done(t, k); return [k, s] })); await sheet(b, '片子坏掉.jpg', l, 4, 300) },
  }
  const want = arg('--only'); await Promise.all(Object.keys(runs).filter((k) => !want || want.split(',').includes(k)).map((k) => runs[k]().catch((e) => bad.push(k + ' ' + e.message)))); await b.close(); console.log(bad.length ? '报错：\n' + bad.join('\n') : '没有报错'); process.exit(bad.length ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
