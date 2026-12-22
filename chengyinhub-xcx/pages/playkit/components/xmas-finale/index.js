// 圣诞寻树 · 收尾(原型 xmBaubles / xmCard / xmDone / xmCards,2026-12-06 终审):
//   garland  剪纸圣诞球从近处拉远(1.1s,scale 4.5 → 1)→「圣诞快乐」停 0.9s → 揭开:今晚走过的树挂成一串,逐个亮起(110ms)
//            → 一句话 +「拼成圣诞卡」;点任何地方提前揭开。雪只落在这一页的底层画布上(文字、按钮在它上面)。
//   card     唯一的一张卡:照片逐格拼上(160ms),拼好镶金边、轻震;徽章、领取码;保存到相册 / 发给朋友 / 收好了
//   done     圣诞颂歌收尾页(业主 12-10 定稿 xm-finale):深炭底、字标、2027(写法 A,年份按日期)、祝福、参加圣诞抽奖、我的圣诞卡、本城图鉴、再走一条;
//            cards = 我的圣诞卡列表;lot = 圣诞抽奖照片卡(xm-pop,底部弹起不滚动,保存图片 = 只画白卡存相册)
// 只动 opacity / transform / clip-path(类名过渡 + this.animate + 定时改 rotate),不加 @keyframes;无声音。
// 彩球挂上之后按 xbauSwing2 左右摆(±2°,4s,绕自己的中心,每颗提前 0.7s);拼卡时花环淡出、卡淡入(原型 .xbau.out → .xcard.in)。
// 我的圣诞卡是压在完成面板上的玻璃底板(原型 listSheet);图鉴一行去本城的图鉴。
// 减少动态效果:不摆、不翻、不下雪,色带和卡直接是终态。雪画布在字和按钮下面。
const { ticketWalletUrl } = require('../../utils/ticket-wallet-url.js');
const XC = require('../../utils/xmas-cards.js');
const XP = { isCarol: require('../../../../utils/xmas-gate.js').isCarol, readCards: XC.readCards, saveCard: XC.saveCard };
const XE = require('../../utils/xmas-end.js');
const toast = require('../../../../utils/toast.js');
const cyModal = require('../../../../utils/modal.js');
const { ALBUM_SAVE, classifyAlbumSaveError } = require('../../../../utils/album-save-outcome.js');
const { haptic } = require('../../../../utils/motion.js');
const { releaseNativeBackGuards } = require('../../../../utils/native-back-guard.js');

const STEP_MS = 110;      // 圣诞球逐个亮起的间隔(原型 110ms)
const W = 1080;           // 照片卡保存图宽
const LOT_OUT_MS = 380;    // proto-sheet 收回后卸载(原型 sheet close 380ms)
const LOT_PX = 354;       // 抽奖白卡在原型里的宽(390 - 弹窗左右 18×2);画到 W 宽,高度按原型排版算

Component({
  properties: {
    info: { type: Object, value: null },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { stage: 'garland', art: '', inOn: false, t1: false, sway2: false, gone: false, lit: 0, goOn: false, sheetOn: false, cards: [], cardsOn: false, cardsOut: false, busy: false, navTop: 52, xe: {}, ev: {}, lot: null, pagesLine: '', lotShow: false, lotOut: false, swing: false, sway: [], flip: false },
  observers: {
    info(v) { if (v && v.show && !this._started) { this._started = true; this._start(); } },
  },
  lifetimes: {
    attached() { if (this.renderer === 'skyline') this.setData({ _sky: true }); },
    detached() { this._detached = true; this._clear(); this._snowOff = true; this._swingOff = true; },
  },
  // r17-L07(c5 P1-5):雪的画布循环切后台就停,回前台接着下。官方自定义组件 pageLifetimes(developers.weixin.qq.com/miniprogram/dev/framework/custom-component/lifetimes.html)
  pageLifetimes: {
    hide() { this._snowHidden = true; },
    show() {
      this._snowHidden = false;
      if (this._snowParked && this._snowLoop && !this._detached) { this._snowParked = false; this._snowLoop(); }
    },
  },
  methods: {
    _later(fn, ms) { (this._timers = this._timers || []).push(setTimeout(fn, ms)); },
    _clear() { (this._timers || []).forEach(clearTimeout); this._timers = []; this._swingOff = true; clearTimeout(this._swingT); clearTimeout(this._lotT); },
    _buzz() { haptic({ type: 'light', reducedMotion: this.data.reducedMotion }); },
    _start() {
      if (this.data.info.carol) {
        this.setData({ inOn: true, stage: 'pages', navTop: this._nav(), pagesLine: XE.view(this.data.info).line });
        return;
      }
      const rm = this.data.reducedMotion;
      // 开场卡(业主 12-13 Figma「城瘾 · 圣诞颂歌宣传图」7 号图,替换红底剪纸球):花环 / Merry Christmas / 礼物,素材在 xmas-end/card-*
      this.setData({ art: XE.asset('card-'), stage: 'garland', inOn: rm, t1: rm, sway2: false, gone: false, lit: 0, goOn: false, swing: false, sway: [], flip: false });
      if (rm) { this._reveal(); return; }
      // 花环从上面垂下来 → 字从左写到右、礼物弹起 → 花环晃一下 → 揭开今晚的树
      this._later(() => this.setData({ inOn: true }), 16);
      this._later(() => this.setData({ t1: true }), 900);
      [1300, 2500].forEach((t, i) => this._later(() => this.setData({ sway2: !i }), t));
      this._later(() => this._reveal(), 3600);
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
          if (this._snowHidden) { this._snowParked = true; return; }   // r17-L07:切后台停雪,回来接着下
          x.clearRect(0, 0, Wc, Hc);
          f.forEach((p) => {
            p.y += 0.5 + p.z * 1.4; p.x += Math.sin((p.y + p.z * 99) / 60) * 0.4;
            if (p.y > Hc) { p.y = -4; p.x = Math.random() * Wc; }
            x.globalAlpha = 0.35 + p.z * 0.55; x.fillStyle = '#FFFFFF'; /* ds-ok 原型雪片 */
            x.beginPath(); x.arc(p.x, p.y, 1 + p.z * 2.2, 0, 6.29); x.fill();
          });
          cv.requestAnimationFrame(loop);
        };
        this._snowLoop = loop;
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
      if (this.data.reducedMotion) { this._pages(); return; }
      this.setData({ flip: true, swing: false });
      this._later(() => this._pages(), 420);   // 业主 12-14:花环之后是结尾三页(拾得 / 照片 / 祝福)→ 留一句 → 分享 → 收尾页
    },
    /** 结尾三页只给圣诞颂歌的局,一局只放一次(本机按局记下):重进已走完的局、1.03 走完的局直接收尾页 */
    _pages() {
      const info = this.data.info || {}, K = 'cy_carol_end_v1';
      let seen = {};
      try { seen = wx.getStorageSync(K) || {}; } catch (e) { /* 读不到当没放过 */ }
      if (!XP.isCarol(String(info.runKey).split(':')[0]) || seen[info.runKey]) { this.keepCard(); return; }
      seen[info.runKey] = 1;
      try { wx.setStorageSync(K, seen); } catch (e) { /* 存不下:下次重进再放一遍 */ }
      this.setData({ stage: 'pages', navTop: this._nav(), pagesLine: XE.view(info).line });
    },
    _nav() {
      let navTop = 52;
      try { const mb = wx.getMenuButtonBoundingClientRect(); if (mb && mb.top) navTop = mb.top; } catch (e) { /* 取不到胶囊就按原型 52px */ }
      XE.ensureFont();
      return navTop;
    },
    onGold() { this.triggerEvent('gold'); },
    onReplay() { this.triggerEvent('replay'); },
    onNight(e) { this.setData({ nightOn: e.detail.on }); },
    onWallet() {
      const url = ticketWalletUrl(this.data.info.topicId);
      // 整页返回守卫(page-container)还挂着时 navigateBack 只退掉守卫、页面不动:先撤守卫再走
      releaseNativeBackGuards(() => {
        const stack = getCurrentPages();
        if (stack.length > 1 && '/' + stack[stack.length - 2].route === url.split('?')[0]) wx.navigateBack();
        else wx.redirectTo({ url });
      });
    },
    keepCard() {
      const info = this.data.info || {}, navTop = this._nav();
      this.setData({ stage: 'done', cards: XP.readCards(), sheetOn: this.data.reducedMotion, navTop,
        xe: { logoLight: XE.asset('logo-light.png'), logoDark: XE.asset('logo-dark.png'), div1: XE.asset('divider-1.png'), div2: XE.asset('divider-2.png') },
        ev: XE.view(info), lot: XE.grid(info.photos, XE.fitSize(this._screen()), (info.tiles || []).map((t) => t.src)) });
      if (!this.data.reducedMotion) this._later(() => this.setData({ sheetOn: true }), 16);
      this._buzz();
    },
    /** 参加圣诞抽奖(xm-pop):app 标准底部卡(proto-sheet 中性浅卡)从按钮长出,收尾页压暗留在后面 */
    openLottery() {
      if (this.data.lotShow || this._lotPending) return;
      const w = this.selectComponent && this.selectComponent('#xmasWish');
      if (w && w.data && w.data.show) {
        w.close();
        this._lotPending = true;
        this._later(() => {
          this._lotPending = false;
          if (this.data.stage === 'done') this._showLottery();
        }, this.data.reducedMotion ? 0 : LOT_OUT_MS);
        return;
      }
      this._showLottery();
    },
    _showLottery() {
      clearTimeout(this._lotT);
      // 夜间弹层挂载时已上报。即使玩家刚手动关掉它，切换卡片后也不重新挂载。
      this.setData({ lotShow: true, lotOut: false, saveNotice: false, nightSeen: true, rulesOn: false });
      this._buzz();
    },
    toggleRules() { this.setData({ rulesOn: !this.data.rulesOn }); },   // r17-L03 活动规则在抽奖底部卡里换页
    /** 点空白 / 关闭 / 下拖 / 返回:先让卡收回(out),落定后卸载(同 list-sheet / map-popup 的 380ms) */
    closeLottery() {
      if (!this.data.lotShow || this.data.lotOut) return;
      if (this.data.reducedMotion) { this.setData({ lotShow: false, lotOut: false }); return; }
      this.setData({ lotOut: true });
      clearTimeout(this._lotT);
      this._lotT = setTimeout(() => { if (this.data.lotOut) this.setData({ lotShow: false, lotOut: false }); }, LOT_OUT_MS);
    },
    /** 抽奖卡的深色字标没载出来:带一次缓存参数重试(保存的图也跟着用这个地址) */
    onLogoLoad() { this._logoOk = true; },   // 只给 harness 读(不渲染,不走 setData)
    onLogoError() {
      const src = (this.data.xe || {}).logoDark || '';
      this._logoOk = false;
      if (!src || /[?&]r=1$/.test(src)) return;
      this.setData({ xe: Object.assign({}, this.data.xe, { logoDark: src + (src.indexOf('?') >= 0 ? '&' : '?') + 'r=1' }) });
    },
    /** 屏幕尺寸(rpx 换算与安全区),给方阵边长定一屏放得下 */
    _screen() {
      try {
        const w = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync();
        return { width: w.windowWidth, height: w.windowHeight, safeBottom: w.safeArea ? Math.max(0, w.screenHeight - w.safeArea.bottom) : 0 };
      } catch (e) { return null; }
    },
    openCards() {
      if (this._lotPending || this.data.lotShow || this.data.saveNotice) return;
      const rm = this.data.reducedMotion;
      this.setData({ stage: 'cards', nightSeen: true, cards: XP.readCards(), cardsOn: rm, cardsOut: false });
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
    /** 保存图片:只画白色照片卡(含抽奖码),存进相册 */
    saveLottery() { this._toAlbum(this._lotImage()); },
    _toAlbum(img) { img.then((path) => new Promise((ok, no) => wx.saveImageToPhotosAlbum({ filePath: path, success: ok, fail: no })))
      .then(() => {
        if (this._detached) return;
        this.setData({ saveNotice: true });
        this.closeLottery();
        this._later(() => {
          if (this.data.lotShow) return;
          toast.success('已保存到相册', { duration: 1800 }); this._buzz();
          this._later(() => this.setData({ saveNotice: false }), 2000);
        }, this.data.reducedMotion ? 0 : LOT_OUT_MS);
      })
      .catch((e) => this._albumFail(e, img)); },
    /** c1-P2-10:与主收尾页同一套 —— 取消 / 画布忙不提示;没有相册权限说明原因、带去设置,回来开了自动重存;其它失败才说再试 */
    _albumFail(e, img) {
      if (this._detached || (e && e.message === 'busy')) return;
      const kind = e && e.errMsg ? classifyAlbumSaveError(e) : ALBUM_SAVE.FAILED;
      if (kind === ALBUM_SAVE.CANCELLED) return;
      if (kind !== ALBUM_SAVE.DENIED) { toast('没能保存，再试一次'); return; }
      cyModal.show({
        title: '需要相册权限', content: '保存照片卡要用到相册，请在设置里打开「保存到相册」，回来会自动保存。',
        confirmText: '去设置', cancelText: '先不存',
        success: (r) => {
          if (!r || !r.confirm || this._detached) return;
          wx.openSetting({ success: (st) => {
            if (!this._detached && st && st.authSetting && st.authSetting['scope.writePhotosAlbum'] === true) this._toAlbum(img);
          } });
        },
      });
    },
    /** 返回(原型 xe-back):收起收尾层,离开游玩页 */
    goBack() { this.triggerEvent('close'); releaseNativeBackGuards(() => wx.navigateBack({ fail() { wx.switchTab({ url: '/pages/index/index' }); } })); },
    walkAnother() {
      const id = this.data.info && this.data.info.cityId;
      this.triggerEvent('close');
      wx.navigateTo({ url: id ? '/subpackageJourney/pages/xmas/city/index?city=' + id : '/subpackageJourney/pages/xmas/index' });
    },
    /** 画布公用的一段(圣诞卡与抽奖白卡共用):取 #xfCanvas、定 w×h、载图、画、导出;同一张图画一次缓存在 this._img[key] */
    _paint(key, w, h, srcs, draw) {
      this._img = this._img || {};
      if (this._img[key]) return Promise.resolve(this._img[key]);
      if (this.data.busy) return Promise.reject(new Error('busy'));
      this.setData({ busy: true });
      return new Promise((resolve, reject) => {
        this.createSelectorQuery().select('#xfCanvas').fields({ node: true, size: true }).exec((res) => {
          const canvas = res && res[0] && res[0].node;
          if (!canvas) { reject(new Error('no canvas')); return; }
          canvas.width = w; canvas.height = h;
          const x = canvas.getContext('2d');
          const load = (src) => new Promise((ok) => { if (!src) { ok(null); return; } const im = canvas.createImage(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
          const rr = (dx, dy, dw, dh, r) => { x.beginPath(); x.moveTo(dx + r, dy); x.arcTo(dx + dw, dy, dx + dw, dy + dh, r); x.arcTo(dx + dw, dy + dh, dx, dy + dh, r); x.arcTo(dx, dy + dh, dx, dy, r); x.arcTo(dx, dy, dx + dw, dy, r); x.closePath(); };
          const cover = (im, dx, dy, dw, dh, r, empty) => { x.save(); rr(dx, dy, dw, dh, r); x.clip(); if (im) { const s = Math.max(dw / im.width, dh / im.height), iw = im.width * s, ih = im.height * s; x.drawImage(im, dx + (dw - iw) / 2, dy + (dh - ih) / 2, iw, ih); } else { x.fillStyle = empty || '#E9DFC8'; x.fillRect(dx, dy, dw, dh); } x.restore(); }; /* ds-ok 保存 / 分享图的画布色(原型 xmCardImage),canvas 读不到 CSS token */
          Promise.all(srcs.map(load)).then((ims) => {
            draw(x, ims, { rr, cover });
            wx.canvasToTempFilePath({ canvas, fileType: 'jpg', quality: 0.9, success: (r) => { this._img[key] = r.tempFilePath; resolve(r.tempFilePath); }, fail: reject, complete: () => { ims.forEach((im) => { if (im) im.src = ''; }); canvas.width = canvas.height = 0; } });   // BUG-17b:导出后放照片解码与画布
          }).catch(reject);
        });
      }).then((p) => { this.setData({ busy: false }); return p; }, (e) => { this.setData({ busy: false }); throw e; });
    },
    /** 圣诞抽奖白卡(xm-pop .xp-card,原型 354px 宽)按原型排版放大到 W 宽:字标 + 圣诞抽奖 + 抽奖码、照片方阵、城市 · 圣诞颂歌 · 日期 / 棵树 · 张。
     *  只画白卡,不画卡外的三步和按钮。 */
    _lotImage() {
      const info = this.data.info || {}, lot = this.data.lot || XE.grid(info.photos, 0, (info.tiles || []).map((t) => t.src)), ev = this.data.ev && this.data.ev.meta ? this.data.ev : XE.view(info);
      const S = W / LOT_PX, P = 12, IN = LOT_PX - P * 2, GRID_TOP = P + 32 + 10, META_Y = GRID_TOP + IN + 10 + 8;
      const LH = Math.round((META_Y + 8 + 10) * S);
      const gap = 4, R = lot.rows.length || 1, rh = (IN - gap * (R - 1)) / R, cells = [];
      lot.rows.forEach((r, ri) => { const cw = (IN - gap * (r.cells.length - 1)) / r.cells.length; r.cells.forEach((c, j) => cells.push({ src: c.src, x: P + j * (cw + gap), y: GRID_TOP + ri * (rh + gap), w: cw })); });
      return this._paint('lot', W, LH, [(this.data.xe || {}).logoDark || XE.asset('logo-dark.png')].concat(cells.map((c) => c.src)), (x, [logo, ...ims], { cover }) => {
        const spaced = (t, px, py, sp, right) => { const cs = String(t).split(''), ws = cs.map((c) => x.measureText(c).width); let cx = right ? px - ws.reduce((a, b) => a + b, 0) - sp * (cs.length - 1) : px; cs.forEach((c, i) => { x.fillText(c, cx, py); cx += ws[i] + sp; }); };
        x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, W, LH); /* ds-ok 抽奖白卡(原型 .xp-card #fff),canvas 读不到 CSS token */
        if (logo) { const lw = 64 * S, lh = Math.min(32 * S, lw * logo.height / logo.width); x.drawImage(logo, P * S, (P + 16) * S - lh / 2, lw, lh); }
        x.textBaseline = 'middle'; x.textAlign = 'left';
        x.fillStyle = '#000000'; x.font = '700 ' + Math.round(18 * S) + 'px sans-serif'; spaced('圣诞照片卡', (P + 64 + 8) * S, (P + 16) * S, 3 * S); /* ds-ok 原型 .xp-t */
        x.font = '700 ' + Math.round(15 * S) + 'px sans-serif'; spaced(info.code || '', (LOT_PX - P) * S, (P + 16) * S, 1 * S, true);
        cells.forEach((c, i) => cover(ims[i], c.x * S, c.y * S, c.w * S, rh * S, 2 * S, '#EFEBE3')); /* ds-ok 空格底色(同 .xp-ph) */
        x.fillStyle = '#616161'; x.font = Math.round(11 * S) + 'px sans-serif'; x.fillText(ev.meta, P * S, META_Y * S); /* ds-ok 原型 .xp-meta */
        x.textAlign = 'right'; x.fillText(ev.count, (LOT_PX - P) * S, META_Y * S);
      });
    },
  },
});
