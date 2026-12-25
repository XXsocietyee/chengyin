'use strict';
// 演完护照回票夹：那张票上写什么、按钮写什么，和怎么回去。
// 字照票夹页 subpackageMember/signup/index.js 的 rebuildTicketList、walletCard 算：同样的一行报名，同样的字（tests/unit/playrun-wallet.test.js 拿真的那一份对）。
// 那一页跨分包引不到，它改了这里要跟。圣诞颂歌不走掷骰，它那几句没搬。
const { passDaysLeft } = require('../../../utils/ticket-expiry.js');
const { exploreProgressOf } = require('../../../utils/order-status.js');

const HOME = 'subpackageMember/signup/index', DONE = 'CLEARED';
const paid = (r) => Number(r.payoutStatus) === 1 || Number(r.payoutStatus) === 4;
const refunding = (item) => { const r = item.refundApplication; if (item.manualRefundCaseStatus) return true; if (!r || paid(r) || (r.status !== undefined && r.status !== null && r.status !== '' && Number(r.status) === 2)) return false; return !(r.refundAmount !== undefined && r.refundAmount !== null && !(Number(r.refundAmount) > 0)); };
const starts = (v) => { const m = String(v || '').match(/^\d{4}-(\d{2})-(\d{2})/); return m ? `${Number(m[1])}月${Number(m[2])}日开始` : '即将开始'; };
function session(a) {
  const m = String((a && a.startDate) || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/); if (!m) return '';
  const place = String((a && (a.addressName || a.address)) || '').trim(); return `${Number(m[2])}月${Number(m[3])}日 ${m[4]}:${m[5]}${place ? ` · ${place}` : ''}`;
}
// 一行报名 → { title, sub, tag, go, image }。walked 是本机记着走过几站（票夹没通关时写「进行中」用）
function words(item, walked) {
  const act = Number(item.ownerType) === 2, t = (act ? item.cmsActivity : item.cmsTopic) || {}, free = !act && Number(t.productType) === 2;
  const type = item.seat ? '同伴席位' : act ? '场次' : free ? '自由探索' : '城市定向';
  const until = item.usableUntil !== undefined ? item.usableUntil || '' : act ? t.endTime || t.endDate || '' : item.expiresAt || t.endDate || '', days = passDaysLeft(until);
  const later = item.usableState === 'UPCOMING', back = refunding(item), won = item.topicCompleted === true, party = item.party && Number(item.party.childCount) > 0 ? ` · ${item.party.adultCount} 大 ${item.party.childCount} 小同享` : '';
  const head = later ? type : (act && session(item.cmsActivity)) || (days === null ? type : `${type}${days === 0 ? ' · 今天过期' : ` · 剩 ${days} 天`}`);
  const gone = act && exploreProgressOf(item), part = gone ? ` · 已核销 ${gone.redeemed}/${gone.required} 家` : '';
  const tag = later ? starts(item.usableFrom) : back ? '退款中' : item.clearState === DONE ? '已通关' : item.clearState === 'NOT_CLEARED' ? '未通关' : !item.clearState && won ? '已通关' : '';
  const going = !later && !back && !act && !won && item.clearState !== DONE && walked;
  return { title: t.name || '—', sub: head + part + party, tag: going ? `进行中 · 已走 ${going} 站` : tag, go: won ? '查看记录' : going ? '继续游戏' : '开始游戏', image: t.imgUrl || '' };
}

// 交给票夹的那一行：只挑它排版要的，手机号、入场码、介绍都不带
const some = (o, keys) => (o ? keys.reduce((a, k) => { if (o[k] !== undefined) a[k] = o[k]; return a; }, {}) : o);
const ROW = ['id', 'ownerType', 'ownerId', 'registrationStatus', 'paymentStatus', 'usableState', 'usableFrom', 'usableUntil', 'expiresAt', 'clearState', 'topicCompleted', 'manualRefundCaseStatus', 'serverNow'];
const pick = (r) => ({ ...some(r, ROW), party: some(r.party, ['adultCount', 'childCount']), refundApplication: some(r.refundApplication, ['status', 'payoutStatus', 'refundAmount']), exploreProgress: some(r.exploreProgress, ['redeemed', 'required']),
  cmsTopic: some(r.cmsTopic, ['id', 'name', 'imgUrl', 'subtitle', 'productType', 'endDate', 'diceOn', 'lookJson']), cmsActivity: some(r.cmsActivity, ['id', 'name', 'imgUrl', 'startDate', 'endDate', 'endTime', 'addressName', 'address', 'topicId', 'templateId']) });

/* page 故事页；send(url, method, data) → 回应体；put(票) 写给护照。
   还没读到、读不到，先用手上有的那几样，走同一个 words；读到了换成服务器那一行 */
function createWallet({ page, send, put }) {
  const d = page.data, reg = String(d.regId || ''), topic = { id: d.topicId, name: d.topicName || '', imgUrl: d.topicCover || '', productType: d.productType };
  let sure = false, busy = false, seq = 0, last = null, seat = null, own = false, asked = '';
  const walked = () => { try { return Number((wx.getStorageSync('cy_run_progress') || {})[reg]) || 0; } catch (e) { return 0; } };
  // 封面先取到手机里：护照上那张票、落回去的票第一格就有图（signup/index.js 的 picOf 读同一份）
  const pic = (url) => {
    const g = (typeof getApp === 'function' && getApp() || {}).globalData || {};
    if (url && url !== asked && typeof wx.getImageInfo === 'function') { asked = url; wx.getImageInfo({ src: url, success: (r) => { if (!r || !r.path) return; g.ticketPic = { url, path: r.path }; if (seq >= 0 && last) show(last); }, fail() { asked = ''; } }); }
    return g.ticketPic && g.ticketPic.url === url ? g.ticketPic.path : url;
  };
  // 走到这里就是走完了：服务器还没记上也按走完的写，回票夹不变回去
  const show = (item) => { last = { ...item, topicCompleted: true, ...(item.clearState === 'NONE' ? null : { clearState: DONE }) }; const w = words(last, walked()); put({ ...w, image: pic(w.image) }); };
  const sit = (s) => { seat = some(s, ['invitationId', 'ownerId', 'ownerType', 'topicId', 'topicName', 'topicCover', 'usableUntil']); show({ ownerType: 1, seat: true, usableUntil: s.usableUntil || '', cmsTopic: { name: s.topicName, imgUrl: s.topicCover } }); };
  async function read() {
    if (sure || busy) return;
    busy = true; seq += 1; const mine = seq;
    try {
      // 没带报名号进来的：同一条线路有自己的票就是它，没有才是同伴席位
      const [r, l] = reg ? [await send('/api/registration/info', 'POST', { id: reg })] : await Promise.all([send('/api/play/seat-invitations/mine', 'GET', {}), Promise.resolve(send('/api/registration/list', 'POST', { owner_type: 1, pageNum: 1, pageSize: 20 })).catch(() => null)]);
      const ticket = !reg && mine === seq && l && Number(l.code) === 200 && ((l.data || {}).rows || []).find((q) => q && String(q.ownerId) === String(topic.id) && Number(q.registrationStatus) === 2 && Number(q.paymentStatus) === 2);
      if (ticket) { sure = own = true; show(ticket); return; }
      if (mine !== seq || !r || Number(r.code) !== 200 || !r.data) return;
      if (reg) { if (String(r.data.id) === reg) { sure = r.data.topicCompleted === true; show(r.data); } return; }
      const s = (Array.isArray(r.data) ? r.data : []).find((q) => q && Number(q.ownerType) !== 2 && String(q.ownerId) === String(topic.id));
      if (s) { sure = true; sit(s); }
    } catch (e) { /* 断网：就用手上有的 */ } finally { busy = false; }
  }
  return {
    // 掷完了：先摆手上有的，再去问。演护照以前没问到「已通关」就再问一次
    ready() {
      if (!seq) {
        const e = ((typeof getApp === 'function' && getApp() || {}).globalData || {}).enterTicket;   // 从票夹进来的：那张票就在手上，封面、字都有
        if (e && e.key === '_topic' && e.row && (reg ? String(e.row.id) === reg : String(e.topicId) === String(topic.id))) { if (!reg) own = true; show(e.row); } else if (e && e.key === '_seat' && e.row && !reg && String(e.topicId) === String(topic.id)) { sure = true; sit(e.row); } else show({ ownerType: 1, cmsTopic: topic });
      }
      read();
    },
    // 护照上现在这张票，交给票夹先摆着：{ key 票夹那三条里的哪一条, row, owner, at }。没问到是哪一种（invitationId '0'）的，type 是护照上印的那几个字，票夹照着写
    hand(owner) {
      if (!last || !owner) return null;
      const at = Date.now(), o = { ownerType: 1, ownerId: topic.id };
      if (!reg && !own) return { key: '_seat', row: { topicCompleted: true, clearState: DONE, ...(seat || { ...o, invitationId: '0', topicName: topic.name, topicCover: topic.imgUrl, type: Number(topic.productType) === 2 ? '自由探索' : '城市定向' }) }, owner: String(owner), at };
      return { key: Number(last.ownerType) === 2 ? '_activity' : '_topic', row: pick({ id: reg, ...o, registrationStatus: 2, paymentStatus: 2, ...last }), owner: String(owner), at };
    },
    free() { seq = -1; sure = true; },
  };
}

// 票夹就在下面：退回去，它自己停在原来那张上。不在就开一张，带着报名号，落在这条路线的票上
// hand 是交过去的那张票：放在内存里，票夹拿走就没了；在下面的那一页先让它摆好再退
function back({ topicId, regId }, hand) {
  const g = (typeof getApp === 'function' && getApp() || {}).globalData || {}; g.walletHand = hand || null;
  const pages = getCurrentPages(), i = pages.map((p) => p.route).lastIndexOf(HOME);
  return new Promise((ok, no) => {
    const o = { success: ok, fail: (e) => { g.walletHand = null; no(e); } };
    if (i >= 0 && i < pages.length - 1) { if (hand && pages[i].takeHand) pages[i].takeHand(); wx.navigateBack({ delta: pages.length - 1 - i, ...o }); return; }
    const q = [topicId && `topicId=${topicId}`, regId && `regId=${regId}`].filter(Boolean).join('&'), url = `/${HOME}${q ? `?${q}` : ''}`;
    if ((pages[pages.length - 1] || {}).route === 'pages/play/index') wx.redirectTo({ url, ...o }); else wx.reLaunch({ url, ...o });
  });
}

module.exports = { words, createWallet, back };
