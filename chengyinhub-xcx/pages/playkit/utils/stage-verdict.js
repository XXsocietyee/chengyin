'use strict';

// 回显只写舞台状态，不调用 win/fail 重复判定。异步回执优先写发起时的舞台。
module.exports = function setStageVerdict(owner, verdict, target) {
  const stage = target || (owner && typeof owner.selectComponent === 'function' && owner.selectComponent('#cy-play-stage'));
  if (!stage || typeof stage.setData !== 'function' || stage.data?.verdict === verdict) return;
  stage.setData({ verdict });
};
