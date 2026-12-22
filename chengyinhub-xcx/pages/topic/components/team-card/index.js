'use strict'
// 主题详情的队伍卡(队伍页一期):已登录 + 城市路线 + 本主题有状态 0/1/2 的本人队伍才出现;默认收起,点一下原地展开。
// 进页只读 /api/team/my(不为头像多发请求);第一次展开才读 /api/team/info,之后展开 / 收起不再请求。
// 换主题 / 卡片卸载后迟到的回包按 epoch 丢弃,不覆盖新主题的卡。
const M = require('./model.js')
const { readReducedMotion } = require('../../../../utils/motion-preference.js')

Component({
  properties: {
    topicId: { type: String, value: '' },
    // 页面按 productType == 1(城市路线)给;登录态组件自己读
    route: { type: Boolean, value: false },
  },
  data: { card: null, open: false, shown: false, reduced: false, state: '', members: [], countText: '' },
  observers: {
    'topicId, route'() { this._load() },
  },
  lifetimes: {
    detached() { this._epoch = (this._epoch || 0) + 1; clearTimeout(this._fold) },
  },
  // 从队伍页回来(退出 / 解散 / 有人加入)要重读 /my:第一次 show 跳过(attached 时 observer 已读过);
  // 同一支队伍还在就保持展开,名单下次展开再读;队伍没了就不出卡
  pageLifetimes: {
    show() {
      if (!this._shownOnce) { this._shownOnce = true; return }
      this._refresh()
    },
  },
  methods: {
    _load() {
      const epoch = this._epoch = (this._epoch || 0) + 1
      this._infoDone = false
      clearTimeout(this._fold)
      this.setData({ card: null, open: false, shown: false, state: '', members: [], countText: '' })
      const app = getApp()
      const topicId = M.idOf(this.data.topicId)
      if (!this.data.route || !topicId || !(typeof app.getUserID === 'function' && app.getUserID())) return
      app.sendRequest({
        url: '/api/team/my', method: 'POST', hideLoading: true, autoErrorToast: false,
        success: (res) => {
          if (epoch !== this._epoch || topicId !== M.idOf(this.data.topicId)) return
          const rows = res && (res.code == 200 || res.code == '200') && Array.isArray(res.data) ? res.data : []
          const team = M.pickTeam(rows, topicId)
          // 没有队伍(或读不到)不出卡,下面原有的「组队」块照旧
          if (team) this.setData({ card: M.cardView(team) })
        },
      })
    },
    _refresh() {
      const app = getApp()
      const topicId = M.idOf(this.data.topicId)
      if (!this.data.route || !topicId || !(typeof app.getUserID === 'function' && app.getUserID())) { this._load(); return }
      const epoch = this._epoch = (this._epoch || 0) + 1
      // 换 epoch 会丢掉还在路上的名单回包:保留旧卡时重读一次,不停在「正在读取队伍…」
      const resume = () => { if (epoch === this._epoch && this.data.state === 'loading') this._loadInfo() }
      app.sendRequest({
        url: '/api/team/my', method: 'POST', hideLoading: true, autoErrorToast: false,
        fail: resume,
        success: (res) => {
          if (epoch !== this._epoch || topicId !== M.idOf(this.data.topicId)) return
          if (!(res && (res.code == 200 || res.code == '200') && Array.isArray(res.data))) { resume(); return }   // 读不到:保留上一次确认的卡
          const team = M.pickTeam(res.data, topicId)
          const card = team ? M.cardView(team) : null
          const same = !!(card && this.data.card && card.teamId === this.data.card.teamId)
          this._infoDone = false   // 名单可能变了:下次展开重读
          const keep = same && this.data.open
          this.setData({ card, open: keep, shown: keep, state: '', members: [], countText: '' })
          if (same && this.data.open) this._loadInfo()
        },
      })
    },
    onToggle() {
      if (!this.data.card) return
      // 展开 / 收起约 420ms,只动 opacity 与 transform(布局属性动画有棘轮):展开先挂上再淡入,收起先淡出再卸下;减弱动态直接切换
      const open = !this.data.open, reduced = readReducedMotion()
      clearTimeout(this._fold)
      if (open) {
        this.setData({ open: true, shown: reduced, reduced })
        if (!reduced) this._fold = setTimeout(() => { if (this.data.open) this.setData({ shown: true }) }, 16)
        if (!this._infoDone && this.data.state !== 'loading') this._loadInfo()
      } else if (reduced) {
        this.setData({ open: false, shown: false, reduced })
      } else {
        this.setData({ shown: false, reduced })
        this._fold = setTimeout(() => { if (!this.data.shown) this.setData({ open: false }) }, 420)
      }
    },
    _loadInfo() {
      const epoch = this._epoch
      const teamId = this.data.card && this.data.card.teamId
      if (!teamId) return
      this.setData({ state: 'loading' })
      getApp().sendRequest({
        url: '/api/team/info', method: 'POST', hideLoading: true, autoErrorToast: false,
        data: JSON.stringify({ teamId: M.requestId(teamId) }),
        header: { 'Content-Type': 'application/json' },
        success: (res) => {
          if (epoch !== this._epoch) return
          const view = M.infoView(res, teamId)
          if (!view) { this.setData({ state: 'error' }); return }
          this._infoDone = true
          this.setData({ state: 'ready', members: view.members, countText: view.countText })
        },
        fail: () => { if (epoch === this._epoch) this.setData({ state: 'error' }) },
      })
    },
    onRetry() { if (this.data.state === 'error') this._loadInfo() },
    onGoTeam() {
      const teamId = this.data.card && this.data.card.teamId
      if (teamId) wx.navigateTo({ url: '/pages/team/detail/index?teamId=' + encodeURIComponent(teamId) })
    },
  },
})
