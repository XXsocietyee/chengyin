// 护照这件东西自己的颜色：封面、上下两页的纸、字。不随主题和配色变
// mask、shade：城市那本的画布只存刻了多少，红绿蓝各是一层，不是看得见的颜色
module.exports = {
  cover: '#170622', coverText: '#cfc8e6', up: '#e6ebf4', down: '#dfeaf3', text: '#1d2f8f',
  mask: { none: '#000', red: '#f00', green: '#0f0', blue: '#00f', mix: (r, g) => `rgb(${Math.round(r)},${Math.round(g)},0)` },
  shade: (a) => `rgba(0,0,0,${a})`,
  cityTint: [0.197, 0.275, 0.343], // 城市那本塑料的烟蓝。网页从路线封面取色，封面偏紫时就是这一种
};
