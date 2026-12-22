// r17 L23 / c7-I-1:play 页可再生缓存不淘汰,积满微信本地存储 10MB 后写待确认命令就抛错(c7-P2-7 的根)。
// 进页时总用量超过 6MB,清掉不属于本场 / 本主题的 cy_fe_story:* / cy_story_resume:* / circle_session_m*(都能从服务端重拿)。
const BUDGET_KB = 6144;
const EVICT = /^(cy_fe_story:|cy_story_resume:|circle_session_m)/;
const belongs = (key, s) => [s.activityId && ':a' + s.activityId, s.topicId && ':t' + s.topicId, s.topicId && '_t' + s.topicId]
  .some((m) => m && new RegExp(m + '(?!\\d)').test(key));
function evict(st, scope, budgetKb) {
  let info, n = 0;
  try { info = st.getStorageInfoSync(); } catch (e) { return 0; }
  if (!info || !info.keys || !(info.currentSize > (budgetKb || BUDGET_KB))) return 0;
  info.keys.forEach((k) => { if (EVICT.test(k) && !belongs(k, scope || {})) { try { st.removeStorageSync(k); n += 1; } catch (e) {} } });
  return n;
}
module.exports = { evict, belongs, BUDGET_KB };
