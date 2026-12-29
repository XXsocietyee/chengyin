const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path')
const wxml = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxml'), 'utf8')
// 真机 12-28 17:01：答完那一下，「刚做完」那张卡先于 done 画出来，挂上一张活地图又马上撤掉；引擎停不下来，下一次点「已到达」整页锁死
test('刚做完的卡在记成做完以前不挂地图', () => {
  const i = wxml.indexOf(`is="stopCard" wx:elif="{{item.kind === 'stopdone' && modern}}" data="{{subject`)
  assert.ok(i > 0)
  const tags = wxml.match(/<template is="stopCard" wx:elif="[^"]*item.kind === 'stopdone'[^"]*"[^>]+>/g)
  assert.equal(tags.length, 2)
  for (const tag of tags) assert.doesNotMatch(tag, /mapOn:|fmSubkey|keepPin/)
  const card = fs.readFileSync(path.join(__dirname, '../../pages/play/dice-card.wxml'), 'utf8')
  assert.doesNotMatch(card, /<(?:free-)?map\b/)
})
