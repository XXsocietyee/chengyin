// cy-playkit-casebook · 卷宗(r17 #18,G2 kit A · Golden Idol 式路线词库 + 句子面板)
// 点一张卡、再点一个空就填进去;点已填的空把卡收回。「合上卷宗」只交当前这一句(成组确认时交所有填满的句)。
// ★ 答案不在客户端:服务端只下发卡、句子和空格可填的种类;没到手的卡只有「?」和传闻(点它看传闻)。
const D = require('../../utils/deduce.js');
const motion = require('../../../../utils/motion.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const { toList } = require('../../utils/kit-list.js');

Component({
  behaviors: [reducedMotionBehavior, require('../../utils/gk-inline.js'), require('../../utils/deduce-kit.js')],
  data: { panels: [], tab: 0, cur: null, sel: '', note: '', can: false },
  methods: {
    onClose() { this._close(); },
    onHint() { this._hint(); },
    _okText(kit) { return kit.passed ? '卷宗定稿' : '这一句定稿了'; },
    _paint(kit, first, tab) {
      if (first) this._fills = {};
      const byId = {};
      toList(kit.chips).forEach((c) => { byId[c.id] = c; });
      this._byId = byId;
      const panels = toList(kit.panels).map((p) => ({ id: p.id, locked: !!p.locked, blanks: toList(p.blanks), segs: D.segs(p, p.locked ? p.fill : this._fills[p.id], byId).map((s, k) => Object.assign({ k }, s)) }));   // integ/r17:wx:key 用位次 k
      let t = tab == null ? this.data.tab : tab;
      if (!panels[t] || (tab == null && panels[t].locked)) t = Math.max(0, panels.findIndex((p) => !p.locked));
      const cur = panels[t] || null;
      this.setData({ panels, tab: t, cur, can: !!(cur && !cur.locked && D.complete(cur, this._fills[cur.id])) });
    },
    onTab(e) { this.setData({ sel: '', note: '' }); this._paint(this.data.k, false, +e.currentTarget.dataset.i); },
    onChip(e) {
      const c = this._byId[e.currentTarget.dataset.id];
      if (!c) return;
      if (!c.owned) this.setData({ sel: '', note: c.rumor || '这张卡还没拿到' });
      else this.setData({ sel: this.data.sel === c.id ? '' : c.id, note: '' });
    },
    onBlank(e) {
      const cur = this.data.cur;
      if (!cur || cur.locked || this._busy) return;
      const b = e.currentTarget.dataset.b;
      const fill = Object.assign({}, this._fills[cur.id]);
      const c = this._byId[this.data.sel];
      if (c) {
        const acc = toList((cur.blanks.find((x) => x.id === b) || {}).accepts);
        if (acc.length && acc.indexOf(c.kind) < 0) { this.setData({ note: '这张卡放不进这个空' }); return; }
        Object.keys(fill).forEach((x) => { if (fill[x] === c.id) delete fill[x]; });
        fill[b] = c.id;
        motion.haptic({ type: 'light', reducedMotion: this.data.reducedMotion });   // 卡落进空里
      } else delete fill[b];
      this._fills[cur.id] = fill;
      this.setData({ sel: '', note: '' });
      this._paint(this.data.k, false, this.data.tab);
    },
    onSubmit() {
      if (!this.data.can || !this._ready()) return;
      this._send('submit', D.casebookPayload(this.data.panels, this._fills, this.data.cur, this.data.k.confirmInSets));
    },
  },
});
