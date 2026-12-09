'use strict'
// AUDIT-SYSTEM(proto-parity-1208):底乐起停对齐原型 web/src/world/walk.js
//   ambience():gain 0 → 目标,linearRampToValueAtTime(.., now + 2.5) —— 2.5s 线性淡入;
//   ambienceStop():linearRampToValueAtTime(0, now + .8),之后才 stop —— 0.8s 淡出。
// 旁白压低音量随时接管正在走的淡入(setVolume 取消淡变)。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const fade = require('../../pages/play/utils/bgm-fade.js')

function fakeCtx() {
  return { volume: 1, plays: 0, stopped: 0, destroyed: false, play() { this.plays++ }, stop() { this.stopped++ }, destroy() { this.destroyed = true } }
}

test('时长照原型:淡入 2.5s、淡出 0.8s', () => {
  assert.equal(fade.FADE_IN_MS, 2500)
  assert.equal(fade.FADE_OUT_MS, 800)
})

test('fadePlan 线性、末步恒等于目标、音量夹在 0..1', () => {
  const p = fade.fadePlan(0, 0.25, 2500)
  assert.equal(p.length, 25)
  assert.equal(p[p.length - 1].atMs, 2500)
  assert.equal(p[p.length - 1].volume, 0.25)
  assert.equal(p[0].volume, 0.01)
  for (let i = 1; i < p.length; i++) assert.ok(p[i].volume >= p[i - 1].volume)
  assert.deepEqual(fade.fadePlan(0.3, 0.3, 800), [{ atMs: 0, volume: 0.3 }])
  assert.deepEqual(fade.fadePlan(0, 2, 0), [{ atMs: 0, volume: 1 }])
})

test('playIn:从 0 起播,2.5s 到目标;中途压低接管', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const c = fakeCtx()
  fade.playIn(c, 0.25)
  assert.equal(c.plays, 1)
  assert.equal(c.volume, 0)
  t.mock.timers.tick(1250)
  assert.ok(c.volume > 0.1 && c.volume < 0.15, '一半时间一半音量:' + c.volume)
  fade.setVolume(c, 0.1)
  t.mock.timers.tick(2000)
  assert.equal(c.volume, 0.1, '压低后淡入不再把音量抬回去')
})

test('stopOut:0.8s 淡到 0 才 stop + destroy', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const c = fakeCtx(); c.volume = 0.35
  fade.stopOut(c)
  t.mock.timers.tick(400)
  assert.equal(c.destroyed, false)
  assert.ok(c.volume > 0 && c.volume < 0.35)
  t.mock.timers.tick(400)
  assert.equal(c.volume, 0)
  assert.equal(c.stopped, 1)
  assert.equal(c.destroyed, true)
})

test('游玩页主题 / 站点配乐都走淡入淡出,不再直接 play() / stop()', () => {
  const js = fs.readFileSync(path.join(__dirname, '../../pages/play/index.js'), 'utf8')
  const body = (name) => { const i = js.indexOf('  ' + name + '('); return js.slice(i, js.indexOf('\n  },', i)) }
  ;['_startThemeBgm', '_syncStationBgm'].forEach((n) => {
    assert.match(body(n), /bgmFade\.playIn\(ctx,/, n)
    assert.doesNotMatch(body(n), /\bctx\.play\(\)/, n)
  })
  ;['_stopThemeBgm', '_stopStationBgm'].forEach((n) => {
    assert.match(body(n), /bgmFade\.stopOut\(/, n)
    assert.doesNotMatch(body(n), /\.stop\(\);/, n)
  })
  assert.match(body('_duckBgm'), /bgmFade\.fadeTo\(this\._themeBgm,[^\n]*BGM_DUCK_MS\);/)
  assert.match(body('_duckBgm'), /bgmFade\.fadeTo\(this\._stationBgm,[^\n]*BGM_DUCK_MS\);/)
})

test('旁白压低照原型 walk.js:.55 → .3 的比例、0.4s 斜坡', () => {
  const js = fs.readFileSync(path.join(__dirname, '../../pages/play/index.js'), 'utf8')
  const vol = JSON.parse(js.match(/const BGM_VOLUME = (\{[^}]*\})/)[1].replace(/(\w+):/g, '"$1":'))
  const duck = JSON.parse(js.match(/const BGM_DUCKED = (\{[^}]*\})/)[1].replace(/(\w+):/g, '"$1":'))
  Object.keys(vol).forEach((k) => assert.ok(Math.abs(duck[k] / vol[k] - 0.3 / 0.55) < 0.005, k))
  assert.match(js, /const BGM_DUCK_MS = 400;/)
})
