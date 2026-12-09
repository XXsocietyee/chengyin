'use strict'
/* 迷雾 v2 主包占位:真方法在漫游分包,require.async 载入后换上 */
const store = require('../../utils/mist-v2-store.js')

const MIST_DATA = {
  mistOn: false,
  mist: { street: null, lead: '', riddles: '0/3', city: '0.0', pocket: 0, loops: 0 },
  mistBump: '',
  mistFly: { on: false, go: false, uri: '', style: '' },
  mistSlam: { on: false, out: false, uri: '', title: '', sub: '' },
  mistReveal: null,
  mistRevealIn: false,
  mistSheet: null,
  mistSheetIn: false,
  mistHome: null,
  mistHelpIcon: '',
  mistHelpIconInk: '',
  mistBulbIcon: '',
  mistCatIcon: '',
}

let glue = null
let loading = null

function attach(page) {
  if (page._mistAttached || !glue) return !!page._mistAttached
  Object.assign(page, glue.methods())
  page._mistAttached = true
  return true
}

function load(page) {
  if (glue) return attach(page)
  if (typeof require.async !== 'function') return false
  if (!loading) {
    loading = require.async('../../subpackageRoam/utils/mist-v2-glue.js')
      .then((mod) => { glue = mod })
      .catch(() => { loading = null })
  }
  loading.then(() => {
    if (page._unloaded || !attach(page)) return
    page._mistSync()
    page._mistLoadHome()
    const p = page._mistPending
    page._mistPending = null
    if (p && page._clock) page._mistStart(p)
  })
  return false
}

const methods = {
  _mistSync() {
    if (!store.mistOn(getApp())) return false
    return load(this) ? this._mistSync() : false
  },
  _mistLoadHome() { if (this._mistSync()) this._mistLoadHome() },
  _mistStart(p) { if (this._mistSync()) this._mistStart(p); else this._mistPending = p },
  _mistDrawFog() { return false },
  _mistEnd() { this._mistPending = null; return null },
  _mistSave() {}, _mistDispose() {}, _mistPlaces() {}, _mistStep() {}, _mistTick() {}, _mistBreak() {},
  closeMistReveal() {}, closeMistRiddles() {}, flipMistReveal() {}, nextMistReveal() {}, onMistHint() {}, openMistPocket() {}, openMistRiddles() {},
}

module.exports = { MIST_DATA, methods: () => methods }
