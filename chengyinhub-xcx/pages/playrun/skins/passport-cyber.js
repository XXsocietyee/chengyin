// 城市那本清点页上的东西自己的颜色，不随配色变。塑料的颜色在 passport.js 的 cityTint
module.exports = {
  ticket: '#eceeed', print: 'rgba(20,60,70,.16)', name: '#14181c',              // 车票的纸、图上罩的一层、站名
  slip: [236, 238, 235], slipText: '#33261c', paper: [236, 238, 234], dot: [38, 40, 52], solid: '#fff', // 纸条；道具印在纸上的网点
  ink: 'rgb(237,255,107)',                                                      // 直接刻在卡上的点数：荧光墨
  gone: [.0196, .0196, .0196],
};
