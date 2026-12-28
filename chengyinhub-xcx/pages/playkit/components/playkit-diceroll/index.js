// cy-playkit-diceroll · 掷骰子(原型真源:模板编辑页 v2 · playkit dice)
//
// ★ 点数由服务端出。跟抛硬币同理:客户端的随机数玩家改得动,而这玩法的结果直接对应任务。
// 后端 ROLL_DICE 幂等 —— 重复提交返回第一次的点数,不重摇。
//
// 两颗那一档**只报点数和**,不对应任务:一颗才是「掷到几就做第几件事」,
// 两颗是用来分胜负的。把两颗的和拿去索引六个面会越界,那是另一个玩法。

const ROLL_MS = 900;
/* 2026-12-07 kitsC(业主:与 HTML 原型一模一样,原型 dice3d.js KIT.dice / KIT.d20 / dice3d.css .d3-*):
   六面骰 = 台面 + 「点一下骰子或按钮，把它扔出去」+「掷骰子」(→「掷出去了…」→ 大号点数,按钮收起);
   D20 自定 DC = 题面 + 普通/DC/加值 一行 + 1–20 难度线(DC 竖线,落定后涨到达成值)+ 二十面骰 +
   「按住摇骰，松手掷出」(→「摇……松手掷出」/「骰子在转…」)→ 达成值 + 「骰面 r + 加值 b = t ≥ DC n」+ 过线 / 差几点。
   点数、成败永远来自服务端(ROLL_DICE / 回执 result),这里只演。 */
const PROMPT = '点一下骰子或按钮，把它扔出去';
const HOLD_FULL_MS = 1400;
const LAND_MS = 50;   // 落定那一拍:先摆到起点(压扁 / 数字在上方),下一拍放开由 wxss 过渡弹回
/* 2026-12-08 kitsB(原型 dice3d.js KIT.dice 的收尾 + games.js gameApi.ok):落定只留大号点数;520ms 后(减少动态 120ms)
   出结果行 —— 点阵勾 +「掷到 n：任务」+「继续」,同一拍台面亮判定圈;内嵌再过 750ms 闪一圈绿、收成 眉标 +「骰子 n」+ 结果行。 */
const RESULT_MS = 520;
const RESULT_MS_RM = 120;
const WON_MS = 750;
const D20_BEAT_MS = 720;      // 原型 dice3d.js landed():beat = rm ? 120 : 720,停稳后再 finish → api.ok
const D20_BEAT_MS_RM = 120;
const FLASH_MS = 225;   // 原型 gkFlash .9s 的 25% 处是峰值(与 utils/gk-result.js 同值)
/** 结果行那一句。一颗:「掷到 n」+ 第 n 面的任务;两颗只报点数和怎么来的(不对应任务) */
function resultLine(values, faces) {
  if (!Array.isArray(values) || !values.length) return '';
  if (values.length !== 1) return values.join(' + ') + '，两颗只比大小';
  const task = taskFor(values, faces);
  return '掷到 ' + values[0] + (task ? '：' + task : '');
}
/** 难度线 1–20 的位置(百分比);加值把达成值推过 20 时贴满 */
function trackPct(n) { return Math.max(0, Math.min(100, (Number(n) - 1) / 19 * 100)); }
/** D20 结果屏那几行,只读服务端回执(result)与作者公开的 DC / 加值;成败颜色照 result.success */
function d20View(result, dc, modifier) {
  if (!result || result.total == null) return null;
  const values = Array.isArray(result.values) ? result.values : [];
  const face = Number(result.kept != null ? result.kept : values[0]) || 0;
  const total = Number(result.total) || 0, line = Number(dc) || 0, bonus = Number(modifier) || 0;
  const ok = !!result.success, crit = face === 20, fumble = face === 1, diff = total - line;
  return {
    face, total, dc: line, ok,
    op: bonus < 0 ? ' − ' : ' + ', bonus: Math.abs(bonus), cmp: total >= line ? ' ≥ ' : ' < ',
    nat: crit ? (ok && total < line ? '天然 20 · 不看点数，直接成功' : '天然 20') : fumble ? (!ok && total >= line ? '天然 1 · 手滑了，直接失败' : '天然 1 · 手滑了') : '',
    crit,
    verdict: crit && ok ? '大成功' : fumble && !ok ? '大失败' : diff > 0 ? '过线 ' + diff + ' 点' : diff === 0 ? '正好过线' : '差 ' + (-diff) + ' 点',
    fill: trackPct(total),
    // 原型 D:334-336 finish 那一句:成败只读回执 success,不在这里判
    settle: ok ? (crit ? '天然 20，大成功！' : '检定成功，' + (diff <= 0 ? '正好过线' : '过线 ' + diff + ' 点'))
      : (fumble ? '天然 1。失败了，但故事继续' : '失败了，但故事继续'),
  };
}

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const motion = require('../../../../utils/motion.js');
const judgeHaptic = require('../../utils/judge-haptic.js');
const { createShakeDetector, holdAccelerometer } = require('../../utils/play-shake.js');
const { createD20Renderer, createD6Renderer, PALETTE_FIELDS, playThud, slowMs } = require('../../utils/d20-renderer.js');
const skyStyle = require('../../utils/sky-style.js');
/* 类数组归一(与 pages/playkit/utils/kit-list.js 同一份;本组件在单测沙箱里只放行固定几个依赖,不能多 require) */
function toList(v) { if (Array.isArray(v)) return v; if (!v || typeof v !== 'object') return []; return Object.keys(v).filter((k) => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b).map((k) => v[k]); }
// 慢放(MOTION-GAMES):getApp().globalData.motionScale
const slow = (n) => (typeof slowMs === 'function' ? slowMs(n) : n);

/* 骰面点位:九宫格里哪几格有点。1 在中心、2 走对角,与真骰子一致 —— 
   随便摆的话玩家一眼看得出不对劲,虽然说不上哪儿不对。 */
const PIPS = {
  1: [0, 0, 0, 0, 1, 0, 0, 0, 0],
  2: [1, 0, 0, 0, 0, 0, 0, 0, 1],
  3: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  4: [1, 0, 1, 0, 0, 0, 1, 0, 1],
  5: [1, 0, 1, 0, 1, 0, 1, 0, 1],
  6: [1, 0, 1, 1, 0, 1, 1, 0, 1],
};

/** 点数 → 九格布尔。越界给一颗空骰子,不抛错:一次显示异常好过整屏白。 */
// L02-150: 每格带稳定的 k 作 wx:key(值只有 0/1,*this 会重复)
function pipsOf(n) {
  return (PIPS[n] || [0, 0, 0, 0, 0, 0, 0, 0, 0]).map((on, k) => ({ k, on }));
}

/** 一颗时任务 = 第 N 面;两颗时没有任务,只有点数和。 */
function taskFor(values, faces) {
  if (!Array.isArray(values) || values.length !== 1) return '';
  const face = (faces || [])[values[0] - 1];
  return face || '';
}

const sumOf = (values) => (values || []).reduce((a, b) => a + b, 0);

function setStageVerdict(comp, verdict) {
  const stage = comp && typeof comp.selectComponent === 'function' ? comp.selectComponent('#cy-play-stage') : null;
  if (!stage || typeof stage.setData !== 'function') return;
  if (stage.data && stage.data.verdict === verdict) return;
  stage.setData({ verdict });
}

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    mode: { type: String, value: 'd6' },
    dc: { type: Number, value: 10 },
    modifier: { type: Number, value: 0 },
    rollMode: { type: String, value: 'normal' },
    result: { type: Object, value: null },
    preview: { type: Boolean, value: false },
    show: { type: Boolean, value: false },
    kicker: { type: String, value: '掷到几就做第几件事' },
    faces: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    // 服务端给的点数,如 [4] 或 [5,4]。空 = 还没摇
    values: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    /* 一颗还是两颗,只按商家配置(L02-032:玩家侧切换已去掉,服务端也按配置掷)。
       ⚠️ 这是**属性**,组件内部不许写它 —— observer 监听它、内部又写它,
       会自己触发自己,死循环把运行时打挂,而且一条错都不报。
       内部要用的那份是实例上的 _count,在 _place 里同步一次。 */
    diceCount: { type: Number, value: 1 },
    /* ★ 内嵌(契约 §1.5,diceRoll 例外):故事流里直接掷的那一套构图。
       由 cy-playkit 分发器转发;整屏那套(摇一摇/点屏幕)在 inline=false 时逐字不变。 */
    inline: { type: Boolean, value: false },
  },
  data: {
    full: false,
    d20Rolling: false,
    d20Error: false,
    // 2026-12-07 六面骰画在画布上(createD6Renderer);画布起不来才回落到静态点位骰子
    d6Error: false,
    dice: [],
    rolling: false,
    throwing: false,    // 点了「掷骰子」、点数还没回来:按钮读「掷出去了…」
    sum: 0,
    // 摇之前是「怎么玩」,落定之后是「要做什么」。同一行字,两种职责;骰子还在转时不换
    sub: PROMPT,
    land: false,
    thud: false,        // 没有 this.animate 的基础库:画布压扁一拍再由过渡弹回
    done: '',           // 结果行那一句(原型 api.ok 的 msg);空 = 还没出结果行
    won: '',            // 内嵌收起后的那一行「骰子 n」(原型 gk-won__a)
    flash: false,       // 收起那一下的绿圈
    holding: false,     // D20 按住蓄力
    d20: null,          // D20 结果屏(d20View);落定才给
    d20Done: false,     // D20 结算行已出(原型 finish → api.ok:成功 ✓ + 一句,失败安静一句 —— 都是「对」的触感与彩波)
  },
  observers: {
    'show, mode, rollMode': function () { this._mountD20(); },
    'show, inline, mode': function () { this._mountD6(); },
    result: function (result) {
      if (!this._d20 || !result) return;
      clearTimeout(this._d20Timeout);
      const immediate = !this.data.d20Rolling || this.data.reducedMotion;
      try { this._d20.settle(result.values, result.kept, immediate); }
      catch (error) { this.onD20CanvasError(); }
    },
    'result, d20Rolling, d20Error': function (result, d20Rolling) {
      // 骰子停稳才读数:转着的时候不出达成值 / 过线
      const view = d20Rolling ? null : d20View(result, this.data.dc, this.data.modifier);
      if (JSON.stringify(view) !== JSON.stringify(this.data.d20)) this.setData({ d20: view });
      if (this._d20 && view) this._d20.setGold(view.crit);
      this._d20Finish(view);
    },
    'show, diceCount, inline, mode': function (show, diceCount) {
      if (!show) {
        this._offShake();
        if (this.data.mode !== 'd20') {
          this._stop(); this._stopResult(); clearTimeout(this._rollGuard);
          this._rollPending = false; this._d6Settled = null; this._pips = '';
          if (this.data.full) {
            this.setData({ sum: 0, done: '' });
            setStageVerdict(this, '');
          }
          this.setData({ rolling: false, throwing: false });
        }
        return;
      }
      if (this.data.mode === 'd20') { this._offShake(); return; }
      /* 2026-11-10 业主(round2 待定问题「摇一摇范围」):「掷骰子也可以摇晃的」——
         内嵌那套也接同一个摇一摇识别器(同阈值、同 900ms 防抖),按钮照旧是没有加速度计时的退路。
         此前 2026-09-18「走路误摇」的裁决由这次业主批复推翻;隐藏 / 关掉 / 中断后监听一律撤掉。 */
      this._onShake();
      // 换颗数要把骰子重新摆一遍,但不清掉已经摇出来的结果
      if (this.data.sum && this.data.done) setStageVerdict(this, 'win');
      if (!this.data.sum && !this.data.rolling) this._place(diceCount, []);   // 属性 → 内部 count,单向
    },
    values: function (values) { this._receiveDice(values); },
  },
  lifetimes: {
    created() { this._mounting = true; },
    /* 摇一摇就扔。与抛硬币共用同一个识别器 —— 各写一份的话阈值迟早不一样,
       而阈值不一样意味着同一个动作在两屏里一个认一个不认。 */
    attached() {
      this._mounting = false;
      const owner = this.selectOwnerComponent && this.selectOwnerComponent();
      if (this.data.mode !== 'd20' && !this.data.inline && owner && owner.data.kit && !owner.data.carol) {
        this.setData({ full: true, sum: 0, done: '' });
        this._pips = '';
        this._place(this.data.diceCount, []);
        setStageVerdict(this, '');
      } else if (this.data.mode !== 'd20' && toList(this.data.values).length) {
        this._receiveDice(this.data.values);
      }
      this._shake = createShakeDetector(() => this.onRoll());
    },
    ready() { this._d20Mounted = true; this._mountD20(); this._mountD6(); },
    detached() { this._d20Mounted = false; this._destroyD20(); this._destroyD6(); this._stop(); this._offShake(); this._stopHold(); this._stopResult(); clearTimeout(this._d20Timeout); clearTimeout(this._d20DoneT); clearTimeout(this._rollGuard); clearTimeout(this._landTimer); },
  },
  pageLifetimes: {
    hide() { this._hidden = true; this._offShake(); this._stopHold(); this._destroyD20(); this._destroyD6(); },
    show() { this._hidden = false; this._onShake(); this._mountD20(); this._mountD6(); },
  },
  methods: {
    _receiveDice(values, replay) {
      if (this._mounting) return;
      values = toList(values);
      if (this.data.mode !== 'd20' && this._rollPending && !values.length) return;
      const requested = this._rollPending;
      this._rollPending = false; clearTimeout(this._rollGuard);  // L02-142
      if (this.data.mode === 'd20') return;
      const list = (values || []).filter((n) => n >= 1 && n <= 6);
      if (this.data.full && list.length && !requested && !replay) return;
      if (list.length && this._pips === list.join(',')) return;
      this._pips = list.join(',');
      this._stop();
      this._d6Settled = null;
      if (!list.length) {
        const collapsed = !!this.data.won;
        this._stopResult();
        setStageVerdict(this, '');
        this.setData({ sum: 0, rolling: false, throwing: false, sub: PROMPT, done: '', won: '', flash: false });
        this._place(this._count || 1, []);
        if (collapsed) { this._d6Key = null; this._mountD6(); }   // 收起时画布已卸,重新开局要再挂一次
        return;
      }
      this._place(list.length, list);
      const settled = {
        line: resultLine(list, toList(this.data.faces)),
        sum: sumOf(list),
        /* 一颗时报「摇到几 → 做哪件事」;两颗只报点数和,用来分胜负,不对应任务 ——
           拿两颗的和去索引六个面会越界,那是另一个玩法。 */
        sub: list.length === 1
          ? (taskFor(list, toList(this.data.faces)) || ('掷到 ' + list[0]))
          : (list.join(' + ') + '，两颗只比大小'),
      };
      if (!requested) {
        this._stopResult();
        this.setData({ rolling: false, throwing: false, sum: settled.sum, sub: settled.sub, done: settled.line });
        if (this._d6) {
          try { this._d6.settle(list, true); } catch (error) { this.onD6CanvasError(); }
        }
        setStageVerdict(this, 'win');
        return;
      }
      /* 画布在:骰子落到服务端给的那一面,落定那一刻(onDone)再报和;减少动态效果时直接落定 */
      if (this._d6) {
        this._d6Settled = settled;
        if (!this.data.reducedMotion) this.setData({ rolling: true, sum: 0 });
        this._stop();
        try { this._d6.settle(list, !!this.data.reducedMotion); }
        catch (error) { this._d6Settled = null; this.onD6CanvasError(); this._settle(settled); }
        return;
      }
      if (this.data.reducedMotion) { this._settle(settled); return; }
      /* 字段写死成字面量,不 Object.assign:动态 setData 门禁核不出写了哪些顶层字段。
         滚动这一拍先把点数和清零 —— 骰子还在转就报和,等于结果比动作先到。 */
      this.setData({ rolling: true, sum: 0 });
      this._stop();
      this._timer = setTimeout(() => this._settle(settled), slow(ROLL_MS));
    },
    _destroyD20() {
      this._d20Key = null;
      this._d20Version = (this._d20Version || 0) + 1;
      if (this._d20) this._d20.dispose(!this._d20Mounted);
      this._d20 = null;
      clearTimeout(this._d20Timeout);
    },
    _mountD20() {
      if (!this._d20Mounted) return;
      const key = [this.data.show, this.data.mode, this.data.rollMode].join(':');
      // Parent result updates can notify unchanged properties; preserve the active animation.
      if (this._d20Key === key) return;
      this._destroyD20();
      this._d20Key = key;
      if (!this.data.show || this.data.mode !== 'd20') return;
      const version = this._d20Version;
      this.setData({ d20Rolling: false, d20Error: false });
      wx.nextTick(() => {
        const ink = skyStyle.palette(this);
        this.createSelectorQuery().select('#d20Canvas').fields(ink ? { node: true, size: true } : { node: true, size: true, computedStyle: PALETTE_FIELDS }).exec((res) => {
          if (version !== this._d20Version) return;
          const item = res && res[0];
          if (!item || !item.node || !item.width || !item.height) { this.onD20CanvasError(); return; }
          try {
            const count = this.data.rollMode === 'normal' ? 1 : 2;
            const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
            this._d20 = createD20Renderer(item.node, item.width, item.height, count, info.pixelRatio, () => {
              clearTimeout(this._d20Timeout);
              const landed = this.data.d20Rolling && this.data.result;
              this.setData({ d20Rolling: false });
              if (landed) this._land('medium', '#d20Canvas');
            }, () => this.onD20CanvasError());
            if (this._d20.setPalette) this._d20.setPalette(ink || item);
            const result = this.data.result;
            if (result) this._d20.settle(result.values, result.kept, true);
          } catch (error) { this.onD20CanvasError(); }
        });
      });
    },
    _destroyD6() {
      this._d6Key = null;
      this._d6Version = (this._d6Version || 0) + 1;
      if (this._d6) this._d6.dispose(!this._d20Mounted);
      this._d6 = null;
    },
    /** 六面骰的画布(整屏 / 内嵌各一块,同 id #d6Canvas,两套构图互斥)。已有点数就直接摆好,不重播 */
    _mountD6() {
      if (!this._d20Mounted) return;
      const key = [this.data.show, this.data.mode, this.data.inline].join(':');
      if (this._d6Key === key) return;
      this._destroyD6();
      this._d6Key = key;
      if (!this.data.show || this.data.mode === 'd20' || this.data.won) return;   // 收起后卡里没有画布
      const version = this._d6Version;
      if (this.data.d6Error) this.setData({ d6Error: false });
      wx.nextTick(() => {
        const ink = skyStyle.palette(this);
        this.createSelectorQuery().select('#d6Canvas').fields(ink ? { node: true, size: true } : { node: true, size: true, computedStyle: PALETTE_FIELDS }).exec((res) => {
          if (version !== this._d6Version) return;
          const item = res && res[0];
          if (!item || !item.node || !item.width || !item.height) { this.onD6CanvasError(); return; }
          try {
            const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
            this._d6 = createD6Renderer(item.node, item.width, item.height, this._count || 1, info.pixelRatio, () => {
              const settled = this._d6Settled;
              this._d6Settled = null;
              if (settled) this._settle(settled);
            }, () => this.onD6CanvasError());
            if (this._d6.setPalette) this._d6.setPalette(this.data.full
              ? { color: '#ffffff', borderTopColor: '#2a2540' } : ink || item);
            const list = toList(this.data.values).filter((n) => n >= 1 && n <= 6);
            if (list.length && (!this.data.full || this.data.sum)) this._d6.settle(list, true);
          } catch (error) { this.onD6CanvasError(); }
        });
      });
    },
    /** 画布坏了:落回静态点位骰子;正在等落定的那一下立刻报出来,不让按钮卡在「掷出去了…」 */
    onD6CanvasError() {
      this._destroyD6();
      this.setData({ d6Error: true });
      const settled = this._d6Settled;
      this._d6Settled = null;
      if (settled) this._settle(settled);
    },
    onRetryD6() { this._d6Key = null; this._mountD6(); },
    onD20CanvasError() {
      this._destroyD20();
      this.setData({ d20Error: true, d20Rolling: false });
    },
    onRetryD20() { this._mountD20(); },
    _stop() { if (this._timer) { clearTimeout(this._timer); this._timer = null; } },
    _onShake() {
      if (this._hidden || !this.data.show || this.data.mode === 'd20') return;
      if (this._shakeOn) return;
      // f-play V3-04:共用传感器(play-shake holdAccelerometer);内嵌与整屏同时挂着时只有最上面那份收读数
      const tick = (res) => { if (this._tick === tick && this._shakeOn && !this._hidden && this.data.show) this._shake(res); };
      this._tick = tick;
      this._release = holdAccelerometer(wx, tick);
      this._shakeOn = !!this._release;
    },
    _offShake() {
      if (!this._shakeOn) return;
      this._shakeOn = false;
      const release = this._release;
      this._release = null; this._tick = null;
      if (release) release();
    },

    _settle(settled) {
      this.setData({ rolling: false, throwing: false, sum: settled.sum, sub: settled.sub });
      // 「做成了」= 骰子停下那一刻;摇的那一下只是请求发出去了
      this._land('medium', '#d6Canvas');
      this.triggerEvent('settled', { sum: settled.sum });
      // 停一拍再出结果行(原型 setTimeout(api.ok, rm ? 120 : 520))
      this._stopResult();
      const line = settled.line || settled.sub, sum = settled.sum;
      this._resultTimer = setTimeout(() => {
        this._resultTimer = null;
        if (this.data.sum !== sum || !this.data.show) return;
        this._result(line, sum);
      }, this.data.reducedMotion ? RESULT_MS_RM : slow(RESULT_MS));
    },
    /* D20 结算(原型 dice3d.js landed → finish):停稳后停一拍(720ms,减弱动态 120ms)才出结算行,
       成败都是 api.ok —— 判对的触感 + 彩波 + 圈;成功带 ✓,失败只一句(inPlace)。重进时早就掷过的结果安静摆着,不震不扫。 */
    _d20Finish(view) {
      if (!view) {
        clearTimeout(this._d20DoneT); this._d20DoneT = null;
        setStageVerdict(this, '');
        if (this.data.d20Done) this.setData({ d20Done: false });
        return;
      }
      if (this.data.d20Done || this._d20DoneT) return;
      if (!this._d20Thrown) { this.setData({ d20Done: true }); setStageVerdict(this, view.ok ? 'win' : 'fail'); return; }
      this._d20Thrown = false;
      this._d20DoneT = setTimeout(() => {
        this._d20DoneT = null;
        if (!this.data.d20 || !this.data.show) return;
        this.setData({ d20Done: true });
        setStageVerdict(this, this.data.d20.ok ? 'win' : 'fail');
        judgeHaptic.ok(this);   // 原型 api.ok 的 [15,40,25](失败也是 api.ok)
        const stage = typeof this.selectComponent === 'function' ? this.selectComponent('#cy-play-stage') : null;
        if (stage && typeof stage.ring === 'function') stage.ring(false);
      }, this.data.reducedMotion ? D20_BEAT_MS_RM : slow(D20_BEAT_MS));
    },
    _stopResult() {
      clearTimeout(this._d20DoneT); this._d20DoneT = null;
      clearTimeout(this._resultTimer); this._resultTimer = null;
      clearTimeout(this._wonTimer); this._wonTimer = null;
      clearTimeout(this._flashTimer); this._flashTimer = null;
    },
    /** 结果行:触感 + 勾 + 一句 + 「继续」,台面亮判定圈;内嵌 750ms 后收卡 */
    _result(line, sum) {
      judgeHaptic.ok(this);   // 原型 api.ok 的 [15,40,25]
      this.setData({ done: line });
      setStageVerdict(this, 'win');
      const stage = typeof this.selectComponent === 'function' ? this.selectComponent('#cy-play-stage') : null;
      if (stage && typeof stage.ring === 'function') stage.ring(false);
      if (!this.data.inline) return;
      this._wonTimer = setTimeout(() => {
        this._wonTimer = null;
        if (this.data.sum !== sum || !this.data.done) return;
        this._destroyD6();   // 画布随 wx:if 卸掉,渲染器先停
        const flash = !this.data.reducedMotion;
        this.setData({ won: '骰子 ' + sum, flash });
        if (flash) this._flashTimer = setTimeout(() => { this._flashTimer = null; this.setData({ flash: false }); }, FLASH_MS);
      }, WON_MS);
    },
    /** 落定(不震 —— 原型震在扔出去那一下 dice3d.js:317 / :373,落地只压扁):原型 thud(骰子压扁回弹)与 d3-pop(点数从上方落下);减少动态时只留触感 */
    _land(type, canvas) {
      if (this.data.reducedMotion) return;
      // 骰子:弹簧(原型 k 300 / c 11)由 d20-renderer 采样成 this.animate 关键帧;没有 this.animate 才走 thud 类那一下
      const live = canvas === '#d20Canvas' ? this._d20 : this._d6;
      const sprung = !!live && playThud(this, canvas);
      this.setData({ land: true, thud: !sprung });
      clearTimeout(this._landTimer);
      this._landTimer = setTimeout(() => { this._landTimer = null; this.setData({ land: false, thud: false }); }, LAND_MS);
    },

    /** 画布起不来时静态点位骰子的点位(一颗或两颗,一排居中,排版交给 wxss)。
     *  ⚠️ 同一帧会被两个 observer 各调一次(show/diceCount 一次、values 一次),所以只写同步数据,不量场地。
     */
    _place(count, values) {
      const n = count === 2 ? 2 : 1;
      const dice = [];
      for (let i = 0; i < n; i++) {
        dice.push({
          i,
          /* 还没摇过时六个面朝哪由原型的初始姿态决定:ax=ay=az=0 就是 1 点朝人。
             给个空白骰子的话,这一屏开局看着像还没加载完。 */
          pips: pipsOf(values[i] || 1),
        });
      }
      // 颗数只是内部状态(wxml 不读),不走 setData(L02-032 去掉切换后)
      this._count = n;
      this.setData({ dice });
    },

    onRoll() {
      // L02-142
      if (this.data.rolling || this._rollPending || this._hidden || (this.data.mode !== 'd20' && this.data.sum)) return;
      if (this.data.full && this.data.mode !== 'd20') {
        if (!this.data.show) return;
        // 已有点数只能回看，不能再次请求或上报。
        if (toList(this.data.values).some(n => n >= 1 && n <= 6)) return this._receiveDice(this.data.values, true);
      }
      this._rollPending = true;
      clearTimeout(this._rollGuard);
      this._rollGuard = setTimeout(() => { this._rollPending = false; if (!this.data.sum) this.setData({ throwing: false }); }, 8000);
      if (this.data.mode !== 'd20') this.setData({ throwing: true });
      if (this.data.mode === 'd20') {
        if (this.data.result || this.data.d20Rolling) return;
        this._d20Thrown = true;   // 这一局里亲手掷的:结算行出来时给触感与彩波
        motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });   // 原型 throwNow():vibrate(20)
        if (this._d20) {
          this.setData({ d20Rolling: true });
          // Also covers reduced-motion mode, which deliberately schedules no animation frames.
          this._d20Timeout = setTimeout(() => this.setData({ d20Rolling: false }), 8000);
          try { this._d20.roll(this.data.reducedMotion); }
          catch (error) { this.onD20CanvasError(); }
        }
      } else {
        motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });   // 原型 roll():vibrate(20) —— 扔出去那一下
        if (this._d6) {
          try { this._d6.roll(this.data.reducedMotion); }
          catch (error) { this.onD6CanvasError(); }
        }
      }
      this.triggerEvent('roll', { diceCount: this._count || 1 });
    },
    /* ---------- D20 按住摇骰(原型 dice3d.js d20Game:按住蓄力 1.4s,松手掷出;轻点 / 读屏也能掷) ---------- */
    _canHold() { return this.data.mode === 'd20' && !this.data.result && !this.data.d20Rolling && !this._rollPending; },
    onHoldStart() {
      if (!this._canHold()) return;
      this._holdAt = Date.now();
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'light' });   // 原型 pointerdown vibrate(8)
      this.setData({ holding: true });   // 蓄力条由 wxss 过渡画(1.4s 线性),按住期间不再逐帧 setData
      this._holdTimer = setInterval(() => {
        if (this._d20) this._d20.charge(Math.min(1, (Date.now() - this._holdAt) / slow(HOLD_FULL_MS)), this.data.reducedMotion);
      }, 60);
    },
    _stopHold() { if (this._holdTimer) clearInterval(this._holdTimer); this._holdTimer = null; this._holdAt = 0; },
    onHoldEnd() {
      if (!this._holdAt) return;
      this._stopHold();
      this.setData({ holding: false });
      this._released = Date.now();     // 紧跟着的那次 tap 是同一下,不算第二掷
      this.onRoll();
    },
    onRollTap() {
      if (this._released && Date.now() - this._released < 500) return;
      this.onRoll();
    },
    onClose() { this._offShake(); this._destroyD20(); this._destroyD6(); this._stop(); this._stopHold(); this._stopResult(); setStageVerdict(this, ''); this.triggerEvent('close'); },
  },
});
