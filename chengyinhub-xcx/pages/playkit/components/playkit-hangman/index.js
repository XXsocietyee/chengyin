// cy-playkit-hangman · 逐字猜词(施工清单 UG-01;l-kits 2026-11-10 照 proto/game gp-kit-full 改成系统键盘)
//
// ★ 答案不在客户端:槽位形状(预填/空槽/分隔符)与本局已补字符都来自服务端 publicProjection。
//   组件只收集玩家补的字,交给 SUBMIT_HANGMAN {slots};对错、重建整词、别名比对全在服务端。
// 不画自定义键盘:格子下面一个输入框接系统键盘,输入什么,可编辑格按顺序填什么;点某一格 = 把光标挪到它。
// 交失败(缺槽/越界/冲突)由页面按原错误提示,本组件**不清空**玩家已填内容;服务端判「没解开」也保留已填的格子(F02),
// 下面显示服务端回的那句话(错答表命中那条或通用错答),没有才用兜底句。
// F03 字母池(inputMode === 'pool'):不用系统键盘,格子下面是服务端给的候选字(每行 7 个,用掉的置灰);
//   点候选字填进第一个空格,点已填的格子退回,可清空。状态逻辑在 utils/letter-pool.js(与打字题字符池共用);
//   提交仍是 SUBMIT_HANGMAN {slots};错答后已填的字保留(F02),不清空。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkResult = require('../../utils/gk-result.js');
const SHAKE_STEPS = 5;      // 原型 shake2:20% / 40% / 60% / 80% / 100%
const SHAKE_STEP_MS = 80;   // .4s ÷ 5
const { codePoints, hangmanPayload } = require('../../utils/playkit-questo.js');
const { stripLeadingHandMark } = require('../../utils/hand-mark.js');
const letterPool = require('../../utils/letter-pool.js');
const { startCooldown, clearCooldown } = require('../../utils/mistake-cooldown.js');
const { toList } = require('../../utils/kit-list.js');

const POP_MS = 220;   // 每填一格弹一下:过渡来回的半程(与 --cy-motion-standard 同值)

/** 可编辑格 = 非预填、非分隔符;按出现顺序编号 n(= 输入框里第几个字)。 */
function editable(slots) {
  return (slots || []).filter((s) => s.kind !== 'SEPARATOR' && s.kind !== 'PREFILLED');
}

/** 输入框文本 → 本地补字表 {槽位 i: 字}:去掉空白,按可编辑格顺序一格一字,多出来的丢掉。 */
const letters = text => codePoints(text).filter(c => c.trim());
function exceeds(slots, text) {
  const n = editable(slots).length;
  return n > 0 && letters(text).length > n;
}
function distribute(slots, text) {
  const chars = letters(text);
  const typed = {};
  editable(slots).forEach((slot, n) => { if (chars[n]) typed[slot.i] = chars[n]; });
  return typed;
}

/** 服务端槽位 + 本地补字 → 画面格子。只改可编辑格,预填与分隔符原样;可编辑格带顺序号 n。 */
function paintCells(slots, typed) {
  const edit = typed || {};
  let n = 0;
  return (slots || []).map((slot) => {
    if (slot.kind === 'SEPARATOR' || slot.kind === 'PREFILLED') return slot;
    const local = edit[slot.i];
    return Object.assign({}, slot, { n: n++, ch: local != null && local !== '' ? local : (slot.kind === 'FILLED' ? slot.ch : '') });
  });
}

/** 按分隔符把格子分成词组:一个词不被折断,词与词之间才换行(长短语也能一屏看全)。 */
/** 字格拼回整词:分隔符照写,空格子不占位 */
function doneWord(groups) {
  return (groups || []).map((g) => (g.sep ? g.sep : (g.cells || []).map((c) => c.ch || '').join(''))).join('');
}
function groupCells(cells) {
  const groups = [];
  let cur = [];
  (cells || []).forEach((cell) => {
    if (cell.kind === 'SEPARATOR') {
      if (cur.length) groups.push({ k: 'g' + cur[0].i, cells: cur });
      cur = [];
      if (cell.ch && cell.ch !== ' ') groups.push({ k: 's' + cell.i, sep: cell.ch, cells: [] });
      return;
    }
    cur.push(cell);
  });
  if (cur.length) groups.push({ k: 'g' + cur[0].i, cells: cur });
  return groups;
}

/** 第 n 个可编辑格的槽位 i;没有返回 -1。 */
function cellAt(slots, n) {
  const list = editable(slots);
  return list[n] ? list[n].i : -1;
}

/** 服务端已记下的 FILLED 格 → 输入框初值:从头连续有字的那几格(中间断了就到此为止,顺序才对得上)。 */
function initialText(slots) {
  let out = '';
  for (const slot of editable(slots)) { if (!slot.ch) break; out += slot.ch; }
  return out;
}

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    art: String,
    inline: { type: Boolean, value: false },
    show: { type: Boolean, value: false },
    title: { type: String, value: '' },
    slots: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    solved: { type: Boolean, value: false },
    display: { type: String, value: '' },
    feedback: { type: String, value: '' },
    inputMode: { type: String, value: '' },   // 'pool' = 字母池;缺省 / 'keyboard' = 系统键盘(原样)
    pool: { type: null, value: [] },          // 服务端候选字(已按本局打乱、已去掉提示移除的干扰字)
    poolShuffle: { type: Boolean, value: false },
    wrongFeedback: { type: String, value: '' },
    howto: { type: String, value: '' },
    referenceUrl: { type: String, value: '' },   // CG-10-D-3:看不清时的资料图(内容配了才有)        // CG-01-P2-5:本站填格说明(服务端没给就用通用一句)
    failureSeq: { type: Number, value: 0 },
    hintOn: { type: Boolean, value: false },   // 这一站有提示阶梯:卡里出「要个提示」
    mistakeCooldownSec: { type: Number, value: 0 },
  },
  data: { cta: '提交', stillKeys: false, keys: false, lift: 0, viewport: 0, sadPet: '', missPulse: false, won: false, fit: '', doneWord: '', groups: [], active: -1, pop: -1, typedText: '', focused: false, cursor: 0, blankCount: 0, overLimit: false, submitting: false, verdict: '', canSubmit: false,
    question: null,
    poolOn: false, poolRows: [], canClear: false, howtoOpen: false, passShown: '', wrongShown: '',
    DEFAULT_HOWTO: '一格填一个字或字母；拼音不写声调，ü 用 V 代替。',
    cooldownLeft: 0, cooldownPct: 0,
    errFade: false, errOn: false, errSeq: 0, shake: 0 },   // 判错那一块(原型 .gres.bad):2.2s 开始淡、2.7s 收掉
  pageLifetimes: {
    resize(e) {
      if (!this._keyboard()) return;
      const h = e?.size?.windowHeight || this._height();
      if (this._keyHeight) this._dock(this._keyHeight, h);
      else if (!this.data.focused) this._fullHeight = Math.max(this._fullHeight || 0, h);
    },
    hide() { if (this._keyboard()) this.onBlur(); },
  },
  observers: {
    'submitting, cooldownLeft, art'() {
      this._syncSubmit();
    },
    // 格子按同一比例收小。viewport 已扣系统缩窗，lift 只扣剩余键盘高度。
    'art, inputMode, inline, slots, viewport, lift'(art, mode, inline, slots, viewport, lift) {
      const list = toList(slots), n = list.filter(s => s.kind !== 'SEPARATOR').length;
      let fit = '';
      if (art && mode === 'keyboard' && !inline && n && n <= 6) {
        const w = typeof wx !== 'undefined' && wx.getWindowInfo?.().windowWidth || 375;
        const room = viewport ? Math.max(48, viewport - lift - 280) : w;
        const width = Math.max(1, Math.floor(Math.min(180, (620 - (list.length - n) * 60) / n - 8, room * 490 / w)));
        const height = Math.round(width * 1.52) + 'rpx';
        fit = 'width:' + width + 'rpx;height:' + height + ';line-height:' + height + ';font-size:' + Math.round(width * .57) + 'rpx;';
      }
      if (fit !== this.data.fit) this.setData({ fit });
    },
    'show, art, inline, title, inputMode, slots, solved'() {
      if (this._mounted) this._syncQuestion();
    },
    'show, art, inputMode, solved'(show, art, mode, solved) {
      const kb = !!art && mode === 'keyboard', stillKeys = kb && art.includes('still');
      if (kb !== this.data.kb || stillKeys !== this.data.stillKeys) this.setData({ kb, stillKeys });
      if (!show || !kb || solved) {
        if (this._fullHeight || this.data.keys) this.onBlur();
        this._fullHeight = 0;
        this._clearMiss();
      } else if (!this._fullHeight) this._fullHeight = this._height();
    },
    /* 原型 gameApi.bad:setTimeout(fade, 2200) / setTimeout(remove, 2700)。每判一次错重新计时;换了状态(改字 / 答对)立刻收。 */
    /* 冷却走完时字已放满(冷却中填满的)→ 这时再自动交 */
    cooldownLeft(value) { if (!value) this._autoCheck(); },
    /* FEEDBACK 1210-A:判错那一块不再跟着 verdict 走 —— 原型 .gres.bad 自己活满 2.7s,玩家接着改字它也还在(原来一改字就没了);
       每判错一次换一个 errSeq(节点重建,入场 + ✗ 重播),填进去的字抖一下(原型 .hm__k.shake2 .4s)。 */
    verdict(value) {
      if (value !== 'no') return;
      clearTimeout(this._shakeT);
      // 真机 1219:判错那句不再 2.2s 淡掉 —— 留到玩家下一次动手(改字 / 点字 / 清空,见 _dropErr)
      this.setData({ errOn: true, errSeq: this.data.errSeq + 1, shake: 0 });
      this._revealErr();   // 1219 R6 BUG-8:判错那一块一出现就推进可见范围
      if (this.data.reducedMotion || this._keyboard()) return;
      // 原型 shake2 .4s 的五段(每段 80ms,ease):-7 → 6 → -4 → 2 → 0px。本组件不加关键帧(l-kits 门禁),逐段切类走 transition;先回 0 一拍,连错两次也重抖
      const step = (k) => {
        this._shakeT = setTimeout(() => {
          this._shakeT = null;
          this.setData({ shake: k > SHAKE_STEPS ? 0 : k });
          if (k <= SHAKE_STEPS) step(k + 1);
        }, k === 1 ? 30 : SHAKE_STEP_MS);
      };
      step(1);
    },
    feedback(value) {
      const passShown = stripLeadingHandMark(value);
      if (passShown !== this.data.passShown) this.setData({ passShown });
    },
    wrongFeedback(value) {
      const wrongShown = stripLeadingHandMark(value);
      if (wrongShown !== this.data.wrongShown) this.setData({ wrongShown });
      this._revealErr();   // 作者回复晚一拍到:再推一次(同一句不重复)
    },
    failureSeq: function (value) {
      if (!value || this.data.solved || (this.data.art && value === this._failure)) return;
      this._pending = false;
      if (this.data.poolOn) {
        if (this.data.submitting) this.setData({ submitting: false });
        this._paintPool(this.data.verdict, this.data.active, -1);
        return;
      }
      const canSubmit = !this.data.overLimit && !!hangmanPayload(this._draftSlots(), this._typed, '');
      this.setData({ submitting: false, canSubmit });
    },
    'solved, show': function (solved, show) {
      if (!solved || !show) {
        if (show || this.data.art) this._hmSawOpen = show;
        return;
      }
      if (!this._hmSawOpen || this.data.reducedMotion) return;
      if (this.data.art) this._hmSawOpen = false;
      gkResult.judge(this, false);
    },
    /* VERDICT 1210-6(lead b12):「补全了：」后面要有词。服务端回执带 display 就用它;没带(旧回执 / 预览)就按字格拼出来 */
    'solved, display, groups': function (solved, display, groups) {
      const word = solved ? (display || doneWord(groups)) : '';
      if (word !== this.data.doneWord) this.setData({ doneWord: word });
    },
    'show, slots, solved, inputMode, pool': function (show, slots, solved, inputMode, pool) {
      this._syncSlots(show, slots, solved, inputMode, pool);
    },
  },
  lifetimes: {
    ready() {
      this._mounted = true;
      this._syncQuestion();
    },
    detached() {
      this._mounted = false;
      this._closed = true;
      clearTimeout(this._releaseT);
      this._keyHeight = 0;
      this._fullHeight = 0;
      clearTimeout(this._pulseT);
      clearCooldown(this); this._clearPop();
      clearTimeout(this._shakeT);
    },
  },
  methods: {
    // 同一组字格没有触发 observer 时，按已绑定的数据处理这次回执。
    slotsMiss() {
      const { show, slots, solved, inputMode, pool } = this.data;
      if (this._pending && show && !solved) this._syncSlots(show, slots, solved, inputMode, pool);
    },
    _syncSlots(show, slots, solved, inputMode, pool) { slots = toList(slots); pool = toList(pool);
      // L02-037
      if (!show) {
        this._typed = null; this._pending = false; this._pool = null; this._poolSlots = null; this._clearPop(); clearCooldown(this);
        this._freshKeyboard = true;
        clearTimeout(this._shakeT);
        if (this.data.errOn || this.data.shake) this.setData({ errOn: false, shake: 0 });
        // L02-037: 输入框和格子是两份。收起时两份都清掉，下一回打开不留上一题的字。
        this.setData({ typedText: '', verdict: '', active: -1, groups: [], focused: false, cursor: 0,
          canSubmit: false, pop: -1, overLimit: false, submitting: false, cooldownLeft: 0, cooldownPct: 0 });
        return;
      }
      const fresh = this._freshKeyboard;
      this._freshKeyboard = false;
      if (inputMode === 'pool') {
        if (fresh) { this._pool = null; this._poolSlots = null; }
        this._syncPool(slots, solved, pool);
        return;
      }
      // 同版重绘或局部属性更新不是判错。新版键盘等分发器核实本次提交的版本。
      if (this._keyboard() && this._pending && !solved && this._kbTitle === this.data.title) {
        if (this.selectOwnerComponent?.()?.data?.kit?.version == null && !this.data.failureSeq &&
            (this.data.wrongFeedback || slots.some(slot => slot.kind === 'FILLED'))) this.keyboardMiss();
        return;
      }
      if (fresh || this._kbTitle !== this.data.title) {
        if (this._keyboard()) { this._pending = false; this._dropErr(); }
        this._kbTitle = this.data.title;
        this._typed = null;
        if ((!fresh && this.data.typedText) || this.data.overLimit) this.setData({ typedText: '', verdict: '', overLimit: false });
      }
      /* 刚交过、服务端回来仍未解开:提示一句,保留已填的格子让玩家直接改(F02;服务端不给逐格对错) */
      const wrong = this._pending && !solved;
      this._pending = false;
      const draft = this._keyboard() && !solved && this._typed != null;
      const text = fresh ? initialText(slots) : (this.data.typedText || (draft ? '' : initialText(slots)));
      if (this._typed == null) this._typed = distribute(slots, text);
      if (draft) slots = this._draftSlots();
      const cells = paintCells(slots, this._typed);
      const limit = editable(slots).length;
      const overLimit = limit > 0 && letters(text).length > limit;
      this.setData({
        poolOn: false,
        groups: groupCells(cells),
        blankCount: limit,
        overLimit,
        submitting: false,
        typedText: text,
        verdict: wrong ? 'no' : (solved ? 'ok' : this.data.verdict),
        active: solved ? -1 : this.data.active,
        pop: -1,
        canSubmit: !solved && !overLimit && !!hangmanPayload(slots, this._typed, ''),
      });
      if (solved) {
        clearCooldown(this);
        if (this.data.cooldownLeft) this.setData({ cooldownLeft: 0, cooldownPct: 0 });
      } else if (wrong) {
        if (this.data.art) this.selectOwnerComponent?.()?._respond?.(false);
        this._wrongKey = this._sentKey;
        this._nudgeStage();
        startCooldown(this, this.data.mistakeCooldownSec);
      }
    },
    _syncSubmit() {
      const { submitting: busy, cooldownLeft: left, art } = this.data;
      const go = art || this._modernFallback ? '确认' : '提交';
      this.setData({ cta: busy ? '提交中…' : left ? left + 's 后可重试' : go });
    },
    _syncQuestion() {
      const d = this.data;
      const host = this.selectOwnerComponent?.()?.data;
      const modern = d.show && host?.modern === true && !host.carol;
      const modernFallback = modern && !d.art;
      const held = !!(modern && !d.inline && d.solved && d.art);
      const stage = modernFallback && d.inline && this.selectComponent?.('#cy-play-stage')?.data;
      const heading = stage?.card ? stage.cardLabel : '';
      // 与编辑页一致，优先展示作者原句。怎么填只在帮助展开时显示。
      const prompt = host?.kit?.prompt;
      const title = typeof prompt === 'string' && prompt.trim() && prompt !== heading ? prompt : d.title;
      const question = modern ? (title === heading ? '' : title) : null;
      const fallbackChanged = modernFallback !== !!this._modernFallback;
      this._modernFallback = modernFallback;
      if (fallbackChanged) this._syncSubmit();
      if (question !== d.question || held !== d.held) {
        this.setData({ question, held });
      }
    },
    _keyboard() { return !!this.data.art && this.data.inputMode === 'keyboard'; },
    _height() {
      try { return wx.getWindowInfo().windowHeight || 0; } catch (e) { return 0; }
    },
    // 键盘高度和窗口高度均为 px。安卓可能先缩窗，也可能在高度事件后才缩窗。
    _dock(height, win) {
      this._keyHeight = height;
      if (this._holding) return;
      const shrink = win ? Math.max(0, this._fullHeight - win) : 0;
      const lift = Math.max(0, height - shrink);
      const viewport = height ? win : 0;
      if (this.data.keys !== !!height || this.data.lift !== lift || this.data.viewport !== viewport) {
        this.setData({ keys: !!height, lift, viewport });
      }
    },
    onKeys(e) {
      if (this._closed || !this._keyboard() || !this.data.show || this.data.solved || this.data.submitting) return;
      const height = Math.max(0, Number(e.detail.height) || 0);
      if (this.data.focused) this._dock(height, this._height());
      else if (this._entryTouch) this._earlyHeight = height;
    },
    // 安卓可能在 touchstart 和 tap 中间先收键盘。等 tap 再排版，滑走或取消不提交。
    onConfirmDown() {
      if (!this.data.keys) return;
      clearTimeout(this._releaseT);
      this._holding = true;
    },
    onConfirmUp() {
      if (this._holding) this._releaseT = setTimeout(() => this.onConfirmCancel(), 120);
    },
    onConfirmCancel() {
      if (!this._holding) return;
      this._holding = false;
      if (this._heldBlur) this.onBlur();
      else this._dock(this._keyHeight, this._height());
    },
    _clearMiss() {
      clearTimeout(this._pulseT);
      if (this.data.sadPet || this.data.missPulse) this.setData({ sadPet: '', missPulse: false });
    },
    keyboardMiss() {
      if (!this._pending || this._closed || !this._keyboard() || !this.data.show || this.data.solved) return;
      this._pending = false;
      const host = this.selectOwnerComponent?.();
      const page = host?.selectOwnerComponent?.();
      const corner = host?.data.dice && page?._diceStage?.selectComponent('#pet');
      const still = this.data.reducedMotion || this.data.stillKeys;
      const tucked = corner && corner.tucked();
      const useCorner = this.data.inline && !tucked && corner;
      this._clearMiss();
      this.setData({
        submitting: false, canSubmit: true, verdict: 'no', missPulse: !still,
        sadPet: tucked || useCorner ? '' : require('../../utils/kit-pet.js')(host, page),
      }, () => {
        if (this._closed || !this.data.errOn || !this.data.show || this.data.solved) return;
        if (useCorner) {
          if (!still) useCorner.act?.('sad', 1800);
          return;
        }
        if (!this.data.sadPet) return;
        // quiz 首次按容器尺寸重排会把宠物停回场外，等该次测量完成后再以脚底为锚点居中。
        const seq = this.data.errSeq;
        wx.nextTick(() => {
          if (this._closed || !this.data.sadPet || seq !== this.data.errSeq) return;
          this.createSelectorQuery().select('.hm__pet').boundingClientRect().exec(([box]) => {
            if (!box || this._closed || !this.data.sadPet || seq !== this.data.errSeq) return;
            const pet = this.selectComponent('#missPet');
            if (!pet?.put) return;
            pet.put({ x: 0, near: 1 });
            if (still) pet.pose('sad', 0);
            else pet.act('sad', 1800);
          });
        });
      });
      if (!still) {
        gkResult.hapticBad(this);
        this._pulseT = setTimeout(() => this.setData({ missPulse: false }), 410);
      }
      startCooldown(this, this.data.mistakeCooldownSec);
    },
    /** 玩家又动手了:判错那一块收掉 */
    /** 1219 R6 BUG-8:判错那一块(✗ + 回复 + 清空重填)在时推卡底进可见范围;同一次判错同一句只推一回 */
    _revealErr() { if (this.data.errOn) gkResult.reveal(this, this.data.errSeq + '|' + (this.data.wrongShown || '')); },
    _dropErr() { this._clearMiss(); if (this.data.errOn) this.setData({ errOn: false }); },
    onHint() {
      if (this._keyboard() && this.data.submitting) return;
      this.triggerEvent('hint');
    },
    // 回读的 FILLED 可改，清空或删除后不能从服务器的旧字自动补回。
    _draftSlots() {
      const slots = toList(this.data.slots);
      return this._keyboard() ? slots.map(s => s.kind === 'FILLED' ? { ...s, kind: 'BLANK', ch: '' } : s) : slots;
    },
    onClearAll() {
      if (this.data.solved || this.data.submitting) return;
      this._dropErr();
      if (this.data.poolOn) { if (this.data.canClear) this.onClearPool(); return; }
      const slots = this._draftSlots();
      this._typed = distribute(slots, initialText(slots));
      this.setData({ typedText: initialText(slots), groups: groupCells(paintCells(slots, this._typed)), verdict: '', overLimit: false,
        canSubmit: false, active: cellAt(slots, 0), cursor: 0, focused: true });
    },
    onToggleHowto() { this.setData({ howtoOpen: !this.data.howtoOpen }); },
    onOpenReference() {
      const url = this.data.referenceUrl;
      if (!url) return;
      wx.previewImage({ current: url, urls: [url] });
      this.triggerEvent('reference');
    },
    _paintCells: paintCells,
    _groupCells: groupCells,
    _distribute: distribute,
    _cellAt: cellAt,
    _initialText: initialText,
    _clearPop() { if (this._popT) { clearTimeout(this._popT); this._popT = null; } },
    /** 字母池:服务端回来新的 slots / pool → 对一遍本地已放的字(错答保留;池变小退掉没了的那份)。 */
    _syncPool(slots, solved, pool) {
      const wrong = this._pending && !solved;
      this._pending = false;
      // 换了一道题(题面不同):上一题放的字不带过来;同一题的重读(交卷回执 / 去掉干扰字)才保留
      if (this._poolTitle !== this.data.title) { this._pool = null; this._poolSlots = null; this._poolTitle = this.data.title; }
      this._pool = letterPool.sync(this._pool, slots, pool, this._poolSlots);
      this._poolSlots = slots;
      this._paintPool(wrong ? 'no' : (solved ? 'ok' : this.data.verdict), -1, -1);
      if (solved) {
        clearCooldown(this);
        if (this.data.cooldownLeft) this.setData({ cooldownLeft: 0, cooldownPct: 0 });
      } else if (wrong) {
        if (this.data.art) this.selectOwnerComponent?.()?._respond?.(false);
        this._wrongKey = this._sentKey;
        this._nudgeStage();
        startCooldown(this, this.data.mistakeCooldownSec);
      }
    },
    _poolOpts() {
      return this.data.poolShuffle ? { shuffle: true, seed: this.data.title || '' } : null;
    },
    /** 字母池重画。字段写死成字面量(不拼 patch):动态 setData 门禁核不出写了哪些顶层字段。 */
    _paintPool(verdict, active, pop) {
      // 1219 R6 BUG-18:画过就钉住候选字顺序(种子带题目,题目晚到会换序),画和点都按它
      this._poolShown = letterPool.keepOrder(this._poolShown, letterPool.poolChars(toList(this.data.pool), this._poolOpts()));
      const v = letterPool.view(this._pool || letterPool.empty(), toList(this.data.slots), this._poolShown, null);
      // 只重排展示行，复用原键及其 k，避免重复字错位。
      const keys = v.rows.reduce((all, row) => all.concat(row.keys), []);
      const squareRows = [];
      for (let r = 0; r < keys.length; r += 4) squareRows.push({ r, keys: keys.slice(r, r + 4) });
      this.setData({
        squareRows,
        poolOn: true,
        groups: groupCells(v.cells),
        poolRows: v.rows,
        blankCount: letterPool.fillable(toList(this.data.slots)).length,
        overLimit: false,
        submitting: false,
        canSubmit: !this.data.solved && !!letterPool.hangmanPayload(this._pool || letterPool.empty(), toList(this.data.slots)),
        canClear: !this.data.solved && v.filled > 0,
        verdict,
        active,
        pop,
      });
    },
    _popCell(slot) {
      this._clearPop();
      if (slot < 0) return;
      this._popT = setTimeout(() => { this._popT = null; if (this.data.pop === slot) this.setData({ pop: -1 }); }, POP_MS);
    },
    /** 点候选字:填进第一个空格。已用掉的字 / 格子都满了不响应。 */
    onPickPool(e) {
      if (this.data.art && this.data.submitting) return;
      if (this.data.solved || !this.data.poolOn) return;
      const k = Number(e.currentTarget.dataset.k);
      const shown = this._poolShown;
      const res = letterPool.fill(this._pool || letterPool.empty(), toList(this.data.slots), shown || toList(this.data.pool), k, shown ? null : this._poolOpts());
      if (res.slot < 0) return;
      this._dropErr();
      this._pool = res.state;
      this._paintPool('', this.data.active, res.slot);
      this._popCell(res.slot);
      this._autoCheck();
    },
    /** 原型 KIT.hangman:最后一格填上就判,没有「提交」。字母池填满 → 自动交服务端;
     *  冷却中先不交,冷却走完再交;刚判错的同一组字不再自动重交(要先退回 / 换字)。 */
    _autoCheck() {
      if (this.data.art) return;
      if (!this.data.poolOn || this.data.solved || this.data.submitting || this.data.cooldownLeft > 0 || !this.data.canSubmit) return;
      const payload = letterPool.hangmanPayload(this._pool || letterPool.empty(), toList(this.data.slots));
      if (!payload || JSON.stringify(payload) === this._wrongKey) return;
      this.onSubmit();
    },
    /** 清空:放进去的字全部退回候选区。 */
    onClearPool() {
      if (this.data.art && this.data.submitting) return;
      if (this.data.solved || !this.data.poolOn || !this.data.canClear) return;
      this._dropErr();
      this._pool = letterPool.clear(this._pool || letterPool.empty());
      this._paintPool('', this.data.active, -1);
    },
    /** 点格子:把光标挪到它、唤起系统键盘。预填 / 分隔符不响应;点格子板空白处 = 接着往下填。
     *  字母池:点已填的格子 = 把字退回候选区。 */
    onPickCell(e) {
      if (this.data.art && this.data.submitting) return;
      if (this.data.solved) return;
      const kind = e.currentTarget.dataset.kind;
      if (kind === 'PREFILLED' || kind === 'SEPARATOR') return;
      if (this.data.poolOn) {
        const i = Number(e.currentTarget.dataset.i);
        const next = letterPool.giveBack(this._pool || letterPool.empty(), i);
        if (next === this._pool) return;
        this._dropErr();
        this._pool = next;
        this._paintPool('', this.data.active, -1);
        return;
      }
      const i = Number(e.currentTarget.dataset.i);
      const filled = codePoints(this.data.typedText).filter((c) => c.trim()).length;
      const n = i >= 0 ? Math.min(Number(e.currentTarget.dataset.n) || 0, filled) : filled;
      this.setData({ active: i >= 0 ? i : cellAt(toList(this.data.slots), filled), cursor: n, focused: true });
    },
    // 直接点输入框时，键盘高度可能先于 focus 到达。忽略后台和失焦后迟到的高度。
    onEntryDown() { this._entryTouch = true; },
    onFocus(e) {
      if (this._keyboard()) {
        if (!this.data.show || this.data.solved || this.data.submitting) return;
        const win = this._height();
        this._fullHeight = Math.max(this._fullHeight || 0, win);
        const height = e?.detail?.height || this._earlyHeight;
        this._earlyHeight = 0;
        this._entryTouch = false;
        if (height > 0) this._dock(height, win);
      }
      if (!this.data.focused) this.setData({ focused: true });
    },
    /** 键盘收起:格子退出编辑态,已补的字留着。 */
    onBlur(e) {
      if (e && this._holding) { this._heldBlur = true; return; }
      clearTimeout(this._releaseT);
      this._holding = this._heldBlur = this._entryTouch = false;
      this._earlyHeight = 0;
      this._keyHeight = 0;
      this.setData({ focused: false, active: -1, keys: false, lift: 0, viewport: 0 });
    },
    onInput(e) {
      if (this.data.art && (this.data.submitting || this.data.solved)) return;
      const slots = this._draftSlots();
      const value = String(e.detail.value || '');
      const overLimit = exceeds(slots, value);
      const typed = distribute(slots, value);
      const prev = this._typed || {};
      // 刚填上的那一格弹一下(只在多了字时;删字不弹)
      let popped = -1;
      for (const key of Object.keys(typed)) { if (typed[key] !== prev[key]) popped = Number(key); }
      this._typed = typed;
      this._dropErr();
      const cells = paintCells(slots, typed);
      const filled = Object.keys(typed).length;
      this.setData({
        groups: groupCells(cells), verdict: '',
        typedText: value,
        overLimit,
        active: cellAt(slots, filled),
        pop: popped,
        canSubmit: !this.data.submitting && !overLimit && !!hangmanPayload(slots, typed, ''),
      });
      this._popCell(popped);
    },
    onSubmit() {
      if (this.data.art && (!this.data.show || !this.data.canSubmit)) return;
      if (this.data.solved || this.data.submitting || this.data.cooldownLeft > 0) return;
      if (!this.data.poolOn && (this.data.overLimit || exceeds(toList(this.data.slots), this.data.typedText))) return;
      const payload = this.data.poolOn ? letterPool.hangmanPayload(this._pool || letterPool.empty(), toList(this.data.slots))
        : hangmanPayload(this.data.slots, this._typed, '');
      if (!payload) return;
      if (this._keyboard()) {
        if (this._pending) return;
        this._dropErr();
        this.onBlur();
      }
      this._failure = this.data.failureSeq;
      this._pending = true;
      this._sentKey = JSON.stringify(payload);
      this.setData({ submitting: true, canSubmit: false });
      this.triggerEvent('submit', payload);
    },
    onClose() { if (this._keyboard()) this.onBlur(); this.triggerEvent('close'); },
    /* 解开后的「继续」:内嵌在故事流里时没有可关的整屏,要把「继续」交给页面去收尾本站(到站打卡);
       整屏时仍是关闭(页面 closePlayKit 在 readyForBase 时同样接着走)。 */
    /** 答错:台面淡红闪一下(和其余玩法同一处 stage.nudge;2026-11-24 业主「答错轻轻闪一下红」) */
    _nudgeStage() { gkResult.judge(this, true); },
  },
});
