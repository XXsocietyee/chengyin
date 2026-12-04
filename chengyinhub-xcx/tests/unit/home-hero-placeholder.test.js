const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const INDEX_JS = path.join(__dirname, '../../pages/index/index.js');
const ACTION_BANNER_JS = path.join(__dirname, '../../utils/index/home-action-banner.js');
const IMAGE_DIR = path.join(__dirname, '../../images');
const source = fs.readFileSync(INDEX_JS, 'utf8');
const actionBannerSource = fs.readFileSync(ACTION_BANNER_JS, 'utf8');

test('首页行动 Banner 使用真实本地位图海报，不回退到旧随机占位图', () => {
  const filenames = [
    'home-hero-fog.jpg',
    'home-hero-club.jpg',
    'home-hero-friends.jpg',
    'home-hero-shop.jpg',
  ];

  assert.doesNotMatch(actionBannerSource, /home-banner-[123]\.jpg|route_(?:city|free)_cover\.png/);
  filenames.forEach((filename) => {
    const assetPath = path.join(IMAGE_DIR, filename);
    // 海报路径由 key 拼出:'/images/home-hero-' + key + '.jpg'
    assert.match(actionBannerSource, /'\/images\/home-hero-' \+ item\.key \+ '\.jpg'/);
    assert.ok(fs.existsSync(assetPath), `${filename} must be checked into the mini-program assets`);

    const asset = fs.readFileSync(assetPath);
    const magic = asset.subarray(0, 8).toString('hex');
    assert.ok(magic === '89504e470d0a1a0a' || magic.startsWith('ffd8ff'),
      `${filename} must be a local PNG/JPEG bitmap asset (got ${magic})`);
    // 2026-12-04:海报只是视频首帧垫底(主包资源棘轮只准降),最暗的一张约 5.8KB;低于 4KB 说明是空图。
    assert.ok(asset.length > 4000, `${filename} must contain the banner artwork, not an empty fallback`);
  });
});

test('首页设计fixture封面保留为占位资产，生产首页没有自动mock链', () => {
  assert.doesNotMatch(source, /buildIndexUiMock|_applyIndexUiMock/);
  const mockBlock = fs.readFileSync(path.join(__dirname, '../fixtures/home-design-preview-source.txt'), 'utf8').match(/function buildIndexUiMock\(\) \{([\s\S]*?)\n\}\n\nPage\(/);
  assert.ok(mockBlock, 'Retained design fixture must remain separate from the runtime page');
  assert.doesNotMatch(mockBlock[1], /route_city_cover\.png|route_free_cover\.png/);
  assert.match(mockBlock[1], /home-route-city-placeholder\.jpg/);
  assert.match(mockBlock[1], /home-route-free-placeholder\.jpg/);

  for (const declaration of [
    'const nearby =',
    'const recommendedTopicList =',
    'const upcomingRaw =',
    'const bottomTopicList =',
    'const bottomActivityList =',
  ]) {
    assert.ok(mockBlock[1].includes(declaration), `${declaration} must remain in the preview mock chain`);
  }
});

// 2026-12-01 业主:编辑精选改为所在城市评分最高的主题(规则见 utils/index/home-city-lists.js 及其单测)。
test('首页编辑精选按城市取并按评分排序', () => {
  assert.match(source,
    /getListData\('recommendedTopicList',\s*'\/api\/topic\/list',\s*homeCityLists\.recommendedParams\(this\.data\.city\),\s*homeCityLists\.rankCityThemes\)/);
});
