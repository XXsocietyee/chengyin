'use strict';
// 外壳的状态机。纯函数，不碰 wx；时间由外面传（毫秒），node 里手动走。
// 每个方法改完状态后：view() 是该画成什么样，drain() 取走要往外做的事（发提交、示范、宠物、震动、完成）。
//
// ph：closed 关着 | enter 进场 | play 能动 | judging 在等 | wrong 这次错了 | right 整题对了 | off 没交上 | read 读回复 | fly 飞回故事 | done 结束
const C = require('./contract.js');
const { Wait, QUIET, AGAIN } = require('./wait.js');
const { petOf } = require('./kinds.js');

const T = {
  wait: 400,        // 等多久才显出在等。开着掷骰的照 wait.js 的 0.6 秒
  giveup: 8000,     // 等多久算没交上，回到能动
  again: [1500, 3000, 6000, 12000],   // 整份补交没成，隔多久悄悄再交
  loose: 700,       // 接不住的那一次答错了，隔多久说话
  wrongMax: 6000,   // 题组件没说演完时的兜底
  rightMax: 14000,
  holdMax: 60000,   // 手还没放开（排序捋到一半停着），兜底等久一点
  instant: 1500,    // 重进已答对的题：成品图最多等这么久
  fly: 620,         // 飞回故事，原型 core.js done()
  later: 3000,      // 限流：隔多久自己再发
  kit: 3000,        // 收了以后，最多等这么久页面重取的 kit，才知道按钮是哪一个
  late: 7000,       // 限时到点的等久一点：到点后服务器还收五秒，这中间按「继续」会掉回旧面板还能接着答
};
// 没交上时手已经收回去、点「再交一次」不会自己再绷住的题：回执到了它们不演。对就重开一次，直接是完成的样子；错就马上说话。题组件补上以后从这里拿掉
const LOOSE = ['choice', 'order'];
const CHILD = { enter: 'play', play: 'play', judging: 'judging', wrong: 'wrong', right: 'right', off: 'off', read: 'right', fly: 'right', done: 'right', closed: 'play' };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** 同一道题的记号。只取不会随作答变的东西：揭开的格、少掉的候选字、下一步剧情都不算换题 */
function keyOf(kit, data, stop) {
  const k = kit || {}, d = data || {}, ids = (v) => (v || []).map((x) => x.id).join(',');
  const head = [k.type, k.mode, k.nodeId, k.sessionId, stop].map((x) => (x == null ? '' : String(x)));
  if (d.kind === 'story') return head.concat(d.name).join('|');
  return head.concat(d.q, d.slots ? d.slots.length : '', ids(d.options), ids(d.items), ids(d.left), ids(d.right), ids(d.bins)).join('|');
}

function Machine(opt) {
  const o = opt || {};
  let ph = 'closed', now = 0, key = '', kit = null, data = null, look = o.look || 'stardust', reduced = !!o.reduced, x = {};                          // x：页面给的 {kit, run, stop, node, checkFail, checkWait, hints, name}
  let raw = null;                    // 上一次看到的服务器回执
  let rec = null;                    // 给题组件的回执，seq / fail 只增不减
  let sent = null;                   // 在路上的那一次 {answer, action, detail, at}；at 为 null = 冷却没过，还没发
  let queue = [];                    // 连线：排队的那几对
  let last = null;                   // 没交上的那一次。逐项判的可能服务器已经判过，要先原样再发
  let held = null;                   // 上一次还没着落、玩家又做了新的：先放着
  const sending = Wait(), leaving = Wait(), asking = Wait();   // 交出去的那一次；按了「继续」等整份补交；点了「提示」等那句话
  let want = false;                  // 按过「继续」，还走不了：回来了自己走
  let fin = null;                    // 逐项判全对以后的整份补交 {detail, action, at, n, next, ok}
  let wrongs = 0, hinted = false, missed = false;
  let msg = '', bad = false, reply = '', out = {}, hold = false, phAt = 0, coolUntil = 0, instant = false, loose = false, step = null, tried = null, told = false, old = false;   // old：进来时就已经做完的
  let fx = [];
  const cool = {};                   // 题 → 冷却到几点；关掉再开也算数
  const memo = {};                   // 题 → {limit, end 限时到几点, rest 几点才能重新来过, whole 退回整份交, ended}；关掉再开也算数
  let mem = {}, timeUp = false, over = false, overAt = 0, retryAt = 0;   // over：收了，读那句话

  const emit = (t, x) => fx.push(Object.assign({ t }, x));
  const go = (p) => { ph = p; phAt = now; };
  const isStory = () => !!data && data.kind === 'story';
  const isStepMatch = () => !!data && data.kind === 'match' && data.step;

  function reset() {
    [sending, leaving, asking].forEach((w) => w.back()); want = false;
    sent = null; queue = []; last = null; held = null; fin = null; wrongs = 0; hinted = false; missed = false; msg = ''; bad = false; reply = ''; out = {}; hold = false; instant = false; loose = false; step = null; tried = null; told = false; old = false; raw = null; rec = null; timeUp = false; over = false; retryAt = 0;
  }

  const ext = () => ({ run: mem.whole ? null : x.run, stop: x.stop, node: x.node, hints: x.hints, name: x.name, stem: x.stem, tried, fail: num(x.checkFail) });
  const ask = (k) => C.question(k, look, ext());
  /** 逐项判的题：一路没错的话该判几次。多出来的就是错过的 */
  // 分好了几类：服务器没记就从分好的条反推，和 q-sorting/model.js 的 resumeRound 一样；最后一类不用划
  function sorted(d, done) {
    if (Number.isInteger(done.rounds)) return done.rounds;
    const cats = Object.keys(done.cats || {}).length, at = done.placement || {}, bins = C.toList(d.bins), top = Math.max(-1, ...Object.keys(at).map((id) => bins.findIndex((b) => b.id === at[id])));
    return cats || Math.min(bins.length - 1, top + 1);
  }
  function slips(d) {
    const j = C.judged(ext()); if (!j) return 0; const done = j.done || {};
    const clean = d.kind === 'match' ? C.toList(done.pairs).length : d.kind === 'sorting' ? sorted(d, done) : j.result === 'solved' ? 1 : 0;
    return Math.max(0, num(j.seq) - clean);
  }

  /* ---------- 开、关、换题 ---------- */
  function open(p, t) {
    if (t != null) now = t;
    const y = p || {}; if (y.look) look = y.look; if ('reduced' in y) reduced = !!y.reduced;
    const keep = x, was = mem; x = y; mem = {}; let d = ask(y.kit);
    if (!d) { x = keep; mem = was; if (ph !== 'closed') close(); return false; }
    if (ph !== 'closed') close();
    reset(); x = y; key = keyOf(y.kit, d, y.stop); mem = memo[key] = memo[key] || {}; if (mem.whole) d = ask(y.kit); kit = y.kit; data = d; raw = C.receipt(kit, d, ext()); rec = Object.assign({}, raw);
    coolUntil = cool[key] || 0; hinted = d.hints.length > 0;
    // attempts 连答对那次也算（play-fly.js 同一口径）；逐项判的看判了几次
    const n = num(kit.attempts); missed = d.step ? slips(d) > 0 : raw.all ? n > 1 : n > 0;
    if (!raw.all && mem.ended) { shut(); return true; }
    if (raw.all || raw.over) { instant = old = true; reply = raw.text; go(raw.all ? 'right' : 'wrong'); emit('skip'); if (raw.all) settleUp(); return true; }
    go('enter');
    if (reduced || y.noEntry) entered();
    return true;
  }
  function entered(t) { if (t != null) now = t; if (ph !== 'enter') return; go('play'); clock(); }
  /** 限时照旧：kit.limitSeconds 是拿到 kit 那一刻还剩几秒，题能动了才开始走；页面重取以后数变了，照新的 */
  function clock() {
    const v = num(kit.limitSeconds); if (!(v > 0) || (mem.end && mem.limit === v)) return;
    mem.limit = v; mem.end = now + v * 1000;
    if (!kit.sessionId) delete memo[key];                          // 试玩没有局号：下次打开重新算
  }
  const secs = () => { if (!data || over || ['enter', 'play', 'judging', 'wrong', 'off'].indexOf(ph) < 0) return null; const v = ph === 'enter' && !mem.end ? num(kit.limitSeconds) : mem.end ? Math.max(0, Math.ceil((mem.end - now) / 1000)) : 0; return v > 0 || mem.end ? v : null; };
  function close(t) {
    if (t != null) now = t;
    if (ph === 'closed') return;
    emit('pet', { m: 'gone' }); go('closed'); reset(); data = null; kit = null; key = '';
  }

  /** 页面给的东西变了。同值重复给、只变了无关字段，都不重演 */
  function update(p, t) {
    if (t != null) now = t;
    if (ph === 'closed' || ph === 'fly' || ph === 'done') return;
    const y = Object.assign({}, x, p); if ('reduced' in y) reduced = !!y.reduced; if (y.look) look = y.look;
    const k2 = y.kit || kit, storyOver = isStory() && k2.type === 'branch' && !!k2.ended, keep = x; x = y;
    const d = ask(k2);
    if (!d && !storyOver) { x = keep; return; }                   // 这一站的下一个玩法之类，外壳不接，也不拆正在演的
    if (d && keyOf(k2, d, y.stop) !== key) { open(retryAt ? Object.assign({}, y, { noEntry: true }) : y, now); delete x.noEntry; return; }   // 重新开的一局不再演进场
    const r = C.receipt(k2, d || data, ext()), old = kit, was = raw, seen = data.hints.length; kit = k2; raw = r;
    if (d && d.hints.length !== seen || keep.hintOn !== y.hintOn || keep.hintLeft !== y.hintLeft) asking.back();
    const nextStep = isStory() && (storyOver || (d && d.stepId !== data.stepId));
    if (d) {
      if (d.hints.length > seen && ph !== 'read' && ph !== 'right') { say(d.hints[d.hints.length - 1]); hinted = true; }
      if (!same(d, data)) data = d;
    }
    if (over && d && old.terminal && !k2.terminal && !k2.finished && !r.over) {   // 服务器重开了这一局：局号不变，看它不再收着；限时也重新给
      delete memo[key]; open(Object.assign({}, y, { noEntry: true }), now); delete x.noEntry; emit('redo', { fresh: true }); return;   // 题组件也要重开，不然还锁在上一轮
    }
    if (over) {
      if (r.all) { open(Object.assign({}, y, { noEntry: true }), now); return; }   // 收了以后才知道最后那次是对的
      if (r.fail > was.fail) retryAt = 0; reply = C.closing(kit, timeUp, r.text); return;
    }
    if (ph !== 'enter') clock();
    if (r.over && !was.over && !sent && ph !== 'wrong' && ph !== 'right' && ph !== 'read') { shut(); return; }
    if (data.step && r.seq > was.seq && blank()) { restarted(r); return; }
    if (ph === 'read' || ph === 'right') {
      if (r.text && r.all) reply = r.text;
      if (fin && !fin.ok) { if (passed(k2)) { fin.ok = true; leaving.back(); if (want) next(); } else if (r.fail > was.fail && fin.at != null) later(); }
      return;
    }
    // 判了没有：seq 涨了；没有 seq 的（逐字猜词、剧情）看过没过、看 version、看走到下一步
    const flip = r.all && !was.all, bump = r.seq > was.seq, ver = !!sent && sent.via === 'kit' && sent.at != null && k2.version != null && old && k2.version !== old.version && r.fail <= was.fail, noSeq = k2.attempts == null && !data.step;
    if (isStory()) { if (nextStep) verdict({ ok: true, all: storyOver, text: storyOver ? endText(k2) : '', wrong: null }, r); else if (r.fail > was.fail) failed(); return; }
    if (ph === 'wrong' && !bump && !r.all && r.text) reply = r.text;                 // 那句话比判定晚到
    if (bump || flip || (sent && r.over && !was.over)) { verdict(r, r); return; }
    if (ver && k2.keepGoing) { failed(r.text || ' '); return; }    // 中间答案：不算错、不计次，话照说，接着做
    if (ver && noSeq) { verdict(Object.assign({}, r, { ok: false }), r); return; }
    if (r.fail > was.fail) failed();
  }
  const passed = (k) => (k.type === 'hangman' ? !!k.solved : !!k.passed);
  const endText = (k) => [k.title, k.body].filter(Boolean).join('\n');

  /* ---------- 作答 ---------- */
  function answer(a, t) {
    if (t != null) now = t;
    if (sent && sent.again) return false;
    if (!data || !(ph === 'play' || ph === 'off' || ph === 'judging' || (ph === 'wrong' && !raw.over))) return false;
    if (isStepMatch()) return offerPair(a);
    if (sent) return false;
    if (ph === 'wrong') settle({ seq: rec.seq });                 // 还没演完就改好再交：当它演完了
    const s = C.submit(data, a);
    if (!s) return false;
    // 逐项判的上一次没收到回应：服务器可能判过了。先原样再发那一次，有了回执才发新的
    if (last && last.via === 'check' && !same(last.payload, s.payload)) { held = a; const l = last; return send(l, l.pair, l.a); }
    return send(s, undefined, a);
  }
  function offerPair(a) {
    const p = a && a.pairs, one = p && p[p.length - 1], s = one && C.submit(data, { pairs: [one] });
    if (!s || (sent && sent.pair[0] === one[0])) return false;    // 已经咬住的、还在等的，不重发
    const add = () => { queue = queue.filter((q) => q[0] !== one[0] && q[1] !== one[1]).concat([one.slice()]); };
    if (sent) { add(); return true; }
    if (last && !same(last.payload, s.payload)) { const l = last; add(); return send(l, l.pair); }
    return send(s, one.slice());
  }
  function send(s, pair, a) {
    if (s.payload && s.payload.order) tried = s.payload.order;
    sent = { via: s.via, action: s.action, detail: s.detail, payload: s.payload, pair, a, at: null }; last = null; msg = ''; bad = false; loose = false;
    if (ph !== 'judging') go('judging');
    fire();
    return true;
  }
  function fire() {
    if (!sent || sent.at != null || ((sent.via === 'kit' || told) && now < coolUntil)) return;   // 冷却里先收着，时间到了再发；逐项判只有服务器叫等才等
    sent.at = now; told = false; sending.start(now); post(sent);
  }
  function post(s) {
    if (s.via === 'check') emit('act', { type: 'check', payload: Object.assign(C.slot(ext()), { payload: s.payload }) });
    else if (x.stop === 0) emit('act', { type: 'side', payload: s.detail });
    else emit('act', { type: 'kitaction', payload: { type: kit.type, action: s.action, detail: s.detail } });
  }
  /* 逐项判全对：把整份照现有接口补交一次，这一站才算过。没交上悄悄再交，「继续」等它 */
  function settleUp() {
    if (fin || !data.step || passed(kit)) return;
    const s = C.finish(data, C.judged(ext())); if (!s) return;
    fin = { via: 'kit', action: s.action, detail: s.detail, at: now, n: 0, next: 0, ok: false }; post(fin);
  }
  const later = () => { fin.at = null; fin.next = now + T.again[Math.min(fin.n, T.again.length - 1)]; fin.n += 1; };
  const stay = () => (timeUp ? T.late : T.kit);
  const ready = () => (over ? !retryAt && (!!kit.terminal || !!kit.finished || now - overAt >= stay()) : !fin || fin.ok);

  /* ---------- 重新来过（只有不掷骰、逐项判的） ---------- */
  const judge = () => C.judged(ext()) || {};
  const blank = () => { const j = C.judged(ext()); return !!j && !j.result; };
  /** 错过、又有判对的可以拿掉，才给这个按钮；一条都没判对时它什么也做不了 */
  function canAgain() {
    if (ph !== 'play' || !data.step || (x.run || {}).enabled || raw.over || judge().result !== 'wrong') return false;
    const d = judge().done || {}; return C.toList(d.pairs).length > 0 || Object.keys(d.cats || d.placement || {}).length > 0;
  }
  function again(t) {
    if (t != null) now = t; if (!canAgain() || now < num(mem.rest)) return false;
    sent = { via: 'check', payload: { again: true }, again: true, at: null }; last = null; held = null; queue = []; msg = ''; go('judging'); fire(); return true;
  }
  /** 判对的全拿掉了：题组件重开一次，从头做。给它的 seq 不动，不会当成又错一次 */
  function restarted(r) {
    sending.back(); sent = null; last = null; held = null; queue = []; step = null; tried = null; msg = ''; reply = ''; mem.rest = 0;
    rec = Object.assign({}, r, { seq: rec.seq, fail: rec.fail, ok: false, all: false, wrong: null }); go('play'); emit('pet', { m: 'gone' }); emit('redo', { fresh: true });
  }
  const unsent = () => { sending.back(); sent = null; last = null; held = null; queue = []; rec = Object.assign({}, rec, { fail: rec.fail + 1 }); };

  /* ---------- 收了：时间到、次数用完、这一局结束 ---------- */
  function shut() {
    sending.back(); asking.back(); sent = null; last = null; held = null; queue = []; over = true; overAt = now; msg = ''; reply = C.closing(kit, timeUp, raw.text); emit('pet', { m: 'gone' }); go('read');
  }
  const canRetry = () => !!kit && !!kit.terminal && kit.canRetry === true;

  /* ---------- 回来了 ---------- */
  function verdict(v, r) {
    const h = held, late = !sent || loose; sending.back(); sent = null; last = null; held = null;
    if (v.ok && !v.all) {                                          // 这一步对了，接着做
      mark(v, r); step = null; go('play'); flush(); return;
    }
    // 先当成没交上、后来才知道答对了：题组件已经收手，直接摆成答对的样子
    if (v.all) { mark(v, r); queue = []; reply = v.text || ''; msg = ''; instant = late; go('right'); if (late) emit(LOOSE.indexOf(data.kind) >= 0 ? 'redo' : 'skip'); settleUp(); return; }
    wrongs += 1; missed = true;
    // 补问的那一次错了，而手上已经是新的作答：不拿旧的错来演，直接问新的
    const s = h && !r.over && C.submit(data, h); if (s) { send(s, undefined, h); return; }
    mark(v, r);
    if (!data.step && r.cool > 0) { coolUntil = now + r.cool * 1000; cool[key] = coolUntil; }
    reply = v.text || (v.over || r.over ? '' : alone()); loose = late && LOOSE.indexOf(data.kind) >= 0; go('wrong'); if (loose && data.kind === 'choice') emit('redo'); emit('pet', { m: 'bad', nth: wrongs }); if (loose) emit('hurt');   // 题组件接不住这一次，不会自己报「错」，外壳马上替它报。竹简重开会把坏掉的那一项摆出来；排序重开会丢掉排到一半的顺序，不重开
   
    if (v.over || r.over) queue = [];
    flush();
  }
  // 没有宠物的（没开掷骰）：作者没写回话时，原来由宠物说的那句写在题面自己回话的地方，挑不带「我」的
  const alone = () => (x.petOff && data ? (petOf(data.kind, data).bad || []).find((t) => t.indexOf('我') < 0) || '' : '');
  function mark(v, r) { rec = Object.assign({}, r, v.ok || v.over || r.over || r.text ? null : { text: v.text || alone() }, { seq: Math.max(rec.seq + 1, r.seq), fail: rec.fail, ok: !!v.ok, all: !!v.all, wrong: v.ok ? null : v.wrong }); }
  function flush() { while (queue.length && !sent) { const q = queue.shift(), s = C.submit(data, { pairs: [q] }); if (s) send(s, q); } }
  function failed(text, slow) {
    if (!sent) return;                                            // 不是我们在等的那一次
    const step1 = sent.via === 'check' || x.stop === 0, no = !text && !slow && step1 ? C.refusal(x.checkErr, x.checkWait) : { do: 'lost' };
    if (no.do === 'wait' && sent.again) { mem.rest = now + no.wait * 1000; unsent(); go('play'); return; }                  // 还不能重来：按钮上数着秒，到点能按，手里这道照样能做
    if (no.do === 'wait' || no.do === 'later') sending.back();
    if (no.do === 'wait') { sent.at = null; told = true; coolUntil = now + no.wait * 1000; cool[key] = coolUntil; return; }   // 服务器说冷却没过：等够秒数自己再发，不算没交上
    if (no.do === 'later') { sent.at = null; told = true; coolUntil = now + T.later; return; }
    if (no.do === 'ended') { mem.ended = true; unsent(); shut(); return; }
    if (no.do === 'whole' && data.step) { whole(); return; }
    if (no.do === 'say') { unsent(); say(no.text, true); go('play'); return; }
    if (sent.again) { unsent(); go('play'); return; }
    // 没发出去：服务器认同一次的才自己再发。逐项判、支线靠 seq；整份交要页面说手里还是原来那一份、同一个编号（x.same 对上这一次的 failureSeq）
    if (x.dice && !text && !slow && sending.lost(now, step1 || (x.same != null && x.same === num(kit.failureSeq)))) { sent.at = null; told = true; coolUntil = now + AGAIN; return; }
    sending.back(); last = text ? null : sent; sent = null; queue = []; held = null;
    rec = Object.assign({}, rec, { fail: rec.fail + 1 });
    if (text) { say(text); go('play'); } else { msg = ''; go('off'); }
  }
  /** 退回整份交。手里这一份够整份的马上交；连线、分类从头摆 */
  function whole() {
    const a = sent.a; mem.whole = true; unsent(); data = ask(kit); raw = C.receipt(kit, data, ext());
    const s = a && C.submit(data, a); if (s) { send(s, undefined, a); return; }
    go('play'); emit('redo');
  }
  /** 没交上，原样再交一次 */
  function retry(t) { if (t != null) now = t; if (ph !== 'off' || !last) return false; const l = last; send(l, l.pair, l.a); loose = LOOSE.indexOf(data.kind) >= 0; return true; }

  /** 题组件演完了 */
  function settle(d, t) {
    if (t != null) now = t;
    const e = d || {}; if (!data || (e.seq != null && e.seq < rec.seq)) return;
    if (ph === 'right') { out = { image: e.image || '', at: e.at || null, said: e.said }; read(); return; }
    if (ph === 'read' && !out.image && e.image) { out = { image: e.image, at: e.at || null, said: e.said || out.said }; return; }
    if (rec.ok || rec.all) return;
    if (ph === 'wrong') { if (raw.over) { shut(); return; } say(reply, true); go('play'); } else if (ph === 'judging' && !msg) say(reply, true);
  }
  function read() { asking.back(); go('read'); msg = ''; if (!old) emit('feel', { name: 'end' }); emit('pet', { m: 'good', first: !missed && !hinted }); }
  /** 「继续」 */
  function next(t) {
    if (t != null) now = t;
    if (ph !== 'read') return false;
    if (!ready()) {
      if (!x.dice || over) return false;
      if (!want) { want = true; leaving.start(now); } else if (leaving.late(now) && fin.at == null) { leaving.back(); leaving.start(now); fin.at = now; post(fin); }   // 等久了，按钮上写着「再交一次」
      return true;
    }
    if (over && canRetry()) { retryAt = now; emit('act', { type: 'kitaction', payload: { type: kit.type, action: 'retry', detail: {} } }); return true; }   // 旧面板的「重新开始本次玩法」
    const d = { kind: data.kind, first: rec.all && !missed && !hinted, text: reply, image: out.image || '' };
    if (out.said !== undefined) d.said = out.said;
    emit('pet', { m: 'gone' }); emit('feel', { name: 'next' }); emit('done', { detail: d }); go('fly');
    if (reduced || !out.image) go('done');
    return true;
  }

  /* ---------- 手和时间 ---------- */
  function say(t, isBad) { msg = t || ''; bad = !!isBad; }
  function busy(on, t) { if (t != null) now = t; if (hold && !on && (ph === 'wrong' || ph === 'right')) phAt = now; hold = !!on; if (on) touch(); }
  function touch(t) { if (t != null) now = t; if (ph === 'play' && msg) say(''); }
  function onStep(s, t) { if (t != null) now = t; step = s || null; }
  /** 要提示。文字由页面放进 data.hints 再回来 */
  function hint(t) { if (t != null) now = t; if (!data || ph === 'read' || ph === 'right') return; const h = data.hints; if (h.length) say(h[h.length - 1]); if (x.dice) { if (asking.on()) return; if (x.hintLeft !== false) asking.start(now); } emit('act', { type: 'hint', payload: {} }); }

  function tick(t) {
    if (t != null) now = Math.max(now, t);
    if (fin && !fin.ok) { if (fin.at == null ? now >= fin.next : now - fin.at >= T.giveup) { if (fin.at == null) { fin.at = now; post(fin); } else later(); } }
    if (asking.late(now)) asking.back();
    if (retryAt && now - retryAt >= T.giveup) retryAt = 0;
    // 已经发出去的那一次等它回来再说：时间没到就交了，服务器照收
    if (mem.end && now >= mem.end && (ph === 'play' || ph === 'off' || (ph === 'judging' && (!sent || sent.at == null)))) { timeUp = true; shut(); return; }
    if (ph === 'judging') {
      fire();
      if (sent && (x.dice ? sending.late(now) : sent.at != null && now - sent.at >= T.giveup)) failed('', x.dice);
    } else if (ph === 'wrong') { if (instant || now - phAt >= (hold ? T.holdMax : loose ? T.loose : T.wrongMax)) settle({ seq: rec.seq }); } else if (ph === 'right') { if (now - phAt >= (instant ? T.instant : hold ? T.holdMax : T.rightMax)) settle({ seq: rec.seq }); } else if (ph === 'fly') { if (now - phAt >= T.fly) go('done'); }
  }
  /** 下一次该叫 tick 的时刻；没有就是 0 */
  function due() {
    const beat = (end) => now + (((end - now) % 1000) || 1000);     // 数秒：下一次变数的时刻
    const L = [fin && !fin.ok ? (fin.at == null ? fin.next : fin.at + T.giveup) : 0, mine(), leaving.due(now), asking.due(now)];
    if (over) L.push(retryAt ? retryAt + T.giveup : ready() ? 0 : overAt + stay());
    else if (ph !== 'enter' && secs() != null) { if (secs() > 0) L.push(beat(mem.end)); else if (ph === 'play' || ph === 'off') L.push(now); }
    if (mem.rest > now && canAgain()) L.push(beat(mem.rest));
    const at = L.filter(Boolean); return at.length ? Math.min(...at) : 0;
  }
  function mine() {
    if (ph === 'judging' && sent && x.dice && sending.on()) { const t = sending.due(now) || now; return sent.at == null ? Math.min(coolUntil, t) : t; }
    if (ph === 'judging' && sent) return sent.at == null ? coolUntil : now - sent.at < T.wait ? sent.at + T.wait : sent.at + T.giveup;
    if (ph === 'wrong') return instant ? now + 1 : phAt + (hold ? T.holdMax : loose ? T.loose : T.wrongMax);
    if (ph === 'right') return phAt + (instant ? T.instant : hold ? T.holdMax : T.rightMax);
    return ph === 'fly' ? phAt + T.fly : 0;
  }

  function flew(t) { now = t; if (ph === 'fly') phAt = now; }          // 位置量到了才起飞，拆外壳从起飞那一刻数

  function view() {
    return {
      ph, open: ph !== 'closed' && ph !== 'done', kind: data ? data.kind : '', data, phase: sent && sent.again ? 'play' : CHILD[ph], receipt: rec,
      msg: ph === 'read' || ph === 'fly' ? '' : msg, bad,
      wait: ph === 'judging' && !!sent && (x.dice ? sending.quiet(now, QUIET) || (sent.at == null && !sending.on()) : sent.at == null || now - sent.at >= T.wait),
      reply: ph === 'read' || ph === 'fly' ? reply : '', off: ph === 'off', first: !missed && !hinted, step, over, secs: secs(), btn: over && canRetry() ? '重新来过' : want && leaving.late(now) ? '再交一次' : '继续', want, wantSlow: want && leaving.quiet(now), ask: asking.on(), askSlow: asking.quiet(now), redo: !data || !canAgain() ? '' : mem.rest > now ? Math.ceil((mem.rest - now) / 1000) + ' 秒后重试' : '重新来过', redoOff: mem.rest > now,
      image: out.image || '', at: out.at || null, said: out.said || null, wrongs, instant, again: ph === 'off' && last ? last.detail || {} : null, ready: ready() || (!!x.dice && !over), idle: (ph === 'play' || ph === 'off') && !hold,
    };
  }
  const drain = () => { const f = fx; fx = []; return f; };
  return { open, entered, close, flew, update, answer, retry, again, settle, next, busy, touch, step: onStep, hint, tick, due, view, drain };
}

module.exports = { Machine, T, keyOf };
