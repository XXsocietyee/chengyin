/* 地面加上站在上面的宠物，整个组件一块画布。方法和 run-pet 一样，见 ../run-pet/API.md；行为在 scene.js，这里只管画布、setData 和手指。
   比 run-pet 多出来的（都可以不用）：
     things([{id, x, near, src, scale, up, rot, layers}])  放东西，会动的部分用 layers，见 things.js；warm([地址]) 先取着
     raise(h, 1)  离地几个身高，1 是太空里也不飘，给 0 就松手掉下来；carry(地址)  头上顶一张图，不给就拿掉；room(k)  手里举着东西，气泡再往上让 k 个身高，给 0 收回
     press(x, y) stroke(x, y, dx, dy) loose()  手指按在身上、来回摸、松开，毛跟着陷下去、歪过去、弹回来；prod(x, y) 点一下，返回 head / belly / foot；tuft(x, y) 飘一撮毛
     hold(x, y)   拎着跟手指走；fling(vx, vy) 松手扔出去 → Promise：fly / drop / land。位置是屏幕 css px，快慢是 px/秒，y 往上为正
     road(n, at)  镜头往前走 n（原型里一整段路是 130），纹理往后退，宠物自己追上来；at 是先摆到这段路的哪里
     ripple({x, near, v})  地上荡开一圈，骰子落地时用；puff({x, near, n, color, up}) 扬尘，up 是离地几个身高
     halo({x, near, big})  脚下扩开一圈强调色，到站和敲中时用
     glow({die:{x,near}, pet:{x,near}, dc, da})  掷骰时两摊光照在哪；dc、da 是骰子脚下那一摊要变成的颜色和多实，骰子和地一样亮时用；不传恢复 */
const { createScene } = require('./scene.js');
const { theme } = require('./themes.js');
const { createSheets } = require('../run-pet/sheets.js');
const { store, still } = require('../run-pet/store.js');
const { idOf } = require('../run-pet/pets.js');
const { PETS } = require('../../core/pet.js');
/* 读屏用的名字，挂上去就不变，不走 setData */
const NAMES = Object.keys(PETS).reduce((o, k) => Object.assign(o, { [k]: PETS[k].name }), {});
const { petArt } = require('../../skins/assets-manifest.js');
const { pickCanvas, fitScale, freeCanvas } = require('../../core/canvas.js');
const { view } = require('../run-pet/space.js');
const { createTier, split, lowEnd } = require('./tier.js');
const { is: starry } = require('../../story/sharp.js');
const KEEP = 'dice-ground-tier';   // 掉过帧就记住降到了哪一档
const NO = () => Promise.resolve(false), HEAD = 150;

const rows = a => (a || []).map((t, i) => ({ i, t }));   // wx:key 要真有、不重的属性
Component({
  properties: {
    pet: { type: String, value: 'peng' },
    show: { type: Boolean, value: false }, look: { type: String, value: 'stardust' }, pal: { type: String, value: 'default' },
    reduced: { type: Boolean, value: false }, mode: { type: String, value: 'duel' }, data: { type: Object, value: {} }
  },
  data: { line: '', lines: [], say: '', tail: '', kind: '', tap: false, pre: false, area: '', sky: '', names: NAMES, cut: '', cut2: '' },
  observers: {
    'show, pet': function () { if (this._on) this._build(); },
    'look, pal': function (l, p) { if (this._s) { this._s.skin(l, p); this._sky(); if (this._parts) this._size(); this._run(); } },
    mode(m) { if (this._s) { this._s.setMode(m); this._sky(); this._size(); this._run(); } },
    reduced(b) { if (this._s) { this._s.setReduced(b); this._run(); } }
  },
  lifetimes: { attached() { this._on = true; this._build(); }, detached() { this._on = false; this._drop(); } },
  pageLifetimes: { show() { this._hid = false; if (this._s && !this._off) this._run(); }, hide() { this._hid = true; this._halt(); if (this._s) this._s.pause(); }, resize() { this._measure(); } },
  methods: {
    _build() {
      const d = this.data, key = d.show ? d.pet : ''; if (key === this._key) return; this._drop(); this._key = key; if (!key) return;
      const win = wx.getWindowInfo(); this._dpr = Math.min(win.pixelRatio || 2, 2); this._tier = this._fine() ? createTier({ dpr: win.pixelRatio || 2, low: lowEnd(), saved: wx.getStorageSync ? wx.getStorageSync(KEEP) : 0, save: n => { if (wx.setStorageSync) wx.setStorageSync(KEEP, n); } }) : null; this._w = win.windowWidth; this._h = win.windowHeight;
      this._s = createScene({
        W: this._w, H: this._h, pet: idOf(d.pet), look: d.look, pal: d.pal, mode: d.mode, reduced: d.reduced, data: d.data, scale: this._tier ? Math.min(this._tier.best, 1365 / this._w) : this._fit().k,
        make: (w, h) => wx.createOffscreenCanvas({ type: '2d', width: w, height: h }),
        load: () => (this._cv ? this._cv.createImage() : null),
        sheets: clock => createSheets({ clock, store, still: still(d.pet), resolve: (pet, name, tier) => petArt(pet, name, tier).url, pet: idOf(d.pet), tier: 'stage', loader: () => this._cv.createImage() }),
        onView: v => this._show(v), emit: (n, e) => this.triggerEvent(n, e)
      });
      this._sky(); this._cut(this._place()); wx.nextTick(() => this._measure());
    },
    _drop() { this._halt(); if (this._s) this._s.stop(); freeCanvas(this._cv); freeCanvas(this._cv2); this._s = this._cv = this._ctx = this._cv2 = this._ctx2 = this._parts = null; this._key = ''; this._off = this._rest = false; if (this.data.line) this.setData({ line: '', lines: [] }); },
    /* 新挂上去的气泡：先摆在出发的样子，隔一帧再放开，过渡才会播 */
    _show(v) {
      const s = this._s, d = this.data; if (!this._on) return; const up = !!(s && v.line && !d.line && !d.reduced);
      this.setData({ line: v.line, lines: rows(v.lines), say: v.say || '', tail: v.tail || '', kind: v.kind || '', tap: !!v.tap, pre: up || (d.pre && !!v.line) });
      if (up) s.soon(() => { if (this._s === s && this.data.pre) this.setData({ pre: false }); });
    },
    /* 掷骰只盖地平线以下加上它的头；实地要画天上的雪和星，盖满 */
    _fit() { const top = this.data.mode === 'duel' && !this._full ? Math.max(0, Math.floor(view('duel', this._w, this._h).hor - HEAD)) : 0; if (!top) this._full = true; return { top, h: this._h - top, k: fitScale(this._w, this._h - top, this._dpr) }; },
    /* 星尘默认的掷骰：照屏幕真实倍数画，一张画布装不下就上下两块。别的外观、别的模式照旧一块 */
    _fine() { return this.data.mode === 'duel' && !this._full && starry({ style: this.data.look, palette: this.data.pal }); },
    _cut(f) { const p = this._tier && this._fine() ? split(f.top, this._h, this._tier.best, 1365) : null, css = q => `top:${q.top - f.top}px;height:${q.h}px;`, a = p && p[1] ? css(p[0]) : '', b = p && p[1] ? css(p[1]) : ''; this._parts = p && p.length < 3 ? p : null; if (a !== this.data.cut || b !== this.data.cut2) this.setData({ cut: a, cut2: b }, () => this._second()); },
    _second() { if (!this.data.cut2) { freeCanvas(this._cv2); this._cv2 = this._ctx2 = null; return; } const s = this._s; if (this._cv2 || !s) return; pickCanvas(this, '.rg__cv--b').then(n => { if (s !== this._s || !n || this._cv2) return; this._cv2 = n.canvas; this._ctx2 = n.canvas.getContext('2d'); this._size(); }); },
    /* 换档：换大小和重画在同一帧里做完，不闪；地面纹理照最好的那档烘过一次，不重烘 */
    _zoom(k) { const P = this._parts; this._k = k; [this._cv, this._cv2].forEach((c, i) => { if (!c || !P[i]) return; const w = Math.min(1365, Math.round(this._w * k)), h = Math.min(1365, Math.round(P[i].h * k)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } }); this._s.k = k; this._s.repaint(); },
    _place() { const f = this._fit(), a = `top:${f.top}px;height:${f.h}px`; if (a !== this.data.area) this.setData({ area: a }); return f; },
    _sky() { const T = theme(this.data.look, this.data.pal, this.data.mode), c = T.duel ? 'transparent' : T.sky; if (c !== this.data.sky) this.setData({ sky: c }); },
    _measure() {
      const s = this._s; if (!s) return; this.createSelectorQuery().select('.rg').boundingClientRect().exec(r => {
        if (s !== this._s) return; const b = r && r[0]; if (b && b.width && b.height) { this._w = b.width; this._h = b.height; this._x = b.left; this._y = b.top; s.resize(b.width, b.height); this._place(); }
        if (this._cv) { this._size(); return this._run(); } pickCanvas(this, '.rg__cv').then(n => { if (s !== this._s || !n || this._cv) return; this._cv = n.canvas; this._ctx = n.canvas.getContext('2d'); this._size(); this._run(); });
      });
    },
    _size() { const cv = this._cv; if (!cv) return; const f = this._place(); this._cut(f); if (this._parts) { const best = Math.min(this._tier.best, 1365 / this._w); this._f = { ...f, k: best }; this._s.top = f.top; this._s.setScale(best); this._zoom(Math.min(best, this._tier.at(Date.now()))); return; } this._s.k = 0; const w = Math.floor(this._w * f.k), h = Math.floor(f.h * f.k); this._f = f; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } this._s.top = f.top; this._s.setScale(f.k); this._s.repaint(); },
    /* ---- 每帧 ---- */
    _run() { if (!this._s || !this._cv || this._hid || this._off || this._rest) return; this._s.resume(); if (this._raf) return; const cv = this._cv, tick = () => { this._raf = cv.requestAnimationFrame(tick); this._frame(); }; this._raf = cv.requestAnimationFrame(tick); },
    _halt() { if (this._raf && this._cv) this._cv.cancelAnimationFrame(this._raf); this._raf = 0; },
    _frame() { const s = this._s, P = this._parts; if (P) { const t = Date.now(); this._tier.lap(t); const k = Math.min(this._f.k, this._tier.at(t)); if (k !== this._k) this._zoom(k); }
      if (!s.frame() || s !== this._s) return; if (P) { [this._ctx, this._ctx2].forEach((x, i) => { if (!x || !P[i]) return; const k = this._k; x.setTransform(k, 0, 0, k, 0, -P[i].top * k); x.clearRect(0, P[i].top, this._w, P[i].h); x.imageSmoothingEnabled = true; s.paint(x); }); return; }
      const c = this._ctx, f = this._f; c.setTransform(f.k, 0, 0, f.k, 0, -f.top * f.k); c.clearRect(0, f.top, this._w, f.h); c.imageSmoothingEnabled = true; s.paint(c); },
    /* 骰子在动：光每帧挪、落地荡开一圈、宠物被拎着 */
    _stir(n, a) { if (!this._tier) return; if (n === 'glow') { const k = JSON.stringify(a); if (k === this._lit) return; this._lit = k; } else if (!/^(ripple|puff|halo|hold|stroke|fling|road)$/.test(n)) return; this._tier.touch(Date.now()); },
    _call(n, a) { const s = this._s; if (!s) return undefined; this._stir(n, a); if (this._off) { this._off = false; this._run(); } return s[n](...a); },
    /* ---- 手指 ---- */
    /* 按到它了：身上陷下去；按在空地上什么都没有 */
    onDown(e) { const t = e.touches[0]; this._down = this.press(t.clientX, t.clientY); },
    onUp() { if (this._down) { this._down = 0; this.loose(); } },
    onTap(e) { const t = (e.changedTouches && e.changedTouches[0]) || e.detail; this._call('tap', [(t.clientX == null ? t.x : t.clientX) - (this._x || 0), (t.clientY == null ? t.y : t.clientY) - (this._y || 0)]); },
    _at(e) { return [e[0] - (this._x || 0), e[1] - (this._y || 0)].concat(e.slice(2)); },
    press(...a) { return !!this._call('press', this._at(a)); }, stroke(...a) { return !!this._call('stroke', this._at(a)); }, loose() { this._call('loose', []); }, prod(...a) { return this._call('prod', this._at(a)) || ''; }, tuft(...a) { this._call('tuft', this._at(a)); }, hold(...a) { this._call('hold', this._at(a)); }, fling(...a) { return this._call('fling', a) || NO(); },
    onSay() { this._call('bubble', []); },
    /* ---- 接口 ---- */
    act(...a) { this._call('act', a); }, pose(...a) { this._call('pose', a); }, put(...a) { this._call('put', a); }, shade(...a) { this._call('shade', a); }, hop(...a) { this._call('hop', a); }, squash(...a) { this._call('squash', a); }, lean(...a) { this._call('lean', a); },
    say(...a) { this._call('say', a); }, hush() { this._call('hush', []); }, tuck() {}, gone() { this._call('gone', []); }, things(...a) { this._call('things', a); }, road(...a) { this._call('road', a); }, ripple(...a) { this._call('ripple', a); }, halo(...a) { this._call('halo', a); }, room(...a) { this._call('room', a); }, raise(...a) { this._call('raise', a); }, carry(...a) { this._call('carry', a); }, warm(...a) { this._call('warm', a); }, puff(...a) { this._call('puff', a); }, glow(...a) { this._call('glow', a); },
    to(...a) { return this._call('to', a) || NO(); }, enter(...a) { return this._call('enter', a) || NO(); }, leave(...a) { return this._call('leave', a) || NO(); }, good(...a) { return this._call('good', a) || NO(); }, bad(...a) { return this._call('bad', a) || NO(); },
    at() { return this._s ? this._s.at() : { x: 0, near: 1 }; }, box() { return this._s ? this._s.box() : { x: 0, top: 0, bottom: 0, w: 0, h: 0 }; },
    /* 画面留着，只是不再每帧画：较量提前挂好等人点开时用 */
    rest(on) { this._rest = !!on; if (on) this._halt(); else this._run(); },
    seen() { return !this._s || !!this._s.seen(); },
    stop() { if (!this._s) return; this._off = true; this._halt(); this._s.stop(); }
  }
});
