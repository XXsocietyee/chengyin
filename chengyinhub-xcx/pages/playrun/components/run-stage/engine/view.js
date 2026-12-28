'use strict';
// 流程状态 → 现在画什么。只读，不改状态。
const { hpName } = require('../../../core/hp.js');
const { SAY } = require('../../run-duel/engine/beat.js');

const SLOT = { mid: 'mid', end: 'end' };
const FIRST = 'first';
// remote 时要送到普通页面去演的
const VISIT = ['open', 'points', 'duel', 'ball', 'quiz', 'pet', 'ending', 'map', 'passport', 'book'];
// 恢复球在不在：自己一场，或者盖在还没做完的题上
const onBall = (s) => s.scene === 'ball' || (s.scene === 'quiz' && s.step === 'ball');
const HOLD = 300; // 判错了等心，最多这么久，等不到题照演
const STAR = 650; // 答对收好以后多久拼星，网页 feel.js:78
const sent = (s) => s.remote && VISIT.includes(s.scene);
// 每个子组件最多占几块画布；同屏加起来不超过两块。题开着时例外：碎心、拼星那两秒多一块；球盖在题上时多球和宠物两块（题要原样留着，不能拆）
const CANVAS = { 'run-duel': 2, 'run-open': 0, 'run-points': 0, 'run-ball': 1, 'run-pet': 1, 'run-pet-mode': 2, 'q-shell': 2, 'run-feel': 1, 'story-ending': 2, 'run-passport': 1, 'run-map': 1 };

const dieOf = (s) => (s.scene === 'duel' ? s.run[s.kind] : s.run.start);

// 逐项判题每一站各记一份进度，支线是 "0"；judge 只是最近判的那一站。
// core/contract.js（#551）合进来以后引用它的，这里删掉
const judgeSeq = (r, stop) => ((r.judges || {})[stop] || (r.judge && r.judge.stop === stop ? r.judge : { seq: 0 })).seq;

// 某一步做成了没有的记号：前后不一样就是做成了
const MARK = {
  start: (r) => !!r.start,
  points: (r) => !!r.stat,
  roll: (r, a) => !!r[a.at],
  reroll: (r, a) => (r[a.at] || {}).rerolls || !!(r[a.at] || {}).rerolled,
  nudge: (r, a) => (r[a.at] || {}).nudges || 0,
  accept: (r, a) => !!(r[a.at] && r[a.at].final),
  heal: (r) => `${r.heals.hp}-${r.heals.sta}`,
  deed: (r, a) => r.deeds.includes(a.stop),
  touch: (r, a) => (r.touched || []).some((t) => t.stop === a.stop),
  take: (r, a) => (r.items || []).some((i) => i.from === 'part' && i.stop === a.stop),
  side: (r) => (r.side ? r.side.tries : ''),
  check: (r, a) => judgeSeq(r, a.stop),
  hint: (r) => r.swaps,
  item: (r, a) => (r.items.find((i) => i.stop === a.stop && (i.from || '') === (a.from || '')) || {}).in,
};
const mark = (run, job) => String(MARK[job.op] ? MARK[job.op](run, job.args) : '');

const quiet = (run) => ((run.place || {}).quiet || []).includes(run.road.now);

// 现在该动的是谁
function focus(s) {
  const { scene, step, run } = s;
  if (s.notice && s.notice.btn) return 'notice';
  if (scene === 'off') return 'story';
  if (!run || s.away) return 'wait';
  if (s.back) return 'watch';
  if (s.flight) return 'wait';
  if (still(s)) return 'still';
  const die = scene === 'open' || scene === 'duel' ? dieOf(s) : null;
  if (scene === 'open') return step === 'after' ? (run.clue ? 'clue' : 'watch') : die ? 'watch' : 'die';
  if (scene === 'points') return run.stat ? 'watch' : 'points';
  if (scene === 'duel') return step === 'leave' || (die && die.final) ? 'watch' : die ? 'ask' : 'die';
  if (onBall(s)) return run.zero.length ? 'ball' : 'watch';
  if (scene === 'quiz') return step ? 'watch' : 'question';
  if (scene === 'pet') return 'pet';
  if (scene === 'map' || scene === 'book') return 'watch';
  if (scene === 'passport') return scene;
  if (scene === 'ending') return step === 'solo' ? 'watch' : 'memento';
  if (scene === 'read') return step === 'text' ? 'ending-text' : 'memento';
  if (run.zero.length && (s.feels.length || s.due || s.rest)) return 'watch';
  if (run.phase === 'ASK') return run.end ? 'end-die' : 'mid-die';
  if (run.zero.length && run.road.over) return 'end-die'; // 恢复球半路返回：再点骰子就先恢复
  if (run.canRoll) return `${run.canRoll}-die`;
  if (run.side && !run.side.done && !run.road.over) return 'side';
  return 'stop';
}

// 子组件坏了，给一个能继续的静态画面。开局和分点在这里也一步不少
function still(s) {
  const { scene, step, run, broken: b } = s;
  if (!run || s.away || s.back) return null;
  const stat = (v) => [{ k: 'hp', name: hpName(run), n: v.hp }, { k: 'sta', name: '体力', n: v.sta }, { k: 'luck', name: '幸运', n: v.luck }];
  if (sent(s)) return scene === 'open' ? { text: run.say.lead, btn: '掷', do: 'visit' } : { num: String(run.start.base), btn: '分点数', do: 'visit' };
  const over = (d) => ({ num: String(d.n), ok: d.ok, text: d.ok ? '过了' : '没过' });
  if (scene === 'open' && step !== 'after' && b['run-duel']) return run.start ? { ...over(run.start), btn: '继续', do: 'next' } : { text: run.say.lead, btn: '掷', do: 'start' };
  if (scene === 'open' && step === 'after' && b['run-open']) return { text: run.clue || '', num: String(run.start.base), btn: run.clue ? '收下' : '继续', do: 'next' };
  if (scene === 'points' && b['run-points'] && !run.stat) return { rows: stat(run.suggest), btn: '就这样分', do: 'points' };
  if (scene === 'duel' && step !== 'leave' && b['run-duel']) {
    const d = dieOf(s);
    if (!d) return { text: run.say[s.kind] || (s.kind === 'end' ? SAY.end : ''), btn: '掷', do: 'roll' };   // 作者没写结尾那句，就没有 say.end
    return { ...over(d), num: String(d.total), ...(d.final ? { btn: '继续', do: 'next' } : { ...(d.canReroll ? { btn: '再掷', do: 'reroll' } : { btn: '恢复', do: 'heal' }), btn2: '认了', do2: 'accept' }) };
  }
  if (onBall(s) && b['run-ball'] && run.zero.length) return { rows: stat(run.stat).filter((r) => run.zero.includes(r.k)), btn: '再试一次', do: 'heal' };
  if (scene === 'ending' && b['story-ending']) return { text: run.ending.lines.join('\n'), btn: '收下纪念', do: 'memento' };
  if (scene === 'passport' && b['run-passport']) return { num: run.card ? run.card.serial : '', ...(s.book && !s.shown ? { btn: '回到票夹', do: 'wallet' } : { btn: '再走一条线', do: 'again' }), btn2: '这一趟的记录', do2: 'record' };
  return null;
}

// 现在有哪些钟在走：到点了发 tick {key}。换了画面 key 就变，旧的自然作废
function timers(s) {
  const out = [];
  const add = (what, ms, more) => out.push({ key: `${what}:${s.visit}:${(more && more.id) || ''}`, ms, do: what, ...more });
  if (s.notice && s.notice.brief) add('notice', 2400, { id: s.notice.id });
  if (!s.run || sent(s)) return out;
  if (s.cast && !['open', 'points', 'duel'].includes(s.scene)) out.push({ key: 'freed', ms: 3000, do: 'freed' }); // 骰子早拆了，一直没说画布还了：不再等，路线图、护照照常备
  if (s.back) { add('leave', 600); return out; } // 按了返回：进来的倒放，演完落回故事
  if (s.scene === 'duel' && s.step === 'leave' && s.tale !== 'wait') add('leave', 460, { id: s.tale }); // 大骰子飞回正文里
  if (s.scene === 'quiz' && s.step === 'leave') add('leave', 640);
  if (s.scene === 'quiz' && s.step === 'back') add('gone', 900); // 外壳没说收完
  const f = playing(s);
  if (f) add('feel', 5000, { id: f.id });
  // 题一直没说坏掉、没说收好：不让它卡着。比外壳自己的兜底（6 秒、14 秒）长一点
  s.feels.filter((x) => !x.on).forEach((x) => add('free', x.type === 'lose' ? 6500 : 15000, { id: x.id }));
  if (s.hold) add('hold', HOLD, { id: s.hold.id });
  if (s.read === 'wait') add('star', s.reduced ? 0 : STAR);
  // 这两个跨画面，不跟着 visit 作废
  if (s.due && s.due.on) out.push({ key: `due:${s.due.id}`, ms: s.due.ms, do: 'due' });
  if (s.rest) out.push({ key: `rest:${s.rest}`, ms: 1700, do: 'rest' });
  // 回执已经到了，组件却迟迟不说演完：换静态画面
  const stuck = (part, ms) => { if (!s.broken[part]) add('stuck', ms, { part, id: part }); };
  const die = s.scene === 'open' || s.scene === 'duel' ? dieOf(s) : null;
  if (die && die.final && s.step === '') stuck('run-duel', 20000);
  if (s.scene === 'open' && s.step === 'after' && !s.run.clue) stuck('run-open', 12000);
  if (s.scene === 'points' && s.run.stat && !s.broken['run-points']) add('home', 8000);
  if (onBall(s) && !s.run.zero.length && !s.broken['run-ball']) add('home', 8000);
  if (s.scene === 'ending' && s.step === 'solo') stuck('story-ending', 30000);
  if (s.scene === 'map' && s.step !== 'over') stuck('run-map', 15000);
  if (s.scene === 'passport' && s.step) add('cover', s.step === 'in' ? 20000 : s.step === 'on' ? 6000 : s.last ? 320 : 2000, { id: s.step }); // 护照备着的时候一直盖着；备不好、地图一直没收完：不挡着。结局那一屏淡掉要 0.3 秒
  return out;
}

// 最后一颗停住了、算完了，接下去一定是结局
const lastDie = (s) => s.scene === 'duel' && s.kind === 'end' && !s.back && !!s.run && s.run.phase === 'DONE' && (s.landed || s.step === 'leave');

// 玩家写过话没有：有就先单写那一句。和 story-ending/model.js 的 fromRun 认的一样
const spoke = (run) => (run.echo || []).some((q) => q && +q.stop > 0 && q.text);

// 该演的那一件：排在前面、已经放行的
const playing = (s) => s.feels.find((f) => f.on) || null;

function parts(s) {
  const { scene, step, run, broken: b } = s;
  const list = [];
  const put = (name, data, more) => { if (!b[name]) list.push({ name, data: data || {}, ...more }); };
  const bump = s.kept && s.kept.ball ? { kept: s.kept.ball } : {}; // 撞到一半按了返回，再打开接着撞
  if (scene === 'open') {
    put('run-duel', { kind: FIRST });
    put('run-open', { step: step === 'after' ? 'after' : run.start || (s.flight && s.flight.op === 'start') ? 'roll' : 'lead' });
  } else if (scene === 'points') {
    put('run-duel', { kind: FIRST });
    put('run-points', s.kept && s.kept.points ? { kept: s.kept.points } : {}); // 拨到一半走了，再进来还在那儿
  } else if (scene === 'duel') {
    const early = s.bare && (s.tale === 'ink' || s.tale === 'last'); // 大骰子那块画布已经收掉，换这一屏的
    put('run-duel', { kind: s.kind, from: s.from, ...(s.tale ? { tale: s.tale } : null) }, early ? { cv: 1 } : null);
    if (early) put('story-ending', { part: s.tale === 'ink' ? 'solo' : 'last', resumed: false, soon: true }, { cv: 1 });
  }
  else if (scene === 'ball') { put('run-ball', s.what ? { ...bump, what: s.what } : bump); put('run-pet'); } else if (scene === 'quiz') {
    put('q-shell', { ...s.quiz, checkFail: s.fails }, { hidden: step === 'leave' || step === 'back' });
    if (step === 'ball') { put('run-ball', bump); put('run-pet'); }
    if (step === 'leave' && !s.back && !playing(s) && run.stat && !quiet(run)) put('run-pet'); // 成品图往回飞，它同时回到角落里（网页 run.css:25）；掉心、拼星还在演就等演完，同屏不多开一块画布
  }
  else if (scene === 'pet') put('run-pet-mode', { touchFail: s.touchFail || 0 });
  else if (scene === 'book') put('run-passport', { seen: true, open: true }); // 走到一半翻开看
  else if (scene === 'ending') put('story-ending', { part: step, resumed: s.resumed, soon: true }, s.warm && step === 'last' ? { cv: 1 } : null); // 字停住了，写字那块已经拆了，只剩小骰子
  // 结局最后一屏缩进最后一站，才撤；图画不出来就一直留到护照。护照在底下，图走着的时候停手（hush），停下来看全程再接着备
  else if (scene === 'map') { put('run-map'); if (s.last && (step !== 'over' || b['run-map'])) put('story-ending', { part: 'last', resumed: s.resumed }); if (s.book) put('run-passport', { wait: true, seen: false, hush: step !== 'over' }, { idle: true }); }
  // 地图停在看全程那一格，护照在底下备好了再收拢，一起放开
  else if (scene === 'passport') { put('run-passport', { wait: step === 'in', seen: !s.book, cover: !!step }); if (step && s.last) put('story-ending', { part: 'last', resumed: s.resumed }, { cv: 1 }); else if (step) put('run-map', step === 'out' ? { out: true } : {}); }
  else if (scene === 'story' && run.stat && !quiet(run)) put('run-pet');
  // 有图可走的，最后一颗停住就先备路线图；图好了、或者没有图，字停着的时候备护照。不露面、不接手指，轮到它了才放开
  if (s.map && s.book && !s.broken['run-map'] && run.phase === 'DONE' && (scene === 'read' || scene === 'ending' || lastDie(s))) put('run-map', { warm: true }, { idle: true });
  const set = s.warm && ((scene === 'ending' && step === 'last') || (scene === 'read' && step === 'over'));
  if (set && (!s.map || s.mapped || b['run-map'])) put('run-passport', { wait: true, seen: !s.book });
  else if (s.book && run.phase === 'DONE' && (scene === 'ending' || (scene === 'read' && step === 'text') || lastDie(s))) put('run-passport', { wait: true, seen: false, hush: true }, { idle: true });   // 分包先下着，还不动手
  // 题开着就一直挂着：剩一颗的那颗要一直跳到这道题做完。没有事的时候它不占画布
  const f = playing(s);
  if (scene === 'quiz' || f) put('run-feel', { ...(f && f.kit ? { kit: true } : null), event: f && { id: f.id, type: f.type, k: f.k, from: f.from, to: f.to }, over: scene !== 'quiz' || !!s.read, quiz: scene === 'quiz' }, { idle: !f });
  if (s.cast) list.forEach((p) => { if (p.name === 'run-map' || p.name === 'run-passport') p.data.hush = true; });   // 大骰子的画布还了，它们才动手：两块不叠着
  return list;
}

function view(s) {
  const list = s.run && s.scene !== 'off' && !sent(s) ? parts(s) : [];
  const f = focus(s);
  list.forEach((p) => { p.data = { ...p.data, focus: f, ...(s.back ? { back: true } : null) }; });
  return {
    scene: s.scene, step: s.step, kind: s.kind, focus: f, parts: list, still: s.run ? still(s) : null, notice: s.notice, tale: s.tale,
    mute: (lastDie(s) && s.step === 'leave' && s.tale !== 'text') || (s.scene === 'ending' && s.step === 'solo'), // 从最后一掷收场到单写的那句写完，顶上不露章名
    over: ['map', 'passport'].includes(s.scene), pet: s.lock || s.pet, wait: !!s.flight || (!s.run && !!s.reading), fails: s.fails, why: s.why, timers: timers(s),
    canvas: list.reduce((n, p) => n + (p.idle ? 0 : p.cv || (p.data.part === 'last' && s.scene === 'map' ? 1 : CANVAS[p.name])), 0),
  };
}

module.exports = { SLOT, VISIT, CANVAS, onBall, dieOf, mark, still, timers, view, lastDie, spoke };
