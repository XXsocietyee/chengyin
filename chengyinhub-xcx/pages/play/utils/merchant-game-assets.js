// 静态打包清单：服务端配置会动态下发这些路径，必须由出包源码显式引用。
const coverRoot = 'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/';
const merchantGameAssets = Object.freeze([
  'signature-dish-blitz.jpg',
  'coffee-flavor-personality.jpg',
  'hidden-menu-clue-chain.jpg',
  'table-flavor-relay.jpg',
  'table-mission-bingo.jpg',
  'menu-co-creation.jpg',
  'fitness-reaction-60.jpg',
  'team-energy-relay.jpg',
  'partner-training-relay.jpg',
  'movement-bingo.jpg',
  'gym-charity-sprint.jpg',
  'rhythm-blind-guess.jpg',
  'branch-story-relay.jpg',
  'song-mood-relay.jpg',
  'performance-bingo.jpg',
  'original-role-mystery.jpg',
  'style-personality-lab.jpg',
  'color-co-creation.jpg',
  'detail-observation-blitz.jpg',
  'self-care-bingo.jpg',
  'space-styling-challenge.jpg',
  'duo-memory-relay.jpg',
  'gift-match-guess.jpg',
  'keepsake-treasure-clues.jpg',
  'festival-story-puzzle.jpg',
  'stain-detective.jpg',
  'clothing-care-bingo.jpg',
  'seasonal-storage-challenge.jpg',
  'home-safety-mines.jpg',
  'repair-tool-guess.jpg',
  'family-safety-check-relay.jpg',
  'city-sidequest-observation.jpg',
  'travel-partner-decisions.jpg',
  'travel-safety-bingo.jpg',
  'route-badge-story.jpg',
].map(name => coverRoot + name));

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
  const relocated = coverRoot + path.slice(prefix.length);
  return merchantGameAssetSet.has(relocated) ? relocated : '';
}

function bundledMerchantGameAudioPath(path) {
  // 服务端配置(含存量库值)仍下发 /audio/merchant-games/*,播放前换成 OSS 地址;认不出的返回空串由调用方拦截。
  return (typeof path === 'string' && Object.prototype.hasOwnProperty.call(RHYTHM, path) && RHYTHM[path]) || '';
}


module.exports = { merchantGameAssets, RHYTHM, bundledMerchantGameAudioPath, legacyMerchantGameImageUrl };
