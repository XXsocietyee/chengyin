const runner = require('../../lib/runner');

Page({
  ...runner,
  data: { ...runner.data, step: 'home', again: '', rows: [], copied: false },

  onLoad() {
    this.read();
    // 跑到一半没了：那一项记成闪退，接着跑下一项
    if (this.log.cur) {
      const t = runner.suite.find((s) => s.id === this.log.cur) || { id: 'sky', name: 'Skyline 画布' };
      this.note(t.id, t.name, '跑到这里闪退');
      this.setData({ again: t.name });
    }
    wx.setKeepScreenOn({ keepScreenOn: true });
  },
  onShow() {
    if (this.away === 'run') { this.read(); this.setData({ step: 'look' }); }
    if (this.away === 'web') this.finish();
    this.away = '';
  },
  go(away) { this.away = away; wx.navigateTo({ url: `/pages/${away}/index` }); },
  clear() { this.wipe(); this.start(); },
  font() { wx.navigateTo({ url: '/pages/font/index' }); },

  async start() {
    this.setData({ step: 'run' });
    const win = wx.getWindowInfo();
    const dev = wx.getDeviceInfo();
    const app = wx.getAppBaseInfo();
    this.note('dev', '手机', `${dev.brand} ${dev.model}，${dev.system}，微信 ${app.version}，基础库 ${app.SDKVersion}，这一页是 ${this.renderer}，${win.windowWidth}×${win.windowHeight}，${win.pixelRatio} 倍`);
    if (!this.log.where) await this.trySky();
    if (this.log.where === 'web') { this.go('run'); return; }
    await this.runSuite();
    this.setData({ step: 'look' });
  },

  // Skyline 里先试一块画布，决定后面在哪一页跑
  async trySky() {
    let ok = false;
    if (!this.has('sky')) {
      this.log.cur = 'sky';
      this.save();
      const t = Date.now();
      try {
        await this.mount(['gl']);
        ok = true;
        this.note('sky', 'Skyline 画布', `拿得到，${Date.now() - t} 毫秒`);
      } catch (e) {
        this.note('sky', 'Skyline 画布', `没跑成：${e.message}，后面换普通页面跑`);
      }
      await this.unmount();
    }
    this.log.where = ok ? 'sky' : 'web';
    this.save();
  },

  hit(e) { this.hits = e.detail.n; },
  rolled() { this.rolls = (this.rolls || 0) + 1; },
  dead() { this.noCanvas = true; },
  looked(e) {
    this.note('look', '叠在一起（Skyline）', `${this.noCanvas ? '画布没出来；' : ''}${e.detail.text}；「点我」点到 ${this.hits || 0} 次，甩了 ${this.rolls || 0} 次`);
    this.go('web');
  },
  finish() {
    this.note('web', '叠在一起（普通页面）', wx.getStorageSync('probe-web') || '没答');
    this.setData({ step: 'end', rows: this.log.rows });
  },
  copy() {
    wx.setClipboardData({
      data: this.log.rows.map((r) => `${r.name}：${r.text}`).join('\n'),
      success: () => this.setData({ copied: true }),
    });
  },
});
