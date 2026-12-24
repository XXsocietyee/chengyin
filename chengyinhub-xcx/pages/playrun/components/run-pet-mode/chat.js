/* 「说点别的」：开关、输入框、键盘、它走到看得见的地方。怎么说、说什么在 ai.js；这里接到组件上，index.js 只留几行。
   data.chat 是真才有。话交给外面用 act {type:'pet.chat', payload:{id, text, pet, stop, v}}，回话由外面叫 heard(id, 回话)。 */
const { createChat, stand, clean, fits, MAX } = require('./ai.js'), space = require('../run-pet/space.js');
const BAR = 44, GAP = 8, TAG = 'AI 生成', KEYS = 250 /* 换输入法时键盘会先落一下，过这么久还没起来才算收了 */;
const FOOT = 20, SPOT = { road: 0, fin: 76, arrive: 80 };   // 输入框贴着底时离底多远；那一排原来比这高多少
module.exports = {
  chat: Behavior({
    data: { typing: false, typed: '', full: false, lift: 0, sink: 0, most: MAX },
    methods: {
      talker() {
        const k = this.k; if (this.tk && this.tkOf === k) return this.tk; this.tkOf = k;
        return this.tk = createChat({
          after: (ms, fn) => k.after(this.data.reduced && ms < 1000 ? 0 : ms, fn), ctx: () => this.ctx(), send: (id, q) => this.fireAct('pet.chat', Object.assign({ id }, q)),
          think: () => this.speak(['…'], { ms: 3600 }),
          done: r => { if (this.gs || this.data.face === 'end') return; const d = r.do || {}; this.reply(r, d, d.ms || Math.max(1200, Math.min(3600, r.lines.join('').length * 130))); }
        });
      },
      heard(id, res) { if (this.k) this.talker().heard(id, res); },
      /* 不要了：退出、藏页面、开始玩、又点了别的 */
      chatDrop() { if (!this.tk || !this.tk.busy) return; this.tk.drop(); this.talk++; this.tell('hush'); },
      chatOpen() {
        if (!this.k || this.data.typing || this.gs || !(this.data.data || {}).chat) return; this.wake(); this.fireFeel('press'); this.lift0(); this.job++; this.playing = 0; this.out = 1; this.setData({ typing: true, typed: '', full: false, lift: this.chatRest() }); this.kb = 0;
      },
      chatRest() { return SPOT[this.data.face === 'arrive' ? 'arrive' : this.data.fin ? 'fin' : 'road'];      },
      /* 收起，开着的才回 true。返回键先问这里 */
      chatFold() { if (!this.data.typing) return false; this.kb = 0; this.setData({ typing: false, typed: '', full: false, lift: 0, sink: 0 }); if (this.k) this.last = this.k.now(); return true; },
      chatInput(e) { const t = e.detail.value; this.setData({ typed: t, full: fits(clean(t)) }); },
      chatSend() {
        if (!this.k || !this.data.typing) return; const l = this.leg(), now = this.k.now();
        if (!this.talker().ask({ text: this.data.typed, pet: this.petId(), stop: l && l.stop || 0 })) return; this.askAt = now; this.wake(); this.fireFeel('press'); this.chatFold();
      },
      /* 键盘：只抬输入框；它自己走到看得见的地方 */
      chatKeys(e) {
        if (!this.k || !this.data.typing) return; const h = Math.max(0, Math.round(e.detail.height || 0)), was = this.kb, k = this.k; this.kb = h; if (!h) { if (was) k.after(KEYS, () => { if (this.k === k && !this.kb) this.chatFold(); }); return; }
        const w = wx.getWindowInfo ? wx.getWindowInfo() : {}, safe = w.safeArea ? Math.max(0, this.h - w.safeArea.bottom) : 0, p = stand(space.view(this.data.mode, this.w, this.h), this.data.top + 44, this.h - h - GAP - BAR);
        this.setData({ lift: Math.max(this.chatRest(), h + GAP - FOOT - safe), sink: p.sink }); this.job++; this.playing = 0; this.tell('to', { x: 0, near: p.near }, { land: 1, max: 60, tol: .7 });
      },
      noop() {}
    }
  }),
  TAG
};
