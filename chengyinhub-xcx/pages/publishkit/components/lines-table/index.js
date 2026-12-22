// 台词表(L13 反应式台词 #17,作者端):主题详情里一行,点开半屏看规则、导入 / 导出 CSV。
// CSV 解析、表格行、检查都在服务端 /api/topic/reactive/table(与发布门同一套检查);这里只显示。
// 「完成」把规则经 change 事件交回页面,写进 journeyStory.reactive 随主题保存。
const app = getApp()

function reactiveOf(story) {
  try { const r = JSON.parse(story || '{}').reactive; return r && Array.isArray(r.rules) ? r : null } catch (e) { return null }
}

Component({
  options: { styleIsolation: 'apply-shared' },
  properties: { story: { type: String, value: '' }, readOnly: { type: Boolean, value: false } },
  data: { open: false, total: 0, rows: [], issues: [], errors: 0, notice: '', busy: false },
  observers: {
    story(story) { if (!this.data.open) { const r = reactiveOf(story); this.setData({ total: r ? r.rules.length : 0 }) } },
  },
  methods: {
    _load(form) {
      this.setData({ busy: true, notice: '' })
      app.sendRequest({ url: '/api/topic/reactive/table', method: 'POST', data: form, hideLoading: true, autoErrorToast: false,
        success: (res) => {
          const d = res && res.code == 200 && res.data
          if (!d) return this.setData({ busy: false, notice: (res && res.msg) || '没有读取成功' })
          this._data = d
          this.setData({ busy: false, rows: d.rows, issues: d.issues, errors: d.errors, total: d.rows.length, notice: d.shapeError || '' })
        },
        fail: () => this.setData({ busy: false, notice: '网络没连上' }) })
    },
    onOpen() {
      this._data = null
      this.setData({ open: true, rows: [], issues: [] })
      const r = reactiveOf(this.properties.story)
      this._load(r ? { reactive: JSON.stringify(r) } : {})
    },
    onClose() { this.setData({ open: false }) },
    onDone() {
      const d = this._data
      if (!this.properties.readOnly && d && !d.shapeError) this.triggerEvent('change', { reactive: d.reactive })
      if (!d || !d.shapeError || this.properties.readOnly) this.onClose()
    },
    onImport() {
      if (this.properties.readOnly) return
      wx.chooseMessageFile({ count: 1, type: 'file', extension: ['csv', 'txt'], success: (res) => {
        const f = res.tempFiles && res.tempFiles[0]
        if (f) wx.getFileSystemManager().readFile({ filePath: f.path, encoding: 'utf8', success: (r) => this._load({ csv: r.data }) })
      } })
    },
    onPaste() { if (!this.properties.readOnly) wx.getClipboardData({ success: (res) => this._load({ csv: res.data }) }) },
    onExport() {
      const csv = this._data && this._data.csv
      if (!csv) return
      wx.setClipboardData({ data: csv })
      if (typeof wx.shareFileMessage !== 'function') return
      const filePath = wx.env.USER_DATA_PATH + '/lines.csv'
      wx.getFileSystemManager().writeFile({ filePath, data: csv, encoding: 'utf8', success: () => wx.shareFileMessage({ filePath, fileName: '台词表.csv' }) })
    },
  },
})
