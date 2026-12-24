const { applyPreviewAction } = require('../../../../utils/game-preview-action.js');
const toast = require('../../../../utils/toast.js');
const { id, integer } = require('../../utils/orient-score-view.js'); const { act } = require('../../utils/net-lane.js');
const photoPending = require('../../utils/advanced-photo-pending.js');
const clientCapabilities = require('../../utils/client-capabilities.js');
const { kitTypeLabel } = require('../../utils/play-stage-pops.js');
const app = getApp();
const { safeUserMessage } = require('../../../../utils/transport/safe-user-message.js');
const { buildActionKey, buildUnitId } = require('../../utils/play-action-key.js');
const { canContinue, isR5, feedbackWritable } = require('../../utils/playkit-r5-segments.js');

const { bundledMerchantGameAudioPath } = require('../../utils/merchant-game-assets.js');

// 本地锁定到期后不再把这一局钉死。到期只解除锁定,不自动重发。
const LOCAL_LOCK_MS = 120000;
/** r17-L07(c5 P0-2):/advanced/start 预发结果只在这么久内有效;过期 / 换账号 / 换站作废,开局照常重新请求。 */
const PREFETCH_TTL_MS = 45000;

// L02-108:成功判定只有这一种写法(原先 == 200 / === '200' / Number() 混用)
const isOk = (res) => !!res && Number(res.code) === 200;

/** 网关 5xx:请求没进应用。业务 code 500 不是网关。 */
function isGateway5xx(res) {
  if (!res || typeof res !== 'object') return false;
  const http = Number(res.httpStatus);
  const code = Number(res.code);
  if (http === 502 || http === 503 || http === 504 || code === 502 || code === 503 || code === 504) return true;
  return http >= 500 && http <= 599 && !Number.isFinite(code);
}

function stampHttp(body, status) {
  if (body && typeof body === 'object') {
    if (body.httpStatus == null && status != null) body.httpStatus = Number(status);
    return body;
  }
  return { httpStatus: Number(status) || 0, msg: body == null ? '' : String(body) };
}

Component({
  properties: {
    show: { type: Boolean, value: false },
    hidePanel: { type: Boolean, value: false },
    mute: { type: Boolean, value: false },   // 新题面开着：出错、断网都由它自己说，这张面板连遮罩都不出（hidePanel 挡不住出错和断网）
    // proto/sheetsA-r8:站点卡按外观换皮(与工具卡 / 背包同一套材质),不再是一张纯黑卡
    look: { type: String, value: '' },
    node: { type: Object, value: null },
    activityId: { type: null, value: '' },
    topicId: { type: null, value: '' },
    preview: { type: Boolean, value: false },
    mock: { type: Boolean, value: false },
    continueLabel: { type: String, value: '' },   // 玩完后底栏那颗钮的字;空 = 「继续基础任务」
    reducedMotion: { type: Boolean, value: false }   // 页面传:外壳底栏升起的过渡在减弱动态下直接出现
  },
  data: {
    _kind: 'base',
    _title: '',
    _kitLabel: '',
    loading: false,
    acting: false,
    error: '',
    // unknown：请求已发出但结果未知。不是失败，也不能当成功——保持锁定，
    // 所有局只读原请求回执；负向查询不解除未知状态。
    unknown: false,
    photoRetryable: false,
    originalRetryable: false,
    unknownText: '',
    readingBack: false,
    state: null,
    currentStep: null,
    members: [],
    remainingSeconds: null,
    leaderboard: [],
    leaderboardLoading: false,
    leaderboardError: false,
    playingDrawId: ''
  },
  observers: {
    look(v) { this.setData({ _kind: (/look(?:-pop)?--(stardust|paper|survival|cyber)\b/.exec(v) || [])[1] || 'base' }); },
    // 站名本身带「N · 」编号(官方主题 1 · 东方华尔街…):卡头只要站名
    // 真机 z29:开局回包前(实测要几秒)这张卡只有站名 + 一行小字,读着像空白;占位写上这一站的玩法名(与开始卡同一份 kitTypeLabel)
    node(n) { const t = String((n && (n.gameTitle || n.name)) || ''); this.setData({ _title: t.replace(/^\s*\d+\s*[·.、]\s*/, ''), _kitLabel: kitTypeLabel(n) }); },
    'show,node.nodeId': function (show, nodeId) {
      /* f-play V3-11:同一个打开着的节点只开局一次。父页每次 setData 重新传 node(试玩里会话视图回来就给节点挂新的 previewKit)
         都会触发这里;不判就又 start → hydrate → 回传会话 → 父页再挂 previewKit → 再 start,相册试玩在 rig 里就此死循环、渲染进程崩掉。
         打开(show 由假变真)或换了节点才重开;关掉清掉记号,下次打开照旧重开。 */
      const key = show && nodeId ? String(nodeId) : '';
      if (key && this._startedFor !== key) { this._startedFor = key; this.start(); }
      if (!show) { this._startedFor = ''; this._requestEpoch = (this._requestEpoch || 0) + 1; if (this.clearLockTimer) this.clearLockTimer(); this.stopTimer(); this.stopDrawAudio(); this.stopBackgroundMusic(); }
    }
  },
  lifetimes: {
    /* 真机 1219(K14):断网时交的答案停在「还没送到」,网回来了也没人管。订阅全局网络状态,断网 → 联网那一下自动重发一次原请求
       (同一幂等键、同一期望版本,重复无害);照片没有原请求可重放时回读核对一次。只在这一次转好时触发,失败了不连发。 */
    attached() {
      const n = app && app.networkStatus;
      if (n) this._offNet = n.subscribe((o) => {
        // z49 Q107d:Android 刚联网那一下常常还没真正通(路由 / DNS 未就绪),立刻重发会再断一次 —— 等 1 秒再发
        if (this._netOff && !o) {
          clearTimeout(this._reconnectT);
          this._reconnectT = setTimeout(() => {
            if (!this._detached && !this._netOff && !this.data.acting) this.data.originalRetryable ? this.resubmitOriginal() : this.resolveUnknown();   // 两者各自再核 unknown / 核对中
          }, 1000);
        }
        this._netOff = o;
      });
    },
    detached() { if (this._offNet) this._offNet(); this._detached = true; this._requestEpoch = (this._requestEpoch || 0) + 1; if (this.clearLockTimer) this.clearLockTimer(); this.stopTimer(); clearTimeout(this._expiryRetry); this.destroyDrawAudio(); this.stopBackgroundMusic(); },
  },
  pageLifetimes: { hide() { this.stopDrawAudio(); } },
  methods: {
    sessionRequestContext() {
      return { memberId: String(app.getUserID() || ''),
        loginGeneration: String(app._loginEpoch || 0),
        sessionId: String((this.data.state || {}).sessionId || ''),
        nodeId: String((this.data.node || {}).nodeId || ''),
        topicId: String(this.data.topicId || ''), activityId: String(this.data.activityId || ''),
        epoch: this._requestEpoch || 0 };
    },
    currentRequestContext(context, requireSession = true) {
      const current = this.sessionRequestContext();
      return current.memberId === context.memberId && current.loginGeneration === context.loginGeneration
        && current.epoch === context.epoch && current.nodeId === context.nodeId
        && current.topicId === context.topicId && current.activityId === context.activityId
        && (!requireSession || current.sessionId === context.sessionId);
    },
    responseMatchesSession(state, context, action) {
      if (!state) return false;
      const same = String(state.sessionId || '') === context.sessionId;
      const old = this.data.state || {};
      const retry = action === 'RETRY' && !!old.challenge
        && String(state.retrySourceSessionId || '') === context.sessionId
        && !!id(state.sessionId)
        && state.ownerType === old.ownerType && String(state.ownerId) === String(old.ownerId)
        && String(state.nodeId) === context.nodeId
        && (!context.topicId || String(state.topicId) === context.topicId)
        && (!context.activityId || String(state.activityId) === context.activityId);
      return (same || retry) && (state.nodeId == null || !context.nodeId || String(state.nodeId) === context.nodeId);
    },
    request(url, method, data) {
      return new Promise((resolve, reject) => {
        /* 真机 z49 Q107d:20 秒兜底。传输层自带 12 秒超时,但走到中途被取消 / 重登分支时可能一直不回调,「提交中…」就永远不收。
           比传输超时长一截,只兜「永远不回」;到点按「结果未知」处理(回执核对 / 原样重发),不当成失败发新键。只认第一次收尾。 */
        let t = 0; const off = method === 'POST' && !/\/start$/.test(url) ? act() : null, end = (fn) => (v) => { if (t) { clearTimeout(t); t = 0; if (off) off(); fn(v); } }, ok = end(resolve), no = end(reject);
        t = setTimeout(() => no(new Error('watchdog')), 20000); if (t.unref) t.unref();
        app.sendRequest({
          hideLoading: true,
          url,
          method,
          data: method === 'GET' ? data : JSON.stringify(data || {}),
          header: method === 'GET' ? undefined : { 'Content-Type': 'application/json' },
          success: (body) => ok(stampHttp(body, 200)),
          successStatusAbnormal: (body, status) => ok(stampHttp(body, status)),
          fail: (err, status) => {
            const failure = err instanceof Error ? err : new Error((err && (err.errMsg || err.msg)) || 'network');
            if (status != null) failure.httpStatus = Number(status);
            no(failure);
          }
        });
      });
    },
    prefetchKey(node) {
      const s = this.sessionRequestContext();
      return [s.memberId, s.loginGeneration, s.activityId, s.topicId, String((node || {}).nodeId || '')].join(':');
    },
    /** r17-L07(c5 P0-2):玩家到站 / 玩法行进入一屏内时,页面先替 start() 把 /advanced/start 发出去。
     *  开局是幂等的(服务端续用已有一局,见 start() 注释),所以提前发不改变服务端权威、UNKNOWN / 回执合同,只是把 ~5s 的串行等待挪到玩家读正文的时间里。
     *  带计时的玩法(开局即起表,deadlineAt = 开局时刻 + 时长)不预发:玩家还没看到就先扣时间不公平。本站有待确认的原请求时也不发,交给 start() 的恢复流程。
     *  依据:官方性能优化指引(developers.weixin.qq.com/miniprogram/dev/framework/performance/)把网络请求从渲染关键路径上挪开;c5 审查实测约 5s 串行等待。 */
    prefetch(node) {
      node = node || {};
      if (this.data.preview || this.data.mock || !node.nodeId || node.done || !node.hasAdvanced) return false;
      const config = node.advancedConfig || {};
      if (config.timer && config.timer.enabled) return false;
      const scope = { activityId: integer(this.data.activityId || 0), topicId: integer(this.data.topicId || 0), nodeId: integer(node.nodeId || 0) };
      if (Object.values(scope).some(value => !value)) return false;
      const key = this.prefetchKey(node), current = this._prefetch;
      if (current && current.key === key && Date.now() - current.at < PREFETCH_TTL_MS) return true;
      const s = this.sessionRequestContext();
      try { if (wx.getStorageSync('advanced-original:' + [s.memberId, s.topicId, s.activityId, String(node.nodeId)].join(':'))) return false; }
      catch (_) { return false; }
      const promise = this.request('/api/play/advanced/start', 'POST', Object.assign({}, scope, clientCapabilities.declaration()));
      this._keep(key, promise);
      return true;
    },
    _keep(key, promise) {
      const p = this._prefetch = { key, at: Date.now(), promise }, bad = () => { p.bad = true; };
      promise.then(res => { if (!isOk(res)) bad(); }, bad);
      return p;
    },
    /** 掷骰的主题:玩家点了,先开局,回来了页面再打开,start() 接着用这一份。没送到、5xx 回 { netFail },确定不行回 { refused: 原话 } */
    open(node) {
      const s = this.sessionRequestContext(), key = this.prefetchKey(node);
      let p = this._prefetch;
      try { if (wx.getStorageSync('advanced-original:' + [s.memberId, s.topicId, s.activityId, String(node.nodeId)].join(':'))) return {}; } catch (_) { return {}; }   // 有没确认的原请求:交给 start() 核对
      const scope = { activityId: integer(this.data.activityId || 0), topicId: integer(this.data.topicId || 0), nodeId: integer(node.nodeId || 0) };
      if (Object.values(scope).some(value => !value)) return {};
      if (!p || p.key !== key || p.bad || Date.now() - p.at >= PREFETCH_TTL_MS) p = this._keep(key, this.request('/api/play/advanced/start', 'POST', Object.assign({}, scope, clientCapabilities.declaration())));
      const no = (res) => { const cant = clientCapabilities.unsupportedNotice(res); return cant || res && res.httpStatus >= 400 && res.httpStatus < 500 ? { refused: safeUserMessage(res, cant || '高级玩法启动失败') } : { netFail: true }; };
      return p.promise.then(res => (isOk(res) ? {} : no(res)), no);
    },
    /** 重进时问一句:这一站在服务器上做到哪了。只给开过的站用(开局幂等,不会重新起表);上次交的还没确认过的,只读原来那一局。问不到 = null */
    peek(node) {
      const s = this.sessionRequestContext();
      let old = null;
      try { old = wx.getStorageSync('advanced-original:' + [s.memberId, s.topicId, s.activityId, String(node.nodeId)].join(':')); } catch (_) { return Promise.resolve(null); }
      const sessionId = old && old.state && old.state.sessionId;
      return (sessionId ? this.request('/api/play/advanced/state', 'GET', { sessionId })
        : this.request('/api/play/advanced/start', 'POST', Object.assign({ activityId: integer(this.data.activityId || 0), topicId: integer(this.data.topicId || 0), nodeId: integer(node.nodeId || 0) }, clientCapabilities.declaration())))
        .then(res => (isOk(res) ? res.data : null), () => null);
    },
    /** 取走本站的预发结果(只用一次):只接成功的回包;失败 / 过期 / 不是这一站 = null,start() 照原样自己请求(含原来的一次安静重试)。 */
    takePrefetch(node) {
      const current = this._prefetch;
      this._prefetch = null;
      if (!current || current.key !== this.prefetchKey(node) || Date.now() - current.at >= PREFETCH_TTL_MS) return null;
      return current.promise.then(res => (isOk(res) ? res : null), () => null);
    },
    pendingKey() {
      const scope = this.sessionRequestContext();
      return 'advanced-original:' + [scope.memberId, scope.topicId, scope.activityId, scope.nodeId].join(':');
    },
    start() {
      const node = this.data.node || {};
      const previousStart = this._startingContext;
      if (this.data.loading && previousStart && this.currentRequestContext(previousStart, false)) return;
      this._requestEpoch = (this._requestEpoch || 0) + 1;
      const context = this._startingContext = this.sessionRequestContext();
      this._unknownCommand = null;
      if (this.data.preview || this.data.mock) {
        const config = node.advancedConfig || {};
        this._previewTypeStartedAt = 0;
        const previewKit = this.data.preview ? node.previewKit || null : null;
        this.hydrate({ nodeId: node.nodeId, previewKit, sessionId: 'preview', status: 'RUNNING', version: 0, config,
          draws: [], branch: config.branch && config.branch.enabled
            ? { currentStepId: config.branch.startStepId, visitedStepIds: [config.branch.startStepId] } : null,
          multiplayer: config.multiplayer && config.multiplayer.enabled
            ? { roles: {}, members: [], completedUnitIds: [], turnIndex: 0 } : null,
          deadlineAt: config.timer && config.timer.enabled ? Date.now() + config.timer.durationSeconds * 1000 : null,
          readyForBase: previewKit ? node.previewReadyForBase === true : !(config.random && config.random.enabled) && !(config.branch && config.branch.enabled)
            && !(config.multiplayer && config.multiplayer.enabled) });
        return;
      }
      try {
        const pending = wx.getStorageSync(this.pendingKey());
        const lockedAt = Number(pending && pending.lockedAt);
        const expired = pending && (!lockedAt || Date.now() - lockedAt >= LOCAL_LOCK_MS);
        if (expired) {
          try { wx.removeStorageSync(this.pendingKey()); } catch (_) {}
        } else if (pending) {
          this._unknownCommand = pending.command;
          this._replayCommand = null;
          this._lockStartedAt = lockedAt;
          this._unknownRequestContext = Object.assign({}, context, { sessionId: String(pending.state.sessionId || '') });
          this.setData({ loading: false, acting: false, unknown: true, readingBack: false, originalRetryable: false,
            state: pending.state, error: '', unknownText: '正在查询原请求结果，请勿重新提交' });
          this.armLockExpiry(lockedAt);
          return this.resolveUnknown();
        }
      } catch (_) {
        this.setData({ loading: false, unknown: true, error: '原请求记录无法读取，暂不启动新动作' });
        return;
      }
      const scope = { activityId: integer(this.data.activityId || 0),
        topicId: integer(this.data.topicId || 0), nodeId: integer(node.nodeId || 0) };
      if (Object.values(scope).some(value => !value)) {
        this.setData({ loading: false, error: '玩法标识不完整，请重新进入' }); return;
      }
      this.setData({ loading: true, acting: false, unknown: false, photoRetryable: false, originalRetryable: false, readingBack: false, error: '', state: null });
      let restored;
      try { restored = photoPending.read(wx, context); }
      catch (error) { this.setData({ loading: false, unknown: true, error: error.message }); return; }
      if (restored) {
        this._photoPending = restored;
        this._unknownCommand = restored.value.command;
        this._unknownAction = 'SUBMIT_PHOTO_CHECK';
        this._unknownVersion = restored.value.command.version;
        return this.request('/api/play/advanced/state', 'GET', { sessionId: restored.value.command.sessionId }).then(res => {
          if (!this.currentRequestContext(context, false)) return;
          const original = Object.assign({}, context, { sessionId: String(restored.value.command.sessionId) });
          if (!isOk(res) || !this.responseMatchesSession(res.data, original)) throw Error('original photo session unavailable');
          this.hydrate(res.data);
          this._unknownRequestContext = this.sessionRequestContext();
          this.setData({ loading: false, unknown: true, readingBack: false, unknownText: '照片结果待确认，请核对原提交' });
        }).catch(() => {
          if (this.currentRequestContext(context, false)) this.setData({ loading: false, unknown: true, error: '照片原局暂时无法读取，请稍后核对' });
        });
      }
      // §27.2:开局 JSON 带本端真实能力声明;缺必需能力时服务端沿原错误信封拒绝,不在本地删内容或跳关。
      /* 真机 z26 Q50:开着的玩法卡头一次偶发「高级玩法启动失败」,点一下重读就好 —— 开局是幂等的(服务端续用已有一局、
         并发插入撞唯一键时读回那一局),所以一次瞬时失败(断网 / 超时 / 5xx / 登录续期那一下)先安静重试一次(700ms),
         仍失败才出错误行;确定拒绝(4xx、能力不足 409)不重试。 */
      const transient = (res) => !res || !(res.httpStatus >= 400 && res.httpStatus < 500);
      const send = () => this.request('/api/play/advanced/start', 'POST', Object.assign({}, scope, clientCapabilities.declaration()));
      const pre = this.takePrefetch(node);   // r17-L07:到站 / 进一屏时已预发的那一次;成功就直接用,否则照常发
      const go = (left, first) => (first || send()).then(res => {
        if (!this.currentRequestContext(context, false)) return;
        if (isOk(res)) return this.hydrate(res.data || {});
        if (left > 0 && transient(res)) return again(left);
        this.setData({ error: safeUserMessage(res, '高级玩法启动失败') }); this.triggerEvent('starterror', { error: this.data.error }); // review-1221 P1-9:就地开的玩法面板是收起的,告诉页面停掉骨架
      }).catch((res) => {
        if (!this.currentRequestContext(context, false)) return;
        // 409 能力不足也走 successStatusAbnormal:是确定拒绝,给服务端原话,不说成网络错误。
        const unsupported = clientCapabilities.unsupportedNotice(res);
        if (!unsupported && left > 0 && transient(res)) return again(left);
        this.setData({ error: unsupported ? safeUserMessage(res, unsupported) : '网络错误，请重试' }); this.triggerEvent('starterror', { error: this.data.error });
      });
      const again = (left) => new Promise(r => setTimeout(r, 700)).then(() => (this.currentRequestContext(context, false) ? go(left - 1) : null));
      go(1, pre ? pre.then(res => res || send()) : null).finally(() => { if (this.currentRequestContext(context, false)) this.setData({ loading: false }); });
    },
    /** 把服务端权威视图抛给页面:v5.1 新玩法的壳是独立 sheet,套不进本面板(sheet 套 sheet),
     *  由页面在面板之外渲染。这里只递数据,不替页面决定弹哪个。 */
    emitSession(state) {
      this.triggerEvent('session', {
        sessionId: state && state.sessionId,
        nodeId: state && state.nodeId,
        version: state && state.version,
        ownerType: state && state.ownerType,
        status: state && state.status,
        canRetry: !!(state && state.canRetry === true),
        score: state && state.score,
        completedUnits: state && state.completedUnits,
        challenge: state && state.challenge,
        config: state && state.config,
        check: state && state.check,
        deadlineAt: state && state.deadlineAt,
        present: state && state.present,
        playKit: (state && state.playKit) || null,
        branch: state && state.branch,
        previewKit: this.data.preview && state ? state.previewKit || null : null,
        readyForBase: !!(state && state.readyForBase),
        /* 故事变量 map:{名字} 替换用。服务端不下发时是 undefined,页面按「没值」处理
           (没兜底就原样留花括号,不渲染成空串)。 */
        vars: (state && state.vars) || null,
        /* 拍物成卡:判过这一次的回包带着刚铸的卡(契约 §10.2「当场看到卡」)。只有那一次动作的回包有,
           回读 /state 没有 —— 页面据此当场揭晓。丢在这一层,那一屏就永远只说「这张过了」。 */
        objectCard: (state && state.objectCard) || null,
        /* P-10/P-11 第四轮 rig 实测:作者「结果反馈」判完那一次的回包带 outcomeFeedback,丢在这一层的话
           题屏不知道作者写了话,判定屏下面仍叠兜底句「再想想 / 不对…」。 */
        outcomeFeedback: (state && state.outcomeFeedback) || null,
        /* 角色信任:选择类站点判完那一次的回包带 trustChanged(改了信任的角色 id),回读 /state 没有 —— 页面据此显示「X会记住这件事」。 */
        trustChanged: (state && Array.isArray(state.trustChanged)) ? state.trustChanged.slice() : null,
      });
    },
    /** 这一步没提交成功:页面据此让拍物成卡那一屏回到取景,别让玩家对着「处理中」干等。 */
    emitActionFail(action, sessionId, reason, refusal) {
      const detail = { action: action || '', sessionId: sessionId == null ? (this.data.state || {}).sessionId : sessionId };
      if (reason) detail.reason = reason;
      if (refusal) detail.refusal = refusal;
      this.triggerEvent('actionfail', detail);
    },
    staleSnapshot(state) {
      const current = this.data.state || {};
      return String(state.sessionId || '') === String(current.sessionId || '')
        && Number(state.version) < Number(current.version);
    },
    hydrate(state) {
      if (state.nodeId != null && this.data.node && this.data.node.nodeId != null
          && String(state.nodeId) !== String(this.data.node.nodeId)) return;
      if (this.staleSnapshot(state)) {
        // 成功动作的当次卡片不是旧快照，仍递交给当前同局页面。
        if (state.objectCard) this.emitSession(Object.assign({}, this.data.state, { objectCard: state.objectCard }));
        return false;
      }
      const config = Object.assign({
        timer: { enabled: false }, random: { enabled: false, drawCount: 0, items: [] },
        branch: { enabled: false, steps: [] }, leaderboard: { enabled: false },
        multiplayer: { enabled: false, roles: [], requiredTurns: 1 }
      }, state.config || {});
      state.config = config;
      state.draws = state.draws || [];
      const roleAssignments = (state.multiplayer || {}).roleAssignments || (state.multiplayer || {}).roles;
      state.multiplayer = Object.assign({ members: [], completedUnitIds: [], turnIndex: 0 }, state.multiplayer || {});
      const branch = state.branch || {};
      const steps = config.branch && Array.isArray(config.branch.steps) ? config.branch.steps : [];
      const currentStep = steps.find(step => step.id === branch.currentStepId) || null;
      const multi = state.multiplayer || {};
      const roles = roleAssignments || {};
      const roleDefinitions = config.multiplayer.roles || [];
      const members = (multi.members || []).map(member => {
        const roleId = roles[String(member.memberId)] || '';
        const role = roleDefinitions.find(item => item.id === roleId);
        return Object.assign({}, member, { roleId,
          roleText: role && role.label || roleId || (roleAssignments ? '待分配' : '角色仅本人可见') });
      });
      if (Number(state.serverNow) > 0) this._clockOffset = Number(state.serverNow) - Date.now();   // r17 L23 c7-P2-12:倒计时按服务端时钟(视图带 serverNow)
      this.setData({ state, currentStep, members, error: '' }, () => {
        this.syncTimer();
        this.syncBackgroundMusic(config.backgroundMusic);
        // L02-107: 榜单只在本局第一次铺开、或状态变了(例如刚完成)时读;每次抽签 / 选择 / 刷新不再重读,手动「刷新」照常
        const boardKey = String(state.sessionId || '') + '|' + String(state.status || '');
        if (config.leaderboard && config.leaderboard.enabled && boardKey !== this._boardKey) { this._boardKey = boardKey; this.loadLeaderboard(); }
      });
      this.emitSession(state);
      return true;
    },
    retry() {
      const state = this.data.state;
      if (this.data.loading || this.data.acting || this.data.unknown || !state || state.canRetry !== true
          || !(['FAILED', 'EXPIRED'].includes(state.status) || state.status === 'COMPLETED' && !!state.challenge)) return false;
      return this.action('RETRY', {});
    },
    action(name, payload, originalPhoto) {
      if (this.data.acting || this.data.unknown || !this.data.state) return;
      if (originalPhoto && (name !== 'SUBMIT_PHOTO_CHECK' || originalPhoto !== this._unknownCommand
          || String(originalPhoto.sessionId) !== String(this.data.state.sessionId))) return;
      if (name === 'CHOOSE' && isR5(this.data.state)
          && !feedbackWritable(this.data.state, { stepId: (this.data.currentStep || {}).id })) return;
      if (this.data.preview || this.data.mock) return this.previewAction(name, payload || {});
      const context = this.sessionRequestContext();
      const sessionId = originalPhoto ? originalPhoto.sessionId : this.data.state.sessionId;
      const version = originalPhoto ? originalPhoto.version : this.data.state.version;
      const body = JSON.parse(JSON.stringify(payload || {}));
      // 幂等键由「session + 服务端 version + 动作 + 入参」派生：同一次意图重试复用同一个键，
      // 服务端 selectByIdempotencyKey 才能 replay；写成功后 version 前进，下一动作自动换键。
      const idempotencyKey = originalPhoto ? originalPhoto.idempotencyKey : buildActionKey(sessionId, version, name, body, context.memberId);
      if (!id(sessionId) || !idempotencyKey) {
        this.setData({ error: '当前玩法状态不完整，请退出节点后重新进入' });
        return;
      }
      this.setData({ acting: true, error: '' });
      const command = {
        sessionId, version, idempotencyKey, action: name, payload: body
      };
      const isPhoto = name === 'SUBMIT_PHOTO_CHECK';
      let capturedPhoto;
      if (isPhoto) {
        try { capturedPhoto = this._photoPending = photoPending.save(wx, context, command); }
        catch (error) { this.setData({ acting: false, error: error.message }); this.emitActionFail(name, sessionId); return Promise.resolve(false); }
      }
      // 普通动作只持久化脱敏身份；照片沿既有 photoPending 保存原本站媒体引用。
      const original = isPhoto ? command : { sessionId, version, idempotencyKey, action: name };
      const originalState = { sessionId, version, nodeId: this.data.state.nodeId,
        ownerId: this.data.state.ownerId, ownerType: this.data.state.ownerType,
        challenge: this.data.state.challenge ? {} : null };
      const pendingKey = this.pendingKey();
      const lockedAt = Date.now();
      this._lockStartedAt = lockedAt;
      try { if (!isPhoto) wx.setStorageSync(pendingKey, { command: original, state: originalState, lockedAt }); }
      catch (_) { this.setData({ acting: false, error: '原请求记录无法保存，尚未提交' }); return; }
      this._replayCommand = isPhoto ? null : command;
      this._unknownCommand = original;
      this._unknownRequestContext = context;
      return this.request('/api/play/advanced/action', 'POST', command).then(res => {
        if (capturedPhoto && isOk(res) && this.responseMatchesSession(res.data, context)) photoPending.clear(wx, capturedPhoto);
        if (!this.currentRequestContext(context)) return;
        if (isPhoto && !isOk(res) && !(res.data && res.data.intentNotExecuted === true)) {
          this._unknownAction = name; this._unknownRequestContext = context;
          this._unknownCommand = JSON.parse(JSON.stringify(command));
          this.enterUnknown(version); return false;
        }
        if (isOk(res)) {
          if (!this.responseMatchesSession(res.data, context, name)) throw new Error('session response mismatch');
          wx.removeStorageSync(pendingKey);
          this._unknownCommand = null;
          this._replayCommand = null;
          this.clearLockTimer();
          this.hydrate(res.data);
          if (!this.currentRequestContext(context, false)) return;
          this.setData({ acting: false, unknown: false, originalRetryable: false });
          return true;
        }
        if (capturedPhoto) photoPending.clear(wx, capturedPhoto);
        if (Number(res.code) === 409 && res.data && this.responseMatchesSession(res.data.view, context)) {
          wx.removeStorageSync(pendingKey);
          this._unknownCommand = null;
          this._replayCommand = null;
          this.clearLockTimer();
          this.hydrate(res.data.view);
          this.setData({ acting: false, error: safeUserMessage(res, '玩法状态已更新，请确认后再操作') });
          this.emitActionFail(name, sessionId, res.data && res.data.reason);
          return false;
        }
        // Explicit 4xx come from ServiceException inside the @Transactional act: rolled back, nothing written.
        const status = Number(res.code);
        if (status >= 400 && status < 500 && status !== 408 && !isGateway5xx(res)) {
          wx.removeStorageSync(pendingKey);
          this._unknownCommand = null;
          this._replayCommand = null;
          this.clearLockTimer();
          this.setData({ acting: false, unknown: false, originalRetryable: false, error: res.data && res.data.reason === 'PHOTO_MODEL_CONSENT_REQUIRED'
            ? '' : safeUserMessage(res, '操作失败，请重试') });
          this.emitActionFail(name, sessionId, res.data && res.data.reason,
            res.errorCode ? { errorCode: res.errorCode, msg: res.msg } : null);
          return false;
        }
        // act can commit before finishPendingCardMint fails. A generic error is not proof of rollback.
        this._unknownAction = name;
        this.enterUnknown(version);
        return false;
      }).catch(() => {
        if (!this.currentRequestContext(context)) return;
        this._unknownAction = name;
        this._unknownRequestContext = context;
        this._unknownCommand = original;
        this.enterUnknown(version);
      });
    },
    /** 请求没拿到响应：服务端可能已写入，只按原意图核对，不能生成新键重复提交。 */
    enterUnknown(sentVersion) {
      this.setData({
        acting: false, unknown: true, photoRetryable: false, originalRetryable: false, error: '',
        unknownText: '结果还没确认，正在确认，请勿重复提交'
      });
      this._unknownVersion = sentVersion;
      this.armLockExpiry(this._lockStartedAt || Date.now());
      this.resolveUnknown();
    },
    clearLockTimer() {
      if (this._lockTimer) { clearTimeout(this._lockTimer); this._lockTimer = null; }
    },
    armLockExpiry(lockedAt) {
      this.clearLockTimer();
      const started = Number(lockedAt) || Date.now();
      this._lockStartedAt = started;
      const left = LOCAL_LOCK_MS - (Date.now() - started);
      if (left <= 0) { this.expireLocalLock(); return; }
      const epoch = this._requestEpoch || 0;
      this._lockTimer = setTimeout(() => {
        if ((this._requestEpoch || 0) !== epoch) return;
        // c1-P1-4:到期不再静默收起横幅 —— 说一句为什么能重新作答了。
        const wasUnknown = !!this.data.unknown;
        this.expireLocalLock();
        if (wasUnknown && !this.data.mute) toast('上次的答案仍未确认，可重新作答');
      }, left);
      if (this._lockTimer && typeof this._lockTimer.unref === 'function') this._lockTimer.unref();
    },
    /** 到期或确认没写入:解除本地锁。不自动重发。 */
    expireLocalLock() {
      this.clearLockTimer();
      try { wx.removeStorageSync(this.pendingKey()); } catch (_) {}
      const held = this.data.unknown || this.data.acting;
      const heldAction = this._unknownAction || (this._unknownCommand || {}).action;
      this._unknownCommand = null;
      this._replayCommand = null;
      this.setData({ unknown: false, originalRetryable: false, readingBack: false, unknownText: '', acting: false });
      // z49 Q107d:锁解开了就告诉页面,让玩法组件的「提交中…」也放开(原来只解本组件的锁,玩法卡一直转)
      if (held) this.emitActionFail(heldAction, null, 'LOCK_RELEASED');
    },
    canReplayOriginal() {
      const command = this._replayCommand;
      if (!command || command.action === 'SUBMIT_PHOTO_CHECK') return false;
      if (!command.idempotencyKey || command.version == null || command.version === '') return false;
      return !!command.payload && typeof command.payload === 'object';
    },
    markOriginalRetryable() {
      const started = this._lockStartedAt || Date.now();
      if (Date.now() - started >= LOCAL_LOCK_MS) { this.expireLocalLock(); return; }
      this.setData({
        readingBack: false, acting: false, unknown: true, originalRetryable: true,
        unknownText: '还没确认答案是否送到，可以再发一次（同一份答案不会重复计）',
      });
      this.armLockExpiry(started);
      // z49 Q107d:答案没送到、手里有原请求可原样重发 —— 让玩法卡放开按钮,玩家再点一次走 resendKit(同一幂等键)
      this.emitActionFail((this._replayCommand || {}).action, null, 'NOT_DELIVERED');
    },
    /** z49 Q107d:玩法卡在「答案没送到」时再交一次。
     *  同一动作、同一份答案 → 原样重发原请求(同一幂等键、原期望版本,服务端按键回放,不会记两次);
     *  玩家改了答案 → 放掉旧锁按原期望版本发新的一条:原请求其实已写入时服务端按版本回 409 + 当前视图,同样不会记两次。
     *  返回 true 表示已接手,调用方不要再发。 */
    resendKit(name, payload) {
      const o = this._replayCommand, d = this.data, s = d.state || {};
      if (!d.originalRetryable || d.acting || d.readingBack || !o || o.action !== name || !this.canReplayOriginal()) return false;
      if (JSON.stringify(o.payload) === JSON.stringify(payload || {})) return this.resubmitOriginal(), true;
      if (s.sessionId != o.sessionId || s.version != o.version) return false;   // 局号 / 版本数字与字符串混用,宽松比较
      // 新的一条会覆盖本地原请求记录(action 里 setStorageSync 同一个键)
      this.clearLockTimer(); this._unknownCommand = this._replayCommand = null; this.setData({ unknown: false, originalRetryable: false });
      return this.action(name, payload), true;
    },
    /** 回执 404、断网或网关 5xx:不再永久锁定。手里还有原请求就等玩家点一次重发。 */
    releaseUnrecorded() {
      if (this.canReplayOriginal()) { this.markOriginalRetryable(); return; }
      const resume = !((this.data.state || {}).config);
      this.expireLocalLock();
      if (resume && !this.data.preview && !this.data.mock) this.start();
    },
    /** 玩家点一次,重发同一幂等键和原期望版本。失败不再自动连发。 */
    resubmitOriginal() {
      const command = this._replayCommand;
      if (!this.data.originalRetryable || this.data.acting || this.data.readingBack || !this.canReplayOriginal()) return Promise.resolve(false);
      if (this._unknownRequestContext && !this.currentRequestContext(this._unknownRequestContext)) return Promise.resolve(false);
      const context = this.sessionRequestContext();
      const body = {
        sessionId: command.sessionId, version: command.version,
        idempotencyKey: command.idempotencyKey, action: command.action, payload: command.payload,
      };
      this.setData({ acting: true, originalRetryable: false, error: '' });
      return this.request('/api/play/advanced/action', 'POST', body).then((res) => {
        if (!this.currentRequestContext(context)) return false;
        if (isOk(res)) {
          if (!this.responseMatchesSession(res.data, context, command.action)) throw new Error('session response mismatch');
          try { wx.removeStorageSync(this.pendingKey()); } catch (_) {}
          this._unknownCommand = null;
          this._replayCommand = null;
          this.clearLockTimer();
          this.hydrate(res.data);
          if (!this.currentRequestContext(context, false)) return true;
          this.setData({ acting: false, unknown: false, originalRetryable: false, unknownText: '' });
          return true;
        }
        const status = Number(res.code);
        if (status === 404 || isGateway5xx(res)) {
          this._replayCommand = command;
          this.markOriginalRetryable();
          return false;
        }
        if (status >= 400 && status < 500 && status !== 408) {
          try { wx.removeStorageSync(this.pendingKey()); } catch (_) {}
          this._unknownCommand = null;
          this._replayCommand = null;
          this.clearLockTimer();
          this.setData({ acting: false, unknown: false, originalRetryable: false, error: safeUserMessage(res, '操作失败，请重试') });
          this.emitActionFail(command.action, command.sessionId, res.data && res.data.reason);
          return false;
        }
        this._replayCommand = command;
        this.enterUnknown(command.version);
        return false;
      }).catch(() => {
        if (!this.currentRequestContext(context)) return false;
        this._replayCommand = command;
        this.markOriginalRetryable();
        return false;
      });
    },
    resolveUnknown() {
      if (this.data.readingBack || !this._unknownCommand || !this.data.state) return Promise.resolve(false);
      const original = this._unknownCommand;
      if (!this._unknownRequestContext || !this.currentRequestContext(this._unknownRequestContext)) return Promise.resolve(false);
      const context = this.sessionRequestContext();
      const pendingKey = this.pendingKey();
      const capturedPhoto = original.action === 'SUBMIT_PHOTO_CHECK' ? this._photoPending : null;
      this.setData({ readingBack: true });
      return this.request('/api/play/advanced/receipt', 'GET', {
        sessionId: original.sessionId, idempotencyKey: original.idempotencyKey
      }).then(res => {
        if (!this.currentRequestContext(context)) return false;
        if (Number(res.code) === 404 && capturedPhoto) {
          this.setData({ readingBack: false, unknown: true, photoRetryable: true,
            unknownText: '未查到不代表未提交；可重新确认同意后重试原照片' });
          return false;
        }
        if (!capturedPhoto && (Number(res.code) === 404 || isGateway5xx(res))) {
          this.releaseUnrecorded();
          return false;
        }
        const receipt = res.data || {};
        if (!isOk(res) || String(receipt.sessionId) !== String(original.sessionId)
            || receipt.idempotencyKey !== original.idempotencyKey
            || !this.responseMatchesSession(receipt.view, context, original.action)) throw new Error('Original receipt unconfirmed');
        // hydrate already rejects older versions. A historical receipt proves this request only.
        if (capturedPhoto) photoPending.clear(wx, capturedPhoto);
        else wx.removeStorageSync(pendingKey);
        this.hydrate(receipt.view);
        if (!this.currentRequestContext(context, false)) return true;
        this._unknownCommand = null;
        this._replayCommand = null;
        this.clearLockTimer();
        this.setData({ readingBack: false, unknown: false, photoRetryable: false, originalRetryable: false, unknownText: '', error: '' });
        return true;
      }).catch((err) => {
        if (!this.currentRequestContext(context)) return false;
        if (capturedPhoto || (err && err.message === 'Original receipt unconfirmed')) {
          this.setData({ readingBack: false, unknown: true, originalRetryable: false,
            unknownText: '原请求仍待确认，未查到不代表未提交；请勿重复提交，核对原结果' });
          return false;
        }
        this.releaseUnrecorded();
        return false;
      });
    },
    retryOriginalPhoto() {
      const original = this._unknownCommand, context = this._unknownRequestContext;
      if (!this.data.photoRetryable || this.data.readingBack || this.data.acting || this._photoConsentAsking
          || !original || original.action !== 'SUBMIT_PHOTO_CHECK' || !this._photoPending
          || !context || !this.currentRequestContext(context)) return Promise.resolve(false);
      const current = () => original === this._unknownCommand && this.currentRequestContext(context);
      this._photoConsentAsking = true;
      return app.requestSeparateConsent('photo', current).then(() => {
        if (!current()) return false;
        this.setData({ unknown: false, photoRetryable: false });
        return this.action(original.action, original.payload, original);
      }).catch(error => {
        if (current()) this.setData({ unknownText: safeUserMessage(error, '未同意照片处理，原请求仍可核对或重试') });
        return false;
      }).finally(() => { this._photoConsentAsking = false; });
    },
    previewKitAction(event) {
      if (!this.data.preview || !this.data.state || !this.data.state.previewKit) return false;
      const result = applyPreviewAction(this.data.state.previewKit, event, this._previewTypeStartedAt);
      if (!result) return false;
      this._previewTypeStartedAt = result.startedAt;
      // 多段题目：本段完成后进入下一段，全部完成才算可继续
      const queue = Array.isArray(result.kit.queue) ? result.kit.queue : [];
      const next = result.ready && queue.length ? Object.assign({}, queue[0], { queue: queue.slice(1) }) : null;
      const state = Object.assign({}, this.data.state, {
        previewKit: next || result.kit, version: this.data.state.version + 1,
        readyForBase: this.data.state.readyForBase || (result.ready && !next),
      });
      if (result.kit.type === 'profile' && result.kit.done) state.vars = result.kit.answers;
      this.hydrate(state);
      if (result.message) toast(result.message);
      return true;
    },
    previewAction(name, payload) {
      const state = JSON.parse(JSON.stringify(this.data.state));
      if (name === 'DRAW') {
        const items = (state.config.random.items || []).filter(item => !(state.draws || []).some(row => row.id === item.id));
        if (items.length) (state.draws || (state.draws = [])).push(items[0]);
      } else if (name === 'CHOOSE') {
        const option = (this.data.currentStep.options || []).find(row => row.id === payload.optionId);
        if (option) state.branch.currentStepId = option.nextStepId;
      } else if (name === 'COMPLETE_UNIT') {
        const units = state.multiplayer.completedUnitIds || (state.multiplayer.completedUnitIds = []);
        units.push(payload.unitId);
      }
      const randomReady = !(state.config.random && state.config.random.enabled)
        || state.draws.length >= Number(state.config.random.drawCount);
      const branchStep = state.config.branch && (state.config.branch.steps || []).find(s => s.id === (state.branch || {}).currentStepId);
      const branchReady = !(state.config.branch && state.config.branch.enabled) || (branchStep && branchStep.terminal);
      const multiReady = !(state.config.multiplayer && state.config.multiplayer.enabled)
        || (state.multiplayer.completedUnitIds || []).length >= Number(state.config.multiplayer.requiredTurns || 1);
      state.readyForBase = randomReady && branchReady && multiReady;
      state.version += 1;
      this.hydrate(state);
    },
    draw() { this.action('DRAW', {}); },
    initDrawAudio() {
      if (this._drawAudio) return;
      const audio = wx.createInnerAudioContext();
      audio.obeyMuteSwitch = false;
      audio.onPlay(() => {});
      audio.onPause(() => { if (!this._detached) this.setData({ playingDrawId: '' }); });
      // 切换音频时 stop 可能晚于新 play 回调 这里不能把新播放态清掉
      audio.onStop(() => {});
      audio.onEnded(() => { if (!this._detached) this.setData({ playingDrawId: '' }); });
      audio.onError(() => {
        if (this._detached) return;
        this.setData({ playingDrawId: '' });
        toast('音频加载失败');
      });
      this._drawAudio = audio;
    },
    toggleDrawAudio(e) {
      const id = String(e.currentTarget.dataset.id || '');
      let url = String(e.currentTarget.dataset.url || '');
      if (!id || !url) return;
      if (url.startsWith('/audio/merchant-games/')) {
        url = bundledMerchantGameAudioPath(url);
        if (!url) {
          toast('音频素材不存在');
          return;
        }
      }
      this.initDrawAudio();
      if (this.data.playingDrawId === id) {
        this._drawAudio.pause();
        this.setData({ playingDrawId: '' });
        return;
      }
      this._drawAudio.stop();
      this._drawAudio.src = url;
      this._drawAudio.play();
      this.setData({ playingDrawId: id });
    },
    stopDrawAudio() {
      if (!this._drawAudio) return;
      try { this._drawAudio.stop(); } catch (e) { /* 已停 */ }
      if (!this._detached) this.setData({ playingDrawId: '' });
    },
    /* 背景音乐(模板互动工具,2026-10-22):玩这一关时播放,离开 / 收起就停。
       本组件不自己出声,交给页面那一路站点配乐(bind:bgm):同一时刻只有一首配乐,跟随「背景音乐」开关,
       旁白时压低,来电 / 切后台 / 拍照回来由页面的音频会话暂停与续播。按文件比:签名参数变了不算换曲。 */
    syncBackgroundMusic(music) {
      const src = music && typeof music.audioUrl === 'string' ? music.audioUrl : '';
      if (!src || !this.data.show) { this.stopBackgroundMusic(); return; }
      const file = src.split('?')[0];
      if (this._bgmSrc === file) return;
      this._bgmSrc = file;
      this.triggerEvent('bgm', { music: { audioUrl: src, loop: music.loop !== false } });
    },
    stopBackgroundMusic() {
      if (!this._bgmSrc) return;
      this._bgmSrc = '';
      if (!this._detached) this.triggerEvent('bgm', { music: null });
    },
    destroyDrawAudio() {
      if (!this._drawAudio) return;
      const audio = this._drawAudio;
      this._drawAudio = null;
      try { audio.stop(); audio.destroy(); } catch (e) { /* 已销毁 */ }
      if (!this._detached) this.setData({ playingDrawId: '' });
    },
    choose(e) { this.action('CHOOSE', { optionId: e.currentTarget.dataset.id }); },
    completeUnit() {
      const state = this.data.state || {};
      // unitId 也必须稳定：带时间戳的话重试会申报成「另一个轮次」，
      // 服务端那道 containsText 去重根本拦不住。
      this.action('COMPLETE_UNIT', { unitId: buildUnitId(state.sessionId, state.version) });
    },
    assignRole(e) {
      this.action('ASSIGN_ROLE', {
        memberId: Number(e.currentTarget.dataset.memberid), roleId: e.currentTarget.dataset.roleid
      });
    },
    loadLeaderboard() {
      if (this.data.preview || this.data.mock || this.data.leaderboardLoading) return;
      const context = this.sessionRequestContext();
      this.setData({ leaderboardLoading: true, leaderboardError: false });
      this.request('/api/play/advanced/leaderboard', 'GET', {
        activityId: Number(this.data.activityId) || 0,
        topicId: Number(this.data.topicId) || 0,
        nodeId: Number((this.data.node || {}).nodeId) || 0
      }).then(res => {
        if (!this.currentRequestContext(context)) return;
        if (isOk(res)) {
          const metric = this.data.state.config.leaderboard.metric;
          const rows = (res.data || []).map(row => Object.assign({}, row, {
            metricValue: metric === 'ELAPSED_TIME' ? `${row.elapsedSeconds || 0}s`
              : (metric === 'COMPLETED_UNITS' ? (row.completedUnits || 0) : (row.score || 0))
          }));
          this.setData({ leaderboard: rows });
          return;
        }
        this.setData({ leaderboardError: true });
      })
        // request 的 fail 是 reject:原来没有 catch,失败在控制台是一条 unhandled rejection,
        // 而榜单区既不转也不说 —— 玩家只能反复点「刷新」。落一个行内失败态,可再点刷新。
        .catch(() => { if (this.currentRequestContext(context)) this.setData({ leaderboardError: true }); })
        .finally(() => { if (this.currentRequestContext(context)) this.setData({ leaderboardLoading: false }); });
    },
    syncTimer() {
      this.stopTimer();
      const deadline = this.data.state && Number(this.data.state.deadlineAt);
      if (!deadline) { this.setData({ remainingSeconds: null }); return; }
      const r5 = (this.data.state.config || {}).outcomeRulesVersion === 1;
      // L02-001
      const expiryKey = String(this.data.state.sessionId || '') + '@' + deadline;
      const tick = () => {
        if (this._detached) { this.stopTimer(); return; }
        const left = Math.max(0, Math.ceil((deadline - Date.now() - (this._clockOffset || 0)) / 1000));
        this.setData({ remainingSeconds: left });
        if (left) return;
        this.stopTimer();
        if (this.data.preview || this.data.mock || this._refreshedDeadline === expiryKey) return;
        if (r5 && this.data.state.status !== 'RUNNING') return;
        this._refreshedDeadline = expiryKey;
        // r17 L23 自检 P1:服务端截止后还有 5 秒收件宽限,这一读可能仍是 RUNNING(或断网没读到)。仍是同一截止的 RUNNING 就隔 2 秒再核,最多 3 次
        const check = (n) => this.refreshState().then(() => {
          const s = this.data.state || {};
          if (this._detached || n > 2 || s.status !== 'RUNNING' || String(s.sessionId || '') + '@' + Number(s.deadlineAt) !== expiryKey) return;
          this._expiryRetry = setTimeout(() => check(n + 1), 2000);
        });
        check(0);
      };
      tick();
      if (deadline > Date.now() + (this._clockOffset || 0)) this._timer = setInterval(tick, 1000);
    },
    refreshState() {
      const state = this.data.state;
      if (!state || !state.sessionId) return Promise.resolve(false);
      const context = this.sessionRequestContext();
      return this.request('/api/play/advanced/state', 'GET', { sessionId: state.sessionId })
        .then(res => {
          if (!this.currentRequestContext(context) || !this.responseMatchesSession(res.data, context)) return false;
          if (isOk(res)) return this.hydrate(res.data) !== false;
          return false;
        })
        .catch(() => false);
    },
    stopTimer() { if (this._timer) { clearInterval(this._timer); this._timer = null; } },
    continueBase() {
      if (!canContinue(this.data.state)) return false;
      this.triggerEvent('ready', { nodeId: (this.data.node || {}).nodeId });
      return true;   // z23:页面的过关屏返回据此判断是否已接走
    },
    close() { this.triggerEvent('close'); },
    // 遮罩 catchtouchmove 吃掉滑动,弹层打开时底下页面不跟着滚
    noop() {}
  }
});
