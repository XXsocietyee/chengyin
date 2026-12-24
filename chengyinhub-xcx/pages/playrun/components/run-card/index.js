/* 纪念卡。排版在 draw.js，预算和计时在 model.js，转动在 turn.wxs / sky.js，出图在 share.js；这里只接线。 */
const draw = require('./draw.js');
const model = require('./model.js');
const share = require('./share.js');
const mini = require('./die-mini.js');
const tint = require('./tint.js');
const sky = require('./sky.js');
const skins = require('./face.js');

const px = (n) => n.toFixed(2) + 'px';
const boxOf = (b) => 'left:' + px(b.x) + ';top:' + px(b.y) + ';width:' + px(b.w) + ';height:' + px(b.h) + ';';

function screen() {
  const win = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()) || {};
  let top = win.statusBarHeight || 20;
  try { const m = wx.getMenuButtonBoundingClientRect(); if (m && m.bottom) top = m.bottom; } catch (e) { top += 44; }
  const area = win.safeArea;
  return { width: win.windowWidth || 375, height: win.windowHeight || 667, top: top + 4, bottom: area && win.screenHeight ? Math.max(0, win.screenHeight - area.bottom) : 0, dpr: win.pixelRatio || 2 };
}
/* 量字用的小画布；拿不到就按字数估 */
function ruler() {
  const cv = share.env.canvas(8, 8);
  const ctx = cv && cv.getContext('2d');
  return ctx || { font: '', measureText(t) { const fs = parseFloat((/([\d.]+)px/.exec(this.font) || [0, 12])[1]); return { width: Array.from(t).reduce((s, c) => s + (c.charCodeAt(0) > 0x2e7f ? fs : fs * 0.6), 0) }; } };
}

Component({
  behaviors: [sky.behavior],
  properties: {
    show: { type: Boolean, value: false },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    run: { type: null, value: null },
    reduced: { type: Boolean, value: false },
    data: { type: null, value: null },
    pet: { type: String, value: 'peng' },
    petName: { type: String, value: '' },
    tilt: { type: String, value: '' },
  },
  data: {
    on: false, arm: '', back: false, busy: '', art: '', artBad: false, noteArt: '', photoOk: true, petOk: true,
    fit: {}, head: null, front: null, reverse: null, acts: [], vars: '',
  },
  observers: {
    'show, look, pal, data, reduced, pet, petName'() { this._sync(); },
    tilt(v) { if (this._sky) this._skyTilt(v); },
  },
  lifetimes: {
    attached() { this._live = true; this._sync(); },
    detached() { this._live = false; this._job = 0; clearTimeout(this._timer); clearTimeout(this._slow); clearTimeout(this._ring); this._plan = null; },
  },
  pageLifetimes: {
    show() { if (this._hint) { this._hint.last = Date.now(); this._plan_hint(); } },
    hide() { clearTimeout(this._timer); },
    resize() { this._key = ''; this._sync(); },
  },
  methods: {
    _sync() {
      if (!this._live) return;
      if (!this.data.show) { this._key = ''; clearTimeout(this._timer); clearTimeout(this._slow); clearTimeout(this._ring); this._job = 0; if (this.data.on) this.setData({ on: false, arm: '', busy: '' }); return; }
      const p = this.data;
      const d = model.normalize(p.data, { pal: p.pal, petName: p.petName, pet: p.pet });
      const key = JSON.stringify([d, p.look, p.pal, p.reduced]);
      if (key === this._key) return;
      this._key = key;
      this._build(d);
      if (!this.data.on) this._enter();
    },

    _build(d) {
      const p = this.data;
      const card = draw.skinOf(skins.cardBase(p.look, p.pal), skins.dieBase(p.look, p.pal));
      const plan = draw.layout(ruler(), d, card);
      const win = screen();
      const fit = model.fitScreen({ width: win.width, height: win.height, top: win.top, bottom: win.bottom, actions: d.actions.length, kicker: d.kicker, take: d.take });
      this._plan = plan; this._shot = ''; this._d = d; this._win = win;
      const w = plan.words;
      const tones = plan.dice.map((q) => tint.readable(card.dice[mini.tone(q.die)].num, card.face, 3));
      this._sky = sky.ok(this);
      this.setData({
        fit, busy: '', art: '', artBad: false, noteArt: '', photoOk: true, petOk: true,
        vars: '--kick:' + card.kick + ';--ink:' + card.pageInk + ';--bg:' + card.bg + ';--soft:' + tint.alpha(card.pageInk, 0.08) + ';--line:' + tint.alpha(card.pageInk, 0.14) + ';--card-ink:' + card.ink + ';--card-mute:' + card.mute + ';--card-acc:' + card.acc + ';--card-mid:' + card.mid + ';',
        head: d.kicker || d.take ? { kicker: d.kicker, take: d.take } : null,
        fitCard: 'left:' + px(fit.cardLeft) + ';top:' + px(fit.cardTop) + ';transform:scale(' + fit.scale.toFixed(4) + ');',
        front: {
          face: 'background:' + draw.faceCss(card) + ';border-radius:' + card.radius + 'px;',
          wash: 'background:' + draw.washCss(card) + ';height:' + draw.PHOTO.h + 'px;',
          photo: d.photo, photoBox: boxOf(draw.PHOTO),
          pet: plan.pet ? { img: plan.pet.img, name: plan.pet.name, box: boxOf(plan.pet), sheet: !!plan.pet.sheet, pic: plan.pet.sheet ? 'width:' + px(plan.pet.w * plan.pet.sheet.cols) + ';height:' + px(plan.pet.h * plan.pet.sheet.rows) + ';transform:translate(' + px(-plan.pet.sheet.col * plan.pet.w) + ',' + px(-plan.pet.sheet.row * plan.pet.h) + ');' : '' } : null,
          words: w ? { ink: w.kind === 'ink', say: (w.kind === 'ink' ? '你写的：' : '') + w.text, box: boxOf(w), lines: w.lines.map((l, i) => ({ k: 'w' + i, text: l.text, css: 'top:' + px(l.y) + ';height:' + px(w.lh) + ';line-height:' + px(w.lh) + ';font-size:' + px(w.fs) + ';font-family:' + (w.family || '"STKaiti","KaiTi",serif') + ';' })) } : null,
          dice: plan.dice.map((q, i) => ({ k: 'd' + i, say: mini.label(q.die), v: mini.value(q.die) === null ? '' : String(mini.value(q.die)), css: boxOf({ x: q.x - q.size / 2, y: q.y - q.size / 2, w: q.size, h: q.size }) + 'line-height:' + px(q.size) + ';font-size:' + px(q.size * 0.36) + ';color:' + tones[i] + ';' })),
          rows: plan.rows.map((r) => ({ k: r.id, text: r.text, css: boxOf({ x: r.x, y: r.y, w: r.w + 2, h: r.h }) + 'line-height:' + px(r.h) + ';color:' + r.color + ';font:' + r.font.replace(/ ([\d.]+px) /, ' $1/' + r.h + 'px ') + ';letter-spacing:' + r.ls + 'px;' })),
        },
        reverse: this._reverse(d),
        acts: d.actions.map((a, i) => ({ k: a.type, type: a.type, text: a.text, main: i === 0 })),
      });
      this._paint(plan, d);
    },

    _reverse(d) {
      const b = d.back;
      const q = model.backPlan(b, !!(d.sideSaid || b.note));
      const cn = '一二三四五六七八九十';
      return {
        map: b.map, mapCss: 'height:' + q.mapH + 'px;', chsCss: 'top:' + q.chsTop + 'px;', footCss: 'top:' + (q.footTop - 6) + 'px;',
        chapters: b.chapters.slice(0, 12).map((t, i) => ({ k: 'c' + i, n: cn[i] || String(i + 1), t, css: 'width:' + q.chapterW + 'px;' })),
        said: d.sideSaid ? d.sideSaid.text : '', photos: d.sideSaid ? [] : b.photos.map((u, i) => ({ k: 'p' + i, u })), note: d.sideSaid || b.photos.length ? '' : b.note,
      };
    },

    /* 手写字和骰子先画成图，再挂上去；画不出来就用普通文字顶上，内容一样不少 */
    _paint(plan, d) {
      const job = this._job = (this._job || 0) + 1;
      const mine = () => this._live && job === this._job;
      const want = Math.min(share.SCALE, this._win.dpr * Math.max(1, this.data.fit.scale));
      if (plan.dice.length || (plan.words && plan.words.kind === 'ink')) {
        share.layer(plan.w, plan.h, want, (ctx, t) => draw.paintArt(ctx, plan, t))
          .then((art) => { if (mine()) this.setData({ art }); })
          .catch(() => { if (mine()) this.setData({ artBad: true }); });
      }
      if (d.sideSaid) {
        share.layer(292, 96, want, (ctx, t) => {
          const m = draw.INK.measurer(ctx, d.font, plan.skin.look);
          const fs = draw.INK.fit(m, d.sideSaid, { width: 256, height: 60, max: 26, min: 14 });
          const l = draw.INK.layout(m, d.sideSaid, { fs, width: 256 });
          ctx.translate(18, 18 + (60 - l.h) / 2);   // 四边各留 18，光晕不被切掉
          draw.INK.paint(ctx, l, { look: plan.skin.look, pal: plan.pal, colors: { ink: plan.skin.ink, bg: plan.skin.mid }, p: 1, font: d.font, off: t.off, scale: t.scale });
        }).then((noteArt) => { if (mine()) this.setData({ noteArt }); }).catch(() => {});
      }
    },

    /* ---------- 进场、示范 ---------- */
    _enter() {
      const still = this.data.reduced;
      this._landed = false; this._hint = null; this._n = 0; this.data.back = false;
      this.setData({ on: true, back: false, arm: this._sky ? '' : still ? 'still' : 'spin' }, () => {
        if (this._live && this._sky) this._skyArm(still ? 'still' : 'spin');
      });
      clearTimeout(this._ring);
      if (!still) this._ring = setTimeout(() => this._feel('snap'), 900);
      /* 转动没回话也不能把流程卡住 */
      clearTimeout(this._slow);
      this._slow = setTimeout(() => this.onLanded(), still ? 60 : 3000);
    },
    onLanded() {
      if (!this._live || this._landed || !this.data.on) return;
      this._landed = true;
      clearTimeout(this._slow);
      this._hint = { ready: Date.now(), shown: 0, last: 0, touched: false, reduced: this.data.reduced };
      this._plan_hint();
      this.triggerEvent('done', {});
    },
    _plan_hint() {
      clearTimeout(this._timer);
      if (!this._hint || !this._live) return;
      const wait = model.hintIn(this._hint, Date.now());
      if (wait < 0) return;
      this._timer = setTimeout(() => {
        const s = this._hint;
        if (!s || model.hintIn(s, Date.now()) !== 0) return this._plan_hint();
        s.shown += 1; s.last = Date.now();
        if (this._sky) this._skyHint(); else this.setData({ arm: 'hint-' + (this._n += 1) });
        return this._plan_hint();
      }, wait);
    },
    onTouched() { if (this._hint) this._hint.touched = true; clearTimeout(this._timer); },
    onTurn(e) { this._feel(e && e.tap ? 'tap' : 'snap'); },
    onFace(e) { const back = !!(e && e.back); if (this._live && back !== this.data.back) this.setData({ back }); },
    /* WebView 的轻点在 turn.wxs 里认，这里只管 Skyline */
    onTapCard() { if (this._sky) this._skyTap(); },
    _feel(name) { this.triggerEvent('feel', { name }); },

    onPhotoBad() { this.setData({ photoOk: false }); },
    onPetBad() { this.setData({ petOk: false }); },

    /* ---------- 三个按钮 ---------- */
    onAct(e) {
      const type = e.currentTarget.dataset.type;
      this.onTouched();
      if (type !== 'share') { this.triggerEvent('act', { type, payload: {} }); return; }
      if (this.data.busy) return;
      const plan = this._plan;
      if (!plan) return;
      if (this._shot) { this.triggerEvent('act', { type, payload: { path: this._shot } }); return; }
      this.setData({ busy: type });
      const mine = () => this._live && this._plan === plan && this.data.show;
      share.front(plan).then((path) => {
        if (!mine()) return;
        this._shot = path;
        this.setData({ busy: '' });
        this.triggerEvent('act', { type, payload: { path } });
      }).catch(() => {
        if (!mine()) return;
        this.setData({ busy: '' });
        this.triggerEvent('act', { type: 'share-failed', payload: {} });
      });
    },
  },
});
