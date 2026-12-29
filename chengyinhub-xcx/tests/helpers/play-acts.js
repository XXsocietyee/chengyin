'use strict'
// 背包和提示面板里点了才用的动作在 playkit 或 subpackagePass 的 *-acts.js，故事页那份只有同名的桩。node 里没有 require.async，
// 单测用这里把两份合起来：等于「已经取过来」之后的样子（桩本身在 play-click-acts.test.js 里测）。
const PAIRS = { 'theme-plans': 'theme-plan-acts', 'theme-trade': 'theme-trade-acts', 'theme-player-ops': 'theme-player-ops-acts', 'coop-help-methods': 'coop-help-acts',
  'theme-backpack': 'theme-backpack-acts', 'play-help-panel': 'play-help-acts',
  'play-hud-overlays': 'play-hud-overlays-acts', 'play-stage-pops': 'play-stage-pops-acts',
  'xmas-play': 'xmas-play-acts', 'play-fly': 'play-fly-acts' }
const deps = (view, ...args) => view.kit ? view.kit(...args) : require('../../pages/play/utils/coop-help.js')
function extraOps(name, view, ...args) {
  if (name === 'theme-backpack' && view.opsKit) {
    return require('../../subpackagePass/play/utils/theme-backpack-ops.js').methods(view.opsKit(...args))
  }
  return {}
}
function actsPath(name) {
  const folder = name === 'coop-help-methods' || name === 'theme-plans' || name === 'play-fly' || name === 'play-hud-overlays' || name === 'play-stage-pops' ? 'subpackagePass/play' : 'pages/playkit'
  return folder + '/utils/' + PAIRS[name] + '.js'
}
function loadActs(name) {
  return require('../../' + actsPath(name))
}
function ready(name) {
  const view = require('../../pages/play/utils/' + name + '.js'), acts = loadActs(name)
  return { ...acts, ...view, methods: (...args) => ({ ...view.methods(...args), ...extraOps(name, view, ...args), ...acts.methods(deps(view, ...args)) }) }
}
/** 整页跑 pages/play/index.js 的测试：只要取过来的那一份，盖在页面的桩上 */
const taken = (name, ...args) => {
  const view = require('../../pages/play/utils/' + name + '.js')
  return { ...extraOps(name, view, ...args), ...loadActs(name).methods(deps(view, ...args)) }
}
module.exports = { PAIRS, deps, ready, taken, actsPath }
