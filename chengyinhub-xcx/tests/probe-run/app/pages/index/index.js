const { suite } = require('../../lib/suite');
const { within } = require('../../lib/kit');

const KEY = 'probe-run-1';
const blank = () => ({ rows: [], cur: '' });
let seq = 0;

Page({
  data: { step: 'home', again: '', at: 0, all: suite.length, say: '', cv: [], box: false, rows: [], copied: false },

  onLoad() {
    this.log = wx.getStorageSync(KEY) || blank();
    // 跑到一半没了：那一项记成闪退，接着跑下一项
    if (this.log.cur) {
      const t = suite.find((s) => s.id === this.log.cur);
      this.note(t.id, t.name, '跑到这里闪退');
      this.setData({ again: t.name });
    }
    wx.setKeepScreenOn({ keepScreenOn: true });
  },
  onShow() { if (this.web) { this.web = false; this.finish(); } },

  note(id, name, text) {
    this.log.rows = [...this.log.rows.filter((r) => r.id !== id), { id, name, text }];
    this.log.cur = '';
    wx.setStorageSync(KEY, this.log);
  },
  clear() { this.log = blank(); wx.setStorageSync(KEY, this.log); this.start(); },

  async start() {
    this.setData({ step: 'run' });
    const win = wx.getWindowInfo();
    const host = {
      W: win.windowWidth, H: win.windowHeight, dpr: win.pixelRatio,
      mount: (types) => this.mount(types), unmount: () => this.unmount(),
      say: (say) => this.setData({ say }), showBox: () => this.showBox(),
    };
    const dev = wx.getDeviceInfo();
    const app = wx.getAppBaseInfo();
    this.note('dev', '手机', `${dev.brand} ${dev.model}，${dev.system}，微信 ${app.version}，基础库 ${app.SDKVersion}，这一页是 ${this.renderer}，${host.W}×${host.H}，${host.dpr} 倍`);
    for (let i = 0; i < suite.length; i += 1) {
      const t = suite[i];
      if (this.log.rows.some((r) => r.id === t.id)) continue;
      this.setData({ at: i + 1, say: t.name });
      this.log.cur = t.id;
      wx.setStorageSync(KEY, this.log);
      let text;
      try {
        text = await within(t.run(host), 150000);
      } catch (e) {
        text = `没跑成：${e.message || e.errMsg || e}`;
      }
      this.note(t.id, t.name, text);
      await this.unmount();
    }
    this.setData({ step: 'look' });
  },

  // 每次都换新画布
  mount(types) {
    const cv = types.map((t) => { seq += 1; return { id: `c${seq}`, gl: t === 'gl' }; });
    return new Promise((resolve, reject) => {
      this.setData({ cv }, () => {
        const q = this.createSelectorQuery();
        cv.forEach((c) => q.select(`#${c.id}`).fields({ node: true }));
        q.exec((res) => (res.every((r) => r && r.node) ? resolve(res.map((r) => r.node)) : reject(new Error('画布没建出来'))));
      });
    });
  },
  unmount() { return new Promise((resolve) => { this.setData({ cv: [] }, resolve); }); },

  showBox() { return new Promise((resolve) => { this.boxed = resolve; this.setData({ box: true }); }); },
  boxOn() { this.boxed(); },

  hit(e) { this.hits = e.detail.n; },
  rolled() { this.rolls = (this.rolls || 0) + 1; },
  looked(e) {
    this.note('look', '叠在一起（Skyline）', `${e.detail.text}；「点我」点到 ${this.hits || 0} 次，甩了 ${this.rolls || 0} 次`);
    this.web = true;
    wx.navigateTo({ url: '/pages/web/index' });
  },
  finish() {
    const web = wx.getStorageSync('probe-web');
    this.note('web', '叠在一起（普通页面）', web || '没答');
    this.setData({ step: 'end', rows: this.log.rows });
  },
  copy() {
    wx.setClipboardData({
      data: this.log.rows.map((r) => `${r.name}：${r.text}`).join('\n'),
      success: () => this.setData({ copied: true }),
    });
  },
});
