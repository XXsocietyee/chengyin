// cy-playkit-testimony · 证言(r17 #18,G2 kit B · Ace Attorney 式「追问 / 出示」)
// 追问:不判定、不限次,服务端回下文并可能多出一句隐藏证言(emit press)。出示:当前这句 × 一件证据(emit submit)。
// ★ 正解、专属回复、隐藏证言、没追问过的下文都不在客户端。可信度归零 = 证言从第一句重来,这一站不失败。
const { toList } = require('../../utils/kit-list.js');
const motion = require('../../../../utils/motion.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');

Component({
  behaviors: [reducedMotionBehavior, require('../../utils/gk-inline.js'), require('../../utils/deduce-kit.js')],
  properties: { art: String },
  data: { pips: [], idx: 0, cur: null, picking: false, note: '' },
  methods: {
    onClose() { this._close(); },
    onHint() { this._hint(); },
    _okText() { return '矛盾！'; },
    _paint(kit, first) {
      const list = toList(kit.statements);
      const pips = [];
      for (let i = 0; i < (kit.credibilityMax || 0); i++) pips.push({ on: i < kit.credibility, k: i });   // integ/r17:wx:key 用位次 k(基线 Q107c 扫描器)
      const fresh = first || (kit.attempts || 0) !== this._seen;   // 新回执(行为里 _seen 在 _paint 之后才更新)
      let idx = kit.lastRestart && fresh ? 0 : this.data.idx;
      if (!(idx < list.length)) idx = 0;
      if (this.data.art && (first || kit.failureSeq || (fresh && !kit.passed))) this.setData({ pin: null });
      this.setData({ pips, idx, cur: list[idx] || null, picking: !fresh && this.data.picking });
    },
    onGo(e) {
      const n = toList(this.data.k.statements).length;
      const d = e.currentTarget.dataset;
      if (!n) return;
      const idx = ((d.d ? this.data.idx + +d.d : +d.i) + n) % n;
      this.setData({ idx, cur: toList(this.data.k.statements)[idx], note: '' });
    },
    onPress() {
      const cur = this.data.cur;
      if (!cur || cur.pressed || this._busy) return;
      motion.haptic({ type: 'light', reducedMotion: this.data.reducedMotion });   // 追问出口
      this._send('press', { statementId: cur.id });
    },
    onPresent() { if (this._ready()) this.setData({ picking: !this.data.picking, note: '' }); },
    onEvidence(e) {
      const ev = toList(this.data.k.evidence).find((x) => x.id === e.currentTarget.dataset.id);
      if (!ev || !this.data.cur || !this._ready()) return;
      if (!ev.owned) { this.setData({ note: ev.rumor || '这件证据还没拿到' }); return; }
      if (this.data.art) this.setData({ pin: { id: this.data.cur.id, label: ev.label } });
      this.setData({ picking: false });
      this._send('submit', { statementId: this.data.cur.id, evidenceId: ev.id });
    },
  },
});
