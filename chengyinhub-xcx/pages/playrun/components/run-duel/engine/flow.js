/* 较量的状态机。不碰画面、不碰网络、不掷点数。
   in 进场 → wait 等你扔 → net 等服务器 → roll 朝点数减速 → sum 加成 → show 比高下 → ask 问要不要重掷 → done
   输入：手势（grab release cast tap again accept hold）、时钟（tick）、回执（receive fail）、骰子和输赢演完（settled slow bounce back won）。
   输出：emit(谁, 做什么, ...)，谁 = die rival pet ui win cam nudge feel act done。示范什么时候开始、收掉只发 nudge，几秒一次由 core/nudge.js 数。
   时间全部走 now()，自己不起定时器，由外面每帧调 tick()。 */
'use strict';
const { BEAT, BIG, NET, IDLE, HINT, SAY } = require('./beat.js'), { words, WHY } = require('../../../core/pet-words.js');
const EDGE = '别停那儿！', F = require('./fields.js'), { pullBack } = require('../../run-die/engine/roll.js');

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* 差几点就过：越近越悬 */
const tight = g => { g = Math.abs(g); return g < 2 ? 1 : g === 2 ? 0.85 : g === 3 ? 0.4 : 0; };
const keyOf = d => (d ? 1 + d.times : 0);   // 第几颗：没掷 0，头一颗 1，再掷一次加 1

const seen = d => (d.fumble ? d.n : d.total);   // 骰子上最后写几：掷出 1 就写 1

function createFlow(o) {
  const kind = o.kind, now = o.now, emit = o.emit, reduced = !!o.reduced;
  let st = 'in', q = [], seq = 0, rush = false, base = null, freed = false;
  let ver = -1, sid = '', S = null;            // 服务器最新的一份
  let cur = null, known = null, played = 0;   // 正在演的、已经知道但还没演的、演过到哪一把
  let used = false, wait = null, probe = 0;    // 重掷过没有、在等什么、刷新是什么时候发的（0 没在等）
  let checked = false, held = false, landed = 0, tense = 0, tot = 0, left = 0, taunts = 0, fidgets = 0, thrown = 0, luck = 0, sta = 0, row = [], result = null, shut = false, due = false;   // shut：外面还没让动手；due：该轮到你了，在等外面放开
  let poke = null;                             // 花幸运补点，还没回话：{at 什么时候点的, end 等到什么时候；收到了就空}
  let dump = null, deaf = 0;                   // 加成跳到底怎么做；到什么时候点了不算
  let big = null;                              // 输赢大字：{at 哪一刻出来的, off 哪一刻开始退的}

  /* ---------- 钟 ---------- */
  /* keep：看门狗和等服务器，不许被「快进」和「减弱动态」压短 */
  const later = (ms, fn, keep) => {
    const t = base === null ? now() : base, d = keep ? ms : reduced ? Math.min(ms, 120) : rush ? Math.min(ms, 40) : ms;
    const j = { at: t + d, fn, keep: !!keep, i: seq++ }; q.push(j); return j;
  };
  const drop = j => { if (j) q = q.filter(x => x !== j); };
  const wipe = () => { q = []; poke = null; };
  function tick() {
    if (freed) return;
    const t = now();
    for (let guard = 0; guard < 500; guard++) {
      let j = null;
      for (const x of q) if (x.at <= t && (!j || x.at < j.at || (x.at === j.at && x.i < j.i))) j = x;
      if (!j) break;
      drop(j); base = Math.max(j.at, t - 200);
      try { j.fn(); } finally { base = null; }
      if (freed) return;
    }
  }
  const next = () => q.reduce((m, j) => Math.min(m, j.at), Infinity);
  /* 点一下：赶到下一个落点。什么都不跳过，只是快 */
  function hurry() {
    if (st === 'sum' && dump) return dump(); if (st === 'show' && now() < deaf) return;   // 跳到底以后接着连点的那几下，不算在输赢那一屏头上
    if (rush || (st === 'show' && o.tapWin && !o.tapWin())) return;   // 光放开以前点了不算，和网页一样
    rush = true; if (st === 'roll') emit('die', 'skip'); if (st === 'show' && !o.tapWin) emit('win', 'skip');
    emit('ui', 'hurry'); const t = now();
    q.filter(j => !j.keep).sort((a, b) => a.at - b.at || a.i - b.i).forEach((j, i) => { j.at = Math.min(j.at, t + 16 + i * 22); });
  }

  /* ---------- 小指令 ---------- */
  const feel = n => emit('feel', n), say = (t, ms) => emit('ui', 'say', t || '', ms === undefined ? 0 : ms);
  const pet = (a, ...r) => emit('pet', a, ...r), foe = v => emit('rival', 'heat', v), heat = v => emit('die', 'heat', v);
  const act = a => emit('act', a.type, a.payload);
  const mine = s => (s.die && !s.die.final ? s.die.bonus.filter(b => b.k !== 'luck') : s.hand);   // 掷之前摆出来的那几条
  let rowKey, deeds;
  const packed = (list, q) => kind === 'mid' && !(q && q.mode) && list.length && list.every(b =>
    Number.isInteger(b.n) && b.n > 0 && b.n <= ({ hp: 5, deed: 3, clue: 2, side: 2 })[b.k] && b.label === WHY[b.k]);
  const setRow = (list, q) => {
    const why = F.tell(q), key = JSON.stringify([why, list]);
    if (key === rowKey) return;
    row = list; rowKey = key; emit('ui', 'row', list, why, packed(list, q) ? deeds : null);
  };

  /* ---------- 进场 ---------- */
  function open(run) {
    const s = F.read(run, kind);
    if (!s || s.off || s.error) { st = 'done'; result = { kind, off: true }; emit('done', result); return; }
    deeds = run.deeds || [];
    S = s; ver = s.ver; sid = s.sid; luck = s.luck; sta = s.sta; if ((s.die || s.ahead || {}).mode) emit('die', 'pair'); setRow(mine(s), s.die || s.ahead);   // 先有第二颗，才知道右边空多宽
    const d = s.die;
    if (d && kind === 'first') { played = keyOf(d); cur = d; emit('die', 'gone'); return finish(true); }   // 掷过了，回来接着分点：两颗早就收走了，不再摆出来
    if (d && !d.final) {                                                                                            // 掷过、没过、还没回答
      played = keyOf(d); cur = d; return stay();
    }
    if (kind === 'end') pet('up');   // 落下来的那一下在 enter 里；重进直接问的不挂，不然没人叫它落
    known = d; later(BEAT.door, () => enter());
  }
  /* 那颗没过的摆在桌上，直接问 */
  function stay() { const d = cur; tot = seen(d); emit('die', 'place', d.n, tot); foe(0.8); choose(); }
  function enter() {
    if (kind === 'end' && !reduced) {
      pet('sit');
      later(330, () => { feel('stomp'); pet('puff', 7); pet('squash', -9); emit('rival', 'hop', 12); foe(1); later(420, () => st !== 'done' && foe(0.8)); });
    } else foe(0.8);
    if (o.from) later(kind === 'end' ? 420 : 0, () => {
      emit('ui', 'arrive', reduced ? 0 : BEAT.fly); pet('watch', true);
      later(BEAT.fly, () => { emit('ui', 'arrived'); emit('die', 'show'); feel(kind === 'end' ? 'slam' : 'bounce'); pet('flinch', kind === 'end' ? 1 : 0.6); later(BEAT.ready[kind], ready); });
    }); else later(BEAT.ready[kind], ready);
  }
  // 故事页开局沿用服务器门槛和原话。单独指定奖励的较量仍用各自的台词。
  function opening() {
    if (S.say) return S.say;
    if (kind === 'end') return SAY.end;
    if (kind === 'first') {
      if (o.intro && S.stock) return S.stock;
      return words(o.prize ? 'startPrize' : 'startPlain', o.who, { n: S.need });
    }
    return o.prize ? words(S.won ? 'midAgain' : 'midFirst', o.who) : S.stock;
  }
  function ready() {
    if (st !== 'in') return; if (shut) { due = true; return; } due = false;
    say(opening(), 0); pet('act', 'talk', 1300);
    if (luck > 0) emit('die', 'turn', luck, { ms: 460 });
    hand();
  }
  /* 骰子在手边，轮到你 */
  function hand(first) {
    st = 'wait'; rush = false; held = false; wait = null; setRow(mine(S), S.die || S.ahead); emit('ui', 'hand', true);
    later(HINT.first, () => { if (st === 'wait') emit('nudge', 'start', 'die'); }, true); if (!reduced) later(first || HINT.taunt[0], taunt, true); owed();
  }
  /* 等不到、骰子回了手里，结果才来：直接演那一次，不再要人掷 */
  function owed() { if (known && checked && st === 'wait' && !held) cast(); }
  /* 外面还没准备好（故事那一页正在倒下去）：画面照常进来，就是不轮到你 */
  function hold(on) {
    if (shut === !!on) return; shut = !!on;
    if (shut) { if (st !== 'wait') return; release(); wipe(); st = 'in'; due = true; emit('ui', 'hand', false); emit('nudge', 'done'); return; }
    if (due) ready(); else if (st === 'ask') emit('nudge', 'start', 'ask');
  }
  /* 你还没动手时它的小动作，隔两三秒换一样 */
  function taunt() {
    if (st !== 'wait') return;
    if (!held) {
      const k = taunts++ % 3;
      if (k === 0) { pet('act', 'poke', 1050); emit('rival', 'hop', 7); foe(1); later(500, () => st === 'wait' && foe(0.8)); }
      else if (k === 1) { pet('act', 'sniff', 1300); pet('step', -2.4, 0.4, 3); later(1300, () => st === 'wait' && !held && pet('home', 3)); }
      else { pet('act', 'talk', 1100); pet('hop', 0); }
    }
    later(HINT.taunt[1] + taunts * 437 % HINT.taunt[2], taunt, true);
  }

  /* 掷出去了、结果还没来：眼睛不离开骰子，三四秒做一个小动作，不说话 */
  // 等的时候不空伸手：伸手就是真的去拨
  function fidget() {
    if (st !== 'net' || reduced) return;
    const k = fidgets++ % 3, own = wait && wait.type === 'accept';
    if (k === 1) pet('hop', 0); else { pet('act', 'sniff', 1100); if (own) later(1100, () => st === 'net' && pet('act', 'idle')); else pet('watch'); }
    later(IDLE.gap[0] + fidgets * 437 % IDLE.gap[1], fidget, true);
  }

  /* ---------- 拎起、甩出去 ---------- */
  function grab() {
    if (st !== 'wait' || held) return false;
    held = true; emit('nudge', 'done'); emit('die', 'grab'); emit('ui', 'hand', false, true); say(''); pet('watch'); pet('step', -1.6, 0, 4); pet('sq', -0.06); feel('grab'); return true;
  }
  /* 没松手就被打断（来电、切后台、系统手势）：放回手里，什么都不发 */
  function release() {
    if (st !== 'wait' || !held) return false;
    held = false; emit('die', 'drop'); emit('ui', 'hand', true); pet('home', 4); foe(0.8); owed(); return true;
  }
  function cast(v) {
    if (st !== 'wait') return false;
    if (!held) feel('grab');
    held = false; wipe(); rush = false; st = 'net'; thrown = now(); emit('nudge', 'done');
    emit('ui', 'cast'); emit('ui', 'retry', false); say(''); pet('watch'); pet('step', -1.6, 0, 5); pet('sq', 0.04); foe(0.45);
    emit('die', 'throw', v || [0, 0], { tense: 0.5 });
    if (known && keyOf(known) > played) { const d = known; known = null; land(d); return true; }
    wait = { type: used ? 'reroll' : 'roll', sent: false };
    wait.end = later(NET.wait, () => fail('TIMEOUT'), true); later(IDLE.first, fidget, true);
    if (probe) wait.hold = later(NET.hold, send, true); else send();   // 正在重读状态：先等它说有没有结果，免得多发
    return true;
  }
  function send() {
    if (!wait || wait.sent) return;
    drop(wait.hold); wait.sent = true; probe = 0; act(F.ask[wait.type](kind, cur));
  }
  function refresh() { probe = 1; act(F.ask.refresh()); }

  /* ---------- 回执 ---------- */
  function receive(raw) {
    if (freed || st === 'done') return;
    const s = F.read(raw, kind); if (!s) return;
    if (s.error) return fail(s.error);
    if (s.off) { wipe(); st = 'done'; result = { kind, off: true }; emit('done', result); return; }
    if (sid && s.sid && s.sid !== sid) return;      // 别的局
    if (s.ver < ver) return;                        // 迟到的
    const d = s.die, fresh = d && keyOf(d) > played;
    if (s.luck !== luck && d && d.many) emit('die', 'luck', s.luck, { ms: 170 });
    const asked = !!probe; probe = 0; S = s; ver = s.ver; sid = s.sid || sid; luck = s.luck; sta = s.sta;
    if (st === 'net' && wait) {
      if (wait.type === 'accept') {
        if (fresh) return replay(d);                // 另一台手机上重掷了
        if (d && d.final) { drop(wait.end); wait = null; cur = d; return d.ok ? plus(d) : finish(); }
        return;
      }
      if (fresh && (wait.type === 'roll' || d.rerolled)) return land(d);
      if (wait.type === 'reroll' && d && d.final) { cur = d; return bail(); }   // 另一台手机上认了
      if (!wait.sent) send();
      return;
    }
    if (st === 'ask' && d && !fresh && d.nudges > cur.nudges && (d.ok || !d.final)) { const w = poke = poke || { at: 0 }; drop(w.end); w.end = null; later(w.at + (reduced ? 0 : BEAT.spark) - now(), () => poke === w && plus(d), true); return; }
    if (st === 'ask') { if (fresh) return replay(d); if (d && d.final) { cur = d; return finish(); } if (d && keyOf(d) === played && !(d.nudges < cur.nudges)) { cur = d; offer(); } return; }
    if (st === 'wait' || st === 'in') {
      if (fresh) { known = d; owed(); }
      else if (asked && checked && d && d.final) { cur = d; bail(); }
      else if (asked && checked && !d && !s.canRoll) { wipe(); st = 'done'; result = { kind, blocked: true }; emit('done', result); }   // 现在掷不了：交还给页面
    }
  }
  /* 没成：骰子回手里，再去问一次现在是什么样 */
  function fail(code) {
    if (freed || st === 'done') return;
    if (poke && poke.end) { if (code === 'slow' || code === 'net') return; drop(poke.end); poke = null; offer(); refresh(); return; }      // 补点没成：号没变，再点还是同一次
    if (st !== 'net' || !wait) { if (code !== 'slow') probe = 0; return; }
    if (!wait.sent && code !== 'TIMEOUT') { send(); return; }      // 重读没成，那就真的发
    if (code === 'slow' || code === 'net') return;      // 总控小写的这两个是别的重读没读到，或者它那边先数完了：这一掷只听自己的钟
    const w = wait; drop(w.end); drop(w.hold); wait = null; checked = true;
    if (w.type === 'accept') { choose(); refresh(); return; }
    if (code === 'DR_NO_STA' && cur) { wipe(); sta = 0; cur.canReroll = false; emit('win', 'leave'); stay(); refresh(); return; }      // 体力在别处花掉了：那颗摆回来，按钮换成去摇球
    st = 'in'; wipe(); emit('ui', 'retry', true); emit('die', 'abort'); pet('home', 5); foe(0.8); later(NET.back, back, true); refresh();
  }
  function back() { if (st !== 'in' || wait || !checked) return; wipe(); if (lit()) emit('die', 'turn', luck, { ms: 320 }); pet('home', 5); foe(0.8); hand(); }
  function bail() { emit('die', 'abort'); finish(); }
  function replay(d) { wipe(); wait = null; used = true; emit('nudge', 'done'); emit('ui', 'ask', 0); emit('win', 'leave'); emit('ui', 'refill'); emit('die', 'reset'); if (!d.many) emit('die', 'luck', 0, { ms: 0 }); st = 'net'; emit('die', 'throw', [0, 0], { tense: 0.5 }); land(d); }

  function land(d) {
    if (wait) { drop(wait.end); drop(wait.hold); } wait = null; known = null; checked = false; st = 'roll'; cur = d; used = used || d.rerolled; played = keyOf(d);
    setRow(d.bonus, d);
    const plus = d.bonus.reduce((s, b) => s + b.n, 0), gap = d.n + plus - d.need;
    tense = d.crit || d.lucky ? 0.7 : d.n >= d.need ? 0.5 * tight(d.n - d.need) : tight(gap);
    emit('die', 'land', d.n, { tense });
    later(NET.land, () => { if (st !== 'roll') return; emit('die', 'skip'); later(600, () => settled(cur.n), true); }, true);
  }
  function bounce(i, v) { if (rush || (st !== 'net' && st !== 'roll')) return; pet('flinch', clamp(v || 0, 0.1, 1) * (st === 'net' && now() - thrown > IDLE.calm ? 0.3 : 1)); if (!i) { emit('cam', 'to', -1.2, 0); emit('rival', 'hop', 4); } }   // 网页滚的时候不震
  /* 出手：镜头往后让，抛得再高也在画里；头一下落地再慢慢推回来 */
  function toss(pw) { if (!reduced && (st === 'net' || st === 'roll')) emit('cam', 'to', -pullBack(pw), 0); }
  /* 快停了结果还没到：宠物过来，ms 以后手碰到它。at 是骰子离宠物站的地方多远、偏多少。拨完就回去 */
  function reach(ms, at) { if (rush || (st !== 'net' && st !== 'roll')) return; pet('step', at[0] + 6, at[1] - 2.2, 9); later(Math.max(0, ms - 260), () => { if (st === 'net' || st === 'roll') pet('act', 'poke', 620); }, true); }
  function flick() { later(180, () => { if (st === 'net' || st === 'roll') { pet('home', 6); pet('watch'); } }, true); }
  /* 快停了：这几个数里有的够、有的不够，它就慌 */
  function slow(near) {
    if (rush || st !== 'roll') return;
    emit('cam', 'to', 0.2 + 0.35 * tense, 0);
    const plus = cur.bonus.reduce((s, b) => s + b.n, 0), ok = (near || []).map(k => k + plus >= cur.need || k <= cur.luck);
    if (!(ok.includes(true) && ok.includes(false))) { pet('sq', 0.1); return; }
    say(EDGE, 900); for (let i = 1; i < 4; i++) later((i - 1) * 110, () => { if (st !== 'roll') return; pet('sq', 0.2); pet('pose', 'walkf', i % 2 ? 5 : 13); pet('step', -i, 0, 14); pet('squash', -1.6); });   // 往前冲三步。碰不着骰子：stage.js 一直让它隔着一个身位
  }

  /* ---------- 落定 → 停 → 加成 → 比 ---------- */
  function settled() {
    if (st !== 'roll') return;
    const d = cur, n = d.n, plus = d.bonus.reduce((s, b) => s + b.n, 0), gap = n + plus - d.need, sure = d.bonus.reduce((s, b) => s + Math.min(0, b.n), n) >= d.need, near = !sure && Math.abs(gap) < 3;
    wipe(); st = 'sum'; dump = null; landed = base === null ? now() : base; tot = n;
    feel(d.crit ? 'crit' : 'slam'); say(''); pet('ln', 0); heat(1);
    if (!sure && plus) { pet('sq', -0.05); pet('act', 'sniff'); } else pet('watch');
    if (d.lucky) {      // 落在幸运面上：小得可怜，看着就是输。它先得意，停一口气，剩下的归输赢组
      if (kind === 'mid') emit('ui', 'dim');
      heat(0); foe(1); pet('sq', 0); pet('home', 7); say(SAY.fool(n), BEAT.fool[0] + 120);
      later(130, () => { pet('act', 'talk', BEAT.fool[0]); pet('squash', 3); emit('rival', 'hop', 8); });
      later(BEAT.fool[0] + 130, () => { pet('pose', 'idle', 8); later(BEAT.fool[1], verdict); });
      return;
    }
    if (d.fumble) {      // 掷出 1：骰子磕一下歪倒，它先愣住再乐。加成不飞，加了也是输
      emit('die', 'tip'); feel('bounce'); pet('pose', 'idle', 10);
      later(BEAT.flop[0], () => { pet('act', 'cheer'); pet('hop', 1.4); emit('rival', 'hop', 8); foe(1); });
      later(BEAT.flop[0] + BEAT.flop[1], verdict); return;
    }
    const list = d.bonus, B = BEAT.sum, end = ms => later(ms, verdict, true); left = list.length;
    if (!left) return void later(BEAT.bare, () => { if (tot !== d.total) { tot = d.total; emit('die', 'face', String(tot), { ms: 90 }); } verdict(); });
    if (d.crit) return void later(kind === 'first' ? BEAT.bare : BEAT.crit[0], () => later(BEAT.crit[1], verdict));
    /* 一条一条来：每条撞上的那一刻都从停住算起，手机再忙、减弱动态都是同一张时间表。li 是过门槛的那一条；扣的先掉完，加的才起飞 */
    let sum = n, li = -1, lv = 0, red = false; if (d.ok && !sure) list.forEach((b, i) => { sum += b.n; if (li < 0 && b.n > 0 && sum >= d.need) li = i; });
    const tail = !d.ok && near ? B.near : B.tail, room = B.all - B.hold - B.wing - tail - (li < 0 ? 0 : B.breath);
    const gap1 = Math.min(B.gap, room / Math.max(1, left - 1)), at = i => B.hold + (list[i].n < 0 ? 0 : B.wing) + i * gap1 + (li >= 0 && i >= li ? B.breath : 0);
    // 路上的常规加成按回执逐条入账。有扣分、双骰时保留原来的原因和顺序。
    const A = BEAT.trail, compact = packed(list, d);
    const count = li < 0 ? left : li, span = Math.min(A.span, 150 + Math.max(0, count - 2) * 100);
    const launch = i => {
      const u = count > 1 ? i / (count - 1) : 0;
      return B.hold + span * u * (1.15 - .15 * u);
    };
    const show = (leap, step) => {
      emit('die', 'face', String(tot), { ms: 90 }); emit('die', 'kick', leap ? 1.3 : 1.1); emit('feel', leap ? 'leap' : 'tick', step);
      if (leap) { emit('die', 'glow', true); heat(1); pet('puffAt', 5); emit('rival', 'hop', 9); foe(0.3); pet('step', 3, -0.8, 9); pet('squash', -7); emit('cam', 'to', 0, 0); pet('pose', 'idle', 10); }
      else if (!sure) { pet('flinch', 0.4); pet('nudge', 0.3, -0.06, 7); }
    };
    rush = false; emit('ui', 'sum');
    list.forEach((b, i) => {
      if (compact && li >= 0 && i > li) return;
      const wing = compact ? (i === li ? A.leap : A.wing) : B.wing, breath = compact ? A.pause : B.breath;
      const start = i === li ? (i ? launch(i - 1) + A.wing : B.hold) + breath : launch(i);
      const spread = compact && i !== li && b.n > 1 && (b.k === 'hp' || b.k === 'deed') ? A.spread : 0;
      const down = b.n < 0, t = compact ? start + wing : at(i), fly = () => emit('ui', 'fly', i, reduced ? 0 : wing + spread);
      if (i === li) later(t - wing - breath, () => { heat(0.4); foe(1); say(SAY.wait, 620); pet('pose', 'walkb', 1); pet('sq', -0.12); later(breath * 0.6, () => { pet('pose', 'walkq', 1); pet('sq', 0); }, true); }, true);
      if (!down) later(t - wing - spread, fly, true);
      later(t, () => {
        left--; tot += b.n; if (!left) tot = d.total;            // 合计对不上，以服务器为准
        lv += down ? -1 : 1; if (down) fly(); emit('ui', 'hit', i);
        if (down !== red && i !== li) { red = down; emit('die', 'glow', down ? false : null); }      // 扣的那条往红走，加回来就褪掉
        if (compact && i === li && left) { left = 0; tot = d.total; emit('ui', 'all'); }
        show(i === li, lv); if (!left) end(tail);
      }, true);
    });
    /* 点一下跳到底：剩下的一次加完，只震一下 */
    dump = () => {
      if (!left) return; const leap = li >= list.length - left; wipe(); lv += list.slice(-left).reduce((s, b) => s + (b.n < 0 ? -1 : 1), 0); left = 0; tot = d.total;
      say(''); pet('sq', 0); emit('ui', 'all'); if (red && !leap) emit('die', 'glow', null); show(leap, lv); deaf = now() + 90 + BIG.in; end(90);
    };
  }
  /* 交给输赢组：从这里到它演完，宠物和两颗骰子的光都归它 */
  function verdict() {
    if (st !== 'sum') return;
    const d = cur; wipe(); st = 'show'; rush = false; tot = seen(d);
    emit('cam', 'to', 0, 0); pet('sq', 0); pet('ln', 0); pet('free'); say('');
    const next = kind === 'first' && d.ok && S.clue ? BEAT.clue : 0;      // 后面还要递线索：输赢那段演到交接的时候先放手，余光接着亮
    emit('win', 'play', { next, kind, ok: d.ok, n: d.n, total: tot, need: d.need, crit: d.crit, lucky: d.lucky, luck: d.luck, again: asks(d), landed, at: base === null ? now() : base });      // at：该开演的那一刻。从这一格算会晚半格，光圈放开那几下看得出来
    // tick 前停顿，base 最多落后 200 毫秒；playWin 内停顿则可能更久。
    const t = now(), late = kind === 'first' && base !== null && t - base >= 200;
    // 离时限不到两个退场那么久（含过了时限，比如切出去几秒再回来）：时限让路，停够点了快进那么久，不能一闪就收。
    const due = landed + NET.limit - next, end = late && due - t < 2 * BIG.out ? t + BIG.fast : due;
    // 进场 20 + 比分过渡 420，若连快进的停留和退场也放不下，只让这次横幅直接到位。
    const left = end - t, still = late && left < 440 + BIG.fast + BIG.out;
    if (late) base = t;
    big = { at: base === null ? t : base, off: 0, end: late ? end : Infinity }; emit('ui', 'big', still ? { ...d, still } : d);
    if (!d.ok && kind !== 'end' && !asks(d)) {
      const tuck = kind === 'first' && o.intro && S.stock && !S.say;
      const line = tuck ? '先不给，路上再问我。' : words(kind === 'first' ? 'startLost' : 'midLost', o.who);
      later(BIG.talk, () => say(line, 0), true);
    }
    const hold = BIG.in + BIG.rest;
    later(late ? Math.min(hold, left - (still || reduced ? 0 : BIG.out)) : hold, hide, true);
    if (kind === 'end' && !asks(d)) later(BIG.in + BIG.rest + BIG.out + BEAT.bow, won, true);      // 后面接结局：不等输赢那段演到底，大字没了就收
    later(late ? left : Math.max(300, end - now()), () => { if (st === 'show') { emit('win', 'skip'); won(); } }, true);   // 再慢也不让手干等
  }
  /* 没过就问：再掷一次花 1 点体力，有几点就能再掷几次；没有体力，先去摇球。旧后端只问一次，花光幸运 */
  const asks = d => !d.ok && !d.final && (d.many || (d.canReroll && !used && luck > 0));
  const lit = () => luck > 0 && (!used || !cur || cur.many);      // 骰子上幸运那一面还亮着
  const offer = () => emit('ui', 'ask', cur.many ? (cur.canReroll ? Math.max(1, sta) : -1) : luck, cur.many, cur.canNudge ? luck : 0);
  /* 大字停够、退干净了才往下走：按钮、纸条、它的下一句都排在后面。点了快进可以早一点；输了它正说着话，照样让人读完 */
  function hide() { if (big && !big.off) { big.off = base === null ? now() : base; emit('ui', 'big', null); } }
  function clear(fn) {
    if (st !== 'show') return; const t = base === null ? now() : base, w = big; if (!w) return fn();
    const min = Math.min(w.end, w.at + BIG.in + (rush && cur.ok ? BIG.fast : BIG.rest)); if (!w.off && t >= min) hide();
    const left = w.off ? Math.min(w.end, w.off + BIG.out) - t : min - t; if (left > 0) { later(left, () => clear(fn), true); return; } big = null; fn();
  }
  function won() { clear(() => { wipe(); rush = false; if (asks(cur)) choose(); else finish(); }); }

  /* 输赢那段叫我接手：结果先报出去，画面留着 */
  function handoff() { if (kind === 'first') clear(() => finish()); }

  /* ---------- 它一步一步过来收你的骰子。再把骰子拎起来、或者点那几颗星，就是再掷 ---------- */
  function choose() {
    wipe(); st = 'ask'; rush = false; emit('win', 'share'); offer(); say(SAY.ask, 0); heat(0.55);
    let s = 0;
    const step = () => {
      if (st !== 'ask') return; s = Math.min(5, s + 1); pet('close', s / 5); pet('act', s < 5 ? 'walkf' : 'idle', s < 5 ? 420 : 900); pet('squash', -1.5); heat(0.55 - s * 0.07);
      later(s < 5 ? BEAT.walk : BEAT.stay, step);
    };
    later(BEAT.walk, step);
    later(HINT.first, () => { if (st === 'ask' && !shut) emit('nudge', 'start', 'ask'); }, true);
  }
  function again(hand2) {
    if (st !== 'ask' || shut || poke) return false; const many = cur.many;
    if (many && !cur.canReroll) { if (hand2) return false; feel('press'); act(F.ask.ball()); return true; }      // 问的这一屏原样留着，补上了按钮自己换回来
    emit('nudge', 'done'); wipe(); st = 'in'; used = true; checked = false; const L = many ? 1 : luck, w = hand2 ? 200 : 340;
    emit('ui', 'burn', L, 34, reduced ? 0 : w, many); emit('ui', 'ask', 0); feel('burn');
    pet('act', 'poke', 700); pet('hop', 1); pet('home', 9); say(SAY.re, 1100); emit('ui', 'refill');
    emit('die', 'reset'); emit('die', 'face', null, { ms: 0 }); emit('die', 'turn', luck, { ms: 240 });
    if (many) sta--; else luck = 0; let k = L;       // 先看清手里有什么，再花掉
    for (let i = 0; i < L; i++) later(i * 34 + w, () => {
      emit('die', 'kick', 1.2); feel('tick'); if (--k) return;
      if (many) heat(0.8); else { emit('die', 'luck', 0, { burn: true, ms: 600 }); heat(0.2); } foe(0.8); emit('win', 'leave'); hand(HINT.taunt[3]);
      if (!many) later(700, () => { if (st === 'wait' && !held) emit('die', 'turn', 0, { ms: 320 })   /* 0 就是 20 那一面，传 20 会被当成 5 */; });
      if (hand2) emit('ui', 'regrab');
    });
    return true;
  }
  /* 差一点：花 1 点幸运，合计加 1。回话没到以前再点都不算；够没够听服务器的 */
  function nudge() {
    if (st !== 'ask' || shut || poke || !cur.canNudge || !luck) return false;
    emit('nudge', 'done'); poke = { at: now(), end: later(NET.poke, () => fail('TIMEOUT'), true) }; feel('press'); emit('ui', 'spark', reduced ? 0 : BEAT.spark); act(F.ask.nudge(kind, cur)); return true;
  }
  function plus(d) {
    poke = null; cur = d; tot = d.total; emit('die', 'face', String(tot), { ms: 90 }); emit('die', 'kick', d.ok ? 1.3 : 1.1); feel(d.ok ? 'leap' : 'tick'); if (!d.ok) { offer(); pet('flinch', 0.4); return; }
    wipe(); st = 'sum'; dump = null; rush = false; landed = base === null ? now() : base; emit('ui', 'ask', 0); say(''); emit('win', 'leave'); pet('home', 9); pet('puffAt', 5); emit('rival', 'hop', 9); foe(0.3); later(BEAT.over, verdict);
  }
  function accept() {
    if (st !== 'ask' || shut || poke) return false;
    wipe(); st = 'net'; say(''); emit('nudge', 'done'); emit('ui', 'ask', 0); feel('press'); pet('close', 1); pet('act', 'idle');
    wait = { type: 'accept', sent: true }; wait.end = later(NET.wait, () => fail('TIMEOUT'), true); later(IDLE.first, fidget, true);
    later(IDLE.first, () => say(SAY.wait, 0), true); later(IDLE.lost, () => say(SAY.lost, 0), true);   // 骰子早停了，不出声就像卡死（真机 12-26：断网二十秒什么都没有）。有了结果、按钮回来都会换掉这一句
    act(F.ask.accept(kind)); return true;
  }
  function tap() { if (st === 'roll' || st === 'sum' || st === 'show') { hurry(); return true; } return false; }

  function finish(resumed) {
    const d = cur; wipe(); wait = null; st = 'done'; say(''); emit('nudge', 'done'); emit('ui', 'ask', 0);
    result = { kind, n: d.n, total: d.total, need: d.need, ok: d.ok, crit: d.crit, lucky: d.lucky, rerolled: d.rerolled, rerolls: d.times, extra: d.extra, base: d.base };
    if (resumed) result.resumed = true;
    if (kind === 'first') emit('win', 'leave');      // 开局后面还有两屏，把灯收掉；别的就亮着，跟整屏一起淡掉
    emit('done', result);
  }

  /* 切到后台那一段不算：回来接着等、接着滚 */
  function nap(ms) { if (st === 'net' || st === 'roll') q.forEach(j => { j.at += ms; }); }
  /* 按了返回：以后什么都不演、不报。已经扔出去、还没来得及问服务器的那一掷照样问，免得白扔 */
  function quit() { if (st === 'net' && wait && !wait.sent) send(); wipe(); wait = null; held = false; st = 'done'; }

  return {
    nudge, quit, nap, open, tick, next, hold, grab, release, cast, tap, again, accept, receive, fail, bounce, toss, reach, flick, slow, settled, back, won, handoff,
    free() { wipe(); freed = true; st = 'done'; },
    get st() { return st; }, get held() { return held; }, get cur() { return cur; }, get used() { return used; }, get asking() { return wait ? wait.type : ''; }, get luck() { return luck; }, get more() { return st === 'ask' && !!cur && (!cur.many || cur.canReroll); },
    get result() { return result; }, get landed() { return landed; }, get jobs() { return q.length; }, get shown() { return tot; }, get row() { return row; }
  };
}
module.exports = { createFlow };
