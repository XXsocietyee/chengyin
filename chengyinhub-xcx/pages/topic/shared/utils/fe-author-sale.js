// 按 pages/publish/shared/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
/**
 * F10(FE-G13/14)自由探索作者路径:自己承接商家位置 / 位置承接进度 / 编辑器票价区填价直接发布。
 *
 * 纯函数(状态推导、校验、请求体)与请求包装分开:页面只调这里,测试直接覆盖纯函数。
 * 服务端:/api/topic/chapter/self-supply、/api/topic/fe/sale-readiness、/api/topic/fe/publish-for-sale。
 */
'use strict';
/** 自己承接权益卡请求体(复用 chapter-node-form 的 PERK 字段)。 */
function selfSupplyBody(topicId, chapterId, perk) {
  const p = perk || {};
  const name = String(p.name || '').trim();
  if (!name) throw new Error('请填写权益名称');
  const capacity = Number(p.capacity);
  if (!Number.isInteger(capacity) || capacity <= 0) throw new Error('请填写可接待人次');
  const validEnd = String(p.validEnd || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(validEnd)) throw new Error('请选择权益有效期');
  return {
    topicId: topicId,
    chapterId: chapterId,
    perk: {
      name: name,
      redeemRule: String(p.redeemRule || '').trim(),
      validEnd: validEnd,
      capacity: capacity,
    },
  };
}
const toast = require('../../../../utils/toast.js');
/* 每个请求都写字面量 URL(UI 门禁按 /api 字面量核对后端 Mapping);失败一律在 fail 里 toast 原话,
   reject 出去的 Error 带 shown=true,页面只收尾状态,不再重复提示。 */
function fail(reject, res, fallback) {
  const msg = (res && res.msg) || fallback;
  toast(msg);
  const err = new Error(msg);
  err.shown = true;
  reject(err);
}
function selfSupply(app, topicId, chapterId, perk) {
  const body = selfSupplyBody(topicId, chapterId, perk);
  return new Promise((resolve, reject) => {
    app.sendRequest({
      url: '/api/topic/chapter/self-supply', method: 'POST', data: JSON.stringify(body),
      header: { 'Content-Type': 'application/json' }, hideLoading: true, silentError: true,
      success(res) { if (res && res.code == '200') resolve(res.data); else fail(reject, res, '承接失败，请重试'); },
      // L10-078:fail() 已提示一次,这里不再先 toast
      fail(res) { fail(reject, res, '承接失败，请重试'); },
      successStatusAbnormal(res) { fail(reject, res, '承接失败，请重试'); },
    });
  });
}
function withdrawSelfSupply(app, topicId, offerId) {
  return new Promise((resolve, reject) => {
    app.sendRequest({
      url: '/api/topic/chapter/self-supply/withdraw', method: 'POST',
      data: JSON.stringify({ topicId: topicId, offerId: offerId }),
      header: { 'Content-Type': 'application/json' }, hideLoading: true, silentError: true,
      success(res) { if (res && res.code == '200') resolve(res.data); else fail(reject, res, '撤回失败，请重试'); },
      // L10-078:fail() 已提示一次,这里不再先 toast
      fail(res) { fail(reject, res, '撤回失败，请重试'); },
      successStatusAbnormal(res) { fail(reject, res, '撤回失败，请重试'); },
    });
  });
}
module.exports = { selfSupplyBody, selfSupply, withdrawSelfSupply };
