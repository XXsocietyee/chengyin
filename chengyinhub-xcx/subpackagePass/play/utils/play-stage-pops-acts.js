'use strict';
// Late-used stage popup / finish-panel / review actions loaded on demand from playkit.
function methods(deps) {
  const { lkPopIn, lkPopOut, kitTypeLabel, kitStartCover, nextIndex, chapterTrail, storyResume } = deps;
  const api = {
    /** z54 结算一屏:切分页(战绩 / 故事 / 手记 / 下一站);「查看全部」把这一页在同一屏拉成半屏,收起 / 返回键还原 */
    onFinTab(e) { const k = e && e.detail && e.detail.key; if (k && k !== this.data.finTab) this.setData({ finTab: k, finAll: false }, () => this._finFit(0)); },
    openFinAll() { this.setData({ finAll: true }); },
    closeFinAll() { this.setData({ finAll: false }, () => this._finFit(0)); },
    /** r17 真机(Redmi,Skyline):分页内容框按实量高 */
    _finFit(n) {
      if (!this._sky || !this.data.showFinish || this._playDisposed) return;
      const left = Math.max(n || 0, this._finFitLeft || 0); clearTimeout(this._finFitT); this._finFitLeft = left;
      if (left > 0) this._finFitT = setTimeout(() => { const k = this._finFitLeft - 1; this._finFitLeft = 0; this._finFit(k); }, 1000);
      if (this.data.finAll) return;
      const q = wx.createSelectorQuery().in(this);
      ['.fin-pane__sc', '.fin-pane__more', '.finsheet__settle', '.finsheet__cta', '.finsheet__routewrap, .finsheet__map', '.finsheet'].forEach((s) => q.select(s).boundingClientRect());
      q.exec((r) => {
        const [sc, more, settle, cta, rw, sheet] = r || [], f = this.data.finFit || {}, bar = settle || cta;
        if (!sc || !bar || !this.data.showFinish || this.data.finAll) return;
        const room = Math.min(bar.top, sheet ? sheet.bottom : bar.top) - sc.top - (more ? more.height : 0) - 8;
        const min = Math.max(96, Math.round((wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowHeight * 0.12));
        const c = room < min && rw && rw.height > 96 ? Math.min(min - room, rw.height - 96) : 0, rh = c > 0 ? Math.round(rw.height - c) : (f.rh || 0);
        const h = Math.max(min, Math.floor(room + c)), over = room + c < min, rc = this.data.routeCard || {}, wide = !rc.on || (rc.error && !rc.ready);
        if (h === f.h && rh === (f.rh || 0) && over === !!f.over) return;
        this.setData({ finFit: { h, rh, over, sc: 'height:' + h + 'px', rw: rh ? 'height:' + rh + 'px;max-height:none' + (wide ? '' : ';width:' + Math.round(rh * 3 / 4) + 'px;max-width:none') : '' } });
      });
    },
    backToEnding() { this._hideFinish(() => this.setData({ 'previewEnding.show': true, 'previewEnding.off': '' }, () => this._syncStatusBar())); },
    openKitStart(e) {
      const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
      const origin = ds.origin || 'story';
      const pk = this.data.playKit || {};
      if (origin === 'card') {
        const k = pk.kit || {};
        if (k.type === 'photocheck' && k.mode !== 'RECORD' && !k.passed && !k.finished && typeof this._ensurePhotoConsent === 'function') {
          this._ensurePhotoConsent(() => !this._playDisposed).then(() => { if (!this._playDisposed) this.expandPlayKit(); },
            (err) => { if (!this._playDisposed && typeof this._skipPhotoOnConsent === 'function') this._skipPhotoOnConsent(err); });
          return;
        }
        this.expandPlayKit(); return;
      }
      if (origin === 'sheet') { if (this.data.sheet && this.data.sheet.node) this.startGame(); return; }
      const node = (this.data.nodes || []).find((n) => String(n.nodeId) === String(ds.nodeid));
      if (!node) return; if (this._quizAsk) this._quizAsk(node.nodeId); if (!this.data.carol && this._quizSeen && this._quizSeen(node.nodeId)) { this.startStoryGame(e); return; }
      const entry = (this.data.chapterParas || []).find((p) => p.kind === 'game' && String(p.nodeId) === String(node.nodeId));
      if (this.data.carol || (entry && entry.sheet)) return this.openSheet(node);
      if (!entry || !this._isStoryGame(node) || node.done || /拍/.test(kitTypeLabel(node))) { this.startStoryGame(e); return; }
      const place = (this.data.nodes || []).find((n) => String(n.nodeId) === String(node.placeNodeId)) || null;
      const shell = deps.gameShell();
      const head = shell.stationHead(node, this.data.chapter, this.data.nodes);
      const title = shell.stationTitle(node, pk.kit) || '玩法';
      const placeName = place ? place.name || '' : '';
      this.setData({ kitStart: {
        show: true, nodeId: String(node.nodeId), origin,
        cover: kitStartCover(this, node, place), coverIn: false,
        title, type: kitTypeLabel(node),
        place: placeName && !shell.sameStation(placeName, title) ? placeName : '', arrived: !!(place ? place.arrived || place.done : node.arrived),
        lede: shell.storyLead(node, pk.kit), station: head.station, chapter: head.chapter,
        mode: 'embed', modes: true,
      } }, () => lkPopIn(this));
    },
    onKitCoverLoad() { if (this.data.kitStart && this.data.kitStart.show) this.setData({ 'kitStart.coverIn': true }); },
    onKitCoverError() { if (this.data.kitStart && this.data.kitStart.show) this.setData({ 'kitStart.cover': '' }); },
    closeKitStart() { lkPopOut(this, () => this.setData({ 'kitStart.show': false })); },
    pickKitMode(e) { this.setData({ 'kitStart.mode': (e.currentTarget.dataset.mode === 'full') ? 'full' : 'embed' }); },
    confirmKitStart() {
      const ks = this.data.kitStart || {};
      if (!ks.show || (this.data.lkMo && this.data.lkMo.out)) return;
      const wait = this.data.dice && this.data.dice.on;
      if (!wait) this.closeKitStart();
      this._kitStartFull = ks.mode === 'full' ? ks.nodeId : '';
      this.startStoryGame({ type: 'tap', currentTarget: { dataset: { nodeid: ks.nodeId } } });
      if (wait && !this._startBusy(ks.nodeId)) this.closeKitStart();
    },
    flipExtTask() {
      const rows = (this.data.storyTasks && this.data.storyTasks.rows) || [];
      const deck = this.data.extDeck || {};
      if (deck.flipping || rows.length < 2) return;
      const idx = nextIndex(deck.idx, rows.length);
      if (this.data.reducedMotion) { this.setData({ extDeck: { idx, flipping: false } }); return; }
      this.setData({ extDeck: { idx: deck.idx || 0, next: idx, flipping: true } });
      clearTimeout(this._extFlipT);
      this._extFlipT = setTimeout(() => { if (!this._playDisposed) this.setData({ extDeck: { idx, flipping: false } }); }, 520);
    },
    goExtTask() {
      const rows = (this.data.storyTasks && this.data.storyTasks.rows) || [];
      const row = rows[(this.data.extDeck || {}).idx || 0];
      if (!row) return;
      this.openStoryTask({ currentTarget: { dataset: { nodeid: row.nodeId } } });
    },
    _afterFinishLeave() {
      if (!this._reviewPending) return;
      this._reviewPending = false;
      this.setData({ chapterFull: false });
      if (typeof this.goBackDetail === 'function') this.goBackDetail();
    },
  };
  return api;
}

module.exports = { methods };
