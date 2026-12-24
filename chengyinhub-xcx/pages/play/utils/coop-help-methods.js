// §26.1 合作局共享帮助面板(play 页 mixin)。纯规则在 coop-help.js;这里只管请求、在途与回执。
const coop = require('./coop-help.js');
const { clickMixin } = require('./play-lazy.js');

const data = { coopHelp: null };

// 点开以后的读、用、跳过、倒数都在 playkit 分包
const acts = clickMixin(() => require.async('../../playkit/utils/coop-help-acts.js'), [
  'openCoopHelp', 'closeCoopHelp', '_coopCdStop', '_coopCdTick', 'useCoopHelp', 'askCoopSkip', 'cancelCoopSkip', 'confirmCoopSkip', '_coopSend',
]);

function methods(req) {
  return { _coopReq: req, ...acts.methods(coop) };
}

module.exports = { data, methods };
