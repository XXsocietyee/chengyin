'use strict'
// 背包和提示面板里点了才用的动作在 pages/playkit/utils/*-acts.js，故事页那份只有同名的桩。node 里没有 require.async，
// 单测用这里把两份合起来：等于「已经取过来」之后的样子（桩本身在 play-click-acts.test.js 里测）。
const PAIRS = { 'theme-plans': 'theme-plan-acts', 'theme-trade': 'theme-trade-acts', 'theme-player-ops': 'theme-player-ops-acts', 'coop-help-methods': 'coop-help-acts',
  'theme-backpack': 'theme-backpack-acts', 'play-help-panel': 'play-help-acts' }
const deps = (view, req) => view.kit ? view.kit(req) : require('../../pages/play/utils/coop-help.js')
function ready(name) {
  const view = require('../../pages/play/utils/' + name + '.js'), acts = require('../../pages/playkit/utils/' + PAIRS[name] + '.js')
  return { ...acts, ...view, methods: (req) => ({ ...view.methods(req), ...acts.methods(deps(view, req)) }) }
}
/** 整页跑 pages/play/index.js 的测试：只要取过来的那一份，盖在页面的桩上 */
const taken = (name, req) => require('../../pages/playkit/utils/' + PAIRS[name] + '.js').methods(deps(require('../../pages/play/utils/' + name + '.js'), req))
module.exports = { PAIRS, deps, ready, taken }
