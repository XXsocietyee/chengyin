'use strict';
// 只收集输入，确认后把原题组件的事件穿过宿主交给 q-shell。
const { codePoints, hangmanPayload, displayImage } = require('../../utils/playkit-questo.js');
const list = v => Array.isArray(v) ? v : Object.keys(v || {}).filter(k => /^\d+$/.test(k)).map(k => v[k]);
const ids = rows => rows.map(row => row.id);
const editable = s => s.kind === 'BLANK' || s.kind === 'FILLED';

function arrange(items, order) {
  const byId = new Map(items.map(row => [row.id, row]));
  const sorted = list(order).map(id => byId.get(id));
  return sorted.length === items.length && sorted.every(Boolean) && new Set(sorted).size === items.length ? sorted : null;
}

Component({
  properties: {
    data: Object, area: Object, keep: Object, phase: String, receipt: Object,
  },
  data: { plain: true, rows: [], text: '', cells: [], over: false, live: '' },
  observers: {
    'data.**, area, phase, receipt, keep': function () { if (this.active) this.sync(); },
  },
  lifetimes: {
    attached() { this.active = true; this.sync(); },
    detached() { this.active = false; clearTimeout(this.settling); },
  },
  methods: {
    emit(name, value) { this.triggerEvent('field', { name, value }); },
    sync() {
      const { data: q, area, phase, keep, receipt } = this.data;
      if (!q || !area) return;
      const items = list(q.items || q.options);
      const key = JSON.stringify([q.form, q.q, ids(items), list(q.slots).map(s => s.i)]);
      if (this.key !== key) {
        clearTimeout(this.settling);
        this.key = key;
        this.last = '';
        const saved = keep && keep.key === key ? keep : {};
        this.text = saved.text || '';
        const selected = list(saved.selected);
        const rows = q.kind === 'order' ? arrange(items, q.done.order) || arrange(items, saved.order) || arrange(items, q.lastOrder) || items : items;
        this.rows = rows.map((r, i) => ({
          id: r.id, img: displayImage(r.img), label: r.label, alt: r.alt || r.label || ('图片 ' + (i + 1)),
          selected: selected.includes(r.id),
        }));
        this.setData({ live: '', cells: [], over: false });
      }
      const state = phase + '/' + (receipt || {}).seq;
      if (state === this.last) return;
      this.last = state;
      clearTimeout(this.settling);
      this.paint();
      if (receipt && (phase === 'wrong' || phase === 'right')) {
        this.emit('feel', { name: phase });
        this.settling = setTimeout(() => {
          if (this.active && this.last === state) this.emit('settle', { seq: receipt.seq });
        }, 0);
      }
    },
    save() {
      if (!this.key) return null;
      return { key: this.key, text: this.text, order: ids(this.rows), selected: ids(this.rows.filter(r => r.selected)) };
    },
    paint() {
      const { data: q, phase } = this.data;
      let answer = null;
      if (q.kind === 'spell') {
        const text = this.text;
        if (q.from === 'qa') {
          if (text.trim()) answer = { input: text };
          this.setData({ text });
        } else {
          const chars = codePoints(text).filter(c => c.trim()), slots = list(q.slots), typed = {};
          let n = 0;
          const cells = slots.map(s => {
            if (!editable(s)) return s;
            const ch = chars[n++] || s.ch;
            if (ch) typed[s.i] = ch;
            return { i: s.i, ch, edit: true };
          });
          const over = chars.length > n;
          const payload = !over && hangmanPayload(slots, typed, '');
          if (payload) answer = { picks: payload.slots };
          this.setData({ text, cells, over });
        }
      } else {
        if (q.kind === 'order') answer = { order: ids(this.rows) };
        else {
          const indexes = [];
          this.rows.forEach((r, i) => { if (r.selected) indexes.push(i); });
          if (indexes.length) answer = q.multi ? { indexes } : { index: indexes[0] };
        }
        this.setData({ rows: this.rows });
      }
      this.answer = phase === 'play' ? answer : null;
      this.emit('ready', { on: !!this.answer, label: '确认提交' });
    },
    onInput(e) {
      if (this.data.phase !== 'play') return;
      this.text = e.detail.value;
      this.paint();
    },
    onPress(e) {
      const { i, by, url } = e.currentTarget.dataset;
      const active = by ? this.rows[Number(i) + Number(by)] : this.data.data.kind === 'image';
      if (url || (this.data.phase === 'play' && active)) this.emit('press');
    },
    onPick(e) {
      if (this.data.phase !== 'play' || this.data.data.kind !== 'image') return;
      const i = Number(e.currentTarget.dataset.i);
      this.rows.forEach((r, j) => { if (i === j) r.selected = !r.selected; else if (!this.data.data.multi) r.selected = false; });
      this.paint();
    },
    onMove(e) {
      if (this.data.phase !== 'play') return;
      const { i, by } = e.currentTarget.dataset, to = Number(i) + Number(by);
      if (!this.rows[to]) return;
      const row = this.rows[i];
      this.rows.splice(i, 1);
      this.rows.splice(to, 0, row);
      this.setData({ live: (row.label || row.alt) + '，已移至第 ' + (to + 1) + ' 位' });
      this.paint();
    },
    onZoom(e) {
      const current = e.currentTarget.dataset.url;
      if (current) wx.previewImage({ current, urls: [current] });
    },
    onError(e) {
      const row = this.rows.find(r => r.id === e.currentTarget.dataset.id);
      if (row) {
        row.img = '';
        row.label = row.label || row.alt;
        this.setData({ rows: this.rows, live: '图片加载失败，' + row.alt });
      }
    },
    submit() {
      if (!this.answer || this.data.phase !== 'play') return;
      const answer = this.answer;
      this.answer = null;
      this.emit('ready', { on: false });
      if (this.data.data.kind === 'spell' && wx.hideKeyboard) wx.hideKeyboard({ fail() {} });
      this.emit('answer', { answer });
    },
  },
});
