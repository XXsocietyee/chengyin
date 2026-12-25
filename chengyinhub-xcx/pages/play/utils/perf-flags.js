'use strict'
// 阅读面效果构建期开关(真机 A/B;各名字的含义见 fix-reports/perf.md 第三轮)。off: [] = 现状。
// hero lines wfx tilt textfx blur hud radar bgfx cards
module.exports = { off: [] }

const off = module.exports.off
const NAMES = ['hero', 'lines', 'wfx', 'tilt', 'textfx', 'blur', 'hud', 'radar', 'bgfx', 'cards']
const pf = {}
NAMES.forEach((n) => { if (off.indexOf(n) >= 0) pf[n] = true })
// 真机对照：globalData.pf 写名字、逗号连，进页前设，只认走 has() 的几样（wfx 漂浮物、bgfx 背景层跟滑、lines 等）
const live = (n) => { try { return String(getApp().globalData.pf || '').split(',').indexOf(n) >= 0 } catch (e) { return false } }
module.exports.has = (n) => pf[n] === true || live(n)
module.exports.data = { pf, pfOff: ',' + NAMES.filter((n) => pf[n]).join(',') + ',', pfCls: ['blur', 'cards'].filter((n) => pf[n]).map((n) => 'pf-off-' + n).join(' ') }
