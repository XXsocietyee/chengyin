// 护照这件东西自己的颜色：封面、上下两页的纸、字。不随主题和配色变
// mask、shade：城市那本的画布只存刻了多少，红绿蓝各是一层，不是看得见的颜色
module.exports = {
  cover: '#170622', coverText: '#cfc8e6', up: '#e6ebf4', down: '#dfeaf3', text: '#1d2f8f',
  onDesk: '#f4f4f6', // 分享图最底下那条的编号，压在桌面上
  copper: '#a86a42', // 分享图上末世那几颗骰子的旧铜，默认配色用
  blank: { stardust: ['#141f58', '#2a2a78'], survival: ['#c4ac7c', '#cdb484'], paper: ['#e6ebf4', '#dfeaf3'], cyber: ['#2b3f4c', '#263743'] }, // 还没备好时先摆的两面空纸，照那一本纸的底色
  shut: { stardust: ['#252a54', '#34373f'], survival: ['#5e593a', '#38424c'], paper: ['#3d3468', '#af301e'], cyber: ['#2e464e', '#1f2a2d'] }, // 点了还没备好时先飞进来的那本：[封面, 桌面]，照画出来那一格取的平均色
  mask: { none: '#000', red: '#f00', green: '#0f0', blue: '#00f', mix: (r, g) => `rgb(${Math.round(r)},${Math.round(g)},0)` },
  shade: (a) => `rgba(0,0,0,${a})`,
  cityTint: [0.197, 0.275, 0.343], // 城市那本塑料的烟蓝。网页从路线封面取色，封面偏紫时就是这一种
};
