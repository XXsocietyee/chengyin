// 游玩页开局定位规则(主包,不占 pages/play 体积;pages/play/utils/play-location-once.js 挂到页面上)。
// 2026-12-14 业主「一开始不需要在第一站附近，起点不用卡太紧；起点没有圣诞树，也没有扫站点码；点开启定位没有任何反馈」:
//   · 圣诞颂歌(xmas-gate.isCarol)不设开局闸:不问定位、不判 300 米;路线没有印好的站点码,不给「扫站点码 / 扫码到达」。
//   · 取位置失败一律有反馈:手机定位关 → 弹窗(本页一次,之后轻提示);隐私指引 → 轻提示;
//     微信里拒绝授权 → 「怎么打开」引导(一次,之后轻提示);超时 / 其它 → 「定位失败，请稍后再试」。
const cyModal = require('../modal.js');
const cyToast = require('../toast.js');
const xmasGate = require('../xmas-gate.js');

const OFF_TEXT = '请在手机「设置」里打开定位服务，并允许微信使用位置。';
const TEXT = {
  privacy: '需先同意隐私保护指引才能定位',
  denied: '请点右上角「···」→「设置」→「位置信息」打开',
  other: '定位失败，请稍后再试',
};
const GUIDE = {
  title: '打开定位',
  content: '点右上角「···」→「设置」→「位置信息」，选「仅在使用小程序期间」。',
  confirmText: '去设置',
  cancelText: '扫站点码',
};

/** 这条路线开局不卡定位、也没有站点码(圣诞颂歌) */
function freeStart(topicId) { return xmasGate.isCarol(topicId); }

/** wx.getLocation 失败归类:privacy / off(手机定位关或微信没有系统定位权限)/ denied(微信里拒绝)/ other */
function failKind(err) {
  const msg = String((err && err.errMsg) || '');
  if (/privacy/i.test(msg)) return 'privacy';
  if (/switchoff|system permission|location ?service/i.test(msg)) return 'off';
  if (/auth|deny|denied|authorize|permission/i.test(msg)) return 'denied';
  return 'other';
}

/** 从抽屉「自动记录足迹 / 到点提醒」点进来时的说明(业主 12-23 确认) */
const SWITCH_WHY = '用来记录路线和到站提醒，只在本页前台使用。';

/** 首次请求定位的说明;圣诞颂歌不提第一站,取消键是「暂不开启」 */
function ask(topicId) {
  return freeStart(topicId)
    ? { content: '用来在地图上显示你的位置，只在本页前台使用。', cancel: '暂不开启' }
    : { content: '确认你在第一站附近，只在本页前台使用。', cancel: '扫站点码' };
}

/** 取位置失败的反馈。page 需有 data.topicId、_scanInstead、_relocateSilently;返回 true = 弹了「怎么打开」引导 */
function guide(page, err) {
  const kind = failKind(err);
  if (kind === 'off' && !page._locOffShown) {
    page._locOffShown = true;
    cyModal.show({ title: '打开手机定位', content: OFF_TEXT, showCancel: false, confirmText: '知道了' });
    return false;
  }
  if (kind !== 'denied' || page._locGuideShown) { cyToast(kind === 'off' ? OFF_TEXT : TEXT[kind]); return false; }
  page._locGuideShown = true;
  cyModal.show(Object.assign({}, GUIDE, {
    cancelText: page._locAsk().cancel,
    success(r) {
      if (r && r.cancel) { page._scanInstead(); return; }
      if (!r || !r.confirm || typeof wx.openSetting !== 'function') return;
      wx.openSetting({
        success(s) { if (s && s.authSetting && s.authSetting['scope.userLocation']) page._relocateSilently(); },
        fail() {},
      });
    },
  }));
  return true;
}

/** 1.05 carol-taps A1:到达被服务端以缺定位(ARRIVE_LOCATION_MISSING 等)拒绝时取一次位置再到达,不在 toast 上打转;
 *  已开定位就强制重取,没开就走 _locateThen(说明 / 设置引导)。30 秒内只重试一次。返回 true = 已接手 */
function refix(page, retry, now) {
  const t = now || Date.now();
  if (t - (page._arriveFixAt || 0) < 30000) return false;
  page._arriveFixAt = t;
  if (page.data.gpsOk) page._relocateForced(retry);
  else { page._loc = null; page._locateThen(retry); }
  return true;
}

/** z54:交照片 / 打卡要带位置 → 先问同一张「开启定位」。同一处(host)同一局 / 地点(run)同意过不再问;没同意按取消回 fail,不读 */
function askedLocation(host, run, o) {
  if (run && host._locOk === run) { wx.getLocation(o); return; }
  const no = () => { const e = { errMsg: 'getLocation:fail cancel' }; o.fail(e); if (o.complete) o.complete(e); };
  cyModal.show({
    title: '开启定位', content: o.why || '用位置确认你在这一带。', confirmText: '开启定位', cancelText: '暂不开启',
    success(r) {
      if (!r || !r.confirm) { no(); return; }
      host._locOk = run; wx.getLocation(o);
    },
    fail: no,
  });
}

module.exports = { askedLocation, freeStart, failKind, ask, guide, refix, SWITCH_WHY, GUIDE, OFF_TEXT, TEXT };
