'use strict';
// 角色(Cast)v1 玩家侧 —— 契约 docs/design/cast-contract-1119.md(业主 2026-11-19 批准)。
//
// ★ 正文仍是原来那条书页式故事流(.chfull__para,居中手写段落):不做气泡、不做消息卡、正文里不放头像。
//   台词(line 块)与带 who 的文字块都是普通段落,说话人的名字小而浅,画在左侧页边、与首行齐平;不再拼「某某：」。
// ★ 每个 item 仍是**一个** .chfull__para —— measureChapter 按下标对齐 chapterParas。
//   配音那一行「▶︎ 0:08」、「X会记住这件事」都长在同一个 item 里,不另起一段。
// ★ 没有 castConfig(或没开)的主题:除 who 改成页边名字外,行为与外观逐字不变 —— 本模块对它们一律原样返回。
// ★ 信任只由服务端结算(POST /api/play/run/branch 只报选了第几条);这里的本地信任只用于本局画勾,
//   结局页以服务端 /api/play/journey/ending 回的 trust 为准。
// index.js 的 UI 门禁基线按行号登记:方法都放这里,index.js 只留同一行内的挂钩。

const { applyStoryVars: applyVars } = require('./playkit-view.js');   // 台词里的 ASCII {name} 变量照旧交给它;{玩家}/{身份} 由本模块换
const cyToast = require('../../../utils/toast.js');
const tap = require('./tap.js');
const audioSession = require('./audio-session.js');
const { handPara } = require('./story-font.js');   // 台词段首「[手写]」同正文:这一段用手写体
const { CAST_COLORS, normalizeCast, face, routeCastRow, remember, cached } = require('../../../utils/cast-config.js');   // 两个分包共用的配置规范化与缓存
const { motionScale } = require('../../../utils/motion-scale.js');

const VOICE_HIDDEN_CODES = ['CAST_TTS_NOT_CONFIGURED', 'CAST_VOICE_NONE', 'CAST_DISABLED'];
const TICKS = 5;
const PLAYER_FALLBACK = '你';
const START_WAIT_MS = 1200;   // 角色配置还没回来时,开场最多等这么久;超时照常进故事(没有角色的主题不被拖住)
const DIALOGUE_TOAST_MS = 3600;   // 对齐 player.html:82 自动落袋时长
const PICKUP_FLY_MS = 620;        // 对齐 player.html:96 飞入背包动画
const BAG_BOUNCE_MS = 320;        // 对齐 player.html:96 背包弹跳时长
const PICKUP_BADGE_MS = 750;      // 对齐 player.html:96 红点/队列继续检查延迟

function badgeLook(look, count, carol) {
  const base = (look || '').replace(/(?:^| )has-cast-unread$/, '');
  return !carol && count > 0 ? (base ? base + ' ' : '') + 'has-cast-unread' : base;
}

function badgePatch(data, castUnread) {
  const lookClass = badgeLook(data.lookClass, castUnread, data.carol);
  return lookClass === (data.lookClass || '') ? { castUnread } : { castUnread, lookClass };
}

function pickupTimings(reducedMotion) {
  const rm = !!reducedMotion;
  return {
    flyMs: rm ? 1 : PICKUP_FLY_MS,
    bounceMs: rm ? 1 : BAG_BOUNCE_MS,
    badgeMs: rm ? 1 : PICKUP_BADGE_MS,
    easing: 'cubic-bezier(.5,0,.6,1)',
  };
}

const str = (v) => (v == null ? '' : String(v));
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/* ---------------- 纯函数(单测:tests/unit/cast-play-1119.test.js) ---------------- */

/** 本局玩家档案(服务端 routeState.playerProfile / 保存回包)→ {name, identityKey, identityTitle};没有 = null */
function profileOf(raw) {
  if (!isObj(raw)) return null;
  const name = str(raw.name).trim(), identityKey = str(raw.identityKey), identityTitle = str(raw.identityTitle).trim();
  return name || identityKey ? { name, identityKey, identityTitle } : null;
}

/** C 开场起名:开了角色、要起名或选身份、本局还没有档案、也没走过任何一站(中途重进不再问) */
function needsStart(cfg, profile, progressed) {
  return !!cfg && !!(cfg.playerName || cfg.playerIdentity) && !profile && !progressed;
}

function playerName(profile) { return (profile && profile.name) || PLAYER_FALLBACK; }

/** {玩家} → 本局名字(没起名 = 你);{身份} → 选的身份。只在开了角色的主题里替换。 */
function castVars(text, profile) {
  const src = str(text);
  if (src.indexOf('{') < 0) return src;
  return src.split('{玩家}').join(playerName(profile)).split('{身份}').join((profile && profile.identityTitle) || '');
}

function findCast(cfg, id) { return (cfg && cfg.cast || []).find((c) => c.id === str(id)) || null; }

/** 台词说话人:玩家 / 角色;角色已被删 → null(正文照常显示,不带名字,不崩) */
function speakerOf(cfg, speaker, profile) {
  if (!cfg) return null;
  if (speaker === 'player') return { name: playerName(profile), castId: '', player: true };
  const c = findCast(cfg, speaker);
  return c ? { name: c.name, castId: c.id, player: false } : null;
}

/** 这句有没有声音可放:自带录音,或说话角色配了预设声音(服务端合成) */
function lineHasVoice(cfg, block) {
  if (!cfg || !block) return false;
  if (str(block.audioUrl)) return true;
  const c = findCast(cfg, block.speaker);
  return !!c && c.voice.mode === 'preset' && !!c.voice.preset;
}

/** line 块 → 一个普通正文段(kind 'text'),名字放页边 */
function lineItem(block, cfg, profile, base) {
  const who = speakerOf(cfg, block && block.speaker, profile);
  const para = handPara(castVars(block && block.content, profile).trim());
  const text = para ? para.text : '';
  if (!text) return null;
  return Object.assign({ kind: 'text', text, hand: para.hand, who: who ? who.name : '', whoId: who ? who.castId : '',
    lineKey: str(block.key), voice: !!who && lineHasVoice(cfg, block), dur: '' }, base || {});
}

/** 分支选项的信任变化里真有变化(且角色还在)的那几位 */
function trustMovers(cfg, option) {
  return (option && Array.isArray(option.trust) ? option.trust : [])
    .filter((t) => isObj(t) && Math.max(-2, Math.min(2, Math.trunc(Number(t.delta) || 0))) !== 0)
    .map((t) => findCast(cfg, t.castId)).filter(Boolean)
    .filter((c, i, all) => all.indexOf(c) === i);
}

/** 本地画勾用的信任累加(只用于显示;服务端口径:每条 -2..2) */
function applyTrust(trust, cfg, option) {
  const next = Object.assign({}, trust || {});
  (option && Array.isArray(option.trust) ? option.trust : []).forEach((t) => {
    if (!isObj(t) || !findCast(cfg, t.castId)) return;
    const d = Math.max(-2, Math.min(2, Math.trunc(Number(t.delta) || 0)));
    if (d) next[t.castId] = (Number(next[t.castId]) || 0) + d;
  });
  return next;
}

/** E3 行内选项:一段,编号 1–3 */
function choiceItem(block, base) {
  const opts = (Array.isArray(block && block.options) ? block.options : []).slice(0, 3)
    .map((o, i) => ({ n: i + 1, t: str(o && o.text).trim() })).filter((o) => o.t);
  if (!opts.length) return null;
  return Object.assign({ kind: 'choice', blockKey: str(block.key), q: str(block.content).trim(), opts }, base || {});
}

/** 选过之后:选中的话留在故事里,作为玩家说的一句;改了信任再跟一句「X会记住这件事」(同一段) */
function pickedItem(block, index, cfg, profile, base) {
  const option = (block && block.options || [])[index];
  const text = castVars(option && option.text, profile).trim();
  if (!text) return null;
  const movers = trustMovers(cfg, option);
  return Object.assign({ kind: 'text', text, who: playerName(profile), whoId: '', lineKey: '', voice: false, dur: '',
    remember: movers.length ? movers.map((c) => c.name).join('、') + '会记住这件事' : '' }, base || {});
}

/** 站点选择类玩法改了信任(服务端回包 trustChanged:[castId]):「X、Y会记住这件事」;不认识的角色不出名字,没有就空串 */
function rememberText(cfg, castIds) {
  const names = (Array.isArray(castIds) ? castIds : []).map((id) => findCast(cfg, id)).filter(Boolean)
    .filter((c, i, all) => all.indexOf(c) === i).map((c) => c.name).filter(Boolean);
  return names.length ? names.join('、') + '会记住这件事' : '';
}

/** 五格信任勾:0 及以下一格不亮,满 5 封顶 */
function trustTicks(value) {
  const on = Math.max(0, Math.min(TICKS, Math.trunc(Number(value) || 0)));
  const out = [];
  for (let i = 0; i < TICKS; i += 1) out.push({ i, on: i < on });
  return out;
}
function trustBand(value) { const v = Number(value) || 0; return v < 0 ? 'low' : (v >= 3 ? 'high' : 'mid'); }

/** E4 线索:到过那一章(或不限章)才露正文;没到的只给个数。服务端裁过(redacted)时下发的就是已解锁的,锁住的只有 lockedCount */
function clueView(member, reachedChapterIds) {
  const reached = new Set((reachedChapterIds || []).map(str));
  const open = [];
  let locked = Number(member && member.lockedCount) || 0;
  const trusted = !!(member && member.redacted);
  (member && member.clues || []).forEach((k) => {
    if (!k.text) return;
    if (trusted || k.chapterId == null || reached.has(k.chapterId)) open.push(k.text); else locked += 1;
  });
  return { open: Array.from(new Set(open)), locked, any: !!(open.length || locked),   // 真机 Q107c:画面按线索句本身作 wx:key(*this),去重
    lockedText: locked ? '还有 ' + locked + ' 条，走到下一站再看' : '' };
}

function cardView(cfg, castId, ctx) {
  const c = findCast(cfg, castId);
  if (!c) return null;
  const c2 = ctx || {};
  if (c2.met === false) {
    return {
      show: true, id: c.id, met: false, blurred: true,
      name: '？？？', identity: '尚未遇见',
      occupationLabel: '', gender: '', bioClues: [],
      face: { url: '', initial: '?', color: '' },
      voice: false, voiceKey: '',
      trustLabel: '尚未遇见', ticks: trustTicks(0), color: '',
      clues: { open: [], locked: 0, any: false, lockedText: '' },
      conversations: [],
    };
  }
  const occupationLabel = str(c.identity).trim();
  const gender = str(c.gender).trim();
  const bioClues = Array.from(new Set(
    (Array.isArray(c.clues) ? c.clues : [])
      .filter((k) => k && k.text && (k.chapterId == null || k.chapterId === ''))
      .map((k) => str(k.text).trim())
      .filter(Boolean)
  ));
  const conversations = chapterConversations(c2.conversations, { castId: c.id, unread: c2.unread });
  const clues = clueView(c, c2.reached);
  const unlocked = clues.open.filter(t => !bioClues.includes(t)).map(text => ({
    text, fresh: !!c2.seen && !c2.seen.has(c.id + ':' + text),
  }));
  return {
    show: true, id: c.id, met: true, blurred: false,
    name: c.name, identity: c.identity,
    occupationLabel, gender, bioClues,
    face: face(c),
    voice: !!c2.voiceKey, voiceKey: c2.voiceKey || '',
    trustLabel: c.name + '对你', ticks: trustTicks((c2.trust || {})[c.id]), color: c.color,
    clues, unlocked,
    conversations,
  };
}

/** 背包「角色」页签卡片:未遇见前匿名/模糊,只用已有 cast-config 字段 */
function rosterCards(cfg, metIds, opts) {
  const o = opts || {};
  if (!cfg || o.isCarol || o.carol) return [];
  const metSet = metIds instanceof Set ? metIds : new Set((Array.isArray(metIds) ? metIds : []).map(str));
  const unreadSet = o.unreadIds instanceof Set ? o.unreadIds : new Set((Array.isArray(o.unreadIds) ? o.unreadIds : []).map(str));
  return (cfg.cast || []).slice(0, 6).map((c) => {
    const met = metSet.has(c.id);
    if (!met) {
      return {
        id: c.id, met: false, blurred: true,
        displayName: '？？？', displayIdentity: '尚未遇见', displayInitial: '?',
        face: { url: '', initial: '?', color: '' }, color: '', unread: false,
      };
    }
    const f = face(c);
    return {
      id: c.id, met: true, blurred: false,
      displayName: c.name, displayIdentity: c.identity, displayInitial: c.glyph || f.initial,
      face: f, color: c.color, unread: unreadSet.has(c.id), unreadCount: o.counts && o.counts.get(c.id) || 0,
    };
  });
}

/** 按章节分组的历史对话:每条只带已读过的前置故事行(不泄露未读内容),只含玩家回复 */
function chapterConversations(entries, opts) {
  const o = opts || {};
  if (o.isCarol || o.carol) return [];
  const groups = [];
  const byChapter = new Map();
  let fresh = 0;
  (Array.isArray(entries) ? entries : []).forEach((e, idx) => {
    if (!isObj(e) || (o.castId && (str(e.castId) !== o.castId || e.read !== true))) return;
    const chId = str(e.chapterId || '_');
    let group = byChapter.get(chId);
    if (!group) {
      group = { chapterId: chId, chapterName: str(e.chapterName).trim() || '本段故事', items: [] };
      byChapter.set(chId, group);
      groups.push(group);
    }
    const precedingLine = e.read !== false ? str(e.storyLine || e.precedingLine).trim() : '';
    const playerReply = str(e.playerReply).trim();
    group.items.push({
      id: str(e.id || chId + ':' + idx), anchor: 'cast-line-' + idx,
      fresh: o.unread && o.unread.includes(str(e.id)) ? ++fresh : 0,
      replies: o.castId && !playerReply && Array.isArray(e.replies) ? e.replies : [],
      castId: str(e.castId),
      speakerName: str(e.speakerName).trim(),
      text: str(e.text).trim(),
      precedingLine,
      playerReply,
    });
  });
  return groups;
}

function nextReply(groups) {
  for (const ch of groups) {
    const line = ch.items.find(x => x.replies.length);
    if (line) return { id: line.id, anchor: line.anchor, replies: line.replies };
  }
  return null;
}

/** 记录玩家回复:按业主决定 #3,只保存玩家的一句,不生成/追加任何角色回复 */
function recordPlayerReply(entries, entryId, replyText, opts) {
  const o = opts || {};
  const list = Array.isArray(entries) ? entries : [];
  if (o.isCarol || o.carol) return list;
  const text = str(replyText).trim();
  const targetId = str(entryId);
  if (!text || !targetId) return list;
  let changed = false;
  const next = list.map((e) => {
    if (!isObj(e) || changed || str(e.id) !== targetId || e.read === false || e.playerReply) return e;
    if (Array.isArray(e.replies) && !e.replies.includes(text)) return e;
    changed = true;
    const updated = Object.assign({}, e, { playerReply: text });
    if (o.at !== undefined) updated.repliedAt = o.at;
    delete updated.characterReply;
    return updated;
  });
  return changed ? next : list;
}

/** 顶部对话提示队列(FIFO,按 id 去重) */
function createToastQueue() {
  return { active: null, queue: [] };
}

function enqueueDialogueToast(state, item, opts) {
  const o = opts || {};
  const cur = isObj(state) ? { active: state.active || null, queue: Array.isArray(state.queue) ? state.queue.slice() : [] } : createToastQueue();
  if (o.isCarol || o.carol || !isObj(item)) return cur;
  const text = str(item.text).trim();
  if (!text) return cur;
  const entry = {
    id: str(item.id || Date.now() + ':' + cur.queue.length),
    castId: str(item.castId),
    speaker: str(item.speaker).trim(),
    text,
    createdAt: o.at !== undefined ? o.at : Date.now(),
  };
  if ((cur.active && cur.active.id === entry.id) || cur.queue.some((q) => q && q.id === entry.id)) return cur;
  if (!cur.active) return { active: entry, queue: cur.queue };
  cur.queue.push(entry);
  return cur;
}

function advanceDialogueToast(state) {
  const cur = isObj(state) ? (Array.isArray(state.queue) ? state.queue.slice() : []) : [];
  if (!cur.length) return createToastQueue();
  const active = cur.shift();
  return { active, queue: cur };
}

/** E1 人物表(原型 stop.js cast = listSheet('人物表', '这条线上的人', lrow(首字, 名字, 一句))):角色一行一位;
 *  玩家起过名或选过身份才排在最后一行。a / t / d 是 list-sheet 的行字段。 */
function playbill(cfg, profile, routeName) {
  if (!cfg) return null;
  const player = { name: (profile && profile.name) || PLAYER_FALLBACK, identity: (profile && profile.identityTitle) || '' };
  const rows = cfg.cast.map((c) => ({ id: c.id, name: c.name, identity: c.identity, a: c.glyph || Array.from(str(c.name))[0] || '', t: c.name, d: c.identity }));
  if (player.identity || player.name !== PLAYER_FALLBACK) rows.push({ id: '_you', name: player.name, identity: player.identity, a: '你', t: player.name, d: player.identity });
  return { route: str(routeName), rows, player };
}

/** 结局按信任挑角色:唯一最高且 > 0(与服务端 CastRunRules.pickByTrust 同口径);否则 '' */
function leadingCast(cfg, trust) {
  let best = null, bestV = 0, tie = false;
  (cfg && cfg.cast || []).forEach((c) => {
    const v = Number((trust || {})[c.id]) || 0;
    if (v <= 0) return;
    if (!best || v > bestV) { best = c; bestV = v; tie = false; } else if (v === bestV) tie = true;
  });
  return best && !tie ? best.name : '';
}

/** E6「他们怎么看你」:信任 ≠ 0 的每位一段(作者按档写的收尾句,没写就只有名字与勾),脚注说结局 */
function endingView(cfg, trust, meta) {
  if (!cfg) return null;
  const rows = cfg.cast.map((c) => ({ c, v: Number((trust || {})[c.id]) || 0 })).filter((r) => r.v !== 0)
    .map((r) => ({ id: r.c.id, name: r.c.name, line: r.c.endingLines[trustBand(r.v)] || '', ticks: trustTicks(r.v), color: r.c.color }));
  const m = meta || {};
  const count = Math.max(0, Math.trunc(Number(m.endingCount) || 0));
  const forName = (findCast(cfg, m.endingFor) || {}).name || (m.endingFor === undefined ? leadingCast(cfg, trust) : '');
  const foot = (count > 1 ? '这条线有 ' + count + ' 种结局。' : '') + (forName ? '这一次，是' + forName + '的结局。' : '');
  return rows.length || foot ? { rows, foot } : null;
}

/** 首段首字下沉:第一个字 + 其余 */
function dropCap(text) {
  const chars = Array.from(str(text));
  return chars.length > 1 ? { drop: chars[0], rest: chars.slice(1).join('') } : null;
}

/** 页脚「章名 · 第x站 / 共y站」 */
function footerText(chapterName, at, total) {
  const name = str(chapterName).trim();
  if (!total) return name;
  return (name ? name + ' · ' : '') + '第' + Math.max(1, Math.min(total, at)) + '站 / 共' + total + '站';
}

function fmtDur(sec) {
  const s = Math.round(Number(sec) || 0);
  return s > 0 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : '';
}

/** 配音读不到时是否只是「没有可放的」(不出错误提示,收起播放入口) */
function voiceHidden(res) {
  const code = res && res.data && res.data.errorCode;
  return VOICE_HIDDEN_CODES.indexOf(code) >= 0;
}

/** 故事流整理(开了角色才动):{玩家}/{身份}、本章首个正文段首字下沉、名字点不了的玩家行 */
function castParas(items, cfg, profile) {
  if (!cfg) return items;
  let dropped = false;
  return items.map((item) => {
    if (item.kind !== 'text') return item;
    const next = Object.assign({}, item, { text: castVars(item.text, profile) });
    if (!dropped && !next.who && !next.cond) {
      dropped = true;
      const cap = dropCap(next.text);
      if (cap) Object.assign(next, cap);
    }
    return next;
  });
}

/** /api/play/nodes 回包里有没有角色的痕迹:本局档案,或任一章的台词块 */
function castHints(d) {
  if (!d) return false;
  if (isObj(d.routeState) && isObj(d.routeState.playerProfile)) return true;
  return (Array.isArray(d.chapters) ? d.chapters : []).some((c) => c && Array.isArray(c.blocks) && c.blocks.some((b) => b && b.type === 'line'));
}

/* ---------------- 页面挂钩(pages/play/index.js) ---------------- */
const emptyCast = () => ({ on: false, footer: '', start: { show: false, in: false, step: 'name', more: false, name: '', pick: '', identities: [], busy: false },
  bill: { show: false, route: '', rows: [], player: null }, card: { show: false, in: false }, ending: null });
const data = { cast: emptyCast() };

let legacyCastCleaned = false;   // 旧格式 cast-run:<局号或主题> 每次启动只扫一遍
function methods(req) {
  /* L02-060:本机记录按「人 + 局」分开 —— 同一台手机换账号不共用分支选择与信任;没有局号就只记在内存里。
     最多留 CAST_KEEP 局(按最近写入),旧格式 cast-run:<局号或主题> 的行顺手清掉。 */
  // 首掷才建局，首次 /nodes 还没有局号。选择和对话从这一刻起就要归到同一局。
  // 已知的局号按账号和主题记住：刷新回来的旧副本没带局号时，仍归这一局。
  const castRunId = p => {
    if (!p.data?.dice?.on || p.data.carol) return p._routeState?.sessionId || '';
    const who = str(p._boundPlayOwner?.()) + ':' + str(p.data.topicId), now = p._routeState?.sessionId || p._serverRunKey;
    if (now) p._castRun = { who, id: now };
    return now || (p._castRun?.who === who ? p._castRun.id : '');
  };
  const storeKey = (page) => {
    const sid = str(castRunId(page));
    if (!sid) return '';
    const owner = str(page._boundPlayOwner?.());
    return owner ? 'cast-run:' + owner + ':' + sid : '';
  };
  const CAST_KEEP = 20, CAST_INDEX = 'cast-run-index';
  const rememberRun = (key) => {
    let list = [];
    try { list = wx.getStorageSync(CAST_INDEX); } catch (e) { list = []; }
    list = (Array.isArray(list) ? list : []).filter((k) => k !== key).concat(key);
    if (!legacyCastCleaned) {
      legacyCastCleaned = true;
      try {
        const info = wx.getStorageInfoSync ? wx.getStorageInfoSync() : null;
        ((info && info.keys) || []).filter((k) => /^cast-run:[^:]+$/.test(k)).forEach((k) => wx.removeStorageSync(k));
      } catch (e) { /* 清不掉不影响本局 */ }
    }
    while (list.length > CAST_KEEP) { const old = list.shift(); try { wx.removeStorageSync(old); } catch (e) { /* 下次再清 */ } }
    try { wx.setStorageSync(CAST_INDEX, list); } catch (e) { /* 索引存不上:下次再清 */ }
  };
  const dialogueStoreKey = (page) => {
    const sid = str(castRunId(page)) || 'local';
    const topicId = str((page.data && page.data.topicId) || '');
    const owner = str(page._boundPlayOwner?.());
    if (!owner && !topicId && sid === 'local') return '';
    return 'cast-dlg:' + (owner || 'anon') + ':' + (topicId || '0') + ':' + sid;
  };
  /** 掷骰这一局的键对应的掷前键；不是掷骰、还没有局号时为空 */
  const preRollKey = (page, key) => {
    const sid = str(castRunId(page));
    return sid && key.endsWith(':' + sid) && page.data?.dice?.on && !page.data.carol ? key.slice(0, -sid.length) + 'local' : '';
  };
  const uniqueStrs = (list) => Array.from(new Set((Array.isArray(list) ? list : []).map(str).filter(Boolean)));
  const unreadIdsFrom = (log, unreadEntryIds) => {
    const unreadSet = new Set(uniqueStrs(unreadEntryIds));
    const ids = [];
    (Array.isArray(log) ? log : []).forEach((e) => {
      if (e && unreadSet.has(str(e.id)) && e.castId && ids.indexOf(str(e.castId)) < 0) ids.push(str(e.castId));
    });
    return ids;
  };
  const api = {
    /** 角色配置缓存按「当前账号 + 主题」分。没有账号时主包键是 `:主题`,退出登录后会串到下一个人,所以这里不读不写。 */
    _castCacheOn() {
      const bound = typeof this._boundPlayOwner === 'function' ? str(this._boundPlayOwner()) : '';
      let live = '';
      try {
        const app = typeof getApp === 'function' ? getApp() : null;
        live = app && typeof app.getUserID === 'function' ? str(app.getUserID()) : '';
      } catch (e) { live = ''; }
      return /^[1-9]\d*$/.test(bound) && bound === live;
    },
    _rememberCast(topicId, raw) {
      if (!topicId || !this._castCacheOn()) return normalizeCast(raw);
      return remember(topicId, raw);
    },
    _cachedCast(topicId) {
      if (!topicId || !this._castCacheOn()) return null;
      return cached(topicId);
    },
    /** /api/play/nodes 成功后:取本局档案,并读主题的角色配置(同一账号的主题详情已读过就用缓存) */
    _applyCast(d) {
      const route = (d && d.routeState) || {};
      if (route.playerProfile !== undefined || !this._castProfile) this._castProfile = profileOf(route.playerProfile);
      const topicId = str(d && d.topicId) || str(this.data.topicId);
      if (!topicId || this.data.isPreview || this.data.isMock) return;
      if (d && d.castConfig !== undefined) { this._castSet(this._rememberCast(topicId, d.castConfig)); return; }   // 游玩回包自己带了就用它
      const hit = this._cachedCast(topicId);
      if (hit) { this._castSet(hit.cfg); return; }
      // 没在详情页读过:只有回包里真有角色的痕迹(台词块 / 本局档案)才补读一次主题信息 ——
      // 没有角色的主题开局请求与今天逐条一致,不多一次查询、不多等一拍
      if (!castHints(d) || this._castLoading === topicId) return;
      this._castFetch(topicId, false);
    },
    /** 读主题信息里的 castConfig。refresh=true:只换内存里的配置(线索随本局进度解锁),读失败保留原配置、不重铺正文 */
    _castFetch(topicId, refresh) {
      this._castLoading = topicId;
      this._castReady = req('/api/topic/info-to-user', 'POST', { id: topicId }, undefined, true).then((res) => {
        if (this._castLoading !== topicId) return;
        this._castLoading = '';
        const ok = res && (res.code == 200 || res.code == '200') && isObj(res.data);
        if (this._playDisposed) return;
        if (!refresh) { this._castSet(ok ? this._rememberCast(topicId, res.data.castConfig) : null); return; }
        const cfg = ok ? this._rememberCast(topicId, res.data.castConfig) : null;
        if (cfg && this._cast) this._cast = cfg;
      }).catch(() => { if (this._castLoading === topicId) this._castLoading = ''; });
      return this._castReady;
    },
    _castSet(cfg) {
      const was = !!this._cast;
      // L02-007
      if (cfg && this._cast && (cfg === this._cast || JSON.stringify(cfg) === JSON.stringify(this._cast))) { this._cast = cfg; this._castInit(); this._castSyncDialogue(); return; }
      this._cast = cfg || null;
      if (!cfg && !was) return;
      if (cfg && !(this.data && this.data.carol)) {
        this._castInit();
        this.setData(this.data.cast ? { 'cast.on': true } : { cast: Object.assign(emptyCast(), { on: true }) });
        this._castSyncDialogue();
      } else if (this.data.cast) {
        this.setData({ 'cast.on': false, 'cast.cards': [], ...badgePatch(this.data, 0) });
      }
      if (this.data.chapterFull && !(this.data.cast && this.data.cast.start && this.data.cast.start.show)) this.openChapterFull();   // 已在读:按角色样式重铺(与刷新同一路径)
    },
    _castOn() { return !!this._cast; },
    /** 读取本局(按 memberId, topicId, sessionId)持久化的人物遇见、未读与对话记录 */
    _castInit() {
      const key = dialogueStoreKey(this);
      if (this._castDlgKey !== key || !Array.isArray(this._castDialogueLog)) {
        let saved = null;
        if (key) { try { saved = wx.getStorageSync(key); } catch (e) { saved = null; } }
        const s = isObj(saved) ? saved : {};
        // 首掷才有局号：同一账号同一主题掷前收到的对白并进这一局，掷前那份随后清掉。
        const early = preRollKey(this, key);
        const held = early && early === this._castDlgKey && Array.isArray(this._castDialogueLog)
          ? { conversations: this._castDialogueLog, metIds: this._castMetIds, unreadEntryIds: this._castUnreadEntryIds } : null;
        this._castDlgKey = key;
        this._castSeen = new Set();
        this._castDialogueLog = Array.isArray(s.conversations) ? s.conversations.slice() : [];
        this._castMetIds = uniqueStrs(s.metIds);
        this._castUnreadEntryIds = uniqueStrs(s.unreadEntryIds);
        if (held) {
          const had = new Set(this._castDialogueLog.map(e => e && e.chapterId + '|' + e.id));
          const added = held.conversations.filter(e => e && !had.has(e.chapterId + '|' + e.id));
          const ids = new Set(added.map(e => str(e.id)));
          this._castDialogueLog.push(...added);
          this._castMetIds = uniqueStrs(this._castMetIds.concat(held.metIds));
          this._castUnreadEntryIds = uniqueStrs(this._castUnreadEntryIds.concat(uniqueStrs(held.unreadEntryIds).filter(id => ids.has(id))));
        }
        this._castUnreadIds = !held && s.unreadIds ? uniqueStrs(s.unreadIds) : unreadIdsFrom(this._castDialogueLog, this._castUnreadEntryIds);
        this._castUnreadCount = !held && Number.isFinite(Number(s.castUnread)) ? Math.max(0, Math.trunc(Number(s.castUnread))) : this._castUnreadEntryIds.length;
        if (held) { this._castPersistDialogue(); try { wx.removeStorageSync(early); } catch (e) { /* 下次再清 */ } }
      }
      return {
        conversations: this._castDialogueLog,
        metIds: this._castMetIds,
        unreadEntryIds: this._castUnreadEntryIds,
        unreadIds: this._castUnreadIds,
        castUnread: this._castUnreadCount,
      };
    },
    _castPersistDialogue() {
      const key = this._castDlgKey || dialogueStoreKey(this);
      this._castDlgKey = key;
      const payload = {
        metIds: uniqueStrs(this._castMetIds),
        unreadEntryIds: uniqueStrs(this._castUnreadEntryIds),
        unreadIds: uniqueStrs(this._castUnreadIds),
        castUnread: Math.max(0, Math.trunc(Number(this._castUnreadCount) || 0)),
        conversations: Array.isArray(this._castDialogueLog) ? this._castDialogueLog : [],
      };
      if (key) {
        try { wx.setStorageSync(key, payload); } catch (e) { /* 存不上不影响本局阅读 */ }
      }
      return payload;
    },
    // 已读到的对白先存档，消息飞进背包后再计入角标。
    _castBadge() {
      if (!this._moments) return this._castUnreadCount || 0;
      const cue = this.data.storyCue;
      const pending = new Set(this._moments.gains.filter(x => x.notice).map(x => x.notice.entryId));
      if (cue && cue.kind === 'notice') pending.add(cue.entryId);
      return (this._castUnreadEntryIds || []).filter(id => !pending.has(id)).length;
    },
    _castSyncDialogue() {
      const p = this._castPersistDialogue();
      const counts = new Map();
      p.conversations.forEach(e => {
        if (e && e.read && p.unreadEntryIds.includes(e.id)) counts.set(e.castId, (counts.get(e.castId) || 0) + 1);
      });
      const cards = (this._cast && !(this.data && this.data.carol))
        ? rosterCards(this._cast, p.metIds, { unreadIds: p.unreadIds, counts })
        : [];
      this.setData({ 'cast.cards': cards, ...badgePatch(this.data, this._castBadge()) });
    },
    /** 站点结果反馈里那句「X会记住这件事」:只认服务端回包的 trustChanged,本地不算信任 */
    _castRemember(castIds) { return this._cast ? rememberText(this._cast, castIds) : ''; },
    /** 本局在本机记下的:选过的分支、显示用信任、看过人物表。按局号分开,换一局自动换一份 */
    _castMine() {
      const key = storeKey(this);
      if (this._castLocalKey !== key || !this._castLocal) {
        let v = {};
        if (key) { try { v = wx.getStorageSync(key); } catch (e) { v = {}; } }
        v = isObj(v) ? v : {};
        const held = key && this._castLocalKey === '' && this.data?.dice?.on && !this.data.carol && isObj(this._castLocal) ? this._castLocal : null;
        this._castLocalKey = key;
        this._castLocal = held ? Object.assign({}, held, v, { choices: Object.assign({}, held.choices, v.choices) }) : v;
        if (held && Object.keys(held).length) this._castWrite({});
      }
      return this._castLocal;
    },
    _castWrite(patch) {
      this._castLocal = Object.assign({}, this._castMine(), patch);
      if (!this._castLocalKey) return;   // 没有局号:只记在内存里
      try { wx.setStorageSync(this._castLocalKey, this._castLocal); rememberRun(this._castLocalKey); } catch (e) { /* 存不上就算了:下次重选服务端会回原选项 */ }
    },
    /** openChapterFull 块循环里的 line / branch:返回 'stop' = 故事流到此为止 */
    _castBlock(b, items, ctx) {
      const base = { mood: ctx.mood, odd: ctx.odd, cond: ctx.cond || '' };
      if (b.type === 'line') {
        const item = lineItem(Object.assign({}, b, { content: ctx.vars ? applyVars(b.content, ctx.vars) : b.content }), this._cast, this._castProfile, base);
        if (!this._cast || (this.data && this.data.carol)) {
          if (item) items.push(item);
          return '';
        }
        if (!item) return '';
        const chapter = (this.data && this.data.chapter) || {};
        const chapterId = str(chapter.id || '_');
        const chapterName = str(chapter.name).trim() || '本段故事';
        const castId = str(item.whoId);
        if (ctx.readOnly || this.data.diceReview) return '';
        let story;
        let precedingLine = '';
        for (let k = items.length - 1; k >= 0; k -= 1) {
          const prev = items[k];
          if (prev && prev.kind === 'text' && !prev.say && prev.whoId == null && str(prev.text).trim()) {
            story = prev;
            precedingLine = castVars(prev.text, this._castProfile).trim();
            break;
          }
        }
        let entryId = str(b.key || (chapterId + ':line:' + (castId || 'p') + ':' + item.text.slice(0, 16)));
        this._castInit();
        if (this._castDialogueLog.some(e => e && str(e.id) === entryId && str(e.chapterId) !== chapterId)) entryId = chapterId + ':' + entryId;
        const existing = this._castDialogueLog.find(e => e && str(e.id) === entryId && str(e.chapterId) === chapterId);
        const replies = Array.from(new Set(Array.isArray(b.replies) ? b.replies : [])).slice(0, 3)
          .filter(t => typeof t === 'string').map(t => castVars(applyVars(t, ctx.vars), this._castProfile).trim()).filter(Boolean);
        if (existing && (existing.replies || !replies.length || existing.text !== item.text || existing.castId !== castId)) return '';
        const hear = () => {
          this._castInit();
          if (existing) { existing.replies = replies; this._castPersistDialogue(); return; }
          if (this._castDialogueLog.some(e => e && str(e.id) === entryId && str(e.chapterId) === chapterId)) return;
          this._castDialogueLog.push({
            ...(replies.length ? { replies } : {}),
            id: entryId,
            chapterId,
            chapterName,
            castId,
            speakerName: str(item.who).trim(),
            text: item.text,
            line: item.text,
            storyLine: precedingLine,
            precedingLine,
            read: true,
          });
          if (castId && this._castMetIds.indexOf(castId) < 0) this._castMetIds.push(castId);
          if (castId && this._castUnreadEntryIds.indexOf(entryId) < 0) {
            this._castUnreadEntryIds.push(entryId);
          }
          this._castUnreadIds = unreadIdsFrom(this._castDialogueLog, this._castUnreadEntryIds);
          this._castUnreadCount = this._castUnreadEntryIds.length;
          const notice = { id: entryId, castId, speaker: str(item.who).trim(), text: item.text };
          const queued = this._storyNotice && this._storyNotice(notice);
          this._castSyncDialogue();
          if (!queued && this.enqueueDialogueToast) this.enqueueDialogueToast(notice);
        };
        // 章节一次铺完，台词等前一句入屏才落袋。封面插入后再定位段落。
        if (this.createIntersectionObserver) {
          if (!this._castPending) this._castPending = [];
          this._castPending.push({ story: story || items[items.length - 1], hear });
        } else if (!this.data.chapterFull) hear();
        return '';
      }
      if (!this._cast || ctx.readOnly) return '';   // 没开角色:分支块照旧不出(行为不变)
      const key = str((this.data.chapter || {}).id) + ':' + str(b.key);
      const picked = (this._castMine().choices || {})[key];
      if (picked == null) { const item = choiceItem(b, base); if (item) { items.push(item); return 'stop'; } return ''; }
      const item = pickedItem(b, picked, this._cast, this._castProfile, base);
      if (item) items.push(item);
      const to = str(((b.options || [])[picked] || {}).to);
      return to && to !== 'continue' ? 'stop' : '';
    },
    /** chapterParas 定稿前:{玩家}/{身份}、首字下沉、页脚 */
    _castParas(items) {
      if (this._castEye) { this._castEye.disconnect(); this._castEye = null; }
      if (this._castPending) {
        const pending = this._castPending;
        this._castPending = null;
        const scope = this._castDlgKey;
        const chapterId = (this.data.chapter || {}).id;
        const eye = this._castEye = this.createIntersectionObserver({ observeAll: true });
        pending.forEach(p => {
          const row = p.story || items[0];
          p.id = row && row.nodeId ? 'chapter-game-' + row.nodeId : 'chapter-block-' + items.indexOf(row);
        });
        wx.nextTick(() => {
          if (this._playDisposed || eye !== this._castEye) return;
          eye.relativeTo('.cast-window').observe(items.length ? '.chfull__para' : '.chfull__scroll', r => {
            if (this._playDisposed || eye !== this._castEye || ![dialogueStoreKey(this), preRollKey(this, dialogueStoreKey(this))].includes(scope)
                || chapterId !== (this.data.chapter || {}).id || this.data.diceReview
                || (this._isPlayAccountCurrent && !this._isPlayAccountCurrent())
                || this.data.carol || !this._cast || !this.data.chapterFull || this._chapterReadCursor || !r.intersectionRatio) return;
            pending.forEach(p => { if ((!items.length || p.id === r.id) && p.hear) { p.hear(); p.hear = null; } });
            if (pending.every(p => !p.hear)) { eye.disconnect(); this._castEye = null; }
          });
        });
      }
      if (!this._cast) { if (this.data.cast && this.data.cast.footer) this.setData({ 'cast.footer': '' }); return items; }
      const chapter = this.data.chapter || {};
      const own = (this.data.nodes || []).filter((n) => String(n.chapterId) === String(chapter.id));
      const footer = chapter.ending ? '' : footerText(chapter.name, own.filter((n) => n.done).length + 1, own.length);
      if (footer !== ((this.data.cast && this.data.cast.footer) || '')) this.setData({ 'cast.footer': footer });
      return castParas(items, this._cast, this._castProfile);
    },
    /** _openStory 前置:C 起名 → E1 登场人物 → 正文。返回 true = 已接管,做完调 next */
    _castGate(next) {
      if (this.data.isPreview || this._chapterReadCursor) { this._castFlushLocation(); return false; }
      const c = this.data.cast;
      if (c && ((c.start && c.start.show) || (c.bill && c.bill.show && !c.bill.menu))) { this._castAfter = next; return true; }   // 起名 / 人物表还开着:刷新回包不越过它们开正文
      if (this._castGated) return false;
      if (this._castLoading && !this._castWaited) {
        this._castWaited = true;   // 只等一次:超时就照常进故事,配置晚到只重铺正文
        Promise.race([this._castReady, new Promise((r) => setTimeout(r, START_WAIT_MS))]).then(() => { if (!this._playDisposed) next(); });
        return true;
      }
      this._castGated = true;
      // 中途重进(走过站 / 已有档案 / 本机看过人物表)不再问名字,也不再放人物表
      const resumed = (this.data.nodes || []).some((n) => n.done) || !!this._castProfile || !!this._castMine().billSeen;
      if (!this._cast || resumed) { this._castFlushLocation(); return false; }
      this._castAfter = next;
      if (!needsStart(this._cast, this._castProfile, resumed)) { this._castShowBill(); return true; }
      const cfg = this._cast;
      const app = typeof getApp === 'function' ? getApp() : null;
      const user = (app && app.globalData && app.globalData.userInfo) || {};
      const nick = str(user.nickName || user.nickname).slice(0, 12);
      this.setData({ 'cast.start': { show: true, in: !!this.data.reducedMotion, step: cfg.playerName ? 'name' : 'identity', more: cfg.playerName && cfg.playerIdentity, name: nick, pick: '', identities: cfg.identities, busy: false } },
        () => { if (!this.data.reducedMotion) setTimeout(() => { if (!this._playDisposed) this.setData({ 'cast.start.in': true }); }, 20); });
      return true;
    },
    onCastName(e) { this.setData({ 'cast.start.name': str(e && e.detail && e.detail.value).slice(0, 12) }); },
    pickCastIdentity(e) {
      const key = str(e && e.currentTarget && e.currentTarget.dataset.key);
      this.setData({ 'cast.start.pick': this.data.cast.start.pick === key ? '' : key });
    },
    /** 「出发」:名字可以空(= 你);要选身份就先到身份那一屏 */
    submitCastStart() {
      const st = this.data.cast.start;
      if (st.show && st.busy) tap.busy(this, 'go');
      if (!st.show || st.busy) return;
      if (st.step === 'name' && st.more) { this.setData({ 'cast.start.step': 'identity', 'cast.start.more': false }); return; }
      const name = str(st.name).trim();
      const identity = (this._cast && this._cast.identities || []).find((x) => x.key === st.pick) || null;
      const local = profileOf({ name, identityKey: identity ? identity.key : '', identityTitle: identity ? identity.title : '' });
      const runId = (this._routeState || {}).sessionId;
      const done = (profile) => {
        this._castProfile = profile || local || { name: '', identityKey: '', identityTitle: '' };
        this.setData({ 'cast.start.show': false, 'cast.start.busy': false });
        this._castShowBill();
      };
      if (!local || !runId) { done(local); return; }
      this.setData({ 'cast.start.busy': true });
      tap.wait(this, 'go', req('/api/play/run/profile', 'POST', { runId, name: name || PLAYER_FALLBACK, identityKey: identity ? identity.key : '' }, { 'content-type': 'application/json' }, true)).then((res) => {
        if (res && (res.code == 200 || res.code == '200')) { done(profileOf(res.data && res.data.playerProfile)); return; }
        this.setData({ 'cast.start.busy': false });
        cyToast((res && res.msg) || '名字没存上，请换一个再试');
      }).catch(() => { this.setData({ 'cast.start.busy': false }); cyToast('网络不太好，请再试一次'); });
    },
    _castShowBill(fromMenu) {
      const bill = playbill(this._cast, this._castProfile, this.data.topicName);
      if (!bill) { this._castContinue(); return; }
      const { dice, carol } = this.data;
      if (fromMenu && !carol && dice && dice.on) {
        const name = dice.name || '阿蓬';
        bill.rows.unshift({ a: name === '阿蓬' ? '蓬' : name[0], t: name, d: '城瘾居民' });
      }
      this.setData({ 'cast.bill': Object.assign({ show: true, menu: !!fromMenu }, bill), sessionToolsOpen: false });   // 卡自己长出来(list-sheet)
    },
    /** ⋯ 菜单「人物表」 */
    openCastBill() { this._castShowBill(true); },
    /** 「开场」/ 收起人物表 */
    closeCastBill() {
      const menu = this.data.cast.bill.menu;
      this.setData({ 'cast.bill.show': false });
      if (menu) return;
      this._castWrite({ billSeen: true });
      this._castContinue();
    },
    _castContinue() { const next = this._castAfter; this._castAfter = null; if (typeof next === 'function') next(); this._castFlushLocation(); },
    /** 起名 / 人物表开着(或角色配置还在路上、尚未过门)时,开局定位弹窗先不弹,免得盖在起名上 */
    _castHolds() {
      const c = this.data.cast;
      if (!c || !c.on) return false;
      return !!(c.start.show || (c.bill.show && !c.bill.menu) || (this._castLoading && !this._castGated));
    },
    _castFlushLocation() {
      if (!this._castDeferLocation) return;
      this._castDeferLocation = false;
      this.requestPlayLocation();
    },
    /** 点页边名字 → E4 角色卡 */
    openCastCard(e) {
      const i = Number(e && e.currentTarget && e.currentTarget.dataset.i);
      const item = (this.data.chapterParas || [])[i];
      if (!item || !item.whoId || !this._cast) { if (typeof this.onStoryTap === 'function') this.onStoryTap(); return; }   // 不是角色名:当正文点一下(往下走)
      const voiceKey = item.voice && !this._castVoiceOff ? item.lineKey : '';
      this._castDetail(item.whoId, voiceKey, this.data.carol ? [] : this._castInit().conversations);
    },
    _castDetail(id, voiceKey, conversations) {
      const current = str((this.data.chapter || {}).id);
      const cards = this.data.chapterCards || [];
      const reached = this.data.carol ? cards.slice(0, cards.findIndex(c => str(c.id) === current) + 1).map(c => c.id)
        : [current].concat(cards.filter(c => c.complete && !c.locked && !c.chapterLocked).map(c => c.id),
          (this.data.nodes || []).filter(n => n.done).map(n => n.chapterId), conversations.filter(x => x && x.read === true).map(x => x.chapterId));
      const scope = dialogueStoreKey(this);
      const card = cardView(this._cast, id, { trust: this._castMine().trust, reached, voiceKey,
        conversations, unread: this._castUnreadEntryIds, seen: this._castSeen });
      if (!card) return;
      card.unlocked.forEach(x => { if (x.fresh) this._castSeen.add(id + ':' + x.text); });
      card.unread = card.total = card.conversations.reduce((n, ch) => n + ch.items.filter(x => x.fresh).length, 0);
      card.ask = this._chapterReadCursor || this.data.diceReview ? null : nextReply(card.conversations);
      this._castCardScope = scope;
      clearTimeout(this._castLogT);
      clearTimeout(this._castCardT);
      this.setData({ 'cast.card': Object.assign(card, { in: !!this.data.reducedMotion, out: false }) },
        () => { if (!this.data.reducedMotion) setTimeout(() => { if (!this._playDisposed) this.setData({ 'cast.card.in': true }); }, 20); });
      // 服务端按本局进度裁线索:缓存的配置可能是开局前读的,还有锁住的就补读一次,读到后原卡就地刷新线索
      const topicId = str(this.data.topicId);
      const chapterKey = topicId + ':' + str((this.data.chapter || {}).id);
      if (!card.clues.locked || !topicId || this._castLoading || this._castCluesAt === chapterKey) return;
      this._castCluesAt = chapterKey;
      this._castFetch(topicId, true).then(() => {
        const shown = this.data.cast.card;
        if (this._playDisposed || scope !== dialogueStoreKey(this) || !shown || !shown.show || shown.id !== card.id) return;
        const fresh = cardView(this._cast, card.id, { reached, seen: this._castSeen });
        if (!fresh) return;
        fresh.unlocked.forEach(x => { if (x.fresh) this._castSeen.add(id + ':' + x.text); });
        this.setData({ 'cast.card.clues': fresh.clues, 'cast.card.unlocked': fresh.unlocked, 'cast.card.bioClues': fresh.bioClues });
      });
    },
    /** 关:先收回到起点(原型 sheet close:sheetUnmorph + 380ms 后移除),再卸载;减少动态直接卸 */
    closeCastCard() {
      const c = this.data.cast && this.data.cast.card;
      if (!c || !c.show || c.out) return;
      if (c.log && !c.direct) return this.closeCastLog();
      clearTimeout(this._castLogT);
      const resume = () => { if (this._resumeStoryMoments) this._resumeStoryMoments(); };
      if (this.data.reducedMotion) { this.setData({ 'cast.card.show': false }, resume); return; }
      const id = c.id;
      this.setData({ 'cast.card.out': true });
      clearTimeout(this._castCardT);
      this._castCardT = setTimeout(() => { const cur = this.data.cast && this.data.cast.card; if (!this._playDisposed && cur && cur.out && cur.id === id) this.setData({ 'cast.card.show': false, 'cast.card.out': false }, resume); }, 380 * motionScale());
    },
    /** 角色卡上的播放:放刚点的那一句 */
    playCastCardVoice() { const key = this.data.cast.card.voiceKey; if (key) this._castPlay(key); },
    /** 正文里「▶︎ 0:08」 */
    playCastLine(e) {
      const item = (this.data.chapterParas || [])[Number(e && e.currentTarget && e.currentTarget.dataset.i)];
      if (item && item.voice && item.lineKey) this._castPlay(item.lineKey);
    },
    /** 点了才去要地址(GET /api/topic/cast/voice),拿到就放;不自动播 */
    _castPlay(blockKey) {
      if (this._castVoiceOff) return;
      const chapterId = (this.data.chapter || {}).id;
      const play = (url) => {
        if (this._playDisposed) return;  // L02-006
        if (!this._castAudio) {
          this._castAudio = audioSession.register(wx.createInnerAudioContext(), { kind: audioSession.VOICE });
          this._castAudio.onCanplay(() => this._castDur());
          this._castAudio.onError(() => cyToast('这句暂时放不了'));
        }
        const a = this._castAudio;
        if (this._castPlayingKey === blockKey && a.paused === false) { a.pause(); return; }
        this._castPlayingKey = blockKey;
        if (a.src !== url) a.src = url;
        a.play();
      };
      const owner = typeof this._boundPlayOwner === 'function' ? str(this._boundPlayOwner()) : '';
      const urlKey = owner + ':' + str(this.data.topicId) + ':' + str(chapterId) + ':' + str(blockKey);
      const urls = this._castUrls = this._castUrls || {};
      if (owner && urls[urlKey]) { play(urls[urlKey]); return; }
      // L02-006
      const inflight = this._castVoiceInflight = this._castVoiceInflight || {};
      if (inflight[urlKey]) return;
      inflight[urlKey] = true;
      req('/api/topic/cast/voice', 'GET', { topicId: this.data.topicId, chapterId, blockKey, runId: (this._routeState || {}).sessionId || '' }, undefined, true).then((res) => {
        inflight[urlKey] = false;
        if (this._playDisposed) return;
        const url = res && (res.code == 200 || res.code == '200') && res.data && res.data.url;
        if (url) { if (owner) urls[urlKey] = url; play(url); return; }
        if (voiceHidden(res)) { this._castHideVoice(res.data.errorCode); return; }
        cyToast((res && res.msg) || '配音暂时生成不了，请稍后再试');
      }).catch(() => { inflight[urlKey] = false; if (!this._playDisposed) cyToast('网络不太好，请再试一次'); });
    },
    /** 没开配音 / 这一句没声音:收起播放入口,不提示错误 */
    _castHideVoice(code) {
      if (this._playDisposed) return;
      if (code !== 'CAST_VOICE_NONE') this._castVoiceOff = true;
      const key = this._castPlayingKey;
      // L02-008
      const patch = { 'cast.card.voice': false };
      (this.data.chapterParas || []).forEach((p, i) => { if (p.voice && (this._castVoiceOff || p.lineKey === key)) patch['chapterParas[' + i + '].voice'] = false; });
      this.setData(patch);
    },
    _castDur() {
      const a = this._castAudio, key = this._castPlayingKey;
      const dur = fmtDur(a && a.duration);
      if (this._playDisposed || !dur || !key) return;
      const patch = {};
      (this.data.chapterParas || []).forEach((p, i) => { if (p.lineKey === key && p.dur !== dur) patch['chapterParas[' + i + '].dur'] = dur; });
      if (Object.keys(patch).length) this.setData(patch);  // L02-008
    },
    _castStopVoice() {
      if (this._castToastTimer) { clearTimeout(this._castToastTimer); this._castToastTimer = null; }
      if (this._pickupFlyT) { clearTimeout(this._pickupFlyT); this._pickupFlyT = null; }
      if (this._pickupBounceT) { clearTimeout(this._pickupBounceT); this._pickupBounceT = null; }
      if (this._pickupBadgeT) { clearTimeout(this._pickupBadgeT); this._pickupBadgeT = null; }
      if (!this._castAudio) return;
      try { this._castAudio.stop(); audioSession.unregister(this._castAudio); this._castAudio.destroy(); } catch (e) { /* 已销毁 */ }
      this._castAudio = null;
    },
    /** E3 行内选项:报第几条给服务端(信任它来算),选中的话留在流里,其余收起 */
    pickCastChoice(e) {
      const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
      const paras = this.data.chapterParas || [];
      const item = paras[Number(ds.i)];
      const index = Number(ds.n) - 1;
      if (!item || item.kind !== 'choice' || item.busy || !(index >= 0)) return;
      if (item.blockKey === 'carol') { this.carolDoor(index); return; }   // 圣诞颂歌结局章的开门选择(xmas-play)
      const chapter = this.data.chapter || {};
      const block = ((chapter.blocks) || []).find((b) => b && b.type === 'branch' && str(b.key) === item.blockKey);
      const runId = castRunId(this);
      if (!block) return;
      const settle = (chosen) => {
        const option = (block.options || [])[chosen];
        const choices = Object.assign({}, this._castMine().choices, { [str(chapter.id) + ':' + item.blockKey]: chosen });
        this._castWrite({ choices, trust: applyTrust(this._castMine().trust, this._cast, option) });
        this.openChapterFull();   // 重铺:选中的那句换上,后面接着读(或在这里收住)
      };
      if (!runId) { settle(index); return; }
      const unbusy = () => {
        const patch = {};
        (this.data.chapterParas || []).forEach((p, i) => {
          if (p.kind === 'choice' && p.blockKey === item.blockKey) { patch['chapterParas[' + i + '].busy'] = false; patch['chapterParas[' + i + '].picked'] = 0; }
        });
        return patch;
      };
      this.setData({ ['chapterParas[' + Number(ds.i) + '].busy']: true, ['chapterParas[' + Number(ds.i) + '].picked']: index + 1 });  // L02-008
      req('/api/play/run/branch', 'POST', { runId, chapterId: chapter.id, blockKey: item.blockKey, optionIndex: index }, { 'content-type': 'application/json' }, true).then((res) => {
        const d = res && (res.code == 200 || res.code == '200') ? res.data : null;
        if (d) { settle(Number.isInteger(Number(d.optionIndex)) ? Number(d.optionIndex) : index); return; }
        this.setData(unbusy());
        cyToast((res && res.msg) || '没选上，请再试一次');
      }).catch(() => {
        this.setData(unbusy());
        cyToast('网络不太好，请再试一次');
      });
    },
    /** 点击顶部对话提示 → 直接打开对应对话 */
    onCastToastTap(e) {
      if (this._castToastTimer) { clearTimeout(this._castToastTimer); this._castToastTimer = null; }
      if (this.data.carol || !this._cast) return;
      const active = this.data.cast && this.data.cast.toast && this.data.cast.toast.active;
      const id = str((e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id) || (active && active.castId));
      if (!id) return;
      this.openCastCardById({ currentTarget: { dataset: { id } } });
      const card = this.data.cast.card;
      if (card && card.show && card.id === id && card.conversations && card.conversations.length) this.openCastLog(true);
      if (active && active.castId === id) {
        if (typeof this.advanceDialogueToast === 'function') this.advanceDialogueToast();
      }
    },
    /** 点击拾取惊喜「放进背包」→ 飞入(620ms) → 背包弹跳(320ms) → 红点校验(750ms) */
    onPickupSurpriseConfirm() {
      if (this.data.carol || !this.data.pickupSurprise) return;
      if (this._pickupFlyT) { clearTimeout(this._pickupFlyT); this._pickupFlyT = null; }
      if (this._pickupBounceT) { clearTimeout(this._pickupBounceT); this._pickupBounceT = null; }
      if (this._pickupBadgeT) { clearTimeout(this._pickupBadgeT); this._pickupBadgeT = null; }
      const t = pickupTimings(!!this.data.reducedMotion);
      this.setData({ pickupFly: true, pickupBounce: false, pickupBadge: false });
      this._pickupFlyT = setTimeout(() => {
        this._pickupFlyT = null;
        if (this._playDisposed) return;
        this.setData({ pickupFly: false, pickupBounce: true });
        this._pickupBounceT = setTimeout(() => {
          this._pickupBounceT = null;
          if (!this._playDisposed) this.setData({ pickupBounce: false });
        }, t.bounceMs);
      }, t.flyMs);
      this._pickupBadgeT = setTimeout(() => {
        this._pickupBadgeT = null;
        if (this._playDisposed) return;
        this.setData({ pickupSurprise: null, pickupBadge: true });
      }, t.badgeMs);
    },
    onCastFaceError(e) {
      const src = e.currentTarget.dataset.src, d = this.data;
      if (!src || !d.dice?.on || d.carol || !d.cast || d.cast.missingFaces?.[src]) return;
      this.setData({ 'cast.missingFaces': { ...d.cast.missingFaces, [src]: true } });
    },
    /** 按角色 ID 打开角色卡(背包「角色」页签) */
    openCastCardById(e) {
      const id = str(e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id);
      if (!id || !this._cast || this.data.carol) return;
      const mine = this._castMine();
      const dlg = this._castInit();
      const metIds = uniqueStrs([].concat(dlg.metIds || [], Array.isArray(mine.metIds) ? mine.metIds : []));
      if (!metIds.includes(id)) return;
      const conversations = dlg.conversations.length ? dlg.conversations : (Array.isArray(mine.conversations) ? mine.conversations : []);
      this._castDetail(id, '', conversations);
    },
    _castReadLog(id) {
      const ids = new Set(this._castDialogueLog.filter(x => x && x.read === true && str(x.castId) === id).map(x => str(x.id)));
      const next = this._castUnreadEntryIds.filter(eid => !ids.has(eid));
      if (next.length === this._castUnreadEntryIds.length) return;
      this._castUnreadEntryIds = next;
      this._castUnreadIds = unreadIdsFrom(this._castDialogueLog, next);
      this._castUnreadCount = next.length;
      this._castSyncDialogue();
    },
    openCastLog(direct) {
      const c = this.data.cast.card;
      if (this.data.carol || !c || !c.show || !c.met || c.out || c.log || this._castCardScope !== dialogueStoreKey(this)) return;
      this._castReadLog(c.id);
      let shown = this.data.reducedMotion ? c.total : (c.shown || 0);
      const anchor = () => shown >= c.total && c.ask ? c.ask.anchor : 'cast-bottom-' + shown;
      this.setData({ 'cast.card.log': true, 'cast.card.direct': direct === true, 'cast.card.unread': 0, 'cast.card.shown': shown, 'cast.card.anchor': anchor() });
      const say = () => {
        if (this._playDisposed || !this.data.cast.card.log || this._castCardScope !== dialogueStoreKey(this)) return;
        shown += 1;
        this.setData({ 'cast.card.shown': shown, 'cast.card.anchor': anchor() });
        if (shown < c.total) this._castLogT = setTimeout(say, 1120);
      };
      if (shown < c.total) this._castLogT = setTimeout(say, 700);
    },
    closeCastLog() {
      clearTimeout(this._castLogT);
      this.setData({ 'cast.card.log': false, 'cast.card.review': true, 'cast.card.sent': '', 'cast.card.shown': this.data.cast.card.total });
    },
    /** 业主决定 #3:只记录玩家回复,不产生角色回复 */
    saveCastPlayerReply(e) {
      if (this.data.carol || !this._cast) return false;
      const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
      const entryId = str(ds.id || (e && e.id));
      const text = str((e && e.detail && e.detail.value) || ds.text || (e && e.text)).trim();
      const shown = this.data.cast && this.data.cast.card;
      if (!entryId || !text || !shown || !shown.log || !shown.ask || shown.shown < shown.total
          || this._chapterReadCursor || this.data.diceReview || this._castCardScope !== dialogueStoreKey(this)
          || shown.ask.id !== entryId || !shown.ask.replies.includes(text)) return false;
      const mine = this._castMine();
      const dlg = this._castInit();
      const base = dlg.conversations.length ? dlg.conversations : (Array.isArray(mine.conversations) ? mine.conversations : []);
      const next = recordPlayerReply(base, entryId, text);
      if (next === base) return false;
      this._castDialogueLog = next;
      this._castPersistDialogue();
      this._castWrite({ conversations: next });
      const groups = chapterConversations(next, { castId: shown.id });
      const ask = nextReply(groups);
      this.setData({ 'cast.card.conversations': groups, 'cast.card.ask': ask,
        'cast.card.sent': entryId, 'cast.card.anchor': ask ? ask.anchor : 'cast-bottom-' + shown.total });
      return true;
    },
    /** 结局读口回包(/api/play/journey/ending):服务端信任 → 完成页「他们怎么看你」 */
    _castEnding(d) {
      if (!this._cast || !d) return;
      const trust = isObj(d.trust) ? d.trust : this._castMine().trust;
      const ch = d.chapter || (d.story && d.story.chapter) || {};
      const endingFor = d.endingFor !== undefined ? d.endingFor : ch.endingFor;
      this.setData({ 'cast.ending': endingView(this._cast, trust, { endingCount: d.endingCount, endingFor }) });
    },
  };
  return api;
}

module.exports = {
  CAST_COLORS, DIALOGUE_TOAST_MS, PICKUP_FLY_MS, BAG_BOUNCE_MS, PICKUP_BADGE_MS, pickupTimings, badgeLook, badgePatch,
  normalizeCast, profileOf, needsStart, playerName, castVars, lineItem,
  applyTrust, choiceItem, pickedItem, trustTicks, clueView, cardView, rosterCards,
  chapterConversations, recordPlayerReply, createToastQueue, enqueueDialogueToast, advanceDialogueToast,
  playbill, routeCastRow, leadingCast, endingView, footerText, fmtDur, voiceHidden, castParas, castHints, remember, cached, rememberText, data, methods,
};
