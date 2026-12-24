const { test } = require('node:test')
const assert = require('node:assert/strict')
const { priceFrom } = require('../../utils/topic-price.js')
const { decorateFeedCards } = require('../../utils/index/feed-card.js')

test('起价:只有自玩票读自玩价,只有票种读票价,两者都有取低;真免费才是 0', () => {
  assert.equal(priceFrom({ minAmout: 0, selfPlayPrice: 29 }), 29)
  assert.equal(priceFrom({ minAmout: '39.9' }), 39.9)
  assert.equal(priceFrom({ minAmout: 49, selfPlayPrice: 29 }), 29)
  assert.equal(priceFrom({ minAmout: 19, selfPlayPrice: 29 }), 19)
  assert.equal(priceFrom({ minAmout: 0 }), 0)
  assert.equal(priceFrom({ minAmout: 0, selfPlayPrice: 0 }), 0)
  assert.equal(priceFrom({}), null)
  assert.equal(priceFrom(null), null)
})

test('首页卡片带上起价;三份搜索的价格认自玩价', () => {
  assert.equal(decorateFeedCards([{ id: 1, minAmout: 0, selfPlayPrice: 29 }])[0].priceFrom, 29)
  const search = require('../../pages/search2/shared/utils/discover-search.js')
  assert.equal(search.rowPrice({ minAmout: 0, selfPlayPrice: 29 }), 29)
  // 减包 size-h:地图那份副本只留 filterRows / mapPointKind,起价走同一个 rowPrice —— 用价格筛选看它认不认自玩价;发布页只用 firstImage,不算价
  const map = require('../../pages/searchmap/shared/utils/discover-search.js')
  for (const s of [search, map]) {
    const rows = [{ id: 1, minAmout: 0, selfPlayPrice: 29 }, { id: 2, minAmout: 0, selfPlayPrice: 99 }]
    assert.deepEqual(s.filterRows('topic', rows, { minPrice: 20, maxPrice: 50 }).map((r) => r.id), [1])
  }
  assert.deepEqual(Object.keys(require('../../pages/publish/shared/utils/discover-search.js')), ['firstImage'])
})
