/* 输赢那一下的时间线。纯函数：给定这一把，任何一刻 t（毫秒）该是什么样，只由 t 决定。
   所以快进、跳过、慢放都到同一个画面，node 里也能一格一格查。
   一条规则，输赢共用：你那颗骰子里的光，沿着地面朝它那颗走，是一整条，掷出几点走多远。
   够到了 → 压灭它，全场暗到底，停一口气，光从你那颗里放开。没够到 → 光走到哪儿停在哪儿，退回来，差的那一截变红留在地上。不写字。 */
const { SPREAD, FAR } = require('./shaders.js');
/* 毫秒。run 光走前面那些格；last 最后两格各走多久（险胜才慢）；still 压灭以后的静；stop 放开第一帧定住 */
const TIME = {
  edge: { run: 420, last: 230, still: 260, stop: 90 },     // 赢 0～1 点
  win: { run: 380, last: 90, still: 170, stop: 60 },       // 赢 2～5 点
  big: { run: 300, last: 0, still: 110, stop: 50 },        // 赢 6 点以上：不卖关子
  crit: { run: 170, last: 0, still: 430, stop: 100 },      // 掷出 20：一下到头，静得最久
  near: { run: 420, last: 230, reach: 460, ebb: 620 },     // 差 1～2 点：伸过去够，够不着，退
  far: { run: 380, last: 0, reach: 90, ebb: 760 },         // 差得多：走到哪儿算哪儿
  lucky: { run: 280, last: 0, lose: 260, pull: 320, still: 200, stop: 110 }   // 落在幸运面：先走几格就灭，再把它那颗的光倒着吸回来
};
const TAIL = { first: { edge: 1625, win: 1270, big: 880, crit: 2015, near: 1250, far: 1150, lucky: 1700 }, mid: { edge: 1380, win: 1150, big: 960, crit: 1850, near: 880, far: 880, lucky: 1600 }, end: { edge: 2150, win: 1700, big: 1300, crit: 2500, near: 1500, far: 1750, lucky: 2000 } };
/* LIMIT：从落定到能点一共不超过这么久（留 150 给一帧的误差）。OWN：这一段自己最多这么久，够网页最长的那种演完（结尾掷出 20 是 3100） */
const PACE = { first: 1, mid: .74, end: .86 }, LIMIT = 3850, OWN = 3500, HAND = 3940, AGAIN = 950, STILL = 1300, HANDOFF_STILL = 1700;   // STILL：减弱动态时画面不动，但要留够看清差几格的时间
const TALK = 420;   // 输了，这一刻它开口（run-duel/engine/beat.js 的 BIG.talk）
/* 赢了，一圈光贴着地漫开：多久走到画面边、走多远、掷出 20 的第二圈晚多久 */
const RING = { ms: .9, far: 62, next: .42 };
const ringAt = (e, k) => (e <= 0 ? [0, 0] : [RING.far * Math.pow(e / RING.ms, 1.6), Math.min(1.3, k) * sm(0, .07, e) * (1 - sm(RING.ms * .72, RING.ms * 1.2, e))]);
const LOUD = { first: .72, mid: .9, end: 1.12 }, GROW = { edge: 1.12, win: .92, big: .86, crit: 1.3, lucky: 1.1 }, ZOOM = { edge: 1.17, win: 1.08, big: 1, crit: 1.24, lucky: 1.2, near: 1.13, far: 1.02 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, out = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3), exp = Math.exp;

function tierOf(o) { const by = o.total - o.need; return o.ok && o.lucky ? 'lucky' : o.ok ? (o.n === 20 || o.crit ? 'crit' : by <= 1 ? 'edge' : by <= 5 ? 'win' : 'big') : by >= -2 ? 'near' : 'far'; }
/* 落定到这里过了多久。外面不说，就按原型较量那边的时间表估 */
function beforeOf(o, tier) { const plus = o.total - o.n, by = o.total - o.need; return tier === 'lucky' ? 1150 : o.n === 20 ? 350 : leapOf(o, tier) ? 1900 : plus > 0 ? (by >= -2 ? 1000 : 720) : 380; }
const leapOf = (o, tier) => !!o.ok && tier !== 'lucky' && o.n !== 20 && o.n < o.need && o.total > o.n;

/* o: {kind, ok, n, total, need, crit, lucky, luck, again, next 后面还有一段要多少毫秒（递线索）, before 落定到现在多少毫秒, dPet 你那颗离宠物多远, right 它那颗在它哪一边, pale 地有多亮 0～1, kind3 主题编号, quiet} */
function plan(o) {
  const kind = PACE[o.kind] ? o.kind : 'mid', tier = tierOf(o), ok = !!o.ok, lucky = tier === 'lucky', full = lucky && o.luck >= 5, again = !ok && !!o.again, need = Math.max(1, o.need), Q = {};
  const leap = leapOf(o, tier); Object.keys(TIME[tier]).forEach(k => { Q[k] = k === 'stop' ? TIME[tier][k] : TIME[tier][k] * PACE[kind] * (leap ? .66 : 1); });   // 最后那颗加成已经替这一把悬过一次了，光不再慢慢走
  const before = o.before == null ? beforeOf(o, tier) : Math.max(0, o.before), loud = LOUD[kind] * (ok ? GROW[tier] : 1) * (full ? 1.18 : 1), reach = ok && !lucky ? need : clamp(o.total, 0, need);   // 赢了就亮满：掷出 20 不算加成，要 22 也得亮满 22 格
  const nl = Math.min(2, reach), n0 = reach - nl, tRun = Q.run * (Q.last ? n0 / need + .25 : reach / need + .15), tHead = lucky ? Q.run : tRun + nl * Q.last, tFlip = tHead + (Q.lose || 0), tPull = tFlip + (Q.pull || 0);
  const tFree = lucky ? tPull + Q.still : ok ? tHead + Q.still : tHead + Q.reach, turn = ok ? Q.stop : Q.ebb, room = Math.min(LIMIT - before, OWN) - tFree - turn;
  const tail = Math.min(again ? AGAIN : TAIL[kind][tier], OWN - tFree - turn, Math.max(700, room)), tEnd = o.quiet ? (kind === 'mid' ? STILL : HANDOFF_STILL) : tFree + turn + tail, tPet = SPREAD * Math.pow((o.dPet || 10) / FAR, .4545);
  /* 险胜不灭它那颗，两颗一起亮。它那颗灭到几成：网页从光头到了以后 72 毫秒才开始灭，90 毫秒灭完，光一放开就停在那儿。所以大胜、小胜灭不透，还看得见一点。减弱动态时网页只关灯、不压黑，留一丝丝是为了让它把灯关掉 */
  const tOff = lucky ? tPull : tHead + 72, dark = tier === 'edge' ? 0 : o.quiet ? .004 : clamp((tFree + 8 - tOff) / 90, 0, 1);
  /* 交接：后面还要递线索，就提前把宠物让出去，落定到交接再加上那一段不超过 HAND；光照样演到 tEnd */
  const tHand = o.next > 0 ? Math.min(tEnd, Math.max(o.quiet ? 0 : tFree + turn, HAND - before - o.next)) : null;
  const p = { kind, tier, ok, lucky, full, again, need, n: o.n, total: o.total, by: o.total - o.need, Q, before, loud, reach, n0, tRun, tHead, tFlip, tPull, tFree, turn, tail, tEnd, tPet, tOff, dark, tHand, late: 0, right: !!o.right, pale: o.pale || 0, look: o.kind3 || 0, quiet: !!o.quiet, cues: [], shots: [], walk: null, warm: null };
  /* 输的时候一秒最多暗 1.1：开头那几下本来就暗得慢，从慢变快的那一刻起才开始限，所以比匀速晚一点 */
  { const T = Math.max(200, tHead * .8); for (let t = 0; t <= T; t += 4) { const k = sm(0, T, t); p.late = Math.min(p.late, (.5 + .12 * k) * k - t / 1000 * 1.1); } }
  cues(p); lens(p); return p;
}
const headAt = (p, t) => { const Q = p.Q; if (!Q.last) { const u = clamp(t / (p.lucky ? p.tHead : p.tRun), 0, 1); return p.reach * (p.tier === 'crit' ? u * u : u); } if (t < p.tRun) return p.n0 * clamp(t / p.tRun, 0, 1); const u = (t - p.tRun) / Q.last, k = Math.floor(u); return Math.min(p.reach, p.n0 + k + sm(0, .75, u - k)); };

/* 什么时候做什么。who: pet / die / rival / feel / tone。keep：跳过的时候也得补上；其余的跳过就不做了 */
function cues(p) {
  const { ok, tier, lucky, kind, Q, tFree, tHead, tOff, tFlip, tPull, right, loud, tPet } = p, tEnd = p.tHand == null ? p.tEnd : p.tHand - 20, L = p.cues, add = (t, who, what, a, keep) => L.push({ t, who, what, a: a || [], keep: !!keep });
  const pose = (t, k, f, lit) => add(t, 'pet', 'pose', [k, f, { lit: !!lit }]), act = (t, k) => add(t, 'pet', 'act', [k]), sq = (t, v) => add(t, 'pet', 'squash', [v]), ln = (t, v) => add(t, 'pet', 'lean', [v]), hop = (t, v) => add(t, 'rival', 'hop', [v]), feel = (t, n) => add(t, 'feel', n), sag = (t, v) => add(t, 'sag', v), shiver = (t, v) => add(t, 'shiver', v);
  const mine = tier === 'crit' || tier === 'big' ? 'big' : lucky ? 'luck' : tier === 'edge' ? 'close' : ok ? 'win' : 'lose';   // 掷出 20 落定时骰子已经响过 crit，这里是大胜那一下
  if (p.quiet) { const LAST = ok ? 'sad' : 'cheer'; add(0, 'die', 'glow', [tier === 'crit' ? 'crit' : lucky ? 'luck' : ok], true); if (lucky) add(0, 'tone', 'gold', [], true); if (tier === 'edge') add(0, 'rival', 'glow', [true], true); else if (ok) add(0, 'rival', 'off', [], true); act(0, LAST); add(0, 'feel', mine, [], true); p.last = ['act', LAST]; return; }
  /* lit：网页这几下写了左右翻，可是翻得太晚，画面上没翻，只有照在它身上的光换了一边。照画面做：身子不翻，光换边 */
  /* 光走过去，每过一点手里跟着轻轻响；最后两格重一点 */
  { let was = 0, at = -99; const end = lucky ? tHead : p.tHead; for (let t = 0; t <= end + 16; t += 8) { const h = Math.floor(headAt(p, t) + 1e-6), left = p.reach - h; if (h > was) { was = h; if (t - at > 55 || Q.last && left < 2) { at = t; feel(t, !lucky && left < 2 && Q.last ? 'last' : 'tick'); } } } }
  if (!lucky) { sq(0, -.8); pose(0, 'idle', 10); }
  if (lucky) {
    act(60, 'cheer'); sq(60, -2); pose(Math.min(tFlip, 390), 'cheer', 5); sq(tFlip, 1.2); feel(tFlip, 'burn'); sq(tPull, -1.4);          // 手举到一半，看着自己的光被抽走；举到头的那几格不用，镜头正推近，会伸到屏幕外面
    add(tFlip, 'tone', 'gold', [], true); add(tFlip, 'die', 'glow', ['luck'], true); add(tOff, 'rival', 'off', [], true); feel(tPull, 'tick');
    let was = 0, at = 0; for (let t = tFlip; t < tPull; t += 8) { const f = (t - tFlip) / Q.pull, h = Math.floor(p.need * f * f * (1.6 - .6 * f)); if (h > was) { was = h; if (t - at > 40) { at = t; feel(t, 'tick'); } } }
  } else if (ok) { if (tier === 'edge') { add(tHead + 35, 'ring', 'rival'); add(tFree, 'rival', 'glow', [true], true); hop(tFree, 4); } else { add(tOff, 'rival', 'off', [], true); } if (tier !== 'edge') add(tFree, 'ring', 'rival'); sq(tHead + 35, -.7); feel(tHead + 35, 'hit'); }
  /* 你赢，它泄气：愣住 → 看自己的骰子 → 不服 → 垂下去 → 偷看你一眼 */
  if (ok) {
    if (!lucky) add(tFree, 'die', 'glow', [tier === 'crit' ? 'crit' : true], true); add(tFree, 'feel', mine, [], true);
    const a = tFree + Q.stop + tPet, room = tEnd - a, brief = room < 1500, z = brief ? clamp(room / 1350, .4, .85) : Math.min(clamp(room / 2450, .6, 1), (room - 40) / 2440);   // 时间短的那版不拱骰子，直接泄气
    pose(a, 'idle', 0); sq(a, -5 - 2 * loud); ln(a, (right ? -1 : 1) * 1.3); hop(a, 6 + 3 * loud); feel(a, 'bounce');
    pose(a + 130 * Math.min(1, z * 1.6), 'idle', 10); sq(a + 130 * Math.min(1, z * 1.6), 3);                                                  // 睁大眼，定住
    pose(a + 560 * z, 'sniff', 5, right); ln(a + 560 * z, right ? .7 : -.7);                                      // 低头看那颗
    if (!brief) { const b = a + 900 * z, c = a + 1130 * z; pose(b, 'sniff', 10, right); sq(b, -2.4); hop(b, 3); ln(b, right ? 1 : -1);   // 拱一下，不亮
      pose(c, 'poke', 4, !right); sq(c, -4.5); hop(c, 6); feel(c, 'bounce'); sq(a + 1240 * z, 3.4); }                  // 再来一下，还是不亮
    const s = a + (brief ? 1000 : 1500) * z; act(s, 'sad'); sq(s, 2.6); sag(s, -.03);                              // 一口气放掉；这套图本来就蹲着，再压只压一点点，不然脸是扁的
    if (!brief) { const b = a + 2080 * z, c = a + 2440 * z; pose(b, 'idle', 21); sag(b, -.02); sq(b, 1.4); act(c, 'sad'); sag(c, -.035); sq(c, -1.8); }   // 抬眼看你，被逮到，又低下去
    if (tier === 'crit' && p.tail > 640) { feel(tFree + Q.stop + 620, 'slam'); sq(tFree + Q.stop + 620, -3); }
    if (p.full && p.tail > 520) { feel(tFree + Q.stop + 500, 'slam'); sq(tFree + Q.stop + 500, -2.4); }
    p.last = ['act', 'sad'];
  } else {
    /* 你输，它得意：先装没事 → 憋着 → 憋不住 → 发现你在看。还能再掷时只演到装没事 */
    const a = tFree, room = tEnd - a - 20; add(a, 'die', 'glow', [false], true); add(a, 'feel', 'lose', [], true); const talks = !p.again && kind !== 'end'; if (!talks) { pose(a + 60, 'idle', 24); sq(a + 60, 1.6); }
    if (p.again) { pose(a + 520, 'sniff', 10, right); pose(a + 900, 'idle', 21); sq(a + 900, 1); p.last = ['pose', 'idle', 21, { lit: false }]; }
    else if (kind === 'end') { const z = Math.min(1, room / 1800), at = m => a + m * z; pose(at(330), 'sniff', 18, !right); sq(at(330), 1.6); shiver(at(330), 26); shiver(at(640), 0); act(at(640), 'cheer'); sq(at(640), -4); add(at(640), 'pet', 'hop', [1.4]); hop(at(640), 8);
      pose(at(1130), 'idle', 7); sq(at(1130), -1.4); act(at(1290), 'walkf'); p.walk = [at(1290), at(1720)]; pose(at(1720), 'sniff', 5, right); sq(at(1720), -1.6); feel(at(1720), 'gain'); p.warm = at(1720); p.last = ['pose', 'sniff', 5, { lit: right }]; }   // 收住，走过来，把它那点光分你
    else if (talks) { act(TALK, 'talk'); sq(TALK, 2.4); add(TALK, 'pet', 'hop', [.6]); hop(a + 60, 5);   // 张着手把那句说出来，像没事一样
      const b = Math.max(a + 60, TALK + 460), z = Math.min(1, (tEnd - 20 - b) / 1300), at = m => b + m * z; pose(at(0), 'idle', 24); sq(at(0), 1.6);   // 别过脸，装没事
      pose(at(360), 'sniff', 18, !right); sq(at(360), 1.6); shiver(at(360), 26); shiver(at(760), 0); sq(at(760), -4); act(at(850), 'cheer'); add(at(850), 'pet', 'hop', [1]); hop(at(850), 8);   // 憋着抖，憋不住了
      const c = at(850) + 330 * z; pose(c, 'cheer', 5); for (let t = c + 200; t < tEnd - 100; t += 260) sq(t, -1.6); p.last = ['pose', 'cheer', 5, { lit: false }]; }   // 张着手笑，一顿一顿；手不再举过头顶，不然挡着那句话
  }
  L.forEach((c, i) => { c.i = i; }); L.sort((x, y) => x.t - y.t || x.i - y.i);
}
/* 镜头：凑近多少、什么时候松开。每一条 [时刻, 推到多近, 一下子给多少速度, 往上顶多少, 盯着谁] */
function lens(p) {
  const go = p.tFree + (p.Q.stop || 0), s = p.shots; if (p.quiet) return; s.push([0, ZOOM[p.tier], null, null, 'mid']);
  if (p.tier === 'crit') s.push([p.tHead + 35, ZOOM.crit * 1.03]); if (p.lucky) s.push([p.tFlip, ZOOM.lucky * (p.full ? 1.05 : 1), null, null, 'die']);
  if (p.ok) s.push([go, 1, -2.4 * p.loud, -.02 * p.loud]); else s.push([p.tFree, 1]);
  if (p.tier === 'crit') s.push([go + 620, 1, null, -.014]); if (p.full) s.push([go + 500, 1, null, -.012]);
}
/* 镜头是一根弹簧，阻尼比 1，推过去、松开都一次到位；用固定步长往前推，快进慢放都一样 */
function camera(p) {
  const H = 4, st = { t: 0, z: 1, v: 0, k: 0, zt: 1, who: 'mid', i: 0 };
  return { st, to(t) { while (st.t + H <= t) { st.t += H; while (st.i < p.shots.length && p.shots[st.i][0] <= st.t) { const q = p.shots[st.i++]; st.zt = q[1]; if (q[2] != null) st.v = q[2]; if (q[3] != null) st.k = q[3]; if (q[4]) st.who = q[4]; } const h = H / 1000; st.v += ((st.zt - st.z) * 95 - st.v * 19.5) * h; st.z += st.v * h; st.k -= st.k * (1 - exp(-h * 11)); } return st; },
    end() { st.t = 1e9; st.z = 1; st.v = 0; st.k = 0; st.i = p.shots.length; return st; } };
}

const gone = (p, t) => (p.ok ? clamp((t - p.tOff) / 90, 0, p.dark) : 0);
/* t 这一刻的灯。hers 是它那颗的热度；off 是它那颗灭了几成 */
function at(p, t) {
  const { ok, lucky, full, tier, Q, need, reach, loud, again, look, tFree, tHead, tFlip, tPull } = p;
  const u = { dim: 0, glo: 0, beams: 0, ka: 0, kb: 0, t: 0, R: 0, lit: 0, r1: 0, ra1: 0, r2: 0, ra2: 0, after: 0, au: 0, aR: 0, aP: -99, full: full ? 1 : 0, core: 0, veil: 0, rim: 1, on: 0, petHers: 0, op: 0, head: 0, tot: ok ? 99 : p.total, wane: 0, ember: 0, bright: 1, bk: 0, heat: 0, hers: 0, off: 0, slide: 0, walk: 0, warm: 0 };
  if (p.quiet) { /* 减弱动态：直接是结果。光已经铺开，或停在差的那几格 */
    Object.assign(u, { heat: ok ? 1 : .2, hers: ok && tier !== 'edge' ? 0 : 1, off: ok ? p.dark : 0, op: 1, head: reach, ember: ok ? 0 : 1, dim: ok ? 0 : .45, wane: ok ? 1 : 0, ka: ok ? .5 : .16, kb: tier === 'edge' ? .6 : ok ? 0 : .7, petHers: ok ? 0 : .9 });
    if (tier === 'crit') Object.assign(u, { glo: .6, beams: 1 }); if (ok) Object.assign(u, { t: 9, R: 60, lit: .22, on: .7, core: .3 }); if (lucky) Object.assign(u, { au: full ? 1.3 : 1, aR: 90, bk: need }); if (ok) u.after = tier === 'crit' ? .2 : .22; return u; }
  const soft = v => ok ? v : Math.min(v, t / 1000 * 1.1 + p.late), hd = headAt(p, t);   // 输的时候慢慢暗，不砸你一下
  if (lucky && t < tFree) { /* 先输掉：光走不了几格就灭。然后它那颗的光倒着流回来，流到你那颗里变成金的 */
    const d0 = sm(0, 260, t), out0 = sm(tHead, tFlip, t), f = clamp((t - tFlip) / Q.pull, 0, 1), pull = f * f * (1.6 - .6 * f), got = sm(tPull, tPull + 90, t), rest = 1 - pull;
    u.op = d0 * (1 - .75 * got); u.head = hd * (1 - out0); u.bk = need * pull; u.bright = .55 + .75 * sm(0, .1, f); u.dim = (.6 + .1 * out0 + .12 * got) * d0; u.ka = .2 * (1 - out0) + .62 * pull * (1 - .55 * got); u.core = .16 * (1 - out0) + .62 * pull * (1 - .35 * got); u.heat = .12 * (1 - out0) + .8 * pull;
    u.kb = .72 * rest; u.petHers = .85 * rest; u.hers = f < 1 ? .6 * rest + .02 : 0; u.off = gone(p, t); return u; }
  if (t < tFree) { /* 收：只剩两颗骰子和中间那条路 */
    const k = sm(0, Math.max(200, tHead * .8), t), dead = ok ? sm(tHead, tHead + 70, t) * (tier === 'edge' ? .25 : 1) : 0; u.op = sm(0, 120, t); u.dim = soft((.5 + .12 * k + (tier === 'crit' ? .1 : 0) + .1 * dead) * k); u.ka = (.26 + .3 * (hd / need)) * (1 - .72 * dead); u.kb = .5 * k * (1 - dead); u.petHers = .55 * k * (1 - dead); u.core = (.3 + .3 * hd / need) * (1 - .62 * dead); u.heat = (.35 + .3 * hd / need) * (1 - .55 * dead);
    u.hers = tier === 'edge' ? .7 + .3 * dead : dead < 1 ? (.6 + .1 * Math.sin(t / 420)) * (1 - dead) : 0; u.off = gone(p, t); u.head = hd; if (!ok && t > tHead && Q.last) { const z = (t - tHead) / Q.reach; u.head = reach + .62 * Math.sin(Math.min(1, z * 1.25) * Math.PI / 2) * (1 - sm(.8, 1, z)); u.tot = 99; } if (ok) u.bright = 1 - .8 * dead; return u; }
  if (ok) { /* 放 */
    const f = t - tFree; u.head = lucky ? 0 : reach; u.bk = lucky ? need : 0; u.bright = 1; u.off = p.dark; if (tier === 'edge') u.hers = 1; if (f < Q.stop) { u.dim = .78; u.rim = .86; u.core = 1.35 * loud; u.ka = 1; u.heat = 1; u.op = .6; return u; }
    const g = f - Q.stop, e = g / 1000, tp = p.tPet / 1000, life = exp(-Math.max(0, e - .16) * 2.6), keep = .2 + .8 * life; u.wane = 1; u.t = e; u.R = Math.min(FAR * 1.7, FAR * Math.pow(g / SPREAD, 2.2) * (tier === 'big' ? 1.35 : 1)); u.lit = clamp(loud, .7, 1.1) * keep; u.dim = .72 * (1 - sm(.1, .8, e)); u.on = sm(tp - .03, tp + .05, e) * keep * loud;
    u.core = .62 * ((look ? .5 : .5 - .24 * sm(.25, .9, e)) + 1.15 * exp(-e * 6)) * loud; u.rim = .86 + .14 * sm(.05, .34, e); u.veil = .8 * loud * exp(-Math.pow((e - .13) / .1, 2)); u.ka = .26 + .5 * life; u.kb = tier === 'edge' ? .55 : 0; u.heat = .8 + .2 * life + .05 * Math.sin(t / 260); u.op = lucky ? .85 : 1;
    if (lucky) { /* 地还是暗的，金在缝里走。满幸运：再来一道，铺得更远，天边也暖起来 */
      const q = sm(.5, 1.7, e); u.lit *= full ? .3 : .16; u.dim = .74 + .12 * p.pale - .2 * q * (1 - .8 * p.pale); u.au = (full ? 1.5 : 1.12) * (1 - .22 * q); u.aR = (full ? 118 : 74) * (1 - exp(-e * 2.3)) + 2; u.aP = full && e > .5 ? 100 * (1 - exp(-(e - .5) * 2.1)) : -99; }
    [u.r1, u.ra1] = ringAt(e, p.loud * (tier === 'crit' ? .9 : 1.05)); if (tier === 'crit') { [u.r2, u.ra2] = ringAt(e - RING.next, p.loud * .75); u.beams = 1 - exp(-e * 3.2) + (e > .62 ? .3 * (1 - exp(-(e - .62) * 6)) : 0) + e * .05; u.glo = sm(0, .06, e) * (1 - sm(1, 1.9, e)); } /* 二十片光推出去，0.62 秒再推一把，然后散掉 */ u.after = (tier === 'crit' ? .16 : .22) * Math.min(1, loud) * sm(.1, .5, e) * (.25 + .75 * exp(-Math.max(0, e - .6) * 1.1));
    { const q = (e - tp) / .15; u.on = Math.max(u.on, Math.min(1.1, u.ra1) * exp(-q * q)); }   // 走到它脚边，它跟着亮一下
    u.slide = 1.7 * loud * out((g - p.tPet) / 260) * (1 - .35 * sm(.9, 1.5, e)); return u; }
  /* 退。还能再掷：你那颗里留一口气，一明一暗，等你再拎起来 */
  const k = clamp((t - tFree) / Q.ebb, 0, 1), b = 1 - sm(0, 1, k), hold = again ? .42 : .14, br = .5 + .5 * Math.sin(t / 420), wm = p.warm != null ? sm(0, 500, t - p.warm) : 0, wk = p.walk ? sm(p.walk[0], p.walk[1], t) : 0;
  u.head = reach; u.bright = .55 + .45 * b; u.ember = sm(0, .35, k); u.op = Math.max(0, 1 - 1.3 * wk); u.ka = .10 + .30 * b + (again ? .16 * br * (1 - b) : 0) + .5 * wm; u.core = .12 + .3 * b + (again ? .1 * br : 0) + .3 * wm; u.heat = hold + (.55 - hold) * b + (again ? .1 * br : 0) + .5 * wm; u.hers = .7 + .3 * k; u.kb = .5 + .45 * sm(.2, 1, k) + .25 * wm; u.petHers = .55 + .4 * sm(.2, 1, k); u.dim = soft(.62 - .34 * sm(.3, 1, k) - .1 * wm); u.walk = wk; u.warm = wm; return u;
}
module.exports = { ZOOM, TIME, TAIL, PACE, LIMIT, OWN, STILL, TALK, RING, plan, at, headAt, camera, tierOf, clamp, sm };
