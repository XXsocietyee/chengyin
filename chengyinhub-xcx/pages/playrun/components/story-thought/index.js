// 正文里的念头：读到的那一行（名字、一句话），想通的那一行（想通了、名字）。没有步数，没有说明。
// data = { k, name, text, done 这一行是「想通了」, old 出过了 }。
const seen = require('../story-voice/seen.js');
const { lookOf } = require('../../core/look.js');
const MS = 420;

Component({
  behaviors: [seen('.th')],
  data: { v: null, st: 'wait', lk: 'stardust' },
  methods: {
    _sync() {
      const d = this.data.data;
      if (!this.data.show || !d || !d.name) { this._key = ''; this._stop(); this._unwatch(); this.setData({ v: null }); return; }
      const same = this._key === d.k, was = this.data.st;
      this._key = d.k;
      const st = same && was !== 'wait' ? was : d.old ? 'still' : 'wait';
      this.setData({ lk: lookOf(this.data.look), st, v: { done: !!d.done, name: d.name, text: d.done ? '' : d.text || '', label: d.done ? '想通了：' + d.name : d.name + (d.text ? '：' + d.text : '') } });
      if (st !== 'wait') this._unwatch(); else if (!same) this._watch();
    },
    _stop() { clearTimeout(this._t); },
    _play() {
      const { reduced } = this.data;
      this.setData({ st: reduced ? 'still' : 'on' });
      this.fireAct('heard', { k: this.data.data.k, ms: 0 });
      if (reduced) this.fireDone(); else this._t = setTimeout(() => { this.setData({ st: 'still' }); this.fireDone(); }, MS);
    },
  },
});
