'use strict';
// Late-used Christmas / Carol ending, door, tree, and pause actions loaded on demand from playkit.
const toast = require('../../../utils/toast.js');
const gate = require('../../../utils/xmas-gate.js');

function methods(deps) {
  const {
    playBoot, carolBoot, isXmas, collect, infoFor, finaleModel, noteRun,
    ghostOf, afterChoice, stopCard, toolsModel, needsDoor, hasDoorKey,
    meters, shortName, CAROL_TREES_AUTO_POP,
  } = deps;
  const api = {
    xmasPause() {
      const d = this.data || {};
      this._xmasNoted = '';
      this._xmasNote();
      if (d.sessionToolsOpen && this.closeSessionTools) this.closeSessionTools();
      toast('已保存，下次从这里接着走');
      setTimeout(() => this.goBackDetail(), 220);
    },
    xmasNextTree() {
      const t = (this.data || {}).xmasTools;
      if (this.data.sessionToolsOpen && this.closeSessionTools) this.closeSessionTools();
      if (!t || !t.hasNext) { toast('这条路线的树都走完了'); return; }
      const n = (this.data.nodes || []).find((x) => !x.done) || {};
      if (!(+n.lat && +n.lng)) return this.data.carol ? this.openCarolTrees() : toast('下一棵：' + t.next);
      setTimeout(() => { if (this.openMapPopup) this.openMapPopup(); }, 220);
    },
    xmasBook() {
      const d = this.data || {}, info = infoFor(d.topicId, d.topicName, d.nodes);
      if (d.sessionToolsOpen && this.closeSessionTools) this.closeSessionTools();
      if (d.carol) { this.openCarolTrees(); return; }
      wx.navigateTo({ url: info.city ? '/subpackageJourney/pages/xmas/city/index?city=' + info.city + '&book=1' : '/subpackageJourney/pages/xmas/index' });
    },
    _maybeOpenCarolTrees() {
      const d = this.data || {};
      if (!d.carol || !d.chapterFull || d.isPreview || d.isMock || (d.chapterGate && d.chapterGate.show) || d.carolTreesShow || this._carolTreesAutoTried) return;
      this._carolTreesAutoTried = true;
      let seen = {};
      try { seen = wx.getStorageSync('cy_carol_trees_seen_v1') || {}; } catch (e) {}
      if (!d.carolBag) this.setData({ carolBag: { cap: 6, used: 0, bag: [], found: [], shCamera: true } });
      if (seen[String(d.topicId || 'sh')]) return;
      if (CAROL_TREES_AUTO_POP) carolBoot.scheduleTrees(this);
    },
    openCarolTrees() { this.setData({ carolTreesShow: true }); },
    onBagCamera() { carolBoot.bagCamera(this); },
    closeCarolTrees() { this.setData({ carolTreesShow: false }); },
    closeXmasFinale() {
      if (this._carolCinema && this._storyNarration) this._storyNarration.stop();
      this._carolCinema = null;
      this.setData({ 'xmasFinale.show': false });
    },
    _prepareCarolEnding(built, current) {
      const d = this.data, code = String((this._lifeEndingMeta || {}).code || '').toUpperCase();
      const side = code === 'XMAS_FUTURE' ? 'A' : code === 'XMAS_PAST' ? 'B' : '';
      if (!side || !d.carol || d.isPreview || d.isMock || !gate.MEDIA) return;
      if (this._storyNarration && this._storyNarration.playing()) this._storyNarration.stop();
      const url = gate.MEDIA + 'ending-' + side + '.m4a';
      built.audioUrl = built.videoUrl = '';
      built.blocks = (built.blocks || []).map(b => b && b.voice ? Object.assign({}, b, { voice: url }) : b);
      this._carolCinema = { current, side, url, started: false };
    },
    _openCarolEnding() {
      const c = this._carolCinema, b = this.data.carolBag || {};
      if (!c) { this.openChapterFull(); return; }
      if (c.started || !c.current()) return;
      if (!Array.isArray(b.shelf) && !c.bagWaited) {
        c.bagWaited = true;
        clearTimeout(this._carolBagT);
        this._carolBagT = setTimeout(() => { if (this._carolCinema === c) this._openCarolEnding(); }, 3000);
        return;
      }
      if (needsDoor(b)) { this.openChapterFull(); return; }
      c.started = true;
      const door = b.door === 'open' && hasDoorKey(b);
      const show = from => {
        if (c.current()) this.setData({ carolFilm: { side: c.side, door, from }, chapterFull: false });
      };
      if (!door || !this.data.chapterFull) { show(null); return; }
      this.createSelectorQuery().select('.ptb-bag').boundingClientRect(r =>
        show(r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null)).exec();
    },
    onCarolFilmReady() {
      const c = this._carolCinema, film = this.selectComponent('#carolFilm');
      if (!c || !c.current() || !film || c.ready) return;
      c.ready = true;
      const sn = this._narration();
      sn.playMix({ key: 'ending-' + c.side, url: c.url });
      film.start(sn);
    },
    onCarolFilmEnd() {
      const c = this._carolCinema;
      if (!c || !c.current() || !this.data.carolFilm) return;
      this.setData({ carolDark: !this.data.reducedMotion });
      this.openChapterFull();
      wx.nextTick(() => {
        if (!c.current()) return;
        this.setData({ carolFilm: null });
        if (this.data.carolDark) this._fxTimers = (this._fxTimers || []).concat(setTimeout(() => {
          if (c.current()) this.setData({ carolDark: false });
        }, 1200));
      });
    },
    onCarolReplay() {
      const d = this.data, sid = String((this._routeState || {}).sessionId || '');
      if (!sid || this._carolReplaying) return;
      this._carolReplaying = true;
      this.setData({ themeRecordsState: { topicId: d.topicId, activityId: d.activityId || '', sessionId: sid, replayAllowed: true }, themeRecordsError: '' });
      Promise.resolve(this.replayThemeSession()).then((ok) => { if (!ok) toast(this.data.themeRecordsError || '这一局暂时不能再玩'); })
        .catch(() => toast('网络不太好，稍后再试')).then(() => { this._carolReplaying = false; });
    },
    onCarolGold() {
      if (this._carolCinema && this._storyNarration) this._storyNarration.fadeMix(this.data.reducedMotion ? 0 : 5000);
    },
    _carolTick(line) {
      const d = this.data || {};
      if (!d.carol || d.isPreview || d.isMock) return;
      if (line) this._carolLine = line;
      const run = String((this._routeState || {}).sessionId || '');
      if (!run) return;
      const pts = this._trail ? this._trail.points() : [], stops = (d.nodes || []).filter((n) => n && n.lat && n.lng);
      let walked = 0, routeM = 0;
      for (let i = 1; i < pts.length; i++) walked += meters(pts[i - 1], pts[i]);
      for (let i = 1; i < stops.length; i++) routeM += meters(stops[i - 1], stops[i]);
      const cards = (d.chapterCards || []).filter((c) => c && !c.ending), at = cards.findIndex((c) => String(c.id) === String((d.chapter || {}).id));
      const paras = (d.chapterParas || []).length, li = this._carolLine ? Number(this._carolLine.i) || 0 : 0;
      const done = (d.nodes || []).filter((n) => n && n.done), next = (d.nodes || []).find((n) => n && !n.done);
      const ctx = { run, walked: Math.round(walked), routeM: Math.round(routeM), stopsDone: done.length, stopsTotal: (d.nodes || []).length,
        readP: cards.length && at >= 0 ? (at + Math.min(1, paras ? (li + 1) / paras : 0)) / cards.length : 0,
        fin: !!(d.chapter && d.chapter.ending) || (cards.length > 1 && at === cards.length - 1), place: shortName(((done[done.length - 1] || next || {}).name || '')).replace(/一带$/, '') };
      const o = d.carolCtx;
      if (o && o.run === run && Math.abs(o.walked - ctx.walked) < 20 && o.stopsDone === ctx.stopsDone && o.readP === ctx.readP && o.fin === ctx.fin) return;
      this.setData({ carolCtx: ctx });
    },
    carolGo() {
      const node = (this.data.sheet || {}).node || {};
      if (node.done) { this.continueNext(); return; }
      if (node.hasGame) this.openKitStart({ currentTarget: { dataset: { origin: 'sheet' } } }); else this.onSheetGoTap();
    },
    onCarolStow(e) {
      const bag = this.selectComponent('#tb-sheet');
      if (bag && bag.flyCarol) bag.flyCarol(e.detail);
    },
    onCarolOverlay(e) { this._carolPicking = e.detail.active; },
    drainCarol() {
      const queue = this._carolWaiting;
      if (!queue || !queue.length || this._carolPicking) return;
      while (queue.length) {
        if (queue.shift() === 'leave') {
          this.setData({ 'leavePop.show': true, 'leavePop.keep': true });
          break;
        }
        if (api._ringCarol.call(this)) break;
      }
      if (!queue.length) this.setData({ carolWaiting: false });
    },
    onCarolBag(e) {
      const o = this.data.carolBag || {}, b = e.detail || {};
      this.setData({ carolBag: b });
      const c = this._carolCinema;
      if (c && c.bagWaited && !c.started) { clearTimeout(this._carolBagT); this._openCarolEnding(); return; }
      if (((o.door || '') !== (b.door || '') || hasDoorKey(o) !== hasDoorKey(b)) && this.data.chapterFull && (this.data.chapter || {}).ending) this._openCarolEnding();
    },
    carolDoor(n) {
      if (n !== 0 || !needsDoor(this.data.carolBag)) return;
      const c = this.selectComponent('#carolPick');
      if (!c || this._carolDoorBusy) return;
      this._carolDoorBusy = true;
      c.door().finally(() => { this._carolDoorBusy = false; });
    },
    onCarolDrop(e) { const c = this.selectComponent('#carolPick'); if (c && c.drop) c.drop(e.detail.id); },
    _xmasBell() {
      const d = this.data || {};
      if (d.isPreview || d.isMock || !gate.bellTime()) return;
      if (!d.carol && !gate.isCarol(d.topicId)) { gate.bell(toast, d.themeBgmOn !== false); return; }
      if (!this._queueCarol('bell')) this._ringCarol();
    },
    _ringCarol() {
      let shown = false;
      gate.bell((message) => {
        shown = true;
        this.setData({ carolNotice: true });
        toast(message, { duration: 1800 });
        setTimeout(() => {
          if (!this._playDisposed && !this._unloaded && !this._detached) this.setData({ carolNotice: false });
        }, 2000);
      }, false);
      return shown;
    },
  };
  return api;
}

module.exports = { methods };
