/* r17-L05 ①:结算页朋友圈卡不再落到「登录后查看结算」。
 * 朋友圈卡只能打开同一页(settle)+ query;单页模式(scene 1154)无登录态、不能跳页
 * (developers.weixin.qq.com/miniprogram/dev/framework/open-ability/share-timeline.html)。
 * 卡片带 pub=1 + 公开 id(不带分享人的 runId):单页模式只显示公开纪念卡;完整模式转到公开详情页,ref 原样带过去。 */
const isId = v => /^[1-9]\d{0,17}$/.test(String(v || ''));

function isSinglePage(scene) {
  if (scene == null) { try { scene = wx.getEnterOptionsSync().scene; } catch (e) { scene = 0; } }
  return Number(scene) === 1154;
}

/** pub=1 的卡片,或单页模式(老卡也不再撞登录墙) */
const isPublicOpen = (o, scene) => String((o || {}).pub) === '1' || isSinglePage(scene);

/** 活动优先,其次主题;ref 是 query 里的原样编码值 */
function publicTarget(o) {
  o = o || {};
  const tail = /^[\w%.~-]{1,600}$/.test(String(o.ref || '')) ? '&ref=' + o.ref : '';
  if (isId(o.activityId)) return '/pages/activity/detail/index?id=' + o.activityId + tail;
  return isId(o.topicId) ? '/pages/topic/index/index?id=' + o.topicId + tail : '';
}

function timelineQuery(o) {
  let q = 'pub=1';
  if (isId(o.activityId)) q += '&activityId=' + o.activityId;
  if (isId(o.topicId)) q += '&topicId=' + o.topicId;
  if (o.topicName) q += '&topicName=' + encodeURIComponent(o.topicName);
  return o.ref ? q + '&ref=' + encodeURIComponent(o.ref) : q;
}

const publicCard = name => ({ title: name ? '《' + name + '》通关纪念' : '城瘾通关纪念', sub: '城市剧情定向 · 点底部「前往小程序」看这条路线' });

module.exports = { isSinglePage, isPublicOpen, publicTarget, timelineQuery, publicCard };
