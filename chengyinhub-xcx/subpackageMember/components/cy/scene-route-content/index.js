'use strict'

const modal = require('../../../../utils/modal.js');
const toast = require('../../../../utils/toast.js');
const app = getApp()
// 2026-09-15 起 member-withdraw 场景不再建单:平台不打款,一律弹平台客服微信线下处理。
const withdrawCs = require('../../../../utils/withdraw-cs.js')
// RUN-52 发布者实名闸(club-apply / merchant-apply 两张场景表单共用)
const publisherIdentity = require('../../../../utils/publisher-identity.js')
const merchantAccessPolicy = require('../../../../utils/merchant-access-policy.js')
// L09-089
// 原放在 Component() 之后的 require 挪回文件头
const merchantIdentityPolicy = require('../../../shared/utils/merchant-identity-policy.js')
const i18n = require('../../../../utils/i18n'); require('../../../i18n/memberCmpRoute'); const tt = (k, p) => i18n.t('memberCmpRoute', k, p)

const isOk = (res) => res && (res.code === 200 || res.code === '200')

function payloadOf(res) {
  return res && res.data !== undefined ? res.data : null
}

function rowsOf(data) {
  if (Array.isArray(data)) return data
  if (!data || typeof data !== 'object') return null
  for (const key of ['rows', 'list', 'records', 'items', 'infoList', 'hotList', 'recommendList', 'mustPlayList', 'templates', 'owned', 'nodes']) {
    if (Object.prototype.hasOwnProperty.call(data, key)) return Array.isArray(data[key]) ? data[key] : null
  }
  if (data.data && data.data !== data) return rowsOf(data.data)
  return []
}

function valueOf(item, keys) {
  for (let i = 0; i < keys.length; i += 1) {
    const value = item && item[keys[i]]
    if (value !== undefined && value !== null && value !== '') return value
  }
  return ''
}

function idOf(item) {
  return valueOf(item, ['id', 'registrationId', 'orderId', 'topicId', 'activityId', 'poiId', 'clubId'])
}

function dateText(value) {
  if (!value) return ''
  return String(value).replace('T', ' ').slice(0, 16)
}

function amountText(value) {
  if (value === null || value === undefined || value === '') return ''
  const amount = Number(value)
  return Number.isFinite(amount) ? amount.toFixed(2) : ''
}

function nameOf(item) {
  return valueOf(item, ['name', 'title', 'topicName', 'activityName', 'templateName', 'merchantName', 'couponName']) || '—'
}

function normalizeRows(rows) {
  return rows.map((item, index) => ({
    key: idOf(item) || ('row-' + index),
    id: idOf(item),
    title: nameOf(item),
    subtitle: valueOf(item, ['description', 'topicDesc', 'activityDesc', 'remark', 'reason', 'nodeName', 'merchantName']) || dateText(valueOf(item, ['createTime', 'startDate', 'updateTime'])),
    amount: amountText(valueOf(item, ['amount', 'changeBalance', 'receivedAmount', 'money', 'income', 'totalAmount'])),
    status: valueOf(item, ['statusText', 'displayStatus', 'stateText', 'refundStateText', 'useStatusText', 'typeText']),
    date: dateText(valueOf(item, ['createTime', 'orderTime', 'startDate', 'updateTime'])),
    poiId: valueOf(item, ['poiId', 'cityNodeId']),
    activityId: valueOf(item, ['activityId', 'ownerId']),
    raw: item,
  }))
}

function sceneRequest(sceneId, params) {
  const id = params && (params.id || params.registrationId || params.orderId)
  const base = { method: 'POST', data: {}, hideLoading: true }
  const configs = {
    'asset-earnings': { url: '/api/user/info', data: { member_id: app.getUserID() } },
    'asset-income-detail': { url: '/api/user/balance/list', data: { pageNum: 1, pageSize: app.getPageSize ? app.getPageSize() : 20 } },
    'member-withdraw-history': { url: '/api/withdrawal/list', data: { pageNum: 1, pageSize: app.getPageSize ? app.getPageSize() : 20 } },
    'member-order-history': { url: '/api/registration/list', data: { pageNum: 1, pageSize: app.getPageSize ? app.getPageSize() : 20, owner_type: 3, status: '0' } },
    'member-order-detail': { url: '/api/registration/info', data: { id }, requiresId: true, detail: true },
    'settings-how-to-play': { url: '/api/common/infomation_list', data: { pageNum: 1, pageSize: app.getPageSize ? app.getPageSize() : 20 } },
    'settings-how-to-play-detail': { url: '/api/common/infomation_detail', data: { id }, requiresId: true, detail: true },
    'settings-profile': { url: '/api/user/info', data: { member_id: app.getUserID() }, formType: 'profile' },
    'settings-likes': { url: '/api/topic/like_list', data: {} },
    'settings-feedback': { url: '/api/registration/list', data: { pageNum: 1, pageSize: app.getPageSize ? app.getPageSize() : 20, owner_type: 3, status: '0' }, formType: 'feedback' },
    'merchant-decor': { url: '/api/merchant/coop-profile', data: {}, formType: 'merchant-decor' },
    'merchant-apply': { url: '/api/merchant/info', data: {}, formType: 'merchant-apply' },
    'club-apply': { formType: 'club-apply' },
    'club-create': { url: '/api/club/my', data: {}, formType: 'club-create' },
    'club-manage': id ? { url: '/api/club/detail', data: { id }, json: true } : { url: '/api/club/my', data: {} },
    'merchant-citynode': { url: '/api/merchant/city-node/list', data: {}, formType: 'citynode' },
  }
  const config = configs[sceneId]
  if (!config) return null
  return Object.assign({}, base, config)
}

function cleanForm(form) {
  const next = {}
  Object.keys(form || {}).forEach((key) => {
    if (form[key] !== undefined && form[key] !== null) next[key] = form[key]
  })
  return next
}

// 实名三格只发给 /api/publisher/identity,绝不能混进业务单 payload:
// merchant_registration 带 @Log,参数会被整份序列化进 sys_oper_log(明文),姓名与身份证号
// 一旦进了它的 DTO 就等于没加密。所以这里显式摘掉,提交时序见 submitIdentityFirst。
const IDENTITY_FORM_FIELDS = ['realName', 'idCard', 'consented']
function withoutIdentity(form) {
  const next = Object.assign({}, form || {})
  IDENTITY_FORM_FIELDS.forEach((key) => { delete next[key] })
  return next
}

Component({
  properties: {
    sceneId: { type: String, value: '' },
    params: { type: Object, value: {} },
    theme: { type: String, value: 'player' },
  },

  data: {
    state: 'loading',
    errorText: '',
    emptyText: '这里还没有记录',
    formType: '',
    items: [],
    detail: {},
    form: {},
    submitted: false,
    submitting: false,
    submitError: '',
    merchantAccess: merchantAccessPolicy.inactiveAccess(),
    // 商家入驻的实名登记态。只回真/假,值不下发。
    identityRegistered: false,
    identityConsentText: publisherIdentity.CONSENT_TEXT,
    identityDoneHint: publisherIdentity.ALREADY_REGISTERED_HINT,
  },

  // L09-027:宿主同时下发 sceneId + params,且每次 setData sceneCurrent 都会重投 params ⇒
  // 只在 (sceneId, params) 真变了才读,首读归 attached。否则首开 3 次请求、输入中途表单被重置。
  observers: {
    'sceneId, params'() {
      if (this._attached) this._loadSceneIfChanged()
    },
  },

  lifetimes: {
    attached() {
      i18n.attach(this, 'memberCmpRoute')
      this.setData({ emptyText: tt('noRecords') })
      this._attached = true
      this._loadSceneIfChanged()
    },
    detached() {
      this._attached = false
      this._sceneKey = ''
      this._loadToken = (this._loadToken || 0) + 1
      this._submitToken = (this._submitToken || 0) + 1
    },
  }, pageLifetimes: { show() { this._navigating = false } },

  methods: {
    _loadSceneIfChanged() {
      const sceneId = this.data.sceneId
      if (!sceneId) return
      let key
      try { key = sceneId + '|' + JSON.stringify(this.data.params || null) } catch (e) { key = '' }
      if (key && key === this._sceneKey) return
      this._sceneKey = key
      this.loadScene()
    },
    // L09-028:dirtychange 只在脏态翻转时发,宿主不再每个按键重建 sceneStack
    _emitDirty(dirty) {
      const next = !!dirty
      if (this._dirtyEmitted === next) return
      this._dirtyEmitted = next
      this.triggerEvent('dirtychange', { dirty: next })
    },
    loadScene() {
      this._dirtyEmitted = false // 新读入的表单 = 宿主栈顶的干净态
      const sceneId = this.data.sceneId
      const params = this.data.params || {}
      if (sceneId === 'settings-deregister') {
        this.setData({ state: 'ready', errorText: '', items: [], detail: {}, submitted: false })
        return
      }
      // L09-029
      // 业主默认 A:提现不再出银行卡表单与同意勾选,进入即弹平台客服微信并退回上一层
      if (sceneId === 'member-withdraw') {
        withdrawCs.showWithdrawCsPopup()
        this.triggerEvent('back')
        return
      }
      const config = sceneRequest(sceneId, params)
      this._loadToken = (this._loadToken || 0) + 1
      this._submitToken = (this._submitToken || 0) + 1
      const token = this._loadToken
      // 商家入驻与正式向导共用实名登记态；创建主理人本身不收费。
      if (sceneId === 'merchant-apply') this.loadIdentityStatus()
      this.setData({ state: 'loading', errorText: '', items: [], detail: {}, submitted: false, submitting: false, submitError: '' })
      if (!config) {
        this.setData({ state: 'error', errorText: tt('cfgMissing') })
        return
      }
      if (config.requiresId && !config.data.id) {
        this.setData({ state: 'missing' })
        return
      }
      if (sceneId === 'settings-likes') {
        this.loadLikes(token)
        return
      }
      if (!config.url) {
        this.setData({ state: 'ready', formType: config.formType || '' })
        return
      }
      if (sceneId === 'merchant-citynode') {
        this.loadMerchantCityNodeAccess(token, config, params)
        return
      }
      this.requestConfiguredScene(sceneId, params, config, token)
    },

    loadMerchantCityNodeAccess(token, config, params) {
      this.setData({ merchantAccess: merchantAccessPolicy.inactiveAccess() })
      app.sendRequest({
        url: '/api/merchant/access/me',
        method: 'POST',
        data: {},
        hideLoading: true,
        success: (res) => {
          if (token !== this._loadToken) return
          if (!isOk(res)) {
            this.setData({ state: 'error', errorText: (res && res.msg) || tt('svcDown') })
            return
          }
          const access = merchantAccessPolicy.normalizeMerchantAccess(payloadOf(res))
          if (!access.active || !access.canManageProjects) {
            this.setData({ state: 'no-permission', merchantAccess: access })
            return
          }
          this.setData({ merchantAccess: access })
          this.requestConfiguredScene('merchant-citynode', params, config, token)
        },
        fail: () => {
          if (token === this._loadToken) this.setData({ state: 'error', errorText: tt('netLater') })
        },
        successStatusAbnormal: (res) => {
          if (token === this._loadToken) {
            this.setData({ state: 'error', errorText: (res && res.msg) || '商家权限没能读取' })
          }
        },
      })
    },

    requestConfiguredScene(sceneId, params, config, token) {
      // /api/club/detail 是 @RequestBody 端点:不带 JSON header 会被当 urlencoded,
      // 后端 415 兜成 code500,俱乐部管理屏永远停在错误态(与 club/detail.js:1668 同款发法)。
      app.sendRequest({
        url: config.url,
        method: config.method || 'POST',
        data: config.json ? JSON.stringify(config.data || {}) : (config.data || {}),
        header: config.json ? { 'Content-Type': 'application/json' } : undefined,
        hideLoading: true,
        silentError: true,
        success: (res) => {
          if (token !== this._loadToken) return
          if (!isOk(res)) {
            this.setData({ state: 'error', errorText: (res && res.msg) || tt('svcDown') })
            return
          }
          this.applyPayload(sceneId, payloadForScene(sceneId, res), config.formType, params)
        },
        fail: () => {
          if (token === this._loadToken) this.setData({ state: 'error', errorText: tt('netLater') })
        },
        successStatusAbnormal: () => {
          if (token === this._loadToken) this.setData({ state: 'error', errorText: tt('svcLater') })
        },
      })
    },

    loadLikes(token) {
      const pageSize = app.getPageSize ? app.getPageSize() : 20
      app.sendRequest({
        url: '/api/topic/like_list',
        method: 'POST',
        data: { pageNum: 1, pageSize },
        hideLoading: true,
        silentError: true,
        success: (res) => {
          if (token !== this._loadToken) return
          if (!isOk(res)) {
            this.setData({ state: 'error', errorText: (res && res.msg) || tt('favNoResp') })
            return
          }
          this.applyPayload('settings-likes', payloadOf(res), '', {})
        },
        fail: () => {
          if (token === this._loadToken) this.setData({ state: 'error', errorText: tt('netLater') })
        },
        successStatusAbnormal: () => {
          if (token === this._loadToken) this.setData({ state: 'error', errorText: tt('favReadFail') })
        },
      })
    },

    applyPayload(sceneId, data, formType, params) {
      const ownedClubs = sceneId === 'club-manage' && data && Array.isArray(data.owned) ? data.owned : null
      const rows = ownedClubs || rowsOf(data)
      if (rows === null || rows.some((item) => !item || typeof item !== 'object' || Array.isArray(item))) {
        this.setData({ state: 'error', errorText: tt('dataFail') })
        return
      }
      const detail = ownedClubs ? (ownedClubs[0] || {}) : (Array.isArray(data) ? {} : (data && typeof data === 'object' ? data : {}))
      const items = normalizeRows(rows)
      const form = this.initialForm(sceneId, detail, params)
      let state = 'ready'
      if (sceneId === 'club-manage' && ownedClubs && !ownedClubs.length) state = 'empty'
      else if (!items.length && !formType && !Object.keys(detail).length) state = 'empty'
      this.setData({ state, formType: formType || '', items, detail, form, emptyText: this.emptyText(sceneId) })
    },

    initialForm(sceneId, detail, params) {
      const source = detail || {}
      if (sceneId === 'settings-profile') return { nickname: source.nickname || source.name || '', email: source.email || '' }
      if (sceneId === 'merchant-decor') return { name: source.name || '', cityRole: source.cityRole || '', slogan: source.slogan || '', storyTitle: source.storyTitle || '', description: source.description || '', derivatives: source.derivatives || '', address: source.address || '', capacity: source.capacity || '', availableTime: source.availableTime || '', demand: source.demand || '' }
      if (sceneId === 'merchant-apply') return { id: source.status === 2 ? source.id || null : null, name: source.name || '', preference: source.preference || '', phone: source.phone || source.contactPhone || '', address: source.address || '', businessTime: source.businessTime || '', description: source.description || '', businessLicense: source.businessLicense || '', contactName: source.contactName || '', realName: '', idCard: '', consented: false }
      if (sceneId === 'club-apply') return { leaderName: '', phone: '', identity: '', coFounders: '', experience: '', maxEventSize: '', avgEventSize: '', canDesignRoute: 0, canDesignTask: 0, canNpc: 0, canMerchantCoop: 0, hasGuideCert: 0 }
      if (sceneId === 'club-create') return { name: source.name || '', clubType: source.clubType || '', activityPrefs: source.activityPrefs || '', city: source.city || '', keywords: source.keywords || '', style: source.style || '', description: source.description || '' }
      if (sceneId === 'settings-feedback') return { topicId: '', reason: '' }
      if (sceneId === 'merchant-citynode') return { title: '', answer: '', interactionType: '', validationMethod: '', description: '' }
      return {}
    },

    emptyText(sceneId) {
      const texts = {
        'asset-income-detail': tt('noIncome'),
        'member-withdraw-history': tt('noWithdraw'),
        'member-order-history': tt('noOrders'),
        'settings-likes': tt('noLikes'),
        'merchant-citynode': '还没有城市节点',
        'club-manage': '还没有可管理的俱乐部',
      }
      return texts[sceneId] || tt('noRecords')
    },

    reload() { this.loadScene() },

    onItemTap(event) {
      const item = this.data.items[event.currentTarget.dataset.index]
      if (!item) return
      const id = item.id
      if (this.data.sceneId === 'member-order-history' && id) this.emitOpen('member-order-detail', { id })
      else if (this.data.sceneId === 'settings-how-to-play' && id) this.emitOpen('settings-how-to-play-detail', { id })
      else if (this.data.sceneId === 'settings-likes' && id) { if (this._navigating) return; this._navigating = true; wx.navigateTo({ url: '/pages/topic/index/index?id=' + id, complete: () => { this._navigating = false } }) }
      else if (this.data.sceneId === 'merchant-citynode' && item.poiId) this.emitOpen('qr-citynode', { poiId: item.poiId, name: item.title })
    },

    topicUnlike(event) {
      const index = Number(event.currentTarget.dataset.index)
      const item = this.data.items[index]
      if (!item || !item.id) return
      modal.show({
        title: tt('tip'),
        content: tt('unlikeQ'),
        success: (modalRes) => {
          if (!modalRes.confirm) return
          app.sendRequest({
            url: '/api/topic/like',
            method: 'POST',
            data: { id: item.id, type: 0 },
            hideLoading: true,
            success: (res) => {
              if (!isOk(res)) {
                toast((res && res.msg) || tt('opFail'))
                return
              }
              // BL-190:按 id 移除，请求期间列表重载过也不会删错行
              const items = this.data.items.filter((row) => !row || row.id !== item.id)
              if (items.length !== this.data.items.length) this.setData({ items, state: items.length ? 'ready' : 'empty' })
              toast.success(tt('unliked'))
            },
            fail: () => toast(tt('netRetry')),
          })
        },
      })
    },

    openSecondary(event) {
      const action = event.currentTarget.dataset.action
      // 2026-08-11 用户裁决:收益明细是页面不是弹层,这一支不再走场景栈
      if (action === 'income') wx.navigateTo({ url: '/subpackageA/pages/assetcenter/income-detail/income-detail' })
      else if (action === 'club-edit') this.emitOpen('club-edit', { id: this.data.detail.id || this.data.form.clubId })
      else if (action === 'group-code') this.emitOpen('qr-group-code', { topicId: this.data.detail.topicId, name: this.data.detail.name || tt('thisSession') })
    },

    emitOpen(id, params) { this.triggerEvent('open', { id, params: params || {} }) },
    close() { this.triggerEvent('close') },
    onNestedBack() { this.triggerEvent('back') },
    onNestedSaved() { this._emitDirty(false) },
    onNestedDissolved() {
      this._emitDirty(false)
      this.triggerEvent('back')
    },
    // 解散确认框里的「改为转让主理人」:治理页早有转让链路(scene-club-edit onDissolveAlt 注释),
    // 之前事件发到这一层没人接,alt 按下去只关框=假装给了出路却没出路。
    onNestedTransferOwner() {
      const clubId = this.data.params && (this.data.params.id || this.data.params.clubId)
      if (!clubId) return
      if (this._navigating) return; this._navigating = true; wx.navigateTo({ url: '/pages/club/governance/index?clubId=' + clubId, complete: () => { this._navigating = false } })
    },
    onNestedDirtyChange(event) {
      this._emitDirty(event.detail && event.detail.dirty)
    },

    // ===== RUN-52 发布者实名(club-apply / merchant-apply 两张场景表单) =====
    loadIdentityStatus() {
      const token = this._loadToken || 0
      publisherIdentity.loadIdentityStatus((registered) => {
        if (token !== this._loadToken) return
        this.setData({ identityRegistered: !!registered })
      })
    },

    // 单独同意勾选(个保法 §29):它只管实名,和提现那张勾共用 form.consented 字段名,
    // 但两张表单从不同时出现(sceneId 互斥),不会互相踩。
    onIdentityConsent(event) {
      const checked = !!(event.detail && event.detail.checked)
      this.setData({ 'form.consented': checked, submitted: false, submitError: '' })
      this._emitDirty(true)
    },

    submitIdentityFirst(sceneId, form) {
      const identityForm = {
        realName: form.realName,
        idCard: form.idCard,
        consented: form.consented,
        source: publisherIdentity.SOURCE_MERCHANT_APPLY,
      }
      const verdict = publisherIdentity.checkIdentityForm(identityForm)
      if (!verdict.ok) {
        this.setData({ submitError: verdict.message })
        return
      }
      this.setData({ submitting: true, submitError: '' })
      publisherIdentity.registerIdentity(identityForm, (result) => {
        if (!result.ok) {
          this.setData({ submitting: false, submitError: result.message })
          return
        }
        // 登记成功后重走一次 submitForm:第二遍 identityRegistered 已为真,直接落业务单
        this.setData({ identityRegistered: true, submitting: false }, () => this.submitForm())
      })
    },

    onFieldInput(event) {
      const field = event.currentTarget.dataset.field
      const form = Object.assign({}, this.data.form, { [field]: event.detail.value })
      this.setData({ form, submitted: false, submitError: '' })
      this._emitDirty(true)
    },

    submitForm() {
      if (this.data.submitting) return
      const sceneId = this.data.sceneId
      const form = this.data.form || {}
      if (sceneId === 'merchant-citynode' && !this.data.merchantAccess.canManageProjects) {
        toast('当前身份不能管理节点')
        return
      }
      // 商家入驻先登记实名再发业务单；主理人能力档案没有票费，直接提交。
      if (sceneId === 'merchant-apply' && !this.data.identityRegistered) {
        this.submitIdentityFirst(sceneId, form)
        return
      }
      const requests = {
        'settings-profile': { url: '/api/user/update', data: cleanForm({ nickname: form.nickname, email: form.email }), json: true },
        'settings-feedback': { url: '/api/coop/complaint/report', data: cleanForm({ topicId: form.topicId, reason: form.reason }), json: true },
        'merchant-decor': { url: '/api/merchant/update', data: cleanForm({ name: form.name, description: form.description, address: form.address }), json: true },
        // withoutIdentity:姓名/身份证号/那张勾只属于 /api/publisher/identity,不能混进这两个业务单
        'merchant-apply': { url: '/api/merchant/merchant_registration', data: Object.assign({ id: null }, cleanForm(withoutIdentity(form))), json: true },
        'club-apply': { url: '/api/club/become-leader', data: cleanForm(withoutIdentity(form)), json: true },
        'club-create': { url: '/api/club/create', data: cleanForm(form), json: true },
        'merchant-citynode': { url: '/api/merchant/city-node/template/submit', data: cleanForm(form), json: true },
      }
      const request = requests[sceneId]
      if (!request) {
        this.setData({ submitError: tt('cantSubmitBack') })
        return
      }
      const token = (this._submitToken || 0) + 1
      this._submitToken = token
      this.setData({ submitting: true, submitError: '' })
      const submitHandlers = {
        success: (res) => {
          if (token !== this._submitToken || sceneId !== this.data.sceneId) return
          if (isOk(res)) {
            this.setData({ submitting: false, submitted: true, submitError: '' })
            this._emitDirty(false)
            toast.success(tt('submitted'))
          } else {
            this.setData({ submitting: false, submitError: (res && res.msg) || tt('submitFail') })
          }
        },
        fail: (error) => {
          if (token === this._submitToken && sceneId === this.data.sceneId) {
            this.setData({
              submitting: false,
              submitError: error && error.errMsg
                ? tt('netKept')
                : tt('cantSubmit'),
            })
          }
        },
        successStatusAbnormal: () => {
          if (token === this._submitToken && sceneId === this.data.sceneId) this.setData({ submitting: false, submitError: tt('submitFail') })
        },
      }
      app.sendRequest({
        url: request.url,
        method: 'POST',
        data: request.json ? JSON.stringify(request.data) : request.data,
        header: request.json ? { 'Content-Type': 'application/json' } : undefined,
        hideLoading: true,
        autoErrorToast: false,
        success: submitHandlers.success,
        fail: submitHandlers.fail,
        successStatusAbnormal: submitHandlers.successStatusAbnormal,
      })
    },

  },
})


function payloadForScene(sceneId, res) {
  if (sceneId === 'merchant-apply') {
    const resolved = merchantIdentityPolicy.resolveApplicationResponse(res)
    if (!resolved) return null
    return resolved.kind === 'none' ? { applicationState: 'NONE' } : resolved.data
  }
  return payloadOf(res)
}
