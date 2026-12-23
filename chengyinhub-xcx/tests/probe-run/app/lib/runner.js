const { suite } = require('./suite');
const { within, nodes } = require('./kit');

const KEY = 'probe-run-1';
const blank = () => ({ rows: [], cur: '', where: '' });
let seq = 0;

// 两张页面共用：Skyline 拿得到画布就在首页跑，拿不到就换到普通页面跑
module.exports = {
  suite,
  data: { at: 0, all: suite.length, say: '', cv: [], box: false },

  read() { this.log = wx.getStorageSync(KEY) || blank(); },
  save() { wx.setStorageSync(KEY, this.log); },
  wipe() { this.log = blank(); this.save(); },
  note(id, name, text) {
    this.log.rows = [...this.log.rows.filter((r) => r.id !== id), { id, name, text }];
    this.log.cur = '';
    this.save();
  },
  has(id) { return this.log.rows.some((r) => r.id === id); },

  async runSuite() {
    const win = wx.getWindowInfo();
    const host = {
      W: win.windowWidth, H: win.windowHeight, dpr: win.pixelRatio,
      mount: (types) => this.mount(types), unmount: () => this.unmount(),
      say: (say) => this.setData({ say }), showBox: () => this.showBox(),
    };
    for (let i = 0; i < suite.length; i += 1) {
      const t = suite[i];
      if (this.has(t.id)) continue;
      this.setData({ at: i + 1, say: t.name });
      this.log.cur = t.id;
      this.save();
      let text;
      try {
        text = await within(t.run(host), (t.sec || 20) * 1000);
      } catch (e) {
        text = `没跑成：${e.message || e.errMsg || e}`;
      }
      this.note(t.id, t.name, text);
      await this.unmount();
    }
  },

  // 每次都换新画布
  async mount(types) {
    const cv = types.map((t) => { seq += 1; return { id: `c${seq}`, gl: t === 'gl' }; });
    await new Promise((resolve) => { this.setData({ cv }, resolve); });
    return (await nodes(this, cv.map((c) => c.id))).map((r) => r.node);
  },
  unmount() { return new Promise((resolve) => { this.setData({ cv: [] }, resolve); }); },

  showBox() { return new Promise((resolve) => { this.boxed = resolve; this.setData({ box: true }); }); },
  boxOn() { this.boxed(); },
};
