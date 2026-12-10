// 发票抬头（X5 拆页之一，照抄「参与人信息」列表 pages/address）。
// 上次保存结果未知时只按原请求号查询，确认前不能新增或修改（W8 同一份本机待办）。
const cyToast = require('../../utils/toast.js');
const modal = require('../../utils/modal.js');
const { INVOICE_METHODS, baseData, invoice, titleLine, go } = require('../invoice/base.js');
const i18n = require('../../utils/i18n');
require('../i18n/memberInvoice');
const tt = (k, p) => i18n.t('memberInvoice', k, p);

Page({
  ...INVOICE_METHODS,
  data: Object.assign(baseData(), { titles: [], loaded: false, titlePending: false, titleRequestId: '', deleting: '' }),
  invoiceReset() {
    return { titles: [], loaded: false, titlePending: false, titleRequestId: '', deleting: '' };
  },
  invoiceLoad() {
    try {
      const pending = this._workflow.pendingRequest(this.key('title-save'));
      this.setData({ titlePending: !!pending, titleRequestId: pending && pending.requestId || '' });
    } catch (error) {
      this.setData({ titlePending: true });
    }
    this.loadTitles();
  },
  loadTitles() {
    this.setData({ error: '' });
    this.read('titles', {}, data => this.rows(data, invoice.title), titles => {
      this.setData({ titles: titles.map(row => Object.assign({}, row, { line: titleLine(row) })), loaded: true });
    }, 'loading');
  },
  queryTitleSave() {
    if (!this.ready() || this.data.writing || !this.data.titlePending || !this.data.titleRequestId) return;
    const requestId = this.data.titleRequestId;
    this.read('titles/request', { requestId }, value => invoice.titleSaveReceipt(value, requestId), row => {
      if (!this._workflow.confirmRequest(this.key('title-save'), row.requestId)) throw Error('本机原保存待办仍未清除');
      this.setData({ titlePending: false, titleRequestId: '' });
      this.loadTitles();
    }, '', res => {
      if (res && res.errorCode === 'INVOICE_NOT_FOUND') { cyToast(tt('notFoundSave')); return true; }
      return false;
    });
  },
  edit(e) {
    if (!this.ready() || this.data.writing || this.data.titlePending) return;
    const id = invoice.exactId(e && e.currentTarget.dataset.id);
    if (id) go('edit', 'id=' + id); else wx.navigateTo({ url: '/subpackageMember/invoice-title-edit/index' });
  },
  remove(e) {
    if (!this.ready() || this.data.writing) return;
    const id = invoice.exactId(e.currentTarget.dataset.id), epoch = this._epoch;
    if (!this.data.titles.some(row => row.id === id)) return;
    modal.show({ title: tt('delTitle'), content: tt('delContent'), confirmText: tt('del'), danger: true,
      success: result => {
        if (!result.confirm || !this.current(epoch)) return;
        this.setData({ deleting: id });
        this.mutate('titles/delete', { id }, 'title-delete:' + id, value => {
          if (value != null) throw Error('删除结果无法确认'); return null;
        }, result => {
          this.setData({ deleting: '' });
          if (result.status === 'success') { this.loadTitles(); return; }
          if (result.status === 'unknown') cyToast(tt('delUnknown'));
          else cyToast(result.response && result.response.msg, { fallback: tt('delFail') });
        });
      } });
  },
});
