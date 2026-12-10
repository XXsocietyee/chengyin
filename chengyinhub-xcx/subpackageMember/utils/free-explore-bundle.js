'use strict';
const i18n = require('../../utils/i18n');
require('../i18n/memberFreeExplore');
const tt = (k, p) => i18n.t('memberFreeExplore', k, p);

// F3 wire IDs are decimal strings. Never recover a rounded JSON number.
function exactId(value) {
  if (typeof value === 'number' && Number.isSafeInteger(value)) value = String(value);
  return typeof value === 'string' && /^[1-9]\d{0,18}$/.test(value)
    && (value.length < 19 || value <= '9223372036854775807') ? value : '';
}
const stateText = status => tt('st' + status);
function owned(row, owner, registrationId) {
  if (!row || exactId(row.holderMemberId) !== owner || exactId(row.registrationId) !== registrationId) throw Error(tt('eOrder'));
  return row;
}
function reservation(row, owner, registrationId) {
  owned(row, owner, registrationId);
  if (!exactId(row.id) || !exactId(row.unitId) || !['BOOKED', 'CANCELLED', 'WAIVED', 'LATE_CANCELLED', 'NO_SHOW', 'FULFILLED', 'MERCHANT_EXITED'].includes(row.status)) throw Error(tt('eResv'));
  return { id: exactId(row.id), unitId: exactId(row.unitId), merchantId: exactId(row.merchantId), status: row.status,
    statusText: stateText(row.status), startAt: String(row.startAt || ''), canCancel: row.status === 'BOOKED' };
}
function order(value, owner, registrationId) {
  if (!value || exactId(value.registrationId) !== registrationId) throw Error(tt('eOrderState'));
  const result = { registrationId, registrationNo: String(value.registrationNo || ''),
    paymentStatus: value.paymentStatus, registrationStatus: value.registrationStatus,
    paymentText: ({ 0: tt('payPending'), 1: tt('paying'), 2: tt('paid'), 3: tt('payFailed'), 4: tt('refunded') })[value.paymentStatus] || tt('payUnknown'),
    registrationText: ({ 1: tt('payPending'), 2: tt('regOk'), 3: tt('cancelled'), 4: tt('expired') })[value.registrationStatus] || tt('regUnknown'), legacy: value.bundle == null,
    refundHold: null, chapters: [], units: [], reservations: [], fulfilledMerchants: [], exitCases: [], versions: [] };
  if (result.legacy) return result;
  const bundle = value.bundle;
  owned(bundle.order, owner, registrationId);
  if (!Array.isArray(bundle.units) || !Array.isArray(bundle.reservations) || !Array.isArray(bundle.exitCases)) throw Error(tt('eUnits'));
  if (bundle.refundHold) {
    const hold = owned(bundle.refundHold, owner, registrationId);
    const states = { PREPARED: tt('rfPREPARED'), BOUND: tt('rfBOUND'),
      APPROVED: tt('rfAPPROVED'), SUCCEEDED: tt('rfSUCCEEDED'),
      ZERO_CASH_COMPLETED: tt('rfZERO'), REJECTED_HELD: tt('rfREJECTED'),
      MANUAL_REVIEW_HELD: tt('rfMANUAL'), RECONCILIATION_REQUIRED: tt('rfRECON') };
    if (!states[hold.state] || !exactId(hold.sourceRegistrationId)
        || hold.refundId != null && !exactId(hold.refundId)) throw Error(tt('eRefund'));
    result.refundHold = { text: states[hold.state], refundId: exactId(hold.refundId), state: hold.state };
    // Legacy paymentStatus=4 is written at approval, so only the original intent confirms cash arrival.
    result.paymentText = hold.state === 'SUCCEEDED' ? tt('refundArrived')
      : hold.state === 'ZERO_CASH_COMPLETED' ? tt('zeroCashDone') : states[hold.state];
  }
  // 章节/店铺名与内容：服务端 bundle.chapters；缺失时页面退回「章节」，不报错
  const chapterRows = Array.isArray(bundle.chapters) ? bundle.chapters : [];
  const chapterMap = {}, offerMap = {};
  result.chapters = chapterRows.filter(c => c && exactId(c.chapterId)).map(c => {
    const stores = (Array.isArray(c.stores) ? c.stores : []).filter(st => st && exactId(st.offerId))
      .map(st => ({ offerId: exactId(st.offerId), merchantName: String(st.merchantName || tt('merchant')), perkName: String(st.perkName || '') }));
    stores.forEach(st => { offerMap[st.offerId] = st; });
    const view = { chapterId: exactId(c.chapterId), name: String(c.name || tt('chapter')), content: String(c.content || ''), stores };
    chapterMap[view.chapterId] = view;
    return view;
  });
  result.units = bundle.units.map(row => {
    owned(row, owner, registrationId);
    if (!exactId(row.id) || !['AVAILABLE', 'RESERVED', 'REDEEMED', 'FORFEITED', 'HELD', 'REFUND_PENDING', 'REFUNDED'].includes(row.status)) throw Error(tt('eUnits'));
    const balance = Array.isArray(bundle.balances) && bundle.balances.find(item => exactId(item.grantId)
      && exactId(item.grantId) === exactId(row.grantId) && exactId(item.holderMemberId) === owner);
    const statusText = row.status === 'AVAILABLE' ? (balance && balance.expired === true ? tt('notValidNow') : tt('stAVAILABLE')) : stateText(row.status);
    const chapter = chapterMap[exactId(row.chapterId)];
    return { id: exactId(row.id), chapterId: exactId(row.chapterId), status: row.status, statusText,
      validTo: String(row.validTo || ''), unitCode: String(row.unitCode || ''),
      chapterName: chapter ? chapter.name : '', content: chapter ? chapter.content : '',
      canReserve: row.status === 'AVAILABLE' && statusText === tt('stAVAILABLE') && !!(chapter && chapter.stores.length) };
  });
  if (bundle.fulfilledMerchants != null && !Array.isArray(bundle.fulfilledMerchants)) throw Error(tt('eMerchant'));
  result.fulfilledMerchants = (bundle.fulfilledMerchants || []).map(row => {
    owned(row, owner, registrationId);
    if (!exactId(row.merchantId)) throw Error(tt('eMerchant'));
    return { merchantId: exactId(row.merchantId) };
  });
  result.reservations = bundle.reservations.map(row => {
    const view = reservation(row, owner, registrationId);
    const chapter = chapterMap[exactId(row.chapterId)], store = offerMap[exactId(row.offerId)];
    view.chapterName = chapter ? chapter.name : '';
    view.shopName = store ? store.merchantName : '';
    return view;
  });
  result.exitCases = bundle.exitCases.map(row => {
    owned(row, owner, registrationId);
    if (!exactId(row.id) || !['SWAP_CONSENTED', 'REFUND_UNFULFILLED'].includes(row.decision)) throw Error(tt('eExit'));
    return { id: exactId(row.id), unitId: exactId(row.unitId), targetOfferId: exactId(row.targetOfferId),
      idempotencyKey: String(row.idempotencyKey || ''), decision: row.decision, text: row.decision === 'SWAP_CONSENTED' ? tt('swapAgreed') : tt('refundUnused') };
  });
  for (const key of ['productVersion', 'quotaVersion', 'policyVersion', 'contractVersion', 'settlementRuleVersion']) {
    result.versions.push({ key, value: String(bundle.order[key] || tt('versionMissing')) });
  }
  return result;
}
function quote(row) {
  if (!row || !['ORIGINAL_METHOD', 'PLATFORM_BALANCE', 'NOT_REFUNDABLE'].includes(row.route)
      || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(String(row.amount))) throw Error(tt('eQuote'));
  return { amount: String(row.amount), reason: String(row.reason || ''), route: row.route,
    notice: tt('noRefundYet') };
}
function cancellationQuote(row, owner, registrationId, reservationId, useWaiver) {
  owned(row, owner, registrationId);
  if (exactId(row.reservationId) !== reservationId || row.useWaiver !== useWaiver
      || !['CANCELLED', 'WAIVED', 'LATE_CANCELLED'].includes(row.outcome)
      || typeof row.expectedOutcome !== 'string'
      || row.expectedOutcome !== (row.outcome === 'WAIVED' ? 'WAIVED:' + row.waiverMonth : row.outcome)
      || row.outcome === 'WAIVED' && !/^\d{4}-\d{2}$/.test(row.waiverMonth)) throw Error(tt('eCancel'));
  return { expectedOutcome: row.expectedOutcome, canCancel: row.canCancel === true,
    message: row.outcome === 'CANCELLED' ? tt('freeCancel')
      : row.outcome === 'WAIVED' ? tt('waiverMsg', { m: row.waiverMonth })
        : tt('lateCancel') };
}
function exitOptions(row, owner, registrationId, unitId) {
  owned(row, owner, registrationId);
  if (exactId(row.unitId) !== unitId || !Array.isArray(row.targets)) throw Error(tt('eTargets'));
  return { unitId, merchantExited: row.merchantExited === true, targets: row.targets.map(target => {
    if (!exactId(target.offerId)) throw Error(tt('eTargets'));
    return { offerId: exactId(target.offerId), merchantName: String(target.merchantName || tt('merchant')), validEnd: String(target.validEnd || '') };
  }) };
}
function catalog(row, topicId) {
  if (!row || exactId(row.topicId) !== topicId || Number(row.productType) !== 2 || !Array.isArray(row.items)) throw Error(tt('eCatalog'));
  return { topicId, topicName: String(row.topicName || tt('freeExplore')), saleEnabled: row.saleEnabled === true,
    items: row.items.map(item => {
      if (!exactId(item.chapterId) || !Array.isArray(item.stores)) throw Error(tt('eCatalog'));
      return { chapterId: exactId(item.chapterId), name: String(item.name || tt('chapter')),
        unitsText: Number.isInteger(item.unitsPerHolder) && item.unitsPerHolder > 0 ? tt('times', { n: item.unitsPerHolder }) : tt('timesUnknown'),
        stores: item.stores.map(store => {
          if (!exactId(store.offerId)) throw Error(tt('eCatalog'));
          return { offerId: exactId(store.offerId), merchantName: String(store.merchantName || tt('merchant')), validEnd: String(store.validEnd || ''), available: store.available === true };
        }) };
    }) };
}
module.exports = { exactId, reservation, order, quote, cancellationQuote, exitOptions, catalog };

// Public merchant identity is resolved by memberId, never inferred from offer/SKU IDs.
function publicMerchant(row, memberId) {
  if (!row || exactId(row.memberId) !== memberId || !exactId(row.id)) throw Error(tt('eMerchant'));
  return { memberId, merchantRowId: exactId(row.id) };
}
function reviews(row, registrationId) {
  if (!row || row.mode !== 'public' || !Array.isArray(row.items) || !row.eligibility
      || !Number.isSafeInteger(row.pageNum) || row.pageNum < 1) throw Error(tt('eReviews'));
  const e = row.eligibility, eligibleId = exactId(e.registrationId);
  if (exactId(e.requestedRegistrationId) !== registrationId) throw Error(tt('eReviews'));
  if (e.canCreate === true && !eligibleId) throw Error(tt('eReviews'));
  return { pageNum: row.pageNum, hasMore: row.hasMore === true,
    canCreate: e.canCreate === true && eligibleId === registrationId,
    message: e.canCreate === true ? eligibleId === registrationId ? tt('canReview')
      : tt('cannotReview')
      : tt('cannotReview'),
    items: row.items.map(item => {
      if (!exactId(item.id) || item.status !== 'VISIBLE') throw Error(tt('eReviews'));
      return { id: exactId(item.id), content: String(item.content || ''), rating: item.rating,
        merchantReply: String(item.merchantReply || '') };
    }) };
}
function reviewIntent(row, owner, registrationId) {
  if (!row || row.owner !== owner || row.registrationId !== registrationId || !exactId(row.merchantRowId)
      || !/^[A-Za-z0-9_-]{1,64}$/.test(row.requestId) || !Number.isInteger(row.rating) || row.rating < 1 || row.rating > 5
      || typeof row.content !== 'string' || row.content.trim().length < 2 || row.content.length > 1000) throw Error(tt('eRestore'));
  return row;
}
module.exports.publicMerchant = publicMerchant;
module.exports.reviews = reviews;
module.exports.reviewIntent = reviewIntent;
