'use strict';
/* 圣诞颂歌 · 边走边拾(业主 2026-12-14 第五版原型 flow-pick / flow-key):故事流上弹「拾得 · n / 6」。
 *   页面只递一个 ctx(局号、走过的米数、路线长、走完几站、读到哪、是否到了最后一章、现在在哪一带),
 *   这里读 /api/xmas-card/items 的排程,按 carol-items.due 决定弹哪一件,一次一张,依次弹。
 *   弹出那一刻就记「拾到」(没处理 = 自动放进背包);点「丢下」再记丢下(丢下的也算找到过)。钥匙只有「放进背包」。
 *   背包那几格经 bag 事件交给页面(proto-bag 的 carol 属性);背包里丢弃走本组件的 drop(id)。 */
const C = require('../../utils/carol-items.js');
const toast = require('../../../../utils/toast.js');
const { haptic } = require('../../../../utils/motion.js');

const GAP_MS = 700;   // 一张收回去以后,下一张隔一会儿再弹
const SPACE_MS = 25000;   // 1.06 走查:章首连弹三张 —— 两张拾得之间至少隔这么久(钥匙不等)
const KEY_SPACE_MS = 8000;
const WALK_STEP_M = 20;

Component({
  properties: {
    ctx: { type: Object, value: null },
    look: { type: String, value: '' },
    busy: { type: Boolean, value: false },   // 页面上别的弹层 / 章节门 / 收尾开着:先等它关
    blocked: { type: Boolean, value: false },
    waiting: { type: Boolean, value: false },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { show: false, cur: null, kicker: '', acts: [], sky: false },
  observers: {
    ctx(c) { if (c && c.run) this._onCtx(c); },
    busy(v) { if (v) this._park(); else this._next(); },   // 1.06 走查:章节门后到也压不住拾得卡 —— 先收起,门关了再弹同一张
    blocked(v) { if (!v) this._next(); },
    waiting(v) { if (!v) this._next(); },
  },
  lifetimes: {
    // Skyline:z-index 只在兄弟间生效,同页里先开的底部卡(proto-sheets 托层 z 330)会吃掉拾得卡按钮的点按(真机 z40 Q85b)→ 整块 root-portal 挂到页根(同 sky-c cy-modal-host / cy-sheet);WebView 不脱离
    attached() { if (this.renderer === 'skyline') this.setData({ sky: true }); },
    detached() { this._gone = true; clearTimeout(this._t); clearTimeout(this._rt); clearTimeout(this._gt); },
  },
  methods: {
    _onCtx(c) {
      if (this._run !== String(c.run)) {
        if (Date.now() < (this._wait || 0)) return;   // 上次没读到排程:退避后下一次 ctx 再读
        this._run = String(c.run); this._res = null; this._queue = []; this._prev = null;
        C.req('/api/xmas-card/items', { routeSessionId: this._run }, true).then((res) => {
          if (this._gone || this._run !== String(c.run)) return;
          if (res._err !== undefined) { this._run = null; this._back = Math.min(60000, (this._back || 2500) * 2); this._wait = Date.now() + this._back; return; }
          this._back = 0;
          this._res = res; this._emit(); this._onCtx(this.data.ctx || c);
        });
        return;
      }
      if (!this._res || !this._res.plan) return;   // 排程上线前的旧局没有排程:不弹、不排钥匙(服务端会拒,别 15 秒重试到离开)
      const p = this._prev || {};
      this._prev = Object.assign({}, c);
      const hits = [];
      if (c.fin && !p.fin) hits.push('final');
      if ((Number(c.stopsDone) || 0) > (Number(p.stopsDone) || 0)) hits.push('arrive');
      if ((Number(c.walked) || 0) - (Number(p.walkedAt) || 0) >= WALK_STEP_M) { hits.push('walk'); this._prev.walkedAt = c.walked; } else this._prev.walkedAt = p.walkedAt || 0;
      if ((Number(c.readP) || 0) > (Number(p.readP) || 0)) hits.push('read');
      const found = (this._res.found || []).map((f) => f.id).concat(this._queue || []).concat(this.data.cur ? [this.data.cur.id] : [], this._ready ? [this._ready.id] : []);
      hits.forEach((t) => C.due(this._res.plan, found, c, t).forEach((id) => { if (found.indexOf(id) < 0) { found.push(id); this._queue.push(id); } }));
      this._next();
    },
    /** 一次只一张:先把「拾到」存上(悄悄存,失败 15 秒后再试,不弹提示),存上了才弹,n / 6 按存下的算;页面忙就等 */
    _next() {
      if (this._gone || this.data.blocked) return;
      if (this.data.busy || this._saving || this.data.show || this.data.cur) return;
      if (this.data.waiting) { this.triggerEvent('drain'); return; }
      const it = this._ready, head = it ? it.id : (this._queue || [])[0], wait = (this._quietTill || 0) - Date.now();
      const hold = head === 'key' ? Math.min(wait, KEY_SPACE_MS) : wait;   // 1.06 安卓走查:第 5 件和钥匙紧挨着弹 —— 钥匙也隔一会儿,只是短些(结局开门前一定到)
      if (head && hold > 0) { clearTimeout(this._gt); this._gt = setTimeout(() => this._next(), hold); return; }
      if (it) {
        this._ready = null;
        this.triggerEvent('overlay', { active: true });
        const n = (this._res.found || []).length;
        this.setData({ show: true, cur: it, kicker: '拾得 · ' + Math.min(n, C.SIZE) + ' / ' + C.SIZE,
          acts: it.kind === 'key' ? [{ text: '放进背包', value: 'keep' }] : [{ text: '丢下', value: 'drop', ghost: true }, { text: '放进背包', value: 'keep' }] });
        haptic({ type: 'light', reducedMotion: this.data.reducedMotion });
        return;
      }
      if (!(this._queue || []).length) return;
      const id = this._queue.shift(), next = (this._res.items || []).find((x) => x.id === id);
      if (!next) { this._next(); return; }
      this._saving = true;
      this._post(id, 'found', true).then((ok) => {
        this._saving = false;
        if (ok) this._ready = next; else { this._queue.unshift(id); clearTimeout(this._rt); this._rt = setTimeout(() => this._next(), 15000); return; }
        this._next();
      });
    },
    _post(id, act, quiet) {
      const place = String(((this.data.ctx || {}).place) || '');
      const seq = this._seq = (this._seq || 0) + 1;   // 先发后到的旧回包不盖新的
      return C.req('/api/xmas-card/item', { routeSessionId: this._run, itemId: id, act, place }, quiet).then((st) => {
        this._lastErr = st._err || '';
        if (st._err !== undefined || this._gone) return false;
        if (seq !== this._seq) return true;
        this._res = Object.assign({}, this._res, st);
        this._emit();
        return true;
      });
    },
    _emit() { this.triggerEvent('bag', C.view(this._res)); },
    onAct(e) {
      if (!this.data.show) return;
      const v = e.detail && e.detail.value, cur = this.data.cur;
      if (v === 'keep' && cur && !this.data.reducedMotion) {
        this.createSelectorQuery().select('.cp-art').boundingClientRect((r) => {
          if (!this._gone && r && r.width && this.data.cur && this.data.cur.id === cur.id) {
            this.triggerEvent('stow', { id: cur.id, name: cur.name, x: r.left + r.width / 2, y: r.top + r.height / 2 });
          }
        }).exec();
      }
      if (v === 'drop' && cur) this._post(cur.id, 'drop').then((ok) => toast(ok ? '已丢下 · ' + cur.name : this._lastErr));
      this._close();
    },
    /** 点遮罩 / ✕ / 返回 = 没处理:已经记了拾到,就是放进背包 */
    onClose() { this._close(); },
    _park() {
      if (!this.data.show || !this.data.cur) return;
      clearTimeout(this._t);
      this._ready = this.data.cur;
      this.setData({ show: false, cur: null });
      this.triggerEvent('overlay', { active: false });
    },
    _close() {
      if (!this.data.show) return;
      this._quietTill = Date.now() + SPACE_MS;
      this.setData({ show: false });
      clearTimeout(this._t);
      this._t = setTimeout(() => { this.setData({ cur: null }); this.triggerEvent('overlay', { active: false }); this._next(); }, this.data.reducedMotion ? 0 : GAP_MS);
    },
    /** 钥匙只开门，服务端核对本局通关及拾得记录。 */
    door() { return this._post('key', 'open').then((ok) => { if (!ok) toast('门没打开，再试一次'); }); },
    /** 背包里点「丢弃」 */
    drop(id) {
      const it = (this._res && this._res.items || []).find((x) => x.id === id);
      if (!it || it.kind === 'key') return Promise.resolve(false);
      // 业务拒绝(例如通关后「这一局已经结束了」)要说出来;网络失败 C.req 已提示过,_lastErr 为空不再弹
      return this._post(id, 'drop').then((ok) => { toast(ok ? '已丢下 · ' + it.name : this._lastErr); return ok; });
    },
  },
});
