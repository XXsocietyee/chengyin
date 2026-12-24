// 静态打包清单：服务端配置会动态下发这些路径，必须由出包源码显式引用。
const merchantGameAssets = Object.freeze([
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/signature-dish-blitz.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/coffee-flavor-personality.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/hidden-menu-clue-chain.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/table-flavor-relay.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/table-mission-bingo.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/menu-co-creation.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/fitness-reaction-60.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/team-energy-relay.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/partner-training-relay.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/movement-bingo.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/gym-charity-sprint.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/rhythm-blind-guess.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/branch-story-relay.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/song-mood-relay.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/performance-bingo.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/original-role-mystery.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/style-personality-lab.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/color-co-creation.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/detail-observation-blitz.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/self-care-bingo.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/space-styling-challenge.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/duo-memory-relay.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/gift-match-guess.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/keepsake-treasure-clues.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/festival-story-puzzle.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/stain-detective.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/clothing-care-bingo.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/seasonal-storage-challenge.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/home-safety-mines.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/repair-tool-guess.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/family-safety-check-relay.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/city-sidequest-observation.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/travel-partner-decisions.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/travel-safety-bingo.jpg',
  'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/route-badge-story.jpg',
]);

// 三段节奏音频在 OSS;原文件存在 docs/delivery/pkg-1223-cdn-upload
const RHYTHM = Object.freeze({
  '/audio/merchant-games/rhythm-one.mp3': 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/pkg-1/rhythm/rhythm-one-d6c70e1198.mp3',
  '/audio/merchant-games/rhythm-two.mp3': 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/pkg-1/rhythm/rhythm-two-f654303fb7.mp3',
  '/audio/merchant-games/rhythm-three.mp3': 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/pkg-1/rhythm/rhythm-three-f87f9f1a47.mp3',
});

const merchantGameAssetSet = new Set(merchantGameAssets);

function legacyMerchantGameImageUrl(path) {
  const prefix = '/images/merchant-games/';
  if (typeof path !== 'string' || !path.startsWith(prefix)) return '';
  const relocated = 'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/' + path.slice(prefix.length);
  return merchantGameAssetSet.has(relocated) ? relocated : '';
}

function bundledMerchantGameAudioPath(path) {
  // 服务端配置(含存量库值)仍下发 /audio/merchant-games/*,播放前换成 OSS 地址;认不出的返回空串由调用方拦截。
  return (typeof path === 'string' && Object.prototype.hasOwnProperty.call(RHYTHM, path) && RHYTHM[path]) || '';
}


module.exports = { merchantGameAssets, RHYTHM, bundledMerchantGameAudioPath, legacyMerchantGameImageUrl };
