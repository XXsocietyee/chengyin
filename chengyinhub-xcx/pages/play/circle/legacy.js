'use strict'
const { clickMixin } = require('../utils/play-lazy.js')

const legacy = clickMixin(() => require.async('../../../subpackagePass/play/lazy/circle-legacy.js'), [
  '_sessionStorageKey', 'loadOnce', 'decorateOffers', 'buildInteractions',
  'decorateCard', 'openOfferAction', 'onNoteInput', 'recordOffer',
  'onAnswerInput', 'chooseAnswer', 'chooseShanghaiKeyword', 'submitShanghaiKeywords',
  'submitAnswer', 'saveAnswer', '_resolveUnknown', 'retryReceiptReadback',
  '_hasRecord', '_hasAnswer', 'refreshCard',
])

function methods(app, circle) { return legacy.methods(app, circle) }
module.exports = { methods }
