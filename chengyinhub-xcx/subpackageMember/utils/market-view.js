const moneyFormat = require('../../utils/money-format.js')
// §17.1 / §17.2 / §17.3 / §17.4 / P6:通行证与礼品只读服务端事实。
// - 可买与否只看服务端:列表只来自 /api/marketing/product/list(listSellable),购买按钮只在
//   报价回 availablePayModes 非空时出现;现金关闭写 cashUnavailableReason,不自判。
// - 价格、期限、席位、覆盖作品都原样显示,不乘人数、不拼折扣。
// - 礼品:待领取时买家也不能玩;领取页按 reasonCode 分别说,不泄露他人订单。
const datetime = require('../../utils/datetime.js');
const i18n = require('../../utils/i18n');
require('../i18n/memberMarket');
const tt = (k, p) => i18n.t('memberMarket', k, p);

function ts(v) {
  const t = datetime.toTimestamp(v);
  return Number.isFinite(t) ? t : null;
}
function isNum(v) {
  return v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
}
function day(v) {
  const t = ts(v);
  return t === null ? '' : datetime.formatDayDots(t);
}

const KIND_TEXT = {
  1: '单关票', 2: '城市包', 3: '时限通票', 4: '固定期年卡',
  5: '团体票', 6: '学校团体票', 7: '礼品通行证', 8: '加座'
};
const { PAY_MODE, FULFILLMENT, REASON_TEXT, reasonText, orderRequest } = require('../shared/utils/commerce/product-order.js');
const ROUTE = { SELF_PLAY: 1, TICKET: 2, EXTRA_SEAT: 3 };

/** 期限文案:固定期是固定有效期,不写订阅;首次使用型写「首次游玩起」。 */
function validityText(p) {
  if (!p) return '';
  const k = Number(p.validityKind);
  if (k === 1 && isNum(p.validDays)) return tt('validAfterBuy', { n: Number(p.validDays) });
  if (k === 2) {
    const from = day(p.fixedValidFrom);
    const to = day(p.fixedValidTo);
    if (from && to) return from + ' – ' + to;
    return to ? tt('validTo', { d: to }) : '';
  }
  if (k === 3 && isNum(p.validDays)) return tt('validFirstPlay', { n: Number(p.validDays) });
  return '';
}

/** 价格只显示服务端给的单价;现金为空写积分价;都为空不显示价格(不写 0)。 */
function priceText(cash, points) {
  const parts = [];
  if (isNum(cash)) parts.push('¥' + moneyFormat.decimalText(cash));
  if (isNum(points)) parts.push(tt('pts', { n: Number(points) }));
  return parts.join(' / ');
}

function productCard(p) {
  if (!p || !p.productId) return null;
  const items = Array.isArray(p.items) ? p.items : [];
  return {
    id: p.productId,
    name: p.productName || '',
    kind: KIND_TEXT[p.productKind] ? tt('kind' + Number(p.productKind)) : '',
    city: p.saleCity || '',
    validity: validityText(p),
    seats: isNum(p.seatCount) && Number(p.seatCount) > 1 ? tt('people', { n: Number(p.seatCount) }) : '',
    price: priceText(p.cashPrice, p.pointsPrice),
    coverCount: items.length,
    topics: items.map((it) => it && it.topicTitle).filter(Boolean),
    giftAllowed: Number(p.giftAllowed) === 1 && Number(p.productKind) !== 7,
    // 礼品通行证(kind=7)只能走赠送履约
    giftOnly: Number(p.productKind) === 7,
    // §17.3 加座:独立增购分支未合入,只显示不可用原因,不报价、不收款
    isExtraSeat: Number(p.productKind) === 8 || Number(p.purchaseRoute) === ROUTE.EXTRA_SEAT
  };
}

// reasonCode → 人话的码表在 utils/commerce/product-order.js(主题页结算层共用)

/**
 * 报价 → 购买区。
 * - route=2 团体/学校:不出本域购买按钮,给原报名结算入口(checkout 指针)。
 * - route=3 加座:只显示不可用原因(§17.3 共享分支未合入,不先收款)。
 * - 其它:availablePayModes 里有什么出什么;现金关闭写原因。
 */
function purchaseView(quote) {
  const out = { state: 'unavailable', reason: '', payModes: [], total: '', checkout: null, expiresAt: null };
  if (!quote || typeof quote !== 'object') return out;
  const route = Number(quote.purchaseRoute);
  if (route === ROUTE.TICKET || quote.purchaseRouteReason === 'USE_REGISTRATION_CHECKOUT') {
    const c = quote.checkout && typeof quote.checkout === 'object' ? quote.checkout : null;
    out.state = c ? 'checkout' : 'unavailable';
    out.checkout = c;
    out.reason = c ? '' : reasonText('USE_REGISTRATION_CHECKOUT');
    return out;
  }
  if (route === ROUTE.EXTRA_SEAT || quote.purchaseRouteReason === 'EXTRA_SEAT_REQUIRES_ORIGINAL_ORDER') {
    out.reason = reasonText('EXTRA_SEAT_REQUIRES_ORIGINAL_ORDER');
    return out;
  }
  const modes = Array.isArray(quote.availablePayModes) ? quote.availablePayModes.map(Number) : [];
  if (modes.indexOf(PAY_MODE.POINTS) >= 0 && isNum(quote.totalPointsAmount)) {
    out.payModes.push({ mode: PAY_MODE.POINTS, label: tt('ptsRedeem', { n: Number(quote.totalPointsAmount) }) });
  }
  if (modes.indexOf(PAY_MODE.CASH) >= 0 && isNum(quote.totalCashAmount)) {
    out.payModes.push({ mode: PAY_MODE.CASH, label: tt('payCash', { n: moneyFormat.decimalText(quote.totalCashAmount) }) });
  }
  out.expiresAt = ts(quote.quoteExpiresAt);
  if (out.payModes.length && quote.quoteSign && out.expiresAt !== null) {
    out.state = 'buyable';
    if (quote.cashUnavailableReason) out.reason = reasonText(quote.cashUnavailableReason);
    return out;
  }
  out.reason = quote.cashUnavailableReason ? reasonText(quote.cashUnavailableReason) : reasonText(null);
  return out;
}

/**
 * r2-join:后端提示原样显示,但去掉给开发看的内部编号(如「topicId=990014」「orderNo: x」),
 * 不改写其余文字。去完为空就退回通用原因。
 */
function playerText(msg) {
  if (typeof msg !== 'string') return '';
  const out = msg
    .replace(/[\s,，;；(（]*\b[A-Za-z]*(?:Id|ID|No|Key|Code)\s*[=:：]\s*[\w-]+[)）]?/g, '')
    .replace(/[\s,，;；:：]+$/, '')
    .trim();
  return out;
}

/**
 * 1130 P1:下单(含积分兑换)被拒时给玩家看的原因。
 * 已登记的 reasonCode 用登记文案;未登记的码或没有码时用服务端原话(积分不足、已兑换过……),
 * 只有服务端原话是空或通用兜底(「操作失败」)时才退回通用原因 —— 不把具体原因吞成一句「操作失败」。
 */
const GENERIC_SERVER_TEXT = /^(操作失败|请求失败|失败|error)$/i;
function orderFailureText(res) {
  const code = res && res.reasonCode;
  if (code && Object.prototype.hasOwnProperty.call(REASON_TEXT, code)) return reasonText(code);
  const said = playerText(res && res.msg);
  if (said && !GENERIC_SERVER_TEXT.test(said)) return said;
  return reasonText(code || null);
}

/**
 * r2-join 结算摘要:只列报价里真实存在的支付方式和金额。
 * 现金与积分是服务端给的两种独立方式(不是叠加抵扣);现金关闭时那一行写原因,不出金额按钮。
 */
function checkoutRows(quote, card) {
  const rows = [];
  if (!quote || typeof quote !== 'object') {
    if (card && card.price) rows.push({ key: 'price', k: tt('price'), v: card.price });
    return rows;
  }
  const modes = Array.isArray(quote.availablePayModes) ? quote.availablePayModes.map(Number) : [];
  if (isNum(quote.totalCashAmount)) {
    const cashOn = modes.indexOf(PAY_MODE.CASH) >= 0;
    rows.push({ key: 'cash', k: tt('cash'), v: '¥' + moneyFormat.decimalText(quote.totalCashAmount),
      note: !cashOn && quote.cashUnavailableReason ? reasonText(quote.cashUnavailableReason) : '', off: !cashOn });
  }
  if (isNum(quote.totalPointsAmount) && modes.indexOf(PAY_MODE.POINTS) >= 0) {
    rows.push({ key: 'points', k: tt('ptsExchange'), v: tt('pts', { n: Number(quote.totalPointsAmount) }) });
  }
  return rows;
}


/**
 * 订单状态:支付成功(SDK)不等于已付,只认服务端 status。
 * fulfillmentState=2 = 已付但等待首次游玩激活。
 */
function orderStateText(order) {
  if (!order) return '';
  const s = order.statusLabel;
  if (s === 'PAID') {
    if (Number(order.fulfillmentState) === 2) return tt('boughtActivate');
    if (Number(order.fulfillmentKind) === FULFILLMENT.GIFT) return tt('boughtGift');
    return tt('bought');
  }
  if (s === 'PENDING_CASH') {
    const blocked = order.payment && order.payment.blockedReason;
    return blocked ? tt('pendingPayReason', { r: reasonText(blocked) }) : tt('pendingPay');
  }
  if (s === 'CANCELLED') return tt('cancelled');
  if (s === 'REFUNDED') return tt('refunded');
  return tt('stateUnknown');
}

function orderRow(order, nameById) {
  if (!order || !order.orderNo) return null;
  const amount = Number(order.payMode) === PAY_MODE.POINTS
    ? (isNum(order.pointsAmount) ? tt('pts', { n: Number(order.pointsAmount) }) : '')
    : (isNum(order.cashAmount) ? '¥' + moneyFormat.decimalText(order.cashAmount) : '');
  return {
    key: order.orderNo,
    name: (nameById && nameById[order.productId]) || tt('passOrder'),
    state: orderStateText(order),
    amount,
    time: day(order.paidAt || order.createdAt)
  };
}

const GIFT_STATE = { 0: '待领取', 1: '已领取', 2: '已过期', 3: '已撤销' };
// 买家走查 1122:礼品行带上商品名(与订单行同源 nameById),只看状态分不清送的是哪张
function giftRow(gift, side, nameById) {
  if (!gift || gift.giftId === undefined || gift.giftId === null) return null;
  const status = Number(gift.status);
  let state = GIFT_STATE[status] ? tt('gift' + status) : tt('stateUnknown');
  if (side === 'bought' && status === 0) state = tt('giftBought0');
  if (side === 'bought' && status === 3) state = tt('giftBought3');
  return {
    key: side + '-' + gift.giftId,
    name: (nameById && nameById[gift.productId]) || '',
    state,
    expires: status === 0 && day(gift.claimExpiresAt) ? tt('claimBy', { d: day(gift.claimExpiresAt) }) : '',
    time: day(gift.claimedAt || gift.createdAt)
  };
}

// §17.2 领取失败按原因分别说,不泄露他人订单
const CLAIM_REASON_TEXT = {
  GIFT_CLAIM_EXPIRED: 'clExpired',
  GIFT_NOT_FOUND: 'clNotFound',
  GIFT_NOT_FOR_YOU: 'clNotYou',
  GIFT_ALREADY_CLAIMED: 'clClaimed',
  GIFT_UNAVAILABLE: 'clUnavailable',
  GIFT_SOURCE_UNLINKED: 'clUnavailable',
  GIFT_SOURCE_MISSING: 'clUnavailable',
  GIFT_SOURCE_OWNER_MISMATCH: 'clUnavailable',
  GIFT_SOURCE_SCOPE_INVALID: 'clUnavailable',
  GIFT_SOURCE_INACTIVE: 'clUnavailable',
  GIFT_SOURCE_EXPIRED: 'clGiftExpired',
  GIFT_PRODUCT_MISSING: 'clUnavailable',
  GIFT_TOPIC_NOT_COVERED: 'clUnavailable',
  GIFT_SOURCE_ALREADY_USED: 'clUsed'
}; // 值是字典 key(memberMarket)
function claimReasonText(code) {
  return tt(CLAIM_REASON_TEXT[code] || 'clUnavailable');
}

// U07-03 已购工坊:只显示不可用原因,不画安装/购买入口
function workshopReasonText(code) {
  return tt('notForSale');
}

module.exports = {
  playerText,
  orderFailureText,
  checkoutRows,
  workshopReasonText,
  KIND_TEXT, PAY_MODE, FULFILLMENT, ROUTE,
  validityText, priceText, productCard, purchaseView, orderRequest,
  orderStateText, orderRow, giftRow, reasonText, claimReasonText
};
