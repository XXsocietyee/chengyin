// cy-play-stage · 玩法整屏台面(原型真源:模板编辑页 v2 · playkit)
//
// 这一层管的是**每个玩法都一样的那部分**:限时条、还能错几次、开跑前的 3-2-1、
// 传感器校准、判定屏。十九个玩法各写一份的话,玩家会以为自己在玩不同的产品。
//
// 铁律都在这儿,不在各玩法里:
//   · 限时条用 setInterval 对时,**截止时刻另用 setTimeout 钉死** ——
//     只靠逐帧刷新的话,切后台就永远不会超时,等于开了个作弊口子;
//   · 3-2-1 只在开了限时的玩法出现(变色就点没有限时开关,天然不数);
//   · 一局有了结果就 markDone,之后倒计时到点不再追上来判失败 ——
//     不然答对的人等两秒会莫名其妙变成失败。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const motion = require('../../../../utils/motion.js');
const kitKind = require('../../utils/kit-kind.js');

/* ---------- 判定那一下(2026-12-08 原型 web/src/world/dither.js ditherWave,逐值移植) ----------
 * 对:一圈有序抖点(4×4 Bayer)从按下的那个控件往外扫,橙 → 红 → 品红 → 紫 → 蓝,1050ms;整块像水滴一样软软晃一下。
 * 错:同一种语言,更快(520ms)、全红、铺满整块,横向顶一下。
 * 画在台面上一张 2D canvas(1 CSS px 一格,5px 网格,和原型同),用完即卸;不加 @keyframes。减弱动态:整段不画。 */
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + .5) / 16);
const WAVE_CELL = 5;
const WAVE_MS = { ok: 1050, bad: 520 };
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
/** 一帧抖点。t ∈ [0,1];返回这一帧要画的格子 [x, y, 色] —— 纯函数,单测直接比对原型的数。 */
function waveCells(W, H, ox, oy, t, bad) {
  const cols = Math.ceil(W / WAVE_CELL), rows = Math.ceil(H / WAVE_CELL);
  const maxR = Math.max(Math.hypot(ox, oy), Math.hypot(W - ox, oy), Math.hypot(ox, H - oy), Math.hypot(W - ox, H - oy));
  const bw = bad ? Math.max(160, maxR * .95) : Math.max(90, maxR * .5);
  const e = 1 - Math.pow(1 - t, 2.2), R = e * (maxR + bw), out = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const cx = i * WAVE_CELL + WAVE_CELL / 2, cy = j * WAVE_CELL + WAVE_CELL / 2, u = (R - Math.hypot(cx - ox, cy - oy)) / bw;
    if (u <= 0 || u >= 1) continue;
    const k = Math.pow(Math.sin(u * Math.PI), .7) * (1 - t * .35);
    if (k <= BAYER4[(i & 3) + (j & 3) * 4]) continue;
    const hue = bad ? ((356 + u * 16 + Math.sin(cy * .03) * 5) % 360) : ((38 - u * 190 + Math.sin(cx * .01 + t * 3) * 14) % 360 + 360) % 360;
    const col = u < .06 ? (bad ? '#ffd9d6' : '#fff') /* ds-ok 原型波前 */
      : bad ? 'hsl(' + hue.toFixed(0) + ',92%,' + (36 + (1 - u) * 26).toFixed(0) + '%)' : 'hsl(' + hue.toFixed(0) + ',96%,' + (58 + (1 - u) * 10).toFixed(0) + '%)';
    out.push([i * WAVE_CELL, j * WAVE_CELL, col]);
  }
  return out;
}
/** 整块软晃(原型 SPR.set + springTo(el,1,1,k,c);x / y 两根弹簧刚度不同,所以像水滴):按 1/240s 子步积分,每 1/30s 取一帧交给 this.animate。 */
function wobbleFrames(bad) {
  const k = bad ? 420 : 200, c = bad ? 13 : 9, dt = 1 / 240;
  let x = bad ? 1.03 : .985, y = bad ? .985 : 1.02, vx = bad ? -3 : 0, vy = 0;
  const frames = [{ scale: [x, y] }];
  for (let n = 1; n <= 72; n++) {
    for (let i = 0; i < 8; i++) { vx += (-k * (x - 1) - c * vx) * dt; vy += (-k * .82 * (y - 1) - c * .9 * vy) * dt; x += vx * dt; y += vy * dt; }
    if (Math.abs(x - 1) + Math.abs(y - 1) + Math.abs(vx) + Math.abs(vy) < .0015) break;
    frames.push({ scale: [Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000] });
  }
  frames.push({ scale: [1, 1] });
  frames.forEach((f, i) => { f.offset = i / (frames.length - 1); f.ease = 'linear'; });
  return { frames, ms: Math.round((frames.length - 1) * 1000 / 30) };
}

/** 剩余 / 总时长 → 条还剩多长。总时长缺失时画满,不能读成「已超时」。 */
function limitPercent(leftSeconds, totalSeconds) {
  if (!(totalSeconds > 0)) return 100;
  const left = leftSeconds > 0 ? leftSeconds : 0;
  return Math.max(0, Math.min(100, Math.round((left / totalSeconds) * 100)));
}

/** 玩法外壳抬头:沿组件宿主往上找玩家页 cy-playkit 给的 shellHead(台面 → 某个 playkit-* → cy-playkit,最多看三层)。
 *  编辑页试玩、故事流内嵌、分支弹窗的宿主都不带 shellHead ⇒ null,台面照旧。 */
function shellHeadOf(comp) {
  let owner = comp;
  for (let i = 0; i < 3; i++) {
    owner = owner && typeof owner.selectOwnerComponent === 'function' ? owner.selectOwnerComponent() : null;
    if (!owner || !owner.data) return null;
    const head = owner.data.shellHead;
    if (head && typeof head === 'object' && (head.station || head.chapter || head.lead)) return head;
  }
  return null;
}

/** 种类角标(2026-12-07 原型 gameskin.js):沿宿主往上找 cy-playkit 的 kit,认出是哪一类玩法。找不到 ⇒ '' 不画角标。 */
function kindOfHost(comp) {
  let owner = comp;
  for (let i = 0; i < 3; i++) {
    owner = owner && typeof owner.selectOwnerComponent === 'function' ? owner.selectOwnerComponent() : null;
    if (!owner || !owner.data) return '';
    const kit = owner.data.kit;
    if (kit && typeof kit === 'object' && kit.type) return kitKind.kindOf(kit);
  }
  return '';
}

/* ---------- 玩法卡框(2026-12-07 原型 games.js inlineShell + gameskin.css,kitsA 车道) ----------
 * 原型里嵌在故事流里的玩法是一张卡:眉标写玩法名、右上角种类角标、卡面颜色按外观 × 配色。
 * 先只给问答 / 推理九种(本车道);其余玩法的内嵌布局各有自己的定高 / 绝对定位,由各自车道把 type 加进 CARD_TYPES 再开。 */
const CARD_TYPES = { qa: true, hangman: true, branch: true, sort: true, match: true, classify: true, barter: true };
/* 原型 KIT_LABEL(games.js);问答按模式分三种:选项 / 文字 / 听歌识曲(有题目音频),拍照模式是拍照打卡 */
const KIT_LABEL = { hangman: '逐字猜词', branch: '分支剧情', sort: '排序', match: '连线', classify: '分类', barter: '以物换物' };
function kitLabel(kit) {
  if (!kit || !kit.type) return '';
  if (kit.type === 'qa') {
    const mode = String(kit.mode || '').toLowerCase();
    if (mode === 'shot') return '拍照打卡';
    if (mode === 'type') return '文字问答';
    return kit.audioUrl ? '听歌识曲' : '选项问答';
  }
  return KIT_LABEL[kit.type] || '';
}
/** 玩家页根上的 lookClass(look--stardust … look-palette--blue)→ 台面上的 gk-look--* gk-pal--*(gk-looks.wxss 认) */
function gkLookClass(lookClass) {
  const s = ' ' + String(lookClass || '') + ' ';
  const look = /\slook--([a-z]+)\s/.exec(s);
  if (!look) return '';
  const pal = /\slook-palette--([a-z]+)\s/.exec(s);
  return 'gk-look--' + look[1] + ' gk-pal--' + (pal ? pal[1] : 'default');
}
/** 沿宿主往上:第一层是玩法组件(inline 属性),再往上找 cy-playkit 的 kit 与玩家页的 lookClass(最多五层) */
function cardOfHost(comp) {
  let owner = comp, inline = null, kit = null, lookClass = '';
  for (let i = 0; i < 5; i++) {
    owner = owner && typeof owner.selectOwnerComponent === 'function' ? owner.selectOwnerComponent() : null;
    if (!owner || !owner.data) break;
    if (inline === null && typeof owner.data.inline === 'boolean') inline = owner.data.inline;
    if (!kit && owner.data.kit && typeof owner.data.kit === 'object' && owner.data.kit.type) kit = owner.data.kit;
    if (typeof owner.data.lookClass === 'string') { lookClass = owner.data.lookClass; break; }
  }
  const card = !!(inline && kit && CARD_TYPES[kit.type]);
  /* inl:内嵌但卡不是台面画的(「互动」组自己的 .gk)—— gk-looks.wxss 按 .gk-inl 把那张卡也接到逐外观卡面上 */
  return { card, inl: !!(inline && kit && !card), label: card ? kitLabel(kit) : '', kind: card ? kitKind.kindOf(kit) : '', look: gkLookClass(lookClass) };
}

/* 烧穿那一下的时长,与 WXSS 里 burnaway 同值;两边错开会出现「烧完了还停在黑屏上」 */
const BURN_MS = 1500;

Component({
  behaviors: [reducedMotionBehavior],
  options: { multipleSlots: false },
  properties: {
    show: { type: Boolean, value: false },
    // 玩法自己判通过(不走 win 判定屏)时由玩法给 true:整屏点一下继续,替代原来的「继续」钮(2026-11-24 业主)
    doneTap: { type: Boolean, value: false },
    backLabel: { type: String, value: '退出' },
    /* 皮肤名,逐字对应原型 .phone[data-skin=...]:estimate/guess/hidden/predict/
       bingo/draw/qa/qadark/branch;glass = 精准停表的浅色玻璃。空的落到 skin-none(问答暗版)。 */
    skin: { type: String, value: '' },
    limitSeconds: { type: Number, value: 0 },     // 0 = 不限时
    deadlineAt: { type: Number, value: 0 },       // 服务端绝对截止，仅展示并触发回读
    /* 不限时但开局也要数 3-2-1 的玩法(精准停表):它的成绩从第一毫秒起算,
       不数完就开跑等于把「还没准备好」那半秒记进成绩里。 */
    countIn: { type: Boolean, value: false },
    tries: { type: Number, value: 0 },            // 0 = 不限次数
    // 第十二轮 k8 N9:服务端已记下的失手次数。重进时剩余次数 = tries − used,以前每次重进都从满格算,多给一次
    used: { type: Number, value: 0 },
    calibrateLabel: { type: String, value: '' },  // 非空 = 开局前要校准
    calibrateMs: { type: Number, value: 1200 },
  },
  data: {
    // 状态栏高度从系统信息读,不靠 env(safe-area-inset-top):
    // 模拟器里那个 env 返回 0,退出按钮会压在状态栏时钟上(实测)。
    topPad: 44,
    /* 顶上两行各占多高(px)。原型里它们排在流里、天然把内容顶下去;我们为了让各屏
       自己刷底色改成了绝对定位,就得把这两个高度手动加进 --pk-top。 */
    contentTop: 106,
    triesTop: 106,
    limitLeft: 0,
    limitScale: 1,
    triesTotal: 0,
    triesLeft: 0,
    triesDots: [],
    countingIn: false,
    calibrating: false,
    verdict: '',
    verdictText: '',
    verdictNeutral: false,
    timedOut: false,
    // 入场(2026-10-23 主人定稿「玩法入场动效」):每次打开 0 → 1,各玩法屏的 .pe 零件按它过渡。
    // peOn 只在入场那两秒为 1,之后各零件的延时归零,别的交互不再被拖慢。
    peGo: 1,
    peOn: 0,
    // 玩法外壳抬头(utils/game-shell.js shellHead):{ station, chapter, lead, label } 或 null
    head: null,
    // 种类角标(utils/kit-kind.js):qa / reason / play / challenge / luck / scan;'' = 不画
    kind: '',
    // 玩法卡框(cardOfHost):内嵌时台面本身是一张卡,眉标 + 右上角种类角标;gkLook = 外观 × 配色类(gk-looks.wxss)
    card: false,
    cardLabel: '',
    cardKind: '',
    gkLook: '',
    gkInl: false,
    // 判定圈(原型 dither.js .dring):对 = 彩虹边亮一下,错 = 红边;只在卡框里
    ringOn: false,
    ringBad: false,
    // 抖点波(原型 ditherWave):waveOn 才挂 canvas;chroma = 文字色散那一下;wonFlash = 判对 750ms 后卡边一圈绿
    waveOn: false,
    chroma: '',
    wonFlash: false,
  },
  observers: {
    show: function (show) {
      /* 外壳抬头与 show 同一拍写进 data:第一帧就带着站名 / 引子画出来,不先空一帧再补(补的那一下就是跳动) */
      const head = show ? shellHeadOf(this) : null;
      if (head !== this.data.head) this.setData({ head });
      const kind = show && head ? kindOfHost(this) : '';
      if (kind !== this.data.kind) this.setData({ kind });
      const c = show ? cardOfHost(this) : { card: false, inl: false, label: '', kind: '', look: '' };
      if (c.inl !== this.data.gkInl) this.setData({ gkInl: c.inl });
      if (c.card !== this.data.card || c.label !== this.data.cardLabel || c.kind !== this.data.cardKind || c.look !== this.data.gkLook) {
        this.setData({ card: c.card, cardLabel: c.label, cardKind: c.kind, gkLook: c.look });
      }
      this._clearEnter();
      if (!show || this.data.reducedMotion) { if (this.data.peGo !== 1 || this.data.peOn) this.setData({ peGo: 1, peOn: 0 }); return; }
      this.setData({ peGo: 0, peOn: 1 });
      // 先让「起点」那一帧落地,再翻到 1 —— 同一帧里设的话过渡没有起点
      this._peT1 = setTimeout(() => this.setData({ peGo: 1 }), 60);
      this._peT2 = setTimeout(() => this.setData({ peOn: 0 }), 2800);
    },
    'show, deadlineAt': function (show, deadlineAt) {
      if (!show) { this._stopServerDeadline(); return; }
      if (deadlineAt > 0) this._syncServerDeadline(); else this._stopServerDeadline();
    },
    'show, tries, limitSeconds, used': function (show, tries, limitSeconds, used) {
      if (!show) { this._stopAll(); return; }
      const n = tries > 0 ? tries : 0;
      const top = this._layout(limitSeconds > 0 || this.data.deadlineAt > 0, n > 0);
      this.setData({
        contentTop: top.contentTop,
        triesTop: top.triesTop,
        triesTotal: n, triesLeft: Math.max(0, n - (used > 0 ? Math.floor(used) : 0)),
        triesDots: Array.from({ length: n }, (_, i) => i),
        // 还没开跑时条是**满**的、读数是总时长。初值留 0 的话,
        // 玩家在 3-2-1 那两秒里看到的是「限时 0s」—— 像是已经超时了
        limitLeft: this.data.deadlineAt > 0 ? Math.max(0, Math.ceil((this.data.deadlineAt - Date.now()) / 1000)) : limitSeconds > 0 ? limitSeconds : 0,
        limitScale: 1,
      });
    },
  },
  lifetimes: {
    attached() {
      try {
        const info = wx.getSystemInfoSync();
        if (info && info.statusBarHeight > 0) {
          /* topPad 是异步读回来的,读到之后那两行的位置和内容起点都要跟着重算 ——
             只 setData topPad 的话,--pk-top 还停在默认 44 那一版上。 */
          this.setData({ topPad: info.statusBarHeight });
          const top = this._layout(this.data.limitSeconds > 0 || this.data.deadlineAt > 0, this.data.triesTotal > 0);
          this.setData({ contentTop: top.contentTop, triesTop: top.triesTop });
        }
      } catch (e) { /* 读不到就用默认 44,不让一次读取失败把整屏顶掉 */ }
    },
    detached() { this._stopAll(); this._stopServerDeadline(); this._clearEnter(); if (this._ringT) { clearTimeout(this._ringT); this._ringT = null; } this._stopWave(); },
  },
  pageLifetimes: { hide() { this._stopTick(); this._stopServerDeadline(); },
    show() {
      if (this.data.show && this.data.deadlineAt > 0) this._syncServerDeadline();
      // L02-024
      if (this.data.show && this._deadline && !this._done && !this._tick && this._runTotal > 0) this._startTick(this._runT0, this._runTotal);
    } },
  methods: {
    _clearEnter() { clearTimeout(this._peT1); clearTimeout(this._peT2); },
    /* 顶上那两行谁在、谁不在,决定内容从哪儿开始。
       ⚠️ 不能写死:2026-09-16 之前限时条从来喂不到值、永远不显示,于是写死的
       `topPad + 62` 一直看着没问题;接通那天起它就正好压在题干上。 */
    _layout(hasLimit, hasTries) {
      const BASE = 62;      // 退出按钮那一行之下
      const LIMIT_H = 40;   // 限时条整行(含间距)
      const TRIES_H = 38;   // 还能错整行(含间距)
      const pad = this.data.topPad;
      const triesTop = pad + BASE + (hasLimit ? LIMIT_H : 0);
      /* ⚠️ 键名别叫 tries/content:observer 正监听属性 `tries`,返回一个同名键
         在形状上分不清「读它」还是「写它」—— 自触发 observer 门禁会判红,
         而那条门禁防的是死循环打挂运行时且一条错都不报。 */
      return {
        triesTop: triesTop,
        contentTop: triesTop + (hasTries ? TRIES_H : 0),
      };
    },

    _limitPercent: limitPercent,        // 纯算法出口,供单测
    _waveCells: waveCells,
    _wobbleFrames: wobbleFrames,
    _shellHeadOf: shellHeadOf,

    _stopServerDeadline() { if (this._serverTick) clearInterval(this._serverTick); this._serverTick = null; },
    _syncServerDeadline() {
      this._stopServerDeadline();
      const deadline = this.data.deadlineAt;
      const top = this._layout(true, this.data.triesTotal > 0);
      const tick = () => {
        const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        this.setData({ limitLeft: left, contentTop: top.contentTop, triesTop: top.triesTop });
        if (!left) {
          this._stopServerDeadline();
          if (this._reportedServerDeadline !== deadline) {
            this._reportedServerDeadline = deadline; this.triggerEvent('deadline');
          }
        }
      };
      tick();
      if (deadline > Date.now()) this._serverTick = setInterval(tick, 1000);
    },

    _stopTick() { if (this._tick) { clearInterval(this._tick); this._tick = null; } },
    _stopDeadline() { if (this._deadline) { clearTimeout(this._deadline); this._deadline = null; } },
    _stopBurn() { if (this._burn) { clearTimeout(this._burn); this._burn = null; } this._burning = false; },
    _stopAll() {
      this._stopTick(); this._stopDeadline(); this._stopBurn();
      this._done = false;
      this.setData({ countingIn: false, calibrating: false, verdict: '', verdictText: '' });
    },

    /** 开一局。校准 → 3-2-1 → 真正开跑,缺哪步跳哪步。 */
    begin(options) {
      this._done = false;
      this.setData({ verdict: '', verdictText: '', timedOut: false });
      if (options && options.immediate === true) { this._run(); return; }
      if (this.data.calibrateLabel) { this.setData({ calibrating: true }); return; }
      this._afterCalibrate();
    },
    onCalibrateTick() { this.triggerEvent('calibratetick'); },
    onCalibrated() {
      this.setData({ calibrating: false });
      this.triggerEvent('calibrated');
      this._afterCalibrate();
    },
    _afterCalibrate() {
      // 3-2-1 给限时的、以及自己要求数的那些:计时从看到题那一刻起跳的话,人还在读题就在扣秒
      if (this.data.limitSeconds > 0 || this.data.countIn) { this.setData({ countingIn: true }); return; }
      this._run();
    },
    onCountedIn() { this.setData({ countingIn: false }); this._run(); },

    _run() {
      const total = this.data.limitSeconds;
      if (total > 0) {
        const t0 = Date.now();
        this.setData({ limitLeft: total, limitScale: 1 });
        this._startTick(t0, total);
        // ★ 截止时刻单独钉死:逐拍刷新会被后台限频,只靠它就永远不会超时
        this._stopDeadline();
        this._deadline = setTimeout(() => this.failByTime(), total * 1000 + 60);
      }
      this.triggerEvent('run');
    },

    _startTick(t0, total) {
      this._runT0 = t0; this._runTotal = total;
      this._stopTick();
      const paint = () => {
        const left = Math.max(0, Math.ceil(total - (Date.now() - t0) / 1000));
        const limitScale = limitPercent(left, total) / 100;
        if (left === this.data.limitLeft && limitScale === this.data.limitScale) return;
        this.setData({ limitLeft: left, limitScale });
      };
      if (Date.now() - t0 >= 1000) paint();
      this._tick = setInterval(paint, 1000);
    },
    /** 错一次。返回是否已经用完 —— 用完由调用方决定要不要直接判负。 */
    miss() {
      if (this.data.triesTotal <= 0) return false;
      const left = Math.max(0, this.data.triesLeft - 1);
      this.setData({ triesLeft: left });
      return left === 0;
    },

    win(text, opts) {
      if (this._done) return;
      this._done = true;
      this._stopTick(); this._stopDeadline();
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });
      if (!(opts && opts.neutral)) this.ring(false);
      this.setData({ verdict: 'win', verdictText: text || '', verdictNeutral: !!(opts && opts.neutral), timedOut: false });
      this.triggerEvent('verdict', { kind: 'win' });
    },
    /** 判负。timedOut 决定屏上那两个字是「时间到」还是「失败」。 */
    fail(timedOut) {
      if (this._done) return;
      this._done = true;
      this._stopTick(); this._stopDeadline();
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });
      this.ring(true);
      this.setData({ verdict: 'fail', verdictText: '', timedOut: !!timedOut });
      this.triggerEvent('verdict', { kind: 'fail', timedOut: !!timedOut });
    },
    /* 时间到:先让屏上的内容烧掉(原型 .burning + burnaway 1.5s),烧完才出判定屏。
       直接弹判定屏的话,「时间到」这件事只剩两个字,玩家看不到它是怎么没的。
       减动效跳过这一段 —— 烧的是观感,判定不能等。 */
    failByTime() {
      if (this._done || this._burning) return this.fail(true);
      if (this.data.reducedMotion) return this.fail(true);
      this._burning = true;
      this.triggerEvent('burn');
      this._burn = setTimeout(() => { this._burn = null; this.fail(true); }, BURN_MS);
    },

    /** 答错时玩法调 stage.nudge()(2026-12-08 原型 gameApi.bad → ditherWave(box, LAST_PRESS, true)):
        全红抖点波铺过整块、横向顶一下,卡框外红圈一闪。原来的淡红闪撤掉(原型没有)。减弱动态:都不画,判错的信息仍在那一行的红上。 */
    nudge() {
      if (this.data.reducedMotion) return;
      this.ring(true);
    },

    /** 判对 / 判错那一下(原型 dither.js):抖点波 + 文字色散 + 整块软晃,卡框里再加外圈(.dring,对 = 彩虹 1.9s,错 = 红 0.7s)。
        玩法判对时调 stage.ring(false),判错调 stage.nudge();win() / fail() 自己也会带一次,400ms 内同向只画一次。 */
    ring(bad) {
      bad = !!bad;
      if (this.data.reducedMotion || !this.data.show) return;
      const now = Date.now();
      if (this._waveAt && now - this._waveAt < 400 && this._waveBad === bad) return;
      this._waveAt = now; this._waveBad = bad;
      this._wave(bad);
      if (!this.data.card) return;
      if (this._ringT) clearTimeout(this._ringT);
      if (this._wonT) { clearTimeout(this._wonT); this._wonT = null; }
      this.setData({ ringOn: true, ringBad: bad });
      /* 原型 @keyframes dring:30% 处最亮,之后淡完 —— 亮到顶就摘类,剩下交给过渡 */
      this._ringT = setTimeout(() => { this._ringT = null; this.setData({ ringOn: false }); }, bad ? 210 : 570);
      /* 原型 gameApi(won):判对 750ms 后卡收起,同时卡边一圈绿闪一下(gkFlash .9s,25% 处最亮) */
      if (!bad) this._wonT = setTimeout(() => {
        this.setData({ wonFlash: true });
        this._wonT = setTimeout(() => { this._wonT = null; this.setData({ wonFlash: false }); }, 225);
      }, 750);
    },
    /** 记下最后一次按在哪(原型 LAST_PRESS):波从那儿扫出去。只记坐标,不拦事件。 */
    onPressAt(e) {
      const t = e && e.touches && e.touches[0];
      if (t) this._press = { x: t.clientX, y: t.clientY };
    },
    _stopWave() {
      this._waveSeq = (this._waveSeq || 0) + 1;
      if (this._chromaT) { clearTimeout(this._chromaT); this._chromaT = null; }
      if (this._wonT) { clearTimeout(this._wonT); this._wonT = null; }
    },
    _wave(bad) {
      this._stopWave();
      const seq = this._waveSeq;
      const end = () => { if (seq === this._waveSeq && this.data.waveOn) this.setData({ waveOn: false }); };
      /* 文字色散(原型 dchroma .6s / dchromaBad .45s):25–30% 处最重,之后淡完 */
      this.setData({ waveOn: true, chroma: bad ? 'bad' : 'ok' });
      this._chromaT = setTimeout(() => { this._chromaT = null; this.setData({ chroma: '' }); }, bad ? 135 : 150);
      /* 整块软晃:卡框里晃卡,整屏晃内容层(台面根是 fixed,不动它) */
      if (typeof this.animate === 'function') {
        const sel = this.data.card ? '.st' : '.st__body', w = wobbleFrames(bad);
        try { this.animate(sel, w.frames, w.ms, () => { try { this.clearAnimation(sel, { scale: true }); } catch (e) { /* 节点已卸 */ } }); } catch (e) { /* 低版本基础库没有 animate:只少这一晃 */ }
      }
      if (typeof this.createSelectorQuery !== 'function') { end(); return; }
      setTimeout(() => {
        if (seq !== this._waveSeq) return;
        this.createSelectorQuery().select('.gk-wave').fields({ node: true, size: true, rect: true }).exec((res) => {
          const r = res && res[0], cv = r && r.node;
          if (seq !== this._waveSeq) return;
          if (!cv || !(r.width > 0) || !(r.height > 0)) { end(); return; }
          const W = Math.round(r.width), H = Math.round(r.height);
          cv.width = W; cv.height = H;
          const ctx = cv.getContext('2d'), p = this._press;
          const ox = p ? clamp(p.x - r.left, 0, W) : W / 2, oy = p ? clamp(p.y - r.top, 0, H) : H - 24;
          const t0 = Date.now(), dur = bad ? WAVE_MS.bad : WAVE_MS.ok;
          const raf = typeof cv.requestAnimationFrame === 'function' ? (fn) => cv.requestAnimationFrame(fn) : (fn) => setTimeout(fn, 16);
          const step = () => {
            if (seq !== this._waveSeq) return;
            const t = clamp((Date.now() - t0) / dur, 0, 1);
            ctx.clearRect(0, 0, W, H);
            const cells = waveCells(W, H, ox, oy, t, bad);
            for (let i = 0; i < cells.length; i++) { ctx.fillStyle = cells[i][2]; ctx.fillRect(cells[i][0], cells[i][1], WAVE_CELL - 1, WAVE_CELL - 1); }
            if (t < 1) raf(step); else end();
          };
          raf(step);
        });
      }, 30);
    },

    /** 判定结束(通过 / 失败 / 超时)或玩法自判完成(doneTap)后整屏点一下继续 / 退出。向外冒泡跨组件,宿主 cy-playkit 接住收起。 */
    onStageTap() {
      const verdict = this.data.verdict;
      if (verdict !== 'win' && verdict !== 'fail' && !this.data.doneTap) return;
      this.triggerEvent('verdicttap', { kind: verdict || 'done', timedOut: !!this.data.timedOut }, { bubbles: true, composed: true });
    },

    onBack() { this._stopAll(); this._stopServerDeadline(); this.triggerEvent('back'); },
  },
});
