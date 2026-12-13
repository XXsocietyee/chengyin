// 圣诞颂歌走完时的弹窗(业主 2026-12-13 审阅:「做成弹窗,完成的时候」;收尾页本身一屏不滚动):
// 21:00 以后的「钟敲十二下」、全国的圣诞树读数、最后一棵树下留一句换一句别城的(收到的那句也在弹窗里)。
// 放在 playkit 分包按需加载(xmas-finale 收尾页出来时挂上,componentPlaceholder 引用),不占 pages/play 的体积。读数读不到就不出那一行(不编数)。
const OUT_MS = 380;   // proto-sheet 收回后卸载
const toast = require('../../../../utils/toast.js');
const gate = require('../../../../utils/xmas-gate.js');
const { haptic } = require('../../../../utils/motion.js');
const CHOSE = { future: '跟了未来之灵', past: '跟了过去之灵' };
// 21:00 以后走完的多一段(原著第五节)
const NIGHT_LINES = ['钟敲十二下了。万斯推开窗，冷风里全是钟声——叮当，叮当，当！',
  '“今天是什么日子？”他朝街上的孩子喊。“今天？今天是圣诞节呀！”',
  '原来他什么都没有错过。幽灵们一夜就做完了这一切。'];

/** 服务端读数 → 两行:全国点亮了多少棵树 / 多少人和你选得一样 */
function pulseView(d, endingKey) {
  const trees = Number(d.trees) || 0, cities = (d.cities || []).filter((c) => Number(c.lit) > 0).length;
  const future = Number(d.future) || 0, past = Number(d.past) || 0, all = future + past;
  const same = endingKey && all ? Math.round(((endingKey === 'future' ? future : past) / all) * 100) : 0;
  return {
    lit: trees ? '全国 ' + cities + ' 座城市 · 已点亮 ' + trees.toLocaleString('en-US') + ' 棵树' : '',
    same: same ? '全国 ' + same + '% 的人和你一样，' + CHOSE[endingKey] : '',
  };
}

Component({
  properties: {
    info: { type: Object, value: null },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { show: false, out: false, night: NIGHT_LINES, pulse: null, pulseFailed: false, text: '', busy: false, done: false, got: null },
  lifetimes: {
    attached() { this._pulse(); this._t = setTimeout(() => this.setData({ show: true }), this.data.reducedMotion ? 0 : 900); },
    detached() { clearTimeout(this._t); },
  },
  methods: {
    /** 关掉就不再弹(一局一次) */
    close() {
      if (!this.data.show || this.data.out) return;
      if (this.data.reducedMotion) { this.setData({ show: false }); return; }
      this.setData({ out: true });
      this._t = setTimeout(() => this.setData({ show: false, out: false }), OUT_MS);
    },
    /** 先报这一局跟了哪个幽灵(一局一次),回全国读数;没有结局码就只读数 */
    _pulse() {
      const info = this.data.info || {}, mine = info.endingKey && info.routeSessionId;
      getApp().sendRequest({
        url: mine ? '/api/xmas-card/ending' : '/api/xmas-card/pulse', method: 'POST', hideLoading: true, silentError: true, auth: !!mine,
        data: mine ? { routeSessionId: info.routeSessionId, ending: info.endingKey } : {},
        success: (res) => { if (res && res.code == 200 && res.data) this.setData({ pulse: pulseView(res.data, info.endingKey) }); else this.setData({ pulseFailed: true }); },
        fail: () => this.setData({ pulseFailed: true }),   // 读不到:不出读数行(不显示 0)
      });
    },
    noop() {},   // 弹窗里的点按不冒泡到 proto-sheet 的遮罩(否则点输入框 / 按钮会把弹窗收起)
    onInput(e) { this.setData({ text: String((e.detail && e.detail.value) || '').slice(0, 40) }); },
    /** 放到树下:一局一句,服务端过内容安全;换回一句别的城市的玩家留下的 */
    send() {
      const info = this.data.info || {}, text = this.data.text.trim();
      if (this.data.busy || this.data.done) return;
      if (!text) { toast('写一句再放到树下吧'); return; }
      if (!info.routeSessionId) { toast('这一局还没连上，稍后再试'); return; }
      this.setData({ busy: true });
      getApp().sendRequest({
        url: '/api/xmas-card/wish', method: 'POST', hideLoading: true, silentError: true,
        data: { routeSessionId: info.routeSessionId, text },
        success: (res) => {
          if (!res || res.code != 200) { this.setData({ busy: false }); toast((res && res.msg) || '没放上去，再试一次'); return; }
          const got = res.data && res.data.received;
          this.setData({ busy: false, done: true, got: got && got.text ? { text: got.text, from: gate.cityName(got.cityCode) } : null });
          haptic({ type: 'light', reducedMotion: this.data.reducedMotion });
        },
        fail: () => { this.setData({ busy: false }); toast('网络不好，没放上去，再试一次'); },
      });
    },
  },
});
