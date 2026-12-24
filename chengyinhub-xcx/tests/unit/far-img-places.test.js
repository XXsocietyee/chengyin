/* 默认封面、背景改从线上取:每一处图到了才淡入,没到以前底下有底色 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const read = (f) => fs.readFileSync(path.resolve(__dirname, '../..', f), 'utf8')
const PLACES = [
  ['pages/club/detail/index', 'ev-cover', /\.ev-coverslot \{[^}]*background:/],
  ['pages/club/detail/index', 'manage-project-cover__im', /\.manage-project-cover \{[^}]*background:/],
  ['pages/mylike/mylike', 'favorite-card__pic', /\.favorite-card \{[^}]*background:/],
  ['subpackageA/pages/myproject/index', 'mp-cover__im', null],
  ['subpackageB/pages/im/chat/index', 'route-item-img', /\.route-item-pic \{[^}]*background:/],
  ['subpackageMember/components/cy/profile/index', 'pc-hero-bg-in', null],
  ['subpackageMember/components/cy/profile/index', 'pc-xbox-cover', /\.pc-xbox-cover-wrap \{[^}]*background:/],
  ['pages/gerenziliao/gerenziliao', 'rv-bg__img', null],
]

test('图到了才淡入,没到以前露的是底色', () => {
  for (const [file, cls, base] of PLACES) {
    const wxml = read(file + '.wxml')
    const tags = wxml.match(new RegExp('<(image|view)[^>]*class="' + cls + ' cy-img-fade \\{\\{imgOn[^}]*\'cy-img-fade--on\'[^>]*>', 'g')) || []
    assert.ok(tags.length, file + ' ' + cls)
    for (const tag of tags) {
      const at = wxml.indexOf(tag)
      assert.match(wxml.slice(at, at + 700), /data-fade-key="[^"]+" bindload="onImgFadeLoad"/, file + ' ' + cls)
    }
    assert.match(read(file + '.js'), /onImgFadeLoad(\(e\)|: function \(e\)) \{[^}]*onImgFadeLoad\.call\(this, e\)/, file)
    if (base) assert.match(read(file + '.wxss'), base, file)
    else assert.match(wxml, /cy-img-ph/, file)
  }
})

test('相册:照片到了才开始它自己的淡入', () => {
  assert.match(read('pages/playkit/components/playkit-album/index.wxml'), /imgIn && imgOn\['p' \+ cur\] \? 'al__img--in'[^>]*data-fade-key="p\{\{cur\}\}" bindload="onImgFadeLoad"/)
})
