// 编辑页试玩里的题:用玩家那一套 q-shell,只管把它请出来、收干净、请不出来就让外面退回现有试玩画面。
// 主线(pages/publish/temp)和支线(run-try)都用这一个。不发网络请求。
//   show kit look pal pet reduced   原样给 q-shell;kit 是现有玩法的 kit,判完由外面更新
//   stem     站点题干;题里没写题目时 q-shell 拿它当标题,和玩家那边一样
//   hints    [文字] 刚填的提示,点一次「提示」多给一条
//   answer   {config, no} 连线、分类、排序、选字才给:做一步判一步,config 是刚填的那一段,no 是答错的话
//   run stop 支线用:一局的状态从外面来(逐项判也在外面),stop 给 0
// 事件 kitaction {type, action, detail}:和现有 cy-playkit 一样,逐项判头一次错多发一个 action:'miss'(一道题错几步只算一次);act {type, payload}:run 给了以后原样转出 check / side;
//      feel {name};done;close;fall {why}:'kind' 不是这七种 | 'pack' 分包没下到 | 'canvas' 画布起不来
const steps = require('./steps.js');

const WAIT = { pack: 4000, canvas: 1500, back: 1500, shell: 1500, fly: 700 };   // 最多等多久;fly = 外壳飞回去 0.62 秒
const STOP = 1;                                                     // 主线试玩只有这一站,站号只用来取判题进度

Component({
  properties: {
    show: { type: Boolean, value: false },
    kit: { type: null, value: null },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    pet: { type: String, value: 'peng' },
    reduced: { type: Boolean, value: false },
    hints: { type: null, value: [] },   // 不写 Array:外面从对象里点着取,真机上会丢成空
    stem: { type: String, value: '' },
    answer: { type: null, value: null },
    run: { type: null, value: null },
    stop: { type: Number, value: STOP },
  },
  data: { top: 56, ink: '#ffffff', probe: false, on: false, open: false, back: false, paint: '', game: null, pack: null },
  observers: {
    show() { this._sync(); },
    'kit, look': function () { this._sync(); },
    'pal, run, hints': function () { this._feed(); },
  },
  lifetimes: {
    attached() { this._live = true; const w = wx.getWindowInfo ? wx.getWindowInfo() : {}; this.setData({ top: (w.statusBarHeight || 44) + 12 }); this._sync(); },
    detached() { this._live = false; this._clear(); },
  },
  methods: {
    _later(ms, fn) { const id = setTimeout(fn, ms); (this._timers = this._timers || []).push(id); return id; },
    /** 收干净:作废还没回来的那一次,停表。画布跟着 q-shell 一起拆 */
    _clear() { this._turn = (this._turn || 0) + 1; (this._timers || []).forEach(clearTimeout); this._timers = []; this._gone = false; },
    _sync() {
      if (!this._live) return;
      const { show, kit, look } = this.data;
      if (!show || !kit) { if (this._key) { this._key = ''; this._clear(); this.setData({ probe: false, on: false, open: false, back: false, pack: null, game: null }); } return; }
      const key = this._contract ? look + '|' + this._contract.kindOf(kit, look) : look + '|' + kit.type;
      // 剧情走到头,kit 就不再是一道题了,外壳还要把最后那段念完
      if (this._key && (key === this._key || (kit.type === 'branch' && kit.ended))) { this._feed(); return; }
      this._clear();
      this._key = key;
      this._judge = null; this._missed = false; this._seen = 0;
      if (this.data.on || this.data.probe) this.setData({ probe: false, on: false, open: false }, () => this._begin(this._turn));   // 换题型:旧画布先拆掉,再请新的
      else this._begin(this._turn);
    },
    _begin(turn) {
      const mine = () => this._live && turn === this._turn, fall = (why) => { if (mine()) this._fall(why); };
      if (!this._live || turn !== this._turn) return;
      this._later(WAIT.pack, () => { if (!this._contract) fall('pack'); });
      this._load().then((contract) => {
        if (!mine()) return;
        const { kit, look, pal } = this.data, kind = contract.kindOf(kit, look);
        if (!kind) { fall('kind'); return; }
        this._key = look + '|' + kind;
        const s = this._skins.skin(look, pal);
        this.setData({ probe: true, paint: 'background:' + s.bg, ink: s.ink }, () => Promise.all([this._probe(), this._bake(look, pal)]).then(([ok, back]) => {   // 背景那块画布烘完就放掉,题面再上来
          if (!mine()) return;
          if (!ok) { fall('canvas'); return; }
          const { pack, game } = this._pack();
          this.setData({ probe: false, on: true, open: true, back, pack, game }, () => this._later(WAIT.shell, () => {
            const q = this.selectComponent('.qt__q');
            if (!q || !q.data || !q.data.on) fall('pack');   // 占位的 view 还没换成真的
          }));
        }));
      }).catch(() => fall('pack'));
    },
    /** 玩家的题在 pages/playrun 分包。下到了才往下走 */
    _load() {
      if (this._contract) return Promise.resolve(this._contract);
      if (typeof require.async !== 'function') return Promise.reject(new Error('no async'));
      return Promise.all([require.async('../../../playrun/components/q-shell/contract.js'), require.async('../../../playrun/skins/index.js')])
        .then((m) => { this._skins = m[1]; this._contract = m[0]; return m[0]; });
    },
    /** 垫在底下的背景(玩家后备页那一层)先烘好。太久或没烘成就只留底色 */
    _bake(look, pal) {
      return new Promise((resolve) => {
        this._later(WAIT.back, () => resolve(false));
        require.async('../../../playrun/components/run-ground/backdrop/bake.js').then((m) => m.backdrop(look, pal)).then((r) => resolve(!!r), () => resolve(false));
      });
    },
    /** 画布能不能用:先放一块 1×1 的试一下,拿得到再上真的 */
    _probe() {
      return new Promise((resolve) => {
        this._later(WAIT.canvas, () => resolve(false));
        this.createSelectorQuery().select('.qt__probe').fields({ node: true }).exec((r) => {
          const c = r && r[0] && r[0].node;
          let ok = false;
          try { ok = !!(c && c.getContext('2d')); } catch (e) { ok = false; }
          if (c) { c.width = 1; c.height = 1; }
          resolve(ok);
        });
      });
    },
    _fall(why) {
      this._clear();
      this.setData({ probe: false, on: false, open: false, back: false, pack: null, game: null });
      this.triggerEvent('fall', { why });
    },

    /* ---------- 给外壳的东西 ---------- */
    _pack() {
      const d = this.data, j = this._judge, no = d.answer && d.answer.no, slip = j && j.result === 'wrong' && no ? { feedback: no, wrongFeedback: no } : null, hints = (d.hints || []).filter(Boolean), seen = Math.min(this._seen || 0, hints.length);
      return {
        pack: { kit: slip ? Object.assign({}, d.kit, slip) : d.kit, stop: d.stop, stem: d.stem, hintOn: seen < hints.length, hints: hints.slice(0, seen) },
        game: d.run || (d.answer ? this._local() : null),
      };
    },
    /** 做一个只有这道题的局,判到哪了记在里面 */
    _local() {
      const j = this._judge, c = this.data.answer.config || {}, word = j && j.result === 'solved' && String(c.word || '').trim();
      return { enabled: true, judges: j ? { [STOP]: j } : {}, words: word ? [{ stop: STOP, text: word }] : [] };
    },
    _feed() { if (!this._live || !this.data.on) return; const { pack, game } = this._pack(); this.setData({ pack, game }); },

    /* ---------- 外壳发出来的 ---------- */
    onAct(e) {
      const { type, payload } = e.detail;
      if (type === 'close') { this.onBack(); return; }
      if (type === 'hint') { this._seen = (this._seen || 0) + 1; this._feed(); return; }
      if (this.data.run) { this.triggerEvent('act', e.detail); return; }
      if (type === 'check') { this._check(payload.payload); return; }
      if (type === 'kitaction') this.triggerEvent('kitaction', payload);
    },
    _check(payload) {
      const kind = this._contract.kindOf(this.data.kit, this.data.look);
      try { this._judge = steps.check({ kind, config: this.data.answer.config }, this._judge, STOP, payload); } catch (err) { if (!err.code) throw err; return; }
      this._feed();
      if (this._judge.result === 'wrong' && !this._missed) { this._missed = true; this.triggerEvent('kitaction', { type: this.data.kit.type, action: 'miss', detail: {} }); }
    },
    onBack() { this.setData({ open: false }); this.triggerEvent('close'); },   // open 一收,背景里飘的先停,再让外面拆
    onFeel(e) { this.triggerEvent('feel', e.detail); },
    onDone(e) {
      if (this._gone) return;
      this._gone = true;
      const turn = this._turn, detail = e.detail;
      this.setData({ open: false });
      this._later(this.data.reduced ? 0 : WAIT.fly, () => { this._gone = false; if (turn === this._turn) this.triggerEvent('done', detail); });
    },
  },
});
