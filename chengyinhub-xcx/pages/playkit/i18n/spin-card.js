// i18n dictionary for namespace 'spin-card' (contract: docs/cloud-1209/mp-i18n-contract.md).
// Server content is not here; it arrives localized from the backend when lang=en.
const { register } = require('../../../utils/i18n.js')

const NS = 'spin-card'

register(NS, {
  zh: {
    n3dCollectibleCard: "立体藏品卡",
    card: "这张卡",
    photoCouldNot: "照片没读出来",
    dragSpin: "拖动转一圈",
    loading: "加载中"
  },
  en: {
    n3dCollectibleCard: "3D collectible card",
    card: "This card",
    photoCouldNot: "Photo could not be read",
    dragSpin: "Drag to spin",
    loading: "Loading"
  }
})

module.exports = NS
