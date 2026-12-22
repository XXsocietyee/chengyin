/* r17 L12 完局循环:无剧透战绩格 + 结局图鉴。两者都是服务端战报字段(shareGrid / endingGallery),这里只渲染。
   分享不发任何奖励:复制战绩只是把服务端给的 text 放进剪贴板。 */
Component({
  options: { styleIsolation: 'apply-shared' },
  properties: {
    grid: { type: null, value: null },
    gallery: { type: null, value: null },
    rating: { type: null, value: null },
  },
  data: { cells: [] },
  observers: {
    grid(g) { this.setData({ cells: (g && Array.isArray(g.cells) ? g.cells : []).map((v, k) => ({ v, k })) }); },   // integ/r17:战绩格同色会重复,wx:key 用位次 k(基线 Q107c 扫描器)
  },
  methods: {
    onCopy() { this.triggerEvent('copy'); },
  },
});
