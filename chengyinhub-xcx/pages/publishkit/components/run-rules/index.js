// 掷骰一局(发布者填的表):主题详情里一行开关,打开后下面一行进半屏。字段见合同 contract/dice-run 第 6 节。
// 即改即生效:每改完一栏发 change {value: 整个对象},关掉开关发 {value: null};关掉再打开,刚才填的还在。不发网络请求。
//   value     合同第 6 节的对象,或 null
//   stops     [{name, end, lines: [{key, text}]}] 按走站顺序;end = 终点站;lines = 这一站后面、下一站前面的正文段落
//   endings   [{code, name}] 这条主题现有的结局
//   readonly  只看
// 支线的题由 run-try 填,放进 slot="question";它改了 value.side.question,这里跟着读。
// sheetchange {open}:半屏开着时页面的返回守卫要让位(同 topic-state-keys)。
const form = require('./form.js');

Component({
  options: { styleIsolation: 'apply-shared', multipleSlots: true },
  properties: {
    value: { type: Object, value: null },
    stops: { type: Array, value: [] },
    endings: { type: Array, value: [] },
    readonly: { type: Boolean, value: false },
  },
  data: {
    on: false, open: false, grow: false, fold: '', m: null,
    err: {}, issues: 0, summary: '', needs: [], heals: [], stopName: '', stopRows: [], lineText: '', lineRows: [], hasWord: false, bads: [], sets: [],
  },
  observers: {
    'value, stops, endings'(value) {
      if (value && JSON.stringify(value) !== this._sent) {
        this._sent = JSON.stringify(value);
        this._m = form.read(value, this._stops());
        Object.keys(this._typing || {}).forEach(k => this._put(this._m, k, this._typing[k])); // 正在打的字不被外面的更新冲掉
      }
      this._paint(!!value && value.enabled !== false);
    },
  },
  pageLifetimes: { hide() { this._commit(); } },
  methods: {
    _stops() { return this.data.stops || []; },
    _put(m, key, text) { if (key.indexOf('bad:') === 0) m.bad[key.slice(4)] = text; else m[key] = text; },
    _paint(on) {
      if (!this._m) { if (this.data.on !== on) this.setData({ on }); return; }
      const next = Object.assign({ on, m: this._m }, form.view(this._m, this._stops(), this.data.endings || []));
      const patch = {}, old = this.data; // 只下发变了的:没动过的输入框不重设
      Object.keys(next).forEach(k => {
        if (k === 'm' && old.m) Object.keys(next.m).forEach(f => { if (JSON.stringify(next.m[f]) !== JSON.stringify(old.m[f])) patch['m.' + f] = next.m[f]; });
        else if (JSON.stringify(next[k]) !== JSON.stringify(old[k])) patch[k] = next[k];
      });
      if (patch.m) patch.m = JSON.parse(JSON.stringify(patch.m));
      if (Object.keys(patch).length) this.setData(patch);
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
      if (typed) this._edit(m => Object.keys(typed).forEach(k => this._put(m, k, typed[k])));
    },
    onText(e) {
      if (!this.data.readonly) (this._typing = this._typing || {})[e.currentTarget.dataset.key] = e.detail.value;
    },
    onBlur() { this._commit(); },

    onSwitch(e) {
      if (this.data.readonly) return;
      if (!e.detail.value) { this._commit(); this._paint(false); this._emit(null); return; }
      this._m = this._m || form.read(null, this._stops());
      this._edit(() => {});
    },
    onOpen() {
      this.setData({ open: true, fold: '', grow: false }, () => this.setData({ grow: true })); // 多行框第一次量高不准,打开后再量一次
      this.triggerEvent('sheetchange', { open: true });
    },
    onClose() {
      this._commit();
      this.setData({ open: false });
      this.triggerEvent('sheetchange', { open: false });
    },
    onFold(e) {
      const key = e.currentTarget.dataset.key;
      this.setData({ fold: this.data.fold === key ? '' : key });
    },

    onNeed(e) { this._edit(m => form.setNeed(m, e.currentTarget.dataset.key, e.detail.value)); },
    onHeal(e) { this._edit(m => { m[e.currentTarget.dataset.key] = e.detail.value; }); },
    onStop(e) { this._edit(m => form.placeAt(m, this._stops(), Number(e.currentTarget.dataset.n), 0)); },
    onLine(e) { this._edit(m => form.placeAt(m, this._stops(), m.afterStop, Number(e.currentTarget.dataset.i))); },
    onChip(e) {
      const { key, n } = e.currentTarget.dataset;
      this._edit(m => form.toggleStop(m, key, Number(n), this._stops().length));
    },
  },
});
