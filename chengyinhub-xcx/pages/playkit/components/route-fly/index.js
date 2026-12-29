// 开场路线飞越(原型 web/src/world/vmap.js vmOpening)与第二章起的章间骑行(vmLeg)。
//   开场:黑幕退 → 三团云从 scale(1) / opacity 0.9 放到 scale(2.6) / opacity 0(3.2s,时间线写样式,不新增关键帧)
//   → 盘旋下降同时沿路线走(倾斜 56°)→ 逐站点亮、数字跳一下 → 终点旗摆一下 → 拉回全线、白光扫过 → 介绍卡。
//   章间:镜头从当前站贴着路开到下一站,米数和分钟一路倒数,再升起路线卡。
// 底图 = 原型自己的深 / 浅色矢量地图烘成的图(OSS maps/<topicId>-<kind>.jpg);路线、站点、我、终点旗都在同一张平面上,
// 整个平面只用 CSS 3D 移动。code-perf P0-1(真机 52% → 44.75% 掉帧,第二轮):相机、标记(含站钉弹跳 / 经过光圈)、终点旗布、章间进度条
//   起跑时按时间线每 50ms 取样,各用一次 this.animate 交给视图层跑;黑幕 / 雾 / 云 / 读数 / 路线卡 / 白光是类开关 + CSS 过渡;
//   逻辑层只留一个 50ms 的离散循环,状态变了才 setData(站点亮、读数、卡、米数、轻震)。跳过 / 截图 / 减弱动效 / 跑完落静态终帧并 clearAnimation。
//   基础库没有 this.animate 时退回每 33ms 写相机与标记。
// 时间线是 t 的纯函数(utils/route-fly.js timeline),seek(t) 给对照截图用。点任意处跳过飞行。无声音,经过站点轻震。
const RF = require('./timeline.js');
const FV = { WAIT_MS: 2500, MAX_MS: 9000 };   // 同 pages/play/utils/fly-video.js：没开播退回动画、片子卡住当播完
const BY = require('./beside.js');   // 开了掷骰:「我」、旗、起点怎么摆,镜头怎么让开「跳过」,走过的线连到哪
const { shift, dimOf } = require('../../utils/far.js');   // 垫在底下的场景远景
const { ready } = require('../../utils/film.js');   // 照真城市做的片子:下好了、配得上才有
const FS = require('./fly-sky.js');   // Skyline:worklet 在 UI 线程驱动相机与标记(没有 wx.worklet 时退回逐帧 setData)   // 开场飞越视频(原型预渲染);缺 / 慢 / 出错退回下面这套动画
// 开场彩纸(原型 celebrate):拉回全线后、路线卡之前放一次。第六轮:物理在 playkit(进游玩页即预下载),按需异步载入,不占 pages/play 体积
let CF = null; try { require.async('../../utils/confetti.js').then((m) => { CF = m; }).catch(() => {}); } catch (e) { /* 载不到就不放彩纸 */ }
const MS = require('../../../../utils/motion-scale.js');
const deckle = require('../../../../components/proto-pop/deckle.js'); // 纸本路线卡的毛边 / 印字边,与弹层同一份(主包)

const QUICK_WAIT_MS = 900;   // 第一章前这一遍:片子这么久没开播就走动画
const SEE_MS = 700;          // 真城市的片子播完,末格停多久再上路线卡
const FAST = 1.25;           // 真城市的片子最多放这么快:第一章前这一遍也等它放完,不赶那 4 秒
const SLACK_MS = 1500;       // 按时长该放完了还没说放完,再等这么久就当放完
const SWAP_MS = 120;         // 末格盖上去这么久才拆视频,中间不露底
const QUICK_IMG_MS = 300;    // 底图这么久没到就先飞
const TICK = 33;
const PAD = { stardust: '#05060c', paper: '#d6c29c', survival: '#ccd6e1', cyber: '#0a0c18' };   /* ds-ok 代码画的底四边的颜色:镜头斜着看,图外面接着是它 */
const SKIP_IN_MS = 450;
const SKY = 150;   // Skyline:逻辑层写帧间隔(ms),视图层 transition 补间
const SAMPLE = 50;   // this.animate 取样间隔(ms,时间线时间)
const STATE_MS = 50; // 离散状态循环
const STATE_MS_LITE = 100; // r17-L21(c5 P1-1):低端机离散状态循环降到 10Hz(相机 / 标记仍在 worklet / animate 上逐帧走)
/** --s 按约 24% 分档(perf 第五轮:每换一档全条路线重画,档少一半;线宽误差 ±12%) */
const sQ = (s) => +Math.exp(Math.round(Math.log(Math.max(0.01, s)) / 0.24) * 0.24).toFixed(4);
// 投影(r7 motion):原型开场 / 章间走的是 vmap.js 的 MapLibre 相机,不是 games.css 那个 820px 的栅格版。MapLibre 视场 36.87°
// → 相机到画面中心的距离 = 1.5 × 屏高;跟随点(开场 60%、章间 52%,VMap top)就是消失点。同一相机下并排对照见 docs/handoff/proto-parity-1208/GATES-motion.md。
const PERSP_K = 1.5;
/** 慢放钩子(lane MOTION-POP):getApp().globalData.motionScale = 4 → 时间线慢 4 倍,逐帧对照用 */
function motionScale() { try { const v = Number(getApp().globalData.motionScale); return v > 0 ? v : 1; } catch (e) { return 1; } }
/** 路线飞越的轻震(原型 vibrate(8) / chime = vibrate(10));只在真在播时调,减弱动效不起跑 */
function buzz() { try { wx.vibrateShort({ type: 'light' }); } catch (e) { /* 不支持震动 */ } }
/** '#RRGGBB' → rgba(…, a) */
function alpha(hex, a) { const n = parseInt(String(hex || '').replace('#', ''), 16) || 0; return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }

/** 主色上面写的字、暗底上写的主色:主色深(纸本的浅纸几套)就用浅字,主色往白里提 */
function onGlow(hex) {
  const n = parseInt(String(hex || '').replace('#', ''), 16) || 0, c = [(n >> 16) & 255, (n >> 8) & 255, n & 255], dark = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 < 110;
  return '--glowt:' + (dark ? '#ffffff' : '#111111') + ';--glowl:' + (dark ? 'rgb(' + c.map((v) => Math.round(v + (255 - v) * 0.5)).join(',') + ')' : hex) + ';';   /* ds-ok */
}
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
    drawn: { type: Boolean, value: false },  // 代码画的底(pages/playkit/utils/fly-land.js):不是真地图,不写出处;图后到就当场换上,不现画街区
    bleed: { type: Object, value: null },    // 代码画的底 { bleed 比平面大一圈,摆在哪儿(样式); near, at 路两边密一倍的那条和它的位置; far 星尘、城市垫在底下的场景远景 { src 手机里已经有的那张(没有就空), tiny 包里那张 } }
    hold: { type: Boolean, value: false },   // 先备着:看不见、不起跑;底图解好、第一格写好说一声 set,放开了从头飞
    kind: { type: String, value: 'dark' },   // dark | light(按外观)
    glow: { type: String, value: '#5AB8FF' },/* ds-ok 原型 vmColor 兜底 */
    me: { type: String, value: '我' },
    card: { type: Object, value: null },     // { city, name, stats:[{v,k}], chs:[{no,name,n}] }
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    reducedMotion: { type: Boolean, value: false },
    lite: { type: Boolean, value: false },       // r17-L21(c5 P1-1):低端机(play-look readLiteDevice,benchmarkLevel 1–19):不挂模糊 / 毛玻璃、不放彩纸、状态循环 10Hz
    noClouds: { type: Boolean, value: false },   // 外观「开场云层 · 关」(theme-look INTRO):不穿云
    video: { type: Object, value: null },        // 开场视频 { srcs:[本外观, default], posters:[…] }(utils/fly-video.js clip);章间不传
  },
  data: {
    dim: 0, farAt: '', labS: '', labF: '',
    attr: '\u00a9 OpenStreetMap 贡献者', persp: '', pad: '', ready: false, segs: [], pins: [], plane: '', vars: '', pvars: '', mvars: '', litMode: '', blackOff: false, hazeOn: false, cloudGo: false, lvOn: false, etaOn: false, cardPre: true, legUp: false, flagNext: false, flagLab: '终点', cam: '', lvN: 0, pinState: [], flagOn: false, cardOn: false, cardOut: false, tear: '', rough: '', fx: false, skipIn: false,
    vmode: '', vsrc: '', vposter: '', vshow: false, imgHold: false, film: false, filmA: '', filmB: '', filmUp: false, filmEnd: false,
    plain: false, leg: false, legOn: false, etaM: 0, etaMin: 1, etaName: '', legKicker: '', legTitle: '', legAddr: '', legMinText: '', legMetersText: '', legGo: '', legNav: false,
  },
  observers: {
    // proto/home-1208 纸本路线卡(原型 popskin.js tearEdge / psRough):卡一出现就按实际尺寸生成毛边遮罩与按钮印字边
    cardOn(on) {
      if (on) this._celebrate(); // 卡浮上时还没放过就补放(开场视频播完定格后直接出卡;动画路线在拉回结束时已放过)
      if (on) { this._tear(); this._rise(); }
    },
    legOn(on) { if (on) { this._tear(); this._rise(); } },   // owner 12-10:章间路线卡也是标准弹层材质,纸本同样要毛边与印字边
    layout() { this._try(); },
    hold(v) { if (!v && this._held) { this._held = false; this._born = Date.now(); if (this._vLater) { this._vid = this._vLater; this._vStart(0); } else this.play(); } },
    img(v) { if (v && this.data.drawn && this.data.ready && this.data.src !== v) this.setData({ src: v, imgHold: false }); },
  },
  lifetimes: {
    attached() {
      if (this.renderer === 'skyline') this.setData({ sky: true });   // 减动效路径也要有(.op--sky)
      this._born = Date.now(); this._quick = !!(this.data.card || {}).quick;   // 第一章前这一遍:从出现就算时间,没有黑幕和云
      if (FS.ok(this)) this.setData({ wk: true });   // worklet 驱动时不挂 .m3--sky 的 150ms transition 补间
      // 开场视频:有片子就先播片子,动画不起跑;片子不行再退回动画(_vFail)
      const card = this.data.card || {}, f = (this.data.layout || {}).film, film = !card.leg && ready(f, this.data.look, this.data.pal);
      this._film = film;   // 真城市的片子:首格垫着、末格先叠好(看不见),实时平面整层不露
      if (film) this.setData({ film: true, filmA: f.first, filmB: f.last });
      const v = film ? { srcs: [f.src] } : arrify(this.data.video);
      if (v && v.srcs && v.srcs.length && !(this.data.card && this.data.card.leg)) { if (this.data.hold) this._vLater = v; else { this._vid = v; this._vStart(0); } }
      // wx:if 创建时 layout 已经在 properties 上,observer 不会为这个初值再跑,平面就不画,读数停在 0/0
      this._try();
      // 看门狗(r7 开发者工具实测:组件挂上了,ready 一直 false、vars 空 → 整屏黑):初始化不靠图、不靠 observer,没好就每 300ms 再试;
      // 4.5s 黑幕必撤,15s 还没出卡就直接出卡(清掉每帧变量 → 落回样式里的定格态缺省),永远不会把人关在黑屏里
      let n = 0;
      this._wd = setInterval(() => {
        this._try(); if (this._held) return; n++;
        if (n === 15) this.setData({ blackOff: true });
        if (n < 50) return;
        clearInterval(this._wd);
        // 15s 还没出卡:落到时间线的终帧(全线俯视、各站点亮、关数 N / N 已淡出、卡在位),不是没有相机的平面(lead 12-10:卡上方停着「0 / 7 关」)
        if (!this._leg && !this._vid && !this.data.cardOn) { this._stop(); this._endFrame(); this.setData({ blackOff: true, cardOn: true }); }
      }, 300);
    },
    detached() {
      this._gone = true;
      this._begin = this._vid = this._vLater = null;
      this._stop(); clearInterval(this._wd); this._vClear();
      if (this._swap) clearTimeout(this._swap);
      if (this._riseT) clearTimeout(this._riseT);
      clearTimeout(this._skipT);
      if (this._freeFx) this._freeFx();
      // 中途离开也要停掉视图层的动画，不能走会画终帧、出卡的 _settle。
      if (this._wk) { FS.stop(this._wk, this._now()); this._wk = null; }
      else if (this._anim) this._clearAnim();
      this._anim = false;
    },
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
      const leg = !!card.leg; this._quick = !!card.quick;   // 布局的 observer 会赶在 attached 前面跑进来：不在这儿认一次，就排成带黑幕的长版，露出来先停 417 毫秒
      this._leg = leg; this._top = leg ? 0.52 : 0.6;   // 跟随点 = 消失点(原型 VMap top:开场 .6、章间 .52)
      this._tl = leg
        ? RF.legTimeline(L, { W, H, a: card.a, b: card.b, meters: card.meters, minutes: card.minutes, reduced: !!this.data.reducedMotion })
        : card.dice ? BY.opening(L, { W, H, quick: this._quick }) : RF.timeline(L, { W, H, quick: this._quick });
      const cut = card.dice ? BY.chop(L) : RF.segments(L, 6, 0.6);
      if (card.dice) { const at = this._tl.frameAt; this._tl.frameAt = (t) => { const f = at(t); f.me = BY.head(cut, f.d); return f; }; }   // 「我」就站在画出来的线头上
      const pts = L.stopPts;
      this._by = card.dice ? BY.beside(this._tl, L, { W, H, top: this._top, look: this.data.drawn || !this.data.img ? this.data.look : '', long: leg && this._tl.b === pts.length - 1 }) : null;
      // KNOWN 11:站号按站编;stopPts[0] 是第 1 站时 first = 1
      const first = L.first ? 1 : 0; this._first = first;
      const pins = pts.slice(1, -1).map((p, i) => ({ i, n: i + 1 + first }));
      this._pts = pts;
      // 每段亮起的延时 / 时长取自时间线(开场从 T_LOAD 起跑)
      const ms = motionScale(); const tl = this._tl;
      // perf 第五轮:亮线 / 白光不再起跑时给每段挂一条带延时的过渡(几百个待播动画 = 几百个合成层常驻 3D 平面);
      //   _state 每 50ms 只给线头所在段挂 cur、白光经过的几段挂 sw(各自 --lt / --st 一次滑完),走过的段 on 静态亮
      const segs = cut.map((g) => {
        const a = tl.timeAtD ? tl.timeAtD(g.c) : null; const b = tl.timeAtD ? tl.timeAtD(g.c + g.len) : null;
        if (a == null) return Object.assign(g, { ln: 1, lt: 0 });
        return Object.assign(g, { ln: 0, lt: Math.max(0, Math.round(((b == null ? a : b) - a) * ms)) });
      });
      // 白光:每段的光带(宽 band)从段头扫到段尾的时刻(开场才有;sa / sb = 时间线 ms)
      if (!leg && tl.sweepAt) segs.forEach((g) => { g.sa = tl.sweepAt(g.c); g.sb = tl.sweepAt(g.c + g.len + tl.band); g.st = Math.max(1, Math.round((g.sb - g.sa) * ms)); });
      this._segs = segs; this._sig = '';
      // 章间进终点站:旗子按下一站标红
      const toEnd = leg && this._tl.b === pts.length - 1;
      this.setData({
        dim: dimOf(this.data.look, this.data.pal), labS: this._by ? 's-' + this._by.start : '', labF: this._by ? 'f-' + this._by.flag + (toEnd ? ' is-long' : '') : '',
        src: this.data.img, pad: this.data.drawn ? 'background:' + (PAD[this.data.look] || PAD.stardust) : '', persp: onGlow(this.data.glow) + '--glowa:' + alpha(this.data.glow, 0.65) + ';--pd:' + Math.round(this._D) + 'px;' + (leg ? '' : '--bw:' + Math.round(tl.band) + 'px;'), segs, litN: 0, litCur: -1, swA: 0, swB: 0, pins, pinState: pins.map(() => ''), plane: 'width:' + Math.round(L.W) + 'px;height:' + Math.round(L.H) + 'px;', ready: true,
        cam: this._quick ? RF.camCss(this._tl.frameAt(0).cam) : '',   // 没有黑幕盖着:第一帧相机就在位
        flagNext: toEnd, flagLab: toEnd ? '终点 · 第' + (this._tl.b + first) + '站' : '终点',
        leg, etaName: card.etaName || '', legKicker: card.kicker || '', legTitle: card.title || '', legAddr: card.addr || '',
        legMinText: (card.minutes || 1) + ' 分', legMetersText: '步行 · ' + (card.meters || 0) + ' 米', legGo: card.go || '开始', legNav: !!card.nav,
      }, () => {
        if (this._gone) return;
        // perf 第五轮诊断:飞越平面上的路线节点数(控制台只许固定文案:分档打;确数在 getApp().globalData.flyNodes)
        try { this.createSelectorQuery().selectAll('.seg,.seg__in,.sw__in').fields({}).exec((r) => { const n = (r[0] || []).length; getApp().globalData.flyNodes = n;
          if (n > 500) console.info('[route-fly] 路线节点 > 500'); else if (n > 200) console.info('[route-fly] 路线节点 201–500'); else console.info('[route-fly] 路线节点 ≤ 200'); }); } catch (e) { /* 计数只是诊断 */ }
        if (this._vid) return;   // 视频在播 / 已定格:不画动画首帧(会把黑幕和卡片状态盖回去)
        this._safeRender(0);
        if (this.data.hold) { this._held = true; this._set(); } else if (this._autoplay !== false) this.play();
      });
      // 底图:烘好的图优先;没有就按原型 VMPAL 现画街区。建好之后再取,取不到也不影响开飞
      if (!this.data.img && !this.data.drawn) this._street();
    },
    /* ---------- 开场视频 ---------- */
    _vClear() { if (this._vt) clearTimeout(this._vt); this._vt = null; if (this._vmax) clearTimeout(this._vmax); this._vmax = null; if (this._ct) clearTimeout(this._ct); this._ct = null; },
    /** 播第 i 个候选(本外观 → default);2.5s 还没开播就退回动画 */
    _vStart(i) {
      const v = this._vid; if (!v) return;
      if (i >= v.srcs.length) { this._vFail(); return; }
      this._vi = i; this._vPlaying = false; this._vClear();
      if (this._film && this.data.reducedMotion) { this._vPlaying = true; this.setData({ vmode: 'end', filmEnd: true, filmA: '' }); this._vCard(true); return; }
      // 黑幕留着,片子真开播(onVPlay)才撤:不先露出没有地图的底色,退回动画时也不会再黑一次(原型首帧就是黑)
      this.setData({ vmode: 'video', vsrc: v.srcs[i], vposter: (v.posters || [])[i] || '', vshow: false });
      // 2.5s 还没开播(减弱动效时:还没拿到时长、跳不到最后一帧)→ 退回动画
      this._vt = setTimeout(() => { if (!this._vPlaying) this._vFail(); }, (this._quick ? QUICK_WAIT_MS : FV.WAIT_MS) * motionScale());
    },
    /** 片子不行:收起视频,交给原来的动画(布局还没到就等 _build 自己起跑) */
    _vFail() {
      if (!this._vid) return;
      this._vid = null; this._vClear(); this._film = false;
      this.setData({ vmode: '', vsrc: '', vposter: '', vshow: false, blackOff: false, film: false, filmA: '', filmB: '' });
      if (this._tl && !this._begun) this.play();
    },
    onVErr() { if (this._vid && this.data.vmode === 'video' && !this._vPlaying) this._vStart((this._vi || 0) + 1); },
    /** 真开播了(play / timeupdate):视频才显出来(之前垫首帧图,安卓上原生视频首帧前是黑的) */
    onVPlay() {
      if (!this._vid || this._vPlaying) return;
      this._vPlaying = true; this._vClear();
      this.setData({ vshow: true, blackOff: true, src: this._film ? '' : this.data.src });   // 真城市的片子开播了就不会再退回去:底图放掉
      this._vmax = setTimeout(() => this._vEnd(), this._film ? (this._long ? this._long + SLACK_MS : FV.MAX_MS) * motionScale() : this._quick ? Math.max(0, this._left4()) : FV.MAX_MS * motionScale());
    },
    /** 第一章前这一遍:离路线卡该出来还剩多少毫秒 */
    _left4() { return (RF.QUICK_MS - 1050) * motionScale() - (Date.now() - this._born); },
    /** 减弱动效:跳到最后一帧,卡直接在位。第一章前这一遍片子比剩下的时间长:放快(最多 2 倍),还放不完到点就收到终帧 */
    onVMeta(e) {
      if (this._film) { this._long = (Number((e.detail || {}).duration) || 0) * 1000; if (this._quick) try { wx.createVideoContext('flyVideo', this).playbackRate(FAST); } catch (x) { /* 放不快就照常放 */ } return; }
      const long = (Number((e.detail || {}).duration) || 0) * 1000 / Math.max(1, this._quick ? this._left4() : 1);
      if (this._vid && this._quick && !this.data.reducedMotion && long > 1) try { wx.createVideoContext('flyVideo', this).playbackRate([1.25, 1.5, 2].find((r) => r >= long) || 2); } catch (x) { /* 放不快就到点收 */ }
      if (!this._vid || !this.data.reducedMotion || this._vPlaying) return;
      this._vPlaying = true; this._vClear();
      this.setData({ vmode: 'end' });   // 不靠原生视频定在最后一帧(会退回首帧图):直接落到实时平面的终帧,卡在位
      this._vCard(true);
    },
    /** 播完:收起视频,露出底下实时平面的终帧(全线俯视、各站点亮、关数 N / N 已淡出),路线卡按原型动作浮上。
     *  lead 12-10 DevTools:原生视频停住 / 播完会退回 poster(片子首帧:起点、灰站钉、「0 / 7 关」),所以不再停在视频上 */
    _vEnd() {
      if (!this._vid || this.data.vmode === 'end' || this._seen) { if (this._ct && this._skip) { clearTimeout(this._ct); this._ct = null; this._vCard(false); } return; }   // 真城市的末格停着的时候点跳过:路线卡马上来
      this._vClear();
      try { wx.createVideoContext('flyVideo', this).pause(); } catch (e) { /* 已停 */ }
      if (this._film) {   // 停在末格那张图上:先盖上去,再拆视频和首格
        this._seen = true; this.setData({ filmEnd: true });
        this._swap = setTimeout(() => { this._swap = null; this.setData({ vmode: 'end', vshow: false, filmA: '' }); }, SWAP_MS);
        this._ct = setTimeout(() => { this._ct = null; this._vCard(false); }, this._skip ? 0 : SEE_MS * motionScale());
        return;
      }
      this.setData({ vmode: 'end', vshow: false });
      this._vCard(false);
    },
    onVEnd() { this._vEnd(); },
    /** 终帧(原型飞完:关数停在 N / N,900ms 后淡出;全线俯视、各站点亮),静态写出 */
    _endFrame() {
      if (!this._tl) return;
      this._litD();
      this._safeRender(this._tl.T_END);
    },
    /** 开场视频播完 / 减弱动效:平面落在终帧,卡按 CSS 过渡浮上(settled = 直接在位) */
    _vCard(settled) {
      if (!this._film) this._endFrame();
      this.setData({ cardOn: true, blackOff: true, cardPre: !settled });
    },
    /** 卡挂上后下一拍去掉 pre / 打开 up,CSS 过渡从起点浮上(原型 .op2__popw.on / .rcard) */
    _rise() {
      if (this._riseT) clearTimeout(this._riseT);
      this._riseT = setTimeout(() => { this._riseT = null; this.setData({ cardPre: false, legUp: true }); }, 34);
    },
    play() {
      if (this._gone) return;
      this._stop();
      if (this.data.reducedMotion) { this._litD(); this._render(this._tl.frameAt(this._tl.T_END)); return; }
      // 开场:地图就绪(或 2.5s)后再把时间线对齐到 T_LOAD,黑幕才开始退。章间:就绪(或 2s)后从 0 起算,350ms 后才开骑。
      const begin = () => {
        if (this._gone || this._begun) return; this._begun = true;
        // 第三轮:底图没按时到就这一程不显示(不半路解码上传),终帧再显示
        if (this.data.img && !this._imgReady && !this.data.imgHold) this.setData({ imgHold: true });
        this._ms = motionScale();
        const t0 = this._leg ? 0 : this._quick ? Math.min(this._tl.T_END - 1, (Date.now() - this._born) / this._ms) : RF.T_LOAD;
        this._t0 = Date.now() - t0 * this._ms;
        // 开了掷骰的:露出来头一下「起点」正好在右下角,「跳过」晚一点再淡进来;点屏幕别处照旧能跳
        if ((this.data.card || {}).dice) this._skipT = setTimeout(() => this.setData({ skipIn: true }), SKIP_IN_MS * this._ms);
        // Skyline 不支持组件 animate(官方 migration/compatibility.html):worklet 在 UI 线程驱动(fly-sky.js);没有 worklet 时每 SKY ms 写一帧,CSS transition 补间(.m3--sky)
        const sky = this.renderer === 'skyline';
        this._wk = sky ? FS.start(this, t0) : null;
        this._anim = sky ? !!this._wk : typeof this.animate === 'function' && this._animate(t0);
        if (this._by && !this._anim) this._litD();   // 逐帧写的时候,线也照这一帧走了多远画
        if (!this._litByD) this.setData({ litMode: 'go', sky, wk: !!this._wk });
        const loop = () => {
          const t = this._now();
          if (t >= this._tl.T_END) { this._settle(this._tl.T_END); return; }
          if (this._anim) this._state(this._tl.frameAt(t)); else this._safeRender(t);
          if (this._by && !this._anim) { this._timer = setTimeout(loop, TICK); return; }   // 没有补间,线和「我」同一格写,写密一点
          this._timer = setTimeout(loop, this._anim ? (this.data.lite ? STATE_MS_LITE : STATE_MS) : sky ? SKY : TICK);
        };
        loop();
      };
      this._begin = begin;
      if (!this.data.img || this._imgReady) begin(); else if (this._quick) this._timer = setTimeout(begin, QUICK_IMG_MS * motionScale()); else this._timer = setTimeout(begin, (this._leg ? 1000 : 1200) * motionScale());   // 第六轮:最多等 1.2s 就开飞,不让黑幕干等
    },
    /** 起跑:从 t0 到 T_END 每 SAMPLE 取一帧,相机 / 标记 / 光圈 / 旗布 / 章间进度条各一次 this.animate(视图层自己插值,逻辑层不再逐帧发) */
    _animate(t0) {
      const tl = this._tl; const T = tl.T_END; const dur = Math.max(1, (T - t0) * this._ms);
      const W = this._W || 390; const H = this._H || 844; const top = this._top || 0.6; const pts = this._pts || [];
      const cam = []; const far = []; const mk = {}; const ring = []; const flag = []; const bar = [];
      const push = (k, v) => { (mk[k] || (mk[k] = [])).push(v); };
      const rm = this.data.reducedMotion; const step = !this._by ? SAMPLE : this._quick ? 16 : 25; const ts = []; const ds = [];
      for (let t = t0; ; t = Math.min(T, t + step)) {
        const f = tl.frameAt(t); const c = f.cam; const offset = +((t - t0) / (T - t0 || 1)).toFixed(5);
        ts.push(offset); ds.push(f.d); cam.push({ matrix3d: RF.camMatrix(c), offset }); far.push({ translate: shift(c, this._L, W, H), offset });
        const at = (q, sc, o = [0, 0]) => { const p = q && RF.project(c, q, W, H, top); return { matrix: p ? [sc, 0, 0, sc, +(p.x + o[0]).toFixed(1), +(p.y + o[1]).toFixed(1)] : [1, 0, 0, 1, -999, -999], offset }; };
        f.pin.forEach((p, i) => { push(i, at(pts[i + 1], p.sc)); (ring[i] || (ring[i] = [])).push({ scale: [p.rs, p.rs], opacity: p.ro, offset }); });
        push('s', at(pts[0], 1)); push('f', at(pts[pts.length - 1], 1)); push('m', at(f.me, 1, this._by ? this._by.me(t) : undefined));
        if (this._by) { const q = at(f.me, 1); q.matrix[3] = Math.max(0.001, BY.stem(this._by.me(t))); push('t', q); }   // 杆脚在线头上,长短跟抬起来多少
        const w = f.flag && !rm ? RF.flagWave(t - (this._leg ? 0 : tl.rideEnd)) : { sk: 0, sx: 1 };
        flag.push({ matrix: [w.sx, +(Math.tan(w.sk * Math.PI / 180) * w.sx).toFixed(4), 0, 1, 0, 0], offset });
        if (f.eta) bar.push({ scaleX: f.eta.k, offset });
        if (t >= T) break;
      }
      try {
        this.animate('.m3__cam', cam, dur); if (this._farOn()) this.animate('.m3__far', far, dur);
        Object.keys(mk).forEach((k) => this.animate('#mk' + k, mk[k], dur));
        if (this._by) this._segs.forEach((g, i) => { const k = BY.frames(g, ts, ds); if (k) this.animate('#sg' + i, k.map((q) => ({ translateX: +q[1].toFixed(1), offset: +q[0].toFixed(6) })), dur); });
        ring.forEach((r, i) => this.animate('#mkr' + i, r, dur));
        this.animate('#mkfc', flag, dur);
        if (bar.length) this.animate('.m3eta__bar', bar, dur);
        return true;
      } catch (e) { this._clearAnim(); return false; }
    },
    _farOn() { const f = (this.data.bleed || {}).far; return !!(f && f.tiny); },
    _clearAnim() {
      const sels = ['.m3__cam', '.m3__far', '#mkfc', '.m3eta__bar', '.m3lv__b', '#mks', '#mkf', '#mkm'];
      (this.data.pins || []).forEach((p, i) => sels.push('#mk' + i, '#mkr' + i)); if (this._by) sels.push('#mkt'); if (this._by) this._segs.forEach((g, i) => sels.push('#sg' + i));
      sels.forEach((sel) => { try { this.clearAnimation(sel); } catch (e) { /* 节点不在 */ } });
    },
    /** 落到时间线的 t(静态写出),再把动画收掉:先写静态、回调里清,中间不闪回首帧 */
    _settle(t) {
      this._stop();
      const anim = this._anim; this._anim = false;
      this._litD();
      try { this._render(this._tl.frameAt(t)); } catch (e) { this.setData({ blackOff: true }); }
      if (this._wk) { FS.stop(this._wk, t); this._wk = null; } else if (anim) this._clearAnim();
      if (this.data.imgHold) this.setData({ imgHold: false });
    },
    /** 烘好的底图加载失败:换成现画的街区,照常开飞 */
    onImgErr() {
      if (this._gone) return;
      const s = this.data.src || ''; const q = s.indexOf('?x-oss-process'); const r = this._L && this._L.remote;
      if (r && s !== r && !/^https?:/.test(s)) { this.setData({ src: r }); return; }   // 本地预取文件失效:退回网络地址
      if (q > 0) { this.setData({ src: s.slice(0, q) }); return; }   // 现缩不可用:退回原图一次
      this._imgFail = true; if (this.data.drawn) this.setData({ src: '' }); else this._street(); this.onImgLoad();
    },
    /** 现画街区(pages/playkit/utils/fly-street.js,按需异步载入,不占 pages/play 体积) */
    _street() {
      if ((this.data.card || {}).dice) { this.setData({ src: '', plain: true, pad: 'background:' + (PAD[this.data.look] || PAD.stardust) }); return; }   // 开了掷骰的:不编街道,一片底色加这一套自己的线和站
      try {
        const p = this._sp || (require.async && (this._sp = require.async('../../utils/fly-street.js')));
        if (p) p.then((x) => { if (this._gone) return; const s = x.bake(this._L, this.data.kind); if (s && (this._imgFail || !this.data.img)) this.setData({ src: s }); }).catch(() => {});
      } catch (e) { /* 分包异步载入不可用:留底色 */ }
    },
    /** 一帧出错不能把整段飞越停在黑幕上:出错就撤黑幕、继续下一帧 */
    _safeRender(t) {
      try { this._render(this._tl.frameAt(t)); } catch (e) { this.setData({ blackOff: true }); }
    },
    /** 底图好了(没有底图就是只有底色)、第一格也写好了 */
    _set() { if (this._held && (!this._film || this._first) && (this._imgReady || !(this.data.img || this.data.drawn))) this.triggerEvent('set', {}); },
    /** 真城市的首格解好了;首格、末格有一张坏了,还没开播就整段走动画 */
    onFilmLoad() { if (this._gone) return; this._first = true; this.setData({ filmUp: true }); this._set(); },
    onFilmErr() { if (this._gone) return; if (!this._film || this._vPlaying) return; if (this._vid) { this._vFail(); return; } this._film = false; this._vLater = null; this.setData({ film: false, filmA: '', filmB: '' }); this._set(); },
    onImgLoad() { if (this._gone) return; this._imgReady = true; this._set(); if (this._begin && !this._begun) { this._stop(); this._begin(); } },
    /** 对照截图:停在时间线的 t(ms) */
    seek(t) { if (!this._tl) return; this._fxDone = true; /* 对照截图不放彩纸 */ this._settle(t); },
    /** 跳过 / 截图 / 终帧 / 减弱动效:路线按 --d 落定 */
    _litD() { this._litByD = true; if (this.data.litMode !== 'byd') this.setData({ litMode: 'byd' }); },
    _stop() { if (this._timer) clearTimeout(this._timer); this._timer = null; },
    /** 时间线上的 t(ms):真实流逝 ÷ 慢放倍数 */
    _now() { return (Date.now() - this._t0) / (this._ms || 1); },
    _seekTo(t) { this._t0 = Date.now() - t * (this._ms || 1); },
    /** 点地图 / 右下角常驻「跳过」(r17 #6,c1 P1-5):收掉动画,直接落到终帧(全线俯视、各站点亮、读数 N / N),路线卡照常浮上。
     *  开场视频在播 → 直接当播完(收视频、落终帧、卡浮上);动画还没起跑也能跳(不再等开飞) */
    onSkip() {
      this._skip = true; if (this._vid) { this._vEnd(); return; }
      if (!this._tl || this.data.cardOn || this.data.legOn) return;
      this._begun = true; this._settle(this._tl.T_END); this.setData({ blackOff: true });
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
      if (!CF || this._fxDone || this._leg || (this.data.card && this.data.card.leg) || this.data.reducedMotion || this.data.lite) return;
      this._fxDone = true;
      this.setData({ fx: true }, () => this.createSelectorQuery().select('#flyFx').fields({ node: true, size: true }).exec((res) => {
        if (this._gone) return;
        const r = res && res[0]; const cv = r && r.node; if (!cv || !r.width) { this.setData({ fx: false }); return; }
        const dpr = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).pixelRatio || 2;
        cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
        const ctx = cv.getContext('2d'); const sc = CF.scene({ w: r.width, h: r.height, glow: this.data.glow, scale: MS.motionScale() });
        let id = null;
        this._freeFx = () => {
          if (id != null) {
            if (!cv.requestAnimationFrame) clearTimeout(id);
            else if (cv.cancelAnimationFrame) cv.cancelAnimationFrame(id);
          }
          cv.width = cv.height = 1;
          this._freeFx = null;
        };
        const t0 = Date.now();
        const frame = () => {
          if (this._gone) return;
          const more = sc.advance(Date.now() - t0); sc.render(ctx, dpr);
          if (more) id = cv.requestAnimationFrame ? cv.requestAnimationFrame(frame) : setTimeout(frame, TICK);
          else { id = null; this._freeFx(); this.setData({ fx: false }); }
        };
        frame();
      }));
    },
    /** 静态写出一帧:相机、标记、站钉弹跳 / 光圈、旗布、进度条都写成样式(截图 / 跳过 / 终帧 / 减弱动效,以及没有 this.animate 时的逐帧退路) */
    _render(f) {
      const c = f.cam;
      const W = this._W || 390; const H = this._H || 844; const top = this._top || 0.6;
      const mv = [];
      const at = (q, k, o = [0, 0]) => { const s2 = q && RF.project(c, q, W, H, top); mv.push('--x' + k + ':' + (s2 ? (s2.x + o[0]).toFixed(1) : -999) + 'px', '--y' + k + ':' + (s2 ? (s2.y + o[1]).toFixed(1) : -999) + 'px'); };
      const pts = this._pts || [];
      f.pin.forEach((p, i) => { mv.push('--p' + i + ':' + p.sc, '--rs' + i + ':' + p.rs, '--ro' + i + ':' + p.ro); at(pts[i + 1], i); });
      at(pts[0], 's'); at(pts[pts.length - 1], 'f'); at(f.me, 'm', this._by ? this._by.me(f.t) : undefined);
      if (this._by) { at(f.me, 't'); mv.push('--kt:' + BY.stem(this._by.me(f.t)).toFixed(1)); }
      if (f.flag && !this.data.reducedMotion) { const w = RF.flagWave(f.t - (this._leg ? 0 : this._tl.rideEnd)); mv.push('--fsk:' + w.sk + 'deg', '--fsx:' + w.sx); }
      const s = shift(c, this._L, W, H);
      this.setData({ cam: RF.camCss(c), farAt: this._farOn() ? 'transform:translate(' + s[0] + 'px,' + s[1] + 'px)' : '', mvars: mv.join(';'), vars: f.eta ? '--ek:' + f.eta.k : '' });
      this._state(f);
    },
    /** 离散状态:站点亮 / 读数 / 旗 / 卡 / 黑幕雾云 / 米数 / 线宽档;签名变了才发。轻震与彩纸也在这里 */
    _state(f) {
      const tl = this._tl; const t = f.t; const leg = this._leg;
      const pv = f.pin.map((p) => (p.on ? 'on' : '') + (p.pass ? ' pass' : '') + (p.next ? ' next' : ''));
      const pvars = '--s:' + sQ(f.cam.s) + (this._litByD ? ';--d:' + f.d.toFixed(1) : '');
      const sg = this._segs || []; let litN = 0; let swA = 0; let swB = 0;
      while (litN < sg.length && sg[litN].c + sg[litN].len <= f.d + 0.1) litN++;
      const litCur = litN < sg.length && f.d > sg[litN].c && (!this._by || this._litByD) ? litN : -1;
      if (!leg && sg.length && sg[0].sa != null) { while (swA < sg.length && t >= sg[swA].sb + 60) swA++; swB = swA; while (swB < sg.length && t >= sg[swB].sa) swB++; }
      const lvN = leg ? f.lvN : f.lvN + (this._first || 0) + (t >= tl.rideEnd ? 1 : 0);
      const eta = f.eta || { m: 0, min: 1 };
      const live = !!this._timer || this._anim;
      if (live && !leg && t >= tl.tweenEnd) this._celebrate(); // 拉回全线结束 = 原型 celebrate 的时刻
      if (lvN > (this._lastLv || 0)) {
        if (live && f.lvN > (this._lastBuzz || 0)) buzz();
        if (this._anim && !this._wk && this._lastLv) this._bump();
        this._lastLv = lvN;
      }
      this._lastBuzz = Math.max(this._lastBuzz || 0, f.lvN);
      // 到终点:原型 vibrate([10,50,10,50,30]) 随即被 chime(true,0) / 140ms 后 chime(true,.6) 打断,chime = vibrate(10)(业主 12-05 无提示音)→ 两下轻震
      if (live && !leg && !this._arrived && t >= tl.rideEnd) { this._arrived = true; buzz(); setTimeout(buzz, 140 * (this._ms || 1)); }
      const blackOff = leg || t >= tl.T_BLACK;
      const hazeOn = leg ? f.haze >= 0.999 : t >= tl.T_BLACK && t < tl.rideEnd;
      const cloudGo = t >= (tl.T_BLACK || 0);
      const lvOn = !leg && !this._by && t >= tl.T_BLACK && t < tl.rideEnd + 900;
      const etaOn = !!(f.eta && f.eta.o > 0 && t < tl.cardAt);
      const legOn = !!(f.legCard && f.legCard.on);
      const sig = [pvars, litN, litCur, swA, swB, pv.join(','), lvN, !!f.flag, !!f.card, blackOff, hazeOn, cloudGo, lvOn, etaOn, legOn, eta.m, eta.min].join('|');
      if (sig === this._sig) return;
      this._sig = sig;
      this.setData({
        pvars, litN, litCur, swA, swB, pinState: pv, lvN, flagOn: !!f.flag, cardOn: !!f.card, blackOff, hazeOn, cloudGo, lvOn, etaOn,
        legOn, etaM: eta.m, etaMin: eta.min,
      });
    },
    /** 读数跳一下(原型 lvBump .45s,1.5 → 1 带回弹):每过一站取样一次交给视图层 */
    _bump() {
      const k = []; for (let i = 0; i <= 9; i++) { const v = RF.bumpScale(i / 9); k.push({ scale: [v, v], offset: +(i / 9).toFixed(3) }); }
      try { this.animate('.m3lv__b', k, 450 * (this._ms || 1)); } catch (e) { /* 读数已收起 */ }
    },
  },
});
