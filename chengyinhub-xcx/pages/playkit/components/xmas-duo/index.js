// 圣诞颂歌 · 两个人走(Lane E):收尾页徽章旁的「两个人」,和填两个名字、给同行的人选幽灵的底部卡。
// 放在 playkit 分包按需加载(xmas-finale 用 componentPlaceholder 引用),不占 pages/play 的体积。
// 手机这一局的结局 = 「你」;「同行的人」默认跟另一个幽灵。存本机(utils/xmas-duo.js),改完 triggerEvent('change', pairView) 给收尾页画照片卡。
const DUO = require('../../utils/xmas-duo.js');
const { haptic } = require('../../../../utils/motion.js');
const OUT_MS = 380;   // proto-sheet 收回后卸载

Component({
  properties: {
    info: { type: Object, value: null },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { pv: null, show: false, out: false, a: '', b: '', g: '', mineG: null, ghosts: [] },
  lifetimes: {
    attached() { this._load(); },
    detached() { clearTimeout(this._t); },
  },
  methods: {
    _view(rec) {
      const info = this.data.info || {};
      return DUO.pairView(info.endingKey, rec, info.date);
    },
    _load() {
      const info = this.data.info || {};
      const pv = this._view(DUO.read(info.runKey));
      this.setData({ pv });
      if (pv && pv.on) this.triggerEvent('change', pv);
    },
    /** 点「两个人」或已经并排的两枚徽章:打开底部卡(改名字 / 换幽灵) */
    open() {
      const info = this.data.info || {}, pv = this.data.pv;
      if (!pv || (this.data.show && !this.data.out)) return;
      const rec = DUO.read(info.runKey), fy = DUO.futureYear(info.date);
      const card = (g) => ({ g, glyph: DUO.GHOSTS[g].glyph, ghost: DUO.GHOSTS[g].ghost, year: String(fy + DUO.GHOSTS[g].dy) });
      clearTimeout(this._t);
      this.setData({ show: true, out: false, a: rec ? rec.a : '', b: rec ? rec.b : '', g: rec ? rec.g : pv.other,
        mineG: card(pv.mine), ghosts: ['future', 'past'].map(card) });
      this.triggerEvent('open');   // 收尾页把「树下留一句」收起,两张底部卡不叠
      haptic({ type: 'light', reducedMotion: this.data.reducedMotion });
    },
    close() {
      if (!this.data.show || this.data.out) return;
      if (this.data.reducedMotion) { this.setData({ show: false }); return; }
      this.setData({ out: true });
      this._t = setTimeout(() => this.setData({ show: false, out: false }), OUT_MS);
    },
    noop() {},   // 卡里的点按不冒泡到遮罩
    onA(e) { this.setData({ a: String((e.detail && e.detail.value) || '') }); },
    onB(e) { this.setData({ b: String((e.detail && e.detail.value) || '') }); },
    pick(e) { const g = e.currentTarget.dataset.g; if (DUO.GHOSTS[g]) this.setData({ g }); },
    /** 放在一起:同行的人没写名字 = 回到一个人 */
    confirm() {
      const info = this.data.info || {};
      const rec = DUO.save(info.runKey, { a: this.data.a, b: this.data.b, g: this.data.g });
      const pv = this._view(rec);
      this.setData({ pv });
      this.triggerEvent('change', pv);
      haptic({ type: rec ? 'medium' : 'light', reducedMotion: this.data.reducedMotion });
      this.close();
    },
  },
});
