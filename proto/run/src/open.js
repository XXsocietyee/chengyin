/* 开局三屏：掷骰 → 阿蓬交出线索 → 点数分成三份。【较量组】从 run.js 里搬出来的，纸条是它推过来的，横杠是骰子里的光漏下来的 */
const OPENING = (() => {
  const {R, FP, gotClue} = RUN;
  const CAP = {hp: 5, sta: 10, luck: 5}, KS = ['hp', 'sta', 'luck'];
  const deal = n => { const v = {hp: Math.round(n * .25), sta: 0, luck: Math.round(n * .25)}; v.sta = n - v.hp - v.luck; while (v.sta > 10) { v.sta--; v.hp < 5 ? v.hp++ : v.luck++; } return v; };
  /* 阿蓬的短句（草稿） */
  const SAY = {give: '……拿去吧。', keep: '先不给，路上再问我。', none: '没事，路上还有机会。'};
  /* 正拨到哪：半路按返回，就照拨到的这一份算 */
  let mine = null; const settle = r => { r.base = Math.max(6, r.n); r.v = {...(mine || deal(r.base))}; const s = ST(); KS.forEach(k => { s[k] = r.v[k]; }); };
  /* 还没掷就回到故事：小骰子摆在第一站前面，点了接着掷；没掷完，第一站以后先不出 */
  function dot() {
    if (S.ci || FP().start || !FP().held) return; const card = SCR.querySelector('.nx'), grp = card && card.closest('.grp'), p = grp && [...grp.querySelectorAll('.ln')].filter(l => l.compareDocumentPosition(card) & 4).pop(); if (!p) return;
    const late = [card]; for (let e = grp.nextElementSibling; e; e = e.nextElementSibling) late.push(e); late.forEach(e => e.classList.add('dz-late'));
    const b = h('button', {class: 'dz-dot', 'aria-label': '接着掷'}); b.innerHTML = DICE.D20; p.append(b);
    b.addEventListener('click', e => { e.stopPropagation(); if (b.disabled) return; b.disabled = true; vibrate(10); stopReading && stopReading(); const q = b.getBoundingClientRect(), k = ph().getBoundingClientRect(), z = k.width / ph().offsetWidth; start({x: (q.left - k.left) / z, y: (q.top - k.top) / z, w: q.width / z}, () => { b.disabled = false; }, () => { b.remove(); late.forEach(e => e.classList.remove('dz-late')); const rd = SCR.querySelector('.rd'); rd && rd.dispatchEvent(new Event('scroll')); STAGE.edges(); }); });
  }
  function start(from, keep, go) {
    pan = 0; mine = null;
    const c = R();
    DICE.open({need: c.need, first: 1, from, settle, lead: c.lead == null ? RUNS.LEAD : c.lead, say: String(c.say || '').replace(/\d+/, c.need), after: (r, x) => {
      const go = () => { x.row.remove(); x.act.replaceChildren(); points(r, x); }, extra = r.n < 6 ? 6 - r.n : 0; r.base = Math.max(6, r.n);
      if (r.ok && c.clue) clue(c, x, go); else if (extra) share(extra, r, x, go); else if (!r.ok && c.clue) tuck(x, go); else { if (!r.ok) x.say(SAY.none, 1500); x.later(r.ok ? 120 : 700, go); }
    }}).then(r => { S.opened = true; if (!r) { FP().held = 1; return keep ? keep() : openChapter(); } FP().start = r; if (r.ok) gotClue(c); go ? (go(), paintStats()) : openChapter(); });
  }
  /* 地上一点在屏幕上的位置和远近（d 从镜头原来的位置算起，x 往右） */
  const spot = (x, d, sx, y) => { const X = x.X, A = X.fw(), R = X.rt(), p = x.ground(d, sx), c = X.ct, z = (p[0] - c[0]) * A[0] + (p[1] - c[1]) * A[1]; const q = X.proj(p[0], y || 0, p[1]); return {x: q.x, y: q.y, k: X.f() / Math.max(4, z)}; };
  /* 镜头退多远：退到两颗骰子都在下面那块东西的上沿以上，纸条、横杠、按钮谁也盖不着它们 */
  let pan = 0; const back = (x, top, least) => { const X = x.X, d = x.local(x.K.pos)[0]; let c = least || 0; while (c < 18 && X.hz() + 9.6 * X.f() / (d + c) + x.K.r * .35 * X.f() / (d + c) > top - 14) c += .5; pan = x.cam(-c, pan); return c; };
  const ease = u => u * u * (3 - 2 * u);
  /* 赢了：它不情愿地把纸条从自己脚边推过来。走两步，停下来舍不得，再走两步，最后一把推到你手里 */
  function clue(c, x, go) {
    const e = h('div', {class: 'dz__paper', role: 'status', text: WRAP(c.clue, (Math.min(334, x.pm.offsetWidth - 48) - 44) / 21)}), X = x.X, still = DICE.still(); e.style.visibility = 'hidden'; x.pm.append(e); const H = e.offsetHeight, W = e.offsetWidth, PW = x.pm.offsetWidth, mx = PW / 2, endY = x.pm.offsetHeight - 106 - H / 2, cz = back(x, endY - H / 2, 4);
    const ready = () => { e.style.transform = `translate(${mx}px,${endY}px) translate(-50%,-50%) rotate(-1.2deg)`; e.style.visibility = ''; e.classList.add('dz__clue', 'mine'); x.act.replaceChildren(x.btn('收进背包', keep, 'pri')); };
    let got = 0; const keep = () => { if (got) return; got = 1; x.act.replaceChildren(); vibrate(14); SFX.play('paper', {v: .5}); go(); x.tween(300, u => { const k = u * u; e.style.transform = `translate(${mx}px,${endY + k * 330}px) translate(-50%,-50%) rotate(${-1.2 - k * 9}deg) scale(${1 - k * .45},${(1 - k * .45) * (1 - .5 * Math.min(1, u * 2))})`; }, () => e.remove()); };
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
    if (DICE.still()) { x.say(SAY.keep, 1400); return x.later(120, go); }
    const X = x.X, T = X.T3, m = X.add(new T.Mesh(new T.PlaneGeometry(4.6, 3.2), new T.MeshBasicMaterial({color: '#fbf4e2', side: T.DoubleSide, fog: false, transparent: true}))), ln = new T.Mesh(new T.PlaneGeometry(.07, 3.2), new T.MeshBasicMaterial({color: '#cbbd9b', fog: false})); ln.position.z = .02; m.add(ln); m.renderOrder = 12; ln.renderOrder = 13; m.rotation.y = X.yaw();
    x.raw('talk', 900); X.hop(1); x.say(SAY.keep, 1900); SFX.play('paper', {v: .5}); const put = (d, sx, y) => { const p = X.ahead(d, sx); m.position.set(p[0] - X.ct[0] + X.pos[0] - 0, y, p[1] - X.ct[1] + X.pos[1]); };
    x.tween(520, u => { const s = Math.min(1, u * 5); put(-1.2, -4.9, 6.4 + Math.sin(u * 13) * .5); m.rotation.z = Math.sin(u * 13) * .34; m.scale.setScalar(s); }, () => { x.raw('sniff', 500); go(); x.tween(220, u => { const k = ease(u); put(-1.2 + 2.6 * k, -4.9 + 4.7 * k, 6.4 - 5 * k); m.rotation.z = k * 1.1; m.scale.setScalar(1 - .35 * k); }, () => { X.del(m); m.material.dispose(); X.squash(-8); X.puff(X.pos[0], X.pos[1], 4); vibrate(22); X.raw('idle'); }); });
  }
  /* 太少了走不动：从它那颗里分几点光给你，它的暗下去，你的数字涨上来 */
  function share(k, r, x, go) {
    x.say('我分你 ' + k + ' 点。', 1900); x.raw('poke', 1000); let n = r.n, left = k; const a = x.rival && x.rival.at ? x.rival.at() : {x: 262, y: 380};
    for (let i = 0; i < k; i++) x.later(260 + i * 130, () => { const s = h('i', {class: 'dz__sp'}); s.style.left = a.x + 'px'; s.style.top = a.y + 'px'; x.pm.append(s); const q = x.K.at ? x.K.at() : {x: 195, y: 520}; x.X.squash(-2.4); x.foe(.8 - .5 * (i + 1) / k); x.lob(s, q.x, q.y, 300, .5, () => { s.remove(); n++; left--; x.K.face && x.K.face(String(n), {ms: 90}); x.heat(1); vibrate(8); x.X.tone(330 + n * 30, .12, .1); if (!left) x.later(260, go); }); });
  }
  /* 一个图形里撒一把点：从那张小图标里挑，彼此离得尽量远，点少也认得出是心、是闪电、是星 */
  const GLY = {}; const glyph = (k, m) => { const id = k + m; if (GLY[id]) return GLY[id]; const c = h('canvas', {width: 48, height: 48}), x = c.getContext('2d', {willReadFrequently: true}), d = STAT_IC[k].match(/ d="([^"]+)"/)[1]; x.scale(2, 2); x.fill(new Path2D(d)); const px = x.getImageData(0, 0, 48, 48).data, q = []; let a = 48, b = 0, e = 48, f = 0; for (let i = 0; i < 2304; i++) if (px[i * 4 + 3] > 120) { const u = i % 48, v = i / 48 | 0; q.push([u, v]); a = Math.min(a, u); b = Math.max(b, u); e = Math.min(e, v); f = Math.max(f, v); } const inQ = new Set(q.map(p => p[0] + p[1] * 48)), rim = q.filter(p => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(d => !inQ.has(p[0] + d[0] + (p[1] + d[1]) * 48))); const o = []; let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647; while (o.length < m) { let best = null, bd = -1; const from = o.length < m * .66 ? rim : q; for (let i = 0; i < 40; i++) { const p = from[rnd() * from.length | 0]; let n = 1e9; for (const z of o) n = Math.min(n, (z[0] - p[0]) ** 2 + (z[1] - p[1]) ** 2); if (n > bd) { bd = n; best = p; } } o.push(best); } const s = Math.max(b - a, f - e); return GLY[id] = o.map(p => [(p[0] - (a + b) / 2) / s, (p[1] - (e + f) / 2) / s]); };
  const TINT = {dark: {hp: ['#ff8d7e', '#ffe3dc'], sta: ['#f5c66a', '#fff1cf'], luck: ['#7fdca0', '#e2ffe9']}, light: {hp: ['#b23a2e', '#c9503f'], sta: ['#94660a', '#ad7c18'], luck: ['#1d7a45', '#2f9158']}};
  const dotOf = (c, light, r) => { const n = Math.ceil(r * 2), q = h('canvas', {width: n * 2, height: n * 2}), x = q.getContext('2d'), g = x.createRadialGradient(n, n, 0, n, n, n); g.addColorStop(0, c[1]); g.addColorStop(light ? .42 : .22, c[light ? 0 : 1]); if (light) { g.addColorStop(.56, c[0]); g.addColorStop(.72, c[0] + '00'); } else { g.addColorStop(.34, c[0] + 'd0'); g.addColorStop(.6, c[0] + '30'); g.addColorStop(1, c[0] + '00'); } x.fillStyle = g; x.fillRect(0, 0, n * 2, n * 2); return q; };
  /* 点数：骰子碎成光点，落下来排成一条。一点是一个小图形，心、闪电、星各归各的一段；手拨到哪儿，那儿的光点就散开，流过去，重新拼成另一样 */
  function points(r, x) {
    const N = r.base, v = mine = deal(N), X = x.X, still = DICE.still(), PW = x.pm.offsetWidth, bar = h('div', {class: 'dz__bar'}), nums = h('div', {class: 'dz__nums'}), box = h('div', {class: 'dz__pts'}, nums, bar), W0 = Math.min(342, PW - 48), GAP = 42, u = Math.min((W0 - 2 * GAP) / N, 34), L0 = (W0 - N * u - 2 * GAP) / 2, out = {}, tagOf = {}, BH = 76, light = x.pm.dataset.tone === 'light', T = TINT[light ? 'light' : 'dark'];
    KS.forEach(k => { const b = h('b'), s = h('span'); s.innerHTML = STAT_IC[k]; s.append(STAT_META[k].n.replace('值', '')); out[k] = b; b.style.color = light ? T[k][0] : T[k][1]; s.firstChild.style.fill = T[k][0]; tagOf[k] = h('div', {class: 'k-' + k}, b, s); if (!still) tagOf[k].style.opacity = 0; nums.append(tagOf[k]); });
    let hold = null, touched = 0, sway = [0, 0];
    const H = [0, 1].map(j => { const b = h('button', {role: 'slider', 'aria-label': j ? '体力和幸运之间' : '生命和体力之间', 'aria-valuemin': 0, 'aria-valuemax': N, onkeydown: e => { const d = /^Arrow(Right|Up)$/.test(e.key) ? 1 : /^Arrow(Left|Down)$/.test(e.key) ? -1 : 0; if (d) { e.preventDefault(); e.stopPropagation(); touched = 1; b.classList.add('kb'); mv(j, cut(j) + d); } }}); b.innerHTML = '<svg viewBox="0 0 44 76" aria-hidden="true"><path class="w" d="M11 33.500l-4 4.500 4 4.500M33 33.500l4 4.500-4 4.500"/><rect x="15" y="4" width="14" height="68" rx="7"/><path class="g" d="M20 32v12M24 32v12"/></svg>'; bar.append(b); return b; });
    const cut = j => j ? v.hp + v.sta : v.hp, kindOf = i => i < v.hp ? 'hp' : i < v.hp + v.sta ? 'sta' : 'luck';
    const mv = (j, p) => { const o = {...v}; let a = v.hp, b = v.hp + v.sta; if (j === 0) { a = clamp(p, Math.max(0, N - 15), Math.min(5, N)); b = clamp(b, a, a + 10); } else { b = clamp(p, N - 5, Math.min(N, 15)); a = clamp(a, Math.max(0, b - 10), Math.min(5, b)); } b = clamp(b, Math.max(a, N - 5), Math.min(N, a + 10)); a = clamp(a, b - 10, Math.min(5, b)); v.hp = a; v.sta = b - a; v.luck = N - b; if (KS.some(k => o[k] !== v[k])) { X.tone(330 + p * 22, .03, .07); vibrate(5); } draw(); };
    /* 数字站在自己那一段的正上方，跟着手走；两段挨得太近就互相让一让 */
    const HX = [0, 0], draw = () => { const a = L0 + v.hp * u, b = L0 + GAP + (v.hp + v.sta) * u; HX[0] = a + GAP / 2; HX[1] = b + GAP / 2; const c = [(L0 + a) / 2, (a + GAP + b) / 2, (b + GAP + W0 - L0) / 2], G = Math.min(92, W0 / 3); c[0] = clamp(c[0], 34, W0 - 34 - 2 * G); c[2] = clamp(c[2], 34 + 2 * G, W0 - 34); c[1] = clamp(c[1], c[0] + G, c[2] - G); if (c[1] - c[0] < G) c[0] = c[1] - G;
      KS.forEach((k, i) => { if (live) out[k].textContent = v[k]; tagOf[k].style.transform = `translateX(${c[i]}px) translateX(-50%)`; tagOf[k].classList.toggle('zero', live && !v[k]); }); H.forEach((e, j) => { e.setAttribute('aria-valuenow', cut(j)); e.setAttribute('aria-valuetext', '生命 ' + v.hp + '，体力 ' + v.sta + '，幸运 ' + v.luck); if (hold !== j) e.style.left = HX[j] + 'px'; }); grains.forEach(g => { const k = kindOf(g.i); if (g.k !== k) { const d = KS.indexOf(k) > KS.indexOf(g.k) ? 1 : -1; g.k = k; if (g.on === 2 && !still) { g.vx += -d * (60 + Math.random() * 120); g.vy -= 60 + Math.random() * 190; g.lag = Math.random() * .11; } } }); if (still) paint(0); };
    /* ---------- 光点 ---------- */
    const dpr = Math.min(2, window.devicePixelRatio || 1), cv = h('canvas', {class: 'dz__dust', 'aria-hidden': 'true'}), c2 = cv.getContext('2d'), GS = Math.min(30, u * 1.56), M = GS < 18 ? 26 : N > 14 ? 40 : 46, sr = Math.min(light ? 2.2 : 3.1, GS * .13), spr = {}; KS.forEach(k => { spr[k] = dotOf(T[k], light, sr * 2); }); const grains = []; let live = still, by = 0, bx = 0, CH0 = 0; const cnt = {hp: 0, sta: 0, luck: 0}, need = Array(N).fill(0);
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) grains.push({i, j, k: kindOf(i), x: 0, y: 0, vx: 0, vy: 0, on: 0, s: .75 + Math.random() * .5, f: Math.random() * 6.28, w: 170 + Math.random() * 120, lag: 0});
    const home = g => { const q = glyph(g.k, M)[g.j], z = u < 26 ? 1 : 0, cx = L0 + (g.i + .5) * u + (g.i >= v.hp ? GAP : 0) + (g.i >= v.hp + v.sta ? GAP : 0), up = z ? (g.i % 2 ? 1 : -1) * Math.min(13, GS * .42) : 0; let px = cx + q[0] * GS, py = BH / 2 + up + q[1] * GS; H.forEach((_, n) => { const hx = (hold === n ? hx1 : HX[n]) + sway[n], d = px - hx; if (Math.abs(d) < 17) px += (d < 0 ? -1 : 1) * (17 - Math.abs(d)) * .8; }); return [bx + px, by + py]; }; let hx1 = 0;
    x.foot.insertBefore(box, x.act); x.pm.append(cv);
    const place = () => { const z = bar.getBoundingClientRect(), p = x.pm.getBoundingClientRect(), f = p.width / x.pm.offsetWidth; bx = (z.left - p.left) / f; by = (z.top - p.top) / f; CH0 = x.pm.offsetHeight; if (cv.width !== PW * dpr || cv.height !== CH0 * dpr) { cv.width = PW * dpr; cv.height = CH0 * dpr; } };
    let gone = 0; function paint(t) { c2.setTransform(dpr, 0, 0, dpr, 0, 0); c2.clearRect(0, 0, PW, CH0); c2.globalCompositeOperation = light ? 'source-over' : 'lighter'; for (const g of grains) { if (!g.on) continue; if (still) { const q = home(g); g.x = q[0]; g.y = q[1]; } const a = (still ? 1 : .80 + .20 * Math.sin(t * 2.2 + g.f)) * (1 - gone), z = sr * g.s * (g.on === 1 ? 1.25 : 1); if (a <= .01) continue; c2.globalAlpha = a; c2.drawImage(spr[g.k], g.x - z, g.y - z, z * 2, z * 2); } c2.globalAlpha = 1; }
    const hint = t => { if (touched || !live || still) { sway = sway.map(q => q * .8); return; } const p = (t - live0) % 4.2, w = p < 1.3 ? Math.sin(p / 1.3 * Math.PI * 2) * 9 * Math.sin(p / 1.3 * Math.PI) : 0; sway = [w, -w]; };   // 没人动它，把手自己左右挪一下给你看
    let live0 = 0;
    /* 两颗骰子：你的碎掉，它的收走。台上只剩它和这一条 */
    const mineAt = x.K.at ? x.K.at() : {x: PW / 2, y: 520, r: 60}, kb = x.K.body, rb = x.rival && x.rival.body; x.cam(1.2, 0); const p1 = x.ground(x.HOME[0] - .4, 0); let mv0 = 1; const toMid = dt => { if (mv0 <= 0) return; mv0 -= dt; const k = 1 - Math.exp(-dt * 5); X.pos[0] += (p1[0] - X.pos[0]) * k; X.pos[1] += (p1[1] - X.pos[1]) * k; }; const hide = b => { if (b) { b.m.visible = false; b.gr.visible = false; } };
    x.mid = 1; x.say(''); place(); draw();
    if (still) { hide(kb); hide(rb); X.pos[0] = p1[0]; X.pos[1] = p1[1]; grains.forEach(g => { g.on = 2; }); H.forEach(b => { b.style.opacity = 1; }); draw(); paint(0); }
    else {
      H.forEach(b => { b.style.opacity = 0; }); KS.forEach(k => { out[k].textContent = 0; tagOf[k].style.opacity = 0; }); let t = 0, l = performance.now(), broke = 0, landed = 0; kb && kb.kick(1); x.heat(1); rb && ['lit', 'sm', 'fill', 'heat'].forEach(k => rb.want(k, 0, 10));
      const smash = () => { broke = 1; hide(kb); const R = mineAt.r; grains.forEach(g => { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()), f = Math.round(a / 6.283 * 10) / 10 * 6.283, sp = 90 + 330 * Math.random(); g.x = mineAt.x + Math.cos(a) * q * R * .9; g.y = mineAt.y + Math.sin(a) * q * R * .9; g.vx = Math.cos(f * .2 + a * .8) * sp; g.vy = Math.sin(f * .2 + a * .8) * sp * .8 - 130; g.on = 1; g.at = .20 + .56 * Math.pow(g.i / N, .85) + Math.random() * .12; g.g = null; }); SFX.play('crack', {v: .7}); vibrate(24); X.puff(x.K.pos.x, x.K.pos.z, 4); X.squash(-3); };
      const step = () => { if (!cv.isConnected) return; const n = performance.now(), dt = Math.min(.034, (n - l) / 1000); l = n; t += dt; toMid(dt); if (rb && rb.m.visible) { const k = 1 - ease(clamp((t - .05) / .3, 0, 1)); rb.m.scale.setScalar(Math.max(.001, rb.R * k)); if (k <= .01) hide(rb); } if (!broke && t > .13) { smash(); t = 0; broke = 1; } hint(n / 1000);
        if (broke) for (const g of grains) { if (g.on === 1) { if (t < g.at) { g.vx *= Math.exp(-dt * 4.4); g.vy = g.vy * Math.exp(-dt * 4.4) + 60 * dt; g.x += g.vx * dt; g.y += g.vy * dt; } else { if (!g.g) g.g = [g.x, g.y, .34 + Math.random() * .12]; const q = home(g), m = clamp((t - g.at) / g.g[2], 0, 1), e = m * (2 - m) * .55 + m * m * .45; g.x = g.g[0] + (q[0] - g.g[0]) * e; g.y = g.g[1] + (q[1] - g.g[1]) * m * m; if (m >= 1) { g.on = 2; g.vx = g.vy = 0; if (++need[g.i] === Math.ceil(M * .7)) { landed++; const k = kindOf(g.i); out[k].textContent = ++cnt[k]; tagOf[k].style.opacity = ''; X.tone(330 + g.i * 22, .03, .05); vibrate(4); if (landed === N) { live = 1; KS.forEach(k => { tagOf[k].style.opacity = ''; }); live0 = n / 1000 + .5; draw(); H.forEach(b => { b.style.transition = 'opacity .2s'; b.style.opacity = 1; }); } } } } }
          else if (g.on === 2) { if (g.lag > 0) { g.lag -= dt; g.x += g.vx * dt * .5; g.y += g.vy * dt * .5; continue; } const q = home(g), C = 2 * Math.sqrt(g.w) * .72; g.vx += ((q[0] - g.x) * g.w - g.vx * C) * dt; g.vy += ((q[1] - g.y) * g.w - g.vy * C) * dt; g.x += g.vx * dt; g.y += g.vy * dt; } }
        if (sway[0] || sway[1]) H.forEach((e, j) => { e.style.transform = `translateX(${sway[j].toFixed(1)}px)`; }); if (broke) paint(n / 1000); requestAnimationFrame(step); }; requestAnimationFrame(step); }
    /* ---------- 手 ---------- */
    const px = e => { const q = bar.getBoundingClientRect(); return (e.clientX - q.left) / q.width * W0; }; let off = 0;
    bar.addEventListener('pointerdown', e => { if (!live) return; e.preventDefault(); e.stopPropagation(); touched = 1; sway = [0, 0]; H.forEach(b => { b.style.transform = ''; }); const p = px(e); hold = Math.abs(p - HX[0]) <= Math.abs(p - HX[1]) ? 0 : 1; if (Math.abs(HX[0] - HX[1]) < GAP + 2) hold = p < (HX[0] + HX[1]) / 2 ? 0 : 1; off = Math.abs(p - HX[hold]) < 26 ? p - HX[hold] : 0; H.forEach(b => b.classList.remove('kb')); H[hold].classList.add('held'); H[hold].focus({preventScroll: true}); try { bar.setPointerCapture(e.pointerId); } catch (_) {} pull(p); });
    const pull = p => { const j = hold; hx1 = clamp(p - off, L0, W0 - L0); mv(j, Math.round((hx1 - L0 - GAP * (j + .5)) / u)); hx1 = clamp(hx1, HX[j] - u * .62, HX[j] + u * .62); H[j].style.left = hx1 + 'px'; };
    bar.addEventListener('pointermove', e => { if (hold != null) pull(px(e)); }); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => bar.addEventListener(n, () => { if (hold == null) return; H[hold].classList.remove('held'); hold = null; draw(); }));
    x.act.replaceChildren(x.btn('出发', () => { const s = ST(); KS.forEach(k => { s[k] = v[k]; }); r.v = {...v}; touched = 1; x.act.replaceChildren(); x.raw('poke', 900); X.hop(1); H.forEach(b => { b.style.opacity = 0; }); if (!still) { grains.forEach(g => { g.vy -= 260 + Math.random() * 260; g.lag = .4; }); x.tween(260, q => { gone = q; }); } x.later(260, () => x.close(r)); }, 'pri'));
  }

  return {start, dot, deal, points, clue, SAY};
})();
/* 掷到一半按返回：这一掷收干净，不留在首页上 */
{ const _homeDz = showHome; showHome = function () { DICE.cur && DICE.cur.kill && DICE.cur.kill(); return _homeDz.apply(this, arguments); }; }
