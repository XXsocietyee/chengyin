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
//   seen {what}                 stop 骰子停住了；题里演到哪了：wrong 东西坏掉的那一下，read 收好、开始读回复，clean 这一次打开里有对错、答对了、一次没错
//   broken {part}               子组件坏了；tick {key} view.timers 里的一条到点；online {} 网回来了
const { SLOT, VISIT, onBall, dieOf, mark, timers, still, view, lastDie, spoke } = require('./view.js');
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k); // 老 iOS 没有 Object.hasOwn

const NOTE = {
  ending: '结局还没拿到',
  slow: '还没回来', net: '断网了', conflict: '刚才有别的操作', login: '登录过期了', update: '小程序要更新', refused: '没办成',
};
const TO_PAGE = ['kitaction', 'ink', 'read', 'up', 'written', 'fallback', 'hint', 'drift', 'overflow', 'share', 'save', 'share-failed', 'again', 'record', 'pet.take', 'pet.story', 'pet.hint', 'pet.say.tap'];
const SHOWS_STAT = ['story', 'quiz'];
// 恢复球什么时候来，照网页：心归零先过 900（proto/run/src/base.html:8449），那时还在题里再等 1900，不在（或减弱动态）再等 500；体力从点「继续」起 1700（ball.js:80）
const WAIT_BALL = { zero: 900, quiz: 1900, hp: 500, sta: 3800 };   // sta：站上那枚印落下、盖好、飞走要三秒多，走完球再来

// remote：这一页拿不到画布。要画布的几步自己不演，发一次 visit 把整份状态带给普通页面里的另一个总控，演完 resume 带回来
// taleDone：故事页记的「结局正文讲完没有」。false 是没讲完，重进先接着讲；不传直接到最后一屏
// reduced：减弱动态，只影响等多久
// home：从票夹「查看记录」直接来看护照的，合上就回票夹，不回故事
// book：护照。true 没看过，结局讲完接着演；false 看过了，走完的重进直接是翻开、盖好章的那一页；不传当看过，但照样从结局进
function create({ pet = 'peng', remote = false, taleDone, reduced = false, book = null, map = false, home = false } = {}) {
  return {
    run: null, seen: null, pet, lock: '', scene: 'boot', step: '', visit: 0, kind: '', from: null, want: null, quiz: null, resumed: false,
    n: 0, flight: null, queue: [], reading: 0, dirty: false, retry: null, fails: 0, reads: 0, why: '', notice: null, broken: {}, feels: [],
    due: null, rest: '', hold: null, rested: false, hurt: '', read: '', clean: false, gave: '', reduced, // 归零了等多久来球 | 刚做完题，体力的球先等着 | 判错的题，等心一起演 | 题里的东西坏没坏 | 题读到哪、是不是一次答对 | 哪一站的星先演过了
    remote, taleDone, book, map: !!map, home: !!home, shown: false, warm: false, mapped: false, landed: false, tale: '', early: false, bare: false, sung: false, last: false, away: false, parked: null, // 路线图备好了（或者备不好） | 骰子停住了 | 收场以后接哪一屏，见 bow | 故事页会提前铺结局、铺好了说一声；别处（作者试玩、普通页面那一份）不会，就不等 | 大骰子那块画布收掉了 | 收场时那一屏就说演完了 | 结局最后一屏还留着，等下一屏的第一格 | 出去演了 | 玩家半路返回，等再点
  };
}

const DICE = ['open', 'points', 'duel']; // 有大骰子的几场。cast：它那块画布还占着，说了 die-canvas-freed 才算还
// 等着题里那一下的，放行
function free(s, which) {
  const hit = (f) => !f.on && which(f);
  if (!s.feels.some(hit)) return false;
  s.feels = s.feels.map((f) => (hit(f) ? { ...f, on: true } : f));
  if (s.due && !s.feels.some((f) => !f.on && f.type === 'lose')) s.due = { ...s.due, on: true };
  return true;
}

function go(s, scene, more) {
  s.visit += 1;
  s.kitTurn = null;
  Object.assign(s, { scene, step: '', kind: '', what: '', from: null, away: false, parked: null, back: false }, more);
  Object.assign(s, { hurt: '', read: '', clean: false, rested: false, hold: null, landed: false, tale: '', bare: false, sung: false });
  if (DICE.includes(scene)) s.cast = true;
  if (scene === 'passport' && !s.run.card) s.dirty = true; // 编号、日期还没到：先出空页，再要一次
  if (scene !== 'quiz') { s.quiz = null; free(s, () => true); }
  if (scene !== 'quiz' && scene !== 'story') Object.assign(s, { due: null, rest: '' });
  if (s.notice && !s.notice.btn) s.notice = null;
}

// 作者写了「去这几站的路上不弹」，就等下一站再弹；玩家自己要掷的时候照样先恢复
// 故事里的体力恢复只从背包或玩家主动掷骰进入，不抢徽章和正文。
// 路上体力空了由玩家自己去背包补；站都走完了还空着，结尾那颗掷不了，就得把球带出来，不然人停在「本章走完」不知道该做什么
const manual = (s) => s.manualSta && !s.run.road.over && s.run.zero.includes('sta') && !s.run.zero.includes('hp');
const ballDue = (s) => s.run.zero.length > 0 && (s.want || (!manual(s) && !s.kitTurn)) && (!!s.want || s.run.road.over || !((s.run.place || {}).noBall || []).includes(s.run.road.now));

// 照服务器的状态决定该在哪。杀掉重进、另一台手机改过、每一段演完，都从这里走
function home(s, first) {
  const { run } = s;
  if (run.phase === 'START') return go(s, 'open');
  if (run.phase === 'POINTS') return go(s, 'points');
  if (run.phase === 'ASK') return go(s, 'duel', { kind: run.end ? 'end' : 'mid', from: s.want ? s.want.from : null, want: null });
  if (run.phase === 'DONE') {
    s.want = null; s.feels = [];
    if (first && s.taleDone === false) return go(s, 'read', { step: 'text' });
    if (first && s.book === false) return go(s, 'passport');
    return go(s, 'ending', { step: first ? 'last' : 'solo', resumed: !!first });
  }
  if (ballDue(s) && (s.want || !(s.due || s.rest))) return go(s, 'ball');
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

// 网页在题收好那一刻就拼星（feel.js:78），数是到站才加的；服务器也是点了「继续」、到站才给。照网页先演，回来的那一份不再演第二遍。
// 已经给了的（支线、别处来的）放行那一件就行。满着的照样亮一下
function star(s) {
  s.read = 'open';
  if (free(s, (f) => f.k === 'luck') || !s.clean || s.step === 'leave' || s.step === 'back') return;
  const { run } = s, { stop } = s.quiz, from = run.stat.luck;
  s.gave = String(stop);
  s.feels = s.feels.concat({ id: `${run.sessionId}-${s.visit}-${stop}-star`, type: 'gain', k: 'luck', from, to: Math.min((run.caps || {}).luck || from, from + 1), on: true });
}
// 先演过的那颗，服务器给到了没有
function given(s, run) {
  if (!s.gave) return false;
  const done = s.gave === '0' ? !!(run.side && run.side.done) : (run.answers || []).some((a) => String(a.stop) === s.gave);
  if (done) s.gave = '';
  return done;
}

// 整份交的题，判定的回话里没有这一局的心，要再读一次才知道。判错的那一份先不给题，马上去读，读回来两样一起给，坏掉和掉心就是同一刻
const missed = (was, kit) => !kit.passed && !kit.solved && (Number(kit.attempts) || 0) > (Number((was || {}).attempts) || 0);
const here = (s) => s.feels.some((f) => f.type === 'lose' && !f.on);
function update(s, p) {
  const { kit, ...rest } = p, { hold } = s;
  if (!kit) { s.quiz = { ...s.quiz, ...p }; return; }
  const same = hold && !missed(hold.kit, kit) && !kit.passed && !kit.solved; // 等着的时候同一份又给了一遍：接着等，不重新数
  if (same || (missed(s.quiz.kit, kit) && s.run.stat && !here(s))) {
    s.quiz = { ...s.quiz, ...rest };
    s.hold = { id: same ? hold.id : `${s.visit}-${s.n}`, kit, n: same ? hold.n : s.n };
    if (!same) s.dirty = true;
  } else { s.hold = null; s.quiz = { ...s.quiz, ...p }; }
}
function letGo(s) {
  if (s.hold && s.quiz) s.quiz = { ...s.quiz, kit: s.hold.kit };
  s.hold = null;
}

// 掉心、得幸运：只比较两份服务器给的数，不自己加减。掷骰、恢复球、宠物模式里各自会演，不重复
// 玩法判错、掷骰状态可先后到。两份都到了才演一次，不在客户端扣血。
function kitLoss(s) {
  const t = s.kitTurn, r = s.run;
  if (!t || t.phase !== 'wrong' || s.broken['run-feel'] || r.road.now !== t.stop ||
      !(r.stateVersion > t.version) || !(r.stat.hp < t.hp)) return;
  s.kitTurn = { ...t, phase: 'shown' };
  s.feels = s.feels.concat({ id: r.sessionId + '-' + r.stateVersion + '-hp', k: 'hp', type: 'lose',
    from: t.hp, to: r.stat.hp, on: true, kit: true });
}
function noteFeels(s, was, run) {
  if (!was || !was.stat || !run.stat || s.broken['run-feel'] || !SHOWS_STAT.includes(s.scene) || s.step === 'ball') return;
  const quiz = s.scene === 'quiz' && s.step !== 'leave';
  // 题开着：掉心等东西真的坏掉那一下，得星等收好以后 650 毫秒（网页 feel.js:78）
  const on = (type, k) => !quiz || (type === 'lose' ? !!s.hurt : k !== 'luck' || s.read === 'open');
  const add = (type, k) => s.feels.push({ id: `${run.sessionId}-${run.stateVersion}-${k}`, type, k, from: was.stat[k], to: run.stat[k], on: on(type, k) });
  s.feels = s.feels.slice();
  if (s.kitTurn && s.scene === 'story' && run.stat.hp < was.stat.hp) kitLoss(s);
  else if (run.stat.hp !== was.stat.hp) add(run.stat.hp < was.stat.hp ? 'lose' : 'gain', 'hp');
  const shown = given(s, run) ? 1 : 0;
  if (run.stat.luck > was.stat.luck + shown) add('gain', 'luck');
}

// 归零了：先让碎心、收题演完，到点再来球。重进、玩家自己要掷的不等
function noteZero(s, was, run) {
  const now = (k) => run.zero.includes(k) && !!was && !!was.stat && !was.zero.includes(k);
  if (s.due && !run.zero.includes(s.due.k)) s.due = null;
  if (!SHOWS_STAT.includes(s.scene) || s.step === 'ball') return;
  const due = (k, ms, on) => { s.due = { id: `${run.stateVersion}-${k}`, k, ms, on }; };
  if (manual(s) || s.kitTurn) return;
  const quiz = s.scene === 'quiz';
  if (now('hp')) due('hp', WAIT_BALL.zero, !s.feels.some((f) => !f.on && f.type === 'lose'));
  else if (now('sta') && !quiz && !s.due && !s.rest && !s.rested) due('sta', WAIT_BALL.sta, true); // 从题里出来的，钟在点「继续」时已经走了
}

function take(s, run) {
  if (!run) return;
  const { sessionId, enabled, end, ending } = run, old = s.run && s.run.sessionId;
  const changed = old && sessionId && old !== sessionId;
  if (enabled && s.run && !changed && run.stateVersion < s.run.stateVersion) return;
  if (enabled && run.phase === 'DONE') {
    s.queue = s.queue.filter((q) => !q.args || q.args.at !== 'end');
    if (!sessionId || !end || end.final !== true || !ending || !Array.isArray(ending.lines)) {
      s.retry = null; s.missingEnd = true;
      fail(s, { op: 'state', id: s.n }, { why: 'ending' });
      return false;
    }
  }
  s.missingEnd = false;
  if (s.notice && s.notice.why === 'ending') s.notice = null;
  if (s.away) { // 等的时候只留意有没有更新的，画面不动
    if (enabled && sessionId === old && run.stateVersion > s.run.stateVersion) s.run = run;
    return;
  }
  if (!enabled) { s.run = null; turnOff(s); return; }
  let was = s.run;
  if (changed) { // 换了一局：从头来
    if (s.taleDone != null) s.taleDone = false;
    Object.assign(s, { lock: '', scene: 'boot', parked: null, want: null, quiz: null, feels: [], queue: [], retry: null, notice: null, due: null, rest: '', warm: false, mapped: false, shown: false, ...(s.book === false ? { book: true } : null) });
    was = null;
  }
  s.run = run;
  if (s.hold && was && was.stat && run.stat && run.stat.hp < was.stat.hp) letGo(s); // 别处先带来了
  if (run.pet && !s.lock) s.lock = run.pet;
  const owed = s.notice && s.notice.owed;
  if (owed && mark(run, owed) !== owed.mark) s.notice = null; // 以为没成，其实成了
  noteFeels(s, was, run);
  if (s.kitTurn && s.kitTurn.stop !== run.road.now) {
    s.kitTurn = null;
    s.feels = s.feels.filter(f => !f.kit);
  }
  noteZero(s, was, run);
  if (s.scene === 'boot' || s.scene === 'off') home(s, true);
  if (s.pendingTake === s.visit) ACT.memento(s);
}

// 过去、回来时带的那一份：在途的请求带不走，到了那边先重读
const pack = (s) => ({ ...s, flight: null, queue: [], reading: 0, retry: null, notice: null, dirty: true, remote: false, away: false, parked: null, early: false, cast: false });

// 玩家半路返回（或者要回故事页办事）：停下等玩家再点，不马上又送出去
function pullBack(s, left) {
  const { scene, step, kind, want, quiz, run } = s;
  const stay = { fresh: true }; // 以回来以后第一次重读到的为准，那之前、那一份没变，都不自己走
  if (scene === 'open' || scene === 'points') {
    if (run.stat) go(s, 'story'); // 其实已经分好了
    else {
      s.parked = stay;
      if (left) s.tell.push({ type: 'leave' });
    }
  } else if (['ending', 'map', 'passport'].includes(scene)) go(s, 'read', { step: scene === 'ending' && step === 'solo' ? 'text' : 'over' });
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
const OPENING = ['open', 'points']; // 还没到正文，没有故事可回：故事页自己问要不要离开
const holding = (s) => !!s.parked && !!s.parked.hold && (s.run.phase !== 'PLAY' || s.run.road.now === s.parked.at);
function landed(s) {
  const { scene, kind, want, run } = s;
  if (scene === 'ending') { afterSolo(s); return; }
  if (scene === 'pet') s.tell.push({ type: 'pet-done', payload: {} });
  go(s, 'story', { want: null, parked: { hold: true, at: run.road.now } });
  const at = scene === 'duel' ? !(run[kind] && run[kind].final) && kind : want && want.kind;
  if (at) s.tell.push({ type: 'die-idle', payload: { kind: at } });
}

function send(s, op, args) {
  if (args && args.at === 'end' && (s.run.phase === 'DONE' || s.missingEnd)) return;
  const key = JSON.stringify([op, args]);
  if ([s.flight].concat(s.queue).some((q) => q && JSON.stringify([q.op, q.args]) === key)) return; // 连点
  s.queue = s.queue.concat({ op, args });
  s.notice = null;
}

function fail(s, job, res) {
  const { why } = res;
  if (job.op === 'touch') s.touchFail = (s.touchFail || 0) + 1; // 宠物模式里那颗星飞回去
  if (why === 'off') { turnOff(s); return; }
  if (job.op === 'take') { s.lost = why === 'refused' ? 0 : job.args.stop; return; } // 「获得」已经弹了：不打断，网好了再补发一次
  if (job.op === 'ask' && why === 'refused') { s.dirty = true; return; } // 问话照样聊，只是这句没有东西送
  const read = job.op === 'state';
  const held = !read && !['story', 'read'].includes(s.scene); // 手里的东西还在，再做一次就行，不另给按钮
  const n = { id: s.visit + '-' + job.id, why, text: (why === 'refused' && res.msg) || NOTE[why] || NOTE.refused, btn: '', do: '', owed: read ? null : job };
  s.why = why;
  if (!read || s.scene === 'open' || s.scene === 'duel') s.fails += 1; // run-duel 在等重读，没读到也要告诉它
  if (why === 'login') Object.assign(n, { btn: '重新登录', do: 'login' });
  else if (why === 'update') Object.assign(n, { btn: '更新', do: 'update' });
  else if (why === 'slow' || why === 'net' || why === 'ending') { if (!held) Object.assign(n, { btn: '再试一次', do: read ? 'reread' : 'retry' }); }
  else if (read) Object.assign(n, { btn: '返回', do: 'leave' });
  else { n.brief = true; s.dirty = true; }
  s.notice = n;
}

const quit = (s) => Object.assign(s, { step: 'leave', back: true, feels: [] });
const endQuiz = (s) => { s.dirty = true; home(s); };
const shutQuiz = (s) => { if (s.scene === 'quiz' && s.step !== 'leave') { s.tell.push({ type: 'question-closed', payload: { stop: s.quiz.stop } }); endQuiz(s); } };
const afterSolo = (s) => {
  go(s, 'read', { step: 'text' }); // 故事页讲结局：照讲，或者换成 lines 里最后一屏放不下的那几段。讲完说一声 ending-bottom
};

// 最后一掷收场，后面接结局，中间不空一屏：
//   ink 写过话，先把那句写出来：大骰子一收掉就挂上（同屏还是两块画布）   wait 没写过话，等故事页把结局那一章铺好，骰子留着慢慢收
//   text 铺好了，照常收场   last 没有结局那一章，直接最后一屏，和 ink 一样提前挂
// 减弱动态写过话的照旧：收完再出
function bow(s) { if (lastDie(s) && !s.broken['story-ending']) s.tale = !spoke(s.run) ? (s.early ? 'wait' : '') : s.reduced ? '' : 'ink'; }
function bowed(s) {
  const { tale, sung } = s;
  if (tale === 'text') go(s, 'read', { step: 'text' });
  else if (tale === 'last') go(s, 'ending', { step: 'last' });
  else home(s);
  if (sung) DONE['story-ending'](s);
}

// 路线图走完了、画不出来：接着去哪由故事页定，见 play-order.js
const mapped = (s) => { s.step = 'over'; s.tell.push({ type: 'map-done', payload: {} }); };

// 球可以盖在还没做完的题上（scene 仍是 quiz，step 是 ball）：题一直挂着，补完把题露出来
const ballOver = (s) => { if (s.scene === 'quiz') s.step = ''; else home(s); };

const DONE = {
  'run-duel'(s, d) {
    if (s.scene === 'open' && s.step !== 'after' && s.run.start) {
      if (d.resumed) home(s); else s.step = 'after';
    } else if (s.scene === 'duel' && s.step !== 'leave') {
      const die = dieOf(s);
      if (die && die.final) { s.step = 'leave'; bow(s); }
      else if (d.blocked || d.off) { s.dirty = true; s.step = 'leave'; }
    }
  },
  'run-open'(s) { if (s.scene === 'open' && s.step === 'after') home(s); },
  'run-points'(s) { if (s.scene === 'points' && s.run.stat) { if (s.stay) s.step = 'stay'; else home(s); } },
  'run-ball'(s) { if (!onBall(s) || s.back) return; if (s.run.zero.length) s.dirty = true; else ballOver(s); },
  'q-shell'(s, d) {
    if (s.scene !== 'quiz' || s.step) return;
    s.tell.push({ type: 'question-done', payload: { stop: s.quiz.stop, ...d } });
    s.dirty = true;
    if (!s.manualSta) s.rest = String(s.visit);
    s.step = 'leave'; // 成品图飞回故事里，飞完再拆
  },
  'run-pet-mode'(s, d) { if (s.scene === 'pet' && !s.back) { s.tell.push({ type: 'pet-done', payload: d }); home(s); } },
  'story-ending'(s) { if (s.tale) s.sung = true; if (s.scene !== 'ending') return; if (s.step === 'solo') afterSolo(s); else if (s.book && s.run.card && !s.broken['run-passport']) s.warm = true; }, // 最后一屏的字停住了，在底下备护照
  'run-feel'(s, d) { s.feels = s.feels.filter((f) => f.id !== d.id); },
  'run-map'(s) { if (s.scene === 'map' && s.step !== 'over') mapped(s); },
  'run-passport'(s) { if (s.scene === 'passport') { s.shown = true; s.tell.push({ type: 'passport-done', payload: {} }); } },
};
const shut = (s) => { if (s.shown) Object.assign(s, { book: false, shown: false }); go(s, 'read', { step: 'over' }); };   // 合上回故事。演完过一遍的，再开就是看过的

// 走到一半翻开的护照合上：故事停在原来那一行，先前搁着的事照样搁着
const shutBook = (s) => { go(s, 'story', { parked: s.held || null }); s.held = null; };

const ACT = {
  start: (s) => send(s, 'start', { pet: s.pet }),
  points: (s, p) => send(s, 'points', { hp: p.hp, sta: p.sta, luck: p.luck }),
  roll: (s, p) => send(s, 'roll', { at: p.at }),
  reroll: (s, p) => send(s, 'reroll', { at: p.at, seq: p.seq }),
  nudge: (s, p) => send(s, 'nudge', { at: p.at, seq: p.seq }),
  accept: (s, p) => send(s, 'accept', { at: p.at }),
  heal(s, p) {
    if (!onBall(s) || p.ball === 2) return;
    send(s, 'heal', { what: p.what, seq: p.seq, ball: p.ball });
  },
  // 再掷的次数用完了，去摇一颗回来：掷骰先拆掉（同屏少两块画布），补完或返回，照服务器说的「在问你」再进来
  ball: (s, p) => { if (s.scene === 'duel' && s.step !== 'leave' && s.run.phase === 'ASK' && s.run.zero.includes(p.what)) go(s, 'ball', { what: p.what }); },
  check: (s, p) => send(s, 'check', { stop: p.stop, payload: p.payload }),
  side: (s, p) => send(s, 'side', { payload: p }),
  touch: (s, p) => { if (s.scene === 'pet') send(s, 'touch', { stop: p.stop }); },
  'pet.play': (s, p) => send(s, 'deed', { stop: p.stop }),
  // 问了一句：这一句带不带东西由服务器说
  'pet.ask': (s, p) => send(s, 'ask', { stop: p.stop, i: p.i }),
  refresh: (s) => { s.dirty = true; },
  'die-canvas-freed': (s, { all }) => { if (s.tale && !all) s.bare = true; if (!DICE.includes(s.scene) || s.step === 'leave') s.cast = false; },   // run-duel 说的：大骰子那块画布已经还掉（1×1），可以建别的画布了。all：整场放完才说的，只放路线图和护照，不提前挂结局
  close: (s) => { if (s.scene === 'book') shutBook(s); else if (s.scene === 'quiz' && !s.step) s.step = 'back'; }, // 先倒着收回去，收完说 gone
  gone: (s) => { if (s.scene === 'quiz' && s.step === 'back') shutQuiz(s); },
  memento(s) {
    const { scene, step, visit } = s;
    if (s.run.phase !== 'DONE' || s.taken === visit) return;
    if (scene === 'ending' ? step !== 'last' : scene !== 'read' || step !== 'over') return;
    if (s.missingEnd) { s.pendingTake = visit; return; }
    s.taken = visit;
    // 首次收下由故事页按站点决定是否走图，不等卡片回执。
    if (s.book) s.tell.push({ type: 'tale-done', payload: {} }); else go(s, 'passport');
  },
  back: (s) => (s.home && s.scene === 'passport' ? DONE['run-passport'](s) : PAGE.back(s)),
  map(s, { step }) { if (step === 'ready') s.mapped = true; else if (step === 'fail') s.broken = { ...s.broken, 'run-map': true }; else if ((step === 'up' || step === 'wait') && s.scene === 'map' && !s.step) s.step = 'go'; else if (step === 'gone' && s.scene === 'passport') s.step = ''; },
  shown: (s) => { if (s.scene === 'passport' && s.step) s.step = s.step === 'in' ? 'on' : 'out'; }, // 护照备好了放开演，第一格画出来了图再收
  'wallet-again': (s) => { s.tell.push({ type: 'wallet-again', payload: {} }); },   // 护照等票夹等不到，玩家点了再试
  'pet.tap': (s) => { if (s.scene === 'story' && !s.broken['run-pet-mode']) go(s, 'pet', { feels: [] }); },
};

const PAGE = {
  'kit-submit'(s) {
    if (s.scene !== 'story' || !s.run.stat) return;
    s.feels = s.feels.filter(f => !f.kit);
    s.kitTurn = { phase: 'sent', stop: s.run.road.now, version: s.run.stateVersion, hp: s.run.stat.hp };
  },
  'kit-wrong'(s) {
    if (!s.kitTurn || s.kitTurn.phase !== 'sent') return;
    s.kitTurn = { ...s.kitTurn, phase: 'wrong' };
    kitLoss(s);
    if (s.kitTurn.phase === 'wrong') s.dirty = true;
  },
  'kit-end'(s) {
    if (!s.kitTurn) return;
    s.kitTurn = { ...s.kitTurn, phase: 'closed' };
    s.feels = s.feels.filter(f => !f.kit);
  },
  // 正文里的小骰子点了
  'open-roll'(s, { kind, from }) {
    if (s.scene !== 'story' || !SLOT[kind]) { s.tell.push({ type: 'die-idle', payload: { kind } }); return; }
    if (!s.run.zero.length && s.run.canRoll !== kind) s.dirty = true;
    Object.assign(s, { want: { kind, from: from || null }, feels: [] });
    home(s);
  },
  // 打开一道题；支线的题 stop=0，题面在 run.side.question
  question(s, p) {
    const { side } = s.run;
    if (s.scene !== 'story' || (p.stop === 0 && !(side && side.question && !side.done))) { s.tell.push({ type: 'question-closed', payload: { stop: p.stop } }); return; }
    if (s.broken['q-shell']) { s.tell.push({ type: 'question-fallback', payload: { stop: p.stop } }); return; }
    go(s, 'quiz', { quiz: p, feels: [] });
  },
  'question-update'(s, p) { if (s.scene === 'quiz') update(s, p); },
  'question-close': (s) => shutQuiz(s),
  'question-back': (s) => ACT.close(s),
  stopped: (s) => { s.dirty = true; }, // 走完一站、答错、看了提示：现有接口改过这一局，重读
  'pet-open': (s) => ACT['pet.tap'](s),
  'mid-seen'(s) { if (s.scene === 'story' && s.run.canRoll === 'mid') s.tell.push({ type: 'pet-say', payload: { text: s.run.say.mid } }); },
  'tale-early': (s) => { s.early = true; },
  'tale-laid': (s) => { if (s.tale === 'wait') s.tale = 'text'; },
  'ending-bottom'(s) { if (s.tale === 'wait') s.tale = 'last'; else if (s.scene === 'read' && s.step === 'text') go(s, 'ending', { step: 'last' }); },
  // 分完点接着看路线图：图还没备好就停在分点这一屏
  stay: (s) => { s.stay = true; },
  free(s) { s.stay = false; if (s.scene === 'points' && s.step === 'stay') home(s); },
  memento: ACT.memento,
  map(s) { if (s.run.phase === 'DONE' && ['ending', 'read'].includes(s.scene)) go(s, 'map', { last: s.scene === 'ending' }); },
  // 盖在上面等它的：路线图，没有就是结局最后一屏。护照第一格画出来了才撤
  passport(s) {
    if (s.run.phase !== 'DONE' || !['ending', 'read', 'map'].includes(s.scene)) return;
    const map = s.scene === 'map' && !s.broken['run-map'], last = !map && (s.scene === 'map' ? s.last : s.scene === 'ending' && s.step === 'last') && !s.broken['story-ending'];
    go(s, 'passport', { step: map || last ? 'in' : '', last });
  },
  // 顶上那颗进度点了
  book(s) {
    if (s.scene === 'read' && s.step === 'over') ACT.memento(s);
    else if (s.scene === 'story' && !s.feels.some((f) => f.on) && !s.due && !s.rest && !s.broken['run-passport']) { const held = s.parked; go(s, 'book', { feels: [] }); s.held = held; }
  },
  // 左上角、左边缘侧滑、安卓返回键都走这里
  back(s) {
    if (s.scene === 'book') { shutBook(s); return; }
    if (['map', 'passport'].includes(s.scene) || (s.scene === 'ending' && s.step === 'last')) shut(s);
    else if (s.scene === 'quiz' && s.step === 'ball') { // 球盖在题上：题和球一起放下，回故事停着
      s.tell.push({ type: 'question-closed', payload: { stop: s.quiz.stop } });
      go(s, 'story', { want: null, parked: { hold: true, at: s.run.road.now } });
      s.dirty = true;
    } else if (s.scene === 'quiz') ACT.close(s);
    else if (s.scene === 'ball' && s.run.phase === 'ASK') home(s); // 从掷骰过来的，回掷骰
    else if (!OPENING.includes(s.scene) && !IDLE.includes(s.scene) && s.step !== 'leave') quit(s);
  },
  act: (s, p) => send(s, p.op, p.args), // 故事页自己的几件：hint {stop}、item {do, stop, from}
  heal(s) { // 背包里那一行：作者写了「这一段不弹球」也能进
    if (!s.run.zero.length || s.back) return;
    if (s.scene === 'pet') s.tell.push({ type: 'pet-done', payload: {} });
    else if (s.scene !== 'story') return;
    go(s, 'ball', { feels: [] });
  },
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
  heal(s) {
    s.broken = { ...s.broken, 'run-ball': false };
    if (s.scene === 'duel' && s.run.zero.includes('sta')) go(s, 'ball', { what: 'sta' });
  },
  memento: ACT.memento,
  back: (s) => PAGE.back(s),
  again: (s) => { s.tell.push({ type: 'again' }); },
  record: (s) => { s.tell.push({ type: 'record' }); },
  wallet: (s) => DONE['run-passport'](s),
  next(s) { if (s.scene === 'open' && s.step !== 'after') s.step = 'after'; else home(s); },
};

const TICK = {
  notice: (s) => { s.notice = null; },
  leave: (s) => (s.back ? landed(s) : bowed(s)),
  gone: (s) => shutQuiz(s),
  feel: (s, t) => { s.feels = s.feels.filter((f) => f.id !== t.id); },
  free: (s, t) => { free(s, (f) => f.id === t.id); },
  hold: (s) => letGo(s),
  star: (s) => star(s),
  due(s) {
    const { id, k, ms } = s.due;
    s.due = k === 'hp' && ms === WAIT_BALL.zero ? { id: `${id}-2`, k, on: true, ms: s.scene === 'quiz' && !s.reduced ? WAIT_BALL.quiz : WAIT_BALL.hp } : null;
  },
  rest: (s) => { s.rest = ''; s.rested = true; },
  freed: (s) => { s.cast = false; },
  cover: (s) => { if (s.step === 'in') { s.broken = { ...s.broken, 'run-passport': true }; s.step = ''; } else s.step = s.step === 'out' ? '' : 'out'; },   // 一直备不好：换静态画面，不放一本空的出来
  stuck: (s, t) => { s.broken = { ...s.broken, [t.part]: true }; },
  home: (s) => (onBall(s) ? ballOver(s) : home(s)),
};

const ON = {
  begin(s) { s.dirty = true; },
  run(s, e) { take(s, e.run); },
  answer(s, { id, res }) {
    const job = s.flight && s.flight.id === id ? s.flight : s.reading === id ? { id, op: 'state' } : null;
    if (!job) return; // 同一份回执来第二次，不能把已经换过的局切回去
    if (job === s.flight) s.flight = null; else s.reading = 0;
    if (take(s, res.run) === false) return;
    if (job.op === 'state' && res.ok) s.reads += 1;
    if (s.hold && job.op === 'state' && id > s.hold.n) letGo(s); // 判完以后才问的那一次回来了：少没少心都知道了，没读到也不再等
    const again = job.op === 'state' ? s.retry : null;
    if (again) s.retry = null;
    if (job.op === 'state' && res.ok && s.parked && s.parked.fresh && s.run) s.parked = { ver: s.run.stateVersion };
    if (!res.ok) { fail(s, again ? { ...again, id } : job, res); return; }
    if (s.notice && (job.op !== 'state' || s.notice.do === 'reread')) s.notice = null;
    if (job.op === 'state' && s.scene === 'passport' && !s.run.card && !s.dirty) s.notice = { id: `card-${id}`, why: 'card', text: '护照还没拿到', btn: '再试一次', do: 'reread', owed: null };
    if (again && s.run && mark(s.run, again) === again.mark) send(s, again.op, again.args);
    if (s.lost && s.run && job.op !== 'take') { if (s.run.road.now === s.lost) send(s, 'take', { stop: s.lost }); s.lost = 0; }
  },
  act(s, { name, payload }) {
    if (name === 'keep' && payload && payload.part) { s.kept = { ...s.kept, [payload.part]: payload.state }; if (payload.part === 'points') s.tell.push({ type: 'keep', payload }); return; } // 恢复球撞了几下，再打开接着；分点拨到哪，故事页存在手机上
    if (s.back && name !== 'roll') return; // 正往回走，手上的不算；已经扔出去、还没来得及问的那一掷照问
    if (s.scene === 'quiz' && ['check', 'side', 'kitaction'].includes(name)) s.hurt = ''; // 新交的一份，坏没坏重新等
    if (TO_PAGE.includes(name)) s.tell.push({ type: name, payload: payload || {} });
    if (name === 'pet.take' && s.run && (payload || {}).part) send(s, 'take', { stop: payload.stop });
    else if (s.run && has(ACT, name)) ACT[name](s, payload || {});
  },
  done(s, { part, detail }) { if (s.run && DONE[part]) DONE[part](s, detail || {}); },
  page(s, { name, payload }) { if (s.run && !s.away && has(PAGE, name)) PAGE[name](s, payload || {}); },
  // 普通页面演完带回来的；left：半路按了返回
  resume(s, { state, left }) {
    const mine = s.run;
    Object.assign(s, pack(state), { remote: s.remote });
    take(s, mine); // 这边等的时候读到了更新的，以新的为准
    if (s.run && VISIT.includes(s.scene)) pullBack(s, left);
  },
  press(s, e) {
    const from = e.on === 'notice' ? s.notice : still(s);
    if (from && (from.do === e.do || from.do2 === e.do)) PRESS[e.do](s);
  },
  seen(s, { what, clean }) {
    if (what === 'stop' && s.scene === 'duel') s.landed = !!(s.run[s.kind] || {}).n;
    if (s.scene !== 'quiz') return;
    if (what === 'wrong') s.hurt = 'yes';
    if (what === 'wrong') free(s, (f) => f.type === 'lose');
    else if (what === 'read' && !s.read) Object.assign(s, { read: 'wait', clean: !!clean && !(s.run.misses || {})[s.quiz.stop] });
  },
  broken(s, { part }) { s.broken = { ...s.broken, [part]: true }; },
  tick(s, { key }) { const t = timers(s).find((x) => x.key === key); if (t) TICK[t.do](s, t); },
  online(s) {
    if (s.away) return;
    const n = s.notice;
    if (!n || (n.why !== 'net' && n.why !== 'slow')) { if (s.run) s.dirty = true; } else if (n.btn) PRESS[n.do](s); else { s.notice = null; s.dirty = true; }
  },
};

// 不用等谁点，自己就该往下走的
function settle(s) {
  if (!s.run || s.away) return;
  const { broken: b, run } = s;
  if (b['run-feel']) s.feels = [];
  if (s.scene === 'quiz' && !s.step && b['q-shell']) {
    s.tell.push({ type: 'question-fallback', payload: { stop: s.quiz.stop } });
    endQuiz(s);
  }
  if (s.scene === 'book' && b['run-passport']) shutBook(s);
  if ((s.scene === 'pet' && b['run-pet-mode']) || (s.scene === 'points' && b['run-points'] && run.stat)) home(s);
  if (onBall(s) && b['run-ball'] && !run.zero.length) ballOver(s);
  if (s.scene === 'map' && s.step !== 'over' && b['run-map']) mapped(s);
  if (s.scene === 'passport' && b['run-map'] && s.step && !s.last) { if (s.step === 'in' && !b['story-ending']) s.last = s.resumed = true; else s.step = ''; }   // 等着的时候图坏了：结局最后一屏接着盖
  if (s.scene === 'passport' && b['run-passport']) s.step = '';
  if (s.scene === 'quiz' && !s.step && s.notice && (s.notice.why === 'net' || s.notice.why === 'slow')) s.notice = null; // 题开着，断网只由题自己说（「再交一次」）；网回来 online 会重读
  if (s.notice && s.notice.why === 'card' && run.card) s.notice = null;
  if (s.back) return;
  const wait = holding(s) || s.parked && (s.parked.fresh || s.parked.ver === run.stateVersion); // 玩家刚从这一步返回
  if (s.scene === 'story' && wait && run.phase === 'DONE') go(s, 'read', { step: 'text' }); // 结尾其实掷完了
  if (s.scene === 'story' && !wait && (run.phase !== 'PLAY' || (ballDue(s) && !s.due && !s.rest))) home(s);
  if (s.scene === 'quiz' && !s.step && run.zero.includes('hp') && ballDue(s) && !s.due) s.step = 'ball'; // 题里只为心没了弹；体力等回到故事
  if (s.scene === 'ending' && s.step === 'solo' && (b['story-ending'] || !spoke(run))) afterSolo(s); // 没写过话，没有第一屏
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
  if (s.run && (!s.seen || !['open', 'points', 'duel'].includes(s.scene) || (lastDie(s) && s.step === 'leave'))) s.seen = s.run;   // 最后一掷收场那一下就给：故事页拿到了才知道后面是结局，不把旧的那一页立起来
  const { tell, ...rest } = s;
  if (out) tell.push({ type: 'visit', payload: { state: pack(rest) } });
  return { state: rest, view: view(rest), ask, tell };
}

module.exports = { create, next, pack, NOTE };
