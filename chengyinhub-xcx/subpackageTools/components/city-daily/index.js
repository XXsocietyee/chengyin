const app = getApp();
const f = require('../../lib/fmt');
const fail = e => (e && e.msg) || '网络不太好，请重试';
// 城市日课:今日城谜 + 无剧透格 + 每周连签 + 节日日历(契约 L16 §1 §3 §4)。不开新页,嵌在探索目标页顶部;城市沿用首页记下的城市
Component({
  options: { styleIsolation: 'apply-shared' },
  data: { q: null, opts: [], grid: null, s: null, fest: null, err: '', busy: false, off: false },
  lifetimes: {
    attached() { this.refresh(); },
    detached() { this._turn = null; this._who = undefined; }
  },
  pageLifetimes: { show() { this.refresh(); } },
  methods: {
    refresh() {
      const who = app.getUserID();
      if (who === this._who) return;
      this._who = who;
      this._turn = null;
      this.setData({ q: null, opts: [], grid: null, s: null, fest: null, err: '', busy: false, off: false });
      if (who) this.load();
    },
    load() {
      const who = this._who;
      const current = this._turn = () => this._turn === current && who === app.getUserID();
      const city = String(wx.getStorageSync('home_city_last') || '').replace(/市$/, ''), c = city ? { city } : {};
      this.setData({ busy: true, err: '', grid: null });
      Promise.all([f.req(app, '/api/retention/daily-question', c), f.req(app, '/api/retention/streak').catch(() => null), f.req(app, '/api/festival/calendar', c).catch(() => null)])
        .then(([q, s, fe]) => { if (!current()) return; if (q && q.city === '*') q.city = city;   // 服务端 "*" = 各城通用题:显示首页记下的城市,没有就不写城市(不露出星号)
          this.setData({ q, opts: f.options(q, q && q.answered && q.result), s: f.streak(s), fest: f.festival(fe) }); if (q && q.answered) this.grid(); })
        .catch(e => { if (!current()) return; if (e && e.code == 404) this.setData({ off: true }); else this.setData({ err: fail(e) }); })   // 后端还没有这个接口(回退到旧 jar):整块不出,不是玩家能重试好的
        .then(() => current() && this.setData({ busy: false }));
    },
    pick(e) {
      const q = this.data.q, optionId = e.currentTarget.dataset.id;
      const current = this._turn;
      if (!current || !current() || this.data.busy || !q || q.answered) return;
      this.setData({ busy: true, err: '' });
      f.req(app, '/api/retention/daily-question/answer', q.city ? JSON.stringify({ date: q.date, optionId, city: q.city }) : JSON.stringify({ date: q.date, optionId }), 'POST')
        .then(r => { if (!current()) return; r.optionId = r.optionId || optionId; this.setData({ 'q.answered': true, 'q.result': r, opts: f.options(q, r), grid: r.grid || null }); if (!r.grid) this.grid(); })
        .catch(e => current() && this.setData({ err: fail(e) }))
        .then(() => current() && this.setData({ busy: false }));
    },
    grid() { const current = this._turn; f.req(app, '/api/retention/daily-question/grid').then(grid => current() && this.setData({ grid }), () => {}); },
    copy() { wx.setClipboardData({ data: this.data.grid.text }); },
    go() { wx.navigateTo({ url: '/pages/topic/index/index?id=' + this.data.q.result.teaseTopicId }); }
  }
});
