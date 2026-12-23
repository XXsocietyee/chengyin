'use strict'
// 每个状态一份假数据;样例主题《最后一件失物》。at = 框顶在屏高的几分之几(截图 / 试跑时把页面滚到那里)。
const pic = { id: '990000111-0', src: 'assets/sample/counter.jpg', alt: '失物招领处的柜台', seen: false, h: 0 }
const one = (o, d) => Object.assign({ show: true, look: 'stardust', pal: 'default', run: null, reduced: false, pet: 'peng', petName: '阿蓬', at: 0.4, data: Object.assign({}, pic, d) }, o)
module.exports = {
  states: {
    未到: one({ at: 0.85 }),
    揭到一半: one({ at: 0.66 }),
    揭完: one({ at: 0.4 }),
    已看过: one({ at: 0.66 }, { seen: true }),
    加载失败: one({ at: 0.4 }, { id: '990000111-x', src: 'assets/sample/missing.jpg' }),
    减弱动态: one({ at: 0.66, reduced: true }),
  },
  looks: ['stardust', 'paper', 'survival', 'cyber'],
}
