'use strict';
// 到达定位精度:阈值只在这里定义一次。
// r17 L23 / c7-P2-4:与服务端同口径,取 arrival-policy.v2 的 START.maxAccuracyMeters(200m)。
// 原来写死 80m(注释说后端也按 80 拒),实际服务端开局闸是 ArrivalPolicy.startViolation 的 200m,开局后各站不看定位;
// 室内 80–200m 精度时「我已到达」永远不亮,而服务端本会接受。精度缺失(空)后端一律拒绝(ARRIVE_ACCURACY_MISSING),
// 所以自动点亮只在拿到合法精度且 ≤ 阈值时才发(canAutoArrive)。
const { START } = require('./arrival-radius.js');
const MAX_ACCURACY_M = START.maxAccuracyMeters;
const LOW_ACCURACY_KEYWORD = '定位精度不足';
const LOW_ACCURACY_HINT = '定位精度不足 · 可扫码完成';
// c1-P2-3:街面路线没有站点码，不提扫码，改成能做的那一步
const LOW_ACCURACY_HINT_NO_CODE = '定位精度不足 · 走到开阔处再试';
const lowAccuracyHint = (hasStationCodes) => (hasStationCodes ? LOW_ACCURACY_HINT : LOW_ACCURACY_HINT_NO_CODE);
/** r17 L23 / c7-P2-5:开局「定位不准」弹窗的出路 */
const ACCURACY_LOW_ADVICE = '到室外开阔处再试；苹果手机请在系统设置里为微信打开「精确位置」';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);

/** 取出可上报的精度(米);缺失/非法返回 undefined(JSON 序列化时整字段省略) */
function accuracyOf(loc) { return loc ? num(loc.accuracy) : undefined; }
function isLowAccuracy(accuracy) { const a = num(accuracy); return a !== undefined && a > MAX_ACCURACY_M; }
/** 自动到达是否值得发:精度必须已知且不超阈值;缺失/非法后端必拒,发了只会每次定位回调刷一次拒绝 */
/** r17-L33 高楼间精度在 80 米上下跳:提示进「不足」按 >80,退出要回到 ≤60(滞回),不再每秒翻一次 */
const RECOVER_ACCURACY_M = Math.round(MAX_ACCURACY_M * 0.75);   // r17-L33 滞回回落线;integ/r17:L23 把不足线对齐服务端 200 米后按原 60/80 的比例取 150 米
function lowWithHysteresis(wasLow, accuracy) { const a = num(accuracy); return a !== undefined && (wasLow ? a > RECOVER_ACCURACY_M : a > MAX_ACCURACY_M); }
function canAutoArrive(accuracy) { const a = num(accuracy); return a !== undefined && a <= MAX_ACCURACY_M; }
function isLowAccuracyMsg(msg) { return typeof msg === 'string' && msg.indexOf(LOW_ACCURACY_KEYWORD) >= 0; }
/**
 * r17 L23 / c7-P2-4:精度提示只在还要开局定位时出;路线没有站点码就不提「可扫码」;
 * 精度够用时回到普通「定位已开启」文案。
 */
function accuracyHint(low, c) {
  if (low && c.startNeeded) return lowAccuracyHint(c.hasCodes);   // integ/r17:无站点码时与 c1-P2-3 同一句
  return Number(c.mode) === 1 ? '定位已开启 · 仅开局核验，后续各站无需定位' : '定位已开启';
}

module.exports = { MAX_ACCURACY_M, RECOVER_ACCURACY_M, LOW_ACCURACY_HINT, LOW_ACCURACY_HINT_NO_CODE, lowAccuracyHint, ACCURACY_LOW_ADVICE, accuracyOf, isLowAccuracy, lowWithHysteresis, canAutoArrive, isLowAccuracyMsg, accuracyHint };
