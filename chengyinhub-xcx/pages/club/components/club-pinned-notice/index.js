const i18n = require('../../../../utils/i18n')
require('../../i18n/clubDetail')

Component({
  lifetimes: {
    attached() { i18n.attach(this, 'clubDetail') },
  },
  properties: {
    notices: { type: Array, value: [] },
  },
  methods: {
    onOpen(e) {
      const id = e.currentTarget.dataset.id
      if (id !== undefined && id !== '') this.triggerEvent('open', { id })
    },
  },
})
