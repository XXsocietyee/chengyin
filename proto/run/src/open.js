/* 开局三屏：掷骰 → 阿蓬交出线索 → 点数分成三份。【较量组】从 run.js 里搬出来的，纸条是它推过来的，横杠是骰子里的光漏下来的 */
const OPENING = (() => {
  const {R, FP, gotClue} = RUN;
  const CAP = {hp: 5, sta: 10, luck: 5}, KS = ['hp', 'sta', 'luck'];
  const deal = n => { const v = {hp: Math.round(n * .25), sta: 0, luck: Math.round(n * .25)}; v.sta = n - v.hp - v.luck; while (v.sta > 10) { v.sta--; v.hp < 5 ? v.hp++ : v.luck++; } return v; };
  /* 阿蓬的短句（草稿） */
  const SAY = {give: '……拿去吧。'};
  /* 正拨到哪：半路按返回，就照拨到的这一份算 */
  let mine = null; const settle = r => { r.base = Math.max(6, r.n); r.v = {...(mine || deal(r.base))}; const s = ST(); KS.forEach(k => { s[k] = r.v[k]; }); };
  /* 掷骰这一屏。先摆好（prep，进场在上面演），露出来以后 start 才算开始。掷完报 dice，分完报 points，先后归 STEPS 管 */
  let now = null, dock = null, again = null;   // again：上次掷过、没点出发，直接从分点接着来
  function prep(d) {
    pan = 0; mine = null; now = null; dock = d; const c = R(), me = S, was = again, late = !was && FIN.slow ? sleep(Math.min(FIN.slow, 6e5)) : null;
    again = null; DICE.open({need: c.need, first: 1, was, stay: 1, wait: d && d.landed, late, settle, lead: was ? '' : c.lead == null ? RUNS.LEAD : c.lead, say: PETSAY.start(c), lost: PETSAY.t('startLost'), after: (r, x) => {
      if (was) { now = {r, x}; return split(r.fresh ? 0 : 1); }
      const go = () => { now = {r, x}; keep(r); STEPS.done('dice'); }, extra = r.n < 6 ? 6 - r.n : 0; r.base = Math.max(6, r.n);
      if (r.ok && c.clue) clue(c, x, go); else if (extra) share(extra, r, x, go); else if (!r.ok && c.clue) tuck(x, go); else x.later(r.ok ? 120 : 1100, go);
    }}).then(q => { if (S !== me) return; const r = q && q.off ? q.r : q; if (r) keep(r); if (q && q.off) { paintStats(); return STEPS.done('points', q.off); }
      /* 按了返回：掷过了就算掷过，下回从开场接 */ if (r && STEPS.at === 'dice') STEPS.at = 'points'; STEPS.quit(); });
  }
  const keep = r => { FP().start = r; if (r.ok) gotClue(R()); };
  const start = async () => { if (!DICE.cur || !dock) { await DOCK.make(1); } DOCK.land(); };
  /* 地上一点在屏幕上的位置和远近（d 从镜头原来的位置算起，x 往右） */
  const spot = (x, d, sx, y) => { const X = x.X, A = X.fw(), R = X.rt(), p = x.ground(d, sx), c = X.ct, z = (p[0] - c[0]) * A[0] + (p[1] - c[1]) * A[1]; const q = X.proj(p[0], y || 0, p[1]); return {x: q.x, y: q.y, k: X.f() / Math.max(4, z)}; };
  /* 镜头退多远：退到两颗骰子都在下面那块东西的上沿以上，纸条、横杠、按钮谁也盖不着它们 */
  let pan = 0; const back = (x, top, least) => { const X = x.X, d = x.local(x.K.pos)[0]; let c = least || 0; while (c < 18 && X.hz() + 9.6 * X.f() / (d + c) + x.K.r * .35 * X.f() / (d + c) > top - 14) c += .5; pan = x.cam(-c, pan); return c; };
  const ease = u => u * u * (3 - 2 * u);
  /* 赢了：它不情愿地把纸条从自己脚边推过来。走两步，停下来舍不得，再走两步，最后一把推到你手里 */
  function clue(c, x, go) {
    const e = h('div', {class: 'dz__paper', role: 'status', text: WRAP(c.clue, (Math.min(334, x.pm.offsetWidth - 48) - 44) / 21)}), X = x.X, still = DICE.still() || x.bare; e.style.visibility = 'hidden'; x.pm.append(e); const H = e.offsetHeight, W = e.offsetWidth, PW = x.pm.offsetWidth, mx = PW / 2, endY = x.pm.offsetHeight - 106 - H / 2, cz = back(x, endY - H / 2, 4);
    const ready = () => { e.style.transform = `translate(${mx}px,${endY}px) translate(-50%,-50%) rotate(-1.2deg)`; e.style.visibility = ''; e.classList.add('dz__clue', 'mine'); x.act.replaceChildren(x.btn('收进背包', keep, 'pri')); };
    let got = 0; const keep = () => { if (got) return; got = 1; x.act.replaceChildren(); vibrate(14); SFX.play('paper', {v: .5}); x.tween(300, u => { const k = u * u; e.style.transform = `translate(${mx}px,${endY + k * 330}px) translate(-50%,-50%) rotate(${-1.2 - k * 9}deg) scale(${1 - k * .45},${(1 - k * .45) * (1 - .5 * Math.min(1, u * 2))})`; }, () => { e.remove(); go(); }); };   // 先收走，骰子才碎
    if (still) return ready();
    /* 纸在它脚前：z 跟着它走，躺在地上，越近越大 */
    /* 纸条总从左边推过来，它自己那颗在右边，谁也不挡谁。骰子太靠左、过不去，镜头就往左挪一点 */
    let [d, sx] = x.local({x: X.pos[0], z: X.pos[1]}), on = 1, push = 0; const tilt = 63, D1 = x.HOME[0] - 12, f = X.f(), [dd, dl] = x.local(x.K.pos), gap = z => 3.2 * f / (z + cz) + x.K.r * 1.2 * f / (dd + cz) + 10, k1 = f / (D1 - 3.2 + cz), dx = Math.max(mx + dl * f / (dd + cz), gap(D1 - 3.2) + 2.7 * k1);
    pan = x.cam(-cz, Math.min(0, dl - (dx - mx) * (dd + cz) / f));
    const side = (z, s) => Math.min(s, (dx - gap(z) - mx) * (z + cz) / f + pan), inn = (107 * x.HOME[0] / (D1 + cz) + 6 - mx) * (D1 + cz) / f + pan, X1 = Math.max(inn, side(D1 - 3.2, 9) + .5);   // 它自己整个身子留在画里
    const lay = () => { if (!on || !e.isConnected) return; const q = spot(x, d - 3.2, side(d - 3.2, sx - .5)), s = q.k * 6.4 / W, u = push, cx = q.x + (mx - q.x) * u * u, cy = q.y + (endY - q.y) * u, k = s + (1 - s) * u * u; e.style.transform = `translate(${cx}px,${cy}px) translate(-50%,-50%) perspective(900px) rotateX(${tilt * (1 - u)}deg) rotate(${-7 * (1 - u) - 1.2 * u}deg) scale(${k})`; e.style.visibility = ''; if (u < 1) requestAnimationFrame(lay); else { on = 0; ready(); } };
    x.say(''); lay();
    const walk = (d0, x0, ms, fn) => { const a = d, b = sx; let n = 0; x.view('walkf', 1); x.X.raw('walkf'); x.tween(ms, u => { if (x.mid) return; const k = 1 - Math.pow(1 - u, 1.4); d = a + (d0 - a) * k; sx = b + (x0 - b) * k; const p = x.ground(d, x.clear(d, sx)); X.pos[0] = p[0]; X.pos[1] = p[1]; if (u * 4 > n) { n++; X.squash(-1.7); X.tone(150, .03, .05); } }, fn); };
   
    walk(D1 + 6.5, (sx + X1) / 2, 350, () => { x.view('walkr', 1); X.sh.vs += 2.4; x.later(170, () => walk(D1, X1, 270, () => { x.raw('sad', 260); x.say(SAY.give, 1300); x.later(110, () => { x.raw('poke', 900); X.squash(-5); vibrate(20); SFX.play('paper', {v: .6}); x.tween(340, u => { push = Math.min(.999, 1 - Math.pow(1 - u, 2.6)); }, () => { push = 1; x.later(620, () => x.mid || walk(x.HOME[0], x.HOME[1], 700, () => { x.raw('sad', 6e5); })); }); }); })); });
  }
  /* 输了：它把那张纸在你眼前晃两下，再塞回屁股底下。东西还在它那儿，路上还能赢回来 */
  function tuck(x, go) {
    if (DICE.still() || x.bare) return x.later(1100, go);
    const X = x.X, T = X.T3, m = X.add(new T.Mesh(new T.PlaneGeometry(4.6, 3.2), new T.MeshBasicMaterial({color: '#fbf4e2', side: T.DoubleSide, fog: false, transparent: true}))), ln = new T.Mesh(new T.PlaneGeometry(.07, 3.2), new T.MeshBasicMaterial({color: '#cbbd9b', fog: false})); ln.position.z = .02; m.add(ln); m.renderOrder = 12; ln.renderOrder = 13; m.rotation.y = X.yaw();
    x.raw('talk', 900); X.hop(1); SFX.play('paper', {v: .5}); const put = (d, sx, y) => { const p = X.ahead(d, sx); m.position.set(p[0] - X.ct[0] + X.pos[0] - 0, y, p[1] - X.ct[1] + X.pos[1]); };
    x.tween(520, u => { const s = Math.min(1, u * 5); put(-1.2, -4.9, 6.4 + Math.sin(u * 13) * .5); m.rotation.z = Math.sin(u * 13) * .34; m.scale.setScalar(s); }, () => { x.raw('sniff', 500); x.tween(220, u => { const k = ease(u); put(-1.2 + 2.6 * k, -4.9 + 4.7 * k, 6.4 - 5 * k); m.rotation.z = k * 1.1; m.scale.setScalar(1 - .35 * k); }, () => { X.del(m); m.material.dispose(); X.squash(-8); X.puff(X.pos[0], X.pos[1], 4); vibrate(22); X.raw('idle'); go(); }); });
  }
  /* 太少了走不动：从它那颗里分几点光给你，它的暗下去，你的数字涨上来 */
  function share(k, r, x, go) {
    x.say('我分你 ' + k + ' 点。', 1900); x.raw('poke', 1000); let n = r.n, left = k; const a = x.rival && x.rival.at ? x.rival.at() : {x: 262, y: 380};
    for (let i = 0; i < k; i++) x.later(260 + i * 130, () => { const s = h('i', {class: 'dz__sp'}); s.style.left = a.x + 'px'; s.style.top = a.y + 'px'; x.pm.append(s); const q = x.K.at ? x.K.at() : {x: 195, y: 520}; x.X.squash(-2.4); x.foe(.8 - .5 * (i + 1) / k); x.lob(s, q.x, q.y, 300, .5, () => { s.remove(); n++; left--; x.K.face && x.K.face(String(n), {ms: 90}); x.heat(1); vibrate(8); x.X.tone(330 + n * 30, .12, .1); if (!left) x.later(260, go); }); });
  }
  const split = quick => { if (!now || now.did) return; now.did = 1; const {r, x} = now; x.row.remove(); x.act.replaceChildren(); points(r, x, quick === 1); };
  /* 点数：骰子碎开，变成三样。画面和手都在 split.js */
  function points(r, x, quick) {
    x.pm.querySelectorAll('.dz__flat').forEach(e => e.remove());   /* 平面的那颗也收掉，台上只剩点数 */
    const N = r.base; mine = quick && r.v ? {...r.v} : deal(N); SPLIT(r, x, mine, quick);
  }

  return {resume: r => { again = r; }, prep, start, share: split, deal, points, clue, SAY};
})();
/* 掷到一半按返回：这一掷收干净，不留在首页上 */
{ const _homeDz = showHome; showHome = function () { DICE.cur && DICE.cur.kill && DICE.cur.kill(); return _homeDz.apply(this, arguments); }; }
