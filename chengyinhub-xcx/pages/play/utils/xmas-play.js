// 圣诞寻树在玩家页上的专属收尾(原型 xmasgame.js xmBaubles → xmCard → xmDone,2026-12-06 终审版):
// 故事最后一行 → 圣诞球花环(今晚走过的树)→ 一张圣诞卡(唯一的纪念:编号、领取码、拿到的徽章;保存到相册 / 发给朋友 / 收好了)
// → 安静的完成面板(我的圣诞卡 · 本机存着,可以重开)。无声音(只震动),无分数,无第二张卡。
//
// 只有一个挂钩:index.js 的 _openFinale 第一句问 _xmasFinale(这里的 methods 混进 Page);另有一个续玩记录挂在
// _saveReadingPos(把「上次走到哪一节」记给城市列表的「继续」用,位置本身仍由 story-resume 存)。
// 认主题:look.palette === 'XMAS'(looks 线接通后);接通前用 31 个主题 id 兜底(xmas-topics.js,生成物)。
const TOPICS = require('./xmas-topics.js');

const RESUME_KEY = 'cy_xmas_last_run';
const CARDS_KEY = 'cy_xmas_cards_v1';
const MAX_CARDS = 40;
/* 领取码对应的实物奖品:业主还没定(原型写的是「圣诞限定明信片一套 · 活动合作门店 · 12 月 31 日前」)。
   定之前不写奖品,卡上只留编号与领取码,避免承诺一个不存在的礼物。 */
const PRIZE = null;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function topicInfo(topicId) { return TOPICS.byId[String(topicId)] || null; }
// parity-20261207 业主「全部按配置走」:只认外观(look.palette = XMAS,圣诞寻树 31 条路线的 look 由 SQL 写入),不再按主题 id 兜底
function isXmas(look) { return !!(look && !look.legacy && String(look.palette || '').toUpperCase() === 'XMAS'); }
const shortName = (name) => String(name || '').split(' · ')[0];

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

function store(s) { return s || (typeof wx !== 'undefined' ? wx : null); }
function readCards(s) {
  try { const a = store(s).getStorageSync(CARDS_KEY); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
/** 同一局(runKey)只存一张;最新的在最前;最多 40 张。 */
function saveCard(rec, s) {
  if (!rec || !rec.no) return readCards(s);
  const list = [rec].concat(readCards(s).filter((c) => c && c.no !== rec.no && (!rec.runKey || c.runKey !== rec.runKey))).slice(0, MAX_CARDS);
  try { store(s).setStorageSync(CARDS_KEY, list); } catch (e) { /* 存不上就只在这一次看得到 */ }
  return list;
}
/** 这一局已经发过卡:沿用同一编号与领取码(重进完成页不换号)。 */
function cardForRun(runKey, s) { return runKey ? readCards(s).find((c) => c && c.runKey === runKey) || null : null; }

/** 城市列表「继续」用:哪一个主题、哪张票、走到哪一节、走完没有。 */
function noteRun(fields, s) {
  if (!fields || !fields.topicId) return;
  try { store(s).setStorageSync(RESUME_KEY, Object.assign({ t: Date.now() }, fields)); } catch (e) { /* 记不下就不显示「继续」 */ }
}

/** 完成层要的全部数据(页面只 setData 这一份)。 */
function finaleModel(page, now) {
  const d = page.data || {}, info = topicInfo(d.topicId);
  const runKey = String(d.topicId || '') + ':' + String((page._routeState || {}).sessionId || d.regId || '');
  const old = cardForRun(runKey);
  const sn = old ? { no: old.no, code: old.code } : serial();
  const ts = tiles(d.nodes, info);
  const ending = String((page._lifeEndingMeta || {}).title || '');
  return {
    show: true, runKey, no: sn.no, code: sn.code, date: old ? old.date : dateLabel(now),
    city: info ? info.cityName : '', cityId: info ? info.city : '', route: info ? info.routeName : String(d.topicName || ''),
    ending, endingShort: ending.replace(/^结局[一二]\s*·\s*/, ''), plate: TOPICS.card, prize: PRIZE,
    tiles: ts, walked: ts.length, shot: ts.filter((t) => t.own).length, earned: ts.filter((t) => t.earned).map((t) => t.badge),
  };
}

function methods() {
  const api = {
    /** 圣诞主题:接管通关过场(花环 → 卡 → 完成面板)。不是圣诞主题、试玩、探店日 → false,走原来的通关过场。 */
    _xmasFinale(isShopDay) {
      const d = this.data || {};
      if (!d.allDone || isShopDay || d.isPreview || d.isMock || !isXmas(this._look, d.topicId)) return false;
      const model = finaleModel(this);
      this.setData({ xmasFinale: model });
      noteRun({ topicId: String(d.topicId), regId: d.regId ? String(d.regId) : '', chapter: '', done: true });
      return true;
    },
    /** 读到哪一节:给城市列表的「继续」(节流:同一节只记一次)。 */
    _xmasNote() {
      const d = this.data || {};
      if (d.isPreview || d.isMock || !isXmas(this._look, d.topicId)) return;
      const chapter = String((d.chapter || {}).name || '');
      if (this._xmasNoted === chapter) return;
      this._xmasNoted = chapter;
      noteRun({ topicId: String(d.topicId), regId: d.regId ? String(d.regId) : '', chapter: chapter.split(' · ')[0], done: false });
    },
    closeXmasFinale() { this.setData({ 'xmasFinale.show': false }); },
  };
  return api;
}

module.exports = { methods, isXmas, topicInfo, tiles, serial, dateLabel, readCards, saveCard, cardForRun, noteRun, finaleModel, RESUME_KEY, CARDS_KEY, PRIZE };
