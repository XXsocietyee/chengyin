'use strict';
/* 圣诞颂歌 · 单页收尾。六件分享资格取本局物品回执，领取码单独由本人向服务端申请。
 * 隐藏空照片、空祝福。留言失败保留草稿，不代发、不代领。 */
const C = require('../../utils/carol-items.js');
const toast = require('../../../../utils/toast.js');
const gate = require('../../../../utils/xmas-gate.js');
const mediaDenied = require('../../utils/media-denied.js');
const { haptic } = require('../../../../utils/motion.js');

const OUT_MS = 380;      // proto-sheet 收回后卸载
const STEP_MS = 110;     // 格子逐个亮起
const W = 1080;          // 保存图宽
const CARD_PX = 318;     // 原型分享白卡宽(px)
const TREE_ART = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas-map/tree3d.png';

Component({
  properties: {
    info: { type: Object, value: null },
    line: { type: String, value: '' },
    navTop: { type: Number, value: 52 },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { pg: 'items', loadFail: false, noGift: false, moving: false, code: '', redeemed: false, walletBg: gate.MEDIA + 'wallet.jpg', shelf: [], got: 0, left: 6, lit: 0, rows: [], wishes: [], pulse: '', km: '', time: '', meta: '', logo: '',
    treeMode: false, treeCards: [], treeGot: 0, treeLeft: 5,
    view: null, viewOn: false, msgShow: false, to: 'other', text: '', picks: [], pick: '', busy: false,
    shareShow: false, shareOut: false, shareLit: 0, locked: true, pop: false },
  observers: {
    info(v) { if (v && !this._started) { this._started = true; this._start(v); } },
  },
  lifetimes: {
    attached() { if (this.renderer === 'skyline') this.setData({ _sky: true }); },
    detached() { this._gone = true; this._clear(); },
  },
  methods: {
    noop() {},
    _later(fn, ms) { if (this._gone) return; (this._timers = this._timers || []).push(setTimeout(fn, ms)); },
    _clear() { (this._timers || []).forEach(clearTimeout); this._timers = []; },
    _buzz() { haptic({ type: 'light', reducedMotion: this.data.reducedMotion }); },
    _start(info) {
      this._steps = ['items'];
      let seen = {};
      try { seen = wx.getStorageSync('cy_carol_end_v1') || {}; } catch (e) { /* 不影响通关 */ }
      const photos = (info.photos || []).filter(Boolean);
      const meta = [info.city, '圣诞颂歌', info.date].filter(Boolean).join(' · ');
      if (photos.length) this._steps.push('photos');
      const treeMode = gate.isCarol(info.topicId);   // 2026-12-18:每条路线都是 5 棵圣诞树 + 千元抽奖
      this.setData({ rows: C.photoRows(photos), picks: Array.from(new Set(photos.filter(Boolean))).slice(0, 5), treeMode,   // 真机 Q107c:照片 URL 本身作 wx:key,去空去重
        
        badge: info.endingKey === 'future' ? C.hero('candle') : '', km: info.km || '', time: info.time || '', meta, logo: C.base() + 'logo-dark.png' });
      const run = info.routeSessionId;
      if (treeMode && run) this._loadTrees(run);
      if (run && seen[info.runKey]) {
        this.setData({ pg: 'summary', finished: true });
        if (!treeMode) this._oldRun(run);
        return;
      }
      if (!run) { this.done(); return; }
      // 没有物品排程的旧局不展示空道具与分享入口。
      // 读失败:再试一次,还不行就用游玩页 carol-pick 已有的六格(info.bag);都没有就停在「正在整理」给「重试」——
      // 不跳金字、不记 cy_carol_end_v1,否则重进只剩摘要,「留一句」再也出不来。读到了但没有排程 = 旧局 → 收尾页
      const load = this._load = (again) => C.req('/api/xmas-card/items', { routeSessionId: run }).then((r) => {
        if (this._gone) return;
        if (r.plan) this._shelf(C.view(r));
        else if (r._err === undefined) this.done();
        else if (again) load(false);
        else if (info.bag && info.bag.shelf && info.bag.shelf.length) this._shelf(info.bag);
        else this.setData({ loadFail: true });
      });
      load(true);
      C.req('/api/xmas-card/wishes', { routeSessionId: run }).then((r) => {
        const list = ((r && r.list) || []).map((w, k) => ({ k, text: w.text || '', photo: w.photo || '', from: gate.cityName(w.cityCode) }));
        if (list.length && !this._gone && !this.data.msgShow && !this._sharing) { this._steps.push('wishes'); this.setData({ wishes: list }); }
      });
      // 先报这一局跟了哪个幽灵(一局一次),回全国读数;没有结局码就只读数(原来在「树下留一句」弹窗里)
      const mine = info.endingKey;
      C.req(mine ? '/api/xmas-card/ending' : '/api/xmas-card/pulse', mine ? { routeSessionId: run, ending: info.endingKey } : {})
        .then((d) => !this._gone && this.setData({ pulse: d && !d._err ? C.pulseLine(d) : '' }));
    },
    _shelf(v) {   // 更新时间：页面初次加载或主动重读物品结果
      if (!v.shelf || !v.shelf.length) { this.done(); return; }
      const shelf = v.shelf.map((it) => Object.assign({}, it, { hero: C.hero(it.id) }));
      this.setData({ shelf, got: v.found.length, left: v.left });
      this._img = '';
      this._light();
    },
    _light() {
      const n = this.data.shelf.length;
      if (this.data.reducedMotion) { this.setData({ lit: n }); return; }
      this.setData({ lit: 0 });
      for (let i = 1; i <= n; i++) this._later(() => this.setData({ lit: i }), 120 + (i - 1) * STEP_MS);
    },
    // 同一画面上淡出旧内容、升起下一组。空祝福不占位。
    _go(at) {
      if (this.data.moving || this.data.busy) return;
      const show = () => {
        const pg = (this._steps || [])[at] || 'message';
        this._at = at;   // z54 U4:第几步只给 js 用,不进视图层
        this.setData({ pg, moving: false, msgShow: pg === 'message' });
        if (pg === 'items') this._light();
        this._buzz();
      };
      if (this.data.reducedMotion) { show(); return; }
      this.setData({ moving: true });
      this._later(show, 260);
    },
    next() {
      if (this.data.loadFail && this._load) { this.setData({ loadFail: false }); this._load(false); return; }
      if (!this.data.shelf.length || this._sharing) return;
      this._go((this._at || 0) + 1);
    },
    back() {
      // z54 Q110j:‹ = 安卓返回 —— 流程中退一页;第一页 / 小结 / 圣诞快乐 / 票根上离开(交给收尾页的返回)
      const at = this._at || 0, pg = this.data.pg;
      if (this._sharing) return;
      if (at && pg !== 'summary' && pg !== 'gold' && pg !== 'ticket') this._go(at - 1);
      else this.triggerEvent('back');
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
    setTo(e) { this.setData({ to: e.currentTarget.dataset.to === 'self' ? 'self' : 'other' }); },
    onInput(e) { this.setData({ text: String((e.detail && e.detail.value) || '').slice(0, 40) }); },
    togglePick(e) { const src = e.currentTarget.dataset.src; this.setData({ pick: this.data.pick === src ? '' : src }); },
    send() {
      const info = this.data.info || {}, text = this.data.text.trim(), pick = this.data.pick, to = this.data.to;
      if (this.data.busy || this.data.moving) return;
      if (!text && !pick) { toast('写一句或挑一张照片'); return; }
      if (!info.routeSessionId) { toast('这一局还没连上，稍后再试'); return; }
      this.setData({ busy: true });
      C.req('/api/xmas-card/wish', { routeSessionId: info.routeSessionId, text, to, photo: pick }).then((r) => {
        if (this._gone) return;
        this.setData({ busy: false });
        if (r._err !== undefined) { if (r._err) toast(r._err); return; }
        // 给陌生人的话没过内容安全时服务端回 public:false(只有自己看得到):不说「放到树下了」
        toast(to === 'self' ? '收好了，明年见' : r.public === false ? '收好了' : '放到树下了');
        this._buzz();
        this._toShare();
      });
    },
    skipMsg() { if (!this.data.busy) this._toShare(); },
    _toShare() {
      if (this.data.shareShow || this._sharing) return;
      this._sharing = true;
      const wait = this.data.msgShow && !this.data.reducedMotion ? OUT_MS : 0;
      this.setData({ moving: !!wait });
      this._later(() => {
        this.setData({ msgShow: false, pg: 'summary', moving: false });
        this._later(() => { if (!this._giftSeen) this.openGift(); }, this.data.reducedMotion ? 0 : 1200);
      }, wait);
    },
    _loadTrees(run) {
      return C.req('/api/xmas-card/trees', { routeSessionId: run }).then((r) => {
        if (this._gone || !r || r._err || !Array.isArray(r.items)) return false;
        const treeCards = r.items.map((it) => {
          const ref = TREE_ART;
          const hasPhoto = !!(it.passed && it.photo);
          return { id: 'sh-t' + it.index, index: it.index, got: !!it.passed, hasPhoto, img: hasPhoto ? it.photo : ref };
        });
        const treeGot = Number(r.found || 0);
        const treeLeft = Math.max(0, 5 - treeGot);
        this.setData({ treeCards, treeGot, treeLeft });
        return true;
      });
    },
    openGift() {
      if (this._gone || this.data.pg !== 'summary' || this.data.shareShow || this.data.busy || this._autoGift) return;
      this._giftSeen = true;
      this._autoGift = true;
      this.setData({ busy: true });
      const run = (this.data.info || {}).routeSessionId;
      if (this.data.treeMode) {
        this._loadTrees(run).then((ok) => {
          if (this._gone || this.data.pg !== 'summary') return;
          this.setData({ busy: false });
          if (!ok) { this._autoGift = false; toast('没能核对圣诞树记录，请稍后重试'); return; }
          this._share();
        });
        return;
      }
      C.req('/api/xmas-card/items', { routeSessionId: run }).then(r => {
        if (this._gone || this.data.pg !== 'summary') return;
        this.setData({ busy: false });
        if (!r.plan && r._err === undefined) { this.setData({ noGift: true }); return; }   // 排程上线前的旧局:本来就没有六件,收起入口
        if (!r.plan) { this._autoGift = false; toast(r._err || '没能核对拾得记录，请稍后重试'); return; }
        if (!r.items || r.items.length !== C.SIZE) { this._autoGift = false; toast('暂时无法核对拾得记录'); return; }
        this._shelf(C.view(r));
        this._share();
      });
    },
    _share() {
      const tm = this.data.treeMode;
      const n = tm ? this.data.treeCards.length : this.data.shelf.length;
      const open = tm ? (this.data.treeLeft === 0 && n === 5 && this.data.treeCards.every(x => x.got)) : (this.data.left === 0 && n === C.SIZE && this.data.shelf.every(x => x.got));
      const rm = this.data.reducedMotion;
      this.setData({ shareShow: true, shareOut: false, shareLit: rm ? n : 0, locked: !(rm && open), pop: false });
      if (rm) return;
      for (let i = 1; i <= n; i++) this._later(() => this.setData({ shareLit: i }), 200 + (i - 1) * STEP_MS);
      if (!open) return;
      this._later(() => { this.setData({ locked: false, pop: true }); this._buzz(); }, 200 + n * STEP_MS + 450);
      this._later(() => this.setData({ pop: false }), 200 + n * STEP_MS + 730);
    },
    share() {
      if (this.data.locked && this.data.treeMode) { toast(this.data.treeLeft ? '集齐 5 棵圣诞树才能保存' : '马上就好'); return; }
      if (this.data.locked) { toast(this.data.left ? '集齐 6 件才能保存' : '马上就好'); return; }
      if (this.data.busy || this.data.moving) return;
      // 画图失败(大图没载出来)与相册权限失败分开说;权限被拒走统一的「去设置」引导
      this._image().then((path) => new Promise((ok, no) => wx.saveImageToPhotosAlbum({ filePath: path, success: ok, fail: (err) => no({ save: true, errMsg: String((err && err.errMsg) || '') }) })))
        .then(() => { toast.success('已保存到相册'); this._buzz(); })
        .catch((e) => {
          if (!(e && e.save)) { toast('图片没载完，稍后再试'); return; }
          if (/cancel/i.test(e.errMsg) || mediaDenied.guideIfDenied(e)) return;
          toast('没能保存，请稍后再试');
        });
    },
    toggleRules() { this.setData({ rulesOn: !this.data.rulesOn }); },   // r17-L03 活动规则在同一张底部卡里换页
    closeGift() {
      if (this.data.busy || this.data.shareOut) return;
      this._clear();
      this._autoGift = false;
      const hide = () => this.setData({ shareShow: false, shareOut: false, rulesOn: false });
      if (this.data.reducedMotion) { hide(); return; }
      this.setData({ shareOut: true });
      this._later(hide, OUT_MS);
    },
    // 转发菜单、保存照片都没有领取语义。仅点按钮才请求，失败保留入口，绝不调用核销。
    claim() {
      const info = this.data.info;
      if (!info || !info.routeSessionId || !this.data.shareShow || this.data.shareOut || this.data.locked || this.data.busy || this.data.code) return;
      this.setData({ busy: true });
      const claimApi = this.data.treeMode ? '/api/xmas-card/tree-claim-code' : '/api/xmas-card/claim-code';
      C.req(claimApi, { routeSessionId: info.routeSessionId }, true).then(r => {
        if (this._gone || this.data.info.runKey !== info.runKey) return;
        this.setData({ busy: false });
        if (this.data.treeMode && r._err === undefined && r.alreadyEntered) { this._img = null; this.setData({ code: r.code || '已参加' }); toast(r.code ? '你已领过凭证，这是你的凭证' : '你已领过抽奖凭证，每人一次'); return; }
        if (r._err !== undefined || !r.code || String(r.routeSessionId) !== String(info.routeSessionId) || String(r.topicId) !== String(info.topicId)) {
          toast(r._err || (this.data.treeMode ? '凭证暂未取到，请稍后重试' : '领取码暂未取到，请稍后重试'));
          return;
        }
        if (this.data.treeMode) toast('凭证已生成，截图后私信「城瘾」');
        this._img = null;
        this.setData({ code: r.code, redeemed: r.redeemed === true });
      });
    },
    done() {
      if (this._done || this.data.shareShow || this._gone) return;
      if (this.data.finished) { this.wallet(); return; }
      this._done = true;
      this._clear();
      this.triggerEvent('gold');
      this.setData({ pg: 'gold', gold: this.data.reducedMotion });
      if (!this.data.reducedMotion) this._later(() => this.setData({ gold: true }), 60);
      this._later(() => this.ticket(), this.data.reducedMotion ? 1600 : 3600);
    },
    ticket() {   // 金字落完再标记，一次中断不会跳过未走完的收尾。
      if (this._gone || this.data.pg !== 'gold') return;
      this._clear();
      const info = this.data.info || {};
      if (info.routeSessionId && info.runKey) {
        try {
          const k = 'cy_carol_end_v1', seen = wx.getStorageSync(k) || {};
          seen[info.runKey] = 1;
          wx.setStorageSync(k, seen);
        } catch (e) { /* 下次进入时再放 */ }
      }
      this.setData({ pg: 'ticket', landed: this.data.reducedMotion });
      this._later(() => { this.setData({ landed: true }); this._buzz(); }, 120);
    },
    wallet() { this.triggerEvent('wallet'); },
    replay() { this.triggerEvent('replay'); },   // 1.06 业主 D:同一张票从头再走一局(新开一局,不接旧局)
    /** 重进已放过结尾的局:读一次 /items,没有排程(旧局)就收起「圣诞礼物」入口,不留一个只会说「稍后重试」的按钮 */
    _oldRun(run) {
      C.req('/api/xmas-card/items', { routeSessionId: run }, true).then((r) => {
        if (!this._gone && r && !r.plan && r._err === undefined) this.setData({ noGift: true });
      });
    },
    /** 保存图:只画白卡(字标 + 六件拾得 + n/6、两行三格、城市 · 圣诞颂歌 · 日期 / 公里),按原型 318px 排版放大到 W 宽 */
    _image() {
      if (this._img) return Promise.resolve(this._img);
      this.setData({ busy: true });
      const S = W / CARD_PX, P = 12, IN = CARD_PX - P * 2, GAP = 4, CELL = (IN - GAP * 2) / 3, GT = P + 32 + 12, MY = GT + CELL * 2 + GAP + 12 + 8;
      const tm = this.data.treeMode;
      const ticket = tm && this.data.code && this.data.code !== '已参加' ? this.data.code : '';   // 2026-12-18:保存的合集图带抽奖凭证与昵称,私信直接发这张
      const H = Math.round((MY + 8 + P + (ticket ? 22 : 0)) * S);
      const list = tm ? this.data.treeCards : this.data.shelf;
      return new Promise((resolve, reject) => {
        this.createSelectorQuery().select('#ceCanvas').fields({ node: true }).exec((res) => {
          const cv = res && res[0] && res[0].node;
          if (!cv) { reject(new Error('no canvas')); return; }
          cv.width = W; cv.height = H;
          const x = cv.getContext('2d');
          const load = (src) => new Promise((ok) => { if (!src) { ok(null); return; } const im = cv.createImage(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
          Promise.all([load(this.data.logo)].concat(list.map((it) => load(it.got ? (tm ? it.img : it.hero) : '')))).then(([logo, ...ims]) => {
            if (ims.some(im => !im)) { reject(new Error('item image')); return; }
            x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, W, H); /* ds-ok 分享白卡(同 .xp-card),canvas 读不到 CSS token */
            if (logo) { const lw = 64 * S, lh = Math.min(32 * S, lw * logo.height / logo.width); x.drawImage(logo, P * S, (P + 16) * S - lh / 2, lw, lh); }
            x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillStyle = '#111111'; /* ds-ok 同 --xp-ink */
            x.font = '700 ' + Math.round(18 * S) + 'px sans-serif'; x.fillText(tm ? '五棵圣诞树' : '六件拾得', (P + 72) * S, (P + 16) * S);
            x.textAlign = 'right'; x.font = '700 ' + Math.round(15 * S) + 'px sans-serif'; x.fillText(tm ? (this.data.treeGot + ' / 5') : (this.data.got + ' / 6'), (CARD_PX - P) * S, (P + 16) * S);
            list.forEach((it, i) => {
              const row = Math.floor(i / 3), col = i % 3;
              const offset = tm && row === 1 ? (CELL + GAP) / 2 : 0;
              const cx = (P + offset + col * (CELL + GAP)) * S, cy = (GT + row * (CELL + GAP)) * S, cw = CELL * S;
              x.fillStyle = it.got ? '#0B0F21' : '#2C2F3A'; x.fillRect(cx, cy, cw, cw); /* ds-ok 同原型分享格底色 */
              if (ims[i]) {
                if (tm && it.hasPhoto) {
                  const im = ims[i], r = Math.max(cw / im.width, cw / im.height), dw = im.width * r, dh = im.height * r;
                  x.save(); x.beginPath(); x.rect(cx, cy, cw, cw); x.clip();
                  x.drawImage(im, cx + (cw - dw) / 2, cy + (cw - dh) / 2, dw, dh);
                  x.restore();
                } else x.drawImage(ims[i], cx, cy, cw, cw);
              }
            });
            x.fillStyle = '#6B6B70'; x.font = Math.round(11 * S) + 'px sans-serif'; x.textAlign = 'left'; x.fillText(this.data.meta, P * S, MY * S); /* ds-ok 同 --xp-sub */
            if (this.data.km) { x.textAlign = 'right'; x.fillText(this.data.km + ' 公里', (CARD_PX - P) * S, MY * S); }
            if (ticket) {
              const nick = (typeof getApp === 'function' && (getApp().globalData || {}).nickname) || '';
              x.fillStyle = '#111111'; x.textAlign = 'left'; x.font = '600 ' + Math.round(12 * S) + 'px sans-serif'; /* ds-ok 同 --xp-ink */
              x.fillText('抽奖凭证 ' + ticket + (nick ? ' · ' + nick : ''), P * S, (MY + 20) * S);
            }
            wx.canvasToTempFilePath({ canvas: cv, fileType: 'jpg', quality: 0.9, success: (r) => { this._img = r.tempFilePath; resolve(r.tempFilePath); }, fail: reject, complete: () => { [logo].concat(ims).forEach((im) => { if (im) im.src = ''; }); cv.width = cv.height = 0; } });   // BUG-17b:导出后放照片解码与画布
          }).catch(reject);
        });
      }).then((p) => { this.setData({ busy: false }); return p; }, (e) => { this.setData({ busy: false }); throw e; });
    },
  },
});
