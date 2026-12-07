// 圣诞寻树 · 收尾三步(原型 xmBaubles / xmCard / xmDone,2026-12-06 终审):
//   garland  今晚走过的树挂成一串圣诞球,逐个亮起(减少动态效果:一次全亮)→「拼成圣诞卡」
//   card     唯一的一张卡:编号、日期、城与路线、拿到的徽章、领取码;保存到相册 / 发给朋友(图片分享)/ 收好了
//   done     安静的完成面板:我的圣诞卡(本机,随时重开)、结局提示、再走一条、回到首页
// 只用 opacity / transform 过渡(类名切换),不加 @keyframes、不动布局属性;无声音,只在卡拼好时轻震一次。
const XP = require('../../utils/xmas-play.js');
const toast = require('../../../../utils/toast.js');

const STEP_MS = 110;      // 圣诞球逐个亮起的间隔(原型 110ms)
const W = 1080, H = 1440; // 保存 / 分享图尺寸(原型 xmCardImage)

Component({
  properties: {
    info: { type: Object, value: null },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { stage: 'garland', lit: 0, whole: false, cards: [], busy: false },
  observers: {
    info(v) { if (v && v.show && !this._started) { this._started = true; this._start(); } },
  },
  lifetimes: {
    detached() { (this._timers || []).forEach(clearTimeout); this._timers = []; },
  },
  methods: {
    _later(fn, ms) { (this._timers = this._timers || []).push(setTimeout(fn, ms)); },
    _start() {
      const n = (this.data.info && this.data.info.tiles || []).length;
      if (this.data.reducedMotion) { this.setData({ stage: 'garland', lit: n }); return; }
      this.setData({ stage: 'garland', lit: 0 });
      for (let i = 1; i <= n; i++) this._later(() => this.setData({ lit: i }), 300 + i * STEP_MS);
    },
    toCard() {
      const info = this.data.info;
      if (!info) return;
      XP.saveCard({ runKey: info.runKey, no: info.no, code: info.code, date: info.date, city: info.city, route: info.route,
        ending: info.ending, tiles: (info.tiles || []).map((t) => ({ name: t.name, own: t.own })), prize: info.prize ? info.prize.t : '' });
      this.setData({ stage: 'card', whole: !!this.data.reducedMotion });
      if (!this.data.reducedMotion) this._later(() => { this.setData({ whole: true }); this._buzz(); }, 300 + (info.tiles || []).length * 160);
    },
    _buzz() { if (this.data.reducedMotion) return; try { wx.vibrateShort({ type: 'light', fail() {} }); } catch (e) { /* 震不了就算了 */ } },
    keepCard() { this.setData({ stage: 'done', cards: XP.readCards() }); },
    openCards() { this.setData({ stage: 'cards', cards: XP.readCards() }); },
    backToDone() { this.setData({ stage: 'done' }); },
    saveCard() { this._image().then((path) => new Promise((ok, no) => wx.saveImageToPhotosAlbum({ filePath: path, success: ok, fail: no })))
      .then(() => { toast.success('已保存到相册'); this._buzz(); })
      .catch(() => toast('没能保存，请允许保存到相册')); },
    shareCard() {
      if (typeof wx.showShareImageMenu !== 'function') { toast('先保存到相册再发吧'); return; }
      this._image().then((path) => wx.showShareImageMenu({ path, fail() {} }))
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
