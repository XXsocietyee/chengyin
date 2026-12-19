// 开场路线飞越(原型 web/src/world/vmap.js vmOpening)与第二章起的章间骑行(vmLeg)。
//   开场:黑幕退 → 三团云从 scale(1) / opacity 0.9 放到 scale(2.6) / opacity 0(3.2s,时间线写样式,不新增关键帧)
//   → 盘旋下降同时沿路线走(倾斜 56°)→ 逐站点亮、数字跳一下 → 终点旗摆一下 → 拉回全线、白光扫过 → 介绍卡。
//   章间:镜头从当前站贴着路开到下一站,米数和分钟一路倒数,再升起路线卡。
// 底图 = 原型自己的深 / 浅色矢量地图烘成的图(OSS maps/<topicId>-<kind>.jpg);路线、站点、我、终点旗都在同一张平面上,
// 整个平面只用 CSS 3D 移动。code-perf P0-1:变量不写根节点(会继承、整棵子树每帧重算),各写各的节点;路线亮起走 CSS 动画;--s 分档;33ms 一拍。
// 时间线是 t 的纯函数(utils/route-fly.js timeline),seek(t) 给对照截图用。点任意处跳过飞行。无声音,经过站点轻震。
const RF = require('../../utils/route-fly.js');
const FV = require('../../utils/fly-video.js');   // 开场飞越视频(原型预渲染);缺 / 慢 / 出错退回下面这套动画
const CF = require('../../utils/confetti.js');   // 开场彩纸(原型 celebrate):拉回全线后、路线卡之前放一次
const MS = require('../../../../utils/motion-scale.js');
const deckle = require('../../../../components/proto-pop/deckle.js'); // 纸本路线卡的毛边 / 印字边,与弹层同一份(主包)

const TICK = 33;
/** --s 按约 12% 分档 */
const sQ = (s) => +Math.exp(Math.round(Math.log(Math.max(0.01, s)) / 0.12) * 0.12).toFixed(4);
// 投影(r7 motion):原型开场 / 章间走的是 vmap.js 的 MapLibre 相机,不是 games.css 那个 820px 的栅格版。MapLibre 视场 36.87°
// → 相机到画面中心的距离 = 1.5 × 屏高;跟随点(开场 60%、章间 52%,VMap top)就是消失点。同一相机下并排对照见 docs/handoff/proto-parity-1208/GATES-motion.md。
const PERSP_K = 1.5;
/** 慢放钩子(lane MOTION-POP):getApp().globalData.motionScale = 4 → 时间线慢 4 倍,逐帧对照用 */
function motionScale() { try { const v = Number(getApp().globalData.motionScale); return v > 0 ? v : 1; } catch (e) { return 1; } }
const EASE = RF.bezier(0.25, 0.1, 0.25, 1);
/** 路线飞越的轻震(原型 vibrate(8) / chime = vibrate(10));只在真在播时调,减弱动效不起跑 */
function buzz() { try { wx.vibrateShort({ type: 'light' }); } catch (e) { /* 不支持震动 */ } }
/** '#RRGGBB' → rgba(…, a) */
function alpha(hex, a) { const n = parseInt(String(hex || '').replace('#', ''), 16) || 0; return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }

/** 2026-12-09 DevTools 实测:layout 里的数组过 properties 后变成 {0:…,1:…} 的类数组对象(stopPts.slice 报错、整屏只剩底色),
 *  这里把「键全是 0..n-1」的对象还原成数组,递归处理。 */
function arrify(v) {
  if (Array.isArray(v)) return v.map(arrify)
  if (!v || typeof v !== 'object') return v
  const keys = Object.keys(v)
  if (keys.length && keys.every((k, i) => k === String(i))) return keys.map((k) => arrify(v[k]))
  const out = {}
  keys.forEach((k) => { out[k] = arrify(v[k]) })
  return out
}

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
    noClouds: { type: Boolean, value: false },   // 外观「开场云层 · 关」(theme-look INTRO):不穿云
    video: { type: Object, value: null },        // 开场视频 { srcs:[本外观, default], posters:[…] }(utils/fly-video.js clip);章间不传
  },
  data: {
    attr: '\u00a9 OpenStreetMap 贡献者', persp: '', ready: false, segs: [], pins: [], plane: '', vars: '', pvars: '', mvars: '', swv: '', sweepOn: false, litMode: '', flagNext: false, flagLab: '终点', cam: '', lvN: 0, pinState: [], flagOn: false, cardOn: false, cardOut: false, tear: '', rough: '', fx: false,
    vmode: '', vsrc: '', vposter: '', vshow: false, pinsN: 0,
    leg: false, legOn: false, etaM: 0, etaMin: 1, etaName: '', legKicker: '', legTitle: '', legAddr: '', legMinText: '', legMetersText: '', legGo: '', legNav: false,
  },
  observers: {
    // proto/home-1208 纸本路线卡(原型 popskin.js tearEdge / psRough):卡一出现就按实际尺寸生成毛边遮罩与按钮印字边
    cardOn(on) {
      if (on) this._celebrate(); // 卡浮上时还没放过就补放(开场视频播完定格后直接出卡;动画路线在拉回结束时已放过)
      if (on) this._tear();
    },
    legOn(on) { if (on) this._tear(); },   // owner 12-10:章间路线卡也是标准弹层材质,纸本同样要毛边与印字边
    layout() { this._try(); },
  },
  lifetimes: {
    attached() {
      // 开场视频:有片子就先播片子,动画不起跑;片子不行再退回动画(_vFail)
      const v = arrify(this.data.video);
      if (v && v.srcs && v.srcs.length && !(this.data.card && this.data.card.leg)) { this._vid = v; this._vStart(0); }
      // wx:if 创建时 layout 已经在 properties 上,observer 不会为这个初值再跑,平面就不画,读数停在 0/0
      this._try();
      // 看门狗(r7 开发者工具实测:组件挂上了,ready 一直 false、vars 空 → 整屏黑):初始化不靠图、不靠 observer,没好就每 300ms 再试;
      // 4.5s 黑幕必撤,15s 还没出卡就直接出卡(清掉每帧变量 → 落回样式里的定格态缺省),永远不会把人关在黑屏里
      let n = 0;
      this._wd = setInterval(() => {
        n++; this._try();
        if (n === 15) this.setData({ blackOff: true });
        if (n < 50) return;
        clearInterval(this._wd);
        // 15s 还没出卡:落到时间线的终帧(全线俯视、各站点亮、关数 N / N 已淡出、卡在位),不是没有相机的平面(lead 12-10:卡上方停着「0 / 7 关」)
        if (!this._leg && !this._vid && !this.data.cardOn) { this._stop(); this._endFrame(); this.setData({ blackOff: true, cardOn: true }); }
      }, 300);
    },
    detached() { this._stop(); clearInterval(this._wd); this._vClear(); this._fxOff = true; },
  },
  methods: {
    /** 纸本路线卡(开场 / 章间同一套)的毛边遮罩与按钮印字边:卡一出现按实际尺寸生成一次 */
    _tear() {
      if (this.data.look !== 'paper' || this._tearAsked) return;
      this._tearAsked = true; // 每帧 setData 都会进这里,只量一次;卡片节点下一拍才在
      wx.nextTick(() => this.createSelectorQuery().select('.op2__pop').boundingClientRect((r) => { if (r && r.width) this.setData({ tear: deckle.tearUrl(r.width, r.height, 11), rough: deckle.rough(12) }); }).exec());
    },
    /** 没建好就建;布局先过一遍 JSON(别的运行环境递来的数组也变成本地数组),出错记在 _err 留给探针(开发者工具里 selectComponent('#routeFly')._err),下一拍再试 */
    _try() {
      const L = this.data.layout;
      if (!this.data.ready && L && L.path) try { this._build(arrify(JSON.parse(JSON.stringify(L)))); } catch (e) { this._err = e; }
    },
    _build(L) {
      this._L = L;
      const sys = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync());
      const W = sys.windowWidth || 390; const H = sys.windowHeight || 844;
      this._D = PERSP_K * H; this._W = W; this._H = H;
      const card = this.data.card || {};
      const leg = !!card.leg;
      this._leg = leg; this._top = leg ? 0.52 : 0.6;   // 跟随点 = 消失点(原型 VMap top:开场 .6、章间 .52)
      this._tl = leg
        ? RF.legTimeline(L, { W, H, a: card.a, b: card.b, meters: card.meters, minutes: card.minutes, reduced: !!this.data.reducedMotion })
        : RF.timeline(L, { W, H });
      const pts = L.stopPts;
      // KNOWN 11:站号按站编;stopPts[0] 是第 1 站时 first = 1
      const first = L.first ? 1 : 0; this._first = first;
      const pins = pts.slice(1, -1).map((p, i) => ({ i, n: i + 1 + first }));
      this._pts = pts;
      // 每段亮起的延时 / 时长取自时间线(开场从 T_LOAD 起跑)
      const ms = motionScale(); const t0 = leg ? 0 : RF.T_LOAD; const tl = this._tl;
      const segs = RF.segments(L, 6).map((g) => {
        const a = tl.timeAtD ? tl.timeAtD(g.c) : null; const b = tl.timeAtD ? tl.timeAtD(g.c + g.len) : null;
        if (a == null) return Object.assign(g, { ln: 1, ld: 0, lt: 0 });
        const e = b == null ? a : b;
        return Object.assign(g, { ln: 0, ld: Math.max(0, Math.round((a - t0) * ms)), lt: Math.max(0, Math.round((e - a) * ms)) });
      });
      // 章间进终点站:旗子按下一站标红
      const toEnd = leg && this._tl.b === pts.length - 1;
      this.setData({
        src: this.data.img, persp: '--glowa:' + alpha(this.data.glow, 0.65) + ';--pd:' + Math.round(this._D) + 'px;', segs, pins, pinsN: pins.length + 1 + first, pinState: pins.map(() => ''), plane: 'width:' + Math.round(L.W) + 'px;height:' + Math.round(L.H) + 'px;', ready: true,
        flagNext: toEnd, flagLab: toEnd ? '终点 · 第' + (this._tl.b + first) + '站' : '终点',
        leg, etaName: card.etaName || '', legKicker: card.kicker || '', legTitle: card.title || '', legAddr: card.addr || '',
        legMinText: (card.minutes || 1) + ' 分', legMetersText: '步行 · ' + (card.meters || 0) + ' 米', legGo: card.go || '开始', legNav: !!card.nav,
      }, () => {
        if (this._vid) return;   // 视频在播 / 已定格:不画动画首帧(会把黑幕和卡片状态盖回去)
        this._safeRender(0);
        if (this._autoplay !== false) this.play();
      });
      // 底图:烘好的图优先;没有就按原型 VMPAL 现画街区。建好之后再取,取不到也不影响开飞
      if (!this.data.img) this._street();
    },
    /* ---------- 开场视频 ---------- */
    _vClear() { if (this._vt) clearTimeout(this._vt); this._vt = null; if (this._vmax) clearTimeout(this._vmax); this._vmax = null; if (this._ct) clearTimeout(this._ct); this._ct = null; },
    /** 播第 i 个候选(本外观 → default);2.5s 还没开播就退回动画 */
    _vStart(i) {
      const v = this._vid; if (!v) return;
      if (i >= v.srcs.length) { this._vFail(); return; }
      this._vi = i; this._vPlaying = false; this._vClear();
      // 黑幕留着,片子真开播(onVPlay)才撤:不先露出没有地图的底色,退回动画时也不会再黑一次(原型首帧就是黑)
      this.setData({ vmode: 'video', vsrc: v.srcs[i], vposter: (v.posters || [])[i] || '', vshow: false });
      // 2.5s 还没开播(减弱动效时:还没拿到时长、跳不到最后一帧)→ 退回动画
      this._vt = setTimeout(() => { if (!this._vPlaying) this._vFail(); }, FV.WAIT_MS * motionScale());
    },
    /** 片子不行:收起视频,交给原来的动画(布局还没到就等 _build 自己起跑) */
    _vFail() {
      if (!this._vid) return;
      this._vid = null; this._vClear();
      this.setData({ vmode: '', vsrc: '', vposter: '', vshow: false, blackOff: false });
      if (this._tl && !this._begun) this.play();
    },
    onVErr() { if (this._vid && this.data.vmode === 'video' && !this._vPlaying) this._vStart((this._vi || 0) + 1); },
    /** 真开播了(play / timeupdate):视频才显出来(之前垫首帧图,安卓上原生视频首帧前是黑的) */
    onVPlay() {
      if (!this._vid || this._vPlaying) return;
      this._vPlaying = true; this._vClear();
      this.setData({ vshow: true, blackOff: true });
      this._vmax = setTimeout(() => this._vEnd(), FV.MAX_MS * motionScale());
    },
    /** 减弱动效:跳到最后一帧,卡直接在位 */
    onVMeta(e) {
      if (!this._vid || !this.data.reducedMotion || this._vPlaying) return;
      this._vPlaying = true; this._vClear();
      this.setData({ vmode: 'end' });   // 不靠原生视频定在最后一帧(会退回首帧图):直接落到实时平面的终帧,卡在位
      this._vCard(true);
    },
    /** 播完:收起视频,露出底下实时平面的终帧(全线俯视、各站点亮、关数 N / N 已淡出),路线卡按原型动作浮上。
     *  lead 12-10 DevTools:原生视频停住 / 播完会退回 poster(片子首帧:起点、灰站钉、「0 / 7 关」),所以不再停在视频上 */
    _vEnd() {
      if (!this._vid || this.data.vmode === 'end') return;
      this._vClear();
      try { wx.createVideoContext('flyVideo', this).pause(); } catch (e) { /* 已停 */ }
      this.setData({ vmode: 'end', vshow: false });
      this._vCard(false);
    },
    onVEnd() { this._vEnd(); },
    /** 卡片入场:RF.cardFrame 与开场时间线同一条曲线;读数四格依次浮上(gkIn .6s,间隔 80ms) */
    /** 终帧(原型飞完:关数停在 N / N,900ms 后淡出;全线俯视、各站点亮)。返回这一帧的 CSS 变量,卡片的变量接在后面覆盖 */
    _endFrame() {
      if (!this._tl) return (this._endVars = '');
      this._litD();
      this._safeRender(this._tl.T_END);
      return (this._endVars = this.data.vars || '');
    },
    _vCard(settled) {
      const ms = motionScale(); const t0 = Date.now();
      const base = this._endVars || this._endFrame();   // 视频停在最后一帧,底下的平面也落在终帧(片子显示不出来时不露没有相机的平面)
      const step = () => {
        const dt = settled ? 99999 : (Date.now() - t0) / ms;
        const c = RF.cardFrame(dt);
        const vars = ['--co:' + c.o, '--cy:' + c.y + 'px', '--cs:' + c.sc, '--cb:' + c.blur + 'px', '--cscrim:' + c.scrim];
        for (let i = 0; i < 4; i++) { const e = EASE(Math.max(0, Math.min(1, (dt - i * 80) / 600))); vars.push('--g' + i + 'o:' + e.toFixed(3), '--g' + i + 'y:' + (12 * (1 - e)).toFixed(2) + 'px', '--g' + i + 'b:' + (6 * (1 - e)).toFixed(2) + 'px'); }
        this.setData({ vars: (base ? base + ';' : '') + vars.join(';'), cardOn: true, blackOff: true });
        if (dt < 900 + 3 * 80) this._ct = setTimeout(step, TICK);
      };
      step();
    },
    play() {
      this._stop();
      if (this.data.reducedMotion) { this._litD(); this._render(this._tl.frameAt(this._tl.T_END)); return; }
      // 开场:地图就绪(或 2.5s)后再把时间线对齐到 T_LOAD,黑幕才开始退。章间:就绪(或 2s)后从 0 起算,350ms 后才开骑。
      const begin = () => {
        if (this._begun) return; this._begun = true;
        this._ms = motionScale();
        if (!this._litByD) this.setData({ litMode: 'go' });
        this._t0 = Date.now() - (this._leg ? 0 : RF.T_LOAD) * this._ms;
        const loop = () => {
          const t = this._now();
          this._safeRender(t);
          if (t < this._tl.T_END) this._timer = setTimeout(loop, TICK);
        };
        loop();
      };
      this._begin = begin;
      if (!this.data.img || this._imgReady) begin(); else this._timer = setTimeout(begin, (this._leg ? 2000 : 2500) * motionScale());
    },
    /** 烘好的底图加载失败:换成现画的街区,照常开飞 */
    onImgErr() { this._imgFail = true; this._street(); this.onImgLoad(); },
    /** 现画街区(pages/playkit/utils/fly-street.js,按需异步载入,不占 pages/play 体积) */
    _street() {
      try {
        const p = this._sp || (require.async && (this._sp = require.async('../../../playkit/utils/fly-street.js')));
        if (p) p.then((x) => { const s = x.bake(this._L, this.data.kind); if (s && (this._imgFail || !this.data.img)) this.setData({ src: s }); }).catch(() => {});
      } catch (e) { /* 分包异步载入不可用:留底色 */ }
    },
    /** 一帧出错不能把整段飞越停在黑幕上:出错就撤黑幕、继续下一帧 */
    _safeRender(t) {
      try { this._render(this._tl.frameAt(t)); } catch (e) { this.setData({ blackOff: true }); }
    },
    onImgLoad() { this._imgReady = true; if (this._begin && !this._begun) { this._stop(); this._begin(); } },
    /** 对照截图:停在时间线的 t(ms) */
    seek(t) { if (!this._tl) return; this._stop(); this._fxDone = true; /* 对照截图不放彩纸 */ this._litD(); this._safeRender(t); },
    /** 跳过 / 截图 / 终帧 / 减弱动效:路线按 --d 落定 */
    _litD() { this._litByD = true; if (this.data.litMode !== 'byd') this.setData({ litMode: 'byd' }); },
    _stop() { if (this._timer) clearTimeout(this._timer); this._timer = null; },
    /** 时间线上的 t(ms):真实流逝 ÷ 慢放倍数 */
    _now() { return (Date.now() - this._t0) / (this._ms || 1); },
    _seekTo(t) { this._t0 = Date.now() - t * (this._ms || 1); },
    /** 点地图:开场跳到骑完,章间跳到路线卡开始升起(原型 skipped) */
    onSkip() {
      if (!this._tl || this.data.cardOn || this.data.legOn) return;
      if (!this._begun) return;
      const t = this._now();
      if (this._leg) { if (t < this._tl.cardAt) { this._litD(); this._seekTo(this._tl.cardAt); } return; }
      if (t < this._tl.rideEnd) { this._litD(); this._seekTo(this._tl.rideEnd); }
    },
    onGo() {
      if (this._going) return; this._going = true;
      this.setData({ cardOut: true });
      setTimeout(() => this.triggerEvent('go'), 300);
    },
    /** 「腾讯地图」(原型 mpHandoff):有下一站坐标(card.nav = { lng, lat, name, address })才出这颗钮;直接打开位置,由微信地图接步行导航,卡片留着 */
    onNav() {
      const n = (this.data.card || {}).nav;
      if (n && n.lng && n.lat) wx.openLocation({ longitude: Number(n.lng), latitude: Number(n.lat), name: n.name || '', address: n.address || '', scale: 17 });
    },
    /** 开场彩纸(原型 celebrate):只放一次;章间、减弱动效、对照截图不放。画布按需挂上,放完卸掉 */
    _celebrate() {
      if (this._fxDone || this._leg || (this.data.card && this.data.card.leg) || this.data.reducedMotion) return;
      this._fxDone = true;
      this.setData({ fx: true }, () => this.createSelectorQuery().select('#flyFx').fields({ node: true, size: true }).exec((res) => {
        const r = res && res[0]; const cv = r && r.node; if (!cv || !r.width || this._fxOff) { this.setData({ fx: false }); return; }
        const dpr = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).pixelRatio || 2;
        cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
        const ctx = cv.getContext('2d'); const sc = CF.scene({ w: r.width, h: r.height, glow: this.data.glow, scale: MS.motionScale() });
        const raf = (fn) => (cv.requestAnimationFrame ? cv.requestAnimationFrame(fn) : setTimeout(fn, TICK));
        const t0 = Date.now();
        const frame = () => {
          if (this._fxOff) return;
          const more = sc.advance(Date.now() - t0); sc.render(ctx, dpr);
          if (more) raf(frame); else this.setData({ fx: false });
        };
        frame();
      }));
    },
    _render(f) {
      const c = f.cam;
      const pv = f.pin.map((p) => (p.on ? 'on' : '') + (p.pass ? ' pass' : '') + (p.next ? ' next' : ''));
      const cloud = f.cloud || { o: 0, s: 1 };
      const pvars = '--s:' + sQ(c.s) + (this._litByD ? ';--d:' + f.d.toFixed(1) : '');
      // 浮层变量:不在场的阶段不写
      const vars = ['--black:' + f.black, '--haze:' + f.haze, '--clo:' + cloud.o, '--cls:' + cloud.s];
      if (!this._leg) vars.push('--lvo:' + f.lv.o.toFixed(3), '--lvy:' + f.lv.y.toFixed(2) + 'px', '--lvb:' + f.lvBump.toFixed(3));
      if (f.card) {
        vars.push('--co:' + f.card.o, '--cy:' + f.card.y + 'px', '--cs:' + f.card.sc, '--cb:' + f.card.blur + 'px', '--cscrim:' + f.card.scrim);
        // 读数四格依次浮上(原型 gkIn .6s,间隔 80ms,ease)
        for (let i = 0; i < 4; i++) {
          const k = Math.max(0, Math.min(1, (f.t - this._tl.cardAt - i * 80) / 600)); const e = EASE(k);
          vars.push('--g' + i + 'o:' + e.toFixed(3), '--g' + i + 'y:' + (12 * (1 - e)).toFixed(2) + 'px', '--g' + i + 'b:' + (6 * (1 - e)).toFixed(2) + 'px');
        }
      }
      if (this._leg) {
        vars.push('--ry:' + (f.legCard ? f.legCard.y + '%' : '135%'));
        if (f.eta) vars.push('--eo:' + f.eta.o, '--ey:' + f.eta.y + 'px', '--ek:' + f.eta.k);
      }
      // 站钉 / 起点 / 终点 / 我 = 原型 MapLibre Marker:屏幕上的 DOM,按投影点定位,远近同大、立在地面之上不会被挡(业主截图:站钉半截埋进地面)
      const W = this._W || 390; const H = this._H || 844; const top = this._top || 0.6;
      const mv = [];
      const at = (q, k) => { const s2 = q && RF.project(c, q, W, H, top); mv.push('--x' + k + ':' + (s2 ? s2.x.toFixed(1) : -999) + 'px', '--y' + k + ':' + (s2 ? s2.y.toFixed(1) : -999) + 'px'); };
      const pts = this._pts || [];
      f.pin.forEach((p, i) => { mv.push('--p' + i + ':' + p.sc, '--rs' + i + ':' + p.rs, '--ro' + i + ':' + p.ro); at(pts[i + 1], i); });
      at(pts[0], 's'); at(pts[pts.length - 1], 'f'); at(f.me, 'm');
      // 终点旗布:原型 m3wave 从旗子亮起那一刻起摆(开场 = 到终点,章间 = 一进屏)
      if (f.flag && !this.data.reducedMotion) {
        const w = RF.flagWave(f.t - (this._leg ? 0 : this._tl.rideEnd));
        mv.push('--fsk:' + w.sk + 'deg', '--fsx:' + w.sx);
      }
      const swv = f.sweep ? '--sk1:' + f.sweep.k.toFixed(1) + ';--sk0:' + (f.sweep.k - f.sweep.band).toFixed(1) + ';--sw:1' : '';
      if (this._timer && !this._leg && f.t >= this._tl.tweenEnd) this._celebrate(); // 拉回全线结束 = 原型 celebrate 的时刻
      if (f.lvN > (this._lastBuzz || 0)) { this._lastBuzz = f.lvN; if (this._timer) buzz(); }
      // 到终点:原型 vibrate([10,50,10,50,30]) 随即被 chime(true,0) / 140ms 后 chime(true,.6) 打断,chime = vibrate(10)(业主 12-05 无提示音)→ 两下轻震
      if (this._timer && !this._leg && !this._arrived && f.t >= this._tl.rideEnd) { this._arrived = true; buzz(); setTimeout(buzz, 140 * (this._ms || 1)); }
      const eta = f.eta || { m: 0, min: 1 };
      const lvN = this._leg ? f.lvN : f.lvN + (this._first || 0) + (f.t >= this._tl.rideEnd ? 1 : 0);
      // 字面量 setData(动态门禁);状态签名变了才发
      this.setData({ vars: vars.join(';'), cam: RF.camCss(c), mvars: mv.join(';') });
      const sig = [pvars, swv, pv.join(','), lvN, !!f.flag, !!f.card, f.black <= 0, !!(f.legCard && f.legCard.on), eta.m, eta.min].join('|');
      if (sig === this._sig) return;
      this._sig = sig;
      this.setData({
        pvars, swv, sweepOn: !!f.sweep, pinState: pv, lvN, flagOn: !!f.flag, cardOn: !!f.card, blackOff: f.black <= 0,
        legOn: !!(f.legCard && f.legCard.on), etaM: eta.m, etaMin: eta.min,
      });
    },
  },
});
