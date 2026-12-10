/* subpackageRoam 字典(ns: roamTeamPanel):utils/team-recovery-panel.wxml 的词条。my-teams 与 nearby 两页都 include 它,由 roamTeams / roamNearby 两个 ns 并入 en(页面只 attach 自己的 ns)。WXML 写 {{L.key || '中文原文'}},所以只写 en。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('roamTeamPanel', {
  zh: {},
  en: { isEn: true, tcPanel: 'Pending team actions', tcReload: 'Reload', tcQuery: 'Check result', tcRetry: 'Retry original', tcCancel: 'Stop unsent request', tcReloadRec: 'Reload records', tcNote: 'Stopping won\'t undo applications or approvals already in effect.' }
});
