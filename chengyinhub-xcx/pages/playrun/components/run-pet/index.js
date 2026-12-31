/* 宠物本体：故事角落（corner）和做题（quiz）。接口见同目录 API.md，行为在 core.js，这里只管画布、setData 和手指。 */
const { createPet, BOX, TALL } = require('./core.js'), { CLIP } = require('./clips.js');
const { take, trim } = require('./pool.js'), { createSheets } = require('./sheets.js');
const { store } = require('./store.js'), { still } = require('./still.js');
const { paint, shade } = require('./painter.js');
const { tint, free } = require('./tint.js');
const { canvasClock } = require('../../core/clock.js');
const { sizeCanvas, pace, freeCanvas, freeImage } = require('../../core/canvas.js');
const base = require('../../core/base-behavior.js');
const { idOf, sizeOf } = require('./pets.js');
const { PETS } = require('../../core/pet.js');
/* 读屏用的名字，挂上去就不变，不走 setData */
const NAMES = Object.keys(PETS).reduce((o, k) => Object.assign(o, { [k]: PETS[k].name }), {});
const { petArt } = require('../../skins/assets-manifest.js');
const mood = require('./mood.js'), { MOOD_ON } = require('../../core/pet-words.js');
const { readBig } = require('../../core/measure.js');
/* 收没收记在手机里：换站、换章、退出再进都照上次的。没开掷骰的主题、恢复球那一场不看它 */
const TUCK = 'dice.pet.tuck', mind = { get: () => { try { return !!wx.getStorageSync(TUCK); } catch (e) { return false; } }, set: v => { try { wx.setStorageSync(TUCK, v ? 1 : 0); } catch (e) { /* 存不下就只在这一页里记着 */ } } };
/* 这些盖着故事时它不说话，存着；收起来 WAIT 毫秒后说 */
const OVER = ['storyMap', 'themeBackpackOpen', 'sessionToolsOpen', 'pSheet', 'chEnter', 'chapterGate'], WAIT = 1200, NAP = 60, STILL_AFTER = 12000;
const makeCanvas = (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height });
// 只有故事角宠限两倍。静帧路径忽略倍数参数，角宠减动时也按同一上限取尺寸。
function sizePet(cv, d, still) {
  const corner = d.storyCard && d.mode === 'corner' && !d.ball;
  return sizeCanvas(cv, BOX.w, BOX.h, corner ? 2 : 0, !corner && still);
}
/* 复用同名动作的转发。需要等待的动作在未挂载时仍返回 Promise。 */
const actions = {};
for (const name of ['act', 'pose', 'hop', 'squash', 'lean', 'put', 'shade', 'say', 'tuck']) {
  actions[name] = function (...args) { this._call(name, args); };
}
for (const name of ['to', 'enter', 'leave', 'good', 'bad']) {
  actions[name] = function (...args) { return this._call(name, args) || Promise.resolve(false); };
}
/* 照原型：影子比脚下的点偏右 3、低 5.4；头顶那张纸的中心偏右 3，比头顶低 8，露出一截插在头后面 */
const SH = { x: 3, y: 5.4 }, CARD = { x: 3, down: 8.1, size: 44 }, FADE = 200;

const rows = a => (a || []).map((t, i) => ({ i, t }));   // wx:key 要真有、不重的属性
/* 出场前先摆好的那一帧；催你点它的三段，合起来 520 毫秒 */
const RISE = 34, NOD = [[208, 'translateY(-5px) scale(1.07)'], [182, 'scale(.98)'], [130, 'scale(1)']];
// 离屏列表查询可能一直不返回。换一轮或卸载后，原生回调不再持有页面和宠物。
const relay = (mark, part) => rows => mark.receive?.(part, rows);
Component({
  behaviors: [base],
  properties: { storyCard: Boolean, mode: { type: String, value: 'corner' }, plain: { type: Boolean, value: false } },   // plain：没开掷骰的主题，气泡照旧
  data: { quiet: false, clearance: '', ball: false, line: '', lines: [], say: '', tail: 'r', tap: false, more: false, nudge: '', nod: '', pre: false, move: '', ride: '', tucked: false, lit: false, names: NAMES },
  observers: {
    'show, pet, mode': function () { if (this._on) this._build(); },
    storyCard() { if (this._on) this._build(); },
    run() { if (this._on) this._build(); this._feel(); },
    reduced(v) { if (this._core) { this._core.setReduced(v); this._run(); } }
  },
  lifetimes: { attached() { this._on = true; this._build(); }, detached() { this._on = false; this._stage = null; this._drop(); } },
  pageLifetimes: {
    show() { this._hid = false; this.avoid(); if (this._clk) this._free = this._clk.now(); if (this._core && !this._stopped) this._run(); }, hide() { this._hid = true; this._halt(); if (this._core) this._core.pause(); },
    resize() { this._measure(); }
  },
  methods: {
    /* 恢复球和故事复用同一块画布。球场保留碰撞和动作，不带角落的收起状态、纸条和按钮。 */
    _onBall() { const s = this._stage; return !!(s && s.data.d && s.data.d['run-ball']); },
    _build() {
      const d = this.data;
      this._stage = d.mode === 'corner' && this.selectOwnerComponent && this.selectOwnerComponent();
      const ball = this._onBall(), mode = ball ? 'ball' : d.mode;
      const key = d.show ? [d.pet, mode, mode === 'corner' && !!d.storyCard].join() : ''; if (key === this._key) return;
      if (ball !== d.ball) this.setData({ ball });
      this._drop(); this._key = key; if (!key) return; readBig();
      const win = wx.getWindowInfo();
      this._core = createPet({ storyCard: mode === 'corner' && d.storyCard, base: () => (this._clk ? this._clk.now() : 0),
        W: win.windowWidth, H: win.windowHeight, safe: win.safeArea ? Math.max(0, win.screenHeight - win.safeArea.bottom) : 0, pet: idOf(d.pet), mode, reduced: d.reduced, data: ball ? {} : d.plain || !/^(corner|quiz)$/.test(mode) ? d.data : { tucked: mind.get(), ...d.data }, onTuck: mind.set,
        sheets: clock => createSheets({ make: makeCanvas, clock, store, take, still: still(d.pet), resolve: (pet, name, tier) => petArt(pet, name, tier).url, pet: idOf(d.pet), tier: 'small', loader: () => this._cv.createImage() }),
        onView: v => this._show(v), mood: MOOD_ON && (hp => mood.text(this._mood().hurt(hp), d.pet)), emit: (n, e) => (n === 'act' ? this.fireAct(e.type) : n === 'feel' ? this.fireFeel(e.name === 'tap' ? 'press' : e.name) : this.fireDone(e))
      });
      wx.nextTick(() => this._measure());
    },
    /* ---- 看状态说话：记账在 mood.js，这里管什么时候说 ---- */
    _mood() { return mood.of(this.getPageId ? this.getPageId() : this); },
    _feel() { const r = this.data.run, s = r && r.stat; if (!MOOD_ON || !s || !this._core) return; this._mood().see(s, r.sessionId); this._core.low(s.hp === 1); if (!this._due) this._tell(); },
    /* 掷骰、恢复球、分点、做题、大地图、背包：总控那边除了它和掉心，还有别的在场就是没回到故事 */
    _busy() { const page = getCurrentPages().pop(), own = this.selectOwnerComponent(); if (!page || !own) return true;   /* 页面正在走：当作还没回到故事 */ const p = page.data; return this._hid || p.badgeNextHeld || p.storyCue || page._gainTimer || page._stampFly || Object.keys(own.data.d).some(k => !/-(pet|feel)$/.test(k)) || OVER.some(k => p[k] && p[k].show !== false); },
    _tell() {
      const clk = this._clk, m = this._mood(), was = this._due; this._due = false; if (!clk || m.pick() == null) return;
      if (!was || this._busy()) this._free = clk.now(); const left = this._free + WAIT - clk.now();
      if (left > 0) { this._due = true; clk.wait(Math.min(250, left)).then(ok => ok && this._clk === clk && this._tell()); return; }
      const k = m.take(); this.act(k === 1 ? 'idle' : k > 3 ? 'cheer' : 'talk', 1900); this.say(mood.text(k, this.data.pet));
    },
    /* 气泡照原型：说完淡掉再拿走，角落和做题都一样；cut 是题关了，马上拿走。还没淡就换下一句，只换字不重弹；收起、叫回来时跟着身子一起转 */
    _show({ cut, continued, ...p }) {
      if (continued) p.label = p.line;
      else if (p.line) {
        const spoken = require('./spoken.js');
        p.label = spoken(p.line);
        if (p.lines) p.lines = p.lines.map((t, i) => i === p.lines.length - 1 ? spoken(t) : t);
      }
      const d = this.data, corner = d.mode === 'corner' && !d.reduced;
      if (p.tail) this._tail = p.tail; if (p.tucked === false && d.tucked) { this._out = true; wx.nextTick(() => { this._out = false; }); }
      if (p.line) { if (!d.line || this._bye === 2) this._how = !corner ? (d.reduced ? ' is-quiet' : '') : this._out ? ' is-pull' : ''; this._bye = 0; }
      else if (p.line === '' && d.line && !cut && !d.reduced && this._clk) { delete p.line; if (!this._bye) { this._bye = 1; wx.nextTick(() => this._fade()); } }
      if (p.line || p.tail) p.tail = this._tail + (this._how || '');
      if (p.lines) p.lines = rows(p.lines);
      const up = !!(p.line && !d.line && !d.reduced && this._clk), beat = p.nudge && p.nudge !== 'still' && !d.reduced;
      if (p.line !== undefined) p.pre = up || (d.pre && !!p.line);
      this.setData(p);
      if (p.move || p.line !== undefined || p.tucked !== undefined) this.avoid();
      if (up) this._rise(); if (p.nudge === '') this._nods = 0; else if (beat) this._nod();
    },
    /* 新挂上去的气泡：先摆在出发的样子，隔一帧再放开，过渡才会播 */
    _rise() { const clk = this._clk; clk.wait(RISE).then(() => { if (this._clk === clk && this.data.pre) this.setData({ pre: false }); }); },
    /* 催你点它：往上一顶、缩一下、回原样 */
    async _nod() {
      const clk = this._clk, id = this._nods = (this._nodn = (this._nodn || 0) + 1); if (!clk) return;
      for (const [ms, to] of NOD) { if (this._nods !== id) break; this.setData({ nod: `;transform:${to};transition:transform ${ms}ms ease-out` }); if (!await clk.wait(ms)) break; }
      if (this._clk === clk && (this._nods === id || !this._nods) && this.data.nod) this.setData({ nod: '' });
    },
    _fade() {
      const clk = this._clk, id = this._id = (this._id || 0) + 1; if (this._bye !== 1 || !clk) return; this._bye = 2; this.setData({ tail: this._tail + (this.data.tucked ? ' is-bye is-push' : ' is-bye') });
      clk.wait(FADE).then(() => { if (this._clk === clk && this._bye === 2 && this._id === id) this._hush(); });
    },
    _hush() { this._bye = 0; if (this.data.line) { this.setData({ line: '' }); this.avoid(); } },
    _drop() { this._cancelMeasure(); this._restDue = false; if (this._mark) this._mark.receive = null; this._mark = this._cheer = null; if (this._on && (this.data.clearance || this.data.quiet)) this.setData({ clearance: '', quiet: false }); this._halt(); this._hush(); if (this._core) this._core.stop(); if (this._clk) this._clk.free(); freeCanvas(this._cv); this._unpin(); free(); this._core = this._cv = this._ctx = this._clk = null; this._key = ''; this._stopped = this._due = false; },
    _cancelMeasure() {
      if (this._measuring) this._measuring.receive = null;
      this._measuring = null;
    },
    _measure() {
      this._cancelMeasure();
      const core = this._core; if (!core) return;
      const measure = this._measuring = {};
      measure.receive = (_, r) => {
        this._cancelMeasure();
        // 全屏答题按 q-shell 的窗口坐标站位，进场中量到的局部高度不能覆盖它。
        if (this.data.mode === 'quiz' && this.data.storyCard) {
          const { windowWidth, windowHeight } = wx.getWindowInfo();
          core.resize(windowWidth, windowHeight);
        } else if (r[0] && r[0].width && r[0].height) core.resize(r[0].width, r[0].height);
        const cv = r[1] && r[1].node; if (!cv || this._cv) return;
        this._k = sizePet(cv, this.data, this.data.reduced); this._clk = canvasClock(cv); this._cv = cv; this._ctx = cv.getContext('2d'); this._last = ''; this._paper(); this._run(); this._feel();
      };
      this.createSelectorQuery().select('.rp').boundingClientRect().select('.rp__cv').node().exec(relay(measure));
    },
    /* 头顶那张纸（故事角落）：到了才画，换得快也只留最后一张 */
    _paper() {
      const src = this._src; this._unpin(); this._last = ''; if (!src || !this._cv) return;
      const im = this._im = this._cv.createImage(); im.onload = () => { if (this._im === im && this._src === src && im.width) { this._card = im; this._last = ''; } }; im.src = src;
    },
    _unpin() { freeImage(this._im); this._im = this._card = null; },
    _pin(c, hop) {
      const im = this._card; if (!im || this.data.ball || this.data.mode !== 'corner') return; const z = CARD.size / Math.max(im.width, im.height), w = im.width * z, h = im.height * z;
      c.save(); c.translate(BOX.x + CARD.x, BOX.y - (sizeOf(this.data.pet).top + hop) * TALL + CARD.down); c.rotate(-5 * Math.PI / 180); c.drawImage(im, -w / 2, -h / 2, w, h); c.restore();
    },
    /* ---- 每帧 ---- */
    _run() {
      if (!this._core || !this._cv || this._hid || this._stopped) return; this._core.resume(); if (this._raf) return;
      // 站着喘气一秒只有十二张图。这一格和上一格一样就歇一小会儿再看：每格都向画布要，整页就跟着每格重铺，放着也发烫
      const clk = this._clk, mark = this._turn = {}, next = () => { if (this._turn === mark) this._raf = clk.raf(tick); }, tick = () => {
        this._raf = 0; this._deep = 0; this._pace().frame(Date.now()); this._frame(); if (this._turn !== mark) return;
        if (this._restDue && !this._core.pending && (this._last || this._core.away)) { this.restMemory(true); return; }
        if (clk.later && this._quiet()) { this._pace().rest(); this._nap = clk.later(this._still() || NAP, next); } else { if (this._core.actor.want !== 'sleep') this._calmAt = clk.now(); next(); }
      };
      next();
    },
    /* 站着喘气、睡着：一秒画十来格就够。画布每画一格，整页都要重铺一遍 */
    _quiet() { const c = this._core, f = this._f, w = c.actor.want; return (w === 'idle' || w === 'sleep') && !!f && !f.st.prev && !f.body.hop && c.free > NAP + 16; },
    /* 安静够久了：喘完一口（回到第 0 格）就定住三口的工夫，再接着喘，接得上不跳。一秒画十来格也等于整页一直在重铺（真机 214% 对 52%） */
    _still() {
      const c = this._core, f = this._f, k = CLIP[f.st.name], n = this._clk.now(); if (this._calmAt == null) this._calmAt = n; if (f.st.frame) this._breath = true;   // 歇完先喘完整一口，才能再歇
      if (!this._breath || !k || !k.pp || f.st.frame || f.st.name !== c.actor.want || f.body.down || n - this._calmAt < STILL_AFTER) return 0;
      const ms = (2 * k.n - 2) * 1000 / k.fps * 3; if (c.free <= ms + 16) return 0; this._breath = false; return (this._deep = ms);
    },
    /* 定着的时候有人叫它：马上醒 */
    _stir() { if (this._clk) this._calmAt = this._clk.now(); if (!this._deep) return; this._deep = 0; if (this._nap && this._turn) { this._halt(); this._run(); } },
    /* 跟不上：画布小一档 */
    _pace() { return this._pc || (this._pc = pace(() => { if (this._cv) { this._k = sizePet(this._cv, this.data); this._last = ''; } })); },
    _halt() { this._pace().rest(); this._turn = null; if (this._nap) this._nap(); this._nap = null; if (this._raf && this._clk) this._clk.caf(this._raf); this._raf = 0; },
    _frame() {
      if (this._stage && this._onBall() !== this.data.ball) return this._build();
      const core = this._core, f = this._f = core.step(); if (core !== this._core) return;
      if (this.data.storyCard && this.data.mode === 'corner' && !this.data.ball) {
        const cheer = core.actor.want === 'cheer' || f.st.name === 'cheer' || f.st.prev?.name === 'cheer';
        if (cheer !== !!this._cheer) {
          const turn = this._cheer = cheer ? { folding: !this.data.reduced } : null;
          this.avoid();
          // 上一站先等 24ms 再收高 500ms，结束后量一次已经落位的按钮。
          if (turn?.folding) this._clk.wait(550).then(ok => {
            turn.folding = false;
            if (ok && this._cheer === turn && !this._hid && !this._stopped) this.avoid();
          });
        }
      }
      if (f.key === this._last) return;
      /* 图刚被放掉、还没取回来：留着上一帧，不闪空 */
      if (f.st.name && !core.sheets.get(f.st.name)) return; this._last = f.key;
      const c = this._ctx, k = this._k, t = f.tint, dye = t.dark || t.rim, at = { x: BOX.x, y: BOX.y, tall: TALL }, sh = { x: BOX.x + SH.x, y: BOX.y + SH.y - sizeOf(this.data.pet).foot * TALL, tall: TALL }; c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, BOX.w, BOX.h); const g = f.body.tug; if (g) { c.translate(BOX.x + g.x, BOX.y + 5.5); c.rotate(g.r * Math.PI / 180); c.translate(-BOX.x, -BOX.y - 5.5); } if (!dye && f.st.name && !this.data.ball && this.data.mode !== 'ball') shade(c, sh, f.body.hop, 1); if (f.st.name) this._pin(c, f.body.hop - (f.body.down || 0));
      paint(c, f.st, core.sheets, at, { ...f.body, shadow: 0 }); if (!dye || !f.st.name) return;
      tint(c, { cv: this._cv, w: BOX.w, h: BOX.h, k, ...at }, t, makeCanvas);
      c.globalCompositeOperation = 'destination-over'; shade(c, sh, f.body.hop, 1); c.globalCompositeOperation = 'source-over';
    },
    _call(name, a) { const c = this._core; if (!c) return undefined; if (this._stopped) { this._stopped = false; this._run(); } this._stir(); return c[name](...a); },
    /* ---- 手指 ---- */
    onTap() { if (!this._swiped) this._call('tap', []); },
    onDown(e) { this._sx = e.touches[0].clientX; this._swiped = false; },
    onUp(e) { const t = e.changedTouches[0], d = t.clientX - this._sx; if (this.data.mode === 'corner' && Math.abs(d) > 26) { this._swiped = true; this._call('tuck', [d > 0]); } },
    onFold() { this.fireFeel('press'); this._call('tuck', [true]); },
    onSay() { this._call('bubble', []); },
    // 同一层带着气泡和收起按钮让位，不改变主动收起状态。滚动时合并同一帧的测量。
    avoid() {
      const d = this.data;
      if (!this._on || !d.storyCard || d.ball || d.mode !== 'corner' || this._queued || typeof getCurrentPages !== 'function') return;
      const current = () => { const pages = getCurrentPages(); return pages[pages.length - 1]; };
      const page = current();
      if (!page || !page.createSelectorQuery || !page.data.chapterFull || page.data.carol) return;
      this._queued = true;
      wx.nextTick(() => {
        this._queued = false;
        if (!this._on || this._hid || d.ball || page._playDisposed) return;
        if (this._mark) this._mark.receive = null;
        const q = page.createSelectorQuery(), mark = this._mark = {};
        const chapterId = page.data.chapter?.id, id = page.data.nextNode?.nodeId;
        const card = page.data.dice?.cards?.[id], lead = page.data.dice?.leads?.[chapterId];
        // Skyline 的 selectAll 可能等不到离屏正文。当前站单独量整个卡框，覆盖地图标识和两颗按钮。
        const anchor = card && !card.done && !card.covered ? '#dc-' + id : lead && !lead.covered && !lead.done ? '#diceLead' : '';
        const skyline = page._sky || page.renderer === 'skyline';
        const blocks = [], text = [];
        let rows = [], poses = [], media = [];
        const stayOff = !!(page.data.dice?.stay && !page.data.dice.stay.on);
        const sels = ['.dc-go', '.tp__option', '.chfull__choice-o', '#diceNext', '.dc-done .dc-title', '.dc-done .dc-result', '.dc-done .dc-arrow', '.dc-done .dc-count', '.dc-body', '.dc-live .dc-field'];
        for (const sel of sels) q.selectAll(sel).boundingClientRect();
        if (stayOff) q.select('#dc-stay').boundingClientRect();
        mark.receive = (part, result) => {
          if (!this._on || this._hid || mark !== this._mark || this.data.ball || page._playDisposed || page !== current()) return;
          if (!page.data.chapterFull || page.data.carol || id !== page.data.nextNode?.nodeId || chapterId !== page.data.chapter?.id) return;
          if (part === 'block' || part === 'text') {
            if (!result?.[0]?.height) return;
            (part === 'text' ? text : blocks).push(result[0]);
          } else if (part === 'guide') poses = result?.[0] || [];
          else if (part === 'media') media = result || [];
          else rows = result || [];
          const stayBox = stayOff ? rows[sels.length] : null;
          const measured = stayBox
            ? rows.slice(0, sels.length).map(list => (Array.isArray(list) ? list.filter(r => !(r && r.top >= stayBox.top - 1 && r.bottom <= stayBox.bottom + 1 && r.left >= stayBox.left - 1 && r.right <= stayBox.right + 1)) : list))
            : rows.slice(0, sels.length);
          const words = measured.splice(sels.indexOf('.dc-body'), 1)[0] || [];
          if (blocks.length) measured.push(blocks);
          measured.push(...media);
          const { windowWidth, windowHeight, screenHeight, safeArea } = wx.getWindowInfo();
          const { dice, advancedPlay, playKit } = page.data;
          const small = dice?.scene === 'story' && advancedPlay?.inline && playKit?.kit && !playKit.card;
          if (this._core) this._core.inline(!!small);
          // host 在 quiz.leave 已解锁正文，此时角宠也已挂回，不能等 scene 切完。
          const story = dice?.scene === 'story' || (dice?.scene === 'quiz' && dice.lock === false);
          const cheer = story && !small && !this.data.tucked && (!!this._cheer || this._core?.actor.want === 'cheer');
          const map = !!((card?.goMap && card.pin) || (lead?.lead && !lead.covered && lead.pin));
          const folding = map && this._cheer?.folding && Object.values(dice.cards || {}).some(c => c?.fold);
          const guide = story && poses.some(r => r && r.width && r.height && r.bottom > 0 && r.top < windowHeight && r.right > 0 && r.left < windowWidth);
          const { clearance, quiet, compact } = guide ? { clearance: 'visibility:hidden;pointer-events:none', quiet: true }
            : require('./clearance.js').place(measured, text.concat(words), windowWidth, windowHeight, (page.data.chrome || {}).contentTop || 0, this.data, small ? .62 : 1, { cheer, map, folding, inset: story && safeArea && screenHeight ? screenHeight - safeArea.bottom : 0 });
          const inline = !!(small || compact);
          if (inline !== !!this.data.inline || clearance !== this.data.clearance || quiet !== this.data.quiet) this.setData({ clearance, quiet, inline });
        };
        // 前章图片不在 _skySeen 内。单独量图框和框外的说明，避免离屏正文拖住整批查询。
        const pictures = page.createSelectorQuery();
        for (const sel of ['.hero', '.story-grid__caption', '.chfull__img', '.chfull__album', '.chfull__audio']) {
          pictures.selectAll(sel).boundingClientRect();
        }
        // 收成一行的答案在 story-stop 组件内部，WebView 一次量完当前章和前章的宿主。
        if (!skyline) pictures.selectAll('.dc-echo').boundingClientRect();
        pictures.exec(relay(mark, 'media'));
        // 站卡只露出一角时，按带路宠物本身的位置判断，不能等整张卡露够比例。
        if (card?.petLook || lead?.petLook) {
          const guide = page.createSelectorQuery();
          guide.selectAll('.dc-pose').boundingClientRect();
          guide.exec(relay(mark, 'guide'));
        }
        if (skyline) {
          // 离屏行会拖住整批查询，复用正文已有的在屏行记录，逐行取实际尺寸。
          const one = (sel, part = 'block') => {
            const single = page.createSelectorQuery();
            single.select(sel).boundingClientRect();
            single.exec(relay(mark, part));
          };
          if (anchor) one(anchor);
          for (const key of Object.keys(page._skySeen || {})) {
            if (!key.startsWith('chapter-block-')) continue;
            const row = page.data.chapterParas?.[Number(key.slice(14))];
            one('#' + key, row?.kind === 'text' ? 'text' : 'block');
          }
          // 做完的站也在正文里，它那一行的结果靠右，正好在角宠落脚的一侧。
          const doneRow = ({ nodeId }) => {
            const stop = nodeId && page.data.dice?.cards?.[nodeId];
            if (stop?.done && !stop.covered && !stop.told?.[0]) one('#echo-' + nodeId);
          };
          (page.data.chapterParas || []).slice(0, page.data.paraLimit).forEach(doneRow);
          for (const chapter of page.data.chapterPrior || []) {
            if (chapter.fold) continue;
            for (const item of chapter.items || []) {
              if (item.kind === 'stopdone') doneRow(item);
            }
          }
        }
        q.exec(relay(mark, 'rows'));
      });
    },
    /* ---- 接口 ---- */
    carry(src) { if ((src || '') === (this._src || '')) return; this._src = src || ''; this._paper(); },
    ...actions,
    hush() { this._call('hush', []); }, gone() { this._call('gone', []); }, calm() { this._call('calm', []); },
    tucked() { return !!(this._core && this._core.tucked); },
    at() { return this._core ? this._core.at() : { x: 0, near: 1 }; }, box() { if (this._stage && this._onBall() !== this.data.ball) this._build(); return this._core ? this._core.box() : { x: 0, top: 0, bottom: 0, w: 0, h: 0 }; },
    // 保留最后一帧和动作进度。等调用方正在等的动作完成，下次交互由 _call 唤醒。
    restMemory(critical) {
      const c = this._core;
      if (critical && c && !this.data.ball) {
        this._restDue = !!c.pending || (!this._last && !c.away);
        if (!this._restDue) { this._stopped = true; this._halt(); c.pause(); }
      }
      trim();
    },
    stop() { if (!this._core) return; this._stopped = true; this._halt(); this._core.stop(); }
  }
});
