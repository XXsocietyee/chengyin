// node land.js look 输出目录：进场变透以前最后一格（a）、同一刻底下的掷骰屏（b）、收掉以后第一格（c）
// 环境变量：ENTER_ART、ENTER_SITE 见 artifacts-enter/all/看/lib.js；UP 场景图放哪（名字「look-default-far…webp」，没有的用包里的小图）
const path = require('path'), fs = require('fs'), L = require('../artifacts-enter/all/看/lib.js'), X = path.join(__dirname, '../chengyinhub-xcx/subpackagePass/enter/')
const [look, out] = process.argv.slice(2), KIT = { star: 'star-back', cyber: 'cyber', paper: 'paper', surv: 'survival' }[look], K = require(X + (look === 'star' ? 'star' : KIT) + '.js')
;(async () => {
  const T = await L.open({ look }); fs.mkdirSync(out, { recursive: true })
  const UP = process.env.UP
  await T.pg.route(/finale-scene\/v1\//, (r) => { const n = path.basename(new URL(r.request().url()).pathname), k = n.replace(/-[0-9a-f]{8}\.webp$/, ''), f = UP && (fs.existsSync(path.join(UP, n)) ? n : fs.readdirSync(UP).find((x) => x.startsWith(k))); return f ? r.fulfill({ contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(UP, f)) }) : r.abort() })
  await T.go('/subpackageMember/signup/index'); await T.until('p._enter && p._enter.ready', '备好', 30000); await T.run(1200); await T.skip(1); await T.start()
  await T.until("p.route.startsWith('pages')", '换页', 9000, 16)
  const show = Number(process.env.AT) || K.MS - (Number(process.env.LEFT) || 160); console.log(look, { MS: K.MS, LAND: K.LAND, SHOW: K.SHOW, HAND: K.HAND })
  const hide = (v) => T.pg.evaluate((v) => { const e = document.querySelector('.enter-in') || [...document.querySelectorAll('*')].find((c) => /enter-in(__cv)?/.test(String(c.className))); if (e) e.style.visibility = v ? 'hidden' : ''; return !!e && e.className }, v)
  await T.until(`p._enter && p._enter.t >= ${show} || (d.enterIn && !d.enterIn.on)`, '到末尾', 15000, 16)
  await T.skip(false); await T.run(16); await T.shot(out + '/a.png'); console.log('藏', await hide(true), await T.page('p._enter && p._enter.t')); await T.shot(out + '/b.png'); await hide(false)
  await T.until('!d.enterIn.on', '收掉', 15000, 16); await T.shot(out + '/c.png'); console.log(T.errors.slice(0, 3)); await T.close()
})().catch((e) => { console.error(look, e.message); process.exit(1) })
