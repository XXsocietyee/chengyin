const { attach } = require('../../../../../utils/i18n.js');
const I18N_NS = require('../../../i18n/play.js');
const app = getApp();
const { LEVEL_LABELS, levelTabs, buildRatingBody, receiptText } = require('./safety-rating.js');

// BL-89:到访安全感受评价半屏。merchantId 是商家会员 ID(节点下发的 merchantId),
// 提交前经 /api/merchant/public-home {memberId} 换成 mms_merchant.id(后端 MerchantSafetyRatingRequest.merchantId)。
Component({
  lifetimes: {
    attached() {
      this._i18nOff = attach(this, I18N_NS);
    },
    detached() {
      if (this._i18nOff) this._i18nOff();
    },
  },
  properties: {
    show: { type: Boolean, value: false },
    merchantMemberId: { type: String, value: '' },
  },
  data: {
    stage: 'form',
    state: 'idle',
    error: '',
    levelTabs: [],
    level: '',
    reason: '',
    canSubmit: false,
    submitting: false,
    submitError: '',
    receiptText: '',
  },
  observers: {
    show(value) { if (value) this.open(); },
  },
  methods: {
    open() {
      this._epoch = (this._epoch || 0) + 1;
      this._requestId = '';
      this._merchantId = null;
      this.setData({ stage: 'form', level: '', reason: '', canSubmit: false, submitting: false, submitError: '', receiptText: '' });
      this.load();
    },

    load() {
      const epoch = this._epoch;
      // L02-133:评价选项是静态的 —— 本实例读成功过一次就不再每次打开都重读
      if (this._tabs && this._tabs.length) { this.setData({ state: 'ready', error: '', levelTabs: this._tabs }); return; }
      this.setData({ state: 'loading', error: '' });
      app.sendRequest({
        hideLoading: true,
        silentError: true,
        url: '/api/community-trust/safety/taxonomy',
        method: 'GET',
        success: (res) => {
          if (epoch !== this._epoch) return;
          const ok = res && (res.code === 200 || res.code === '200');
          const tabs = ok ? levelTabs(res.data) : [];
          if (!tabs.length) {
            this.setData({ state: 'error', error: ok ? '评价选项暂时不可用' : app.getRequestErrorMessage(res, '评价选项暂时不可用') });
            return;
          }
          this._tabs = tabs;
          this.setData({ state: 'ready', levelTabs: tabs });
        },
        fail: (res) => {
          if (epoch !== this._epoch) return;
          this.setData({ state: 'error', error: app.getRequestErrorMessage(res, '网络异常，评价选项没有加载') });
        },
      });
    },

    onLevel(e) {
      const level = String((e.detail && e.detail.key) || '');
      if (!LEVEL_LABELS[level]) return;
      this._requestId = '';
      this.setData({ level, submitError: '', canSubmit: this._canSubmit(level, this.data.reason) });
    },

    onReason(e) {
      this._requestId = '';
      // L02-133:一次 setData 带上能否提交,不再每个字两次过桥
      const reason = String((e.detail && e.detail.value) || '');
      this.setData({ reason, submitError: '', canSubmit: this._canSubmit(this.data.level, reason) });
    },

    _canSubmit(level, reasonText) {
      const reason = String(reasonText || '').trim();
      return !!LEVEL_LABELS[level] && reason.length > 0 && reason.length <= 1000 && !this.data.submitting;
    },
    refreshCanSubmit() {
      this.setData({ canSubmit: this._canSubmit(this.data.level, this.data.reason) });
    },

    submit() {
      if (!this.data.canSubmit || this.data.submitting) return;
      const epoch = this._epoch;
      this.setData({ submitting: true, canSubmit: false, submitError: '' });
      const fail = (message) => {
        if (epoch !== this._epoch) return;
        this.setData({ submitting: false, submitError: message }, () => this.refreshCanSubmit());
      };
      this.resolveMerchantId((merchantId, message) => {
        if (epoch !== this._epoch) return;
        if (!merchantId) { fail(message); return; }
        // 同一次填写的重试复用同一个幂等键;改了档位或原因后端会按 payloadHash 判冲突。
        if (!this._requestId) this._requestId = 'safety-' + merchantId + '-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 0xFFFFFF).toString(36);
        const body = buildRatingBody(merchantId, this.data.level, this.data.reason, this._requestId);
        app.sendRequest({
          hideLoading: true,
          silentError: true,
          url: '/api/community-trust/safety/ratings',
          method: 'POST',
          data: JSON.stringify(body),
          header: { 'Content-Type': 'application/json' },
          success: (res) => {
            if (epoch !== this._epoch) return;
            const ok = res && (res.code === 200 || res.code === '200') && res.data && res.data.ratingId;
            if (!ok) { fail(app.getRequestErrorMessage(res, '评价没有提交成功，请稍后重试')); return; }
            this.setData({ submitting: false, stage: 'done', receiptText: receiptText(res.data) });
          },
          fail: (res) => fail(app.getRequestErrorMessage(res, '网络异常，评价没有提交成功')),
        });
      });
    },

    resolveMerchantId(done) {
      if (this._merchantId) { done(this._merchantId); return; }
      const memberId = Number(this.data.merchantMemberId);
      if (!Number.isSafeInteger(memberId) || memberId <= 0) { done(null, '没有找到这家商家'); return; }
      app.sendRequest({
        hideLoading: true,
        silentError: true,
        url: '/api/merchant/public-home',
        method: 'POST',
        data: JSON.stringify({ memberId }),
        header: { 'Content-Type': 'application/json' },
        success: (res) => {
          const ok = res && (res.code === 200 || res.code === '200');
          const id = ok && res.data ? Number(res.data.id) : NaN;
          if (Number.isSafeInteger(id) && id > 0) { this._merchantId = id; done(id); return; }
          done(null, ok ? '没有找到这家商家' : app.getRequestErrorMessage(res, '商家信息没有加载'));
        },
        fail: (res) => done(null, app.getRequestErrorMessage(res, '网络异常，商家信息没有加载')),
      });
    },

    onClose() {
      if (this.data.submitting) return;
      this._epoch = (this._epoch || 0) + 1;
      this.triggerEvent('close');
    },
  },
});
