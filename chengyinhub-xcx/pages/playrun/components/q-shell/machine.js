'use strict';
// 外壳的状态机。纯函数，不碰 wx；时间由外面传（毫秒），node 里手动走。
// 每个方法改完状态后：view() 是该画成什么样，drain() 取走要往外做的事（发提交、示范、宠物、震动、完成）。
//
// ph：closed 关着 | enter 进场 | play 能动 | judging 在等 | wrong 这次错了 | right 整题对了 | off 没交上 | read 读回复 | fly 飞回故事 | done 结束
const C = require('./contract.js');

const T = {
  wait: 400,        // 等多久才显出在等
  giveup: 8000,     // 等多久算没交上，回到能动
  idle: 5000,       // 多久没动就示范
  again: 7500,      // 示范完还没动，隔多久再来一次（含示范自己的两秒半）
  wrongMax: 6000,   // 题组件没说演完时的兜底
  rightMax: 14000,
  instant: 1500,    // 重进已答对的题：成品图最多等这么久
  fly: 620,         // 飞回故事，原型 core.js done()
};
const CHILD = { enter: 'play', play: 'play', judging: 'judging', wrong: 'wrong', right: 'right', off: 'off', read: 'right', fly: 'right', done: 'right', closed: 'play' };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** 同一道题的记号。只取不会随作答变的东西：揭开的格、少掉的候选字、下一步剧情都不算换题 */
function keyOf(kit, data) {
  const k = kit || {}, d = data || {}, ids = (v) => (v || []).map((x) => x.id).join(',');
  const head = [k.type, k.mode, k.nodeId, k.sessionId].map((x) => (x == null ? '' : String(x)));
  if (d.kind === 'story') return head.concat(d.name).join('|');
  return head.concat(d.q, d.slots ? d.slots.length : '', ids(d.options), ids(d.items), ids(d.left), ids(d.right), ids(d.bins)).join('|');
}

function Machine(opt) {
  const o = opt || {};
  let ph = 'closed', now = 0, key = '', kit = null, data = null, look = o.look || 'stardust', reduced = !!o.reduced, extra = {};
  let raw = null;                    // 上一次看到的服务器回执
  let rec = null;                    // 给题组件的回执，seq / fail 只增不减
  let sent = null;                   // 在路上的那一次 {answer, action, detail, at}；at 为 null = 冷却没过，还没发
  let queue = [], locked = [];       // 连线：排队的、已经咬住的
  let last = null;                   // 没交上的那一次，「再交一次」用
  let wrongs = 0, hinted = false, missed = false;
  let msg = '', bad = false, reply = '', out = {}, hold = false, idleAt = 0, phAt = 0, coolUntil = 0, instant = false, step = null;
  let fx = [];
  const cool = {};                   // 题 → 冷却到几点；关掉再开也算数

  const emit = (t, x) => fx.push(Object.assign({ t }, x));
  const go = (p) => { ph = p; phAt = now; };
  const alive = () => { idleAt = now + T.idle; };
  const isStory = () => !!data && data.kind === 'story';
  const isStepMatch = () => !!data && data.kind === 'match' && data.step;

  function reset() {
    sent = null; queue = []; locked = []; last = null; wrongs = 0; hinted = false; missed = false; msg = ''; bad = false; reply = ''; out = {}; hold = false; instant = false; step = null; raw = null; rec = null;
  }

  /* ---------- 开、关、换题 ---------- */
  function open(p, t) {
    if (t != null) now = t;
    const x = p || {}, d = C.question(x.kit, x.look || look, x);
    if (x.look) look = x.look;
    if ('reduced' in x) reduced = !!x.reduced;
    if (!d) { if (ph !== 'closed') close(); return false; }
    const k = keyOf(x.kit, d);
    if (ph !== 'closed') close();
    reset();
    key = k; kit = x.kit; data = d; extra = { hints: d.hints }; raw = C.receipt(kit); rec = Object.assign({}, raw);
    coolUntil = cool[key] || 0; hinted = d.hints.length > 0;
    // attempts 连答对那次也算（play-fly.js 同一口径）
    const n = num(kit.attempts); missed = raw.all ? n > (kit.judged ? 0 : 1) : n > 0;
    if (raw.all || raw.over) { instant = true; reply = raw.text; go(raw.all ? 'right' : 'wrong'); emit('skip'); return true; }
    go('enter');
    if (reduced || x.noEntry) entered();
    return true;
  }
  function entered(t) { if (t != null) now = t; if (ph !== 'enter') return; go('play'); emit('demo'); idleAt = now + T.again; }
  function close(t) {
    if (t != null) now = t;
    if (ph === 'closed') return;
    emit('pet', { m: 'gone' }); go('closed'); reset(); data = null; kit = null; key = '';
  }

  /** 页面给的东西变了。同值重复给、只变了无关字段，都不重演 */
  function update(p, t) {
    if (t != null) now = t;
    if (ph === 'closed' || ph === 'fly' || ph === 'done') return;
    const x = p || {};
    if ('reduced' in x) reduced = !!x.reduced;
    if (x.look && x.look !== look) look = x.look;
    const k2 = x.kit || kit, r = C.receipt(k2), storyOver = isStory() && k2.type === 'branch' && !!k2.ended;
    const d = C.question(k2, look, x);
    if (!d && !storyOver) return;                                 // 这一站的下一个玩法之类，外壳不接，也不拆正在演的
    if (d && keyOf(k2, d) !== key) { open(x, now); return; }
    const old = kit, was = raw; kit = k2; raw = r;
    const nextStep = isStory() && (storyOver || (d && d.stepId !== data.stepId));
    if (d) {
      if (d.hints.length > extra.hints.length && ph !== 'read') { say(d.hints[d.hints.length - 1]); hinted = true; alive(); }
      extra = { hints: d.hints };
      if (!same(d, data)) data = d;
    }
    if (ph === 'read' || ph === 'right') { if (r.text && r.all) reply = r.text; return; }
    if (ph === 'wrong' && r.seq === was.seq && !r.all && r.text) reply = r.text;   // 那句话比判定晚到
    // 判了没有：seq 涨了；没有 seq 的（逐字猜词、剧情）看过没过、看 version、看走到下一步
    const flip = r.all && !was.all, bump = r.seq > was.seq, ver = !!sent && sent.at != null && k2.version != null && old && k2.version !== old.version && r.fail === was.fail, noSeq = k2.attempts == null && !k2.judged;
    if (isStory()) { if (nextStep) verdict({ ok: true, all: storyOver, text: storyOver ? endText(k2) : '', wrong: null }, r); else if (r.fail > was.fail) failed(); return; }
    if (bump || flip) { verdict(r, r); return; }
    if (ver && k2.keepGoing) { failed(r.text || ' '); return; }    // 中间答案：不算错、不计次，话照说，接着做
    if (ver && noSeq) { verdict(Object.assign({}, r, { ok: false }), r); return; }
    if (r.fail > was.fail) failed();
  }
  const endText = (k) => [k.title, k.body].filter(Boolean).join('\n');

  /* ---------- 作答 ---------- */
  function answer(a, t) {
    if (t != null) now = t;
    if (!data || !(ph === 'play' || ph === 'off' || ph === 'judging' || (ph === 'wrong' && isStepMatch() && !raw.over))) return false;
    if (isStepMatch()) return offerPair(a);
    if (sent) return false;
    const s = C.submit(data, a);
    if (!s) return false;
    return send(a, s);
  }
  function offerPair(a) {
    const p = a && a.pairs, one = p && p[p.length - 1];
    if (!one || !C.submit(data, { pairs: [one] })) return false;
    if (sent && sent.pair[0] === one[0]) return false;            // 同一条还在等，不重发
    if (locked.some((x) => x[0] === one[0] || x[1] === one[1])) return false;
    if (sent) { queue = queue.filter((x) => x[0] !== one[0] && x[1] !== one[1]).concat([one.slice()]); alive(); return true; }
    return sendPair(one);
  }
  // 发出去的永远是「服务器认过的几对 + 这一对」：排队时前一对的结果还没回来，题组件自己拼不全
  function sendPair(one) {
    const a = { pairs: locked.concat([one.slice()]) }, s = C.submit(data, a);
    return s ? send(a, s, one.slice()) : false;
  }
  function send(a, s, pair) {
    sent = { answer: a, action: s.action, detail: s.detail, pair, at: null }; last = null; msg = ''; bad = false; alive();
    if (ph !== 'judging') go('judging');
    fire();
    return true;
  }
  function fire() {
    if (!sent || sent.at != null || now < coolUntil) return;      // 冷却里先收着，时间到了再发
    sent.at = now; emit('act', { type: 'kitaction', payload: { type: kit.type, action: sent.action, detail: sent.detail } });
  }

  /* ---------- 回来了 ---------- */
  function verdict(v, r) {
    const mine = sent; sent = null; last = null;
    rec = Object.assign({}, r, { seq: Math.max(rec.seq + 1, r.seq), fail: rec.fail, ok: !!v.ok, all: !!v.all, wrong: v.ok ? null : v.wrong });
    if (v.ok && !v.all) {                                          // 这一步对了，接着做
      if (mine && mine.pair) locked = locked.concat([mine.pair]);
      step = null; go('play'); alive(); flush(); return;
    }
    if (v.all) { queue = []; reply = v.text || ''; msg = ''; go('right'); return; }
    wrongs += 1; missed = true;
    if (r.cool > 0) { coolUntil = now + r.cool * 1000; cool[key] = coolUntil; }
    reply = v.text || ''; go('wrong'); emit('pet', { m: 'bad', nth: wrongs });
    if (v.over || r.over) queue = [];
    flush();
  }
  function flush() { while (queue.length && !sent) sendPair(queue.shift()); }
  function failed(text) {
    if (!sent) return;                                            // 不是我们在等的那一次
    last = text ? null : sent; sent = null; queue = [];
    rec = Object.assign({}, rec, { fail: rec.fail + 1 });
    if (text) { say(text); go('play'); } else { msg = ''; go('off'); }
    alive();
  }
  /** 没交上，原样再交一次 */
  function retry(t) { if (t != null) now = t; if (ph !== 'off' || !last) return false; const l = last; return send(l.answer, l, l.pair); }

  /** 题组件演完了 */
  function settle(d, t) {
    if (t != null) now = t;
    const x = d || {}; if (!data || (x.seq != null && x.seq < rec.seq)) return;
    if (ph === 'right') { out = { image: x.image || '', at: x.at || null, said: x.said }; read(); return; }
    if (ph === 'read' && !out.image && x.image) { out = { image: x.image, at: x.at || null, said: x.said || out.said }; return; }
    if (rec.ok || rec.all) return;
    if (ph === 'wrong') { if (raw.over) { read(); return; } say(reply, true); go('play'); alive(); } else if (ph === 'judging' && !msg) say(reply, true);
  }
  function read() { go('read'); msg = ''; if (raw.over && !rec.all) return; emit('pet', { m: 'good', first: !missed && !hinted }); }
  /** 「继续」 */
  function next(t) {
    if (t != null) now = t;
    if (ph !== 'read') return false;
    const d = { kind: data.kind, first: rec.all && !missed && !hinted, text: reply, image: out.image || '' };
    if (out.said !== undefined) d.said = out.said;
    emit('pet', { m: 'gone' }); emit('feel', { name: 'end' }); emit('done', { detail: d }); go('fly');
    if (reduced || !out.image) go('done');
    return true;
  }

  /* ---------- 手和时间 ---------- */
  function say(t, isBad) { msg = t || ''; bad = !!isBad; }
  function busy(on, t) { if (t != null) now = t; hold = !!on; if (on) touch(); else alive(); }
  function touch(t) { if (t != null) now = t; alive(); if (ph === 'play' && msg) say(''); }
  function onStep(s, t) { if (t != null) now = t; step = s || null; alive(); }
  /** 要提示。文字由页面放进 data.hints 再回来 */
  function hint(t) { if (t != null) now = t; if (!data || ph === 'read' || ph === 'right') return; alive(); const h = extra.hints; if (h.length) say(h[h.length - 1]); emit('act', { type: 'hint', payload: {} }); }

  function tick(t) {
    if (t != null) now = Math.max(now, t);
    if (ph === 'judging') {
      fire();
      if (sent && sent.at != null && now - sent.at >= T.giveup) failed();
    } else if (ph === 'play' || ph === 'off') {
      if (hold) alive(); else if (now >= idleAt) { emit('demo'); idleAt = now + T.again; }
    } else if (ph === 'wrong') { if (instant || now - phAt >= T.wrongMax) settle({ seq: rec.seq }); } else if (ph === 'right') { if (now - phAt >= (instant ? T.instant : T.rightMax)) settle({ seq: rec.seq }); } else if (ph === 'fly') { if (now - phAt >= T.fly) go('done'); }
  }
  /** 下一次该叫 tick 的时刻；没有就是 0 */
  function due() {
    if (ph === 'judging' && sent) return sent.at == null ? coolUntil : now - sent.at < T.wait ? sent.at + T.wait : sent.at + T.giveup;
    if (ph === 'play' || ph === 'off') return hold ? 0 : idleAt;
    if (ph === 'wrong') return instant ? now + 1 : phAt + T.wrongMax;
    if (ph === 'right') return phAt + (instant ? T.instant : T.rightMax);
    return ph === 'fly' ? phAt + T.fly : 0;
  }

  function view() {
    return {
      ph, open: ph !== 'closed' && ph !== 'done', kind: data ? data.kind : '', data, phase: CHILD[ph], receipt: rec,
      msg: ph === 'read' || ph === 'fly' ? '' : msg, bad,
      wait: ph === 'judging' && !!sent && (sent.at == null || now - sent.at >= T.wait),
      reply: ph === 'read' || ph === 'fly' ? reply : '', off: ph === 'off', first: !missed && !hinted, step,
      image: out.image || '', at: out.at || null, wrongs, instant,
    };
  }
  const drain = () => { const f = fx; fx = []; return f; };
  return { open, entered, close, update, answer, retry, settle, next, busy, touch, step: onStep, hint, tick, due, view, drain };
}

module.exports = { Machine, T, keyOf };
