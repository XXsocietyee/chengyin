// cy-playkit-sort · 排序题(施工文档 R3 · 证据板)
//
// ★ 答案(answerOrder)不在客户端:服务端只下发**打乱顺序**的 items,判定也在服务端。
//   组件只做两件事:让玩家把顺序排出来、把 order 交上去。前端判对错的话,
//   抓个包就能直接看到答案,这一题当场作废。
//
// 判定回来只有**整体对错**(服务端有意不给逐位置对错 —— 逐位提示配合可重排
// 等于把答案一格格试出来)。所以判错**不逐行标红**,只出一条整体提示条并允许继续重排;
// 整体通过才逐行变绿(那意味着每一位都对)。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkResult = require('../../utils/gk-result.js');
const { startCooldown, clearCooldown } = require('../../utils/mistake-cooldown.js');
const { toList } = require('../../utils/kit-list.js');
const kitImg = require('../../utils/kit-img.js');   // r17-L21(c5 P2-1)

/** items → 本地行。就三个字段 —— 对错由 wxml 按 verdict 上色,别把答案状态混进来。 */
function paint(items) {
  return toList(items).map((it, i) => ({
    id: it.id || ('i' + i),
    label: it.label || '',
    img: kitImg.fit(it.img || '', 'thumb'), raw: it.img || '',   // r17-L21(c5 P2-1):36px 方图出 96 档缩略图
  }));
}

/** 把第 from 行搬到第 to 格。越界/原地返回原数组引用,调用方据此不再 setData。 */
function moveRow(list, from, to) {
  const rows = list || [];
  if (from === to || from < 0 || to < 0 || from >= rows.length || to >= rows.length) return rows;
  const next = rows.slice();
  const [one] = next.splice(from, 1);
  next.splice(to, 0, one);
  return next;
}

/** 通过时交上去的那份顺序,按题面签名记在模块里:倒计时等后续玩法会把本组件整个卸载再挂回来,
 *  实例字段跟着丢,回来就又画成出题时的乱序却标着「排好了」(实走 A14)。 */
const passedOrders = {};

/** 有东西可排才能提交:空列表 = 配置还没来,按钮亮着也没东西可交。 */
function canSubmit(rows) {
  return (rows || []).length > 0;
}

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    inline: { type: Boolean, value: false },   // 故事流里就地玩:过了之后往下走用故事流自己的「继续故事」,本屏不再出第二个「继续」
    show: { type: Boolean, value: false },
    prompt: { type: String, value: '' },
    items: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    lastOrder: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    attempts: { type: Number, value: 0 },
    passed: { type: Boolean, value: false },
    finished: { type: Boolean, value: false },
    lastCorrect: { type: Boolean, value: false },
    failureSeq: { type: Number, value: 0 },
    hintOn: { type: Boolean, value: false },   // 这一站有提示阶梯:卡里出「要个提示」(同问答,分发器转 hint)
    feedback: { type: String, value: '' },   // 服务端判错时带回的这一站失败回复(lastFeedback);有就写它、不淡掉
    mistakeCooldownSec: { type: Number, value: 0 },
  },
  data: {
    // ⚠️ 派生行换键名(rows),别写回被监听的 items —— 那会自触发死循环(见 playkit-observer-selfloop)
    rows: [],
    lastIdx: -1,        // rows 末行下标:WXML 不读 .length(↓ 按钮末行置灰、提交按钮可用都看它)
    verdict: '',        // '' 未判 / 'ok' 通过 / 'no' 判错
    submitting: false,
    cooldownLeft: 0,
    cooldownPct: 0,
    fbFade: false,      // 判错那句 2.2s 后淡掉(原型 api.bad)
    fbSeq: 0,           // 每一次新的判定 +1:结果块按它换键重建(原型 api.bad 先删旧行再追加新行,入场与记号都重播)
    won: false,         // 内嵌判对后收起(原型 gk-won):只留眉标、「排序全对」和结果块
  },
  observers: {
    // 1219 R6 BUG-8:判错那一块(✗ + 作者回复 / 兜底句 + 冷却条)一出现 / 换了一句就推进可见范围(同 QA,判定时那一下不够:回复与冷却条可能晚一拍到)
    'verdict, fbSeq, feedback': function (verdict, fbSeq, feedback) {
      if (verdict === 'no' || verdict === 'inc') gkResult.reveal(this, verdict + '|' + fbSeq + '|' + (feedback || ''));
    },
    failureSeq: function (value) {
      if (!value || this.data.passed || this.data.finished || !this.data.submitting) return;
      this.setData({ submitting: false });
    },
    'show, items': function (show, items) { items = toList(items);
      if (!show) { this._configSignature = ''; this._clearWon(); if (this.data.submitting || this.data.won) this.setData({ submitting: false, won: false }); return; }
      // 服务端回流会把同值的题面数组再赋一遍:题面没变就不重置台面(与停表 / typein 的签名同口径)
      const signature = JSON.stringify(items);
      if (signature === this._configSignature) return;
      this._configSignature = signature;
      this._seenAttempts = Number(this.data.attempts) || 0;   // FEEDBACK 1210-B:开局 / 重进时已有的次数只是旧状态,不是「刚判」
      // 排对过就按服务端的上一次提交顺序摆(重进页面也在);本机缓存只兜底同一会话里服务端还没回来的那一下
      const serverOrder = toList(this.data.lastOrder).length ? toList(this.data.lastOrder) : null;
      const kept = this.data.passed && (serverOrder || passedOrders[signature]);
      // 真机 1219 z23:页面回流把题面换了个写法(同一组条目)时,不把玩家排到一半的顺序打回原样、不把判错那一块吞掉
      const fresh = paint(items), prev = (this.data.rows || []).map((r) => r.id);
      const order = kept || (prev.length === fresh.length && fresh.every((r) => prev.indexOf(r.id) >= 0) ? prev : null);
      const rows = order ? order.map((id) => fresh.find((r) => r.id === id)).filter(Boolean) : fresh;
      this._clearWon();
      // 一打开就是排对过的旧视图:直接是收起的样子,不等 750ms;交过没对 = 判错那一块留着(到下一次作答)
      this.setData({ rows, lastIdx: rows.length - 1, verdict: kept ? 'ok' : (Number(this.data.attempts) > 0 && !this.data.passed ? 'no' : ''), submitting: false, won: false });
      const stage = this.selectComponent('#cy-play-stage');
      if (stage) stage.begin();
    },
    // 回执来了才画对错。FEEDBACK 1210-B:只在次数真涨了(或本实例刚交、之前没见过次数)时出判定 ——
    // 同值回流 / 重进旧视图不再震、不再扫波、不再摆 ✗(原型重开就是新的一局);每一次新的判错都重播 ✗ 与那一行(fbSeq 换键重建)
    'attempts, passed, lastCorrect': function (attempts, passed) {
      const now = Number(attempts) || 0, seen = this._seenAttempts;
      this._seenAttempts = now;
      if (!(attempts > 0)) return;
      const isNew = seen == null ? !!this._submittedOrder : now > seen;
      if (passed) {
        if (this._configSignature && this._submittedOrder) passedOrders[this._configSignature] = this._submittedOrder;
        clearCooldown(this); clearTimeout(this._fadeT);
        const fresh = isNew && this.data.verdict !== 'ok';
        if (this.data.verdict !== 'ok' || this.data.submitting || this.data.fbFade || this.data.cooldownLeft) this.setData({ verdict: 'ok', submitting: false, fbFade: false, cooldownLeft: 0, cooldownPct: 0, fbSeq: this.data.fbSeq + (fresh ? 1 : 0) });
        // 判对:台面画一次彩色点阵波 + 彩虹圈 + [15,40,25](原型 api.ok);重进已通过的旧视图不再画
        if (fresh && this._submittedOrder) gkResult.judge(this, false);
        return;
      }
      if (!isNew) {
        // 次数用完那句是状态,不是这一下的反馈:静态留着,不震不扫
        if (this.data.finished && this.data.verdict !== 'no') this.setData({ verdict: 'no', submitting: false, fbFade: false });
        else if (this.data.submitting) this.setData({ submitting: false });
        if (seen == null && !this.data.finished) startCooldown(this, this.data.mistakeCooldownSec);
        return;
      }
      clearTimeout(this._fadeT);
      this.setData({ verdict: 'no', submitting: false, fbFade: false, fbSeq: this.data.fbSeq + 1 });
      // 真机 1219:判错那句(作者的失败回复 / 兜底句)不再 2.2s 淡掉,留到下一次判定
      // 判错:重震一下 + 红波(原型 vibrate(60) + ditherWave 红);不逐行标红 —— 服务端只给整体对错
      gkResult.judge(this, true);
      if (!this.data.finished) startCooldown(this, this.data.mistakeCooldownSec);
    },
  },
  lifetimes: { detached() { clearCooldown(this); clearTimeout(this._fadeT); this._clearWon(); } },
  methods: {
    /** r17-L21:列表缩略图出错 → 这一张换回原图一次 */
    onKitImgErr(e) {
      const i = Number(((e && e.currentTarget && e.currentTarget.dataset) || {}).i); const list = this.data.rows || []; const it = list[i];
      const next = it && kitImg.fallback(it.img, it.raw);
      if (next) this.setData({ rows: list.map((row, j) => (j === i ? Object.assign({}, row, { img: next }) : row)) });
    },
    _moveRow: moveRow,
    _clearWon() { if (this._wonT) { clearTimeout(this._wonT); this._wonT = null; } },
    /** 判对后收起:刚交完的这一次等 750ms(原型),重进旧视图 / 减少动态直接收 */
    // VERDICT 1210-6(lead b12):判对后卡不收,题和作答都留着(玩完能回看);won 不再置真
    _armWon() {},

    /** 2026-12-07 原型 → 正式(业主规则「按钮,不要滑动」,原型胜出):每行右侧 ↑ / ↓ 两个按钮,
     *  点一下和上 / 下一行对调。去掉了按住拖动与「先点一行再点另一行」对调 —— 一个手势都不留。 */
    onMove(e) {
      if (this.data.verdict === 'ok' || this.data.finished) return;   // 过了就别再动;判错还要重排再交
      const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
      const i = Number(ds.i);
      const to = i + (ds.d === 'up' ? -1 : 1);
      const rows = moveRow(this.data.rows, i, to);
      if (rows === this.data.rows) return;
      // z25 真机:判错那一块(✗ + 作者回复)留到下一次判定,把「确认顺序」挤出屏外 —— 玩家一动手挪就收起,按钮回到眼前(冷却条另算)
      if (this.data.verdict === 'no') this.setData({ rows, verdict: '' });
      else this.setData({ rows });
    },

    onSubmit() {
      // 已通过 / 已结束 / 在途提交均不再交:防止连点烧次数或撞「已结束」
      if (!canSubmit(this.data.rows) || this.data.verdict === 'ok' || this.data.passed || this.data.finished || this.data.submitting || this.data.cooldownLeft > 0) return;
      this.setData({ submitting: true });
      // ★ 只报顺序,不报对错 —— 对错在服务端
      this._submittedOrder = this.data.rows.map((r) => r.id);
      this.triggerEvent('submit', { order: this._submittedOrder });
    },
    onHint() { this.triggerEvent('hint'); },
    onClose() { this._configSignature = ''; this.triggerEvent('close'); },
  },
});
