// 圣诞颂歌 · 收好这一句 + 明年的今天(Lane D,2026-12-14)。收尾页上玩家自己写的那一句下面挂着它(playkit 分包,componentPlaceholder 引用)。
//   挂上就把这一局记进「我的约定」(/api/xmas-card/promise,服务端只记局,不另存正文:正文就是留言站的结果);
//   写了给明年的约定、且订阅模板已配(utils/subscribe.js 的 xmasPromise)时,多一颗「明年今天提醒我」:
//   点了走一次性订阅授权,同意才告诉服务端到明年这天发一条(定时任务 xmasPromiseRemindTask)。没配模板就不出这颗钮;
//   不论订没订,明年 12 月打开圣诞寻树,选城页都会把这句话翻出来。
const subscribe = require('../../../../utils/subscribe.js');
const toast = require('../../../../utils/toast.js');

Component({
  properties: { info: { type: Object, value: null } },
  data: { can: false, on: false, busy: false },
  lifetimes: {
    attached() {
      const i = this.data.info || {};
      this.setData({ can: !!(i.promise && i.routeSessionId && subscribe.TEMPLATES.xmasPromise) });
      if (i.routeSessionId) this._keep(false);
    },
  },
  methods: {
    _keep(remind, done) {
      const i = this.data.info || {};
      getApp().sendRequest({
        url: '/api/xmas-card/promise', method: 'POST', hideLoading: true, silentError: true,
        data: { routeSessionId: i.routeSessionId, remind: remind ? 1 : 0 },
        success: (res) => { const ok = !!(res && res.code == 200); if (ok && res.data && res.data.remind) this.setData({ on: true }); if (done) done(ok); },
        fail: () => { if (done) done(false); },
      });
    },
    /** 明年今天提醒我:必须在点按里直接拉起订阅授权 */
    remind() {
      if (this.data.on || this.data.busy || !this.data.can) return;
      this.setData({ busy: true });
      subscribe.request(['xmasPromise']).then((r) => {
        if (r.status !== subscribe.STATUS.ACCEPTED) { this.setData({ busy: false }); toast('没开提醒，这句话收在我的圣诞卡里'); return; }
        this._keep(true, (ok) => { this.setData({ busy: false, on: ok }); if (!ok) toast('没记上提醒，再试一次'); });
      });
    },
  },
});
