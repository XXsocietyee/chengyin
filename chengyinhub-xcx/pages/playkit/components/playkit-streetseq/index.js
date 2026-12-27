// cy-playkit-streetseq · 街道序列(r17 #18,G2 kit C · Witness / Tunic 式「地点即谜题」)
// 方向模式:转身对准,按住 holdSeconds 秒记下一步,读数原样交给服务端按容差复核;读不到方向可改用点选(sensorFallback=tap)。
// 点选模式:按顺序点地标。填满自动交;「重来」只清本地。★ 答案与没抽到的那几版图都不在客户端。
const D = require('../../utils/deduce.js');
const motion = require('../../../../utils/motion.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const { toList } = require('../../utils/kit-list.js');

Component({
  behaviors: [reducedMotionBehavior, require('../../utils/gk-inline.js'), require('../../utils/deduce-kit.js')],
  properties: { art: String },
  data: { dots: [], pads: [], sensor: false, noSensor: false, deg: 0, dir: '', holding: false },
  lifetimes: {
    detached() { clearTimeout(this._noT); clearTimeout(this._holdT); },
  },
  methods: {
    onClose() { this._close(); },
    onHint() { this._hint(); },
    _okText() { return '走对了'; },
    _paint(kit, first) {
      const heading = kit.mode !== 'tap';
      if (first) { this._fb = false; this._steps([]); }
      else if (this.data.art && kit.passed) this.setData({ walking: true });
      else if ((kit.attempts || 0) !== this._seen) this._steps([]);
      const sensor = heading && !this._fb && !kit.finished && !(this.data.art && kit.passed);
      this.setData({ sensor, pads: heading ? D.rose(kit.directions) : toList(kit.icons) });
      this._steps(this._st || [], kit.length);
      if (sensor) this._start(); else this._stop();
    },
    _steps(steps, n) {
      const dots = [];
      for (let i = 0; i < (n || this.data.k.length || 0); i++) dots.push({ on: i < steps.length, k: i });   // integ/r17:wx:key 用位次 k(基线 Q107c 扫描器)
      this._st = steps;   // 已走的步只在逻辑里用;读屏进度挂在每个格子上(死数据字段门禁:只进 aria 不算渲染)
      this.setData({ dots });
      if (this.data.art) this.setData({
        walking: !!this.data.k.passed,
        trail: steps.map(s => s.deg == null ? (this.data.pads.find(p => p.id === s.id) || {}).label : D.DIR_ZH[D.dirOf(s.deg, this.data.k.directions)]),
      });
    },
    _start() {
      if (this._cb) return;
      if (typeof wx === 'undefined' || !wx.onCompassChange || !wx.startCompass) { this.setData({ noSensor: true }); return; }
      this._got = false;
      this._cb = (r) => {
        const d = Number(r && r.direction);
        if (!isFinite(d)) return;
        this._got = true;
        this._deg = d;
        this.setData({ deg: Math.round(d), dir: D.DIR_ZH[D.dirOf(d, this.data.k.directions)], noSensor: false });
      };
      wx.onCompassChange(this._cb);
      wx.startCompass({});
      this._noT = setTimeout(() => { if (!this._got) this.setData({ noSensor: true }); }, 3000);
    },
    _stop() {
      clearTimeout(this._noT); clearTimeout(this._holdT);
      if (!this._cb) return;
      try { wx.offCompassChange(this._cb); wx.stopCompass(); } catch (e) { /* 已停 */ }
      this._cb = null;
    },
    _push(step) {
      if (!this._ready()) return;
      if (this.data.art && (!this.data.show || this._st.length >= this.data.k.length)) return;
      const steps = (this._st || []).concat([step]);
      this._steps(steps);
      if (this.data.art) return;
      if (steps.length >= this.data.k.length) this._send('submit', D.streetPayload(steps, this.data.sensor));
    },
    onUndo() { if (this.data.art && this._ready()) this._steps(this._st.slice(0, -1)); },
    onConfirm() {
      if (!this.data.art || !this.data.show || !this._ready() || !this._st.length || this._st.length !== this.data.k.length) return;
      this.setData({ walking: true });
      this._send('submit', D.streetPayload(this._st, this.data.sensor));
    },
    onHold() {
      if (!this._got) return;
      this.setData({ holding: true });
      this._holdT = setTimeout(() => {
        this.setData({ holding: false });
        motion.haptic({ type: 'light', reducedMotion: this.data.reducedMotion });   // 记下一步
        this._push({ deg: this._deg });
      }, (+this.data.k.holdSeconds || 0) * 1000);
    },
    onRelease() { clearTimeout(this._holdT); if (this.data.holding) this.setData({ holding: false }); },
    onPad(e) { this._push({ id: e.currentTarget.dataset.id }); },
    onReset() { if (!this._busy) this._steps([]); },
    onFallback() { this._fb = true; this._stop(); this._steps([]); this.setData({ sensor: false }); },
  },
});
