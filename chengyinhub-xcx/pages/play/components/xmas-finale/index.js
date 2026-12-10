// 圣诞寻树 · 收尾(原型 xmBaubles / xmCard / xmDone / xmCards,2026-12-06 终审):
//   garland  剪纸圣诞球从近处拉远(1.1s,scale 4.5 → 1)→「圣诞快乐」停 0.9s → 揭开:今晚走过的树挂成一串,逐个亮起(110ms)
//            → 一句话 +「拼成圣诞卡」;点任何地方提前揭开。雪只落在这一页的底层画布上(文字、按钮在它上面)。
//   card     唯一的一张卡:照片逐格拼上(160ms),拼好镶金边、轻震;徽章、领取码;保存到相册 / 发给朋友 / 收好了
//   done     底部面板升起:我的圣诞卡、结局提示、本城图鉴、再走一条、回到首页;cards = 我的圣诞卡列表
// 只动 opacity / transform / clip-path(类名过渡 + this.animate + 定时改 rotate),不加 @keyframes;无声音。
// 彩球挂上之后按 xbauSwing2 左右摆(±2°,4s,绕自己的中心,每颗提前 0.7s);拼卡时花环淡出、卡淡入(原型 .xbau.out → .xcard.in)。
// 我的圣诞卡是压在完成面板上的玻璃底板(原型 listSheet);图鉴一行去本城的图鉴。
// 减少动态效果:不摆、不翻、不下雪,色带和卡直接是终态。雪画布在字和按钮下面。
const { t, attach } = require('../../../../utils/i18n.js')
const I18N_NS = require('../../i18n/play.js')
const XP = require('../../utils/xmas-play.js');
const toast = require('../../../../utils/toast.js');
const { haptic } = require('../../../../utils/motion.js');

const STEP_MS = 110;      // 圣诞球逐个亮起的间隔(原型 110ms)
const TILE_MS = 160;      // 卡片照片逐格拼上(原型 160ms)
const W = 1080, H = 1440; // 保存 / 分享图尺寸(原型 xmCardImage)
const BAUBLE = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas-ui/bauble.svg';   // 原型 XM_BAUBLE

Component({
  properties: {
    info: { type: Object, value: null },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { stage: 'garland', bauble: BAUBLE, inOn: false, t1: false, gone: false, lit: 0, goOn: false, shown: 0, whole: false, sheetOn: false, cards: [], cardsOn: false, cardsOut: false, busy: false, swing: false, sway: [], flip: false, cardIn: false },
  observers: {
    info(v) { if (v && v.show && !this._started) { this._started = true; this._start(); } },
  },
  lifetimes: {
    attached() {
      this._i18nOff = attach(this, I18N_NS);
    },
    detached() { if (this._i18nOff) this._i18nOff(); this._clear(); this._snowOff = true; this._swingOff = true; },
  },
  methods: {
    _later(fn, ms) { (this._timers = this._timers || []).push(setTimeout(fn, ms)); },
    _clear() { (this._timers || []).forEach(clearTimeout); this._timers = []; this._swingOff = true; clearTimeout(this._swingT); },
    _buzz() { haptic({ type: 'light', reducedMotion: this.data.reducedMotion }); },
    _start() {
      const rm = this.data.reducedMotion;
      this.setData({ stage: 'garland', inOn: rm, t1: rm, gone: false, lit: 0, goOn: false, swing: false, sway: [], flip: false, cardIn: rm });
      if (rm) { this._reveal(); return; }
      this._later(() => this.setData({ inOn: true }), 16);
      const done = () => { this.setData({ t1: true }); this._later(() => this._reveal(), 900); };
      if (typeof this.animate === 'function') {
        this.animate('.xbau__big', [{ scale: [4.5, 4.5], ease: 'cubic-bezier(.16,.84,.24,1)' }, { scale: [1, 1] }], 1100, done);
      } else this._later(done, 1100);
    },
    /** 揭开花环(原型 show2):只走一次 */
    _reveal() {
      if (this._shown2) return;
      this._shown2 = true;
      const rm = this.data.reducedMotion, n = ((this.data.info || {}).tiles || []).length;
      this.setData({ gone: true });
      this._snow();
      if (rm) { this.setData({ lit: n, goOn: true }); return; }
      for (let i = 1; i <= n; i++) this._later(() => this.setData({ lit: i }), 80 + (i - 1) * STEP_MS);
      this._later(() => { this.setData({ goOn: true }); this._buzz(); }, 300 + n * STEP_MS);
      this._later(() => this._swing(n), 80 + Math.max(0, n - 1) * STEP_MS + 700);
    },
    /** 挂着的彩球左右摆(原型 xbauSwing)。落定之后才开始,免得和掉下来的过渡抢 transform。 */
    _swing(n) {
      if (this.data.reducedMotion || this._swingOff || !n) return;
      const t0 = Date.now();
      const tick = () => {
        if (this._swingOff || this.data.stage !== 'garland' || this.data.flip) return;
        const t = Date.now() - t0;
        const sway = [];
        for (let i = 0; i < n; i++) {
          const phase = ((t + i * 700) % 4000) / 4000;
          sway.push('rotate(' + (-Math.cos(phase * Math.PI * 2) * 2).toFixed(1) + 'deg)');
        }
        this.setData({ swing: true, sway: sway });
        this._swingT = setTimeout(tick, 80);
      };
      tick();
    },
    skip() { this._reveal(); },
    /** 平静的雪(原型 xmSnow 40 片):画在花环页最底层的画布上;减少动态效果时不下 */
    _snow() {
      if (this.data.reducedMotion) return;
      this.createSelectorQuery().select('#xfSnow').fields({ node: true, size: true }).exec((res) => {
        const cv = res && res[0] && res[0].node;
        if (!cv || this._snowOff) return;
        const Wc = res[0].width, Hc = res[0].height;
        cv.width = Wc; cv.height = Hc;
        const x = cv.getContext('2d');
        const f = Array.from({ length: 40 }, () => ({ x: Math.random() * Wc, y: Math.random() * Hc, z: 0.3 + Math.random() * 0.7 }));
        const loop = () => {
          if (this._snowOff || this.data.stage !== 'garland') return;
          x.clearRect(0, 0, Wc, Hc);
          f.forEach((p) => {
            p.y += 0.5 + p.z * 1.4; p.x += Math.sin((p.y + p.z * 99) / 60) * 0.4;
            if (p.y > Hc) { p.y = -4; p.x = Math.random() * Wc; }
            x.globalAlpha = 0.35 + p.z * 0.55; x.fillStyle = '#FFFFFF'; /* ds-ok 原型雪片 */
            x.beginPath(); x.arc(p.x, p.y, 1 + p.z * 2.2, 0, 6.29); x.fill();
          });
          cv.requestAnimationFrame(loop);
        };
        loop();
      });
    },
    toCard() {
      const info = this.data.info;
      if (!info || !this.data.goOn || this.data.flip) return;
      XP.saveCard({ runKey: info.runKey, no: info.no, code: info.code, date: info.date, city: info.city, route: info.route,
        ending: info.ending, tiles: (info.tiles || []).map((t) => ({ name: t.name, own: t.own })), prize: info.prize ? info.prize.t : '' });
      this._snowOff = true;
      this._swingOff = true;
      clearTimeout(this._swingT);
      if (this.data.reducedMotion) { this._openCard(); return; }
      this.setData({ flip: true, swing: false });
      this._later(() => this._openCard(), 420);
    },
    /** 花环淡出之后(原型 420ms),圣诞卡淡入,照片再逐格拼上。 */
    _openCard() {
      const info = this.data.info;
      if (!info) return;
      const rm = this.data.reducedMotion, n = (info.tiles || []).length;
      this.setData({ stage: 'card', shown: rm ? n : 0, whole: rm, cardIn: rm, flip: false });
      if (rm) return;
      this._later(() => this.setData({ cardIn: true }), 16);
      for (let i = 1; i <= n; i++) this._later(() => this.setData({ shown: i }), 200 + (i - 1) * TILE_MS);
      this._later(() => { this.setData({ whole: true }); this._buzz(); }, 300 + n * TILE_MS);
    },
    keepCard() {
      this.setData({ stage: 'done', cards: XP.readCards(), sheetOn: this.data.reducedMotion });
      if (!this.data.reducedMotion) this._later(() => this.setData({ sheetOn: true }), 16);
      this._buzz();
    },
    openCards() {
      const rm = this.data.reducedMotion;
      this.setData({ stage: 'cards', cards: XP.readCards(), cardsOn: rm, cardsOut: false });
      if (!rm) this._later(() => this.setData({ cardsOn: true }), 16);
    },
    backToDone() {
      if (this.data.stage !== 'cards' || this.data.cardsOut) return;
      if (this.data.reducedMotion) { this.setData({ stage: 'done', cardsOn: false }); return; }
      this.setData({ cardsOut: true, cardsOn: false });
      this._later(() => this.setData({ stage: 'done', cardsOut: false }), 300);
    },
    noop() {},
    /** 本城图鉴(原型 xmBook):图鉴在城市页,带 book=1 过去直接打开 */
    openBook() {
      const id = this.data.info && this.data.info.cityId;
      if (!id) return;
      this.triggerEvent('close');
      wx.navigateTo({ url: '/subpackageJourney/pages/xmas/city/index?city=' + id + '&book=1' });
    },
    saveCard() { this._image().then((path) => new Promise((ok, no) => wx.saveImageToPhotosAlbum({ filePath: path, success: ok, fail: no })))
      .then(() => { toast.success(t(I18N_NS, 'aln')); this._buzz(); })
      .catch(() => toast('没能保存，请允许保存到相册')); },
    shareCard() {
      if (typeof wx.showShareImageMenu !== 'function') { toast('先保存到相册再发吧'); return; }
      this._image().then((path) => { this._buzz(); wx.showShareImageMenu({ path, fail() {} }); })   // 原型 share:vibrate(10)
        .catch(() => toast('卡片没画出来，稍后再试'));
    },
    walkAnother() {
      const id = this.data.info && this.data.info.cityId;
      this.triggerEvent('close');
      wx.navigateTo({ url: id ? '/subpackageJourney/pages/xmas/city/index?city=' + id : '/subpackageJourney/pages/xmas/index' });
    },
    goHome() { this.triggerEvent('close'); wx.switchTab({ url: '/pages/index/index' }); },
    /** 卡片画成一张 1080×1440 的图(保存 / 分享共用,画一次缓存) */
    _image() {
      if (this._imgPath) return Promise.resolve(this._imgPath);
      if (this.data.busy) return Promise.reject(new Error('busy'));
      this.setData({ busy: true });
      const info = this.data.info || {};
      return new Promise((resolve, reject) => {
        this.createSelectorQuery().select('#xfCanvas').fields({ node: true, size: true }).exec((res) => {
          const canvas = res && res[0] && res[0].node;
          if (!canvas) { reject(new Error('no canvas')); return; }
          canvas.width = W; canvas.height = H;
          const x = canvas.getContext('2d');
          const load = (src) => new Promise((ok) => { if (!src) { ok(null); return; } const im = canvas.createImage(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
          const rr = (dx, dy, dw, dh, r) => { x.beginPath(); x.moveTo(dx + r, dy); x.arcTo(dx + dw, dy, dx + dw, dy + dh, r); x.arcTo(dx + dw, dy + dh, dx, dy + dh, r); x.arcTo(dx, dy + dh, dx, dy, r); x.arcTo(dx, dy, dx + dw, dy, r); x.closePath(); };
          const cover = (im, dx, dy, dw, dh, r) => { x.save(); rr(dx, dy, dw, dh, r); x.clip(); if (im) { const s = Math.max(dw / im.width, dh / im.height), w = im.width * s, h = im.height * s; x.drawImage(im, dx + (dw - w) / 2, dy + (dh - h) / 2, w, h); } else { x.fillStyle = '#E9DFC8'; x.fillRect(dx, dy, dw, dh); } x.restore(); }; /* ds-ok 保存 / 分享图的画布色(原型 xmCardImage),canvas 读不到 CSS token */
          const tiles = info.tiles || [];
          Promise.all([load(info.plate)].concat(tiles.map((t) => load(t.src)))).then(([hd, ...ims]) => {
            x.fillStyle = '#F7F1E3'; x.fillRect(0, 0, W, H); /* ds-ok 保存 / 分享图的画布色(原型 xmCardImage),canvas 读不到 CSS token */
            cover(hd, 40, 40, W - 80, 260, 36);
            const g = x.createLinearGradient(0, 160, 0, 300); g.addColorStop(0, 'rgba(10,12,28,0)'); g.addColorStop(1, 'rgba(10,12,28,.75)'); /* ds-ok 保存 / 分享图的画布色(原型 xmCardImage),canvas 读不到 CSS token */
            x.fillStyle = g; rr(40, 40, W - 80, 260, 36); x.fill();
            x.fillStyle = '#FFFFFF'; x.font = '700 72px sans-serif'; x.fillText('圣诞快乐', 80, 270); /* ds-ok 保存 / 分享图的画布色(原型 xmCardImage),canvas 读不到 CSS token */
            const n = ims.length, top = 340, gh = 900, gap = 16;
            const rows = n === 5 ? [2, 3] : n <= 2 ? [n] : n <= 4 ? [2, n - 2] : [3, n - 3];
            let k = 0;
            rows.forEach((m, ri) => { const rh = (gh - gap * (rows.length - 1)) / rows.length, cw = (W - 80 - gap * (m - 1)) / m; for (let j = 0; j < m && k < n; j++, k++) cover(ims[k], 40 + j * (cw + gap), top + ri * (rh + gap), cw, rh, 24); });
            x.fillStyle = '#4A3B22'; x.font = '600 36px sans-serif'; x.fillText(((info.city ? info.city + ' · ' : '') + (info.route || '')).slice(0, 26), 50, 1320); /* ds-ok 保存 / 分享图的画布色(原型 xmCardImage),canvas 读不到 CSS token */
            x.fillStyle = '#9A7A33'; x.font = '600 32px sans-serif'; x.fillText(info.date + ' · ' + info.no + ' · 城瘾 · 圣诞寻树', 50, 1380); /* ds-ok 保存 / 分享图的画布色(原型 xmCardImage),canvas 读不到 CSS token */
            wx.canvasToTempFilePath({ canvas, fileType: 'jpg', quality: 0.9, success: (r) => { this._imgPath = r.tempFilePath; resolve(r.tempFilePath); }, fail: reject });
          }).catch(reject);
        });
      }).then((p) => { this.setData({ busy: false }); return p; }, (e) => { this.setData({ busy: false }); throw e; });
    },
  },
});
