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
const ops = clickMixin(() => require.async('../../../subpackagePass/play/utils/theme-backpack-ops.js'), [
  '_showGains', '_applyZeroHpView', '_startZeroHpTimer', '_tickZeroHpClock',
  'syncZeroHpState', 'syncZeroHpSteps', 'openZeroHpWeRunSettings', '_applyThemeView', '_syncPolledThoughts',
  'refreshThemeBackpack', 'openThemeBackpack', 'addPickupSurprise', 'openThemeGameplay',
  '_applyThemeTeamView', 'toggleReadingBig', 'issueThemeCollectible', 'changeThemeBackpackTab',
  '_themeCommand', '_themeChapterCommand', '_themePersonalCommand',
  'onThemeItemArtError', '_readThemeGameplayReceipt', '_themeGameplayCommand',
  'openThemeChallenge', '_themeChapterIndex', '_endThemeChapter', '_enterThemeChapter',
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
function matchesPlayerBag(p, session, v) {
  return session === bagId(v.sessionId) && (v.scope == null || v.scope === 'PLAYER') &&
    (v.topicId == null || String(v.topicId) === String(p.data.topicId)) &&
    (v.activityId == null || String(v.activityId) === String(p.data.activityId || 0)) &&
    Number.isSafeInteger(v.version) && v.version >= ((p._routeState || {}).version || 0);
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
      return bag.current() && matchesPlayerBag(p, session, v) &&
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
    if (p._moments && patch.themeBag) p._resumeStoryMoments();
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
      if (this.data.carol || !id) return null;
      const dice = diceBag(this.data), bound = this._bagRun, session = bagSession(this);
      if (!session || !this._isPlayAccountCurrent || !this._isPlayAccountCurrent() || this.data.themeBagUnknown) return null;
      if (bound) {
        if (!dice || bound.owner !== bagOwner(this, session) || bagId(bound.run.sessionId) !== session) return null;
        const item = (bound.run.items || []).find(x => pickup.idOf(x) === id);
        if (item) {
          if (item.in !== 'bag' || item.from === 'mid' || item.from === 'part') return null;
          const row = this.data.themeBag.items.find(x => x.id === pickup.rowId(item));
          return { ...item, art: row && row.art, effectText: row && row.effectText };
        }
      }
      const bag = this._inventory, raw = this._themeRaw;
      if (!raw || raw.inventoryEnabled !== true || this._themePending || raw.status !== 'ACTIVE') return null;
      if (dice || bag) {
        if (!bag || bag.confirmed !== raw || !bag.accepts(raw)) return null;
      } else {
        // 普通局只读本人的背包回包，不把正文标记当成物品，也不切换背包的读写方式。
        if (this._themeView !== raw || this._themeOwner !== bagOwner(this, session) ||
            !matchesPlayerBag(this, session, raw)) return null;
      }
      return (raw.contents || []).find(x => x.kind === 'ITEM' && !x.pending && Number.isSafeInteger(x.quantity) && x.quantity > 0 && pickup.idOf(x) === id);
    },
    _freeBagJob() {
      if (!this._bagJob) return;
      clearTimeout(this._bagJob.timer); this._bagJob = null;
      if (!this._playDisposed) this.setData({ themeBagBusy: false });
    },
    _stopZeroHpTimer() { if (this._zeroHpTimer) clearInterval(this._zeroHpTimer); this._zeroHpTimer = null; },
    _startThemePoll() {
      const bag = this.data.themeBag;
      if (this._themeHidden || this._themeTimer || !bag.sessionId || !(bag.timeEggs || bag.stepEggs || bag.awaitingChallenge || bag.zeroHp && ['RECOVERING', 'AWAITING_BASELINE'].includes(bag.zeroHp.phase) || this.data.themeBackpackOpen && (bag.planRows || []).length) || !['ACTIVE', 'RUNNING'].includes(bag.status)) return;
      this._themeTimer = setInterval(() => { if (!this._themeSending) return (bag.stepEggs && this._themeStepSyncDue() ? this._syncPolledThoughts() : Promise.resolve()).then(() => this.refreshThemeBackpack()); }, bag.awaitingChallenge || bag.zeroHp && ['RECOVERING', 'AWAITING_BASELINE'].includes(bag.zeroHp.phase) || (bag.planRows || []).length ? 10000 : 30000);
    },
    _themeStepSyncDue(now) {
      const at = now || Date.now();
      if (this._themeStepSyncAt && at - this._themeStepSyncAt < STEP_SYNC_MS) return false;
      this._themeStepSyncAt = at;
      return true;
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
    bagTabsFor() {
      return tabsForPage(this);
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
    closeThemeBackpack() {
      this.setData({ themeBackpackOpen: false });
      if (this._moments) this._resumeStoryMoments();
    },
    closeThemeCostChoice() { this.setData({ themeCostChoice: null }); },
    closeThemeQuestChoice() { this.setData({ themeQuestChoice: null }); },
    closeThemeRewardPreview() { this._themePreviewSequence = (this._themePreviewSequence || 0) + 1; this.setData({ themeRewardPreview: null }); },
    closeThemePendingClaim() { if (!this._themeSending) this.setData({ themePendingClaim: null }); },
  };
  return { ...bagMethods, ...ops.methods(opsKit(req, client)), ...acts.methods(kit(req)) };
}
function opsKit(req, client) {
  const c = client || themeCommand.clientFor(req);
  return {
    req, bagOwner, inventory, needsInventory, bagSession, bagId, bagReads, retainBag,
    refreshBagRoute, tabsForPage, collectPickedIds, pickupSurprise, viewBag,
    writeReadingBig, announceContentChange, tabDirection, rewards, buttonOwner,
    diceBag, retries, bagWrites, bagFeedback, claimKey, client: c, gameplay, coop, trade,
    presentZeroHp, present, viewOwner, gainCards, gainCard, sameTabs,
    thoughtRowSignature, paintsThoughtRows, GAIN_LOOK, GAIN_MS,
    warmActs: () => acts.warm(),
  };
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
function gainCard(prev, next, page) {
  if (page && page._moments && !page.data.carol && !diceBag(page.data)) {
    // 正文标记由阅读进度触发，其他新物品仍按原顺序提示。
    const marks = page._moments.marks;
    next = { ...next, items: next.items.filter(x => !marks.some(m => m.id && m.id === pickup.idOf(x))) };
  }
  return gainCards(prev, next)[0] || null;
}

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

module.exports = { gainCard, gainCards, pickupSurprise, bagTabsFor, present, methods, kit, opsKit, countsOf, bagFeedback, data: Object.assign({}, trade.data, plans.data, { zeroHpView: null, zeroHpCountdown: '', zeroHpBusy: false, zeroHpError: '', zeroHpPermissionDenied: false, themeBag: { contents: [], items: [], clues: [], slots: [], pendingRows: [], actionRows: [], challengeNodes: [], planRows: [], tradeTargets: [], tradeRows: [], used: 0, capacity: 6, hpEnabled: false, counts: countsOf({}) }, themeBackpackOpen: false, themeBackpackTab: 'items', themeBagTabs: BASE_BAG_TABS.map((t) => Object.assign({}, t)), themeCostChoice: null, themeRewardPreview: null, themePendingClaim: null, themeItemDetail: null, themeQuestChoice: null, themeBagBusy: false, themeBagUnknown: false, themeBagError: '', themeQuestReceiptText: '', readingBig: false, bagRunOn: false }) };
