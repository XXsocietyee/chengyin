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

/* page 故事页；send(url, method, data) → 回应体；put(票) 写给护照。
   还没读到、读不到，先用手上有的那几样，走同一个 words；读到了换成服务器那一行 */
function createWallet({ page, send, put }) {
  const d = page.data, reg = String(d.regId || ''), topic = { id: d.topicId, name: d.topicName || '', imgUrl: d.topicCover || '', productType: d.productType };
  let sure = false, busy = false, seq = 0;
  const walked = () => { try { return Number((wx.getStorageSync('cy_run_progress') || {})[reg]) || 0; } catch (e) { return 0; } };
  const show = (item) => put(words(item, walked()));
  async function read() {
    if (sure || busy) return;
    busy = true; seq += 1; const mine = seq;
    try {
      const r = reg ? await send('/api/registration/info', 'POST', { id: reg }) : await send('/api/play/seat-invitations/mine', 'GET', {});
      if (mine !== seq || !r || Number(r.code) !== 200 || !r.data) return;
      if (reg) { if (String(r.data.id) === reg) { sure = r.data.topicCompleted === true; show(r.data); } return; }
      const s = (Array.isArray(r.data) ? r.data : []).find((q) => q && Number(q.ownerType) !== 2 && String(q.ownerId) === String(topic.id));
      if (s) { sure = true; show({ ownerType: 1, seat: true, usableUntil: s.usableUntil || '', cmsTopic: { name: s.topicName, imgUrl: s.topicCover } }); }
    } catch (e) { /* 断网：就用手上有的 */ } finally { busy = false; }
  }
  return {
    // 掷完了：先摆手上有的，再去问。演护照以前没问到「已通关」就再问一次
    ready() { if (!seq) show({ ownerType: 1, cmsTopic: topic, topicCompleted: true }); read(); },
    free() { seq = -1; sure = true; },
  };
}

// 票夹就在下面：退回去，它自己停在原来那张上。不在就开一张，带着报名号，落在这条路线的票上
function back({ topicId, regId }) {
  const pages = getCurrentPages(), i = pages.map((p) => p.route).lastIndexOf(HOME);
  return new Promise((ok, no) => {
    const o = { success: ok, fail: no };
    if (i >= 0 && i < pages.length - 1) { wx.navigateBack({ delta: pages.length - 1 - i, ...o }); return; }
    const q = [topicId && `topicId=${topicId}`, regId && `regId=${regId}`].filter(Boolean).join('&'), url = `/${HOME}${q ? `?${q}` : ''}`;
    if ((pages[pages.length - 1] || {}).route === 'pages/play/index') wx.redirectTo({ url, ...o }); else wx.reLaunch({ url, ...o });
  });
}

module.exports = { words, createWallet, back };
