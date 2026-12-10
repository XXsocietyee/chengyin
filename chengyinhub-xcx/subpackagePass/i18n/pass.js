// i18n dictionary for namespace 'pass' (contract: docs/cloud-1209/mp-i18n-contract.md).
// Server content is not here; it arrives localized from the backend when lang=en.
const { register } = require('../../utils/i18n.js')

const NS = 'pass'

register(NS, {
  zh: {
    merchantAccountsHave: "商家账号没有通行证",
    skip: "跳过"
  },
  en: {
    merchantAccountsHave: "Merchant accounts have no pass",
    skip: "Skip"
  }
})

module.exports = NS
