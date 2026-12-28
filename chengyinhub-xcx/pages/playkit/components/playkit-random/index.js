// cy-playkit-random · 抽卡
//
// 2026-12-07 原型 → 正式(业主规则「按钮,不要滑动」;原型 games.js random 胜出):
// 三张盖着的牌摊成一把扇子,**点哪张翻哪张** —— 不再左滑换一张、右滑翻开。
// 选中的那张移到正中、放大、翻到正面「任务」,其余两张退下;0.9s 后「完成卡上的任务后继续」+ 继续
// (原型 setTimeout 900 → api.ok)。原来那张推上来的详情页原型里没有:卡面自己就写着任务。
//
// ★ 抽哪一张、卡池里有什么,由服务端定。整池发到客户端等于把后面的卡提前给了,
// 而且本地随机数玩家改得动。这里收到的 cards 是服务端允许玩家看到的那几张。
// 线上点一张只是**请求**(draw 事件,带位置),翻出来的内容是服务端回执里的 drawn。
//
// 底色不给商家配,按卡池顺序轮转:颜色一放开,一副卡池里会出现十种不搭的组合。

const { ms } = require('../../utils/motion-scale.js');   // 慢放钩子
const FLIP_MS = 900;           // 与 wxss 里 .dk__card / .dk__face 的 .8s 过渡对齐,多 100ms 收尾
const FAN = 3;                 // 扇面上最多摊几张(原型 d.cards.slice(0, 3))

/* 几张牌 → 各自摆在扇面哪一格 */
const SLOTS = { 1: ['c'], 2: ['l2', 'r2'], 3: ['l', 'c', 'r'] };


const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkInline = require('../../utils/gk-inline.js');
const gkResult = require('../../utils/gk-result.js');
const { toList } = require('../../utils/kit-list.js');

const OK_TEXT = '完成卡上的任务后继续';   // 原型 api.ok 那一句

/** 第几张 → 什么底色。按顺序轮转,不按内容猜 —— 同一张卡每次抽到必须同色。 */

/** 扇面上摆哪几张:线上从刚翻开的那张(或第一张还没翻的)起摆 3 张,靠近末尾时连着前面的一起摆;
 *  预览(商家明牌)摆前 3 张,同样盖着,点了才翻。返回 deck 下标数组。 */
function fanOf(deck, preview, active) {
  const n = (deck || []).length;
  if (!n) return [];
  let start = 0;
  if (!preview) {
    const firstBack = deck.findIndex((c) => c.opened === false);
    const from = active >= 0 && deck[active] && deck[active].opened ? active : (firstBack >= 0 ? firstBack : n);
    start = Math.max(0, Math.min(from, n - FAN));
  }
  const out = [];
  for (let i = start; i < n && out.length < FAN; i++) out.push(i);
  return out;
}

/** 原型 gameApi:判对 = 彩色抖点波(台面 ring(false)),判错 = 红波(台面 nudge());波由台面画,这里只报一声 */
function stageWave(comp, bad) { gkResult.judge(comp, bad); }

function setStageVerdict(comp, verdict) {
  const stage = comp && typeof comp.selectComponent === 'function' ? comp.selectComponent('#cy-play-stage') : null;
  if (!stage || typeof stage.setData !== 'function') return;
  if (stage.data && stage.data.verdict === verdict) return;
  stage.setData({ verdict });
}

Component({
  behaviors: [reducedMotionBehavior, gkInline],
  properties: {
    show: { type: Boolean, value: false },
    deckName: { type: String, value: '' },
    /* 商家预览用的一副明牌。每张 { id, title, body } —— 预览没有服务端,
       牌面本来就是商家自己写的,不存在保密问题。 */
    cards: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    /* 线上走这两个:**盒子里有什么服务端不下发**,只给「一共能抽几次」和
       「已经抽到的是什么」。给了 items 这个玩法就没了 —— 抽之前就看得见。 */
    drawn: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    drawCount: { type: Number, value: 0 },
    // 抽牌请求确定失败(页面 +1):点中的那张放回去,能再点(原来卡在翻着的样子)
    failureSeq: { type: Number, value: 0, observer(v) {
      if (this._failureSeq === v) return;
      this._failureSeq = v;
      if (!v || !this._waiting) return;
      this._waiting = false; this._tapped = null; this._pinFan = null;
      this.setData({ picked: -1 });
      this._layout();
    } },
  },
  data: {
    full: false,
    /* ⚠️ 渲染用的列表必须换个键名。observer 监听 cards 又在里面写 cards
       会自己触发自己,死循环把运行时打挂。 */
    deck: [],
    fold: null,
    front: null, canCycle: false, paper: 0,
    picked: -1,         // 扇面上点中的那一张(deck 下标);-1 = 还没点
    more: false,        // 还有盖着的、还能再翻
    gres: null,
    idleRest: false,
  },
  observers: {
    'show, cards, drawn, drawCount': function (show) {
      if (!show) { this._failureSeq = 0; setStageVerdict(this, ''); this._clear(); this._signature = ''; this._waiting = false; this._tapped = this._pinFan = null; return; }
      const signature = JSON.stringify([this.data.drawCount, this.data.drawn, this.data.cards]);
      if (signature === this._signature) return;
      this._signature = signature;
      this._active = 0;
      const cards = toList(this.data.cards);
      if (cards.length) {
        this._deck = cards.map((c, i) => ({
          id: c.id || ('c' + i), title: c.title || '', body: c.body || '',
          opened: true,
        }));
      } else {
        /* 线上这条:没翻开的牌是**盖着的** —— 真标题此刻还没抽出来,服务端也不会提前给。 */
        const got = toList(this.data.drawn);
        const total = Math.max(this.data.drawCount || 0, got.length, 1);
        this._deck = [];
        for (let i = 0; i < total; i++) {
          const one = got[i];
          this._deck.push({
            id: one ? (one.id || ('d' + i)) : ('back' + i),
            title: one ? (one.label || '') : '?',
            body: one ? (one.content || '') : '',
            opened: !!one,
          });
        }
        this._active = Math.max(0, got.length - 1);
      }
      const waited = this._waiting; this._waiting = false;
      /* 服务端把抽到的牌记在第 N 张(按抽的次序),玩家点的却是扇面上某个位置。盖着的牌长得都一样,
         把抽到的那张换到玩家点的那个位置上、扇面不动 —— 不然点中间那张,翻开的却在左边。 */
      const tap = this._tapped; this._tapped = null;
      const pin = this._pinFan; this._pinFan = null;
      if (waited && tap != null && tap !== this._active && this._deck[tap] && this._deck[this._active]
          && this._deck[tap].opened === false && this._deck[this._active].opened) {
        const t = this._deck[tap]; this._deck[tap] = this._deck[this._active]; this._deck[this._active] = t;
        this._active = tap;
      }
      this._fixedFan = waited && pin && pin.indexOf(this._active) >= 0 ? pin : null;
      const card = this._deck[this._active];
      const detailOn = !cards.length && !!card && card.opened;
      this._preview = !!cards.length;
      this.setData({ picked: detailOn ? this._active : -1, more: false });
      this._layout();
      if (!detailOn) { this._clear(); gkResult.reset(this); setStageVerdict(this, ''); return; }
      // 回执里有翻开的牌:点中的那张翻过来;刚点的那一下等它翻完(0.9s)再给结果,重进页面直接给(不震)
      this._clear();
      const done = () => { this._flipTimer = null; this._settle(!waited); };
      // 原型 setTimeout(…, 900) 从点下去那一刻算:回执路上用掉的时间扣掉
      if (waited && !this.data.reducedMotion) this._flipTimer = setTimeout(done,
        this.data.gkInl ? Math.max(0, ms(FLIP_MS) - (Date.now() - (this._tapAt || 0))) : ms(FLIP_MS));
      else done();
    },
  },
  lifetimes: {
    created() { this._mounting = true; },
    attached() {
      const owner = this.selectOwnerComponent && this.selectOwnerComponent();
      this._mounting = false;
      if (owner && owner.data.kit && !owner.data.inline && !owner.data.carol) this.setData({ full: true });
      else if (this.data.more) this._settle(true);
      this.onIdleWake();
    },
    detached() { clearTimeout(this._idleT); this._idleT = null; this._clear(); gkResult.clearTimers(this); } },
  pageLifetimes: {
    hide() { clearTimeout(this._idleT); this._idleT = null; if (!this.data.idleRest) this.setData({ idleRest: true }); },
    show() { this.onIdleWake(); },
  },
  methods: {
    onIdleWake() {
      clearTimeout(this._idleT);
      if (this.data.idleRest) this.setData({ idleRest: false });
      this._idleT = setTimeout(() => { this._idleT = null; if (!this.data.idleRest) this.setData({ idleRest: true }); }, 12000);
    },

    _clear() {
      clearTimeout(this._foldTimer);
      if (this.data.fold) this.setData({ fold: null });
      if (this._flipTimer) { clearTimeout(this._flipTimer); this._flipTimer = null; }
    },

    /** 卡翻好了:结果一句 + 继续;还有盖着的就多给一颗「再翻一张」。 */
    _settle(silent) {
      const more = !this._preview && (this._deck || []).some((c) => c.opened === false);
      this.setData({ more });
      if (more && (this.data.full || this._mounting)) return;
      gkResult.ok(this, OK_TEXT, { silent });
      setStageVerdict(this, 'win');
      if (!silent) stageWave(this, false);
    },

    /** 扇面:可见的牌带位置类 dk__card--l / c / r(两张时 l2 / r2),其余不渲染;
     *  点中的那张 is-pick(居中放大),翻开了再加 is-face(翻到正面);同排其余 is-gone(退下)。 */
    _layout() {
      const fan = this._fixedFan || fanOf(this._deck, this._preview, this.data.picked);
      const picked = this.data.picked;
      const list = fan.map((di, slot) => {
        const c = this._deck[di];
        const face = picked === di && c.opened ? ' is-face' : '';
        return Object.assign({}, c, {
          di,
          cls: 'dk__card--' + SLOTS[fan.length][slot]
            + (picked < 0 ? '' : (picked === di ? ' is-pick' : ' is-gone')) + face,
        });
      });
      const choices = this._deck.reduce((out, c, di) => {
        if (this._preview || !c.opened) out.push(Object.assign({ di }, c));
        return out;
      }, []);
      this._choices = choices;
      this.setData({ deck: list, canCycle: choices.length > 1,
        front: list.find(c => c.di === picked) || choices.find(c => c.di === this._active) || choices[0] || null });
    },
    onCycle() {
      if ((!this.data.canCycle && !this.data.full) || this.data.picked >= 0 || !this.data.show) return;
      const choices = this._choices;
      const next = (choices.findIndex(c => c.di === this.data.front.di) + 1) % choices.length;
      const fold = this.data.full && !this.data.reducedMotion
        ? { paper: this.data.paper, front: this.data.front } : null;
      clearTimeout(this._foldTimer);
      this.setData({ front: choices[next], paper: (this.data.paper + 1) % 3, fold });
      if (fold) this._foldTimer = setTimeout(() => this.setData({ fold: null }), ms(920));
    },
    onTouch(e) { this._start = e.touches[0]; },
    _width() { return (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowWidth * 214 / 390; },
    onCancel() { this._start = null; },
    onSwipe(e) {
      const a = this._start, b = e.changedTouches[0];
      this.onCancel();
      if (!a || !b) return;
      const dx = Math.abs(b.clientX - a.clientX);
      if (dx > Math.abs(b.clientY - a.clientY) && dx > this._width() * .22) this.onCycle();
    },

    /* ---- 点一张:翻它 ---- */
    onPick(e) {
      const di = Number(e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.di);
      const card = this._deck && this._deck[di];
      if (!card) return;
      if (this.data.picked >= 0) return;   // 一次只翻一张;翻着 / 翻开着的时候别的不接(再翻一张走按钮)
      if (this.data.full && (!this.data.show || !this.data.front || this.data.front.di !== di)) return;
      this._active = di;
      /* 还盖着的牌:翻开这一下只是**请求**,抽到什么由服务端按权重定。
         客户端挑的是位置不是内容。回执到了 observer 会按 drawn 重摆、翻面、给结果。 */
      if (card.opened === false) {
        this._waiting = true;
        this._tapAt = Date.now();
        this._tapped = di;
        this._pinFan = (this.data.deck || []).map((c) => c.di);
        this.setData({ picked: di });
        this._layout();
        this.triggerEvent('draw', { index: di });
        return;
      }
      // 预览明牌:直接翻,0.9s 后给结果(原型 setTimeout 900)
      this.setData({ picked: di });
      this._layout();
      this._clear();
      const open = () => {
        this._flipTimer = null;
        this._settle(false);
        this.triggerEvent('drawn', { index: di, title: card.title });
      };
      if (this.data.reducedMotion) open();
      else this._flipTimer = setTimeout(open, ms(FLIP_MS));
    },

    /** 「再翻一张」:收起翻开的那张,回到扇面 */
    onCloseDetail() {
      this._clear();
      gkResult.reset(this);
      setStageVerdict(this, '');
      this._fixedFan = null;
      this.setData({ picked: -1, more: false });
      this._layout();
    },
    // 「继续」与退出同一个出口:宿主收起玩法
    onClose() { this._signature = ''; this._waiting = false; this._tapped = this._pinFan = null; this._clear(); setStageVerdict(this, ''); this.triggerEvent('close'); },
  },
});
