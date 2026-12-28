// l-play:没有配图的物品按名字挑一张插图(cy-illus;认不出就用「藏品」),只是看法,不改物品数据
const STEP_SYNC_MS = 180000;  // L02-013
const { tabDirection, announceContentChange } = require('../../../behaviors/content-fit.js');
const { writeReadingBig } = require('./reading-big.js');
function thoughtRowSignature(route) {
  try { return JSON.stringify((route && route.thoughts) || []); }
  catch (e) { return ''; }
}
function paintsThoughtRows(patch) {
  if (!patch || typeof patch !== 'object') return false;
  return Object.keys(patch).some((key) => key === 'chapterParas' || key === 'chapStory.lines'
    || key.indexOf('chapterParas[') === 0 || key.indexOf('chapStory.lines[') === 0 || key.indexOf('chapStory.lines.') === 0);
}
function illusFor(name) {
  const n = String(name || '');
  if (/钥|匙|锁/.test(n)) return 'key';
  if (/信|邮|函|票根/.test(n)) return 'envelope';
  if (/票|证|卡/.test(n)) return 'pass';
  if (/图|盘|针|罗/.test(n)) return 'compass';
  if (/书|卷|账|簿|签|页/.test(n)) return 'bookmark';
  if (/币|分|钱|金/.test(n)) return 'points';
  if (/线索|笔记|纸/.test(n)) return 'clue';
  return 'gem';
}
const themeCommand = require('./theme-command.js');
const pickup = require('./story-pickup.js');
const { itemArtFor } = require('./item-art.js');
const { evidenceCards } = require('./evidence-cards.js');
const toast = require('../../../utils/toast.js');
const { haptic } = require('../../../utils/motion.js');
const tap = require('./tap.js');
const { clickMixin } = require('./play-lazy.js');
const gameplay = require('./theme-gameplay.js');
const rewards = require('./theme-rewards.js');
const trade = require('./theme-trade.js');
const plans = require('./theme-plans.js');
const coop = require('./coop-help.js');
const titles = { WAIT: '休息恢复', CHALLENGE: '归零挑战', STEPS: '步行恢复', BLOCK_HP_COST: '暂停消耗任务', BLOCK_PAID: '暂停付费任务', THEME_FAIL: '本局结束' };
// L02-014:背包模板(含游玩页上读 themeBag 的那几处)实际绑定的键。缺了的也要留在 setData 里,否则视图层会留下上一包的旧值。
const BAG_FIELDS = ['actionRows', 'actions', 'allowDiscard', 'awaitingChallenge', 'capacity', 'challenge', 'challengeNodes', 'challengeProgressLabel', 'challengeProgressText', 'challengeRestoreText', 'challengeRetryText', 'claimOnly', 'clues', 'cooperation', 'counts', 'hp', 'hpEnabled', 'hpMax', 'inventoryEnabled', 'items', 'luck', 'names', 'pendingRows', 'planBallotText', 'planCanAccept', 'planCanRejectVote', 'planGlobalActions', 'planMaterials', 'planPhaseText', 'planPolicyText', 'planReadback', 'planResult', 'planRows', 'replayAllowed', 'result', 'scope', 'sessionId', 'tradeLockedText', 'tradeRows', 'tradeTargets', 'used', 'valueRows'];
const COUNT_KEYS = ['items', 'clues', 'pendingRows', 'actionRows', 'planRows', 'planMaterials', 'tradeTargets', 'tradeRows'];
function countsOf(bag) {
  const out = {};
  COUNT_KEYS.forEach((k) => { const v = bag && bag[k]; out[k] = Array.isArray(v) ? v.length : (v && typeof v === 'object' ? Object.keys(v).length : 0); });
  return out;
}
/* 原型 stats.js:丢弃 → toast「丢掉了 X」;使用 → vibrate(12)(声音按业主 12-05 只留触感) */
function bagFeedback(operation, view, contentId, reducedMotion) {
  if (operation === 'USE') { haptic({ type: 'light', reducedMotion }); return 'use'; }
  if (operation !== 'DISCARD') return '';
  const items = Array.isArray(view && view.items) ? view.items : Object.values((view && view.items) || {});
  const it = items.find((x) => x && String(x.id) === String(contentId));
  const msg = '丢掉了' + (it && it.name ? ' ' + it.name : '');
  toast(msg);
  return msg;
}
const DICE_FIELDS = ['taskRows', 'healRow'];   // 掷骰局才有(pages/playrun/components/panel-items),没开的主题不出现这两个键
const GAIN_LOOK = 300;   // 别的还在演,隔这么久再看一眼
const GAIN_MS = 3200;   // 一张「获得」小卡停 2.6 秒再滑走,下一张等它走完
function viewBag(source) {
  const bag = {};
  for (const key of BAG_FIELDS) bag[key] = source[key] === undefined ? null : source[key];
  for (const key of DICE_FIELDS) if (source[key] !== undefined) bag[key] = source[key];
  return bag;
}
function retainRaw(bag, view) {
  if (!bag || !view || typeof view !== 'object') return bag;
  for (const key of Object.keys(view)) {
    if (BAG_FIELDS.indexOf(key) >= 0) continue;
    Object.defineProperty(bag, key, { value: view[key], enumerable: false, writable: true, configurable: true });
  }
  return bag;
}

function presentZeroHp(view) {
  const zero = view.zeroHp;
  if (!zero || zero.phase === 'HEALTHY') return null;
  const actions = Array.isArray(zero.allowedActions) ? zero.allowedActions : [];
  const effective = zero.effectivePolicy || zero.policy;
  const usedText = Number.isInteger(zero.used) && Number.isInteger(zero.limit) && zero.limit > 0 ? '已恢复 ' + zero.used + ' / ' + zero.limit + ' 次' : '';
  const thenText = titles[zero.thenPolicy] || (zero.phase === 'BLOCKED' ? titles[effective] : '');
  return { ...zero, title: titles[effective] || '归零状态',
    canSteps: ['AWAITING_BASELINE', 'RECOVERING'].includes(zero.phase) && zero.policy === 'STEPS' && actions.includes('ZERO_HP_STEPS'),
    canSync: ['AWAITING_BASELINE', 'RECOVERING'].includes(zero.phase) && actions.includes('ZERO_HP_SYNC'),
    progressText: Number.isInteger(zero.progress) && Number.isInteger(zero.required) && zero.required > 0 ? zero.progress + ' / ' + zero.required : '',
    usedText, thenText,
    metaText: [zero.restoreTo > 0 && zero.phase !== 'BLOCKED' ? '恢复到 ' + zero.restoreTo : '', usedText, thenText ? (zero.phase === 'BLOCKED' ? '当前处理：' : '用尽后：') + thenText : ''].filter(Boolean).join(' · '),
    memberText: zero.recoveryMemberName || (zero.recoveryMemberId ? '队员 ' + zero.recoveryMemberId : ''),
  };
}
function present(view, nodes) {
  const names = gameplay.labels(view);
  const contents = Array.isArray(view.contents) ? view.contents : [];
  const claimOnly = rewards.ended(view);
  const items = contents.filter(i => i.kind === 'ITEM').map(i => Object.assign({}, i, {
    name: i.name || gameplay.valueName(i.id, view),
    statLabel: gameplay.valueName(i.statKey || i.stat, view), initial: String(i.name || gameplay.valueName(i.id, view)).slice(0, 1), illus: illusFor(i.name || gameplay.valueName(i.id, view)), art: i.image ? '' : itemArtFor(i.name || gameplay.valueName(i.id, view)),
    effectText: i.stat || i.statKey ? gameplay.valueName(i.statKey || i.stat, view) + ' ' + (i.delta > 0 ? '+' : '') + i.delta : i.content || '随身物资',
    canUse: !claimOnly && !i.wear && !i.worn && !!(i.stat || i.statKey) && (view.scope !== 'TEAM' || (view.availableActions || []).includes('ITEM_USE')),
    canDiscard: !claimOnly && view.allowDiscard === true && (view.scope !== 'TEAM' || (view.availableActions || []).includes('ITEM_DISCARD')),
  }));
  const clues = contents.filter(i => i.kind !== 'ITEM' && !i.stat && !i.statKey).concat((view.events || []).map(e => ({ id: e.id, name: e.name || '线索', content: e.content })))
    // 服务端回读的已获得线索：范围单列，内容为来源站点的线索段落（正文与图片原样保留）
    .concat((view.clues || []).map(c => {
      const blocks = [];
      (Array.isArray(c.sources) ? c.sources : []).forEach(source => (Array.isArray(source.blocks) ? source.blocks : []).forEach(block => blocks.push({
        k: blocks.length,   // 真机 Q107c:内容块位次作 wx:key;图片去空去重后按 URL 本身作 key
        source: source.title || '', text: block.text || '', images: Array.from(new Set((Array.isArray(block.images) ? block.images : []).filter(Boolean))),
      })));
      // 没有可显示的内容块时只给中性说明，不推测来源、可见范围或撤回
      const emptyText = blocks.some(block => block.text || block.images.length) ? '' : '暂无可显示的内容';
      return { id: c.id + ':' + (c.scope || ''), name: c.name || '线索', scopeText: c.scope === 'PUBLIC' ? '全场公开' : '本队线索', blocks, emptyText };
    }));
  const valueRows = [];
  if (view.hpEnabled) valueRows.push({ key: 'hp', name: names.hp, value: view.hp, max: view.hpMax, zero: view.awaitingChallenge || view.zeroHp && view.zeroHp.phase !== 'HEALTHY' });
  if (view.luckEnabled) valueRows.push({ key: 'luck', name: names.luck, value: view.luck, max: view.luckMax });
  if (typeof view.stamina === 'number') valueRows.push({ key: 'stamina', name: names.stamina || '体力', value: view.stamina, max: typeof view.staminaMax === 'number' ? view.staminaMax : undefined });   // 2026-12-07 原型 stats.js 体力:后端通道补 stamina / staminaMax,没给就不出这一行
  if (view.actionLimit > 0) valueRows.push({ key: 'actions', name: names.action, value: view.actions, max: view.actionLimit });
  (view.attributes || []).filter(row => row.visible !== false && !String(row.key).startsWith('sys.')).forEach(row => valueRows.push({ key: row.key, name: row.label, value: row.value, max: row.max }));
  const challenge = view.challenge || {};
  const challengeIds = [challenge.nodeId].concat(challenge.alternativeNodeIds || []).filter(id => Number.isSafeInteger(Number(id)) && Number(id) > 0);
  const derived = Object.assign({}, trade.present(view, nodes), plans.present(view, nodes), { items, clues, valueRows, claimOnly, names, actionRows: gameplay.actionRows(view, nodes),
    challengeNodes: challengeIds.map((id, index) => ({ id: Number(id), name: ((nodes || []).find(node => Number(node.nodeId) === Number(id)) || {}).name || (index ? '备选挑战' : '主挑战') })),
    challengeRestoreText: Number.isInteger(challenge.restoreTo) && challenge.restoreTo > 0 ? '恢复到 ' + challenge.restoreTo : '恢复',
    challengeProgressLabel: view.scope === 'TEAM' ? '全队进度' : '挑战进度',
    challengeProgressText: typeof challenge.progress === 'number' && typeof challenge.goal === 'number' ? challenge.progress + '/' + challenge.goal : '',
    challengeRetryText: challenge.disabledReason === 'CHALLENGE_LIMIT' ? '挑战次数已达上限（' + challenge.used + '/' + challenge.limit + '）' : challenge.disabledReason || '失败后可免费重试',
    pendingRows: Object.keys(view.pending || {}).map(id => ({ ...view.pending[id], name: view.pending[id].name || rewards.itemName(view.pending[id].itemId, view), id, canClaim: !claimOnly || rewards.canClaim(view, id) })) });
  /* proto/pop-geometry-1208:背包 / 工具卡的 WXML 不读 .length(本项目视图层读不到,#148 —— 「还没有线索」常亮、线索列表不出),条数在这里算好 */
  derived.counts = countsOf(Object.assign({}, view, derived));
  const shown = {};
  for (const key of BAG_FIELDS) shown[key] = Object.prototype.hasOwnProperty.call(derived, key) ? derived[key] : view[key];
  return retainRaw(viewBag(shown), view);
}
// 背包里点了才跑的:用掉丢掉、任务和工具、选费用、奖励预览、待领奖励都在 playkit 分包。
// 进页和定时自己跑的(状态、轮询、章节奖励)、真正发出去的两条命令、各层的关闭留在这里
const kit = req => ({ req, toast, tap, gameplay, rewards, coop });
const acts = clickMixin(() => require.async('../../playkit/utils/theme-backpack-acts.js'), [
  '_bagItem', '_openBagHeal', 'onCarolTreeCamera', 'onThemeBagAction', 'retryThemeBagAction', 'onThemeGameplayAction',
  'onThemeCancelGameplayAction', 'selectThemeCostOption', 'confirmThemeCostChoice', '_prepareThemeGameplayAction', 'selectThemeQuestChoice',
  'selectThemeParticipant', '_readThemeRewardPreview', 'changeThemeRewardDiscard', 'rereadThemeRewardPreview', 'confirmThemeRewardPreview',
  'openThemePendingClaim', 'changeThemeOwnedDiscard', 'confirmThemePendingClaim',
]);
// 个人背包按账号、主题、场次和局号确认。离开查看界面不取消已经送出的操作。
const { id: bagId } = require('./orient-score-view.js');
// 个人库存可先于开局返回。只在首次绑定前沿用已核实的读取局号，绑定后失号仍须等待恢复。
function inventorySession(p) {
  const bag = p._inventory;
  return bagSession(p) || (bag && bag.early ? bag.session : '');
}
function bagOwner(p, session = inventorySession(p)) {
  return JSON.stringify([p._playOwner, (p._playLoginContext || {}).generation, String(p.data.topicId), String(p.data.activityId || 0), session]);
}
// 视图只拿按钮代次。命令、物品和归属留在逻辑层。
const retries = new WeakMap(), bagWrites = new WeakSet(), bagReads = new WeakMap();
let buttonSeq = 0;
// 只换按钮代次，保留原操作和领取选择。
function renewButtons(p, patch) {
  const retry = retries.get(p._gameplayPending || p._themePending);
  if (retry && retry.epoch && p.data.themeBagUnknown) {
    patch['themeBag.retryEpoch'] = retry.epoch = 'r' + ++buttonSeq;
  }
  const sheet = p.data.themePendingClaim;
  if (sheet && patch.themePendingClaim === undefined) {
    patch['themePendingClaim.epoch'] = 'c' + ++buttonSeq;
  }
}
function diceBag(d) {
  return !d.carol && !!(d.dice && d.dice.on != null ? d.dice.on : d.bagRunOn);
}
function buttonOwner(p) {
  return bagOwner(p, [inventorySession(p), p.data.themeBag.sessionId, p.data.themeBag.scope]);
}
function claimKey(p, source) {
  const v = p.data.themeBag;
  return JSON.stringify([buttonOwner(p), source, v.version, v.revision, (v.pending || {})[source]]);
}
function bagSession(p) {
  return bagId((p._routeState || {}).sessionId || p._serverRunKey);
}
// 旧局退出后到新局绑定前，仍不能退回无归属检查的普通读写。
function needsInventory(p) {
  // 首读失败也保留发起时的归属。拿到局号后再与已显示的物品核对。
  const owner = diceBag(p.data) && (bagSession(p) ? p._themeOwner : p._loadingOwner);
  return p._itemListener || (p._bagBare && p._routeState) || (p._inventory && p._inventory.command) ||
    (owner && owner !== bagOwner(p));
}
// 首份个人物品已与掷骰局核对，重绘和恢复局号时沿用同一归属。
function viewOwner(p, session, view) {
  if (!session && diceBag(p.data) && view && bagId(view.sessionId)) return p._bagRun ? p._bagRun.owner : bagOwner(p, bagId(view.sessionId));
  return bagOwner(p, session);
}
function refreshBagRoute(p, bag) {
  return (!bag || bag.current()) && p.refreshRouteState();
}
function inventory(p, redraw, incoming, first) {
  const last = p._inventory, route = bagSession(p), session = route || first || '';
  if (last && route) last.early = false;
  if (!last && !first && !p._bagRun && !needsInventory(p) && !(incoming && diceBag(p.data))) return null;
  const owner = viewOwner(p, session, p._themeRaw), live = p._bagRun;
  const current = p._playOwner && p._isPlayAccountCurrent && p._isPlayAccountCurrent();
  // 节点刷新会暂时清空开局回传的局号，本局道具跟随已绑定的 run。
  const staleRun = live && (live.owner !== bagOwner(p, session || bagId(live.run.sessionId)) || (p._playOwner && !current));
  // 局号只是暂时没了，人和局都没换：没确认的那一条连同操作号留着，局号回来再由玩家重试。这段时间不读不写。
  const foreign = diceBag(p.data) && !session && incoming && (!last || bagId(incoming.sessionId) !== last.session);
  const hold = last && last.command && !session && current && last.owner === bagOwner(p, last.session);
  if (hold && !last.early && !staleRun && !foreign && (!live || live.owner === last.owner)) return null;
  if (foreign || staleRun || (last && !last.current()) || (p._themeOwner && p._themeOwner !== owner)) {
    // 先撤旧投影，读失败也不能回填。新局自己带来的物品仍由本局渲染。
    if (staleRun || hold || foreign) p._bagRun = null;
    if (hold) last.view = last.confirmed = null;
    else p._inventory = null;
    p._themeView = p._themeRaw = p._themeOwner = null;
    p._themeLoading = null;
    const bare = p._bagBare = present({}, p.data.nodes);
    const patch = { themeBag: viewBag(p._bagRun ? p._bagView(bare) : bare), bagRunOn: !!p._bagRun,
      themeItemDetail: null, themePendingClaim: null, themeRewardPreview: null };
    if (last && last.command && !hold) {
      bagWrites.delete(p); p._themePending = null; p._themeSending = false;
      Object.assign(patch, { themeBagBusy: false, themeBagUnknown: false, themeBagError: '' });
    }
    p.setData(patch);
    if (p._itemListener) p._itemListener(null);
  } else if (last) return last;
  if (!session || !current || (redraw && !last)) return null;
  const bag = {
    session, owner, early: !route,
    current: () => p._inventory === bag && owner === bagOwner(p) && p._isPlayAccountCurrent(),
    accepts(v) {
      const run = p._bagRun && p._bagRun.run;
      return bag.current() && session === bagId(v.sessionId) && (v.scope == null || v.scope === 'PLAYER') &&
        (v.topicId == null || String(v.topicId) === String(p.data.topicId)) &&
        (v.activityId == null || String(v.activityId) === String(p.data.activityId || 0)) &&
        Number.isSafeInteger(v.version) && v.version >= ((p._routeState || {}).version || 0) &&
        !(run && bagId(run.sessionId) === session && v.version < run.stateVersion) &&
        !(p._themeRaw && bagId(p._themeRaw.sessionId) === session && v.version < p._themeRaw.version);
    },
  };
  p._inventory = bag;
  return bag;
}
// 首次读取时可能还没渲染过背包，也要看见同页切换后又切回。
function retainBag(p) {
  if (p._themeBagRetain || typeof p.setData !== 'function') return;
  const rawSet = p.setData;
  p._themeBagRetain = true;
  p.setData = (patch, cb) => {
    const dice = diceBag(p.data);
    // 同页开关切换时先断开旧请求和按钮。换局、重绘和暂缺局号都不是开关。
    if ('carol' in patch || 'cast' in patch || 'cast.on' in patch || 'cast.cards' in patch || 'castUnread' in patch || 'topicId' in patch) {
      if (patch.themeBagTabs === undefined) {
        const nextCarol = patch.carol !== undefined ? patch.carol : p.data.carol;
        const nextCast = patch.cast !== undefined ? patch.cast : (patch['cast.on'] !== undefined || patch['cast.cards'] !== undefined ? Object.assign({}, p.data.cast, patch['cast.on'] !== undefined ? { on: patch['cast.on'] } : {}, patch['cast.cards'] !== undefined ? { cards: patch['cast.cards'] } : {}) : p.data.cast);
        const nextUnread = patch.castUnread !== undefined ? patch.castUnread : p.data.castUnread;
        const nextTabs = bagTabsFor(p.data.themeBagTabs, { isCarol: nextCarol, cast: nextCast, castUnread: nextUnread });
        if (!sameTabs(p.data.themeBagTabs, nextTabs)) {
          patch.themeBagTabs = nextTabs;
          if (!nextTabs.some((t) => t.key === 'cast') && (patch.themeBackpackTab || p.data.themeBackpackTab) === 'cast') {
            patch.themeBackpackTab = 'items';
          }
        }
      }
    }
    if ((patch.dice || patch.carol !== undefined || patch['dice.on'] !== undefined) &&
        dice !== diceBag({ dice: patch['dice.on'] === undefined ? patch.dice || p.data.dice : { on: patch['dice.on'] },
          carol: patch.carol === undefined ? p.data.carol : patch.carol, bagRunOn: p.data.bagRunOn })) {
      p._bagTurn = {};
      p._inventory = null;
      p._themeLoading = p._loadingOwner = p._claimKey = null;
      if (!p._bagRun) p._bagBare = null;
      // 回执可能已清掉命令，仍在等刷新。只解除背包自己持有的忙碌状态。
      if (bagWrites.delete(p) || p._themePending || p._gameplayPending) {
        p._themePending = p._gameplayPending = null;
        p._themeSending = false;
        Object.assign(patch, { themeBagBusy: false, themeBagUnknown: false, themeBagError: '' });
      }
      if (p.data.themePendingClaim) patch.themePendingClaim = null;
      if (!patch.themeBag && p.data.themeBag.retryEpoch) patch.themeBag = viewBag(p.data.themeBag);
    } else if (dice) {
      const retry = retries.get(p._gameplayPending || p._themePending);
      if ((patch.themePendingClaim === null && p.data.themePendingClaim) ||
          (patch.themeBackpackOpen && !p.data.themeBackpackOpen)) renewButtons(p, patch);
      const sheet = patch.themePendingClaim;
      if (sheet) {
        sheet.epoch = 'c' + ++buttonSeq;
        p._claimKey = claimKey(p, sheet.source);
      }
      if (patch.themeBagUnknown && retry && (!retry.epoch || retry.used)) {
        retry.used = false;
        patch['themeBag.retryEpoch'] = retry.epoch = 'r' + ++buttonSeq;
      }
      if (patch.themeBag && retry && retry.epoch) patch.themeBag.retryEpoch = retry.epoch;
    }
    const result = rawSet.call(p, patch, cb);
    if (dice && patch.themeBag && p._moments) p._resumeStoryMoments();
    if (p._themeView && p.data && p.data.themeBag) retainRaw(p.data.themeBag, p._themeView);
    const shown = p.data.themePendingClaim;
    if (dice && (!shown || (patch.themeBag && p._claimKey !== claimKey(p, shown.source)))) p._claimKey = null;
    return result;
  };
}
// 在页面方法入口分流，延迟加载的获得提示也不能把故事名称当作库存。
function methods(req) {
  const api = bagApi(req);
  const add = api.addPickupSurprise, gains = api._showGains;
  api.addPickupSurprise = function (item, opts) {
    if (!diceBag(this.data)) return add.call(this, item, opts);
    if (!this._storyGain || (opts && (opts.carol || opts.isCarol))) return null;
    return this._storyGain(item) || null;
  };
  api._showGains = function (cards) {
    if (diceBag(this.data) && Array.isArray(cards)) {
      cards = cards.filter(card => {
        if (!pickup.marked(card)) return true;
        this.addPickupSurprise(card.item || card, card.opts);
        return false;
      });
    }
    return gains.call(this, cards);
  };
  return api;
}
function bagApi(req) {
  const client = themeCommand.clientFor(req);   // L02-091:共用一份适配器,一个 methods() 只建一个客户端
  const bagMethods = {
    _watchBagItems(listener) {
      this._itemListener = listener;
      return () => { if (this._itemListener === listener) this._itemListener = null; };
    },
    /* 掷骰局:页面每次拿到新的一局状态就调;run.enabled 不为真时什么都不做。panel = playrun 分包里的 panel-items */
    _applyBagRun(run, panel) {
      const was = this._bagRun, on = !!(run && run.enabled === true), job = this._bagJob;
      if (!on && !was) return;
      acts.warm();
      if (!on && this.data.clueBook) this.setData({ clueBook: null });
      if (!was) this._bagBare = this.data.themeBag;
      const owner = was && was.run === run ? was.owner : bagOwner(this, bagId(run && run.sessionId));
      this._bagRun = on ? { run, panel: panel || was.panel, owner } : null;
      inventory(this, true);
      if (on && !this._bagRun) return;
      if (!on && !this._themePending && !this._itemListener) this._inventory = null;
      const same = on && was && was.run.sessionId === run.sessionId && (!diceBag(this.data) || was.owner === owner);
      if (this._themeView) this._applyThemeView(this._themeRaw, !same);
      else {
        const prev = this.data.themeBag;
        const next = on ? this._bagView(present({}, this.data.nodes)) : Object.assign({}, this._bagBare, { taskRows: null, healRow: null });
        this.setData({ themeBag: viewBag(next) });
        if (on && diceBag(this.data) && this._resumeStoryMoments) this._resumeStoryMoments();
        if (same) this._showGains(gainCards(prev, next));
      }
      if (!on) this._bagBare = null;
      this.setData({ bagRunOn: on, evidenceCount: on ? this._bagRun.panel.photos(run, this.data.nodes).length : evidenceCards(this.data.nodes).length });
      if (!job || (was && run === was.run)) return;   // 手里这一份重排的,不算回来了
      this._freeBagJob();
      if (on && job.operation !== 'RECEIVE' && !this.data.themeBag.items.some(i => i.id === job.id)) bagFeedback(job.operation, { items: [job] }, job.id, this.data.reducedMotion);
    },
    _bagView(bag) {
      const next = this._bagRun.panel.bag(bag, this._bagRun.run, { nodes: this.data.nodes, chapterId: (this.data.chapter || {}).id, art: itemArtFor });
      next.counts = countsOf(next);
      return diceBag(this.data) ? pickup.project(this, next) : next;
    },
    _storyItem(id) {
      if (!diceBag(this.data) || !id) return null;
      const bound = this._bagRun, session = bagSession(this);
      if (!session || !this._isPlayAccountCurrent || !this._isPlayAccountCurrent() || this.data.themeBagUnknown) return null;
      if (bound) {
        if (bound.owner !== bagOwner(this, session) || bagId(bound.run.sessionId) !== session) return null;
        const item = (bound.run.items || []).find(x => pickup.idOf(x) === id);
        if (item) {
          if (item.in !== 'bag' || item.from === 'mid' || item.from === 'part') return null;
          const row = this.data.themeBag.items.find(x => x.id === pickup.rowId(item));
          return { ...item, art: row && row.art, effectText: row && row.effectText };
        }
      }
      const bag = this._inventory, raw = this._themeRaw;
      if (!bag || !raw || bag.confirmed !== raw || !bag.accepts(raw) || raw.inventoryEnabled !== true ||
          this._themePending || raw.status !== 'ACTIVE') return null;
      return (raw.contents || []).find(x => x.kind === 'ITEM' && !x.pending && Number.isSafeInteger(x.quantity) && x.quantity > 0 && pickup.idOf(x) === id);
    },
    _freeBagJob() {
      if (!this._bagJob) return;
      clearTimeout(this._bagJob.timer); this._bagJob = null;
      if (!this._playDisposed) this.setData({ themeBagBusy: false });
    },
    /** 一次来几件,一件件提示。背包得的和宠物捡的排同一队,不会两张叠着;上面盖着别的画面时由 _gainOver 挂到那一层,回 true 就是接了;给 null 是收掉。_gainBusy 说别的还在演:等它完了再出 */
    _showGains(cards) {
      const incoming = Array.isArray(cards) ? cards : [];
      const queue = [];
      for (let i = 0; i < incoming.length; i++) {
        const c = incoming[i];
        if (c && !this.data.carol && (c.pickupSurprise || c.storyPickup || c.source === 'story_pickup')) {
          const rawItem = c.item && typeof c.item === 'object' ? c.item : { id: c.id, name: c.name || String(c.t || '').replace(/^获得\s*/, ''), content: c.s || c.effectText };
          this.addPickupSurprise(rawItem, c.opts);
          continue;
        }
        queue.push(c);
      }
      this._gains = (this._gains || []).concat(queue);
      if (this._gainTimer || !this._gains.length) return;
      if (this._gainBusy && this._gainBusy()) { this._gainTimer = setTimeout(() => { this._gainTimer = null; if (!this._playDisposed) this._showGains([]); }, GAIN_LOOK); return; }
      const card = Object.assign(this._gains.shift(), { k: Date.now() }), over = this._gainOver;
      if (!(over && over(card))) this.setData({ pReward: card });
      this._gainTimer = setTimeout(() => {
        this._gainTimer = null; if (this._playDisposed) return;
        if (this._gainOver) this._gainOver(null);
        this._showGains([]);
      }, GAIN_MS);
    },
    _applyZeroHpView(view) {
      const zero = presentZeroHp(view), key = view.sessionId + ':' + (zero && zero.episodeId || '');
      if (key !== this._zeroHpKey) {
        this._zeroHpKey = key; this._zeroHpDueKey = null;
        this.setData({ zeroHpError: '', zeroHpPermissionDenied: false });
      }
      this._zeroHpClock = zero && Number.isFinite(zero.serverNow) && Number.isFinite(zero.deadlineAt)
        ? { receivedAt: Date.now(), serverNow: zero.serverNow, deadlineAt: zero.deadlineAt } : null;
      this.setData({ zeroHpView: zero, zeroHpCountdown: '' });
      this._stopZeroHpTimer(); this._startZeroHpTimer();
      if ((view.result || view.resultCard || {}).reason === 'HP_ZERO' && this._zeroHpResultSession !== view.sessionId && !this._themeHidden) {
        this._zeroHpResultSession = view.sessionId;
        this.setData({ themeBackpackOpen: false, advancedPlay: { show: false, node: null }, playKit: { show: false, kit: null } });
        this.openThemeResultCard();
      }
    },
    _startZeroHpTimer() {
      if (this._themeHidden || this._zeroHpTimer || !this._zeroHpClock || !this.data.zeroHpView || this.data.zeroHpView.phase !== 'RECOVERING' || this.data.isMock || this.data.isPreview) return;
      this._tickZeroHpClock();
      this._zeroHpTimer = setInterval(() => this._tickZeroHpClock(), 1000);
    },
    _stopZeroHpTimer() { if (this._zeroHpTimer) clearInterval(this._zeroHpTimer); this._zeroHpTimer = null; },
    _tickZeroHpClock() {
      const clock = this._zeroHpClock, zero = this.data.zeroHpView;
      if (!clock || !zero) return;
      const seconds = Math.max(0, Math.ceil((clock.deadlineAt - clock.serverNow - (Date.now() - clock.receivedAt)) / 1000));
      this.setData({ zeroHpCountdown: seconds > 0 ? Math.floor(seconds / 60) + '分' + seconds % 60 + '秒（预计）' : '时间已到，正在确认恢复状态' });
      const key = this._zeroHpKey + ':' + clock.deadlineAt;
      // 倒计时只显示估算，到点仍须服务器回读确认恢复或超时。
      if (!seconds && zero.canSync && this._zeroHpDueKey !== key && !this._themeSending && !this.data.zeroHpBusy && !this._gameplayPending && !this._themePending && !this._planPending && !this._tradePending) {
        this._zeroHpDueKey = key; this.syncZeroHpState();
      }
    },
    syncZeroHpState() {
      if (!this.data.zeroHpView || !this.data.zeroHpView.canSync || this.data.zeroHpBusy) return Promise.resolve(false);
      return this._themeGameplayCommand({ operation: 'ZERO_HP_SYNC' });
    },
    async syncZeroHpSteps() {
      const zero = this.data.zeroHpView, view = this.data.themeBag;
      if (!zero || !zero.canSteps || this.data.zeroHpBusy || this._themeSending || this.data.isMock || this.data.isPreview) return false;
      if (this._gameplayPending && this._gameplayPending.input.operation.startsWith('ZERO_HP_')) return this.retryThemeBagAction();
      if (this._gameplayPending) { this.setData({ zeroHpError: '请先确认上一条操作' }); return false; }
      if (this._themePending || this._planPending || this._tradePending) { this.setData({ zeroHpError: '请先确认上一条操作' }); return false; }
      const epoch = this._themeEpoch || 0, episodeId = zero.episodeId, sessionId = view.sessionId;
      this.setData({ zeroHpBusy: true, zeroHpError: '', zeroHpPermissionDenied: false });
      try {
        const weRun = await new Promise((resolve, reject) => wx.login({
          success: login => {
            if (epoch !== (this._themeEpoch || 0)) { resolve(null); return; }
            if (!login || !login.code) { reject({ message: '微信登录态获取失败，请重试' }); return; }
            wx.getWeRunData({
              success: run => run && run.encryptedData && run.iv ? resolve({ episodeId, code: login.code, encryptedData: run.encryptedData, iv: run.iv }) : reject({ message: '微信运动数据未获取，请重试' }),
              fail: error => {
                const denied = !error || !error.errMsg || /auth|deny|denied|scope/i.test(error.errMsg);
                reject({ message: denied ? '需要授权微信运动。请开启微信运动权限后重试同步' : '微信运动数据获取失败，请重试', permissionDenied: denied });
              },
            });
          },
          fail: () => reject({ message: '微信登录态获取失败，请重试' }),
        }));
        if (epoch !== (this._themeEpoch || 0)) return false;
        if (this.data.themeBag.sessionId !== sessionId || !this.data.zeroHpView || this.data.zeroHpView.episodeId !== episodeId || !this.data.zeroHpView.canSteps) {
          this.setData({ zeroHpError: '恢复状态已更新，请重新同步' }); return false;
        }
        return await this._themeGameplayCommand({ operation: 'ZERO_HP_STEPS', weRun });
      } catch (error) {
        if (epoch === (this._themeEpoch || 0)) this.setData({ zeroHpError: error.message || '同步失败，请重试', zeroHpPermissionDenied: error.permissionDenied === true });
        return false;
      } finally { if (epoch === (this._themeEpoch || 0)) this.setData({ zeroHpBusy: false }); }
    },
    openZeroHpWeRunSettings() {
      if (!this.data.zeroHpPermissionDenied || this.data.zeroHpBusy) return;
      const epoch = this._themeEpoch || 0;
      wx.openSetting({ success: result => {
        if (epoch !== (this._themeEpoch || 0)) return;
        const granted = result.authSetting && result.authSetting['scope.werun'] === true;
        this.setData({ zeroHpPermissionDenied: !granted, zeroHpError: granted ? '已开启微信运动，请重新同步' : '请开启微信运动权限后重试同步' });
      }, fail: () => { if (epoch === (this._themeEpoch || 0)) this.setData({ zeroHpError: '设置未打开，请重试' }); } });
    },
    _applyThemeView(view, quiet, readOwner) {
      const session = bagSession(this), dice = diceBag(this.data), id = dice && bagId(view.sessionId);
      if (dice && view !== this._themeRaw && !(this._inventory && this._inventory.confirmed === view)) {
        const changed = this._themeRaw && id !== bagId(this._themeRaw.sessionId);
        if (this._themeRaw && !changed && view.version < this._themeRaw.version) return;
        if (!session && id && this._inventory && this._inventory.owner === bagOwner(this, id) && this._isPlayAccountCurrent()) return;
        if (!session && (this._inventory || (!this._bagRun && (this._bagBare || changed)))) {
          inventory(this, true, view);
          return;
        }
        // 未绑定局时，只有本页发起且归属未变的库存读取能建立首份投影，完成回包不能自证归属。
        if (!session && !this._bagRun && !this.data.isMock && !this.data.isPreview && (!id || readOwner !== bagOwner(this))) return;
        // 首读未回也可能已绑定掷骰局。节点重载暂缺局号时，仍按这局核对带局号的回包。
        if (id && ((session && id !== session) || (this._bagRun && this._bagRun.owner !== bagOwner(this, id)))) return;
      }
      acts.warm();   // 背包有东西了：点了才跑的那些先取好
      // 局号缺着且有没确认的命令：归属仍记原来那一局，免得局号回来时被当成换了局。
      if (session || !(this._inventory && this._inventory.command)) this._themeOwner = viewOwner(this, session, view);
      this._themeRaw = view;
      if (this._bagRun) view = Object.assign({}, view, { hpName: this._bagRun.panel.nameOf('hp', { hp: view.hpName }), awaitingChallenge: false, zeroHp: null });   // 掷骰局归零只有恢复球；没起名字的叫 HP，费用、效果那些字一起换
      const previous = this.data.themeBag;
      if (previous.sessionId === view.sessionId) { const ids = new Set((previous.events || []).map(e => e.id)); const added = (view.events || []).find(e => !ids.has(e.id)); if (added) toast(added.name || '获得新线索'); }
      const bare = present(view, this.data.nodes), next = this._bagRun ? this._bagView(bare) : bare;
      if (!this._bagRun && this._bagBare) Object.assign(next, { taskRows: null, healRow: null });   // 急停关掉掷骰:清掉上一包留下的两行
      if (this._bagRun) { if (!quiet && previous.sessionId === view.sessionId) this._showGains(gainCards(previous, next)); }
      else if (previous.sessionId === view.sessionId) { const r = gainCard(previous, next); if (r) this.setData({ pReward: r }); }   // 原型 stats.js rewardCard
      if (previous.sessionId && previous.sessionId !== view.sessionId) this.setData({ themeRecoveryText: '', themeQuestReceiptText: '' });  // L02-094
      const sameRound = previous.sessionId === view.sessionId && previous.world && view.world && previous.world.round === view.world.round;
      const acceptKeys = sameRound && this._themePlanAcceptanceDirty ? this.data.themePlanAcceptKeys || [] : view.world && view.world.ownAcceptance && view.world.ownAcceptance.planKeys || [];
      if (!sameRound) this._themePlanAcceptanceDirty = false;
      next.planRows = next.planRows.map(row => ({ ...row, acceptSelected: acceptKeys.includes(row.proposalKey) }));
      this._themeView = view;
      retainBag(this);
      const retry = (this._inventory && this._themePending) || (this._gameplayPending && this._gameplayPending.input.operation.startsWith('ZERO_HP_'));
      const nextTabs = tabsForPage(this);
      const viewPatch = { themeBag: viewBag(next), themePlanAcceptKeys: acceptKeys, themeBagError: retry && this.data.themeBagUnknown ? this.data.themeBagError : '' };
      if (!sameTabs(this.data.themeBagTabs, nextTabs)) viewPatch.themeBagTabs = nextTabs;
      this.setData(viewPatch);
      if (this._itemListener) {
        const bag = this._inventory, raw = this._themeRaw;
        const ok = bag && bag.confirmed === raw && bag.accepts(raw) && !this._themePending && !this.data.themeBagUnknown &&
          raw.status === 'ACTIVE' && raw.inventoryEnabled === true;
        const items = ok && Array.isArray(raw.contents) && raw.contents.filter(x => x.kind === 'ITEM' && !x.pending &&
          typeof x.id === 'string' && /^[a-z][a-z0-9_]{0,31}$/.test(x.id) && typeof x.name === 'string' && x.name.trim() &&
          Number.isSafeInteger(x.quantity) && x.quantity > 0 &&
          next.items.some(b => b.kind === 'ITEM' && b.id === x.id && b.name === x.name && b.quantity === x.quantity));
        this._itemListener(items ? { version: raw.version, items: items.map(({ id, name, quantity }) => ({ id, name, quantity })) } : null);
      }
      this._applyZeroHpView(view);
      if (this._applyR5OutcomeView) this._applyR5OutcomeView(view);
      if (this._applyPlayerOpsView) this._applyPlayerOpsView(view);
      if (this._themeChallengeNodeId && this.data.playKit && this.data.playKit.kit) {
        if (view.awaitingChallenge === false) {
          this._themeChallengeNodeId = null;
          this.setData({ advancedPlay: { show: false, node: null }, playKit: { show: false, kit: null } });
        } else this.setData({ 'playKit.kit.challenge': view.challenge || null });
      }
      const preview = this.data.themeTradePreview;
      if (preview && (preview.revision !== view.revision || preview.authorityEpoch !== view.authorityEpoch
        || !this.data.themeBag.tradeTargets.some(row => String(row.teamId) === String(preview.payload.toTeamId) && row.enabled))) this.setData({ themeTradePreview: null });
      this._stopThemePoll(); this._startThemePoll();
    },
    _startThemePoll() {
      const bag = this.data.themeBag;
      if (this._themeHidden || this._themeTimer || !bag.sessionId || !(bag.timeEggs || bag.stepEggs || bag.awaitingChallenge || bag.zeroHp && ['RECOVERING', 'AWAITING_BASELINE'].includes(bag.zeroHp.phase) || this.data.themeBackpackOpen && (bag.planRows || []).length) || !['ACTIVE', 'RUNNING'].includes(bag.status)) return;
      this._themeTimer = setInterval(() => { if (!this._themeSending) return (bag.stepEggs && this._themeStepSyncDue() ? this._syncPolledThoughts() : Promise.resolve()).then(() => this.refreshThemeBackpack()); }, bag.awaitingChallenge || bag.zeroHp && ['RECOVERING', 'AWAITING_BASELINE'].includes(bag.zeroHp.phase) || (bag.planRows || []).length ? 10000 : 30000);
    },
    // L02-013
    _themeStepSyncDue(now) {
      const at = now || Date.now();
      if (this._themeStepSyncAt && at - this._themeStepSyncAt < STEP_SYNC_MS) return false;
      this._themeStepSyncAt = at;
      return true;
    },
    // L02-013:轮询带回的伏笔行没变就不 setData;进度或应验变了照常写回。
    // 路线 setData 的回调在回包之后才跑,伏笔行就画在那个回调里,所以闸要留到回调结束。
    _syncPolledThoughts() {
      if (typeof this._syncThoughts !== 'function') return Promise.resolve(false);
      const before = thoughtRowSignature(this._routeState);
      const raw = this.setData;
      let armed = true, settled = false, pending = 0, inPollCb = false;
      const release = () => {
        if (!settled || pending > 0) return;
        armed = false;
        if (this.setData !== raw) this.setData = raw;
      };
      this.setData = (patch, cb) => {
        if (inPollCb && thoughtRowSignature(this._routeState) === before && paintsThoughtRows(patch)) return;
        if (!armed || typeof cb !== 'function') return raw.call(this, patch, cb);
        pending += 1;
        return raw.call(this, patch, () => {
          const prev = inPollCb;
          inPollCb = true;
          try { cb(); } finally { inPollCb = prev; pending -= 1; release(); }
        });
      };
      return Promise.resolve(this._syncThoughts([])).then((value) => { settled = true; release(); return value; }, (error) => { settled = true; release(); throw error; });
    },
    _stopThemePoll() {
      if (this._themeTimer) clearInterval(this._themeTimer);
      this._themeTimer = null;
      if (diceBag(this.data) && this._themeHidden && !this._playDisposed && this.data.themeBackpackOpen) {
        const patch = {};
        renewButtons(this, patch);
        if (Object.keys(patch).length) this.setData(patch);
      }
    },
    refreshThemeBackpack() {
      const later = this._themeWait ? 2 : 0; this._themeWait = false;   // 进页那一次往后放(net-lane.js);别处来要就马上发
      if (this.data.isMock || this.data.isPreview) return Promise.resolve(false);
      if (this.data.themeBag.scope === 'TEAM') return this._loadPlayerGameModule();
      if (!this.data.topicId) return Promise.resolve(false);
      const owner = bagOwner(this), dice = !!(this.data.dice && this.data.dice.on && !this.data.carol);
      let bag = inventory(this);
      if (!bag && needsInventory(this)) {
        if (this._themePending && this.data.themeBagUnknown) this.setData({ themeBagError: '操作结果未确认，点击重试' });
        return Promise.resolve(false);
      }
      if (bag && this._themePending) {
        if (!this.data.themeBagUnknown) return Promise.resolve(false);
        this.setData({ themeBagError: '操作结果未确认，点击重试' });
      }
      const same = this._loadingBag === bag && this._loadingOwner === owner;
      if (this._themeLoading && same && (later || !this._themeLate)) return this._themeLoading;
      const epoch = this._themeEpoch || 0;
      const params = Object.assign({ topicId: this.data.topicId }, this._sessionParams());
      this._loadingOwner = owner;
      this._loadingBag = bag;
      if (bag) {
        params.sessionId = bag.session;
        bag.confirmed = null;
        if (this._itemListener) this._itemListener(null, true);
      }
      retainBag(this);
      // net-lane 仍可合并旧读取。旧请求结束前，同参数跨模式的每次读取都要独立发出。
      const reads = bagReads.get(this) || new Map(), key = JSON.stringify(params);
      const prior = reads.get(key), fresh = prior && prior.turn !== this._bagTurn;
      this._themeLate = !fresh && !!later;
      const read = req('/api/play/theme/state', 'GET', params, null, true, fresh ? 'new' : later);
      const loading = (bag ? read.catch(() => ({ netFail: true })) : read).then(res => {
        if (epoch !== (this._themeEpoch || 0) || this._themeLoading !== loading || dice !== !!(this.data.dice && this.data.dice.on && !this.data.carol)) return false;
        // 首次读取可能早于掷骰局绑定，回包时仍须核对发起时的归属。
        if (!bag && (this._bagRun || needsInventory(this))) {
          bag = inventory(this);
          if (!bag) return false;
        }
        if (owner !== bagOwner(this) || (bag && !bag.current())) {
          if (bag && this._inventory === bag && !bagSession(this)) inventory(this, false, res.data);
          return false;
        }
        if (res.code == 200 && res.data) {
          if (this.data.themeBag.scope === 'TEAM') return false;
          if (!bag && dice) {
            if (this._isPlayAccountCurrent && !this._isPlayAccountCurrent()) return false;
            bag = inventory(this, false, null, bagId(res.data.sessionId));
          }
          if (bag && !bag.accepts(res.data)) {
            if (bag.early && !bag.view && !bag.command) this._inventory = null;
            return false;
          }
          if (bag) bag.view = bag.confirmed = res.data;
          this._applyThemeView(res.data, false, owner);
          if (this._routeState && String(this._routeState.sessionId) === String(res.data.sessionId) && this._routeState.version < res.data.version && !this._themeSending) refreshBagRoute(this, bag);
          if (this.data.chapterFull && !(bag && this._themePending)) this._enterThemeChapter();
          if (res.data.status !== 'ACTIVE') this._stopThemePoll();  // L02-015
          if (res.data.stepEggs) { this._askWeRunOnce(); if (!this._themeStepBaseline) { this._themeStepBaseline = true; this._syncThoughts([]); } }
          return true;
        }
        // Older themes have no inventory configuration. Retain life HUD from journey rules.
        if (this.data.themeBackpackOpen && !(bag && this._themePending) && !(this._bagRun && !this._themeView)) this.setData({ themeBagError: res.msg || '背包暂未加载，点击重试' });
        return false;
      }).finally(() => {
        if (reads.get(key) && reads.get(key).loading === loading) reads.delete(key);
        if (this._themeLoading !== loading) return;
        this._themeLoading = null; this._loadingBag = null;
        if (bag && !bag.current()) inventory(this);
        else if (bag && !bag.confirmed && this._itemListener) this._itemListener(null);
      });
      if (!fresh) {
        reads.set(key, { turn: this._bagTurn, loading });
        bagReads.set(this, reads);
      }
      this._themeLoading = loading;
      return loading;
    },
    bagTabsFor() {
      return tabsForPage(this);
    },
    openThemeBackpack() {
      if (this._bagRun) { this._applyBagRun(this._bagRun.run); if (this.loadClueBook) this.loadClueBook(); }
      const tabs = tabsForPage(this);
      const openCast = tabs.some((t) => t.key === 'cast') && Number(this.data.castUnread) > 0;
      const tab = openCast ? 'cast' : (this.data.themeBag.awaitingChallenge || this.data.themeBag.healRow || this.data.zeroHpView ? 'game' : 'items');
      this.setData({ themeBagTabs: tabs, themeBackpackOpen: true, themeBackpackTab: tab, themeBagError: '' });
      return this.refreshThemeBackpack();
    },
    addPickupSurprise(item, opts) {
      const o = opts || {};
      if (this.data.carol || o.isCarol || o.carol || !item || typeof item !== 'object') return null;
      const name = String(item.name || '神秘小物');
      const id = String(item.id != null ? item.id : 'surprise_' + name).trim();
      if (!id) return null;
      const picked = collectPickedIds(this, o);
      if (picked.has(id)) return null;
      const res = pickupSurprise(item, Object.assign({ bag: this.data.themeBag, pickedIds: picked }, o));
      if (!res) return null;
      picked.add(id);
      this._storyPickedIds = Array.from(picked);
      if (this._roadPickupState && typeof this._roadPickupState === 'object') {
        const roadIds = Array.isArray(this._roadPickupState.storyPickedIds) ? this._roadPickupState.storyPickedIds.slice() : [];
        if (!roadIds.some((x) => String(x) === id)) roadIds.push(id);
        this._roadPickupState = Object.assign({}, this._roadPickupState, { storyPickedIds: roadIds });
      } else {
        this._roadPickupState = { carrying: null, bag: [], storyPickedIds: [id], toast: '', popup: false, badgeDelta: 0 };
      }
      this.setData({ themeBag: viewBag(res.bag), pickupSurprise: res });
      return res;
    },
    openThemeGameplay() { this.setData({ sessionToolsOpen: false, themeBackpackOpen: true, themeBackpackTab: (this.data.themeBag.planRows || []).length || this.data.themeBag.actionRows.length || this.data.themeBag.tradeTargets.length || this.data.themeBag.tradeRows.length || this.data.themeBag.awaitingChallenge || this.data.themeBag.healRow ? 'game' : 'items', themeBagError: '' }); return this.refreshThemeBackpack(); },
    _applyThemeTeamView(player, projection) {
      this._applyThemeView(Object.assign({}, player, { scope: 'TEAM', sessionId: projection.sessionId,
        activityId: projection.activityId, revision: projection.revision, status: projection.status, claimOnly: rewards.ended(player),
        availableActions: projection.availableActions || [], inventoryEnabled: true,
        hpEnabled: typeof player.hp === 'number', authorityEpoch: player.authorityEpoch }));
    },
    closeThemeBackpack() { this.setData({ themeBackpackOpen: false }); },
    /* 大字号:阅读段用已有的 --cy-type-sheet-title,不另加字体。本机偏好,跟减少动效一样不跟账号走。 */
    toggleReadingBig() {
      const on = !this.data.readingBig;
      writeReadingBig(on);   // 没写上就只改这一屏
      this.setData({ readingBig: on });
    },
    /* 走完一站,收藏先落到屏幕中间再缩进顶栏背包。
     * 玩家页 pages/play/index.js 这次不改。正式游玩在 onComplete 里、节点第一次被标成 done(patchCompleted 写回 nodes 之后)
     * 调 this.issueThemeCollectible(node);试玩在 _completePreviewNode 里同样调一次。跳过的站不要调。组件按节点 id 去重。 */
    issueThemeCollectible(node) {
      const bag = typeof this.selectComponent === 'function' ? this.selectComponent('#tb-sheet') : null;
      if (!bag || typeof bag.issueCollectible !== 'function') return false;
      return bag.issueCollectible(node);
    },
    // 2026-12-05 业主:点页签,弹窗高度跟着内容滑到新高度(behaviors/content-fit.js);内容按页签顺序的方向滑入
    changeThemeBackpackTab(e) {
      const key = e.currentTarget && e.currentTarget.dataset.key || e.detail.key;
      const from = this.data.themeBackpackTab;
      const tabs = tabsForPage(this);
      if (key === 'cast' && !tabs.some((t) => t.key === 'cast')) return;
      if (key !== from) announceContentChange(this, '#tb-sheet', tabDirection(tabs.map((t) => t.key), from, key));
      this.setData({ themeBackpackTab: key });
    },
    // 背包物资动作：团队局走团队命令（只有 ITEM_USE/ITEM_DISCARD/ITEM_RECEIVE），个人局走主题动作
    _themeCommand(operation, contentId, discardOwned) {
      const view = this.data.themeBag;
      if (!this._themePending && !this._gameplayPending && rewards.ended(view) && (operation !== 'RECEIVE' || !rewards.canClaim(view, contentId))) return Promise.resolve(false);
      if (view.scope === 'TEAM') return this._themeGameplayCommand(Object.assign({ operation: 'ITEM_' + operation, contentId }, discardOwned === undefined ? {} : { discardOwned }));
      return this._themePersonalCommand(operation, contentId, discardOwned);
    },
    // 通用局在任务结算/路线推进时发章节奖励；只有旧版个人局发送章节动作。
    _themeChapterCommand(operation, contentId) {
      if (this.data.themeBag.scope === 'TEAM' || this.data.themeBag.runtimeScope === 'PLAYER' || rewards.ended(this.data.themeBag)) return Promise.resolve(true);
      return this._themePersonalCommand(operation, contentId);
    },
    _themePersonalCommand(operation, contentId, discardOwned) {
      const pending = this._themePending, bag = inventory(this);
      if (pending !== this._themePending || (!bag && needsInventory(this))) return Promise.resolve(false);
      if (this._themeSending) return Promise.resolve(false);
      if (this._gameplayPending || this._tradePending || this._planPending) { toast('请先确认上一条操作'); return Promise.resolve(false); }
      if (this._themePending && (this._themePending.operation !== operation || this._themePending.contentId !== contentId)) { toast('请先重试上一条操作'); return Promise.resolve(false); }
      const view = this.data.themeBag;
      const session = view.sessionId || (bag && pending && !bag.view && pending.sessionId);
      if (!session || this.data.isPreview || this.data.isMock) return Promise.resolve(false);
      if (bag && (bagId(session) !== bag.session || (pending && pending !== bag.command))) return Promise.resolve(false);
      if (bag && !pending && /^(USE|DISCARD|RECEIVE)$/.test(operation) && (!bag.view || bag.view !== this._themeRaw || !bag.accepts(bag.view))) return Promise.resolve(false);
      if (!this._themePending && rewards.ended(view) && (operation !== 'RECEIVE' || !rewards.canClaim(view, contentId))) return Promise.resolve(false);
      const command = this._themePending || Object.assign({ sessionId: view.sessionId, expectedVersion: view.version, actionId: 'bag_' + Date.now().toString(36) + Math.random().toString(36).slice(2), operation, contentId }, discardOwned === undefined ? {} : { discardOwned });
      this._themePending = command; this._themeSending = true;
      if (!pending && diceBag(this.data)) retries.set(command, { owner: buttonOwner(this) });
      if (bag) {
        bag.command = command; bag.confirmed = null;
        this._themeLoading = null;
        if (this._itemListener) this._itemListener(null);
      }
      this.setData({ themeBagBusy: true, themeBagError: '' });
      const epoch = this._themeEpoch || 0, turn = this._bagTurn;
      bagWrites.add(this);
      const sent = req('/api/play/theme/action', 'POST', command, { 'content-type': 'application/json' }, true);
      return (bag ? sent.catch(() => ({ netFail: true })) : sent).then(res => {
        if (turn !== this._bagTurn || epoch !== (this._themeEpoch || 0)) return false;
        if (bag && !bag.current()) {
          if (this._themePending === command) inventory(this, false, res.data);
          if (this._themePending === command) this.setData({ themeBagUnknown: true, themeBagError: '操作结果未确认，点击重试' });
          return false;
        }
        if (res.code == 200 && res.data) {
          const fresh = String(res.data.sessionId) === String(command.sessionId) && Number(res.data.version) > Number(command.expectedVersion);
          if (bag && (!fresh || !bag.accepts(res.data))) {
            this.setData({ themeBagUnknown: true, themeBagError: '操作结果未确认，点击重试' });
            return this.refreshThemeBackpack().then(() => false);
          }
          this._themePending = null; this.setData({ themeBagUnknown: false });
          if (bag) bag.view = bag.confirmed = res.data;
          this._applyThemeView(res.data);
          if (operation === 'RECEIVE') { toast('待领奖励已领取'); this.setData({ themePendingClaim: null }); }
          bagFeedback(operation, view, contentId, this.data.reducedMotion);
          // L02-015
          return (fresh ? Promise.resolve(true) : this.refreshThemeBackpack()).then(() => refreshBagRoute(this, bag)).then(() => true);
        }
        if (res.netFail || (bag && (res.httpFail || res.code == 200))) this.setData({ themeBagUnknown: true, themeBagError: '操作结果未确认，点击重试' });
        else {
          this._themePending = null; const message = res.msg || '操作失败';
          this.setData({ themeBagUnknown: false });
          return this.refreshThemeBackpack().then(() => { if (turn === this._bagTurn && (!bag || bag.current())) this.setData({ themeBagError: message }); return false; });
        }
        return false;
      }).finally(() => {
        if (turn !== this._bagTurn || (bag && this._inventory !== bag)) return;
        bagWrites.delete(this);
        if (bag && !this._themePending) bag.command = null;
        this._themeSending = false;
        if (epoch === (this._themeEpoch || 0)) this.setData({ themeBagBusy: false });
      });
    },
    _bagButtonValid(e, sheet) {
      const data = e.currentTarget && e.currentTarget.dataset || {};
      const epoch = sheet ? data.claimEpoch : data.retryEpoch;
      if (!diceBag(this.data)) return epoch == null;
      if (!this.data.themeBackpackOpen || this._playDisposed || this._themeHidden || (this._isPlayAccountCurrent && !this._isPlayAccountCurrent())) return false;
      if (sheet) return !this._themePending && !this._gameplayPending && !!epoch && epoch === sheet.epoch && this._claimKey === claimKey(this, sheet.source);
      const pending = this._gameplayPending || this._themePending;
      if (!pending) return data.retryEpoch === 'read';
      const retry = retries.get(pending);
      if (this._inventory) inventory(this);
      if (!retry || !epoch || retry.epoch !== epoch || pending !== (this._gameplayPending || this._themePending)) return false;
      const bound = this._inventory && pending === this._inventory.command;
      if (bound ? !this._inventory.current() : retry.owner !== buttonOwner(this)) return false;
      retry.used = true;
      return true;
    },
    closeThemeCostChoice() { this.setData({ themeCostChoice: null }); },
    /** 预渲染图(item-art.js)还没上 OSS 或加载失败:这一件回落 cy-illus 插图 */
    onThemeItemArtError(e) {
      const i = Number(e.detail && e.detail.i !== undefined ? e.detail.i : e.currentTarget.dataset.i);   // proto-bag bind:arterror {i}
      if (i >= 0 && this.data.themeBag.items[i] && this.data.themeBag.items[i].art) this.setData({ ['themeBag.items[' + i + '].art']: '' });
      if (this.data.themeItemDetail && this.data.themeItemDetail.art) this.setData({ 'themeItemDetail.art': '' });
    },
    closeThemeQuestChoice() { this.setData({ themeQuestChoice: null }); },
    closeThemeRewardPreview() { this._themePreviewSequence = (this._themePreviewSequence || 0) + 1; this.setData({ themeRewardPreview: null }); },
    closeThemePendingClaim() { if (!this._themeSending) this.setData({ themePendingClaim: null }); },
    async _readThemeGameplayReceipt(failureMessage) {
      const pending = this._gameplayPending;
      if (!pending) return false;
      const { command } = pending, team = command.activityId != null;
      const epoch = this._themeEpoch || 0, turn = this._bagTurn;
      bagWrites.add(this);
      this._themeSending = true; this.setData({ themeBagBusy: true });
      try {
        const result = team ? await client().readReceipt(command.activityId, command.requestId) : null;
        if (turn !== this._bagTurn || epoch !== (this._themeEpoch || 0)) return false;
        const receipt = result && result.receipt;
        const matched = receipt && receipt.action === command.action && receipt.requestId === command.requestId && String(receipt.activityId) === String(command.activityId);
        const applied = matched && result.status === 'matched';
        const failed = matched && result.status === 'business-error' && receipt.outcome === 'FAILED';
        if (applied || failed || failureMessage) this._gameplayPending = null;
        if (failureMessage) this._themeCommandError = failureMessage;
        if (applied && pending.input.previewVersion) this.closeThemeRewardPreview();
        await this.refreshThemeBackpack(); await this.refreshRouteState();
        if (turn !== this._bagTurn || epoch !== (this._themeEpoch || 0)) return false;
        this.setData({ themeBagUnknown: !applied && !failed && !failureMessage, themeBagError: applied ? '' : failureMessage || (failed ? result.message : (pending.error ? pending.error + '；' : '') + '操作结果待确认，请勿重复提交') });
        return !!applied;
      } finally { if (turn === this._bagTurn) { bagWrites.delete(this); this._themeSending = false; if (epoch === (this._themeEpoch || 0)) this.setData({ themeBagBusy: false }); } }
    },
    _themeGameplayCommand(input) {
      const view = this.data.themeBag;
      if (this._themeSending || !view.sessionId || this.data.isPreview || this.data.isMock) return Promise.resolve(false);
      if (this._themePending || this._tradePending || this._planPending) { toast('请先确认上一条操作'); return Promise.resolve(false); }
      if (this._gameplayPending && JSON.stringify(this._gameplayPending.input) !== JSON.stringify(input)) { toast('请先确认上一条操作'); return Promise.resolve(false); }
      if (this._gameplayPending && input.operation.startsWith('QUEST_') && this.data.themeBagUnknown) return this._readThemeGameplayReceipt();
      if (!this._gameplayPending && rewards.ended(view) && (input.operation !== 'ITEM_RECEIVE' || !rewards.canClaim(view, input.contentId))) return Promise.resolve(false);
      const team = view.scope === 'TEAM';
      const payload = team ? { contentId: input.contentId } : null;
      if (team && input.operation.startsWith('QUEST_')) { delete payload.contentId; payload.questKey = input.contentId; }
      if (team && input.operation === 'OPERATION_START') { delete payload.contentId; payload.operationKind = 'FACILITY'; payload.operationKey = input.contentId; }
      if (team && input.operation === 'OPERATION_CANCEL') delete payload.contentId;
      if (team && input.operation === 'FACILITY_USE') { delete payload.contentId; payload.facilityKey = input.contentId; }
      if (team && input.operation === 'RECOVER') { delete payload.contentId; payload.recoveryKey = input.contentId; }
      if (team && input.operation.startsWith('ZERO_HP_')) delete payload.contentId;
      const selections = {};
      for (const key of ['costOption', 'choiceKey', 'discardRewards', 'previewVersion', 'discardOwned', 'weRun']) if (input[key] !== undefined) selections[key] = input[key];
      if (!this._gameplayPending) {
        const participant = gameplay.participantChoice(view, input);
        if (participant.error) { this.setData({ themeBagError: participant.error }); return Promise.resolve(false); }
        if (participant.participants) selections.participants = participant.participants;
      }
      if (team) Object.assign(payload, selections);
      if (team && input.operation === 'QUEST_RESOLVE' && !this._gameplayPending) Object.assign(payload, coop.resolveFields(view.cooperation, input.contentId));
      const command = this._gameplayPending ? this._gameplayPending.command : team
        ? { activityId: view.activityId, requestId: 'pg-theme-' + Date.now() + '-' + Math.random().toString(36).slice(2), expectedRevision: input.expectedRevision === undefined ? view.revision : input.expectedRevision,
          action: input.operation, payload, authorityEpoch: input.authorityEpoch === undefined ? view.authorityEpoch : input.authorityEpoch }
        : Object.assign({ sessionId: view.sessionId, expectedVersion: input.expectedVersion === undefined ? view.version : input.expectedVersion,
          actionId: 'theme_' + Date.now() + Math.random().toString(36).slice(2), operation: input.operation, contentId: input.contentId },
          selections);
      const retry = retries.get(this._gameplayPending);
      this._gameplayPending = { input, command }; this._themeSending = true;
      if (diceBag(this.data)) retries.set(this._gameplayPending, retry || { owner: buttonOwner(this) });
      this.setData({ themeBagBusy: true, themeBagError: '' });
      const epoch = this._themeEpoch || 0, turn = this._bagTurn;
      bagWrites.add(this);
      return req(team ? '/api/game/session/command' : '/api/play/theme/gameplay-action', 'POST', command, { 'content-type': 'application/json' }, true).then(res => {
        if (turn !== this._bagTurn || epoch !== (this._themeEpoch || 0)) return false;
        const receipt = res.data || {};
        if (input.operation.startsWith('QUEST_') && res.code != 200 && !res.netFail && !res.httpFail) this._gameplayPending.error = res.msg || '操作失败';
        if (input.operation.startsWith('QUEST_') && (res.code != 200 || team && (receipt.replayed || receipt.outcome !== 'APPLIED' || receipt.requestId !== command.requestId || receipt.action !== command.action || String(receipt.activityId) !== String(command.activityId)))) return this._readThemeGameplayReceipt(!team && !res.netFail && !res.httpFail && res.code != 200 ? res.msg || '操作失败' : undefined);
        const sameReceipt = team && String(receipt.activityId) === String(command.activityId)
          && receipt.requestId === command.requestId && receipt.action === command.action
          && Number.isSafeInteger(receipt.receiptId) && receipt.receiptId > 0
          && Number.isSafeInteger(receipt.revision);
        if (res.code == 200 && (team ? sameReceipt && receipt.outcome === 'APPLIED'
          : res.data && String(receipt.sessionId) === String(command.sessionId) && Number.isSafeInteger(receipt.version))) {
          this._gameplayPending = null;
          this.setData({ themeBagUnknown: false });
          const result = team ? receipt.result && (receipt.result.result || receipt.result) || {} : receipt.settlement || {};
          const text = trade.recoveryText(result, gameplay.labels(view).hp);
          const questText = gameplay.questReceiptText(input.operation, result, view);
          if (text) { toast(text); this.setData({ themeRecoveryText: text }); }
          else if (questText) toast(questText);
          if (input.operation.startsWith('QUEST_')) this.setData({ themeQuestReceiptText: questText });
          else if (input.operation === 'ITEM_RECEIVE') toast('待领奖励已领取');
          if (input.previewVersion) this.closeThemeRewardPreview();
          if (input.operation === 'ITEM_RECEIVE') this.setData({ themePendingClaim: null });
          const staleZeroReceipt = input.operation.startsWith('ZERO_HP_') && (String(receipt.sessionId) !== String(this.data.themeBag.sessionId) || this.data.themeBag.version > receipt.version);
          if (!team && !staleZeroReceipt) this._applyThemeView(receipt);
          return this.refreshThemeBackpack().then(() => input.operation.startsWith('QUEST_') ? this.refreshRouteState() : true).then(() => true);
        }
        if (input.operation.startsWith('QUEST_')) return this._readThemeGameplayReceipt();
        if (res.netFail || res.httpFail || res.code == 200 && (team ? !sameReceipt || receipt.outcome === 'PENDING' : true)) this.setData({ themeBagUnknown: true, themeBagError: '操作结果未确认，点击重试' });
        else {
          this._gameplayPending = null;
          const message = team && sameReceipt && receipt.outcome === 'FAILED' ? receipt.result && receipt.result.reason || '操作失败' : res.msg || '操作失败';
          this._themeCommandError = message;
          return this.refreshThemeBackpack().then(() => { if (turn === this._bagTurn) this.setData({ themeBagUnknown: false, themeBagError: message }); return false; });
        }
        return false;
      }).catch(() => {
        if (turn === this._bagTurn && epoch === (this._themeEpoch || 0)) this.setData({ themeBagUnknown: true, themeBagError: '操作结果未确认，点击重试' });
        return false;
      }).finally(() => { if (turn === this._bagTurn) { bagWrites.delete(this); this._themeSending = false; if (epoch === (this._themeEpoch || 0)) this.setData({ themeBagBusy: false }); } });
    },
    openThemeChallenge(e) {
      const id = Number(e.currentTarget.dataset.id);
      const challenge = this.data.themeBag.challenge || {};
      if (rewards.ended(this.data.themeBag) || !this.data.themeBag.awaitingChallenge || challenge.disabledReason || !this.data.themeBag.challengeNodes.some(row => row.id === id)) return;
      const node = this._nodeById(id);
      if (!node) { this.setData({ themeBagError: '挑战节点尚未加载，请稍后重试' }); return; }
      this._themeChallengeNodeId = id;
      this.setData({ themeBackpackOpen: false, advancedPlay: { show: true, node }, playKit: { show: false, kit: null } });
    },
    _themeChapterIndex() {
      const chapterId = (this.data.chapter || {}).id;
      const binding = (this.data.themeBag.chapterBindings || []).find(c => String(c.chapterId) === String(chapterId));
      return binding ? binding.index : -1;
    },
    _endThemeChapter() {
      if (this._chapterReadCursor) return Promise.resolve(true);
      const index = this._themeChapterIndex();
      if ((this.data.nodes || []).some(n => String(n.chapterId) === String((this.data.chapter || {}).id) && !n.done)) return Promise.resolve(true);
      if (!(this.data.themeBag.chapterIndexes || []).includes(index)) return Promise.resolve(true);
      return this.refreshThemeBackpack().then(() => this._themeChapterCommand('CHAPTER_END', String(index)));
    },
    _enterThemeChapter() {
      if (typeof this._syncCityFrame === 'function') this._syncCityFrame();
      if (this._chapterReadCursor) return;
      if (!this.data.themeBag.sessionId || this.data.isPreview || this.data.isMock) return;
      const index = this._themeChapterIndex();
      if (index < 0 || !(this.data.themeBag.chapterIndexes || []).includes(index) || this._themeChapterEntered === index || this._themeSending) return;
      this._themeChapterEntered = index;
      this._themeChapterCommand('CHAPTER_START', String(index)).then(ok => { if (!ok) this._themeChapterEntered = null; });
    },
  };
  return { ...bagMethods, ...acts.methods(kit(req)) };
}
/* 原型 itemGive → rewardCard:新进背包的物品(装下了 / 背包满了先放待领取),一件一张 */
function gainCards(prev, next) {
  if (!prev || !(prev.items || prev.pendingRows)) return [];
  const had = new Set((prev.items || []).concat(prev.pendingRows || []).map(i => String(i.id)));
  const fresh = rows => (rows || []).filter(i => !had.has(String(i.id)) && !i.part && !i.lostGift);   // 零件挖到那一下宠物模式自己弹过了
  const card = (x, s) => {
    const name = x.name || '物品';
    const out = { g: String(name).slice(0, 1), t: '获得 ' + name, s, k: Date.now() };
    if (x && (x.pickupSurprise || x.storyPickup || x.source === 'story_pickup')) {
      out.storyPickup = true;
      out.item = x;
    }
    return out;
  };
  return fresh(next.items).map(x => card(x, (x.effectText || '随身物资') + ' · 已装进背包')).concat(fresh(next.pendingRows).map(x => card(x, '背包满了，先放在待领取')));
}
/* 没开掷骰:只提示第一件 */
function gainCard(prev, next) { return gainCards(prev, next)[0] || null; }

const BASE_BAG_TABS = [{ key: 'items', label: '物品' }, { key: 'clues', label: '线索' }, { key: 'game', label: '任务' }];

function sameTabs(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i];
    if (!x || !y || x.key !== y.key || x.label !== y.label || !!x.unread !== !!y.unread) return false;
  }
  return true;
}

function collectPickedIds(page, opts) {
  const ids = new Set();
  const add = (val) => {
    if (val instanceof Set) val.forEach(add);
    else if (Array.isArray(val)) val.forEach(add);
    else if (val != null && String(val).trim() !== '') ids.add(String(val).trim());
  };
  if (page) {
    add(page._storyPickedIds);
    const road = page._roadPickupState;
    if (road && typeof road === 'object') {
      add(road.storyPickedIds);
      if (road.carrying && road.carrying.id != null) add(road.carrying.id);
      if (Array.isArray(road.bag)) road.bag.forEach((x) => { if (x && x.id != null) add(x.id); });
    }
  }
  if (opts && opts.pickedIds) add(opts.pickedIds);
  return ids;
}

/* 捡到惊喜小物:随机归到玩家或阿鹏名下,并写入背包副本;圣诞颂歌保持原样不触发 */
function pickupSurprise(item, opts) {
  const o = opts || {};
  if (o.isCarol || o.carol || !item || typeof item !== 'object') return null;
  const rng = typeof o.rng === 'function' ? o.rng : Math.random;
  const pickApeng = rng() >= 0.5;
  const foundBy = pickApeng ? 'apeng' : 'player';
  const apengName = String(o.apengName || '阿鹏');
  const foundByName = pickApeng ? apengName : '你';
  const name = String(item.name || '神秘小物');
  const id = String(item.id != null ? item.id : 'surprise_' + name).trim();
  if (!id) return null;
  if (o.pickedIds) {
    const picked = o.pickedIds instanceof Set ? o.pickedIds : new Set(Array.isArray(o.pickedIds) ? o.pickedIds.map((x) => String(x).trim()) : []);
    if (picked.has(id)) return null;
  }
  const entry = Object.assign({}, item, {
    id,
    kind: item.kind || 'ITEM',
    name,
    quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
    initial: String(item.initial || name.slice(0, 1)),
    effectText: item.effectText || item.content || '随身物资',
    foundBy,
    foundByName,
    surpriseLine: pickApeng ? apengName + '捡到了「' + name + '」' : '你捡到了「' + name + '」',
  });
  const base = o.bag && typeof o.bag === 'object' ? o.bag : { items: [] };
  const items = Array.isArray(base.items) ? base.items.slice() : [];
  if (!items.some((x) => x && String(x.id) === id)) items.push(entry);
  const bag = Object.assign({}, base, { items });
  bag.counts = countsOf(bag);
  return { item: entry, foundBy, foundByName, surpriseLine: entry.surpriseLine, bag };
}

function tabsForPage(p) {
  const d = (p && p.data) || {};
  return bagTabsFor(d.themeBagTabs, { isCarol: d.carol, cast: d.cast, castUnread: d.castUnread });
}

/* 角色页签动态拼接:仅非圣诞颂歌且 cast.on 且有角色卡时才追加第 4 页签 */
function bagTabsFor(tabs, opts) {
  const o = opts || {};
  const source = Array.isArray(tabs) && tabs.length ? tabs : BASE_BAG_TABS;
  const base = source.filter((t) => t && t.key !== 'cast').map((t) => Object.assign({}, t));
  const cast = o.cast;
  const showCast = !(o.isCarol || o.carol) && !!(cast && cast.on && Array.isArray(cast.cards) && cast.cards.length > 0);
  if (showCast) base.push({ key: 'cast', label: '角色', unread: Number(o.castUnread) > 0 });
  return base;
}

module.exports = { gainCard, gainCards, pickupSurprise, bagTabsFor, present, methods, kit, countsOf, bagFeedback, data: Object.assign({}, trade.data, plans.data, { zeroHpView: null, zeroHpCountdown: '', zeroHpBusy: false, zeroHpError: '', zeroHpPermissionDenied: false, themeBag: { contents: [], items: [], clues: [], slots: [], pendingRows: [], actionRows: [], challengeNodes: [], planRows: [], tradeTargets: [], tradeRows: [], used: 0, capacity: 6, hpEnabled: false, counts: countsOf({}) }, themeBackpackOpen: false, themeBackpackTab: 'items', themeBagTabs: BASE_BAG_TABS.map((t) => Object.assign({}, t)), themeCostChoice: null, themeRewardPreview: null, themePendingClaim: null, themeItemDetail: null, themeQuestChoice: null, themeBagBusy: false, themeBagUnknown: false, themeBagError: '', themeQuestReceiptText: '', readingBig: false, bagRunOn: false }) };
