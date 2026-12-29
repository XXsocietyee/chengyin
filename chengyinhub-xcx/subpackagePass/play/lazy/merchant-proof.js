'use strict'

function methods({ app, request, roundedMeters, getPlayReceiptState, cyModal }) {
  function requestPhoto(data) {
    return request('/api/play/photo', data)
  }

  /** /arrive 被拒的原因 → 本页提示与主按钮(「重新定位」/「扫码解锁」) */
  function arriveRefusal(response) {
    const code = String((response && response.errorCode) || '')
    const data = (response && response.data) || {}
    if (code === 'ARRIVE_TOO_FAR') {
      const meters = roundedMeters(data.distanceMeters != null ? data.distanceMeters : response.distanceMeters)
      return { feedback: meters ? '离这里还有约 ' + meters + ' 米' : '还没到店', retry: 'locate' }
    }
    if (code === 'ARRIVE_ACCURACY_LOW') return { feedback: '定位不准，再试一次', retry: 'locate' }
    if (code === 'ARRIVE_LOCATION_MISSING') return { feedback: '没有取到定位', retry: 'locate' }
    if (code === 'VISIT_SCAN_REQUIRED') return { feedback: '这里需要扫码', retry: 'scan' }
    return null
  }

  const api = {
    async submitGame() {
      if (!this._isIntentOwnerCurrent()) return
      const node = this.data.node
      const game = this.data.game
      if (!node || game.submitting || game.done) return
      const vm = Number(node.validationMethod || node.vm)  // L02-131: normNode 只留 vm
      const answer = vm === 3 ? game.choice : String(game.answer || '').trim()
      if (!answer) { this.setData({ 'game.errText': vm === 3 ? '先选一个选项' : '先写下答案' }); return }
      this.setData({ 'game.submitting': true, 'game.errText': '', 'game.receipt': 'submitting' })
      const res = await this._sendBasicIntent('answer', '/api/play/answer', { nodeId: node.nodeId, answer })
      if (!this._isIntentOwnerCurrent() || res.obsolete) return
      // 响应丢了 ⇒ 结果未知。后端 advanceProgress 按 rows>0 算 firstTime,重发不会重复发奖,
      // 但「重发写请求去试」本身就是不该做的事 —— 改成读 /nodes 的 gameDone 位。
      if (res.netFail || res.httpFail || Number(res.code) === 520) return this._resolveGameUnknown()
      if (res.intentTerminal) this._prev._resolveRouteAction('answer', node.nodeId)
      else this._prev._handleRouteConflict(res, 'answer', node.nodeId)
      if (!(res.code === 200 || res.code === '200')) {
        this.setData({
          'game.submitting': false, 'game.receipt': 'failed',
          'game.errText': res.msg || '再想想，答案就在店里'
        })
        return
      }
      this._settleGameDone(res.data, res.msg)
    },

    /** 首次完成才显示奖励;重复提交后端返回 firstTime=false 且 xp=0,不许再飞一次「+N 探索值」。 */
    _settleGameDone(data, msg) {
      const payload = data || {}
      const firstTime = payload.firstTime !== false
      const xp = (firstTime && (payload.xp || payload.score)) || 0
      this.setData({
        game: Object.assign({}, this.data.game, {
          submitting: false, done: true, receipt: 'confirmed', errText: '',
          resultText: (msg || (firstTime ? '答对了！' : '该节点已完成'))
            + (xp ? '  +' + xp + ' 探索值' : ''),
          // 不设 reveal:后端对 ③ 一律剥 answerReveal(与 questionAnswer 同档机密),
          // 揭示位在本页已随之删除 —— 留一个恒空的字段会让下一个人以为还有一条能出内容的路。
        }),
      })
    },

    /** 答题 unknown 的权威回读:/api/play/nodes 的 gameDone 位是服务端自己产生的事实。 */
    async _resolveGameUnknown() {
      this.setData({
        'game.submitting': true, 'game.receipt': 'unknown',
        'game.errText': getPlayReceiptState('unknown').label
      })
      if (!this._isIntentOwnerCurrent()) return
      const receipt = await this._prev._readBasicRouteIntent('answer', this.data.node.nodeId)
      if (!this._isIntentOwnerCurrent()) return
      if (!receipt.intentTerminal) {
        this.setData({ 'game.errText': '还是没确认上，网络恢复后点这里再试 · 期间请勿重复提交' })
        return
      }
      this._prev._resolveRouteAction('answer', this.data.node.nodeId)
      if (Number(receipt.code) === 200) {
        // 已经记上了,但这次读不回本次奖励明细 —— 只报状态,不编造 xp。
        this._settleGameDone({ firstTime: false }, '这道题已经记下了')
        return
      }
      this.setData({
        'game.submitting': false, 'game.receipt': 'failed',
        'game.errText': receipt.msg || getPlayReceiptState('failed').readerLabel
      })
    },

    retryGameReadback() {
      if (this.data.game.receipt !== 'unknown') return
      this._resolveGameUnknown()
    },

    /** 「我已到店」:先说明用途,再前台取一次定位交给服务端判 */
    arriveHere() {
      if (this.data.busy) return
      if (this.data.arriveRetry === 'scan') { this.scanArrival(); return }
      if (this._arrivePurposeShown) { this._locateAndArrive(); return }
      cyModal.show({ title: '用一次位置确认你到店了', content: '', confirmText: '确认位置', cancelText: '取消',
        success: (r) => { if (r && r.confirm) { this._arrivePurposeShown = true; this._locateAndArrive() } } })
    },
    _locateAndArrive() {
      if (this.data.busy) return
      this.setData({ busy: true, feedback: '' })
      wx.getLocation({ type: 'gcj02', isHighAccuracy: true,
        success: (loc) => {
          this.setData({ busy: false })
          const node = this.data.node || {}
          /* F08「我已到店」:带一次前台定位走 /api/play/arrive,到没到由服务端按 300 米判 */
          this._submitProof('arrive', Object.assign({}, this._session, { nodeId: node.nodeId, longitude: loc.longitude,
            latitude: loc.latitude, accuracy: typeof loc.accuracy === 'number' ? loc.accuracy : undefined }), '已到店',
          { autoPopup: !!(node.hasGame || node.hasAdvanced || this.data.perkOnly) })
        },
        fail: (err) => {
          const denied = /auth|deny|denied|authorize|permission/i.test((err && err.errMsg) || '')
          this.setData({ busy: false, feedback: denied ? '定位没有开启，可在「更多」里扫码到店' : '没有取到定位，请重试' })
        } })
    },

    scanArrival() {
      if (this.data.busy) return
      wx.scanCode({
        onlyFromCamera: true, scanType: ['qrCode'],
        success: (scan) => {
          if (!scan.result) { this.setData({ feedback: '没有识别到门店码' }); return }
          this._submitProof('checkin', Object.assign({}, this._session, { code: scan.result }), '已记录到店', { autoPopup: true })
        },
        fail: (error) => {
          if (!/cancel/i.test((error && error.errMsg) || '')) this.setData({ feedback: '扫码失败，请对准门店二维码重试' })
        },
      })
    },

    uploadProof() {
      if (this.data.busy) return
      app.chooseImage((urls) => {
        if (!urls || !urls.length) { this.setData({ feedback: '没有选中照片' }); return }
        this._submitProof(requestPhoto, Object.assign({}, this._session, {
          nodeId: this.data.node.nodeId, picUrl: urls[0],
        }), '到店照片已记录，可以向店员出示核销码')
      }, 1)
    },

    async _submitProof(sendProof, payload, successMessage, opts) {
      // checkin / arrive 是基础路线写:走游玩页的意图身份(可回读原命令回执,不重发);photo 照旧传发送函数
      // L02-130:基础写直接传 'checkin' / 'arrive',不再拿两个从不被调用的包装函数当身份标记
      const kind = sendProof === 'checkin' || sendProof === 'arrive' ? sendProof : ''
      const basic = !!kind
      if (basic && !this._isIntentOwnerCurrent()) return
      this.setData({ busy: true, feedback: '', degradedMessage: '', receipt: 'submitting' })
      if (basic) { this._proofBasicIntent = true; this._proofBasicKind = kind }
      const response = basic ? await this._sendBasicIntent(kind, kind === 'arrive' ? '/api/play/arrive' : '/api/play/checkin', Object.assign({}, payload, { nodeId: this.data.node.nodeId })) : await sendProof(payload)
      if (basic && (!this._isIntentOwnerCurrent() || response.obsolete)) return
      if (basic && response.intentTerminal) this._prev._resolveRouteAction(kind, this.data.node.nodeId)
      else if (basic) this._prev._handleRouteConflict(response, kind, this.data.node.nodeId)
      if (!(response.code === 200 || response.code === '200')) {
        // netFail = 请求没拿到响应,服务端可能已经写进去了。原来这里 busy:false 就放行了,
        // 一句「请勿重复核销」拦不住手 —— 改成锁着不放,只能由 /api/play/nodes 权威回读解锁。
        // 证明没送达(intentNotExecuted)才可再点;其余网络/网关失败一律只回读
        if (basic && response.intentNotExecuted && !response.intentTerminal) {
          this._prev._resolveRouteAction(kind, this.data.node.nodeId)
          this.setData({ busy: false, receipt: 'failed', feedback: '网络异常，请重试' })
          return
        }
        if (response.netFail || response.httpFail || Number(response.code) === 520) return this._resolveProofUnknown(opts)
        const refusal = kind === 'arrive' ? arriveRefusal(response) : null
        this.setData({
          busy: false, receipt: 'failed', degradedMessage: '',
          arriveRetry: refusal ? refusal.retry : this.data.arriveRetry,
          feedback: (refusal && refusal.feedback) || response.msg || '现场记录失败，请稍后重试',
        })
        return
      }
      const node = Object.assign({}, this.data.node, response.data || {})
      this.setData({ node, busy: false, receipt: 'confirmed', feedback: successMessage, arriveRetry: '' }, () => {
        // 扫码进店成功 → 弹体验层(游戏/任务卡),checkin 回包已带题面
        if (opts && opts.autoPopup) this._maybeAutoPopup()
      })
      this._writeBack(node)
    },

    /** unknown 只能由服务端自己产生的事实解除:重新拉 /api/play/nodes,看这个节点到底动没动。 */
    async _resolveProofUnknown(opts) {
      // 记住首次进 unknown 时的 opts:retryProofReadback 是同一次动作的续跑,
      // 不带上它,回读成功后 autoPopup 就再也不会触发。
      if (opts) this._proofUnknownOpts = opts
      const unknown = getPlayReceiptState('unknown')
      this.setData({ busy: true, receipt: 'unknown', feedback: '', degradedMessage: unknown.label })
      if (this._proofBasicIntent) {
        if (!this._isIntentOwnerCurrent()) return
        const kind = this._proofBasicKind || 'checkin'
        const receipt = await this._prev._readBasicRouteIntent(kind, this.data.node.nodeId)
        if (!this._isIntentOwnerCurrent()) return
        if (!receipt.intentTerminal) { this.setData({ degradedMessage: '原到店命令结果待确认，请稍后查询' }); return }
        this._prev._resolveRouteAction(kind, this.data.node.nodeId)
        this._proofBasicIntent = false
        const landed = Number(receipt.code) === 200
        const node = landed ? Object.assign({}, this.data.node, receipt.data || {}) : this.data.node
        this.setData({ node, busy: false, receipt: landed ? 'confirmed' : 'failed', degradedMessage: '', feedback: receipt.msg || '' })
        if (landed) { this._writeBack(node); if (this._proofUnknownOpts && this._proofUnknownOpts.autoPopup) this._maybeAutoPopup() }
        return
      }
      const before = this.data.node || {}
      const fresh = await this._readbackNode()
      if (!fresh) {
        this.setData({ degradedMessage: '还是没确认上，网络恢复后点这里再试 · 期间请勿重复核销' })
        return
      }
      const landed = (!!fresh.done && !before.done)
        || (!!fresh.arrived && !before.arrived)
        || (!!fresh.selfReported && !before.selfReported)
      this.setData({
        node: fresh, busy: false,
        receipt: landed ? 'confirmed' : 'failed',
        degradedMessage: '',
        feedback: landed ? '刚才那一步已经记下了' : getPlayReceiptState('failed').readerLabel,
      }, () => {
        const carried = this._proofUnknownOpts
        if (landed) this._proofUnknownOpts = null
        if (landed && carried && carried.autoPopup) this._maybeAutoPopup()
      })
      this._writeBack(fresh)
    },

    /** 重新点一次 unknown 提示条时走这里 —— 只重读，永不重写。 */
    retryProofReadback() {
      if (this.data.receipt !== 'unknown') return
      this._resolveProofUnknown(this._proofUnknownOpts)
    },

    _isIntentOwnerCurrent() {
      return !!this._prev && typeof this._prev._isPlayAccountCurrent === 'function' && this._prev._isPlayAccountCurrent()
        && typeof this._prev._sendBasicRouteIntent === 'function'
    },

    _sendBasicIntent(kind, url, input) {
      if (!this._isIntentOwnerCurrent()) return Promise.resolve({ obsolete: true })
      try {
        const body = this._prev._routeWritePayload(kind, input.nodeId, input)
        return this._prev._sendBasicRouteIntent(url, body)
      } catch (error) { return Promise.resolve({ code: 520, httpFail: true, msg: error.message }) }
    },
  }
  return api
}
module.exports = { methods }
