const REFS={};
const SFXMAP={"stardust":{"grab":[0.1,0.7277],"shake":[0.8877,1.3305],"die1":[2.2782,0.1591],"die2":[2.4974,0.16],"die3":[2.7174,0.16],"die4":[2.9374,0.1513],"hop":[3.1486,0.1815],"step":[3.3902,0.1826],"whoosh":[3.6328,0.473],"knock1":[4.1658,0.3967],"knock2":[4.6224,0.4961],"knock3":[5.1786,0.4252],"tick1":[5.6638,0.3128],"tick2":[6.0365,0.3251],"low":[6.4216,1.0277],"slam":[7.5093,2.3586],"crack":[9.9279,1.102],"rub":[11.0899,2.95],"tone3":[14.0999,2.1554],"tone4":[16.3153,1.6498],"tone5":[18.0251,1.352],"tone6":[19.4372,0.8368]},"paper":{"grab":[0.1,0.7277],"shake":[0.8877,1.3305],"die1":[2.2782,0.1591],"die2":[2.4974,0.16],"die3":[2.7174,0.16],"die4":[2.9374,0.1513],"hop":[3.1486,0.1815],"step":[3.3902,0.1826],"whoosh":[3.6328,0.473],"knock1":[4.1658,0.2012],"knock2":[4.427,0.2197],"knock3":[4.7067,0.2213],"tick1":[4.988,0.14],"tick2":[5.188,0.14],"low":[5.388,0.1881],"slam":[5.6361,0.5],"crack":[6.1961,0.6165],"rub":[6.8726,2.95],"tone3":[9.8826,0.8568],"tone4":[10.7994,0.6654],"tone5":[11.5247,0.4767],"tone6":[12.0615,0.3079]},"survival":{"grab":[0.1,0.7277],"shake":[0.8877,1.3305],"die1":[2.2782,0.1591],"die2":[2.4974,0.16],"die3":[2.7174,0.16],"die4":[2.9374,0.1513],"hop":[3.1486,0.1815],"step":[3.3902,0.1826],"whoosh":[3.6328,0.473],"knock1":[4.1658,0.4019],"knock2":[4.6276,0.4766],"knock3":[5.1642,0.2589],"tick1":[5.4831,0.2275],"tick2":[5.7706,0.3662],"low":[6.1967,0.5156],"slam":[6.7723,0.9665],"crack":[7.7988,0.6202],"rub":[8.4789,2.95],"tone3":[11.4889,1.6582],"tone4":[13.2072,1.3842],"tone5":[14.6514,0.8504],"tone6":[15.5618,0.7135]},"cyber":{"grab":[0.1,0.7277],"shake":[0.8877,1.3305],"die1":[2.2782,0.1591],"die2":[2.4974,0.16],"die3":[2.7174,0.16],"die4":[2.9374,0.1513],"hop":[3.1486,0.1815],"step":[3.3902,0.1826],"whoosh":[3.6328,0.473],"knock1":[4.1658,0.2079],"knock2":[4.4337,0.1288],"knock3":[4.6225,0.1597],"tick1":[4.8422,0.1198],"tick2":[5.022,0.0843],"low":[5.1663,0.5],"slam":[5.7263,1.1],"crack":[6.8863,0.7499],"rub":[7.6963,2.95],"tone3":[10.7063,2.6],"tone4":[13.3663,2.3],"tone5":[15.7262,1.9],"tone6":[17.6862,1.3753]}};

/* 声音只有这一处。题、骰子、句号、弹球都来这里要声音；每套主题一份录好的材料，外加这套主题自己的房间回声。
   跟着「音乐」那个开关走，关了就一声不出。
   SFX.play('knock') 敲一下；SFX.bell(523) 一个音；SFX.rub('id', 0~1) 一直蹭着；SFX.cue('ok') 一段。 */
const SFX = (() => {
  const ROOM = {stardust: [2.6, .34, 5200], paper: [.45, .12, 3800], survival: [1.9, .26, 2400], cyber: [1.1, .2, 6500]}, BASE = {3: 130.81, 4: 261.63, 5: 523.25, 6: 1046.5};
  const look = () => (typeof ph === 'function' && ph() && ph().dataset.look) || 'stardust', K = l => SFXMAP[l] ? l : 'stardust';
  const buf = {}, wait = {}, loops = {}, last = {}; let bus = null, ac = null, n = 0, live = 0, room = '';
  const on = () => !SND.muted && SND.music && !(window.JN && JN.fast);

  /* 干的一路、进房间的一路，最后收在一起，谁也不会炸 */
  function graph(c, l, out) { const g = c.createGain(), w = c.createGain(), v = c.createConvolver(), m = c.createDynamicsCompressor(); m.threshold.value = -10; m.ratio.value = 6; m.attack.value = .002; m.release.value = .12; g.connect(m); w.connect(v); v.connect(m); m.connect(out); const o = {c, dry: g, wet: w, v, l: ''}; tune(o, l); return o; }
  function tune(o, l) { if (o.l === l) return; o.l = l; const [d, w, hi] = ROOM[l], c = o.c, N = Math.floor(d * c.sampleRate), b = c.createBuffer(2, N, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const x = b.getChannelData(ch); let lp = 0; const a0 = Math.exp(-2 * Math.PI * hi / c.sampleRate); for (let i = 0; i < N; i++) { const t = i / N, a = a0 + (1 - a0) * t * .6; lp = lp * a + (Math.random() * 2 - 1) * (1 - a); x[i] = lp * Math.pow(1 - t, 3.2) * (i < c.sampleRate * .006 ? 0 : 1); } } o.v.buffer = b; o.wet.gain.value = w * 1.9; }
  function load(l) { l = K(l); if (buf[l]) return Promise.resolve(buf[l]); return wait[l] = wait[l] || fetch('assets/sfx/' + l + '.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(a => { const c = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100); return new Promise((y, z) => c.decodeAudioData(a, y, z)); }).then(b => { const x = b.getChannelData(0); let i = 0; while (i < 13230 && Math.abs(x[i]) < .25) i++; b._d = (i < 13230 ? i : 2205) / b.sampleRate - .05; return buf[l] = b; }).catch(() => { delete wait[l]; return null; }); }
  const ctx = () => { if (!on()) return null; const c = sndCtx(); if (!c) return null; const l = K(look()); if (!bus || ac !== c) { ac = c; bus = graph(c, l, SND.master); } if (room !== l) { room = l; tune(bus, l); } return c; };

  /* o: v 音量 0~1.2，rate 快慢，at 几秒后，pan 左右，wet 多少进房间，gap 同名两声至少隔多久 */
  /* 量出来不齐的地方：骰子磕地太轻，砸字在城市和末世里太重 */
  const TRIM = {die: 2.6, tick: 1.2, stardust: {knock: 1.35}, paper: {tone: 1.15, slam: 1.1}, survival: {slam: .6, knock: .85, tick: 2.2, tone: 1.1}, cyber: {slam: .4, low: .8, crack: .8, tick: 1.6, tone: 1.2, knock: 1.4}}, trim = (l, k) => { const b = k.replace(/\d$/, ''); return (TRIM[l] || {})[b] || TRIM[b] || 1; };
  function put(o, k, p, B, l) { const m = SFXMAP[l][k]; if (!m) return 0; const c = o.c, s = c.createBufferSource(), g = c.createGain(), t = c.currentTime + (p.at || 0) + .002, r = p.rate || 1; s.buffer = B; s.playbackRate.value = r; g.gain.value = (p.v == null ? 1 : p.v) * trim(l, k); s.connect(g); let z = g; if (p.pan && c.createStereoPanner) { z = c.createStereoPanner(); z.pan.value = clamp(p.pan, -.8, .8); g.connect(z); } z.connect(o.dry); if (p.wet !== 0) { const w = c.createGain(); w.gain.value = p.wet == null ? 1 : p.wet; z.connect(w); w.connect(o.wet); } s.start(t, m[0] + B._d, m[1]); live++; s.onended = () => { live--; }; return m[1] / r; }
  const some = (l, k) => { if (SFXMAP[l][k]) return k; const a = Object.keys(SFXMAP[l]).filter(x => x.replace(/\d$/, '') === k); return a[n++ % a.length]; };
  function play(k, p = {}) { const c = ctx(), l = room; if (!c) return; const now = c.currentTime + (p.at || 0), gap = p.gap == null ? .03 : p.gap; if (last[k] && Math.abs(now - last[k]) < gap || live > 26) return; last[k] = now; const B = buf[l]; if (!B) return void load(l); put(bus, some(l, k), {...p, rate: (p.rate || 1) * (/^(knock|tick|die|low|hop|step)/.test(k) ? .96 + Math.random() * .08 : 1)}, B, l); }

  /* 老接口照旧能用：题里原来怎么叫，现在就换成这套材料来答 */
  const bell = (f, at, v) => { const o = f < 185 ? 3 : f < 370 ? 4 : f < 740 ? 5 : 6; play('tone' + o, {rate: f / BASE[o], at: at || 0, v: clamp((v == null ? .1 : v) * 7, .08, 1), gap: 0}); };
  const tock = (f, v) => { const g = clamp((v || .2) * 1.7, .05, 1); f < 130 && v >= .16 ? play('low', {v: g, rate: clamp(Math.pow(f / 85, .3), .8, 1.25)}) : f < 800 ? play('knock', {v: g, rate: clamp(Math.pow(f / 300, .28), .72, 1.35)}) : play('tick', {v: clamp(g * 2.4, .12, 1), rate: clamp(Math.pow(f / 1500, .3), .8, 1.3)}); };
  function rub(id, v, o) { const L = loops[id]; if (!L && !v) return; const c = ctx(); if (!c) { if (L) L.g.gain.setTargetAtTime(0, L.c.currentTime, .03); return; } const l = room, B = buf[l]; if (!B) return void load(l); v = clamp(v, 0, 1); let q = L; if (!q || q.l !== l || q.c !== c) { if (q) try { q.s.stop(); } catch (_) {} const m = SFXMAP[l].rub, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = B; s.loop = true; s.loopStart = m[0] + B._d; s.loopEnd = m[0] + B._d + m[1] - .01; f.type = 'lowpass'; f.Q.value = .4; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(bus.dry); g.connect(bus.wet); s.start(0, s.loopStart + Math.random() * m[1] * .8); q = loops[id] = {s, f, g, l, c}; } const t = c.currentTime, G = clamp(((o && o.gain) || .18) * 4.4, .15, 1.1); q.g.gain.setTargetAtTime(v ? G * Math.pow(v, .7) : 0, t, v ? .03 : .05); q.f.frequency.setTargetAtTime(900 + 7600 * v, t, .05); q.s.playbackRate.setTargetAtTime(.84 + .34 * v, t, .06); clearTimeout(q.t); q.t = setTimeout(() => { q.g.gain.setTargetAtTime(0, q.c.currentTime, .06); q.t = setTimeout(() => { try { q.s.stop(); } catch (_) {} if (loops[id] === q) delete loops[id]; }, 500); }, v ? 1500 : 60); }
  const hush = () => { for (const k in loops) rub(k, 0); };
  /* 立体字、骰子那边的 tone(频率, 多长, 多响) */
  const tone = (f, d, v) => (d || .28) <= .12 ? tock(f, v || .16) : bell(f, 0, (v || .16) * .8);

  /* 一小段。四套主题走同一条旋律，材料不同；答对往上走，答错停在半路，不嘲笑人 */
  const CUE = {
    ok: () => { [[392, 0, .07], [587, .09, .08], [784, .19, .11]].forEach(a => bell(...a)); },
    ok2: () => { [[392, 0, .06], [523, .12, .08]].forEach(a => bell(...a)); },
    no: () => { play('knock', {v: .8, rate: .8}); bell(233, .06, .07); bell(220, .2, .05); },
    lose: () => { play('crack', {v: 1}); play('low', {v: .7, at: .02}); },
    gain: () => { bell(523, 0, .09); bell(784, .1, .1); bell(1175, .2, .06); },
    grab: () => play('grab', {v: 1}), shake: () => play('shake', {v: .9, gap: .5}),
    slam: () => play('slam', {v: 1, gap: .1}),
    hit: () => { play('low', {v: .8}); play('knock', {v: .7}); },
    crit: () => { play('slam', {v: .9}); [523, 659, 784, 1046, 1318].forEach((f, i) => bell(f, .08 + i * .075, .1)); },
    pass: () => { play('slam', {v: .8}); [[392, .05, .08], [523, .16, .09], [659, .27, .09], [784, .4, .12]].forEach(a => bell(...a)); },
    fail: () => { play('low', {v: .9}); [[294, .08, .09], [277, .3, .08], [220, .56, .1]].forEach(a => bell(...a)); },
    win: () => { play('slam', {v: .7}); [[262, 0, .1], [392, .12, .1], [523, .26, .1], [659, .42, .1], [784, .6, .12], [1046, .84, .09]].forEach(a => bell(...a)); },
    end: () => { [[262, 0, .1], [233, .5, .09], [196, 1.05, .11]].forEach(a => bell(...a)); },
    full: i => { [[523, 0, .1], [659 + (i || 0) * 125, .09, .11]].forEach(a => bell(...a)); play('knock', {v: .5}); }
  };
  const cue = (k, a) => CUE[k] && CUE[k](a);
  /* 检查用：把一段声音算出来，量它多响、会不会爆 */
  async function measure(f, l, sec = 3) { l = K(l || look()); const B = await load(l), c = new OfflineAudioContext(2, 44100 * sec, 44100), b0 = bus, a0 = ac, r0 = room, s0 = sndCtx, k0 = {...last}; bus = graph(c, l, c.destination); ac = c; room = l; const lk = ph().dataset.look; for (const k in last) delete last[k]; sndCtx = () => c; const dl = ph().dataset.look; ph().dataset.look = l; try { f(); } finally { sndCtx = s0; ph().dataset.look = dl; bus = b0; ac = a0; room = r0; Object.assign(last, k0); } const R = await c.startRendering(), x = R.getChannelData(0); let pk = 0, mx = 0, e = 0; const w = 2646; for (let i = 0; i < x.length; i++) { const v = x[i] * x[i]; e += v; if (i >= w) e -= x[i - w] * x[i - w]; if (e > mx) mx = e; pk = Math.max(pk, Math.abs(x[i])); } return {pk: +pk.toFixed(3), rms: +(10 * Math.log10(mx / w + 1e-12)).toFixed(1), x}; }

  /* 接上 */
  Object.assign(JN.a, {on: () => ctx(), rub, tock, bell, hush}); const _al = ambience; ambience = function () { load(look()); return _al.apply(this, arguments); };
  addEventListener('pointerdown', () => { if (!on()) return; sndCtx(); load(look()); }, true);
  const _set = sndSet; sndSet = function (k, v) { const r = _set.apply(this, arguments); if (k === 'music' && !v) hush(); return r; };
  return {play, bell, tock, rub, hush, tone, cue, CUE, load, on, measure, get ready() { return !!buf[K(look())]; }};
})();
window.SFX = SFX;

/* 每条路线一份。发布者填的就是这张表：三个数、阿蓬三句话、线索、支线（几段字 + 一道题）、尾声、归零以后撞回几颗心。
   结局没掷过的那一版在 ends.js。
   after = 第几站之后，那一段的最后一个句号变成骰子。没填的路线用 '*'。 */
const RUNS = {
  '*': {need: 11, mid: 16, end: 22, after: 3, say: '掷到 11，我给你看样东西。', clue: '', ask: '那边好像有东西，要不要看看？', miss: '阿蓬绕了一圈回来，什么也没找着。', name: '', side: '', q: null, gift: '', win: '', lose: ''}
};
Object.defineProperty(RUNS, 'LEAD', {value: '跟我摇骰子\n决定你的点数', writable: true});

/* 结局的另一版：RUNS[路线].bad = {结局名: 没掷过时的文字}，一行一段。样例主题的那两段写在 mock.js 里。 */

/* 样子集：一个虚构的短故事，把定下来的每一种样子排成一局。只有数据，没有一行专门的代码，和发布者填的是同一张表。
   八站八种题：选图、选字、排序、连线、分类、选择（原来那版）、选择（句号）、剧情选择。文字是示例。 */
(() => {
  const id = '9900001', im = n => 'assets/sample/' + n + '.jpg', T = text => ({k: 'text', text}), N = i => ({k: 'node', id: id + i});
  const Q = [
    ['没有签的那一件', {k: 'image', q: '有两只圆盘，还在自己转。是哪一件？', im: ['assets/sample/clock.jpg', im('radio'), im('tape-a'), im('postcard')], a: 2, ok: '带子走到头，又自己倒了回去。\n里面有人说了一句：「喂，听得见吗？」', no: '它没有圆盘。', h: ['会转的，不会只有一个表盘。', '两只圆盘下面，有一排红灯。']}],
    ['洇开的两个字', {k: 'spell', q: '捡到的地方：□□，末班船，靠窗的座位。', ans: '渡口', pool: ['渡', '口', '山', '上', '桥', '头', '车', '站'], ok: '渡口。末班船停了十一年，那儿早就没有船了。', no: '船从哪儿开？', h: ['船停靠的地方。', '「渡」字开头。']}],
    ['断成四截的带子', {k: 'order', q: '四截声音，先后是什么？', o: ['姑娘坐下来，按了录音', '船笛响了，她跑下船去', '座位空了，带子还在转', '有人捡起它，送到这儿'], w: '末班船', ok: '她下船太急，把它忘在了座位上。', no: '有一处接不上，再听一遍。', h: ['先有人录，才会有人忘。', '她跑下去以后，座位才空。']}],
    ['登记簿上的四个人', {k: 'match', q: '他们各丢了什么？', o: [['屋里太安静了', '收音机'], ['夜里看不成书', '台灯'], ['信写好了，寄不出去', '邮票'], ['那句话只录过一遍', '录音带']], x: [], ok: '最后一个就是她。簿子上记着名字：阿禾。', no: '再看看他少了什么。', h: ['少了它，才会有那句话。', '夜里看书要用灯。']}],
    ['阁楼的箱子', {k: 'sorting', q: '哪些还找得到主人？', b: ['找得到', '找不到'], o: [['写着名字的课本', 0], ['磨花了的硬币', 1], ['绣着地址的手帕', 0], ['单只的旧手套', 1]], ok: '手帕上绣的是阿禾的地址：河对岸，十七号。', no: '有一件放错了边。', h: ['看看上面有没有字。', '硬币和手套上什么也没写。']}],
    ['十一年', {k: 'choice', q: '她就住在对岸，为什么一直没来拿？', o: [['她早就忘了这件事', 0, ''], ['她找不到这间屋子', 0, ''], ['她以为带子没送到', 1, ''], ['她已经不住那儿了', 0, '']], ok: '那天她早来了一个钟头。后来再也没有人告诉她，带子到了。', no: '对岸的灯还亮着。', h: ['她来问过一次，那天带子还没到。', '没有人告诉过她后来的事。']}],
    ['隔着一条河', {k: 'choice-dot', q: '哪一样，只有她认得？', o: [['带子里的那句话', 1, ''], ['阿蓬的尾巴', 0, ''], ['窗边的灯', 0, ''], ['登记簿', 0, '']], ok: '「喂，听得见吗？」\n十一年前她自己的声音，从窗口飘了出去。', no: '这个谁都认得。', h: ['她只录过一遍。', '是听的，不是看的。']}],
    ['天亮以前', {k: 'story', q: '', ok: '', no: '', h: ['两句都可以写。'], a: 'go', s: {
      go: {t: '还有十分钟', b: '搬东西的车就要到了。录音机还放在窗台上，你打算怎么办？', e: 0, o: [['把门留着，等她自己来拿', 'e1'], ['抱上录音机，给她送过河去', 'e2']]},
      e1: {t: '结局 · 她自己来拿', b: '你没有锁门。阿蓬趴在门槛上，替你听着脚步声。', e: 1, o: []}, e2: {t: '结局 · 你送过了河', b: '桥要绕三公里。你抱着录音机，阿蓬叼着电线。', e: 1, o: []}}}]
  ];
  const GEO = [[.0010, .0010], [.0021, .0019], [.0030, .0009], [.0043, .0014], [.0051, .0027], [.0046, .0041], [.0060, .0050], [.0074, .0044]];
  const TELL = ['架子上的东西都挂着签。\n只有最里头那一件，没有。', '登记簿上有它。\n捡到的地方那一栏，有两个字叫水洇开了。', '你插上电，声音清楚了一点。\n带子断过，接的时候乱了。', '来问过的人，簿子上都记着他们说的话，\n却没写丢的是什么。', '阁楼上有一只箱子，装着剩下的东西。\n她的地址应该就在里面。', '十七号的窗户，正对着这间屋子。\n那边亮着一盏灯。', '对岸那盏灯灭了一下，又亮了。\n她看见这边了。', '天快亮了。'];
  const nodes = {}; Q.forEach(([name, q], i) => { nodes[id + (i + 1)] = {num: i + 1, name, geo: GEO[i], addr: '白塔渡口', desc: '', kit: q.k === 'story' ? {type: 'branch', title: name, start: '', steps: {}} : {type: 'qa', title: q.q, lead: '', audio: '', options: []}, story: TELL[i], chapter: id + '1' + (i < 3 ? 1 : i < 6 ? 2 : 3), hints: q.h.map((text, j) => ({lv: j + 1, type: 'TEXT', text})), pass: '', fail: '', cool: 2, _jn: {...q, n: name}}; });
  const end = (n, name, text) => ({id: id + n, name: '结局 · ' + name, desc: '', end: true, img: '', blocks: text.map(T)});
  GAMES.push({id, name: '最后一件失物', subtitle: '失物招领处今晚关门，还剩一盘没人领的带子', desc: '失物招领处的最后一夜。架子空了，只剩一台没有签的录音机，还在自己转。', city: '白塔渡口', addr: '白塔渡口', mins: 8, km: 0.6, pals: {paper: 'yellow'}, look: {style: 'STARDUST', palette: 'default', font: 'hand', tone: 'WARM'}, card: im('counter'), cover: im('counter'), bgm: '', nodes, chapters: [
    {id: id + 11, name: '最后一夜', desc: '架子上的东西，要在天亮以前送完。', end: false, img: im('counter'), blocks: [T('今晚是失物招领处的最后一夜。\n明早八点，搬东西的车就到。'), T('你只要做一件事：天亮以前，把架子上的东西送走。\n阿蓬说它也能帮忙。它挑了最轻的那把伞。'), N(1), T('是个姑娘的声音，后面全是沙沙声。\n阿蓬把耳朵贴上去，一动不动。'), N(2), T('你把录音机拎到柜台中间。\n它比看上去沉，底下还粘着一点干了的水草。'), N(3), T('架子顶上轻轻响了一声，有张纸条飘下来，落在阿蓬头上。')]},
    {id: id + 12, name: '簿子上的名字', desc: '她来问过一次。', end: false, img: im('postcard'), blocks: [T('登记簿里夹着一张明信片，寄给「失物招领处」。\n「我丢了一盘带子。不急，等我回来拿。」'), T('没有名字，也没有地址，只有一枚盖花了的邮戳。\n可是来过的人，簿子上都有。'), N(4), T('阿禾。她来的那天，带子还没送到。\n去阁楼的楼梯很长，阿蓬走两级，歇一级。'), N(5), T('河对岸，十七号。\n你走到窗边，把窗帘拉开了。'), N(6)]},
    {id: id + 13, name: '对岸的灯', desc: '两盏灯，隔着一条河。', end: false, img: im('radio'), blocks: [T('你把录音机抱到窗台上，喇叭朝着河。\n阿蓬跟着跳上来，一屁股坐在了电灯开关上。'), T('屋里黑了一下，又亮了。\n你们俩谁也没说话，一起看着对岸。'), N(7), T('过了很久，对岸传来一声：「听得见。」\n阿蓬的尾巴一下子竖了起来。'), N(8)]},
    end(14, '她自己来拿', ['七点五十，有人推门进来，头发还是湿的。\n她看了一眼录音机，先蹲下去，摸了摸阿蓬。', '登记簿的最后一行，是她自己签的名。']),
    end(15, '你送过了河', ['十七号的门没关，灯下摆着一只空盒子，大小刚刚好。\n她说：「放这儿吧。我每天都把它擦一遍。」', '回去的路上，阿蓬走得很慢，一直在听。'])
  ]});
  EXTRA[id] = {year: 1987, guide: 'cat', char: {n: '阿蓬', d: '', av: '蓬', open: '今晚我也值班。', persona: '', sugs: [], fb: ['嗯。']}}; THEME_REWARD[id] = {take: '收下最后一张签', mark: '失物'};
  LEGS.R[id] = {carry: 'note', stops: [['radio', 'knob', 'turn'], ['sign', 'brush', 'code'], ['radio', 'crank', 'strike'], ['mailbox', 'stamp', 'toss'], ['crate', 'rope', 'hop'], ['clock', 'hand', 'strike'], ['radio', 'bulb', 'code'], ['gate', 'key', 'turn']].map(([o, part, play]) => ({o, part, play}))};
  RUNS[id] = {need: 11, mid: 16, end: 22, after: 3, p: 1, tired: 5, say: '掷到 11，我给你看样东西。', clue: '录音机底下压着半张船票，日期是十一年前的今天。',
    ask: '砸到我了！要不要看看写的什么？', miss: '阿蓬把纸条顶在头上走了两步，一阵风从门缝里进来，纸条飘进了柜子底下。',
    name: '纸条上的规矩', side: '纸条是上一任看店的人留的，写给接班的人：\n「有三样东西，不用等人来领，你自己留着。」',
    q: {k: 'story', x: '【开头】\n前两样是一把椅子，一盏灯。第三样叫墨点盖住了，墨点是脚印的形状。阿蓬抬头看着你。\n- 在墨点旁边写上「阿蓬」 → 写上名字\n- 蹲下来，问它想不想留下 → 问一句\n\n【写上名字】\n它把纸条看了三遍，然后坐得端端正正。\n\n【问一句】\n它没有回答，只把尾巴搭在了你的鞋上。'},
    gift: '你在登记簿上添了一行：阿蓬，已领走。',
    win: '后来那间屋子改成了早餐铺。窗台上留着一台录音机，每天七点五十，有人在里面说一句：「听得见。」', lose: '',
    bad: {'她自己来拿': '八点，车来了，她还没到。\n你把录音机放在门口的台阶上，底下压着登记簿，翻在她那一页。\n车开出去很远，阿蓬还趴在后窗上看。', '你送过了河': '走到桥上，天就亮了。十七号的灯灭了，门上挂着锁。\n你把录音机放在门口，补上了那张一直没写的签：\n「阿禾的。不急，等你回来拿。」'}};
})();

/* 骰子的颜色跟着主题里选的那一种走：b 骰子，n 数字，e 棱。默认的星尘是白骰子白数字，靠刻痕看清。
   掷过了数字变绿，没过变红；骰子本身就是红的、绿的，就翻成白的再变，免得看不出来。 */
const DSKIN = (() => {
  const T = {
    stardust: {default: ['#e6e9ef', '#ffffff', '#ffffff'], blue: ['#1f6a5a', '#e6fff6', '#9fe3cf'], red: ['#b3322b', '#ffeadf', '#ffb9a4'], yellow: ['#e2ad35', '#2b1d05', '#fff0bf'], white: ['#1b1c21', '#ffffff', '#8a8f9c'], xmas: ['#a81f2b', '#ffe3a1', '#ffd27a']},
    paper: {white: ['#26231f', '#f4ecdb', '#a59a86'], red: ['#b23a2a', '#fff1dc', '#ffc7ae'], yellow: ['#f6ebcf', '#5a2c16', '#a9824f'], blue: ['#27405f', '#f3e7cd', '#a9bcd2'], default: ['#17130f', '#e4b850', '#b98f35']},
    survival: {yellow: ['#c98f45', '#23170a', '#ffe0ad'], blue: ['#27475f', '#eef8ff', '#9cc3dc'], default: ['#373c43', '#ffd54a', '#98a1ab'], red: ['#9a4a28', '#ffe6c9', '#e9a37b'], white: ['#a3a9ac', '#14181a', '#e8ecee']},
    cyber: {white: ['#f4f5f8', '#e6256b', '#ff8fb8'], blue: ['#16263c', '#86d8ff', '#4aa8e0'], red: ['#331628', '#ff9dba', '#ff5f8f'], yellow: ['#35200f', '#ffbe57', '#ff8a3c'], default: ['#12151d', '#ff7bcb', '#5fe3ff']}
  }, OK = '#22b455', NO = '#ff3b30';
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), lum = c => { const q = rgb(c).map(v => { v /= 255; return v <= .04 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * q[0] + .7152 * q[1] + .0722 * q[2]; }, con = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }, mx = (a, b, t) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
  const now = () => { const f = T[S && S.fam] || T.stardust; return f[S && S.pal] || f.default || Object.values(f)[0]; };
  /* 掷完以后：数字换颜色，底子看不清就翻白 */
  const res = (k, ok) => { const c = ok ? OK : NO, hue = q => { const [r, g, b] = rgb(q), m = Math.max(r, g, b), n = Math.min(r, g, b); return m - n > 40 ? (r === m ? 'r' : g === m ? 'g' : 'b') : ''; }, b = con(k[0], c) < 2.6 && lum(k[0]) < .7 || hue(k[0]) === (ok ? 'g' : 'r') ? '#f3f1ed' : k[0]; return [b, lum(b) > .4 ? (ok ? '#12883b' : '#e0251b') : c, mx(b, c, .55)]; };
  /* 故事里那颗小骰子用同一套，写成变量 */
  const vars = () => { const p = ph(); if (!p || !S) return; const set = (s, k) => { p.style.setProperty('--d' + s + '1', k[0]); p.style.setProperty('--d' + s + '2', mx(k[0], lum(k[0]) > .55 ? '#8891a3' : '#ffffff', lum(k[0]) > .55 ? .18 : .16)); p.style.setProperty('--d' + s + 'n', k[1]); p.style.setProperty('--d' + s + 'e', lum(k[0]) > .55 && lum(k[2]) > .55 ? '#8d95a6' : k[2]); }; const k = now(); set('', k); set('y', res(k, 1)); set('x', res(k, 0)); };
  /* 二十个面画在一张贴图上。数字和骰子一个颜色时，靠左上暗、右下亮的刻痕把它压出来 */
  function tex(cv, k, X3) { const w = 1024, x = cv.getContext('2d'); cv.width = cv.height = w; x.fillStyle = k[0]; x.fillRect(0, 0, w, w); x.textAlign = 'center'; x.textBaseline = 'middle'; const soft = con(k[0], k[1]) < 2.2, dark = mx(k[0], '#1b2233', .62);
    for (let i = 0; i < 20; i++) { const cx = (i % 5 + .5) * w / 5, cy = (Math.floor(i / 5) + .5) * w / 4, t = String(i + 1); x.save(); x.translate(cx, cy + 6); x.scale(.8, 1); x.font = '800 ' + (i > 8 ? 92 : 108) + 'px -apple-system,"PingFang SC",sans-serif'; const put = (dx, dy) => { x.fillText(t, dx, dy); if (i === 5 || i === 8) x.fillRect(-26 + dx, 46 + dy, 52, 9); };
      if (soft) { x.lineJoin = 'round'; x.strokeStyle = dark; x.lineWidth = 7; x.globalAlpha = .55; x.strokeText(t, 0, 0); x.globalAlpha = 1; x.shadowColor = dark; x.shadowBlur = 7; x.shadowOffsetX = 5; x.shadowOffsetY = 6; x.fillStyle = dark; put(1.5, 2); x.shadowColor = 'transparent'; x.fillStyle = '#fff'; put(0, 0); } else { x.fillStyle = k[1]; put(0, 0); } x.restore(); } }
  /* 给场里那颗骰子换上。返回一个能再换一次的把手 */
  function wear(X) { const t = X.toy; if (!t || !t.ico) return null; const T3 = X.T3, m = t.m, cv = document.createElement('canvas'), k = now(), ln = m.children.find(c => c.isLineSegments); tex(cv, k); const mp = new T3.CanvasTexture(cv); mp.anisotropy = 4; if ('encoding' in mp && m.material.map) mp.encoding = m.material.map.encoding; if ('colorSpace' in mp && m.material.map) mp.colorSpace = m.material.map.colorSpace; const glow = lum(k[0]) < .06; m.material = new T3.MeshLambertMaterial({map: mp, emissive: new T3.Color('#ffffff'), emissiveMap: mp, emissiveIntensity: glow ? .55 : .12}); const dim = q => m.material.color.setScalar(lum(q[0]) > .2 ? .6 : .85); dim(k); const edge = (q, a) => { if (ln) { ln.material.color.set(q); ln.material.opacity = a; } }, light = q => lum(q[0]) > .55; edge(light(k) ? mx(k[0], '#4a5468', .55) : k[2], light(k) ? .8 : .7);
    return {k, done(ok) { const r = res(k, ok); tex(cv, r); dim(r); mp.needsUpdate = true; m.material.emissiveIntensity = Math.max(.3, m.material.emissiveIntensity); edge(r[2], .9); }, free() { mp.dispose(); m.material.dispose(); }}; }
  /* 立体那颗怎么画、里面是什么光。kind：0 一团星尘，1 灯笼纸，2 余烬，3 灯管；颜色仍从上面那张表来 */
  const LOOK = {stardust: [0, '#cfe0ff'], paper: [1, '#ffb45c'], survival: [2, '#ff7a2a'], cyber: [3, '#7fe6ff']}, GOLD = '#ffc233', GREEN = {0: '#3dff86', 1: '#6fe07a', 2: '#4dff8a', 3: '#35ff9a'}, REDS = {0: '#ff4a3d', 1: '#ff5238', 2: '#ff3a22', 3: '#ff3b52'};
  /* 幸运：前四颗是没反光的铜，一颗比一颗暖、亮；第五颗才是金。每套自己的金：星芒、烫金、熔金、金线路 */
  const LUCK = [['#b98a7c', '#d28d6c', '#ea9358', '#ff9c4a', '#ffd257'], ['#b0826a', '#c9835a', '#e0854a', '#f58c42', '#f0bd4a'], ['#b27f6c', '#cf7f58', '#ea8044', '#ff8636', '#ffbe32'], ['#b88492', '#d8867e', '#f28a66', '#ff9552', '#ffc926']], LGLOW = ['#ffd766', '#ffc64a', '#ffb325', '#ffcb2e'];
  const look = () => { const k = now(), [kind, g] = LOOK[S && S.fam] || LOOK.stardust, pale = lum(k[0]) > .5, wht = pale && lum(k[1]) > .6; let ink = k[1]; for (let i = 0; i < 12 && !wht && con(mx(k[0], '#000000', .3), ink) < 3.8; i++) ink = mx(ink, pale || lum(k[0]) > .25 && lum(ink) < lum(k[0]) ? '#000000' : '#ffffff', .12);   // 没亮的时候，数字对那一面至少 3:1
    return {kind, dk: wht ? .555 : .8, base: k[0], ink, edge: k[2], glow: g, ok: GREEN[kind], no: REDS[kind], crit: GOLD, luck: LUCK[kind], gold: LUCK[kind][4], lglow: LGLOW[kind]}; };
  const _fn = finale; finale = function () { vars(); return _fn.apply(this, arguments); };
  const _oc = openChapter; openChapter = function () { vars(); return _oc.apply(this, arguments); };
  /* 宠物模式路上那颗也一样 */
  const g = (PLAY3.GAMES || []).find(q => q.k === 'd20'); if (g) { const run = g.run; g.run = function (X) { const sp = X.spawn; X.spawn = (...a) => { const r = sp.apply(X, a); if (a[1] === 20) wear(X); return r; }; return run.apply(this, arguments); }; }
  return {T, OK, NO, now, look, res, wear, vars};
})();

/* 骰子这一颗：长什么样、怎么被拎起来、怎么滚、停下以后怎么亮。【骰子组】
   DIE.make(X, {D, hidden, luck}) → 玩家那颗的把手；DIE.rest(X, {n, d, x, scale}) → 放在地上的一颗（阿蓬的）。dice.js 和 win.js 只通过口子用它，不碰里面。
   口子：pos r home show spin carry throw(v, n, onBeat) glow(true/false/null/'crit'/'luck') luck(0~5, {ms, burn}) turn(0~5, {ms}) face(字, {ms}) heat(0~1) at() reset step free */
const DIE = (() => {
  /* ---------- 滚动：先在后台把这一把算完，再照着放 ----------
     正二十面体刚体，固定步长 1/240 秒，十二个角逐个碰地、碰边。坐标以站的地方为原点：x 向右，y 向上，z 朝着自己（越小越远）。
     终点数不参与计算：二十面体转一个对称角度外形完全一样，所以算完以后换一套等价的编号，朝玩家那一面就是 n —— 全程没有任何一下硬扭。 */
  const PHI = (1 + Math.sqrt(5)) / 2, HZ = 240, REC = 2;
  const VX = (() => { const o = [], L = Math.hypot(1, PHI); for (const a of [1, -1]) for (const b of [PHI, -PHI]) { o.push([0, a / L, b / L], [a / L, b / L, 0], [b / L, 0, a / L]); } return o; })();
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const CAP = 0, FC = (() => { const E = 2 / Math.hypot(1, PHI) + 1e-6, near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < E, o = []; for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) if (near(VX[i], VX[j])) for (let k = j + 1; k < 12; k++) if (near(VX[i], VX[k]) && near(VX[j], VX[k])) { const m = [0, 1, 2].map(q => (VX[i][q] + VX[j][q] + VX[k][q]) / 3), n = nrm(m); let v = [i, j, k]; if (dot(crs([0, 1, 2].map(q => VX[j][q] - VX[i][q]), [0, 1, 2].map(q => VX[k][q] - VX[i][q])), n) < 0) v = [i, k, j]; o.push({v, n, num: 0}); } /* 1～5 围着同一个角排开，像一朵五瓣花（幸运一颗一颗点亮它）；对面两两相加还是 21 */
    const ax = nrm(VX[CAP]), e1 = nrm(crs(ax, [.3, .5, .8])), e2 = crs(ax, e1), opp = a => o.find(q => dot(q.n, a.n) < -.99); o.filter(f => f.v.includes(CAP)).sort((a, b) => Math.atan2(dot(b.n, e2), dot(b.n, e1)) - Math.atan2(dot(a.n, e2), dot(a.n, e1))).forEach((f, i) => { f.num = i + 1; opp(f).num = 20 - i; }); let lo = 6; o.forEach(a => { if (a.num) return; a.num = lo % 2 ? lo : 21 - lo; opp(a).num = 21 - a.num; lo++; }); return o; })();
  const INR = dot(VX[FC[0].v[0]], FC[0].n), NUMF = []; FC.forEach(f => { NUMF[f.num] = f; f.up = nrm([0, 1, 2].map(q => VX[f.v[0]][q] - f.n[q] * INR)); });
  const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], qi = q => [-q[0], -q[1], -q[2], q[3]], qn = q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
  const qv = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
  const qa = (ax, a) => { const s = Math.sin(a / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(a / 2)]; };
  const qb = (r, u, n) => { const m00 = r[0], m10 = r[1], m20 = r[2], m01 = u[0], m11 = u[1], m21 = u[2], m02 = n[0], m12 = n[1], m22 = n[2], t = m00 + m11 + m22; let s; if (t > 0) { s = Math.sqrt(t + 1) * 2; return [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; } if (m00 > m11 && m00 > m22) { s = Math.sqrt(1 + m00 - m11 - m22) * 2; return [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; } if (m11 > m22) { s = Math.sqrt(1 + m11 - m00 - m22) * 2; return [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; } s = Math.sqrt(1 + m22 - m00 - m11) * 2; return [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]; };
  const ang = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])));
  const frm = f => qb(crs(f.up, f.n), f.up, f.n);                                   // 某一面自己的坐标架
  /* 平放在地上时，正对着玩家的不是朝天那一面，是侧面一圈里法线离地 19.47 度的那几面：从人的高度看过去几乎是正脸，数字最大、最清楚。算点数就算这一面，亮的也是这一面 */
  const TILT = Math.asin(1 / 3), READ = .36, turnTo = (u, v) => { const c = crs(u, v), s = Math.hypot(...c), d = dot(u, v); return s < 1e-9 ? (d > 0 ? [0, 0, 0, 1] : qa([1, 0, 0], Math.PI)) : qa(nrm(c), Math.atan2(s, d)); };
  /* 平放、第 num 面朝着玩家时的朝向；az = 玩家在骰子的哪个方向；side 决定数字往哪边歪那二十来度 */
  const pose = (num, az, side) => { const f = NUMF[num]; let best = null, bs = -9; FC.forEach(d => { if (Math.abs(dot(d.n, f.n) + 1 / 3) > .02) return; const q = turnTo(d.n, [0, -1, 0]), n = qv(q, f.n), Q = qm(qa([0, 1, 0], az - Math.atan2(n[0], n[2])), q), u = qv(Q, f.up), s = u[1] + (side || 1) * .1 * (u[0] * Math.cos(az) - u[2] * Math.sin(az)); if (s > bs) { bs = s; best = Q; } }); return qn(best); };
  /* 现在这个朝向，几号面正对着看的人；second 是第二接近的 */
  /* 平放着、那朵花朝人：az 是人在哪边。五种转法里挑 1 在最上头的那种 */
  const capPose = az => { let best = null, bs = -9; for (const d of FC) { if (Math.abs(dot(d.n, nrm(VX[CAP])) + .188) > .02) continue; const q = turnTo(d.n, [0, -1, 0]), v = qv(q, VX[CAP]), Q = qm(qa([0, 1, 0], az - Math.atan2(v[0], v[2])), q), u = qv(Q, NUMF[1].n), sc = u[1] - .02 * (u[0] * Math.cos(az) - u[2] * Math.sin(az)); if (sc > bs) { bs = sc; best = Q; } } return qn(best); };
  { const q = capPose(0); for (let i = 1; i < 6; i++) { const f = NUMF[i]; f.up = f.v.map(z => nrm([0, 1, 2].map(j => VX[z][j] - f.n[j] * INR))).sort((a, b) => qv(q, b)[1] - qv(q, a)[1])[0]; } }
  const facing = (q, eye) => { const e = qv(qi(q), eye); let a = -9, b = -9, ia = 0, ib = 0; for (const f of FC) { const d = dot(f.n, e); if (d > a) { b = a; ib = ia; a = d; ia = f.num; } else if (d > b) { b = d; ib = f.num; } } return [ia, ib, a, b]; };
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  /* o: {p,v,q,w,R,g,e 弹性,mu 摩擦,walls:[[nx,nz,d]] 能活动的一侧是 n·p >= d, seed} → {n 帧数, P, Q, hit:[[时刻,力,哪面]], q 最后朝向, p} */
  const BUF = {P: new Float32Array(3 * 900), Q: new Float32Array(4 * 900)}, VW = new Float64Array(36), ACT = new Int8Array(12);
  function sim(o) {
    const R = o.R, g = o.g, I = .2894 * R * R, h = 1 / HZ, rnd = rng(o.seed), P = BUF.P, Q = BUF.Q, hit = [], N = Math.floor(HZ * (o.max || 3)); let [px, py, pz] = o.p, [vx, vy, vz] = o.v, [wx, wy, wz] = o.w, [qx, qy, qz, qw] = o.q, k = 0, calm = 0, air = 1, last = -9, wall = 0;
    const PL = [[0, 1, 0, 0, 0]].concat(o.walls.map(w => [w[0], 0, w[1], w[2], 1])), on = PL.map(p => !p[4] || p[0] * px + p[2] * pz >= p[3] + R);
    for (let s = 0; s <= N; s++) {
      if (s % REC === 0) { P[k * 3] = px; P[k * 3 + 1] = py; P[k * 3 + 2] = pz; Q[k * 4] = qx; Q[k * 4 + 1] = qy; Q[k * 4 + 2] = qz; Q[k * 4 + 3] = qw; k++; }
      vy -= g * h; px += vx * h; py += vy * h; pz += vz * h;
      { const a = h / 2, dx = (wx * qw + wy * qz - wz * qy) * a, dy = (wy * qw + wz * qx - wx * qz) * a, dz = (wz * qw + wx * qy - wy * qx) * a, dw = (-wx * qx - wy * qy - wz * qz) * a; qx += dx; qy += dy; qz += dz; qw += dw; const l = 1 / Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw); qx *= l; qy *= l; qz *= l; qw *= l; }
      let made = 0, touch = 0, flat = 0;
      for (let c = 0; c < PL.length; c++) { const L = PL[c], nx = L[0], ny = L[1], nz = L[2], gap = nx * px + ny * py + nz * pz - L[3]; if (!on[c]) { if (gap >= R) on[c] = true; continue; } if (gap > R) continue; if (!made) { made = 1; for (let i = 0; i < 12; i++) { const a = VX[i][0] * R, b = VX[i][1] * R, d = VX[i][2] * R, tx = 2 * (qy * d - qz * b), ty = 2 * (qz * a - qx * d), tz = 2 * (qx * b - qy * a); VW[i * 3] = a + qw * tx + qy * tz - qz * ty; VW[i * 3 + 1] = b + qw * ty + qz * tx - qx * tz; VW[i * 3 + 2] = d + qw * tz + qx * ty - qy * tx; } }
        let pen = 0, big = 0, na = 0; for (let i = 0; i < 12; i++) { const dp = gap + nx * VW[i * 3] + ny * VW[i * 3 + 1] + nz * VW[i * 3 + 2]; if (dp < .03) { if (!c) flat++; if (dp <= .004) { ACT[na++] = i; if (!c) touch++; if (dp < pen) pen = dp; } } } if (!na) continue; for (let it = 0; it < (na > 1 ? 5 : 1); it++) for (let ii = 0; ii < na; ii++) { const i = ACT[ii], rx = VW[i * 3], ry = VW[i * 3 + 1], rz = VW[i * 3 + 2]; const ux = vx + wy * rz - wz * ry, uy = vy + wz * rx - wx * rz, uz = vz + wx * ry - wy * rx, un = ux * nx + uy * ny + uz * nz; if (un >= 0) continue; const cx = ry * nz - rz * ny, cy = rz * nx - rx * nz, cz = rx * ny - ry * nx, kn = 1 + (cx * cx + cy * cy + cz * cz) / I, rest = un < -2.2 && !it && s > 20 ? (c ? .5 : o.e * (1 - .35 * Math.min(1, -un / 40)) * (.88 + .24 * rnd())) : 0, J = -(1 + rest) * un / kn; if (J > big) big = J;
          vx += nx * J; vy += ny * J; vz += nz * J; wx += cx * J / I; wy += cy * J / I; wz += cz * J / I;
          const sx = vx + wy * rz - wz * ry, sy = vy + wz * rx - wx * rz, sz = vz + wx * ry - wy * rx, sn = sx * nx + sy * ny + sz * nz, tx = sx - sn * nx, ty = sy - sn * ny, tz = sz - sn * nz, sl = Math.sqrt(tx * tx + ty * ty + tz * tz); if (sl > 1e-5) { const ax = tx / sl, ay = ty / sl, az = tz / sl, ex = ry * az - rz * ay, ey = rz * ax - rx * az, ez = rx * ay - ry * ax, F = -Math.min(o.mu * J, sl / (1 + (ex * ex + ey * ey + ez * ez) / I)); vx += ax * F; vy += ay * F; vz += az * F; wx += ex * F / I; wy += ey * F / I; wz += ez * F / I; } }
        if (pen < -.004) { const f = -(pen + .003) * .5; px += nx * f; py += ny * f; pz += nz * f; }
        if (big > 1.6 && s - last > 7) { if (big > 5 && s > 20) { const j = Math.min(3.2, .5 + big * .11); wx = wx * (.86 + .28 * rnd()) + (rnd() - .5) * j; wy = wy * (.8 + .4 * rnd()) + (rnd() - .5) * j; wz = wz * (.86 + .28 * rnd()) + (rnd() - .5) * j; vx += (rnd() - .5) * j * .4; vz += (rnd() - .5) * j * .4; } hit.push([s * h, big, c]); last = s; } }
      const sp = vx * vx + vy * vy + vz * vz + (wx * wx + wy * wy + wz * wz) * I; if (touch) { const d = 1 - (o.roll + (flat >= 3 && sp < 14 ? 16 : 0)) * h; wx *= d; wy *= d; wz *= d; vx *= 1 - .4 * h; vz *= 1 - .4 * h; } if (flat >= 3 && sp < .3) { if (++calm > 14) break; } else calm = 0;
    }
    return {n: k, hit, p: [px, py, pz], q: [qx, qy, qz, qw], calm: calm > 14, t: (k - 1) * REC / HZ};
  }

  /* 挑一把：起手（位置、速度、转速）全由玩家那一下决定，落地以前每一种都一样；不一样的只有地面那点不平。
     从里面挑一把停得住、停得正、收得漂亮的。cam: {f, hz, eye}，zone: {l, r, near, far}（离人多远，单位和世界一致） */
  const PLAN = {g: 50, e: .74, mu: .28, roll: .25};
  function launch(v, p, R, r, mid) {   // v 是手指速度（像素/毫秒），没有就是点了一下按钮；力气决定抛多高、转多快、滚多久
    const tap = !v || Math.hypot(v[0], v[1]) < .12, pw = tap ? .34 + r() * .22 : clamp(Math.hypot(v[0], v[1]) / 2.6, .08, 1), sx = tap ? (r() - .5) * 1.1 : v[0], fwd = tap ? pw : clamp(-v[1] / 2.6, 0, 1) * .8 + pw * .2, fw = clamp((mid || 20) + p[2], -4, 7) * .55 + 5 * fwd, vx = clamp(sx * 6.5, -13, 13) - (tap ? p[0] * .5 : 0), up = (p[1] > R * 2 ? 6 : 13) + 9 * pw - Math.max(0, p[1] - R * 3) * .8, k = 1.1 + 1.5 * pw + .8 * (r() - .5);
    return {power: pw, v: [vx, up, -fw], w: [-fw / R * k - (r() - .3) * 8 * pw, (r() - .5) * 9, -vx / R * k - (r() - .5) * 10]};
  }
  const lateral = (cam, d) => 195 * (cam.w / 390) * d / cam.f;
  /* 只要停稳了就能用，差多少都记成分：歪了几度、出界多少、压到别人多少。分低的先挑，剩下那点差在滚得快的时候摊掉（见 lock） */
  function judge(s, o) {
    if (!s.calm) return null; const R = o.R, z = -s.p[2], half = d => lateral(o.cam, d) - R - 16 * d / o.cam.f, over = (p, d) => Math.max(0, o.zone.near + R - d, d - o.zone.far) + Math.max(0, Math.abs(p) - half(d)); let x1 = s.p[0], z1 = z; const lapAt = (p, d) => { let m = 0; if (o.avoid) { const k = o.cam.f / d, x = p * k, y = (o.cam.eye - s.p[1]) * k; for (const a of o.avoid) m = Math.max(m, a.r + R * k + 6 - Math.hypot(x - a.x, y - a.y)); } return m; };
    z1 = clamp(z1, o.zone.near + R, o.zone.far); x1 = clamp(x1, -half(z1), half(z1)); if (lapAt(x1, z1) > 0) { /* 会压到阿蓬那颗：在能停的范围里找离原处最近、又不压着的一处 */ let bd = 1e9, bx = x1, bz = z1; for (let j = 0; j <= 16; j++) for (let i = 0; i <= 16; i++) { const d = o.zone.near + R + (o.zone.far - o.zone.near - R) * j / 16, h = half(d), p = -h + 2 * h * i / 16, m = Math.hypot(p - s.p[0], d - z) + lapAt(p, d) * 9; if (m < bd) { bd = m; bx = p; bz = d; } } x1 = bx; z1 = bz; } const lap = lapAt(x1, z1), out = Math.hypot(x1 - s.p[0], z1 - z);
    const az0 = Math.atan2(-x1, z1), eye = [Math.sin(az0) * Math.cos(READ), Math.sin(READ), Math.cos(az0) * Math.cos(READ)]; let a = 0, e = 9; for (const f of FC) { const n = qv(s.q, f.n); if (Math.abs(n[1] - 1 / 3) > .05) continue; let d = Math.atan2(n[0], n[2]) - az0; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < Math.abs(e)) { e = d; a = f.num; } } if (!a) return null; const yaw = clamp(e, -.2, .2) - e;
    /* 最后一次翻倒：朝天的那一面最后一次换人，是在哪一刻、翻过棱的时候多慢 */
    const Q = BUF.Q, UP = [0, 1, 0], qt = i => [Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3]], w = i => ang(qt(i), qt(i + 1)) * HZ / REC, top = facing(s.q, UP)[0]; let turn = 0, wmin = 99; for (let i = s.n - 2; i > 0; i--) if (facing(qt(i), UP)[0] !== top) { turn = i; break; } for (let i = Math.max(1, turn - 8); i < Math.min(s.n - 2, turn + 9); i++) wmin = Math.min(wmin, w(i));
    const T = turn * REC / HZ, before = facing(qt(Math.max(0, turn - 26)), eye)[0], iv = s.hit.map((h, i) => i ? h[0] - s.hit[i - 1][0] : h[0]); let mess = 0; for (let i = 2; i < Math.min(6, iv.length); i++) if (iv[i] > iv[i - 1] * 1.3) mess++;
    return {score: lap * .06 + out * .5 + Math.abs(yaw) * .9 + Math.abs(e) * .5 + clamp((wmin - 1.2) * .16, 0, .7) + mess * .24 + Math.abs(s.t - o.len) * 1.1 + Math.max(0, s.t - T - .55) * .9 + Math.max(0, 1.05 + .45 * (o.pw || .4) - T) * .9 + s.hit.reduce((q, h) => q + (h[2] === 3 ? h[1] * .03 : 0), 0) + (s.hit.length < 5 ? .3 : 0) + (before === a ? .25 : 0), face: a, turn, before: qt(Math.max(0, turn - 14)), mid: qt(turn), eye, T, wmin, yaw, shift: [x1 - s.p[0], 0, z - z1], az0};
  }
  /* 分几帧找：每次 step(毫秒) 找一会儿，够好就停 */
  function seek(o) {
    let best = null, tried = 0; const keep = (s, j) => { best = {...j, n: s.n, t: s.t, hit: s.hit, p: s.p, q: s.q, P: BUF.P.slice(0, s.n * 3), Q: BUF.Q.slice(0, s.n * 4)}; };
    return {get best() { return best; }, get tried() { return tried; }, step(ms, max) { const t0 = performance.now(); while (tried < (max || 400) && (!best || best.score > .4)) { const s = sim({...o, seed: o.seed + tried * 7919}); tried++; const j = judge(s, o); if (j && (!best || j.score < best.score)) keep(s, j); if (performance.now() - t0 > ms) break; } return best; }};
  }
  /* ---------- 样子：倒了棱的二十面体，数字刻在面上，光在肚子里 ---------- */
  const CELL = [128, 160], UNIT = 200, SPR = 32, CX = .32, CY = .40, LIFT = -.062, FONT = [f => `700 ${f}px ui-rounded,"SF Pro Rounded",-apple-system,"PingFang SC",sans-serif`, f => `700 ${f}px "CY WenKai","Songti SC",Georgia,serif`, f => `800 ${f}px "DIN Condensed","Arial Narrow",-apple-system,"PingFang SC",sans-serif`, f => `400 ${f}px ui-rounded,"SF Pro Rounded","PingFang SC",sans-serif`], FS = [116, 122, 146, 116];
  /* 一维距离变换（Felzenszwalb），横一遍竖一遍 */
  function edt(g, w, h) { const n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int16Array(n), z = new Float64Array(n + 1), run = (o, st, m) => { for (let i = 0; i < m; i++) f[i] = g[o + i * st]; let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20; for (let q = 1; q < m; q++) { let s; do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; } k = 0; for (let q = 0; q < m; q++) { while (z[k + 1] < q) k++; const r = v[k]; g[o + q * st] = f[r] + (q - r) * (q - r); } }; for (let x = 0; x < w; x++) run(x, w, h); for (let y = 0; y < h; y++) run(y * w, 1, w); }
  let pen = null; const SDF = {};
  /* 把一个数变成一张距离图：里面是正的，外面是负的。放大不糊，还能算刻痕、透光、两个数之间怎么变 */
  function glyph(t, k) { const key = k + '|' + t; if (SDF[key]) return SDF[key]; const [w, h] = CELL; pen = pen || document.createElement('canvas').getContext('2d', {willReadFrequently: true}); const c = pen.canvas, x = pen; c.width = w; c.height = h; x.clearRect(0, 0, w, h); x.fillStyle = x.strokeStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; let f = FS[k] * (t.length > 1 && k === 2 ? .88 : 1); x.font = FONT[k](f); let m = x.measureText(t).width; const max = t.length > 2 ? 108 : 104, sx = Math.min(1, max / m); const by = h / 2 - LIFT * UNIT + f * .36; x.save(); x.translate(w / 2, by); x.scale(sx, 1); x.fillText(t, 0, 0); if (k === 3 || k === 1) { x.lineWidth = k === 1 ? 6 : 3; x.lineJoin = 'round'; x.strokeText(t, 0, 0); } x.restore(); if (t === '6' || t === '9') x.fillRect(w / 2 - 17, by + 9, 34, k === 3 ? 6 : 8);
    const a = x.getImageData(0, 0, w, h).data, I = new Float64Array(w * h), O = new Float64Array(w * h), out = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) { const v = a[i * 4 + 3] / 255; O[i] = v >= 1 ? 0 : v <= 0 ? 1e20 : Math.pow(Math.max(0, .5 - v), 2); I[i] = v <= 0 ? 0 : v >= 1 ? 1e20 : Math.pow(Math.max(0, v - .5), 2); } edt(O, w, h); edt(I, w, h); for (let i = 0; i < w * h; i++) out[i] = clamp(Math.round(127.5 + (Math.sqrt(I[i]) - Math.sqrt(O[i])) / SPR * 127.5), 0, 255); return SDF[key] = out; }
  const ATL = {}; function atlas(T3, k) { if (ATL[k]) return ATL[k]; const [w, h] = CELL, W = w * 5, d = new Uint8Array(W * h * 4 * 4); for (let n = 1; n <= 20; n++) { const s = glyph(String(n), k), ox = (n - 1) % 5 * w, oy = Math.floor((n - 1) / 5) * h; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((oy + y) * W + ox + x) * 4; d[i] = d[i + 1] = d[i + 2] = s[y * w + x]; d[i + 3] = 255; } } return ATL[k] = lin(new T3.DataTexture(d, W, h * 4, T3.RGBAFormat), T3); }
  const lin = (t, T3) => { t.minFilter = t.magFilter = T3.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
  /* 面往里收一圈，中间补上棱和角：棱上的法线从这一面过渡到那一面，光走过去才像真的倒了角。e = 离棱的中线有多近 */
  const geo = T3 => { const B = .09, P = [], N = [], F = [], E = [], at = (v, f) => { const m = [0, 1, 2].map(q => f.n[q] * INR); return [0, 1, 2].map(q => m[q] + (v[q] - m[q]) * (1 - B)); }, put = (p, n, f, e) => { P.push(...p); N.push(...n); F.push(f); E.push(e); }, mid = (a, b) => [0, 1, 2].map(q => (a[q] + b[q]) / 2);
    FC.forEach(f => f.v.forEach(i => put(at(VX[i], f), f.n, f.num, 0)));
    for (let i = 0; i < 20; i++) for (let j = i + 1; j < 20; j++) { const a = FC[i], b = FC[j], s = a.v.filter(q => b.v.includes(q)); if (s.length !== 2) continue; const n = nrm(mid(a.n, b.n)), A = s.map(q => at(VX[q], a)), C = s.map(q => at(VX[q], b)), M = s.map((q, z) => { const m = mid(A[z], C[z]), up = dot(VX[q], n) * .22 + dot(m, n) * .78 - dot(m, n); return [0, 1, 2].map(w => m[w] + n[w] * up); }), tri = (p, q, r) => { const c = crs([0, 1, 2].map(w => q[0][w] - p[0][w]), [0, 1, 2].map(w => r[0][w] - p[0][w])), o = dot(c, n) < 0 ? [p, r, q] : [p, q, r]; o.forEach(z => put(z[0], z[1], 0, z[2])); }; [[A, a.n], [C, b.n]].forEach(([K, kn]) => { tri([K[0], kn, 0], [K[1], kn, 0], [M[1], n, 1]); tri([K[0], kn, 0], [M[1], n, 1], [M[0], n, 1]); }); }
    VX.forEach((v, i) => { const fs = FC.filter(f => f.v.includes(i)), n = nrm(v), ed = []; fs.forEach((a, x) => fs.forEach((b, y) => { if (y > x && a.v.filter(q => b.v.includes(q)).length === 2) ed.push([a, b]); })); const c = [0, 1, 2].map(w => v[w] * .965); ed.forEach(([a, b]) => { const en = nrm(mid(a.n, b.n)), A = at(v, a), C = at(v, b), m0 = mid(A, C), up = dot(v, en) * .22 + dot(m0, en) * .78 - dot(m0, en), M = [0, 1, 2].map(w => m0[w] + en[w] * up); [[A, a.n], [C, b.n]].forEach(([K, kn]) => { const q = [[K, kn, 0], [M, en, 1], [c, n, .9]], cr = crs([0, 1, 2].map(w => q[1][0][w] - K[w]), [0, 1, 2].map(w => c[w] - K[w])); (dot(cr, n) < 0 ? [q[0], q[2], q[1]] : q).forEach(z => put(z[0], z[1], 0, z[2])); }); }); });
    const g = new T3.BufferGeometry(), uv = []; for (let i = 0; i < F.length; i++) { const f = NUMF[F[i]]; if (!f) { uv.push(9, 9); continue; } const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], r = crs(f.up, f.n); uv.push(dot(p, r), dot(p, f.up)); } [['position', P, 3], ['normal', N, 3], ['uv', uv, 2], ['num', F, 1], ['seam', E, 1]].forEach(([k, a, n]) => g.setAttribute(k, new T3.Float32BufferAttribute(a, n))); return g; };

  const VS = 'attribute float num,seam;varying vec3 o,n,wn,w;varying vec2 q;varying float f,e;void main(){o=position;n=normal;q=uv;f=num;e=seam;wn=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}';
  const FSH = `precision highp float;varying vec3 o,n,wn,w;varying vec2 q;varying float f,e;uniform sampler2D map,oa,ob;uniform float face,mx,hasO,t,dk,kind,heat,lit,sm,fill,front,dimN,gold,lk,cv,au,gild,burn,ash,lw,cool,own,cr,sw;uniform vec3 lp;uniform vec3 eye,fn,base,ink,edge,glow,res,key,lc,gm;
float H(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float N3(vec3 p){vec3 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(mix(H(i),H(i+vec3(1,0,0)),u.x),mix(H(i+vec3(0,1,0)),H(i+vec3(1,1,0)),u.x),u.y),mix(mix(H(i+vec3(0,0,1)),H(i+vec3(1,0,1)),u.x),mix(H(i+vec3(0,1,1)),H(i+vec3(1,1,1)),u.x),u.y),u.z);}
float at(vec2 p){vec2 c=vec2(p.x/.64+.5,.5-p.y/.8);if(c.x<.01||c.x>.99||c.y<.01||c.y>.99)return -1.;if(hasO>.5&&abs(f-face)<.5){float a=texture2D(oa,c).r*2.-1.,b=texture2D(ob,c).r*2.-1.;float g=N3(vec3(p*26.,3.))-.5;return mix(a,b,clamp(mx*1.6-.3+g*.6*(1.-abs(mx*2.-1.)),0.,1.))-.55*(1.-abs(mx*2.-1.))*(.35+g);}float i=floor(f-.5),kr=floor((i+.5)/5.);vec2 k=vec2(i-kr*5.,kr);return texture2D(map,(k+c)/vec2(5.,4.)).r*2.-1.;}
/* 掷出 20 时字缩一成、往上提一点，不贴着那一面的底边 */
vec2 qc(vec2 p){return mix(p,(p+vec2(0.,.062))*1.1-vec2(0.,.092),cr);}
/* 金：随着转动和视线，从暗铜扫到亮白 */
vec3 mtl(vec3 r,vec2 p){float a=.5+.5*sin(r.y*5.+r.x*3.5+p.y*6.+p.x*3.);a=a*a*(3.-2.*a);float sw=pow(max(0.,sin(t*.8-(p.x+p.y)*2.2)),30.);return (a<.5?mix(gm*vec3(.80,.70,.52),gm,a*2.):mix(gm,mix(gm,vec3(1.,.98,.9),.72),a*2.-1.))+sw*.35;}
float st4(vec2 p,float r){p=abs(p)/r;return smoothstep(0.,.22,1.-pow(p.x+.0001,.52)-pow(p.y+.0001,.52));}
void main(){vec3 N=normalize(n),V=normalize(eye-o),W=normalize(wn),L=normalize(key),VW=normalize(cameraPosition-w);float d=max(dot(W,L),0.),hm=.5+.5*W.y,fr=pow(1.-max(dot(W,VW),0.),3.);
float E=clamp(e,0.,1.);float me=(f>.5&&abs(f-face)<.5)?1.:0.;vec3 fc=fn*.795;float rad=length(o-fc),fo=smoothstep(-.35,.95,dot(normalize(o),fn));float go=smoothstep(front,front-.35,rad);
/* 幸运：第几面亮了几分；烧掉时从里面一块块化开，边上还红着 */
float la=(f>.5&&f<5.5)?clamp(lk-f+1.,0.,1.):0.,kp=1.,em=0.;if(burn>.001){float bn=N3(o*6.+3.)*.62+N3(o*17.)*.38,bf=.17+burn*.66;kp=smoothstep(bf,bf+.05,bn);em=exp(-abs(bn-bf-.02)*26.)*smoothstep(1.,.8,burn);}
/* 刻痕：你那颗从头到尾都是这一套暗刻字，亮的只有停稳后朝人的那一面。换的是灯，不是字 */
float cut=clamp(dimN*(1.-me*mix(1.,lit,own))*(1.-own*la*(1.-lit)),0.,1.);
float bloom=la*(1.-la)*4.,A=max(au*kp,me*lw),gs=max(au*kp*gild,lw);la=max(la*kp,me*lw)*(1.-.35*dimN*(1.-me));vec3 RV=reflect(-VW,W);
vec3 G=mix(mix(glow,gm,gs*.8),res,go);
/* 肚子里的光 */
vec3 rd=refract(-V,N,.7),I=vec3(0.);float h=heat;
if(kind<.5){float a=0.,c2=cos(t*.55),s2=sin(t*.55);vec3 st=vec3(0.);for(int i=0;i<6;i++){vec3 p=o+rd*(.10+.23*float(i));float r=length(p),tw=2.4*(1.-r);float c=cos(tw),s=sin(tw);p.xz=mat2(c2,-s2,s2,c2)*p.xz;p.xy=mat2(c,-s,s,c)*p.xy;float z=N3(p*3.1+vec3(0.,t*.12,0.));a+=smoothstep(.42,.88,z)*smoothstep(1.,.15,r)*.34+exp(-r*r*7.)*.12;vec3 g=p*(7.+float(i)*.7),k=floor(g);float v=H(k+7.);if(v>.86){vec3 j=fract(g)-.5-(vec3(H(k+1.),H(k+2.),H(k+3.))-.5)*.5;st+=mix(vec3(1.),G,.35)*exp(-dot(j,j)*70.)*(.55+.45*sin(t*3.+v*90.))*smoothstep(1.02,.7,r);}}I=G*(a*a*1.25+a*.42);I*=1./(1.+1.15*dot(I,vec3(.33)));I+=st*1.2;}
else if(kind<1.5){float b=length(cross(o,rd));float fb=N3(o*vec3(20.,5.,20.))*.55+N3(o*vec3(6.,24.,9.)+4.)*.45;I=(mix(G,vec3(1.,.96,.82),.30*exp(-b*b*6.))*(exp(-b*b*2.2)*1.25+.20))*(.50+.85*fb);}
else if(kind<2.5){vec3 p=o*2.7;p+=.35*(N3(p*1.7)-.5);float a=1.-abs(2.*N3(p)-1.),b=1.-abs(2.*N3(p*2.3+9.)-1.);float cr=smoothstep(.84,.985,a)+.55*smoothstep(.88,.99,b);float br=.45+.75*N3(o*2.2+vec3(0.,-t*.35,t*.2));I=mix(G,vec3(1.,.93,.75),.35*smoothstep(.8,1.4,cr*br))*cr*br*1.35+G*.10*br;}
else{vec3 ax=vec3(0.,1.,0.);vec3 cr=cross(rd,ax);float l=max(length(cr),.05);float b=abs(dot(o,cr))/l;float al=clamp(1.2-abs(dot(o+rd*.8,ax))*1.1,0.,1.);float fl=step(.06,N3(vec3(t*9.,1.,1.)));I=(mix(G,vec3(1.),.55)*smoothstep(.10,.045,b)*.9+G*exp(-b*5.5)*.55)*al*mix(1.,fl,step(h,.6));}
/* 灯在肚子里的哪儿：滚的时候被甩来甩去，停下来靠住朝人的那一面 */
vec3 lq=o+rd*.42-lp;float ld=dot(lq,lq),near=exp(-dot(o-lp,o-lp)*1.15);I=I*(.42+1.25*exp(-ld*1.5))+mix(G,vec3(1.,.98,.94),.4)*exp(-ld*(kind>2.5?9.:5.5))*(kind<.5?.85:kind<1.5?.95:kind<2.5?.55:.7);
/* 外壳：掷前掷后都是这一层。暗石头，倒角，一处高光；点没点着只差里面那盏灯 */
float lm=dot(base,vec3(.3,.59,.11));vec3 B=mix(base,edge,E*.42*(1.-.55*lm));float sh=.40+.34*hm+.42*d;if(kind>.5&&kind<1.5)B*=.93+.12*N3(o*vec3(26.,7.,26.));if(kind>1.5&&kind<2.5)B*=.72+.5*N3(o*7.)*N3(o*19.+3.)+.12;vec3 C=B*sh*mix(1.,dk,lm);
float tr=kind<.5?.86:kind<1.5?.42:kind<2.5?.55:.35;C*=(kind<1.5?.50:.60)*(1.-tr*clamp(max(h,.32),0.,1.));
/* 四种料：星尘是透光的黑曜石，纸是压出来的纤维，雪地是挂霜的石头，城市是磨过的石板 */
if(kind>.5&&kind<1.5)C*=.86+.34*N3(o*vec3(9.,34.,9.)+2.)*N3(o*vec3(40.,7.,40.));
else if(kind>1.5&&kind<2.5){float fz=smoothstep(.50,.72,N3(o*2.7+5.)*.62+N3(o*12.)*.30+E*.20+.10*W.y);C=mix(C,vec3(.70,.78,.88)*(.20+.42*hm+.22*d),fz*.62);C+=vec3(.9,.95,1.)*step(.985,H(floor(o*30.)))*fz*.35*(.4+d);}
else if(kind>2.5){float sp=H(floor(o*46.));C*=.78+.30*N3(o*5.)+.26*step(.86,sp)-.18*step(sp,.12);}
C+=I*h*(1.-.90*me*lit);
vec3 Hh=normalize(L+VW);float gl=(1.-.9*me*max(lit,h))*.62*(kind<.5?.8:kind<1.5?.16:kind<2.5?.22:1.15);C+=gl*(pow(max(dot(W,Hh),0.),kind>2.5?120.:70.)*.55+fr*(.16+.2*W.y));
/* 每条棱同一套倒角：背光也有一道底，朝光的更亮 */
{float bv=smoothstep(.12,.85,E),fa=clamp(.5+.5*dot(W,normalize(L+VW*.35)),0.,1.);vec3 ec=edge*.85+.22*dot(edge,vec3(.33));C+=ec*bv*(.085+.30*fa*fa)*(kind>.5&&kind<1.5?.72:1.);}
/* 棱上的金：每套一种长法 */
float nk=0.;if(gs>.002){float gd=smoothstep(.05,.55,E);vec3 mz=mtl(RV,o.xy*1.5+o.z);if(kind<.5)C=mix(C,mz*.95,gs*gd*.9);else if(kind<1.5){float lf=smoothstep(.26,.44,N3(o*9.)*.75+N3(o*24.)*.25);C=mix(C,mz*(.84+.22*N3(o*30.)),gs*smoothstep(.0,.3,E)*lf);nk=smoothstep(.70,.76,N3(o*9.+2.)*.7+N3(o*33.)*.3);}
else if(kind<2.5){vec3 p=o*3.1;p+=.35*(N3(p*1.7)-.5);float v=smoothstep(.93,.985,1.-abs(2.*N3(p)-1.)),fl=.65+.5*N3(o*3.+vec3(0.,-t*.5,0.));C=mix(C,mix(gm,vec3(1.,.95,.7),.5*fl)*fl*1.1,gs*smoothstep(.35,.8,E+.35*(N3(o*13.)-.5)));nk=v;}
else{float pu=pow(.5+.5*sin(dot(o,vec3(5.,8.,3.))-t*3.),8.);C=mix(C,gm*(.75+.9*pu)+pu*.25,gs*smoothstep(.35,.75,E));}}
if(gs>.002&&kind<.5){vec3 g=o*13.,kk=floor(g),j=fract(g)-.5;float v=H(kk+11.);if(v>.80)nk=exp(-dot(j,j)*26.)*pow(.5+.5*sin(t*2.6+v*160.+dot(RV,vec3(9.))),4.)*1.6;}
/* 刻在面上的数 */
if(f<.5)C+=vec3(1.,.42,.10)*em*au*.8;if(f>.5){float s=at(q),aa=max(fwidth(s),.004)*.75,inn=smoothstep(-aa,aa,s-.0);vec2 k=vec2(-.007,.007);float bev=clamp((at(q+k)-at(q-k))*2.6,-1.,1.);float rim=smoothstep(.22,.0,abs(s));float il=dot(ink,vec3(.3,.59,.11));vec3 ig=mix(mix(ink,G,il<.4?1.:.35),vec3(1.),.12);float em0=clamp(.44+1.1*h,0.,1.);vec3 nc=mix(C*.45,ig,em0*(.78+.22*smoothstep(.0,.3,s)));nc=mix(nc,vec3(dot(nc,vec3(.3,.59,.11)))*vec3(.97,1.,1.06),cool*kp*(1.-lit*me));
vec3 ll=lc*(.72+.36*hm)*(1.+.35*h),mg=mtl(RV,q);if(kind>.5&&kind<1.5)mg*=.92+.20*N3(vec3(q*30.,2.));else if(kind>1.5&&kind<2.5){float fl=N3(vec3(q*9.-vec2(0.,t*.35),1.));mg=mix(gm*vec3(.95,.72,.5),mix(gm,vec3(1.,.96,.78),.75),smoothstep(.15,.8,fl))*1.05;}else if(kind>2.5)mg=mix(gm,vec3(1.,.97,.8),smoothstep(.05,.28,s)*.7)*1.04;vec3 lin=mix(ll,mg,A);float LN=0.,cw=max(cv,me*lw*1.1);
if(gs>.002)C=mix(C,mg,nk*gs*(1.-la)*smoothstep(-.12,-.42,s)*(kind<.5?1.:.8)*(1.-.8*lit));
if(la>.001){vec3 pl=mix(base*.42,vec3(.062,.052,.05),smoothstep(.10,.32,lm));C=mix(C,pl*sh+gm*(.018+.05*A)+C*.10*h,la*.94);
/* 刻线：从三个角往中间走，几颗幸运走多远；满了才合上 */
float e1=-q.y,e2=.866*q.x+.5*q.y,e3=-.866*q.x+.5*q.y,ed=max(e1,max(e2,e3)),al=ed==e1?abs(q.x):ed==e2?abs(.866*q.y-.5*q.x):abs(.866*q.y+.5*q.x),tc=al/.45,co=smoothstep(1.-cw-.05,1.-cw,tc),wd=.009,ap=max(fwidth(ed),.003),ln=0.;vec2 c1=q-vec2(0.,.41),c2=q-vec2(-.355,-.205),c3=q-vec2(.355,-.205);
if(kind<.5){ln=smoothstep(.006+ap,.006,abs(ed-.258))*co*.8;float r=.05+.075*min(cw,1.)*(.9+.1*sin(t*2.));ln=max(ln,max(st4(c1,r*1.25),max(st4(c2,r),st4(c3,r))));}
else if(kind<1.5){float rg=(N3(vec3(q*34.,4.))-.5)*.022;ln=smoothstep(ap*1.6,0.,abs(ed-.251+rg)-.017)*co*smoothstep(.07,.17,N3(vec3(q*20.,9.)));}
else if(kind<2.5){float rg=(N3(vec3(q*8.,f))-.5)*.05+(N3(vec3(q*30.,f))-.5)*.014;ln=smoothstep(ap*1.4,0.,abs(ed-.246+rg*.8)-.007-.006*A)*co;float v=smoothstep(.90,.98,1.-abs(2.*N3(vec3(q*6.5,f*3.))-1.))*smoothstep(-.10,-.3,s);ln=max(ln,v*smoothstep(.75-cw*.5,1.05-cw*.5,tc));}
else{ln=smoothstep(ap*1.3,0.,abs(ed-.252)-.006)*co;float pd=min(length(c1),min(length(c2),length(c3)));ln=max(ln,smoothstep(ap*1.3,0.,abs(pd-.026)-.008));ln=max(ln,smoothstep(ap,0.,abs(ed-.222)-.004)*smoothstep(1.-cw*.62,1.-cw*.62+.03,tc)*step(tc,.80));ln*=.8+.7*pow(.5+.5*sin(tc*7.+t*3.4+f),6.)*max(A,.25);}
LN=clamp(ln,0.,1.)*la*(1.-inn);C=mix(C,lin*(1.+.25*A),clamp(ln,0.,1.)*la*(1.-inn));C+=lin*exp(-clamp(-s,0.,1.)*6.)*(.05+.11*cv+.12*A)*la*(1.-inn);nc=mix(nc,lin,la);nc+=lc*bloom*.8;C+=lc*bloom*.25;}
C+=vec3(1.,.42,.10)*em*step(.002,max(clamp(lk-f+1.,0.,1.)*step(f,5.5),au*.5))*1.1;
C+=G*exp(-clamp(-s,0.,1.)*9.)*(.05+.16*h)*(1.-inn)*(1.-dimN)*(1.-la);C+=mix(G,vec3(1.),.15)*exp(-abs(s)*24.)*(kind<.5?1.35:kind<1.5?1.:kind<2.5?2.1:1.7)*(.13+.42*h)*(1.-lit)*own*(1.-la)*step(.5,f);C*=1.-.34*smoothstep(-.16,.0,s)*(1.-inn);C*=1.-.62*h*(1.-lit)*(1.-inn)*smoothstep(-.62,-.04,s)*step(.35,dot(ink,vec3(.33)))*(1.-own*dimN);C=mix(C,mix(nc,C*.55,cut),inn);C+=rim*bev*.26*(1.-.7*lit*me);
if(me>.5&&lit>.001){float hot=smoothstep(-.02,.34,s);float gr=kind<.5?.84+.32*N3(vec3(q*34.,t*.8)):kind<1.5?.86+.22*N3(vec3(q*vec2(60.,16.),1.)):kind<2.5?.74+.5*N3(vec3(q*20.,t*1.1)):1.;vec3 core=mix(mix(G,mg*1.15,lw*.55),vec3(1.),(kind>2.5?.86:.66)*hot*(1.-.30*go)*(1.-.35*gold))*(1.08+.12*gold)*gr;float o1=clamp(-s,0.,1.),bl=exp(-o1*7.)*.50+exp(-o1*2.4)*.13;C=mix(C,C*mix(.42,.24,lm),lit*(1.-inn));core/=mix(1.,max(1.,max(core.r,core.g)),gold);C=mix(C,core,inn*lit);C+=G*bl*(1.-inn)*lit*(.8+.2*gr);C=mix(C,min(mg*1.12,vec3(1.)),LN*lw*lit);}
if(me>.5){float r2=dot(q-vec2(0.,LFT),q-vec2(0.,LFT));C+=G*fill*(exp(-r2*8.)*.16+.05);}}
/* 缝：光先从棱里漏出来，靠近那一面的最亮 */
float se=pow(E,kind>2.5?2.4:1.5)*(sm*(.16+.84*fo)*(1.-.75*clamp(h*1.4-.3,0.,1.)*(1.-lit))+h*near*(1.-lit)*.95);C+=mix(G,vec3(1.),kind>2.5?.55*smoothstep(.7,1.,E):.18*E)*se*(kind>2.5?1.05:.62);
C=mix(C,vec3(dot(C,vec3(.3,.59,.11)))*.62,ash);
/* 掷出 20（cr）：朝人的那一面压黑，数字自己亮、笔画粗一点、边上不带晕；光从那一面的三条边往外漏到旁边几面。sw 是扫过去的那道亮，只走别的面和棱，不从数字上过。这一段盖在最后，前面任何光都碰不到数字 */
if(cr>.001){float e1=pow(E,1.3);vec3 wt=mix(G,vec3(1.),.72);
if(me>.5){float s=at(qc(q))+.05,aa=max(fwidth(s),.004)*.75,inn=smoothstep(-aa,aa,s),ed=max(-q.y,max(.866*q.x+.5*q.y,-.866*q.x+.5*q.y));C=mix(C,mix(base*.045+G*(.012+.10*smoothstep(.20,.30,ed)),mix(G,vec3(1.),.24+.62*smoothstep(.03,.34,s)),inn),cr);}
else{float nr=exp(-max(rad-.42,0.)*4.5),bd=exp(-pow(abs(dot(o,normalize(cross(fn,vec3(.3,.9,.1))))-(sw*3.-1.5))/.24,2.));C=mix(C,C*.8+G*nr*.75+wt*(e1*(.25+1.1*nr)+bd*(.30+.7*e1)),cr);}}
gl_FragColor=vec4(C,1.);}`.replace(/LFT/g, LIFT.toFixed(3));
  /* 地上：一点影子，一点从骰子肚子里漏出来的光。离地越高越散 */
  const GV = 'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', GF = 'precision highp float;varying vec2 p;uniform float k,y,so,lt;uniform vec3 c,s;void main(){float r=length(p);if(r>4.)discard;float a=1.+y*.5,sh=so*(exp(-r*r/(.62*a*a))*.75+exp(-r*r/(1.5*a*a))*.35)/(a*a);sh=max(sh,min(1.,so*1.45)*exp(-pow(r/.80,5.))*(1.-smoothstep(0.,.55,y)));sh=max(sh,min(.85,so*1.7)*smoothstep(.02,.4,y)*exp(-pow(r/(.80+.32*y),3.))/(1.+.42*y));float z=.75+y,l=z/pow(z*z+r*r,1.5)*.66*smoothstep(4.,1.6,r)*(.25+.75*smoothstep(.45,1.15,r))*k;gl_FragColor=vec4(s*sh+c*l,clamp(sh+l*lt,0.,1.));}';
  /* ---------- 一颗骰子的身子：网格、地上的影子和光、几盏灯各自往目标走 ---------- */
  let GEO3 = null; const ease = t => t * t * (3 - 2 * t), RAD = 2.05, FLATY = R => INR * R;
  const camAt = X => [X.ct[0], 9.6, X.ct[1]], yq = X => [0, Math.sin(X.yaw() / 2), 0, Math.cos(X.yaw() / 2)];
  /* 世界 ↔ 站的地方：x 向右、z 朝自己 */
  const toL = (X, p) => { const a = X.yaw(), c = Math.cos(a), s = Math.sin(a), x = p[0] - X.ct[0], z = p[2] - X.ct[1]; return [x * c - z * s, p[1], x * s + z * c]; }, toW = (X, p) => { const a = X.yaw(), c = Math.cos(a), s = Math.sin(a); return [X.ct[0] + p[0] * c + p[2] * s, p[1], X.ct[1] - p[0] * s + p[2] * c]; };
  function body(X, R, n) {
    const T = X.T3, k = DSKIN.look(), v3 = c => new T.Color(c), num = String(n), big = +n > 20 || !NUMF[+n], fnum = big ? 20 : +n, tx = t => { const [w, h] = CELL, s = glyph(t, k.kind), d = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { d[i * 4] = s[i]; d[i * 4 + 3] = 255; } return lin(new T.DataTexture(d, w, h, T.RGBAFormat), T); };
    const U = {map: {value: atlas(T, k.kind)}, oa: {value: null}, ob: {value: null}, face: {value: fnum}, mx: {value: 0}, hasO: {value: 0}, t: {value: Math.random() * 40}, kind: {value: k.kind}, dk: {value: k.dk}, heat: {value: 0}, lit: {value: 0}, sm: {value: 0}, fill: {value: 0}, front: {value: -.4}, dimN: {value: .85}, own: {value: 0}, gold: {value: 0}, lp: {value: X.V(0, 0, 0)}, eye: {value: X.V(0, 0, 9)}, fn: {value: X.V(...NUMF[fnum].n)}, base: {value: v3(k.base)}, ink: {value: v3(k.ink)}, edge: {value: v3(k.edge)}, glow: {value: v3(k.glow)}, res: {value: v3(k.glow)}, key: {value: X.V(-.5, .72, .5)}, lk: {value: 0}, cv: {value: 0}, au: {value: 0}, gild: {value: 1}, burn: {value: 0}, ash: {value: 0}, lw: {value: 0}, cool: {value: 0}, cr: {value: 0}, sw: {value: 0}, lc: {value: v3(k.luck[0])}, gm: {value: v3(k.gold)}};
    /* 幸运几颗：颜色一颗比一颗暖，刻线一颗比一颗长；原来就偏黄的数字让一让，把暖色留给幸运 */
    const LC = k.luck.map(v3), ik = v3(k.ink), warm = clamp((ik.r - ik.b) * 1.6, 0, 1) * .85, CV = [0, .22, .42, .62, .82, 1.1]; let lg = null; const lset = v => { const i = Math.floor(v), u = v - i; U.lk.value = v; U.cv.value = CV[i] + ((CV[i + 1] || CV[i]) - CV[i]) * u; U.au.value = ease(clamp((v - 4.25) / .75, 0, 1)); U.cool.value = clamp(v, 0, 1) * warm; const a = LC[clamp(i - 1, 0, 4)], b = LC[clamp(i, 0, 4)]; U.lc.value.copy(a).lerp(b, i ? u : 0); };
    const m = new T.Mesh(GEO3 || (GEO3 = geo(T)), new T.ShaderMaterial({uniforms: U, vertexShader: VS, fragmentShader: FSH, transparent: true, depthWrite: true, extensions: {derivatives: true}})); m.geometry = m.geometry.clone(); m.scale.setScalar(R); m.frustumCulled = false;
    const GU = {k: {value: 0}, y: {value: 0}, so: {value: X.G.t === 3 ? 0 : X.G.t === 1 ? .8 : .62}, lt: {value: X.G.t === 0 ? .55 : 0}, c: {value: v3(k.glow)}, s: {value: v3(X.G.sh)}}, gr = new T.Mesh(new T.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), new T.ShaderMaterial({uniforms: GU, vertexShader: GV, fragmentShader: GF, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor})); gr.renderOrder = -2; gr.frustumCulled = false;
    /* 灯：每一盏有目标值和快慢。want 改目标，它自己走过去 */
    const L = {heat: [0, 6], lit: [0, 9], sm: [0, 9], fill: [0, 4], dimN: [.85, 5], gold: [0, 5], gild: [1, 5], ash: [0, 16], lw: [0, 9], cr: [0, 30]}, seq = []; let kick = 0, frn = null, morph = null, txt = null, cur = fnum; const tmp = X.V(0, 0, 0), inv = new T.Quaternion();
    /* 那盏灯：吊在肚子里的一个重东西，骰子一停一转它才跟上来。home 是它想待的地方 */
    const lamp = {o: X.V(0, 0, 0), v: X.V(0, 0, 0), h: X.V(0, 0, 0), p: null, pv: X.V(0, 0, 0), q: null}, tv = X.V(0, 0, 0); const swing = dt => { const p = m.position; if (!lamp.p) { lamp.p = p.clone(); lamp.q = m.quaternion.clone(); } const N = Math.max(1, Math.ceil(dt / .008)), s = dt / N; tv.copy(p).sub(lamp.p).divideScalar(Math.max(.004, dt)); const jump = tv.length() > 160, ax = jump ? 0 : (tv.x - lamp.pv.x), ay = jump ? 0 : (tv.y - lamp.pv.y), az = jump ? 0 : (tv.z - lamp.pv.z); lamp.pv.copy(jump ? tv.set(0, 0, 0) : tv); lamp.p.copy(p); const turnBy = 2 * Math.acos(Math.min(1, Math.abs(lamp.q.dot(m.quaternion)))) / Math.max(.004, dt); lamp.q.copy(m.quaternion);
      lamp.v.x -= ax * .09; lamp.v.y -= ay * .075; lamp.v.z -= az * .09; const on = L.lit[0]; if (on) lamp.h.set(...NUMF[cur].n).applyQuaternion(m.quaternion).multiplyScalar(.34); else { const e = Math.min(.42, turnBy * .028), a = U.t.value * 7.3; lamp.h.set(Math.cos(a) * e, -.10 - e * .3, Math.sin(a * 1.31) * e); }
      const K = on ? 130 : 95, C = on ? 13 : 6.5; for (let i = 0; i < N; i++) { lamp.v.x += ((lamp.h.x - lamp.o.x) * K - lamp.v.x * C) * s; lamp.v.y += ((lamp.h.y - lamp.o.y) * K - lamp.v.y * C) * s; lamp.v.z += ((lamp.h.z - lamp.o.z) * K - lamp.v.z * C) * s; lamp.o.addScaledVector(lamp.v, s); } const l = lamp.o.length(); if (l > .66) { lamp.o.multiplyScalar(.66 / l); lamp.v.multiplyScalar(.6); } };
    const want = (a, v, r) => { L[a][0] = v; if (r) L[a][1] = r; }, at = (ms, f) => seq.push([ms / 1000, f]);
    const B = {m, gr, U, k, R, want, get num() { return cur; }, light1: GU, slosh(x, y) { lamp.v.x += x; lamp.v.y += y; },
      face(num2) { cur = num2; U.face.value = num2; U.fn.value.set(...NUMF[num2].n); },
      tex(a) { [U.oa, U.ob].forEach(q => q.value && q.value.dispose()); if (a == null) { U.hasO.value = 0; U.oa.value = U.ob.value = null; txt = null; return; } txt = a; U.oa.value = tx(a); U.ob.value = tx(a); U.mx.value = 0; U.hasO.value = 1; },
      kick(v) { kick = Math.min(1, Math.max(kick, v)); },
      clear() { seq.length = 0; }, at,
      /* 幸运变成 n 颗；burn 是一次烧光。变完才算数 */
      get luck() { return lg ? lg.to : U.lk.value; },
      setLuck(n2, q) { n2 = clamp(Math.round(+n2 || 0), 0, 5); q = q || {}; if (lg) { const p = lg; lg = null; U.burn.value = 0; lset(p.to); p.res(); } const a = U.lk.value; if (a === n2) return Promise.resolve(n2); if (q.ms === 0 || X.still()) { lset(n2); return Promise.resolve(n2); } return new Promise(res => { lg = {a, to: n2, t: 0, burn: q.burn && n2 < a, d: Math.max(.08, (q.ms || (q.burn ? 700 : 260 + 130 * Math.abs(n2 - a))) / 1000), res: () => res(n2)}; if (lg.burn) kick = 1; }); },
      /* 数字换一个：旧的边沿先烧化，再长成新的 */
      morph(a, ms) { a = String(a); return new Promise(res => { const from = txt == null ? String(cur) : txt; if (a === from) return res(); const o = [U.oa.value, U.ob.value]; U.oa.value = tx(from); U.ob.value = tx(a); U.hasO.value = 1; U.mx.value = 0; o.forEach(q => q && q.dispose()); txt = a; morph && morph.res(); morph = {t: 0, d: Math.max(.05, (ms || 240) / 1000), res}; kick = Math.max(kick, .7); }); },
      /* 换成输赢的颜色：从数字往外漫 */
      tint(c, ms) { if (!c) { U.glow.value.set(k.glow); U.res.value.copy(U.glow.value); U.front.value = -.4; frn = null; return; } if (U.front.value > 1.9) U.glow.value.copy(U.res.value); U.res.value.set(c); U.front.value = -.1; frn = 2.6 / ((ms || 620) / 1000); },
      tick(dt) { U.t.value += dt; if (U.sw.value) U.sw.value = Math.min(1, U.sw.value + dt * 1.9); for (let i = 0; i < seq.length; i++) if ((seq[i][0] -= dt) <= 0) { const f = seq[i][1]; seq.splice(i--, 1); f(); } kick *= Math.exp(-dt * 5.5); for (const a in L) { const q = L[a]; U[a].value += (q[0] + (a === 'heat' ? kick * .55 : a === 'sm' ? kick * .35 : a === 'fill' ? kick * .5 : 0) - U[a].value) * (1 - Math.exp(-dt * q[1])); }
        if (lg) { lg.t += dt / lg.d; const u = clamp(lg.t, 0, 1); if (lg.burn) U.burn.value = u; else lset(lg.a + (lg.to - lg.a) * u); if (u >= 1) { const q = lg; lg = null; U.burn.value = 0; lset(q.to); q.res(); } }
        if (morph) { morph.t += dt / morph.d; U.mx.value = ease(clamp(morph.t, 0, 1)); if (morph.t >= 1) { const q = morph; morph = null; q.res(); } } if (frn) { U.front.value += dt * frn; if (U.front.value > 2.5) frn = null; }
        const c = camAt(X), p = m.position, s = m.scale.x; inv.copy(m.quaternion).conjugate(); tmp.set(c[0] - p.x, c[1] - p.y, c[2] - p.z).applyQuaternion(inv).divideScalar(Math.max(.01, s)); U.eye.value.copy(tmp); swing(dt); U.lp.value.copy(lamp.o).applyQuaternion(inv); const a = X.yaw(); U.key.value.set(-.5 * Math.cos(a) + .5 * Math.sin(a), .72, .5 * Math.sin(a) + .5 * Math.cos(a)).normalize();
        gr.visible = m.visible; gr.position.set(p.x, .06, p.z); gr.scale.setScalar(Math.max(.01, s)); GU.y.value = Math.max(0, p.y - FLATY(s)) / Math.max(.01, s); GU.k.value = clamp(U.heat.value * .35 + U.lit.value * .32 + U.sm.value * .2 + U.fill.value * .25, 0, 1.3); GU.c.value.copy(U.glow.value).lerp(U.gm.value, U.au.value * U.gild.value * (1 - U.burn.value) * .8).lerp(U.res.value, clamp(U.front.value - .5, 0, 1)); },
      put(p, q) { const w = toW(X, p), y = qm(yq(X), q); m.position.set(...w); m.quaternion.set(...y); },
      at2() { const p = m.position, c = X.proj(p.x, p.y, p.z), e = camAt(X); return {x: c.x, y: c.y, r: m.scale.x * X.f() / Math.hypot(p.x - e[0], p.y - e[1], p.z - e[2])}; },
      light(on, quick) { B.clear(); want('ash', 0, 16); if (!on) { want('cr', 0, 9); want('lw', 0, 7); want('gild', 1, 5); } if (!on) { want('sm', 0, 7); want('lit', 0, 7); want('fill', 0, 6); want('dimN', .85, 5); want('heat', .0, 4); return; } if (quick) { want('sm', .55, 30); want('lit', 1, 30); want('fill', .7, 30); want('dimN', .8, 30); want('heat', .3, 30); return; } want('heat', .22, 5); want('sm', 1, 8); want('dimN', .85, 5); at(50, () => want('lit', 1, 11)); at(430, () => want('fill', .8, 5)); at(620, () => { want('sm', .55, 3); want('heat', .34, 3); }); },
      free() { B.clear(); B.tex(null); m.geometry.dispose(); m.material.dispose(); gr.geometry.dispose(); gr.material.dispose(); }};
    if (big) B.tex(num); return B;
  }
  /* 能停的地方：整颗都在画里，离按钮和阿蓬那颗都有余量。四条看不见的边，撞上会弹回来 */
  function field(X, o) { const f = X.f(), W = X.W(), hz = X.hz(), k = (W / 2 - (o && o.m || 12)) / f, L = Math.hypot(1, k), dy = y => 9.6 * f / Math.max(20, y - hz), near = o && o.near || dy(X.Y(.885)), far = o && o.far || (9.6 - 1.4) * f / Math.max(20, X.Y(.57) - hz); return {cam: {f, w: W, eye: 9.6}, zone: {near, far}, walls: [[1 / L, -k / L, 0], [-1 / L, -k / L, 0], [0, 1, -far - 1.8], [0, -1, near]]}; }

  /* 放一把。n 已经定了，这里只负责让它自己滚到 n */
  function rollBody(X, B, o) {   // {v, n, beat, field, still}
    const p0 = toL(X, B.m.position.toArray()), qw = B.m.quaternion.toArray(), q0 = qn(qm(qi(yq(X)), qw)), R = B.R, F = o.field, r = rng(Math.random() * 1e9), l = o.launch ? o.launch(p0, r) : launch(o.v, p0, R, r, (F.zone.near + R + F.zone.far) / 2); if (p0[1] < FLATY(R)) p0[1] = FLATY(R);
    const spec = {...PLAN, e: PLAN.e + .1 * (l.power - .4), p: p0, v: l.v, w: l.w, q: q0, R, walls: F.walls, cam: F.cam, zone: F.zone, avoid: o.avoid, pw: l.power, seed: Math.floor(r() * 1e9), len: o.len || 1.7 + 1.3 * l.power + .45 * clamp(o.tense || 0, 0, 1)}, first = sim(spec), P0 = BUF.P.slice(0, first.n * 3), Q0 = BUF.Q.slice(0, first.n * 4), S = seek(spec); let hitAt = (first.hit.find(h => h[0] > .084) || [.3])[0], plan = null, t = 0, hi = 0, idx = 0, slow = 0, done = false, ms = 0, res; const pr = new Promise(q => { res = q; }), log = B.log = {power: l.power, d: [], hits: [], w: []};
    o.beat('throw', {power: l.power}); B.kick(.3 + .4 * l.power);
    const lock = () => { let b = S.best || S.step(30, 60); for (let i = 1; i < 12 && !b; i++) b = seek({...spec, seed: spec.seed + i * 99991, roll: PLAN.roll + i * .5, e: PLAN.e - i * .04}).step(12, 60); plan = b; log.tried = S.tried; if (!b) return;
      /* 歪掉的角度、出去的那一截：从第一次磕地起，趁它转得快的时候一点点摊进去，慢下来之前就摊完 */
      b.c0 = hitAt; b.c1 = Math.max(hitAt + .35, Math.min((b.turn - 50) * REC / HZ, b.t - .5)); b.c1 = Math.min(b.c1, b.t - .3); if (b.c1 < b.c0 + .15) { b.c0 = Math.min(b.c0, b.t - .2); b.c1 = b.t - .02; }
      /* 编号换一套等价的：物理上停在朝玩家的那一面，写着的就是 n */
      const f = NUMF[b.face], up = [0, 1, 2].map(z => qm(qa(f.n, z * Math.PI * 2 / 3), frm(f))).sort((x, y) => qv(qm(b.q, y), [0, 1, 0])[1] - qv(qm(b.q, x), [0, 1, 0])[1])[0]; b.S = qm(up, qi(frm(NUMF[o.n])));
      /* 最后那半度也不硬扭：把「差一点点没贴平」摊到最后四分之一秒里 */
      const dn = FC.reduce((a, c) => { const y = qv(b.q, c.n)[1]; return y < a[1] ? [c, y] : a; }, [null, 9])[0], u = qv(b.q, dn.n), ax = crs(u, [0, -1, 0]), s = Math.hypot(...ax); b.fix = s < 1e-6 ? null : [nrm(ax), Math.asin(Math.min(1, s))];
      /* 放得快慢：最后一次翻棱的前后放慢，慢到看得清是哪几个数在争 */
      const N = b.n, rate = new Float32Array(N), w = i => ang([b.Q[i * 4], b.Q[i * 4 + 1], b.Q[i * 4 + 2], b.Q[i * 4 + 3]], [b.Q[i * 4 + 4], b.Q[i * 4 + 5], b.Q[i * 4 + 6], b.Q[i * 4 + 7]]) * HZ / REC, T = b.turn; for (let i = 0; i < N; i++) { const d = (i - T) * REC / HZ, win = ease(clamp(d < 0 ? (d + .34) / .2 : (.12 - d) / .1, 0, 1)); rate[i] = 1 - win * (1 - clamp(1.7 / Math.max(.4, w(Math.min(N - 2, i))), .3, .7)); } const sm = new Float32Array(N); for (let i = 0; i < N; i++) { let a = 0, c = 0; for (let j = Math.max(0, i - 9); j <= Math.min(N - 1, i + 9); j++) { a += rate[j]; c++; } sm[i] = a / c; }
      /* 总长卡在 2～3.45 秒：第一次磕地以后整体快一点或慢一点，慢慢换挡，看不出来 */
      const h0 = hitAt * HZ / REC, sum = k => { let t = hitAt; for (let i = Math.ceil(h0); i < N; i++) t += REC / HZ / (sm[i] * (1 + (k - 1) * clamp((i - h0) / 30, 0, 1))); return t; }, all = sum(1), aim = clamp(all, 2.04, 3.42); if (Math.abs(all - aim) > .01) { let lo = .5, hi = 1.6; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (sum(m) > aim) lo = m; else hi = m; } for (let i = Math.ceil(h0); i < N; i++) sm[i] *= 1 + (lo - 1) * clamp((i - h0) / 30, 0, 1); } b.rate = sm;
      const nm = q => facing(qm(q, b.S), b.eye), A = nm(b.before), M = nm(b.mid); b.near = [...new Set([A[0], M[0], M[1], o.n])].filter(x => x !== o.n).slice(0, 2).concat(o.n); b.slowAt = Math.max(.1, (T - 36) * REC / HZ); };
    
    const show = (Pp, Qq, tt, Sx, end) => { const x = clamp(tt * HZ / REC, 0, end - 1.001), i = Math.floor(x), k = x - i, a = [Qq[i * 4], Qq[i * 4 + 1], Qq[i * 4 + 2], Qq[i * 4 + 3]], b = [Qq[i * 4 + 4], Qq[i * 4 + 5], Qq[i * 4 + 6], Qq[i * 4 + 7]], sg = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; let q = qn([0, 1, 2, 3].map(j => a[j] + (b[j] * sg - a[j]) * k)), p = [0, 1, 2].map(j => Pp[i * 3 + j] + (Pp[i * 3 + 3 + j] - Pp[i * 3 + j]) * k); if (plan && Pp === plan.P) { const u = ease(clamp((tt - (plan.t - .25)) / .25, 0, 1)); if (plan.fix) q = qm(qa(plan.fix[0], plan.fix[1] * u), q); p[1] += (FLATY(R) - p[1]) * u; const c = ease(clamp((tt - plan.c0) / (plan.c1 - plan.c0), 0, 1)); if (c) { q = qm(qa([0, 1, 0], plan.yaw * c), q); p[0] += plan.shift[0] * c; p[2] += plan.shift[2] * c; } } if (Sx) q = qm(q, Sx); B.put(p, q); return q; };
    const end = () => { if (done) return; done = true; if (!plan) lock(); let q; if (plan) q = show(plan.P, plan.Q, plan.t, plan.S, plan.n); else { const d = (F.zone.near + R + F.zone.far) / 2; q = pose(o.n, 0); B.put([0, FLATY(R), -d], q); log.bail = 1; } log.got = facing(q, plan ? plan.eye : [0, Math.sin(READ), Math.cos(READ)])[0]; log.t = ms; log.sim = plan ? plan.t : 0; log.near = plan ? plan.near : [o.n]; B.face(o.n); o.beat('settle', {n: o.n, at: B.at2()}); res(o.n); };
    return {promise: pr, get done() { return done; }, skip: end, step(dt) { if (done) return; if (o.still || ms > 4) return end(); ms += dt; const c0 = performance.now(); if (!plan) { S.step(3.5, 220); const nx = t + dt; if (nx >= hitAt) { lock(); if (!plan) return end(); B.kick(.5); } } 
      t += dt * (plan ? plan.rate[Math.min(plan.n - 1, Math.floor(t * HZ / REC))] : 1); const q = plan ? show(plan.P, plan.Q, t, plan.S, plan.n) : show(P0, Q0, t, null, first.n); if (log.q) log.w.push(ang(log.q, q) / dt * 57.3, dt); log.last = log.q ? ang(log.q, q) * 57.3 : 0; log.q = q; log.d.push(performance.now() - c0);
      const H = (plan || first).hit; while (idx < H.length && H[idx][0] <= t) { const v = clamp(H[idx][1] / 26, .06, 1); if (H[idx][0] > .05) { log.hits.push(ms); B.kick(.25 + v * .75); o.beat('bounce', {i: hi++, v, wall: H[idx][2] > 0}); } idx++; }
      if (plan && !slow && t >= plan.slowAt) { slow = 1; log.slow = ms; o.beat('slow', {near: plan.near}); } if (plan && o.n === 20 && o.big20 && t > plan.t - .13) { B.face(20); B.want('cr', 1, 30); } if (plan && t >= plan.t) end(); }};
  }

  const rests = new Set();   // 场上还放着别的骰子时，别停到人家身上
  function make(X, {D, hidden, luck: luck0}) {
    X.spawn(D, 20, 0); const t = X.toy, R = RAD, n0 = 20, B = body(X, R, n0); B.U.own.value = 1; X.sc.remove(t.m); t.m = B.m; X.sc.add(B.m); X.add(B.gr); t.sh.visible = false; t.r = FLATY(R); t.run = 0; t.home = X.ahead(D, 0);
    let mode = '', act = null, vel = X.V(0, 0, 0), w = [0, 0, 0], held = 0, hot = 0, ext = null, vy = 0, y = 0, sway = [0, 0], tm = 0, crit = 0, off = false; const home = [0, FLATY(R), -D]; B.put(home, pose(n0, 0)); const G = [0, 0, 0];
    if (hidden) B.m.visible = false; else if (!X.still()) { y = 9; vy = 0; mode = 'drop'; }
    let turn = null; if (luck0) { B.setLuck(luck0, {ms: 0}); B.put(home, capPose(0)); }
    const o = {
      get pos() { return B.m.position; }, get r() { return FLATY(R); }, get home() { return X.toy ? X.toy.home : t.home; }, get log() { return B.log; }, body: B,
      show() { B.m.visible = true; if (X.still()) return; y = 1.3; vy = 0; mode = 'drop'; B.kick(.8); },   // 从故事里飞进来落地
      slosh(x, y) { B.slosh(x, y); },
      spin(dx, dy) { w[1] += dx * .30; w[0] += dy * .30; const l = Math.hypot(...w); if (l > 13) w = w.map(q => q * 13 / l); },
      /* 拎着：像用一根有劲的皮筋吊着，手先走、骰子后到，停手还会晃两下；里面的光随力气和时间升起来 */
      carry([q, h], dt) { mode = 'held'; const m = B.m.position, K = 190, C = 19, N = Math.max(1, Math.ceil(dt / .008)), s = dt / N, a0 = vel.clone(); for (let i = 0; i < N; i++) { vel.x += ((q[0] - m.x) * K - vel.x * C) * s; vel.y += ((h - m.y) * K - vel.y * C) * s; vel.z += ((q[1] - m.z) * K - vel.z * C) * s; m.x += vel.x * s; m.y += vel.y * s; m.z += vel.z * s; } if (m.y < FLATY(R)) { m.y = FLATY(R); vel.y = Math.max(0, vel.y); } const yaw = X.yaw(), ax = (vel.x - a0.x) * Math.cos(yaw) - (vel.z - a0.z) * Math.sin(yaw), ay = vel.y - a0.y; w[2] -= ax * .35; w[0] -= ay * .22; held += dt; const sp = vel.length(); hot += (clamp(.62 * (1 - Math.exp(-held / 1.1)) + clamp(sp / 34, 0, 1) * .55, 0, 1) - hot) * (1 - Math.exp(-dt * 7)); },
      /* v = 甩出去的速度 [横, 竖]（像素/毫秒），没有就是点一下；n = 要停在几。onBeat：throw / bounce / slow / settle */
      throw(v, n, onBeat, q) { held = 0; mode = 'roll'; B.light(false); B.tint(null); B.tex(null); B.want('heat', .78, 22); B.kick(1); hot = 0; const beat = onBeat || (() => {}); act = rollBody(X, B, {v, n, tense: q && q.tense, beat: (k, d) => { if (k === 'slow') B.want('heat', .5, 3); beat(k, d); }, field: field(X, {far: (9.6 - 1.4) * X.f() / Math.max(20, X.Y(.655) - X.hz())}), avoid: [...rests].filter(q => q.X === X).map(q => { const a = q.at(); return {x: a.x - X.W() / 2, y: a.y - X.hz(), r: a.r + 52}; }), still: X.still(), big20: 1}); crit = n === 20 ? 1 : 0; return act.promise.then(q => { mode = 'rest'; ext = null; B.light(true, X.still()); if (crit) B.want('cr', 1, 60); return q; }); },
      skip() { if (act) act.skip(); },   // 点一下快进：直接到落定，朝向和数字都对
      /* 拎起来又放下：落回原处，转回正面 */
      drop() { mode = 'drop'; held = 0; hot = 0; y = Math.max(.01, B.m.position.y - FLATY(R)); vy = 0; vel.set(0, 0, 0); w = [0, 0, 0]; },
      /* 幸运 n 颗（0～5）。{ms} 多久变完，{burn} 一次烧光 */
      luck(n, q) { return B.setLuck(n, q); },
      /* 原地转身：1～4 把那一面朝人，5 是五瓣围成的那朵朝人，0 转回 20。转到一半再叫，就从那儿接着转 */
      turn(n, q) { n = clamp(Math.round(+n || 0), 0, 5); if (act || mode === 'held' || mode === 'roll') return Promise.resolve(n); const p = toL(X, B.m.position.toArray()), az = Math.atan2(-p[0], -p[2]), b = qm(yq(X), n === 5 ? capPose(az) : pose(n || 20, az)); if (mode === 'rest') { B.light(false); B.tint(null); B.tex(null); mode = ''; } B.face(n || 20); if (turn) turn.res(); if (X.still()) { B.m.quaternion.set(...b); turn = null; return Promise.resolve(n); } return new Promise(res => { turn = {a: B.m.quaternion.toArray(), b, t: 0, d: Math.max(.08, (q && q.ms || 320) / 1000), res: () => res(n)}; }); },
      glow(k) { if (k === 'luck') { /* 翻盘那一刻叫：灰不超过 150 毫秒，金和地上的光一起亮 */ const st = X.still(), up = () => { B.want('ash', 0, 18); B.tint(B.k.lglow, 340); B.want('gold', 1, 14); B.want('lw', 1, 12); B.want('gild', 1, 12); B.want('lit', 1, 14); B.want('fill', 1, 12); B.want('heat', .5, 12); B.want('sm', .85, 12); B.kick(1); B.at(900, () => { B.want('heat', .32, 2); B.want('sm', .6, 2); }); }; B.clear(); if (st) return up(); B.want('ash', .9, 26); B.want('lit', .5, 20); B.want('fill', 0, 24); B.want('heat', 0, 24); B.want('sm', 0, 24); B.at(120, up); return; }
        B.want('ash', 0, 16); B.want('lw', 0, 8); B.want('gild', k === 'crit' || k == null ? 1 : .1, 7); const c = k === 'crit' || k === true && crit ? B.k.crit : k === true ? B.k.ok : k === false ? B.k.no : null; B.tint(c, k === false ? 900 : 560); if (c === B.k.crit && !X.still()) B.U.sw.value = .01; if (k == null) return; B.kick(k ? 1 : .35); B.want('lit', 1, 9); B.want('gold', c === B.k.crit ? 1 : 0); B.want('fill', k ? .9 : .45, 5); B.want('heat', k ? .34 : .12, 4); B.want('sm', k ? .7 : .28, 4); },
      face(a, q) { if (a == null) return B.morph(String(B.num), q && q.ms); return B.morph(a, q && q.ms); },
      heat(k) { ext = k == null ? null : clamp(k, 0, 1); },
      at() { return B.at2(); },
      reset() { B.clear(); B.light(false); B.tint(null); B.tex(null); crit = 0; ext = null; mode = 'rest'; },
      step(dt) { if (off) return; tm += dt; const m = B.m; if (act) { act.step(dt); if (act.done) act = null; }
        let up = 0; if (turn) { turn.t += dt / turn.d; const u = ease(clamp(turn.t, 0, 1)), {a, b} = turn, s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; if (mode === 'held' || mode === 'roll') { const q = turn; turn = null; q.res(); } else { m.quaternion.set(...qn(a.map((v, i) => v + (b[i] * s - v) * u))); const lo = Math.min(...VX.map(v => qv(m.quaternion.toArray(), v)[1])); up = -lo * R - FLATY(R); if (mode === '') m.position.y = FLATY(R) + up; if (u >= 1) { const q = turn; turn = null; q.res(); } } }
        if (mode === 'drop') { vy -= 62 * dt; y += vy * dt; if (y <= 0) { y = 0; if (vy < -5) { B.kick(clamp(-vy / 24, .2, 1)); vy *= -.34; } else { vy = 0; mode = ''; } } m.position.y = FLATY(R) + y + up; const hw = toW(X, home), k = 1 - Math.exp(-dt * 12); m.position.x += (hw[0] - m.position.x) * k; m.position.z += (hw[2] - m.position.z) * k; }
        if (mode === 'held') { const l = Math.hypot(...w); if (l > .01) { const q = qm(yq(X), qm(qa(nrm(w), l * dt), qm(qi(yq(X)), m.quaternion.toArray()))); m.quaternion.set(...qn(q)); } w = w.map(q => q * Math.exp(-dt * 2.4)); B.want('heat', .10 + .30 * Math.max(ext || 0, hot), 12); B.want('sm', .22 * Math.max(ext || 0, hot), 10); }
        else if (mode === '' ) { B.want('heat', Math.max(ext || 0, .10 + .05 * Math.sin(tm * 1.9)), 4); }
        B.tick(dt); },
      free() { if (off) return; off = true; B.free(); }
    };
    B.tick(.001); return o;
  }

  /* 静止放在地上的一颗：阿蓬的那颗。自己走自己的钟，不用谁叫它。
     glow：null 平常亮着，true 绿，false 红，'off' 熄下去；heat 再亮一点；hop 蹦一下；roll(n) 原地滚出一个新数 */
  function rest(X, {n, d, x, scale, off: dark}) {
    const R = RAD * (scale || 1), B = body(X, R, n), h = [x || 0, FLATY(R), -d]; X.add(B.m); X.add(B.gr); let raf = 0, on = true, lt = performance.now(), y = 0, vy = 0, act = null, hot = 0, tm = Math.random() * 9, num = n; const stand = q => { B.put([h[0], h[1], h[2]], pose(q, Math.atan2(-h[0], -h[2]))); }; stand(B.num); B.light(!dark, true);
    const f = now => { if (!on) return; raf = requestAnimationFrame(f); if (!B.m.parent) { if (now - lt > 1500) return o.free(); return; } const dt = clamp((now - lt) / 1000, .001, .05); lt = now; tm += dt; if (act) { act.step(dt); if (act.done) act = null; } else if (y > 0 || vy > 0) { vy -= 62 * dt; y += vy * dt; if (y <= 0) { y = 0; B.kick(clamp(-vy / 20, .1, .8)); vy = vy < -5 ? vy * -.34 : 0; } B.m.position.y = h[1] + y; } if (hot) B.kick(hot * .5); B.tick(dt); };
    const o = {X, get n() { return num; }, body: B, at: () => B.at2(), glow(s) { if (s === 'off') { B.want('lit', .3, 4); B.want('fill', .1, 4); B.want('sm', .1, 4); B.want('heat', .06, 4); return; } B.light(true, true); B.tint(s === true ? B.k.ok : s === false ? B.k.no : s === 'crit' ? B.k.crit : null, 620); if (s != null) B.kick(.8); }, heat(k) { hot = clamp(k || 0, 0, 1); }, hop(v) { vy = v || 9; y = Math.max(y, .001); B.kick(.35); },
      roll(q) { if (q == null) q = 1 + Math.floor(Math.random() * 20); const big = +q > 20, k = big ? 20 : +q; B.light(false); B.tint(null); B.tex(null); B.want('heat', .4, 8); const F = field(X, {near: d - 3.2 * R, far: d + 1.6 * R}); F.walls[0] = [1, 0, h[0] - 2.6 * R]; F.walls[1] = [-1, 0, -h[0] - 2.6 * R]; act = rollBody(X, B, {n: k, beat: () => {}, field: F, still: X.still(), len: 1.3, launch: (p, r) => ({power: .4, v: [(r() - .5) * 5, 15 * Math.sqrt(R / RAD), (r() - .5) * 4], w: [(r() - .5) * 26, (r() - .5) * 10, (r() - .5) * 26]})}); return act.promise.then(() => { num = q; const p = toL(X, B.m.position.toArray()); h[0] = p[0]; h[2] = p[2]; if (big) B.tex(String(q)); B.light(true); return q; }); },
      free() { if (!on) return; on = false; rests.delete(o); cancelAnimationFrame(raf); if (B.m.parent) X.del(B.m); if (B.gr.parent) X.del(B.gr); B.free(); }};
    rests.add(o); B.tick(.001); raf = requestAnimationFrame(f); return o;
  }
  /* ---------- 骰子的光染到阿蓬身上 ----------
     两盏灯：你那颗、它那颗。每一处毛按自己离灯多远、朝不朝灯算，灯走到哪儿，亮就跟到哪儿；颜色和多亮都直接读那颗骰子，不另外定。
     毛有厚薄：轮廓鼓起来，一缕一缕的明暗当成高低，所以照出来是毛，不是盖一层色。 */
  const DYE_FS = `precision highp float;varying vec2 u;varying vec3 w;uniform sampler2D pet;uniform vec3 p1,p2,c1,c2,rt,nm;uniform float k1,k2,amb;
  float lu(vec2 q){vec4 t=texture2D(pet,q);return dot(t.rgb,vec3(.3,.59,.11))*t.a;}
  vec3 lamp(vec3 P,vec3 c,float k,vec3 n,vec3 tx,float l,float ed,float R){vec3 v=P-w,d=vec3(dot(v,rt),v.y,dot(v,nm));float r=length(d);d/=max(r,.01);float wr=clamp((dot(n,d)+.18)/1.18,0.,1.);float at=1./(1.+pow(r/R,3.4))*exp(-max(0.,w.y-P.y-1.2)/HH);float side=max(0.,dot(normalize(n.xy+1e-4),normalize(d.xy+1e-4)))*ed;return c*k*at*(wr*wr*(tx*.95+vec3(l)*.75+.05)+side*(.45+l)*1.1);}
  void main(){vec4 t=texture2D(pet,u);if(t.a<.12)discard;vec2 e=vec2(.00446,.00454),b=vec2(.0386,.0390);float l=lu(u);
    vec2 g=vec2(lu(u+vec2(e.x,0.))-lu(u-vec2(e.x,0.)),lu(u+vec2(0.,e.y))-lu(u-vec2(0.,e.y)));vec2 a=vec2(texture2D(pet,u+vec2(b.x,0.)).a-texture2D(pet,u-vec2(b.x,0.)).a,texture2D(pet,u+vec2(0.,b.y)).a-texture2D(pet,u-vec2(0.,b.y)).a);
    vec3 n=normalize(vec3(-a*1.05-g*2.6,.62));float ed=clamp(length(a),0.,1.);vec3 o1=lamp(p1,c1,k1,n,t.rgb,l,ed,RR1),o=o1+lamp(p2,c2,k2,n,t.rgb,l,ed,RR2);o*=.45+1.*smoothstep(.05,.6,l);o=.78*(1.-exp(-o*.95));float om=max(o.r,max(o.g,o.b)),hue=clamp((length(c1-vec3(1.,.48,.16))-.05)*3.6,0.,1.)*smoothstep(.0,.55,max(o1.r,max(o1.g,o1.b)));gl_FragColor=vec4(o*t.a,clamp(amb*(1.-clamp(om*1.6,0.,1.))+mix(.50,.74,step(.9,c1.r)*step(c1.g,.4))*hue,0.,.8)*t.a);}`;
  function dye(X, mine, hers) {
    const T = X.T3; let pet = null; X.sc.traverse(o => { if (o.isMesh && o.material && o.material.map && o.material.map.image === X.act.cv && o.renderOrder === 10) pet = o; }); if (!pet) return null; const v = () => ({value: X.V(0, 0, 0)}), U = {pet: {value: pet.material.map}, p1: v(), p2: v(), c1: {value: new T.Color()}, c2: {value: new T.Color()}, k1: {value: 0}, k2: {value: 0}, amb: {value: X.G.t < 3 && new T.Color(X.G.g2).getHSL({}).l > .5 ? .06 : .26}, rt: v(), nm: v()};
    const m = new T.Mesh(pet.geometry, new T.ShaderMaterial({uniforms: U, vertexShader: 'varying vec2 u;varying vec3 w;void main(){u=uv;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}', fragmentShader: DYE_FS.replace('HH', '2.3').replace('RR1', '9.5').replace('RR2', '4.4'), side: T.DoubleSide, transparent: true, depthWrite: false, depthTest: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor})); m.renderOrder = 10.6; m.frustumCulled = false; pet.add(m);
    const pull = (b, p, c, k, g) => { if (!b || !b.m.parent || !b.m.visible) { k.value *= .8; return; } const q = b.light1; p.value.copy(b.m.position); c.value.copy(q.c.value); const x = Math.max(c.value.r, c.value.g, c.value.b, .01); c.value.multiplyScalar(1 / x); const near = Math.min(1, Math.hypot(b.m.position.x - pet.parent.position.x, b.m.position.z - pet.parent.position.z) / 13); k.value = q.k.value * g * (c.value.r > .9 && c.value.g < .4 ? 1.7 : 1) * (.35 + .65 * near) / (.5 + .7 * (.3 * c.value.r + .59 * c.value.g + .11 * c.value.b)) * clamp(b.m.scale.x / b.R, 0, 1); };
    m.onBeforeRender = () => { pull(mine, U.p1, U.c1, U.k1, 4.5); pull(hers, U.p2, U.c2, U.k2, 2.4); const e = m.matrixWorld.elements, s = Math.hypot(e[0], e[1], e[2]) || 1; U.rt.value.set(e[0] / s, 0, e[2] / s); const z = Math.hypot(e[8], e[10]) || 1; U.nm.value.set(e[8] / z, 0, e[10] / z); };
    return {U, free() { m.parent && m.parent.remove(m); m.material.dispose(); }};
  }
  return {make, rest, dye, _: {rollBody, capPose, sim, seek, judge, launch, field, pose, facing, rng, PLAN, NUMF, FC, INR, RAD, BUF, qm, qv}};
})();

/* 分出高下之后的那一下。【输赢组】dice.js 在点数算完以后叫一次，等它演完再往下走。
   WIN.play({X, die, rival, pm, el, say, later, ok, n, total, need, crit, kind:'first'|'mid'|'end', again}) → Promise

   一条规则，输赢共用：你那颗骰子里的光，沿着地面朝阿蓬那颗走，要够到几就有几格，掷出几点亮几格。
   够到了 → 压灭它，全场暗到底，停一口气，光从你那颗里放开，照到它、照到地、照到整个画面。
   没够到 → 光走到哪儿停在哪儿，断在那儿不退，前面差几点就空着几格。
   压线 → 刚好碰上，两颗一起亮。大胜 → 冲过去，在它那颗后面溅开，它那颗灭成一块黑。
   所以关掉颜色也分得出：断没断、它那颗亮没亮、后面有没有溅开。不写字。
   四套主题同一条规则，光碰到的东西不同：星尘推开的是尘，纸本是一层层剪开的纸，末世是掀起来的雪，城市是一块块亮起来的石板。 */
const WIN = (() => {
  /* 毫秒。根据：
     Peggle 最后一颗（实机录像逐帧量）：凑近 500 → 几乎不动 200 → 放开；那一瞬画面变化是静的时候的 16 倍。凑近和静照它的比例缩，因为我们一局要看三次。
     定格 stop：Celeste 公开源码冲刺 50、被炸开 100；Vlambeer 讲的是 20 上下。险胜和 20 用上限，大胜用下限。
     run 光走前面那些格；last 最后两格各走多久（险胜才慢，悬念只给悬的那一局）；still 压灭以后的静；stop 放开第一帧定住。 */
  const TIME = {
    edge: {run: 420, last: 230, still: 260, stop: 90},   // 赢 0～1 点
    win: {run: 380, last: 90, still: 170, stop: 60},     // 赢 2～5 点
    big: {run: 300, last: 0, still: 110, stop: 50},      // 赢 6 点以上：不卖关子
    crit: {run: 170, last: 0, still: 430, stop: 100},    // 掷出 20：一下到头，静得最久
    near: {run: 420, last: 230, reach: 460, ebb: 620},   // 差 1～2 点：伸过去够，够不着，退
    far: {run: 380, last: 0, reach: 90, ebb: 760},       // 差得多：走到哪儿算哪儿
    lucky: {run: 280, last: 0, lose: 260, pull: 320, still: 200, stop: 110}   // 落在幸运面：dice.js 已经演了 900 的「要输了」。这里光只走得动几格就灭（lose），然后 pull：它那颗的光一格一格倒着被吸回来
  };
  /* 放开以后留多久，随时点一下就往下走。先看是哪一场，再看差几点。
     LIMIT：从骰子落定到能点，一共不超过这么久。前面算加成用掉多少，后面就少留多少，分量靠峰值和前面那口静，不靠拖。 */
  const TAIL = {first: {edge: 1625, win: 1270, big: 880, crit: 2015, near: 1250, far: 1150, lucky: 1700}, mid: {edge: 1380, win: 1150, big: 960, crit: 1850, near: 880, far: 880, lucky: 1600}, end: {edge: 2150, win: 1700, big: 1300, crit: 2500, near: 1500, far: 1750, lucky: 2000}}, PACE = {first: 1, mid: .74, end: .86}, LIMIT = 3850, AGAIN = 950, STILL = 1700;   // 减弱动态时画面不动，但要留够看清差几格的时间
  const LOUD = {first: .72, mid: .9, end: 1.12}, GROW = {edge: 1.12, win: .92, big: .86, crit: 1.3, lucky: 1.1}, ZOOM = {edge: 1.17, win: 1.08, big: 1, crit: 1.24, lucky: 1.2, near: 1.13, far: 1.02};
  const SPREAD = 620, FAR = 150;                         // 光从骰子走到天边要多久、多远；离得越远走得越快，屏幕上看是匀的

  const LOOK = {stardust: {k: 0, a: '#f1fff6', f: '#6df0a8'}, paper: {k: 1, a: '#fff2c4', f: '#59b873'}, survival: {k: 2, a: '#ffe9b4', f: '#ffc766'}, cyber: {k: 3, a: '#d9ffe6', f: '#27e08a'}}, HERS = '#ffdf9a', GOLD = ['#ffe3a0', '#ffb21c'];   // 金：亮处和本色。四套主题都用这一对
  const look = () => LOOK[ph().dataset.look] || LOOK.stardust, sm = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, out = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3), lum = c => .3 * c.r + .59 * c.g + .11 * c.b;

  const NOISE = 'float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}float grain(vec2 p,float s,float th){vec2 z=floor(p/s),f=fract(p/s)-.5-.5*(vec2(H(z+5.),H(z+9.))-.5);return step(th,H(z))*smoothstep(.34,.12,length(f))*(.45+.55*H(z+2.));}float gon(vec2 q,float n,float r){float a=atan(q.y,q.x)+r,s=6.2832/n;return length(q)*cos(mod(a,s)-s*.5);}vec3 vor(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.,e=9.,h=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y)),o=vec2(H(i+g),H(i+g+17.));float d=length(g+o-f);if(d<a){e=b;b=a;a=d;h=H(i+g+5.);}else if(d<b){e=b;b=d;}else if(d<e)e=d;}return vec3(b-a,h,e-a);}';
  const UNI = 'uniform float dim,ka,kb,t,R,lit,glo,gain,cut,au,aR,aP,full;uniform int look;uniform vec3 A,B,cA,cF,cB;';
  /* 每种材料自己决定光照到哪儿：返回 x 亮度，y 光头那一线 */
  const FRONT = `
  float since(float d){return t-${(SPREAD / 1000).toFixed(3)}*pow(max(d,.001)/${FAR}.,.4545);}
  vec2 front(vec2 q,float d,vec2 cell,float cd){
    if(R<=0.)return vec2(0.);
    if(look==1){float l=0.,e=0.;for(int i=0;i<4;i++){float f=float(i),r=R*(1.-.21*f),g=gon(q,9.+f*2.,f*1.7+.4)*1.04-r;l+=.25*step(g,0.);e=max(e,step(0.,g)*exp(-g/max(.35,r*.045))*(1.-.18*f));}return vec2(l,-e);}
    if(look==2){float g=(d-R)/max(1.2,R*.07);float s=since(d);return vec2(1.-smoothstep(-1.2,.2,g),exp(-g*g)*exp(-max(s,0.)*2.));}
    if(look==3){float s=since(cd)-H(cell+3.)*.13,b=s<0.?0.:s<.05?1.:s<.10?.12:s<.15?.8:s<.19?.3:1.;return vec2(b,s<0.?0.:exp(-s*7.));}
    return vec2(1.-smoothstep(R*.8,R,d),0.);}`;

  /* 地：暗下去、亮起来、阿蓬被照出来的影子 */
  const GROUND_FS = `precision highp float;varying vec3 w;${UNI}uniform vec3 P;uniform vec2 pn,psz;uniform float pft,hL,rb,pf;uniform sampler2D pet;${NOISE}${FRONT}
  float shade(vec2 p){vec2 v=p-A.xz;float k=dot(v,pn),s=dot(P.xz-A.xz,pn)/(abs(k)<.001?.001:k),o=0.;if(s>0.&&s<1.){vec2 q=A.xz+v*s;float u=dot(q-P.xz,vec2(-pn.y,pn.x))/psz.x*pf+.5,y=(hL*(1.-s)-P.y)/psz.y+pft;if(u>0.&&u<1.&&y>0.&&y<1.)o=texture2D(pet,vec2(u,y),2.+4.*(1.-s)).a*smoothstep(0.,.1,u)*smoothstep(1.,.9,u)*smoothstep(1.,.96,s)*exp(-(1.-s)*max(length(v),1.)*.022);}
    float l=dot(v,v),z=clamp(dot(B.xz-A.xz,v)/max(l,.01),0.,1.);if(z>0.&&z<.995&&hL*(1.-z)<rb*2.)o=max(o,1.-smoothstep(rb*.6,rb*1.1,length(A.xz+v*z-B.xz)));return o;}
  void main(){vec2 p=w.xz,q=p-A.xz;float d=length(q),far=1.-smoothstep(70.,200.,d);
    float r=floor(p.y/3.);vec2 br=vec2(p.x/4.5+mod(r,2.)*.5,p.y/3.),ce=vec2(floor(br.x),r);vec2 cc=vec2((ce.x+.5-mod(r,2.)*.5)*4.5,(r+.5)*3.);
    vec2 f=front(q,d,ce,distance(cc,A.xz));float cd=length(w-cameraPosition),near=1.-smoothstep(26.,72.,cd),on=f.x*lit,fall=1./(1.+d*d*(look==0?.011:look==2?.003:.0016)),sh=shade(p)*.8*near;
    float gr=1.;if(look==2)gr=.8+.45*N(p*1.7);if(look==3){vec2 e=abs(fract(br)-.5);gr=(.7+.5*H(ce))*(1.-.75*smoothstep(.455,.49,max(e.x*.985,e.y)))*(.75+.5*N(vec2(p.x*3.,p.y*.35)));}
    float a0=ka*exp(-d*d/26.),db=distance(p,B.xz),b0=kb*exp(-db*db/30.);
    /* 亮只留在骰子脚边和光走过的那一段，往外很快暗下去；放开那一下扫过去的亮四分之一秒就退干净 */
    vec2 sg=B.xz-A.xz;float sk=clamp(dot(q,sg)/max(dot(sg,sg),.01),0.,1.),ds=length((q-sg*sk)*vec2(1.,.8)),lane=exp(-ds*ds/5.)*.5+exp(-d*d/13.)*.5,sweep=exp(-max(t,0.)*13.);
    float L=(on*near*(1.-sh)*mix(lane,fall,.35*sweep)+a0*.9);
    float dk=dim*(1.-clamp(on*(1.-sh)+a0+b0,0.,1.));if(look==1&&f.y<0.)dk+=.34*-f.y*lit;dk+=sh*on*.42;
    vec3 c=cA*L*gain*gr+cF*max(f.y,0.)*lit*(look==3?.5:.85)*far*(.25+.75*near)+cB*b0*gain*.8;
    if(look==2)c+=vec3(1.,.96,.85)*on*smoothstep(.5,.15,length(fract(p*7.)-.5))*step(.992,H(floor(p*7.)))*(.4+.6*sin(t*9.+H(floor(p*7.)+3.)*40.))*step(d,34.)*.7;
    /* 幸运：平常亮的是面，这回亮的是缝。砖缝、纸的折痕、冰下的裂、尘连成的线，从你那颗往外一段一段通上金 */
    float cv=0.;if(au>.001){vec3 v;float px=max(cd,6.)*.00125;if(look==3){vec2 e=.5-abs(fract(br)-.5);v=vec3(min(e.x*4.5,e.y*3.),H(ce),9.);}else if(look==2){v=vor((p+vec2(N(p*.55),N(p*.55+9.))*2.4)/5.6);v.x*=2.8;}else{float z=look==1?7.5:5.2;v=vor(p/z);v.xz*=z*.5;}
      float gr=.45+1.1*N(p*1.3),wd=px*(look==0?.8:look==2?1.5*gr:1.25);
      float r1=aR-d-v.y*7.,on1=smoothstep(0.,2.5,r1),r2=aP-d-v.y*4.,hd=exp(-pow((r1-1.6)/2.2,2.))*step(0.,r1+1.)+1.1*exp(-pow(r2/2.6,2.)),ln=1.-smoothstep(wd*.5,wd*1.6,v.x),ha=exp(-v.x/(px*9.+.09));
      if(look==0){ln*=.62;ha=ha*.5+2.6*exp(-v.z*v.z/(px*px*34.+.012))+.6*exp(-v.z/(px*8.+.12));}else if(look==2)ha*=.7*gr;else if(look==1)ha*=.55;
      vec3 G=vec3(1.,.64,.12),W=vec3(1.,.93,.7);float nz=1.-smoothstep(34.,95.,cd),far=1./(1.+d*.022);c+=(mix(G,W,.35)*ln*1.15+G*ha*.34+mix(G,W,.6)*(ln*1.4+ha*.55)*hd+G*full*step(.66,v.y)*(.1+.16*exp(-v.x*1.6)+.5*exp(-pow(r2/9.,2.)))*smoothstep(2.,14.,r1))*on1*au*nz*far;dk*=1.-.8*clamp(ln*on1*au,0.,1.);cv=clamp((ln*1.2+ha*.55)*on1*au*nz,0.,1.);}
    c/=1.+.62*max(c,vec3(0.));float al=1.-smoothstep(200.,280.,cd);gl_FragColor=vec4(c*al,max(clamp(dk,0.,.92),cv)*al);}`;

  /* 天：在所有东西后面 */
  const SKY_FS = `precision highp float;varying vec2 v;uniform vec2 S,D;uniform float beams;${UNI}${NOISE}${FRONT}
  void main(){vec2 q=(v-D)*S*.5;float d=length(q)/S.x*60.,on;vec2 f;
    if(look==1){f=front(q/S.x*92.,d,vec2(0.),d);}else if(look==3){float c=floor(v.x*13.),h=H(vec2(c,4.));vec2 g=vec2(c,9.);f=front(q,d,g,26.+h*40.);f.x*=smoothstep(.95*h+.15,.0,(v.y-.28)/1.3)*.8;}else f=front(q,d,vec2(0.),d);
    on=f.x*lit;float fall=1./(1.+d*d*.0011),a=dim*(1.-clamp(on,0.,1.));if(look==1&&f.y<0.)a+=.3*-f.y*lit;
    vec3 c=cA*on*gain*fall*(look==0?.16:look==3?.3:.55)*exp(-max(t,0.)*13.);if(look==0){float g=(d-R*.62)/max(2.5,R*.16);c+=mix(cA,cF,.4)*exp(-g*g)*(grain(q,4.6,.62)+grain(q+91.,2.9,.7)*.7)*lit*1.5*exp(-t*.9);c+=cF*exp(-g*g*.5)*lit*.05*exp(-t*2.);}
    gl_FragColor=vec4(c,clamp(a,0.,.92));}`;
  /* 空气：骰子周围的光晕、放开那一下 */
  const AIR_FS = `precision highp float;varying vec2 v;uniform vec2 S,D;uniform float r,core,beams,spin,veil,rim,cr;${UNI}${NOISE}
  void main(){vec2 q=(v-D)*S*.5;float d=length(q),x=d/r;vec3 c=cA*core*(.62*exp(-x*x*.9)+.3*exp(-x*.85))*mix(1.,.16+.84*smoothstep(.55,1.05,x),rim)+mix(cA,cF,.25)*veil*exp(-d/S.x*2.3);c+=cr*core*(mix(cF,vec3(1.),.6)*1.5*exp(-max(x-1.05,0.)*3.2)+cF*.42*exp(-max(x-1.,0.)*.9));
    c*=cut;gl_FragColor=vec4(c/(1.+.55*c),0.);}`;
  /* 掷出 20：二十个面，一面一片光，从骰子里推出去。不做放射线。t 决定推多远，glo 决定还剩多亮 */
  const FAN_FS = `precision highp float;varying vec2 v;uniform vec2 S,D;uniform float beams,spin;${UNI}${NOISE}
  void main(){vec2 q=(v-D)*S*.5;float a=atan(q.y,q.x)/6.2832*20.+spin,k0=floor(a);vec3 c=vec3(0.);float dk=0.;
    for(int j=-1;j<=1;j++){float k=k0+float(j),m=mod(k,20.),h=H(vec2(m,2.)),h2=H(vec2(m,7.)),h3=H(vec2(m,12.)),g=(k+.5-spin)/20.*6.2832,ro=S.x*(.26+.92*fract(m*.618+h*.2))*(1.-exp(-beams*(2.6+2.2*h2)));vec2 u=vec2(cos(g),sin(g)),w=q-u*ro;
      float sz=ro*.105*(.75+.5*h3)+1.,d=gon(w,3.,-g+(h2-.5)*(1.+beams*1.4)+3.1416)-sz,b;
      if(look==1){b=step(d,0.)*(.62+.3*h);dk=max(dk,step(0.,d)*exp(-d/5.)*.3*glo);}
      else if(look==3){b=exp(-d*d/3.)*1.25+exp(-abs(d)/9.)*.3;}
      else if(look==0){b=exp(-d*d/14.)*(grain(w+m*37.,2.8,.12)*1.9+.16)+step(d,0.)*grain(w+m*17.,4.4,.45)*.75;}
      else{vec2 u2=vec2(-u.y,u.x);float sd=dot(w,u2)+dot(w,u)*(h-.5)*.7,ins=smoothstep(.7,-.7,d);b=ins*mix(.10,.34,smoothstep(-.6,.6,sd))+ins*exp(-abs(sd)/.8)*.35+exp(-d*d/1.6)*.85+exp(-max(d,0.)/5.)*.10;}
      c+=mix(cA,cF,.15+.4*h3)*b*(.55+.45*h);}
    gl_FragColor=vec4(c*glo*mix(1.,.62,step(.5,float(look))*step(float(look),2.5)),clamp(dk+(look==1||look==2?.0:0.),0.,1.));}`;
  /* 阿蓬：从你那颗的方向被照亮，暗的时候跟着暗 */
  const PET_FS = `precision highp float;varying vec2 u;uniform sampler2D pet;uniform vec2 dir;uniform float on,hers;${UNI}
  void main(){float a=texture2D(pet,u).a;if(a<.12)discard;vec3 c=texture2D(pet,u).rgb;vec2 q=(u*560.-vec2(40.,26.))/vec2(480.,508.);float g=clamp(.55+dot(q-.5,dir)*.9,0.,1.25),e=a-texture2D(pet,u+dir*vec2(.01886,.01996)).a,h=clamp(1.1-length(q-vec2(.5+dir.x*.42,.08))*1.5,0.,1.);
    float k=clamp(on*g+hers*h,0.,1.);gl_FragColor=vec4((c*(cA*on*g*.5+cB*hers*h*.5)+mix(cA,cF,.4)*max(e,0.)*on*.75)*a,dim*(1.-k)*a);}`;
  /* 一格一格 */
  const STEP_VS = 'attribute vec3 c;attribute vec2 k;attribute float i;uniform float sz,fl,pxk,tot,ember,need;varying vec2 u;varying float n;uniform float yaw;void main(){u=k;n=i;vec4 q;float sz0=sz*(1.+.22*ember*step(tot,i+.5));if(fl>.5||i>need-.5){vec4 e=viewMatrix*vec4(c,1.);e.xy+=k*sz0*(-e.z)*pxk;q=e;}else{float D=distance(c.xz,cameraPosition.xz),s=sz0*D*pxk;vec2 r=vec2(cos(yaw),sin(yaw)),f=vec2(sin(yaw),-cos(yaw));vec2 o=r*k.x*s+f*k.y*s*1.55;q=viewMatrix*vec4(c.x+o.x,c.y,c.z+o.y,1.);}gl_Position=projectionMatrix*q;}';
  /* 亮的是实心，没走到的是空心：关掉颜色，看实和空就知道走了几格、差几格。底是浅的，外面压一圈深边 */
  const STEP_FS = `precision highp float;varying vec2 u;varying float n;uniform float head,tot,op,ember,t,bright,bk,cnt,pale,need;uniform int look;uniform vec3 cA,cF,cX,cU;
  float shp(vec2 p){return look==1?max(abs(p.x)*.9+abs(p.y)*.5,abs(p.y))/.60:look==3?max(abs(p.x)*.80,abs(p.y))/.56:length(p)/.60;}
  void main(){float d=length(u),l=max(clamp(head-n,0.,1.),clamp(n+1.-(cnt-bk),0.,1.)*step(.001,bk)*step(n,need-.5)),m=step(tot,n+.5)*step(n,need-.5)*ember,q=shp(u),aa=max(fwidth(q),.02),past=step(need-.5,n);
    float on=smoothstep(1.+aa,1.-aa,q*mix(1.,1.12,past)),ring=smoothstep(1.+aa,1.-aa,q)*smoothstep(.60-aa,.60+aa,q),h=exp(-d*d*3.);
    float hot=max(exp(-pow(max(head-n-1.,0.),2.)*.12)*step(n,head),bk>0.?exp(-pow(max(n-(cnt-bk),0.),2.)*.08):0.);
    vec3 e=mix(cU,cX,.30*m);float a=ring*(1.-l)*mix(.46,.95+.05*sin(t*3.+n),m)*(1.-past);vec3 o=e*a;a=max(a,smoothstep(1.3+aa,1.3-aa,q)*(1.-l)*(1.-past)*(1.-pale)*.62);
    vec3 hc=mix(mix(mix(cA,cF,.18),vec3(1.),.45*hot),cF*.30,pale);float eg=smoothstep(1.35+aa,1.35-aa,q)*l*(1.-pale);o=mix(o,cF*.16,eg*(.55+.4*pale)*(1.-on));a=max(a,eg*(.55+.4*pale));o=mix(o,hc*mix(mix(.62,1.,clamp(bright,0.,1.)),1.,pale),on*l);a=max(a,on*l);o+=cF*h*l*bright*(.30+.45*hot)*(1.-on)*(1.-.8*pale);
    gl_FragColor=vec4(o*op,clamp(a,0.,1.)*op);}`;
  /* 尘和雪 */
  const DUST_VS = `attribute vec3 dir;attribute vec4 q;uniform float t,Rm,px,cr;uniform int look;uniform vec3 A;varying float o;varying float h;void main(){vec3 p;float s;h=q.x;
    if(look==2){float r=3.+q.x*46.,b=${(SPREAD / 1000).toFixed(3)}*pow(r/${FAR}.,.4545),k=t-b-q.y*.05,g=13.;float v=(4.+7.*q.z)*(1.-q.x*.35);p=A+vec3(dir.x,0.,dir.z)*(r+(1.5+3.*q.w)*max(k,0.));p.y=.1+v*k-g*k*k*.5;o=step(0.,k)*step(0.,p.y)*smoothstep(0.,.05,k)*.95;s=.34+.5*q.w;}
    else{float e=1.-exp(-t*(1.6+2.6*q.y));p=A+dir*(2.+Rm*q.x*e)+vec3(sin(t*.5+q.w*6.),cos(t*.4+q.z*6.),0.)*.5*t*.3;o=smoothstep(0.,.04,t)*(.42+.58*exp(-t*1.4))*(.45+.55*sin(q.w*9.+t*5.));s=.16+.42*q.z*q.z;}
    vec4 m=viewMatrix*vec4(p,1.);gl_PointSize=clamp(s*px/max(.5,-m.z),1.5,26.);gl_Position=projectionMatrix*m;if(-m.z<4.)o*=.25;if(cr>.5){vec4 a=viewMatrix*vec4(A,1.);if(distance(m.xy/m.z,a.xy/a.z)<2.15/-a.z)o=0.;}}`;
  const DUST_FS = 'precision highp float;varying float o;varying float h;uniform vec3 cA,cF;uniform float amp;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(cA,cF,h*.6)*smoothstep(1.,.15,d)*o*amp,0.);}';

  let S = null;
  function stage(X) {
    if (S && S.X === X && S.live && !S.bye) return S; if (S) S.free();
    const T = X.T3, L = look(), sc = X.sc, C = c => new T.Color(c), v3 = () => new T.Vector3(), g1 = lum(C(X.G.g1)), pale = X.G.t === 3 ? 0 : sm(.3, .75, g1), U = {};
    const u = {dim: 0, ka: 0, kb: 0, t: 0, R: 0, lit: 0, glo: 0, au: 0, aR: 0, aP: 0, full: 0, gain: [.8, .2, .2, .85][X.G.t === 3 ? 0 : 1] * 1, cut: 1}; u.gain = X.G.t === 3 ? 1 : .62 - .57 * pale;
    Object.keys(u).forEach(k => { U[k] = {value: u[k]}; }); Object.assign(U, {look: {value: L.k}, A: {value: v3()}, B: {value: v3()}, cA: {value: C(L.a)}, cF: {value: C(L.f)}, cB: {value: C(HERS)}});
    const mix = {transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor}, all = [], mesh = (g, m, o) => { const q = new T.Mesh(g, m); q.renderOrder = o; q.frustumCulled = false; all.push(q); return q; };
    const pet = sc.children.map(q => q.children && q.children.find(m => m.material && m.material.map && m.material.map.image === X.act.cv)).find(Boolean), pt = pet && pet.material.map;
    const FULL = z => 'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,' + z + ',1.);}', quad = () => new T.PlaneGeometry(2, 2), scr = {S: {value: new T.Vector2(390, 844)}, D: {value: new T.Vector2()}, beams: {value: 0}, spin: {value: 0}, r: {value: 60}, core: {value: 0}, veil: {value: 0}, rim: {value: 1}, cr: {value: 0}};
    const sky = mesh(quad(), new T.ShaderMaterial({uniforms: {...U, ...scr}, vertexShader: FULL('.99999'), fragmentShader: SKY_FS, ...mix}), X.G.t === 3 ? -9 : -11); sc.add(sky);
    const Gu = {...U, P: {value: v3()}, pn: {value: new T.Vector2(0, 1)}, psz: {value: new T.Vector2(1, 1)}, pft: {value: 64 / 560}, hL: {value: 3}, rb: {value: 1.4}, pf: {value: 1}, pet: {value: pt}};
    if (X.G.t < 3) { const g = mesh(new T.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new T.ShaderMaterial({uniforms: Gu, vertexShader: 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}', fragmentShader: GROUND_FS, ...mix}), -3); g.position.y = .04; sc.add(g); S0(g); }
    function S0(g) { all.ground = g; }
    const Pu = {...U, pet: {value: pt}, dir: {value: new T.Vector2(.7, -.6)}, on: {value: 0}, hers: {value: 0}}, po = pet && mesh(pet.geometry, new T.ShaderMaterial({uniforms: Pu, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: PET_FS, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, ...mix}), 10.4); if (po) pet.add(po);
    const air = mesh(quad(), new T.ShaderMaterial({uniforms: {...U, ...scr}, vertexShader: FULL('0.'), fragmentShader: AIR_FS, depthTest: false, ...mix}), 41); sc.add(air);
    const fan = mesh(quad(), new T.ShaderMaterial({uniforms: {...U, ...scr}, vertexShader: FULL('.9999'), fragmentShader: FAN_FS, ...mix}), 9.5); sc.add(fan);
    /* 画布是透明的：光只加颜色、不加不透明度，浏览器往页面上叠的时候会算错，地上就掉出一圈黑弧。
       所以演的时候最后补一层：哪儿透，就补上页面本来的天空色。看着一样，整张画布却是实的。
       放开以后跟着暗场一起退（wane），后面的雨夜、星空、纸才回得来 */
    const solid = mesh(quad(), new T.ShaderMaterial({uniforms: {k: {value: 0}, c: {value: C((getComputedStyle(X.act.cv.isConnected ? X.act.cv : document.querySelector('.dz') || ph()).getPropertyValue('--sky') || '#0f0f10').trim())}}, vertexShader: FULL('0.'), fragmentShader: 'precision mediump float;uniform float k;uniform vec3 c;void main(){gl_FragColor=vec4(c*k,k);}', depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendSrc: T.OneMinusDstAlphaFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneMinusDstAlphaFactor, blendDstAlpha: T.OneFactor}), 99); sc.add(solid);
    const s = S = {solid: solid.material.uniforms.k, X, T, L, U, Gu, Pu, scr, pet, po, sky, air, fan, all, live: 1, C, pale, bub: null, z: 1, vz: 0, zt: 1, kick: 0, flip: 0, sag: 0, keys: [], act0: null, tick: null, steps: null, dust: null, busy: 0};
    const prev = sc.onBeforeRender, V4 = new T.Vector4(), M = new T.Matrix4(); let lt = performance.now();
    s.hook = function (r, scn, cam) { prev && prev.call(this, r, scn, cam); if (!s.live) return; const now = performance.now(), dt = clamp((now - lt) / 1000, .001, .05); lt = now;
      try { frame(s, now, dt, cam, V4, M); } catch (e) { s.free(); throw e; } }; sc.onBeforeRender = s.hook;
    s.free = () => { if (!s.live) return; s.live = 0; if (s.ink) s.ink.forEach(o => o[0].value.copy(o[1]));  if (sc.onBeforeRender === s.hook) sc.onBeforeRender = prev; all.forEach(q => { q.parent && q.parent.remove(q); q.material.dispose(); if (q !== po) q.geometry.dispose(); }); if (S === s) S = null; };
    return s;
  }
  /* 推近的时候骰子也别贴边：凑近多出来的那一截再往回让，外沿一直离屏边 24。正数往右，像素。小程序 run-win/engine/timeline.js 是同一条公式 */
  const EDGE = 26;
  function hold(X, z, fx, a) { if (!a || z <= 1) return 0; const W = X.W(), c = (fx + 1) / 2 * W, need = k => { const l = c + (a.x - a.r - c) * k, r = c + (a.x + a.r - c) * k; return l < EDGE ? EDGE - l : r > W - EDGE ? W - EDGE - r : 0; }; return need(z) - need(1); }
  /* 每画一帧之前走一次：谁在哪儿、照多亮、镜头凑多近 */
  function frame(s, now, dt, cam, V4, M) {
    const {X, U, Gu, Pu, scr, T} = s, toy = X.toy, W = X.W(), H = X.H(); s.tick && s.tick(now, dt); if (s.show && !s.bye) s.solid.value = Math.min(s.wane ? clamp(U.dim.value * 2.4 - .1, 0, 1) : 1, s.solid.value + dt * 7);
    if (toy) { const m = toy.m, k = clamp(m.scale.x / (s.k0 || (s.k0 = m.scale.x)), 0, 1) * (m.visible ? 1 : 0); s.alive = k; U.A.value.copy(m.position); if (toy.sh) toy.sh.material.opacity *= 1 - .8 * clamp(U.ka.value + U.lit.value, 0, 1); } else s.alive = 0;
    if (s.rv) { const q = s.rv; U.B.value.set(q[0], q[1], q[2]); if (s.walk || s.warm) { const b = s.body; if (b) { U.B.value.x = b.position.x; U.B.value.z = b.position.z; } } }
    /* 镜头：只在画布里推，字和按钮不动 */
    s.vz += ((s.zt - s.z) * 95 - s.vz * (s.zt > 1.001 ? 15 : 10)) * dt; s.z += s.vz * dt; s.kick += (0 - s.kick) * (1 - Math.exp(-dt * 11));
    if (Math.abs(s.z - 1) > .0005 || Math.abs(s.kick) > .0005) { const f = s.focus || [0, -.3], z = s.z; M.set(z, 0, 0, f[0] * (1 - z), 0, z, 0, f[1] * (1 - z) + s.kick, 0, 0, 1, 0, 0, 0, 0, 1); const q = toy && toy.m.visible && V4.set(toy.m.position.x, toy.m.position.y, toy.m.position.z, 1).applyMatrix4(cam.matrixWorldInverse), a = q && {r: toy.m.scale.x * X.f() / Math.hypot(q.x, q.y, q.z)}; if (a) { q.applyMatrix4(cam.projectionMatrix); a.x = (q.x / q.w + 1) / 2 * W; } M.elements[12] += hold(X, z, f[0], a) * 2 / W; cam.projectionMatrix.premultiply(M); }
    const c = V4.set(U.A.value.x, U.A.value.y, U.A.value.z, 1).applyMatrix4(cam.matrixWorldInverse), dz = -c.z; c.applyMatrix4(cam.projectionMatrix); scr.D.value.set(c.x / c.w, c.y / c.w); scr.S.value.set(W, H); scr.r.value = (toy ? toy.r : 1.8) * X.f() / dz * s.z;
    const p = s.pet; if (p) { const pv = p.parent, y = pv.rotation.y; if (s.act0 && X.act.state !== s.act0) { s.act0 = null; s.flip = 0; s.sag = 0; } if (s.flip) p.scale.x *= -1; if (s.sag) X.sh.vq += s.sag * 210 * dt; if (s.shiver) X.sh.vs += Math.sin(now / 21) * s.shiver * dt;
      Gu.P.value.copy(pv.position); Gu.pn.value.set(Math.sin(y), Math.cos(y)); const g = p.geometry.parameters || {}; Gu.psz.value.set((g.width || 1.45) * Math.abs(p.scale.x), (g.height || 1.54) * p.scale.y); Gu.pf.value = Math.sign(p.scale.x) || 1;
      const a = V4.set(pv.position.x, p.scale.y * .5, pv.position.z, 1).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix), dx = (scr.D.value.x - a.x / a.w) * W, dy = (scr.D.value.y - a.y / a.w) * H, l = Math.hypot(dx, dy) || 1; Pu.dir.value.set(dx / l * (Math.sign(p.scale.x) || 1), dy / l); }
    if (s.steps) { const q = s.steps.material.uniforms; q.t.value = now / 1000 % 1000; s.steps.visible = s.show && q.op.value > .004; }
    s.all.forEach(q => { if (q !== s.steps && q !== s.dust) q.visible = s.show; }); s.fan.visible = s.show && U.glo.value > .01;
  }
  /* 屏幕上一点落在地上的哪里。用摆阿蓬同一套算法，不用知道镜头在哪 */
  const ground = (X, p) => { const hz = X.hz(), D = X.dist(p.y, hz), q = X.ahead(D, (p.x - X.W() / 2) * D / X.f()); return [q[0], q[1]]; };

  function steps(s, need, ra, rb, over) {
    const {T, X} = s; if (s.steps) { s.steps.parent.remove(s.steps); s.steps.geometry.dispose(); s.steps.material.dispose(); s.all.splice(s.all.indexOf(s.steps), 1); }
    /* 在屏幕上量：从你那颗的边到它那颗的边，一点一格，匀着排。两颗挨得近，路就往外绕一点，格子才数得清 */
    const a = s.U.A.value, b = s.rv, fly = X.G.t === 3 ? 1 : 0, dx = b[0] - a.x, dz = b[2] - a.z, L = Math.hypot(dx, dz) || 1, pos = [], c = [], k = [], ix = [], id = [], PX = need < 13 ? 12.5 : need < 19 ? 10 : 8.4;
    const nx = -dz / L, nz = dx / L, px = X.pos[0] - (a.x + b[0]) / 2, pz = X.pos[1] - (a.z + b[2]) / 2, away = nx * px + nz * pz > 0 ? -1 : 1; let side = away;   // 往背着阿蓬的那边绕
    const line = bow => { const q = []; let l = 0, o = null; for (let i = 0; i <= 160; i++) { const u = i / 160, w = Math.sin(u * Math.PI) * bow * side, x = a.x + dx * u + nx * w, z = a.z + dz * u + nz * w, y = fly ? a.y + (b[1] - a.y) * u : .09, p = X.proj(x, y, z); if (ra && Math.hypot(p.x - ra.x, p.y - ra.y) < ra.r + 5 || rb && Math.hypot(p.x - rb.x, p.y - rb.y) < rb.r + 5) { if (q.length && u > .5) break; q.length = 0; l = 0; o = null; continue; } if (o) l += Math.hypot(p.x - o.x, p.y - o.y); o = p; q.push([x, y, z, l]); } return q; };
    const fit = d => { side = d; let bow = L * .11, q = line(bow); for (let i = 0; i < 26 && (q.length < 2 || q[q.length - 1][3] < need * PX); i++) q = line(bow += .45); let o = 0; q.forEach(e => { const x = X.proj(e[0], e[1], e[2]).x; o = Math.max(o, X.W() * .06 - x, x - X.W() * .94); }); return [q, o]; };
    let [q0, off] = fit(away); if (off > 0) { const t = fit(-away); if (t[1] < off) q0 = t[0]; } if (q0.length < 2) q0 = [[a.x, .09, a.z, 0], [b[0], .09, b[2], need * PX]];   // 绕出画面了就换一边绕
    const all = q0[q0.length - 1][3]; let h = 0;
    for (let i = 0; i < need; i++) { const l = (i + .5) / need * all; while (h < q0.length - 2 && q0[h + 1][3] < l) h++; const p = q0[h], q = q0[h + 1], u = (l - p[3]) / Math.max(.001, q[3] - p[3]), x = p[0] + (q[0] - p[0]) * u, y = p[1] + (q[1] - p[1]) * u, z = p[2] + (q[2] - p[2]) * u; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(q => { pos.push(0, 0, 0); c.push(x, y, z); k.push(q[0], q[1]); id.push(i); }); const n = i * 4; ix.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    /* 冲过去的那几格：从它那颗底下进去，从头顶上穿出来，接着往上走。多几点就多几格，和前面同一条线 */
    { const e = X.proj(b[0], b[1] + s.rr * 1.05, b[2]), D = Math.hypot(b[0] - X.ct[0], b[2] - X.ct[1]), R = X.rt(), un = Math.max(9.5, all / need) * D / X.f() * 1.12, lean = e.x > X.W() * .8 ? -.35 : e.x < X.W() * .2 ? .35 : X.pos[0] * R[0] + X.pos[1] * R[1] > b[0] * R[0] + b[2] * R[1] ? -.3 : .3; for (let j = 0; j < over; j++) { const i = need + j, n = i * 4, t = (j + .9) * un, w = lean * t * (.35 + t * .06), y = b[1] + s.rr * 1.0 + t * (1 - .012 * t); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(q => { pos.push(0, 0, 0); c.push(b[0] + R[0] * w, y, b[2] + R[1] * w); k.push(q[0], q[1]); id.push(i); }); ix.push(n, n + 1, n + 2, n, n + 2, n + 3); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('c', new T.Float32BufferAttribute(c, 3)); g.setAttribute('k', new T.Float32BufferAttribute(k, 2)); g.setAttribute('i', new T.Float32BufferAttribute(id, 1)); g.setIndex(ix);
    const span = all / need, m = new T.ShaderMaterial({uniforms: {head: {value: 0}, tot: {value: 99}, op: {value: 0}, ember: {value: 0}, pale: {value: s.pale > .6 ? 1 : 0}, need: {value: need}, t: {value: 0}, bright: {value: 1}, bk: {value: 0}, cnt: {value: need}, look: {value: s.L.k}, cA: s.U.cA, cF: s.U.cF, cX: {value: s.C('#ff4a32')}, cU: {value: s.C(s.pale > .6 ? '#1d2430' : '#ffffff')}, sz: {value: clamp(span * .80, 5, 11.5)}, fl: {value: fly}, pxk: {value: 1 / X.f()}, yaw: {value: X.yaw() * -1}}, vertexShader: STEP_VS, fragmentShader: STEP_FS, transparent: true, depthWrite: false, extensions: {derivatives: true}, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor});
    const q = s.steps = new T.Mesh(g, m); q.renderOrder = -1; q.frustumCulled = false; s.all.push(q); X.sc.add(q); return m.uniforms;
  }
  function dust(s, amp) {
    const {T, X} = s; if (s.L.k !== 0 && s.L.k !== 2 || s.dust) return s.dust && s.dust.material.uniforms; const n = s.L.k ? 620 : 900, d = [], q = [], p = new Float32Array(n * 3), r = Math.random;
    for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, y = s.L.k ? 0 : r() * 2 - 1, c = Math.sqrt(1 - y * y); d.push(Math.cos(a) * c, y, Math.sin(a) * c); q.push(s.L.k ? Math.pow(r(), 1.5) : .25 + .75 * Math.sqrt(r()), r(), r(), r()); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('dir', new T.Float32BufferAttribute(d, 3)); g.setAttribute('q', new T.Float32BufferAttribute(q, 4));
    const m = new T.ShaderMaterial({uniforms: {t: {value: 0}, Rm: {value: 34}, px: {value: X.f() * Math.min(2, window.devicePixelRatio || 1)}, look: {value: s.L.k}, A: s.U.A, cA: s.U.cA, cF: s.U.cF, amp: {value: amp}, cr: s.scr.cr}, vertexShader: DUST_VS, fragmentShader: DUST_FS, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor});
    if (s.L.k === 2) m.uniforms.cF = {value: s.C('#ffffff')}; const o = s.dust = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 21; s.all.push(o); X.sc.add(o); return m.uniforms;
  }

  function play(c) {
    const {X, die, el, ok, n, total, need, later} = c, kind = c.kind || 'mid', by = total - need, lucky = !!(ok && c.lucky), full = lucky && (c.luck != null ? c.luck : ST().luck) >= 5, tier = lucky ? 'lucky' : ok ? n === 20 || c.crit ? 'crit' : by <= 1 ? 'edge' : by <= 5 ? 'win' : 'big' : by >= -2 ? 'near' : 'far', Q = Object.fromEntries(Object.entries(TIME[tier]).map(([k, v]) => [k, k === 'stop' ? v : v * PACE[kind]])), loud = LOUD[kind] * (ok ? GROW[tier] : 1) * (full ? 1.18 : 1), quiet = DICE.still(), rv = c.rival;
    const plus = total - n, leap = ok && !lucky && n !== 20 && n < need && plus > 0, before = c.landed ? performance.now() - c.landed : lucky ? 1150 : n === 20 ? 350 : leap ? 1900 : plus > 0 ? (by >= -2 ? 1000 : 720) : 380;   // 落定到这里过了多久。dice.js 不说就按它的时间表估
    if (leap) for (const k in Q) if (k !== 'stop') Q[k] *= .66;   // 最后那颗加成已经替这一把悬过一次了，光不再慢慢走
    const s = stage(X), U = s.U, scr = s.scr; s.show = true; s.wane = 0; s.busy = 1; s.keys = []; s.two = 0; s.k0 = X.toy ? X.toy.m.scale.x : 1; U.A.value.copy(X.toy.m.position);
    /* 阿蓬那颗在哪：它自己报屏幕上的位置，这里换成地上的 */
    { const a = rv && rv.at && rv.at(), D0 = X.dist(X.Y(.42), X.hz()); if (a) { const D = X.dist(a.y + a.r * .8, X.hz()), g = ground(X, {x: a.x, y: a.y + a.r * .8}); s.rr = a.r * D / X.f(); s.rv = X.G.t === 3 ? [g[0], U.A.value.y + (rv.y || 0), g[1]] : [g[0], s.rr * .8, g[1]]; } else { const p = X.ahead(X.dOf() - 1.5, X.xOf() + 3); s.rr = 1; s.rv = [p[0], 1, p[1]]; } }
    let mine = true; const body = s.body = rv && rv.body && rv.body.m; let offed = 0;
    const hot = k => mine && die && die.heat && die.heat(clamp(k, 0, 1)), hers = k => { if (!mine || !rv) return; const b = rv.body, u = b && b.U;
      if (!offed) { if (k > .01) { rv.heat && rv.heat(clamp(k, 0, 1) * .5); return; }
        offed = performance.now(); s.off = rv; rv.glow && rv.glow('off'); if (u && u.ink) { const f = u.base.value, pale = f.r + f.g + f.b > 1.1, dn = pale ? .28 : .3, lo = f.clone().multiplyScalar(dn), nk = lo.clone(); if (pale) nk.multiplyScalar(.4); else { nk.r += .1; nk.g += .1; nk.b += .105; } s.ink = [[u.base, f.clone(), lo], [u.edge, u.edge.value.clone(), u.edge.value.clone().multiplyScalar(dn)], [u.ink, u.ink.value.clone(), nk]]; } }
      rv.heat && rv.heat(0); if (b && b.want) { ['lit', 'sm', 'fill', 'heat'].forEach(q => b.want(q, 0, 16)); b.want('dimN', 1, 16); } ember((performance.now() - offed) / 90); }, ember = q => s.ink && s.ink.forEach(o => o[0].value.copy(o[1]).lerp(o[2], clamp(q, 0, 1)));   // 压灭就是真的灭
    const pose = (k, f, o) => { X.view(k, f); s.act0 = k; s.flip = o && o.flip ? 1 : 0; }, live = (k, ms) => { X.raw(k, ms); s.act0 = k; s.flip = 0; };
    const right = s.rv[0] === undefined ? 1 : X.rt()[0] * (s.rv[0] - X.pos[0]) + X.rt()[1] * (s.rv[2] - X.pos[1]) > 0 ? 1 : 0;   // 它那颗在它哪一边
    const past = tier === 'win' || tier === 'big' ? clamp(by, 2, 11) : tier === 'crit' ? 11 : 0, st = steps(s, need, die && die.at && die.at(), rv && rv.at && rv.at(), past), reach = Math.min(need, Math.max(0, total)); st.tot.value = ok ? 99 : total;
    const marks = {tier, before: Math.round(before)}; if (full) marks.full = 1; API.last = {marks, tier};
    U.dim.value = 0; U.R.value = 0; U.lit.value = 0; U.t.value = 0; scr.beams.value = 0; U.glo.value = 0; U.au.value = 0; U.full.value = full ? 1 : 0; scr.veil.value = 0; scr.core.value = 0; scr.rim.value = 1; scr.cr.value = tier === 'crit' ? 1 : 0; s.air.renderOrder = tier === 'crit' ? -.5 : 41; X.sh.vq = 0; { const g = lucky ? GOLD : [s.L.a, s.L.f]; s.gold = [s.C(s.L.a), s.C(s.L.f), s.C(GOLD[0]), s.C(GOLD[1])]; if (!lucky) { U.cA.value.set(g[0]); U.cF.value.set(g[1]); } }

    /* 减弱动态：直接是结果。光已经铺开（或停在差的那几格），阿蓬已经是那个样子 */
    if (quiet) { die && die.glow && die.glow(lucky ? 'luck' : ok); if (lucky) { U.cA.value.set(GOLD[0]); U.cF.value.set(GOLD[1]); U.au.value = full ? 1.3 : 1; U.aR.value = 90; U.aP.value = -99; st.bk.value = need; } hot(ok ? 1 : .2); if (tier === 'edge') rv && rv.glow && rv.glow(true); else hers(ok ? 0 : 1); st.op.value = 1; st.head.value = reach + past; st.ember.value = ok ? 0 : 1; U.dim.value = ok ? 0 : .45; U.ka.value = ok ? .5 : .16; U.kb.value = tier === 'edge' ? .6 : ok ? 0 : .7; if (tier === 'crit') { scr.beams.value = 1.3; U.glo.value = .6; scr.spin.value = .5; } s.Pu.hers.value = ok ? 0 : .9; if (ok) { U.t.value = 9; U.R.value = 60; U.lit.value = .22; s.Pu.on.value = .7; scr.core.value = .3; } live(ok ? 'sad' : 'cheer', 0); SFX.cue(cueOf(ok, kind === 'end' && !c.again)); vibrate(ok ? 40 : 20); marks.free = 0; marks.tail = STILL; return new Promise(res => { const f = () => { el && el.removeEventListener('pointerdown', f, true); s.busy = 0; res(); }; el && el.addEventListener('pointerdown', f, true); setTimeout(f, STILL); }); }

    return new Promise(res => {
      const t0 = performance.now(); let over = false, fired = 0, phase = 'run', tEnd = 1e9, hold = c.again ? .42 : .14; const key = (t, f) => s.keys.push([t, f]);
      const fin = () => { if (over) return; over = true; if (s.keys.length && !c.again && S === s) { live(ok ? 'sad' : 'idle'); s.sag = 0; } mine = false; s.busy = 0; s.shiver = 0; X.sh.vs *= .3; el && el.removeEventListener('pointerdown', skip, true); marks.end = Math.round(performance.now() - t0); res(); }, skip = e => { if (performance.now() - t0 < tFree + 320) return; fin(); };
      const nl = Math.min(2, reach), n0 = reach - nl, tRun = Q.run * (Q.last ? n0 / Math.max(1, need) + .25 : reach / need + .15), tHead = lucky ? Q.run : tRun + nl * Q.last, head = t => { if (!Q.last) { const u = clamp(t / (lucky ? tHead : tRun), 0, 1); return reach * (tier === 'crit' ? u * u : u); } if (t < tRun) return n0 * clamp(t / tRun, 0, 1); const u = (t - tRun) / Q.last, k = Math.floor(u); return Math.min(reach, n0 + k + sm(0, .75, u - k)); };
      const tFlip = tHead + (Q.lose || 0), tPull = tFlip + (Q.pull || 0), tFree = lucky ? tPull + Q.still : ok ? tHead + Q.still : tHead + Q.reach, tail = Math.min(TAIL[kind][tier], Math.max(850, LIMIT - before - tFree - (ok ? Q.stop : Q.ebb))); marks.touch = Math.round(tHead); marks.free = Math.round(tFree); tEnd = ok ? tFree + Q.stop + tail : tFree + Q.ebb + (c.again ? AGAIN : tail); marks.tail = Math.round(tEnd);
      s.focus = [clamp((scr.D.value.x || 0) * .6, -.5, .5), -.05]; { const a = die && die.at && die.at(), b = rv && rv.at && rv.at(); if (a) { const x = b ? (a.x + b.x) / 2 : a.x, y = b ? a.y * .45 + b.y * .55 : a.y; s.focus = [x / X.W() * 2 - 1, 1 - y / X.H() * 2]; } }
      s.zt = ZOOM[tier]; s.vz = 0; el && el.addEventListener('pointerdown', skip, true); setTimeout(() => { fin(); if (!el || !el.isConnected) s.free(); }, tEnd + 900);   // 画面停了也不会卡住
      if (!lucky) { X.squash(-.8); pose('idle', 10); } let tick0 = 0, lastHead = 0; const rip = v => { const g = typeof STAGE !== 'undefined' && STAGE.g3; g && g.ripple(s.rv[0], s.rv[2], v); }; const pet0 = X.pos.slice(), away = (() => { const dx = X.pos[0] - U.A.value.x, dz = X.pos[1] - U.A.value.z, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; })(), slide = (k) => { if (!mine) return; X.pos[0] = pet0[0] + away[0] * k; X.pos[1] = pet0[1] + away[1] * k; };
      const dPet = Math.hypot(pet0[0] - U.A.value.x, pet0[1] - U.A.value.z), tPet = SPREAD * Math.pow(dPet / FAR, .4545);

      /* —— 你赢，它泄气：愣住 → 看自己的骰子 → 不服 → 垂下去 → 偷看你一眼 —— */
      if (ok) { const a = tFree + Q.stop + tPet, room = tail - tPet, brief = room < 1500, z = brief ? clamp(room / 1350, .5, .85) : clamp(room / 2450, .62, 1);   // 时间短的那版不拱骰子，直接泄气
        key(a, () => { pose('idle', 0); X.squash(-5 - 2 * loud); X.lean((right ? -1 : 1) * 1.3); if (X.G.t < 3) X.puff(X.pos[0], X.pos[1], 3); rv && rv.hop && rv.hop(6 + 3 * loud); vibrate(10); });
        key(a + 130, () => { pose('idle', 10); X.squash(3); });                                       // 睁大眼，定住
        key(a + 560 * z, () => { pose('sniff', 5, {flip: right}); X.lean(right ? .7 : -.7); });           // 低头看那颗
        if (!brief) { key(a + 900 * z, () => { pose('sniff', 10, {flip: right}); X.squash(-2.4); rv && rv.hop && rv.hop(3); X.lean(right ? 1 : -1); }); // 拱一下，不亮
          key(a + 1130 * z, () => { pose('poke', 4, {flip: !right}); X.squash(-4.5); rv && rv.hop && rv.hop(6); vibrate(8); });      // 再来一下，还是不亮
          key(a + 1240 * z, () => X.squash(3.4)); }
        key(a + (brief ? 1000 : 1500) * z, () => { live('sad'); X.squash(2.6); s.sag = -.075; });      // 一口气放掉
        if (!brief) { key(a + 2080 * z, () => { pose('idle', 21); s.sag = -.05; X.squash(1.4); }); key(a + 2440 * z, () => { live('sad'); s.sag = -.09; X.squash(-1.8); }); }   // 抬眼看你，被逮到，又低下去
      } else { const a = tFree;
      /* —— 你输，它得意：先装没事 → 憋着抖 → 憋不住 → 发现你在看。还能再掷时只演到装没事 —— */
        key(a + 60, () => { pose('idle', 24); X.squash(1.6); });
        if (c.again) { key(a + 520, () => pose('sniff', 10, {flip: right})); key(a + 900, () => { pose('idle', 21); X.squash(1); }); }
        else if (kind === 'end') { const z = clamp((tEnd - a - 330) / 1720, .6, 1); key(a + 330 * z, () => { pose('sniff', 18, {flip: !right}); s.shiver = 26; }); key(a + 640 * z, () => { s.shiver = 0; live('cheer'); X.squash(-4); X.hop(1.4); rv && rv.hop && rv.hop(8); });
          key(a + 1130, () => { pose('idle', 7); X.squash(-1.4); }); key(a + 1290, () => { s.walk = 1; live('walkf'); }); key(a + 1720, () => { s.walk = 0; pose('sniff', 5, {flip: right}); X.squash(-1.6); s.warm = performance.now(); vibrate(8); }); }   // 收住，走过来，把它那点光分你
        else { const z = kind === 'first' ? .6 : .62; key(a + 520 * z, () => { pose('sniff', 18, {flip: !right}); s.shiver = 26; }); key(a + 980 * z, () => { s.shiver = 0; X.squash(-4); }); key(a + 1090 * z, () => { live('cheer'); X.hop(2.4); rv && rv.hop && rv.hop(8); }); key(a + 1900 * z, () => { pose('idle', 7); X.squash(-1.2); }); } }
      if (lucky) { key(60, () => { if (X.act.state !== 'cheer') { live('cheer'); X.squash(-2); } }); key(tFlip, () => { pose('cheer', 7); X.squash(1.2); vibrate(14); }); key(tPull, () => { X.squash(-1.4); }); }   // 手举到一半，看着自己的光被抽走
      const nudge = u => { const R = X.rt(), o = (right ? 1 : -1) * u * 2.4; return [s.rv[0] + (U.A.value.x - s.rv[0]) * u + R[0] * o, s.rv[2] + (U.A.value.z - s.rv[2]) * u + R[1] * o]; };
      let room = 0; if (!ok && kind === 'end' && body && die.at && rv.at) { const a = die.at(), b = rv.at(); for (let u = .5; u > .02; u -= .04) { const q = nudge(u), p = X.proj(q[0], body.position.y, q[1]); if (Math.hypot(p.x - a.x, p.y - a.y) > a.r + b.r * 1.25) { room = u; break; } } }   // 能往你这边推多少：在屏幕上量，两颗不压着
      /* 它不许站到自己那颗前面：比那颗离镜头近了，就往旁边让，让到露出整颗 */
      const clear = () => { if (!mine || !body || X.G.t === 3 && !rv.at) return; const F = X.fw(), R = X.rt(), dp = p => (p[0] - X.ct[0]) * F[0] + (p[1] - X.ct[1]) * F[1], a = dp(X.pos), b = dp([body.position.x, body.position.z]); if (a > b + .4) return; const k = b + .4 - a; X.pos[0] += F[0] * k; X.pos[1] += F[1] * k; };
      s.shiver = 0; s.walk = 0; s.warm = 0; s.sag = 0; let wk = 0; s.keys.sort((x, y) => x[0] - y[0]);

      let dm = 0; const soft = dt => { if (!ok) dm = U.dim.value = Math.min(U.dim.value, dm + dt * 1.1); };   // 输的时候慢慢暗，不砸你一下
      s.tick = (now, dt) => { const t = now - t0; if (over) s.keys.length = 0; while (s.keys.length && s.keys[0][0] <= t) s.keys.shift()[1]();
        const al = s.alive, hd = head(t);
        if (lucky && t < tFree) { /* 先输掉：光走不了几格就灭。然后它那颗的光倒着流回来，流到你那颗里变成金的 */
          const d0 = sm(0, 260, t), out0 = sm(tHead, tFlip, t), f = clamp((t - tFlip) / Q.pull, 0, 1), pull = f * f * (1.6 - .6 * f), got = sm(tPull, tPull + 90, t), G = s.gold; st.op.value = d0 * (1 - .75 * got); st.head.value = hd * (1 - out0); st.bk.value = need * pull; st.bright.value = .55 + .75 * sm(0, .1, f); U.dim.value = (.6 + .1 * out0 + .12 * got) * d0;
          U.ka.value = .2 * (1 - out0) + .62 * pull * (1 - .55 * got); scr.core.value = .16 * (1 - out0) + .62 * pull * (1 - .35 * got); hot(.12 * (1 - out0) + .8 * pull); const mineOf = 1 - pull; U.kb.value = .72 * mineOf; s.Pu.hers.value = .85 * mineOf; if (f < 1) hers(.6 * mineOf + .02); else hers(0);
          if (t >= tFlip && phase === 'run') { phase = 'pull'; U.cA.value.copy(G[2]); U.cF.value.copy(G[3]); die && die.glow && die.glow('luck'); s.zt = ZOOM.lucky * (full ? 1.05 : 1); { const a = die && die.at && die.at(); if (a) s.focus = [a.x / X.W() * 2 - 1, 1 - a.y / X.H() * 2]; } marks.flip = Math.round(t); }
          if (f > 0 && f < 1) { const n1 = Math.floor(need * pull); if (n1 > lastHead) { lastHead = n1; if (t - tick0 > 40) { tick0 = t; vibrate(5); } } }
          if (got && !fired) { fired = 1; vibrate(8); if (X.G.t < 3) X.puff(s.rv[0], s.rv[2], 1, HERS, .4); } return; }
        if (t < tFree) { /* 收：只剩两颗骰子和中间那条路 */
          const u = sm(0, Math.max(200, tHead * .8), t), dead = ok ? sm(tHead, tHead + 70, t) * (tier === 'edge' ? .25 : 1) : 0; st.op.value = sm(0, 120, t); U.dim.value = (.5 + .12 * u + (tier === 'crit' ? .1 : 0) + .1 * dead) * u; U.ka.value = (.26 + .3 * (hd / need)) * (1 - .72 * dead); U.kb.value = .5 * u * (1 - dead); s.Pu.hers.value = .55 * u * (1 - dead); scr.core.value = (.3 + .3 * hd / need) * (1 - .62 * dead); hot((.35 + .3 * hd / need) * (1 - .55 * dead)); if (tier === 'edge') hers(.7 + .3 * dead); else if (dead < 1) hers((.6 + .1 * Math.sin(t / 60)) * (1 - dead)); else hers(0);
          let h2 = hd; if (!ok && t > tHead && Q.last) { const k = (t - tHead) / Q.reach; h2 = reach + .62 * Math.sin(Math.min(1, k * 1.25) * Math.PI / 2) * (1 - sm(.8, 1, k)) + .05 * Math.sin(t / 18) * (k < .85 ? 1 : 0); st.tot.value = 99; } st.head.value = h2; if (Math.floor(hd) > lastHead) { lastHead = Math.floor(hd); if (t - tick0 > 55 || Q.last && reach - lastHead < 2) { tick0 = t; vibrate(reach - lastHead < 2 && Q.last ? 9 : 4); } }
          if (dead && !fired) { fired = 1; vibrate(6); X.squash(-.7); if (tier === 'edge') rip(1); else if (X.G.t < 3) X.puff(s.rv[0], s.rv[2], 1, HERS, .4); if (tier === 'crit') s.zt = ZOOM.crit * 1.03; }
          if (ok) st.bright.value = 1 - .8 * dead; soft(dt); return; }
        if (ok) { /* 放 */
          if (phase === 'run' || phase === 'pull') { phase = 'free'; if (!lucky && die && die.glow) die.glow(true); if (tier === 'edge') { rv && rv.glow && rv.glow(true); rv && rv.hop && rv.hop(4); } else hers(0); if (past) rip(1); s.kick = 0; dust(s, loud); SFX.cue(cueOf(true, kind === 'end' || lucky)); vibrate(lucky ? [30, 30, 60, 30, 90] : tier === 'crit' ? [50, 40, 40, 40, 110] : tier === 'edge' ? [70, 40, 40] : [45]); marks.freeAt = Math.round(t); }
          const f = t - tFree; if (f < Q.stop) { U.dim.value = .78; scr.rim.value = .86; scr.core.value = 1.35 * loud; U.ka.value = 1; hot(1); st.op.value = .6; return; }
          if (phase === 'free') { phase = 'go'; s.zt = 1; s.vz = -2.4 * loud; s.kick = -.02 * loud; }
          s.wane = 1; const g = f - Q.stop, e = g / 1000, w = Math.pow(g / SPREAD, 2.2); U.t.value = e; U.R.value = Math.min(FAR * 1.7, FAR * w * (tier === 'big' ? 1.35 : 1)); const life = Math.exp(-Math.max(0, e - .16) * 2.6), keep = .20 + .80 * life; U.lit.value = clamp(loud, .7, 1.1) * keep; U.dim.value = .72 * (1 - sm(.1, .8, e)) * al; s.Pu.on.value = sm(tPet / 1000 - .03, tPet / 1000 + .05, e) * keep * loud; s.Pu.hers.value = 0; U.kb.value = tier === 'edge' ? .55 : 0; st.head.value = reach + past * out(g / 340); st.bright.value = 1;
          scr.core.value = .62 * ((s.L.k ? .5 : .5 - .24 * sm(.25, .9, e)) + 1.15 * Math.exp(-e * 6)) * loud * al; scr.rim.value = .86 + .14 * sm(.05, .34, e); scr.veil.value = .8 * loud * Math.exp(-Math.pow((e - .13) / .1, 2)) * al; U.ka.value = (.26 + .5 * life) * al; hot(.8 + .2 * life + .05 * Math.sin(now / 260)); st.op.value = al < .02 ? 0 : lucky ? .85 : 1; U.lit.value *= al < 1 ? al : 1;
          if (lucky) { /* 地还是暗的，金在缝里走。满幸运：再来一道，铺得更远，天边也暖起来 */
            const q = sm(.5, 1.7, e); U.lit.value *= full ? .3 : .16; U.dim.value = (.74 + .12 * s.pale - .2 * q * (1 - .8 * s.pale)) * al; U.au.value = (full ? 1.5 : 1.12) * (1 - .22 * q) * al; U.aR.value = (full ? 118 : 74) * (1 - Math.exp(-e * 2.3)) + 2; U.aP.value = full && e > .5 ? 100 * (1 - Math.exp(-(e - .5) * 2.1)) : -99; if (full && e > .5 && !s.two) { s.two = 1; s.kick = -.012; vibrate(26); X.squash(-2.4); } }
          if (tier === 'crit') { scr.beams.value = e; U.glo.value = sm(0, .06, e) * (1 - sm(.7, 1.5, e)) * al; scr.spin.value = e * .16 + .3; if (e > .62 && !s.two) { s.two = 1; s.kick = -.014; vibrate(30); X.squash(-3); } }
          if (s.dust) { s.dust.material.uniforms.t.value = e; s.dust.material.uniforms.amp.value = loud * al * (lucky && s.L.k === 2 ? .45 * Math.exp(-e * .9) : 1); if (lucky) s.dust.material.uniforms.cF = U.cF; }
          slide(1.7 * loud * out((g - tPet) / 260) * (1 - .35 * sm(.9, 1.5, e))); }
        else { /* 退 */
          if (phase === 'run') { phase = 'ebb'; die && die.glow && die.glow(false); st.tot.value = total; s.zt = 1; SFX.cue(cueOf(false, kind === 'end' && !c.again)); vibrate(16); marks.freeAt = Math.round(t); }
          const u = clamp((t - tFree) / Q.ebb, 0, 1), b = 1 - sm(0, 1, u); st.head.value = reach; st.bright.value = .55 + .45 * b; st.ember.value = sm(0, .35, u); const wm = s.warm ? sm(0, 500, now - s.warm) : 0, br = .5 + .5 * Math.sin(now / 420);
          U.ka.value = (.10 + .30 * b + (c.again ? .16 * br * (1 - b) : 0) + .5 * wm) * al; scr.core.value = (.12 + .3 * b + (c.again ? .1 * br : 0) + .3 * wm) * al; hot(hold + (.55 - hold) * b + (c.again ? .1 * br : 0) + .5 * wm); hers(.7 + .3 * u); U.kb.value = .5 + .45 * sm(.2, 1, u) + .25 * wm; s.Pu.hers.value = .55 + .4 * sm(.2, 1, u);
          U.dim.value = (.62 - .34 * sm(.3, 1, u) - .1 * wm) * (al < 1 ? al : 1); if (s.walk) wk = Math.min(1, wk + dt * 2.1); if (mine && kind === 'end' && wk) { const k = sm(0, 1, wk) * 3.4 * (.25 + 1.5 * room); const R = X.rt(), o = (right ? -1 : 1) * k * .3, u = room * sm(0, 1, wk); if (body && room) { const q = nudge(u); body.position.x = q[0]; body.position.z = q[1]; } st.op.value = Math.max(0, 1 - 1.3 * sm(0, 1, wk)); X.pos[0] = pet0[0] - away[0] * k + R[0] * o; X.pos[1] = pet0[1] - away[1] * k + R[1] * o; } }
        soft(dt); clear(); if (t >= tEnd) fin();
        /* 又掷了：把上一把的痕迹收掉 */
        const cu = DICE.cur && DICE.cur.st; if (over && (cu === 'wait' || cu === 'roll')) leave(); }; });
  }
  const cueOf = (ok, end) => ok ? end ? 'win' : 'pass' : end ? 'end' : 'fail';
  /* 收场：300 毫秒里把暗的、亮的都收掉，然后撒手。阿蓬、骰子、镜头都还给叫它的人 */
  function leave(ms) { const s = S; if (!s || !s.live) return Promise.resolve(); if (s.bye) return s.bye; const u = s.U, q = [s.solid, u.dim, u.au, u.ka, u.kb, u.lit, u.glo, s.scr.core, s.scr.veil, s.Pu.on, s.Pu.hers, ...(s.steps ? [s.steps.material.uniforms.op] : []), ...(s.dust ? [s.dust.material.uniforms.amp] : [])], v = q.map(x => x.value), t0 = performance.now(), T = DICE.still() ? 1 : ms || 300; s.keys = []; s.flip = 0; s.sag = 0; s.shiver = 0; s.zt = 1;
    return s.bye = new Promise(res => { const end = () => { s.free(); res(); }; s.tick = now => { const k = 1 - sm(0, T, now - t0); q.forEach((x, i) => { x.value = v[i] * k; }); if (s.ink) s.ink.forEach(o => o[0].value.copy(o[1]).lerp(o[2], k)); if (now - t0 >= T) s.tick = null, Promise.resolve().then(end); }; setTimeout(end, T + 400); }); }
  const API = {play, leave, TIME, TAIL, last: null, get stage() { return S; }};
  return API;
})();

/* 断行：不许留一个字单独成行，标点跟着上一个字算一个。放不下一行时先找句子断，再找逗号断，再匀开；数字和外文单词不拆。
   per 是一行最多几个字宽。作者写什么句子都走这一条；小程序 run-duel/engine/bubble.js 的 lines 是同一套算法、同一组数。 */
const WRAP = (() => {
  const STOP = /[，。！？、；：…—～」』”’）》,.!?;:)\]%]/, OPEN = /[「『“‘（《(\[]/, END = /[。！？…!?][」』”’）》)]*$/, MID = /[，、；：,;:—][」』”’）》)]*$/, TAIL = /^[的了吗呢吧啊呀着过们得地么]/, NUM = /[一二三四五六七八九十百千两半几第]$/;
  const wide = c => /[\x20-\x7e]/.test(c) ? /[ ilj.,;:!'|]/.test(c) ? .3 : /[mwMW@]/.test(c) ? .9 : c === '1' ? .5 : .58 : 1, len = t => [...t].reduce((n, c) => n + wide(c), 0), trim = t => t.replace(/ +$/, ''), cut = t => END.test(t.trim()) || MID.test(t.trim());   // 半句话只剩一个字落在行首、行尾，也尽量不要
  function units(p, per) { const u = []; let glue = false; for (const c of [...p]) { const z = u[u.length - 1]; if (z && (glue || STOP.test(c) || c === ' ' || /[A-Za-z0-9'%.:-]/.test(c) && /[A-Za-z0-9'.:-]$/.test(z) && len(z) + 1 <= per)) u[u.length - 1] += c; else u.push(c); glue = OPEN.test(c); } return u; }
  function row(p, per) {
    if (len(trim(p)) <= per + .01) return [p]; const u = units(p, per), n = u.length, w = (i, j) => len(trim(u.slice(i, j).join(''))), lone = (i, j) => [...u.slice(i, j).join('')].filter(c => c !== ' ' && !STOP.test(c) && !OPEN.test(c)).length < 2, all = len(p);
    let best = null; for (const strict of [true, false]) { for (let K = 2; K <= n && !best; K++) { const avg = all / K, C = [Array(n + 1).fill(1e9)], B = [[]]; C[0][0] = 0;
      for (let k = 1; k <= K; k++) { C[k] = Array(n + 1).fill(1e9); B[k] = []; for (let j = k; j <= n; j++) for (let i = j - 1; i >= k - 1; i--) { const l = w(i, j); if (l > per + .01 && j - i > 1) break; if (C[k - 1][i] >= 1e9 || strict && lone(i, j)) continue; const s = u[j - 1].trim(), c = C[k - 1][i] + Math.pow((l - avg) / per, 2) + (j === n || END.test(s) ? 0 : MID.test(s) ? .12 : .5 + (TAIL.test(u[j]) ? .3 : 0) + (NUM.test(s) ? .3 : 0) + (cut(u[j]) || j > 1 && cut(u[j - 2]) ? .6 : 0)); if (c < C[k][j]) { C[k][j] = c; B[k][j] = i; } } }
      if (C[K][n] < 1e9) { best = []; for (let k = K, j = n; k; j = B[k--][j]) best.unshift(trim(u.slice(B[k][j], j).join(''))); } } if (best) break; }
    return best || [p]; }
  const lines = (t, per) => String(t).split('\n').flatMap(p => row(p, Math.max(2, per)));
  return Object.assign((t, per) => lines(t, per).join('\n'), {lines, len, SAY: 13});
})();
/* 左上角的返回：和故事页同一个，一直在最上面，场景怎么推近、怎么震都不带着它。点了回到故事，不是退出主题 */
const BACK = fn => { const t = SCR && SCR.querySelector('.tophd__t'), e = h('div', {class: 'tophd dz-back'}, circleBtn('back', () => { vibrate(8); fn(); }, '返回故事'), h('div', {class: 'tophd__t', text: t ? t.textContent : ''})); document.querySelectorAll('.dz-back').forEach(q => q.remove()); ph().insertBefore(e, $('.sb', ph())); ph().classList.add('dz-bk'); return () => { if (!e.isConnected) return; e.remove(); if (!document.querySelector('.dz-back')) ph().classList.remove('dz-bk'); }; };
/* 掷骰这一场：你和阿蓬的较量。它那颗已经掷好，亮在脚边；你把自己的拎起来扔出去，够到它就赢。【较量组】
   DICE.open({need, say, bonus:[{k:'hp'|'pic'|'side', src, n}], from:矩形, first:是不是开局, end:是不是结尾}) → Promise<{n,total,ok,re}>
   外面靠这些：DICE.cur.st（in / wait / roll / sum / show / ask / done）、DICE.cur.cast()、DICE.force。 */
const DICE = (() => {
  const CLIP = {idle: [32, 12, 1], walk: [16, 20, 0], sniff: [24, 15, 0], cheer: [14, 15, 0], sad: [16, 10, 1], sleep: [16, 8, 1], talk: [24, 15, 0], poke: [20, 18, 0], walkf: [16, 20, 0], walkr: [16, 20, 0], walks: [16, 20, 0], walkb: [16, 20, 0], walkq: [16, 20, 0]}, BOX = 560;
  /* 和宠物模式同一套帧，同一条时间线（PET.actors 负责画） */
  function actor() {
    const cv = h('canvas', {width: BOX, height: BOX}), x = cv.getContext('2d'); let k = 'idle', t0 = performance.now(), end = 0, key = '';
    const o = {cv, get state() { return k; }, set(n, ms) { if (n === k && !ms) return; const now = performance.now(); if (n !== k) { k = n; t0 = now; } end = ms ? now + ms : 0; PET.sheet(n); }, get busy() { return end > performance.now(); },
      draw(now) { if (end && now > end) { end = 0; o.set('idle'); } const im = PET.sheet(k), s = im.complete && im.naturalWidth ? k : 'idle', q = PET.sheet(s); if (!q.complete || !q.naturalWidth) return; const [n, fps, pp] = CLIP[s]; let f = o.fix != null ? o.fix : Math.floor(Math.max(0, now - t0) / 1000 * fps); if (o.fix == null) { if (still()) f = Math.min(4, n - 1); else if (pp) { const L = 2 * n - 2; f %= L; if (f >= n) f = L - f; } else f %= n; } const id = s + f; if (id === key) return; key = id; x.clearRect(0, 0, BOX, BOX); PET.blit(x, q, f); }};
    PET.actors.add(o); return o;
  }
  const still = () => ph().classList.contains('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches, now = () => performance.now(), look = () => ph().dataset.look || 'stardust';
  const D20 = '<svg viewBox="0 0 40 40" aria-hidden="true"><path class="a" d="M20 1.500 36.500 11v18L20 38.500 3.500 29V11Z"/><path class="b" d="M20 9 30.500 27h-21Z"/><path class="c" d="M20 1.500V9M36.500 11 20 9 3.500 11M36.500 11l-6 16M3.500 11l6 16M36.500 29l-6-2M3.500 29l6-2M20 38.500 30.500 27h-21Z" fill="none" stroke-width="1.100" stroke-linejoin="round"/></svg>';

  /* ---------- 时间表（毫秒）。悬念放在滚的时候；落定以后一两拍算完，手不用干等。差得远就快，差一两点才慢。
     滚多久归 die.js（我只把 tense 0~1 递过去），比出高下和输赢归 win.js ---------- */
  const BEAT = {
    fly: 600,                                    // 从故事里飞过来
    ready: {first: 780, mid: 90, end: 140},      // 落地后多久能拎
    hold: [180, 300],                            // 落定以后先不说话：远 → 近。够看清一个数，近的时候多吸半口气
    pour: {sure: 150, far: 220, near: 320},      // 加成一股脑飞进去，从第一颗出发到最后一颗出发一共多久；越往后越密
    wing: {sure: 220, far: 230, near: 250},      // 一颗飞多久
    breath: 400, leap: 320, rest: 90,           // 会越过门槛的那一颗：先停一口气，飞得慢一点；它后面的一把收掉
    fool: [620, 280],                            // 落在幸运面上：先让它得意，再全场停一口气，然后才翻成金的
    short: 160                                   // 全用完还差一点：看一眼，交给 win.js 去够
  };
  /* 阿蓬的短句（草稿，发布者填的 say 优先） */
  const SAY = {fool: n => '才 ' + n + '？', end: '这回，我可不让你。', edge: '别停那儿！', wait: '等等……', ask: '认输？', re: '还来？'};
  let cur = null;
  /* ---------- 晃手机 ----------
     晃一下就是一掷：方向和力气取自最先那一下，后面往回甩的不算。没到掷的力气，也会让肚子里那盏灯跟着晃。
     iPhone 要玩家先碰过屏幕才肯给，所以在他第一次碰骰子、松手的那一刻要；不给就只能推，不提示。电脑上按 S 算晃一下。 */
  const SHAKE = (() => {
    const DM = window.DeviceMotionEvent, ios = /iP(hone|ad|od)/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1, need = ios && !!DM && typeof DM.requestPermission === 'function';   // 新的 Chrome 也有这个函数，但不用问就给
    let asked = !need, on = false, g = [0, 0, 0], best = null, tries = 0, quiet = 0;
    const fire = (x, y, m) => { const c = cur; if (!c || !c.shake) return; const l = Math.hypot(x, y) || 1, pw = clamp((m - 10) / 24, .12, 1); c.shake([x / l * (.35 + 1.35 * pw) * Math.min(1, Math.abs(x) / l + .15), -(.75 + 1.75 * pw)]); };
    const hear = e => { const c = cur, a = e.acceleration, b = e.accelerationIncludingGravity; let v; if (a && a.x != null) v = [a.x, a.y, a.z || 0]; else if (b && b.x != null) { g = g.map((q, i) => q * .85 + [b.x, b.y, b.z][i] * .15); v = [b.x - g[0], b.y - g[1], b.z - g[2]]; } else return; if (ios) v = v.map(q => -q); if (!c || c.st !== 'wait' || c.busy && c.busy()) { best = null; return; } const n = performance.now(), m = Math.hypot(...v);
      if (m > 1.2 && c.slosh) c.slosh(-v[0] * .05, -v[1] * .05); if (n < quiet) return; if (best) { if (m > best[2] && v[0] * best[0] + v[1] * best[1] > 0) best = [v[0], v[1], m]; } else if (m > 12) { best = [v[0], v[1], m]; setTimeout(() => { const q = best; best = null; if (!q) return; quiet = performance.now() + 700; fire(q[0], q[1], q[2]); }, 60); } };
    const listen = () => { if (on || !DM) return; on = true; addEventListener('devicemotion', hear); }; if (DM && !need) listen();
    addEventListener('keydown', e => { if (e.key !== 's' && e.key !== 'S' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName) || (e.target || {}).isContentEditable) return; if (cur && cur.st === 'wait' && cur.shake) { e.preventDefault(); fire((Math.random() - .5) * 1.6, 1, 20 + Math.random() * 12); } });
    return {get ask() { return !asked; }, get on() { return on; }, fire, request() { if (asked) return Promise.resolve(); asked = true; let q; try { q = DM.requestPermission(); } catch (_) { return Promise.resolve(); } return Promise.resolve(q).then(r => { if (r === 'granted') listen(); }, () => { if (tries++) return; asked = false; addEventListener('click', () => SHAKE.request(), {once: true}); }); }};   // 有的系统只认「点完」那一刻，头一回没认就在紧跟着的那次点击里再要一次
  })();

  PLAY3.GAMES.push({k: 'fate', n: '掷骰', run: (X, g, ui) => ui.fate(X, g)});

  /* 东西飞过去的路线，四套主题四种走法：星尘绕半圈，纸片飘着落，末世一跳一跳，城市走直角 */
  const PATH = {
    stardust: (t, dx, dy) => { const e = t * t * (3 - 2 * t), a = Math.sin(e * Math.PI) * 46 * (dx < 0 ? 1 : -1); return [dx * e + a * .9, dy * e + a * .35, e * 200]; },
    paper: (t, dx, dy) => { const e = 1 - Math.pow(1 - t, 1.6); return [dx * e + Math.sin(t * 9) * 17 * (1 - t), dy * e - Math.sin(t * Math.PI) * 34, Math.sin(t * 9 + 1) * 34 * (1 - t)]; },
    survival: (t, dx, dy) => { const s = Math.min(3, Math.floor(t * 3 + 1e-6)), u = Math.min(1, (t * 3 - s) * 2.1), e = Math.min(1, (s + u * u * (3 - 2 * u)) / 3); return [dx * e, dy * e - Math.sin(Math.min(1, u) * Math.PI) * 26, 0]; },
    cyber: (t, dx, dy) => { const L = Math.abs(dx) + Math.abs(dy) || 1, k = Math.abs(dy) * .55 / L, m = k + Math.abs(dx) / L, e = t * t * .4 + t * .6; return e < k ? [0, dy * .55 * e / k, 0] : e < m ? [dx * (e - k) / (m - k), dy * .55, 0] : [dx, dy * (.55 + .45 * (e - m) / (1 - m || 1)), 0]; }
  };

  function open(o) {
    document.querySelectorAll('.walk').forEach(w => w.remove());
    return new Promise(res => {
      const kind = o.first ? 'first' : o.end ? 'end' : 'mid', N = o.need;
      const scr = SCR, a = actor(), bub = h('div', {class: 'pm__bub off', role: 'status'}), pm = h('div', {class: 'pm dz__pm'}), foot = h('div', {class: 'dz__foot'}), row = h('div', {class: 'dz__row'}), act = h('div', {class: 'dz__act'}), el = h('section', {class: 'walk is-pet dz is-' + kind, 'aria-label': '掷骰，阿蓬掷了 ' + N}, pm);
      pm.append(bub, foot); foot.append(row, act); ph().insertBefore(el, $('.sb', ph())); scr && scr.classList.add('in-pet'); ph().classList.add('dz-on'); const nar = el.offsetWidth < 350; el.classList.toggle('is-nar', nar); el.classList.toggle('is-low', el.offsetHeight < 620);
      let bt = 0; const say = (t, ms) => { clearTimeout(bt); if (!t) return bub.classList.add('off'); bub.textContent = WRAP(t, Math.min(WRAP.SAY, (Math.min(270, pm.offsetWidth - 28) - (nar ? 28 : 36)) / (el.offsetHeight < 620 ? 13 : nar ? 14 : 16))); bub.classList.remove('off'); if (ms !== 0) bt = setTimeout(() => bub.classList.add('off'), ms || 1600 + t.length * 110); };
      const leg = {o: null, word: '\u2003', carry: null, m: 0, m0: 1, got: 1, done: 0, arrived: true, play: 'fate', i: 0, mark: 1, st: {}};
      const g3 = PLAY3.mount(pm, a, {leg: () => leg, start() {}, take() {}, done() {}, ballBack() {}, on: () => el.isConnected, say() {}, head: hd => { const w = bub.offsetWidth, x = clamp(hd.x + 18, w / 2 + 14, pm.offsetWidth - w / 2 - 14); bub.style.transform = `translate(${x - w / 2}px,${Math.max(el.classList.contains('is-low') ? 98 : 112, hd.y - bub.offsetHeight - 12)}px)`; bub.style.setProperty('--t', clamp(hd.x - x, -w / 2 + 22, w / 2 - 22) + 'px'); }});
      const wipe = () => { clearTimeout(bt); g3 && g3.off(); me.die && me.die.free(); me.rival && me.rival.free(); me.dye && me.dye.free(); PET.actors.delete(a); el.remove(); };
      const close = r => { if (me.shut) return; me.shut = 1; unback(); say(''); el.classList.add('out'); scr && scr.classList.remove('in-pet'); ph().classList.remove('dz-on'); setTimeout(wipe, 460); SFX.play('whoosh', {v: .7}); if (cur === me) cur = null; res(r); };
      const drop0 = () => { unback(); wipe(); scr && scr.classList.remove('in-pet'); ph().classList.remove('dz-on'); cur = null; };   // 半路换一局：不给结果，直接收掉
      const unback = BACK(() => me.back()), me = cur = {kill: drop0, el, a, g3, say, close, o, st: 'in', foot, row, act,
        /* 还没掷：回到故事，小骰子还在原来的地方，点了接着掷。掷出去了、点数定了：照算 */
        back() { if (me.shut) return; const r = me.got || null; me.cut = 1; me.st = 'done'; act.replaceChildren(); if (r && o.settle) o.settle(r); me.fly ? me.fly(r) : close(r); }};
      if (!g3) { const n = roll(), lucky = !o.first && n < 20 && n <= ST().luck, t = lucky || n === 20 ? n : n + (o.bonus || []).reduce((s, b) => s + b.n, 0); close({n, total: t, ok: lucky || n === 20 || t >= N, re: 0, lucky}); return; }   // 没有 WebGL 时直接给结果，故事照走
      requestAnimationFrame(() => el.classList.add('on'));
      const leadPx = Math.max(20, Math.min(34, Math.floor((pm.offsetWidth - 48) / Math.max(1, ...String(o.lead || '').split('\n').map(l => [...l].length)))));
      const lead = o.lead ? h('p', {class: 'dz__lead', 'aria-label': o.lead.replace(/\n/g, '，')}, ...WRAP.lines(o.lead, (pm.offsetWidth - 48) / leadPx).filter(Boolean).map((l, j) => h('span', {'aria-hidden': 'true'}, ...[...l].map((t, i) => { const e = h('i', {text: t}); e.style.setProperty('--i', i + j * 5); return e; })))) : null; if (lead) { lead.style.fontSize = leadPx + 'px'; pm.append(lead); }
      /* 这一掷用得上的东西：贴着骰子下沿排一行，一样大、一条底边，每样底下写着它给几点。心不管几颗都是一样东西 */
      const ord = {hp: 0, pic: 1, clue: 2, side: 3}, bon = (o.bonus || []).reduce((q, b) => { const l = q.find(z => z.k === 'hp' && b.k === 'hp'); if (l) { l.n += b.n; l.c++; } else q.push({...b, c: 1}); return q; }, []).sort((a, b) => (ord[a.k] ?? 1) - (ord[b.k] ?? 1)).map(b => { const e = h('span', {class: 'dz__b is-' + b.k, role: 'img', 'aria-label': b.k === 'hp' ? b.c + ' 颗心，加 ' + b.n : b.t || '加 ' + b.n}), t = b.k === 'clue' && (RUN.R().clue || ''), box = h('span', {class: 'dz__i'}); if (t) box.append(h('span', {class: 'dz__slip'}, h('i', {text: WRAP(t, 7.4)}))); else if (b.src) box.append(snug(b.src)); else box.innerHTML = STAT_IC.hp; e.append(box, h('b', {text: '+' + b.n})); b.el = e; return b; }), plus = bon.reduce((s, b) => s + b.n, 0);
      row.append(...bon.map(b => b.el)); if (bon.length) { pm.append(row); row.style.setProperty('--n', bon.length); }
      const live = h('p', {class: 'dz__live', role: 'status', 'aria-live': 'polite'}); pm.append(live); const read = t => { live.textContent = t; };
      const btn = (t, fn, c) => h('button', {class: 'dz__btn ' + (c || ''), text: t, onclick: e => { e.stopPropagation(); vibrate(8); fn(); }});
      const ui = {ask() {}, pips() {}, bar() {}, btn() {}, hold() {}, finder() {}, flash() {}, end() {}, fate(X, g) { me.X = X; me.g = g; fate(X, g); }};
      setTimeout(() => el.isConnected && g3.play('fate', 0, ui), 60);

      function fate(X, g) {
        const hz = X.hz(), D = X.dist(X.Y(.93), hz), F = X.dist(X.Y(.40), hz), px = (n, d) => n * d / X.f();
        g.pu = px((kind === 'end' ? 204 : 186) * clamp(X.H() / 844, .62, 1.05), F);   // 屏矮就跟着小，气泡才压不到角；和小程序 run-pet/space.js 同一条
        g.noCard = 1; X.hideP(1); g.own = 1;

        /* ---------- 钟：全场只用这一只。点一下就赶到下一个落点，什么都不跳过，只是快 ---------- */
        const Q = new Set(); let rush = 0;
        const later = (ms, fn) => { const q = {at: now() + ms, go() { Q.delete(q); el.isConnected && !me.cut && fn(); }}; Q.add(q); q.id = setTimeout(q.go, still() ? Math.min(ms, 120) : rush ? Math.min(ms, 40) : ms); return q; };
        const hurry = () => { if (rush) return; rush = 1; K.skip && me.st === 'roll' && K.skip(); [...Q].sort((a, b) => a.at - b.at).forEach((q, i) => { clearTimeout(q.id); q.id = setTimeout(q.go, 16 + i * 22); }); };
        const tween = (ms, f, done) => { if (still()) { f(1); return done && done(); } let t = 0, l = now(); const k = () => { if (!el.isConnected || me.cut) return; const n = now(); t += (n - l) * (rush ? 5 : 1); l = n; const u = Math.min(1, t / ms); f(u); u < 1 ? requestAnimationFrame(k) : done && done(); }; k(); };
        /* 一样东西飞到 (x,y)，后面拖一点尾巴。side：先往旁边走再往上，绕开骰子，不从数字前面过 */
        const lob = (e, x, y, ms, s1, done, side) => { const r = e.getBoundingClientRect(), p = pm.getBoundingClientRect(), z = p.width / pm.offsetWidth, x0 = (r.left - p.left + r.width / 2) / z, y0 = (r.top - p.top + r.height / 2) / z, P = PATH[look()] || PATH.stardust; let j = 0; e.style.zIndex = 6; tween(ms, u => { const q = side ? [P(1 - Math.pow(1 - u, 2.4), x - x0, y - y0)[0], P(Math.pow(u, 1.7), x - x0, y - y0)[1], 0] : P(u, x - x0, y - y0); if (side) e.style.opacity = 1 - Math.max(0, u - .72) * 3; const s = 1 + Math.sin(u * Math.PI) * .22 - (1 - s1) * u * u * u; e.style.transform = `translate(${q[0]}px,${q[1]}px) rotate(${q[2]}deg) scale(${s})`; if (u * 7 > j && u < .9) { j++; const d = h('i', {class: 'dz__tr'}); d.style.left = x0 + q[0] + 'px'; d.style.top = y0 + q[1] + 'px'; pm.append(d); setTimeout(() => d.remove(), 320); } }, () => { e.style.zIndex = ''; done && done(); }); };

        /* ---------- 镜头：往前压、往后退 ---------- */
        const c0 = X.ct.slice(), A = X.fw(), R = X.rt(); let cz = 0, cq = 0, cx = 0, cp = 0; const cam = (z, x) => { cq = z; cp = keep(z, x || 0); return cp; };
        /* 停稳以后骰子外沿离屏边至少 24，EDGE 多留 2（靠边时透视把它拉宽一点）：骰子停哪儿都行，是镜头在 BRING 毫秒里把它带回来。小程序 run-duel/engine/ease.js 是同一条公式、同一组数 */
        const EDGE = 26, BRING = 360; let bring = null, landed = 0;
        const keep = (z, x) => { if (!landed) return x; const [d, l] = local(K.pos), g = d - (z < 0 ? z : Math.max(z, cz)), f = X.f(), m = X.W() / 2 - EDGE - DIE._.RAD * f / g; return clamp(x, l - m * g / f, l + m * g / f); };
        /* ---------- 两颗骰子 ---------- */
        const K = me.die = DIE.make(X, {D, hidden: !!o.from, heat: 0, luck: o.first ? 0 : ST().luck}), RX = .25, Rd = F - 5, rx = X.W() * Rd / X.f() * RX, rival = me.rival = DIE.rest ? DIE.rest(X, {n: N, d: Rd, x: rx, scale: 1.34}) : null;
        me.dye = DIE.dye && DIE.dye(X, K.body, rival && rival.body);
        let hk = .1, ht = .1, rk = 0, rq = kind === 'end' ? 0 : .8, rt = 0; const heat = v => { ht = v; }, foe = v => { rq = v; };

        /* ---------- 阿蓬：看着、护着、不敢看。站位用 d（多远）和 x，身子用 sq（拔高、缩）和 ln（歪） ---------- */
        const HOME = [F, -X.W() * F / X.f() * .1], pose = {d: HOME[0], x: HOME[1], sq: 0, ln: 0, eye: null, v: 5, walk: 0}; let seen = '';
        X.put(HOME[0], HOME[1]); X.raw('idle'); if (kind === 'end') X.hopY = still() ? 0 : 7;
        const view = (k, f) => { const s = k + f; if (seen === s) return; seen = s; X.view(k, f); }, raw = (k, ms) => { seen = ''; pose.eye = null; X.raw(k, ms); };
        const eyes = x => { const p = g3.petBox().x, d = x - p; view(d < -34 ? 'walk' : d > 46 ? 'walkr' : 'walkf', 1); };
        /* 它可以在自己那颗后面、旁边，不许走到前面挡住它：走得比那颗近的时候，身子靠左让开 */
        const clear = (d, x) => { if (!rival || d > Rd + 2) return x; const k = Math.min(1, (Rd + 2 - d) / 2), m = cx + (d - cz) * (rx - rival.body.R - .4 - cx) / (Rd - cz) - 6.6; return x > m ? x + (m - x) * k : x; };
        const watch = () => { pose.eye = () => K.at ? K.at().x : 195; }, step = (d, x, v) => { pose.d = d; pose.x = x; pose.v = v || 5; }, home = v => { step(HOME[0], HOME[1], v); pose.sq = pose.ln = 0; };
        const flinch = v => { if (!still()) { X.squash(-3.2 * v); X.sh.vs += (Math.random() < .5 ? -1 : 1) * .8 * v; } };

        /* 把骰子转到某一面朝着人：看见那个数是暖的，就知道是幸运 */
        let tq = null; const turn = (n, ms) => { if (!n || !X.toy || !K.body) return; if (K.turn && n <= 5 || K.turn && n === 20) return K.turn(n === 20 ? 0 : n, {ms}); const B = K.body, m = B.m, G = DIE._, T3 = X.T3, l = local(m.position), y = X.yaw(), q = G.qm([0, Math.sin(y / 2), 0, Math.cos(y / 2)], G.pose(n, Math.atan2(cx - l[1], l[0] - cz))); B.tex(null); B.face(n); tq = {a: m.quaternion.clone(), b: new T3.Quaternion(...q), t: 0, d: (still() ? 1 : ms || 320) / 1000, y: m.position.y}; };
        const local = p => { const x = p.x - c0[0], z = p.z - c0[1]; return [x * A[0] + z * A[1], x * R[0] + z * R[1]]; };
        /* ---------- 每一帧 ---------- */
        let held = null, used = 0, charge = 0, taunt = 0, rollAt = 0, shuf = 0, ph0 = 0; me.hot = () => [hk, rk];
        g.step = (dt, t) => {
          if (held && X.toy) K.carry(at(held.p), dt); K.step && K.step(dt); if (tq && (held || me.st === 'roll')) tq = null; if (tq) { tq.t = Math.min(1, tq.t + dt / tq.d); const u = tq.t, m = K.body.m; m.quaternion.copy(tq.a).slerp(tq.b, u * u * (3 - 2 * u)); m.position.y = tq.y + Math.sin(u * Math.PI) * .9; if (u === 1) { m.position.y = tq.y; tq = null; } }
          cz += (cq - cz) * (1 - Math.exp(-dt * (cq < 0 ? 5 : 3.2))); if (bring) { bring.t += dt * 1000 / BRING; const u = Math.min(1, bring.t); cx = bring.a + (cp - bring.a) * u * u * (3 - 2 * u); if (u === 1) bring = null; } else cx += (cp - cx) * (1 - Math.exp(-dt * 5)); X.ct[0] = c0[0] + A[0] * cz + R[0] * cx; X.ct[1] = c0[1] + A[1] * cz + R[1] * cx;
          charge *= Math.exp(-dt * 1.1); if (held) ht = .14 + .7 * Math.min(1, charge);
          hk += (ht - hk) * (1 - Math.exp(-dt * 13)); rk += (rq - rk) * (1 - Math.exp(-dt * 11)); if (me.free) return; if (t - rt > 32) { rt = t; if (me.st !== 'roll') K.heat && K.heat(hk); rival && rival.heat && rival.heat(clamp(rk * (me.st === 'wait' ? .9 + Math.sin(t / 420) * .1 : 1), 0, 1)); }
          if (!me.still) { const px = clear(pose.d, pose.x), p = [c0[0] + A[0] * pose.d + R[0] * px, c0[1] + A[1] * pose.d + R[1] * px], ux = p[0] - X.pos[0], uz = p[1] - X.pos[1], L = Math.hypot(ux, uz), m = Math.min(L, dt * pose.v * (1 + L)); if (L > .02) { X.pos[0] += ux / L * m; X.pos[1] += uz / L * m; } }
          if (me.st === 'roll' && !still()) { const e = Math.min(1, (t - rollAt) / 2600), w = 5 + e * 9; ph0 += w * dt; pose.ln = Math.sin(ph0) * (.05 + .1 * e); if (t > shuf) { shuf = t + 420 - 200 * e; pose.x = HOME[1] - .4 + (pose.x > HOME[1] - .4 ? -.55 : .55); X.squash(-.9 - e); } }   // 越滚越坐不住：来回倒脚，越倒越快
          X.sh.vq += pose.sq * 210 * dt; X.sh.vs += pose.ln * 150 * dt; if (pose.eye && !a.busy) eyes(pose.eye());
          if (me.st === 'wait' && !held && !still() && t > taunt) { taunt = t + 2300 + Math.random() * 1300; taunts[ti++ % taunts.length](); }
        };
        /* 轮到你、你还没动手时：碰碰自己那颗、探头看你、摊手。隔两三秒换一样 */
        let ti = 0; const taunts = [() => { raw('poke', 1050); rival && rival.hop && rival.hop(7); foe(1); later(500, () => foe(.8)); }, () => { raw('sniff', 1300); step(HOME[0] - 2.4, HOME[1] + .4, 3); later(1300, () => me.st === 'wait' && home(3)); }, () => { raw('talk', 1100); X.hop(0); }];

        /* ---------- 进场：开局轻快；路上从故事里飞过来；结尾它先一屁股坐下来，把自己那颗震亮 ---------- */
        if (kind === 'end' && !still()) { later(330, () => { vibrate(45); SFX.play('knock', {v: .6}); X.puff(X.pos[0], X.pos[1], 7); X.squash(-9); rival && rival.hop && rival.hop(12); foe(1); later(420, () => foe(.8)); }); } else foe(.8);
        if (o.from) later(kind === 'end' ? 420 : 0, () => arrive(o.from)); else later(BEAT.ready[kind], ready);
        const dot = () => { const d = h('i', {class: 'dz__dot'}); d.innerHTML = D20; pm.append(d); return d; };
        function arrive(r) { const c = X.proj(K.home[0], K.r, K.home[1]), d = dot(), s = Math.max(.1, r.w / 140), x0 = r.x + r.w / 2, y0 = r.y + r.w / 2; pose.eye = () => d._x || x0;
          tween(BEAT.fly, u => { const e = u * u * (3 - 2 * u), x = d._x = x0 + (c.x - x0) * e, y = y0 + (c.y - y0) * e - Math.sin(u * Math.PI) * 74, z = s + (1 - s) * u * u; d.style.transform = `translate(${x - 70}px,${y - 70}px) scale(${z}) rotate(${u * u * 380}deg)`; }, () => { d.remove(); if (!X.toy) return; K.show(); SFX.play('die', {v: .9}); SFX.play('knock', {v: .4}); vibrate(kind === 'end' ? 26 : 12); flinch(kind === 'end' ? 1 : .6); later(BEAT.ready[kind], ready); }); }
        let cue = null, asking = null; const arrow = () => { if (cue) return; cue = X.cue('up', () => { if (!(X.toy && !held && !asking && me.st === 'wait')) return null;
          /* 图 62 见方，画着的那一截在中心上 23、下 26：在阿蓬脚下和骰子头顶中间那一段里升，两头各让 6；地方不够就缩小，再不够就先缩没（回 null 会把它整个收掉）。小程序 run-duel/engine/ease.js 的 arrow 是同一条公式、同一组数 */
          const p = K.pos, c = K.at(), foot = g3.petBox().b, top = c.y - c.r, room = top - foot - 12, k = Math.min(1, (room - 4) / 49); if (k < .4) { cue.px = .01; return X.V(p.x, p.y, p.z); } const u = now() / 1000 * .9 % 1, y0 = X.proj(p.x, p.y, p.z).y, one = y0 - X.proj(p.x, p.y + 1, p.z).y;
          cue.px = 62 * k; return X.V(p.x, p.y + (y0 - (top - 6 - 26 * k) + u * clamp(room - 49 * k, 0, 56)) / one - u * 2.4, p.z); }); };
        /* 它问你的时候，箭头先收着：等你看完，或者点一下、拎起来，箭头才出来 */
        const heard = () => { if (!asking) return; clearTimeout(asking); asking = null; me.st === 'wait' && !held && say(''); arrow(); };
        /* 贴着骰子下沿 */
        const seat = () => { if (!bon.length) return; const c = K.at ? X.proj(K.home[0], K.r, K.home[1]) : {x: 195, y: 620}, z = K.at ? K.at().r : 66; row.style.top = Math.min(X.H() - 92, c.y + Math.max(58, z) + 22) + 'px'; };
        function ready() { if (me.st !== 'in') return; me.st = 'wait'; rush = 0; taunt = now() + 2000; const t = kind === 'end' ? o.sayEnd || SAY.end : o.say; say(t, 0); raw('talk', 1300); seat(); row.classList.add('on'); if (o.first) arrow(); else { asking = setTimeout(heard, 1300 + String(t || '').length * 120); turn(ST().luck, 460); } act.replaceChildren(btn('掷', () => cast(), 'sr')); read((t || '') + (plus ? '。这一掷另外加 ' + plus : '')); }

        /* ---------- 拎起、甩出去 ---------- */
        const at = p => { const x = clamp((p.x - X.W() / 2) * D / X.f(), -px(150, D), px(150, D)), y = clamp(9.6 - (p.y - hz) * D / X.f(), K.r, 9); return [X.ahead(D, x), y]; };
        const mine = p => { const c = K.at ? K.at() : X.proj(K.pos.x, K.pos.y, K.pos.z); return Math.hypot(p.x - c.x, p.y - c.y) < 96; };
        const grab = p => { if (asking) heard(); held = {l: p, h: [[p.x, p.y, now()]], mv: 0, p, t: now()}; charge = 0; if (K.grab) K.grab(); else X.toy.run = 0; say(''); a.set('idle'); seen = ''; watch(); step(HOME[0] - 1.6, HOME[1], 4); pose.sq = -.06; vibrate(10); SFX.cue('grab'); };
        g.down = p => { if (me.st === 'ask' && mine(p)) return again(p); if (me.st === 'wait') { if (!held && mine(p)) grab(p); else heard(); return; } if (me.st === 'roll' || me.st === 'sum' || o.after && me.st === 'done') hurry(); };
        g.move = p => { if (!held) return; const m = Math.hypot(p.x - held.p.x, p.y - held.p.y); K.spin(p.x - held.p.x, p.y - held.p.y); held.mv += m; charge = Math.min(1.1, charge + m / 620); if (held.mv > (held.tk || 40)) { held.tk = held.mv + 46; SFX.play('die', {v: .16, rate: 1.25}); vibrate(3); flinch(.18); } held.p = p; held.h.push([p.x, p.y, now()]); if (held.h.length > 6) held.h.shift(); };
        g.up = p => { if (!held) return; const q0 = held, q = held.h, a0 = q[0], a1 = q[q.length - 1], dt = Math.max(16, a1[2] - a0[2]), v = p && p.off ? [0, 0] : [(a1[0] - a0[0]) / dt, (a1[1] - a0[1]) / dt]; const still1 = Math.hypot(v[0], v[1]) < .12, back0 = p && !p.off && still1 && Math.hypot(p.x - q0.l.x, p.y - q0.l.y) < 70, long = now() - q0.t > 320; held = null;
          /* 第一次碰它，松手的这一下顺便问系统要晃动。只是碰了碰就放回去；已经推出去了就等系统答完再滚 */
          if (SHAKE.ask) { const z = SHAKE.request(); if (back0) return lay(); me.hold = 1; z.then(() => { me.hold = 0; el.isConnected && cast(v); }); return; }
          back0 && long ? lay() : cast(v); };
        const lay = () => { K.drop ? K.drop() : 0; K.turn && K.turn(o.first ? 0 : ST().luck, {ms: 260}); pose.eye = null; home(4); pose.sq = 0; heat(.1); arrow(); };
        me.shake = v => { if (me.st === 'wait' && !held && !me.hold) { heard(); vibrate(12); cast(v); } }; me.slosh = (x, y) => K.slosh && K.slosh(x, y); me.busy = () => !!held || !!me.hold;

        /* ---------- 滚：它的眼睛一直跟着。快停的时候，要是这几个数里有的够、有的不够，它就慌了 ---------- */
        const close1 = g0 => Math.abs(g0) < 2 ? 1 : Math.abs(g0) === 2 ? .85 : Math.abs(g0) === 3 ? .4 : 0;
        function cast(v) {
          if (me.st !== 'wait') return; me.st = 'roll'; landed = 0; rush = 0; rollAt = now(); shuf = 0; held = null; lead && lead.classList.add('bye'); clearTimeout(asking); asking = null; cue && cue.off(); act.replaceChildren(); say(''); v || SFX.cue('grab'); SFX.play('whoosh', {v: .8});
          a.set('idle'); seen = ''; watch(); step(HOME[0] - 1.6, HOME[1], 5); pose.sq = .04; foe(.45);
          const n = roll(), lk = o.first ? 0 : ST().luck; me.lk = lk; me.lucky = n < 20 && n <= lk; { const t = n === 20 ? 20 : me.lucky ? n : n + plus; me.got = {n, total: t, ok: me.lucky || t >= N, re: used, lucky: me.lucky}; } const tense = n === 20 || me.lucky ? .7 : n >= N ? .5 * close1(n - N) : close1(n + plus - N), edge = q => { const b = (q || []).map(k => k + plus >= N || k <= lk); return b.includes(true) && b.includes(false); };
          K.throw(v, n, (k, d) => { d = d || {}; if (!el.isConnected || rush) return; if (k === 'bounce') { flinch(clamp(d.v || 0, .1, 1)); if (!d.i && rival && rival.hop) rival.hop(4); } else if (k === 'slow') { cam(.2 + .35 * tense); if (edge(d.near)) { pose.sq = .2; step(HOME[0] - 3, HOME[1], 5); say(SAY.edge, 900); } else pose.sq = .1; } }, {tense}).then(() => me.cut || land(n, tense));
        }
        me.cast = cast;

        /* ---------- 落定 → 停 → 加成 → 比 ---------- */
        function land(n, tense) {
          me.st = 'sum'; me.landed = now(); pose.ln = 0; if (!still()) pose.x = HOME[1] - .95;   // 滚的时候它左右倒脚，停稳了一律站回靠左那一脚，不挨着自己那颗
          landed = 1; cam(cq, cp); bring = {a: cx, t: 0}; if (still()) { cx = cp; bring = null; } let tot = n; const gap = n + plus - N, sure = n >= N, near = !sure && Math.abs(gap) < 3, tone = sure ? 'sure' : near || gap >= 0 ? 'near' : 'far';
          SFX.cue(n === 20 ? 'crit' : 'slam'); vibrate(n === 20 ? [40, 40, 40, 40, 90] : 26);
          say(''); heat(1); if (!sure && plus) { pose.sq = -.05; raw('sniff'); } else watch();
          /* 落在幸运面上：小得可怜，加成一颗没动，看着就是输。它先得意，然后停一口气，剩下的归 win.js */
          if (me.lucky) { row.classList.add('hush'); heat(0); foe(1); seen = ''; pose.eye = null; pose.sq = 0; home(7); say(SAY.fool(n), BEAT.fool[0] + 120); later(130, () => { raw('talk', BEAT.fool[0]); X.squash(3); rival && rival.hop && rival.hop(8); }); later(BEAT.fool[0] + 130, () => { view('idle', 8); later(BEAT.fool[1], () => { row.classList.add('bye'); verdict(n, n); }); }); return; }
          /* 东西一样一样飞过来，先在骰子肩上凑成一个「+几」，看清了，再一下并进去：13 旁边挂着 +4，然后变成 17 */
          const here = () => K.at ? K.at() : X.proj(K.pos.x, K.pos.y, K.pos.z), fin = () => later(!sure && gap < 0 && near && !o.first ? BEAT.short : o.first ? 0 : 90, () => verdict(n, tot)), cross = !sure && gap >= 0;
          if (!bon.length) return later(BEAT.hold[0] + (BEAT.hold[1] - BEAT.hold[0]) * (o.first ? 0 : tense), fin);
          if (n === 20) { row.classList.add('bye'); return later(BEAT.hold[0] + 80, () => verdict(n, tot + plus)); }
          let sum = 0, left = bon.length; const tag = h('span', {class: 'dz__plus', 'aria-hidden': 'true'}); pm.append(tag); const dock = () => { const p = here(), W = pm.offsetWidth; return [clamp(p.x + p.r * 1.02, 40, W - 40), p.y - p.r * .92]; }, put = (u, s) => { const [x, y] = dock(), p = here(); tag.style.transform = `translate(${x + (p.x - x) * u}px,${y + (p.y - y) * u}px) translate(-50%,-50%) scale(${s})`; };
          const pop = () => tween(170, u => put(0, 1 + .28 * Math.sin(u * Math.PI)));
          const got = b => { b.el.classList.add('used'); b.el.style.opacity = ''; left--; sum += b.n; tag.textContent = '+' + sum; tag.classList.add('on'); pop(); SFX.bell(330 * Math.pow(2, Math.min(14, sum) * 2 / 12), 0, .09); SFX.play('tick', {v: .6}); vibrate(8); hk = .8; if (!sure) { flinch(.4); step(pose.d + .3, pose.x - .06, 7); } if (!left) later(sure ? 200 : cross ? 60 : 260, cross ? breath : merge); };
          const merge = () => { tween(still() ? 1 : 230, u => { const k = u * u * (2.2 - 1.2 * u); put(k, 1 - .55 * k); tag.style.opacity = 1 - Math.max(0, u - .8) * 5; }, () => { tag.remove(); tot = n + sum; K.face && K.face(String(tot), {ms: 260}); K.body && K.body.kick && K.body.kick(1); hk = 1.3; SFX.play('knock', {v: .7}); vibrate(cross ? 46 : 20); read('掷出 ' + n + '，加 ' + sum + '，一共 ' + tot);
            if (cross) { X.puff(K.pos.x, K.pos.z, 5); rival && rival.hop && rival.hop(9); foe(.3); step(HOME[0] + 3, HOME[1] - .8, 9); X.squash(-7); cam(0); view('idle', 10); } later(300, fin); }); };
          /* 这一下并进去就过了：它先慌，停一口气 */
          const breath = () => { heat(.4); foe(1); say(SAY.wait, 620); view('walkb', 1); pose.sq = -.12; later(BEAT.breath * .6, () => { view('walkq', 1); pose.sq = 0; }); later(BEAT.breath, () => { heat(1); merge(); }); };
          later(BEAT.hold[0] + (BEAT.hold[1] - BEAT.hold[0]) * (sure ? .2 : tense), () => bon.forEach((b, i) => later(i * (bon.length > 3 ? 140 : 160), () => { const [x, y] = dock(); lob(b.el, Math.min(pm.offsetWidth - 30, x + 14), y, BEAT.wing[tone] + 60, .45, () => got(b), 1); })));
        }
        /* 交给输赢组：从这里到它演完，阿蓬、两颗骰子的光都归它 */
        function verdict(n, tot) {
          const lucky = !!me.lucky, ok = lucky || tot >= N, luck = o.first ? 0 : ST().luck, again1 = !ok && !used && luck > 0; cam(0); pose.sq = pose.ln = 0; pose.eye = null; seen = ''; say(''); read((n === 20 ? '掷出 20' : lucky ? '掷出 ' + n + '，落在幸运面上' : '一共 ' + tot) + '，要 ' + N + '。' + (ok ? tot === N && n !== 20 && !lucky ? '刚好够到，过了' : '过了' : '差 ' + (N - tot) + ' 点，没过')); me.free = 1; rush = 0;
          me.st = again1 ? 'show' : 'done'; WIN.play({X, die: K, rival, pm, el, say, later, ok, n, luck: me.lk, landed: me.landed, total: n === 20 ? 20 : tot, need: N, crit: n === 20, lucky, kind, again: again1}).then(() => { if (me.cut) return; rush = 0;
            if (!again1) return out({n, total: tot, ok, re: used, lucky}); me.free = 0; choose(n, tot); });
        }

        /* ---------- 只剩一颗星：它一步一步过来收你的骰子。再把骰子拎起来（或者点那颗星）就是再掷 ---------- */
        let take = null; const back = () => { bon.forEach((b, i) => { const m = b.el.style.transform; b.el.classList.remove('used'); if (still() || !m) { b.el.style.transform = ''; return; } const an = b.el.animate([{transform: m, opacity: 0}, {transform: 'none', opacity: 1}], {duration: 300, delay: i * 26, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards'}); b.el.style.transform = ''; }); };
        function choose(n, tot) {
          me.st = 'ask'; const L = ST().luck, star = btn('再掷', () => again(), 'pri dz__star2'), i = h('span', {class: 'dz__stars n' + L}, ...Array.from({length: L}, () => { const e = h('i', {class: 'dz__star'}); e.innerHTML = STAT_IC.luck; return e; })); i.classList.add('full'); const e0 = h('span', {class: 'dz__stars left', 'aria-hidden': 'true'}, ...Array.from({length: L}, () => { const e = h('i', {class: 'dz__no'}); e.innerHTML = STAT_IC.luck; return e; })), cost = h('span', {class: 'dz__cost'}, i, e0); cost.children[0].insertAdjacentHTML('afterend', '<svg class="dz__to" viewBox="0 0 12 20" aria-hidden="true"><path d="M2 3l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'); star.append(cost); star.setAttribute('aria-label', '再掷一次，花光 ' + L + ' 颗幸运，剩 0 颗');
          act.classList.add('is-ask'); act.replaceChildren(btn('认了', () => { if (me.st !== 'ask') return; me.st = 'done'; act.replaceChildren(); act.classList.remove('is-ask'); out({n, total: tot, ok: false, re: used}); }, 'dz__quit'), star); say(SAY.ask, 0); heat(.55); seen = '';
          const n0 = now(), d1 = HOME[0] - 5.7, rv = rival && rival.at(), x1 = rv ? Math.min(HOME[1], (rv.x - rv.r - 120 - X.W() / 2) * d1 / X.f()) : HOME[1]; take = later(700, function go() { if (me.st !== 'ask') return; const s = Math.min(5, Math.floor((now() - n0) / 700)); step(HOME[0] + (d1 - HOME[0]) * s / 5, HOME[1] + (x1 - HOME[1]) * s / 5, 4); raw(s < 5 ? 'walkf' : 'idle', s < 5 ? 420 : 900); X.squash(-1.5); heat(.55 - s * .07); take = later(s < 5 ? 700 : 1500, go); });
          me.again = again;
        }
        function again(p) {
          if (me.st !== 'ask') return; me.st = 'in'; used = 1; const L = ST().luck, q = K.at ? K.at() : {x: 195, y: 560}, z = pm.getBoundingClientRect(), f = z.width / pm.offsetWidth;
          const fly = [...act.querySelectorAll('.dz__star')].map(s => { const c = s.cloneNode(true), r = s.getBoundingClientRect(); c.classList.add('fly'); c.style.left = (r.left - z.left) / f + 'px'; c.style.top = (r.top - z.top) / f + 'px'; c.style.width = c.style.height = r.width / f + 'px'; return c; }); pm.append(...fly);
          act.replaceChildren(); act.classList.remove('is-ask'); statAdd('luck', -L, '重掷'); SFX.cue('shake'); vibrate([12, 30, 24]);
          raw('poke', 700); X.hop(1); home(9); say(SAY.re, 1100); back();
          K.reset(); K.face && K.face(null); turn(L, 240);   // 先看清手里有什么，再烧掉
          const on = () => { hk = 1; heat(.2); foe(.8); me.st = 'wait'; rush = 0; taunt = now() + 2200; act.replaceChildren(btn('掷', () => cast(), 'sr')); };
          /* 手里几颗就飞几颗，一起扑进去；最后一颗到，金色烧掉 */
          let left = fly.length; const w = p ? 200 : 340; fly.forEach((c, i) => later(i * 34, () => lob(c, q.x, q.y, w, .5, () => { c.remove(); hk = 1.2; SFX.play('tick', {v: .5}); if (--left) return; K.luck && K.luck(0, {burn: 1, ms: 600}); on(); later(700, () => me.st === 'wait' && !held && turn(20, 320)); if (p && me.dn) grab(me.dn); })));
          if (p) me.dn = p;
        }
        { const mv = g.move, up = g.up; g.move = p => { if (me.dn) me.dn = p; mv(p); }; g.up = p => { me.dn = null; up(p); }; }

        /* 开局后面还有两屏：把输赢那场的灯收掉，阿蓬和骰子还给我 */
        const calm = () => { if (WIN.leave) { WIN.leave(); return; } const w = WIN.stage; if (!w || !w.live) return; const u = [w.U.dim, w.U.ka, w.U.kb, w.U.lit, w.scr.core, w.scr.veil, w.scr.beams, w.Pu.hers, w.Pu.on].filter(Boolean); w.sag = 0; w.tick = (t, dt) => { const k = Math.exp(-dt * 7); u.forEach(q => { q.value *= k; }); if (u[0].value < .02) w.free(); }; };

        /* ---------- 交还给故事：路上那颗再飞回它原来那个字后面 ---------- */
        function out(r) {
          const ctx = {X, K, rival, turn, rx, Rd, clear, local, ground: (d, sx) => [c0[0] + A[0] * d + R[0] * sx, c0[1] + A[1] * d + R[1] * sx], say, act, row, foot, pm, el, btn, later, tween, lob, cam, pose, step, raw, view, home, heat, foe, kind, HOME, F, D, close: () => close(r), a, me, still};
          if (o.after) { calm(); me.free = 0; me.still = 1; return o.after(r, ctx); }
          if (kind !== 'mid' || !o.from || !K.at || still()) return close(r);
          fly(r);
        }
        me.fly = r => { if (!o.from || r && kind !== 'mid' || !X.toy || !X.toy.m.visible || still()) return close(r); fly(r); };
        function fly(r) {
          const p = K.at(), d = dot(), f = o.from, s0 = p.r / 66, s1 = f.w / 140; if (r) { d.classList.add(r.lucky ? 'luck' : r.ok ? 'ok' : 'no'); d.append(h('b', {text: String(r.total)})); } X.toy.m.visible = false; X.toy.sh && (X.toy.sh.visible = false); eyes(p.x);
          d.style.zIndex = 60; ph().append(d); close(r); let chip = null; setTimeout(() => { if (kind !== 'mid') return; chip = [...(SCR || el).querySelectorAll('.dz-die,.dz-dot')].pop(); if (chip) chip.style.visibility = 'hidden'; }, 0);
          const x0 = p.x, y0 = p.y; let u0 = 0, l = now(); const run = () => { const n = now(); u0 += (n - l) / 420; l = n; const u = Math.min(1, u0), e = u * u * (3 - 2 * u), x = x0 + (f.x + f.w / 2 - x0) * e, y = y0 + (f.y + f.w / 2 - y0) * e - Math.sin(u * Math.PI) * 40, z = s0 + (s1 - s0) * e; d.style.transform = `translate(${x - 70}px,${y - 70}px) scale(${z}) rotate(${e * -360}deg)`; if (u < 1 && d.isConnected) return requestAnimationFrame(run); if (chip) chip.style.visibility = ''; d.remove(); }; run();
        }
      }
    });
  }
  /* 图四周的空白裁掉，几样东西才真的一样大、站在一条线上 */
  const snug = src => { const im = h('img', {src, alt: ''}), fit = () => { try { const w = im.naturalWidth, hh = im.naturalHeight; if (!w || im._s) return; im._s = 1; const c = h('canvas', {width: w, height: hh}), x = c.getContext('2d', {willReadFrequently: true}); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, w, hh).data; let a = w, b = hh, e = 0, f = 0; for (let i = 0; i < hh; i++) for (let j = 0; j < w; j++) if (d[(i * w + j) * 4 + 3] > 40) { a = Math.min(a, j); e = Math.max(e, j); b = Math.min(b, i); f = Math.max(f, i); } if (e <= a || f <= b || e - a > w * .94 && f - b > hh * .94) return; const q = h('canvas', {width: e - a + 1, height: f - b + 1}); q.getContext('2d').drawImage(c, a, b, q.width, q.height, 0, 0, q.width, q.height); im.src = q.toDataURL(); } catch (_) {} }; im.complete && im.naturalWidth ? fit() : im.addEventListener('load', fit, {once: true}); return im; };
  let force = null; const roll = () => { if (force) { const n = force; force = null; return n; } return 1 + Math.floor(Math.random() * 20); };
  return {open, D20, actor, still, BEAT, SAY, SHAKE, get cur() { return cur; }, set force(n) { force = n; }, get force() { return force; }};
})();

/* 故事里的图跟着手指走。
   ① 图先被盖着，滑到它时从下往上揭开；揭开过就不再盖回去，也不再逐帧重画，所以来回滑不会闪；
   ② 图在框里走得比页面慢一点。能用滚动时间线就交给它（和页面同一拍），不能用就直接按滚动位置算，不追、不缓动，所以不会跳。
   框本身一动不动：原页面有两段代码轮流改同一个框的位置（按进度缩放、跟着手机歪），在 run.css 里都停了。
   揭开的边按主题换：星尘渐显、纸本平推、末世化霜、城市百叶。 */
const LENS = (() => {
  const EDGE = {stardust: 'soft', paper: 'flat', survival: 'melt', cyber: 'slat'}, pc = v => (v * 100).toFixed(2) + '%', AUTO = !!(window.CSS && CSS.supports('(animation-timeline:view()) and (view-timeline-name:--a)'));
  const WAVE = Array.from({length: 61}, (_, i) => { const x = i / 60 * 6.283; return .5 + .3 * Math.sin(x * 1.5 + .6) + .2 * Math.sin(x * 3.2 + 2); });
  const cut = {
    soft: p => [`linear-gradient(to top,#000 ${pc(p * 1.35 - .35)},transparent ${pc(p * 1.35)})`, ''],
    flat: p => [`linear-gradient(to top,#000 ${pc(p)},transparent ${pc(p)})`, ''],
    melt: p => ['', 'polygon(' + WAVE.map((w, i) => pc(i / 60) + ' ' + pc(1 - clamp(p * 1.6 - w * .6, 0, 1))).join(',') + ',100% 100%,0 100%)'],
    slat: p => { const n = 9, a = []; for (let i = 0; i < n; i++) { const b = i / n, e = b + clamp(p * 1.8 - b * .8, 0, 1) / n; a.push(`#000 ${pc(b)},#000 ${pc(e)},transparent ${pc(e)},transparent ${pc((i + 1) / n)}`); } return [`linear-gradient(to top,${a.join(',')})`, '']; }
  };
  const _hero = hero; hero = function () { const el = _hero.apply(this, arguments), im = el.querySelector('img'), s = h('span', {class: 'lens'}), c = h('span', {class: 'lens__c'}); im.replaceWith(s); c.append(im); s.append(c); return el; };
  let raf = 0; const seen = new Set();
  const topOf = (e, rd) => { let y = 0; while (e && e !== rd) { y += e.offsetTop; e = e.offsetParent; } return e ? y : null; };
  function tick() {
    raf = 0; const rd = SCR && SCR.querySelector('.rd'); if (!rd) return; const H = rd.clientHeight; let more = 0;
    rd.querySelectorAll('.hero .lens').forEach(s => {
      const el = s.parentNode, y0 = topOf(el, rd), hh = el.offsetHeight; if (y0 == null || !hh) return; const y = y0 - rd.scrollTop, c = s.firstChild; if (y > H + 80 || y + hh < -80) return;
      if (!AUTO && !DICE.still()) c.firstChild.style.translate = '0 ' + (clamp((y + hh / 2 - H / 2) / ((H + hh) / 2), -1, 1) * 11).toFixed(2) + '%';
      if (s._p >= 1) return; const key = S.g.id + '/' + S.ci; if (DICE.still() || seen.has(key + S.t0)) s._p = 1; else { const t = clamp((.84 - y / H) / .36, 0, 1); s._to = Math.max(s._to || 0, t); s._p = (s._p || 0) + (s._to - (s._p || 0)) * .2; if (s._to >= 1 && s._p > .992) s._p = 1; else if (Math.abs(s._to - s._p) > .002) more = 1; }
      if (s._p >= 1) { seen.add(key + S.t0); s.style.webkitMaskImage = s.style.maskImage = s.style.clipPath = 'none'; s.classList.add('lens--on'); return; }
      const [g, k] = cut[EDGE[ph().dataset.look] || 'soft'](s._p); s.style.webkitMaskImage = s.style.maskImage = g || 'none'; s.style.clipPath = k || 'none';
    });
    if (more) kick();
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
  document.addEventListener('scroll', kick, {capture: true, passive: true}); addEventListener('resize', kick);
  const _oc = openChapter; openChapter = function () { const r = _oc.apply(this, arguments); tick(); kick(); setTimeout(kick, 400); return r; };
  return {kick, AUTO};
})();

/* 一整局：开局掷点数 → 照常走剧情 → 路上一次检定，过了开支线 → 结局前再掷一次。故事页的版式一律不动 */
const RUN = (() => {
  const JK = {spell: 'spell', sort: 'order', match: 'match', classify: 'sorting', choice: 'choice', branch: 'story'};
  const R = () => RUNS[S.g.id] || RUNS['*'], FP = () => (S.run = S.run || {});
  const lines = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean);

  /* 题：用发布者手里那几种题型的格式填，这里翻成题要的数据 */
  const data = q => { if (!q) return null; const o = lines(q.o), b = {k: q.k, q: q.q, ok: q.ok || '', no: q.no || '再想想。', h: [], n: ''};
    if (q.k === 'order') return o.length > 1 ? {...b, o, w: q.w || ''} : null;
    if (q.k === 'spell') { const a = [...String(q.ans || '')]; return a.length ? {...b, ans: a.join(''), pool: [...new Set(String(q.pool || '').split(/\s+|(?=[\u4e00-\u9fff])/).filter(Boolean).concat(a))]} : null; }
    if (q.k === 'choice') return o.length > 1 ? {...b, o: o.map(t => [t.replace(/^\*/, ''), t[0] === '*' ? 1 : 0, ''])} : null;
    if (q.k === 'match') { const p = o.map(t => t.split('=')).filter(p => p[1]); return p.length > 1 ? {...b, o: p.map(p => [p[0].trim(), p[1].trim()]), x: []} : null; }
    if (q.k === 'image') return (q.im || []).length > 1 ? {...b, im: q.im.slice(), a: clamp(q.a || 0, 0, q.im.length - 1), h: q.h || []} : null;
    if (q.k === 'story') { const p = JN.story.parse(q.x); return p && {...b, s: p.s, a: p.a}; }
    if (q.k === 'sorting') { const p = o.map(t => t.split('=')).filter(p => p[1]); return p.length > 1 ? {...b, b: lines(q.b), o: p.map(p => [p[0].trim(), Math.max(0, parseInt(p[1]) - 1)])} : null; }
    return null; };
  /* 选择题换着来：原来那版、句号，轮流 */
  const CH = () => ['choice', 'choice-dot'].filter(k => JN.kinds[k]);
  const jn = (d, n) => ({...d, k: d.k === 'choice' ? CH()[n % CH().length] : d.k});

  const _sg = startGame; startGame = function (g, quiet) { const r = _sg.apply(this, arguments); if (!g || g.xmas || !S) return r; let c = GAMES.indexOf(g) + 1;
    S.stops.forEach(s => { if (s.n._jn) return; const d = JN.find(+g.id, s.i + 1); if (!d || !JK[d.k]) return; const w = d.k === 'sort' && ((JN.kinds.order.examples || []).find(x => x.data.r == d.r && x.data.i == d.i) || {data: {}}).data.w; s.n = {...s.n, _jn: jn({...d, k: JK[d.k], ...(w ? {w} : {})}, d.k === 'choice' ? c++ : 0)}; });
    let w = 0; Object.defineProperty(S, 'wrong', {configurable: true, get: () => w, set: v => { const up = v > w; w = v; if (up && JN.X && JN.X()) statAdd('hp', -1, '答错'); }}); return r; };

  /* 点「到了」：这一站自己的话接在正文后面，题从最后一句里长出来。点一下就不等了 */
  const _ps = playStop; playStop = function (s, cb) {
    const card = SCR && SCR.querySelector('.nx[data-i="' + s.i + '"]'); if (!s.n._jn || !card) return _ps(s, cb);
    const scr = SCR, w0 = S.wrong; if (!card.previousElementSibling || !card.previousElementSibling.classList.contains('jn-st')) JN.tell(s, s.n._jn);
    const st = card.previousElementSibling, has = st && st.classList.contains('jn-st'); if (has && s.i >= 0 && !DICE.still()) [...st.children].forEach((l, i) => l.animate([{opacity: 0}, {opacity: 1}], {duration: 600, delay: i * 260, fill: 'backwards'}));
    const fin = () => { ST().act++; if (s.i >= 0) statAdd('sta', R().tired === s.i + 1 ? -ST().sta : -1, '走到' + s.n.name.slice(0, 6)); if (ST().sta === 0) HEAL.due('sta'); const clean = S.wrong === w0 && !s._missed && s.n._jn.k !== 'story'; if (clean) { statAdd('luck', 1, '一次答对'); if (s.i >= 0) setTimeout(() => itemGive(REWARD_ORDER[s.i % REWARD_ORDER.length], s.n.name.slice(0, 8)), 1500); } if (s.n._jn.k === 'story' && s.i >= 0 && !S.ending) S.ending = endOf(s); s.score = stopScore(s); S.score = (S.score || 0) + s.score; ECHO.landed(); cb && cb(); paintStats(); };
    let on = 0; const go = () => { if (on) return; on = 1; scr.removeEventListener('pointerdown', tap, true); if (SCR !== scr || JN.X()) return; at(scr, st); setTimeout(() => SCR === scr && _ps(s, fin), 60); }, tap = e => { if (e.target.closest('.tophd,.hud2')) return; e.stopPropagation(); e.preventDefault(); go(); };
    if (!has || s.i < 0 || RUN.now) return go(); at(scr, st, 1); const n = st.textContent.length; setTimeout(() => scr.addEventListener('pointerdown', tap, true), 500); setTimeout(go, JN.fast ? 30 : Math.min(9000, 1200 + n * 62));
  };
  const at = (scr, st, soft) => { const rd = scr.querySelector('.rd'), l = st && st.lastElementChild; if (!rd || !l) return; const f = rd.getBoundingClientRect().height / rd.clientHeight, y = (l.getBoundingClientRect().bottom - rd.getBoundingClientRect().top) / f; rd.scrollTo({top: rd.scrollTop + y - 520, behavior: soft && !DICE.still() && !JN.fast ? 'smooth' : 'instant'}); };
  const endOf = s => { const o = s.n._jn.s || {}, k = Object.values(o).filter(x => x.e), es = S.g.chapters.filter(c => c.end), t = s.result || ''; const i = k.findIndex(x => t.includes(x.t.replace(/^结局 · /, '')) || x.t.includes(t)); return es[i] || es[0]; };

  /* ---------- 开局 ---------- */
  const _route = showRoute; showRoute = function () { if (!S.g.xmas && S.ci === 0 && !FP().start && !S.inEnding) return OPENING.start(); _route.apply(this, arguments); };
  const gotClue = c => { if (c.clue && !S.clues.some(k => k.id === 'peng')) S.clues.push({id: 'peng', t: c.clue, who: '阿蓬', av: '蓬', time: '线索'}); };
  /* ---------- 加成：剩下的心，和一路上跟阿蓬做过的事 ---------- */
  const deeds = () => { if (!S._legs) return []; return S.stops.filter(s => S._legs[s.i] && S._legs[s.i].done).map(s => LEGS.of(s)).slice(-3); };
  const bonus = end => { const b = Array.from({length: ST().hp}, () => ({k: 'hp', n: 1, t: '一颗心，加 1'})); deeds().forEach(l => b.push({k: 'pic', n: 1, src: l.o ? PLAY3.pic('o', l.o) : PLAY3.pic('p', l.part), t: l.name + '，加 1'})); if (!end && FP().start && FP().start.ok) b.push({k: 'clue', n: 2, src: PLAY3.pic('c', 'letter'), t: '开局赢来的线索，加 2'}); if (end && FP().side) b.push({k: 'side', n: 2, src: PLAY3.pic('c', (LEGS.tb(S.g) || {}).carry || 'letter'), t: '支线，加 2'}); return b; };
  const odds = (need, b, re) => { const p = clamp((21 - (need - b)) / 20, 0, 1); return re ? 1 - (1 - p) * (1 - p) : p; };

  /* ---------- 途中 ---------- */
  const die = (n, ok, lucky) => { const e = h('span', {class: 'dz-die' + (lucky ? ' lucky' : ok ? '' : ' no'), 'aria-label': '掷出 ' + n}); e.innerHTML = DICE.D20; e.append(h('b', {text: String(n)})); return e; };
  const _open = openChapter; openChapter = function () { const r = _open.apply(this, arguments); if (!S || S.g.xmas || !SCR || !SCR.querySelector('.rd')) return r; S.inEnding ? epilogue() : (OPENING.dot(), mid()); return r; };
  function mid() {
    const c = R(), s = S.stops[c.after - 1], f = FP(); if (!s || s.ci !== S.ci || !lines(c.side).length && !c.clue) return;
    const card = SCR.querySelector('.nx[data-i="' + s.i + '"]'), grp = card && card.closest('.grp').nextElementSibling, at0 = spots().filter(x => x[0] === c.after), q = at0[Math.min(c.p || 1, at0.length) - 1], p = grp && q && [...grp.querySelectorAll('.ln')].find(l => l.textContent.trim().endsWith(q[2])); if (!p) return;
    if (f.mid && f.mid.ok || f.start && f.start.ok && !lines(c.side).length) return side(p, c); if (f.mid) return void p.append(die(f.mid.total));
    const t = p.lastChild; if (t && t.nodeType === 3) t.data = t.data.replace(/。\s*$/, '');
    const b = h('button', {class: 'dz-dot', 'aria-label': c.ask}); b.innerHTML = DICE.D20; p.append(b); let seen = 0;
    const io = new IntersectionObserver(q => { if (!q[0].isIntersecting || seen || !SCR) return; seen = 1; io.disconnect(); if (PET.p && PET.p.say) setTimeout(() => b.isConnected && !f.mid && PET.p && PET.p.say(c.ask), 700); }, {threshold: 1, rootMargin: '-130px 0px -220px 0px'}); io.observe(b);
    b.addEventListener('click', e => { e.stopPropagation(); if (b.disabled) return; b.disabled = true; vibrate(10); stopReading && stopReading(); const q = b.getBoundingClientRect(), k = ph().getBoundingClientRect(), z = k.width / ph().offsetWidth;
      DICE.open({need: c.mid, say: c.ask, bonus: bonus(), from: {x: (q.left - k.left) / z, y: (q.top - k.top) / z, w: q.width / z}}).then(r => { if (!r) { b.disabled = false; return; } f.mid = r; b.replaceWith(die(r.total, r.ok, r.lucky)); if (r.ok) { gotClue(c); side(p, c, 1); } else { const l = h('p', {class: 'ln', text: c.miss}); l._revealed = true; p.after(l); grow([l]); } }); });
  }
  const grow = a => { if (!DICE.still()) a.forEach((e, i) => e.animate([{opacity: 0, transform: 'translateY(14px)'}, {opacity: 1, transform: 'none'}], {duration: 520, delay: 250 + i * 260, easing: 'ease-out', fill: 'backwards'})); const rd = SCR.querySelector('.rd'); rd && rd.dispatchEvent(new Event('scroll')); };
  function side(p, c, fresh) {
    const f = FP(), d = data(c.q); if (d && d.k === 'story') d.s = {...d.s, [d.a]: {...d.s[d.a], t: c.name || ''}}; const out = lines(c.side).map(t => { const l = h('p', {class: 'ln', text: t}); l._revealed = true; return l; }); let at = p; const add = e => { at.after(e); at = e; };
    if (out.length) { const b = h('div', {class: 'jn-st'}, ...out); add(b); } if (!d) { f.side = 1; return fresh && grow(out); }
    const st = {i: -1, ci: S.ci, min: 0, m: 0, nid: 'side', n: {name: c.name || '支线', addr: '', hints: [], kit: {type: 'qa'}, _jn: jn(d, GAMES.indexOf(S.g))}, done: !!f.side, result: f.res};
    const k = h('div', {class: 'nx ec-side', 'data-i': -1, role: 'button', tabindex: '0', 'aria-label': '支线：' + st.n.name}, h('div', {class: 'nx__b'}, h('div', {class: 'nx__t'}, h('span', {text: st.n.name})), h('div', {class: 'nx__r'}))), gift = () => { const l = h('p', {class: 'ln', text: c.gift}); l._revealed = true; k.after(l); return l; };
    k._st = null; k._paint = () => { k.classList.toggle('done', !!st.done); if (st.done) ECHO.settle(k, st); }; k._paint();
    k.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); k.click(); } }); k.addEventListener('click', () => { if (st.done || S._sheetOpen) return; S._sheetOpen = true; const si = S.si, tr = S.trace, ri = S.right; playStop(st, () => { S._sheetOpen = false; S.si = si; S.trace = tr; S.right = ri; f.side = 1; f.res = st.result; vibrate([20, 40, 60]); if (c.gift) { const g = gift(); setTimeout(() => grow([g]), 60); } }); });
    add(k); if (st.done && c.gift) gift(); if (fresh) grow([...out, k]);
  }
  const _tell = JN.tell; JN.tell = (s, d) => s.i < 0 ? undefined : _tell(s, d);

  /* ---------- 结尾 ---------- */
  /* 一章讲完，接着就是下一章：中间不再停在地图和封面上，标题自己走过去 */
  const _leave = leaveChapter; leaveChapter = function () { const f = FP(); if (S.g.xmas) return _leave.apply(this, arguments); if (S._leaving || f.busy) return; const pend = !S.inEnding && S.stops.find(s => s.ci === S.ci && !s.done); if (pend) return toast('还有一站没到：' + pend.n.name);
    if (S.inEnding) return ECHO.carry(() => finale(), '.sc__tt'); if (S.ci < S.route.length - 1) { S.ci++; return ECHO.carry(() => openChapter(), '.chh'); }
    const go = () => { S.ending = S.ending || S.g.chapters.find(x => x.end); S.inEnding = true; openChapter(); }; if (f.end) return go();
    f.busy = 1; const c = R(), b = SCR.querySelector('.ec-go'), k = ph().getBoundingClientRect(), z = k.width / ph().offsetWidth, q = b && b.offsetParent ? b.getBoundingClientRect() : {left: k.left + 172 * z, top: k.top + 600 * z, width: 46 * z, height: 46 * z}; const y = clamp((q.top + q.height / 2 - k.top) / z, 200, 780), x = (q.left + q.width / 2 - k.left) / z; if (b) b.style.visibility = 'hidden';
    DICE.open({need: c.end, end: 1, say: '最后一次，我陪你掷。', bonus: bonus(1), from: {x: x - 23, y: y - 23, w: 46}}).then(r => { f.busy = 0; if (!r) { if (b) b.style.visibility = ''; return; } f.end = r; S.ending = tail(S.ending || S.g.chapters.find(x => x.end), r.ok); go(); }); };
  /* 选的结局不变；掷过了是圆满的那一版，没掷过是留着遗憾的那一版 */
  const nm = e => e.name.replace(/^结局\s*·\s*/, ''), tail = (e, ok) => { const c = R(), alt = !ok && c.bad && c.bad[nm(e)], more = ok ? c.win : alt ? '' : c.lose, b = alt ? [...e.blocks.filter(x => x.k !== 'text'), {k: 'text', text: alt}] : e.blocks; return {...e, blocks: more ? [...b, {k: 'text', text: more}] : b, _mark: (more || alt || '').split('\n')[0].slice(0, 12)}; };
  const epilogue = () => ECHO.epilogue(FP().end, die), trio = () => { const f = FP(); return [f.start, f.mid, f.end].filter(Boolean).map(r => ({v: r === f.start ? r.n : r.total, ok: r.ok, lucky: r.lucky, need: r === f.start ? R().need : r === f.end ? R().end : R().mid})); };
  const _rec = recapSheet; recapSheet = function () { _rec.apply(this, arguments); const a = trio(), t = [...document.querySelectorAll('#ph .rc__facts')].pop(); if (t && a.length) t.after(h('div', {class: 'dz-trio'}, ...a.map(r => die(r.v, r.ok)))); };
  const _fin = finale; finale = function () { _fin.apply(this, arguments); const c = SCR && SCR.querySelector('.sc'); if (!c || S.g.xmas) return; c.dataset.noink = ''; ECHO.card(trio(), die); };

  /* 可以放骰子的地方：每一站后面的每一段，用段尾几个字认 */
  const spots = () => { const o = []; S.stops.slice(0, -1).forEach(s => { const c = S.route[s.ci], i = c.blocks.findIndex(b => b.id === s.nid); let n = 0; for (let j = i + 1; j < c.blocks.length && c.blocks[j].k !== 'node'; j++) if (c.blocks[j].k === 'text') lines(c.blocks[j].text).forEach(t => o.push([s.i + 1, ++n, t.slice(-14)])); }); return o; };
  return {tail, nm, R, spots, data, odds, get deal() { return OPENING.deal; }, bonus, start: () => OPENING.start(), FP, jn, CH, gotClue, die};
})();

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
    if (DICE.still()) { x.say(SAY.keep, 1400); return x.later(120, go); }
    const X = x.X, T = X.T3, m = X.add(new T.Mesh(new T.PlaneGeometry(4.6, 3.2), new T.MeshBasicMaterial({color: '#fbf4e2', side: T.DoubleSide, fog: false, transparent: true}))), ln = new T.Mesh(new T.PlaneGeometry(.07, 3.2), new T.MeshBasicMaterial({color: '#cbbd9b', fog: false})); ln.position.z = .02; m.add(ln); m.renderOrder = 12; ln.renderOrder = 13; m.rotation.y = X.yaw();
    x.raw('talk', 900); X.hop(1); x.say(SAY.keep, 1900); SFX.play('paper', {v: .5}); const put = (d, sx, y) => { const p = X.ahead(d, sx); m.position.set(p[0] - X.ct[0] + X.pos[0] - 0, y, p[1] - X.ct[1] + X.pos[1]); };
    x.tween(520, u => { const s = Math.min(1, u * 5); put(-1.2, -4.9, 6.4 + Math.sin(u * 13) * .5); m.rotation.z = Math.sin(u * 13) * .34; m.scale.setScalar(s); }, () => { x.raw('sniff', 500); x.tween(220, u => { const k = ease(u); put(-1.2 + 2.6 * k, -4.9 + 4.7 * k, 6.4 - 5 * k); m.rotation.z = k * 1.1; m.scale.setScalar(1 - .35 * k); }, () => { X.del(m); m.material.dispose(); X.squash(-8); X.puff(X.pos[0], X.pos[1], 4); vibrate(22); X.raw('idle'); go(); }); });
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
    /* 亮纸上：每一个图形底下垫一个同色的实心，外面一圈深墨。颜色没动，靠这圈墨和纸分开 */
    const INK = '#1a1008', SHP = {}, shape = k => { if (SHP[k]) return SHP[k]; const c = h('canvas', {width: 48, height: 48}), q = c.getContext('2d', {willReadFrequently: true}), P = new Path2D(STAT_IC[k].match(/ d="([^"]+)"/)[1]); q.scale(2, 2); q.fill(P); const d = q.getImageData(0, 0, 48, 48).data; let a = 48, b = 0, e = 48, f = 0; for (let i = 0; i < 2304; i++) if (d[i * 4 + 3] > 120) { a = Math.min(a, i % 48); b = Math.max(b, i % 48); e = Math.min(e, i / 48 | 0); f = Math.max(f, i / 48 | 0); } return SHP[k] = {P, x: (a + b + 1) / 4, y: (e + f + 1) / 4, s: Math.max(b - a, f - e) / 2}; };
    const seal = Array(N).fill(0), inkIn = () => { if (!light) return; const z = u < 26 ? 1 : 0, wd = GS < 18 ? 1.7 : 2.2; for (const pass of [0, 1]) for (let i = 0; i < N; i++) { if (still) seal[i] = 1; else if (!pass && need[i] >= Math.ceil(M * .7)) seal[i] = Math.min(1, seal[i] + .09); if (!seal[i]) continue; const k = kindOf(i), S1 = shape(k), g = GS / S1.s; let cx = L0 + (i + .5) * u + (i >= v.hp ? GAP : 0) + (i >= v.hp + v.sta ? GAP : 0); if (hold != null) { const d = cx - hx1; if (Math.abs(d) < GS * .5 + 9) cx += (d < 0 ? -1 : 1) * (GS * .5 + 9 - Math.abs(d)); } c2.save(); c2.globalAlpha = seal[i] * (1 - gone); c2.translate(bx + cx, by + BH / 2 + (z ? (i % 2 ? 1 : -1) * Math.min(13, GS * .42) : 0)); c2.scale(g, g); c2.translate(-S1.x, -S1.y); c2.lineJoin = 'round'; if (!pass) { c2.strokeStyle = INK; c2.lineWidth = wd * 2 / g; c2.stroke(S1.P); } else { c2.fillStyle = T[k][0]; c2.fill(S1.P); } c2.restore(); } };
    let gone = 0; function paint(t) { c2.setTransform(dpr, 0, 0, dpr, 0, 0); c2.clearRect(0, 0, PW, CH0); c2.globalCompositeOperation = light ? 'source-over' : 'lighter'; inkIn(); for (const g of grains) { if (!g.on) continue; if (still) { const q = home(g); g.x = q[0]; g.y = q[1]; } const a = (still ? 1 : .80 + .20 * Math.sin(t * 2.2 + g.f)) * (1 - gone), z = sr * g.s * (g.on === 1 ? 1.25 : 1); if (a <= .01) continue; c2.globalAlpha = a; c2.drawImage(spr[g.k], g.x - z, g.y - z, z * 2, z * 2); } c2.globalAlpha = 1; }
    const hint = t => { if (touched || !live || still) { sway = sway.map(q => q * .8); return; } const p = (t - live0) % 4.2, w = p < 1.3 ? Math.sin(p / 1.3 * Math.PI * 2) * 9 * Math.sin(p / 1.3 * Math.PI) : 0; sway = [w, -w]; };   // 没人动它，把手自己左右挪一下给你看
    let live0 = 0;
    /* 两颗骰子：你的碎掉，它的收走。台上只剩它和这一条 */
    const mineAt = x.K.at ? x.K.at() : {x: PW / 2, y: 520, r: 60}, kb = x.K.body, rb = x.rival && x.rival.body; x.cam(1.2, 0); const p1 = x.ground(x.HOME[0] - .4, 0); let mv0 = 1; const toMid = dt => { if (mv0 <= 0) return; mv0 -= dt; const k = 1 - Math.exp(-dt * 5); X.pos[0] += (p1[0] - X.pos[0]) * k; X.pos[1] += (p1[1] - X.pos[1]) * k; }; const hide = b => { if (b) { b.m.visible = false; b.gr.visible = false; } };
    x.mid = 1; x.say(''); place(); draw();
    if (still) { hide(kb); hide(rb); X.pos[0] = p1[0]; X.pos[1] = p1[1]; grains.forEach(g => { g.on = 2; }); H.forEach(b => { b.style.opacity = 1; }); draw(); paint(0); }
    else {
      H.forEach(b => { b.style.opacity = 0; }); KS.forEach(k => { out[k].textContent = 0; tagOf[k].style.opacity = 0; }); let t = 0, t2 = 0, l = performance.now(), broke = 0, landed = 0; kb && kb.kick(1); x.heat(1); rb && ['lit', 'sm', 'fill', 'heat'].forEach(k => rb.want(k, 0, 10));
      const smash = () => { broke = 1; hide(kb); const R = mineAt.r; grains.forEach(g => { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()), f = Math.round(a / 6.283 * 10) / 10 * 6.283, sp = 90 + 330 * Math.random(); g.x = mineAt.x + Math.cos(a) * q * R * .9; g.y = mineAt.y + Math.sin(a) * q * R * .9; g.vx = Math.cos(f * .2 + a * .8) * sp; g.vy = Math.sin(f * .2 + a * .8) * sp * .8 - 130; g.on = 1; g.at = .20 + .56 * Math.pow(g.i / N, .85) + Math.random() * .12; g.g = null; }); SFX.play('crack', {v: .7}); vibrate(24); X.puff(x.K.pos.x, x.K.pos.z, 4); X.squash(-3); };
      const step = () => { if (!cv.isConnected) return; const n = performance.now(), dt = Math.min(.034, (n - l) / 1000); l = n; t += dt; t2 += dt; toMid(dt); if (rb && rb.m.visible) { const k = 1 - ease(clamp((t2 - .05) / .3, 0, 1)); rb.m.scale.setScalar(Math.max(.001, rb.R * k)); if (k <= .01) hide(rb); } if (!broke && t > .13) { smash(); t = 0; broke = 1; } hint(n / 1000);
        if (broke) for (const g of grains) { if (g.on === 1) { if (t < g.at) { g.vx *= Math.exp(-dt * 4.4); g.vy = g.vy * Math.exp(-dt * 4.4) + 60 * dt; g.x += g.vx * dt; g.y += g.vy * dt; } else { if (!g.g) g.g = [g.x, g.y, .34 + Math.random() * .12]; const q = home(g), m = clamp((t - g.at) / g.g[2], 0, 1), e = m * (2 - m) * .55 + m * m * .45; g.x = g.g[0] + (q[0] - g.g[0]) * e; g.y = g.g[1] + (q[1] - g.g[1]) * m * m; if (m >= 1) { g.on = 2; g.vx = g.vy = 0; if (++need[g.i] === Math.ceil(M * .7)) { landed++; const k = kindOf(g.i); out[k].textContent = ++cnt[k]; tagOf[k].style.opacity = ''; X.tone(330 + g.i * 22, .03, .05); vibrate(4); if (landed === N) { live = 1; KS.forEach(k => { tagOf[k].style.opacity = ''; }); live0 = n / 1000 + .5; draw(); H.forEach(b => { b.style.transition = 'opacity .2s'; b.style.opacity = 1; }); setTimeout(leaveBtn, 320); } } } } }
          else if (g.on === 2) { if (g.lag > 0) { g.lag -= dt; g.x += g.vx * dt * .5; g.y += g.vy * dt * .5; continue; } const q = home(g), C = 2 * Math.sqrt(g.w) * .72; g.vx += ((q[0] - g.x) * g.w - g.vx * C) * dt; g.vy += ((q[1] - g.y) * g.w - g.vy * C) * dt; g.x += g.vx * dt; g.y += g.vy * dt; } }
        if (sway[0] || sway[1]) H.forEach((e, j) => { e.style.transform = `translateX(${sway[j].toFixed(1)}px)`; }); if (broke) paint(n / 1000); requestAnimationFrame(step); }; requestAnimationFrame(step); }
    /* ---------- 手 ---------- */
    const px = e => { const q = bar.getBoundingClientRect(); return (e.clientX - q.left) / q.width * W0; }; let off = 0;
    bar.addEventListener('pointerdown', e => { if (!live) return; e.preventDefault(); e.stopPropagation(); touched = 1; sway = [0, 0]; H.forEach(b => { b.style.transform = ''; }); const p = px(e); hold = Math.abs(p - HX[0]) <= Math.abs(p - HX[1]) ? 0 : 1; if (Math.abs(HX[0] - HX[1]) < GAP + 2) hold = p < (HX[0] + HX[1]) / 2 ? 0 : 1; off = Math.abs(p - HX[hold]) < 26 ? p - HX[hold] : 0; H.forEach(b => b.classList.remove('kb')); H[hold].classList.add('held'); H[hold].focus({preventScroll: true}); try { bar.setPointerCapture(e.pointerId); } catch (_) {} pull(p); });
    const pull = p => { const j = hold; hx1 = clamp(p - off, L0, W0 - L0); mv(j, Math.round((hx1 - L0 - GAP * (j + .5)) / u)); hx1 = clamp(hx1, HX[j] - u * .62, HX[j] + u * .62); H[j].style.left = hx1 + 'px'; };
    bar.addEventListener('pointermove', e => { if (hold != null) pull(px(e)); }); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => bar.addEventListener(n, () => { if (hold == null) return; H[hold].classList.remove('held'); hold = null; draw(); }));
    /* 光点全落定、数字停住了，按钮才出来；在那以前那块地方是空的 */
    const leaveBtn = () => { if (!cv.isConnected || x.me.cut) return; const go = x.btn('出发', () => { const s = ST(); KS.forEach(k => { s[k] = v[k]; }); r.v = {...v}; touched = 1; x.act.replaceChildren(); x.raw('poke', 900); X.hop(1); H.forEach(b => { b.style.opacity = 0; }); if (!still) { grains.forEach(g => { g.vy -= 260 + Math.random() * 260; g.lag = .4; }); x.tween(260, q => { gone = q; }); } x.later(260, () => x.close(r)); }, 'pri'); if (!still) go.classList.add('up'); x.act.replaceChildren(go); };
    x.act.replaceChildren(); if (still) leaveBtn();
  }

  return {start, dot, deal, points, clue, SAY};
})();
/* 掷到一半按返回：这一掷收干净，不留在首页上 */
{ const _homeDz = showHome; showHome = function () { DICE.cur && DICE.cur.kill && DICE.cur.kill(); return _homeDz.apply(this, arguments); }; }

/* 【故事组】写过的话回到故事里；做完的站收成一个小记号；一章滑到底就进下一章；结局先把那句话单独还给你；纪念卡以它为主角。
   笔迹不另造：借「剧情选择」自己那支笔（JN.kinds.story）重写一遍，连停过的地方都一样，所以四种材料和当时写的时候完全相同。 */
const ECHO = (() => {
  const LX = 28, PAD = 18, D = 2, U = JN.u, K = JN.kinds.story, pen = K.open, quick = () => DICE.still() || JN.fast, sl = ms => new Promise(r => setTimeout(r, ms));
  const lines = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean), base = k => String(k || '').replace(/-.*$/, '');

  /* ---------- 笔 ---------- */
  const INK = (() => {
    const memo = new Map(); let chain = Promise.resolve();
    const hex = (v, d) => { const e = h('i'); e.style.color = v; ph().append(e); const m = getComputedStyle(e).color.match(/[\d.]+/g); e.remove(); return m && (m[3] == null || +m[3] > .5) ? '#' + m.slice(0, 3).map(x => Math.round(+x).toString(16).padStart(2, '0')).join('') : d; };
    const color = () => { const cs = getComputedStyle(ph()), v = n => cs.getPropertyValue(n), ink = hex(v('--ink'), '#f2f2f0'), bg = hex(v('--bg'), '#0a0a0a'), lt = U.lum(bg) > .5, ln = SCR && SCR.querySelector('.ln'); return {mat: ph().dataset.look, bg, ink, acc: hex(v('--acc'), ink), lt, k: lt ? U.mx(ink, '#0c0a08', .55) : U.mx(ink, '#ffffff', .25), gold: lt ? '#B8842B' : '#EDBB5C', face: ln ? getComputedStyle(ln).fontFamily : 'sans-serif'}; };
    const NOHEAD = '，。、；：！？）」』》】…—·,.;:!?)%', NOTAIL = '（「『《【(', cx = h('canvas').getContext('2d');
    const cells = (t, fs, face) => { cx.font = '400 ' + fs + 'px ' + face; return [...t].map(c => ({c, w: c.charCodeAt(0) > 0x2e7f ? fs : cx.measureText(c).width + (c === ' ' ? 0 : .4)})); };
    /* 断行：行数最少，尽量断在标点后面，长短差不多，最后不剩一个字 */
    function wrap(cs, W) { const n = cs.length, sum = [0], best = [0], from = [0]; cs.forEach((c, i) => sum.push(sum[i] + c.w)); let seg = null; try { seg = new Set([...new Intl.Segmenter('zh', {granularity: 'word'}).segment(cs.map(c => c.c).join(''))].map(q => q.index)); } catch (_) {}
      for (let i = 1; i <= n; i++) { best[i] = 1e9; for (let j = i - 1; j >= 0; j--) { const w = sum[i] - sum[j]; if (w > W + .5) break; const r = (W - w) / W, bad = i < n && (NOHEAD.includes(cs[i].c) || NOTAIL.includes(cs[i - 1].c) || /\w/.test(cs[i].c) && /\w/.test(cs[i - 1].c)), c = best[j] + 1.1 + r * r * .9 + (i < n && seg && !seg.has(i) ? .55 : 0) + (bad ? 6 : 0) + (i < n && i > 1 && i - j > 1 && /[，。：；！？]/.test(cs[i - 2].c) ? .6 : 0) + (i < n && /[，。：；！？—、]/.test(cs[i - 1].c) ? -.7 : 0) + (i === n && j && i - j < 3 ? .8 : 0); if (c < best[i]) { best[i] = c; from[i] = j; } } } const o = []; for (let i = n; i > 0; i = from[i]) o.unshift([from[i], i]); return o; }
    /* 一句话排成「剧情选择」认得的样子。q = {t, fs, ls:断好的行, dw:停顿} */
    function make(q, fs, W, C, k) { const r = {k, fs, lh: fs * 1.42, face: C.face, wt: 400, lines: [], L: 0, s: 0, gone: 0, text: q.t, i: 0, to: 'e', max: 0, s0: 0}, put = cs => { let w = 0; const a = cs.map(c => { const o = {c: c.c, x: w, w: c.w}; w += c.w; return o; }); r.lines.push({y: 0, x: LX, w, a0: r.L, cs: a}); r.L += w; };
      if (q.ls && fs === q.fs) q.ls.forEach(l => put(cells(l, fs, C.face))); else { const cs = cells(q.t, fs, C.face); wrap(cs, W).forEach(([a, b]) => put(cs.slice(a, b))); }
      r.h = r.lines.length * r.lh; r.w = Math.max(...r.lines.map(l => l.w)); const nb = Math.ceil(r.L / 4) + 2, d = q.dw || ''; r.dw = Float32Array.from({length: nb}, (_, i) => d ? Math.max(.03, +d[Math.min(d.length - 1, Math.floor(i / nb * d.length))] / 9) : .08); r.tw = new Float32Array(nb).fill(-99); return r; }
    const lit = r => { r.fs0 = r.fs; return r.h; };
    /* 最大能用多大的字：宽 W、高 H 里放得下 */
    const fit = (q, W, H, hi, lo) => { const C = color(); for (let fs = hi; fs > lo; fs -= 1) if (lit(make({t: q.t}, fs, W, C, 'p')) <= H) return fs; return lo; };
    const free = () => !JN.X() || base(JN.X().kind.id) !== 'story' || JN.X().ph === 'end';
    /* 借笔：铺好一句，把画的权利交给 fn(画一帧, run)。借不到（没有 WebGL）就返回 null */
    async function borrow(q, o, fn) {
      try { await document.fonts.load('28px Rub', q.t); } catch (_) {} while (!free()) await sl(120);
      const C = color(), r = make(q, o.fs || q.fs || 26, o.w || 334, C, o.cut ? 'o' : 'p'), box = h('div'), msg = h('div'); let T = 100, fr = null;
      const x = {mat: C.mat, C, D, W: 390, H: 844, ph: 'play', rm: false, live: box, msg, data: {q: '', a: 'a', s: {a: {t: '', b: '', e: 0, o: [[q.t, 'e']]}, e: {t: '', b: '', e: 1, o: []}}}, now: () => T, kick: f => { fr = f; }, alive: () => true, after() {}, say() {}, win() {}};
      pen.call(K, x); const z = JN.story.z(); if (!z || z.x !== x) return null; Object.assign(z, {m: {t: null, b: null, o: [r]}, prev: null, st: 'go', touched: true, hint: 'x'}); msg.append(''); await 0; await 0; await sl(0);
      const mine = () => JN.story.z() === z; if (!mine() || r.y == null) return null; z.st = 'mine'; const can = box.querySelector('canvas'), w = Math.ceil(r.w + PAD * 2), H = Math.ceil(r.h + PAD * 2);
      const out = cv => { const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(can, (LX - PAD) * D, (r.y - PAD) * D, w * D, H * D, 0, 0, w * D, H * D); };
      const paint = (cv, dt) => { if (!mine()) return false; T += dt; z.dirty = true; z.act = -99; fr(dt, T); out(cv); return true; };
      const size = cv => { cv.width = w * D; cv.height = H * D; cv.style.cssText = `width:${w}px;height:${H}px;margin:${-PAD}px`; return cv; };
      const v = await fn({r, z, paint, size, now: () => T}); if (mine()) K.close(x); return v; }
    const turn = f => { const p = chain.then(f, f); chain = p.catch(() => {}); return p; };
    const cutAt = r => { const want = r.L * (r.text.length < 5 ? .62 : .74), e = r.lines.flatMap(l => l.cs.filter(q => !/[，。、；：！？…—]/.test(q.c)).map(q => l.a0 + q.x)).slice(1); return e.length ? e.reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a) : want; };
    /* 写好的一句：返回一张新画布 */
    const img = (q, o = {}) => { const key = [q.t, o.fs || q.fs, o.w, !!o.cut, S.fam, S.pal, ph().dataset.pal].join('|'), copy = a => { const c = h('canvas', {width: a.width, height: a.height, 'aria-hidden': 'true'}); c.style.cssText = a.style.cssText; c.getContext('2d').drawImage(a, 0, 0); return c; }; if (memo.has(key)) return Promise.resolve(copy(memo.get(key)));
      return turn(() => borrow(q, o, ({r, paint, size}) => { r.s = o.cut ? cutAt(r) : r.L + 40; const c = size(h('canvas')); return paint(c, .016) ? c : null; })).then(c => { if (!c) return null; memo.set(key, c); return copy(c); }); };
    /* 当着你的面再写一遍：快慢照当时的停顿来，停过的地方还会停。cut = 墨不够了，最后几个字没写成 */
    const live = (cv, q, o = {}) => { let hurry = false; const p = turn(() => borrow(q, o, async ({r, paint, size, now}) => { size(cv); const end = o.cut ? cutAt(r) : r.L + 40, nb = r.dw.length, d0 = r.dw.slice(), n = [...q.t].length, ms = clamp(n * 190, 1500, 5200), cost = []; let sum = 0; for (let i = 0; i < nb; i++) { sum += .5 + 3.2 * d0[i] * d0[i]; cost.push(sum); } r.dw.fill(0); let t = 0, last = performance.now(), b0 = 0, wet = 0;
        while (cv.isConnected) { await new Promise(f => requestAnimationFrame(f)); const T = performance.now(), dt = Math.min(.05, (T - last) / 1000); last = T; if (hurry) { r.s = end; r.dw.set(d0); r.tw.fill(-99); return paint(cv, .016); }
          t += dt * 1000; const want = Math.min(1, t / ms) * sum; let b = b0; while (b < nb - 1 && cost[b] < want) b++; const s = Math.min(end, b * 4 + 4); for (let i = b0; i <= b; i++) { r.dw[i] = d0[i]; r.tw[i] = now(); } b0 = b; r.s = s; if (!paint(cv, dt)) return false; if (s >= end || b >= nb - 1) { r.s = end; o.done && !wet && o.done(); wet += dt; if (wet > 1.8) return true; } } })); return {p, skip() { hurry = true; }}; };
    return {img, live, fit};
  })();

  /* ---------- 记住写过的话：这一局里有，换主题、刷新以后从本机取 ---------- */
  const key = () => 'cy-said-' + S.g.id, load = () => { try { return JSON.parse(localStorage.getItem(key())) || {}; } catch (_) { return {}; } }, idOf = st => st.i < 0 ? 'side' : String(st.i);
  const put = (st, v) => { (S.said = S.said || {})[idOf(st)] = v; try { localStorage.setItem(key(), JSON.stringify({...load(), [idOf(st)]: v})); } catch (_) {} };
  const isEnd = s => !s || s.e || !s.o || !s.o.length, fits = (v, d) => { let s = d.s[d.a]; return !!v && v.length > 0 && v.every(q => { const o = s && (s.o || []).find(o => o[0] === q.t); s = o && d.s[o[1]]; return !!o; }); };
  /* 没有记录（从面板直接跳到这一步）：照结果倒推一条走法 */
  const guess = (d, res, only) => { let hit = null, first = null; const go = (id, path, dep) => { const s = d.s[id]; if (dep > 8) return; if (isEnd(s)) { first = first || path; if (!hit && res && s && s.t && res.includes(s.t.replace(/^结局[一二三四五六]?\s*·\s*/, ''))) hit = path; return; } s.o.forEach(o => go(o[1], [...path, {t: o[0], b: (d.s[o[1]] || {}).b || ''}], dep + 1)); }; go(d.a, [], 0); return only ? hit : hit || first; };
  const said = st => { const d = st && st.n._jn; if (!d || base(d.k) !== 'story' || !d.s || !st.done) return null; const a = (S.said || {})[idOf(st)], b = load()[idOf(st)], res = String(st.result || '') + ' ' + (S.ending ? S.ending.name : ''), g = guess(d, res, 1), same = v => fits(v, d) && (!g || g[g.length - 1].t === v[v.length - 1].t), v = same(a) ? a : same(b) ? b : guess(d, res); return v && v.length ? v : null; };
  const lastSaid = () => { const st = S.stops.filter(s => said(s)).pop(), v = st && said(st); return v ? v[v.length - 1] : null; };
  const sideSaid = () => { const f = S.run || {}, c = RUN.R(); if (!f.side || !c.q || c.q.k !== 'story') return null; const v = said({i: -1, done: true, result: f.res, n: {_jn: RUN.data(c.q)}}); return v ? v[v.length - 1] : null; };
  /* 写完那一刻记下来：字、字号、断行、停顿 */
  K.open = function (x) { const win = x.win; x.win = o => { const z = JN.story.z(); if (x.st && x.ph === 'play') { const d = x.data, p = z && z.x === x && z.path || []; let v; if (p.length) { v = p.map(q => { const r = (z.one ? z.m.o : z.runs).find(r => r.text === q.text) || {}, to = d.s[q.id] && d.s[q.id].o[q.i]; return {t: q.text, b: to && d.s[to[1]] ? d.s[to[1]].b || '' : '', fs: r.fs, ls: r.lines && r.lines.map(l => l.cs.map(c => c.c).join('')), dw: Array.from(q.dw, k => Math.round(clamp(k, 0, 1) * 9)).join('')}; }); const r = z.one ? z.m.o.find(r => r.text === p[0].text) : null; if (r && o.img) x._crop = {y: r.y - 12 - z.top, h: r.h + 24}; } else v = guess(d, o.result); if (v) { put(x.st, v); } } return win(o); }; return pen.call(K, x); };

  /* ---------- 做完的站：一个小记号，后面是你的答案 ---------- */
  const strip = t => String(t || '').replace(/^(答对|选了|选择|圈对了|分好了|分对了)\s*·\s*/, ''), join = a => { let o = ''; for (const t of a) { if ((o + t).length > 30) break; o += (o ? '、' : '') + t; } return o || a[0]; };
  function answer(st) { const d = st.n._jn || {}, k = base(d.k), r = strip(st.result), none = /^(已完成|已跳过|对|)$/.test(r);
    if (k === 'image') return h('img', {class: 'ec-pic', src: d.im[d.a], alt: '你圈出的那一张'});
    const t = k === 'spell' ? d.ans : k === 'order' ? d.w || (d.o || []).slice(-1)[0] : k === 'match' ? join(d.o.map(p => p[1])) : k === 'sorting' ? join(d.o.filter(p => p[1] === 0).map(p => p[0])) : k === 'choice' && none ? (d.o.find(o => o[1]) || [''])[0] : none ? '' : r; return t ? h('span', {class: 'ec-a', text: t.replace(/[。；]$/, '')}) : null; }
  function row(q, i) { const n = (q.ls || [q.t]).length, p = h('p', {class: 'ec-ink', 'data-n': i, role: 'text', 'aria-label': '你写的：' + q.t}); if (q.fs) p.style.minHeight = n * q.fs * 1.42 + 'px'; INK.img(q, {fs: q.fs || 26, w: 330}).then(c => { p.isConnected && (c ? p.replaceChildren(c) : (p.textContent = q.t)); p._ready = 1; }); return p; }
  const mark = () => { const m = h('i', {class: 'ec-m', 'aria-hidden': 'true'}); try { m.append(DOT.face(4.5)); } catch (_) {} return m; };
  function settle(el, st) { const v = said(st), sig = JSON.stringify([v && v.map(q => q.t), st.result, S.fam, S.pal]); const r = el.querySelector('.nx__r'); if (el._ec === sig && r.querySelector('.ec-ink,.ec-m')) return; el._ec = sig; el.classList.add('ec'); el.setAttribute('aria-label', st.n.name + (v ? '' : '，' + (st.result || '已完成')));
    if (v) { el.classList.add('ec-said'); r.replaceChildren(mark(), h('small', {class: 'ec-k', text: '已完成'}), ...v.flatMap((q, i) => [row(q, i), ...lines(q.b).map(t => { const l = h('p', {class: 'ln', text: t}); l._revealed = true; return l; })])); return; }
    r.replaceChildren(mark(), ...(answer(st) ? [answer(st)] : []), h('small', {class: 'ec-k', text: '已完成'})); }
  const _pc = paintCard; paintCard = function (el, st) { _pc(el, st); if (st.done && S && !S.g.xmas) settle(el, st); };
  /* 从题里回来：只带走你写的那一句，没写的不跟着 */
  const landed = () => { const me = JN.X(), c = me && me._crop, o = me && me.o; if (!me || !o || !o.img) return; if (base(me.kind.id) !== 'story') return; const card = me.card, end = () => setTimeout(() => { const p = card.querySelector('.ec-ink'), im = card.querySelector('.jnim'); let n = 0; const w = () => { if (!im || !card.isConnected) return; if (p && p._ready || ++n > 40) im.remove(); else setTimeout(w, 80); }; w(); }, JN.fast ? 10 : 760);
    if (c && me.out) { const a = o.at, z = h('canvas', {width: o.img.width, height: Math.round(c.h * D)}); z.getContext('2d').drawImage(o.img, 0, -c.y * D); const m = new DOMMatrix(getComputedStyle(me.out).transform), k = m.a || 1; o.img = z; o.at = {x: a.x, y: a.y + c.y, w: a.w, h: c.h}; me.out.style.transition = 'none'; me.out.replaceChildren(z); Object.assign(me.out.style, {top: o.at.y + 'px', height: c.h + 'px', transform: `translate(${m.e}px,${m.f + c.y * k - c.y}px) scale(${k})`}); void me.out.offsetWidth; me.out.style.transition = ''; } end(); };

  /* ---------- 一章的尽头：接着滑，下一章的名字从底下升上来，停稳就进去；也能直接点 ---------- */
  const _ec = endCard; endCard = function () { if (S.g.xmas) return _ec(); const last = S.ci >= S.route.length - 1, k = S.inEnding ? 'fin' : last ? 'end' : 'next', b = h('button', {class: 'ec-go', type: 'button', onclick: () => leaveChapter()}), n = S.route[S.ci + 1];
    if (k === 'next') { b.setAttribute('aria-label', '进入下一章：' + n.name); b.append(h('span', {class: 'chh__k', text: '第' + chapterNo(S.ci + 1) + '章 · ' + S.g.name}), h('span', {class: 'chh__t', text: n.name})); } else if (k === 'end') { b.setAttribute('aria-label', '进入结局'); b.innerHTML = '<i class="ec-d">' + DICE.D20 + '</i>'; } else { b.setAttribute('aria-label', '查看纪念'); b.append(h('span', {class: 'ec-t', text: (THEME_REWARD[S.g.id] || {}).take || '收下《' + S.g.name + '》的纪念'})); }
    return h('div', {class: 'ec-way is-' + k}, b); };
  function way(scr) { const rd = scr.querySelector('.rd'), w = rd.querySelector('.ec-way'), b = w && w.firstChild; if (!w) return; scr.classList.add('ec-on'); let hand = -1e9, tm = 0, done = 0, p0 = -1, at0 = 0, gest = 0; const mark = () => { const t = performance.now(); if (t - hand > 350) gest = t; hand = t; if (w.classList.contains('is-fin') && at0) requestAnimationFrame(() => f()); }; ['wheel', 'touchmove', 'keydown'].forEach(n => rd.addEventListener(n, mark, {passive: true})); rd.addEventListener('pointermove', e => { if (e.buttons) mark(); }, {passive: true});
    const ready = () => w.offsetParent && rd.scrollTop + rd.clientHeight >= rd.scrollHeight - 3 && performance.now() - hand < 1800 && !JN.X() && !document.querySelector('.walk,.shw,.pop');
    const f = () => { if (!w.offsetParent) return; const y = w.offsetTop + b.offsetTop - rd.scrollTop, p = clamp((rd.clientHeight - 40 - y) / (rd.clientHeight - 40 - (w.offsetTop + b.offsetTop - (rd.scrollHeight - rd.clientHeight))), 0, 1); if (Math.abs(p - p0) > .002) { p0 = p; b.style.setProperty('--p', p.toFixed(3)); scr.classList.toggle('ec-far', p > .12); } if (p > .98 && !at0) at0 = performance.now(); if (p < .9) at0 = 0; if (p > .98 && !done && ready() && !tm && (!w.classList.contains('is-fin') || gest - at0 > 600)) tm = setTimeout(() => { tm = 0; if (SCR === scr && !done && ready()) { done = 1; vibrate(12); leaveChapter(); } }, 170); };
    rd.addEventListener('scroll', f, {passive: true}); f(); }
  /* 名字不换人：上一页滑上来的那行字，自己走到下一页标题的位置 */
  function carry(open, to) { const b = SCR && SCR.querySelector('.ec-way .ec-go'), a = b && b.offsetParent && (b.querySelector('.chh__t,.ec-t') || b), r0 = a && U.rect(a), seen = r0 && r0.y < 800 && r0.y > 60; if (seen) b.style.visibility = 'hidden'; open(); SCR.classList.remove('fade-in'); if (!seen || quick()) return; const t = SCR.querySelector(to), q = t && (t.querySelector('.chh__t') || t); if (!t) return; t.classList.add('on'); const r1 = U.rect(q), dx = to === '.chh' ? r0.x - r1.x : 0; t.animate([{translate: `${dx.toFixed(1)}px ${(r0.y - r1.y).toFixed(1)}px`, opacity: 1}, {translate: '0 0', opacity: 1}], {duration: 760, easing: 'cubic-bezier(.5,0,.15,1)', id: 'ec-carry'}); }

  /* ---------- 结局 ---------- */
  const split = t => { const o = []; let q = 0, s = ''; [...t].forEach((c, i, a) => { s += c; if ('「“『（'.includes(c)) q++; if ('」”』）'.includes(c)) q = Math.max(0, q - 1); if (!q && /[。！？!?…」”』]/.test(c) && (/[。！？!?…]/.test(c) || /[。！？…]/.test(a[i - 1] || '')) && !/[。！？!?…」”』）]/.test(a[i + 1] || '')) { o.push(s.trim()); s = ''; } }); if (s.trim()) o.push(s.trim()); return o; };
  function epilogue(end, die) { const scr = SCR, rd = scr && scr.querySelector('.rd'), inn = rd && rd.querySelector('.rd__in'); if (!inn) return; const ok = !end || end.ok, q = lastSaid(); scr.classList.remove('fade-in'); scr.classList.add('ec-end', ok ? 'ec-won' : 'ec-lost');
    /* 最后几行：一句一行，越走越开。掷过了收在中间，没掷过越散越远 */
    const ls = [...inn.querySelectorAll('.grp > .ln')], p = ls[ls.length - 1]; if (p) { let a = split(p.textContent.trim()); let head = []; while (a.length > 1 && (a.length > 4 || a.join('').length > 96)) head.push(a.shift()); const box = h('div', {class: 'ec-last' + (a.join('').length > 60 ? ' is-long' : '')}, a.map((t, i) => { const l = h('p', {class: 'ln' + (i === a.length - 1 ? ' ec-z' : ''), text: t}); l.style.setProperty('--i', i); return l; })); const pr = p.previousElementSibling; if (head.length) { p.textContent = head.join(''); p.after(box); } else p.replaceWith(box); if (pr && pr.classList.contains('fold') && !head.length) pr.remove(); const nx = box.nextElementSibling; if (nx && nx.classList.contains('fold')) nx.remove(); if (end && die) { const d = die(end.total, end.ok, end.lucky); d.classList.add('lead'); box.lastChild.append(d); } }
    if (!q) return; const cv = h('canvas', {'aria-hidden': 'true'}), sec = h('section', {class: 'ec-solo', role: 'text', 'aria-label': '你写的：' + q.t}, h('div', {class: 'ec-solo__in'}, cv)); inn.prepend(sec); inn.style.transform = ''; scr.classList.add('ec-has', 'ec-quiet'); scr.dispatchEvent(new Event('pointerdown'));
    const fs = INK.fit(q, 316, 330, 50, 24), o = {fs, w: 316, cut: !ok}; let L = null, user = 0; const box = sec.firstChild;
    ['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach(n => rd.addEventListener(n, () => { user = 1; }, {passive: true})); const move = () => { const y = rd.scrollTop; box.style.transform = `translateY(${(y * .32).toFixed(1)}px)`; box.style.opacity = clamp(1 - (y - 40) / 400, 0, 1).toFixed(3); scr.classList.toggle('ec-quiet', y < 330); if (y > 360 && L) L.skip(); }; rd.addEventListener('scroll', move, {passive: true}); rd.scrollTop = 0;
    if (quick()) return void INK.img(q, o).then(c => { if (c) cv.replaceWith(c); else { cv.replaceWith(h('b', {class: 'ec-plain', text: q.t})); } });
    const drift = () => { if (user || SCR !== scr || rd.scrollTop > 6) return; const y1 = Math.min(rd.scrollHeight - rd.clientHeight, sec.offsetHeight - 210), t0 = performance.now(), f = n => { if (user || SCR !== scr) return; const u = clamp((n - t0) / 2600, 0, 1); rd.scrollTop = y1 * (u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2); if (u < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); };
    setTimeout(() => { if (SCR !== scr) return; L = INK.live(cv, q, {...o, done: () => setTimeout(drift, 2400)}); L.p.then(r => { if (r == null && SCR === scr) { cv.replaceWith(h('b', {class: 'ec-plain', text: q.t})); setTimeout(drift, 2400); } }); }, 900); }

  /* ---------- 纪念卡：那句话是主角，三颗骰子落在哪儿、转到哪个角，由这一趟的点数定 ---------- */
  const place = a => { const N = a.length, sum = a.reduce((s, r) => s * 7 + r.v, 3); return a.map((r, i) => { const k = (r.v * 37 + sum * 11 + i * 53) % 100 / 100, k2 = (r.v * 71 + sum * 3 + i * 29) % 100 / 100; return {x: clamp(280 / N * (i + .5) + (k - .5) * (N > 2 ? 20 : 60), 44, 240), y: 41 + (k2 - .5) * 14, r: (k * 2 - 1) * 24}; }); };
  const HEX = '<svg class="ec-hex" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 1.500 36.500 11v18L20 38.500 3.500 29V11Z"/></svg>';
  const trio = (a, die) => { const P = place(a), g = a.map(r => Math.abs(r.v - r.need)), m = a.length > 1 ? g.indexOf(Math.min(...g)) : 0; return h('div', {class: 'ec-dice'}, a.map((r, i) => { const d = die(r.v, r.ok, r.lucky); d.insertAdjacentHTML('beforeend', HEX); if (i === m) d.classList.add('ec-top'); d.style.cssText = `left:${P[i].x.toFixed(1)}px;top:${P[i].y.toFixed(1)}px;--r:${P[i].r.toFixed(1)}deg`; return d; })); };
  /* 结算那一屏也用得上：放进任何一个 300 宽的盒子，不靠卡片 */
  const keep = (box, a, die) => { const q = lastSaid(), w = h('div', {class: 'ec-w', role: 'text'}); box.classList.add('ec-keep'); box.append(w); if (q) { w.setAttribute('aria-label', '你写的：' + q.t); INK.img(q, {fs: INK.fit(q, 254, 122, 46, 18), w: 254}).then(c => w.append(c || h('b', {class: 'ec-q', text: q.t}))); } if (a.length) box.append(trio(a, die)); return box; };
  function card(a, die) { const scr = SCR, f = scr && scr.querySelector('.sc__front'); if (!f) return; const body = f.querySelector('.sc__body'), st = f.querySelector('.sc__stats'), q = lastSaid(), end = S.ending || S.g.chapters.find(c => c.end); st && st.remove(); f.classList.add('ec-card'); const w = h('div', {class: 'ec-w'}); f.insertBefore(w, body);
    if (q) { w.setAttribute('role', 'text'); w.setAttribute('aria-label', '你写的：' + q.t); const fs = INK.fit(q, 254, a.length ? 122 : 190, 46, 18); INK.img(q, {fs, w: 254}).then(c => { if (!c) return w.append(h('b', {class: 'ec-q', text: q.t})); const i = h('img', {src: c.toDataURL(), alt: ''}); i.style.cssText = c.style.cssText; w.append(i); }); }
    else { const t = end && end.blocks.filter(b => b.k === 'text').map(b => b.text).join('\n'), z = split(lines(t).pop() || '').filter(x => x.length <= 44).pop(); if (z) w.append(h('b', {class: 'ec-q' + (z.length > 20 ? ' s' : ''), text: z.replace(/^——/, '')})); }
    if (a.length) f.insertBefore(trio(a, die), body); else f.classList.add('no-dice');
    const s = sideSaid(), n = scr.querySelector('.sc__back .sc__note'); if (s && n) INK.img(s, {fs: INK.fit(s, 256, 60, 26, 16), w: 256}).then(c => { if (!c) return; const i = h('img', {src: c.toDataURL(), alt: s.t}); i.style.cssText = c.style.cssText; n.replaceChildren(i); n.classList.add('ec-n'); }); }
  /* 分享出去的那张，就是卡的正面 */
  const _sh = shareCard; shareCard = function () { const f = SCR && SCR.querySelector('.sc__front.ec-card'); _sh.apply(this, arguments); const b = [...document.querySelectorAll('.sharecard')].pop(), im = b && b.querySelector('img'); if (!f || !im) return; const c = f.cloneNode(true); c.querySelectorAll('.sc__foil,.sc__glare').forEach(x => x.remove()); const cs = getComputedStyle(f); ['--ink', '--bg', '--acc', '--ui', '--dyn', '--dxn', '--dy1', '--dy2', '--dye', '--dx1', '--dx2', '--dxe'].forEach(n => c.style.setProperty(n, cs.getPropertyValue(n))); c.style.color = cs.color; const o = h('div', {class: 'ec-share'}, c); o.style.background = getComputedStyle(ph()).getPropertyValue('--bg'); im.replaceWith(o); };

  /* 翻回来的章节：做完的站，自己那几行字还在 */
  const _oc = openChapter; openChapter = function () { const r = _oc.apply(this, arguments), scr = SCR; if (!S || S.g.xmas || !scr || !scr.querySelector('.rd')) return r; if (!S.inEnding) S.stops.forEach(s => { const c = s.done && s.n._jn && scr.querySelector('.nx[data-i="' + s.i + '"]'), b = c && c.previousElementSibling; if (!c || b && b.classList.contains('jn-st')) return; JN.tell(s, s.n._jn); c.style.display = ''; const t = c.previousElementSibling; if (t && t.classList.contains('jn-st')) t.className = 'ec-st'; }); way(scr); return r; };
  /* 关掉再回来：出发页多一个「接着上次」，回到那一章，写过的都在 */
  const sk = () => 'cy-at-' + S.g.id, snap = () => { if (!S || S.g.xmas || !S.run || !S.run.start) return; const d = {}; S.stops.forEach(s => { if (s.done) d[s.i] = [s.result || '', s.score || 0]; }); const {busy, ...run} = S.run; try { localStorage.setItem(sk(), JSON.stringify({ci: S.ci, d, run, st: ST(), clues: S.clues, trace: S.trace, score: S.score, legs: S._legs, end: !!S.inEnding})); } catch (_) {} };
  const _oc2 = openChapter; openChapter = function () { const r = _oc2.apply(this, arguments); snap(); return r; };
  const _pc2 = paintCard; paintCard = function (el, st) { _pc2(el, st); if (st.done) snap(); };
  const _fn = finale; finale = function () { try { localStorage.removeItem(sk()); } catch (_) {} return _fn.apply(this, arguments); };
  function resume(o) { S.stops.forEach(s => { if (o.d[s.i]) { s.done = true; [s.result, s.score] = o.d[s.i]; } }); S.run = o.run; Object.assign(ST(), o.st); S.clues = o.clues || S.clues; S.trace = o.trace; S.score = o.score; S._legs = o.legs || {}; S.ci = o.ci; const n = S.stops.findIndex(s => !s.done); S.si = n < 0 ? S.stops.length : n; S.opened = true; if (o.end) { S.ending = RUN.tail(S.g.chapters.find(x => x.end), !o.run.end || o.run.end.ok); S.inEnding = true; } openChapter(); }
  const _sb = showBrief; showBrief = function () { _sb.apply(this, arguments); let o = null; try { o = JSON.parse(localStorage.getItem(sk())); } catch (_) {} const a = SCR && SCR.querySelector('.brief__acts'); if (o && o.run && a && !S.g.xmas) a.append(btn('接着上次', () => resume(o), 'ghost')); };
  return {INK, keep, said, lastSaid, sideSaid, settle, landed, carry, epilogue, card, split, answer, load, put};
})();

/* 舞台组：故事和掷骰是同一个世界，控件不压字。
   ① 场地不另配颜色：故事的底图一直留在后面，地面只在它上面加纹理、光和影，所以哪套主题、哪种配色、发布者自己新配的颜色都对得上。
   ② 进出场是同一条规则：正在读的这一页绕着底边倒下去，成了地面；掷完了再从地面立起来。四种材料四种倒法。
   ③ 正文在碰到控件以前先收住：上下两道边是量出来的，不是写死的。
   play3d.js、dice.js 都不改，从外面包。宠物模式那边的地面不经过这里。 */
const STAGE = (() => {
  const T3 = window.THREE, look = () => ph().dataset.look || 'stardust', pal = () => ph().dataset.pal || 'default', still = () => DICE.still();
  const rgb = s => { const c = h('canvas', {width: 1, height: 1}).getContext('2d'); c.fillStyle = String(s).trim() || '#888'; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); }, hex = c => '#' + c.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join(''), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), lum = c => { const f = v => { v /= 255; return v <= .04 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const css = n => getComputedStyle(ph()).getPropertyValue(n).trim();

  /* 每一屏的底是谁画的，记在它自己的画布上（开始那一屏不走 S.world） */
  const _start = World.prototype.start; World.prototype.start = function () { this.cv._w = this; return _start.apply(this, arguments); };
  const world = () => { const c = SCR && SCR.querySelector('canvas.world'); return c && c._w || S && S.world; };

  /* ---------- 故事现在的底：把屏幕后面那几层画到一张小图上 ---------- */
  function shot(w, hh) { const c = h('canvas', {width: w, height: hh}), x = c.getContext('2d'); x.fillStyle = css('--bg'); x.fillRect(0, 0, w, hh); const W = world(); if (!W || !W.cv) return c; const C = W._city; if (!C) try { W.draw(); } catch (e) {} try { if (C && C.built) { C.ren.render(C.scene, C.cam); x.drawImage(C.ren.domElement, 0, 0, w, hh); } x.drawImage(W.cv, 0, 0, w, hh); } catch (e) {} return c; }
  const avg = (c, y0, y1) => { const d = c.getContext('2d').getImageData(0, Math.floor(c.height * y0), c.width, Math.max(1, Math.floor(c.height * (y1 - y0)))).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) s[j] += d[i + j]; return s.map(v => v / (d.length / 4)); };

  /* ---------- 地面：每种材料怎么受光 ----------
     k 材料；lit 灯光的颜色；pool 骰子和阿蓬脚下那一摊光有多亮；wet 湿；rain 雨点；snow 雪；sun 斜阳；neon 灯牌的倒影 */
  const KIND = {stardust: 0, paper: 1, survival: 2, cyber: 3};
  const WXG = {storm: {wet: 1, rain: 1}, rain: {wet: .8, rain: .55}, snow: {snow: 1}, clear: {wet: .25, sun: 1}, fog: {wet: .45}}, TMG = {night: {neon: 1, wet: 1}, dusk: {neon: .7, wet: .6}, dawn: {neon: .7, wet: .7}, cloudy: {neon: .4, wet: .8}, day: {neon: .18, wet: .2}};
  const VSH = 'varying vec3 w;varying vec3 e;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;vec4 v=viewMatrix*q;e=v.xyz;gl_Position=projectionMatrix*v;}';
  const FSH = `precision highp float;varying vec3 w;varying vec3 e;uniform float k,t,pool,da,wet,rain,snow,sun,neon,light,rise;uniform vec3 dc,lit,ink,ac,ac2;uniform vec2 p1,p2,o;uniform vec4 rp[4];uniform sampler2D tx,fx;uniform float hasTx,vf;uniform vec3 pb;
float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}
vec4 A=vec4(0.);void over(vec3 c,float a){a=clamp(a,0.,1.);A=vec4(mix(A.rgb*A.a,c,a),1.)*vec4(1.,1.,1.,a+A.a*(1.-a));if(A.a>.0001)A.rgb/=A.a;}
float ln(float x,float wd){float f=abs(fract(x-.5)-.5),q=fwidth(x);return (1.-smoothstep(wd,wd+q*1.3,f))*clamp(wd*2.6/max(q,.0001),0.,1.);}
float grain(vec2 p,float s,float r,float den,float sp){vec2 q=p*s,i=floor(q),f=fract(q)-.5;vec2 j=vec2(H(i+1.7),H(i+9.2))-.5;float b=H(i+4.4);if(b>den)return 0.;vec2 a=fwidth(q);float ax=max(r,a.x*.8),ay=max(r,a.y*.8);vec2 g=(f-j*.7)/vec2(ax,ay);return exp(-dot(g,g)*1.6)*clamp(r*r/(ax*ay)*3.,0.,1.)*(.55+.45*sin(t*sp+b*90.));}
void main(){vec2 p=w.xz,c=p-o;float d=length(e),z=-e.z,sx=e.x/max(z,.1);
vec2 q1=(p-p1-vec2(0.,-1.6))/vec2(3.3,5.4),q2=(p-p2-vec2(0.,-3.))/vec2(9.,11.);float g1=exp(-dot(q1,q1)),g2=exp(-dot(q2,q2)),pl=max(g1,g2*.9);float far=1.;
float rg=0.;for(int i=0;i<4;i++){float a=rp[i].z;if(a>=0.){float r=length(p-rp[i].xy),R=a*13.;rg+=rp[i].w*exp(-pow((r-R)/(.25+a*.9),2.))*(1.-a);}}
if(k<.5){float D=clamp(pl*1.25+.16,0.,1.);float s=grain(p,1.1,.075,.55*D,1.1)*.9+grain(p+3.3,2.3,.10,.75*D,.7)*.62+grain(p+7.1,4.7,.13,.9*D,.4)*.38;over(lit,pl*pool);over(ink,clamp(s*(.5+pl*.75)*(1.+rg*3.),0.,.95)*far);over(ink,rg*.16*far);}
else if(k<1.5){
/* 纸本：一张压一张的手撕纸。每张有自己的明暗、折痕和折出来的面；撕开的边露出里面的长纤维，光从左边斜着照，边的右下有一道薄影 */
vec2 u=vec2(c.x*62.2/410.+.5,c.y*62.2/864.);vec3 tx0=texture2D(tx,u).rgb;float D=max(1.,length(c+vec2(0.,-9.7))),pz=D*D/5788.,dark=1.-light;
vec3 col=vec3(0.);float up=1.;
/* 从最上面一张往下找，找到踩着的那张就停，上面几张的影子先记着 */
for(int j=0;j<6;j++){int i=5-j;float fi=float(i),y0=i==0?99.:i==1?-3.2:i==2?-9.5:i==3?-19.:i==4?-33.:-52.,sl=i==1?.20:i==2?-.30:i==3?.16:i==4?-.12:.22;
float tn=(N(vec2(p.x*.42+fi*9.,fi))-.5)*2.2+(N(vec2(p.x*1.7,fi*3.+1.))-.5)*.7+(N(vec2(p.x*7.,fi*5.))-.5)*.22*(1.+pz);
float s=y0-c.y+sl*c.x+tn*(.55+pz*1.6);if(i==0)s=9.;
float sh=.62*exp(-max(-s,0.)/(6.*pz+.16))+.20*exp(-max(-s,0.)/(20.*pz+.6));if(s<0.){up*=1.-sh*(light>.5?.55:.85);continue;}
/* 这一张自己的面：斜着折过几道，每一面朝光多少不一样 */
float a=.5+fi*1.13,ca=cos(a),sa=sin(a);vec2 q=mat2(ca,-sa,sa,ca)*c/vec2(11.,15.)+fi*3.7;vec2 g=floor(q),fq=fract(q)-.5;float fc=H(g+fi)-.5;vec2 fw=fwidth(q);
float lx=(.5-abs(fq.x))/max(fw.x,1e-4),ly=(.5-abs(fq.y))/max(fw.y,1e-4),sx1=fq.x>0.?1.:-1.,sy1=fq.y>0.?1.:-1.;
float cr=(exp(-lx*.7)*sx1+exp(-ly*.7)*sy1)*.5,soft=(exp(-lx*.09)*sx1+exp(-ly*.09)*sy1)*.5;
float tone=.72+.52*H(vec2(fi,7.))+fc*.17+soft*.16;float wr=1.-abs(2.*N(p*.9+fi*5.)-1.);wr=smoothstep(.93,1.,wr)*(.4+.6*N(p*.3));
vec3 b=mix(pb,tx0,light>.5?.75:.25);b=light>.5?b*(.80+.26*tone)+cr*.10-wr*.035:(b*1.55+vec3(.030,.022,.012))*(.62+.62*tone)+vec3(1.,.86,.66)*(cr*.055+wr*.03);
/* 撕边：里面的纸芯是浅的，毛的 */
float w=2.6*pz+.07,fr=N(vec2(p.x*9.,s/pz*.35+fi))*.6+N(vec2(p.x*26.,fi))*.4,rim=i==0?0.:smoothstep(w*(.45+1.1*fr),w*(.05+.5*fr),s);
b=mix(b,light>.5?min(vec3(1.),pb*1.10+.05):pb*1.2+vec3(.36,.31,.235),rim*(light>.5?.85:.72));if(i>0)b*=1.+.18*exp(-s/(9.*pz+.4));
col=b*up;break;}
/* 纤维：长的、弯的，近处看得清 */
vec4 fb=texture2D(fx,c/vec2(8.6,12.));col=mix(col,fb.rgb/max(fb.a,.01),fb.a*(light>.5?.75:.62)*smoothstep(75.,16.,D));
/* 斜光：左边亮，往右下暗 */
col*=(light>.5?1.03:1.16)-(light>.5?.10:.34)*smoothstep(-.4,.45,sx);
over(col,1.);over(lit,pl*pool*(light>.5?.8:.62)*(1.+.25*N(p*3.)));
/* 阿蓬踩在纸上：脚底一块实影，顺着光往右下拖一条薄影 */
vec2 f0=(p-p2-vec2(.2,.35))/vec2(3.6,1.3),f1=(p-p2-vec2(2.6,1.7))/vec2(4.6,2.3);over(vec3(.05,.025,0.),max(exp(-dot(f0,f0)*1.2)*.62,exp(-dot(f1,f1)*1.3)*.34)*(light>.5?.62:.9));}
else if(k<2.5){float n=N(p*.22)*.6+N(p*.55+4.)*.4,pd=smoothstep(.42,.62,n)*wet;over(vec3(0.02,.03,.05),(1.-pd)*(.20*wet+.05)*far);float gl=N(vec2(sx*26.+N(p*.9)*1.3,z*.10))*N(vec2(sx*9.,z*.5+t*.12));over(ink,pd*(.01+.20*gl)*far);
if(snow>.01){float ee=.35,m=N(p*.17)*.65+N(p*.42)*.35,mx=N(p*.17+vec2(ee*.17,0.))*.65+N(p*.42+vec2(ee*.42,0.))*.35-m,mz=N(p*.17+vec2(0.,ee*.17))*.65+N(p*.42+vec2(0.,ee*.42))*.35-m;float L=clamp(.5+(mx*-7.+mz*6.),0.,1.);over(vec3(.93,.96,1.),snow*(.01+.19*L)*far);over(vec3(.10,.17,.28),snow*(1.-L)*.26*far);over(vec3(1.),snow*grain(p,3.1,.07,.18,2.)*far);}
if(sun>.01){float sh=smoothstep(.40,.60,N(p*.13+vec2(t*.02,0.))*.6+N(p*.31+7.)*.4),gr=N(p*5.)*.5+N(p*11.)*.5;over(vec3(.03,.07,.16),sun*sh*.20*far);over(vec3(1.,.95,.84),sun*((1.-sh)*.09+.05*gr)*far+sun*.15*smoothstep(-.35,.5,sx)*smoothstep(14.,60.,z)*far);}
if(rain>.01){for(int i=0;i<2;i++){float s=i==0?.95:1.7;vec2 q=p*s+float(i)*5.,ic=floor(q),f=fract(q)-.5;float r0=H(ic+3.),ph=fract(t*(.75+r0*.5)+r0*7.);vec2 j=(vec2(H(ic+floor(t*(.75+r0*.5)+r0*7.)),H(ic+8.+floor(t*(.75+r0*.5)+r0*7.)))-.5)*.5;float r=length(f-j),wd=.018+fwidth(r)*.8;over(ink,rain*exp(-pow((r-ph*.34)/wd,2.))*(1.-ph)*.36*far);}}
over(lit,pl*pool);over(ink,clamp(rg,0.,1.)*.5*far);}
else{float r=floor(p.y/3.1);vec2 q=vec2(p.x/4.6+mod(r,2.)*.5,p.y/3.1);float h=H(vec2(floor(q.x),r));float jx=ln(q.x,.011),jy=ln(q.y,.016),j=max(jx,jy);over(vec3(0.),(.06+.20*h)*far*.7);over(ink,.018*h*far);over(ink,(ln(q.x+.018,.008)+ln(q.y+.03,.010))*.07*(1.-j)*far);over(vec3(0.),j*.55*far);
float dist=N(p*1.7)*.05+h*.02;float s1=N(vec2((sx+dist)*15.+3.,1.)),s2=N(vec2((sx+dist)*11.+31.,4.));float br=.35+.65*N(vec2(p.x*.7,p.y*.9)),fa=smoothstep(16.,60.,z)*far;over(ac,neon*pow(s1,5.)*1.7*br*fa*(1.-j*.6)*(.25+.75*wet));over(ac2,neon*pow(s2,5.)*1.7*br*fa*(1.-j*.6)*(.25+.75*wet));over(lit,pl*pool);over(mix(ac,vec3(1.),.4),clamp(rg,0.,1.)*.42*far*(1.-j));}
over(dc,min(1.,g1*1.25)*da);A.a*=rise;gl_FragColor=A;}`;
  const TEX = {}; let X = null, G3 = null;
  /* 纸本：地面用的就是故事那张纸（连红格一起），按倒下去以后的大小铺开 */
  function paperTex() { const k = pal() in PAPER ? pal() : 'white'; if (TEX[k]) return TEX[k]; const c = h('canvas', {width: 1024, height: 2048}), x = c.getContext('2d'); x.scale(1024 / 410, 2048 / 864); x.drawImage(paperTexture(k, 410, 864), 0, 0, 410, 864); if (PAPER[k].ruled) drawRules(x, 410, 864); const t = new T3.CanvasTexture(c); t.wrapS = t.wrapT = T3.MirroredRepeatWrapping; t.anisotropy = 8; return TEX[k] = t; }

  /* 纤维单独一张透明的图：长短两种，深的浅的都有，四边接得上 */
  function fibreTex() { const k = pal() in PAPER ? pal() : 'white', id = 'f' + k; if (TEX[id]) return TEX[id]; const P = PAPER[k], n = 1024, c = h('canvas', {width: n, height: n}), x = c.getContext('2d'), r = rng(77), up = P.light ? [P.fibC, P.fibW] : [[168, 146, 108], [120, 102, 74]]; x.lineCap = 'round'; for (let i = 0; i < 620; i++) { const long = r() < .3, L = long ? 70 + r() * 150 : 14 + r() * 40, a = r() * 6.28, b = (r() - .5) * 1.5, X = r() * n, Y = r() * n; x.strokeStyle = `rgba(${up[r() < .6 ? 0 : 1]},${(.22 + r() * (P.light ? .4 : .34)).toFixed(2)})`; x.lineWidth = long ? 1 + r() * 1.3 : .9 + r() * .9; for (const [dx, dy] of [[0, 0], [n, 0], [-n, 0], [0, n], [0, -n]]) { x.beginPath(); x.moveTo(X + dx, Y + dy); x.bezierCurveTo(X + dx + Math.cos(a + b) * L * .35, Y + dy + Math.sin(a + b) * L * .35, X + dx + Math.cos(a - b) * L * .7, Y + dy + Math.sin(a - b) * L * .7, X + dx + Math.cos(a) * L, Y + dy + Math.sin(a) * L); x.stroke(); } } const t = new T3.CanvasTexture(c); t.premultiplyAlpha = true; t.wrapS = t.wrapT = T3.RepeatWrapping; t.anisotropy = 8; return TEX[id] = t; }
  /* 远处：折起来立着的纸，一排压一排，是一座纸城。每一座是一张纸从中间折一道立住，两面一明一暗，上沿露出纸的厚薄，窗是剪出来的 */
  function town(sc, W0, u) {
    const r = rng(41), pos = [], nm = [], uv = [], sz = [], add = (x0, z0, x1, z1, h0, h1, n, id, w0, w1, d) => { [[x0, 0, z0, w0, h0], [x1, 0, z1, w1, h1], [x1, h1, z1, w1, h1], [x0, 0, z0, w0, h0], [x1, h1, z1, w1, h1], [x0, h0, z0, w0, h0]].forEach(q => { pos.push(q[0], q[1], q[2]); nm.push(n); uv.push(q[3], q[1]); sz.push(q[4], id, d); }); };
    [[96, 5, 15, 21], [74, 4.4, 9, 16], [55, 3.6, 5, 10.5]].forEach(([d, w, a, b], k) => { let x = -d * .42; while (x < d * .42) { const wl = w * (.6 + r() * .6), wr = w * (.6 + r() * .6), t = r(), mid = Math.abs(x + wl) / d, low = k === 2 ? .45 + 1.7 * mid : .7 + .9 * mid, top = (a + (b - a) * r()) * Math.min(1.15, low), g = t < .4 ? top * .80 : t < .7 ? top : top * .9, z = -d + r() * 3, dz = 1.4 + r() * 2.2, id = r() * 99; add(x, z, x + wl, z + dz, g, top, 1, id, 0, wl, k); add(x + wl, z + dz, x + wl + wr, z, top, t < .7 ? g : top * .72, 0, id + 1, wl, wl + wr, k); x += wl + wr + (r() < .3 ? w * .5 : -.4); } });
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.setAttribute('l', new T3.Float32BufferAttribute(nm, 1)); g.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2)); g.setAttribute('s', new T3.Float32BufferAttribute(sz, 3));
    const m = new T3.Mesh(g, new T3.ShaderMaterial({uniforms: {pb: u.pb, light: u.light, bg: u.bg, fx: u.fx, dim: u.dim}, transparent: true, depthWrite: false, depthTest: false, side: T3.DoubleSide, extensions: {derivatives: true}, vertexShader: 'attribute float l;attribute vec3 s;varying vec2 q;varying float n;varying vec3 z;void main(){q=uv;n=l;z=s;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `precision highp float;varying vec2 q;varying float n;varying vec3 z;uniform vec3 pb,bg;uniform float light,dim;uniform sampler2D fx;float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){float top=z.x-q.y,id=floor(z.y),k=z.z;vec3 c=light>.5?pb*mix(.74,.97,n):(pb*1.7+vec3(.03,.022,.012))*mix(.62,1.45,n);vec4 f=texture2D(fx,q/14.+id*.37);c=mix(c,f.rgb/max(f.a,.01),f.a*.35);
c*=mix(light>.5?.86:.6,1.06,smoothstep(0.,9.,q.y));float px=fwidth(q.y);float e=smoothstep(px*2.2+.05,px*.8,top);c=mix(c,light>.5?min(vec3(1.),pb*1.08+.06):pb*1.3+vec3(.30,.25,.18),e*(.5+.4*n));
vec2 g=vec2(q.x/1.25,q.y/1.9),i=floor(g),w=abs(fract(g)-.5);float on=step(.74,H(i+id*3.1))*step(w.x,.24)*step(w.y,.30)*step(1.6,top)*step(1.5,q.y);vec3 wc=light>.5?pb*.52:mix(pb*.4,vec3(.86,.60,.28),step(.62,H(i+id*7.7))*.62);c=mix(c,wc,on*.8);
c=mix(c,bg,(k<.5?.66:k<1.5?.40:.12)*(light>.5?.9:1.));c=mix(c,bg,smoothstep(12.,24.,q.y)*.5);gl_FragColor=vec4(c*(1.-dim),1.);}`}));
    m.renderOrder = -9.5; m.frustumCulled = false; sc.add(m); return m; }

  function skin(gk) { // 掷骰那一场用的颜色：全部从故事现在的样子里取
    const L = look(), c = shot(24, 52), top = avg(c, .08, .3), low = avg(c, .45, .98), b = lum(low) > .22, ink = rgb(css('--ink')), P = PLAY3.GROUND[gk], up = mix(low, b ? [255, 255, 255] : ink, b ? .5 : .34);
    const v = n => css('--' + n); return {b, low, top, ink, G: {...P, t: L === 'paper' ? 0 : L === 'survival' ? 2 : 1, sky: hex(top), g1: hex(up), g2: hex(mix(low, b ? [90, 90, 100] : [255, 255, 255], .3)), face: v('ink'), acc: v('acc'), sh: hex(mix(low, [0, 0, 0], b ? .72 : .9)), so: b ? .3 : .5, cap: 0, ref: 0, dust: [hex(up), 0, .5, 0], ink: {bg: v('bg'), ink: v('ink'), popc: v('popc'), ctl: v('ctl'), acc: v('acc'), dim: v('dim'), mute: v('mute')}}};
  }

  const _mount = PLAY3.mount; PLAY3.mount = function (host, act, api) {
    if (!T3 || !host.classList.contains('dz__pm')) return _mount.apply(this, arguments);   // 宠物模式照旧
    const pick = PLAY3.pick; PLAY3.pick = null; const gk = PLAY3.groundOf(), keep = PLAY3.GROUND[gk], K = skin(gk), S0 = T3.Scene; let sc = null, r = null;
    PLAY3.GROUND[gk] = K.G; try { T3.Scene = function () { return sc = sc || new S0(); }; r = _mount.call(this, host, act, api); } finally { T3.Scene = S0; PLAY3.GROUND[gk] = keep; PLAY3.pick = pick; }
    if (!r) return r; host.dataset.gnd = 'story'; host.dataset.tone = K.b ? 'light' : 'dark'; shade(host, K); if (sc) { floor(sc, K, host, act); const add = sc.add; sc.add = function (...a) { a.forEach(o => wide(o) && melt(o)); return add.apply(this, a); }; } enter(); return r; };

  /* 骰子和地面一样亮就看不出轮廓：脚下那一摊往亮或往暗挪，挪到和骰子差开为止，哪边近往哪边。1.9 是亮度比 */
  const con = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05), reach = (c, to, ok) => { for (let t = 0; t < 1; t += .02) { const q = mix(c, to, t); if (ok(lum(q))) return q; } return to; };
  function under(K, lit, pool, d) { const g0 = mix(K.low, lit, pool), g = lum(g0), R = 1.95; if (con(d, g) >= 1.75) return {a: 0, c: g0}; const dn = (d + .05) / R - .05, up = (d + .05) * R - .05, dark = dn > .003 && (g <= d || up > .9 || g - dn < up - g); return {a: .94, c: dark ? reach(g0, [0, 0, 0], v => v <= dn) : reach(g0, lit, v => v >= up)}; }
  /* 骰子落定以后，读它在画面上到底有多亮：在它画完的那一刻取它身上几点的中间值。换了别的骰子也对 */
  function look1(R, m, cam) { const gl = R.getContext(), S = R.getDrawingBufferSize(new T3.Vector2()), p = m.getWorldPosition(new T3.Vector3()), q = p.clone().project(cam), e = p.clone().add(new T3.Vector3(0, 1, 0)).project(cam), k = (e.y - q.y) * .5 * S.y, b = new Uint8Array(4), v = []; for (const [x, y] of [[-.7, .1], [.7, .1], [-.4, .8], [.4, .8], [0, -.8], [-.6, -.5], [.6, -.5], [0, .3], [0, 0]]) { gl.readPixels(Math.round((q.x * .5 + .5) * S.x + x * k), Math.round((q.y * .5 + .5) * S.y + y * k), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); if (b[3] > 200) v.push(lum(b)); } v.sort((a, b) => a - b); return v.length > 4 ? v[v.length >> 1] : null; }
  /* 顶栏的字压在亮天上看不清：头顶那一条往反方向压一点，正好压到看得清为止 */
  /* 下面那几行字：末世黄、红、蓝三种天色偏亮，字背后压一层暗，压到小字也有 4.5 倍。小程序 run-open/engine/tone.js 是同一张表 */
  const LOW = {survival: {yellow: .28, red: .1, blue: .08}};
  function shade(host, K) { host.style.setProperty('--low', (LOW[look()] || {})[pal()] || 0); const c = shot(24, 52), top = avg(c, .055, .125), il = lum(K.ink), to = il > .4 ? [0, 0, 0] : [255, 255, 255]; let a = 0; while (a < .6 && con(il, lum(mix(top, to, a))) < 4.8) a += .02; const w = SCR && SCR.querySelector('canvas.world'); if (SCR) SCR.querySelectorAll('.st-shade').forEach(e => e.remove()); if (a && w) { const e = h('i', {class: 'st-shade'}); e.style.backgroundImage = `linear-gradient(rgba(${to},${a.toFixed(2)}) 96px,rgba(${to},0) 190px)`; w.after(e); requestAnimationFrame(() => e.classList.add('on')); } ph().classList.toggle('dz-key', a > 0); }

  /* 铺在地上的东西（我的地面、别人打在地上的光）到了远处一律融进背景：按屏幕上离地平线多少像素算，所以多亮都没有硬边 */
  const MELT = 170, fwd = T3 && new T3.Vector3();
  function melt(m) { const mt = m.material; if (mt._melt) return m; mt._melt = 1; const u = mt.uniforms, pre = mt.blending === T3.CustomBlending && mt.blendSrc === T3.OneFactor; u.stH = {value: 1e5}; u.stR = {value: 1}; mt._far = u.pb && u.hasTx && u.hasTx.value ? 34 : MELT; mt.fragmentShader = mt.fragmentShader.replace(/void\s+main\s*\(\s*\)/, 'uniform float stH,stR;void stMain()') + `\nvoid main(){stMain();float q=clamp((stH-gl_FragCoord.y)/stR,0.,1.);q=q*q*(3.-2.*q);gl_FragColor${pre ? '' : '.a'}*=q;}`;
    const old = m.onBeforeRender; m.onBeforeRender = function (R, s, cam) { old && old.apply(this, arguments); const H = R.getDrawingBufferSize(new T3.Vector2()).y; cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize().multiplyScalar(1e4).add(cam.position); fwd.y = 0; fwd.project(cam); u.stH.value = (fwd.y * .5 + .5) * H; u.stR.value = mt._far * H / (R.domElement.clientHeight || H); mt.uniformsNeedUpdate = true; }; return m; }
  const wide = o => o && o.isMesh && o.material && o.material.isShaderMaterial && o.geometry.parameters && o.geometry.parameters.width >= 100;

  const v3 = c => ({value: new T3.Vector3(c[0] / 255, c[1] / 255, c[2] / 255)});
  function floor(sc, K, host, act) {
    const g = sc.children.find(m => m.isMesh && m.renderOrder === -10); if (!g) return; const L = look(), W = world(), m = L === 'survival' ? WXG[W ? W.weather : WEATHER_OF[pal()]] || WXG.rain : L === 'cyber' ? TMG[W ? W.time : TIME_OF[pal()]] || TMG.night : {}, ink = K.ink, f = n => ({value: m[n] || 0});
    const lit = K.b ? [255, 252, 244] : L === 'paper' ? [255, 206, 138] : L === 'survival' ? mix(ink, [190, 210, 235], .5) : L === 'cyber' ? mix(rgb(css('--ink')), rgb(css('--acc2')), .3) : mix(ink, rgb(css('--acc')), .5);
    const u = {k: {value: KIND[L] == null ? 1 : KIND[L]}, t: {value: 0}, pool: {value: K.b ? .22 : L === 'survival' ? .22 : L === 'cyber' ? .22 : .27}, da: {value: 0}, dc: v3(K.low), wet: f('wet'), rain: f('rain'), snow: f('snow'), sun: f('sun'), neon: f('neon'), light: {value: K.b ? 1 : 0}, rise: {value: 1}, lit: v3(lit), ink: v3(L === 'survival' && K.b ? [255, 255, 255] : ink), ac: v3(rgb(css('--acc'))), ac2: v3(rgb(css('--acc2'))), p1: {value: new T3.Vector2(0, -29)}, p2: {value: new T3.Vector2(-6, -54)}, o: {value: new T3.Vector2(0, -15)}, rp: {value: [0, 1, 2, 3].map(() => new T3.Vector4(0, 0, -1, 0))}, tx: {value: L === 'paper' ? paperTex() : null}, fx: {value: L === 'paper' ? fibreTex() : null}, pb: v3((PAPER[pal()] || PAPER.white).base), bg: v3(K.top), dim: {value: 0}, hasTx: {value: L === 'paper' ? 1 : 0}, vf: {value: L === 'paper' && (PAPER[pal()] || {}).ruled ? 0 : .6}};
    g.material.dispose(); g.material = new T3.ShaderMaterial({uniforms: u, transparent: true, depthWrite: false, extensions: {derivatives: true}, vertexShader: VSH, fragmentShader: FSH});
    const tw = L === 'paper' ? town(sc, W, u) : null;
    /* 湿地上有阿蓬的倒影 */
    let pm = null, ref = null; if (m.wet > .3) { sc.traverse(o => { if (o.isMesh && o.material.map && o.material.map.image === act.cv) pm = o; }); if (pm) { const mt = new T3.ShaderMaterial({uniforms: {m: {value: pm.material.map}, a: {value: .34 * m.wet}, t: u.t}, transparent: true, depthTest: false, depthWrite: false, side: T3.DoubleSide, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D m;uniform float a,t;void main(){vec2 q=(v*560.-vec2(40.,26.))/vec2(480.,508.);if(q.y<0.)discard;float h=min(q.y,1.);vec4 c=texture2D(m,v+vec2(sin(q.y*46.+t*1.7)*.01029*h,0.),h*2.);gl_FragColor=vec4(c.rgb,c.a*a*pow(1.-h,1.5)*smoothstep(0.,.05,v.x)*smoothstep(1.,.95,v.x));}'}); ref = new T3.Mesh(pm.geometry, mt); ref.renderOrder = -6; ref.frustumCulled = false; pm.parent.add(ref); } }
    const st = G3 = {u, host, K, ripple(x, z, v) { const s = u.rp.value; st.i = ((st.i || 0) + 1) % 4; s[st.i].set(x, z, 0, v); }}; let last = 0, py = 9, dn = 0, x0 = null, da = 0, seen = 0;
    g.onBeforeRender = (R, s, cam) => { const n = performance.now(), dt = Math.min(.05, (n - (last || n)) / 1000); last = n; if (on) calm(W); u.t.value = n / 1000 % 900; const e = 1 - Math.exp(-dt * 6), toy = X && X.toy; if (!x0) { x0 = 1; u.o.value.set(cam.position.x, cam.position.z - 9.7); if (tw) tw.position.set(cam.position.x, 0, cam.position.z); }
      if (tw) { const s = WIN.stage; u.dim.value = s ? clamp(s.U.dim.value * 1.05, 0, .85) : 0; }
      u.da.value += ((toy && toy.m && !toy.m.visible ? 0 : da) - u.da.value) * e; if (toy && toy.m && !seen && DICE.cur && DICE.cur.st === 'wait') { seen = 1; const m = toy.m, old = m.onAfterRender; let n0 = 0; m.onAfterRender = function (R, s, cam) { old && old.apply(this, arguments); if (++n0 < 12) return; m.onAfterRender = old; const d = look1(R, m, cam); if (d == null) return; const w = under(K, lit, u.pool.value, d); st.die = [d, w.a]; if (w.a) { u.dc.value.set(...w.c.map(v => v / 255)); da = w.a; } }; }
      if (toy && toy.m) { const q = toy.m.position, vis = toy.m.visible, y = q.y; if (vis) { u.p1.value.x += (q.x - u.p1.value.x) * e; u.p1.value.y += (q.z - u.p1.value.y) * e; const v = (py - y) / Math.max(dt, .008); if (dn > 2.5 && v <= 0) st.ripple(q.x, q.z, clamp(dn / 24, .25, 1)); dn = v > 0 ? v : 0; py = y; } }
      if (X && X.pos) u.p2.value.set(X.pos[0], X.pos[1]); u.rp.value.forEach(q => { if (q.z >= 0) { q.z += dt * .95; if (q.z > 1) q.z = -1; } });
      if (ref) { ref.scale.set(pm.scale.x, -pm.scale.y, 1); ref.position.set(pm.position.x, -2 * pm.parent.position.y - pm.position.y, .02); } };
    melt(g);
  }
  /* 掷骰那一局开始时，把场里的把手接过来 */
  const fg = PLAY3.GAMES.find(g => g.k === 'fate'); if (fg) { const run = fg.run; fg.run = function (x) { X = x; return run.apply(this, arguments); }; }

  /* ---------- 这一页放倒 ---------- */
  const MS = 560, HZ = .1, SKIP = '.world,.tophd,.hud2,.gauge,.seals,.lamp,.walkpill,.pt,.eggb,.fl,.st-snap,.st-shade', io = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const WAVE = Array.from({length: 41}, (_, i) => .5 + .3 * Math.sin(i / 40 * 9.4 + .6) + .2 * Math.sin(i / 40 * 20 + 2)), pc = v => (v * 100).toFixed(1) + '%';
  /* p：0 立着，1 倒平。a 倒了几度，o 字还剩多少，m 字是怎么没的 */
  const FALL = {
    stardust: {a: p => 90 * io(p), o: p => 1 - sm(.35, .95, p), fx: (e, p) => { e.style.filter = p > .02 && p < .99 ? `blur(${(p * p * 5).toFixed(1)}px)` : ''; }},
    paper: {a: p => p < .74 ? 90 * Math.pow(p / .74, 2.4) : 90 - 5 * Math.sin((p - .74) / .26 * Math.PI) * (1 - p) * 3, o: p => 1 - sm(.62, 1, p)},
    survival: {a: p => p < .58 ? 90 * Math.pow(p / .58, 2) : 90, o: p => 1 - sm(.8, 1, p), fx: (e, p) => { const q = clamp((p - .3) / .7, 0, 1); e.style.clipPath = q > 0 && q < 1 ? 'polygon(' + WAVE.map((w, i) => pc(i / 40) + ' ' + pc(clamp(q * 1.6 - w * .6, 0, 1))).join(',') + ',100% 100%,0 100%)' : ''; }},
    cyber: {a: p => 90 * io(Math.min(1, Math.round(p * 7) / 7)), o: p => 1 - sm(.85, 1, p), fx: (e, p) => { const n = 11, a = []; if (p <= .02 || p >= 1) { e.style.webkitMaskImage = e.style.maskImage = ''; return; } for (let i = 0; i < n; i++) { const b = i / n, k = b + (1 - clamp(p * 1.9 - (1 - b) * .9, 0, 1)) / n; a.push(`#000 ${pc(b)},#000 ${pc(k)},transparent ${pc(k)},transparent ${pc((i + 1) / n)}`); } e.style.webkitMaskImage = e.style.maskImage = `linear-gradient(to bottom,${a.join(',')})`; }}
  };
  let run = 0;
  const pages = scr => [...scr.children].filter(e => !e.matches(SKIP) && !e.classList.contains('page-x'));
  function tip(scr, from, to, ms, done) { // 把一屏里的内容当成一整页，绕着屏幕底边转
    const id = ++run, F = FALL[look()] || FALL.paper, H = scr.clientHeight || 844, hz = 200 + (H - 350) * HZ, els = pages(scr), base = els.map(e => { const t = getComputedStyle(e).transform; return t === 'none' ? '' : t; }); scr.style.perspective = '603px'; scr.style.perspectiveOrigin = `50% ${hz}px`; els.forEach(e => { e.classList.add('st-lay'); e.style.transformOrigin = `50% ${H - e.offsetTop}px`; });
    const put = p => els.forEach((e, i) => { e.style.transform = p > .001 ? `rotateX(${F.a(p).toFixed(2)}deg) ${base[i]}` : ''; e.style.setProperty('opacity', F.o(p).toFixed(3), 'important'); F.fx && F.fx(e, p); }), end = () => { els.forEach(e => { e.classList.remove('st-lay'); ['transform', 'transformOrigin', 'filter', 'clipPath', 'webkitMaskImage', 'maskImage'].forEach(k => { e.style[k] = ''; }); e.style.removeProperty('opacity'); }); scr.style.perspective = scr.style.perspectiveOrigin = ''; done && done(); SCR === scr && edges(); };
    if (still()) { end(); return; } const t0 = performance.now(); put(from); const step = n => { if (id !== run || !scr.isConnected) return end(); const q = clamp((n - t0) / ms, 0, 1); put(from + (to - from) * q); q < 1 ? requestAnimationFrame(step) : end(); }; requestAnimationFrame(step);
  }
  let on = 0;
  function enter() { on = 1; const L = look(), W = world(); calm(W); if (!SCR) return; tip(SCR, 0, 1, MS); if (W && L === "cyber") { try { W.draw(); } catch (e) {} W.run = false; }   // 城市那条街停在这一刻，不同时画两台
    if (!still() && L === 'survival') setTimeout(() => { if (G3) { G3.ripple(0, -28, 1); G3.ripple(-3, -34, .6); } vibrate(8); }, MS * .58); }
  /* 收场：掷骰的人把结果交出去以后，要么还在原来那一屏（路上），要么马上换一屏（第一章、结局）。两种都从倒平的那一页立起来 */
  const calm = W => { if (W && W.weather === 'storm' && look() === 'survival') { if (!W.wxp) { W.t = 0; try { W.draw(); } catch (e) {} } W.flashAt = Math.max(W.flashAt || 0, performance.now() / 1000 + 1.6); W.strobe = []; } };   // 翻页和掷骰的时候不打闪，不跟输赢抢
  let down = null;
  function leave() { on = 0; ph().classList.remove('dz-key'); if (SCR) SCR.querySelectorAll('.st-shade').forEach(e => { e.classList.remove('on'); setTimeout(() => e.remove(), 420); }); X = null; const W = world(); let snap = null; if (look() === 'cyber' && W && W._city && W._city.built) { snap = shot(390, 844); snap.className = 'st-snap'; } down = {old: SCR, W, snap}; ph().classList.add('st-hold'); let n = 0; const wait = () => { if (!down) return; if (n++ < 2) return requestAnimationFrame(wait); back(); }; requestAnimationFrame(wait); }
  function back() { const {W} = down; down = null; calm(W); ph().classList.remove('st-hold'); if (W && !W.run && W.cv.isConnected) W.start(); if (SCR && SCR.querySelector('.rd')) tip(SCR, 1, 0, MS - 40); }
  function arrive(s) { const {snap} = down, P = ph(), q = s.querySelector('.chh'); down = null; calm(world()); P.classList.remove('st-hold'); P.classList.add('st-back'); s.classList.add('st-in'); q && q.classList.add('on'); if (snap) { s.prepend(snap); setTimeout(() => snap.remove(), 1600); }
    tip(s, 1, 0, MS - 40); setTimeout(() => s.classList.add('st-ln'), 280); setTimeout(() => P.classList.remove('st-back'), MS + 80); setTimeout(() => s.classList.remove('st-in', 'st-ln'), 2600); }
  const _dis = dissolveText; dissolveText = function (done) { return down ? done() : _dis.apply(this, arguments); };   // 那一页已经倒下去了，不用再散一遍
  const _dice = DICE.open; DICE.open = function () { return _dice.apply(this, arguments).then(r => { if (on) leave(); return r; }); };

  /* ---------- 控件不压字 ---------- */
  function edges() {
    const scr = SCR, rd = scr && scr.querySelector('.rd'); if (!rd) return; const R = scr.getBoundingClientRect(), z = R.height / scr.clientHeight || 1, vis = e => e && e.offsetWidth && getComputedStyle(e).display !== 'none', rel = e => { const r = e.getBoundingClientRect(); return [(r.top - R.top) / z, (r.bottom - R.top) / z]; };
    let top = 0, bot = scr.clientHeight; const box = scr.querySelector('.navbox'); [box && !box.classList.contains('is-radar') && box, scr.querySelector('.hud2__r'), ...(scr.querySelector('.seals') || {children: []}).children].forEach(e => { if (vis(e)) top = Math.max(top, rel(e)[1]); });
    const p = scr.querySelector('.walkpill'); if (p) bot = Math.min(bot, scr.clientHeight - 26 - 48); const pt = scr.querySelector('.pt'); if (vis(pt)) { const tf = new DOMMatrix(getComputedStyle(pt).transform), y = tf.m42; pt.querySelectorAll('.pt__hit,.pt__fold,.pt__card').forEach(e => { if (vis(e) && getComputedStyle(e).opacity > .05) bot = Math.min(bot, rel(e)[0] - y); }); }
    const bb = scr.querySelector('.pt__bub.on'); scr.classList.toggle('st-tall', !!(bb && p && bb.getBoundingClientRect().bottom > p.getBoundingClientRect().top - 2));   // 阿蓬的话太长才让听读那颗让开
    rd.style.setProperty('--rt', Math.round(top + 3) + 'px'); rd.style.setProperty('--rb', Math.round(scr.clientHeight - bot + 3) + 'px');
    /* 滚到底，最后一行字、最后一个按钮要整个露在控件上面，不管它是谁放的。量的是看得见的东西，不是块，块自带的空白不重复加。页面正在倒、正在立的时候不量 */
    const inn = rd.querySelector('.rd__in'); if (!inn || scr.querySelector('.st-lay')) return; const y0 = inn.getBoundingClientRect().top; let end = 0; inn.querySelectorAll('*').forEach(e => { if (e.offsetHeight && (/^(BUTTON|A|IMG|CANVAS|INPUT|TEXTAREA)$/.test(e.tagName) || [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()))) end = Math.max(end, (e.getBoundingClientRect().bottom - y0) / z); }); if (!end) return;
    const had = parseFloat(inn.style.paddingBottom) || 0, pad = Math.max(0, Math.round(scr.clientHeight - bot + 44 - (inn.offsetHeight - had - end))); if (Math.abs(pad - had) > 1) inn.style.paddingBottom = pad ? pad + 'px' : '';
  }
  const _open = openChapter; openChapter = function () {
    const r = _open.apply(this, arguments), scr = SCR, rd = scr && scr.querySelector('.rd'); if (!rd) { if (down) back(); return r; } edges(); if (down) arrive(scr); [80, 700, 1700, 3400].forEach(t => setTimeout(() => SCR === scr && edges(), t));
    const ob = new MutationObserver(() => { clearTimeout(ob.t); ob.t = setTimeout(() => SCR === scr && edges(), 60); }); ob.observe(scr, {childList: true}); const inn = rd.querySelector('.rd__in'); if (inn && window.ResizeObserver) new ResizeObserver(() => { clearTimeout(ob.r); ob.r = setTimeout(() => SCR === scr && edges(), 80); }).observe(inn); ['.seals', '.pt', '.pt__bub', '.navbox'].forEach(q => { const e = scr.querySelector(q); e && ob.observe(e, {childList: true, attributes: true, attributeFilter: ['class']}); });
    /* 手指往下读，听读那颗收成小圆；停下来才展开。它只在正文收住以后的那一条里活动 */
    const p = scr.querySelector('.walkpill'); let y0 = rd.scrollTop, t = 0; rd.addEventListener('scroll', () => { const y = rd.scrollTop, d = y - y0; y0 = y; if (!p) return; clearTimeout(t); if (d > 0) p.classList.add('min'); t = setTimeout(() => p.isConnected && p.classList.remove('min'), 900); }, {passive: true});
    return r; };
  addEventListener('resize', () => edges());
  return {edges, tip, skin, shot, get g3() { return G3; }, get X() { return X; }, MS};
})();

/* 看得见的后果：掉一颗心、只剩一颗、一次答对得一颗星、掷出 20。哪种题都走这里，题自己不用管。
   四套主题是四种材料，不是四种颜色：星尘 = 一把尘，纸本 = 剪开的一张，末世 = 一条心跳线，城市 = 一根灯管。得到就是失去倒着放。 */
const FEEL = (() => {
  const HEART = 'M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z', STAR = 'M12 3l2.4 5.6 6.1.6-4.6 4 1.4 6-5.3-3.2L6.7 19.2l1.4-6-4.6-4 6.1-.6z';
  const PATH = {hp: HEART, luck: STAR, sta: 'M13.5 2.5 5 13.5h5.5L9.500 21.500 19 10h-6z'}, MID = {hp: 13.4, luck: 11.6, sta: 12}, RED = '#ff453a', SX = 230, SY = 142, BIG = 5, TAU = Math.PI * 2;
  const look = () => ph().dataset.look || 'stardust', ez = t => 1 - Math.pow(1 - t, 3), io = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, rnd = (a, b) => a + Math.random() * (b - a);
  /* 形状的点：描边一圈、里面一把 */
  const SH = {}; const shape = k => { if (SH[k]) return SH[k]; const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', PATH[k]); const L = p.getTotalLength(), line = [], fill = [], P = new Path2D(PATH[k]), c = h('canvas').getContext('2d'); for (let i = 0; i <= 120; i++) { const q = p.getPointAtLength(L * i / 120); line.push([q.x - 12, q.y - MID[k]]); } let g = 0; while (fill.length < 240 && g++ < 4000) { const x = Math.random() * 24, y = Math.random() * 24; if (c.isPointInPath(P, x, y)) fill.push({x: x - 12, y: y - MID[k], a: rnd(0, TAU), v: rnd(30, 210), r: rnd(.7, 2.3), w: rnd(0, 9)}); } return SH[k] = {P, line, fill}; };
  const put = (c, k, x, y, s, r, sx) => { c.translate(x, y); c.rotate(r || 0); c.scale(s * (sx == null ? 1 : sx), s); c.translate(-12, -MID[k]); };

  /* t 从 0 到 1：0 是完整的，1 是没了 */
  const MAT = {
    stardust(c, k, t, X, Y, s, col, ink) { const S = shape(k), a = t < .14 ? 1 - .45 * io(t / .14) : 0, u = clamp((t - .14) / .86, 0, 1), e = ez(u); S.fill.forEach(q => { const n = a || .55 + e * .2, x = X + q.x * s * n + Math.cos(q.a + e * 1.4) * q.v * e, y = Y + q.y * s * n + Math.sin(q.a + e * 1.4) * q.v * e * .9 + 60 * u * u; c.globalAlpha = (1 - u * u) * (.65 + .35 * Math.sin(q.w + t * 22)); c.fillStyle = q.r > 1.7 ? ink : col; const r = q.r * (a ? 1.35 : 1.25 - .6 * u); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }); },
    paper(c, k, t, X, Y, s, col) { const P = shape(k).P, u = clamp((t - .16) / .84, 0, 1), gap = Math.min(1, t / .16); [-1, 1].forEach(d => { const sway = Math.sin(u * 6 + d) * 22 * u, x = X + d * (4.5 * gap + 74 * u) + sway, y = Y + 560 * u * u + (d > 0 ? 70 * u : 0), f = Math.cos(u * (d > 0 ? 6 : 4.8)); c.save(); put(c, k, x, y, s, d * (.1 * gap + .9 * u), Math.sign(f) * Math.max(.12, Math.abs(f))); c.beginPath(); const z = [[12, -2], [13.2, 6], [10.9, 9.2], [13.4, 12.6], [11, 16], [12.6, 26]]; c.moveTo(d < 0 ? -6 : 30, -2); z.forEach(q => c.lineTo(q[0], q[1])); c.lineTo(d < 0 ? -6 : 30, 26); c.closePath(); c.clip(); c.shadowColor = '#0006'; c.shadowBlur = 8; c.shadowOffsetY = 4; c.fillStyle = f < 0 ? '#a8322a' : col; c.fill(P); c.restore(); }); },
    survival(c, k, t, X, Y, s, col) { const L = shape(k).line, n = L.length - 1, u = io(clamp(t / .5, 0, 1)), flat = clamp((t - .5) / .22, 0, 1), beat = v => { const q = (v - .5) * 14; return Math.abs(q) > 1.6 ? 0 : (q < -.5 ? -.25 * (q + 1.6) : q < .2 ? 1.7 * (q + .5) - .28 : 1 - 1.4 * (q - .2)) * -46; }; c.globalAlpha = 1 - clamp((t - .8) / .2, 0, 1); c.strokeStyle = col; c.lineWidth = 4 - 1.6 * u; c.lineJoin = c.lineCap = 'round'; c.beginPath(); L.forEach((q, i) => { const v = i / n, x = (X + q[0] * s) * (1 - u) + 390 * v * u, y = (Y + q[1] * s) * (1 - u) + (Y + beat(v) * (1 - flat)) * u; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); if (u < .3) { c.save(); c.globalAlpha = 1 - u / .3; put(c, k, X, Y, s); c.fillStyle = col; c.fill(shape(k).P); c.restore(); } },
    cyber(c, k, t, X, Y, s, col) { const L = shape(k).line, F = [1, .15, 1, 1, .08, .7, .1, 1, 0], on = t < .4 ? F[Math.floor(t / .4 * 9)] : 0, u = clamp((t - .4) / .6, 0, 1); [[0, 41], [40, 82], [81, 120]].forEach((g, j) => { const m = L[Math.round((g[0] + g[1]) / 2)], d = j - 1; c.save(); c.translate(X + m[0] * s + d * 46 * u, Y + m[1] * s + 640 * u * u - (1 - Math.abs(d)) * 34 * u); c.rotate((d || .6) * 2.6 * u); c.beginPath(); for (let i = g[0]; i <= g[1]; i++) { const x = (L[i][0] - m[0]) * s, y = (L[i][1] - m[1]) * s; i > g[0] ? c.lineTo(x, y) : c.moveTo(x, y); } c.lineCap = c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = '#6f7480'; c.globalAlpha = 1 - clamp((u - .75) / .25, 0, 1); c.stroke(); if (on) { c.globalAlpha = on; c.shadowColor = col; c.shadowBlur = 26; c.strokeStyle = col; c.stroke(); c.shadowBlur = 0; c.lineWidth = 2.2; c.strokeStyle = '#fff'; c.stroke(); } c.restore(); }); if (u > 0 && u < .5) for (let i = 0; i < 16; i++) { const a = i * 2.4, v = 60 + i * 11 % 90; c.globalAlpha = 1 - u * 2; c.fillStyle = i % 3 ? '#ffd27a' : '#fff'; c.fillRect(X + Math.cos(a) * v * u * 2, Y + Math.sin(a) * v * u * 2 + 260 * u * u, 2.4, 2.4); } }
  };
  const DUR = {stardust: 1150, paper: 1500, survival: 1500, cyber: 1400};

  let cv = null, jobs = [], raf = 0;
  const run = (ms, draw, end) => { if (!cv || !cv.isConnected) { cv = h('canvas', {class: 'fl-c', width: 780, height: 1688, 'aria-hidden': 'true'}); ph().append(cv); } jobs.push({t0: performance.now(), ms: ms * API.slow, draw, end}); if (!raf) raf = requestAnimationFrame(tick); };
  function tick(n) { raf = 0; const c = cv.getContext('2d'); c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, 390, 844); const done = []; jobs = jobs.filter(j => { const t = clamp((n - j.t0) / j.ms, 0, 1); if (t < 1) { c.save(); j.draw(c, t); c.restore(); return true; } done.push(j); return false; }); done.forEach(j => j.end && j.end()); if (jobs.length) { if (!raf) raf = requestAnimationFrame(tick); } else if (cv) { cv.remove(); cv = null; } }

  let row = null, rt = 0;
  const X = () => JN.X && JN.X(), tint = k => { const x = X(), c = x && /-dot$/.test(x.kind.id) ? getComputedStyle(x.root.querySelector('.jn-h')).color : ''; return c || (k === 'hp' ? RED : look() === 'cyber' ? '#5dffb0' : '#34c759'); };
  /* 一排心（或星）只在变的那一刻出来；剩一颗时留着，一直跳到这道题做完 */
  function strip(k, n) { clearTimeout(rt); row && row.remove(); const x = X(), r = row = h('div', {class: 'fl', role: 'status'}); r.style.color = tint(k); for (let i = 0; i < 5; i++) { const e = h('i', {class: i < n ? '' : 'off'}); e.innerHTML = STAT_IC[k]; r.append(e); } (x ? x.root : ph()).append(r); if (!DICE.still()) r.animate([{opacity: 0, transform: 'translateY(-10px)'}, {opacity: 1, transform: 'none'}], {duration: 200, easing: 'ease-out'}); return r; }
  const gone = (r, ms) => { rt = setTimeout(() => { r.classList.add('bye'); setTimeout(() => r.remove(), 320); if (row === r) row = null; }, ms); };
  const slot = (r, i) => { const q = JN.u.rect(r.children[i]); return [q.x + q.w / 2, q.y + q.h / 2]; };

  function hit(a, el) { const e = h('i', {class: 'fl-h'}); ph().append(e); setTimeout(() => e.remove(), 620); el = el || (X() ? X().root : SCR); if (DICE.still() || !el) return; el.animate([0, -1, .85, -.55, .3, 0].map((v, i) => ({translate: v * a + 'px ' + (i % 2 ? .3 : -.3) * v * a + 'px'})), {duration: 300, easing: 'ease-out'}); }

  function lose(v0, v1) {
    const x = X(), still = DICE.still(); hit(8); vibrate([30, 30, 60]); SFX.cue('no'); if (!x) return still || brk(195, 300, tint('hp'), null);
    const r = strip('hp', v0), i = v0 - 1, e = r.children[i]; r.setAttribute('aria-label', '生命还剩 ' + v1); const end = () => v1 === 1 ? r.classList.add('last') : gone(r, 900);
    if (still) { e.classList.add('off'); return end(); }
    const col = tint('hp'); setTimeout(() => { if (!r.isConnected) return; const [sx, sy] = slot(r, i); e.classList.add('off'); run(260, (c, t) => { const u = ez(t); put(c, 'hp', sx + (SX - sx) * u, sy + (SY - sy) * u, .71 + (BIG - .71) * u); c.fillStyle = col; c.fill(shape('hp').P); }, () => brk(SX, SY, col, end)); }, 330);
  }
  function brk(x, y, col, end) { const L = MAT[look()] ? look() : 'stardust', ink = X() ? X().C.ink : '#fff'; const q = X() && X().root; q && (q.classList.add('fl-q'), setTimeout(() => q.classList.remove('fl-q'), DUR[L] * .6 * API.slow)); SFX.cue('lose'); vibrate(40); run(DUR[L], (c, t) => MAT[L](c, 'hp', t, x, y, BIG, col, ink), end); }

  /* 得到：同一种材料倒着放，拼好了落回那一排 */
  function gain(k, v0, v1, at) {
    const r = strip(k, v0), i = v1 - 1, e = r.children[i], full = v0 === v1; r.setAttribute('aria-label', (k === 'hp' ? '生命 ' : '幸运 ') + v1); const end = () => { e.classList.remove('off'); vibrate(16); SFX.cue('gain'); if (!DICE.still()) e.animate([{transform: 'scale(1.7)'}, {transform: 'scale(.9)', offset: .6}, {transform: 'none'}], {duration: 340, easing: 'ease-out'}); if (v1 > 1 || k !== 'hp') gone(r, 1500); };
    if (DICE.still() || full) return end(); const L = MAT[look()] ? look() : 'stardust', col = tint(k), ink = X() ? X().C.ink : '#fff', [x, y] = at || [SX, SY];
    run(DUR[L] * .62, (c, t) => MAT[L](c, k, 1 - io(t), x, y, BIG, col, ink), () => { const [sx, sy] = slot(r, i); run(280, (c, t) => { const u = io(t); put(c, k, x + (sx - x) * u, y + (sy - y) * u, BIG + (.71 - BIG) * u); c.fillStyle = col; c.fill(shape(k).P); }, end); });
  }
  /* 掷出 20：二十道光，一面一道 */
  function nova(x, y, col) { if (DICE.still()) return; const L = look(); run(900, (c, t) => { const e = ez(t); c.strokeStyle = c.fillStyle = col; c.globalAlpha = 1 - t * t; c.lineCap = L === 'paper' ? 'butt' : 'round'; for (let i = 0; i < 20; i++) { const a = i / 20 * TAU - Math.PI / 2, r0 = 70 + 250 * e * e, r1 = 70 + 330 * e, p = [Math.cos(a), Math.sin(a)]; if (L === 'stardust') { for (let j = 0; j < 5; j++) { const r = r0 + (r1 - r0) * j / 4; c.beginPath(); c.arc(x + p[0] * r, y + p[1] * r, 2.6 - j * .4, 0, TAU); c.fill(); } } else { c.lineWidth = L === 'paper' ? 7 : 3; if (L === 'cyber') { c.shadowColor = col; c.shadowBlur = 14; } c.beginPath(); c.moveTo(x + p[0] * r0, y + p[1] * r0); c.lineTo(x + p[0] * r1, y + p[1] * r1); c.stroke(); } } }); }

  /* slow 只给截图检查用：放慢几倍 */
  const API = {lose, gain, hit, nova, MAT, MID, shape, slow: 1};

  /* 接到规则上 */
  const _sa = statAdd; statAdd = function (k, d, why) { const v0 = ST()[k], q = _sa.apply(this, arguments); if (k === 'hp' && q < 0) lose(v0, v0 + q); else if (k === 'hp' && q > 0 && X() && !HEAL.on) gain('hp', v0, v0 + q); return q; };
    const _ow = JN.onwin; JN.onwin = () => { _ow && _ow(); const x = X(); if (!x || x.kind.id === 'story') return; if (row && row.classList.contains('last')) row.classList.remove('last'), gone(row, 200); if (x.st._missed) return SFX.cue('ok2'); SFX.cue('ok'); const v = ST().luck; setTimeout(() => X() === x && gain('luck', v, Math.min(5, v + 1)), DICE.still() ? 0 : 650); };
  return API;
})();

/* 阿蓬看着你做题。做题时它不在场；有了结果才来，对和错是两种来法：
   一次答对：从右边跑进来，站上「继续」，接住那颗星，跳两下。试过才对：走进来，站着点点头。
   答错：从底下探出半个身子，垂着头，过一会儿自己缩回去；同一道题再错，它留下来，点它就给提示；只剩一颗心，换一句话。
   收起来的阿蓬不会自己出来。
   每种题在 kinds/<id>/pet.js 里微调，不写就用这里的：
   BUDDY.set('match', {ok:[句], ok2:[句], bad:[句], wait:{ok:秒, bad:秒}, spot(x){return {right, bottom}}, onok(p, x, first), onbad(p, x, 第几次错)}) */
const BUDDY = (() => {
  const OK2 = ['这下对了。', '对，就是这个。'], ONE = '只剩一颗心了，慢慢来。'; let bt = 0, out = 0, n = 0, m = 0, m2 = 0, last = null;
  const X = () => JN.X && JN.X(), P = () => { const p = PET.p; return p && p.el.isConnected && !p.el.classList.contains('is-tuck') ? p : null; }, cl = document.getElementById('ph').classList;
  const K = {}, set = (id, o) => { K[id] = {...K[id], ...o}; }, cfg = x => K[x.kind.id] || K[x.kind.of] || {}, pick = (k, i) => { const a = cfg(X())[k] || (k === 'ok2' ? OK2 : PET.SAY[k]); return a[i % a.length]; };
  const gone = () => { clearTimeout(bt); clearTimeout(out); cl.remove('by-ok', 'by-bad', 'by-in', 'by-low'); const p = PET.p; if (p && p.el.isConnected) { p.el.classList.remove('is-low'); p.el.querySelector('.pt__bub').classList.remove('on'); p.act = null; } };
  const enter = (p, k) => { clearTimeout(bt); clearTimeout(out); cl.remove('by-ok', 'by-bad', 'by-in'); p.el.style.transition = 'none'; cl.add(k); void p.el.offsetWidth; p.el.style.transition = ''; void p.el.offsetWidth; cl.add('by-in'); };
  const hop = (p, up) => DICE.still() || p.el.querySelector('canvas').animate([{transform: 'none'}, {transform: 'scale(1.08,.9)', offset: .16}, {transform: `translateY(${-up}px) scale(.95,1.06)`, offset: .48}, {transform: 'scale(1.07,.92)', offset: .82}, {transform: 'none'}], {duration: 520, easing: 'ease-out'});
  function bad(v) {
    const p = P(), x = X(); if (!p || !x || v < 1) return; /* 一颗都不剩：摇球那一场里见 */ if (last !== x) { last = x; x._miss = 0; } x._miss++; const hint = x._miss > 1 && x.data.h && x.data.h.length && (x.st.hintLv || 0) < x.data.h.length;
    clearTimeout(bt); /* 连着错两下：只来一次，按后一下来，不然后一下的提示会被前一下挤掉 */
    bt = setTimeout(() => { if (X() !== x || x.ph !== 'play') return; const c = cfg(x), sp = c.spot && c.spot(x) || {}; ['right', 'bottom'].forEach(k => p.el.style.setProperty('--b' + k[0], sp[k] == null ? '' : sp[k] + 'px')); p.el.style.removeProperty('--by'); enter(p, 'by-bad'); p.a.set('sad', hint ? 7000 : 2800); const hold = hint ? 7000 : 2700; hint ? p.say(PET.SAY.hint, hold - 300, () => { x.root.querySelector('.jn-h').click(); p.a.set('sniff', 1500); clearTimeout(out); out = setTimeout(() => cl.remove('by-in'), 1300); }) : p.say(v === 1 ? ONE : pick('bad', n++), hold - 500); out = setTimeout(() => cl.remove('by-in'), hold); c.onbad && c.onbad(p, x, x._miss); }, DICE.still() ? 0 : (cfg(x).wait && cfg(x).wait.bad != null ? cfg(x).wait.bad : .52) * 1000);
  }
  function good(first) {
    const p = P(), x = X(); if (!p || !x) return; clearTimeout(bt); clearTimeout(out);
    /* 站在「继续」上面；回复长，上面没地方，就站到它右边 */
    const t = x.txt, l = t.lastElementChild, y = l ? Math.min(732, JN.u.rect(l).y + JN.u.rect(l).h) : 560; const by0 = clamp((740 - y) / 150, .5, .92), room = by0 > .7, low = !room, by = low ? .5 : by0; cl.toggle('by-low', low); p.el.style.setProperty('--by', by.toFixed(2)); enter(p, 'by-ok'); p.el.classList.toggle('is-low', low); /* 回复长：站到「继续」右边，按钮让开，话放在底下那条空里 */ const still = DICE.still();
    p.a.set('walk', 700); bt = setTimeout(() => { if (X() !== x) return; if (first) { p.a.set('cheer', 2600); (room || low) && p.say(pick('ok', m++), 2600); hop(p, room ? 34 : 10); bt = setTimeout(() => X() === x && hop(p, room ? 20 : 6), 620); } else { p.a.set('talk', 1700); (room || low) && p.say(pick('ok2', m2++), 2200); } cfg(x).onok && cfg(x).onok(p, x, first); }, still ? 0 : (cfg(x).wait && cfg(x).wait.ok != null ? cfg(x).wait.ok : .64) * 1000);
  }
  const _sa = statAdd; statAdd = function (k, d) { const v0 = ST()[k], q = _sa.apply(this, arguments); if (k === 'hp' && q < 0 && X()) { Promise.resolve().then(() => { if (PET.p) PET.p.wrong = S.wrong; }); bad(v0 + q); } return q; };
  const _w = JN.onwin; JN.onwin = () => { _w && _w(); const x = X(); if (x && x.kind.id !== 'story') good(!x.st._missed); };
  const _s = JN.onshut; JN.onshut = () => { gone(); _s && _s(); }; const _l = JN.leave; JN.leave = function () { gone(); return _l.apply(this, arguments); };
  return {bad, good, gone, set, hop};
})();

/* 一颗圆点的画法，四种材料。归零那场球用它的样子；故事本身不再拉句号，往下滑就一直往下讲。 */
const DOT = (() => {
  const TAU = Math.PI * 2, look = () => ph().dataset.look || 'stardust', seed = i => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5; return v - Math.floor(v); };
  const ink = () => getComputedStyle(SCR.querySelector('.rd')).getPropertyValue('--ink').trim() || '#fff';

  /* ---------- 长什么样：四种材料，加上这一路留下的记号 ---------- */
  const marks = () => { const q = S.stops.filter(s => s.n._jn && s.n._jn.k !== 'story'); return {bad: Math.min(9, S.wrong || 0), ok: q.length ? q.filter(s => s.done && !s._missed).length / q.length : 0}; };
  function face(r) { const m = marks(), L = look(), z = r * 2 + r * 1.3, c = h('canvas', {width: Math.ceil(z * 3), height: Math.ceil(z * 3)}), g = c.getContext('2d'), k = ink(); c.style.cssText = `width:${z}px;height:${z}px`; c._z = z; g.scale(3, 3); g.translate(z / 2, z / 2); g.fillStyle = g.strokeStyle = k;
    if (L === 'stardust') { const n = Math.round(60 + r * r * .5); for (let i = 0; i < n; i++) { const a = seed(i) * TAU, d = Math.pow(seed(i + 500), .62) * r; g.globalAlpha = .45 + .55 * seed(i + 900); g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, (.5 + seed(i + 70) * .9) * (r > 15 ? 1.35 : 1), 0, TAU); g.fill(); } g.globalAlpha = .28; g.beginPath(); g.arc(0, 0, r * .92, 0, TAU); g.fill(); }
    else if (L === 'survival') { g.lineWidth = Math.max(1.1, r * .11); g.lineCap = 'round'; for (let i = 0; i < 5; i++) { g.globalAlpha = .9; g.beginPath(); for (let j = 0; j <= 40; j++) { const a = j / 40 * TAU * 1.08 + i, d = r * (.97 - i * .2) + (seed(i * 41 + j) - .5) * r * .16; j ? g.lineTo(Math.cos(a) * d, Math.sin(a) * d) : g.moveTo(Math.cos(a) * d, Math.sin(a) * d); } g.stroke(); } }
    else if (L === 'cyber') { g.shadowColor = k; g.shadowBlur = r * 1.1; g.lineWidth = Math.max(2, r * .2); g.beginPath(); g.arc(0, 0, r * .82, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, r * .34, 0, TAU); g.fill(); g.shadowBlur = 0; }
    else { g.beginPath(); for (let j = 0; j <= 60; j++) { const a = j / 60 * TAU, d = r * (.95 + .05 * Math.sin(a * 3 + 1) + .03 * Math.sin(a * 7)); j ? g.lineTo(Math.cos(a) * d, Math.sin(a) * d) : g.moveTo(Math.cos(a) * d, Math.sin(a) * d); } g.fill(); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < m.bad; i++) { const a = i * 2.4 - .7; g.beginPath(); g.arc(Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02, r * .3, 0, TAU); g.fill(); } g.globalCompositeOperation = 'source-over';
    if (m.ok) { g.lineWidth = Math.max(1.2, r * .075); g.lineCap = L === 'paper' ? 'butt' : 'round'; if (L === 'stardust') g.setLineDash([.1, r * .16]); g.beginPath(); g.arc(0, 0, r * 1.4, -TAU / 4, -TAU / 4 + TAU * m.ok); g.stroke(); }
    return c; }
  return {face};
})();

/* 归零：心没了，或者走不动了。字先退下去，页面还是那一页；句号掉下来变成球，摇手机，把空着的心（或闪电）撞满，回来接着走。
   没有时间、没有输。球停在地上会滚到阿蓬那儿，它一脚踢回去，所以摇不动的人也过得去。
   RUNS[路线].ball = {hp: 没心了撞回几颗, sta: 没体力了撞回几格, hits: 每一格撞几下}
   手机里用的是加速度；这一页拿不到传感器，按住屏幕来回晃是同一件事。 */
const HEAL = (() => {
  const DEF = {hp: 2, sta: 3, hits: 3}, COL = {hp: '#ff453a', sta: '#ffb800'}, X0 = 16, Y0 = 172, R = 15, G = 620, TAU = Math.PI * 2;
  const POS = [[], [[190, 350]], [[112, 310], [272, 455]], [[94, 290], [292, 350], [128, 505]], [[90, 280], [292, 292], [104, 480], [282, 500]], [[82, 270], [306, 280], [194, 385], [84, 515], [300, 520]]], NOTE = [523, 587, 659, 784, 880, 1046, 1175, 1318, 1568];
  const SAY = {hp: ['没心了。摇一摇，撞回来！', '活过来了！'], sta: ['走不动了。摇一摇，撞回来！', '有劲了，走！'], hand: '按住屏幕，来回晃！'};
  const cfg = () => ({...DEF, ...((S && RUNS[S.g.id] || {}).ball || {})}), still = () => DICE.still(), look = () => ph().dataset.look || 'stardust', seed = i => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5; return v - Math.floor(v); }, ez = t => 1 - Math.pow(1 - t, 3);
  /* 末世黄、红、蓝的天顶偏亮，返回和上面那排心背后压一层暗。小程序 run-ball/engine/tone.js 是同一张表 */
  const HIGH = {survival: {yellow: .22, red: .34, blue: .46}};
  let cur = null, sensor = 0;

  /* 一格怎么被填满，四种材料四种填法：一粒粒落进去；一张纸从底下推上来；一道道划满；一截截亮起来 */
  const FILL = {
    stardust(c, t, S0, s, col, ink) { S0.line.forEach((q, i) => { if (i % 2) return; c.globalAlpha = .82 + .18 * Math.sin(t.t * 2 + i); c.fillStyle = ink; c.beginPath(); c.arc(q[0] * s, q[1] * s, 1.15, 0, TAU); c.fill(); }); const a = t.sorted || (t.sorted = S0.fill.slice().sort((a, b) => b.y - a.y)), n = Math.round(a.length * t.u); c.fillStyle = col; for (let i = 0; i < n; i++) { const q = a[i], k = t.k * 26, x = q.x * s + Math.cos(q.a) * k * seed(i), y = q.y * s + Math.sin(q.a) * k * seed(i + 7); c.globalAlpha = .7 + .3 * Math.sin(q.w + t.t * 5); c.beginPath(); c.arc(x, y, q.r * 1.25, 0, TAU); c.fill(); } },
    paper(c, t, S0, s, col, ink, k) { c.save(); c.scale(s, s); c.translate(-12, -t.mid); c.save(); c.clip(S0.P); const y = 22 - 19.5 * t.u; const edge = d => { c.beginPath(); c.moveTo(0, 26); for (let i = 0; i <= 16; i++) c.lineTo(i * 1.5, y + d + (seed(i + 3) - .5) * 1.3 + Math.sin(i + t.t * 3) * .25 * t.k); c.lineTo(24, 26); c.closePath(); c.fill(); }; if (t.u > .01) { c.fillStyle = '#fff8ea'; edge(-.75); c.fillStyle = col; edge(0); } c.restore(); c.restore(); c.globalAlpha = .9; c.strokeStyle = ink; c.lineWidth = 2.4; c.lineJoin = 'round'; c.beginPath(); S0.line.forEach((q, i) => { const x = q[0] * s + (seed(i) - .5) * 1.3, y = q[1] * s + (seed(i + 50) - .5) * 1.3; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); c.stroke(); },
    survival(c, t, S0, s, col, ink) { c.save(); c.scale(s, s); c.translate(-12, -t.mid); c.clip(S0.P); c.lineCap = 'round'; const N = 30; for (let i = 0; i < N * t.u; i++) { const y = 23 - i * .78, w = (seed(i * 3) - .5) * 1.6; c.globalAlpha = .62 + .38 * seed(i + 5); c.strokeStyle = col; c.lineWidth = .62 + .34 * seed(i); c.beginPath(); c.moveTo(1, y + 1.6 + w); c.lineTo(23, y - 2.4 + w * .4); c.stroke(); } c.restore(); c.lineJoin = c.lineCap = 'round'; if (!ph().classList.contains('light-sb')) { c.globalAlpha = .34; c.strokeStyle = '#080e18'; c.lineWidth = 7; c.beginPath(); S0.line.forEach((q, i) => { i ? c.lineTo(q[0] * s, q[1] * s) : c.moveTo(q[0] * s, q[1] * s); }); c.closePath(); c.stroke(); } c.strokeStyle = ink; for (let p = 0; p < 3; p++) { c.globalAlpha = 1 - p * .3; c.lineWidth = 2.2 - p * .5; c.beginPath(); S0.line.forEach((q, i) => { const x = q[0] * s + (seed(i * 2 + p * 91) - .5) * (3 + p * 2.4), y = q[1] * s + (seed(i * 2 + 1 + p * 91) - .5) * (3 + p * 2.4); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); c.stroke(); } },
    cyber(c, t, S0, s, col) { const L = S0.line, n = L.length - 1, path = (a, b) => { c.beginPath(); for (let i = a; i <= b; i++) { const q = L[((i % n) + n) % n]; i > a ? c.lineTo(q[0] * s, q[1] * s) : c.moveTo(q[0] * s, q[1] * s); } }; c.lineCap = c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = '#7c8494'; path(0, n); c.stroke(); if (t.u < .01) return; const m = Math.round(n * t.u / 2), on = t.k > .35 && (t.t * 22 | 0) % 3 === 0 ? .25 : 1; c.globalAlpha = on; c.shadowColor = col; c.shadowBlur = 24; c.strokeStyle = col; path(-m, m); c.stroke(); c.shadowBlur = 0; c.lineWidth = 2.2; c.strokeStyle = '#fff'; c.stroke(); if (t.u > .98) { c.globalAlpha = .16; c.fillStyle = col; path(0, n); c.fill(); } }
  };
  const TRAIL = {
    stardust(c, q, ink) { q.forEach((p, i) => { c.globalAlpha = i / q.length * .55; c.fillStyle = ink; c.beginPath(); c.arc(p[0] + (seed(i + p[2]) - .5) * 12, p[1] + (seed(i + 9 + p[2]) - .5) * 12, 1 + i / q.length, 0, TAU); c.fill(); }); },
    paper(c, q, ink) { q.forEach((p, i) => { if ((p[2] + 40) % 3) return; c.globalAlpha = i / q.length * .28; c.fillStyle = ink; c.beginPath(); c.arc(p[0], p[1], 2 + 5 * i / q.length, 0, TAU); c.fill(); }); },
    survival(c, q, ink) { c.strokeStyle = ink; c.lineCap = 'round'; for (let i = 1; i < q.length; i++) { c.globalAlpha = i / q.length * .5; c.lineWidth = .6 + 2 * i / q.length; c.beginPath(); c.moveTo(q[i - 1][0], q[i - 1][1] + (seed(p2(q, i)) - .5) * 5); c.lineTo(q[i][0], q[i][1]); c.stroke(); } },
    cyber(c, q, ink) { if (q.length < 2) return; c.lineCap = 'round'; c.shadowColor = ink; c.shadowBlur = 16; c.strokeStyle = ink; for (let i = 1; i < q.length; i++) { c.globalAlpha = i / q.length * .6; c.lineWidth = 1 + 5 * i / q.length; c.beginPath(); c.moveTo(q[i - 1][0], q[i - 1][1]); c.lineTo(q[i][0], q[i][1]); c.stroke(); } }
  }, p2 = (q, i) => q[i][2];

  function open(k, o = {}) {
    if (cur) return cur.p; const c0 = cfg(), max = ST()[STAT_META[k].max], n = clamp(o.n || c0[k], 1, 5), HITS = clamp(c0.hits, 1, 6);
    if (JN.fast || HEAL.auto) { HEAL.on = 1; statAdd(k, n, '撞回来的'); HEAL.on = 0; return Promise.resolve(); }
    /* 场地按 390 宽的样子铺：k 是一个单位等于多少像素。和小程序 run-ball/engine/layout.js 同一条 */
    const PW = ph().offsetWidth, PH = ph().offsetHeight, U = Math.min(PW / 390, PH / 720), w = PW / U, hh = PH / U, X1 = w - 16, Y1 = hh - 28, kp = o.keep;
    const me = cur = {k}, unback = BACK(() => fold()); HEAL.on = 1; stopReading && stopReading(); JN.a.hush();
    const cv = h('canvas', {class: 'bb__c', width: Math.round(PW * 2), height: Math.round(PH * 2), 'aria-hidden': 'true'}), g = cv.getContext('2d'), row = h('div', {class: 'bb__r'}), pet = DICE.actor(), bub = h('div', {class: 'pm__bub off', role: 'status'}), pw = h('div', {class: 'bb__p'}, bub, pet.cv), el = h('section', {class: 'bb', tabindex: '0', role: 'application', 'aria-label': (k === 'hp' ? '把心' : '把体力') + '撞满。摇手机，或者按方向键'}, cv, row, pw);
    const slots = Array.from({length: max}, (_, i) => { const e = h('i', {class: i < ST()[k] ? '' : 'off'}); e.innerHTML = STAT_IC[k]; row.append(e); return e; }); row.style.color = COL[k]; row.classList.toggle('many', max > 5);
    pw.style.width = 160 * U + 'px'; bub.style.bottom = 158 * U + 'px'; row.style.zoom = U; el.style.setProperty('--high', (HIGH[look()] || {})[ph().dataset.pal] || 0); ph().append(el); ph().classList.add('bb-on'); requestAnimationFrame(() => { el.classList.add('on'); el.focus({preventScroll: true}); });
    const say = t => { clearTimeout(me.bt); if (!t) return bub.classList.add('off'); bub.textContent = WRAP(t, WRAP.SAY); bub.classList.remove('off'); me.bt = setTimeout(() => bub.classList.add('off'), 1900 + t.length * 120); };
    const Sh = FEEL.shape(k), s = n < 3 ? 5.1 : n < 4 ? 4.4 : 3.6, ink = (getComputedStyle(SCR && SCR.querySelector('.rd') || ph()).getPropertyValue('--ink') || '#fff').trim(), L = FILL[look()] ? look() : 'stardust', face = DOT.face(R), T = POS[n].map((p, i) => ({x: p[0] + (w - 390) / 2, y: Y0 + (p[1] - Y0) * (Y1 - Y0) / 644, n: 0, u: 0, k: 0, t: i, mid: FEEL.MID[k], hit: 0, a: 0, born: 260 + i * 160, ...(kp && kp[i])}));
    const b = {x: o.x || 230, y: o.y || 190, vx: 60, vy: 0, sq: 0, sa: 0, r: 0}, tr = [], rings = [], P = {x: w - 88, y: hh - 92, r: 54, at: 0}; let last = performance.now(), t0 = last, id = 0, idle = 0, total = T.reduce((a, q) => a + q.n, 0), left = T.filter(q => q.n < HITS).length, hand = null, O = [0, 0], OT = [0, 0], moved = 0, over = 0, wall = 0, hd = 0, told = 0;
    pet.set('talk', 1700); setTimeout(() => cur === me && say(SAY[k][0]), 500); SFX.play('whoosh');

    const push = (x, y) => { b.vx += x; b.vy += y; const m = Math.hypot(b.vx, b.vy); if (m > 1650) { b.vx *= 1650 / m; b.vy *= 1650 / m; } };
    const boom = (x, y, v, nx, ny) => { b.sq = Math.min(.42, v / 2600); b.sa = Math.atan2(ny, nx); if (v > 260) rings.push({x, y, t: 0, v: v / 1650}); };
    function kick(now) { P.at = now; pet.set('poke', 700); SFX.play('hop', {v: .8}); vibrate(14); const a = T.filter(q => q.n < HITS), q = a[Math.floor(Math.random() * a.length)]; if (!q) return; const f = .46, tx = q.x + (Math.random() - .5) * 40; b.vx = (tx - b.x) / f; b.vy = (q.y + 26 - b.y) / f - .5 * G * f; boom(b.x, b.y, 700, b.vx, b.vy); if (!still()) pet.cv.animate([{transform: 'none'}, {transform: 'scale(1.08,.9)', offset: .2}, {transform: 'translateY(-16px) scale(.96,1.05)', offset: .5}, {transform: 'none'}], {duration: 380, easing: 'ease-out'}); }
    function score(q, v, now) {
      if (now - q.hit < 190 || v < 150) return; q.hit = now; q.n = Math.min(HITS, q.n + (!moved && now - P.at < 900 ? 2 : 1)); q.k = 1; total++; SFX.play('knock', {v: clamp(v / 900, .35, .9), pan: (q.x - 195) / 220}); SFX.bell(NOTE[Math.min(NOTE.length - 1, total - 1 + (9 - Math.min(9, n * HITS)))], 0, .1); vibrate(q.n < HITS ? 16 : [20, 30, 40]); if (!still()) [cv, pw].forEach(e => e.animate([0, 1, -.7, .35, 0].map(d => ({translate: d * 5 + 'px ' + d * 3 + 'px'})), {duration: 220, composite: 'add'}));
      if (q.n < HITS) return; left--; const i = slots.findIndex(e => e.classList.contains('off') && !e._go), e = slots[i]; if (e) e._go = 1; q.full = now + 260; q.slot = e; if (left) return; over = 1; }
    function land(q) { q.gone = 1; const e = q.slot; if (e) { e.classList.remove('off'); if (!still()) e.animate([{transform: 'scale(2)'}, {transform: 'scale(.85)', offset: .6}, {transform: 'none'}], {duration: 340, easing: 'ease-out'}); } statAdd(k, 1, '撞回来的'); SFX.cue('full', T.filter(x => x.gone).length); vibrate(16); if (!T.every(x => x.gone)) return; pet.set('cheer', 1800); say(SAY[k][1]); SFX.play('hop', {at: .1}); setTimeout(close, still() ? 700 : 1500); }
    function close() { if (me.dead) return; me.dead = 1; unback(); el.classList.remove('on'); ph().classList.remove('bb-on'); lean(0, 0); off(); setTimeout(() => { el.remove(); PET.actors.delete(pet); }, 420); setTimeout(() => { if (cur === me) cur = null; HEAL.on = 0; paintStats(); me.res(); }, 260); }

    /* 场景跟着手歪：球场、阿蓬、底图。时间、返回、胶囊、上面那排心不动。底图歪多少就放大多少，边不露出来 */
    function lean(x, y) { const on = x || y, t = on ? x.toFixed(1) + 'px ' + y.toFixed(1) + 'px' : ''; cv.style.translate = t; pw.style.translate = on ? Math.min(6, x).toFixed(1) + 'px ' + y.toFixed(1) + 'px' : ''; const W = SCR && SCR.querySelector('canvas.world'); if (W) { W.style.translate = t; W.style.scale = on ? (1 + 2 * Math.max(Math.abs(x) / PW, Math.abs(y) / PH)).toFixed(4) : ''; } }
    /* 没撞满就回故事：撞了几下都记着，下次碰到要走要答的，从这儿接着撞 */
    function fold() { HEAL.owe = {k, n, keep: T.map(q => ({n: q.n, u: q.n / HITS, gone: q.gone || (q.full ? 1 : 0)}))}; T.forEach(q => { if (q.full && !q.gone) land(q); }); if (ST()[k] > 0 && left < 1) HEAL.owe = null; close(); }
    function step(dt, now) {
      const live = now - t0 > 520, tl = typeof TILT !== 'undefined' && TILT.__fromDevice, ground = b.y > Y1 - R - 2; b.vx += (tl ? TILT.x * 900 : ground ? clamp(P.x - 30 - b.x, -1, 1) * 420 : 0) * dt; b.vy += G * (tl ? clamp(.55 + TILT.y * .6, -.6, 1) : 1) * dt; const fr = Math.exp(-dt * (ground ? .5 : .16)); b.vx *= fr; b.vy *= Math.exp(-dt * .16);
      const N = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / 9)); for (let i = 0; i < N; i++) { b.x += b.vx * dt / N; b.y += b.vy * dt / N; let v = 0, nx = 0, ny = 0; if (b.x < X0 + R) { b.x = X0 + R; v = -b.vx; b.vx = Math.abs(b.vx) * .76; nx = 1; } else if (b.x > X1 - R) { b.x = X1 - R; v = b.vx; b.vx = -Math.abs(b.vx) * .76; nx = -1; } if (b.y < Y0 + R) { b.y = Y0 + R; v = Math.max(v, -b.vy); b.vy = Math.abs(b.vy) * .76; ny = 1; } else if (b.y > Y1 - R) { b.y = Y1 - R; v = Math.max(v, b.vy); b.vy = Math.abs(b.vy) < 46 ? 0 : -Math.abs(b.vy) * .6; ny = -1; } if (v > 90) { if (now - wall > 60) { SFX.play('knock', {v: clamp(v / 1500, .06, .6), rate: .85, pan: (b.x - 195) / 220}); if (v > 420) vibrate(6); } wall = now; boom(b.x, b.y, v, nx, ny); }
        if (!live) continue;
        for (const q of T) { if (q.full) continue; const dx = b.x - q.x, dy = b.y - q.y, d = Math.hypot(dx, dy) || 1, r = s * 9 + R; if (d >= r) continue; const ux = dx / d, uy = dy / d, w = -(b.vx * ux + b.vy * uy); b.x = q.x + ux * r; b.y = q.y + uy * r; if (w <= 0) continue; b.vx += (1.86 * w) * ux; b.vy += (1.86 * w) * uy; boom(b.x - ux * R, b.y - uy * R, w, ux, uy); score(q, w, now); }
        const dx = b.x - P.x, dy = b.y - P.y, d = Math.hypot(dx, dy) || 1; if (d < P.r + R && !over && now - P.at > 420) { const ux = dx / d, uy = dy / d, w = -(b.vx * ux + b.vy * uy); b.x = P.x + ux * (P.r + R); b.y = P.y + uy * (P.r + R); if (w > 0) { b.vx += 1.5 * w * ux; b.vy += 1.5 * w * uy; } if (now - P.at > (moved ? 900 : 700)) { if (!P.w) P.w = now; if (w > 240 || now - P.w > 340) { P.w = 0; kick(now); } } } }
      b.r += b.vx * dt / R; b.sq *= Math.exp(-dt * 11); if (Math.hypot(b.vx, b.vy) < 30 && !over) { idle += dt; if (idle > 2.4) { idle = 0; kick(now); } } else idle = 0;
      if (!told && !moved && !sensor && now - t0 > 4600) { told = 1; say(SAY.hand); pet.set('talk', 1200); }
      T.forEach(q => { q.t += dt; q.u += (q.n / HITS - q.u) * (1 - Math.exp(-dt * 10)); q.k *= Math.exp(-dt * 5); if (q.full && now > q.full && !q.gone) { q.f = Math.min(1, (q.f || 0) + dt / .46); if (q.f >= 1) land(q); } });
      for (let i = 0; i < 2; i++) { OT[i] *= hand ? 1 : Math.exp(-dt * 14); O[i] += (OT[i] - O[i]) * (1 - Math.exp(-dt * 26)); } if (!still() && (hand || Math.abs(O[0]) + Math.abs(O[1]) > .2)) lean(O[0], O[1]); else if (cv.style.translate) lean(0, 0);
      tr.push([b.x, b.y, id++ % 997]); if (tr.length > 16) tr.shift(); rings.forEach(r => { r.t += dt / .36; }); while (rings[0] && rings[0].t >= 1) rings.shift();
    }
    function draw(now) {
      g.setTransform(2 * U, 0, 0, 2 * U, 0, 0); g.clearRect(0, 0, w, hh);
      T.forEach((q, i) => { if (q.gone) return; const e = ez(clamp((now - t0 - q.born) / 420, 0, 1)); if (e <= 0) return; g.save(); let x = q.x, y = q.y, z = s; if (q.f) { const u = q.f * q.f * (3 - 2 * q.f), r = q.slot ? JN.u.rect(q.slot) : {x: 195, y: 150, w: 17, h: 17}; x += ((r.x + r.w / 2 - O[0]) / U - x) * u; y += ((r.y + r.h / 2 - O[1]) / U - y) * u; z += (.71 - z) * u; } g.translate(x, y); const kk = 1 + q.k * .12; g.scale(kk * (.6 + .4 * e), kk * (.6 + .4 * e)); g.globalAlpha = e; if (q.f > .25) { g.scale(z, z); g.translate(-12, -q.mid); g.fillStyle = COL[k]; g.fill(Sh.P); } else FILL[L](g, q, Sh, z, COL[k], ink, k); g.restore(); });
      g.save(); TRAIL[L](g, tr, ink); g.restore(); rings.forEach(r => { g.save(); g.globalAlpha = (1 - r.t) * .7 * Math.min(1, .4 + r.v); g.strokeStyle = ink; g.lineWidth = 2.4 * (1 - r.t); g.beginPath(); g.arc(r.x, r.y, 8 + (22 + 46 * r.v) * ez(r.t), 0, TAU); g.stroke(); g.restore(); });
      const v = Math.hypot(b.vx, b.vy), st = Math.min(.22, v / 6500), z = face._z; g.save(); g.translate(b.x, b.y); if (b.sq > .02) { g.rotate(b.sa); g.scale(1 - b.sq, 1 + b.sq * .7); g.rotate(-b.sa); } else if (st > .03) { const a = Math.atan2(b.vy, b.vx); g.rotate(a); g.scale(1 + st, 1 - st * .7); g.rotate(-a); } g.rotate(b.r); g.drawImage(face, -z / 2, -z / 2, z, z); g.restore();
    }
    function tick(now) { if (me.dead) return; const dt = clamp((now - last) / 1000, .001, .034); last = now; step(dt, now); draw(now); requestAnimationFrame(tick); }

    /* 摇：手往右猛地一带，球就往左跑。点一下是轻轻推它一把 */
    const at = e => { const r = ph().getBoundingClientRect(), q = r.width / PW * U; return [(e.clientX - r.left) / q - O[0] / U, (e.clientY - r.top) / q - O[1] / U, performance.now(), e.clientX / q, e.clientY / q]; };
    const ask = () => { try { const D = window.DeviceMotionEvent; if (D && D.requestPermission && !me.asked) { me.asked = 1; D.requestPermission().catch(() => {}); } } catch (_) {} };
    const dn = e => { e.preventDefault(); e.stopPropagation(); ask(); const p = at(e); hand = {s: p, p, v: [0, 0], far: 0}; try { el.setPointerCapture(e.pointerId); } catch (_) {} };
    const mv = e => { if (!hand) return; const p = at(e), dt = Math.max(.006, (p[2] - hand.p[2]) / 1000), vx = (p[3] - hand.p[3]) / dt, vy = (p[4] - hand.p[4]) / dt, a = Math.min(1, dt / .03), nx = hand.v[0] + (vx - hand.v[0]) * a, ny = hand.v[1] + (vy - hand.v[1]) * a; hand.far = Math.max(hand.far, Math.hypot(p[3] - hand.s[3], p[4] - hand.s[4])); push(-(nx - hand.v[0]) * .8, -(ny - hand.v[1]) * .8); hand.v = [nx, ny]; OT = [clamp((p[3] - hand.s[3]) * .34, -30, 30), clamp((p[4] - hand.s[4]) * .34, -30, 30)]; hand.p = p; if (hand.far > 14) { if (!moved) say(''); moved = 1; } const m = Math.hypot(nx, ny); if (m > 700 && performance.now() - hd > 190) { hd = performance.now(); SFX.play('tick', {v: .35}); } };
    const up = e => { if (!hand) return; if (hand.far < 9) { const p = hand.s, d = Math.hypot(p[0] - b.x, p[1] - b.y) || 1; push((p[0] - b.x) / d * 560, (p[1] - b.y) / d * 560 - 120); vibrate(8); moved = 1; } hand = null; };
    const mo = e => { const a = e.acceleration && e.acceleration.x != null ? e.acceleration : null; if (!a) return; const m = Math.hypot(a.x, a.y); if (m > 1.5) { sensor = 1; const w = (e.interval || 16) / 1000; push(-a.x * w * 210, a.y * w * 210); } if (m > 9) moved = 1; };
    const key = e => { const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1.3], ArrowDown: [0, 1]}[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); push(d[0] * 680, d[1] * 680); moved = 1; } };
    el.addEventListener('pointerdown', dn); el.addEventListener('pointermove', mv); ['pointerup', 'pointercancel'].forEach(q => el.addEventListener(q, up)); el.addEventListener('keydown', key); el.addEventListener('click', e => e.stopPropagation()); addEventListener('devicemotion', mo); const off = () => removeEventListener('devicemotion', mo);
    Object.assign(me, {el, b, T, push, tick, step, kill() { me.dead = 1; unback(); lean(0, 0); off(); el.remove(); PET.actors.delete(pet); ph().classList.remove('bb-on'); cur = null; HEAL.on = 0; me.res(); }, p: new Promise(r => { me.res = r; })}); requestAnimationFrame(tick); return me.p;
  }

  /* 什么时候来：心归零，等碎完那一下；体力归零，等这一站做完、东西收好，回到故事里再来 */
  let dt = 0; function due(k) { clearTimeout(dt); const g = S, t0 = performance.now(), f = () => { if (S !== g || !S || ST()[k] > 0 || cur) return; const busy = k === 'hp' ? 0 : JN.X() || !SCR || !SCR.querySelector('.rd') || DICE.cur || document.querySelector('.rwd,.popw'); if (busy && performance.now() - t0 < 60000) { dt = setTimeout(f, 300); return; } open(k); }; dt = setTimeout(f, HEAL.auto || JN.fast ? 0 : k === 'hp' ? (JN.X() && !still() ? 1900 : 500) : 1700); }
  const _hz = hpZero; hpZero = function () { if (!S || S.g.xmas) return _hz(); if (ST().hp > 0) return; due('hp'); };
  /* 上次没撞满：要走下一站、要翻下一章，先接着撞满 */
  const first = go => { const w = HEAL.owe, g = S; if (!w || !g || ST()[w.k] > 0) { HEAL.owe = null; return go(); } HEAL.owe = null; open(w.k, w).then(() => { if (S === g && ST()[w.k] > 0) go(); else if (S) S._sheetOpen = false; }); };
  const _play = playStop; playStop = function (s, cb) { first(() => _play(s, cb)); }; const _next = leaveChapter; leaveChapter = function () { first(_next); };
  const HEAL = {open, due, owe: null, DEF, cfg, on: 0, auto: 0, get cur() { return cur; }, stop() { clearTimeout(dt); HEAL.owe = null; cur && cur.kill(); }};
  return HEAL;
})();

/* 每一种题都能直接打开玩。路线里有这种题就用路线自己的，没有就用这一份。
   「看答对 / 看答错」是一根看得见的手指，走的是玩家自己也会走的那条路，不是另放一段动画。 */
const QUIZ = (() => {
  const T = [['choice', '选择'], ['image', '选图'], ['spell', '选字'], ['order', '排序'], ['match', '连线'], ['sorting', '分类'], ['story', '剧情选择']], VAR = [['choice', '原来那版'], ['choice-dot', '句号']];
  const ch = n => 'assets/chapters/' + n + '.jpg', ex = i => JN.kinds.image.examples[i].data;
  /* 选图：五条路线各一道，用的是各自章节里的图 */
  const PIC = {'del440': 0, 'del464': 0, 'del488': 0,
    'del516': 0,
    'del745': 0};
  const base = k => k.replace(/-(block|dot)$/, '');
  /* 站到这道题前面，题马上开始 */
  function open(kind, look, gi, pal, mine) {
    BUDDY.gone(); HEAL.stop();
    const g = GAMES[gi], b = base(kind), own = S.stops.findIndex(s => s.n._jn && s.n._jn.k === kind), pic = b === 'image' && own < 0 && (PIC[g.id] || PIC['9914601'])(); let i = -1, d = pic;
    if (mine) { d = mine; i = own >= 0 ? own : 1; } else if (!d) { i = own >= 0 ? own : S.stops.findIndex(s => s.n._jn && base(s.n._jn.k) === b); d = i >= 0 ? S.stops[i].n._jn : (JN.kinds[b].examples[0] || {}).data; }
    if (i < 0) i = pic ? Math.min(pic.at || 2, S.stops.length - 1) : 1; JN.reset(look, pal || null, gi, i, {...d, k: kind}); S.run = {start: {n: 15, ok: true, v: {hp: 5, sta: 8, luck: 2}}}; Object.assign(ST(), {hp: 5, sta: 8, luck: 2}); S.opened = true; paintStats(); RUN.now = 1; JN.start(); RUN.now = 0;
  }

  /* ---------- 手指 ---------- */
  let run = 0; const sl = ms => new Promise(r => setTimeout(r, ms)), io = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const alive = id => id === run && JN.X();
  function finger() { let f = ph().querySelector('.qz-f'); if (!f) { f = h('i', {class: 'qz-f', 'aria-hidden': 'true'}); ph().append(f); } return f; }
  const ev = (el, t, p) => { const r = ph().getBoundingClientRect(), k = r.width / ph().offsetWidth; el.setPointerCapture = () => {}; el.releasePointerCapture = () => {}; el.dispatchEvent(new PointerEvent('pointer' + t, {pointerId: 91, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, button: 0, buttons: t === 'up' ? 0 : 1, clientX: r.left + p[0] * k, clientY: r.top + p[1] * k})); };
  /* 沿着一串点走，ms 是整段的时间 */
  async function drag(el, P, ms, id) { const f = finger(), at = p => { f.style.translate = p[0] + 'px ' + p[1] + 'px'; }, L = [0]; for (let i = 1; i < P.length; i++) L[i] = L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); at(P[0]); f.classList.add('on'); await sl(140); if (!alive(id)) return f.classList.remove('on'); f.classList.add('dn'); ev(el, 'down', P[0]); const t0 = performance.now(), n = L.length - 1; let p = P[0];
    for (;;) { await new Promise(r => requestAnimationFrame(r)); if (!alive(id)) break; const u = Math.min(1, (performance.now() - t0) / ms), s = io(u) * L[n]; let i = 1; while (i < n && L[i] < s) i++; const a = P[i - 1], b = P[i], k = L[i] > L[i - 1] ? (s - L[i - 1]) / (L[i] - L[i - 1]) : 1; p = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; at(p); ev(el, 'move', p); if (u >= 1) break; }
    await sl(60); ev(el, 'up', p); f.classList.remove('dn', 'on'); }
  const calm = async (id, f, ms = 6000) => { const t = performance.now(); while (alive(id) && !f() && performance.now() - t < ms) await sl(60); return alive(id); };

  const DO = {
    async choice(ok, id) { const Q = JN.test.choice, G = Q.G(); if (!await calm(id, () => !G.busy && !G.intro)) return; const i = G.it.findIndex(q => !!q.o[1] === ok && q.fail < 1), n = G.n, q = G.it, cv = G.x.live.querySelector('canvas'); if (i < 0) return;
      const len = (a, b) => { let d = 36; for (let j = a; j < b; j++) d += q[j].H; return d; }; if (i > 0) { const y = q[0].y0 + 14; await drag(cv, [[230, y], [230, y + len(0, i)]], 420 + 220 * i, id); } if (!alive(id)) return; if (i < n - 1) { const y = q[n - 1].y0 + q[n - 1].H - 14; await drag(cv, [[160, y], [160, y - len(i + 1, n)]], 420 + 220 * (n - 1 - i), id); } if (alive(id) && !G.busy && !G.dead) Q.auto(i); },
    async image(ok, id) { const K = JN.kinds.image._; if (!await calm(id, () => K.G() && K.G().ph === 'play', 9000)) return; const G = K.G(), a = G.x.data.a, i = ok ? a : (a + 1) % G.n; await drag(G.cv.isConnected ? G.cv : G.x.live.querySelector('canvas'), K.path(G, i, 60).map(p => [p[0], p[1]]), 1300, id); },
    async spell(ok, id) { const Q = JN.test.spell, G = Q.G(), cv = G.x.live.querySelector('canvas'); await sl(300); if (!alive(id)) return; const need = G.vs.map(v => G.x.data.text[v.i]), bad = G.bl.find(b => !b.v && !need.includes(b.t)); G.vs.forEach((v, i) => { v.ch && Q.take(i); }); for (let i = 0; i < need.length; i++) { Q.put(!ok && i === need.length - 1 && bad ? bad.t : need[i], i); await sl(260); if (!alive(id)) return; }
      const r = JN.u.rect(cv), k = r.w / cv.width, P = []; G.vs.forEach(v => { const x0 = r.x + v.x * k, y0 = r.y + v.y * k, w = G.cw * k, e = G.ch * k, n = 6; for (let j = 0; j <= n; j++) P.push([x0 + w * (j % 2 ? .97 : .03), y0 + e * (.04 + .92 * j / n)]); }); await drag(cv, P, 1100 * G.vs.length, id); if (!alive(id) || G.won) return; await sl(500); if (alive(id) && !G.said && !G.won) for (let i = 0; i < need.length; i++) Q.scrub(i); },
    async order(ok, id) { if (!await calm(id, () => JN._od.G() && JN._od.G().ph === 'play')) return; const G = JN._od.G(); if (ok) for (let k = 0; k < G.n; k++) { const s = G.s.find(s => s.i === k); if (s.slot === k) continue; const y = G.top + G.h * (s.slot + .5); await drag(G.can, [[250, y], [258, y - G.h * (s.slot - k)]], 460, id); if (!alive(id)) return; await sl(240); }
      else if (G.s.every(s => s.slot === s.i)) { const y = G.top + G.h * .5; await drag(G.can, [[250, y], [258, y + G.h]], 460, id); await sl(240); } if (!alive(id)) return; await sl(260); const t = G.tool; await drag(G.can, [[t.x, t.y - 8], [t.x, G.end + 30]], 1500, id); },
    async match(ok, id) { const Q = JN.test.match, G = Q.G(), cv = G.x.live.querySelector('canvas'); await sl(500); const px = (x, y) => [(x + G.ox - 195) * G.sc + 195, y * G.sc + G.top + G.oy];
      const mv = async (s, k) => { const y0 = (s.slot + .5) * G.H, y1 = (k + .5) * G.H, x = 300; await drag(cv, s.slot === k ? [px(x + s.x, y1), px(x + s.x - 40, y1)] : [px(x + s.x, y0), px(x + s.x, y1)], 560, id); await sl(260); if (alive(id) && !G.fin && !s.on && !s.done) Q.go(G.S.indexOf(s), k); };
      if (!ok) { const k = G.R.findIndex(r => !r.ok), s = G.S.find(s => !s.done && s.i !== k); return s && mv(s, k); } for (let k = 0; k < G.N; k++) { if (!alive(id)) return; if (G.R[k].ok) continue; const s = G.S.find(s => s.i === k); if (!await calm(id, () => !G.R[k].t || G.R[k].off, 3000)) return; await mv(s, k); if (!await calm(id, () => G.R[k].ok && G.R[k].said, 3500)) return; } },
    async sorting(ok, id) { const Q = JN.test.sorting, G = Q.G(); await sl(500); if (!alive(id)) return; let V = Q.right(); if (!ok) V = Q.wrong(Math.max(G.lock, V.length - 1)); Q.draw(V, Math.max(1, G.lock)); for (let n = G.lock + 1; n <= V.length; n++) { if (!alive(id)) return; Q.draw(V, n); await sl(200); } const rd = G.round; for (let i = 0; i < 160 && alive(id) && G.ph === 'pull' && G.round === rd; i++) { Q.pull(8); await sl(16); } if (ok && await calm(id, () => G.round !== rd || JN.X().ph === 'read', 3500) && JN.X().ph === 'play') { await calm(id, () => G.ph === 'draw', 3000); return DO.sorting(ok, id); } },
    async story(ok, id) { const z = JN.story.z(); if (!await calm(id, () => z.st === 'go')) return; const r = z.m.o[0]; for (const l of r.lines) { if (!alive(id) || z.st !== 'go') return; await drag(z.pad, [[l.x + 4, l.y + r.lh / 2], [l.x + l.w + 6, l.y + r.lh / 2]], Math.max(500, l.w * 4.2), id); } }
  };
  async function play(ok) { const id = ++run, t = performance.now(); while (id === run && !JN.X() && performance.now() - t < 5000) await sl(40); const x = JN.X(); if (id !== run || !x) return; x._auto = 1; if (!await calm(id, () => JN.X().ph === 'play', 6000)) return; const b = base(x.kind.id); if (x.kind.id !== b) { await sl(250); return alive(id) && x.kind.demo(ok); } return DO[b](ok, id); }
  const stop = () => { run++; document.querySelectorAll('.qz-f').forEach(e => e.remove()); };
  /* 自己的手一碰，手指就让开 */
  document.addEventListener('pointerdown', e => { if (e.isTrusted && e.target.closest('#ph')) stop(); }, true);
  return {T, VAR, base, open, play, stop, DO, drag, calm, alive, sl};
})();

/* 选字：下半截是字块，手马上要去换字，所以答错时阿蓬不从底边探头，站到字块盘的上沿，在匾和字块之间那条空墙上。 */
BUDDY.set('spell', {
  ok: ['一笔都没差。', '接上了！', '这几个字我会念。'],
  ok2: ['这下顺眼了。', '早该是它。'],
  bad: ['好像差了一笔。', '看着有点别扭。', '我认字也不多。'],
  spot(x) { const t = x.root.querySelector('.sp-t'), b = [...t.children].map(e => JN.u.rect(e)), r = Math.max(...b.map(q => q.x + q.w)); return {right: Math.round(390 - r - 8), bottom: Math.round(844 - b[0].y - 1)}; }
});

/* 排序里的阿蓬。捋完的工具掉在右下角，等着被拿起来再捋一遍，所以答错时它从左下角探头，气泡朝右。
   几条排得太满、底下没剩多少地方时，只露一点头，不说话，免得挡住最后一条。 */
(() => {
  const G = () => JN._od.G(), low = g => 844 - (g.top + g.H + 7 * (g.n - 1)), /* 缝全开时，最后一条下面还剩多高 */ tight = g => low(g) < 70;
  BUDDY.set('order', {
    ok: ['一条缝都没有！', '顺了顺了！', '我早就看出来了。'],
    ok2: ['这回接上了。', '排着排着就顺了。'],
    bad: ['有谁站错队了。', '好像漏风了。', '别急，再捋捋。'],
    /* 答错：缝裂开、心碎完再出来。一次答对：先走过来站好，等星星落进那一排再欢呼 */
    wait: {bad: 1.75, get ok() { return JN.X().st._missed ? .8 : 1.8; }},
    spot() { const g = G(); if (!g) return {}; document.getElementById('ph').classList.toggle('od-tight', tight(g)); return {right: 272, bottom: tight(g) ? Math.min(0, 844 - (g.top + g.H + (g.sag || 0)) - (DICE.still() ? 58 : 46)) : 0}; },
    /* 工具被拿回去再捋，它就不垂头了，抬起来看着 */
    onbad(p, x, n) { const g = G(), old = x.root.querySelector('.od-tip'); old && old.remove();
      if (g && tight(g) && n > 1 && x.data.h && (x.st.hintLv || 0) < x.data.h.length) { const b = h('button', {class: 'od-tip', text: PET.SAY.hint, onclick: () => { b.remove(); x.root.querySelector('.jn-h').click(); }}); x.root.append(b); if (!DICE.still()) b.animate([{opacity: 0, transform: 'translateX(-10px) scale(.9)'}, {opacity: 1, transform: 'none'}], {duration: 260, easing: 'ease-out'}); setTimeout(() => b.remove(), 7000); }
      if (!g || !g.over || tight(g)) return; const t = setInterval(() => { if (G() !== g || x.ph !== 'play' || p.a.state !== 'sad') return clearInterval(t); if (!g.over) { clearInterval(t); p.a.set('idle', 1500); } }, 100); }
  });
})();

/* 连线里的阿蓬。一行一行对上时它不出来，只在没咬住和全部合上时出来。 */
(() => {
  const M = () => JN.test.match.G();
  BUDDY.set('match', {
    ok: ['一次就全认对了！', '我连缝都找不着了。', '我在边上使劲来着。'],
    ok2: ['这回咬紧了。', '我就说它们认识。'],
    bad: ['它俩好像不熟。', '没咬住，再来。', '我还以为要成了。'],
    wait: {ok: 1.5, bad: 1.7},
    /* 最下面一行字到屏幕底还剩多少：不够一颗头，就缩小了贴着底边 */
    spot() { const g = M(), n = g.S.find(s => s.slot === g.SN - 1).i + g.N, l = [g.F.l[n], g.SN === g.N ? g.F.l[g.N - 1] : []], y = ((g.SN - .5) * g.H + Math.max(l[0].length, l[1].length) * g.F.lh / 2) * g.sc + g.top + g.oy; PET.p.el.classList.toggle('mt-s', 844 - y < 46); return {right: 4, bottom: 0}; },
    /* 欢呼完，转过身去看一眼合好的那一整张 */
    onok(p, x, first) { if (!DICE.still()) setTimeout(() => JN.X() === x && x.ph === 'read' && p.a.set('walkq', 1300), first ? 2700 : 1800); }
  });

  /* 演示的手指：按住一条，拖到那一行，往左推到咬住。整张会为那行回复上下让，手指跟着它走 */
  const {drag, calm, alive, sl} = QUIZ;
  QUIZ.DO.match = async (ok, id) => {
    const G = M(), cv = G.x.live.querySelector('canvas'); if (!await calm(id, () => G.split && G.S.every(s => Math.abs(s.x - 17) < 4))) return; await sl(250);
    const push = async (s, k) => { const x = 300 + s.x, y0 = s.slot + .5, y1 = k + .5, P = []; [[x, y0], [x, y1], [x - 19, y1], [x - 34, y1]].forEach(([a, b], i) => Object.defineProperty(P, i, {get: () => [(a + G.ox - 195) * G.sc + 195, b * G.H * G.sc + G.top + G.oy]})); await drag(cv, P, 620 + 150 * Math.abs(k - s.slot), id); };
    const free = k => calm(id, () => !G.R[k].t, 4000);
    if (!ok) { const k = G.R.findIndex(r => !r.ok), s = G.S.find(s => !s.done && s.i !== k); if (s && await free(k)) await push(s, k); return; }
    for (let k = 0; k < G.N; k++) for (let n = 0; n < 3 && !G.R[k].ok; n++) { if (!await free(k)) return; await push(G.S.find(s => s.i === k), k); await calm(id, () => G.R[k].ok && G.R[k].said, 1500); if (!alive(id)) return; }
  };
})();

/* 分类里的阿蓬。这道题是「划一条线，再用手拉成两半」：有一句分错，两半就拽不开。
   它唯一多做的一件事：答错探出头来，也帮着拽两下，没拽动。 */
(() => {
  const g = () => JN.test.sorting.G();
  BUDDY.set('sorting', {
    ok: ['我就说能分开。', '一拉就开，痛快！', '哇，好利索。'],
    ok2: ['这回松手了。', '你看，拉开了吧。'],
    bad: ['我也拽不动……', '嘿哟！还粘着呢。', '咦，拉不开。'],
    wait: {ok: 1.5, bad: 1.75}, /* 对：星星落回去再欢呼。错：线退完、心碎完再探头 */
    /* 题下面有空就多探一点，没空就只露个头，不碰最后一句 */
    spot() { return {right: 4, bottom: Math.round(clamp(794 - g().L.bot, 0, 40))}; },
    onbad(p) { if (DICE.still() || ST().hp < 2 || p.el.querySelector('.is-act')) return; const v = [0, 9, 1, 11, -3, 0]; p.el.querySelector('canvas').animate(v.map(x => ({transform: `translateX(${x}px) rotate(${x * .5}deg)`})), {duration: 900, delay: 420, easing: 'ease-in-out'}); }
  });

  /* 看答对 / 看答错：手指从线头划到底，再按住往外拉。线画到一半也接得上：先退回去，再往下走 */
  QUIZ.DO.sorting = async (ok, id) => {
    const Q = JN.test.sorting, {drag, calm, alive, sl} = QUIZ; await sl(400);
    for (let turn = 0; turn < 12; turn++) {
      if (!await calm(id, () => g() && (g().ph === 'draw' || g().ph === 'pull') && JN.X().ph === 'play')) return;
      const G = g(), R = G.L.rows, n = R.length, cv = G.x.live.querySelector('.so-c'), V = ok ? Q.right() : Q.wrong(Math.max(G.lock, n - 1)), miss = S.wrong, rd = G.round;
      if (G.ph === 'draw' || (G.k <= .01 && R.some((r, i) => r.side !== V[i]))) {
        const y = G.lock ? R[G.lock - 1].y1 + 9 : G.L.top + G.L.hh, P = [[G.tip[0], Math.min(G.tip[1], G.L.bot)]]; if (P[0][1] > y + 8) P.push([G.tip[0], y]);
        for (let i = G.lock; i < n; i++) { const r = R[i], half = r.w / 2, m = Math.min(62, 154 - half), x = r.cx + V[i] * clamp(half - m + 25, 56, 155); P.push([x, r.y0 - 9], [x, r.y1 + 6]); }
        P.push([P[P.length - 1][0], R[n - 1].y1 + 22]); await drag(cv, P, 500 + 380 * (n - G.lock), id); if (!alive(id)) return; await sl(260);
        for (let i = G.lock; i < n && G.full; i++) if (R[i].side !== V[i]) { const c = [R[i].cx + R[i].off, (R[i].y0 + R[i].y1) / 2]; await drag(cv, [c, c], 60, id); if (!alive(id)) return; await sl(200); }
      }
      if (!alive(id) || G.ph !== 'pull') continue;
      const far = 32 * (n + 1 - G.k) + 40, y0 = G.L.top + 40; await drag(cv, [[212, y0], [372, y0 + Math.sqrt(Math.max(0, far * far - 25600))]], 1300, id);
      if (!await calm(id, () => S.wrong > miss || g().round !== rd || JN.X().ph === 'read', 3500) || JN.X().ph === 'read' || (!ok && S.wrong > miss)) return;
    }
  };
})();

/* 剧情选择里的阿蓬：没有对错，它就不欢呼、不说话。
   最后一句写完、字都显出来以后，它慢慢走进来，低头闻闻刚写的字，坐在旁边陪你看完。没地方站就不来。 */
(() => {
  const SLOW = 1150, TALL = 112, WIDE = 114, cl = document.getElementById('ph').classList, X = () => JN.X && JN.X(); let t1 = 0, t2 = 0;
  /* 写好的那张最后停在哪：读终点，不量半路，慢手机上它可能还在滑 */
  const end = x => { const v = x.out.style.transform.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number), a = x.o.at; return {x: a.x + v[0], y: a.y + v[1], m: v[2]}; };
  /* 结局页常常排满了字。每一行字、「继续」的上沿都能当地面，找右边头顶最空的一块；要读的字（结局、写过的句子）都算挡着（写过的四周多留 6，末世的石膏片比字大一圈），没写的那几句已经退掉了，不算 */
  function floor(x) {
    const P = document.getElementById('ph').getBoundingClientRect(), k = 390 / P.width, r = document.createRange(), L = []; [...x.txt.children].forEach(e => { r.selectNodeContents(e); for (const q of r.getClientRects()) if (q.width > 1) L.push([(q.left - P.left) * k, (q.right - P.left) * k, (q.top - P.top) * k, (q.bottom - P.top) * k]); });
    const z = JN.story.z(), o = x.out && end(x), m = o ? o.m : 1; if (o && z) z.runs.forEach(q => q.s >= q.L && q.lines.forEach(l => L.push([o.x + l.x * m - 6, o.x + (l.x + l.w) * m + 6, o.y + (l.y - z.top) * m - 6, o.y + (l.y + q.lh - z.top) * m + 6])));
    const G = [748, ...L.filter(l => l[1] > 300).map(l => l[2] + 3)]; let best = null;
    G.forEach(y => { for (let by = .86; by >= .5; by -= .04) if (y - TALL * by > 100 && !L.some(l => l[1] > 368 - WIDE * by && l[3] > y - TALL * by && l[2] < y - 4)) { if (!best || by > best.by + .01) best = {y, by}; break; } });
    return best;
  }
  function come(x) {
    const p = PET.p; if (X() !== x || x.ph !== 'read' || !p || !p.el.isConnected || p.el.classList.contains('is-tuck')) return;
    const f = floor(x); if (!f) return; const e = p.el, still = DICE.still();
    e.style.setProperty('--by', f.by.toFixed(2)); e.style.setProperty('--sb', 844 - f.y + 'px'); cl.remove('by-in'); e.style.transition = 'none'; cl.add('by-ok'); void e.offsetWidth; e.style.transition = ''; void e.offsetWidth; cl.add('by-in');
    if (still) return p.a.set('idle'); p.a.set('walk', SLOW + 80); t2 = setTimeout(() => X() === x && p.a.set('sniff', 1600), SLOW);
  }
  const w = JN.onwin; JN.onwin = () => { w && w(); const x = X(); if (!x || x.kind.id !== 'story') return; clearTimeout(t1); clearTimeout(t2); t1 = setTimeout(come, DICE.still() ? 0 : 1050 + 280 * Math.max(0, x.txt.children.length - 1), x); };
  /* 演示的手指：一句一句写到结局，不回头 */
  QUIZ.DO.story = async (ok, id) => {
    const seen = new Set(); while (QUIZ.alive(id) && JN.X().ph === 'play') {
      const z = JN.story.z(); if (!await QUIZ.calm(id, () => z.st === 'go' || JN.X().ph !== 'play') || z.st !== 'go') return;
      const r = z.m.o.find(o => !seen.has(o.to)) || z.m.o[0], m = z.m; seen.add(r.to);
      for (const l of r.lines) { if (!QUIZ.alive(id) || z.st !== 'go' || z.m !== m) break; await QUIZ.drag(z.pad, [[l.x + 4, l.y + r.lh / 2], [l.x + l.w + 6, l.y + r.lh / 2]], Math.max(500, l.w * 4.2), id); }
      if (!await QUIZ.calm(id, () => z.m !== m || JN.X().ph !== 'play')) return;
    }
  };
})();

/* 选择题里的阿蓬。三副样子（原来那版、街区、句号）共用：
   答错的那一项会退场，所以它说的是「少了一个」；心碎完了它才探头，低着身子，不碰最后一项、街角的起点和最底下那个圆。
   一次答对：等「继续」在脚下站稳，它也像句子一样被压扁一下，再弹起来。没有对错、怎么选都行的题，这几句也说得通。 */
BUDDY.set('choice', {
  ok: ['我也想选它！', '嘿，跟我想的一样。', '就是它，我刚要说。'],
  ok2: ['这回选稳了。', '绕了一圈，找着了。'],
  bad: ['它装得真像。', '我差点也信了。', '少一个，更好挑了。'],
  wait: {ok: 1.3, bad: 1.8},
  spot: x => ({right: x.kind.id === 'choice-dot' ? -22 : 4, bottom: -6}),
  onok(p, x, first) { const up = p.el.style.getPropertyValue('--by') > .7 ? 26 : 8; /* 回复长、站得小，就少跳一点 */ if (first && !DICE.still()) p.el.querySelector('canvas').animate([{transform: 'none'}, {transform: 'scale(1.2,.6)', offset: .2, easing: 'linear'}, {transform: 'scale(1.2,.6)', offset: .42, easing: 'ease-out'}, {transform: `translateY(${-up}px) scale(.94,1.08)`, offset: .7, easing: 'ease-in'}, {transform: 'none'}], {duration: 620}); }
});
/* 演示的手指：公用那根按整句的高度走，选项一多就多压掉一句，把对的压成错的。一句压扁以后还剩 11，只走让出来的那一截。 */
QUIZ.DO.choice = async (ok, id) => {
  const Q = JN.test.choice, G = Q.G(); if (!await QUIZ.calm(id, () => !G.busy && !G.intro)) return;
  const q = G.it, n = G.n, i = q.findIndex(o => !!o.o[1] === ok && o.fail < 1), cv = G.x.live.querySelector('canvas'), len = (a, b) => q.slice(a, b).reduce((s, o) => s + o.H - 11, 5); if (i < 0) return;
  if (i > 0) { const y = q[0].y0 + 14; await QUIZ.drag(cv, [[230, y], [230, y + len(0, i)]], 420 + 220 * i, id); } if (!QUIZ.alive(id)) return;
  if (i < n - 1) { const y = q[n - 1].y0 + q[n - 1].H - 14; await QUIZ.drag(cv, [[160, y], [160, y - len(i + 1, n)]], 420 + 220 * (n - 1 - i), id); }
  if (QUIZ.alive(id) && !G.busy && !G.dead) Q.auto(i);
};

/* 选图里的阿蓬。
   答错：等那一圈自己坏完再来，只在图底下那条空里露头，图底下空得多就多露一点，不压图。
   一次答对：你画了一圈，它也原地转一圈，方向跟你画的一样。 */
(() => {
  const K = () => JN.kinds.image._.G(), TURN = ['walkf', 'walk', 'walks', 'walkq', 'walkb', 'walkq', 'walks', 'walk', 'walkf'], STEP = 105;
  /* 转身的图没到齐就不转 */
  const ready = () => TURN.every(k => { const i = PET.sheet(k); return i.complete && i.naturalWidth; });
  const spin = (p, x) => {
    if (JN.X() !== x || !ph().classList.contains('by-ok') || !ready()) return;
    const Q = K().Q, cw = Q.reduce((s, a, i) => { const b = Q[(i + 1) % Q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) > 0, n = TURN.length;
    /* 只有半圈的图，另外半圈左右翻过来；在背对着的那一格翻，正脸不翻 */
    p.el.querySelector('canvas').animate(cw ? [{scale: '1 1'}, {scale: '-1 1'}] : [{scale: '-1 1'}, {scale: '1 1'}], {delay: STEP, duration: (n - 2) * STEP, easing: 'steps(2, jump-none)'});
    TURN.forEach((k, i) => setTimeout(() => JN.X() === x && p.a.set(k, i < n - 1 ? 400 : STEP), i * STEP));
  };
  BUDDY.set('image', {
    ok: ['你眼睛真尖。', '我也是看的这张！', '圈得真圆。'],
    ok2: ['嗯，就是它。', '我就说再看看嘛。'],
    bad: ['我也看花眼了。', '凑近点，再瞧瞧。', '我刚也盯着它看。'],
    wait: {bad: 1.7},
    /* 图底下空多少就露多少，--bb 是比最少那一截多露的 */
    spot() { const G = K(), low = G && G.R ? Math.max(...G.R.map(r => r.y + r.h)) : 806; return {right: 8, bottom: clamp((806 - low) / .72, 0, 50)}; },
    /* 一直垂着头到缩回去为止，半路站直了角会顶到图。
       它还垂着头，这边已经圈对了：马上缩回去，别在答对的时候难过 */
    onbad(p) { p.a.set('sad', p.act ? 7700 : 3400); const c = ph().classList, see = () => { if (!c.contains('by-bad') || !c.contains('by-in')) return; const G = K(); if (G && G.ph === 'win') return c.remove('by-in'); setTimeout(see, 60); }; see(); },
    onok(p, x, first) { if (first && !DICE.still()) { ready(); setTimeout(spin, 1250, p, x); } }
  });
})();

/* 进游戏、出游戏：骨架。【finale 组长】别人不改这个文件，缺什么找组长。约定写在 FIN.md。
   一屏一个文件，自己登记：FIN.scene('map', {build(root, trip, ctx) → {frame(t, dur)}})
   frame 是 t 的纯函数：给它任何一个时间，画出来的都一样；往回拨也一样。这样能截图、能快进，小程序和 App 也能照搬。 */
const FIN = (() => {
  const scenes = {}, scene = (k, o) => { scenes[k] = o; }, now = () => FIN.clk == null ? performance.now() : FIN.clk, frame1 = f => FIN.clk == null ? requestAnimationFrame(f) : (FIN._f = f), rm = () => DICE.still();
  const W = () => ph().offsetWidth, H = () => ph().offsetHeight;
  const E = {lin: u => u, in2: u => u * u, in3: u => u * u * u, out2: u => 1 - (1 - u) * (1 - u), out3: u => 1 - Math.pow(1 - u, 3), io: u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2, back: u => 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2), spring: (u, z = 7, w = 13) => u <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.exp(-z * u) * Math.cos(w * u)};
  /* 一段：t 从 a 到 b 走成 0～1，再过一条曲线 */
  const seg = (t, a, b, e) => (e || E.lin)(clamp((t - a) / Math.max(1e-6, b - a), 0, 1));
  const mix = (a, b, u) => a + (b - a) * u, hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const put = (el, o) => { el.style.transform = `translate3d(${(o.x || 0).toFixed(2)}px,${(o.y || 0).toFixed(2)}px,${(o.z || 0).toFixed(2)}px) rotateZ(${(o.rz || 0).toFixed(3)}deg) rotateX(${(o.rx || 0).toFixed(3)}deg) rotateY(${(o.ry || 0).toFixed(3)}deg) scale(${(o.s == null ? 1 : o.s).toFixed(4)})`; if (o.o != null) el.style.opacity = o.o.toFixed(3); };

  /* ---------- 这一趟：只有数据，各屏只读它，不读 S ---------- */
  let fake = null; const p2 = n => String(n).padStart(2, '0');
  function trip() { DSKIN.vars();
    const g = S.g, f = S.run || {}, st = ST(), R = RUN.R(), end = S.ending || g.chapters.find(c => c.end) || null, d = new Date(), t1 = Date.now(), mins = Math.max(1, Math.round((t1 - S.t0) / 60000));
    const lines = end ? end.blocks.filter(b => b.k === 'text').map(b => b.text).join('\n').split('\n').map(x => x.trim()).filter(Boolean) : [], die = (r, need) => r && {v: r === f.start ? r.n : r.total, need, ok: !!r.ok, lucky: !!r.lucky};
    const T = {id: String(g.id), name: g.name, city: g.city || '', look: S.fam, pal: S.pal, cover: FIN.cover || g.cover, date: `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())}`, mins, km: g.km || 0, seed: hash(g.id),
      stops: S.stops.map(s => ({i: s.i, name: s.n.name, geo: s.n.geo || null, pic: stampPic(s), at: s.at || '', done: !!s.done})),
      end: end ? {name: end.name.replace(/^结局\s*·\s*/, ''), ok: !f.end || !!f.end.ok, last: lines[lines.length - 1] || ''} : null,
      said: ECHO.lastSaid(), side: ECHO.sideSaid(), dice: [die(f.start, R.need), die(f.mid, R.mid), die(f.end, R.end)].filter(Boolean),
      items: st.items.map(i => ({id: i.id, n: (ITEMS[i.id] || {}).n || ''})), clues: (S.clues || []).map(c => ({t: c.t})), photos: (S.photos || []).map(p => p.src), pet: 'peng', stampOf: i => { return FIN_STAMP(S.stops[i % S.stops.length], T); }};
    /* 坐标 → 米。没有坐标的站，排成一条慢慢拐的线，不编地形 */
    const geo = T.stops.every(s => s.geo), k = Math.cos((geo ? T.stops[0].geo[0] : 0) * Math.PI / 180); T.stops.forEach((s, i) => { s.x = geo ? s.geo[1] * k * 111320 : Math.sin(i * 1.25 + T.seed % 7) * 120; s.y = geo ? -s.geo[0] * 110540 : -i * 110; });
    if (fake) { const q = fake; if (q.stops) { const a = T.stops; T.stops = Array.from({length: q.stops}, (_, i) => { const b = a[i % a.length], u = i / Math.max(1, q.stops - 1) * (a.length - 1), j = Math.min(a.length - 2, Math.floor(u)), v = u - j; return {...b, i, x: q.stops > a.length ? mix(a[j].x, a[j + 1].x, v) + (i % 2 ? 26 : -26) : a[Math.round(u)].x, y: q.stops > a.length ? mix(a[j].y, a[j + 1].y, v) : a[Math.round(u)].y}; }); } ['dice', 'items', 'clues', 'photos', 'said', 'side', 'name', 'city', 'end', 'pet'].forEach(n => { if (n in q) T[n] = q[n]; }); }
    return T;
  }

  /* ---------- 各屏之间怎么接：位置都在这里，谁也不自己量别人的 ---------- */
  const hand = () => { const w = W(), hh = H(), k = Math.min(1, w / 390, hh / 800), tw = Math.min(300, 300 * w / 390, (hh - 148 - 100) / 1.5), th = tw * 1.5, tt = Math.max(hh / 2 - th * .478, 148), bt = hh < 700 ? 142 : 156, bb = hh - 30 - 54 - 16; return {
    title: {x: w / 2, y: bt - 30, size: hh < 700 ? 30 : 38},                // 护照和清点的标题：永远在这一个位置（中心点）
    k,                                                                   // 小屏整体缩多少
    ticket: {x: (w - tw) / 2, y: Math.min(tt, hh - th - 100), w: tw, h: th, r: 28 * tw / 300},   // 票夹正中那张票
    start: {x: w / 2 - 119.5, y: hh - 30 - 54, w: 239, h: 54},              // 「开始游戏」，也是每一屏底下那个按钮的位置
    stack: {x: w / 2, y: hh * .43, w: 92 * k, h: 112 * k},                  // 地图收尾：邮票都飞到这儿叠成一摞（中心点）
    card: {x: w / 2, y: hh * .43, w: 280 * k, h: 392 * k},                  // 纪念卡停稳的位置（中心点）
    book: {x: w / 2, y: (bt + bb) / 2, w: w - 24, h: (bb - bt) / 2}};   // 合上的护照（中心点）；翻开是上下两页，书脊在中心线
  };

  /* 地图收尾那一摞：第 i 张（共 n 张）歪多少。map 结尾和 keep 开头都用它，才接得上；最上面一张是最后一站，几乎不歪 */
  const pile = (i, n) => i === n - 1 ? {x: 0, y: 0, rz: -1.5} : {x: ((i * 53) % 11 - 5) * 1.1, y: ((i * 29) % 9 - 4) * 1.1, rz: ((i * 37) % 23 - 11) * 1.25};

  /* ---------- 顺序和时长。wait：停在这一段末尾等玩家按 ---------- */
  const plan = T => { const n = T.stops.length; return rm() ? [['map', 1500], ['keep', 1500], ['pass', 600, '盖章'], ['press', 500], ['tally', 900, '回到票夹'], ['home', 500]] : [['map', n < 5 ? 2800 : 3400], ['keep', 2500], ['pass', 2000, '盖章'], ['press', 1200], ['tally', 2000, '回到票夹'], ['home', 1800]]; };
  let run = null;
  const kill = () => { if (run) { run.dead = 1; run.el.remove(); run = null; } };
  /* 出游戏。o.from：从哪一段看起 */
  async function out(o = {}) {
    kill(); await STPIC.check(); const T = trip(), el = h('div', {class: 'fin-l', 'data-look': T.look, 'data-pal': T.pal, role: 'group', 'aria-label': '这一趟'}), P = plan(T).map(([k, ms, wait]) => ({k, ms, wait})); let at = 0; P.forEach(p => { p.a = at; at += p.ms; }); const me = run = {el, T, P, t: 0, end: at, rate: 1, hold: null, done: {}}; ph().insertBefore(el, $('.sb', ph()));
    const bt = h('button', {class: 'fin-b', type: 'button'}), hd = hand(), ctx = {hand: hd, W: W(), H: H(), rm: rm(), press: () => go(), vib: p => vibrate(p)}; Object.assign(bt.style, {left: hd.start.x + 'px', top: hd.start.y + 'px'});
    const go = () => { if (!me.hold) return; const k = me.hold; me.hold = null; me.done[k.k] = 1; me.rate = 1; vibrate(12); bt.classList.remove('on'); }; bt.onclick = e => { e.stopPropagation(); go(); };
    /* 点一下就跳到这一段的末尾；等着按的时候，点别处不算 */
    el.addEventListener('click', () => { if (me.hold || !me.draw) return; const c = P.find(p => me.t >= p.a && me.t < p.a + p.ms); if (c) me.t = c.a + c.ms - .4; });
    for (const p of P) { const s = scenes[p.k]; if (!s) continue; const r = h('div', {class: 'fin-s fin-' + p.k}); r.style.visibility = 'hidden'; el.append(r); p.r = r; try { p.s = await s.build(r, T, ctx, me) || {frame() {}}; } catch (e) { console.error('fin ' + p.k, e); p.s = {frame() {}}; } if (me.dead) return; }
    el.append(bt); el.classList.add('on');
    /* 画 t 这一刻：前一段画完停在末尾，由下一段决定什么时候把它盖住（s.keep = 下一段开始后还留多久） */
    me.draw = t => { me.t = t; let top = null; P.forEach((p, i) => { if (!p.s) return; const q = t - p.a, keep = p.s.keep || 0, on = q >= 0 && (q < p.ms + keep || i === P.length - 1); p.r.style.visibility = on ? '' : 'hidden'; if (on) { top = p; p.s.frame(clamp(q, 0, p.ms), p.ms, Math.max(0, q - p.ms)); } }); const bright = !!(top && top.k === 'map' && (PAL_LIGHT[T.look] || {})[T.pal]) && !top.s.dark; ph().classList.toggle('light-sb', bright); const w = P.find(p => p.wait && Math.abs(t - p.a - p.ms) < .5 && !me.done[p.k]); if (w) { bt.textContent = w.wait; bt.classList.add('on'); } else bt.classList.remove('on'); };
    if (o.still) { me.draw(o.t || 0); return me; }
    me.t = o.from ? (P.find(p => p.k === o.from) || P[0]).a : 0; let l = now();
    await new Promise(res => { me.fin = res; const f = () => { if (me.dead) return res(); const n = now(), dt = Math.min(50, n - l); l = n; if (!me.hold) { const w = P.find(p => p.wait && !me.done[p.k] && p.a + p.ms >= me.t - .5), nx = Math.min(me.end, me.t + dt * me.rate); if (w && nx >= w.a + w.ms) { me.t = w.a + w.ms; me.hold = w; me.rate = 1; } else me.t = nx; } else me.idle = (me.idle || 0) + dt; me.draw(me.t); P.forEach(p => { if (p.s && p.s.live && p.r.style.visibility !== 'hidden') p.s.live(n, me.hold === p); }); if (me.t >= me.end) return res(); requestAnimationFrame(f); }; requestAnimationFrame(f); });
    if (me.dead) return; await WALLET.show({done: true, trip: T}); if (me.dead) return; /* 票夹画好了再撤，不闪黑 */ el.remove(); if (run === me) run = null;
  }

  /* ---------- 进游戏：票夹 → 票变成这个主题的开场。ready：底下那一屏好了没有 ---------- */
  async function enter(w, open) {
    kill(); const T = trip(), el = h('div', {class: 'fin-l on', 'data-look': T.look, 'data-pal': T.pal}), hd = hand(), me = run = {el, T, t: 0}; ph().insertBefore(el, $('.sb', ph()));
    const dr = DREAM.get(T.look), tc = dr && DREAM.hands(el), c = {hand: hd, W: W(), H: H(), rm: rm(), touch: tc, vib: p => vibrate(p)}, m = dr && !rm() ? dr.build(el, T, c, w) : MORPH.build(el, T, c, w), D = rm() ? 400 : (dr || MORPH).ms || 2000, HOLD = rm() ? 1 : (dr || MORPH).hold || .55, LAND = dr && !rm() ? dr.land || .8 : 1;
    let ready = 0, rate = 1, opened = 0, l = now(), u = 0; me.m = m && m.then ? await m : m; if (me.dead) return; Promise.resolve(FIN.slow ? sleep(FIN.slow) : 0).then(() => { ready = 1; }); if (tc) tc.tap = () => { rate = 5; };
    /* 途中按返回：倒着放回票夹，0.6 秒；底下已经换成第一屏就不归这里管 */
    let rev = 0; me.back = () => { if (opened || rev) return !!rev; return rev = 1, true; };
    me.draw = v => { w.around(seg(v, 0, .3, E.out2)); me.m.frame(v, now()); ph().classList.toggle('light-sb', v > .6 && !!(PAL_LIGHT[T.look] || {})[T.pal]); };
    /* LAND 这一刻整屏必须盖满：底下换成游戏第一屏，之后这一层可以透开，露出来的就是真的那一屏 */
    const land = () => { if (opened) return; opened = now(); open(); w.kill && w.kill(); };
    const end = await new Promise(res => { const f = () => { if (me.dead) return res(); const n = now(), dt = Math.min(50, n - l); l = n; tc && tc.tick(n); let nx = rev ? u - dt * Math.max(.0002, me.u0 / 600) : u + dt / D * rate; if (rev && nx <= 0) return res('back'); if (!rev) me.u0 = nx; if (!ready && nx > HOLD) { nx = HOLD; me.m.wait && me.m.wait(n); } if (dr && nx >= LAND) { land(); if (n - opened < 500) nx = Math.min(nx, LAND); } u = Math.min(1, nx); me.draw(u); if (u >= 1) return res(); frame1(f); }; frame1(f); });
    tc && tc.off(); if (me.dead) return; if (end === 'back') { el.remove(); run = null; w.kill && w.kill(); return WALLET.show(); } if (opened) { el.remove(); if (run === me) run = null; return; }
    land(); await sleep(rm() ? 30 : 120); el.animate([{opacity: 1}, {opacity: 0}], {duration: rm() ? 160 : 480, easing: 'ease-out', fill: 'forwards'}); await sleep(rm() ? 170 : 490); el.remove(); if (run === me) run = null;
  }

  /* ---------- 看稿和截图用 ---------- */
  /* 换屏幕大小：FIN.size(320, 568) */
  const size = (w, hh) => { const p = ph(), b = p.parentElement; p.style.width = w + 'px'; p.style.height = hh + 'px'; b.style.width = `calc(${w}px * var(--fit,1))`; b.style.height = `calc(${hh}px * var(--fit,1))`; };
  /* 阿蓬：把某个动作第 t 毫秒那一帧画到 cv（480×508）上。换宠物只换图 */
  const CL = {idle: [32, 12, 1], walk: [16, 20], cheer: [14, 15], sad: [16, 10, 1], talk: [24, 15], walkf: [16, 20], walkr: [16, 20], walks: [16, 20], walkb: [16, 20], walkq: [16, 20], sniff: [24, 15], poke: [20, 18], sleep: [16, 8, 1]}, IM = {}, sheet = k => IM[k] || (IM[k] = Object.assign(new Image(), {src: 'pet/' + k + '.webp'})), pet = (cv, k, t) => { const im = sheet(k); if (!im.complete || !im.naturalWidth) return; const [n, fps, pp] = CL[k]; let f = Math.floor(t / 1000 * fps); if (pp) { const L = 2 * n - 2; f %= L; if (f >= n) f = L - f; } else f %= n; if (cv._f === k + f) return; cv._f = k + f; const x = cv.getContext('2d'); x.clearRect(0, 0, 480, 508); x.drawImage(im, f % 8 * 480, (f >> 3) * 508, 480, 508, 0, 0, 480, 508); };
  const petReady = ks => Promise.all(ks.map(k => { const i = sheet(k); return i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }); }));
  const _st = startGame; startGame = function () { kill(); return _st.apply(this, arguments); };
  return {pile, scene, scenes, E, seg, mix, hash, put, trip, hand, plan, out, enter, kill, size, pet, petReady, slow: 0, fake: o => { fake = o; }, get run() { return run; }};
})();

/* 每一站的小票都用那一站自己的图；没有图就是整字版（站名排满一张）。
   STPIC.of(st) → 图的地址或 ''。顺序：玩家拍的 → 站点图（字段 imgUrl，跟小程序 utils/station-image.js 同一套认法）→ 这一章只有它一站时用章首图。
   路线封面不用：会让好几站一模一样。
   FIN_STAMP(st, T) → 元素，交给 T.stampOf */
const STPIC = (() => {
  const list = v => { if (Array.isArray(v)) return v.flatMap(q => typeof q === 'string' ? cut(q) : []); if (typeof v !== 'string') return []; const t = v.trim(); if (t[0] === '[') { try { return list(JSON.parse(t)); } catch (e) { return cut(t.replace(/[[\]"']/g, '')); } } return cut(t); };
  const cut = t => t.split(/[,;]/).map(s => s.trim()).filter(s => s && s !== 'null' && s !== 'undefined' && !/^media-asset:/i.test(s)), dead = new Set(), first = (...a) => { for (const v of a) for (const s of list(v)) if (!dead.has(s)) return s; return ''; };
  const of = st => { const p = (S.photos || []).find(q => q.name === st.n.name), one = S.stops.filter(q => q.ci === st.ci).length === 1, ch = S.route[st.ci] || {}, mine = p && p.src && !dead.has(p.src) ? p.src : ''; return mine || first(st.n.img, st.n.imgUrl) || (one ? first(ch.img, ch.imgArr, ch.cover) : ''); };
  /* 进地图之前先试一遍：打不开的图当没有 */
  const check = () => Promise.all(S.stops.map(async st => { for (let i = 0; i < 4; i++) { const u = of(st); if (!u) return; const ok = await new Promise(r => { const m = new Image(), t = setTimeout(() => r(false), 2500), z = v => { clearTimeout(t); r(v); }; m.onload = () => z(true); m.onerror = () => z(false); m.src = u; }); if (ok) return; dead.add(u); } }));
  /* 整字版：w×h 里挑一个让字最大的排法。纸本竖排，从右往左；别的横排 */
  const made = new Map(), TINT = {paper: ['#7d2a1e', '#22405c', '#3d5236', '#8a5a1c', '#4b2f4e'], stardust: ['#141a3c', '#1d1640', '#0e2a40'], survival: ['#39443a', '#4a4334', '#2f3d47'], cyber: ['#12161c', '#0f2a2e', '#25182e']};
  function word(st, look, w = 60, hh = 70, round) { const cs = getComputedStyle(ph()), acc = cs.getPropertyValue('--acc').trim() || '#fff', key = [look, S.pal, st.n.name, st.i, w, hh].join('|'); if (made.has(key)) return made.get(key);
    const q = 5, c = h('canvas', {width: w * q, height: hh * q}), x = c.getContext('2d'), t = [...st.n.name.replace(/[\s·，。、！？「」《》（）()]/g, '')].slice(0, 12), n = t.length, set = TINT[look] || TINT.paper, paper = look === 'paper', ink = paper ? '#f4ead2' : look === 'survival' ? '#e9e4d3' : look === 'cyber' ? acc : '#eef1ff'; x.scale(q, q); x.fillStyle = set[st.i % set.length]; x.fillRect(0, 0, w, hh);
    const g = x.createRadialGradient(w * .3, hh * .2, 0, w * .5, hh * .5, Math.max(w, hh) * .8); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(0,0,0,.26)'); x.fillStyle = g; x.fillRect(0, 0, w, hh);
    const r = rng(FIN.hash(st.n.name)); for (let i = 0; i < 260; i++) { x.fillStyle = r() < .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.07)'; x.fillRect(r() * w, r() * hh, .4 + r() * 1.2, .35); }
    if (look === 'stardust') for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,255,255,${(.2 + r() * .6).toFixed(2)})`; x.beginPath(); x.arc(r() * w, r() * hh, .15 + r() * .4, 0, 7); x.fill(); }
    x.strokeStyle = ink; x.globalAlpha = .55; x.lineWidth = .7; if (!round) x.strokeRect(2.6, 2.6, w - 5.2, hh - 5.2); x.globalAlpha = 1;
    const p = round ? w * .17 : 6, W = w - p * 2, H = hh - p * 2; let b = null; for (let a = 1; a <= n; a++) { const o = Math.ceil(n / a), z = paper ? Math.min(W / a / 1.1, H / o / 1.06) : Math.min(W / o / 1.06, H / a / 1.14); if (!b || z > b.z) b = {a, o, z}; } b.z = Math.min(b.z, Math.min(W, H) * .62);
    x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${paper ? 700 : 800} ${b.z}px ${paper ? '"Songti SC","STSong",serif' : look === 'stardust' ? '"Songti SC",serif' : '"PingFang SC",sans-serif'}`;
    t.forEach((s, i) => { const a = Math.floor(i / b.o), o = i % b.o, m = a === b.a - 1 ? n - a * b.o : b.o; if (paper) x.fillText(s, w / 2 + ((b.a - 1) / 2 - a) * b.z * 1.1, hh / 2 + (o - (b.o - 1) / 2) * b.z * 1.06); else x.fillText(s, w / 2 + (o - (m - 1) / 2) * b.z * 1.06, hh / 2 + (a - (b.a - 1) / 2) * b.z * 1.14); });
    const u = c.toDataURL('image/jpeg', .9); made.set(key, u); return u; }
  return {of, check, word};
})();
function FIN_STAMP(st, T) {
  const lk = T.look, src = STPIC.of(st), img = (w, hh, round) => h('img', {class: 'fs-p', src: src || STPIC.word(st, lk, w, hh, round), alt: ''}), done = (el, what) => { el.classList.add('fs', 'fs-' + lk); if (!src) el.classList.add('fs-w'); if (what) el.setAttribute('aria-label', what + '：' + st.n.name); return el; };
  if (lk === 'survival') return done(h('div', {role: 'img'}, h('div', {class: 'fs-b'}, h('div', {class: 'fs-f'}, img(66, src ? 52 : 74)), src ? h('b', {text: st.n.name.slice(0, 12)}) : null)), '站牌');
  const el = stampEl(st, true);
  if (lk === 'paper') el.querySelector('.stamp__pic').replaceChildren(img(60, 64)); else if (lk === 'stardust') el.querySelector('.tok__pic').replaceChildren(img(60, 60, true)); else { el.querySelector('.tkt__c .tkt__band span').textContent = src ? st.n.name.slice(0, 12) : S.g.city; el.querySelector('.tkt__body').replaceWith(img(94, 49)); }
  return done(el);
}

/* 地图的底和线，四套主题各画各的。【F1b】现在是占位
   LAND.bake(T, view) → Promise<{base, lit}>：两张同样大的 canvas（view.W×view.H×view.dpr）。base 还没走过，lit 走过以后亮起来的样子；map.js 沿着路一点点把 lit 刷上去
   LAND.line(x, look, pts, n, t)：在 x 上把 pts 的前 n 个点画成走过的路，纯函数；LAND.dash(x, look, pts)：还没走的路 */
/* 每套主题一个文件：land-<主题>.js 里写 LAND.of.<主题> = {bake, line, dash}，三个函数的参数和下面一样；没有的用占位 */
const LAND = {of: {}, get(k) { return this.of[k] || this.none; }, bake(T, v) { return this.get(T.look).bake(T, v); }, line(x, look, ...a) { return this.get(look).line(x, look, ...a); }, dash(x, look, ...a) { return this.get(look).dash(x, look, ...a); },
  none: {async bake(T, v) { const m = c => { const e = h('canvas', {width: v.W * v.dpr, height: v.H * v.dpr}), x = e.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, e.width, e.height); return e; }; return {base: m('#8a7d63'), lit: m('#b3a37e')}; }, line(x, look, p, n) { x.strokeStyle = '#b0301f'; x.lineWidth = 4; x.beginPath(); p.slice(0, n).forEach((q, i) => i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y)); x.stroke(); }, dash() {}}};

/* 地图的底和线：纸本。【map】
   LAND.kit：做底用的公用工具，别的主题也能用（颜色 col、噪声 noise、路线的场 field、离岸多远 dist、等值线 iso、按格上色 wash、法线 nrm、空画布 sheet）
   除了 bake / line / dash，还可以多写两个，不写就用 map.js 里的通用样子：node(on, i) 一个站点的记号，36×36，像素 ×3 的 canvas；glow(x, pts, a, b) 收尾沿路扫过去的那道亮，a～b 是点的下标 */
{
  /* ---------- 公用工具 ---------- */
  const rgb = v => { const m = /^#?([0-9a-f]{6})$/i.exec(v.trim()); if (m) { const n = parseInt(m[1], 16); return [n >> 16, n >> 8 & 255, n & 255]; } return (v.match(/[\d.]+/g) || [128, 128, 128]).slice(0, 3).map(Number); };
  const mx = (a, b, u) => a.map((c, i) => c + (b[i] - c) * u), css = (c, a = 1) => `rgba(${c.map(q => Math.round(q)).join(',')},${a})`;
  /* 这套主题这个配色的颜色，都从 CSS 变量来 */
  const col = () => { const s = getComputedStyle(ph()), g = n => rgb(s.getPropertyValue(n) || '#888888'), bg = g('--bg'); return {bg, ink: g('--ink'), acc: g('--acc'), acc2: g('--acc2'), card: g('--card'), mute: g('--mute'), lt: (bg[0] * .3 + bg[1] * .59 + bg[2] * .11) > 110}; };
  /* 平滑噪声 0～1；fbm 叠四层 */
  const noise = seed => { const p = new Float32Array(4096), r = rng(seed); for (let i = 0; i < 4096; i++) p[i] = r(); const n2 = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (i, j) => p[((X + i & 63) << 6) + (Y + j & 63)]; return (q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b; }; return {n2, fbm: (x, y) => n2(x, y) * .5 + n2(x * 2.03 + 17, y * 2.03 + 5) * .27 + n2(x * 4.1 + 3, y * 4.1 + 41) * .15 + n2(x * 8.3 + 29, y * 8.3 + 11) * .08}; };
  /* 路线自己的场：正在路上是 1，离得越远越小。网格一格 g 像素 */
  const field = (v, g, sig) => { const w = Math.ceil(v.W / g) + 1, hh = Math.ceil(v.H / g) + 1, F = new Float32Array(w * hh), st = 6, q = v.pts.filter((_, i) => i % st === 0 || i === v.pts.length - 1), k = st * 2 / (sig * 2.5066), c = 1 / (2 * sig * sig), R = 9 / c; for (let j = 0, i = 0; j < hh; j++) for (let x = 0; x < w; x++, i++) { let s = 0; for (const p of q) { const dx = p.x - x * g, dy = p.y - j * g, d = dx * dx + dy * dy; if (d < R) s += Math.exp(-d * c); } F[i] = s * k; } return {F, w, h: hh, g}; };
  /* 到「里面」有多远（像素），里面是 0 */
  const dist = (f, inside) => { const {w, h: hh, g} = f, D = new Float32Array(w * hh), r2 = Math.SQRT2; for (let i = 0; i < D.length; i++) D[i] = inside(i) ? 0 : 1e6; const at = (i, j, n) => { if (D[j] + n < D[i]) D[i] = D[j] + n; }; for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x) at(i, i - 1, 1); if (y) { at(i, i - w, 1); if (x) at(i, i - w - 1, r2); if (x < w - 1) at(i, i - w + 1, r2); } } for (let y = hh - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (x < w - 1) at(i, i + 1, 1); if (y < hh - 1) { at(i, i + w, 1); if (x < w - 1) at(i, i + w + 1, r2); if (x) at(i, i + w - 1, r2); } } let A = D, B = new Float32Array(D.length); for (let n = 0; n < 3; n++) { for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const i = y * w + x, l = x ? i - 1 : i, r = x < w - 1 ? i + 1 : i, u = y ? i - w : i, d = y < hh - 1 ? i + w : i; B[i] = (A[i] * 2 + A[l] + A[r] + A[u] + A[d]) / 6; } [A, B] = [B, A]; } for (let i = 0; i < A.length; i++) A[i] *= g; return A; };
  /* 等值线：返回一小段一小段 [x1,y1,x2,y2,…] */
  const iso = (f, A, L) => { const {w, h: hh, g} = f, o = []; for (let y = 0; y < hh - 1; y++) for (let x = 0; x < w - 1; x++) { const i = y * w + x, a = A[i] - L, b = A[i + 1] - L, c = A[i + w + 1] - L, d = A[i + w] - L, p = []; if (a > 0 !== b > 0) p.push(x + a / (a - b), y); if (b > 0 !== c > 0) p.push(x + 1, y + b / (b - c)); if (c > 0 !== d > 0) p.push(x + d / (d - c), y + 1); if (d > 0 !== a > 0) p.push(x, y + a / (a - d)); if (p.length >= 4) o.push(p[0] * g, p[1] * g, p[2] * g, p[3] * g); if (p.length === 8) o.push(p[4] * g, p[5] * g, p[6] * g, p[7] * g); } return o; };
  const segs = (x, s, skip) => { x.beginPath(); for (let i = 0; i < s.length; i += 4) { if (skip && skip(s[i], s[i + 1])) continue; x.moveTo(s[i], s[i + 1]); x.lineTo(s[i + 2], s[i + 3]); } x.stroke(); };
  const sheet = v => { const e = h('canvas', {width: Math.round(v.W * v.dpr), height: Math.round(v.H * v.dpr)}), x = e.getContext('2d'); x.scale(v.dpr, v.dpr); x.lineCap = x.lineJoin = 'round'; return [e, x]; };
  /* 按格子算颜色 [r,g,b,a 0～1]，放大铺满 */
  const wash = (x, v, f, fn) => { const e = h('canvas', {width: f.w, height: f.h}), y = e.getContext('2d'), m = y.createImageData(f.w, f.h), d = m.data; for (let j = 0, i = 0; j < f.h; j++) for (let q = 0; q < f.w; q++, i++) { const c = fn(i, q * f.g, j * f.g); if (!c) continue; d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = c[3] * 255; } y.putImageData(m, 0, 0); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(e, -f.g / 2, -f.g / 2, f.w * f.g, f.h * f.g); };
  const nrm = (p, i) => { const a = p[Math.max(0, i - 2)], b = p[Math.min(p.length - 1, i + 2)], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
  const kit = LAND.kit = {rgb, mx, css, col, noise, field, dist, iso, segs, sheet, wash, nrm};

  /* ---------- 纸本：旧海图。水纹线、水彩、折痕，走过的路是朱墨笔 ---------- */
  let C = null; const paper = {
    async bake(T, v) { C = col();
      const N = noise(T.seed ^ 0x51a7), g = 2, f = field(v, g, 40), {w, F} = f, {W, H} = v, n = F.length, thr = .3, A = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = i % w * g, y = (i / w | 0) * g; const u = F[i] * (1 + (N.fbm(x / 38, y / 38) - .5) * 2.2); A[i] = Math.max(u, F[i] > .5 ? thr + (F[i] - .5) * .9 + .02 : 0); }
      const out = dist(f, i => A[i] > thr), inn = dist(f, i => A[i] <= thr), coast = iso(f, A, thr), rings = [3.6, 7.6, 12.2, 17.6, 24, 31.5, 40.5, 51.5].map(d => iso(f, out, d));
      const deep = C.lt ? C.ink : mx(C.ink, C.bg, .1), white = [255, 252, 242], sea = mx([74, 122, 120], C.ink, C.lt ? .1 : .15);
      const one = lit => {
        const [e, x] = sheet(v), r = rng(T.seed + 11), pa = lit ? mx(C.bg, C.lt ? white : C.ink, C.lt ? .34 : .07) : C.bg;
        x.fillStyle = css(pa); x.fillRect(0, 0, W, H);
        const land = lit ? mx(C.acc, [226, 158, 74], C.lt ? .62 : .35) : mx(C.acc2, C.bg, .25);
        wash(x, v, f, (i, X, Y) => {
          const m = N.fbm(X / 90 + 9, Y / 90 + 31), s = N.fbm(X / 22 + 50, Y / 22 + 7);
          if (A[i] > thr) { const d = inn[i]; return [...land, clamp((lit ? .2 : .07) + Math.exp(-d / 4.5) * (lit ? .34 : .2) + (m - .5) * .3 + (s - .5) * .16, .02, .8)]; }
          const d = out[i]; return [...sea, clamp((lit ? .5 : .3) * Math.exp(-d / 34) + (lit ? .15 : .1) + (m - .5) * .3 + (s - .5) * .1, .02, .7)];
        });
        /* 纸：云状的旧色、纤维、霉点 */
        const old = mx(C.bg, [70, 40, 12], C.lt ? .55 : .1); wash(x, v, f, (i, X, Y) => { const u = N.fbm(X / 130 + 70, Y / 130 + 3), ed = Math.pow(Math.max(Math.abs(X / W - .5), Math.abs(Y / H - .5)) * 2, 5); return [...old, clamp((u - .5) * .5 + ed * .26, 0, .42)]; });
        for (let i = 0; i < (C.lt ? 420 : 150); i++) { const X = r() * W, Y = r() * H, a = r() * 6.3, l = 4 + r() * 13; x.strokeStyle = r() < .5 ? css(deep, (.07 + r() * .07) * (C.lt ? 1 : .6)) : css(C.lt ? white : C.ink, (.1 + r() * .12) * (C.lt ? 1 : .45)); x.lineWidth = .4 + r() * .4; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + Math.cos(a) * l * .5 + r() * 4 - 2, Y + Math.sin(a) * l * .5 + r() * 4 - 2, X + Math.cos(a) * l, Y + Math.sin(a) * l); x.stroke(); }
        for (let i = 0; i < 26; i++) { const X = r() * W, Y = r() * H, q = 1 + r() * r() * 5, G = x.createRadialGradient(X, Y, 0, X, Y, q); G.addColorStop(0, css(old, .3)); G.addColorStop(.7, css(old, .2)); G.addColorStop(1, css(old, 0)); x.fillStyle = G; x.fillRect(X - q, Y - q, q * 2, q * 2); }
        /* 刻线：一圈圈水纹，越往外越淡越断 */
        rings.forEach((s, k) => { x.strokeStyle = css(deep, (C.lt ? .62 : .42) * Math.pow(.8, k) * (lit ? 1.15 : .85)); x.lineWidth = .85 - k * .05; segs(x, s, (X, Y) => N.n2(X / 13 + k * 9, Y / 13) > .92 - k * .065); });
        x.strokeStyle = css(deep, C.lt ? .85 : .7); x.lineWidth = 1.25; segs(x, coast); x.lineWidth = 2.1; segs(x, coast, (X, Y) => N.n2(X / 17 + 5, Y / 17 + 5) < .55);
        /* 岸里一排短短的排线，只在背光的那边（右下） */
        x.lineWidth = .7; x.strokeStyle = css(deep, C.lt ? .5 : .4); x.beginPath(); for (let i = 0; i < coast.length; i += 8) { const X = coast[i], Y = coast[i + 1], q = clamp(Math.round(Y / g), 1, f.h - 2) * w + clamp(Math.round(X / g), 1, w - 2), gx = A[q + 1] - A[q - 1], gy = A[q + w] - A[q - w], l = Math.hypot(gx, gy) || 1; if ((gx + gy) / l > -.35) continue; const k = 3 + N.n2(X / 7, Y / 7) * 5; x.moveTo(X, Y); x.lineTo(X + gx / l * k, Y + gy / l * k); } x.stroke();
        /* 折痕：折过四折的一张纸，折线上墨掉了一点 */
        const fold = (a, b, ver) => { const G = ver ? x.createLinearGradient(a - 15, 0, a + 15, 0) : x.createLinearGradient(0, a - 15, 0, a + 15), dk = css(C.lt ? mx(C.bg, [40, 22, 6], .8) : [0, 0, 0], C.lt ? .17 : .4), z = css(old, 0); G.addColorStop(0, z); G.addColorStop(.47, dk); G.addColorStop(.5, css(white, C.lt ? .5 : .16)); G.addColorStop(.54, css(white, C.lt ? .24 : .07)); G.addColorStop(1, css(white, 0)); x.fillStyle = G; ver ? x.fillRect(a - 15, 0, 30, H) : x.fillRect(0, a - 15, W, 30); x.fillStyle = css(mx(pa, white, C.lt ? .5 : .12), .75); for (let q = 0; q < (ver ? H : W); q += 1.5) { const k = N.n2(q / 9 + b, b); if (k > .52) { const z2 = (k - .52) * 4.4; ver ? x.fillRect(a - z2 / 2 + N.n2(q / 5, b + 9) - .5, q, z2, 1.7) : x.fillRect(q, a - z2 / 2 + N.n2(q / 5, b + 9) - .5, 1.7, z2); } } };
        fold(H * .27, 3, 0); fold(H * .53, 8, 0); fold(H * .79, 14, 0); fold(W * .5, 21, 1);
        return e;
      };
      return {base: one(false), lit: one(true)};
    },
    /* 朱墨笔：粗细跟着手走，站上顿一下，笔尖收细 */
    line(x, look, p, n) {
      n = Math.min(p.length, Math.floor(n)); if (n < 2) return; const L = [], R = [];
      for (let i = 0; i < n; i++) { const [a, b] = nrm(p, i), k = 2.35 + Math.sin(i * .043 + 1) * .55 + Math.sin(i * .117 + 2.2) * .35 + Math.sin(i * .61) * .12, tip = Math.min(1, .35 + (n - 1 - i) / 9) * Math.min(1, .5 + i / 6), q = k * tip, s = Math.sin(i * .29) * .25; L.push(p[i].x + a * (q + s), p[i].y + b * (q + s)); R.push(p[i].x - a * (q - s), p[i].y - b * (q - s)); }
      x.beginPath(); for (let i = 0; i < L.length; i += 2) i ? x.lineTo(L[i], L[i + 1]) : x.moveTo(L[i], L[i + 1]); for (let i = R.length - 2; i >= 0; i -= 2) x.lineTo(R[i], R[i + 1]); x.closePath(); x.fillStyle = css(C.acc, .93); x.fill(); x.lineJoin = 'round'; x.lineWidth = .8; x.strokeStyle = css(mx(C.acc, [30, 0, 0], .45), .55); x.stroke();
      /* 笔肚里飞白 */
      x.strokeStyle = css(mx(C.acc, C.lt ? [255, 236, 206] : [255, 255, 255], .55), .5); x.lineWidth = .7; x.beginPath(); for (let i = 3; i < n - 5; i++) { if (Math.sin(i * .071 + 4) < .45) continue; const [a, b] = nrm(p, i), s = .9 + Math.sin(i * .2) * .5; x.moveTo(p[i].x + a * s, p[i].y + b * s); x.lineTo(p[i + 1].x + a * s, p[i + 1].y + b * s); } x.stroke();
    },
    dash(x, look, p) { x.strokeStyle = css(C.ink, C.lt ? .62 : .5); x.lineCap = 'round'; for (let i = 4; i < p.length - 5; i += 6) { const k = Math.sin(i * 1.7); x.lineWidth = 1.35 + k * .3; x.beginPath(); x.moveTo(p[i].x + k * .3, p[i].y); x.lineTo(p[i + 2].x, p[i + 2].y + k * .3); x.stroke(); } },
    /* 站点：手画的墨圈；走到以后盖上一点朱砂 */
    node(on, i) { const e = h('canvas', {width: 108, height: 108}), x = e.getContext('2d'), r = rng(i * 71 + 5), blob = (R, j) => { x.beginPath(); const a0 = r() * 6; for (let k = 0; k <= 26; k++) { const a = k / 26 * Math.PI * 2, q = R * (1 + Math.sin(a * 2 + a0) * j + Math.sin(a * 5 + a0 * 2) * j * .5); k ? x.lineTo(18 + Math.cos(a) * q, 18 + Math.sin(a) * q) : x.moveTo(18 + Math.cos(a) * q, 18 + Math.sin(a) * q); } x.closePath(); }; x.scale(3, 3); x.lineJoin = 'round'; blob(6.4, .05); x.fillStyle = css(C.lt ? mx(C.bg, [255, 252, 242], .6) : C.card); x.fill(); x.strokeStyle = css(C.ink, .92); x.lineWidth = 1.7; x.stroke(); x.lineWidth = .8; blob(6.9, .07); x.stroke(); if (on) { blob(3.7, .09); x.fillStyle = css(C.acc); x.fill(); } return e; },
    glow(x, p, a, b) { const N = 10; x.lineCap = 'round'; for (let k = 0; k < N; k++) { const i = Math.max(0, Math.round(a + (b - a) * k / N)), j = Math.min(p.length - 1, Math.round(a + (b - a) * (k + 1) / N)); if (j <= i) continue; x.strokeStyle = css(mx(C.acc, [255, 214, 140], .4 + .5 * k / N), (k + 1) / N); x.lineWidth = 2 + 3.4 * k / N; x.beginPath(); x.moveTo(p[i].x, p[i].y); for (let q = i + 1; q <= j; q++) x.lineTo(p[q].x, p[q].y); x.stroke(); } }
  };

  LAND.of.paper = paper;
}

/* 地图的底和线：星尘。【land-a】一张印出来的星图：没走过的地方星很稀，离路线近的地方密成一条淡淡的星河，走过以后那一段亮起来。
   所有的星都在 bake 里一次画好，base 和 lit 用同一批星，只是亮度不同，所以刷过去像是原来那些星自己亮了 */
{
  const {mx, css, col, noise, field, sheet, wash} = LAND.kit;
  const lum = c => c[0] * .3 + c[1] * .59 + c[2] * .11, sat = (c, k) => { const l = lum(c); return c.map(q => clamp(l + (q - l) * k, 0, 255)); }, sm = (a, b, u) => { u = clamp((u - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  let C = null, ST = [], VX = null;
  /* 星座的折点：站点都是，中间隔 24～50 像素再放几颗小星，折点之间拉直线 */
  const verts = p => { if (VX && VX.p === p) return VX.v; const r = rng(p.length * 31 + 7), v = [], at = ST.map(s => s.at); let i = 0; at.forEach((a, k) => { v.push({i: a, big: 1}); const b = at[k + 1]; if (b == null) return; const n = Math.max(1, Math.round((b - a) * 2 / 37)); for (let j = 1; j < n; j++) v.push({i: Math.round(a + (b - a) * (j + (r() - .5) * .5) / n), r: .9 + r() * r() * 1.5}); }); VX = {p, v}; return v; };
  LAND.of.stardust = {
    async bake(T, v) {
      C = col(); ST = v.stops; VX = null; const {W, H} = v, N = noise(T.seed ^ 0x3c19), g = 2, f = field(v, 4, 40), lt = C.lt, sky = lt ? [255, 255, 255] : C.ink;
      const F = (x, y) => { x = clamp(x / 4, 0, f.w - 1.01); y = clamp(y / 4, 0, f.h - 1.01); const X = x | 0, Y = y | 0, u = x - X, w = y - Y, i = Y * f.w + X; return (f.F[i] * (1 - u) + f.F[i + 1] * u) * (1 - w) + (f.F[i + f.w] * (1 - u) + f.F[i + f.w + 1] * u) * w; };
      /* 星河：先把坐标揉皱再去问离路线多远，边就不是一条平行线；中间有几道挡光的暗尘 */
      const gw = Math.ceil(W / g) + 1, gh = Math.ceil(H / g) + 1, R = new Float32Array(gw * gh), K = new Float32Array(gw * gh), Q = new Float32Array(gw * gh), M = new Float32Array(gw * gh);
      for (let j = 0, i = 0; j < gh; j++) for (let q = 0; q < gw; q++, i++) { const x = q * g, y = j * g, a = N.fbm(x / 74, y / 74) - .5, b = N.fbm(x / 74 + 31, y / 74 + 12) - .5, X = x + a * 92, Y = y + b * 92, t = N.fbm(X / 34 + 7, Y / 34 + 3), e = 1 - Math.abs(2 * N.fbm(X / 58 + 40, Y / 58 + 22) - 1); R[i] = clamp(F(X, Y) * (.45 + t * 1.15), 0, 1.25); K[i] = sm(.83, .985, e) * sm(.15, .55, R[i]); Q[i] = t; M[i] = N.fbm(X / 150 + 60, Y / 150 + 9); }
      const G = {F: R, w: gw, h: gh, g}, at = (A, x, y) => A[clamp(Math.round(y / g), 0, gh - 1) * gw + clamp(Math.round(x / g), 0, gw - 1)], quiet = y => 1 - sm(H - 215, H - 150, y) * .85;
      const warm = sat(C.acc, lt ? 1 : 2.3), cool = sat(C.acc2, lt ? 2.6 : 2.7), core = mx(warm, [255, 255, 255], .45);
      /* 一批星：dust 是星河里的细沙，star 是看得出一颗一颗的 */
      const r = rng(T.seed + 91), S = []; const add = (n, pw, bg, size) => { for (let k = 0, c = 0; k < n * 14 && c < n; k++) { const x = r() * W, y = r() * H, d = at(R, x, y) * (1 - at(K, x, y) * .8); if (r() > bg + Math.pow(d, pw)) continue; c++; const m = r(); S.push({x, y, d, m, z: size(m), t: r()}); } };
      add(9000, 1.7, .012, m => .28 + m * .3); add(1100, 1.25, .07, m => .42 + m * m * .55); add(150, 1, .16, m => .8 + m * m * .7);
      const big = []; for (let k = 0; k < 900 && big.length < 24; k++) { const x = 12 + r() * (W - 24), y = 20 + r() * (H - 230), d = at(R, x, y); if (r() > .06 + d * .8) continue; if (big.some(b => Math.hypot(b.x - x, b.y - y) < 44) || ST.some(s => Math.hypot(s.x - x, s.y - y) < 24)) continue; const m = Math.pow(1 - big.length / 24, 1.6); big.push({x, y, z: 1.15 + m * 1.5, h: 6 + m * 17, t: r(), m}); }
      const tint = t => lt ? mx(C.ink, cool, t * .5) : mx(mx(warm, [255, 255, 255], .5), mx(cool, [255, 255, 255], .5), sm(.35, .75, t));
      const pole = {x: W * .16, y: -H * .2};
      const one = lit => {
        const [e, x] = sheet(v); x.fillStyle = css(C.bg); x.fillRect(0, 0, W, H);
        wash(x, v, G, (i, X, Y) => {
          const d = R[i], k = K[i], q = quiet(Y), n = sm(.42, .8, M[i]), t = Q[i];
          if (lt) { /* 白天的底：星河是一层层晕开的淡墨，一层叠一层有台阶 */ let a = 0; for (const s of [.14, .3, .48, .68]) a += sm(s - .035, s + .035, d) * .25; a = a * (.35 + t * .9) * (1 - k * .62); return [...mx(cool, C.ink, d * .25), clamp((n * .07 + a * (lit ? .52 : .15)) * q, 0, .8)]; }
          const a = (n * .1 + Math.pow(d, 1.35) * (lit ? .74 : .15) * (.4 + t * 1.05)) * (1 - k * .74) * q, hot = sm(.45, 1.05, d + t * .3 - .15);
          return [...mx(mx(cool, warm, sm(.3, .7, M[i] * .5 + d * .45)), core, hot * (lit ? .55 : .2)), clamp(a, 0, .86)];
        });
        /* 星图上的经纬圈，很轻 */
        x.lineWidth = .5; x.strokeStyle = css(C.ink, lt ? .13 : .085); for (let k = 2; k < 14; k++) { x.beginPath(); x.arc(pole.x, pole.y, k * 88, 0, Math.PI); x.stroke(); } for (let a = 4; a < 180; a += 13) { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); x.beginPath(); x.moveTo(pole.x + c * 176, pole.y + s * 176); x.lineTo(pole.x + c * 1300, pole.y + s * 1300); x.stroke(); }
        for (const s of S) { const q = quiet(s.y), a = clamp((.3 + s.m * .7) * (lit ? .75 + s.d * .5 : .2 + (s.z > .7 ? .4 : 0) + s.m * .14), 0, 1) * q; if (!lit && s.z < .4 && s.t > .5) continue; x.fillStyle = css(tint(s.t), a); const z = s.z * (lit ? 1.12 : .92); z < .6 ? x.fillRect(s.x - z, s.y - z, z * 2, z * 2) : (x.beginPath(), x.arc(s.x, s.y, z, 0, 7), x.fill()); }
        /* 亮星：一圈光晕，最亮的几颗有很细的芒 */
        for (const b of big) { const c = tint(b.t), hz = b.h * (lit ? 1 : .55), a = lit ? 1 : .5, G2 = x.createRadialGradient(b.x, b.y, 0, b.x, b.y, hz); G2.addColorStop(0, css(c, (lt ? .3 : .6) * a)); G2.addColorStop(.25, css(c, (lt ? .13 : .22) * a)); G2.addColorStop(1, css(c, 0)); x.fillStyle = G2; x.fillRect(b.x - hz, b.y - hz, hz * 2, hz * 2);
          if (lt) { x.fillStyle = css(C.bg); x.beginPath(); x.arc(b.x, b.y, b.z + 1.3, 0, 7); x.fill(); } else if (b.m > .5) { const l = b.h * (lit ? .95 : .5); for (const [p, w] of [[l, .45], [.45, l]]) { const g3 = x.createRadialGradient(b.x, b.y, 0, b.x, b.y, l); g3.addColorStop(0, css(c, .8 * a)); g3.addColorStop(1, css(c, 0)); x.fillStyle = g3; x.beginPath(); x.ellipse(b.x, b.y, p, w, .12, 0, 7); x.fill(); } }
          x.fillStyle = css(lt ? C.ink : [255, 255, 255], lit ? 1 : .72); x.beginPath(); x.arc(b.x, b.y, b.z * (lit ? 1 : .85), 0, 7); x.fill(); }
        return e;
      };
      return {base: one(false), lit: one(true)};
    },
    /* 星座线：折点之间一段直线，两头离星空一点；折点上是小星 */
    line(x, look, p, n) {
      n = Math.min(p.length, Math.floor(n)); if (n < 2) return; const v = verts(p), L = []; for (let k = 0; k < v.length - 1; k++) { const a = p[v[k].i]; if (v[k].i >= n - 1) break; const e = Math.min(n - 1, v[k + 1].i), b = p[e], d = Math.hypot(b.x - a.x, b.y - a.y), g0 = v[k].big ? 9 : 3.4, g1 = e === v[k + 1].i ? (v[k + 1].big ? 9 : 3.4) : 0; if (d <= g0 + g1) continue; const ux = (b.x - a.x) / d, uy = (b.y - a.y) / d; L.push([a.x + ux * g0, a.y + uy * g0, b.x - ux * g1, b.y - uy * g1]); }
      x.lineCap = 'round'; const go = (w, c) => { x.lineWidth = w; x.strokeStyle = c; x.beginPath(); L.forEach(q => { x.moveTo(q[0], q[1]); x.lineTo(q[2], q[3]); }); x.stroke(); };
      if (!C.lt) { go(6, css(sat(C.acc, 1.6), .1)); go(3, css(C.acc, .16)); } else go(4, css(C.bg, .7)); go(1.15, css(C.lt ? C.ink : mx(C.acc, [255, 255, 255], .45), .95));
      x.fillStyle = css(C.lt ? C.ink : [255, 255, 255]); x.beginPath(); v.forEach(q => { if (q.big || q.i >= n) return; const a = p[q.i]; x.moveTo(a.x + q.r, a.y); x.arc(a.x, a.y, q.r, 0, 7); }); x.fill();
    },
    dash(x, look, p) { const v = verts(p); x.fillStyle = css(C.ink, C.lt ? .5 : .5); for (let i = 5; i < p.length - 4; i += 4) { const k = .5 + .5 * Math.sin(i * 2.3); if (ST.some(s => Math.abs(s.at - i) < 5)) continue; x.beginPath(); x.arc(p[i].x, p[i].y, .5 + k * .28, 0, 7); x.fill(); } v.forEach(q => { if (q.big) return; x.beginPath(); x.arc(p[q.i].x, p[q.i].y, q.r * .8, 0, 7); x.fill(); }); },
    /* 站点：没到是一颗暗星外面一圈细环；到了是亮星，带晕和芒 */
    node(on, i) {
      const e = h('canvas', {width: 108, height: 108}), x = e.getContext('2d'), w = C.lt ? C.ink : [255, 255, 255], c = C.lt ? C.ink : sat(C.acc, 1.5); x.scale(3, 3); x.translate(18, 18); const halo = (R, a) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, css(c, a)); g.addColorStop(.3, css(c, a * .42)); g.addColorStop(.6, css(c, a * .12)); g.addColorStop(1, css(c, 0)); x.fillStyle = g; x.fillRect(-18, -18, 36, 36); };
      if (!on) { x.fillStyle = css(C.bg, .8); x.beginPath(); x.arc(0, 0, 5.6, 0, 7); x.fill(); x.strokeStyle = css(C.ink, .6); x.lineWidth = .8; x.stroke(); x.fillStyle = css(C.ink, .9); x.beginPath(); x.arc(0, 0, 2, 0, 7); x.fill(); return e; }
      if (C.lt) { x.fillStyle = css(C.bg); x.beginPath(); x.arc(0, 0, 8, 0, 7); x.fill(); halo(15, .22); } else halo(18, .95);
      x.rotate(.12 + (i % 3 - 1) * .08); x.fillStyle = css(w); const ray = (l, k, n, o) => { x.beginPath(); for (let q = 0; q < n * 2; q++) { const a = o + q * Math.PI / n, R = q % 2 ? k : l; q ? x.lineTo(Math.cos(a) * R, Math.sin(a) * R) : x.moveTo(Math.cos(a) * R, Math.sin(a) * R); } x.closePath(); x.fill(); };
      x.globalAlpha = .85; ray(C.lt ? 9.5 : 15, 1.5, 4, 0); x.globalAlpha = .55; ray(C.lt ? 6.5 : 7.5, 1.6, 4, Math.PI / 4); x.globalAlpha = 1; x.beginPath(); x.arc(0, 0, C.lt ? 3.9 : 3.6, 0, 7); x.fill(); return e;
    },
    glow(x, p, a, b) { const M = 12, c = C.lt ? C.ink : [255, 255, 255]; x.lineCap = 'butt'; for (let k = 0; k < M; k++) { const i = Math.max(0, Math.round(a + (b - a) * k / M)), j = Math.min(p.length - 1, Math.round(a + (b - a) * (k + 1) / M)), u = (k + 1) / M; if (j <= i) continue; x.beginPath(); x.moveTo(p[i].x, p[i].y); for (let q = i + 1; q <= j; q++) x.lineTo(p[q].x, p[q].y); x.strokeStyle = css(sat(C.acc, 1.5), u * .2); x.lineWidth = 9 * u; x.stroke(); x.strokeStyle = css(c, u * .95); x.lineWidth = .8 + 1.6 * u; x.stroke(); } }
  };
}

/* 地图的底和线：末世。【land-a】一张晕渲过的荒地地形图：高低是自己长的，路线走在谷里，等高线跟着高低走。
   没走过的地方盖着这个配色的天气（clear 尘、snow 雪、storm／rain 水汽、sand 沙、fog 雾），走过以后化开一道，露出地面和车辙；路是荧光喷漆 */
{
  const {mx, css, col, noise, field, iso, segs, sheet, nrm} = LAND.kit;
  const sm = (a, b, u) => { u = clamp((u - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  /* 每种天气：g 地面三档（暗、中、亮），v 盖着的东西三档，k 盖多厚，都掺着这个配色的底色和字色；dry 裂纹，wet 水洼，ice 边上留的雪沿 */
  const WX = {
    clear: {g: [[58, 38, 18], [146, 104, 58], [222, 178, 112]], v: [[126, 100, 66], [176, 146, 102], [214, 186, 140]], k: .62, dry: 1, st: [.12, 46, 6], line: [52, 30, 10]},
    snow: {g: [[30, 32, 26], [84, 80, 64], [140, 132, 108]], v: [[92, 112, 120], [164, 180, 182], [220, 230, 228]], k: .95, ice: 1, st: [-.5, 34, 7], line: [20, 24, 20]},
    storm: {g: [[14, 17, 21], [54, 60, 66], [112, 122, 130]], v: [[17, 21, 26], [36, 43, 50], [62, 72, 81]], k: .74, wet: 1, st: [1.3, 70, 9], line: [190, 204, 214]},
    rain: {g: [[24, 28, 30], [76, 82, 80], [136, 144, 140]], v: [[38, 46, 50], [72, 82, 86], [106, 117, 120]], k: .7, wet: .7, st: [1.3, 70, 9], line: [16, 20, 22]},
    sand: {g: [[40, 14, 10], [120, 54, 34], [196, 106, 68]], v: [[92, 42, 28], [140, 70, 46], [184, 104, 70]], k: .72, dry: .55, st: [.18, 90, 5], line: [34, 10, 6]},
    fog: {g: [[96, 100, 98], [158, 160, 152], [206, 206, 196]], v: [[196, 206, 214], [217, 225, 231], [236, 241, 245]], k: .86, st: [.1, 90, 26], line: [52, 62, 70]}
  };
  let C = null, V = null, O = null;
  LAND.of.survival = {
    async bake(T, v) {
      C = col(); V = v; O = null; const {W, H, pts} = v, wx = MORPH.wx(), P = WX[wx] || WX.storm, N = noise(T.seed ^ 0x77e1), f = field(v, 4, 40), g = 1, w = Math.ceil(W) + 1, hh = Math.ceil(H) + 1, n = w * hh;
      const F = (x, y) => { x = clamp(x / 4, 0, f.w - 1.01); y = clamp(y / 4, 0, f.h - 1.01); const X = x | 0, Y = y | 0, u = x - X, q = y - Y, i = Y * f.w + X; return (f.F[i] * (1 - u) + f.F[i + 1] * u) * (1 - q) + (f.F[i + f.w] * (1 - u) + f.F[i + f.w + 1] * u) * q; };
      /* 高低：大山包 + 冲沟，路线那里压低成谷 */
      const E = new Float32Array(n), Z = new Float32Array(n), M = new Float32Array(n), R = new Float32Array(n);
      for (let y = 0, i = 0; y < hh; y++) for (let x = 0; x < w; x++, i++) { const a = N.n2(x / 62 + 3, y / 62 + 8) - .5, b = N.n2(x / 62 + 23, y / 62 + 38) - .5, X = x + a * 60, Y = y + b * 60, big = N.n2(X / 118 + 5, Y / 118 + 9) * .62 + N.n2(X / 52 + 15, Y / 52 + 2) * .26, rd = 1 - Math.abs(2 * N.n2(X / 44 + 9, Y / 44 + 33) - 1), q = F(x, y); R[i] = q; Z[i] = big * 150 + (1 - Math.min(1, q)) * 34; E[i] = Z[i] - rd * rd * 13 * big * 1.5 + (N.fbm(X / 17, Y / 17) - .5) * 15 + (N.n2(x / 3.1, y / 3.1) - .5) * 1.5; M[i] = sm(.44, .54, q * 1.06 + (N.fbm(x / 30 + 50, y / 30 + 4) - .5) * .95 + (N.n2(x / 5 + 9, y / 5) - .5) * .12); }
      /* 干裂的地：最近两颗种子差不多远的地方是缝 */
      const cr = new Float32Array(P.dry ? n : 0); if (P.dry) { const c = 15, cw = Math.ceil(W / c) + 3, r = rng(T.seed + 3), sx = [], sy = []; for (let j = 0; j < cw * (Math.ceil(H / c) + 3); j++) { sx.push(r()); sy.push(r()); } for (let y = 0, i = 0; y < hh; y++) for (let x = 0; x < w; x++, i++) { if (R[i] < .12) continue; const X = (x + (N.n2(x / 6, y / 6) - .5) * 5) / c + 1, Y = (y + (N.n2(x / 6 + 30, y / 6) - .5) * 5) / c + 1, a = X | 0, b = Y | 0; let d1 = 9, d2 = 9; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = (b + q) * cw + a + p; if (k < 0 || k >= sx.length) continue; const d = Math.hypot(a + p + sx[k] - X, b + q + sy[k] - Y); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } cr[i] = (1 - sm(.02, .1, d2 - d1)) * sm(.34, .62, N.n2(x / 40 + 7, y / 40 + 7)); } }
      const own = (c, k) => mx(c, C.bg, k), Gd = P.g.map((c, i) => own(c, .1)), Vl = P.v.map((c, i) => own(c, .12)), ramp = (A, s) => s < .5 ? mx(A[0], A[1], s * 2) : mx(A[1], A[2], s * 2 - 1), sky = mx(C.acc2, [210, 226, 238], .5), [sa, sl, sw] = P.st, ca = Math.cos(sa), sn = Math.sin(sa);
      const shade = (A, i, x, y, k) => { const a = A[i + (x < w - 1 ? 1 : 0)] - A[i - (x ? 1 : 0)], b = A[i + (y < hh - 1 ? w : 0)] - A[i - (y ? w : 0)]; return .5 - (-a * .62 - b * .78) * k; };
      const one = lit => {
        const [e, x] = sheet(v), t = h('canvas', {width: w, height: hh}), tx = t.getContext('2d'), m = tx.createImageData(w, hh), D = m.data;
        for (let Y = 0, i = 0; Y < hh; Y++) for (let X = 0; X < w; X++, i++) {
          const op = lit ? M[i] : 0; let c = null;
          const along = (X * ca + Y * sn) / sl, acr = (Y * ca - X * sn) / sw, dr = N.n2(along + 9, acr + N.n2(X / 40, Y / 40) * 2.2), fb = N.fbm(X / 66 + 20, Y / 66 + 60);
          /* 地面 */
          const s = clamp(shade(E, i, X, Y, .2) * .9 + (Z[i] - 80) / 420, 0, 1); let G = ramp(Gd, s); const grit = N.n2(X / 1.7 + 11, Y / 1.7); G = mx(G, Gd[grit > .5 ? 2 : 0], Math.abs(grit - .5) * .42);
          if (P.dry && cr[i]) G = mx(G, Gd[0], cr[i] * .62 * P.dry);
          if (P.wet) { const pd = sm(.6, .66, N.fbm(X / 21 + 80, Y / 21 + 13) + (R[i] - .5) * .06) * sm(.3, .6, R[i]); if (pd) { const rf = N.n2(X / 9, Y / 30); G = mx(G, mx(Gd[0], sky, .25 + rf * .55), pd * .85 * P.wet); } }
          /* 盖着的：顺着风的纹路，起伏变钝 */
          const s2 = clamp(shade(Z, i, X, Y, .27) + (dr - .5) * (P.ice ? .34 : .42) + (fb - .5) * .5, 0, 1), Vc = ramp(Vl, s2), th = clamp(P.k + (fb - .5) * (P.ice ? .1 : .5), 0, 1);
          c = mx(G, Vc, th * (1 - op * (P.ice ? 1 : .94)));
          /* 化开的边：雪有厚度，迎光一道亮、背光一道影 */
          if (lit) { const dm = (M[i + (X < w - 1 ? 1 : 0)] - M[i - (X ? 1 : 0)]) * .62 + (M[i + (Y < hh - 1 ? w : 0)] - M[i - (Y ? w : 0)]) * .78, k = P.ice ? 1.5 : .5; if (dm > 0) c = mx(c, Gd[0], clamp(dm * k * 1.6, 0, .75)); else c = mx(c, Vl[2], clamp(-dm * k, 0, .6)); }
          /* 顶上和底下压回底色，字才清楚 */
          const ed = Math.max(1 - sm(-30, 150, Y), sm(H - 230, H - 130, Y)) * (C.lt ? .8 : .72); c = mx(c, C.bg, ed);
          D[i * 4] = c[0]; D[i * 4 + 1] = c[1]; D[i * 4 + 2] = c[2]; D[i * 4 + 3] = 255;
        }
        tx.putImageData(m, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(t, 0, 0, w, hh);
        return [e, x];
      };
      /* 等高线：每五条粗一条，远了、盖住了就断 */
      const g2 = 2, lw = Math.ceil(W / g2) + 1, lh = Math.ceil(H / g2) + 1, A = new Float32Array(lw * lh); for (let y = 0, i = 0; y < lh; y++) for (let x = 0; x < lw; x++, i++) { const j = Math.min(hh - 1, y * g2) * w + Math.min(w - 1, x * g2); A[i] = Z[j] + (N.fbm(x / 9 + 4, y / 9 + 4) - .5) * 7; }
      const lf = {w: lw, h: lh, g: g2}, lv = []; for (let L = 12; L < 190; L += 6.5) lv.push(iso(lf, A, L));
      const at = (B, X, Y) => B[clamp(Math.round(Y), 0, hh - 1) * w + clamp(Math.round(X), 0, w - 1)], lc = mx(P.line, C.ink, C.lt || wx === 'storm' ? .15 : 0);
      const contour = (x, lit) => lv.forEach((s, k) => { const th = k % 5 === 2; x.strokeStyle = css(lc, th ? .62 : .4); x.lineWidth = th ? 1.15 : .65; if (lit) segs(x, s, (X, Y) => at(M, X, Y) < .5); x.strokeStyle = css(lc, (th ? .4 : .22) * (P.ice ? .8 : 1)); segs(x, s, (X, Y) => lit && at(M, X, Y) >= .5 || Y > H - 170 || at(R, X, Y) * 1.5 + N.fbm(X / 30 + k, Y / 30) < .5); });
      /* 石头：小块，左上亮右下影 */
      const rocks = (x, lit) => { const r = rng(T.seed + 41); for (let i = 0; i < 520; i++) { const X = r() * W, Y = r() * (H - 180), z = .7 + r() * r() * r() * 4, a = r() * 6; if (at(M, X, Y) < .6 ? r() < .8 || z < 1.4 : 0) continue; const on = lit && at(M, X, Y) > .5; if (!on && P.k > .8 && z < 2.4) continue; const al = on ? 1 : .5; x.fillStyle = css(Gd[0], .75 * al); x.beginPath(); x.ellipse(X + z * .5, Y + z * .55, z * 1.15, z * .7, .5, 0, 7); x.fill(); x.fillStyle = css(mx(Gd[1], Gd[2], .3 + r() * .5), al); x.beginPath(); for (let q = 0; q < 6; q++) { const b = a + q * 1.047, l = z * (.65 + r() * .45); q ? x.lineTo(X + Math.cos(b) * l, Y + Math.sin(b) * l * .8) : x.moveTo(X + Math.cos(b) * l, Y + Math.sin(b) * l * .8); } x.fill(); } };
      /* 车辙：两道，压出胎纹，时深时浅 */
      const ruts = x => { for (const sd of [-1, 1]) for (let i = 2; i < pts.length - 2; i++) { const [a, b] = nrm(pts, i), q = sd * (8.2 + (N.n2(i / 30, 3) - .5) * 3) + (N.n2(i / 45, 7) - .5) * 3.4, X = pts[i].x + a * q, Y = pts[i].y + b * q, dp = sm(.2, .6, N.n2(i / 14 + sd * 9, 1)) * .75 + .25; x.lineCap = 'butt'; x.strokeStyle = css(Gd[0], .34 * dp); x.lineWidth = 2.6; x.beginPath(); x.moveTo(X - a * 2.6, Y - b * 2.6); x.lineTo(X + a * 2.6, Y + b * 2.6); x.stroke(); if (i % 2) { x.strokeStyle = css(Gd[0], .6 * dp); x.lineWidth = 1.1; x.beginPath(); x.moveTo(X - a * 2.7 + b, Y - b * 2.7 - a); x.lineTo(X + a * 2.7 - b, Y + b * 2.7 + a); x.stroke(); } x.fillStyle = css(Gd[2], .3 * dp); x.fillRect(X - 3.6, Y - 3.4, 1, 1); } };
      /* 天上落下来的：雨丝、雪粒、沙线 */
      const fall = (x, lit) => { const r = rng(T.seed + 63), k = lit ? .5 : 1; x.lineCap = 'round'; if (P.wet) for (let i = 0; i < 240; i++) { const X = r() * W, Y = r() * (H - 170), l = 7 + r() * 20; x.strokeStyle = css(sky, (.06 + r() * .16) * k); x.lineWidth = .5 + r() * .4; x.beginPath(); x.moveTo(X, Y); x.lineTo(X - l * .26, Y + l); x.stroke(); } if (P.ice) for (let i = 0; i < 420; i++) { x.fillStyle = css([255, 255, 255], (.25 + r() * .6) * k); const z = .35 + r() * r() * 1.1; x.beginPath(); x.arc(r() * W, r() * (H - 170), z, 0, 7); x.fill(); } if (wx === 'sand') for (let i = 0; i < 260; i++) { const X = r() * W, Y = r() * (H - 180), l = 8 + r() * 34; x.strokeStyle = css(Vl[2], (.08 + r() * .2) * k); x.lineWidth = .5 + r() * .5; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + l * .5, Y + l * .04, X + l, Y + l * .2); x.stroke(); } };
      const out = [false, true].map(lit => { const [e, x] = one(lit); contour(x, lit); if (lit) ruts(x); rocks(x, lit); fall(x, lit); return e; });
      return {base: out[0], lit: out[1]};
    },
    /* 荧光喷漆：一个点一个点喷，只补新的点，往回拨就擦了重来。第 i 个点喷什么只跟 i 有关 */
    line(x, look, p, n) {
      n = Math.min(p.length, Math.floor(n)); if (!O || O.p !== p) { const [e, y] = sheet(V); O = {p, e, y, n: 0}; } if (n < O.n) { O.y.clearRect(0, 0, V.W, V.H); O.n = 0; }
      const y = O.y, hot = mx(C.acc, [255, 255, 255], C.lt ? .1 : .28); for (let i = O.n; i < n; i++) { const r = rng(i * 131 + 17), k = .5 + .5 * Math.sin(i * .071 + 1) * Math.sin(i * .19 + 2), [a, b] = nrm(p, i), o = Math.sin(i * .05) * .8; const X = p[i].x + a * o, Y = p[i].y + b * o; for (const [q, al] of [[5.2, .05], [3.5, .13]]) { y.fillStyle = css(C.acc, al); y.beginPath(); y.arc(X, Y, q + k * .8, 0, 7); y.fill(); } for (let j = 0; j < 9; j++) { const u = r() + r() - 1, s = u * (3.1 + k * .9), z = .45 + r() * .7; y.fillStyle = css(r() < .35 ? hot : C.acc, .5 + r() * .45); y.beginPath(); y.arc(X + a * s + r() * 2 - 1, Y + b * s + r() * 2 - 1, z, 0, 7); y.fill(); } for (let j = 0; j < 2; j++) { const u = (r() < .5 ? -1 : 1) * (4 + r() * r() * 9); y.fillStyle = css(C.acc, .25 + r() * .5); y.beginPath(); y.arc(X + a * u, Y + b * u, .25 + r() * .5, 0, 7); y.fill(); } }
      O.n = n; if (n > 1) x.drawImage(O.e, 0, 0, V.W, V.H);
    },
    dash(x, look, p) { for (let i = 5; i < p.length - 6; i += 9) { const k = Math.sin(i * 1.7), a = p[i], b = p[Math.min(p.length - 1, i + 3)]; x.lineCap = 'butt'; x.strokeStyle = css(C.lt ? [255, 255, 255] : [0, 0, 0], .35); x.lineWidth = 3.4; x.beginPath(); x.moveTo(a.x + .6, a.y + .8); x.lineTo(b.x + .6, b.y + .8); x.stroke(); x.strokeStyle = css(C.ink, .72 + k * .1); x.lineWidth = 1.9 + k * .35; x.beginPath(); x.moveTo(a.x + k * .4, a.y); x.lineTo(b.x, b.y + k * .4); x.stroke(); } },
    /* 站点：喷漆的圈；到了以后中间喷实，边上溅着点 */
    node(on, i) {
      const e = h('canvas', {width: 108, height: 108}), x = e.getContext('2d'), r = rng(i * 97 + 3); x.scale(3, 3); x.translate(18, 18); const sh = x.createRadialGradient(0, 0, 3, 0, 0, 13), dk = C.lt ? [255, 255, 255] : [0, 0, 0]; sh.addColorStop(0, css(dk, .62)); sh.addColorStop(.6, css(dk, .4)); sh.addColorStop(1, css(dk, 0)); x.fillStyle = sh; x.fillRect(-18, -18, 36, 36);
      const spray = (c, m, R, w, a) => { for (let k = 0; k < m; k++) { const t = r() * 6.2832, q = R + (r() + r() - 1) * w, z = .3 + r() * .55; x.fillStyle = css(c, a * (.5 + r() * .5)); x.beginPath(); x.arc(Math.cos(t) * q, Math.sin(t) * q, z, 0, 7); x.fill(); } };
      if (on) { x.fillStyle = css(C.acc, .9); x.beginPath(); x.arc(0, 0, 4.4, 0, 7); x.fill(); spray(C.acc, 170, 3.6, 2.6, 1); spray(C.acc, 34, 8, 5, .7); } x.strokeStyle = css(on ? mx(C.acc, C.ink, .8) : C.ink, .8); x.lineWidth = 1.3; x.beginPath(); x.arc(0, 0, 7.6, i, i + 5.7); x.stroke(); spray(C.ink, on ? 60 : 130, 7.6, 1.5, .9); return e;
    },
    glow(x, p, a, b) { const M = 10, c = mx(C.acc, [255, 255, 255], .65); x.lineCap = 'butt'; for (let k = 0; k < M; k++) { const i = Math.max(0, Math.round(a + (b - a) * k / M)), j = Math.min(p.length - 1, Math.round(a + (b - a) * (k + 1) / M)), u = (k + 1) / M; if (j <= i) continue; x.beginPath(); x.moveTo(p[i].x, p[i].y); for (let q = i + 1; q <= j; q++) x.lineTo(p[q].x, p[q].y); x.strokeStyle = css(C.acc, u * .28); x.lineWidth = 12 * u; x.stroke(); x.strokeStyle = css(c, u * .8); x.lineWidth = 1 + 3 * u; x.stroke(); } }
  };
}

/* 地图的底和线：城市。【map】下过雨的夜里一片玻璃地砖，从上往下看：没走过的砖是黑的、湿的，路线附近的砖走过以后一块块从里面亮起来，积水里拖着倒影；路是嵌在地上的灯管，按 45 度折 */
{
  const {mx, css, col, noise, field, iso, segs, sheet, wash} = LAND.kit, W3 = [255, 255, 255], sm = (a, b, u) => { u = clamp((u - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  let C = null;
  const trace = (x, p, a, b) => { x.beginPath(); x.moveTo(p[a].x, p[a].y); for (let i = a + 1; i <= b; i++) x.lineTo(p[i].x, p[i].y); }, rr = (x, l, t, w, q, r) => { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + q, r); x.arcTo(l + w, t + q, l, t + q, r); x.arcTo(l, t + q, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); };
  LAND.of.cyber = {
    async bake(T, v) {
      C = col(); const {W, H} = v, N = noise(T.seed ^ 0x2b8d), f = field(v, 4, 36), S = 25, G = 1.6, deep = mx(C.bg, [0, 0, 0], .5), stone = mx(C.bg, mx(C.acc2, [120, 128, 140], .7), .2), at = (x, y) => f.F[clamp(Math.round(y / 4), 0, f.h - 1) * f.w + clamp(Math.round(x / 4), 0, f.w - 1)];
      /* 每一块砖的脾气：错缝铺；离路近的多半会亮，颜色大多是主色，夹几块副色 */
      const R = rng(T.seed + 21), B = []; for (let j = -1; j * S < H + S; j++) for (let i = -1; i * S < W + S * 2; i++) { const l = i * S - (j & 1 ? S / 2 : 0), t = j * S, cx = l + S / 2, cy = t + S / 2, d = at(cx, cy), a = R(), b = R(), c = R(), e = R(), q = 1 - sm(H - 225, H - 165, cy); let on = d > .3 && a < sm(.26, .85, d) * 1.08 ? (.42 + b * .58) * sm(.2, .8, d) : 0; if (!on && d > .1 && a < .06) on = .3; B.push({l, t, cx, cy, on: on * q, a, b, c: c < .74 ? C.acc : c < .94 ? C.acc2 : mx(C.acc, W3, .6), e, d}); }
      const g = 2, w = Math.ceil(W / g) + 1, hh = Math.ceil(H / g) + 1, P = new Float32Array(w * hh); for (let i = 0; i < P.length; i++) { const X = i % w * g, Y = (i / w | 0) * g; P[i] = N.fbm(X / 64 + 3, Y / 46 + 9) + (N.n2(X / 11, Y / 11) - .5) * .05; } const pf = {w, h: hh, g}, WET = .545;
      const grain = (() => { const e = h('canvas', {width: 160, height: 160}), x = e.getContext('2d'), m = x.createImageData(160, 160), r = rng(5); for (let i = 0; i < m.data.length; i += 4) { const k = r(); m.data[i] = m.data[i + 1] = m.data[i + 2] = k > .5 ? 255 : 0; m.data[i + 3] = Math.pow(Math.abs(k - .5) * 2, 3) * 34; } x.putImageData(m, 0, 0); return e; })();
      const one = lit => {
        const [e, x] = sheet(v); x.fillStyle = css(deep); x.fillRect(0, 0, W, H);
        for (const b of B) {
          const s = S - G, k = lit ? b.on : b.on * .07, l = b.l + G / 2, t = b.t + G / 2, c0 = mx(stone, b.e < .5 ? deep : mx(stone, W3, .16), .15 + b.b * .45), c1 = mx(c0, deep, .55), D = x.createLinearGradient(l, t, l + s * (.5 + b.a * .5), t + s);
          D.addColorStop(0, css(mx(c0, W3, .05))); D.addColorStop(.55, css(c0)); D.addColorStop(1, css(c1)); rr(x, l, t, s, s, 2.2); x.fillStyle = D; x.fill();
          if (k > .02) { /* 玻璃砖从里面亮：灯偏在一边，靠边暗下来 */
            const ox = b.cx + (b.a - .5) * 7, oy = b.cy + (b.e - .5) * 7, L = x.createRadialGradient(ox, oy, 0, b.cx, b.cy, s * .74), hot = mx(b.c, W3, .5 * k); L.addColorStop(0, css(hot, Math.min(1, k * 1.05))); L.addColorStop(.35, css(b.c, k * .82)); L.addColorStop(.8, css(mx(b.c, deep, .42), k * .7)); L.addColorStop(1, css(mx(b.c, deep, .7), k * .6)); x.fillStyle = L; x.fill();
            if (lit) { x.lineWidth = .7; for (let q = 1; q < 4; q++) { const y = t + s * q / 4 + (b.b - .5) * 1.5; x.strokeStyle = css(deep, .22 * k); x.beginPath(); x.moveTo(l + 2.5, y); x.lineTo(l + s - 2.5, y); x.stroke(); x.strokeStyle = css(W3, .2 * k); x.beginPath(); x.moveTo(l + 2.5, y + .8); x.lineTo(l + s - 2.5, y + .8); x.stroke(); } rr(x, l + 2.6, t + 2.6, s - 5.2, s - 5.2, 1.6); x.strokeStyle = css(mx(b.c, W3, .5), .3 * k); x.lineWidth = .8; x.stroke(); } }
          /* 倒角：左上受光，右下背光 */
          x.lineWidth = .9; x.strokeStyle = css(mx(C.ink, b.c, k), .1 + b.b * .08 + k * .3); x.beginPath(); x.moveTo(l + .6, t + s - 2); x.lineTo(l + .6, t + 1.8); x.lineTo(l + s - 2, t + .6); x.stroke(); x.strokeStyle = css([0, 0, 0], .5); x.beginPath(); x.moveTo(l + s - .5, t + 2); x.lineTo(l + s - .5, t + s - .5); x.lineTo(l + 2, t + s - .5); x.stroke();
          if (b.e > .965 && b.d > .06) { x.strokeStyle = css([0, 0, 0], .7); x.lineWidth = .8; x.beginPath(); x.moveTo(l + s * b.a, t); x.lineTo(l + s * .5, t + s * (.3 + b.b * .3)); x.lineTo(l + s * (1 - b.a), t + s); x.stroke(); }
        }
        x.fillStyle = x.createPattern(grain, 'repeat'); x.globalAlpha = .55; x.fillRect(0, 0, W, H); x.globalAlpha = 1;
        /* 光从砖里漫出来，砖缝和旁边的砖都沾上 */
        x.globalCompositeOperation = 'lighter'; if (lit) for (const b of B) { if (b.on < .2) continue; const r0 = 30 + b.b * 16, L = x.createRadialGradient(b.cx, b.cy, 2, b.cx, b.cy, r0); L.addColorStop(0, css(b.c, .17 * b.on)); L.addColorStop(.5, css(b.c, .05 * b.on)); L.addColorStop(1, css(b.c, 0)); x.fillStyle = L; x.fillRect(b.cx - r0, b.cy - r0, r0 * 2, r0 * 2); } x.globalCompositeOperation = 'source-over';
        /* 积水：把砖压暗、磨掉缝，再把亮着的砖往下拖成倒影 */
        wash(x, v, pf, (i, X, Y) => { const k = sm(WET, WET + .022, P[i]) * (1 - sm(H - 230, H - 160, Y)); return k ? [...mx(deep, C.acc2, .07 + sm(.6, .72, N.n2(X / 50, Y / 17)) * .1), k * .74] : null; });
        const [me, mxx] = sheet(v); wash(mxx, v, pf, (i, X, Y) => { const k = sm(WET, WET + .022, P[i]) * (.62 + .38 * N.n2(X / 26, Y / 2.6)); return k ? [255, 255, 255, k] : null; }); const [re, rx] = sheet(v); for (const b of B) { const k = lit ? b.on : b.d > .12 && b.a < .2 ? .1 : 0; if (k < .06) continue; const y0 = b.cy - 8, y1 = b.cy + 78, L = rx.createLinearGradient(0, y0, 0, y1), c = mx(b.c, W3, .25); L.addColorStop(0, css(c, 0)); L.addColorStop(.16, css(c, .62 * k)); L.addColorStop(1, css(b.c, 0)); rx.fillStyle = L; for (let q = 0; q < 8; q++) { const z = 15 - q * 1.7; rx.globalAlpha = .15; rx.fillRect(b.cx - z, y0, z * 2, y1 - y0); } } rx.globalAlpha = 1; rx.setTransform(1, 0, 0, 1, 0, 0); rx.globalCompositeOperation = 'destination-in'; rx.drawImage(me, 0, 0); x.globalCompositeOperation = 'lighter'; x.drawImage(re, 0, 0, W, H); x.globalCompositeOperation = 'source-over';
        const rim = iso(pf, P, WET + .008); x.lineCap = 'round'; x.lineWidth = .8; x.strokeStyle = css(mx(C.ink, C.acc2, .5), lit ? .3 : .17); segs(x, rim, (X, Y) => Y > H - 190 || N.n2(X / 15, Y / 15) < .42);
        /* 雨点砸出来的小圈，只在水里 */
        const r = rng(T.seed + 77); for (let i = 0, c = 0; i < 900 && c < 34; i++) { const X = r() * W, Y = r() * (H - 200), q = 1.6 + r() * 5; if (P[Math.round(Y / g) * w + Math.round(X / g)] < WET + .04) continue; c++; x.strokeStyle = css(mx(C.ink, C.acc2, .4), .16 + r() * .2); x.lineWidth = .6; x.beginPath(); x.ellipse(X, Y, q, q * .8, 0, 0, 7); x.stroke(); if (q > 4) { x.beginPath(); x.ellipse(X, Y, q * .5, q * .4, 0, 0, 7); x.stroke(); } }
        /* 上下压回底色，字和状态栏才清楚 */
        const Z = x.createLinearGradient(0, 0, 0, H); Z.addColorStop(0, css(C.bg, .82)); Z.addColorStop(.16, css(C.bg, .2)); Z.addColorStop(.26, css(C.bg, 0)); Z.addColorStop(.7, css(C.bg, 0)); Z.addColorStop(.84, css(C.bg, .8)); Z.addColorStop(1, css(C.bg)); x.fillStyle = Z; x.fillRect(0, 0, W, H);
        return e;
      };
      return {base: one(false), lit: one(true)};
    },
    /* 嵌在地里的灯管：槽、光晕、管子、管芯、一道高光 */
    line(x, look, p, n) {
      n = Math.min(p.length, Math.floor(n)); if (n < 2) return; x.lineCap = x.lineJoin = 'round'; const go = (w, c) => { x.lineWidth = w; x.strokeStyle = c; x.stroke(); }; trace(x, p, 0, n - 1);
      go(22, css(C.acc, .07)); go(15, css(C.acc, .12)); go(9.6, css(mx(C.bg, [0, 0, 0], .6), .92)); go(6.8, css(mx(C.acc, [0, 0, 0], .28))); go(5, css(C.acc)); go(2.6, css(mx(C.acc, W3, .62))); x.save(); x.translate(-1.1, -1.3); go(.8, css(W3, .75)); x.restore();
      const q = p[n - 1], L = x.createRadialGradient(q.x, q.y, 0, q.x, q.y, 24); L.addColorStop(0, css(mx(C.acc, W3, .5), .55)); L.addColorStop(.4, css(C.acc, .18)); L.addColorStop(1, css(C.acc, 0)); x.fillStyle = L; x.fillRect(q.x - 24, q.y - 24, 48, 48);
    },
    /* 还没通电：空的管槽，隔一段一颗反光钉 */
    dash(x, look, p) { x.lineCap = x.lineJoin = 'round'; trace(x, p, 0, p.length - 1); x.lineWidth = 8; x.strokeStyle = css([0, 0, 0], .42); x.stroke(); x.lineWidth = 5.4; x.strokeStyle = css(mx(C.bg, C.ink, .2), .85); x.stroke(); x.lineWidth = 3.6; x.strokeStyle = css(mx(C.bg, [0, 0, 0], .35)); x.stroke(); for (let i = 7; i < p.length - 6; i += 7) { x.fillStyle = css(C.ink, .6); x.beginPath(); x.arc(p[i].x, p[i].y, .95, 0, 7); x.fill(); } },
    /* 线路图上的站：没到是熄着的圈，到了是白瓷面、里面透着光 */
    node(on, i) {
      const e = h('canvas', {width: 108, height: 108}), x = e.getContext('2d'), arc = (r, c) => { x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = c; x.fill(); }; x.scale(3, 3); x.translate(18, 18); if (on) { const L = x.createRadialGradient(0, 0, 4, 0, 0, 18); L.addColorStop(0, css(C.acc, .75)); L.addColorStop(.5, css(C.acc, .22)); L.addColorStop(1, css(C.acc, 0)); x.fillStyle = L; x.fillRect(-18, -18, 36, 36); }
      arc(10.2, css(mx(C.bg, [0, 0, 0], .6))); const D = x.createLinearGradient(-7, -8, 7, 8); D.addColorStop(0, css(on ? W3 : mx(C.bg, C.ink, .52))); D.addColorStop(1, css(on ? mx(C.acc, W3, .72) : mx(C.bg, C.ink, .26))); arc(8.7, D); arc(5.2, css(on ? mx(C.acc, [0, 0, 0], .12) : mx(C.bg, [0, 0, 0], .4))); if (on) { const L = x.createRadialGradient(-1, -1.4, 0, 0, 0, 5); L.addColorStop(0, css(mx(C.acc, W3, .75))); L.addColorStop(1, css(C.acc)); arc(4.3, L); } x.strokeStyle = css(W3, on ? .95 : .3); x.lineWidth = .8; x.beginPath(); x.arc(0, 0, 8, 3.5, 4.9); x.stroke(); return e;
    },
    glow(x, p, a, b) { const M = 10; x.lineCap = 'butt'; for (let k = 0; k < M; k++) { const i = Math.max(0, Math.round(a + (b - a) * k / M)), j = Math.min(p.length - 1, Math.round(a + (b - a) * (k + 1) / M)), u = (k + 1) / M; if (j <= i) continue; trace(x, p, i, j); x.lineWidth = 18 * u; x.strokeStyle = css(mx(C.acc, W3, .3), .2 * u); x.stroke(); x.lineWidth = 5; x.strokeStyle = css(W3, .95 * u); x.stroke(); } }
  };
}

/* 地图走一遍。【map】底和线由 LAND 画，这里只管：站点摆进屏幕、曲线、走路、刷亮、邮票弹出来、收拢。
   结尾那一摞按 FIN.pile 摆，纪念卡从那儿接 */
const MAP = (() => {
  /* 米 → 屏幕：不变形，居中；特别扁或特别长的路线最多拉 1.35 倍。挨得太近的站推开 */
  const place = (s, W, H) => { const B = {l: 44, r: W - 44, t: Math.max(150, H * .185), b: H - 196}, xs = s.map(q => q.x), ys = s.map(q => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = Math.max(1, x1 - x0), h0 = Math.max(1, y1 - y0), kx = (B.r - B.l) / w, ky = (B.b - B.t) / h0, k = Math.min(kx, ky), sx = Math.min(kx, k * 1.35), sy = Math.min(ky, k * 1.35), p = s.map(q => ({x: (B.l + B.r) / 2 + (q.x - (x0 + x1) / 2) * sx, y: (B.t + B.b) / 2 + (q.y - (y0 + y1) / 2) * sy})), D = Math.min(54, 420 / s.length);
    for (let n = 0; n < 60; n++) for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) { let dx = p[j].x - p[i].x, dy = p[j].y - p[i].y, d = Math.hypot(dx, dy); if (d >= D) continue; if (d < .01) { dx = Math.cos(i * 2.4); dy = Math.sin(i * 2.4); d = 1; } const m = (D - d) / 2 / d * .6; p[i].x -= dx * m; p[i].y -= dy * m; p[j].x += dx * m; p[j].y += dy * m; } p.forEach(q => { q.x = clamp(q.x, B.l, B.r); q.y = clamp(q.y, B.t, B.b); }); return p; };
  /* 路的样子由主题定，站点的位置不变。每种给出「第 i 站到第 i+1 站」的一串密点 */
  const lerp = (a, b, u) => ({x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u}), end2 = s => i => s[i] || (i < 0 ? lerp(s[1], s[0], 2) : lerp(s[s.length - 2], s[s.length - 1], 2));
  /* 纸本：手画的弧线，过每个站，不打结（向心 Catmull-Rom） */
  const arc = s => { const P = end2(s), K = (p, q) => Math.max(1e-3, Math.sqrt(Math.hypot(q.x - p.x, q.y - p.y))), L = (p, q, u, v, t) => lerp(p, q, (t - u) / (v - u)); return s.slice(1).map((_, i) => { const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), t1 = K(a, b), t2 = t1 + K(b, c), t3 = t2 + K(c, d), o = []; for (let k = 0; k <= 160; k++) { const t = t1 + (t2 - t1) * k / 160, A1 = L(a, b, 0, t1, t), A2 = L(b, c, t1, t2, t), A3 = L(c, d, t2, t3, t); o.push(L(L(A1, A2, 0, t2, t), L(A2, A3, t1, t3, t), t1, t2, t)); } return o; }); };
  /* 星尘：站和站之间拉直线 */
  const straight = s => s.slice(1).map((b, i) => [s[i], b]);
  /* 末世：车开过去的辙，弯是缓的，中间左右晃，到站前收回来 */
  const rut = (s, seed) => arc(s).map((o, i) => { const r = rng(seed + i * 57 + 9), p = r() * 6, q = r() * 6, n = o.length - 1, len = Math.hypot(s[i + 1].x - s[i].x, s[i + 1].y - s[i].y), A = Math.min(6.5, len * .06), w = len / 17; return o.map((c, k) => { const u = k / n, a = o[Math.max(0, k - 1)], b = o[Math.min(n, k + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, z = A * Math.min(1, Math.sin(u * Math.PI) * 1.7) * (Math.sin(u * w + p) * .62 + Math.sin(u * w * 2.3 + q) * .38), e = lerp(s[i], s[i + 1], u); return {x: e.x * .35 + c.x * .65 - (b.y - a.y) / l * z, y: e.y * .35 + c.y * .65 + (b.x - a.x) / l * z}; }); });
  /* 城市：只走横、竖、斜 45 度。每一段有三种折法，挑整条线拐得最少的；折角磨圆，站点那里不磨 */
  const metro = s => { const opt = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, d = Math.min(Math.abs(dx), Math.abs(dy)), X = Math.sign(dx) * d, Y = Math.sign(dy) * d, rx = dx - X, ry = dy - Y; if (d < 3 || Math.hypot(rx, ry) < 3) return [[a, b]]; return [[a, {x: a.x + rx, y: a.y + ry}, b], [a, {x: a.x + X, y: a.y + Y}, b], [a, {x: a.x + rx / 2, y: a.y + ry / 2}, {x: a.x + rx / 2 + X, y: a.y + ry / 2 + Y}, b]]; }, ang = (a, b) => Math.atan2(b.y - a.y, b.x - a.x), turn = (p, q) => { let d = Math.abs(p - q) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; return d * d * (d > 1.8 ? 5 : 1); };
    let st = [{c: 0, a: null, L: []}]; for (let i = 0; i < s.length - 1; i++) { const nx = []; opt(s[i], s[i + 1]).forEach((o, z) => { let own = z === 2 ? .35 : 0; for (let k = 1; k < o.length - 1; k++) own += turn(ang(o[k - 1], o[k]), ang(o[k], o[k + 1])); let best = null; st.forEach(q => { const c = q.c + own + (q.a == null ? 0 : turn(q.a, ang(o[0], o[1]))); if (!best || c < best.c) best = {c, a: ang(o[o.length - 2], o[o.length - 1]), L: [...q.L, o]}; }); nx.push(best); }); st = nx; }
    return st.sort((a, b) => a.c - b.c)[0].L.map(o => { const q = [o[0]]; for (let k = 1; k < o.length - 1; k++) { const a = o[k - 1], b = o[k], c = o[k + 1], la = Math.hypot(b.x - a.x, b.y - a.y), lc = Math.hypot(c.x - b.x, c.y - b.y), r = Math.min(9, la / 2, lc / 2), p = lerp(b, a, r / la), e = lerp(b, c, r / lc); for (let t = 0; t <= 8; t++) { const u = t / 8; q.push(lerp(lerp(p, b, u), lerp(b, e, u), u)); } } q.push(o[o.length - 1]); return q; }); };
  /* 密点 → 每 2 像素一个点；at 是每个站在里面的下标 */
  const curve = (s, look, seed) => { const legs = look === 'stardust' ? straight(s) : look === 'survival' ? rut(s, seed) : look === 'cyber' ? metro(s) : arc(s), f = [{x: s[0].x, y: s[0].y}], at = [0]; legs.forEach((o, i) => { let last = o[0], acc = 0; for (let k = 1; k < o.length; k++) { let l = Math.hypot(o[k].x - last.x, o[k].y - last.y); while (acc + l >= 2) { last = lerp(last, o[k], (2 - acc) / l); f.push(last); l = Math.hypot(o[k].x - last.x, o[k].y - last.y); acc = 0; } acc += l; last = o[k]; } const z = {x: s[i + 1].x, y: s[i + 1].y}; if (acc > .6 || f.length - 1 === at[i]) f.push(z); else f[f.length - 1] = z; at.push(f.length - 1); }); return {pts: f, at}; };
  /* 邮票摆哪儿：每张在站点四周试很多个位置。不许：压到路、站点、别的邮票、站在自己站上的宠物、出界。有一条不满足就整体缩小一点再摆 */
  const lay = (s, pts, box, W, H, seed, at) => { const r = rng(seed + 77), rz = s.map(() => (r() < .5 ? -1 : 1) * (2.5 + r() * 4.5)), way = pts.map((p, i) => ({x: p.x, y: p.y, i})).filter(p => p.i % 2 === 0 || at.includes(p.i) || p.i === pts.length - 1); let last = null;
    /* 先要求宠物后面走过来也不碰到这张；缩到六成还摆不下，才只保证站着不碰 */
    for (const C of [1, 0]) for (let k = 1, lo = C ? .6 : .42; k > lo; k *= .92) { const ex = rz.map(z => { const a = Math.abs(z) * Math.PI / 180, w = box[0] * k, q = box[1] * k; return [(w * Math.cos(a) + q * Math.sin(a)) / 2, (q * Math.cos(a) + w * Math.sin(a)) / 2]; }), out = []; let bad = 0;
      const cost = (i, x, y) => { const [w, q] = ex[i], l = x - w, R = x + w, t = y - q, b = y + q; let hard = 0, soft = 0; const o = d => { if (d > 0) hard += d; }; o(8 - l); o(R - W + 8); o((R > W - 118 ? 102 : 60) - t); o(b - H + 150);
        for (const p of way) { if (p.x < l - 30 || p.x > R + 30 || p.y < t - 15 || p.y > b + 56) continue; const d = Math.hypot(Math.max(l - p.x, p.x - R, 0), Math.max(t - p.y, p.y - b, 0)); if (d < 7) hard += 7 - d; else if (d < 14) soft += (14 - d) * .05; if (p.i >= at[i]) { const ox = Math.min(R, p.x + 29) - Math.max(l, p.x - 29), oy = Math.min(b, p.y + 8) - Math.max(t, p.y - 54); if (ox > 0 && oy > 0) { if (C) hard += Math.min(ox, oy); else soft += .5; } } }
        s.forEach((c, j) => { const d = Math.hypot(Math.max(l - c.x, c.x - R, 0), Math.max(t - c.y, c.y - b, 0)); if (d < 12) hard += 12 - d; if (j !== i && Math.hypot(c.x - x, c.y - y) < Math.hypot(s[i].x - x, s[i].y - y)) soft += 14; }); { const ox = Math.min(R, s[i].x + 29) - Math.max(l, s[i].x - 29), oy = Math.min(b, s[i].y + 8) - Math.max(t, s[i].y - 54); if (ox > 0 && oy > 0) hard += Math.min(ox, oy); }
        return {x, y, hard, c: hard * 30 + soft + Math.hypot(s[i].x - x, s[i].y - y) * .22}; };
      /* 对路、站点、边的代价跟别的邮票放哪儿无关，只算一遍；每一轮只重算邮票之间的 */
      const hit = (i, o) => { let d = 0; for (let j = 0; j < out.length; j++) { const c = out[j]; if (j === i || !c) continue; const ox = ex[i][0] + ex[j][0] + 4 - Math.abs(c.x - o.x), oy = ex[i][1] + ex[j][1] + 4 - Math.abs(c.y - o.y); if (ox > 0 && oy > 0) d += Math.min(ox, oy); } return d; }, cand = s.map((c, i) => { const L = []; for (let a = 0; a < 32; a++) for (const d of [44, 52, 60, 69, 80, 92, 106, 122]) L.push(cost(i, c.x + Math.cos(a / 32 * 6.2832) * d * .94, c.y + Math.sin(a / 32 * 6.2832) * d * 1.04)); return L.sort((p, q) => p.c - q.c); }); if (cand.some(L => L.every(o => o.hard >= .5)) && (C || k * .92 > lo)) continue;
      for (let n = 0; n < 6; n++) { s.forEach((_, i) => { let best = null, bc = 1e9; for (const o of cand[i]) { if (o.c >= bc) break; const c = o.c + hit(i, o) * 30; if (c < bc) { best = o; bc = c; } } out[i] = best; }); bad = s.reduce((a, _, i) => a + out[i].hard + hit(i, out[i]), 0); if (n > 0 && bad < .5) break; }
      const got = out.map((o, i) => ({x: o.x, y: o.y, rz: rz[i], k})); got.bad = bad; got.walk = C; if (bad < .5) return got; if (!C && (!last || bad < last.bad)) last = got; }
    return last; };
  /* 站点记号和那道亮的通用样子 */
  const plain = {
    node(on) { const C = LAND.kit.col(), e = h('canvas', {width: 108, height: 108}), x = e.getContext('2d'); x.scale(3, 3); x.beginPath(); x.arc(18, 18, 6, 0, 7); x.fillStyle = LAND.kit.css(on ? C.acc : C.bg); x.fill(); x.lineWidth = 2; x.strokeStyle = LAND.kit.css(C.ink); x.stroke(); return e; },
    glow(x, p, a, b) { const C = LAND.kit.col(), c = LAND.kit.mx(C.acc, [255, 255, 255], .7), N = 8; x.lineCap = 'round'; for (let k = 0; k < N; k++) { const i = Math.round(a + (b - a) * k / N), j = Math.round(a + (b - a) * (k + 1) / N); x.strokeStyle = LAND.kit.css(c, (k + 1) / N); x.lineWidth = 1.5 + 2.5 * k / N; x.beginPath(); for (let q = Math.max(0, i); q <= j && q < p.length; q++) q === Math.max(0, i) ? x.moveTo(p[q].x, p[q].y) : x.lineTo(p[q].x, p[q].y); x.stroke(); } }
  };
  return {place, curve, lay, plain};
})();

FIN.scene('map', {async build(r, T, c) {
  const {seg, E, mix, put} = FIN, {W, H} = c, n = T.stops.length, dpr = Math.min(2, 1365 / H), S0 = MAP.place(T.stops, W, H), {pts, at} = MAP.curve(S0, T.look, T.seed), view = {W, H, dpr, pts, stops: S0.map((s, i) => ({...s, at: at[i]}))};
  const {base, lit} = await LAND.bake(T, view), cv = () => { const e = h('canvas', {width: base.width, height: base.height}); r.append(e); return e; };
  const G = cv(), gx = G.getContext('2d'), Fd = h('div', {class: 'map-f'}); r.append(Fd); const L = cv(), lx = L.getContext('2d'); gx.drawImage(base, 0, 0); lx.scale(dpr, dpr);
  const [dh, dx] = LAND.kit.sheet(view); LAND.dash(dx, T.look, pts);
  /* 站点 */
  const own = LAND.of[T.look] || {}, mk = own.node ? own.node.bind(own) : MAP.plain.node, glow = own.glow ? own.glow.bind(own) : MAP.plain.glow;
  const nodes = S0.map((s, i) => { const a = mk(false, i), b = mk(true, i), e = h('div', {class: 'map-n'}, a, b); r.append(e); return {e, b, s}; });
  const K = h('div', {class: 'map-k'}); r.append(K);
  /* 邮票：量一下原来多大，缩到约 54×66 */
  const st = T.stops.map((s, i) => { const e = T.stampOf(s.i), sh = h('i'), b = h('div', {class: 'map-s'}, sh, e); r.append(b); return {b, e, sh}; }); let bw = 0, bh = 0; st.forEach(o => { o.w = o.e.offsetWidth || 81; o.h = o.e.offsetHeight || 99; o.k = Math.min(54 / o.w, 66 / o.h); bw = Math.max(bw, o.w * o.k); bh = Math.max(bh, o.h * o.k); });
  const pos = MAP.lay(S0, pts, [bw, bh], W, H, T.seed, at); st.forEach((o, i) => { { const {k, ...q} = pos[i]; Object.assign(o, q); o.k *= k; } o.q = FIN.pile(i, n); { const dx = o.x - S0[i].x, dy = o.y - S0[i].y; o.L = Math.hypot(dx, dy) || 1; o.dx = dx / o.L; o.dy = dy / o.L; } o.K = Math.min(c.hand.stack.w / o.w, c.hand.stack.h / o.h); o.b.style.cssText = `width:${o.w}px;height:${o.h}px;margin:${-o.h / 2}px 0 0 ${-o.w / 2}px`; const rd = T.look === 'stardust', d = o.w * .82; o.sh.style.cssText = rd ? `left:${(o.w - d) / 2 + 5}px;top:5px;width:${d - 10}px;height:${d - 10}px;border-radius:50%` : `left:5px;top:5px;width:${o.w - 10}px;height:${o.h - 10}px`; o.nm = T.look === 'stardust' && o.e.querySelector('.tok__n'); });
  /* 宠物 */
  await FIN.petReady(['walkr', 'walks', 'walkb', 'walkf', 'idle', 'cheer']); const pc = h('canvas', {width: 480, height: 508}), pet = h('div', {class: 'map-p'}, h('i'), pc); FIN.pet(pc, 'idle', 0); if (pc._f == null) { pet.textContent = ''; pet.append(h('b')); } r.append(pet);
  /* 站名一行 + 走到第几站 */
  const y = H - 140, cnt = h('div', {class: 'map-c'}); cnt.style.top = y + 'px'; r.append(cnt); cnt.textContent = `${n} / ${n}`; const room = W - 52 - cnt.offsetWidth - 16, nm = T.stops.map(s => { const e = h('div', {class: 'map-w', text: s.name}); e.style.top = y + 'px'; e.style.fontSize = '31px'; r.append(e); const w = e.offsetWidth; if (w > room) e.style.fontSize = Math.max(17, Math.floor(31 * room / w)) + 'px'; return e; });

  /* ---------- 时间表：每站到、每站走 ---------- */
  let ta, tl, D0 = 0, TAIL = 0, gapT = 0; const times = D => { if (D === D0) return; D0 = D; TAIL = Math.min(900, D * .2); const A = Math.min(420, D * .085), B = D - TAIL - D * .035, dw = Math.min(170, (B - A) / n * .3), len = at.slice(1).map((q, i) => Math.pow(q - at[i], .6)), sum = len.reduce((a, b) => a + b, 0), go = B - A - dw * n; let t = A; ta = [t]; tl = [t += dw]; len.forEach(l => { ta.push(t += go * l / sum); tl.push(t += dw); }); gapT = n > 1 ? (B - A) / n : 900; };
  const head = t => { if (t <= tl[0]) return {i: 0, f: 0, go: 0}; for (let i = 1; i < n; i++) if (t < tl[i]) { const u = clamp((t - tl[i - 1]) / (ta[i] - tl[i - 1]), 0, 1), e = mix(u, u * u * (3 - 2 * u), .75); return {i: u >= 1 ? i : i - 1, f: mix(at[i - 1], at[i], e), go: u < 1 ? 1 : 0}; } return {i: n - 1, f: pts.length - 1, go: 0}; };

  /* ---------- 走过的地方刷亮：一笔一笔的湿刷子，按固定步长补；往回拨就从头来 ---------- */
  const RB = 62, bs = Math.round(RB * 2 * dpr), br = (() => { const N = LAND.kit.noise(T.seed + 5), e = h('canvas', {width: bs, height: bs}), x = e.getContext('2d'), m = x.createImageData(bs, bs); for (let j = 0, i = 3; j < bs; j++) for (let q = 0; q < bs; q++, i += 4) { const u = q / bs * 2 - 1, v = j / bs * 2 - 1, d = Math.hypot(u, v) + (N.fbm(u * 3 + 9, v * 3 + 9) - .5) * .55; m.data[i] = clamp((.86 - d) / .36, 0, 1) * 120; } x.putImageData(m, 0, 0); return e; })(), tmp = h('canvas', {width: bs, height: bs}), tx = tmp.getContext('2d');
  const dabs = []; for (let i = 0; i < pts.length; i += 6) dabs.push({n: i, x: pts[i].x, y: pts[i].y}); let done = 0;
  const paint = f => { let to = 0; while (to < dabs.length && dabs[to].n <= f + 4) to++; if (f <= 0) to = 0; if (to < done) { gx.globalCompositeOperation = 'source-over'; gx.drawImage(base, 0, 0); done = 0; } for (; done < to; done++) { const d = dabs[done], X = Math.round((d.x - RB) * dpr), Y = Math.round((d.y - RB) * dpr); tx.globalCompositeOperation = 'copy'; tx.drawImage(br, 0, 0); tx.globalCompositeOperation = 'source-in'; tx.drawImage(lit, -X, -Y); gx.drawImage(tmp, X, Y); } };
  let lf = -1, lg = -1; const ink = (f, g, t) => { if (f === lf && g === lg) return; lf = f; lg = g; lx.clearRect(0, 0, W, H); lx.drawImage(dh, 0, 0, W, H); LAND.line(lx, T.look, pts, f + 1, t); if (g > 0 && g < 1) { const b = g * pts.length * 1.3; glow(lx, pts, b - pts.length * .3, b); } };

  const s = {dark: false, frame(t, D) {
    const rm = c.rm; if (rm) { times(9e3); } else times(D); const T1 = (rm ? 9e3 : D) - TAIL, q = rm ? T1 - 1 : t, tail = rm ? 0 : (t - T1) * 900 / TAIL, hd = head(q);
    r.style.opacity = rm ? Math.min(seg(t, 0, 260), 1).toFixed(3) : seg(t, 0, 220, E.out2).toFixed(3);
    paint(hd.f); ink(hd.f, seg(tail, 0, 420), t);
    /* 地图暗下去 */
    const dk = rm ? seg(t, D - 260, D) : seg(tail, 260, 860, E.io); K.style.opacity = dk.toFixed(3); s.dark = dk > .5;
    /* 站点：先一个个落上去，走到时点亮，跳一下 */
    nodes.forEach((o, i) => { const a = seg(q, 40 + i * 200 / n, 240 + i * 200 / n, E.back), b = q - ta[i], on = b >= 0, j = on ? Math.sin(Math.min(1, b / 300) * Math.PI) * .55 : 0; put(o.e, {x: o.s.x, y: o.s.y, s: a * (1 + j), o: a > 0 ? 1 : 0}); o.b.style.opacity = on ? 1 : 0; });
    /* 宠物：走的方向决定用哪一面 */
    const f0 = Math.floor(hd.f), p = pts[f0], p1 = pts[Math.min(pts.length - 1, f0 + 1)], u = hd.f - f0, a = pts[Math.max(0, f0 - 9)], b = pts[Math.min(pts.length - 1, f0 + 9)], vx = b.x - a.x, vy = b.y - a.y; const act = !hd.go ? (hd.i === n - 1 && q > ta[n - 1] ? 'cheer' : 'idle') : Math.abs(vx) > Math.abs(vy) * .62 ? (vx > 0 ? 'walkr' : 'walks') : vy > 0 ? 'walkf' : 'walkb'; if (pc.parentNode) FIN.pet(pc, act, act === 'cheer' ? q - ta[n - 1] : q);
    put(pet, {x: mix(p.x, p1.x, u), y: mix(p.y, p1.y, u) - (hd.go ? Math.abs(Math.sin(q / 95)) * 1.6 : 0), s: seg(q, ta[0] * .4, ta[0] + 60, E.back), o: rm ? 1 - dk : seg(q, ta[0] * .4, ta[0] * .4 + 50) * (1 - seg(tail, 180, 420))});
    /* 邮票：从站点弹出来，落在旁边；最后一张张飞拢 */
    const FL = 400, gap = n > 1 ? (900 - 170 - FL) / (n - 1) : 0, PT = clamp(gapT * 1.5, 300, 620); st.forEach((o, i) => { const v = q - ta[i] - 20; if (v < 0) { if (o.on !== 0) { o.b.style.opacity = 0; o.on = 0; } return; } o.on = 1; const e = E.spring(clamp(v / PT, 0, 1), 7.5, 11), m = E.out3(clamp(v / PT * 2, 0, 1)), k = tail - 150 - i * gap, g = seg(k, 0, FL, E.io), sw = Math.sin(g * Math.PI), sc = o.k * mix(.15, 1, e), rz = mix(o.rz * 4, o.rz, e), an = Math.abs(rz) * Math.PI / 180, hw = (o.w * Math.cos(an) + o.h * Math.sin(an)) * sc / 2, hv = (o.h * Math.cos(an) + o.w * Math.sin(an)) * sc / 2, far = Math.max(o.L * m, Math.min((29 + hw) / Math.max(1e-3, Math.abs(o.dx)), ((o.dy < 0 ? 54 : 8) + hv) / Math.max(1e-3, Math.abs(o.dy)))), px = S0[i].x + o.dx * far, py = S0[i].y + o.dy * far; put(o.b, {x: mix(px, c.hand.stack.x + o.q.x, g) + sw * (o.x < W / 2 ? -14 : 14), y: mix(py, c.hand.stack.y + o.q.y, g) - sw * 20, rz: mix(rz, o.q.rz, g), s: mix(sc, o.K, g), o: Math.min(1, v / 90) * (rm ? 1 - dk : 1)}); const z = (1 - g).toFixed(2); if (o._z !== z) { o.sh.style.opacity = o._z = z; if (o.nm) o.nm.style.opacity = i === n - 1 ? g.toFixed(2) : 0; } });
    /* 站名：旧的往上淡出，新的从下面清楚起来 */
    const bye = rm ? 1 - dk : 1 - seg(tail, 160, 460); const NS = Math.max(1, 520 / gapT); let cur = 0; for (let i = 0; i < n; i++) if (q >= ta[i] - 90 / NS) cur = i; nm.forEach((e, i) => { const x = (q - ta[i]) * NS + 90, z = i < n - 1 ? (q - ta[i + 1]) * NS + 90 : -99; if (x < 0 || z > 200) { if (e._o !== 0) { e.style.opacity = 0; e._o = 0; } return; } e._o = 1; const g = E.out3(clamp(x / 340, 0, 1)), k = clamp((z + 60) / 130, 0, 1); e.style.filter = g < 1 ? `blur(${((1 - g) * 7).toFixed(1)}px)` : 'none'; put(e, {y: (1 - g) * 15 - k * 13, o: g * g * (1 - k) * bye}); });
    const tx1 = `${cur + 1} / ${n}`; if (cnt._t !== tx1) cnt.textContent = cnt._t = tx1; cnt.style.opacity = (seg(q, ta[0] * .7, ta[0] + 80) * bye).toFixed(3);
  }}; return s;
}});

/* 纪念卡。四套主题四种东西：大邮票、箔面卡、磨旧的铁牌、打过孔的车票。正面是图、骰子、名字；翻过来是写过的那句话。【F2】
   CARD.make(T) → {el(以自己的中心为原点，宽 280 高 392), set({x,y,s,rx,ry,rz,o,sh})}；护照那一屏也用它。所有画面都烘成图，动的只有 transform */
const CARD = (() => {
  const W = 280, H = 392, D = 2.5, {hash} = FIN;
  const mk = (w = W, hh = H) => { const c = h('canvas', {width: w * D, height: hh * D}); const x = c.getContext('2d'); x.scale(D, D); return [c, x]; };
  const load = src => new Promise(r => { if (!src) return r(null); const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  const cover = (x, im, a, b, w, hh, py = .5) => { const k = Math.max(w / im.width, hh / im.height), sw = w / k, sh = hh / k; x.drawImage(im, (im.width - sw) / 2, (im.height - sh) * py, sw, sh, a, b, w, hh); };
  const rr = (x, a, b, w, hh, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + hh, r); x.arcTo(a + w, b + hh, a, b + hh, r); x.arcTo(a, b + hh, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
  /* 外形，画成白的，别的都照着它裁 */
  const SHAPE = {
    paper(x) { x.fillRect(5, 5, W - 10, H - 10); x.globalCompositeOperation = 'destination-out'; const nx = 19, ny = 27, dot = (a, b) => { x.beginPath(); x.arc(a, b, 4.1, 0, 7); x.fill(); }; for (let i = 0; i <= nx; i++) { const a = 5 + (W - 10) * i / nx; dot(a, 4); dot(a, H - 4); } for (let i = 0; i <= ny; i++) { const b = 5 + (H - 10) * i / ny; dot(4, b); dot(W - 4, b); } x.globalCompositeOperation = 'source-over'; },
    stardust(x) { rr(x, 5, 5, W - 10, H - 10, 20); x.fill(); },
    survival(x) { const c = 17, a = 5, b = 5, r = W - 5, d = H - 5; x.beginPath(); [[a + c, b], [r - c, b], [r, b + c], [r, d - c], [r - c, d], [a + c, d], [a, d - c], [a, b + c]].forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.fill(); x.globalCompositeOperation = 'destination-out'; for (const [p, q] of [[W / 2, 19]]) { x.beginPath(); x.arc(p, q, 5.5, 0, 7); x.fill(); } x.globalCompositeOperation = 'source-over'; },
    cyber(x) { rr(x, 5, 5, W - 10, H - 10, 9); x.fill(); x.globalCompositeOperation = 'destination-out'; for (const a of [5, W - 5]) { x.beginPath(); x.arc(a, 262, 9, 0, 7); x.fill(); } for (let i = 0; i < 14; i++) { rr(x, 24 + i * 17.1, 260.500, 9, 3, 1.5); x.fill(); } x.globalCompositeOperation = 'source-over'; }};
  const grain = (x, r, n, a, dark, light) => { for (let i = 0; i < n; i++) { x.fillStyle = r() > .5 ? dark : light; x.globalAlpha = a * r(); x.fillRect(r() * W, r() * H, .5 + r() * 1.3, .5 + r() * .8); } x.globalAlpha = 1; };
  const fibre = (x, r, n, c, a) => { x.strokeStyle = c; x.lineWidth = .4; for (let i = 0; i < n; i++) { const p = r() * W, q = r() * H, t = r() * 7, l = 3 + r() * 9; x.globalAlpha = a * r(); x.beginPath(); x.moveTo(p, q); x.quadraticCurveTo(p + Math.cos(t) * l * .5 + r() * 3, q + Math.sin(t) * l * .5, p + Math.cos(t) * l, q + Math.sin(t) * l); x.stroke(); } x.globalAlpha = 1; };
  const scratch = (x, r, n, c, a) => { x.strokeStyle = c; for (let i = 0; i < n; i++) { const p = r() * W, q = r() * H, t = -.5 + r() * .5, l = 6 + r() * r() * 90; x.lineWidth = .3 + r() * .7; x.globalAlpha = a * r(); x.beginPath(); x.moveTo(p, q); x.lineTo(p + Math.cos(t) * l, q + Math.sin(t) * l); x.stroke(); } x.globalAlpha = 1; };
  const clip = (c, x, s) => { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(s, 0, 0); x.globalCompositeOperation = 'source-over'; x.scale(D, D); };
  const text = (x, t, a, b, w, fs, wt, f, c, al = 'left', lo = 11) => { do { x.font = `${wt} ${fs}px ${f}`; if (x.measureText(t).width <= w) break; fs -= .5; } while (fs > lo); x.fillStyle = c; x.textAlign = al; x.textBaseline = 'alphabetic'; x.fillText(t, a, b, w); return fs; };
  const SERIF = '"Songti SC","Noto Serif SC",serif', SANS = '"PingFang SC","Noto Sans SC",system-ui,sans-serif';
  /* ink 字，sub 小字，acc 结局名，pic 图的位置，f 字体，pen 手写用的墨 */
  const LOOK = {
    paper: {f: SERIF, ink: '#1f1a14', sub: '#6d6353', acc: '#a5301f', pen: '#273150', base: '#f8f3e6', back: '#efe7d2', edge: '#d9cfb6', pic: [18, 18, W - 36, 252, 1], sheen: .34},
    stardust: {f: SANS, ink: '#f4f6fb', sub: '#a4acbd', acc: '#dfe6f7', pen: '#e9edf7', base: '#0e1016', back: '#12151d', edge: '#8d97ad', pic: [5, 5, W - 10, 268, 0], sheen: .5},
    survival: {f: SANS, ink: '#f1efe6', sub: '#a9b0ab', acc: '#e9b34e', pen: '#f0ede0', base: '#2f3734', back: '#454d49', edge: '#7c8580', pic: [18, 36, W - 36, 234, 3], sheen: .26},
    cyber: {f: SANS, ink: '#0e1014', sub: '#565d68', acc: '#0e1014', pen: '#12203f', base: '#eceae2', back: '#e4e2da', edge: '#b9bab4', pic: [5, 5, W - 10, 247, 0], sheen: .3}};
  const no = T => 'No.' + String(1000 + T.seed % 8999);
  const pts = (T, w, hh) => { const xs = T.stops.map(s => s.x), ys = T.stops.map(s => s.y), a = Math.min(...xs), b = Math.min(...ys), k = Math.min(w / Math.max(1, Math.max(...xs) - a), hh / Math.max(1, Math.max(...ys) - b)), ox = (w - (Math.max(...xs) - a) * k) / 2, oy = (hh - (Math.max(...ys) - b) * k) / 2; return T.stops.map(s => [ox + (s.x - a) * k, oy + (s.y - b) * k]); };
  const die = d => { const e = h('span', {class: 'dz-die kc-die' + (d.lucky ? ' lucky' : d.ok ? '' : ' no'), role: 'img', 'aria-label': '掷出 ' + d.v}); e.innerHTML = '<svg class="kc-hx" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 1.500 36.500 11v18L20 38.500 3.500 29V11Z"/></svg>' + DICE.D20; e.append(h('b', {text: String(d.v)})); return e; };

  function front(T, L, im, shape, acc) {
    const [c, x] = mk(), r = rng(T.seed + 5), k = T.look, [a, b, w, hh, rad] = L.pic; x.fillStyle = L.base; x.fillRect(0, 0, W, H);
    if (k === 'survival') { const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#3b4440'); g.addColorStop(.45, '#29302d'); g.addColorStop(1, '#39413d'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
    x.save(); rr(x, a, b, w, hh, rad || .01); x.clip(); if (im) { x.filter = 'none'; cover(x, im, a, b, w, hh, .45); } else { const g = x.createLinearGradient(a, b, a + w, b + hh); g.addColorStop(0, acc); g.addColorStop(1, L.base); x.fillStyle = g; x.fillRect(a, b, w, hh); }
    if (k === 'paper') { /* 印出来的样子：细网点，四边略浅 */ x.fillStyle = '#fff8e8'; for (let p = 0; p < w; p += 1.6) for (let q = 0; q < hh; q += 1.6) if (((p / 1.6 | 0) + (q / 1.6 | 0)) % 2) { x.globalAlpha = .05 + r() * .05; x.fillRect(a + p, b + q, .7, .7); } x.globalAlpha = 1; const g = x.createLinearGradient(0, b, 0, b + hh); g.addColorStop(0, 'rgba(255,246,224,.14)'); g.addColorStop(.5, 'rgba(255,246,224,0)'); g.addColorStop(1, 'rgba(30,18,6,.22)'); x.fillStyle = g; x.fillRect(a, b, w, hh); }
    if (k === 'stardust') { const g = x.createLinearGradient(0, b + hh * .5, 0, b + hh); g.addColorStop(0, 'rgba(14,16,22,0)'); g.addColorStop(1, L.base); x.fillStyle = g; x.fillRect(a, b, w, hh); for (let i = 0; i < 160; i++) { x.fillStyle = '#fff'; x.globalAlpha = r() * r() * .9; const z = .4 + r() * r() * 1.5; x.beginPath(); x.arc(a + r() * w, b + r() * hh, z / 2, 0, 7); x.fill(); } x.globalAlpha = 1; }
    if (k === 'survival') { const g = x.createLinearGradient(0, b, 0, b + hh); g.addColorStop(0, 'rgba(24,30,28,.10)'); g.addColorStop(1, 'rgba(18,22,20,.55)'); x.fillStyle = g; x.fillRect(a, b, w, hh); }
    if (k === 'cyber') { const g = x.createLinearGradient(0, b + hh * .72, 0, b + hh); g.addColorStop(0, 'rgba(10,12,16,0)'); g.addColorStop(1, 'rgba(10,12,16,.4)'); x.fillStyle = g; x.fillRect(a, b, w, hh); }
    x.restore();
    /* 这条路线自己的形状：星尘烫银，城市是线路图 */
    if (k === 'stardust') { const p = pts(T, 170, 128); x.save(); x.translate(55, 58); x.strokeStyle = 'rgba(255,255,255,.65)'; x.lineWidth = .8; x.beginPath(); p.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.stroke(); p.forEach(q => { const g = x.createRadialGradient(...q, 0, ...q, 9); g.addColorStop(0, '#fff'); g.addColorStop(.22, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(...q, 9, 0, 7); x.fill(); }); x.restore(); x.strokeStyle = 'rgba(223,230,247,.55)'; x.lineWidth = .8; rr(x, 12, 12, W - 24, H - 24, 14); x.stroke(); }
    if (k === 'paper') { x.strokeStyle = 'rgba(40,28,14,.55)'; x.lineWidth = .7; x.strokeRect(a - 2.5, b - 2.5, w + 5, hh + 5); fibre(x, r, 260, '#8a7650', .3); grain(x, r, 900, .08, '#6b5530', '#fff'); }
    if (k === 'survival') { /* 掉漆：边上露出铁 */ scratch(x, r, 90, '#dfe4de', .34); scratch(x, r, 50, '#0c0f0e', .5); for (let i = 0; i < 260; i++) { const e = r() * 4 | 0, u = r(), d = 5 + r() * r() * 9, p = e < 2 ? u * W : e === 2 ? d : W - d, q = e < 2 ? (e ? d : H - d) : u * H; x.fillStyle = r() > .35 ? '#9aa39d' : '#7a4a2a'; x.globalAlpha = .25 + r() * .6; x.beginPath(); x.ellipse(p, q, .6 + r() * 3.6, .5 + r() * 1.8, r() * 3, 0, 7); x.fill(); } x.globalAlpha = 1; x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 1.2; x.strokeRect(a, b, w, hh); }
    if (k === 'cyber') { const e = 252; x.fillStyle = acc; x.fillRect(5, e, W - 10, 4); grain(x, r, 700, .06, '#4a4a40', '#fff'); let q = W - 22; const z = rng(T.seed + 9); while (q > W - 84) { const v = 1 + (z() * 3 | 0) * .8; x.fillStyle = '#0e1014'; x.fillRect(q - v, 338, v, 26); q -= v + 1 + (z() * 3 | 0) * .8; } }
    const s = k === 'cyber' ? 26 : 22, ty = k === 'cyber' ? 303 : 316, wd = W - s * 2; text(x, T.name, s, ty, wd, k === 'paper' ? 28 : 27, 700, L.f, L.ink, 'left', 17);
    if (T.end) text(x, T.end.name, s, ty + 24, wd - (k === 'cyber' ? 74 : 0), 15, 600, L.f, L.acc); const by = H - (k === 'cyber' ? 28 : 24); text(x, [T.city, T.date].filter(Boolean).join('　'), s, by, 170, 12, 500, L.f, L.sub); if (k !== 'cyber') text(x, no(T), W - s, by, 70, 12, 500, L.f, L.sub, 'right');
    clip(c, x, shape); return c;
  }
  async function back(T, L, shape, acc) {
    const [c, x] = mk(), r = rng(T.seed + 6), k = T.look; x.fillStyle = L.back; x.fillRect(0, 0, W, H);
    if (k === 'paper') { for (let i = 0; i < 26; i++) { const p = r() * W, q = r() * H, z = 12 + r() * 46, g = x.createRadialGradient(p, q, 0, p, q, z); g.addColorStop(0, `rgba(150,112,58,${.03 + r() * .05})`); g.addColorStop(1, 'rgba(150,112,58,0)'); x.fillStyle = g; x.fillRect(p - z, q - z, z * 2, z * 2); } fibre(x, r, 420, '#8a7248', .42); grain(x, r, 1500, .11, '#6b5530', '#fffaf0'); }
    if (k === 'stardust') { const g = x.createRadialGradient(W * .3, 40, 0, W * .3, 40, 380); g.addColorStop(0, '#28303f'); g.addColorStop(1, '#0b0d12'); x.fillStyle = g; x.fillRect(0, 0, W, H); for (let i = 0; i < 260; i++) { x.fillStyle = '#fff'; x.globalAlpha = r() * r() * .5; x.fillRect(r() * W, r() * H, .8, .8); } x.globalAlpha = 1; x.strokeStyle = 'rgba(223,230,247,.4)'; x.lineWidth = .8; rr(x, 12, 12, W - 24, H - 24, 14); x.stroke(); }
    if (k === 'survival') { for (let q = 0; q < H; q += .8) { x.globalAlpha = .05 + r() * .08; x.fillStyle = r() > .5 ? '#fff' : '#000'; x.fillRect(0, q, W, .8); } x.globalAlpha = 1; for (let i = 0; i < 9; i++) { const p = r() > .5 ? r() * 40 : W - r() * 40, q = r() * H, z = 10 + r() * 34, g = x.createRadialGradient(p, q, 0, p, q, z); g.addColorStop(0, 'rgba(122,70,36,.38)'); g.addColorStop(1, 'rgba(122,70,36,0)'); x.fillStyle = g; x.fillRect(p - z, q - z, z * 2, z * 2); } scratch(x, r, 120, '#e6ebe6', .3); scratch(x, r, 60, '#0c0f0e', .4); }
    if (k === 'cyber') { grain(x, r, 1300, .08, '#4a4a40', '#fff'); const g = x.createLinearGradient(0, 292, 0, 340); g.addColorStop(0, '#17181b'); g.addColorStop(.5, '#2c2e33'); g.addColorStop(1, '#141518'); x.fillStyle = g; x.fillRect(0, 294, W, 46); }
    /* 手写：先写日期，再写那句话；支线那句小一点跟在下面 */
    const inkOf = async (q, w, hh, hi, lo) => { if (!q || !q.t) return null; const fs = ECHO.INK.fit(q, w, hh, hi, lo); let m = null; try { m = await ECHO.INK.img(q, {fs, w}); } catch (e) {} const mg = m ? Math.abs(parseFloat(m.style.margin)) || 0 : 0; if (!m) { m = h('canvas', {width: w * 2, height: hh * 2}); const y = m.getContext('2d'); y.scale(2, 2); y.font = fs + 'px Rub'; y.textBaseline = 'top'; let n = '', l = 0; for (const ch of q.t) { if (y.measureText(n + ch).width > w) { y.fillText(n, 0, l); l += fs * 1.42; n = ''; } n += ch; } y.fillText(n, 0, l); m.style.width = w + 'px'; m.style.height = l + fs * 1.42 + 'px'; const y2 = h('canvas', {width: w * 2, height: Math.ceil((l + fs * 1.42) * 2)}); y2.getContext('2d').drawImage(m, 0, 0); y2.style.cssText = m.style.cssText; m = y2; } const z = m.getContext('2d'); z.setTransform(1, 0, 0, 1, 0, 0); z.globalCompositeOperation = 'source-in'; z.fillStyle = L.pen; z.fillRect(0, 0, m.width, m.height); return {m, w: parseFloat(m.style.width), h: parseFloat(m.style.height), mg}; };
    try { await document.fonts.load('22px Rub', T.date); } catch (e) {} const top = k === 'survival' ? 62 : 54, s = 28, end = k === 'cyber' ? 256 : H - 40; x.save(); x.translate(s, top); x.rotate(-.022); x.font = '21px Rub'; x.fillStyle = L.pen; x.globalAlpha = .92; x.textBaseline = 'alphabetic'; x.fillText(T.date, 0, 0); x.lineWidth = 1.1; x.strokeStyle = L.pen; x.globalAlpha = .7; x.beginPath(); x.moveTo(-2, 11); x.quadraticCurveTo(70, 8, W - s * 2 - 8, 12); x.stroke(); x.restore(); x.globalAlpha = 1;
    const main = T.said || (T.end && T.end.last ? {t: T.end.last.replace(/^——/, '')} : null), side = T.said && T.side && T.side.t !== T.said.t ? T.side : null, room = end - top - 30, a = await inkOf(main, W - s * 2, side ? room * .62 : room * .9, 36, 17), b = side ? await inkOf(side, W - s * 2, room * .34, 22, 14) : null; let q = top + 30;
    if (a) { const full = a.h - a.mg * 2, by = b ? b.h - b.mg * 2 + 14 : 0; q += Math.max(0, (room - full - by) * .3); x.save(); x.translate(s, q); x.rotate(-.016); x.drawImage(a.m, -a.mg, -a.mg, a.w, a.h); x.restore(); q += full + 14; } if (b) { x.save(); x.translate(s, q); x.rotate(-.01); x.globalAlpha = .82; x.drawImage(b.m, -b.mg, -b.mg, b.w, b.h); x.restore(); x.globalAlpha = 1; }
    clip(c, x, shape); return c;
  }
  const memo = new Map();
  async function bake(T) { const key = [T.id, T.look, T.pal, T.name, T.city, T.date, T.said && T.said.t, T.side && T.side.t, T.end && T.end.name, T.stops.length].join('|'); if (memo.has(key)) return memo.get(key); const L = LOOK[T.look] || LOOK.paper, acc = (getComputedStyle(ph()).getPropertyValue('--acc') || '').trim() || '#b0301f', im = await load(T.cover), [sc, sx] = mk(); sx.fillStyle = '#fff'; (SHAPE[T.look] || SHAPE.paper)(sx); const solid = c => { const [e, x] = mk(); x.fillStyle = c; x.fillRect(0, 0, W, H); clip(e, x, sc); return e; }, sh = h('canvas', {width: 340, height: 452}), y = sh.getContext('2d'); y.filter = 'blur(12px)'; y.drawImage(solid('#000'), 30, 30, W, H); const o = {L, f: front(T, L, im, sc, acc), b: await back(T, L, sc, acc), e: solid(L.edge), sh}; memo.set(key, o); return o; }
  const copy = c => { const e = h('canvas', {width: c.width, height: c.height}); e.getContext('2d').drawImage(c, 0, 0); return e; };
  async function make(T) {
    const B = await bake(T), sheen = () => { const g = h('i'); return [g, h('div', {class: 'kc-sh'}, g)]; }, [g1, s1] = sheen(), [g2, s2] = sheen(), dice = T.dice.length ? h('div', {class: 'kc-dice'}, T.dice.slice(0, 3).map((d, i, a) => { const e = die(d), q = (d.v * 37 + i * 53) % 100 / 100; e.style.cssText = `left:${(W - 48 - (a.length - 1 - i) * 56).toFixed(0)}px;top:${(B.L.pic[1] + B.L.pic[3] - 14 + (q - .5) * 12).toFixed(0)}px;rotate:${((q * 2 - 1) * 24).toFixed(1)}deg`; return e; })) : '';
    if (T.look === 'cyber' && dice) dice.style.transform = 'translateY(-34px)';
    const f = h('div', {class: 'kc-f'}, copy(B.f), dice, s1), b = h('div', {class: 'kc-b'}, copy(B.b), s2), e1 = copy(B.e), e2 = copy(B.e), sh = copy(B.sh); e1.className = 'kc-e1'; e2.className = 'kc-e2'; sh.className = 'kc-shadow'; sh.style.opacity = 0; f.dataset.look = b.dataset.look = T.look;
    const card = h('div', {class: 'kc-c'}, e1, e2, f, b), el = h('div', {class: 'kc', role: 'img', 'aria-label': `纪念卡：${T.name}，${T.end ? T.end.name : ''}${T.said ? '，你写的：' + T.said.t : ''}`}, sh, card), A = B.L.sheen;
    return {el, w: W, h: H, set(o) { const ry = o.ry || 0, q = ((ry % 360) + 360) % 360, face = q < 90 || q > 270, z = o.s == null ? 1 : o.s; el.style.transform = `translate3d(${(o.x || 0).toFixed(2)}px,${(o.y || 0).toFixed(2)}px,0) scale(${z.toFixed(4)})`; if (o.o != null) el.style.opacity = o.o.toFixed(3); card.style.transform = `perspective(950px) rotateZ(${(o.rz || 0).toFixed(3)}deg) rotateX(${(o.rx || 0).toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg)`; f.style.visibility = face ? '' : 'hidden'; b.style.visibility = face ? 'hidden' : ''; const a = face ? (q > 180 ? q - 360 : q) : q - 180, g = face ? g1 : g2; g.style.transform = `translate3d(${(-a * 7.5).toFixed(1)}px,0,0) skewX(-16deg)`; g.style.opacity = (A * Math.min(1, .18 + Math.abs(a) / 16)).toFixed(3); sh.style.opacity = (o.sh || 0).toFixed(3); }};
  }
  return {make, W, H};
})();
FIN.scene('keep', {async build(r, T, c) {
  const {seg, mix, E, pile} = FIN, k = await CARD.make(T), hd = c.hand, n = T.stops.length, st = c.rm ? [] : T.stops.map((_, i) => { const e = h('div', {class: 'kc-st' + (i < n - 1 ? ' under' : '')}, T.stampOf(i)); r.append(e); return e; }), sz = st.map(e => [e.firstChild.offsetWidth || 90, e.firstChild.offsetHeight || 110]); r.style.background = '#000'; r.append(k.el);
  /* 转：左右侧一侧 → 翻过去 → 停住看 → 翻回来 */
  const K = c.rm ? [] : [[0, 0], [350, 420], [700, 1500], [1120, 2150], [1960, 3350], [2390, 4080], [2500, 4300]], at = t => { for (let i = 1; i < K.length; i++) if (t <= K[i][0]) return mix(K[i - 1][1], K[i][1], (t - K[i - 1][0]) / (K[i][0] - K[i - 1][0])); return 4300; };   // 全长 2500：背面停 840 毫秒给人读
  const turn = t => t < 1500 ? Math.sin(seg(t, 420, 1500) * Math.PI) * -9 : t < 2150 ? mix(0, 180, E.io(seg(t, 1500, 2150))) : t < 3350 ? 180 + Math.sin(seg(t, 2150, 3350) * Math.PI * 2) * 6 : mix(180, 360, E.io(seg(t, 3350, 4080)));
  return {frame(t) {
    if (c.rm) return k.set({x: hd.card.x, y: hd.card.y, s: hd.k, o: seg(t, 0, 260)}); t = at(t);
    st.forEach((e, i) => { const p = pile(i, n), v = seg(t, 0, 420, E.out3), z = Math.min(hd.stack.w / sz[i][0], hd.stack.h / sz[i][1]), a = (i / n * 360 + 40) * Math.PI / 180; e.style.transform = `translate3d(${(hd.stack.x - sz[i][0] / 2 + p.x + Math.cos(a) * 60 * v).toFixed(1)}px,${(hd.stack.y - sz[i][1] / 2 + p.y + Math.sin(a) * 84 * v).toFixed(1)}px,0) rotate(${(p.rz * (1 + v)).toFixed(2)}deg) scale(${(z * (1 + v * .3)).toFixed(4)})`; e.style.opacity = i === n - 1 ? 1 - seg(t, 0, 60) : 1 - seg(t, 120, 400); });
    const g = E.spring(seg(t, 30, 830), 5.5, 5), y = turn(t), up = Math.sin(seg(t, 1500, 2150) * Math.PI) + Math.sin(seg(t, 3350, 4080) * Math.PI);
    k.set({x: hd.card.x, y: hd.card.y - up * 7, s: mix(hd.stack.w / CARD.W, hd.k, g) * (1 + up * .035), ry: y, rx: Math.sin(t / 900) * 2.2 * seg(t, 500, 900) * (1 - seg(t, 3900, 4250)), rz: mix(-1.5, 0, g), o: seg(t, 0, 50)}); }};
}});

/* 印：每套主题、每座城市自己的样子。【seal】
   SEAL.print(T, {color, px, kind}) → Promise<canvas>，正方形，透明底，只有墨；护照上、票上都用它。kind 不给就按城市选
   SEAL.tool(T, {kind}) → {el(200×200，中心是落点), set(h)}，h=1 悬在上面，h=0 压到纸上。印面约 144 宽，印按 144 盖下去正好对上
   SEAL.ink(T) → 这套配色盖在浅色纸上的墨色
   做法：先画一块干净的版（黑），再按材料上墨——橡皮印、烫箔、喷漆、针点。印章在 build 时算一次光影，分层存成图，之后只挪图 */
const SEAL = (() => {
  const TAU = Math.PI * 2, SIZE = 144, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, sm = (a, b, v) => { v = cl((v - a) / (b - a)); return v * v * (3 - 2 * v); }, mx = (a, b, u) => a + (b - a) * u;
  const rnd = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const NT = (() => { const r = rnd(9173), a = new Float32Array(65536); for (let i = 0; i < 65536; i++) a[i] = r(); return a; })();
  const ns = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = i & 255, b = i + 1 & 255, c = (j & 255) << 8, d = (j + 1 & 255) << 8, p = NT[c + a], q = NT[d + a]; const s = p + (NT[c + b] - p) * u; return s + (q + (NT[d + b] - q) * u - s) * v; };
  const fb = (x, y) => ns(x, y) * .55 + ns(x * 2.1 + 7, y * 2.1 + 3) * .3 + ns(x * 4.3 + 1, y * 4.3 + 9) * .15;
  const cv = (w, h_) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h_ || w); return c; };
  const rgb = s => { const m = /^#(\w)(\w)(\w)$/.exec(s.trim()); if (m) s = '#' + m[1] + m[1] + m[2] + m[2] + m[3] + m[3]; const n = /^#(\w\w)(\w\w)(\w\w)/.exec(s.trim()); if (n) return [1, 2, 3].map(i => parseInt(n[i], 16)); const q = s.match(/[\d.]+/g); return q ? q.slice(0, 3).map(Number) : [176, 48, 31]; };
  const vars = T => { const e = document.createElement('i'); e.dataset.look = T.look; e.dataset.pal = T.pal; e.style.display = 'none'; ph().append(e); const s = getComputedStyle(e), g = n => rgb(s.getPropertyValue(n) || '#888'), o = {acc: g('--acc'), acc2: g('--acc2'), bg: g('--bg'), ink: g('--ink')}; e.remove(); return o; };
  const lum = c => (c[0] * .3 + c[1] * .59 + c[2] * .11) / 255, sat = c => (Math.max(...c) - Math.min(...c)) / 255, css = c => `rgb(${c.map(v => Math.round(v)).join(',')})`;
  const FALL = {paper: [168, 40, 28], stardust: [168, 124, 44], survival: [184, 66, 22], cyber: [28, 74, 190]};
  /* 强调色压深到浅纸上看得清；没有颜色的（灰、白）用这套主题自己的墨 */
  const LIM = {paper: .36, stardust: .5, survival: .43, cyber: .36}, ink = T => { const v = vars(T), k = T.look; let c = k === 'cyber' && v.acc[0] > 200 && v.acc[1] > 150 && v.acc[2] < 120 ? v.acc2 : v.acc; if (sat(c) < .2) c = k === 'stardust' && lum(v.bg) > .5 ? [122, 128, 142] : FALL[k] || FALL.paper; const l = lum(c), m = LIM[k] || .36; if (l <= m) return css(c); c = c.map(q => q * m / l); const g = m * 255, o = c[0] > c[1] && c[1] > c[0] * .68 && c[2] < c[1]; c = c.map(q => cl(g + (q - g) * 1.35, 0, 255)); if (o) c = k === 'stardust' ? [c[0] * 1.12, c[1] * .93, c[2] * .62] : [c[0] * 1.15, c[1] * .68, c[2] * .5]; return css(c); };

  /* ---------- 版 ---------- */
  const SERIF = '"Noto Serif SC","Songti SC","STSong",serif', NUM = '"DIN Alternate","Bahnschrift","Avenir Next Condensed","Arial Narrow",sans-serif', BRUSH = '"Ma Shan Zheng","Rub",' + SERIF, HEI = '"PingFang SC","Noto Sans SC","Heiti SC",sans-serif', TECH = '"ZCOOL QingKe HuangYou",' + HEI;
  /* 一行字，摆在宽 w 里：字少就撑开，字多就压窄 */
  function line(x, s, cx, cy, w, fs, font, o = {}) { s = String(s); x.save(); x.font = `${o.wt || 700} ${fs}px ${font}`; x.textBaseline = 'middle'; x.textAlign = 'left'; const cs = [...s], ws = cs.map(c => x.measureText(c).width), sum = ws.reduce((a, b) => a + b, 0), gap = cs.length > 1 ? cl((w - sum) / (cs.length - 1), 0, fs * (o.gap == null ? .5 : o.gap)) : 0, tot = sum + gap * (cs.length - 1), k = Math.min(1, w / tot); x.translate(cx, cy + fs * .04); x.scale(k, k < 1 ? Math.max(k, .82) : 1); let p = -tot / 2; cs.forEach((c, i) => { x.fillText(c, p, 0); if (font === SERIF) { x.lineWidth = fs * .024; x.strokeText(c, p, 0); } p += ws[i] + gap; }); x.restore(); return tot * k; }
  /* 沿圆排字。mid：正中的角度；flip：下半圈，字头朝里 */
  function arc(x, s, cx, cy, r, mid, span, fs, font, o = {}) { const cs = [...String(s)]; x.save(); x.font = `${o.wt || 700} ${fs}px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle'; let ws = cs.map(c => x.measureText(c).width / r), sum = ws.reduce((a, b) => a + b, 0), k = Math.min(1, span / sum), gap = cs.length > 1 ? cl((span - sum) / (cs.length - 1), 0, fs * (o.gap == null ? .42 : o.gap) / r) : 0; if (k < 1) ws = ws.map(v => v * k); const tot = ws.reduce((a, b) => a + b, 0) + gap * (cs.length - 1), d = o.flip ? -1 : 1; let a = mid - d * tot / 2; cs.forEach((c, i) => { const b = a + d * ws[i] / 2; x.save(); x.translate(cx + Math.cos(b) * r, cy + Math.sin(b) * r); x.rotate(b + (o.flip ? -1 : 1) * Math.PI / 2); x.scale(k, k < 1 ? Math.max(.8, k) : 1); x.fillText(c, 0, fs * .04); if (font === SERIF) { x.lineWidth = fs * .024; x.strokeText(c, 0, fs * .04); } x.restore(); a += d * (ws[i] + gap); }); x.restore(); return tot; }
  /* 这条路线自己的形状，放进以 cx,cy 为中心的 w×h */
  function fit(T, cx, cy, w, h_) { const S = T.stops, X = S.map(s => s.x), Y = S.map(s => s.y), a = Math.min(...X), b = Math.max(...X), c = Math.min(...Y), d = Math.max(...Y), k = Math.min(w / Math.max(1e-6, b - a), h_ / Math.max(1e-6, d - c)); return S.map(s => [cx + (s.x - (a + b) / 2) * k, cy + (s.y - (c + d) / 2) * k]); }
  function way(x, P, m) { x.beginPath(); x.moveTo(...P[0]); if (m === 'metro') { for (let i = 1; i < P.length; i++) { const [a, b] = P[i - 1], [c, d] = P[i], dx = c - a, dy = d - b, m_ = Math.min(Math.abs(dx), Math.abs(dy)); if (Math.abs(dx) > Math.abs(dy)) x.lineTo(c - Math.sign(dx) * m_, b); else x.lineTo(a, d - Math.sign(dy) * m_); x.lineTo(c, d); } } else if (m === 'star') P.forEach(p => x.lineTo(...p)); else for (let i = 0; i < P.length - 1; i++) { const a = P[i - 1] || P[i], b = P[i], c = P[i + 1], d = P[i + 2] || c, k = 1 / 6; x.bezierCurveTo(b[0] + (c[0] - a[0]) * k, b[1] + (c[1] - a[1]) * k, c[0] - (d[0] - b[0]) * k, c[1] - (d[1] - b[1]) * k, c[0], c[1]); } }
  const dot = (x, p, r) => { x.beginPath(); x.arc(p[0], p[1], r, 0, TAU); x.fill(); }, ring = (x, cx, cy, r, w) => { x.lineWidth = w; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.stroke(); }, wipe = (x, f) => { x.save(); x.globalCompositeOperation = 'destination-out'; f(); x.restore(); };
  const poly = (x, P) => { x.beginPath(); P.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.closePath(); }, ngon = (cx, cy, r, n, a0 = 0) => Array.from({length: n}, (_, i) => [cx + Math.cos(a0 + i / n * TAU) * r, cy + Math.sin(a0 + i / n * TAU) * r]), box = (x, a, b, w, h_, r) => { x.beginPath(); x.roundRect ? x.roundRect(a, b, w, h_, r) : x.rect(a, b, w, h_); };
  /* 路线：线粗、站点圈。起点空心，终点实心带圈 */
  function route(x, T, cx, cy, w, h_, k = 1, m = '') { const P = fit(T, cx, cy, w, h_), n = P.length, near = Math.min(...P.slice(1).map((p, i) => Math.hypot(p[0] - P[i][0], p[1] - P[i][1]))), q = Math.min(k, near / 64); x.lineJoin = x.lineCap = 'round'; x.lineWidth = 21 * k; way(x, P, m); x.stroke(); P.forEach((p, i) => { const e = i === n - 1, r = (e ? 37 * k : i ? 23 * q : 31 * k); wipe(x, () => dot(x, p, r + 5 * k)); dot(x, p, r); if (e) wipe(x, () => ring(x, p[0], p[1], r * .66, 7 * k)); else wipe(x, () => dot(x, p, r * (i ? .4 : .5))); }); }
  /* 从路线自己长出来的一圈圈水纹，越远越细越稀；area 画出能铺到的地方 */
  function ripple(x, T, cx, cy, w, h_, area, m = '', o = {}) { const P = fit(T, cx, cy, w, h_), n = Math.ceil(x.canvas.width), c = cv(n), y = c.getContext('2d'); y.setTransform(x.getTransform()); y.lineJoin = y.lineCap = m === 'metro' ? 'miter' : 'round'; const D = []; for (let d = o.from || 46, g = o.gap || 21; d < 560; d += g, g *= 1.13) D.push([d, Math.max(3, (o.w || 7.5) - D.length * .45)]); for (const [d, t] of D.reverse()) { y.globalCompositeOperation = 'source-over'; y.lineWidth = 2 * d + t; way(y, P, m); y.stroke(); y.globalCompositeOperation = 'destination-out'; y.lineWidth = 2 * d - t; way(y, P, m); y.stroke(); } x.save(); x.beginPath(); area(); x.clip(); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(c, 0, 0); x.restore(); }
  const day = T => T.date.split('.');

  const seg_ = (x, a, r0, r1) => { x.beginPath(); x.moveTo(500 + Math.cos(a) * r0, 500 + Math.sin(a) * r0); x.lineTo(500 + Math.cos(a) * r1, 500 + Math.sin(a) * r1); x.stroke(); };
  const star = (x, cx, cy, r, n = 4, k = .16) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i / n * Math.PI, R = i % 2 ? r * k * 1.4 : r; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * R, cy + Math.sin(a) * R); } x.closePath(); x.fill(); };
  /* 星空：经纬线、散星，路线连成星座，每一站一颗星，越往后越亮 */
  function sky(x, T, cx, cy, w, h_, k, q, area, o) { x.save(); x.beginPath(); area(); x.clip(); for (let i = 1; i < 6; i++) ring(x, o[0], o[1], i * 92, 4); x.lineWidth = 4; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + .13; x.beginPath(); x.moveTo(o[0] + Math.cos(a) * 46, o[1] + Math.sin(a) * 46); x.lineTo(o[0] + Math.cos(a) * 700, o[1] + Math.sin(a) * 700); x.stroke(); } const P = fit(T, cx, cy, w, h_), n = P.length; for (let i = 0; i < 90; i++) { const a = cx + (q() - .5) * 760, b = cy + (q() - .5) * 760, r = 3 + q() * q() * 9; if (P.some(p => Math.hypot(p[0] - a, p[1] - b) < 62)) continue; wipe(x, () => dot(x, [a, b], r + 7)); r > 8 ? star(x, a, b, r * 2.3) : dot(x, [a, b], r); } x.restore(); wipe(x, () => { x.lineJoin = x.lineCap = 'round'; x.lineWidth = 50 * k; way(x, P, 'star'); x.stroke(); P.forEach(p => dot(x, p, 46 * k)); }); x.lineWidth = 10 * k; way(x, P, 'star'); x.stroke(); P.forEach((p, i) => { const e = i === n - 1, r = (e ? 74 : 38 + 14 * ((i * 7 + 3) % 5) / 4) * k; wipe(x, () => dot(x, p, r * .52)); star(x, p[0], p[1], r); if (e) { x.save(); x.translate(p[0], p[1]); x.rotate(Math.PI / 4); star(x, 0, 0, r * .56); x.restore(); } dot(x, p, r * .2); }); }
  /* 字模上连着的筋：每个字竖着断一道 */
  const cuts = (x, cx, cy, w, fs, n) => wipe(x, () => { const g = n > 1 ? cl((w - n * fs) / (n - 1), 0, fs * .13) : 0, k = Math.min(1, w / (n * fs)), t = (n * fs + g * (n - 1)) * k; for (let i = 0; i < n; i++) { const a = cx - t / 2 + (i * (fs + g) + fs * (i % 2 ? .66 : .32)) * k; x.fillRect(a - fs * .02, cy - fs * .6, fs * .04, fs * 1.2); } });
  const bars = (x, q, a, b, w, h_) => { let p = 0; while (p < w - 26) { const t = 7 + Math.floor(q() * 3) * 8; x.fillRect(a + p, b, t, h_); p += t + 8 + Math.floor(q() * 3) * 7; } x.fillRect(a + w - 14, b, 14, h_); };

  const ART = {
    paper: [
      /* 邮政日戳 */
      (x, T) => { ring(x, 500, 500, 455, 26); ring(x, 500, 500, 288, 10); arc(x, T.city, 500, 500, 372, -Math.PI / 2, 2.7, 138, SERIF, {wt: 900}); arc(x, T.name, 500, 500, 374, Math.PI / 2, 2.0, 88, SERIF, {wt: 900, flip: 1, gap: .3}); [0, Math.PI].forEach(a => dot(x, [500 + Math.cos(a) * 374, 500 + Math.sin(a) * 374], 17)); const R_ = [500, 400, 330, 270]; ripple(x, T, ...R_, () => x.arc(500, 500, 283, 0, TAU)); route(x, T, ...R_, .84); const y = 640; wipe(x, () => x.fillRect(236, y - 62, 528, 124)); x.fillRect(240, y - 62, 520, 11); x.fillRect(240, y + 51, 520, 11); line(x, T.date, 500, y, 400, 108, NUM, {gap: .1}); },
      /* 八角票据戳 */
      (x, T) => { const o = r => ngon(500, 500, r, 8, Math.PI / 8); x.lineJoin = 'miter'; x.lineWidth = 26; poly(x, o(488)); x.stroke(); x.lineWidth = 8; poly(x, o(446)); x.stroke(); const R_ = [500, 500, 600, 290]; x.save(); poly(x, o(440)); x.clip(); ripple(x, T, ...R_, () => x.rect(80, 318, 840, 372)); x.restore(); route(x, T, ...R_, .92); line(x, T.city, 500, 212, 470, 166, SERIF, {wt: 900, gap: .14}); x.fillRect(92, 308, 816, 10); x.save(); poly(x, o(500)); x.clip(); x.fillRect(20, 690, 960, 110); x.restore(); wipe(x, () => line(x, T.date, 500, 745, 560, 108, NUM, {gap: .16})); line(x, T.name, 500, 853, 352, 74, SERIF, {wt: 900, gap: .2}); },
      /* 竖排骑缝票戳 */
      (x, T) => { const fr = () => box(x, 62, 142, 876, 716, 26); x.save(); fr(); x.clip(); x.fillRect(62, 142, 250, 716); x.restore(); const R_ = [628, 414, 470, 390]; ripple(x, T, ...R_, () => x.rect(340, 142, 598, 524)); route(x, T, ...R_, 1.05); fr(); x.lineWidth = 24; x.stroke(); const cs = [...T.city].slice(0, 8), two = cs.length > 5, rows = two ? Math.ceil(cs.length / 2) : cs.length, fs = Math.min(two ? 112 : 176, 640 / rows * .94); wipe(x, () => { x.font = `900 ${fs}px ${SERIF}`; x.textAlign = 'center'; x.textBaseline = 'middle'; cs.forEach((c, i) => { const col = two ? (i < rows ? 1 : 0) : .5, j = two ? i % rows : i; x.fillText(c, 187 + (col - .5) * 116, 500 + (j - (rows - 1) / 2) * 660 / rows + fs * .04); }); for (let i = 0; i < 13; i++) dot(x, [326, 162 + i * 56.4], 12); x.fillRect(344, 668, 580, 176); }); x.fillRect(344, 664, 582, 10); line(x, T.date, 632, 728, 500, 100, NUM, {gap: .12}); line(x, T.name, 632, 806, 470, 62, SERIF, {wt: 900, gap: .3}); },
      /* 花边风景戳 */
      (x, T) => { const n = 34; x.beginPath(); for (let i = 0; i <= 720; i++) { const a = i / 720 * TAU, r = 456 + 22 * Math.abs(Math.sin(a * n / 2)); x[i ? 'lineTo' : 'moveTo'](500 + Math.cos(a) * r, 500 + Math.sin(a) * r); } x.closePath(); x.lineWidth = 20; x.stroke(); ring(x, 500, 500, 420, 9); const R_ = [500, 492, 520, 330]; ripple(x, T, ...R_, () => { const a = Math.asin(192 / 415); x.arc(500, 500, 415, Math.PI - Math.asin(190 / 415), Math.PI + Math.asin(165 / 415)); x.arc(500, 500, 415, -Math.asin(165 / 415), a); x.closePath(); }); wipe(x, () => { x.lineWidth = 170; x.lineCap = 'butt'; x.beginPath(); x.arc(500, 500, 330, -2.45, -.69); x.stroke(); }); route(x, T, ...R_, 1); ring(x, 500, 500, 420, 9); arc(x, T.city, 500, 500, 332, -Math.PI / 2, 1.72, 142, SERIF, {wt: 900}); x.fillRect(120, 690, 760, 9); line(x, T.date, 500, 752, 440, 100, NUM, {gap: .1}); line(x, T.name, 500, 842, 330, 66, SERIF, {wt: 900, gap: .2}); }],
    stardust: [
      /* 星图圆盘 */
      (x, T, q) => { ring(x, 500, 500, 470, 15); ring(x, 500, 500, 424, 6); for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, r = i % 6 ? 444 : 424; x.lineWidth = i % 6 ? 5 : 9; seg_(x, a, r, 466); } ring(x, 500, 500, 292, 11); sky(x, T, 500, 478, 330, 380, 1, q, () => x.arc(500, 500, 290, 0, TAU), [500, 500]); arc(x, T.city, 500, 500, 362, -Math.PI / 2, 2.2, 104, SERIF, {wt: 900, gap: .6}); arc(x, T.date, 500, 500, 362, Math.PI / 2, 1.5, 80, NUM, {flip: 1, gap: .16}); [2.72, .42].forEach(a => star(x, 500 + Math.cos(a) * 360, 500 + Math.sin(a) * 360, 34)); wipe(x, () => { x.beginPath(); const w = Math.min(420, [...T.name].length * 66 + 40); x.fillRect(500 - w / 2, 678, w, 80); }); line(x, T.name, 500, 716, 400, 62, SERIF, {wt: 900, gap: .1}); },
      /* 新月 */
      (x, T, q) => { x.beginPath(); x.arc(500, 500, 472, 0, TAU); x.fill(); wipe(x, () => dot(x, [590, 500], 372)); ring(x, 500, 500, 464, 14); wipe(x, () => arc(x, T.city, 500, 500, 380, -Math.PI, 1.7, 124, SERIF, {wt: 900})); ring(x, 590, 500, 352, 6); sky(x, T, 590, 440, 420, 400, 1.1, q, () => x.arc(590, 500, 346, 0, TAU), [590, 500]); wipe(x, () => { x.beginPath(); x.arc(590, 500, 352, Math.asin(172 / 352), Math.PI - Math.asin(172 / 352)); x.fill(); }); line(x, T.date, 590, 722, 390, 86, NUM, {gap: .1}); line(x, T.name, 590, 797, 290, 56, SERIF, {wt: 900, gap: .16}); },
      /* 拱窗 */
      (x, T, q) => { const W = (g, b) => { x.beginPath(); x.moveTo(170 + g, b); x.lineTo(170 + g, 372); x.arc(500, 372, 330 - g, Math.PI, 0); x.lineTo(830 - g, b); x.closePath(); }; W(0, 968); x.lineWidth = 18; x.stroke(); for (let i = 0; i <= 36; i++) { const a = Math.PI + i / 36 * Math.PI; x.lineWidth = i % 3 ? 5 : 11; x.beginPath(); x.moveTo(500 + Math.cos(a) * (i % 3 ? 300 : 286), 372 + Math.sin(a) * (i % 3 ? 300 : 286)); x.lineTo(500 + Math.cos(a) * 324, 372 + Math.sin(a) * 324); x.stroke(); } sky(x, T, 500, 392, 380, 440, 1.05, q, () => { x.moveTo(200, 680); x.lineTo(200, 372); x.arc(500, 372, 278, Math.PI, 0); x.lineTo(800, 680); }, [500, 680]); x.fillRect(170, 680, 660, 140); wipe(x, () => line(x, T.city, 500, 752, 560, 124, SERIF, {wt: 900, gap: .34})); line(x, T.date, 500, 868, 420, 62, NUM, {gap: .3}); line(x, T.name, 500, 926, 480, 50, SERIF, {wt: 900, gap: .36}); }],
    survival: [
      /* 喷漆圆字模 */
      (x, T, q) => { ring(x, 500, 500, 440, 44); route(x, T, 500, 318, 420, 296, 1.1, 'metro'); line(x, T.city, 500, 616, 680, 172, HEI, {wt: 900, gap: .16}); line(x, T.date, 500, 744, 430, 88, NUM, {gap: .1}); line(x, T.name, 500, 830, 360, 64, HEI, {wt: 900, gap: .2}); wipe(x, () => { x.lineWidth = 30; [.3, 1.18, 1.96, 2.84, 3.8, 5.6].forEach(a => seg_(x, a, 405, 475)); }); cuts(x, 500, 616, 680, 172, [...T.city].length); },
      /* 箱子上的方字模 */
      (x, T, q) => { const L = 200, w = 40; [[70, 110, 1, 1], [930, 110, -1, 1], [70, 890, 1, -1], [930, 890, -1, -1]].forEach(([a, b, c, d]) => { x.fillRect(Math.min(a, a + c * L), Math.min(b, b + d * w), L, w); x.fillRect(Math.min(a, a + c * w), Math.min(b, b + d * L), w, L); }); line(x, T.city, 500, 270, 720, 204, HEI, {wt: 900, gap: .1}); cuts(x, 500, 270, 720, 204, [...T.city].length); route(x, T, 296, 632, 300, 330, 1.15, 'metro'); line(x, T.date, 690, 530, 420, 118, NUM, {gap: .04}); line(x, T.name, 690, 650, 410, 84, HEI, {wt: 900, gap: .1}); x.save(); x.beginPath(); x.rect(490, 728, 392, 62); x.clip(); for (let i = -2; i < 12; i++) { poly(x, [[490 + i * 62, 790], [520 + i * 62, 790], [566 + i * 62, 728], [536 + i * 62, 728]]); x.fill(); } x.restore(); },
      /* 检疫关卡的长圆章 */
      (x, T, q) => { const el = (a, b, w) => { x.lineWidth = w; x.beginPath(); x.ellipse(500, 500, a, b, 0, 0, TAU); x.stroke(); }; el(478, 372, 30); el(434, 328, 9); const R_ = [500, 366, 380, 232]; ripple(x, T, ...R_, () => x.ellipse(500, 500, 428, 322, 0, Math.PI, TAU), 'metro', {w: 9, gap: 26}); route(x, T, ...R_, .95, 'metro'); x.fillRect(48, 520, 904, 146); wipe(x, () => { x.fillRect(48, 512, 904, 10); line(x, T.city, 500, 596, 620, 134, HEI, {wt: 900, gap: .3}); }); line(x, T.date, 500, 713, 420, 80, NUM, {gap: .1}); line(x, T.name, 500, 777, 300, 46, HEI, {wt: 900, gap: .2}); }],
    cyber: [
      /* 检票戳：切角票面、条码 */
      (x, T, q) => { const P = [[60, 150], [830, 150], [940, 260], [940, 850], [170, 850], [60, 740]]; poly(x, P); x.lineWidth = 24; x.stroke(); route(x, T, 268, 500, 270, 520, 1.15, 'metro'); line(x, T.city, 672, 306, 450, 168, TECH, {gap: .1}); x.fillRect(470, 410, 412, 14); line(x, T.date, 672, 486, 420, 98, NUM, {gap: .06}); line(x, T.name, 672, 584, 410, 74, TECH, {gap: .16}); bars(x, q, 470, 650, 412, 134); },
      /* 闸机圆戳：一圈刻度，走过几站亮几段 */
      (x, T, q) => { const n = T.stops.length, m = n * 5; for (let i = 0; i < m; i++) { const a = -Math.PI / 2 + i / m * TAU, b = a + TAU / m * .62; x.lineWidth = i % 5 ? 34 : 74; x.lineCap = 'butt'; x.beginPath(); x.arc(500, 500, i % 5 ? 456 : 436, a, b); x.stroke(); } const R_ = [500, 356, 400, 250]; ripple(x, T, ...R_, () => x.arc(500, 500, 370, Math.PI - .1, .1), 'metro', {w: 7, gap: 27, from: 52}); ring(x, 500, 500, 378, 9); route(x, T, ...R_, .95, 'metro'); x.save(); x.beginPath(); x.arc(500, 500, 378, 0, TAU); x.clip(); x.fillRect(100, 536, 800, 158); wipe(x, () => line(x, T.city, 500, 618, 540, 142, TECH, {gap: .3})); x.restore(); line(x, T.date, 500, 748, 400, 90, NUM, {gap: .08}); line(x, T.name, 500, 822, 270, 54, TECH, {gap: .1}); },
      /* 反白票块：左边一列票孔 */
      (x, T, q) => { box(x, 60, 120, 880, 760, 10); x.fill(); wipe(x, () => { for (let i = 0; i < 9; i++) x.fillRect(92, 154 + i * 79, 46, 44); line(x, T.city, 545, 262, 700, 208, TECH, {gap: .16}); x.fillRect(190, 392, 710, 12); line(x, T.date, 690, 484, 420, 106, NUM, {gap: .05}); line(x, T.name, 690, 588, 410, 74, TECH, {gap: .14}); bars(x, q, 484, 660, 414, 170); const c = cv(x.canvas.width), y = c.getContext('2d'); y.setTransform(x.getTransform()); y.fillStyle = y.strokeStyle = '#000'; route(y, T, 322, 634, 220, 390, 1.05, 'metro'); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(c, 0, 0); }); }]
  };

  /* ---------- 上墨 ---------- */
  function blur(a, n, r) { if (r < 1) return a; const b = new Float32Array(a.length), w = 2 * r + 1; let s = a; for (let q = 0; q < 2; q++) { const t = new Float32Array(a.length); for (let y = 0; y < n; y++) { let v = 0, o = y * n; for (let x = -r; x <= r; x++) v += s[o + cl(x, 0, n - 1)]; for (let x = 0; x < n; x++) { b[o + x] = v / w; v += s[o + Math.min(n - 1, x + r + 1)] - s[o + Math.max(0, x - r)]; } } for (let x = 0; x < n; x++) { let v = 0; for (let y = -r; y <= r; y++) v += b[cl(y, 0, n - 1) * n + x]; for (let y = 0; y < n; y++) { t[y * n + x] = v / w; v += b[Math.min(n - 1, y + r + 1) * n + x] - b[Math.max(0, y - r) * n + x]; } } s = t; } return s; }
  const INK = {
    /* 橡皮印：边上挤出一圈深的，里面发花，一侧按得轻，几处没沾上 */
    paper(A, n, C, sd, put_, worn = 0) { const wht = lum(C) > .8 ? .2 : 1, k = 360 / n, B = blur(A, n, Math.max(1, Math.round(n / 420))), D = blur(A, n, Math.max(2, Math.round(n / 110))), q = rnd(sd), an = q() * TAU, dx = Math.cos(an), dy = Math.sin(an), ox = q() * 90, oy = q() * 90, holes = Array.from({length: 5}, () => { const a = q() * TAU, r = (.41 + q() * .08) * n; return [n / 2 + Math.cos(a) * r, n / 2 + Math.sin(a) * r, (.018 + q() * .03) * n]; });
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x * k, Y = y * k, wx = (ns(X * .16 + ox, Y * .16) - .5) * 1.25 / k, wy = (ns(X * .16, Y * .16 + oy) - .5) * 1.25 / k, i = cl(Math.round(y + wy), 0, n - 1) * n + cl(Math.round(x + wx), 0, n - 1); if (D[i] < .02) continue;
        const fine = ns(X * 1.15 + ox, Y * 1.15), fib = ns(X * .5 + Y * .12, Y * .09 + X * .02 + oy), mid = fb(X * .055 + ox, Y * .055 + oy), side = ((x - n / 2) * dx + (y - n / 2) * dy) / n + .5; let press = .56 - worn * .5 + mid * .8 - side * .3 - .3 * sm(.6, .8, ns(X * .03 + oy, Y * .03 + ox)); for (const h_ of holes) press -= .62 * (1 - sm(h_[2] * .35, h_[2] * 1.25, Math.hypot(x - h_[0], y - h_[1]) + (mid - .5) * h_[2] * 1.6)); const e = sm(.34, .66, B[i] + (fine - .5) * .3), dry = sm(.02, .34, press - (fine * .5 + fib * .5) * .52 + .1), rim = (1 - sm(.55, .97, D[i])) * wht; let a = e * dry * cl(.36 + press * .5 + rim * .26 + (fine - .5) * .3 + (fib - .5) * .16); a += (1 - e) * sm(.12, .5, D[i]) * .1 * cl(press); if (a > .01) put_(y * n + x, C[0] * (1 - .24 * rim * press), C[1] * (1 - .3 * rim * press), C[2] * (1 - .26 * rim * press), a); } },
    /* 烫箔：边利落，箔面一道亮一道暗，细小的砂眼，边上几处没粘住 */
    stardust(A, n, C, sd, put_) { const k = 360 / n, B = blur(A, n, Math.max(1, Math.round(n / 500))), q = rnd(sd), ox = q() * 90, oy = q() * 90, ho = Array.from({length: 5}, () => { const a = q() * TAU, r = (.4 + q() * .09) * n; return [n / 2 + Math.cos(a) * r, n / 2 + Math.sin(a) * r, (.014 + q() * .026) * n]; }), hi = C.map(v => mx(v, 255, .32)), lo = C.map((v, i) => v * [.6, .54, .46][i]);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (B[i] < .02) continue; const X = x * k, Y = y * k, f = ns(X * 1.3 + ox, Y * 1.3), m = fb(X * .04 + ox, Y * .04 + oy), big = ns(X * .009 + ox, Y * .009 + oy), cr = Math.abs(ns(X * .22 + oy, Y * .22 + ox) - .5), g = Math.sin((X * .62 + Y * .78) / 360 * 17 + big * 5 + m * .9), u = cl(.5 + g * .5); let gone = sm(.88, .95, f) * .8 + (1 - sm(0, .008, cr)) * sm(.55, .68, m) * .8; for (const h_ of ho) gone += 1.2 * (1 - sm(h_[2] * .5, h_[2], Math.hypot(x - h_[0], y - h_[1]) + (f - .5) * h_[2])); const a = sm(.36, .62, B[i] + (f - .5) * .2) * cl(1 - gone), w = u * u * u; if (a > .01) put_(i, mx(lo[0], mx(C[0], hi[0], w), .25 + .75 * u), mx(lo[1], mx(C[1], hi[1], w), .25 + .75 * u), mx(lo[2], mx(C[2], hi[2], w), .25 + .75 * u), a); } },
    /* 喷漆：边是虚的，外面飘一层细点，漆厚的地方往下淌 */
    survival(A, n, C, sd, put_, kind) { if (kind === 2) return INK.paper(A, n, C, sd, put_, .12); const k = 360 / n, q = rnd(sd + 5); for (let t = 0, m = 0; t < 60 && m < 3; t++) { const x = Math.round((.14 + q() * .72) * n), y0 = Math.round((.25 + q() * .6) * n); if (A[y0 * n + x] < .9) continue; let y = y0; while (y < n - 1 && A[y * n + x] > .9) y++; if (y - y0 < n * .012) continue; const L = (.03 + q() * .075) * n, w = (.0032 + q() * .003) * n; for (let j = 0; j < L && y + j < n; j++) for (let i = -4; i <= 4; i++) { const r = w * (1.15 - .5 * j / L) + (j > L - w * 3 ? w * .7 : 0), v = cl(r - Math.abs(i) + .5), z = (y + j) * n + cl(x + i, 0, n - 1); if (v > A[z]) A[z] = v; } m++; }
      const B = blur(A, n, Math.max(1, Math.round(n / 260))), H = blur(A, n, Math.max(3, Math.round(n / 24))), ox = q() * 90, oy = q() * 90; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (H[i] < .008 && B[i] < .01) continue; const X = x * k, Y = y * k, f = ns(X * 1.6 + ox, Y * 1.6), g = ns(X * .8 + oy, Y * .8 + ox), m = fb(X * .035 + ox, Y * .035 + oy), wall = ns(X * .34, Y * .34 + ox), in_ = sm(.22, .72, B[i] + (f - .5) * .34) * cl(.62 + m * .62 - .75 * sm(.74, .9, wall) * sm(.35, .6, m)), sp = sm(.0, .03, f * .55 + g * .45 - (.86 - H[i] * .3)) * .7, haze = H[i] * .16 * (.6 + f * .8), a = Math.max(in_, sp * cl(H[i] * 3), haze), d = .84 + .3 * m; if (a > .012) put_(i, cl(C[0] * d, 0, 255), cl(C[1] * d, 0, 255), cl(C[2] * d, 0, 255), a); } },
    /* 针点：一格一格打上去，针头有几根发虚，走到后面墨淡 */
    cyber(A, n, C, sd, put_) { const N = 190, c = n / N, q = rnd(sd + 9), dead = Array.from({length: N}, () => q() < .03 ? .4 + q() * .3 : 1), cov = new Float32Array(N * N), ct = new Float32Array(N * N); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = Math.floor(y / c) * N + Math.floor(x / c); cov[i] += A[y * n + x]; ct[i]++; } for (let i = 0; i < cov.length; i++) cov[i] /= ct[i] || 1; const side = q() > .5 ? 1 : -1; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const j = Math.floor(y / c), i = Math.floor(x / c), v = cov[j * N + i]; if (v < .3) continue; const g = ns(i * .9 + 3, j * .9), m = fb(i * .07 + sd % 50, j * .07), dx = (x + .5) / c - i - .5 + (g - .5) * .14, dy = (y + .5) / c - j - .5, r = (.36 + .3 * sm(.3, .85, v)) * (.86 + g * .28), fa = cl(1 - (.5 + side * (i / N - .5)) * .3 + (m - .5) * .6, .45, 1) * dead[j], a = c < 2 ? sm(.3, .7, v) * fa : cl((r - Math.hypot(dx, dy)) * c + .5) * fa; if (a > .01) { const l = lum(C) > .8 ? 1 : 1 - .18 * g; put_(y * n + x, C[0] * l, C[1] * l, C[2] * l, a); } } }
  };
  const bent = T => ((T.seed >>> 7) % 1000 / 1000 - .5) * .16, kindOf = (T, o, L) => o && o.kind != null ? o.kind % L.length : FIN.hash(T.city) % L.length;
  const whole = T => T.city ? T : {...T, city: T.name, name: ''};   /* 没写城市：大字就用路线名 */
  async function print(T, o = {}) { T = whole(T);
    const lk = ART[T.look] ? T.look : 'paper', L = ART[lk], n = Math.round(o.px || 360), c = cv(n), x = c.getContext('2d', {willReadFrequently: true}); try { await Promise.race([Promise.all([SERIF, BRUSH, TECH].map(f => document.fonts.load('700 40px ' + f, T.city + T.name + T.date))), new Promise(r => setTimeout(r, 1200))]); } catch (e) {}
    x.save(); x.scale(n / 1000, n / 1000); x.translate(500, 500); x.rotate(bent(T)); x.scale(.95, .95); x.translate(-500, -500); x.fillStyle = x.strokeStyle = '#000'; const kd = kindOf(T, o, L); L[kd](x, T, rnd(T.seed)); x.restore();
    const im = x.getImageData(0, 0, n, n), d = im.data, A = new Float32Array(n * n); for (let i = 0; i < A.length; i++) A[i] = d[i * 4 + 3] / 255; d.fill(0); INK[lk](A, n, rgb(o.color || ink(T)), T.seed, (i, r, g, b, a) => { i *= 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = cl(a) * 255; }, lk === 'paper' ? 0 : kd); x.putImageData(im, 0, 0); return c;
  }

  /* ---------- 印章：算一次光影 ---------- */
  const TL = 24 * Math.PI / 180, SA = Math.sin(TL), CA = Math.cos(TL), LG = (() => { const v = [-.52, -.5, .74], l = Math.hypot(...v); return v.map(a => a / l); })();
  /* 车出来的形状：给一串 [半径, 高]，得到 (半径, 高) 平面上的距离场 */
  function lathe(P) { const q = []; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], hard = b[2] || c[2]; for (let j = 0; j < (hard ? 1 : 7); j++) { const t = j / 7, f = m => hard ? b[m] : .5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t); q.push([Math.max(0, f(0)), f(1)]); } } q.push(P[P.length - 1].slice(0, 2));
    const z0 = P[0][1] - 6, z1 = P[P.length - 1][1] + 14, R = Math.max(...P.map(p => p[0])) + 14, W = Math.ceil(R) + 2, H = Math.ceil(z1 - z0) + 2, G = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let m = 1e9, ins = false; const z = z0 + j; for (let k = 0; k < q.length - 1; k++) { const [ax, ay] = q[k], [bx, by] = q[k + 1], ex = bx - ax, ey = by - ay, u = cl(((i - ax) * ex + (z - ay) * ey) / (ex * ex + ey * ey + 1e-9)), D = (i - ax - ex * u) ** 2 + (z - ay - ey * u) ** 2; if (D < m) m = D; if ((ay > z) !== (by > z) && i < ax + (z - ay) / (by - ay) * ex) ins = !ins; } G[j * W + i] = (ins ? -1 : 1) * Math.sqrt(m); }
    return (x, y, z) => { const r = Math.hypot(x, y); let i = r, j = z - z0, o = 0; if (i > W - 2) { o += i - W + 2; i = W - 2.001; } if (j < 0) { o -= j; j = 0; } if (j > H - 2) { o += j - H + 2; j = H - 2.001; } const a = i | 0, b = j | 0, u = i - a, v = j - b, p = b * W + a, s = G[p] + (G[p + 1] - G[p]) * u, t = G[p + W] + (G[p + W + 1] - G[p + W]) * u; return s + (t - s) * v + o * .8; }; }
  const FOOT = {arch: (w, b) => (x, y) => { const c = w - b; return y < c ? Math.hypot(x, y - c) - w : Math.max(Math.abs(x) - w, y - b); }, oval: (a, b) => (x, y) => { const k0 = Math.hypot(x / a, y / b), k1 = Math.hypot(x / a / a, y / b / b); return k1 < 1e-6 ? -b : k0 * (k0 - 1) / k1; }, cham: (w, h_, c) => (x, y) => Math.max(Math.abs(x) - w, Math.abs(y) - h_, ((x * y < 0 ? 1 : -1) * (Math.abs(x) + Math.abs(y)) - (w + h_ - c)) * .7071), round: r => (x, y) => Math.hypot(x, y) - r, oct: r => (x, y) => { x = Math.abs(x); y = Math.abs(y); return Math.max(x, y, (x + y) * .70711) - r * .93; }, rect: (w, h_, c) => (x, y) => { const a = Math.abs(x) - w + c, b = Math.abs(y) - h_ + c; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - c; }};
  const slab = (f, z0, z1, r) => (x, y, z) => { const a = f(x, y) + r, b = Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2 + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };
  /* 屋里的光：左上一扇窗，右边一条反光，下面是纸 */
  const env = (x, y, z) => { if (z <= .02) return .16 + .3 * cl(-z); const a = x / (z + .25), b = y / (z + .25), win = sm(-1.02, -.86, a) * (1 - sm(-.34, -.2, a)) * sm(-1.05, -.9, b) * (1 - sm(-.3, -.16, b)) * (1 - .55 * (1 - sm(.015, .05, Math.abs(a + .6)))) , str = sm(.62, .8, a) * (1 - sm(1.05, 1.3, a)) * (1 - sm(.5, 1, Math.abs(b))); return .1 + .3 * z * z + win * 2.5 + str * .7; };
  /* parts: [{d: 距离函数, box:[x0,y0,x1,y1], mat(p, n, v) → {c, s 光泽, m 金属, e 自发光, r 粗糙}}]，一件一张图 */
  function bake(parts, Q) { const all = (x, y, z) => { let m = 1e9; for (const p of parts) { const v = p.d(x, y, z); if (v < m) m = v; } return m; };
    return parts.map(P => { const [x0, y0, x1, y1] = P.box, W = Math.ceil((x1 - x0) * Q), H = Math.ceil((y1 - y0) * Q), c = cv(W, H), g = c.getContext('2d'), im = g.createImageData(W, H), D = im.data, d = P.d, px = 1 / Q; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const sx = x0 + (i + .5) * px, sy = y0 + (j + .5) * px; let X = sx, Y = sy * CA + SA * 170, Z = -sy * SA + CA * 170, t = 0, best = 1e9, bt = 0, hit = 0; for (let s = 0; s < 70 && t < 260; s++) { const v = d(X, Y - SA * t, Z - CA * t); if (v < best) { best = v; bt = t; } if (v < .03) { hit = 1; break; } t += Math.max(v * .9, .04); } const al = hit ? 1 : 1 - best / px; if (al <= 0) continue; t = hit ? t : bt; Y -= SA * t; Z -= CA * t; const e = .6; let nx = d(X + e, Y, Z) - d(X - e, Y, Z), ny = d(X, Y + e, Z) - d(X, Y - e, Z), nz = d(X, Y, Z + e) - d(X, Y, Z - e), l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        const M = P.mat([X, Y, Z], [nx, ny, nz]); if (M.n) { nx += M.n[0]; ny += M.n[1]; nz += M.n[2] || 0; l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; }
        let sh = 1; { let u = 2.5; for (let s = 0; s < 14 && u < 70; s++) { const v = all(X + nx + LG[0] * u, Y + ny + LG[1] * u, Z + nz + LG[2] * u); sh = Math.min(sh, 5 * v / u); if (sh <= 0) { sh = 0; break; } u += Math.max(v, 2); } } let ao = 0; for (const u of [2, 6, 13]) ao += cl((u - all(X + nx * u, Y + ny * u, Z + nz * u)) / u) * .33; ao = 1 - ao * .85;
        const df = Math.max(0, nx * LG[0] + ny * LG[1] + nz * LG[2]) * mx(.12, 1, sh), vn = ny * SA + nz * CA, f = Math.pow(1 - cl(vn), 4), rx = 2 * vn * nx, ry = 2 * vn * ny - SA, rz = 2 * vn * nz - CA, en = env(rx, ry, rz) * mx(.35, 1, sh) * ao, amb = (.2 + .16 * nz) * ao, hx = LG[0], hy = LG[1] + SA, hz = LG[2] + CA, hl = Math.hypot(hx, hy, hz), sp = Math.pow(cl((nx * hx + ny * hy + nz * hz) / hl), M.p || 40) * sh, o = (j * W + i) * 4; for (let k = 0; k < 3; k++) { const b = M.c[k] / 255, lin = b * b; let v = M.m ? lin * (en * 1.5 + df * .5 + amb * .5) * M.m + lin * (df * .9 + amb) * (1 - M.m) : lin * (df * 1.25 + amb); v += (M.s || 0) * (en * (.045 + .6 * f) + sp * .55) + (M.e ? M.e[k] / 255 : 0); v = v / (1 + v * .28); D[o + k] = 255 * Math.sqrt(cl(v)); } D[o + 3] = 255 * cl(al); } g.putImageData(im, 0, 0); return {c, x: x0, y: y0, w: W / Q, h: H / Q, z: P.z, q: P}; }); }
  const wood = (a, b, sc = 1) => p => { const wx = p[0] + 7 + (ns(p[2] * .05 + 3, p[0] * .04) - .5) * 9, wy = p[1] - 11 + (ns(p[2] * .05, p[1] * .04 + 8) - .5) * 9, r = Math.hypot(wx, wy) * .3 * sc + p[2] * .012 + (ns(wx * .2, wy * .2) - .5) * .7, t = r - Math.floor(r), g = Math.pow(t, 2.2), an = Math.atan2(wy, wx) * 26, po = ns(an, p[2] * .11 + r * 2), k = cl(g * (.3 + .3 * ns(r * 2.3, 4)) + (po - .5) * .55 + .16); return [mx(a[0], b[0], k), mx(a[1], b[1], k), mx(a[2], b[2], k)]; };
  const brass = (c, p, k = 10) => { const a = ns(p[0] * .5, p[1] * .5 + p[2]) * k - k / 2 + (ns(p[0] * .05 + 4, p[1] * .05) - .5) * 26; return c.map(v => cl(v + a, 0, 255)); };
  const footOf = (T, o) => { const L = ART[T.look] || ART.paper, k = kindOf(T, o, L); return (SHAPE[T.look] || SHAPE.paper)[k] || 'round'; }, SHAPE = {paper: ['round', 'oct', 'rect', 'round'], stardust: ['round', 'round', 'arch'], survival: ['round', 'rect', 'oval'], cyber: ['cham', 'round', 'rect']}, foot = (s, g = 0) => s === 'oct' ? FOOT.oct(72 + g) : s === 'rect' ? FOOT.rect(66 + g, 57 + g, 6) : s === 'arch' ? FOOT.arch(50 + g, 68 + g) : s === 'oval' ? FOOT.oval(70 + g, 55 + g) : s === 'cham' ? FOOT.cham(66 + g, 55 + g, 15) : FOOT.round(70 + g);
  const TOOL = {
    /* 木柄邮戳：核桃木柄，黄铜箍，木座包铜边，座前一颗铜钉指着正面 */
    paper(T, s, V) { const f = foot(s), pad = slab(foot(s, -1.5), 0, 5, 1), wd = wood([132, 66, 28], [64, 26, 11], .8), hd = wood([158, 82, 36], [76, 32, 13], .8), C = rgb(ink(T)), rim = slab(foot(s, 1), 4, 9, 1.4), t1 = slab(foot(s, -1), 6, 15, 3.6), t2 = slab(foot(s, -12), 8, 22, 6.5), top = (x, y, z) => Math.min(t1(x, y, z), t2(x, y, z)), col = lathe([[0, 19, 1], [27, 19, 1], [27, 22], [24, 24, 1], [21, 25], [19.5, 28], [20, 31, 1], [0, 31, 1]]), pin = (x, y, z) => Math.hypot(x, y - (s === 'rect' ? 36 : 48), (z - (s === 'rect' ? 21.5 : 20.8)) * 1.6) - 3.4, neck = lathe([[0, 28, 1], [14, 28, 1], [13.5, 31], [10.5, 38], [10.2, 45], [13, 54, 1], [0, 54, 1]]), knob = lathe([[0, 54, 1], [13.6, 54, 1], [19.5, 61.5], [25, 70], [27.4, 80], [25.6, 90], [19.5, 98], [10, 102.4], [0, 103.6]]);
      return [{z: 0, box: [-82, -86, 82, 84], d: (x, y, z) => Math.min(pad(x, y, z), rim(x, y, z), top(x, y, z), col(x, y, z), pin(x, y, z)), mat(p) { const v = [pad, rim, top, col, pin].map(q => q(...p)), i = v.indexOf(Math.min(...v)); if (i === 0) return {c: C.map(q => q * .55), s: .5, p: 20}; if (i === 2) { const c = wd([p[2] * 1.2 + p[0] * .12, p[1] * .9 + 40, p[0] * 1.3]), w = ns(p[0] * .3, p[1] * .3) > .9 ? .8 : 1, ed = 1 + .5 * sm(-5.5, -1.2, f(p[0], p[1])) * sm(.62, .8, ns(p[0] * .12 + 5, p[1] * .12)); return {c: c.map(q => q * w * ed), s: .8, p: 50}; } return {c: brass([214, 164, 84], p), m: .92, s: .3, p: 60}; }},
        {z: 40, neck: 1, box: [-26, -56, 26, 12], d: neck, mat: p => ({c: hd(p), s: 1, p: 70})},
        {z: 80, box: [-32, -76, 32, 12], d: knob, mat: p => ({c: hd(p), s: 1.15, p: 90})}]; },
    /* 星尘：刻着度数的铜盘，三只爪托着一颗水晶球，球里是一小片夜空 */
    stardust(T, s, V) { const f = foot(s), g0 = V.acc, gold = sat(g0) > .2 ? g0.map((v, i) => mx([206, 158, 82][i], v, .3)) : lum(g0) > .5 ? [204, 178, 132] : [176, 180, 190], C = rgb(ink(T)), pad = slab(foot(s, -1.5), 0, 5, 1), low = slab(foot(s, 1), 4, 12, 2), mid_ = slab(foot(s, -15), 9, 17, 2.4), col = lathe([[0, 15, 1], [33, 15, 1], [33, 18], [29, 21.5], [22, 23, 1], [0, 23, 1]]), neck = lathe([[0, 21, 1], [17, 21, 1], [13, 25], [9, 31], [9.5, 37], [13, 42], [13, 50, 1], [0, 50, 1]]), cup = lathe([[0, 44, 1], [15, 44, 1], [16.5, 46], [12, 50], [13, 53], [21, 58], [25, 63], [25, 66, 1], [0, 66, 1]]), R = 28, cz = 84, ball = (x, y, z) => Math.hypot(x, y, z - cz) - R, claw = (x, y, z) => { const a = Math.atan2(y, x) - Math.PI / 2, st = TAU / 4, b = (Math.round(a / st) * st) + Math.PI / 2, q = Math.hypot(x, y), w = q * Math.sin(Math.atan2(y, x) - b), r = Math.hypot(q, z - cz), an = Math.atan2(z - cz, q); return Math.max(Math.hypot(r - R - .8, w) - 2.5 * (an > -.5 ? Math.max(.3, 1 - (an + .5) * .9) : 1), an - .28); }, night = V.bg.map((v, i) => lum(V.bg) > .5 ? [38, 46, 84][i] : mx(v, [30, 44, 96][i], .6));
      return [{z: 0, box: [-84, -86, 84, 84], d: (x, y, z) => Math.min(pad(x, y, z), low(x, y, z), mid_(x, y, z), col(x, y, z)), mat(p) { const v = [pad, low, mid_, col].map(q => q(...p)), i = v.indexOf(Math.min(...v)); if (!i) return {c: C.map(q => q * .5), s: .5, p: 20}; let c = brass(gold, p, 12), k = 1; const e = -f(p[0], p[1]); if (i === 1 && p[2] > 11.6) { const a = Math.atan2(p[1], p[0]) / TAU * 72, fr = Math.abs(a - Math.round(a)) * Math.hypot(p[0], p[1]) * TAU / 72, big = Math.round(a) % 6 === 0; if (e > (big ? 3.4 : 5.6) && e < 11.5 && fr < (big ? .75 : .42)) k = .3; if (Math.abs(e - 12.6) < .45) k = .42; } if (i === 2 && p[2] > 16.6) { const a = Math.atan2(p[1], p[0]) * 8, r = Math.hypot(p[0], p[1]); if (Math.abs(((a / TAU % 1) + 1) % 1 - .5) < .055 * 50 / r && r > 35) k = .5; } c = c.map(q => q * k * mx(.66, 1, sm(.2, .55, fb(p[0] * .06 + 9, p[1] * .06 + p[2] * .2)))); return {c, m: .94, s: .25, p: 60}; }},
        {z: 40, neck: 1, box: [-30, -60, 30, 14], d: neck, mat: p => ({c: brass(gold, p, 12), m: .95, s: .3, p: 60})},
        {z: 84, box: [-36, -76, 36, 16], d: (x, y, z) => Math.min(ball(x, y, z), claw(x, y, z), cup(x, y, z)), mat(p, n) { if (Math.min(claw(...p), cup(...p)) < ball(...p)) return {c: brass(gold, p, 12), m: .95, s: .3, p: 60}; const vn = cl(n[1] * SA + n[2] * CA), et = 1 / 1.5, kk = Math.sqrt(1 - et * et * (1 - vn * vn)), r = [0, 1, 2].map(i => -[0, SA, CA][i] * et + n[i] * (et * vn - kk)), L = 2 * R * -(r[0] * n[0] + r[1] * n[1] + r[2] * n[2]), b = p.map((v, i) => v + r[i] * L), cx = b[0] / R, cy = b[1] / R, cb = fb(cx * 2.6 + 5, cy * 2.6 + 9), nb = sm(.42, .78, cb), away = cl(-(n[0] * LG[0] + n[1] * LG[1]) * 1.15), ca = Math.pow(away, 2.2) * sm(.02, .5, vn) * (1 - vn * .5), e = [0, 1, 2].map(i => night[i] * (.16 + .34 * vn) + nb * mx(V.acc[i], [120, 140, 255][i], .6) * .42 * vn * vn + ca * mx(255, V.acc[i], .35) * .95); for (let s_ = 0; s_ < 2; s_++) { const S = 7 + s_ * 5, u = cx * S + 20, w = cy * S + 20, i = Math.floor(u), j = Math.floor(w), h1 = NT[(i * 37 + j * 91 + s_ * 777) & 65535], h2 = NT[(i * 53 + j * 17 + 4000) & 65535], h3 = NT[(i * 11 + j * 71 + 9000) & 65535]; if (h1 > .62) { const D = Math.hypot(u - i - .2 - h2 * .6, w - j - .2 - h3 * .6), g = (1 - sm(.02, .1 + h1 * .12, D)) * 1.5 * vn; e[0] += g * 255; e[1] += g * 250; e[2] += g * 235; } } return {c: [16, 18, 30], s: 1.7, p: 160, e}; }}]; },
    /* 末世：刷过漆又磕掉的铁座，四颗螺栓，一根螺杆，胶皮握柄上缠了一圈颜色 */
    survival(T, s, V) { const f = foot(s), C = rgb(ink(T)), pt = V.acc2.map((v, i) => mx(v * .72, [82, 92, 74][i], .5)), pad = slab(foot(s, -1.5), 0, 5, 1), low = slab(foot(s, 1), 4, 13, 1.3), bs = s === 'round' ? [[0, 1], [0, 3], [0, 5], [0, 7]].map(([, k]) => [Math.cos(k * Math.PI / 4) * 57, Math.sin(k * Math.PI / 4) * 57]) : s === 'oval' ? [[-55, 0], [55, 0], [-24, 40], [24, 40], [-24, -40], [24, -40]] : [[-55, -45], [55, -45], [-55, 45], [55, 45]], bolt = (x, y, z) => { let m = 1e9; for (const [a, b] of bs) { const X = Math.abs(x - a), Y = Math.abs(y - b), v = Math.max(Math.max(X * .866 + Y * .5, Y) - 5, Math.abs(z - 14) - 3); if (v < m) m = v; } return m; }, col = lathe([[0, 12, 1], [31, 12, 1], [31, 16, 1], [20, 16, 1], [19, 22, 1], [0, 22, 1]]), nut = (x, y, z) => { const a = Math.abs(x), b = Math.abs(y); return Math.max(Math.max(a * .866 + b * .5, b) - 15, Math.abs(z - 23) - 4.5); }, neck = lathe([[0, 26, 1], [7.5, 26, 1], [7.5, 60, 1], [0, 60, 1]]), knob = lathe([[0, 54, 1], [17, 54, 1], [24, 56], [26, 60], [25, 74], [26.5, 88], [26, 95], [21, 100], [12, 102], [0, 102.5]]);
      return [{z: 0, box: [-84, -86, 84, 84], d: (x, y, z) => Math.min(pad(x, y, z), low(x, y, z), bolt(x, y, z), col(x, y, z), nut(x, y, z)), mat(p) { const v = [pad, low, bolt, col, nut].map(q => q(...p)), i = v.indexOf(Math.min(...v)); if (!i) return {c: C.map(q => q * .5), s: .4, p: 20}; const st = brass([150, 150, 148], p, 26), ru = fb(p[0] * .09 + 3, p[1] * .09 + p[2] * .1), rust = [122, 66, 34].map(q => q * (.7 + .6 * ns(p[0] * .9, p[1] * .9))); if (i === 1) { const e = -f(p[0], p[1]), w = fb(p[0] * .1, p[1] * .1 + 20) + (ns(p[0] * .7, p[1] * .7) - .5) * .16, bare = sm(.0, .05, w - mx(.44, .74, sm(0, 9, e)) + (p[2] < 11 ? .12 : 0)), nr = 1 - sm(.03, .1, Math.abs(w - mx(.44, .74, sm(0, 9, e)))), scr = Math.abs(ns(p[0] * .05 + p[1] * .02, p[1] * .7 - p[0] * .55) - .5) < .012 ? 1 : 0, b = Math.max(bare, scr * .7), du = .8 + .4 * fb(p[0] * .05 + 30, p[1] * .05), pc = pt.map(q => q * du), c = pc.map((q, j) => mx(mx(q, rust[j], nr * .75), mx(st[j], rust[j], .35 * sm(.5, .7, ru)), b)); return {c, m: b * .8, s: .28, p: 26, n: [(ns(p[0] * .5, p[1] * .5) - .5) * .14, (ns(p[0] * .5 + 9, p[1] * .5) - .5) * .14]}; } return {c: st.map((q, j) => mx(q, rust[j], sm(.48, .72, ru) * .75)), m: .75, s: .25, p: 40}; }},
        {z: 40, neck: 1, box: [-20, -56, 20, 8], d: neck, mat: p => ({c: brass([148, 146, 142], p, 20), m: .85, s: .3, p: 50, n: [0, Math.sin(p[2] * 2.6) * .3, Math.sin(p[2] * 2.6 + .6) * .5]})},
        {z: 80, box: [-34, -78, 34, 14], d: knob, mat(p, n) { const a = Math.atan2(p[1], p[0]), side = 1 - sm(.55, .8, n[2]), r = Math.hypot(p[0], p[1]), d = fb(p[0] * .12, p[1] * .12 + p[2] * .1); if (p[2] > 64 && p[2] < 80 && side > .2) { const w = fb(a * 5, p[2] * .3); return {c: V.acc.map(q => q * (.6 + .5 * w) * (Math.abs(((p[2] + a * 1.2) % 5.4) - 2.7) < .35 ? .6 : 1)), s: .3, p: 18}; } const rib = Math.sin(a * 22), du = sm(.5, .75, d) * 34; if (n[2] > .8 && r < 13) return {c: [34 + du, 34 + du, 35 + du], s: .4, p: 14, n: [0, 0, r > 10.5 && r < 12.5 ? -.3 : 0]}; return {c: [30 + du, 30 + du * .95, 32 + du * .86], s: .55, p: 16, n: [-Math.sin(a) * rib * .42 * side, Math.cos(a) * rib * .42 * side]}; }}]; },
    /* 城市：黑色阳极氧化的底座，边上一圈灯，亚克力柱把光送上去，按钮一圈亮 */
    cyber(T, s, V) { const f = foot(s), C = rgb(ink(T)), A = V.acc, B = V.acc2, pad = slab(foot(s, -1.5), 0, 5, 1), low = slab(foot(s, 1), 4, 9, 1), led = slab(foot(s, .3), 8, 11.5, .8), top = slab(foot(s, 1), 10.5, 19, 2.2), col = lathe([[0, 18, 1], [28, 18, 1], [28, 22, 1], [25, 24, 1], [0, 24, 1]]), neck = lathe([[0, 23, 1], [15, 23, 1], [15, 62, 1], [0, 62, 1]]), knob = lathe([[0, 60, 1], [24, 60, 1], [28, 63], [29, 70], [29, 84], [27, 89], [23, 90.5], [19, 90], [10, 87.5], [0, 87]]);
      return [{z: 0, box: [-84, -86, 84, 84], d: (x, y, z) => Math.min(pad(x, y, z), low(x, y, z), led(x, y, z), top(x, y, z), col(x, y, z)), mat(p, n) { const v = [pad, low, led, top, col].map(q => q(...p)), i = v.indexOf(Math.min(...v)), r = Math.hypot(p[0], p[1]); if (!i) return {c: C.map(q => q * .5), s: .4, p: 20}; if (i === 2) return {c: B, e: B.map(q => q * 1.5 + 60), s: 0}; const g = ns(p[0] * 1.6, p[1] * 1.6) * 10, gl = Math.pow(cl(1 - (r - 24) / 30), 2) * (r > 24 ? 1 : 0), dk = [44 + g, 46 + g, 54 + g]; let e = B.map(q => q * gl * .4); if (i === 4) return {c: [92, 96, 106], m: .8, s: .4, p: 60, e: r < 27 && p[2] > 23.5 ? B.map(q => q * .5) : null}; if (i === 3 && p[2] > 18.5) { const ed = -f(p[0], p[1]), gx = p[0] + 100, gy = p[1] + 100, cut = Math.abs(ed - 7) < .55 || (r > 34 && ed > 12 && Math.abs(gx % 12 - 6) < .4 && NT[Math.floor(gx / 12) * 7 + Math.floor(gy / 24) * 131] > .5) || (r > 34 && ed > 12 && Math.abs(gy % 12 - 6) < .4 && NT[Math.floor(gy / 12) * 13 + Math.floor(gx / 24) * 71 + 500] > .55); if (cut) { const y = Math.abs(ed - 7) < .55; return {c: [20, 20, 24], s: .2, e: (y ? A : B).map(q => q * (y ? .95 : .34))}; } } return {c: dk, m: .35, s: .7, p: 34, e}; }},
        {z: 40, neck: 1, box: [-24, -58, 24, 12], d: neck, mat(p, n) { const vn = cl(n[1] * SA + n[2] * CA), u = (p[2] - 23) / 39, ln = Math.abs(((p[2] / 6.5) % 1) - .5) < .1 ? 1.5 : 1; return {c: B.map(q => q * .3), s: 1.2, p: 90, e: B.map(q => (q * (.35 + .75 * (1 - vn)) * ln + 40 * (1 - vn)) * (1.15 - u * .5))}; }},
        {z: 74, box: [-36, -72, 36, 12], d: knob, mat(p, n) { const r = Math.hypot(p[0], p[1]), a = Math.atan2(p[1], p[0]), g = ns(p[0] * 1.6, p[1] * 1.6) * 8; if (p[2] > 80 && r > 19.6 && r < 23.4) return {c: A, e: A.map(q => q * 1.25 + 50), s: .3}; const gl = Math.pow(cl(1 - Math.abs(r - 21.5) / 9), 2) * (p[2] > 80 ? .5 : .12), kn = n[2] < .4 ? Math.sin(a * 60) * .3 : 0; if (r < 3.2 && p[2] > 80) return {c: B, e: B.map(q => q * 1.2 + 40)}; return {c: [50 + g, 52 + g, 60 + g], m: .5, s: .8, p: 40, e: A.map(q => q * gl), n: [-Math.sin(a) * kn, Math.cos(a) * kn]}; }}]; }
  };
  const memo = {};
  /* 影子：一张近的（实），一张远的（虚） */
  function shade(s, r) { const Q = .5, n = 260, c = cv(n * Q), x = c.getContext('2d'), f = foot(s, 1), m = n * Q, a = new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) a[j * m + i] = f(i / Q - n / 2, j / Q - n / 2) < 0 ? 1 : 0; const b = blur(a, m, Math.round(r * Q)), im = x.createImageData(m, m); for (let i = 0; i < b.length; i++) { im.data[i * 4 + 3] = b[i] * 255; } x.putImageData(im, 0, 0); return {c, x: -n / 2, y: -n / 2, w: n, h: n}; }
  function tool(T, o = {}) { T = whole(T);
    const lk = T.look, s = footOf(T, o), key = [lk, T.pal, s].join(), B = memo[key] || (memo[key] = {near: shade(s, 4), far: shade(s, 17), L: bake(TOOL[lk](T, s, vars(T)), 2)}), el = document.createElement('div'); el.className = 'seal-t';
    const add = l => { const c = cv(l.c.width, l.c.height); c.getContext('2d').drawImage(l.c, 0, 0); Object.assign(c.style, {width: l.w + 'px', height: l.h + 'px', left: 100 + l.x + 'px', top: 100 + l.y + 'px'}); el.append(c); return c; }, near = add(B.near), far = add(B.far), P = B.L.map(l => ({l, c: add(l)})); P.forEach(p => { p.c.style.transformOrigin = `${-p.l.x}px ${-p.l.y - (p.l.q.neck ? 22 : p.l.z) * SA}px`; });
    /* 抬起来：离眼睛近了，整个大一点；看得更斜，柄比座错开得更多，还往右边手的方向歪一点 */
    const set = h_ => { const u = Math.max(0, h_), Z = u * 62, a = mx(.27, .6, cl(u, 0, 1.4)), k = 1.045 + u * .125, by = 2.5 - Z * a; near.style.opacity = cl(.62 * (1 - u * 2.6)).toFixed(3); near.style.transform = `translate3d(${(3 + Z * .5).toFixed(2)}px,${(4 + Z * .5).toFixed(2)}px,0)`; far.style.opacity = mx(.34, .3, cl(u)).toFixed(3); far.style.transform = `translate3d(${(7 + Z * .62).toFixed(2)}px,${(9 + Z * .66).toFixed(2)}px,0) scale(${(1 + u * .1).toFixed(4)})`;
      for (const {l, c} of P) { if (l.q.neck) { const lean = 66 * u * .07, len = 44 * SA, q = 1 + 66 * (a - SA) / len; c.style.transform = `translate3d(0,${by.toFixed(2)}px,0) skewX(${(-Math.atan(lean / (len * q)) * 57.3).toFixed(2)}deg) scale(${k.toFixed(4)},${(k * q).toFixed(4)})`; } else c.style.transform = `translate3d(${(l.z * u * .07).toFixed(2)}px,${(by - l.z * (a - SA) * k).toFixed(2)}px,0) scale(${(k * (1 + l.z * u * .0007)).toFixed(4)})`; } };
    set(1); return {el, set, size: SIZE};
  }
  return {print, tool, ink, size: SIZE, kinds: k => (ART[k] || ART.paper).length};
})();

/* 清点那两页上的东西：上页贴邮票，下页放线索、照片、道具、骰子。没有的不出现，剩下的自己占满。【F3b】
   TALLY.fill(T, {w, h, rm}) → {top, bottom, frame(t, dur), title(t)}。frame 是 t 的纯函数 */
const TALLY = (() => {
  const {seg, mix, E} = FIN, NOUN = {paper: ['枚', '邮票'], stardust: ['枚', '星图徽章'], survival: ['块', '站牌'], cyber: ['张', '车票']};
  /* n 个 a×b 的东西放进 w×h：挑一个让它最大的行列数 */
  const grid = (n, w, hh, a, b, gap, max) => { let best = null; for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c), k = Math.min((w - gap * (c - 1)) / c / a, (hh - gap * (r - 1)) / r / b, max); if (!best || k > best.k * 1.02) best = {k, c, r}; } const {k, c, r} = best, out = []; for (let i = 0; i < n; i++) { const row = Math.floor(i / c), m = row === r - 1 ? n - c * (r - 1) : c, gx = Math.min(gap * 2.2, m > 1 ? (w - m * a * k) / (m - 1) : 0), gy = Math.min(gap * 1.6, r > 1 ? (hh - r * b * k) / (r - 1) : 0); out.push({x: w / 2 + (i % c - (m - 1) / 2) * (a * k + gx), y: hh / 2 + (row - (r - 1) / 2) * (b * k + gy), k}); } return out; };
  const size = es => { const b = h('div', {}); b.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden'; b.append(...es); ph().append(b); const z = es.map(e => [e.offsetWidth || 60, e.offsetHeight || 60]); b.remove(); return z; };
  const die = d => { const e = h('span', {class: 'dz-die tl-die' + (d.lucky ? ' lucky' : d.ok ? '' : ' no'), role: 'img', 'aria-label': '掷出 ' + d.v}); e.innerHTML = DICE.D20; e.append(h('b', {text: String(d.v)})); return e; };
  function fill(T, o) {
    const {w, h: hh} = o, r = rng(T.seed + 41), pad = Math.round(w * .045), top = h('div', {class: 'tl-p'}), bottom = h('div', {class: 'tl-p'}), all = [], beats = [], t0 = o.rm ? 0 : 640, t9 = o.rm ? 1 : 2080, n = T.stops.length;
    const put = (box, e, a, b, x, y, k, rot, at) => { const m = h('div', {class: 'tl-i'}); m.style.cssText = `width:${a}px;height:${b}px;left:${(x - a / 2).toFixed(1)}px;top:${(y - b / 2).toFixed(1)}px`; m.append(e); box.append(m); all.push({m, k, rot, at, dx: (r() - .5) * 26}); };
    /* 上页 */
    const st = T.stops.map((_, i) => T.stampOf(i)), sz = size(st), aw = Math.max(...sz.map(s => s[0])), ah = Math.max(...sz.map(s => s[1])), g = grid(n, w - pad * 2.4, hh - pad * 2, aw, ah, 7, 1.5), dt = Math.min(110, 620 / n);
    st.forEach((e, i) => put(top, e, sz[i][0], sz[i][1], pad * 1.2 + g[i].x, pad + g[i].y, g[i].k, (r() - .5) * 7, t0 + i * dt)); const [u, nn] = NOUN[T.look] || NOUN.paper; beats.push([t0, i => `${i} ${u}${nn}`, n, dt]);
    /* 下页：四堆，有几堆摆几堆 */
    const piles = []; let at = t0 + n * dt + 130; const rest = [T.photos, T.clues, T.items, T.dice].filter(a => a && a.length).length, step = rest ? Math.max(150, (t9 - at) / rest) : 0;
    const pile = (list, unit, wt, make) => { if (!list || !list.length) return; piles.push({wt, make, n: list.length, at}); beats.push([at, i => `${i} ${unit}`, list.length, Math.min(90, step / 2 / list.length)]); at += step; };
    pile(T.photos, '张照片', 1.1, (x, y, a, b, s) => { const l = T.photos.slice(-3), k = Math.min(b * .92, a / (1 + (l.length - 1) * .34) * 1.12), pw = k / 1.18; l.forEach((q, i) => { const e = h('div', {class: 'tl-ph'}, h('img', {src: q, alt: ''})); put(bottom, e, pw, k, x + (i - (l.length - 1) / 2) * pw * .36, y + (i % 2 ? -3 : 3), 1, (i - (l.length - 1) / 2) * 7 + (r() - .5) * 5, s + i * 70); }); });
    pile(T.clues, '条线索', 1.5, (x, y, a, b, s) => { const l = T.clues.slice(-3), cw = Math.min(a, 188), ch = Math.min(b * .86, 78); l.forEach((q, i) => { const last = i === l.length - 1, e = h('div', {class: 'tl-cl'}, last ? h('span', {text: q.t}) : ''); put(bottom, e, cw, ch, x + (i - (l.length - 1) / 2) * 5, y - (l.length - 1 - i) * 6 + (l.length - 1) * 3, 1, last ? -1.6 : (i ? 3.4 : -4.6), s + i * 70); }); });
    pile(T.items, '件道具', 1.3, (x, y, a, b, s) => { const l = T.items.slice(0, 6), es = l.map(q => itemTile(q.id)), z = grid(l.length, a, b, 58, 58, 4, 1.3); es.forEach((e, i) => { e.classList.add('tl-it'); put(bottom, e, 58, 58, x - a / 2 + z[i].x, y - b / 2 + z[i].y, z[i].k, (r() - .5) * 10, s + i * 70); }); });
    pile(T.dice, '颗骰子', 1.1, (x, y, a, b, s) => { const z = grid(T.dice.length, a, b, 60, 60, 0, 1.15); T.dice.forEach((d, i) => put(bottom, die(d), 60, 60, x - a / 2 + z[i].x, y - b / 2 + z[i].y + (i % 2 ? 5 : -4), z[i].k, (r() - .5) * 34, s + i * 80)); });
    /* 两堆以内一行；三堆、四堆分两行：纸一行，立体的一行 */
    const rows = piles.length > 2 ? [piles.slice(0, piles.length - 2), piles.slice(-2)] : piles.length ? [piles] : [], rh = (hh - pad * 2) / (rows.length || 1);
    rows.forEach((q, j) => { const sum = q.reduce((s, p) => s + p.wt, 0), gap = 12, W = w - pad * 2 - gap * (q.length - 1); let x = pad; q.forEach(p => { const a = W * p.wt / sum; p.make(x + a / 2, pad + rh * (j + .5), a, rh - 8, p.at); x += a + gap; }); });
    /* 站数刚好让每样都排得宽时，最后几样会超过 t9：整体压紧，保证 t9 前都放好 */
    const last = Math.max(0, ...all.map(q => q.at)), sq = !o.rm && last > t9 - 230 ? (t9 - 230 - t0) / (last - t0) : 1; if (sq < 1) { all.forEach(q => { q.at = t0 + (q.at - t0) * sq; }); beats.forEach(b => { b[0] = t0 + (b[0] - t0) * sq; b[3] *= sq; }); }
    const title = t => { if (o.rm || t >= t9) return T.name; let s = T.name; for (const [a, f, m, d] of beats) if (t >= a) s = f(Math.min(m, 1 + Math.floor((t - a) / d))); return s; };
    return {top, bottom, title, frame(t) { for (const q of all) { const v = o.rm ? 1 : seg(t, q.at, q.at + 230), d = E.out3 ? E.out3(v) : v, back = o.rm ? 0 : Math.sin(seg(t, q.at + 150, q.at + 420) * Math.PI) * .035; q.m.style.opacity = o.rm ? 1 : Math.min(1, v * 3); q.m.style.transform = `translate3d(${(q.dx * (1 - d)).toFixed(2)}px,${(-34 * (1 - d)).toFixed(2)}px,0) rotate(${(q.rot + (1 - d) * q.dx * .5).toFixed(2)}deg) scale(${(q.k * (mix(1.55, 1, d) - back)).toFixed(4)})`; } }};
  }
  return {fill};
})();

/* 护照：翻开、盖章、清点、合上。【pass】
   BOOK.closed(T) → 合上的护照，大小正好是 FIN.hand().book 的 w×h，左上角在 (0,0)，自己摆位置
   BOOK.make(T, ctx) → Promise<{mount(root), draw(段, t, D, 过了多久), live(now, 停着没有)}>；三段共用一本，来回拨都一样
   页的颜色给清点那两页用：--pp-paper（纸）、--pp-ink（纸上的字）、--pp-seal（印的颜色） */
const BOOK = (() => {
  const Q = 2, N = 12, P = 3600, {seg, mix, E} = FIN, TAU = Math.PI * 2;
  /* ---------- 颜色 ---------- */
  const rgb = s => { s = String(s).trim(); if (s[0] === '#') { s = s.slice(1); if (s.length === 3) s = [...s].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16)); } return (s.match(/[\d.]+/g) || [128, 128, 128]).slice(0, 3).map(Number); };
  const mx = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u), css = (c, a) => a == null ? `rgb(${c.map(Math.round)})` : `rgba(${c.map(Math.round)},${a})`;
  const lum = c => { const f = c.map(v => (v /= 255) <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; }, con = (a, b) => { a = lum(a); b = lum(b); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
  const on = (c, bg, k) => { const m = (c[0] + c[1] + c[2]) / 3, to = lum(bg) > .3 ? c.map(v => clamp((m + (v - m) * 2.2) * .3, 0, 255)) : [255, 252, 244]; let r = c; /* 压深时往自己的浓色走，不发灰 */ for (let u = 0; u <= 1 && con(r, bg) < k; u += .06) r = mx(c, to, u); return r; };
  function tones(T) {
    const p = h('div', {class: 'fin-l', 'data-look': T.look, 'data-pal': T.pal}); p.style.display = 'none'; ph().append(p); const s = getComputedStyle(p), v = k => rgb(s.getPropertyValue(k)), o = {bg: v('--bg'), acc: v('--acc'), acc2: v('--acc2'), fd: s.getPropertyValue('--fd'), fb: s.getPropertyValue('--fb')}; p.remove();
    const L = T.look, w = o.acc;
    if (L === 'stardust') { const night = mx(lum(o.bg) > .3 ? [30, 36, 54] : o.bg, [16, 20, 42], .5); Object.assign(o, {cover: mx(night, [30, 34, 62], .4), paper: mx(night, [48, 56, 96], .46), foil: lum(w) < .2 ? [226, 230, 240] : w}); }
    else if (L === 'survival') Object.assign(o, {cover: lum(o.bg) > .3 ? [52, 66, 78] : mx([70, 76, 62], o.bg, .3), paper: mx([205, 208, 190], w, .05), foil: mx(w, [255, 240, 210], .12)});
    else if (L === 'cyber') Object.assign(o, {cover: mx(o.bg, [34, 38, 48], .5), paper: mx([228, 233, 236], o.acc2, .07), foil: w});
    else Object.assign(o, {cover: {blue: [30, 47, 70], yellow: [52, 60, 38], white: [44, 41, 46]}[T.pal] || mx(mx(w, [92, 26, 20], .62), [40, 14, 10], .28), paper: mx([243, 233, 211], w, .05), foil: [222, 184, 104]});
    /* 墨用印章那边给的；星尘的纸是深的，提亮到看得清 */
    o.seal = lum(o.paper) > .3 ? rgb(SEAL.ink(T)) : on(rgb(SEAL.ink(T)), o.paper, 7); o.ink = lum(o.paper) > .3 ? mx(o.paper, [38, 26, 18], .88) : mx(o.paper, [240, 238, 230], .9); return o;
  }
  /* ---------- 烘图的手艺 ---------- */
  const bmp = (w, hh, f) => { const c = h('canvas', {width: Math.round(w * Q), height: Math.round(hh * Q)}); c.style.width = w + 'px'; c.style.height = hh + 'px'; const x = c.getContext('2d'); x.scale(Q, Q); f && f(x, c); return c; };
  const rr = (x, a, b, w, hh, r) => { const [p, q, s, t] = r.length ? r : [r, r, r, r]; x.beginPath(); x.moveTo(a + p, b); x.lineTo(a + w - q, b); x.arcTo(a + w, b, a + w, b + q, q); x.lineTo(a + w, b + hh - s); x.arcTo(a + w, b + hh, a + w - s, b + hh, s); x.lineTo(a + t, b + hh); x.arcTo(a, b + hh, a, b + hh - t, t); x.lineTo(a, b + p); x.arcTo(a, b, a + p, b, p); x.closePath(); };
  /* 云状的深浅：小噪声图放大叠几层 */
  const cloud = (w, hh, R, sc) => { const out = new Float32Array(w * hh); let amp = 1, sum = 0; for (let o = 0; o < 4; o++, amp *= .55, sc /= 2.1) { const gw = Math.ceil(w / sc) + 2, g = Float32Array.from({length: gw * (Math.ceil(hh / sc) + 2)}, () => R()); sum += amp; for (let j = 0; j < hh; j++) { const v = j / sc, b = v | 0; let q = v - b; q = q * q * (3 - 2 * q); for (let i = 0; i < w; i++) { const u = i / sc, a = u | 0; let p = u - a; p = p * p * (3 - 2 * p); const k = b * gw + a; out[j * w + i] += amp * ((g[k] * (1 - p) + g[k + 1] * p) * (1 - q) + (g[k + gw] * (1 - p) + g[k + gw + 1] * p) * q); } } } for (let i = 0; i < out.length; i++) out[i] /= sum; return out; };
  /* 高低起伏 → 受光。ht 是高度，col(i, 光) 返回这一点的颜色 */
  const relief = (x, w, hh, ht, k, col) => { const W = w * Q | 0, H = hh * Q | 0, im = x.createImageData(W, H), d = im.data; for (let j = 0, i = 0; j < H; j++) for (let a = 0; a < W; a++, i++) { const l = (ht[i] - ht[i - (a ? 1 : 0)]) + (ht[i] - ht[i - (j ? W : 0)]), c = col(i, l * k, a, j), n = i * 4; d[n] = c[0]; d[n + 1] = c[1]; d[n + 2] = c[2]; d[n + 3] = 255; } x.putImageData(im, 0, 0); };
  const lit = (c, v) => { const hi = Math.max(c[0], c[1], c[2]), g = hi < 150 ? Math.min(3, 215 / Math.max(30, hi)) : 1, u = v > 0 ? (g > 1 ? c.map(q => Math.min(255, q * g * .8 + 34)) : [255, 246, 230]) : [0, 0, 0], k = Math.min(.9, Math.abs(v)); return [c[0] + (u[0] - c[0]) * k, c[1] + (u[1] - c[1]) * k, c[2] + (u[2] - c[2]) * k]; };
  /* 皮子：一粒一粒的（离最近的点多远） */
  const pebble = (W, H, R, s) => { const gw = Math.ceil(W / s) + 3, gh = Math.ceil(H / s) + 3, px = Float32Array.from({length: gw * gh}, () => R()), py = Float32Array.from({length: gw * gh}, () => R()), o = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = i / s + 1, b = j / s + 1, ai = a | 0, bi = b | 0; let m = 9, m2 = 9; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const k = (bi + v) * gw + ai + u; if (k < 0 || k >= px.length) continue; const e = ai + u + px[k] - a, f = bi + v + py[k] - b, q = e * e + f * f; if (q < m) { m2 = m; m = q; } else if (q < m2) m2 = q; } o[j * W + i] = Math.min(1, (Math.sqrt(m2) - Math.sqrt(m)) * 1.9); } return o; };
  /* 路线自己的形状，缩进一个 w×h 的框里 */
  const shape = (T, w, hh) => { const s = T.stops, x0 = Math.min(...s.map(p => p.x)), x1 = Math.max(...s.map(p => p.x)), y0 = Math.min(...s.map(p => p.y)), y1 = Math.max(...s.map(p => p.y)), k = Math.min(w / Math.max(1, x1 - x0), hh / Math.max(1, y1 - y0)); return s.map(p => [(p.x - (x0 + x1) / 2) * k, (p.y - (y0 + y1) / 2) * k]); };
  /* 烫上去、压下去的字和线：先压出凹边，再填带深浅的箔 */
  const stampIn = (x, w, hh, R, c, f, wear = .12) => { const m = bmp(w, hh, y => { y.fillStyle = y.strokeStyle = '#000'; f(y); }), t = bmp(w, hh, y => { y.drawImage(m, 0, 0, w, hh); y.globalCompositeOperation = 'source-in'; const g = y.createLinearGradient(0, 0, w, hh); [[0, .35], [.22, -.12], [.4, .5], [.56, -.05], [.75, .3], [1, -.25]].forEach(([p, v]) => g.addColorStop(p, css(lit(c, v)))); y.fillStyle = g; y.fillRect(0, 0, w, hh); y.globalCompositeOperation = 'destination-out'; for (let i = 0; i < w * hh * wear / 14; i++) { y.globalAlpha = R() * .8; y.beginPath(); y.arc(R() * w, R() * hh, .25 + R() * R() * 1.3, 0, 7); y.fill(); } });
    const tint = col => bmp(w, hh, y => { y.drawImage(m, 0, 0, w, hh); y.globalCompositeOperation = 'source-in'; y.fillStyle = col; y.fillRect(0, 0, w, hh); }); x.globalAlpha = .55; x.drawImage(tint('#000'), -.6, -.7, w, hh); x.globalAlpha = .3; x.drawImage(tint('#fff'), .6, .7, w, hh); x.globalAlpha = 1; x.drawImage(t, 0, 0, w, hh); };
  const word = (y, s, a, b, px, font, sp, bold) => { y.font = `${bold ? 700 : 400} ${px}px ${font}`; y.textAlign = 'center'; y.textBaseline = 'middle'; const n = [...s]; n.forEach((c, i) => y.fillText(c, a + (i - (n.length - 1) / 2) * (px + sp), b)); };

  /* 封面有高有矮：中间的图案和字整体缩放、居中（原稿按高 228 画） */
  const mid = (y, w, hh, ax = w / 2) => { const k = clamp((hh - 34) / 194, .7, 1.25); y.translate(ax, hh * .54); y.scale(k, k); y.translate(-ax, -123); };

  /* ---------- 四种封面。书脊在上边 ---------- */
  const COVER = {
    paper(x, w, hh, C, R, T) {   // 布面，皮脊皮角，烫金
      const W = w * Q, H = hh * Q, cl = cloud(W, H, R, 90), rowN = Float32Array.from({length: H}, () => R()), colN = Float32Array.from({length: W}, () => R()), ht = new Float32Array(W * H), pb = pebble(W, H, R, 7), sp = 40 * Q, cr = 44 * Q, leather = mx(C.cover, C.cover.map(v => v * .28), .55), isL = (a, j) => j < sp || (a + (H - j) < cr) || ((W - a) + (H - j) < cr);
      for (let j = 0, i = 0; j < H; j++) for (let a = 0; a < W; a++, i++) { if (isL(a, j)) ht[i] = pb[i] * .5 + .5; else { const u = a % 6 / 6, v = j % 6 / 6, over = ((a / 6 | 0) + (j / 6 | 0)) % 2; ht[i] = over ? Math.sin(v * Math.PI) * (.5 + .35 * rowN[j / 6 | 0]) : Math.sin(u * Math.PI) * (.4 + .35 * colN[a / 6 | 0]); } }
      relief(x, w, hh, ht, .3, (i, l, a, j) => { const L = isL(a, j), b = L ? leather : C.cover; return lit(b, l * (L ? .55 : 1) + (cl[i] - .5) * .2 + (L ? 0 : (rowN[j / 6 | 0] - .5) * .08) + (1 - a / W - j / H) * .1); });
      x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 1.6; const cut = d => { x.beginPath(); x.moveTo(0, 40 + d); x.lineTo(w, 40 + d); x.moveTo(0, hh - 44 - d); x.lineTo(44 + d, hh); x.moveTo(w, hh - 44 - d); x.lineTo(w - 44 - d, hh); x.stroke(); }; cut(.8); x.strokeStyle = 'rgba(255,235,205,.14)'; x.lineWidth = .8; cut(-.8);
      stampIn(x, w, hh, R, C.foil, y => { y.lineWidth = 1; y.beginPath(); y.moveTo(0, 35.500); y.lineTo(w, 35.500); y.moveTo(0, hh - 39); y.lineTo(39, hh); y.moveTo(w, hh - 39); y.lineTo(w - 39, hh); y.stroke(); y.lineWidth = .7; y.beginPath(); y.moveTo(0, 32); y.lineTo(w, 32); y.stroke();
        mid(y, w, hh); const s = shape(T, 118, 54), ox = w / 2, oy = 89; y.lineJoin = 'round'; y.lineWidth = 1.8; y.beginPath(); s.forEach(([a, b], i) => y[i ? 'lineTo' : 'moveTo'](ox + a, oy + b)); y.stroke(); s.forEach(([a, b], i) => { y.beginPath(); y.arc(ox + a, oy + b, i === s.length - 1 ? 5 : 3.4, 0, 7); y.fill(); }); word(y, '护照', w / 2, 165, 42, '"Noto Serif SC","Songti SC",serif', 20, 1); });
    },
    stardust(x, w, hh, C, R, T) {   // 夜色细皮，银箔星图
      const W = w * Q, H = hh * Q, cl = cloud(W, H, R, 120), ht = pebble(W, H, R, 5.2); relief(x, w, hh, ht, .34, (i, l, a, j) => lit(C.cover, l * .75 + (cl[i] - .5) * .3 + Math.max(0, .24 - Math.hypot(a / W - .28, j / H - .2) * .5)));
      stampIn(x, w, hh, R, C.foil, y => { for (let i = 0; i < 170; i++) { y.globalAlpha = .25 + R() * .75; y.beginPath(); y.arc(R() * w, R() * hh, .3 + R() * R() * .9, 0, 7); y.fill(); } y.globalAlpha = 1; mid(y, w, hh); const s = shape(T, 220, 88), ox = w / 2, oy = 78; y.lineWidth = .8; y.beginPath(); s.forEach(([a, b], i) => y[i ? 'lineTo' : 'moveTo'](ox + a, oy + b)); y.stroke(); s.forEach(([a, b], i) => { const r = 5 + R() * 5; y.beginPath(); for (let k = 0; k < 8; k++) { const q = k * Math.PI / 4, z = k % 2 ? r * .2 : k % 4 ? r * .7 : r; y[k ? 'lineTo' : 'moveTo'](ox + a + Math.cos(q) * z, oy + b + Math.sin(q) * z); } y.closePath(); y.fill(); }); word(y, '护照', w / 2, 176, 44, C.fd, 22, 0); }, .06);
    },
    survival(x, w, hh, C, R, T) {   // 打蜡帆布，车线，铆钉，喷漆字
      const W = w * Q, H = hh * Q, cl = cloud(W, H, R, 70), c2 = cloud(W, H, R, 24), ht = new Float32Array(W * H), rn = Float32Array.from({length: H + W}, () => R()); for (let j = 0, i = 0; j < H; j++) for (let a = 0; a < W; a++, i++) { const o = ((a / 4 | 0) + (j / 4 | 0) * 2) % 4 < 2; ht[i] = (o ? Math.sin(j % 4 / 4 * Math.PI) : Math.sin(a % 4 / 4 * Math.PI)) * (.6 + .4 * rn[o ? j / 4 | 0 : H + (a / 4 | 0)]) + c2[i] * 1.6; }
      relief(x, w, hh, ht, .3, (i, l, a, j) => { const e = Math.min(a, W - a, H - j) / Q, wear = e < 14 && c2[i] > .4 + e * .022 ? .3 : 0; return lit(C.cover, l * .8 + (cl[i] - .52) * .55 + wear); });
      const st = (pts, c) => { x.setLineDash([6, 3.500]); x.lineCap = 'round'; x.lineWidth = 1.8; x.strokeStyle = 'rgba(0,0,0,.45)'; x.beginPath(); pts.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a + .7, b + 1)); x.stroke(); x.strokeStyle = c; x.lineWidth = 1.4; x.beginPath(); pts.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a, b)); x.stroke(); x.setLineDash([]); }; st([[9, 0], [9, hh - 9], [w - 9, hh - 9], [w - 9, 0]], 'rgba(214,206,180,.75)'); st([[9, 24], [w - 9, 24]], 'rgba(214,206,180,.75)');
      [[24, hh - 24], [w - 24, hh - 24]].forEach(([a, b]) => { const g = x.createRadialGradient(a - 2, b - 3, 0, a, b, 8); g.addColorStop(0, '#d8d4c6'); g.addColorStop(.5, '#827f74'); g.addColorStop(1, '#33322d'); x.fillStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.arc(a + 1, b + 1.600, 8.4, 0, 7); x.fill(); x.fillStyle = g; x.beginPath(); x.arc(a, b, 7.600, 0, 7); x.fill(); x.fillStyle = '#171612'; x.beginPath(); x.arc(a, b, 3.300, 0, 7); x.fill(); });
      const spray = bmp(w, hh, y => { y.fillStyle = y.strokeStyle = css(C.foil); y.save(); mid(y, w, hh); word(y, '护照', w / 2, 160, 50, 'PingFang SC,"Noto Sans SC",sans-serif', 16, 1); y.lineWidth = 4; const s = shape(T, 150, 58); y.lineJoin = 'round'; y.beginPath(); s.forEach(([a, b], i) => y[i ? 'lineTo' : 'moveTo'](w / 2 + a, 82 + b)); y.stroke(); y.globalCompositeOperation = 'destination-out'; s.forEach(([a, b]) => { y.lineWidth = 2; y.beginPath(); y.arc(w / 2 + a, 82 + b, 6, 0, 7); y.fill(); }); y.globalCompositeOperation = 'source-over'; s.forEach(([a, b]) => { y.beginPath(); y.arc(w / 2 + a, 82 + b, 4.200, 0, 7); y.fill(); }); y.globalCompositeOperation = 'destination-out'; y.fillRect(w / 2 - 37, 130, 3, 60); y.fillRect(w / 2 + 31, 130, 3, 60); y.restore(); y.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 2600; i++) { const a = R() * w, b = R() * hh; if (c2[(b * Q | 0) * W + (a * Q | 0)] < .47) continue; y.globalAlpha = R(); y.beginPath(); y.arc(a, b, .3 + R() * 1.500, 0, 7); y.fill(); } }); x.globalAlpha = .9; x.drawImage(spray, 0, 0, w, hh); x.globalAlpha = 1; x.fillStyle = css(C.foil); for (let i = 0; i < 420; i++) { const q = R() * TAU, r = 60 + R() * R() * 80; x.globalAlpha = R() * .4; x.beginPath(); x.arc(w / 2 + Math.cos(q) * r * 1.3, hh * .53 + Math.sin(q) * r * .7, .3 + R() * .5, 0, 7); x.fill(); } x.globalAlpha = 1;
    },
    cyber(x, w, hh, C, R, T) {   // 压铸硬壳，斜纹防滑，一道漏光的缝
      const W = w * Q, H = hh * Q, cl = cloud(W, H, R, 160), ht = new Float32Array(W * H), edge = 62 * Q; for (let j = 0, i = 0; j < H; j++) for (let a = 0; a < W; a++, i++) { const rib = a - j * .5 > W - edge * 1.9; ht[i] = rib ? Math.max(0, Math.sin((a - j * .5) / 14 * TAU)) * 1.8 : R() * .22; }
      relief(x, w, hh, ht, .5, (i, l, a, j) => lit(C.cover, l * .5 + (cl[i] - .5) * .16 + Math.max(0, .3 - Math.abs(a / W + j / H * .8 - .62)) * .55));
      x.strokeStyle = 'rgba(0,0,0,.7)'; x.lineWidth = 3; x.beginPath(); x.moveTo(w - 118, 0); x.lineTo(w - 4, hh + 0); x.stroke(); x.strokeStyle = 'rgba(255,255,255,.16)'; x.lineWidth = .8; x.beginPath(); x.moveTo(w - 120.500, 0); x.lineTo(w - 6.500, hh); x.stroke();
      const glow = (f, b) => { x.save(); x.shadowColor = css(C.foil); x.shadowBlur = b * Q; x.fillStyle = x.strokeStyle = css(C.foil); f(); x.shadowBlur = b * Q * .4; f(); x.fillStyle = x.strokeStyle = css(mx(C.foil, [255, 255, 255], .55)); x.shadowBlur = 0; f(1); x.restore(); };
      const s = shape(T, 128, 62).map(([a, b]) => [Math.round(a / 8) * 8, Math.round(b / 8) * 8]), ox = 108, oy = 74; x.save(); mid(x, w, hh, 104); x.lineJoin = 'miter'; const path = () => { x.beginPath(); s.forEach(([a, b], i) => { if (!i) return x.moveTo(ox + a, oy + b); const [p, q] = s[i - 1], dx = a - p, dy = b - q, m = Math.min(Math.abs(dx), Math.abs(dy)); x.lineTo(ox + p + Math.sign(dx) * m, oy + q + Math.sign(dy) * m); x.lineTo(ox + a, oy + b); }); }; x.strokeStyle = 'rgba(0,0,0,.75)'; x.lineWidth = 5; path(); x.stroke(); glow(c => { x.lineWidth = c ? 1 : 2; path(); x.stroke(); s.forEach(([a, b]) => x.fillRect(ox + a - 3, oy + b - 3, 6, 6)); }, 6);
      x.fillStyle = 'rgba(0,0,0,.8)'; word(x, '护照', 104, 164.500, 50, C.fd, 8, 0); glow(c => { if (!c) word(x, '护照', 104, 165, 48, C.fd, 10, 0); else { x.globalAlpha = .55; word(x, '护照', 104, 165, 48, C.fd, 10, 0); } }, 9); x.restore(); glow(c => { x.fillRect(0, hh - 3.500, w, c ? 1 : 2); }, 7);
    }};
  /* 封面的边：圆角、边沿的光、磨白 */
  const board = (w, hh, C, T, k, art) => bmp(w, hh, (x, c) => { const R = rng(T.seed % 9973 + k); art(x, w, hh, C, R, T); x.globalCompositeOperation = 'destination-in'; x.fillStyle = '#000'; rr(x, 0, 0, w, hh, k === 1 ? [4, 4, 11, 11] : [4, 4, 11, 11]); x.fill(); x.globalCompositeOperation = 'source-atop'; rr(x, .6, .6, w - 1.200, hh - 1.200, [3, 3, 10.500, 10.500]); x.lineWidth = 1.4; const g = x.createLinearGradient(0, 0, w, hh); g.addColorStop(0, 'rgba(255,245,225,.42)'); g.addColorStop(.45, 'rgba(255,245,225,.06)'); g.addColorStop(1, 'rgba(0,0,0,.5)'); x.strokeStyle = g; x.stroke(); const s = x.createLinearGradient(0, 0, 0, 13); s.addColorStop(0, 'rgba(0,0,0,.5)'); s.addColorStop(.5, 'rgba(255,245,225,.10)'); s.addColorStop(.75, 'rgba(0,0,0,.25)'); s.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = s; x.fillRect(0, 0, w, 13); });

  /* ---------- 纸 ---------- */
  const PAGE = {
    paper(x, w, hh, C, R) { const W = w * Q | 0, H = hh * Q | 0, cl = cloud(W, H, R, 80), c2 = cloud(W, H, R, 9), ht = c2.map((v, i) => v * 1.4 + (((i / W | 0) % 7) < 1 ? .1 : 0)); relief(x, w, hh, ht, .24, (i, l) => lit(C.paper, l + (cl[i] - .55) * .16)); fibre(x, w, hh, R, [120, 82, 40], [255, 252, 240], 520); for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(130,84,36,${.05 + R() * .12})`; x.beginPath(); x.arc(R() * w, R() * hh, .4 + R() * 1.3, 0, 7); x.fill(); } },
    stardust(x, w, hh, C, R) { const W = w * Q | 0, H = hh * Q | 0, cl = cloud(W, H, R, 110), c2 = cloud(W, H, R, 7); relief(x, w, hh, c2, .3, (i, l) => lit(C.paper, l + (cl[i] - .5) * .34)); fibre(x, w, hh, R, [8, 10, 24], [170, 182, 226], 420); for (let i = 0; i < 210; i++) { x.fillStyle = css(mx(C.foil, [255, 255, 255], R()), .1 + R() * R() * .75); x.beginPath(); x.arc(R() * w, R() * hh, .25 + R() * R() * .8, 0, 7); x.fill(); } },
    survival(x, w, hh, C, R) { const W = w * Q | 0, H = hh * Q | 0, cl = cloud(W, H, R, 60), c2 = cloud(W, H, R, 12); relief(x, w, hh, c2, .5, (i, l) => lit(C.paper, l + (cl[i] - .5) * .5)); x.strokeStyle = 'rgba(70,92,84,.17)'; x.lineWidth = .5; x.beginPath(); for (let a = 11; a < w; a += 11) { x.moveTo(a, 0); x.lineTo(a, hh); } for (let b = 11; b < hh; b += 11) { x.moveTo(0, b); x.lineTo(w, b); } x.stroke(); fibre(x, w, hh, R, [70, 60, 40], [255, 255, 240], 260); for (let k = 0; k < 2; k++) { const a = w * (.15 + R() * .8), b = hh * (.2 + R() * .7), r = 26 + R() * 20; for (let i = 0; i < 90; i++) { const q = i / 90 * TAU; x.fillStyle = `rgba(96,74,40,${.05 + .07 * R()})`; x.beginPath(); x.arc(a + Math.cos(q) * r * (1 + .06 * Math.sin(q * 3 + k)), b + Math.sin(q) * r * .92, 1.500 + R() * 1.500, 0, 7); x.fill(); } } x.strokeStyle = 'rgba(60,50,30,.2)'; x.lineWidth = .7; x.beginPath(); x.moveTo(w * .62, 0); x.lineTo(w * .6, hh); x.stroke(); x.strokeStyle = 'rgba(255,255,250,.4)'; x.beginPath(); x.moveTo(w * .62 + 1, 0); x.lineTo(w * .6 + 1, hh); x.stroke(); },
    cyber(x, w, hh, C, R) { const W = w * Q | 0, H = hh * Q | 0, cl = cloud(W, H, R, 150), g = new Float32Array(W * H).map(() => R()); relief(x, w, hh, g, .035, (i, l, a, j) => { const s = Math.sin((a + j * .6) / W * 5.500 + cl[i] * 3); return lit(mx(C.paper, s > 0 ? C.acc2 : C.acc, Math.abs(s) * .1), l + (cl[i] - .5) * .08); }); x.fillStyle = css(C.ink, .1); for (let b = 6; b < hh; b += 7) for (let a = 6 + (b % 2) * 3.500; a < w; a += 7) x.fillRect(a, b, .8, .8); }};
  function fibre(x, w, hh, R, dk, lt, n) { x.lineCap = 'round'; for (let i = 0; i < n; i++) { const a = R() * w, b = R() * hh, q = R() * TAU, l = 3 + R() * 13, c = (R() - .5) * 7; x.strokeStyle = css(i % 2 ? dk : lt, .05 + R() * .12); x.lineWidth = .3 + R() * .5; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + Math.cos(q) * l / 2 - Math.sin(q) * c, b + Math.sin(q) * l / 2 + Math.cos(q) * c, a + Math.cos(q) * l, b + Math.sin(q) * l); x.stroke(); } }
  /* 细线花纹：从编号长出来，每条路线一种 */
  function lace(x, w, hh, seed, col, a, at = .27) {
    const R = rng(seed % 7919 + 3), n1 = 5 + (R() * 7 | 0), n2 = n1 + 2 + (R() * 5 | 0), f = 1.500 + R() * 2, ph1 = R() * TAU, ph2 = R() * TAU; x.lineWidth = .55; x.strokeStyle = css(col, a * .62);
    for (let k = -4; k < hh / 7.6 + 4; k++) { x.beginPath(); for (let i = 0; i <= 80; i++) { const u = i / 80, y = k * 7.600 + Math.sin(u * TAU * f + ph1 + k * .11) * 11 + Math.sin(u * TAU * f * 2.300 + ph2 - k * .2) * 5; x[i ? 'lineTo' : 'moveTo'](u * w, y); } x.stroke(); }
    /* 编织环：一圈圈正弦线错开相位，像票据和纸币上的底纹 */
    const cx = w * at, cy = hh * .5, ring = (r0, am, n, K, al) => { x.strokeStyle = css(col, al); for (let k = 0; k < K; k++) { x.beginPath(); for (let i = 0; i <= 300; i++) { const q = i / 300 * TAU, r = r0 + am * Math.sin(q * n + k / K * TAU) + am * .28 * Math.sin(q * n * 2 + ph1 - k / K * TAU); x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(q) * r, cy + Math.sin(q) * r); } x.stroke(); } }; ring(hh * .345, hh * .085, n1 + 7, 9, a); ring(hh * .19, hh * .05, n2, 6, a * .8);
  }
  /* 一页。side：1 下页（书脊在上），-1 上页（书脊在下） */
  const leaf = (w, hh, C, T, k, side, more) => bmp(w, hh, x => { const R = rng(T.seed % 6007 + k * 17); PAGE[T.look](x, w, hh, C, R); more && more(x, R); const g = side > 0 ? x.createLinearGradient(0, 0, 0, hh) : x.createLinearGradient(0, hh, 0, 0), dk = lum(C.paper) > .3 ? '70,44,18' : '0,0,0'; g.addColorStop(0, `rgba(${dk},.55)`); g.addColorStop(.025, `rgba(${dk},.30)`); g.addColorStop(.09, `rgba(${dk},.10)`); g.addColorStop(.2, 'rgba(255,255,255,.07)'); g.addColorStop(.5, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(${dk},.10)`); x.fillStyle = g; x.fillRect(0, 0, w, hh); x.globalCompositeOperation = 'destination-in'; x.fillStyle = '#000'; rr(x, 0, 0, w, hh, side > 0 ? [1, 1, 8, 8] : [8, 8, 1, 1]); x.fill(); x.globalCompositeOperation = 'source-atop'; rr(x, .4, .4, w - .8, hh - .8, side > 0 ? [1, 1, 8, 8] : [8, 8, 1, 1]); x.lineWidth = .9; x.strokeStyle = lum(C.paper) > .3 ? 'rgba(255,255,250,.55)' : 'rgba(210,220,255,.2)'; x.stroke(); });

  /* ---------- 一次烘好，同一趟共用 ---------- */
  const arts = new Map(), BW = 330, tall = () => { const b = FIN.hand().book; return Math.round(BW * b.h / b.w); };   // 宽固定画 330，高按这台手机的护照来
  function art(T) {
    const z = {w: BW, h: tall()}, key = [z.h, T.id, T.look, T.pal, T.city, T.date, T.stops.length].join('|'); if (arts.has(key)) return arts.get(key); if (arts.size > 3) arts.delete(arts.keys().next().value);
    const C = tones(T), {w, h: hh} = z, pw = w - 12, pg = hh - 7, SZ = Math.round(clamp(pg * .66, 104, 166)), A = {C, w, h: hh, pw, ph: pg, SZ, sx: pw - SZ / 2 - 13, sy: pg * .5};
    A.face = board(w, hh, C, T, 1, COVER[T.look]);
    /* 封面里子：同一种皮翻进来一圈，中间糊着衬纸 */
    A.t2 = leaf(pw, pg, C, T, 5, -1); A.inside = board(w, hh, C, T, 2, (x, a, b, c, R) => { const im = A.face; x.drawImage(im, 0, 0, im.width, 30, 0, 0, a, b); x.fillStyle = css(mx(C.cover, [0, 0, 0], .35), .8); x.fillRect(0, 0, a, b); for (let i = 0; i < 5; i++) { const o = i * .9; x.fillStyle = css(lit(C.paper, i % 2 ? -.34 : -.14)); rr(x, 6 - o * .4, 0, pw + o * .8, pg + 4.500 - o, [0, 0, 8, 8]); x.fill(); } x.save(); x.translate(6 + pw, pg); x.scale(-1, -1); x.drawImage(A.t2, 0, 0, pw, pg); x.restore(); x.fillStyle = css(C.cover, .16); rr(x, 6, 0, pw, pg, [0, 0, 8, 8]); x.fill(); });
    const lace0 = (al, col) => x => lace(x, pw, pg, T.seed, col || C.ink, al);
    A.top = leaf(pw, pg, C, T, 3, -1, x => { x.save(); x.translate(pw, pg); x.scale(-1, -1); lace0(.15)(x); x.restore(); }); A.blank = leaf(pw, pg, C, T, 4, 1, lace0(.12)); A.b2 = leaf(pw, pg, C, T, 6, 1);
    const cs = [...T.city], cn = cs.length, cols = cn < 4 ? cn : cn === 4 ? 2 : cn < 7 ? 3 : Math.ceil(cn / Math.ceil(cn / 4)), fs = Math.min(pg * .27, (A.sx - SZ / 2 - 38) / Math.max(1, cols)), rows = Array.from({length: Math.ceil(cn / Math.max(1, cols))}, (_, i) => cs.slice(i * cols, i * cols + cols).join(''));
    A.low = leaf(pw, pg, C, T, 7, 1, lace0(.17)); A.txt = bmp(pw, pg, x => { x.globalAlpha = .92; x.fillStyle = css(C.ink); x.textBaseline = 'middle'; x.textAlign = 'left'; const n = rows.length, y0 = pg * .5 - (n * fs * 1.120 + 26) / 2; x.font = `${T.look === 'paper' ? 700 : 400} ${fs}px ${C.fd}`; rows.forEach((r, i) => x.fillText(r, 20, y0 + fs * (.56 + i * 1.120))); x.font = `600 ${pg > 215 ? 17 : 14}px ${T.look === 'paper' ? '"Noto Serif SC","Songti SC",serif' : 'var(--ui),-apple-system,"PingFang SC",sans-serif'.replace('var(--ui),', '')}`; x.fillText(T.date, 21, y0 + n * fs * 1.120 + 18); x.globalAlpha = 1; });
    A.tint = bmp(pw, pg, x => { x.fillStyle = css(C.seal, lum(C.paper) > .3 ? .085 : .035); x.fillRect(0, 0, pw, pg); lace(x, pw, pg, T.seed, C.seal, .4); x.globalCompositeOperation = 'destination-in'; x.fillStyle = '#000'; rr(x, 0, 0, pw, pg, [1, 1, 8, 8]); x.fill(); });
    /* 墨漫开的边：不圆 */
    A.blot = (() => { const c = h('canvas', {width: 256, height: 256}), x = c.getContext('2d'), R = rng(T.seed % 401 + 1), a = Array.from({length: 7}, () => R() * TAU); for (let k = 0; k < 14; k++) { x.fillStyle = `rgba(0,0,0,${k > 11 ? 1 : .16})`; x.beginPath(); for (let i = 0; i <= 120; i++) { const q = i / 120 * TAU, r = (126 - k * 4) * (.86 + .05 * Math.sin(q * 3 + a[0]) + .04 * Math.sin(q * 5 + a[1]) + .03 * Math.sin(q * 9 + a[2]) + .015 * Math.sin(q * 17 + a[3])); x[i ? 'lineTo' : 'moveTo'](128 + Math.cos(q) * r, 128 + Math.sin(q) * r); } x.fill(); } return c; })();
    arts.set(key, A); return A;
  }
  const copy = (s, w, hh) => { const c = h('canvas', {width: s.width, height: s.height}); c.getContext('2d').drawImage(s, 0, 0); c.style.width = (w || s.width / Q) + 'px'; c.style.height = (hh || s.height / Q) + 'px'; return c; };
  function closed(T) { const b = FIN.hand().book, e = h('div', {class: 'pp-c'}, copy(art(T).face, b.w, b.h)); e.style.width = b.w + 'px'; e.style.height = b.h + 'px'; return e; }

  /* ---------- 会动的那一本 ---------- */
  const made = new WeakMap();
  function make(T, ctx) { if (!made.has(T)) made.set(T, build(T, ctx)); return made.get(T); }
  async function build(T, ctx) {
    try { await Promise.all([document.fonts.load('40px Rub'), document.fonts.ready]); } catch (e) {}
    const A = art(T), {C, w, h: H, pw, ph: pg} = A, hd = ctx.hand, rm = ctx.rm, [wet, dry, card] = await Promise.all([SEAL.print(T, {color: css(mx(C.seal, lum(C.paper) > .3 ? [0, 0, 0] : [255, 255, 255], .38)), px: 540}), SEAL.print(T, {color: css(C.seal), px: 540}), CARD.make(T), FIN.petReady(['idle', 'cheer'])]);
    /* 摆在哪：书脊的高度和整本缩多少（矮屏要缩） */
    const bs = hd.book.w / BW, ko = bs, sy = hd.book.y, cx = ctx.W / 2;
    const st = h('div', {class: 'pp-st'}), g1 = h('div', {class: 'pp-g'}), g2 = h('div', {class: 'pp-g'}), css3 = {'--pp-paper': css(C.paper), '--pp-ink': css(C.ink), '--pp-seal': css(C.seal)}; Object.entries(css3).forEach(([k, v]) => st.style.setProperty(k, v));
    const at = (e, l, t, a, b) => { Object.assign(e.style, {left: l + 'px', top: t + 'px', width: a + 'px', height: b + 'px'}); return e; };
    /* 一块能转的板：正面 f，反面 b（反面的画上下颠倒着放，翻过去才正） */
    const quad = (W, L, f, b) => { const s = h('div', {class: 'pp-sh'}), e = at(h('div', {class: 'pp-q'}, f, b, s), -W / 2, 0, W, L); return {e, f, b, s, L}; };
    const slice = (src, i, back) => { const l = pg / N, c = h('canvas', {width: src.width, height: Math.ceil((l + .8) * Q)}), x = c.getContext('2d'); if (back) { x.translate(0, 0); x.scale(1, -1); x.drawImage(src, 0, -(src.height - i * l * Q)); } else x.drawImage(src, 0, -i * l * Q); return c; };
    const strips = (front, back) => Array.from({length: N}, (_, i) => quad(pw, pg / N + .8, slice(front, i), slice(back, i, 1)));
    const flipV = c => { const o = h('canvas', {width: c.width, height: c.height}), x = o.getContext('2d'); x.translate(0, c.height); x.scale(1, -1); x.drawImage(c, 0, 0); return o; };
    /* 盖过印的下页（清点时翻走的那一面） */
    const SZ = A.SZ, sk = SZ / (SEAL.size || 144), done = copy(A.low); { const x = done.getContext('2d'); x.scale(Q, Q); x.drawImage(A.tint, 0, 0, pw, pg); x.drawImage(A.txt, 0, 0, pw, pg); x.drawImage(dry, A.sx - SZ / 2, A.sy - SZ / 2, SZ, SZ); }
    const base = at(copy(A.inside), -w / 2, 0, w, H), bare = ![T.photos, T.clues, T.items, T.dice].some(a => a && a.length), b2 = at(copy(A.b2), -pw / 2, 0, pw, pg), low = at(copy(A.low), -pw / 2, 0, pw, pg), tint = at(h('canvas', {width: pw * Q, height: pg * Q}), -pw / 2, 0, pw, pg), tx = tint.getContext('2d'), b2x = b2.getContext('2d'), txt = at(copy(A.txt), -pw / 2, 0, pw, pg), P0 = at(copy(wet), A.sx - pw / 2 - SZ / 2, A.sy - SZ / 2, SZ, SZ), P1 = at(copy(dry), A.sx - pw / 2 - SZ / 2, A.sy - SZ / 2, SZ, SZ);
    if (bare) { const bz = Math.min(214, pg * .8); b2x.scale(Q, Q); b2x.fillStyle = css(C.seal, .06); rr(b2x, 0, 0, pw, pg, [1, 1, 8, 8]); b2x.fill(); lace(b2x, pw, pg, T.seed, C.seal, .3, .5); b2x.drawImage(await SEAL.print(T, {color: css(C.seal), px: 560}), pw / 2 - bz / 2, pg / 2 - bz / 2, bz, bz); }
    const cov = quad(w, H, copy(A.face), flipV(A.inside)), edge = at(h('div', {class: 'pp-q'}), -w / 2 + 5, 0, w - 10, 4); edge.style.background = css(lit(C.cover, -.2)); const top = at(copy(A.top), -pw / 2, -pg, pw, pg), t2 = at(copy(A.t2), -pw / 2, -pg, pw, pg), fly = strips(A.blank, A.top), turn = strips(done, A.t2), shU = at(h('div', {class: 'pp-sh'}), -pw / 2, -pg, pw, pg), shD = at(h('div', {class: 'pp-sh'}), -pw / 2, 0, pw, pg); shU.style.background = 'linear-gradient(0deg,rgba(0,0,0,.75),rgba(0,0,0,.1))'; shD.style.background = 'linear-gradient(180deg,rgba(0,0,0,.75),rgba(0,0,0,.1))';
    const F = TALLY.fill(T, {w: pw, h: pg, rm}), kt = at(h('div', {class: 'pp-k'}, F.top), -pw / 2, -pg, pw, pg), kb = at(h('div', {class: 'pp-k'}, F.bottom), -pw / 2, 0, pw, pg);
    /* 标题固定在 hand.title 的正中。宠物趴在它右边那块空处；标题太长没有空处，就从纪念卡右边探出来 */
    const tq = hd.title, TMAX = ctx.W - 40, mc = h('canvas', {}).getContext('2d'), fam = C.fd, fsz = {}, tw1 = s => { mc.font = `700 100px ${fam}`; return Math.max(1, mc.measureText(s).width); }, fit = s => fsz[s] || (fsz[s] = Math.min(tq.size, TMAX / tw1(s) * 100)), side = (ctx.W - tw1(T.name) / 100 * fit(T.name)) / 2, beside = side < 60;
    const pet = h('canvas', {class: 'pp-pet', width: 480, height: 508}), PW = Math.round(beside ? Math.min(86, ctx.W * .21) : Math.min(84, side - 14)); pet.style.width = PW + 'px'; pet.style.height = PW * 508 / 480 + 'px'; const pb = h('div', {class: 'pp-pb'}); pb.append(pet); pb.style.height = beside ? '100%' : (sy - H * ko + 3).toFixed(1) + 'px'; /* 护照上沿以下不露身子 */
    const ttl = h('div', {class: 'pp-t'}); const tool = SEAL.tool(T), tw = at(h('div', {class: 'pp-tl'}, tool.el), 0, 0, 0, 0); tool.el.style.left = tool.el.style.top = '0px';
    const SW = 380, SH = 340, sq = 1.5, spl = at(h('canvas', {width: SW * sq, height: SH * sq}), A.sx - pw / 2 - SW * .62, A.sy - SH * .52, SW, SH), sx = spl.getContext('2d');
    top.style.transformOrigin = t2.style.transformOrigin = kt.style.transformOrigin = '50% 100%';
    g1.append(base, b2, low, tint, txt, P0, P1, shD, cov.e, edge, ...fly.map(s => s.e), top, shU); g2.append(kb, ...turn.map(s => s.e), t2, kt, spl, tw); st.append(...(beside ? [g1, pb] : [pb, g1]), card.el, g2, ttl);
    const vis = (e, v) => { v = v ? '' : 'hidden'; if (e.style.visibility !== v) e.style.visibility = v; }, op = (e, v) => { v = v.toFixed(3); if (e._o !== v) { e._o = v; e.style.opacity = v; } }, tf = (e, v) => { if (e._t !== v) { e._t = v; e.style.transform = v; } };

    let fr = 0; const front = v => { if (fr !== v) { fr = v; cov.e.style.zIndex = edge.style.zIndex = v ? 5 : ''; } };
    /* 一块板转到 a 度；y、z 是它上边那条轴在哪 */
    const turnQ = (q, y, z, a) => { const r = a * Math.PI / 180, y1 = y + q.L * Math.cos(r), z1 = z + q.L * Math.sin(r), front = y1 * P / (P - z1) > y * P / (P - z), c = Math.cos(r); tf(q.e, `perspective(${P}px) translate3d(0,${y.toFixed(2)}px,${z.toFixed(2)}px) rotateX(${a.toFixed(2)}deg)`); if (q.f) { vis(q.f, front); vis(q.b, !front); op(q.s, front ? clamp((1 - c) * .42, 0, .5) : clamp((1 + c) * .3, 0, .42)); } return [y1, z1]; };
    /* 一整张纸翻到 p：先是外沿被提起来，后半段外沿拖在后面 */
    const bend = (S, p) => { let y = 0, z = 0; const b = .5 * Math.sin(TAU * p), l = pg / N; S.forEach((q, i) => { const s = (i + .5) / N, u = clamp(p + b * (s - .42), 0, 1), a = 180 * u * u * (3 - 2 * u), r = a * Math.PI / 180; turnQ(q, y, z, a); y += l * Math.cos(r); z += l * Math.sin(r); }); };
    const show = (S, v) => { S.want = v; }, idle = S => { S.want = false; }, settle = S => { if (S.on === !!S.want) return; S.on = !!S.want; S.forEach(q => { vis(q.e, S.on); }); };
    const group = (y, s, rx, rz, dx) => { const m = `translate3d(${(cx + (dx || 0)).toFixed(2)}px,${y.toFixed(2)}px,0) perspective(1100px) rotateX(${(rx || 0).toFixed(2)}deg) rotateZ(${(rz || 0).toFixed(2)}deg) scale(${s.toFixed(4)})`; tf(g1, m); tf(g2, m); };
    let cur = null; const title = (s, f) => { if (cur !== s) { cur = s; ttl.replaceChildren(...[...s].map(c => h('i', {text: c === ' ' ? '\u00a0' : c}))); const z = fit(s); if (ttl._z !== z) { ttl._z = z; ttl.style.fontSize = z + 'px'; ttl.style.top = tq.y - z / 2 + 'px'; } } [...ttl.children].forEach((e, i) => { const o = f(i, ttl.children.length); tf(e, `translate3d(0,${(o.y || 0).toFixed(2)}px,0)`); op(e, o.o == null ? 1 : o.o); }); };
    const cardLie = {x: cx, y: sy - pg * .5 * ko, s: pg * .93 / 392 * ko, rz: -4};
    const petX = beside ? cx + 280 * cardLie.s / 2 : ctx.W - 10 - PW, petAt = (up, dy = 0) => { tf(pet, beside ? `translate3d(${(petX - PW * (1 - .84 * up)).toFixed(2)}px,${(cardLie.y - PW * .62 + dy).toFixed(2)}px,0)` : `translate3d(${petX}px,${(sy - H * ko - up * PW * .72 + (1 - up) * 4 + dy).toFixed(2)}px,0)`); vis(pet, up > .01); };
    const setCard = (o, a) => { card.set({...o, o: a, sh: o.sh == null ? 1 : o.sh}); vis(card.el, a > .001); };
    const toolAt = (dx, dy, hh, s = 1) => { tf(tw, `translate3d(${(A.sx - pw / 2 + dx).toFixed(2)}px,${(A.sy + dy).toFixed(2)}px,0) scale(${(s * sk).toFixed(4)})`); tool.set(clamp(hh, 0, 1)); };
    /* 墨从印那里漫开，走到哪，花纹的颜色跟到哪 */
    let tl = -1; const spread = u => { vis(tint, u > 0); if (u === tl) return; tl = u; tx.setTransform(1, 0, 0, 1, 0, 0); tx.globalCompositeOperation = 'source-over'; tx.clearRect(0, 0, tint.width, tint.height); if (u <= 0) return; tx.drawImage(A.tint, 0, 0); if (u >= 1) return; const r = (30 + u * pw * 1.05) * Q; tx.globalCompositeOperation = 'destination-in'; tx.drawImage(A.blot, A.sx * Q - r, A.sy * Q - r, r * 2, r * 2); };
    const R = rng(T.seed % 3571 + 9), drops = Array.from({length: 42}, (_, i) => { const q = R() * TAU, far = Math.pow(R(), .8); return {q, r0: (58 + R() * 14) * sk, d: 14 + far * 118, k: i < 7 ? 3.4 + R() * 1.900 : .9 + R() * 2.100, up: 14 + R() * 46, ms: 170 + R() * 260, a: R() * TAU, e: .75 + R() * .25}; });
    const inkC = css(C.seal), inkD = css(mx(C.seal, [0, 0, 0], .4)); let sl = -1;
    const splash = t => { const on = t > 0 && t < 850; vis(spl, on); if (!on || t === sl) return; sl = t; sx.setTransform(sq, 0, 0, sq, 0, 0); sx.clearRect(0, 0, SW, SH); const ox = SW * .62, oy = SH * .52; drops.forEach(p => { const u = clamp(t / p.ms, 0, 1), e = 1 - Math.pow(1 - u, 1.700), r = p.r0 + p.d * e, X = ox + Math.cos(p.q) * r, Y = oy + Math.sin(p.q) * r, z = 4 * u * (1 - u) * p.up, onP = X - ox > -A.sx + 4 && X - ox < pw - A.sx - 4 && Y - oy > -A.sy + 4 && Y - oy < pg - A.sy - 4; const fade = u < 1 ? 1 : onP ? 1 - seg(t, p.ms + 200, 840) : 0; if (fade <= 0) return; sx.globalAlpha = fade;
        if (u < 1) { if (onP) { sx.fillStyle = `rgba(0,0,0,${.22 * (1 - z / 90)})`; sx.beginPath(); sx.ellipse(X + z * .25, Y + z * .35, p.k * 1.1, p.k * .8, 0, 0, 7); sx.fill(); } const k = p.k * (1 + z / 70), g = sx.createRadialGradient(X - k * .35, Y - z - k * .4, 0, X, Y - z, k); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.28, inkC); g.addColorStop(1, inkD); sx.fillStyle = g; sx.beginPath(); sx.arc(X, Y - z, k, 0, 7); sx.fill(); }
        else { sx.fillStyle = inkC; sx.beginPath(); sx.ellipse(X, Y, p.k * 1.250, p.k * 1.250 * p.e, p.a, 0, 7); sx.fill(); for (let i = 0; i < 3; i++) { const q = p.q + (i - 1) * .5; sx.beginPath(); sx.arc(X + Math.cos(q) * p.k * 1.700, Y + Math.sin(q) * p.k * 1.700, p.k * .22, 0, 7); sx.fill(); } } }); sx.globalAlpha = 1; };

    /* ---------- 每一刻 ---------- */
    let buzz = 0;
    const flat = () => { if (cov.e.parentNode !== g1) { g1.insertBefore(cov.e, fly[0].e); g1.insertBefore(edge, fly[0].e); } /* 打开、摆平的样子，三段都从这里改起 */ front(false); idle(fly); idle(turn); vis(edge, 0); [base, b2, low, txt].forEach(e => vis(e, 1)); vis(top, 1); [t2, kt, kb].forEach(e => vis(e, 0)); [low, txt, tint, P1, t2].forEach(e => op(e, 1)); turnQ(cov, 0, 0, 180); tf(t2, 'none'); tf(kt, 'none'); op(pet, 1); op(shU, 0); op(shD, 0); op(kt, 1); op(kb, 1); op(st, 1); vis(P0, 0); vis(P1, 0); vis(tw, 0); spread(0); splash(0); group(sy, ko); setCard(cardLie, 1); };
    const nn = Math.max(1, [...T.name].length), name = (t, a) => title(T.name, i => { const u = seg(t, a + i * 200 / nn, a + i * 200 / nn + 340, E.out3); return {y: 20 * (1 - u), o: u}; });
    function pass(t, D) {
      flat(); if (rm) { op(st, seg(t, 0, D * .7)); name(9e9, 0); petAt(1); vis(tw, 1); toolAt(0, 0, 1); return; }
      const c0 = {x: hd.card.x, y: hd.card.y, s: hd.k}, k = seg(t, 0, 640, E.io), k2 = seg(t, 1090, 1330, E.in2), hov = {x: cx, y: cardLie.y - 4 * ko, s: cardLie.s * 1.1}, b = t > 1330 ? Math.exp(-(t - 1330) / 60) * Math.sin((t - 1330) / 26) : 0;
      setCard({x: mix(mix(c0.x, hov.x, k), cardLie.x, k2), y: mix(mix(c0.y, hov.y, k), cardLie.y, k2), s: mix(mix(c0.s, hov.s, k), cardLie.s, k2), rz: mix(3 * Math.sin(k * Math.PI) - 1.500 * k, cardLie.rz, k2), ry: 14 * Math.sin(k * Math.PI), rx: 9 * Math.sin(k * Math.PI), sh: seg(t, 560, 1000) * mix(.45, 1, k2)}, 1);
      const r = seg(t, 60, 680, u => 1 - Math.pow(1 - u, 4)); group(mix(ctx.H + 60, sy, r) + b * 2, ko, 34 * (1 - r), 5 * (1 - r));
      const o = seg(t, 520, 1030, E.io), f = seg(t, 640, 1230, E.io), [ey, ez] = turnQ(cov, 0, 0, 180 * o); front(o < .5); if (o > 0 && o < 1) { vis(edge, 1); turnQ({e: edge, L: 4}, ey, ez, 180 * o + 90); } vis(top, f >= 1); if (o < 1) { vis(low, o > .02); vis(txt, o > .02); } if (f < 1) { show(fly, o > .02); if (o > .02) bend(fly, f); vis(b2, 0); } op(shD, o > .02 && f < .5 ? .5 * Math.sin(f * Math.PI) : 0);
      name(t, 900); petAt(seg(t, 1300, 1620, E.back)); const q = seg(t, 1330, D - 40, E.out3); vis(tw, q > 0); toolAt(150 * (1 - q), 96 * (1 - q), 1, mix(1.12, 1, q));
    }
    const HIT = 290, LAG = 60;
    function press(t, D) {
      flat(); name(9e9, 0);
      if (rm) { const u = seg(t, 0, D * .8); vis(P1, 1); op(P1, u); spread(1); op(tint, u); vis(tw, u < .5); op(tw, Math.max(0, 1 - u * 2)); toolAt(0, 0, 1); petAt(1); FIN.pet(pet, 'cheer', 330); return; }
      const up = seg(t, 0, 175, E.out2), dn = seg(t, 175, HIT, E.in3), g = t - HIT, after = Math.max(0, g - LAG), li = seg(after, 0, 200, E.out2), go = seg(after, 110, 480, E.in2), j = g > 0 ? Math.exp(-g / 85) : 0;
      if (g < 0) buzz = 0; else if (!buzz && g < 300) { buzz = 1; ctx.vib && ctx.vib([26, 30, 12]); }
      group(sy + (g > 0 ? 7 * j * Math.cos(g / 24) : -2 * up * (1 - dn)), ko * (g > 0 ? 1 - .012 * j : 1), g > 0 ? 1.600 * j * Math.sin(g / 20) : 0, g > 0 ? -.7 * j * Math.cos(g / 30) : 0); setCard({...cardLie, y: cardLie.y - (g > 0 ? 5 * j * Math.abs(Math.sin(g / 34)) * 2 : 0), rz: cardLie.rz + (g > 0 ? 1.600 * j * Math.sin(g / 40) : 0)}, 1);
      vis(tw, go < 1); const hh = g < 0 ? mix(1, 0, dn) : li; toolAt(go * 190, -18 * up * (1 - dn) + go * 150, hh, 1 + .06 * up * (1 - dn) + .05 * go);
      if (g >= 0) { vis(P0, 1); vis(P1, 1); op(P1, 1); op(P0, 1 - seg(after, 220, 780, E.io)); spread(seg(after, 80, 740, E.out2)); splash(g + 1); }
      petAt(1, g > 0 ? 12 * Math.exp(-g / 70) : 0); FIN.pet(pet, after > 160 ? 'cheer' : 'idle', after > 160 ? after - 160 : t);
    }
    function tally(t, D, over) {
      flat(); const f = rm ? seg(t, 0, D * .5) : seg(t, 20, 555, E.io), ft = t * 1.13; vis(P1, 0);   // 清点那两页自己排到 2080，这里只有 2000，略快一点放完
      if (rm) { const a = 1 - seg(f, 0, .5), b = seg(f, .5, 1); vis(t2, 1); op(t2, 1 - a); vis(kt, b > 0); vis(kb, b > 0); op(kt, b); op(kb, b); vis(P1, a > 0); spread(a > 0 ? 1 : 0); [low, txt, tint, P1].forEach(e => op(e, a)); setCard(cardLie, a); }
      else { spread(0); vis(b2, 1); vis(low, f <= 0); vis(txt, f <= 0); vis(P1, f <= 0); vis(kb, 1); if (f < 1) { show(turn, 1); bend(turn, f); op(shD, .55 * (1 - seg(f, .2, .75))); op(shU, .5 * seg(f, .25, .6)); setCard(cardLie, 1); } else { vis(t2, 1); vis(kt, 1); setCard(cardLie, 0); } if (f <= 0) spread(1); }
      const kp = seg(t, 0, 200, E.in2); if (rm) { petAt(1); op(pet, 1 - seg(f, 0, .5)); vis(pet, f < .5); } else petAt(1 - kp); F.frame(ft, D);
      const says = q => String(F.title(Math.max(0, q * 1.13), D)), s = says(t); let age = 200; if (!rm) for (let q = 10; q < 200; q += 10) if (t >= q && says(t - q) !== s) { age = q; break; } const p = seg(age, 0, 160, E.out3); title(s, () => ({y: 10 * (1 - p), o: .2 + .8 * p}));
      /* 合上：上半本翻下来盖住，再走到 hand.book 的正中 */
      if (over > 0) { if (rm) { op(st, 1 - seg(over, 0, 160)); return; } const u = seg(over, 0, 215, q => q * q * (1.6 - .6 * q)), a = 180 * (1 - u), m = seg(over, 40, 215, E.io), hide = 1 - seg(over, 0, 110); [...ttl.children].forEach(e => op(e, hide)); turnQ(cov, 0, 0, a); vis(top, 0); vis(edge, u < 1); g2.insertBefore(cov.e, t2); g2.insertBefore(edge, t2); turnQ({e: edge, L: 4}, H * Math.cos(a * Math.PI / 180), H * Math.sin(a * Math.PI / 180), a + 90); if (a > 90.500) [t2, kt].forEach(e => op(e, 1)); [t2, kt].forEach(e => { vis(e, a > 90.500); tf(e, `perspective(${P}px) rotateX(${(a - 180).toFixed(2)}deg)`); }); vis(kb, a > 1); op(shD, .5 * u); group(mix(sy, hd.book.y - hd.book.h / 2, m), mix(ko, bs, m)); }
    }
    const D3 = {pass, press, tally}, CLOSE = 260;
    return {el: st, CLOSE, mount(r) { if (st.parentNode !== r) r.append(st); }, draw(k, t, D, over = 0) { D3[k](t, D, over); settle(fly); settle(turn); if (k !== 'press') FIN.pet(pet, 'idle', t); vis(cov.e, 1); }, live(k, n, hold) { if (rm || !hold || k !== 'pass') return; FIN.pet(pet, 'idle', n); toolAt(0, -3 + 3 * Math.cos(n / 420), 1); }};
  }
  return {closed, make, tones, art, CLOSE: 260};
})();
['pass', 'press', 'tally'].forEach(k => FIN.scene(k, {async build(r, T, ctx) { r.style.background = k === 'tally' ? '' : '#000'; const B = await BOOK.make(T, ctx); return {keep: k === 'tally' ? B.CLOSE : 0, frame(t, D, over) { B.mount(r); if (k === 'tally') { r.style.background = over > 0 ? 'none' : '#000'; r.style.zIndex = 2; } B.draw(k, t, D, over); }, live(n, hold) { B.live(k, n, hold); }}; }}));

/* ===== 引擎：小程序 subpackageMember/signup/glass-deck.js 加上侧转、亮边、落笔。业主点头后整段搬回去，别在这里改排版 ===== */
const GLASS = (() => { const module = {};
/* subpackageMember/signup/glass-deck.js —— 票夹玻璃卡带(WebGL)
 *
 * 业主 2026-12-13 指定参考:rit3zh/expo-glass-carousel(MIT)。照它的三件事做:
 *   ① 背景 = 当前票封面重度模糊,随拖动在相邻两张之间渐变;
 *   ② 卡面 = 封面铺满,下半截渐渐糊开并压一层封面主色,白字居中写在糊开的那段上;
 *   ③ 屏幕两侧一圈玻璃透镜:靠边的卡被放大、拉伸、带一点色散(镜头着色器逐值移植自参考的 LENS_SHADER)。
 * 运动也照参考:手指 1:1 拖、按甩速投影落点、弹簧(170 / 0.92)回位,速度越快卡越缩(最多 25%)。
 *
 * 本模块不碰 wx:只拿一个 WebGL 上下文和几个注入函数(读图 / 建 2D 画布 / 要下一帧),
 * 所以浏览器里的核对页和小程序用的是同一份代码。坐标一律 CSS px,内部按 dpr 放大。 */

const LENS = { rim: 46, pull: 23, blur: 54, pinch: 0.1 };
const MOTION = { friction: 0.865, frameMs: 1000 / 60, maxFrameMs: 64, springStepMs: 4, stiffness: 170, damping: 0.92, flickVelocity: 280, flickIdleMs: 90, shrinkMax: 60, shrinkAttack: 0.25, shrinkDecay: 0.1, shrinkAmount: 0.25 };
/* 卡片手感(业主 2026-12-23,参考 ref-card-spring.mp4)。角度:ry > 0 右边往里沉,rx > 0 下边往里沉 */
const TILT = { rest: -8, ry: 9, rx: 7, side: 15, drag: 0.35, k: 150, z: 0.32, swayK: 120, swayZ: 0.26, sway: 0.26, swayMax: 9, press: 0.012, flatMs: 110 };
const INK_T = { from: 0.3, base: 420, per: 150, max: 1700 };   // 落笔:离停稳还差 0.3 张时起笔;每个字约 150ms
const TAP_SLOP = 8;
const DRAG_SLOP = 6;
const SOLO = 0.25;            // 只有一张票:拉伸 = 手指位移的 25%
const SMALL_W = 36;           // 模糊用的小图宽(px),高按卡比例
const FLIP_OUT_MS = 180;      // 正面转到 90°(与 wxss .gback 的过渡对齐)
const FLIP_IN_MS = 260;
const FLIP_IN_DELAY = 180;
const NUDGE_STEP = 48 / 560;
const NUDGE_MS = 240;
const NUDGE_DELAY = 600;
const NO_IMG_TINT = [0.16, 0.17, 0.2];
const NO_IMG = { tint: NO_IMG_TINT, crop: [0, 0, 1, 1], hasImg: false, smallTexel: [1, 1] };
const INK = '#fff'; /* ds-ok: 画布上的卡面白字,2D 画布读不到 CSS token */

const VS_QUAD = 'attribute vec2 aPos;void main(){gl_Position=vec4(aPos,0.,1.);}';

const VS_CARD = [
  'attribute vec2 aPos;attribute float aW;attribute vec2 aUV;varying vec2 vUV;',
  'void main(){vUV=aUV;gl_Position=vec4(aPos*aW,0.,aW);}'
].join('\n');

const FS_CARD = [
  'precision mediump float;',
  'varying vec2 vUV;',
  'uniform sampler2D uImg;uniform sampler2D uSmall;uniform sampler2D uText;',
  'uniform vec4 uCrop;uniform vec2 uSize;uniform vec2 uTexel;uniform float uRad;uniform float uPx;',
  'uniform sampler2D uInk;uniform vec4 uInkBox;uniform float uInkP;uniform vec3 uLight;uniform float uSheen;',
  'uniform float uAlpha;uniform float uGray;uniform float uHasImg;uniform vec3 uTint;',
  'vec3 blurSmall(vec2 uv){',
  '  vec3 c=vec3(0.);float w=0.;',
  '  for(int y=-2;y<=2;y++){for(int x=-2;x<=2;x++){',
  '    vec2 o=vec2(float(x),float(y));float k=exp(-dot(o,o)/4.5);',
  '    c+=texture2D(uSmall,clamp(uv+o*uTexel*1.6,0.,1.)).rgb*k;w+=k;}}',
  '  return c/w;}',
  'void main(){',
  '  vec2 p=(vUV-.5)*uSize;vec2 q=abs(p)-(uSize*.5-uRad);',
  '  float d=length(max(q,0.))+min(max(q.x,q.y),0.)-uRad;',
  '  float m=clamp(.5-d*uPx,0.,1.);',
  '  if(m<=0.){discard;}',
  '  vec3 col;',
  '  if(uHasImg>.5){',
  '    col=texture2D(uImg,uCrop.xy+vUV*uCrop.zw).rgb;',
  '    if(vUV.y>.38){col=mix(col,blurSmall(vUV),smoothstep(.38,.86,vUV.y));}',
  '  }else{col=mix(uTint*1.5,uTint*.7,vUV.y);}',
  '  float t=vUV.y;',
  '  float ta=t<.4?0.:(t<.64?(t-.4)/.24*.5:.5+(t-.64)/.36*.42);',
  '  col=mix(col,uTint,ta);',
  '  vec4 tx=texture2D(uText,vUV);col=mix(col,tx.rgb,tx.a);',
  '  vec2 iv=(vUV-uInkBox.xy)/uInkBox.zw;',
  '  if(uInkP>0.&&iv.x>0.&&iv.x<1.&&iv.y>0.&&iv.y<1.){vec4 k=texture2D(uInk,iv);col=mix(col,vec3(1.),k.g*smoothstep(k.r-.012,k.r+.012,uInkP*1.03-.012));}',
  '  float g=dot(vUV-vec2(.5),vec2(.94,.34))-uSheen;col+=vec3(.075)*exp(-g*g*16.);',
  // 细亮边:朝光的那条边最亮,沿着边慢慢暗下去
  '  vec2 n=(q.x>0.&&q.y>0.)?normalize(q)*sign(p):(q.x>q.y?vec2(sign(p.x),0.):vec2(0.,sign(p.y)));',
  '  float rim=smoothstep(-1.7,-1.,d)*(1.-smoothstep(-.55,.1,d));',
  '  float face=max(dot(n,uLight.xy),0.);float along=.5+.5*dot(p/(uSize*.5),uLight.xy);',
  '  col=mix(col,vec3(1.),rim*(.05+uLight.z*face*face*along*along));',
  '  float l=dot(col,vec3(.299,.587,.114));col=mix(col,vec3(l),uGray);',
  '  float a=m*uAlpha;gl_FragColor=vec4(col*a,a);',
  '}'
].join('\n');

// 背景:两张小图(已按卡比例裁好)放大铺满屏、再糊一遍,按拖动进度渐变,压暗 30%
const FS_BG = [
  'precision mediump float;',
  'uniform sampler2D uA;uniform sampler2D uB;uniform float uMix;uniform vec2 uRes;uniform vec2 uTexel;uniform float uSx;',
  'uniform float uHasA;uniform float uHasB;uniform vec3 uTintA;uniform vec3 uTintB;',
  'vec3 soft(sampler2D s,vec2 uv){',
  '  vec3 c=vec3(0.);float w=0.;',
  '  for(int y=-2;y<=2;y++){for(int x=-2;x<=2;x++){',
  '    vec2 o=vec2(float(x),float(y));float k=exp(-dot(o,o)/5.);',
  '    c+=texture2D(s,clamp(uv+o*uTexel*2.4,0.,1.)).rgb*k;w+=k;}}',
  '  return c/w;}',
  'void main(){',
  '  vec2 f=gl_FragCoord.xy/uRes;vec2 uv=vec2(.5+(f.x-.5)*uSx,1.-f.y);uv=.5+(uv-.5)/1.1;',
  '  vec3 a=uHasA>.5?soft(uA,uv):uTintA;vec3 b=uHasB>.5?soft(uB,uv):uTintB;',
  '  vec3 c=mix(a,b,uMix)*.7;',
  '  c*=mix(1.,.72,smoothstep(.62,1.,1.-f.y));',
  '  gl_FragColor=vec4(c,1.);',
  '}'
].join('\n');

// 屏边的玻璃:只作用在左右最外面 rim 这么宽。越靠边拉得越长(取样往里收)、糊得越开、三色错得越开,上下略收窄
const FS_LENS = [
  'precision highp float;',
  'uniform sampler2D uTex;uniform vec2 uRes;uniform vec2 uSize;uniform float uCy;uniform vec4 uRim;',   // uRim = 宽, 拉长, 糊开(都是 px), 收窄
  'float gauss(float x,float w){float v=x/w;return exp(-v*v);}',
  'vec4 S(vec2 p){return texture2D(uTex,clamp(vec2(p.x,uSize.y-p.y)/uSize,0.,1.));}',
  'void main(){',
  '  vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uRes*uSize;',
  '  float e=min(p.x,uSize.x-p.x),f=1.-clamp(e/uRim.x,0.,1.);f*=f;',
  '  if(f<=0.){gl_FragColor=S(p);return;}',
  '  float side=p.x<uSize.x*.5?1.:-1.;',
  '  vec2 q=vec2(p.x+side*uRim.y*f,p.y+(p.y-uCy)*uRim.w*f);',
  '  float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));',
  '  vec4 c=vec4(0.);vec4 w=vec4(0.);',
  '  for(int i=0;i<18;i++){',
  '    float t=(float(i)+jitter)/18.;',
  '    vec3 rgb=vec3(gauss(t-.14,.27),gauss(t-.5,.27),gauss(t-.86,.27));',
  '    vec4 ww=vec4(rgb,(rgb.x+rgb.y+rgb.z)/3.);',
  '    c+=S(q+vec2(side*uRim.z*f*(t-.5),0.))*ww;w+=ww;}',
  '  gl_FragColor=c/w*(1.-.3*f);',
  '}'
].join('\n');

function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
function mod(a, n) { return ((a % n) + n) % n; }
function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
function easeIn(t) { return t * t * t; }

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s));
  return s;
}
function program(gl, vs, fs, names) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
  const u = {};
  names.forEach(n => { u[n] = gl.getUniformLocation(p, n); });
  return { p, u };
}
/* 2D 画布 → 纹理:走 getImageData,小程序与浏览器都认 */
function canvasTexture(gl, cv) {
  const w = cv.width, h = cv.height;
  const data = cv.getContext('2d').getImageData(0, 0, w, h).data;
  const t = texture(gl, null);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
  return t;
}
function texture(gl, src) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  return t;
}

/* 卡面两行小字:类型 / 剩余;场次票是「时间 / 地点」。拆在第一个「 · 」处 */
function subLines(sub) {
  const s = String(sub || '');
  const k = s.indexOf(' · ');
  return k < 0 ? [s, ''] : [s.slice(0, k), s.slice(k + 3)];
}

/* 按宽度把标题折成最多两行,放不下就缩字,最后一行仍放不下才加省略号 */
function fitTitle(ctx, text, maxW, sizes, font) {
  const s = String(text);
  // 先求一行放下;两行时优先在「 · 」处断,其次按宽度折,但末行不许只剩一两个字
  for (let i = 0; i < sizes.length; i++) {
    ctx.font = font(sizes[i]);
    if (ctx.measureText(s).width <= maxW) return { size: sizes[i], lines: [s] };
  }
  const dot = s.indexOf(' · ');
  for (let i = 0; i < sizes.length; i++) {
    ctx.font = font(sizes[i]);
    if (dot > 0) {
      const a = s.slice(0, dot), b = s.slice(dot + 3);
      if (ctx.measureText(a).width <= maxW && ctx.measureText(b).width <= maxW) return { size: sizes[i], lines: [a, b] };
    }
    const lines = wrap(ctx, s, maxW);
    if (lines.length === 2 && Array.from(lines[1]).length >= 3) return { size: sizes[i], lines };
    if (lines.length === 2) return { size: sizes[i], lines: balance(ctx, s, maxW) };
  }
  const size = sizes[sizes.length - 1];
  ctx.font = font(size);
  const lines = wrap(ctx, text, maxW).slice(0, 2);
  let last = lines[1];
  while (last.length > 1 && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
  lines[1] = last + '…';
  return { size, lines };
}
/* 两行等分:从中间往两边找第一个两半都放得下的断点 */
function balance(ctx, text, maxW) {
  const ch = Array.from(text), mid = Math.floor(ch.length / 2);
  for (let d = 0; d <= mid; d++) {
    for (const k of [mid + d, mid - d]) {
      if (k <= 0 || k >= ch.length) continue;
      const a = ch.slice(0, k).join('').trim(), b = ch.slice(k).join('').trim();
      if (ctx.measureText(a).width <= maxW && ctx.measureText(b).width <= maxW) return [a, b];
    }
  }
  return wrap(ctx, text, maxW).slice(0, 2);
}
function wrap(ctx, text, maxW) {
  const out = [];
  let line = '';
  for (const ch of String(text)) {
    if (line && ctx.measureText(line + ch).width > maxW) { out.push(line); line = ch.trim() ? ch : ''; } else line += ch;
  }
  if (line) out.push(line);
  return out.length ? out : [''];
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

class GlassDeck {
  /* opts: { gl, width, height, dpr, card: {x, y, w, h, r}, gap, font,
             band: {top, height, screen}(可选:画布只是屏上 top 起的一条,screen = 整屏高;此时不画背景、画布透明),
             loadImage(src, cb(img|null)), makeCanvas(w, h), requestFrame(fn), now(),
             onIndex(i), onTap(where), onBg(lo, hi, mix)(可选:条带模式下背景在 WXML,拖动时告诉页面两张封面的混合比) } */
  constructor(opts) {
    this.o = opts;
    const gl = this.gl = opts.gl;
    this.W = opts.width; this.H = opts.height; this.dpr = opts.dpr;
    this.band = opts.band || null;
    this.card = opts.card;
    this.slot = opts.card.w + (opts.gap || 12);
    this.cards = [];
    this.res = {};               // 票 key → { sig, text }:卡面字;视野外的停下来再一帧画一张(warm)
    this.imgs = {};              // 封面地址 → { img, small, tint, crop, hasImg }:同一张封面多张票共用,只读一次、只传一次 GPU
    this.scroll = 0; this.target = 0; this.velocity = 0; this.prevScroll = 0; this.energy = 0; this.moveIdle = 0;
    this.index = 0; this.n = 0; this.wrapOn = false;
    this.drag = null; this.flip = { on: false, rot: 0, anim: null, side: 0 }; this.sideAlpha = 1;
    this.enter = null; this.nudge = null; this.nudgeAt = 0; this.nudgeWait = false;
    this.tl = { rx: 0, ry: 0, vx: 0, vy: 0, p: 0, vp: 0 }; this.sw = { a: 0, v: 0 }; this.touch = null; this.flat = null; this.speed = 0; this.ink = {};
    this.spread = 0; this.hideCentre = false; this.only = -1;   // 进游戏:周围的卡退下去,正中那张交给开场
    this.last = 0; this.raf = false; this.dead = false; this.bgSent = '';
    this.pending = 0;

    this.pCard = program(gl, VS_CARD, FS_CARD, ['uImg', 'uSmall', 'uText', 'uCrop', 'uSize', 'uTexel', 'uRad', 'uPx', 'uAlpha', 'uGray', 'uHasImg', 'uTint', 'uInk', 'uInkBox', 'uInkP', 'uLight', 'uSheen']);
    this.pBg = program(gl, VS_QUAD, FS_BG, ['uA', 'uB', 'uMix', 'uRes', 'uTexel', 'uSx', 'uHasA', 'uHasB', 'uTintA', 'uTintB']);
this.pLens = program(gl, VS_QUAD, FS_LENS, ['uTex', 'uRes', 'uSize', 'uCy', 'uRim']);
    this.aCard = { pos: gl.getAttribLocation(this.pCard.p, 'aPos'), w: gl.getAttribLocation(this.pCard.p, 'aW'), uv: gl.getAttribLocation(this.pCard.p, 'aUV') };
    this.aQuadBg = gl.getAttribLocation(this.pBg.p, 'aPos');
    this.aQuadLens = gl.getAttribLocation(this.pLens.p, 'aPos');
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.cardBuf = gl.createBuffer();
    this.blank = texture(gl, null);
    gl.bindTexture(gl.TEXTURE_2D, this.blank);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    this.fbW = Math.round(this.W * this.dpr); this.fbH = Math.round(this.H * this.dpr);
    this.fbTex = texture(gl, null);
    gl.bindTexture(gl.TEXTURE_2D, this.fbTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.fbW, this.fbH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fbTex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer incomplete');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }

  /* ——— 数据 ——— */
  setCards(list, index) {
    const keep = {};
    this.cards = (list || []).map(c => ({ key: c.wKey, title: c.wTitle || '', sub: c.wSub || '', tag: c.wTag || '', mark: c.wMark || null, img: c.wImg || '', locked: !!c.wLocked }));
    this.cards.forEach(c => {
      const sig = c.title + '|' + c.sub + '|' + c.tag;
      keep[c.key] = keep[c.img] = true;
      const r = this.res[c.key];
      if (c.img && !this.imgs[c.img]) this.loadImg(c.img);
      if (r && r.sig === sig) return;
      if (r) this.freeRes(r);
      this.res[c.key] = { sig };
    });
    Object.keys(this.res).forEach(k => { if (!keep[k]) { this.freeRes(this.res[k]); delete this.res[k]; } });
    Object.keys(this.imgs).forEach(k => { if (!keep[k]) { this.freeRes(this.imgs[k]); delete this.imgs[k]; } });
    this.n = this.cards.length;
    this.wrapOn = this.n >= 3;
    const i = clamp(index | 0, 0, Math.max(0, this.n - 1));
    const t = Math.round(this.target);
    const cur = this.n ? (this.wrapOn ? mod(t, this.n) : clamp(t, 0, this.n - 1)) : -1;
    if (cur !== i || t !== Math.round(this.scroll) && !this.wrapOn && (t < 0 || t > this.n - 1)) this.jump(i);
    this.kick();
  }
  jump(i) {
    this.drag = null; this.nudge = null; this.velocity = 0;
    this.scroll = this.target = this.prevScroll = i; this.index = i;
  }
  freeRes(r) {
    const gl = this.gl;
    r.dead = true;
    [r.img, r.small, r.text, r.ink].forEach(t => { if (t) gl.deleteTexture(t); });
  }
  loadImg(src) {
    const r = this.imgs[src] = Object.assign({}, NO_IMG);
    this.pending++;
    this.o.loadImage(src, img => {
      this.pending--;
      if (!r.dead && !this.dead && img && img.width > 0) this.attachImage(r, img);
      this.kick();
    });
  }
  attachImage(r, img) {
    const gl = this.gl, cw = this.card.w, ch = this.card.h;
    const ia = img.width / img.height, ca = cw / ch;
    // aspectFill:图更宽就裁左右,更高就裁上下
    r.crop = ia > ca ? [(1 - ca / ia) / 2, 0, ca / ia, 1] : [0, (1 - ia / ca) / 2, 1, ia / ca];
    r.img = texture(gl, img);
    const sw = SMALL_W, sh = Math.round(SMALL_W * ch / cw);
    const sc = this.o.makeCanvas(sw, sh);
    const sx = sc.getContext('2d');
    sx.drawImage(img, r.crop[0] * img.width, r.crop[1] * img.height, r.crop[2] * img.width, r.crop[3] * img.height, 0, 0, sw, sh);
    r.small = canvasTexture(gl, sc);
    r.smallTexel = [1 / sw, 1 / sh];
    r.tint = this.tintOf(sx, sw, sh);
    r.hasImg = true;
  }
  /* 卡下半截压的颜色 = 封面下半截的平均色压暗(参考里每张卡手配一个 tint,这里从图里取) */
  tintOf(ctx, w, h) {
    let px;
    try { px = ctx.getImageData(0, Math.floor(h / 2), w, h - Math.floor(h / 2)).data; } catch (e) { return NO_IMG_TINT; }
    let r = 0, g = 0, b = 0, k = 0;
    for (let i = 0; i < px.length; i += 4) { r += px[i]; g += px[i + 1]; b += px[i + 2]; k++; }
    if (!k) return NO_IMG_TINT;
    r /= k * 255; g /= k * 255; b /= k * 255;
    // 压暗到亮度 ≤ .32,并稍微提饱和,让白字始终读得清
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    const s = Math.min(1, 0.32 / Math.max(l, 0.001));
    const f = c => clamp(l * s + (c - l) * s * 1.25, 0, 1);
    return [f(r), f(g), f(b)];
  }
  drawText(r, c) {
    const gl = this.gl, d = Math.min(this.dpr, 3), cw = this.card.w, ch = this.card.h;
    const cv = this.o.makeCanvas(Math.round(cw * d), Math.round(ch * d));
    const x = cv.getContext('2d');
    x.scale(d, d);
    x.clearRect(0, 0, cw, ch);
    const k = cw / 330;                           // 参考卡宽 ≈ 330pt,字号按比例
    const font = this.o.font || 'sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = INK;
    const lines = subLines(c.sub);
    const line2 = lines[1];
    let y = ch - 26 * k;
    if (line2) {
      x.font = 'normal ' + Math.round(15 * k) + 'px ' + font; x.fillStyle = 'rgba(255,255,255,0.72)';
      x.fillText(line2, cw / 2, y, cw - 32 * k);
      y -= 20 * k;
    }
    if (lines[0]) {
      x.font = 'normal ' + Math.round(15 * k) + 'px ' + font; x.fillStyle = 'rgba(255,255,255,0.88)';
      x.fillText(lines[0], cw / 2, y, cw - 32 * k);
      y -= 20 * k;
    }
    y -= 10 * k;
    if (c.title) this.drawInk(r, c.title, cw, ch, y, k, d);
    if (c.mark) { x.save(); x.translate(cw - 80 * k, 80 * k); const sh = x.createRadialGradient(0, 0, 20 * k, 0, 0, 92 * k); sh.addColorStop(0, 'rgba(0,0,0,0.66)'); sh.addColorStop(0.64, 'rgba(0,0,0,0.6)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = sh; x.fillRect(-92 * k, -92 * k, 184 * k, 184 * k); x.rotate(-9 * Math.PI / 180); x.drawImage(c.mark, -66 * k, -66 * k, 132 * k, 132 * k); x.restore(); }
    if (c.tag) {
      const fs = Math.round(14 * k), h = 30 * k, px = 12 * k;
      x.font = 'bold ' + fs + 'px ' + font;
      const w = x.measureText(c.tag).width + px * 2;
      x.fillStyle = 'rgba(0,0,0,0.56)';   // 封面有亮有暗:小牌自己带底
      roundRect(x, 16 * k, 16 * k, w, h, h / 2); x.fill();
      x.fillStyle = INK; x.textAlign = 'left'; x.textBaseline = 'middle';
      x.fillText(c.tag, 16 * k + px, 16 * k + h / 2 + 0.5);
    }
    r.text = canvasTexture(gl, cv);
  }

  /* 手写的票名:先整句写好,再给每个墨点记一个「什么时候写到」。
     同一笔里从起笔处沿着墨走(广度优先),笔与笔按先左后右、先上后下排。着色器只比较时间,拖动时不重画 */
  drawInk(r, title, cw, ch, bottom, k, d) {
    const gl = this.gl, face = this.o.inkFont || this.o.font || 'sans-serif', font = s => 'normal ' + s + 'px ' + face, dd = Math.min(d, 2);
    const probe = this.o.makeCanvas(8, 8).getContext('2d');
    const t = fitTitle(probe, title, cw - 40 * k, [42, 38, 34, 30, 26].map(s => Math.round(s * k)), font);
    const lh = Math.round(t.size * 1.16), bw = Math.round(cw - 12 * k), bh = lh * t.lines.length + Math.round(t.size * 0.3);
    const cv = this.o.makeCanvas(bw * dd, bh * dd), x = cv.getContext('2d'), W = cv.width, H = cv.height, cells = [];
    x.scale(dd, dd); x.font = font(t.size); x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = INK;
    t.lines.forEach((ln, i) => {
      let px = (bw - x.measureText(ln).width) / 2; const y = lh * (i + 1) - t.size * 0.18;
      x.fillText(ln, px, y);
      Array.from(ln).forEach(c => { const w = x.measureText(c).width; cells.push([i, (px + w) * dd]); px += w; });
    });
    const im = x.getImageData(0, 0, W, H), px = im.data, time = new Int32Array(W * H).fill(-1), queue = new Int32Array(W * H), parts = [];
    for (let p = 0; p < W * H; p++) {
      if (time[p] >= 0 || px[p * 4 + 3] < 12) continue;
      const mark = start => {                                         // 从 start 沿墨走一遍,返回墨点个数和最远距离
        let a = 0, b = 0, far = 0; queue[b++] = start; time[start] = 0;
        while (a < b) { const q = queue[a++], qx = q % W, t0 = time[q] + 1; far = t0;
          for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const nx = qx + i, n = q + j * W + i; if (nx < 0 || nx >= W || n < 0 || n >= W * H || time[n] >= 0 || px[n * 4 + 3] < 12) continue; time[n] = t0; queue[b++] = n; } }
        return [b, far];
      };
      const n = mark(p)[0]; let best = p, score = 1e9, x0 = W, y0 = H, sx = 0;
      for (let i = 0; i < n; i++) { const q = queue[i], qx = q % W, qy = (q - qx) / W; sx += qx; if (qx < x0) x0 = qx; if (qy < y0) y0 = qy; if (px[q * 4 + 3] > 120 && qx + qy < score) { score = qx + qy; best = q; } }
      const all = Array.from(queue.subarray(0, n)); all.forEach(q => { time[q] = -1; });
      const far = mark(best)[1], line = Math.min(t.lines.length - 1, Math.floor(y0 / dd / lh)), mx = sx / n;
      let cell = cells.findIndex(c => c[0] === line && mx <= c[1]); if (cell < 0) cell = cells.length - 1;
      parts.push({ all, far, o: cell * 1e5 + y0 * 1.4 + x0 });
    }
    parts.sort((a, b) => a.o - b.o);
    const gap = t.size * dd * 0.12; let sum = 0; parts.forEach(p => { p.t0 = sum; sum += p.far + gap; });
    parts.forEach(p => p.all.forEach(q => { px[q * 4] = Math.round((p.t0 + time[q]) / sum * 255); px[q * 4 + 1] = px[q * 4 + 3]; }));
    // 墨外面一圈借旁边的时间,不然放大时边上会先冒出散点
    for (let p = 0; p < W * H; p++) { if (px[p * 4 + 3] >= 12) continue; const x0 = p % W; let t0 = 255; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const n = p + j * W + i; if (x0 + i < 0 || x0 + i >= W || n < 0 || n >= W * H || px[n * 4 + 3] < 12) continue; if (px[n * 4] < t0) t0 = px[n * 4]; } px[p * 4] = t0; px[p * 4 + 1] = 0; }
    for (let p = 0; p < W * H; p++) { px[p * 4 + 2] = 0; px[p * 4 + 3] = 255; }
    r.ink = texture(gl, null);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(px.buffer, px.byteOffset, px.byteLength));
    r.inkBox = [(cw - bw) / 2 / cw, (bottom - bh + 4 * k) / ch, bw / cw, bh / ch];
    r.inkMs = Math.min(INK_T.max, INK_T.base + INK_T.per * cells.length);
  }
  /* 停稳那张写票名;写过的不再写 */
  stepInk(elapsed) {
    if (!this.n) return false;
    const c = this.cards[mod(Math.round(this.scroll), this.n)], r = this.res[c.key], p = this.ink[c.key] || 0;
    if (p >= 1 || this.enter || !r.text) return p < 1 && !this.enter;
    if (!p && (this.drag && this.drag.on || Math.abs(this.target - this.scroll) > INK_T.from)) return false;
    this.ink[c.key] = this.o.reduced || !r.inkMs ? 1 : Math.min(1, p + elapsed / r.inkMs);
    return this.ink[c.key] < 1;
  }

  /* 侧转:按着时哪边低听手指的,松手由弹簧送回去、过一点再回来;左右晃(sway)由卡带的速度带出来,停下时自己荡几下 */
  aim(x, y) { const c = this.card; this.touch = { u: clamp((x - c.x - c.w / 2) / (c.w / 2), -1, 1), v: clamp((y - c.y - c.h / 2) / (c.h / 2), -1, 1) }; }
  stepTilt(elapsed) {
    const q = this.tl, w = this.sw, p = this.touch;
    if (this.flat) {
      const f = this.flat, k = 1 - easeOut(clamp((this.o.now() - f.t0) / TILT.flatMs, 0, 1));
      q.rx = f.rx * k; q.ry = f.ry * k; q.p = f.p * k; w.a = f.a * k; q.vx = q.vy = q.vp = w.v = 0;
      return k > 0;
    }
    const m = this.drag && this.drag.on ? TILT.drag : 1, off = this.flip.on;
    const ry = off ? 0 : p ? TILT.ry * p.u * m : TILT.rest, rx = off || !p ? 0 : TILT.rx * p.v * m, sq = p && !off ? 1 : 0;
    const sway = off || this.o.reduced ? 0 : clamp(-this.speed * TILT.sway, -TILT.swayMax, TILT.swayMax);
    const c = 2 * Math.sqrt(TILT.k) * TILT.z, sc = 2 * Math.sqrt(TILT.swayK) * TILT.swayZ, steps = Math.max(1, Math.ceil(elapsed / MOTION.springStepMs)), dt = elapsed / 1000 / steps;
    for (let i = 0; i < steps; i++) {
      q.vx += (-TILT.k * (q.rx - rx) - c * q.vx) * dt; q.rx += q.vx * dt;
      q.vy += (-TILT.k * (q.ry - ry) - c * q.vy) * dt; q.ry += q.vy * dt;
      q.vp += (-TILT.k * (q.p - sq) - c * q.vp) * dt; q.p += q.vp * dt;
      w.v += (-TILT.swayK * (w.a - sway) - sc * w.v) * dt; w.a += w.v * dt;
    }
    if (Math.abs(q.rx - rx) + Math.abs(q.ry - ry) + Math.abs(w.a - sway) + Math.abs(q.p - sq) < 0.02 && Math.abs(q.vx) + Math.abs(q.vy) + Math.abs(w.v) + Math.abs(q.vp) < 0.1) { q.rx = rx; q.ry = ry; q.p = sq; w.a = sway; q.vx = q.vy = q.vp = w.v = 0; return false; }
    return true;
  }
  /* 把卡放平(进游戏前);false = 松开,弹回平时的角度 */
  level(on) { this.touch = null; this.flat = on ? { t0: this.o.now(), rx: this.tl.rx, ry: this.tl.ry, p: this.tl.p, a: this.sw.a } : null; this.kick(); }

  /* ——— 输入 ——— */
  touchStart(x, y, t) {
    if (!this.n || this.enter) return;
    const caught = Math.abs(this.velocity) > 0.05 || Math.abs(this.target - this.scroll) > 0.01;
    this.nudge = null; this.nudgeAt = 0; this.nudgeWait = false;
    this.drag = { x0: x, y0: y, x, t0: t, on: false, caught, s0: this.scroll, base: Math.round(this.target), xs: [x], ts: [t] };
    if (caught) { this.velocity = 0; this.target = this.scroll; }
    const c = this.card;
    if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) { this.aim(x, y); this.kick(); }
  }
  touchMove(x, y, t) {
    const d = this.drag;
    if (!d) return false;
    const dx = x - d.x0, dy = y - d.y0;
    if (this.touch) { this.aim(x, y); this.kick(); }
    d.xs.push(x); d.ts.push(t);
    while (d.xs.length > 2 && t - d.ts[0] > 100) { d.xs.shift(); d.ts.shift(); }
    if (!d.on) {
      if (this.flip.on || Math.abs(dx) <= DRAG_SLOP || Math.abs(dx) <= Math.abs(dy)) return false;
      d.on = true;
    }
    this.moveIdle = 0;
    let s;
    if (this.n === 1) s = d.s0 - SOLO * dx / this.slot;
    else {
      s = d.s0 - dx / this.slot;
      if (!this.wrapOn) {
        if (s < 0) s = -rubber(-s);
        else if (s > this.n - 1) s = this.n - 1 + rubber(s - (this.n - 1));
      }
    }
    this.scroll = this.target = s; this.velocity = 0;
    d.x = x;
    this.kick();
    return true;
  }
  touchEnd(x, y, t, cancelled) {
    const d = this.drag;
    this.drag = null; this.touch = null; this.kick();
    this.warm();
    if (!d) return;
    const dx = x - d.x0, dy = y - d.y0;
    if (!d.on) {
      if (d.caught) { this.target = Math.round(this.scroll); this.kick(); return; }
      if (cancelled || Math.abs(dx) > TAP_SLOP || Math.abs(dy) > TAP_SLOP || t - d.t0 > 500) return;
      const c = this.card;
      const where = x < c.x ? 'prev' : x > c.x + c.w ? 'next' : (y >= c.y && y <= c.y + c.h ? 'center' : '');
      if (where === 'prev' || where === 'next') { if (!this.flip.on && this.n > 1) this.go(this.index + (where === 'next' ? 1 : -1)); }
      else if (where && this.o.onTap) this.o.onTap(where);
      return;
    }
    if (this.n === 1) { this.target = 0; this.velocity = 0; this.kick(); return; }
    // 参考 releaseDrag:按甩速投影落点;甩过阈值至少翻一张
    const n = d.xs.length, dt = Math.max(1, d.ts[n - 1] - d.ts[0]);
    const vx = cancelled ? 0 : (d.xs[n - 1] - d.xs[0]) / dt * 1000;       // px/s
    const stale = t - d.ts[n - 1] > MOTION.flickIdleMs;
    const v = stale ? 0 : -vx / this.slot;
    const projected = this.scroll + v * MOTION.frameMs / 1000 / (1 - MOTION.friction);
    const nearest = Math.round(projected);
    const flicked = !stale && Math.abs(vx) > MOTION.flickVelocity;
    let target = !flicked ? nearest : v > 0 ? Math.max(nearest, Math.ceil(this.scroll)) : Math.min(nearest, Math.floor(this.scroll));
    target = clamp(target, d.base - 1, d.base + 1);                       // 一次最多翻一张,和原卡带一致
    if (!this.wrapOn) target = clamp(target, 0, this.n - 1);
    this.target = target; this.velocity = v;
    this.kick();
  }
  go(i) {
    if (!this.n) return;
    const base = Math.round(this.target);
    let t = i;
    if (this.wrapOn) { const di = mod(i, this.n) - mod(base, this.n); t = base + (di > this.n / 2 ? di - this.n : di < -this.n / 2 ? di + this.n : di); }
    else t = clamp(i, 0, this.n - 1);
    this.target = t;
    this.kick();
  }
  /* deckCmd 同一套指令:enter(arrive, nudge) / nudge / go(i) */
  cmd(kind, a, b) {
    if (kind === 'enter') {
      this.enter = { t: 1, v: 0, arrive: String(a) === '1' };
      if (String(b) === '1') this.nudgeWait = true;
    } else if (kind === 'nudge') {
      if (this.enter) this.nudgeWait = true; else this.nudgeAt = this.o.now() + NUDGE_DELAY;
    } else if (kind === 'go') {
      if (this.drag || this.flip.on || this.n < 2) return;
      this.go(Number(a));
    }
    this.kick();
  }
  /* 翻面:正面转到 90° 后隐去,背面(WXML .gback)从 -90° 接上;翻回时反过来 */
  setFlipped(on, animate) {
    on = !!on;
    if (this.flip.on === on) return;
    this.flip.on = on;
    const now = this.o.now();
    if (!animate) { this.flip.rot = on ? 90 : 0; this.flip.anim = null; this.sideAlpha = on ? 0 : 1; }
    else this.flip.anim = on ? { from: this.flip.rot, to: 90, t0: now, ms: FLIP_OUT_MS, ease: easeIn } : { from: 90, to: 0, t0: now + FLIP_IN_DELAY, ms: FLIP_IN_MS, ease: easeOut };
    this.kick();
  }

  /* ——— 帧 ——— */
  kick() {
    if (this.raf || this.dead) return;
    this.raf = true;
    this.o.requestFrame(() => { this.raf = false; if (!this.dead) this.frame(); });
  }
  frame() {
    const now = this.o.now();
    const elapsed = this.last ? clamp(now - this.last, 0, MOTION.maxFrameMs) : MOTION.frameMs;
    this.last = now;
    const frames = elapsed / MOTION.frameMs;
    this.moveIdle += elapsed;
    let busy = false;

    if (this.nudge) {
      const k = Math.min(1, (now - this.nudge.t0) / NUDGE_MS);
      this.scroll = this.target = this.nudge.from + NUDGE_STEP * easeOut(k);
      if (k >= 1) { this.target = this.nudge.from; this.nudge = null; }
      busy = true;
    } else if (!this.drag) busy = this.stepSpring(elapsed) || busy;
    if (this.nudgeAt) {
      if (now >= this.nudgeAt) { this.nudgeAt = 0; if (this.n > 1 && !this.flip.on && !this.drag) this.nudge = { from: Math.round(this.scroll), t0: now }; }
      busy = true;
    }
    if (this.enter) {
      const e = this.enter, k = 170, c = 2 * Math.sqrt(k) * 0.92, steps = Math.max(1, Math.ceil(elapsed / 4)), dt = elapsed / 1000 / steps;
      for (let i = 0; i < steps; i++) { e.v += (-k * e.t - c * e.v) * dt; e.t += e.v * dt; }
      if (Math.abs(e.t) < 0.001 && Math.abs(e.v) < 0.02) { this.enter = null; if (this.nudgeWait) { this.nudgeWait = false; this.nudgeAt = now + NUDGE_DELAY; } }
      busy = true;
    }
    const f = this.flip;
    if (f.anim) {
      const k = clamp((now - f.anim.t0) / f.anim.ms, 0, 1);
      f.rot = f.anim.from + (f.anim.to - f.anim.from) * f.anim.ease(k);
      if (k >= 1) f.anim = null;
      busy = true;
    }
    const sideTo = f.on ? 0 : 1;
    if (this.sideAlpha !== sideTo) {
      this.sideAlpha = clamp(this.sideAlpha + (sideTo - this.sideAlpha > 0 ? 1 : -1) * elapsed / 200, 0, 1);
      busy = true;
    }
    // 参考 stepCarousel:速度 → energy,卡随速度缩小
    const speed = (this.scroll - this.prevScroll) * this.slot / Math.max(frames, 0.001);
    this.prevScroll = this.scroll; this.speed = speed;
    busy = this.stepTilt(elapsed) || Math.abs(speed) > 0.01 || busy;
    busy = this.stepInk(elapsed) || busy;
    const norm = Math.min(1, Math.abs(speed) / MOTION.shrinkMax);
    if (norm !== this.energy) {
      const rate = norm > this.energy ? MOTION.shrinkAttack : MOTION.shrinkDecay;
      const e = this.energy + (norm - this.energy) * (1 - Math.pow(1 - rate, frames));
      this.energy = Math.abs(norm - e) < 0.001 ? norm : e;
      busy = true;
    }
    if (this.n) {
      const idx = this.wrapOn ? mod(Math.round(this.scroll), this.n) : clamp(Math.round(this.scroll), 0, this.n - 1);
      if (idx !== this.index) { this.index = idx; if (this.o.onIndex) this.o.onIndex(idx); }
    }
    this.sendBg();
    if (this.wrapOn && !this.drag && !busy && this.n) { const m = mod(this.scroll, this.n); this.target += m - this.scroll; this.scroll = this.prevScroll = m; }
    this.draw();
    if (busy || this.drag) this.kick(); else { this.last = 0; this.warm(); }   // 等封面不空转:图到了 loadImg 自己 kick
  }
  /* 背景随拖动渐变(参考 getBackgroundOpacity):当前位置落在 lo 与 hi 两张之间,hi 的不透明度 = smoothstep(小数部分)。
     只在两张换了或比例变了 ≥ .04 时回调,一次滑动最多二十来次 setData */
  bgPair() {
    const s = this.wrapOn ? mod(this.scroll, this.n) : clamp(this.scroll, 0, this.n - 1);
    const lo = Math.floor(s), hi = this.wrapOn ? (lo + 1) % this.n : Math.min(lo + 1, this.n - 1);
    const lin = s - lo;
    return { lo, hi, mix: lin * lin * (3 - 2 * lin) };
  }
  sendBg() {
    if (!this.o.onBg || !this.n) return;
    const b = this.bgPair();
    let mix = b.mix < 0.02 ? 0 : b.mix > 0.98 ? 1 : b.mix;
    let lo = b.lo, hi = b.hi;
    if (mix === 1) { lo = hi; mix = 0; }
    if (mix === 0) hi = lo;
    const last = this.bgSent;
    if (last && last.lo === lo && last.hi === hi && Math.abs(last.mix - mix) < 0.04 && !(mix === 0 && last.mix !== 0)) return;
    this.bgSent = { lo, hi, mix };
    this.o.onBg(lo, hi, mix);
  }
  /* 视野外的卡面字(每张一次 2D 画布读回 + 上传)不在进页那一刻全画:停下来后一帧画一张,一动就让路 */
  warm() {
    if (this.warming || this.dead || this.cards.every(k => this.res[k.key].text)) return;
    this.warming = true;
    this.o.requestFrame(() => {
      this.warming = false;
      if (this.dead || this.raf || this.drag) return;   // 动起来了:这一段停下时 frame 收尾会再叫
      const c = this.cards.find(k => !this.res[k.key].text);
      if (c) { this.drawText(this.res[c.key], c); this.warm(); }
    });
  }
  stepSpring(elapsed) {
    if (this.scroll === this.target && this.velocity === 0) return false;
    const k = MOTION.stiffness, c = 2 * Math.sqrt(k) * MOTION.damping;
    const steps = Math.max(1, Math.ceil(elapsed / MOTION.springStepMs)), dt = elapsed / 1000 / steps;
    let s = this.scroll, v = this.velocity;
    for (let i = 0; i < steps; i++) { v += (-k * (s - this.target) - c * v) * dt; s += v * dt; }
    const rest = Math.abs(this.target - s) * this.slot < 0.05 && Math.abs(v) * this.slot < 2;
    this.scroll = rest ? this.target : s; this.velocity = rest ? 0 : v;
    return !rest;
  }

  /* ——— 画 ——— */
  draw() {
    const gl = this.gl, W = this.W, c = this.card;
    const H = this.H;
    gl.viewport(0, 0, this.fbW, this.fbH);
    // 1 背景(条带模式下背景在 WXML 里,画布清成透明)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.BLEND);
    if (this.band) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } else this.drawBg();
    // 2 卡 → 离屏
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const scale = 1 - MOTION.shrinkAmount * this.energy;
    if (this.n) {
      const base = Math.round(this.scroll), reach = Math.ceil(W / 2 / this.slot) + 1;
      const order = [];
      for (let k = -reach; k <= reach; k++) {
        const i = base + k;
        if (!this.wrapOn && (i < 0 || i > this.n - 1)) continue;
        order.push(i);
      }
      order.sort((a, b) => Math.abs(b - this.scroll) - Math.abs(a - this.scroll));   // 远的先画
      order.forEach(i => this.drawCard(i, scale));
    }
    // 3 透镜 → 屏幕(叠在背景上);以下 H / 卡心一律按整屏算
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const P = this.pLens;
    gl.useProgram(P.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.fbTex); gl.uniform1i(P.u.uTex, 0);
    const rim = Math.min(LENS.rim, (W - c.w) / 2 + 1);                 // 不碰停稳的那张
    gl.uniform2f(P.u.uRes, this.fbW, this.fbH); gl.uniform2f(P.u.uSize, W, H); gl.uniform1f(P.u.uCy, c.y + c.h / 2);
    gl.uniform4f(P.u.uRim, rim, this.flip.on ? 0 : LENS.pull * rim / LENS.rim, LENS.blur, LENS.pinch);
    this.quadDraw(this.aQuadLens);
  }
  drawBg() {
    const gl = this.gl, P = this.pBg;
    gl.useProgram(P.p);
    let a = null, b = null, mix = 0;
    if (this.n) {
      const p = this.bgPair();
      mix = p.mix;
      a = this.imgs[this.cards[p.lo].img]; b = this.imgs[this.cards[p.hi].img];
    }
    const bind = (unit, r, u, uh, ut) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, r && r.small ? r.small : this.blank);
      gl.uniform1i(u, unit);
      gl.uniform1f(uh, r && r.small ? 1 : 0);
      const t = r ? r.tint : NO_IMG_TINT;
      gl.uniform3f(ut, t[0], t[1], t[2]);
    };
    bind(0, a, P.u.uA, P.u.uHasA, P.u.uTintA);
    bind(1, b, P.u.uB, P.u.uHasB, P.u.uTintB);
    gl.uniform1f(P.u.uMix, mix);
    gl.uniform2f(P.u.uRes, this.fbW, this.fbH);
    const sh = Math.round(SMALL_W * this.card.h / this.card.w);
    gl.uniform2f(P.u.uTexel, 1 / SMALL_W, 1 / sh);
    gl.uniform1f(P.u.uSx, (this.W / this.H) / (this.card.w / this.card.h));
    this.quadDraw(this.aQuadBg);
  }
  drawCard(i, scale) {
    const gl = this.gl, W = this.W, H = this.H, c = this.card;
    const card = this.cards[mod(i, this.n)];
    const tx = this.res[card.key], r = this.imgs[card.img] || NO_IMG;
    if (!tx.text) this.drawText(tx, card);
    const centre = Math.abs(i - this.scroll) < 0.5, away = i - this.scroll;
    if (this.only >= 0 ? mod(i, this.n) !== this.only || !centre : this.hideCentre && centre) return;
    let alpha = centre ? 1 : this.sideAlpha;
    let rot = 0;
    if (centre && Math.round(this.scroll) === i) {
      rot = this.flip.rot;
      if (rot >= 89.9) return;                    // 背面交给 WXML
    }
    if (alpha <= 0.001) return;
    alpha *= (1 - 0.4 * Math.min(1, Math.abs(away))) * (centre ? 1 : 1 - this.spread);
    let cx = W / 2 + away * this.slot + (centre ? 0 : (away < 0 ? -1 : 1) * 90 * this.spread), cy = c.y + c.h / 2, s = scale * (centre ? 1 - TILT.press * this.tl.p : 1);
    if (this.enter) {
      const t = this.enter.t;
      const far = this.band ? 0.1 : 1;            // 条带模式:卡飞不出条带,只走一小段 + 淡入
      if (this.enter.arrive) { cx += 40 * t * far; cy -= 720 * t * far; s *= 1 + 0.15 * t; } else { cy += 560 * t * far; s *= 1 - 0.1 * t; }
      alpha *= clamp(1 - Math.abs(t) * 0.6, 0, 1);
    }
    // 四角:先绕 Y 再绕 X,翻面时透视距离 = 1500rpx ≈ 2 屏宽(和背面那层对齐),平时近一些。靠边的卡朝外弯过去,像贴在一只大圆筒上
    const near = Math.max(0, 1 - Math.abs(away)), yaw = TILT.rest * (this.flat ? 0 : 1 - near) + this.tl.ry * near + this.sw.a + TILT.side * clamp(away, -1.3, 1.3), pitch = this.tl.rx * near;
    const flatOnly = this.only >= 0, still = this.o.reduced || flatOnly;
    const a = (rot + (still ? 0 : yaw)) * Math.PI / 180, b = (still ? 0 : pitch) * Math.PI / 180;
    const hw = c.w * s / 2, hh = c.h * s / 2, cos = Math.cos(a), sin = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), persp = W * (1.5 + 0.5 * Math.min(1, rot / 30));
    const corner = (sx, sy, u, v) => {
      const x = sx * hw * cos, z0 = sx * hw * sin, y = sy * hh * cb - z0 * sb, z = sy * hh * sb + z0 * cb;
      const w = persp / (persp + z);
      const px = cx + x * w, py = cy + y * w;
      // 齐次:把 1/w 交给 GPU 做透视校正
      return [(px / W) * 2 - 1, 1 - (py / H) * 2, 1 / w, u, v];
    };
    const v = [corner(-1, -1, 0, 0), corner(1, -1, 1, 0), corner(-1, 1, 0, 1), corner(1, 1, 1, 1)];
    const data = new Float32Array(20);
    v.forEach((q, k) => {
      data[k * 5] = q[0]; data[k * 5 + 1] = q[1]; data[k * 5 + 2] = q[2]; data[k * 5 + 3] = q[3]; data[k * 5 + 4] = q[4];
    });
    const P = this.pCard;
    gl.useProgram(P.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cardBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(this.aCard.pos); gl.vertexAttribPointer(this.aCard.pos, 2, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(this.aCard.w); gl.vertexAttribPointer(this.aCard.w, 1, gl.FLOAT, false, 20, 8);
    gl.enableVertexAttribArray(this.aCard.uv); gl.vertexAttribPointer(this.aCard.uv, 2, gl.FLOAT, false, 20, 12);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, r.img || this.blank); gl.uniform1i(P.u.uImg, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, r.small || this.blank); gl.uniform1i(P.u.uSmall, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tx.text); gl.uniform1i(P.u.uText, 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tx.ink || this.blank); gl.uniform1i(P.u.uInk, 3);
    const box = tx.inkBox || [0, 0, 1, 1], dry = tx.ink ? (flatOnly ? 1 : this.ink[card.key] || 0) : 0;
    gl.uniform4f(P.u.uInkBox, box[0], box[1], box[2], box[3]); gl.uniform1f(P.u.uInkP, dry);
    // 光从上面来;卡往哪边翘,那边的边就亮
    const lx = flatOnly ? 0 : -yaw / 5, ly = -0.3 - (flatOnly ? 0 : pitch / 6), ll = Math.sqrt(lx * lx + ly * ly);
    gl.uniform3f(P.u.uLight, lx / ll, ly / ll, (0.45 + 0.55 * Math.min(1, ll)) * (0.25 + 0.75 * near)); gl.uniform1f(P.u.uSheen, flatOnly ? -0.9 : clamp(yaw / 22, -0.9, 0.9));
    gl.uniform4f(P.u.uCrop, r.crop[0], r.crop[1], r.crop[2], r.crop[3]);
    gl.uniform2f(P.u.uSize, c.w, c.h);
    gl.uniform2f(P.u.uTexel, r.smallTexel[0], r.smallTexel[1]);
    gl.uniform1f(P.u.uRad, c.r);
    gl.uniform1f(P.u.uPx, s * this.dpr * Math.max(0.2, cos));
    gl.uniform1f(P.u.uAlpha, alpha * (card.locked ? 0.55 : 1));
    gl.uniform1f(P.u.uGray, card.locked ? 1 : 0);
    gl.uniform1f(P.u.uHasImg, r.hasImg ? 1 : 0);
    gl.uniform3f(P.u.uTint, r.tint[0], r.tint[1], r.tint[2]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(this.aCard.w); gl.disableVertexAttribArray(this.aCard.uv);
  }
  quadDraw(attr) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  destroy() {
    this.dead = true;
    [this.res, this.imgs].forEach(m => Object.keys(m).forEach(k => this.freeRes(m[k])));
    this.res = {}; this.imgs = {};
    const gl = this.gl;
    [this.fbTex, this.blank].forEach(t => gl.deleteTexture(t));
    gl.deleteFramebuffer(this.fb);
    gl.deleteBuffer(this.quad); gl.deleteBuffer(this.cardBuf);
    [this.pCard, this.pBg, this.pLens].forEach(p => gl.deleteProgram(p.p));
  }
}

/* 越界阻尼(以步计,渐近线 = 一步) */
function rubber(x) { return 1 - 1 / (x * 0.55 + 1); }

module.exports = { GlassDeck, subLines, LENS, MOTION, TILT };

return module.exports; })();
/* ===== 引擎完 ===== */
/* 票夹。【卡片手感】卡由 GLASS 画，拖动、侧转、写字都在引擎里。
   WALLET.make(root, {trip, done}) → {el, card(正中那张票，一张平放的图，位置大小 = FIN.hand().ticket), go, around(u)：0 票夹全在，1 除了那张票都退下去, set({rx,ry,rz,s,x,y}), live()：开始能玩, flat()：放平交出去, kill()}
   make 出来是平放着的（出游戏的最后一屏直接用）；live 以后正中那张改由引擎画，flat 以后又换回 card，两张图一样，看不出换过
   WALLET.show({done})：整屏的票夹，点「开始游戏」就进 */
const WALLET = (() => {
  const all = [], clk = {now: () => performance.now(), raf: f => requestAnimationFrame(f)}, wait = ms => new Promise(r => setTimeout(r, ms));
  const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  /* 看稿用的票夹：正中是这一趟，两边是几条真路线的封面和名字（公开仓库里本来就有的图），只有图和名字 */
  const SIDE = [['s6', '慢走的钟'], ['s7', '雪夜末班'], ['s8', '退潮以前'], ['s5', '阁楼来信']], pic = n => 'assets/sample/' + n + '.jpg';   // 旁边几张只是样例，名字是编的
  const tickets = (T, mark) => [{wKey: 'me', wTitle: T.name, wSub: '城市定向', wTag: mark ? '已通关' : '', wImg: T.cover, wMark: mark}, ...SIDE.map(([k, n]) => ({wKey: k, wTitle: n, wSub: '城市定向', wImg: pic(k)}))];
  async function make(root, o) {
    while (all.length && !all[0].el.isConnected) all.shift().kill();
    const T = o.trip || FIN.trip(), k = FIN.hand().ticket, st = FIN.hand().start, W = ph().offsetWidth, H = ph().offsetHeight, dpr = clamp(window.devicePixelRatio || 1, 2, 3), rm = DICE.still();
    const el = h('div', {class: 'wlt'}), cv = h('canvas', {class: 'wlt-gl', width: W * dpr, height: H * dpr, 'aria-hidden': 'true'}), ttl = h('div', {class: 'wlt-t', text: '票夹'}), card = h('div', {class: 'wlt-c', role: 'img', 'aria-label': T.name}), go = h('button', {class: 'wlt-go', type: 'button', text: o.done ? '查看记录' : '开始游戏'});
    Object.assign(card.style, {left: k.x + 'px', top: k.y + 'px', width: k.w + 'px', height: k.h + 'px', borderRadius: k.r + 'px'}); Object.assign(go.style, {left: st.x + 'px', top: st.y + 'px'}); el.append(cv, ttl, card, go); root.append(el);
    const mark = o.done ? await SEAL.print(T, {color: '#fff', px: 360}) : null, list = tickets(T, mark), [ims] = await Promise.all([Promise.all(list.map(c => load(c.wImg))), document.fonts.load('40px Rub', list.map(c => c.wTitle).join(''))]);
    const gl = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true}), face = getComputedStyle(ph()).getPropertyValue('--ui') || 'sans-serif', q = [];
    const D = new GLASS.GlassDeck({gl, width: W, height: H, dpr, card: k, gap: 12, band: {top: 0, height: H, screen: H}, font: face, inkFont: 'Rub', reduced: rm, now: () => clk.now(), requestFrame: f => clk.raf(f), makeCanvas: (w, hh) => h('canvas', {width: w, height: hh}), loadImage: (src, cb) => cb(ims[list.findIndex(c => c.wImg === src)]), onIndex: () => on && vibrate(6)});
    let on = false, dead = false, u0 = -1; D.setCards(list, 0);
    /* 平放的那张：引擎画一遍，存成图 */
    D.only = 0; D.draw(); const flat = h('canvas', {width: Math.round(k.w * dpr), height: Math.round(k.h * dpr)}); flat.getContext('2d').drawImage(cv, Math.round(k.x * dpr), Math.round(k.y * dpr), flat.width, flat.height, 0, 0, flat.width, flat.height); D.only = -1;
    const im = h('img', {src: flat.toDataURL(), alt: ''}); card.append(im); try { await im.decode(); } catch (_) {} D.hideCentre = true;
    const pt = e => { const b = cv.getBoundingClientRect(), s = W / b.width; return [(e.clientX - b.left) * s, (e.clientY - b.top) * s, clk.now()]; };
    cv.addEventListener('pointerdown', e => { if (!on) return; try { cv.setPointerCapture(e.pointerId); } catch (_) {} D.touchStart(...pt(e)); }); cv.addEventListener('pointermove', e => { if (on && D.drag) D.touchMove(...pt(e)); }); ['pointerup', 'pointercancel'].forEach(n => cv.addEventListener(n, e => { if (on) D.touchEnd(...pt(e), n === 'pointercancel'); }));
    const w = {el, card, go, deck: D,
      around(u) { if (u === u0) return; u0 = u; ttl.style.opacity = go.style.opacity = 1 - u; D.spread = u; D.draw(); },
      set(p) { FIN.put(card, p); },
      live() { on = true; D.hideCentre = false; card.style.visibility = 'hidden'; if (o.done) D.ink.me = 1; D.kick(); },
      /* 不在这一趟上就先滑回来；再用 110 毫秒放平，换成平放的那张 */
      async flat() { D.touchEnd(0, 0, clk.now(), true); on = false; if (D.index) { D.go(0); for (let i = 0; i < 40 && (D.index || Math.abs(D.scroll - Math.round(D.scroll)) > .004); i++) await wait(16); } D.ink.me = 1; D.level(true); await wait(rm ? 0 : GLASS.TILT.flatMs + 20); D.hideCentre = true; card.style.visibility = ''; D.draw(); },
      kill() { if (dead) return; dead = true; el.remove(); D.destroy(); const x = gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); const i = all.indexOf(w); i >= 0 && all.splice(i, 1); }};
    all.push(w); w.around(0); return w;
  }
  async function show(o = {}) {
    clearLayers(); setLook(S.fam, S.pal); ph().classList.remove('light-sb'); const s = screen('wlt-scr'), w = await make(s, o); w.live(); const pd = !o.done && DREAM.get(FIN.trip().look); if (pd && pd.prep) pd.prep(FIN.trip());
    w.go.onclick = async () => { if (w.busy) return; w.busy = 1; vibrate(12); if (o.done) return recapSheet(), w.busy = 0; await w.flat(); FIN.enter(w, o.open || (() => showRoute())); }; return w;
  }
  return {make, show, clk};
})();

/* 票变成开场（进），护照变回票（出）。【finale 组长】这里只管分派，四种变法在 morph-<主题>.js
   MORPH.of.paper = {ms, hold, build(root, T, ctx, wallet) → {frame(u), wait(now)}, out(root, T, ctx, wallet) → {frame(u)}} */
const MORPH = {of: {}, cur: null,
  /* 票夹里那张票，照样画到画布上（不画圆角外面；done 时盖着章）。w×h 是票的大小，D 是像素比 */
  async face(T, w, hh, D, done, wl) { /* 票夹自己有一张平放的图就直接用它，一个像素都不差 */ const own = wl && wl.card && wl.card.querySelector(':scope > img'); if (own && !wl.card.querySelector('.wlt-ct')) { try { await own.decode(); } catch (e) {} const c = h('canvas', {width: Math.round(w * D), height: Math.round(hh * D)}); c.getContext('2d').drawImage(own, 0, 0, c.width, c.height); return c; }  const c = h('canvas', {width: Math.round(w * D), height: Math.round(hh * D)}), x = c.getContext('2d'); x.scale(D, D); const im = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = T.cover || 'data:,'; }); x.fillStyle = '#1c1d1f'; x.fillRect(0, 0, w, hh); if (im) { const k = Math.max(w / im.width, hh / im.height); x.drawImage(im, (w - im.width * k) / 2, (hh - im.height * k) / 2, im.width * k, im.height * k); } const g = x.createLinearGradient(0, 0, 0, hh); [[.4, 0], [.64, .45], [1, .86]].forEach(q => g.addColorStop(q[0], `rgba(0,0,0,${q[1]})`)); x.fillStyle = g; x.fillRect(0, 0, w, hh);
    if (done) { const p = await SEAL.print(T, {color: '#fff', px: 360}); x.save(); x.translate(w - 14 - 66, 14 + 66); x.rotate(-9 * Math.PI / 180); x.globalAlpha = .92; x.drawImage(p, -66, -66, 132, 132); x.restore(); } return c; },
  wx() { return (typeof WEATHER_OF !== 'undefined' && WEATHER_OF[S.pal]) || 'storm'; }, get ms() { return (this.cur || {}).ms || 1900; }, get hold() { return (this.cur || {}).hold || .55; },
  plain: {build(r, T, c) { const e = h('div', {}); e.style.cssText = 'position:absolute;inset:0;background:var(--bg)'; r.append(e); return {frame(u) { const k = c.hand.ticket, v = FIN.seg(u, .3, 1, FIN.E.io); e.style.clipPath = `inset(${k.y * (1 - v)}px ${k.x * (1 - v)}px ${(c.H - k.y - k.h) * (1 - v)}px ${k.x * (1 - v)}px round ${k.r * (1 - v)}px)`; e.style.opacity = FIN.seg(u, .1, .3); }}; }, out(r, T, c, w) { return {frame(u) { w.card.style.opacity = FIN.seg(u, 0, .5); w.set({s: FIN.mix(.8, 1, FIN.seg(u, 0, .7, FIN.E.out3))}); }}; }},
  build(r, T, c, w) { this.cur = !c.rm && this.of[T.look] || null; const m = this.cur || this.plain; return c.rm ? {frame: (v => u => { v.style.opacity = u; })(r.appendChild(h('div', {style: 'position:absolute;inset:0;background:var(--bg)'})))} : m.build(r, T, c, w); }};
/* 出：开头是合上的护照（hand.book），结尾是票夹，票上盖着章 */
FIN.scene('home', {async build(r, T, c) { r.style.background = '#050505'; const w = await WALLET.make(r, {trip: T, done: true}), m = await (!c.rm && (MORPH.of[T.look] || {}).out ? MORPH.of[T.look] : MORPH.plain).out(r, T, c, w); return {frame(t, D) { const u = c.rm ? FIN.seg(t, 160, D) : FIN.seg(t, 200, D); r.style.opacity = c.rm || t >= 200 ? 1 : 0; /* 前 200 毫秒是护照自己合上，由 pass 画 */ w.around(1 - FIN.seg(u, .4, 1, FIN.E.io)); m.frame(u); }}; }});

/* 「纸本」的变法。morph-a
   进：票是一封三乘三折好的信。封面往左翻，露出写着字的那一面；右、上、下三折依次从背后翻出来，字越露越多，
   再走近，铺满，折痕抚平，留下故事页的标题和第一行，位置和故事页一样。
   出：合上的护照高正好是票的一半，封面往上一翻，展开就是那张票。
   每一片折成几条，位置都在这里自己算（MO.mat），不用嵌套的立体，画的先后也自己排；小程序和 App 照着公式搬。 */
const MO = (() => {
  const R = Math.PI / 180;
  /* 视图：v = {cx, cy 屏幕上的中心, p 透视, s 远近, rx, ry 镜头歪多少}；片：原点 o=[x,y,z]，横轴 ax，竖轴 ay（都是单位向量） */
  const mat = (v, o, ax, ay) => {
    const cx = Math.cos(v.rx * R), sx = Math.sin(v.rx * R), cy = Math.cos(v.ry * R), sy = Math.sin(v.ry * R), s = v.s;
    const cam = (a, w) => { const x = a[0] * cy + a[2] * sy, z = -a[0] * sy + a[2] * cy, y = a[1] * cx - z * sx, q = a[1] * sx + z * cx; return [x * s, y * s, q * s, w]; };
    const X = cam(ax, 0), Y = cam(ay, 0), O = cam(o, 1), P = v.p, pr = a => { const w = a[3] - a[2] / P; return [a[0] + v.cx * w, a[1] + v.cy * w, 0, w]; }, x = pr(X), y = pr(Y), q = pr(O);
    return {css: 'matrix3d(' + [...x, ...y, 0, 0, 1, 0, ...q].map(n => +n.toFixed(6)).join(',') + ')', x, y, q};
  };
  /* 看见的是正面还是反面 */
  const front = (m, w, h) => { const f = (a, b) => { const k = m.q[3] + m.x[3] * a + m.y[3] * b; return [(m.q[0] + m.x[0] * a + m.y[0] * b) / k, (m.q[1] + m.x[1] * a + m.y[1] * b) / k]; }, A = f(0, 0), B = f(w, 0), C = f(0, h); return (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0; };
  /* 和元素一模一样的一份（里面的画布也抄过来），剪成 x y w h 那一块 */
  const copy = (el, x, y, w, hh) => { const b = el.cloneNode(true), ca = el.querySelectorAll('canvas'), cb = b.querySelectorAll('canvas'); ca.forEach((c, i) => { try { cb[i].getContext('2d').drawImage(c, 0, 0); } catch (e) {} }); const q = h('div', {class: 'mo-c'}, b); b.style.borderRadius = '0'; q.style.cssText = `width:${w}px;height:${hh}px`; b.style.setProperty('left', -x + 'px', 'important'); b.style.setProperty('top', -y + 'px', 'important'); return q; };
  /* 当场转成图：toBlob 会被浏览器排到空闲时才做，点下去要干等 */
  const url = (c, t) => new Promise(r => { const u = c.toDataURL(t || 'image/jpeg', .9), i = new Image(); i.onload = i.onerror = () => r(u); i.src = u; });
  const cv = (w, hh) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(hh); return c; };
  const bg = (u, w, hh, x, y, css) => { const e = h('i', {}); e.style.cssText = `background-image:url(${u});background-size:${w}px ${hh}px;background-position:${-x}px ${-y}px;` + (css || ''); return e; };
  /* 故事页开场的样子：标题和第一行，直接用故事页自己的样式排，位置也照它那样居中 */
  const page = (r, T, c) => { const g = S.g, i = S.ci || 0, ch = (S.route || g.chapters || [])[i] || {}, bl = ch.blocks || [], n = bl.findIndex(b => b.k === 'node'), ls = bl.slice(0, n < 0 ? 2 : n).filter(b => b.k === 'text').flatMap(b => String(b.text).split(/\n+/)).map(t => t.trim()).filter(Boolean);
    const chh = h('div', {class: 'chh'}, h('div', {class: 'chh__k', text: '第' + chapterNo(i) + '章 · ' + (g.name || '')}), h('div', {class: 'chh__t', text: ch.name || g.name || ''})), ln = h('p', {class: 'ln', text: ls[0] || g.name || ''}), inn = h('div', {class: 'rd__in'}, chh, h('div', {class: 'grp'}, ln)), e = h('div', {class: 'rd mo-t', 'data-noink': '1'}, inn); r.append(e);
    const b = e.getBoundingClientRect(), k = b.width / c.W || 1, A = chh.getBoundingClientRect(), B = ln.getBoundingClientRect(), dy = (b.top + b.height / 2 - (A.top + B.bottom) / 2) / k; inn.style.transform = `translateY(${dy.toFixed(1)}px)`; return {e, ln, rest: ls.slice(1), k}; };
  /* 铺开以后直接到故事页：标题和第一行已经写好了，别再从头写一遍。中间隔着掷骰的话不算 */
  let landed = -1e9; const _oc = openChapter; openChapter = function () { const r = _oc.apply(this, arguments); if (performance.now() - landed > 900 || !SCR) return r; landed = -1e9; const t = SCR.querySelector('.chh'), l = SCR.querySelector('.ln.cin-f') || SCR.querySelector('.grp .ln'); if (t) { t.style.transition = 'none'; t.classList.add('on'); } if (l) { const rt = revealText; revealText = function (e) { if (e !== l) return rt.apply(this, arguments); revealText = rt; e._revealed = true; return 0; }; } return r; };
  /* 回票夹：护照合好、停下的那一刻才接（BOOK.CLOSE 毫秒，整段 1800，我从 200 算起），它合得快我就接得早 */
  const from = u => { const a = Math.max(0, ((typeof BOOK === 'object' && BOOK.CLOSE || 260) - 200) / 1600); return u < a ? -1 : clamp((u - a) / (1 - a), 0, 1); };
  return {R, mat, front, copy, url, cv, bg, page, from, land: () => { landed = performance.now(); }};
})();

MORPH.of.paper = (() => {
  const {R, mat, front, copy, url, cv, bg, page} = MO, {seg, mix, E} = FIN, LT = [-.36, -.52, .775];
  const css = (r, n) => getComputedStyle(r).getPropertyValue(n).trim();
  const kindOf = T => T.pal in PAPER ? T.pal : 'white';
  /* 信纸的里面：和故事那一屏同一种纸。整张 3×3 折，三排共用一张图，翻着用 */
  const inner = (k, w, hh, W) => { const c = cv(w, hh), x = c.getContext('2d'); x.drawImage(paperTexture(k, Math.round(w), Math.round(hh), true), 0, 0); if (PAPER[k].ruled) { x.translate((w - W) / 2 - 10, 0); drawRules(x, W + 20, hh); } return c; };
  /* 信上的字，一排一张透明的图：标题和第一行照故事页的位置描，后面几句接着往下写，右上角一个邮戳。坐标以整张信的正中为原点 */
  const write = async (r, T, w, hh, c) => { const P = page(r, T, c), bx = P.e.getBoundingClientRect(), z = Math.min(1.5, 1365 / w), ink = getComputedStyle(P.ln).color, rows = [0, 1, 2].map(i => { const q = cv(w * z, hh * z), x = q.getContext('2d'); x.scale(z, z); x.translate(w / 2, hh * (1.5 - i)); return x; }), all = f => rows.forEach(x => { x.save(); f(x); x.restore(); });
    const tw = document.createTreeWalker(P.e, NodeFilter.SHOW_TEXT), rg = document.createRange(); let n; while ((n = tw.nextNode())) { const s = getComputedStyle(n.parentElement), chs = [...n.data].map((q, i) => { rg.setStart(n, i); rg.setEnd(n, i + 1); const b = rg.getBoundingClientRect(); return [q, (b.left - bx.left) / P.k - c.W / 2, (b.top - bx.top) / P.k - c.H / 2]; }); all(x => { x.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; x.fillStyle = s.color; x.globalAlpha = .72; chs.forEach(([q, a, b]) => x.fillText(q, a, b + x.measureText(q).fontBoundingBoxAscent)); }); }
    const s = getComputedStyle(P.ln), fs = parseFloat(s.fontSize), lh = fs * 1.95, x0 = 30 - c.W / 2, mw = c.W - 60; let y = (P.ln.getBoundingClientRect().bottom - bx.top) / P.k - c.H / 2 + lh * .9; const m = rows[0]; m.font = `${s.fontWeight} ${fs}px ${s.fontFamily}`;
    P.rest.slice(0, 6).forEach(t => { let l = ''; const put = () => { const q = l; if (q) all(x => { x.font = m.font; x.fillStyle = ink; x.globalAlpha = .5; x.fillText(q, x0, y); }); y += lh; l = ''; }; [...t].forEach(q => { if (m.measureText(l + q).width > mw && !'，。、；：！？）」』》…—'.includes(q)) put(); l += q; }); put(); y += lh * .35; });
    const sl = await SEAL.print(T, {color: css(r, '--acc') || ink, px: 420}).catch(() => 0), sx = c.W / 2 - 92, sy = -c.H / 2 + Math.min(168, c.H * .2); all(x => { x.translate(sx, sy); x.rotate(-.2); x.globalAlpha = .6; if (sl) x.drawImage(sl, -66, -66, 132, 132); x.strokeStyle = css(r, '--acc') || ink; x.lineWidth = 1.5; x.globalAlpha = .42; for (let i = 0; i < 5; i++) { x.beginPath(); for (let a = 0; a <= 150; a += 4) { const q = -30 + i * 15 + Math.sin(a / 11) * 3.4; a ? x.lineTo(-74 - a, q) : x.moveTo(-74, q); } x.stroke(); } });
    P.e.remove(); return Promise.all(rows.map(x => url(x.canvas, 'image/webp'))); };
  /* 图印在纸上：四边露出没印到的纸，边不齐，纸纹透上来 */
  const print = (T, k, w, hh) => { const c = cv(w * 2, hh * 2), x = c.getContext('2d'), rd = rng(T.seed % 7919 + 3), pt = paperTexture(k, Math.round(w), Math.round(hh), true), m = 11; x.scale(2, 2);
    x.drawImage(pt, 0, 0, w, hh); x.globalCompositeOperation = 'destination-out'; x.beginPath(); const P = []; const run = (ax, ay, bx, by) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2.4); for (let i = 0; i < n; i++) P.push([mix(ax, bx, i / n) + (rd() - .5) * .9, mix(ay, by, i / n) + (rd() - .5) * .9]); }; run(m, m, w - m, m); run(w - m, m, w - m, hh - m); run(w - m, hh - m, m, hh - m); run(m, hh - m, m, m); P.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.fill();
    x.globalCompositeOperation = 'destination-over'; x.globalAlpha = .13; x.drawImage(pt, 0, 0, w, hh); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,248,230,${(.05 + rd() * .16).toFixed(3)})`; const s = Math.pow(rd(), 3) * 1.6 + .3; x.fillRect(m + rd() * (w - 2 * m), m + rd() * (hh - 2 * m), s, s); }
    if (!PAPER[k].light) { x.strokeStyle = 'rgba(226,184,98,.85)'; x.lineWidth = 1.5; x.strokeRect(1.4, 1.4, w - 2.8, hh - 2.8); x.strokeStyle = 'rgba(226,184,98,.38)'; x.lineWidth = .7; x.strokeRect(m - 3.5, m - 3.5, w - 2 * m + 7, hh - 2 * m + 7); }   /* 黑纸烫一道金边，不然和黑底分不开 */ return c; };
  const piece = (w, hh, ...kids) => { const e = h('div', {class: 'mo-p'}, ...kids); e.style.width = w + 'px'; e.style.height = hh + 'px'; return e; };
  const dark = () => h('b', {class: 'mo-d'});
  /* 一条纸迎不迎光：0 平着，越背光越暗 */
  const shade = n => clamp((1 - Math.max(0, n[0] * LT[0] + n[1] * LT[1] + n[2] * LT[2]) / LT[2]) * .62, 0, .62);

  /* 纸和字只烘一次。票夹停稳以后先叫一次 warm(root, T, ctx)，点下去就不用等 */
  const kept = {}; const bake = (root, T, c) => { const k = kindOf(T), w1 = c.hand.ticket.w, h1 = c.hand.ticket.h, id = [T.id, k, w1, h1, c.W, c.H, S.ci].join(); return kept[id] || (kept[id] = Promise.all([url(inner(k, w1 * 3, h1, c.W)), url(print(T, k, w1, h1), 'image/webp'), write(root, T, w1 * 3, h1, c)])); };
  async function build(root, T, c, w) {
    const k = kindOf(T), tk = c.hand.ticket, w1 = tk.w, h1 = tk.h, W3 = w1 * 3, r = h('div', {class: 'mo-r'}); root.append(r); const cx = tk.x + w1 / 2, cy = tk.y + h1 / 2;
    const [uIn, uPr, uTx] = await bake(root, T, c);
    /* 写着字的那一面：第 row 排，从 x y 起的一块 */
    const inBg = (row, x, y, s) => { const e = h('i', {}); e.style.cssText = `background:url(${uTx[row]}) ${-x}px ${-y}px/${W3}px ${h1}px no-repeat,url(${uIn}) ${-x}px ${-y}px/${W3}px ${h1}px;` + (s || ''); return e; }, all = [], add = e => (r.append(e), all.push(e), e);
    const grad = (hz, j) => h('b', {class: 'mo-d', style: `background:linear-gradient(${(hz ? 90 : 180) + (j ? 180 : 0)}deg,#120c04,rgba(18,12,4,.6) 50%,rgba(18,12,4,0))`});
    /* 画的先后 = 加进来的先后：叠着的纸边 → 上、下、右三折（都从背后出来）→ 正中 → 封面 */
    const edge = [3, 2, 1].map(i => { const e = add(piece(w1, h1, bg(uIn, W3, h1, w1, 0), dark())); e.z = -i * 2.2; e.lastChild.style.opacity = .12 + i * .1; return e; });
    const fold = (hz, len, across, N, bk) => { const st = len / N; return Array.from({length: N}, (_, i) => { const e = piece(hz ? st + 2.4 : across, hz ? across : st + 2.4), d = [grad(hz, 0), grad(hz, 1)]; e.append(...bk(i * st, st), ...d); e.d = d; e.i = i; return add(e); }); };
    const top = fold(0, h1, W3, 4, (d, s) => [inBg(0, 0, h1 - d - s + 1.5)]), bot = fold(0, h1, W3, 4, d => [inBg(2, 0, d - 1.5)]), right = fold(1, w1, h1 + 3, 3, d => [inBg(1, w1 * 2 + d, -1.5)]), mid = add(piece(w1 + 3, h1 + 3, inBg(1, w1 - 1.5, -1.5))), shL = add(piece(w1, h1, h('i', {style: 'background:linear-gradient(90deg,rgba(20,10,0,.62),rgba(20,10,0,0))'})));
    const face = () => { const e = copy(w.card, 0, 0, w1, h1), p = h('i', {style: `width:${w1}px;height:${h1}px;background:url(${uPr}) 0 0/100% 100%`}); e.append(p); return e; };
    const left = fold(1, w1, h1, 7, (d, s) => { const e = h('i', {}), f = face(); f.style.left = -d + 'px'; e.append(f); return [e, inBg(1, w1 - d - s, 0, 'transform:scaleX(-1)')]; }), flat = add(piece(w1, h1, copy(w.card, 0, 0, w1, h1), h('i', {style: `background:url(${uPr}) 0 0/100% 100%`})));
    /* 折痕：两条竖的两条横的 */
    const cr = [-1, 1].flatMap(s => [['x', s], ['y', s]]).map(([d, s]) => { const e = piece(d === 'x' ? 26 : W3, d === 'x' ? h1 * 3 : 26); e.append(h('i', {style: `background:linear-gradient(${d === 'x' ? 90 : 180}deg,${PAPER[k].light ? 'rgba(60,34,6,0),rgba(60,34,6,.16) 46%,rgba(40,20,0,.34) 50%,rgba(255,250,235,.5) 53%,rgba(255,250,235,0)' : 'rgba(0,0,0,0),rgba(0,0,0,.4) 46%,rgba(0,0,0,.7) 50%,rgba(255,226,170,.2) 53%,rgba(255,226,170,0)'})`})); e.o = d === 'x' ? [s * w1 / 2 - 13, -h1 * 1.5, .1] : [-W3 / 2, s * h1 / 2 - 13, .1]; return add(e); });
    /* 最后那一屏：和故事后面的纸同一张，同一个位置，上面是故事页的标题和第一行 */
    const last = h('canvas', {class: 'mo-f', width: c.W, height: c.H}); { const g = last.getContext('2d'), t = paperTexture(k, c.W + 20, c.H + 20); g.drawImage(t, -10, -10); if (PAPER[k].ruled) { g.translate(-10, -10); drawRules(g, c.W + 20, c.H + 20); g.setTransform(1, 0, 0, 1, 0, 0); } const l = g.createLinearGradient(0, 0, c.W, c.H); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(.5, PAPER[k].light ? 'rgba(255,255,255,.05)' : 'rgba(255,240,200,.03)'); l.addColorStop(1, 'rgba(0,0,0,.04)'); g.fillStyle = l; g.fillRect(0, 0, c.W, c.H); r.append(last); }
    const pg = page(r, T, c).e;

    const X = [1, 0, 0], Y = [0, 1, 0], show = (e, on) => { const v = on ? 'inherit' : 'hidden'; if (e._v !== v) { e._v = v; e.style.visibility = v; } return on; };
    let V = null, br = 0, b0 = 0; const lay = (e, o, ax, ay) => { const m = mat(V, o, ax || X, ay || Y); e.style.transform = m.css; return m; };
    const lit = (e, a, b) => [a, b].forEach((v, j) => { v = v.toFixed(2); if (e.d[j]._o !== v) e.d[j].style.opacity = e.d[j]._o = v; });
    /* 封面：从上面往左翻。p 0 盖着、1 摊平；尖上跟着慢半拍，所以是弯的 */
    const cover = (es, p, z, lag) => { const a = p * 180, k = lag * Math.sin(Math.PI * p), N = es.length, st = w1 / N, nl = i => { const f = (a + k * (.42 - i / N)) * R; return [-Math.sin(f), 0, Math.cos(f)]; }; let q = -w1 / 2, zz = z; for (const e of es) { show(e, 1); const f = (a + k * (.42 - (e.i + .5) / N)) * R, C = Math.cos(f), D = Math.sin(f), m = lay(e, [q, -h1 / 2, zz], [C, 0, D], Y), fr = front(m, 20, 20);
        if (e._f !== fr) { e._f = fr; e.children[0].style.visibility = fr ? 'inherit' : 'hidden'; e.children[1].style.visibility = fr ? 'hidden' : 'inherit'; } lit(e, ...[e.i, e.i + 1].map(i => shade(fr ? nl(i) : nl(i).map(v => -v)))); q += C * st; zz += D * st; } };
    /* 背后那三折：绕着折线从后面翻出来，过了一半才露面。sg 往哪边出来（+1 右／下，-1 上） */
    const back = (es, hz, hinge, sg, p, lag) => { const a = p * 180, k = lag * Math.sin(Math.PI * p), N = es.length, st = (hz ? w1 : h1) / N, at = i => (a + k * (.42 - i / N)) * R; let q = hinge, zz = -.6; for (const e of es) { const f = at(e.i + .5), C = -Math.cos(f), D = -Math.sin(f), o = sg > 0 ? [q, zz] : [q - C * st, zz + D * st], x = sg > 0 ? [C, D] : [C, -D]; const m = hz ? lay(e, [o[0], -h1 / 2 - 1.5, o[1]], [x[0], 0, x[1]], Y) : lay(e, [-W3 / 2, o[0], o[1]], X, [0, x[0], x[1]]); q += C * st * sg; zz += D * st;
        if (show(e, p > .3 && front(m, 20, 20))) { const v = [e.i, e.i + 1].map(i => { const g = at(i), n = [Math.sin(g) * sg, -Math.cos(g)]; return shade(hz ? [n[0], 0, n[1]] : [0, n[0], n[1]]); }); sg < 0 && v.reverse(); lit(e, ...v); } } };
    const hide = es => es.forEach(e => show(e, 0));

    function frame(u) {
      const g = u <= HOLD + 1e-6 ? 1 : 1 - seg(u, HOLD, HOLD + .08), wob = br * g;
      const up = seg(u, 0, .08, E.out2), op = clamp(seg(u, .07, .37, E.io) + wob, 0, 1), rt = seg(u, .13, .37, E.io), tp = seg(u, .17, .47, E.io), bo = seg(u, .22, .54, E.io), out = seg(u, .1, .42, E.io), near = seg(u, .52, .84, E.io), fl = seg(u, .6, .88, E.io), sm = .9, on = u > .08;
      V = {cx: cx + 34 * seg(u, .08, .2, E.out2) * (1 - seg(u, .24, .42, E.io)), cy: mix(cy, c.H * .5, out), p: 1100, s: mix(mix(1 + .03 * up, sm, out), 1, near), rx: (up * 8 + out * 5) * (1 - near) + wob * 9, ry: (-7 * up + 3 * out) * (1 - near) + wob * 22};
      const z0 = 3, rest = 1 - (1 - fl) * .035;
      if (show(flat, u > 0 && !on)) { lay(flat, [-w1 / 2, -h1 / 2, z0 + 2]); flat.lastChild.style.opacity = up; flat.style.borderRadius = mix(tk.r, 2, up) + 'px'; }
      edge.forEach(e => { if (show(e, u > .05 && rt < .5)) { lay(e, [-w1 / 2 + e.z * -.9, -h1 / 2 + e.z * -.9, e.z]); e.style.opacity = seg(u, .05, .08) * (1 - seg(rt, .2, .5)); } });
      if (show(mid, on)) { lay(mid, [-w1 / 2 - 1.5, -h1 / 2 - 1.5, 0]); cover(left, op, z0 * (1 - fl), 84); back(right, 1, w1 / 2, 1, rt * rest, 70); back(top, 0, -h1 / 2 + 1.5, -1, tp * rest, 62); back(bot, 0, h1 / 2 - 1.5, 1, bo * rest, 66); } else [left, right, top, bot].forEach(hide);
      if (show(shL, on && op > 0 && op < .62)) { const q = clamp(Math.cos(op * Math.PI) + .35, .05, 1); lay(shL, [-w1 / 2, -h1 / 2, z0 * .6], [q, 0, 0]); shL.style.opacity = (1 - op * 1.6) * .9; }
      cr.forEach((e, i) => { if (show(e, (i % 2 ? tp > .97 && bo > .97 : tp > .97 && bo > .97 && op > .97) && fl < 1)) { lay(e, e.o); e.style.opacity = (1 - fl) * seg(u, .55, .6) * .85; } });
      last.style.opacity = seg(u, .82, .96).toFixed(3); pg.style.opacity = seg(u, .8, .96).toFixed(3); w.card.style.visibility = u > .004 ? 'hidden' : '';
      if (u >= 1) MO.land();
    }
    return {frame, wait(n) { b0 = b0 || n; const t = (n - b0) / 1000; br = (Math.sin(t * 1.9) * .055 + Math.sin(t * 4.3) * .014) * Math.min(1, t); }};
  }
  const HOLD = .185;

  /* 出：护照的封面往上翻开，里外合起来就是那张票 */
  async function out(root, T, c, w) {
    const tk = c.hand.ticket, bk = c.hand.book, r = h('div', {class: 'mo-r'}), w1 = tk.w, hf = tk.h / 2, k0 = bk.w / w1; root.append(r); const uPr = (await bake(root, T, c))[1];
    const half = y => { const e = copy(w.card, 0, y, w1, hf); e.append(h('i', {style: `width:${w1}px;height:${hf}px;background:url(${uPr}) 0 ${-y}px/${w1}px ${tk.h}px`})); return e; };
    const low = piece(w1, hf, half(hf), dark()), fl = piece(w1, hf), cv0 = typeof BOOK === 'object' && BOOK.closed ? await BOOK.closed(T) : h('div', {}), fr = h('i', {}, cv0), bc = h('i', {style: 'transform:scaleY(-1)'}, half(0)), d = dark(), cr = piece(w1, 26, h('i', {style: 'background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.42) 48%,rgba(255,250,235,.4) 54%,rgba(255,250,235,0))'}));
    if (!cv0.children.length && !cv0.style.background) cv0.style.cssText = 'position:absolute;inset:0;border-radius:10px;background:#5b2018'; Object.assign(cv0.style, {position: 'absolute', left: 0, top: 0, margin: 0, transformOrigin: '0 0', transform: `scale(${1 / k0},${hf / bk.h})`, width: bk.w + 'px', height: bk.h + 'px'});
    fl.append(fr, bc, d); r.append(low, fl, cr); w.card.style.visibility = 'hidden'; const X = [1, 0, 0];
    return {frame(u) { u = MO.from(u); r.style.opacity = u < 0 ? 0 : 1; u = Math.max(0, u);   /* 护照还没停稳：先不露面，免得看见两本 */
      const p = seg(u, 0, .7, q => mix(E.out2(q), E.io(q), .5)), go = seg(u, 0, .74, q => mix(E.out2(q), E.io(q), .5)), ink = 1 - seg(u, .7, .94, E.io), V = {cx: mix(bk.x, tk.x + w1 / 2, go), cy: mix(bk.y - bk.h / 2, tk.y + hf, go), p: 1100, s: mix(k0, 1, go), rx: Math.sin(Math.PI * p) * 10, ry: 0}, a = p * 180 * R, kh = mix(bk.h / k0 / hf, 1, go), C = Math.cos(a) * kh, D = Math.sin(a) * kh, end = u > .97;
      low.style.transform = mat(V, [-w1 / 2, 0, 0], X, [0, kh, 0]).css; const m = mat(V, [-w1 / 2, 0, 1.2], X, [0, C, D]), f = front(m, 20, 20); fl.style.transform = m.css; fr.style.visibility = f ? 'inherit' : 'hidden'; bc.style.visibility = f ? 'hidden' : 'inherit'; d.style.opacity = shade(f ? [0, -D, C] : [0, D, -C]); low.lastChild.style.opacity = .55 * (1 - seg(p, .1, .7));
      [low, bc].forEach(e => { e.querySelector('.mo-c>i').style.opacity = ink; }); cr.style.transform = mat(V, [-w1 / 2, -13, 1.4], X, [0, 1, 0]).css; cr.style.opacity = seg(p, .9, 1) * ink; const q = mix(3, tk.r, 1 - ink) + 'px'; low.style.borderRadius = `0 0 ${q} ${q}`; bc.style.borderRadius = `${q} ${q} 0 0`; bc.style.overflow = 'hidden';
      low.style.visibility = !end && p > .02 ? 'inherit' : 'hidden'; fl.style.visibility = cr.style.visibility = end ? 'hidden' : 'inherit'; w.card.style.visibility = end ? '' : 'hidden'; if (end) w.set({});
    }}; }
  return {ms: 2100, hold: HOLD, build, out, warm: bake};
})();

/* 星尘。进：票从左下角碎成星尘，被一股风带成一条星河，再收拢成故事的第一行字；最后一格就是故事页的底和那行字。
   出：护照一合上就碎，星尘直接落成票夹里那张盖过章的票，散和聚叠着走，中间不停。【F5b】 */
/* 故事页打开时的样子，星尘和末世都接到它上面：底用故事页自己的 World 画一帧，字用故事页自己的排版量。
   → {bg 一屏大的底, el 第一行字（真的 DOM，默认看不见）, cs 每个字 {c,x,y,w,h}（y 是基线）, font, px 字号, light} */
MORPH.page = async (root, c) => {
  const W = c.W, H = c.H, D = Math.min(2, 1365 / H), ch = (S.route && S.route[0]) || S.g.chapters[0], b = (ch.blocks || []).find(q => (q.k === 'text' || q.k === 'optional') && String(q.text).trim()), txt = b ? String(b.text).split(/\n+/).map(t => t.trim()).filter(Boolean)[0] : S.g.name;
  const w = new World(h('canvas'), S.fam, {img: ch.img || S.g.cover, mode: 'read', chapter: 0}), bg = h('canvas', {width: Math.round(W * D), height: Math.round(H * D)}), x = bg.getContext('2d'), light = !!(PAL_LIGHT[S.fam] || {})[S.pal];
  /* 不要流星、不打闪：先画一次把天气建好，再画打开那一刻的 */
  w.nextShoot = 1e9; w.dt = .001; w.t = 0; w.draw(); w.flashAt = w.glowAt = 1e9; w.t = performance.now() / 1000 + 3; w.draw(); x.drawImage(w.cv, 0, 0, bg.width, bg.height);
  if (S.fam === 'stardust') { const r = rng(13), kx = W / 390, ky = H / 844; x.setTransform(D * kx, 0, 0, D * ky, 0, 0); for (let i = 0; i < 14; i++) { const z = .2 + r() * .8, X = r() * 390, Y = r() * 844; r(); r(); r(); r(); const s = dotSprite(.7 + z * 1.9, light ? '70,72,96' : '255,248,232'), a = s.width / 2; x.globalAlpha = .35 + z * .5; x.drawImage(s, X - a / 2, Y - a / 2, a, a); } x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; }
  const ln = h('p', {class: 'ln'}); if (b && b.who) ln.append(h('span', {class: 'who', text: b.who})); const tn = document.createTextNode(txt); ln.append(tn);
  const el = h('div', {class: 'mo-pg', 'aria-hidden': 'true'}, h('div', {class: 'rd'}, h('div', {class: 'rd__in'}, h('div', {class: 'chh'}, h('div', {class: 'chh__k', text: '第' + chapterNo(0) + '章 · ' + S.g.name}), h('div', {class: 'chh__t', text: ch.name})), h('div', {class: 'grp'}, ln)))); root.append(el);
  const cs = getComputedStyle(ln), font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; try { await document.fonts.load(font, txt); await document.fonts.load('28px Rub', txt); } catch (_) {}
  /* 只取排出来的第一行；同一段后面的行和页上别的东西一起出来 */
  const P0 = ph().getBoundingClientRect(), z = P0.width / ph().offsetWidth, g = document.createRange(), m = h('canvas').getContext('2d'), out = []; m.font = font; const fm = m.measureText('国'), as = fm.fontBoundingBoxAscent / (fm.fontBoundingBoxAscent + fm.fontBoundingBoxDescent); let top = null, n = 0;
  for (let i = 0; i < txt.length; i++) { g.setStart(tn, i); g.setEnd(tn, i + 1); const q = g.getBoundingClientRect(), y = (q.top - P0.top) / z, hh = q.height / z; if (top == null) top = y; if (y > top + hh * .6) break; n = i + 1; if (txt[i].trim()) out.push({c: txt[i], x: (q.left - P0.left) / z, y: y + hh * as, w: q.width / z, h: hh}); }
  if (n < txt.length) { const rest = tn.splitText(n), s = h('span', {class: 'rest'}); rest.replaceWith(s); s.append(rest); }
  /* 星尘的故事页，靠下的行本来就淡一点、低一点（矮屏才碰得到） */
  if (S.fam === 'stardust' && out.length) { const mid = top + out[0].h / 2, t = clamp((mid - H * .56) / (H * .36), 0, 1); if (t > 0) { ln.style.transform = `translate3d(0,${(t * 34).toFixed(1)}px,0) scale(${(1 - t * .1).toFixed(3)})`; el.style.setProperty('--o', 1 - t * t); el._o = 1 - t * t; out.forEach(q => { q.y += t * 34; }); } }
  el.style.opacity = 0; return {bg, el, cs: out, font, px: parseFloat(cs.fontSize), color: cs.color, light, D, show(v) { el.style.opacity = (v * (el._o || 1)).toFixed(3); }};
};
MORPH.of.stardust = {ms: 2900, hold: .5,
  /* 票切成小格，每格一颗星；src 是另一张图（护照），格子一一对应 */
  async grid(root, T, c, done, wl, src, R0) {
    const D = Math.min(2, 1365 / c.H), k = c.hand.ticket, Z = 7, nx = Math.ceil(k.w / Z), ny = Math.ceil(k.h / Z), r = rng(T.seed + 77), light = !done && !!(PAL_LIGHT.stardust || {})[T.pal], cv = h('canvas', {class: 'mo-cv', width: Math.round(c.W * D), height: Math.round(c.H * D)}), x = cv.getContext('2d'), face = await MORPH.face(T, k.w, k.h, D, done, wl);
    const tiny = im => { const s = h('canvas', {width: nx, height: ny}), y = s.getContext('2d', {willReadFrequently: true}); y.imageSmoothingQuality = 'high'; y.drawImage(im, 0, 0, nx, ny); return y.getImageData(0, 0, nx, ny).data; }, a = tiny(face), b = src && tiny(src);
    /* 颜色归成几档，画的时候少换笔 */
    const col = (d, q, z) => { let [R, G, B] = [d[q], d[q + 1], d[q + 2]]; const up = (130 + 125 * z) / Math.max(R, G, B, 46), f = v => (Math.round(v / 24) * 24) | 0; return light ? `rgb(${f(R * .5)},${f(G * .5)},${f(B * .58)})` : `rgb(${Math.min(255, f(R * up * .72 + 66))},${Math.min(255, f(G * up * .72 + 68))},${Math.min(255, f(B * up * .72 + 78))})`; };
    const P = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = (j * nx + i) * 4, z = r(), e = {i, j, x: k.x + (i + .5) * Z, y: k.y + (j + .5) * Z, f: (1 - j / ny) * .62 + i / nx * .38, z, n: r(), a: r() * 6.283, g: (r() + r() + r()) / 1.5 - 1, col: col(a, q, z), col2: b && col(b, q, z), on: 0}; if (R0) { e.bx = R0.x + (i + .5) / nx * R0.w; e.by = R0.y + (j + .5) / ny * R0.h; } P.push(e); }
    const glow = (() => { const g = h('canvas', {width: 48, height: 48}), y = g.getContext('2d'), q = y.createRadialGradient(24, 24, 0, 24, 24, 24), w = light ? '20,24,36' : '255,250,240'; q.addColorStop(0, `rgba(${w},1)`); q.addColorStop(.1, `rgba(${w},.7)`); q.addColorStop(.35, `rgba(${w},.14)`); q.addColorStop(1, `rgba(${w},0)`); y.fillStyle = q; y.fillRect(0, 0, 48, 48); return g; })();
    /* 还没碎（或已经落好）的格子，一行一行连着贴原图 */
    const tiles = (im, X, Y, w, hh, rad, on) => { const cw = w / (k.w / Z), chh = hh / (k.h / Z), sx = im.width / w, sy = im.height / hh; x.save(); rrect(x, X, Y, w, hh, rad); x.clip(); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (!on(P[j * nx + i])) continue; let n = i; while (n + 1 < nx && on(P[j * nx + n + 1])) n++; const a = i * cw, q = Math.min(w, (n + 1) * cw) - a, b = j * chh, e = Math.min(hh, b + chh) - b; if (q > 0 && e > 0) x.drawImage(im, a * sx, b * sy, q * sx, e * sy, X + a, Y + b, q + .4, e + .4); i = n; } x.restore(); };
    const dot = (X, Y, z, a, f) => { x.globalAlpha = a; if (x._f !== f) x.fillStyle = x._f = f; if (z < 2.2) x.fillRect(X - z / 2, Y - z / 2, z, z); else { x.beginPath(); x.arc(X, Y, z / 2, 0, 6.3); x.fill(); } };
    return {cv, x, D, k, Z, P, face, glow, tiles, dot, light, r};
  },
  async build(root, T, c, w) {
    const {seg, mix, E} = FIN, W = c.W, H = c.H, pg = await MORPH.page(root, c), m = await this.grid(root, T, c, false, w), {x, D, P, k, Z, r} = m; root.insertBefore(m.cv, pg.el);
    /* 字的落点：把那行字放大描一遍，挑出有墨的点 */
    const Q = 4, x0 = Math.min(...pg.cs.map(q => q.x)), x1 = Math.max(...pg.cs.map(q => q.x + q.w)), y0 = pg.cs[0].y - pg.px * 1.1, tw = x1 - x0, tc = h('canvas', {width: Math.ceil(tw * Q) + 8, height: Math.ceil(pg.px * 1.6 * Q)}), y = tc.getContext('2d', {willReadFrequently: true}); y.scale(Q, Q); y.font = pg.font; pg.cs.forEach(q => y.fillText(q.c, q.x - x0, q.y - y0)); const im = y.getImageData(0, 0, tc.width, tc.height).data, ink = []; for (let b = 1; b < tc.height; b += 3) for (let a = 1; a < tc.width; a += 3) if (im[(b * tc.width + a) * 4 + 3] > 110) ink.push([x0 + a / Q, y0 + b / Q]);
    for (let i = ink.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [ink[i], ink[j]] = [ink[j], ink[i]]; }
    /* 星河：从左下弯到右上。一半的星尘进星河，其余在路上熄掉 */
    const mid = s => H * (.80 - .56 * s) + Math.sin(s * 6.0 + .6) * H * .045, live = P.filter(p => p.n < .6), far = P.filter(p => p.n >= .6), nt = Math.min(ink.length, Math.round(live.length * .86));
    P.forEach(p => { const s = p.q = clamp(p.f * .8 + r() * .5 - .12, -.08, 1.08), wd = H * (.04 + .105 * Math.sin(clamp(s, 0, 1) * Math.PI)) * (r() < .25 ? 2.4 : 1); p.s0 = s; p.o = p.g * wd; p.s = p.f * .62 + r() * r() * .12; p.sz = .9 + p.z * p.z * 2.1; p.big = 0; p.cx = (r() - .3) * 120; p.cy = -40 - r() * 130; });
    live.forEach((p, i) => { p.t = i < nt ? ink[i % ink.length] : null; p.late = p.t ? (p.t[0] - x0) / Math.max(1, tw) * .42 + r() * .2 : 0; p.sw = (r() - .5) * 190; if (!p.t || r() < .06) p.big = 1; });
    /* 星河里的雾光：和星尘同色，提前糊好 */
    const hz = (() => { const n = 6, a = h('canvas', {width: Math.ceil(W / n), height: Math.ceil(H / n)}), q = a.getContext('2d'); P.forEach((p, i) => { if (i % 4) return; const X = p.s0 * W / n, Y = (mid(p.s0) + p.o * .5) / n, R = 7 + p.z * 8, g = q.createRadialGradient(X, Y, 0, X, Y, R), cc = p.col.slice(4, -1); g.addColorStop(0, `rgba(${cc},${m.light ? .1 : .13})`); g.addColorStop(1, `rgba(${cc},0)`); q.fillStyle = g; q.fillRect(X - R, Y - R, R * 2, R * 2); }); /* 缩小再放大两回，边就化开了 */ const b = h('canvas', {width: 13, height: 28}), y = b.getContext('2d'), o = h('canvas', {width: a.width, height: a.height}), e = o.getContext('2d'); y.imageSmoothingQuality = e.imageSmoothingQuality = 'high'; y.drawImage(a, 0, 0, 13, 28); e.drawImage(b, 0, 0, o.width, o.height); e.globalAlpha = .35; e.drawImage(a, 0, 0); return o; })();
    const txt = w.card.querySelector('.wlt-ct') || h('i'); let dr = 0, l = 0;
    return {frame(u) {
      txt.style.opacity = 1 - seg(u, 0, .1); w.card.style.opacity = u > .03 ? 0 : 1; pg.show(seg(u, .85, .95, E.io)); x.setTransform(D, 0, 0, D, 0, 0); x.clearRect(0, 0, W, H); if (u <= .03) return; x._f = '';
      const v = seg(u, .03, .5), base = seg(u, .1, .46, E.io), ga = seg(u, .5, .93), tm = dr + u * 1.6; if (base > 0) { x.globalAlpha = base; x.drawImage(pg.bg, 0, 0, W, H); }
      const hv = seg(v, .3, 1, E.io), hg = seg(ga, .05, .75, E.io); if (hv > 0 && hg < 1) { x.globalAlpha = hv * (1 - hg) * (m.light ? .2 : .3); const ky = mix(1, .25, hg), cy = mix(H * .52, pg.cs[0].y, hg); x.drawImage(hz, Math.sin(tm * .7) * 6 - 8, cy - H * .52 * ky, W + 16, H * ky); }
      x.globalAlpha = 1; if (v < .8) m.tiles(m.face, k.x, k.y, k.w, k.h, k.r, p => v < p.s);
      if (ga >= 1 && u >= 1) return;
      const fade = 1 - seg(u, .87, .96), sd = tm * .022;
      for (const p of P) { const a = seg(v, p.s, p.s + .3); if (a <= 0) continue; const lv = p.n < .6, die = lv ? 1 : 1 - seg(a, .45, 1); if (die <= .01) continue;
        const t = E.io(a), arc = Math.sin(a * Math.PI), s = p.s0 + sd * (.4 + p.z), X1 = s * W + p.cx * .1, Y1 = mid(s) + p.o + Math.sin(tm * 1.1 + p.a) * 3; let X = mix(p.x, X1, t) + p.cx * arc * .5, Y = mix(p.y, Y1, t) + p.cy * arc * .5, z = mix(a < .3 ? mix(Z, 2.4, E.out2(a / .3)) : 2.4, p.sz, seg(a, .3, .8)), al = die * (.55 + .45 * Math.sin(p.a + tm * 2.6)) * a + die * (1 - a);
        if (ga > 0) { if (p.t) { const b = seg(ga, p.late * .62, p.late * .62 + .56), e = E.io(b), q = Math.sin(b * Math.PI) * p.sw; X = mix(X, p.t[0], e) + q * .35; Y = mix(Y, p.t[1], e) - q * .5; z = mix(z, .85, e); al = mix(al, 1, e); } else al *= 1 - seg(ga, .2 + p.z * .3, .6 + p.z * .4); }
        al *= fade; if (al <= .01) continue; if (p.big && a > .5) { const g = (p.t ? 6 : 7 + p.z * 9) * (1 - (p.t ? seg(ga, .4, .9) : 0)); if (g > .5) { x.globalAlpha = al * seg(a, .5, 1) * .9; x.drawImage(m.glow, X - g, Y - g, g * 2, g * 2); } }
        m.dot(X, Y, z, al, ga > 0 && p.t && ga > p.late * .62 + .42 ? pg.color : p.col); }
      x.globalAlpha = 1; }, wait(n) { if (l) dr += Math.min(50, n - l) / 1000 * .8; l = n; }};
  },
  async out(root, T, c, w) {
    const {seg, mix, E} = FIN, b = c.hand.book, R0 = {x: b.x - b.w / 2, y: b.y - b.h / 2, w: b.w, h: b.h}, bk = BOOK.closed(T).querySelector('canvas'), m = await this.grid(root, T, c, true, w, bk, R0), {x, D, P, k, Z, r} = m, a0 = MORPH.shut(); root.append(m.cv);
    P.forEach(p => { p.s = (1 - p.f) * .42 + r() * r() * .1; p.d = .34 + r() * .12; p.cx = (r() - .5) * 150; p.cy = -30 - r() * 110; });
    return {frame(u) {
      const v = seg(u, a0 - .05, .95), on = u >= .955; w.card.style.opacity = on ? 1 : 0; x.setTransform(D, 0, 0, D, 0, 0); x.globalAlpha = 1; x.clearRect(0, 0, c.W, c.H); if (on) return; x._f = '';
      if (v < .55) m.tiles(bk, R0.x, R0.y, R0.w, R0.h, 10, p => v < p.s); m.tiles(m.face, k.x, k.y, k.w, k.h, k.r, p => v >= p.s + p.d);
      for (const p of P) { const a = seg(v, p.s, p.s + p.d); if (a <= 0 || a >= 1) continue; const t = E.io(a), arc = Math.sin(a * Math.PI), sw = arc * (p.z - .3), X = mix(p.bx, p.x, t) + p.cx * arc * .6 + sw * 26, Y = mix(p.by, p.y, t) + p.cy * arc * .6, z = mix(1.3 + p.z * 1.9, Z + .3, Math.pow(Math.abs(a * 2 - 1), 3)); if (p.n > .93) { const g = 12 * arc; x.globalAlpha = arc; x.drawImage(m.glow, X - g, Y - g, g * 2, g * 2); } m.dot(X, Y, z, 1, a < .5 ? p.col2 : p.col); }
      x.globalAlpha = 1; }};
  }};
/* 出游戏：护照在 home 的第几分之几合上（合上以前由 pass 盖在上面画） */
MORPH.shut = () => clamp(((typeof BOOK !== 'undefined' && BOOK.CLOSE || 260) - 200) / 1600, 0, .3);
function rrect(x, a, b, w, hh, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + hh, r); x.arcTo(a + w, b + hh, a, b + hh, r); x.arcTo(a, b + hh, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }

/* 末世。进：天气从票的四边爬进来，票成了一块蒙住的玻璃，镜头贴上去，有人用手指写下故事的第一行字；镜头退开，雾散了，那行字就留在故事页上。
   出：护照一合上就蒙住，缩成票那么大，雾从中间散开，是盖过章的票。天气跟着配色：雪、雨、雷雨、雾、晴天的尘。【F5c】 */
MORPH.of.survival = {ms: 3300, hold: .4,
  async make(root, T, c, done, wl) {
    const {mix} = FIN, W = c.W, H = c.H, D = Math.min(2, 1365 / H), k = c.hand.ticket, wx = MORPH.wx(), can = (w, hh) => { const e = h('canvas', {width: Math.ceil(w), height: Math.ceil(hh)}); return [e, e.getContext('2d')]; }, cv = h('canvas', {class: 'mo-cv', width: Math.round(W * D), height: Math.round(H * D)}), x = cv.getContext('2d'), face = await MORPH.face(T, k.w, k.h, D, done, wl); root.append(cv);
    const cold = wx === 'snow', wet = wx === 'storm' || wx === 'rain', dust = wx === 'clear', night = wx === 'storm', r = rng(T.seed + 91);
    /* 一张能平滑取样的噪声 */
    const nz = (() => { const n = 64, a = Float32Array.from({length: n * n}, () => r()), at = (i, j) => a[((j % n + n) % n) * n + (i % n + n) % n], s = v => v * v * (3 - 2 * v), one = (u, v) => { const i = Math.floor(u), j = Math.floor(v), p = s(u - i), q = s(v - j); return mix(mix(at(i, j), at(i + 1, j), p), mix(at(i, j + 1), at(i + 1, j + 1), p), q); }; return (u, v) => one(u, v) * .55 + one(u * 2.1 + 9, v * 2.1) * .28 + one(u * 4.3, v * 4.3 + 5) * .17; })();
    /* 玻璃上的雾：先糊的一层，再是水珠、冰花或尘。同一个种子能按不同的精细度画，镜头贴近时换细的那张 */
    const soft = (() => { const m = 3, [a, y] = can(W / m, H / m), im = y.createImageData(a.width, a.height), base = cold ? [222, 233, 244] : night ? [112, 126, 150] : wet ? [184, 198, 210] : dust ? [214, 194, 158] : [236, 238, 234]; for (let j = 0; j < a.height; j++) for (let i = 0; i < a.width; i++) { const v = nz(i / 30, j / 30), f = nz(i / 5 + 40, j / 5), q = (j * a.width + i) * 4, ed = Math.min(i, a.width - i, j * .6, (a.height - j) * .6) / (a.width / 2), l = .8 + v * .3 + (f - .5) * .07; im.data[q] = base[0] * l; im.data[q + 1] = base[1] * l; im.data[q + 2] = base[2] * l; im.data[q + 3] = 255 * Math.min(1, .7 + v * .2 + (1 - Math.min(1, ed)) * .12); } y.putImageData(im, 0, 0); return a; })();
    const glass = (s, X, Y, w, hh) => { const [e, g] = can(w * s, hh * s), r = rng(T.seed + 311); g.scale(s, s); g.translate(-X, -Y); g.imageSmoothingQuality = 'high'; g.drawImage(soft, 0, 0, W, H); const near = (p, q, b) => p > X - b && p < X + w + b && q > Y - b && q < Y + hh + b;
      if (cold) { /* 冰花：从边上长出来，一层清楚的，底下垫一层化开的 */ const [fc, f] = can(e.width, e.height); f.scale(s, s); f.translate(-X, -Y); f.lineCap = 'round'; const fern = (p, q, a, l, wd, d) => { if (l < 2.5 || d > 3) return; const n = Math.max(3, l / (4 + d * .6) | 0), bend = (r() - .5) * .09; let u = p, v = q, b = a; for (let i = 0; i < n; i++) { b += bend + (r() - .5) * .14; const st = l / n * (.8 + r() * .4), u2 = u + Math.cos(b) * st, v2 = v + Math.sin(b) * st, t = 1 - i / n; f.lineWidth = Math.max(.22, wd * t); f.beginPath(); f.moveTo(u, v); f.lineTo(u2, v2); f.stroke(); u = u2; v = v2; if (d < 3) for (const s of [-1, 1]) if (r() > .16) fern(u, v, b + s * (.7 + r() * .5), l * (.16 + r() * .22) * (.35 + t * .75), wd * .5, d + 1); } }; for (let i = 0; i < 58; i++) { const e = r() * 4 | 0, t = r(), p = e === 0 ? t * W : e === 1 ? W + 4 : e === 2 ? t * W : -4, q = e === 0 ? -4 : e === 1 ? t * H : e === 2 ? H + 4 : t * H, a = Math.atan2(H / 2 - q, W / 2 - p) + (r() - .5) * 1.5; f.strokeStyle = `rgba(255,255,255,${.3 + r() * .4})`; fern(p, q, a, 40 + r() * 115, .9 + r() * .9, 0); }
        const [sc, y] = can(W / 7, H / 7); y.imageSmoothingQuality = 'high'; y.drawImage(fc, 0, 0, fc.width, fc.height, X / 7, Y / 7, w / 7, hh / 7); g.globalAlpha = .9; g.drawImage(sc, 0, 0, W, H); g.globalAlpha = .8; g.drawImage(fc, X, Y, w, hh); g.globalAlpha = 1; }
      /* 细密的水汽：小珠子，亮的一边朝上 */
      if (!dust && !cold) for (let i = 0; i < 5200; i++) { const p = r() * W, q = r() * H, z = .3 + r() * r() * .9, a = r(); if (!near(p, q, 2)) continue; g.fillStyle = a > .5 ? 'rgba(255,255,255,.2)' : 'rgba(10,18,32,.13)'; g.beginPath(); g.arc(p, q, z, 0, 7); g.fill(); }
      if (wet || wx === 'fog') { const n = wet ? 330 : 90; for (let i = 0; i < n; i++) { const z = .8 + r() * r() * r() * 5, p = r() * W, q = r() * H, run = z > 3 && r() > .35, l = 40 + r() * 150, b1 = (r() - .5) * 6, b2 = (r() - .5) * 6; if (run) { const t = g.createLinearGradient(0, q - l, 0, q); t.addColorStop(0, 'rgba(0,0,0,0)'); t.addColorStop(1, 'rgba(0,0,0,.7)'); g.globalCompositeOperation = 'destination-out'; g.strokeStyle = t; g.lineWidth = z * 1.15; g.lineCap = 'round'; g.beginPath(); g.moveTo(p + b1, q - l); g.quadraticCurveTo(p + b2, q - l / 2, p, q); g.stroke(); g.globalCompositeOperation = 'source-over'; } if (!near(p, q, 8)) continue; bead(g, p, q, z); } }
      if (dust) for (let i = 0; i < 6500; i++) { const p = r() * W, q = r() * H, z = .3 + r() * r() * 1.2, a = r(); if (!near(p, q, 2)) continue; g.fillStyle = a > .5 ? 'rgba(112,86,48,.34)' : 'rgba(255,247,226,.4)'; g.beginPath(); g.arc(p, q, z, 0, 7); g.fill(); }
      return e; };
    const bead = (g, p, q, z) => { const f = g.createRadialGradient(p, q - z * .3, z * .1, p, q, z * 1.1); f.addColorStop(0, night ? 'rgba(20,28,46,.5)' : 'rgba(60,82,104,.42)'); f.addColorStop(.7, night ? 'rgba(12,18,32,.62)' : 'rgba(44,62,84,.5)'); f.addColorStop(1, 'rgba(20,28,40,0)'); g.fillStyle = f; g.beginPath(); g.ellipse(p, q, z, z * 1.14, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.ellipse(p, q + z * .55, z * .55, z * .28, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(p - z * .3, q - z * .42, z * .24, z * .15, -.5, 0, 7); g.fill(); };
    /* 隔着雾看见的票：缩小再放大，就是糊的 */
    const blur = im => { const [a, y] = can(14, 21); y.imageSmoothingQuality = 'high'; y.drawImage(im, 0, 0, 14, 21); const [b, z] = can(W / 3, H / 3); z.imageSmoothingQuality = 'high'; z.drawImage(a, 0, 0, b.width, b.height); return b; }, dim = blur(face);
    /* 爬进来的次序：离边越近越早 */
    const mw = 96, mh = 144, thr = Float32Array.from({length: mw * mh}, (_, q) => { const i = q % mw, j = q / mw | 0, d = Math.min(i, mw - 1 - i, j * .66, (mh - 1 - j) * .66) / (mw / 2); return Math.min(1, d) * .62 + nz(i / 9, j / 9) * .62 - .2; }), [mk, mx] = can(mw, mh), md = mx.createImageData(mw, mh), [tmp, tx] = can(W * D, H * D); x.imageSmoothingQuality = tx.imageSmoothingQuality = 'high';
    const cover = v => { for (let q = 0; q < thr.length; q++) { const a = (v * 1.1 - thr[q]) * 5; md.data[q * 4 + 3] = a <= 0 ? 0 : a >= 1 ? 255 : a * 255; } mx.putImageData(md, 0, 0); };
    /* 慢慢往下淌的几颗，网慢的时候靠它们动 */
    const run = Array.from({length: wet ? 9 : wx === 'fog' ? 4 : 0}, () => ({x: r() * W, y: r(), v: .05 + r() * .09, z: 1.8 + r() * 1.7, p: r() * 6.3})), air = Array.from({length: wet || wx === 'fog' ? 0 : cold ? 80 : 60}, () => ({x: r(), y: r(), z: .3 + r() * .7, p: r() * 6.3}));
    return {cv, x, tx, tmp, D, W, H, k, face, glass, blur, dim, cover, mk, nz, bead, run, air, cold, wet, dust, night, wx, r, can};
  },
  async build(root, T, c, w) {
    const {seg, mix, E} = FIN, pg = await MORPH.page(root, c), m = await this.make(root, T, c, false, w), {x, tx, tmp, D, W, H, k, r} = m; root.append(pg.el);
    /* 镜头贴多近：手指写的字大约 40 高 */
    const N = pg.cs.length, Z = 40 / pg.px, x0 = pg.cs[0].x, x1 = pg.cs[N - 1].x + pg.cs[N - 1].w, ly = pg.cs[0].y - pg.px * .36, sw = W / Z, sh = H / Z, camX = q => x1 - x0 < sw - 24 ? (x0 + x1) / 2 : clamp(q, x0 - 14 + sw / 2, x1 + 14 - sw / 2), camY = clamp(ly + sh * .06, sh / 2, H - sh / 2);
    const wide = m.glass(1.3, 0, 0, W, H), ch = sh * 1.42, hy = camY - ch / 2, close = m.glass(Math.min(Z * 1.35, 1365 / Math.max(W, ch)), 0, hy, W, ch);
    /* 手写的次序：把字削成中线，每一笔从左上走到头，手指沿着中线抹过去；粗细由手指定，不由字体定 */
    const segs = []; { const q8 = 8, bx = Math.ceil(pg.px * 1.5), n = bx * q8, [a, y] = m.can(n, n), nb = [-n, -n + 1, 1, n + 1, n, n - 1, -1, -n - 1]; y.scale(q8, q8); y.font = `400 ${pg.px * 1.14}px Rub`; pg.cs.forEach((q, ci) => { y.clearRect(0, 0, bx, bx); y.fillText(q.c, pg.px * .2, pg.px * 1.1); const d = y.getImageData(0, 0, n, n).data, on = new Uint8Array(n * n); let live = []; for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) if (d[(j * n + i) * 4 + 3] > 110) { on[j * n + i] = 1; live.push(j * n + i); }
        for (let more = 1, g = 0; more && g < 60; g++) { more = 0; for (const k of [0, 1]) { const cut = live.filter(p => { let c = 0, t = 0; for (let i = 0; i < 8; i++) { const v = on[p + nb[i]]; c += v; if (!v && on[p + nb[(i + 1) % 8]]) t++; } const [N, , E1, , S1, , W1] = nb.map(o => on[p + o]); return c > 1 && c < 7 && t === 1 && (k ? !(N && E1 && W1) && !(N && S1 && W1) : !(N && E1 && S1) && !(E1 && S1 && W1)); }); if (cut.length) { more = 1; cut.forEach(p => { on[p] = 0; }); live = live.filter(p => on[p]); } } }
        const done = new Uint8Array(n * n), parts = []; for (const p0 of live) { if (done[p0]) continue; const grp = [p0]; done[p0] = 1; for (let i = 0; i < grp.length; i++) for (const o of nb) { const e = grp[i] + o; if (on[e] && !done[e]) { done[e] = 1; grp.push(e); } } const st = grp.reduce((a, b) => b % n + (b / n | 0) < a % n + (a / n | 0) ? b : a), out = [], seen = new Set([st]), stack = [[st, st, 0]];
          /* 走到头再回来走岔路，比一圈圈漫开更像写 */
          while (stack.length) { const [e, from, len] = stack.pop(); let f = from, l = len; if (len >= 5 || e === st) { out.push([from, e]); f = e; l = 0; } const nx = nb.map(o => e + o).filter(v => on[v] && !seen.has(v)); if (!nx.length && l) out.push([from, e]); nx.reverse().forEach(v => { seen.add(v); stack.push([v, f, l + 1]); }); } parts.push({out, k: (st / n | 0) * 1.3 + st % n}); }
        parts.sort((a, b) => a.k - b.k); const all = parts.flatMap(p => p.out), X = e => q.x + (e % n) / q8 - pg.px * .2, Y = e => q.y + (e / n | 0) / q8 - pg.px * 1.1; all.forEach(([f, e], i) => segs.push([X(f), Y(f), X(e), Y(e), (ci + i / all.length * .86) / N])); }); }
    /* 写完往下淌的几道 */
    const drip = m.cold || m.dust ? [] : Array.from({length: Math.min(5, Math.ceil(N / 3))}, (_, i) => { const q = pg.cs[Math.min(N - 1, Math.floor((i + .2 + r() * .6) * N / Math.min(5, Math.ceil(N / 3))))]; return {x: q.x + q.w * (.25 + r() * .5), y: q.y - 1, l: 14 + r() * 34, t: (q.x - x0) / Math.max(1, x1 - x0), w: .5 + r() * .5}; });
    const pen = (y, v, gx) => { y.lineCap = y.lineJoin = 'round'; y.lineWidth = pg.px * .088 + gx * 2; y.strokeStyle = y.fillStyle; y.beginPath(); for (const d of segs) { if (d[4] > v) break; y.moveTo(d[0], d[1]); y.lineTo(d[2] + .01, d[3]); } y.stroke(); };
    const txt = w.card.querySelector('.wlt-ct') || h('i'); let dr = 0, l = 0;
    return {frame(u) {
      txt.style.opacity = 1 - seg(u, .04, .14); w.card.style.opacity = u > .02 ? 0 : 1; pg.show(seg(u, .82, .92, E.io)); x.setTransform(D, 0, 0, D, 0, 0); x.globalAlpha = 1; x.clearRect(0, 0, W, H); if (u <= .02) return;
      const mist = seg(u, .02, .3) * 1.25, zoom = seg(u, .14, .4, E.io), wr = seg(u, .5, .8), push = seg(u, .38, .54, E.io) * (1 - seg(u, .78, .97, E.io)), clear = seg(u, .8, .985), pic = 1 - seg(u, .3, .62), tm = dr + u * 2;
      const a = mix(k.x, 0, zoom), b = mix(k.y, 0, zoom), ww = mix(k.w, W, zoom), hh = mix(k.h, H, zoom);
      /* 镜头：跟着手走 */
      const s = mix(1, Z, push), head = x0 + (x1 - x0) * E.io(wr) * .5 + (x1 - x0) * wr * .5, cx = mix(W / 2, camX(head), push), cy = mix(H / 2, camY, push), _ = pg.el.style.transform = push > 0 ? `translate(${(W / 2 - cx * s).toFixed(2)}px,${(H / 2 - cy * s).toFixed(2)}px) scale(${s.toFixed(4)})` : 'none', cam = y => { y.translate(W / 2, H / 2); y.scale(s, s); y.translate(-cx, -cy); };
      x.save(); if (zoom < 1) { rrect(x, a, b, ww, hh, Math.max(.01, k.r * (1 - zoom))); x.clip(); } x.save(); if (push > 0) cam(x);
      if (pic < 1) x.drawImage(pg.bg, 0, 0, W, H); if (pic > 0) { x.globalAlpha = pic; const f = Math.max(ww / k.w, hh / k.h), bl = seg(u, .06, .28); if (bl < 1) x.drawImage(m.face, a + (ww - k.w * f) / 2, b + (hh - k.h * f) / 2, k.w * f, k.h * f); if (bl > 0) { x.globalAlpha = pic * bl; x.drawImage(m.dim, a, b, ww, hh); } x.globalAlpha = 1; } /* 雾天里外一样灰，字后面压暗一点才看得见 */ if (wr > 0 && clear < 1 && m.wx === 'fog') { x.globalAlpha = 1 - clear; x.fillStyle = 'rgba(38,50,60,.62)'; pen(x, wr, 0); x.globalAlpha = 1; } x.restore();
      if (clear < 1) {
        const g = tx; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, tmp.width, tmp.height); g.setTransform(D, 0, 0, D, 0, 0);
        if (push > 0) { cam(g); const hi = seg(push, .76, 1); if (hi < 1) g.drawImage(wide, 0, 0, W, H); if (hi > 0) { g.globalAlpha = hi; g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fillRect(0, hy, W, ch); g.globalCompositeOperation = 'lighter'; g.drawImage(close, 0, hy, W, ch); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; } } else { const f = Math.max(ww / W, hh / H); g.drawImage(wide, a + (ww - W * f) / 2, b + (hh - H * f) / 2, W * f, H * f); }
        if (mist < 1.25) { m.cover(mist); g.globalCompositeOperation = 'destination-in'; g.drawImage(m.mk, a, b, ww, hh); g.globalCompositeOperation = 'source-over'; }
        if (zoom >= 1) for (const q of m.run) { const Y = (q.y + tm * q.v) % 1.15 * H - 20, X = q.x + Math.sin(Y * .03 + q.p) * 3, L = 90 * zoom, t = g.createLinearGradient(0, Y - L, 0, Y), f = seg(u, .38, .4) * (1 - push * .5); t.addColorStop(0, 'rgba(0,0,0,0)'); t.addColorStop(1, `rgba(0,0,0,${.5 * f})`); g.globalCompositeOperation = 'destination-out'; g.strokeStyle = t; g.lineWidth = q.z * .8; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 6; i++) { const yy = Y - L + L * i / 6; g.lineTo(q.x + Math.sin(yy * .03 + q.p) * 3, yy); } g.stroke(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = f; m.bead(g, X, Y, q.z); g.globalAlpha = 1; }
        if (wr > 0) { /* 手指推开的水汽堆在笔画边上，再把笔画擦透 */ g.globalCompositeOperation = 'source-atop'; g.fillStyle = m.dust ? 'rgba(255,246,222,.4)' : m.night ? 'rgba(206,218,238,.34)' : 'rgba(255,255,255,.5)'; pen(g, wr, .3); g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.5)'; pen(g, wr, .1); g.fillStyle = 'rgba(0,0,0,.92)'; pen(g, wr, 0);
          for (const q of drip) { const f = seg(u, .52 + q.t * .28, .74 + q.t * .28, E.out2); if (f <= 0) continue; g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = q.w; g.lineCap = 'round'; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x + Math.sin(q.x) * .8, q.y + q.l * f); g.stroke(); } g.globalCompositeOperation = 'source-over'; for (const q of drip) { const f = seg(u, .52 + q.t * .28, .74 + q.t * .28, E.out2); if (f > 0) m.bead(g, q.x + Math.sin(q.x) * .8, q.y + q.l * f, q.w * 1.25); } }
        /* 雾从那行字往外散 */
        if (clear > 0) { g.setTransform(D, 0, 0, D, 0, 0); const Y = H / 2 + (ly - cy) * s, R = H * 1.15, e = E.io(clear), q = g.createRadialGradient(W / 2, Y, 0, W / 2, Y, R); q.addColorStop(0, `rgba(0,0,0,${Math.min(1, e * 1.45)})`); q.addColorStop(clamp(e, .05, .95), `rgba(0,0,0,${Math.min(1, e * 1.15)})`); q.addColorStop(1, `rgba(0,0,0,${e * e})`); g.globalCompositeOperation = 'destination-out'; g.fillStyle = q; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
        x.drawImage(tmp, 0, 0, W, H); }
      const af = seg(u, .1, .3) * (1 - seg(u, .7, .95)); if (af > 0 && m.air.length) { x.fillStyle = m.cold ? '#fff' : 'rgba(255,240,206,1)'; for (const p of m.air) { const Y = m.cold ? ((p.y + tm * (.05 + p.z * .1)) % 1.05) * H - 10 : p.y * H + Math.sin(tm + p.p) * 14, X = m.cold ? p.x * W + Math.sin(p.p + tm * 1.4) * 14 * p.z : ((p.x + tm * .03 * p.z) % 1.05) * W; x.globalAlpha = af * (.25 + p.z * .5); x.beginPath(); x.arc(X, Y, .6 + p.z * (m.cold ? 2 : .9), 0, 7); x.fill(); } }
      x.restore(); x.globalAlpha = 1; }, wait(n) { if (l) dr += Math.min(50, n - l) / 1000; l = n; }};
  },
  async out(root, T, c, w) {
    const {seg, mix, E} = FIN, b = c.hand.book, bk = BOOK.closed(T).querySelector('canvas'), m = await this.make(root, T, c, true, w), {x, tx, tmp, D, W, H, k} = m, wide = m.glass(1.3, 0, 0, W, H), a0 = MORPH.shut(), bdim = m.blur(bk);
    return {frame(u) {
      const on = u >= .96; w.card.style.opacity = on ? 1 : 0; x.setTransform(D, 0, 0, D, 0, 0); x.globalAlpha = 1; x.clearRect(0, 0, W, H); if (on) return;
      const z = seg(u, a0 - .06, .78, E.io), X = mix(b.x - b.w / 2, k.x, z), Y = mix(b.y - b.h / 2, k.y, z), ww = mix(b.w, k.w, z), hh = mix(b.h, k.h, z), mist = Math.min(seg(u, a0 - .08, .42) * 1.25, (1 - seg(u, .5, .95)) * 1.25), sw = seg(u, .4, .52, E.io), fz = seg(u, .26, .4) * (1 - seg(u, .54, .7)), fit = (im, iw, ih) => { const f = Math.max(ww / iw, hh / ih); x.drawImage(im, X + (ww - iw * f) / 2, Y + (hh - ih * f) / 2, iw * f, ih * f); };
      x.save(); rrect(x, X, Y, ww, hh, mix(10, k.r, z)); x.clip(); if (sw < 1) x.drawImage(bk, X, Y, ww, hh); if (sw > 0) { x.globalAlpha = sw; fit(m.face, k.w, k.h); x.globalAlpha = 1; } if (fz > 0) { x.globalAlpha = fz; x.drawImage(bdim, X, Y, ww, hh); if (sw > 0) { x.globalAlpha = fz * sw; x.drawImage(m.dim, X, Y, ww, hh); } x.globalAlpha = 1; }
      if (mist > 0) { const g = tx; g.setTransform(D, 0, 0, D, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); const f = Math.max(ww / W, hh / H); g.drawImage(wide, X + (ww - W * f) / 2, Y + (hh - H * f) / 2, W * f, H * f); if (mist < 1.25) { m.cover(mist); g.globalCompositeOperation = 'destination-in'; g.drawImage(m.mk, X, Y, ww, hh); g.globalCompositeOperation = 'source-over'; } x.drawImage(tmp, 0, 0, W, H); }
      x.restore(); }};
  }};

/* 「城市」的变法。morph-a
   进：票按地砖的错缝一块块亮灯，裂成砖，从下往上一块块翻下来，落到掷骰那一屏地上真正那块砖的位置；远处的霓虹倒影最后亮。
   出：护照上一格格亮起来，亮满了就是一堆砖，飞起来翻个面，拼回那张票。
   整件事画在一块画布上。镜头、砖的大小、地面的颜色都和掷骰那一屏同一套数（play3d.js 的镜头，stage.js 的城市地面）。 */
MORPH.of.cyber = (() => {
  const {seg, mix, E} = FIN, EYE = 9.6, BW = 4.6, BH = 3.1, fr = v => v - Math.floor(v), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const F = Math.fround, FX = F(123.34), FY = F(456.21), FZ = F(45.32), H2 = (x, y) => { x = F(F(x) * FX); x = F(x - Math.floor(x)); y = F(F(y) * FY); y = F(y - Math.floor(y)); const d = F(F(x * F(x + FZ)) + F(y * F(y + FZ))), q = F(F(x + d) * F(y + d)); return q - Math.floor(q); }, NZ = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return mix(mix(H2(i, j), H2(i + 1, j), a), mix(H2(i, j + 1), H2(i + 1, j + 1), a), b); };
  const NEON = {default: [1, 1], yellow: [.7, .6], red: [.7, .7], blue: [.4, .8], white: [.18, .2]};
  const rgb = s => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = s.trim() || '#888'; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); }, ca = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`, mc = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
  const colors = root => { const s = getComputedStyle(root), g = n => rgb(s.getPropertyValue('--' + n)); return {bg: g('bg'), ink: g('ink'), ac: g('acc'), ac2: g('acc2')}; };
  const camera = c => ({f: 603 * Math.max(.72, c.H / 844), hz: c.H * .2955, cx: c.W / 2});

  /* 地面：逐点照 stage.js 里城市那段算。一张是砖，一张只有霓虹的倒影 */
  function floor(c, K, C, pal) {
    const D = 1.25, w = Math.round(c.W * D), y0 = Math.ceil(K.hz * D), hh = Math.round(c.H * D) - y0, mk = () => { const q = h('canvas', {width: w, height: hh}); q.x = q.getContext('2d'); q.d = q.x.createImageData(w, hh); return q; }, A = mk(), B = mk(), [neon, wet] = NEON[pal] || NEON.default, lit = mc(C.ink, C.ac2, .3), nz = new Float32Array(w * 2); for (let i = 0; i < w; i++) { const sx = (i / D - K.cx) / K.f; nz[i * 2] = sx; }
    const ln = (x, wd, q) => { const f = Math.abs(fr(x - .5) - .5); return (1 - ss(wd, wd + q * 1.3, f)) * clamp(wd * 2.6 / Math.max(q, 1e-4), 0, 1); };
    for (let j = 0; j < hh; j++) { const sy = (j + y0 + .5) / D - K.hz, z = K.f * EYE / sy, pz = -130 - z, r = Math.floor(pz / BH), qy = pz / BH, wx = z / K.f / D / BW, wy = z * z / (K.f * EYE) / D / BH, jy = ln(qy, .016, wy), hy = ln(qy + .03, .010, wy), odd = ((r % 2) + 2) % 2 * .5, fa = ss(16, 60, z), up = ss(0, 26, sy), g2z = (z - 40) / 17;
      for (let i = 0; i < w; i++) { const sx = nz[i * 2], px = sx * z, qx = px / BW + odd, hs = H2(Math.floor(qx), r), jo = Math.max(ln(qx, .011, wx), jy); let R = C.bg[0], G = C.bg[1], L = C.bg[2]; const ov = (k, a) => { a = clamp(a, 0, 1); R += (k[0] - R) * a; G += (k[1] - G) * a; L += (k[2] - L) * a; }; const O = [0, 0, 0];
        ov(O, (.06 + .2 * hs) * .7 * up); ov(C.ink, .018 * hs * up); ov(C.ink, (ln(qx + .018, .008, wx) + hy) * .07 * (1 - jo) * up); ov(O, jo * .55 * up); const a = px / 4.4, b = (z - 17) / 6, g = Math.max(Math.exp(-a * a - b * b), .9 * Math.exp(-px * px / 100 - g2z * g2z)); ov(lit, g * .22 * up);
        const o = (j * w + i) * 4; A.d.data[o] = R; A.d.data[o + 1] = G; A.d.data[o + 2] = L; A.d.data[o + 3] = 255;
        const ds = NZ(px * 1.7, pz * 1.7) * .05 + hs * .02, s1 = Math.pow(NZ((sx + ds) * 15 + 3, 1), 5), s2 = Math.pow(NZ((sx + ds) * 11 + 31, 4), 5), m = neon * 1.7 * (.35 + .65 * NZ(px * .7, pz * .9)) * fa * (1 - jo * .6) * (.25 + .75 * wet) * ss(0, 48, sy), n1 = clamp(s1 * m, 0, 1), n2 = clamp(s2 * m, 0, 1), al = n1 + n2 - n1 * n2; if (al > .004) { const t = n2 / (n1 + n2); B.d.data[o] = mix(C.ac[0], C.ac2[0], t); B.d.data[o + 1] = mix(C.ac[1], C.ac2[1], t); B.d.data[o + 2] = mix(C.ac[2], C.ac2[2], t); B.d.data[o + 3] = al * 255; } } }
    A.x.putImageData(A.d, 0, 0); B.x.putImageData(B.d, 0, 0); return {A, B, y: y0 / D, h: hh / D}; }

  /* 票上的砖：5 块宽，11 排，错半块。每块 {x,y,w,h} 是在票里的位置 */
  const cells = (w, hh) => { const o = [], n = 11, bh = hh / n, bw = w / 5; for (let r = 0; r < n; r++) for (let i = r % 2 ? -.5 : 0; i < 5; i++) { const a = Math.max(0, i) * bw, b = Math.min(5, i + 1) * bw; o.push({x: a, y: r * bh, w: b - a, h: bh, r}); } return o; };
  /* 一块砖：中心 P（右、上、远），半宽 a 半高 b 厚 t，绕横轴转 q、绕竖轴转 v；s 每一面怎么画 */
  function brick(x, K, P, a, b, t, q, v, paint) {
    const cq = Math.cos(q), sq = Math.sin(q), cv = Math.cos(v), sv = Math.sin(v), ax = (X, Y, Z) => { const y = -Y * cq - Z * sq, d = -Y * sq + Z * cq; return [P[0] + X * cv + d * sv, P[1] + y, P[2] - X * sv + d * cv]; }, pj = p => { const k = K.f / Math.max(3, p[2]); return [K.cx + p[0] * k, K.hz - (p[1] - EYE) * k]; };
    const c = [[-a, -b, 0], [a, -b, 0], [a, b, 0], [-a, b, 0], [-a, -b, t], [a, -b, t], [a, b, t], [-a, b, t]].map(p => pj(ax(...p))), F = [['s', 0, 4, 5, 1], ['s', 3, 2, 6, 7], ['s', 0, 3, 7, 4], ['s', 1, 5, 6, 2], ['b', 5, 4, 7, 6], ['f', 0, 1, 2, 3]];
    for (const [k, ...i] of F) { const p = i.map(j => c[j]), ar = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]); if (ar <= .2) continue; x.beginPath(); p.forEach((w, j) => j ? x.lineTo(w[0], w[1]) : x.moveTo(w[0], w[1])); x.closePath(); paint(k, p, i); } }
  const layer = (root, c) => { const D = Math.min(2, 1365 / c.H), cv = h('canvas', {width: Math.round(c.W * D), height: Math.round(c.H * D)}); cv.style.cssText = `position:absolute;left:0;top:0;width:${c.W}px;height:${c.H}px;z-index:6;pointer-events:none`; root.append(cv); const x = cv.getContext('2d'); return {cv, x, D, clear() { x.lineJoin = 'round'; x.globalAlpha = 1; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height); /* 按整张画布擦：宽取过整，按屏宽擦会剩最右一列 */ x.setTransform(D, 0, 0, D, 0, 0); }}; };
  /* 把票面的一块贴到四边形 p 上（砖不大，用仿射就够） */
  const paste = (x, face, D, e, p) => { x.save(); x.clip(); x.transform((p[1][0] - p[0][0]) / e.w, (p[1][1] - p[0][1]) / e.w, (p[3][0] - p[0][0]) / e.h, (p[3][1] - p[0][1]) / e.h, p[0][0], p[0][1]); x.drawImage(face, e.x * D, e.y * D, e.w * D, e.h * D, -.5, -.5, e.w + 1, e.h + 1); x.restore(); };
  /* 四种光：砖面、砖侧、亮着的灯边 */
  const skin = (x, C, e, on, face, D) => (k, p) => { const n = e.n ? C.ac : C.ac2; if (k === 'f') { paste(x, face, D, e, p); if (on > 0) { x.fillStyle = ca(mc(n, [255, 255, 255], .25), on * .3); x.fill(); } } else if (k === 'b') { paste(x, C.slab, 1, C.slab.e, p); x.fillStyle = ca(n, on * .13); x.fill(); } else { x.fillStyle = ca(mc(mc(C.stone, [0, 0, 0], .35), n, .25 + on * .75), 1); x.fill(); } if (k !== 's' && on > .02) { x.lineJoin = 'round'; x.strokeStyle = ca(n, on * .28); x.lineWidth = 4.5; x.stroke(); x.strokeStyle = ca(mc(n, [255, 255, 255], .55), on * .95); x.lineWidth = 1.1; x.stroke(); } };

  /* 砖的石头面：颗粒、几点亮的石英、四边倒角 */
  const slab = (C, rd) => { const q = h('canvas', {width: 138, height: 93}), x = q.getContext('2d'); x.fillStyle = ca(C.stone, 1); x.fillRect(0, 0, 138, 93); for (let i = 0; i < 1500; i++) { x.fillStyle = ca(rd() < .5 ? [0, 0, 0] : C.ink, .03 + rd() * .1); const s = .6 + rd() * rd() * 2.4; x.fillRect(rd() * 138, rd() * 93, s, s); } for (let i = 0; i < 16; i++) { x.fillStyle = ca(C.ink, .2 + rd() * .3); x.fillRect(rd() * 138, rd() * 93, 1, 1); } const g = x.createLinearGradient(0, 0, 138, 93); g.addColorStop(0, ca(C.ink, .12)); g.addColorStop(.55, ca(C.ink, 0)); g.addColorStop(1, 'rgba(0,0,0,.3)'); x.fillStyle = g; x.fillRect(0, 0, 138, 93); x.lineWidth = 3; x.strokeStyle = ca(C.ink, .16); x.beginPath(); x.moveTo(0, 93); x.lineTo(0, 0); x.lineTo(138, 0); x.stroke(); x.strokeStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.moveTo(138, 0); x.lineTo(138, 93); x.lineTo(0, 93); x.stroke(); q.e = {x: 0, y: 0, w: 138, h: 93}; return q; };

  async function build(root, T, c, w) {
    const C = colors(root), K = camera(c), tk = c.hand.ticket, L = layer(root, c), x = L.x, rd = rng(T.seed + 31), face = await MORPH.face(T, tk.w, tk.h, L.D, false, w), G = floor(c, K, C, T.pal), txt = w.card.querySelector('.wlt-ct') || {style: {}}; C.stone = mc(mc(C.bg, [0, 0, 0], .1), C.ink, .13); C.slab = slab(C, rd);
    const B = cells(tk.w, tk.h), zt = BW * K.f / (tk.w / 5), k = zt / K.f;
    /* 地上从近到远的砖，一块对一块地分给票上从下到上的砖 */
    const S = [], dn = K.f * EYE / (c.H - K.hz); for (let r = Math.floor((-130 - 60) / BH); r <= Math.floor((-130 - dn) / BH); r++) { const near = -130 - (r + 1) * BH, far = near + BH, lim = c.W / 2 / K.f * far + .2, o = ((r % 2) + 2) % 2 * .5; for (let i = Math.floor(-lim / BW + o); (i - o) * BW < lim; i++) S.push({x: (i - o + .5) * BW, z: near + BH / 2, r}); }
    S.sort((a, b) => a.z - b.z || Math.abs(a.x) - Math.abs(b.x)); B.sort((a, b) => b.r - a.r || Math.abs(a.x + a.w / 2 - tk.w / 2) - Math.abs(b.x + b.w / 2 - tk.w / 2));
    B.forEach((e, i) => { const s = S[Math.min(i, S.length - 1)]; e.i = i; e.s = s; e.n = rd() < .42; e.P = [(tk.x + e.x + e.w / 2 - K.cx) * k, EYE - (tk.y + e.y + e.h / 2 - K.hz) * k, zt]; e.t0 = .17 + i / B.length * .37 + rd() * .05; e.du = .25 + rd() * .05; e.l0 = .02 + (1 - e.r / 10) * .1 + rd() * .06; e.ph = rd() * 6.3; e.q = Math.PI * 1.5 * (rd() < .5 ? 1 : -1 / 3); e.v = (rd() - .5) * 1.1; }); const rows = [...new Set(S.map(s => s.r))].sort((a, b) => b - a), used = {}; B.forEach(e => { (used[e.s.r] = used[e.s.r] || new Set()).add(e.s.x); });
    const left = S.slice(B.length), yz = z => K.hz + K.f * EYE / z, quad = s => { const a = s.z - BH / 2, b = s.z + BH / 2, q = (X, z) => [K.cx + X * K.f / z, yz(z)]; return [q(s.x - BW / 2, b), q(s.x + BW / 2, b), q(s.x + BW / 2, a), q(s.x - BW / 2, a)]; }, trace = p => { x.beginPath(); p.forEach((w, j) => j ? x.lineTo(...w) : x.moveTo(...w)); x.closePath(); }; B.forEach(e => { e.Q = quad(e.s); }); left.forEach(s => { s.Q = quad(s); s.t0 = .6 + (s.z - 40) / 20 * .14 + rd() * .06; }); const zf = Math.max(...S.map(s => s.z)) + BH / 2, yf = yz(zf);
    let ph = 0, l = 0, amp = 0;
    const pg = MO.page(root, T, c).e;   /* 地铺好，故事页的标题和第一行亮起来，位置和故事页一样 */
    function frame(u) {
      pg.style.opacity = (u < .8 ? 0 : u < .83 ? .5 : u < .85 ? .15 : seg(u, .85, .97, E.out2) * .8 + .2).toFixed(3); if (u >= 1) MO.land();
      const wob = amp * (u <= HOLD + 1e-6 ? 1 : 1 - seg(u, HOLD, HOLD + .12)), nw = ph + u * 5; txt.style.opacity = 1 - seg(u, 0, .1); w.card.style.opacity = u > .1 ? 0 : 1; L.clear(); if (u <= 0) return;
      const bg = seg(u, .12, .5); if (bg > 0) { x.fillStyle = ca(C.bg, bg); x.fillRect(0, 0, c.W + 1, c.H + 1); }
      /* 已经铺好的 */
      const down = B.filter(e => u >= e.t0 + e.du), more = left.filter(s => u > s.t0); if (down.length + more.length) { const full = u >= .9; x.save(); if (!full) { x.beginPath(); [...down.map(e => e.Q), ...more.map(s => s.Q)].forEach(p => { p.forEach((w, j) => j ? x.lineTo(...w) : x.moveTo(...w)); x.closePath(); }); x.clip(); } x.drawImage(G.A, 0, G.y, c.W + 1, G.h); x.restore(); const fz = seg(u, .74, .9); if (!full && fz > 0) { const q = fz * (yf - G.y), kk = G.A.height / G.h; x.drawImage(G.A, 0, (yf - q - G.y) * kk, G.A.width, (q + 1) * kk, 0, yf - q, c.W, q + 1); } }
      const fl = u < .66 ? 0 : u < .7 ? .5 : u < .73 ? .12 : seg(u, .73, .92, E.out2) * .8 + .2; if (fl > 0) { x.save(); if (u < .9) { x.beginPath(); [...down.map(e => e.Q), ...more.map(s => s.Q)].forEach(p => { p.forEach((w, j) => j ? x.lineTo(...w) : x.moveTo(...w)); x.closePath(); }); { const q = seg(u, .74, .9) * (yf - G.y); x.rect(0, yf - q, c.W, q + 1); } x.clip(); } x.globalAlpha = fl; x.drawImage(G.B, 0, G.y, c.W, G.h); x.restore(); }
      /* 刚落下的砖缝里亮一下 */
      for (const e of down) { const g = 1 - seg(u, e.t0 + e.du, e.t0 + e.du + .13); if (g <= 0) continue; const n = e.n ? C.ac : C.ac2; trace(e.Q); x.fillStyle = ca(n, g * .2); x.fill(); x.strokeStyle = ca(n, g * .35); x.lineWidth = 5; x.stroke(); x.strokeStyle = ca(mc(n, [255, 255, 255], .5), g * .9); x.lineWidth = 1.2; x.stroke(); }
      /* 还在票上的：先亮灯，再裂开 */
      const rest = B.filter(e => u < e.t0), fly = B.filter(e => u >= e.t0 && u < e.t0 + e.du), gap = seg(u, .1, .2, E.out2) * 1.3;
      if (rest.length) { x.save(); x.beginPath(); rrect(x, tk.x, tk.y, tk.w, tk.h, tk.r); x.clip(); for (const e of rest) { const X = tk.x + e.x, Y = tk.y + e.y, li = seg(u, e.l0, e.l0 + .03) * (1 - .62 * seg(u, e.l0 + .03, e.l0 + .12)), on = li * (.8 + .2 * Math.sin(nw * 1.7 + e.ph)) + wob * .22 * Math.max(0, Math.sin(ph * 2.2 + e.ph)), n = e.n ? C.ac : C.ac2, g = gap * seg(u, e.l0, e.l0 + .06); if (u > .1) x.drawImage(face, e.x * L.D, e.y * L.D, e.w * L.D, e.h * L.D, X + g, Y + g, e.w - g * 2, e.h - g * 2); if (on > .01) { x.fillStyle = ca(mc(n, [255, 255, 255], .2), on * .42); x.fillRect(X + g, Y + g, e.w - g * 2, e.h - g * 2); x.strokeStyle = ca(mc(n, [255, 255, 255], .5), on * .95); x.lineWidth = 1.1; x.strokeRect(X + g + .5, Y + g + .5, e.w - g * 2 - 1, e.h - g * 2 - 1); } } x.restore(); }
      /* 正在飞的：远的先画 */
      fly.map(e => { const t = seg(u, e.t0, e.t0 + e.du), m = t * t * (1.7 - .7 * t), y = E.in2(t), hop = Math.sin(Math.PI * t), z = mix(e.P[2], e.s.z, m); return {e, t, z, P: [mix(e.P[0], e.s.x, m), mix(e.P[1], 0, y) + hop * 5.5 + wob * Math.sin(ph * 1.7 + e.ph) * .5 * hop, z], q: e.q * E.io(clamp(t * 1.06, 0, 1)) + wob * Math.sin(ph * 1.3 + e.ph) * .16 * hop, v: e.v * hop, m}; }).sort((a, b) => b.z - a.z).forEach(o => { const e = o.e; brick(x, K, o.P, mix(e.w * k / 2, BW / 2, o.m), mix(e.h * k / 2, BH / 2, o.m), .55 * seg(o.t, 0, .15) * (1 - seg(o.t, .85, 1)) + .01, o.q, o.v, skin(x, C, e, .35 + .65 * Math.sin(Math.PI * Math.min(1, o.t * 1.1)), face, L.D)); });
      const dim = seg(u, .84, 1) * .72; if (dim > 0) { x.fillStyle = ca(C.bg, dim); x.fillRect(0, 0, c.W + 1, c.H + 1); }   /* 故事页是暗底：地暗下去，字才读得清 */
    }
    return {frame, wait(n) { if (l) { const d = Math.min(50, n - l) / 1000; ph += d; amp = Math.min(1, amp + d * 1.6); } l = n; }};
  }
  const HOLD = .4;

  async function out(root, T, c, w) {
    const C = colors(root), tk = c.hand.ticket, bk = c.hand.book, L = layer(root, c), x = L.x, rd = rng(T.seed + 53), face = await MORPH.face(T, tk.w, tk.h, L.D, true, w), txt = w.card.querySelector('.wlt-ct') || {style: {}}, K = {f: 900, hz: c.H / 2, cx: c.W / 2}, zt = 60, k = zt / K.f; C.stone = mc(mc(C.bg, [0, 0, 0], .1), C.ink, .13); C.slab = slab(C, rd);
    let bx = null; if (typeof BOOK === 'object' && BOOK.closed) { bx = h('div', {}, await BOOK.closed(T)); bx.style.cssText = `position:absolute;left:${bk.x - bk.w / 2}px;top:${bk.y - bk.h / 2}px;width:${bk.w}px;height:${bk.h}px`; root.insertBefore(bx, L.cv); }
    const B = cells(tk.w, tk.h), n = B.length, cols = 10, rws = Math.ceil(n / cols), at = (X, Y) => [(X - K.cx) * k, EYE - (Y - K.hz) * k, zt]; const id = B.map((_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(rd() * (i + 1)), t = id[i]; id[i] = id[j]; id[j] = t; }
    /* 护照上的格子：同一排的砖留在同一侧，飞起来不乱 */
    B.forEach((e, i) => { const r = Math.floor(i / cols), m = r === rws - 1 ? n - cols * (rws - 1) : cols, a = i % cols; e.g = {w: bk.w / m, h: bk.h / rws}; e.b = [bk.x - bk.w / 2 + (a + .5) * e.g.w, bk.y - bk.h / 2 + (r + .5) * e.g.h]; e.A = at(...e.b); e.Z = at(tk.x + e.x + e.w / 2, tk.y + e.y + e.h / 2); e.n = rd() < .42; e.l0 = (a / cols + r / rws) * .03 + rd() * .02; e.t0 = .11 + (rws - r) / rws * .03 + rd() * .13; e.du = .42 + rd() * .08; e.v = (rd() - .5) * 1.4; });
    return {frame(u) { u = MO.from(u); if (bx) bx.style.opacity = u < 0 ? 0 : 1; L.cv.style.opacity = u < 0 ? 0 : 1; u = Math.max(0, u); L.clear(); const on = seg(u, .88, .97), all = u >= .11; if (bx) bx.style.visibility = all ? 'hidden' : 'inherit'; else if (!all) { x.fillStyle = ca(C.stone, 1); x.beginPath(); rrect(x, bk.x - bk.w / 2, bk.y - bk.h / 2, bk.w, bk.h, 10); x.fill(); } w.card.style.opacity = u >= .97 ? 1 : 0; txt.style.opacity = on; if (u >= .97) return; const cp = c => { if (c) { x.save(); x.beginPath(); rrect(x, tk.x, tk.y, tk.w, tk.h, tk.r * seg(u, .82, .92)); x.clip(); } }, end = u > .82; cp(end);
      B.map(e => { const t = seg(u, e.t0, e.t0 + e.du), m = E.io(t); return {e, t, m, z: mix(e.A[2], e.Z[2], m) - Math.sin(Math.PI * t) * 20}; }).sort((a, b) => b.z - a.z).forEach(({e, t, m, z}) => { const li = seg(u, e.l0, e.l0 + .025); if (li <= 0) return; x.globalAlpha = li; const hop = Math.sin(Math.PI * t), glow = Math.max(li * (1 - .55 * seg(u, e.l0 + .025, .16)) * (1 - seg(t, .7, 1)), hop * .9, 0), g = mix(1.2, 0, seg(t, .8, 1)); brick(x, K, [mix(e.A[0], e.Z[0], m), mix(e.A[1], e.Z[1], m) + hop * 3, z], (mix(e.g.w, e.w, m) / 2 - g / 2 + .15) * k, (mix(e.g.h, e.h, m) / 2 - g / 2 + .15) * k, .02 + hop * .5, Math.PI * (1 - m), e.v * hop, skin(x, C, e, glow * (1 - seg(u, .74, .86)), face, L.D)); x.globalAlpha = 1; }); if (end) x.restore(); }}; }
  return {ms: 2300, hold: HOLD, build, out};
})();

/* 抽卡（翻卡）的卡面。【卡片手感】版式照小程序 playkit-random：三张盖着的牌摊开，点哪张翻哪张，点中的居中放大。
   卡面不用通用渐变：底是这个主题自己的图（虚化、压暗），光泽是同一张图的亮处，按主题的纹路印出来。没有图就用配色配一张。
   DRAW.bake(图|null, 主题, 配色, 宽, 高, 造画布) → {base, soft, gloss:[3], ratio}：只用二维画布和像素，小程序能照搬。光走动只改三张光泽的透明度
   DRAW.show({pics, open})：整屏看 */
const DRAW = (() => {
  const mk = (w, hh) => h('canvas', {width: Math.round(w), height: Math.round(hh)}), rgb = v => { const m = v.replace('#', ''), q = m.length === 3 ? [...m].map(c => c + c).join('') : m; return [0, 2, 4].map(i => parseInt(q.slice(i, i + 2), 16)); };
  const lin = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }, lum = (r, g, b) => .2126 * lin(r) + .7152 * lin(g) + .0722 * lin(b), st = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const TEXT = [255, 250, 240], TL = lum(...TEXT);
  /* 主题怎么处理这张图：留多少原色、往哪染、纹路 */
  const LOOK = {stardust: {sat: 1.15, tint: .16, gain: .82}, paper: {sat: 1.05, tint: .3, gain: .9}, survival: {sat: .8, tint: .26, gain: .78}, cyber: {sat: 1.3, tint: .18, gain: .8}};
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
  /* 纹路：x、y 是 CSS 像素，g 是这里的亮度 0～1，返回 0～1。都不低于 3px 一条，缩小不糊成一片 */
  const PAT = {
    stardust(x, y, g) { const f = y * .92 + 17 * Math.sin(x * .021 + 1.7 * Math.sin(y * .013)) + 9 * Math.sin(x * .043 + y * .02), l = Math.pow(.5 + .5 * Math.cos(f * 6.283 / 4.6), 2.2); return l * .85; },
    paper(x, y, g) { const f = y + 9 * Math.sin(x * .034) + 5 * Math.sin(x * .011 + y * .02), k = x * .72 + y * .72 + 7 * Math.sin(y * .03), w = 1.6 - g * 1.1, a = Math.pow(.5 + .5 * Math.cos(f * 6.283 / 4), w * 2), b = Math.pow(.5 + .5 * Math.cos(k * 6.283 / 4.4), w * 2.6); return Math.min(1, a * .7 + b * .45 * g) * (.72 + .28 * hash(x * 2 | 0, y * 2 | 0)); },
    survival(x, y, g) { const u = x * .94 + y * .34, v = y * .94 - x * .34; return clamp(st(.5, .92, noise(u * .035 + 9, v * .55)) * .85 + st(.78, .98, noise(u * .012 + 40, v * 1.4)) * .7 + (noise(x * .09, y * .09) - .5) * .25, 0, 1); },
    cyber(x, y, g) { const s = 6.5, cx = Math.floor(x / s), cy = Math.floor(y / s), px = x / s - cx - .5, py = y / s - cy - .5, on = hash(cx, cy) < .3 + g * .75 ? 1 : .16, r = .4; return (1 - st(r - .1, r + .06, Math.max(Math.abs(px), Math.abs(py)))) * on * (.65 + .35 * hash(cy, cx)); }};
  /* 没有图：用配色配一张。两团光一明一暗，位置按主题不同 */
  function fake(C, look, w, hh, make) { const c = make(w, hh), x = c.getContext('2d'), P = {stardust: [[.72, .2, .62], [.18, .62, .5]], paper: [[.28, .2, .7], [.85, .7, .55]], survival: [[.5, .06, .8], [.1, .82, .5]], cyber: [[.86, .34, .5], [.16, .16, .45]]}[look]; x.fillStyle = `rgb(${C.bg.map(v => v * .5 | 0)})`; x.fillRect(0, 0, w, hh); P.forEach(([px, py, r], i) => { const q = [C.acc, C.acc2][i], g = x.createRadialGradient(px * w, py * hh, 0, px * w, py * hh, r * hh); g.addColorStop(0, `rgba(${q},.95)`); g.addColorStop(.45, `rgba(${q},.4)`); g.addColorStop(1, `rgba(${q},0)`); x.fillStyle = g; x.fillRect(0, 0, w, hh); }); return c; }
  const px = c => c.getContext('2d').getImageData(0, 0, c.width, c.height);
  function shrink(src, w, hh, make) { const c = make(w, hh), x = c.getContext('2d'), sw = src.width, sh = src.height, a = Math.max(w / sw, hh / sh); x.imageSmoothingQuality = 'high'; x.drawImage(src, (w - sw * a) / 2, (hh - sh * a) / 2, sw * a, sh * a); return c; }
  /* 反复缩小再放大：不用滤镜的虚化 */
  function blur(c, k, make) { const a = make(Math.max(3, c.width / k), Math.max(4, c.height / k)), x = a.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, a.width, a.height); const m = make(a.width * 3, a.height * 3), y = m.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(a, 0, 0, m.width, m.height); const b = make(c.width, c.height), z = b.getContext('2d'); z.imageSmoothingQuality = 'high'; z.drawImage(m, 0, 0, b.width, b.height); return b; }
  /* 光走到 p（一圈为 1）时，第 m 张光泽多亮 */
  const shine = (p, m) => .24 + .76 * Math.pow(Math.max(0, Math.cos((p - m / 3) * 6.283)), 1.4);
  function bake(img, look, C, w, hh, make = mk) {
    const L = LOOK[look], sw = 120, sh = Math.round(sw * hh / w), src = shrink(img || fake(C, look, sw, sh, make), sw, sh, make), mid = blur(src, img ? 3.2 : 2, make), far = blur(blur(src, 9, make), 5, make), A = px(mid), B = px(far), n = sw * sh, o = A.data, f = B.data, mx = C.acc2.map((v, i) => v * .55 + C.acc[i] * .45), tk = 205 / Math.max(60, ...mx), tint = mx.map(v => v * tk);
    /* 亮度拉开：图平也有明暗，图再亮也从同一档压下来 */
    const ls = new Float32Array(n), sorted = []; for (let i = 0; i < n; i++) { ls[i] = (f[i * 4] * .3 + f[i * 4 + 1] * .59 + f[i * 4 + 2] * .11) / 255; if (i % 7 === 0) sorted.push(ls[i]); } sorted.sort((a, b) => a - b); const lo = sorted[sorted.length * .08 | 0], hi = Math.max(lo + .06, sorted[sorted.length * .95 | 0]), glow = i => st(.25, 1, (ls[i] - lo) / (hi - lo));
    const tone = (d, i, k) => { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], l = r * .3 + g * .59 + b * .11, v = [r, g, b].map((q, j) => clamp((l + (q - l) * L.sat) * (1 - L.tint) + l * tint[j] / 190 * L.tint, 0, 255) * k); return v; };
    const avg = (() => { let s = 0; for (let i = 0; i < n; i++) s += (o[i * 4] * .3 + o[i * 4 + 1] * .59 + o[i * 4 + 2] * .11) / 255; return s / n; })();
    let k = L.gain * Math.min(1, .3 / Math.max(.06, avg)) , a0 = .62, ratio = 0;
    const boost = avg < .16 ? 1 + (.16 - avg) * 3.4 : 1, col = i => { const c = [f[i * 4], f[i * 4 + 1], f[i * 4 + 2]], m = Math.max(40, ...c), s = (m - Math.min(...c)) / m, t = .25 + (1 - Math.min(1, s * 2.2)) * .5; return c.map((v, j) => Math.min(255, (v / m * 255) * (1 - t) + tint[j] * 1.12 * t + 18)); };
    const inText = i => { const u = i % sw / sw - .5, v = (i / sw | 0) / sh - .5; return Math.abs(u) < .4 && Math.abs(v) < .3; };
    /* 压到读得清：字压着的那一块，按最亮的那 2% 加上光泽最亮的时候算，对比度到 5 为止 */
    for (let t = 0; t < 40; t++) { const bad = []; for (let i = 0; i < n; i += 3) if (inText(i)) { const a = tone(f, i, k * .86 * boost), g = col(i), q = a0 * .5 * glow(i); bad.push(lum(...a.map((v, j) => v * (1 - q) + g[j] * q))); } bad.sort((a, b) => a - b); ratio = (TL + .05) / (bad[bad.length * .98 | 0] + .05); if (ratio >= 5 && (ratio < 5.9 || t > 14 || k > 1.5)) break; if (ratio < 5) { k *= .94; a0 *= .96; } else k *= 1.09; }
    const face = (d, q, k) => { const c = make(sw, sh), x = c.getContext('2d'), im = x.createImageData(sw, sh); for (let i = 0; i < n; i++) { const u = i % sw / sw - .5, v = (i / sw | 0) / sh - .5, e = 1 - .34 * st(.35, .8, Math.hypot(u * 1.1, v)), z = tone(d, i, k * q * boost * e); for (let j = 0; j < 3; j++) im.data[i * 4 + j] = z[j] + C.bg[j] * .05; im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); return c; };
    
    /* 光泽三张（图越亮，字那一块的线纹越淡，最多淡一半）：同一套纹路，光照的位置错开三分之一，轮流亮就是光在走 */
    const D = 2, Z = Math.max(1, w / 200), calm = .5 * st(.34, .5, avg), W = Math.round(w * D), H = Math.round(hh * D), G = [0, 1, 2].map(() => make(W, H)), X = G.map(c => c.getContext('2d')), I = X.map(x => x.createImageData(W, H)), P = PAT[look];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x / W, v = y / H, i = Math.min(sh - 1, v * sh | 0) * sw + Math.min(sw - 1, u * sw | 0), g = glow(i), t = 1 - .5 * st(.3, .0, Math.max(0, Math.abs(v - .5) - .06)) * st(.5, .3, Math.abs(u - .5)); if (g < .02) continue; const p = P(x / D / Z, y / D / Z, g) * g * t * (1 - calm * st(.38, .25, Math.abs(v - .5)) * st(.5, .4, Math.abs(u - .5))) * a0 * 1.25; if (p < .012) continue; const c = col(i), q = (y * W + x) * 4, s = u * .8 + v * .45; for (let m = 0; m < 3; m++) { const e = Math.max(0, Math.cos((s - m / 3) * 6.283)); const a = Math.min(.95, p * (.12 + .88 * e)); I[m].data[q] = c[0]; I[m].data[q + 1] = c[1]; I[m].data[q + 2] = c[2]; I[m].data[q + 3] = a * 255; } }
    X.forEach((x, m) => x.putImageData(I[m], 0, 0));
    /* 最后在合成好的像素上量：光走六个位置，字压着的那一块取最亮的 2%，不到 4.8 就把底再压一档。背面只看「城印」，正面看整段字 */
    const tw = Math.round(w), th = Math.round(hh), t = make(tw, th), tx = t.getContext('2d', {willReadFrequently: true}), real = (c, u, v, a, b) => { let w = 0; for (let q = 0; q < 6; q++) { tx.globalAlpha = 1; tx.drawImage(c, 0, 0, tw, th); for (let m = 0; m < 3; m++) { tx.globalAlpha = shine(q / 6, m); tx.drawImage(G[m], 0, 0, tw, th); } const p = tx.getImageData(Math.round(u * tw), Math.round(v * th), Math.round(a * tw), Math.round(b * th)).data, z = []; for (let i = 0; i < p.length; i += 20) z.push(lum(p[i], p[i + 1], p[i + 2])); z.sort((a, b) => a - b); w = Math.max(w, z[z.length * .98 | 0]); } return (TL + .05) / (w + .05); };
    const fit = (d, q, box) => { let c, x, y = k * (1 + calm * .6); for (let i = 0; i < 16; i++) { c = face(d, q, y); x = real(c, ...box); if (x >= 4.8) break; y *= .92; } return [c, x]; };
    const bk = fit(o, 1, [.18, .42, .64, .16]), fr = fit(f, .86, [.1, .25, .8, .5]); return {base: bk[0], soft: fr[0], gloss: G, ratio: Math.min(bk[1], fr[1]), avg};
  }
  const colors = () => { const cs = getComputedStyle(ph()), g = (n, d) => { const e = h('i'); e.style.color = cs.getPropertyValue(n) || d; ph().append(e); const m = (getComputedStyle(e).color.match(/[\d.]+/g) || []).slice(0, 3).map(Number); e.remove(); return m.length === 3 ? m : rgb(d); }; return {bg: g('--bg', '#101010'), acc: g('--acc', '#ffcf7a'), acc2: g('--acc2', '#9fb4ff')}; };
  /* 一张牌：两面。tilt(rx, ry)：侧转，光跟着走 */
  function card(b, t, w, hh) {
    const el = h('div', {class: 'dr-c'}), copy = c => { const n = mk(c.width, c.height); n.getContext('2d').drawImage(c, 0, 0); return n; }, side = (n, base) => { const f = h('div', {class: 'dr-f ' + n}), g = b.gloss.map(copy); f.append(copy(base), ...g, h('i', {class: 'dr-e dr-e1'}), h('i', {class: 'dr-e dr-e2'}), h('i', {class: 'dr-e dr-e3'})); f._g = g; return f; }, back = side('dr-back', b.base), front = side('dr-front', b.soft);
    back.append(h('b', {class: 'dr-seal', text: '城印'})); front.append(h('div', {class: 'dr-t'}, h('span', {text: '任务'}), h('p', {}, ...t.split(/(?<=[，。：？！；])/).map(q => h('span', {class: q.length < 9 ? 'dr-w' : '', text: q}))))); el.append(back, front); el.style.cssText = `width:${w}px;height:${hh}px;--u:${(w / 273).toFixed(4)}`;
    const light = (rx, ry) => { const p = .16 + ry / 26 + rx / 40; [back, front].forEach((f, s) => { f._g.forEach((c, m) => { c.style.opacity = shine(p * (s ? -1 : 1), m).toFixed(3); }); const e = f.querySelectorAll('.dr-e'), y = s ? -ry : ry; e[0].style.opacity = clamp(.3 + y / 11, .12, 1).toFixed(3); e[1].style.opacity = clamp(.3 - y / 11, .12, 1).toFixed(3); e[2].style.opacity = clamp(.42 + rx / 10, .12, 1).toFixed(3); }); };
    light(0, 0); return {el, light, ratio: b.ratio};
  }
  const TASK = ['找一扇还亮着灯的窗，替它想一个还没睡的理由。', '问身边的人：上次弄丢的东西，后来找到了吗。', '把手机放进口袋，安静地听满十秒。'], load = s => new Promise(r => { if (!s) return r(null); const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = s; });
  async function show(o = {}) {
    clearLayers(); setLook(S.fam, S.pal); const s = screen('dr-scr'), W = ph().offsetWidth, go0 = FIN.hand().start, up = 164, wf = 160 * Math.min(1, W / 390), hh = Math.min(W * .7 * 228 / 160, go0.y - up - 44), w = hh * 160 / 228, k0 = wf / w, mid = (up + go0.y) / 2, dy = -Math.min(48, mid * .1), gap = 70 * wf / 160, C = colors(), look = S.fam, pics = await Promise.all((o.pics || [S.g.cover, 'assets/sample/radio.jpg', 'assets/sample/postcard.jpg']).map(load)), rm = DICE.still();
    const D = pics.map((p, i) => ({...card(bake(p, look, C, w, hh), TASK[i], w, hh), i, x: (i - 1) * gap, rz: (i - 1) * 7, f: 0, s: k0, o: 1, y: dy, rx: 0, ry: 0, v: {}})), head = h('div', {class: 'dr-h'}, h('b', {text: '翻一张，完成卡上的任务'})), tip = h('div', {class: 'dr-tip', text: '点一张翻开'}), go = h('button', {class: 'dr-go', type: 'button', text: '继续'}), box = h('div', {class: 'dr-box'}); box.style.cssText = `top:${mid - hh / 2}px;height:${hh}px`; tip.style.top = mid + dy + wf * 228 / 320 + 34 + 'px'; Object.assign(go.style, {left: go0.x + 'px', top: go0.y + 'px'});
    D.forEach(d => { d.el.style.left = (W - w) / 2 + 'px'; d.el.style.zIndex = d.i + 1; box.append(d.el); }); s.append(head, box, tip, go); let pick = o.open == null ? -1 : o.open, last = 0, raf = 0, held = null;
    const goal = d => pick < 0 ? {x: (d.i - 1) * gap, rz: (d.i - 1) * 7, f: 0, s: k0, o: 1, y: dy} : d.i === pick ? {x: 0, rz: 0, f: 180, s: 1, o: 1, y: 0} : {x: (d.i - 1) * gap, rz: (d.i - 1) * 7, f: 0, s: k0 * .9, o: 0, y: dy + 30}, SP = {f: [90, .62], rx: [190, .42], ry: [190, .42], s: [150, .72], x: [150, .7], rz: [150, .6], o: [220, 1], y: [150, .9]};
    const put = d => { d.el.style.transform = `translate3d(${d.x.toFixed(2)}px,${d.y.toFixed(2)}px,0) rotate(${d.rz.toFixed(2)}deg) rotateX(${(rm ? 0 : -d.rx).toFixed(2)}deg) rotateY(${((rm ? 0 : d.ry) + d.f).toFixed(2)}deg) scale(${d.s.toFixed(4)})`; d.el.style.opacity = clamp(d.o, 0, 1).toFixed(3); d.light(d.rx, d.ry + 9 * Math.sin(d.f * Math.PI / 180)); };
    const step = dt => { let busy = false; D.forEach(d => { const g = goal(d), h1 = held && held.d === d; g.rx = h1 ? 9 * held.v : 0; g.ry = h1 ? 11 * held.u : pick === d.i ? -7 : 0; if (h1) g.s *= .97; if (d.i === pick && d.f > 90) d.el.style.zIndex = 9; for (const k in SP) { const [K, z] = SP[k], n = 4; if (rm && k !== 'rx' && k !== 'ry') { d[k] = g[k]; continue; } let v = d.v[k] || 0; for (let i = 0; i < n; i++) { v += (-K * (d[k] - g[k]) - 2 * Math.sqrt(K) * z * v) * dt / n; d[k] += v * dt / n; } if (Math.abs(d[k] - g[k]) < .002 && Math.abs(v) < .01) { d[k] = g[k]; v = 0; } else busy = true; d.v[k] = v; } put(d); }); go.classList.toggle('on', pick >= 0 && D[pick].f > 176); tip.classList.toggle('off', pick >= 0); return busy; };
    const kick = () => { if (raf) return; last = performance.now(); raf = requestAnimationFrame(function f(n) { const b = step(Math.min(.04, (n - last) / 1000)); last = n; raf = b && s.isConnected ? requestAnimationFrame(f) : 0; }); };
    if (pick >= 0) for (let i = 0; i < 200; i++) step(.016); D.forEach(put); step(0);
    const at = (d, e) => { const b = d.el.getBoundingClientRect(); return {d, u: clamp((e.clientX - b.left) / b.width * 2 - 1, -1, 1), v: clamp((e.clientY - b.top) / b.height * 2 - 1, -1, 1)}; };
    D.forEach(d => { d.el.addEventListener('pointerdown', e => { if (pick >= 0 && pick !== d.i) return; try { d.el.setPointerCapture(e.pointerId); } catch (_) {} held = at(d, e); kick(); }); d.el.addEventListener('pointermove', e => { if (held && held.d === d) { held = at(d, e); kick(); } }); d.el.addEventListener('pointerup', () => { if (!held) return; held = null; if (pick < 0) { pick = d.i; vibrate(10); } kick(); }); d.el.addEventListener('pointercancel', () => { held = null; kick(); }); });
    go.onclick = () => { if (o.done) return o.done(); pick = -1; D.forEach(d => { d.el.style.zIndex = d.i + 1; }); kick(); }; return {el: s, cards: D, step, pick(i) { pick = i; kick(); }, press(i, u, v) { held = i == null ? null : {d: D[i], u, v}; kick(); }};
  }
  return {bake, card, colors, show};
})();

/* 把上面几屏接进这一局。【finale 组长】圣诞颂歌不走这里 */
{ const _fin = finale; finale = function () { if (!S || S.g.xmas || FIN.off) return _fin.apply(this, arguments); return FIN.out(); };
  const _br = showBrief; showBrief = function () { if (!S || S.g.xmas || FIN.off) return _br.apply(this, arguments); WALLET.show({trip: FIN.trip()}); };
  const _ps = playStop; playStop = function (s, cb) { return _ps(s, function () { const d = new Date(); s.at = s.at || String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); return cb && cb.apply(this, arguments); }); }; }

/* sample-pics 每一站用自己的样例图；取图的顺序在 stamp.js */
{ const D = 'assets/sample/', g = GAMES.find(x => x.name === '最后一件失物');
  if (g) { Object.values(g.nodes).forEach(n => { n.imgUrl = `${D}s${n.num}.jpg`; }); g.cover = g.card = D + 'shelf.jpg'; ['shelf', 'note', 'reel'].forEach((k, i) => { if (g.chapters[i]) g.chapters[i].img = `${D}${k}.jpg`; }); }
  const _sp = stampPic; stampPic = function (st) { return !S || S.g.xmas ? _sp(st) : STPIC.of(st) || STPIC.word(st, S.fam); }; }
/* 状态栏和胶囊跟着 light-sb 走，不让自动补对比度插手：它看不见画布底色，会把浅底上的字也改成白 */
{ const free = () => ['.sb', '.cap'].forEach(q => { const e = ph() && ph().querySelector(':scope > ' + q); if (!e || 'noink' in e.dataset) return; e.dataset.noink = ''; e.querySelectorAll('[data-ink]').forEach(x => { x.style.removeProperty('color'); delete x.dataset.ink; }); });
  const _sl = setLook; setLook = function () { const r = _sl.apply(this, arguments); free(); return r; }; }

/* 一张桌面、一盏灯：护照、纪念卡、徽章、盘点都用它。签名别改；桌面怎么画归 pass。
   DESK.L 光从左上来 [x, y, z]，单位长度；DESK.shadow(z) 离桌面 z 像素 → {x, y, b, o} 影子偏多少、多散、多深；DESK.paint(T, w, h, dpr) → 桌面底图（Promise<canvas>） */
const DESK = {L: [-.46, -.62, .636],
  shadow(z) { const k = z / DESK.L[2]; return {x: -DESK.L[0] * k, y: -DESK.L[1] * k, b: 1.5 + z * .85, o: .52 / (1 + z / 46)}; },
  /* 先占位：从封面取一块深而浓的色 */
  async paint(T, w, h, dpr) { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); const im = new Image(); im.src = T.cover; let q = [40, 34, 52]; try { await im.decode(); const s = document.createElement('canvas'), y = s.getContext('2d'); s.width = s.height = 24; y.drawImage(im, 0, 0, 24, 24); const d = y.getImageData(0, 0, 24, 24).data; let b = -1; for (let i = 0; i < d.length; i += 4) { const m = Math.max(d[i], d[i + 1], d[i + 2]), v = (m - Math.min(d[i], d[i + 1], d[i + 2])) * (m > 40 ? 1 : .3); if (v > b) { b = v; q = [d[i], d[i + 1], d[i + 2]]; } } } catch (_) {}
    const k = 78 / Math.max(60, ...q); x.fillStyle = `rgb(${q.map(v => Math.round(v * k)).join(',')})`; x.fillRect(0, 0, c.width, c.height); return c; }};

/* 入梦：同一张票，五种进法。一版一个文件 dream-a.js … dream-e.js，登记到 DREAM.of。接口见 DREAM.md。【finale 组长】 */
const DREAM = {name: {in: '卷进去', fly: '飞进去', c: '走进画'}, of: {}, pick: null,
  /* 飞进去：四套主题四种飞法，一套一个文件 fly-<主题>.js，登记到 DREAM.of['fly-<主题>']，规矩见 FLY.md */
  get: look => DREAM.of[DREAM.pick === 'fly' || DREAM.pick === 'in' ? DREAM.pick + '-' + look : DREAM.pick] || null,
  /* 手指和倾斜：一直更新，画的时候读。x、y 是屏幕里的位置，vx、vy 每秒多少像素，hold 按了多少毫秒 */
  hands(el) {
    const t = {x: ph().offsetWidth / 2, y: ph().offsetHeight / 2, down: false, vx: 0, vy: 0, hold: 0, moved: 0, tx: 0, ty: 0}; let at = 0, lx = 0, ly = 0, lt = 0, sx = 0, sy = 0;
    const p = e => { const b = el.getBoundingClientRect(), k = el.offsetWidth / b.width; return [(e.clientX - b.left) * k, (e.clientY - b.top) * k]; };
    const mv = e => { const [x, y] = p(e), n = FIN.clk == null ? performance.now() : FIN.clk, d = Math.max(8, n - lt); t.vx = (x - lx) / d * 1000; t.vy = (y - ly) / d * 1000; [lx, ly, lt] = [x, y, n]; t.x = x; t.y = y; if (t.down) t.moved = Math.max(t.moved, Math.hypot(x - sx, y - sy)); else { t.tx = (x / el.offsetWidth - .5) * 2; t.ty = (y / el.offsetHeight - .5) * 2; } };
    el.addEventListener('pointerdown', e => { mv(e); t.down = true; t.moved = 0; [sx, sy] = [t.x, t.y]; at = FIN.clk == null ? performance.now() : FIN.clk; try { el.setPointerCapture(e.pointerId); } catch (_) {} }); el.addEventListener('pointermove', mv);
    const up = () => { if (!t.down) return; t.down = false; if ((FIN.clk == null ? performance.now() : FIN.clk) - at < 220 && t.moved < 8) t.tap && t.tap(); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { t.down = false; });
    const tl = e => { if (e.gamma == null) return; t.tx = clamp(e.gamma / 30, -1, 1); t.ty = clamp((e.beta - 45) / 30, -1, 1); }; addEventListener('deviceorientation', tl);
    t.tick = n => { t.hold = t.down ? n - at : 0; if (n - lt > 80) { t.vx *= .8; t.vy *= .8; } }; t.off = () => removeEventListener('deviceorientation', tl); return t;
  }};
addEventListener('keydown', e => { if (e.key === 'Escape' && FIN.run && FIN.run.back && FIN.run.back()) e.preventDefault(); });
/* 截图用：时间由脚本拨。start 停在第 0 毫秒；to(ms) 一帧一帧走到那一刻（底下那一屏是真的，要给它真时间）；t = [毫秒, x, y, 按着没有] 的列表，代替手指 */
/* 换封面试：真产品里封面是创作者随便传的一张图，每一版都要对这四张成立 */
DREAM.cov = {'': 'assets/dream/cover.jpg', portrait: 'assets/dream/any/portrait.jpg', poster: 'assets/dream/any/poster.jpg', shop: 'assets/dream/any/shop.jpg'};
DREAM.film = {async start(k, look, pal, hands) { const go = document.querySelectorAll('.twp button'); FIN.clk = null; RP.set(0, look || 'stardust', pal || ''); RP.go('dream-' + k, ''); for (let i = 0; i < 100 && !document.querySelector('.wlt-go'); i++) await sleep(50); await sleep(1800); this.h = (hands || []).slice(); this.t = 0; FIN.clk = 1000; FIN._f = null; document.querySelector('.wlt-go').click(); for (let i = 0; i < 200 && !FIN._f; i++) await sleep(20); return !!FIN._f; },
  async to(ms) { while (this.t < ms && FIN._f) { this.t += 1000 / 60; FIN.clk = 1000 + this.t; while (this.h.length && this.h[0][0] <= this.t) { const [, x, y, d] = this.h.shift(), l = document.querySelector('.fin-l'); if (l) { const b = l.getBoundingClientRect(), k = b.width / l.offsetWidth, ev = n => l.dispatchEvent(new PointerEvent(n, {bubbles: true, pointerId: 1, clientX: b.left + x * k, clientY: b.top + y * k})); if (d && !this.d) ev('pointerdown'); else if (!d && this.d) ev('pointerup'); ev('pointermove'); this.d = d; } } const f = FIN._f; FIN._f = null; f(); await sleep(document.querySelector('.wlt') ? 0 : 12); } return !!document.querySelector('.fin-l'); },
  end() { FIN.clk = null; const f = FIN._f; FIN._f = null; f && f(); }};

/* 入梦 a：还没做 */

/* 入梦 b：还没做 */

/* 入梦 c：还没做 */

/* 入梦 c 的通用一路：封面没有分层素材时走这里（人像、平面海报、店铺照片……）。做法见 DREAM-REVIEW.md「c 换封面也要成立」。还没做，先原样交给 dream-c.js。 */

/* 入梦 d：还没做 */

/* 入梦 e：还没做 */

/* 飞进去 · 星尘：飞船升空。规矩见 FLY.md */

/* 飞进去 · 纸本：折纸地图。规矩见 FLY.md */

/* 飞进去 · 末世：穿过风沙。规矩见 FLY.md */

/* 飞进去 · 城市：顺楼而上。规矩见 FLY.md */

/* 卷进去 · 星尘：黑洞。规矩见 ENTER.md */

/* 卷进去 · 纸本：立体贺卡。规矩见 ENTER.md */

/* 卷进去 · 末世：这一页就是一张纸。规矩见 ENTER.md */

/* 卷进去 · 城市：一道门。规矩见 ENTER.md
   票夹这一页和门后的街是同一个世界，单位是米：x 右、y 往里、z 高；原点是落地时脚下那一点，眼睛一直离地 1.6 米。
   票立在 y = -DW，正好是一道 2 米宽 3 米高的门。街是自己编的一条直街，门一开它就是干净的；只有街尽头那三栋从路面上立起来。
   前半段（票夹页）和后半段（游戏页）各一块画布，互不相识；JOIN 那一刻两边画的是同一格：门框刚好全部出画，满屏是巷子。它是唯一的接口，小程序换页拿它当盖布（cover、resume）。 */
{
  const DIR = 'assets/in/cyber/', LV = [207, 241, 242].map(v => v / 255) /* 尽头那盏灯的颜色 */, MS = 4160, LAND = .86, HOLD = .704, EXT = 500, FT = 64 / 330 /* 阿蓬的方格 560，脚底离格子底 64；和 play3d.js 同一组数 */, U = 1 / 6, EYE = 1.6, DW = 36, NEAR = 2.2, DP = 30 /* 门多厚，页面像素 */, {seg, mix, E} = FIN;
  /* 交接：第几毫秒从前半换到后半 */
  const JOIN = 2370;
  /* 时间表（毫秒）。pass 从这里起迈出门去，stride 起和原来走近的那段重合 */
  const TT = {open: 440, rise: 880, step: 210, stand: 640, door: 2250, pass: 2070, back: 2460, stride: 2900, rest: 4274, melt: [4294, 4444], end: MS + EXT};
  const sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, load = s => new Promise(r => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.onerror = () => r(null); i.src = s; }), rest = () => new Promise(r => setTimeout(r, 0));
  const rgb = s => { const x = h('canvas', {width: 1, height: 1}).getContext('2d'); x.fillStyle = s.trim() || '#888'; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255); };
  const keys = P => t => { if (t <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (t <= P[i][0]) return mix(P[i - 1][1], P[i][1], (P[i][2] || E.lin)((t - P[i - 1][0]) / (P[i][0] - P[i - 1][0]))); return P[P.length - 1][1]; };
  const soft = u => u * u * (3 - 2 * u);

  /* ---------- 着色器 ---------- */
  const HD = '#extension GL_OES_standard_derivatives:enable\nprecision highp float;\n', HASH = 'float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}\n';
  const CAM = 'uniform vec3 uE;uniform vec4 uP;vec4 pj(vec3 w){vec3 q=w-uE;return vec4(q.x*uP.x,q.z*uP.y+uP.z*q.y,q.y*1.0006-.06,q.y);}\n';
  /* 天和雾：街尽头那团光 uG.x 多亮、uG.y 多大；夜色 uG.z；uN 到 1 就是掷骰那一屏的底色 */
  const AIR = 'uniform vec3 uBg,uLt;uniform vec4 uG;uniform float uN,uFo;vec3 sky(vec3 d){float e=max(d.z,0.),x=d.x;vec3 c=mix(vec3(.070,.135,.170),vec3(.018,.034,.060),smoothstep(0.,.55,e));c=mix(c,vec3(.010,.016,.032),smoothstep(.4,1.,e))*uG.z;float r=length(vec2(x*1.15,(d.z-.03)*.62))/uG.y;c+=mix(uLt,vec3(1.),.35)*(1.-exp(-uG.x*(exp(-r*r*7.)*3.4+exp(-r*3.)*.34)));float sk=.010+.055*H(vec2(floor(x*31.+.5),3.))+.022*H(vec2(floor(x*83.),7.));c*=mix(.55,1.,smoothstep(sk-.003,sk+.003,d.z));return mix(c,uBg,uN);}vec3 air(vec3 c,vec3 v){float d=length(v);return mix(sky(v/d),c,exp(-max(d-uG.w,0.)*uFo));}\n';
  const BV = 'uniform vec4 uB[5];uniform float uMi;';
  const S = {
    sky: ['attribute vec2 a0;varying vec2 v;void main(){v=a0;gl_Position=vec4(a0,.9999,1.);}', HD + 'varying vec2 v;uniform vec4 uP;' + HASH + AIR + 'void main(){gl_FragColor=vec4(sky(normalize(vec3(v.x/uP.x,1.,(v.y-uP.z)/uP.y))),1.);}'],
    /* 楼：每一面都是真的面。a0 世界里的位置，a1 朝向和属于哪一组，a2 贴图坐标、哪种料、底色，a3 建的时候算好的灯光和暗角。只有尽头三栋会转 */
    bld: ['attribute vec3 a0;attribute vec4 a1;attribute vec4 a2;attribute vec4 a3;varying vec3 w,nn,s,ti;varying vec4 li;varying vec2 k;' + CAM + BV + 'void main(){vec4 b=uB[int(a1.w+.5)];if(a1.w>1.5){float c=cos(b.z),q=sin(b.z);vec3 o=vec3(0.,c,-q),u=vec3(0.,q,c);w=vec3(b.x+a0.x,b.y,0.)+o*a0.y*mix(.01,1.,pow(max(c,0.),5.))+u*a0.z;nn=vec3(a1.x,0.,0.)+o*a1.y+u*a1.z;}else{w=a0;nn=a1.xyz;}s=a2.xyz;ti=vec3(floor(a2.w/1024.),floor(mod(a2.w,1024.)/32.),mod(a2.w,32.))/31.;li=a3;k=vec2(b.w,a1.w);w.z*=uMi;gl_Position=pj(w);/* 倒影那张只有 16 位深度，近处让开一点 */if(uMi<0.)gl_Position.z=gl_Position.w*1.0151-3.0227;}',
      HD + 'varying vec3 w,nn,s,ti;varying vec4 li;varying vec2 k;uniform vec3 uE;uniform float uMi,uCut;uniform sampler2D uT;' + HASH + AIR + `
void main(){if(uMi*w.z<-.002||w.y<uCut)discard;vec3 v=w-uE;float d=length(v);vec3 dv=v/d,n=normalize(nn),c;vec4 t=texture2D(uT,s.xy);float a=1.,ty=floor(s.z+.5),on=k.x,z=abs(w.z),fk=exp(-max(d-uG.w,0.)*uFo);
if(ty>3.5){/* 霓虹：红的一路是灯管，绿的一路是管子边上的一圈光 */gl_FragColor=vec4((li.rgb*t.g*.55+mix(li.rgb,vec3(1.),.55)*t.r*1.15)*on*fk,min(t.r+t.b*.5,1.)*fk)*(1.-uN);return;}
if(ty>1.5&&ty<2.5){/* 玻璃：越斜越亮，照出街尽头的天 */float f=.05+.55*pow(1.-abs(dot(dv,n)),3.);gl_FragColor=vec4(sky(reflect(dv,n))*f*fk,(.10+f*.45)*fk)*(1.-uN);return;}
if(ty>.5&&ty<1.5){c=t.rgb*li.rgb*on+t.rgb*.03*uG.z;}
else{if(ty>2.5){a=t.a;if(a<.03)discard;t.rgb/=a;}
/* 墙：水渍从上往下拖，墙脚返潮 */float g=N(vec2((w.x+w.y)*.9,z*.33)+k.y*7.),h=N(vec2((w.x-w.y)*3.7,z*.55+3.));vec3 m=t.rgb*ti*2.*(.62+.52*g)*(1.-.30*smoothstep(.52,.80,h));m*=mix(.62,1.,smoothstep(.0,.9,z+.5*h));
float e=pow(1.-abs(dot(dv,n)),3.),gz=clamp(n.y*.8+.12*(1.-abs(n.y)),0.,1.);vec3 L=vec3(.150,.205,.245)*uG.z*(.75+.25*n.z)+uLt*uG.x*(gz*2.2+e*.55)*(.35+.65*exp(-max(8.-z,0.)*.05));
c=m*(L*li.a+li.rgb*on);c+=sky(reflect(dv,n))*e*.10*li.a*(.4+.6*h)*uG.z;c=c/(1.+.28*max(c.r,max(c.g,c.b)));}
if(k.y>1.5)c*=z<3.05?.4:1.;gl_FragColor=vec4(mix(sky(dv),c,fk)*a,a)*(1.-uN);}`],
    /* 地：湿石板，和掷骰那一屏同一块（stage.js 里城市那段，经飞行第四版带过来）。街上多一层：尽头的光照出来的水面、招牌拉长的倒影 */
    gnd: ['attribute vec2 a0;varying vec3 w;' + CAM + 'uniform float uY0;void main(){w=vec3(a0.x*120.,mix(uY0,uE.y+400.,a0.y*.5+.5),0.);gl_Position=pj(w);}', HD + 'uniform vec4 uP;uniform vec2 uSc;uniform vec3 uE,ac,ac2,ink,lit,dc;uniform vec2 p1,p2;uniform vec4 uD1,uD2,uS[10];uniform vec3 uSk[10];uniform float neon,wet,pool,uDa,uF0,uSt;varying vec3 w;float uSx;' + HASH + AIR + `
vec4 A;void over(vec3 c,float a){a=clamp(a,0.,1.);A=vec4(mix(A.rgb*A.a,c,a),a+A.a*(1.-a));if(A.a>.0001)A.rgb/=A.a;}
float ln(float x,float wd){float f=abs(fract(x-.5)-.5),q=fwidth(x);return (1.-smoothstep(wd,wd+q*1.3,f))*clamp(wd*2.6/max(q,.0001),0.,1.);}
vec3 tile(vec2 s){A=vec4(0.);vec2 p=vec2(s.x,-130.-s.y);float z=s.y,sx=uSx;vec2 q1=(p-p1-vec2(0.,-1.6))/vec2(3.3,5.4),q2=(p-p2-vec2(0.,-3.))/vec2(9.,11.);float g1=exp(-dot(q1,q1)),g2=exp(-dot(q2,q2)),pl=max(g1,g2*.9);
float r=floor(p.y/3.1);vec2 q=vec2(p.x/4.6+mod(r,2.)*.5,p.y/3.1);float h=H(vec2(floor(q.x),r));float jx=ln(q.x,.011),jy=ln(q.y,.016),j=max(jx,jy);over(vec3(0.),(.06+.20*h)*.7);over(ink,.018*h);over(ink,(ln(q.x+.018,.008)+ln(q.y+.03,.010))*.07*(1.-j));over(vec3(0.),j*.55);
float dist=N(p*1.7)*.05+h*.02;float s1=N(vec2((sx+dist)*15.+3.,1.)),s2=N(vec2((sx+dist)*11.+31.,4.));float br=.35+.65*N(vec2(p.x*.7,p.y*.9)),fa=smoothstep(16.,60.,z);over(ac,neon*pow(s1,5.)*1.7*br*fa*(1.-j*.6)*(.25+.75*wet));over(ac2,neon*pow(s2,5.)*1.7*br*fa*(1.-j*.6)*(.25+.75*wet));over(lit,pl*pool);over(dc,min(1.,g1*1.25)*uDa);
float m=z<.5?1.:clamp(uF0*9.6/z/170.,0.,1.);m=m*m*(3.-2.*m);vec3 o=mix(uBg,A.rgb,A.a*m);for(int i=0;i<2;i++){vec4 q=i==0?uD1:uD2;float r=length(p-q.xy)/q.z;if(r<4.){float sh=max(.8*(exp(-r*r/.62)*.75+exp(-r*r/1.5)*.35),exp(-pow(r/.80,5.))),l=.75/pow(.5625+r*r,1.5)*.66*smoothstep(4.,1.6,r)*(.25+.75*smoothstep(.45,1.15,r))*q.w;o=o*(1.-clamp(sh,0.,1.))+vec3(.004,.004,.008)*sh+vec3(.498,.902,1.)*l;}}return o;}
void main(){vec2 nd=gl_FragCoord.xy/uSc*2.-1.;uSx=nd.x/uP.x;vec3 v=w-uE;float d=length(v);vec2 s=w.xy*6.;vec3 b=tile(s);float al=1.;
if(uSt>.001){vec2 pp=vec2(s.x,-130.-s.y);float r=floor(pp.y/3.1);vec2 q=vec2(pp.x/4.6+mod(r,2.)*.5,pp.y/3.1);float h=H(vec2(floor(q.x),r)),j=max(ln(q.x,.011),ln(q.y,.016)),pd=smoothstep(.40,.60,N(w.xy*.62+4.)*.62+N(w.xy*2.3)*.38),fr=pow(1.-clamp(-v.z/d,0.,1.),3.);
/* 每块砖微微不平，水面映出来的东西一块一块错开 */vec2 tl=(vec2(h,H(vec2(r,floor(q.x)+3.)))-.5)*.045*(1.-.75*pd)+(vec2(N(w.xy*vec2(9.,5.)),N(w.xy*vec2(8.,6.)+7.))-.5)*.05;vec3 rd=normalize(vec3(v.x/d+tl.x,v.y/d,abs(v.z)/d+tl.y+.012));
vec3 sk=sky(rd);vec3 c=vec3(.028,.036,.044)*uG.z*(.5+1.*h)*(.6+.8*N(w.xy*5.));/* 尽头的光在水面上拖下来 */float pa=exp(-pow(abs(v.x/d+tl.x*1.4)/(.085*uG.y+.05*N(vec2(w.y*3.,w.x*2.))),2.))*(.30+.70*N(vec2(w.x*7.,w.y*3.1)))*smoothstep(.0,.35,fr);c+=sk*(.10+.62*fr)*(.55+.45*pd)+uLt*uG.x*pa*(.34+.30*pd);
for(int i=0;i<10;i++){vec4 L=uS[i];vec2 a=normalize(v.xy),t=L.xy-uE.xy;float D=length(t),x=a.x*t.y/D-a.y*t.x/D+tl.x*.5;float dd=length(v.xy),t0=D*uE.z/(uE.z+L.z),k=log(dd/t0)/.62;float wd=.030+.035*N(vec2(w.y*2.7,float(i)*7.));c+=uSk[i]*L.w*exp(-x*x/(wd*wd))*exp(-k*k*(k>0.?2.6:.9))*(.25+.75*N(vec2(w.x*9.,w.y*4.3)))*(.45+.75*pd)*step(dd,D*1.02)*smoothstep(0.,4.,t.y);vec2 u=w.xy-L.xy;c+=uSk[i]*L.w*(.05+.11*h)/(.5+dot(u,u)*.55);}
c*=1.-.62*j;vec3 e=c;float fo=exp(-max(d-uG.w,0.)*uFo);e=mix(sky(v/d),e,fo);al=mix(1.,1.-(.34+.30*pd)*(1.-j*.5)*fo,uSt);b=mix(b,e+b*.25*step(0.,s.y+90.),uSt);}
gl_FragColor=vec4(b*al,al);}`],
    /* 雨：细线，只有背着光才看得见 */
    rai: ['attribute vec4 a0;attribute vec2 a1;varying float k,q;' + CAM + 'uniform float uT,uY0,uW,uSl;uniform vec2 uPx;void main(){vec3 p=vec3((a0.x-.5)*9.,fract(a0.y-uE.y/22.)*22.+uE.y,fract(a0.z-uT*(.95+.5*a0.w))*10.5-.4);float d=p.y-uE.y;p.z+=a1.y*(.30+.34*a0.w);p.y+=a1.y*uSl;d=p.y-uE.y;p.x+=a1.y*.02;vec4 c=pj(p);float px=max(1.,.0035*uPx.y/max(d,.1));c.x+=a1.x*px*uPx.x*c.w;gl_Position=p.y<uY0||d<.45?vec4(2.,2.,2.,1.):c;q=a1.y;k=smoothstep(.45,1.1,d)*smoothstep(22.,14.,d)*(.4+.6*a0.w)*uW;}', 'precision mediump float;varying float k,q;uniform vec3 uLt;void main(){gl_FragColor=vec4(uLt*k*q*(1.-q)*4.*.42,0.);}'],
    /* 光晕：灯和招牌在湿空气里的一团 */
    glo: ['attribute vec2 a0;varying vec2 v;' + CAM + 'uniform vec4 uO;uniform vec2 uR;void main(){v=a0;gl_Position=pj(uO.xyz+vec3(a0.x*uR.x,0.,a0.y*uR.y));}', 'precision mediump float;varying vec2 v;uniform vec3 uC;void main(){float r=dot(v,v),a=exp(-r*4.6)-.01;gl_FragColor=vec4(uC*max(a,0.),0.);}'],
    /* 灯照下来的一柱湿空气 */
    con: ['attribute vec2 a0;varying vec2 v;' + CAM + 'uniform vec4 uO;uniform vec2 uR;void main(){v=vec2(a0.x*uR.y,a0.y*.5+.5);gl_Position=pj(vec3(uO.x+v.x,uO.y,uO.z*v.y));}', 'precision highp float;varying vec2 v;uniform vec3 uC;uniform vec2 uR;void main(){float x=v.x/mix(uR.y,uR.x,v.y),a=max(1.-x*x,0.);gl_FragColor=vec4(uC*a*(.10+.90*v.y*v.y),0.);}'],
    pic: ['attribute vec2 a0;varying vec2 v;varying vec3 w;' + CAM + 'uniform vec4 uO,uC;uniform vec2 uR;void main(){vec2 q=vec2(a0.x*.5+.5,a0.y*.5+.5);v=uC.xy+vec2(q.x,1.-q.y)*uC.zw;w=uO.xyz+vec3(a0.x*.5*uR.x,0.,q.y*uR.y);w.z*=uO.w;gl_Position=pj(w);}', HD + 'varying vec2 v;varying vec3 w;uniform sampler2D uT;uniform vec4 uC,uM;uniform vec3 uE;uniform float uOn;' + HASH + AIR + 'void main(){vec2 q=(v-uC.xy)/uC.zw;vec4 c;if(uM.x>1.5){float h=((1.-q.y)*560.-26.)/508.;if(h<0.)discard;h=min(h,1.);c=texture2D(uT,vec2(v.x+sin(h*46.+uM.w*1.7)*.01029*h*uC.z,v.y),h*2.);c*=uM.y*pow(1.-h,1.5)*smoothstep(0.,.05,q.x)*smoothstep(1.,.95,q.x);}else c=texture2D(uT,v);vec3 z=w-uE;float d=length(z);c.rgb=mix(sky(z/d)*c.a,c.rgb,mix(1.,exp(-max(d-uG.w,0.)*uFo*.2),uM.z));gl_FragColor=c*uOn;}'],
    /* 两颗骰子的灯照在阿蓬毛上：和掷骰那一屏 die.js 的 dye 同一套算法、同一组数，位置单位也用它的（一米六格） */
    dye: ['attribute vec2 a0;varying vec2 u;varying vec3 w;' + CAM + 'uniform vec4 uO;uniform vec2 uR;void main(){vec2 q=a0*.5+.5;u=q;vec3 p=uO.xyz+vec3(a0.x*.5*uR.x,0.,q.y*uR.y);w=p*6.;gl_Position=pj(p);}', `precision highp float;varying vec2 u;varying vec3 w;uniform sampler2D uT;uniform vec3 p1,p2,c1,c2;uniform vec3 uKk;uniform float uOn;
vec4 T(vec2 q){return texture2D(uT,vec2(q.x,1.-q.y));}float lu(vec2 q){vec4 t=T(q);return dot(t.rgb,vec3(.3,.59,.11))*t.a;}
vec3 lamp(vec3 P,vec3 c,float k,vec3 n,vec3 tx,float l,float ed,float R){vec3 v=P-w,d=vec3(v.x,v.z,-v.y);float r=length(d);d/=max(r,.01);float wr=clamp((dot(n,d)+.18)/1.18,0.,1.),at=1./(1.+pow(r/R,3.4))*exp(-max(0.,w.z-P.z-1.2)/2.3),side=max(0.,dot(normalize(n.xy+1e-4),normalize(d.xy+1e-4)))*ed;return c*k*at*(wr*wr*(tx*.95+vec3(l)*.75+.05)+side*(.45+l)*1.1);}
void main(){vec4 t=T(u);if(t.a<.12)discard;vec2 e=vec2(.00446,.00454),b=vec2(.0386,.0390);float l=lu(u);vec2 g=vec2(lu(u+vec2(e.x,0.))-lu(u-vec2(e.x,0.)),lu(u+vec2(0.,e.y))-lu(u-vec2(0.,e.y))),a=vec2(T(u+vec2(b.x,0.)).a-T(u-vec2(b.x,0.)).a,T(u+vec2(0.,b.y)).a-T(u-vec2(0.,b.y)).a);
vec3 n=normalize(vec3(-a*1.05-g*2.6,.62));float ed=clamp(length(a),0.,1.);vec3 o1=lamp(p1,c1,uKk.x,n,t.rgb,l,ed,9.5),o=o1+lamp(p2,c2,uKk.y,n,t.rgb,l,ed,4.4);o*=.45+smoothstep(.05,.6,l);o=.78*(1.-exp(-o*.95));float om=max(o.r,max(o.g,o.b)),hue=clamp((length(c1-vec3(1.,.48,.16))-.05)*3.6,0.,1.)*smoothstep(0.,.55,max(o1.r,max(o1.g,o1.b)));gl_FragColor=vec4(o*t.a,clamp(uKk.z*(1.-clamp(om*1.6,0.,1.))+.50*hue,0.,.8)*t.a)*uOn;}`],
    /* 票夹页：一张能被推皱的底，上面贴着标题、按钮、两张卡。坐标是屏幕像素，中心在屏幕正中，y 朝下 */
    pag: ['attribute vec2 a0;varying vec2 q,uv;varying vec3 P;' + CAM + 'uniform vec4 uQ,uK,uF;uniform vec3 uO;uniform vec2 uTi;uniform float uLf;/* uK 票：半宽、上、下、圆角；uF：推开多少、一米几个像素、眼高、门的位置 */' + `
void main(){vec2 p=uQ.xy+(a0*.5+.5)*uQ.zw;uv=a0*.5+.5;q=p;float dy=max(max(uK.y-p.y,p.y-uK.z),0.),fy=exp(-dy*dy/9000.),s=uF.x*fy,ax=abs(p.x),sg=p.x<0.?-1.:1.,h=0.;const float L=330.;float e=ax-uK.x;if(uLf<.5){if(e>0.){float c=(L-s)/L,u=e/L*7.+.35*sin(p.y*.011+sg)+.12*sin(p.y*.031);ax=uK.x+s+e*c;h=abs(fract(u)-.5)*2.;h=(1.-h)*L/14.*sqrt(max(1.-c*c,0.))*min(1.,e/12.);}else{float k=ax/uK.x;ax+=s*k*k*k;h=0.;}}
P=vec3(sg*ax,p.y,h+uO.z);if(uLf>.5)P=vec3(p+uO.xy,uO.z+abs(uTi.x)*(.5+.5*a0.x*sign(uTi.x))+uTi.y*(.5-.5*a0.y));gl_Position=pj(vec3((P.x)/uF.y,uF.w-P.z/uF.y,uF.z-P.y/uF.y));}`, HD + 'varying vec2 q,uv;varying vec3 P;uniform vec4 uK,uM,uQ;uniform vec3 uLt,uO;uniform vec4 uW;uniform sampler2D uT;' + HASH + `/* uW：缝半宽、光多强、页面自己还剩多亮、门洞开没开；uM.x 0 底 1 贴着的东西 2 影子 */
void main(){if(uW.x>.0&&abs(P.x)<uW.x&&P.y>uK.y&&P.y<uK.z)discard;vec2 c=vec2(clamp(P.x,-uW.x,uW.x),clamp(P.y,uK.y+8.,uK.z-8.)),dl=P.xy-c;float r=length(dl);vec2 ld=dl/max(r,.01);vec3 n=normalize(cross(dFdx(P),dFdy(P)));if(n.z<0.)n=-n;
const float hL=46.;vec3 L=normalize(vec3(-ld*r,hL));float la=max(dot(n,L),0.),fl_=max(dot(n,L),0.),I=uW.y*(uM.x<.5?la:fl_)*110./(r+70.);
if(uM.x<.5){vec3 c0=vec3(5./255.);gl_FragColor=vec4(c0+uLt*vec3(.80,.95,1.)*I*.105+(H(gl_FragCoord.xy)-.5)/255.,1.);return;}
if(uM.x>1.5){/* 影子朝背光那边拖 */float a=0.;for(int i=0;i<10;i++){float t=(float(i)+.5+.8*(H(q)-.5))/10.;vec2 z=(P.xy-uO.xy-ld*t*uM.y-uQ.xy-uM.zw)/(uQ.zw-2.*uM.zw);if(z.x>0.&&z.x<1.&&z.y>0.&&z.y<1.)a=max(a,texture2D(uT,z).a*(1.-t*.85));}gl_FragColor=vec4(0.,0.,0.,a*.92*min(1.,uW.y));return;}
vec4 t=texture2D(uT,uv);if(t.a<.004)discard;vec2 z=1./uQ.zw;float a1=texture2D(uT,uv+ld*2.2*z).a,a0=texture2D(uT,uv-ld*2.2*z).a,rim=(t.a-a0),bk=(t.a-a1);float k=min(1.,uW.y);vec3 col=t.rgb*mix(1.,min(uW.z+I*uM.y,1.12),k)+uLt*t.a*max(rim,0.)*k*uM.z*(120./(r+60.));col*=1.-.75*max(bk,0.)*k*min(1.,uM.z*1.3);gl_FragColor=vec4(col,t.a);}`],
    /* 门扇、门框的厚度 */
    lef: ['attribute vec3 a0;attribute vec4 a1;varying vec3 P;varying vec4 k;' + CAM + 'uniform vec4 uF;void main(){P=a0;k=a1;P.x+=uF.x*a1.w;gl_Position=pj(vec3(P.x/uF.y,uF.w-P.z/uF.y,uF.z-P.y/uF.y));}', HD + 'varying vec3 P;varying vec4 k;uniform vec4 uK,uW;uniform vec3 uLt;uniform sampler2D uT;uniform float uAa;' + HASH + `
void main(){vec2 uv=k.xy;if(k.z>3.5){float q=min(abs(P.y-uK.y),abs(P.y-uK.z));gl_FragColor=vec4(vec3(.018,.024,.028)+uLt*.10*exp(-q/40.),1.);return;}if(k.z>1.5&&abs(P.x)>uW.x+.5)discard;float in_=abs(uv.x-.5)*2.*uK.x;vec3 c=texture2D(uT,uv).rgb;float I=min(1.2,uW.y);
if(k.z<.5){vec2 p=vec2((uv.x-.5)*2.*uK.x,(uv.y-.5)*(uK.z-uK.y)),b=abs(p)-vec2(uK.x,(uK.z-uK.y)*.5)+uK.w;float d=length(max(b,0.))+min(max(b.x,b.y),0.)-uK.w,a=clamp(.5-d*uAa,0.,1.);
/* 背着光：正面暗下去，只有靠缝的一条被照亮 */vec3 o=c*mix(1.,.26+.62*exp(-in_/14.)+.42*exp(-in_/70.),min(1.,uW.y*.9));o+=uLt*uW.w*(1.-smoothstep(.5,1.6,in_))*.5;gl_FragColor=vec4(o*a,a);return;}
/* 厚度：封面的颜色一直透到边上，压着一层层的纸，被门里的光照亮 */float dp=clamp(-P.z/k.x,0.,1.);if(k.z<1.5){vec3 e=texture2D(uT,vec2(.5+sign(k.w)*.004,min(uv.y,.74))).rgb;float ly=.82+.18*sin(dp*46.);float lm=.30+.95*dp;gl_FragColor=vec4((mix(e,vec3(dot(e,vec3(.33))),.15)*1.05+.05)*uLt*(.9+.1*sin(dp*31.+N(P.yz*vec2(.2,3.))*2.))*lm*1.25+uLt*(smoothstep(.07,.0,dp)*.7+smoothstep(.93,1.,dp)*.35),1.);}
else{float ly=.8+.2*sin(dp*40.);gl_FragColor=vec4(vec3(.02,.026,.03)+uLt*(.05+.30*dp*dp+.55*smoothstep(.92,1.,dp)+.6*smoothstep(.06,0.,dp)*step(2.5,k.z))*(.85+.15*N(P.xz*vec2(.08,1.))),1.);}}`],
    /* 低清的倒影贴回来用 */
    cpy: ['attribute vec2 a0;varying vec2 v;void main(){v=a0*.5+.5;gl_Position=vec4(a0,.9998,1.);}', 'precision highp float;varying vec2 v;uniform sampler2D uT;uniform vec3 uE;uniform vec4 uP;' + HASH + `/* 每块石板歪一点，水面再抖一点，映出来的灯就断成一截一截；离脚下越近拖得越长 */
void main(){float q=(v.y*2.-1.-uP.z)/uP.y;if(q>-.004)discard;float y=uE.z/-q;vec2 g=vec2((v.x*2.-1.)/uP.x*y+uE.x,uE.y+y),p=vec2(g.x*6.,-130.-g.y*6.);float r=floor(p.y/3.1),h=H(vec2(floor(p.x/4.6+mod(r,2.)*.5),r));float a=min(1.,7./y)*smoothstep(1.5,7.,y+1.);vec2 o=vec2(N(g*vec2(7.,5.))-.5+(h-.5)*.5,(N(g*vec2(4.,16.))-.5)*2.2+(h-.5)*1.6)*vec2(.011,.012)*a;float s=.012*min(1.,7./y);vec4 c=texture2D(uT,v+o)*.34;c+=texture2D(uT,v+o+vec2(0.,s))*.24;c+=texture2D(uT,v+o-vec2(0.,s))*.24;c+=texture2D(uT,v+o+vec2(0.,s*2.4))*.18;gl_FragColor=c;}`],
    /* 最上面一层：缝里漏出来的光 */
    flo: ['attribute vec2 a0;varying vec2 v;void main(){v=a0;gl_Position=vec4(a0,0.,1.);}', HD + 'varying vec2 v;uniform vec3 uLt;uniform vec4 uD;uniform float uZ;uniform vec2 uHf;' + HASH + `/* uD 门洞：半宽、上、下、光晕多强；uZ 缝里的光 */
void main(){vec2 p=v*uHf*vec2(1.,-1.);vec2 e=max(abs(vec2(p.x,p.y-(uD.y+uD.z)*.5))-vec2(uD.x,(uD.z-uD.y)*.5),0.);float r=length(e);vec3 c=uLt*uD.w*(.42*exp(-r/2.6)+.13*exp(-r/16.)+.055*exp(-r/110.));
if(r<=0.)c=c*uZ*.4+uLt*uZ;gl_FragColor=vec4(c+(H(gl_FragCoord.xy)-.5)/255.,0.);}`]
  };
  const AT = {sky: [2], gnd: [2], glo: [2], con: [2], pic: [2], flo: [2], cpy: [2], dye: [2], pag: [2], bld: [3, 4, 4, 4], rai: [4, 2], lef: [3, 4]};

  /* ---------- 楼的料：一张 2048 的图，十六格，全是程序画的。每格 480，四边各多画 16 接着自己，缩小时不串色 ---------- */
  const CELL = 512, GUT = 16, TS = 480, MT = {red: 0, grey: 1, wash: 2, tile: 3, plas: 4, conc: 5, roll: 6, wood: 7, roof: 8, room: 9, shA: 10, shB: 11, wire: 12, spot: 13, part: 14, neon: 15, flat: 16};
  async function paintMat() {
    const at = h('canvas', {width: 2048, height: 2048}), G = at.getContext('2d'), R = rng(771), r = (a, b) => a + R() * (b - a), C = (a, k = 1, al = 1) => `rgba(${a.map(v => clamp(Math.round(v * k), 0, 255)).join()},${al})`, S = TS;
    const nz = h('canvas', {width: S, height: S}); { const g = nz.getContext('2d'), d = g.createImageData(S, S); for (let i = 0; i < d.data.length; i += 4) { const v = R() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 34; } g.putImageData(d, 0, 0); }
    const wrap = (g, x, y, q, f) => { for (const a of [-S, 0, S]) for (const b of [-S, 0, S]) if (x + a > -q && x + a < S + q && y + b > -q && y + b < S + q) { g.save(); g.translate(x + a, y + b); f(g); g.restore(); } };
    const blot = (g, n, a, b, col, al, sy = 1) => { for (let i = 0; i < n; i++) { const q = r(a, b), l = r(.4, 1) * al; wrap(g, r(0, S), r(0, S), q * Math.max(1, sy), g => { g.scale(1, sy); const k = g.createRadialGradient(0, 0, 0, 0, 0, q); k.addColorStop(0, C(col, 1, l)); k.addColorStop(1, C(col, 1, 0)); g.fillStyle = k; g.fillRect(-q, -q, 2 * q, 2 * q); }); } };
    const crack = (g, n, col) => { for (let i = 0; i < n; i++) { const p = [[0, 0]]; let a = r(0, 6.3); for (let j = 0; j < 12; j++) { a += r(-.6, .6); const q = p[p.length - 1]; p.push([q[0] + Math.cos(a) * r(4, 13), q[1] + Math.sin(a) * r(4, 13)]); } wrap(g, r(0, S), r(0, S), 150, g => { g.strokeStyle = col; g.lineWidth = r(.7, 1.7); g.beginPath(); p.forEach((q, j) => j ? g.lineTo(...q) : g.moveTo(...q)); g.stroke(); }); } };
    const cell = async (i, f, tiled = 1) => { const c = h('canvas', {width: S, height: S}), g = c.getContext('2d'); f(g); if (tiled) { g.globalCompositeOperation = 'overlay'; g.drawImage(nz, 0, 0); g.globalCompositeOperation = 'source-over'; } const X = i % 4 * CELL, Y = (i >> 2) * CELL; G.save(); G.beginPath(); G.rect(X, Y, CELL, CELL); G.clip(); if (tiled) for (const a of [-S, 0, S]) for (const b of [-S, 0, S]) G.drawImage(c, X + GUT + a, Y + GUT + b); else G.drawImage(c, X + GUT, Y + GUT); G.restore(); await rest(); };
    const brick = (base, mor, rows, cols) => g => { g.fillStyle = C(mor); g.fillRect(0, 0, S, S); blot(g, 30, 20, 70, [0, 0, 0], .3); const bh = S / rows, bw = S / cols; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const k = r(.70, 1.18) * (R() < .09 ? .5 : 1), sh = r(-9, 9), c = [base[0] + sh, base[1] + sh * .3, base[2] - sh * .3], x0 = (x + (y % 2) / 2) * bw + 1.6, y0 = y * bh + 1.4, w = bw - 3.2, hh = bh - 2.8; for (const a of [0, -S]) { g.fillStyle = C(c, k); g.fillRect(x0 + a, y0, w, hh); g.fillStyle = C(c, k * 1.35); g.fillRect(x0 + a, y0, w, 1.5); g.fillStyle = C(c, k * .5); g.fillRect(x0 + a, y0 + hh - 1.8, w, 1.8); if (R() < .3 && !a) { g.fillStyle = C(c, k * .7); g.fillRect(x0 + r(0, w * .7), y0 + 2, r(3, 12), r(2, 7)); } } } blot(g, 12, 30, 90, [18, 16, 16], .32, 2); blot(g, 7, 12, 34, [190, 180, 165], .22); };
    await cell(MT.red, brick([146, 74, 54], [104, 94, 84], 28, 8)); await cell(MT.grey, brick([98, 106, 112], [136, 134, 126], 28, 8));
    await cell(MT.wash, g => { g.fillStyle = C([164, 154, 134]); g.fillRect(0, 0, S, S); for (let i = 0; i < 9000; i++) { g.fillStyle = C(R() < .5 ? [206, 198, 180] : [92, 86, 78], r(.8, 1.1), .75); g.fillRect(r(0, S), r(0, S), r(1, 3), r(1, 3)); } blot(g, 14, 30, 110, [44, 40, 36], .28, 2.2); for (const y of [0, 120, 240, 360]) { g.fillStyle = C([50, 46, 42]); g.fillRect(0, y, S, 4); g.fillStyle = C([220, 212, 196]); g.fillRect(0, y + 4, S, 1.5); } for (const [x, y] of [[0, 0], [240, 120], [0, 240], [240, 360]]) { g.fillStyle = C([50, 46, 42]); g.fillRect(x, y, 4, 120); } });
    await cell(MT.tile, g => { g.fillStyle = C([112, 114, 110]); g.fillRect(0, 0, S, S); for (let y = 0; y < 40; y++) for (let x = 0; x < 20; x++) { const q = R(); if (q < .012) { g.fillStyle = C([74, 68, 62]); g.fillRect(x * 24, y * 12, 24, 12); continue; } const k = r(.86, 1.05); g.fillStyle = C(q < .05 ? [150, 146, 128] : [190, 196, 190], k); g.fillRect(x * 24 + 1.2, y * 12 + 1.2, 21.6, 9.6); g.fillStyle = C([232, 238, 234], k); g.fillRect(x * 24 + 1.2, y * 12 + 1.2, 21.6, 1.8); } g.fillStyle = C([74, 68, 62]); g.fillRect(168, 252, 72, 36); g.fillRect(192, 288, 48, 12); blot(g, 13, 14, 46, [70, 60, 44], .42, 4); });
    await cell(MT.plas, g => { g.fillStyle = C([164, 158, 142]); g.fillRect(0, 0, S, S); blot(g, 26, 30, 120, [96, 92, 80], .32); blot(g, 16, 16, 60, [200, 196, 182], .35); blot(g, 12, 10, 34, [48, 46, 40], .38, 5); crack(g, 8, C([54, 50, 44], 1, .8)); });
    await cell(MT.conc, g => { g.fillStyle = C([122, 120, 114]); g.fillRect(0, 0, S, S); for (let y = 0; y < 10; y++) for (let x = 0; x < 5; x++) for (const a of [0, -S]) { g.fillStyle = C([138, 135, 128], r(.8, 1.12)); g.fillRect((x + y % 2 / 2) * 96 + 3 + a, y * 48 + 3, 90, 42); } blot(g, 12, 24, 80, [70, 68, 64], .4); for (let i = 0; i < 26; i++) { g.fillStyle = C([168, 164, 154], 1, .7); g.fillRect(r(0, S), Math.floor(r(0, 10)) * 48 - 2, r(14, 60), r(4, 9)); } blot(g, 3, 40, 70, [176, 170, 158], .8); });
    await cell(MT.roll, g => { for (let y = 0; y < 24; y++) { const k = g.createLinearGradient(0, y * 20, 0, y * 20 + 20); k.addColorStop(0, C([74, 80, 84])); k.addColorStop(.3, C([178, 186, 188])); k.addColorStop(.75, C([122, 130, 132])); k.addColorStop(1, C([32, 34, 36])); g.fillStyle = k; g.fillRect(0, y * 20, S, 20); } blot(g, 12, 10, 40, [104, 62, 34], .5, 2.4); blot(g, 8, 26, 70, [30, 32, 34], .35); });
    await cell(MT.wood, g => { for (let x = 0; x < 12; x++) { const k = r(.7, 1.1); g.fillStyle = C([128, 80, 52], k); g.fillRect(x * 40, 0, 40, S); for (let i = 0; i < 12; i++) { g.fillStyle = C([70, 42, 28], k, .5); g.fillRect(x * 40 + r(3, 36), 0, r(.6, 1.8), S); } g.fillStyle = C([26, 17, 12]); g.fillRect(x * 40, 0, 4, S); g.fillStyle = C([176, 122, 84], k); g.fillRect(x * 40 + 4, 0, 1.6, S); } blot(g, 16, 16, 70, [30, 22, 18], .4, 3); blot(g, 8, 8, 24, [176, 154, 130], .3, 4); });
    await cell(MT.roof, g => { g.fillStyle = C([22, 25, 29]); g.fillRect(0, 0, S, S); for (let x = 0; x < 12; x++) for (let y = 0; y < 16; y++) { const k = r(.7, 1.2), q = g.createLinearGradient(x * 40, 0, x * 40 + 40, 0); q.addColorStop(0, C([36, 40, 46], k)); q.addColorStop(.4, C([108, 116, 124], k)); q.addColorStop(1, C([28, 31, 36], k)); g.fillStyle = q; g.fillRect(x * 40 + 3, y * 30, 34, 26); } blot(g, 9, 14, 50, [60, 74, 48], .5); });
    /* 屋里：四间。底子压暗，灯的颜色由那扇窗自己给 */
    const sub = (g, i, f) => { g.save(); g.beginPath(); g.rect(i % 2 * 240, (i >> 1) * 240, 240, 240); g.clip(); g.translate(i % 2 * 240, (i >> 1) * 240); f(g); g.restore(); }, room = (g, a, b, x = 120, y = 60) => { const k = g.createRadialGradient(x, y, 6, x, y, 210); k.addColorStop(0, C(a)); k.addColorStop(1, C(b)); g.fillStyle = k; g.fillRect(0, 0, 240, 240); }, man = (g, x, y, k, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, 17 * k, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 34 * k, y + 130 * k); g.quadraticCurveTo(x - 36 * k, y + 22 * k, x, y + 20 * k); g.quadraticCurveTo(x + 36 * k, y + 22 * k, x + 34 * k, y + 130 * k); g.fill(); };
    await cell(MT.room, g => { sub(g, 0, g => { room(g, [250, 238, 214], [150, 130, 104], 130, 90); for (let x = 0; x < 240; x += 15) { g.fillStyle = C([90, 66, 46], 1, r(.10, .40)); g.fillRect(x + r(-2, 2), 0, r(4, 8), 240); } g.fillStyle = C([60, 42, 30], 1, .8); g.fillRect(0, 0, 240, 9); man(g, 164, 128, 1, C([72, 50, 36], 1, .35)); });
      sub(g, 1, g => { room(g, [246, 236, 214], [120, 104, 84], 70, 40); for (const y of [92, 150, 208]) { g.fillStyle = C([54, 38, 28]); g.fillRect(104, y, 130, 6); for (let x = 108; x < 226;) { const w = r(6, 15), q = r(20, 44); g.fillStyle = C([[140, 70, 50], [70, 96, 104], [170, 146, 96], [84, 92, 66]][Math.floor(r(0, 4))], r(.6, 1)); g.fillRect(x, y - q, w, q); x += w + r(0, 5); } } g.fillStyle = C([40, 58, 36]); for (let i = 0; i < 16; i++) { g.beginPath(); g.ellipse(48 + r(-30, 30), 178 + r(-42, 14), 7, 19, r(-1.2, 1.2), 0, 7); g.fill(); } g.fillStyle = C([112, 62, 42]); g.fillRect(28, 198, 42, 42); });
      sub(g, 2, g => { room(g, [255, 246, 226], [96, 80, 66], 120, 96); g.fillStyle = C([34, 26, 22]); g.fillRect(118, 0, 3, 62); g.beginPath(); g.moveTo(84, 88); g.lineTo(156, 88); g.lineTo(134, 60); g.lineTo(106, 60); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(120, 92, 12, 0, 7); g.fill(); g.fillStyle = C([70, 52, 42]); g.fillRect(18, 74, 44, 58); g.fillStyle = C([170, 160, 140]); g.fillRect(23, 79, 34, 48); g.fillStyle = C([44, 32, 26]); g.fillRect(30, 204, 180, 36); man(g, 176, 148, .85, C([46, 34, 30])); });
      sub(g, 3, g => { room(g, [236, 246, 240], [104, 122, 118], 120, 20); g.strokeStyle = C([130, 146, 142], 1, .6); for (let i = 0; i < 240; i += 20) { g.strokeRect(i, 110, 20, 60); } g.fillStyle = C([38, 42, 42]); g.fillRect(0, 60, 240, 5); for (let x = 16; x < 220; x += r(26, 40)) { g.fillRect(x + 6, 65, 2, 14); g.beginPath(); g.arc(x + 7, 90, r(8, 14), 0, 7); g.fill(); } g.fillRect(0, 186, 240, 54); man(g, 92, 122, .95, C([54, 62, 62])); }); }, 0);
    /* 店里：四家，各占半格 */
    const half = (g, i, f) => { g.save(); g.beginPath(); g.rect(0, i * 240, 480, 240); g.clip(); g.translate(0, i * 240); f(g); g.restore(); }, back = (g, a, b) => { const k = g.createLinearGradient(0, 0, 0, 240); k.addColorStop(0, C(a)); k.addColorStop(1, C(b)); g.fillStyle = k; g.fillRect(0, 0, 480, 240); };
    await cell(MT.shA, g => { half(g, 0, g => { back(g, [232, 206, 166], [104, 74, 50]); g.fillStyle = C([88, 52, 34]); for (let x = 0; x < 480; x += 60) g.fillRect(x, 0, 5, 160); g.fillRect(0, 58, 480, 6); for (let x = 20; x < 460; x += 27) { g.fillStyle = C(R() < .5 ? [236, 230, 214] : [84, 110, 122]); g.beginPath(); g.arc(x, 46, 11, 0, Math.PI); g.fill(); } for (const x of [90, 240, 390]) { g.fillStyle = C([40, 26, 20]); g.fillRect(x - 1, 0, 2, 70); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, 84, 19, 15, 0, 0, 7); g.fill(); } man(g, 150, 98, 1.05, C([60, 38, 28])); man(g, 330, 104, 1, C([78, 48, 34])); g.fillStyle = C([70, 40, 26]); g.fillRect(0, 172, 480, 68); g.fillStyle = C([176, 116, 70]); g.fillRect(0, 168, 480, 7); g.fillStyle = C([228, 222, 206]); for (const x of [60, 210, 262, 410]) { g.beginPath(); g.arc(x, 156, 14, 0, Math.PI); g.fill(); } });
      half(g, 1, g => { back(g, [240, 244, 232], [132, 134, 122]); for (const y of [52, 100, 148, 198]) { for (let x = 6; x < 472;) { const w = r(9, 22), q = r(20, 40); g.fillStyle = C([[196, 74, 56], [226, 180, 74], [74, 128, 116], [210, 208, 194], [64, 86, 124], [128, 154, 74]][Math.floor(r(0, 6))], r(.7, 1.05)); g.fillRect(x, y - q, w, q); x += w + r(1, 4); } g.fillStyle = C([84, 88, 84]); g.fillRect(0, y, 480, 5); } g.fillStyle = C([84, 88, 84]); for (const x of [0, 158, 318, 474]) g.fillRect(x, 0, 6, 240); man(g, 236, 108, 1.05, C([50, 52, 54])); g.fillStyle = C([92, 80, 66]); g.fillRect(140, 196, 200, 44); }); }, 0);
    await cell(MT.shB, g => { half(g, 0, g => { back(g, [238, 214, 188], [116, 92, 76]); g.fillStyle = C([54, 42, 36]); g.fillRect(20, 50, 440, 4); for (let x = 34; x < 440; x += r(24, 36)) { g.fillStyle = C([[136, 52, 52], [58, 80, 98], [196, 176, 140], [70, 84, 64], [48, 42, 48]][Math.floor(r(0, 5))], r(.8, 1.1)); g.beginPath(); g.moveTo(x, 58); g.lineTo(x + 22, 58); g.lineTo(x + 27, r(130, 180)); g.lineTo(x - 5, r(130, 180)); g.fill(); } g.fillStyle = C([74, 52, 40]); g.fillRect(150, 186, 180, 54); man(g, 372, 106, 1.05, C([58, 42, 38])); });
      half(g, 1, g => { back(g, [226, 240, 244], [128, 146, 152]); g.fillStyle = C([86, 106, 112]); for (let y = 30; y < 170; y += 28) for (let x = 14; x < 460; x += 38) { g.fillStyle = C([176, 192, 194], r(.75, 1.05)); g.fillRect(x, y, 34, 24); g.fillStyle = C([64, 78, 82]); g.fillRect(x + 14, y + 10, 6, 4); } g.fillStyle = C([214, 226, 226]); g.fillRect(0, 182, 480, 58); g.fillStyle = C([88, 108, 112]); g.fillRect(0, 178, 480, 6); man(g, 120, 104, 1, C([236, 240, 240])); man(g, 120, 104, .55, C([90, 84, 80])); }); }, 0);
    /* 镂空的：栏杆、防盗窗、脚手架的网、晾的衣服 */
    await cell(MT.wire, g => { sub(g, 0, g => { g.fillStyle = C([88, 94, 96]); g.fillRect(0, 6, 240, 12); g.fillRect(0, 214, 240, 10); for (let x = 6; x < 240; x += 24) { g.fillRect(x, 10, 6, 210); } g.lineWidth = 5; g.strokeStyle = C([88, 94, 96]); for (let x = 21; x < 240; x += 48) { g.beginPath(); g.arc(x, 96, 15, 0, 7); g.stroke(); } });
      sub(g, 1, g => { g.fillStyle = C([150, 156, 156]); for (let x = 4; x < 240; x += 25) g.fillRect(x, 0, 5, 240); for (const y of [2, 78, 156, 232]) g.fillRect(0, y, 240, 6); });
      sub(g, 2, g => { g.fillStyle = C([58, 122, 96], 1, .60); g.fillRect(0, 0, 240, 240); g.fillStyle = C([32, 78, 62], 1, .6); for (let i = 0; i < 240; i += 6) { g.fillRect(i, 0, 2, 240); g.fillRect(0, i, 240, 2); } for (let i = 0; i < 6; i++) { g.fillStyle = C([26, 60, 50], 1, .45); g.fillRect(r(0, 220), 0, r(5, 18), 240); } g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.beginPath(); g.moveTo(150, 240); g.lineTo(172, 176); g.lineTo(196, 204); g.lineTo(226, 158); g.lineTo(240, 240); g.fill(); g.beginPath(); g.ellipse(60, 70, 10, 24, .4, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; });
      sub(g, 3, g => { g.fillStyle = C([150, 140, 120]); g.fillRect(0, 8, 240, 5); const T = (x, c) => { g.fillStyle = C(c); g.beginPath(); for (const p of [[x, 14], [x + 48, 14], [x + 66, 48], [x + 52, 56], [x + 46, 44], [x + 48, 130], [x + 2, 134], [x + 2, 44], [x - 6, 56], [x - 18, 48]]) g.lineTo(...p); g.fill(); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + 12, 40, 5, 92); g.fillRect(x + 32, 40, 4, 90); }; T(24, [186, 194, 196]); g.fillStyle = C([70, 86, 112]); g.fillRect(96, 14, 50, 60); g.fillRect(96, 70, 20, 118); g.fillRect(126, 70, 20, 112); T(174, [160, 72, 58]); }); }, 0);
    /* 贴在墙上的：窗台下的水渍、补过的一块、爬上去的青苔、漏水的黑道子 */
    await cell(MT.spot, g => { sub(g, 0, g => { for (let i = 0; i < 26; i++) { const x = r(10, 226), q = r(60, 230), k = g.createLinearGradient(0, 0, 0, q); k.addColorStop(0, C([24, 22, 18], 1, r(.3, .7))); k.addColorStop(1, C([24, 22, 18], 1, 0)); g.fillStyle = k; g.fillRect(x, 0, r(2, 12), q); } });
      sub(g, 1, g => { g.fillStyle = C([150, 146, 136]); g.beginPath(); for (let i = 0; i < 24; i++) { const a = i * .2618, q = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); g.lineTo(120 + Math.cos(a) * q * r(84, 104), 120 + Math.sin(a) * q * r(84, 104)); } g.fill(); g.strokeStyle = C([196, 190, 178], 1, .6); g.lineWidth = 3; for (let i = 0; i < 15; i++) { g.beginPath(); g.arc(r(40, 200), r(110, 260), 80, -2.2, -1); g.stroke(); } });
      sub(g, 2, g => { for (let i = 0; i < 260; i++) { const y = 240 - Math.pow(R(), 2) * 220; g.fillStyle = C([44, 62, 38], r(.6, 1.2), .75); g.beginPath(); g.arc(r(8, 232), y, r(2, 9), 0, 7); g.fill(); } });
      sub(g, 3, g => { for (let i = 0; i < 9; i++) { const x = r(80, 150); g.fillStyle = C([16, 16, 14], 1, .35); g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + r(-20, 20), 120, x + r(-14, 14), 240); g.lineTo(x + r(10, 40), 240); g.lineTo(x + r(6, 22), 0); g.fill(); } }); }, 0);
    /* 整件的：空调外机、石库门的黑漆门、灯箱上的图（茶壶、钥匙） */
    await cell(MT.part, g => { sub(g, 0, g => { g.fillStyle = C([172, 172, 164]); g.fillRect(0, 0, 240, 240); g.fillStyle = C([50, 52, 52]); g.beginPath(); g.arc(98, 120, 88, 0, 7); g.fill(); g.strokeStyle = C([150, 152, 148]); g.lineWidth = 4; for (let q = 14; q < 90; q += 14) { g.beginPath(); g.arc(98, 120, q, 0, 7); g.stroke(); } for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(98, 120); g.lineTo(98 + Math.cos(i * 1.05) * 88, 120 + Math.sin(i * 1.05) * 88); g.stroke(); } g.fillStyle = C([104, 104, 98]); for (let y = 30; y < 210; y += 14) g.fillRect(198, y, 32, 5); g.fillStyle = C([120, 74, 40], 1, .5); g.fillRect(0, 206, 240, 34); });
      sub(g, 1, g => { g.fillStyle = C([46, 42, 42]); g.fillRect(0, 0, 240, 240); for (const x of [0, 122]) { g.fillStyle = C([66, 60, 58]); g.fillRect(x + 6, 6, 106, 228); g.fillStyle = C([40, 36, 36]); for (const [y, q] of [[18, 62], [90, 134]]) { g.fillRect(x + 18, y, 82, q); g.fillStyle = C([84, 76, 72]); g.fillRect(x + 18, y + q, 82, 3); g.fillStyle = C([40, 36, 36]); } } g.fillStyle = '#080808'; g.fillRect(117, 0, 6, 240); g.strokeStyle = C([196, 156, 86]); g.lineWidth = 5; for (const x of [98, 142]) { g.beginPath(); g.arc(x, 128, 11, 0, 7); g.stroke(); } });
      sub(g, 2, g => { g.fillStyle = C([250, 238, 212]); g.fillRect(0, 0, 240, 240); g.fillStyle = C([120, 44, 34]); g.beginPath(); g.ellipse(116, 136, 58, 46, 0, 0, 7); g.fill(); g.fillRect(84, 82, 64, 12); g.beginPath(); g.arc(116, 76, 9, 0, 7); g.fill(); g.beginPath(); g.moveTo(164, 140); g.lineTo(212, 92); g.lineTo(218, 104); g.lineTo(170, 168); g.fill(); g.lineWidth = 12; g.strokeStyle = C([120, 44, 34]); g.beginPath(); g.arc(56, 134, 28, 1.2, 5.1); g.stroke(); });
      const boxy = (g, a, b) => { const k = g.createRadialGradient(120, 104, 10, 120, 120, 168); k.addColorStop(0, C(a)); k.addColorStop(.55, C(a, .78)); k.addColorStop(1, C(b)); g.fillStyle = k; g.fillRect(0, 0, 240, 240); g.fillStyle = C([20, 24, 26]); g.fillRect(0, 0, 240, 11); g.fillRect(0, 229, 240, 11); g.fillRect(0, 0, 11, 240); g.fillRect(229, 0, 11, 240); };
      sub(g, 3, g => { boxy(g, [226, 240, 236], [44, 74, 82]); g.strokeStyle = g.fillStyle = C([28, 74, 88]); g.lineWidth = 17; g.beginPath(); g.arc(120, 74, 34, 0, 7); g.stroke(); g.fillRect(111, 106, 18, 104); g.fillRect(129, 160, 32, 15); g.fillRect(129, 188, 24, 15); }); }, 0);
    /* 霓虹：碗、伞、鱼。红的一路是管子，绿的一路是光，蓝的一路是托着它的铁架 */
    await cell(MT.neon, g => { const icon = (i, f) => sub(g, i, g => { g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round'; for (const [w, a] of [[46, .05], [34, .07], [24, .10], [16, .16], [11, .22]]) { g.lineWidth = w; g.strokeStyle = `rgba(0,255,0,${a})`; f(g); } g.lineWidth = 5; g.strokeStyle = 'rgb(255,0,0)'; f(g); }), P = (g, ...ps) => { g.beginPath(); ps.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); };
      icon(0, g => { g.beginPath(); g.moveTo(44, 112); g.lineTo(196, 112); g.bezierCurveTo(192, 168, 160, 190, 120, 190); g.bezierCurveTo(80, 190, 48, 168, 44, 112); g.stroke(); P(g, [90, 200], [150, 200]); P(g, [128, 100], [186, 42]); P(g, [146, 100], [202, 54]); for (const x of [72, 98]) { g.beginPath(); g.moveTo(x, 96); g.bezierCurveTo(x - 14, 80, x + 14, 66, x, 48); g.stroke(); } });
      icon(1, g => { g.beginPath(); g.moveTo(36, 122); g.bezierCurveTo(40, 40, 200, 40, 204, 122); g.quadraticCurveTo(183, 104, 162, 122); g.quadraticCurveTo(141, 104, 120, 122); g.quadraticCurveTo(99, 104, 78, 122); g.quadraticCurveTo(57, 104, 36, 122); g.stroke(); P(g, [120, 122], [120, 186]); g.beginPath(); g.arc(106, 186, 14, 0, Math.PI); g.stroke(); });
      icon(2, g => { g.beginPath(); g.moveTo(40, 120); g.bezierCurveTo(78, 66, 136, 70, 170, 120); g.bezierCurveTo(136, 170, 78, 174, 40, 120); g.stroke(); P(g, [170, 120], [206, 84], [200, 120], [206, 156], [170, 120]); g.beginPath(); g.arc(74, 112, 5, 0, 7); g.stroke(); g.beginPath(); g.arc(80, 120, 30, -.8, .8); g.stroke(); }); }, 0);
    return at;
  }

  /* ---------- 街：自己编的一条直街，左六栋右六栋，没有一种出现两次。墙是开了洞的，窗和门陷在墙里，阳台雨棚伸出来 ---------- */
  async function street() {
    const R = rng(4127), r = (a, b) => a + R() * (b - a), O = [], T = [], LT = [], SG = [], GL = [], B = [{side: 0, hx: 0}, {side: 0, hx: 0}]; let id = 0;
    const pk = c => Math.round(clamp(c[0], 0, 1) * 31) * 1024 + Math.round(clamp(c[1], 0, 1) * 31) * 32 + Math.round(clamp(c[2], 0, 1) * 31), uvc = (m, u, v) => m > 15 ? [(2 * CELL + GUT + 90) / 2048, (2 * CELL + GUT + 84) / 2048] : [(m % 4 * CELL + GUT + u * TS) / 2048, ((m >> 2) * CELL + GUT + (1 - v) * TS) / 2048], ad = (p, q, k) => [p[0] + q[0] * k, p[1] + q[1] * k, p[2] + q[2] * k], neg = q => q.map(v => -v), GREY = [.5, .5, .5];
    const quad = (L, p, n, uv, ty, tint, li, ao) => { const c = pk(tint); for (const k of [0, 1, 2, 0, 2, 3]) L.push(...p[k], ...n, id, ...uv[k], ty, c, ...li, ao); };
    /* 背着人的面不要：镜头一直朝里看，朝 +y 的面、比眼睛高的顶面都看不见 */
    const gone = (n, z) => n[1] > .3 || n[2] > .9 && z > 1.7;
    /* 一块平面：按两米一张料切开，再切到一米以内，灯光才算得细 */
    const plane = (o, A, la, Bv, lb, n, m, tint = GREY, ao = 1, oa = 0, ob = 0, step = 1.05) => { if (la < .001 || lb < .001 || gone(n, o[2])) return; const cut = (l, s) => { const c = [0]; for (let x = (Math.floor(s / 2 + 1e-6) + 1) * 2 - s; x < l - 1e-3; x += 2) c.push(x); c.push(l); const q = [0]; for (let i = 1; i < c.length; i++) { const k = Math.ceil((c[i] - c[i - 1]) / step); for (let j = 1; j <= k; j++) q.push(c[i - 1] + (c[i] - c[i - 1]) * j / k); } return q; }, a = cut(la, oa), b = cut(lb, ob); for (let i = 1; i < a.length; i++) for (let j = 1; j < b.length; j++) { const u0 = Math.floor((oa + a[i - 1]) / 2 + 1e-4), v0 = Math.floor((ob + b[j - 1]) / 2 + 1e-4), f = (x, y) => ad(ad(o, A, x), Bv, y), t = (x, y) => uvc(m, clamp((oa + x) / 2 - u0, 0, 1), clamp((ob + y) / 2 - v0, 0, 1)); quad(O, [f(a[i - 1], b[j - 1]), f(a[i], b[j - 1]), f(a[i], b[j]), f(a[i - 1], b[j])], n, [t(a[i - 1], b[j - 1]), t(a[i], b[j - 1]), t(a[i], b[j]), t(a[i - 1], b[j])], 0, tint, [0, 0, 0], ao); } };
    /* 一面墙的坐标：u 沿墙、v 往上、d 往墙里（负的是伸出来） */
    const Z = [0, 0, 1], fr = (o, U, D) => ({o, U, D, at: (u, v, d = 0) => ad(ad(ad(o, U, u), Z, v), D, d)});
    const front = (s, y0, y1, X0, X1) => { const l = Math.hypot(X1 - X0, y1 - y0), U = [s * (X1 - X0) / l, (y1 - y0) / l, 0]; return Object.assign(fr([s * X0, y0, 0], U, s > 0 ? [U[1], -U[0], 0] : [-U[1], U[0], 0]), {w: l, s}); }, endw = F => Object.assign(fr(F.o, [F.s, 0, 0], [0, 1, 0]), {w: 5, s: F.s});
    const box = (F, u0, u1, v0, v1, d0, d1, m, tint = GREY, ao = 1) => { const p = F.at(u0, v0, d0), u = u1 - u0, v = v1 - v0, d = d1 - d0; plane(p, F.U, u, Z, v, neg(F.D), m, tint, ao, 0, 0); plane(p, F.D, d, Z, v, neg(F.U), m, tint, ao); plane(F.at(u1, v0, d0), F.D, d, Z, v, F.U, m, tint, ao); if (v0 > .1) plane(p, F.U, u, F.D, d, [0, 0, -1], m, tint, ao * .8); plane(F.at(u0, v1, d0), F.U, u, F.D, d, Z, m, tint, ao); };
    const sheet = (L, F, u0, u1, v0, v1, d, ty, m, q, tint, li, ao = 1, d1 = d) => { const [a, b, c, e] = q || [0, 0, 1, 1]; quad(L, [F.at(u0, v0, d), F.at(u1, v0, d), F.at(u1, v1, d1), F.at(u0, v1, d1)], neg(F.D), [uvc(m, a, b), uvc(m, c, b), uvc(m, c, e), uvc(m, a, e)], ty, tint || GREY, li || [0, 0, 0], ao); }, SB = i => [i % 2 * .5 + .004, i < 2 ? .504 : .004, i % 2 * .5 + .496, i < 2 ? .996 : .496], HF = i => [.004, i ? .004 : .504, .996, i ? .496 : .996];
    const light = (p, c, I, dir, far = 9) => LT.push({p, c, I, dir, far, id});
    /* 墙：hs 是洞 [u, v, 宽, 高, 多深] */
    const wall = (F, u0, u1, v0, v1, hs, m, tint, ao = 1, ou = 0) => { /* 顺着街看过去很斜，临街的窗陷得浅一点，灯才看得见 */ if (F.U[1] > .5) hs.forEach(q => { if (q[4] < .3) q[4] *= .4; }); const us = [u0, u1], vs = [v0, v1]; hs.forEach(q => { us.push(q[0], q[0] + q[2]); vs.push(q[1], q[1] + q[3]); }); const cl = (a, l, g) => [...new Set(a.map(x => +clamp(x, l, g).toFixed(3)))].sort((x, y) => x - y), U = cl(us, u0, u1), Vv = cl(vs, v0, v1); for (let j = 1; j < Vv.length; j++) { let st = null; const flush = e => { if (st != null) plane(F.at(st, Vv[j - 1]), F.U, e - st, Z, Vv[j] - Vv[j - 1], neg(F.D), m, tint, ao, st + ou, Vv[j - 1]); st = null; }; for (let i = 1; i < U.length; i++) { const x = (U[i] + U[i - 1]) / 2, y = (Vv[j] + Vv[j - 1]) / 2; if (hs.some(q => x > q[0] && x < q[0] + q[2] && y > q[1] && y < q[1] + q[3])) flush(U[i - 1]); else if (st == null) st = U[i - 1]; } flush(u1); }
      for (const [u, v, w, hh, d = .22] of hs) { plane(F.at(u, v), F.D, d, Z, hh, F.U, m, tint, ao * .7, 0, v); plane(F.at(u + w, v), F.D, d, Z, hh, neg(F.U), m, tint, ao * .8, 0, v); plane(F.at(u, v + hh), F.U, w, F.D, d, [0, 0, -1], m, tint, ao * .5, u); plane(F.at(u, v), F.U, w, F.D, d, Z, m, tint, ao, u); } };
    const WARM = [1, .66, .34], AMB = [1, .52, .20], CRE = [1, .84, .60], COOL = [.70, .90, 1], GRN = [.74, 1, .80], ROSE = [1, .56, .46], mul = (c, k) => c.map(v => v * k), BLK = [.10, .11, .12], IRON = [.17, .18, .19];
    /* 窗：lit 是亮度（0 黑），half 只亮一扇，cu 屋里是哪一间。框、窗台、水渍、防盗窗都是真的伸出来或陷进去 */
    const win = (F, [u, v, w, hh, d = .22], o = {}) => { const c = o.c || WARM, L = o.lit || 0, fm = o.fm || [.30, .24, .20], n = o.n || 2, g = Math.floor(o.cu || 0), q = SB(g); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, on = o.half ? (i === (o.half > 1 ? 1 : 0) ? L : L * .10) : L; sheet(O, F, u + w * a, u + w * b, v, v + hh, d + .02, 1, MT.room, [mix(q[0], q[2], a), q[1], mix(q[0], q[2], b), q[3]], 0, on ? mul(c, on) : [.035, .05, .065]); }
      const fb = .055, fo = d - .035; for (let i = 0; i <= n; i++) { const x = clamp(u + w * i / n - fb / 2, u, u + w - fb); box(F, x, x + fb, v, v + hh, fo, d, MT.plas, fm); } for (const y of [0, o.t || .68, 1]) { const a = clamp(v + hh * y - fb / 2, v, v + hh - fb); box(F, u, u + w, a, a + fb, fo + .01, d, MT.plas, fm); } sheet(T, F, u, u + w, v, v + hh, d - .02, 2, 0);
      if (!o.ns) box(F, u - .08, u + w + .08, v - .09, v, -.10, .02, o.sm || MT.conc, [.55, .54, .5]); if (L > .2) light(F.at(u + w / 2, v + hh * .55, d * .6), c, L * w * hh * (o.half ? .55 : 1.0), neg(F.D), 7);
      if (o.drip !== 0) sheet(T, F, u - .1, u + w + .1, v - (o.drip || 1.3), v - .08, -.012, 3, MT.spot, SB(0)); if (o.cage) { const e = -.42; sheet(T, F, u - .1, u + w + .1, v - .1, v + hh + .1, e, 3, MT.wire, SB(1), [.6, .6, .58]); const S = fr(F.at(u - .1, v - .1), F.D, F.U); sheet(T, S, e, 0, 0, hh + .2, 0, 3, MT.wire, SB(1), [.6, .6, .58]); box(F, u - .1, u + w + .1, v - .14, v - .09, e, 0, MT.flat, IRON); } if (o.shut) for (const k of [0, 1]) { const x = k ? u + w : u - .5; box(F, x + .02, x + .48, v, v + hh, -.06, -.01, MT.wood, o.shut); } };
    /* 店：st 1 开着、.5 半拉、0 关着。back 是店里那面墙（四家选一），灯放在里头，照亮门洞、台阶和对面 */
    const shop = (F, u, w, hh, o) => { const c = o.c || WARM, L = o.st ? o.lit || 1 : 0, D = o.d || 1.7, hs = [u, o.v || .14, w, hh, .3], v = hs[1], q = HF((o.k || 0) % 2), m = (o.k || 0) > 1 ? MT.shB : MT.shA; if (L) { sheet(O, F, u, u + w, v, v + hh, D, 1, m, q, 0, mul(c, L * 1.0)); const a = [.62, .58, .52]; plane(F.at(u, v, .3), F.D, D - .3, Z, hh, F.U, MT.plas, a); { const S = fr(F.at(u + w, v, .3), F.D, neg(F.U)); S.D = F.U; sheet(O, S, 0, D - .3, 0, hh, 0, 1, m, [.02, q[1], .52, q[3]], 0, mul(c, L * .95)); } plane(F.at(u, v + hh, .3), F.U, w, F.D, D - .3, [0, 0, -1], MT.plas, a); plane(F.at(u, v, .3), F.U, w, F.D, D - .3, Z, MT.tile, [.4, .36, .32]);
        light(F.at(u + w / 2, v + hh * .82, D * .55), c, L * 2.6, null, 3.2); light(F.at(u + w / 2, v + hh * .5 * (o.st < 1 ? .5 : 1), -.05), c, L * w * (o.st < 1 ? 1.4 : 2.6), neg(F.D), 11); const p = F.at(u + w / 2, 0, -.5); SG.push({x: p[0], y: p[1], z: 1.4 * (o.st < 1 ? .5 : 1), h: 1.6, c, I: L * (o.st < 1 ? .16 : .30), fl: 1}); }
      if (o.st < 1) { const b = v + hh * o.st, q = [u, u + w]; plane(F.at(u, b, .10), F.U, w, Z, v + hh - b, neg(F.D), MT.roll, o.rt || GREY, 1); if (o.st) box(F, u, u + w, b - .06, b, .06, .13, MT.flat, BLK); else sheet(T, F, u + w * .1, u + w * .7, v, v + 1.0, .09, 3, MT.spot, SB(2)); } box(F, u - .05, u + w + .05, v + hh, v + hh + .30, -.16, .05, MT.roll, o.bx || [.4, .4, .4]);
      if (o.gl && o.st === 1) { for (const x of o.gl) box(F, u + w * x - .03, u + w * x + .03, v, v + hh, .06, .13, MT.flat, BLK); box(F, u, u + w, v + hh * .78, v + hh * .78 + .05, .06, .13, MT.flat, BLK); sheet(T, F, u, u + w, v, v + hh, .10, 2, 0); } box(F, u - .1, u + w + .1, 0, v, -.32, .3, MT.conc, [.5, .5, .48]); };
    /* 零碎 */
    const ac = (F, u, v, w = .82) => { box(F, u, u + w, v, v + .56, -.40, -.06, MT.plas, [.56, .56, .52]); sheet(O, F, u, u + w, v, v + .56, -.405, 0, MT.part, SB(0)); const S = fr(F.at(u - .004, v, -.40), F.D, F.U); sheet(O, S, 0, .34, 0, .56, 0, 0, MT.plas, [.1, .1, .3, .4], [.5, .5, .47]); for (const x of [.08, w - .12]) box(F, u + x, u + x + .04, v - .06, v, -.42, 0, MT.flat, IRON); sheet(T, F, u, u + w, v - 1.5, v, -.012, 3, MT.spot, SB(3)); }, pipe = (F, u, v0, v1, k = .09, t = [.42, .42, .40]) => { box(F, u, u + k, v0, v1, -k - .04, -.03, MT.plas, t); for (let v = v0 + .9; v < v1; v += 2.2) box(F, u - .03, u + k + .03, v, v + .05, -k - .06, 0, MT.flat, IRON); };
    const awn = (F, u0, u1, v, out, c, dr = .45, m = MT.roll, leg = 1) => { const p = F.at(u0, v, 0), q = ad(mul(F.D, -out), Z, -dr), l = Math.hypot(out, dr), e = q.map(x => x / l), n = [F.D[0] * dr / l, F.D[1] * dr / l, -out / l]; plane(p, F.U, u1 - u0, e, l, n, m, c, 1); box(F, u0, u1, v - dr - .16, v - dr, -out - .02, -out + .01, m, c); if (leg) for (const u of [u0 + .06, u1 - .1]) box(F, u, u + .03, v - dr - .04, v - dr, -out, 0, MT.flat, IRON); };
    const rail = (F, u0, u1, v, out, hh = .95, t = [.5, .5, .5], q = 0) => { const n = Math.max(1, Math.round((u1 - u0) / 1)); for (let i = 0; i < n; i++) sheet(T, F, mix(u0, u1, i / n), mix(u0, u1, (i + 1) / n), v, v + hh, -out, 3, MT.wire, SB(q), t); const S = fr(F.at(u0, v), F.D, F.U); sheet(T, S, -out, 0, 0, hh, 0, 3, MT.wire, SB(q), t); }, slab = (F, u0, u1, v, out, m, t) => box(F, u0, u1, v - .16, v, -out, 0, m, t);
    const wash = (F, u, v, out = 1.5) => { const S = fr(F.at(u, v), F.D, F.U); box(F, u, u + .03, v, v + .03, -out, 0, MT.wood, [.6, .56, .5]); sheet(T, S, -out + .1, -.25, -.95, .04, .01, 3, MT.wire, SB(3), [.6, .6, .6]); };
    /* 灯泡：一个小罩子，照亮身边的墙，自己是一团光 */
    const bulb = (F, u, v, out, c, I, o = {}) => { box(F, u - .02, u + .02, v + .12, v + .16, -out, 0, MT.flat, BLK); box(F, u - .13, u + .13, v + .03, v + .13, -out - .13, -out + .13, MT.flat, BLK); quad(O, [[-.05, -.05], [.05, -.05], [.05, .05], [-.05, .05]].map(q => { const p = F.at(u, v, -out); return [p[0] + q[0], p[1] - .02, p[2] + q[1]]; }), [0, -1, 0], [0, 0, 0, 0].map(() => uvc(MT.flat, 0, 0)), 1, GREY, mul(ad(c, [1, 1, 1], .5), 1.3), 1); const p = F.at(u, v, -out); light(p, c, I, null, o.far || 5.5); GL.push({x: p[0], y: p[1] - .1, z: p[2], r: o.r || .55, c, I: o.g || .55}); if (!o.ng) SG.push({x: p[0], y: p[1], z: p[2], h: .3, c, I: .22 * I, fl: 1}); };
    /* 横着伸出来的招牌，朝着来的人：霓虹（全街三处）或者小灯箱 */
    const sign = (F, u, v, w, i, c, gap = .18, I = 1) => { const p = F.at(u, v + w / 2, -gap - w / 2), x0 = p[0] - w / 2, q = SB(i); box(F, u, u + .04, v + w * .92, v + w * .92 + .05, -gap - w, 0, MT.flat, IRON); box(F, u, u + .04, v + w * .06, v + w * .06 + .05, -gap - w * .6, 0, MT.flat, IRON); quad(T, [[x0, p[1] - .03, v], [x0 + w, p[1] - .03, v], [x0 + w, p[1] - .03, v + w], [x0, p[1] - .03, v + w]], [0, -1, 0], [uvc(MT.neon, q[0], q[1]), uvc(MT.neon, q[2], q[1]), uvc(MT.neon, q[2], q[3]), uvc(MT.neon, q[0], q[3])], 4, GREY, mul(c, I), 1); light(p, c, 1.1 * I, null, 5); SG.push({x: p[0], y: p[1], z: p[2], h: w, c, I: .36 * I}); };
    const lbox = (F, u, v, w, i, c, k = .8) => { const p = F.at(u, v, -.12 - w), x0 = Math.min(p[0], F.at(u, v, -.12)[0]), q = SB(i); box(F, u, u + .16, v, v + w, -.12 - w, -.12, MT.flat, IRON); box(F, u + .05, u + .1, v + w * .7, v + w * .7 + .05, -.12, 0, MT.flat, IRON); quad(O, [[x0, p[1] - .02, v], [x0 + w, p[1] - .02, v], [x0 + w, p[1] - .02, v + w], [x0, p[1] - .02, v + w]], [0, -1, 0], [uvc(MT.part, q[0], q[1]), uvc(MT.part, q[2], q[1]), uvc(MT.part, q[2], q[3]), uvc(MT.part, q[0], q[3])], 1, GREY, mul(c, k), 1); light([p[0], p[1] - .1, v + w / 2], c, .35, [0, -1, 0], 4); };
    const patch = (F, u, v, w, hh, i, t) => sheet(T, F, u, u + w, v, v + hh, -.011, 3, MT.spot, SB(i), t);

    /* ===== 左 ===== */
    { /* 一：带阳台的老公房，六层，外墙涂料起皮 */ const F = front(-1, -35.1, -29.5, 2.75, 2.45), t = [.50, .54, .47], hs = [], W = []; for (let f = 1; f < 6; f++) { const z = f * 2.85 + .2; W.push([[.75, z + .1, 1.5, 1.95, .2], f, 0], [[3.6, z + .75, 1.2, 1.35, .2], f, 1]); } W.forEach(q => hs.push(q[0])); hs.push([.5, .14, 2.6, 2.4, .3], [3.75, .1, 1.05, 2.15, .45]); wall(F, 0, F.w, 0, 17.6, hs, MT.plas, t);
      const L = {1: [0, .9], 2: [.75, 0], 3: [0, .55], 4: [1, .7], 5: [0, 0]}, cs = [AMB, CRE, GRN, WARM, COOL]; for (const [q, f, k] of W) { const l = L[f][k]; win(F, q, {lit: l, c: cs[(f * 2 + k) % 5], cu: (f + k * 2) % 4, n: k ? 2 : 3, half: f === 4 && k ? 2 : 0, cage: k && f < 4, ns: !k, drip: k ? 1.2 : 0}); }
      for (let f = 1; f < 6; f++) { const z = f * 2.85 + .3; slab(F, .45, 2.65, z, .95, MT.conc, [.52, .52, .48]); if (f % 2) { box(F, .45, 2.65, z, z + .9, -.95, -.87, MT.plas, [.46, .50, .44]); box(F, .45, .53, z, z + .9, -.9, 0, MT.plas, [.46, .50, .44]); } else rail(F, .45, 2.65, z, .95); if (f !== 3) wash(F, [1.0, 1.9, 1.3, 2.2, 1.1][f - 1], z + 2.2, 1.45); } /* 三楼把阳台封了 */ { const z = 8.85; sheet(T, F, .45, 2.65, z + .9, z + 2.4, -.94, 2, 0); for (const u of [.45, 1.15, 1.9, 2.6]) box(F, u, u + .05, z + .9, z + 2.4, -.95, -.9, MT.roll, [.6, .6, .6]); box(F, .4, 2.7, z + 2.4, z + 2.5, -1.02, 0, MT.roll, GREY); }
      shop(F, .5, 2.6, 2.4, {st: 0, rt: [.42, .50, .56]}); box(F, 3.75, 4.8, .1, 2.25, .42, .5, MT.wood, [.36, .40, .34]); bulb(F, 4.3, 2.55, .32, GRN, .8); ac(F, 2.75, 6.2); ac(F, 4.7, 9.2, .75); pipe(F, 3.2, 0, 17.6); box(F, -.1, F.w + .1, 17.3, 17.75, -.25, .1, MT.conc, [.5, .5, .47]); }
    { /* 二：石库门，青砖，黑漆门，石头门框和三角门头，低 */ const F = front(-1, -29.5, -23.2, 3.35, 2.95), t = [.46, .49, .52], st = [.60, .57, .50], c = 3.5; const H1 = 6.7, wn = [[.7, 4.0, 1.05, 1.6, .24], [c - .55, 4.0, 1.1, 1.75, .24], [5.0, 4.0, .95, 1.6, .24], [.75, 1.3, .9, 1.2, .24]]; wall(F, 0, F.w, 0, H1, [...wn, [c - .75, .3, 1.5, 2.65, .42]], MT.grey, t);
      win(F, wn[0], {lit: .85, c: AMB, cu: 2, shut: [.44, .24, .18]}); win(F, wn[1], {lit: 0, cu: 1, shut: [.44, .24, .18]}); win(F, wn[2], {lit: .8, half: 1, c: CRE, cu: 0, shut: [.44, .24, .18]}); win(F, wn[3], {lit: 0, cage: 1});
      sheet(O, F, c - .75, c + .75, .3, 2.95, .40, 0, MT.part, SB(1), [.62, .56, .54]); for (const u of [c - 1.08, c + .75]) { box(F, u, u + .33, 0, 3.0, -.16, .1, MT.wash, st); box(F, u - .05, u + .38, 0, .35, -.22, .1, MT.wash, st); } box(F, c - 1.2, c + 1.2, 2.95, 3.28, -.22, .1, MT.wash, st); box(F, c - 1.3, c + 1.3, 3.28, 3.38, -.34, .05, MT.wash, st); { const p = [F.at(c - 1.25, 3.38, -.20), F.at(c + 1.25, 3.38, -.20), F.at(c, 4.0, -.20), F.at(c, 4.0, -.20)]; quad(O, p, neg(F.D), [[0, 0], [1, 0], [.5, .4], [.5, .4]].map(q => uvc(MT.wash, ...q)), 0, st, [0, 0, 0], 1); } for (let i = 0; i < 2; i++) box(F, c - 1.1 + i * .12, c + 1.1 - i * .12, i * .15, .15 + i * .15, -.72 + i * .3, .3, MT.wash, st);
      for (const z of [3.55, 6.1]) box(F, 0, F.w, z, z + .16, -.05, .02, MT.red, [.62, .5, .46]); /* 山墙一级一级高上去 */ for (const [a, b, z] of [[1.7, 5.3, 7.4], [2.4, 4.6, 8.0], [2.9, 4.1, 8.4]]) { wall(F, a, b, z - .75, z, [], MT.grey, t); box(F, a - .08, b + .08, z, z + .1, -.12, .12, MT.roof, [.6, .6, .6]); } for (const [a, b] of [[-.1, 1.7], [5.3, F.w]]) { awn(F, a, b, 7.05, .62, [.6, .62, .64], .42, MT.roof); }
      bulb(F, c + 1.45, 3.2, .42, AMB, 1.5, {far: 6}); patch(F, 1.9, .3, .9, 1.1, 1, [.6, .58, .55]); patch(F, 5.2, 0, 1.1, 1.2, 2); pipe(F, 5.95, 0, 6.6, .08, [.34, .36, .36]); box(F, 5.0, 5.5, .1, .95, -.32, 0, MT.wood, [.34, .42, .4]); }
    { /* 三：窄的玻璃门面，四层，黑铁框，朝人的那面是邻居拆掉后露出来的旧墙 */ const F = front(-1, -23.2, -19.4, 2.2, 2.2), E_ = endw(F), wn = [[.5, 9.6, .62, .8, .2], [2.1, 8.6, .8, 1.1, .2]]; wall(E_, 0, 5, 0, 13.6, wn, MT.plas, [.50, .46, .42], 1, .7); win(E_, wn[0], {lit: .75, c: GRN, cu: 3, n: 1}); win(E_, wn[1], {lit: 0, cage: 1}); patch(E_, .1, 5.2, 1.7, 1.6, 1, [.36, .35, .33]); patch(E_, 1.0, 10.6, 1.4, 3, 3); ac(E_, .25, 7.6); pipe(E_, 1.62, 0, 13.6, .1, [.36, .38, .38]);
      box(F, 0, .16, 0, 13.6, 0, .3, MT.flat, BLK); box(F, F.w - .16, F.w, 0, 13.6, 0, .3, MT.flat, BLK); for (const z of [3.3, 6.5, 9.7, 12.9]) box(F, 0, F.w, z, z + .34, -.04, .3, MT.flat, BLK); [[3.64, COOL, .0], [6.84, CRE, .85], [10.04, COOL, .25]].forEach(([z, c, l], i) => { win(F, [.16, z, F.w - .32, 2.86, .12], {lit: l, c, cu: [1, 1, 2][i], n: 3, t: .82, ns: 1, drip: 0, fm: [.16, .17, .18]}); }); shop(F, .2, F.w - .4, 3.0, {st: 1, k: 3, c: COOL, lit: .95, gl: [.36, .70], v: .1, d: 1.0, bx: BLK}); wall(F, 0, F.w, 13.24, 13.9, [], MT.flat, BLK); sign(F, .1, 4.3, 1.25, 1, [.16, .86, .80], .10); }
    { /* 四：骑楼，水刷石，底下一条廊，柱子落在街边 */ const F = front(-1, -19.4, -11.7, 2.75, 2.35), t = [.58, .54, .46], n = 3, bw = F.w / n, wn = [], K = Object.assign(fr(F.at(0, 0, 2.3), F.U, F.D), {w: F.w, s: -1}); for (let i = 0; i < n; i++) for (const z of [4.7, 8.0]) wn.push([i * bw + .62, z, bw - 1.24, 2.1, .24]); wall(F, 0, F.w, 3.65, 11.2, wn, MT.wash, t); wn.forEach((q, i) => win(F, q, {lit: [.9, 0, 0, .7, .65, .0][i], half: i === 4 ? 1 : 0, c: [CRE, WARM, WARM, ROSE, AMB, WARM][i], cu: [0, 1, 2, 2, 1, 0][i], shut: [.26, .40, .36], t: .72}));
      for (let i = 0; i <= n; i++) { const u = clamp(i * bw - .26, 0, F.w - .52); box(F, u, u + .52, 0, 3.65, 0, .5, MT.wash, t); box(F, u - .07, u + .59, 0, .45, -.07, .55, MT.wash, mul(t, .8)); box(F, u - .07, u + .59, 3.0, 3.18, -.07, .55, MT.wash, t); if (i < n) for (const [k, e] of [[.26, .42], [.68, .22], [1.0, .1]]) for (const m of [0, 1]) { const a = m ? (i + 1) * bw - .26 - k + .0 : i * bw + .26, b = m ? (i + 1) * bw - .26 : i * bw + .26 + k; box(F, a, b, 3.65 - e, 3.66, 0, .4, MT.wash, t); } }
      plane(F.at(0, 3.62, 0), F.U, F.w, F.D, 2.3, [0, 0, -1], MT.plas, [.5, .46, .4], .5); wall(K, 0, F.w, 0, 3.65, [[.5, .14, 2.1, 2.5, .3], [3.1, .14, 1.7, 2.5, .3], [5.4, .14, 1.9, 2.4, .3]], MT.red, [.5, .46, .44], .5); shop(K, .5, 2.1, 2.5, {st: .5, c: WARM, k: 2, lit: 1}); shop(K, 3.1, 1.7, 2.5, {st: 0, rt: [.36, .44, .38]}); shop(K, 5.4, 1.9, 2.4, {st: 1, c: AMB, k: 0, lit: .95});
      for (const [i, c] of [[0, AMB], [2, ROSE]]) { const p = F.at(i * bw + bw / 2, 0, .9); bulb(Object.assign(fr(F.at(0, 0, 2.3), F.U, F.D), {}), i * bw + bw / 2, 2.75, 1.4, c, 1.5, {far: 4.5, ng: i, r: .7}); } for (const z of [3.65, 7.25, 10.7]) box(F, 0, F.w, z, z + .2, -.16, .02, MT.wash, t); slab(F, bw + .2, 2 * bw - .2, 7.85, .7, MT.wash, t); rail(F, bw + .2, 2 * bw - .2, 7.85, .7, .9, [.4, .44, .44]); for (const [a, b, z] of [[.9, 6.8, 11.7], [2.6, 5.1, 12.4]]) { wall(F, a, b, z - .6, z, [], MT.wash, t); box(F, a - .1, b + .1, z, z + .12, -.14, .1, MT.wash, t); } }
    { /* 五：木板楼，二层挑出来，一排格子窗 */ const F = front(-1, -11.7, -5.2, 3.0, 2.75), t = [.52, .40, .34], G2 = Object.assign(fr(F.at(0, 0, -.5), F.U, F.D), {w: F.w, s: -1}); const wn = []; for (let i = 0; i < 5; i++) wn.push([.35 + i * 1.2, 3.75, 1.0, 1.35, .12]); wall(G2, 0, F.w, 3.0, 5.7, wn, MT.wood, t); wn.forEach((q, i) => win(G2, q, {lit: [.9, .75, 0, .95, 0][i], half: i === 1 ? 2 : 0, c: AMB, cu: [0, 2, 1, 0, 3][i], n: 3, t: .5, ns: 1, drip: 0, fm: [.30, .17, .12]})); plane(G2.at(0, 3.0, 0), F.U, F.w, F.D, .5, [0, 0, -1], MT.wood, t, .5); plane(G2.at(0, 3, 0), F.D, .6, Z, 2.7, neg(F.U), MT.wood, t); for (let u = .1; u < F.w; u += 1.2) box(F, u, u + .12, 2.72, 3.0, -.5, 0, MT.wood, [.36, .26, .22]);
      wall(F, 0, F.w, 0, 3.0, [[.4, .14, 1.9, 2.3, .2], [3.0, .14, 1.0, 2.2, .3], [4.6, .9, 1.4, 1.3, .2]], MT.wood, mul(t, .8)); shop(F, .4, 1.9, 2.3, {st: 1, c: WARM, k: 1, lit: .8, bx: [.4, .28, .22]}); box(F, 3.0, 4.0, .14, 2.34, .27, .32, MT.wood, [.6, .28, .2]); win(F, [4.6, .9, 1.4, 1.3, .08], {lit: .55, half: 1, c: CRE, cu: 1}); awn(F, -.2, F.w + .1, 6.2, 1.05, [.62, .62, .62], .5, MT.roof); bulb(F, 2.65, 2.45, .35, WARM, 1.8, {ng: 1}); }
    { /* 六：铁皮仓库，高窗，大卷帘门 */ const F = front(-1, -5.2, 5, 3.6, 3.9), E_ = endw(F), hs = []; for (let i = 0; i < 4; i++) hs.push([.8 + i * 2.3, 5.2, 1.6, .9, .15]); wall(E_, 0, 5, 0, 8.4, [], MT.roll, [.44, .52, .54]); wall(F, 0, F.w, 0, 7.6, [...hs, [1.4, .14, 3.4, 3.6, .3]], MT.roll, [.44, .52, .54]); hs.forEach((q, i) => win(F, q, {lit: [0, .7, .7, 0][i], c: GRN, cu: 1, n: 4, drip: .9})); shop(F, 1.4, 3.4, 3.6, {st: 0, rt: [.56, .42, .34]}); bulb(F, 5.5, 3.9, .7, CRE, 3.2, {ng: 1, far: 8, r: .8}); box(F, 0, F.w, 7.5, 7.7, -.2, 0, MT.flat, IRON); }

    /* ===== 右 ===== */ await rest(); id = 1;
    { /* 一：红砖小楼，白石腰线，拱窗，底下一家亮着的店 */ const F = front(1, -35.1, -29.2, 2.35, 2.3), t = [.56, .48, .46], st = [.62, .60, .54], wn = []; for (const z of [4.4, 7.7]) for (const u of [.6, 2.45, 4.3]) wn.push([u, z, 1.0, 1.75, .28]); wall(F, 0, F.w, 0, 10.4, [...wn, [.45, .14, 2.9, 2.6, .3], [4.1, .14, 1.1, 2.5, .4]], MT.red, t); wn.forEach((q, i) => { win(F, q, {lit: [0, .95, .5, .8, 0, 0][i], half: i === 2 ? 1 : 0, c: [WARM, CRE, COOL, AMB, WARM, WARM][i], cu: [0, 1, 3, 2, 0, 1][i], fm: [.62, .60, .54], sm: MT.wash}); const [u, z, w, hh] = q; /* 拱：五块楔子石 */ for (let k = 0; k < 5; k++) { const x = u - .08 + k * (w + .16) / 5, y = z + hh + [0, .08, .12, .08, 0][k]; box(F, x + .01, x + (w + .16) / 5 - .01, y - .06, y + .24, -.06 - (k === 2) * .04, .02, k === 2 ? MT.wash : MT.red, k === 2 ? st : [.72, .55, .5]); } });
      for (const z of [3.45, 6.95, 10.2]) box(F, 0, F.w, z, z + .22, -.14, .02, MT.wash, st); shop(F, .45, 2.9, 2.6, {st: 1, k: 2, c: WARM, lit: 1, gl: [.33, .66]}); awn(F, .3, 3.5, 3.3, 1.05, [.34, .46, .42], .5, MT.plas); box(F, 4.1, 5.2, .14, 2.64, .36, .42, MT.wood, [.28, .40, .38]); for (const [a, b, z] of [[1.4, 4.5, 11.1], [2.2, 3.7, 11.7]]) { wall(F, a, b, z - .7, z, [], MT.red, t); box(F, a - .08, b + .08, z, z + .12, -.14, .1, MT.wash, st); } pipe(F, 3.75, 0, 10.2, .1, [.30, .34, .33]); patch(F, 3.5, 5.0, .7, 1.0, 1, [.62, .5, .46]); }
    { /* 二：正在修，砌块露着，搭着架子和绿网，一盏工作灯 */ const F = front(1, -29.2, -22.7, 3.25, 3.15), t = [.50, .49, .46], hs = []; for (let f = 0; f < 4; f++) for (const u of [.7, 2.7, 4.6]) hs.push([u, f * 3.1 + (f ? .95 : .1), 1.25, f ? 1.55 : 2.3, .3]); wall(F, 0, F.w, 0, 12.2, hs, MT.conc, t); hs.forEach(q => sheet(O, F, q[0], q[0] + q[2], q[1], q[1] + q[3], q[4] + .5, 0, MT.conc, [.1, .1, .5, .7], [.10, .10, .10], 0, .4)); wall(F, 0, 2.3, 12.2, 13.4, [], MT.conc, t); wall(F, 4.4, F.w, 12.2, 12.9, [], MT.conc, t); for (const f of [1, 2, 3, 4]) box(F, 0, F.w, f * 3.1 - .15, f * 3.1 + .12, -.04, .02, MT.plas, [.5, .5, .48]);
      const ti = [.40, .36, .29], o = .95; for (let u = .1; u < F.w; u += 1.55) for (const d of [-o, -.12]) box(F, u, u + .055, 0, 14.4 - (u > 3 ? 1.2 : 0), d, d + .055, MT.flat, ti); for (let z = 1.9; z < 14; z += 1.95) { for (const e of [0, 1.0]) if (z + e < 13.6) box(F, -.2, F.w + .1, z + e, z + e + .045, -o - .05, -o, MT.flat, ti); if (z < 12) box(F, 0, F.w, z - .06, z, -o, -.18, MT.wood, [.62, .50, .38]); for (let u = .1; u < F.w; u += 1.55) box(F, u + .06, u + .10, z - .1, z - .05, -o - .1, 0, MT.flat, ti); } /* 斜撑 */ for (const [u, z] of [[.1, 0], [3.2, 3.9]]) for (let k = 0; k < 8; k++) box(F, u + k * .39, u + k * .39 + .39, z + k * .49, z + k * .49 + .06, -o - .1, -o - .06, MT.flat, ti);
      for (const [a, b, z0, z1] of [[0, 1.65, 7.7, 13.7], [1.65, 3.2, 5.8, 13.4], [3.2, 4.75, 9.7, 12.6], [4.75, F.w, 7.7, 12.6]]) for (let z = z0; z < z1 - .5; z += 2) sheet(T, F, a, b, z, Math.min(z1, z + 2), -o - .07, 3, MT.wire, SB(2), [.6, .62, .58]); { const S = fr(F.at(0, 0, 0), F.D, F.U); for (const z of [7.7, 9.7, 11.7]) sheet(T, S, -o, 0, z, z + 2, 0, 3, MT.wire, SB(2), [.6, .62, .58]); } bulb(F, 2.0, 5.2, .7, [1, .90, .70], 2.6, {far: 7.5, r: .9, g: .8}); box(F, 3.4, 4.6, 0, .5, -.8, -.2, MT.conc, GREY); box(F, 3.6, 4.4, .5, .85, -.75, -.25, MT.red, GREY); }
    { /* 三：平房面馆，条纹雨棚，屋顶上搭了一间铁皮屋 */ const F = front(1, -22.7, -17.3, 2.25, 2.3), E_ = endw(F), t = [.60, .50, .38]; wall(E_, 0, 5, 0, 4.2, [[.35, 1.3, .55, .9, .2]], MT.plas, t); win(E_, [.35, 1.3, .55, .9, .2], {lit: .9, c: AMB, cu: 3, n: 1}); wall(F, 0, F.w, 0, 4.2, [[.4, .14, 3.5, 2.5, .3], [4.35, .14, .8, 2.2, .3]], MT.plas, t); shop(F, .4, 3.5, 2.5, {st: 1, k: 0, c: [1, .74, .44], lit: 1.1}); box(F, 4.35, 5.15, .14, 2.34, .26, .32, MT.wood, [.40, .46, .44]); { const n = 9; for (let i = 0; i < n; i++) awn(F, .2 + i * 3.9 / n, .2 + (i + 1) * 3.9 / n, 3.35, 1.2, i % 2 ? [.72, .68, .60] : [.62, .22, .17], .55, MT.plas, i % 8 === 0); }
      box(F, -.1, F.w, 4.2, 4.4, -.22, 5, MT.conc, [.46, .45, .42]); const P2 = Object.assign(fr(F.at(1.0, 4.4, .7), F.U, F.D), {w: 3.4, s: 1}), wn = [[.5, .8, 1.0, .9, .1], [2.0, .8, .9, .9, .1]]; wall(P2, 0, 3.4, 0, 2.3, wn, MT.roll, [.40, .52, .58]); plane(P2.at(0, 0, 0), F.D, 3, Z, 2.3, neg(F.U), MT.roll, [.40, .52, .58]); win(P2, wn[0], {lit: .8, c: COOL, cu: 3}); win(P2, wn[1], {lit: 0}); awn(P2, -.2, 3.6, 2.5, .45, IRON, .15); box(F, 4.5, 5.3, 4.4, 5.7, .3, 1.1, MT.roll, [.62, .64, .64]); sign(F, .25, 4.75, 1.45, 0, [1, .34, .18], .0); { /* 门口一张矮桌两张凳 */ const tb = (u, d, w, z, c) => { box(F, u, u + w, z - .05, z, d - w, d, MT.wood, c); for (const a of [.03, w - .07]) for (const b of [.03, w - .07]) box(F, u + a, u + a + .04, 0, z - .05, d - b - .04, d - b, MT.flat, [.20, .13, .10]); }; tb(1.3, -.42, .62, .62, [.56, .42, .32]); tb(.75, -.55, .30, .40, [.62, .26, .20]); tb(2.2, -.60, .30, .40, [.62, .26, .20]); } }
    { /* 四：装饰艺术的水刷石大楼，竖线条，转角圆阳台，朝人的山墙褪了色 */ const F = front(1, -17.3, -11.3, 2.75, 2.4), E_ = endw(F), t = [.50, .47, .42], ew = [[.8, 7.4, .7, 1.1, .22], [.8, 10.6, .7, 1.1, .22], [2.4, 9.0, .7, 1.1, .22]]; wall(E_, 0, 5, 0, 16.2, ew, MT.red, [.42, .40, .40], 1, 1); win(E_, ew[0], {lit: 0}); win(E_, ew[1], {lit: .8, c: WARM, cu: 1}); win(E_, ew[2], {lit: 0}); patch(E_, 1.6, 5.4, 2.0, 2.2, 1, [.5, .48, .45]); patch(E_, .0, 12.4, 1.8, 3.6, 3); patch(E_, 2.2, 10.5, 1.6, 4, 0);
      const wn = []; for (let f = 1; f < 5; f++) for (const u of [.75, 2.6, 4.5]) wn.push([u, f * 3.15 + 1.1, u === 2.6 ? 1.1 : .95, 1.7, .26]); wall(F, 0, F.w, 0, 16.2, [...wn, [.5, .14, 2.3, 2.6, .3], [3.6, .14, 1.7, 2.6, .3]], MT.wash, t); wn.forEach((q, i) => win(F, q, {lit: [.0, .8, 0, .7, 0, .9, 0, .6, 0, 0, 0, .5][i], half: i === 3 ? 2 : 0, c: [CRE, WARM, COOL, ROSE][i % 4], cu: i % 4, t: .5, fm: [.22, .26, .26], drip: .8})); shop(F, .5, 2.3, 2.6, {st: .5, k: 1, c: GRN, lit: 1.0, rt: [.52, .48, .44]}); shop(F, 3.6, 1.7, 2.6, {st: 0, rt: [.40, .36, .36]});
      for (const u of [.2, 1.95, 2.2, 3.95, 4.15, 5.7]) box(F, u, u + .16, 3.6, 17.0, -.20, .02, MT.wash, t); for (const [a, b, z] of [[1.8, 4.3, 17.4], [2.4, 3.7, 18.4]]) { wall(F, a, b, z - 1.25, z, [], MT.wash, t); } /* 圆阳台：九折 */ for (const z of [7.2, 10.35]) for (let k = 0; k < 9; k++) { const a = Math.PI * k / 9, b = Math.PI * (k + 1) / 9, X = q => 3.15 - Math.cos(q) * .95, Y = q => -Math.sin(q) * .85, p = F.at(X(a), z - .16, Y(a)), q = F.at(X(b), z - .16, Y(b)), l = Math.hypot(q[0] - p[0], q[1] - p[1]), A = [(q[0] - p[0]) / l, (q[1] - p[1]) / l, 0], n = F.s > 0 ? [-A[1], A[0], 0] : [A[1], -A[0], 0]; plane(p, A, l, Z, .75, n, MT.wash, t); const c = F.at(3.15, z - .16, 0); quad(O, [p, q, c, c], [0, 0, -1], [[0, 0], [.4, 0], [.2, .4], [.2, .4]].map(v => uvc(MT.wash, ...v)), 0, t, [0, 0, 0], .7); } box(F, .1, F.w, 3.35, 3.55, -.75, .02, MT.wash, t); lbox(F, 4.6, 4.1, .62, 3, [.80, .94, .92], .72); }
    { /* 五：贴小瓷砖的楼，防盗窗、空调、蓝玻璃 */ const F = front(1, -11.3, -5.2, 2.3, 2.3), E_ = endw(F), t = [.50, .54, .52]; wall(E_, 0, 5, 0, 13.6, [], MT.tile, t); const wn = []; for (let f = 1; f < 5; f++) for (const u of [.6, 3.4]) wn.push([u, f * 2.75 + .95, 1.7, 1.35, .14]); wall(F, 0, F.w, 0, 13.6, [...wn, [.4, .14, 2.4, 2.5, .3], [3.3, .14, 2.3, 2.5, .3]], MT.tile, t); wn.forEach((q, i) => win(F, q, {lit: [0, .75, .9, 0, 0, .65, .55, 0][i], c: [COOL, GRN, AMB, WARM][i % 4], half: i === 5 ? 1 : 0, cu: (i + 2) % 4, cage: i % 3 !== 2, fm: [.56, .58, .58], drip: 1.1})); [[2.4, 5.0], [2.45, 7.9], [5.1, 6.2], [2.4, 10.4]].forEach(q => ac(F, ...q)); shop(F, .4, 2.4, 2.5, {st: 0, rt: [.46, .52, .54]}); shop(F, 3.3, 2.3, 2.5, {st: 1, k: 3, c: COOL, lit: 1, gl: [.5]}); awn(F, 3.1, 5.8, 3.3, .8, [.36, .44, .56], .3); pipe(F, 3.05, 0, 13.6, .1, [.62, .62, .58]); wall(F, 3.2, 6, 13.6, 14.7, [], MT.tile, t); wash(F, 4.0, 10.9, 1.3); }
    { /* 六：矮院子，抹灰墙，外头一条楼梯，门口一盏灯 */ const F = front(1, -5.2, 5.2, 3.7, 3.9), t = [.56, .52, .44], hs = [[1.2, .14, 1.1, 2.2, .3], [6.2, 3.7, 1.0, 2.0, .3], [2.2, 4.0, 1.2, 1.2, .2], [8, 3.9, 1.2, 1.3, .2]]; wall(F, 0, F.w, 0, 6.6, hs, MT.plas, t); box(F, 1.2, 2.3, .14, 2.34, .26, .3, MT.wood, [.5, .24, .18]); box(F, 6.2, 7.2, 3.7, 5.7, .26, .3, MT.wood, [.34, .4, .38]); win(F, hs[2], {lit: .8, c: AMB, cu: 0}); win(F, hs[3], {lit: 0}); for (let k = 0; k < 14; k++) box(F, 2.8 + k * .25, 3.05 + k * .25, k * .26, k * .26 + .24, -.9, 0, MT.conc, [.5, .5, .47]); box(F, 6.3, 7.6, 3.45, 3.65, -.9, 0, MT.conc, [.5, .5, .47]); rail(F, 6.3, 7.6, 3.65, .9); awn(F, -.1, F.w, 7.1, .7, [.6, .6, .6], .4, MT.roof); bulb(F, 2.55, 2.9, .5, AMB, 3, {ng: 1, far: 8, r: .8}); }
    { /* 灯杆，还在原来那里 */ const F = fr([2.95, 6.9, 0], [0, 1, 0], [1, 0, 0]); box(F, 0, .1, 0, 6.9, -.05, .05, MT.flat, IRON); box(F, 0, .08, 6.78, 6.86, -3.05, .05, MT.flat, IRON); box(F, -.12, .2, 6.6, 6.78, -3.33, -2.81, MT.flat, IRON); }
    /* 拉过街的电线：垂下来一段一段接，两头钉在墙上 */
    for (const [y0, x0, z0, y1, x1, z1, dip] of [[-28.6, -3.3, 6.5, -27.4, 3.2, 8.3, .5], [-24.2, -3.0, 6.3, -20.6, 2.3, 4.9, .45], [-21.0, -2.2, 9.6, -19.6, 3, 7.0, .6], [-21.4, -2.2, 8.2, -16.0, 2.7, 9.3, .5], [-15, -2.5, 7.2, -12.6, 2.5, 8.6, .5], [-9.8, -2.9, 5.6, -10.6, 2.3, 7.0, .35], [-9.2, -2.9, 5.4, -7.6, 2.3, 9.0, .5]]) for (let k = 0; k < 14; k++) { const P = q => [mix(x0, x1, q), mix(y0, y1, q), mix(z0, z1, q) - dip * 4 * q * (1 - q)], a = P(k / 14), b = P((k + 1) / 14); quad(O, [a, b, ad(b, Z, .022), ad(a, Z, .022)], [0, -1, 0], [0, 0, 0, 0].map(() => uvc(MT.roll, .5, .02)), 0, [.1, .1, .1], [0, 0, 0], .5); }

    /* ===== 尽头三栋：横在路上，先朝人平躺在路面上，再掀着立起来。side 是左右位置，hx 是离多远 ===== */
    for (const [x, y, w, H_, f] of [[-4.3, 13, 6.4, 15, 1], [4.9, 16, 6.8, 21, 2], [.35, 30, 2.7, 34, 0]]) { id = B.length; B.push({side: x, hx: y, y0: y, y1: y + 3, H: H_, far: f}); const F = Object.assign(fr([-w / 2, 0, 0], [1, 0, 0], [0, 1, 0]), {w, s: 1}), S = x < 0 ? fr([w / 2, 0, 0], [0, 1, 0], [-1, 0, 0]) : fr([-w / 2, 0, 0], [0, 1, 0], [1, 0, 0]), m = [MT.tile, MT.red, MT.wash][f], t = [[.44, .48, .50], [.50, .43, .41], [.46, .44, .40]][f], hs = [], o = []; const fl = Math.floor((H_ - 3.4) / 3), n = [2, 4, 5][f];
      for (let k = 0; k < fl; k++) for (let i = 0; i < n; i++) { const g = w / n, q = f === 1 ? [i * g + .35, 3.8 + k * 3, g - .7, 1.7, .25] : f === 2 ? [i * g + .28, 3.7 + k * 3, g - .56, 1.3, .25] : [i * g + .4, 3.5 + k * 3, g - .8, 2.2, .25]; hs.push(q); o.push({lit: R() < [.34, .46, .36][f] ? r(.5, 1) : 0, half: R() < .25 ? 1 + (R() < .5) : 0, c: [WARM, AMB, CRE, COOL, GRN][Math.floor(r(0, 5))], cu: r(0, 4), drip: 0, ns: 1}); } wall(F, 0, w, 0, H_, hs, m, t); hs.forEach((q, i) => win(F, q, o[i])); plane(S.o, S.U, 3, Z, H_, neg(S.D), m, t);
      if (f === 1) { for (let k = 0; k < fl; k += 2) { slab(F, .2, 3.0, 3.6 + k * 3, .8, MT.conc, t); rail(F, .2, 3.0, 3.6 + k * 3, .8); } box(F, 3.6, 5.2, H_, H_ + 1.6, .5, 2, MT.wood, [.4, .36, .32]); for (const u of [3.7, 5.0]) box(F, u, u + .1, H_ - .1, H_ + .5, .4, .5, MT.flat, IRON); } if (f === 2) { for (let i = 0; i <= n; i++) box(F, clamp(i * w / n - .12, 0, w - .24), clamp(i * w / n + .12, .24, w), 3.2, H_ + .5, -.25, 0, m, t); wall(F, 1.4, 5.4, H_, H_ + 1.8, [], m, t); wall(F, 2.6, 4.2, H_ + 1.8, H_ + 3.2, [], m, t); } if (f === 0) { box(F, .9, 1.8, H_, H_ + 2.4, .6, 1.5, m, t); box(F, 1.3, 1.4, H_ + 2.4, H_ + 6, 1, 1.1, MT.flat, IRON); } box(F, -.15, w + .15, H_ - .4, H_, -.2, .2, m, t); }

    await rest(); /* 分几口气算完，票夹那边不卡 */
    /* 灯光：每个角上算一次，写死在里面，画的时候不再算 */
    /* 透的从远到近画 */ const Q = []; for (let i = 0; i < T.length; i += 90) Q.push([T[i + 6] > 1.5 ? 99 + T[i + 1] : (T[i + 1] + T[i + 16] + T[i + 31]) / 3, i]); Q.sort((a, b) => b[0] - a[0] || a[1] - b[1]); const all = O.concat(...Q.map(q => T.slice(q[1], q[1] + 90))), V = new Float32Array(all), ST = 15; T.length = O.length = 0; for (let i = 0; i < V.length; i += ST) { if (i && i % (ST * 9000) === 0) await rest(); const ty = V[i + 9]; if (ty !== 0 && ty !== 3) continue; const g = V[i + 6]; let a = 0, b = 0, c = 0; for (const l of LT) { if (g > 1.5 || l.id > 1.5) { if (l.id !== g) continue; } const x = l.p[0] - V[i], y = l.p[1] - V[i + 1], z = l.p[2] - V[i + 2], d2 = x * x + y * y + z * z; if (d2 > l.far * l.far) continue; const d = Math.sqrt(d2) + 1e-4, cs = (x * V[i + 3] + y * V[i + 4] + z * V[i + 5]) / d; let k = ty === 3 ? .3 + .5 * Math.abs(cs) : Math.max(0, cs * .92 + .08); if (l.dir) k *= Math.max(0, -(x * l.dir[0] + y * l.dir[1] + z * l.dir[2]) / d * .9 + .1); k *= l.I / (d2 + .22) * Math.pow(1 - d / l.far, 1); a += l.c[0] * k; b += l.c[1] * k; c += l.c[2] * k; } const m = 1.9, q = m / (1 + Math.max(a, b, c) * .5); V[i + 11] = a * q; V[i + 12] = b * q; V[i + 13] = c * q; }
    SG.sort((a, b) => b.I - a.I); SG.length = Math.min(10, SG.length); return {V, B, SG, GL};
  }

  /* ---------- 一块画布：前后两段各开一块 ---------- */
  const open = (W, HH, dpr) => { const cv = h('canvas', {class: 'inc', width: Math.round(W * dpr), height: Math.round(HH * dpr), 'aria-hidden': 'true'}), gl = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: true, depth: true, stencil: false}); gl.getExtension('OES_standard_derivatives'); return {cv, gl, G: {}, dpr, W, HH}; };
  async function compile(K, ks, M) {
    const {gl, G} = K, sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }; for (const k of ks) { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, S[k][0])); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, S[k][1])); AT[k].forEach((n, i) => gl.bindAttribLocation(p, i, 'a' + i)); gl.linkProgram(p); G[k] = {p, u: {}}; } await rest();
    for (const k of ks) { const g = G[k]; if (!gl.getProgramParameter(g.p, gl.LINK_STATUS)) throw Error(k + ' ' + gl.getProgramInfoLog(g.p) + gl.getAttachedShaders(g.p).map(s => gl.getShaderInfoLog(s)).join()); const n = gl.getProgramParameter(g.p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(g.p, i).name; g.u[a.replace('[0]', '')] = gl.getUniformLocation(g.p, a); } }
    const buf = K.buf = a => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); return b; }, full = buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); for (const k of ks) if (AT[k].length === 1) { G[k].b = full; G[k].n = 4; G[k].m = gl.TRIANGLE_STRIP; }
    const own = (k, a, m = gl.TRIANGLES) => { if (!G[k]) return; G[k].b = buf(a); G[k].n = a.length / AT[k].reduce((s, q) => s + q, 0); G[k].m = m; }; K.own = own; own('bld', M.V); if (G.rai) { const r = rng(9), a = []; for (let i = 0; i < 520; i++) { const q = [r(), r(), r(), r()]; for (const c of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) a.push(...q, ...c); } own('rai', new Float32Array(a)); }
    if (G.pag) { const a = [], X = 56, Y = 30; for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) a.push((i + u) / X * 2 - 1, (j + v) / Y * 2 - 1); own('pag', new Float32Array(a)); }
    let cur = null; K.use = k => { const g = G[k]; if (cur === g) return g.u; cur = g; gl.useProgram(g.p); gl.bindBuffer(gl.ARRAY_BUFFER, g.b); const a = AT[k], st = a.reduce((s, q) => s + q, 0) * 4; let o = 0; for (let i = 0; i < 4; i++) if (a[i]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, a[i], gl.FLOAT, false, st, o); o += a[i] * 4; } else gl.disableVertexAttribArray(i); return g.u; }; K.run = k => gl.drawArrays(G[k].m, 0, G[k].n);
    K.tex = (s, mip) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s); for (const q of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, q, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (mip) gl.generateMipmap(gl.TEXTURE_2D); if (mip > 1) { const x = gl.getExtension('EXT_texture_filter_anisotropic'); x && gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(mip, gl.getParameter(x.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); } return t; };
    const hf = {}; K.half = k => { if (hf[k]) return hf[k]; const w = Math.round(K.cv.width * k), hh = Math.round(K.cv.height * k), t = gl.createTexture(), f = gl.createFramebuffer(), d = gl.createRenderbuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, hh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const q of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, q, gl.CLAMP_TO_EDGE); for (const q of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, q, gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, hh); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return hf[k] = {t, f, w, h: hh}; };
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.viewport(0, 0, K.cv.width, K.cv.height); gl.clearColor(0, 0, 0, 0); for (const k of ks) { K.use(k); gl.drawArrays(gl.TRIANGLES, 0, 3); await rest(); } gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); return K;
  }

  /* 尽头三栋在第 t 毫秒：转到几度、窗亮没亮。先沉一下再起，立稳时过一点头再回来；两边的楼一直站着、亮着 */
  const riseAt = (t, b) => { if (b.far == null) return 0; const q = clamp((t - TT.rise - b.far * TT.step) / TT.stand, 0, 1.5); if (q >= 1.5) return 0; if (q < 1) return (1 - (q < .45 ? 2.2 * q * q : 1 - Math.pow((1 - q) / .55, 2) * .5545)) * -1.56; return .045 * Math.sin((q - 1) / .5 * Math.PI) * (1 - (q - 1) / .5); }, litAt = (t, b) => { if (b.far == null) return 1; const q = t - TT.rise - b.far * TT.step - TT.stand * .80; return q < 0 ? 0 : q < 50 ? .7 : q < 90 ? .2 : sm(90, 300, q) * .8 + .2; };
  /* 三档清晰度：倒影按几分之一画、雨留几成 */
  const LOW = [[.5, 1], [.35, .6], [.25, .35]], G_RAIN = 520;
  const BU = new Float32Array(20), SU = new Float32Array(40), SK = new Float32Array(30);
  /* 前后两段画同一条街用的那几笔 */
  function town(K, M, c) {
    const {gl, use, run, cv} = K, {e, P, G, N, t, n, col, y0, st} = c, set = k => { const z = use(k); z.uE && gl.uniform3f(z.uE, ...e); z.uP && gl.uniform4f(z.uP, ...P); z.uBg && gl.uniform3f(z.uBg, ...col.bg); z.uLt && gl.uniform3f(z.uLt, ...LV); z.uG && gl.uniform4f(z.uG, ...G); z.uN && gl.uniform1f(z.uN, N); z.uFo && gl.uniform1f(z.uFo, c.fog); z.uC1 && (gl.uniform3f(z.uC1, ...col.ac), gl.uniform3f(z.uC2, ...col.ac2), gl.uniform3f(z.uC3, 1, .42, .76)); return z; }; K.set = set;
    M.B.forEach((b, i) => BU.set([b.side, b.hx, riseAt(t, b), litAt(t, b)], i * 4)); let z;
    gl.depthMask(false); set('sky'); run('sky'); gl.depthMask(true);
    const seen = st > .001; if (seen) { /* 倒影先画在一张小的上，再照着石板的高低抖着铺回来 */ const F = K.half(LOW[c.q || 0][0]); { gl.bindFramebuffer(gl.FRAMEBUFFER, F.f); gl.viewport(0, 0, F.w, F.h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); } z = set('bld'); gl.uniform4fv(z.uB, BU); gl.uniform1f(z.uCut, y0); gl.uniform1f(z.uMi, -1); gl.bindTexture(gl.TEXTURE_2D, K.at); run('bld'); { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); set('cpy'); gl.bindTexture(gl.TEXTURE_2D, F.t); gl.depthMask(false); run('cpy'); gl.depthMask(true); } }
    z = set('gnd'); gl.uniform1f(z.uY0, y0); gl.uniform2f(z.uSc, cv.width, cv.height); gl.uniform1f(z.uSt, st); M.SG.forEach((s, i) => { SU.set([s.x, s.y, s.z, s.I], i * 4); SK.set(s.c, i * 3); }); gl.uniform4fv(z.uS, SU); gl.uniform3fv(z.uSk, SK); c.floor(z); run('gnd');
    if (seen) { z = set('bld'); gl.uniform1f(z.uMi, 1); gl.bindTexture(gl.TEXTURE_2D, K.at); run('bld'); }
    gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); if (seen) { const puff = (s, rx, rz, k) => { if (s.y < e[1] + .4 || s.y < y0) return; z = set('glo'); gl.uniform4f(z.uO, s.x, s.y - .1, s.z, 0); gl.uniform2f(z.uR, rx, rz); gl.uniform3f(z.uC, s.c[0] * k, s.c[1] * k, s.c[2] * k); run('glo'); }; M.SG.forEach(s => s.fl || puff(s, 1.5, 1.5, .20)); M.GL.forEach(s => puff(s, s.r, s.r, s.I)); }
    c.lamp && c.lamp(set); z = set('rai'); gl.uniform1f(z.uT, n / 1000 % 997); gl.uniform1f(z.uY0, y0); gl.uniform1f(z.uW, c.rain); gl.uniform1f(z.uSl, c.slant || 0); gl.uniform2f(z.uPx, 1 / cv.width, c.f * K.dpr); if (c.rain > .01) gl.drawArrays(gl.TRIANGLES, 0, Math.round(G_RAIN * LOW[c.q || 0][1]) * 6); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(true); return set;
  }

  /* ---------- 重活都在 prep ---------- */
  let kit = null; const tier = () => DREAM.q || (navigator.deviceMemory && navigator.deviceMemory <= 4 ? 1 : 0);
  const prep = T => { const W = ph().offsetWidth, HH = ph().offsetHeight, id = [T.id, T.name, T.cover, T.pal, W, HH].join(); if (kit && kit.id === id && !kit.used) return kit.p; if (kit && !kit.used) kit.free(); const me = kit = {id, used: 0, idle: 0, K: [], free() { clearInterval(this.tm); this.K.forEach(K => { const x = K.gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); K.cv.width = K.cv.height = 1; }); this.K = []; if (kit === this) kit = null; }};
    me.tm = setInterval(() => { if (me.K.some(K => K.cv.isConnected)) { me.seen = 1; return; } if (me.used ? me.seen : !document.querySelector('.wlt') && ++me.idle > 3) me.free(); }, 700); me.p = make(T, W, HH, me); me.p.catch(e => { console.error('in-cyber', e); me.free(); }); return me.p; };
  async function make(T, W, HH, me) {
    const tk = FIN.hand().ticket, dpr = clamp(devicePixelRatio || 1, 1, 2), card = [...document.querySelectorAll('.wlt-c')].pop(), M = await street(); const [mats, face, dice, peng] = await Promise.all([paintMat(), MORPH.face(T, tk.w, tk.h, Math.max(2, dpr), false, card && {card}), load(DIR + 'dice.webp'), load('pet/idle.webp')]);
    const A = open(W, HH, dpr), B = open(W, HH, dpr); me.K.push(A, B); await compile(A, ['sky', 'bld', 'gnd', 'rai', 'glo', 'pag', 'lef', 'cpy', 'flo'], M); await rest(); await compile(B, ['sky', 'bld', 'gnd', 'rai', 'glo', 'con', 'pic', 'dye', 'cpy'], M);
    /* 便宜手机用小一半的料 */ const mt = tier() ? h('canvas', {width: 1024, height: 1024}) : mats; mt === mats || mt.getContext('2d').drawImage(mats, 0, 0, 1024, 1024); A.at = A.tex(mt, mt === mats ? 8 : 2); await rest(); B.at = B.tex(mt, mt === mats ? 8 : 2); await rest(); A.face = A.tex(face); const pet = h('canvas', {width: 560, height: 560}); peng && PET.blit(pet.getContext('2d'), peng, 0); B.pet = B.tex(pet); B.dice = dice && B.tex(dice, 1); const Q = {A, B, M, W, HH, tk, dpr, pet, peng, tris: M.V.length / 45}, g = [.5, .5, .5]; await rest();
    /* 街、路灯、阿蓬都先在票夹底下画一格：第一次画要现编，留到交接时会卡一下 */ back(Q, {n: 0, drift: 0, idle: 0, q: tier()}, {bg: g, ink: g, ac: g, ac2: g, lit: g}, T)(TT.stride); return Q;
  }

  const leaf = (K, hw, top, bot) => { const V = [], f = (p, uv, ty, s) => { for (const k of [0, 1, 2, 0, 2, 3]) V.push(...p[k], ...uv[k], ty, s); }; for (const s of [-1, 1]) { const x0 = s < 0 ? -hw : 0, x1 = s < 0 ? 0 : hw, u0 = s < 0 ? 0 : .5, u1 = s < 0 ? .5 : 1; f([[x0, top, 0], [x1, top, 0], [x1, bot, 0], [x0, bot, 0]], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], 0, s); f([[0, top, 0], [0, bot, 0], [0, bot, -DP], [0, top, -DP]], [[DP, 0], [DP, 1], [DP, 1], [DP, 0]], 1, s); } for (const [y, t] of [[top, 2], [bot, 3]]) f([[-hw, y, 0], [hw, y, 0], [hw, y, -DP], [-hw, y, -DP]], [[DP, 0], [DP, 1], [DP, 1], [DP, 0]], t, 0); for (const [a, b] of [[top - 400, top], [bot, bot + 400]]) f([[-hw * 2, a, 0], [hw * 2, a, 0], [hw * 2, b, 0], [-hw * 2, b, 0]], [[0, 0], [1, 0], [1, 1], [0, 1]], 4, 0); K.own('lef', new Float32Array(V)); };
  const leaves = (K, F, K4, W4, aa, page) => { const {gl} = K, z = K.set('lef'); gl.uniform4f(z.uF, ...F); gl.uniform4f(z.uK, ...K4); gl.uniform4f(z.uW, ...W4); gl.uniform1f(z.uAa, aa); gl.bindTexture(gl.TEXTURE_2D, K.face); gl.drawArrays(gl.TRIANGLES, 24, page ? 12 : 24); for (const o of [6, 18, 0, 12]) gl.drawArrays(gl.TRIANGLES, o, 6); };

  /* ---------- 走的路：前后两段共用一条，只跟屏幕大小和票的位置有关。返回眼睛的 y ---------- */
  const DOOR = {glow: .50, siz: .34, night: .95, clear: 10, rain: .9, fog: .011} /* 站在门口看巷子的光、雾、雨：前半一直是它，后半从它起步 */;
  function path(Q) {
    const {W, HH, tk, dpr} = Q, F0 = 603 * Math.max(.72, HH / 844), sn = v => Math.round(v * dpr) / dpr, top = sn(tk.y) - HH / 2, bot = top + sn(tk.h), pm = bot / EYE /* 一米多少像素：票底正好踩在地上 */, D0 = F0 / pm, y0 = -DW + DP / pm;
    const out = Math.min(-2 * top / HH, 2 * bot / HH, 224 / W) * D0 - DP / pm - .01 /* 离门这么近，门框四边（连厚度）刚好全部出画 */;
    const near = t => { const q = clamp((t - 760) / (TT.door - 760), 0, 1); return mix(D0, NEAR, q * q * (1.6 - .6 * q)); }, Y0 = -DW - NEAR + .18, walk = t => Y0 * Math.pow(1 - Math.pow(clamp((t - TT.back) / (TT.rest - TT.back), 0, 1), 1.9), 2.9);
    /* 迈出门：先匀着加快，到 JOIN 门框正好出完；再从那一刻的位置、速度、快慢变化，接到走近那段的位置、速度、快慢变化上 */
    const a = TT.pass, b = JOIN, e = TT.stride, d = (f, t) => (f(t + 1) - f(t - 1)) / 2, S = b - a, L = e - b, p0 = -DW - near(a), v0 = -d(near, a), p1 = -DW - out, acc = 2 * (p1 - p0 - v0 * S) / S / S, v1 = v0 + acc * S, p2 = walk(e), v2 = d(walk, e), a2 = walk(e + 1) - 2 * walk(e) + walk(e - 1);
    const h_ = p2 - p1 - v1 * L - acc * L * L / 2, hv = (v2 - v1 - acc * L) * L, ha = (a2 - acc) * L * L, k3 = 10 * h_ - 4 * hv + ha / 2, k4 = -15 * h_ + 7 * hv - ha, k5 = 6 * h_ - 3 * hv + ha / 2;
    return {F0, top, bot, pm, D0, y0, out, at(t) { if (t <= a) return -DW - near(t); if (t <= b) { const x = t - a; return p0 + v0 * x + acc * x * x / 2; } if (t < e) { const x = t - b, u = x / L; return p1 + v1 * x + acc * x * x / 2 + u * u * u * (k3 + u * (k4 + u * k5)); } return walk(t); }};
  }

  /* ---------- 前半段：票夹页，到门框全部出画为止。只知道票夹里有什么 ---------- */
  function front(Q, c, w, col) {
    const {A, M, W, HH, tk, dpr} = Q, {gl, cv} = A, {F0, top, bot, pm, D0, y0, out, at} = path(Q), tw = Math.round(tk.w * dpr) / dpr, hw = tw / 2;
    /* 页上的几小块：两张卡从票夹那块画布里裁，标题和按钮照样写一遍 */
    const bit = (x, y, ww, hh, f) => { const k = h('canvas', {width: Math.round(ww * dpr), height: Math.round(hh * dpr)}), g = k.getContext('2d'); g.scale(dpr, dpr); f(g); return {r: [x - W / 2, y - HH / 2, ww, hh], t: A.tex(k)}; }, deck = w.el.querySelector('.wlt-gl'), ui = getComputedStyle(ph()).getPropertyValue('--ui') || 'sans-serif', gp = Math.ceil((W - tw) / 2), kk = deck.width / W;
    const side = x => ({...bit(x, tk.y - 14, gp, tk.h + 28, g => g.drawImage(deck, x * kk, (tk.y - 14) * kk, gp * kk, (tk.h + 28) * kk, 0, 0, gp, tk.h + 28)), a: [1.0, 1.1], sh: 30});
    const go = c.hand.start, bits = [side(0), side(W - gp), {...bit(8, 92, 74, 52, g => { g.font = `700 23px ${ui}`; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText('票夹', 8, 26); }), a: [1.6, 0], sh: 34}, {...bit(go.x - 4, go.y - 4, go.w + 8, go.h + 8, g => { g.fillStyle = '#fff'; g.beginPath(); g.arc(31, 31, 27, Math.PI / 2, Math.PI * 1.5); g.arc(go.w - 23, 31, 27, -Math.PI / 2, Math.PI / 2); g.fill(); g.font = `700 16px ${ui}`; g.fillStyle = '#111'; g.textBaseline = 'middle'; g.textAlign = 'center'; try { g.letterSpacing = '1.92px'; } catch (e) {} g.fillText(w.go.textContent, 4 + go.w / 2 + 1, 32); }), a: [1.5, .5], sh: 46}];
    /* 两扇门：正面一张、朝缝的一条厚边；再加门洞上下两条 */
    leaf(A, hw, top, bot);
    const gapAt = t => t < TT.open ? 1.7 * sm(0, TT.open, t) + .25 * sm(0, 90, t) : 1.95 + 110 * Math.pow(sm(TT.open - 60, 1980, t), 1.25), pow = keys([[0, 0], [70, .35], [130, .2], [TT.open, 1, E.out2], [1300, 1.2], [2100, 1.3]]);
    return t => { gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (t < 1) return; const g = gapAt(t), D = -DW - at(t), I = pow(t), e = [0, -DW - D, EYE], P = [2 * F0 / W, 2 * F0 / HH, 0, 0], F = [g, pm, EYE, -DW]; let z;
      town(A, M, {e, P, f: F0, G: [DOOR.glow, mix(.24, DOOR.siz, sm(500, 2000, t)), DOOR.night, D + DOOR.clear], N: 0, t, n: c.n, q: c.q, col, y0, st: 1, rain: DOOR.rain * sm(250, 800, t), fog: DOOR.fog, floor(z) { gl.uniform1f(z.neon, 0); gl.uniform3f(z.ac, ...col.ac); gl.uniform3f(z.ac2, ...col.ac2); gl.uniform3f(z.ink, ...col.ink); gl.uniform3f(z.lit, ...col.lit); gl.uniform1f(z.pool, 0); gl.uniform1f(z.uDa, 0); gl.uniform1f(z.uF0, F0); gl.uniform4f(z.uD1, 0, 0, .001, 0); gl.uniform4f(z.uD2, 0, 0, .001, 0); gl.uniform2f(z.p1, 0, 999); gl.uniform2f(z.p2, 0, 999); }}); if (D <= out) return; /* 门框全部出画了，只剩巷子 */
        const K4 = [hw, top, bot, tk.r], W4 = [g, I, mix(1, .50, sm(0, 400, t)), 1], pg = (r, m, tx, o) => { z = A.set('pag'); gl.uniform4f(z.uQ, ...r); gl.uniform4f(z.uK, ...K4); gl.uniform4f(z.uF, ...F); gl.uniform4f(z.uW, ...W4); gl.uniform4f(z.uM, ...m); gl.uniform3f(z.uO, ...(o || [0, 0, 0])); gl.uniform2f(z.uTi, o ? o[3] : 0, o ? o[4] : 0); gl.uniform1f(z.uLf, o ? 1 : 0); tx && gl.bindTexture(gl.TEXTURE_2D, tx); A.run('pag'); };
        /* 每样东西被推到哪：[左右, 上下, 离页面多高, 里侧翘起来多少, 上沿翘起来多少] */
        const lift = sm(2, 30, g), mv = [[-g * .10, 0, 1, 20 * lift, 0], [g * .10, 0, 1, -20 * lift, 0], [-g * .10, -g * .30, 1, 0, 0], [0, g * .34, 1, 0, 26 * lift]];
        const shade = i => { const b = bits[i], q = b.sh + 6, m = mv[i]; pg([b.r[0] - q, b.r[1] - q, b.r[2] + 2 * q, b.r[3] + 2 * q], [2, b.sh, q, q], b.t, [m[0], m[1], .5, 0, 0]); }, put = i => { const b = bits[i]; pg(b.r, [1, b.a[0], b.a[1], 0], b.t, mv[i]); };
        pg([-W / 2 - 60, -HH / 2 - 40, W + 120, HH + 80], [0, 0, 0, 0], A.face); gl.disable(gl.DEPTH_TEST); shade(2); shade(3); put(2); put(3); leaves(A, F, K4, W4, dpr * D0 / D, 1); shade(0); shade(1); put(0); put(1);
      z = A.use('flo'); gl.uniform3f(z.uLt, ...LV); const s = D0 / D; gl.uniform2f(z.uHf, W / 2, HH / 2); gl.uniform4f(z.uD, g * s, top * s, bot * s, I * (1 - .55 * sm(600, 1500, t))); gl.uniform1f(z.uZ, 1.1 * (1 - sm(400, 900, t))); A.run('flo'); gl.enable(gl.DEPTH_TEST); };
  }

  /* ---------- 后半段：游戏页，从 JOIN 那一格开始，落在掷骰那一屏。不知道票夹里有什么 ---------- */
  function back(Q, c, col, T) {
    const {B, M, W, HH, dpr} = Q, {gl} = B, {F0, y0, at: walk} = path(Q), hz = 200 + (HH - 350) * .1, dF = 9.6 * F0 / (200 + (HH - 350) * .4 - hz), dD = 9.6 * F0 / (200 + (HH - 350) * .93 - hz), PU = 186 * clamp(HH / 844, .62, 1.05) * dF / F0, px = -W * dF / F0 * .1, rd = dF - 5, rx = W * rd / F0 * .25, nw = {default: [1, 1], yellow: [.7, .6], red: [.7, .7], blue: [.4, .8], white: [.18, .2]}[T.pal] || [1, 1]; let pk = -1, set0 = null;
    /* 走过去：接着门口的速度，越走越快，最后稳稳停住。等骰子的时候从 HOLD 那一点接着往前飘，放行以后把剩下的路走完 */
    const TH = HOLD * MS, YH = walk(TH);
    const camAt = (t, dr) => !dr ? walk(t) : t <= TH ? walk(t) + dr * sm(JOIN, TH, t) : (YH + dr) * walk(t - 260 * (1 - Math.exp((TH - t) / 260)) * (1 - sm(TH + 300, TT.rest - 100, t))) / YH; /* 重新迈步也是慢慢快起来 */
    return (t, live0) => { gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); let z;
      if (t >= TT.melt[1]) return; const stg = typeof STAGE === 'object' && STAGE.g3 && t > LAND * MS && DICE.cur ? STAGE.g3.u : null, y = camAt(t, c.drift), far = clamp(-y / DW, 0, 1), k = sm(JOIN, TT.stride, t) /* 从门口那份光、雾、雨慢慢换成街里的 */, on = sm(JOIN, JOIN + 380, t) /* 街里的灯和灯下的阿蓬从雾里显出来 */, end = 1 - sm(.0, .26, far), kd = stg && DICE.cur.die, ka = kd && kd.at(), /* 真的那一屏镜头还在往下落定，差几个像素就跟几个像素 */ sag = ka ? (ka.y - hz - (9.6 - kd.pos.y) * F0 / dD) * sm(LAND * MS + 150, TT.rest - 60, t) : 0, cy = (HH / 2 - hz) * (1 - sm(0, .92, far)) - sag, bob = k * .016 * Math.sin(y * .42) * sm(.02, .2, far) * sm(1, .8, far), e = [0, y, EYE + bob], P = [2 * F0 / W, 2 * F0 / HH, 2 * cy / HH, 0], glow = mix(DOOR.glow, mix(.46, .0, end), k), siz = mix(.20, DOOR.siz, sm(.3, 1, far)), lam = sm(.03, .22, far) * on;
      const set = town(B, M, {e, P, f: F0, G: [glow, siz, mix(DOOR.night, 1 - .3 * end, k), mix(-DW - y + DOOR.clear, 5, k)], N: end, t, n: c.n, q: c.q, col, y0, st: sm(0, .17, far), rain: mix(DOOR.rain, sm(.02, .20, far) * mix(.8, 1.5, sm(.5, 1, far)), k), slant: k * .75 * sm(.25, .85, far), fog: mix(DOOR.fog, .026, k), floor(z) { const v2 = (l, a) => gl.uniform2f(l, a[0], a[1]); v2(z.p1, stg ? [stg.p1.value.x, stg.p1.value.y] : [0, -130 - dD]); v2(z.p2, stg ? [stg.p2.value.x, stg.p2.value.y] : [px, -130 - dF]); gl.uniform3f(z.dc, ...(stg ? stg.dc.value.toArray() : [0, 0, 0])); gl.uniform4f(z.uD1, 0, -130 - dD, Math.max(.001, 2.05 * on), .035 * on); gl.uniform4f(z.uD2, rx, -130 - rd, Math.max(.001, 2.747 * on), .81 * on); gl.uniform1f(z.neon, nw[0] * on); gl.uniform1f(z.wet, nw[1]); gl.uniform1f(z.pool, .22 * on); gl.uniform1f(z.uDa, stg ? stg.da.value : 0); gl.uniform1f(z.uF0, F0); gl.uniform3f(z.ac, ...col.ac); gl.uniform3f(z.ac2, ...col.ac2); gl.uniform3f(z.ink, ...col.ink); gl.uniform3f(z.lit, ...col.lit); },
        /* 灯：杆在右边，手臂伸到阿蓬头顶，走到跟前自己就出了画面 */
        lamp(set) { if (lam < .01) return; const ly = dF * U + .4, lx = px * U + .3; let z = set('con'); gl.uniform4f(z.uO, lx, ly, 6.5, 0); gl.uniform2f(z.uR, .16, 2.3); gl.uniform3f(z.uC, .40 * lam, .34 * lam, .23 * lam); B.run('con'); z = set('glo'); gl.uniform4f(z.uO, lx, ly, 6.5, 0); gl.uniform2f(z.uR, 1.5, 1.2); gl.uniform3f(z.uC, .95 * lam, .80 * lam, .58 * lam); B.run('glo'); }});
      /* 真的那一屏在底下打开时，骰子会从上面掉下来。这边它一直在地上，所以趁盖着先让它落稳，圈也收掉；露出来时两边是同一颗 */
      if (stg) { const K = kd; if (K && K !== set0) { set0 = K; for (let i = 0; i < 40; i++) K.step(.05); } stg.rp.value.forEach(q => { q.z = -1; }); }
      /* 阿蓬和两颗骰子 */ if (on <= 0) return;
      const n = c.n, ph0 = (t - LAND * MS) * .012 + c.idle * (t < TH ? 1 : 1 - sm(TH, LAND * MS - 60, t)) /* 真的那只在 LAND 从第 0 帧开始动，这边提前对好拍 */, k0 = (Math.floor(ph0) % 62 + 62) % 62, k1 = k0 >= 32 ? 62 - k0 : k0, lv = t > LAND * MS && DICE.cur && DICE.cur.a && DICE.cur.a.cv; gl.bindTexture(gl.TEXTURE_2D, B.pet); if (lv) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, lv); pk = -1; } else if (pk !== k1 && Q.peng) { pk = k1; const x = Q.pet.getContext('2d'); x.clearRect(0, 0, 560, 560); PET.blit(x, Q.peng, k1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, Q.pet); }
      const flat = (t_, r_, d_, z_, w2, hh, uv, m) => { z = set('pic'); gl.uniform4f(z.uO, r_ * U, d_ * U, z_ * U, m === 2 ? -1 : 1); gl.uniform2f(z.uR, w2 * U, hh * U); gl.uniform4f(z.uC, ...uv); gl.uniform4f(z.uM, m, .34 * nw[1], 1 - end, n / 1000 % 900); gl.uniform1f(z.uOn, on); gl.bindTexture(gl.TEXTURE_2D, t_); B.run('pic'); }, ds = 1 - 3.65 * (.0708 - 1 / dD) /* 图是在 14 米那么近取的；矮屏上它站得远，看着扁一点 */, pz = ka ? mix(1, DICE.cur.g3.petBox().h / (.98 * PU * F0 / dF), sm(LAND * MS + 150, TT.rest - 60, t)) : 1, PH = 560 / 330 * PU * pz, PW = PH, dn = -FT * PU * pz; gl.disable(gl.DEPTH_TEST);
      flat(B.pet, px, dF, dn, PW, PH, [0, 0, 1, 1], 2); if (B.dice) flat(B.dice, rx + 0.0518, rd, -0.3565, 5.4132, 4.9331, [480 / 1024, 2 / 512, 329 / 1024, 300 / 512], 0); flat(B.pet, px, dF, dn, PW, PH, [0, 0, 1, 1], 0);
      { const D = stg && DICE.cur.dye && DICE.cur.dye.U, live = D && D.k2.value > .01, c1 = live ? D.c1.value.toArray() : [.498, .902, 1], c2 = live ? D.c2.value.toArray() : c1, w = sm(LAND * MS + 150, TT.rest - 60, t), kk = (a, b) => live ? mix(a, b, w) : a; z = set('dye'); gl.uniform4f(z.uO, px * U, dF * U, dn * U, 1); gl.uniform2f(z.uR, PW * U, PH * U); gl.uniform3f(z.p1, 0, dD, 1.629); gl.uniform3f(z.p2, rx, rd, 2.183); gl.uniform3f(z.c1, ...c1); gl.uniform3f(z.c2, ...c2); gl.uniform3f(z.uKk, kk(.15, D && D.k1.value), kk(1.59, D && D.k2.value), kk(.26, D && D.amb.value)); gl.uniform1f(z.uOn, on); gl.bindTexture(gl.TEXTURE_2D, B.pet); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); B.run('dye'); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
      if (B.dice) flat(B.dice, .0332, dD, -.7043 + 2.25 * (1 - ds), 3.953, 4.3705 * ds, [2 / 1024, 2 / 512, 458 / 1024, 506 / 512], 0);
      gl.enable(gl.DEPTH_TEST); };
  }

  DREAM.of['in-cyber'] = {ms: MS, land: LAND, hold: HOLD, join: JOIN, prep,
    /* 小程序和 App：盖布揭开 ms 毫秒以后该画第几毫秒。从停着的 JOIN 那一格慢慢迈步，约半秒回到原来的速度，不窜 */
    resume: ms => JOIN + Math.max(0, ms) - 260 * (1 - Math.exp(-Math.max(0, ms) / 260)),
    async build(root, T, c, w) {
    const Q = await prep(T); kit.used = 1; w.around = () => 0; root.append(Q.B.cv, Q.A.cv); const cs = getComputedStyle(root), v = n => rgb(cs.getPropertyValue('--' + n)), col = {bg: v('bg'), ink: v('ink'), ac: v('acc'), ac2: v('acc2')}; col.lit = col.ink.map((x, i) => x + (col.ac2[i] - x) * .3);
    const X = {hand: c.hand, n: 0, drift: 0, idle: 0, q: tier()}, A = front(Q, X, w, col), B = back(Q, X, col, T); let ln = 0, ext = 0, hid = null, op = 1, wn = 0, wt = 0, pn = 0, bad = 0;
    /* 镜头停稳以后、它开口以前，这 150 毫秒里，和底下真的那一屏重合着，这一层自己让开 */
    const paint = t => { X.t = t; const a = t < JOIN; if (a !== hid) { hid = a; Q.A.cv.style.visibility = a ? '' : 'hidden'; Q.B.cv.style.visibility = a ? 'hidden' : ''; } const o = 1 - sm(TT.melt[0], TT.melt[1], t); if (o !== op) Q.B.cv.style.opacity = op = o; a ? A(t) : B(t); };
    /* 掉帧就先降倒影和雨，一档一档降，不再升回去；截图时不管 */
    const pace = n => { if (FIN.clk != null || DREAM.q != null) return; const d = n - pn; pn = n; if (d < 5 || d > 200) return; bad = d > 20 ? bad + 1 : Math.max(0, bad - .5); if (bad > 6 && X.q < 2) { X.q++; bad = -6; } };
    /* 等骰子：每秒飘一米多，先收住脚再匀着飘，到第 8 秒停下 */
    const float = ms => { const s = Math.min(ms, 8000) / 1000; return 7 * (1 - Math.exp(-s / .28)) + 1.5 * s - s * s * 1.5 / 16; };
    /* 公用层在 LAND 停 500 毫秒：自己的钟接着走 */
    const clock = (u, n) => { if (Math.abs(u - LAND) < 1e-6) { if (!ln) ln = n; ext = Math.max(ext, Math.min(EXT, n - ln)); } else if (u > LAND) ext = EXT; else { ln = 0; ext = 0; } return u * MS + ext; };
    paint(0); return {frame(u, n) { X.n = n; pace(n); paint(clock(u, n)); }, wait(n) { if (wn) wt += Math.min(50, n - wn); wn = n; X.drift = float(wt); X.idle = (wt * .012 + 31) % 62 - 31; }, paint(t, n) { X.n = n || 0; paint(t); }, 
      /* 交接那一格，返回一块画布，小程序和 App 换页时当盖布。after 为真用后半画，和前半画的一样；雨的钟记在 cv.n，后半从这个数接着走 */
      cover(after, n = X.n) { const K = after ? Q.B : Q.A, o = X.n, cv = h('canvas', {width: K.cv.width, height: K.cv.height}); X.n = n; (after ? B : A)(JOIN); cv.getContext('2d').drawImage(K.cv, 0, 0); cv.n = n; X.n = o; paint(X.t); return cv; }, get q() { return X.q; }, get t() { return X.t; }};
  }};
}

/* 徽章，和从纸上揭起来放大看。BADGE.face(T, st, px) → 画布；LIFT.open({from, make, name, facts}) */
const BADGE = {}, LIFT = {};

/* 能翻的护照。BOOK2.show(T)：一整屏 */
const BOOK2 = {show(T) { clearLayers(); setLook(S.fam, S.pal); screen('bk-scr'); }};

/* 纪念卡。KCARD.show(T)：一整屏；KCARD.make(T) 给出场用 */
const KCARD = {show(T) { clearLayers(); setLook(S.fam, S.pal); screen('kd-scr'); }};

/* 真实地图。RMAP.show(T)：一整屏 */
const RMAP = {show(T) { clearLayers(); setLook(S.fam, S.pal); screen('rm-scr'); }};

/* 看稿用：把很多个时刻画在同一屏上，截一张就全有。【finale 组长】产品里不带
   FIN.sheet({look, pal, step:'out', at:['map:.5','keep:1'], seg:'map', fps:8, range:[0,1], cols:8, size:[390,844], fake, rm})；进游戏 step:'in', at:[0,.5,1] */
FIN.sheet = async o => {
  document.querySelectorAll('.fin-sheet').forEach(e => e.remove()); FIN.kill(); const [w, hh] = o.size || [390, 844], looks = [].concat(o.look || 'paper'), cells = []; FIN.size(w, hh); FIN.fake(o.fake || null); ph().classList.toggle('reduced', !!o.rm);
  const snap = n => { const a = ph(), b = a.cloneNode(true), ca = a.querySelectorAll('canvas'), cb = b.querySelectorAll('canvas'); ca.forEach((c, i) => { if (c.width && c.height && c.getClientRects().length) try { cb[i].getContext('2d').drawImage(c, 0, 0); } catch (e) {} }); b.querySelectorAll('.scr').forEach(e => { if (b.querySelector('.fin-l')) e.remove(); }); b.style.transform = 'none'; b.style.position = 'relative'; cells.push([n, b]); };
  const _out = FIN.out;
  for (const lk of looks) { FIN.out = () => 0; RP.set(0, lk, o.pal || (GAMES[0].pals || {})[lk] || ''); RP.go(o.step === 'in' || o.step === 'wallet' ? 'wallet' : 'out', ''); FIN.out = _out; await sleep(500);
    if (o.step === 'wallet') { await sleep(700); snap('票夹'); continue; }
    if (o.step === 'in') { const T = FIN.trip(), r = h('div', {class: 'fin-l on', 'data-look': T.look, 'data-pal': T.pal}); ph().insertBefore(r, $('.sb', ph())); const wl = await WALLET.make(r, {trip: T}), m = await MORPH.build(r, T, {hand: FIN.hand(), W: w, H: hh, rm: DICE.still()}, wl); await sleep(300); for (const u of o.at || Array.from({length: 16}, (_, i) => i / 15)) { wl.around(FIN.seg(u, 0, .3, FIN.E.out2)); m.frame(u); snap('u ' + u.toFixed(2)); } r.remove(); continue; }
    const run = await _out({still: 1, t: 0}); await sleep(o.wait || 600); const ts = (o.at || []).map(q => { const [k, u] = q.split(':'), p = run.P.find(x => x.k === k); return [k + ' ' + (+u).toFixed(2), p.a + p.ms * u - (+u === 1 ? .2 : 0)]; }); if (o.seg) run.P.filter(p => o.seg === 'all' || o.seg.split(',').includes(p.k)).forEach(p => { const [a, b] = o.range || [0, 1]; for (let t = p.ms * a; t < p.ms * b; t += 1000 / (o.fps || 8)) ts.push([p.k + ' ' + Math.round(t), p.a + t]); }); for (const [n, t] of ts) { run.draw(t); run.draw(t); snap(n); } FIN.kill(); }
  const n = Math.min(o.cols || 8, cells.length), rows = Math.ceil(cells.length / n), k = Math.min((innerWidth - 8) / n / (w + 14), (innerHeight - 8) / rows / (hh + 34)), g = h('div', {class: 'fin-sheet'}); g.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#3a3a3d;overflow:hidden'; document.body.append(g);
  cells.forEach(([t, b], i) => { const q = h('div', {}), l = h('div', {text: t}); q.style.cssText = `position:absolute;left:${(i % n) * (w + 14) * k + 4}px;top:${Math.floor(i / n) * (hh + 34) * k + 4}px;width:${w}px;height:${hh}px;transform:scale(${k});transform-origin:0 0`; l.style.cssText = 'position:absolute;left:0;top:100%;font:500 20px/28px sans-serif;color:#fff'; b.style.width = w + 'px'; b.style.height = hh + 'px'; q.append(b, l); g.append(q); }); await sleep(120); return cells.length;
};

/* 看稿面板：路线、主题、从哪一步看起、指定掷出几、通过/要改、发布者填的那张表。手机里面不归这里管 */
(()=>{
const E=(t,a={},...k)=>{const e=document.createElement(t);for(const x in a)x==='text'?e.textContent=a[x]:x==='on'?e.onclick=a[x]:a[x]!=null&&e.setAttribute(x,a[x]);k.flat().forEach(c=>c&&e.append(c));return e};
const L4=[['stardust','星尘'],['paper','纸本'],['survival','末世'],['cyber','城市']],STEP=[['whole','从头玩'],['q','题目'],['start','开局'],['pic','图片'],['feel','对错'],['zero','归零'],['snd','声音'],['mid','路上'],['side','支线'],['end','结尾'],['fin','这一趟'],['wallet','票夹'],['out','走完'],['draw','抽卡'],['book','护照'],['rmap','真地图']],DS=['in','fly','c'],FR=[['','随机'],['18','掷到 18'],['6','掷到 6']];
const VN={whole:'整局的节奏',q:'题目',start:'开局掷骰和分点',pic:'图片跟着滑',dot:'拉句号',feel:'答对、答错、掉命',zero:'没心了，没体力了',snd:'四套声音',mid:'路上的检定',side:'支线',end:'结尾的检定',fin:'这一趟的记录',wallet:'从票夹进游戏',out:'走完回到票夹',draw:'抽卡',book:'护照',kcard:'纪念卡',rmap:'走过的路',...Object.fromEntries(DS.map(k=>['dream-'+k,'入梦 · '+DREAM.name[k]]))};
let tm=0,ri=GAMES.findIndex(g=>g.id==='9900001'),look='',pal='',step='whole',force='',db=null;const VD={},nq=()=>step==='q'?(QUIZ.VAR.find(v=>v[0]===qk&&qk!=='choice')?'选择 · '+QUIZ.VAR.find(v=>v[0]===qk)[1]:QUIZ.T.find(t=>t[0]===qk)[1]):VN[step];
document.body.classList.add('tw');
const L=E('aside',{class:'twp','aria-label':'路线和步骤'}),R=E('aside',{class:'twp','aria-label':'意见和配置'}),B=E('div',{class:'twb'}),stage=document.querySelector('.stage');stage.prepend(L);stage.append(R);document.body.append(B);
const fit=()=>{const w=innerWidth>1010,k=w?Math.min(1,(innerWidth-32-540-56)/414,(innerHeight-24)/868):Math.min(1,(innerWidth-20)/414,(innerHeight-24-70)/868);document.documentElement.style.setProperty('--fit',Math.max(.3,k))};fitPhone=fit;addEventListener('resize',fit);
const shut=()=>[L,R].forEach(e=>e.classList.remove('open')),X=()=>E('button',{class:'tw-x',text:'收起',on:shut});
const G=()=>GAMES[ri],C=()=>RUNS[G().id],lk0=()=>look||lookKeyOf(G()),id=()=>step==='q'?'join~'+qk+'~'+lk0():'run~'+step,V=()=>VD[id()]||(VD[id()]={st:'',no:'',dirty:false,msg:''});
/* 直接站到某一步：前面的站都算走过，点数给一份普通的 */
let qk='choice',qa_=null,own=null;
const go=(s,f)=>{QUIZ.stop();BUDDY.gone();HEAL.stop();SFX.load(look||lookKeyOf(G()));step=s||step;if(f!=null)force=f;shut();clearTimeout(tm);DICE.cur&&DICE.cur.kill();DICE.force=+force||null;JN.leave&&JN.X()&&JN.leave();document.querySelectorAll('#ph .jn,#ph .rwd,#ph .popw').forEach(e=>e.remove());ph().classList.remove('jn-on','jn-hd');PICK=ri;OVR={style:look||null,pal:pal||null};const g=G(),c=C();S&&(S.run={});const dm=step.startsWith('dream-')?step.slice(6):null;DREAM.pick=dm;FIN.cover=dm?DREAM.cov[DREAM.cv||'']:null;startGame(g);
 if(step==='whole'||step==='wallet'||dm)return paint();if(step==='book'||step==='kcard'||step==='rmap'){S.stops.forEach(t=>{t.done=true});ST().items=['cake','charm','ticket'].map(id=>({id}));S.t0=Date.now()-52*6e4;({book:BOOK2,kcard:KCARD,rmap:RMAP})[step].show(FIN.trip());return paint()}if(step==='draw'){DRAW.show({pics:S.stops.slice(0,3).map(stampPic)});return paint()}S.opened=true;if(step==='start'){showRoute();return paint()}
if(step==='q')return tm=setTimeout(()=>{QUIZ.open(qk,look||lookKeyOf(g),ri,pal,own&&own.k===qk?own.d:null);if(qa_!=null){const a=qa_;qa_=null;QUIZ.play(a)}},60),paint();if(step==='pic'||step==='feel')return see(),paint();if(step==='zero')return zero(),paint();if(step==='snd'){S.run={start:{n:15,ok:true,v:{hp:5,sta:8,luck:2}}};openChapter();return paint()}
 const last=step==='end'||step==='fin'||step==='out',n=last?S.stops.length:c.after;for(let i=0;i<n;i++){const t=S.stops[i];t.done=true;t.result='已完成';S.trace++}S.si=n;S.ci=last?S.route.length-1:S.stops[c.after-1].ci;Object.assign(ST(),{hp:4,sta:4,luck:3});if(step==='out'){S.t0=Date.now()-52*6e4;S.stops.forEach((q,i)=>q.at='2'+(i>4?1:0)+':'+String(i>4?(i-5)*9+4:i*11+9).padStart(2,'0'));ST().items=['cake','charm','ticket'].map(id=>({id}));S.clues=[{t:c.clue||'线索'}]}S._legs={};[1,2].forEach(i=>{S._legs[i]={got:1,done:1}});S.run={start:{n:12,ok:true,v:{hp:3,sta:6,luck:3}}};
 if(step==='side')S.run.mid={n:14,total:20,ok:true};if(last)Object.assign(S.run,{mid:{n:14,total:20,ok:true},side:1});
 if(step==='fin'||step==='out'){FIN.off=step==='fin';S.run.end={n:13,total:21,ok:true};S.ending=RUN.tail(g.chapters.find(x=>x.end),true);S.inEnding=true;finale();FIN.off=0;paint();return}
 openChapter();if(last){tm=setTimeout(()=>leaveChapter(),500)}else tm=setTimeout(()=>{const rd=SCR.querySelector('.rd'),e=rd&&rd.querySelector(step==='mid'?'.dz-dot,.dz-die':'.nx[data-i="-1"]');if(!e)return;const k=rd.getBoundingClientRect().height/rd.clientHeight;rd.scrollTop+=(e.getBoundingClientRect().top-rd.getBoundingClientRect().top)/k-440},350);paint()};
/* 图片：滑到图底下，自己往下走一段给人看；对错：打开这条路线的第一道有对错的题 */
const see=()=>{Object.assign(ST(),{hp:5,sta:8,luck:2});S.run={start:{n:15,ok:true,v:{hp:5,sta:8,luck:2}}};if(step==='pic'){openChapter();tm=setTimeout(()=>{const rd=SCR.querySelector('.rd'),e=rd&&rd.querySelector('.hero');if(!e)return;const k=rd.getBoundingClientRect().height/rd.clientHeight,y=rd.scrollTop+(e.getBoundingClientRect().top-rd.getBoundingClientRect().top)/k,a=Math.max(0,y-rd.clientHeight*.86),b=y-rd.clientHeight*.26;let on=1;['pointerdown','wheel','touchstart'].forEach(n=>rd.addEventListener(n,()=>{on=0},{once:true,passive:true}));rd.scrollTop=a;const t0=performance.now()+500,f=t=>{if(!on||!rd.isConnected)return;const u=Math.max(0,Math.min(1,(t-t0)/3200));rd.scrollTop=a+(b-a)*(u*u*(3-2*u));if(u<1)requestAnimationFrame(f)};requestAnimationFrame(f)},700);return}
 const i=S.stops.findIndex(s=>s.n._jn&&s.n._jn.k!=='story'),q=S.stops[i];for(let j=0;j<i;j++){S.stops[j].done=true;S.stops[j].result='已完成'}S.si=i;S.ci=q.ci;openChapter();tm=setTimeout(()=>{const c=SCR.querySelector('.nx[data-i="'+i+'"]');JN.tell(q,q.n._jn);JN.at();RUN.now=1;tm=setTimeout(()=>{RUN.now=1;JN.start();RUN.now=0},300)},350)};
/* 归零：站在故事里，或者正做着题，把最后一颗心（最后一格体力）用掉 */
let zk='hp';const zero=()=>{if(zk==='hp'){step='feel';see();step='zero';Object.assign(ST(),{hp:1,sta:6,luck:2});let t=0;const w=setInterval(()=>{if(step!=='zero')return clearInterval(w);const x=JN.X();if(x&&x.ph==='play'){clearInterval(w);tm=setTimeout(()=>{S.wrong++},900)}else if(++t>80)clearInterval(w)},150);tm=tm;return}
 S.run={start:{n:15,ok:true,v:{hp:5,sta:8,luck:2}}};Object.assign(ST(),{hp:4,sta:1,luck:2});openChapter();tm=setTimeout(()=>{statAdd('sta',-1,'走累了');HEAL.due('sta')},900)};
const zq=E('div',{class:'tws two'}),zs=()=>zq.replaceChildren(...[['hp','没心了'],['sta','没体力了']].map(([k,n])=>E('button',{class:step==='zero'&&zk===k?'on':'','aria-pressed':zk===k,text:n,on:()=>{zk=k;shut();go('zero')}})));
/* 声音：一样一样点着听 */
const SL=[['grab','拿起骰子'],['die','骰子磕一下'],['slam','数字砸下来'],['crit','掷出 20'],['pass','掷过了'],['fail','没掷过'],['ok','答对'],['ok2','试过才对'],['no','答错'],['lose','心碎了'],['gain','得到一颗'],['rub','手划过去'],['ball','球撞上去'],['full','撞满一颗'],['win','圆满的结局'],['end','有遗憾的结局']],sq=E('div',{class:'twk'}),hear=k=>{SND.music||sndSet('music',true);sndCtx();SFX.load(look||lookKeyOf(G())).then(()=>{if(k==='rub'){let i=0;const w=setInterval(()=>{SFX.rub('try',i>46?0:Math.sin(i/46*Math.PI)*.9);if(++i>47)clearInterval(w)},33);return}if(k==='die')return[0,.24,.4,.5].forEach((a,i)=>{SFX.play('die',{at:a,v:1-i*.22,gap:0});SFX.play('knock',{at:a,v:.4-i*.08,gap:0})});if(k==='ball')return[523,587,659].forEach((f,i)=>{SFX.play('knock',{at:i*.22,v:.7,gap:0});SFX.bell(f,i*.22,.1)});SFX.cue(k)})},sw=E('div',{class:'tws two'}),snds=()=>{sq.replaceChildren(...SL.map(([k,n])=>E('button',{text:n,on:()=>hear(k)})));sw.replaceChildren(...[['开',true],['关',false]].map(([n,v])=>E('button',{class:SND.music===v?'on':'','aria-pressed':SND.music===v,text:n,on:()=>{sndSet('music',v);snds()}})))};
const FK=[['掉一颗心',()=>{if(ST().hp<2)ST().hp=5;S.wrong++}],['剩一颗',()=>{ST().hp=2;S.wrong++}],['一次答对',()=>{const v=ST().luck=2;FEEL.gain('luck',v,v+1)}]],fk=E('div',{class:'tws two'},...FK.map(([n,f])=>E('button',{text:n,on:()=>{shut();if(JN.X())return f();step='feel';go();let t=0;const w=setInterval(()=>{if(JN.X()&&JN.X().ph==='play'){clearInterval(w);f()}else if(++t>80)clearInterval(w)},150)}})));
/* 题目：七种题，选择有两副样子。左边点哪种，手机里马上就是哪种 */
const qt=E('div',{class:'twk'}),qv=E('div',{class:'tws two'}),qp=E('div',{class:'tws two'}),xq=E('div',{},E('h2',{class:'v',text:'玩哪种题'}),qt,qv,qp);
const auto=a=>{shut();const x=JN.X();if(x&&x.ph==='play'&&!x._auto&&x.kind.id===qk){QUIZ.play(a);return}qa_=a;go('q')};
const quiz=()=>{const b=QUIZ.base(qk),o=e=>({class:e?'on':'','aria-pressed':e});qt.replaceChildren(...QUIZ.T.map(([k,n])=>{const z=QUIZ.VAR.some(v=>v[0]===k)?QUIZ.VAR.map(v=>v[0]):[k],s=z.flatMap(q=>L4.map(l=>(VD['join~'+q+'~'+l[0]]||{}).st)).find(Boolean);return E('button',{...o(k===b),on:()=>{qk=k;own=null;go('q');fields()}},n,s&&E('i',{class:s}))}));qv.hidden=b!=='choice';qv.replaceChildren(...QUIZ.VAR.map(([k,n])=>{const s=L4.map(l=>(VD['join~'+k+'~'+l[0]]||{}).st).find(Boolean);return E('button',{...o(k===qk),on:()=>{qk=k;own=null;go('q');fields()}},n,s&&E('i',{class:s}))}));qp.replaceChildren(...(b==='story'?[['看它写完',true]]:[['看答对',true],['看答错',false]]).map(([n,a])=>E('button',{text:n,on:()=>auto(a)})))};
const rs=E('div',{class:'twk'}),dms=E('div',{class:'twk'}),cvs=E('div',{class:'twk'}),ps=E('div',{class:'twk tpal'}),seg=E('div',{class:'twseg'}),st=E('div',{class:'twk'}),fr=E('div',{class:'tws two'});
const xf=E('div',{},E('h2',{class:'v',text:'看反馈'}),fk),xr=E('div',{},E('h2',{class:'v',text:'这一掷'}),fr),xz=E('div',{},E('h2',{class:'v',text:'哪一种'}),zq),xs=E('div',{},E('h2',{class:'v',text:'点着听'}),sq,E('h2',{class:'v',text:'声音'}),sw);
L.append(X(),E('h2',{text:'入梦'}),dms,cvs,E('h2',{text:'从哪儿看'}),st,xq,xf,xz,xs,xr,E('h2',{class:'v',text:'主题'}),seg,ps,E('h2',{class:'v',text:'路线'}),rs);
const nm=E('h2'),ok=E('button',{class:'ok',text:'通过',on:()=>say('ok')}),no=E('button',{class:'change',text:'要改',on:()=>say('change')}),qa=E('button',{class:'ask',text:'有疑问',on:()=>say('ask')}),ta=E('textarea',{id:'note',placeholder:'批注','aria-label':'批注'}),sv=E('button',{class:'sv',text:'保存',on:save}),form=E('div',{class:'twf'}),fh=E('h2',{class:'v'});
R.append(X(),nm,E('div',{class:'tws two'},ok,no,qa),ta,E('div',{class:'tws two'},sv),fh,form);
B.append(E('button',{text:'路线',on:()=>{shut();L.classList.add('open')}}),E('button',{class:'go',text:'再来一次',on:()=>go()}),E('button',{text:'意见',on:()=>{shut();R.classList.add('open')}}));
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.twp,.twb'))shut()});
function say(s){const v=V();v.st=v.st===s?'':s;v.dirty=true;v.msg='';paint()}
ta.oninput=()=>{const v=V();v.no=ta.value;v.dirty=true;v.msg='';foot()};
function save(){const v=V(),d=id();if(!v.dirty)return;if(!db){v.msg='现在存不了，稍后再试';foot();return}const s=v.st,n=v.no;v.msg='保存中';foot();db.collection('reviews').doc(d).set({screen:step==='q'?'题目':'整局',item:d,itemText:nq()+' · '+L4.find(l=>l[0]===lk0())[1],status:s,note:n,route:G().name,updatedAt:new Date().toISOString()}).then(()=>{if(v.st===s&&v.no===n)v.dirty=false;v.msg='已保存';paint()},()=>{v.msg='没存上，再点一次';foot()})}
function foot(){const v=V();sv.disabled=!v.dirty;sv.textContent=v.dirty?(v.msg&&v.msg!=='已保存'?v.msg:'保存'):v.st||v.no?'已保存':'保存'}
/* 三个数：拖一下就看得到小心走和随便走各有多大机会 */
const pc=v=>Math.round(v*100)+'%';
const num=(k,t,a,b,od,o_)=>{const C=()=>o_||RUNS[G().id];const i=E('input',{type:'range',min:a,max:b,step:1,class:'rg','aria-label':t}),n=E('b'),o=E('span'),p=()=>{n.textContent=C()[k];o.textContent=od(C()[k])};i.value=C()[k];i.oninput=()=>{C()[k]=+i.value;p()};p();return E('div',{class:'rn'},E('div',{},E('span',{text:t}),n),i,o)};
const txt=(o,k,t,r)=>{const i=E('textarea',{rows:r||2,maxlength:600});i.value=o[k]||'';i.oninput=()=>{o[k]=i.value};return E('label',{},t,i)};
const QF={order:[['o','几件事，一行一件，按正确的先后',4],['w','连出来的词，1 到 4 个字',1]],spell:[['ans','答案',1],['pool','备选的字，空格隔开',1]],choice:[['o','选项，一行一个，对的前面加 *',4]],image:[],story:[['x','一段一段写。选项写成：- 文字 → 去哪一段',10]],match:[['o','一行一对，写成 左=右',4]],sorting:[['b','分成哪几类，一行一类',2],['o','东西=第几类，一行一个',4]]},QN=[['story','剧情选择'],['spell','选字'],['order','排序'],['match','连线'],['sorting','分类'],['choice','选择'],['image','选图']];
/* 选图：点一下放进题里，再点一下定为答案，再点拿走 */
const PICS=()=>[...new Set([...G().chapters.map(c=>c.img).filter(Boolean),'assets/covers/'+G().id+'.jpg',...((C().q||{}).im||[])])];
const pics=q=>{const b=E('div',{class:'tpx'}),p=()=>b.replaceChildren(...PICS().map(s=>{const i=q.im.indexOf(s);return E('button',{class:i<0?'':i===q.a?'yes':'on','aria-pressed':i>=0,'aria-label':(i<0?'没用':i===q.a?'答案':'选项')+' '+s.split('/').pop(),on:()=>{if(i<0){if(q.im.length<6)q.im.push(s)}else if(i!==q.a)q.a=i;else if(q.im.length>2){q.im.splice(i,1);q.a=0}p()}},E('img',{src:s,alt:'',loading:'lazy'}))}));p();return b};
const DEF={order:{q:'这几件事，哪件在前？',o:'门铃响了\n她把灯关上\n楼下有人喊她\n灯又亮了',w:'开门'},spell:{q:'少了哪两个字？',ans:'回家',pool:'回 家 走 开 等 我 明 天'},story:{q:'',x:'【开头】\n它停下来，回头看你。\n- 跟上去 → 跟上去\n- 叫它回来 → 叫它回来\n\n【跟上去】\n拐过两个弯，它坐在一扇门前。\n\n【叫它回来】\n它跑回来，嘴里多了一片叶子。'},image:{q:'哪一张是它？',im:[],a:0},choice:{q:'它去了哪儿？',o:'*回家了\n还在路上\n没有出门'},match:{q:'谁说了哪一句？',o:'看门的=没见过\n卖花的=往南去了\n船上的=还没开'},sorting:{q:'分开放。',b:'见过\n没见过',o:'门上的星=1\n柜台里的信=2\n窗边的灯=1\n楼上的钟=2'}};
const fill=q=>{if(!q.im||q.im.length<2){q.im=PICS().slice(0,3);q.a=0}return q};
/* 题目：自己写一题，下面是这种题当初参考的图 */
const QV={};const qform=()=>{const k=JN.kinds[qk],b=JN.kinds[QUIZ.base(qk)],fs=k.fields||b.fields||[],mk=k.make||b.make,v=QV[qk]=QV[qk]||Object.fromEntries(fs.map(f=>[f.k,f.value])),box=E('div',{class:'twf'});const one=f=>{if(f.node)return f.node(v,draw);const i=f.type==='lines'?E('textarea',{rows:f.rows||4,maxlength:f.max}):E('input',{class:f.type==='chars'?'big':null,maxlength:f.max,autocomplete:'off'});i.value=v[f.k]||'';i.oninput=()=>{v[f.k]=i.value;if(f.redraw)[...box.children].forEach((n,j)=>{const g=fs[j];if(g&&g.node&&g.of===f.k)n.replaceWith(g.node(v,draw))})};return E('label',{text:f.label},i)},draw=()=>box.replaceChildren(...fs.map(one));draw();
 const rf=[...(k.refs||[]),...(k===b?[]:[])];return[box,E('div',{class:'tws two'},E('button',{class:'sv',text:'试玩这一题',on:()=>{const d=mk&&mk(v);if(!d)return;own={k:qk,d:Object.assign({n:'自己写的一题',h:[],ok:'',no:'再看一眼。'},d)};go('q')}}),own&&E('button',{text:'回到故事里那题',on:()=>{own=null;go('q');fields()}})),rf.length?E('h2',{class:'v',text:'参考'}):null,E('div',{class:'twrf'},rf.map(r=>E('a',{href:r.url,target:'_blank',rel:'noopener'},r.img&&E('img',{src:r.img,alt:r.t,loading:'lazy'}),E('b',{text:r.t}),r.take&&E('span',{text:r.take}))))].filter(Boolean)};
const RW={start:['die','duel','win','stage'],mid:['die','duel','win'],end:['win','duel','stage'],side:['echo'],fin:['echo'],whole:['judge']};const wall=()=>{const a=(RW[step]||[]).flatMap(k=>REFS[k]||[]).sort((x,y)=>!x.img-!y.img);return a.length?[E('h2',{class:'v',text:'参考'}),E('div',{class:'twrf'},a.map(r=>E('a',{href:r.url,target:'_blank',rel:'noopener'},r.img&&E('img',{src:r.img,alt:'',loading:'lazy'}),E('b',{text:r.t}),E('span',{text:r.take}))))]:[]};
function fields(){fh.textContent=step==='q'?'自己写一题':'发布者填这些';if(step==='q')return form.replaceChildren(...qform());const c=C(),q=c.q=c.q||{k:'choice',...DEF.choice};
 const kids=[num('need','开局要掷到',5,20,n=>'一上来就过 '+pc(RUN.odds(n,0))),num('mid','路上要凑到',8,26,n=>'小心走 '+pc(RUN.odds(n,6,1))+'　随便走 '+pc(RUN.odds(n,1,1))),num('end','结尾要凑到',8,30,n=>'小心走 '+pc(RUN.odds(n,9,1))+'　随便走 '+pc(RUN.odds(n,1,1))),
 E('label',{},'骰子放在哪一句后面',(()=>{const s=E('select');(S&&S.g===G()?RUN.spots():[]).forEach(x=>s.append(E('option',{value:x[0]+'_'+x[1],text:x[0]+' · …'+x[2]})));s.value=c.after+'_'+(c.p||1);s.onchange=()=>{[c.after,c.p]=s.value.split('_').map(Number);go('mid')};return s})()),
 (c.lead==null&&(c.lead=RUNS.LEAD),txt(c,'lead','开局第一句',2)),txt(c,'say','开局，阿蓬说',1),txt(c,'clue','掷过了，给什么线索'),txt(c,'ask','路上，阿蓬说',1),txt(c,'miss','路上没掷过'),txt(c,'name','支线叫什么',1),txt(c,'side','支线的故事',4),
 E('div',{class:'twk'},QN.map(([k,n])=>E('button',{class:q.k===k?'on':'','aria-pressed':q.k===k,text:n,on:()=>{c['_'+q.k]=q;c.q=c['_'+k]||{k,ok:'',no:'再想想。',...DEF[k]};fields()}}))),
 q.k==='story'?null:txt(q,'q','题目',2),q.k==='image'&&pics(fill(q)),QF[q.k].map(f=>txt(q,f[0],f[1],f[2])),...(q.k==='story'?[]:[txt(q,'ok','答对以后',2),txt(q,'no','答错以后',1)]),txt(c,'gift','做完支线，故事里多一段'),txt(c,'win','结尾掷过了，原来的结局后面再接一段',3),...(S&&S.g===G()?S.g.chapters.filter(x=>x.end):[]).map(e=>{c.bad=c.bad||{};return txt(c.bad,RUN.nm(e),'没掷过 · '+RUN.nm(e),6)}),...[['hp','没心了，撞回几颗',1,5],['sta','没体力了，撞回几格',1,5],['hits','每一格撞几下',1,6]].map(([k,t,a,b])=>{c.ball=c.ball||{...HEAL.DEF};return num(k,t,a,b,()=>'',c.ball)}),
 E('div',{class:'tws two stick'},E('button',{class:'sv',text:'试玩支线',on:()=>go('side')}),E('button',{text:'试玩结尾',on:()=>go('end')})),...wall()];form.replaceChildren(...kids.flat().filter(Boolean))}
function paint(){const v=V();quiz();xq.hidden=step!=='q';xf.hidden=step!=='feel';xz.hidden=step!=='zero';zs();xs.hidden=step!=='snd';snds();xr.hidden=['wallet','out','feel','pic','q','zero','snd'].includes(step);rs.replaceChildren(...GAMES.map((g,i)=>[g,i]).map(([g,i])=>E('button',{class:i===ri?'on':'','aria-pressed':i===ri,on:()=>{ri=i;look=pal='';own=null;go();fields()}},g.name)));
 seg.replaceChildren(...L4.map(([k,n])=>{const on=(look||lookKeyOf(G()))===k;return E('button',{class:on?'on':'','aria-pressed':on,text:n,on:()=>{look=k;pal=(G().pals||{})[k]||'';go()}})}));
 const lk=look||lookKeyOf(G());ps.replaceChildren(...(lk==='stardust'?[['default','黑'],['blue','松绿'],['red','红'],['yellow','黄'],['white','白'],['xmas','圣诞']]:PAL_ORDER[lk].map(k=>[k,PAL_LABELS[lk][k]])).map(([k,n])=>{const c=DSKIN.T[lk][k],on=S&&S.pal===k;return c?E('button',{class:on?'on':'','aria-pressed':!!on,on:()=>{pal=k;go()}},n):null}).filter(Boolean));
 cvs.hidden=!step.startsWith('dream-');cvs.replaceChildren(...[['','版画'],['portrait','人像'],['poster','平面海报'],['shop','书店']].map(([k,n])=>E('button',{class:k===(DREAM.cv||'')?'on':'',on:()=>{DREAM.cv=k;go(step);fields()}},n)));
 dms.replaceChildren(...DS.map(k=>{const s='dream-'+k,q=(VD['run~'+s]||{}).st;return E('button',{class:s===step?'on':'','aria-pressed':s===step,on:()=>{go(s);fields()}},DREAM.name[k],q&&E('i',{class:q}))}));
 st.replaceChildren(...STEP.map(([k,n])=>{const q=(VD['run~'+k]||{}).st;return E('button',{class:k===step?'on':'','aria-pressed':k===step,on:()=>{go(k);fields()}},n,q&&E('i',{class:q}))}));
 fr.replaceChildren(...FR.map(([k,n])=>E('button',{class:k===force?'on':'','aria-pressed':k===force,text:n,on:()=>go(step,k)})));
 nm.textContent=nq();ok.classList.toggle('on',v.st==='ok');no.classList.toggle('on',v.st==='change');qa.classList.toggle('on',v.st==='ask');if(document.activeElement!==ta)ta.value=v.no;foot()}
const lookKeyOf=g=>{const o=OVR;OVR={style:null,pal:null};const f=famOf(g.look);OVR=o;return f};
/* 指定的点数每一掷都算数，直到换回随机 */
const _o=DICE.open;DICE.open=o=>{DICE.force=+force||null;return _o(o)};DICE.again=()=>{DICE.force=+force||null};
if(window.claude&&claude.use)claude.use('db').then(x=>{db=x;if(db)db.collection('reviews').onSnapshot(q=>{q.docs.forEach(o=>{if(!/^(run|join)~/.test(o.id)||!o.exists)return;const v=VD[o.id]||(VD[o.id]={dirty:false,msg:''});if(v.dirty)return;const y=o.data();v.st=y.status||'';v.no=y.note||''});paint()})}).catch(()=>{});
window.RP={q:(k,a)=>{qk=k;own=null;qa_=a==null?null:a;go('q');fields()},go,set:(r,l,p)=>{ri=r;look=l||'';pal=p||'';fields()}};
const hot=window.claude&&claude.hot,boot=d=>{if(d){ri=d.ri??ri;look=d.look||'';for(const k in d.vd||{})VD[k]=d.vd[k];if(d.run)for(const k in d.run)if(RUNS[k])Object.assign(RUNS[k],d.run[k])}fit();document.fonts.ready.then(()=>{go((d&&d.step)||'whole');fields()})};
if(hot){hot.snapshot&&hot.snapshot(()=>({ri,look,step,vd:Object.fromEntries(Object.entries(VD).filter(x=>x[1].dirty)),run:JSON.parse(JSON.stringify(RUNS))}));hot.ready?hot.ready(boot):boot(hot.data)}else boot();
})();
