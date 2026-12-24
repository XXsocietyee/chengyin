// 从护照上拿起来的东西：背面的料和墨（同网页 peel.js 的 BACK）、印在纸上的那几样揭起来是什么纸、四套各自怎么反光。不随配色变
module.exports = {
  back: {
    stardust: { p: [[0, '#cfd6e6'], [.3, '#aab3c9'], [.52, '#dde3ef'], [.76, '#9da7c0'], [1, '#c3cbdc']], ink: '#1a2250', brushed: true },
    paper: { p: [[0, '#f3ecdc'], [.5, '#eee5d2'], [1, '#e6dbc4']], ink: '#1d2f8f' },
    survival: { p: [[0, '#b9a582'], [.5, '#ad9873'], [1, '#a08a66']], ink: '#2a241b' },
    cyber: { p: [[0, '#f5f7fa'], [.5, '#eceff4'], [1, '#e3e7ee']], ink: '#161a26' },
  },
  line: ['rgba(255,255,255,.16)', 'rgba(40,48,80,.09)'], speck: (a) => `rgba(90,70,40,${a.toFixed(3)})`,
  // 章、徽章、卡的底
  sheet: { stardust: ['#000', '#000'], paper: ['#eef2f8', '#e2e9f4'], survival: ['#d2ba8b', '#c4ac7c'], cyber: ['#33495a', '#223440'] },
  // 星尘的墨分三层存着：红银、绿金、蓝是云母，和着色器里一样按层上色
  foil: { base: [24, 32, 92], silver: [205, 212, 230], gold: [232, 200, 132], mica: [52, 66, 150] },
  rim: '#f4f1ea', // 照片的白边
  rimCity: '#9fb4bd',
  gloss: { stardust: [.42, .09], cyber: [.30, .05], paper: [.07, .34], survival: [.05, .34] }, // 亮多少、那道光多宽
};
