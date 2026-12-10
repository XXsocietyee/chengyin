const { attach } = require('../../../../utils/i18n.js')
const I18N_NS = require('../../i18n/play.js')
const { buildRoadmapModel } = require('../../utils/play-roadmap.js')

Component({
  properties: {
    nodes: { type: Array, value: [] },
    activeNodeId: { type: null, value: null },
    eyebrow: { type: String, value: '' },
    title: { type: String, value: '' },
    reducedMotion: { type: Boolean, value: false },
  },

  data: {
    model: { eyebrow: '', title: '', progressText: '0 / 0 已完成', items: [], pathDelayMs: 0, highlightDelayMs: 0, ctaDelayMs: 0 },
  },

  observers: {
    'nodes,activeNodeId,eyebrow,title': function rebuildRoadmap() {
      this.setData({ model: this.buildModel() })
    },
    detached() {
      if (this._i18nOff) this._i18nOff()
    },
  },

  lifetimes: {
    attached() {
      this._i18nOff = attach(this, I18N_NS)
      this.setData({ model: this.buildModel() })
    },
  },

  methods: {
    buildModel() {
      return buildRoadmapModel({
        nodes: this.data.nodes,
        activeNodeId: this.data.activeNodeId,
        eyebrow: this.data.eyebrow,
        title: this.data.title,
      })
    },
    onContinue() {
      this.triggerEvent('continue')
    },
  },
})
