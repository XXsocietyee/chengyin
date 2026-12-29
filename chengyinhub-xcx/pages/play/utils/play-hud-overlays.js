'use strict';
// 文档二 L5(原型 A p-story / p-tools / p-char / p-score / p-finish,原型 B B6–B9 / X8):
// 状态栏第二行(前 3 项属性)、「…」里的我的角色 / 本局用时 / 当前得分 / 联系主办、
// 盖在游玩页上的全屏角色卡与本局成绩。只读现有接口:
//   GET  /api/play/character?topicId              角色卡(开局冻结值)
//   GET  /api/orient/scoring/session/{id}         本局得分、维度、公示截止
//   GET  /api/orient/scoring/session/{id}/leaderboard  本场排名
//   POST /api/orient/scoring/dispute              成绩争议(局终后公示期内,理由 1–500 字)
const character = require('../../../utils/user-character.js');
const scoreView = require('./orient-score-view.js');
const { clock } = require('./play-board-view.js');
const { toTimestamp, chinaParts } = require('../../../utils/datetime.js');
const { itemArtFor } = require('./item-art.js');
const { clickMixin } = require('./play-lazy.js');
const overlayActs = clickMixin(() => require.async('../../../subpackagePass/play/utils/play-hud-overlays-acts.js'), [
  'onHudCharTap', 'openCharOverlay', '_charView', '_charProg', '_charYou', 'onCharAct',
  'loadSessionStats', 'loadPlayContact', 'openScoreOverlay', '_countScore',
  'disputeScore', 'callPlayContact', 'openBoardFromTools', 'appealArrivalFromSheet',
]);

// 服务端说过「暂未开放」的,这一局(账号 + 局号)不再问;记在进程里,离开再进也不问。
const shut = Object.create(null);
const SCORING_OFF = ['ORIENT_SCORING_DISABLED', 'ORIENT_SCORING_NOT_APPLICABLE'];
/** 带 res = 记一笔;返回这一局的计分是不是没开 */
function scoringOff(owner, sessionId, res) {
  const key = owner + ':' + sessionId;
  if (res && SCORING_OFF.includes(res.errorCode || res.err)) shut[key] = true;
  return shut[key] === true;
}

// 状态栏第二行:按注册表顺序取前 3 项(服务端已按 sortOrder 下发)
function hudAttrs(card) {
  return card && Array.isArray(card.attributes) ? card.attributes.slice(0, 3) : [];
}

function initial(name) {
  const text = String(name || '').trim();
  return text ? text[0] : '';
}

// 章节结算 RPG 小结:同一 .finsheet__grid 三格 —— 进度钟(走满写「已满」)在前,动量在后
function rpgCells(card) {
  const rpg = card && card.rpg;
  if (!rpg) return [];
  const cells = rpg.clocks.map(row => ({ key: 'clock:' + row.key, icon: 'clock', label: row.label,
    value: row.value >= row.max ? '已满' : row.value + '/' + row.max }));
  if (rpg.momentum) cells.push({ key: 'momentum', icon: 'route', label: '动量', value: rpg.momentum.value + '/' + rpg.momentum.max });
  return cells.slice(0, 3);
}

/* r17-L16 §8 进度钟常驻顶栏:每个钟一圈分段环(utils/wxs/ring.wxs,一段 = 一格)+ 「值/格」 */
function hudClocks(card) {
  const rows = (card && card.rpg && card.rpg.clocks) || [];
  return rows.map(c => ({ key: c.key, label: c.label, t: c.value + '/' + c.max,
    segs: Array.from({ length: Math.min(c.max, 12) }, (_, i) => ({ on: i < c.value })) }));
}

function points(centi) {
  const text = scoreView.integer(centi);
  if (!text) return '';
  const value = Number(text) / 100;
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}


function stamp(value) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string' || !value) return NaN;
  return toTimestamp(value);
}

function deadline(value) {
  const at = stamp(value);
  if (!Number.isFinite(at)) return '';
  const d = chinaParts(at), pad = v => (v < 10 ? '0' : '') + v;
  return d.month + '月' + d.day + '日 ' + pad(d.hours) + ':' + pad(d.minutes);
}

const DIMENSION_LABEL = { TASK: '到达节点', PUZZLE: '解谜', BONUS: '奖励', PENALTY: '处罚', ADJUSTMENT: '调整' };

// 本局成绩:breakdown(scoring/session) + 榜单(可缺)→ 全屏结算画面
function scoreScreen(raw, board, extras) {
  if (!raw || !scoreView.id(raw.sessionId) || !scoreView.integer(raw.totalCenti)) return null;
  const ended = [1, 2].includes(Number(raw.status));
  const timeline = Array.isArray(raw.timeline) ? raw.timeline : [];
  const rows = [];
  Object.keys(DIMENSION_LABEL).forEach(key => {
    const centi = raw.byDimension && scoreView.integer(raw.byDimension[key]);
    if (!centi || centi === '0') return;
    const count = timeline.filter(row => row && row.dimension === key).length;
    const value = points(centi);
    rows.push({ key, label: DIMENSION_LABEL[key] + (key === 'TASK' && count > 1 ? ' × ' + count : ''),
      value: (value[0] === '-' ? '' : '+') + value });
  });
  const pending = Number(scoreView.integer(raw.pendingReviewCount) || 0);
  if (pending > 0) rows.push({ key: 'wait', label: '照片 × ' + pending, value: '审核中', wait: true });
  const me = board && board.me;
  const list = board && Array.isArray(board.list) ? board.list.slice(0, 5) : [];
  const meMs = me && me.elapsedMs != null ? me.elapsedMs : null;
  const startedAt = stamp(raw.startedAt), endedAt = ended ? stamp(raw.endedAt) : (extras && extras.now) || Date.now();
  const elapsed = meMs != null ? clock(meMs) : Number.isFinite(startedAt) && Number.isFinite(endedAt) ? clock(endedAt - startedAt) : '';
  const disputes = Array.isArray(raw.disputes) ? raw.disputes : [];
  const disputed = disputes.some(row => row && Number(row.status) === 0);
  const windowOpen = ended && !!raw.disputeWindowDeadline && stamp(raw.disputeWindowDeadline) > ((extras && extras.now) || Date.now());
  return {
    sessionId: scoreView.id(raw.sessionId), final: ended && !windowOpen, ended,
    rank: me && scoreView.id(me.rank) ? me.rank : '',
    of: board && scoreView.id(board.total) ? board.total : '',
    total: points(raw.totalCenti), elapsed,
    done: extras && extras.done != null ? extras.done : '', nodes: extras && extras.nodes != null ? extras.nodes : '',
    rows, hasRows: !!rows.length, hasBoard: !!list.length,
    board: list.map(row => ({ rowKey: row.rowKey, rank: row.rank, mine: !!row.mine, name: row.mine ? '你' : '同行者',
      ava: row.mine ? '你' : '', time: row.elapsedMs != null ? clock(row.elapsedMs) : '', score: points(row.scoreCenti) })),
    deadline: windowOpen ? deadline(raw.disputeWindowDeadline) : '',
    canDispute: windowOpen && !disputed, disputed,
  };
}

// 联系主办 / 联系商家(B6/B7/B9):号码取内容归属方已有电话,只给拨打,不显示号码。没有号码时整行不出。
function contact(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const phone = typeof raw.phone === 'string' ? raw.phone.trim() : '';
  if (!/^[0-9+\-\s()]{3,32}$/.test(phone)) return null;
  const merchant = String(raw.kind || '').toUpperCase() === 'MERCHANT';
  return { label: merchant ? '联系商家' : '联系主办', name: String(raw.name || '').trim().slice(0, 40), phone };
}

const data = {
  hudChar: { state: '', ava: '', attrs: [] },   // { state:''(不显示)|'loading'|'ok'|'error', ava, attrs };attrs 恒为数组(Skyline wx:for 数据源不许 undefined,真机 z31 for-undefined)
  hudRpg: [],             // 章节结算 RPG 小结三格
  hudClocks: [],          // 顶栏进度钟(hudClocks)
  hudTypes: {},           // stateKey → displayType(背包属性行按类型画)
  charOv: { show: false, state: 'loading', view: null },
  scoreOv: { show: false, state: 'loading', view: null, shown: '' },
  sessStats: null,        // { state:'loading'|'ok'|'error', elapsed, score, rank, provisional }
  playContact: null,
};

function methods(req, keyFactory) {
  const deps = kit(req, keyFactory);
  const handlers = {
    _overlayLive() {
      return this._isPlayAccountCurrent() && !this.data.isPreview && !this.data.isMock;
    },
    _orientSessionId() {
      return this.data.mode == 1 ? scoreView.id((this._routeState || {}).sessionId) : '';
    },
    /** 状态栏第二行 + 角色卡共用一次读取。主题没开 d20(局里没有可见属性)时不读、不出。 */
    loadHudCharacter(asked) {
      const topicId = character.exactId(this.data.topicId);
      const attrs = ((this._routeState || {}).attributes || []).filter(a => !String(a.key || '').startsWith('sys.'));
      if (!topicId || !attrs.length || !this._overlayLive()) { this.setData({ hudChar: { state: '', ava: '', attrs: [] }, hudClocks: [] }); return Promise.resolve(null); }
      const seq = this._hudSeq = (this._hudSeq || 0) + 1;
      const current = () => this._overlayLive() && seq === this._hudSeq && character.exactId(this.data.topicId) === topicId;
      // L02-012
      if (!(this.data.hudChar && this.data.hudChar.state === 'ok')) this.setData({ hudChar: Object.assign({}, this.data.hudChar || { ava: '', attrs: [] }, { state: 'loading' }) });
      return req('/api/play/character', 'GET', { topicId }, undefined, true, asked === true ? 0 : 1).then(res => {
        if (!current()) return null;
        const card = res && Number(res.code) === 200 ? character.projectCard(res.data, topicId) : null;
        if (!card) { this.setData({ 'hudChar.state': 'error' }); return null; }
        this._hudCard = card;
        this.setData({ hudChar: card.attributes.length ? { state: 'ok', ava: initial(this.data.topicName), attrs: hudAttrs(card) } : { state: '', ava: '', attrs: [] },
          hudRpg: card.attributes.length ? rpgCells(card) : [], hudClocks: hudClocks(card),
          hudTypes: card.attributes.reduce((map, row) => Object.assign(map, { [row.stateKey]: row.displayType }), {}) });
        return card;
      }).catch(() => { if (current()) this.setData({ 'hudChar.state': 'error' }); return null; });
    },
    /** 掷骰局:页面每次拿到新的一局状态就调;run.enabled 不为真、以前也没开过时什么都不做。
     *  mod = playrun 分包的 panel-run,只有第一次要带 */
    _applyRunPanels(run, mod) {
      const was = this._runPanels, on = !!(run && run.enabled === true);
      if (!on && !was) return;
      this._runPanels = on ? { run, mod: mod || was.mod, art: itemArtFor } : null;
      if (on) overlayActs.warm();
      if (this.data.charOv.show) { if (on && run.stat) this.setData({ 'charOv.view': this._charView() }); else this.closeCharOverlay(); }
      if (!this.data.helpPanel) return;
      if (!on) { this._helpSet({}, true); this.loadHelpLadder(); return; }   // 急停:回到老样子
      this._helpSet({}, true);
      if (was && this.data.helpPanel.show && JSON.stringify(was.run.passes) !== JSON.stringify(run.passes)) return this.loadHelpCounter(this._helpCapture());   // 开着提示时宠物刚送来一条
    },
    closeCharOverlay() { this.setData({ 'charOv.show': false }); },
    closeScoreOverlay() { clearInterval(this._scoreCountTimer); this.setData({ 'scoreOv.show': false }); },
    /** r17-L16 §1 节日覆盖层:进故事流读一次(玩法分包 festival-overlay.js,按需取);生效后页面上才有 _festLine */
    _festLoad(topicId, city) {
      if (this._festAsked || !topicId || !this._overlayLive() || typeof require.async !== 'function') return;
      this._festAsked = true;
      require.async('../../playkit/utils/festival-overlay.js').then(m => m.attach(this, req, topicId, city), () => {});
    },
  };
  return Object.assign(handlers, overlayActs.methods(deps));
}

function kit(req, keyFactory) {
  return { req, keyFactory, scoreView, scoringOff, shut, scoreScreen, contact };
}

module.exports = { data, methods, kit, hudAttrs, hudClocks, rpgCells, scoreScreen, scoringOff, contact, points, clock, deadline };
