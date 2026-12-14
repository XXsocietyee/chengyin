'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const motion = require('../../pages/topic/utils/topic-motion.js')

test('Round2-1: 主题详情路线地图 42 枚定位标齐全，且路线列表编号为白圆黑字', () => {
  const pinsDir = path.join(ROOT, 'pages/topic/images/pins')
  const expected = ['pin-base.png', 'pin-sel-base.png']
  for (let i = 1; i <= 20; i++) {
    expected.push(`pin-${i}.png`, `pin-sel-${i}.png`)
  }
  assert.equal(expected.length, 42)
  for (const file of expected) {
    const full = path.join(pinsDir, file)
    assert.ok(fs.existsSync(full), `missing ${file}`)
    assert.ok(fs.statSync(full).size > 200, `empty ${file}`)
  }
  const wxss = read('pages/topic/index/index.wxss')
  assert.match(wxss, /\.topic \.davidxfxi \.xh \{[^}]*background: #5B9BFF; color: #111111;/)
  assert.match(wxss, /\.topic \.topic-list \.davidxfxi \.list \.li \.xh \{[^}]*background: #5B9BFF; color: #111111;/)
  const wxml = read('pages/topic/index/index.wxml')
  assert.match(wxml, /subkey="\{\{mapSubkey\}\}" layer-style="\{\{mapLayerStyle\}\}"/)
})

test('Round2-2: 剧情 Tab 改名、隐藏结局、全主题扇形卡与章节卡绝不出灰卡、标题不孤字换行', () => {
  const js = read('pages/topic/index/index.js')
  assert.match(js, /\{\s*key:\s*'1',\s*label:\s*'剧情'\s*\}/)

  const cards = motion.buildStoryCards({
    productType: 1,
    imgUrl: 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/cover.jpg',
    imgArr: 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/g1.jpg,https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/g2.jpg',
    chaptersList: [
      { name: '三条街的干饭猫王', imgArr: 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/ch1.jpg' },
      { name: '长廊尽头的封口箱', nodes: [{ photo: 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/st2.jpg' }] },
      { name: '猫尾巴遮住的雨年' },
      { name: '结局 · 今天不用猫主持', isEnding: true },
      { name: '结局 · 她自己定' },
    ],
  }, [])
  assert.equal(cards.length, 3, '结局章全部过滤')
  assert.equal(cards[0].img, 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/ch1.jpg')
  assert.equal(cards[1].img, 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/st2.jpg')
  assert.equal(cards[2].img, 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/g1.jpg')
  for (const c of cards) assert.ok(c.img && c.img.length > 0, '每张剧情卡都有可展示图片')

  const noMediaCards = motion.buildStoryCards({
    productType: 1,
    chaptersList: [{ name: '空图章' }],
  }, [])
  assert.equal(noMediaCards[0].img, '/images/route_city_cover.png')

  const fanWxml = read('pages/topic/components/cy/story-fan/index.wxml')
  assert.doesNotMatch(fanWxml, /lazy-load/)
  assert.match(fanWxml, /binderror="onImgError"/)
  assert.match(fanWxml, /img\.one\(item\.img\)/)

  const fanJs = read('pages/topic/components/cy/story-fan/index.js')
  assert.match(fanJs, /Math\.round\((?:10|20) - Math\.abs\(k\)\)/)

  const wxss = read('pages/topic/index/index.wxss')
  assert.doesNotMatch(wxss, /\.story-cards\.is-docked \.story-cc__hd \{ right: 400rpx; \}/)
  assert.match(wxss, /\.topic \.story-cc__t \{ font-size: 30rpx;/)
})

// 2026-12-14 业主「横滑的磁吸是歪的」:磁吸改走 utils/rail-snap(停手即吸),不再是页面自己的 2s 定时器。
test('Round2-3: 探索地图恢复 24 枚点位上限与 6s 加载超时，保留磁吸/平滑缩放/对称列表边距', () => {
  const js = read('subpackageRoam/nearby/index.js')
  assert.match(js, /\.slice\(0, 24\)/)
  assert.match(js, /setTimeout\(\(\) => rej\(new Error\('timeout'\)\), 6000\)/)
  assert.match(js, /if \(mode === 'map' && !this\._unloaded\) this\._syncMarkers\(\)/)
  assert.match(js, /railSnap\.on\(this, e\)/)
  assert.match(js, /_animateCameraTo\(/)
})

test('Round2-4: 发现页俱乐部卡片移除左上角 logo', () => {
  const wxml = read('components/cy/club-card/index.wxml')
  assert.doesNotMatch(wxml, /photo-card__logo/)
  assert.doesNotMatch(wxml, /citylink\.svg/)
})
