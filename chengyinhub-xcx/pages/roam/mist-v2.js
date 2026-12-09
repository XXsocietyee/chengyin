'use strict'
/* 迷雾 v2 主包占位:引擎 / 画法 / 接线都在漫游分包,开关打开时 require.async 载入后换上真方法。 */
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
  })
  return false
}

const methods = {
  _mistSync() {
    if (!store.mistOn(getApp())) return false
    return load(this) ? this._mistSync() : false
  },
  _mistLoadHome() { if (this._mistSync()) this._mistLoadHome() },
  _mistStart(p) { if (this._mistSync()) this._mistStart(p) },
  _mistDrawFog() { return false },
  _mistEnd() { return null },
  _mistSave() {}, _mistDispose() {}, _mistPlaces() {}, _mistStep() {}, _mistTick() {}, _mistBreak() {},
  // 模板上的迷雾件只在 mistOn 时出现;载入前点不到,载入后被真方法替换
  closeMistReveal() {}, closeMistRiddles() {}, flipMistReveal() {}, nextMistReveal() {}, onMistHint() {}, openMistPocket() {}, openMistRiddles() {},
}

module.exports = { MIST_DATA, methods: () => methods }
