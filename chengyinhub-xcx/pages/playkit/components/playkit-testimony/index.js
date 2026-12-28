// cy-playkit-testimony · 证言(r17 #18,G2 kit B · Ace Attorney 式「追问 / 出示」)
// 追问:不判定、不限次,服务端回下文并可能多出一句隐藏证言(emit press)。出示:当前这句 × 一件证据(emit submit)。
// ★ 正解、专属回复、隐藏证言、没追问过的下文都不在客户端。可信度归零 = 证言从第一句重来,这一站不失败。
const { toList } = require('../../utils/kit-list.js');
const itemArt = require('../playkit-barter/item-art.js');
const motion = require('../../../../utils/motion.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');

Component({
  behaviors: [reducedMotionBehavior, require('../../utils/gk-inline.js'), require('../../utils/deduce-kit.js')],
  properties: { art: String },
  data: { pips: [], idx: 0, cur: null, picking: false, note: '' },
  observers: {
    'art, kit'(art, kit) {
      if (!art || !kit) return;
      const node = this.selectOwnerComponent?.()?.selectOwnerComponent?.()?.data?.advancedPlay?.node;
      const stem = node && (kit.nodeId == null || kit.nodeId === node.id) ? node.question : '';
      this.setData({
        question: kit.prompt || kit.question || stem || kit.title || '',
        pictures: toList(kit.evidence).map(e => e.owned ? itemArt(e) : null),
      });
    },
  },
  methods: {
    onClose() { this._close(); },
    onHint() { this._hint(); },
    _okText() { return '矛盾！'; },
    _paint(kit, first) {
      if (this.data.art && !this.data.inline) this.setData({ score: { attempts: kit.attempts || 0 } });
      const list = toList(kit.statements);
      const pips = [];
      for (let i = 0; i < (kit.credibilityMax || 0); i++) pips.push({ on: i < kit.credibility, k: i });   // integ/r17:wx:key 用位次 k(基线 Q107c 扫描器)
      const fresh = first || (kit.attempts || 0) !== this._seen;   // 新回执(行为里 _seen 在 _paint 之后才更新)
      let idx = kit.lastRestart && fresh ? 0 : this.data.idx;
      if (!(idx < list.length)) idx = 0;
      if (this.data.art) {
        if (!first && this.data.chosen) {
          const chosen = list.findIndex(s => s.id === this.data.chosen);
          if (chosen >= 0 && !(kit.lastRestart && fresh)) idx = chosen;
        }
        if (fresh || kit.failureSeq !== this._failure) this._sending = false;
        this._failure = kit.failureSeq;
        if (!this._sending && this.data.sending) this.setData({ sending: false });
        if (first || (fresh && !kit.passed) || (this.data.chosen && this.data.chosen !== list[idx]?.id)) {
          this.setData({ fallen: first ? null : this.data.pin, pin: null, chosen: list[idx]?.id || '', note: '' });
        } else if (!kit.passed && this.data.pin && !toList(kit.evidence).some(e => e.owned && e.id === this.data.pin.evidence)) {
          this.setData({ pin: null });
        }
      }
      this.setData({ pips, idx, cur: list[idx] || null, picking: !fresh && this.data.picking });
    },
    onInspect(e) {
      if (!this.data.art || !this.data.show || this._sending || !this._ready()) return;
      if (!toList(this.data.k.statements)[e.currentTarget.dataset.i]?.id) return;
      this.onGo(e);
      this.onPress();
    },
    onGo(e) {
      const n = toList(this.data.k.statements).length;
      const d = e.currentTarget.dataset;
      if (!n) return;
      const idx = ((d.d ? this.data.idx + +d.d : +d.i) + n) % n;
      if (this.data.art) {
        if (!this.data.show || this._sending || !this._ready()) return;
        const chosen = toList(this.data.k.statements)[idx]?.id;
        if (!chosen) return;
        this.setData({ chosen, pin: this.data.pin ? { ...this.data.pin, id: chosen } : null, fallen: null });
      }
      this.setData({ idx, cur: toList(this.data.k.statements)[idx], note: '' });
    },
    onPress() {
      const cur = this.data.cur;
      if (this.data.art && (this._sending || !this.data.show || !this._ready())) return;
      if (!cur || cur.pressed || this._busy) return;
      motion.haptic({ type: 'light', reducedMotion: this.data.reducedMotion });   // 追问出口
      this._send('press', { statementId: cur.id });
    },
    onPresent() { if (this._ready()) this.setData({ picking: !this.data.picking, note: '' }); },
    onEvidence(e) {
      const ev = toList(this.data.k.evidence).find((x) => x.id === e.currentTarget.dataset.id);
      if (!ev || !this.data.cur || !this._ready() || (this.data.art && this._sending)) return;
      if (!ev.owned) { this.setData({ note: ev.rumor || '这件证据还没拿到' }); return; }
      if (this.data.art) {
        if (!this.data.show || !this.data.cur.id) return;
        this.setData({ chosen: this.data.cur.id, pin: { id: this.data.cur.id, evidence: ev.id, label: ev.label }, note: '' });
        return;
      }
      this.setData({ picking: false });
      this._send('submit', { statementId: this.data.cur.id, evidenceId: ev.id });
    },
    onConfirm() {
      const { art, show, pin, cur, k } = this.data;
      if (!art || !show || !pin || this._sending || !this._ready() || !cur || pin.id !== cur.id ||
          !toList(k.evidence).some(e => e.id === pin.evidence && e.owned)) return;
      this._sending = true;
      this.setData({ sending: true });
      this._send('submit', { statementId: pin.id, evidenceId: pin.evidence });
    },
  },
});
