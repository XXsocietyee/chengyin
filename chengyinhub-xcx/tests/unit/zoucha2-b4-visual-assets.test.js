'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '../..')
const repoRoot = path.resolve(root, '..')
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8')

test('走查2 B4: 20 套风格化主题封面与高清 OSS 源图齐全，含上海生活切片与四十正当时', () => {
  const art = require('../../pages/templatedetail/shelf/art.js')
  const keys = Object.keys(art.THEMES)
  assert.equal(keys.length, 20)
  for (const name of keys) {
    const info = art.topicArt(name)
    assert.ok(info && info.cover, `missing cover for ${name}`)
    const slug = art.THEMES[name][0]
    // r17-L07:小程序封面走 OSS(upload/r17-l07/templatedetail-art/),上传源在 docs/delivery/r17/L07-cdn-upload/
    assert.ok(fs.existsSync(path.join(repoRoot, 'docs/delivery/r17/L07-cdn-upload', info.cover.slice(info.cover.indexOf('/upload/')))), `missing xcx cover ${info.cover}`)
    assert.ok(fs.existsSync(path.join(repoRoot, 'assets/covers/stylized-topics', slug + '.jpg')), `missing HD cover ${slug}.jpg`)
  }
  // 原名与升级后的游戏感展示名都能命中同一套封面
  const sliceOld = art.topicArt('上海生活切片')
  const sliceNew = art.topicArt('魔都折叠切片')
  assert.equal(sliceOld.displayName, '魔都折叠切片')
  assert.equal(sliceOld.cover, sliceNew.cover)
})

// 图在 OSS,原图存在 docs/delivery/pkg-1223-cdn-upload
function stored(src, name, ext) {
  const hit = new RegExp(`${name}-[0-9a-f]{10}\\.${ext}`).exec(src)
  assert.ok(hit, name)
  assert.ok(fs.existsSync(path.join(root, '../docs/delivery/pkg-1223-cdn-upload/page-art', hit[0])), hit[0])
}

test('走查2 B4: 漫游护照白底 3D 图标、官方活动/官方路线/发现附近店铺独立视觉图与破图兜底齐全', () => {
  const roamPhotoWxml = read('subpackageRoam/components/roam-photo/index.wxml')
  for (const name of ['event', 'routes', 'discover']) {
    stored(roamPhotoWxml, name, 'webp')
  }
  for (const icon of ['history', 'stamp', 'goals']) {
    stored(read('subpackageRoam/components/roam-photo/index.js'), icon, 'png')
  }
  const roamJs = read('pages/roam/index.js')
  const roamWxml = read('pages/roam/index.wxml')
  assert.match(roamJs, /key: 'routes'[^}]*photo: 'routes'/)
  assert.match(roamJs, /key: 'discover'[^}]*photo: 'discover'/)
  assert.match(roamJs, /onPassportPlayImgError\(e\)/)
  assert.match(roamWxml, /binderror="onPassportPlayImgError"/)
})

test('走查2 B4: 发现附近店铺列表与卡片带默认占位图、破图兜底及点位绘制限流', () => {
  const nearbyWxml = read('subpackageRoam/nearby/index.wxml')
  const nearbyJs = read('subpackageRoam/nearby/index.js')
  stored(nearbyWxml, 'discover', 'webp')
  assert.match(nearbyWxml, /binderror="onNearbyImgError"/)
  assert.match(nearbyJs, /if \(this\.data\.viewMode === 'list'\) return;/)
  assert.match(nearbyJs, /onNearbyImgError\(e\)/)
})
