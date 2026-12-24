// 验收台里的故事页：底下一片红，露出来一眼看得见；总控、护照、交票、换页前后的收尾都是真的（run-stage、dice-run.js、playrun/story/wallet.js）
const dice = require('../pages/play/utils/dice-run.js'), wallet = require('../pages/playrun/story/wallet.js'), WHOLE = require('../samples.json')['圆满'];
const C = globalThis.CFG, NAMES = ['甲站桥头', '乙处', '丙处的灯', '丁处', '戊处', '己处长一点的', '辛处', '庚站渡口'];
const send = (url) => (/registration|seat/.test(url) ? new Promise((ok, no) => { globalThis.WX.app.sendRequest({ url, method: 'POST', data: { id: 1 }, success: ok, fail: no }); }) : Promise.resolve({ code: 200, data: WHOLE }));
const real = dice.methods(send, { toast: (s) => globalThis.SAID.push(s) }), keep = {};
['_diceRoad', '_diceHomeGo', '_diceHomeAgain', '_diceGoWallet', '_diceLeft', '_diceBack', '_diceFree', '_diceTell', '_diceSet', '_dicePetOff'].forEach((k) => { if (real[k]) keep[k] = real[k]; });
Component({
  data: { topicId: 4, regId: C.seat ? '' : '1', topicName: '样例路线', topicCover: 'https://sample/' + C.look + '.jpg', productType: 1, order: 'read', dice: { on: true, ready: true, look: C.look, scene: '', page: { ending: { name: '样例路线' }, card: { title: '样例路线' }, passport: { play: { topicName: '样例路线', nodes: NAMES.map((name, i) => ({ name: `${i + 1} · ${name}`, latitude: 10 + i / 500, longitude: 20 + (i % 3) / 700, done: true, doneAt: 1000 * (i + 1), picUrl: '', imgUrl: '' })) } } } } },
  lifetimes: { attached() { globalThis.WX.PAGES[globalThis.WX.PAGES.length - 1].self = this; this.route = 'pages/play/index'; globalThis.STORY = this; } },
  methods: Object.assign(keep, {
    _runSessionScope: () => 'hop', _boundPlayOwner: () => '7', _endRunSession() { this.setData({ runState: 'idle' }); }, _plainStop() {}, _diceHush() {}, goBackDetail() {},
    begin() {
      this._diceStage = this.selectComponent('#diceStage'); this._diceKit = { wallet };
      this._diceWallet = wallet.createWallet({ page: this, send, put: (ticket) => this.setData({ 'dice.page.passport.ticket': ticket }) }); this._diceWallet.ready();
      this._diceStage.start({ send, topicId: 4, taleDone: true, passport: true });
    },
    _diceBook(more) { const was = this.data.dice.page.passport || {}; this.setData({ 'dice.page.passport': Object.assign({}, was, more) }); },
    onView(e) { this.setData({ 'dice.scene': e.detail.scene }); if (e.detail.scene === 'passport' && this._diceRoad) this._diceRoad(); },
    onPage(e) { const t = e.detail.type; if (t === 'passport-done') { globalThis.DONE = globalThis.SHOT.vt.now(); this._diceGoWallet(); } if (t === 'wallet-again') this._diceHomeAgain(); },
    onUnload() { this._diceFree(); this._playDisposed = true; },
  }),
});
