// run-stage 总控。故事页只认识它：流程在 engine/flow.js，画什么在 engine/view.js，这里只接线（请求、钟、震动、子组件）。
const { createRunApi } = require('../../core/run-api.js');
const { canvasClock } = require('../../core/clock.js');
const { skin, skinVars } = require('../../skins/index.js');
const { readReducedMotion } = require('../../../../utils/motion-preference.js');
const { cachedWindowInfo, resolveMenuChrome } = require('../../../../utils/nav-safe-area.js');
const { loadFonts } = require('../../core/fonts.js');
const flow = require('./engine/flow.js');
const wire = require('./engine/wire.js');
const talk = require('./engine/chat.js');
const { dress } = require('./engine/dress.js');
const { early } = require('../scene-pic/scene.js');
const { createDim } = require('./engine/dim.js');
const { haptic, quizSound } = require('./parts.js');
const act = require('../../../../utils/act.js');
const { createReady } = require('./engine/ready.js');
const duelParts = require('../run-duel/parts.js');
const { petArt } = require('../../skins/assets-manifest.js');
const { store } = require('../run-pet/store.js');
const { take } = require('../run-pet/pool.js');
const mood = require('../run-pet/mood.js');

const SLOW = 8000, HOLD = 35000; // HOLD：掷、再掷、认了，和 run-duel 的 NET.wait 一样长
const MOUNT = 3000; // 子组件这么久还拿不到，当它坏了
const MAP = 8000; // 路线图在 playkit 分包，轮到它了还没下完，结局那一屏留着等这么久
const BOOK = 15000; // 护照在 subpackagePass，没下完先摆着两面空纸（.rs__book），轮到它以后等这么久
const HANDS = ['run-duel', 'run-points', 'run-ball']; // 有 fail() 的
const GEO = ['run-open', 'run-points', 'run-ball']; // 要知道骰子和宠物站在哪的
const TELL = { start: 'run-duel', roll: 'run-duel', reroll: 'run-duel', nudge: 'run-duel', accept: 'run-duel', points: 'run-points', heal: 'run-ball' }; // 哪一步的等待归谁画
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const idOf = (part) => (part === 'run-pet' ? '#pet' : `#${part}`);

// Skyline 的屏外查询可能一直不回。原生回调只保留可断开的转发器。
const relay = job => result => { if (job.receive) job.receive(result); };

Component({
  properties: {
    modern: Boolean,
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    pet: { type: String, value: 'peng' }, // 玩家现在选中的；开局以后以 run.pet 为准
    remote: { type: Boolean, value: false }, // 这一页拿不到画布，要画布的几步送到普通页面演
    page: { type: Object, value: null }, // 故事页手里的资料，见 HOOK.md
    noteTop: { type: String, value: '' }, // 提示条的 top，故事页的顶栏在它上面；不给就贴着状态栏下面
    netOff: { type: Boolean, value: false }, // 故事页自己已经挂着「网络断了」，这里的就不叠
  },
  data: { vars: '', who: 'peng', reduced: false, run: null, d: {}, gone: false, under: false, over: '', still: null, notice: null, leaf: '', atop: false, bookReady: false, top: 0, kept: false, back: false, act: {} },
  observers: {
    'look, pal'(look, pal) { this.setData({ vars: skinVars(look, pal) }); },
    page() { if (this._s) this._paint(); },
    // 等着、没成、又点了：告诉正在演的那一个。它有 waiting(op, state, no) 就自己画，没有就算了
    'act.**'() {
      const a = this.data.act || {};
      Object.keys(TELL).forEach((op) => {
        const now = (a[op] || '') + '|' + (a[op + 'No'] || '');
        if (now === ((this._told || {})[op] || '|')) return;
        this._told = { ...this._told, [op]: now };
        if (this._s) this._call(TELL[op], 'waiting', [op, a[op] || '', !!a[op + 'No']]);
      });
    },
  },
  lifetimes: {
    attached() { this._stopped = false; this._live = true; this._pageId = this.getPageId && this.getPageId(); this._warm(); },
    detached() { this._live = false; this.stop(); if (this._pageId != null) mood.release(this._pageId); this._pageId = null; },   // 页面正在走，还看得见：只收东西，不改画面
  },
  pageLifetimes: {
    hide() { if (this._s && this._s.kitTurn) this.tell('kit-end'); this._away = true; this._quiet(); this._cancelWhere(); this._dice.pause(); },
    show() {
      if (!this._away) return;
      this._away = false;
      this._warm();
      const freed = this._freed; this._freed = null;
      if (this._s) { if (freed) this._go({ type: 'act', name: 'die-canvas-freed', payload: freed }); this._ring(); this._watch(); this.tell('stopped'); }
    },
  },
  methods: {
    /* ---------- 故事页叫的 ---------- */
    // send(url, method, data) → Promise<回应体>；state 是另一个总控给的那一份，给了就从那一步接着演
    start({ send, topicId, activityId, sessionId, state, taleDone, kept, passport, map, home, manualSta = this.data.modern }) {
      this._stopped = false;
      this._end(); // 不叫 stop：出发页上备好的那颗马上要用
      const w = cachedWindowInfo() || {};
      let menu = null;
      try { menu = wx.getMenuButtonBoundingClientRect(); } catch (e) { menu = null; }
      this.setData({ reduced: readReducedMotion(undefined, { fresh: true }), top: resolveMenuChrome(w, menu).contentTop });
      this._s = { ...flow.create({ pet: this.data.pet, taleDone, book: passport, map, home }), kept, manualSta, ...state, remote: this.data.remote, reduced: this.data.reduced };
      this._bells = {};
      this._geo = null;
      this._fails = this._s.fails;
      this._reads = this._s.reads;
      const api = createRunApi({ send, topicId, activityId, sessionId: sessionId || (state && state.run && state.run.sessionId), slow: SLOW, hold: HOLD, onRun: (run) => { if (this._api === api) this._go({ type: 'run', run }); } });
      this._api = api;
      this._line = { send, topicId };
      this._listen();
      loadFonts(this.data.look);
      this._go({ type: 'begin' });
    },
    // 服务器回了话就是通了：微信没说「连上了」，断网那条也自己收
    heard() { if (this._cut()) this._go({ type: 'online' }); },
    tell(name, payload) {
      if (name === 'ending-bottom') { const p = getCurrentPages().pop(), at = p && p._dice && p._dice.touched ? p._dice.touched() : 0; this._thru = Date.now() - at < 500 ? at : 0; }   // 结局那一章是手点过来的：同一阵连点不算在「收下纪念」上
      if (!this._s || (name === 'back' && this.data.d['run-pet-mode'] && this._call('run-pet-mode', 'chatFold'))) return; // 正打着字：先收输入框，再按才离开
      this._go({ type: 'page', name, payload });
    },
    // 现在这一份，给另一个总控的 start 或 resume
    state() { return this._s ? flow.pack(this._s) : null; },
    // 普通页面演完，接回来；left 是玩家半路按了返回
    resume(state, left) {
      if (!this._s) return;
      const back = state || flow.pack(this._s); // 那边什么都没带回来，照出门前的接
      this._fails = back.fails;
      this._reads = back.reads;
      this._go({ type: 'resume', state: back, left: !state || !!left });
    },
    stop() {
      this._stopped = true;
      if (this._dice) this._dice.drop();
      this._end();
    },
    _end() {
      this._cancelWhere();
      if (!this._api) return;
      this._quiet();
      this._deaf();
      if (this._api.free) this._api.free();
      this._api = null;
      this._line = null;
      if (this._duel && this._duel.onFree === this._onFree) this._duel.onFree = null;
      this._duel = this._onFree = null;
      this._s = null;
      this._v = null;
      this._seen = null;
      this._sent = null;
      this._noted = false;
      this._hush = false;
      this._freed = null;
      if (this._dim) this._dim.free();
      this._dim = null;
      act.drop(this);
      this._told = null;
      if (this._live) this.setData({ act: {}, d: {}, kept: false, run: null, still: null, notice: null, under: false, over: '' });
    },

    /* ---------- 流程 ---------- */
    _go(event, held) {
      if (!held && this._s?.scene === 'story' && (event.name === 'pet.tap' || event.name === 'pet-open')) {
        const rain = typeof getCurrentPages === 'function' && getCurrentPages().pop()?._rain;
        if (rain) {
          const api = this._api;
          return rain.before('pet-in', 490, () => {
            if (this._api === api && !this._away && this._s?.scene === 'story') this._go(event, true);
          });
        }
      }
      const r = flow.next(this._s, event);
      this._s = r.state;
      this._v = r.view;
      this._paint();
      this._report();
      r.tell.forEach((m) => (m.type === 'pet-say' ? this._pet('say', [m.payload.text, { ms: 2800 }]) : this.triggerEvent('page', m)));
      if (r.ask && this._api) this._ask(r.ask);
    },
    _ask(ask) {
      const api = this._api;
      const unlock = ask.op === 'ask' && this._call('run-pet-mode', 'watchUnlock', [ask.args]);
      const job = wire.run(api, ask, SLOW);
      // 样子归 act 管，发几次、认不认键归 run-api 管，这里不让它再发
      if (ask.op !== 'state') act.run(this, ask.op, { mute: true, hold: /^(start|roll|reroll|nudge|accept)$/.test(ask.op), send: () => job.then((res) => ({ netFail: !res.ok && (res.why === 'slow' || res.why === 'net') })) });
      job.then((res) => {
        if (this._api !== api) return;
        this._go({ type: 'answer', id: ask.id, res });
        if (unlock && res.ok && this._s?.run === res.run) unlock(res.run);
      });
    },
    _paint() {
      const v = this._v;
      const { run, scene, step, last, back, reads, flight } = this._s;
      if (!this._s.notice && !flight) Object.keys(this.data.act || {}).forEach((k) => { if (this.data.act[k] === 'again') act.drop(this, k); }); // 那句提示没了，「再试一次」也收
      const d = {};
      v.parts.forEach((p) => { d[p.name] = dress(p, run, { ...this.data.page, look: this.data.look, pal: this.data.pal }); });
      if (d['run-pet-mode'] && talk.on()) d['run-pet-mode'].chat = true;
      GEO.forEach((name) => { if (d[name]) d[name].geo = this._geo || null; });
      const { pet: who, still, notice } = v;
      const kept = scene !== 'quiz' || !step ? this.data.kept : step === 'back' || !!this.selectComponent?.('#q-shell')?.data?.board;   // 同一局复用题壳里的画布，stop 时一起拆
      const under = !!this._hush && v.scene === 'quiz' && !!d['run-ball']; // 球一出来题先退下去，球一走题马上露出来
      if (d['run-feel']) Object.assign(d['run-feel'], { tint: this._tint(d['run-feel'].event), under: under || (v.scene === 'quiz' && (v.step === 'leave' || v.step === 'back')) });
      const over = !d['run-ball'] ? '' : v.scene !== 'quiz' || this._hush ? 'on' : 'bye';   // 从正文进来的那一场，宠物也要在压暗层上面
      const bookReady = !!(d['run-passport'] && typeof this.selectComponent === 'function' && this.selectComponent('#run-passport'));
      const now = { run, d, kept, under, over, gone: v.parts.some((p) => p.hidden), who, still, notice, back: !!back, bookReady, atop: v.over && (scene !== 'passport' || bookReady) };
      if (d['story-ending'] && this._thru) d['story-ending'].tap = this._thru;
      if (d['run-passport'] && this._hit) d['run-passport'].hit = this._hit;
      const after = () => { if (this._v === v) this._after(v); };
      if (Object.keys(now).some((k) => !same(this.data[k], now[k]))) this.setData(now, after);
      else {
        if (d['run-duel'] && reads !== this._reads) this.setData({ run }); // 重读完了，内容没变也让骰子知道，不用干等
        after();
      }
      const { leaf } = this.data;
      let next = leaf;
      if (!v.over || scene === 'passport' && !step) next = '';
      else if (scene === 'map' && !step && !leaf) next = this._push();
      else if (scene === 'passport' && last) {
        if (step === 'out') next = 'opacity:0;transition:opacity .3s';
        else if (!/scale\(1/.test(leaf)) next = this._push();
      }
      if (next !== leaf) this.setData({ leaf: next });
      this._reads = reads;
      this._ring(bookReady);
      this._watch();
      this._warm();
    },
    /* ---------- 骰子提前备好 ---------- */
    // 出发页开着、或者读到能掷的那一段就备；掷着停手；别的时候放掉
    _warm() {
      if (this._away || !this._live || this._stopped) return;
      if (!this._dice) this._dice = createReady({
        parts: duelParts,
        tick: (fn, ms) => { const id = setTimeout(fn, ms || 16); return () => clearTimeout(id); },
        look: () => this._where(),
        room: () => !this._v || this._v.canvas < 2,
        pen: (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height }),
        gl: () => wx.createOffscreenCanvas({ type: 'webgl', width: 1, height: 1 }),
        take,
        art: (s) => store.path(petArt(s.pet, 'idle', 'stage').url), // 已经下好的才先解开，没下好不在这里另下一份
      });
      const scene = this._v ? this._v.scene : 'boot';
      const { look, pal } = this.data;
      if (scene === 'boot' || scene === 'story') store.warm(this._v ? this._v.pet : this.data.pet, scene === 'boot' ? 'open' : 'story');
      if (['open', 'points', 'duel', 'ball'].includes(scene)) this._dice.pause();
      else if (scene === 'boot' || (scene === 'story' && this._s.run.canRoll)) {
        this._dice.want({ look, pal, pet: this._v ? this._v.pet : this.data.pet });
        if (scene === 'story') early(look, pal); // 掷骰那一屏的背景图先取好，进去就能换上
      }
      else this._dice.drop();
    },
    // 正文里那颗骰子离屏幕几屏、故事在不在滚。量不到就当在眼前、没在滚
    _cancelWhere() {
      if (this._whereJob) this._whereJob.receive = null;
      this._whereJob = null;
    },
    _where() {
      this._cancelWhere();
      const run = this._s && this._s.run;
      const page = run && getCurrentPages().pop();
      if (!page || !page.createSelectorQuery) return Promise.resolve({ gap: 0, moving: false });
      const h = (cachedWindowInfo() || {}).windowHeight || 844;
      return new Promise((resolve) => {
        const q = page.createSelectorQuery();
        q.select('.chfull__scroll').scrollOffset();
        q.select(`.chfull__scroll >>> .sd__die${run.canRoll === 'end' ? '--end' : ''}`).boundingClientRect();
        const job = this._whereJob = {};
        job.receive = (r) => {
          this._cancelWhere();
          const [at, box] = r || [];
          const top = at ? at.scrollTop : 0;
          const moving = this._top !== undefined && top !== this._top;
          this._top = top;
          resolve({ gap: box ? Math.max(0, box.top - h, -box.bottom) / h : 0, moving });
        };
        q.exec(relay(job));
      });
    },
    // 圆形句号：心和星跟着题的字色，翻没翻色都是，网页 feel.js:36 也是。一件事从头到尾用一个颜色
    _tint(event) {
      if (event && event.id !== this._inkOf) {
        const shell = this.selectComponent('#q-shell');
        this._inkOf = event.id;
        this._ink = shell && shell.data.kind === 'choice-dot' ? shell.data.ink || skin(this.data.look, this.data.pal).ink : '';
      }
      return this._ink || '';
    },
    // 题壳收好、开始读回复时不另外说，看它自己的 st.read
    _watch() {
      const on = () => this._s && this._live && !this._away && this._s.scene === 'quiz' && !this._s.read && !this._s.step;
      if (this._eye || !on()) return;
      this._eye = canvasClock(null);
      this._eye.wait(48).then((ok) => {
        if (!ok) return;
        this._shut();
        if (!on()) return;
        const shell = this.selectComponent('#q-shell');
        if (shell && shell.data.st && shell.data.st.read) {
          const q = shell._m ? shell._m.view() : {};
          this._go({ type: 'seen', what: 'read', clean: q.kind !== 'story' && !!(q.receipt && q.receipt.all) && !q.wrongs });
        } else this._watch();
      });
    },
    _shut() { if (this._eye) this._eye.free(); this._eye = null; },
    _after(v) {
      const duel = this.data.d['run-duel'] && this.selectComponent('#run-duel');
      if (duel && duel !== this._duel) { this._duel = duel; this._onFree = duel.onFree = () => { if (this._duel === duel) this.onAct({ detail: { type: 'die-canvas-freed', payload: { all: true } } }); }; }   // 骰子的画布还了，路线图、护照才动手
      if (v.fails !== this._fails) {
        this._fails = v.fails;
        v.parts.forEach((p) => { if (HANDS.includes(p.name)) this._call(p.name, 'fail', [v.why]); });
      }
      const geo = v.parts.some((p) => p.name === 'run-duel') ? this._call('run-duel', 'geo') : v.parts.some((p) => p.name === 'run-ball') ? { pet: this._pet('box') } : null;
      if (geo !== undefined && !same(geo, this._geo)) { this._geo = geo; this._paint(); }
    },
    _report() {
      const { seen } = this._s, v = this._v;
      if (seen !== this._seen) {
        if (v.scene === 'read' && seen && this._seen && this._seen.sessionId !== seen.sessionId) this._sent = null;
        this._seen = seen; this.triggerEvent('run', { run: seen });
      }
      const { scene, step, kind, focus, canvas, pet, tale, mute } = v;
      const now = { scene, step, kind, focus, canvas, pet, ...(tale ? { tale } : null), ...(mute ? { mute: true } : null) };
      if (!same(now, this._sent)) { this._sent = now; this.triggerEvent('view', now); }
      const on = !!v.notice; // 自己的提示条在不在：故事页同一处的路线提示要让
      if (on !== !!this._noted) { this._noted = on; this.triggerEvent('page', { type: 'note', payload: { on } }); }
    },

    /* ---------- 钟 ---------- */
    _ring(bookReadyArg) {
      if (this._away) return;
      const want = this._v.timers.concat(this._v.parts.filter((p) => !p.data.wait).filter((p) => !p.data.warm).map(({ name }) => ({ key: `mount:${this._s.visit}:${name}`, ms: name === 'run-passport' ? BOOK : name === 'run-map' ? MAP : MOUNT, part: name })));
      const ready = typeof bookReadyArg === 'boolean' ? bookReadyArg : this.data.bookReady;
      const bookData = this.data.d && this.data.d['run-passport'];
      if (this._s && this._s.scene === 'passport' && bookData && !bookData.wait && !ready) {
        if (!this._bookPoll) this._bookPoll = setInterval(() => {
          if (!this._s || this._s.scene !== 'passport' || !this._live || this._away) { clearInterval(this._bookPoll); this._bookPoll = 0; return; }
          if (typeof this.selectComponent === 'function' && this.selectComponent('#run-passport')) {
            clearInterval(this._bookPoll); this._bookPoll = 0;
            this._paint();
          }
        }, 300);
      } else if (this._bookPoll) { clearInterval(this._bookPoll); this._bookPoll = 0; }
      const keys = want.map((t) => t.key);
      Object.keys(this._bells).forEach((k) => { if (!keys.includes(k)) this._mute(k); });
      want.forEach(({ key, ms, part, do: action }) => {
        if (this._bells[key]) return;
        const fire = () => {
          if (!this._s) return;
          if (!part || action) this._go({ type: 'tick', key });
          else if (!this.selectComponent(idOf(part))) { if (part === 'run-map') console.warn('[run-map] 跳过：分包没下完'); this._go({ type: 'broken', part }); }
        };
        if (action === 'leave' && this._s.back && this.data.reduced) ms = 200;
        if (this._s.run && this._s.run.phase === 'DONE') {
          const timer = setTimeout(fire, ms);
          this._bells[key] = { free: () => clearTimeout(timer) };
        } else {
          const clock = this._bells[key] = canvasClock(null);
          clock.wait(ms).then((ok) => { if (ok) fire(); });
        }
      });
    },
    _mute(k) { this._bells[k].free(); delete this._bells[k]; },
    _quiet() { if (this._bookPoll) { clearInterval(this._bookPoll); this._bookPoll = 0; } this._shut(); Object.keys(this._bells || {}).forEach((k) => this._mute(k)); },

    /* ---------- 出错和断网 ---------- */
    _listen() {
      const error = this._err = (e) => {
        if (this._err !== error) return;
        const m = /(?:playrun\/components|subpackagePass)\/([\w-]+)\//.exec(String((e && (e.stack || e.message)) || e));
        const part = m && this._v && this._v.parts.find((p) => p.name === m[1]);
        if (part) this._go({ type: 'broken', part: part.name });
      };
      const network = this._net = (r) => {
        if (this._net !== network) return;
        clearTimeout(this._netT);
        if (!r.isConnected || !this._s) return;
        this._go({ type: 'online' });
        this._netT = setTimeout(() => { if (this._net === network && this._cut()) this._go({ type: 'online' }); }, 700); // 刚连上那一下常常还不通
      };
      wx.onError(this._err);
      wx.onNetworkStatusChange(this._net);
    },
    _cut() { const n = this._s && this._s.notice; return !!n && (n.why === 'net' || n.why === 'slow'); },
    _deaf() {
      clearTimeout(this._netT);
      wx.offError(this._err);
      wx.offNetworkStatusChange(this._net);
      this._netT = this._net = this._err = null;
    },
    // 子组件的方法出错也算它坏了，不拖垮整局
    _call(part, name, args) {
      const c = this.selectComponent(idOf(part));
      if (!c || typeof c[name] !== 'function') return undefined;
      try {
        return c[name](...(args || []));
      } catch (e) {
        this._go({ type: 'broken', part });
        return undefined;
      }
    },
    _pet(name, args) { return this._call('run-pet', name, args); },

    /* ---------- 子组件 ---------- */
    // 最后一颗停住：接下去一定是结局。让故事页先把走过的站拼好（_diceBook 平时要等骰子收了才拼），路线图从这时起备，护照的分包也从这时起下
    _stop() {
      this._go({ type: 'seen', what: 'stop' });
      const page = this._v.parts.some((p) => p.name === 'run-map') && getCurrentPages().pop();
      if (page && page._diceBook) page._diceBook();
      if (page && page._diceEndAsk) page._diceEndAsk().catch(() => {});   // 结局那一章也从这时起取，收场时不用等
    },
    // 手指最后一次按下：护照拿它认连着点的
    onHit() { this._hit = Date.now(); },
    // 点了收下、下一屏还没好：结局那一屏留着，慢慢往里推
    _push() { return this.data.reduced ? '' : 'transform:scale(1.08);transition:transform 8s var(--cy-ease-push-in)'; },
    onShut() { this.triggerEvent('shut'); },
    onAct(e) {
      if (!this._s) return;
      const { type, payload } = e.detail;
      if (type === 'map') {
        const { step, x, y } = payload;
        if (step === 'up') { const w = cachedWindowInfo() || {}; this.setData({ leaf: this.data.reduced ? 'opacity:0' : `transform:translate(${Math.round(x - w.windowWidth / 2)}px,${Math.round(y - w.windowHeight / 2)}px) scale(.002);opacity:0` }); }
        else if (step === 'fail' || step === 'wait' && !this.data.leaf) this.setData({ leaf: this._push() });
      }
      if (type === 'die-canvas-freed' && this._away) { if (!this._freed || this._freed.all) this._freed = payload || {}; return; }   // 切在后台才还掉的：原样记住，回来再说，不在没人看的时候写。两种都来过，按不带 all 的算
      if (type === 'pet.chat') this._chat(payload); // 只是说话，不进流程，也不动这一局
      else {
        const { flight, queue } = this._s;
        this._go({ type: 'act', name: type, payload });
        // 一模一样的还在路上，流程没收：震一下、晃一下
        if (flight && flight.op === type && this._s && this._s.flight === flight && this._s.queue.length === queue.length) act.run(this, flight.op, {});
      }
    },
    _chat(q) {
      const api = this._api;
      talk.chat(this._line, q).then((res) => { if (this._api === api && this.data.d['run-pet-mode']) this._call('run-pet-mode', 'heard', [q.id, res]); });
    },
    onDone(e) { if (this._s) this._go({ type: 'done', part: e.currentTarget.dataset.part, detail: e.detail }); },
    onFeel(e) {
      if (this._s && this._s.scene === 'duel' && this._s.kind === 'end' && /^(slam|crit)$/.test(e.detail.name)) this._stop();
      if (!e.detail.quiet) haptic.play(e.detail.name, e.detail.step);
      if (e.currentTarget.dataset.part === 'q-shell') quizSound.hear(e.detail);
      // 题里的东西真的坏掉了：掉心、抖、红边都从这一下开始
      if (this._s && e.detail.name === 'wrong' && e.currentTarget.dataset.part === 'q-shell') this._go({ type: 'seen', what: 'wrong' });
    },
    // run-feel 碰不到题，让字由这里做。题里答错不晃；平时抖的是故事那一页
    onStage(e) {
      const { type, ms } = e.detail;
      const quiz = this._s && this._s.scene === 'quiz';
      if (type === 'shake') { if (!quiz) this.triggerEvent('page', { type: 'shake', payload: {} }); }
      else if (type === 'dim' && quiz) { if (!this._dim) this._dim = createDim(); this._dim.run(this.selectComponent('#q-shell'), ms); }
    },
    onOverflow(e) { this.triggerEvent('page', { type: 'overflow', payload: e.detail }); },
    onPress(e) {
      if (!this._s) return;
      const { flight } = this._s;
      if (flight && e.currentTarget.dataset.on === 'still') { act.run(this, flight.op, {}); return; } // 一次只办一件
      haptic.play('press');
      this._go({ type: 'press', on: e.currentTarget.dataset.on, do: e.currentTarget.dataset.do });
    },
    // 盖在上面的组件要骰子或宠物做事：掷骰时交给 run-duel，恢复球时交给角落里的宠物，退字交给故事页
    onCue(e) {
      const { who, do: what, args } = e.detail;
      if (who === 'page') {
        if (what === 'quiet') { this._hush = args[0]; if (this._s && this._s.scene === 'quiz') { this._doze(args[0]); this._paint(); } }
        this.triggerEvent('page', { type: what, payload: { on: args[0] } });
      }
      else if (this.data.d['run-duel']) { this._call('run-duel', 'cue', [who, what, args]); this._after(this._v); } else if (who === 'pet') this._pet(what, args);
    },
    // 球盖着的时候题别数那五秒，不然一露出来就自己示范；露出来从头数
    _doze(on) {
      const shell = this.selectComponent('#q-shell');
      const nudge = shell && shell._nudge;
      if (nudge && on) nudge.pause(); else if (nudge) { nudge.resume(); nudge.touch(); }
    },
    noop() {},
  },
});
