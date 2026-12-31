/* 主题详情页动效与新增块的数据整形(2026-10-22 业主口述落地,见 docs/design/动效界面落地_20261022)。
   全部是纯函数:只读后端已下发的字段,缺字段就返回空,由 wxml 整块不出,不编造任何数据。 */

const { toTimestamp, chinaDayStart, chinaDayEnd, chinaParts } = require('../../../utils/datetime.js');
const money = require('../../../utils/money-format.js');
const { storyCover } = require('./chapter-cards.js');

function text(value) {
  if (value === null || value === undefined) return '';
  const out = String(value).trim();
  return out === 'null' ? '' : out;
}

function csv(value) {
  return text(value).split(/[,;]/).map((s) => s.trim()).filter(Boolean);
}

// L06-028:图片列表一律走 station-image 的解析(认 JSON 数组串、滤掉 media-asset: 引用);csv 只剩头像串这类纯文本
const stationImage = require('./station-image.js');
function imageList(value) {
  return stationImage.parseImageList(value).filter(stationImage.isDisplayable);
}

/* 封面轮换图:多图 imgArr 优先,没有就用单张封面;最多 9 张 */
function buildCoverImages(info) {
  const list = imageList(info && info.imgArr);
  if (list.length) return list.slice(0, 9);
  const one = text(info && info.imgUrl);
  return one ? [one] : [];
}

/* 发布者:内容主体公开名优先(俱乐部/个人/平台,后端已脱敏),没有再退到承接俱乐部名。
   头像只有「个人发布」时用发布人头像;俱乐部没有 logo 字段,交给 cy-avatar 用名字首字。 */
function buildPublisher(info) {
  const d = info || {};
  const name = text(d.contentPublisherName) || text(d.clubName);
  if (!name) return { name: '', avatar: '' };
  const member = d.umsMember && typeof d.umsMember === 'object' ? d.umsMember : null;
  const avatar = text(d.contentPublisherType) === 'MEMBER' && member ? text(member.avatar) : '';
  return { name, avatar };
}

function topicSaleClosed(info, now) {
  const d = info || {};
  const deadline = toDate(d.saleEndAt) || toDate(d.endDate);
  if (!deadline) return false;
  const at = toDate(now) || new Date();
  return at.getTime() >= deadline.getTime();
}

/* 顶部那颗主按钮与底栏同口径:已购写「开始」(进票夹);未开售/打烊不放(底栏讲原因);自玩卖通行证;其余报名。 */
function buildHeroCta(info, opts) {
  const d = info || {};
  const o = opts || {};
  if (Number(o.isJoin) === 1) return { kind: 'joined', text: '开始' };
  const lc = Number(d.lifecycle);
  if (lc === 1 || lc === 2 || lc === 7) return { kind: 'locked', text: lc === 7 ? '立项待审 · 未开售' : (lc === 1 ? '招募中 · 未开售' : '定价中 · 未开售') };
  if (o.merchantClosed) return { kind: '', text: '' };
  // x-fix2 P-1:与后端 assertFreeTopicOpen 同口径(saleEndAt,缺省取 endDate),截止后只讲状态、不给买入口
  if (topicSaleClosed(d, o.now)) return { kind: 'closed', text: '已截止' };
  // j2 F-06:从俱乐部场次卡进来的人是来报这一场的,有可报名场次就先给场次,不推自玩通行证
  if (o.preferSession && Array.isArray(d.activityList) && d.activityList.length) return { kind: 'signup', text: '立即报名' };
  if (o.passEntitled === true) return { kind: 'selfplay', text: '开始' };   // 通行证已覆盖:点进结算层 ¥0 开始,不写价格
  // review-1221 P2-2:¥0 不写「立即购买」(价格缺省不算免费)
  if (Number(d.selfPlay) === 1) return { kind: 'selfplay', text: d.selfPlayPrice !== '' && d.selfPlayPrice != null && +d.selfPlayPrice === 0 ? '免费领取' : (o.priceText ? o.priceText + ' ' : '') + '立即购买' };
  return { kind: 'signup', text: '立即报名' };
}

const FALLBACK_STORY_COVER = '/images/route_city_cover.png';

/* 章节候选图,优先级:章节自己的图(imgArr/img_arr/cover/blocks) → 本章各站照片 → 站点玩法图。主题封面不在此列(由调用方最后兜底)。 */
function chapterImages(chapter, cover) {
  const out = [];
  const add = (u) => {
    const s = text(u);
    if (s && stationImage.isDisplayable(s) && s !== cover && out.indexOf(s) < 0) out.push(s);
  };
  imageList(chapter && (chapter.imgArr != null ? chapter.imgArr : chapter.img_arr)).forEach(add);
  imageList(chapter && chapter.cover).forEach(add);
  const blocks = (chapter && chapter.blocks) || [];
  (Array.isArray(blocks) ? blocks : []).forEach((b) => {
    if (b && b.type === 'image' && b.url) add(b.url);
  });
  if (chapter) add(storyCover(chapter));
  const nodes = (chapter && chapter.nodes) || [];
  nodes.forEach((n) => {
    add(n && n.photo);
    imageList(n && n.imgUrl).forEach(add);
    const shop = (n && n.registrationMerchantList) || [];
    if (shop[0]) imageList(shop[0].picUrl).forEach(add);
  });
  nodes.forEach((n) => add(n && n.cmsMemberTemplate && n.cmsMemberTemplate.imgUrl));
  return out;
}

/* 每章一张图:优先用没被前面章节用过的本章图 → 主题画廊未用图 → 本章首图 → 主题封面 → 兜底封面(绝不返空灰卡) */
function pickChapterImages(chapters, cover, topicImgArr, resolveImg) {
  const used = {};
  const c = stationImage.firstImage(cover);
  const gallery = imageList(topicImgArr).filter((u) => u && u !== c);
  const resolve = typeof resolveImg === 'function' ? (u) => (u ? (resolveImg(u) || u) : '') : (u) => u;
  return (chapters || []).map((ch) => {
    const list = chapterImages(ch, c);
    const raw = list.filter((u) => !used[u])[0]
      || gallery.filter((u) => !used[u])[0]
      || list[0]
      || gallery[0]
      || c
      || FALLBACK_STORY_COVER;
    if (raw) used[raw] = true;
    return resolve(raw) || FALLBACK_STORY_COVER;
  });
}

/* 章节导读:取章节简介,没有就取第一段文本块的开头;只给导读,整章剧情留给游玩 */
/* 题面/观察位置/密码表属于游玩内容,导读里一律不出(解锁与未解锁同口径):遇到标记就在标记前截断 */
const PUZZLE_MARK = /【\s*(题目|观察位置|谜题|提示|线索|密码表?|密文|答案)[^】]*】|(?:^|\s)(?:题目|观察位置)[:：]|密码表|对照表|[A-Z]\s*=\s*\d/;
function stripPuzzle(src) {
  const m = PUZZLE_MARK.exec(src);
  return m ? src.slice(0, m.index).trim() : src;
}

function chapterGuide(chapter) {
  const MAX = 60;
  let src = stripPuzzle(text(chapter && chapter.description));
  if (!src) {
    const blocks = (chapter && chapter.blocks) || [];
    for (const b of Array.isArray(blocks) ? blocks : []) {
      const t = b && b.type === 'text' ? stripPuzzle(text(b.content)) : '';
      if (t) { src = t; break; }
    }
  }
  src = src.replace(/\s+/g, ' ');
  if (src.length <= MAX) return src;
  const head = src.slice(0, MAX);
  const cut = Math.max(head.lastIndexOf('。'), head.lastIndexOf('！'), head.lastIndexOf('？'), head.lastIndexOf('.'));
  return cut >= 12 ? head.slice(0, cut + 1) : head.replace(/[，,、；;\s]+$/, '') + '…';
}

/* 路线进度兜底:总数与站点标签按整条路线(含未解锁预告章)算,完成数只来自真实进度 */
function progressFallback(info) {
  const d = info || {};
  let n = 0;
  (d.chaptersList || []).forEach((c) => { n += ((c && c.nodes) || []).length; });
  const total = Math.max(n, Number(d.locationCount) || 0);
  const labels = Array.from({ length: total }, (_, i) => (Number(d.productType) === 2 ? '第 ' + (i + 1) + ' 家' : '第' + (i + 1) + '站'));
  return { total, done: 0, labels };
}

const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
/* 章名自带位置语义(结局/终章/尾声/序章)或「第X章」时,不再加序号前缀 */
const SELF_ORDINAL = /^(第\s*[0-9一二三四五六七八九十百零两]+\s*章|结局|终章|序章|尾声)/;
function chapterLabel(i, n, name) {
  if (name !== undefined && SELF_ORDINAL.test(text(name))) return '';
  if (i === n - 1 && n > 2) return '终章';
  return '第' + (CN[i] || String(i + 1)) + '章';
}

/* 章节标题:内容里名字已自带「第X章」「终章」「结局」序号时不再加前缀,避免「第一章 · 第一章 …」「第四章 · 结局 · …」 */
function chapterHeading(i, n, name) {
  const t = text(name);
  if (!t) return chapterLabel(i, n);
  if (SELF_ORDINAL.test(t)) return t;
  return chapterLabel(i, n) + ' · ' + t;
}

/* 剧情卡:每章一张(隐藏结局章防剧透)。自由探索没有章节顺序,用商家当「护照页」。 */
function buildStoryCards(info, merchantCards, resolveImg) {
  const d = info || {};
  const resolve = typeof resolveImg === 'function' ? (u) => (u ? (resolveImg(u) || u) : '') : (u) => u;
  const coverFallback = resolve(stationImage.firstImage(d.imgUrl) || imageList(d.imgArr)[0] || '') || FALLBACK_STORY_COVER;
  if (Number(d.productType) === 2) {
    return (merchantCards || []).slice(0, 7).map((m, i) => ({
      img: resolve(stationImage.firstImage(m && m.img)) || coverFallback,
      label: '第' + (i + 1) + '页', title: m.name, excerpt: m.desc, meta: m.place,
    }));
  }
  const chapters = (d.chaptersList || []).filter((c) => c && !c.isEnding && !isEndingChapter(c));
  const imgs = pickChapterImages(chapters, d.imgUrl, d.imgArr, resolveImg);
  return chapters.map((c, i) => ({
    img: imgs[i] || coverFallback,
    label: chapterLabel(i, chapters.length, c && c.name),
    title: text(c && c.name),
    excerpt: chapterGuide(c),
    locked: !!(c && c.locked === true),
    meta: [text(c && c.metaTime), text(c && c.metaPlace)].filter(Boolean).join(' · '),
  })).filter((c) => c.title);
}

/* 章数口径(结局不算章)在 pages/topic/utils/chapter-count.js,详情页和结账页共用。 */
const { isEndingChapter, chapterCountText } = require('./chapter-count.js');

function storyMeta(info) {
  const d = info || {};
  const parts = [];
  // chaptersList 只含未购前可预览的章(防剧透),总章数看 totalChapterCount(实走 A2:两章的主题写成「1 章」)
  if (Number(d.productType) === 2) {
    const shops = Number(d.registrationMerchantCount) || 0;
    if (shops > 0) parts.push(shops + ' 家商家');
    parts.push('任意顺序');
  } else if (chapterCountText(d)) parts.push(chapterCountText(d));
  if (text(d.totalTimeFormatted)) parts.push('约 ' + text(d.totalTimeFormatted));
  const km = Number(d.totalMileage);
  if (km > 0) parts.push(km + ' 公里');
  return parts.join(' · ');
}

/* 参与商家卡:各站点报名商家去重;图取商家封面,其次报名图;介绍取一句话 slogan,其次简介 */
function buildMerchantCards(chapters) {
  const out = [];
  const seen = {};
  for (const c of chapters || []) {
    for (const n of (c && c.nodes) || []) {
      for (const row of (n && n.registrationMerchantList) || []) {
        const shop = (row && row.mmsMerchant) || {};
        const name = text(shop.name);
        if (!name) continue;
        const key = String(shop.id || name);
        if (seen[key]) continue;
        seen[key] = 1;
        out.push({
          key: 'm-' + key,
          targetId: row.memberId || 0,
          name,
          merchantId: shop.id || 0,
          img: text(shop.coverImage) || stationImage.firstImage(row.picUrl) || text(shop.logo),
          desc: text(shop.slogan) || text(shop.description),
          gift: text(shop.derivativeBenefits),
          place: text(n && n.name),
        });
      }
    }
  }
  return out;
}

/* FE-G4/G5:自由探索的参与商家卡改读套票目录(/api/free-explore/bundle/catalog)的逐店数据:
   店名 · 权益 · 已含 / 需消费 · 需预约 · 有效期。目录读不到或没有逐店字段时,卡片保持原样(仍按报名商家)。
   included / extraSpendText / reserveRequired / perkName 由后端补;没下发就不写那一段。 */
function explorePerkLine(store) {
  const s = store || {};
  const parts = [];
  if (text(s.perkName)) parts.push(text(s.perkName));
  if (s.included === true) parts.push('已含');
  else if (text(s.extraSpendText)) parts.push('需消费 ' + text(s.extraSpendText));
  if (s.reserveRequired === true) parts.push('需预约');
  const daily = Number(s.dailyCapacity);
  if (Number.isInteger(daily) && daily > 0) parts.push('每日 ' + daily + ' 份');
  const start = chinaDay(s.validStart);
  if (start) parts.push(start + ' 起');
  const end = chinaDay(s.validEnd);
  if (end) parts.push('有效期至 ' + end);
  if (text(s.soldOutRuleText)) parts.push(text(s.soldOutRuleText));
  return parts.join(' · ');
}
/* 主题详情自带的逐店卡片(exploreMerchantCards:店名 · 权益 · 已含 / 需另付 · 需预约 · 每日容量 · 开始日期 · 售罄规则 · 门店照片)。
   不用登录也有,所以购票前就能看到;门店照片有就当卡图,没有保持原图。没下发保持原卡。 */
function mergeExploreCards(cards, rows) {
  if (!Array.isArray(rows) || !rows.length) return cards;
  const byName = {};
  rows.forEach((r) => { if (r && text(r.storeName) && !byName[text(r.storeName)]) byName[text(r.storeName)] = r; });
  return (cards || []).map((c) => {
    const r = byName[c.name];
    if (!r) return c;
    const patch = {};
    const line = explorePerkLine(r);
    if (line) patch.perk = line;
    if (text(r.storefrontImg)) patch.img = text(r.storefrontImg);
    return Object.assign({}, c, patch);
  });
}
function chinaDay(value) {
  if (!value) return '';
  const t = require('../../../utils/datetime.js').chinaParts(value);
  return t ? t.month + '/' + t.day : '';
}
function mergeExploreCatalog(cards, catalog) {
  const items = catalog && Array.isArray(catalog.items) ? catalog.items : null;
  if (!items) return cards;
  const byKey = {};
  items.forEach((it) => ((it && it.stores) || []).forEach((st) => {
    if (!st) return;
    const line = explorePerkLine(st);
    if (!line) return;
    if (Number(st.merchantId) > 0) byKey['id:' + st.merchantId] = line;
    if (text(st.merchantName)) byKey['name:' + text(st.merchantName)] = byKey['name:' + text(st.merchantName)] || line;
  }));
  return (cards || []).map((c) => {
    const line = byKey['id:' + c.merchantId] || byKey['name:' + c.name];
    return line ? Object.assign({}, c, { perk: line }) : c;
  });
}

/* 路线说明(v13 rnote):城市定向写全程几站、步行多远、几站有到店礼;自由探索写任意顺序去完几家。只用已下发的数。 */
function routeNote(info, merchantCount) {
  const d = info || {};
  const nodes = [];
  (d.chaptersList || []).forEach((c) => ((c && c.nodes) || []).forEach((n) => nodes.push(n)));
  if (Number(d.productType) === 2) {
    const shops = Number(merchantCount) || Number(d.registrationMerchantCount) || 0;
    return '有效期内按任意顺序去完' + (shops ? ' ' + shops + ' 家' : '') + '，每家核销一次。';
  }
  const parts = ['按顺序到站，到一站解锁下一站'];
  if (nodes.length) parts.push('全程 ' + nodes.length + ' 站');
  const km = Number(d.totalMileage);
  if (km > 0) parts.push('步行约 ' + km + ' 公里');
  const gifts = nodes.filter((n) => { const m = ((n && n.registrationMerchantList) || [])[0]; return m && m.mmsMerchant && text(m.mmsMerchant.derivativeBenefits); }).length;
  if (gifts) parts.push('其中 ' + gifts + ' 站有到店礼');
  return parts.join('，') + '。';
}

/* 购买半屏的三颗小牌(v13):可玩至几号 / 章节与时长(或商家数)/ 玩法说明。只用已下发的数。 */
function buyChips(info, meta) {
  const d = info || {};
  const win = passWindow({ topicEnd: d.endDate });
  const out = ['可玩至 ' + win.untilText];
  if (text(meta)) {
    // 「4 章 · 3 个结局」是一块,不拆开;再带上后面的时长
    const segs = text(meta).split(' · ');
    if (segs[1] && /^\d+ 个结局$/.test(segs[1])) segs.splice(0, 2, segs[0] + ' · ' + segs[1]);
    out.push(segs.slice(0, 2).join(' · '));
  }
  out.push(Number(d.productType) === 2 ? '任意顺序' : '可分几天玩完');
  return out;
}

/* 购买半屏的票种(v13 原型的「单人 / 双人 / 四人队」那一排):名字一律取发布者填的票种名称,不自拟。
   - 自玩通行证(selfPlay=1):随时开玩、不选场次,单价 selfPlayPrice;
   - 发布者配置的票种(omsTicketList):绑在场次上,同名合并,价格取最低并标「起」;人数取 teamSize / maxPeople。
   没有可买的场次时票种不列(买不了的不摆出来)。
   - 双人票 / 小队票(products,来自 /api/marketing/product/list?topicId=):紧跟自玩门票;名称、人数、价格、人均价
     全部只取服务端字段,本地不算不补。只列:自玩路线、每份 >1 席、只覆盖本主题、服务端说现金可付的在售商品。 */
function seatProductOptions(topicId, products) {
  const price = (v) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const out = [];
  (Array.isArray(products) ? products : []).forEach((p) => {
    if (!p || Number(p.purchaseRoute) !== 1 || p.cashAvailable !== true) return;
    const seats = Number(p.seatCount);
    const items = Array.isArray(p.items) ? p.items : [];
    const name = text(p.productName);
    if (!Number.isInteger(seats) || seats < 2 || !name || !(Number(p.productId) > 0) || price(p.cashPrice) === null) return;
    if (items.length !== 1 || String(items[0] && items[0].topicId) !== String(topicId)) return;
    const perPerson = price(p.perPersonCashPrice);
    // 购买层分段只写「双人票 / 四人小队票」:服务端名常带「主题名·」前缀,三段并排时会被截断;票面与合计仍用全名。
    const short = name.indexOf('·') >= 0 ? name.slice(name.lastIndexOf('·') + 1).trim() || name : name;
    out.push({ key: 'p-' + p.productId, kind: 'product', productId: Number(p.productId), name, short, price: price(p.cashPrice), people: seats, from: false,
      perPersonText: perPerson === null ? '' : '人均 ' + money.yuanOne(perPerson) });
  });
  // 目录按 id 倒序回来(四人票在前);购买层按人数从少到多排
  return out.sort((a, b) => a.people - b.people);
}

function buyOptions(info, products) {
  const d = info || {};
  const out = [];
  const price = (v) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  if (Number(d.selfPlay) === 1 && price(d.selfPlayPrice) !== null) {
    out.push({ key: 'pass', kind: 'pass', name: '标准单人票', price: price(d.selfPlayPrice), people: 1 });
    seatProductOptions(d.id, products).forEach((o) => out.push(o));
  }
  if ((d.activityList || []).length) {
    const byName = {};
    (d.omsTicketList || []).forEach((t) => {
      const name = text(t && t.name);
      if (!name) return;
      const p = price(t.price);
      const people = Math.max(1, Number(t.teamSize) || Number(t.maxPeople) || 1);
      const hit = byName[name];
      if (hit) { if (p !== null && (hit.price === null || p !== hit.price)) { hit.from = true; if (hit.price === null || p < hit.price) hit.price = p; } return; }
      byName[name] = { key: 't-' + name, kind: 'ticket', name, price: p, people, from: false };
      out.push(byName[name]);
    });
  }
  return out.map((o) => Object.assign(o, {
    icon: o.people >= 3 ? 'team' : o.people === 2 ? 'two' : 'one',
    priceText: o.price === null ? '' : money.yuanTrim(o.price) + (o.from ? ' 起' : ''),
  }));
}

/* 主要角色:各商家站点的出场 NPC(/api/ai/npc/profile scope=node 只回已过审的),圆头像 + 名字 + 所在站点 */
function buildChars(list) {
  const out = [];
  const seen = {};
  (list || []).forEach((row) => {
    const npc = row && row.npc;
    const name = text(npc && npc.name);
    if (!name || seen[name]) return;
    seen[name] = 1;
    out.push({ key: 'c-' + (npc.profileId || name), name, avatar: text(npc.avatar), sub: text(row.place) });
  });
  return out.slice(0, 8);
}

function pad2(n) { return (n < 10 ? '0' : '') + n; }
// L06-027:服务端时间按中国时区锚定(utils/datetime.toTimestamp)。原先 replace(/-/g,'/') 会把
// 「2026-11-22T23:59:59+08:00」变成非法串(开售截止永远判不出),且裸串按手机时区解析。
function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const ts = toTimestamp(value);
  return isNaN(ts) ? null : new Date(ts);
}

/* 可玩期限(业主:天数按主题时长算,不写死 90 天)。
   有通行证 expiresAt 就用它(最准);没有就取「购买后 90 天(后端 CmsRegistrationServiceImpl 的规则)」与主题结束日的较早者。 */
function passWindow(opts) {
  const o = opts || {};
  // 全部按中国时区的自然日算,不随手机时区偏移(utils/datetime.js)
  const nowTs = toTimestamp(o.now);
  const now = isNaN(nowTs) ? Date.now() : nowTs;
  let until = toTimestamp(o.expiresAt);
  let endsWithTopic = false;
  if (isNaN(until)) {
    const ninety = now + 90 * 86400000;
    const end = toTimestamp(o.topicEnd);
    if (!isNaN(end)) { const endOfDay = chinaDayEnd(end); if (endOfDay < ninety) { until = endOfDay; endsWithTopic = true; } }
    if (isNaN(until)) until = ninety;
  }
  // 第十二轮 k7 N6:到期落在零点 = 能玩的最后一天是前一天;与订单页「可玩至」同一个日期
  const last = chinaDayStart(until) === until ? until - 1 : until;
  const parts = chinaParts(last);
  const m = parts.month, dd = parts.day;
  // 剩余天数按「今天 → 最后能玩的那一天」的自然日算,与票夹卡面(utils/ticket-expiry passDaysLeft)同一口径
  const days = Math.max(0, Math.round((chinaDayStart(last) - chinaDayStart(now)) / 86400000));
  return {
    untilText: pad2(m) + '/' + pad2(dd),
    daysText: String(days),
    line: '可玩至 ' + m + ' 月 ' + dd + ' 日' + (endsWithTopic ? '（主题结束）' : '') + ' · 还剩 ' + days + ' 天',
  };
}

/* 组队块:附近队伍按 topicId 过滤;「还差几人」= 上限 − 已加入,只算有上限的队 */
function buildTeams(rows, topicId) {
  const list = Array.isArray(rows) ? rows : [];
  const mine = list.filter((r) => r && String(r.topicId) === String(topicId));
  let need = 0;
  const out = mine.slice(0, 5).map((r) => {
    const joined = Math.max(0, Number(r.joinedCount) || 0);
    const cap = Math.max(0, Number(r.maxMembers) || 0);
    const missing = cap > joined ? cap - joined : 0;
    need += missing;
    const faces = csv(r.memberAvatarsJoined).slice(0, 3);
    if (!faces.length && text(r.leaderAvatar)) faces.push(text(r.leaderAvatar));
    const when = r.startDate ? chinaParts(r.startDate) : null; // 展示也用中国时区字段
    const sub = [when ? when.month + '/' + when.day + ' ' + pad2(when.hours) + ':' + pad2(when.minutes) : '', text(r.addressName)].filter(Boolean).join(' · ');
    return { teamId: r.teamId, activityId: r.activityId || null, when: when ? when.month + '月' + when.day + '日 ' + pad2(when.hours) + ':' + pad2(when.minutes) : '', title: text(r.title) || text(r.activityName) || '主题队伍', sub, count: cap ? joined + '/' + cap : String(joined), missing, faces };
  });
  return { rows: out, need };
}

module.exports = { buyOptions, buyChips, routeNote, buildChars, chapterLabel, chapterHeading, isEndingChapter, chapterCountText, buildCoverImages, buildPublisher, buildHeroCta, topicSaleClosed, buildStoryCards, chapterGuide, pickChapterImages, progressFallback, storyMeta, buildMerchantCards, passWindow, buildTeams, explorePerkLine, mergeExploreCatalog, mergeExploreCards };
