'use strict'

const app = getApp()
const { buildGroupCodeIssuePayload, listGroupCodeActivities } = require('../../../../utils/group-code-session.js')

const { isBizOk: ok } = require('../../../../utils/response-shape.js')
const { ttlSeconds } = require('../../../utils/roam-format.js') // L05-105
const i18n = require('../../../../utils/i18n')
require('../../../i18n/roamGroupCode')
const tt = (k, p) => i18n.t('roamGroupCode', k, p)

Component({
  properties: {
    activityId: { type: String, value: '' },
    topicId: { type: String, value: '' },
    name: { type: String, value: '' },
  },
  data: { state: 'loading', options: [], currentActivityId: '', title: '本团', pickerTitle: '', qr: '', code: '', countdown: 0, errorText: '' },
  observers: {
    'activityId, topicId': function (activityId, topicId) { if (activityId || topicId) this.start(activityId, topicId) },
  },
  // L05-081
  pageLifetimes: {
    hide() { if (this._timer) { this.clearTimer(); this._hiddenAt = Date.now() } },
    show() {
      if (!this._hiddenAt) return
      const gone = Math.floor((Date.now() - this._hiddenAt) / 1000); this._hiddenAt = 0
      const left = this.data.countdown - gone
      if (this.data.state !== 'ready') return
      if (left > 0) this.setData({ countdown: left }, () => this.startTimer()); else this.issue()
    },
  },

  lifetimes: { attached() { i18n.attach(this, 'roamGroupCode'); if (this.data.activityId || this.data.topicId) this.start(this.data.activityId, this.data.topicId) }, detached() { this._requestToken = (this._requestToken || 0) + 1; this.clearTimer() } },
  methods: {
    start(activityId, topicId) {
      // L05-081
      const key = String(activityId || '') + '|' + String(topicId || '')
      if (key === this._startedKey) return
      this._startedKey = key
      this.clearTimer()
      const payload = buildGroupCodeIssuePayload(activityId)
      this.setData({ state: payload ? 'loading' : topicId ? 'loading' : 'missing', currentActivityId: payload ? String(payload.activityId) : '', title: this.data.name || tt('thisGroup'), errorText: payload || topicId ? '' : tt('missingGroup') })
      if (payload) this.issue()
      else if (topicId) this.selectActivity(topicId)
    },
    friendly(message, fallback) {
      const text = String(message || '')
      if (/登录|认证|401|token/i.test(text)) return tt('loginExpired')
      if (/网络|timeout|fail|502|503/i.test(text)) return tt('netErr')
      return fallback
    },
    selectActivity(topicId) {
      const token = (this._requestToken || 0) + 1
      this._requestToken = token
      app.sendRequest({
        url: '/api/topic/info-to-user', method: 'POST', data: { id: topicId }, hideLoading: true, silentError: true,
        success: (res) => {
          if (token !== this._requestToken) return
          const raw = res && res.data && res.data.activityList
          if (!ok(res) || !Array.isArray(raw)) { this.setData({ state: 'error', options: [], errorText: this.friendly(res && res.msg, tt('sessionLoadErr')) }); return }
          if (raw.length === 0) { this.setData({ state: 'empty', options: [], errorText: '' }); return }
          const options = listGroupCodeActivities(raw)
          if (!options.length) { this.setData({ state: 'error', options: [], errorText: this.friendly(res && res.msg, tt('sessionIncomplete')) }); return }
          if (options.length === 1) { this.setData({ currentActivityId: String(options[0].id), title: options[0].name }, () => this.issue()); return }
          this.setData({ state: 'selecting', options, pickerTitle: tt('pickSession') })
        },
        successStatusAbnormal: (res) => { if (token === this._requestToken) this.setData({ state: 'error', errorText: this.friendly(res && res.msg, tt('sessionLoadErr')) }) },
        fail: () => { if (token === this._requestToken) this.setData({ state: 'error', errorText: tt('netErr') }) },
      })
    },
    chooseActivity(event) {
      const id = event.currentTarget.dataset.id
      const item = this.data.options.find((option) => String(option.id) === String(id))
      if (!buildGroupCodeIssuePayload(id)) return
      this.setData({ currentActivityId: String(id), title: item && item.name || tt('thisGroup') }, () => this.issue())
    },
    issue() {
      const payload = buildGroupCodeIssuePayload(this.data.currentActivityId)
      if (!payload) { this.setData({ state: 'error', errorText: tt('pickOne') }); return }
      const token = (this._requestToken || 0) + 1
      this._requestToken = token
      this.clearTimer(); this.setData({ state: 'loading', qr: '', code: '', countdown: 0, errorText: '' })
      app.sendRequest({
        url: '/api/verify/groupcode/issue', method: 'POST', data: payload, hideLoading: true, silentError: true,
        success: (res) => {
          if (token !== this._requestToken) return
          const data = res && res.data
          if (!ok(res) || !data || !data.code) { this.setData({ state: 'error', errorText: this.friendly(res && res.msg, tt('issueErr')) }); return }
          const countdown = ttlSeconds(data.ttlMs)
          if (!countdown) { this.setData({ state: 'error', errorText: tt('ttlUnknown') }); return }
          // CU-C-01:团码是一长串签名令牌,只能靠二维码扫;没有图时 qr-voucher 会退回把 code 当文字铺满码区
          // (券码短,那条退路对券有用,对团码是乱码)。没图 = 没出成码,按失败给重试。
          if (!data.qrcodeUrl) { this.setData({ state: 'error', errorText: tt('qrMissing') }); return }
          this.setData({ state: 'ready', qr: data.qrcodeUrl, code: data.code, countdown }, () => this.startTimer())
        },
        successStatusAbnormal: (res) => { if (token === this._requestToken) this.setData({ state: 'error', errorText: this.friendly(res && res.msg, tt('issueErr')) }) },
        fail: () => { if (token === this._requestToken) this.setData({ state: 'error', errorText: tt('netErr') }) },
      })
    },
    startTimer() {
      this.clearTimer()
      this._timer = setInterval(() => { const next = this.data.countdown - 1; if (next <= 0) this.issue(); else this.setData({ countdown: next }) }, 1000)
    },
    clearTimer() { if (this._timer) clearInterval(this._timer); this._timer = null },
    retry() { if (this.data.currentActivityId) this.issue(); else if (this.data.topicId) this.selectActivity(this.data.topicId) },
    close() { this.clearTimer(); this.triggerEvent('close') },
  },
})
