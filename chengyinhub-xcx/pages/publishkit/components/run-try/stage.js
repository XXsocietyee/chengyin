'use strict';
// 试玩的画面:一局的状态(合同第 2 节)→ 现在该看见什么、能点什么。纯函数。
// view / press / after 是占位的简单样子,真画面(live.js)上不来时才用;tale 是真画面里、一段演完到下一段之间的故事。
const { NAME } = require('./fake.js');
const DOT = ['stardust', 'survival']; // 选择题的样子跟主题走(业主 12-23):这两套是圆形句号,纸本和城市是竹简
const arr = v => (Array.isArray(v) ? v : []);
const blankPlay = () => ({ sel: '', picks: {}, order: null, in: [], bad: [], round: 0, hits: 0, points: null });

/** 题的画面。play 是手里还没交的那点东西 */
function question(run, play, look) {
  const side = run.side, q = side.question, c = q.config, j = run.judge, done = (j && j.done) || {}, bad = play.bad;
  const o = { kind: q.kind, look: DOT.indexOf(String(look).toLowerCase()) >= 0 ? 'dot' : 'strip', q: q.q || c.title || c.prompt || '', cells: [], keys: [], left: [], right: [], items: [], bin: '', go: '', reply: side.reply || '', hints: side.hints, more: side.hintLeft > 0, wrong: bad.length > 0 };
  if (q.kind === 'story') { const s = c.steps[0]; o.q = s.body; o.reply = ''; o.items = s.options.map(x => ({ id: x.id, text: x.label })); }
  if (q.kit === 'qa') o.items = c.options.map(x => ({ id: x.id, text: x.label, img: x.img || '', bad: bad.indexOf(x.id) >= 0 }));
  if (q.kind === 'spell') {
    const used = Object.keys(play.picks).map(k => play.picks[k].k);
    o.cells = c.slots.map(s => { const p = play.picks[s.i]; return { id: String(s.i), text: p ? p.ch : s.ch, tap: !!p, fixed: s.kind === 'SEPARATOR', bad: bad.indexOf(s.i) >= 0 }; });
    o.keys = c.pool.map((ch, k) => ({ id: String(k), text: ch, off: used.indexOf(k) >= 0 }));
  }
  if (q.kind === 'order') {
    const order = play.order || c.items.map(x => x.id);
    o.items = order.map(id => ({ id, text: (c.items.find(x => x.id === id) || {}).label, on: play.sel === id, bad: bad.indexOf(id) >= 0 }));
    o.go = '就这样';
  }
  if (q.kind === 'match') {
    const pairs = arr(done.pairs), no = (id, k) => pairs.findIndex(p => p[k] === id) + 1;
    o.left = c.left.map(x => ({ id: x.id, text: x.label, no: no(x.id, 0), on: play.sel === x.id, bad: bad.indexOf(x.id) >= 0 }));
    o.right = c.right.map(x => ({ id: x.id, text: x.label, no: no(x.id, 1), bad: bad.indexOf(x.id) >= 0 }));
  }
  if (q.kind === 'sorting') {
    const put = done.placement || {}, name = id => (c.bins.find(b => b.id === id) || {}).label;
    o.bin = nowBin(run, play).label;
    o.items = c.items.map(x => ({ id: x.id, text: x.label, put: name(put[x.id]) || '', on: play.in.indexOf(x.id) >= 0, bad: bad.indexOf(x.id) >= 0 }));
    o.go = '这些是「' + o.bin + '」';
  }
  return o;
}
/** 点了题里的东西 → {play, act}。act 和正式组件 q-shell 发的一样:check 逐项判,side 整份交 */
function press(run, play, what, id) {
  const p = Object.assign({}, play, { bad: [] }), q = run.side.question, c = q.config, check = payload => ({ play: p, act: { type: 'check', payload: { stop: 0, payload } } });
  if (what === 'opt') return { play: p, act: { type: 'side', payload: { optionId: id } } };
  if (what === 'key') {
    const k = Number(id), used = Object.keys(p.picks).some(i => p.picks[i].k === k), cell = c.slots.find(s => s.kind === 'BLANK' && !p.picks[s.i]);
    if (used || !cell) return { play: p };
    p.picks = Object.assign({}, p.picks, { [cell.i]: { k, ch: c.pool[k] } });
    return c.slots.every(s => s.kind !== 'BLANK' || p.picks[s.i]) ? check({ text: c.slots.map(s => (p.picks[s.i] ? p.picks[s.i].ch : s.ch)).join('') }) : { play: p };
  }
  if (what === 'cell') { p.picks = Object.assign({}, p.picks); delete p.picks[id]; return { play: p }; }
  if (what === 'item' && q.kind === 'order') {
    const order = (p.order || c.items.map(x => x.id)).slice(), a = order.indexOf(p.sel), b = order.indexOf(id);
    if (a < 0) p.sel = id; else { order[a] = id; order[b] = p.sel; p.sel = ''; }
    p.order = order;
    return { play: p };
  }
  if (what === 'item') { const at = p.in.indexOf(id); p.in = at < 0 ? p.in.concat(id) : p.in.filter(x => x !== id); return { play: p }; }
  if (what === 'left') { p.sel = p.sel === id ? '' : id; return { play: p }; }
  if (what === 'right') { if (!p.sel) return { play: p }; const l = p.sel; p.sel = ''; return check({ pair: [l, id] }); }
  if (what === 'go' && q.kind === 'order') return check({ order: p.order || c.items.map(x => x.id) });
  if (what === 'go') {
    const put = ((run.judge || {}).done || {}).placement || {};
    return check({ cat: nowBin(run, p).id, rows: c.items.map(x => x.id).filter(i => !put[i]), in: p.in });
  }
  return { play: p };
}
/** 分类一类一类来,现在轮到哪一类 */
const nowBin = (run, p) => run.side.question.config.bins[p.round];
/** 判完以后手里还剩什么:对了就放下,错了留着、标出来 */
function after(run, play, was) {
  const j = run.judge, p = Object.assign({}, play), side = run.side || {}, moved = j && j.seq !== (was || 0);
  if (!moved) return p;
  p.bad = j.result === 'wrong' ? j.bad.slice() : [];
  if (j.result !== 'wrong') { p.in = []; if (j.kind === 'sorting' && !side.done) p.round += 1; }
  return p;
}
/** 逐项判全对了,照合同把整份再交一次,这道题才算过 */
function finish(run) {
  const j = run.judge;
  if (!run.side || run.side.done || !j || j.result !== 'solved') return null;
  const d = j.done;
  return { type: 'side', payload: j.kind === 'match' ? { pairs: d.pairs } : j.kind === 'sorting' ? { placement: d.placement } : j.kind === 'order' ? { order: d.order } : { text: d.text } };
}

/** 一颗骰子:掷出几、加了多少、够不够 */
function die(d) {
  if (!d) return null;
  const plus = d.crit || d.lucky ? 0 : d.total - d.n;
  return { n: d.n, plus: plus ? '+' + plus : '', total: d.total, need: d.need, ok: d.ok, lucky: d.lucky, crit: d.crit };
}
const prize = (run, at) => (run.items || []).filter(x => x.from === at).map(x => '获得「' + x.name + '」');
/** 一屏:lines 正文;say 宠物说的;die 骰子;q 题;main 现在要做的那一件 {act, label} */
function view(run, play, look, pet) {
  const s = { lines: [], say: '', die: null, other: null, points: null, ball: null, q: null, title: '', ends: '', good: false, main: null, pet: NAME[run.pet || pet] || NAME.peng, stat: null };
  if (run.stat) s.stat = ['hp', 'sta', 'luck'].map(k => ({ k, name: { hp: '生命', sta: '体力', luck: '幸运' }[k], n: run.stat[k], full: k === 'luck' && run.stat[k] === run.caps[k], dots: Array.from({ length: run.caps[k] }, (_, i) => i < run.stat[k]) }));
  const split = t => String(t || '').split('\n').filter(Boolean);
  if (run.phase === 'START') { s.lines = split(run.say.lead); s.say = run.say.start; s.main = { act: 'start', label: '掷' }; return s; }
  if (run.phase === 'POINTS') {
    const v = play.points || run.suggest, left = run.start.base - v.hp - v.sta - v.luck;
    s.die = die(run.start);
    s.say = run.start.extra ? '我分你 ' + run.start.extra + ' 点。' : '';
    if (run.clue) s.lines = split(run.clue);
    s.points = { left, rows: ['hp', 'sta', 'luck'].map(k => ({ k, name: { hp: '生命', sta: '体力', luck: '幸运' }[k], n: v[k], min: k === 'luck' ? 0 : 1, max: Math.min(run.caps[k], v[k] + left) })) };
    s.main = { act: 'points', label: '就这样分', off: left !== 0 };
    return s;
  }
  if (run.phase === 'ASK' && !play.recover) {
    const at = run.end ? 'end' : 'mid';
    s.die = die(run[at]);
    s.main = run[at].canReroll ? { act: 'reroll', at, label: '再掷' } : { act: 'heal', what: 'sta', label: '恢复体力' };
    s.other = { act: 'accept', at, label: '认了' };
    return s;
  }
  if (run.phase === 'DONE') {
    s.die = die(run.end);
    s.ends = { whole: '圆满', regret: '遗憾', plain: '原来的结局' }[run.ending.version];
    s.good = run.ending.version === 'whole';
    s.lines = [].concat.apply([], run.ending.lines.map(split)).concat(prize(run, 'end'));
    return s;
  }
  // 归零先恢复,别的都等它(题还留着,恢复完接着做)
  if (run.zero.length) {
    const fresh = run.healTo.ball, need = fresh ? fresh.hits : 60;
    const what = !fresh && run.zero.length > 1 ? 'all' : play.recover || run.zero[0];
    const name = { hp: '生命', sta: '体力', all: '生命和体力' }[what];
    s.ball = { what, name: name + ' · ' + play.hits + '/' + need, pct: Math.round(play.hits / need * 100), need };
    s.main = { act: 'hit', label: '进度 +10' };
    return s;
  }
  if (run.canRoll) {
    s.say = run.say[run.canRoll] || (run.canRoll === 'end' ? '最后一次，我陪你掷。' : ''); // 作者没写结尾那句，就没有 say.end
    s.main = { act: 'roll', at: run.canRoll, label: '掷' };
    return s;
  }
  if (run.side) {
    s.title = run.side.title;
    if (!run.side.tries && !run.judge) s.die = die(run.mid);
    s.lines = [].concat.apply([], run.side.lines.map(split));
    if (run.side.question && !run.side.done) { s.q = question(run, play, look); return s; }
    run.echo.filter(e => e.stop === 0).forEach(e => { s.lines.push('「' + e.text + '」'); s.lines.push.apply(s.lines, e.after); });
    if (!run.echo.length && run.side.reply) s.lines.push(run.side.reply);
    run.words.forEach(w => s.lines.push(w.text));
    if (run.side.gift) s.lines.push.apply(s.lines, split(run.side.gift));
  } else if (run.mid) {
    s.die = die(run.mid);
    s.lines = split(run.mid.ok ? run.clue : run.miss).concat(prize(run, 'mid'));
  } else if (run.clue) s.lines = split(run.clue);
  s.main = { act: 'walk', label: '接着走' };
  return s;
}

/** 真画面里的故事。v 是总控说的 {scene, step, focus};fromRun 是玩家那颗正文骰子的。
    回 {lines, mid, end, side, title, label, act}:act 交给总控(walk 是接着走) */
function tale(run, v, o) {
  const split = t => String(t || '').split('\n').filter(Boolean), t = { lines: [], mid: null, end: null, side: null, title: '', label: '', act: '' };
  if (v.scene === 'read') { // 原来的结局照讲;讲完收下
    t.title = o.name || '';
    t.lines = split(o.over).concat(prize(run, 'end'));
    t.act = v.step === 'text' ? 'ending-bottom' : 'memento';
    t.label = v.step === 'text' ? '往下看' : '收下';
    return t;
  }
  if (run.canRoll === 'end') { t.end = o.fromRun(run, { kind: 'end' }); return t; }
  t.mid = o.fromRun(run, { kind: 'mid', text: split(run.clue).join('') }); // 骰子跟在线索后面;没有线索就只有骰子
  if (!t.mid) t.lines = split(run.clue);
  else t.lines = prize(run, 'mid');
  const s = run.side;
  if (s) {
    const said = run.echo.filter(e => e.stop === 0);
    t.side = { title: s.title || '支线', lines: s.lines, gift: s.gift, state: s.done ? 'done' : 'idle', said, answer: said.length ? '' : s.reply || '' };
  }
  if (!run.canRoll && run.road.now && (!s || s.done)) { // 归零了还停在故事里,是作者写了去这一站的路上不弹恢复球:照样往前走
    t.act = 'walk';
    t.label = '接着走';
  }
  return t;
}

module.exports = { blankPlay, tale, view, press, after, finish };
