// cy-playkit-streetseq · 街道序列(r17 #18,G2 kit C · Witness / Tunic 式「地点即谜题」)
// 方向模式:转身对准,按住 holdSeconds 秒记下一步,读数原样交给服务端按容差复核;读不到方向可改用点选(sensorFallback=tap)。
// 点选模式:按顺序点地标。填满自动交;「重来」只清本地。★ 答案与没抽到的那几版图都不在客户端。
const D = require('../../utils/deduce.js');
const motion = require('../../../../utils/motion.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const { toList } = require('../../utils/kit-list.js');

// 发布器为地标生成编号。只给方向词画箭头，地标仍显示原名。
function turnOf(item) {
  if (item.id === 'L' || /^(左|左转|向左|←)$/.test(item.label)) return -90;
  if (item.id === 'R' || /^(右|右转|向右|→)$/.test(item.label)) return 90;
  if (item.id === 'U' || item.id === 'F' || /^(前|上|直|前进|向前|向上|直走|直行|↑)$/.test(item.label)) return 0;
  if (item.id === 'B' || /^(后|下|后退|向后|向下|掉头|↓)$/.test(item.label)) return 180;
  return null;
}

// 只用玩家已走的步。地标无方位时沿路排列，不猜终点或错误步。
function road(steps, k) {
  let x = 0, y = 0, turn = -90;
  const points = [{ x, y }], rose = D.rose(8);
  const segments = [{ angle: -90, length: .7 }];
  for (const s of steps) {
    const id = s.deg == null ? s.id : D.dirOf(s.deg, k.directions);
    const compass = rose.findIndex(p => p.id === id);
    if (k.mode !== 'tap' && compass >= 0) turn = compass * 45 - 90;
    else turn += turnOf(toList(k.icons).find(icon => icon.id === id) || { id }) || 0;
    segments.push({ angle: turn, length: 1 });
  }
  segments.forEach(s => {
    const a = s.angle * Math.PI / 180;
    x += Math.cos(a) * s.length;
    y += Math.sin(a) * s.length;
    points.push({ x, y });
  });
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const left = Math.min(...xs), top = Math.min(...ys);
  const w = Math.max(...xs) - left, h = Math.max(...ys) - top;
  const unit = 78 / Math.max(4, w, h);
  return segments.map((s, i) => ({
    i, angle: s.angle, width: unit * s.length,
    x: 50 + (points[i].x - left - w / 2) * unit,
    y: 96 + (points[i].y - top - h) * unit,
    delay: Math.round(1400 * i / segments.length),
  }));
}

Component({
  behaviors: [reducedMotionBehavior, require('../../utils/gk-inline.js'), require('../../utils/deduce-kit.js')],
  properties: { art: String },
  data: { dots: [], pads: [], sensor: false, noSensor: false, deg: 0, dir: '', holding: false },
  lifetimes: {
    detached() { clearTimeout(this._noT); clearTimeout(this._holdT); },
  },
  pageLifetimes: {
    show() {
      if (this.data.art && this.data.show && this.data.sensor && !this.data.k.finished && !this.data.k.passed) this._start();
    },
  },
  observers: {
    art(value) {
      if (value && this.data.show && this.data.k.mode && !this.data.path) {
        this._drawPads(this.data.k);
        this._steps(this._st || []);
      }
    },
  },
  methods: {
    onClose() { this._close(); },
    onHint() { this._hint(); },
    _okText() { return '走对了'; },
    _paint(kit, first) {
      if (this.data.art && !this.data.inline) this.setData({ score: { attempts: kit.attempts || 0 } });
      const heading = kit.mode !== 'tap';
      if (this.data.art && (first || kit.failureSeq !== this._failure || (kit.attempts || 0) !== this._seen)) {
        this._sending = false;
        this._failure = kit.failureSeq;
      }
      if (first) {
        // 宿主可能晚一拍传 art。新版等玩家手动切到罗盘，旧版保留原路径。
        const host = this.selectOwnerComponent?.()?.data;
        this._fb = !!(this.data.art || (host?.modern && !host.carol));
        this._steps([]);
      }
      else if (!this.data.art && (kit.attempts || 0) !== this._seen) this._steps([]);
      const sensor = heading && !this._fb && !kit.finished && !(this.data.art && kit.passed);
      this.setData({ sensor });
      this._drawPads(kit);
      this._steps(this._st || [], kit.length);
      if (sensor) this._start(); else this._stop();
    },
    _drawPads(kit) {
      const heading = kit.mode !== 'tap';
      let pads = heading ? D.rose(kit.directions) : toList(kit.icons);
      if (!this.data.art) { this.setData({ pads }); return; }
      // 历史方位题点选仍交原方位编号，保留南和斜向；纯罗盘题不能绕过传感器。
      const extra = heading ? pads.filter(p => !['W', 'N', 'E'].includes(p.id)) : [];
      if (heading) pads = kit.sensorFallback === 'none' ? [] : ['W', 'N', 'E'].map(id => ({ id }));
      else if (pads.length === 3) {
        const ordered = [-90, 0, 90].map(a => pads.find(p => turnOf(p) === a));
        if (ordered.every(Boolean)) pads = ordered;
      }
      this.setData({
        extra: pads.length ? extra : [],
        pads: pads.map((item, i) => {
          const angle = heading ? (i - 1) * 90 : turnOf(item);
          const label = { '-90': '左', 0: '前', 90: '右' }[angle];
          return { ...item, angle, label: label && (!item.label || item.label === item.id) ? label : item.label };
        }),
      });
    },
    _steps(steps, n) {
      const dots = [];
      for (let i = 0; i < (n || this.data.k.length || 0); i++) dots.push({ on: i < steps.length, k: i });   // integ/r17:wx:key 用位次 k(基线 Q107c 扫描器)
      this._st = steps;   // 已走的步只在逻辑里用;读屏进度挂在每个格子上(死数据字段门禁:只进 aria 不算渲染)
      this.setData({ dots });
      if (this.data.art) this.setData({
        walking: !!(this.data.k.passed || this._sending), path: road(steps, this.data.k),
        trail: steps.map(s => s.deg == null ? (this.data.pads.concat(this.data.extra).find(p => p.id === s.id) || {}).label : D.DIR_ZH[D.dirOf(s.deg, this.data.k.directions)]),
      });
    },
    _start() {
      if (this._cb) return;
      if (typeof wx === 'undefined' || !wx.onCompassChange || !wx.startCompass) { this.setData({ noSensor: true }); return; }
      this._got = false;
      const handler = (r) => {
        if (this.data.art && this._cb !== handler) return;
        const d = Number(r && r.direction);
        if (!isFinite(d)) return;
        this._got = true;
        this._deg = d;
        this.setData({ deg: Math.round(d), dir: D.DIR_ZH[D.dirOf(d, this.data.k.directions)], noSensor: false });
      };
      this._cb = handler;
      wx.onCompassChange(this._cb);
      wx.startCompass({});
      this._noT = setTimeout(() => { if (!this._got) this.setData({ noSensor: true }); }, 3000);
    },
    _stop() {
      clearTimeout(this._noT); clearTimeout(this._holdT);
      if (this.data.art) {
        this._got = false;
        if (this.data.holding || this.data.dir) this.setData({ holding: false, dir: '' });
      }
      if (!this._cb) return;
      try { wx.offCompassChange(this._cb); wx.stopCompass(); } catch (e) { /* 已停 */ }
      this._cb = null;
    },
    _push(step) {
      if (!this._ready()) return;
      if (this.data.art && (this._sending || !this.data.show || this._st.length >= this.data.k.length)) return;
      const steps = (this._st || []).concat([step]);
      this._steps(steps);
      if (this.data.art) return;
      if (steps.length >= this.data.k.length) this._send('submit', D.streetPayload(steps, this.data.sensor));
    },
    onUndo() { if (this.data.art && this._st?.length && !this._sending && this.data.show && this._ready()) this._steps(this._st.slice(0, -1)); },
    onConfirm() {
      if (!this.data.art || !this.data.show || this._sending || !this._ready() || !this._st?.length || this._st.length !== this.data.k.length) return;
      this._sending = true;
      this.setData({ walking: true });
      this._send('submit', D.streetPayload(this._st, this.data.sensor));
    },
    onHold(e) {
      if (!this._got || (this.data.art && (!this.data.sensor || !this.data.show || this._sending ||
          this.data.holding || !this._ready() || this._st.length >= this.data.k.length))) return;
      this._holdAt = e?.touches?.[0];
      this.setData({ holding: true });
      this._holdT = setTimeout(() => {
        this.setData({ holding: false });
        motion.haptic({ type: 'light', reducedMotion: this.data.reducedMotion });   // 记下一步
        this._push({ deg: this._deg });
      }, (+this.data.k.holdSeconds || 0) * 1000);
    },
    onRelease(e) {
      if (e?.type === 'touchmove') {
        const a = this._holdAt, b = e.touches?.[0];
        if (a && b && Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY) <= 10) return;
      }
      this._holdAt = null;
      clearTimeout(this._holdT);
      if (this.data.holding) this.setData({ holding: false });
    },
    onCompass() {
      if (!this.data.art || !this.data.show || this.data.k.mode !== 'heading' || this.data.sensor ||
          this._st?.length || this._sending || !this._ready()) return;
      this._fb = false;
      this.setData({ sensor: true, noSensor: false });
      this._start();
    },
    onPad(e) {
      const id = e.currentTarget.dataset.id;
      if (this.data.art && (this.data.sensor || !this.data.pads.concat(this.data.extra).some(p => p.id === id))) return;
      this._push({ id });
    },
    onReset() { if (!this._busy) this._steps([]); },
    onFallback() {
      if (this.data.art && (!this.data.show || !this.data.sensor || this.data.k.sensorFallback === 'none' || this._sending || !this._ready())) return;
      this._fb = true; this._stop(); this._steps([]); this.setData({ sensor: false });
    },
  },
});
