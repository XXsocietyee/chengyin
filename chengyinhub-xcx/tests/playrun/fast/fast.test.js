'use strict'
/* 要快、要跟手。规则：pet-brief 的 fast.md；量法见 lib.js、measure.js */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), { XCX, LEG, open } = require('./lib.js'), { JOBS } = require('./measure.js')
const C = path.join(XCX, 'pages/playrun/components'), read = (f) => fs.readFileSync(path.join(C, f), 'utf8')
const px = (s) => /translate3d\(([-\d.]+)px,([-\d.]+)px,0\) scale\(([\d.]+)\)/.exec(s).slice(1).map(Number)
const drag = async (x, cls, n, more) => { const q = x.node(cls), at = (i) => ({ x: 60 + i * 2, y: 700 - i * 3 }); x.i.fire(q, 'touchstart', at(0)); await x.tick(); const a = x.count(); for (let i = 1; i <= n; i++) { x.i.fire(x.node(cls), 'touchmove', at(i)); if (more) more(i, at(i)); await x.tick() } return { q, at, sets: x.since(a).sets } }

test('拖球、拖饼干：60 格一次 setData 都没有，每格都在手指底下；松手滑回托盘', async () => {
  for (const [cls, sel] of [['rm__ball', '.rm__toy.is-ball'], ['rm__ck', '.rm__toy.is-ck']]) {
    const x = await open(null, { road: 1, sky: 1 }), r = await drag(x, cls, 60, (i) => assert.deepEqual(px(x.tied[sel]().transform), [i * 2, -i * 3, 1.12], '第 ' + i + ' 格')); assert.equal(r.sets, 0)
    x.i.fire(x.node(cls), 'touchcancel', r.at(60)); await x.wait(100); assert.deepEqual(px(x.tied[sel]().transform), [0, 0, 1]); assert.equal(x.s.drag, null)
  }
})
test('手势接管：系统把普通触摸收走，球不掉；放手照样扔出去。两个只动拿着的那个', async () => {
  const x = await open(null, { road: 1, sky: 1 }), r = await drag(x, 'rm__ball', 3), pan = (state, X, Y, o) => x.s.onToyPan({ state, absoluteX: X, absoluteY: Y, velocityX: 0, velocityY: -900, ...o })
  pan(1, 70, 650); x.i.fire(x.node('rm__ball'), 'touchcancel', r.at(3)); await x.wait(100); assert.ok(x.s.drag, '被收走就掉了'); pan(2, 100, 500); assert.deepEqual(px(x.tied['.rm__toy.is-ball']().transform).slice(0, 2), [40, -200]); assert.equal(x.tied['.rm__toy.is-ck']().transform, 'none')
  pan(3, 100, 480); await x.tick(); assert.equal(x.s.drag, null); assert.equal(x.s.data.ballOut, true); pan(2, 5, 5); assert.deepEqual(px(x.tied['.rm__toy.is-ball']().transform), [0, 0, 1], '放手以后不再跟'); assert.deepEqual(x.e.errors, [])
})
test('没有 Skyline：照旧 setData，位置一样', async () => { const x = await open(null, { road: 1 }); await drag(x, 'rm__ball', 5); assert.match(x.s.data.ballDrag, /translate3d\(10px,-15px,0\) scale\(1\.12\)/); assert.deepEqual(x.tied, {}) })
test('拎着走、话还没说完：60 格气泡跟着走，setData 不超过 2 次；没有 Skyline 时一次只发位置那两样', async () => {
  for (const sky of [1, 0]) {
    const x = await open(null, { road: 1, sky }), g = x.s.selectComponent('#pet'), b = x.s.body(), q = x.node('rm__touch'), y = b.top + b.h / 2, seen = []; x.i.fire(q, 'touchstart', { x: b.x, y }); await x.wait(420); assert.ok(g.data.line, '没说话'); const set = g.setData; g.setData = function (d, f) { seen.push(Object.keys(d)); return set.call(this, d, f) }
    const a = x.count(), spots = new Set(); for (let i = 1; i <= 60; i++) { x.i.fire(q, 'touchmove', { x: b.x + i * 1.5, y: y - i * 3 }); await x.tick(); spots.add(sky ? JSON.stringify(x.tied['.rg__say']()) : g.data.say) }
    assert.ok(spots.size > 25, '气泡没跟着走 ' + spots.size); if (sky) { assert.ok(x.since(a).sets <= 2, x.since(a).sets + ' 次'); const s = g._s.box(), l = x.tied['.rg__say'](); assert.ok(g._h - parseFloat(l.bottom) < s.top) } else seen.forEach((k) => assert.ok(k.length <= 2 || !k.includes('say'), k.join()))
  }
})
test('按下去 0.1 秒内一定有反应：小游戏、拎、摸、丢球、喂、快捷回复', async () => { const l = await Promise.all(Object.keys(JOBS).filter((k) => !/恢复球|扣点/.test(k)).map((k) => JOBS[k](k))); l.forEach((r) => { assert.ok(r.ms <= 100, r.name + ' ' + r.ms); assert.equal(r.err, 0, r.name); if (!/d20/.test(r.name)) assert.equal(r.cv, 0, r.name + ' 动的时候新开了 ' + r.cv + ' 块画布') }) })
test('恢复球、扣点：按下去有反应，动的时候不新开画布', async () => { for (const k of Object.keys(JOBS).filter((q) => /恢复球|扣点/.test(q))) { const r = await JOBS[k](k); assert.ok(r.ms <= 100, k + ' ' + r.ms); assert.equal(r.cv, 0, k) } })

/* ---------- 每个能点的都有按下的样子；看不见的层不吃点击 ---------- */
const FILES = ['run-pet-mode', 'run-ground', 'run-pet', 'run-ball', 'run-feel']
/** 自己画按下样子的：在画布里、或者换成别的类。恢复球那一层只挡手指，本来就没反应 */
const OWN = { 'run-pet-mode': { rm__touch: 'hitOn', 'rm__btn {{btn.cls}}': 'is-down', rm__in: 'typing' }, 'run-ground': { rg__pad: 'press' }, 'run-ball': { rb: 'noop' }, 'run-pet': {} }
const tags = (f) => read(f + '/index.wxml').replace(/<!--[\s\S]*?-->/g, '').match(/<[a-z][\w-]*(?:"[^"]*"|[^>"])*>/g)
function pressed(f, list) {
  const bad = []; list.filter((t) => /(?:bind|catch):?(?:tap|touchstart)=/.test(t)).forEach((t) => {
    const cls = (/ class="([^"]*)"/.exec(t) || [])[1] || '', hov = (/hover-class="([^"]*)"/.exec(t) || [])[1]; if (hov && hov !== 'none') return
    const own = Object.keys(OWN[f] || {}).find((k) => cls.startsWith(k)); if (!own) bad.push(f + ' ' + cls); else { const src = fs.readdirSync(path.join(C, f)).filter((n) => n.endsWith('.js')).map((n) => read(f + '/' + n)).join('') + (f === 'run-ball' ? read('run-ball/engine/game.js') : ''); if (!src.includes(OWN[f][own])) bad.push(f + ' ' + cls + ' 没有自己的按下样子') }
  }); return bad
}
test('能点的都有按下的样子；少了一个就红', () => { FILES.forEach((f) => assert.deepEqual(pressed(f, tags(f)), [])); assert.equal(pressed('run-pet-mode', ['<view class="rm__tab" bindtap="close">']).length, 1) })
const FULL = /(?=[^}]*position:\s*absolute)(?=[^}]*(?:right:\s*0|width:\s*100%))(?=[^}]*(?:height:\s*100%|top:\s*0[^}]*bottom:\s*0|bottom:\s*0[^}]*top:\s*0))/
function eats(f, list, css) {
  const rule = (c) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].split(',').some((s) => s.trim() === '.' + c)).map((m) => m[2]).join(';'), bad = []
  list.slice(1).forEach((t) => { if (/(?:bind|catch):?(?:tap|touch)/.test(t) || /^<(?:run-|slot|block)/.test(t)) return; const c = ((/ class="([^"]*)"/.exec(t) || [])[1] || '').split(/[\s{]/)[0], r = c && rule(c); if (r && FULL.test(r + '}') && !/pointer-events:\s*none/.test(r)) bad.push(f + ' ' + c) }); return bad
}
test('铺满一屏、自己又不管点击的层，都让点击穿过去；恢复球没露出来、按了返回的时候也让', () => {
  const inside = /rm__img|rg__cv|rp__cv|rm__fill|rm__die/   // 长在别的框里，不是盖一屏的
  FILES.forEach((f) => assert.deepEqual(eats(f, tags(f), read(f + '/index.wxss')).filter((s) => !inside.test(s)), [])); assert.equal(eats('x', ['<view>', '<view class="a">'], '.a { position: absolute; left: 0; right: 0; top: 0; bottom: 0; }').length, 1)
  const css = read('run-ball/index.wxss'); assert.match(css, /\.rb \{[^}]*pointer-events: none/); assert.match(css, /\.rb--on \{[^}]*pointer-events: auto/); assert.match(css, /\.rb\.is-back \{[^}]*pointer-events: none/)
})
test('清晰度：恢复球从屏幕的 3 倍起；跟不上时画布换小一档，画好的小图不重烘，球还在原处', async () => {
  const { world } = require(path.join(C, 'run-open/test/kit/mount.js')), S = require(path.join(XCX, 'utils/canvas-scale.js')), { RUN } = require(path.join(C, 'run-ball/demo.js')); S.forget(); const w = world({ W: 390, H: 844 })
  try {
    const m = w.mount(path.join(C, 'run-ball'), { show: true, run: RUN.hp }); await w.T.go(600); const cv = w.canvases[0]; assert.equal(cv.width, 1170); const n = w.canvases.length, now = m.c._game.now, p = S.pace(() => {}); for (let t = 0; t < 26 * 60; t += 26) p.frame(t); m.c._size(); assert.equal(cv.width, 936); w.T.run(32); assert.equal(w.canvases.length, n); assert.ok(m.c._game.now > now); m.detach()
  } finally { S.forget(); w.end() }
})
