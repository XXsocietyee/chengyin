// §26.1 合作局共享帮助面板(play 页 mixin)。纯规则在 coop-help.js;这里只管请求、在途与回执。
const coop = require('./coop-help.js');
const toast = require('../../../utils/toast.js');
const { clickMixin } = require('./play-lazy.js');

const data = { coopHelp: null };

// 提示与背包共用一个分包，取不到时再次点击重新取
const acts = clickMixin(() => require.async('../../../subpackagePass/play/utils/coop-help-acts.js'), [
  'openCoopHelp', 'closeCoopHelp', '_coopCdStop', '_coopCdTick', 'useCoopHelp', 'askCoopSkip', 'cancelCoopSkip', 'confirmCoopSkip', '_coopSend',
]);

function methods(req) {
  const api = { _coopReq: req, ...acts.methods(coop) };
  const open = api.openCoopHelp;
  api.openCoopHelp = function (e) {
    if (acts.ready()) return open.call(this, e);
    const key = e.currentTarget.dataset.key;
    const view = this.data.themeBag || {}, session = (view.cooperation || {}).gameSessionId;
    const instance = (coop.question(view.cooperation, key) || {}).runtimeInstance;
    const current = () => {
      const bag = this.data.themeBag || {}, team = bag.cooperation;
      return !this._playDisposed && !this._themeHidden && this.data.themeBackpackOpen
        && this.data.themeBackpackTab === 'game' && team && team.gameSessionId === session
        && instance && (coop.question(team, key) || {}).runtimeInstance === instance;
    };
    if (this._coopOpening && this._coopOpening()) return false;
    this._coopOpening = current;
    return acts.load().then(m => current() && m.openCoopHelp.call(this, e), () => {
      if (current()) toast('没连上，再点一次');
      return false;
    }).finally(() => { if (this._coopOpening === current) this._coopOpening = null; });
  };
  return api;
}

module.exports = { data, methods };
