// 2026-12-04 首页横幅换成「一屏一段实拍短片」:揭开城市迷雾 → 加入俱乐部 → 邀请好友 → 成为商家/城市据点。
// 视频走服务端静态目录(与旧 GIF 同目录,产物由 assets/covers/home-video-banners/build.sh 生成后上传);
// 海报是包内 jpg(视频第一帧):首帧立刻有图;弱网 / 减弱动态 / 视频加载失败时只显示海报。
const BANNER_BASE = require('../config.js').baseImgUrl + 'home-banners/';

const EXPECTED_ROUTES = {
  'home-action-fog': '/pages/roam/index',
  'home-action-club': '/pages/talent/list/index',
  'home-action-activity': '/pages/activity/list/index',
  'home-action-merchant': '/pages/merchant/apply/index',
};

// 第一张片头 5 秒是白雾散开:冷启动首次进首页播一次,之后都从这里起播、循环回这里。
const HOME_ACTION_BANNERS = [
  { id: 'home-action-fog', key: 'fog', title: '揭开城市迷雾' },
  { id: 'home-action-club', key: 'club', title: '加入感兴趣的俱乐部' },
  { id: 'home-action-activity', key: 'friends', title: '邀请好友，开启城市冒险' },
  { id: 'home-action-merchant', key: 'shop', title: '成为商家，城市据点' },
].map(function (item) {
  return Object.assign({}, item, {
    name: item.title,
    route: EXPECTED_ROUTES[item.id],
    videoSrc: BANNER_BASE + 'home-banner-' + item.key + '.mp4',
    poster: '/images/home-hero-' + item.key + '.jpg',
    _type: 'action',
  });
});

// HOME_ACTION_BANNERS 与 EXPECTED_ROUTES 都是本文件里的冻结字面量,校验只在
// home-action-banner-contract.test.js 里(L10-131:不再随包导出)。
function buildHomeActionBanners() {
  return HOME_ACTION_BANNERS.map(function (item) { return Object.assign({}, item); });
}

module.exports = {
  buildHomeActionBanners,
};
