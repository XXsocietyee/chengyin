// 开场路线飞越(原型 web/src/world/vmap.js vmOpening,parity2 2026-12-07)。
//   黑幕退 → 整条线俯视 → 盘旋下降到起点身后(倾斜 56°、朝行进方向)→ 一口气骑完全线、逐站点亮、「n / 7 关」跳数
//   → 到终点拉回全线、白光走一遍、各站依次弹一下 → 路线卡「进入第一章」。
// 底图 = 原型自己的深 / 浅色矢量地图烘成的图(OSS maps/<topicId>-<kind>.jpg);路线、站点、我、终点旗都在同一张平面上,
// 整个平面只用 CSS 3D(perspective + rotateX + rotate + scale + translate)移动 —— 相机每帧只 setData 一串 CSS 变量。
// 时间线是 t 的纯函数(utils/route-fly.js timeline),seek(t) 给对照截图用。点任意处跳过飞行。无声音,经过站点轻震。
const RF = require('../../utils/route-fly.js');

const TICK = 16;
const EASE = RF.bezier(0.25, 0.1, 0.25, 1);
/** '#RRGGBB' → rgba(…, a) */
function alpha(hex, a) { const n = parseInt(String(hex || '').replace('#', ''), 16) || 0; return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }

Component({
  properties: {
    layout: { type: Object, value: null },   // utils/route-fly.js 布局
    img: { type: String, value: '' },        // 底图 URL(没有就只有底色)
    kind: { type: String, value: 'dark' },   // dark | light(按外观)
    glow: { type: String, value: '#5AB8FF' },/* ds-ok 原型 vmColor 兜底 */
    me: { type: String, value: '我' },
    card: { type: Object, value: null },     // { city, name, stats:[{v,k}], chs:[{no,name,n}] }
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { attr: '\u00a9 OpenStreetMap 贡献者', persp: '', ready: false, segs: [], pins: [], start: null, flag: null, plane: '', vars: '', cam: '', lvN: 0, pinState: [], flagOn: false, cardOn: false, cardOut: false },
  observers: {
    layout(L) { if (L && L.path && !this._L) this._build(L); },
  },
  lifetimes: {
    attached() {
      // wx:if 创建时 layout 已经在 properties 上,observer 不会为这个初值再跑,平面就不画,读数停在 0/0
      const L = this.data.layout;
      if (L && L.path && !this._L) this._build(L);
    },
    detached() { this._stop(); },
  },
  methods: {
    _build(L) {
      this._L = L;
      const sys = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync());
      const W = sys.windowWidth || 390; const H = sys.windowHeight || 844;
      this._tl = RF.timeline(L, { W, H });
      const segs = RF.segments(L, 6);
      const pts = L.stopPts;
      const pins = pts.slice(1, -1).map((p, i) => ({ i, n: i + 1, x: +p.x.toFixed(1), y: +p.y.toFixed(1) }));
      const S0 = pts[0]; const SN = pts[pts.length - 1];
      this._W = W; this._H = H;
      this.setData({ persp: '--persp:' + Math.round(H * 1.5) + 'px;--glowa:' + alpha(this.data.glow, 0.65), segs, pins, pinState: pins.map(() => ''), start: { x: S0.x, y: S0.y }, flag: { x: SN.x, y: SN.y }, plane: 'width:' + Math.round(L.W) + 'px;height:' + Math.round(L.H) + 'px', ready: true }, () => {
        this._render(this._tl.frameAt(0));
        if (this._autoplay !== false) this.play();
      });
    },
    play() {
      this._stop();
      if (this.data.reducedMotion) { this._render(this._tl.frameAt(this._tl.T_END)); return; }
      // 原型:Promise.race([地图就绪, 2.5s]) 后再 250ms 黑幕开始退;时间线里「就绪」按 T_LOAD 算,这里把真实就绪对齐过去
      const begin = () => {
        if (this._begun) return; this._begun = true;
        this._t0 = Date.now() - RF.T_LOAD;
        const loop = () => {
          const t = Date.now() - this._t0;
          this._render(this._tl.frameAt(t));
          if (t < this._tl.T_END) this._timer = setTimeout(loop, TICK);
        };
        loop();
      };
      this._begin = begin;
      if (!this.data.img || this._imgReady) begin(); else this._timer = setTimeout(begin, 2500);
    },
    onImgLoad() { this._imgReady = true; if (this._begin && !this._begun) { this._stop(); this._begin(); } },
    /** 对照截图:停在时间线的 t(ms) */
    seek(t) { if (!this._tl) return; this._stop(); this._render(this._tl.frameAt(t)); },
    _stop() { if (this._timer) clearTimeout(this._timer); this._timer = null; },
    /** 点任意处:飞行中直接到终点(原型 skipped) */
    onSkip() {
      if (!this._tl || this.data.cardOn) return;
      const t = Date.now() - this._t0;
      if (this._begun && t < this._tl.rideEnd) this._t0 = Date.now() - this._tl.rideEnd;
    },
    onGo() {
      if (this._going) return; this._going = true;
      this.setData({ cardOut: true });
      setTimeout(() => this.triggerEvent('go'), 300);
    },
    _render(f) {
      const c = f.cam;
      const pv = f.pin.map((p) => (p.on ? 'on' : '') + (p.pass ? ' pass' : ''));
      const vars = ['--s:' + c.s.toFixed(4), '--is:' + (1 / c.s).toFixed(4), '--nrot:' + (-c.rot).toFixed(4) + 'rad', '--ntilt:' + (-c.tilt).toFixed(2) + 'deg', '--rot:' + c.rot.toFixed(4) + 'rad', '--tilt:' + c.tilt.toFixed(2) + 'deg', '--d:' + f.d.toFixed(1),
        '--black:' + f.black, '--haze:' + f.haze, '--lvo:' + f.lv.o.toFixed(3), '--lvy:' + f.lv.y.toFixed(2) + 'px', '--lvb:' + f.lvBump.toFixed(3),
        '--mx:' + f.me.x.toFixed(1) + 'px', '--my:' + f.me.y.toFixed(1) + 'px'];
      f.pin.forEach((p, i) => vars.push('--p' + i + ':' + p.sc));
      // 原型的标记是屏幕上的 DOM(MapLibre Marker),远近一样大;CSS 3D 里远的会被透视缩小,这里按深度乘回去
      const D = (this._H || 844) * 1.5; const tz = Math.sin(c.tilt * Math.PI / 180); const cr = Math.cos(c.rot); const sr = Math.sin(c.rot);
      const kz = (q) => { const x = (q.x - c.x) * c.s; const y = (q.y - c.y) * c.s; const z = (x * sr + y * cr) * tz; return ((D - z) / D / c.s).toFixed(4); };
      this.data.pins.forEach((q, i) => vars.push('--k' + i + ':' + kz(q)));
      if (this.data.start) vars.push('--ks:' + kz(this.data.start), '--kf:' + kz(this.data.flag), '--km:' + kz(f.me));
      if (f.sweep) vars.push('--sk1:' + f.sweep.k.toFixed(1), '--sk0:' + (f.sweep.k - f.sweep.band).toFixed(1), '--sw:1'); else vars.push('--sk1:0', '--sk0:0', '--sw:0');
      if (f.card) vars.push('--co:' + f.card.o, '--cy:' + f.card.y + 'px', '--cs:' + f.card.sc, '--cb:' + f.card.blur + 'px', '--cscrim:' + f.card.scrim);
      else vars.push('--co:0', '--cy:30px', '--cs:.96', '--cb:8px', '--cscrim:0');
      // 读数四格依次浮上(原型 gkIn .6s,间隔 80ms,ease)
      for (let i = 0; i < 4; i++) {
        const k = Math.max(0, Math.min(1, (f.t - this._tl.cardAt - i * 80) / 600)); const e = EASE(k);
        vars.push('--g' + i + 'o:' + e.toFixed(3), '--g' + i + 'y:' + (12 * (1 - e)).toFixed(2) + 'px', '--g' + i + 'b:' + (6 * (1 - e)).toFixed(2) + 'px');
      }
      if (f.lvN > (this._lastBuzz || 0)) { this._lastBuzz = f.lvN; if (this._timer) { try { wx.vibrateShort({ type: 'light' }); } catch (e) { /* 不支持震动 */ } } }
      // 每帧一串 CSS 变量 + 相机;站点 / 读数 / 旗 / 卡片的状态很少变,setData 会自己 diff
      this.setData({ vars: vars.join(';'), cam: RF.camCss(c), pinState: pv, lvN: f.lvN, flagOn: f.flag, cardOn: !!f.card });
    },
  },
});
