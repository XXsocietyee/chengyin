// 章节翻转过场(2026-10-28 业主定稿原型 claude.ai/artifact/KKQJxLNAL3JSb5pYDF1xtb)。
// gate(l-play 2026-11-10,按业主批准的 proto/game gp-chapter-start / gp-chapter-end):
//   上一章做完 → 整屏「第 N 章完成」:本章照片渐入底色、星点锁成方块章节号、成功插图、三格数据滚上来、底部「下一站」;
//   点「下一站」照片与文字化成细粉尘往右上吹散,方块炸回星点,下一章的整屏浮现、星点再锁成下一个章节号。
//   章节开始 → 星点飞拢锁成金色方块章节号,章眉 / 章名 / 数据逐字解码,底部「读下去」;点它数字炸散回星点,交回正文。
//   l-icons 2026-11-11(业主批准 proto/icons ch-dot):章节号不再是方块,是外观主色的圆点点阵(格 11 · 点 4.6,带一道亮波);
//   开场屏章名下面多一枚圆点章节印(外环 44 点顺转、内环 28 点逆转、中间「章」字点阵);颜色读 utils/look-colors(= --lk-a / --lk-ink)。
//   通关的银色城瘾标志仍是方块。减少动态效果:圆点直接落位、章节印不转、没有亮波。
//   三棱锥不再用于章节门(业主「没有再画立方体」),只留给通关。
// finale:文字全部隐去 → 三棱锥越转越快、停在金色面 → 炸成碎片 + 银色方块波 → 方块拼成银色城瘾标志 → 才出主题名、合计与按钮。
const E = require('./engine');
const ambient = require('./ambient.js');
const PAPER = require('./paper-light.js');
// Skyline 不支持 this.animate(关键帧动画「仅 WebView 渲染引擎支持」,framework/view/animation.html;调用即抛 unimplemented)。
// 走原有的无动画分支(motion-scale.js noAnim):内容 / 按钮直接落到终态,不等动画回调
const NO_CANVAS_MS = 1500;
const LC = require('../../utils/look-colors.js');
const { stillScale, moveScale, pace } = require('../../../../utils/canvas-scale.js');
const RM = require('../../utils/reading-motion.js');   // 2026-11-21 阅读面提速:章节门 / 通关的计时都按阅读档
const COVER_MS = 1000;     // 封面淡满（WXSS .cf--gate 1s）。盖满了页面才撤路线地图
const CAP_MS = 1140;      // 封面的字从开始浮上到出齐：最后一行晚 .24s 起、走 .9s
const FIRST_HOLD_MS = 1600;   // 第一章：字出齐以后停这么久，自己往下走
const WALK_MS = 800;      // 第一章：章名从封面走到故事页章名的位置
const LAND_MS = 240;      // 走到以后多垫这么久再换成页面自己的那行：两行一模一样，看不出；画面慢一点也不会没走完就换
const LEAVE_WAIT_MS = 600;    // 这么久还没量到故事页的章名，就照旧淡出
const AUTO_GO_MS = 4000;   // 1.06:第一章三棱锥升起 + 章名浮现(约 1.1s)后再停一会儿,自动进正文
const G = require('../../utils/flip-gates.js');   // xfer-20261207:每种外观一道章节门 + 通关纪念卡(原型 gates.js / paper.js / finale.js)
/** 真机 Q107c:印章字按列排(flip-gates sealLayout 给字符串二维数组)。字可能重字,wx:key 不能用 *this;列 / 字都带位次 k */
const keyedSeal = (lay) => Object.assign({}, lay, { cols: (lay.cols || []).map((col, k) => ({ k, ch: col.map((c, i) => ({ k: i, c })) })) });
const flipData = require('../../utils/chapter-flip-data.js');
const { motionScale, ms: msScaled, noAnim } = require('../../utils/motion-scale.js');   // motion-finale-1210 慢放   // motion-gates-1210:章节门的计时、过渡、三棱锥转面也乘它
const { toList } = require('../../utils/kit-list.js');

const AW = 360, AH = 378;                 // 面图分辨率(与 250×262 的面同比例)
const NOISE = '░▒▓█▚▞■□';
const LOGO_SRC = '/images/cy_logo_mark.png';
const CARD_AT_MS = 600;                   // 炸开后多久立起通关卡(标题、合计、两枚按钮);原 3000,2026-11-21 提速(点一下即立起,见 onTap)
const CONFETTI_AFTER_CARD_MS = 2400;      // g20:卡立起来之后彩纸再撒多久
const IDLE_TICK_MS = 100;                  // L02-019:只剩星空闪烁时的画帧间隔
// 2026-11-11 D-46 业主「点了才能进」:取代 2026-09-24「章节门停一下自己进」。章节完成屏(原 END_HOLD_MS 5.2s)与开场屏(原 START_AUTO_MS 3.6s)都不再自动前进,只在玩家点「下一站」/「读下去」(或屏上任意处)时前进。
const DUST_MS = 600;                      // l-play:细粉尘吹散时长(refs2/chapter-end-dissolve);原 1300。画布装饰,不挡下一章开场
const COVER_H = 330;                      // 完成屏顶部照片高度(390 宽稿 px,与 .cf__cover 同值)
// 2026-12-14 业主「这一页不好,一点圣诞感都没有,背景还被切成两半」:圣诞颂歌的章节完成屏挂收尾页同一张业主 Figma 花环(OSS,不进包);
// 开发者工具截图时 harness 经 getApp().globalData.xmasEndBase 换成本机地址(同 pages/play/utils/xmas-end.js base)。
const XM_ART = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas-end/';
function xmGarland() {
  const b = getApp().globalData.xmasEndBase;
  return (b ? String(b).replace(/\/?$/, '/') : XM_ART) + 'card-garland.png';
}
const DOT = { cell: 11, r: 4.6, w: 330, h: 260, font: '800 236px sans-serif' };   // l-icons:圆点章节号(原型 dots.js chapter)
// x-fix2 L-3:离屏画布字形取样拿不到点(开发者工具 / 旧基础库的 OffscreenCanvas 不画字或 getImageData 失败)时,
// 章节号退回这套内置 5×7 点阵数字;否则屏上只剩章节印两圈橙点 = 验收看到的「一个糊掉的橙色圆环」。
const DIGITS = { 0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111',
  3: '11110000010000101110000010000111110', 4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110',
  6: '00110010001000011110100011000101110', 7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110',
  9: '01110100011000101111000010001001100' };
/** 内置点阵数字 → 与 gridPoints 同形的点({x,y,row}),在 w×h 的格子里居中,单元 = cell */
function digitPoints(text, w, h, cell) {
  const ds = String(text || '').split('').filter((c) => DIGITS[c]);
  if (!ds.length) return [];
  const cols = Math.floor(w / cell), rows = Math.floor(h / cell), span = ds.length * 6 - 1;
  const k = Math.max(1, Math.min(Math.floor(cols / span), Math.floor(rows / 7)));
  const x0 = Math.floor((cols - span * k) / 2), y0 = Math.floor((rows - 7 * k) / 2), out = [];
  ds.forEach((d, n) => {
    for (let r = 0; r < 7 * k; r++) for (let c = 0; c < 5 * k; c++) {
      if (DIGITS[d][Math.floor(r / k) * 5 + Math.floor(c / k)] !== '1') continue;
      const y = (y0 + r) * cell;
      out.push({ x: (x0 + n * 6 * k + c) * cell, y, row: y / h });
    }
  });
  return out;
}

function chars(text) { return Array.from(String(text || '')); }

function isLightHex(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return false;
  const n = parseInt(m[1], 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6;
}

Component({
  properties: {
    recapHost: { type: Boolean, value: false },   /* proto/sheetsB:宿主页面用 proto-sheets 画「这一趟」 */
    mode: { type: String, value: 'gate' },          // gate | finale
    autoGo: { type: Boolean, value: false },       // 1.06 圣诞颂歌第一章:开场屏放完自己进正文,不等点
    first: { type: Boolean, value: false },        // 第一章：不放按钮，自己往下走，章名走到故事页那一行（pages/play/utils/play-order.js）
    lead: { type: Boolean, value: false },         // 开了掷骰的每一章：离开时章名走到故事页那一行；按钮和等玩家点照旧
    to: { type: null, value: null },   // 故事页章名在哪 { left, top, width, height }；{} = 没有
    faces: { type: null, value: [] },              // [{ cover, style:'riso'|'engrave'|'gold', label, photos:[] }],三面
    endInfo: { type: Object, value: null },         // 上一章完成:{ number:'01', kicker, title, stats:[{v,k}] }
    endOnly: { type: Boolean, value: false },      // routes16 五轮:只放「上一章完成」;点了交回页面(先放章间路线卡,再放下一章开场)
    info: { type: Object, value: {} },              // 这一章 / 通关:{ kicker, title, desc, stats:[{v,k}] }
    reducedMotion: { type: Boolean, value: false },
    look: { type: Object, value: null, observer(v) {   // l-icons:{ style, palette, legacy },圆点章节号 / 章节印的颜色
      // 1219 R6 BUG-19:色板落到根上(cf--pal-white …),纪念卡按本色板的面配本色板的字
      const pal = String((v && v.palette) || '').toLowerCase().replace(/[^a-z]/g, '');
      const palCls = pal ? 'cf--pal-' + pal : '';
      if (palCls !== this.data.palCls) this.setData({ palCls });
    } },
    card: { type: Object, value: null },            // xfer-20261207 通关纪念卡:{ cover, kicker, chapters:[], photos:[], no }
  },
  data: { ambient: null, copy: null, quiet: false, cta: false, out: false, endCard: null, endIn: false, endOut: false, endStats: [], start: false, startIn: false,
    variant: 'dots', pre: false, knitIn: false, pyr: null, prism: null, pyrIn: false, cap: null, capIn: false, souvenir: null, souvenirOn: false, souvenirIn: false, souvenirBack: false,
    gp: null, fogView: null, boardView: null, sheet: null, tilt: '', recap: false, recapOn: false, knit: null, ms: 1, palCls: '', sky: false, line: null },
  observers: { to(v) { if (v && this._left) this._walk(v); } },
  lifetimes: {
    // xfer-gates:有外观的章节门像原型 .gate 一样先透明、再 1s 淡入(.on);老主题圆点门不变
    // motion-gates-1210:减少动态效果也走这一下淡入(只剩淡入,门内不动);--ms = 慢放倍数,WXSS 里的过渡时长乘它
    attached() {
      // Skyline:根节点改相对宿主绝对定位(宿主由页面铺满并给层级,同 route-fly);WebView 不加类,版式不变
      if (this.renderer === 'skyline') this.setData({ sky: true });
      const v = G.variantFor(this.data.look);
      if (this.data.mode === 'gate' && v !== 'dots') this.setData({ variant: v, pre: true, ms: motionScale() });
    },
    ready() {
      // 画布查询在 Skyline 开发者工具里不回调;1.5s 没回就按无画布起门,门与「开始阅读」不等画布
      (this._timers = this._timers || []).push(setTimeout(() => { if (!this._gone && !this._booted) this._noCanvas(); }, NO_CANVAS_MS));
      this.createSelectorQuery().select('#cf').fields({ node: true, size: true }).exec((res) => {
        const item = res && res[0];
        if (this._gone || this._booted) return;
        if (!item || !item.node) { this._noCanvas(); return; }
        this._booted = true;
        const info = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()) || {};
        const W = item.width, H = item.height, cv = item.node;
        this._cv = cv; this._ctx = cv.getContext('2d'); this._dpr = 0;
        this._W = W; this._H = H; this._S = W / 390;
        this._size(this.data.reducedMotion); this._pace = pace(() => this._size(), this.data.lead);
        this._safeB = info.safeArea && info.screenHeight ? Math.max(0, info.screenHeight - info.safeArea.bottom) : 0;
        this._cx = W / 2; this._cy = H * 0.333;
        this._t0 = Date.now();
        this._v = G.variantFor(this.data.look);
        if (this._v !== 'dots') this.setData({ variant: this._v });
        if (this.data.pre) (this._timers = this._timers || []).push(setTimeout(() => { if (!this._gone) this.setData({ pre: false }); }, 30));   // 减动效也要淡入,不走 _at 的 0ms
        this._initWorld();
        this._loadFaces();
        if (this.data.mode === 'finale') this._finale(); else this._gate();
        if (!this.data.reducedMotion) this._loop();
        else this._paint(Date.now());
      });
    },
    detached() { this._gone = true; this._clear(); this._tiltStop(); (this._ambTimers || []).forEach(clearTimeout); this._free(); },
  },
  /* r17-L07(c5 P1-5):切后台 / 锁屏 / 打开相机时停掉画布主循环(含 0.1s 空闲帧)与陀螺仪,回来再接上;
     原来只在 detached 收,后台一直在画、一直在采样。官方自定义组件 pageLifetimes(developers.weixin.qq.com/miniprogram/dev/framework/custom-component/lifetimes.html) */
  pageLifetimes: {
    hide() {
      if (this._gone) return;
      this._hidLoop = !!(this._raf || this._slowT);
      if (this._raf && this._cv && this._cv.cancelAnimationFrame) this._cv.cancelAnimationFrame(this._raf);
      clearTimeout(this._slowT); this._raf = 0; this._slowT = 0;
      this._hidTilt = !!this._tiltOn;
      this._tiltStop();
    },
    show() {
      if (this._gone) return;
      if (this._hidLoop && this._cv && !this.data.reducedMotion) this._loop();
      if (this._hidTilt) this._tiltStart();
      this._hidLoop = this._hidTilt = false;
    },
  },
  methods: {
    noop() {},
    /** 画布节点拿不到(Skyline 下开发者工具不支持 canvas、或真机画布初始化失败)时:门照样淡入,章首文字与「开始阅读」照常出,只是没有画布上的粒子 / 章节号。
     *  原先这里直接 return,.cf--gate.is-pre 的 opacity:0 永远不撤,整屏透明层盖住页面、点不出去(死路)。 */
    _noCanvas() {
      if (this._booted) return;
      this._booted = true;
      const info = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()) || {};
      const W = Number(info.windowWidth) || 390, H = Number(info.windowHeight) || 844;
      this._W = W; this._H = H; this._S = W / 390; this._cx = W / 2; this._cy = H * 0.333; this._t0 = Date.now();
      this._safeB = info.safeArea && info.screenHeight ? Math.max(0, info.screenHeight - info.safeArea.bottom) : 0;
      this._v = G.variantFor(this.data.look);
      if (this._v !== 'dots') this.setData({ variant: this._v });
      if (this.data.pre) (this._timers = this._timers || []).push(setTimeout(() => { if (!this._gone) this.setData({ pre: false }); }, 30));
      try { if (this.data.mode === 'finale') this._finale(); else this._gate(); } catch (e) { this.setData({ cta: true }); }
    },
    _clear() {
      (this._timers || []).forEach(clearTimeout); this._timers = [];
      clearInterval(this._decodeTimer); this._decodeTimer = 0;
      clearTimeout(this._knitAuto); this._knitAuto = 0;
      if (this._cv && this._raf) this._cv.cancelAnimationFrame(this._raf);
      this._raf = 0;
      clearTimeout(this._slowT); this._slowT = 0;
    },
    /** routes16 perf 第六轮:卸载时把画布缩到 0、图解掉、数组放掉 —— 原来只清定时器,整屏画布 / 每章封面原图 / 离屏卡面要等 GC 才还(原生内存一直涨) */
    _free() {
      const z = (c) => { try { if (c && c.width) { c.width = 0; c.height = 0; } } catch (e) { /* 已释放 */ } };
      const un = (im) => { try { if (im) im.src = ''; } catch (e) { /* 已释放 */ } };
      z(this._cv); (this._art || []).forEach((a) => z(a && a.canvas)); (this._offs || []).forEach(z); this._offs = []; this._brush = this._fog = null;
      (this._covers || []).forEach(un); un(this._logo);
      (this._sprites || []).forEach((list) => (list || []).forEach((sp) => un(sp && sp.img)));
      this._cv = null; this._ctx = null; this._logo = null;
      this._art = []; this._covers = []; this._sprites = []; this._stars = []; this._tiles = []; this._dust = null; this._fine = [];   /* 尘场同 _initWorld:收掉是 null,[] 是真值会被门模式拿去画 */
    },
    _at(fn, ms) { (this._timers = this._timers || []).push(setTimeout(() => { if (!this._gone) fn(); }, this.data.reducedMotion ? 0 : ms)); },

    // ---------- 世界状态 ----------
    _initWorld() {
      const W = this._W, H = this._H;
      this._stars = Array.from({ length: 120 }, () => ({ x: Math.random() * W, y: 40 + Math.random() * (H - 80), r: 0.5 + Math.random() * 1.1, p: Math.random() * 6.28, s: 0.6 + Math.random() * 1.6 }));
      this._tiles = []; this._sparks = []; this._shards = []; this._waves = []; this._confetti = [];
      this._rot = 0; this._turn = null; this._scene = { a: 0, k: 0.86, from: 0, t0: 0, show: false };
      this._shineT = 0; this._flash = 0; this._flare = 0; this._shakeT = 0; this._confettiUntil = 0;
      this._art = []; this._sprites = []; this._dust = null; this._fine = []; this._covers = [];   /* 1219 R5:尘场没生成前是 null —— [] 是真值,门模式第一帧就拿它去画(undefined is not iterable) */
      this._dotShineT = 0;
    },
    /* 每块都记着,离开时一起还 */
    _off(w, h) { const c = wx.createOffscreenCanvas({ type: '2d', width: w, height: h }); (this._offs = this._offs || []).push(c); if (this._gone) c.width = c.height = 0; return c; },
    _drop(c) { const i = (this._offs || []).indexOf(c); if (i >= 0) this._offs.splice(i, 1); c.width = c.height = 0; },

    /** 面图:章节封面 → 灰度 → 印刷处理 → 外框/内框/标签。封面缺失或加载失败时用渐变灰度,面仍是设计过的样子。 */
    _loadFaces() {
      // L02-018
      if (this.data.mode !== 'finale' && this._v !== 'pyramid') {
        const f = toList(this.data.faces)[0];
        if (!f || !f.cover) return;
        const img = this._off(4, 4).createImage();
        img.onload = () => { if (this._gone) img.src = ''; else this._covers[0] = img; };
        img.src = f.cover;
        return;
      }
      toList(this.data.faces).slice(0, 3).forEach((f, i) => {
        const style = E.STYLES[f.style] ? f.style : 'riso';
        const render = (img) => {
          if (this._gone) return;
          const oc = this._off(AW, AH), g = oc.getContext('2d');
          let G;
          if (img && this.data.mode !== 'finale') {
            // parity-20261207 原型 gatePyramid:章节门三面就是章节照片本身(彩色、铺满),不做丝网 / 线刻印刷处理
            const s = Math.max(AW / img.width, AH / img.height);
            g.drawImage(img, (AW - img.width * s) / 2, (AH - img.height * s) / 2, img.width * s, img.height * s);
            this._art[i] = { canvas: oc, style: 'photo' };
            return;
          }
          if (img) {
            const s = Math.max(AW / img.width, AH / img.height);
            g.drawImage(img, (AW - img.width * s) / 2, (AH - img.height * s) / 2, img.width * s, img.height * s);
            G = E.grayOf(g.getImageData(0, 0, AW, AH).data, AW * AH);
          } else {
            G = new Float32Array(AW * AH); for (let p = 0; p < G.length; p++) G[p] = 0.25 + 0.6 * ((p / AW) / AH);
          }
          E.STYLES[style].paint(g, G, AW, AH);
          E.paintFrame(g, AW, AH, E.STYLES[style].edge, f.label || '');
          this._art[i] = { canvas: oc, style };
        };
        const host = this._off(4, 4);
        if (!f.cover) { render(null); return; }
        const img = host.createImage();
        img.onload = () => { if (this._gone) { img.src = ''; return; } this._covers[i] = img; render(img); };
        img.onerror = () => render(null);
        img.src = f.cover;
        // 线刻面上漂浮的老照片:这一章节点自己的照片,最多 3 张。
        // parity-20261207:空数组经组件属性传进来会变成 {}(开发者工具实测),.slice 抛错 → 整道星尘门黑屏;只认真数组
        if (style === 'engrave') (Array.isArray(f.photos) ? f.photos : []).slice(0, 3).forEach((url, k) => {
          const ph = host.createImage();
          ph.onload = () => { if (this._gone) { ph.src = ''; return; } (this._sprites[i] = this._sprites[i] || []).push({ img: ph, k }); };
          ph.src = url;
        });
      });
    },

    // ---------- 流程 ----------
    _gate() {
      const end = this.data.endInfo;
      if (end && end.number) {
        // 上一章完成 = 整屏(照片 + 方块章节号 + 成功插图 + 三格数据 + 下一站),等玩家点「下一站」后化成粉尘,再浮现下一章开场。
        this._stage = 'end';
        this._rot = 0;
        const rows = (end.rows || []).slice(0, 3);
        if (this.data.endOnly && this.data.look && this.data.look.dice && this._v !== 'dots' && this._v !== 'knit') { this._endGate(end, rows); return; }
        // 圣诞颂歌(星尘 · 圣诞外观):整屏一张底(本章插画虚化)+ 花环 + 挂球里的本章插画;不出圆点章节号、不出「下一站」那行字。xm = 花环图地址
        const xm = this._v === 'knit' ? xmGarland() : '';
        this.setData({
          endCard: { kicker: end.kicker || '', title: end.title || '', cover: end.cover || '', next: xm ? '' : end.next || '', reward: end.reward || '', badge: end.badge || '', xm },
          endStats: rows.filter((r) => !(end.badge && r.k === '用时')).map((r) => ({ k: r.k, v: String(r.v) })),   // 有徽章(圣诞)不出跑表
        });
        this._at(() => this.setData({ endIn: true }), 40);
        if (this._ctx && !xm) this._assemble({ text: end.number, top: 96 * this._S, dots: true });
        // 读数直接显示本局真值，卡片照常入场，避免把动画起始的零误认为完成结果。
        // D-46:完成屏不再自己溶解,等玩家点「下一站」(onTap)。
      } else {
        this._toStart(false);
      }
    },
    /** 掷骰局的「第 N 章完成」:章号就用这一套开场的那一种(三棱锥 / 毛笔竖写 / 大数字 / 站牌点阵),字和按钮也是开场那一组;进出同开场。
     *  三棱锥正对的是刚走完这一章的图;点哪里都走(根节点 onTap) */
    _endGate(end, rows) {
      const n = parseInt(end.number, 10) || 1, f = toList(this.data.faces), pyr = this._v === 'pyramid';
      if (pyr || this._ctx) this._gateIntro(pyr ? { number: '01', faces: [f[0], f[0], f[1]] } : { number: end.number });
      this.setData({ cap: { end: true, k: (end.kicker || '').replace(/^第 (\d+) 章/, (_, n) => '第' + G.chineseNo(n) + '章'), t: end.title || '', d: end.reward ? '奖励 · ' + end.reward : '', go: end.next ? '去下一站 ' + end.next : '' }, endStats: rows.map((r) => ({ k: r.k, v: String(r.v) })) });
      this._at(() => this.setData({ capIn: true }), msScaled(G.captionAt(this._v, pyr ? 1 : n)));
      this._at(() => { this._full = true; }, 30 + msScaled(COVER_MS));   // 盖满了：页面在底下铺下一章（play-order.js _orderCover）
    },
    /** 章节开始屏:星点锁成方块章节号(序章没有数字),章眉 / 章名 / 说明 / 数据逐字解码,「读下去」亮起;点了才进。 */
    _toStart(fromEnd) {
      if (this._stage === 'start' || this._gone) return;
      const info = this.data.info || {};
      // 圣诞(原型 xmStart):第一章先出针织开场,翻走以后才是门;门本身就是星尘三棱锥
      if (this._v === 'knit' && this.data.mode === 'gate') {
        if ((parseInt(info.number, 10) || 0) <= 1 && !this._knitDone) { this._knitOpen(info); return; }
        this._v = 'pyramid'; this.setData({ variant: 'pyramid', knitIn: false, knit: null });
      }
      this._stage = 'start';
      if (info.number && (this._ctx || this._v === 'pyramid')) this._gateIntro(info);   // 三棱锥是 CSS 3D,没画布也起(只有尘要画布)
      this.setData({ start: true });
      // parity-20261207:有外观的章节门用原型的章首(gates.js gateCaption):第N章 · M 站 / 章名 / 说明 / 开始阅读;出现时刻跟原型每道门一致
      if (this.data.mode === 'gate' && this._v !== 'dots' && !info.book) {
        const n = parseInt(info.number, 10) || 0, st = (info.stats || []).find((x) => x && x.k === '站');
        this.setData({ cap: { k: (n ? '第' + G.chineseNo(n) + '章' : '序章') + (st ? ' · ' + st.v + ' 站' : ''), t: info.title || '', d: info.desc || '' } });
        this._at(() => this.setData({ capIn: true }), msScaled(G.captionAt(this._v, n)));
      }
      if (info.number && !this.data.cap) ambient.start(this, { cx: this._cx, cy: this._cy });   /* 细节打磨 S2:章节号背后的光晕呼吸与星尘 */
      this._at(() => this.setData({ startIn: true }), 40);
      this._decode(info, fromEnd ? RM.READ_RISE_MS : RM.READ_STAGGER_MS);   // 原 500 / 300;2026-11-22 业主:章节印(底部转圈的点阵圆)整个去掉
      this._at(() => this.setData({ cta: true }), fromEnd ? RM.READ_TRANSITION_MS : RM.READ_RISE_MS);   // 原 1100 / 900;按钮一出现就能点,屏上任意处本来就能点
      if (this.data.autoGo && this.data.mode === 'gate' && !fromEnd) (this._timers = this._timers || []).push(setTimeout(() => { if (!this._gone) this._continue(); }, AUTO_GO_MS));
      if ((this.data.first || this.data.lead) && this.data.mode === 'gate') this._firstClock(info);
      // D-46:开场屏不再自己进正文,等玩家点「读下去」(onTap → _continue)。第一章例外。
    },
    _finale() {
      this._stage = 'finale';
      // xfer-gates 原型 finale.js:有外观的通关直接是纪念卡转着落下(没有三棱锥炸开 / 彩纸);老主题仍走银色城瘾标志
      if (this._souvenirOn()) { this._showSouvenir(); return; }
      if (this.data.reducedMotion) {      // 减弱动态:不转不炸,直接落到终态
        this._assembleLogo(true);
        this.setData({ cta: true });
        this._decode(this.data.info, 0);
        return;
      }
      this.setData({ quiet: true });
      this._rot = 120;
      this._showScene();
      // 2026-11-21 提速:原 420 → 转 1500 → 回 560 → 420 才炸(≈2.9s),现 ≈1.1s;途中点一下直接落到通关卡(onTap → _skipFinale)
      this._at(() => this._turnTo(this._rot + 1080, 600, E.easeInCubic, () => {
        this._turnTo(1320, 240, E.easeOutBack, () => {
          this._rot = 240; this._flare = Date.now();
          this._at(() => this._explode(), 120);
        });
      }), 120);
    },
    _explode() {
      const q = E.faceQuad(2, 240, this._cx, this._cy, this._S);
      this._scene.show = false; this._scene.a = 0;
      this._flash = Date.now();
      this._makeShards(q);
      for (let w = 0; w < 3; w++) this._waves.push({ x: this._cx, y: this._cy, life: -w * 7, max: 44 });
      for (let i = 0; i < 90; i++) { const a = Math.random() * 6.283, s = 2 + Math.random() * 7; this._sparks.push({ x: this._cx, y: this._cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, life: 0, max: 50 + Math.random() * 70, g: 1 }); }
      this._burstConfetti(70);
      // g20 第三轮(业主「彩纸要回来,通关卡留着」):彩纸原来 2.6 秒就停撒、通关卡 3 秒才出,卡一立起来屏上就只剩零星几片。
      // 改成一直撒到卡出来之后 CONFETTI_AFTER_CARD_MS,卡和彩纸同屏;片子、颜色、下落都不变。
      this._confettiUntil = Date.now() + CARD_AT_MS + CONFETTI_AFTER_CARD_MS;
      if (this._souvenirOn()) this._at(() => this._showSouvenir(), 240);
      else this._at(() => this._assembleLogo(false), 240);
      this._at(() => { this.setData({ quiet: false, cta: true }); this._decode(this.data.info, 0); ambient.start(this, { cx: this._cx, cy: this._cy, rays: true }); }, CARD_AT_MS);   /* 细节打磨 S3:通关卡背后的光芒与光晕 */
    },
    /** 第一章：盖满了记下来（_full，页面看见了才撤地图），第一章字出齐再停一会儿自己走，别的章等玩家点 */
    _firstClock(info) {
      const full = this.data.variant === 'dots' ? 0 : 30 + msScaled(COVER_MS), rm = this.data.reducedMotion;
      const text = this.data.cap && !rm ? msScaled(G.captionAt(this._v, parseInt(info.number, 10) || 0) + CAP_MS) : 0;
      const at = (fn, ms) => (this._timers = this._timers || []).push(setTimeout(() => { if (!this._gone) fn(); }, ms));
      at(() => { this._full = true; if (this._want) this._continue(); }, full);
      if (this.data.first) at(() => this._continue(), Math.max(full, text) + FIRST_HOLD_MS);
    },
    /** 封面上的章名走到故事页那一行：换成同字号的一行，从封面的位置起步，只动 transform */
    _walk(to) {
      if (!this._left || this._walked) return;
      this._walked = true; clearTimeout(this._wait);
      if (!to.width) { this._fade(); return; }
      this.createSelectorQuery().select('.cf__ct, .cf__book-t').boundingClientRect((r) => {
        if (this._gone) return;
        if (!r || !r.height) { this._fade(); return; }
        const dice = !!(this.data.look && this.data.look.dice), k = r.height / to.height * (dice ? 1.2 / 1.3 : 1), s = k > 0.7 && k < 2 ? k : 1, dy = dice ? (r.height - to.height * s) / 2 : 0, at = 'left:' + to.left + 'px;top:' + to.top + 'px;width:' + to.width + 'px;--ms:' + this.data.ms + ';transform:';
        this.setData({ line: { t: (this.data.cap || {}).t || (this.data.info || {}).title || '', style: at + 'translate(' + (r.left - to.left) + 'px,' + (r.top - to.top + dy) + 'px) scale(' + s + ')', go: false } }, () => {
          this._at(() => {
            this.setData({ 'line.style': at + 'translate(0px,0px) scale(1)', 'line.go': true, out: true });
            this._at(() => this.triggerEvent('continue'), msScaled(WALK_MS) + LAND_MS);
          }, 34);
        });
      }).exec();
    },
    _fade() {
      if (this.data.first || this.data.lead || (this.data.endOnly && this.data.look && this.data.look.dice)) this.triggerEvent('bare');   // 底下的章名先露，淡掉的时候屏上一直有字
      this.setData({ out: true });
      // xfer-gates:外观门照原型 .gate.out 淡出 .8s、900ms 后撤下;老主题圆点门仍按阅读档
      this._at(() => this.triggerEvent('continue'), this._v && this._v !== 'dots' ? msScaled(900) : RM.READ_TRANSITION_MS);   // 原 420
    },
    /** 「读下去」/ 点任意处:方块炸散回星点,整屏淡出,交回正文(通关过场不走这里)。 */
    _continue() {
      if (this._left || this.data.mode !== 'gate') return;
      if ((this.data.first || this.data.lead) && !this._full) { this._want = true; if (this.data.cap) this.setData({ capIn: true }); return; }   // 还没盖满就点了：盖满再走，底下不透出地图
      this._left = true; ambient.stop(this); if (this._scene) this._scene.show = false; this._brush = null; this._board = null; this._dust = null;
      (this._timers || []).forEach(clearTimeout); this._timers = [];
      clearInterval(this._decodeTimer); this._decodeTimer = 0;
      this._scatter();
      if (!(this.data.first || this.data.lead) || this.data.reducedMotion) { this._fade(); return; }
      if (this.data.to) { this._walk(this.data.to); return; }   // 盖满那会儿就量好了
      this._wait = setTimeout(() => { if (!this._gone && !this._walked) { this._walked = true; this._fade(); } }, LEAVE_WAIT_MS);   // 页面把故事页章名的位置从 to 递过来就走
    },
    /** 点任意处:章节完成屏 → 立刻吹散并浮现下一章开场;开场屏 → 进正文。通关过场中途不响应,等按钮出来。 */
    onTap() {
      if (this.data.mode === 'finale') { this._skipFinale(); return; }
      if (this.data.mode !== 'gate') return;
      if (this._stage === 'end' && this.data.endOnly) { this._continue(); return; }
      if (this._stage === 'end') { (this._timers || []).forEach(clearTimeout); this._timers = []; this._dissolve(); return; }
      if (this._stage === 'dissolve') return;
      if (this._stage === 'knit') { this._knitLeave(); return; }
      this._continue();
    },
    /** 通关过场途中点一下:不等转完 / 炸完,直接落到通关卡(标志拼好、文字落定、按钮可点);卡已立起时不响应。 */
    _skipFinale() {
      if (this._stage !== 'finale' || this.data.cta || this._gone) return;
      (this._timers || []).forEach(clearTimeout); this._timers = [];
      if (this.data.souvenir) { this.setData({ souvenirIn: true, cta: true }); return; }   // xfer-gates:纪念卡途中点一下 = 卡直接落定、按钮出来
      this._turn = null; this._scene.show = false;
      this._assembleLogo(true);
      this._confettiUntil = Date.now() + CONFETTI_AFTER_CARD_MS;
      this.setData({ quiet: false, cta: true });
      this._decode(this.data.info, 0);
      ambient.start(this, { cx: this._cx, cy: this._cy, rays: true });
    },
    /** 圣诞章末的花环图到了才落下(第一次要等 OSS;之后有缓存,几乎同时) */
    onXmArt() { if (this._stage === 'end') this.setData({ 'endCard.lit': true }); },
    onEndCoverErr() {
      if (this._stage === 'end' && this.data.endCard && !this.data.endCard.xm) this.setData({ 'endCard.cover': '' });
    },
    /** 本章插画载不到(测试机没有 OSS):底与挂球一起退回纯夜蓝 + 金星,不留一只空球 */
    onXmCoverErr() { if (this._stage === 'end') this.setData({ 'endCard.cover': '' }); },
    /** 完成屏化成细粉尘:照片按像素取色成 1–2px 的粉尘,从右上角开始、带湍流往右上吹散;文字同步吹走;方块炸回星点。减弱动态时直接切。 */
    _dissolve() {
      if (this._stage !== 'end' || this._gone) return;
      this._stage = 'dissolve';
      const go = () => { this._stage = 'end-done'; this.setData({ endCard: null, endOut: false, endStats: [] }); this._toStart(true); };
      if (this.data.reducedMotion) { go(); return; }
      if (!this.data.endCard.xm && this._ctx) { this._spawnFineDust(); this._scatter(); }   // 没有画布(_noCanvas)就只淡出   // 圣诞:没有顶部照片和圆点章节号可吹散,整屏淡出、花环收回
      this.setData({ endOut: true });
      this._at(go, RM.READ_TRANSITION_MS);   // 原 1100
    },
    /** 粉尘:照片缩到 cols×rows 取色(没有照片时用底色上的灰),每格一粒,延迟按「右上先走」排;每粒 1–2px,带正弦湍流,边飞边淡边变小。 */
    _spawnFineDust() {
      const W = this._W || 390, S = this._S || 1, h = COVER_H * S, img = (this._covers || [])[0];
      const level = Number(((typeof wx !== 'undefined' && wx.getDeviceInfo) ? wx.getDeviceInfo() : {}).benchmarkLevel);
      const cols = level > 0 && level < 20 ? 36 : 56, rows = Math.max(8, Math.round(cols * h / W));
      let px = null;
      if (img) {
        try {
          const oc = this._off(cols, rows), g = oc.getContext('2d');
          const sc = Math.max(cols / img.width, rows / img.height);
          g.drawImage(img, (cols - img.width * sc) / 2, (rows - img.height * sc) / 2, img.width * sc, img.height * sc);
          px = g.getImageData(0, 0, cols, rows).data;
          this._drop(oc);
        } catch (e) { px = null; }
      }
      const cw = W / cols, ch = h / rows, now = Date.now(), P = [];
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        if (Math.random() < 0.35) continue;
        const q = (j * cols + i) * 4;
        const col = px ? 'rgb(' + px[q] + ',' + px[q + 1] + ',' + px[q + 2] + ')' : E.PAL.dissolve[(i + j) % E.PAL.dissolve.length];
        P.push({ x: i * cw + Math.random() * cw, y: j * ch + Math.random() * ch, c: col, seed: Math.random() * 6.28, sp: 0.6 + Math.random() * 1.4,
          born: now + (1 - i / cols) * 420 + (j / rows) * 300 + Math.random() * 160, s: (0.9 + Math.random() * 1.3) * S });
      }
      this._fine = P;
    },
    _drawFineDust(ctx, now) {
      if (!this._fine.length) return;
      this._fine = this._fine.filter((p) => {
        const t = (now - p.born) / DUST_MS;
        if (t < 0) { ctx.globalAlpha = 1; ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, p.s, p.s); return true; }
        if (t > 1) return false;
        const e = 1 - Math.pow(1 - t, 2), el = now - p.born;
        const wob = Math.sin(p.seed + el / 180) * 6 * t * this._S;
        const dx = (26 + p.sp * 60) * e * this._S + wob, dy = -(14 + p.sp * 40) * e * this._S + Math.cos(p.seed * 2 + el / 220) * 5 * t * this._S;
        ctx.globalAlpha = Math.max(0, 1 - t * 1.05); ctx.fillStyle = p.c;
        const s = p.s * (1 - t * 0.5);
        ctx.fillRect(p.x + dx, p.y + dy, s, s);
        return true;
      });
      ctx.globalAlpha = 1;
    },
    onSave() { this.triggerEvent('save'); },
    onClose() { this.triggerEvent('continue'); },
    /** 「看这一趟的记录」:有结算内容就升起底部弹层(原型 recapSheet),没有就照旧进下一屏 */
    onRecap() {
      if (this.data.recapHost) { this.triggerEvent('recap', { k: 'recap' }); return; }   /* proto/sheetsB:宿主接了 bind:recap 就交给页面的 proto-sheets(本外观底部卡) */
      if (!(this.data.sheet && this.data.sheet.show)) { this.triggerEvent('continue'); return; }
      this.setData({ recap: true }, () => this._at(() => this.setData({ recapOn: true }), 30));
    },
    onRecapClose() { this.setData({ recapOn: false }); this._at(() => this.setData({ recap: false }), 380); },

    // ---------- 文字逐字解码(三棱锥转动时,标题、说明、数据从左到右一格格换上) ----------
    _decode(info, delay) {
      if (!info) return 0;
      const C = RM.READ_CHAR_MS, G = RM.READ_STAGGER_MS, NOISE_MS = 60;   // 2026-11-21:原每字 22 / 38 / 14ms、行距 60、乱码 150ms
      const fields = [['k', info.kicker, C], ['t', info.title, C], ['d', info.desc, C]];
      const stats = (info.stats || []).filter((s) => s && s.v !== '' && s.v != null);
      const plan = { k: [], t: [], d: [], stats: stats.map((_, j) => ({ j, v: [], k: [] })) };
      const jobs = [];
      fields.forEach(([key, text, step], f) => chars(text).forEach((c, i) => jobs.push({ set: (v) => { v.i = i; plan[key][i] = v; }, c, at: delay + f * G + i * step })));   // 真机 Q107c:每字带位次 i 作 wx:key(原 wx:key="index" 取 item.index,全是 "",45ms 一刷满屏重复 key 告警)
      stats.forEach((s, j) => {
        chars(s.v).forEach((c, i) => jobs.push({ set: (v) => { v.i = i; plan.stats[j].v[i] = v; }, c, at: delay + 3 * G + j * G + i * C }));
        chars(s.k).forEach((c, i) => jobs.push({ set: (v) => { v.i = i; plan.stats[j].k[i] = v; }, c, at: delay + 4 * G + j * G + i * C }));
      });
      const endAt = jobs.reduce((m, j) => Math.max(m, j.at + NOISE_MS), 0);
      clearInterval(this._decodeTimer);
      const start = Date.now(), reduced = this.data.reducedMotion;
      // L02-110(业主 2026-11-24 默认 A):开了角色的主题显示书页式章首,逐字解码那组字不渲染 —— 直接落终态,不起 45ms 计时器;
      // 返回的时长照旧,后面按钮出现的节奏不变
      const settle = reduced || !!info.book;
      const step = () => {
        if (this._gone) { clearInterval(this._decodeTimer); this._decodeTimer = 0; return; }
        const t = settle ? 1e9 : Date.now() - start;
        let pending = 0;
        jobs.forEach((j) => {
          if (t < j.at) { j.set({ c: '', n: 1 }); pending++; }
          else if (t < j.at + NOISE_MS && j.c !== ' ') { j.set({ c: NOISE[Math.random() * NOISE.length | 0], n: 1 }); pending++; }
          else j.set({ c: j.c, n: 0 });
        });
        this.setData({ copy: plan });
        if (!pending) { clearInterval(this._decodeTimer); this._decodeTimer = 0; }
      };
      step();
      if (!settle) this._decodeTimer = setInterval(step, 45);
      return reduced ? 0 : endAt;
    },

    // ---------- 方块(参考 2:星点飞拢锁进方格) ----------
    _mask(w, h, draw) {
      const oc = this._off(w, h), g = oc.getContext('2d');
      g.fillStyle = '#fff';   /* ds-ok 取样遮罩,不上屏 */
      draw(g, w, h);
      const d = g.getImageData(0, 0, w, h).data;
      this._drop(oc);
      return d;
    },
    _assemble({ text, silver, cell, tile, w, h, top, draw, dots }) {
      const S = this._S;
      if (dots) { w = w || DOT.w; h = h || DOT.h; cell = cell || DOT.cell; tile = tile || DOT.r * 2; }
      w = w || 330; h = h || 250; cell = cell || 9;
      let mask = null;
      try {
        mask = this._mask(w, h, draw || ((g) => {
          g.font = dots ? DOT.font : '800 238px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + (dots ? h * 0.04 : 10));
        }));
      } catch (e) { mask = null; }
      const ox = this._cx - (w * S) / 2, oy = (top != null ? top : this._cy - h / 2 - 20) ;
      let grid = mask ? E.gridPoints(mask, w, h, cell, 0, 0) : [];
      if (!grid.length && dots) grid = digitPoints(text, w, h, cell);   // x-fix2 L-3
      const pts = grid.map((p) => ({ x: ox + p.x * S, y: oy + p.y * S, row: p.row }));
      const now = Date.now(), M = silver ? E.PAL.silver : E.PAL.gold, lk = dots ? this._colors() : null;
      const onLight = !!silver && isLightHex(this._colors().bg);   // 浅色外观:银色标志落在浅底上发白,改用外观墨色
      while (this._tiles.length < pts.length) { const st = this._stars[Math.random() * this._stars.length | 0]; this._tiles.push({ x: st.x, y: st.y, vx: 0, vy: 0, sz: 1.4 }); }
      this._tiles.length = pts.length;
      this._tiles.forEach((t, i) => {
        const p = pts[i], shade = dots ? 1 - p.row * 0.25 + (Math.random() - 0.5) * 0.1 : (silver ? 1.04 - p.row * 0.34 : 1 - p.row * 0.22) + (Math.random() - 0.5) * (silver ? 0.16 : 0.12);
        t.loose = 0; t.tx = p.x; t.ty = p.y; t.tsz = (tile || 7.4) * S; t.silver = !!silver; t.dot = !!dots; t.ring = 0; t.seal = 0;
        if (dots) { t.c = lk.a; t.a = Math.min(1, shade); }
        else if (onLight) { t.c = this._colors().ink; t.a = 1; t.onLight = true; }
        else { t.onLight = false; t.c = 'rgb(' + Math.min(255, M[0] * shade | 0) + ',' + Math.min(255, M[1] * shade | 0) + ',' + Math.min(255, M[2] * shade * (silver ? 1.02 : 0.9) | 0) + ')'; t.a = 1; }
        t.delay = dots ? Math.abs(p.x - this._cx) * 1.6 + Math.random() * 300 : Math.random() * 380 + Math.abs(p.x - this._cx) * 0.9; t.born = now;
      });
      this._squashT = dots ? 0 : now;
      this._shineT = silver ? now + 1300 : 0;
      this._dotShineT = dots && !this.data.reducedMotion ? now + 1800 : 0;
    },
    /** 圆点章节号 / 章节印的颜色:外观主色 --lk-a 与墨色 --lk-ink 的 JS 镜像;老主题回落原型金 / 米白。 */
    _colors() { return LC.colorsFor(this.data.look); },
    _assembleLogo(instant) {
      if (!this._logo) {
        const img = this._off(4, 4).createImage();
        img.onload = () => { if (this._gone) { img.src = ''; return; } this._logo = img; this._assembleLogo(instant); };
        img.src = LOGO_SRC;
        return;
      }
      const logo = this._logo;
      this._assemble({ silver: true, cell: 5, tile: 4.3, w: 280, h: 280, top: this._cy - 140 * this._S - 10,
        draw: (g, w, h) => g.drawImage(logo, 10, 10, w - 20, h - 20) });
      if (instant) this._tiles.forEach((t) => { t.x = t.tx; t.y = t.ty; t.sz = t.tsz; t.delay = 0; });
    },
    _scatter() {
      const W = this._W, H = this._H;
      // 1.06 安卓走查:章节完成屏被快速点过时,下一章开场屏还没拼方块 → _tiles 为空,原来在这里抛错、「开始阅读」卡死
      if (!this._tiles) this._tiles = [];
      if (!this._sparks) this._sparks = [];
      this._tiles.forEach((t) => {
        t.ring = 0;
        const a = Math.atan2(t.y - this._cy, t.x - this._cx) + (Math.random() - 0.5) * 0.9, sp = 6 + Math.random() * 9;
        t.vx = Math.cos(a) * sp; t.vy = Math.sin(a) * sp - 3; t.tx = Math.random() * W; t.ty = 40 + Math.random() * (H - 80);
        t.tsz = 1.2; t.delay = 0; t.born = Date.now(); t.loose = 1;
      });
      for (let i = 0; i < 26; i++) this._sparks.push({ x: this._cx + (Math.random() - 0.5) * 220 * this._S, y: this._cy + (Math.random() - 0.5) * 200 * this._S, life: 0, max: 50 + Math.random() * 50 });
    },

    // ---------- 三棱锥 ----------
    _showScene() { Object.assign(this._scene, { show: true, t0: Date.now(), from: this._scene.a }); },
    _turnTo(to, dur, ease, done) {
      if (this.data.reducedMotion) { this._rot = to % 360; if (done) done(); return; }
      this._turn = { from: this._rot, to, t0: Date.now(), dur, ease, done };
    },
    _drawPyramid(ctx, now) {
      const sc = this._scene;
      // parity-20261207 原型 .pyr.rise:1.4s cubic-bezier(.2,.8,.2,1),从 opacity 0 / translateY 30 / scale .9 升起(通关仍是原来 600ms 的弹出)
      const gate = this.data.mode === 'gate', dur = gate ? 1400 : 600;
      const k = this.data.reducedMotion ? 1 : E.clamp01((now - sc.t0) / dur), ek = gate ? E.easeOutQuart(k) : E.easeOutCubic(k);
      sc.a = sc.show ? Math.max(sc.from, ek) : 0;
      if (sc.a <= 0.01) return;
      const scale = this._S * (gate ? 0.9 + 0.1 * ek : 0.86 + 0.14 * E.easeOutBack(k));
      let cx = this._cx, cy = this._cy + (1 - (gate ? ek : k)) * (gate ? 30 : 16) * this._S;
      if (this._shakeT && now - this._shakeT < 420) { const s = (1 - (now - this._shakeT) / 420) * 5 * this._S; cx += (Math.random() - 0.5) * s * 2; cy += (Math.random() - 0.5) * s; }
      // 原型 pyramid():升起 / 转面结束后才左右摆 ±7°(周期 1800ms),整体俯视 10°;通关仍 ±2.2° / 6°
      const idle = this._turn || this.data.reducedMotion || (gate && k < 1) ? 0 : (gate ? Math.sin((now - sc.t0 - dur) / 1800) * 7 : Math.sin(now / 1400) * 2.2);
      const rot = this._rot + idle, dpr = this._dpr;
      ctx.globalAlpha = sc.a;
      for (let i = 0; i < 3; i++) {
        const art = this._art[i];
        const q = E.faceQuad(i, rot, cx, cy, scale, gate ? -10 : undefined);
        if (!E.facing(q)) continue;
        const rel = E.faceRel(i, rot);
        ctx.save();
        ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); ctx.lineTo(q[1][0], q[1][1]); ctx.lineTo(q[2][0], q[2][1]); ctx.closePath(); ctx.clip();
        const m = E.affine(AW, AH, q);
        ctx.setTransform(m[0] * dpr, m[1] * dpr, m[2] * dpr, m[3] * dpr, m[4] * dpr, m[5] * dpr);
        // 景深:底图逆着转向漂,前景随着转向漂
        const drift = -rel / 60 * 5 * (AW / 250);
        if (art) ctx.drawImage(art.canvas, drift - AW * 0.03, -AH * 0.02, AW * 1.06, AH * 1.04);
        else { ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(0, 0, AW, AH); }
        this._drawLayers(ctx, i, art ? art.style : '', rel, now);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        // 背光一侧压暗;正对时一道斜光扫过;侧边扫过视线时亮一下彩虹边
        ctx.fillStyle = 'rgba(0,0,0,' + (Math.min(1, Math.abs(rel) / 90) * 0.62).toFixed(3) + ')';
        ctx.fill();
        const sx = q[1][0] + (q[2][0] - q[1][0]) * (0.5 - rel / 70);
        const sheen = ctx.createLinearGradient(sx - 60 * this._S, q[0][1], sx + 60 * this._S, q[1][1]);
        sheen.addColorStop(0, 'rgba(255,255,255,0)'); sheen.addColorStop(0.5, 'rgba(255,255,255,.18)'); sheen.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sheen; ctx.fill();
        if (i === 2 && this._flare) { const f = E.clamp01((now - this._flare) / 350); ctx.fillStyle = 'rgba(255,248,230,' + (0.85 * f).toFixed(3) + ')'; ctx.fill(); }
        ctx.restore();
        const gl = Math.max(0, 1 - Math.abs(Math.abs(rel) - 40) / 30);
        if (gl > 0.02) {
          const e0 = q[0], e1 = rel > 0 ? q[1] : q[2];
          const rb = ctx.createLinearGradient(e0[0], e0[1], e1[0], e1[1]);
          E.PAL.rainbow.forEach((c, n) => rb.addColorStop(n / 3, c));
          ctx.save(); ctx.globalAlpha = sc.a * gl; ctx.strokeStyle = rb; ctx.lineWidth = 3 * this._S;
          ctx.beginPath(); ctx.moveTo(e0[0], e0[1]); ctx.lineTo(e1[0], e1[1]); ctx.stroke(); ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
    },
    /** 面内前景(纹理坐标,250×262 设计稿换算到 AW×AH):丝网面一条虚线路线,线刻面漂浮的老照片,金面上升的光点 */
    _drawLayers(ctx, i, style, rel, now) {
      const u = AW / 250, par = (d) => rel / 60 * d * u;
      if (style === 'riso') {
        ctx.save(); ctx.translate(par(10), 0);
        ctx.setLineDash([2 * u, 5 * u]); ctx.lineWidth = 1.6 * u; ctx.strokeStyle = E.PAL.ink; ctx.globalAlpha *= 0.7;
        ctx.beginPath(); ctx.moveTo(40 * u, 210 * u); ctx.bezierCurveTo(90 * u, 150 * u, 150 * u, 190 * u, 215 * u, 120 * u); ctx.stroke();
        ctx.setLineDash([]); ctx.fillStyle = E.PAL.verm; ctx.beginPath(); ctx.arc(215 * u, 120 * u, 3.5 * u, 0, 6.283); ctx.fill();
        ctx.restore();
      } else if (style === 'engrave') {
        const spots = [[62, 150, 40, 46, -8, 14], [140, 158, 34, 40, 4, 24], [100, 92, 36, 42, -3, 36]];
        (this._sprites[i] || []).forEach((s) => {
          const [x, y, w, h, r, d] = spots[s.k], bob = Math.sin(now / 900 + s.k * 1.7) * 4.5 * u;
          ctx.save(); ctx.translate((x + w / 2) * u + par(d), (y + h / 2) * u + bob); ctx.rotate((r + Math.sin(now / 1100 + s.k) * 5) * Math.PI / 180);
          ctx.fillStyle = E.PAL.print; ctx.fillRect(-w / 2 * u - 3 * u, -h / 2 * u - 3 * u, w * u + 6 * u, h * u + 12 * u);
          const im = s.img, side = Math.min(im.width / w, im.height / h);
          ctx.drawImage(im, (im.width - w * side) / 2, (im.height - h * side) / 2, w * side, h * side, -w / 2 * u, -h / 2 * u, w * u, h * u);
          ctx.restore();
        });
      } else if (style === 'gold') {
        ctx.save(); ctx.translate(par(30), 0); ctx.fillStyle = E.PAL.mote;
        for (let n = 0; n < 12; n++) {
          const p = ((now / 1000) / (4 + (n % 4)) + n * 0.137) % 1;
          ctx.globalAlpha = (p < 0.15 ? p / 0.15 : 1 - p) * 0.9;
          ctx.beginPath(); ctx.arc((70 + (n * 37) % 110) * u, (242 - p * 190) * u, 1.6 * u, 0, 6.283); ctx.fill();
        }
        ctx.restore();
      }
    },

    // ---------- 通关:碎片、方块波、彩纸 ----------
    _makeShards(q) {
      const art = this._art[2];
      let tris = [q];
      const jit = (a, b) => [(a[0] + b[0]) / 2 + (Math.random() - 0.5) * 8 * this._S, (a[1] + b[1]) / 2 + (Math.random() - 0.5) * 8 * this._S];
      for (let d = 0; d < 4; d++) {
        const nx = [];
        tris.forEach((t) => { const ab = jit(t[0], t[1]), bc = jit(t[1], t[2]), ca = jit(t[2], t[0]); nx.push([t[0], ab, ca], [ab, t[1], bc], [ca, bc, t[2]], [ab, bc, ca]); });
        tris = nx;
      }
      const m = E.affine(AW, AH, q);
      this._shards = tris.map((t) => {
        const c = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3];
        const a = Math.atan2(c[1] - this._cy, c[0] - this._cx), dist = Math.hypot(c[0] - this._cx, c[1] - this._cy), sp = 3 + Math.random() * 7 + dist * 0.02;
        return { c, t, x: c[0], y: c[1], vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 3.5 - Math.random() * 3, r: 0, vr: (Math.random() - 0.5) * 0.22, f: 0, vf: 0.05 + Math.random() * 0.16, life: 0, max: 85 + Math.random() * 50, m, art };
      });
    },
    _burstConfetti(n) {
      for (let i = 0; i < n; i++) this._confetti.push({ x: this._cx + (Math.random() - 0.5) * 60, y: this._cy, vx: (Math.random() - 0.5) * 12, vy: -6 - Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, s: 4 + Math.random() * 5, c: E.PAL.confetti[i % 5], f: Math.random() * 6, life: 0 });
    },

    // ---------- xfer-20261207:每种外观一道章节门(gates.js)----------
    /** 开场屏的「这一章」时刻:按外观分流;老主题仍是圆点章节号。 */
    /** 圣诞开场(原型 xmFlipUp):针织面翻起 1.1s → 标题卡 → 0.4s 后「出发」→ 2.6s 或点一下翻走 0.52s → 回到 _toStart 出门 */
    _knitOpen(info) {
      this._stage = 'knit';
      const rm = !!this.data.reducedMotion, K = G.KNIT;
      const name = String((toList(this.data.faces)[2] || {}).label || '').replace(/^通关\s*·\s*/, '');
      const tt = G.knitTitle(name, info.title);
      this._flakes = Array.from({ length: 80 }, () => ({ x: Math.random() * this._W, y: Math.random() * this._H, z: 0.3 + Math.random() * 0.7 }));
      const shown = () => {
        if (this._gone || this._stage !== 'knit') return;
        if (!rm && wx.vibrateShort) wx.vibrateShort({ type: 'light' });
        this.setData({ 'knit.t': true });
        this._at(() => this.setData({ 'knit.go': true }), K.go);
        this._knitAuto = setTimeout(() => this._knitLeave(), rm ? K.holdReduced : K.hold);
      };
      this.setData({ knit: { fabric: K.fabric, band: K.band, title: tt.title, sub: tt.sub, t: false, go: false }, knitIn: true }, () => {
        if (rm || noAnim(this)) { shown(); return; }
        const ease = 'cubic-bezier(.2,.8,.2,1)';
        this.animate('.cf__knit', [{ offset: 0, rotateX: -88, opacity: 0.2, ease }, { offset: 0.78, rotateX: 8, opacity: 1, ease }, { offset: 1, rotateX: 0, opacity: 1 }], K.up, shown);
      });
    },
    _knitLeave() {
      if (this._gone || this._stage !== 'knit' || this._knitGone) return;
      this._knitGone = true; clearTimeout(this._knitAuto);
      this.setData({ 'knit.t': false, 'knit.go': false });
      const done = () => { if (this._gone) return; this._knitDone = true; this._stage = ''; this._toStart(false); };
      if (this.data.reducedMotion || noAnim(this)) { done(); return; }
      this.animate('.cf__knit', [{ offset: 0, rotateX: 0, opacity: 1, ease: 'cubic-bezier(.6,0,.8,.4)' }, { offset: 1, rotateX: 80, opacity: 0 }], G.KNIT.away, done);
    },
    onKnitGo() { this._knitLeave(); },
    _gateIntro(info) {
      const S = this._S, v = this._v, rm = !!this.data.reducedMotion, now = Date.now();
      if (v === 'pyramid') {
        // 星尘:三棱锥,三面 = 上一章 / 这一章 / 通关面;第一章直接升起正对,之后从上一章那面转过来一面(原型 gatePyramid)
        // xfer-gates:真 CSS 3D 三棱锥(原型 prism.js),不再是画布上的 2D 投影;转动在 utils/wxs/gate-prism.wxs
        const ci = Math.max(0, (parseInt(info.number, 10) || 1) - 1);
        const pyr = G.prismLayout(toList(info.faces || this.data.faces), ci, S); if (rm) pyr.rise = false;
        // Skyline 没有 clip-path / preserve-3d,各面铺成重叠矩形(真机 kmgs):只留正对的一面,平卡不转
        if (this.data.sky) { const f = pyr.faces[ci % 3]; pyr.faces = [{ i: 0, img: f.img, style: f.style.replace(/transform:[^;]*;/, '') }]; }
        this.setData({ pyr, prism: this.data.sky ? null : G.prismMotion(ci, S, rm, motionScale()) }, () => { if (pyr.rise) this._at(() => this.setData({ pyrIn: true }), 30); });
        this._dust = rm ? null : G.dustField(this._W, this._H, ci === 0 ? 1600 : 2300, now, motionScale());
        return;
      }
      if (v === 'board') {
        // 城市:站牌点阵(原型 gateDots:画布 top 120、高 380 → 中心 310px)。视图层用同一套格子:暗格 .36 格、亮点 .38 格,亮点从下方散点飞入
        const b = G.boardPoints(info.number, this._cx, 310 * S, S);
        const px = (p, i) => ({ i, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
        this.setData({ boardView: { d: Math.round(b.cell * 0.76 * 10) / 10, g: Math.round(b.cell * 0.72 * 10) / 10, ghost: b.ghost.map(px), on: b.on.map((p, i) => { const sc = G.boardScatter(p); return Object.assign(px(p, i), sc, { d: Math.round(msScaled(sc.d)), e: Math.round(msScaled(sc.d + 1000)) }); }), lit: rm } });
        if (!rm) this._at(() => this.setData({ 'boardView.lit': true }), 30);
        this._board = { b, t0: now, done: true, pts: b.on.map((p) => ({ tx: p.x, ty: p.y, x: p.x, y: p.y, d: 0 })) };
        return;
      }
      if (v === 'brush') {
        // 纸本:毛笔竖写「第N章」,再在旁边按下主题名前四字的白文石印(原型 paper.js gatePaper,它覆盖了 gates.js 的折信)。字和印都在视图层
        const n = parseInt(info.number, 10) || 1, chars = G.brushChars(n), T = G.brushTimes(chars.length);
        const name = String((toList(this.data.faces)[2] || {}).label || '').replace(/^通关\s*·\s*/, '');
        let seal = null;
        try { const sz = Math.round(92 * S), oc = this._off(sz, sz); G.drawSeal(oc.getContext('2d'), (name || chars.join('')).slice(0, 4), sz); seal = oc; } catch (e) { seal = null; }
        this._brush = { text: chars, t0: now, per: T.per, start: T.start, seal, sealAt: T.seal, done: true };
        this._lampAt = this.data.look && this.data.look.dice && !rm ? now : 0;   // 走的时候跟着整层淡掉,不先灭
        const dark = String((this.data.look && this.data.look.palette) || '').toUpperCase() === 'DEFAULT';
        this.setData({ gp: { chars: chars.map((c, i) => ({ i, c, d: Math.round(msScaled(T.start + i * T.per)) })), seal: keyedSeal(G.sealLayout(name || chars.join(''))), dark, on: rm, press: rm } });
        if (!rm) {
          this._at(() => this.setData({ 'gp.on': true }), 30);
          this._at(() => {
            if (!this._gone && wx.vibrateShort) wx.vibrateShort({ type: 'light' });
            // 原型 @keyframes press .42s cubic-bezier(.3,1.5,.5,1):放大 1.5 / -6° → 60% 处压到 .96 / -3° → 落定 1 / -3°、.95
            if (noAnim(this)) { this.setData({ 'gp.press': true }); return; }
            const ease = 'cubic-bezier(.3,1.5,.5,1)';
            this.animate('.gp__seal', [{ offset: 0, opacity: 0, scale: [1.5, 1.5], rotate: -6, ease }, { offset: 0.6, opacity: 1, scale: [0.96, 0.96], rotate: -3, ease }, { offset: 1, opacity: 0.95, scale: [1, 1], rotate: -3 }], msScaled(420), () => { if (!this._gone) this.setData({ 'gp.press': true }); });
          }, msScaled(T.seal));
        }
        return;
      }
      if (v === 'fog') {
        // 末世:这一档天气的天色(.9)铺满,章号从雾里对角擦出,写完 500ms 后整层淡到 .5(原型 gateFog)
        const sky = G.fogSkyFor(this.data.look, this._colors().bg);
        const num = String(parseInt(info.number, 10) || 1);
        const a9 = (c) => { const m = /^#([0-9a-f]{6})$/i.exec(c); if (!m) return c; const k = parseInt(m[1], 16); return 'rgba(' + ((k >> 16) & 255) + ',' + ((k >> 8) & 255) + ',' + (k & 255) + (this.data.first ? ',.4)' : ',.9)'); };   // 第一章:天色放薄,底下的雨从封面一出来就看得见(画布上铺着同一组天色,颜色不变)
        this.setData({ fogView: { bg: 'linear-gradient(180deg,' + a9(sky[0]) + ',' + a9(sky[1]) + ' 50%,' + a9(sky[2]) + ')', num, on: rm, clear: rm } });
        if (!rm) { this._at(() => this.setData({ 'fogView.on': true }), msScaled(G.FOG.write)); this._at(() => this.setData({ 'fogView.clear': true }), msScaled(G.FOG.clear)); }
        const W = this._W, H = this._H;
        let layer = null, pts = [];
        try {
          layer = this._off(Math.round(W), Math.round(H)); const g = layer.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, H);
          gr.addColorStop(0, sky[0]); gr.addColorStop(0.5, sky[1]); gr.addColorStop(1, sky[2]); g.globalAlpha = 0.9; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
          const mw = 390, mh = 420, mask = this._mask(mw, mh, (m) => { m.font = '700 230px sans-serif'; m.textAlign = 'center'; m.textBaseline = 'middle'; m.fillText(num, mw / 2, mh / 2); });
          for (let yy = 0; yy < mh; yy += 6) for (let xx = 0; xx < mw; xx += 6) if (mask[(yy * mw + xx) * 4 + 3] > 128) pts.push([this._cx + (xx - mw / 2) * S, 150 * S + yy * S]);
          pts.sort((a, b) => (a[1] - b[1]) * 0.6 + (a[0] - b[0]) * 0.4);
        } catch (e) { layer = null; pts = []; }
        if (layer) this._fog = { layer, pts, i: pts.length, t0: now, done: true, clearAt: 0 };
        // motion-gates-1210 原型 gateShell → World(survival):门底下是活的天(雷暴的雨 + 闪电 / 雪 / 轻雨),天色铺底 + 动的天气画在画布上,压在 fog__under 与天色层下面
        this._wxSky = sky;   // 原型 wxSkyBase:这一档天气的天色(与上面天色层同一组色)铺底
        this._wx = rm ? null : G.weatherField(G.weatherOf(this.data.look), W, H, motionScale(), now);
        return;
      }
      this._assemble({ text: info.number, top: 150 * S, dots: true });
    },
    _fogWrite(upto) {
      const f = this._fog; if (!f) return;
      const g = f.layer.getContext('2d'), S = this._S;
      g.fillStyle = 'rgba(226,232,255,.92)';
      for (; f.i < Math.min(upto, f.pts.length); f.i++) { g.beginPath(); g.arc(f.pts[f.i][0], f.pts[f.i][1], 9 * S, 0, 6.29); g.fill(); }
    },
    _drawVariant(ctx, now) {
      const S = this._S;
      if (this._dust && this.data.mode === 'gate') { if (!G.drawDust(ctx, this._dust, now)) this._dust = null; }
      const bd = this._board;
      if (bd && this.data.boardView) bd.done = true;
      else if (bd) {
        const lk = this._colors(), r = bd.b.cell * 0.37;
        ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(' + (LC.luminance(lk.bg) > 0.5 ? '0,0,0' : '255,255,255') + ',.07)';
        bd.b.ghost.forEach((p) => { ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.97, 0, 6.29); ctx.fill(); });
        let left = 0; ctx.fillStyle = lk.a;
        bd.pts.forEach((p) => {
          const k = bd.done ? 1 : E.clamp01((now - bd.t0 - p.d) / 1000), e = 1 - Math.pow(1 - k, 3);
          if (k < 1) left++;
          ctx.globalAlpha = k; ctx.beginPath(); ctx.arc(p.x + (p.tx - p.x) * e, p.y + (p.ty - p.y) * e, r, 0, 6.29); ctx.fill();
        });
        if (!left) bd.done = true;
        ctx.globalAlpha = 1;
      }
      const br = this._brush;
      if (this._lampAt && this.data.mode === 'gate') PAPER.draw(ctx, this._W, this._H, S, now - this._lampAt, !isLightHex(this._colors().bg));   // 字停着,纸上的灯影和毛边不停
      if (br && this.data.gp) br.done = true;
      else if (br) {
        // parity-20261207 原型 gatePaper(paperlook .lt__n):「第N章」竖排一列、字号 ≈ 96px、左偏;石印压在右侧、与第二字齐
        const lk = this._colors(), total = br.text.length, size = Math.min(96, 470 / Math.max(total, 3)) * S, el = now - br.t0, step = size * 1.12, x = this._cx - 46 * S, y0 = 125 * S + size / 2;
        ctx.font = '400 ' + Math.round(size) + 'px "STKaiti","Kaiti SC","KaiTi","Songti SC",serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = lk.ink;
        br.text.forEach((ch, i) => {
          const k = G.brushProgress(i, el, br.per, br.start, br.done);
          if (k <= 0) return;
          const cy = y0 + step * i;
          ctx.save(); ctx.beginPath(); ctx.rect(x - size * 0.6, cy - size * 0.6, size * 1.2, size * 1.2 * k); ctx.clip();   // 一笔笔从上往下写出来
          ctx.globalAlpha = 1; ctx.fillText(ch, x, cy); ctx.restore();
        });
        if (br.seal) {
          const k = br.done ? 1 : E.clamp01((el - br.sealAt) / 220);
          if (k > 0) { const sc = 1 + (1 - E.easeOutCubic(k)) * 0.35, sz = br.seal.width * sc; ctx.globalAlpha = k; ctx.drawImage(br.seal, x + size * 0.62 + 46 * S - sz / 2 + 20 * S, y0 + step * 0.9 - sz / 2, sz, sz); }
          if (k >= 1) br.done = true;
        } else if (G.brushProgress(total - 1, el, br.per, br.start, br.done) >= 1) br.done = true;
        ctx.globalAlpha = 1;
      }
      if (this._wxSky && this.data.mode === 'gate') { const g = ctx.createLinearGradient(0, 0, 0, this._H); g.addColorStop(0, this._wxSky[0]); g.addColorStop(0.5, this._wxSky[1]); g.addColorStop(1, this._wxSky[2]); ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, this._W, this._H); }
      if (this._wx && this.data.mode === 'gate') { ctx.globalAlpha = 1; G.drawWeather(ctx, this._wx, now); }
      const f = this._fog;
      if (f && this.data.fogView) f.done = true;
      else if (f) {
        if (!f.done && now > f.t0) { this._fogWrite(f.i + 14); if (f.i >= f.pts.length) { f.done = true; f.clearAt = now + 500; } }
        const k = f.clearAt ? E.clamp01((now - f.clearAt) / 1600) : 0;
        ctx.globalAlpha = this.data.reducedMotion ? 0.5 : 1 - 0.5 * k; ctx.drawImage(f.layer, 0, 0, this._W, this._H); ctx.globalAlpha = 1;
        if (f.clearAt && k < 1) f.done = false; else if (f.clearAt) f.done = true;
      }
    },
    /** 圣诞门的雪:深处小而淡、近处大而亮;减动效时停在原地。 */
    _drawSnow(ctx) {
      const W = this._W, H = this._H, rm = this.data.reducedMotion;
      ctx.fillStyle = '#FFFFFF';   /* ds-ok 雪 */
      (this._flakes || []).forEach((p) => {
        if (!rm) { p.y += 0.5 + p.z * 1.4; p.x += Math.sin((p.y + p.z * 99) / 60) * 0.4; if (p.y > H) { p.y = -4; p.x = Math.random() * W; } }
        ctx.globalAlpha = 0.35 + p.z * 0.55; ctx.beginPath(); ctx.arc(p.x, p.y, 1 + p.z * 2.2, 0, 6.29); ctx.fill();
      });
      ctx.globalAlpha = 1;
    },

    // ---------- xfer-20261207:通关纪念卡(原型 finale.js;card.wxs 管转动)----------
    /* 封面图加载失败:换成阅读面同一张世界底图;再失败才退成外观色块(不留一块空图) */
    onSouvenirCoverErr() {
      const v = this.data.souvenir;
      if (!v) return;
      const next = (this._coverAlts || []).shift();   // z25:换下一张候选图,都失败才落底图 / 无图
      this.setData({ 'souvenir.cover': next || (v.bg && v.bg !== v.cover ? v.bg : '') });
    },
    _souvenirOn() { return !!(this.data.card && this.data.look && !this.data.look.legacy && this.data.look.style); },
    _showSouvenir() {
      if (this._gone || this.data.souvenirOn) return;
      // 纪念卡一挂上,画布就从树上卸掉;先停掉画布循环,避免对着已卸的 canvas 要下一帧
      this._stopPaint = true;
      if (this._cv && this._raf) this._cv.cancelAnimationFrame(this._raf);
      this._raf = 0;
      clearTimeout(this._slowT); this._slowT = 0;
      const c = this.data.card || {}, info = this.data.info || {};
      // xfer-gates 原型 finale.js:正面封面 + 日期 + 结局名 + 站数;背面整条亮线 + 各章 + 最多三张照片
      // finale-r7:属性里的 [] 会变 {},.slice 抛错 → 通关页空白
      const arr = (v) => (Array.isArray(v) ? v : []);
      const list = arr(c.chapters).slice(0, 8);
      const chapters = list.map((t, i) => ({ k: i, n: G.chineseNo(i + 1), t, x: list.length <= 1 ? 50 : Math.round(8 + (84 * i) / (list.length - 1)) }));
      const sheet = flipData.sheetFrom(c, info, this._v);
      if (sheet) { sheet.achRows = sheet.achievements.map((t, k) => ({ k, t })); sheet.keepRows = sheet.keeps.map((t, k) => ({ k, t })); }   // 真机 Q107c:字符串清单配位次作 wx:key
      // souvenirOn 先落 false,节点挂上后再置 true,change:prop 才会从 -540° 起弹簧(同一次 setData 里视图层不一定收到变化)
      this._coverAlts = arr(c.covers).slice();
      this.setData({ souvenir: { cover: c.cover || '', kicker: c.kicker || '', title: info.title || '', take: c.take || '', ending: c.ending || '完成', stats: arr(c.stats).slice(0, 4), chapters, photos: arr(c.photos).slice(0, 3).map((u, k) => ({ k, u })), no: c.no || '', bg: c.bg || '', city: c.city || '', credit: c.credit || '' }, sheet, ms: motionScale(), gp: null, fogView: null, boardView: null, souvenirOn: false, quiet: true }, () => {
        if (this._gone) return;
        this.setData({ souvenirOn: true });
        this._confettiUntil = 0;
        this._tiltStart();
        this._at(() => this.setData({ souvenirIn: true }), msScaled(60));
        this._at(() => this.setData({ cta: true }), msScaled(600));
        // 原型 900ms 处提示音 + vibrate([10, 40, 20]);业主:不要声音,只留震动 —— 轻 · 停 40ms · 中
        if (!this.data.reducedMotion) {
          this._at(() => wx.vibrateShort({ type: 'light' }), msScaled(900));
          this._at(() => wx.vibrateShort({ type: 'medium' }), msScaled(950));
        }
      });
    },
    _tiltStart() {
      if (this._tiltOn || this.data.reducedMotion || typeof wx === 'undefined' || typeof wx.startDeviceMotionListening !== 'function') return;
      this._tiltOn = true;
      try { wx.startDeviceMotionListening({ interval: 'ui', fail: () => { this._tiltOn = false; } }); }
      catch (e) { this._tiltOn = false; return; }
      this._onTilt = (res) => {
        if (this._gone || !res) return;
        const x = Math.max(-1, Math.min(1, (Number(res.gamma) || 0) / 28));
        const y = Math.max(-1, Math.min(1, ((Number(res.beta) || 0) - 45) / 28));
        const next = x.toFixed(2) + ',' + y.toFixed(2);
        if (next === this.data.tilt || Date.now() - (this._tiltAt || 0) < 50) return;
        this._tiltAt = Date.now();
        this.setData({ tilt: next });
      };
      if (typeof wx.onDeviceMotionChange === 'function') wx.onDeviceMotionChange(this._onTilt);
    },
    _tiltStop() {
      const listening = this._tiltOn || this._onTilt;
      this._tiltOn = false;
      if (!listening || typeof wx === 'undefined') { this._onTilt = null; return; }
      if (this._onTilt && typeof wx.offDeviceMotionChange === 'function') wx.offDeviceMotionChange(this._onTilt);
      this._onTilt = null;
      if (typeof wx.stopDeviceMotionListening === 'function') wx.stopDeviceMotionListening({});
    },
    onCardFlip() { if (!this.data.reducedMotion && typeof wx !== 'undefined' && wx.vibrateShort) wx.vibrateShort({ type: 'light' }); },

    // ---------- 主循环 ----------
    /** 停着(只剩星星闪)按屏幕真实倍数,在动按动的倍数。改大小会清空画布,紧接着的那一笔马上补满 */
    _size(still) {
      const k = (still ? stillScale : moveScale)(this._W, this._H);
      if (k === this._dpr) return;
      this._dpr = k; this._cv.width = Math.round(this._W * k); this._cv.height = Math.round(this._H * k);
    },
    _loop() {
      if (this._gone || this._stopPaint) return;
      // L02-019(业主 2026-11-24 默认 A):方块落定、没有碎片 / 冲击波 / 彩带 / 爆闪时,只剩星空闪烁 ——
      // 改成每 0.1 秒画一帧;一有新动静(点下去碎开、翻页)下一帧就回到逐帧
      if (this._idle(Date.now())) {
        this._raf = 0; this._pace.rest();
        this._slowT = setTimeout(() => { this._slowT = 0; if (!this._gone) { this._size(this._idle(Date.now())); this._paint(Date.now()); this._loop(); } }, IDLE_TICK_MS);
        return;
      }
      this._raf = this._cv.requestAnimationFrame(() => { this._pace.frame(Date.now()); this._size(); this._paint(Date.now()); this._loop(); });
    },
    _idle(now) {
      if (this._v === 'knit' && this.data.mode === 'gate' && !this.data.reducedMotion) return false;   // 圣诞门:雪一直在落
      if ((this._brush && !this._brush.done) || (this._fog && !this._fog.done) || (this._board && !this._board.done) || (this._v === 'pyramid' && this._scene.show) || this._dust || this._wx) return false;
      if (this._turn || this._flash || this._shards.length || this._waves.length || this._confetti.length) return false;
      if (now < this._confettiUntil || !this._tiles.length || this._sparks.some((p) => p.g)) return false;
      return this._tiles.every((t) => !t.loose && Math.abs(t.vx) + Math.abs(t.vy) < 0.05
        && Math.abs(t.tx - t.x) + Math.abs(t.ty - t.y) < 0.5 && Math.abs(t.tsz - t.sz) < 0.05);
    },
    _paint(now) {
      const ctx = this._ctx, W = this._W, H = this._H, dpr = this._dpr;
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (this._turn) {
        const tr = this._turn, p = E.clamp01((now - tr.t0) / tr.dur);
        this._rot = tr.from + (tr.to - tr.from) * tr.ease(p);
        if (p >= 1) { this._turn = null; this._rot = tr.to % 360; if (tr.done) tr.done(); }
      }
      const gate = this.data.mode === 'gate';
      if (gate && this._v === 'knit') this._drawSnow(ctx);
      else if (!gate || (this._v !== 'fog' && this._v !== 'brush')) this._stars.forEach((s) => { ctx.globalAlpha = 0.18 + 0.32 * (0.5 + 0.5 * Math.sin(now / 1000 * s.s + s.p)); ctx.fillStyle = E.PAL.star; ctx.fillRect(s.x, s.y, s.r, s.r); });
      this._drawVariant(ctx, now);
      this._drawTiles(ctx, now);
      this._drawPyramid(ctx, now);
      this._drawShards(ctx);
      this._drawWaves(ctx);
      this._drawParticles(ctx, now);
      this._drawFineDust(ctx, now);
      if (this._flash) { const f = 1 - (now - this._flash) / 700; if (f > 0) { ctx.globalAlpha = 0.9 * f; ctx.fillStyle = E.PAL.flashTint; ctx.fillRect(0, 0, W, H); } else this._flash = 0; }
      ctx.globalAlpha = 1;
    },
    _drawTiles(ctx, now) {
      const sq = this._squashT ? Math.sin(E.clamp01((now - this._squashT) / 900) * Math.PI) * 0.05 : 0;
      const band = this._shineT ? (now - this._shineT) * 0.5 - 40 : -1e9;
      if (this._shineT && band > 520 * this._S) this._shineT = now + 900;
      // 圆点的亮波(原型 dots.js:1.8s 起每 2.6s 从左上扫到右下一次);减少动态效果没有
      const dband = this._dotShineT && now > this._dotShineT ? (((now - this._dotShineT) % 2600) / 2600) * 900 * this._S - 150 * this._S : -1e9;
      const lk = this._tiles.length && this._tiles[0].dot ? this._colors() : null;
      this._tiles.forEach((t) => {
        if (now - t.born < t.delay) { if (t.dot) return; ctx.globalAlpha = 0.4; ctx.fillStyle = E.PAL.dust; ctx.fillRect(t.x, t.y, t.sz, t.sz); return; }
        if (this.data.reducedMotion) { t.x = t.tx; t.y = t.ty; t.sz = t.tsz; }
        else if (t.dot && !t.loose) {
          t.vx = (t.vx + (t.tx - t.x) * 0.05) * 0.80; t.vy = (t.vy + (t.ty - t.y) * 0.05) * 0.80;
          t.x += t.vx; t.y += t.vy; t.sz += (t.tsz - t.sz) * 0.14;
        } else {
          const damp = t.loose ? 0.93 : 0.82;
          t.vx = (t.vx + (t.tx - t.x) * 0.045) * damp; t.vy = (t.vy + (t.ty - t.y) * 0.045) * damp;
          t.x += t.vx; t.y += t.vy; t.sz += (t.tsz - t.sz) * 0.12;
        }
        if (t.dot) {
          const r = Math.max(0, t.sz / 2), lit = !t.loose && !t.seal && Math.abs((t.x - 30 * this._S) + (t.y - 150 * this._S) * 0.7 - dband) < 22 * this._S;
          ctx.globalAlpha = t.loose ? Math.max(0.3, Math.min(1, t.sz / 3)) : (lit ? 1 : t.a);
          ctx.fillStyle = t.loose ? E.PAL.dust : (lit && lk ? lk.ink : t.c);
          ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, 6.283); ctx.fill();
          if (!t.loose && !t.seal && r > 3) { ctx.globalAlpha = 0.28; ctx.fillStyle = E.PAL.white; ctx.beginPath(); ctx.arc(t.x - r * 0.3, t.y - r * 0.3, r * 0.3, 0, 6.283); ctx.fill(); }
          return;
        }
        const y = t.y + (t.loose ? 0 : (t.y - this._cy - 120 * this._S) * sq);
        const lit = !t.loose && Math.abs((t.x - 60 * this._S) + (t.y - 150 * this._S) * 0.6 - band) < 26 * this._S;
        ctx.globalAlpha = t.loose ? Math.max(0.35, Math.min(1, t.sz / 3)) : 1;
        ctx.fillStyle = t.loose ? E.PAL.dust : (lit ? (t.onLight ? this._colors().a : t.silver ? E.PAL.white : E.PAL.goldLit) : t.c);
        ctx.fillRect(t.x - t.sz / 2, y - t.sz / 2, t.sz, t.sz);
        if (!t.loose && t.sz > 4) { ctx.globalAlpha = 0.22; ctx.fillStyle = E.PAL.white; ctx.fillRect(t.x - t.sz / 2, y - t.sz / 2, t.sz, 1); }
      });
      // 拼好的图形周围零星闪光
      if (this._tiles.length && !this._tiles[0].loose && Math.random() < 0.05) this._sparks.push({ x: this._cx + (Math.random() - 0.5) * 300 * this._S, y: this._cy + (Math.random() - 0.5) * 240 * this._S, life: 0, max: 40 + Math.random() * 30 });
    },
    _drawShards(ctx) {
      const dpr = this._dpr;
      this._shards = this._shards.filter((s) => {
        s.life++; if (s.life > s.max) return false;
        s.x += s.vx; s.y += s.vy; s.vy += 0.16; s.vx *= 0.985; s.r += s.vr; s.f += s.vf;
        const fl = Math.cos(s.f);
        ctx.save();
        ctx.globalAlpha = s.life < s.max - 30 ? 1 : (s.max - s.life) / 30;
        ctx.translate(s.x, s.y); ctx.rotate(s.r); ctx.scale(Math.max(0.08, Math.abs(fl)), 1); ctx.translate(-s.c[0], -s.c[1]);
        ctx.beginPath(); ctx.moveTo(s.t[0][0], s.t[0][1]); ctx.lineTo(s.t[1][0], s.t[1][1]); ctx.lineTo(s.t[2][0], s.t[2][1]); ctx.closePath();
        ctx.save(); ctx.clip();
        if (fl > 0 && s.art) { ctx.transform(s.m[0], s.m[1], s.m[2], s.m[3], s.m[4], s.m[5]); ctx.drawImage(s.art.canvas, 0, 0, AW, AH); }
        else { ctx.fillStyle = E.PAL.shardBack; ctx.fill(); }
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,243,208,' + (0.5 + 0.5 * Math.abs(fl)).toFixed(2) + ')'; ctx.lineWidth = 1; ctx.stroke();
        ctx.restore();
        return true;
      });
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    },
    /** 方块波:与章节数字同一套方格,菱形向外扩,银色 */
    _drawWaves(ctx) {
      const S = this._S;
      this._waves = this._waves.filter((r) => {
        r.life++; if (r.life < 0) return true; if (r.life > r.max) return false;
        const q = r.life / r.max, e = E.easeOutCubic(q), R = (20 + e * 300) * S, step = 11 * S, sz = 7 * (1 - q * 0.6) * S;
        ctx.fillStyle = E.PAL.waveTile;
        for (let s = -R; s <= R; s += step) {
          [[s, -R], [s, R], [-R, s], [R, s]].forEach((p) => {
            if (Math.random() < 0.18) return;
            ctx.globalAlpha = (1 - q) * (0.55 + Math.random() * 0.45);
            const c = Math.SQRT1_2, x = (p[0] - p[1]) * c, y = (p[0] + p[1]) * c;
            ctx.fillRect(r.x + x - sz / 2, r.y + y - sz / 2, sz, sz);
          });
        }
        return true;
      });
    },
    _drawParticles(ctx, now) {
      const H = this._H;
      if (now < this._confettiUntil && Math.random() < 0.6) {
        for (let i = 0; i < 2; i++) this._confetti.push({ x: Math.random() * this._W, y: -10, vx: (Math.random() - 0.5) * 1.2, vy: 1.5 + Math.random() * 2, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.2, s: 3 + Math.random() * 4, c: E.PAL.confetti[i % 5], f: Math.random() * 6, life: 0 });
      }
      this._confetti = this._confetti.filter((c) => {
        c.life++; c.x += c.vx + Math.sin(c.life / 14 + c.f) * 0.5; c.y += c.vy; c.vy = Math.min(c.vy + 0.12, 2.6); c.vx *= 0.99; c.r += c.vr;
        if (c.y > H + 20) return false;
        ctx.save(); ctx.globalAlpha = Math.min(1, (H - c.y) / 120); ctx.translate(c.x, c.y); ctx.rotate(c.r); ctx.scale(Math.cos(c.life / 9 + c.f), 1);
        ctx.fillStyle = c.c; ctx.beginPath(); ctx.moveTo(0, -c.s); ctx.lineTo(c.s * 0.87, c.s * 0.5); ctx.lineTo(-c.s * 0.87, c.s * 0.5); ctx.closePath(); ctx.fill(); ctx.restore();
        return true;
      });
      this._sparks = this._sparks.filter((p) => {
        p.life++; if (p.vx != null) { p.x += p.vx; p.y += p.vy; p.vy += 0.06; p.vx *= 0.985; }
        const q = p.life / p.max, a = q < 0.2 ? q / 0.2 : 1 - (q - 0.2) / 0.8;
        if (a <= 0) return false;
        ctx.globalAlpha = a; ctx.fillStyle = p.g ? E.PAL.ember : E.PAL.spark;
        const r = p.g ? 2 : 2.6;
        ctx.fillRect(p.x - r / 2, p.y - r / 2, r, r);
        if (!p.g) { ctx.fillRect(p.x - 0.5, p.y - r * 1.6, 1, r * 3.2); ctx.fillRect(p.x - r * 1.6, p.y - 0.5, r * 3.2, 1); }
        return true;
      });
    },
  },
});
