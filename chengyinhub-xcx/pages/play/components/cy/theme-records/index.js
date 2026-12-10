const { attach } = require('../../../../../utils/i18n.js')
const I18N_NS = require('../../../i18n/theme-records.js')
Component({
  lifetimes: {
    attached() {
      this._i18nOff = attach(this, I18N_NS)
    },
    detached() {
      if (this._i18nOff) this._i18nOff()
    },
  },
  options: { addGlobalClass: true },
  properties: { title: String, historyOpen: Boolean, rows: Array, more: Boolean, busy: Boolean, error: String, readFailure: Boolean,
    cardSession: Number, card: Object, replayAllowed: Boolean, replayBusy: Boolean, replayUnconfirmed: Boolean,
    look: String, reducedMotion: Boolean },
  data: { _hasRows: false, _hasVals: false },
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
