// cy-playkit-random · 抽卡
//
// 2026-12-07 原型 → 正式(业主规则「按钮,不要滑动」;原型 games.js random 胜出):
// 三张盖着的牌摊成一把扇子,**点哪张翻哪张** —— 不再左滑换一张、右滑翻开。
// 选中的那张移到正中、放大、翻到正面,其余两张退下;读完卡面推上详情。
//
// ★ 抽哪一张、卡池里有什么,由服务端定。整池发到客户端等于把后面的卡提前给了,
// 而且本地随机数玩家改得动。这里收到的 cards 是服务端允许玩家看到的那几张。
// 线上点一张只是**请求**(draw 事件,带位置),翻出来的内容是服务端回执里的 drawn。
//
// 底色不给商家配,按卡池顺序轮转:颜色一放开,一副卡池里会出现十种不搭的组合。

const FLIP_MS = 900;           // 与 wxss 里 .dk__card / .dk__face 的 .8s 过渡对齐,多 100ms 收尾
const FAN = 3;                 // 扇面上最多摊几张(原型 d.cards.slice(0, 3))

/* 几张牌 → 各自摆在扇面哪一格 */
const SLOTS = { 1: ['c'], 2: ['l2', 'r2'], 3: ['l', 'c', 'r'] };

const THEMES = ['var(--pk-embed-bg, #0b6adc)', 'var(--lk-card, #d99a16)', 'var(--lk-pop, #c5372f)'];   /* ds-ok 卡池底色固定轮转;R3-2 主题内取外观 底 / 卡面 / 浮层色,不再饱和蓝黄红 */

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const motion = require('../../../../utils/motion.js');
const art = require('./art.js');

/** 第几张 → 什么底色。按顺序轮转,不按内容猜 —— 同一张卡每次抽到必须同色。 */
function themeFor(index) {
  const i = Number(index);
  return THEMES[((i >= 0 ? i : 0) % THEMES.length)];
}

/** 扇面上摆哪几张:线上尽量从第一张还没翻的牌起摆 3 张(靠近末尾时连着前面翻开过的一起摆,翻开的朝上,点了看详情);
 *  预览(商家明牌)摆前 3 张,同样盖着,点了才翻。返回 deck 下标数组。 */
function fanOf(deck, preview) {
  const n = (deck || []).length;
  if (!n) return [];
  let start = 0;
  if (!preview) {
    const firstBack = deck.findIndex((c) => c.opened === false);
    start = Math.max(0, Math.min(firstBack >= 0 ? firstBack : n, n - FAN));
  }
  const out = [];
  for (let i = start; i < n && out.length < FAN; i++) out.push(i);
  return out;
}

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    show: { type: Boolean, value: false },
    deckName: { type: String, value: '' },
    /* 商家预览用的一副明牌。每张 { id, title, body } —— 预览没有服务端,
       牌面本来就是商家自己写的,不存在保密问题。 */
    cards: { type: Array, value: [] },
    /* 线上走这三个:**盒子里有什么服务端不下发**,只给「一共能抽几次」和
       「已经抽到的是什么」。给了 items 这个玩法就没了 —— 抽之前就看得见。 */
    drawn: { type: Array, value: [] },
    drawCount: { type: Number, value: 0 },
  },
  data: {
    /* ⚠️ 渲染用的列表必须换个键名。observer 监听 cards 又在里面写 cards
       会自己触发自己,死循环把运行时打挂 —— 截图跑到这一张 DevTools 直接断连,
       控制台一条错都没有。同一个坑在 qa / 猜图 / 扫码 上已经踩过一次,这里又犯。 */
    deck: [],
    bg: THEMES[0],
    picked: -1,         // 扇面上点中的那一张(deck 下标);-1 = 还没点
    detailOn: false, detail: { title: '', body: '' },
  },
  observers: {
    'show, cards, drawn, drawCount': function (show) {
      if (!show) return;
      this._active = 0;
      const cards = this.data.cards || [];
      if (cards.length) {
        this._deck = cards.map((c, i) => ({
          id: c.id || ('c' + i), title: c.title || '', body: c.body || '',
          tag: c.tag || '这一关', opened: true,
          // 图案按卡序生成:同一张卡每次抽到必须同图同色
          art: art.artFor(i),
        }));
      } else {
        /* 线上这条:没翻开的牌是**盖着的** —— 牌面写着「?」而不是真标题,
           因为真标题此刻还没抽出来,服务端也不会提前给。 */
        const got = this.data.drawn || [];
        const total = Math.max(this.data.drawCount || 0, got.length, 1);
        this._deck = [];
        for (let i = 0; i < total; i++) {
          const one = got[i];
          this._deck.push({
            id: one ? (one.id || ('d' + i)) : ('back' + i),
            title: one ? (one.label || '') : '?',
            body: one ? (one.content || '') : '',
            tag: one ? '这一关' : '还没翻开',
            opened: !!one,
            art: art.artFor(i),
          });
        }
        // 停在下一张还没翻的牌上,不用玩家自己滑过去
        this._active = Math.max(0, got.length - 1);
      }
      const card = this._deck[this._active];
      const detailOn = !cards.length && !!card && card.opened;
      this._preview = !!cards.length;
      this.setData({ bg: themeFor(this._active), picked: -1, detailOn,
        detail: detailOn ? { title: card.title, body: card.body } : { title: '', body: '' } });
      this._layout();
    },
  },
  lifetimes: { detached() { this._clear(); } },
  methods: {

    _clear() {
      if (this._flipTimer) { clearTimeout(this._flipTimer); this._flipTimer = null; }
    },

    /** 扇面:可见的牌带位置类 dk__card--l / c / r(两张时 l2 / r2),其余不渲染;
     *  点中的那张 is-pick(居中放大翻面),同排其余 is-gone(退下)。 */
    _layout() {
      const fan = fanOf(this._deck, this._preview);
      const picked = this.data.picked;
      const list = fan.map((di, slot) => {
        const c = this._deck[di];
        const face = picked === di ? (c.opened ? ' is-face' : '') : (!this._preview && c.opened ? ' is-face' : '');
        return Object.assign({}, c, {
          di,
          cls: 'dk__card--' + SLOTS[fan.length][slot]
            + (picked < 0 ? '' : (picked === di ? ' is-pick' : ' is-gone')) + face,
        });
      });
      this.setData({ deck: list });
    },

    /* ---- 点一张:翻它 ---- */
    onPick(e) {
      const di = Number(e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.di);
      const card = this._deck && this._deck[di];
      if (!card || this.data.detailOn) return;
      if (this.data.picked >= 0 && this.data.picked !== di) return;   // 一次只翻一张;翻着的时候别的不接
      this._active = di;
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });
      /* 还盖着的牌:翻开这一下只是**请求**,抽到什么由服务端按权重定。
         客户端挑的是位置不是内容 —— 盲盒本来就是「挑哪个盒子不改变里面是什么」。
         回执到了 observer 会按 drawn 重摆并推上详情。 */
      if (card.opened === false) {
        if (this.data.picked === di) return;   // 已经在等回执,连点不重发
        this.setData({ picked: di });
        this._layout();
        this.triggerEvent('draw', { index: di });
        return;
      }
      // 「做成了」= 认下这张卡。翻开不等于通关,所以这里**不出判定屏** ——
      // 盖一张绿屏上去,玩家就读不到卡上写的任务了
      this.setData({ picked: di, bg: themeFor(di) });
      this._layout();
      this._clear();
      const open = () => {
        this._flipTimer = null;
        this.setData({ detailOn: true, detail: { title: card.title, body: card.body } });
        this.triggerEvent('drawn', { index: di, title: card.title });
      };
      if (this.data.reducedMotion) open();
      else this._flipTimer = setTimeout(open, FLIP_MS);
    },

    onCloseDetail() {
      this.setData({ detailOn: false, picked: -1 });
      this._layout();
    },
    onClose() { this._clear(); this.triggerEvent('close'); },
  },
});
