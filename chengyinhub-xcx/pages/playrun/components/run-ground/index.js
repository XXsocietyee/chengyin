const { forget } = require('../../core/lifetime.js');
/* 地面加上站在上面的宠物，整个组件一块画布。方法和 run-pet 一样，见 ../run-pet/API.md；行为在 scene.js，这里只管画布、setData 和手指。
   比 run-pet 多出来的（都可以不用）：
     things([{id, x, near, src, scale, up, rot, layers}])  放东西，会动的部分用 layers，见 things.js；warm([地址]) 先取着
     raise(h, 1)  离地几个身高，1 是太空里也不飘，给 0 就松手掉下来；carry(地址)  头上顶一张图，不给就拿掉；room(k)  手里举着东西，气泡再往上让 k 个身高，给 0 收回；roof(y)  气泡最高只到这里（宠物模式顶上那一排的下沿）
     press(x, y) stroke(x, y, dx, dy) loose()  手指按在身上、来回摸、松开，毛跟着陷下去、歪过去、弹回来；prod(x, y) 点一下，返回 head / belly / foot；tuft(x, y) 飘一撮毛
     hold(x, y)   拎着跟手指走；fling(vx, vy) 松手扔出去 → Promise：fly / drop / land。位置是屏幕 css px，快慢是 px/秒，y 往上为正
     road(n, at)  镜头往前走 n（原型里一整段路是 130），纹理往后退，宠物自己追上来；at 是先摆到这段路的哪里
     ripple({x, near, v})  地上荡开一圈，骰子落地时用；puff({x, near, n, color, up, wet}) 扬尘，up 是离地几个身高，wet 是水花
     halo({x, near, big, tap})  脚下扩开一圈强调色，到站和敲中时用；tap 是手点的，减弱动态下也画
     glow({die:{x,near}, pet:{x,near}, dc, da})  掷骰时两摊光照在哪；dc、da 是骰子脚下那一摊要变成的颜色和多实，骰子和地一样亮时用；不传恢复
     cover(颜色, ms)  掷骰时整块后面垫一层天色，用几毫秒垫上，挡住故事页；给空就用几毫秒收掉。城和地照旧画在它前面
     gaze({dz, dx})  掷骰时镜头往前压了多少、往旁边挪了多少（地面单位），纸本的地和远处的城跟着动 */
const { createScene } = require('./scene.js');
const { theme, rgba } = require('./themes.js');
const { rng } = require('./noise.js');
const { createSheets } = require('../run-pet/sheets.js'), { take } = require('../run-pet/pool.js');
const { store } = require('../run-pet/store.js'), { still } = require('../run-pet/still.js');
const { idOf } = require('../run-pet/pets.js');
const { PETS } = require('../../core/pet.js');
/* 读屏用的名字，挂上去就不变，不走 setData */
const NAMES = Object.keys(PETS).reduce((o, k) => Object.assign(o, { [k]: PETS[k].name }), {});
const { petArt } = require('../../skins/assets-manifest.js');
const { pickCanvas, moveScale, stillScale, pace, freeCanvas } = require('../../core/canvas.js');
const { view } = require('../run-pet/space.js'), sky = require('../run-pet/sky.js');
const NO = () => Promise.resolve(false), HEAD = 150;

// 原生画布外的星空用普通视图，避免挡住顶栏。
function skyPoints() {
  const r = rng(3);
  return Array.from({ length: 22 }, (_, i) => {
    const size = r() < .8 ? 1 : 2;
    return { i, style: `left:${r() * 100}%;top:${r() * 100}%;width:${size}px;height:${size}px;opacity:${.25 + r() * .55}` };
  });
}
const rows = a => (a || []).map((t, i) => ({ i, t }));   // wx:key 要真有、不重的属性
const { readBig } = require('../../core/measure.js');
Component({
  properties: {
    head: Number, tray: Number, raised: Number, shift: Number,
    pet: { type: String, value: 'peng' },
    show: { type: Boolean, value: false }, look: { type: String, value: 'stardust' }, pal: { type: String, value: 'default' },
    reduced: { type: Boolean, value: false }, veiled: { type: Boolean, value: false }, mode: { type: String, value: 'duel' }, dim: { type: Number, value: 0 } /* 场景图再压暗几分 */, scene: { type: Boolean, value: false } /* 宠物模式、到站也站在场景图上 */, data: { type: Object, value: {} }
  },
  data: { skyHeight: 0, skyPoints: [], extension: '', line: '', lines: [], say: '', tail: '', kind: '', tag: '', tap: false, more: false, pre: false, bye: false, area: '', pic: false, sky: '', ease: 360, names: NAMES },
  observers: {
    'head, tray, raised, shift'() { if (this._s && this.data.scene && this.data.mode !== 'duel') this._size(); },
    'show, pet': function () { if (this._on) this._build(); },
    'look, pal': function (l, p) { if (this._s) { this._s.skin(l, p); this._sky(); if (this.data.tray) this._place(); this._run(); } },
    mode(m) { if (this._s) { this._s.setMode(m); this._sky(); this._size(); this._run(); } },
    reduced(b) { if (this._s) { this._s.setReduced(b); this._run(); } }
  },
  lifetimes: { attached() { this._on = true; this._low = () => { if (this._s) this._s.slim(); }; if (wx.onMemoryWarning) wx.onMemoryWarning(this._low); this._build(); }, detached() { this._on = false; if (wx.offMemoryWarning) wx.offMemoryWarning(this._low); this._drop(); } },
  pageLifetimes: { show() { this._hid = false; if (this._s && !this._off) this._run(); }, hide() { this._hid = true; this._halt(); if (this._s) this._s.pause(); }, resize() { this._measure(); } },
  methods: {
    _build() {
      const d = this.data, key = d.show ? d.pet : ''; if (key === this._key) return; this._drop(); this._key = key; if (!key) return;
      const win = wx.getWindowInfo(); this._inset(win); this._w = win.windowWidth; this._h = win.windowHeight;
      readBig(); this._inked = false; this._s = createScene({
        W: this._w, H: this._h, pet: idOf(d.pet), look: d.look, pal: d.pal, mode: d.mode, roof: this._roof, reduced: d.reduced, data: d.data, scene: d.scene, scale: this._fit().k,
        make: (w, h) => wx.createOffscreenCanvas({ type: '2d', width: w, height: h }),
        load: () => (this._cv ? this._cv.createImage() : null),
        sheets: clock => createSheets({ make: (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height }), clock, store, take, still: still(d.pet), resolve: (pet, name, tier) => petArt(pet, name, tier).url, pet: idOf(d.pet), tier: 'stage', loader: () => this._cv.createImage() }),
        onView: v => this._show(v), emit: (n, e) => this.triggerEvent(n, e)
      });
      this._sky(); this._place(); wx.nextTick(() => this._measure());
    },
    _drop() { forget(this); this._halt(); if (this._s) this._s.stop(); freeCanvas(this._cv); this._s = this._cv = this._ctx = this._canvasNode = null; this._key = ''; this._off = this._rest = false; this._bare(); },
    _bare() { this._spot = null; if (this.data.line) this.setData({ line: '', lines: [], bye: false }); },
    /* 只是跟着身子挪：Skyline 在渲染层挪，别处只发位置那两样，不把整句再发一遍 */
    _ride(v) { const d = this.data, a = v.at; if (!a || !v.line || d.bye || v.line !== d.line || a.box !== this._box || (v.tag || '') !== d.tag || !!v.tap !== d.tap) return false; if (this._spot) this._spot.value = a; else this.setData({ say: v.say, tail: v.tail }); return true; },
    /* 新挂上去的气泡：先摆在出发的样子，隔一帧再放开，过渡才会播 */
    _show(v) {
      const s = this._s, d = this.data; if (!this._on || this._ride(v)) return;
      if (!v.line && d.line && d.kind && !d.reduced && !this._off) { if (!d.bye) this.setData({ bye: true }); s.fade(() => { if (this._s === s && this.data.bye) this._bare(); }); return; }   // 宠物模式里收气泡：先淡掉再拿走
      const a = v.at, again = d.bye && !!v.line, fresh = !!(v.line && (!d.line || again)) /* 还在淡的时候又说了：节点还是那个，不再绑一次 */; this._box = a && a.box; this._spot = !v.line || !a || !sky.on(this) ? null : fresh && !again || !this._spot ? sky.shared(a) : (this._spot.value = a, this._spot); const p = fresh && !again && this._spot, up = !!(s && fresh && !d.reduced);
      this.setData({ line: v.line, lines: rows(v.lines), say: v.say || '', tail: v.tail || '', kind: v.kind || '', tag: v.tag || '', tap: !!v.tap, more: !!v.more, pre: up || (d.pre && !!v.line), bye: false }, () => { if (p && this._spot === p) { sky.tie(this, '.rg__say', sky.spot, p); sky.tie(this, '.rg__tip', sky.tip, p); } });
      if (up) s.soon(() => { if (this._s === s && this.data.pre) this.setData({ pre: false }); });
    },
    // 只裁原生画布，镜头、脚底和触点仍按整屏计算。键盘抬起地面时抵消这段位移。
    _fit() {
      const d = this.data, H = this._h, scale = d.reduced ? stillScale : moveScale;
      if (d.scene && d.tray && d.mode !== 'duel') {
        const top = Math.ceil(d.head + d.shift), low = Math.max(d.tray + this._safe, d.raised);
        const h = Math.max(1, Math.floor(Math.min(H, H - low + d.shift) - top));
        return { top, h, k: scale(this._w, H) };
      }
      const top = d.mode === 'duel' && !this._full ? Math.max(0, Math.floor(view('duel', this._w, H).hor - HEAD)) : 0;
      if (!top) this._full = true;
      return { top, h: H - top, k: scale(this._w, H - top) };
    },
    _place() {
      const f = this._fit(), area = `top:${f.top}px;height:${f.h}px`, d = this.data;
      const floor = d.scene && d.tray && d.mode !== 'duel' && theme(d.look, d.pal, d.mode, true).floor;
      let extension = '';
      if (floor) {
        const H = this._h, start = view(d.raised ? 'chat' : d.mode, this._w, H, true).hor - H * .08;
        const at = n => (start + n * (H - start)) * 100 / H + '%';
        extension = `background-image:linear-gradient(to bottom,${rgba(floor[0], 0)} ${at(0)},${rgba(floor[0], .45)} ${at(.1)},${floor[0]} ${at(.22)},${floor[1]})`;
      }
      if (area !== d.area || extension !== d.extension) this.setData({ area, extension, skyHeight: f.top, skyPoints: floor ? (d.skyPoints.length ? d.skyPoints : skyPoints()) : [] });
      return f;
    },
    _sky() { const T = theme(this.data.look, this.data.pal, this.data.mode, this.data.scene), c = T.duel ? 'transparent' : T.sky; if (c !== this.data.sky) this.setData({ sky: c, ease: 360 }); const pic = T.kind === 'pic'; if (pic !== this.data.pic) { this._eye = null; this.setData({ pic }); } },
    /* 三层都换上了，台上正静着 */
    onScene(e) { if (this._s) this._s.gild(e.detail.src.slice(1)); this.triggerEvent('ground'); },
    /* 底下那几张场景图：镜头动了跟着错开；骰子在滚、宠物在走的时候不换图 */
    _pic(n, ...a) { const p = this.data.pic && this.selectComponent('#scene'); if (p) p[n](...a); },
    _inset(win) {
      this._safe = win.safeArea ? Math.max(0, (win.screenHeight || win.windowHeight) - win.safeArea.bottom) : 0;
    },
    _measure() {
      const s = this._s; if (!s) return; this.createSelectorQuery().select('.rg').boundingClientRect().exec(r => {
        if (s !== this._s) return; if (this.data.scene) this._inset(wx.getWindowInfo()); const b = r && r[0]; if (b && b.width && b.height) { this._w = b.width; this._h = b.height; this._x = b.left; this._y = b.top; s.resize(b.width, b.height); this._place(); }
        if (this._cv) { this._size(); return this._run(); } pickCanvas(this, '.rg__cv').then(n => { this._canvasNode = null; if (s !== this._s || !n || this._cv) return; this._cv = n.canvas; this._ctx = n.canvas.getContext('2d'); this._size(); this._run(); });
      });
    },
    _size() { const cv = this._cv; if (!cv) return; const f = this._place(), w = Math.floor(this._w * f.k), h = Math.floor(f.h * f.k); this._f = f; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } this._s.top = f.top; if (!this._less) this._s.setScale(f.k); this._s.repaint(); },
    /* ---- 每帧 ---- */
    /* 跟不上：画布小一档，烘好的地不重烘，不闪 */
    _pace() { return this._pc || (this._pc = pace(() => { this._less = 1; this._size(); })); },
    _run() {
      if (!this._s || !this._cv || this._hid || this._ice || this._off || this._rest || this._tick) return;
      this._s.resume();
      const cv = this._cv, tick = () => {
        if (this._tick !== tick) return; // 取消前已出队的帧不能接管新一轮
        this._raf = cv.requestAnimationFrame(tick);
        if (!this._veil) this._pace().frame(Date.now());
        this._frame();
      };
      this._tick = tick;
      this._raf = cv.requestAnimationFrame(tick);
    },
    _halt() {
      this._tick = null;
      this._pace().rest();
      if (this._raf != null && this._cv) this._cv.cancelAnimationFrame(this._raf);
      this._raf = null;
    },
    _frame() { const s = this._s; if (!s.frame() || s !== this._s) return; if (this._veil && this._inked) return; this._inked = true; const c = this._ctx, f = this._f; c.setTransform(f.k, 0, 0, f.k, 0, -f.top * f.k); c.clearRect(0, f.top, this._w, f.h); c.imageSmoothingEnabled = true; s.paint(c); },
    _call(n, a) { const s = this._s; if (!s) return undefined; if (this._off) { this._off = false; this._run(); } return s[n](...a); },
    /* ---- 手指 ---- */
    /* 按到它了：身上陷下去；按在空地上什么都没有 */
    onDown(e) { const t = e.touches[0]; this._down = this.press(t.clientX, t.clientY); },
    onUp() { if (this._down) { this._down = 0; this.loose(); } },
    onTap(e) { const t = (e.changedTouches && e.changedTouches[0]) || e.detail; this._call('tap', [(t.clientX == null ? t.x : t.clientX) - (this._x || 0), (t.clientY == null ? t.y : t.clientY) - (this._y || 0)]); },
    _at(e) { return [e[0] - (this._x || 0), e[1] - (this._y || 0)].concat(e.slice(2)); },
    press(...a) { return !!this._call('press', this._at(a)); }, stroke(...a) { return !!this._call('stroke', this._at(a)); }, loose() { this._call('loose', []); }, prod(...a) { return this._call('prod', this._at(a)) || ''; }, tuft(...a) { this._call('tuft', this._at(a)); }, hold(...a) { this._call('hold', this._at(a)); }, fling(...a) { return this._call('fling', a) || NO(); },
    onSay() { this._call('bubble', []); },
    /* 每帧都会来，没变就不往下传 */
    _gaze(q) { const k = q ? q.dz.toFixed(3) + q.dx.toFixed(3) : ''; if (k === this._eye) return; this._eye = k; this._pic('gaze', q || { dz: 0, dx: 0 }); },
    /* ---- 接口 ---- */
    act(...a) { this._call('act', a); }, pose(...a) { this._call('pose', a); }, put(...a) { this._call('put', a); }, shade(...a) { this._call('shade', a); }, hop(...a) { this._call('hop', a); }, squash(...a) { this._call('squash', a); }, lean(...a) { this._call('lean', a); },
    say(...a) { return this._call('say', a) || 0; }, hush() { this._call('hush', []); }, tuck() {}, gone() { this._call('gone', []); }, things(...a) { this._call('things', a); }, road(...a) { this._call('road', a); }, ripple(...a) { this._pic('busy'); this._call('ripple', a); }, halo(...a) { this._call('halo', a); }, tidy(...a) { this._call('tidy', a); }, room(...a) { this._call('room', a); }, roof(y) { this._roof = y; this._call('roof', [y]); }, wall(x) { this._call('wall', [x]); }, raise(...a) { this._call('raise', a); }, carry(...a) { this._call('carry', a); }, warm(...a) { this._call('warm', a); }, puff(...a) { this._call('puff', a); }, glow(...a) { this._pic('busy'); this._call('glow', a); }, gaze(...a) { this._gaze(a[0]); this._call('gaze', a); }, dice(...a) { this._call('dice', a); }, dip(...a) { this._call('dip', a); }, focus(...a) { this._pic('busy'); this._call('focus', a); }, damp(...a) { return this._call('damp', a) || 0; },
    to(...a) { return this._call('to', a) || NO(); }, enter(...a) { return this._call('enter', a) || NO(); }, leave(...a) { return this._call('leave', a) || NO(); }, good(...a) { return this._call('good', a) || NO(); }, bad(...a) { return this._call('bad', a) || NO(); },
    cover(c, ms) { if (c) this._under = c; if (!this._under || !theme(this.data.look, this.data.pal, this.data.mode, this.data.scene).duel) return; const n = this._under; this.setData({ sky: c || `rgba(${[1, 3, 5].map(i => parseInt(n.slice(i, i + 2), 16)).join()},0)`, ease: Math.max(0, ms || 0) }); },
    /* 画布一点有几个像素：自己画进来的东西（立着的字）按它对齐 */
    zoom() { return this._f ? this._f.k : 0; },
    at() { return this._s ? this._s.at() : { x: 0, near: 1 }; }, box() { return this._s ? this._s.box() : { x: 0, top: 0, bottom: 0, w: 0, h: 0 }; },
    /* 刚改完就画，不等下一帧：小游戏里点下去才跟手。同一刻再到这一帧，没变就不重画 */
    flush() { if (this._tick) this._frame(); },
    /* 上面整个盖着（进场还没让开）：照样往前走，只是不画；第一格画一次，把用到的都备好。掀开那一下补上现在这一格 */
    veil(on) { on = !!on; if (!!this._veil === on) return; this._veil = on; this._pace().rest(); if (!on && this._s) this._s.repaint(); },
    /* 上面盖着面板：钟和画面一起停在这一格 */
    freeze(on) { this._ice = !!on; if (!on) this._run(); else { this._halt(); if (this._s) this._s.pause(); } },
    /* 画面留着，只是不再每帧画：较量提前挂好等人点开时用 */
    rest(on) { this._rest = !!on; if (on) this._halt(); else this._run(); },
    seen() { return !this._s || !!this._s.seen(); },
    stop() { if (!this._s) return; this._off = true; this._halt(); this._s.stop(); if (this.data.bye) this._bare(); }
  }
});
