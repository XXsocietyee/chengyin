// 每种天录一段：左网页右小程序，真故事页。打开浏览器、编译页面都是 m7-aa/shoot.js（它又用 M7-n 的），这里给状态、逐帧录、拼 mp4。
// 用法：node shoot.js --tool <dice/m7-n 那份检出>/chengyinhub-xcx/tests/playrun/m7-n --proto <origin/proto/dice-run 那份>/proto --look survival --pal default --film 临时目录 [--sec 10] [--step 40] [--name 末世-雷暴]
// 再加 --state 量 ：不录，藏掉字和按钮量两样，写进 临时目录/名字/*.png，再用 measure.js 算：打闪最亮那一帧的底；Skyline 的两头和不分两头时差多少（照它的画法在浏览器里摆的，不是真机）。
// 截图工具的组件没有 this.animate，这里补上（浏览器自己的动画接口，跟着假时间走）。
'use strict'
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const take = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv.splice(i, 2)[1] }
process.env.SKY_FILM = path.resolve(take('--film', '/tmp/m7-sky')); process.env.SKY_SEC = take('--sec', '10'); process.env.SKY_STEP = take('--step', '40'); process.env.SKY_NAME = take('--name', 'one')
if (!process.argv.includes('--state')) process.argv.push('--state', '正文')
if (!process.argv.includes('--out')) process.argv.push('--out', process.env.SKY_FILM)
const RT = path.join(__dirname, '../../../scripts/dice-shot/runtime.js'), read = fs.readFileSync
fs.readFileSync = (f, ...a) => {
  const s = read(f, ...a); if (f !== RT) return s
  const was = "['animate', 'clearAnimation', 'applyAnimatedStyle', 'clearAnimatedStyle', 'createMediaQueryObserver'"; if (!String(s).includes(was)) throw new Error('dice-shot 变了')
  return String(s).replace(was, `const kf = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => (k === 'ease' ? ['easing', v] : [k, v])));
    self.animate = (sel, frames, ms, cb) => { find(inst, sel).forEach((e) => { if (e.__a) e.__a.cancel(); e.__a = e.animate(frames.map(kf), { duration: ms, fill: 'forwards' }); }); if (cb) R.vt.setTimeout(() => cb.call(self), ms); };
    self.clearAnimation = (sel) => { find(inst, sel).forEach((e) => { if (e.__a) e.__a.cancel(); e.__a = null; }); };
    self.applyAnimatedStyle = (sel, fn) => { R.vt.onFrame(() => find(inst, sel).forEach((e) => Object.assign(e.style, fn()))); };
    ['clearAnimatedStyle', 'createMediaQueryObserver'`)
}
const f = path.join(__dirname, '../m7-aa/states.js'), m = new Module(f); m.filename = f; m.loaded = true; m.exports = require('./states.js'); require.cache[f] = m
require('../m7-aa/shoot.js')
