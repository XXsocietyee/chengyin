// 支线的题 + 当场试玩(发布者填掷骰的表里的一块,放在 run-rules 的 slot="question")。不发网络请求。
//   value    支线的题 {kind, kit, config},或 null
//   rules    整份掷骰配置(合同 contract/dice-run 第 6 节),试玩照它走;它里面的 side.question 不看,以 value 为准
//   look pal pet  试玩的主题、配色、宠物
//   pics     [{url, alt}] 故事里已有的图,选图题从里面挑(原型也是从章节图里挑)
//   endings  [{code, name}] 这条主题的结局,试玩结尾时选看哪一个
//   readonly 只看,试玩照样能点
// 真画面在 live.js:总控 run-stage 和题 q-try 都接 fake.js;上不来就退回这里占位的那一套(flat)。
// 事件 change {value, issues}:即改即发,issues = 还有几处没填好;close:试玩关了。sheetchange {open} 同 run-rules。
const form = require('./form.js');
const fake = require('./fake.js');
const stage = require('./stage.js');
const live = require('./live.js');

const STEPS = [{ key: 'start', name: '从头' }, { key: 'mid', name: '路上' }, { key: 'side', name: '支线' }, { key: 'zero', name: '归零' }, { key: 'end', name: '结尾' }];
const d20 = () => 1 + Math.floor(Math.random() * 20);
const DICE = [{ key: '', name: '随机' }, { key: 'ok', name: '掷过' }, { key: 'no', name: '没掷过' }];

Component({
  behaviors: [live],
  options: { styleIsolation: 'apply-shared' },
  properties: {
    value: { type: Object, value: null },
    rules: { type: Object, value: null },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    pet: { type: String, value: 'peng' },
    pics: { type: Array, value: [] },
    endings: { type: Array, value: [] },
    readonly: { type: Boolean, value: false },
  },
  data: {
    v: { kinds: [], kind: '', title: null, groups: [], pics: [], cand: null, foot: [], issues: 0, more: '' }, grow: false,
    open: false, kit: null, s: null, steps: [], dice: DICE, step: 'start', want: '', ends: [],
    live: false, flat: false, paint: '', lk: 'stardust', pl: 'default', top: 56, reduced: false, font: '', into: '',
    probe: false, back: false, air: false, staged: false, stagePage: null, tale: null, pets: false, quiz: false, qkit: null, qrun: null, hints: [],
  },
  observers: {
    value(value) {
      const text = value ? JSON.stringify(value) : '';
      if (this._sent === text) return;
      this._sent = text;
      this._q = form.read(value);
      Object.keys(this._typing || {}).forEach(k => { if (this._q) form.setText(this._q, k, this._typing[k]); }); // 正在打的字不被外面的更新冲掉
      this._paint();
    },
    pics() { this._paint(); },
  },
  lifetimes: { attached() { this._paint(); this.setData({ grow: true }); }, detached() { this._quiet(); } },
  pageLifetimes: { hide() { this._commit(); } },
  methods: {
    _paint() {
      const v = form.view(this._q || null, { pics: this.data.pics, fold: this._fold, tried: this._tried });
      this.setData({ v: Object.assign({ more: '' }, v) });
    },
    _edit(fn) {
      if (this.data.readonly) return;
      const q = this._q ? JSON.parse(JSON.stringify(this._q)) : null;
      this._q = fn(q) || null;
      this._sent = this._q ? JSON.stringify(this._q) : '';
      this._paint();
      this.triggerEvent('change', { value: this._q ? JSON.parse(this._sent) : null, issues: this.data.v.issues });
    },
    // 打字时只记着,离开这一栏再写回
    _commit() {
      const typed = this._typing;
      this._typing = null;
      if (typed && this._q) this._edit(q => Object.keys(typed).reduce((x, k) => form.setText(x, k, typed[k]), q));
    },
    onText(e) { if (!this.data.readonly) (this._typing = this._typing || {})[e.currentTarget.dataset.key] = e.detail.value; },
    onBlur() { this._commit(); },
    // 换题型:填过的那一种留着,换回来还在(原型也这样)
    onKind(e) {
      this._commit();
      const kind = e.currentTarget.dataset.kind, now = this._q ? this._q.kind : '';
      if (kind === now) return;
      this._edit(q => {
        this._kept = this._kept || {};
        if (q) this._kept[now] = q;
        this._fold = '';
        this._tried = false;
        return kind ? this._kept[kind] || form.create(kind, this.data.pics) : null;
      });
    },
    onAdd(e) { const d = e.currentTarget.dataset; this._commit(); this._edit(q => form.add(q, d.k, Number(d.i))); },
    onRemove(e) { const d = e.currentTarget.dataset; this._commit(); this._edit(q => form.remove(q, d.k, Number(d.i), Number(d.j))); },
    onMark(e) { const i = Number(e.currentTarget.dataset.i); this._commit(); this._edit(q => form.mark(q, i)); },
    onUp(e) { const i = Number(e.currentTarget.dataset.i); this._commit(); this._edit(q => form.up(q, i)); },
    onFold(e) { const key = e.currentTarget.dataset.key; this._commit(); this._fold = this._fold === key ? '' : key; this._paint(); },
    onPick(e) { const d = e.currentTarget.dataset; this._fold = ''; this._edit(q => form.pick(q, d.key, d.id)); },
    onPic(e) { const i = Number(e.currentTarget.dataset.i), pic = this.data.v.pics[i]; this._commit(); this._edit(q => form.tapPic(q, (this.data.pics || []).find(p => p.url === pic.url) || pic, i)); },

    /* ---------- 试玩 ---------- */
    onTry(e) {
      this._commit();
      const step = e.currentTarget.dataset.step;
      if (step !== 'end' && this._q && this.data.v.issues) { this._tried = true; this._paint(); return; } // 没填完:标出来是哪一栏
      this._flat = false; // 上次没起来的,这次再试一遍
      this._begin(step, true);
      this.triggerEvent('sheetchange', { open: true });
    },
    _begin(step, fresh) {
      const ready = this._q && !Object.keys(form.check(this._q)).length ? form.playable(this._q) : null, ends = this.data.endings || [];
      if (fresh || this._end == null) this._end = (ends[0] || {}).code;
      this._zero = step === 'zero' && this.data.step === 'zero' && !fresh && this._zero === 'hp' ? 'sta' : 'hp'; // 再点一次「归零」换成没体力了
      this._die = null;
      this._over = '';
      const g = this._g = fake.create({ rules: this.data.rules, question: ready, pet: this.data.pet, endingId: this._end, die: () => (this._die ? this._die() : d20()) });
      let at = step;
      if (at === 'mid' && !g.cfg.hasSide && !g.cfg.hasClue) at = 'end';
      this._play = stage.blankPlay();
      this._run = fake.jump(g, at, this._zero);
      this.setData({
        open: true, flat: !!this._flat, s: null, step, steps: STEPS.filter(x => x.key !== 'side' || g.cfg.hasSide).filter(x => x.key !== 'mid' || g.cfg.hasSide || g.cfg.hasClue),
        ends: step === 'end' && ends.length > 1 ? ends.map(x => ({ code: x.code, name: x.name, on: x.code === this._end })) : [],
      });
      if (this._flat) this._show(this._run); else this._live();
    },
    /** 占位的画面 */
    _show(run) {
      this._run = run;
      this.setData({ s: stage.view(run, this._play, this.data.look, this.data.pet) });
    },
    onStep(e) { this._begin(e.currentTarget.dataset.key, false); },
    onEnding(e) { this._end = e.currentTarget.dataset.code; this._begin('end', false); },
    onDice(e) { this.setData({ want: e.currentTarget.dataset.key }); },

    /** 做一步:真画面和占位的都从这里过。想看掷过或没掷过的,掷以前把点数定下来 */
    _serve(type, args) {
      const n = this.data.want && (type === 'start' || type === 'roll' || type === 'reroll') ? fake.pickDie(this._g, type === 'start' ? 'start' : args.at, this.data.want === 'ok') : 0;
      this._die = n ? () => n : null;
      return fake.act(this._g, type, args);
    },
    /** 一口气走到下一件事 */
    _walk() {
      let run = this._run;
      do run = fake.act(this._g, 'stop', { stop: run.road.now }); while (run.road.now && !run.canRoll && !run.zero.length);
      return run;
    },
    /* 占位的画面点了什么:e.detail = {type, payload},type 是合同第 1 节的接口名 */
    onAct(e) {
      const type = e.detail.type, p = e.detail.payload || {};
      const was = this._run, args = {};
      if (type === 'check') Object.assign(args, p, { seq: (was.judges[0] || { seq: 0 }).seq });
      else if (type === 'hint') Object.assign(args, { stop: 0, seq: was.side ? was.side.hints.length : 0 });
      else if (type === 'side') Object.assign(args, { payload: p, seq: was.side.tries });
      else Object.assign(args, p);
      if (type === 'start') args.pet = this.data.pet;
      let run;
      try { run = this._serve(type, args); } catch (err) { if (!err.code) throw err; run = fake.state(this._g); } // 和真的一样:不该做的不改东西,再给一次现在的状态
      this._play = stage.after(run, this._play, was.judge && was.judge.seq);
      if (type === 'side' && !run.side.done && was.side.question.kit === 'qa') this._play.bad = [p.optionId];
      if (type === 'heal') { this._play.hits = 0; this._play.recover = ''; }
      const more = stage.finish(run);
      if (more) { this._run = run; this.onAct({ detail: more }); return; }
      this._show(run);
    },
    onPress(e) {
      const d = e.currentTarget.dataset, r = stage.press(this._run, this._play, d.what, d.id);
      this._play = r.play;
      if (r.act) this.onAct({ detail: r.act }); else this._show(this._run);
    },
    onHint() { this.onAct({ detail: { type: 'hint' } }); },
    onMain(e) {
      const run = this._run, m = e.currentTarget.dataset.other ? this.data.s.other : this.data.s.main, fire = (type, payload) => this.onAct({ detail: { type, payload } });
      if (m.off) return;
      if (m.act === 'points') { const v = this._play.points || run.suggest; fire('points', { hp: v.hp, sta: v.sta, luck: v.luck }); return; }
      if (m.act === 'heal') { this._play.recover = m.what; this._show(run); return; }
      if (m.act === 'hit') {
        const b = this.data.s.ball;
        this._play.hits += 10;
        const seq = b.what === 'all' ? run.heals.hp + run.heals.sta : run.heals[b.what];
        if (this._play.hits >= b.need) fire('heal', { what: b.what, seq, ...(run.healTo.ball ? { ball: 1 } : {}) }); else this._show(run);
        return;
      }
      if (m.act === 'walk') { this._show(this._walk()); return; }
      fire(m.act, m.at ? { at: m.at } : m.what ? { what: m.what, seq: run.heals[m.what] } : {});
    },
    onPoint(e) {
      this._play.points = Object.assign({}, this._play.points || this._run.suggest, { [e.currentTarget.dataset.key]: e.detail.value });
      this._show(this._run);
    },
    noop() {},
    onAgain() { this._begin(this.data.step === 'end' ? 'end' : 'start', false); },
    /** 真画面左上角的返回:回到挑步骤的那一层,这一局还在 */
    onBack() { this._run = fake.state(this._g); this._dark(); },
    onResume() { if (this.data.open && !this.data.live) this._live(); },
    onClose() {
      if (!this.data.open) return;
      this._dark();
      this.setData({ open: false, s: null });
      this.triggerEvent('sheetchange', { open: false });
      this.triggerEvent('close');
    },
  },
});
