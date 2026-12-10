/* subpackageRoam 字典(ns: roamWidgets):proto-cam 取景卡、slide-confirm 滑动确认、roam-place-card 地点卡、roam-atmos-entry 转场。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('roamWidgets', {
  zh: { camDenied: '相机没授权，去设置里打开', camFail: '相机无法打开，去设置里检查权限', slide: '滑动确认', release: '松手确认', done: '已确认' },
  en: {
    isEn: true, camDenied: 'Camera not allowed — turn it on in Settings', camFail: 'Can\'t open the camera — check permissions in Settings', slide: 'Slide to confirm', release: 'Release to confirm', done: 'Confirmed',
    camOpening: 'Opening camera', camClose: 'Close viewfinder', camExitFull: 'Exit full screen', camFull: 'Full screen', camFlip: 'Flip camera', camShoot: 'Take photo', slideSuffix: ', slide to confirm',
    pcClose: 'Close place card', pcOpen: 'Open ', pcOpenMap: ', open in map', pcNavTo: 'Directions to ', pcNav: 'Directions', pcShareLabel: 'Share ', pcShare: 'Share', pcCloseShort: 'Close', atmSkip: 'Skip intro'
  }
});
