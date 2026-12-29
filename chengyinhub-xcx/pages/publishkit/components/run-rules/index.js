// 掷骰一局(发布者填的表):主题详情里一行开关,打开后下面一行进半屏。字段见合同 contract/dice-run 第 6 节。
// 即改即生效:每改完一栏发 change {value: 整个对象},关掉开关只把 enabled 写成 false,内容全留着,再打开原样回来。不发网络请求。
//   entry     主题详情只显示入口；表单放在同级，开关状态由页面的 diceSheetOpen 传给 open
//   value     合同第 6 节的对象,或 null
//   stops     [{name, end, lines: [{chapter, key, text}]}] 按作者排的站序;chapter = 章 id,段落 key 只在一章里不重复;end = 终点站;lines = 这一站后面、下一站前面的正文块(一个换行算一段,选得到每一段),由 pages/publish/fabu/theme-dice-stops.js 算;cap = 章末结语,能放但不占序号
//   endings   [{code, name}] 这条主题现有的结局
//   readonly  只看
// 支线的题由 run-try 填,放进 slot="question";它改了 value.side.question,这里跟着读。
// sheetchange {open}:半屏开着时页面的返回守卫要让位(同 topic-state-keys)。
const preview = require('./preview.js');
const { NAME } = preview;
const extras = require('./extras.js');
const form = require('./form.js');

Component({
  options: { styleIsolation: 'apply-shared', multipleSlots: true },
  properties: {
    entry: Boolean,
    open: Boolean,
    value: { type: Object, value: null },
    stops: { type: Array, value: [] },
    endings: { type: Array, value: [] },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    pet: { type: String, value: 'peng' },
    pics: { type: Array, value: [] },
    problems: { type: Object, value: {} },
    readonly: { type: Boolean, value: false },
  },
  data: {
    preview: null, on: false, grow: false, fold: '', m: null,
    err: {}, issues: 0, summary: '', needs: [], groups: [], fields: [], choice: '', stopName: '', stopRows: [], lineText: '', lineRows: [], hasWord: false, bads: [], sets: [],
  },
  observers: {
    'value, stops, endings, pics, problems'(value) {
      if (!value) { this._sent = ''; this._m = null; this._typing = null; }
      if (value && JSON.stringify(value) !== this._sent) {
        this._sent = JSON.stringify(value);
        this._m = form.read(value, this._stops());
        Object.keys(this._typing || {}).forEach(k => form.put(this._m, k, this._typing[k])); // 正在打的字不被外面的更新冲掉
      }
      this._paint(!!value && value.enabled !== false);
    },
    open(show) {
      if (show) this.setData({ fold: '', choice: '', fields: [], grow: false }, () => this.setData({ grow: true })); // 打开后再量一次多行框
    },
  },
  pageLifetimes: { hide() { this._commit(); } },
  methods: {
    _stops() { return this.data.stops || []; },
    _paint(on) {
      if (!this._m) { this.setData({ on, m: null, groups: [], fields: [] }); return; }
      const v = form.view(this._m, this._stops(), this.data.endings || []);
      const problems = Object.assign({}, v.err, this.data.problems);
      if (this.data.entry) {
        this.setData({ on, issues: Object.keys(problems).length, summary: v.summary });
        return;
      }
      this.setData({
        groups: extras.groups(this._m, this._stops(), problems),
        fields: extras.fields(this._m.rest, this.data.fold, this.data.pics),
        on, m: JSON.parse(JSON.stringify(this._m)), err: problems, issues: Object.keys(problems).length, summary: v.summary, needs: v.needs,
        stopName: v.stopName, stopRows: v.stopRows, lineText: v.lineText, lineRows: v.lineRows, hasWord: v.hasWord, bads: v.bads, sets: v.sets,
      });
    },
    _emit(value) {
      this._sent = value ? JSON.stringify(value) : '';
      this.triggerEvent('change', { value });
    },
    _edit(fn) {
      if (this.data.readonly || !this._m) return;
      const m = JSON.parse(JSON.stringify(this._m));
      fn(m);
      this._m = m;
      this._paint(true);
      this._emit(form.write(m));
    },
    // 打字时只记着,离开这一栏再写回,免得每个字都重算整张表
    _commit() {
      const typed = this._typing;
      this._typing = null;
      if (typed) this._edit(m => Object.keys(typed).forEach(k => form.put(m, k, typed[k])));
    },
    onText(e) {
      const key = e.currentTarget.dataset.key;
      if (this.data.readonly || (key.startsWith('extra:') && !this.data.fields.some(f => f.type === 'text' && f.key === key.slice(6)))) return;
      (this._typing = this._typing || {})[key] = e.detail.value;
    },
    onBlur() { this._commit(); },

    onSwitch(e) {
      if (this.data.readonly) return;
      if (!e.detail.value) {
        this._commit();
        this._paint(false);
        if (this._m) this._emit(form.write(this._m, false));
        return;
      }
      this._m = this._m || form.read(null, this._stops());
      this._edit(() => {});
    },
    onOpen() {
      this.triggerEvent('sheetchange', { open: true });
    },
    onClose() {
      if (this.data.preview) { this.onPetDone(); return; }
      this._commit();
      this.triggerEvent('sheetchange', { open: false });
    },
    onFold(e) {
      this._commit();
      const key = e.currentTarget.dataset.key, fold = this.data.fold === key ? '' : key;
      this.setData({ fold, choice: '', fields: extras.fields(this._m.rest, fold, this.data.pics) });
    },
    onChoice(e) {
      if (this.data.readonly) return;
      this._commit();
      const key = e.currentTarget.dataset.key;
      this.setData({ choice: this.data.choice === key ? '' : key });
    },
    onExtra(e) {
      if (this.data.readonly) return;
      this._commit();
      const { key, i } = e.currentTarget.dataset;
      const field = this.data.fields.find(f => f.key === key);
      if (!field || field.type === 'text') return;
      let value;
      if (field.type === 'pick') {
        const option = field.options[Number(i)];
        if (!option) return;
        value = option.id;
      } else if (field.type === 'step') {
        value = e.detail.value;
        if (!Number.isInteger(value) || value < field.min || value > field.max) return;
      }
      this.setData({ choice: '' });
      this._edit(m => extras.change(m.rest, field.path || field.key, value, field.act));
    },

    onPetTry() {
      this._commit();
      const { fold, pet, err } = this.data;
      if (this.data.preview || !this._m || !fold.startsWith('petStops.') || (err && err[fold])) return;
      const rules = form.write(this._m);
      const demo = preview.start(rules, Number(fold.split('.')[1]), pet, NAME[pet] || NAME.peng);
      if (!demo) return;
      this._demoRules = rules;
      this.setData({ preview: demo });
    },
    onPetAct(e) {
      const { preview: current, pet } = this.data;
      if (!current) return;
      const next = preview.act(this._demoRules, current, e.detail, NAME[pet] || NAME.peng);
      if (next !== current) this.setData({ preview: next });
    },
    onPetDone() {
      this._demoRules = null;
      this.setData({ preview: null });
    },

    onNeed(e) { this._edit(m => form.setNeed(m, e.currentTarget.dataset.key, e.detail.value)); },
    onStop(e) { this._edit(m => form.placeAt(m, this._stops(), Number(e.currentTarget.dataset.n))); },
    onLine(e) { this._edit(m => form.placeAt(m, this._stops(), m.afterStop, Number(e.currentTarget.dataset.i), Number(e.currentTarget.dataset.para))); },
    onChip(e) {
      const { key, n } = e.currentTarget.dataset;
      this._edit(m => form.toggleStop(m, key, Number(n), this._stops()));
    },
  },
});
