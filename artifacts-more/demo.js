// 开了掷骰、从票夹「查看记录」再进来的那本：按钮照 run-stage/engine/dress.js 真的给法
const D = require('../artifacts-all/demo.js'), { dress } = require('../chengyinhub-xcx/pages/playrun/components/run-stage/engine/dress.js');
const { actions, column } = dress({ name: 'run-passport', data: {} }, null, {}), one = D.scenes.全有;
module.exports = { scenes: { 掷骰: { ...one, app: { ...one.app, getUserID: () => '' }, wx: { getStorageSync: () => '', setStorageSync() {}, createInnerAudioContext: () => ({ onError() {}, play() {}, stop() {}, destroy() {} }) }, props: { ...one.props, data: { ...one.props.data, actions, column } } } } };
