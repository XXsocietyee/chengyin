// 章节翻转过场的数据(纯函数,已单测)。只写拿得到的真读数:没有的格子整格不出,不拿 0 凑。
const { summarizePuzzleScores } = require('./play-puzzle-summary.js');

const { firstImage, firstBlockImage } = require('./station-image.js');

const STYLES = ['riso', 'engrave'];

function pad2(n) { return String(n).padStart(2, '0'); }
function firstImg(v) { return v ? String(v).split(/[,;]/)[0].trim() : ''; }
/** 面上的小标签:「01 · 提篮桥」—— 章节名「 · 」前那段,太长截到 6 字 */
function faceLabel(num, title) {
  const head = String(title || '').split(/[·・]/)[0].trim().slice(0, 6);
  return head ? num + ' · ' + head : num;
}
function chapterNodes(nodes, id) { return (nodes || []).filter((n) => n && id != null && String(n.chapterId) === String(id)); }
function face(card, i, nodes) {
  return {
    cover: firstImg(card && card.cover),
    style: STYLES[i % 2],
    label: faceLabel(pad2(i + 1), card && card.title),
    // F07:只取本局已到达或已完成的站 —— 后面站点的照片到站前不露
    photos: chapterNodes(nodes, card && card.id).filter((n) => n.done || n.arrived).map((n) => firstImg(n.imgUrl)).filter(Boolean).slice(0, 3),
  };
}
function goldFace(cover, topicName) { return { cover: firstImg(cover), style: 'gold', label: topicName ? '通关 · ' + String(topicName).slice(0, 6) : '通关', photos: [] }; }

/**
 * 章节开场:cards 是不含序章的章节卡,chapterId 是正要打开的那章。
 * 上一章在本局里玩过(至少一个节点完成)才先出「上一章完成」那一屏。
 */
function buildGateFlip({ cards, chapterId, nodes, topicCover, topicName, desc, elapsed, chapterImgs, scenes, look, carol }) {
  const list = (cards || []).filter((c) => c && !c.opening);
  const idx = list.findIndex((c) => String(c.id) === String(chapterId));
  const cur = idx >= 0 ? list[idx] : null;
  const prev = idx > 0 ? list[idx - 1] : null;
  const curFace = face(cur, Math.max(idx, 0), nodes);
  const prevNodes = prev ? chapterNodes(nodes, prev.id) : [];
  const prevDone = prevNodes.filter((n) => n.done).length;
  let endInfo = null;
  if (prev && prevDone > 0) {
    const puzzle = summarizePuzzleScores(prevNodes);
    // r2-finish 章节完成卡(Questo B1 结构):第 N 章完成 → 用时 / 本章得分 → 「下一站:…」。
    // 用时是本局到此刻的跑表(读不到就整行不出),本章得分只在本章有计分题时出;下一站 = 这一章第一个没完成的节点。
    const curNodes = cur ? chapterNodes(nodes, cur.id) : [];
    const nextNode = curNodes.find((n) => !n.done) || null;
    const style = String(look?.style || '').toLowerCase();
    const pal = String(prev.storyPalette || prev.atmospherePreset || look?.palette || 'default').toLowerCase();
    const scene = !carol && scenes && scenes.SETS[style] && scenes.hasStory(style, pal) ? scenes.url(style, pal, 'story') : '';
    endInfo = {
      number: pad2(idx),
      kicker: '第 ' + idx + ' 章完成',
      title: prev.title || '',
      cover: carol ? firstImg(prev.cover) : firstImage(prev.cover) || firstImage(chapterImgs?.[prev.id])
        || firstBlockImage(prev.blocks) || scene,
      desc: '',
      stats: [{ v: prevDone + '/' + prevNodes.length, k: '站' }].concat(puzzle.count ? [{ v: String(puzzle.score), k: '解谜分' }] : []),
      rows: [
        elapsed ? { k: '用时', v: String(elapsed) } : null,
        puzzle.count ? { k: '本章得分', v: String(puzzle.score) } : null,
        { k: '站', v: prevDone + '/' + prevNodes.length },
      ].filter(Boolean),
      next: nextNode && nextNode.name ? String(nextNode.name) : '',
      reward: prev.reward || '',   // D-82 章节级奖励:没设就不出那一行
      badge: (prevNodes.map((n) => (String(n.hookText || '').match(/得徽章「(.+?)」/) || [])[1]).filter(Boolean)[0]) || '',   // 业主 12-14:圣诞这一章拍到的徽章,换掉通用对勾
    };
  }
  const n = cur && cur.nodeCount ? cur.nodeCount : chapterNodes(nodes, cur && cur.id).length;
  const info = {
    number: idx < 0 ? '' : pad2(idx + 1),   // l-play:开场屏星点锁成的方块章节号(序章 / 找不到的章不出数字)
    kicker: idx < 0 ? '' : '第 ' + (idx + 1) + ' 章 / 共 ' + Math.max(list.length, 1) + ' 章',
    title: (cur && cur.title) || '',
    desc: desc || '',
    stats: [
      n ? { v: String(n), k: '站' } : null,
      cur && cur.mileage ? { v: String(cur.mileage).replace(/km$/, ' km'), k: '距离' } : null,
      cur && cur.timeText ? { v: String(cur.timeText).replace(/\s*分钟$/, ' 分'), k: '预计' } : null,
    ].filter(Boolean),
  };
  const faces = [prev ? face(prev, idx - 1, nodes) : Object.assign({}, curFace, { style: STYLES[(Math.max(idx, 0) + 1) % 2] }), curFace, goldFace(topicCover, topicName)];
  if (endInfo && !carol) faces[0].cover = endInfo.cover;
  return { faces, endInfo, info };
}

/** 通关:三面 = 倒数第二章、最后一章、金色通关面;数据只写拿得到的合计。 */
function asText(v) {
  if (v == null) return '';
  return String(v).trim();
}
function asList(v) {
  if (!Array.isArray(v)) return [];
  return v.map((item) => {
    if (item == null) return '';
    if (typeof item === 'string' || typeof item === 'number') return String(item).trim();
    if (typeof item === 'object') return asText(item.t || item.name || item.title || item.label);
    return '';
  }).filter(Boolean).slice(0, 8);
}
/** 分数条只在拿到真比例时填长度:「3/5」或调用方给的 0–100 的 p。没有就不画假百分比。 */
function barOf(s) {
  if (!s || s.v == null || s.v === '') return null;
  const v = String(s.v);
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(v.trim());
  let p = '';
  if (m && Number(m[2]) > 0) p = Math.max(0, Math.min(100, Math.round(Number(m[1]) / Number(m[2]) * 100)));
  else if (typeof s.p === 'number' && s.p >= 0 && s.p <= 100) p = Math.round(s.p);
  return { k: s.k ? String(s.k) : '', v, p };
}
/** 结算单上的收藏长什么样:跟章节门同一套外观(原型 stamps.js STAMP_KIND)。 */
function stampKind(variant) {
  if (variant === 'brush') return 'paper';
  if (variant === 'fog') return 'pin';
  if (variant === 'board') return 'ticket';
  return 'token';
}
/** 分数条只在调用方给了真分数时出:score+max,或 bars 里带比例的那一条。不拿站数去编满分。 */
function scoreFrom(src) {
  const s = src || {};
  if (s.score != null && s.score !== '' && s.max != null && s.max !== '' && Number(s.max) > 0 && isFinite(Number(s.score))) {
    const t = Number(s.score), m = Number(s.max), p = Math.max(0, Math.min(1, t / m));
    return { total: String(Math.round(t)), of: '分 / ' + String(Math.round(m)), w: (p * 100).toFixed(1) + '%' };
  }
  const hit = (Array.isArray(s.bars) ? s.bars : []).map(barOf).filter(Boolean).find((b) => b.p !== '');
  if (!hit) return null;
  const ratio = /^(\d+)\s*\/\s*(\d+)$/.exec(String(hit.v).trim());
  if (ratio) return { total: ratio[1], of: '分 / ' + ratio[2], w: Number(hit.p).toFixed(1) + '%' };
  return { total: String(hit.v), of: hit.k || '', w: Number(hit.p).toFixed(1) + '%' };
}
/** 谜题总分 / (题数 × 100)。每题在 play-puzzle-summary 里已夹到 0–100,所以满分就是 count × 100。
 *  count 不是正数、或 score 不是有限数时不出条,也不编评语。探索值是另一个参数,不进这条。 */
function puzzleRatio(puzzle) {
  if (!puzzle || typeof puzzle !== 'object') return null;
  const count = puzzle.count, total = puzzle.score;
  if (typeof count !== 'number' || !Number.isFinite(count) || !(count > 0)) return null;
  if (typeof total !== 'number' || !Number.isFinite(total)) return null;
  const max = count * 100;
  return { score: total, max: max, pct: Math.max(0, Math.min(1, total / max)) };
}
/** 原型 stamps.js recapSheet 的四档评语。只在调用方没写 line / note / companion 时用。 */
function verdictLine(pct) {
  if (pct >= 0.9) return '这条街你比我还熟，下回换你带我走。';
  if (pct >= 0.7) return '走得稳，看得细。有几处你停下来多看了一眼，我都记着。';
  if (pct >= 0.4) return '路是走完了，有些地方还可以再来一趟慢慢看。';
  return '不急，这条街不会跑，改天我们再走一遍。';
}
/** 纪念卡下面的结算单(原型 stamps.js recapSheet 的分数条 / 评语 / 成就 / 这一外观的收藏)。
 *  只用卡 / info 上已经有的字段;没传的槽留空,不编成就、收藏或同伴那句话。 */
function sheetFrom(card, info, variant) {
  const src = card && typeof card === 'object' ? card : {};
  const inf = info && typeof info === 'object' ? info : {};
  const line = asText(src.line || src.note || src.companion || inf.line || inf.note || inf.companion);
  const who = asText(src.who || inf.who);
  const achievements = asList(src.achievements != null ? src.achievements : inf.achievements);
  const keeps = asList(src.keeps != null ? src.keeps : (src.collection != null ? src.collection : (inf.keeps != null ? inf.keeps : inf.collection)));
  const score = scoreFrom(src.score != null || src.max != null || src.bars ? src : inf);
  return {
    score: score,
    line: line,
    who: who,
    achievements: achievements,
    keeps: keeps,
    kind: stampKind(variant),
    show: !!(score || line || achievements.length || keeps.length),
  };
}

/** 纪念卡正面图(原型 finale.js sc__img = S.g.card || S.g.cover,永远有图):主题封面 → 最后一章封面 → 任一章封面 → 任一站的图。
 *  都没有才回空,由宿主再垫阅读面同一张世界底图(index.js _openFinale)—— 不出纯色块(lead 12-10 finale-*-no-photo)。 */
function finaleCover(topicCover, b, list, nodes) {
  const pick = [firstImg(topicCover), b && b.cover]
    .concat((list || []).slice().reverse().map((c) => firstImg(c && c.cover)))
    .concat((nodes || []).map((n) => firstImg(n && n.imgUrl)));
  return pick.find(Boolean) || '';
}
/** z25 冒牌货:封面图加载失败时纪念卡依次换下一张(章封面 / 站点图),不直接落成黑卡 */
function finaleCovers(topicCover, b, list, nodes) {
  const pick = [firstImg(topicCover), b && b.cover].concat((list || []).slice().reverse().map((c) => firstImg(c && c.cover)), (nodes || []).map((n) => firstImg(n && n.imgUrl)));
  return pick.filter((u, i) => u && pick.indexOf(u) === i).slice(1, 6);
}

function buildFinale({ cards, nodes, topicCover, topicName, topicId, city, km, minutes, right, ending, take, mark, doneCount, elapsed, score, puzzle, date, companion, line, note, achievements, keeps, collection, bars }) {
  const list = (cards || []).filter((c) => c && !c.opening);
  const last = list.length - 1;
  const b = last >= 0 ? face(list[last], last, nodes) : face(null, 0, nodes);
  // L02-056: 只有一章时 A 面不再冒充「第 2 章」,用同一封面换另一种印刷风格(与 buildGateFlip 同做法)
  const a = last > 0 ? face(list[last - 1], last - 1, nodes) : Object.assign({}, b, { style: STYLES[1] });
  const stats = [
    doneCount ? { v: String(doneCount), k: '站' } : null,
    elapsed ? { v: elapsed, k: '用时' } : null,
    score ? { v: String(Math.round(Number(score))).replace(/\B(?=(\d{3})+(?!\d))/g, ','), k: '探索值' } : (puzzle && puzzle.count ? { v: String(puzzle.score), k: '解谜分' } : null),
  ].filter(Boolean);
  // xfer-20261207 通关纪念卡(原型 finale.js):正面 = 主题封面 + 日期 + 合计;背面 = 各章章名 + 本局到过的站的照片(最多 3 张)
  const photos = [];
  (nodes || []).forEach((n) => { if (n && (n.done || n.arrived) && photos.length < 3) { const u = firstImg(n.imgUrl); if (u && photos.indexOf(u) < 0) photos.push(u); } });
  // review-1221 P2-3:回看时日期是走完那天(最后一站的 doneAt,毫秒),不是今天
  const lastAt = Math.max(0, ...(nodes || []).map((n) => (n && Number(n.doneAt)) || 0));
  const d = date instanceof Date ? date : (lastAt > 1e11 ? new Date(lastAt) : new Date());
  // finale-r7 原型 finale.js
  const day = d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()), at = asText(city);
  const card = {
    cover: finaleCover(topicCover, b, list, nodes),
    covers: finaleCovers(topicCover, b, list, nodes),
    kicker: at ? at + ' · ' + day : day,
    ending: asText(ending).replace(/^结局\s*·\s*/, '') || '完成',
    take: asText(take) || '收下《' + (topicName || '主题通关') + '》的纪念',
    chapters: list.map((c) => String(c.title || '')).filter(Boolean).slice(0, 8),
    photos,
    no: (asText(mark) || 'No.') + ' ' + String(1000 + (parseInt(String(topicId).replace(/\D/g, ''), 10) || 1224) % 8999).slice(-4),
    stats: [[+doneCount || (nodes || []).length, '站'], [km, '公里'], [minutes > 0 ? Math.max(1, Math.round(minutes)) : 0, '分钟'], [right, '一次答对']].map(([v, k]) => ({ v: k === '公里' || k === '分钟' ? (+v > 0 ? String(+v) : '—') : String(+v > 0 ? +v : 0), k })),   /* 里程 / 用时拿不到就是「—」,不是假 0 / 假「1 分钟」(review-1221 P2-3);答对 0 题是真 0(B-E5) */
  };
  const said = asText(companion || line || note);
  if (said) card.line = said;
  const ratio = puzzleRatio(puzzle);
  if (ratio) {
    card.score = ratio.score;
    card.max = ratio.max;
    if (!said) card.line = verdictLine(ratio.pct);
  }
  if (Array.isArray(achievements)) card.achievements = asList(achievements);
  const kept = Array.isArray(keeps) ? keeps : collection;
  if (Array.isArray(kept)) card.keeps = asList(kept);
  if (Array.isArray(bars)) card.bars = bars;
  return { faces: [a, b, goldFace(topicCover || (b && b.cover), topicName)], info: { kicker: '全部完成', title: topicName || '主题通关', desc: '', stats }, card };  // 拿不到主题名时与通关勋章页同口径
}

module.exports = { finaleCover, buildGateFlip, buildFinale, faceLabel, sheetFrom, stampKind };
