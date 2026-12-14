'use strict';
/* 圣诞颂歌 · 结尾三页(业主 2026-12-14 第五版原型):收集的东西 · 我拍的照片(一张没拍就不出这一页)· 别人的祝福。
 * 「继续」翻页,第三页变「结束」→ 留一句(给明年的自己 / 给陌生人,40 字以内,可挑一张这一晚拍的照片;放到树下 / 收好 / 跳过)
 * → 分享卡(六件都找到过才解锁「保存图片」,丢下的也算找到过;解锁有动效)→ 完成 = done 事件,宿主进收尾页。
 * 放在 playkit 分包,xmas-finale 经 componentPlaceholder 引用,不占 pages/play 的体积。读数读不到就不出那一行(不编数)。
 * 只动 opacity / transform;减少动态效果时直接是终态。 */
const C = require('../../utils/carol-items.js');
const toast = require('../../../../utils/toast.js');
const gate = require('../../../../utils/xmas-gate.js');
const { haptic } = require('../../../../utils/motion.js');

const OUT_MS = 380;      // proto-sheet 收回后卸载
const STEP_MS = 110;     // 格子逐个亮起
const W = 1080;          // 保存图宽
const CARD_PX = 318;     // 原型分享白卡宽(px)

Component({
  properties: {
    info: { type: Object, value: null },
    line: { type: String, value: '' },
    navTop: { type: Number, value: 52 },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { pages: ['items', 'wishes'], at: 0, shelf: [], got: 0, left: 6, lit: 0, rows: [], wishes: [], pulse: '', km: '', time: '', meta: '', logo: '',
    view: null, viewOn: false, msgShow: false, msgOut: false, to: 'other', text: '', picks: [], pick: '', busy: false,
    shareShow: false, shareOut: false, shareLit: 0, locked: true, pop: false },
  observers: {
    info(v) { if (v && !this._started) { this._started = true; this._start(v); } },
  },
  lifetimes: {
    detached() { this._clear(); },
  },
  methods: {
    noop() {},
    _later(fn, ms) { (this._timers = this._timers || []).push(setTimeout(fn, ms)); },
    _clear() { (this._timers || []).forEach(clearTimeout); this._timers = []; },
    _buzz() { haptic({ type: 'light', reducedMotion: this.data.reducedMotion }); },
    _start(info) {
      const photos = (info.photos || []).filter(Boolean);
      const meta = [info.city, '圣诞颂歌', info.date].filter(Boolean).join(' · ');
      this.setData({ pages: photos.length ? ['items', 'photos', 'wishes'] : ['items', 'wishes'], rows: C.photoRows(photos), picks: photos.slice(0, 5),
        km: info.km || '', time: info.time || '', meta, logo: C.base() + 'logo-dark.png' });
      const run = info.routeSessionId;
      if (!run) { this.done(); return; }
      // 没有排程(老后端 / 排程上线前走完的局)= 不放三页,也不出留一句,直接收尾页
      // 读失败:再试一次,还不行就用游玩页 carol-pick 已有的六格(info.bag);都没有 = 老后端 → 收尾页
      const load = (again) => C.req('/api/xmas-card/items', { routeSessionId: run }).then((r) => {
        if (r.plan) this._shelf(C.view(r));
        else if (r._err !== undefined && again) load(false);
        else if (r._err !== undefined && info.bag && info.bag.shelf) this._shelf(info.bag);
        else this.done();
      });
      load(true);
      C.req('/api/xmas-card/wishes', { routeSessionId: run }).then((r) => {
        const list = ((r && r.list) || []).map((w, k) => ({ k, text: w.text || '', photo: w.photo || '', from: gate.cityName(w.cityCode) }));
        if (list.length) this.setData({ wishes: list }); else this.setData({ pages: this.data.pages.filter((p) => p !== 'wishes') });   // 没有别人的祝福:这一页不出
      });
      // 先报这一局跟了哪个幽灵(一局一次),回全国读数;没有结局码就只读数(原来在「树下留一句」弹窗里)
      const mine = info.endingKey;
      C.req(mine ? '/api/xmas-card/ending' : '/api/xmas-card/pulse', mine ? { routeSessionId: run, ending: info.endingKey } : {})
        .then((d) => this.setData({ pulse: d && !d._err ? C.pulseLine(d) : '' }));
    },
    _shelf(v) {
      const shelf = v.shelf.map((it) => Object.assign(it, { hero: C.hero(it.id) }));
      this.setData({ shelf, got: v.found.length, left: v.left });
      this._light();
    },
    _light() {
      const n = this.data.shelf.length;
      if (this.data.reducedMotion) { this.setData({ lit: n }); return; }
      this.setData({ lit: 0 });
      for (let i = 1; i <= n; i++) this._later(() => this.setData({ lit: i }), 120 + (i - 1) * STEP_MS);
    },
    /* ---------- 翻页:左右滑(> 40px)或点点;第一页每次回来格子重新亮一遍 ---------- */
    onTs(e) { const t = e.touches && e.touches[0]; this._sx = t ? t.clientX : null; this._sy = t ? t.clientY : null; },
    onTe(e) {
      const t = e.changedTouches && e.changedTouches[0];
      if (this._sx == null || !t) return;
      const dx = t.clientX - this._sx, dy = t.clientY - this._sy;
      this._sx = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) this._go(this.data.at + (dx < 0 ? 1 : -1));
    },
    pageTo(e) { this._go(Number(e.currentTarget.dataset.i) || 0); },
    _go(n) {
      const at = Math.max(0, Math.min(this.data.pages.length - 1, n));
      if (at === this.data.at) return;
      this.setData({ at });
      if (at === 0) this._light();
    },
    next() {
      if (this.data.at < this.data.pages.length - 1) { this._go(this.data.at + 1); return; }
      this._openMsg();
    },
    /* ---------- 点一件转着看 / 看大图 ---------- */
    openItem(e) {
      const it = this.data.shelf.find((x) => x.id === e.currentTarget.dataset.id);
      if (!it) return;
      if (!it.got) { toast('这一局还没找到'); return; }
      this.setData({ view: it, viewOn: this.data.reducedMotion });
      if (!this.data.reducedMotion) this._later(() => this.setData({ viewOn: true }), 16);
    },
    closeItem() {
      if (this.data.reducedMotion) { this.setData({ view: null, viewOn: false }); return; }
      this.setData({ viewOn: false });
      this._later(() => this.setData({ view: null }), 280);
    },
    openPhoto(e) { const src = e.currentTarget.dataset.src; if (src) wx.previewImage({ current: src, urls: (this.data.info.photos || []).concat(this.data.wishes.map((w) => w.photo)).filter(Boolean) }); },
    /* ---------- 留一句 ---------- */
    _openMsg() { this.setData({ msgShow: true, msgOut: false, to: 'other', text: '', pick: '' }); this._buzz(); },
    setTo(e) { this.setData({ to: e.currentTarget.dataset.to === 'self' ? 'self' : 'other' }); },
    onInput(e) { this.setData({ text: String((e.detail && e.detail.value) || '').slice(0, 40) }); },
    togglePick(e) { const src = e.currentTarget.dataset.src; this.setData({ pick: this.data.pick === src ? '' : src }); },
    send() {
      const info = this.data.info || {}, text = this.data.text.trim(), pick = this.data.pick, to = this.data.to;
      if (this.data.busy) return;
      if (!text && !pick) { toast('写一句或挑一张照片'); return; }
      if (!info.routeSessionId) { toast('这一局还没连上，稍后再试'); return; }
      this.setData({ busy: true });
      C.req('/api/xmas-card/wish', { routeSessionId: info.routeSessionId, text, to, photo: pick }).then((r) => {
        this.setData({ busy: false });
        if (r._err !== undefined) { if (r._err) toast(r._err); return; }
        toast(to === 'self' ? '收好了，明年见' : '放到树下了');
        this._buzz();
        this._toShare();
      });
    },
    skipMsg() { this._toShare(); },
    _closeMsg() {
      if (!this.data.msgShow) return;
      if (this.data.reducedMotion) { this.setData({ msgShow: false }); return; }
      this.setData({ msgOut: true });
      this._later(() => this.setData({ msgShow: false, msgOut: false }), OUT_MS);
    },
    /* ---------- 分享:六格依次亮起;都找到过才解锁(锁淡出、按钮轻弹一下) ---------- */
    _toShare() {
      if (this.data.shareShow || this._sharing) return;
      this._sharing = true;
      const wait = this.data.msgShow && !this.data.reducedMotion ? OUT_MS : 0;   // 留一句收回去以后,分享卡才长出来
      this._closeMsg();
      // 分享前再读一次六件(背包里刚丢 / 结局前刚补齐的都算上)
      C.req('/api/xmas-card/items', { routeSessionId: (this.data.info || {}).routeSessionId }).then((r) => { if (r.plan) this._shelf(C.view(r)); this._later(() => this._share(), wait); });
    },
    _share() {
      const n = this.data.shelf.length, open = this.data.left === 0, rm = this.data.reducedMotion;
      this.setData({ shareShow: true, shareOut: false, shareLit: rm ? n : 0, locked: !(rm && open), pop: false });
      if (rm) return;
      for (let i = 1; i <= n; i++) this._later(() => this.setData({ shareLit: i }), 200 + (i - 1) * STEP_MS);
      if (!open) return;
      this._later(() => { this.setData({ locked: false, pop: true }); this._buzz(); }, 200 + n * STEP_MS + 450);
      this._later(() => this.setData({ pop: false }), 200 + n * STEP_MS + 730);
    },
    share() {
      if (this.data.locked) { toast(this.data.left ? '集齐 6 件才能分享' : '马上就好'); return; }
      if (this.data.busy) return;
      this._image().then((path) => new Promise((ok, no) => wx.saveImageToPhotosAlbum({ filePath: path, success: ok, fail: no })))
        .then(() => { toast.success('已保存到相册'); this._buzz(); })
        .catch(() => toast('没能保存，请允许保存到相册'));
    },
    done() {
      if (this._done) return;
      this._done = true;
      if (!this.data.shareShow || this.data.reducedMotion) { this.triggerEvent('done'); return; }
      this.setData({ shareOut: true });   // 分享卡先收回,再进收尾页
      this._later(() => this.triggerEvent('done'), OUT_MS);
    },
    onMsgMask() { if (!this.data.text && !this.data.pick) this.skipMsg(); },   // 写了字 / 挑了照片:点空白、下拖、返回都不丢,只认「跳过」或发出
    /** 保存图:只画白卡(字标 + 六件拾得 + n/6、两行三格、城市 · 圣诞颂歌 · 日期 / 公里),按原型 318px 排版放大到 W 宽 */
    _image() {
      if (this._img) return Promise.resolve(this._img);
      this.setData({ busy: true });
      const S = W / CARD_PX, P = 12, IN = CARD_PX - P * 2, GAP = 4, CELL = (IN - GAP * 2) / 3, GT = P + 32 + 12, MY = GT + CELL * 2 + GAP + 12 + 8;
      const H = Math.round((MY + 8 + P) * S), shelf = this.data.shelf;
      return new Promise((resolve, reject) => {
        this.createSelectorQuery().select('#ceCanvas').fields({ node: true }).exec((res) => {
          const cv = res && res[0] && res[0].node;
          if (!cv) { reject(new Error('no canvas')); return; }
          cv.width = W; cv.height = H;
          const x = cv.getContext('2d');
          const load = (src) => new Promise((ok) => { if (!src) { ok(null); return; } const im = cv.createImage(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
          Promise.all([load(this.data.logo)].concat(shelf.map((it) => load(it.got ? it.hero : '')))).then(([logo, ...ims]) => {
            x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, W, H); /* ds-ok 分享白卡(同 .xp-card),canvas 读不到 CSS token */
            if (logo) { const lw = 64 * S, lh = Math.min(32 * S, lw * logo.height / logo.width); x.drawImage(logo, P * S, (P + 16) * S - lh / 2, lw, lh); }
            x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillStyle = '#111111'; /* ds-ok 同 --xp-ink */
            x.font = '700 ' + Math.round(18 * S) + 'px sans-serif'; x.fillText('六件拾得', (P + 72) * S, (P + 16) * S);
            x.textAlign = 'right'; x.font = '700 ' + Math.round(15 * S) + 'px sans-serif'; x.fillText(this.data.got + ' / 6', (CARD_PX - P) * S, (P + 16) * S);
            shelf.forEach((it, i) => {
              const cx = (P + (i % 3) * (CELL + GAP)) * S, cy = (GT + Math.floor(i / 3) * (CELL + GAP)) * S, cw = CELL * S;
              x.fillStyle = it.got ? '#0B0F21' : '#2C2F3A'; x.fillRect(cx, cy, cw, cw); /* ds-ok 同原型分享格底色 */
              if (ims[i]) x.drawImage(ims[i], cx, cy, cw, cw);
            });
            x.fillStyle = '#6B6B70'; x.font = Math.round(11 * S) + 'px sans-serif'; x.textAlign = 'left'; x.fillText(this.data.meta, P * S, MY * S); /* ds-ok 同 --xp-sub */
            if (this.data.km) { x.textAlign = 'right'; x.fillText(this.data.km + ' 公里', (CARD_PX - P) * S, MY * S); }
            wx.canvasToTempFilePath({ canvas: cv, fileType: 'jpg', quality: 0.9, success: (r) => { this._img = r.tempFilePath; resolve(r.tempFilePath); }, fail: reject });
          }).catch(reject);
        });
      }).then((p) => { this.setData({ busy: false }); return p; }, (e) => { this.setData({ busy: false }); throw e; });
    },
  },
});
