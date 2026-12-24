// 试玩的真画面:玩家那套总控 run-stage(开局、分点、掷骰、恢复球、结局、纪念卡)接上 fake.js 当服务器,
// 做题时总控先收掉、换 q-try 上来,做完再请回来,所以同时最多两块画布。画面之间的故事用玩家的 story-die、story-side。
// 分包没下到、画布起不来、组件没换上:_fall,退回 index.wxml 里占位的那一套,从同一步接着做。
// index.js 用 behaviors 混进去。一局在 this._g,最新的状态在 this._run。
const fake = require('./fake.js');
const stage = require('./stage.js');
const { readReducedMotion } = require('../../../../utils/motion-preference.js');

const WAIT = { pack: 4000, canvas: 1500, back: 1500, mount: 1500 }; // 最多等多久
// 总控里宠物那两件还是替身、宠物模式也不在试玩里:都不出。角落的宠物由这里自己放
const START = { broken: { 'run-pet': true, 'run-pet-mode': true } };

module.exports = Behavior({
  methods: {
    /** 打开真画面,照 this._g 现在的状态接着演。已经开着的先拆干净再上新的 */
    _live() {
      const w = wx.getWindowInfo ? wx.getWindowInfo() : {};
      this._quiet();
      const turn = this._turn;
      this.setData({
        probe: false, staged: false, quiz: false, tale: null, pets: false, back: false, air: true, live: true, lk: String(this.data.look || 'stardust').toLowerCase(), pl: String(this.data.pal || 'default').toLowerCase(),
        top: (w.statusBarHeight || 44) + 12, reduced: readReducedMotion(undefined, { fresh: true }),
      }, () => this._enter(turn));
    },
    /** 收干净:没回来的作废,表停掉,画布跟着组件一起拆 */
    _dark() {
      this._quiet();
      if (!this.data.live) return;
      this.setData({ air: false }); // 背景里飘的先停,再拆
      this.setData({ probe: false, staged: false, quiz: false, tale: null, pets: false, back: false, live: false });
    },
    _quiet() {
      this._turn = (this._turn || 0) + 1;
      (this._timers || []).forEach(clearTimeout);
      this._timers = [];
      this._scene = null;
    },
    _later(ms, fn) { const turn = this._turn; this._timers.push(setTimeout(() => { if (turn === this._turn) fn(); }, ms)); },
    _fall() {
      this._flat = true;
      this._dark();
      this.setData({ flat: true });
      this._run = fake.state(this._g);
      this._play = Object.assign(stage.blankPlay(), { round: (this._g.judge && this._g.judge.round) || 0 });
      this._show(this._run);
    },

    _enter(turn) {
      const mine = () => turn === this._turn && this.data.live;
      if (!mine()) return;
      let here = !!this._kit;
      this._later(WAIT.pack, () => { if (!here) this._fall(); });
      this._load().then(kit => {
        if (!mine()) return;
        here = true;
        const s = kit.skins.skin(this.data.lk, this.data.pl);
        // story-side 的字色从故事页的 --lk-* 拿,这里没有故事页,自己给
        const lk = ';--lk-ink:' + s.ink + ';--lk-ink-rgb:' + kit.skins.rgb(s.ink).join() + ';--lk-a:' + s.acc + ';--lk-a-rgb:' + kit.skins.rgb(s.acc).join();
        this.setData({ probe: true, paint: kit.skins.skinVars(this.data.lk, this.data.pl) + lk + ';background:' + s.bg + ';color:' + s.ink }, () => Promise.all([this._probe(), this._bake()]).then(([ok, back]) => { // 背景那块画布烘完就放掉,总控再上来
          if (!mine()) return;
          if (!ok) { this._fall(); return; }
          this.setData({ probe: false, back }, () => { if (mine()) this._mount(); });
        }));
        kit.fonts.loadFonts(this.data.lk).then(list => { if (mine() && list.indexOf('CyMaShan') >= 0) this.setData({ font: 'CyMaShan' }); });
      }).catch(() => { if (mine()) this._fall(); });
    },
    /** 玩家那套在 pages/playrun 分包。下到了才往下走 */
    _load() {
      if (this._kit) return Promise.resolve(this._kit);
      if (typeof require.async !== 'function') return Promise.reject(new Error('no async'));
      return Promise.all([
        require.async('../../../playrun/skins/index.js'), require.async('../../../playrun/core/fonts.js'), require.async('../../../playrun/core/haptic.js'),
        require.async('../../../playrun/components/story-die/model.js'), require.async('../../../playrun/components/q-shell/contract.js'),
      ]).then(m => (this._kit = { skins: m[0], fonts: m[1], haptic: m[2], die: m[3], contract: m[4] }));
    },
    /** 垫在底下的背景(玩家后备页那一层)先烘好。太久或没烘成就只留底色 */
    _bake() {
      return new Promise(resolve => {
        this._later(WAIT.back, () => resolve(false));
        require.async('../../../playrun/components/run-ground/backdrop/bake.js').then(m => m.backdrop(this.data.lk, this.data.pl)).then(r => resolve(!!r), () => resolve(false));
      });
    },
    /** 先放一块 1×1 的试试画布,拿得到再上真的 */
    _probe() {
      return new Promise(resolve => {
        this._later(WAIT.canvas, () => resolve(false));
        this.createSelectorQuery().select('.rt-probe').fields({ node: true }).exec(r => {
          const c = r && r[0] && r[0].node;
          let ok = false;
          try { ok = !!(c && c.getContext('2d')); } catch (e) { ok = false; }
          if (c) { c.width = 1; c.height = 1; }
          resolve(ok);
        });
      });
    },

    /* ---------- 总控 ---------- */
    _mount() {
      this._scene = null;
      this._rolling = false;
      this.setData({ staged: true, stagePage: { card: { actions: [{ type: 'again', text: '再来一次' }] }, ending: { take: '收下' } } }, () => this._start(0));
    },
    _start(waited) {
      if (!this.data.staged) return;
      const c = this._stage();
      if (c && typeof c.start === 'function') { c.start({ send: (url, method, data) => this._send(url, data), topicId: 'try', state: START }); return; }
      if (waited >= WAIT.mount) { this._fall(); return; } // 还是占位的 view
      this._later(100, () => this._start(waited + 100));
    },
    _stage() { return this.selectComponent('.rt-stage'); },
    _tell(name, payload) { const c = this._stage(); if (c && c.tell) c.tell(name, payload); },
    /** 总控的请求都到这里:地址最后一段就是合同的接口名 */
    _send(url, data) {
      const p = Object.assign({}, data), type = String(url).split('/').pop();
      try {
        if (typeof p.payload === 'string') p.payload = JSON.parse(p.payload);
        return Promise.resolve({ code: 200, data: type === 'state' ? fake.state(this._g) : this._serve(type, p) });
      } catch (e) {
        if (!e.code) throw e;
        return Promise.resolve({ code: 409, errorCode: e.code });
      }
    },
    onStageRun(e) { this._run = e.detail.run; this._tale(); },
    onStageView(e) { this._scene = e.detail; this._tale(); },
    onStagePage(e) {
      const { type, payload } = e.detail;
      if (type === 'again') this.onAgain();
      else if (type === 'leave') this.onBack();
      else if (type === 'overflow') { this._over = payload.text; this._tale(); }
      else if (type === 'die-idle') this._tale();
    },

    /* ---------- 一段画面和下一段之间的故事 ---------- */
    _tale() {
      const v = this._scene, run = this._run;
      if (!v || !run || !this.data.staged) return;
      const on = v.scene === 'story' || v.scene === 'read';
      if (on) this._rolling = false;
      this.setData({
        pets: v.scene === 'story' || (v.scene === 'ball' && !this._rolling),
        tale: on ? stage.tale(run, v, { fromRun: this._kit.die.fromRun, name: ((this.data.endings || []).find(x => x.code === this._end) || {}).name, over: this._over }) : null,
        into: on && run.canRoll === 'end' ? 'rt-end' : '',
      });
    },
    /** 正文里那颗骰子点了 */
    onDieAct(e) {
      const { type, payload } = e.detail, pet = type === 'mid-seen' && this.selectComponent('.rt-pet');
      if (type === 'open-roll') { // 掷骰自己要两块画布:角落的宠物先收
        this._rolling = true;
        this.setData({ pets: false }, () => this._tell('open-roll', payload));
      }
      if (pet && pet.say) pet.say(this._run.say.mid, { ms: 2600 });
    },
    onSideAct(e) { if (e.detail.type === 'open-question') this._ask(); },
    onLower() { const c = this.selectComponent('.rt-tale__end'); if (c && c.arrive) c.arrive(); },
    onGo() {
      const act = (this.data.tale || {}).act;
      if (act === 'walk') { this._walk(); this._tell('stopped'); }
      else if (act) this._tell(act);
    },
    onFeel(e) { if (this._kit) this._kit.haptic.play(e.detail.name); },

    /* ---------- 支线的题 ---------- */
    _ask() {
      if (this.data.quiz || !this.data.staged) return;
      this._quiet();
      const turn = this._turn;
      this.setData({ probe: false, staged: false, tale: null, pets: false }, () => { // 总控先拆,题再上
        if (turn !== this._turn) return;
        this._run = fake.state(this._g);
        this.setData({ quiz: true, qrun: this._run, qkit: this._kit.contract.sideKit(this._run), hints: this._g.q.hints || [] });
      });
    },
    onQuizAct(e) {
      const { type, payload } = e.detail, was = this._run;
      if (!this.data.quiz || (type !== 'check' && type !== 'side')) return;
      try {
        this._run = type === 'check' ? this._serve('check', { stop: 0, seq: (was.judges[0] || { seq: 0 }).seq, payload: payload.payload }) : this._serve('side', { seq: was.side.tries, payload });
      } catch (err) { if (!err.code) throw err; this._run = fake.state(this._g); }
      this.setData({ qrun: this._run, qkit: this._kit.contract.sideKit(this._run) });
    },
    /** 做完了、关掉了:题先拆,总控再回来。心掉光的这时才进恢复球,和玩家那边一样 */
    onQuizEnd() {
      if (!this.data.quiz) return;
      this._quiet();
      const turn = this._turn;
      this.setData({ quiz: false, qkit: null, qrun: null }, () => { if (turn === this._turn && this.data.live) this._mount(); });
    },
    onQuizFall() { if (this.data.quiz) this._fall(); },
  },
});
