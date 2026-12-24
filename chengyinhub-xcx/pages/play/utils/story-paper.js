// 纸本故事页的纸：一张普通的图，不靠混合模式、SVG 滤镜、多层背景（Skyline 都不认）。图不进包，怎么烘的、出处见 docs/dice-audit/story-paper/。
//   开了掷骰：真纸，1080×2520，上下接得上，跟着字滚。
//   没开掷骰：样子和电脑上一样的那张静图，只有 Skyline 要；WebView 照旧由 index.wxss 的 .look-tex 画。
// 图没到、取不到：这一层透明，底下还是原来的底色，不闪。
const NET = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/story-paper/v1/';
const W = 1080, H = 2520;
/* 每一色：[真纸的指纹, 静图的指纹, 真纸字栏里的平均色]。换图只换这里 */
const SHEETS = {
  default: ['9bd6ab03', 'c6813194', 'rgb(45,39,32)'],
  red: ['fb0a42f8', '0d1a572e', 'rgb(220,206,182)'],
  yellow: ['d940d49f', 'ae08d6f2', 'rgb(222,200,158)'],
  blue: ['19095e3e', 'c57084db', 'rgb(223,191,143)'],
  white: ['cd8fd5fd', '26b63ef3', 'rgb(215,213,209)'],
};
const low = (v) => String(v || '').toLowerCase();

/** 这一套外观铺哪张。look 是 _look，w、h 是屏宽高，sky 是不是 Skyline；不是纸本给 null */
function paperOf(look, w, h, sky) {
  if (!look || look.legacy || low(look.style) !== 'paper') return null;
  const pal = SHEETS[low(look.palette)] ? low(look.palette) : 'default', s = SHEETS[pal];
  if (!look.dice) return sky && s[1] ? { flat: `${NET}paper-${pal}-flat-${s[1]}.webp` } : null;
  const roll = Math.round((w + 16) * H / W);   // 一张在屏上多高：左右各多出 8，手机歪着时不露边
  return { src: `${NET}paper-${pal}-sheet-${s[0]}.webp`, roll, list: Array.from({ length: Math.ceil((h + 16) / roll) + 1 }, (_, i) => i), tone: s[2] };
}

const methods = {
  /** 外观换了、开了掷骰以后叫。同一张不重写 */
  _paperSync() {
    const q = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(), p = paperOf(this._look, q.windowWidth || 390, q.windowHeight || 844, !!this._sky), was = this.data.paper;
    if (((p && (p.src || p.flat)) || '') === ((was && (was.src || was.flat)) || '')) return;
    this.setData({ paper: p, paperOn: false });
  },
  /** 图解好了才露出来；这时节点一定在，把「跟着字滚」挂上 */
  onPaper() {
    if (!this.data.paperOn) this.setData({ paperOn: true });
    if (!this._sky || !this.data.paper || !this.data.paper.src) return;
    if (this._skyBound) delete this._skyBound['pw-paper'];
    this._skyBind();
  },
  /** Skyline 盖住正文两头的那一层，里面的纸也跟着滚 */
  onPaperEdge() {
    const v = this.selectComponent('#dice-edge');
    if (v && v.follow && this._skyTop && this.data.paper && !this.data.reducedMotion) v.follow(this._skyTop, this.data.paper.roll);
  },
};

module.exports = { SHEETS, NET, W, H, paperOf, methods };   // data 里不先占 paper、paperOn：没开掷骰的 WebView 页面数据一个字段都不多
