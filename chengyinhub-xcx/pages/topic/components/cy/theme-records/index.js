Component({
  options: { addGlobalClass: true },
  properties: { title: String, historyOpen: Boolean, rows: Array, more: Boolean, busy: Boolean, error: String, readFailure: Boolean,
    cardSession: Number, card: Object, replayAllowed: Boolean, replayBusy: Boolean, replayUnconfirmed: Boolean,
    look: String, reducedMotion: Boolean },
  data: { _hasRows: false, _hasVals: false },
  /* WXML 里不读 .length(本项目视图层读不到,#148):有没有在这里算好 */
  observers: {
    rows(v) { this.setData({ _hasRows: !!(v && Object.keys(v).length) }); },
    card(v) { const r = v && v.valueRows; this.setData({ _hasVals: !!(r && Object.keys(r).length) }); },
  },
  methods: {
    closeHistory() { this.triggerEvent('closehistory'); },
    moreHistory() { this.triggerEvent('morehistory'); },
    openCard(e) { this.triggerEvent('opencard', { id: e.currentTarget.dataset.id }); },
    closeCard() { this.triggerEvent('closecard'); },
    retryCard() { this.triggerEvent('retrycard'); },
    replay() { this.triggerEvent('replay'); },
    report() { this.triggerEvent('report'); },
    checkReplay() { this.triggerEvent('checkreplay'); },
  },
});
