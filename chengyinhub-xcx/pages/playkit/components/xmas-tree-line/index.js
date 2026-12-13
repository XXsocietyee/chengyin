// 圣诞颂歌 · 每棵树拍完以后:读一句陌生人留在这一棵(第 N 棵)树下的话,再留一句给下一个人(现在之灵的善意)。
// 业主 12-14:做成弹窗(和最后一棵树的「树下留一句」同一张标准底部卡),这一局刚拍完这棵树时弹一次;componentPlaceholder 引用,不占 pages/play 体积。
// 读不到(离线 / 没登录 / 服务端没上)整块不出;留不上如实提示。
const toast = require('../../../../utils/toast.js');
const { haptic } = require('../../../../utils/motion.js');
const L = require('./line.js');

Component({
  properties: {
    run: { type: String, value: '' },
    nodeId: { type: Number, value: 0 },
    no: { type: Number, value: 1 },
  },
  data: { ready: false, got: null, mine: '', text: '', busy: false, show: false, out: false },
  observers: {
    'run, nodeId': function (run, nodeId) { if (run && nodeId && this._asked !== run + ':' + nodeId) this._load(run, nodeId); },
  },
  methods: {
    _load(run, nodeId) {
      this._asked = run + ':' + nodeId;
      getApp().sendRequest({
        url: '/api/xmas-card/line', method: 'POST', hideLoading: true, silentError: true,
        data: { routeSessionId: run, nodeId },
        success: (res) => {
          const v = res && res.code == 200 ? L.view(res.data, this.data.no) : null;
          if (v) this.setData({ ready: true, got: v.got, mine: v.mine, show: true });
        },
        fail() {},
      });
    },
    /** 点空白 / 关闭 / 下拖:卡收回后通知站卡卸载 */
    close() {
      if (!this.data.show || this.data.out) return;
      this.setData({ out: true });
      setTimeout(() => { this.setData({ show: false, out: false }); this.triggerEvent('close'); }, 380);
    },
    noop() {},   // 点这一块不冒泡到外层站卡(外层点按 = 打开这一站)
    onInput(e) { this.setData({ text: L.clip(e.detail && e.detail.value) }); },
    send() {
      const text = this.data.text.trim();
      if (this.data.busy || this.data.mine) return;
      if (!text) { toast('写一句再留下吧'); return; }
      this.setData({ busy: true });
      getApp().sendRequest({
        url: '/api/xmas-card/line/leave', method: 'POST', hideLoading: true, silentError: true,
        data: { routeSessionId: this.data.run, nodeId: this.data.nodeId, text },
        success: (res) => {
          if (!res || res.code != 200 || !res.data) { this.setData({ busy: false }); toast((res && res.msg) || '没留上，再试一次'); return; }
          this.setData({ busy: false, mine: String(res.data.mine || text) });
          if (res.data.held) toast('内容需要人工复核，通过后下一个人才看得到');
          haptic({ type: 'light' });
        },
        fail: () => { this.setData({ busy: false }); toast('网络不好，没留上，再试一次'); },
      });
    },
  },
});
