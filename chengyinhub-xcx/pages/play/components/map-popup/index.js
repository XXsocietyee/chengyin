// 导航弹层(原型 vmap.js vmLeg 的 .rcard,2026-12-07):一张深色卡,下一站摘要。
//   眉标 / 站名 / 分钟 / 步行米数 / 地址(最多 30 字)/ 「开始第 N 站」+「腾讯地图」。
//   不画图例,不放腾讯 <map>;去导航仍走 wx.openLocation(WGS-84 → GCJ-02,港澳除外由宿主标 gcj)。
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');

/** 原型 wgsToGcj:OSM 坐标是 WGS-84,微信地图要 GCJ-02(港澳除外) */
function wgsToGcj(lng, lat) {
  const a = 6378245; const ee = 0.00669342162296594323; const PI = Math.PI;
  const tl = (x, y) => -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x)) + (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3 + (20 * Math.sin(y * PI) + 40 * Math.sin(y / 3 * PI)) * 2 / 3 + (160 * Math.sin(y / 12 * PI) + 320 * Math.sin(y * PI / 30)) * 2 / 3;
  const tg = (x, y) => 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x)) + (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3 + (20 * Math.sin(x * PI) + 40 * Math.sin(x / 3 * PI)) * 2 / 3 + (150 * Math.sin(x / 12 * PI) + 300 * Math.sin(x / 30 * PI)) * 2 / 3;
  let dl = tl(lng - 105, lat - 35); let dg = tg(lng - 105, lat - 35); const rl = lat / 180 * PI; let m = Math.sin(rl); m = 1 - ee * m * m; const sm = Math.sqrt(m);
  dl = dl * 180 / ((a * (1 - ee)) / (m * sm) * PI); dg = dg * 180 / (a / sm * Math.cos(rl) * PI); return [lng + dg, lat + dl];
}

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    info: { type: Object, value: null },   // { si, stop:{ num, name, m, min, lat, lng, address, gcj } }
  },
  data: { on: false, kicker: '', title: '', minText: '', meterText: '', addr: '', startLabel: '' },
  observers: {
    info(v) {
      if (!v || !v.stop) return;
      const st = v.stop;
      const num = st.num || (Number(v.si) || 0) + 1;
      // 字段写死成字面量:动态 setData 门禁核不出写了哪些顶层字段。
      if (this.data.on) {
        this.setData({
          kicker: '第 ' + num + ' 站 · 下一站',
          title: st.name || '',
          minText: (st.min || 0) + ' 分',
          meterText: '步行 · ' + (st.m || 0) + ' 米',
          addr: String(st.address || '').slice(0, 30),
          startLabel: '开始第 ' + num + ' 站',
        });
        return;
      }
      this.setData({
        kicker: '第 ' + num + ' 站 · 下一站',
        title: st.name || '',
        minText: (st.min || 0) + ' 分',
        meterText: '步行 · ' + (st.m || 0) + ' 米',
        addr: String(st.address || '').slice(0, 30),
        startLabel: '开始第 ' + num + ' 站',
      });
      if (this._arm) clearTimeout(this._arm);
      this._arm = setTimeout(() => { this._arm = null; if (!this._closing) this.setData({ on: true }); }, 30);
    },
  },
  lifetimes: {
    detached() {
      if (this._arm) clearTimeout(this._arm);
      if (this._leave) clearTimeout(this._leave);
    },
  },
  methods: {
    noop() {},
    onStart() { this.onClose(); },
    onNavigate() {
      const st = (this.data.info || {}).stop || {};
      let lng = Number(st.lng); let lat = Number(st.lat);
      if (!isFinite(lat) || !isFinite(lng) || !lat) return;
      if (!st.gcj) { const q = wgsToGcj(lng, lat); lng = q[0]; lat = q[1]; }
      try { wx.vibrateShort({ type: 'light' }); } catch (e) { /* 不支持震动 */ }
      wx.openLocation({ latitude: lat, longitude: lng, name: st.name || '', address: st.address || '', scale: 17, fail: () => {} });
    },
    onClose() {
      if (this._closing) return; this._closing = true;
      this.setData({ on: false });
      this._leave = setTimeout(() => this.triggerEvent('close'), this.data.reducedMotion ? 0 : 700);
    },
  },
});
