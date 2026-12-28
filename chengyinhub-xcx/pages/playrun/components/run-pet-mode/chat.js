/* 「说点别的」：开关、输入框、键盘、它走到看得见的地方。怎么说、说什么在 ai.js；这里接到组件上，index.js 只留几行。
   故事里默认用本地回应。只有 data.chat 才发到外面。话交给外面用 act {type:'pet.chat', payload:{id, text, pet, stop, v}}，回话由外面叫 heard(id, 回话)。 */
const { createChat, stand, clean, fits, MAX } = require('./ai.js'), space = require('../run-pet/space.js');
const BAR = 44, GAP = 8, KEYS = 250 /* 换输入法时键盘会先落一下，过这么久还没起来才算收了 */;
const NARROW = 8;   // 矮屏走在路上，头上那封信占着地方，气泡挤在身子旁边
const SPOT = { road: 20, fin: 96, arrive: 100 };   // 那一排原来离底多远，不算底下那条安全区
const CLOSED = { typing: false, typed: '', full: false, lift: 0, sink: 0 };
module.exports = Behavior({
  data: { ...CLOSED, most: MAX },
  methods: {
    talker() {
      const k = this.k; if (this.tk && this.tkOf === k) return this.tk; this.tkOf = k;
      return this.tk = createChat({
        after: (ms, fn) => k.after(this.data.reduced && ms < 1000 ? 0 : ms, fn), ctx: () => this.ctx(), wide: () => this.h <= 600 && this.data.face === 'road' ? NARROW : undefined, send: (id, q) => this.data.data?.chat ? this.fireAct('pet.chat', Object.assign({ id }, q)) : this.heard(id, { ok: false }),
        think: () => this.speak(['…'], { ms: 3600 }),
        done: r => { if (this.gs || this.data.face === 'end') return; const d = r.do || {}; this.reply(r, d, d.ms || Math.max(1200, Math.min(3600, r.lines.join('').length * 130))); }
      });
    },
    heard(id, res) { if (this.k) this.talker().heard(id, res); },
    /* 不要了：退出、藏页面、开始玩、又点了别的 */
    chatDrop() { if (!this.tk || !this.tk.busy) return; this.tk.drop(); this.talk++; this.tell('hush'); },
    openChat() {
      if (!this.k || this.data.typing || this.gs || !(this.data.data?.chat || this.data.data?.inStory)) return; this.wake(); this.fireFeel('press'); this.lift0(); this.job++; this.playing = 0; this.out = 1; this.setData({ ...CLOSED, quick: false, typing: true, lift: this.chatRest() }); this.kb = 0;
    },
    chatRest() { const w = wx.getWindowInfo ? wx.getWindowInfo() : {}; return SPOT[this.data.face === 'arrive' ? 'arrive' : this.data.fin ? 'fin' : 'road'] + (w.safeArea ? Math.max(0, Math.round(this.h - w.safeArea.bottom)) : 0); },
    /* 收起，开着的才回 true。返回键先问这里 */
    foldChat() { if (!this.data.typing) return false; if (this.kbClose) this.kbClose(); this.kbClose = null; this.kb = 0; this.setData(CLOSED); if (this.k) this.last = this.k.now(); return true; },
    typeChat(e) { if (!this.data.typing) return; const t = e.detail.value; this.setData({ typed: t, full: fits(clean(t)) }); },
    sendChat() {
      if (!this.k || !this.data.typing) return; const l = this.leg(), now = this.k.now();
      if (!this.talker().ask({ text: this.data.typed, pet: this.petId(), stop: l && l.stop || 0 })) return; this.askAt = now; this.wake(); this.fireFeel('press'); this.foldChat();
    },
    /* 键盘：只抬输入框；它自己走到看得见的地方 */
    liftChat(e) {
      if (!this.k || !this.data.typing) return; const h = Math.max(0, Math.round(e.detail.height || 0)), was = this.kb, k = this.k; this.kb = h; if (!h) { if (was) this.kbClose = k.after(KEYS, () => { if (this.k === k && !this.kb) this.foldChat(); }); return; }
      if (this.kbClose) this.kbClose(); this.kbClose = null;
      const v = space.view('chat', this.w, this.h), bar = this.h - h - GAP - BAR;
      // 键盘抬高时镜头跟着挪，只有头顶放不下气泡时才缩小。
      const lift = Math.max(0, v.hor + (v.foot - v.hor) * 150 / v.tall - (bar - 10));
      const p = stand({ ...v, hor: v.hor - lift, foot: v.foot - lift }, this.data.top + 44, bar);
      p.sink = Math.max(0, Math.ceil(v.hor + (v.foot - v.hor) * p.near - (bar - 10)));
      this.setData({ lift: Math.max(this.chatRest(), h + GAP), sink: p.sink }); this.job++; this.playing = 0; this.tell('to', { x: -.4, near: p.near }, { land: 1, max: 60, tol: .7 });
    }
  }
});
