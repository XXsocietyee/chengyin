// 截图用的小故事页：真的 theme-backpack.wxml、proto-bag、list-sheet，真的方法。只有请求是假的。
// cy-sheet、cy-carol-trees 换成空组件：费用、奖励那几张卡和圣诞树这里用不到。
const kit = require('../../../../pages/play/utils/theme-backpack.js');
const evidence = require('../../../../pages/play/utils/evidence-cards.js');
const panel = require('../../../../pages/playrun/components/panel-items/index.js');
const req = () => new Promise(() => {});

Component({
  properties: { look: { type: String, value: 'stardust' }, pal: { type: String, value: 'default' }, reduced: { type: Boolean, value: false }, run: { type: null, value: null }, nodes: { type: null, value: [] }, chapterId: { type: Number, value: 701 }, open: { type: String, value: 'bag' }, tab: { type: String, value: 'items' } },
  data: { ...kit.data, ...evidence.data, clueDrawer: { show: false, rows: [] }, pReward: null, lookClass: '', lookOn: true, kitReady: true, reducedMotion: false, chrome: { sheetTop: 60 }, topicId: 1, topicCity: '白塔渡口', chapter: {} },
  observers: {
    run(run) { if (this._up) this._applyDiceRun(run, panel); },
  },
  lifetimes: {
    attached() {
      const d = this.data;
      this.setData({ lookClass: `look--${d.look} look-palette--${d.pal}`, reducedMotion: d.reduced, chapter: { id: d.chapterId } });
      this._up = true;
      this._applyDiceRun(d.run, panel);
      if (d.open === 'bag') { this.openThemeBackpack(); this.setData({ themeBackpackTab: d.tab }); }
      if (d.open === 'clues') this.setData({ clueDrawer: { show: true, rows: evidence.clueRows(d.nodes, this.data.themeBag.clues, this._dice) } });
      if (d.open === 'evidence') this.openEvidenceCards();
    },
  },
  methods: {
    ...kit.methods(req), ...evidence.methods(),
    _sessionParams: () => ({}),
    onDiceAct(a) { this.triggerEvent('act', a); },
    openCharOverlay() {}, onBagCamera() {}, onCarolDrop() {}, closeClueDrawer() { this.setData({ 'clueDrawer.show': false }); },
  },
});
