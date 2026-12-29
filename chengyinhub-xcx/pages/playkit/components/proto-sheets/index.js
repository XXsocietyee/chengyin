'use strict';
/* proto-sheets:游玩页上原型的几张列表底部卡(proto/sheetsB-r7-1208,原型 stop.js listSheet / stamps.js recapSheet / platform.js shareCard)。
 * 卡壳是 proto-pop/sheet(与工具卡、背包同一个壳 + 本外观材质),这里只画内容和「好的」。
 *   <proto-sheets kind="{{pSheet}}" look="{{lookClass}}" reduced-motion="{{reducedMotion}}" bind:close="closePSheet" />
 * kind:record | rewards | hints | settings | recap | share;置空即收回。内容读宿主页面上已有的数(build.js),不另发请求;
 * 只有分享卡去取主题的小程序码(与通关路线卡同一个接口)。 */
const B = require('./build.js');
const Poster = require('./poster.js');
const { stampModel } = require('../proto-bag/stamps.js');   /* 一路的收藏,和背包同一份 */
const { lookKind, lookPal, rough } = require('../../../../components/proto-pop/deckle.js');

const OUT_MS = 380;

function hostOf(comp) {
  let host = null;
  try { host = typeof comp.selectOwnerComponent === 'function' ? comp.selectOwnerComponent() : null; } catch (e) { host = null; }
  if (host && host.data && Array.isArray(host.data.nodes)) return host;
  try { const pages = getCurrentPages(); return pages[pages.length - 1] || null; } catch (e) { return null; }
}

/* 页面上的数 → build.js 的输入 */
function snapshot(page) {
  const d = (page && page.data) || {};
  const sec = page && typeof page._runElapsedSeconds === 'function' ? page._runElapsedSeconds() : 0;
  const bag = d.themeBag || {};
  const endCard = (d.chapterCards || []).filter((c) => c && c.ending).pop();
  /* 本局结局:与通关卡同一来源(index.js _openFinale:到达的结局 → 默认结局),最后退到结局章 */
  const pe = d.previewEnding || {};
  const end = (pe.list || [])[pe.idx || 0] || ((page && page._previewEndings) || [])[0] || {};
  const meta = (page && page._topicMeta) || {};
  return {
    topicName: d.topicName || '', nodes: d.nodes || [], sec,
    right: (page && page._right) || 0, wrong: (page && page._wrongN) || 0,
    rewardRows: (d.journeyRewards && d.journeyRewards.rows) || [],
    gameNodeId: d.screen === 'gamePlay' && d.game ? d.game.nodeId : '',
    extra: d.screen === 'gamePlay' ? [].concat(d.shownHints || [], ((d.helpPanel && d.helpPanel.rows) || []).filter((r) => r && r.content && r.contentType !== 'IMAGE').map((r) => r.content)) : [],
    km: meta.totalMileage || '', ending: end.title || end.name || (endCard ? endCard.title : ''),
    who: (d.companionInfo && d.companionInfo.name) || '',
    achievements: d.finishAchievements || [],
    names: bag.names,
    hpFull: !(bag.hpEnabled && bag.hp != null && bag.hpMax != null && Number(bag.hp) < Number(bag.hpMax)),   /* 原型 ST() 初值满血:没掉过血(或这局不计生命)就算全满 */
    cover: d.topicCover || '', city: meta.city || '', minutes: meta.totalTime ? meta.totalTime / 60 : 0,
    resolve: Poster.resolveWith(typeof getApp === 'function' ? getApp() : null),
    reducedMotion: !!d.reducedMotion, readingBig: !!d.readingBig, narrationOn: !!d.narrationOn, themeBgmOn: d.themeBgmOn,
  };
}

/* 掷骰局(页面的 _runPanels,没开的主题没有):这几张卡的数换成服务器给的,规则在 playrun 的 panel-run */
function diceView(kind, v, page, src, look) {
  const dice = page && page._runPanels;
  if (!dice || !v) return v;
  const d = page.data, story = d.gameModule && d.gameModule.story;
  const endings = [page._lifeEndingMeta, story && story.ending].concat((d.previewEnding && d.previewEnding.list) || []);
  if (kind === 'recap' && !d.carol && d.dice?.on) {
    const trip = page._diceStage?.data?.d?.['run-passport']?.trips?.[0];
    // 静态版没有护照画布，沿用护照按已完成站点算的距离。
    if (trip) src.km = trip.id === String(dice.run.sessionId) ? trip.km : '';
    else {
      const km = Number(page._reviewDistanceKm(page._reviewOrderedNodes()));
      src.km = km > 0 ? km : '';
    }
  }
  const bag = d.themeBag;
  if (kind === 'recap' && !d.carol && bag && Array.isArray(bag.events) && bag.sessionId && String(bag.sessionId) === String(dice.run.sessionId)) {
    // chapterTick 只给已触发的章节彩蛋记 egg:章序:编号，普通事件不计。
    const eggs = new Set(bag.events.filter(e => e && e.status === 'RECORDED' && /^egg:\d+:.+/.test(e.id)).map(e => e.id));
    if (eggs.size) src.achievements = src.achievements.concat('找到 ' + eggs.size + ' 个彩蛋');
  }
  return Object.assign(dice.mod.sheet(kind, v, dice.run, Object.assign({}, src, { endings })), { pal: lookPal(look) });
}

Component({
  options: { multipleSlots: false },
  properties: {
    kind: { type: String, value: '' },
    look: { type: String, value: '' },
    reducedMotion: { type: Boolean, value: false },
    reward: { type: Object, value: null },   /* 原型 stats.js rewardCard:{ g 字块, t 获得 X, s 效果 · 已装进背包 } */
  },
  data: { on: '', out: false, v: null, lk: 'base', rough: '', rw: null, rwOn: false },
  observers: {
    kind(k) { if (k) this._open(k); else this._close(); },
    reward(r) { if (r && r.t) this._reward(r); },
  },
  lifetimes: { attached() { if (this.renderer === 'skyline') this.setData({ _sky: true }); }, detached() { clearTimeout(this._t); clearTimeout(this._rt); this._seq = (this._seq || 0) + 1; } },
  methods: {
    /* 获得物品的小卡:从右侧滑进顶栏背包下面,2.6 秒后滑出(原型 .phone.is-mp .rwd) */
    _reward(r) {
      clearTimeout(this._rt);
      const dice = (hostOf(this) || {})._runPanels;
      const art = dice && dice.art(r.t);   /* 掷骰局:左边是这件东西的图,取不到才用第一个字 */
      this.setData({ rw: art ? Object.assign({}, r, { art }) : r, rwOn: false });
      this._rt = setTimeout(() => {
        this.setData({ rwOn: true });
        this._rt = setTimeout(() => { this.setData({ rwOn: false }); this._rt = setTimeout(() => this.setData({ rw: null }), 500); }, 2600);
      }, 30);
    },
    _open(kind) {
      clearTimeout(this._t);
      const seq = this._seq = (this._seq || 0) + 1;
      const page = hostOf(this);
      const src = snapshot(page);
      const lk = lookKind(this.data.look);
      src.kind = lk;
      const make = { record: B.recordView, rewards: B.rewardsView, hints: B.hintsView, recap: B.recapView, share: Poster.posterModel, settings: B.settingsView }[kind];
      const v = diceView(kind, make ? make(src) : null, page, src, this.data.look);
      if (v && Array.isArray(v.rows)) v.rows = v.rows.map((r, _k) => Object.assign({}, r, { _k }));   // 真机 Q107c:行的 i 是图标字(✓ 会重),带位次 _k 作 wx:key
      if (!v) {
        if (kind === 'hints' && page && typeof page.diegetic === 'function') page.diegetic('没有进行中的站');
        this.triggerEvent('close', {});
        return;
      }
      v.hasRows = !!(v.rows && v.rows.length);   /* WXML 里不读 .length(视图层渲染为空、判为假,lead DevTools 实测),先在逻辑层算好 */
      if (kind === 'recap' && page && !page.data.carol && (page._runPanels || page.data.allDone)) {
        const stamps = stampModel(src.nodes, this.data.look, src.city);
        v.stamps = v.stamps.replace(/\d+ \/ \d+$/, stamps.rows.length + ' / ' + stamps.total);
        this.setData({ stamps, counts: { stamps: stamps.rows.length } });
      }
      this.setData({ on: kind, out: false, v, lk, rough: lk === 'paper' ? rough(1 + Math.floor(Math.random() * 1e9)) : '' });
      if (kind === 'share') {
        this._qr(page, seq);
        Poster.monoPhoto(v.photo).then((bw) => { if (bw && seq === this._seq && this.data.on === 'share') this.setData({ 'v.photoBw': bw }); });
      }
    },
    _close() {
      if (!this.data.on) return;
      this._seq = (this._seq || 0) + 1;
      if (this.data.reducedMotion) { this.setData({ on: '', out: false }); return; }
      this.setData({ out: true });
      this._t = setTimeout(() => this.setData({ on: '', out: false }), OUT_MS);
    },
    /* 分享卡的码:主题的小程序码(/api/topic/share-code,通关路线卡同一个,试玩也取);取不到就留同尺寸白位,不画假码 */
    _qr(page, seq) {
      const d = (page && page.data) || {};
      const id = String(d.topicId || '');
      const app = typeof getApp === 'function' ? getApp() : null;
      if (!/^\d{1,18}$/.test(id) || !app || typeof app.sendRequest !== 'function') return;
      app.sendRequest({ url: '/api/topic/share-code', method: 'POST', hideLoading: true, autoErrorToast: false, data: { id },
        success: (res) => {
          const url = res && String(res.code) === '200' && res.data && res.data.qrcodeUrl ? res.data.qrcodeUrl : '';
          if (url && seq === this._seq && this.data.on === 'share') this.setData({ 'v.qr': app.getImgUrl ? app.getImgUrl(url) : url });
        },
        fail: () => {} });
    },
    onClose() { this.triggerEvent('close', {}); },
    onRewardArtErr() { this.setData({ 'rw.art': '' }); },
    /* 设置的开关:仍调页面上原来的方法(与旧工具卡同一组) */
    onPref(e) {
      const page = hostOf(this);
      const fn = { motion: 'toggleReducedMotion', type: 'toggleReadingBig', audio: 'toggleSound' }[e.currentTarget.dataset.key];
      if (!page || typeof page[fn] !== 'function') return;
      page[fn]();
      this.setData({ 'v.toggles': B.settingsView(snapshot(page)).toggles });
    },
    /* 保存图片:走页面原有的存相册(有路线卡时存的就是路线卡) */
    /* 保存图片:存的就是这张海报(poster.js 在离屏画布上按同一版式画 3 倍图),走页面原有的存相册(含相册权限引导) */
    onSave() {
      if (this._saving) return;
      const page = hostOf(this);
      const say = (t) => { if (page && typeof page.diegetic === 'function') page.diegetic(t); };
      this._saving = true;
      say('生成海报…');
      Poster.paint(this.data.v || {}).then((path) => {
        this._saving = false;
        if (!path) { say('海报生成失败，再试一次'); return; }
        this.triggerEvent('close', {});
        if (page && typeof page._saveToAlbum === 'function') page._saveToAlbum(path, () => true);
        else wx.saveImageToPhotosAlbum({ filePath: path, success: () => say('已保存到相册'), fail: () => {} });
      });
    },
  },
});
