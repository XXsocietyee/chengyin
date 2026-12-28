'use strict';
// Late-used radar paint / map popup / greet card actions loaded on demand from playkit.
const GREET_ACTS = [{ text: '出发', value: 1 }];

function methods(deps) {
  const { RF, flatMap, getFMc, nodeLL, stripNo, mapPopupPlain, LC, flowWalk, CN, there, getDrew, setDrew, protoWorld } = deps;
  const api = {
    _briefBg() {
      const look = this._look;
      if (!protoWorld.handles(look) || !wx.createOffscreenCanvas) return;
      try {
        const sys = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        const W = sys.windowWidth || 390; const H = sys.windowHeight || 844;
        const cv = wx.createOffscreenCanvas({ type: '2d', width: W, height: H }); const ctx = cv.getContext('2d');
        const pw = protoWorld.create(look, W, H, { canvas: cv });
        const bake = () => {
          ctx.clearRect(0, 0, W, H);
          if (protoWorld.backdrop(pw, ctx) === false) return false;
          protoWorld.draw(pw, ctx, Date.now(), true);
          if (pw.weather === 'snow') for (let i = 0; i < 230; i++) {
            const x = pw.r() * W, y = pw.r() * H, z = Math.pow(pw.r(), 1.8);
            const rad = z < 0.55 ? 1 + z * 2.4 : z < 0.9 ? 2.6 + (z - 0.55) * 9 : 6 + (z - 0.9) * 70;
            if (z > 0.55) { const g = ctx.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, 'rgba(255,255,255,' + (z > 0.9 ? 0.55 : 0.8) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; } else ctx.fillStyle = 'rgba(255,255,255,' + (0.55 + z * 0.4).toFixed(2) + ')';
            ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.29); ctx.fill();
          }
          return true;
        };
        const finish = () => { cv.width = cv.height = 0; protoWorld.free(pw); };
        const put = (url) => { if (url && !this._playDisposed && this.data.storyIntro && this.data.storyIntro.show) this.setData({ 'storyIntro.bg': url }); };
        const viaDataUrl = () => { let url = ''; try { url = cv.toDataURL('image/jpeg', 0.86); } catch (e) { url = ''; } put(url); finish(); };
        setTimeout(() => {
          if (!bake()) { finish(); return; }
          if (typeof wx.canvasToTempFilePath !== 'function') { viaDataUrl(); return; }
          wx.canvasToTempFilePath({ canvas: cv, fileType: 'jpg', quality: 0.86,
            success: (res) => { if (res && res.tempFilePath) { put(res.tempFilePath); finish(); } else viaDataUrl(); },
            fail: viaDataUrl });
        }, 60);
      } catch (e) {}
    },
    _flyDraw() {
      if (this._flyDrawn || this._playDisposed) return;
      this._flyDrawn = this._flyTold = true; clearTimeout(this._flyLate);
      const nodes = this.data.nodes || [], at = nodes.map(nodeLL), all = nodes.length > 1 && at.every(Boolean) && RF.layoutFromCoords(at.map((q) => [q.lng, q.lat]));
      const L = this._flyLayout = all && all.total > 60 ? Object.assign(all, { drawn: true }) : RF.layoutFromOrder(nodes.length);
      this._flyImg = this._flyLocal = this._flyFlat = ''; this._flyBleed = null;
      this._flyPatchKm();
      const look = String((this._look || {}).style || 'STARDUST').toLowerCase(), gone = () => this._playDisposed || this._flyLayout !== L, rest = () => new Promise((ok, no) => setTimeout(() => (gone() ? no(new Error('走了')) : ok()), 16));
      const bad = (e) => { this._flyWhy = 'land ' + (e && (e.message || e.errMsg)); };
      const id = [this.data.topicId, look, L.W, L.H].concat(this._flyView()).join() + JSON.stringify(L.stopPts), put = (v) => { if (gone()) return; this._flyLocal = v.local; this._flyBleed = v.bleed; if ((this.data.routeFly.show || this.data.routeFly.hold) && !this.data.routeFly.img) this.setData({ 'routeFly.img': v.local, 'routeFly.bleed': this._flyUnder() }); };
      const paint = () => require.async('./fly-land.js').then((m) => m.bake({ L, look, seed: String(this.data.topicId || ''), view: this._flyView(), rest, make: (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height }) })).then(({ canvas, bleed, near, at, clear }) => {
        const free = () => { canvas.width = canvas.height = near.width = near.height = 1; }, save = (c) => new Promise((success, fail) => wx.canvasToTempFilePath({ canvas: c, fileType: clear ? 'png' : 'jpg', quality: 0.9, success: (r) => success(r.tempFilePath), fail }));
        if (gone()) { free(); return; }
        return save(canvas).then((a) => save(near).then((b) => [a, b])).then(([a, b]) => { free(); const v = { id, local: a, bleed: { bleed, near: b, at } }; setDrew(v); put(v); }, (e) => { free(); bad(e); });
      });
      try {
        const cur = getDrew();
        const was = cur && cur.id === id ? cur : null;
        this._flyDrew = (was ? there([was.local, was.bleed.near]) : Promise.resolve(false)).then((ok) => (ok ? put(was) : paint())).catch(bad);
      } catch (e) { bad(e); }
    },
    _flatImage(cb) {
      if (this._flatImgObj && this._flatImgObj.src === this._flyFlat) { cb(this._flatImgObj.ready ? this._flatImgObj.img : null); return; }
      if (!this._flyFlat || !wx.createOffscreenCanvas) { cb(null); return; }
      try {
        const cv = wx.createOffscreenCanvas({ type: '2d', width: 1, height: 1 }); const img = cv.createImage();
        const rec = { src: this._flyFlat, img, ready: false, cv }; this._flatImgObj = rec;
        img.onload = () => { rec.ready = true; cb(img); };
        img.onerror = () => { const q = img.src.indexOf('?x-oss'); if (q > 0) { img.src = img.src.slice(0, q); return; } cb(null); };
        img.src = this._flyFlat;
      } catch (e) { cb(null); }
    },
    _flatLeg() {
      const L = this._flyLayout; const nodes = this.data.nodes || [];
      return Math.max(0, this._flatNext() - (L && L.stopPts && L.stopPts.length === nodes.length ? 1 : 0));
    },
    _flatFix() { const pl = this.data.fmPlayer; return !!(pl && pl.lat); },
    _flatProgress(L, si) {
      const pl = this.data.fmPlayer; const FMc = getFMc();
      const g = pl && pl.lat && FMc ? FMc.progressFromGps(L, si, Number(pl.lat), Number(pl.lng)) : null;
      return g != null ? g : 0;
    },
    _radarPaint(force) {
      const L = this._flyLayout;
      if (!this.data.navMap || !L || !L.img) { if (this.data.radarImg && !this.data.navMap) this.setData({ radarImg: '' }); return; }
      const now = Date.now(); if (!force && now - (this._radarAt || 0) < 3000) return;
      const si = this._flatLeg(); const fix = this._flatFix(); const pl = this.data.fmPlayer;
      const key = si + ':' + (fix ? Math.round(Number(pl.lat) * 2e4) + ',' + Math.round(Number(pl.lng) * 2e4) : '-');
      if (!force && key === this._radarKey) return; this._radarAt = now; this._radarKey = key;
      flatMap().then((FM) => this._flatImage((img) => {
        const r = FM.radarView(L, si, fix ? this._flatProgress(L, si) : 0); const kind = this._flyKind();
        if (!fix) r.o.player = null;
        const url = FM.render(132, 132, 2, (ctx) => FM.draw(ctx, 132, 132, L, img, kind, r.view, r.o));
        if (url) this.setData({ radarImg: url, radarNorth: +(r.view.rot * 180 / Math.PI).toFixed(1) });
      }), () => { this._radarKey = ''; });
    },
    openMapPopup() {
      const L = this._flyLayout; const si = this._flatLeg(); const ni = this._flatNext(); const node = (this.data.nodes || [])[ni];
      if (!node) return;
      const full = (this.data.fmNodes || []).some((n) => n.lat && n.lng);
      if (!L || !L.path || !nodeLL(node)) { this.setData({ mapPopup: { show: true, info: mapPopupPlain(node, ni, typeof this._distText === 'function' ? this._distText(node) : '', (this.data.dice || {}).on ? this._flyKind() : '') } }); return; }
      const lat0 = L.bounds ? (L.bounds[1] + L.bounds[3]) / 2 : 31; const mpp = !L.bounds && L.km ? L.km * 1000 / L.total : 156543.03 * Math.cos(lat0 * Math.PI / 180) / Math.pow(2, L.z || 17);
      const FMm = Math.round((RF.routeDist(L, si + 1) - RF.routeDist(L, si)) * mpp);
      const fix = this._flatFix();
      const show = () => this._flatImage(() => {
        this.setData({ mapPopup: { show: true, info: { layout: L, imgSrc: L.img ? this._flyFlat : '', kind: this._flyKind(), si, fix, p: fix ? this._flatProgress(L, si) : 0, full,
          stop: { num: ni + 1, name: stripNo(node.name), address: node.address || '', lat: node.lat || node.latitude, lng: node.lng || node.longitude, gcj: true, m: FMm, min: Math.max(1, Math.round(FMm / 70)) } } } });
      });
      if (getFMc() || !fix) show(); else flatMap().then(show, show);
    },
    openBriefGreet() {
      const story = (this._look && this._look.story) || {};
      if (!story.guide) return;
      const who = this.data.companionInfo; this.setData({ briefGreet: { show: true, name: story.guide, open: story.open || '', img: (who && who.idle) || '', acts: GREET_ACTS } });
    },
  };
  return api;
}

module.exports = { methods };
