// cy-playkit · v5.1/v5.2 新玩法分发器(Figma 组件库 v5.1 node 45:248 / v5.2 node 64:304)
//
// 为什么要这一层:节点玩法有九种壳,页面不该写九个 wx:if 和九组 bind。页面只给一个
// kit 对象({ type, ...玩法数据 }),事件统一收成 kitaction —— 页面按 action 分派。
// 分发器自己不持任何状态:玩法数据的所有权在页面(它才知道要不要回服务端)。
const KIT_TYPES = [
  'album',
  'timewindow', 'blindtaste',
  'steps', 'dailysign',
  // 整屏那批(原型真源:模板编辑页 v2)。它们不是半屏 sheet ——
  // 「整屏就是判定区」「墙就是手机的四条边」「整屏被油盖住」压在半屏里全部不成立。
  'coinflip', 'diceroll', 'reaction', 'ballshake', 'quiethold', 'shout', 'compass', 'countdown', 'stopwatch',
  // 问答族三种模式共用 'qa' 一屏(type / pick / shot),不铺成三种 type ——
  // 它们的差别只在中间那一块,铺开的话同一处改动要改三遍。
  'qa', 'branch', 'estimate', 'pricepair', 'hidden', 'predict', 'random', 'bingo', 'scan',
  /* R3 三个新玩法(施工文档 · 证据板):排序 / 连线 / 分类 */
  'sort', 'match', 'classify',
  /* 以物换物:点卡预演、「就这样换」整串交给服务端重放(SUBMIT_BARTER) */
  'barter',
  /* R16 时间轴对照:照排序那一屏搭(实走复核补上玩家端) */
  'compare',
  /* 调音台:找出被静音的那一轨 */
  'mixer',
  /* r17 推理 kit 家族:卷宗 / 证言 / 街道序列(判定在服务端 DeductionKits,只传一个 kit 对象) */
  'casebook', 'testimony', 'streetseq',
  /* 计步单独一个 'walk':已有的 'steps' 是 v5.1 那批半屏 sheet 的壳,
     与这一批整屏的不是一套东西。同名会让人以为换个 kit 就能切,实际两套壳。 */
  'walk',
  /* 不在这里登记的一支:D20 三档检定卡(kit.type 为 journeycheck)。玩家页在故事流里直挂检定卡,
     不经 cy-playkit;只有编辑页试玩从这里进(跨分包直挂它会在分包没下完时卡在占位态,2026-10-23 复查实测)。 */
  /* 《预制人生》四个新段(契约 §2)。photoCheck 与 qa 拍照题一样是两步,
     它的 shoot 也走 onShoot;profile 多一个头像上传动作。
     ⚠️ §2.3 的 check 段已作废 —— master 上的 R14 检定走 JOURNEY_SEGMENTS,不在这份分发器里。 */
  'profile', 'photocheck', 'note', 'typein',
  /* Questo 新玩法(施工清单 UG-01 / UG-03):逐字猜词与指认结案,判定都在服务端 */
  'hangman', 'accusation',
];

const fallback = require('../../utils/verdict-receipt.js');
// 新题面自己按回执演一次，台面只给旧题面补结果，切换时清掉上一次快照。
const verdictReceipt = {
  watch(host, show, kit) {
    const drawn = host._paintKit(show && kit);
    fallback.watch(host, show && !drawn, kit);
  },
};

/** 共享结果卡透传:保留 after.reply 优先,couponIssued 严格 === true,medal 仅前三名。 */
function outcomePropsOf(kit) {
  if (!kit || typeof kit !== 'object') return { outcomeRules: null, couponIssued: false, medal: null };
  const rawRules = kit.outcomeRules && typeof kit.outcomeRules === 'object' ? kit.outcomeRules : null;
  const afterReply = kit.after && typeof kit.after === 'object' && typeof kit.after.reply === 'string'
    ? kit.after.reply.trim()
    : '';
  let outcomeRules = rawRules;
  if (afterReply) {
    const basePass = rawRules && rawRules.pass && typeof rawRules.pass === 'object' ? rawRules.pass : {};
    outcomeRules = Object.assign({}, rawRules || {}, {
      pass: Object.assign({}, basePass, { reply: afterReply }),
    });
  }
  const couponIssued = kit.couponIssued === true;
  let medal = null;
  if (kit.medal) {
    const list = Array.isArray(kit.medal) ? kit.medal : [kit.medal];
    const top3 = list.filter((m) => {
      if (!m || typeof m !== 'object') return false;
      const rank = Number(m.rank);
      return Number.isInteger(rank) && rank >= 1 && rank <= 3 && !!(m.name || m.img);
    }).slice(0, 3);
    if (top3.length) medal = Array.isArray(kit.medal) ? top3 : top3[0];
  }
  return { outcomeRules, couponIssued, medal };
}

const LIGHT_KITS = ['estimate', 'countdown', 'stopwatch', 'diceroll', 'bingo'];

const lines = {
  qa: ['我再认认字', '认出来了', '点转'],
  hangman: ['再听听翻牌声', '翻齐了', '点转'],
  estimate: ['再调一格试试', '对上频了', '点点'],
  hidden: ['手电借你', '照到了', '探转'],
  mixer: ['再听一遍吧', '听出来了', '探点'],
  barter: ['天平晃了晃', '两边平了', '沉转'],
  testimony: ['再看眼证据', '证据对上了', '探点'],
  streetseq: ['慢慢走', '脚步真齐', '沉转'],
};

Component({
  properties: {
    modern: Boolean, dice: Boolean, reduced: Boolean, carol: { type: Boolean, value: false },
    show: { type: Boolean, value: false },
    // 这一站有提示阶梯(页面 helpHere.on 算):选项题卡里出「要个提示」(原型 hints.js)
    hintOn: { type: Boolean, value: false },
    // { type: 'blindtaste', title, options, ... };type 不在册时整块不渲染
    kit:  { type: Object,  value: null },
    /* 内嵌(契约 §1.5):故事流里的那一份。绝大多数 kit 不需要这个属性 ——
       台面自己认 --pk-stage-* 变量切成在流里渲染。只有 diceRoll 例外:
       用户点名两种写法都保留,它按这个属性演**另一套构图**(故事流里直接掷),
       不是把整屏那版缩小。 */
    inline: { type: Boolean, value: false },
    /* 玩法外壳抬头(utils/game-shell.js shellHead):{ station, chapter, lead, label }。只有玩家页整屏那一份给;
       分发器自己不画,台面 cy-play-stage 沿宿主往上读它(不用 24 个 kit 各传一遍) */
    shellHead: { type: Object, value: null },
  },
  data: { throwOpen: false },
  /* 浅底整屏玩法:状态栏字跟着换黑,收起换回白(2026-10-27 实测:猜数字 / 倒计时屏的时间电量白字压白底看不见)。
     页面自绘导航,这里只动前景色,和页面 _albumStatusBar 同一套写法。 */
  observers: {
    'modern, reduced, dice, carol'() { this._paintKit(this.data.show && this.data.kit); },
    'show, kit, inline'(show, kit, inline) {
      this._syncThrow(show, kit);
      verdictReceipt.watch(this, show, kit);   // 回执刚判对 / 判错而玩法自己没画时,台面补一行(utils/verdict-receipt.js)
      this._syncOutcome(show, kit);            // 共享结果卡:outcomeRules(after.reply 优先)/ couponIssued / medal(前三) → cy-play-stage
      const modern = this.data.modern && !this.data.carol;
      const light = !!(show && !inline && kit && !kit.terminal && (modern
        ? ['stopwatch', 'bingo', 'dailysign'].includes(kit.type) || (kit.type === 'diceroll' && kit.mode !== 'd20')
        : LIGHT_KITS.includes(kit.type)));
      const previous = this._lightBar;
      this._lightBar = show && !inline && kit ? light : null;
      if (light === !!previous && !(modern && this._lightBar !== null && previous == null)) return;
      this._statusBar(light);
    },
  },
  lifetimes: {
    detached() { this._pkDetached = true; this._leaveKit(); if (this._lightBar) { this._lightBar = false; this._statusBar(false); } },
  },
  pageLifetimes: {
    hide() { this._away = true; this._leaveKit(); },
    show() { this._away = false; if (this.data.show) this._paintKit(this.data.kit); },
  },
  methods: {
    _leaveKit() {
      this._focusKit = null;
      clearTimeout(this._cue); clearTimeout(this._turn); clearTimeout(this._rest);
      if (this._speaking) { this._speaking.hush(); this._speaking = null; }
    },
    // 路线复核失败时只解开本题的继续键，不重播结果、不重交答案。
    retryContinue() {
      const run = this._pkStage?._result;
      if (this.data.show && this.data.kit?.waitContinue && run?.kind === 'win') run.used = false;
    },
    measureDiceHero(done) {
      const focus = this._focusKit;
      const child = focus && this.selectComponent('.kit-piece');
      if (!child || !this.data.show) return done(null);
      child.createSelectorQuery().select('.dice-hero').boundingClientRect(r => {
        done(this._focusKit === focus && this.data.show && child === this.selectComponent('.kit-piece') &&
          r && r.width > 0 && r.height > 0 ? r : null);
      }).exec();
    },
    _paintKit(k) {
      if (this._away) return false;
      const d = this.data;
      if (!d.modern && !this._focusKit && !d.art) return false;
      const focus = this._focusKit;
      const key = k && JSON.stringify([k.type, k.sessionId, k.nodeId]);
      // 只保留本局正在看的题面。重进、换局、无重试权限仍走原终局入口。
      const keep = focus && k && k.sessionId != null && focus.key === key && this._pkStage && !d.inline && k.canRetry === true &&
        (k.sessionStatus === 'FAILED' || k.sessionStatus === 'EXPIRED');
      if (!d.modern || d.carol || !k || !lines[k.type] || (k.terminal && !keep) ||
          (k.type === 'qa' && (k.mode !== 'type' || k.letterPool)) ||
          (k.type === 'hangman' && k.inputMode !== 'keyboard' && k.inputMode !== 'pool')) {
        this._leaveKit();
        if (d.art) this.setData({ art: '' });
        return false;
      }
      const page = this.selectOwnerComponent && this.selectOwnerComponent();
      const host = page && page.data || {};
      const id = JSON.stringify([k.type, k.sessionId, k.nodeId, host.advancedPlay?.node?.nodeId, d.dice, d.reduced]);
      const n = (k.type === 'hidden' ? k.used : k.attempts) || 0;
      const ok = k.type === 'estimate' ? k.submitted && k.tier === 'HIT' :
        k.type === 'hidden' ? k.total > 0 && Object.values(k.targets || {}).filter(t => t && t.found).length >= k.total : k.solved || k.passed;
      let f = this._focusKit;
      if (!f || f.id !== id || (f.ok && !ok) || n < f.n) {
        this._leaveKit();
        f = this._focusKit = { id, key, n, ok };
      }
      const look = /look--(paper|survival|cyber)/.exec(host.lookClass);
      const base = 'crafted ' + (look ? look[1] : 'stardust') + (d.reduced ? ' still' : '');
      if (base !== f.base) { f.base = base; this.setData({ art: base }); }
      if (k.terminal) {
        if (!f.terminal) this._respond(false);
        f.terminal = true;
      } else if (ok && !f.ok) {
        f.won = true;
        this._respond(true);
      } else if (!ok && n > f.n && !k.lastCorrect && !k.keepGoing && k.type !== 'hangman') this._respond(false);
      // 同一份字格判错时内容可能完全没变。仅在本次确认拿到新回执且子组件仍在等时，
      // 键盘可无回复文字，此时还须有服务端回填的格子，不能把其它版本更新当成判错。
      if (k.type === 'hangman' && f.sent != null && !k.solved && !k.terminal &&
          k.version > f.sent && !k.failureSeq && (k.wrongFeedback ||
            (k.inputMode === 'keyboard' && Object.values(k.slots || {}).some(s => s?.kind === 'FILLED')))) {
        f.sent = null;
        wx.nextTick(() => {
          const current = this.data.kit;
          if (this._focusKit !== f || f.sent != null || !current || current.version !== k.version ||
              current.failureSeq || current.solved || current.terminal) return;
          const child = this.selectComponent('.kit-piece');
          if (!child || !child._pending || child.data.solved) return;
          if (k.inputMode === 'keyboard') {
            f.failed = true;
            child.keyboardMiss();
          } else child.setData({ slots: k.slots });
        });
      }
      f.ok = ok; f.n = n;
      return true;
    },
    _respond(ok) {
      const f = this._focusKit;
      if (!f || f.terminal) return;
      const d = this.data, k = d.kit, retry = f.failed || f.n > 0;
      if (!ok) f.failed = true;
      clearTimeout(this._cue); clearTimeout(this._turn); clearTimeout(this._rest);
      this.setData({ art: f.base + (ok ? ' lit' : ' dim') });
      if (!ok) this._rest = setTimeout(() => this.setData({ art: f.base }), 410);
      if (!d.dice || !this.selectOwnerComponent || (!d.inline && this._pkStage && (ok || k.terminal))) return;
      this._cue = setTimeout(() => {
        const page = this.selectOwnerComponent(), p = page && page.data;
        if (!p || p.dice?.on !== true || p.carol || p.isPreview || p.isMock || p.dice.scene !== 'story') return;
        const pet = page._diceStage?.selectComponent('#pet');
        if (!pet || pet.tucked()) return;
        const [bad, good, move] = lines[k.type], ms = ok ? 720 : 900;
        this._speaking = pet;
        pet.say(ok ? retry ? '这次稳了' : good : bad, { ms: 1800 });
        if (d.reduced || (ok && retry)) return;
        if (ok && move.endsWith('转')) {
          pet.act('cheer', ms, { flip: true });
          this._turn = setTimeout(() => pet.act('cheer', ms / 2, { flip: false }), ms / 2);
        } else if (!ok && move.startsWith('沉')) pet.squash(-2.4);
        else {
          const tilt = !ok && move.startsWith('探') ? .85 : .38;
          pet.lean(tilt);
          this._turn = setTimeout(() => pet.lean(-tilt / 2), ms / 2);
        }
      }, d.reduced ? 0 : ok ? 1300 : 420);
    },
    _statusBar(light) {
      if (typeof wx.setNavigationBarColor !== 'function') return;
      wx.setNavigationBarColor({ frontColor: light ? '#000000' : '#ffffff', backgroundColor: light ? '#ffffff' : '#000000' });   /* ds-ok 微信 API 只收这两个字面色 */
    },
    /* 所有子事件收口成一条 kitaction,payload 带上是哪种玩法的哪个动作。
       不逐个往上抛同名事件:页面要挂九组 bind 才接得全,漏一个就是静默失效。 */
    _emit(action, detail) {
      const kit = this.data.kit || {};
      if (this.data.art && !this._focusKit) return;
      if (this.data.art && (action === 'close' || action === 'continue')) {
        this._leaveKit();
      }
      if (kit.terminal && action !== 'close' && action !== 'retry') return;
      if (action === 'retry' && !(kit.terminal && kit.canRetry === true)) return;
      if (action === 'submit' && kit.type === 'hangman' && this._focusKit) this._focusKit.sent = kit.version;
      this.triggerEvent('kitaction', {
        type: kit.type || '',
        action,
        detail: detail || {},
      });
    },

    onSubscribe() { this._emit('subscribe'); },
    onCheckAction(e) { this._emit((e.detail && e.detail.action) || ''); },   // 检定卡:roll / reroll / settle
    onOpen() { this._emit('open'); },
    onContinue() { this._emit('continue'); },
    onReference() { this._emit('reference'); },
    onHint() { this._emit('hint'); },   // 原型 hints.js「要个提示」:页面开提示弹层
    onTextConfirm() { this._emit('textconfirm'); },   // CG-ALL-12:只记录拍照站「不拍照，继续」   // CG-10-D-3:看过资料图,页面记一条
    onAnswer(e) { this._emit('answer', e.detail); },
    onSubmit(e) { this._emit('submit', e.detail); },
    onAccuse(e) { this._emit('accuse', e.detail); },   // r17 #12 多槽指认
    onPress(e) { this._emit('press', e.detail); },   // 证言「追问」:不判定,服务端回下文
    onTeamVote(e) { this._emit('teamvote', e.detail); },   // r17 L15 全队指认
    onRefresh() { this._emit('refresh'); },
    onAccept(e) { this._emit('accept', e.detail); },   // 接力签:detail = { text, photoUrl }
    onClose() { this._emit('close'); },
    onRetry() { this._emit('retry'); },

    /* 整屏那批的动作。同样收口成 kitaction —— 页面按 type + action 分派,
       不逐个往上抛同名事件(要挂十几组 bind 才接得全,漏一个就是静默失效)。 */
    // 整屏首帧可能已经带有点数。先让玩家抛/掷，再交给原组件演落定。
    // 已有回执只揭晓，不重发消耗动作。明确回看、内嵌和旧版仍直接读原值。
    _syncThrow(show, kit) {
      const d = this.data;
      if (!show || !d.modern || d.inline || d.carol || !kit || !['coinflip', 'diceroll'].includes(kit.type)) {
        this._throwKey = null;
        if (d.throwOpen) this.setData({ throwOpen: false });
        return;
      }
      const page = this.selectOwnerComponent?.()?.data;
      const node = page?.advancedPlay?.node;
      const key = JSON.stringify([kit.type, kit.sessionId, kit.nodeId, node?.nodeId, kit.mode]);
      if (key === this._throwKey) return;
      this._throwKey = key;
      const throwOpen = node?.done === true;
      if (throwOpen !== !!d.throwOpen) this.setData({ throwOpen });
    },
    _throw(action) {
      const d = this.data, kit = d.kit || {};
      if (this._throwKey) {
        if (!d.show || kit.terminal) return;
        const cached = kit.type === 'coinflip' ? !!kit.face : kit.mode === 'd20' ? !!kit.result : !!kit.values?.length;
        if (!d.throwOpen) this.setData({ throwOpen: true });
        if (cached) return;
      }
      this._emit(action);
    },
    onFlip() { this._throw('flip'); },
    onRoll() { this._throw('roll'); },
    onGoalChange(e) { this._emit('goalchange', e.detail); },
    onSync(e) { this._emit('sync', e.detail); },
    onClaim(e) { this._emit('claim', e.detail); },
    onDrawn(e) { this._emit('drawn', e.detail); },
    onDraw(e) { this._emit('draw', e.detail); },
    onSettled(e) { this._emit('settled', e.detail); },
    onVerdict(e) { this._emit('verdict', e.detail); },
    onMicDenied() { this._emit('micdenied'); },
    /* P-23 罗盘读不出方向:失败次数报给服务端记;够了之后「跳过这一站」也由服务端判 */
    onReadFail(e) { this._emit('readfail', e && e.detail); },
    /* 真机 1219(K1):拍物成卡的「不拍照，继续」抛 skip —— 拍照站走既有的文字确认(页面 photocheck:textconfirm = SUBMIT_PHOTO_RECORD {textConfirmed:true}) */
    onSkip() { this._emit((this.data.kit || {}).type === 'photocheck' ? 'textconfirm' : 'skip'); },
    onStart() { this._emit('start'); },
    onFinish() { this._emit('finish'); },
    onShoot(e) { this._emit('shoot', e && e.detail); },
    onResubmit() { this._emit('resubmit'); },
    onAudio(e) { this._emit('audio', e.detail); },
    onSeek(e) { this._emit('seek', e.detail); },   // 2026-12-07 听歌识曲点波形定位:比例交给页面音频
    onChoose(e) { this._emit('choose', e.detail); },
    onScanned(e) { this._emit('scanned', e.detail); },
    // 建档的头像:选一张之后页面负责上传,传完把地址写回 kit(与拍照题同一个两步走)
    onAvatar(e) { this._emit('avatar', e.detail); },

    /* 类型白名单出口:页面/单测拿它校验后端下发的 type,别让分发器静默吞掉未知玩法 */
    _kitTypes() { return KIT_TYPES.slice(); },
    _outcomePropsOf: outcomePropsOf,
    _syncOutcome(show, kit) {
      const props = show ? outcomePropsOf(kit) : { outcomeRules: null, couponIssued: false, medal: null };
      // 逐字键盘的答对回执另带整词和本站回话，只合入展示副本。
      if (show && kit?.waitContinue && kit.solved && kit.type === 'hangman' && kit.inputMode === 'keyboard' &&
          !this.data.inline && !this.data.carol) {
        const rules = props.outcomeRules || {}, pass = rules.pass || {};
        const word = kit.display || Object.values(kit.slots || {}).map(s => s.ch).join('');
        const reply = [...new Set([word, kit.feedback, pass.reply].filter(Boolean))].join('\n');
        props.outcomeRules = { ...rules, pass: { ...pass, reply } };
      }
      this._resultRules = props.outcomeRules;
      const stage = this._pkStage || null;
      // 本局已经判负并显示成绩时留在原台面；重入、非队长等仍走既有终局入口。
      const run = stage && stage._result;
      const focus = this._focusKit;
      const key = kit && JSON.stringify([kit.type, kit.sessionId, kit.nodeId]);
      const live = show && stage && focus && focus.key === key && !this.data.inline && !this.data.carol;
      const retryHere = !!(show && !this.data.inline && !this.data.carol && kit && kit.terminal &&
        kit.canRetry === true && (kit.sessionStatus === 'FAILED' || kit.sessionStatus === 'EXPIRED') &&
        ((live && focus.terminal) || (run && run.retry && run.key === key)));
      if (retryHere) {
        const rules = props.outcomeRules || {}, fail = rules.fail || {};
        props.outcomeRules = Object.assign({}, rules, { fail: {
          reply: kit.terminalFeedback || fail.reply || kit.feedback || '',
          images: kit.terminalImages && kit.terminalImages.length ? kit.terminalImages : fail.images,
        } });
      }
      if (retryHere !== !!this.data.retryHere) {
        // 服务端已重开才重新挂载玩法，旧成绩和本局计时器随原实例卸载。
        if (!retryHere && show && kit && !kit.terminal) {
          this._leaveKit();
          this._paintKit(kit);
          this.setData({ retryHere: false, restartKit: true }, () => this.setData({ restartKit: false }));
          return props;
        }
        this.setData({ retryHere });
      }
      const apply = (target, next) => {
        if (!target || typeof target.setData !== 'function') return;
        const cur = target.data || {};
        if (cur.couponIssued === next.couponIssued &&
            JSON.stringify(cur.outcomeRules || null) === JSON.stringify(next.outcomeRules) &&
            JSON.stringify(cur.medal || null) === JSON.stringify(next.medal)) return;
        target.setData(next);
      };
      if (stage && typeof stage.setData === 'function') {
        apply(stage, props);
        // 只补本次回执的展示，不调用 win/fail 二次抛判定，回看不重演。
        const verdict = live && (retryHere ? 'fail' : focus.won || kit.waitContinue && kit.solved ? 'win' : '');
        if (verdict && stage.data.verdict !== verdict) stage.setData({ verdict });
        return props;
      }
      if (show && kit && !this._pkDetached && typeof wx !== 'undefined' && typeof wx.nextTick === 'function' && !this._outcomeTick) {
        this._outcomeTick = true;
        wx.nextTick(() => {
          this._outcomeTick = false;
          if (this._pkDetached) return;
          if (this._pkStage) this._syncOutcome(this.data.show, this.data.kit);
        });
      }
      return props;
    },
  },
});
