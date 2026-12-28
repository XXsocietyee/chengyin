const playBoot = require('./play-boot.js'); const carolBoot = require('./carol-boot.js');
// 圣诞寻树在玩家页上的专属收尾(原型 xmasgame.js xmBaubles → xmCard → xmDone,2026-12-06 终审版):
// 故事最后一行 → 圣诞球花环 → 圣诞卡
// → 安静的完成面板(我的圣诞卡 · 本机存着,可以重开)。无声音(只震动),无分数,无第二张卡。
//
// 只有一个挂钩:index.js 的 _openFinale 第一句问 _xmasFinale(这里的 methods 混进 Page);另有一个续玩记录挂在
// _saveReadingPos(把「上次走到哪一节」记给城市列表的「继续」用,位置本身仍由 story-resume 存)。
// 认主题:look.palette === 'XMAS'(looks 线接通后);接通前用 31 个主题 id 兜底(xmas-topics.js,生成物)。
const toast = require('../../../utils/toast.js');
const TOPICS = require('./xmas-topics.js');
const gate = require('../../../utils/xmas-gate.js');
const { clickMixin } = require('./play-lazy.js');
const xmasActs = clickMixin(() => require.async('../../playkit/utils/xmas-play-acts.js'), [
  'xmasPause', 'xmasNextTree', 'xmasBook', '_maybeOpenCarolTrees', 'openCarolTrees',
  'onBagCamera', 'closeCarolTrees', 'closeXmasFinale', '_prepareCarolEnding', '_openCarolEnding',
  'onCarolFilmReady', 'onCarolFilmEnd', 'onCarolReplay', 'onCarolGold', '_carolTick',
  'carolGo', 'onCarolStow', 'onCarolOverlay', 'drainCarol',
  'onCarolBag', 'carolDoor', 'onCarolDrop', '_xmasBell', '_ringCarol',
]);

const RESUME_KEY = 'cy_xmas_last_run';
const { CARDS_KEY } = require('./xmas-cards.js');
const COL_KEY = 'cy_xmas_col_v1';   // 图鉴(原型 XCOL):城id:树短名 → 时间戳;城市面板「已点亮 / 总数」读它
/* 领取码对应的实物奖品:业主还没定(原型写的是「圣诞限定明信片一套 · 活动合作门店 · 12 月 31 日前」)。
   定之前不写奖品,卡上只留编号与领取码,避免承诺一个不存在的礼物。 */
const PRIZE = null;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function topicInfo(topicId) { return TOPICS.byId[String(topicId)] || null; }
/** 徽章与选择站以服务器为准:节点自己的 hook_text(「得徽章「…」」/ 选择站)。业主 2026-12-12:徽章在后台改,不该再等一次审核。 */
function fromNodes(nodes) {
  const badges = {};
  let choice = 0, any = false;
  (nodes || []).forEach((n) => {
    if (!n) return;
    const h = String(n.hookText || ''), m = h.match(/得徽章「(.+?)」/);
    if (m) { badges[String(n.nodeId)] = m[1]; any = true; } else if (/跟哪个幽灵走/.test(h)) choice = n.nodeId;
  });
  return { badges, choice, any };
}
/** 这条圣诞主题的城市 / 路线 / 徽章 / 选择站(AU-X10:不靠 id):始终优先以服务端下发的 topicName 与 nodes 为准,
 *  静态表只做城市 id / 缺省兜底,这样后台更换地点 / 路线名 / 站点数无需重新上传小程序。 */
function infoFor(topicId, topicName, nodes) {
  const hit = topicInfo(topicId), srv = fromNodes(nodes);
  const parts = String(topicName || '').split(' · ').map((s) => s.trim()).filter(Boolean);
  const srvCityName = parts.length >= 3 ? parts[1] : '';
  const srvRouteName = parts.length >= 3 ? parts.slice(2).join(' · ') : '';
  const choice = srv.choice || (hit ? hit.choice : 0);
  const srvTrees = Array.isArray(nodes) && nodes.length
    ? nodes.filter((n) => n && Number(n.nodeId) !== Number(choice)).length
    : 0;
  if (hit) {
    const cityName = srvCityName || hit.cityName;
    const routeName = srvRouteName || hit.routeName;
    const trees = Math.max(hit.trees || 0, srvTrees);
    if (!srv.any && cityName === hit.cityName && routeName === hit.routeName && trees === hit.trees && choice === hit.choice) return hit;
    return Object.assign({}, hit, { cityName, routeName, trees, choice, badges: srv.any ? srv.badges : hit.badges });
  }
  const known = srvCityName ? Object.keys(TOPICS.byId).map((k) => TOPICS.byId[k]).find((x) => x.cityName === srvCityName) : null;
  return { city: known ? known.city : '', cityName: srvCityName, trees: Math.max(known ? known.trees : 0, srvTrees), route: '', routeName: srvRouteName || String(topicName || ''), choice: srv.choice, badges: srv.badges };
}
// parity-20261207 业主「全部按配置走」:只认外观(look.palette = XMAS,圣诞寻树 31 条路线的 look 由 SQL 写入),不再按主题 id 兜底
/** 本局跟的幽灵(幽灵提前,Lane B):服务端只下发本局标签对得上的条件块(ChapterBlockReadSupport.projectForPlayer),
 *  章节块里出现哪个幽灵标签的 when,就是选了谁。还没选 / 试玩 = ''。 */
const GHOSTS = { 'tag.xmas_future': '未来之灵', 'tag.xmas_past': '过去之灵' };
function ghostOf(cards) {
  for (const c of cards || []) for (const b of (c && c.blocks) || []) { const g = b && b.when && GHOSTS[b.when.value]; if (g) return g; }
  return '';
}
/** 选择站之后的站(按服务端节点顺序):这些站由所选幽灵陪着走 */
function afterChoice(nodes, info) {
  const all = nodes || [], at = info ? all.findIndex((n) => n && Number(n.nodeId) === Number(info.choice)) : -1, out = {};
  if (at >= 0) all.slice(at + 1).forEach((n) => { if (n) out[String(n.nodeId)] = true; });
  return out;
}
function isXmas(look) { return !!(look && !look.legacy && String(look.palette || '').toUpperCase() === 'XMAS'); }
const meters = (a, b) => { const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r; return Math.sqrt(x * x + y * y) * 6371000; };
const shortName = (name) => String(name || '').replace(/^终点 · /, '').split(' · ')[0];   // 终点站名是「终点 · 兴业太古汇」,图鉴按树名记

/** 花环与卡片的格子:按站序,选择站不算;自己拍的照片优先,没有就用这棵树的照片,再没有用故事插画。 */
function tiles(nodes, info) {
  const plate = TOPICS.card;
  return (nodes || []).filter((n) => n && (!info || Number(n.nodeId) !== Number(info.choice))).map((n) => {
    const badge = (info && info.badges && info.badges[String(n.nodeId)]) || '';
    return { key: String(n.nodeId), name: shortName(n.name), src: n.picUrl || n.imgUrl || plate, own: !!n.picUrl, story: !n.picUrl && !n.imgUrl, badge, earned: !!(badge && n.done) };
  });
}

/** 编号 + 领取码:编号 No.10000–99999,领取码 XXXX-XXXX(去掉易混的 0/O/1/I)。rand 可注入供单测。 */
function serial(rand) {
  const r = typeof rand === 'function' ? rand : Math.random;
  const pick = () => CODE_ALPHABET[Math.floor(r() * CODE_ALPHABET.length) % CODE_ALPHABET.length];
  const code = [0, 1, 2, 3, 4, 5, 6, 7].map(pick).join('');
  return { no: 'No.' + String(10000 + Math.floor(r() * 90000) % 90000), code: code.slice(0, 4) + '-' + code.slice(4) };
}

function dateLabel(d) {
  const t = d || new Date();
  return t.getFullYear() + '.' + String(t.getMonth() + 1).padStart(2, '0') + '.' + String(t.getDate()).padStart(2, '0');
}

const { store, readCards, saveCard, ownPhotos } = require('./xmas-cards.js');   // 照片卡存档拆到 xmas-cards.js(playkit 的通关过场也用)
/** 这一局已经发过卡:沿用同一编号与领取码(重进完成页不换号)。 */
function cardForRun(runKey, s) { return runKey ? readCards(s).find((c) => c && c.runKey === runKey) || null : null; }

/** 城市列表「继续」用:哪一个主题、哪张票、走到哪一节、走完没有。 */
function noteRun(fields, s) {
  if (!fields || !fields.topicId) return;
  let m = '';   // 1.05 carol-taps A11:记下是哪个账号的局,城市页只给本人看「继续」
  try { const a = getApp(); m = String((a.getUserID && a.getUserID()) || ''); } catch (e) { /* 没有 app:不记 */ }
  try { store(s).setStorageSync(RESUME_KEY, Object.assign({ t: Date.now(), m }, fields)); } catch (e) { /* 记不下就不显示「继续」 */ }
}

/** 完成层要的全部数据(页面只 setData 这一份)。 */
function finaleModel(page, now) {
  const d = page.data || {}, info = infoFor(d.topicId, d.topicName, d.nodes);
  const runKey = String(d.topicId || '') + ':' + String((page._routeState || {}).sessionId || d.regId || '');
  const old = cardForRun(runKey);
  const sn = d.carol ? { no: '', code: '' } : old ? { no: old.no, code: old.code } : serial();
  const ts = tiles(d.nodes, info).map((t, i, a) => Object.assign(t, {
    l: 20 + (i * 7) % 28,                                   // 圣诞球挂绳长短(原型 calc(20px + (var(--i) * 7px) % 28px))
    span: a.length === 5 ? (i < 2 ? 3 : 2) : 0,             // 卡片拼图:5 张 = 上 2 下 3(原型 xmCard)
  }));
  const n = ts.length, cols = n === 5 ? 6 : n <= 4 ? 2 : 3;
  let got = 0;
  try { const col = store().getStorageSync(COL_KEY) || {}; got = info ? Object.keys(col).filter((k) => k.indexOf(info.city + ':') === 0).length : 0; } catch (e) { got = 0; }
  const ending = String((page._lifeEndingMeta || {}).title || '');
  const code = String((page._lifeEndingMeta || {}).code || '').toUpperCase();
  const at = now || new Date();
  return {
    show: true, runKey, routeSessionId: String((page._routeState || {}).sessionId || ''),
    endingKey: code === 'XMAS_FUTURE' ? 'future' : code === 'XMAS_PAST' ? 'past' : '',
    night: gate.isNight(at), no: sn.no, code: sn.code, date: old ? old.date : dateLabel(now),
    city: info ? info.cityName : '', cityId: info ? info.city : '', route: carolBoot.areaPicked(page) || (info ? info.routeName : String(d.topicName || '')),
    ending, endingShort: ending.replace(/^结局[一二]\s*·\s*/, ''), plate: TOPICS.card, prize: PRIZE,
    tiles: ts, cols, rows: n === 5 ? 2 : Math.max(1, Math.ceil(n / cols)), got, total: info ? info.trees || 0 : 0, walked: ts.length, stops: d.doneCount != null ? Number(d.doneCount) || 0 : (d.nodes || []).filter((x) => x && x.done).length, shot: ts.filter((t) => t.own).length, photos: ownPhotos(d.nodes), earned: ts.filter((t) => t.earned).map((t) => t.badge),
  };
}

/* ---------- 站卡(原型 nextCard 的 xnx:照片、头一行、徽章行、树名、标签、现场一句、最佳机位、顺路暖一暖、地址)----------
   全从服务端节点字段来(SQL 把原型 trees.json 写进了 description / card_hook_long / hook_text / img_url),不在包里放树资料。 */
const TAG_RUNS = [['往年信息', '以现场为准', 'old'], ['商场', '洗手间', '可歇脚', 'rest'], ['酒店大堂', '可进去暖和', 'rest'], ['市集', '有热饮', 'rest'], ['小店', '可以坐坐', 'rest']];
/** 「免费 · 商场 · 洗手间 · 可歇脚 · 往年信息 · 以现场为准」→ [{t, k}](原型 .xnx__tags 的 free / paid / rest / old) */
function parseTags(line) {
  const parts = String(line || '').split(' · ').map((x) => x.trim()).filter(Boolean), out = [];
  for (let i = 0; i < parts.length;) {
    const run = TAG_RUNS.find((r) => r.slice(0, -1).every((w, j) => parts[i + j] === w));
    if (run) { const n = run.length - 1; out.push({ t: parts.slice(i, i + n).join(' · '), k: run[n] }); i += n; continue; }
    if (parts[i] === '需购票') {
      const fee = parts[i + 1] && !TAG_RUNS.some((r) => r[0] === parts[i + 1]) && !/^(免费|小店|市集|教堂|酒店大堂|约 )/.test(parts[i + 1]) ? parts[i + 1] : '';
      out.push({ t: '需购票' + (fee ? ' · ' + fee : ''), k: 'paid' }); i += fee ? 2 : 1; continue;
    }
    out.push({ t: parts[i], k: parts[i] === '免费' ? 'free' : '' }); i += 1;
  }
  return out;
}
/** 一个节点 → 站卡数据。next:这是下一站;no:第几站(1 起) */
function stopCard(n, info, no, next, ghost) {
  if (!n) return null;
  const hook = String(n.cardHook || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const tips = [], tags = [];
  let line = '';   // 真机 Q104a:线上卡钩第一行是整句(「终点在星河COCO Park。商场里外…」),被当成一个标签画成框,下面描述又说一遍 → 句子不进标签,描述空时才用它
  hook.forEach((ln) => {
    const m = ln.match(/^(最佳机位[^：]*|顺路暖一暖)：(.+)$/);
    if (m) tips.push({ b: m[1], s: m[2] }); else if (/[。，：；！？]/.test(ln)) line = line || ln; else if (!tags.length) parseTags(ln).forEach((t) => tags.push(t));
  });
  const badge = (info && info.badges && info.badges[String(n.nodeId)]) || '';
  const badgeNo = badge ? Object.keys(info.badges).indexOf(String(n.nodeId)) + 1 : 0;
  const pass = !badge && /顺路经过/.test(String(n.hookText || ''));
  const shot = !!n.picUrl, done = !!n.done;
  return {
    nodeId: n.nodeId, name: String(n.name || ''), pic: String(n.imgUrl || '').split(',')[0], credit: n.imgUrl ? n.imgCredit || '' : '',
    k: done ? '第 ' + no + ' 棵 · ' + (pass ? '已路过 · 收进图鉴' : shot ? '已拍下 · 收进图鉴' : '已到过') : (next ? '下一站 · ' : '') + '第 ' + no + ' 站',
    badge, badgeNo, pass, tags, say: String(n.description || '').split('\n')[0] || line, tips, addr: done ? '' : String(n.address || ''),
    lat: Number(n.lat) || 0, lng: Number(n.lng) || 0, done, okText: pass ? '已路过' : shot ? '已拍下' : '到过了，没拍照',
    // 原型 .xnx__sit:走完这一站,后面一段故事够长就提示坐下来听(生成器把这句写在节点的 fragment_text 里)
    sit: done ? String(n.fragmentText || '').trim().replace(/。$/, '') : '',
    badgeTotal: badge ? Object.keys(info.badges).length : 0,
    ghost: String(ghost || ''),   // 陪你走这一站的幽灵(选过之后的站)
  };
}
/** 本城图鉴:走完的树记进本机(原型 XCOL.add);anywhere 站(沿途的一棵圣诞树)不记 */
function collect(nodes, info, s) {
  if (!info || !info.city) return;
  const done = (nodes || []).filter((n) => n && n.done && Number(n.nodeId) !== Number(info.choice) && !/^沿途/.test(String(n.name || '')));
  if (!done.length) return;
  try {
    const st = store(s), col = st.getStorageSync(COL_KEY) || {};
    let changed = false;
    done.forEach((n) => { const k = info.city + ':' + shortName(n.name); if (!col[k]) { col[k] = Date.now(); changed = true; } });
    if (changed) st.setStorageSync(COL_KEY, col);
  } catch (e) { /* 记不下就不亮 */ }
}

/** 更多里圣诞主题自己的几行(原型 openTools:下一棵树 / 本城图鉴的读数) */
function toolsModel(nodes, info, s) {
  const next = (nodes || []).find((n) => n && !n.done);
  let got = 0;
  try { const col = store(s).getStorageSync(COL_KEY) || {}; got = info ? Object.keys(col).filter((k) => k.indexOf(info.city + ':') === 0).length : 0; } catch (e) { got = 0; }
  return { hasNext: !!next, next: next ? String(next.name || '').split(' · ')[0] : '都走完了', city: info ? info.cityName : '', book: info ? got + ' / ' + (info.trees || 0) : '' };
}

/** 钥匙只开门。旧局的 open / pass 都已处理过，正文和配音始终来自本局选定的结局章。 */
function hasDoorKey(bag) {
  return Array.isArray(bag.found) && bag.found.includes('key');
}
function needsDoor(bag) { return bag && bag.door !== 'open' && bag.door !== 'pass' && hasDoorKey(bag); }
function doorParas(items, bag) {
  if (!needsDoor(bag)) return items;
  return [{ kind: 'choice', blockKey: 'carol', q: '门锁着。', opts: [{ n: 1, t: '用钥匙开门' }], picked: 0, busy: false }];
}

function kit() {
  return {
    playBoot, carolBoot, isXmas, collect, infoFor, finaleModel, noteRun,
    ghostOf, afterChoice, stopCard, toolsModel, needsDoor, hasDoorKey,
    meters, shortName, CAROL_TREES_AUTO_POP,
  };
}

function methods() {
  const api = {
    /** 圣诞主题:接管通关过场(花环 → 卡 → 完成面板)。不是圣诞主题、试玩、探店日 → false,走原来的通关过场。 */
    _xmasFinale(isShopDay) {
      const d = this.data || {};
      if (!d.allDone || isShopDay || d.isPreview || d.isMock || !isXmas(this._look, d.topicId)) return false;
      collect(d.nodes, infoFor(d.topicId, d.topicName, d.nodes));
      const model = finaleModel(this), c = d.carolCtx, mins = Math.round((this._runElapsedSeconds ? this._runElapsedSeconds() : 0) / 60);
      if (c && c.walked >= 100) model.km = (c.walked / 1000).toFixed(1);
      if (mins > 0) model.time = playBoot.mins(mins);
      if (d.carol) {
        model.carol = true;
        model.topicId = String(d.topicId);
        model.cover = d.topicCover || model.plate;
      }
      model.who = d.lead && d.lead.exists ? '你们' : '你';
      model.replay = !!d.carol && !(d.lead && d.lead.exists);
      model.bag = d.carolBag;
      this.setData({ xmasFinale: model }); if (this._chapterShown) this._chapterShown(true, true);
      noteRun({ topicId: String(d.topicId), regId: d.regId ? String(d.regId) : '', chapter: '', done: true });
      return true;
    },
    _xmasNote(line) {
      const d = this.data || {};
      if (d.isPreview || d.isMock || !isXmas(this._look, d.topicId)) return;
      this._xmasStops();
      this._carolTick(line);
      this._xmasBell();
      const chapter = String((d.chapter || {}).name || '');
      if (this._xmasNoted === chapter) return;
      this._xmasNoted = chapter;
      noteRun({ topicId: String(d.topicId), regId: d.regId ? String(d.regId) : '', chapter: chapter.split(' · ')[0], done: false });
    },
    _xmasStops() {
      const d = this.data || {}, info = infoFor(d.topicId, d.topicName, d.nodes), nodes = (d.nodes || []).filter((n) => n && (!info || Number(n.nodeId) !== Number(info.choice)));
      const ghost = d.isPreview ? '' : ghostOf(d.chapterCards), late = ghost ? afterChoice(d.nodes, info) : {};
      const sig = ghost + nodes.map((n) => n.nodeId + (n.done ? '+' : '-') + (n.picUrl ? 'p' : '') + (n.imgUrl || '') + (n.imgCredit || '') + (n.fragmentText ? 'f' : '')).join(',');
      if (this._xmasStopSig === sig) return;
      this._xmasStopSig = sig;
      const nextId = (nodes.find((n) => !n.done) || {}).nodeId, map = {};
      const earned = nodes.filter((n) => n.done && info.badges[String(n.nodeId)]).length;
      nodes.forEach((n, i) => { map[n.nodeId] = Object.assign(stopCard(n, info, i + 1, n.nodeId === nextId, late[String(n.nodeId)] ? ghost : ''), { badgeGot: earned }); });
      collect(d.nodes, info);
      this._xmasLight(nodes);
      this.setData({ xmasStops: map, xmasTools: toolsModel(nodes, info) });
    },
    _carolParas(items) { const d = this.data; return d.carol && (d.chapter || {}).ending && !this._chapterReadCursor ? doorParas(items, d.carolBag) : items; },
    _queueCarol(kind) {
      const d = this.data, leave = d.leavePop || {};
      if (d.carolFilm || leave.leaving || d.showFinish || (d.xmasFinale || {}).show) return true;
      if (kind === 'leave' && (leave.show || leave.closing)) return true;
      if (!d.carolWaiting && !this._carolPicking && !leave.show && !leave.closing && !d.carolNotice && !d.themeBackpackOpen &&
          !(d.chapterGate || {}).show && !(d.kitStart || {}).show && !(d.sheet || {}).show) return false;
      const queue = this._carolWaiting || (this._carolWaiting = []);
      if (queue.indexOf(kind) < 0) queue.push(kind);
      if (!d.carolWaiting) this.setData({ carolWaiting: true });
      return true;
    },
    _xmasLight(nodes) { const d = this.data || {}; if (!d.isPreview && !d.isMock) gate.light(this, String((this._routeState || {}).sessionId || ''), nodes); },
  };
  return Object.assign(api, xmasActs.methods(kit()));
}

const CAROL_TREES_AUTO_POP = true;
module.exports = { doorParas, isCarol: gate.isCarol, ghostOf, afterChoice, infoFor, toolsModel, kit, methods, isXmas, topicInfo, tiles, serial, dateLabel, readCards, saveCard, cardForRun, noteRun, finaleModel, parseTags, stopCard, collect, RESUME_KEY, CARDS_KEY, COL_KEY, PRIZE };
