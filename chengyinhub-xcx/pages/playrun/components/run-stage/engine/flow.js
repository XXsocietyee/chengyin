'use strict';
// 一局的流程。纯函数：next(state, event) → { state, view, ask, tell }
//   view  现在该演什么（见 view.js）；ask 要问服务器的一件事 { id, op, args }，没有就是 null；tell 要告诉故事页的话 [{ type, payload }]
// 点数、输赢、生命、体力、幸运、结局版本一个都不算，全部照抄服务器给的 run。
// 事件：
//   begin {}                    开始，先读一局
//   run {run}                   服务器给了新的一份（晚到的、别处来的也走这里）
//   answer {id, res}            ask 的回话，res 就是 run-api 的 { ok, why, run, msg }
//   act {name, payload}         子组件要做的事；done {part, detail} 子组件演完了
//   page {name, payload}        故事页说的话，见 HOOK.md
//   press {on, do}              点了提示条（notice）或静态画面（still）上的按钮
//   broken {part}               子组件坏了；tick {key} view.timers 里的一条到点；online {} 网回来了
const { SLOT, VISIT, dieOf, mark, timers, still, view } = require('./view.js');
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k); // 老 iOS 没有 Object.hasOwn

const NOTE = {
  slow: '还没回来', net: '断网了', conflict: '刚才有别的操作', login: '登录过期了', update: '小程序要更新', refused: '没办成',
};
const TO_PAGE = ['kitaction', 'keep', 'up', 'fallback', 'hint', 'drift', 'overflow', 'share', 'share-failed', 'again', 'record', 'pet.take', 'pet.story', 'pet.hint', 'pet.say.tap'];
const SHOWS_STAT = ['story', 'quiz'];

// remote：这一页拿不到画布。要画布的几步自己不演，发一次 visit 把整份状态带给普通页面里的另一个总控，演完 resume 带回来
// taleDone：故事页记的「结局正文讲完没有」。false 是没讲完，重进先接着讲；不传直接到最后一屏
function create({ pet = 'peng', remote = false, taleDone } = {}) {
  return {
    run: null, seen: null, pet, lock: '', scene: 'boot', step: '', visit: 0, kind: '', from: null, want: null, quiz: null, resumed: false,
    n: 0, flight: null, queue: [], reading: 0, dirty: false, retry: null, fails: 0, reads: 0, why: '', notice: null, broken: {}, feels: [],
    remote, taleDone, away: false, parked: null, // 出去演了 | 玩家半路返回，等再点
  };
}

function go(s, scene, more) {
  s.visit += 1;
  Object.assign(s, { scene, step: '', kind: '', from: null, away: false, parked: null, back: false }, more);
  if (scene !== 'quiz') s.quiz = null;
  if (s.notice && !s.notice.btn) s.notice = null;
}

// 作者写了「去这几站的路上不弹」，就等下一站再弹；玩家自己要掷的时候照样先恢复
const ballDue = (s) => s.run.zero.length > 0 && (!!s.want || s.run.road.over || !((s.run.place || {}).noBall || []).includes(s.run.road.now));

// 照服务器的状态决定该在哪。杀掉重进、另一台手机改过、每一段演完，都从这里走
function home(s, first) {
  const { run } = s;
  if (run.phase === 'START') return go(s, 'open');
  if (run.phase === 'POINTS') return go(s, 'points');
  if (run.phase === 'ASK') return go(s, 'duel', { kind: run.end ? 'end' : 'mid', from: s.want ? s.want.from : null, want: null });
  if (run.phase === 'DONE' && first && s.taleDone === false) return go(s, 'read', { step: 'text', want: null, feels: [] });
  if (run.phase === 'DONE') return go(s, 'ending', { step: first ? 'last' : 'solo', resumed: !!first, want: null, feels: [] });
  if (!s.feels.length && ballDue(s)) return go(s, 'ball');
  if (s.want && !run.zero.length) {
    const { kind, from } = s.want;
    s.want = null;
    if (run.canRoll === kind) return go(s, 'duel', { kind, from });
    s.tell.push({ type: 'die-idle', payload: { kind } });
  }
  return go(s, 'story');
}

function turnOff(s) {
  if (s.scene !== 'off') s.tell.push({ type: 'off' });
  go(s, 'off', { notice: null, queue: [], want: null, feels: [], retry: null });
}

// 掉心、得幸运：只比较两份服务器给的数，不自己加减。掷骰、恢复球、宠物模式里各自会演，不重复
function noteFeels(s, was, run) {
  if (!was || !was.stat || !run.stat || s.broken['run-feel'] || !SHOWS_STAT.includes(s.scene)) return;
  const add = (type, k) => s.feels.push({ id: `${run.sessionId}-${run.stateVersion}-${k}`, type, k, from: was.stat[k], to: run.stat[k] });
  s.feels = s.feels.slice();
  if (run.stat.hp !== was.stat.hp) add(run.stat.hp < was.stat.hp ? 'lose' : 'gain', 'hp');
  if (run.stat.luck > was.stat.luck) add('gain', 'luck');
}

function take(s, run) {
  if (!run) return;
  if (s.away) { // 等的时候只留意有没有更新的，画面不动
    if (run.enabled && run.sessionId === s.run.sessionId && run.stateVersion > s.run.stateVersion) s.run = run;
    return;
  }
  if (!run.enabled) { s.run = null; turnOff(s); return; }
  let was = s.run;
  if (was && was.sessionId && run.sessionId && was.sessionId !== run.sessionId) { // 换了一局：从头来
    Object.assign(s, { lock: '', scene: 'boot', parked: null, want: null, quiz: null, feels: [], queue: [], retry: null, notice: null });
    was = null;
  }
  if (was && run.stateVersion < was.stateVersion) return; // 晚到的旧状态
  s.run = run;
  if (run.pet && !s.lock) s.lock = run.pet;
  const owed = s.notice && s.notice.owed;
  if (owed && mark(run, owed) !== owed.mark) s.notice = null; // 以为没成，其实成了
  noteFeels(s, was, run);
  if (s.scene === 'boot' || s.scene === 'off') home(s, true);
}

// 过去、回来时带的那一份：在途的请求带不走，到了那边先重读
const pack = (s) => ({ ...s, flight: null, queue: [], reading: 0, retry: null, notice: null, dirty: true, remote: false, away: false, parked: null });

// 玩家半路返回（或者要回故事页办事）：停下等玩家再点，不马上又送出去
function pullBack(s) {
  const { scene, step, kind, want, quiz, run } = s;
  const stay = { fresh: true }; // 以回来以后第一次重读到的为准，那之前、那一份没变，都不自己走
  if (scene === 'open' || scene === 'points') {
    if (run.stat) go(s, 'story'); // 其实已经分好了
    else {
      go(s, 'story', { parked: stay });
      s.tell.push({ type: 'die-idle', payload: { kind: 'start' } });
    }
  } else if (scene === 'ending' || scene === 'card') go(s, 'read', { step: scene === 'ending' && step === 'solo' ? 'text' : 'over' });
  else {
    go(s, 'story', { want: null, parked: stay });
    const at = scene === 'duel' ? !(run[kind] && run[kind].final) && kind : want && want.kind;
    if (at) s.tell.push({ type: 'die-idle', payload: { kind: at } });
    if (scene === 'quiz' && step !== 'leave') s.tell.push({ type: 'question-closed', payload: { stop: quiz.stop } });
    if (scene === 'pet') s.tell.push({ type: 'pet-done', payload: {} });
  }
}

// 玩到一半按了返回：每一屏都先演完退场再落到故事里，停着，不自己再开。掷出去的照算，回执到了也不弹
const IDLE = ['boot', 'story', 'read', 'off'];
const holding = (s) => !!s.parked && !!s.parked.hold && (s.run.phase !== 'PLAY' || s.run.road.now === s.parked.at);
function landed(s) {
  const { scene, kind, want, run } = s;
  if (scene === 'ending') { afterSolo(s); return; }
  if (scene === 'quiz') { s.tell.push({ type: 'question-closed', payload: { stop: s.quiz.stop } }); s.dirty = true; if (run.phase !== 'PLAY') { home(s); return; } }
  if (scene === 'pet') s.tell.push({ type: 'pet-done', payload: {} });
  go(s, 'story', { want: null, parked: { hold: true, at: run.road.now } });
  const at = scene === 'open' || scene === 'points' ? !run.stat && 'start' : scene === 'duel' ? !(run[kind] && run[kind].final) && kind : want && want.kind;
  if (at) s.tell.push({ type: 'die-idle', payload: { kind: at } });
}

function send(s, op, args) {
  const key = JSON.stringify([op, args]);
  if ([s.flight].concat(s.queue).some((q) => q && JSON.stringify([q.op, q.args]) === key)) return; // 连点
  s.queue = s.queue.concat({ op, args });
  s.notice = null;
}

function fail(s, job, res) {
  const { why } = res;
  if (why === 'off') { turnOff(s); return; }
  if (job.op === 'ask' && why === 'refused') { s.dirty = true; return; } // 问话照样聊，只是这句没有东西送
  const read = job.op === 'state';
  const held = !read && !['story', 'read'].includes(s.scene); // 手里的东西还在，再做一次就行，不另给按钮
  const n = { id: s.visit + '-' + job.id, why, text: (why === 'refused' && res.msg) || NOTE[why] || NOTE.refused, btn: '', do: '', owed: read ? null : job };
  s.why = why;
  if (!read || s.scene === 'open' || s.scene === 'duel') s.fails += 1; // run-duel 在等重读，没读到也要告诉它
  if (why === 'login') Object.assign(n, { btn: '重新登录', do: 'login' });
  else if (why === 'update') Object.assign(n, { btn: '更新', do: 'update' });
  else if (why === 'slow' || why === 'net') { if (!held) Object.assign(n, { btn: '再试一次', do: read ? 'reread' : 'retry' }); }
  else if (read) Object.assign(n, { btn: '返回', do: 'leave' });
  else { n.brief = true; s.dirty = true; }
  s.notice = n;
}

const quit = (s) => Object.assign(s, { step: 'leave', back: true, feels: [] });
const endQuiz = (s) => { s.dirty = true; home(s); };
const afterSolo = (s) => {
  go(s, 'read', { step: 'text' }); // 故事页讲结局：照讲，或者换成 lines 里最后一屏放不下的那几段。讲完说一声 ending-bottom
};

const DONE = {
  'run-duel'(s, d) {
    if (s.scene === 'open' && s.step !== 'after' && s.run.start) {
      if (d.resumed) home(s); else s.step = 'after';
    } else if (s.scene === 'duel') {
      const die = dieOf(s);
      if (die && die.final) s.step = 'leave';
      else if (d.blocked || d.off) { s.dirty = true; s.step = 'leave'; }
    }
  },
  'run-open'(s) { if (s.scene === 'open' && s.step === 'after') home(s); },
  'run-points'(s) { if (s.scene === 'points' && !s.back && s.run.stat) home(s); },
  'run-ball'(s) { if (s.scene !== 'ball' || s.back) return; if (s.run.zero.length) s.dirty = true; else home(s); },
  'q-shell'(s, d) {
    if (s.scene !== 'quiz' || s.step === 'leave') return;
    s.tell.push({ type: 'question-done', payload: { stop: s.quiz.stop, ...d } });
    s.dirty = true;
    s.step = 'leave'; // 成品图飞回故事里，飞完再拆
  },
  'run-pet-mode'(s, d) { if (s.scene === 'pet' && !s.back) { s.tell.push({ type: 'pet-done', payload: d }); home(s); } },
  'story-ending'(s) { if (s.scene === 'ending' && s.step === 'solo') afterSolo(s); },
  'run-feel'(s, d) { s.feels = s.feels.filter((f) => f.id !== d.id); },
};

const ACT = {
  start: (s) => send(s, 'start', { pet: s.pet }),
  points: (s, p) => send(s, 'points', { hp: p.hp, sta: p.sta, luck: p.luck }),
  roll: (s, p) => send(s, 'roll', { at: p.at }),
  reroll: (s, p) => send(s, 'reroll', { at: p.at }),
  accept: (s, p) => send(s, 'accept', { at: p.at }),
  heal: (s, p) => send(s, 'heal', { what: p.what }),
  check: (s, p) => send(s, 'check', { stop: p.stop, payload: p.payload }),
  side: (s, p) => send(s, 'side', { payload: p }),
  'pet.play': (s, p) => send(s, 'deed', { stop: p.stop }),
  // 问了一句：这一句带不带东西由服务器说
  'pet.ask': (s, p) => send(s, 'ask', { stop: p.stop, i: p.i }),
  refresh: (s) => { s.dirty = true; },
  close: (s) => { if (s.scene === 'quiz' && s.step !== 'leave') quit(s); }, // 题里左上角
  memento: (s) => { if (s.run.phase === 'DONE' && ['ending', 'read'].includes(s.scene)) go(s, 'card'); },
  'pet.tap': (s) => { if (s.scene === 'story' && s.run.stat && !s.broken['run-pet-mode']) go(s, 'pet', { feels: [] }); },
};

const PAGE = {
  // 正文里的小骰子点了
  'open-roll'(s, { kind, from }) {
    if (kind === 'start' && s.scene === 'story' && ['START', 'POINTS'].includes(s.run.phase)) { home(s); return; }   // 开局半路回了故事，接着掷
    if (s.scene !== 'story' || !SLOT[kind]) { s.tell.push({ type: 'die-idle', payload: { kind } }); return; }
    if (!s.run.zero.length && s.run.canRoll !== kind) s.dirty = true;
    Object.assign(s, { want: { kind, from: from || null }, feels: [] });
    home(s);
  },
  // 打开一道题；支线的题 stop=0，题面在 run.side.question
  question(s, p) {
    const { side } = s.run;
    if (s.scene !== 'story' || !s.run.stat || (p.stop === 0 && !(side && side.question && !side.done))) { s.tell.push({ type: 'question-closed', payload: { stop: p.stop } }); return; }
    if (s.broken['q-shell']) { s.tell.push({ type: 'question-fallback', payload: { stop: p.stop } }); return; }
    go(s, 'quiz', { quiz: p, feels: [] });
  },
  'question-update'(s, p) { if (s.scene === 'quiz') s.quiz = { ...s.quiz, ...p }; },
  // 页面自己换题、换回旧面板：立刻关，不演
  'question-close'(s) { if (s.scene === 'quiz' && s.step !== 'leave') { s.tell.push({ type: 'question-closed', payload: { stop: s.quiz.stop } }); endQuiz(s); } },
  stopped: (s) => { s.dirty = true; }, // 走完一站、答错、看了提示：现有接口改过这一局，重读
  'pet-open': (s) => ACT['pet.tap'](s),
  'mid-seen'(s) { if (s.scene === 'story' && s.run.canRoll === 'mid') s.tell.push({ type: 'pet-say', payload: { text: s.run.say.mid } }); },
  'ending-bottom'(s) { if (s.scene === 'read' && s.step === 'text') go(s, 'ending', { step: 'last' }); },
  memento: (s) => ACT.memento(s),
  // 左上角、左边缘侧滑、安卓返回键都走这里
  back(s) {
    if (s.scene === 'card' || (s.scene === 'ending' && s.step === 'last')) go(s, 'read', { step: 'over' });
    else if (s.scene === 'quiz') ACT.close(s);
    else if (!IDLE.includes(s.scene) && s.step !== 'leave') quit(s);
  },
  act: (s, p) => send(s, p.op, p.args), // 故事页自己的几件：hint {stop}、item {do, stop}
};

const PRESS = {
  visit: (s) => { s.parked = null; },
  reread: (s) => { s.notice = null; s.dirty = true; },
  retry(s) { s.retry = s.notice.owed; s.notice = null; s.dirty = true; }, // 先重读，确实没做成才再发同一份
  login: (s) => { s.notice = null; s.dirty = true; s.tell.push({ type: 'login' }); },
  update: (s) => { s.tell.push({ type: 'update' }); },
  leave: (s) => { s.tell.push({ type: 'leave' }); },
  // 下面是静态画面上的
  start: (s) => ACT.start(s),
  roll: (s) => send(s, 'roll', { at: s.kind }),
  reroll: (s) => send(s, 'reroll', { at: s.kind }),
  accept: (s) => send(s, 'accept', { at: s.kind }),
  points: (s) => send(s, 'points', { ...s.run.suggest }),
  heal: (s) => send(s, 'heal', { what: s.run.zero.length > 1 ? 'all' : s.run.zero[0] }),
  memento: (s) => ACT.memento(s),
  back: (s) => PAGE.back(s),
  again: (s) => { s.tell.push({ type: 'again' }); },
  next(s) { if (s.scene === 'open' && s.step !== 'after') s.step = 'after'; else home(s); },
};

const TICK = {
  notice: (s) => { s.notice = null; },
  leave: (s) => (s.back ? landed(s) : home(s)),
  feel: (s) => { s.feels = s.feels.slice(1); },
  stuck: (s, t) => { s.broken = { ...s.broken, [t.part]: true }; },
  home: (s) => home(s),
};

const ON = {
  begin(s) { s.dirty = true; },
  run(s, e) { take(s, e.run); },
  answer(s, { id, res }) {
    const job = s.flight && s.flight.id === id ? s.flight : s.reading === id ? { id, op: 'state' } : null;
    if (job === s.flight) s.flight = null; else if (job) s.reading = 0;
    take(s, res.run);
    if (job && job.op === 'state' && res.ok) s.reads += 1;
    if (!job) return; // 同一份回执来第二次
    const again = job.op === 'state' ? s.retry : null;
    if (again) s.retry = null;
    if (job.op === 'state' && res.ok && s.parked && s.parked.fresh && s.run) s.parked = { ver: s.run.stateVersion };
    if (!res.ok) { fail(s, again ? { ...again, id } : job, res); return; }
    if (s.notice && (job.op !== 'state' || s.notice.do === 'reread')) s.notice = null;
    if (again && s.run && mark(s.run, again) === again.mark) send(s, again.op, again.args);
  },
  act(s, { name, payload }) {
    if (s.back && name !== 'keep') return; // 正往回走，手上的不算
    if (TO_PAGE.includes(name)) s.tell.push({ type: name, payload: payload || {} });
    else if (s.run && has(ACT, name)) ACT[name](s, payload || {});
  },
  done(s, { part, detail }) { if (s.run && DONE[part]) DONE[part](s, detail || {}); },
  page(s, { name, payload }) { if (s.run && !s.away && has(PAGE, name)) PAGE[name](s, payload || {}); },
  // 普通页面演完带回来的
  resume(s, { state }) {
    const mine = s.run;
    Object.assign(s, pack(state), { remote: s.remote });
    take(s, mine); // 这边等的时候读到了更新的，以新的为准
    if (s.run && VISIT.includes(s.scene)) pullBack(s);
  },
  press(s, e) {
    const from = e.on === 'notice' ? s.notice : still(s);
    if (from && (from.do === e.do || from.do2 === e.do)) PRESS[e.do](s);
  },
  broken(s, { part }) { s.broken = { ...s.broken, [part]: true }; },
  tick(s, { key }) { const t = timers(s).find((x) => x.key === key); if (t) TICK[t.do](s, t); },
  online(s) {
    if (s.away) return;
    const n = s.notice;
    if (n && (n.why === 'net' || n.why === 'slow') && n.btn) PRESS[n.do](s); else if (s.run) s.dirty = true;
  },
};

// 不用等谁点，自己就该往下走的
function settle(s) {
  if (!s.run || s.away) return;
  const { broken: b, run } = s;
  if (b['run-feel']) s.feels = [];
  if (s.scene === 'quiz' && s.step !== 'leave' && b['q-shell']) {
    s.tell.push({ type: 'question-fallback', payload: { stop: s.quiz.stop } });
    endQuiz(s);
  }
  if ((s.scene === 'pet' && b['run-pet-mode']) || (s.scene === 'points' && b['run-points'] && run.stat) || (s.scene === 'ball' && b['run-ball'] && !run.zero.length)) home(s);
  if (s.back) return;
  const wait = holding(s) || s.parked && (s.parked.fresh || s.parked.ver === run.stateVersion); // 玩家刚从这一步返回
  if (s.scene === 'story' && wait && run.phase === 'DONE') go(s, 'read', { step: 'text' }); // 结尾其实掷完了
  if (s.scene === 'story' && !wait && (run.phase !== 'PLAY' || (!s.feels.length && ballDue(s)))) home(s);
  if (s.scene === 'ending' && s.step === 'solo' && (b['story-ending'] || !run.echo.length)) afterSolo(s); // 没写过话，没有第一屏
}

// 一次只问一件：先办玩家的事，再重读
function pump(s) {
  if (s.flight || s.away) return null;
  if (s.queue.length) {
    const { op, args } = s.queue[0];
    s.n += 1;
    s.queue = s.queue.slice(1);
    s.flight = { id: s.n, op, args, mark: s.run ? mark(s.run, { op, args }) : '' };
    return { id: s.n, op, args };
  }
  if (!s.dirty || s.reading) return null;
  s.n += 1;
  Object.assign(s, { dirty: false, reading: s.n });
  return { id: s.n, op: 'state', args: { pet: s.pet } };
}

function next(state, event) {
  const s = { ...state, tell: [] };
  if (has(ON, event.type)) ON[event.type](s, event);
  settle(s);
  const out = s.remote && s.run && VISIT.includes(s.scene) && !s.away && !s.parked;
  if (out) s.away = true;
  const ask = pump(s);
  // 掷骰还没演完，故事页先看旧的那一份，免得正文里提前露出点数
  if (s.run && (!s.seen || !['open', 'points', 'duel'].includes(s.scene))) s.seen = s.run;
  const { tell, ...rest } = s;
  if (out) tell.push({ type: 'visit', payload: { state: pack(rest) } });
  return { state: rest, view: view(rest), ask, tell };
}

module.exports = { create, next, pack, NOTE };
