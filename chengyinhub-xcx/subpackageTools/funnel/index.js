const app = getApp();
const f = require('../lib/fmt');
// 作者节点漏斗(契约 L16 §5):只有路线作者本人能看,非作者原样显示服务端的「无权查看」
Page({
  data: { d: null, err: '', busy: false },
  onLoad(o) { this._id = String((o && o.topicId) || ''); },
  onShow() { const who = app.getUserID(); if (who && who !== this._who) { this._who = who; this.load(); } },
  load() {
    if (!/^\d+$/.test(this._id)) { this.setData({ err: '缺少路线编号' }); return; }
    this.setData({ busy: true, err: '' });
    f.req(app, '/api/author/topic/' + this._id + '/funnel')
      .then(d => this.setData({ d: f.funnel(d) }), e => this.setData({ err: (e && e.msg) || '网络不太好，请重试' }))
      .then(() => this.setData({ busy: false }));
  }
});
