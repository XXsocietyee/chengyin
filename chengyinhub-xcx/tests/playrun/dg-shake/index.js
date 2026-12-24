// 截图用的小台子：掷骰和开局大字两层，只转 cue。不进产品。
Component({
  properties: { show: Boolean, look: String, pal: String, pet: String, reduced: Boolean, run: Object, data: Object },
  data: { open: { step: 'lead' } },
  methods: {
    onCue(e) { const d = e.detail; this.selectComponent('#duel').cue(d.who, d.do, d.args); },
    onAct(e) { this.setData({ open: { step: 'roll' } }); this.triggerEvent('act', e.detail); },
  },
});
