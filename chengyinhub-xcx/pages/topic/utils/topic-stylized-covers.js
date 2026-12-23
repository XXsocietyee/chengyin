/* 官方 20 套城市定向主题（9913001–9915101）题材匹配风格化封面映射。
   购买页顶部轮播（info.imgArr）与首屏封面（coverImages / info.imgUrl）优先展示与题材匹配的
   定制插画海报，原有实景地标照片保留为后续可滑动图，兼顾游戏视觉辨识度与实地打卡参考。 */

const stationImage = require('./station-image.js');

const COVER_BASE = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/pkg-1/topic-covers/';   // 图在 OSS,原图存在 docs/delivery/pkg-1223-cdn-upload
const OFFICIAL_STYLIZED_COVERS = Object.freeze({
  '9913001': COVER_BASE + '9913001-810a37977a.jpg', // 夜巡 · 深圳大鹏古城暗夜水墨悬疑
  '9913101': COVER_BASE + '9913101-4952b4c1d9.jpg', // 密信 · 1949上海外滩复古密电报纸谍战
  '9913201': COVER_BASE + '9913201-227f252762.jpg', // 消失的她 · 香港中环霓虹雨夜电影胶片
  '9913301': COVER_BASE + '9913301-f478184670.jpg', // 迟到情书 · 天津解放北路火漆信封复古油画
  '9913401': COVER_BASE + '9913401-479a11c509.jpg', // 震惊体 · 天津五大道复古幽默小报拼贴
  '9913501': COVER_BASE + '9913501-6e5d040673.jpg', // 铅字 · 上海商务印书馆金属活字印刷插画
  '9913601': COVER_BASE + '9913601-71a0615807.jpg', // 七封信 · 上海邮政大楼复古邮戳信笺手绘
  '9913701': COVER_BASE + '9913701-a398781f97.jpg', // 洋楼怪谈 · 天津意风区哥特洋楼烛光志怪
  '9913801': COVER_BASE + '9913801-b8da68374c.jpg', // 蓝宝石 · 上海外白渡桥月夜蓝宝石星盘航海
  '9913901': COVER_BASE + '9913901-a88a9b8fc4.jpg', // 失忆之夜 · 南京老门东雾夜秦淮灯影推理
  '9914001': COVER_BASE + '9914001-61bb46e2b4.jpg', // 爷爷的画 · 杭州吴山河坊街温暖水彩速写
  '9914101': COVER_BASE + '9914101-c07ef71697.jpg', // 抢稿 · 1931上海报社印刷机霓虹雨夜谍影
  '9914201': COVER_BASE + '9914201-062e261b83.jpg', // 替身 · 上海老电影院聚光灯双面剪影黑色电影
  '9914301': COVER_BASE + '9914301-03f62bd6e5.jpg', // 旧物罢工 · 上海武夷路奇幻会动的旧物插画
  '9914401': COVER_BASE + '9914401-24b8e5e2a4.jpg', // 陌生同学 · 上海大学路日系青春梧桐街角
  '9914501': COVER_BASE + '9914501-5da865576b.jpg', // 冒牌货 · 上海静安咖啡馆都市轻喜剧波普
  '9914601': COVER_BASE + '9914601-6bbf5ce083.jpg', // 一猫三主 · 上海永嘉路老洋房窗台治愈绘本
  '9914701': COVER_BASE + '9914701-d63d9b69da.jpg', // 乐队重聚 · 西安红砖水塔电吉他磁带摇滚海报
  '9914801': COVER_BASE + '9914801-bc73892cdc.jpg', // 毕业清仓 · 厦门海风骑楼夏日青春插画
  '9915101': COVER_BASE + '9915101-6a93b48171.jpg', // 末日寒冬 · 零下28°C冰封上海暴雪警报科幻
});

function topicKey(topicOrId) {
  if (topicOrId && typeof topicOrId === 'object') {
    return topicOrId.id != null ? String(topicOrId.id).trim() : '';
  }
  return topicOrId != null ? String(topicOrId).trim() : '';
}

function getStylizedCover(topicOrId) {
  const key = topicKey(topicOrId);
  return (key && OFFICIAL_STYLIZED_COVERS[key]) || '';
}

function prependCoverGallery(cover, imgArr, imgUrl) {
  const seen = { [cover]: true };
  const rest = [];
  const push = (u) => {
    if (!u || seen[u]) return;
    seen[u] = true;
    rest.push(u);
  };
  stationImage.parseImageList(imgArr).filter(stationImage.isDisplayable).forEach(push);
  stationImage.parseImageList(imgUrl).filter(stationImage.isDisplayable).forEach(push);
  return [cover].concat(rest).slice(0, 9).join(',');
}

/**
 * 为官方 20 套主题注入题材匹配风格化封面：
 * - 第一张轮播图（imgArr 首位）和主封面（imgUrl）切换为风格化游戏海报；
 * - 原有实景图保留在后续轮播位（供玩家左右滑动查看实地风貌）；
 * - 非官方 20 套主题原样返回，不做任何改动。
 */
function applyStylizedCover(topic, fallbackId) {
  if (!topic || typeof topic !== 'object') return topic;
  const cover = getStylizedCover(topic.id != null ? topic.id : fallbackId);
  if (!cover) return topic;
  topic.imgArr = prependCoverGallery(cover, topic.imgArr, topic.imgUrl);
  topic.imgUrl = cover;
  return topic;
}

module.exports = {
  OFFICIAL_STYLIZED_COVERS,
  getStylizedCover,
  prependCoverGallery,
  applyStylizedCover,
};
