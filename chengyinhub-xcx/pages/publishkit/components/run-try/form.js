'use strict';
// 支线的题:填的几栏 ⇄ 现有玩法的配置段(合同 contract/dice-run 第 6 节的 {kind, kit, config})。纯函数,不碰 wx。
// config 就是 advancedConfigJson 里同名那一段,字段、条数、字数照后端 AdvancedGameConfigValidator / HangmanGameplay,一个字段都不新造。
// 三栏放在 config 外面(合同第 6 节):q 选字的题目,ok / no 选字、排序、连线、分类的回话;选择和选图的回话写在选项的 fb。hints 支线的提示,最多两条。
// 不认识的字段(排序的 word、作者以前配的 effects……)原样留着。
const { POOL_MAX, blanks, poolOf, repool, thin } = require('../../../../utils/letter-pool.js'); // 备选字和主线编辑页同一份
const KINDS = [
  { kind: 'story', kit: 'branch', name: '剧情选择' },
  { kind: 'spell', kit: 'hangman', name: '选字' },
  { kind: 'order', kit: 'sort', name: '排序' },
  { kind: 'match', kit: 'match', name: '连线' },
  { kind: 'sorting', kit: 'classify', name: '分类' },
  { kind: 'choice', kit: 'qa', name: '选择' },
  { kind: 'image', kit: 'qa', name: '选图' },
];
const ANSWER_MAX = 40, PIC_MAX = 6;
// 每一列:在 config 里叫什么、最少最多几条、一条最多几个字、新 id 的前缀
const LISTS = {
  options: { min: 2, max: 4, len: 32, id: 'opt_', name: '选项' },
  items: { min: 2, max: 8, len: 40, id: 'item_', name: '第几件' },
  left: { min: 2, max: 6, len: 40, id: 'left_', name: '左边' },
  right: { min: 2, max: 6, len: 40, id: 'right_', name: '右边' },
  extra: { min: 0, max: 5, len: 40, id: 'extra_', name: '多出来的' },
  bins: { min: 2, max: 4, len: 40, id: 'bin_', name: '类' },
};
const POOL = 'pool'; // hangman 的「从候选字里点」
const HINTS = 2, HINT_MAX = 60;
const RIGHT_MAX = 7, Q_MAX = 60, OK_MAX = 300, NO_MAX = 60; // 右边连同多出来的最多 7 条
const CLASSIFY_ITEMS = 10, STEPS_MAX = 50, STEP_OPTIONS = 12;

const str = v => (v == null ? '' : String(v));
const trim = v => str(v).trim();
const copy = v => JSON.parse(JSON.stringify(v));
const arr = v => (Array.isArray(v) ? v : []);
const kindRow = kind => KINDS.find(k => k.kind === kind);
function freshId(list, prefix) {
  let n = 1;
  while (list.some(x => x && x.id === prefix + n)) n += 1;
  return prefix + n;
}

const SAID = ['spell', 'order', 'match', 'sorting'];

/* ---------- 新开一道题:照原型 panel.js 的 DEF ---------- */
const rows = (list, prefix) => list.map((label, i) => ({ id: prefix + (i + 1), label }));
function create(kind, pics) {
  const row = kindRow(kind), c = { enabled: true };
  if (kind === 'choice') Object.assign(c, { mode: 'PICK', title: '它去了哪儿？', options: rows(['回家了', '还在路上', '没有出门'], 'opt_').map((o, i) => Object.assign(o, { fb: i ? '再想想。' : '', correct: !i })) });
  if (kind === 'image') Object.assign(c, { mode: 'PICK', title: '哪一张是它？', options: arr(pics).slice(0, 3).map((p, i) => ({ id: 'opt_' + (i + 1), label: picName(p, i), img: str(p.url), alt: picName(p, i), fb: i ? '再想想。' : '', correct: !i })) });
  if (kind === 'spell') { Object.assign(c, { answer: '回家', inputMode: POOL }); c.pool = poolOf(c, '回家走开等我明天'); }
  if (kind === 'order') Object.assign(c, { prompt: '这几件事，哪件在前？', items: rows(['门铃响了', '她把灯关上', '楼下有人喊她', '灯又亮了'], 'item_') });
  if (kind === 'match') Object.assign(c, { prompt: '谁说了哪一句？', left: rows(['看门的', '卖花的', '船上的'], 'left_'), right: rows(['没见过', '往南去了', '还没开'], 'right_') });
  if (kind === 'sorting') Object.assign(c, { prompt: '分开放。', bins: rows(['见过', '没见过'], 'bin_'), items: rows(['门上的星', '柜台里的信', '窗边的灯', '楼上的钟'], 'item_'), answer: { item_1: 'bin_1', item_2: 'bin_2', item_3: 'bin_1', item_4: 'bin_2' } });
  if (kind === 'story') Object.assign(c, { startStepId: 'step_1', steps: [
    { id: 'step_1', body: '它停下来，回头看你。', terminal: false, options: [{ id: 'opt_1', label: '跟上去', nextStepId: 'step_2' }, { id: 'opt_2', label: '叫它回来', nextStepId: 'step_3' }] },
    { id: 'step_2', body: '拐过两个弯，它坐在一扇门前。', terminal: true, options: [] },
    { id: 'step_3', body: '它跑回来，嘴里多了一片叶子。', terminal: true, options: [] },
  ] });
  if (kind === 'order' || kind === 'match') Object.assign(c, answers(c));
  const q = { kind, kit: row.kit, config: c };
  if (kind === 'spell') q.q = '少了哪两个字？';
  if (SAID.indexOf(kind) >= 0) q.no = '再想想。';
  return tidy(q);
}
const picName = (p, i) => trim(p && (p.alt || p.name)).slice(0, LISTS.options.len) || '第 ' + (i + 1) + ' 张';

/** 算得出来的那几个字段:分类多余的答案、分支的终点。排序和连线的答案不在这里动,见 answers。 */
function tidy(q) {
  const c = q.config;
  ['q', 'ok', 'no'].forEach(k => { if (!trim(q[k])) delete q[k]; });
  if (q.hints) { q.hints = arr(q.hints).filter(t => trim(t)); if (!q.hints.length) delete q.hints; }
  if (c.extra && !c.extra.length) delete c.extra;
  if (q.kind === 'sorting') { const a = {}; c.items.forEach(x => { const b = (c.answer || {})[x.id]; if (c.bins.some(y => y.id === b)) a[x.id] = b; }); c.answer = a; }
  if (q.kind === 'story') {
    c.steps.forEach(s => { s.options = arr(s.options); s.terminal = !s.options.length; if (!s.terminal) { delete s.outcomeCode; delete s.outcomeLabel; } });
    const ends = c.steps.filter(s => s.terminal);
    ends.forEach(s => { if (!s.outcomeCode) s.outcomeCode = ends.length === 1 ? 'COMPLETED' : s.id; });
  }
  return q;
}

/* 排序、连线:画面从上到下就是答案。打开时先照存着的答案排好;条目加、删、挪了,答案才跟着重写,只改字不动答案(和主线编辑页 advanced-game-config.js 同一个做法) */
const ids = list => arr(list).map(x => x && x.id);
const answers = c => (c.items ? { answerOrder: ids(c.items) } : { pairs: c.left.map((x, i) => [x.id, (c.right[i] || {}).id || '']) });
const shape = q => (q.kind === 'order' ? JSON.stringify(ids(q.config.items)) : q.kind === 'match' ? JSON.stringify([ids(q.config.left), ids(q.config.right)]) : '');
/** 改条目的都从这里过:前后条目不一样了才重写答案 */
const moving = fn => (q, ...args) => { const was = shape(q), out = fn(q, ...args); if (shape(out) !== was) Object.assign(out.config, answers(out.config)); return out; };
/** 答案里有的排在前面,没写到的跟在后面;答案重复、指着没有的条目就原样,不猜 */
function lineUp(list, order) {
  const head = order.map(id => list.find(x => x && x.id === id));
  return new Set(order).size === order.length && head.every(Boolean) ? head.concat(list.filter(x => head.indexOf(x) < 0)) : list;
}
/** 右边照左边的次序排;没写到的那几条拿剩下的顺着补,再多的放最后 */
function lineRight(c) {
  const to = ids(c.left).map(id => (arr(c.pairs).find(p => Array.isArray(p) && p[0] === id) || [])[1]), known = to.filter(id => id != null);
  if (lineUp(c.right, known) === c.right) return c.right;
  const rest = c.right.filter(x => known.indexOf(x.id) < 0), head = to.map(id => (id != null ? c.right.find(x => x.id === id) : rest.shift()));
  return head.every(Boolean) ? head.concat(rest) : c.right;
}
/** 拿去试玩的那一份:答案只写了一部分的,照画面上的次序补齐,不然题做不完。不写回去 */
function playable(q) {
  const out = copy(q), c = out.config, whole = (a, b) => a.length === b.length && new Set(a).size === b.length && a.every(x => b.indexOf(x) >= 0);
  const col = n => arr(c.pairs).map(p => arr(p)[n]), some = (a, b) => new Set(a).size === a.length && a.every(x => b.indexOf(x) >= 0);
  if (q.kind === 'order' && !whole(arr(c.answerOrder), ids(c.items))) Object.assign(c, answers(c));
  if (q.kind === 'match' && !(whole(col(0), ids(c.left)) && some(col(1), ids(c.right).concat(ids(c.extra))))) Object.assign(c, answers(c));
  return out;
}
/** 收到的题:认不出、缺段的回 null;缺的列补成空的,免得一份坏草稿打不开 */
function read(value) {
  const row = value && kindRow(value.kind);
  if (!row || value.kit !== row.kit || !value.config || typeof value.config !== 'object') return null;
  const q = copy(value), c = q.config;
  c.enabled = true;
  ({ choice: ['options'], image: ['options'], order: ['items'], match: ['left', 'right'], sorting: ['bins', 'items'], story: ['steps'], spell: ['pool'] })[q.kind].forEach(k => { c[k] = arr(c[k]); });
  if (q.kind === 'story' && !c.steps.length) return null;
  if (q.kind === 'choice' || q.kind === 'image') c.mode = 'PICK';
  if (q.kind === 'spell') { c.inputMode = 'pool'; c.pool = poolOf(c, c.pool.join('')); }
  // 画面按录入的顺序对答案;别处存的题答案可能不按这个顺序,先照答案排好
  if (q.kind === 'order') c.items = lineUp(c.items, arr(c.answerOrder));
  if (q.kind === 'match') c.right = lineRight(c);
  return tidy(q);
}

/* ---------- 改 ---------- */
/** 一栏文字。key:title | q | ok | no | answer | pool | fb.ok | fb.no | fb.<第几个选项> | hint.<第几条> | body.<第几段> | <列>.<第几条> | opt.<第几段>.<第几条> */
function setText(q, key, value) {
  const c = q.config, [k, i, j] = key.split('.'), v = str(value);
  if (k === 'q' || k === 'ok' || k === 'no') q[k] = v;
  else if (k === 'title') c[q.kit === 'qa' ? 'title' : 'prompt'] = v;
  else if (k === 'answer') {
    if (trim(v) === str(c.answer)) return q;
    const before = copy(c);
    delete c.format; delete c.aliases; // 预先写好的格子和别的写法都跟着旧答案,换了答案就不成立
    c.answer = trim(v);
    c.pool = repool(before, c); // 旧答案的字拿走,只留干扰字
  } else if (k === 'pool') c.pool = poolOf(c, v);
  else if (k === 'fb' && c.options[i]) c.options[i].fb = v; // 错项各说各的,只改这一项
  else if (k === 'fb') c.options.forEach(o => { if (!!o.correct === (i === 'ok')) o.fb = v; });
  else if (k === 'hint') { const h = arr(q.hints).slice(); while (h.length < i) h.push(''); h[i] = v; q.hints = h; }
  else if (k === 'body') { if (c.steps[i]) c.steps[i].body = v; }
  else if (k === 'opt') { const o = c.steps[i] && c.steps[i].options[j]; if (o) o.label = v; }
  else if (LISTS[k] && c[k] && c[k][i]) { c[k][i].label = v; if (q.kind === 'image') c[k][i].alt = v; }
  return tidy(q);
}
const listMax = (q, k) => {
  if (q.kind === 'sorting' && k === 'items') return CLASSIFY_ITEMS;
  if (q.kind === 'image' && k === 'options') return PIC_MAX;
  if (k === 'extra') return RIGHT_MAX - q.config.right.length;
  if (k === 'right') return RIGHT_MAX - arr(q.config.extra).length;
  if (k === 'left') return Math.min(LISTS.left.max, arr(q.config.left).length + Math.max(0, RIGHT_MAX - arr(q.config.right).length - arr(q.config.extra).length));
  return LISTS[k].max;
};
const replies = c => ({ ok: str((c.options.find(o => o.correct) || {}).fb), no: str((c.options.find(o => !o.correct) || {}).fb) });

const add = moving((q, k, i) => {
  const c = q.config;
  if (k === 'left' && c.left.length >= listMax(q, 'left')) return q;
  if (k === 'step') { if (c.steps.length < STEPS_MAX) c.steps.push({ id: freshId(c.steps, 'step_'), body: '', terminal: true, options: [] }); }
  else if (k === 'opt') { const s = c.steps[i]; if (s && s.options.length < STEP_OPTIONS) s.options.push({ id: freshId(s.options, 'opt_'), label: '', nextStepId: '' }); }
  else (k === 'left' ? ['left', 'right'] : [k]).forEach(x => {
    c[x] = arr(c[x]);
    if (c[x].length >= listMax(q, x)) return;
    const row = { id: freshId(c[x].concat(x === 'right' ? arr(c.extra) : x === 'extra' ? c.right : []), LISTS[x].id), label: '' };
    if (x === 'options') Object.assign(row, { fb: replies(c).no, correct: false });
    if (x === 'right') c.right.splice(c.left.length - 1, 0, row); else c[x].push(row); // 右边原来多的那几条留在最后
  });
  return tidy(q);
});
const remove = moving((q, k, i, j) => {
  const c = q.config;
  if (k === 'step') {
    const s = c.steps[i];
    if (!s || s.id === c.startStepId) return q;
    c.steps.splice(i, 1);
    c.steps.forEach(x => x.options.forEach(o => { if (o.nextStepId === s.id) o.nextStepId = ''; }));
  } else if (k === 'opt') { if (c.steps[i]) c.steps[i].options.splice(j, 1); }
  else {
    if (c[k].length <= (k === 'right' ? c.left.length : LISTS[k].min)) return q;
    const said = k === 'options' ? replies(c) : null, gone = c[k][i];
    (k === 'left' ? ['left', 'right'] : [k]).forEach(x => c[x].splice(i, 1));
    if (said && gone && gone.correct) mark(q, 0, said);
  }
  return tidy(q);
});
/** 定哪一个是答案;新旧两个答案对换回话,别的错项各自的话不动 */
function mark(q, i, said) {
  const list = q.config.options, now = list[i], old = list.find(o => o.correct);
  if (!now || now === old) return q;
  const no = str(now.fb);
  now.fb = said ? said.ok : str((old || {}).fb);
  if (old) old.fb = no;
  list.forEach(o => { o.correct = o === now; });
  return q;
}
const up = moving((q, i) => {
  const list = q.config.items;
  if (i > 0) list.splice(i - 1, 0, list.splice(i, 1)[0]);
  return tidy(q);
});
/** 分类:这一条归哪类;剧情:这个选项去哪一段 */
function pick(q, key, id) {
  const [k, i, j] = key.split('.'), c = q.config;
  if (k === 'bin') { const x = c.items[i]; if (x) c.answer[x.id] = id; } else { const o = c.steps[i] && c.steps[i].options[j]; if (o) o.nextStepId = id; }
  return tidy(q);
}
/** 选图(原型的点法):点一下放进题里,再点一下定为答案,再点拿走 */
function tapPic(q, pic, i) {
  const c = q.config, at = c.options.findIndex(o => o.img === pic.url);
  if (at < 0) {
    if (c.options.length >= PIC_MAX) return q;
    const said = replies(c), first = !c.options.length;
    c.options.push({ id: freshId(c.options, 'opt_'), label: picName(pic, i), img: pic.url, alt: picName(pic, i), fb: first ? said.ok : said.no, correct: first });
  } else if (!c.options[at].correct) mark(q, at);
  else {
    const said = replies(c);
    c.options.splice(at, 1);
    if (c.options.length) mark(q, 0, said);
  }
  return q;
}

/* ---------- 查 ---------- */
/** 错项的话不全一样:一项一栏,不并成一栏 */
const apart = c => new Set(c.options.filter(o => !o.correct).map(o => str(o.fb))).size > 1;
/** {栏名: {msg, blank}}。blank = 还没填(没点试玩以前不标红)。空对象 = 都对。 */
function check(q) {
  const e = {}, c = q.config, put = (k, msg, blank) => { if (!e[k]) e[k] = { msg, blank: !!blank }; };
  const text = (k, v, max, what) => { if (!trim(v)) put(k, what, true); else if (str(v).length > max) put(k, '最多 ' + max + ' 字'); };
  const list = k => { const L = LISTS[k]; c[k].forEach((x, i) => text(k + '.' + i, x.label, L.len, '还没填')); if (c[k].length < L.min) put(k, '至少 ' + L.min + ' 个'); if (c[k].length > listMax(q, k)) put(k, '最多 ' + listMax(q, k) + ' 个'); };
  [['q', Q_MAX], ['ok', OK_MAX], ['no', NO_MAX]].forEach(([k, max]) => { if (str(q[k]).length > max) put(k, '最多 ' + max + ' 字'); });
  arr(q.hints).forEach((t, i) => { if (str(t).length > HINT_MAX) put('hint.' + i, '最多 ' + HINT_MAX + ' 字'); if (i >= HINTS) put('hint.1', '最多 ' + HINTS + ' 条'); });
  if (q.kit === 'qa') {
    text('title', c.title, 120, '写上题目');
    list('options');
    c.options.forEach((o, i) => { if (str(o.fb).length > 120) put(o.correct ? 'fb.ok' : apart(c) ? 'fb.' + i : 'fb.no', '最多 120 字'); });
    if (c.options.length && c.options.filter(o => o.correct).length !== 1) put('options', '定一个对的');
    if (q.kind === 'image' && c.options.some(o => !/^(https:\/\/|\/(?!\/)|media-asset:[1-9]\d*$)/.test(str(o.img)))) put('options', '有一张图打不开，换一张');
  } else if (q.kind === 'spell') {
    const n = Array.from(str(c.answer)).length;
    if (!n) put('answer', '写上答案', true);
    else if (n > ANSWER_MAX) put('answer', '最多 ' + ANSWER_MAX + ' 字');
    else if (!blanks(c).length) put('answer', '至少要有一个字');
    if (c.pool.length > POOL_MAX) put('pool', '最多 ' + POOL_MAX + ' 个字');
  } else if (q.kind === 'story') {
    c.steps.forEach((s, i) => {
      text('body.' + i, s.body, 1000, '写上这一段');
      s.options.forEach((o, j) => {
        text('opt.' + i + '.' + j, o.label, 80, '还没填');
        if (!c.steps.some(x => x.id === o.nextStepId)) put('to.' + i + '.' + j, '选去哪一段', true);
      });
    });
    if ((c.steps.find(s => s.id === c.startStepId) || { options: [] }).options.length < 2) put('step.0', '至少 2 个选项');
    if (!e['step.0'] && !Object.keys(e).some(k => k.indexOf('to.') === 0) && !ends(c)) put('step.0', '绕不出来，留一段没有选项的收尾');
  } else {
    text('title', c.prompt, 200, '写上题目');
    (q.kind === 'match' ? ['left', 'right'].concat(c.extra ? 'extra' : []) : q.kind === 'sorting' ? ['bins', 'items'] : ['items']).forEach(list);
    if (q.kind === 'sorting') c.items.forEach((x, i) => { if (!c.answer[x.id]) put('bin.' + i, '选一类', true); });
  }
  return e;
}
/** 每一段都走得到收尾 */
function ends(c) {
  const ok = new Set(c.steps.filter(s => !s.options.length).map(s => s.id));
  for (let n = c.steps.length; n > 0; n -= 1) c.steps.forEach(s => { if (s.options.some(o => ok.has(o.nextStepId))) ok.add(s.id); });
  return c.steps.every(s => ok.has(s.id));
}

/* ---------- 画面要的数据 ---------- */
function view(q, opt) {
  const o = opt || {}, kinds = [{ kind: '', name: '不出题' }].concat(KINDS).map(k => ({ kind: k.kind, name: k.name, on: k.kind === (q ? q.kind : '') }));
  const out = { kinds, kind: q ? q.kind : '', title: null, groups: [], pics: [], cand: null, foot: [], issues: 0 };
  if (!q) return out;
  const c = q.config, err = check(q), see = k => (err[k] && (o.tried || !err[k].blank) ? err[k].msg : '');
  const field = (key, label, value, max) => ({ key, label, value: str(value), max, err: see(key) });
  const row = (k, i, x) => ({ id: k + x.id, a: field(k + '.' + i, LISTS[k].name + ' ' + (i + 1), x.label, LISTS[k].len), k, i, j: 0, del: c[k].length > LISTS[k].min });
  const group = (key, header, list, more) => Object.assign({ key, header, rows: list, body: null, add: '', addKey: key, i: 0, del: false, err: see(key) }, more);
  const chips = (key, list, now) => ({ key, text: (list.find(x => x.id === now) || {}).text || '未选', open: o.fold === key, chips: list.map(x => ({ id: x.id, text: x.text, on: x.id === now })), err: see(key) });
  const can = (k, label) => (arr(c[k]).length < listMax(q, k) ? label : '');
  out.issues = Object.keys(err).length;
  if (q.kit === 'qa') out.title = field('title', '题目', c.title, 120);
  else if (q.kind === 'spell') out.title = field('q', '题目', q.q, Q_MAX);
  else if (q.kind !== 'story') out.title = field('title', '题目', c.prompt, 200);
  if (q.kind === 'choice') out.groups.push(group('options', '选项', c.options.map((x, i) => Object.assign(row('options', i, x), { mark: true, on: !!x.correct })), { add: can('options', '加一个选项') }));
  if (q.kind === 'image') {
    const have = c.options.map(x => x.img), all = arr(o.pics).map(p => p.url).filter((u, i, l) => u && l.indexOf(u) === i);
    out.pics = all.concat(have.filter(u => all.indexOf(u) < 0)).map(url => { const x = c.options.find(y => y.img === url); return { url, on: !!x, yes: !!x && !!x.correct, label: (!x ? '没用' : x.correct ? '答案' : '选项') + ' ' + (x ? x.label : '') }; });
    out.groups.push(group('options', '图里是什么', c.options.map((x, i) => Object.assign(row('options', i, x), { img: x.img, del: false }))));
  }
  if (q.kit === 'qa') { const r = replies(c); out.foot = [field('fb.ok', '答对以后', r.ok, 120)].concat(apart(c) ? c.options.map((x, i) => (x.correct ? null : field('fb.' + i, '答错以后 · ' + (trim(x.label) || '选项 ' + (i + 1)), x.fb, 120))).filter(Boolean) : field('fb.no', '答错以后', r.no, 120)); }
  if (q.kind === 'spell') {
    out.groups.push(group('answer', '', [], { body: field('answer', '答案', c.answer, ANSWER_MAX * 2) }));
    const less = thin(c), e = see('pool');
    out.cand = Object.assign(field('pool', '备选的字', c.pool.join(' '), 200), { err: e || (less ? '字太少，至少 ' + less + ' 个' : ''), thin: !e && !!less });
  }
  if (q.kind === 'order') out.groups.push(group('items', '按正确的先后', c.items.map((x, i) => Object.assign(row('items', i, x), { n: i + 1, up: i > 0 })), { add: can('items', '加一件') }));
  if (q.kind === 'match') out.groups.push(group('left', '左右一对', c.left.map((x, i) => Object.assign(row('left', i, x), { b: field('right.' + i, '右边 ' + (i + 1), (c.right[i] || {}).label, LISTS.right.len) })), { add: can('left', '加一对'), err: see('left') || see('right') }));
  if (q.kind === 'match') out.groups.push(group('extra', '多出来的', c.right.map((x, i) => Object.assign(row('right', i, x), { del: true })).slice(c.left.length).concat(arr(c.extra).map((x, i) => row('extra', i, x))), { add: can('extra', '加一条') }));
  if (SAID.indexOf(q.kind) >= 0) out.foot = [field('ok', '答对以后', q.ok, OK_MAX), field('no', '答错以后', q.no, NO_MAX)];
  if (q.kind === 'sorting') {
    const bins = c.bins.map((b, i) => ({ id: b.id, text: trim(b.label) || '第 ' + (i + 1) + ' 类' }));
    out.groups.push(group('bins', '分成哪几类', c.bins.map((x, i) => row('bins', i, x)), { add: can('bins', '加一类') }));
    out.groups.push(group('items', '东西', c.items.map((x, i) => Object.assign(row('items', i, x), { to: chips('bin.' + i, bins, c.answer[x.id]) })), { add: can('items', '加一个') }));
  }
  if (q.kind === 'story') {
    const names = c.steps.map((s, i) => ({ id: s.id, text: s.id === c.startStepId ? '开头' : '第 ' + (i + 1) + ' 段' + (trim(s.body) ? ' · ' + trim(s.body).slice(0, 8) : '') }));
    c.steps.forEach((s, i) => out.groups.push(group('step.' + i, s.id === c.startStepId ? '开头' : '第 ' + (i + 1) + ' 段', s.options.map((x, j) => ({
      id: s.id + x.id, a: field('opt.' + i + '.' + j, '选项 ' + (j + 1), x.label, 80), k: 'opt', i, j, del: true, to: chips('to.' + i + '.' + j, names.filter(n => n.id !== s.id), x.nextStepId),
    })), { body: field('body.' + i, (s.id === c.startStepId ? '开头' : '第 ' + (i + 1) + ' 段') + '的故事', s.body, 1000), add: s.options.length < STEP_OPTIONS ? '加一个选项' : '', addKey: 'opt', i, del: s.id !== c.startStepId })));
    out.more = c.steps.length < STEPS_MAX ? '加一段' : '';
  }
  for (let i = 0; i < HINTS; i += 1) out.foot.push(field('hint.' + i, '提示 ' + (i + 1), arr(q.hints)[i], HINT_MAX));
  return out;
}

module.exports = { KINDS, create, read, setText, add, remove, mark, up, pick, tapPic, check, playable, view, kindRow };
