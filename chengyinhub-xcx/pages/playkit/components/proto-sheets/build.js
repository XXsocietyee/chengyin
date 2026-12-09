'use strict';
/* proto-sheets 的内容(纯函数,tests/unit/proto-sheets.test.js 覆盖)。逐条照原型 stop.js / stamps.js / platform.js:
 *   record   我的游玩记录 —— 时 / 站 / 答 / 照 四行
 *   rewards  各站奖励     —— 每站一行:序号(完成为 ✓)· 站名 · 未到 / 已得
 *   hints    提示 · 站名   —— 这一站已看过的提示,一次一条
 *   recap    这一趟       —— 分数条 · 四格读数 · 本局结局 · 他们怎么看你 · 成就 · 本外观的收藏
 *   settings 游玩设置     —— 动态效果 / 大字号 / 角色语音 / 背景音乐 四个开关(接页面原有开关)
 *   share    分享卡       —— 封面 · 主题名 · 我点亮了 N 处 · 城市 · 小程序码
 * 只用页面上已有的数;没有的槽不编。 */

/* 原型 stamps.js STAMP_KIND:每个外观收的东西叫法不同 */
const STAMP_NOUN = { paper: '路上的邮票', stardust: '星图徽章', survival: '天气徽章', cyber: '一路的车票', base: '城印' };

const text = (v) => (v == null ? '' : String(v).trim());
const nodesOf = (nodes) => (Array.isArray(nodes) ? nodes.filter((n) => n && typeof n === 'object') : []);
const doneOf = (nodes) => nodesOf(nodes).filter((n) => n.done).length;
const minutesOf = (sec) => Math.max(1, Math.round((Number(sec) || 0) / 60));
/* 站名里作者写的「1 · 」序号去掉,行头已经有序号(同 #148) */
const stationName = (v) => text(v).replace(/^\s*\d+\s*[·.、]\s*/, '');
const hintText = (h) => text(h && typeof h === 'object' ? (h.text || h.content || h.hint) : h);

function recordView(src) {
  const s = src || {};
  const nodes = nodesOf(s.nodes);
  const photos = nodes.filter((n) => text(n.picUrl)).length;
  return {
    kicker: '我的游玩记录', title: text(s.topicName), empty: '',
    rows: [
      { i: '时', t: '已玩 ' + minutesOf(s.sec) + ' 分钟' },
      { i: '站', t: '完成 ' + doneOf(nodes) + ' / ' + nodes.length + ' 站' },
      { i: '答', t: '一次答对 ' + (Number(s.right) || 0) + ' 题 · 答错 ' + (Number(s.wrong) || 0) + ' 次' },
      { i: '照', t: '拍照 ' + photos + ' 张' },
    ],
  };
}

/* 原型 rewards():只有站名和右侧状态;服务端 /api/play/journey/backpack 说已领就写已领,否则按完成与否 */
function rewardsView(src) {
  const s = src || {};
  const byNode = {};
  (Array.isArray(s.rewardRows) ? s.rewardRows : []).forEach((r) => { if (r && r.nodeId != null) byNode[String(r.nodeId)] = r; });
  return {
    kicker: '各站奖励', title: '每站完成，得一枚城印', empty: '',
    rows: nodesOf(s.nodes).map((n, i) => {
      const got = byNode[String(n.nodeId)];
      return { i: n.done ? '✓' : String(i + 1), t: stationName(n.name), r: got && got.state === '已领' ? '已领' : (n.done ? '已得' : '未到') };
    }),
  };
}

/* 进行中的站:打开着的玩法那一站,否则第一个没完成的站(原型 S.next()) */
function currentNode(nodes, gameNodeId) {
  const list = nodesOf(nodes);
  if (gameNodeId != null && gameNodeId !== '') { const hit = list.find((n) => String(n.nodeId) === String(gameNodeId)); if (hit) return hit; }
  return list.find((n) => !n.done) || null;
}

function hintsView(src) {
  const s = src || {};
  const node = currentNode(s.nodes, s.gameNodeId);
  if (!node) return null;
  const seen = [];
  [].concat(node.usedHints || [], s.extra || []).map(hintText).forEach((t) => { if (t && seen.indexOf(t) < 0) seen.push(t); });
  return {
    kicker: '提示 · ' + stationName(node.name), title: seen.length ? '已看过的提示' : '这一站还没用提示',
    empty: '到站答题时，可以在题目下面要提示，一次一条。',
    rows: seen.map((t, i) => ({ i: String(i + 1), t })),
  };
}

/* 原型 recapSheet 的四档评语(与 pages/play/utils/chapter-flip-data.js verdictLine 同一张表) */
function verdict(pct) {
  if (pct >= 0.9) return '这条街你比我还熟，下回换你带我走。';
  if (pct >= 0.7) return '走得稳，看得细。有几处你停下来多看了一眼，我都记着。';
  if (pct >= 0.4) return '路是走完了，有些地方还可以再来一趟慢慢看。';
  return '不急，这条街不会跑，改天我们再走一遍。';
}

function recapView(src) {
  const s = src || {};
  const nodes = nodesOf(s.nodes);
  const done = doneOf(nodes);
  const total = nodes.reduce((a, n) => a + (Number.isFinite(Number(n.puzzleScore)) && n.puzzleScore != null ? Number(n.puzzleScore) : 0), 0);
  const max = nodes.length * 100;
  const pct = max ? Math.max(0, Math.min(1, total / max)) : 0;
  const right = Number(s.right) || 0;
  const hints = nodes.reduce((a, n) => a + (Array.isArray(n.usedHints) ? n.usedHints.length : 0), 0);
  const photos = nodes.filter((n) => text(n.picUrl)).length;
  const chips = [
    right >= done && done ? '全程一次答对' : '',
    hints ? '用了 ' + hints + ' 条提示' : '没用一条提示',
    s.hpFull ? '生命值全满' : '',
    photos ? '拍了 ' + photos + ' 张' : '',
  ].concat((Array.isArray(s.achievements) ? s.achievements : []).map((a) => text(a && typeof a === 'object' ? (a.name || a.title) : a)))
    .filter((c, i, all) => c && all.indexOf(c) === i);
  const kind = STAMP_NOUN[s.kind] ? s.kind : 'base';
  return {
    kicker: '这一趟', title: text(s.topicName),
    score: { total: String(Math.round(total)), of: '分 / ' + max, w: (pct * 100).toFixed(1) + '%' },
    facts: [
      { v: done + '/' + nodes.length, k: '走过的站' },
      text(s.km) ? { v: text(s.km), k: '公里' } : null,
      { v: String(minutesOf(s.sec)), k: '分钟' },
      { v: String(right), k: '一次答对' },
    ].filter(Boolean),
    ending: text(s.ending).replace(/^结局\s*·\s*/, '') || '走完了',
    who: text(s.who) || '同伴', line: verdict(pct),
    chips,
    stamps: STAMP_NOUN[kind] + ' ' + done + ' / ' + nodes.length,
  };
}

function shareView(src) {
  const s = src || {};
  const lit = doneOf(s.nodes);
  return { cover: text(s.cover), title: text(s.topicName), line: '我点亮了 ' + lit + ' 处' + (text(s.city) ? ' · ' + text(s.city) : ''), qr: text(s.qr) };
}

/* 原型 stop.js settings():四个开关,每个一行小字;开关状态读页面原有数据 */
function settingsView(src) {
  const s = src || {};
  const who = text(s.who);
  return {
    kicker: '设置', title: '游玩设置', empty: '',
    toggles: [
      { key: 'motion', t: '动态效果', d: '章节开场与背景动画', on: !s.reducedMotion },
      { key: 'type', t: '大字号', d: '阅读文字放大一档', on: !!s.readingBig },
      { key: 'voice', t: '角色语音', d: who ? who + ' 开口说话' : '开口说话', on: !!s.narrationOn },
      { key: 'music', t: '背景音乐', d: '主题配乐', on: s.themeBgmOn !== false },
    ],
  };
}

module.exports = { settingsView, STAMP_NOUN, recordView, rewardsView, hintsView, recapView, shareView, currentNode, verdict, minutesOf };
