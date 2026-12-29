'use strict';
// 掷骰配置(合同 contract/dice-run 第 6 节)和表单之间的互转、检查。纯函数,不碰 wx。
// 表单里多段文字是一整块(一行一段),台词直接填着默认值;写回去时默认台词存空,门槛变了那句数字才会跟着变。
const extras = require('./extras.js');
const NEEDS = [
  { key: 'startNeed', label: '开局要掷到', min: 5, max: 20, def: 11 },
  { key: 'midNeed', label: '路上要凑到', min: 8, max: 26, def: 16 },
  { key: 'endNeed', label: '结尾要凑到', min: 8, max: 30, def: 22 },
];
// 旧版 heal 仍由服务端补齐并参与保存核对，新恢复球不读取这里的数值。
const HEAL = [
  { key: 'hp', min: 1, max: 5, def: 2 },
  { key: 'sta', min: 1, max: 5, def: 3 },
  { key: 'hits', min: 1, max: 6, def: 3 },
];
// all:null = 每一站;其余默认哪站都不
const SETS = [
  { key: 'staStops', label: '扣体力', all: true },
  { key: 'luckStops', label: '给幸运', all: true },
  { key: 'itemStops', label: '送道具', all: true },
  { key: 'safeStops', label: '答错不扣生命' },
  { key: 'quietStops', label: '宠物安静' },
  { key: 'noBallStops', label: '路上不弹恢复球' },
];
const SAY = {
  lead: () => '跟我摇骰子\n决定你的点数',
  sayStart: need => '掷到 ' + need + '，我给你看样东西。',
  sayMid: () => '那边好像有东西，要不要看看？',
  sayEnd: () => '最后一次，我陪你掷。',
  miss: () => '{pet}绕了一圈回来，什么也没找着。',
};
const TEXT_MAX = 600;
const TITLE_MAX = 40; // 后端同一个上限
const WORD_MAX = 6;
const LINES_MAX = 40;
const PARAS = ['side', 'win', 'lose'];
const GONE = 900; // 站删了,页面把号换成 900 以上的(theme-dice-refs.js)
const OWN = ['enabled', 'afterStop', 'afterLine', 'afterChapter', 'afterKey', 'afterPara', 'clue', 'side', 'win', 'lose', 'bad', 'heal'];

const str = v => (v == null ? '' : String(v));
const lines = t => str(t).split('\n').map(x => x.trim()).filter(Boolean);
const block = a => (Array.isArray(a) ? a.map(str).join('\n') : '');
const rowsOf = p => str(p).split('\n');
/** 每一行是原来的第几行,新写的是 -1(最长公共子序列)。 */
function sameRows(rows, old) {
  const n = old.length, best = [new Array(n + 1).fill(0)];
  rows.forEach((row, i) => { const up = best[i], now = [0]; for (let j = 0; j < n; j += 1) now.push(row === old[j] ? up[j] + 1 : Math.max(up[j + 1], now[j])); best.push(now); });
  const from = new Array(rows.length).fill(-1);
  for (let i = rows.length, j = n; i && j;) {
    if (rows[i - 1] === old[j - 1]) { i -= 1; j -= 1; from[i] = j; } else if (best[i - 1][j] >= best[i][j - 1]) i -= 1; else j -= 1;
  }
  return from;
}
/**
 * 一行一段。原来一段里就有换行的:没动过的行,前后还连在一起;行数没变就只是改字,原来怎么分段还怎么分。
 * 整块没动就原样还回去。
 */
function paras(text, before) {
  const had = (before || []).map(str);
  if (text === block(had)) return had;
  const old = [], join = []; // join[i]:原来第 i 行和下一行是同一段
  had.forEach(p => rowsOf(p).forEach((row, i, all) => { old.push(row); join.push(i < all.length - 1); }));
  const rows = rowsOf(text), from = rows.length === old.length ? rows.map((_, i) => i) : sameRows(rows, old);
  const joined = i => from[i] >= 0 && from[i + 1] === from[i] + 1 && join[from[i]];
  const out = [];
  rows.forEach((row, i) => { if (i && joined(i - 1)) out[out.length - 1] += '\n' + row; else out.push(row); });
  return out.map(p => (had.indexOf(p) >= 0 ? p : p.trim())).filter(p => p.trim());
}
/** 打完一栏字。分好的段一起记下,下一次改从这里比,连着改几处也不拆。 */
function put(m, key, text) {
  if (key.startsWith('extra:')) return extras.change(m.rest, key.slice(6), text.trim());
  const id = key.indexOf('bad:') === 0 ? key.slice(4) : '', box = id ? m.before.bad : m.before, k = id || key;
  if (id || PARAS.indexOf(key) >= 0) box[k] = paras(text, box[k]);
  if (id) m.bad[id] = text; else m[key] = text;
}
const int = (v, def) => (v != null && v !== '' && Number.isInteger(Number(v)) ? Number(v) : def);
const copy = v => JSON.parse(JSON.stringify(v));

/** 终点站可能有几个;一个都没标就当最后一站是。 */
function isEnd(stops, i) {
  return stops.some(s => s.end) ? !!stops[i].end : i === stops.length - 1;
}
const textOf = stop => (stop && stop.lines) || [];
const hasText = stop => textOf(stop).some(l => str(l.text).trim());
/** 骰子能放的站:不是终点站,后面有正文。 */
function places(stops) {
  return stops.map((s, i) => ({ n: i + 1, name: str(s.name) })).filter((p, i) => !isEnd(stops, i) && hasText(stops[i]));
}
function lineAt(m, stops) {
  const list = textOf(stops[m.afterStop - 1]), nth = list.filter(l => !l.cap)[m.afterLine - 1];
  return m.afterKey ? list.findIndex(l => l.key === m.afterKey && (!m.afterChapter || !l.chapter || l.chapter === m.afterChapter)) : list.indexOf(nth);
}
/** 选了那一块的第几段,那一段在不在。没选就是最后一段。 */
const paraAt = (m, line) => { const own = lines(line && line.text); return own[(m.afterPara || own.length) - 1] || ''; };
/** at 不传:那一站后面第一段有字的。para:那一块的第几段,从 1 数;最后一段就不记。 */
function placeAt(m, stops, n, at, para) {
  const list = textOf(stops[n - 1]), i = at == null ? Math.max(0, list.findIndex(l => str(l.text).trim())) : at;
  const line = list[i];
  m.afterStop = n;
  m.afterLine = Math.max(1, list.slice(0, i + 1).filter(l => !l.cap).length); // 只数正文,结语不占号
  m.afterKey = (line && line.key) || '';
  m.afterChapter = (line && line.chapter) || '';
  m.afterPara = m.afterKey && para && para < lines(line.text).length ? para : 0;
}

function read(value, stops) {
  const v = value || {}, side = v.side || {}, heal = v.heal || {}, m = {};
  m.rest = {}; // 宠物、物品、回声仅按路径局部修改
  m.legacy = copy(heal);
  m.sideRest = copy(side);
  for (const key of ['title', 'lines', 'gift', 'question']) delete m.sideRest[key];
  m.badRest = {};
  const own = OWN.concat(NEEDS.map(n => n.key), SETS.map(s => s.key), Object.keys(SAY));
  Object.keys(v).forEach(k => { if (own.indexOf(k) < 0) m.rest[k] = copy(v[k]); });
  m.before = { side: copy(side.lines || []), win: copy(v.win || []), lose: copy(v.lose || []), bad: {} };
  (v.bad || []).forEach(b => { m.before.bad[str(b.endingId)] = copy(b.lines || []); m.badRest[str(b.endingId)] = copy(b); });
  NEEDS.forEach(n => { m[n.key] = int(v[n.key], n.def); });
  HEAL.forEach(h => {
    m[h.key] = int(heal[h.key], h.def);
    if (v.heal == null) m.legacy[h.key] = h.def;
  });
  Object.keys(SAY).forEach(k => { m[k] = str(v[k]).trim() ? str(v[k]) : SAY[k](m.startNeed); });
  m.clue = str(v.clue);
  m.title = str(side.title);
  m.side = block(side.lines);
  m.gift = str(side.gift);
  m.question = side.question ? copy(side.question) : null;
  m.word = str(m.question && m.question.config && m.question.config.word);
  m.win = block(v.win);
  m.lose = block(v.lose);
  m.bad = {};
  (v.bad || []).forEach(b => { m.bad[str(b.endingId)] = block(b.lines); });
  SETS.forEach(s => { m[s.key] = Array.isArray(v[s.key]) ? v[s.key].map(Number) : (s.all ? null : []); });
  m.afterStop = int(v.afterStop, 3);
  m.afterLine = int(v.afterLine, 1);
  m.afterKey = str(v.afterKey);
  m.afterChapter = str(v.afterChapter);
  m.afterPara = int(v.afterPara, 0);
  if (v.afterStop == null) { // 还没选过:第 3 站,放不了就挑它前面最近的
    const can = places(stops), p = can.filter(x => x.n <= 3).pop() || can[0];
    if (p) placeAt(m, stops, p.n);
  }
  return m;
}

/** on=false:关着,内容全留着。 */
function write(m, on) {
  const out = Object.assign({ enabled: on !== false }, copy(m.rest));
  NEEDS.forEach(n => { out[n.key] = m[n.key]; });
  out.afterStop = m.afterStop;
  out.afterLine = m.afterLine;
  out.afterChapter = m.afterChapter;
  out.afterKey = m.afterKey;
  if (m.afterPara) out.afterPara = m.afterPara;
  Object.keys(SAY).forEach(k => { const t = m[k].trim(); out[k] = t === SAY[k](m.startNeed) ? '' : t; });
  out.clue = m.clue.trim();
  if (hasSide(m) || Object.keys(m.sideRest).length) {
    out.side = { ...copy(m.sideRest), title: lines(m.title).join(''), lines: paras(m.side, m.before.side), gift: m.gift.trim() };
    if (m.question) {
      out.side.question = copy(m.question);
      if (m.question.kind === 'order') {
        const config = out.side.question.config = out.side.question.config || {};
        if (m.word.trim()) config.word = m.word.trim(); else delete config.word;
      }
    }
  }
  if (lines(m.win).length) out.win = paras(m.win, m.before.win);
  if (lines(m.lose).length) out.lose = paras(m.lose, m.before.lose);
  const bad = Object.keys(m.bad).filter(id => lines(m.bad[id]).length).map(id => ({ ...copy(m.badRest[id] || {}), endingId: id, lines: paras(m.bad[id], m.before.bad[id]) }));
  if (bad.length) out.bad = bad;
  out.heal = copy(m.legacy);
  SETS.forEach(s => { out[s.key] = m[s.key] && m[s.key].slice(); });
  return out;
}
const hasSide = m => !!(m.title.trim() || lines(m.side).length || m.gift.trim() || m.question);

/** 改开局门槛:还用着默认那句台词的,数字跟着变。 */
function setNeed(m, key, value) {
  const own = m.sayStart.trim() !== SAY.sayStart(m.startNeed);
  m[key] = value;
  if (!own) m.sayStart = SAY.sayStart(m.startNeed);
}
/** 这一栏能点的站:走到终点站不扣体力,「扣体力」里就没有它。 */
function pool(key, stops) {
  return stops.map((s, i) => i + 1).filter(n => key !== 'staStops' || !isEnd(stops, n - 1));
}
/** 点一站:能点的都选上就存 null(以后加的站也算)。 */
function toggleStop(m, key, n, stops) {
  const set = SETS.find(s => s.key === key);
  const all = pool(key, stops);
  const now = m[key] || all;
  const next = now.indexOf(n) >= 0 ? now.filter(x => x !== n) : now.concat(n).sort((a, b) => a - b);
  m[key] = set.all && all.every(x => next.indexOf(x) >= 0) && next.every(x => x >= 1 && x <= stops.length) ? null : next;
}

/** 哪一栏错了:{栏名: 一句话}。空对象 = 都对。范围和合同第 6 节一致。 */
function check(m, stops, endings) {
  const e = extras.incomplete(m.rest), count = stops.length;
  NEEDS.concat(HEAL).forEach(n => { if (m[n.key] < n.min || m[n.key] > n.max) e[n.key] = '填 ' + n.min + ' 到 ' + n.max; });
  ['lead', 'sayStart', 'sayMid', 'sayEnd', 'miss', 'clue', 'side', 'gift', 'win', 'lose'].forEach(k => { if (m[k].length > TEXT_MAX) e[k] = '最多 ' + TEXT_MAX + ' 字'; });
  if (m.afterStop < 1 || m.afterStop > count) e.stop = '这一站已经没有了，重新选一站';
  else if (isEnd(stops, m.afterStop - 1)) e.stop = '终点站后面放不了，换一站';
  else if (!hasText(stops[m.afterStop - 1])) e.stop = '这一站后面没有正文，换一站';
  else if (lineAt(m, stops) < 0 || (m.afterPara && !paraAt(m, textOf(stops[m.afterStop - 1])[lineAt(m, stops)]))) e.line = '这一段已经没有了，重新选一段';
  const many = (text, before) => (paras(text, before).length > LINES_MAX ? '最多 ' + LINES_MAX + ' 段' : '');
  PARAS.forEach(k => { if (!e[k] && many(m[k], m.before[k])) e[k] = many(m[k], m.before[k]); });
  if (hasSide(m)) {
    if (!m.title.trim()) e.title = '给支线起个名字';
    else if (lines(m.title).join('').length > TITLE_MAX) e.title = '最多 ' + TITLE_MAX + ' 字';
    if (!lines(m.side).length) e.side = e.side || '写几句支线的故事';
  }
  if (m.question && m.question.kind === 'order' && [...m.word.trim()].length > WORD_MAX) e.word = '最多 ' + WORD_MAX + ' 个字';
  Object.keys(m.bad).forEach(id => {
    if (!lines(m.bad[id]).length) return;
    if (!endings.some(x => str(x.code) === id)) e['bad:' + id] = '这个结局已经没有了，清空这一栏';
    else if (m.bad[id].length > TEXT_MAX) e['bad:' + id] = '最多 ' + TEXT_MAX + ' 字';
    else if (many(m.bad[id], m.before.bad[id])) e['bad:' + id] = many(m.bad[id], m.before.bad[id]);
  });
  SETS.forEach(s => { if ((m[s.key] || []).some(n => n < 1 || n > count)) e[s.key] = '有的站已经没有了，点一下去掉'; });
  return e;
}

/** 过的机会:点数 + 加成 ≥ 门槛;again = 能重掷一次。 */
function odds(need, plus, again) {
  const p = Math.max(0, Math.min(1, (21 - (need - plus)) / 20));
  return Math.round((again ? 1 - (1 - p) * (1 - p) : p) * 100) + '%';
}
function chance(m) {
  // 掷出 20 必过，即使加上加成也够不到门槛。
  const twice = (need, plus) => odds(Math.min(20, need - plus), 0, true);
  const two = (need, plus) => ['小心走 ' + twice(need, plus), '随便走 ' + twice(need, 1)];
  return { startNeed: ['一上来就过 ' + odds(m.startNeed, 0)], midNeed: two(m.midNeed, 6), endNeed: two(m.endNeed, 9) };
}

/** 画面要的数据,全从表单算出来。 */
function view(m, stops, endings) {
  const err = check(m, stops, endings), odd = chance(m), at = lineAt(m, stops);
  const own = textOf(stops[m.afterStop - 1]);
  const names = stops.map((s, i) => ({ n: i + 1, name: (i + 1) + ' ' + str(s.name) }));
  return {
    err,
    issues: Object.keys(err).length,
    summary: NEEDS.map(n => m[n.key]).join(' · '),
    needs: NEEDS.map(n => ({ key: n.key, label: n.label, min: n.min, max: n.max, value: m[n.key], odds: odd[n.key], err: err[n.key] || '' })),
    stopName: str((stops[m.afterStop - 1] || {}).name),
    stopRows: places(stops).map(p => Object.assign({ on: p.n === m.afterStop }, p)),
    lineText: at < 0 ? '' : tail(paraAt(m, own[at])),
    lineRows: own.reduce((all, l, i) => all.concat(lines(l.text).map((text, k, ps) => ({ id: i + '-' + k, i, para: k + 1, text, on: i === at && k + 1 === (m.afterPara || ps.length) }))), []),
    hasWord: !!m.question && m.question.kind === 'order',
    bads: endings.map(x => ({ id: str(x.code), label: '没掷过 · ' + str(x.name) }))
      .concat(Object.keys(m.bad).filter(id => lines(m.bad[id]).length && !endings.some(x => str(x.code) === id)).map(id => ({ id, label: '没掷过 · 已删除的结局' })))
      .map(b => Object.assign(b, { text: m.bad[b.id] || '', err: err['bad:' + b.id] || '' })),
    sets: SETS.map(s => {
      const can = pool(s.key, stops), list = m[s.key] && m[s.key].filter(n => can.indexOf(n) >= 0 || n < 1 || n > stops.length);
      const gone = (list || []).filter(n => n < 1 || n > stops.length).map(n => ({ n, name: n > GONE ? '已删除的站' : '第 ' + n + ' 站', on: true, gone: true }));
      return {
        key: s.key, label: s.label, err: err[s.key] || '',
        value: !list ? '每一站' : list.length ? list.length + ' 站' : '无',
        chips: names.filter(x => can.indexOf(x.n) >= 0).map(x => Object.assign({ on: !list || list.indexOf(x.n) >= 0, gone: false }, x)).concat(gone),
      };
    }),
  };
}
/** 收起时看得到骰子跟在哪句话后面:取最后几个字。 */
const tail = t => (t.length > 14 ? '…' + t.slice(-14) : t);

module.exports = { NEEDS, HEAL, SETS, TEXT_MAX, read, write, put, setNeed, toggleStop, placeAt, check, odds, view };
