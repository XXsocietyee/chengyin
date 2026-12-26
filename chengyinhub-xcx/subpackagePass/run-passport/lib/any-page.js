'use strict';
/* 护照打开以后，故事页（pages/play）那一侧的事：读、摆上去、合上以后去哪。放在这个分包里，故事页只留开关（pages/play/utils/any-pass.js）。
   page 是故事页，job 是这一次打开 {kind: 'first' | 'seen' | 'open', key, live()}。 */
const { tripOf, passLook, createWallet, back } = require('./any.js');
const routeCard = require('./card.js');
const sticker = require('../sticker.js');
const { current } = require('../../../utils/pet-choice.js');
const { toTimestamp } = require('../../../utils/datetime.js');
const toast = require('../../../utils/toast.js');
const { haptic } = require('../../../utils/motion.js');
const { releaseNativeBackGuards } = require('../../../utils/native-back-guard.js');

const READ_WAIT = 2500;            // 战报、背包、结局最多等这么久，没到就不带它
const MOUNT_WAIT = 8000;           // 护照这么久还没挂上，算打不开
const AGAIN = [1000, 2000, 4000];  // 票夹的分包没取到，隔这么久自己再取
// 宿主完成回执可能只带 completionMode，和故事页 skippedOnly 一致。
const included = (n) => n && !n.skipped && !/^SKIPPED$/i.test(n.completionMode);
const HEAVY = { stamp: 'heavy', slam: 'medium', snap: 'medium', take: 'medium' };
const soon = (p) => Promise.race([Promise.resolve(p).catch(() => null), new Promise((f) => setTimeout(() => f(null), READ_WAIT))]);

/** 这一局走了几秒：战报的两头相减，和完成面板同一个数（finish-result.js 的 reportTiming）。缺一头、超过一周的不算 */
function tookOf(report) {
  const r = report || {}, s = Math.round((toTimestamp(r.completedAt || r.endedAt) - toTimestamp(r.startedAt)) / 1000);
  return s > 0 && s <= 7 * 86400 ? s : 0;
}

/** 结局那句和结局徽章。刚走完的讲结局时读过了；从票夹直接进来的读一次 */
function endingOf(page) {
  if (page._lifeEndingMeta) return { ...page._lifeEndingMeta, badge: page._endingBadge };
  return soon(page._diceEndAsk().then((r) => { page._diceEndSoon = null; return r && Number(r.code) === 200 ? r.data : null; }));
}

/** 读齐了回一个 show()：摆上去。背包已经在手上的不再读 */
async function read(page, job, { req, book }) {
  const half = job.kind === 'open';
  if (!half) sticker.early(current());
  const [report, , end] = await Promise.all([soon(page.loadFinishResult({})), (page.data.themeBag || {}).sessionId ? null : soon(page.refreshThemeBackpack()), half ? null : endingOf(page)]);
  return () => {
    const elapsed = tookOf(report), { summary, title, badge } = end || {}, { book: more, rewards } = report || {};
    if (!half && elapsed) { page._reportElapsed = elapsed; page._reportElapsedKey = job.key; } // 用时先认战报的
    if (end) page._endingBadge = badge || null;
    const data = half ? { ...page.data, nodes: (page.data.nodes || []).filter(included) } : page.data;
    const trip = tripOf(data, { half, report, id: (page._routeState || {}).sessionId, ending: summary || title || '', sum: book.sumOf(page, null, more), got: book.gotOf(page, (rewards || {}).nodes, more) }); // 和掷骰那本同一份算法
    if (!trip) { if (half) page._passClose(); else page._passOld(); return; }
    show(page, job, trip, req);
  };
}

function show(page, job, trip, req) {
  const half = job.kind === 'open', seen = job.kind !== 'first', on = () => job.live() && (page.data.pass || {}).on;
  const data = { trips: [trip], seen, column: true, pet: current(), road: { ok: half } };
  if (seen) data.actions = half ? [] : [{ type: 'share', text: '分享' }, { type: 'route', text: '回到路线' }];
  job.free = () => { clearTimeout(job.mount); clearTimeout(job.retry); clearTimeout(job.cardRetry); if (job.wallet) job.wallet.free(); };
  if (!half) {
    job.wallet = createWallet({ page, send: (url, method, q) => req(url, method, q, undefined, true), put: (ticket) => { data.ticket = ticket; if (on()) page.setData({ 'pass.data.ticket': ticket }); } });
    job.wallet.ready();
    road(page, job, 0);
    page._finishShownKey = job.key;
  }
  const look = passLook(page._look);
  const progress = () => JSON.stringify((page.data.nodes || []).filter((n) => included(n) && n.done)
    .map((n) => [n.nodeId, n.doneAt, n.lat, n.lng, n.name]));
  const before = half && progress();
  const currentTrip = () => {
    if (!on()) return false;
    if (!half) return true;
    if (page.data.allDone || page.data.topicCompleted) return false;
    const sessionId = (page._routeState || {}).sessionId, now = page.data.pass.data.trips[0];
    return /^[1-9]\d*$/.test(trip.id) && (typeof sessionId === 'string' || Number.isSafeInteger(sessionId)) &&
      String(sessionId) === trip.id && (!page.data.routeSessionId || String(page.data.routeSessionId) === trip.id) &&
      now && now.open && now.id === trip.id && now.done === trip.done && trip.done > 0 && progress() === before;
  };
  page.setData({ pass: { on: true, data, ...look } }, () => {
    if (!on()) return;
    job.mount = setTimeout(() => { if (!job.live()) return; const c = page.selectComponent('#passBook'); if (c && c.marks) page._passMiss = 0; else page._passFail(); }, MOUNT_WAIT);
    if (!half) page._fbRunFinish();
    // 保留页面上的投影和局次。中途只认这次打开时已经走过的站。
    const draw = async (again) => {
      if (!currentTrip()) return;
      let url;
      try {
        url = await routeCard.cardOf(page, look);
        // 旧版画法可能连未到站也画了；有站位记录时核对实际站数。
        const spots = half && url && routeCard.mark && routeCard.mark({}, url).spots;
        if (spots && spots.length !== trip.done) url = '';
      } catch (e) { url = ''; }
      if (!currentTrip()) return;
      if (typeof url !== 'string' || !url.trim()) {
        if (half && !again) job.cardRetry = setTimeout(() => draw(true), AGAIN[0]);
        return;
      }
      const card = { url, title: trip.route };
      if (half) card.routeCardScope = { doneOnly: true, sessionId: trip.id, done: trip.done };
      page.setData({ 'pass.data.trips': [{ ...trip, card }] });
    };
    draw(false);
  });
}

/** 回票夹要的分包先下着，没下完护照停在合好的封面上 */
function road(page, job, n) {
  const tell = (r) => { job.road = r; if (job.live()) page.setData({ 'pass.data.road': r }); };
  require.async('../../../subpackageMember/utils/pay-fail-text.js').then(() => tell({ ok: true }), () => {
    if (!job.live()) return;
    if (n < AGAIN.length) job.retry = setTimeout(() => road(page, job, n + 1), AGAIN[n]); else tell({ ok: false, again: true });
  });
}

/** 合上了：走到一半的回故事；走完的把票交给票夹，换页，护照盖到页面真的换走 */
function done(page, job) {
  if (job.home) return;
  if (job.kind === 'open') { page._passClose(); return; }
  job.home = true;
  page._passNew = false;
  page._markFinSeen();
  releaseNativeBackGuards(() => back(page.data, job.wallet.hand(page._boundPlayOwner())).catch(() => { job.home = false; if (job.live()) page.setData({ 'pass.data.road': { ok: true, again: true } }); }));
}

function act(page, job, { type, path }) {
  if (type === 'back' || type === 'close') done(page, job); // 书自己合好了才说；close 是走到一半的那本
  else if (type === 'route') route(page);
  else if (type === 'save') { if (path) page._saveToAlbum(path, () => !page._playDisposed); } else if (type === 'share') { if (wx.showShareImageMenu) wx.showShareImageMenu({ path, fail: () => {} }); else wx.previewImage({ urls: [path] }); } else if (type === 'share-failed') toast('没画好，再试一次');
  else if (type === 'wallet-again') { const ok = !!(job.road || {}).ok; page.setData({ 'pass.data.road': { ok } }); if (ok) done(page, job); else road(page, job, 0); }
}

/** 手机自己的返回：看过的、走到一半的和左上角那颗一样，合上再走；正演着的收起来，回故事最后 */
function backKey(page, job) {
  const book = page.selectComponent('#passBook');
  if (job.home) return;
  if (job.kind === 'first') { leave(page); return; }
  if (book && book.data.leaving) return;
  if (book && book.onAct) book.onAct({ currentTarget: { dataset: { type: 'back' } } }); else done(page, job);
}

/** 「回到路线」：打开原来那块完成面板，关掉回到护照。自由探索的地点就在底下，收起来就是，面板从卡包上那条横幅开 */
function route(page) {
  page._markFinSeen();
  if (Number(page.data.mode) === 2) { page._passSkip = page._finishKey(); leave(page); return; }
  panel(page);
  page._passBack = page._finishKey();
  page._passOld();
}
/* 面板开着的时候，故事页有三问要另答：结局看过了、末章收尾不用再读、关掉以后回护照。只对这一局作数，换了一局照原来的 */
function panel(page) {
  if (page._passAsked) return;
  page._passAsked = true;
  const mine = () => !!page._passBack && page._passBack === page._finishKey(), or = (name, say) => { const was = page[name]; page[name] = function (...a) { return mine() ? say() : was.apply(this, a); }; };
  or('_finSeen', () => true);
  or('_holdFinishForTrail', () => false);
  or('_reviewAfterFinish', () => { page._passBack = page._passSkip = ''; page._passOpen('seen'); return true; });
}

/** 收起来，留在这条路线：城市路线回故事里回看，自由探索就在底下 */
function leave(page) {
  page._passNew = false;
  page._markFinSeen();
  page._passClose();
  if (Number(page.data.mode) !== 2) page.closeFinish();
}

const feel = (page, job, { name }) => haptic({ type: HEAVY[name] || 'light', reducedMotion: page.data.reducedMotion });

module.exports = { read, done, act, back: backKey, feel };
