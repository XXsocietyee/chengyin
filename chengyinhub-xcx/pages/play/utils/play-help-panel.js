'use strict';
// UG-05/06/07/08/09 提示阶梯面板(G-PACK /api/play/help*)。
//
// ★ 服务端事实驱动控件:GET /api/play/help 返回 enabled=false(没有 hintLadder)时本面板不出现,
//   旧「看提示 / 揭示答案」入口一字不动;enabled=true 时只用这里,新旧入口互斥,不会双扣。
// ★ 每层三态:免费 / 消耗 N 积分 / 不可用;已解锁的层是「重看」,不弹扣费确认。
// ★ 本局剩余免费次数只显示服务端 remainingFreeUses;没下发就不显示计数器(未知不是 0)。
// ★ 使用与跳过都带 requestId,发出前先落盘;结果未知时「继续核对」用同一个号(服务端只回放原结果),永不换号。
// ★ 跳过只在服务端给出可用的 SKIP 层时出现,单独放在面板最底下一行;确认写明「这一关记 0 分」,成功不放庆祝动画。
// ★ F01 逐级:服务端也拒越级(LEVEL_OUT_OF_ORDER),这里置灰只是提前告诉玩家;跳过不受顺序限制。
// ★ 分数明细只搬服务端 helpReceipt;NOT_SCORED 显示「本题不计分」,绝不写 0 分;积分与解谜分分开列。
const { id } = require('./orient-score-view.js');
const modal = require('../../../utils/modal.js');
const motion = require('../../../utils/motion.js');
const { holdAccelerometer } = require('../../../utils/play-shake.js');
const morph = require('../../../utils/morph-success.js');

const BASE = '/api/play/help';
const PENDING_KEY = 'play-help-pending:v1';
// POOL_TRIM(F03 字母池):去掉 N 个干扰字;回包 content 是一句文字(如「已去掉 3 个干扰字」),候选字要重读会话视图才少。
const TYPE_LABEL = { TEXT: '文字提示', IMAGE: '图片提示', LETTER: '首字', DIGIT: '一个数字', ANSWER: '答案', SKIP: '跳过，继续剧情', POOL_TRIM: '去掉干扰字' };
const LUCK_WAIT_MS = 9000;   // 掷骰局:总控 8 秒没等到就自己提示,这边随后松开按钮
const RENDERABLE = ['TEXT', 'IMAGE', 'LETTER', 'DIGIT', 'ANSWER', 'POOL_TRIM'];

const data = { helpPanel: { show: false, enabled: false, nodeId: '',
  freeLeft: null, rows: [], skip: null, notice: '', receipt: { lines: [] }, receiptOpen: false, receiptError: '', busy: false,
  // qx-u3 morph:busyLevel = 正在解锁的那一层(行尾收成转圈),doneLevel = 刚解锁、正在亮勾的那一层
  busyLevel: null, doneLevel: null,
  // 充能解锁提示:免费提示去除冷冰冰的二次确认弹窗,可选摇一摇或轻点光球充能至 100%
  hintChallenge: null,
  charge: null } };

const ok = body => body && Number(body.code) === 200;
const definitive = body => body && !body.httpFail && !body.netFail && /^4\d\d$/.test(String(body.code));
const nonNegInt = value => Number.isSafeInteger(value) && value >= 0;

function newRequestId() {
  let rand = '';
  while (rand.length < 16) rand += Math.random().toString(36).slice(2);
  return ('h' + Date.now().toString(36) + rand).slice(0, 40);
}

/** 服务端层列表 → 行。顺序就是作者顺序;前一层(非跳过)没解锁的层置灰,标「需先看上一层」。 */
function project(view) {
  if (!view || view.enabled !== true || !Array.isArray(view.layers)) return { enabled: false, rows: [], skip: null, freeLeft: null, hintChallenge: null };
  const rootChallenge = view.hintChallenge && typeof view.hintChallenge === 'object' ? view.hintChallenge : null;
  const rows = [];
  let skip = null;
  let previousUnlocked = true;
  view.layers.forEach(layer => {
    if (!layer || !Number.isSafeInteger(layer.level) || layer.level <= 0) return;
    const type = String(layer.type || '');
    if (type === 'SKIP') {
      if (layer.usable === true) skip = { level: layer.level };
      return;
    }
    const known = RENDERABLE.includes(type);
    const usable = known && layer.usable === true;
    const unlocked = layer.unlocked === true;
    const gated = usable && !unlocked && !previousUnlocked;
    const cost = nonNegInt(layer.costPoints) ? layer.costPoints : null;
    let state = 'unavailable';
    if (usable && unlocked) state = 'review';
    else if (usable && gated) state = 'gated';
    else if (usable && layer.locked === true) state = 'locked';   // r17 #9:ANSWER 级先试一次或到站满 90 秒,解锁秒数由服务端给
    else if (usable && layer.free === true) state = 'free';
    else if (usable && cost != null && cost > 0) state = 'cost';
    else if (usable && cost === 0) state = 'free';   // 作者明确标 0 = 免费,不消耗共享次数
    // 2026-12-07 原型 hints.js「用幸运值换提示」:后端通道在层上标 costUnit: 'LUCK' 才换单位;没标照旧是积分(价格永远由服务端给)
    const unit = layer.costUnit === 'LUCK' ? '点幸运值' : '积分';
    const label = TYPE_LABEL[type] || '提示', tag = String(layer.tag || '').trim();   // r17 Test B:服务端 tag 跟类型名一样时不再拼一遍(「答案 · 答案」)
    rows.push({ level: layer.level, type, label, tag: tag === label ? '' : tag, state, cost: state === 'cost' ? cost : 0, unit,
      answer: type === 'ANSWER',
      action: { review: '重看', gated: '需先看上一层', free: layer.freeReason === 'ARRIVAL' ? '到站免费' : '免费', cost: cost + ' ' + unit, unavailable: '暂不可用', locked: layer.lockText }[state],
      hintChallenge: layer.hintChallenge || rootChallenge || null,
      content: null, contentType: '', charge: '', pending: false, error: '' });
    if (layer.freeReason === 'DICE') rows[rows.length - 1].dice = true;   // 掷骰局:宠物送的、幸运换的免费
    previousUnlocked = unlocked;
  });
  const freeLeft = nonNegInt(view.remainingFreeUses) ? view.remainingFreeUses : null;
  const a = view.hintReady || {};
  // r17 #10:hintReadyAfter 到了只让入口脉动,永不自动打开;方向(找不到地方)免费、与提示分开
  return { enabled: rows.length > 0 || !!skip, rows, skip, freeLeft, hintChallenge: rootChallenge, ready: a.ready, readyAfter: a, direction: (view.direction || {}).available };
}

/** 首次解锁的确认文案:收费写价格,答案再写「这一站记 0 分」(价格永远在扣之前出现)。 */
function confirmText(row) {
  const price = row.state === 'cost' ? '查看将消耗 ' + row.cost + ' ' + (row.unit || '积分') : '';
  return row.answer ? (price ? price + '，' : '') + '这一站记 0 分' : price;
}

/** helpReceipt → 明细行。只搬服务端数;缺明细只给净分与「明细待补」,不补 0 行。 */
function receiptView(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const lines = [];
  const notScored = raw.scoreState === 'NOT_SCORED';
  const num = value => Number.isFinite(value) ? value : null;
  if (raw.skipped === true) lines.push({ k: '本题', v: '跳过 · 记 0 分 · 辅助完成' });
  else if (raw.assisted === true) lines.push({ k: '本题', v: '揭示答案，未自行解出' });
  if (notScored) lines.push({ k: '解谜分', v: '本题不计分' });
  else {
    if (num(raw.baseScore) != null) lines.push({ k: '本题解谜分', v: String(raw.baseScore) });
    if (num(raw.bonus) != null && raw.bonus !== 0) lines.push({ k: '加成', v: '+' + raw.bonus });
    if (num(raw.helpDeduction) != null && raw.helpDeduction !== 0) lines.push({ k: '提示扣分', v: '-' + raw.helpDeduction });
    if (num(raw.skipDeduction) != null && raw.skipDeduction !== 0) lines.push({ k: '跳过扣分', v: '-' + raw.skipDeduction });
    if (raw.wrongDeduction > 0) lines.push({ k: '答错扣分', v: '-' + raw.wrongDeduction });
    if (num(raw.netScore) != null) lines.push({ k: '本题得分', v: String(raw.netScore) });
  }
  if (num(raw.pointsCharged) != null && raw.pointsCharged > 0) lines.push({ k: '提示消耗积分', v: String(raw.pointsCharged) });
  const levels = Array.isArray(raw.levels) ? raw.levels : null;
  if (levels) levels.forEach(row => {
    if (!row || !Number.isSafeInteger(row.level)) return;
    lines.push({ k: '第 ' + row.level + ' 层 · ' + (TYPE_LABEL[row.type] || '提示'),
      v: row.free === true ? '免费' : (Number.isFinite(row.pointsCharged) ? row.pointsCharged + ' 积分' : '') });
  });
  if (!levels && !notScored) lines.push({ k: '明细', v: '明细待补' });
  return { lines };
}

function chargeLine(use) {
  if (!use || !Number.isFinite(use.chargedPoints) || use.chargedPoints <= 0) return '';
  return '消耗 ' + use.chargedPoints + ' 积分' + (Number.isFinite(use.balanceAfter) ? ' · 余 ' + use.balanceAfter : '');
}

/** 提示阶梯挂在哪一站:故事里正开着玩法(advancedPlay + kit)时是那一站,否则是任务页的 game。 */
function helpNodeId(state) {
  const advanced = state && state.advancedPlay;
  if (advanced && advanced.show && advanced.node && state.playKit && state.playKit.kit) return id(advanced.node.nodeId);
  // routes16 五轮(模拟器 9914501 st7 留言站):玩法开着但没有内嵌 playKit(弹层自己画)、也没有老任务页时,本站就是开着的这个玩法;
  // 以前落到空串 → 不读阶梯、「跳过这一关」发 nodeId "" 被 400
  return id(state && state.game && state.game.nodeId) || (advanced && advanced.show && advanced.node ? id(advanced.node.nodeId) : '');
}

function methods(send) {
  const panel = {
    _helpCapture() {
      const app = typeof getApp === 'function' ? getApp() : null;
      return { owner: String(app && app.getUserID ? app.getUserID() || '' : ''), runId: id((this._routeState || {}).sessionId),
        nodeId: helpNodeId(this.data), epoch: this._helpEpoch || 0 };
    },
    _helpCurrent(c) {
      const now = this._helpCapture();
      return !this._playDisposed && c.owner && c.owner === now.owner && c.runId === now.runId && c.nodeId === now.nodeId
        && c.epoch === now.epoch;
    },
    _helpSet(patch) {
      const next = Object.assign({}, this.data.helpPanel, patch), dice = this._runPanels;
      if (dice) next.rows = dice.mod.pay(next.rows, this._helpDice());
      this.setData({ helpPanel: next });
    },
    /* 掷骰局:这一站能不能用宠物送的、幸运换的;没开的主题 _runPanels 一直是空 */
    _helpDice() { const dice = this._runPanels; return dice ? dice.mod.hint(dice.run, this._helpCapture().nodeId) : null; },
    /** 这一站现在能拿几分:读服务器的结算明细,读不到就不写 */
    _helpNow(c) {
      return send(BASE + '/receipt', 'GET', { runId: c.runId, nodeId: c.nodeId }).then(body => ok(body) ? body.data : null, () => null)
        .then(raw => { if (this._runPanels && this._helpCurrent(c)) this._helpSet({ now: this._runPanels.mod.score(raw) }); });
    },
    /** 用 1 点幸运值:扣和给都由服务器定,新的一局状态回来、阶梯重读成免费以后才去看 */
    tapHelpLuck(e) {
      const level = Number(e.currentTarget.dataset.level), row = this.data.helpPanel.rows.find(item => item.level === level), dice = this._helpDice();
      if (!dice || !row || !row.luck || row.luck.off || row.pending || this.data.helpPanel.busy || this._luckJob || typeof this.onDiceAct !== 'function') return;
      this._stopHintCharge();
      this._luckJob = { c: this._helpCapture(), level, swaps: dice.swaps, timer: setTimeout(() => this._luckFree(), LUCK_WAIT_MS) };
      this._helpSet({ busy: true, busyLevel: level, notice: '', charge: null });
      this.onDiceAct({ type: 'hint', payload: { stop: dice.stop } });
    },
    _luckFree() {
      if (!this._luckJob) return;
      clearTimeout(this._luckJob.timer); this._luckJob = null;
      if (!this._playDisposed) this._helpSet({ busy: false, busyLevel: null });
    },
    /** 每次拿到新的一局状态:换成了就接着看那一条 */
    _luckSettle() {
      const job = this._luckJob, dice = this._helpDice();
      if (job.paid) return null;   // 已经在接着看了
      if (!dice || dice.swaps <= job.swaps || !this._helpCurrent(job.c)) { this._luckFree(); return null; }
      clearTimeout(job.timer);
      job.paid = true;
      return this.loadHelpCounter(job.c, true).then(() => {
        this._luckFree();
        const row = this.data.helpPanel.rows.find(item => item.level === job.level);
        if (this._helpCurrent(job.c) && row && row.dice && row.state === 'free') return this._helpUse(row, false);
      });
    },
    _helpPendingAll() {
      try { const all = wx.getStorageSync(PENDING_KEY); return all && typeof all === 'object' ? all : {}; } catch (e) { return null; }
    },
    // L02-079: 本人别的局留下的待核对号不再有用(那一局的面板打不开了),打开面板时清掉
    _helpPrune(c) {
      const all = this._helpPendingAll();
      if (!all || !c.owner || !c.runId) return;
      let changed = false;
      Object.keys(all).forEach(key => {
        const parts = key.split('|');
        if (parts[0] === c.owner && parts[1] !== String(c.runId)) { delete all[key]; changed = true; }
      });
      if (!changed) return;
      try { wx.setStorageSync(PENDING_KEY, all); } catch (e) { /* 清不掉下次再清 */ }
    },
    _helpPendingKey(c, action, level) { return [c.owner, c.runId, c.nodeId, action, level || 0].join('|'); },
    _helpRemember(c, action, level, requestId) {
      const all = this._helpPendingAll();
      if (!all) return false;
      all[this._helpPendingKey(c, action, level)] = requestId;
      try {
        wx.setStorageSync(PENDING_KEY, all);
        return (this._helpPendingAll() || {})[this._helpPendingKey(c, action, level)] === requestId;
      } catch (e) { return false; }
    },
    _helpForget(c, action, level) {
      const all = this._helpPendingAll();
      if (!all) return;
      delete all[this._helpPendingKey(c, action, level)];
      try { wx.setStorageSync(PENDING_KEY, all); } catch (e) { /* 留着只会让下次沿用同号,仍安全 */ }
    },
    /** 进入任务页时读一次;没有阶梯就什么都不改,旧提示入口照旧。 */
    loadHelpLadder() {
      this._helpEpoch = (this._helpEpoch || 0) + 1;
      const c = this._helpCapture();
      this._helpSet({ show: false, enabled: false, rows: [], skip: null, freeLeft: null, receipt: { lines: [] }, receiptOpen: false,
        notice: '', receiptError: '', busy: false, nodeId: c.nodeId });
      if (this.data.isPreview || this.data.isMock || !c.runId || !c.nodeId) return Promise.resolve(false);
      return send(BASE, 'GET', { runId: c.runId, nodeId: c.nodeId }).then(body => {
        if (!this._helpCurrent(c)) return false;
        if (!ok(body)) { this._helpSet({ enabled: false }); return false; }   // 读不到 = 不出新面板,旧入口照旧
        const view = project(body.data);
        if (body.data && (id(body.data.runId) !== c.runId || id(body.data.nodeId) !== c.nodeId)) return false;
        this._helpSet(Object.assign({ enabled: view.enabled }, view));
        if (view.enabled) this.setData({ canHint: false, canReveal: false });   // 新旧入口互斥
        this._helpArmReady(c, view);
        return view.enabled;
      }).catch(() => false);
    },
    /** r17 #10:到站满 idleSec 秒、或答错满 wrong 次(服务端事实)时入口脉动;只改 ready,不打开面板。 */
    _helpArmReady(c, v) {
      const a = v.readyAfter || {};
      clearTimeout(this._helpReadyTimer);
      if (!v.ready && a.sinceArrivalSec >= 0) this._helpReadyTimer = setTimeout(() => this._helpCurrent(c) && this._helpSet({ ready: true }), (a.idleSec - a.sinceArrivalSec) * 1e3);
    },
    noteHelpWrong(w) { if (w >= (this.data.helpPanel.readyAfter || {}).wrong) this._helpSet({ ready: true }); },
    /** r17 #10「找不到地方」:方向免费,不走提示阶梯、不扣分;打开地图导航到本站。 */
    openHelpDirection() {
      const s = (this.data.nodes || []).find((x) => x && id(x.nodeId) === this._helpCapture().nodeId);
      if (s && s.lat) wx.openLocation({ latitude: +s.lat, longitude: +s.lng, name: s.name, scale: 17 });
    },
    openHelpPanel() {
      const c = this._helpCapture();
      // routes16 五轮:面板里装的是别的站(或空)的阶梯 → 先按本站重读,读到再开;本站没有阶梯就不开
      if (!c.nodeId) return;
      if (String(this.data.helpPanel.nodeId) !== c.nodeId) return this.loadHelpLadder().then((on) => { if (on) this.openHelpPanel(); });
      if (!this.data.helpPanel.enabled) return;
      // 原型 hintPop:t = 这一站的站名(不是玩法标题)
      const stop = (this.data.nodes || []).find((n) => n && id(n.nodeId) === c.nodeId);
      this._helpSet({ show: true, notice: '', title: (stop && stop.name) || '' });
      this._helpPrune(c);
      const pending = this._helpPendingAll() || {};
      if (typeof this._stageEvent === 'function') this._stageEvent('hint_open', c.nodeId);   // CG-01-P2-9
      // 重进后仍有未核对的原请求:行上直接标「结果待确认」,只给「继续核对」。
      const rows = this.data.helpPanel.rows.map(row => Object.assign({}, row,
        { pending: !!pending[this._helpPendingKey(c, 'use', row.level)] }));
      this._helpSet({ rows, skipPending: !!pending[this._helpPendingKey(c, 'skip', 0)] });
      if (this._runPanels) this.loadHelpCounter(c);   // 掷骰局:小游戏可能刚送了一条,打开时重读
    },
    closeHelpPanel() { this._stopHintCharge(); this._helpSet({ show: false, charge: null }); },
    _stopHintCharge() {
      // AU-B9:放手而不是直接 stopAccelerometer —— 摇球 / 硬币 / 骰子还握着同一个传感器时不能把它关死
      const release = this._hintChargeAccel;
      this._hintChargeAccel = null;
      if (typeof release === 'function') release();
      this._hintChargeRow = null;
      this._hintChargeContext = null;
      const cur = this.data && this.data.helpPanel && this.data.helpPanel.charge;
      if (cur && cur.active) {
        this._helpSet({ charge: Object.assign({}, cur, { active: false }) });
      }
    },
    _startHintCharge(row, c) {
      this._stopHintCharge();
      const kitChallenge = (this.data.playKit && this.data.playKit.kit && this.data.playKit.kit.hintChallenge)
        || (this.data.advancedPlay && this.data.advancedPlay.node && this.data.advancedPlay.node.advancedConfig && this.data.advancedPlay.node.advancedConfig.hintChallenge)
        || null;
      const challenge = (row && row.hintChallenge) || (this.data.helpPanel && this.data.helpPanel.hintChallenge) || kitChallenge || null;
      const rawTarget = challenge && (challenge.target != null ? challenge.target : challenge.targetTaps);
      const targetTaps = Number(rawTarget) > 0
        ? Math.min(12, Math.floor(Number(rawTarget)))
        : 6;
      const prompt = (challenge && challenge.prompt) || ('摇一摇手机或轻点光球 ' + targetTaps + ' 次充能');
      this._hintChargeRow = row;
      this._hintChargeContext = c;
      this._hintChargeLastShake = 0;
      this._helpSet({ charge: { active: true, level: row.level, label: row.label, progress: 0, taps: 0, targetTaps, target: targetTaps, prompt } });
      if (typeof wx !== 'undefined' && typeof wx.onAccelerometerChange === 'function') {
        const handler = (res) => {
          const cur = this.data.helpPanel && this.data.helpPanel.charge;
          if (!cur || !cur.active) return;
          const x = Number(res && res.x) || 0, y = Number(res && res.y) || 0, z = Number(res && res.z) || 0;
          const mag = Math.sqrt(x * x + y * y + z * z);
          const now = Date.now();
          if (mag >= 1.85 && now - (this._hintChargeLastShake || 0) >= 260) {
            this._hintChargeLastShake = now;
            this.tapHintChargeOrb();
          }
        };
        // AU-B9:走共用的引用计数(utils/play-shake.js holdAccelerometer);拿不到传感器时轻点光球是退路
        this._hintChargeAccel = holdAccelerometer(wx, handler);
      }
    },
    tapHintChargeOrb() {
      const charge = this.data.helpPanel && this.data.helpPanel.charge;
      const row = this._hintChargeRow;
      const c = this._hintChargeContext;
      if (!charge || !charge.active || !row) return;
      const taps = charge.taps + 1;
      const target = charge.targetTaps || 6;
      const progress = Math.min(100, Math.round((taps / target) * 100));
      motion.haptic({ type: 'light',   // 原型 hints.js:17 每点一下 vibrate(8),满格也一样
        reducedMotion: !!(this.data && this.data.reducedMotion) });
      if (progress >= 100) {
        this._stopHintCharge();
        this._helpSet({ charge: null });
        if (!c || this._helpCurrent(c)) this._helpUse(row, false);
        return;
      }
      this._helpSet({ charge: Object.assign({}, charge, { taps, progress }) });
    },
    cancelHintCharge() {
      this._stopHintCharge();
      this._helpSet({ charge: null });
    },
    tapHelpRow(e) {
      const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
      const level = Number(ds.level);
      const row = this.data.helpPanel.rows.find(item => item.level === level);
      if (!row || this.data.helpPanel.busy) return;
      if (row.pending) return this._helpUse(row, true);
      // L02-078: 已经显示着内容的「重看」不再发一次 /use 和计数回读
      if (row.state === 'review' && row.content) return;
      if (row.state === 'review') return this._helpUse(row, false);
      if (row.state !== 'free' && row.state !== 'cost') return;
      const c = this._helpCapture();
      if (row.dice && row.state === 'free') return this._helpUse(row, false);   // 掷骰局送的、换的:不用再充能
      // 真机 1219(K6):只有作者配了充能挑战才充能;免费提示一点就开
      const go = () => (row.state === 'free' && row.hintChallenge ? this._startHintCharge(row, c) : this._helpUse(row, false));
      if (row.state === 'free' && !row.answer) return go();
      // r17 #9:收费的先写明价格;看答案(免费也问)再写明「这一站记 0 分」,确认后才扣、带 confirmZeroScore。
      modal.show({ title: row.label, content: confirmText(row), confirmText: '查看', success: res => { if (res.confirm && this._helpCurrent(c)) go(); } });
    },
    _helpUse(row, recovering) {
      const c = this._helpCapture();
      if (!c.nodeId) return;
      const all = this._helpPendingAll();
      if (!all) { this._helpSet({ notice: '本机存储不可用，暂不提交' }); return; }
      const requestId = all[this._helpPendingKey(c, 'use', row.level)] || newRequestId();
      if (!this._helpRemember(c, 'use', row.level, requestId)) { this._helpSet({ notice: '无法保存原请求，暂不提交' }); return; }
      const patchRow = (patch, extra) => this._helpSet(Object.assign({ busy: false, busyLevel: null, rows: this.data.helpPanel.rows.map(item =>
        item.level === row.level ? Object.assign({}, item, patch) : item) }, extra));
      this._helpSet({ busy: true, busyLevel: row.level, notice: '' });
      // r17 #9:ANSWER 行只有确认过才走到这里(核对重发是同一次已确认的动作)
      return send(BASE + '/use', 'POST', { runId: c.runId, nodeId: c.nodeId, level: row.level, action: 'HELP', requestId, confirmZeroScore: row.answer || undefined }).then(body => {
        if (!this._helpCurrent(c)) return;
        if (ok(body) && body.data && body.data.level === row.level && typeof body.data.content === 'string') {
          this._helpForget(c, 'use', row.level);
          // qx-u3 morph:内容随回包立即写入,行尾先亮勾停一拍(doneLevel),之后内容才浮出来(fresh → cy-rise-in)。
          // 重看(已解锁)不再亮勾;减动效 hold=0 直接出内容。
          const hold = row.state === 'review' ? 0 : morph.holdFor();
          patchRow({ pending: false, error: '', state: 'review', action: '重看', content: body.data.content,
            contentType: body.data.type, charge: chargeLine(body.data), fresh: hold > 0 }, { doneLevel: hold ? row.level : null });
          if (hold) {
            morph.cancel(this);
            this._morphTimer = setTimeout(() => {
              this._morphTimer = null;
              if (this._helpCurrent(c) && this.data.helpPanel.doneLevel === row.level) this._helpSet({ doneLevel: null });
            }, hold);
          }
          // F03:去掉干扰字记在服务端本局状态里,重读一次会话视图(与交卷后同一个读口),候选字才少下来
          if (body.data.type === 'POOL_TRIM') this._helpRefreshSession();
          return this.loadHelpCounter(c);
        }
        if (definitive(body)) {
          this._helpForget(c, 'use', row.level);
          patchRow({ pending: false, content: null,
            error: body.reasonCode === 'POINTS_INSUFFICIENT' ? '积分不足，本层未解锁' : (body.msg || '本层暂不可用') });
          return;
        }
        patchRow({ pending: true, error: '结果待确认' });
      }).catch(() => { if (this._helpCurrent(c)) patchRow({ pending: true, error: '结果待确认' }); });
    },
    /** 重读正开着的高级玩法会话视图(advanced-game 的 refreshState);没有玩法组件时什么都不做。 */
    _helpRefreshSession() {
      const game = typeof this._advancedGameComponent === 'function' ? this._advancedGameComponent() : null;
      if (game && typeof game.refreshState === 'function') game.refreshState();
    },
    /** 用完一层后重读剩余免费次数与各层状态;不本地减次数。 */
    loadHelpCounter(c, quick) {
      return send(BASE, 'GET', { runId: c.runId, nodeId: c.nodeId }).then(body => {
        if (!this._helpCurrent(c) || !ok(body)) return;
        const view = project(body.data);
        const byLevel = {};
        this.data.helpPanel.rows.forEach(row => { byLevel[row.level] = row; });
        const rows = view.rows.map(row => {
          const old = byLevel[row.level] || {};
          return Object.assign(row, { content: old.content || null, contentType: old.contentType || '', charge: old.charge || '', fresh: !!old.fresh }, this._runPanels && { pending: !!old.pending, error: old.error || '' });
        });
        this._helpSet({ rows, skip: view.skip, freeLeft: view.freeLeft });
        if (this._runPanels && !quick) return this._helpNow(c);
      }).catch(() => {});
    },
    tapHelpSkip() {
      const panelState = this.data.helpPanel;
      if (!panelState.skip || panelState.busy) return;
      if (panelState.skipPending) return this._helpSkip();
      const c = this._helpCapture();
      modal.show({ title: '跳过这一站', content: '这一站记 0 分', confirmText: '跳过', confirmColor: '#E5484D', /* ds-ok: 上线波次原型逐值(装饰 / 品牌色块) */
        success: res => { if (res.confirm && this._helpCurrent(c)) this._helpSkip(); } });
    },
    _helpSkip() {
      const c = this._helpCapture();
      if (!c.nodeId) return;   // 不发 nodeId 空串(服务端 400「参数有误」)
      const all = this._helpPendingAll();
      if (!all) { this._helpSet({ notice: '本机存储不可用，暂不提交' }); return; }
      const requestId = all[this._helpPendingKey(c, 'skip', 0)] || newRequestId();
      if (!this._helpRemember(c, 'skip', 0, requestId)) { this._helpSet({ notice: '无法保存原请求，暂不提交' }); return; }
      this._helpSet({ busy: true, notice: '' });
      return send(BASE + '/skip', 'POST', { runId: c.runId, nodeId: c.nodeId, requestId }).then(body => {
        if (!this._helpCurrent(c)) return;
        if (ok(body) && body.data && body.data.skipped === true) {
          this._helpForget(c, 'skip', 0);
          this._helpSet({ busy: false, skipPending: false, skip: null,
            receipt: receiptView(body.data.helpReceipt) || { lines: [] }, receiptOpen: true });
          if (typeof this.onHelpSkipped === 'function') this.onHelpSkipped(c.nodeId, body.data);
          return;
        }
        if (definitive(body)) {
          this._helpForget(c, 'skip', 0);
          this._helpSet({ busy: false, skipPending: false, notice: body.msg || '本题暂不能跳过' });
          return;
        }
        this._helpSet({ busy: false, skipPending: true, notice: '结果待确认' });
      }).catch(() => { if (this._helpCurrent(c)) this._helpSet({ busy: false, skipPending: true, notice: '结果待确认' }); });
    },
    /** routes16 P1(prod 会话 130 节点 9913322):跳过回执 skipped=true 时服务端已把本站记完成、current 移到下一站;
     *  以前只有老任务页会重读,玩法站留着回执、HUD 停在 1/11、故事不往下走。现在收起玩法与面板,先读权威路线状态,
     *  再走过关同一个 onComplete(HUD / 故事续读 / 下一站),记 SKIPPED · 0 分;读不到就整页重读。 */
    _helpSkipDone(nodeId, data) {
      const node = (this.data.nodes || []).find(n => String(n.nodeId) === String(nodeId));
      if (!node || node.done || this.data.isPreview) return;
      const open = this.data.advancedPlay && this.data.advancedPlay.node && String(this.data.advancedPlay.node.nodeId) === String(nodeId);
      this.setData(Object.assign({ 'helpPanel.show': false }, open ? { advancedPlay: { show: false, node: null }, playKit: { show: false, kit: null } } : {}));
      return Promise.resolve(this.refreshRouteState())
        .then(() => this.onComplete(nodeId, Object.assign({ completionMode: 'SKIPPED', puzzleScore: 0 }, data, { helpReceipt: undefined })))
        .catch(() => this.loadData());
    },
    toggleHelpReceipt() {
      const state = this.data.helpPanel;
      if (state.receiptOpen) { this._helpSet({ receiptOpen: false }); return; }
      const c = this._helpCapture();
      this._helpSet({ receiptOpen: true, receiptError: '' });
      return send(BASE + '/receipt', 'GET', { runId: c.runId, nodeId: c.nodeId }).then(body => {
        if (!this._helpCurrent(c)) return;
        if (ok(body)) this._helpSet({ receipt: receiptView(body.data) || { lines: [] } });
        else this._helpSet({ receipt: { lines: [] }, receiptError: '结算明细暂不可用' });
      }).catch(() => { if (this._helpCurrent(c)) this._helpSet({ receipt: { lines: [] }, receiptError: '结算明细暂不可用' }); });
    },
  };
  return panel;
}

module.exports = { data, methods, helpNodeId, project, receiptView, chargeLine, confirmText, TYPE_LABEL };
