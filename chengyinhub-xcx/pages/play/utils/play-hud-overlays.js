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
const cyModal = require('../../../utils/modal.js');
const cyToast = require('../../../utils/toast.js');
const { itemArtFor } = require('./item-art.js');

const REASON_MAX = 500;
// 服务端说过「暂未开放」的,这一局(账号 + 局号)不再问;记在进程里,离开再进也不问。
const shut = Object.create(null);
const SCORING_OFF = ['ORIENT_SCORING_DISABLED', 'ORIENT_SCORING_NOT_APPLICABLE'];
/** 带 res = 记一笔;返回这一局的计分是不是没开 */
function scoringOff(owner, sessionId, res) {
  const key = owner + ':' + sessionId;
  if (res && SCORING_OFF.includes(res.errorCode || res.err)) shut[key] = true;
  return shut[key] === true;
}

function reasonError(content, empty) {
  const text = String(content || '').trim();
  if (!text) return empty;
  return text.length > REASON_MAX ? '最多 ' + REASON_MAX + ' 字' : '';
}

// 状态栏第二行:按注册表顺序取前 3 项(服务端已按 sortOrder 下发)
function hudAttrs(card) {
  return card && Array.isArray(card.attributes) ? card.attributes.slice(0, 3) : [];
}

function initial(name) {
  const text = String(name || '').trim();
  return text ? text[0] : '';
}

// 角色卡小雷达:3–6 项属性画成多边形;少于 3 项不画。
function radarUri(attrs) {
  const list = (attrs || []).slice(0, 6);
  if (list.length < 3) return '';
  const c = 75, r = 44, n = list.length;
  const at = (i, k) => {
    const a = -Math.PI / 2 + i * 2 * Math.PI / n;
    return (c + Math.cos(a) * r * k).toFixed(1) + ',' + (c + Math.sin(a) * r * k).toFixed(1);
  };
  const ring = k => list.map((_, i) => at(i, k)).join(' ');
  const value = list.map((row, i) => at(i, Math.max(0.08, (row.percent || 0) / 100))).join(' ');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 150">'
    + [1, 0.66, 0.33].map(k => '<polygon points="' + ring(k) + '" fill="none" stroke="#ffffff" stroke-opacity=".16"/>').join('') /* ds-ok 雷达图 SVG 装饰色 */
    + '<polygon points="' + value + '" fill="#F59F00" fill-opacity=".32" stroke="#F59F00" stroke-width="1.5"/></svg>'; /* ds-ok 雷达图 SVG 装饰色 */
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

/* 原型 stats.js charCard「我的状态」:5 轴雷达(前 3 项属性 + 眼力 + 脚程)· 三条属性条 · 三格事实 · 一行条目 · 打开背包 / 好的。
 * 雷达在 100×100 里画,半径 38;格线一张中性 SVG,数值形一张 SVG 当遮罩,底色用外观主色(--lk-a),一处实现四外观通用。 */
const clamp01 = (v, lo) => Math.max(lo, Math.min(1, v));
function radarPt(i, n, r) { const a = -Math.PI / 2 + i * Math.PI * 2 / n; return [50 + Math.cos(a) * r * 38, 50 + Math.sin(a) * r * 38]; }
function svgUri(body) { return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-12 -12 124 124">' + body + '</svg>'); }
function statKind(row) {
  const t = String((row && (row.label || row.stateKey)) || '');
  if (/生命|hp/i.test(t)) return 'hp';
  if (/体力|sta/i.test(t)) return 'sta';
  if (/幸运|luck/i.test(t)) return 'luck';
  return 'ink';
}
function protoRadar(attrs, prog) {
  const p = prog || {};
  const done = Math.max(0, Number(p.done) || 0), total = Math.max(0, Number(p.total) || 0);
  const axes = (attrs || []).slice(0, 3).map(row => [String(row.label || '').replace(/值$/, ''), clamp01((Number(row.percent) || 0) / 100, 0.08)]);
  axes.push(['眼力', p.right == null || !done ? 0.4 : clamp01(p.right / done, 0.15)]);
  axes.push(['脚程', clamp01((total ? done / total : 0) + 0.15, 0.15)]);
  const n = axes.length;
  const pts = r => axes.map((_, i) => radarPt(i, n, r).map(v => v.toFixed(1)).join(',')).join(' ');
  const rings = [1, 0.66, 0.33].map(r => '<polygon points="' + pts(r) + '" fill="none" stroke="#7F7F7F" stroke-opacity=".35" stroke-width=".6"/>').join(''); /* ds-ok 原型 .cc__radar .g */
  const v = axes.map((a, i) => radarPt(i, n, a[1]).map(x => x.toFixed(1)).join(',')).join(' ');
  const val = '<polygon points="' + v + '" fill="#000" fill-opacity=".28" stroke="#000" stroke-width="1.4" stroke-linejoin="round"/>'; /* ds-ok 遮罩:只取透明度 */
  const labels = axes.map((a, i) => { const q = radarPt(i, n, 1.22); return { t: a[0], x: ((q[0] + 12) / 124 * 100).toFixed(1), y: ((q[1] + 12) / 124 * 100).toFixed(1) }; });
  return { rings: svgUri(rings), val: svgUri(val), labels };
}
const CHAR_NOTE = '答错会掉生命值，每走一站耗 1 点体力，一次答对涨幸运。';
function protoChar(card, prog, you) {
  const p = prog || {};
  const rpg = card.rpg || null;
  const bars = (card.attributes || []).slice(0, 3).map(row => ({ key: row.stateKey || row.label, k: statKind(row), n: row.label, v: row.value, m: row.max, p: Math.max(0, Math.min(100, Number(row.percent) || 0)) }));
  /* 原型 .cc__facts 三格常驻:行动次数(主题 sys.actions)· 走过的站 · 一次答对(原型 qaView:答对且本站没用提示) */
  const facts = [{ v: String(p.act || 0), k: '行动次数' }, { v: (p.done || 0) + '/' + (p.total || 0), k: '走过的站' }, { v: String(p.right || 0), k: '一次答对' }];
  const log = Array.from(new Set((rpg ? rpg.facets.concat(rpg.aspects) : []).map(t => t.label).filter(Boolean))).slice(0, 4);   // 真机 Q107c:按词本身作 wx:key,去重
  return { title: you || '行路人', radar: protoRadar(card.attributes, p), bars, facts, log: log.length ? log : [CHAR_NOTE], note: !log.length };   // 原型 .cc__log:没有条目时是这一句规则
}

/* 掷骰局:三项数值、走过几站、一次答对、最近四次变化都用服务器的(dice = 页面的 _runPanels) */
function diceCharView(dice, name, src, you) {
  const c = dice.mod.char(dice.run, src);
  const view = charView({ attributes: c.attributes }, name, c.prog, you), pop = view.pop;
  pop.bars.forEach((bar, i) => { bar.k = c.kinds[i]; });
  pop.facts = c.facts;
  if (c.log.length) Object.assign(pop, { log: c.log, note: false });
  else pop.log = [CHAR_NOTE.replace('生命值', ((n) => (/^\w/.test(n) ? ' ' + n : n))((src.names || {}).hp || 'HP'))];
  return view;
}

const CHAR_ACTS = [{ text: '好的', value: 'ok' }];
const CHAR_ACTS_BAG = [{ text: '打开背包', value: 'bag', ghost: true }, { text: '好的', value: 'ok' }];

function charView(card, name, prog, you) {
  const rpg = card.rpg || null;
  const clocks = rpg ? rpg.clocks : [];
  return { name: name || '', ava: initial(name), attrs: card.attributes, radar: radarUri(card.attributes), pop: protoChar(card, prog, you),
    traits: rpg ? rpg.facets.concat(rpg.aspects) : [],
    momentum: rpg && rpg.momentum ? Object.assign({}, rpg.momentum,
      { pips: Array.from({ length: Math.min(rpg.momentum.max, 10) }, (_, i) => ({ i, on: i < rpg.momentum.value })) }) : null,
    clocks };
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
    onHudCharTap() {
      if (this.data.hudChar && this.data.hudChar.state === 'error') { this.loadHudCharacter(true); return; }
      this.openCharOverlay();
    },
    openCharOverlay() {
      if (!this._overlayLive()) return;
      if (this.data.sessionToolsOpen) this.toggleSessionTools();
      if (this._runPanels) { if (this._runPanels.run.stat) this.setData({ charOv: { show: true, state: 'ok', view: this._charView() } }); return; }   // 掷骰局:分点以前还没有数
      // L02-069: 状态栏已读好这张卡(同一主题)就直接摆出来,不再发一次 GET
      const cached = this._hudCard;
      if (cached && cached.attributes && cached.attributes.length && this.data.hudChar && this.data.hudChar.state === 'ok') {
        this.setData({ charOv: { show: true, state: 'ok', view: this._charView(cached) } });
        return;
      }
      this.setData({ charOv: { show: true, state: 'loading', view: null } });
      this.loadHudCharacter(true).then(card => {
        if (!this.data.charOv.show) return;
        if (!card || !card.attributes.length) { this.setData({ 'charOv.state': 'error' }); return; }
        this.setData({ charOv: { show: true, state: 'ok', view: this._charView(card) } });
      });
    },
    /** 掷骰局:页面每次拿到新的一局状态就调;run.enabled 不为真、以前也没开过时什么都不做。
     *  mod = playrun 分包的 panel-run,只有第一次要带 */
    _applyRunPanels(run, mod) {
      const was = this._runPanels, on = !!(run && run.enabled === true);
      if (!on && !was) return;
      this._runPanels = on ? { run, mod: mod || was.mod, art: itemArtFor } : null;
      if (this.data.charOv.show) { if (on && run.stat) this.setData({ 'charOv.view': this._charView() }); else this.closeCharOverlay(); }
      if (!this.data.helpPanel) return;
      if (!on) { this._helpSet({}, true); this.loadHelpLadder(); return; }   // 急停:回到老样子
      this._helpSet({}, true);
      if (was && this.data.helpPanel.show && JSON.stringify(was.run.passes) !== JSON.stringify(run.passes)) return this.loadHelpCounter(this._helpCapture());   // 开着提示时宠物刚送来一条
    },
    closeCharOverlay() { this.setData({ 'charOv.show': false }); },
    _charView(card) {
      const dice = this._runPanels, bag = this.data.themeBag || {};
      const v = dice ? diceCharView(dice, this.data.topicName, { names: bag.names, actions: bag.actions, total: (this.data.nodes || []).length }, this._charYou())
        : charView(card, this.data.topicName, this._charProg(), this._charYou());
      v.pop.acts = dice || bag.inventoryEnabled ? CHAR_ACTS_BAG : CHAR_ACTS;
      return v;
    },
    _charProg() {
      const d = this.data, nodes = Array.isArray(d.nodes) ? d.nodes : [];
      return { done: d.doneCount || 0, total: d.total || nodes.length, act: Number((d.themeBag || {}).actions) || 0,
        right: nodes.filter(n => n && n.done && (n.vm === 1 || n.vm === 3) && !(n.usedHints || []).length).length };
    },
    _charYou() { return (this._castProfile && this._castProfile.name) || ''; },
    /* 原型 charCard acts:打开背包(ghost)/ 好的 */
    onCharAct(e) { const v = e && e.detail && e.detail.value; this.closeCharOverlay(); if (v === 'bag' && typeof this.openThemeBackpack === 'function') this.openThemeBackpack(); },
    /** 「…」本局用时 · 当前得分;章节结算「本局成绩」右边的名次。城市定向且已有对局时才读。 */
    loadSessionStats(asked) {
      const sessionId = this._orientSessionId(), owner = this._playOwner, boardKey = owner + ':' + sessionId + ':board';
      if (!sessionId || !this._overlayLive() || scoringOff(owner, sessionId)) { this.setData({ sessStats: null }); return Promise.resolve(null); }
      const seq = this._sessSeq = (this._sessSeq || 0) + 1;
      const current = () => this._overlayLive() && seq === this._sessSeq && this._orientSessionId() === sessionId;
      if (!this.data.sessStats || this.data.sessStats.state !== 'ok') this.setData({ sessStats: { state: 'loading' } });
      const base = '/api/orient/scoring/session/' + sessionId;
      // 先问得分:得分没开就不问排名。主理人没开排名的,自动读时不再问;玩家自己打开成绩(asked)才再问一次。
      let score = null;
      return req(base, 'GET', {}, undefined, true, asked === true ? 0 : 1).then(res => {
        score = res;
        scoringOff(owner, sessionId, res);
        if (!current() || !res || Number(res.code) !== 200 || !res.data || (shut[boardKey] && asked !== true)) return null;
        return req(base + '/leaderboard', 'GET', {}, undefined, true, asked === true ? 0 : 1).catch(() => null);
      }).then(board => {
        if (board) shut[boardKey] = Number(board.code) !== 200 && /暂未开放/.test(board.msg || '');
        if (!current()) return null;
        if (!score || Number(score.code) !== 200 || !score.data) {
          // 计分没开 / 不适用:三行都不出,不是错误
          if (scoringOff(owner, sessionId)) {
            this.setData({ sessStats: null }); return null;
          }
          this.setData({ sessStats: { state: 'error' } }); return null;
        }
        const boardData = board && Number(board.code) === 200 && board.data && scoreView.id(board.data.sessionId) === sessionId ? board.data : null;
        const view = scoreScreen(score.data, boardData, { done: this.data.doneCount, nodes: this.data.total });
        if (!view) { this.setData({ sessStats: { state: 'error' } }); return null; }
        this.setData({ sessStats: { state: 'ok', elapsed: view.elapsed, score: view.total, rank: view.rank, provisional: !view.final } });
        return view;
      }).catch(() => { if (current()) this.setData({ sessStats: { state: 'error' } }); return null; });
    },
    /** 联系主办 / 联系商家(L8 契约 §4 GET /api/play/contact):菜单打开时按当前站读一次;data=null 时整行不出。 */
    loadPlayContact() {
      if (!this._overlayLive() || this.data.isPreview || this.data.isMock) return Promise.resolve(null);
      const nodeId = (this._routeState || {}).currentNodeId;
      const params = this.data.activityId ? { activityId: this.data.activityId } : Object.assign({ topicId: this.data.topicId }, nodeId ? { nodeId } : {});
      // L02-069: 联系方式按(活动 / 主题 + 站)不变,读到过就不再每次开菜单都读
      const contactKey = JSON.stringify(params);
      if (this._contactKey === contactKey) return Promise.resolve(null);
      const seq = this._contactSeq = (this._contactSeq || 0) + 1;
      return req('/api/play/contact', 'GET', params, undefined, true).then(res => {
        if (seq !== this._contactSeq || !this._overlayLive()) return null;
        if (res && Number(res.code) === 200) { this._contactKey = contactKey; this.setData({ playContact: contact(res.data) }); }
        return null;
      }).catch(() => null);
    },
    openScoreOverlay() {
      if (!this._overlayLive() || !this._orientSessionId()) return;
      if (this.data.sessionToolsOpen) this.toggleSessionTools();
      this.setData({ scoreOv: { show: true, state: 'loading', view: null, shown: '' } });
      this.loadSessionStats(true).then(view => {
        if (!this.data.scoreOv.show) return;
        if (!view) { this.setData({ 'scoreOv.state': 'error' }); return; }
        this.setData({ scoreOv: { show: true, state: 'ok', view, shown: this.data.reducedMotion ? view.total : '0' } });
        if (!this.data.reducedMotion) this._countScore(view.total);
      });
    },
    _countScore(total) {
      clearInterval(this._scoreCountTimer);
      const target = Number(total);
      if (!Number.isFinite(target) || target <= 0) { this.setData({ 'scoreOv.shown': total }); return; }
      let step = 0;
      this._scoreCountTimer = setInterval(() => {
        if (this._playDisposed || this._unloaded || this._detached || !this.data.scoreOv || !this.data.scoreOv.show) {
          clearInterval(this._scoreCountTimer); this._scoreCountTimer = 0; return;
        }
        step += 1;
        const done = step >= 13;
        this.setData({ 'scoreOv.shown': done ? total : String(Math.round(target * step / 13)) });
        if (done) { clearInterval(this._scoreCountTimer); this._scoreCountTimer = 0; }
      }, 50);   // 13 × 50ms ≈ 原 16 × 40ms;官方 setData ≤ 20 次/秒(audits/performance.html)
    },
    closeScoreOverlay() { clearInterval(this._scoreCountTimer); this.setData({ 'scoreOv.show': false }); },
    /** 成绩争议(X8):原生带输入框的确认框,理由必填 1–500 字;同一意图复用同一个幂等键。 */
    disputeScore() {
      const view = this.data.scoreOv.view;
      if (!this._overlayLive() || !view || !view.canDispute) return;
      const sessionId = view.sessionId;
      cyModal.show({ title: '申诉成绩', content: '结果会显示在「我的申诉」。', editable: true, multiline: true, maxlength: REASON_MAX,
        placeholderText: '写下你认为有误的地方', confirmText: '提交', cancelText: '取消',
        validate: content => reasonError(content, '请填写申诉理由'),
        success: result => {
          if (!result.confirm || !this._overlayLive() || this._orientSessionId() !== sessionId) return;
          const reason = String(result.content || '').trim();
          if (reasonError(reason, '请填写申诉理由')) return;
          const pending = this._disputeIntent && this._disputeIntent.sessionId === sessionId && this._disputeIntent.reason === reason
            ? this._disputeIntent : { sessionId, reason, key: keyFactory() };
          this._disputeIntent = pending;
          req('/api/orient/scoring/dispute', 'POST', { sessionId, reason, idempotencyKey: pending.key },
            { 'content-type': 'application/x-www-form-urlencoded' }, true).then(res => {
            if (!this._overlayLive()) return;
            if (res && Number(res.code) === 200) {
              this._disputeIntent = null;
              cyToast('已提交');
              this.setData({ 'scoreOv.view.canDispute': false, 'scoreOv.view.disputed': true });
              return;
            }
            cyToast((res && res.msg) || '结果未确认，稍后在我的申诉查看');
          }).catch(() => { if (this._overlayLive()) cyToast('结果未确认，稍后在我的申诉查看'); });
        } });
    },
    callPlayContact() {
      const c = this.data.playContact;
      if (!c) return;
      cyModal.show({ title: '', content: '拨打「' + (c.name || (c.label === '联系商家' ? '商家' : '主办')) + '」的电话？', confirmText: '拨打', cancelText: '取消',
        success: result => { if (result.confirm) wx.makePhoneCall({ phoneNumber: c.phone, fail: () => {} }); } });
    },
    /** r17-L16 §1 节日覆盖层:进故事流读一次(玩法分包 festival-overlay.js,按需取);生效后页面上才有 _festLine */
    _festLoad(topicId, city) {
      if (this._festAsked || !topicId || !this._overlayLive() || typeof require.async !== 'function') return;
      this._festAsked = true;
      require.async('../../playkit/utils/festival-overlay.js').then(m => m.attach(this, req, topicId, city), () => {});
    },
    openBoardFromTools() {
      if (this.data.sessionToolsOpen) this.toggleSessionTools();
      this.openBoard();
    },
    /** 站点卡「本次到达未记录 · 申诉」(X8):读资格后弹带输入框的确认框。 */
    async appealArrivalFromSheet() {
      if (!this._isPlayAccountCurrent()) return;
      const flow = this._ensureGuardAppeal();
      await flow.read();
      const view = flow.view();
      if (!this._isPlayAccountCurrent() || !view || view.command) return;
      if (!view.eligibility || !view.eligibility.canSubmit) { cyToast(view.message || '这次到达暂时不能申诉'); return; }
      const session = this._sessionKey();
      cyModal.show({ title: '申诉这次到达', content: '24 小时内给出结论。', editable: true, multiline: true, maxlength: REASON_MAX,
        placeholderText: '写下当时的情况，例如：定位跳了一下', confirmText: '提交', cancelText: '取消',
        validate: content => reasonError(content, '请填写申诉理由'),
        success: async result => {
          if (!result.confirm || !this._isPlayAccountCurrent() || session !== this._sessionKey()) return;
          try { await flow.submit(result.content); cyToast('已提交'); } catch (error) { if (this._isPlayAccountCurrent()) cyToast(error.message); }
        } });
    },
  };
  return handlers;
}

module.exports = { data, methods, hudAttrs, hudClocks, rpgCells, radarUri, charView, protoRadar, protoChar, scoreScreen, scoringOff, contact, points, clock, deadline, reasonError, REASON_MAX };
