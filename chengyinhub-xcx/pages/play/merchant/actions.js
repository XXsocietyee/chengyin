'use strict'
const toast = require('../../../utils/toast.js')
const { clickMixin } = require('../utils/play-lazy.js')

const proof = clickMixin(() => require.async('../../../subpackagePass/play/lazy/merchant-proof.js'), [
  'submitGame', '_settleGameDone', '_resolveGameUnknown', 'retryGameReadback',
  'arriveHere', '_locateAndArrive',
  'scanArrival', 'uploadProof', '_submitProof', '_resolveProofUnknown', 'retryProofReadback', '_isIntentOwnerCurrent', '_sendBasicIntent',
])

// 下载期间不能把旧答案交出去，也不能在离开店铺后调起定位或扫码。
function capture(page, name) {
  const { node, game } = page.data
  const { answer, choice } = game
  const task = name === 'submitGame' || name === 'retryGameReadback'
  return () => !page._unloaded && page.data.node === node
    && (!task || (page.data.game === game && game.show && game.answer === answer && game.choice === choice))
}

function methods(deps) {
  const lazy = proof.methods(deps), api = {}
  let local
  Object.keys(lazy).forEach(name => {
    api[name] = function (...args) {
      if (typeof require.async !== 'function' && typeof module.require === 'function') {
        if (!local) local = module.require('../../../subpackagePass/play/lazy/merchant-proof.js').methods(deps)
        return local[name].apply(this, args)
      }
      if (proof.ready()) return lazy[name].apply(this, args)
      if (this._proofWaiting && this._proofWaiting()) return false
      const current = this._proofWaiting = capture(this, name)
      return proof.load().then(m => current() && m[name].apply(this, args), () => {
        if (current()) toast('没连上，再点一次')
        return false
      }).finally(() => { if (this._proofWaiting === current) this._proofWaiting = null })
    }
  })
  return api
}

function warm() { if (typeof require.async === 'function') proof.warm() }
module.exports = { methods, warm }
