'use strict';
// Late-used theme-backpack refresh / command / gameplay / chapter actions loaded on demand from subpackagePass.
const toast = require('../../../utils/toast.js');

function thoughtRowSignature(route) {
  try { return JSON.stringify((route && route.thoughts) || []); }
  catch (e) { return ''; }
}
function paintsThoughtRows(patch) {
  if (!patch || typeof patch !== 'object') return false;
  return Object.keys(patch).some((key) => key === 'chapterParas' || key === 'chapStory.lines'
    || key.indexOf('chapterParas[') === 0 || key.indexOf('chapStory.lines[') === 0 || key.indexOf('chapStory.lines.') === 0);
}

const GAIN_LOOK = 300;   // 别的还在演,隔这么久再看一眼
const GAIN_MS = 3200;   // 一张「获得」小卡停 2.6 秒再滑走,下一张等它走完

function refreshBagRoute(p, bag) {
  return (!bag || bag.current()) && p.refreshRouteState();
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

// 仅诊断页选组后启用。用现有滚动事件，不加轮询，也不读正文、局号和用户信息。
function trace342(page) {
  const { setData, onStoryScroll, _storyTo } = page;
  const log = page._trace342 = (op, extra = '') => {
    const d = page.data, x = d.dice;
    console.info('[D342]', Date.now(), op, x.look, x.scene, +!!x.lock, +!!x.veil, +!!d.chapterFull,
      d.chapterPrior?.length, d.chapterParas?.length, d.paraLimit, Math.round(page._storyTop || 0), page._storyScrollH, extra);
  };
  page._storyTo = function (node, opt) {
    log('write', [opt.top, +!!opt.animated, this._following ? 'follow' : '', this._storyTouchAt].join('/'));
    return _storyTo.call(this, node, opt);
  };
  page.onStoryScroll = function (e) {
    const prev = this._storyTop, result = onStoryScroll.call(this, e);
    if (this._storyTop !== prev) log('scroll', this._storyTouchAt);
    return result;
  };
  page.setData = function (patch, cb) {
    const keys = Object.keys(patch).filter(k => /^(chapterFull|chapterPrior|chapterParas|chapterGameAnchor|paraLimit|order|dice[.](scene|soft|quiet|veil|lock|edge|floor))$/.test(k));
    const result = setData.call(this, patch, cb);
    if (keys.length) log('patch', keys.join(','));
    return result;
  };
}

function methods(deps) {
  const {
    req, bagOwner, inventory, needsInventory, bagSession, bagId, bagReads, retainBag,
    tabsForPage, pickupSurprise, viewBag,
    writeReadingBig, announceContentChange, tabDirection, rewards, buttonOwner,
    diceBag, retries, bagWrites, bagFeedback, claimKey, client, gameplay, coop, trade,
    presentZeroHp, present, viewOwner, gainCards, gainCard, sameTabs,
  } = deps;
  const api = {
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
      this._gainOn = true;   // 亮着的时候，飞进背包那一样等它收
      this._gainTimer = setTimeout(() => {
        this._gainTimer = null; this._gainOn = false; if (this._playDisposed) return;
        if (this._gainOver) this._gainOver(null);
        this._showGains([]);
        if (!this._gainOn && this._resumeStoryMoments) this._resumeStoryMoments();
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
      if (!diceBag(this.data) || zero || this.data.zeroHpView || this.data.zeroHpCountdown) this.setData({ zeroHpView: zero, zeroHpCountdown: '' });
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
    _tickZeroHpClock() {
      const clock = this._zeroHpClock, zero = this.data.zeroHpView;
      if (!clock || !zero) return;
      const seconds = Math.max(0, Math.ceil((clock.deadlineAt - clock.serverNow - (Date.now() - clock.receivedAt)) / 1000));
      this.setData({ zeroHpCountdown: seconds > 0 ? Math.floor(seconds / 60) + '分' + seconds % 60 + '秒（预计）' : '时间已到，正在确认恢复状态' });
      const key = this._zeroHpKey + ':' + clock.deadlineAt;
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
        if (!session && !this._bagRun && !this.data.isMock && !this.data.isPreview && (!id || readOwner !== bagOwner(this))) return;
        if (id && ((session && id !== session) || (this._bagRun && this._bagRun.owner !== bagOwner(this, id)))) return;
      }
      if (deps.warmActs) deps.warmActs();
      if (session || !(this._inventory && this._inventory.command)) this._themeOwner = viewOwner(this, session, view);
      const redraw = dice && view === this._themeRaw;
      this._themeRaw = view;
      if (this._bagRun) view = Object.assign({}, view, { hpName: this._bagRun.panel.nameOf('hp', { hp: view.hpName }), awaitingChallenge: false, zeroHp: null });
      const previous = this.data.themeBag;
      if (previous.sessionId === view.sessionId) { const ids = new Set((previous.events || []).map(e => e.id)); const added = (view.events || []).find(e => !ids.has(e.id)); if (added) toast(added.name || '获得新线索'); }
      const bare = present(view, this.data.nodes), next = this._bagRun ? this._bagView(bare) : bare;
      if (!this._bagRun && this._bagBare) Object.assign(next, { taskRows: null, healRow: null });
      if (this._bagRun) { if (!quiet && previous.sessionId === view.sessionId) this._showGains(gainCards(previous, next)); }
      else if (previous.sessionId === view.sessionId) { const r = gainCard(previous, next); if (r) this.setData({ pReward: r }); }
      if (previous.sessionId && previous.sessionId !== view.sessionId) this.setData({ themeRecoveryText: '', themeQuestReceiptText: '' });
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
      // 同一份回执重排也可能换了章节任务。只略过完全相同的画面，新回执仍要更新逻辑层的非枚举字段。
      if (redraw && !this._themePending && !this._gameplayPending &&
          JSON.stringify(previous) === JSON.stringify(viewPatch.themeBag)) delete viewPatch.themeBag;
      if (dice && JSON.stringify(this.data.themePlanAcceptKeys) === JSON.stringify(acceptKeys)) delete viewPatch.themePlanAcceptKeys;
      if (dice && this.data.themeBagError === viewPatch.themeBagError) delete viewPatch.themeBagError;
      if (Object.keys(viewPatch).length) this.setData(viewPatch);
      if (!viewPatch.themeBag && this._moments) this._resumeStoryMoments();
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
    refreshThemeBackpack() {
      const later = this._themeWait ? 2 : 0; this._themeWait = false;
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
      const reads = bagReads.get(this) || new Map(), key = JSON.stringify(params);
      const prior = reads.get(key), fresh = prior && prior.turn !== this._bagTurn;
      this._themeLate = !fresh && !!later;
      const read = req('/api/play/theme/state', 'GET', params, null, true, fresh ? 'new' : later);
      const loading = (bag ? read.catch(() => ({ netFail: true })) : read).then(res => {
        if (epoch !== (this._themeEpoch || 0) || this._themeLoading !== loading || dice !== !!(this.data.dice && this.data.dice.on && !this.data.carol)) return false;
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
          // 普通个人背包没有掷骰局的 accepts 检查。迟到的旧快照不能撤销已确认的领取或消耗。
          if (!bag && !dice && !this.data.carol && bagSession(this)) {
            const session = bagSession(this), view = res.data, last = this._themeRaw;
            if (bagId(view.sessionId) !== session || !Number.isSafeInteger(view.version)
                || view.version < (this._routeState?.version || 0)
                || (bagId(last?.sessionId) === session && view.version < last.version)) return false;
          }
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
          if (res.data.status !== 'ACTIVE') this._stopThemePoll();
          if (res.data.stepEggs) { this._askWeRunOnce(); if (!this._themeStepBaseline) { this._themeStepBaseline = true; this._syncThoughts([]); } }
          return true;
        }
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
    chooseD342() {
      const d = this.data;
      if (this.renderer !== 'webview' || !d.dice?.on || !['survival', 'stardust'].includes(d.dice.look) || d.carol ||
          !['develop', 'trial'].includes(wx.getAccountInfoSync?.()?.miniProgram?.envVersion)) return;
      const itemList = ['A 双遮罩与正文显隐', 'B 两层遮罩', 'C 正文常显', 'D 滚动区渐变遮罩', 'E 正文整面遮罩', 'F 原样只记位置'];
      wx.showActionSheet({ itemList, success: ({ tapIndex: i }) => {
        if (this._playDisposed) return;
        if (!this._trace342) trace342(this);
        this.setData({ d342: ['d342v d342s d342o', 'd342v d342s', 'd342o', 'd342v', 'd342s', ''][i] }, () => {
          this._trace342(itemList[i]);
          wx.showToast({ title: itemList[i], icon: 'none', duration: 900 });
        });
      } });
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
    toggleReadingBig() {
      const on = !this.data.readingBig;
      writeReadingBig(on);
      this.setData({ readingBig: on });
    },
    issueThemeCollectible(node) {
      const bag = typeof this.selectComponent === 'function' ? this.selectComponent('#tb-sheet') : null;
      if (!bag || typeof bag.issueCollectible !== 'function') return false;
      return bag.issueCollectible(node);
    },
    changeThemeBackpackTab(e) {
      const key = e.currentTarget && e.currentTarget.dataset.key || e.detail.key;
      const from = this.data.themeBackpackTab;
      const tabs = tabsForPage(this);
      if (key === 'cast' && !tabs.some((t) => t.key === 'cast')) return;
      if (key !== from) announceContentChange(this, '#tb-sheet', tabDirection(tabs.map((t) => t.key), from, key));
      this.setData({ themeBackpackTab: key });
    },
    _themeCommand(operation, contentId, discardOwned) {
      const view = this.data.themeBag;
      if (!this._themePending && !this._gameplayPending && rewards.ended(view) && (operation !== 'RECEIVE' || !rewards.canClaim(view, contentId))) return Promise.resolve(false);
      if (view.scope === 'TEAM') return this._themeGameplayCommand(Object.assign({ operation: 'ITEM_' + operation, contentId }, discardOwned === undefined ? {} : { discardOwned }));
      return this._themePersonalCommand(operation, contentId, discardOwned);
    },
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
    onThemeItemArtError(e) {
      const i = Number(e.detail && e.detail.i !== undefined ? e.detail.i : e.currentTarget.dataset.i);
      if (i >= 0 && this.data.themeBag.items[i] && this.data.themeBag.items[i].art) this.setData({ ['themeBag.items[' + i + '].art']: '' });
      if (this.data.themeItemDetail && this.data.themeItemDetail.art) this.setData({ 'themeItemDetail.art': '' });
    },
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
  return api;
}

module.exports = { methods };
