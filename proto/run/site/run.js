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
  GAMES.push({id, name: '最后一件失物', subtitle: '失物招领处今晚关门，还剩一盘没人领的带子', desc: '失物招领处的最后一夜。架子空了，只剩一台没有签的录音机，还在自己转。', city: '白塔渡口', addr: '白塔渡口', date: '2026.10.18' /* 样例的日期定死，每次截图都一样 */, mins: 8, km: 0.6, pals: {paper: 'yellow'}, look: {style: 'STARDUST', palette: 'default', font: 'hand', tone: 'WARM'}, card: im('counter'), cover: im('counter'), bgm: '', nodes, chapters: [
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
  function glyph(t, k) { const key = k + '|' + t; if (SDF[key]) return SDF[key]; const [w, h] = CELL; pen = pen || document.createElement('canvas').getContext('2d', {willReadFrequently: true}); const c = pen.canvas, x = pen; c.width = w; c.height = h; x.clearRect(0, 0, w, h); x.fillStyle = x.strokeStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; let f = FS[k]; x.font = FONT[k](f); let m = x.measureText(t).width; const max = t.length > 2 ? 108 : 104, sx = Math.min(1, max / m); const by = h / 2 - LIFT * UNIT + f * .36; x.save(); x.translate(w / 2, by); x.scale(sx, 1); x.fillText(t, 0, 0); if (k === 3 || k === 1) { x.lineWidth = k === 1 ? 6 : 3; x.lineJoin = 'round'; x.strokeText(t, 0, 0); } x.restore(); if (t === '6' || t === '9') x.fillRect(w / 2 - 17, by + 9, 34, k === 3 ? 6 : 8);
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
  const FSH = `precision highp float;varying vec3 o,n,wn,w;varying vec2 q;varying float f,e;uniform sampler2D map,oa,ob;uniform float face,mx,hasO,t,dk,kind,heat,lit,sm,fill,front,dimN,gold,lk,cv,au,gild,burn,ash,lw,cool;uniform vec3 eye,fn,base,ink,edge,glow,res,key,lc,gm;
float H(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float N3(vec3 p){vec3 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(mix(H(i),H(i+vec3(1,0,0)),u.x),mix(H(i+vec3(0,1,0)),H(i+vec3(1,1,0)),u.x),u.y),mix(mix(H(i+vec3(0,0,1)),H(i+vec3(1,0,1)),u.x),mix(H(i+vec3(0,1,1)),H(i+vec3(1,1,1)),u.x),u.y),u.z);}
float at(vec2 p){vec2 c=vec2(p.x/.64+.5,.5-p.y/.8);if(c.x<.01||c.x>.99||c.y<.01||c.y>.99)return -1.;if(hasO>.5&&abs(f-face)<.5){float a=texture2D(oa,c).r*2.-1.,b=texture2D(ob,c).r*2.-1.;float g=N3(vec3(p*26.,3.))-.5;return mix(a,b,clamp(mx*1.6-.3+g*.6*(1.-abs(mx*2.-1.)),0.,1.))-.55*(1.-abs(mx*2.-1.))*(.35+g);}float i=f-1.;vec2 k=vec2(mod(i,5.),floor(i/5.+.01));return texture2D(map,(k+c)/vec2(5.,4.)).r*2.-1.;}
/* 金：随着转动和视线，从暗铜扫到亮白 */
vec3 mtl(vec3 r,vec2 p){float a=.5+.5*sin(r.y*5.+r.x*3.5+p.y*6.+p.x*3.);a=a*a*(3.-2.*a);float sw=pow(max(0.,sin(t*.8-(p.x+p.y)*2.2)),30.);return (a<.5?mix(gm*vec3(.80,.70,.52),gm,a*2.):mix(gm,mix(gm,vec3(1.,.98,.9),.72),a*2.-1.))+sw*.35;}
float st4(vec2 p,float r){p=abs(p)/r;return smoothstep(0.,.22,1.-pow(p.x+.0001,.52)-pow(p.y+.0001,.52));}
void main(){vec3 N=normalize(n),V=normalize(eye-o),W=normalize(wn),L=normalize(key),VW=normalize(cameraPosition-w);float d=max(dot(W,L),0.),hm=.5+.5*W.y,fr=pow(1.-max(dot(W,VW),0.),3.);
float E=clamp(e,0.,1.);float me=(f>.5&&abs(f-face)<.5)?1.:0.;vec3 fc=fn*.795;float rad=length(o-fc),fo=smoothstep(-.35,.95,dot(normalize(o),fn));float go=smoothstep(front,front-.35,rad);
/* 幸运：第几面亮了几分；烧掉时从里面一块块化开，边上还红着 */
float la=(f>.5&&f<5.5)?clamp(lk-f+1.,0.,1.):0.,kp=1.,em=0.;if(burn>.001){float bn=N3(o*6.+3.)*.62+N3(o*17.)*.38,bf=.17+burn*.66;kp=smoothstep(bf,bf+.05,bn);em=exp(-abs(bn-bf-.02)*26.)*smoothstep(1.,.8,burn);}
float bloom=la*(1.-la)*4.,A=max(au*kp,me*lw),gs=max(au*kp*gild,lw);la=max(la*kp,me*lw)*(1.-.35*dimN*(1.-me));vec3 RV=reflect(-VW,W);
vec3 G=mix(mix(glow,gm,gs*.8),res,go);
/* 肚子里的光 */
vec3 rd=refract(-V,N,.7),I=vec3(0.);float h=heat;
if(kind<.5){float a=0.,c2=cos(t*.55),s2=sin(t*.55);vec3 st=vec3(0.);for(int i=0;i<6;i++){vec3 p=o+rd*(.10+.23*float(i));float r=length(p),tw=2.4*(1.-r);float c=cos(tw),s=sin(tw);p.xz=mat2(c2,-s2,s2,c2)*p.xz;p.xy=mat2(c,-s,s,c)*p.xy;float z=N3(p*3.1+vec3(0.,t*.12,0.));a+=smoothstep(.42,.88,z)*smoothstep(1.,.15,r)*.34+exp(-r*r*7.)*.12;vec3 g=p*(7.+float(i)*.7),k=floor(g);float v=H(k+7.);if(v>.86){vec3 j=fract(g)-.5-(vec3(H(k+1.),H(k+2.),H(k+3.))-.5)*.5;st+=mix(vec3(1.),G,.35)*exp(-dot(j,j)*70.)*(.55+.45*sin(t*3.+v*90.))*smoothstep(1.02,.7,r);}}I=G*(a*a*1.25+a*.42);I*=1./(1.+1.15*dot(I,vec3(.33)));I+=st*1.2;}
else if(kind<1.5){float b=length(cross(o,rd));float fb=N3(o*vec3(20.,5.,20.))*.55+N3(o*vec3(6.,24.,9.)+4.)*.45;I=(mix(G,vec3(1.,.96,.82),.30*exp(-b*b*6.))*(exp(-b*b*2.2)*1.25+.20))*(.50+.85*fb);}
else if(kind<2.5){vec3 p=o*2.7;p+=.35*(N3(p*1.7)-.5);float a=1.-abs(2.*N3(p)-1.),b=1.-abs(2.*N3(p*2.3+9.)-1.);float cr=smoothstep(.84,.985,a)+.55*smoothstep(.88,.99,b);float br=.45+.75*N3(o*2.2+vec3(0.,-t*.35,t*.2));I=mix(G,vec3(1.,.93,.75),.35*smoothstep(.8,1.4,cr*br))*cr*br*1.35+G*.10*br;}
else{vec3 ax=vec3(0.,1.,0.);vec3 cr=cross(rd,ax);float l=max(length(cr),.05);float b=abs(dot(o,cr))/l;float al=clamp(1.2-abs(dot(o+rd*.8,ax))*1.1,0.,1.);float fl=step(.06,N3(vec3(t*9.,1.,1.)));I=(mix(G,vec3(1.),.55)*smoothstep(.10,.045,b)*.9+G*exp(-b*5.5)*.55)*al*mix(1.,fl,step(h,.6));}
/* 外壳 */
float lm=dot(base,vec3(.3,.59,.11));vec3 B=mix(base,edge,E*.42*(1.-.55*lm));float sh=.40+.34*hm+.42*d;if(kind>.5&&kind<1.5)B*=.93+.12*N3(o*vec3(26.,7.,26.));if(kind>1.5&&kind<2.5)B*=.72+.5*N3(o*7.)*N3(o*19.+3.)+.12;vec3 C=B*sh*mix(1.,dk,lm);
C*=1.-(kind<1.5?.46:.30)*lit;float tr=kind<.5?.86:kind<1.5?.42:kind<2.5?.55:.35;C*=1.-tr*clamp(h,0.,1.);C+=I*h;
vec3 Hh=normalize(L+VW);float gl=(1.-.9*me*max(lit,h))*(1.-.45*lit)*(kind<.5?.8:kind<1.5?.16:kind<2.5?.22:1.15);C+=gl*(pow(max(dot(W,Hh),0.),kind>2.5?120.:70.)*.55+fr*(.16+.2*W.y));
/* 棱上的金：每套一种长法 */
float nk=0.;if(gs>.002){float gd=smoothstep(.05,.55,E);vec3 mz=mtl(RV,o.xy*1.5+o.z);if(kind<.5)C=mix(C,mz*.95,gs*gd*.9);else if(kind<1.5){float lf=smoothstep(.26,.44,N3(o*9.)*.75+N3(o*24.)*.25);C=mix(C,mz*(.84+.22*N3(o*30.)),gs*smoothstep(.0,.3,E)*lf);nk=smoothstep(.70,.76,N3(o*9.+2.)*.7+N3(o*33.)*.3);}
else if(kind<2.5){vec3 p=o*3.1;p+=.35*(N3(p*1.7)-.5);float v=smoothstep(.93,.985,1.-abs(2.*N3(p)-1.)),fl=.65+.5*N3(o*3.+vec3(0.,-t*.5,0.));C=mix(C,mix(gm,vec3(1.,.95,.7),.5*fl)*fl*1.1,gs*smoothstep(.35,.8,E+.35*(N3(o*13.)-.5)));nk=v;}
else{float pu=pow(.5+.5*sin(dot(o,vec3(5.,8.,3.))-t*3.),8.);C=mix(C,gm*(.75+.9*pu)+pu*.25,gs*smoothstep(.35,.75,E));}}
if(gs>.002&&kind<.5){vec3 g=o*13.,kk=floor(g),j=fract(g)-.5;float v=H(kk+11.);if(v>.80)nk=exp(-dot(j,j)*26.)*pow(.5+.5*sin(t*2.6+v*160.+dot(RV,vec3(9.))),4.)*1.6;}
/* 刻在面上的数 */
if(f<.5)C+=vec3(1.,.42,.10)*em*au*.8;if(f>.5){float s=at(q),aa=max(fwidth(s),.004)*.75,inn=smoothstep(-aa,aa,s-.0);vec2 k=vec2(-.007,.007);float bev=clamp((at(q+k)-at(q-k))*2.6,-1.,1.);float rim=smoothstep(.22,.0,abs(s));vec3 nc=ink*(.62+.5*hm)*(lm>.55&&dot(ink,vec3(.33))>.7?1.:1.);if(kind>.5&&kind<1.5)nc=mix(nc,base*.05,smoothstep(.06,.34,h)*.97*(1.-lit*me));nc=mix(nc,vec3(dot(nc,vec3(.3,.59,.11)))*vec3(.97,1.,1.06),cool*kp*(1.-lit*me));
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
float con=abs(lm-dot(ink,vec3(.3,.59,.11)));
C*=1.-(.34*smoothstep(-.16,.0,s)*(1.-inn))*(con<.35?1.:.45);if(kind>.5&&kind<1.5)rim*=1.-smoothstep(.06,.34,h);else C*=1.-.62*h*(1.-lit)*(1.-inn)*smoothstep(-.62,-.04,s)*step(.35,dot(ink,vec3(.33)));C=mix(C,mix(nc,C*.55,clamp(dimN*(1.-me),0.,1.)),inn);C+=rim*bev*.20*(1.-.7*lit*me);
if(me>.5&&lit>.001){float hot=smoothstep(-.02,.34,s);float gr=kind<.5?.84+.32*N3(vec3(q*34.,t*.8)):kind<1.5?.86+.22*N3(vec3(q*vec2(60.,16.),1.)):kind<2.5?.74+.5*N3(vec3(q*20.,t*1.1)):1.;vec3 core=mix(mix(G,mg*1.15,lw*.55),vec3(1.),(kind>2.5?.86:.66)*hot*(1.-.30*go)*(1.-.35*gold))*(1.08+.12*gold)*gr;float o1=clamp(-s,0.,1.),bl=exp(-o1*7.)*.50+exp(-o1*2.4)*.13;C=mix(C,C*mix(.42,.24,lm),lit*(1.-inn));core/=mix(1.,max(1.,max(core.r,core.g)),gold);C=mix(C,core,inn*lit);C+=G*bl*(1.-inn)*lit*(.8+.2*gr);C=mix(C,min(mg*1.12,vec3(1.)),LN*lw*lit);}
if(me>.5){float r2=dot(q-vec2(0.,LFT),q-vec2(0.,LFT));C+=G*fill*(exp(-r2*8.)*.16+.05);}}
/* 缝：光先从棱里漏出来，靠近那一面的最亮 */
float se=pow(E,kind>2.5?2.4:1.5)*sm*(.16+.84*fo);C+=mix(G,vec3(1.),kind>2.5?.55*smoothstep(.7,1.,E):.18*E)*se*(kind>2.5?1.05:.62);
C=mix(C,vec3(dot(C,vec3(.3,.59,.11)))*.62,ash);
gl_FragColor=vec4(C,1.);}`.replace(/LFT/g, LIFT.toFixed(3));
  /* 地上：一点影子，一点从骰子肚子里漏出来的光。离地越高越散 */
  const GV = 'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', GF = 'precision highp float;varying vec2 p;uniform float k,y,so,lt;uniform vec3 c,s;void main(){float r=length(p);if(r>4.)discard;float a=1.+y*.5,sh=so*(exp(-r*r/(.62*a*a))*.75+exp(-r*r/(1.5*a*a))*.35)/(a*a);float z=.75+y,l=z/pow(z*z+r*r,1.5)*.66*smoothstep(4.,1.6,r)*(.25+.75*smoothstep(.45,1.15,r))*k;gl_FragColor=vec4(s*sh+c*l,clamp(sh+l*lt,0.,1.));}';
  /* ---------- 一颗骰子的身子：网格、地上的影子和光、几盏灯各自往目标走 ---------- */
  let GEO3 = null; const ease = t => t * t * (3 - 2 * t), RAD = 2.05, FLATY = R => INR * R;
  const camAt = X => [X.ct[0], 9.6, X.ct[1]], yq = X => [0, Math.sin(X.yaw() / 2), 0, Math.cos(X.yaw() / 2)];
  /* 世界 ↔ 站的地方：x 向右、z 朝自己 */
  const toL = (X, p) => { const a = X.yaw(), c = Math.cos(a), s = Math.sin(a), x = p[0] - X.ct[0], z = p[2] - X.ct[1]; return [x * c - z * s, p[1], x * s + z * c]; }, toW = (X, p) => { const a = X.yaw(), c = Math.cos(a), s = Math.sin(a); return [X.ct[0] + p[0] * c + p[2] * s, p[1], X.ct[1] - p[0] * s + p[2] * c]; };
  function body(X, R, n) {
    const T = X.T3, k = DSKIN.look(), v3 = c => new T.Color(c), num = String(n), big = +n > 20 || !NUMF[+n], fnum = big ? 20 : +n, tx = t => { const [w, h] = CELL, s = glyph(t, k.kind), d = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { d[i * 4] = s[i]; d[i * 4 + 3] = 255; } return lin(new T.DataTexture(d, w, h, T.RGBAFormat), T); };
    const U = {map: {value: atlas(T, k.kind)}, oa: {value: null}, ob: {value: null}, face: {value: fnum}, mx: {value: 0}, hasO: {value: 0}, t: {value: Math.random() * 40}, kind: {value: k.kind}, dk: {value: k.dk}, heat: {value: 0}, lit: {value: 0}, sm: {value: 0}, fill: {value: 0}, front: {value: -.4}, dimN: {value: 0}, gold: {value: 0}, eye: {value: X.V(0, 0, 9)}, fn: {value: X.V(...NUMF[fnum].n)}, base: {value: v3(k.base)}, ink: {value: v3(k.ink)}, edge: {value: v3(k.edge)}, glow: {value: v3(k.glow)}, res: {value: v3(k.glow)}, key: {value: X.V(-.5, .72, .5)}, lk: {value: 0}, cv: {value: 0}, au: {value: 0}, gild: {value: 1}, burn: {value: 0}, ash: {value: 0}, lw: {value: 0}, cool: {value: 0}, lc: {value: v3(k.luck[0])}, gm: {value: v3(k.gold)}};
    /* 幸运几颗：颜色一颗比一颗暖，刻线一颗比一颗长；原来就偏黄的数字让一让，把暖色留给幸运 */
    const LC = k.luck.map(v3), ik = v3(k.ink), warm = clamp((ik.r - ik.b) * 1.6, 0, 1) * .85, CV = [0, .22, .42, .62, .82, 1.1]; let lg = null; const lset = v => { const i = Math.floor(v), u = v - i; U.lk.value = v; U.cv.value = CV[i] + ((CV[i + 1] || CV[i]) - CV[i]) * u; U.au.value = ease(clamp((v - 4.25) / .75, 0, 1)); U.cool.value = clamp(v, 0, 1) * warm; const a = LC[clamp(i - 1, 0, 4)], b = LC[clamp(i, 0, 4)]; U.lc.value.copy(a).lerp(b, i ? u : 0); };
    const m = new T.Mesh(GEO3 || (GEO3 = geo(T)), new T.ShaderMaterial({uniforms: U, vertexShader: VS, fragmentShader: FSH, transparent: true, depthWrite: true, extensions: {derivatives: true}})); m.geometry = m.geometry.clone(); m.scale.setScalar(R); m.frustumCulled = false;
    const GU = {k: {value: 0}, y: {value: 0}, so: {value: X.G.t === 3 ? 0 : X.G.t === 1 ? .8 : .62}, lt: {value: X.G.t === 0 ? .55 : 0}, c: {value: v3(k.glow)}, s: {value: v3(X.G.sh)}}, gr = new T.Mesh(new T.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), new T.ShaderMaterial({uniforms: GU, vertexShader: GV, fragmentShader: GF, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor})); gr.renderOrder = -2; gr.frustumCulled = false;
    /* 灯：每一盏有目标值和快慢。want 改目标，它自己走过去 */
    const L = {heat: [0, 6], lit: [0, 9], sm: [0, 9], fill: [0, 4], dimN: [0, 5], gold: [0, 5], gild: [1, 5], ash: [0, 16], lw: [0, 9]}, seq = []; let kick = 0, frn = null, morph = null, txt = null, cur = fnum; const tmp = X.V(0, 0, 0), inv = new T.Quaternion();
    const want = (a, v, r) => { L[a][0] = v; if (r) L[a][1] = r; }, at = (ms, f) => seq.push([ms / 1000, f]);
    const B = {m, gr, U, k, R, want, get num() { return cur; },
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
      tick(dt) { U.t.value += dt; for (let i = 0; i < seq.length; i++) if ((seq[i][0] -= dt) <= 0) { const f = seq[i][1]; seq.splice(i--, 1); f(); } kick *= Math.exp(-dt * 5.5); for (const a in L) { const q = L[a]; U[a].value += (q[0] + (a === 'heat' ? kick * .55 : a === 'sm' ? kick * .35 : a === 'fill' ? kick * .5 : 0) - U[a].value) * (1 - Math.exp(-dt * q[1])); }
        if (lg) { lg.t += dt / lg.d; const u = clamp(lg.t, 0, 1); if (lg.burn) U.burn.value = u; else lset(lg.a + (lg.to - lg.a) * u); if (u >= 1) { const q = lg; lg = null; U.burn.value = 0; lset(q.to); q.res(); } }
        if (morph) { morph.t += dt / morph.d; U.mx.value = ease(clamp(morph.t, 0, 1)); if (morph.t >= 1) { const q = morph; morph = null; q.res(); } } if (frn) { U.front.value += dt * frn; if (U.front.value > 2.5) frn = null; }
        const c = camAt(X), p = m.position, s = m.scale.x; inv.copy(m.quaternion).conjugate(); tmp.set(c[0] - p.x, c[1] - p.y, c[2] - p.z).applyQuaternion(inv).divideScalar(Math.max(.01, s)); U.eye.value.copy(tmp); const a = X.yaw(); U.key.value.set(-.5 * Math.cos(a) + .5 * Math.sin(a), .72, .5 * Math.sin(a) + .5 * Math.cos(a)).normalize();
        gr.visible = m.visible; gr.position.set(p.x, .06, p.z); gr.scale.setScalar(Math.max(.01, s)); GU.y.value = Math.max(0, p.y - FLATY(s)) / Math.max(.01, s); GU.k.value = clamp(U.heat.value * .35 + U.lit.value * .32 + U.sm.value * .2 + U.fill.value * .25, 0, 1.3); GU.c.value.copy(U.glow.value).lerp(U.gm.value, U.au.value * U.gild.value * (1 - U.burn.value) * .8).lerp(U.res.value, clamp(U.front.value - .5, 0, 1)); },
      put(p, q) { const w = toW(X, p), y = qm(yq(X), q); m.position.set(...w); m.quaternion.set(...y); },
      at2() { const p = m.position, c = X.proj(p.x, p.y, p.z), e = camAt(X); return {x: c.x, y: c.y, r: m.scale.x * X.f() / Math.hypot(p.x - e[0], p.y - e[1], p.z - e[2])}; },
      light(on, quick) { B.clear(); want('ash', 0, 16); if (!on) { want('lw', 0, 7); want('gild', 1, 5); } if (!on) { want('sm', 0, 7); want('lit', 0, 7); want('fill', 0, 6); want('dimN', 0, 5); want('heat', .0, 4); return; } if (quick) { want('sm', .55, 30); want('lit', 1, 30); want('fill', .7, 30); want('dimN', .8, 30); want('heat', .3, 30); return; } want('heat', .22, 5); want('sm', 1, 8); want('dimN', .85, 5); at(150, () => want('lit', 1, 7)); at(430, () => want('fill', .8, 5)); at(620, () => { want('sm', .55, 3); want('heat', .34, 3); }); },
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
      if (plan && !slow && t >= plan.slowAt) { slow = 1; log.slow = ms; B.want('heat', .12, 5); o.beat('slow', {near: plan.near}); } if (plan && t >= plan.t) end(); }};
  }

  const rests = new Set();   // 场上还放着别的骰子时，别停到人家身上
  function make(X, {D, hidden, luck: luck0}) {
    X.spawn(D, 20, 0); const t = X.toy, R = RAD, n0 = 20, B = body(X, R, n0); X.sc.remove(t.m); t.m = B.m; X.sc.add(B.m); X.add(B.gr); t.sh.visible = false; t.r = FLATY(R); t.run = 0; t.home = X.ahead(D, 0);
    let mode = '', act = null, vel = X.V(0, 0, 0), w = [0, 0, 0], held = 0, hot = 0, ext = null, vy = 0, y = 0, sway = [0, 0], tm = 0, crit = 0, off = false; const home = [0, FLATY(R), -D]; B.put(home, pose(n0, 0)); const G = [0, 0, 0];
    if (hidden) B.m.visible = false; else if (!X.still()) { y = 9; vy = 0; mode = 'drop'; }
    let turn = null; if (luck0) { B.setLuck(luck0, {ms: 0}); B.put(home, capPose(0)); }
    const o = {
      get pos() { return B.m.position; }, get r() { return FLATY(R); }, get home() { return X.toy ? X.toy.home : t.home; }, get log() { return B.log; }, body: B,
      show() { B.m.visible = true; if (X.still()) return; y = 1.3; vy = 0; mode = 'drop'; B.kick(.8); },   // 从故事里飞进来落地
      spin(dx, dy) { w[1] += dx * .30; w[0] += dy * .30; const l = Math.hypot(...w); if (l > 13) w = w.map(q => q * 13 / l); },
      /* 拎着：像用一根有劲的皮筋吊着，手先走、骰子后到，停手还会晃两下；里面的光随力气和时间升起来 */
      carry([q, h], dt) { mode = 'held'; const m = B.m.position, K = 190, C = 19, N = Math.max(1, Math.ceil(dt / .008)), s = dt / N, a0 = vel.clone(); for (let i = 0; i < N; i++) { vel.x += ((q[0] - m.x) * K - vel.x * C) * s; vel.y += ((h - m.y) * K - vel.y * C) * s; vel.z += ((q[1] - m.z) * K - vel.z * C) * s; m.x += vel.x * s; m.y += vel.y * s; m.z += vel.z * s; } if (m.y < FLATY(R)) { m.y = FLATY(R); vel.y = Math.max(0, vel.y); } const yaw = X.yaw(), ax = (vel.x - a0.x) * Math.cos(yaw) - (vel.z - a0.z) * Math.sin(yaw), ay = vel.y - a0.y; w[2] -= ax * .35; w[0] -= ay * .22; held += dt; const sp = vel.length(); hot += (clamp(.62 * (1 - Math.exp(-held / 1.1)) + clamp(sp / 34, 0, 1) * .55, 0, 1) - hot) * (1 - Math.exp(-dt * 7)); },
      /* v = 甩出去的速度 [横, 竖]（像素/毫秒），没有就是点一下；n = 要停在几。onBeat：throw / bounce / slow / settle */
      throw(v, n, onBeat, q) { held = 0; mode = 'roll'; B.light(false); B.tint(null); B.tex(null); B.want('heat', .3 + hot * .5, 5); hot = 0; const beat = onBeat || (() => {}); act = rollBody(X, B, {v, n, tense: q && q.tense, beat: (k, d) => { if (k === 'slow') B.want('dimN', .4, 4); beat(k, d); }, field: field(X), avoid: [...rests].filter(q => q.X === X).map(q => { const a = q.at(); return {x: a.x - X.W() / 2, y: a.y - X.hz(), r: a.r}; }), still: X.still()}); crit = n === 20 ? 1 : 0; return act.promise.then(q => { mode = 'rest'; ext = null; B.light(true, X.still()); return q; }); },
      skip() { if (act) act.skip(); },   // 点一下快进：直接到落定，朝向和数字都对
      /* 幸运 n 颗（0～5）。{ms} 多久变完，{burn} 一次烧光 */
      luck(n, q) { return B.setLuck(n, q); },
      /* 原地转身：1～4 把那一面朝人，5 是五瓣围成的那朵朝人，0 转回 20。转到一半再叫，就从那儿接着转 */
      turn(n, q) { n = clamp(Math.round(+n || 0), 0, 5); if (act || mode === 'held' || mode === 'roll') return Promise.resolve(n); const p = toL(X, B.m.position.toArray()), az = Math.atan2(-p[0], -p[2]), b = qm(yq(X), n === 5 ? capPose(az) : pose(n || 20, az)); if (mode === 'rest') { B.light(false); B.tint(null); B.tex(null); mode = ''; } B.face(n || 20); if (turn) turn.res(); if (X.still()) { B.m.quaternion.set(...b); turn = null; return Promise.resolve(n); } return new Promise(res => { turn = {a: B.m.quaternion.toArray(), b, t: 0, d: Math.max(.08, (q && q.ms || 320) / 1000), res: () => res(n)}; }); },
      glow(k) { if (k === 'luck') { /* 翻盘那一刻叫：灰不超过 150 毫秒，金和地上的光一起亮 */ const st = X.still(), up = () => { B.want('ash', 0, 18); B.tint(B.k.lglow, 340); B.want('gold', 1, 14); B.want('lw', 1, 12); B.want('gild', 1, 12); B.want('lit', 1, 14); B.want('fill', 1, 12); B.want('heat', .5, 12); B.want('sm', .85, 12); B.kick(1); B.at(900, () => { B.want('heat', .32, 2); B.want('sm', .6, 2); }); }; B.clear(); if (st) return up(); B.want('ash', .9, 26); B.want('lit', .5, 20); B.want('fill', 0, 24); B.want('heat', 0, 24); B.want('sm', 0, 24); B.at(120, up); return; }
        B.want('ash', 0, 16); B.want('lw', 0, 8); B.want('gild', k === 'crit' || k == null ? 1 : .1, 7); const c = k === 'crit' || k === true && crit ? B.k.crit : k === true ? B.k.ok : k === false ? B.k.no : null; B.tint(c, k === false ? 900 : 560); if (k == null) return; B.kick(k ? 1 : .35); B.want('lit', 1, 9); B.want('gold', c === B.k.crit ? 1 : 0); B.want('fill', k ? .9 : .45, 5); B.want('heat', k ? .34 : .12, 4); B.want('sm', k ? .7 : .28, 4); },
      face(a, q) { if (a == null) return B.morph(String(B.num), q && q.ms); return B.morph(a, q && q.ms); },
      heat(k) { ext = k == null ? null : clamp(k, 0, 1); },
      at() { return B.at2(); },
      reset() { B.clear(); B.light(false); B.tint(null); B.tex(null); crit = 0; ext = null; mode = 'rest'; },
      step(dt) { if (off) return; tm += dt; const m = B.m; if (act) { act.step(dt); if (act.done) act = null; }
        let up = 0; if (turn) { turn.t += dt / turn.d; const u = ease(clamp(turn.t, 0, 1)), {a, b} = turn, s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; if (mode === 'held' || mode === 'roll') { const q = turn; turn = null; q.res(); } else { m.quaternion.set(...qn(a.map((v, i) => v + (b[i] * s - v) * u))); const lo = Math.min(...VX.map(v => qv(m.quaternion.toArray(), v)[1])); up = -lo * R - FLATY(R); if (mode === '') m.position.y = FLATY(R) + up; if (u >= 1) { const q = turn; turn = null; q.res(); } } }
        if (mode === 'drop') { vy -= 62 * dt; y += vy * dt; if (y <= 0) { y = 0; if (vy < -5) { B.kick(clamp(-vy / 24, .2, 1)); vy *= -.34; } else { vy = 0; mode = ''; } } m.position.y = FLATY(R) + y + up; }
        if (mode === 'held') { const l = Math.hypot(...w); if (l > .01) { const q = qm(yq(X), qm(qa(nrm(w), l * dt), qm(qi(yq(X)), m.quaternion.toArray()))); m.quaternion.set(...qn(q)); } w = w.map(q => q * Math.exp(-dt * 2.4)); B.want('heat', Math.max(ext || 0, hot), 12); B.want('sm', Math.max(ext || 0, hot) * .8, 10); }
        else if (mode === '' ) { B.want('heat', Math.max(ext || 0, .10 + .05 * Math.sin(tm * 1.9)), 4); } else if (mode === 'roll' && ext != null) B.want('heat', ext, 9);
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
  return {make, rest, _: {rollBody, capPose, sim, seek, judge, launch, field, pose, facing, rng, PLAN, NUMF, FC, INR, RAD, BUF, qm, qv}};
})();

/* 分出高下之后的那一下。【输赢组】dice.js 在点数算完以后叫一次，等它演完再往下走。
   WIN.play({X, die, rival, pm, el, say, later, ok, n, total, need, crit, kind:'first'|'mid'|'end', again}) → Promise

   一条规则，输赢共用：你那颗骰子里的光，沿着地面朝阿蓬那颗走，要够到几就有几格，掷出几点亮几格。
   够到了 → 压灭它，全场暗到底，停一口气，光从你那颗里放开，照到它、照到地、照到整个画面。
   没够到 → 光走到哪儿停在哪儿，退回来，差的那几格留在地上。不写字。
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
  const TAIL = {first: {edge: 1625, win: 1270, big: 880, crit: 2015, near: 850, far: 850, lucky: 1700}, mid: {edge: 1380, win: 1150, big: 960, crit: 1850, near: 880, far: 880, lucky: 1600}, end: {edge: 2150, win: 1700, big: 1300, crit: 2500, near: 1500, far: 1750, lucky: 2000}}, PACE = {first: 1, mid: .74, end: .86}, LIMIT = 3850, AGAIN = 950, STILL = 1300;   // 减弱动态时画面不动，但要留够看清差几格的时间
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
    float L=(on*near*(1.-sh)*mix(fall,1.,look==0?.06:look==2?.2:.35)+a0*.9*(1.-.0*sh));
    float dk=dim*(1.-clamp(on*(1.-sh)+a0+b0,0.,1.));if(look==1&&f.y<0.)dk+=.34*-f.y*lit;dk+=sh*on*.42;
    vec3 c=cA*L*gain*gr+cF*max(f.y,0.)*lit*(look==3?.5:.85)*far*(.25+.75*near)+cB*b0*gain*.8;
    if(look==2)c+=vec3(1.,.96,.85)*on*step(.992,H(floor(p*7.)))*(.4+.6*sin(t*9.+H(floor(p*7.)+3.)*40.))*step(d,34.)*.7;
    /* 幸运：平常亮的是面，这回亮的是缝。砖缝、纸的折痕、冰下的裂、尘连成的线，从你那颗往外一段一段通上金 */
    float cv=0.;if(au>.001){vec3 v;float px=max(cd,6.)*.00125;if(look==3){vec2 e=.5-abs(fract(br)-.5);v=vec3(min(e.x*4.5,e.y*3.),H(ce),9.);}else if(look==2){v=vor((p+vec2(N(p*.55),N(p*.55+9.))*2.4)/5.6);v.x*=2.8;}else{float z=look==1?7.5:5.2;v=vor(p/z);v.xz*=z*.5;}
      float gr=.45+1.1*N(p*1.3),wd=px*(look==0?.8:look==2?1.5*gr:1.25);
      float r1=aR-d-v.y*7.,on1=smoothstep(0.,2.5,r1),r2=aP-d-v.y*4.,hd=exp(-pow((r1-1.6)/2.2,2.))*step(0.,r1+1.)+1.1*exp(-pow(r2/2.6,2.)),ln=1.-smoothstep(wd*.5,wd*1.6,v.x),ha=exp(-v.x/(px*9.+.09));
      if(look==0){ln*=.62;ha=ha*.5+2.6*exp(-v.z*v.z/(px*px*34.+.012))+.6*exp(-v.z/(px*8.+.12));}else if(look==2)ha*=.7*gr;else if(look==1)ha*=.55;
      vec3 G=vec3(1.,.64,.12),W=vec3(1.,.93,.7);float nz=1.-smoothstep(34.,95.,cd),far=1./(1.+d*.022);c+=(mix(G,W,.35)*ln*1.15+G*ha*.34+mix(G,W,.6)*(ln*1.4+ha*.55)*hd+G*full*step(.66,v.y)*(.1+.16*exp(-v.x*1.6)+.5*exp(-pow(r2/9.,2.)))*smoothstep(2.,14.,r1))*on1*au*nz*far;dk*=1.-.8*clamp(ln*on1*au,0.,1.);cv=clamp((ln*1.2+ha*.55)*on1*au*nz,0.,1.);}
    float al=1.-smoothstep(200.,280.,cd);gl_FragColor=vec4(c*al,max(clamp(dk,0.,.92),cv)*al);}`;

  /* 天：在所有东西后面 */
  const SKY_FS = `precision highp float;varying vec2 v;uniform vec2 S,D;uniform float beams;${UNI}${NOISE}${FRONT}
  void main(){vec2 q=(v-D)*S*.5;float d=length(q)/S.x*60.,on;vec2 f;
    if(look==1){f=front(q/S.x*92.,d,vec2(0.),d);}else if(look==3){float c=floor(v.x*13.),h=H(vec2(c,4.));vec2 g=vec2(c,9.);f=front(q,d,g,26.+h*40.);f.x*=smoothstep(.95*h+.15,.0,(v.y-.28)/1.3)*.8;}else f=front(q,d,vec2(0.),d);
    on=f.x*lit;float fall=1./(1.+d*d*.0011),a=dim*(1.-clamp(on,0.,1.));if(look==1&&f.y<0.)a+=.3*-f.y*lit;
    vec3 c=cA*on*gain*fall*(look==0?.16:look==3?.3:.55);if(look==0){float g=(d-R*.62)/max(2.5,R*.16);c+=mix(cA,cF,.4)*exp(-g*g)*(grain(q,4.6,.62)+grain(q+91.,2.9,.7)*.7)*lit*1.5*exp(-t*.9);c+=cF*exp(-g*g*.5)*lit*.05*exp(-t*2.);}
    gl_FragColor=vec4(c,clamp(a,0.,.92));}`;
  /* 空气：骰子周围的光晕、放开那一下 */
  const AIR_FS = `precision highp float;varying vec2 v;uniform vec2 S,D;uniform float r,core,beams,spin,veil,rim;${UNI}${NOISE}
  void main(){vec2 q=(v-D)*S*.5;float d=length(q),x=d/r;vec3 c=cA*core*(.62*exp(-x*x*.9)+.3*exp(-x*.85))*mix(1.,.16+.84*smoothstep(.55,1.05,x),rim)+mix(cA,cF,.25)*veil*exp(-d/S.x*2.3);
    gl_FragColor=vec4(c*gain0,0.);}`.replace('c*gain0', 'c*cut');
  /* 掷出 20：二十个面，一面一片光，从骰子里推出去。不做放射线。t 决定推多远，glo 决定还剩多亮 */
  const FAN_FS = `precision highp float;varying vec2 v;uniform vec2 S,D;uniform float beams,spin;${UNI}${NOISE}
  void main(){vec2 q=(v-D)*S*.5;float a=atan(q.y,q.x)/6.2832*20.+spin,k0=floor(a);vec3 c=vec3(0.);float dk=0.;
    for(int j=-1;j<=1;j++){float k=k0+float(j),m=mod(k,20.),h=H(vec2(m,2.)),h2=H(vec2(m,7.)),h3=H(vec2(m,12.)),g=(k+.5-spin)/20.*6.2832,ro=S.x*(.26+.92*fract(m*.618+h*.2))*(1.-exp(-beams*(2.6+2.2*h2)));vec2 u=vec2(cos(g),sin(g)),w=q-u*ro;
      float sz=ro*.105*(.75+.5*h3)+1.,d=gon(w,3.,-g+(h2-.5)*(1.+beams*1.4)+3.1416)-sz,b;
      if(look==1){b=step(d,0.)*(.62+.3*h);dk=max(dk,step(0.,d)*exp(-d/5.)*.3*glo);}
      else if(look==3){b=exp(-d*d/3.)*1.25+exp(-abs(d)/9.)*.3;}
      else if(look==0){b=exp(-d*d/14.)*(grain(w+m*37.,2.8,.12)*1.9+.16)+step(d,0.)*grain(w+m*17.,4.4,.45)*.75;}
      else b=smoothstep(5.,-6.,d)*(.55+.35*N(w*.09+m));
      c+=mix(cA,cF,.15+.4*h3)*b*(.55+.45*h);}
    gl_FragColor=vec4(c*glo*mix(1.,.62,step(.5,float(look))*step(float(look),2.5)),clamp(dk+(look==1||look==2?.0:0.),0.,1.));}`;
  /* 阿蓬：从你那颗的方向被照亮，暗的时候跟着暗 */
  const PET_FS = `precision highp float;varying vec2 u;uniform sampler2D pet;uniform vec2 dir;uniform float on,hers;${UNI}
  void main(){float a=texture2D(pet,u).a;if(a<.12)discard;vec3 c=texture2D(pet,u).rgb;float g=clamp(.55+dot(u-.5,dir)*.9,0.,1.25),e=a-texture2D(pet,u+dir*.022).a,h=clamp(1.1-length(u-vec2(.5+dir.x*.42,.08))*1.5,0.,1.);
    float k=clamp(on*g+hers*h,0.,1.);gl_FragColor=vec4((c*(cA*on*g*.5+cB*hers*h*.5)+mix(cA,cF,.4)*max(e,0.)*on*.75)*a,dim*(1.-k)*a);}`;
  /* 一格一格 */
  const STEP_VS = 'attribute vec3 c;attribute vec2 k;attribute float i;uniform float sz,fl,pxk,tot,ember,few;varying vec2 u;varying float n;uniform float yaw;void main(){u=k;n=i;vec4 q;float sz0=sz*(1.+few*ember*step(tot,i+.5));if(fl>.5){vec4 e=viewMatrix*vec4(c,1.);e.xy+=k*sz0*(-e.z)*pxk;q=e;}else{float D=distance(c.xz,cameraPosition.xz),s=sz0*D*pxk;vec2 r=vec2(cos(yaw),sin(yaw)),f=vec2(sin(yaw),-cos(yaw));vec2 o=r*k.x*s+f*k.y*s*1.9;q=viewMatrix*vec4(c.x+o.x,c.y,c.z+o.y,1.);}gl_Position=projectionMatrix*q;}';
  const STEP_FS = `precision highp float;varying vec2 u;varying float n;uniform float head,tot,op,ember,t,bright,bk,cnt;uniform int look;uniform vec3 cA,cF,cX,cU;
  void main(){float d=length(u),l=max(clamp(head-n,0.,1.),clamp(n+1.-(cnt-bk),0.,1.)),m=step(tot,n+.5)*ember,s,h=exp(-d*d*3.2);
    if(look==1){s=step(max(abs(u.x)*.9+abs(u.y)*.5,abs(u.y)),.52);h*=mix(.4,1.,m);}else if(look==3){s=smoothstep(.62,.5,max(abs(u.x)*.62,abs(u.y)*1.9));}else if(look==2)s=smoothstep(.62,.42,d);else s=smoothstep(mix(.42,.72,m),mix(.22,.5,m),d);
    float hot=max(exp(-pow(max(head-n-1.,0.),2.)*.12)*step(n,head),bk>0.?exp(-pow(max(n-(cnt-bk),0.),2.)*.08):0.);float un=(look==1?s*step(.3,max(abs(u.x)*.9+abs(u.y)*.5,abs(u.y))):s*smoothstep(.16,.4,d))*.55*(1.-l);
    vec3 c=mix(cU,cX,m);float a=un*mix(1.,1.5,m);vec3 o=c*a+cX*h*m*(.34+.12*sin(t*3.+n))*(1.-l);o+=(cA*s*(.75+.5*hot)+cF*h*(.4+.6*hot))*l*bright;
    gl_FragColor=vec4(o*op,clamp(a+s*l*.9,0.,1.)*op);}`;
  /* 尘和雪 */
  const DUST_VS = `attribute vec3 dir;attribute vec4 q;uniform float t,Rm,px;uniform int look;uniform vec3 A;varying float o;varying float h;void main(){vec3 p;float s;h=q.x;
    if(look==2){float r=3.+q.x*46.,b=${(SPREAD / 1000).toFixed(3)}*pow(r/${FAR}.,.4545),k=t-b-q.y*.05,g=13.;float v=(4.+7.*q.z)*(1.-q.x*.35);p=A+vec3(dir.x,0.,dir.z)*(r+(1.5+3.*q.w)*max(k,0.));p.y=.1+v*k-g*k*k*.5;o=step(0.,k)*step(0.,p.y)*smoothstep(0.,.05,k)*.95;s=.34+.5*q.w;}
    else{float e=1.-exp(-t*(1.6+2.6*q.y));p=A+dir*(2.+Rm*q.x*e)+vec3(sin(t*.5+q.w*6.),cos(t*.4+q.z*6.),0.)*.5*t*.3;o=smoothstep(0.,.04,t)*(.42+.58*exp(-t*1.4))*(.45+.55*sin(q.w*9.+t*5.));s=.16+.42*q.z*q.z;}
    vec4 m=viewMatrix*vec4(p,1.);gl_PointSize=clamp(s*px/max(.5,-m.z),1.5,26.);gl_Position=projectionMatrix*m;if(-m.z<4.)o*=.25;}`;
  const DUST_FS = 'precision highp float;varying float o;varying float h;uniform vec3 cA,cF;uniform float amp;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(cA,cF,h*.6)*smoothstep(1.,.15,d)*o*amp,0.);}';

  let S = null;
  function stage(X) {
    if (S && S.X === X && S.live && !S.bye) return S; if (S) S.free();
    const T = X.T3, L = look(), sc = X.sc, C = c => new T.Color(c), v3 = () => new T.Vector3(), g1 = lum(C(X.G.g1)), pale = X.G.t === 3 ? 0 : sm(.3, .75, g1), U = {};
    const u = {dim: 0, ka: 0, kb: 0, t: 0, R: 0, lit: 0, glo: 0, au: 0, aR: 0, aP: 0, full: 0, gain: [.8, .2, .2, .85][X.G.t === 3 ? 0 : 1] * 1, cut: 1}; u.gain = X.G.t === 3 ? 1 : .62 - .57 * pale;
    Object.keys(u).forEach(k => { U[k] = {value: u[k]}; }); Object.assign(U, {look: {value: L.k}, A: {value: v3()}, B: {value: v3()}, cA: {value: C(L.a)}, cF: {value: C(L.f)}, cB: {value: C(HERS)}});
    const mix = {transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor}, all = [], mesh = (g, m, o) => { const q = new T.Mesh(g, m); q.renderOrder = o; q.frustumCulled = false; all.push(q); return q; };
    const pet = sc.children.map(q => q.children && q.children.find(m => m.material && m.material.map && m.material.map.image === X.act.cv)).find(Boolean), pt = pet && pet.material.map;
    const FULL = z => 'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,' + z + ',1.);}', quad = () => new T.PlaneGeometry(2, 2), scr = {S: {value: new T.Vector2(390, 844)}, D: {value: new T.Vector2()}, beams: {value: 0}, spin: {value: 0}, r: {value: 60}, core: {value: 0}, veil: {value: 0}, rim: {value: 1}};
    const sky = mesh(quad(), new T.ShaderMaterial({uniforms: {...U, ...scr}, vertexShader: FULL('.99999'), fragmentShader: SKY_FS, ...mix}), X.G.t === 3 ? -9 : -11); sc.add(sky);
    const Gu = {...U, P: {value: v3()}, pn: {value: new T.Vector2(0, 1)}, psz: {value: new T.Vector2(1, 1)}, pft: {value: 38 / 508}, hL: {value: 3}, rb: {value: 1.4}, pf: {value: 1}, pet: {value: pt}};
    if (X.G.t < 3) { const g = mesh(new T.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new T.ShaderMaterial({uniforms: Gu, vertexShader: 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}', fragmentShader: GROUND_FS, ...mix}), -3); g.position.y = .04; sc.add(g); S0(g); }
    function S0(g) { all.ground = g; }
    const Pu = {...U, pet: {value: pt}, dir: {value: new T.Vector2(.7, -.6)}, on: {value: 0}, hers: {value: 0}}, po = pet && mesh(pet.geometry, new T.ShaderMaterial({uniforms: Pu, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: PET_FS, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, ...mix}), 10.4); if (po) pet.add(po);
    const air = mesh(quad(), new T.ShaderMaterial({uniforms: {...U, ...scr}, vertexShader: FULL('0.'), fragmentShader: AIR_FS, depthTest: false, ...mix}), 41); sc.add(air);
    const fan = mesh(quad(), new T.ShaderMaterial({uniforms: {...U, ...scr}, vertexShader: FULL('.9999'), fragmentShader: FAN_FS, ...mix}), 9.5); sc.add(fan);
    /* 画布是透明的：光只加颜色、不加不透明度，浏览器往页面上叠的时候会算错，地上就掉出一圈黑弧。
       所以演的时候最后补一层：哪儿透，就补上页面本来的天空色。看着一样，整张画布却是实的 */
    const solid = mesh(quad(), new T.ShaderMaterial({uniforms: {k: {value: 0}, c: {value: C((getComputedStyle(X.act.cv.isConnected ? X.act.cv : document.querySelector('.dz') || ph()).getPropertyValue('--sky') || '#0f0f10').trim())}}, vertexShader: FULL('0.'), fragmentShader: 'precision mediump float;uniform float k;uniform vec3 c;void main(){gl_FragColor=vec4(c*k,k);}', depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendSrc: T.OneMinusDstAlphaFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneMinusDstAlphaFactor, blendDstAlpha: T.OneFactor}), 99); sc.add(solid);
    const s = S = {solid: solid.material.uniforms.k, X, T, L, U, Gu, Pu, scr, pet, po, sky, air, fan, all, live: 1, C, pale, bub: null, z: 1, vz: 0, zt: 1, kick: 0, flip: 0, sag: 0, keys: [], act0: null, tick: null, steps: null, dust: null, busy: 0};
    const prev = sc.onBeforeRender, V4 = new T.Vector4(), M = new T.Matrix4(); let lt = performance.now();
    s.hook = function (r, scn, cam) { prev && prev.call(this, r, scn, cam); if (!s.live) return; const now = performance.now(), dt = clamp((now - lt) / 1000, .001, .05); lt = now;
      try { frame(s, now, dt, cam, V4, M); } catch (e) { s.free(); throw e; } }; sc.onBeforeRender = s.hook;
    s.free = () => { if (!s.live) return; s.live = 0; if (s.ink) s.ink.forEach(o => o[0].value.copy(o[1]));  if (sc.onBeforeRender === s.hook) sc.onBeforeRender = prev; all.forEach(q => { q.parent && q.parent.remove(q); q.material.dispose(); if (q !== po) q.geometry.dispose(); }); if (S === s) S = null; };
    return s;
  }
  /* 每画一帧之前走一次：谁在哪儿、照多亮、镜头凑多近 */
  function frame(s, now, dt, cam, V4, M) {
    const {X, U, Gu, Pu, scr, T} = s, toy = X.toy, W = X.W(), H = X.H(); s.tick && s.tick(now, dt); if (s.show && !s.bye) s.solid.value = Math.min(1, s.solid.value + dt * 7);
    if (toy) { const m = toy.m, k = clamp(m.scale.x / (s.k0 || (s.k0 = m.scale.x)), 0, 1) * (m.visible ? 1 : 0); s.alive = k; U.A.value.copy(m.position); if (toy.sh) toy.sh.material.opacity *= 1 - .8 * clamp(U.ka.value + U.lit.value, 0, 1); } else s.alive = 0;
    if (s.rv) { const q = s.rv; U.B.value.set(q[0], q[1], q[2]); if (s.walk || s.warm) { const b = s.body; if (b) { U.B.value.x = b.position.x; U.B.value.z = b.position.z; } } }
    /* 镜头：只在画布里推，字和按钮不动 */
    s.vz += ((s.zt - s.z) * 95 - s.vz * (s.zt > 1.001 ? 15 : 10)) * dt; s.z += s.vz * dt; s.kick += (0 - s.kick) * (1 - Math.exp(-dt * 11));
    if (Math.abs(s.z - 1) > .0005 || Math.abs(s.kick) > .0005) { const f = s.focus || [0, -.3], z = s.z; M.set(z, 0, 0, f[0] * (1 - z), 0, z, 0, f[1] * (1 - z) + s.kick, 0, 0, 1, 0, 0, 0, 0, 1); cam.projectionMatrix.premultiply(M); }
    const c = V4.set(U.A.value.x, U.A.value.y, U.A.value.z, 1).applyMatrix4(cam.matrixWorldInverse), dz = -c.z; c.applyMatrix4(cam.projectionMatrix); scr.D.value.set(c.x / c.w, c.y / c.w); scr.S.value.set(W, H); scr.r.value = (toy ? toy.r : 1.8) * X.f() / dz * s.z;
    const p = s.pet; if (p) { const pv = p.parent, y = pv.rotation.y; if (s.act0 && X.act.state !== s.act0) { s.act0 = null; s.flip = 0; s.sag = 0; } if (s.flip) p.scale.x *= -1; if (s.sag) X.sh.vq += s.sag * 210 * dt; if (s.shiver) X.sh.vs += Math.sin(now / 21) * s.shiver * dt;
      Gu.P.value.copy(pv.position); Gu.pn.value.set(Math.sin(y), Math.cos(y)); const g = p.geometry.parameters || {}; Gu.psz.value.set((g.width || 1.45) * Math.abs(p.scale.x), (g.height || 1.54) * p.scale.y); Gu.pf.value = Math.sign(p.scale.x) || 1;
      const a = V4.set(pv.position.x, p.scale.y * .5, pv.position.z, 1).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix), dx = (scr.D.value.x - a.x / a.w) * W, dy = (scr.D.value.y - a.y / a.w) * H, l = Math.hypot(dx, dy) || 1; Pu.dir.value.set(dx / l * (Math.sign(p.scale.x) || 1), dy / l); }
    if (s.steps) { const q = s.steps.material.uniforms; q.t.value = now / 1000 % 1000; s.steps.visible = s.show && q.op.value > .004; }
    s.all.forEach(q => { if (q !== s.steps && q !== s.dust) q.visible = s.show; }); s.fan.visible = s.show && U.glo.value > .01;
  }
  /* 屏幕上一点落在地上的哪里。用摆阿蓬同一套算法，不用知道镜头在哪 */
  const ground = (X, p) => { const hz = X.hz(), D = X.dist(p.y, hz), q = X.ahead(D, (p.x - X.W() / 2) * D / X.f()); return [q[0], q[1]]; };

  function steps(s, need, ra, rb) {
    const {T, X} = s; if (s.steps) { s.steps.parent.remove(s.steps); s.steps.geometry.dispose(); s.steps.material.dispose(); s.all.splice(s.all.indexOf(s.steps), 1); }
    /* 在屏幕上量：从你那颗的边到它那颗的边，一点一格，匀着排。两颗挨得近，路就往外绕一点，格子才数得清 */
    const a = s.U.A.value, b = s.rv, fly = X.G.t === 3 ? 1 : 0, dx = b[0] - a.x, dz = b[2] - a.z, L = Math.hypot(dx, dz) || 1, pos = [], c = [], k = [], ix = [], id = [], PX = 6.6;
    const nx = -dz / L, nz = dx / L, px = X.pos[0] - (a.x + b[0]) / 2, pz = X.pos[1] - (a.z + b[2]) / 2, away = nx * px + nz * pz > 0 ? -1 : 1; let side = away;   // 往背着阿蓬的那边绕
    const line = bow => { const q = []; let l = 0, o = null; for (let i = 0; i <= 160; i++) { const u = i / 160, w = Math.sin(u * Math.PI) * bow * side, x = a.x + dx * u + nx * w, z = a.z + dz * u + nz * w, y = fly ? a.y + (b[1] - a.y) * u : .09, p = X.proj(x, y, z); if (ra && Math.hypot(p.x - ra.x, p.y - ra.y) < ra.r + 5 || rb && Math.hypot(p.x - rb.x, p.y - rb.y) < rb.r + 5) { if (q.length && u > .5) break; q.length = 0; l = 0; o = null; continue; } if (o) l += Math.hypot(p.x - o.x, p.y - o.y); o = p; q.push([x, y, z, l]); } return q; };
    const fit = d => { side = d; let bow = L * .11, q = line(bow); for (let i = 0; i < 26 && (q.length < 2 || q[q.length - 1][3] < need * PX); i++) q = line(bow += .45); let o = 0; q.forEach(e => { const x = X.proj(e[0], e[1], e[2]).x; o = Math.max(o, X.W() * .07 - x, x - X.W() * .93); }); return [q, o]; };
    let [q0, off] = fit(away); if (off > 0) { const t = fit(-away); if (t[1] < off) q0 = t[0]; } if (q0.length < 2) q0 = [[a.x, .09, a.z, 0], [b[0], .09, b[2], need * PX]];   // 绕出画面了就换一边绕
    const all = q0[q0.length - 1][3]; let h = 0;
    for (let i = 0; i < need; i++) { const l = (i + .5) / need * all; while (h < q0.length - 2 && q0[h + 1][3] < l) h++; const p = q0[h], q = q0[h + 1], u = (l - p[3]) / Math.max(.001, q[3] - p[3]), x = p[0] + (q[0] - p[0]) * u, y = p[1] + (q[1] - p[1]) * u, z = p[2] + (q[2] - p[2]) * u; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(q => { pos.push(0, 0, 0); c.push(x, y, z); k.push(q[0], q[1]); id.push(i); }); const n = i * 4; ix.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('c', new T.Float32BufferAttribute(c, 3)); g.setAttribute('k', new T.Float32BufferAttribute(k, 2)); g.setAttribute('i', new T.Float32BufferAttribute(id, 1)); g.setIndex(ix);
    const span = all / need, m = new T.ShaderMaterial({uniforms: {head: {value: 0}, tot: {value: 99}, op: {value: 0}, ember: {value: 0}, few: {value: 0}, t: {value: 0}, bright: {value: 1}, bk: {value: 0}, cnt: {value: need}, look: {value: s.L.k}, cA: s.U.cA, cF: s.U.cF, cX: {value: s.C('#ff4a32')}, cU: {value: s.C('#ffffff')}, sz: {value: clamp(span * .82, 4.6, 11)}, fl: {value: fly}, pxk: {value: 1 / X.f()}, yaw: {value: X.yaw() * -1}}, vertexShader: STEP_VS, fragmentShader: STEP_FS, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor});
    const q = s.steps = new T.Mesh(g, m); q.renderOrder = -1; q.frustumCulled = false; s.all.push(q); X.sc.add(q); return m.uniforms;
  }
  function dust(s, amp) {
    const {T, X} = s; if (s.L.k !== 0 && s.L.k !== 2 || s.dust) return s.dust && s.dust.material.uniforms; const n = s.L.k ? 620 : 900, d = [], q = [], p = new Float32Array(n * 3), r = Math.random;
    for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, y = s.L.k ? 0 : r() * 2 - 1, c = Math.sqrt(1 - y * y); d.push(Math.cos(a) * c, y, Math.sin(a) * c); q.push(s.L.k ? Math.pow(r(), 1.5) : .25 + .75 * Math.sqrt(r()), r(), r(), r()); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('dir', new T.Float32BufferAttribute(d, 3)); g.setAttribute('q', new T.Float32BufferAttribute(q, 4));
    const m = new T.ShaderMaterial({uniforms: {t: {value: 0}, Rm: {value: 34}, px: {value: X.f() * Math.min(2, window.devicePixelRatio || 1)}, look: {value: s.L.k}, A: s.U.A, cA: s.U.cA, cF: s.U.cF, amp: {value: amp}}, vertexShader: DUST_VS, fragmentShader: DUST_FS, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor});
    if (s.L.k === 2) m.uniforms.cF = {value: s.C('#ffffff')}; const o = s.dust = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 21; s.all.push(o); X.sc.add(o); return m.uniforms;
  }

  function play(c) {
    const {X, die, el, ok, n, total, need, later} = c, kind = c.kind || 'mid', by = total - need, lucky = !!(ok && c.lucky), full = lucky && (c.luck != null ? c.luck : ST().luck) >= 5, tier = lucky ? 'lucky' : ok ? n === 20 || c.crit ? 'crit' : by <= 1 ? 'edge' : by <= 5 ? 'win' : 'big' : by >= -2 ? 'near' : 'far', Q = Object.fromEntries(Object.entries(TIME[tier]).map(([k, v]) => [k, k === 'stop' ? v : v * PACE[kind]])), loud = LOUD[kind] * (ok ? GROW[tier] : 1) * (full ? 1.18 : 1), quiet = DICE.still(), rv = c.rival;
    const plus = total - n, leap = ok && !lucky && n !== 20 && n < need && plus > 0, before = c.landed ? performance.now() - c.landed : lucky ? 1150 : n === 20 ? 350 : leap ? 1900 : plus > 0 ? (by >= -2 ? 1000 : 720) : 380;   // 落定到这里过了多久。dice.js 不说就按它的时间表估
    if (leap) for (const k in Q) if (k !== 'stop') Q[k] *= .66;   // 最后那颗加成已经替这一把悬过一次了，光不再慢慢走
    const s = stage(X), U = s.U, scr = s.scr; s.show = true; s.busy = 1; s.keys = []; s.two = 0; s.k0 = X.toy ? X.toy.m.scale.x : 1; U.A.value.copy(X.toy.m.position);
    /* 阿蓬那颗在哪：它自己报屏幕上的位置，这里换成地上的 */
    { const a = rv && rv.at && rv.at(), D0 = X.dist(X.Y(.42), X.hz()); if (a) { const D = X.dist(a.y + a.r * .8, X.hz()), g = ground(X, {x: a.x, y: a.y + a.r * .8}); s.rr = a.r * D / X.f(); s.rv = X.G.t === 3 ? [g[0], U.A.value.y + (rv.y || 0), g[1]] : [g[0], s.rr * .8, g[1]]; } else { const p = X.ahead(X.dOf() - 1.5, X.xOf() + 3); s.rr = 1; s.rv = [p[0], 1, p[1]]; } }
    let mine = true; const body = s.body = rv && rv.body && rv.body.m; let offed = 0;
    const hot = k => mine && die && die.heat && die.heat(clamp(k, 0, 1)), hers = k => { if (!mine || !rv) return; const b = rv.body, u = b && b.U;
      if (!offed) { if (k > .01) { rv.heat && rv.heat(clamp(k, 0, 1) * .5); return; }
        offed = performance.now(); s.off = rv; rv.glow && rv.glow('off'); if (u && u.ink) { const f = u.base.value, pale = f.r + f.g + f.b > 1.1, dn = pale ? .28 : .3, lo = f.clone().multiplyScalar(dn), nk = lo.clone(); if (pale) nk.multiplyScalar(.4); else { nk.r += .1; nk.g += .1; nk.b += .105; } s.ink = [[u.base, f.clone(), lo], [u.edge, u.edge.value.clone(), u.edge.value.clone().multiplyScalar(dn)], [u.ink, u.ink.value.clone(), nk]]; } }
      rv.heat && rv.heat(0); if (b && b.want) { ['lit', 'sm', 'fill', 'heat'].forEach(q => b.want(q, 0, 16)); b.want('dimN', 1, 16); } ember((performance.now() - offed) / 90); }, ember = q => s.ink && s.ink.forEach(o => o[0].value.copy(o[1]).lerp(o[2], clamp(q, 0, 1)));   // 压灭就是真的灭
    const pose = (k, f, o) => { X.view(k, f); s.act0 = k; s.flip = o && o.flip ? 1 : 0; }, live = (k, ms) => { X.raw(k, ms); s.act0 = k; s.flip = 0; };
    const right = s.rv[0] === undefined ? 1 : X.rt()[0] * (s.rv[0] - X.pos[0]) + X.rt()[1] * (s.rv[2] - X.pos[1]) > 0 ? 1 : 0;   // 它那颗在它哪一边
    const st = steps(s, need, die && die.at && die.at(), rv && rv.at && rv.at()), reach = Math.min(need, Math.max(0, total)); st.tot.value = ok ? 99 : total; st.few.value = ok ? 0 : [0, 1.1, .8, .55, .45, .4][-by] || .2;
    const marks = {tier, before: Math.round(before)}; if (full) marks.full = 1; API.last = {marks, tier};
    U.dim.value = 0; U.R.value = 0; U.lit.value = 0; U.t.value = 0; scr.beams.value = 0; U.glo.value = 0; U.au.value = 0; U.full.value = full ? 1 : 0; scr.veil.value = 0; scr.core.value = 0; scr.rim.value = 1; X.sh.vq = 0; { const g = lucky ? GOLD : [s.L.a, s.L.f]; s.gold = [s.C(s.L.a), s.C(s.L.f), s.C(GOLD[0]), s.C(GOLD[1])]; if (!lucky) { U.cA.value.set(g[0]); U.cF.value.set(g[1]); } }

    /* 减弱动态：直接是结果。光已经铺开（或停在差的那几格），阿蓬已经是那个样子 */
    if (quiet) { die && die.glow && die.glow(lucky ? 'luck' : ok); if (lucky) { U.cA.value.set(GOLD[0]); U.cF.value.set(GOLD[1]); U.au.value = full ? 1.3 : 1; U.aR.value = 90; U.aP.value = -99; st.bk.value = need; } hot(ok ? 1 : .2); hers(ok ? 0 : 1); st.op.value = 1; st.head.value = reach; st.ember.value = ok ? 0 : 1; U.dim.value = .45; U.ka.value = ok ? .8 : .2; U.kb.value = ok ? 0 : .9; s.Pu.hers.value = ok ? 0 : .9; if (ok) { U.t.value = 9; U.R.value = 60; U.lit.value = lucky ? .3 : .7; s.Pu.on.value = .7; scr.core.value = .5; } live(ok ? 'sad' : 'cheer', 0); SFX.cue(cueOf(ok, kind === 'end' && !c.again)); vibrate(ok ? 40 : 20); marks.free = 0; marks.tail = STILL; return new Promise(res => { const f = () => { el && el.removeEventListener('pointerdown', f, true); s.busy = 0; res(); }; el && el.addEventListener('pointerdown', f, true); setTimeout(f, STILL); }); }

    return new Promise(res => {
      const t0 = performance.now(); let over = false, fired = 0, phase = 'run', tEnd = 1e9, hold = c.again ? .42 : .14; const key = (t, f) => s.keys.push([t, f]);
      const fin = () => { if (over) return; over = true; if (s.keys.length && !c.again && S === s) { live(ok ? 'sad' : 'idle'); s.sag = 0; } mine = false; s.busy = 0; s.shiver = 0; X.sh.vs *= .3; el && el.removeEventListener('pointerdown', skip, true); marks.end = Math.round(performance.now() - t0); res(); }, skip = e => { if (performance.now() - t0 < tFree + 320) return; fin(); };
      const nl = Math.min(2, reach), n0 = reach - nl, tRun = Q.run * (Q.last ? n0 / Math.max(1, need) + .25 : reach / need + .15), tHead = lucky ? Q.run : tRun + nl * Q.last, head = t => { if (!Q.last) { const u = clamp(t / (lucky ? tHead : tRun), 0, 1); return reach * (tier === 'crit' ? u * u : u); } if (t < tRun) return n0 * clamp(t / tRun, 0, 1); const u = (t - tRun) / Q.last, k = Math.floor(u); return Math.min(reach, n0 + k + sm(0, .75, u - k)); };
      const tFlip = tHead + (Q.lose || 0), tPull = tFlip + (Q.pull || 0), tFree = lucky ? tPull + Q.still : ok ? tHead + Q.still : tHead + Q.reach, tail = Math.min(TAIL[kind][tier], Math.max(850, LIMIT - before - tFree - (ok ? Q.stop : Q.ebb))); marks.touch = Math.round(tHead); marks.free = Math.round(tFree); tEnd = ok ? tFree + Q.stop + tail : tFree + Q.ebb + (c.again ? AGAIN : tail); marks.tail = Math.round(tEnd);
      s.focus = [clamp((scr.D.value.x || 0) * .6, -.5, .5), -.05]; { const a = die && die.at && die.at(), b = rv && rv.at && rv.at(); if (a) { const x = b ? (a.x + b.x) / 2 : a.x, y = b ? a.y * .45 + b.y * .55 : a.y; s.focus = [x / X.W() * 2 - 1, 1 - y / X.H() * 2]; } }
      s.zt = ZOOM[tier]; s.vz = 0; el && el.addEventListener('pointerdown', skip, true); setTimeout(() => { fin(); if (!el || !el.isConnected) s.free(); }, tEnd + 900);   // 画面停了也不会卡住
      if (!lucky) { X.squash(-.8); pose('idle', 10); } let tick0 = 0, lastHead = 0; const pet0 = X.pos.slice(), away = (() => { const dx = X.pos[0] - U.A.value.x, dz = X.pos[1] - U.A.value.z, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; })(), slide = (k) => { if (!mine) return; X.pos[0] = pet0[0] + away[0] * k; X.pos[1] = pet0[1] + away[1] * k; };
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
          const u = sm(0, Math.max(200, tHead * .8), t), dead = ok ? sm(tHead, tHead + 70, t) : 0; st.op.value = sm(0, 120, t); U.dim.value = (.5 + .12 * u + (tier === 'crit' ? .1 : 0) + .1 * dead) * u; U.ka.value = (.26 + .3 * (hd / need)) * (1 - .72 * dead); U.kb.value = .5 * u * (1 - dead); s.Pu.hers.value = .55 * u * (1 - dead); scr.core.value = (.3 + .3 * hd / need) * (1 - .62 * dead); hot((.35 + .3 * hd / need) * (1 - .55 * dead)); if (dead < 1) hers((.6 + .1 * Math.sin(t / 60)) * (1 - dead)); else hers(0);
          let h2 = hd; if (!ok && t > tHead && Q.last) { const k = (t - tHead) / Q.reach; h2 = reach + .62 * Math.sin(Math.min(1, k * 1.25) * Math.PI / 2) * (1 - sm(.8, 1, k)) + .05 * Math.sin(t / 18) * (k < .85 ? 1 : 0); st.tot.value = 99; } st.head.value = h2; if (Math.floor(hd) > lastHead) { lastHead = Math.floor(hd); if (t - tick0 > 55 || Q.last && reach - lastHead < 2) { tick0 = t; vibrate(reach - lastHead < 2 && Q.last ? 9 : 4); } }
          if (dead && !fired) { fired = 1; vibrate(6); X.squash(-.7); if (X.G.t < 3) X.puff(s.rv[0], s.rv[2], 1, HERS, .4); if (tier === 'crit') s.zt = ZOOM.crit * 1.03; }
          if (ok) st.bright.value = 1 - .8 * dead; soft(dt); return; }
        if (ok) { /* 放 */
          if (phase === 'run' || phase === 'pull') { phase = 'free'; if (!lucky && die && die.glow) die.glow(true); hers(0); s.kick = 0; dust(s, loud); SFX.cue(cueOf(true, kind === 'end' || lucky)); vibrate(lucky ? [30, 30, 60, 30, 90] : tier === 'crit' ? [50, 40, 40, 40, 110] : tier === 'edge' ? [70, 40, 40] : [45]); marks.freeAt = Math.round(t); }
          const f = t - tFree; if (f < Q.stop) { U.dim.value = .78; scr.rim.value = .25; scr.core.value = 1.35 * loud; U.ka.value = 1; hot(1); st.op.value = .6; return; }
          if (phase === 'free') { phase = 'go'; s.zt = 1; s.vz = -2.4 * loud; s.kick = -.02 * loud; }
          const g = f - Q.stop, e = g / 1000, w = Math.pow(g / SPREAD, 2.2); U.t.value = e; U.R.value = Math.min(FAR * 1.7, FAR * w * (tier === 'big' ? 1.35 : 1)); const life = Math.exp(-Math.max(0, e - .35) * .85), keep = .4 + .6 * life; U.lit.value = clamp(loud, .7, 1.1) * keep; U.dim.value = .72 * (1 - .55 * sm(.3, 1.6, e)) * al; s.Pu.on.value = sm(tPet / 1000 - .03, tPet / 1000 + .05, e) * keep * loud; s.Pu.hers.value = 0; U.kb.value = 0;
          scr.core.value = ((s.L.k ? .5 : .5 - .24 * sm(.25, .9, e)) + 1.15 * Math.exp(-e * 6)) * loud * al; scr.rim.value = sm(.05, .34, e); scr.veil.value = .8 * loud * Math.exp(-Math.pow((e - .13) / .1, 2)) * al; U.ka.value = (.55 + .45 * life) * al; hot(.8 + .2 * life + .05 * Math.sin(now / 260)); st.op.value = Math.max(0, .6 - e * 4); U.lit.value *= al < 1 ? al : 1;
          if (lucky) { /* 地还是暗的，金在缝里走。满幸运：再来一道，铺得更远，天边也暖起来 */
            const q = sm(.5, 1.7, e); U.lit.value *= full ? .3 : .16; U.dim.value = (.74 + .12 * s.pale - .2 * q * (1 - .8 * s.pale)) * al; U.au.value = (full ? 1.5 : 1.12) * (1 - .22 * q) * al; U.aR.value = (full ? 118 : 74) * (1 - Math.exp(-e * 2.3)) + 2; U.aP.value = full && e > .5 ? 100 * (1 - Math.exp(-(e - .5) * 2.1)) : -99; if (full && e > .5 && !s.two) { s.two = 1; s.kick = -.012; vibrate(26); X.squash(-2.4); } }
          if (tier === 'crit') { scr.beams.value = e; U.glo.value = sm(0, .06, e) * (1 - sm(1.1, 2.7, e) * .72) * al; scr.spin.value = e * .16 + .3; if (e > .62 && !s.two) { s.two = 1; s.kick = -.014; vibrate(30); X.squash(-3); } }
          if (s.dust) { s.dust.material.uniforms.t.value = e; s.dust.material.uniforms.amp.value = loud * al * (lucky && s.L.k === 2 ? .45 * Math.exp(-e * .9) : 1); if (lucky) s.dust.material.uniforms.cF = U.cF; }
          slide(1.7 * loud * out((g - tPet) / 260) * (1 - .35 * sm(.9, 1.5, e))); }
        else { /* 退 */
          if (phase === 'run') { phase = 'ebb'; die && die.glow && die.glow(false); st.tot.value = total; s.zt = 1; SFX.cue(cueOf(false, kind === 'end' && !c.again)); vibrate(16); marks.freeAt = Math.round(t); }
          const u = clamp((t - tFree) / Q.ebb, 0, 1), b = 1 - sm(0, 1, u); st.head.value = reach * (c.again ? hold + (1 - hold) * b : b); st.ember.value = sm(.1, .8, u); const wm = s.warm ? sm(0, 500, now - s.warm) : 0, br = .5 + .5 * Math.sin(now / 420);
          U.ka.value = (.12 + .42 * b + (c.again ? .16 * br * (1 - b) : 0) + .5 * wm) * al; scr.core.value = (.12 + .3 * b + (c.again ? .1 * br : 0) + .3 * wm) * al; hot(hold + (.55 - hold) * b + (c.again ? .1 * br : 0) + .5 * wm); hers(.7 + .3 * u); U.kb.value = .5 + .45 * sm(.2, 1, u) + .25 * wm; s.Pu.hers.value = .55 + .4 * sm(.2, 1, u);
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

/* 掷骰这一场：你和阿蓬的较量。它那颗已经掷好，亮在脚边；你把自己的拎起来扔出去，够到它就赢。【较量组】
   DICE.open({need, say, bonus:[{k:'hp'|'pic'|'side', src, n}], from:矩形, first:是不是开局, end:是不是结尾}) → Promise<{n,total,ok,re}>
   外面靠这些：DICE.cur.st（in / wait / roll / sum / show / ask / done）、DICE.cur.cast()、DICE.force。 */
const DICE = (() => {
  const CLIP = {idle: [32, 12, 1], walk: [16, 20, 0], sniff: [24, 15, 0], cheer: [14, 15, 0], sad: [16, 10, 1], sleep: [16, 8, 1], talk: [24, 15, 0], poke: [20, 18, 0], walkf: [16, 20, 0], walkr: [16, 20, 0], walks: [16, 20, 0], walkb: [16, 20, 0], walkq: [16, 20, 0]}, CW = 480, CH = 508;
  /* 和宠物模式同一套帧，同一条时间线（PET.actors 负责画） */
  function actor() {
    const cv = h('canvas', {width: CW, height: CH}), x = cv.getContext('2d'); let k = 'idle', t0 = performance.now(), end = 0, key = '';
    const o = {cv, get state() { return k; }, set(n, ms) { if (n === k && !ms) return; const now = performance.now(); if (n !== k) { k = n; t0 = now; } end = ms ? now + ms : 0; PET.sheet(n); }, get busy() { return end > performance.now(); },
      draw(now) { if (end && now > end) { end = 0; o.set('idle'); } const im = PET.sheet(k), s = im.complete && im.naturalWidth ? k : 'idle', q = PET.sheet(s); if (!q.complete || !q.naturalWidth) return; const [n, fps, pp] = CLIP[s]; let f = o.fix != null ? o.fix : Math.floor(Math.max(0, now - t0) / 1000 * fps); if (o.fix == null) { if (still()) f = Math.min(4, n - 1); else if (pp) { const L = 2 * n - 2; f %= L; if (f >= n) f = L - f; } else f %= n; } const id = s + f; if (id === key) return; key = id; x.clearRect(0, 0, CW, CH); x.drawImage(q, f % 8 * CW, (f >> 3) * CH, CW, CH, 0, 0, CW, CH); }};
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
      pm.append(bub, foot); foot.append(row, act); ph().insertBefore(el, $('.sb', ph())); scr && scr.classList.add('in-pet'); ph().classList.add('dz-on');
      let bt = 0; const say = (t, ms) => { clearTimeout(bt); if (!t) return bub.classList.add('off'); bub.textContent = t; bub.classList.remove('off'); if (ms !== 0) bt = setTimeout(() => bub.classList.add('off'), ms || 1600 + t.length * 110); };
      const leg = {o: null, word: '\u2003', carry: null, m: 0, m0: 1, got: 1, done: 0, arrived: true, play: 'fate', i: 0, mark: 1, st: {}};
      const g3 = PLAY3.mount(pm, a, {leg: () => leg, start() {}, take() {}, done() {}, ballBack() {}, on: () => el.isConnected, say() {}, head: hd => { const w = bub.offsetWidth, x = clamp(hd.x + 18, w / 2 + 14, pm.offsetWidth - w / 2 - 14); bub.style.transform = `translate(${x - w / 2}px,${Math.max(112, hd.y - bub.offsetHeight - 12)}px)`; bub.style.setProperty('--t', clamp(hd.x - x, -w / 2 + 22, w / 2 - 22) + 'px'); }});
      const wipe = () => { clearTimeout(bt); g3 && g3.off(); me.die && me.die.free(); me.rival && me.rival.free(); PET.actors.delete(a); el.remove(); };
      const close = r => { say(''); el.classList.add('out'); scr && scr.classList.remove('in-pet'); ph().classList.remove('dz-on'); setTimeout(wipe, 460); SFX.play('whoosh', {v: .7}); if (cur === me) cur = null; res(r); };
      const drop0 = () => { wipe(); scr && scr.classList.remove('in-pet'); ph().classList.remove('dz-on'); cur = null; };   // 半路换一局：不给结果，直接收掉
      const me = cur = {kill: drop0, el, a, g3, say, close, o, st: 'in', foot, row, act};
      if (!g3) { const n = roll(), lucky = !o.first && n < 20 && n <= ST().luck, t = lucky || n === 20 ? n : n + (o.bonus || []).reduce((s, b) => s + b.n, 0); close({n, total: t, ok: lucky || n === 20 || t >= N, re: 0, lucky}); return; }   // 没有 WebGL 时直接给结果，故事照走
      requestAnimationFrame(() => el.classList.add('on'));
      const lead = o.lead ? h('p', {class: 'dz__lead', 'aria-label': o.lead.replace(/\n/g, '，')}, ...o.lead.split('\n').filter(Boolean).map((l, j) => h('span', {'aria-hidden': 'true'}, ...[...l].map((t, i) => { const e = h('i', {text: t}); e.style.setProperty('--i', i + j * 5); return e; })))) : null; if (lead) pm.append(lead);
      const ord = {hp: 0, pic: 1, clue: 2, side: 3}, bon = (o.bonus || []).slice().sort((a, b) => (ord[a.k] ?? 1) - (ord[b.k] ?? 1)).map(b => { const e = h('span', {class: 'dz__b is-' + b.k, 'aria-label': b.t || ''}), t = b.k === 'clue' && (RUN.R().clue || ''); if (t) e.append(h('span', {class: 'dz__slip'}, h('i', {text: t}))); else if (b.src) e.append(h('img', {src: b.src, alt: ''})); else e.innerHTML = STAT_IC.hp; if (b.n > 1) e.append(h('b', {text: '+' + b.n})); b.el = e; return b; }), plus = bon.reduce((s, b) => s + b.n, 0);
      row.append(...bon.map(b => b.el)); if (bon.length > 8) row.classList.add('many');
      const btn = (t, fn, c) => h('button', {class: 'dz__btn ' + (c || ''), text: t, onclick: e => { e.stopPropagation(); vibrate(8); fn(); }});
      const ui = {ask() {}, pips() {}, bar() {}, btn() {}, hold() {}, finder() {}, flash() {}, end() {}, fate(X, g) { me.X = X; me.g = g; fate(X, g); }};
      setTimeout(() => el.isConnected && g3.play('fate', 0, ui), 60);

      function fate(X, g) {
        const hz = X.hz(), D = X.dist(X.Y(.93), hz), F = X.dist(X.Y(.40), hz), px = (n, d) => n * d / X.f();
        g.pu = px(kind === 'end' ? 204 : 186, F); g.noCard = 1; X.hideP(1); g.own = 1;

        /* ---------- 钟：全场只用这一只。点一下就赶到下一个落点，什么都不跳过，只是快 ---------- */
        const Q = new Set(); let rush = 0;
        const later = (ms, fn) => { const q = {at: now() + ms, go() { Q.delete(q); el.isConnected && fn(); }}; Q.add(q); q.id = setTimeout(q.go, still() ? Math.min(ms, 120) : rush ? Math.min(ms, 40) : ms); return q; };
        const hurry = () => { if (rush) return; rush = 1; K.skip && me.st === 'roll' && K.skip(); [...Q].sort((a, b) => a.at - b.at).forEach((q, i) => { clearTimeout(q.id); q.id = setTimeout(q.go, 16 + i * 22); }); };
        const tween = (ms, f, done) => { if (still()) { f(1); return done && done(); } let t = 0, l = now(); const k = () => { if (!el.isConnected) return; const n = now(); t += (n - l) * (rush ? 5 : 1); l = n; const u = Math.min(1, t / ms); f(u); u < 1 ? requestAnimationFrame(k) : done && done(); }; k(); };
        /* 一样东西飞到 (x,y)，后面拖一点尾巴 */
        const lob = (e, x, y, ms, s1, done) => { const r = e.getBoundingClientRect(), p = pm.getBoundingClientRect(), z = p.width / pm.offsetWidth, x0 = (r.left - p.left + r.width / 2) / z, y0 = (r.top - p.top + r.height / 2) / z, P = PATH[look()] || PATH.stardust; let j = 0; e.style.zIndex = 6; tween(ms, u => { const q = P(u, x - x0, y - y0), s = 1 + Math.sin(u * Math.PI) * .22 - (1 - s1) * u * u * u; e.style.transform = `translate(${q[0]}px,${q[1]}px) rotate(${q[2]}deg) scale(${s})`; if (u * 7 > j && u < .9) { j++; const d = h('i', {class: 'dz__tr'}); d.style.left = x0 + q[0] + 'px'; d.style.top = y0 + q[1] + 'px'; pm.append(d); setTimeout(() => d.remove(), 320); } }, () => { e.style.zIndex = ''; done && done(); }); };

        /* ---------- 镜头：往前压、往后退 ---------- */
        const c0 = X.ct.slice(), A = X.fw(), R = X.rt(); let cz = 0, cq = 0, cx = 0, cp = 0; const cam = (z, x) => { cq = z; cp = x || 0; };
        /* ---------- 两颗骰子 ---------- */
        const K = me.die = DIE.make(X, {D, hidden: !!o.from, heat: 0, luck: o.first ? 0 : ST().luck}), RX = .25, Rd = F - 5, rx = X.W() * Rd / X.f() * RX, rival = me.rival = DIE.rest ? DIE.rest(X, {n: N, d: Rd, x: rx, scale: 1.34}) : null;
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
          cz += (cq - cz) * (1 - Math.exp(-dt * (cq < 0 ? 5 : 3.2))); cx += (cp - cx) * (1 - Math.exp(-dt * 5)); X.ct[0] = c0[0] + A[0] * cz + R[0] * cx; X.ct[1] = c0[1] + A[1] * cz + R[1] * cx;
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
        let cue = null; const arrow = () => { cue = X.cue('up', () => X.toy && !held && me.st === 'wait' ? X.V(K.pos.x, K.pos.y + 2.6, K.pos.z) : null); };
        function ready() { if (me.st !== 'in') return; me.st = 'wait'; rush = 0; taunt = now() + 2000; say(kind === 'end' ? o.sayEnd || SAY.end : o.say, 0); raw('talk', 1300); arrow(); if (!o.first) turn(ST().luck, 460); act.replaceChildren(btn('掷', () => cast(), 'sr')); }

        /* ---------- 拎起、甩出去 ---------- */
        const at = p => { const x = clamp((p.x - X.W() / 2) * D / X.f(), -px(150, D), px(150, D)), y = clamp(9.6 - (p.y - hz) * D / X.f(), K.r, 9); return [X.ahead(D, x), y]; };
        const mine = p => { const c = K.at ? K.at() : X.proj(K.pos.x, K.pos.y, K.pos.z); return Math.hypot(p.x - c.x, p.y - c.y) < 96; };
        const grab = p => { held = {l: p, h: [[p.x, p.y, now()]], mv: 0, p}; charge = 0; if (K.grab) K.grab(); else X.toy.run = 0; say(''); a.set('idle'); seen = ''; watch(); step(HOME[0] - 1.6, HOME[1], 4); pose.sq = -.06; vibrate(10); SFX.cue('grab'); };
        g.down = p => { if (me.st === 'ask' && mine(p)) return again(p); if (me.st === 'wait') { if (!held && mine(p)) grab(p); return; } if (me.st === 'roll' || me.st === 'sum' || o.after && me.st === 'done') hurry(); };
        g.move = p => { if (!held) return; const m = Math.hypot(p.x - held.p.x, p.y - held.p.y); K.spin(p.x - held.p.x, p.y - held.p.y); held.mv += m; charge = Math.min(1.1, charge + m / 620); if (held.mv > (held.tk || 40)) { held.tk = held.mv + 46; SFX.play('die', {v: .16, rate: 1.25}); vibrate(3); flinch(.18); } held.p = p; held.h.push([p.x, p.y, now()]); if (held.h.length > 6) held.h.shift(); };
        g.up = p => { if (!held) return; const q = held.h, a0 = q[0], a1 = q[q.length - 1], dt = Math.max(16, a1[2] - a0[2]), v = p && p.off ? [0, 0] : [(a1[0] - a0[0]) / dt, (a1[1] - a0[1]) / dt]; held = null; cast(v); };

        /* ---------- 滚：它的眼睛一直跟着。快停的时候，要是这几个数里有的够、有的不够，它就慌了 ---------- */
        const close1 = g0 => Math.abs(g0) < 2 ? 1 : Math.abs(g0) === 2 ? .85 : Math.abs(g0) === 3 ? .4 : 0;
        function cast(v) {
          if (me.st !== 'wait') return; me.st = 'roll'; rush = 0; rollAt = now(); shuf = 0; held = null; lead && lead.classList.add('bye'); cue && cue.off(); act.replaceChildren(); say(''); v || SFX.cue('grab'); SFX.play('whoosh', {v: .8});
          a.set('idle'); seen = ''; watch(); step(HOME[0] - 1.6, HOME[1], 5); pose.sq = .04; foe(.45);
          const n = roll(), lk = o.first ? 0 : ST().luck; me.lk = lk; me.lucky = n < 20 && n <= lk; const tense = n === 20 || me.lucky ? .7 : n >= N ? .5 * close1(n - N) : close1(n + plus - N), edge = q => { const b = (q || []).map(k => k + plus >= N || k <= lk); return b.includes(true) && b.includes(false); };
          K.throw(v, n, (k, d) => { d = d || {}; if (!el.isConnected || rush) return; if (k === 'bounce') { flinch(clamp(d.v || 0, .1, 1)); if (!d.i && rival && rival.hop) rival.hop(4); } else if (k === 'slow') { cam(.2 + .35 * tense); if (edge(d.near)) { pose.sq = .2; step(HOME[0] - 3, HOME[1], 5); say(SAY.edge, 900); } else pose.sq = .1; } }, {tense}).then(() => land(n, tense));
        }
        me.cast = cast;

        /* ---------- 落定 → 停 → 加成 → 比 ---------- */
        function land(n, tense) {
          me.st = 'sum'; me.landed = now(); pose.ln = 0; let tot = n; const gap = n + plus - N, sure = n >= N, near = !sure && Math.abs(gap) < 3, tone = sure ? 'sure' : near || gap >= 0 ? 'near' : 'far';
          SFX.cue(n === 20 ? 'crit' : 'slam'); vibrate(n === 20 ? [40, 40, 40, 40, 90] : 26);
          say(''); heat(1); if (!sure && plus) { pose.sq = -.05; raw('sniff'); } else watch();
          /* 落在幸运面上：小得可怜，加成一颗没动，看着就是输。它先得意，然后停一口气，剩下的归 win.js */
          if (me.lucky) { row.classList.add('hush'); heat(0); foe(1); seen = ''; pose.eye = null; pose.sq = 0; home(7); say(SAY.fool(n), BEAT.fool[0] + 120); later(130, () => { raw('talk', BEAT.fool[0]); X.squash(3); rival && rival.hop && rival.hop(8); }); later(BEAT.fool[0] + 130, () => { view('idle', 8); later(BEAT.fool[1], () => { row.classList.add('bye'); verdict(n, n); }); }); return; }
          /* 先算好谁会越过门槛：它前面的是一拍，它自己是一拍 */
          let sum = n, li = -1; bon.forEach((b, i) => { sum += b.n; if (li < 0 && !sure && sum >= N) li = i; }); const A1 = li < 0 ? bon : bon.slice(0, li), A2 = li < 0 ? [] : bon.slice(li + 1); let left = bon.length;
          const here = () => K.at ? K.at() : X.proj(K.pos.x, K.pos.y, K.pos.z), fin = () => later(!sure && gap < 0 && near && !o.first ? BEAT.short : o.first ? 0 : 60, () => verdict(n, tot));
          const hit = (b, leap) => { b.el.classList.add('used'); left--; tot += b.n; if (K.face) K.face(String(tot), {ms: 90}); hk = leap ? 1.3 : 1.1; SFX.bell(330 * Math.pow(2, Math.min(14, tot - n) * 2 / 12), 0, .09); SFX.play('tick', {v: .6}); vibrate(leap ? 46 : 8);
            if (leap) { X.puff(K.pos.x, K.pos.z, 5); rival && rival.hop && rival.hop(9); foe(.3); step(HOME[0] + 3, HOME[1] - .8, 9); X.squash(-7); cam(0); view('idle', 10); }
            else if (!sure) { flinch(.4); step(pose.d + .3, pose.x - .06, 7); }
            if (!left) fin(); };
          const send = (list, span, ms) => list.forEach((b, i) => later(list.length < 2 ? 0 : span * (1 - Math.pow(1 - i / (list.length - 1), 1.9)), () => { const p = here(); lob(b.el, p.x, p.y, ms, .35, () => hit(b)); }));
          const jump = () => { heat(.4); foe(1); say(SAY.wait, 620); view('walkb', 1); pose.sq = -.12; later(BEAT.breath * .6, () => { view('walkq', 1); pose.sq = 0; }); later(BEAT.breath, () => { const b = bon[li], p = here(); heat(1); b.el.classList.add('leap'); lob(b.el, p.x, p.y, BEAT.leap, .5, () => { hit(b, 1); send(A2, BEAT.rest, 170); }); }); };
          later(BEAT.hold[0] + (BEAT.hold[1] - BEAT.hold[0]) * (o.first ? 0 : sure ? .2 : tense), () => { if (!left) return fin(); if (n === 20) { row.classList.add('bye'); return later(80, () => verdict(n, tot + plus)); } send(A1, BEAT.pour[tone], BEAT.wing[tone]); if (li >= 0) later(A1.length ? BEAT.pour[tone] * (A1.length > 1) + BEAT.wing[tone] + 30 : 0, jump); });
        }
        /* 交给输赢组：从这里到它演完，阿蓬、两颗骰子的光都归它 */
        function verdict(n, tot) {
          const lucky = !!me.lucky, ok = lucky || tot >= N, luck = o.first ? 0 : ST().luck, again1 = !ok && !used && luck > 0; cam(0); pose.sq = pose.ln = 0; pose.eye = null; seen = ''; say(''); me.free = 1; rush = 0;
          me.st = again1 ? 'show' : 'done'; WIN.play({X, die: K, rival, pm, el, say, later, ok, n, luck: me.lk, landed: me.landed, total: n === 20 ? 20 : tot, need: N, crit: n === 20, lucky, kind, again: again1}).then(() => { rush = 0;
            if (!again1) return out({n, total: tot, ok, re: used, lucky}); me.free = 0; choose(n, tot); });
        }

        /* ---------- 只剩一颗星：它一步一步过来收你的骰子。再把骰子拎起来（或者点那颗星）就是再掷 ---------- */
        let take = null; const back = () => { bon.forEach((b, i) => { const m = b.el.style.transform; b.el.classList.remove('used'); if (still() || !m) { b.el.style.transform = ''; return; } const an = b.el.animate([{transform: m, opacity: 0}, {transform: 'none', opacity: 1}], {duration: 300, delay: i * 26, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards'}); b.el.style.transform = ''; }); };
        function choose(n, tot) {
          me.st = 'ask'; const L = ST().luck, star = btn('再掷', () => again(), 'pri dz__star2'), i = h('span', {class: 'dz__stars n' + L}, ...Array.from({length: L}, () => { const e = h('i', {class: 'dz__star'}); e.innerHTML = STAT_IC.luck; return e; })); star.prepend(i); star.setAttribute('aria-label', '花光 ' + L + ' 颗幸运，再掷一次');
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
          const p = K.at(), d = dot(), f = o.from, s0 = p.r / 66, s1 = f.w / 140; d.classList.add(r.lucky ? 'luck' : r.ok ? 'ok' : 'no'); d.append(h('b', {text: String(r.total)})); X.toy.m.visible = false; X.toy.sh && (X.toy.sh.visible = false); eyes(p.x);
          d.style.zIndex = 60; ph().append(d); close(r); let chip = null; later(0, () => { chip = [...(SCR || el).querySelectorAll('.dz-die')].pop(); if (chip) chip.style.visibility = 'hidden'; });
          const x0 = p.x, y0 = p.y; let u0 = 0, l = now(); const run = () => { const n = now(); u0 += (n - l) / 420; l = n; const u = Math.min(1, u0), e = u * u * (3 - 2 * u), x = x0 + (f.x + f.w / 2 - x0) * e, y = y0 + (f.y + f.w / 2 - y0) * e - Math.sin(u * Math.PI) * 40, z = s0 + (s1 - s0) * e; d.style.transform = `translate(${x - 70}px,${y - 70}px) scale(${z}) rotate(${e * -360}deg)`; if (u < 1 && d.isConnected) return requestAnimationFrame(run); if (chip) chip.style.visibility = ''; d.remove(); }; run();
        }
      }
    });
  }
  let force = null; const roll = () => { if (force) { const n = force; force = null; return n; } return 1 + Math.floor(Math.random() * 20); };
  return {open, D20, actor, still, BEAT, SAY, get cur() { return cur; }, set force(n) { force = n; }, get force() { return force; }};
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
  const _open = openChapter; openChapter = function () { const r = _open.apply(this, arguments); if (!S || S.g.xmas || !SCR || !SCR.querySelector('.rd')) return r; S.inEnding ? epilogue() : mid(); return r; };
  function mid() {
    const c = R(), s = S.stops[c.after - 1], f = FP(); if (!s || s.ci !== S.ci || !lines(c.side).length && !c.clue) return;
    const card = SCR.querySelector('.nx[data-i="' + s.i + '"]'), grp = card && card.closest('.grp').nextElementSibling, at0 = spots().filter(x => x[0] === c.after), q = at0[Math.min(c.p || 1, at0.length) - 1], p = grp && q && [...grp.querySelectorAll('.ln')].find(l => l.textContent.trim().endsWith(q[2])); if (!p) return;
    if (f.mid && f.mid.ok || f.start && f.start.ok && !lines(c.side).length) return side(p, c); if (f.mid) return void p.append(die(f.mid.total));
    const t = p.lastChild; if (t && t.nodeType === 3) t.data = t.data.replace(/。\s*$/, '');
    const b = h('button', {class: 'dz-dot', 'aria-label': c.ask}); b.innerHTML = DICE.D20; p.append(b); let seen = 0;
    const io = new IntersectionObserver(q => { if (!q[0].isIntersecting || seen || !SCR) return; seen = 1; io.disconnect(); if (PET.p && PET.p.say) setTimeout(() => b.isConnected && !f.mid && PET.p && PET.p.say(c.ask), 700); }, {threshold: 1, rootMargin: '-130px 0px -220px 0px'}); io.observe(b);
    b.addEventListener('click', e => { e.stopPropagation(); if (b.disabled) return; b.disabled = true; vibrate(10); stopReading && stopReading(); const q = b.getBoundingClientRect(), k = ph().getBoundingClientRect(), z = k.width / 390;
      DICE.open({need: c.mid, say: c.ask, bonus: bonus(), from: {x: (q.left - k.left) / z, y: (q.top - k.top) / z, w: q.width / z}}).then(r => { f.mid = r; b.replaceWith(die(r.total, r.ok, r.lucky)); if (r.ok) { gotClue(c); side(p, c, 1); } else { const l = h('p', {class: 'ln', text: c.miss}); l._revealed = true; p.after(l); grow([l]); } }); });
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
    f.busy = 1; const c = R(), b = SCR.querySelector('.ec-go'), k = ph().getBoundingClientRect(), z = k.width / 390, q = b && b.offsetParent ? b.getBoundingClientRect() : {left: k.left + 172 * z, top: k.top + 600 * z, width: 46 * z, height: 46 * z}; const y = clamp((q.top + q.height / 2 - k.top) / z, 200, 780), x = (q.left + q.width / 2 - k.left) / z; if (b) b.style.visibility = 'hidden';
    DICE.open({need: c.end, end: 1, say: '最后一次，我陪你掷。', bonus: bonus(1), from: {x: x - 23, y: y - 23, w: 46}}).then(r => { f.end = r; f.busy = 0; S.ending = tail(S.ending || S.g.chapters.find(x => x.end), r.ok); go(); }); };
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
  function start() {
    pan = 0;
    const c = R();
    DICE.open({need: c.need, first: 1, lead: c.lead == null ? RUNS.LEAD : c.lead, say: String(c.say || '').replace(/\d+/, c.need), after: (r, x) => {
      const go = () => { x.row.remove(); x.act.replaceChildren(); points(r, x); }, extra = r.n < 6 ? 6 - r.n : 0; r.base = Math.max(6, r.n);
      if (r.ok && c.clue) clue(c, x, go); else if (extra) share(extra, r, x, go); else if (!r.ok && c.clue) tuck(x, go); else { if (!r.ok) x.say(SAY.none, 1500); x.later(r.ok ? 120 : 700, go); }
    }}).then(r => { FP().start = r; if (r.ok) gotClue(c); S.opened = true; openChapter(); });
  }
  /* 地上一点在屏幕上的位置和远近（d 从镜头原来的位置算起，x 往右） */
  const spot = (x, d, sx, y) => { const X = x.X, A = X.fw(), R = X.rt(), p = x.ground(d, sx), c = X.ct, z = (p[0] - c[0]) * A[0] + (p[1] - c[1]) * A[1]; const q = X.proj(p[0], y || 0, p[1]); return {x: q.x, y: q.y, k: X.f() / Math.max(4, z)}; };
  /* 镜头退多远：退到两颗骰子都在下面那块东西的上沿以上，纸条、横杠、按钮谁也盖不着它们 */
  let pan = 0; const back = (x, top, least) => { const X = x.X, d = x.local(x.K.pos)[0]; let c = least || 0; while (c < 18 && X.hz() + 9.6 * X.f() / (d + c) + x.K.r * .35 * X.f() / (d + c) > top - 14) c += .5; x.cam(-c, pan); return c; };
  const ease = u => u * u * (3 - 2 * u);
  /* 赢了：它不情愿地把纸条从自己脚边推过来。走两步，停下来舍不得，再走两步，最后一把推到你手里 */
  function clue(c, x, go) {
    const e = h('div', {class: 'dz__paper', role: 'status', text: c.clue}), X = x.X, still = DICE.still(); e.style.visibility = 'hidden'; x.pm.append(e); const H = e.offsetHeight, W = e.offsetWidth, PW = x.pm.offsetWidth, mx = PW / 2, endY = x.pm.offsetHeight - 106 - H / 2, cz = back(x, endY - H / 2, 4);
    const ready = () => { e.style.transform = `translate(${mx}px,${endY}px) translate(-50%,-50%) rotate(-1.2deg)`; e.style.visibility = ''; e.classList.add('dz__clue', 'mine'); x.act.replaceChildren(x.btn('收进背包', keep, 'pri')); };
    let got = 0; const keep = () => { if (got) return; got = 1; x.act.replaceChildren(); vibrate(14); SFX.play('paper', {v: .5}); go(); x.tween(300, u => { const k = u * u; e.style.transform = `translate(${mx}px,${endY + k * 330}px) translate(-50%,-50%) rotate(${-1.2 - k * 9}deg) scale(${1 - k * .45},${(1 - k * .45) * (1 - .5 * Math.min(1, u * 2))})`; }, () => e.remove()); };
    if (still) return ready();
    /* 纸在它脚前：z 跟着它走，躺在地上，越近越大 */
    /* 纸条总从左边推过来，它自己那颗在右边，谁也不挡谁。骰子太靠左、过不去，镜头就往左挪一点 */
    let [d, sx] = x.local({x: X.pos[0], z: X.pos[1]}), on = 1, push = 0; const tilt = 63, D1 = x.HOME[0] - 12, f = X.f(), [dd, dl] = x.local(x.K.pos), gap = z => 3.2 * f / (z + cz) + x.K.r * 1.2 * f / (dd + cz) + 10, k1 = f / (D1 - 3.2 + cz), dx = Math.max(mx + dl * f / (dd + cz), gap(D1 - 3.2) + 2.7 * k1);
    pan = Math.min(0, dl - (dx - mx) * (dd + cz) / f); x.cam(-cz, pan);
    const side = (z, s) => Math.min(s, (dx - gap(z) - mx) * (z + cz) / f + pan), X1 = side(D1 - 3.2, 9) + .5;
    const lay = () => { if (!on || !e.isConnected) return; const q = spot(x, d - 3.2, side(d - 3.2, sx - .5)), s = q.k * 6.4 / W, u = push, cx = q.x + (mx - q.x) * u * u, cy = q.y + (endY - q.y) * u, k = s + (1 - s) * u * u; e.style.transform = `translate(${cx}px,${cy}px) translate(-50%,-50%) perspective(900px) rotateX(${tilt * (1 - u)}deg) rotate(${-7 * (1 - u) - 1.2 * u}deg) scale(${k})`; e.style.visibility = ''; if (u < 1) requestAnimationFrame(lay); else { on = 0; ready(); } };
    x.say(''); lay();
    const walk = (d0, x0, ms, fn) => { const a = d, b = sx; let n = 0; x.view('walkf', 1); x.X.raw('walkf'); x.tween(ms, u => { const k = 1 - Math.pow(1 - u, 1.4); d = a + (d0 - a) * k; sx = b + (x0 - b) * k; const p = x.ground(d, x.clear(d, sx)); X.pos[0] = p[0]; X.pos[1] = p[1]; if (u * 4 > n) { n++; X.squash(-1.7); X.tone(150, .03, .05); } }, fn); };
   
    walk(D1 + 6.5, (sx + X1) / 2, 350, () => { x.view('walkr', 1); X.sh.vs += 2.4; x.later(170, () => walk(D1, X1, 270, () => { x.raw('sad', 260); x.say(SAY.give, 1300); x.later(110, () => { x.raw('poke', 900); X.squash(-5); vibrate(20); SFX.play('paper', {v: .6}); x.tween(340, u => { push = Math.min(.999, 1 - Math.pow(1 - u, 2.6)); }, () => { push = 1; x.later(620, () => walk(x.HOME[0], x.HOME[1], 700, () => { x.raw('sad', 6e5); })); }); }); })); });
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
  /* 点数落成一条横杠，两个把手拨开三份 */
  function points(r, x) {
    const N = r.base, v = deal(N), bar = h('div', {class: 'dz__bar'}), nums = h('div', {class: 'dz__nums'}), box = h('div', {class: 'dz__pts'}, nums, bar), W0 = Math.min(342, x.pm.offsetWidth - 48), u = Math.min(W0 / N, 38), L0 = (W0 - N * u) / 2, cell = [], out = {};
    KS.forEach(k => { const b = h('b'), s = h('span'); s.innerHTML = STAT_IC[k]; s.append(STAT_META[k].n.replace('值', '')); out[k] = b; nums.append(h('div', {class: 'k-' + k}, b, s)); });
    for (let i = 0; i < N; i++) { const e = h('i'); e.style.cssText = `left:${L0 + i * u + 1}px;width:${u - 2}px`; cell.push(e); bar.append(e); }
    const H = [0, 1].map(j => { const b = h('button', {'aria-label': j ? '体力和幸运之间' : '生命和体力之间', onkeydown: e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); e.stopPropagation(); mv(j, cut(j) + d); } }}); bar.append(b); return b; });
    const cut = j => j ? v.hp + v.sta : v.hp;
    const mv = (j, p) => { const o = {...v}; let a = v.hp, b = v.hp + v.sta; if (j === 0) { a = clamp(p, Math.max(0, N - 15), Math.min(5, N)); b = clamp(b, a, a + 10); } else { b = clamp(p, N - 5, Math.min(N, 15)); a = clamp(a, Math.max(0, b - 10), Math.min(5, b)); } b = clamp(b, Math.max(a, N - 5), Math.min(N, a + 10)); a = clamp(a, b - 10, Math.min(5, b)); v.hp = a; v.sta = b - a; v.luck = N - b; if (KS.some(k => o[k] !== v[k])) { x.X.tone(330 + p * 22, .03, .07); vibrate(5); } draw(); if (o.luck !== v.luck) lucky(v.luck, 170); };
    /* 幸运有几颗，台上那颗就有几个数变暖；转过来给你看，拖满就是金的 */
    const lucky = (n, ms) => { x.K.luck && x.K.luck(n, {ms}); x.turn(n, ms + 90); };
    const draw = () => { cell.forEach((e, i) => { e.className = i < v.hp ? 'k-hp' : i < v.hp + v.sta ? 'k-sta' : 'k-luck'; }); KS.forEach(k => { out[k].textContent = v[k]; }); let a = L0 + v.hp * u, b = L0 + (v.hp + v.sta) * u; if (b - a < 26) { const m = clamp((a + b) / 2, 13, W0 - 13); a = m - 13; b = m + 13; } H[0].style.left = a + 'px'; H[1].style.left = b + 'px'; };
    let d = null; const px = e => { const q = bar.getBoundingClientRect(); return (e.clientX - q.left) / q.width * W0; };
    bar.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); const p = px(e), a = parseFloat(H[0].style.left), b = parseFloat(H[1].style.left); d = Math.abs(p - a) <= Math.abs(p - b) ? 0 : 1; H[d].focus({preventScroll: true}); try { bar.setPointerCapture(e.pointerId); } catch (_) {} });
    bar.addEventListener('pointermove', e => { if (d != null) mv(d, Math.round((px(e) - L0) / u)); }); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => bar.addEventListener(n, () => { d = null; }));
    x.foot.insertBefore(box, x.act); draw(); back(x, x.pm.offsetHeight - 34 - 64 - box.offsetHeight);
    /* 骰子里的光一点一点漏下来，落成横杠；光漏完，骰子就暗了 */
    x.K.glow && x.K.glow(null); if (DICE.still()) { x.heat(.1); lucky(v.luck, 1); } else { const z = bar.getBoundingClientRect(), p = x.pm.getBoundingClientRect(), f = p.width / x.pm.offsetWidth, q = x.K.at ? x.K.at() : {x: 195, y: 520}, by = (z.top - p.top) / f + 28, bx = (z.left - p.left) / f; let n = 0; KS.forEach(k => { out[k].textContent = 0; }); const cnt = {hp: 0, sta: 0, luck: 0}; H.forEach(b => { b.style.opacity = 0; }); x.heat(1);
      cell.forEach((e, i) => { const k = e.className.slice(2), ex = bx + L0 + (i + .5) * u, dx = q.x - ex, dy = q.y - by; e.style.opacity = 0; x.later(60 + 560 * Math.pow(i / N, .72), () => { e.style.opacity = 1; e.classList.add('air'); x.tween(330, t => { const m = ease(t), r = 1 - m; e.style.transform = `translate(${dx * r + Math.sin(t * Math.PI) * (dx > 0 ? 22 : -22)}px,${dy * (1 - t * t)}px) scale(${1 + r * (12 / Math.max(6, u - 2) - 1)},${1 - r * .57})`; }, () => { e.style.transform = ''; e.classList.remove('air'); n++; out[k].textContent = ++cnt[k]; if (k === 'luck') lucky(cnt.luck, 150); x.heat(1 - .92 * n / N); x.X.tone(330 + i * 22, .03, .05); vibrate(4); if (n === N) { draw(); H.forEach(b => { b.style.transition = 'opacity .18s'; b.style.opacity = 1; }); } }); }); }); }
    x.act.replaceChildren(x.btn('出发', () => { const s = ST(); KS.forEach(k => { s[k] = v[k]; }); r.v = {...v}; x.act.replaceChildren(); x.raw('poke', 900); x.X.hop(1); x.later(260, () => x.close(r)); }, 'pri'));
  }

  return {start, deal, points, clue, SAY};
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
  const FSH = `precision highp float;varying vec3 w;varying vec3 e;uniform float k,t,pool,da,wet,rain,snow,sun,neon,light,rise;uniform vec3 dc,lit,ink,ac,ac2;uniform vec2 p1,p2,o;uniform vec4 rp[4];uniform sampler2D tx;uniform float hasTx,vf;
float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}
vec4 A=vec4(0.);void over(vec3 c,float a){a=clamp(a,0.,1.);A=vec4(mix(A.rgb*A.a,c,a),1.)*vec4(1.,1.,1.,a+A.a*(1.-a));if(A.a>.0001)A.rgb/=A.a;}
float ln(float x,float wd){float f=abs(fract(x-.5)-.5),q=fwidth(x);return (1.-smoothstep(wd,wd+q*1.3,f))*clamp(wd*2.6/max(q,.0001),0.,1.);}
float grain(vec2 p,float s,float r,float den,float sp){vec2 q=p*s,i=floor(q),f=fract(q)-.5;vec2 j=vec2(H(i+1.7),H(i+9.2))-.5;float b=H(i+4.4);if(b>den)return 0.;vec2 a=fwidth(q);float ax=max(r,a.x*.8),ay=max(r,a.y*.8);vec2 g=(f-j*.7)/vec2(ax,ay);return exp(-dot(g,g)*1.6)*clamp(r*r/(ax*ay)*3.,0.,1.)*(.55+.45*sin(t*sp+b*90.));}
void main(){vec2 p=w.xz,c=p-o;float d=length(e),z=-e.z,sx=e.x/max(z,.1);
vec2 q1=(p-p1-vec2(0.,-1.6))/vec2(3.3,5.4),q2=(p-p2-vec2(0.,-3.))/vec2(9.,11.);float g1=exp(-dot(q1,q1)),g2=exp(-dot(q2,q2)),pl=max(g1,g2*.9);float far=1.;
float rg=0.;for(int i=0;i<4;i++){float a=rp[i].z;if(a>=0.){float r=length(p-rp[i].xy),R=a*13.;rg+=rp[i].w*exp(-pow((r-R)/(.25+a*.9),2.))*(1.-a);}}
if(k<.5){float D=clamp(pl*1.25+.16,0.,1.);float s=grain(p,1.1,.075,.55*D,1.1)*.9+grain(p+3.3,2.3,.10,.75*D,.7)*.62+grain(p+7.1,4.7,.13,.9*D,.4)*.38;over(lit,pl*pool);over(ink,clamp(s*(.5+pl*.75)*(1.+rg*3.),0.,.95)*far);over(ink,rg*.16*far);}
else if(k<1.5){vec2 u=vec2(c.x*62.2/410.+.5,c.y*62.2/864.);vec3 b=texture2D(tx,u).rgb;float cr=c.x*62.2/410.+.5,a=fract(cr+.5)-.5,b2=fract(c.y/21.+.5)-.5;float fo=vf*(smoothstep(.0,.004,a)*smoothstep(.06,.0,a)-smoothstep(.0,.004,-a)*smoothstep(.06,.0,-a))+.22*(smoothstep(.0,.003,b2)*smoothstep(.07,.0,b2)-smoothstep(.0,.003,-b2)*smoothstep(.07,.0,-b2));over(b,far*hasTx);over(lit,pl*pool*(1.+.25*N(p*3.)));over(fo>0.?vec3(1.):vec3(0.),abs(fo)*(light>.5?.10:.13)*far);over(vec3(0.),(1.-pl)*(light>.5?.035:.10)*far);}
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
  function shade(host, K) { const c = shot(24, 52), top = avg(c, .055, .125), il = lum(K.ink), to = il > .4 ? [0, 0, 0] : [255, 255, 255]; let a = 0; while (a < .6 && con(il, lum(mix(top, to, a))) < 4.8) a += .02; const w = SCR && SCR.querySelector('canvas.world'); if (SCR) SCR.querySelectorAll('.st-shade').forEach(e => e.remove()); if (a && w) { const e = h('i', {class: 'st-shade'}); e.style.backgroundImage = `linear-gradient(rgba(${to},${a.toFixed(2)}) 96px,rgba(${to},0) 190px)`; w.after(e); requestAnimationFrame(() => e.classList.add('on')); } ph().classList.toggle('dz-key', a > 0); }

  /* 铺在地上的东西（我的地面、别人打在地上的光）到了远处一律融进背景：按屏幕上离地平线多少像素算，所以多亮都没有硬边 */
  const MELT = 170, fwd = T3 && new T3.Vector3();
  function melt(m) { const mt = m.material; if (mt._melt) return m; mt._melt = 1; const u = mt.uniforms, pre = mt.blending === T3.CustomBlending && mt.blendSrc === T3.OneFactor; u.stH = {value: 1e5}; u.stR = {value: 1}; mt.fragmentShader = mt.fragmentShader.replace(/void\s+main\s*\(\s*\)/, 'uniform float stH,stR;void stMain()') + `\nvoid main(){stMain();float q=clamp((stH-gl_FragCoord.y)/stR,0.,1.);q=q*q*(3.-2.*q);gl_FragColor${pre ? '' : '.a'}*=q;}`;
    const old = m.onBeforeRender; m.onBeforeRender = function (R, s, cam) { old && old.apply(this, arguments); const H = R.getDrawingBufferSize(new T3.Vector2()).y; cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize().multiplyScalar(1e4).add(cam.position); fwd.y = 0; fwd.project(cam); u.stH.value = (fwd.y * .5 + .5) * H; u.stR.value = MELT * H / (R.domElement.clientHeight || H); mt.uniformsNeedUpdate = true; }; return m; }
  const wide = o => o && o.isMesh && o.material && o.material.isShaderMaterial && o.geometry.parameters && o.geometry.parameters.width >= 100;

  const v3 = c => ({value: new T3.Vector3(c[0] / 255, c[1] / 255, c[2] / 255)});
  function floor(sc, K, host, act) {
    const g = sc.children.find(m => m.isMesh && m.renderOrder === -10); if (!g) return; const L = look(), W = world(), m = L === 'survival' ? WXG[W ? W.weather : WEATHER_OF[pal()]] || WXG.rain : L === 'cyber' ? TMG[W ? W.time : TIME_OF[pal()]] || TMG.night : {}, ink = K.ink, f = n => ({value: m[n] || 0});
    const lit = K.b ? [255, 252, 244] : L === 'paper' ? [255, 206, 138] : L === 'survival' ? mix(ink, [190, 210, 235], .5) : L === 'cyber' ? mix(rgb(css('--ink')), rgb(css('--acc2')), .3) : mix(ink, rgb(css('--acc')), .5);
    const u = {k: {value: KIND[L] == null ? 1 : KIND[L]}, t: {value: 0}, pool: {value: K.b ? .22 : L === 'survival' ? .22 : L === 'cyber' ? .22 : .27}, da: {value: 0}, dc: v3(K.low), wet: f('wet'), rain: f('rain'), snow: f('snow'), sun: f('sun'), neon: f('neon'), light: {value: K.b ? 1 : 0}, rise: {value: 1}, lit: v3(lit), ink: v3(L === 'survival' && K.b ? [255, 255, 255] : ink), ac: v3(rgb(css('--acc'))), ac2: v3(rgb(css('--acc2'))), p1: {value: new T3.Vector2(0, -29)}, p2: {value: new T3.Vector2(-6, -54)}, o: {value: new T3.Vector2(0, -15)}, rp: {value: [0, 1, 2, 3].map(() => new T3.Vector4(0, 0, -1, 0))}, tx: {value: L === 'paper' ? paperTex() : null}, hasTx: {value: L === 'paper' ? 1 : 0}, vf: {value: L === 'paper' && (PAPER[pal()] || {}).ruled ? 0 : .6}};
    g.material.dispose(); g.material = new T3.ShaderMaterial({uniforms: u, transparent: true, depthWrite: false, extensions: {derivatives: true}, vertexShader: VSH, fragmentShader: FSH});
    /* 湿地上有阿蓬的倒影 */
    let pm = null, ref = null; if (m.wet > .3) { sc.traverse(o => { if (o.isMesh && o.material.map && o.material.map.image === act.cv) pm = o; }); if (pm) { const mt = new T3.ShaderMaterial({uniforms: {m: {value: pm.material.map}, a: {value: .34 * m.wet}, t: u.t}, transparent: true, depthTest: false, depthWrite: false, side: T3.DoubleSide, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D m;uniform float a,t;void main(){float h=clamp(v.y,0.,1.);vec4 c=texture2D(m,v+vec2(sin(v.y*46.+t*1.7)*.012*h,0.),h*2.);gl_FragColor=vec4(c.rgb,c.a*a*pow(1.-h,1.5)*smoothstep(0.,.05,v.x)*smoothstep(1.,.95,v.x));}'}); ref = new T3.Mesh(pm.geometry, mt); ref.renderOrder = -6; ref.frustumCulled = false; pm.parent.add(ref); } }
    const st = G3 = {u, host, K, ripple(x, z, v) { const s = u.rp.value; st.i = ((st.i || 0) + 1) % 4; s[st.i].set(x, z, 0, v); }}; let last = 0, py = 9, dn = 0, x0 = null, da = 0, seen = 0;
    g.onBeforeRender = (R, s, cam) => { const n = performance.now(), dt = Math.min(.05, (n - (last || n)) / 1000); last = n; if (on) calm(W); u.t.value = n / 1000 % 900; const e = 1 - Math.exp(-dt * 6), toy = X && X.toy; if (!x0) { x0 = 1; u.o.value.set(cam.position.x, cam.position.z - 9.7); }
      u.da.value += (da - u.da.value) * e; if (toy && toy.m && !seen && DICE.cur && DICE.cur.st === 'wait') { seen = 1; const m = toy.m, old = m.onAfterRender; let n0 = 0; m.onAfterRender = function (R, s, cam) { old && old.apply(this, arguments); if (++n0 < 12) return; m.onAfterRender = old; const d = look1(R, m, cam); if (d == null) return; const w = under(K, lit, u.pool.value, d); st.die = [d, w.a]; if (w.a) { u.dc.value.set(...w.c.map(v => v / 255)); da = w.a; } }; }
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
  const DEF = {hp: 2, sta: 3, hits: 3}, COL = {hp: '#ff453a', sta: '#ffb800'}, X0 = 16, X1 = 374, Y0 = 172, Y1 = 816, R = 15, G = 620, TAU = Math.PI * 2;
  const POS = [[], [[190, 350]], [[112, 310], [272, 455]], [[94, 290], [292, 350], [128, 505]], [[90, 280], [292, 292], [104, 480], [282, 500]], [[82, 270], [306, 280], [194, 385], [84, 515], [300, 520]]], NOTE = [523, 587, 659, 784, 880, 1046, 1175, 1318, 1568];
  const SAY = {hp: ['没心了。摇一摇，撞回来！', '活过来了！'], sta: ['走不动了。摇一摇，撞回来！', '有劲了，走！'], hand: '按住屏幕，来回晃！'};
  const cfg = () => ({...DEF, ...((S && RUNS[S.g.id] || {}).ball || {})}), still = () => DICE.still(), look = () => ph().dataset.look || 'stardust', seed = i => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5; return v - Math.floor(v); }, ez = t => 1 - Math.pow(1 - t, 3);
  let cur = null, sensor = 0;

  /* 一格怎么被填满，四种材料四种填法：一粒粒落进去；一张纸从底下推上来；一道道划满；一截截亮起来 */
  const FILL = {
    stardust(c, t, S0, s, col, ink) { S0.line.forEach((q, i) => { if (i % 2) return; c.globalAlpha = .55 + .3 * Math.sin(t.t * 2 + i); c.fillStyle = ink; c.beginPath(); c.arc(q[0] * s, q[1] * s, 1.15, 0, TAU); c.fill(); }); const a = t.sorted || (t.sorted = S0.fill.slice().sort((a, b) => b.y - a.y)), n = Math.round(a.length * t.u); c.fillStyle = col; for (let i = 0; i < n; i++) { const q = a[i], k = t.k * 26, x = q.x * s + Math.cos(q.a) * k * seed(i), y = q.y * s + Math.sin(q.a) * k * seed(i + 7); c.globalAlpha = .7 + .3 * Math.sin(q.w + t.t * 5); c.beginPath(); c.arc(x, y, q.r * 1.25, 0, TAU); c.fill(); } },
    paper(c, t, S0, s, col, ink, k) { c.save(); c.scale(s, s); c.translate(-12, -t.mid); c.save(); c.clip(S0.P); const y = 22 - 19.5 * t.u; const edge = d => { c.beginPath(); c.moveTo(0, 26); for (let i = 0; i <= 16; i++) c.lineTo(i * 1.5, y + d + (seed(i + 3) - .5) * 1.3 + Math.sin(i + t.t * 3) * .25 * t.k); c.lineTo(24, 26); c.closePath(); c.fill(); }; if (t.u > .01) { c.fillStyle = '#fff8ea'; edge(-.75); c.fillStyle = col; edge(0); } c.restore(); c.restore(); c.globalAlpha = .9; c.strokeStyle = ink; c.lineWidth = 2.4; c.lineJoin = 'round'; c.beginPath(); S0.line.forEach((q, i) => { const x = q[0] * s + (seed(i) - .5) * 1.3, y = q[1] * s + (seed(i + 50) - .5) * 1.3; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); c.stroke(); },
    survival(c, t, S0, s, col, ink) { c.save(); c.scale(s, s); c.translate(-12, -t.mid); c.clip(S0.P); c.lineCap = 'round'; const N = 30; for (let i = 0; i < N * t.u; i++) { const y = 23 - i * .78, w = (seed(i * 3) - .5) * 1.6; c.globalAlpha = .62 + .38 * seed(i + 5); c.strokeStyle = col; c.lineWidth = .62 + .34 * seed(i); c.beginPath(); c.moveTo(1, y + 1.6 + w); c.lineTo(23, y - 2.4 + w * .4); c.stroke(); } c.restore(); c.strokeStyle = ink; c.lineJoin = c.lineCap = 'round'; for (let p = 0; p < 3; p++) { c.globalAlpha = .75 - p * .2; c.lineWidth = 2.2 - p * .5; c.beginPath(); S0.line.forEach((q, i) => { const x = q[0] * s + (seed(i * 2 + p * 91) - .5) * (3 + p * 2.4), y = q[1] * s + (seed(i * 2 + 1 + p * 91) - .5) * (3 + p * 2.4); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); c.stroke(); } },
    cyber(c, t, S0, s, col) { const L = S0.line, n = L.length - 1, path = (a, b) => { c.beginPath(); for (let i = a; i <= b; i++) { const q = L[((i % n) + n) % n]; i > a ? c.lineTo(q[0] * s, q[1] * s) : c.moveTo(q[0] * s, q[1] * s); } }; c.lineCap = c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = '#5b616e'; path(0, n); c.stroke(); if (t.u < .01) return; const m = Math.round(n * t.u / 2), on = t.k > .35 && (t.t * 22 | 0) % 3 === 0 ? .25 : 1; c.globalAlpha = on; c.shadowColor = col; c.shadowBlur = 24; c.strokeStyle = col; path(-m, m); c.stroke(); c.shadowBlur = 0; c.lineWidth = 2.2; c.strokeStyle = '#fff'; c.stroke(); if (t.u > .98) { c.globalAlpha = .16; c.fillStyle = col; path(0, n); c.fill(); } }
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
    const me = cur = {k}; HEAL.on = 1; stopReading && stopReading(); JN.a.hush();
    const cv = h('canvas', {class: 'bb__c', width: 780, height: 1688, 'aria-hidden': 'true'}), g = cv.getContext('2d'), row = h('div', {class: 'bb__r'}), pet = DICE.actor(), bub = h('div', {class: 'pm__bub off', role: 'status'}), pw = h('div', {class: 'bb__p'}, bub, pet.cv), el = h('section', {class: 'bb', tabindex: '0', role: 'application', 'aria-label': (k === 'hp' ? '把心' : '把体力') + '撞满。摇手机，或者按方向键'}, cv, row, pw);
    const slots = Array.from({length: max}, (_, i) => { const e = h('i', {class: i < ST()[k] ? '' : 'off'}); e.innerHTML = STAT_IC[k]; row.append(e); return e; }); row.style.color = COL[k]; row.classList.toggle('many', max > 5);
    ph().append(el); ph().classList.add('bb-on'); requestAnimationFrame(() => { el.classList.add('on'); el.focus({preventScroll: true}); });
    const say = t => { clearTimeout(me.bt); if (!t) return bub.classList.add('off'); bub.textContent = t; bub.classList.remove('off'); me.bt = setTimeout(() => bub.classList.add('off'), 1900 + t.length * 120); };
    const Sh = FEEL.shape(k), s = n < 3 ? 5.1 : n < 4 ? 4.4 : 3.6, ink = (getComputedStyle(SCR && SCR.querySelector('.rd') || ph()).getPropertyValue('--ink') || '#fff').trim(), L = FILL[look()] ? look() : 'stardust', face = DOT.face(R), T = POS[n].map((p, i) => ({x: p[0], y: p[1], n: 0, u: 0, k: 0, t: i, mid: FEEL.MID[k], hit: 0, a: 0, born: 260 + i * 160}));
    const b = {x: o.x || 230, y: o.y || 190, vx: 60, vy: 0, sq: 0, sa: 0, r: 0}, tr = [], rings = [], P = {x: 312, y: 752, r: 54, at: 0}; let last = performance.now(), t0 = last, id = 0, idle = 0, total = 0, left = n, hand = null, O = [0, 0], OT = [0, 0], moved = 0, over = 0, wall = 0, hd = 0, told = 0;
    pet.set('talk', 1700); setTimeout(() => cur === me && say(SAY[k][0]), 500); SFX.play('whoosh');

    const push = (x, y) => { b.vx += x; b.vy += y; const m = Math.hypot(b.vx, b.vy); if (m > 1650) { b.vx *= 1650 / m; b.vy *= 1650 / m; } };
    const boom = (x, y, v, nx, ny) => { b.sq = Math.min(.42, v / 2600); b.sa = Math.atan2(ny, nx); if (v > 260) rings.push({x, y, t: 0, v: v / 1650}); };
    function kick(now) { P.at = now; pet.set('poke', 700); SFX.play('hop', {v: .8}); vibrate(14); const a = T.filter(q => q.n < HITS), q = a[Math.floor(Math.random() * a.length)]; if (!q) return; const f = .46, tx = q.x + (Math.random() - .5) * 40; b.vx = (tx - b.x) / f; b.vy = (q.y + 26 - b.y) / f - .5 * G * f; boom(b.x, b.y, 700, b.vx, b.vy); if (!still()) pet.cv.animate([{transform: 'none'}, {transform: 'scale(1.08,.9)', offset: .2}, {transform: 'translateY(-16px) scale(.96,1.05)', offset: .5}, {transform: 'none'}], {duration: 380, easing: 'ease-out'}); }
    function score(q, v, now) {
      if (now - q.hit < 190 || v < 150) return; q.hit = now; q.n = Math.min(HITS, q.n + (!moved && now - P.at < 900 ? 2 : 1)); q.k = 1; total++; SFX.play('knock', {v: clamp(v / 900, .35, .9), pan: (q.x - 195) / 220}); SFX.bell(NOTE[Math.min(NOTE.length - 1, total - 1 + (9 - Math.min(9, n * HITS)))], 0, .1); vibrate(q.n < HITS ? 16 : [20, 30, 40]); if (!still()) el.animate([0, 1, -.7, .35, 0].map(d => ({translate: d * 5 + 'px ' + d * 3 + 'px'})), {duration: 220});
      if (q.n < HITS) return; left--; const i = slots.findIndex(e => e.classList.contains('off') && !e._go), e = slots[i]; if (e) e._go = 1; q.full = now + 260; q.slot = e; if (left) return; over = 1; }
    function land(q) { q.gone = 1; const e = q.slot; if (e) { e.classList.remove('off'); if (!still()) e.animate([{transform: 'scale(2)'}, {transform: 'scale(.85)', offset: .6}, {transform: 'none'}], {duration: 340, easing: 'ease-out'}); } statAdd(k, 1, '撞回来的'); SFX.cue('full', T.filter(x => x.gone).length); vibrate(16); if (!T.every(x => x.gone)) return; pet.set('cheer', 1800); say(SAY[k][1]); SFX.play('hop', {at: .1}); setTimeout(close, still() ? 700 : 1500); }
    function close() { if (me.dead) return; me.dead = 1; el.classList.remove('on'); ph().classList.remove('bb-on'); ph().style.translate = ''; off(); setTimeout(() => { el.remove(); PET.actors.delete(pet); }, 420); setTimeout(() => { if (cur === me) cur = null; HEAL.on = 0; paintStats(); me.res(); }, 260); }

    function step(dt, now) {
      const live = now - t0 > 520, tl = typeof TILT !== 'undefined' && TILT.__fromDevice, ground = b.y > Y1 - R - 2; b.vx += (tl ? TILT.x * 900 : ground ? clamp(P.x - 30 - b.x, -1, 1) * 420 : 0) * dt; b.vy += G * (tl ? clamp(.55 + TILT.y * .6, -.6, 1) : 1) * dt; const fr = Math.exp(-dt * (ground ? .5 : .16)); b.vx *= fr; b.vy *= Math.exp(-dt * .16);
      const N = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / 9)); for (let i = 0; i < N; i++) { b.x += b.vx * dt / N; b.y += b.vy * dt / N; let v = 0, nx = 0, ny = 0; if (b.x < X0 + R) { b.x = X0 + R; v = -b.vx; b.vx = Math.abs(b.vx) * .76; nx = 1; } else if (b.x > X1 - R) { b.x = X1 - R; v = b.vx; b.vx = -Math.abs(b.vx) * .76; nx = -1; } if (b.y < Y0 + R) { b.y = Y0 + R; v = Math.max(v, -b.vy); b.vy = Math.abs(b.vy) * .76; ny = 1; } else if (b.y > Y1 - R) { b.y = Y1 - R; v = Math.max(v, b.vy); b.vy = Math.abs(b.vy) < 46 ? 0 : -Math.abs(b.vy) * .6; ny = -1; } if (v > 90) { if (now - wall > 60) { SFX.play('knock', {v: clamp(v / 1500, .06, .6), rate: .85, pan: (b.x - 195) / 220}); if (v > 420) vibrate(6); } wall = now; boom(b.x, b.y, v, nx, ny); }
        if (!live) continue;
        for (const q of T) { if (q.full) continue; const dx = b.x - q.x, dy = b.y - q.y, d = Math.hypot(dx, dy) || 1, r = s * 9 + R; if (d >= r) continue; const ux = dx / d, uy = dy / d, w = -(b.vx * ux + b.vy * uy); b.x = q.x + ux * r; b.y = q.y + uy * r; if (w <= 0) continue; b.vx += (1.86 * w) * ux; b.vy += (1.86 * w) * uy; boom(b.x - ux * R, b.y - uy * R, w, ux, uy); score(q, w, now); }
        const dx = b.x - P.x, dy = b.y - P.y, d = Math.hypot(dx, dy) || 1; if (d < P.r + R && !over && now - P.at > 420) { const ux = dx / d, uy = dy / d, w = -(b.vx * ux + b.vy * uy); b.x = P.x + ux * (P.r + R); b.y = P.y + uy * (P.r + R); if (w > 0) { b.vx += 1.5 * w * ux; b.vy += 1.5 * w * uy; } if (now - P.at > (moved ? 900 : 700)) { if (!P.w) P.w = now; if (w > 240 || now - P.w > 340) { P.w = 0; kick(now); } } } }
      b.r += b.vx * dt / R; b.sq *= Math.exp(-dt * 11); if (Math.hypot(b.vx, b.vy) < 30 && !over) { idle += dt; if (idle > 2.4) { idle = 0; kick(now); } } else idle = 0;
      if (!told && !moved && !sensor && now - t0 > 4600) { told = 1; say(SAY.hand); pet.set('talk', 1200); }
      T.forEach(q => { q.t += dt; q.u += (q.n / HITS - q.u) * (1 - Math.exp(-dt * 10)); q.k *= Math.exp(-dt * 5); if (q.full && now > q.full && !q.gone) { q.f = Math.min(1, (q.f || 0) + dt / .46); if (q.f >= 1) land(q); } });
      for (let i = 0; i < 2; i++) { OT[i] *= hand ? 1 : Math.exp(-dt * 14); O[i] += (OT[i] - O[i]) * (1 - Math.exp(-dt * 26)); } if (!still() && (hand || Math.abs(O[0]) + Math.abs(O[1]) > .2)) ph().style.translate = O[0].toFixed(1) + 'px ' + O[1].toFixed(1) + 'px'; else if (ph().style.translate) ph().style.translate = '';
      tr.push([b.x, b.y, id++ % 997]); if (tr.length > 16) tr.shift(); rings.forEach(r => { r.t += dt / .36; }); while (rings[0] && rings[0].t >= 1) rings.shift();
    }
    function draw(now) {
      g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 390, 844);
      T.forEach((q, i) => { if (q.gone) return; const e = ez(clamp((now - t0 - q.born) / 420, 0, 1)); if (e <= 0) return; g.save(); let x = q.x, y = q.y, z = s; if (q.f) { const u = q.f * q.f * (3 - 2 * q.f), r = q.slot ? JN.u.rect(q.slot) : {x: 195, y: 150, w: 17, h: 17}; x += (r.x + r.w / 2 - x) * u; y += (r.y + r.h / 2 - y) * u; z += (.71 - z) * u; } g.translate(x, y); const kk = 1 + q.k * .12; g.scale(kk * (.6 + .4 * e), kk * (.6 + .4 * e)); g.globalAlpha = e; if (q.f > .25) { g.scale(z, z); g.translate(-12, -q.mid); g.fillStyle = COL[k]; g.fill(Sh.P); } else FILL[L](g, q, Sh, z, COL[k], ink, k); g.restore(); });
      g.save(); TRAIL[L](g, tr, ink); g.restore(); rings.forEach(r => { g.save(); g.globalAlpha = (1 - r.t) * .7 * Math.min(1, .4 + r.v); g.strokeStyle = ink; g.lineWidth = 2.4 * (1 - r.t); g.beginPath(); g.arc(r.x, r.y, 8 + (22 + 46 * r.v) * ez(r.t), 0, TAU); g.stroke(); g.restore(); });
      const v = Math.hypot(b.vx, b.vy), st = Math.min(.22, v / 6500), z = face._z; g.save(); g.translate(b.x, b.y); if (b.sq > .02) { g.rotate(b.sa); g.scale(1 - b.sq, 1 + b.sq * .7); g.rotate(-b.sa); } else if (st > .03) { const a = Math.atan2(b.vy, b.vx); g.rotate(a); g.scale(1 + st, 1 - st * .7); g.rotate(-a); } g.rotate(b.r); g.drawImage(face, -z / 2, -z / 2, z, z); g.restore();
    }
    function tick(now) { if (me.dead) return; const dt = clamp((now - last) / 1000, .001, .034); last = now; step(dt, now); draw(now); requestAnimationFrame(tick); }

    /* 摇：手往右猛地一带，球就往左跑。点一下是轻轻推它一把 */
    const at = e => { const r = ph().getBoundingClientRect(), q = r.width / 390; return [(e.clientX - r.left) / q - O[0], (e.clientY - r.top) / q - O[1], performance.now(), e.clientX / q, e.clientY / q]; };
    const ask = () => { try { const D = window.DeviceMotionEvent; if (D && D.requestPermission && !me.asked) { me.asked = 1; D.requestPermission().catch(() => {}); } } catch (_) {} };
    const dn = e => { e.preventDefault(); e.stopPropagation(); ask(); const p = at(e); hand = {s: p, p, v: [0, 0], far: 0}; try { el.setPointerCapture(e.pointerId); } catch (_) {} };
    const mv = e => { if (!hand) return; const p = at(e), dt = Math.max(.006, (p[2] - hand.p[2]) / 1000), vx = (p[3] - hand.p[3]) / dt, vy = (p[4] - hand.p[4]) / dt, a = Math.min(1, dt / .03), nx = hand.v[0] + (vx - hand.v[0]) * a, ny = hand.v[1] + (vy - hand.v[1]) * a; hand.far = Math.max(hand.far, Math.hypot(p[3] - hand.s[3], p[4] - hand.s[4])); push(-(nx - hand.v[0]) * .8, -(ny - hand.v[1]) * .8); hand.v = [nx, ny]; OT = [clamp((p[3] - hand.s[3]) * .34, -30, 30), clamp((p[4] - hand.s[4]) * .34, -30, 30)]; hand.p = p; if (hand.far > 14) { if (!moved) say(''); moved = 1; } const m = Math.hypot(nx, ny); if (m > 700 && performance.now() - hd > 190) { hd = performance.now(); SFX.play('tick', {v: .35}); } };
    const up = e => { if (!hand) return; if (hand.far < 9) { const p = hand.s, d = Math.hypot(p[0] - b.x, p[1] - b.y) || 1; push((p[0] - b.x) / d * 560, (p[1] - b.y) / d * 560 - 120); vibrate(8); moved = 1; } hand = null; };
    const mo = e => { const a = e.acceleration && e.acceleration.x != null ? e.acceleration : null; if (!a) return; const m = Math.hypot(a.x, a.y); if (m > 1.5) { sensor = 1; const w = (e.interval || 16) / 1000; push(-a.x * w * 210, a.y * w * 210); } if (m > 9) moved = 1; };
    const key = e => { const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1.3], ArrowDown: [0, 1]}[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); push(d[0] * 680, d[1] * 680); moved = 1; } };
    el.addEventListener('pointerdown', dn); el.addEventListener('pointermove', mv); ['pointerup', 'pointercancel'].forEach(q => el.addEventListener(q, up)); el.addEventListener('keydown', key); el.addEventListener('click', e => e.stopPropagation()); addEventListener('devicemotion', mo); const off = () => removeEventListener('devicemotion', mo);
    Object.assign(me, {el, b, T, push, tick, step, kill() { me.dead = 1; off(); el.remove(); PET.actors.delete(pet); ph().classList.remove('bb-on'); ph().style.translate = ''; cur = null; HEAL.on = 0; me.res(); }, p: new Promise(r => { me.res = r; })}); requestAnimationFrame(tick); return me.p;
  }

  /* 什么时候来：心归零，等碎完那一下；体力归零，等这一站做完、东西收好，回到故事里再来 */
  let dt = 0; function due(k) { clearTimeout(dt); const g = S, t0 = performance.now(), f = () => { if (S !== g || !S || ST()[k] > 0 || cur) return; const busy = k === 'hp' ? 0 : JN.X() || !SCR || !SCR.querySelector('.rd') || DICE.cur || document.querySelector('.rwd,.popw'); if (busy && performance.now() - t0 < 60000) { dt = setTimeout(f, 300); return; } open(k); }; dt = setTimeout(f, HEAL.auto || JN.fast ? 0 : k === 'hp' ? (JN.X() && !still() ? 1900 : 500) : 1700); }
  const _hz = hpZero; hpZero = function () { if (!S || S.g.xmas) return _hz(); if (ST().hp > 0) return; due('hp'); };
  const HEAL = {open, due, DEF, cfg, on: 0, auto: 0, get cur() { return cur; }, stop() { clearTimeout(dt); cur && cur.kill(); }};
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
    const lines = end ? end.blocks.filter(b => b.k === 'text').map(b => b.text).join('\n').split('\n').map(x => x.trim()).filter(Boolean) : [], die = (r, need) => r && {v: r.n /* 掷出来的那一面，不印加成后的数 */, need, ok: !!r.ok, lucky: !!r.lucky};
    const T = {id: String(g.id), name: g.name, city: g.city || '', look: S.fam, pal: S.pal, cover: FIN.cover || g.cover, date: g.date /* 样例主题自己写死的，没有才取今天 */ || `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())}`, mins, km: g.km || 0, seed: hash(g.id),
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
  const plan = T => rm() ? [['map', 1100], ['pass', 500], ['tally', 700, '回到票夹'], ['home', 500]] : [['map', RMAP.LEAD + RMAP.MS], ['pass', 2300, '盖章'], ['press', 1700], ['tally', 2620, '回到票夹'], ['home', BOOK2.HOME.end]];   // 减弱动态：直接摊开、直接盖好
  let run = null;
  const kill = () => { if (run) { run.dead = 1; run.off && run.off(); (run.P || []).forEach(p => p.s && p.s.free && p.s.free()); run.el.remove(); run = null; } };
  /* 出游戏。o.from：从哪一段看起 */
  async function out(o = {}) {
    kill(); await STPIC.check(); const T = trip(), el = h('div', {class: 'fin-l', 'data-look': T.look, 'data-pal': T.pal, role: 'group', 'aria-label': '这一趟'}), P = plan(T).map(([k, ms, wait]) => ({k, ms, wait})); let at = 0; P.forEach(p => { p.a = at; at += p.ms; }); const me = run = {el, T, P, t: 0, end: at, rate: 1, hold: null, done: {}}; ph().insertBefore(el, $('.sb', ph()));
    const bt = h('button', {class: 'fin-b', type: 'button'}), hd = hand(), ctx = {hand: hd, W: W(), H: H(), rm: rm(), press: () => go(), live: !o.still, vib: p => vibrate(p)}; Object.assign(bt.style, {left: hd.start.x + 'px', top: hd.start.y + 'px'});
    const go = () => { if (!me.hold) return; const k = me.hold; me.hold = null; me.done[k.k] = 1; me.rate = 1; vibrate(12); bt.classList.remove('on'); }; bt.onclick = e => { e.stopPropagation(); go(); };
    /* 点一下就跳到下一个要按的地方；等着按的时候，点别处不算 */
    el.addEventListener('click', () => { if (me.hold || !me.draw) return; const c = P.find(p => me.t < p.a + p.ms && (p.wait && !me.done[p.k] || p === P[P.length - 1])); if (c) me.t = c.a + c.ms - .4; });
    /* 返回：Esc、左边往右划，回到故事最后那一屏，它一直在底下没动 */ const leave = () => { if (me.dead) return; kill(); ph().classList.remove('light-sb'); me.fin && me.fin(); }, key = e => { if (e.key === 'Escape') { e.preventDefault(); leave(); } }; me.back = leave; addEventListener('keydown', key, true); me.off = () => removeEventListener('keydown', key, true);
    let x0 = null; el.addEventListener('pointerdown', e => { const b = el.getBoundingClientRect(), k = el.offsetWidth / b.width; if ((e.clientX - b.left) * k < 22) x0 = e.clientX; }); el.addEventListener('pointermove', e => { if (x0 != null && e.clientX - x0 > 56) { x0 = null; leave(); } }); ['pointerup', 'pointercancel'].forEach(q => el.addEventListener(q, () => { x0 = null; }));
    for (const p of P) { const s = scenes[p.k]; if (!s) continue; const r = h('div', {class: 'fin-s fin-' + p.k}); r.style.visibility = 'hidden'; el.append(r); p.r = r; try { p.s = await s.build(r, T, ctx, me) || {frame() {}}; } catch (e) { console.error('fin ' + p.k, e); p.s = {frame() {}}; } if (me.dead) return; }
    el.append(bt); el.classList.add('on');
    /* 画 t 这一刻：前一段画完停在末尾，由下一段决定什么时候把它盖住（s.keep = 下一段开始后还留多久） */
    me.draw = t => { me.t = t; let top = null; P.forEach((p, i) => { if (!p.s) return; const q = t - p.a, keep = p.s.keep || 0, on = q >= 0 && (q < p.ms + keep || i === P.length - 1); p.r.style.visibility = on ? '' : 'hidden'; if (on) { top = p; p.s.frame(clamp(q, 0, p.ms), p.ms, Math.max(0, q - p.ms)); } }); const bright = !!(top && top.s.light); ph().classList.toggle('light-sb', bright); const w = P.find(p => p.wait && Math.abs(t - p.a - p.ms) < .5 && !me.done[p.k]); if (w) { bt.textContent = w.wait; bt.classList.add('on'); } else bt.classList.remove('on'); };
    if (o.still) { me.draw(o.t || 0); return me; }
    me.t = o.from ? (P.find(p => p.k === o.from) || P[0]).a : 0; let l = now();
    await new Promise(res => { me.fin = res; const f = () => { if (me.dead) return res(); const n = now(), dt = Math.min(50, n - l); l = n; if (!me.hold) { const w = P.find(p => p.wait && !me.done[p.k] && p.a + p.ms >= me.t - .5), nx = Math.min(me.end, me.t + dt * me.rate); if (w && nx >= w.a + w.ms) { me.t = w.a + w.ms; me.hold = w; me.rate = 1; } else me.t = nx; } else me.idle = (me.idle || 0) + dt; me.draw(me.t); P.forEach(p => { if (p.s && p.s.live && p.r.style.visibility !== 'hidden') p.s.live(n, me.hold === p); }); if (me.t >= me.end) return res(); requestAnimationFrame(f); }; requestAnimationFrame(f); });
    if (me.dead) return; await WALLET.show({done: true, trip: T}); if (me.dead) return; /* 票夹画好了再撤，不闪黑 */ if (run === me) kill(); else el.remove();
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
   SEAL.press(T, {px, color, kind, hit(力), lift(深), vib(毫秒数组)}) → Promise<P>：按住木章往下压。【pass 用这个】
     P.el    印章，摆在落点上（200×200，中心是落点），自己收手指：pointerdown 就往下走
     P.print 印在纸上的那张画布（px×px，按 SEAL.size 144 宽摆在同一个落点），一开始是空的；松手抬起的那一刻才写上去
     P.down() / P.up() 手按下、松开；P.tap() 一次标准的压，给「盖章」按钮和读屏用
     P.tick(毫秒) 每帧调一次，返回 {h 高度 1～0, p 这一次压了多重 0～1, deep 印已经多深 0～1, busy 还在动没有}
     轻轻一点只有浅印；按得越久越深（约 0.9 秒到底）；没到底可以再压，第二次会和第一次差一点点，像真的一样
     hit 在碰到纸的那一下叫一次（溅墨、纸震用它），lift 在离开纸的那一下叫一次（底纹染色用它，参数是印有多深）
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
  const TL = 24 * Math.PI / 180, SA = Math.sin(TL), CA = Math.cos(TL), SH_ = z => DESK.shadow(z); let LG = [-.46, -.62, .636];   /* 灯照 DESK */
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
  function tool(T, o = {}) { T = whole(T); LG = DESK.L;
    const lk = T.look, s = footOf(T, o), key = [lk, T.pal, s].join(), B = memo[key] || (memo[key] = {near: shade(s, 4), far: shade(s, 17), L: bake(TOOL[lk](T, s, vars(T)), 2)}), el = document.createElement('div'); el.className = 'seal-t';
    const add = l => { const c = cv(l.c.width, l.c.height); c.getContext('2d').drawImage(l.c, 0, 0); Object.assign(c.style, {width: l.w + 'px', height: l.h + 'px', left: 100 + l.x + 'px', top: 100 + l.y + 'px'}); el.append(c); return c; }, near = add(B.near), far = add(B.far), P = B.L.map(l => ({l, c: add(l)})); P.forEach(p => { p.c.style.transformOrigin = `${-p.l.x}px ${-p.l.y - (p.l.q.neck ? 22 : p.l.z) * SA}px`; });
    /* 抬起来：离眼睛近了，整个大一点；看得更斜，柄比座错开得更多，还往右边手的方向歪一点 */
    const set = h_ => { const u = Math.max(0, h_), Z = u * 62, a = mx(.27, .6, cl(u, 0, 1.4)), k = 1.045 + u * .125, by = 2.5 - Z * a, S_ = SH_(Z); near.style.opacity = cl(.62 * (1 - u * 2.6)).toFixed(3); near.style.transform = `translate3d(${(2.5 + S_.x).toFixed(2)}px,${(3.4 + S_.y).toFixed(2)}px,0)`; far.style.opacity = mx(.36, S_.o * 1.25, cl(u)).toFixed(3); far.style.transform = `translate3d(${(5 + S_.x).toFixed(2)}px,${(6.7 + S_.y).toFixed(2)}px,0) scale(${(1 + u * .1).toFixed(4)})`;
      for (const {l, c} of P) { if (l.q.neck) { const lean = 66 * u * .07, len = 44 * SA, q = 1 + 66 * (a - SA) / len; c.style.transform = `translate3d(0,${by.toFixed(2)}px,0) skewX(${(-Math.atan(lean / (len * q)) * 57.3).toFixed(2)}deg) scale(${k.toFixed(4)},${(k * q).toFixed(4)})`; } else c.style.transform = `translate3d(${(l.z * u * .07).toFixed(2)}px,${(by - l.z * (a - SA) * k).toFixed(2)}px,0) scale(${(k * (1 + l.z * u * .0007)).toFixed(4)})`; } };
    set(1); return {el, set, size: SIZE};
  }
  /* 压到 p 这么重，印能上来多少：先是受力的一侧和凸起的地方沾上，再慢慢吃满；轻的那次墨也淡 */
  function part(full, p, sd) { const n = full.width, c = cv(n), x = c.getContext('2d', {willReadFrequently: true}); if (p >= .97) { x.drawImage(full, 0, 0); return c; } x.drawImage(full, 0, 0); const im = x.getImageData(0, 0, n, n), d = im.data, q = rnd(sd), an = q() * TAU, dx = Math.cos(an), dy = Math.sin(an), ox = q() * 90, oy = q() * 90, k = 360 / n, den = mx(.5, 1, sm(.1, .9, p)); for (let y = 0; y < n; y++) for (let X = 0; X < n; X++) { const i = (y * n + X) * 4 + 3; if (!d[i]) continue; const u = X / n - .5, v = y / n - .5, m = fb(X * k * .05 + ox, y * k * .05 + oy), f = ns(X * k * .9, y * k * .9 + ox), need = .3 + (m - .5) * 1.1 + (f - .5) * .42 + (u * dx + v * dy) * .62 + (u * u + v * v) * .5; d[i] *= sm(-.12, .2, p * 1.32 - need) * den; } x.putImageData(im, 0, 0); return c; }
  async function press(T, o = {}) { const full = await print(T, {color: o.color, px: o.px || 540, kind: o.kind}), t = tool(T, o), out = cv(full.width), y = out.getContext('2d'), P = {el: t.el, print: out, size: SIZE}, vib = v => o.vib && o.vib(v);
    /* st：up 悬着，fall 往下走，hold 压着，rise 抬起来 */
    let st = 'up', h_ = 1, vh = 0, p = 0, deep = 0, held = 0, on = false, auto = 0, n = 0, idle = 0, buzz = 0; t.el.style.pointerEvents = 'auto'; t.el.style.touchAction = 'none';
    const leave = () => { const c = part(full, p, T.seed + n * 31); n++; y.save(); y.translate(out.width / 2, out.width / 2); if (n > 1) { const q = rnd(T.seed + n * 7); y.rotate((q() - .5) * .012); y.translate((q() - .5) * out.width * .007, (q() - .5) * out.width * .007); } y.drawImage(c, -out.width / 2, -out.width / 2); y.restore(); deep = 1 - (1 - deep) * (1 - p); st = 'rise'; vh = 0; vib([8]); o.lift && o.lift(deep); };
    P.down = () => { on = true; if (st === 'up' || st === 'rise') { st = 'fall'; vh = Math.min(vh, -.8); } }; P.up = () => { on = false; }; P.tap = () => { if (st === 'hold') return; P.down(); auto = 520; };
    P.tick = dt => { dt = Math.min(34, dt); const s = dt / 1000; if (auto > 0 && st === 'hold') { auto -= dt; if (auto <= 0) on = false; }
      if (st === 'fall') { vh -= 95 * s; h_ += vh * s; if (h_ <= 0) { const f = Math.min(1, -vh / 14); h_ = 0; st = 'hold'; held = 0; p = .2; buzz = 0; vib([26]); o.hit && o.hit(f); } }
      else if (st === 'hold') { held += dt; p = Math.min(1, .2 + .8 * (1 - Math.pow(1 - Math.min(1, held / 900), 2.2))); h_ = -.035 * p; if (p - buzz > .25 && p < 1) { buzz = p; vib([5]); } if (!on && held > 60) leave(); }
      else if (st === 'rise') { vh += (105 * (1 - h_) - 13.5 * vh) * s; h_ += vh * s; if (Math.abs(1 - h_) < .004 && Math.abs(vh) < .03) { h_ = 1; st = 'up'; idle = 0; } } else { idle += dt; }
      t.set(h_); return {h: h_, p: st === 'hold' ? p : 0, deep, busy: st !== 'up'}; };
    const pd = e => { e.preventDefault(); e.stopPropagation(); try { t.el.setPointerCapture(e.pointerId); } catch (_) {} P.down(); }; t.el.addEventListener('pointerdown', pd); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(k => t.el.addEventListener(k, () => { if (!auto || auto <= 0) P.up(); })); t.el.addEventListener('click', e => e.stopPropagation());
    P.clear = () => { y.clearRect(0, 0, out.width, out.width); deep = 0; n = 0; }; return P; }
  return {print, tool, press, part, ink, size: SIZE, kinds: k => (ART[k] || ART.paper).length};
})();

/* 护照上那一枚印。【seal 写，pass 用】
   STAMP.draw(画布, {stop 站名, date 日期（2026.12.23）, route 路线名, ink 墨色, font 字 → 字体, seed 种子, ghost 没盖, mark 'paw'|'die'})
   画布多大就画多大：宽高按屏幕原像素给（css 宽 × devicePixelRatio），印占满画布、四周留 2%。透明底，只有墨，叠在底纹上就行；同样的参数每次画出来一模一样
   ghost 为真时只画没盖以前那一圈细虚线，和盖下去的外圈正好重合
   STAMP.tilt(seed) → 这一枚歪几度（弧度），字和色带已经歪好了，别再转 */
const STAMP = (() => {
  const TAU = Math.PI * 2, HEI = '"PingFang SC","Noto Sans SC","Heiti SC",sans-serif', NUM = '"Helvetica Neue","Arial",' + HEI;
  const rnd = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const tilt = seed => { const r = rnd((seed | 0) + 11); r(); return (6.2 + r() * 2.8) * Math.PI / 180; };
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  /* 一行很粗的字，正中在 (cx, cy)。parts：[字, 字号倍数, 字体]；放不下就整行等比缩小；描一圈边把笔画加粗 */
  function line(x, parts, cx, cy, fs, max, fat, gap) {
    const run = f => { let w = 0; const g = []; for (const [s, k, font] of parts) for (const ch of s) { x.font = `${font.startsWith('BkHei') ? 900 : 600} ${f * k}px ${font}`; const m = x.measureText(ch).width; g.push([ch, k, font, w, m]); w += m + f * gap; } return [g, w - f * gap]; };
    let [g, w] = run(fs); if (w > max) { fs *= max / w; [g, w] = run(fs); }
    x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.lineJoin = 'round'; x.lineWidth = fs * fat || 1; const y = cy + fs * parts[0][1] * .355;
    for (const [ch, k, font, o] of g) { x.font = `${font.startsWith('BkHei') ? 900 : 600} ${fs * k}px ${font}`; x.fillText(ch, cx - w / 2 + o, y); if (fat) x.strokeText(ch, cx - w / 2 + o, y); }
    return w; }
  function paw(x, cx, cy, r) { const e = (a, b, p, q, t) => { x.beginPath(); x.ellipse(cx + a * r, cy + b * r, p * r, q * r, t, 0, TAU); x.fill(); };
    e(-.70, -.10, .20, .29, -.42); e(-.27, -.56, .21, .32, -.12); e(.27, -.56, .21, .32, .12); e(.70, -.10, .20, .29, .42);
    x.beginPath(); x.moveTo(cx, cy - .12 * r); x.bezierCurveTo(cx + .34 * r, cy - .12 * r, cx + .66 * r, cy + .38 * r, cx + .56 * r, cy + .66 * r); x.bezierCurveTo(cx + .46 * r, cy + .90 * r, cx + .20 * r, cy + .70 * r, cx, cy + .70 * r); x.bezierCurveTo(cx - .20 * r, cy + .70 * r, cx - .46 * r, cy + .90 * r, cx - .56 * r, cy + .66 * r); x.bezierCurveTo(cx - .66 * r, cy + .38 * r, cx - .34 * r, cy - .12 * r, cx, cy - .12 * r); x.fill(); }
  function die(x, cx, cy, r) { const P = (k, q) => [cx + Math.sin(k * TAU / 6) * q, cy - Math.cos(k * TAU / 6) * q], o = [0, 1, 2, 3, 4, 5].map(k => P(k, r)), t = [0, 2, 4].map(k => P(k, r * .56)), L = a => { x.beginPath(); a.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.closePath(); }; L(o); x.fill(); x.save(); x.globalCompositeOperation = 'destination-out'; x.lineJoin = x.lineCap = 'round'; x.lineWidth = r * .13; L(t); x.stroke(); [[0, 0], [1, 0], [5, 0], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [5, 2]].forEach(([a, b]) => { x.beginPath(); x.moveTo(...o[a]); x.lineTo(...t[b]); x.stroke(); }); x.restore(); }
  function draw(cv, o) {
    const x = cv.getContext('2d'), D = Math.min(cv.width, cv.height), R = D * .48, seed = o.seed | 0, r = rnd(seed * 7 + 3), a = tilt(seed), ink = o.ink || '#2536c4', F = o.font || (() => HEI);
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, cv.width, cv.height); x.translate(cv.width / 2, cv.height / 2); x.fillStyle = x.strokeStyle = ink;
    if (o.ghost) { const n = 60, s = TAU * R / n; x.lineWidth = Math.max(1, R * .0125); x.lineCap = 'butt'; x.globalAlpha = .62; x.setLineDash([s * .6, s * .4]); x.beginPath(); x.arc(0, 0, R * .974, 0, TAU); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; return cv; }
    /* 版 */
    const ring = (q, w) => { x.lineWidth = w * R; x.beginPath(); x.arc(0, 0, q * R, 0, TAU); x.stroke(); }; ring(.974, .052); ring(.88, .0178);
    x.save(); x.rotate(a); const bw = .785 * R, bh = .188 * R, c = .046 * R; x.beginPath(); x.moveTo(-bw + c, -bh); x.arcTo(bw, -bh, bw, bh, c); x.arcTo(bw, bh, -bw, bh, c); x.arcTo(-bw, bh, -bw, -bh, c); x.arcTo(-bw, -bh, bw, -bh, c); x.closePath(); x.fill();
    const d = String(o.date || '').split(/[.\-\/]/), p = d.length > 2 ? [[String(+d[1]), 1, F('1')], ['月', .84, F('月')], [String(+d[2]), 1, F('1')], ['日', .84, F('日')]] : [[String(o.date || ''), .85, HEI]];
    x.globalCompositeOperation = 'destination-out'; line(x, p, 0, 0, .345 * R, 1.3 * R, 0, .012); x.globalCompositeOperation = 'source-over';
    line(x, [[o.stop || '', 1, F(o.stop || '')]], 0, -.375 * R, .222 * R, 1.16 * R, 0, .02); line(x, [[o.route || '', 1, HEI]], 0, .325 * R, .160 * R, 1.2 * R, 0, .04); (o.mark === 'die' ? die : paw)(x, 0, .55 * R, .072 * R); x.restore();
    /* 墨：先让墨往纸里洇一点，边就不齐了；朝一个方向靠边的那段没压实，墨断断续续；里头也不完全匀 */
    { const W = cv.width, Q = cv.height, I = x.getImageData(0, 0, W, Q), d = I.data, q = Math.max(1, Math.round(R * .006)), n = W * Q, A = new Float32Array(n), B = new Float32Array(n), N = Float32Array.from({length: 4096}, r), nz = (u, v) => { const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, g = (p, s) => N[(j + s & 63) * 64 + (i + p & 63)]; return (g(0, 0) * (1 - a) + g(1, 0) * a) * (1 - b) + (g(0, 1) * (1 - a) + g(1, 1) * a) * b; }; for (let i = 0; i < n; i++) A[i] = d[i * 4 + 3] / 255;
      for (const [S, D, st] of [[A, B, 1], [B, A, W]]) for (let i = 0; i < n; i++) { let v = 0; for (let k = -q; k <= q; k++) v += S[i + k * st] || 0; D[i] = v / (2 * q + 1); }
      const f = .35 + r() * .55, fx = Math.cos(f), fy = Math.sin(f), w = .62 / (2 * q + 1), sm = (a, b, v) => { v = (v - a) / (b - a); v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); };
      for (let j = 0, i = 0; j < Q; j++) for (let k = 0; k < W; k++, i++) { let v = A[i]; if (v < .02) { d[i * 4 + 3] = 0; continue; } const u = (k - W / 2) / R, g = (j - Q / 2) / R, e = nz(u * 46 + 90, g * 46 + 90), h_ = nz(u * 110 + 200, g * 110 + 200), big = nz(u * 7 + 40, g * 7 + 40); v = sm(.5 - w, .5 + w, v + (e - .5) * .13 + (h_ - .5) * .10); const dry = sm(.42, 1.02, u * fx + g * fy + (big - .5) * .5); v *= 1 - dry * (.34 + .62 * sm(.42, .72, h_ * .55 + e * .45)) - (big * .5 + e * .5) * .07; d[i * 4 + 3] = v * 255; }
      x.putImageData(I, 0, 0); } x.globalCompositeOperation = 'destination-out';
    const spot = (px, py, q, k) => { x.globalAlpha = k; x.beginPath(); const n = 9, w = r() * TAU; for (let i = 0; i < n; i++) { const t = w + i / n * TAU, z = q * (.86 + r() * .28); x[i ? 'lineTo' : 'moveTo'](px + Math.cos(t) * z, py + Math.sin(t) * z); } x.closePath(); x.fill(); }; x.fillStyle = '#000';
    const nest = Array.from({length: 9}, () => { const t = r() * TAU, q = Math.sqrt(r()) * R; return [Math.cos(t) * q, Math.sin(t) * q, (.12 + r() * .2) * R]; });
    for (let i = 0; i < 620; i++) { let px, py; if (i % 5 < 3) { const [u, v, s] = nest[i % 9], t = r() * TAU, q = (r() + r() - 1) * s; px = u + Math.cos(t) * q; py = v + Math.sin(t) * q; } else { const t = r() * TAU, q = Math.sqrt(r()) * R * 1.01; px = Math.cos(t) * q; py = Math.sin(t) * q; } const z = r() * (Math.abs(py) > .2 * R && Math.abs(py) < .52 * R ? .72 : 1); /* 小字那两行不放大白点，笔画不断 */ spot(px, py, R * (.0018 + Math.pow(z, 9) * .011 + z * .0014), .7 + r() * .3); }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; return cv; }
  return {draw, tilt};
})();

/* 清点那两页：上页是这一趟的小票，一大几小，底边对齐；下页是一张纸条、几件东西留下的痕迹、掷出的点数。没有的不出现，剩下的自己占满。【F3b，物件归 morph-a】
   TALLY.fill(T, {w, h, rm, flat}) → {top, bottom, frame(t, dur), title(t), hits: [{el, open()}]}。frame 是 t 的纯函数。画布是后到的，先占好位置；flat：不建元素，list 里是每样东西的图、位置、时间，护照自己画 */
const TALLY = (() => {
  const {seg, mix, E} = FIN, NOUN = {paper: ['枚', '邮票'], stardust: ['枚', '星图徽章'], survival: ['块', '站牌'], cyber: ['张', '车票']};
  function fill(T, o) {
    const {w, h: hh} = o, r = rng(T.seed + 41), D = Math.min(devicePixelRatio || 1, 3), pad = Math.round(w * .055), top = h('div', {class: 'tl-p'}), bottom = h('div', {class: 'tl-p'}), all = [], beats = [], t0 = o.rm ? 0 : 640, t9 = o.rm ? 1 : 2080, n = T.stops.length, wait = [];
    /* 一样东西：左上角 (x, y)，大小 a×b，歪 rot 度；make 给画布（可以是 Promise），z 是离纸多高 */
    const put = (box, a, b, x, y, rot, at, z, make, label) => { if (o.flat) { /* 画在护照里的：只要每样东西的图、位置、什么时候落 */ const q = {up: box === top, w: a, h: b, x, y, rot, at, pad: 0, c: null}; all.push(q); wait.push(Promise.resolve(make()).then(c => { if (!c) return; q.c = z ? KEEPS.cast(c, D, z) : c; q.pad = q.c.pad || 0; })); return {append() {}}; } const m = h('div', {class: 'tl-i', role: 'img', 'aria-label': label || ''}); m.style.cssText = `width:${a.toFixed(1)}px;height:${b.toFixed(1)}px;left:${x.toFixed(1)}px;top:${y.toFixed(1)}px`; box.append(m); all.push({m, rot, at, dx: (r() - .5) * 26, dy: 34 + r() * 14}); wait.push(Promise.resolve(make()).then(c => { if (!c) return; const s = z ? KEEPS.cast(c, D, z) : c, q = s.pad || 0; s.style.cssText = `left:${-q}px;top:${-q}px;width:${a + q * 2}px;height:${b + q * 2}px`; m.prepend(s); })); return m; };
    /* 上页：最后一站放大压住右边，其余排成一格格，跟它同一条底边 */
    const [u, nn] = NOUN[T.look] || NOUN.paper, W = w - pad * 2, H = hh - pad * 2, dt = Math.min(110, 620 / n), gap = 9, big = n > 2, rest = big ? n - 1 : n; let bw = big ? Math.min(H / 1.2, W * (n > 6 ? .36 : .44)) : 0, best = null; const Lw = W - (big ? bw + gap * 1.8 : 0);
    for (let c = 1; c <= rest; c++) { const q = Math.ceil(rest / c), a = Math.min((Lw - gap * (c - 1)) / c, (H - gap * (q - 1)) / q / 1.2, W * .3); if (!best || a > best.a) best = {a, c, q}; } const {a, c, q} = best, bh = bw * 1.2, bot = pad + H - Math.max(0, (H - Math.max(bh, q * a * 1.2 + (q - 1) * gap)) / 2), gx = c > 1 ? Math.min(gap * 1.6, (Lw - c * a) / (c - 1)) : 0, wide = c * a + (c - 1) * gx, x0 = pad + (big ? Math.max(0, W - wide - bw - gap * 1.8) / 2 : (W - wide) / 2);
    for (let i = 0; i < rest; i++) { const row = Math.floor(i / c), up = q - 1 - row; put(top, a, a * 1.2, x0 + (i % c) * (a + gx), bot - (up + 1) * a * 1.2 - up * gap, (r() - .5) * 3.4, t0 + i * dt, 1.6, () => KEEPS.stub(T, i, a, D), T.stops[i].name); }
    if (big) put(top, bw, bh, x0 + wide + gap * 1.8, bot - bh, 1.4, t0 + rest * dt, 5, () => KEEPS.stub(T, n - 1, bw, D, bw > 118), T.stops[n - 1].name); beats.push([t0, i => `${i} ${u}${nn}`, n, dt]);
    /* 下页：一条底边。最大的那件是主角，纸条和点数在它上面 */
    let at = t0 + n * dt + 130; const ph_ = (T.photos || []).slice(-2), its = (T.items || []).slice(0, 4), cl = (T.clues || []).slice(-1)[0], dc = T.dice || [], groups = [ph_, its, cl ? [1] : [], dc].filter(g => g.length).length, step = groups ? Math.max(150, (t9 - at) / groups) : 0, base = hh - pad, up = cl || dc.length, lowH = up ? H * .64 : H, beat = (list, unit) => { beats.push([at, i => `${i} ${unit}`, list.length, Math.min(90, step / 2 / list.length)]); const s = at; at += step; return s; };
    if (cl) { const s = beat(T.clues, '条线索'), cw = dc.length ? W * .62 : W * .8, lh = o.flat ? Math.min(23, H * .1) : 23, fs = 15.5 * lh / 23, L = KEEPS.lines(cl.t, Math.floor((cw - 30) / fs)).slice(0, 3), ch = L.length * lh + 24 * lh / 23, m = put(bottom, cw, ch, pad, pad, -1.5, s, 2.2, () => { const c = KEEPS.slip(T, cw, ch, D, T.seed + 9); if (!o.flat) return c; return Promise.resolve(c).then(c => { const g = c.getContext('2d'), k = c.width / cw; g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.fillStyle = o.ink || '#33261c'; g.font = `500 ${fs}px "CY WenKai",Rub,serif`; g.textBaseline = 'middle'; g.textAlign = 'left'; L.forEach((t, i) => g.fillText(t, 15, 12 * lh / 23 + lh * (i + .5))); g.restore(); return c; }); }, cl.t); m.append(h('span', {class: 'tl-tx'}, ...L.map(t => h('i', {text: t})))); }
    { const big1 = [...ph_.map(p => ({p})), ...its.map(i => ({i}))], k = [1, .78, .68, .6, .56, .52], tot = big1.reduce((s, _, i) => s + k[i], 0), g = -4, sz = Math.min(lowH, (W - g * (big1.length - 1)) / (tot || 1)); let x = pad + Math.max(0, W - sz * tot - g * (big1.length - 1)) / 2; const s1 = ph_.length ? beat(ph_, '张照片') : 0, s2 = its.length ? beat(its, '件道具') : 0; let a1 = 0, a2 = 0; big1.forEach((e, i) => { const z = sz * k[i], s = e.p ? s1 + a1++ * 80 : s2 + a2++ * 80; put(bottom, z, z, x, base - z * (e.p ? .97 : .95), (i % 2 ? 1 : -1) * (1 + r() * 2), s, i ? 2 : 4, e.p ? () => photo(e.p, Math.round(z * D)) : () => KEEPS.face(e.i, T, Math.round(z * D)), e.i ? e.i.n : '拍的照片'); x += z + g; }); }
    if (dc.length) { const s = beat(dc, '颗骰子'), z = Math.min(54, W * .34 / (dc.length > 1 ? 1.7 : 1)), X = cl ? pad + W * .66 : pad + W / 2 - z * dc.length * .45; dc.forEach((d, i) => put(bottom, z, z, X + (i % 2 ? z * .82 : 0) + (cl ? 0 : i * z * .5), pad - 2 + i * z * .44, (r() - .5) * 26, s + i * 80, 0, () => Promise.resolve(KEEPS.dieInk(T, d, Math.round(z * D), T.seed + i)).then(c => { if (o.flat && o.ink && c) { /* 护照只用一种墨 */ const g = c.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = o.ink; g.fillRect(0, 0, c.width, c.height); g.restore(); } return c; }), '掷出 ' + d.v)); }
    const last = Math.max(0, ...all.map(q => q.at)), sq = !o.rm && last > t9 - 230 ? (t9 - 230 - t0) / (last - t0) : 1; if (sq < 1) { all.forEach(q => { q.at = t0 + (q.at - t0) * sq; }); beats.forEach(b => { b[0] = t0 + (b[0] - t0) * sq; b[3] *= sq; }); }
    const title = t => { if (o.rm || t >= t9) return T.name; let s = T.name; for (const [a, f, m, d] of beats) if (t >= a) s = f(Math.min(m, 1 + Math.floor((t - a) / d))); return s; };
    return {top, bottom, title, list: all, ready: Promise.all(wait), frame(t) { for (const q of all) { const v = o.rm ? 1 : seg(t, q.at, q.at + 260), d = E.out3(v), k = o.rm ? 0 : Math.sin(seg(t, q.at + 170, q.at + 430) * Math.PI) * .03; q.m.style.opacity = v > 0 ? 1 : 0; q.m.style.transform = `translate3d(${(q.dx * (1 - d)).toFixed(2)}px,${(-q.dy * (1 - d)).toFixed(2)}px,0) rotate(${(q.rot + (1 - d) * q.dx * .5).toFixed(2)}deg) scale(${(mix(1.5, 1, d) - k).toFixed(4)})`; } }};
  }
  async function photo(u, n) { const m = new Image(); m.src = u; try { await m.decode(); } catch (e) { return null; } const c = h('canvas', {width: n, height: n}), x = c.getContext('2d'), W = n * .8, H = n * .94, a = (n - W) / 2, b = (n - H) / 2, e = W * .055; x.fillStyle = '#f1ece0'; x.fillRect(a, b, W, H); const w = W - 2 * e, q = H - e * 4.2, k = Math.max(w / m.naturalWidth, q / m.naturalHeight); x.drawImage(m, (m.naturalWidth - w / k) / 2, (m.naturalHeight - q / k) / 2, w / k, q / k, a + e, b + e, w, q); return c; }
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
    if (c.mark) { x.save(); x.translate(cw - 80 * k, 80 * k); const sh = x.createRadialGradient(0, 0, 20 * k, 0, 0, 92 * k); sh.addColorStop(0, 'rgba(238,242,252,0.94)'); sh.addColorStop(0.7, 'rgba(238,242,252,0.9)'); sh.addColorStop(0.76, 'rgba(238,242,252,0)'); x.fillStyle = sh; x.fillRect(-92 * k, -92 * k, 184 * k, 184 * k); x.rotate(-9 * Math.PI / 180); x.drawImage(c.mark, -66 * k, -66 * k, 132 * k, 132 * k); x.restore(); }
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
  const tickets = (T, mark, done) => [{wKey: 'me', wTitle: T.name, wSub: '城市定向', wTag: done ? '已通关' : '', wImg: T.cover, wMark: mark}, ...SIDE.map(([k, n]) => ({wKey: k, wTitle: n, wSub: '城市定向', wImg: pic(k)}))];
  /* 正在往下落的章和它的影子；停下来正好盖在票上那枚的位置（drawCard 里 c.mark 那一行） */
  function falling(mark, k, dpr) { const q = k.w / 330, z = 92 * q, at = {left: k.x + k.w - 80 * q - z + 'px', top: k.y + 80 * q - z + 'px', width: z * 2 + 'px', height: z * 2 + 'px'}, c = h('canvas', {class: 'wlt-m', width: Math.round(z * 2 * dpr), height: Math.round(z * 2 * dpr)}), x = c.getContext('2d'), sh = h('i', {class: 'wlt-ms'}); x.scale(c.width / 184, c.height / 184); x.translate(92, 92); if (!mark.own) { const g = x.createRadialGradient(0, 0, 20, 0, 0, 92); g.addColorStop(0, 'rgba(238,242,252,.94)'); g.addColorStop(.7, 'rgba(238,242,252,.9)'); g.addColorStop(.76, 'rgba(238,242,252,0)'); x.fillStyle = g; x.fillRect(-92, -92, 184, 184); } x.drawImage(mark, -66, -66, 132, 132); [c, sh].forEach(e => { Object.assign(e.style, at); e.style.visibility = 'hidden'; }); return {c, sh}; }
  async function make(root, o) {
    while (all.length && !all[0].el.isConnected) all.shift().kill();
    const T = o.trip || FIN.trip(), k = FIN.hand().ticket, st = FIN.hand().start, W = ph().offsetWidth, H = ph().offsetHeight, dpr = clamp(window.devicePixelRatio || 1, 2, 3), rm = DICE.still();
    const el = h('div', {class: 'wlt'}), cv = h('canvas', {class: 'wlt-gl', width: W * dpr, height: H * dpr, 'aria-hidden': 'true'}), ttl = h('div', {class: 'wlt-t', text: '票夹'}), card = h('div', {class: 'wlt-c', role: 'img', 'aria-label': T.name}), go = h('button', {class: 'wlt-go', type: 'button', text: o.done ? '查看记录' : '开始游戏'});
    Object.assign(card.style, {left: k.x + 'px', top: k.y + 'px', width: k.w + 'px', height: k.h + 'px', borderRadius: k.r + 'px'}); Object.assign(go.style, {left: st.x + 'px', top: st.y + 'px'}); el.append(cv, ttl, card, go); root.append(el);
    const mark = o.done ? await BOOK2.mark(T, 480) /* 护照里刚盖的那一枚 */ : null, list = tickets(T, mark, o.done), [ims] = await Promise.all([Promise.all(list.map(c => load(c.wImg))), document.fonts.load('40px Rub', list.map(c => c.wTitle).join(''))]);
    const gl = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true}), face = getComputedStyle(ph()).getPropertyValue('--ui') || 'sans-serif', q = [];
    const D = new GLASS.GlassDeck({gl, width: W, height: H, dpr, card: k, gap: 12, band: {top: 0, height: H, screen: H}, font: face, inkFont: 'Rub', reduced: rm, now: () => clk.now(), requestFrame: f => clk.raf(f), makeCanvas: (w, hh) => h('canvas', {width: w, height: hh}), loadImage: (src, cb) => cb(ims[list.findIndex(c => c.wImg === src)]), onIndex: () => on && vibrate(6)});
    let on = false, dead = false, u0 = -1; D.setCards(o.bare ? tickets(T, null, 1) : list, 0);
    /* 章还没落下来的那张票：先画一遍没有章的，再换回来 */ const snap = () => { D.only = 0; D.draw(); const f = h('canvas', {width: Math.round(k.w * dpr), height: Math.round(k.h * dpr)}); f.getContext('2d').drawImage(cv, Math.round(k.x * dpr), Math.round(k.y * dpr), f.width, f.height, 0, 0, f.width, f.height); D.only = -1; return f; }, bare = o.bare ? snap() : null; if (bare) { D.freeRes(D.res.me); delete D.res.me; D.setCards(list, 0); }
    /* 平放的那张：引擎画一遍，存成图 */
    const flat = snap();
    const im = h('img', {src: flat.toDataURL(), alt: ''}); card.append(im); try { await im.decode(); } catch (_) {} D.hideCentre = true; const drop = bare && falling(mark, k, dpr); if (drop) { bare.className = 'wlt-b'; card.append(bare); el.append(drop.sh, drop.c); }
    const pt = e => { const b = cv.getBoundingClientRect(), s = W / b.width; return [(e.clientX - b.left) * s, (e.clientY - b.top) * s, clk.now()]; };
    cv.addEventListener('pointerdown', e => { if (!on) return; try { cv.setPointerCapture(e.pointerId); } catch (_) {} D.touchStart(...pt(e)); }); cv.addEventListener('pointermove', e => { if (on && D.drag) D.touchMove(...pt(e)); }); ['pointerup', 'pointercancel'].forEach(n => cv.addEventListener(n, e => { if (on) D.touchEnd(...pt(e), n === 'pointercancel'); }));
    const w = {el, card, go, deck: D,
      around(u) { if (u === u0) return; u0 = u; ttl.style.opacity = go.style.opacity = 1 - u; D.spread = u; D.draw(); },
      set(p) { FIN.put(card, p); },
      /* 章往票上落：u 走到 1 就是碰到；影子 v 先到 */
      stamp(u, v) { if (!drop) return; const on = u >= 1, f = u * u * u; bare.style.visibility = on ? 'hidden' : ''; drop.c.style.visibility = on || u <= 0 ? 'hidden' : ''; drop.sh.style.visibility = on || v <= 0 ? 'hidden' : ''; if (on) return; drop.c.style.opacity = Math.min(1, u * 5); FIN.put(drop.c, {y: -84 * (1 - f), rz: -9 + 5 * (1 - f), s: 1 + .5 * (1 - f)}); drop.sh.style.opacity = v * (.35 + .5 * f); FIN.put(drop.sh, {x: 22 * (1 - f), y: 30 * (1 - f) + 2, s: 1 + .4 * (1 - f)}); },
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
  function bake(img, look, C, w, hh, make = mk) { if (typeof CFACE === 'object') return CFACE.bake(img, look, C, w, hh, make);   /* 四种真材料，在 kcard.js 末尾【seal】 */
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
    const el = h('div', {class: 'dr-c'}), copy = c => { const n = mk(c.width, c.height); n.getContext('2d').drawImage(c, 0, 0); return n; }, side = (n, base) => { const f = h('div', {class: 'dr-f ' + n}), g = (b.plain && n === 'dr-front' ? [] : b.gloss).map(copy); f.append(copy(base), ...g, h('i', {class: 'dr-e dr-e1'}), h('i', {class: 'dr-e dr-e2'}), h('i', {class: 'dr-e dr-e3'})); f._g = g; return f; }, back = side('dr-back', b.base), front = side('dr-front', b.soft);
    back.append(h('b', {class: 'dr-seal', text: '城印'})); front.append(h('div', {class: 'dr-t'}, h('span', {text: '任务'}), h('p', {}, ...t.split(/(?<=[，。：？！；])/).map(q => h('span', {class: q.length < 9 ? 'dr-w' : '', text: q}))))); el.append(back, front); el.style.cssText = `width:${w}px;height:${hh}px;--u:${(w / 273).toFixed(4)}`; if (b.plain) { el.classList.add('dr-m'); [back, front].forEach(f => { f.style.borderRadius = b.r + 'px'; }); front.style.color = b.text; }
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
  if (g) { Object.values(g.nodes).forEach(n => { n.imgUrl = `${D}s${n.num}.jpg`; }); g.cover = g.card = 'assets/dream/cover.jpg'; /* 进来、出去是同一张票 */ ['shelf', 'note', 'reel'].forEach((k, i) => { if (g.chapters[i]) g.chapters[i].img = `${D}${k}.jpg`; }); }
  const _sp = stampPic; stampPic = function (st) { return !S || S.g.xmas ? _sp(st) : STPIC.of(st) || STPIC.word(st, S.fam); }; }
/* 状态栏和胶囊跟着 light-sb 走，不让自动补对比度插手：它看不见画布底色，会把浅底上的字也改成白 */
{ const free = () => ['.sb', '.cap'].forEach(q => { const e = ph() && ph().querySelector(':scope > ' + q); if (!e || 'noink' in e.dataset) return; e.dataset.noink = ''; e.querySelectorAll('[data-ink]').forEach(x => { x.style.removeProperty('color'); delete x.dataset.ink; }); });
  const _sl = setLook; setLook = function () { const r = _sl.apply(this, arguments); free(); return r; }; }

/* 一张桌面、一盏灯：护照、纪念卡、徽章、盘点都用它。签名别改；桌面怎么画归 pass。
   DESK.L 光从左上来 [x, y, z]，单位长度；DESK.shadow(z) 离桌面 z 像素 → {x, y, b, o} 影子偏多少、多散、多深；DESK.paint(T, w, h, dpr) → 桌面底图（Promise<canvas>，同样的参数只画一次，别往上面改画，要改先拷一份）
   DESK.tone(T) → Promise<{h, s, rgb}>：从封面取的浓色，h 色相、s 饱和度（0–100）、rgb 桌面的底色（0–1）。纸上的墨、边上的反光都从它来。
   四种桌面：纸本 = 一块饱和的颜色，很淡很宽的等高线（真实城市的楼有多高算出来的），没有纹理；星尘 = 磨过的石板，银丝嵌进去，里面有云母；末世 = 刷过漆的铁皮，线是划出来的，磨到的地方露铁；城市 = 雨后的柏油，低的地方积着水，映着灯。
   等高线离这条路线一样远，每条路线的桌面都不同 */
const DESK = (() => {
  const L = [-.46, -.62, .636], TAU = Math.PI * 2, memo = new Map(), tones = new Map(), cl = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const hsl = (h, s, l) => { const k = n => (n + h / 30) % 12, f = n => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return [f(0), f(8), f(4)]; };
  function tone(T) { const key = T.cover + '|' + T.look; if (!tones.has(key)) tones.set(key, (async () => { const im = new Image(); im.src = T.cover || 'data:,'; let h = 228, s = 52; try { await im.decode(); const c = document.createElement('canvas'), x = c.getContext('2d', {willReadFrequently: true}); c.width = c.height = 40; x.drawImage(im, 0, 0, 40, 40); const d = x.getImageData(0, 0, 40, 40).data, bin = new Float32Array(36);
      for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, M = Math.max(r, g, b), C = M - Math.min(r, g, b); if (C < .04) continue; const u = (M === r ? ((g - b) / C + 6) % 6 : M === g ? (b - r) / C + 2 : (r - g) / C + 4) * 60; bin[Math.floor(u / 10) % 36] += C * (u > 12 && u < 55 ? .3 : 1); /* 木头和皮肤的橙几乎每张照片都有，少算 */ }
      let v = 0, p = -1; for (let i = 0; i < 36; i++) { const q = bin[i] + .6 * (bin[(i + 1) % 36] + bin[(i + 35) % 36]); if (q > v) { v = q; p = i; } } if (p >= 0) h = p * 10 + 5; else s = 14; } catch (_) {}
    const [k, l] = {paper: [1, .235], stardust: [.62, .15], survival: [.5, .2], cyber: [.8, .135]}[T.look] || [1, .22]; s *= k; if (T.look === 'paper') return {h: 8, s: 74, rgb: [.878, .271, .173]}; /* 纸本自己的朱红，不跟封面走 */ return {h, s, rgb: hsl(h, s / 100, l * (h > 40 && h < 190 ? .84 : 1))}; })()); return tones.get(key); }

  const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}', FS = `precision highp float;uniform vec2 R;uniform float D,N,K,Z;uniform vec2 P[16];uniform vec3 C,L,A,B;
  float H(vec2 p){p=fract(p*vec2(.1031,.1030)+Z);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y);}
  float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1.,0.)),f.x),mix(H(i+vec2(0.,1.)),H(i+1.),f.x),f.y);}
  float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.7;a*=.5;}return s;}
  vec2 ro(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x+s*p.y,-s*p.x+c*p.y);}
  /* 更圆的噪声，等高线不起棱 */
  float sn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(H(i),H(i+vec2(1.,0.)),f.x),mix(H(i+vec2(0.,1.)),H(i+1.),f.x),f.y);}
  /* 离路线多远，再加一点地形的起伏 */
  float far(vec2 p){float d=1e5;for(int i=0;i<15;i++){if(float(i)>=N-1.)break;vec2 a=P[i],b=P[i+1]-a;d=min(d,length(p-a-b*clamp(dot(p-a,b)/max(1e-3,dot(b,b)),0.,1.)));}return d+(sn(p*.0105+4.)-.5)*74.+(sn(p*.023+9.)-.5)*26.;}
  /* 第几圈、离线心多少像素 */
  vec2 ring(vec2 p){float f=far(p),g=length(vec2(far(p+vec2(1.,0.))-f,far(p+vec2(0.,1.))-f))+.02,q=f/19.;return vec2(floor(q+.5),abs(fract(q+.5)-.5)*19./g);}
  float felt(vec2 p){float s=0.;for(int i=0;i<5;i++){float a=float(i)*1.27+.4;vec2 q=ro(p+n2(p*.05+float(i)*7.)*9.,a);float r=n2(q*vec2(.13,1.5)+float(i)*31.);s+=pow(1.-abs(r*2.-1.),3.);}return s*.2+fb(p*.9)*.35+n2(p*2.3)*.16;}
  float cell(vec2 p,out float id){vec2 i=floor(p),f=fract(p);float d=9.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(float(x),float(y)),o=vec2(H(i+g),H(i+g+37.));float q=length(g+o-f);if(q<d){d=q;id=H(i+g+91.);}}return d;}
  float height(vec2 p){float o;if(K<.5)return felt(p)*.95;if(K<1.5)return fb(p*.045)*3.+fb(p*vec2(.35,.5))*.5+n2(p*2.4)*.1;if(K<2.5)return n2(p*.55)*.34+n2(p*1.5)*.12+fb(p*.02)*2.;return -cell(p*.42,o)*1.5+n2(p*1.7)*.3;}
  void main(){vec2 p=vec2(gl_FragCoord.x,R.y*D-gl_FragCoord.y)/D,s=p/R;float e=.5;float h0=height(p);vec3 n=normalize(vec3(h0-height(p+vec2(e,0.)),h0-height(p+vec2(0.,e)),e*1.0));vec2 r=ring(p);float big=step(mod(r.x,4.),.5),w=mix(.38,.62,big),ln=1.-smoothstep(w,w+.75,r.y),gv=1.-smoothstep(0.,2.6,r.y);
    float fx=far(p+vec2(.8,0.))-far(p-vec2(.8,0.)),fy=far(p+vec2(0.,.8))-far(p-vec2(0.,.8));vec2 gd=normalize(vec2(fx,fy)+1e-4);float sd=(fract(far(p)/19.+.5)-.5);
    vec3 V=normalize(vec3((.5-s)*vec2(.5,.9),1.6)),h=normalize(L+V);float lamp=1.24-.92*length((s-vec2(.2,.12))*vec2(.62,.82));vec3 c;
    if(K<.5){/* 纸本：一块饱和的颜色，不要纹理。只有很淡、很宽的等高线，离这条路一样远 */float f0=far(p),gg=length(vec2(far(p+vec2(1.,0.))-f0,far(p+vec2(0.,1.))-f0))+.05,q0=f0/40.,dd=abs(fract(q0+.5)-.5)*40./gg;c=C*(1.12-.42*length((s-vec2(.42,.36))*vec2(.8,.9)));c=mix(c,C*1.22+.07,(1.-smoothstep(.9,2.7,dd))*.34);c+=(H(gl_FragCoord.xy)-.5)/255.;gl_FragColor=vec4(c,1.);return;}
    else if(K<1.5){/* 石板：嵌银丝，云母一点一点 */n=normalize(n*vec3(.5,.5,1.));float l=max(dot(n,L),0.)/L.z,v=smoothstep(.46,.5,fb(p*.011+fb(p*.02)*1.6))*.5;c=C*(.3+.7*l)*(.8+.5*fb(p*vec2(.02,.028))+v*.3);c+=vec3(.7,.76,.9)*pow(max(dot(n,h),0.),24.)*.07;float id,q=cell(p*.23,id),tw=pow(fract(id*17.3+dot(s,vec2(1.7,1.1))),18.);c+=vec3(.85,.9,1.)*smoothstep(.13,.03,q)*step(.8,id)*(.12+.88*tw)*.75;float gl=.3+.7*pow(.5+.5*sin(dot(p,vec2(.009,.013))+gd.x*1.6),3.);c=mix(c,vec3(.74,.77,.86)*gl*.62,ln*(.17+.2*big));}
    else if(K<2.5){/* 漆铁皮：划痕、磕掉的漆、锈 */float ch=fb(p*.034+9.)+n2(p*.22)*.17+n2(p*.9)*.05,m=smoothstep(.775,.79,ch),ed=smoothstep(.74,.775,ch)*(1.-m);n=normalize(n*vec3(.55,.55,1.)+vec3(-.25*ed,-.3*ed,0.));float l=max(dot(n,L),0.)/L.z;vec3 st=mix(vec3(.2,.115,.07),vec3(.25,.25,.25),n2(p*.5)*n2(p*.11+3.)*1.7);c=mix(C*(.8+.36*fb(p*.018+2.)),st,m)*(.25+.77*l);float sc=0.;for(int i=0;i<3;i++){vec2 q=ro(p,.4+float(i)*.83);float k=n2(vec2(q.x*.008+float(i)*9.,floor(q.y*.8)));sc+=step(.93,k)*smoothstep(.55,0.,abs(fract(q.y*.8)-.5));}c+=vec3(.36,.36,.34)*sc*.16*(.4+n2(p*.05));c+=vec3(.9,.95,.9)*pow(max(dot(n,h),0.),40.)*.09*(1.-m*.5);float wob=ln*smoothstep(.2,.42,n2(p*.16)+n2(p*.03)*.4);c=mix(c,vec3(.46,.45,.42),wob*(.13+.13*big));c*=1.-.25*fb(p*.007+5.);}
    else{/* 湿柏油：石子湿亮，低处是水，水里有霓虹拖长的倒影 */float pd=smoothstep(.5,.6,fb(p*.0095+2.)),id;cell(p*.42,id);vec3 nw=normalize(vec3((n2(p*vec2(.05,.09))-.5)*.12,(n2(p*vec2(.05,.09)+20.)-.5)*.16,1.));vec3 m=normalize(mix(n*vec3(.8,.8,1.),nw,pd));float l=max(dot(m,L),0.)/L.z;c=C*(.24+.66*l)*(.62+.6*id)*mix(1.,.5,pd);c+=vec3(.7,.8,.95)*pow(max(dot(m,h),0.),36.)*(.24+.3*pd);vec2 q=p+m.xy*60.;float g1=exp(-pow((q.x-R.x*.2)/26.,2.))*(.45+.55*n2(vec2(3.,q.y*.028))),g2=exp(-pow((q.x-R.x*.83)/34.,2.))*(.4+.6*n2(vec2(9.,q.y*.022))),k=pd*.34+.05*smoothstep(.25,.0,m.z-.72)+.035;c+=(A*g1+B*g2)*k;c+=mix(A,B,s.x)*ln*(.05+.07*big)*(1.-pd*.6);}
    c*=max(lamp,.3);c+=(H(gl_FragCoord.xy)-.5)/170.;gl_FragColor=vec4(c,1.);}`;
  const css = (T, k) => { const e = document.createElement('i'); e.dataset.look = T.look; e.dataset.pal = T.pal || ''; e.style.display = 'none'; ph().append(e); const v = getComputedStyle(e).getPropertyValue(k).trim(); e.remove(); const m = /^#(\w\w)(\w\w)(\w\w)/.exec(v); return m ? [1, 2, 3].map(i => parseInt(m[i], 16) / 255) : [.6, .7, 1]; };
  /* 路线放进屏幕：四周留一点，方向不变 */
  function lay(T, w, h) { const S = (T.stops || []).slice(0, 16), X = S.map(s => s.x), Y = S.map(s => s.y), a = Math.min(...X), b = Math.max(...X), c = Math.min(...Y), d = Math.max(...Y), k = Math.min(w * .7 / Math.max(1, b - a), h * .72 / Math.max(1, d - c)); return S.map(s => [(s.x - (a + b) / 2) * k + w / 2, (s.y - (c + d) / 2) * k + h / 2]); }
  /* ---------- 纸本的桌面：一块饱和的颜色，很淡、很宽的等高线 ----------
     有真实城市的，高低就是那座城的楼：楼多楼高的地方隆起来，水面陷下去；没有的，离这条路线一样远的地方连成一圈。不用显卡 */
  const citys = {}, city = k => citys[k] || (citys[k] = fetch(`assets/rmap/${k}-city.json`).then(r => r.ok ? r.json() : null).catch(() => null));
  function blur(F, n, m, r) { const o = new Float32Array(F.length); for (let p = 0; p < 3; p++) { for (const [a, b, sa, sb] of [[m, n, n, 1], [n, m, 1, n]]) { for (let j = 0; j < a; j++) { let v = 0; const at = i => F[j * sa + (i < 0 ? 0 : i >= b ? b - 1 : i) * sb]; for (let i = -r; i <= r; i++) v += at(i); for (let i = 0; i < b; i++) { o[j * sa + i * sb] = v / (2 * r + 1); v += at(i + r + 1) - at(i - r); } } F.set(o); } } }
  function relief(T, C, w, h, e) { const n = Math.ceil(w / e) + 1, m = Math.ceil(h / e) + 1, F = new Float32Array(n * m); if (C) { const [x0, y0, x1, y1] = C.bounds, k = Math.max(w / (x1 - x0), h / (y1 - y0)), put = (x, y, v) => { const i = Math.round(((x - (x0 + x1) / 2) * k + w / 2) / e), j = Math.round((h / 2 - (y - (y0 + y1) / 2) * k) / e); if (i >= 0 && j >= 0 && i < n && j < m) F[j * n + i] += v; };
      for (const b of C.b) { const P = b[2]; let A = 0, X = 0, Y = 0; const q = P.length / 2; for (let i = 0; i < q; i++) { const a = i * 2, d = (i + 1) % q * 2; A += P[a] * P[d + 1] - P[d] * P[a + 1]; X += P[a]; Y += P[a + 1]; } put(X / q, Y / q, Math.pow(Math.abs(A / 2) * b[0], .62)); } for (const W of C.water) for (let i = 0; i < W.length; i += 2) put(W[i], W[i + 1], -90); blur(F, n, m, Math.round(20 / e)); }
    else { const pt = lay(T, w, h), z = (T.seed || 0) % 97; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { let d = 1e5; const x = i * e, y = j * e; for (let q = 0; q < pt.length - 1; q++) { const [ax, ay] = pt[q], bx = pt[q + 1][0] - ax, by = pt[q + 1][1] - ay, u = cl(((x - ax) * bx + (y - ay) * by) / Math.max(1e-3, bx * bx + by * by)); d = Math.min(d, Math.hypot(x - ax - bx * u, y - ay - by * u)); } F[j * n + i] = d + Math.sin(x * .017 + z) * 16 + Math.sin(y * .013 + x * .006 + z * 2) * 20; } blur(F, n, m, Math.round(11 / e)); }
    return {F, n, m}; }
  async function plain(T, w, h, dpr) { const c = document.createElement('canvas'), W = c.width = Math.round(w * dpr), Q = c.height = Math.round(h * dpr), x = c.getContext('2d'), [t, C] = await Promise.all([tone(T), city(T.map || 'demo')]);
    /* 底色：中间亮，四周深，加一点点抖动，不出色带 */
    const o = document.createElement('canvas'); o.width = Math.round(w); o.height = Math.round(h); const y = o.getContext('2d'), M = y.createImageData(o.width, o.height), d = M.data; let k = 0, z = 7; for (let j = 0; j < o.height; j++) for (let i = 0; i < o.width; i++) { const a = (i / w - .5) * .95, b = (j / h - .42) * 1.0, e2 = a * a + b * b, v = 1.05 - .95 * e2 / (e2 + .55); z = z * 16807 % 2147483647; const q = z / 2147483647 - .5; for (let n = 0; n < 3; n++) d[k++] = t.rgb[n] * 255 * (n ? Math.pow(v, 1.7) : v) + q; d[k++] = 255; } y.putImageData(M, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(o, 0, 0, W, Q);
    const e = 5, {F, n, m} = relief(T, C, w, h, e), S = Float32Array.from(F).sort(), N = C ? 9 : 11; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.beginPath();
    for (let l = 1; l < N; l++) { const u = l / N, v = (S[Math.floor(u * (S.length - 1))] + S[0] + (S[S.length - 1] - S[0]) * u * .8) / 2 + 1e-4; for (let j = 0; j < m - 1; j++) for (let i = 0; i < n - 1; i++) { const a = F[j * n + i] - v, b = F[j * n + i + 1] - v, f = F[(j + 1) * n + i + 1] - v, g = F[(j + 1) * n + i] - v, P = []; if (a * b < 0) P.push(i + a / (a - b), j); if (b * f < 0) P.push(i + 1, j + b / (b - f)); if (f * g < 0) P.push(i + g / (g - f), j + 1); if (g * a < 0) P.push(i, j + a / (a - g)); for (let q = 0; q + 3 < P.length; q += 4) { x.moveTo(P[q] * e, P[q + 1] * e); x.lineTo(P[q + 2] * e, P[q + 3] * e); } } }
    x.lineWidth = 2; x.lineCap = 'round'; x.strokeStyle = 'rgba(255,176,140,.17)'; x.stroke(); return c; }
  async function draw(T, w, h, dpr) { if (T.look === 'paper') return plain(T, w, h, dpr); const c = document.createElement('canvas'), W = c.width = Math.round(w * dpr), Q = c.height = Math.round(h * dpr), x = c.getContext('2d'), t = await tone(T); x.fillStyle = `rgb(${t.rgb.map(v => Math.round(v * 255)).join(',')})`; x.fillRect(0, 0, W, Q);
    const o = document.createElement('canvas'); o.width = W; o.height = Q; const g = o.getContext('webgl', {alpha: false, preserveDrawingBuffer: true}); if (!g) return c; /* 没有显卡就是一块匀的浓色 */
    const p = g.createProgram(); for (const [k, s] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS]]) { const e = g.createShader(k); g.shaderSource(e, s); g.compileShader(e); if (!g.getShaderParameter(e, g.COMPILE_STATUS)) { console.error('desk ' + g.getShaderInfoLog(e)); return c; } g.attachShader(p, e); } g.linkProgram(p); g.useProgram(p);
    const b = g.createBuffer(), u = n => g.getUniformLocation(p, n), pt = lay(T, w, h), fl = new Float32Array(32); pt.forEach((q, i) => fl.set(q, i * 2)); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.bindAttribLocation(p, 0, 'a'); g.vertexAttribPointer(g.getAttribLocation(p, 'a'), 2, g.FLOAT, false, 0, 0);
    g.viewport(0, 0, W, Q); g.uniform2f(u('R'), w, h); g.uniform1f(u('D'), Q / h); g.uniform1f(u('N'), pt.length); g.uniform1f(u('K'), Math.max(0, ['paper', 'stardust', 'survival', 'cyber'].indexOf(T.look))); g.uniform1f(u('Z'), ((T.seed || 0) % 97) / 97); g.uniform2fv(u('P'), fl); g.uniform3fv(u('C'), t.rgb); g.uniform3fv(u('L'), L); g.uniform3fv(u('A'), css(T, '--acc')); g.uniform3fv(u('B'), css(T, '--acc2')); g.drawArrays(g.TRIANGLES, 0, 3);
    x.drawImage(o, 0, 0); const e = g.getExtension('WEBGL_lose_context'); e && e.loseContext(); return c; }
  return {L, tone, lay,
    shadow(z) { const k = z / L[2]; return {x: -L[0] * k, y: -L[1] * k, b: 1.5 + z * .85, o: .52 / (1 + z / 46)}; },
    paint(T, w, h, dpr = 2) { const k = [T.id, T.look, T.pal, T.cover, w, h, dpr].join('|'); if (!memo.has(k)) { if (memo.size > 3) memo.delete(memo.keys().next().value); memo.set(k, draw(T, w, h, dpr)); } return memo.get(k); }};
})();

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

/* 卷进去 · 城市：一道门。规矩见 ENTER.md */

/* 徽章，和从纸上揭起来放大看。【morph-a】
   ── 接口（写死，别的文件只用这些）──
   BADGE.prep(T)            上一屏就调：环境图、几何、贴图先备好。返回 Promise，可以重复调
   BADGE.list(T)            → [{id, name, w, h}]：这一趟有哪几枚；w、h 是毫米
   await BADGE.face(T, id, px, {rx, ry}) → 画布，透明底，px 是画布边长，正好 40 毫米见方；贴在页上用
     rx、ry、rz 是弧度：ry 0 正面，.6 看得见侧边的厚度，Math.PI 背面（针扣、城名、手刻日期）；光跟着角度变
   BADGE.spin(T, id, 画布, {rx, ry, rz}) → true/false：转的时候每帧调这个，同步画进你那块方画布，不新建画布；prep 或 face 过一次才有
   BADGE.free()             离开护照、票夹这几屏时调一次，把显存还掉
   await BADGE.stick(T, id, w, D) → 画布，贴在纸上的小尺寸：w 是徽章在屏幕上的宽，D 是像素倍数；影子已经带上。画布四周多出 .pad 像素，徽章本身 .w × .h（都是屏幕像素）
   BADGE.make(T, id)        → 交给 LIFT 的物件
   LIFT.open({from: {x, y, w, h, rz}, make, name, facts: [三个字符串], under, back}) → {close()}
     from  它现在在屏幕上的位置（中心点和大小，屏幕像素，rz 是歪的度数）
     make  BADGE.make(...)；或者 {front: 画布, back: 画布, mm: [宽, 高, 厚]} —— 邮票、印、道具，就是一张有厚度的纸
     under 可选，后面那一屏的画布，会退远变虚；back() 放回去以后调
   KEEPS.face({id}, T, px)   道具留下的痕迹（拓印、蓝晒、老照片、热敏小票）→ 画布，见下
   做法：街道是掐丝，街区是一格格的釉，走过的路是抛亮的粗线。一枚一张高度图烘成法线，釉的厚度、底下的车花在着色器里算；一块 WebGL 画布，不用滤镜和混合。单位毫米。 */
const badgeKit = () => {
  const MM = 40, G = {}, bakes = new Map();
  /* ---------- 距离场：抗锯齿的遮罩 → 到边有多少像素，里面为正 ---------- */
  const INF = 1e20;
  function edt(g, w, h) { const n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    const run = (o, st, m) => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 0; q < m; q++) f[q] = g[o + q * st]; for (let q = 1; q < m; q++) { let s; do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } for (let q = 0, k = 0; q < m; q++) { while (z[k + 1] < q) k++; const r = v[k]; g[o + q * st] = f[r] + (q - r) * (q - r); } };
    for (let x = 0; x < w; x++) run(x, w, h); for (let y = 0; y < h; y++) run(y * w, 1, w); return g; }
  function sdf(a, n) { const N = n * n, o = new Float32Array(N), i = new Float32Array(N), r = new Float32Array(N); for (let k = 0; k < N; k++) { const v = a[k]; o[k] = v >= 1 ? 0 : v <= 0 ? INF : Math.max(0, .5 - v) ** 2; i[k] = v >= 1 ? INF : v <= 0 ? 0 : Math.max(0, v - .5) ** 2; } edt(o, n, n); edt(i, n, n); for (let k = 0; k < N; k++) r[k] = Math.sqrt(i[k]) - Math.sqrt(o[k]); return r; }
  /* 在毫米坐标里画（原点在正中，y 向下），取回遮罩 0～1 */
  let pen = null; const mask = (n, draw) => { pen = pen || h('canvas'); pen.width = pen.height = n; const x = pen.getContext('2d', {willReadFrequently: true}); x.setTransform(n / MM, 0, 0, n / MM, n / 2, n / 2); x.lineCap = x.lineJoin = 'round'; x.fillStyle = x.strokeStyle = '#fff'; draw(x); const d = x.getImageData(0, 0, n, n).data, a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255; return a; };
  const cl = (v, a, b) => v < a ? a : v > b ? b : v, ss = (a, b, v) => { v = cl((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const blur = (a, n, r) => { const t = new Float32Array(a.length), w = 2 * r + 1; for (let p = 0; p < 2; p++) { for (let y = 0; y < n; y++) { let s = 0; for (let i = -r; i <= r; i++) s += a[y * n + cl(i, 0, n - 1)]; for (let x = 0; x < n; x++) { t[y * n + x] = s / w; s += a[y * n + Math.min(n - 1, x + r + 1)] - a[y * n + Math.max(0, x - r)]; } } for (let x = 0; x < n; x++) { let s = 0; for (let i = -r; i <= r; i++) s += t[cl(i, 0, n - 1) * n + x]; for (let y = 0; y < n; y++) { a[y * n + x] = s / w; s += t[Math.min(n - 1, y + r + 1) * n + x] - t[Math.max(0, y - r) * n + x]; } } } return a; };
  const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const next = () => new Promise(r => setTimeout(r, 0));

  /* ---------- 高度图 → 法线、凹处的暗、金属还是釉、釉色 ----------
     D：{edge(x) 外形, wire(x) 金属线（掐丝）, over(x) 更高的一层, cell(L, n, mm) 每格釉色 → {rgb, kind}, bare 没有釉的地方} */
  async function bake(D, n) {
    const k = n / MM, N = n * n, dO = D.dO ? D.dO(n) : sdf(mask(n, D.edge), n); await next();
    let m = mask(n, D.wire); if (D.close) { let d = sdf(m, n); for (let i = 0; i < N; i++) m[i] = cl(d[i] + D.close * k + .5, 0, 1); d = sdf(m, n); for (let i = 0; i < N; i++) m[i] = cl(d[i] - D.close * k + .5, 0, 1); } await next();
    const hi = D.over ? mask(n, D.over) : null, chan = D.chan ? mask(n, D.chan) : null; if (hi) for (let i = 0; i < N; i++) m[i] = Math.max(m[i], hi[i]); if (chan) for (let i = 0; i < N; i++) m[i] = Math.min(m[i], 1 - chan[i]);
    const rim = D.rim || 1; for (let i = 0; i < N; i++) m[i] = Math.max(m[i], cl(rim * k - dO[i] + .5, 0, 1));
    /* 一格一格认出来；太小的填成金属 */
    const lab = new Int32Array(N), q = new Int32Array(N), cells = [null]; for (let s = 0; s < N; s++) { if (lab[s] || m[s] > .5) continue; const id = cells.length, c = {id, a: 0, x: 0, y: 0, px: []}; let a = 0, b = 0; q[b++] = s; lab[s] = id; while (a < b) { const p = q[a++], x = p % n, y = p / n | 0; c.a++; c.x += x; c.y += y; if (x > 0 && !lab[p - 1] && m[p - 1] <= .5) lab[q[b++] = p - 1] = id; if (x < n - 1 && !lab[p + 1] && m[p + 1] <= .5) lab[q[b++] = p + 1] = id; if (y > 0 && !lab[p - n] && m[p - n] <= .5) lab[q[b++] = p - n] = id; if (y < n - 1 && !lab[p + n] && m[p + n] <= .5) lab[q[b++] = p + n] = id; } c.mm = c.a / k / k; c.x = (c.x / c.a - n / 2) / k; c.y = (c.y / c.a - n / 2) / k; if (c.mm < (D.tiny || .1)) { for (let i = 0; i < b; i++) { lab[q[i]] = 0; m[q[i]] = 1; } continue; } c.at = q[0]; cells.push(c); }
    await next(); const dM = sdf(m, n), dH = hi ? sdf(hi, n) : null; await next();
    /* 高度，毫米。釉在金属边上爬高一点；金属边是圆的，粗线再高一层 */
    const z = new Float32Array(N), bv = D.bevel || .14, sink = D.sink || .1; for (let i = 0; i < N; i++) { const d = dM[i] / k; let v; if (d > -.02) { const u = cl(d / bv, 0, 1); v = .06 + bv * .8 * Math.sqrt(1 - (1 - u) * (1 - u)); if (dH) { const w = cl((dH[i] / k + .06) / .2, 0, 1); v += (D.lift || .16) * Math.sqrt(1 - (1 - w) * (1 - w)); } } else v = -sink + sink * Math.exp(d / .09); z[i] = v; }
    if (D.relief) D.relief(z, n, k, {dM, dO, lab});
    blur(z, n, 1); await next(); const lo = blur(Float32Array.from(z), n, Math.max(1, Math.round(.22 * k))), lo2 = blur(Float32Array.from(z), n, Math.max(2, Math.round(.7 * k)));
    const A = new Uint8Array(N * 4), B = new Uint8Array(N * 4); D.cells && D.cells(cells, {lab, n, k});
    /* 釉色往金属底下多铺一点，缩小时边上不漏色 */
    let fr = []; for (let i = 0; i < N; i++) if (lab[i]) fr.push(i); const L = lab.slice(), reach = Math.ceil(.35 * k); let ring = []; for (const i of fr) { const x = i % n; if ((x && !L[i - 1]) || (x < n - 1 && !L[i + 1]) || (i >= n && !L[i - n]) || (i < N - n && !L[i + n])) ring.push(i); } for (let s = 0; s < reach && ring.length; s++) { const nx = []; for (const i of ring) for (const j of [i - 1, i + 1, i - n, i + n]) if (j >= 0 && j < N && !L[j]) { L[j] = L[i]; nx.push(j); } ring = nx; }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, a = z[y * n + Math.min(n - 1, x + 1)] - z[y * n + Math.max(0, x - 1)], b = z[Math.min(n - 1, y + 1) * n + x] - z[Math.max(0, y - 1) * n + x], sx = -a * k / 2, sy = b * k / 2, l = 1 / Math.sqrt(1 + sx * sx + sy * sy), o = i * 4; A[o] = 127.5 + 127.5 * sx * l; A[o + 1] = 127.5 + 127.5 * sy * l; A[o + 2] = 255 * cl(1 - 2.6 * Math.max(0, lo[i] - z[i]) - 1.5 * Math.max(0, lo2[i] - z[i]), 0, 1); A[o + 3] = 255 * cl(dM[i] + .5, 0, 1); const c = cells[L[i]]; if (c && c.rgb) { const q = c.at2 ? c.at2((x - n / 2) / k, (y - n / 2) / k) : c.rgb; const th = c.at2 && !c.kind ? 1 : .84 + .42 * Math.exp(Math.min(0, dM[i]) / k / .3); B[o] = Math.min(255, q[0] * th); B[o + 1] = Math.min(255, q[1] * th); B[o + 2] = Math.min(255, q[2] * th); } B[o + 3] = dO[i] / k < rim * .55 ? 0 : 64 + ((c && c.kind) || 0) * 38; }
    return {n, A, B, dO, k, cells};
  }
  /* 背面：喷砂的底，錾刻的字，一枚小戳 */
  async function bakeBack(D, T, n) { const k = n / MM, N = n * n, r = rng(T.seed ^ 77), t = mask(n, x => D.engrave(x)), p = mask(n, x => D.punch(x)), d = sdf(t, n), e = sdf(p, n), z = new Float32Array(N), g = new Float32Array(N); await next(); for (let i = 0; i < N; i++) g[i] = r() - .5; blur(g, n, 1); const A = new Uint8Array(N * 4), B = new Uint8Array(N * 4), d0 = D.dO ? D.dO(n) : sdf(mask(n, D.edge), n), dO = d0.map((_, i) => d0[i - i % n + n - 1 - i % n]);
    for (let i = 0; i < N; i++) { const a = d[i] / k, b = e[i] / k; z[i] = g[i] * .055 - .2 * ss(-.03, .12, a) - .1 * ss(-.04, .08, b); } blur(z, n, 1); const lo = blur(Float32Array.from(z), n, Math.round(.2 * k));
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, a = z[y * n + Math.min(n - 1, x + 1)] - z[y * n + Math.max(0, x - 1)], b = z[Math.min(n - 1, y + 1) * n + x] - z[Math.max(0, y - 1) * n + x], sx = -a * k / 2, sy = b * k / 2, l = 1 / Math.sqrt(1 + sx * sx + sy * sy), o = i * 4; A[o] = 127.5 + 127.5 * sx * l; A[o + 1] = 127.5 + 127.5 * sy * l; A[o + 2] = 255 * cl(1 - 7.5 * Math.max(0, lo[i] - z[i] - .012), 0, 1); A[o + 3] = 255; B[o + 3] = dO[i] / k < .38 ? 0 : 64; } return {n, A, B}; }

  /* ---------- 外形的轮廓：从距离场描出来，等距取点 ---------- */
  function loops(d, n, k) { const st = Math.max(1, Math.round(n / 256)), w = Math.floor(n / st), v = (x, y) => d[Math.min(n - 1, y * st) * n + Math.min(n - 1, x * st)], seg = new Map(), key = (x, y, e) => (y * w + x) * 2 + e, pt = {};
    const P = (x, y, e) => { const K = key(x, y, e); if (!pt[K]) { const a = v(x, y), b = e ? v(x, y + 1) : v(x + 1, y), u = a / (a - b); pt[K] = e ? [x, y + u] : [x + u, y]; } return K; };
    for (let y = 0; y < w - 1; y++) for (let x = 0; x < w - 1; x++) { const a = v(x, y) > 0, b = v(x + 1, y) > 0, c = v(x + 1, y + 1) > 0, e = v(x, y + 1) > 0; if (a === b && b === c && c === e) continue; const t = () => P(x, y, 0), r = () => P(x + 1, y, 1), bo = () => P(x, y + 1, 0), l = () => P(x, y, 1), s = (p, q) => seg.set(p, q); const m = a | b << 1 | c << 2 | e << 3;
      ({1: () => s(l(), t()), 2: () => s(t(), r()), 3: () => s(l(), r()), 4: () => s(r(), bo()), 5: () => { s(l(), t()); s(r(), bo()); }, 6: () => s(t(), bo()), 7: () => s(l(), bo()), 8: () => s(bo(), l()), 9: () => s(bo(), t()), 10: () => { s(t(), r()); s(bo(), l()); }, 11: () => s(bo(), r()), 12: () => s(r(), l()), 13: () => s(r(), t()), 14: () => s(t(), l())})[m](); }
    const out = []; while (seg.size) { const s = seg.keys().next().value; let c = s, L = []; do { L.push(pt[c]); const nx = seg.get(c); seg.delete(c); c = nx; } while (c != null && c !== s && L.length < 1e5); let p = L.map(([x, y]) => [(x * st - n / 2) / k, (y * st - n / 2) / k]); if (p.length < 12) continue;
      let len = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; len += Math.hypot(b[0] - a[0], b[1] - a[1]); }); const M = Math.max(48, Math.round(len / .16)), o = []; let i = 0, acc = 0, a = p[0], b = p[1 % p.length], sl = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let j = 0; j < M; j++) { const t = len * j / M; while (acc + sl < t) { acc += sl; i++; a = p[i % p.length]; b = p[(i + 1) % p.length]; sl = Math.hypot(b[0] - a[0], b[1] - a[1]); } const u = sl ? (t - acc) / sl : 0; o.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); }
      for (let q = 0; q < 3; q++) { const c2 = o.map((c, j) => { const l = o[(j + M - 1) % M], r = o[(j + 1) % M]; return [(l[0] + 2 * c[0] + r[0]) / 4, (l[1] + 2 * c[1] + r[1]) / 4]; }); c2.forEach((c, j) => o[j] = c); } o.len = len; out.push(o); }
    /* 哪边是里面：看第一圈往左一点点是不是在外形里 */
    const o = out[0], a = o[0], b = o[2], q = Math.hypot(b[0] - a[0], b[1] - a[1]), X = o[1][0] - (b[1] - a[1]) / q * .4, Y = o[1][1] + (b[0] - a[0]) / q * .4; out.sg = d[Math.round(Y * k + n / 2) * n + Math.round(X * k + n / 2)] > 0 ? 1 : -1; return out; }

  /* ---------- 网格 ---------- 每个点：位置 3、法线 3、沿边走了多少、材料（0 正面 1 边 2 背面 3 别针） */
  const mesh = () => ({v: [], i: []});
  function edgeMesh(M, L, th, rim) { const R = rim / 2, pf = [], a = (x, z, nx, nz) => pf.push([x, z, nx, nz]); a(rim + .05, -.25, 1, .05); a(rim, .13, 1, .05); a(rim - .03, .175, .6, .8); a(rim - .07, .19, 0, 1); a(.23, .19, 0, 1); a(.205, .185, -.4, .92); a(.185, .17, -.72, .7); a(.025, .01, -.72, .7); a(.005, -.02, -.92, .4); a(0, -.12, -1, 0); a(.07, -.2, -1, 0); a(.07, -th + .35, -1, 0); a(0, -th + .27, -1, 0); for (let i = 0; i <= 4; i++) { const t = Math.PI / 2 * i / 4; a(.3 - .3 * Math.cos(t), -th + .2 - .3 * Math.sin(t), -Math.cos(t), -Math.sin(t)); } a(.55, -th - .09, 0, -1);
    for (const o of L) { const n = o.length, b = M.v.length / 8, m = pf.length, sg = L.sg; let s = 0; for (let j = 0; j <= n; j++) { const c = o[j % n], l = o[(j + n - 1) % n], r = o[(j + 1) % n]; let tx = r[0] - l[0], ty = r[1] - l[1]; const q = Math.hypot(tx, ty) || 1; tx /= q; ty /= q; const ix = -ty * sg, iy = tx * sg; for (const [x, z, nx, nz] of pf) { const w = Math.hypot(nx, nz); M.v.push(c[0] + ix * x, -(c[1] + iy * x), z, ix * nx / w, -iy * nx / w, nz / w, s, 1); } s += o.len / n; } for (let j = 0; j < n; j++) for (let i = 0; i < m - 1; i++) { const p = b + j * m + i, q = p + m; M.i.push(p, q, p + 1, p + 1, q, q + 1); } } }
  const quad = (M, z, kind, s) => { const b = M.v.length / 8, S = MM / 2; [[-S, -S], [S, -S], [S, S], [-S, S]].forEach(([x, y]) => M.v.push(x, y, z, 0, 0, s, 0, kind)); s > 0 ? M.i.push(b, b + 1, b + 2, b, b + 2, b + 3) : M.i.push(b, b + 2, b + 1, b, b + 3, b + 2); };
  /* 沿一串点走的圆棒 */
  function rod(M, P, rad, sd = 18, flat = 1) { const b = M.v.length / 8, n = P.length; let px = [0, 0, 1]; for (let j = 0; j < n; j++) { const a = P[Math.max(0, j - 1)], c = P[Math.min(n - 1, j + 1)]; let t = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], l = Math.hypot(...t) || 1; t = t.map(v => v / l); const dt = px[0] * t[0] + px[1] * t[1] + px[2] * t[2]; let u = px.map((v, i) => v - t[i] * dt); l = Math.hypot(...u); if (l < .05) { u = [1, 0, 0]; l = 1; } u = u.map(v => v / l); px = u; const w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], r = typeof rad === 'function' ? rad(j / (n - 1)) : rad; for (let i = 0; i <= sd; i++) { const q = i / sd * Math.PI * 2, C = Math.cos(q), S = Math.sin(q), N = [0, 1, 2].map(e => u[e] * C + w[e] * S); M.v.push(P[j][0] + N[0] * r, P[j][1] + N[1] * r, P[j][2] + N[2] * r * flat, ...N, j * .3, 3); } } for (let j = 0; j < n - 1; j++) for (let i = 0; i < sd; i++) { const p = b + j * (sd + 1) + i, q = p + sd + 1; M.i.push(p, p + 1, q, q, p + 1, q + 1); } }
  const cap = u => Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, Math.abs(u * 2 - 1) * 1.0), 14)));
  /* 别针：焊上去的底座、转轴、针、扣 */
  function pin(M, D, th) { const {y, w} = D.pin, ox = -(D.pin.x || 0), st = M.v.length, z = -th - .1, X = w / 2, ln = (a, b, n) => Array.from({length: n + 1}, (_, i) => a.map((v, j) => v + (b[j] - v) * i / n));
    rod(M, ln([-X - 1.6, y, z - .12], [-X + 1.8, y, z - .12], 24), u => 1.15 * Math.pow(cap(u), .5) + .001, 28, .3); rod(M, ln([X - 1.8, y, z - .12], [X + 1.6, y, z - .12], 24), u => 1.15 * Math.pow(cap(u), .5) + .001, 28, .3);
    rod(M, ln([-X, y - .95, z - 1.05], [-X, y + .95, z - 1.05], 20), u => .62 * cap(u) + .001, 24); for (const s of [-1, 1]) rod(M, ln([-X, y + s * .72, z + .1], [-X, y + s * .72, z - 1.1], 8), .42, 18);
    rod(M, ln([-X, y, z - 1.05], [X + 1.5, y, z - 1.3], 60), u => .36 * Math.min(1, Math.pow((1 - u) / .16, .8)) + .012, 20);
    rod(M, Array.from({length: 34}, (_, i) => { const t = -Math.PI * .5 + i / 33 * Math.PI * 1.5; return [X, y + Math.cos(t) * .95 , z - 1.25 + Math.sin(t) * -.95]; }).map(([a, b, c]) => [a, b, c]), u => .3 * cap(u) + .001, 16); for (let i = st; i < M.v.length; i += 8) M.v[i] += ox; }

  /* ---------- 画 ---------- */
  const VS = `attribute vec3 p,n;attribute vec2 e;uniform mat4 V;uniform mat3 R;uniform vec3 O;varying vec3 P,N,L;varying vec2 E;void main(){L=p;E=e;N=R*n;P=R*p+O;gl_Position=V*vec4(P,1.);}`;
  const FS = `#extension GL_OES_standard_derivatives:enable
precision highp float;varying vec3 P,N,L;varying vec2 E;uniform mat3 R;uniform vec3 C,M,PT;uniform vec4 Q;uniform vec2 gz;uniform sampler2D A,B,A2,B2,H,S;uniform float X,rt,shade,br;
vec3 dec(vec3 c){return(exp2(c*9.)-1.)*.125;}
vec3 lv(vec2 u,vec2 o,vec2 s,float w){vec2 h=vec2(.5/w,1./w);u.y=clamp(u.y,h.y,1.-h.y);u.x=clamp(u.x,h.x,1.-h.x);return dec(texture2D(H,o+u*s).rgb);}
vec3 env0(vec3 d,float r){vec2 u=vec2(fract(atan(d.z,d.x)*.15915494+rt),acos(clamp(d.y,-1.,1.))*.31830989);vec3 a,b;float f;
 if(r<.12){a=lv(u,vec2(0.),vec2(1.,.5),1024.);b=lv(u,vec2(0.,.5),vec2(.5,.25),512.);f=r/.12;}
 else if(r<.32){a=lv(u,vec2(0.,.5),vec2(.5,.25),512.);b=lv(u,vec2(0.,.75),vec2(.25,.125),256.);f=(r-.12)/.2;}
 else if(r<.6){a=lv(u,vec2(0.,.75),vec2(.25,.125),256.);b=lv(u,vec2(0.,.875),vec2(.125,.0625),128.);f=(r-.32)/.28;}
 else{a=lv(u,vec2(0.,.875),vec2(.125,.0625),128.);b=lv(u,vec2(0.,.9375),vec2(.0625,.03125),64.);f=clamp((r-.6)/.4,0.,1.);}
 return mix(a,b,f);}
vec3 lin(vec3 c){return c*c*(c*.305306+.682171)+c*.012523;}
float sch(float c){float x=1.-clamp(c,0.,1.);return x*x*x*x*x;}
/* 釉底下的车花：1 水波 2 放射 3 斜格 4 团花。返回斜率 */
vec3 env(vec3 d,float r){return env0(d,r)+vec3(.12,.116,.108)*smoothstep(.62-r*.6,1.,dot(d,vec3(-.24,.32,.917)));}
vec2 cut(vec2 p,float k){vec2 g;if(k<1.5){float q=p.x*1.15+sin(p.y*.31)*2.4,a=p.y*14.+sin(q)*3.;g=vec2(cos(q)*.246,1.)*cos(a)*.1;}
 else if(k<2.5){vec2 q=p-PT.xy;float r=length(q)+.01,t=atan(q.y,q.x);float s=cos(t*132.);g=vec2(-q.y,q.x)/r*s*.2*smoothstep(.0,7.,r);}
 else if(k<3.5){float a=cos((p.x+p.y)*5.),b=cos((p.x-p.y)*5.);g=vec2(a+b,a-b)*.2;}
 else if(k>4.5){vec2 q=p-PT.xy;float r=length(q)+.01;float a=texture2D(S,vec2(r*.31,.13)).z-.5;g=q/r*(cos(r*21.)*.16+a*.7);}
 else{vec2 q=p-PT.xy;float r=length(q)+.01,t=atan(q.y,q.x);float w=cos(r*6.+sin(t*18.)*1.4);g=q/r*w*.34+vec2(-q.y,q.x)/r*cos(t*18.)*w*.2;}return g;}
void main(){float pin=1.;vec3 v=normalize(C-P),n=normalize(N);float kind=E.y,mt=1.,ao=1.,ty=0.;vec3 al=vec3(0.);vec2 uv=vec2(L.x,-L.y)/40.+.5;float ro=Q.x;vec3 sc=texture2D(S,L.xy*.085).rgb-.5,sd=texture2D(S,L.xy*.031+.37).rgb-.5;
 if(kind<.5){vec4 a=texture2D(A,uv),b=texture2D(B,uv);if(b.a<.12)discard;vec2 s=a.rg*2.-1.;mt=a.a;ao=a.b;al=lin(b.rgb);ty=floor(clamp((b.a*255.-64.)/38.,0.,5.)+.5);n=vec3(s+L.xy*.0075,sqrt(max(.02,1.-dot(s,s))));if(br>0.){vec2 q=L.xy-PT.xy;float r=length(q)+.01;float a=texture2D(S,vec2(r*.9,atan(q.y,q.x)*.02)).r+texture2D(S,vec2(r*2.3,.4+atan(q.y,q.x)*.03)).g-1.;n.xy+=q/r*a*br*mt;ro+=br*.35;}}
 else if(kind<1.5){float side=step(.9,length(n.xy*0.+vec2(1.)))*step(L.z,-.18)*step(-2.6,L.z);if(L.z<-.18&&abs(n.z)<.2){float t=cos(E.x*7.4);n=normalize(n);vec3 tg=normalize(cross(vec3(0.,0.,1.),n));n=normalize(n+tg*t*.42);ao=.72+.28*sin(E.x*7.4);ro+=.06;}else sc*=.6;ao*=smoothstep(-.3,.12,L.z)*.25+.75;}
 else if(kind<2.5){vec2 u=vec2(L.x,-L.y)/40.+.5;vec4 a=texture2D(A2,vec2(1.-u.x,u.y)),b=texture2D(B2,vec2(1.-u.x,u.y));if(b.a<.12)discard;vec2 s=a.rg*2.-1.;s.x=-s.x;n=vec3(s,-sqrt(max(.02,1.-dot(s,s))));ao=a.b;ro=Q.y;vec2 q=L.xy-vec2(PT.z,Q.z);q-=vec2(.5,-.6);float d=length(vec2(max(abs(q.x)-Q.w,0.),q.y));pin=mix(.4,1.,smoothstep(.1,2.4,d));}
 if(kind<2.5&&kind>.5&&kind<1.5==false){}
 if(kind>3.5){bool bk=kind>4.8;vec2 u=vec2(L.x,-L.y)/40.+.5;if(bk)u.x=1.-u.x;vec4 b=bk?texture2D(B2,u):texture2D(B,u);if(b.a<.5)discard;vec3 pn=normalize(R*vec3(sc.xy*.10+L.xy*.006,bk?-1.:1.));vec3 a=lin(b.rgb/max(b.a,.01));if(kind>4.2&&!bk)a=vec3(.62,.55,.42)*.8;float f2=sch(max(dot(pn,v),.03));vec3 c2=a*(env(pn,1.)*.75+env(pn,.7)*.35)+env(reflect(-v,pn),.42)*(.025+f2*.35);c2*=X*shade;c2=(c2*(2.51*c2+.03))/(c2*(2.43*c2+.59)+.14);gl_FragColor=vec4(pow(clamp(c2,0.,1.),vec3(1./2.2)),1.);return;}
 vec3 wn;if(mt>.5||kind>.5)n.xy+=sc.xy*(kind<1.5?.075:.05);wn=kind<2.5&&(kind<.5||kind>1.5)?normalize(R*n):normalize(kind>2.5?n+vec3(sc.xy*.06,0.):n);if(kind>.5&&kind<1.5)wn=normalize(R*mix(transpose3(R)*wn,transpose3(R)*wn,1.));
 vec3 fw=fwidth(wn);float va=min(.35,dot(fw,fw)*1.6);float nv=max(dot(wn,v),.03);vec3 r=reflect(-v,wn);
 vec3 metal,glaze=vec3(0.);{float q=clamp(ro+va+abs(sd.z)*.12,0.,1.);vec3 F=M+(1.-M)*sch(nv)*.8;float hz=clamp(1.+dot(r,normalize(R*vec3(0.,0.,kind>1.5?-1.:1.)))*1.6,0.,1.);metal=env(r,q)*F;metal=mix(metal,metal*M*.5+M*env(wn,1.)*.12,1.-ao)*mix(.16,1.,ao*ao)*mix(.55,1.,hz);}
 if(kind<.5&&mt<.99){vec3 en=normalize(R*(vec3(n.xy*.8+L.xy*.0065,n.z)+vec3(sd.xy*.006,0.)));float nf=max(dot(en,v),.03);vec3 rr=reflect(-v,en);float F=.045+.955*sch(nf);vec3 co=env(rr,gz.x+va*.6)*F*(gz.x>.05?.42:1.);vec3 body;vec3 ir=env(en,1.);
  if(ty<.5){float sp=sc.z*.10;body=al*(1.+sp)*ir*.92*mix(.45,1.,ao);}
  else{vec3 lv3=normalize(vec3(dot(v,R[0]),dot(v,R[1]),dot(v,R[2])));vec3 t=refract(-lv3,vec3(0.,0.,1.),.64);vec2 bp=L.xy+t.xy/max(.2,-t.z)*.42;vec2 g=cut(bp,ty);vec3 bn=normalize(R*normalize(vec3(-g,1.)));vec3 br=reflect(-v,bn);float path=.5/max(.3,-t.z)+.5/max(.35,bn.z);vec3 ab=-log(max(al,vec3(.004)));vec3 tr=exp(-ab*path);vec3 base=(env(br,.26+va)*.75+env(bn,1.)*.4)*mix(vec3(.93),M,.25);body=base*tr*mix(.4,1.,ao)+al*ir*.10;}
  glaze=body*(1.-F)+co*mix(.6,1.,ao)+al*gz.y;}
 vec3 c=mix(glaze,metal,kind<.5?smoothstep(.25,.75,mt):1.)*X*shade*pin;
 c=max(vec3(0.),c-.004);c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}`.replace(/transpose3\(R\)\*wn/g, 'n').replace("if(kind<2.5&&kind>.5&&kind<1.5==false){}", '');
  /* 细划痕、手印、釉里的小点：一张能平铺的小图 */
  function dust() { const n = 512, c = h('canvas', {width: n, height: n}), x = c.getContext('2d'), r = rng(4711); x.fillStyle = 'rgb(128,128,128)'; x.fillRect(0, 0, n, n); for (let i = 0; i < 900; i++) { const a = r() * n, b = r() * n, t = r() * Math.PI, l = 14 + r() * r() * 170, v = r() < .5 ? 255 : 0; x.strokeStyle = `rgba(${v},${r() < .5 ? 255 : 0},128,${(.05 + r() * r() * .4).toFixed(3)})`; x.lineWidth = .4 + r() * .7; for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { if (a + ox < -200 || a + ox > n + 200 || b + oy < -200 || b + oy > n + 200) continue; x.beginPath(); x.moveTo(a + ox, b + oy); x.quadraticCurveTo(a + ox + Math.cos(t) * l / 2 + (r.q = 4), b + oy + Math.sin(t) * l / 2, a + ox + Math.cos(t) * l, b + oy + Math.sin(t) * l); x.stroke(); } } const d = x.getImageData(0, 0, n, n); const lf = Array.from({length: 64}, () => r()); const nz = (u, v) => { const X = Math.floor(u), Y = Math.floor(v), f = ss(0, 1, u - X), g = ss(0, 1, v - Y), q = (i, j) => lf[((j & 7) << 3) | (i & 7)]; return (q(X, Y) * (1 - f) + q(X + 1, Y) * f) * (1 - g) + (q(X, Y + 1) * (1 - f) + q(X + 1, Y + 1) * f) * g; }; for (let i = 0; i < n * n; i++) d.data[i * 4 + 2] = 255 * cl(.5 + (nz(i % n / 64, (i / n | 0) / 64) - .5) * .7 + (r() - .5) * .12, 0, 1); return d; }
  const img = s => new Promise((ok, no) => { const m = new Image(); m.onload = () => ok(m); m.onerror = no; m.src = s; });
  async function gl() { if (G.p) return G.p; return G.p = (async () => { const c = G.c = h('canvas', {class: 'bd-gl'}), g = G.g = c.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true}); g.getExtension('OES_standard_derivatives'); g.getExtension('OES_element_index_uint'); G.an = g.getExtension('EXT_texture_filter_anisotropic');
    const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); return o; }, par = g.getExtension('KHR_parallel_shader_compile'), p = G.pr = g.createProgram(), vs = sh(g.VERTEX_SHADER, VS), fs = sh(g.FRAGMENT_SHADER, FS); g.attachShader(p, vs); g.attachShader(p, fs); ['p', 'n', 'e'].forEach((a, i) => g.bindAttribLocation(p, i, a)); g.linkProgram(p); const env = img('assets/badge/env-' + (BADGE.env || 'studio') + '.webp').then(m => m.decode().then(() => m)), du = far() ? ask({dust: 1}).then(d => new Uint8Array(d.buffer)).catch(() => 0) : 0; if (par) while (!g.getProgramParameter(p, par.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 8)); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw Error([vs, fs].map(o => g.getShaderInfoLog(o)).join('') + g.getProgramInfoLog(p)); g.useProgram(p); G.u = {}; for (const k of ['V', 'R', 'O', 'C', 'M', 'PT', 'Q', 'A', 'B', 'A2', 'B2', 'H', 'S', 'X', 'rt', 'shade', 'br', 'gz']) G.u[k] = g.getUniformLocation(p, k);
    await next(); G.H = tex(await env, 0, 1); await next(); const dd = await du; G.S = dd ? tex(dd, 512) : tex(dust()); g.useProgram(p); ['A', 'B', 'A2', 'B2', 'H', 'S'].forEach((k, i) => g.uniform1i(G.u[k], i)); g.enable(g.DEPTH_TEST); return G; })(); }
  function tex(d, n, flat) { const g = G.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); if (n) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, n, n, 0, g.RGBA, g.UNSIGNED_BYTE, d); else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, d); const w = flat ? g.CLAMP_TO_EDGE : g.REPEAT; g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, w); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, w); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); if (!flat) g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, flat ? g.LINEAR : g.LINEAR_MIPMAP_LINEAR); if (!flat && G.an) g.texParameterf(g.TEXTURE_2D, G.an.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; }
  /* 先算好一枚（不碰显卡），再上传 */
  /* 某一高度上，外形里面从哪到哪（离边至少 m 毫米） */
  const chord = (f, y, m) => { const n = f.n, r = Math.round(y * f.k + n / 2) * n; let a = -1, b = -1; for (let x = 0; x < n; x++) if (f.dO[r + x] > m * f.k) { if (a < 0) a = x; b = x; } return [(a - n / 2) / f.k, (b - n / 2) / f.k]; };
  async function build(T, id, n = 1024) { const D = await DESIGN[id](T), P = PALS[T.look] || PALS.stardust; D.coat = P.coat; D.glow = P.glow; if (P.brush && !D.brush) D.brush = P.brush; const f = await bake(D, n), [pa, pb] = chord(f, -D.pin.y, 2.6); D.pin.x = -(pa + pb) / 2; D.pin.w = Math.min(D.pin.w, pb - pa - 3.4); { const [a, e] = chord(f, D.ty + 3, 1.6); D.cx = -(a + e) / 2; D.cw = e - a; } const b = await bakeBack(D, T, 1024), M = mesh(), th = D.th || 1.9; quad(M, 0, 0, 1); quad(M, -th - .1, 2, -1); edgeMesh(M, loops(f.dO, f.n, f.k), th, D.rim || 1); pin(M, D, th); return {D, f, b, M, th}; }
  const pics = async T => { if (T.pics) return T.pics; const st = (window.S && S.stops) || (typeof S === 'object' && S && S.stops) || []; const all = []; for (const s of st) { await next(); all.push(await (async s => { const u = typeof STPIC === 'object' && STPIC.of(s); if (!u) return null; try { const m = new Image(); m.src = u; await m.decode(); const n = 96, c = h('canvas', {width: n, height: n}), x = c.getContext('2d'), w = m.naturalWidth || m.width, hh = m.naturalHeight || m.height, q = Math.min(w, hh) * .8; x.imageSmoothingQuality = 'high'; x.drawImage(m, (w - q) / 2, (hh - q) / 2, q, q, 0, 0, n, n); const d = x.getImageData(0, 0, n, n).data, o = new Uint8Array(n * n * 3), ls = []; for (let i = 0; i < n * n; i += 3) ls.push(d[i * 4] * .3 + d[i * 4 + 1] * .6 + d[i * 4 + 2] * .1); ls.sort((a, b) => a - b); const p0 = ls[ls.length * .04 | 0], p1 = Math.max(p0 + 24, ls[ls.length * .96 | 0]); for (let i = 0; i < n * n; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], y = r * .3 + g * .6 + b * .1, k = Math.min(1, 70 / Math.max(1, Math.max(r, g, b) - Math.min(r, g, b))); [r, g, b].forEach((v, j) => { o[i * 3 + j] = cl(14 + (y - p0) / (p1 - p0) * 176 + (v - y) * k, 8, 205); }); } return o; } catch (_) { return null; } })(s)); } return T.pics = all; };
  /* 算贴图放到后台线程：把这个文件自己的源码塞进去跑同一个 build，页面一帧都不等它。开不了线程（老机型）就在原地算 */
  let wk = null, no = 0; const jobs = new Map();
  const ask = m => load('assets/rmap/demo.js').then(() => new Promise((ok, bad) => { if (!wk) { const src = `const window=self,h=(t,a={})=>new OffscreenCanvas(a.width||1,a.height||1);${rng.toString().startsWith('function') ? rng : 'const rng=' + rng};let VMAPDATA;const badgeKit=${badgeKit},B=badgeKit();onmessage=async e=>{const {k,T,id,n,geo,dust}=e.data;if(geo)self.VMAPDATA=VMAPDATA={demo:geo};try{if(dust){const d=B.dust().data;return postMessage({k,r:d},[d.buffer])}const {D,f,b,M,th}=await B.build(T,id,n),v=new Float32Array(M.v),i=new Uint32Array(M.i),q={};for(const j in D)if(typeof D[j]!=='function')q[j]=D[j];postMessage({k,r:{D:q,f:{A:f.A,B:f.B,n:f.n,k:f.k,dO:f.dO},b:{A:b.A,B:b.B,n:b.n},M:{v,i},th}},[...new Set([f.A.buffer,f.B.buffer,f.dO.buffer,b.A.buffer,b.B.buffer,v.buffer,i.buffer])])}catch(x){postMessage({k,x:String(x&&x.stack||x)})}}`; wk = new Worker(URL.createObjectURL(new Blob([src]))); wk.onmessage = e => { const j = jobs.get(e.data.k); jobs.delete(e.data.k); e.data.x ? j[1](e.data.x) : j[0](e.data.r); }; wk.onerror = e => { jobs.forEach(j => j[1](e.message)); jobs.clear(); }; wk.g = VMAPDATA.demo; }
    const k = ++no; jobs.set(k, [ok, bad]); wk.postMessage({k, ...m, geo: wk.g}); wk.g = null; })), far = () => typeof Worker === 'function' && typeof OffscreenCanvas === 'function', away = (T, id, n) => ask({T: {id: T.id, look: T.look, pal: T.pal, seed: T.seed, city: T.city, date: T.date, pics: T.pics}, id, n}), work = (T, id, n) => far() ? away(T, id, n).catch(e => { BADGE.why = String(e); return build(T, id, n); }) : build(T, id, n);
  const kk = (T, id, n) => [T.id, T.look, T.pal, id, n].join('|'), done = new Map();
  function ready(T, id, n = 1024) { const key = kk(T, id, n); if (!bakes.has(key)) bakes.set(key, (async () => { await gl(); await pics(T); const t0 = performance.now(), {D, f, b, M, th} = await work(T, id, n); await next(); const t1 = performance.now(), g = G.g, vb = g.createBuffer(), ib = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, vb); g.bufferData(g.ARRAY_BUFFER, new Float32Array(M.v), g.STATIC_DRAW); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ib); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint32Array(M.i), g.STATIC_DRAW); const A = tex(f.A, f.n); await next(); const B = tex(f.B, f.n); await next(); const A2 = tex(b.A, b.n); await next(); const B2 = tex(b.B, b.n); await next(); const o = {D, vb, ib, n: M.i.length, th, A, B, A2, B2, sd: shape(f.dO, f.n, f.k), w: D.size && D.size[0], h: D.size && D.size[1]}; o.ms = performance.now() - t0; o.up = performance.now() - t1; if (D.size) size[id] = D.size; done.set(key, o); return o; })()); return bakes.get(key); }
  /* 姿势 q：{x, y 中心在画布上的位置（像素）, s 每毫米多少像素, rx, ry, rz 弧度} */
  function draw(o, w, hh, q, pre) { const g = G.g, u = G.u; if (G.c.width !== w || G.c.height !== hh) { G.c.width = w; G.c.height = hh; } g.viewport(0, 0, w, hh); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); pre && pre(); g.useProgram(G.pr); g.bindBuffer(g.ARRAY_BUFFER, o.vb); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, o.ib); [3, 3, 2].reduce((a, k, i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, k, g.FLOAT, false, 32, a); return a + k * 4; }, 0);
    const cx = Math.cos(q.rx || 0), sx = Math.sin(q.rx || 0), cy = Math.cos(q.ry || 0), sy = Math.sin(q.ry || 0), cz = Math.cos(q.rz || 0), sz = Math.sin(q.rz || 0), mul = (a, b) => [0, 1, 2].flatMap(r => [0, 1, 2].map(c => a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c])), m = mul(mul([1, 0, 0, 0, cx, -sx, 0, sx, cx], [cy, 0, sy, 0, 1, 0, -sy, 0, cy]), [cz, -sz, 0, sz, cz, 0, 0, 0, 1]);
    const d = 130, X = 2 * q.s * d / w, Y = 2 * q.s * d / hh, ox = (q.x - w / 2) / q.s, oy = (hh / 2 - q.y) / q.s, nr = 20, fr = 400; g.uniformMatrix3fv(u.R, false, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]); g.uniform3f(u.O, 0, 0, o.th / 2); g.uniform3f(u.C, 0, 0, d); g.uniformMatrix4fv(u.V, false, [X, 0, 0, 0, 0, Y, 0, 0, -ox * 2 * q.s / w, -oy * 2 * q.s / hh, (fr + nr) / (fr - nr), 1, ox * 2 * q.s / w * d, oy * 2 * q.s / hh * d, -2 * fr * nr / (fr - nr) - d * (fr + nr) / (fr - nr), 0].map((v, i) => v)); flip(u, X, Y, ox, oy, q, w, hh, d, nr, fr);
    const D = o.D, mt = D.metal || METAL.gold; g.uniform3fv(u.M, mt.f); g.uniform4f(u.Q, mt.r, mt.rb || .34, D.pin.y, D.pin.w / 2 + 1); g.uniform3f(u.PT, ...(D.pt || [0, 0]), -(D.pin.x || 0)); g.uniform1f(u.X, (D.gain || 1) * (BADGE.gain || 2.05)); g.uniform1f(u.rt, BADGE.rot == null ? .5 : BADGE.rot); g.uniform2f(u.gz, D.coat || .02, D.glow || 0); g.uniform1f(u.br, D.brush || 0); g.uniform1f(u.shade, q.dim == null ? 1 : q.dim); [o.A, o.B, o.A2, o.B2, G.H, G.S].forEach((t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); }); g.drawElements(g.TRIANGLES, o.n, g.UNSIGNED_INT, 0); }
  /* 透视：物体正中（z=0）在画布 (x,y)，每毫米 s 像素；镜头在它正前方 d 毫米 */
  const flip = (u, X, Y, ox, oy, q, w, hh, d, nr, fr) => { const a = (fr + nr) / (nr - fr), b = 2 * fr * nr / (nr - fr), tx = ox * 2 * q.s / w, ty = oy * 2 * q.s / hh; /* clip.w = d - z */ G.g.uniformMatrix4fv(u.V, false, [X, 0, 0, 0, 0, Y, 0, 0, -tx, -ty, a, -1, tx * d, ty * d, b - a * d, d]); };
  const VS2 = 'attribute vec2 q;uniform vec4 a,b;varying vec2 u;void main(){u=q;vec2 p=(q-.5)*40.*a.z;float c=cos(b.x),s=sin(b.x);p=vec2(p.x*c*b.y-p.y*s,p.x*s*b.y+p.y*c)+a.xy;gl_Position=vec4(p.x/b.z*2.-1.,1.-p.y/b.w*2.,0.,1.);}', FS2 = 'precision highp float;varying vec2 u;uniform sampler2D D;uniform vec4 c;uniform vec2 k;void main(){float d=(texture2D(D,u).r-.5)*16.;if(k.y<.5){float a=smoothstep(-k.x,k.x,d);gl_FragColor=vec4(c.rgb,1.)*c.a*a;}else{float e=.02;vec2 g=vec2(texture2D(D,u+vec2(e,0.)).r-texture2D(D,u-vec2(e,0.)).r,texture2D(D,u+vec2(0.,e)).r-texture2D(D,u-vec2(0.,e)).r);float r=exp(-pow((d-.35)/.55,2.)),l=dot(normalize(g+1e-5),vec2(-.6,-.8));float dk=r*max(-l,0.)*.0+r*max(l,0.)*.34+smoothstep(0.,.6,d)*.05,lt=r*max(-l,0.)*.42;gl_FragColor=vec4(vec3(1.)*lt,lt+dk)*c.a;}}';
  /* 纸上的影子（px：中心 x y、每毫米多少像素、歪多少、横向压扁、软多少毫米、深浅）；print = 压过的浅印 */
  function flat(o, w, hh, f) { const g = G.g; if (!G.p2) { const sh = (t, s) => { const q = g.createShader(t); g.shaderSource(q, s); g.compileShader(q); if (!g.getShaderParameter(q, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(q)); return q; }, p = G.p2 = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, VS2)); g.attachShader(p, sh(g.FRAGMENT_SHADER, FS2)); g.bindAttribLocation(p, 0, 'q'); g.linkProgram(p); G.u2 = {}; ['a', 'b', 'c', 'k', 'D'].forEach(k => { G.u2[k] = g.getUniformLocation(p, k); }); G.qb = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, G.qb); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW); }
    g.useProgram(G.p2); g.disable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.bindBuffer(g.ARRAY_BUFFER, G.qb); g.disableVertexAttribArray(1); g.disableVertexAttribArray(2); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, o.sd); g.uniform1i(G.u2.D, 0); g.uniform4f(G.u2.a, f.x, f.y, f.s, 0); g.uniform4f(G.u2.b, f.rz || 0, f.q == null ? 1 : f.q, w, hh); g.uniform4f(G.u2.c, .03, .02, .05, f.o); g.uniform2f(G.u2.k, Math.max(.12, f.b || .5), f.print ? 1 : 0); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); g.disable(g.BLEND); g.enable(g.DEPTH_TEST); }
  const shape = (dO, n, k) => { const m = 256, a = new Uint8Array(m * m * 4); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const v = 128 + dO[Math.floor((y + .5) * n / m) * n + Math.floor((x + .5) * n / m)] / k * 16; const o = (y * m + x) * 4; a[o] = a[o + 1] = a[o + 2] = cl(v, 0, 255); a[o + 3] = 255; } return tex(a, m); };
  /* 纸片一类的物件：几层叠出厚度，外形跟着画布的透明走（齿孔、撕边都算） */
  const papers = new WeakMap();
  async function sheet(m) { if (papers.has(m.front)) return papers.get(m.front); await gl(); const g = G.g, [w, hh, th] = [m.mm[0], m.mm[1], m.mm[2] || .35], f = 34 / Math.max(w, hh), pot = (c, mir) => { const n = 1024, q = h('canvas', {width: n, height: n}), x = q.getContext('2d', {willReadFrequently: true}), W = w * f * n / MM, H = hh * f * n / MM; if (c) x.drawImage(c, (n - W) / 2, (n - H) / 2, W, H); else { x.drawImage(m.front, (n - W) / 2, (n - H) / 2, W, H); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#e9e1cd'; x.fillRect(0, 0, n, n); } return x.getImageData(0, 0, n, n); }, F = pot(m.front), K = pot(m.back), a = new Float32Array(1024 * 1024); for (let i = 0; i < a.length; i++) a[i] = F.data[i * 4 + 3] / 255; const d = sdf(a, 1024), M = mesh(), L = 7; for (let i = 0; i < L; i++) quad(M, -th * i / (L - 1), i ? i === L - 1 ? 5 : 4.5 : 4, i === L - 1 ? -1 : 1); for (let i = 1; i < L - 1; i++) quad(M, -th * i / (L - 1), 4.5, -1);
    const vb = g.createBuffer(), ib = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, vb); g.bufferData(g.ARRAY_BUFFER, new Float32Array(M.v), g.STATIC_DRAW); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ib); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint32Array(M.i), g.STATIC_DRAW); const t = tex(F.data, 1024), t2 = tex(K.data, 1024), o = {D: {metal: METAL.silver, pin: {y: 0, w: 1}, paper: 1}, vb, ib, n: M.i.length, th, A: t, B: t, A2: t2, B2: t2, sd: shape(d, 1024, 1024 / MM), w: w * f, h: hh * f}; papers.set(m.front, o); return o; }
  const METAL = {gold: {f: [1.0, .71, .33], r: .1, rb: .34}, silver: {f: [.94, .92, .87], r: .09, rb: .32}, bronze: {f: [.93, .6, .38], r: .13, rb: .36}, steel: {f: [.56, .56, .54], r: .2, rb: .4}, old: {f: [.62, .43, .25], r: .22, rb: .42}, black: {f: [.2, .21, .25], r: .07, rb: .26}};

  /* ---------- 三枚 ---------- */
  const DESIGN = {}, load = s => new Promise((ok, no) => { if (window.VMAPDATA && VMAPDATA.demo) return ok(); const e = h('script', {src: s}); e.onload = ok; e.onerror = no; document.head.append(e); });
  const geo = async () => { await load('assets/rmap/demo.js'); const d = VMAPDATA.demo; if (d._) return d._; const un = a => { const r = []; let x = d.o[0], y = d.o[1]; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; r.push([x / d.q, y / d.q]); } return r; }; return d._ = {names: d.names, roads: d.roads.map(([c, n, a]) => ({c, n: d.names[n] || '', p: un(a)})), b: d.b.map(([z, a]) => ({z, p: un(a)})), water: d.water.map(un), green: d.green.map(un), route: d.route, stops: d.stops}; };
  const poly = (x, p, close) => { x.beginPath(); p.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); if (close) x.closePath(); };
  /* 背面的字：城市、日期、编号；左下一枚「城瘾」小戳 */
  /* 刻刀走的数字：每个数字几笔，点按 0～1 给；起刀细、中段吃深、收刀挑出去，每个字都不完全一样 */
  const DIG = {0: [[[.5, .02], [.12, .3], [.12, .72], [.46, .98], [.86, .7], [.84, .28], [.44, .03]]], 1: [[[.28, .2], [.56, .02]], [[.56, .02], [.52, .5], [.5, 1]]], 2: [[[.14, .24], [.42, .01], [.82, .2], [.62, .56], [.1, .97]], [[.1, .97], [.5, .93], [.9, .97]]], 3: [[[.16, .12], [.56, .01], [.82, .22], [.42, .46]], [[.42, .46], [.88, .66], [.62, .96], [.1, .88]]], 4: [[[.62, .02], [.34, .4], [.06, .68], [.94, .66]], [[.68, .4], [.64, .72], [.62, 1.02]]], 5: [[[.82, .03], [.26, .05], [.2, .42]], [[.2, .42], [.66, .38], [.88, .68], [.56, .98], [.1, .9]]], 6: [[[.76, .04], [.3, .3], [.12, .7], [.46, .98], [.84, .74], [.56, .48], [.16, .64]]], 7: [[[.1, .06], [.5, .04], [.9, .05], [.6, .5], [.4, 1]]], 8: [[[.5, .47], [.16, .24], [.5, .01], [.82, .22], [.5, .47], [.12, .74], [.48, .99], [.88, .74], [.5, .47]]], 9: [[[.84, .32], [.5, .04], [.16, .3], [.44, .54], [.84, .3], [.76, .7], [.5, 1]]]};
  const carve = (x, t, cx, cy, s, r) => { const w = s * .62, X = cx - t.length * w / 2; [...t].forEach((q, i) => { const ox = X + i * w + (r() - .5) * s * .05, oy = cy - s / 2 + (r() - .5) * s * .07, sl = -.12 + (r() - .5) * .07, z = s * (.97 + r() * .07), dot = (a, b, d) => { x.beginPath(); x.arc(a, b, d, 0, 7); x.fill(); }; if (!DIG[q]) { dot(ox + w * .4, oy + s * .95, s * .065); return; } for (const L of DIG[q]) { const n = L.length, P = i => L[cl(i, 0, n - 1)], K = (n - 1) * 26; for (let j = 0; j <= K; j++) { const u = j / K, a = u * (n - 1), e = Math.min(n - 2, Math.floor(a)), f = a - e, h = k => { const p0 = P(e - 1)[k], p1 = P(e)[k], p2 = P(e + 1)[k], p3 = P(e + 2)[k]; return .5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f); }, yy = h(1); dot(ox + (h(0) * .5 - (yy - .5) * sl) * z, oy + yy * z, s * (.018 + .062 * Math.pow(Math.sin(Math.PI * Math.pow(u, .72)), .7))); } } }); };
  const backText = (T, y) => ({ty: y, engrave(x) { x.translate(this.cx || 0, 0); const cw = this.cw || 18; x.textAlign = 'center'; x.textBaseline = 'middle'; const f = '"Songti SC","STSong",serif', fit = (t, s, w, yy, sp) => { x.font = `900 ${s}px ${f}`; x.letterSpacing = (sp || 0) + 'px'; const k = Math.min(1, w / x.measureText(t).width); x.font = `900 ${s * k}px ${f}`; x.fillText(t, 0, yy); }; fit(T.city, 3.5, cw, y, .4); carve(x, T.date, 0, y + 4.6, Math.min(2.5, cw * .8 / T.date.length / .62), rng(T.seed ^ 91)); x.letterSpacing = '0px'; }, punch(x) { const c = [this.cx || 0, y + 9.4]; x.beginPath(); x.roundRect(c[0] - 2.5, c[1] - 1.35, 5, 2.7, .5); x.fill(); x.globalCompositeOperation = 'destination-out'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 2px "Songti SC","STSong",serif'; x.fillText('城瘾', c[0], c[1] + .08); x.globalCompositeOperation = 'source-over'; }});

  /* 一、走过的街：街道是掐丝，街区一格一釉；挨着路线的街区亮着；江是透明釉，底下车出水波 */
  DESIGN.road = async T => { const g = await geo(), R = g.route, kx = Math.cos(31.24 * Math.PI / 180) * 111320, ky = 110540, mid = i => (Math.min(...R.map(p => p[i])) + Math.max(...R.map(p => p[i]))) / 2, c0 = [mid(0), mid(1)], P = PALS[T.look] || PALS.stardust, bt = backText(T, 1.6); let m = 55, sh = [0, 0];
    const f = p => [(p[0] - c0[0]) * kx / m - sh[0], (c0[1] - p[1]) * ky / m - sh[1]], len = p => p.reduce((s, q, i) => i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0, 0), W = {0: .3, 1: .32, 2: .26, 3: .2}, big = g.water[0], inBig = p => { let s = false; for (let i = 0, j = big.length - 1; i < big.length; j = i++) if ((big[i][1] > p[1]) !== (big[j][1] > p[1]) && p[0] < (big[j][0] - big[i][0]) * (p[1] - big[i][1]) / (big[j][1] - big[i][1]) + big[i][0]) s = !s; return s; };
    const rd = g.roads.filter(r => W[r.c] && (r.c < 3 || (r.n && len(r.p.map(f)) > 1.6)) && !/隧道/.test(r.n) && !(r.p.filter(inBig).length > r.p.length * .5 && r.n !== '外白渡桥'));
    /* 外形：把路线挨着的整块街区留下，沿街裁直；江那边离岸一样远裁成一道弧。先定形状，再居中、定大小 */
    const cut = () => { const n = 512, k = n / MM, N = n * n, rt = R.map(f), rr = mask(n, x => { x.lineWidth = .3; rd.forEach(r => { poly(x, r.p.map(f)); x.stroke(); }); }), wt = mask(n, x => g.water.forEach(w => { poly(x, w.map(f), 1); x.fill(); })), nd = sdf(mask(n, x => { x.lineWidth = .4; poly(x, rt); x.stroke(); }), n), lab = new Int32Array(N), q = new Int32Array(N), land = new Float32Array(N);
      for (let s = 0; s < N; s++) { if (lab[s] || rr[s] > .4 || wt[s] > .5) continue; let a = 0, b = 0, hit = 0, side = 0; q[b++] = s; lab[s] = 1; while (a < b) { const p = q[a++], x = p % n; if (nd[p] > -3.7 * k) hit++; if (x < 1 || x > n - 2 || p < n || p >= N - n) side = 1; for (const j of [x ? p - 1 : p, x < n - 1 ? p + 1 : p, p - n, p + n]) if (j >= 0 && j < N && !lab[j] && rr[j] <= .4 && wt[j] <= .5) { lab[j] = 1; q[b++] = j; } } if (hit > b * .4 && !side) for (let i = 0; i < b; i++) land[q[i]] = 1; }
      for (let i = 0; i < N; i++) if (nd[i] > -1.7 * k && wt[i] < .5) land[i] = 1;
      const grow = (a, r) => { const d = sdf(a, n), o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = d[i] > -r * k ? 1 : 0; return o; }; let L = grow(grow(land, 3.4), -3.4); const riv = sdf(L, n), bank = sdf(wt, n), s = new Float32Array(N); let y0 = n, y1 = 0; for (let i = 0; i < N; i++) if (L[i] && bank[i] > -.6 * k && bank[i] < 0) { const y = i / n | 0; y0 = Math.min(y0, y); y1 = Math.max(y1, y); } /* 江的上下两头平着切断 */ for (let i = 0; i < N; i++) { const y = i / n | 0; s[i] = L[i] || (wt[i] > .5 && riv[i] > -4.4 * k && y > y0 && y < y1) ? 1 : 0; } L = grow(grow(s, 1), -1); L = grow(grow(L, -1.2), 1.2);
      const o = loops(sdf(L, n), n, k).sort((a, b) => b.len - a.len)[0], M = o.length, wet = o.map(([x, y]) => { let v = 0; for (const [a, b] of [[0, 0], [.7, 0], [-.7, 0], [0, .7], [0, -.7]]) v += wt[Math.round((y + b) * k + n / 2) * n + Math.round((x + a) * k + n / 2)] || 0; return v > 2; });
      /* 抽直：岸上容半毫米，江上留弧 */
      const keep = new Uint8Array(M), dp = (a, b) => { const A = o[a % M], B = o[b % M], X = B[0] - A[0], Y = B[1] - A[1], l = Math.hypot(X, Y) || 1; let w = 0, at = 0; for (let i = a + 1; i < b; i++) { const c = o[i % M], d = Math.abs((c[0] - A[0]) * Y - (c[1] - A[1]) * X) / l * (wet[i % M] ? 2.6 : 1); if (d > w) { w = d; at = i; } } if (w > 1.05) { keep[at % M] = 1; dp(a, at); dp(at, b); } }; let far = 0, fd = 0; o.forEach((c, i) => { const d = Math.hypot(c[0] - o[0][0], c[1] - o[0][1]); if (d > fd) { fd = d; far = i; } }); keep[0] = keep[far] = 1; dp(0, far); dp(far, M);
      return o.map((c, i) => ({x: c[0], y: c[1], w: wet[i], k: keep[i]})).filter(c => c.k); };
    let V = cut(), bx = () => { const X = V.map(v => v.x), Y = V.map(v => v.y); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; }, b = bx(), z = Math.min(37 / (b[3] - b[1]), 33 / (b[2] - b[0])); V.forEach(v => { v.x = (v.x - (b[0] + b[2]) / 2) * z; v.y = (v.y - (b[1] + b[3]) / 2) * z; }); m /= z; sh = [(b[0] + b[2]) / 2 * z, (b[1] + b[3]) / 2 * z]; const size = [(b[2] - b[0]) * z, (b[3] - b[1]) * z];
    /* 拐角：街口切硬角，缓弯和江边放大弧 */
    const edge = x => { const N = V.length, at = (a, b, t) => [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t]; x.beginPath(); V.forEach((v, i) => { const a = V[(i + N - 1) % N], c = V[(i + 1) % N], la = Math.hypot(a.x - v.x, a.y - v.y), lc = Math.hypot(c.x - v.x, c.y - v.y), cs = ((a.x - v.x) * (c.x - v.x) + (a.y - v.y) * (c.y - v.y)) / la / lc, turn = Math.PI - Math.acos(cl(cs, -1, 1)), r = v.w || turn < .6 ? 1e3 : .7, t = Math.min(r * Math.tan(turn / 2), la * .5, lc * .5), p = at(v, a, t / la), q = at(v, c, t / lc); i ? x.lineTo(...p) : x.moveTo(...p); x.quadraticCurveTo(v.x, v.y, ...q); }); x.closePath(); };
    const rt = R.map(f), sp = g.stops.map(f), water = g.water.map(w => w.map(f)), green = g.green.map(w => w.map(f)), last = sp.length - 1;
    /* 站：中间的是圆窝；起点是方钻，终点大一圈、套两道环 */
    const st = (x, i, r) => { const [a, b] = sp[i]; x.beginPath(); if (i === 0) { const q = r * 1.3; x.moveTo(a, b - q); x.lineTo(a + q, b); x.lineTo(a, b + q); x.lineTo(a - q, b); x.closePath(); } else x.arc(a, b, i === last ? r * 1.32 : r, 0, 7); };
    return {edge(x) { edge(x); x.fill(); }, size, rim: .52, close: .05, tiny: .28, bevel: .11, sink: .12, lift: .12, metal: METAL[P.metal], pt: [6, -2], pin: {y: 6.2, w: 14}, ...bt,
      wire(x) { rd.forEach(r => { x.lineWidth = W[r.c]; poly(x, r.p.map(f)); x.stroke(); }); x.lineWidth = .26; water.forEach(w => { poly(x, w, 1); x.stroke(); }); },
      over(x) { x.lineWidth = 1.16; poly(x, rt); x.stroke(); sp.forEach((_, i) => { st(x, i, 1.5); x.fill(); }); },
      chan(x) { x.lineWidth = .74; poly(x, rt); x.stroke(); x.globalCompositeOperation = 'destination-out'; sp.forEach((_, i) => { st(x, i, 1.46); x.fill(); }); x.globalCompositeOperation = 'source-over'; sp.forEach((_, i) => { st(x, i, 1.2); x.fill(); }); x.globalCompositeOperation = 'destination-out'; x.lineWidth = .16; x.beginPath(); x.arc(sp[last][0], sp[last][1], 1.24, 0, 7); x.stroke(); x.globalCompositeOperation = 'source-over'; },
      cells(cs, {lab, n, k}) { const near = mask(n, x => { x.lineWidth = 2.1; poly(x, rt); x.stroke(); }), wt = mask(n, x => water.forEach(w => { poly(x, w, 1); x.fill(); })), gr = mask(n, x => green.forEach(w => { poly(x, w, 1); x.fill(); })), ro = mask(n, x => { x.lineWidth = .5; poly(x, rt); x.stroke(); }), wd = sdf(wt, n), t = cs.map(() => [0, 0, 0, 0]); for (let i = 0; i < lab.length; i++) { const l = lab[i]; if (!l) continue; const q = t[l]; q[0] += near[i]; q[1] += wt[i]; q[2] += gr[i]; q[3] += ro[i]; }
        const r = rng(T.seed), lo = hex(P.water[0]), hi = hex(P.shoal || P.water[0]); cs.forEach((c, i) => { if (!c) return; const q = t[i].map(v => v / c.a), pick = v => { c.rgb = hex(v[0]); c.kind = v[1]; }, s = sp.findIndex(p => Math.hypot(p[0] - c.x, p[1] - c.y) < .5 && c.mm < 9);
          if (s >= 0) { pick([P.stops[s % P.stops.length], 0]); const pic = T.pics && T.pics[s]; if (pic) { const w = Math.sqrt(pic.length / 3), rr = s === last ? 1.62 : s ? 1.22 : 1.6; c.at2 = (x, y) => { const u = cl((x - sp[s][0]) / rr * .5 + .5, 0, .999) * w | 0, v = cl((y - sp[s][1]) / rr * .5 + .5, 0, .999) * w | 0, o = (v * w + u) * 3; const e = (pic[o] * .3 + pic[o + 1] * .6 + pic[o + 2] * .1) / 210, S = c.rgb; return S.map(v => e < .5 ? v * (.2 + 1.5 * e) : v + (225 - v) * (e - .5) * .8 - v * .05); }; } }
          else if (q[3] > .35) pick(P.route); else if (q[1] > .5) { pick(P.water); c.at2 = (x, y) => { const d = wd[Math.round(cl(y * k + n / 2, 0, n - 1)) * n + Math.round(cl(x * k + n / 2, 0, n - 1))] / k, u = ss(0, 3.4, d); return lo.map((v, j) => hi[j] + (v - hi[j]) * u); }; } else if (q[2] > .45) pick(P.green); else if (q[0] > .12 && c.mm < 60) pick(P.lit[Math.floor(r() * P.lit.length)]); else pick(P.block[Math.floor(r() * P.block.length)]); }); }}; };
  /* 二、这座城：从江上看过去，楼高是真的（竖着夸张），前面是白塔和一条渡船 */
  DESIGN.sky = async T => { const g = await geo(), P = PALS[T.look] || PALS.stardust, bt = backText(T, .4), W = 15.6, top = -17.6, bot = 17.4, hz = 7.4, c0 = 31.2385, m = 27, ky = 110540, out = x => { x.beginPath(); x.moveTo(-W, bot - 3); x.lineTo(-W, top + W); x.arc(0, top + W, W, Math.PI, 0); x.lineTo(W, bot - 3); x.quadraticCurveTo(W, bot, W - 3, bot); x.lineTo(-W + 3, bot); x.quadraticCurveTo(-W, bot, -W, bot - 3); x.closePath(); };
    const B = g.b.map(b => { const y = b.p.map(p => (p[1] - c0) * ky / m), x = Math.max(...b.p.map(p => p[0])), n = b.p.length; return {a: Math.min(...y), b: Math.max(...y), z: b.z, x}; }).filter(b => b.b > -17 && b.a < 17 && b.b - b.a > .35 && b.x < 121.4925), rows = [[121.479, 121.4835, 6.2], [121.4835, 121.4858, 5.2], [121.4858, 121.4925, 4.2]].map(([u, v, e], j) => B.filter(b => b.x >= u && b.x < v).map(b => ({a: b.a, b: b.b, h: Math.min(6.4, (Math.max(b.z, 14) / m) * e * .3 + (2 - j) * .75)})).sort((p, q) => q.h - p.h).slice(0, 34 - j * 4)), box = (x, l, d = 0) => l.forEach(b => { x.beginPath(); x.rect(b.a + d, hz - b.h + d, b.b - b.a - 2 * d, b.h + .2 - d); x.fill(); });
    /* 白塔：须弥座、覆钵、相轮、伞盖、宝珠。半宽和高度一节一节给 */
    const tx = -3.4, tb = 8.3, half = [[0, 6.2], [.8, 6.2], [.8, 5.5], [1.6, 5.5], [1.6, 4.8], [2.3, 4.8], [2.3, 3.6], [2.9, 3.6], [2.9, 3.35]], dome = [[2.9, 3.35], [4.2, 4.15], [5.6, 4.5], [7, 4.35], [8.1, 3.6], [8.8, 2.4], [9.1, 1.7]], topp = [[9.1, 1.7], [9.9, 1.7], [9.9, 1.25], [17.2, .62], [17.2, 1.9], [17.6, 2.05], [17.9, 1.5], [18.3, .5], [18.8, .7], [19.3, .72], [19.8, .5], [20.9, .07]];
    const curve = (x, P, sgn, k, rev) => { const q = rev ? [...P].reverse() : P; for (let i = 0; i < q.length - 1; i++) { const a = q[i], b = q[i + 1], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; x.quadraticCurveTo(tx + sgn * (a[1] + k), tb - a[0], tx + sgn * (m[1] + k), tb - m[0]); } const e = q[q.length - 1]; x.lineTo(tx + sgn * (e[1] + k), tb - e[0]); }, line = (x, P, sgn, k, rev) => (rev ? [...P].reverse() : P).forEach(([y, w]) => x.lineTo(tx + sgn * (w + k), tb - y));
    const tower = (x, k = 0) => { x.beginPath(); x.moveTo(tx - 6.2, tb); line(x, half, -1, k); curve(x, dome, -1, k); line(x, topp, -1, k); line(x, topp, 1, k, 1); curve(x, dome, 1, k, 1); line(x, half, 1, k, 1); x.closePath(); }, white = x => { x.beginPath(); x.moveTo(tx - dome[0][1] + .4, tb - 3.2); curve(x, dome.slice(0, 6), -1, -.4); x.lineTo(tx + 2, tb - 8.8); curve(x, dome.slice(0, 6), 1, -.4, 1); x.lineTo(tx + dome[0][1] - .4, tb - 3.2); x.closePath(); }, door = x => { x.beginPath(); x.moveTo(tx - 1.05, tb - 3.9); x.lineTo(tx - 1.05, tb - 5.4); x.quadraticCurveTo(tx - 1.05, tb - 6.5, tx, tb - 7.1); x.quadraticCurveTo(tx + 1.05, tb - 6.5, tx + 1.05, tb - 5.4); x.lineTo(tx + 1.05, tb - 3.9); x.closePath(); };
    const hull = (x, k = 0) => { x.beginPath(); x.moveTo(3 - k, 11.2 - k); x.quadraticCurveTo(7.5, 12.6 - k, 13.4 + k, 10.6 - k); x.quadraticCurveTo(12.2 + k, 13.6 + k, 9.6, 13.7 + k); x.lineTo(5.6, 13.7 + k); x.quadraticCurveTo(3.8 - k, 13.5 + k, 3 - k, 11.2 - k); x.closePath(); }, boat = (x, k = 0) => { hull(x, k); x.moveTo(4.9 - k, 12); x.lineTo(4.9 - k, 9.6); x.quadraticCurveTo(7.6, 7.7 - k, 10.3 + k, 9.6); x.lineTo(10.3 + k, 11.7); x.closePath(); }, ripple = (x, w) => { x.lineWidth = w; [[9.7, -7.6, 7.4], [11.1, -9.4, 9.6], [12.6, -7.2, 7], [14, -5.6, 4.6], [15.1, -4.4, 2.6], [15.2, 4.6, 7.2]].forEach(([y, a, l]) => { x.beginPath(); for (let i = 0; i <= 30; i++) { const u = i / 30; x[i ? 'lineTo' : 'moveTo'](a + l * u, y + Math.sin(u * 9 + y) * .16); } x.stroke(); }); };
    return {edge(x) { out(x); x.fill(); }, rim: .58, tiny: .1, bevel: .14, sink: .16, lift: .2, metal: METAL[P.sky2 || P.metal], pt: [7.4, 4.6], pin: {y: 6.6, w: 15}, ...bt,
      wire(x) { rows.forEach(l => box(x, l)); x.fillRect(-W, hz - .15, 2 * W, .5); ripple(x, .26); boat(x, .28); x.fill(); x.lineWidth = .3; x.beginPath(); x.arc(7.4, -4.6, 3.3, 0, 7); x.stroke(); },
      over(x) { tower(x); x.fill(); }, chan(x) { white(x); x.fill(); x.globalCompositeOperation = 'destination-out'; x.lineWidth = .5; door(x); x.stroke(); x.globalCompositeOperation = 'source-over'; door(x); x.fill(); x.save(); x.beginPath(); x.rect(-20, 12.15, 40, 1.05); x.clip(); hull(x, -.42); x.fill(); x.restore(); x.beginPath(); x.rect(5.6, 9.75, 1.1, 1); x.rect(7.05, 9.5, 1.1, 1.25); x.rect(8.5, 9.75, 1.1, 1); x.fill(); },
      relief(z, n, k) { const st = [.02, .1, .2]; rows.forEach((l, j) => { const tw = mask(n, x => { tower(x, .1); x.fill(); boat(x, .28); x.fill(); }), d = sdf(mask(n, x => box(x, l, .02)), n), w = sdf(mask(n, x => { x.lineWidth = .1; l.forEach((b, i) => { const s = b.b - b.a, v = (i * 7 + j) % 3; if (v < 2) for (let y = hz - b.h + .55; y < hz - .3; y += .5) { x.beginPath(); x.moveTo(b.a + .22, y); x.lineTo(b.b - .22, y); x.stroke(); } if (v > 0) for (let q = b.a + .35; q < b.b - .2; q += .46) { x.beginPath(); x.moveTo(q, hz - b.h + .4); x.lineTo(q, hz - .2); x.stroke(); } }); }), n); for (let i = 0; i < d.length; i++) if (d[i] > 0 && tw[i] < .5) { const u = cl(d[i] / k / .13, 0, 1); z[i] = Math.max(z[i], .06) * 0 + .05 + st[j] + .14 * Math.sqrt(1 - (1 - u) * (1 - u)) - .07 * ss(-.05, .06, w[i] / k); } });
        const t = sdf(mask(n, x => { tower(x); x.fill(); }), n), r = mask(n, x => { x.lineWidth = .1; for (let i = 0; i < 10; i++) { const y = tb - 10.5 - i * .68; x.beginPath(); x.moveTo(tx - 1.3, y); x.lineTo(tx + 1.3, y); x.stroke(); } [.4, 1.2, 1.95].forEach(y => { x.beginPath(); x.moveTo(tx - 6, tb - y); x.lineTo(tx + 6, tb - y); x.stroke(); }); }), wh = mask(n, x => { white(x); x.fill(); x.globalCompositeOperation = 'destination-out'; x.lineWidth = .5; door(x); x.stroke(); x.globalCompositeOperation = 'source-over'; door(x); x.fill(); }), dw = sdf(wh, n); for (let i = 0; i < t.length; i++) if (t[i] > 0 && wh[i] < .5) { const u = cl(t[i] / k / .16, 0, 1); z[i] = .34 + .2 * Math.sqrt(1 - (1 - u) * (1 - u)) - .1 * r[i]; } else if (t[i] > -.06 * k && wh[i] < .5) z[i] = Math.max(z[i], .1); for (let i = 0; i < t.length; i++) if (wh[i] > .5) z[i] = .26 - .16 * (1 - Math.exp(-dw[i] / k / .16)); },
      cells(cs, {lab, n, k}) { const w = mask(n, x => { white(x); x.fill(); }), id = (x, y) => lab[Math.round(y * k + n / 2) * n + Math.round(x * k + n / 2)], moon = id(7.4, -4.6), dr = id(tx, tb - 5), S = P.sky.map(hex), mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u); cs.forEach((c, i) => { if (!c) return; const cy = c.y; if (i === dr) { c.rgb = hex(P.route[0]); c.kind = 0; } else if (w[c.at] > .5) { c.rgb = hex(P.white); c.kind = 0; } else if (i === moon) { c.rgb = hex(P.moon); c.kind = 0; } else if (cy < hz && c.mm > .3) { c.rgb = S[0]; c.kind = 2; c.at2 = (x, y) => { const u = cl((y - top) / (hz - top), 0, 1) * (S.length - 1), j = Math.min(S.length - 2, Math.floor(u)); return mix(S[j], S[j + 1], u - j); }; } else if (c.mm < 2.4 && cy > 9.4 && cy < 11 && c.x > 5 && c.x < 10) { c.rgb = hex(P.lamp); c.kind = 0; } else if (cy > 12 && cy < 13.4 && c.mm < 9 && c.x > 4 && c.x < 12) { c.rgb = hex(P.route[0]); c.kind = 0; } else if (cy < hz) { c.rgb = hex(P.sky[3]); c.kind = 0; } else { c.rgb = hex(P.water[0]); c.kind = 1; } }); }}; };

  /* 三、那盘没有签的带子：车圈拉丝的铝盘，窗里看得见一圈圈带子，带头甩出来 */
  DESIGN.reel = async T => { const P = PALS[T.look] || PALS.stardust, bt = backText(T, 1.2), RR = 15.2, tail = (x, w) => { x.lineWidth = w; x.beginPath(); x.moveTo(13.7, -1.5); x.lineTo(13.7, 0); x.bezierCurveTo(13.7, 5.6, 11.9, 11.6, 14.6, 17.9); x.stroke(); }, win = (x, a, r0, r1, sp, rd) => { const p = (r, t) => [r * Math.cos(t), r * Math.sin(t)], A = a - sp, B = a + sp, e0 = rd / r0, e1 = rd / r1; x.beginPath(); x.moveTo(...p(r1, A + e1)); x.arc(0, 0, r1, A + e1, B - e1); x.quadraticCurveTo(...p(r1, B), ...p(r1 - rd, B)); x.lineTo(...p(r0 + rd, B)); x.quadraticCurveTo(...p(r0, B), ...p(r0, B - e0)); x.arc(0, 0, r0, B - e0, A + e0, true); x.quadraticCurveTo(...p(r0, A), ...p(r0 + rd, A)); x.lineTo(...p(r1 - rd, A)); x.quadraticCurveTo(...p(r1, A), ...p(r1, A + e1)); x.closePath(); }, AN = [-Math.PI / 2, Math.PI / 6, Math.PI * 5 / 6];
    return {edge(x) { x.beginPath(); x.arc(0, 0, RR, 0, 7); x.fill(); x.lineCap = 'butt'; tail(x, 3); x.lineCap = 'round'; x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(0, 0, 1.75, 0, 7); x.fill(); x.lineCap = 'butt'; AN.forEach(a => { x.lineWidth = .9; x.beginPath(); x.moveTo(0, 0); x.lineTo(2.5 * Math.cos(a), 2.5 * Math.sin(a)); x.stroke(); }); x.globalCompositeOperation = 'source-over'; },
      rim: .5, th: 1.7, tiny: .1, bevel: .16, sink: .2, lift: .16, brush: .2, metal: METAL[P.reel2 || P.metal], pt: [0, 0], pin: {y: 7, w: 14}, ...bt,
      wire(x) { x.beginPath(); x.arc(0, 0, RR, 0, 7); x.fill(); }, over(x) { x.lineWidth = .5; x.beginPath(); x.arc(0, 0, 5.9, 0, 7); x.stroke(); x.beginPath(); x.arc(0, 0, 3.7, 0, 7); x.stroke(); AN.forEach(a => { win(x, a, 6.5, 13.7, .74, 1.2); x.lineWidth = .55; x.stroke(); }); },
      chan(x) { tail(x, 1.5); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(0, 0, RR - .25, 0, 7); x.fill(); x.globalCompositeOperation = 'source-over'; AN.forEach(a => { win(x, a, 6.75, 13.45, .71, 1.05); x.fill(); }); x.lineWidth = 1.7; x.beginPath(); x.arc(0, 0, 4.8, 0, 7); x.stroke(); },
      relief(z, n, k) { const s = mask(n, x => AN.forEach(a => { for (const [r, q] of [[9.4, .55], [12, .4]]) { x.beginPath(); x.arc(r * Math.cos(a + Math.PI), r * Math.sin(a + Math.PI), q, 0, 7); x.fill(); } })), d = sdf(s, n); for (let i = 0; i < z.length; i++) if (d[i] > -.2 * k) z[i] -= .22 * ss(-.12, .1, d[i] / k); },
      cells(cs) { cs.forEach(c => { if (!c) return; const r = Math.hypot(c.x, c.y); if (c.mm > 20 && r > 6 || r > 13) { c.rgb = hex(P.tape); c.kind = 5; } else { c.rgb = hex(P.route[0]); c.kind = 0; } }); }}; };
  /* 四个世界四种工艺：旧铜配哑光的矿物色；鎏金配亮釉；冲压的钢板刷漆；黑镍里灌会发光的树脂 */
  const PALS = {
    paper: {metal: 'old', coat: .2, water: ['#3f6f6c', 1], shoal: '#86aa98', block: [['#3a2f27', 0], ['#463a2f', 0], ['#2f2721', 0]], lit: [['#a89770', 0], ['#9a8a64', 0], ['#b3a47e', 0]], green: ['#7d8a56', 0], route: ['#b3341f', 0], stops: ['#c08a3e', '#5d7f78', '#7a4636', '#6f7a4a', '#a98f63', '#4d5a5e', '#8f8a7a', '#cdb27a'], sky: ['#3d5a5e', '#7f9a8e', '#cdbf94', '#d9a15c'], moon: '#c2b083', white: '#a99d80', lamp: '#d99a3a', tape: '#4a2a1c'},
    survival: {metal: 'steel', coat: .42, brush: .1, water: ['#3b4a4c', 0], block: [['#4d5340', 0], ['#454a3a', 0], ['#565c48', 0]], lit: [['#83826b', 0], ['#77765f', 0], ['#8d8b74', 0]], green: ['#5f6b3e', 0], route: ['#e2701c', 0], stops: ['#b9a27a', '#5c6a66', '#8a5a3a', '#6f7550', '#93886a', '#4a5052', '#8c8f86', '#c2b48a'], sky: ['#2e3634', '#4b5148', '#7d7455', '#b9803a'], moon: '#a59c7c', white: '#97947f', lamp: '#f0a02a', tape: '#2a2623'},
    cyber: {metal: 'black', coat: .09, glow: .34, water: ['#0c2f57', 1], shoal: '#1b6f8f', block: [['#0b0d18', 0], ['#0e1120', 0], ['#090a13', 0]], lit: [['#1d2350', 0], ['#232a5e', 0], ['#1a1f47', 0]], green: ['#0f5a50', 3], route: ['#ff2f6e', 0], stops: ['#3df0ff', '#7a5cff', '#1fd6a0', '#ffb03a', '#4a7dff', '#c04aff', '#8fb4c9', '#e8ff6a'], sky: ['#0a0d2a', '#24135c', '#7a1b7e', '#ff3f7a'], moon: '#a8f4ff', white: '#dff8ff', lamp: '#3df0ff', tape: '#251048'},
    stardust: {metal: 'gold', sky2: 'bronze', reel2: 'silver', coat: .1, water: ['#1d4c78', 1], shoal: '#4a93a0', block: [['#0d1430', 0], ['#131d47', 0], ['#1a2857', 0], ['#22356b', 0], ['#0f2138', 0], ['#17304c', 0]], lit: [['#857c64', 0], ['#7a7159', 0], ['#8e856b', 0], ['#6f6752', 0]], green: ['#2b6a62', 3], route: ['#f02a14', 0], stops: ['#d9a441', '#3f7f8c', '#8a4a5e', '#5f7d4a', '#b98a5a', '#4b5c93', '#9aa7ad', '#e0c27a'], sky: ['#101d4e', '#2a2f6a', '#6a3c62', '#b3643f'], moon: '#c9b98e', white: '#a59c86', lamp: '#d99a34', tape: '#6b2a18'}};

  const size = {road: [26, 38], sky: [32, 36], reel: [32, 36]};
  return {MM, G, size, METAL, DESIGN, PALS, dust, pics, build, work, ready, draw, gl, bake, sdf, mask,
    list: () => [['road', '走过的街'], ['sky', '白塔渡口'], ['reel', '没有签的带子']].map(([id, name]) => ({id, name, w: size[id][0], h: size[id][1]})),
    prep: async T => { for (const b of BADGE.list(T)) await ready(T, b.id); },
    async face(T, id, px, o = {}) { await ready(T, id, o.n || 1024); const c = h('canvas', {width: px, height: px}); this.spin(T, id, c, o); return c; },
    /* 离开这几屏时调：贴图、网格都还给显卡；下次用会重新备 */
    free() { const g = G.g; done.forEach(o => { [o.A, o.B, o.A2, o.B2, o.sd].forEach(x => g.deleteTexture(x)); g.deleteBuffer(o.vb); g.deleteBuffer(o.ib); }); done.clear(); bakes.clear(); },
    /* 每帧用：同步重画进你的画布。没备好返回 false，画布不动 */
    spin(T, id, c, o = {}) { const b = done.get(kk(T, id, o.n || 1024)); if (!b) return false; const p = c.width; draw(b, p, p, {x: p / 2, y: p / 2, s: p / MM, rx: o.rx || 0, ry: o.ry || 0, rz: o.rz || 0}); const x = c.getContext('2d'); x.globalCompositeOperation = 'copy'; x.drawImage(G.c, 0, 0); x.globalCompositeOperation = 'source-over'; return true; },
    /* 贴在纸上的小尺寸：裁到徽章的边，带贴着纸的影子。w 是徽章在屏幕上的宽 */
    async stick(T, id, w, D = Math.min(devicePixelRatio || 1, 3), o = {}) { const n = done.has(kk(T, id, 1024)) ? 1024 : 512, b = await ready(T, id, n), [mw, mh] = size[id], s = w / mw, f = await this.face(T, id, Math.round(MM * s * D), {rx: .1, ry: -.2, ...o, n}), W = Math.ceil((mw + 1) * s * D), H = Math.ceil((mh + 1) * s * D), c = h('canvas', {width: W, height: H}); c.getContext('2d').drawImage(f, (W - f.width) / 2, (H - f.height) / 2); const q = KEEPS.cast(c, D, 2.4); q.w = W / D; q.h = H / D; return q; },
    sheet, flat, make: (T, id) => ({ready: n => ready(T, id, n), id})};
}, BADGE = badgeKit();
/* 盘点和护照物件页里的道具：KEEPS.face(物件 {id, n}, T, 像素) → 画布（正方形，透明底，不带影子）。
   不画小模型，画它留下的痕迹：纸本是薄纸铅笔拓印，星尘是蓝晒，末世是冲印的老照片，城市是热敏纸小票。任何道具的图都能转 */
const KEEPS = (() => { const got = new Map(), cl = (v, a, b) => v < a ? a : v > b ? b : v, ss = (a, b, v) => { v = cl((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const pic = id => new Promise(ok => { const u = item3dPicture(id) || (ITEMS[id] || {}).img; if (!u) return ok(null); const m = new Image(); m.onload = () => ok(m); m.onerror = () => ok(null); m.src = u; });
  const noise = (r, m) => { const g = Float32Array.from({length: m * m}, r); return (x, y) => { const X = Math.floor(x), Y = Math.floor(y), f = ss(0, 1, x - X), e = ss(0, 1, y - Y), q = (i, j) => g[((j % m + m) % m) * m + (i % m + m) % m]; return (q(X, Y) * (1 - f) + q(X + 1, Y) * f) * (1 - e) + (q(X, Y + 1) * (1 - f) + q(X + 1, Y + 1) * f) * e; }; };
  /* 纸的外形：四边各走一条略弯的线，撕过的边再加毛 */
  const sheet = (n, r, w, hh, rag) => { const c = h('canvas', {width: n, height: n}), x = c.getContext('2d'), P = [], nz = noise(r, 64), side = (ax, ay, bx, by, k) => { const m = Math.round(n / 3), dx = by - ay, dy = -(bx - ax), l = Math.hypot(dx, dy); for (let i = 0; i < m; i++) { const u = i / m, d = ((nz(u * 5, k * 7) - .5) * .02 + (nz(u * 46, k * 7 + 3) - .5) * .016 * rag + (nz(u * 150, k * 7 + 5) - .5) * .008 * rag) * n; P.push([ax + (bx - ax) * u + dx / l * d, ay + (by - ay) * u + dy / l * d]); } }, a = (n - w) / 2, b = (n - hh) / 2; side(a, b, a + w, b, 1); side(a + w, b, a + w, b + hh, 2); side(a + w, b + hh, a, b + hh, 3); side(a, b + hh, a, b, 4); x.beginPath(); P.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.closePath(); x.fillStyle = '#fff'; x.fill(); return x.getImageData(0, 0, n, n); };
  async function face(it, T, n) { const key = [it.id, T.look, n].join('|'); if (got.has(key)) return got.get(key); const p = (async () => { const im = await pic(it.id), r = rng(FIN.hash(it.id + T.seed)), lk = T.look, c = h('canvas', {width: n, height: n}), x = c.getContext('2d'), R = {paper: [.9, .86, 1], stardust: [.8, .92, .25], survival: [.78, .92, .06], cyber: [.7, .95, 0]}[lk] || [.9, .86, 1], out = sheet(n, r, n * R[0], n * R[1], R[2]), D = out.data;
      /* 道具的图放正中，取明暗和轮廓 */
      const q = h('canvas', {width: n, height: n}), y = q.getContext('2d', {willReadFrequently: true}), z = n * (lk === 'cyber' ? .64 : lk === 'survival' ? .7 : .76); if (im) y.drawImage(im, (n - z) / 2, (n - z) / 2, z, z); else { y.font = `900 ${z * .7}px "Songti SC",serif`; y.textAlign = 'center'; y.textBaseline = 'middle'; y.fillStyle = '#ddd'; y.fillText((ITEMS[it.id] || {g: '物'}).g, n / 2, n / 2); } const S = y.getImageData(0, 0, n, n).data, N = n * n, L = new Float32Array(N), A = new Float32Array(N); let lo = 1, hi = 0; for (let i = 0; i < N; i++) { A[i] = S[i * 4 + 3] / 255; L[i] = (S[i * 4] * .3 + S[i * 4 + 1] * .59 + S[i * 4 + 2] * .11) / 255; if (A[i] > .9) { lo = Math.min(lo, L[i]); hi = Math.max(hi, L[i]); } } for (let i = 0; i < N; i++) L[i] = A[i] > .01 ? cl((L[i] - lo) / (hi - lo + .01), 0, 1) : 0;
      const e1 = Math.max(1, Math.round(n / 220)), ed = i => { const gx = L[i + e1] * A[i + e1] - L[i - e1] * A[i - e1], gy = L[i + e1 * n] * A[i + e1 * n] - L[i - e1 * n] * A[i - e1 * n], ax = A[i + e1] - A[i - e1], ay = A[i + e1 * n] - A[i - e1 * n]; return cl(Math.hypot(gx, gy) * 1.5 + Math.hypot(ax, ay) * .9, 0, 1); }, f1 = noise(r, 64), f2 = noise(r, 128), k = 512 / n, bord = lk === 'survival' ? .075 : 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i, a = D[o * 4 + 3]; if (!a) continue; const u = i * k, v = j * k, fib = f2(u * .9, v * .13) * .5 + f2(u * .16, v * .8 + 40) * .5, gr = f2(u * .52, v * .52), big = f1(u / 90, v / 90), inn = i > 9 && j > 9 && i < n - 9 && j < n - 9; let C;
        if (lk === 'stardust') { const b = Math.hypot((i / n - .5) / .37, (j / n - .5) / .43), brush = ss(1.02, .93, b + (f1(u / 16, v / 90) - .5) * .12 + (f2(u * .34, v * .02) - .5) * .07), lit = inn ? cl(A[o] * (.42 + L[o] * .6) + ed(o) * .25, 0, 1) : 0, ink = brush * (1 - lit * .93) * (.86 + big * .2 + (gr - .5) * .14), w = [233, 229, 214], bl = [15, 52, 104]; C = w.map((q, m) => (q + (bl[m] - q) * cl(ink, 0, 1)) * (.95 + fib * .1)); }
        else if (lk === 'survival') { const m = Math.min(i / n - .11, .89 - i / n, j / n - .04, .96 - j / n), inp = ss(bord - .003, bord + .003, m), sh = inn ? A[Math.max(0, o - Math.round(n * .018) * (n + 1))] : 0, t = A[o] > .02 ? .16 + L[o] * .74 : .5 - sh * .26 + (big - .5) * .1, vg = 1 - .4 * Math.pow(Math.hypot(i / n - .5, j / n - .5) * 1.5, 2.4), g = cl(t * vg + (gr - .5) * .13, 0, 1), ph = [38 + 190 * g, 33 + 176 * g, 27 + 146 * g], wh = [226, 217, 194].map(q => q * (.95 + fib * .07 - ss(.55, .95, f1(u / 60, v / 60 + 9)) * .09)); C = ph.map((q, l) => wh[l] + (q - wh[l]) * inp); const cr = Math.abs((i - n * .5) * .42 + (j - n * .62) + (f1(u / 14, 3) - .5) * 24 / k); if (cr < 1.3 / k) C = C.map(q => Math.min(238, q + 60)); }
        else if (lk === 'cyber') { const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], s = Math.max(1, Math.round(n / 170)), bi = B[(Math.floor(j / s) % 4) * 4 + Math.floor(i / s) % 4] / 16 + .03, ii = Math.min(N - 1, (Math.floor(j / s) * s) * n + Math.floor(i / s) * s), t = A[ii] > .4 ? 1 - (.1 + L[ii] * .92) : 0, on = t > bi || (inn && ed(ii) > .5), fd = .84 + .16 * f1(3, v / 9) - .22 * ss(.62, .9, f1(9, i / n * 14)); C = [236, 238, 234].map((q, l) => (q + ([38, 40, 52][l] - q) * (on ? fd : 0)) * (.98 + fib * .03)); const zz = Math.abs(((i / n * 34) % 1) - .5) * .016 * n; if (j < n * .025 + zz || j > n * .975 - zz) { D[o * 4 + 3] = 0; continue; } }
        else { const st = f2((u + v * 1.35) * .012, (u * .8 - v * .6) * .34) * .6 + f2((u + v * 1.35) * .03 + 7, (u * .8 - v * .6) * .9) * .4, press = f1((u * .8 - v * .6) / 46, (u + v) / 300), E = inn ? ed(o) : 0, R9 = Math.round(n * .016), mx = i > R9 && j > R9 && i < n - R9 && j < n - R9 ? Math.max(A[o - R9], A[o + R9], A[o - R9 * n], A[o + R9 * n], A[o - R9 * n - R9], A[o + R9 * n + R9]) : 0, halo = A[o] < .3 ? mx : 0, tone = (A[o] > .3 ? .34 + .4 * (1 - L[o]) : .4 * (1 - halo * .88)) * (.5 + press * .85) + E * .62, g = ss(-.16, .16, tone - (gr * .55 + st * .55) * .92 - .02), edge = ss(0, .1, Math.min(i / n - .05, .95 - i / n, (j / n - .07) * 1.1, (.93 - j / n) * 1.1) + (st - .5) * .13 + (press - .5) * .05), w = [234, 226, 204].map(q => q * (.93 + fib * .1 - ss(.6, 1, big) * .05)); C = w.map((q, l) => q + ([58, 57, 62][l] - q) * cl(g * edge * (.5 + tone * .5) + tone * edge * .12, 0, .88)); }
        D[o * 4] = C[0]; D[o * 4 + 1] = C[1]; D[o * 4 + 2] = C[2]; }
      x.putImageData(out, 0, 0); return c; })(); got.set(key, p); return p; }
  /* 空纸条：线索写在上面 */
  const slip = (T, w, hh, D, seed) => { const n = Math.round(Math.max(w, hh) * D), r = rng(seed), o = sheet(n, r, w * D - 4, hh * D - 4, T.look === 'cyber' ? .15 : 1), d = o.data, f = noise(r, 128), g = noise(r, 64), k = 2.4 / D, base = {paper: [240, 231, 207], stardust: [226, 228, 236], survival: [204, 207, 193], cyber: [236, 238, 235]}[T.look] || [240, 231, 207]; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = (j * n + i) * 4; if (!d[q + 3]) continue; const u = i * k, v = j * k, m = .94 + f(u * .9, v * .12) * .05 + f(u * .15, v * .8 + 9) * .05 - ss(.6, 1, g(u / 80, v / 80)) * .06; d[q] = base[0] * m; d[q + 1] = base[1] * m; d[q + 2] = base[2] * m * (.98 + g(u / 50, v / 50) * .03); } const c = h('canvas', {width: Math.round(w * D), height: Math.round(hh * D)}); c.getContext('2d').putImageData(o, -(n - c.width) / 2, -(n - c.height) / 2); return c; };
  /* 一站的小票：小的时候只有图和齿孔；full 才写站名和编号。a×b 是比例，返回画布 */
  const im1 = u => new Promise(ok => { const m = new Image(); m.onload = () => ok(m); m.onerror = () => ok(null); m.src = u; });
  async function stub(T, i, w, D, full) { const st = S.stops[i % S.stops.length], u = STPIC.of(st) || STPIC.word(st, T.look, 60, 64), m = await im1(u), lk = T.look, hh = w * 1.2, c = h('canvas', {width: Math.round(w * D), height: Math.round(hh * D)}), x = c.getContext('2d'), r = rng(T.seed + i * 31), W = c.width, H = c.height; x.fillStyle = {paper: '#f3ead4', stardust: '#e8e8ee', survival: '#c9ccbd', cyber: '#eceeed'}[lk] || '#f3ead4'; x.beginPath();
    if (lk === 'cyber') x.roundRect(0, 0, W, H, W * .05); else if (lk === 'survival') { const q = W * .12; x.moveTo(q, 0); x.lineTo(W - q, 0); x.lineTo(W, q); x.lineTo(W, H - q); x.lineTo(W - q, H); x.lineTo(q, H); x.lineTo(0, H - q); x.lineTo(0, q); } else x.rect(0, 0, W, H); x.fill(); x.globalCompositeOperation = 'destination-out';
    if (lk === 'cyber') { [[0, H * .74], [W, H * .74]].forEach(([a, b]) => { x.beginPath(); x.arc(a, b, W * .055, 0, 7); x.fill(); }); } else if (lk !== 'survival') { const nx = 11, ny = Math.round(nx * H / W), R = W / nx * .29; for (let a = 0; a <= nx; a++) for (const b of [0, H]) { x.beginPath(); x.arc(a * W / nx, b, R, 0, 7); x.fill(); } for (let a = 0; a <= ny; a++) for (const b of [0, W]) { x.beginPath(); x.arc(b, a * H / ny, R, 0, 7); x.fill(); } } else { x.beginPath(); x.arc(W / 2, H * .055, W * .035, 0, 7); x.fill(); }
    x.globalCompositeOperation = 'source-atop'; const e = W * .1, ph_ = H - e * 2 - (full ? H * .13 : 0); if (m) { const k = Math.max((W - 2 * e) / m.naturalWidth, ph_ / m.naturalHeight), a = (W - 2 * e) / k, b = ph_ / k; x.drawImage(m, (m.naturalWidth - a) / 2, (m.naturalHeight - b) / 2, a, b, e, e, W - 2 * e, ph_); x.fillStyle = {paper: 'rgba(196,150,84,.2)', stardust: 'rgba(40,52,120,.26)', survival: 'rgba(96,104,84,.3)', cyber: 'rgba(20,60,70,.16)'}[lk]; x.fillRect(e, e, W - 2 * e, ph_); }
    const d = x.getImageData(0, 0, W, H), f = noise(r, 128); for (let q = 0; q < W * H; q++) { const v = (f(q % W * .8, (q / W | 0) * .11) + f(q % W * .13, (q / W | 0) * .8) - 1) * 15 + (r() - .5) * 7; d.data[q * 4] += v; d.data[q * 4 + 1] += v; d.data[q * 4 + 2] += v; } x.putImageData(d, 0, 0); if (full) { x.fillStyle = {paper: '#4a2a20', stardust: '#1c2350', survival: '#2a2f26', cyber: '#14181c'}[lk]; x.textBaseline = 'middle'; const y = H - e - H * .058, z = H * .062; x.font = `700 ${z}px ${lk === 'cyber' || lk === 'survival' ? '"PingFang SC",sans-serif' : '"Songti SC","STSong",serif'}`; const no = String(i + 1); x.textAlign = 'right'; x.fillText(no, W - e, y); const nw = x.measureText(no).width; x.textAlign = 'left'; const mw = W - 2 * e - nw - z * .6, tw = x.measureText(st.n.name).width; if (tw > mw) x.font = x.font.replace(/[\d.]+px/, z * mw / tw + 'px'); x.fillText(st.n.name, e, y); } return c; }
  /* 掷出的点数：盖上去的一枚小印，用主题自己的墨 */
  const INK = {paper: '#6e2a20', stardust: '#27306e', survival: '#3a4034', cyber: '#14363c'};
  function dieInk(T, d, px, seed) { const c = h('canvas', {width: px, height: px}), x = c.getContext('2d'), r = rng(seed), R = px * .43, P = Array.from({length: 6}, (_, i) => [px / 2 + R * Math.cos(i * Math.PI / 3 - Math.PI / 2), px / 2 + R * Math.sin(i * Math.PI / 3 - Math.PI / 2)]), t = .6, Q = [0, 2, 4].map(i => [px / 2 + (P[i][0] - px / 2) * t, px / 2 + (P[i][1] - px / 2) * t]); x.strokeStyle = x.fillStyle = INK[T.look] || INK.paper; x.lineJoin = 'round'; const ln = (l, w, z) => { x.lineWidth = px * w; x.beginPath(); l.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); if (z) x.closePath(); x.stroke(); }; ln(P, .036, 1); ln(Q, .022, 1); Q.forEach((q, i) => { [2 * i, (2 * i + 1) % 6, (2 * i + 5) % 6].forEach(j => ln([q, P[j]], .016)); }); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(px / 2, px * .53, px * .22, 0, 7); x.fill(); x.globalCompositeOperation = 'source-over'; x.font = `800 ${px * .36}px "DIN Condensed","DIN Alternate",var(--ui),sans-serif`.replace('var(--ui),', ''); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(d.v), px / 2, px * .545); const q = x.getImageData(0, 0, px, px), a = noise(r, 64), b = noise(r, 128), k = 160 / px; for (let i = 0; i < px * px; i++) { const u = i % px * k, v = (i / px | 0) * k; q.data[i * 4 + 3] *= (.68 + a(u / 26, v / 26) * .4) * (1 - ss(.72, .84, b(u * .55, v * .55))); } x.putImageData(q, 0, 0); return c; }
  /* 影子烘进画布：DESK 的那盏灯，z 是离纸几像素 */
  const cast = (c, D, z) => { const q = DESK.shadow(z), m = Math.ceil((Math.max(q.x, q.y) + q.b * 2.4) * D), o = h('canvas', {width: c.width + 2 * m, height: c.height + 2 * m}), x = o.getContext('2d'); x.shadowColor = `rgba(24,14,10,${q.o})`; x.shadowBlur = q.b * 1.6 * D; x.shadowOffsetX = q.x * D; x.shadowOffsetY = q.y * D; x.drawImage(c, m, m); o.pad = m / D; return o; };
  /* 断行：每行差不多长，先在标点后断，不留一两个字单独一行 */
  const lines = (t, m) => { const a = [...String(t).trim()]; let n = Math.max(1, Math.ceil(a.length / m)); const out = []; let i = 0; while (n > 1 && a.length - i > 0) { const w = (a.length - i) / n; let b = Math.round(w), best = 99; for (let j = Math.max(3, Math.ceil(w - 4)); j <= Math.min(m, Math.ceil(w + 4)); j++) { if (a.length - i - j < 3 && a.length - i - j > 0) continue; if (/[，。、！？…；：」）》]/.test(a[i + j] || '')) continue; if (Math.ceil((a.length - i - j) / m) > n - 1) continue; const s = Math.abs(j - w) - (/[，。！？；…]/.test(a[i + j - 1]) ? 4 : /[、：」]/.test(a[i + j - 1]) ? 2 : 0); if (s < best) { best = s; b = j; } } out.push(a.slice(i, i + b).join('')); i += b; n--; } if (i < a.length) out.push(a.slice(i).join('')); return out; };
  return {face, slip, stub, dieInk, cast, lines}; })();
/* 拿起来看。先翘一边，纸上留下浅印，飞近，手里转着看；往下一甩、点空白、按返回，落回原处 */
const LIFT = (() => { let cur = null; const {mix, E} = FIN, cl = clamp, TAU = Math.PI * 2, sp = (v, to, st, k, z) => { const a = (to - v[0]) * k - v[1] * z; v[1] += a * st; v[0] += v[1] * st; };
  function soft(u, bg, W, H) { const q = h('canvas', {width: 26, height: Math.round(26 * H / W)}), x = q.getContext('2d'), m = h('canvas', {width: 104, height: q.height * 4}); x.imageSmoothingQuality = 'high'; m.getContext('2d').drawImage(u, 0, 0, m.width, m.height); x.drawImage(m, 0, 0, q.width, q.height); bg.style.backgroundImage = `url(${q.toDataURL()})`; }
  function open(o) { if (cur) cur.kill(); const p = ph(), W = p.offsetWidth, H = p.offsetHeight, rm = DICE.still(), D = Math.min(devicePixelRatio || 1, 3, Math.sqrt(3.2e6 / W / H)), el = h('div', {class: 'lf', role: 'dialog', 'aria-modal': 'true', 'aria-label': o.name, tabindex: '-1', 'data-look': S.fam}), bg = h('div', {class: 'lf-bg'}), nm = h('h2', {class: 'lf-n', text: o.name}), fs = h('div', {class: 'lf-f'}, ...(o.facts || []).map(t => h('b', {text: t}))), kit = o.make.kit || BADGE, c = kit === BADGE ? BADGE.G.c : kit.c;
    if (o.under) soft(o.under, bg, W, H); else DESK.paint(o.T || FIN.trip(), W, H, 1).then(c => { bg.style.backgroundImage = `url(${c.toDataURL('image/jpeg', .9)})`; });
    el.append(bg); p.insertBefore(el, p.querySelector(':scope > .sb')); const f = o.from, k = cl(Math.min(W / 390, H / 760), .7, 1.15), home = {x: W / 2, y: H * .405}, R = [rm ? 0 : -.0, 0], Y = [0, 0], Z = [1, 0], P = [0, 0], Q = [0, 0], tilt = [0, 0], me = cur = {el, u: 0, dir: 1, live: false}; let ob = null, raf = 0, last = 0, pts = new Map(), g0 = null, ds = 1, rest = 0;
    const ms = rm ? 1 : 680, bs = rm ? 1 : 520; me.kill = () => { cancelAnimationFrame(raf); removeEventListener('deviceorientation', tl); removeEventListener('keydown', ky, true); c && c.remove(); el.remove(); if (cur === me) cur = null; };
    const pose = () => { const u = me.u, a = E.io(cl((u - .16) / .84, 0, 1)), peel = Math.sin(cl(u / .5, 0, 1) * Math.PI), lift = me.dir > 0 ? E.back(cl((u - .1) / .9, 0, 1)) : a, big = W * .7 / ob.w, s0 = f.w / ob.w; return {x: mix(f.x, home.x, a) + P[0] * a, y: mix(f.y, home.y, a) - Math.sin(a * Math.PI) * 26 * k + Q[0] * a, s: Math.max(.01, mix(s0, big * Z[0], lift)), rx: R[0] * a + tilt[1] * a - peel * .5 * (rm ? 0 : 1), ry: Y[0] * a + tilt[0] * a + peel * .28 * (rm ? 0 : 1), rz: mix((f.rz || 0) * Math.PI / 180, 0, a), a, z: (peel * 14 + a * 150) * k}; };
    const paint = () => { const q = pose(), w = Math.round(W * D), hh = Math.round(H * D), sh = DESK.shadow(q.z); bg.style.opacity = q.a.toFixed(3); const tx = cl((q.a - .55) / .45, 0, 1); nm.style.opacity = fs.style.opacity = tx.toFixed(3); nm.style.transform = fs.style.transform = `translate3d(0,${((1 - tx) * 14).toFixed(1)}px,0)`;
      kit.draw(ob, w, hh, {x: q.x * D, y: q.y * D, s: q.s * D, rx: q.rx, ry: q.ry, rz: -q.rz, a: q.a, z: q.z / q.s}, () => { kit.flat(ob, w, hh, {x: f.x * D, y: f.y * D, s: f.w / ob.w * D, rz: (f.rz || 0) * Math.PI / 180, o: (1 - q.a) * cl(me.u * 9, 0, 1), print: 1}); kit.flat(ob, w, hh, {x: (q.x + sh.x * .8) * D, y: (q.y + sh.y * .8) * D, s: q.s * D, rz: q.rz, q: Math.max(.16, Math.abs(Math.cos(q.ry))), b: cl(sh.b / q.s, .2, 7), o: sh.o}); }); };
    const tick = n => { const dt = Math.min(.034, (n - last) / 1000 || .016); last = n; let mv = false; if (me.dir > 0 && me.u < 1) { me.u = Math.min(1, me.u + dt * 1000 / ms); mv = true; } else if (me.dir < 0) { me.u = Math.max(0, me.u - dt * 1000 / bs); mv = true; if (me.u <= 0) { paint(); vibrate(12); me.kill(); o.show && o.show(); o.back && o.back(); return; } }
      if (!pts.size) { const m = Math.min(8, Math.ceil(dt / .004)), st = dt / m; for (let i = 0; i < m; i++) { if (Math.abs(Y[1]) > 2.4) { Y[0] += Y[1] * st; Y[1] *= Math.exp(-st * 1.5); rest = null; } else { if (rest == null) rest = Math.round((Y[0] + Y[1] * .22) / Math.PI) * Math.PI; sp(Y, rest + (me.dir > 0 ? -.2 : 0), st, 26, 7.4); } sp(R, me.dir > 0 ? .1 : 0, st, 34, 8.6); if (Z[0] <= 1.02 || me.dir < 0) { sp(Z, 1, st, 170, 24); sp(P, 0, st, 170, 24); sp(Q, 0, st, 170, 24); } } const lim = Math.abs(Y[1]) + Math.abs(R[1]) + Math.abs(Z[1]) + Math.abs(P[1]) + Math.abs(Q[1]) > .004; mv = mv || lim; }
      paint(); if (mv || pts.size) raf = requestAnimationFrame(tick); else raf = 0; }, go = () => { if (!raf && me.live) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    const at = e => { const b = el.getBoundingClientRect(), q = W / b.width; return [(e.clientX - b.left) * q, (e.clientY - b.top) * q]; }, two = () => { const [a, b] = [...pts.values()]; return {d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}; };
    el.addEventListener('pointerdown', e => { if (!me.live || me.dir < 0) return; try { el.setPointerCapture(e.pointerId); } catch (_) {} const [x, y] = at(e); pts.set(e.pointerId, {x, y, x0: x, y0: y, t: performance.now(), vx: 0, vy: 0, m: 0}); if (pts.size === 2) { g0 = two(); g0.z = Z[0]; g0.p = P[0]; g0.q = Q[0]; } Y[1] = R[1] = Z[1] = P[1] = Q[1] = 0; go(); });
    el.addEventListener('pointermove', e => { const q = pts.get(e.pointerId); if (!q) return; const [x, y] = at(e), n = performance.now(), dt = Math.max(4, n - q.t) / 1000, dx = x - q.x, dy = y - q.y; q.vx = mix(q.vx, dx / dt, .45); q.vy = mix(q.vy, dy / dt, .45); q.t = n; q.x = x; q.y = y; q.m = Math.max(q.m, Math.hypot(x - q.x0, y - q.y0)); if (pts.size === 2 && g0) { const t = two(); Z[0] = cl(g0.z * t.d / g0.d, .7, 4); P[0] = g0.p + t.x - g0.x; Q[0] = g0.q + t.y - g0.y; } else if (pts.size === 1) { const kz = 1 / Math.max(1, Z[0]); Y[0] += dx * .0115 * kz; R[0] = cl(R[0] + dy * .0095 * kz, -1.15, 1.15); rest = null; } go(); });
    const up = e => { const q = pts.get(e.pointerId); if (!q) return; pts.delete(e.pointerId); g0 = null; if (performance.now() - q.t > 90) q.vx = q.vy = 0; if (e.type === 'pointercancel') return go(); if (q.m < 7) { const b = pose(), r = ob.w * b.s * .62; if (Math.hypot(q.x - b.x, (q.y - b.y) * .85) > r) return close(); return go(); } if (!pts.size && Z[0] < 1.05 && q.vy > 900 && q.vy > Math.abs(q.vx) * 1.5 && q.y - q.y0 > 60) return close(); Y[1] = cl(q.vx * .0115, -26, 26) / Math.max(1, Z[0]); rest = null; go(); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { e.preventDefault(); if (!me.live) return; Z[0] = cl(Z[0] * Math.exp(-e.deltaY * .0016), 1, 4); go(); }, {passive: false});
    const tl = e => { if (e.gamma == null) return; tilt[0] = cl(e.gamma / 90, -.4, .4); tilt[1] = cl((e.beta - 45) / 110, -.3, .3); go(); }, ky = e => { if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); close(); } else if (/^Arrow/.test(e.key) && me.live) { e.preventDefault(); const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key]; if (d[0]) { rest = (rest == null ? Math.round(Y[0] / Math.PI) * Math.PI : rest) + d[0] * Math.PI; } R[1] += d[1] * 3; go(); } };
    const close = () => { if (me.dir < 0) return; if (!me.live) { me.kill(); o.back && o.back(); return; } me.dir = -1; pts.clear(); /* 转到最近的正面再放下 */ const n = Math.round(Y[0] / TAU) * TAU; Y[0] -= n; rest = 0; Y[1] = 0; go(); }; me.close = close; me.go = go; me.state = {R, Y, Z, P, Q}; me.hold = v => { cancelAnimationFrame(raf); raf = 0; me.u = v; paint(); };
    addEventListener('deviceorientation', tl); addEventListener('keydown', ky, true); el.append(nm, fs);
    me.ready = (async () => { ob = o.make.front ? await BADGE.sheet(o.make) : await o.make.ready(1024); if (!ob.w) { ob.w = BADGE.size[o.make.id][0]; ob.h = BADGE.size[o.make.id][1]; } if (cur !== me) return; const g = kit === BADGE ? BADGE.G.c : kit.c; g.classList.add('lf-gl'); el.insertBefore(g, nm); me.kill = (k0 => () => { k0(); g.remove(); })(me.kill); me.live = true; me.u = rm ? 1 : 0; paint(); o.hide && o.hide(); el.focus({preventScroll: true}); vibrate(8); go(); if (!o.make.front && o.fine !== false) setTimeout(async () => { if (cur !== me) return; const b = await o.make.ready(2048); if (cur === me) { b.w = ob.w; b.h = ob.h; ob = b; go(); } }, 900); })(); return me; }
  return {open, get cur() { return cur; }}; })();

/* 贴在护照上的薄片：宠物贴纸、照片。【morph-a】第一稿：只过了语法检查，没构建、没在页面里看过，参数都要对着画面再调。

   ── 放一张 ──
   const s = STICK.pet('cheer', 7)            现有宠物图，自动加模切白边。动作：cheer sad poke idle…（pet/动作.webp），第二个数是第几帧
   const s = STICK.pet('cheer', 0, 图地址)    用成品图，透明底；图里已经带白边就再传 {cut: true}
   const s = STICK.photo(图地址, {ratio: 1.18})   照片，白边，宽 / 高；不翘角
   const c = await STICK.face(s, 宽, D, {rz: -7, tilt: [0, 0]})   画布：影子、翘角、反光都在里面
       宽 = 这件东西在屏幕上的宽（不含影子）；D = 像素倍数，默认 min(devicePixelRatio, 3)
       画布是方的，边长 c.size（屏幕像素，自己写进 style.width/height），这件东西的中心 = 画布中心
       rz = 歪几度，顺时针为正。不要再用 CSS 转，灯和影子的方向会错
       tilt = [左右, 上下]，各 -1～1，反光跟着走
   STICK.spin(s, c, {rz, tilt})   每帧用，同步重画同一张画布；还没备好返回 false

   ── 拿起来 ──
   LIFT.open({make: s, from: {x, y, w, h, rz}, name, facts, under, hide, show, back})
       from 的 x、y 是中心，w 是它在屏幕上的宽，rz 和 face 里同一个数；hide 里藏掉纸上那张，show 里放回来，back 在落回以后叫
       facts 只填真的数。拖着转、捏合放大、往下甩或点空处放回，和徽章同一套（badge.js 里的 LIFT）

   ── 释放 ──
   STICK.free()   离开护照时调一次：删掉所有贴图。同一个 s 之后还能用，face 会重新备图。画布和网格留着不删

   ── 还没做 ──
   揭起后纸上的浅印；揭起时从翘角一路卷开（draw 里留了 peel，LIFT 还没传）；备图在主线程，多久、多少显存都没量过
   先构建再看：python3 build.py（site/ 里还是旧的）。依赖 badge.js 的 BADGE.sdf、desk.js 的 DESK.L */
const STICK = (() => {
  const G = {}, MM = 40, N = 1024, cl = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2, live = new Set();
  const VS = `attribute vec2 p;uniform mat4 V;uniform mat3 R;uniform vec4 K;uniform vec3 O,J;uniform float bow;varying vec2 q;varying vec3 P,n;varying float a;
void main(){q=p;vec2 k=K.xy;float d=dot(p,k)-K.z,r=K.w;vec3 w=vec3(p,0.);a=0.;n=vec3(0.,0.,1.);if(d>0.){a=min(d/r,O.z);float e=d-r*a;float x=r*sin(a)+e*cos(a);w=vec3(p+k*(x-d),r*(1.-cos(a))+e*sin(a));n=vec3(-k*sin(a),cos(a));}
w.z+=bow*(1.-dot(p,p)/400.);n=normalize(n+vec3(p*bow/200.,0.));P=R*w;n=R*n;if(J.z>0.){float h=max(0.,P.z+J.z);P=vec3(P.xy+J.xy*h,0.);}P.xy+=O.xy;gl_Position=V*vec4(P,1.);}`;
  const FS = `#extension GL_OES_standard_derivatives : enable
precision highp float;varying vec2 q;varying vec3 P,n;varying float a;uniform sampler2D T,S;uniform vec4 M;uniform vec3 C,sh;uniform vec2 rg,tl;uniform float mat;
void main(){if(a<rg.x||a>=rg.y)discard;vec2 u=q/40.+.5;u.y=1.-u.y;vec4 t=texture2D(T,u);float d=(t.a-.5)*8.,fw=max(length(vec2(dFdx(d),dFdy(d))),.0001),A=clamp(d/fw+.5,0.,1.);if(A<.004)discard;
if(sh.x>0.){gl_FragColor=vec4(.13,.10,.19,1.)*A*sh.x;return;}
vec3 v=normalize(C-P),m=normalize(n);bool bk=a>1.5708;if(dot(m,v)<0.)m=-m;vec3 s=texture2D(S,q*.05).rgb-.5,s2=texture2D(S,q*.021+.4).rgb-.5;vec3 L=normalize(vec3(-.46,.62,.636));float e=.006;vec2 g=vec2(texture2D(T,u+vec2(e,0.)).a-texture2D(T,u-vec2(e,0.)).a,texture2D(T,u-vec2(0.,e)).a-texture2D(T,u+vec2(0.,e)).a);
float dif=dot(m,L),rim=1.-smoothstep(.0,.34,d);vec3 c;
if(bk){c=vec3(.955,.945,.915)*(.985+s.b*.05);c*=.66+.52*max(dif,0.);c*=mix(.80,1.,smoothstep(1.5,2.5,a));c+=pow(max(dot(reflect(-v,m),L),0.),14.)*.10;c-=rim*.05;}
else{c=t.rgb;c*=.80+.30*max(dif,0.)+.01;vec3 w=normalize(m+vec3(s2.xy*.012,0.));vec3 r=reflect(-v,w);
/* 亮面：一道窄窄的灯管反光，旁边跟一道更细的；跟着角度走 */
float k=dot(r.xy,vec2(.80,-.60))+tl.x*.30+tl.y*.18+s.z*.004,b1=smoothstep(.014,.008,abs(k-.052)),b2=smoothstep(.0052,.0022,abs(k-.080)),f=pow(1.-max(dot(m,v),0.),4.);float gl=(b1*.20+b2*.16)*mat+f*.5*mat+smoothstep(.16,-.10,k)*.045*mat;c=mix(c,vec3(1.),clamp(gl,0.,.85));
/* 切边：朝灯的一边亮，背灯的一边暗，看得出膜有厚度 */
vec2 gn=g/(length(g)+1e-4);float ed=dot(gn,vec2(.6,-.8));c+=rim*(max(-ed,0.)*.0+max(ed,0.)*.0);c*=1.-rim*(.05+.13*max(-dot(gn,vec2(-.6,.8))*-1.,0.));}
gl_FragColor=vec4(clamp(c,0.,1.),1.)*A;}`;
  function gl() { if (G.g) return G.g; const c = G.c = h('canvas', {class: 'bd-gl'}), g = G.g = c.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true}); g.getExtension('OES_standard_derivatives'); const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); return o; }, p = G.p = g.createProgram(), a = sh(g.VERTEX_SHADER, VS), b = sh(g.FRAGMENT_SHADER, FS); g.attachShader(p, a); g.attachShader(p, b); g.bindAttribLocation(p, 0, 'p'); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw Error(g.getShaderInfoLog(a) + g.getShaderInfoLog(b) + g.getProgramInfoLog(p)); G.u = {}; ['V', 'R', 'K', 'O', 'J', 'bow', 'T', 'S', 'C', 'sh', 'rg', 'tl', 'mat'].forEach(k => { G.u[k] = g.getUniformLocation(p, k); });
    const n = 144, v = [], ix = []; for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) v.push((x / n - .5) * MM, (y / n - .5) * MM); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * (n + 1) + x; ix.push(i, i + 1, i + n + 1, i + 1, i + n + 2, i + n + 1); } G.vb = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, G.vb); g.bufferData(g.ARRAY_BUFFER, new Float32Array(v), g.STATIC_DRAW); G.ib = g.createBuffer(); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, G.ib); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), g.STATIC_DRAW); G.n = ix.length;
    const r = rng(77), z = 256, d = new Uint8Array(z * z * 4), lf = Array.from({length: 256}, () => r()), nz = (x, y, m) => { const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, f = a * a * (3 - 2 * a), g2 = b * b * (3 - 2 * b), q = (i, j) => lf[(((j % m) + m) % m * 16 + ((i % m) + m) % m) & 255]; return (q(X, Y) * (1 - f) + q(X + 1, Y) * f) * (1 - g2) + (q(X, Y + 1) * (1 - f) + q(X + 1, Y + 1) * f) * g2; }; for (let i = 0; i < z * z; i++) { const x = i % z, y = i / z | 0; d[i * 4] = 255 * nz(x / 32, y / 32, 8); d[i * 4 + 1] = 255 * nz(x / 32 + 3.3, y / 32 + 5.1, 8); d[i * 4 + 2] = 255 * (.5 + (nz(x / 16, y / 16, 16) - .5) * .4 + (r() - .5) * .6); d[i * 4 + 3] = 255; } G.S = tex(d, z); return g; }
  function tex(d, n) { const g = G.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, n, n, 0, g.RGBA, g.UNSIGNED_BYTE, d); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); return t; }
  const pic = u => new Promise((ok, no) => { const m = new Image(); m.onload = () => ok(m); m.onerror = () => no(Error('图没有：' + u)); m.src = u; });
  /* 一件东西备好：RGB 是印面，A 是到刀口的距离（里面大于一半，一格 = 8 毫米/255） */
  async function bake(o) { const n = N, k = n / MM, c = h('canvas', {width: n, height: n}), x = c.getContext('2d', {willReadFrequently: true}); let d; x.imageSmoothingQuality = 'high';
    if (o.kind === 'photo') { const m = await pic(o.src), W = 36 * Math.min(1, o.ratio), H = W / o.ratio, bd = 1.7 * Math.sqrt(W * H) / 33; x.fillStyle = '#fbfaf6'; x.fillRect(0, 0, n, n); const w = (W - bd * 2) * k, hh = (H - bd * 2) * k, s = Math.max(w / m.naturalWidth, hh / m.naturalHeight); x.drawImage(m, (m.naturalWidth - w / s) / 2, (m.naturalHeight - hh / s) / 2, w / s, hh / s, (n - w) / 2, (n - hh) / 2, w, hh); o.w = W; o.h = H; const q = .5; d = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = Math.abs(i + .5 - n / 2) / k - W / 2 + q, b = Math.abs(j + .5 - n / 2) / k - H / 2 + q; d[j * n + i] = (q - Math.hypot(Math.max(a, 0), Math.max(b, 0)) - Math.min(Math.max(a, b), 0)) * k; } }
    else { let m, sx = 0, sy = 0, sw, sh; if (o.src) { m = await pic(o.src); sw = m.naturalWidth; sh = m.naturalHeight; } else { m = await pic(`pet/${o.act}.webp`); sw = 480; sh = 508; sx = o.f % 8 * sw; sy = (o.f / 8 | 0) * sh; }
      const t = h('canvas', {width: sw, height: sh}), y = t.getContext('2d', {willReadFrequently: true}); y.drawImage(m, sx, sy, sw, sh, 0, 0, sw, sh); const e = y.getImageData(0, 0, sw, sh).data; let x0 = sw, y0 = sh, x1 = 0, y1 = 0; for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) if (e[(j * sw + i) * 4 + 3] > 40) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); } const bw = x1 - x0 + 1, bh = y1 - y0 + 1, B = o.cut ? 0 : o.border, z = (36 - 2 * B) * k / Math.max(bw, bh), dw = bw * z, dh = bh * z, X = (n - dw) / 2, Y = (n - dh) / 2; x.drawImage(t, x0, y0, bw, bh, X, Y, dw, dh); const q = x.getImageData(0, 0, n, n).data, al = new Float32Array(n * n); for (let i = 0; i < n * n; i++) al[i] = q[i * 4 + 3] / 255;
      if (o.cut) d = BADGE.sdf(al, n); else { /* 刀口离毛一样远：先撑出去一大圈再收回来，毛尖之间的小缝就被抹平 */ const s = BADGE.sdf(al, n), big = (B + 1.5) * k, f = new Float32Array(n * n); for (let i = 0; i < f.length; i++) f[i] = cl(s[i] + big + .5, 0, 1); d = BADGE.sdf(f, n); for (let i = 0; i < d.length; i++) d[i] -= 1.5 * k; const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = cl(-d[i] - .8 * k + .5 + 0, 0, 1); const g2 = BADGE.sdf(g, n); for (let i = 0; i < d.length; i++) d[i] = Math.abs(g2[i]) < 4 * k ? -g2[i] - .8 * k : d[i]; }
      x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fdfdfb'; x.fillRect(0, 0, n, n); let a0 = n, a1 = 0, b0 = n, b1 = 0; for (let j = 0; j < n; j += 2) for (let i = 0; i < n; i += 2) if (d[j * n + i] > 0) { a0 = Math.min(a0, i); a1 = Math.max(a1, i); b0 = Math.min(b0, j); b1 = Math.max(b1, j); } o.w = (a1 - a0) / k; o.h = (b1 - b0) / k; }
    /* 翘哪一角：往右下看最远的那一点 */
    const [ka, kb] = o.dir; let far = -99; const im = x.getImageData(0, 0, n, n), D = im.data; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = j * n + i; D[p * 4 + 3] = cl(127.5 + d[p] / k / 8 * 255, 0, 255); if (d[p] > 0) far = Math.max(far, ((i - n / 2) * ka - (j - n / 2) * kb) / k); } o.far = far; gl(); o.T = tex(new Uint8Array(D.buffer), n); live.add(o); return o; }
  const item = o => { o.kit = K; o.dir = o.dir || [.8, -.6]; let p = null; o.ready = () => p || (p = bake(o)); o.reset = () => { p = null; o.T = null; }; return o; };
  /* s：一毫米几个画布像素；x、y 画布里的位置；q.a 离纸多远 0～1，q.z 影子的高度（毫米）；翘角 q.up 毫米 */
  function draw(o, w, hh, q, pre) { const g = gl(), u = G.u, c = G.c; if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; } g.viewport(0, 0, w, hh); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); g.useProgram(G.p); g.bindBuffer(g.ARRAY_BUFFER, G.vb); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, G.ib); g.enableVertexAttribArray(0); g.disableVertexAttribArray(1); g.disableVertexAttribArray(2); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, o.T); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, G.S); g.uniform1i(u.T, 0); g.uniform1i(u.S, 1);
    const cx = Math.cos(q.rx || 0), sx = Math.sin(q.rx || 0), cy = Math.cos(q.ry || 0), sy = Math.sin(q.ry || 0), cz = Math.cos(q.rz || 0), sz = Math.sin(q.rz || 0), m = [cy * cz, -cy * sz, sy, sx * sy * cz + cx * sz, -sx * sy * sz + cx * cz, -sx * cy, -cx * sy * cz + sx * sz, cx * sy * sz + sx * cz, cx * cy], d = 130, X = 2 * q.s * d / w, Y = 2 * q.s * d / hh, ox = (q.x - w / 2) / q.s, oy = (hh / 2 - q.y) / q.s, nr = 20, fr = 400, A = (fr + nr) / (nr - fr), B = 2 * fr * nr / (nr - fr); g.uniformMatrix3fv(u.R, false, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]); /* 视点跟着东西走，放在哪儿看都一样 */ g.uniformMatrix4fv(u.V, false, [X, 0, 0, 0, 0, Y, 0, 0, -2 * ox * q.s / w * -1 * 0, 0, A, -1, 2 * ox * q.s / w * d, 2 * oy * q.s / hh * d, B - A * d, d]); g.uniform3f(u.C, 0, 0, d);
    const V = [X, 0, 0, 0, 0, Y, 0, 0, -2 * ox * q.s / w, -2 * oy * q.s / hh, A, -1, 2 * ox * q.s / w * d, 2 * oy * q.s / hh * d, B - A * d, d]; g.uniformMatrix4fv(u.V, false, V);
    const a = q.a || 0, up = q.up == null ? o.up : q.up, pe = q.peel || 0, len = up + pe * (o.far + 4), am = q.am == null ? 2.35 - pe * 1.0 : q.am; g.uniform4f(u.K, o.dir[0], o.dir[1], o.far - len, 1.25 + len * .12 + pe * 5); g.uniform3f(u.O, 0, 0, Math.max(.001, am * (1 - a) + (o.kind === 'photo' ? 0 : .22) * a)); g.uniform1f(u.bow, o.kind === 'photo' ? .25 : .12); g.uniform2f(u.tl, q.tx || 0, q.ty || 0); g.uniform1f(u.mat, o.kind === 'photo' ? .55 : 1);
    g.disable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); const all = () => g.drawElements(g.TRIANGLES, G.n, g.UNSIGNED_SHORT, 0);
    /* 影子：灯是一块面，不是一个点。换着方向投好几遍叠起来，贴着纸的地方紧，翘起的地方软 */
    if (!q.bare) { const z = (q.z || 0) + .16, L = DESK.L, n = 28, dk = .5 / (1 + z / 14); g.uniform2f(u.rg, -1, 9); for (let i = 0; i < n; i++) { const t = i * 2.39996, r = Math.sqrt((i + .5) / n) * .62; g.uniform3f(u.J, -L[0] / L[2] * .8 + r * Math.cos(t), L[1] / L[2] * .8 + r * Math.sin(t), z); g.uniform3f(u.sh, dk * 1.5 / n, 0, 0); all(); } }
    g.uniform3f(u.J, 0, 0, 0); g.uniform3f(u.sh, 0, 0, 0); for (const [f, t] of [[-1, 1e-5], [1e-5, 1.5], [1.5, 9]]) { g.uniform2f(u.rg, f, t); all(); } g.disable(g.BLEND); }
  const K = {G, draw, flat() {}, get c() { gl(); return G.c; }, soft: true};
  const rad = v => (v || 0) * Math.PI / 180;
  function spin(o, c, q = {}) { if (!o.T) return false; const t = q.tilt || [0, 0], n = c.width; draw(o, n, n, {x: n / 2, y: n / 2, s: n / c.mm, rx: t[1] * .12, ry: t[0] * .12, rz: -rad(q.rz), tx: t[0], ty: t[1], up: q.up}); const x = c.getContext('2d'); x.globalCompositeOperation = 'copy'; x.drawImage(G.c, 0, 0); x.globalCompositeOperation = 'source-over'; return true; }
  return {
    pet: (act = 'cheer', f = 7, src, x = {}) => item({kind: 'pet', act, f, src, border: 1.5, up: 6.5, ...x}), photo: (src, x = {}) => item({kind: 'photo', src, ratio: 1.18, up: 0, ...x}),
    async face(o, w, D = Math.min(devicePixelRatio || 1, 3), q = {}) { await o.ready(); const mm = Math.hypot(o.w, o.h) + 7, sz = w / o.w * mm, c = h('canvas', {width: Math.round(sz * D), height: Math.round(sz * D)}); c.mm = mm; c.size = sz; spin(o, c, q); return c; },
    spin, draw, free() { live.forEach(o => { G.g.deleteTexture(o.T); o.reset(); }); live.clear(); }};
})();

/* 护照。BOOK2.show(T, {back, play})：一整屏，play 从合着翻开；BOOK2.prep(T)：上一屏先把图备好。【pass】任务书是 proto/run/PASSPORT.md，尺寸都从那里来。
   两步：先把摊平的两页画好（比屏幕密一倍，线全是路径），再放进一个有角度、有厚度、有灯的场景里。静止时只画一帧。
   单位是 CSS 像素：页宽 W，页高 H，中缝在 y = 0，上页为负，页的左边是 x = 0。
   T.map 有真实街道的路线（现在只有示范线）才画地图；没有就不画，也不留空位 */
const BOOK2 = (() => {
  const TAU = Math.PI * 2, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mx = (a, b, u) => a + (b - a) * u, sm = (a, b, v) => { v = cl((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const cv = (w, q) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(q); return c; }, img = u => new Promise(r => { if (!u) return r(null); const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = u; }), beat = () => new Promise(r => setTimeout(r)), css = (v, a = 1) => `rgba(${v.map(q => Math.round(cl(q) * 255)).join(',')},${a})`;
  const SANS = '"PingFang SC","Noto Sans SC","Heiti SC","Microsoft YaHei",sans-serif';
  /* 大字用真的特黑：思源黑体 Heavy 裁出来的子集（assets/book/heavy.woff2，出处见那里的 SOURCES.md）。一行里有一个字不在子集里，整行就用系统最粗的，不混着排 */
  const HAVE = new Set('0123456789一七万三上下东两个中乐九乡书了二云五井京亭亮人仓仙以件伞低体佛信光入全八公六兰共关兴内军冬凤出分利前剧包化北区医十千半华单南博厂县友双口古台右号吃后和咖商啡四团园国图圃圆土圣地圳场坊坡坪城堂堤塔塘墙声处复夏外夜大天太失头子字学宁宅安官客室宫家宾宿对寺小局层居屋展山岛岩岭岸峰州工左巷市带平年幸广庆库店庙府廊建开弄影心忆思情想意成截房所报招放文斜断新方旅日旧早明星春晚晨最月有木术机杏村条杭松林果枫架柏柳栈树校株桂桃桥梅梦梯楼横正步武民水永汉江池沙没沪河油泉洇洞津洲浅海深清渡港湖湘湾溪滩潭火灯灰点爱牛牧物狮玉王环田电登白百的盐直着石码社神祠福秋稻窗站竹第签箱簿米粮紫红线终结绿羊美老肉育胜舍花苏苑茶草药荷莲菊菜营蓝虎行街衙西观览角解认记设谊谷走起超路车轮近远道那邮都酒里重野金钟铁银铺镇长门阁阳院陵隔雨雪雷青静面音顶领风食餐饭馆马高鱼鹤鹿麦黄黑龙'), fat = s => [...s].every(ch => HAVE.has(ch)) ? 'BkHei,' + SANS : SANS;
  let face = null; const hei = () => face || (face = new FontFace('BkHei', 'url(assets/book/heavy.woff2)', {weight: '900'}).load().then(f => { document.fonts.add(f); }).catch(() => { HAVE.clear(); }));
  const RATIO = 1.63, LAST = 2350, ROSE = {x: .138, y: .46, r0: .078, R: .2875, n: 26}, SEAL = {x: .683, y: .455, r: .225}, LEFT = .045;

  /* 机读字：自己画的单线字，4 × 6 的格子 */
  const OCR = {0: 'M1 0H3Q4 0 4 1V5Q4 6 3 6H1Q0 6 0 5V1Q0 0 1 0Z', 1: 'M.6 1.2L2.2 0V6M.4 6H4', 2: 'M0 1Q0 0 1 0H3Q4 0 4 1V2Q4 3 3 3.2L1 3.8Q0 4.2 0 5V6H4', 3: 'M0 0H4L1.8 2.4Q4 2.4 4 4.2Q4 6 2 6H1Q0 6 0 5', 4: 'M3 6V0L0 4.2H4', 5: 'M4 0H.5V2.6H2.6Q4 2.6 4 4.3Q4 6 2.6 6H1Q0 6 0 5', 6: 'M3.4 0Q0 1.2 0 4.2Q0 6 2 6Q4 6 4 4.3Q4 2.7 2.2 2.7Q.6 2.7 .1 3.9', 7: 'M0 0H4V1L1.6 6', 8: 'M2 0Q3.6 0 3.6 1.4Q3.6 2.8 2 2.8Q.4 2.8 .4 1.4Q.4 0 2 0ZM2 2.8Q4 2.8 4 4.4Q4 6 2 6Q0 6 0 4.4Q0 2.8 2 2.8Z', 9: 'M.6 6Q4 4.8 4 1.8Q4 0 2 0Q0 0 0 1.7Q0 3.3 1.8 3.3Q3.4 3.3 3.9 2.1', '<': 'M3.6 .8L.6 3L3.6 5.2', A: 'M0 6V2.4L2 0L4 2.4V6M0 4H4', C: 'M4 1Q4 0 3 0H1Q0 0 0 1V5Q0 6 1 6H3Q4 6 4 5', D: 'M0 0H2.4Q4 0 4 1.8V4.2Q4 6 2.4 6H0Z', E: 'M4 0H0V6H4M0 3H3', H: 'M0 0V6M4 0V6M0 3H4', I: 'M.6 0H3.4M2 0V6M.6 6H3.4', K: 'M0 0V6M4 0L.2 3.4M1.4 2.6L4 6', M: 'M0 6V0L2 2.8L4 0V6', N: 'M0 6V0L4 6V0', P: 'M0 6V0H2.8Q4 0 4 1.7Q4 3.4 2.8 3.4H0', S: 'M4 .9Q4 0 3 0H1Q0 0 0 1.4Q0 2.6 1 2.8L3 3.2Q4 3.4 4 4.6Q4 6 3 6H1Q0 6 0 5.1', T: 'M0 0H4M2 0V6', X: 'M0 0L4 6M4 0L0 6'};

  /* ---------- 1 纸：一片连着的淡虹彩。取色点按远近揉在一起 ---------- */
  const TINT = [[.0, .96, 0xd6cdf6], [.0, .5, 0xd8d1f9], [.02, .06, 0xe0e8f8], [.2, .46, 0xd1e2f7], [.46, .45, 0xcfe6f7], [.5, .92, 0xccdef5], [.7, .42, 0xd6f5ef], [.97, .5, 0xeaf6e6], [.96, .95, 0xddf6ea], [.97, .04, 0xf8ebdf], [.8, .06, 0xeff1e6]].map(([x, y, c]) => [x, y, c >> 16, c >> 8 & 255, c & 255]);
  function tint(u, v) { let r = 0, g = 0, b = 0, w = 0; for (const t of TINT) { const a = (u - t[0]) * 1.25, d = v - t[1], k = Math.exp(-(a * a + d * d) * 12) + 1e-5; r += t[2] * k; g += t[3] * k; b += t[4] * k; w += k; } return [r / w, g / w, b / w]; }
  function paper(W, H, D) { const nx = 48, ny = 60, F = new Float32Array((nx + 1) * (ny + 1) * 3); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const v = j / ny * 2 - 1, q = tint(i / nx, v > 0 ? v : 1 + v), p = v > 0 ? q : tint(i / nx, .9 + v * .86).map(q => q + (255 - q) * .12), k = (j * (nx + 1) + i) * 3; F[k] = p[0]; F[k + 1] = p[1]; F[k + 2] = p[2]; }
    const s = Math.min(1, 1.5 / D) * D, w = Math.round(W * s), q = Math.round(H * 2 * s), c = cv(w, q), x = c.getContext('2d'), M = x.createImageData(w, q), d = M.data; let o = 0, z = 1;
    for (let j = 0; j < q; j++) { const y = (j + .5) / q * 2 - 1, e = Math.abs(y) * H / W,  fy = (j + .5) / q * ny, J = Math.min(ny - 1, fy | 0), b = fy - J; for (let i = 0; i < w; i++) { const fx = (i + .5) / w * nx, I = Math.min(nx - 1, fx | 0), g = fx - I, k = (J * (nx + 1) + I) * 3, l = k + (nx + 1) * 3; z = z * 16807 % 2147483647; const n = z / 2147483647 - .5; for (let t = 0; t < 3; t++) { const v = (F[k + t] * (1 - g) + F[k + 3 + t] * g) * (1 - b) + (F[l + t] * (1 - g) + F[l + 3 + t] * g) * b; d[o++] = v + n; } d[o++] = 255; } }
    x.putImageData(M, 0, 0); return c; }

  /* ---------- 2 底线：满页横着的细波浪，像等高线，挨着的几条疏密会变，一根都不断 ---------- */
  const field = R => { const n = 32, N = Float32Array.from({length: n * n}, R), at = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = sm(0, 1, x - i), v = sm(0, 1, y - j), g = (a, b) => N[((b % n + n) % n) * n + (a % n + n) % n]; return mx(mx(g(i, j), g(i + 1, j), u), mx(g(i, j + 1), g(i + 1, j + 1), u), v) - .5; }; return at; };
  function smooth(x, P) { x.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length - 1; i++) x.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2); const l = P[P.length - 1]; x.lineTo(l[0], l[1]); }
  function waves(x, W, H, D, R) { const f = field(R), g = W * .008; x.beginPath(); for (let y = -H - W * .06; y < H + W * .06; y += g) { const P = []; for (let a = -4; a <= W + 5; a += W / 72) { const u = a / W, v = y / W; P.push([a, y + W * (f(u * 2.7 + 3, v * 6.5) * .046 + f(u * 6.5 + 11, v * 15 + 5) * .0155)]); } smooth(x, P); } x.lineWidth = Math.max(.8 / D, .34); x.stroke(); }

  /* ---------- 3 扭索花：一支笔不抬，26 瓣画一圈 ----------
     半径从 r0 到 R 来回走，角度在瓣的正中两边摆，摆幅 ring(t) 以「半个瓣距」为 1。两头都是圆的，每片是一个拉长的环，宽过两个瓣距，一圈压着一圈；
     一层套一层都是同一条式子换个系数，边线和里面的网一样细，不描边；交叉的地方自己就密了；越往外越淡 */
  const HEAD = .70, TAIL = .34, ring = t => { const u = cl((t - HEAD) / (1 - HEAD)), v = cl(1 - t / TAIL); return (2.5 - .5 * t) * Math.sqrt(Math.max(0, (1 - u * u) * (1 - v * v))); };
  function rose(x, c, W, D) { const {n, r0, R} = c, swing = ring, pt = (i, t, s) => { const r = mx(r0, R, t), q = (i + s * .5 * swing(t)) / n * TAU; return [c.x + Math.cos(q) * r, c.y + Math.sin(q) * r]; }, M = 34, pen = (a, b, col) => { if (c.ink) x.strokeStyle = c.ink; else { const g = x.createRadialGradient(c.x, c.y, r0, c.x, c.y, R); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(.5, `rgba(${col},${(a * .8).toFixed(3)})`); g.addColorStop(1, `rgba(${col},${b})`); x.strokeStyle = g; } x.lineWidth = Math.max(.8 / D, .32); x.beginPath(); };
    for (const [m, col] of [[1, '78,72,206'], [.86, '92,84,212'], [.68, '128,92,212'], [.46, '156,96,206'], [.22, '172,104,204']]) { pen(.56 * (.62 + .38 * m), .26, col); for (let i = 0; i < n; i++) for (let k = 0; k <= M * 2; k++) { const u = k / M, out = u <= 1, t = (1 - Math.cos((out ? u : 2 - u) * Math.PI)) / 2; x[i || k ? 'lineTo' : 'moveTo'](...pt(i, t, (out ? -1 : 1) * mx(1, m, sm(0, .3, t)))); } x.lineJoin = 'round'; x.stroke(); }
    pen(.26, .10, '150,100,210'); for (let i = 0; i < n; i++) for (let j = 0; j < 9; j++) { const t = .36 + j * .066; for (let k = -6; k <= 6; k++) x[k > -6 ? 'lineTo' : 'moveTo'](...pt(i, Math.min(.99, t + .034 * (1 - k * k / 36)), k / 6)); } x.stroke(); }

  /* ---------- 4 小图标：只有爪印和骰子，横竖对齐；颜色跟着那一处的虹彩走，第一眼看不见 ---------- */
  const HEX = Array.from({length: 6}, (_, i) => [Math.cos(i / 6 * TAU - TAU / 4), Math.sin(i / 6 * TAU - TAU / 4)]);
  /* 骰子只留轮廓和正面那个三角，和爪印一样是实心的 */
  function die(x, a, b, z) { x.beginPath(); HEX.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](a + p[0] * z, b + p[1] * z)); x.closePath(); for (const k of [.64, .44]) { [0, 2, 4].forEach((j, i) => x[i ? 'lineTo' : 'moveTo'](a + HEX[j][0] * z * k, b + HEX[j][1] * z * k)); x.closePath(); } x.fill('evenodd'); }
  function paw(x, a, b, z) { const e = (p, q, u, v, r) => { x.moveTo(a + p * z + u * z * Math.cos(r), b + q * z + u * z * Math.sin(r)); x.ellipse(a + p * z, b + q * z, u * z, v * z, r, 0, TAU); }; x.beginPath(); e(-.72, -.14, .2, .29, -.42); e(-.27, -.58, .21, .31, -.1); e(.27, -.58, .21, .31, .1); e(.72, -.14, .2, .29, .42); e(0, .36, .52, .42, 0); x.fill(); }
  const HUE = [[0, 126, 84, 232], [.3, 78, 120, 236], [.5, 32, 170, 214], [.72, 44, 184, 122], [.88, 226, 168, 40], [1, 240, 110, 150]];
  function marks(x, W, H, D, skip) { const hue = u => { let i = 1; while (i < HUE.length - 1 && HUE[i][0] < u) i++; const a = HUE[i - 1], b = HUE[i], k = cl((u - a[0]) / (b[0] - a[0])); return [1, 2, 3].map(n => mx(a[n], b[n], k)); }, z = W * .0165;
    for (let j = -6, y; y = (j + .5) * W * .1, j < 6; j++) for (let i = 0; i < 7; i++) { const a = W * (.05 + i * .15), q = Math.abs(y); if (q > H - z * 1.6 || skip(a, y)) continue; const v = 1 - q / H, c = hue(cl(a / W * .86 + (y < 0 ? .16 * (1 - v) : .16 * v) * (a / W))).map(Math.round).join(','); x.fillStyle = `rgba(${c},.17)`; ((i + j) & 1 ? paw : die)(x, a, y, z); } }

  /* ---------- 5 字：一种深墨 ---------- */
  const two = v => String(v).padStart(2, '0'), short = v => String(v).replace(/[（(].*$/, '').trim();
  /* 起点和终点写地点名，和上面的标题是一类。站上没有地点名、名字太长、两头写的是同一个，才退回章名。示范路线的样例字还是旧的（白塔渡口），改好以前先用外滩示范线的两个地名；改好以后这里自动让开 */
  const SAMPLE = {9900001: {old: '白塔渡口', ends: ['外白渡桥', '金陵东路渡口'], dice: [12, 20, 17], photos: ['assets/photo/waitan-river.jpg', 'assets/photo/waitan-peace.jpg']}};
  const rolls = T => ((T.dice || []).length ? T.dice.map(d => d.v) : (SAMPLE[T.id] || {}).dice || []).slice(0, 3);
  function names(T) { const s = T.stops, e = [s[0] || {}, s[s.length - 1] || {}], raw = (typeof S === 'object' && S && S.g && String(S.g.id) === T.id && S.stops) || [], P = e.map(q => short(q.place || ((raw[q.i] || {}).n || {}).addr || '')), ok = P.every(p => p && [...p].length <= 10) && P[0] !== P[1]; const q = SAMPLE[T.id]; return T.ends || (ok ? P : q && q.old === T.city ? q.ends : null) || e.map(q => short(q.name || T.name)); }
  const place = T => { const q = SAMPLE[T.id]; return q && q.old === T.city ? q.ends[1] : short(T.city || T.name); };
  function words(x, W, H, T, ink, km) { const at = W * LEFT, max = W * (SEAL.x - SEAL.r - .04) - at, N = names(T), done = T.stops.filter(s => s.done).length || T.stops.length; x.fillStyle = ink; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    /* 量着排：行的正中落在给定的高度上；两个地名差太多时，短的跟着小一点，看着是一对 */
    const row = (s, y, f, wt, font, gap) => { const set = () => { x.font = `${wt} ${f}px ${font}`; return [...s].reduce((w, ch) => w + x.measureText(ch).width + f * gap, -f * gap); }, w = set(); if (w > max) { f *= max / w; set(); } const m = x.measureText('国'), b = y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; let a = at + x.measureText(s[0]).actualBoundingBoxLeft; for (const ch of s) { x.fillText(ch, a, b); a += x.measureText(ch).width + f * gap; } };
    row(`第 ${done} 站 / 共 ${T.stops.length} 站`, H * .16, W * .0235, 500, SANS, .01); const fit = N.map(s => Math.min(W * .071, max / ([...s].length * .965))), lo = Math.min(...fit); N.forEach((s, i) => row(s, H * (i ? .54 : .34), Math.min(fit[i], lo * 1.1), 900, fat(s), -.035)); row(km ? `走了 ${km} 公里` : `走了 ${T.mins} 分钟`, H * .70, W * .0235, 500, SANS, .01); }
  /* 机读码固定 40 格：超了从前面的填充里减，点数一个都不少。mrz-check.mjs 守着 */
  const mrz = (date, n, m, D) => { const t = v => String(v).padStart(2, '0'), q = ['P<CHEIN', date.replace(/\D/g, ''), t(n) + 'ST', String(Math.round(m)).padStart(4, '0') + 'M', D.map(v => 'D' + t(v)).join('')], g = [2, 2, 2, 2]; let over = q.join('').length + 8 - 40; for (let i = 0; i < 4 && over > 0; i++, over--) g[i] = 1; return q.map((s, i) => s + '<'.repeat(g[i] || 0)).join('').padEnd(40, '<'); };
  function code(x, W, H, T, ink, m) { const s = mrz(T.date, T.stops.length, m, rolls(T)), q = W * .022, k = q / 6, a0 = W * LEFT, st = (W * (1 - LEFT * 2) - 4 * k) / (s.length - 1), P = new Path2D(); [...s].forEach((ch, i) => { if (OCR[ch]) P.addPath(new Path2D(OCR[ch]), new DOMMatrix([k, 0, 0, k, a0 + i * st, H * .895 - q / 2])); }); x.save(); x.globalAlpha = .6; x.strokeStyle = ink; x.lineWidth = W * .0024; x.lineCap = x.lineJoin = 'round'; x.stroke(P); x.restore(); }

  /* ---------- 9 真实街道和走过的路 ----------
     方位、先后、拐弯都照数据，不拉直；北在上，江在右边，和结尾那张地图是同一张。画的是示意：只有江、几条主街和路线，铺满两页，花、字、印都压在它上面；
     走过的路用深墨，从两张照片的缝里下来，穿过中缝，再从大字和印之间走到底 */
  const maps = {}, lines = T => { const k = T.map || 'demo'; return maps[k] || (maps[k] = fetch(`assets/rmap/${k}-schematic.json`).then(r => r.ok ? r.json() : null).catch(() => null)); };
  const cities = {}, city = T => { const k = T.map || 'demo'; return cities[k] || (cities[k] = fetch(`assets/rmap/${k}-city.json`).then(r => r.ok ? r.json() : null).catch(() => null)); };
  const ROAD = {h: .88, x: .592, y: .495}; /* 路线占两页总高多少；路线原点的 x；路线最低处的 y（页宽的倍数） */
  const walked = (G, T) => { const n = T.stops.length, done = T.stops.filter(s => s.done).length || n, m = G.stops.length, i = n < 2 ? m - 1 : Math.min(m - 1, Math.round((done - 1) / (n - 1) * (m - 1))); return {end: G.stopAt[i], len: G.stopLen[i]}; };
  /* 米 → 页上的位置。结尾那张地图落进来时也用它，才对得上 */
  const lay = (G, W, H) => { const ns = G.route.filter((_, i) => i % 2), low = Math.min(...ns), k = H * 2 * ROAD.h / (Math.max(...ns) - low), f = (e, n) => [W * ROAD.x + e * k, W * ROAD.y - (n - low) * k]; f.k = k; f.x = W * ROAD.x; f.y = W * ROAD.y + low * k; return f; };
  /* 主街顺一点：隔 26 米取一个点，连着抹平几遍，两头不动 */
  const ease = P => { const Q = []; let l = 0; for (let i = 0; i < P.length; i += 2) { if (!i) { Q.push([P[0], P[1]]); continue; } const [a, b, c, d] = [P[i - 2], P[i - 1], P[i], P[i + 1]], m = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 26)); for (let j = 1; j <= m; j++) Q.push([mx(a, c, j / m), mx(b, d, j / m)]); } for (let n = 0; n < 7; n++) for (let i = 1; i < Q.length - 1; i++) l = Q[i] = [0, 1].map(o => (Q[i - 1][o] + Q[i][o] * 2 + Q[i + 1][o]) / 4); return Q.flat(); };
  function road(x, W, H, D, s_, G, C, T, ink, open) { const at = lay(G, W, H), {end} = walked(G, T), hush = (y, o) => { if (open) return; /* 印里头的线淡下去，印才读得清 */ y.save(); y.globalCompositeOperation = 'destination-out'; y.globalAlpha = o; y.beginPath(); y.arc(SEAL.x * W, SEAL.y * H, SEAL.r * W * .95, 0, TAU); y.fill(); y.restore(); };
    x.save(); x.lineJoin = x.lineCap = 'round'; const c = cv(W * s_, H * 2 * s_), y = c.getContext('2d'); y.setTransform(s_, 0, 0, s_, 0, H * s_); y.lineJoin = y.lineCap = 'round';
    /* 江（只要最大的那片水，支流和池子不要）：一片很淡的水色，上面的水纹比底线密一倍 */
    if (C && C.water && C.water.length) { const big = P => { let a = 0; for (let i = 0, n = P.length; i < n; i += 2) a += P[i] * P[(i + 3) % n] - P[(i + 2) % n] * P[i + 1]; return Math.abs(a); }, river = C.water.reduce((a, b) => big(b) > big(a) ? b : a); y.save(); y.beginPath(); [river].forEach(P => { for (let i = 0; i < P.length; i += 2) y[i ? 'lineTo' : 'moveTo'](...at(P[i], P[i + 1])); y.closePath(); }); y.fillStyle = 'rgba(40,146,230,.17)'; y.fill(); y.clip(); const f_ = field(rng(T.seed + 21)); y.strokeStyle = 'rgba(24,96,200,.21)'; y.lineWidth = Math.max(.8 / D, .32); y.beginPath(); for (let q = -H - 10; q < H + 10; q += W * .0092) { const P = []; for (let a = -4; a <= W + 5; a += W / 90) P.push([a, q + W * (f_(a / W * 6, q / W * 9) * .016 + Math.sin(a / W * 74 + q * .5) * .0013)]); smooth(y, P); } y.stroke(); y.restore(); }
    const v = (P, w, o) => { y.strokeStyle = `rgba(58,60,132,${o})`; y.lineWidth = Math.max(.8 / D, w); y.beginPath(); P.forEach(q => { for (let i = 0; i < q.length; i += 2) y[i ? 'lineTo' : 'moveTo'](...at(q[i], q[i + 1])); }); y.stroke(); }; v(G.streets.map(s => ease(s[2])), .5, .30); v(G.shore.map(ease), .7, .46); hush(y, .6);
    /* 江面和岸线到机读码那一行之前淡掉 */ { const g = y.createLinearGradient(0, H * .77, 0, H * .86); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000'); y.save(); y.globalCompositeOperation = 'destination-out'; y.fillStyle = g; y.fillRect(0, H * .77, W, H * .3); y.restore(); }
    x.drawImage(c, 0, -H, W, H * 2); y.clearRect(0, -H, W, H * 2);
    /* 全程一根细线，走过的换成深墨，一个半屏幕像素；起点空心，其余实心 */ const line = n => { y.beginPath(); for (let i = 0; i < n; i++) y[i ? 'lineTo' : 'moveTo'](...at(G.route[i * 2], G.route[i * 2 + 1])); y.stroke(); }, dot = W * .0058; v([G.route], .4, .5); y.strokeStyle = y.fillStyle = ink; y.lineWidth = Math.max(1.5 / D, .72); line(end + 1);
    G.stops.forEach((p, i) => { if (G.stopAt[i] > end) return; const [a, b] = at(...p); const V = rolls(T), m = G.stops.length - 1, n = V.length && [0, Math.floor(m / 2), m].indexOf(i); if (V.length && n >= 0 && V[n] != null) { /* 掷过骰子的三站：小骰子，带那次的点数 */ const z = W * .0215; y.beginPath(); HEX.forEach((h, j) => y[j ? 'lineTo' : 'moveTo'](a + h[0] * z, b + h[1] * z)); y.closePath(); y.fillStyle = '#eef3fd'; y.fill(); y.lineWidth = Math.max(1.4 / D, .7); y.stroke(); y.fillStyle = ink; y.font = `900 ${z * 1.02}px ${fat('1')}`; y.textAlign = 'center'; y.textBaseline = 'alphabetic'; return y.fillText(V[n], a, b + z * .37); } y.beginPath(); y.arc(a, b, i ? dot : dot * 1.25, 0, TAU); if (i) return y.fill(); y.save(); y.globalCompositeOperation = 'destination-out'; y.fill(); y.restore(); y.stroke(); }); hush(y, .82); x.drawImage(c, 0, -H, W, H * 2); x.restore(); }

  /* ---------- 骰子：一颗二十面骰，像钢印压在纸里；中间那面是爪印，旁边三面是三次掷出的点数。没掷过就没有 ---------- */
  const seal20 = (x, W, H, T, D) => { const V = rolls(T); if (!V.length) return; const z = W * .056, X = W * .926, Y = H * .762, P = HEX.map(p => [p[0] * z, p[1] * z]), Q = [[0, -.6], [.52, .3], [-.52, .3]].map(p => [p[0] * z, p[1] * z]);
    const F = [[Q[0], Q[1], P[1]], [Q[1], Q[2], P[3]], [Q[2], Q[0], P[5]], [Q[0], P[0], P[1]], [Q[0], P[0], P[5]], [Q[1], P[1], P[2]], [Q[1], P[2], P[3]], [Q[2], P[3], P[4]], [Q[2], P[4], P[5]], Q], mid = f => [0, 1].map(i => (f[0][i] + f[1][i] + f[2][i]) / 3), poly = f => { f.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.closePath(); };
    x.save(); x.translate(X, Y); x.rotate(-.12); x.lineJoin = 'round'; x.beginPath(); poly(P); x.fillStyle = 'rgba(220,230,249,.52)'; x.fill();
    F.forEach(f => { const [a, b] = mid(f), l = (-a * .6 - b * .8) / z; x.beginPath(); poly(f); x.fillStyle = l > 0 ? `rgba(255,255,255,${(.5 * l).toFixed(3)})` : `rgba(66,64,150,${(-.20 * l).toFixed(3)})`; x.fill(); });
    /* 压出来的棱：朝灯的一侧亮，背灯的一侧暗 */ const ridge = go => { for (const [o, c] of [[-.55, 'rgba(255,255,255,.95)'], [.4, 'rgba(62,60,150,.42)']]) { x.save(); x.translate(o * .8, o); x.strokeStyle = x.fillStyle = c; go(); x.restore(); } };
    ridge(() => { x.lineWidth = Math.max(1 / D, .55); x.beginPath(); F.forEach(poly); x.stroke(); }); const nums = [F[2], F[0], F[1]]; ridge(() => { x.font = `900 ${z * .37}px ${fat('1')}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; V.forEach((v, i) => { const [a, b] = mid(nums[i]); x.fillText(v, a, b + z * .12); }); paw(x, 0, 0, z * .15); }); x.restore(); };

  /* ---------- 7 照片：米白边的一张，影子在着色器里算 ---------- */
  function print(W, k, im, s) { const w = s.w * W, q = s.q * W, b = W * .025, c = cv(w * k, q * k), x = c.getContext('2d'); x.scale(c.width / w, c.height / q); x.fillStyle = '#f0ebe5'; x.fillRect(0, 0, w, q);
    const iw = w - b * 2, iq = q - b * 2, z = Math.max(iw / im.width, iq / im.height), sw = iw / z, sh = iq / z; x.imageSmoothingQuality = 'high'; x.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, b, b, iw, iq); x.lineWidth = .5; x.strokeStyle = 'rgba(40,30,50,.18)'; x.strokeRect(b, b, iw, iq); return c; }
  /* 选两张最有东西的：颜色多、反差大；玩家自己拍的先用 */
  async function pick(T) { if (T.photos === null) return []; const q = SAMPLE[T.id]; if (q && !(T.photos || []).length) { const a = await Promise.all(q.photos.map(img)); if (a.every(Boolean)) return a; } const U = [...new Set([...(T.photos || []), ...T.stops.map(s => s.pic)].filter(u => typeof u === 'string' && u))], A = (await Promise.all(U.slice(0, 12).map(img))).map((im, i) => { if (!im) return null; const c = cv(24, 24), x = c.getContext('2d', {willReadFrequently: true}); x.drawImage(im, 0, 0, 24, 24); const d = x.getImageData(0, 0, 24, 24).data; let s = 0, l = 0, l2 = 0, hot = 0; for (let j = 0; j < d.length; j += 4) { const M = Math.max(d[j], d[j + 1], d[j + 2]), m = Math.min(d[j], d[j + 1], d[j + 2]); s += M - m; if (m > 232) hot++; l += M; l2 += M * M; } const n = d.length / 4; return {im, i, v: s / n + Math.sqrt(Math.max(0, l2 / n - (l / n) ** 2)) * .8 - hot / n * 130 + (i < (T.photos || []).length ? 999 : 0)}; }).filter(Boolean); return A.sort((a, b) => b.v - a.v).slice(0, 2).sort((a, b) => b.i - a.i).map(a => a.im); }
  const SHOT = [{x: .207, y: -.405, w: .40, q: .51, r: -3}, {x: .772, y: -.40, w: .40, q: .51, r: 4}];
  /* 贴纸：x、y 是中心（页宽的倍数，中缝是 0），w 是宽。src 填成品图的地址就换上去；成品图自带卷角和影子，这里不再加。空着就用现成的阿蓬占位。第二个位置先关着 */
  const PETS = [{on: 1, src: '', act: 'cheer', f: 7, w: 97, ar: 606 / 720, rz: -6, dir: [.68, .73], x: .85, y: -.19}, {on: 0, src: '', act: 'sleep', f: 4, w: 106, ar: 720 / 652, rz: 5, dir: [.8, -.6], x: .125, y: -.19}];
  const sticker = async (q, k) => { const im = q.src ? await img(q.src) : null; if (q.src) return im && {q, c: im, w: q.w, h: q.w / q.ar, r: q.rz}; const s = STICK.pet(q.act, q.f, null, {dir: q.dir}), c = await STICK.face(s, q.w, k, {rz: q.rz, tilt: [0, 0]}); return {q, c, w: c.size, h: c.size, r: 0}; };

  /* 封面：近黑的紫，发亮的扭索花，正中一个小徽记，两边是年份的两半 */
  function front(W, H, E, k, D, T, R) { const c = cv((W + E * 2) * k, (H + E) * k), x = c.getContext('2d'), w = W + E * 2, h = H + E; x.scale(c.width / w, c.height / h); let g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#210a33'); g.addColorStop(.5, '#170622'); g.addColorStop(1, '#12041c'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.save(); x.translate(E, h / 2); x.strokeStyle = 'rgba(126,92,220,.20)'; waves(x, W, H, D, R); x.restore(); g = x.createLinearGradient(w * .12, 0, w * .88, h); g.addColorStop(0, '#8d6bff'); g.addColorStop(.45, '#58c9ff'); g.addColorStop(.75, '#c58bff'); g.addColorStop(1, '#ff86b4'); x.globalAlpha = .62; rose(x, {n: 26, x: w / 2, y: h / 2, r0: W * .1, R: W * .285, ink: g}, W, D); x.globalAlpha = 1;
    x.strokeStyle = x.fillStyle = '#efe8ff'; x.lineWidth = 1.1; x.lineJoin = 'round'; const z = W * .058; x.beginPath(); HEX.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](w / 2 + p[0] * z, h / 2 + p[1] * z)); x.closePath(); x.stroke(); paw(x, w / 2, h / 2, z * .46);
    const y = T.date.split('.')[0]; x.font = `900 ${W * .085}px ${fat(y)}`; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText(y.slice(0, 2), W * .105 + E, h / 2 + W * .004); x.fillText(y.slice(2), W * .895 + E, h / 2 + W * .004); return c; }

  /* ---------- 摆在哪 ---------- */
  const size = () => { const sw = ph().offsetWidth, sh = ph().offsetHeight, D = Math.min(3, Math.max(BOOK2.dpr || 0, devicePixelRatio || 1)), small = sh < 700, head = 118, W = Math.min(sw * .92, (sh - head - 40) / (2 / RATIO + .1)), H = W / RATIO; return {sw, sh, D, W, H, E: W * .013, k: Math.min(D * 2, 2040 / (2 * H)), head, small}; };
  const INK = [.122, .176, .667]; /* 纸本的墨：深靛，鲜一点 */
  /* 另外三套的墨跟着背景走：同一个色相，压到很深。白纸上至少 8 倍对比 */
  const inkOf = t => { const h = t.h, f = (s, l) => { const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return [0, 8, 4].map(n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))); }; return f(.78, h > 40 && h < 200 ? .2 : .33); };

  /* 摊平的两页：只有纸和印上去的东西。比屏幕密一倍，斜着看也不糊；光、影子、弯都不画在这里 */
  async function paint(T, Z, film) { const {sw, sh, D, W, H, E, k} = Z, ms = {}; let t0 = performance.now(); const lap = n => { const t = performance.now(); ms[n] = Math.round(t - t0); t0 = t; };
    const [, tone, desk, ps, G, C, ...pets] = await Promise.all([hei(), DESK.tone(T), DESK.paint(T, sw, sh, D), BOOK2.bare ? [] : pick(T), lines(T), city(T), ...(BOOK2.bare || T.pet == null ? [] : BOOK2.PETS.filter(q => q.on).map(q => sticker(q, D * 1.5)))]); lap('等图');
    const ink = css(T.look === 'paper' ? INK : inkOf(tone)), pap = paper(W, H, D), len = G ? walked(G, T).len : (T.km || 0) * 1000, near = (a, y) => y > 0 && (a < W * .45 && y > H * .1 && y < H * .76 || y > H * .83 || a > W * .85 && y > H * .6 || Math.hypot(a - SEAL.x * W, y - SEAL.y * H) < SEAL.r * W + W * .012); lap('纸'); await beat();
    const sz = SEAL.r * 2 * W / .96, stamp = ghost => { const s = cv(sz * k, sz * k); STAMP.draw(s, {stop: names(T)[1], date: T.date, route: T.name, ink, font: fat, seed: T.seed, mark: 'paw', ghost}); return s; }, onto = (x, s) => { const z = s.width / k; x.drawImage(s, SEAL.x * W - z / 2, SEAL.y * H - z / 2, z, z); };
    /* full 盖好的整页（静图就是它）；wait 还没盖，印的位置是一圈虚线；map 只有地图，结尾那张地图落进来时垫在底下；clean 清点那两页 */
    const sheet = kind => { t0 = performance.now(); const c = cv(W * k, H * 2 * k), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(pap, 0, 0, c.width, c.height); x.setTransform(k, 0, 0, k, 0, H * k);
      x.globalCompositeOperation = 'multiply'; { const g = x.createLinearGradient(0, H * .3, W, -H * .3); [[0, '138,112,214'], [.38, '84,146,214'], [.62, '72,170,168'], [.84, '112,172,118'], [1, '196,156,92']].forEach(([p, q]) => g.addColorStop(p, `rgba(${q},.15)`)); x.strokeStyle = g; } waves(x, W, H, D, rng(T.seed + 7)); lap('底线');
      if (G && kind !== 'clean') road(x, W, H, D, k, G, C, T, ink, kind !== 'full'); lap('路线'); if (kind === 'map') return c;
      if (kind === 'clean') { marks(x, W, H, D, () => 0); return c; }
      { const q = cv(W * k, H * k), y = q.getContext('2d'), g = y.createLinearGradient(0, H * .66, 0, H * .82); y.scale(k, k); rose(y, {n: ROSE.n, x: ROSE.x * W, y: ROSE.y * H, r0: ROSE.r0 * W, R: ROSE.R * W}, W, D); /* 到机读码那一行前淡掉 */ y.globalCompositeOperation = 'destination-in'; g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); y.fillStyle = g; y.fillRect(0, 0, W, H); x.drawImage(q, 0, 0, W, H); } lap('扭索');
      marks(x, W, H, D, near); lap('图标'); x.globalCompositeOperation = 'source-over'; /* 6 印：墨盖得住底下的线 */ onto(x, stamp(kind === 'wait' || !!BOOK2.ghost)); lap('印');
      seal20(x, W, H, T, D); words(x, W, H, T, ink, G ? (len / 1000).toFixed(1) : T.km); code(x, W, H, T, ink, len); lap('字'); return c; };
    const c = sheet('full'); let more = null; if (film) { more = {}; for (const n of ['map', 'wait', 'clean']) { await beat(); more[n] = sheet(n); } } await beat(); t0 = performance.now();
    const cards = ps.map((im, i) => ({c: print(W, k, im, SHOT[i]), x: SHOT[i].x * W, y: SHOT[i].y * W, w: SHOT[i].w * W, h: SHOT[i].q * W, r: SHOT[i].r * Math.PI / 180, print: 1})); pets.filter(Boolean).forEach(p => cards.push({c: p.c, x: Math.min(p.q.x * W, W - p.q.w * .5), y: Math.min(p.q.y * W, -p.q.w * .64), w: p.w, h: p.h, r: p.r * Math.PI / 180})); if (pets.length) STICK.free(); lap('照片');
    /* 光扫过去时会亮起彩色的线：扭索和底线，白线黑底 */ const foil = cv(W * k * .75, H * 2 * k * .75), q = foil.getContext('2d'); q.fillRect(0, 0, foil.width, foil.height); q.setTransform(k * .75, 0, 0, k * .75, 0, H * k * .75); q.strokeStyle = 'rgba(255,0,0,.42)'; waves(q, W, H, D, rng(T.seed + 7)); rose(q, {n: ROSE.n, x: ROSE.x * W, y: ROSE.y * H, r0: ROSE.r0 * W, R: ROSE.R * W, ink: 'rgba(255,0,0,.8)'}, W, D); /* 绿色那层是印：刚盖上去的墨是湿的，光要认得出哪儿有墨 */ if (film) { const m = stamp(false), y = m.getContext('2d'); y.setTransform(1, 0, 0, 1, 0, 0); y.globalAlpha = 1; y.globalCompositeOperation = 'source-in'; y.fillStyle = '#0f0'; y.fillRect(0, 0, m.width, m.height); q.globalCompositeOperation = 'lighter'; onto(q, m); } lap('闪线');
    return {sheet: c, more, len, G, foil, desk, tone, ink, cards, credit: G ? (/「(.+?)」/.exec((G._ || {})['来源'] || '') || [, (G._ || {})['来源'] || ''])[1] : '', Z, ms}; }

  /* ---------- 一本真的护照：两片硬壳绕着中缝合上、翻开 ----------
     每片自己的坐标：x 从左到右（正中是 0），v 离中缝多远，h 离纸面多高（纸面是 0，朝着看的人）。下片不动，上片绕中缝转 uF 度。
     灯在左上；影子往右下落 */
  const VS = `precision highp float;attribute vec3 aP;attribute vec3 aN;attribute vec2 aU;uniform mat3 uM;uniform vec4 uV;uniform vec2 uC;uniform vec3 uF;uniform vec3 uD;uniform vec3 uTr;uniform vec4 uLf;varying vec3 vP;varying vec3 vN;varying vec2 vU;varying vec2 vL;
  vec3 fold(vec3 p){return uF.x>0.?p:vec3(p.x,-p.y*uF.y+p.z*uF.z,p.y*uF.z+p.z*uF.y);}
    /* uLf：翻过去的那一张。从中缝长出来的一段圆弧：起头的角度、弯多少、是不是它；uTr：转完以后再挪 */
  void main(){vec3 a=aP+uD;a.z*=1.-uLf.w;if(uLf.z>.5){float k=uLf.y,t=uLf.x,A=t+k*a.y,s=sin(A),c=cos(A);vec2 q=abs(k)<1e-5?vec2(cos(t),sin(t))*a.y:vec2(s-sin(t),cos(t)-c)/k;vP=vec3(a.x,q.x-a.z*s,q.y+a.z*c);vN=uM*vec3(aN.x,aN.y*c-aN.z*s,aN.y*s+aN.z*c);}else{vP=fold(a);vN=uM*fold(aN);}vU=aU;vL=vec2(aP.x,aP.y*uF.x);vec3 p=(uM*vP-uTr)*uV.w;float w=1.-p.z/uV.z;gl_Position=vec4((p.x+uC.x*w)/uV.x,-(p.y+uC.y*w)/uV.y,0.,w);}`;
  const LIB = `#extension GL_OES_standard_derivatives:enable
  precision highp float;varying vec3 vP;varying vec3 vN;varying vec2 vU;varying vec2 vL;uniform sampler2D uT;uniform vec4 uB;uniform vec4 uA[2];uniform vec2 uQ[2];uniform vec4 uO;uniform vec4 uW;uniform vec2 uZ;uniform vec4 uK;uniform vec2 uH[2];
  /* uB 半宽 页高 壳边 圆角；uA 照片的中心和半宽高，uQ 照片的 cos sin；uO 上片的 cos sin、翻开了多少、上片在不在下页上面投影；uW 高光的位置 强弱 虹彩强弱，再加扫过去的那道光走到哪；uH 每张照片离纸多高、在不在 */
  const vec3 L=vec3(-.460,-.620,.636);
  float erf(float x){float s=x<0.?-1.:1.;x=abs(x);float d=1.+x*(.278393+x*(.230389+x*(.000972+x*.078108)));d*=d;return s*(1.-1./(d*d));}
  float span(float x,float h,float s){return .5*(erf((x+h)/s)-erf((x-h)/s));}
  float rr(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
  float cover(float d){float w=max(length(vec2(dFdx(d),dFdy(d))),1e-4);return clamp(.5-d/w,0.,1.);}
  vec4 four(sampler2D t,vec2 u){vec2 a=dFdx(u)*.25,b=dFdy(u)*.25;return .25*(texture2D(t,u+a*.5+b*1.5)+texture2D(t,u-a*.5-b*1.5)+texture2D(t,u+a*1.5-b*.5)+texture2D(t,u-a*1.5+b*.5));}
  /* 照片的影子：掉得远，边很软，一直落到中缝上 */
  float cards(vec2 p){float W=uB.x*2.,k=0.;for(int i=0;i<2;i++){vec4 a=uA[i];if(a.z<=0.||uH[i].y<=0.)continue;vec2 q=uQ[i];float s=0.,up=uH[i].x;for(int j=0;j<3;j++){float f=float(j);vec2 o=j==0?vec2(.042,.096):j==1?vec2(.030,.042):vec2(.005,.007);float r=j==0?.088:j==1?.046:.011,m=j==0?.60:j==1?.42:.24;o=o*(1.+up*1.5)+vec2(.12,.16)*up;r+=up*.10;m*=uH[i].y*(1.-.55*up)*(j==2?1.-min(1.,up*6.):1.);vec2 l=p-a.xy-o*W;l=vec2(l.x*q.x+l.y*q.y,-l.x*q.y+l.y*q.x);s=1.-(1.-s)*(1.-m*span(l.x,a.z,r*W)*span(l.y,a.w,r*W));}k=1.-(1.-k)*(1.-s);}return k*uO.z;}
  /* 上片整块的影子落在离它 d 的平面上 */
  float slab(vec2 p,float d,float s0){float e=-uO.x+.97*uO.y;e=abs(e)<.03?(e<0.?-.03:.03):e;float h=uB.y+uB.z,v=(p.y-.97*d)/e,z=clamp(v,0.,h)*uO.y+d,s=s0+z*.075;return span(p.x-.40*z,uB.x+uB.z,s)*span(v-h*.5,h*.5,s/abs(e));}
  /* 一片宽而软的高光斜着压过两页；角度变，它就走 */
  float band(vec2 l,vec3 n){return (l.x*.62+l.y*.78)/(uB.x*2.)+n.y*1.7-n.x*.5+uW.x;}
  /* 扫过去的那道光：斜的，边很软 */
  float flash(vec2 l){return (l.x*.70+l.y*.72)/(uB.x*2.)+uW.w;}
  vec3 rain(float s){return .5+.5*cos(6.2832*(s*1.05+vec3(0.,.33,.67)));}`;
  const FS = {
    desk: LIB + `void main(){vec3 c=texture2D(uT,vec2(gl_FragCoord.x/uZ.x,1.-gl_FragCoord.y/uZ.y)).rgb;float W=uB.x*2.,h=uB.y+uB.z,d=.072*W;vec2 p=vP.xy;float a=span(p.x-.022*W,uB.x+uB.z,.026*W)*span(p.y-h*.5-d,h*.5,.026*W),b=slab(p,d,.024*W),t=span(p.x-.006*W,uB.x+uB.z,.012*W)*span(p.y-h*.5-.014*W,h*.5,.012*W);float k=1.-(1.-.50*a)*(1.-.50*b*(1.-a))*(1.-.35*t);c*=mix(vec3(1.),vec3(.20,.10,.22),k);c=mix(c,vec3(.02),uDk);gl_FragColor=vec4(c,1.);}`.replace('void main','uniform float uDk;void main'),
    /* 硬壳：里面只露窄窄一圈 */
    plate: LIB + `void main(){float d=rr(vL,uB.xy+uB.z,uB.w+uB.z),a=cover(d);vec2 l=vL-L.xy*2.;float e=smoothstep(-2.4,-.4,d),q=dot(normalize(vL-clamp(vL,-uB.xy+uB.w,uB.xy-uB.w)+1e-4),normalize(L.xy));vec3 c=vec3(.090,.026,.135)+vec3(.30,.22,.44)*e*max(q,0.);c*=1.-.55*cards(vL);gl_FragColor=vec4(c*a,a);}`,
    /* 封面：线自己发亮，光扫过去更亮 */
    front: LIB + `void main(){float d=rr(vL,uB.xy+uB.z,uB.w+uB.z),a=cover(d);vec3 c=four(uT,vU).rgb;float s=band(vec2(vL.x,abs(vL.y)-uB.y*.5),-vN),g=exp(-s*s/.028),l=max(c.r,max(c.g,c.b));c*=1.+l*(.35+2.1*g);c+=mix(vec3(.24,.16,.40),rain(s*1.6)*.42,.5)*g*(.20+l*.7);float lit=clamp(dot(normalize(-vN),L)/.62,.45,1.15);c*=lit;c+=vec3(.42,.34,.62)*smoothstep(-2.,-.5,d)*.5;gl_FragColor=vec4(c*a,a);}`,
    side: LIB + `uniform vec3 uI;void main(){vec3 n=normalize(vN);float l=.50+.62*max(dot(n,L),0.)+.22*max(n.z,0.);vec3 c=uI*l;if(uI.x>.5)c*=.88+.12*step(.5,fract(vU.y*5.));else c+=vec3(.20,.15,.32)*smoothstep(.72,1.,1.-vU.y);gl_FragColor=vec4(c,1.);}`,
    under: LIB + `void main(){float d=rr(vL,uB.xy-.6,uB.w),a=cover(d);gl_FragColor=vec4(vec3(.66,.64,.76)*a,a);}`,
    page: LIB + `void main(){float W=uB.x*2.,d=rr(vL,uB.xy,uB.w),a=cover(d),y=abs(vL.y)/W;if(uWt.z*(gl_FrontFacing?1.:-1.)<0.)discard;vec2 pu=vec2(vL.x/W+.5,vL.y/(uB.y*2.)+.5);vec3 c=four(uT,pu).rgb,n=normalize(vN);if(uWt.w>.5)n=-n;vec4 pl=vec4(0.);if(uPa.x>0.){pl=plate(vL);c=mix(c,mix(c,vec3(.93,.92,.95),.35)*clamp(pl.rgb/vec3(.90,.855,.745),0.,1.08),pl.a);}
      float lam=clamp(dot(n,L),0.,1.)/uK.x;c*=mix(1.,min(lam,1.25),.62);c*=1.-.30*exp(-y/.007)-.10*exp(-y/.034);
      float s=band(vL,n),g=exp(-s*s/.050);c*=mix(vec3(1.),.86+.28*rain(s),uW.z);c*=.975;/* 纸是亮的，墨是哑的 */float pa=smoothstep(.42,.84,dot(c,vec3(.3,.5,.2)));c+=(vec3(1.03,1.02,1.)-c)*g*uW.y*(.16+1.05*pa);
      {float f=flash(vL),e=exp(-f*f/.016),w=exp(-f*f/.045),m=texture2D(uFo,vec2(vL.x/W+.5,vL.y/(uB.y*2.)+.5)).r;float ink=smoothstep(.40,.62,dot(c,vec3(.3,.5,.2)));c*=1.-.13*uK.y*(1.-w);c+=(1.05-c)*e*.72*pa;vec3 hu=rain(f*1.5+vL.x/W*.5+.55);hu=vec3(.10,.08,.16)+hu*vec3(.86,.72,.92);c=mix(c,hu,clamp(m*1.25*w,0.,.74)*ink);c*=mix(vec3(1.),.92+.15*hu,w*.6);}
      /* 湿墨：边上鼓起来一点，亮；中间一片反光慢慢退 */if(uWt.x>0.){float h=1./640.,m=texture2D(uFo,pu).g,gx=texture2D(uFo,pu+vec2(h,0.)).g-texture2D(uFo,pu-vec2(h,0.)).g,gy=texture2D(uFo,pu+vec2(0.,h*.8)).g-texture2D(uFo,pu-vec2(0.,h*.8)).g;float ed=max(0.,-(gx*L.x+gy*L.y)),bl=ns(vL*.11+3.);float dry=smoothstep(uWt.x-.25,uWt.x+.12,bl*.7+.15);float wt=uWt.x*m*(1.-dry*.8);float q=(vL.x*.6+vL.y*.8)/W-.62,sh=exp(-q*q*26.);c*=1.-.34*wt;c+=vec3(.80,.86,1.)*wt*(ed*1.1+sh*(.10+.62*smoothstep(.35,.8,bl)));}
      float k=cards(vL);if(uF_low>.5){float q=slab(vP.xy,0.,1.5)*uO.w;k=1.-(1.-k)*(1.-.56*q);}c*=mix(vec3(1.),vec3(.34,.31,.52),k*.86);
      c*=1.-.06*smoothstep(-1.6,0.,d);c+=.05*smoothstep(-1.8,-.4,d)*step(vL.x+vL.y,0.);c*=uWt.y>0.?uWt.y:1.;c=mix(c,pl.rgb,pl.a*(1.-uPa.y));/* 叠上去的那一张：整张慢慢显，或者从印章底下往外洇开 */if(uOv.x>0.){a*=uOv.x;if(uOv.w>0.){float r=distance(vL,uOv.yz)+(ns(vL*.32)-.5)*5.;a*=1.-smoothstep(uOv.w-5.,uOv.w,r);}}gl_FragColor=vec4(c*a,a);}`.replace('void main', 'uniform vec4 uOv;uniform float uF_low;uniform sampler2D uFo;uniform sampler2D uPl;uniform vec4 uPa;uniform vec4 uPf;uniform mat3 uPc;uniform vec3 uPe;uniform vec4 uPv;uniform vec4 uWt;' + `
    float hs(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+1.),f.x),f.y);}
    /* 结尾那张地图：页上的一点 → 米 → 那台镜头里的位置。uPa：在不在、有没有落进纸里、边毛不毛 */
    vec4 plate(vec2 l){vec3 d=vec3((l.x-uPf.x)/uPf.z,(uPf.y-l.y)/uPf.z,0.)-uPe;vec3 q=d*uPc;vec2 u=vec2(q.x/q.z,-q.y/q.z)*.5+.5;float e=min(u.x,1.-u.x),m=smoothstep(-.001,.004+.02*uPa.z,e-(.012+.075*ns(l*.05)+.03*ns(l*.21))*uPa.z)*step(uPv.x,u.y)*step(u.y,uPv.y);return vec4(texture2D(uPl,vec2(u.x,(u.y-uPv.x)/(uPv.y-uPv.x))).rgb,m*uPa.x);}
    void main`),
    card: LIB + `uniform float uI1;uniform float uA1;void main(){vec4 t=four(uT,vU);vec3 n=normalize(vN);float s=band(vL,n),g=exp(-s*s/.050),lam=clamp(dot(n,L),0.,1.)/uK.x;t.rgb*=mix(1.,min(lam,1.2),.45);t.rgb+=(t.a-t.rgb)*g*uI1;float f=flash(vL);t.rgb+=(t.a-t.rgb)*exp(-f*f/.016)*.34;gl_FragColor=t*uA1;}`};

  /* 网格。x、v、h → 每点一个法线，自己量 */
  const RAD = Math.PI / 180, bump = (W, H) => { const f = (x, v) => { let h = -6 * Math.exp(-v / 12); for (const [s, k] of [[-1, 3.5], [1, 8]]) { const d = Math.hypot(x - s * W / 2, v - H), u = cl(1 - d / (W * .2)); h += k * u * u; } return h; }; return f; };
  function gridOf(nu, nv, at, uv) { const A = new Float32Array((nu + 1) * (nv + 1) * 8), I = new Uint16Array(nu * nv * 6), e = .5; let k = 0, q = 0; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, w = j / nv, p = at(u, w), a = at(u + 1e-3, w), b = at(u, w + 1e-3), ax = a[0] - p[0], ay = a[1] - p[1], az = a[2] - p[2], bx = b[0] - p[0], by = b[1] - p[1], bz = b[2] - p[2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = Math.hypot(x, y, z) * (z < 0 ? -1 : 1) || 1, t = uv(u, w); A.set([p[0], p[1], p[2], x / l, y / l, z / l, t[0], t[1]], k); k += 8; }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; I.set([a, b, a + 1, a + 1, b, b + 1], q); q += 6; } return {A, I}; }
  /* 一片的侧面：沿着外沿走一圈，从 h0 到 h1 */
  function rimOf(w, h, r, h0, h1) { const P = [[-w, 0, -1, 0], [-w, h - r, -1, 0]]; for (let i = 1; i <= 8; i++) { const t = i / 8 * TAU / 4; P.push([-w + r - Math.cos(t) * r, h - r + Math.sin(t) * r, -Math.cos(t), Math.sin(t)]); } for (let i = 0; i <= 8; i++) { const t = i / 8 * TAU / 4; P.push([w - r + Math.sin(t) * r, h - r + Math.cos(t) * r, Math.sin(t), Math.cos(t)]); } P.push([w, 0, 1, 0]); const A = [], I = []; P.forEach(([x, v, a, b], i) => { A.push(x, v, h0, a, b, 0, i, 0, x, v, h1, a, b, 0, i, 1); if (i) { const q = i * 2 - 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }); return {A: new Float32Array(A), I: new Uint16Array(I)}; }

  function engine(c, B) { const g = c.getContext('webgl', {alpha: false, antialias: true, depth: false, premultipliedAlpha: true, preserveDrawingBuffer: true}); if (!g) return null; g.getExtension('OES_standard_derivatives'); const {W, H, E} = B.Z, P = {};
    const sh = (k, s) => { const o = g.createShader(k); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) console.error('book ' + g.getShaderInfoLog(o)); return o; }, vs = sh(g.VERTEX_SHADER, (B.X || 0).vs || VS);
    const FZ = {...FS, ...(B.X || 0).fs}; for (const k in FZ) { const p = g.createProgram(); g.attachShader(p, vs); g.attachShader(p, sh(g.FRAGMENT_SHADER, FZ[k])); ['aP', 'aN', 'aU'].forEach((a, i) => g.bindAttribLocation(p, i, a)); g.linkProgram(p); const u = {}; for (let i = 0, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i < n; i++) { const q = g.getActiveUniform(p, i); u[q.name.replace('[0]', '')] = [g.getUniformLocation(p, q.name), q.type]; } P[k] = {p, u}; if (u.uFo) { g.useProgram(p); g.uniform1i(u.uFo[0], 1); u.uPl && g.uniform1i(u.uPl[0], 2); } }
    const tex = s => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, s); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); return t; };
    const put = ({A, I}) => { const m = {v: g.createBuffer(), i: g.createBuffer(), n: I.length}; g.bindBuffer(g.ARRAY_BUFFER, m.v); g.bufferData(g.ARRAY_BUFFER, A, g.STATIC_DRAW); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, m.i); g.bufferData(g.ELEMENT_ARRAY_BUFFER, I, g.STATIC_DRAW); return m; };
    const draw = (k, m, u, t) => { const q = P[k]; g.useProgram(q.p); for (const n in u) { const l = q.u[n]; if (!l) continue; const v = u[n]; l[1] === g.FLOAT ? g.uniform1f(l[0], v) : l[1] === g.FLOAT_VEC2 ? g.uniform2fv(l[0], v) : l[1] === g.FLOAT_VEC3 ? g.uniform3fv(l[0], v) : l[1] === g.FLOAT_VEC4 ? g.uniform4fv(l[0], v) : g.uniformMatrix3fv(l[0], false, v); } if (t) g.bindTexture(g.TEXTURE_2D, t); g.bindBuffer(g.ARRAY_BUFFER, m.v); [[3, 0], [3, 12], [2, 24]].forEach(([n, o], i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, 32, o); }); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, m.i); g.drawElements(g.TRIANGLES, m.n, g.UNSIGNED_SHORT, 0); };
    /* 厚：纸 8，壳 5 */ const TP = 8, TC = 5, r = W * .03, f = bump(W, H), flat = (w, v0, v1, h) => put(gridOf(1, 1, (a, b) => [(a - .5) * w, mx(v0, v1, b), h], (a, b) => [a, b])), M = {desk: flat(W * 9, -W * 6, W * 6, -TP - TC), page: put(gridOf(28, 44, (a, b) => { const x = (a - .5) * W, v = Math.pow(b, 1.8) * H - 1.4 * (1 - b); return [x, v, f(x, Math.max(0, v))]; }, (a, b) => [a, b])), under: flat(W, 0, H, 0), plate: flat(W + E * 2, 0, H + E, -TP), front: flat(W + E * 2, 0, H + E, -TP - TC), spine: flat(W + E * 2 - 1, -7, 7, -TP - 1), block: put(rimOf(W / 2, H, r, 0, -TP)), shell: put(rimOf(W / 2 + E, H + E, r + E, -TP, -TP - TC))}; B.X && B.X.mesh && B.X.mesh(M, put, gridOf, {W, H, E, r, TP, TC});
    /* 照片只有上边贴着纸，下边自己翘开一点 */
    const cards = B.cards.map(q => ({...q, t: tex(q.c), m: put(gridOf(6, 10, (a, b) => { const x = (a - .5) * q.w, y = (b - .5) * q.h, co = Math.cos(q.r), si = Math.sin(q.r); return [q.x - W / 2 + x * co - y * si, -(q.y + x * si + y * co), q.print ? 1.5 + 5 * b * b + 2.5 * (a - .5) * (a - .5) * 4 * b : 6]; }, (a, b) => [a, b]))}));
    { const t = tex(B.foil); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, t); g.activeTexture(g.TEXTURE0); }
    return {g, draw, M, cards, W, H, put, sheet: tex(B.sheet), more: B.more && Object.fromEntries(Object.entries(B.more).map(([n, c]) => [n, tex(c)])), unit(n, c) { const t = tex(c); g.activeTexture(g.TEXTURE0 + n); g.bindTexture(g.TEXTURE_2D, t); g.activeTexture(g.TEXTURE0); return t; }, desk: tex(B.desk), front: null, tex, TP, TC, off() { const e = g.getExtension('WEBGL_lose_context'); e && e.loseContext(); }}; }

  /* 看的角度：上边往后倒，右边和下边露出厚度。q 是翻开了多少（0 合着，1 摊开） */
  const LIFT_ = 7, eye = 1250;
  function pose(q, a, Z) { const t = mx(24, 19, q) * RAD, y = mx(6, 3.2, q) * RAD, z = mx(-4.5, -.6, q) * RAD, [ct, st, cy, sy, cz, sz] = [Math.cos(t), Math.sin(t), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
    const mul = (A, B) => A.map((r, i) => B[0].map((_, j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j])), R = mul([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], mul([[1, 0, 0], [0, ct, -st], [0, st, ct]], [[cy, 0, -sy], [0, 1, 0], [sy, 0, cy]])); return {R, M: new Float32Array([0, 1, 2].flatMap(j => [R[0][j], R[1][j], R[2][j]])), go: (p, s) => { const v = R.map(r => (r[0] * p[0] + r[1] * p[1] + r[2] * p[2]) * s), w = 1 - v[2] / eye; return [v[0] / w, v[1] / w]; }}; }
  const foldP = (x, v, h, a) => [x, -v * Math.cos(a) + h * Math.sin(a), v * Math.sin(a) + h * Math.cos(a)];
  /* 摊开时：左右占满 95.5%，照片的上沿停在标题下面；合着时：摆在屏幕正中偏上 */
  function fit(Z, foot = 0) { const {W, H, E, sw, sh, head, small} = Z, w = W / 2 + E, h = H + E, A = LIFT_ * RAD, box = (P, pts, s) => { const q = pts.map(p => P.go(p, s)), X = q.map(p => p[0]), Y = q.map(p => p[1]); return [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)]; };
    const P1 = pose(1, A, Z), low = [[-w, h, -13], [w, h, -13], [w, 0, -13], [-w, 0, -13]], up = [foldP(-w, h, 0, A), foldP(w, h, 0, A)], ph_ = [foldP(-W * .46, W * .67, 2, A), foldP(W * .46, W * .67, 2, A)]; let s = 1, b = box(P1, [...low, ...up], 1); s = Math.min(sw * .955 / (b[1] - b[0]), (sh - head - 66 - (small ? 34 : 60)) / (b[3] - box(P1, ph_, 1)[2]), foot ? (sh - foot - head - (small ? 42 : 86)) / (b[3] - box(P1, ph_, 1)[2]) : 9); /* foot：底下有按钮时给它留多高 */ b = box(P1, [...low, ...up], s); const top = box(P1, ph_, s)[2], y0 = head + (small ? 2 : 46) + 40, room = Math.max(0, sh - y0 - (b[3] - top) - 60) * .12;
    const P0 = pose(0, Math.PI, Z), b0 = box(P0, [...low, foldP(-w, h, -13, Math.PI), foldP(w, h, -13, Math.PI)], 1), s0 = sw * .84 / (b0[1] - b0[0]); return {s, s0, open: [-(b[0] + b[1]) / 2, y0 + room - top - sh / 2], shut: [-(b0[0] + b0[1]) / 2 * s0, -(b0[2] + b0[3]) / 2 * s0 - sh * .01], title: y0 + room - 20 - 26}; }

  /* o：q 翻开了多少、v 镜头（0 合着的样子，1 摊开的样子）、光、照片落到哪；下面这些只有整条结尾用：
     a 上片的角度（度）；cam 镜头自己给；mv 整本挪一挪 {x, y, k}；sheet、up 两页各用哪张纸；plate 地图落进来 [在不在, 落进纸里多少, 边多毛]；wet 墨多湿；leaf 翻过去的那一张 {t 角度, k 弯多少}；lay 清点的东西；dark 桌面暗多少；prints 照片和贴纸在不在 */
  const NIL = [0, 0, 0, 0];
  function shoot(E_, B, F, D, o) { const {g, draw, M} = E_, {W, H, E, sw, sh} = B.Z, q = o.q, a = o.a == null ? mx(180, LIFT_, q) * RAD : o.a * RAD, P = o.cam || pose(o.v, a, B.Z), ez = P.eye || eye, tr = P.tr || [0, 0, 0], ca = Math.cos(a), sa = Math.sin(a), L = [-.46, -.62, .636], n0 = P.R.map(r => r[2]), pr = B.cards.filter(c => c.print), uA = new Float32Array(8), uQ = new Float32Array(4), uH = new Float32Array([0, 1, 0, 1]), at_ = i => o.drop ? o.drop[i] || o.drop[2] : [0, 1]; pr.forEach((c, i) => { uA.set([c.x - W / 2, c.y, c.w / 2, c.h / 2], i * 4); uQ.set([Math.cos(c.r), Math.sin(c.r)], i * 2); uH.set(at_(i), i * 2); });
    g.viewport(0, 0, g.canvas.width, g.canvas.height); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.disable(g.DEPTH_TEST); g.disable(g.CULL_FACE);
    const mv = o.mv || {x: 0, y: 0, k: 1}, sc = (P.s || mx(F.s0, F.s, o.v)) * mv.k, u = {uM: P.M, uTr: tr, uV: [sw / 2, sh / 2, ez, sc], uC: P.c ? [P.c[0] + mv.x, P.c[1] + mv.y] : [mx(F.shut[0], F.open[0], o.v) + mv.x, mx(F.shut[1], F.open[1], o.v) + mv.y], uB: [W / 2, H, E, W * .03], uA, uQ, uO: [ca, sa, sm(.62, 1, q), 1 - sm(.93, 1, q)], uH, uW: [o.sweep, o.shine, o.rain, o.flash == null ? 9 : o.flash], uZ: [g.canvas.width, g.canvas.height], uK: [n0[0] * L[0] + n0[1] * L[1] + n0[2] * L[2], o.dim || 0, 0, 0], uD: [0, 0, 0], uLf: P.flat ? [0, 0, 0, P.flat] : NIL, uPa: o.plate ? [...o.plate, 0] : NIL, uWt: NIL, uOv: NIL, uDk: o.dark || 0, ...(E_.film || {}), ...(B.X && B.X.light(o, B))}, lo = {...u, uF: [1, 1, 0], uF_low: 1}, hi = {...u, uF: [-1, ca, sa], uF_low: 0}, {SH, PG} = B.X || {SH: [.115, .035, .17], PG: [.80, .78, .86]}, tx = n => n && E_.more ? E_.more[n] : E_.sheet;
    draw('desk', M.desk, {...lo, uLf: NIL}, E_.desk); const over_ = k => { if (o.over && o.over.a > 0) draw('page', M.page, {...k, uOv: [o.over.a, ...(o.over.at || [0, 0, 0])], uWt: [o.wet || 0, 0, 0, 0]}, tx(o.over.s)); }, half = (k, t, w) => { draw('side', M.shell, {...k, uI: SH}); draw('plate', M.plate, k); draw('side', M.block, {...k, uI: PG}); draw('under', M.under, k); draw('page', M.page, {...k, uWt: w || NIL}, t); }; draw('plate', M.spine, lo);
    /* 平放在页上的小东西。lift 是离纸多高 */ const bits = (k, up) => (o.lay || []).forEach(q => { if (q.up === up && q.on > 0 && q.m) draw('card', q.m, {...k, uD: [0, up ? -q.lift * .30 : -q.lift * .30, q.lift], uA1: q.on, uI1: 0}, q.t); }), Lf = o.leaf, leaf = () => { if (!Lf) return; const k = {...lo, uLf: [Lf.t * RAD, Lf.k, 1, 0], uF_low: 0, uA: new Float32Array(8), uO: [0, 0, 0, 0]}; draw('page', M.page, {...k, uF: [1, 1, 0], uWt: [0, 0, 1, 0]}, tx()); draw('page', M.page, {...k, uF: [-1, 1, 0], uWt: [0, 1, -1, 1]}, tx('clean')); };
    half(lo, tx(Lf ? 'clean' : o.sheet), [o.over && o.over.at ? 0 : o.wet || 0, Lf ? 1 - .34 * sm(150, 20, Lf.t) : 1, 0, 0]); if (!Lf) over_(lo); if (!Lf || Lf.t > 2) bits(lo, 0);
    /* 上片：看得见里面就先画壳再画纸；看得见封面就反过来 */ const c = foldP(0, H / 2, 0, a), n = [0, sa, ca], w = v => P.R.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]), wc = w(c).map((v, i) => (v - tr[i]) * sc), wn = w(n), inside = -wn[0] * wc[0] - wn[1] * wc[1] + wn[2] * (ez - wc[2]) > 0, cards = () => E_.cards.forEach((q, i) => { const [up, on] = at_(q.print ? i : 2), e = B.X && B.X.card(q, i, o, hi, B); if (on > 0 && e !== null) draw('card', q.m, {...hi, uD: [0, -up * W * .20, up * 260], uA1: on, uI1: q.print ? o.shine * .34 : o.shine * .12, ...e}, q.t); });
    const cover = () => { if (!E_.front) E_.front = E_.tex((B.X || {front}).front(W, H, E, B.Z.k, D, B.T, rng(B.T.seed + 3))); draw('front', M.front, hi, E_.front); };
    if (inside) { half(hi, tx(o.sheet)); if (o.curl > 0) cover(); if (o.over && !o.over.at) over_(hi); cards(); leaf(); if (Lf) bits(hi, 1); } else { cards(); draw('side', M.block, {...hi, uI: PG}); draw('side', M.shell, {...hi, uI: SH}); cover(); } }

  /* 翻开。光一来就扫过封面，同时往上翻（.12 秒起，约 .9 秒，先慢后快再轻轻落平）；照片一张接一张落到纸上，贴纸最后；
     一道亮带从左上走到右下，约 .9 秒，过到哪里花和底线就亮起彩色；走完停在静图的样子。t 是毫秒，同一个 t 画出来一模一样 */
  const REST = {q: 1, v: 1, sweep: .36, shine: .34, rain: .15, flash: 9}, LONG = 2900, OPEN = [120, 1080], DROP = [960, 1110, 1300], FLASH = [1500, 2450];
  /* 落：越落越快，碰到纸轻轻弹一下。给出离纸多高（0～1）和看不看得见 */
  const fall = u => [u <= 0 ? 1 : u < .66 ? 1 - (u / .66) ** 2 : u < 1 ? .05 * 4 * (u - .66) / .34 * (1 - (u - .66) / .34) : 0, sm(0, .16, u)];
  /* 翻：慢慢揭起来，中间快，落平前收住 */
  const lift = u => { u = cl(u); return u < .5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 2.6) / 2; };
  const at = t => { const q = lift((t - OPEN[0]) / (OPEN[1] - OPEN[0])), v = sm(0, 1, (t - 40) / 1060), k = sm(0, 1, (t - 1050) / 1250), drop = DROP.map(a => fall((t - a) / 340)), f = cl((t - FLASH[0]) / (FLASH[1] - FLASH[0]));
    return t < 620 ? {q, v, drop, sweep: mx(1.35, -.1, cl(t / 620)), shine: .30, rain: .3} : {q, v, drop, sweep: mx(.95, REST.sweep, k), shine: mx(.5, REST.shine, k), rain: mx(.45, REST.rain, k), flash: f > 0 && f < 1 ? mx(.98, -.98, f) : 9, dim: Math.min(1, 4 * f * (1 - f))}; };

  /* 钩子：BOOK2.look[T.look] 登记了就用它画（末世、星尘、城市各一个文件），没有就是纸本。它给 paint 纸和印的东西、fs 换掉的着色器、light 每帧的灯、card 每张贴上去的怎么动、front 封面、SH PG 壳和纸边的颜色、at REST LONG 时间表、over 盖在最上面的一层；软封皮再给 vs 会弯的顶点、mesh 分得细的网格，o.curl 大于 0 时封面那一面也画；能用的画法都在 KIT 里 */
  const own = T => BOOK2.look[T.look], KIT = {TAU, RAD, SANS, LEFT, ROSE, SEAL, SHOT, HEX, LIB, FS, cl, mx, sm, cv, css, field, smooth, fat, hei, die, paw, names, rolls, words, code, lines, walked, print, pick, sticker, foldP, pose, VS};
  /* 上一屏先备好。同一趟只做一次，留最近两趟 */
  const baked = new Map();
  function prep(T, film) { const Z = size(), key = [T.id, T.look, T.pal, T.cover, T.date, names(T), T.stops.length, T.km, (T.dice || []).map(d => d.v), (T.photos || []).length, Z.sw, Z.sh, Z.D, !!film, BOOK2.bare, BOOK2.ghost, PETS.map(q => q.on + q.src)].join('|'); if (!baked.has(key)) { if (baked.size > 1) baked.delete(baked.keys().next().value); const X = own(T), p = (X ? X.paint(T, Z, KIT, film) : paint(T, Z, film)).then(B => (B.T = T, B.X = X, B)); baked.set(key, p); p.catch(() => baked.delete(key)); } return baked.get(key); }

  let cur = null; const kill = () => { if (!cur) return; cur.dead = 1; cancelAnimationFrame(cur.raf); removeEventListener('keydown', cur.key, true); cur.E && cur.E.off(); cur = null; };
  /* o.play：从合着翻开；不传就直接是摊开的样子。减弱动态时也直接摊开 */
  async function open(T, o = {}) { kill(); clearLayers(); setLook(S.fam, S.pal); ph().classList.remove('light-sb'); const s = screen('bk-scr'), me = cur = {s, T}, Z = size(); DESK.tone(T).then(t => { s.style.background = css(t.rgb); }); s._cleanup = () => { if (cur === me) kill(); };
    me.leave = () => { if (me.out) return; me.out = 1; o.back && o.back(); }; me.key = e => { if (e.key === 'Escape' && o.back) { e.preventDefault(); me.leave(); } }; addEventListener('keydown', me.key, true); let x0 = null; s.addEventListener('pointerdown', e => { if (o.back && e.clientX - s.getBoundingClientRect().left < 22) x0 = e.clientX; }); s.addEventListener('pointermove', e => { if (x0 != null && e.clientX - x0 > 56) { x0 = null; me.leave(); } }); ['pointerup', 'pointercancel'].forEach(n => s.addEventListener(n, () => { x0 = null; }));
    if (o.play && !DICE.still() && !own(T)) { const b = await film(T, {lite: 1, live: 1}); if (me.dead) return b.free(); me.E = {off: b.free}; b.mount(s); me.frame = b.play; me.long = LAST + 1700; const t1 = performance.now(), run = () => { if (me.dead) return; const t = Math.min(me.long, performance.now() - t1); b.play(t); if (t < me.long) me.raf = requestAnimationFrame(run); }; run(); me.ready = 1; return me; }
    const B = await prep(T); if (me.dead) return; me.bake = B.ms; const F = fit(Z), d = T.date.split('.'), c = cv(Z.sw * Z.D, Z.sh * Z.D), hd = document.createElement('h1'); c.className = 'bk-gl'; hd.className = 'bk-n'; hd.innerHTML = '<b data-noink></b><b data-noink></b>'; hd.dataset.noink = ''; /* 自动补对比度的看不见画布底色，会把白字改黑 */ hd.children[0].textContent = place(T); hd.children[1].textContent = `${+d[1]}月${+d[2]}日`; hd.style.top = F.title + 'px'; s.append(c, hd); if (B.credit) { const p = document.createElement('p'); p.className = 'bk-o'; p.dataset.noink = ''; p.textContent = B.credit; s.append(p); }
    const t0 = performance.now(), E_ = me.E = engine(c, B); if (!E_) return; const X = B.X || {at, REST, LONG}, LG = X.LONG; me.frame = t => { shoot(E_, B, F, Z.D, t == null ? X.REST : X.at(t)); X.over && X.over(me, t, B, F); }; me.long = LG; if (o.play && !DICE.still()) { const t1 = performance.now(), run = () => { if (me.dead) return; const t = Math.min(LG, performance.now() - t1); me.frame(t); if (t < LG) me.raf = requestAnimationFrame(run); }; run(); } else me.frame(); me.first = Math.round(performance.now() - t0); me.ready = 1; return me; }
  /* ---------- 整条结尾里的那一本 ----------
     map 走完停下来的那一帧，就是这里的第一帧：同一台镜头、同一张图，镜头接着往后退，看见它原来是护照里的一页；
     书合上，落在桌上，把图压进纸里；再翻开，线已经印在那儿，照片和贴纸落上去。盖印、清点、收回票夹都是这一本，一直是同一块画布。
     film(T, 这一趟的公用东西) → {mount(r), pass(t), press(t), tally(t), home(t)}，都是 t 的纯函数 */
  async function span(T) { const G = await lines(T), {W, H} = size(); if (!G) return {n: [650, -700], ink: INK}; const f = ((own(T) || 0).lay || lay)(G, W, H); return {n: [(f.y + H) / f.k, (f.y - H) / f.k], ink: T.look === 'paper' ? INK : null}; }
  const mul3 = (A, B) => A.map(r => B[0].map((_, j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j])), flip3 = A => A[0].map((_, j) => A.map(r => r[j]));
  /* 从一个朝向转到另一个：绕一根轴匀着转 */
  function spin(A, B, u) { const Q = mul3(B, flip3(A)), c = cl((Q[0][0] + Q[1][1] + Q[2][2] - 1) / 2, -1, 1), w = Math.acos(c) * u; let v = [Q[2][1] - Q[1][2], Q[0][2] - Q[2][0], Q[1][0] - Q[0][1]], l = Math.hypot(...v); if (l < 1e-5) { if (c > 0) return A; v = [0, 0, 1]; l = 1; } const [x, y, z] = v.map(q => q / l), s = Math.sin(w), k = Math.cos(w), t = 1 - k; return mul3([[k + x * x * t, x * y * t - z * s, x * z * t + y * s], [y * x * t + z * s, k + y * y * t, y * z * t - x * s], [z * x * t - y * s, z * y * t + x * s, k + z * z * t]], A); }
  /* 收回票夹：几点合上、几点退走、票几点升上来、几点看不见书、章几点落在票上、旁边几张几点进来（毫秒） */
  const HOME = {shut: 600, go: [900, 1420], rise: [980, 1700], gone: 1720, hit: 2120, side: [2380, 2760], end: 2800}, THUD = {paper: [.9, .7, [26, 30, 12]], stardust: [.8, .7, [22, 30, 10]]}; /* 声音和震动照各自盖章那一下 */
  async function film(T, ctx) {
    const {seg, mix, E} = FIN, B = await prep(T, 1), Z = B.Z, F = fit(Z, 96), {W, H, sw, sh, D} = Z, root = document.createElement('div'), c = cv(sw * D, sh * D), hd = document.createElement('h1'), d = T.date.split('.'), rm = ctx.rm; root.className = 'bk-f'; c.className = 'bk-gl'; hd.className = 'bk-n'; hd.dataset.noink = ''; hd.style.top = F.title + 'px'; root.append(c, hd); const cr = document.createElement('p'); cr.className = 'bk-o'; cr.dataset.noink = ''; cr.textContent = B.credit; root.append(cr);
    const X = engine(c, B); if (!X) return {mount(r) { r.append(root); }, pass() {}, press() {}, tally() {}, home() {}};
    const head = a => { const k = a.join('|'); if (hd._k === k) return; hd._k = k; hd.replaceChildren(...a.map(t => { const b = document.createElement('b'); b.dataset.noink = ''; b.textContent = t; return b; })); }, name = [place(T), `${+d[1]}月${+d[2]}日`]; head(name);
    /* 清点的东西：每样一张图，平放在后一页上 */
    const bag = ctx.lite ? {list: [], ready: 0, title: () => T.name} : TALLY.fill(T, {w: W, h: H, rm, flat: 1, ink: B.ink}); await bag.ready; B.X && B.X.bag && await B.X.bag(bag, B); const things = bag.list.filter(q => q.c).map(q => { const w = q.w + q.pad * 2, h = q.h + q.pad * 2, r = q.rot * RAD, co = Math.cos(r), si = Math.sin(r), X0 = q.x + q.w / 2 - W / 2, Y0 = q.up ? H - q.y - q.h / 2 : q.y + q.h / 2; return {up: q.up ? 1 : 0, at: q.at, t: X.tex(q.c), m: X.put(gridOf(1, 1, (a, b) => { const x = (a - .5) * w, y = (b - .5) * h; return [X0 + x * co - y * si, q.up ? Y0 - (x * si + y * co) : Y0 + x * si + y * co, 1.2]; }, (a, b) => [a, b])), on: 0, lift: 0}; });
    /* 地图停下来那一帧的镜头，换成这边的说法 */
    let cam0 = null, pet = null, again = () => {}; const m = ctx.map; if (m && m.P && B.G && !rm) { const p = m.plate(), q = p.m, f = ((B.X || 0).lay || lay)(B.G, W, H), Fo = W0() * p.z * p.a / 2 / q.tv, D0 = -q.eye[2] / q.fw[2], P0 = [0, 1].map(i => q.eye[i] + q.fw[i] * D0), R = [[q.rt[0], -q.rt[1], q.rt[2]], [-q.up[0], q.up[1], -q.up[2]], [-q.fw[0], q.fw[1], -q.fw[2]]], O = [f.x + P0[0] * f.k - W / 2, f.y - P0[1] * f.k, 0];
      cam0 = {R, s: Fo / D0 / f.k, eye: Fo, tr: R.map(r => r[0] * O[0] + r[1] * O[1]), c: [(.5 - p.x) * W0() * p.z, (.5 - p.y) * W0() * p.z * p.a]}; X.unit(2, p.c); let seen = m.late; again = () => { /* 有照片是后来才到的：落进书里的那张图重拍一次 */ if (m.late === seen) return; seen = m.late; X.unit(2, m.plate().c); }; const A = p.a; X.film = {uPf: [f.x - W / 2, f.y, f.k, 0], uPe: q.eye, uPv: [...p.v, 0, 0], uPc: new Float32Array([...q.rt.map(v => v / (q.tv / A)), ...q.up.map(v => v / q.tv), ...q.fw])};
      pet = Object.assign(cv(480, 508), {className: 'bk-p'}); const a = m.petAt(); pet._a = a; Object.assign(pet.style, {width: a.h * 480 / 508 + 'px', height: a.h + 'px', left: a.x - a.h * 240 / 508 + 'px', top: a.y - a.h * .955 + 'px'}); if (T.pet) root.append(pet); }
    function W0() { return sw; }
    const camAt = (u, v) => { const P1 = pose(v, 0, Z), s1 = mx(F.s0, F.s, v), c1 = [0, 1].map(i => mx(F.shut[i], F.open[i], v)); if (!cam0 || u >= 1) return null; const R = spin(cam0.R, P1.R, u); return {R, M: new Float32Array([0, 1, 2].flatMap(j => [R[0][j], R[1][j], R[2][j]])), s: Math.exp(mix(Math.log(cam0.s), Math.log(s1), u)), eye: mix(cam0.eye, eye, u), tr: cam0.tr.map(q => q * (1 - u)), c: [0, 1].map(i => mix(cam0.c[i], c1[i], u)), flat: 1 - u}; };
    /* 声音：往前走到那一刻才响，来回拨、截图都不响 */
    let lt = {}; const cue = (k, t, L) => { const p = lt[k] == null ? -1 : lt[k]; lt[k] = t; if (t > p && t - p < 120 && ctx.live) L.forEach(([a, f]) => { if (p < a && t >= a) f(); }); }, snd = (n, o) => window.SFX && SFX.play(n, o), vib = p => ctx.vib && ctx.vib(p);
    const jolt = (t, a, h = 80) => t > a ? Math.exp(-(t - a) / h) : 0, OUT = [[1, 0], [1, 0], [1, 0]], IN = [[0, 1], [0, 1], [0, 1]], up_ = (v, y = 0) => { hd.style.opacity = v.toFixed(3); hd.style.transform = `translate3d(0,${y.toFixed(1)}px,0)`; };
    const hk = {} /* 主题自己的钩子：tune 改每一帧，film 换掉某一段 */, shot = o => { o = {...((B.X || 0).REST || REST), ...o}; shoot(X, B, F, D, hk.tune ? hk.tune(o) : o); };
    /* 印：从镜头这边落下来 */
    const SC = 1 / 144, TK = 1 / 3 /* 木章只有印的三分之一大，不挡画面 */, HX = [SEAL.x * W - W / 2, SEAL.y * H], shade_ = document.createElement('div'), tool = BOOK2.seal.tool(T, (B.X || 0).seal), tl = document.createElement('div'); tl.className = 'bk-t'; tl.append(tool.el); [0, 1].forEach(i => { tool.el.children[i].style.visibility = 'hidden'; }); shade_.className = 'bk-h'; root.append(shade_, tl); const seat = () => { const P = pose(1, 0, Z), a = P.go([SEAL.x * W - W / 2, SEAL.y * H, 0], F.s), b = P.go([SEAL.x * W - W / 2 + SEAL.r * W, SEAL.y * H, 0], F.s); return {x: a[0] + F.open[0] + sw / 2, y: a[1] + F.open[1] + sh / 2, k: Math.hypot(b[0] - a[0], b[1] - a[1]) * 2 * SC}; }, ST = seat(), toolAt = (h, x, y, o, k = 1) => { tl.style.visibility = o > 0 ? '' : 'hidden'; if (o <= 0) return; tl.style.opacity = o.toFixed(3); tl.style.transform = `translate3d(${(ST.x + x).toFixed(2)}px,${(ST.y + y).toFixed(2)}px,0) scale(${(ST.k * k * TK).toFixed(4)})`; tool.set(h); }, shadeAt = (h, o) => { shade_.style.visibility = o > 0 ? '' : 'hidden'; if (o <= 0) return; const z = 190 * ST.k * TK * (1 + h * .9); /* 离纸越高，影子越大越淡，越往右下 */ shade_.style.width = shade_.style.height = z.toFixed(1) + 'px'; shade_.style.opacity = o.toFixed(3); shade_.style.transform = `translate3d(${(ST.x - z / 2 + 5 + 34 * h).toFixed(2)}px,${(ST.y - z / 2 + 7 + 52 * h).toFixed(2)}px,0)`; }; shadeAt(0, 0); toolAt(1, 0, 0, 0);
    const petTo = t => { if (!pet) return; const on = t < 520; pet.style.visibility = on ? '' : 'hidden'; if (!on) return; FIN.pet(pet, 'cheer', RMAP.LEAD + RMAP.MS + t); const a = E.out2(seg(t, 0, 60)), v = seg(t, 60, 520); /* 蹲一下，跳出画面；后面贴纸落下来的就是它 */ pet.style.transform = `translate3d(0,${(-v * (1.5 - .1 * v) * sh * .95 + 5 * a * (1 - v)).toFixed(1)}px,0) scale(${(1 + .02 * a + v * .5).toFixed(3)},${(1 - .06 * a * (1 - v) + v * .5).toFixed(3)})`; };
    const lie = t => things.map(q => { const u = rm ? 1 : seg(t, q.at, q.at + 270), z = 1 - u * u, b = u >= 1 ? 0 : z; return {...q, lift: b * 170, on: u <= 0 ? 0 : seg(u, 0, .16)}; });
    /* 地图落进翻开的书里：镜头退开 0～950，颜色褪进纸里 100～1200，字和扭索花显出来，照片、贴纸一张张落，光扫过去。书一直开着 */
    const HIT = 560, LIFT_AT = 640, GONE = 860, IN_DROP = [1130, 1270, 1450], IN_FLASH = [1350, 2250], none = () => { toolAt(1, 0, 0, 0); shadeAt(0, 0); }, titles = (t, a) => up_(seg(t, a, a + 300, E.out2), 8 * (1 - seg(t, a, a + 300, E.out3))), me = {root, X, fresh: () => again(), /* 单看翻开：合着的封面掀开，印是最后一拍 */ play(t) { t < LAST ? me.open(t) : me.press(t - LAST); }, mount(r) { if (root.parentNode !== r) r.prepend(root); },
      free() { X.off(); },
      open(t) { root.style.opacity = 1; none(); head(name); cr.style.opacity = 1; cue('open', t, [[420, () => snd('whoosh', {v: .35, rate: 1.2})], ...DROP.map((a, i) => [a + 225, () => snd(i < 2 ? 'tick' : 'knock', {v: .5})])]); titles(t, 640); shot({...at(t), sheet: 'wait'}); },
      pass(t) { root.style.opacity = 1; none(); head(name); cr.style.opacity = 1;
        if (rm) { up_(1); return shot({sheet: 'wait'}); } if (!cam0) return me.open(t);
        petTo(t); cue('pass', t, [[40, () => snd('whoosh', {v: .5})], [900, () => { snd('knock', {v: .6}); snd('low', {v: .4}); vib(12); }], ...IN_DROP.map((a, i) => [a + 225, () => snd(i < 2 ? 'tick' : 'knock', {v: .5})])]);
        titles(t, 800); const u = E.io(seg(t, 0, 950)), j = jolt(t, 900, 70), f = seg(t, ...IN_FLASH);
        shot({a: LIFT_ * u, cam: camAt(u, 1), sheet: 'map', over: {s: 'wait', a: seg(t, 760, 1180, E.io)}, drop: IN_DROP.map(a => fall((t - a) / 340)), plate: t < 1240 ? [1 - seg(t, 560, 1220, E.io), seg(t, 120, 900, E.io), seg(t, 40, 640)] : null, flash: f > 0 && f < 1 ? mix(.98, -.98, f) : 9, dim: Math.min(1, 4 * f * (1 - f)), mv: {x: 0, y: 4 * j, k: 1 - .008 * j}}); },
      /* 盖印：影子先落在纸上，章后到；抬起来以后墨从章底下洇开，先湿后干 */
      press(t) { root.style.opacity = 1; head(name); up_(1); if (pet) pet.style.visibility = 'hidden'; if (rm) { none(); return shot({}); } cue('press', t, [[200, () => snd('whoosh', {v: .3})], [HIT, () => { snd('slam', {v: .9}); snd('low', {v: .7}); vib([26, 30, 12]); }], [LIFT_AT, () => snd('tick', {v: .4})]]);
        const f = seg(t, 230, HIT, q => q * q * q), g = t - HIT, up = seg(t, LIFT_AT, GONE, q => q * q * (1.7 - .7 * q)), j = jolt(t, HIT, 85), c_ = g > 0 ? j * Math.cos(g / 27) : 0, sn = g > 0 ? j * Math.sin(g / 24) : 0, hi = t < HIT ? 1 - seg(t, 0, HIT, q => q * q) : up * 1.4;
        shadeAt(hi, t >= GONE ? 0 : t < HIT ? seg(t, 0, 200) * mix(.62, .95, 1 - hi) : .95 * (1 - up)); if (t < HIT) toolAt(mix(2.2, 0, f), 40 * (1 - f), -330 * (1 - f), seg(t, 230, 300), mix(1.5, 1, f)); else toolAt(g < 60 ? -.03 : mix(0, 2.8, up), 30 * up, 7 * c_ - 420 * up, up < 1 ? 1 - seg(up, .6, 1) : 0, 1 + .45 * up);
        /* 压下去：整本往下一沉，上半页弹一下，照片跟着跳 */
        const R0 = SEAL.r * W, ink = g < 0 ? null : {s: null, a: 1, at: [...HX, R0 * mix(TK, 1.25, seg(t, HIT + 40, HIT + 300, E.out2))]};
        shot({a: LIFT_ + 5 * Math.abs(sn), drop: g > 0 ? [0, 1, 2].map(i => [.11 * Math.abs(j * Math.sin(g / (30 + i * 5))), 1]) : IN, sheet: g < HIT && t < GONE + 60 ? 'wait' : null, over: t < GONE + 60 ? ink : null, wet: g < 0 ? 0 : 1 - seg(t, 1000, 1660, E.io), mv: {x: 0, y: 8 * c_, k: 1 - .016 * j}}); },
      tally(t, over) { root.style.opacity = 1; none(); if (pet) pet.style.visibility = 'hidden'; const s = String(bag.title(Math.max(0, t - 60))), nm = s === T.name; head(nm ? name : [s]); up_(1);
        if (rm) return shot({leaf: {t: 180 - LIFT_ - .6, k: 0}, lay: lie(9e9)}); cue('tally', t, [[60, () => snd('rub', {v: .25})], [690, () => snd('knock', {v: .35})], ...things.map(q => [q.at + 330, () => snd('tick', {v: .4})])]);
        const u = seg(t, 20, 720), e = lift(u); shot({leaf: u > 0 ? {t: (180 - LIFT_ - .6) * e, k: 1.15 * Math.sin(TAU * Math.pow(u, .9)) / H} : null, lay: lie(t - 60)}); },
      /* 合上，封面停一下，再退到票的背后。票夹在上面一层，这里只管书和桌面 */
      home(t, k) { const O = HOME; none(); if (pet) pet.style.visibility = 'hidden'; if (rm) { root.style.opacity = 1 - seg(t, 0, 160); return; } head(name); up_(1 - seg(t, 0, 160)); cr.style.opacity = 1 - seg(t, 100, 420); root.style.visibility = t < O.gone ? '' : 'hidden'; cue('home', t, [[O.shut, () => { snd('knock', {v: .7}); vib(10); }], [O.go[0] + 40, () => snd('whoosh', {v: .4})], [O.hit, () => { const [a, b, c] = THUD[T.look] || THUD.paper; snd('slam', {v: a}); snd('low', {v: b}); vib(c); }], [O.hit + 90, () => snd('tick', {v: .4})]]); if (t >= O.gone) return;
        const c0 = seg(t, 0, O.shut), q = 1 - c0 * c0 * (1.7 - .7 * c0), v = 1 - E.io(seg(t, 0, O.shut + 40)), a = mix(180, LIFT_, q), j = jolt(t, O.shut, 60), go = E.io(seg(t, ...O.go)), s = mix(1, k.w * .84 / (sw * .84), go), off = [k.x + k.w / 2 - sw / 2 - F.shut[0] * s, k.y + k.h * .40 - sh / 2 - F.shut[1] * s];
        shot({q, v, a, drop: IN.map(() => [0, 1 - sm(12, 70, a)]), leaf: {t: 180 - a - .6, k: 0}, lay: a < 120 ? lie(9e9) : null, dark: seg(t, O.go[0], O.go[1], E.io), sweep: mix(REST.sweep, 1.35 - .9 * go, 1 - q), rain: mix(REST.rain, .3, 1 - q), mv: {x: (off[0] - F.shut[0] * (1 - s)) * go * 1, y: off[1] * go + 5 * j, k: s}}); }};
    if (B.X && B.X.film) B.X.film(me, {hk, shot, toolAt, shadeAt, none, head, name, up_, cue, snd, vib, jolt, root, pet, bag, rm, B, F, TK, lie, HIT, LIFT_AT, GONE});
    return me; }

  const show = (T, o) => open(T, o).catch(e => console.error('book', e.stack || e));
  /* 盖下去的就是这一枚：票夹里那张票也用它 */
  async function mark(T, px) { await Promise.all([hei(), lines(T)]); const c = cv(px, px); STAMP.draw(c, {stop: names(T)[1], date: T.date, route: T.name, ink: (own(T) || 0).print || css(T.look === 'paper' ? INK : inkOf(await DESK.tone(T))), font: fat, seed: T.seed, mark: 'paw'}); return c; }
  return {HOME, show, prep, mark, kill, film, span, at, REST, look: {}, dpr: 0, bare: 0, ghost: 0, PETS, SEAL, get cur() { return cur; }};
})();

BOOK2.seal = SEAL;
/* 走完的后四段都是同一本：FIN 每段给一个底，书在它们之间搬。【pass】 */
{ const book = (T, c) => c.book || (c.book = BOOK2.film(T, c)), {seg, E, mix} = FIN;
  ['pass', 'press', 'tally'].forEach(k => FIN.scene(k, {async build(r, T, c) { const b = await book(T, c); const s = {free: k === 'pass' ? b.free : null, light: false, frame(t, D, over) { b.mount(r); if (k === 'pass' && t < 60 && b.fresh) b.fresh(); s.light = k === 'pass' && t < 170 && !c.rm && T.look === 'paper'; if (k === 'pass' && c.rm) r.style.opacity = seg(t, 0, D * .8); b[k](t, over); }}; return s; }}));
  /* 票从底下升上来，把合上的护照收在背后；旁边几张最后才滑进来 */
  FIN.scene('home', {async build(r, T, c) { const b = await book(T, c), w = await WALLET.make(r, {trip: T, done: true, bare: !c.rm}), k = c.hand.ticket, O = BOOK2.HOME; r.style.background = 'none'; w.around(1); return {frame(t, D) { b.mount(r); b.home(t, k); r.style.background = !c.rm && t < O.gone - 40 ? 'none' : '#050505'; if (c.rm) { w.el.style.opacity = seg(t, 160, D); w.around(0); w.set({}); return; }
    /* 章落下来：影子先到，章后到；碰到票的那一下票沉下去再回来，和盖在护照上是同一条曲线 */
    const u = E.out3(seg(t, ...O.rise)), g = t - O.hit, j = g > 0 ? Math.exp(-g / 85) : 0; w.set({y: (c.H - k.y + 30) * (1 - u) + 8 * j * Math.cos(g / 27), rz: 3 * (1 - u), s: 1 - .02 * j}); w.stamp(seg(t, O.hit - 330, O.hit), seg(t, O.hit - 420, O.hit - 180)); w.around(1 - seg(t, ...O.side, E.io)); }}; }}); }
/* 结局那一页打开以后，趁玩家在读，先把地图和护照备好 */
{ const _oc = openChapter; openChapter = function () { const r = _oc.apply(this, arguments); if (S && S.inEnding && !S.g.xmas) setTimeout(() => { try { const T = FIN.trip(); RMAP.prep(T); BOOK2.prep(T, 1); } catch (e) { console.warn(e); } }, 900); return r; }; }

/* 护照 · 末世：一本传了很多手的临时通行证。【pass-survival】任务书 PASSPORT-LOOKS.md；版式、尺寸、字、机读码、几何都从 book.js 的 KIT 拿，这里只管换一种造出来的东西。
   封皮是磨破的军绿帆布，漏印的白漆；纸是再生黄纸，折痕、水渍、烧掉的一角；底纹是两色没对准的粗网线；路线是红铅笔；印是盖重了的红橡皮章；照片用胶带和回形针；灯是一盏晃的提灯，影子跟着它走。
   纸、帆布用显卡一次算好，屏幕原像素；线和字都是路径。静止时只画一帧 */
BOOK2.look.survival = (() => {
  const INK = '#1b1813', RED = '#b01d17', PEN = [199, 44, 30], A = '196,84,42', B_ = '36,112,112';
  /* 路线在两页上的位置：占两页总高多少、原点的 x、最低处的 y（页宽的倍数）。北在上 */
  const ROAD = {h: .90, x: .545, y: .522};
  /* 桌面：过审那张静图的蓝灰铁皮。和纸本的朱红一样是自己的颜色，不跟票的封面走 */
  const tone = {h: 225, s: 32.24, rgb: [0.1478, 0.1738, 0.2521]};
  let K = null;

  /* ---------- 显卡画一张：frag 里 p 是页宽的倍数，左上角是 (0, 0) ---------- */
  const NOISE = `precision highp float;uniform vec2 R,S;uniform float Z;uniform sampler2D M;
  float H(vec2 p){p=fract(p*vec2(.1031,.1030)+Z);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y);}
  float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1.,0.)),f.x),mix(H(i+vec2(0.,1.)),H(i+1.),f.x),f.y);}
  float F(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*N(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.7;a*=.5;}return s;}`;
  function bake(w, h, sx, sy, seed, frag, mask) { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); const g = c.getContext('webgl', {alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true}), o = K.cv(w, h), x = o.getContext('2d'); if (!g) { x.fillStyle = '#d9c491'; x.fillRect(0, 0, o.width, o.height); return o; }
    const p = g.createProgram(); for (const [k, s] of [[g.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [g.FRAGMENT_SHADER, NOISE + frag]]) { const e = g.createShader(k); g.shaderSource(e, s); g.compileShader(e); if (!g.getShaderParameter(e, g.COMPILE_STATUS)) console.error('book-survival ' + g.getShaderInfoLog(e)); g.attachShader(p, e); } g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); g.useProgram(p);
    if (mask) { g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, mask); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); }
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); const u = n => g.getUniformLocation(p, n); g.viewport(0, 0, c.width, c.height); g.uniform2f(u('R'), c.width, c.height); g.uniform2f(u('S'), sx, sy); g.uniform1f(u('Z'), (seed % 97) / 97); g.drawArrays(g.TRIANGLES, 0, 3); x.drawImage(c, 0, 0); const e = g.getExtension('WEBGL_lose_context'); e && e.loseContext(); return o; }

  /* ---------- 纸：再生黄纸。水渍一圈深边，折过的地方磨白，右下角烧掉一块。p.y 减去半高以后和版式同一个坐标，中缝是 0 ---------- */
  const BURN = `float burn(vec2 p){vec2 q=p-vec2(1.,S.y*.5);return length(q*vec2(.60,1.))+(F(p*15.)-.5)*.030+(N(p*70.)-.5)*.006+(N(p*170.)-.5)*.003-.046;}`;
  const PAPER = BURN + `
  float wet(vec2 p,vec2 c,float r,inout vec3 k){float d=length((p-c)*vec2(1.,1.12))+(F(p*4.6+c*9.)-.5)*.15-r,e=(N(p*70.)-.5)*.002;float rim=exp(-pow((d+.002+e)/.0026,2.)),in_=smoothstep(.0,-.004,d);k*=1.-vec3(.10,.17,.30)*(rim*.75+in_*exp(d/.028)*.42+in_*.10);return in_;}
  void main(){vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/R*S-vec2(0.,S.y*.5);
    vec3 c=vec3(.925,.862,.706);float b=F(p*2.6+5.),m=F(p*vec2(34.,52.)),g=N(p*330.);c*=.955+.09*b;c=mix(c,vec3(.86,.83,.74),.34*F(p*6.+20.));c*=.955+.065*m+.025*g;
    /* 纸浆里的碎屑 */vec2 q=p*150.,i=floor(q),f=fract(q)-.5;float h=H(i),t=H(i+9.)*6.28;vec2 o=mat2(cos(t),-sin(t),sin(t),cos(t))*(f+vec2(H(i+3.)-.5,H(i+5.)-.5)*.5);float fl=smoothstep(.06,.0,abs(o.y))*smoothstep(.34,.2,abs(o.x))*step(.93,h);c=mix(c,h>.975?vec3(.40,.30,.20):vec3(.66,.52,.34),fl*.5);
    wet(p,vec2(.985,-.03),.215,c);wet(p,vec2(1.03,.10),.155,c);wet(p,vec2(-.02,-.50),.20,c);
    /* 手拿过的边：发黑发亮 */float ex=min(p.x,1.-p.x),ey=S.y*.5-abs(p.y),e=min(ex,ey);c*=1.-vec3(.20,.25,.32)*exp(-e/.022)*(.35+.9*F(p*9.));float th=exp(-dot((p-vec2(.03,.50))*vec2(1.,.7),(p-vec2(.03,.50))*vec2(1.,.7))/.006)*F(p*16.);c*=1.-vec3(.22,.26,.30)*th;
    /* 折痕：竖的一道从头到尾，上页横的一道，左下角折过一次 */for(int n=0;n<3;n++){float d=n==0?p.x-.5+(N(vec2(p.y*22.,1.))-.5)*.0035:n==1?(p.y<-.02?p.y+.318+(N(vec2(p.x*22.,4.))-.5)*.0035:9.):(p.x-.0)*.707+(S.y*.5-p.y)*.707-.105+(N(p*20.)-.5)*.003,w=F(p*26.+float(n)*7.);float core=exp(-pow(d/.0016,2.)),wide=exp(-pow(d/.0062,2.));c=mix(c,vec3(.985,.955,.875),(core*.8+wide*.45)*smoothstep(.36,.62,w));c*=1.-.20*exp(-pow((d-.0022)/.0013,2.))*(.4+w)-.05*exp(-abs(d)/.02);}
    /* 烧过的边 */float d=burn(p);vec3 z=c*mix(vec3(1.),vec3(.80,.58,.32),smoothstep(.026,.008,d));z=mix(z,vec3(.36,.19,.075),smoothstep(.0125,.0065,d+(N(p*60.)-.5)*.004));z=mix(z,vec3(.045,.036,.032)*(.7+.9*N(p*240.)),smoothstep(.0072,.0048,d+(N(p*80.)-.5)*.003));c=z;
    gl_FragColor=vec4(c,1.);}`;
  const PAPER2 = PAPER.replace('float d=burn(p);vec3 z', 'float d=min(burn(p),burn(vec2(p.x,-p.y)));vec3 z'); /* 翻过去的那一张：烧穿的是同一个角，背面看它在上边 */
  const HOLE = BURN.replace(/S\.y\*\.5/g, 'S.y') + `void main(){vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/R*.2+vec2(.8,S.y-.2);float w=.16/R.x;gl_FragColor=vec4(smoothstep(w,-w,burn(p)));}`; /* 只算右下角那五分之一 */

  /* ---------- 底纹：两块版各印一次，第二块歪了。粗网线，线的粗细就是深浅，不用虹彩也不用扭索 ----------
     正中是一颗二十面骰，每一面朝不同的方向排线；从它往外射出去一道道光，铺满两页 */
  const facets = z => { const {HEX} = K, P = HEX.map(p => [p[0] * z, p[1] * z]), Q = [[0, -.6], [.52, .3], [-.52, .3]].map(p => [p[0] * z, p[1] * z]); return [Q, [Q[0], Q[1], P[1]], [Q[1], Q[2], P[3]], [Q[2], Q[0], P[5]], [Q[0], P[0], P[1]], [Q[0], P[0], P[5]], [Q[1], P[1], P[2]], [Q[1], P[2], P[3]], [Q[2], P[3], P[4]], [Q[2], P[4], P[5]]]; };
  const poly = (x, f) => { f.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.closePath(); };
  /* 在一块形状里排线：方向 r、间距 g、粗 w */
  function hatch(x, f, r, g, w) { const co = Math.cos(r), si = Math.sin(r), V = f.map(p => -p[0] * si + p[1] * co), U = f.map(p => p[0] * co + p[1] * si), n = f.length; x.lineWidth = w; x.beginPath(); for (let v = Math.ceil(Math.min(...V) / g) * g; v < Math.max(...V); v += g) { const C = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n; if ((V[i] - v) * (V[j] - v) < 0) { const t = (v - V[i]) / (V[j] - V[i]); C.push(U[i] + (U[j] - U[i]) * t); } } C.sort((a, b) => a - b); for (let i = 0; i + 1 < C.length; i += 2) { x.moveTo(C[i] * co - v * si, C[i] * si + v * co); x.lineTo(C[i + 1] * co - v * si, C[i + 1] * si + v * co); } } x.stroke(); }
  function plates(x, W, H, D) { const {TAU, ROSE, HEX, die, paw} = K, cx = .205 * W, cy = ROSE.y * H, z = W * .25, n = 20, far = W * 1.5, off = [W * .0062, W * .0042];
    const rays = (a, k) => { const g = x.createRadialGradient(0, 0, z, 0, 0, W * 1.15); g.addColorStop(0, `rgba(${a},${k})`); g.addColorStop(1, `rgba(${a},${k * .45})`); return g; };
    x.save(); x.translate(cx, cy); x.rotate(-.035); x.lineCap = 'butt';
    /* 第一块版：橘红。光和骰子暗的几面 */ x.strokeStyle = rays(A, .34); for (let i = 0; i < n; i++) { const a = (i + .02) / n * TAU, b = (i + .48) / n * TAU, r = z * 1.10; hatch(x, [[Math.cos(a) * r, Math.sin(a) * r], [Math.cos(a) * far, Math.sin(a) * far], [Math.cos(b) * far, Math.sin(b) * far], [Math.cos(b) * r, Math.sin(b) * r]], .26, W * .0074, W * .0024); }
    const F = facets(z), TONE = [0, .16, .30, .10, .10, .06, .26, .40, .34, .16]; F.forEach((f, i) => { if (!TONE[i]) return; x.strokeStyle = `rgba(${A},.40)`; hatch(x, f, .26 + i * 1.13, W * .0082, W * .0082 * TONE[i]); });
    /* 第二块版：青绿，往右下偏了一点。轮廓、棱和光的边 */ x.translate(...off); x.rotate(.006); x.lineJoin = 'round'; x.strokeStyle = `rgba(${B_},.50)`; x.lineWidth = W * .0013; x.beginPath(); F.forEach(f => poly(x, f)); x.stroke(); x.lineWidth = W * .0021; x.beginPath(); poly(x, HEX.map(p => [p[0] * z * 1.035, p[1] * z * 1.035])); x.stroke();
    F.forEach((f, i) => { x.strokeStyle = `rgba(${B_},.30)`; hatch(x, f, .26 + i * 1.13 + Math.PI / 2, W * .0105, W * .0014 * (.5 + TONE[i] * 2)); });
    x.strokeStyle = rays(B_, .42); x.lineWidth = W * .0015; x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (Math.floor(i / 2) + (i & 1 ? .48 : .02)) / n * TAU, r = z * 1.10; x.moveTo(Math.cos(a) * r, Math.sin(a) * r); x.lineTo(Math.cos(a) * far, Math.sin(a) * far); } x.stroke(); x.restore();
  }
  /* 小图标：爪印和骰子，两个颜色各印一次，也没对准 */
  function marks(x, W, H) { const {die, paw, SEAL} = K, z = W * .0165; for (let j = -6; j < 6; j++) for (let i = 0; i < 7; i++) { const a = W * (.05 + i * .15), y = (j + .5) * W * .1; if (Math.abs(y) > H - z * 1.6 || y > 0 && (a < W * .5 || y > H * .83 || a > W * .85 && y > H * .6 || Math.hypot(a - SEAL.x * W, y - SEAL.y * H) < SEAL.r * W * 1.06)) continue; const f = (i + j) & 1 ? paw : die; x.fillStyle = `rgba(${A},.22)`; f(x, a, y, z); x.fillStyle = `rgba(${B_},.17)`; f(x, a + W * .0075, y + W * .005, z); } }

  /* ---------- 地图：江和主街是印上去的，路线是后来拿红铅笔画上去的 ---------- */
  /* 岸线首尾接起来围成江面 */
  const river = S => { const L = S.map(p => p.slice()).sort((a, b) => b.length - a.length); if (!L.length) return []; let P = L.shift(); while (L.length) { const X = P[P.length - 2], Y = P[P.length - 1]; let b = 1e18, k = 0, r = 0; L.forEach((q, i) => { const m = q.length, a = Math.hypot(q[0] - X, q[1] - Y), z = Math.hypot(q[m - 2] - X, q[m - 1] - Y); if (Math.min(a, z) < b) { b = Math.min(a, z); k = i; r = z < a; } }); const q = L.splice(k, 1)[0]; if (r) for (let i = q.length - 2; i >= 0; i -= 2) P.push(q[i], q[i + 1]); else P = P.concat(q); } return P; };
  const place = (W, H, G) => { const f = G.flip ? -1 : 1, ns = G.route.filter((_, i) => i % 2).map(n => n * f), low = Math.min(...ns), k = H * 2 * ROAD.h / (Math.max(...ns) - low); return (e, n) => [W * ROAD.x + e * f * k, W * ROAD.y - (n * f - low) * k]; };
  /* 大字、印、机读码底下的线让一让 */
  const hush = (y, W, H) => { y.save(); y.globalCompositeOperation = 'destination-out'; const soft = (a, b, c, d, o) => { const q = W * .05; for (let i = 0; i < 6; i++) { y.globalAlpha = 1 - Math.pow(1 - o, 1 / 6); y.fillRect(a - q * i / 6, b - q * i / 12, c + q * i / 3, d + q * i / 6); } }; soft(W * .03, H * .125, W * .39, H * .60, .93); soft(W * .03, H * .872, W * .94, H * .046, .75); y.globalAlpha = .62; y.beginPath(); if (!BOOK2.ghost) y.arc(K.SEAL.x * W, K.SEAL.y * H, K.SEAL.r * W * .95, 0, 7); y.fill(); y.restore(); };
  function land(x, W, H, D, k, G, R) { const at = place(W, H, G), {field, smooth} = K, go = (P, dx = 0, dy = 0) => { for (let i = 0; i < P.length; i += 2) { const [a, b] = at(P[i], P[i + 1]); x[i ? 'lineTo' : 'moveTo'](a + dx, b + dy); } }, P = G.water && G.water.length ? G.water : [river(G.shore || [])];
    x.save(); x.lineJoin = x.lineCap = 'round'; const o = W * .006; x.beginPath(); P.forEach(q => { go(q, o, o * .7); x.closePath(); }); x.fillStyle = `rgba(${B_},.115)`; x.fill();
    x.save(); x.clip(); const f = field(R); x.strokeStyle = `rgba(${B_},.42)`; x.lineWidth = W * .0019; x.beginPath(); for (let y = -H - 10; y < H + 10; y += W * .0125) { const Q = []; for (let a = -4; a <= W + 5; a += W / 80) Q.push([a, y + W * (f(a / W * 5, y / W * 7) * .022 + Math.sin(a / W * 62 + y * .7) * .0017)]); smooth(x, Q); } x.stroke(); x.restore();
    x.strokeStyle = 'rgba(30,74,76,.72)'; x.lineWidth = W * .0032; x.beginPath(); (G.shore || []).forEach(q => go(q)); x.stroke();
    x.restore(); /* 主街：两根细边线，中间露出纸 */ const c = K.cv(W * k, H * 2 * k), y = c.getContext('2d'), x0 = x; y.setTransform(k, 0, 0, k, 0, H * k); y.lineJoin = 'round'; x = y; for (const [w, op] of [[.0128, 'source-over'], [.0084, 'destination-out']]) { y.globalCompositeOperation = op; y.strokeStyle = 'rgba(74,58,36,.74)'; if (op !== 'source-over') y.strokeStyle = '#000'; y.lineWidth = W * w; y.beginPath(); G.streets.forEach(s => go(s[2])); y.stroke(); } hush(y, W, H); x0.drawImage(c, 0, -H, W, H * 2); }

  /* 红铅笔：一小点一小点压上去，拐弯和停下的地方重，蜡吃不进纸的坑，留白点 */
  let grain = null; const tooth = () => { if (grain) return grain; const n = 192, c = K.cv(n, n), x = c.getContext('2d'), M = x.createImageData(n, n), r = rng(77), N = Float32Array.from({length: n * n}, r); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let v = 0; for (const [a, b, w] of [[0, 0, .4], [1, 0, .2], [0, 1, .2], [1, 1, .1], [n - 1, 0, .1]]) v += N[(j + b) % n * n + (i + a) % n] * w; M.data[(j * n + i) * 4 + 3] = K.cl((v - .50) * 5.2) * 255; } x.putImageData(M, 0, 0); return grain = c; };
  function pencil(x, P, w, R, o = {}) { const {cl, sm} = K, g = w * .30, L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const n = Math.max(2, Math.round(L[L.length - 1] / g)), Q = []; let j = 0; for (let i = 0; i <= n; i++) { const s = L[L.length - 1] * i / n; while (j < P.length - 2 && L[j + 1] < s) j++; const u = (s - L[j]) / Math.max(1e-6, L[j + 1] - L[j]); Q.push([P[j][0] + (P[j + 1][0] - P[j][0]) * u, P[j][1] + (P[j + 1][1] - P[j][1]) * u]); }
    /* 手不会拐直角：抹圆一点，再加一点抖 */ const m = o.soft == null ? 5 : o.soft, q = Q.map((p, i) => { let a = 0, b = 0, c = 0; for (let k = -m; k <= m; k++) { const t = Q[cl(i + k, 0, n)]; a += t[0]; b += t[1]; c++; } return [a / c, b / c]; }), f = K.field(R), am = o.jit == null ? 1 : o.jit;
    for (let i = 0; i <= n; i++) { const s = i * g / w, a = q[cl(i - 7, 0, n)], b = q[cl(i + 7, 0, n)], c = q[i], t1 = Math.atan2(c[1] - a[1], c[0] - a[0]), t2 = Math.atan2(b[1] - c[1], b[0] - c[0]), turn = i > 6 && i < n - 6 ? Math.abs(Math.atan2(Math.sin(t2 - t1), Math.cos(t2 - t1))) : 0, end = 1 - sm(0, 9, Math.min(i, n - i)), pr = cl(.60 + f(s * .11, 1.5) * .62 + f(s * .6, 7.5) * .28 + sm(.25, 1.2, turn) * .5 + end * .35, .3, 1.2); x.globalAlpha = .30 + .34 * pr; x.beginPath(); x.ellipse(c[0] + f(s * .07, 3.3) * w * 1.1 * am, c[1] + f(s * .07, 9.3) * w * 1.1 * am, w * (.34 + .24 * pr), w * (.28 + .2 * pr), .7, 0, 7); x.fill(); } x.globalAlpha = 1; }
  function route(x, W, H, k, G, T, R, x0) { /* x0：还没盖印的那一小块，路线在里面是整条的 */ const all = f => [x, x0].forEach(q => q && f(q)); const at = place(W, H, G), {end} = K.walked(G, T), c = K.cv(W * k, H * 2 * k), y = c.getContext('2d'), w = W * .0104, V = K.rolls(T), m = G.stops.length - 1, P = []; y.setTransform(k, 0, 0, k, 0, H * k); y.fillStyle = `rgb(${PEN})`; for (let i = 0; i <= end; i++) P.push(at(G.route[i * 2], G.route[i * 2 + 1])); if (P.length > 1) pencil(y, P, w, R);
    if (end < G.route.length / 2 - 1) { const L = []; for (let i = end; i < G.route.length / 2; i++) L.push(at(G.route[i * 2], G.route[i * 2 + 1])); y.save(); y.setLineDash([W * .012, W * .012]); y.strokeStyle = `rgba(${PEN},.45)`; y.lineWidth = W * .003; y.beginPath(); L.forEach((p, i) => y[i ? 'lineTo' : 'moveTo'](...p)); y.stroke(); y.restore(); }
    /* 站：铅笔转着圈涂出来的一个点；掷过骰子的三站圈成骰子 */ const big = []; G.stops.forEach((p, i) => { if (G.stopAt[i] > end) return; const [a, b] = at(...p), n = V.length ? [0, Math.floor(m / 2), m].indexOf(i) : -1; if (n >= 0 && V[n] != null) return big.push([a, b, V[n]]); const Q = []; for (let t = 0; t <= 40; t++) { const r = W * .0085 * (.25 + .75 * t / 40), q = t / 40 * 7 * 2.4; Q.push([a + Math.cos(q) * r, b + Math.sin(q) * r]); } pencil(y, Q, w * .72, R, {jit: .4, soft: 1}); });
    y.globalCompositeOperation = 'destination-out'; big.forEach(([a, b]) => { y.beginPath(); K.HEX.forEach((h, i) => y[i ? 'lineTo' : 'moveTo'](a + h[0] * W * .025, b + h[1] * W * .025)); y.closePath(); y.fill(); }); y.globalCompositeOperation = 'source-over';
    all(x => { x.save(); x.fillStyle = 'rgba(244,231,196,.96)'; big.forEach(([a, b]) => { x.beginPath(); K.HEX.forEach((h, i) => x[i ? 'lineTo' : 'moveTo'](a + h[0] * W * .025, b + h[1] * W * .025)); x.closePath(); x.fill(); }); x.restore(); });
    big.forEach(([a, b]) => { const Q = []; for (let i = 0; i <= 7; i++) { const h = K.HEX[i % 6], z = W * (i > 5 ? .0262 : .025); Q.push([a + h[0] * z, b + h[1] * z]); } pencil(y, Q, w * .62, R, {jit: .5, soft: 1}); });
    y.save(); y.setTransform(1, 0, 0, 1, 0, 0); y.globalCompositeOperation = 'destination-out'; y.globalAlpha = .62; const pt = y.createPattern(tooth(), 'repeat'); y.scale(k * .42, k * .42); y.fillStyle = pt; y.fillRect(0, 0, W / .42 + 2, H * 2 / .42 + 2); y.restore();
    const lay = x => { x.save(); x.globalCompositeOperation = 'multiply'; x.drawImage(c, 0, -H, W, H * 2); x.restore(); }; x0 && lay(x0);
    /* 印里头的铅笔让一让，字才读得清 */ y.save(); y.globalCompositeOperation = 'destination-out'; y.globalAlpha = .72; y.beginPath(); if (!BOOK2.ghost) y.arc(K.SEAL.x * W, K.SEAL.y * H, K.SEAL.r * W * .97, 0, 7); y.fill(); y.restore();
    lay(x); all(x => { x.save(); x.fillStyle = INK; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = `900 ${W * .0265}px ${K.fat('1')}`; big.forEach(([a, b, v]) => x.fillText(v, a, b + W * .0096)); x.restore(); }); }

  /* 骰子压印：没有墨，铁钳子夹出来的 */
  function pinch(x, W, H, T, D) { const V = K.rolls(T); if (!V.length) return; const z = W * .056, F = facets(z), Q = F[0], mid = f => [0, 1].map(i => (f[0][i] + f[1][i] + f[2][i]) / 3); x.save(); x.translate(W * .922, H * .735); x.rotate(-.12); x.lineJoin = 'round'; x.beginPath(); poly(x, K.HEX.map(p => [p[0] * z * 1.12, p[1] * z * 1.12])); x.fillStyle = 'rgba(247,235,203,.62)'; x.fill();
    F.forEach(f => { const [a, b] = mid(f), l = (-a * .6 - b * .8) / z; x.beginPath(); poly(x, f); x.fillStyle = l > 0 ? `rgba(255,250,228,${(.55 * l).toFixed(3)})` : `rgba(96,60,22,${(-.34 * l).toFixed(3)})`; x.fill(); }); const ridge = go => { for (const [o, c] of [[-.55, 'rgba(255,251,234,.95)'], [.42, 'rgba(84,52,18,.62)']]) { x.save(); x.translate(o * .8, o); x.strokeStyle = x.fillStyle = c; go(); x.restore(); } };
    ridge(() => { x.lineWidth = Math.max(1 / D, .6); x.beginPath(); F.forEach(f => poly(x, f)); x.stroke(); }); ridge(() => { x.font = `900 ${z * .39}px ${K.fat('1')}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; V.forEach((v, i) => { const [a, b] = mid([F[3], F[1], F[2]][i]); x.fillText(v, a, b + z * .12); }); K.paw(x, 0, 0, z * .15); }); x.restore(); }

  /* 印：盖得重。墨从边上挤出来一圈，往纸里洇 */
  function stamp(x, W, H, k, T) { const {SEAL, cv, names, fat, TAU} = K, d = SEAL.r * 2 * W / .96, s = cv(d * k, d * k), z = s.width / k, X = SEAL.x * W - z / 2, Y = SEAL.y * H - z / 2; STAMP.draw(s, {stop: names(T)[1], date: T.date, route: T.name, ink: BOOK2.ghost ? 'rgba(92,66,34,.8)' : RED, font: fat, seed: T.seed, mark: 'paw', ghost: !!BOOK2.ghost}); if (BOOK2.ghost) return x.drawImage(s, X, Y, z, z);
    x.save(); x.globalCompositeOperation = 'multiply'; for (const [r, a, n] of [[.0052, .016, 14], [.0022, .05, 10]]) { x.globalAlpha = a; for (let i = 0; i < n; i++) { const t = i / n * TAU + r * 900; x.drawImage(s, X + Math.cos(t) * r * W, Y + Math.sin(t) * r * W, z, z); } } x.globalAlpha = .55; x.drawImage(s, X, Y, z, z); x.globalCompositeOperation = 'source-over'; x.globalAlpha = .94; x.drawImage(s, X, Y, z, z); x.restore(); }

  /* ---------- 贴上去的：照片旧了，胶带黄了，回形针锈了 ---------- */
  function old(c, W, k, R) { const x = c.getContext('2d'), w = c.width / k, h = c.height / k; x.save(); x.setTransform(k, 0, 0, k, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = 'rgba(240,214,164,.42)'; x.fillRect(0, 0, w, h); let g = x.createLinearGradient(0, 0, w * .4, h); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(150,110,60,.20)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'source-over'; x.lineCap = x.lineJoin = 'round';
    /* 药膜的细裂：从折过的那一角往里爬，跟着折痕的方向，弯弯曲曲，越走越细，会分岔 */
    const crack = (a, b, r, l, z) => { let t = 0; const st = W * .0042; while (t < l) { const n = 1 - t / l; r += (R() - .5) * .85; const u = a + Math.cos(r) * st, v = b + Math.sin(r) * st; x.lineWidth = (.18 + .34 * n) * z; x.strokeStyle = `rgba(247,236,212,${(.20 + .42 * n).toFixed(2)})`; x.beginPath(); x.moveTo(a, b); x.lineTo(u, v); x.stroke(); if (z > .6 && R() < .10) crack(u, v, r + (R() < .5 ? -.8 : .8), l * .28 * n, z * .6); a = u; b = v; t += st; r += (-.86 - r) * .12; } }; { const q0 = W * .06; for (let i = 0; i < 4; i++) { const u = (i + .5) / 4; crack(w - q0 * (1 - u), h - q0 * 1.15 * u, -.86 - .5 + u, W * (.05 + R() * .07), 1); } }
    /* 折过的一角 */ const q = W * .06; x.strokeStyle = 'rgba(255,250,236,.85)'; x.lineWidth = .9; x.beginPath(); x.moveTo(w - q, h); x.lineTo(w, h - q * 1.15); x.stroke(); x.strokeStyle = 'rgba(70,46,20,.35)'; x.lineWidth = .6; x.beginPath(); x.moveTo(w - q + 1, h); x.lineTo(w, h - q * 1.15 + 1.1); x.stroke(); g = x.createLinearGradient(w, h, w - q * .5, h - q * .55); g.addColorStop(0, 'rgba(90,60,24,.30)'); g.addColorStop(1, 'rgba(90,60,24,.04)'); x.fillStyle = g; x.beginPath(); x.moveTo(w - q, h); x.lineTo(w, h - q * 1.15); x.lineTo(w, h); x.fill(); x.restore(); return c; }
  function tape(W, k, w, h, R) { const p = 3, c = K.cv((w + p * 2) * k, (h + p * 2) * k), x = c.getContext('2d'); x.scale(k, k); x.translate(p, p); const L = [], Q = [], n = 9; for (let i = 0; i <= n; i++) { L.push([(i & 1) * 1.7 + R() * .7, h * i / n]); Q.push([w - (i & 1) * 1.7 - R() * .7, h * (1 - i / n)]); } const shape = () => { x.beginPath(); L.concat(Q.map(q => q)).forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](...(i <= n ? L[n - i] : Q[2 * n + 1 - i]))); x.closePath(); }; x.save(); x.shadowColor = 'rgba(30,18,6,.45)'; x.shadowBlur = 2.2 * k; x.shadowOffsetX = .8 * k; x.shadowOffsetY = 1.2 * k; shape(); x.fillStyle = 'rgba(208,170,96,.70)'; x.fill(); x.restore(); shape(); x.save(); x.clip();
    let g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,240,196,.28)'); g.addColorStop(.16, 'rgba(255,240,196,.10)'); g.addColorStop(.8, 'rgba(120,76,20,.05)'); g.addColorStop(1, 'rgba(90,54,14,.22)'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { const a = R() * w, d = R() * 14 - 7; x.strokeStyle = i & 1 ? 'rgba(255,248,220,.22)' : 'rgba(110,68,16,.13)'; x.lineWidth = .3 + R() * .5; x.beginPath(); x.moveTo(a, -1); x.quadraticCurveTo(a + d, h * .5, a + d * .4, h + 1); x.stroke(); } for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(74,48,18,${(.12 + R() * .3).toFixed(2)})`; x.beginPath(); x.arc(R() * w, (R() < .5 ? R() * .12 : 1 - R() * .12) * h, .25 + R() * .6, 0, 7); x.fill(); } x.restore(); return {c, w: w + p * 2, h: h + p * 2}; }
  function clip(W, k) { const w = W * .052, h = W * .150, c = K.cv(w * k, h * k), x = c.getContext('2d'); x.scale(k, k); x.lineCap = x.lineJoin = 'round'; const m = w / 2, wire = () => { const a = w * .30, b = w * .19, t = h * .10, e = h * .94; x.beginPath(); x.moveTo(m - a, h * .34); x.lineTo(m - a, e - a); x.arc(m, e - a, a, Math.PI, 0, true); x.lineTo(m + a, t + a); x.arc(m + a - (a + b) / 2, t + (a + b) / 2, (a + b) / 2, 0, Math.PI, true); x.lineTo(m - b, h * .74 - b * .9); x.arc(m - b + b * .9, h * .74 - b * .9, b * .9, Math.PI, 0, true); x.lineTo(m + b * .8, h * .30); };
    const s = W * .0088; x.save(); x.translate(1.3, 1.9); x.strokeStyle = 'rgba(24,14,4,.38)'; x.lineWidth = s * 1.25; wire(); x.stroke(); x.restore(); for (const [o, u, col] of [[0, 1, '#4a4238'], [-.25, .72, '#8d8474'], [-.5, .30, '#f0e8d6']]) { x.save(); x.translate(o, o); x.strokeStyle = col; x.lineWidth = s * u; wire(); x.stroke(); x.restore(); } x.globalCompositeOperation = 'source-atop'; const R = rng(41); for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(150,66,20,${(.2 + R() * .45).toFixed(2)})`; x.beginPath(); x.arc(R() * w, R() * h * .55, .4 + R() * 1.6, 0, 7); x.fill(); } return {c, w, h}; }

  /* ---------- 摊平的两页 ---------- */
  async function paint(T, Z, kit, film) { K = kit; const {cv, SHOT, RAD} = K, {sw, sh, D, W, H, k} = Z, ms = {}; let t0 = performance.now(); const lap = n => { const t = performance.now(); ms[n] = Math.round(t - t0); t0 = t; }, beat = async () => { await new Promise(r => setTimeout(r)); t0 = performance.now(); }, seed = T.seed || 1, mk = T.map || 'demo';
    const map = fetch(`assets/rmap/${mk}-schematic.json`).then(r => r.ok ? r.json() : null).catch(() => null).then(g => g || K.lines(T));
    const [, , , ps, G, ...pets] = await Promise.all([K.hei(), null, null, BOOK2.bare ? [] : K.pick(T), map, ...(BOOK2.bare || T.pet == null ? [] : BOOK2.PETS.filter(q => q.on).map(q => K.sticker(q, D * 1.5)))]); lap('等图');
    const c = cv(W * k, H * 2 * k), x = c.getContext('2d'), sy = H * 2 / W; x.imageSmoothingQuality = 'high'; x.drawImage(bake(c.width, c.height, 1, sy, seed, PAPER), 0, 0); lap('纸'); await beat();
    x.setTransform(k, 0, 0, k, 0, H * k); x.globalCompositeOperation = 'multiply'; { const q = cv(c.width, c.height), y = q.getContext('2d'); y.setTransform(k, 0, 0, k, 0, H * k); plates(y, W, H, D); marks(y, W, H); if (G) land(y, W, H, D, k, G, rng(seed + 21)); y.globalCompositeOperation = 'destination-out'; y.fillStyle = '#000'; y.globalAlpha = .34; y.fillRect(W * .035, H * .24, W * .40, H * .40); y.globalAlpha = .5; y.beginPath(); if (!BOOK2.ghost) y.arc(K.SEAL.x * W, K.SEAL.y * H, K.SEAL.r * W * .97, 0, 7); y.fill(); y.fillRect(W * .035, H * .872, W * .93, H * .046); x.drawImage(q, 0, -H, W, H * 2); } lap('底纹'); await beat();
    x.globalCompositeOperation = 'source-over'; const len = G ? K.walked(G, T).len : (T.km || 0) * 1000; 
    /* 印要盖的那一小块，另存一份没盖的：翻开时用它，盖下去才换成盖好的 */ let bare = null, bx = null, pt = [0, 0, 1, 1]; if (!BOOK2.ghost) { const r = K.SEAL.r * W * 1.12 * k, a = Math.floor(K.SEAL.x * W * k - r), b = Math.floor((H + K.SEAL.y * H) * k - r), n = Math.ceil(r * 2), m = Math.min(n, c.width - a), l = Math.min(n, c.height - b); bare = cv(m, l); bx = bare.getContext('2d'); bx.drawImage(c, a, b, m, l, 0, 0, m, l); bx.setTransform(k, 0, 0, k, -a, H * k - b); pt = [a / c.width, b / c.height, m / c.width, l / c.height]; }
    if (G) route(x, W, H, k, G, T, rng(seed + 5), bx); lap('铅笔'); await beat();
    stamp(x, W, H, k, T); lap('印'); await beat(); for (const q of [x, bx]) { if (!q) continue; pinch(q, W, H, T, D); K.words(q, W, H, T, INK, G ? (len / 1000).toFixed(1) : T.km); K.code(q, W, H, T, INK, len); q.globalAlpha = .5; K.code(q, W, H, T, INK, len); q.globalAlpha = 1; } lap('字');
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-out'; { const q = Math.round(W * .2 * k); x.drawImage(bake(q, q, 1, H / W, seed, HOLE), c.width - q, c.height - q); } lap('烧'); await beat();
    const more = film ? {} : null; if (film) { const same = () => { const o = cv(c.width, c.height), y = o.getContext('2d'); y.imageSmoothingQuality = 'high'; return [o, y]; }, unit = y => y.setTransform(k, 0, 0, k, 0, H * k), hole = (y, both) => { const q = Math.round(W * .2 * k), b = bake(q, q, 1, H / W, seed, HOLE); y.setTransform(1, 0, 0, 1, 0, 0); y.globalCompositeOperation = 'destination-out'; y.drawImage(b, c.width - q, c.height - q); if (both) { y.setTransform(1, 0, 0, -1, 0, 0); y.drawImage(b, c.width - q, -q); } };
      /* map 只有江、街和红铅笔，结尾那张地图褪进来时垫在底下；wait 就是静图，只差那枚印；clean 清点那两页 */
      { const [o, y] = same(); y.drawImage(bake(c.width, c.height, 1, sy, seed, PAPER), 0, 0); unit(y); y.globalCompositeOperation = 'multiply'; G && land(y, W, H, D, k, G, rng(seed + 21)); y.globalCompositeOperation = 'source-over'; G && route(cv(1, 1).getContext('2d'), W, H, k, G, T, rng(seed + 5), y); hole(y); more.map = o; } await beat();
      { const [o, y] = same(); y.drawImage(c, 0, 0); if (bare) y.drawImage(bare, Math.round(pt[0] * c.width), Math.round(pt[1] * c.height)); hole(y); more.wait = o; } await beat();
      { const [o, y] = same(); y.drawImage(bake(c.width, c.height, 1, sy, seed + 38, PAPER2), 0, 0); unit(y); y.globalCompositeOperation = 'multiply'; const [q, z] = same(); unit(z); plates(z, W, H, D); y.globalAlpha = .46; y.drawImage(q, 0, -H, W, H * 2); y.globalAlpha = 1; hole(y, 1); more.clean = o; } lap('另外三张'); }
    const R = rng(seed + 9), cards = ps.map((im, i) => ({c: old(K.print(W, k, im, SHOT[i]), W, k, R), x: SHOT[i].x * W, y: SHOT[i].y * W, w: SHOT[i].w * W, h: SHOT[i].q * W, r: SHOT[i].r * RAD, print: 1, t: 1400 + i * 170})), put = (o, x, y, r, t) => cards.push({c: o.c, x: x * W, y: y * W, w: o.w, h: o.h, r: r * RAD, t});
    if (ps[0]) { put(tape(W, k, W * .150, W * .046, R), SHOT[0].x - .170, SHOT[0].y - .217, -44, 1700); put(tape(W, k, W * .140, W * .046, R), SHOT[0].x + .178, SHOT[0].y + .233, -40, 1770); } if (ps[1]) { put(clip(W, k), SHOT[1].x - .110, SHOT[1].y - .222, 2, 1850); }
    pets.filter(Boolean).forEach(p => cards.push({c: p.c, x: Math.min(p.q.x * W, W - p.q.w * .5), y: Math.min(p.q.y * W, -p.q.w * .64), w: p.w, h: p.h, r: p.r * RAD, t: 2010})); if (pets.length) STICK.free(); lap('照片');
    const desk = bake(sw * D, sh * D, 1, sh / sw, seed, TIN(tone.rgb.map((v, i) => v * [.95, 1, .95][i]))); lap('桌面'); let tool = null; if (!BOOK2.ghost && !DICE.still()) { await beat(); tool = SEAL.tool(T, {kind: 0}); lap('印章'); }
    return {sheet: c, more, G, foil: bare || cv(1, 1) /* 还没盖印的那一小块 */, pt, tool, desk, tone, ink: INK, cards, credit: G ? (/「(.+?)」/.exec((G._ || {})['来源'] || '') || [, (G._ || {})['来源'] || ''])[1] : '', Z, ms}; }

  /* ---------- 封皮：平纹帆布，一根根纱；白漆是隔着漏版喷的，只沾在纱的顶上；边缝过一道，角和边磨白 ---------- */
  const CLOTH = `void main(){vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/R*S;vec2 wv=p+vec2(F(p*7.)-.5,F(p*7.+9.)-.5)*.006,u=wv/.0062,i=floor(u),f=fract(u);float ck=mod(i.x+i.y,2.);float ax=sin(3.1416*f.x),ay=sin(3.1416*f.y);float top=ck>.5?pow(ax,.7)*(.45+.55*ay):pow(ay,.7)*(.45+.55*ax);float th=ck>.5?H(vec2(i.x,3.)):H(vec2(7.,i.y));float fz=N(p*vec2(900.,240.))*.5+N(p*vec2(240.,900.))*.5;
    vec3 c=vec3(.315,.322,.215)*(.80+.34*th)*(.82+.3*F(p*5.));float e=min(min(p.x,S.x-p.x),min(p.y,S.y-p.y)),w=F(p*11.+2.),hem=.034;
    /* 磨白：边、角、折过的地方 */float cr=length(vec2(max(.10-min(p.x,S.x-p.x),0.),max(.10-(S.y-p.y),0.))),wear=smoothstep(.022,.0,e+(w-.5)*.03)+smoothstep(.045,.12,cr+(w-.5)*.09)*.9+smoothstep(.60,.76,F(p*vec2(3.,7.)+4.))*.45;wear=clamp(wear,0.,1.);c=mix(c,vec3(.62,.585,.44)*(.8+.4*th),wear*(.35+.65*top));
    c*=1.-.42*smoothstep(.56,.72,F(p*3.1+13.))*(1.-wear);
    /* 白漆 */vec4 m=texture2D(M,p/S);float pt=m.a*smoothstep(.10,.34,top+.55*(F(p*24.)-.36)-wear*.35)*(1.-.75*smoothstep(.57,.66,F(p*15.+31.)));c=mix(c,vec3(.90,.875,.79)*(.86+.14*th),pt*.95);float mist=0.;for(int n=0;n<8;n++){float t=float(n)*.785;mist+=texture2D(M,(p+vec2(cos(t),sin(t))*.011)/S).a;}c=mix(c,vec3(.82,.80,.70),(1.-m.a)*mist/8.*.22*step(.55,H(floor(p*560.))));
    c*=.52+.60*top;c*=.92+.16*fz;
    /* 包边和缝线 */float hd=abs(e-hem);c*=1.-.45*exp(-pow((e-hem-.004)/.0028,2.));c*=1.+.22*exp(-pow((e-hem+.006)/.005,2.));float al=(p.x<hem+.004||S.x-p.x<hem+.004)?p.y:p.x,se=e-hem+.0085,sl=fract(al/.0165+(H(vec2(floor(al/.0165),1.))-.5)*.05);float st=smoothstep(.0022,.0012,abs(se))*smoothstep(.10,.16,sl)*smoothstep(.86,.80,sl);c*=1.-.5*smoothstep(.004,.001,abs(se-.0012))*smoothstep(.05,.1,sl)*smoothstep(.95,.9,sl);c=mix(c,vec3(.70,.65,.45)*(.7+.45*sin(3.14*sl))*(1.-.35*smoothstep(0.,.002,se)),st);
    gl_FragColor=vec4(c*1.18,1.);}`;
  function front(W, H, E, k, D, T) { const w = W + E * 2, h = H + E, m = K.cv(w * k, h * k), x = m.getContext('2d'); x.scale(m.width / w, m.height / h); x.fillStyle = x.strokeStyle = '#fff'; x.translate(w / 2, h / 2);
    /* 漏版的字：笔画里留着连版的筋 */ const y = T.date.split('.')[0], z = W * .150; x.lineJoin = 'miter'; x.lineWidth = W * .017; x.beginPath(); poly(x, K.HEX.map(p => [p[0] * z, p[1] * z])); x.stroke(); K.paw(x, 0, W * .004, z * .56); x.font = `900 ${W * .165}px ${K.fat(y)}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; const b = W * .06; x.fillText(y.slice(0, 2), -W * .305, b); x.fillText(y.slice(2), W * .305, b); x.globalCompositeOperation = 'destination-out'; for (const a of [-1, 1]) { const dx = a * W * .305; [-.052, .052].forEach(q => x.fillRect(dx + q * W - W * .0045, -W * .2, W * .009, W * .4)); } for (let i = 0; i < 3; i++) { x.save(); x.rotate(i * Math.PI / 3); x.fillRect(-W * .0055, -z * 1.2, W * .011, z * .36); x.fillRect(-W * .0055, z * .84, W * .011, z * .36); x.restore(); }
    return bake(w * k * .75, h * k * .75, w / W, h / W, T.seed || 1, CLOTH, m); }

  /* ---------- 桌面：刷过漆的铁皮，颜色跟封面走。漆一层层磨薄，磨穿的地方是亮的钢，边上一圈底漆；划痕顺着一个方向 ---------- */
  const TIN = c => `mat2 r2=mat2(.8,.6,-.6,.8);float V(vec2 p){return .5*N(p)+.5*N(r2*p*1.13+5.);}
  /* 漆还剩多厚：小于 0 就磨穿了。中间放护照和标题，磨得少 */float coat(vec2 p){float y=p.y/S.y,k=.045*(smoothstep(.02,.14,y)*(1.-smoothstep(.80,.96,y)));return .612+k-(F(r2*p*2.3+1.)*.60+F(r2*p*7.+7.)*.30+V(p*44.)*.055+V(p*120.)*.03);}
  float sc(vec2 p,float a,float g,float k){vec2 q=vec2(cos(a)*p.x+sin(a)*p.y,-sin(a)*p.x+cos(a)*p.y);q.y+=.006*N(vec2(q.x*3.,k));float i=floor(q.y*g),o=H(vec2(i,k)),l=N(vec2(q.x*(2.+3.*H(vec2(k,i)))+o*40.,i*3.1));return step(.90,o)*smoothstep(.60,.78,l)*smoothstep(1.3,.3,abs(fract(q.y*g)-.5)/g*R.x*(1.1+o*.4));}
  void main(){vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/R*S;vec3 C=vec3(${c.map(v => v.toFixed(3))});float h=coat(p),e=.0026,hx=coat(p-vec2(e,e));float br=V(vec2(p.x*4.+p.y,p.y*230.));
    vec3 paint=C*(.88+.34*F(p*1.7+3.))*(.965+.07*V(p*190.));paint*=1.+.16*smoothstep(.10,.02,h);
    vec3 steel=vec3(.215,.218,.220)*(.76+.42*br);steel=mix(steel,vec3(.150,.112,.088)*(.7+.6*V(p*70.)),smoothstep(.42,.64,F(p*15.+5.))*.85);vec3 c=mix(paint,vec3(.112,.092,.080)*(.8+.4*V(p*90.)),smoothstep(.0075,.003,h)*.8);c=mix(c,steel,smoothstep(.002,-.002,h));
    float g=smoothstep(-.002,.014,h)-smoothstep(-.002,.014,hx);c*=1.+clamp(g,-.5,.5)*.45;
    float s=max(sc(p,.31,95.,1.),max(sc(p,-.62,70.,5.)*.7,sc(p,1.32,60.,9.)*.6));c=mix(c,vec3(.46,.46,.44),s*.34*smoothstep(.0,.02,h));c*=1.-.32*smoothstep(.46,.70,F(p*2.7+19.));
    gl_FragColor=vec4(c,1.);}`;

  /* ---------- 灯：一盏提灯挂在左上，晃的时候光、影子、折痕的明暗一起走 ---------- */
  const lib = L => L.replace('uniform vec4 uK;', `uniform vec4 uK;uniform mat3 uM;uniform vec3 uLamp;uniform vec2 uBeam;uniform vec2 uS;uniform float uDk;
  float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y);}
  float n1(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+1.),f.x),f.y);}
  /* n 是看的人那边的法线。近处暖，远处冷下去；灯罩的几根铁条投出很淡的影 */
  vec3 lamp0(vec3 n,float am){float W=uB.x*2.;vec3 d=uLamp*W-vP;float r=length(d)/W,l=max(dot(n,uM*normalize(d)),0.);vec2 q=vP.xy-uLamp.xy*W;float bar=1.-.10*smoothstep(.55,.95,cos(atan(q.y,q.x)*9.+uLamp.x*5.));return mix(vec3(.60,.70,.84),vec3(1.),smoothstep(3.4,1.9,r))*am+vec3(1.04,.94,.76)*l*bar*1.16*pow(1.82/r,1.05);}
  /* 刚亮起来的那一下：一道光从封面上扫过去，桌面只沾到一点 */
  vec3 lamp(vec3 n,float am){float W=uB.x*2.,l=max(dot(n,uM*normalize(uLamp*W-vP)),0.);return lamp0(n,am)+vec3(1.,.82,.54)*uBeam.y*exp(-pow((vP.x*.62+vP.y*.78)/W-uBeam.x,2.)/.045)*(.35+l);}`).replace('p-a.xy-o*W', 'p-a.xy-o*W*uS').replace('(p.y-.97*d)', '(p.y-.97*uS.y*d)').replace('p.x-.40*z', 'p.x-.40*uS.x*z');
  const make = L0 => { const L = lib(L0); return {
    desk: L + `void main(){vec3 c=texture2D(uT,vec2(gl_FragCoord.x/uZ.x,1.-gl_FragCoord.y/uZ.y)).rgb;float W=uB.x*2.,h=uB.y+uB.z,d=.080*W*uS.y;vec2 p=vP.xy;float a=span(p.x-.034*W*uS.x,uB.x+uB.z,.030*W)*span(p.y-h*.5-d,h*.5,.030*W),b=slab(p,d,.026*W),t=span(p.x-.007*W,uB.x+uB.z,.010*W)*span(p.y-h*.5-.014*W,h*.5,.010*W);float k=1.-(1.-.62*a)*(1.-.60*b*(1.-a))*(1.-.45*t);c*=lamp0(normalize(uM*vec3(0.,0.,1.)),.30)*1.55;c*=mix(vec3(1.),vec3(.10,.09,.10),k);c=mix(c,vec3(.02),uDk);gl_FragColor=vec4(c,1.);}`,
    plate: L + `void main(){float d=rr(vL,uB.xy+uB.z,uB.w+uB.z)+(n1(vL*.9)-.5)*1.1,a=cover(d);vec2 u=vL/2.1;float w=.62+.38*abs(sin(3.1416*u.x)*sin(3.1416*(u.y+step(1.,mod(floor(u.x),2.)))));vec3 c=mix(vec3(.30,.31,.19),vec3(.60,.56,.41),smoothstep(-1.8,-.2,d)*.8*n1(vL*.12))*w;c*=lamp(normalize(vN),.34);c*=1.-.6*cards(vL);gl_FragColor=vec4(c*a,a);}`,
    front: L + `uniform float uBk;void main(){if(uBk>.5&&!gl_FrontFacing)discard;float d=rr(vL,uB.xy+uB.z,uB.w+uB.z)+(n1(vL*.9)-.5)*1.2,a=cover(d);vec3 c=four(uT,vU).rgb;c*=lamp(normalize(-vN),.36);gl_FragColor=vec4(c*a,a);}`,
    side: L + `uniform vec3 uI;void main(){vec3 c=uI;if(uI.x>.5)c*=.66+.34*step(.42,fract(vU.y*5.+n1(vec2(vU.x*3.,vU.y*4.))*.5));c*=lamp(normalize(vN),.40);gl_FragColor=vec4(c,1.);}`,
    /* 烧穿的那一角看见的是后面的帆布封皮 */
    under: L + `void main(){float d=rr(vL,uB.xy-.6,uB.w),a=cover(d),W=uB.x*2.;vec2 q=vL/W-vec2(.5,uB.y/W),u=vL/2.1;float r=length(q*vec2(.6,1.));vec3 c=vec3(.60,.50,.33)*.8,k=mix(vec3(.30,.31,.19),vec3(.56,.53,.38),n1(vL*.10)*.6)*(.55+.55*abs(sin(3.1416*u.x)*sin(3.1416*(u.y+step(1.,mod(floor(u.x),2.))*.5))));/* 上面那层纸的边投下来的影 */k*=mix(1.15,.34,smoothstep(.022,.050,r+(q.x+q.y)*.12));c=mix(k,c,step(.12,r));c*=lamp(normalize(vN),.36);gl_FragColor=vec4(c*a,a);}`,
    page: L + `uniform float uF_low;uniform sampler2D uFo;uniform vec4 uPt,uInk;uniform vec3 uSt;uniform vec4 uOv,uWt,uPa,uPf,uPv;uniform mat3 uPc;uniform vec3 uPe;uniform sampler2D uPl;uniform float uRg,uRm;
      /* 结尾那张地图：页上的一点 → 米 → 那台镜头里的位置。uPa：在不在、褪了多少、边毛不毛 */
      vec4 plate(vec2 l){vec3 d=vec3((l.x-uPf.x)/uPf.z,(uPf.y-l.y)/uPf.z,0.)-uPe,q=d*uPc;vec2 u=vec2(q.x/q.z,-q.y/q.z)*.5+.5;float e=min(u.x,1.-u.x),m=smoothstep(-.001,.004+.02*uPa.z,e-(.012+.075*n1(l*.05)+.03*n1(l*.21))*uPa.z)*step(uPv.x,u.y)*step(u.y,uPv.y);return vec4(texture2D(uPl,vec2(u.x,(u.y-uPv.x)/(uPv.y-uPv.x))).rgb,m*uPa.x);}
      /* uPt 没盖印的那一小块在哪；uInk 洇开了几成（1 就是盖好晾干的）、多湿、压得多深、盖下去没有；uSt 印的圆心和半径 */
      void main(){if(uWt.z*(gl_FrontFacing?1.:-1.)<0.)discard;float W=uB.x*2.,d=rr(vL,uB.xy,uB.w)+(n1(vL*.55)-.5)*1.3,a=cover(d),y=abs(vL.y)/W;vec2 uv=vec2(vL.x/W+.5,vL.y/(uB.y*2.)+.5);vec4 t=four(uT,uv);vec3 n=normalize(vN);if(uWt.w>.5)n=-n;
      /* 夜里的地图褪成一张旧的单色印刷，再褪干净，剩下红铅笔。纸吃墨不匀，褪得有先有后 */vec4 pl=vec4(0.);float raw=0.;if(uPa.x>0.){pl=plate(vL);float g=n1(vL*.045)*.6+n1(vL*.17)*.4,s=uPa.y*1.3-g*.3,lu=pow(clamp(dot(pl.rgb,vec3(.3,.5,.2))*1.5,0.,1.),.7);raw=pl.a*(1.-smoothstep(.04,.52,s));vec3 pr=mix(vec3(.20,.33,.34),vec3(1.02,1.,.97),lu);t.rgb*=mix(vec3(1.),pr,pl.a*(1.-smoothstep(.40,1.,s)));}
      float ink=0.,rim=0.;vec2 rd=vL-uSt.xy;
      if(uF_low>.5&&uInk.x<1.){vec2 q=(uv-uPt.xy)/uPt.zw;vec4 b=four(uFo,q);if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.){float a=clamp(dot(b.rgb-t.rgb,vec3(-.1,.8,.8)),0.,1.),th=mix(.62,-.2,uInk.x),R=length(rd),e=(R-uSt.z*.985)/W+(n1(vL*.33)-.5)*.010+(n1(vL*1.1)-.5)*.004,w=.003+.013*uInk.x;float rg=uInk.w*(1.-smoothstep(uRg-W*.02,uRg,R+(n1(vL*.3)-.5)*W*.03));ink=a*rg;
        t.rgb=mix(b.rgb,t.rgb,rg*max(smoothstep(th,th+.2,a),/* 印里头的铅笔当场就让开 */smoothstep(.02,.10,dot(t.rgb-b.rgb,vec3(.33)))));/* 湿的时候深一点；边上多出来的墨往纸里爬，干了就淡下去 */t.rgb*=mix(vec3(1.),vec3(.74,.55,.55),ink*uInk.y);t.rgb*=mix(vec3(1.),vec3(.86,.36,.30),rg*uInk.y*.62*exp(-e*e/(w*w)));}}
      rim=exp(-pow((length(rd)-uSt.z*1.01*uRm)/(W*.016*mix(.45,1.,uRm)),2.))*uInk.z*step(.5,uF_low);
      /* 折过、攥过的纸：平的地方也不平 */vec2 p=vL/W;float f=p.x;n.x+=sign(f)*.13*exp(-abs(f)/.055);float g=p.y+.318;n.y+=sign(g)*.11*exp(-abs(g)/.05)*step(p.y,-.02);vec2 e=vec2(.012,0.),u=p*5.5;float z0=abs(n1(u)-.5)+.5*abs(n1(u*2.3+7.)-.5),zx=abs(n1(u+e.xy*5.5)-.5)+.5*abs(n1((u+e.xy*5.5)*2.3+7.)-.5),zy=abs(n1(u+e.yx*5.5)-.5)+.5*abs(n1((u+e.yx*5.5)*2.3+7.)-.5);n=normalize(n+vec3(z0-zx,z0-zy,0.)*.62);
      /* 盖下去那一下纸陷一圈 */n=normalize(n+vec3(rd/max(length(rd),1.),0.)*rim*.9);vec3 c=t.rgb*lamp(n,.34);c+=vec3(1.,.86,.72)*ink*uInk.y*.22*pow(max(dot(n,normalize(normalize(uM*uLamp)+vec3(0.,0.,1.))),0.),24.);c*=1.-.34*exp(-y/.007)-.13*exp(-y/.036);float k=cards(vL);if(uF_low>.5){float q=slab(vP.xy,0.,1.5)*uO.w;k=1.-(1.-k)*(1.-.62*q);}c*=mix(vec3(1.),vec3(.27,.21,.17),k*.92);c*=1.-.16*smoothstep(-2.4,0.,d);c*=uWt.y>0.?uWt.y:1.;if(uWt.w>.5)c=mix(c,vec3(.80,.755,.63)+(c-vec3(.80,.755,.63))*.42,step(.0,c-vec3(.80,.755,.63)));float al=mix(t.a,1.,raw);c=mix(c,pl.rgb,raw);if(uOv.x>0.)a*=uOv.x;gl_FragColor=vec4(c*a,al*a);}`,
    card: L + `uniform float uI1,uFd,uA1;void main(){vec4 t=four(uT,vU);vec3 n=normalize(vN);t.rgb*=mix(vec3(1.),lamp(n,.40),.86);float s=band(vL,n);t.rgb+=(t.a-t.rgb)*exp(-s*s/.03)*uI1;gl_FragColor=t*uFd*uA1;}`}; };

  /* ---------- 弯：帆布是软的。整片从中缝往外一路弯过去，uBd 是最外边比中缝多转了多少 ---------- */
  const bendVS = VS => VS.replace('vec3 fold(vec3 p){return uF.x>0.?p:', () => `uniform vec4 uB;uniform float uBd;
  vec3 fold(vec3 p,float v){if(uF.x<0.&&abs(uBd)>1e-3){float a=atan(uF.z,uF.y),k=uBd/uB.y,t=a+k*v;return vec3(p.x,-(sin(t)-sin(a))/k+p.z*sin(t),-(cos(t)-cos(a))/k+p.z*cos(t));}return uF.x>0.?p:`).replace('vP=fold(a);vN=uM*fold(aN);', () => `vP=fold(a,a.y);vN=aN;if(uF.x<0.){float t=atan(uF.z,uF.y)+uBd*(aP.y+uD.y)/uB.y;vN=vec3(aN.x,-aN.y*cos(t)+aN.z*sin(t),aN.y*sin(t)+aN.z*cos(t));}vN=uM*vN;`);
  /* 平的那几片横着多切几刀，才弯得过去 */
  function mesh(M, put, gridOf, {W, H, E, r, TP, TC}) { const n = 28, flat = (w, h, z) => put(gridOf(1, n, (a, b) => [(a - .5) * w, b * h, z], (a, b) => [a, b])), rim = (w, h, r, h0, h1) => { const P = [], T4 = Math.PI / 2; for (let i = 0; i <= n; i++) P.push([-w, (h - r) * i / n, -1, 0]); for (let i = 1; i <= 8; i++) { const t = i / 8 * T4; P.push([-w + r - Math.cos(t) * r, h - r + Math.sin(t) * r, -Math.cos(t), Math.sin(t)]); } for (let i = 0; i <= 8; i++) { const t = i / 8 * T4; P.push([w - r + Math.sin(t) * r, h - r + Math.cos(t) * r, Math.sin(t), Math.cos(t)]); } for (let i = n - 1; i >= 0; i--) P.push([w, (h - r) * i / n, 1, 0]); const A = [], I = []; P.forEach(([x, v, a, b], i) => { A.push(x, v, h0, a, b, 0, i, 0, x, v, h1, a, b, 0, i, 1); if (i) { const q = i * 2 - 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }); return put({A: new Float32Array(A), I: new Uint16Array(I)}); };
    M.under = flat(W, H, 0); M.plate = flat(W + E * 2, H + E, -TP); M.front = flat(W + E * 2, H + E, -TP - TC); M.block = rim(W / 2, H, r, 0, -TP); M.shell = rim(W / 2 + E, H + E, r + E, -TP, -TP - TC); }

  /* ---------- 时间 ----------
     封面先亮一下；0.4 秒起掀，布从外沿先起来，立起来时沉一下，再翻过去，外沿慢半拍，看得见布面折过来；1.12 秒中缝落平，外沿跟着拍下去，灰扬起来；
     照片、胶带、回形针、贴纸一样一样按上去；最后印章从上面砸下来，2.6 秒碰纸，整本震一下，抬走以后墨往边上洇，3.5 秒停稳 */
  const LONG = 3500, LIFT = 400, HALF = 790, HIT = 1100, PRESS = 2600, UP = 2720, sway = t => { const e = Math.pow(1 - K.cl(t / LONG), 1.5), w = t / 1000 * 6.28 / 1.25; return [Math.sin(w + .5) * .62 * e, Math.cos(w * .93 + 1.1) * .20 * e]; };
  const rest = {q: 1, v: 1, sweep: .36, shine: .16, rain: 0, sw: [0, 0], beam: [9, 0], ink: [1, 0, 0, 1], bend: 0, curl: 0, t: 1e9};
  function at(t) { const {cl, mx, sm, RAD} = K, d = Math.max(0, t - HIT), p = t - PRESS; let q, b = 0;
    if (t < HALF) { const u = cl((t - LIFT) / (HALF - LIFT)); q = .58 * (u < .5 ? 2 * u * u : 1 - 1.4 * (1 - u) * (1 - u) - .3 * (1 - u)); b = -20 * Math.sin(Math.PI * cl((t - LIFT) / 130)); } else if (t < HIT) { const u = (t - HALF) / (HIT - HALF); q = .58 + .42 * (.32 * u + .68 * Math.pow(u, 2.2)); } else q = 1 - .035 * Math.abs(Math.sin(d / 95 * 1.5708)) * Math.exp(-d / 90) * (d < 380 ? 1 : 0);
    const a = mx(180, 7, q); if (t > LIFT + 130) b = Math.min(88 * sm(LIFT + 130, HALF - 40, t) * (1 - sm(HIT - 130, HIT + 80, t)), 176 - a);
    const b1 = cl(t / 430), jolt = p > 0 ? .085 * Math.sin(p / 13) * Math.exp(-p / 58) : 0;
    return {q, v: sm(0, 1, (t - LIFT + 40) / (HIT - LIFT)) + (d ? .016 * Math.sin(d / 38) * Math.exp(-d / 80) : 0) + jolt, sweep: .36, shine: .16, rain: 0, sw: sway(t), beam: t < 430 ? [mx(-.75, 1.15, b1), 1.25 * Math.min(1, 5 * b1, 5 * (1 - b1))] : [9, 0], bend: b * RAD, curl: b > 0 ? b : 0, t,
      /* 墨：抬走那一刻边上还是齐的，往外洇，再慢慢干 */ ink: BOOK2.ghost || p >= 890 ? rest.ink : p < 0 ? [0, 0, 0, 0] : [.12 + .87 * (1 - Math.pow(1 - cl((p - 60) / 640), 2)), 1 - sm(380, 890, p), Math.exp(-Math.max(0, p - 130) / 170), 1]}; }
  const land1 = (o, q) => K.cl((o.t - q.t) / 170);
  function light(o, B) { const {W} = B.Z, [a, b] = o.sw, lx = -.78 + a, ly = -1.05 + b, pr = B.cards.filter(c => c.print), uA = new Float32Array(8); pr.forEach((c, i) => { const u = land1(o, c); if (u > 0) { const g = 1 + (1 - u) * .5; uA.set([c.x - W / 2 + (1 - u) * W * .06, c.y + (1 - u) * W * .10, c.w / 2 * g, c.h / 2 * g], i * 4); } }); const S = K.SEAL, a7 = K.mx(180, 7, o.q) * K.RAD + o.bend * .6; return {...(o.bend ? {uO: [Math.cos(a7), Math.sin(a7), K.sm(.62, 1, o.q), 1 - K.sm(.93, 1, o.q)]} : {}), uFd: 1, uDk: o.dark || 0, uRg: o.rg == null ? 1e5 : o.rg, uRm: o.rm || 1 /* 压出来的那一圈是章底那么大 */, uBeam: o.beam, uBd: o.bend, uBk: o.curl > 0 ? 1 : 0, uInk: o.ink, uPt: B.pt, uSt: [(S.x - .5) * W, S.y * B.Z.H, S.r * W], uLamp: [lx, ly, 1.42], uS: [-lx / .78, -ly / 1.05], uA}; }
  /* 贴上去的一样东西：从手里落下来，拍到纸上 */
  function card(q, i, o, u, B) { const n = land1(o, B.cards[i]); if (n <= 0) return null; if (n >= 1) return {uFd: 1}; const e = 1 - n * n, W = B.Z.W, s = 1 + e * .42, M = u.uM, p = [q.x - W / 2, q.y * u.uF[1], -q.y * u.uF[2]], sc = u.uV[3], r = [0, 1].map(j => (M[j] * p[0] + M[3 + j] * p[1] + M[6 + j] * p[2]) * sc); return {uFd: K.cl(n * 4), uV: [u.uV[0], u.uV[1], u.uV[2], sc * s], uC: [u.uC[0] - r[0] * (s - 1), u.uC[1] - r[1] * (s - 1) + e * W * .05]}; }

  /* 印那一圈上的一点，落在屏幕哪里：a、b 是半径的几倍 */
  function spot(o, B, F, a, b) { const {W, H, sw, sh} = B.Z, S = K.SEAL, P = K.pose(o.v, 0, B.Z), [x, y] = P.go([(S.x - .5 + a * S.r) * W, S.y * H + b * S.r * W, 0], K.mx(F.s0, F.s, o.v)); return [sw / 2 + x + K.mx(F.shut[0], F.open[0], o.v), sh / 2 + y + K.mx(F.shut[1], F.open[1], o.v)]; }
  /* 印章：从屏幕上边砸下来，压住，再提走。书没摊平以前标题也先不出 */
  function press(me, t, B, F) { const {cl, sm} = K, hd = me.s.querySelector('.bk-n'); if (hd) hd.style.opacity = t > HIT + 420 ? '' : sm(HIT + 120, HIT + 420, t).toFixed(3); if (!B.tool) return; const el = B.tool.el, on = t > PRESS - 270 && t < UP + 300 && !BOOK2.ghost; if (!on) { el.remove(); return; } if (el.parentNode !== me.s) me.s.append(el);
    const o = at(t), [x, y] = spot(o, B, F, 0, 0), [x1] = spot(o, B, F, 1, 0), f = cl((t - PRESS + 270) / 270), r = cl((t - UP) / 300), h = t < PRESS ? 2.3 * (1 - f * f) : t < UP ? 0 : 2.5 * r * r * (1.6 - .6 * r), k = (x1 - x) * 1.02 / 72; B.tool.set(h); el.style.transform = `translate(${(x + h * h * 12).toFixed(2)}px,${(y - h * 24 - h * h * 92).toFixed(2)}px) scale(${(k * (t >= PRESS && t < UP ? .985 : 1 + h * .10)).toFixed(4)})`; }

  /* 灰：掀到一半顿那一下，从纸的上沿抖下来一点；拍到桌上，从书的四边冲出来，先快后慢，飘一会儿落下去。每一粒在哪只跟 t 有关 */
  function over(me, t, B, F) { let c = me.dust; const T0 = t == null ? 1e9 : t; press(me, T0, B, F); if (T0 < HALF - 60 || T0 > LONG - 1) { if (c) c.style.display = 'none'; return; } const {sw, sh, D, W, H} = B.Z, ox = sw / 2, oy = sh / 2; if (!c) { c = me.dust = K.cv(sw * D, sh * D); c.className = 'bks-d'; me.s.querySelector('.bk-gl').after(c); const R = rng(B.T.seed + 31); me.puff = [];
      const o = at(HALF), P = K.pose(o.v, 0, B.Z), z = K.mx(F.s0, F.s, o.v), dx = K.mx(F.shut[0], F.open[0], o.v), dy = K.mx(F.shut[1], F.open[1], o.v), a = K.mx(180, 7, o.q) * K.RAD + o.bend * .5; for (let i = 0; i < 70; i++) { const [x, y] = P.go(K.foldP((R() - .5) * W * .98, H * (.94 + R() * .06), 0, a), z), big = i < 7; me.puff.push({t: HALF - 60 + R() * 170, x: ox + x + dx, y: oy + y + dy, a: Math.PI * (1.1 + R() * .8), v: 5 + R() * 24, r: big ? 22 + R() * 26 : .4 + R() * R() * 1.3, big, l: 420 + R() * 800, w: R() * 9, g: 40 + R() * 70, k: R()}); }
      for (let i = 0; i < 190; i++) { const e = R(), q = R() * 2 - 1, big = i < 34; let x, y, a; if (e < .5) { x = q * W * .5; y = -H; a = -Math.PI / 2 + q * .7; } else if (e < .75) { x = -W * .5; y = -H * R(); a = Math.PI + (R() - .5) * 1.1; } else { x = W * .5; y = -H * R(); a = (R() - .5) * 1.1; } me.puff.push({t: HIT, x: ox + F.open[0] + x * F.s, y: oy + F.open[1] + y * F.s, a, v: big ? 26 : 22 + R() * R() * 120, r: big ? 30 + R() * 46 : .45 + R() * R() * 1.8, big, l: 500 + R() * 1150, w: R() * 9, g: 14 + R() * 48, k: R()}); }
      /* 印砸下来，边上也溅起一点 */ for (let i = 0; i < 46; i++) { const n = R() * 6.283, [x, y] = spot(rest, B, F, Math.cos(n) * 1.02, Math.sin(n) * 1.02), big = i < 9; me.puff.push({t: PRESS, x, y, a: n, v: big ? 14 : 12 + R() * R() * 60, r: big ? 14 + R() * 16 : .4 + R() * R() * 1.3, big, l: 300 + R() * 520, w: R() * 9, g: 10 + R() * 40, k: R()}); }
      me.ball = ball(); }
    drift(me, c, T0, B); }
  const ball = () => { const b = K.cv(64, 64), y = b.getContext('2d'), g = y.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(214,196,160,1)'); g.addColorStop(.5, 'rgba(206,188,152,.35)'); g.addColorStop(1, 'rgba(200,180,140,0)'); y.fillStyle = g; y.fillRect(0, 0, 64, 64); return b; };
  function drift(me, c, T0, B) { const {sw, sh, D} = B.Z; c.style.display = ''; const x = c.getContext('2d'); x.setTransform(D, 0, 0, D, 0, 0); x.clearRect(0, 0, sw, sh); for (const p of me.puff) { const u = T0 - p.t, n = u / p.l; if (u <= 0 || n >= 1) continue; const s = p.v * (1 - Math.exp(-u / 210)), f = u / 1000, a = Math.pow(1 - n, 1.4) * K.cl(u / 45), X = p.x + Math.cos(p.a) * s + Math.sin(f * 2.4 + p.w) * 5 * f, Y = p.y + Math.sin(p.a) * s + p.g * f * f - 8 * f; if (p.big) { const q = p.r * (1 + n * 1.5); x.globalAlpha = a * .17; x.drawImage(me.ball, X - q, Y - q, q * 2, q * 2); } else { x.globalAlpha = a * (.45 + .5 * p.k); x.fillStyle = p.k > .8 ? '#fff0cc' : '#cdb98f'; x.beginPath(); x.ellipse(X, Y, p.r, p.r * (.5 + .5 * Math.abs(Math.cos(f * 7 + p.w))), p.w, 0, 7); x.fill(); } } x.globalAlpha = 1; }

  /* ---------- 整条结尾 ----------
     流程、镜头、时间都是 book.js 的 film；这里只换末世自己的：路线摆在页上哪儿、东西怎么贴上去、盖印的墨、提灯被震得晃、软封皮合上时弯过来 */
  const lay = (G, W, H) => { const f = place(W, H, G), [x, y] = f(0, 0), a = f(1000, 0); f.x = x; f.y = y; f.k = (a[0] - x) / 1000; return f; };
  /* 清点：站牌、照片用胶带和回形针固定在纸上，跟着东西后脚按下去 */
  /* 第二页的字和骰子：离纸色多远就再推远两成，纸不动 */
  function deep(c, die) { const x = c.getContext('2d'), M = x.getImageData(0, 0, c.width, c.height), d = M.data; let P = [0, 0, 0]; if (!die) { const mid = (c.height >> 1) * c.width * 4, q = []; for (let i = 0; i < c.width; i++) { const o = mid + i * 4; if (d[o + 3] > 250) q.push(o); } q.sort((a, b) => d[a] - d[b]); const o = q[q.length * .7 | 0]; if (o == null) return; P = [d[o], d[o + 1], d[o + 2]]; }
    for (let i = 0; i < d.length; i += 4) { if (die) { d[i + 3] = Math.min(255, d[i + 3] * 1.35); for (let j = 0; j < 3; j++) d[i + j] *= .7; } else if (d[i + 3] > 200) { const g = P[1] - d[i + 1], k = .2 * K.sm(24, 60, g); if (k) for (let j = 0; j < 3; j++) d[i + j] = Math.max(0, d[i + j] - (P[j] - d[i + j]) * k); } } x.putImageData(M, 0, 0); }
  function bag(b, B) { const {W, k} = B.Z, R = rng(B.T.seed + 77), out = []; b.list.forEach((q, i) => { if (!q.c) return; const flat = !q.pad /* 印在纸上的点数，不用贴 */; if (!flat) { const x = q.c.getContext('2d'); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(176,128,62,.15)'; x.fillRect(0, 0, q.c.width, q.c.height); x.restore(); } if (!q.up && (flat || q.w > q.h * 2)) deep(q.c, flat); out.push(q); if (flat) return;
      const cx = q.x + q.w / 2, cy = q.y + q.h / 2, r = q.rot * Math.PI / 180, add = (o, dx, dy, rot, t) => out.push({up: q.up, w: o.w, h: o.h, x: cx + dx * Math.cos(r) - dy * Math.sin(r) - o.w / 2, y: cy + dx * Math.sin(r) + dy * Math.cos(r) - o.h / 2, rot: q.rot + rot, at: q.at + t, pad: 0, c: o.c});
      const wide = q.w > W * .2, n = i % 3; if (q.up && wide || !q.up && n === 1) add(clip(W * (wide ? .82 : .62), k), q.w * (wide ? .24 : -.16), -q.h * .5 + W * (wide ? .036 : .03), 3, 120); else { const w = Math.min(q.w * .52, W * .13); add(tape(W, k, w, W * .034, R), (R() - .5) * q.w * .12, -q.h * .5 + W * .006, (R() - .5) * 9, 110); } });
    b.list.splice(0, b.list.length, ...out); }
  function film(me, o) { const {hk, B, F, cue, snd, root, HIT, jolt} = o, {cl, sm, mx, SEAL: S} = K, {W} = B.Z, now = {k: '', t: 0}, dust = K.cv(B.Z.sw * B.Z.D, B.Z.sh * B.Z.D), R = rng(B.T.seed + 31), D = {ball: ball(), puff: []}; dust.className = 'bks-d'; dust.style.zIndex = 5; dust.style.display = 'none'; root.append(dust);
    for (let i = 0; i < 60; i++) { const n = R() * 6.283, [x, y] = spot(rest, B, F, Math.cos(n) * .36, Math.sin(n) * .36), big = i < 12; D.puff.push({t: HIT, x, y, a: n, v: big ? 26 : 18 + R() * R() * 80, r: big ? 13 + R() * 16 : .4 + R() * R() * 1.4, big, l: 300 + R() * 560, w: R() * 9, g: 8 + R() * 36, k: R()}); }
    /* 提灯：被震一下，晃几下停住。段末正好回到原位 */ const swing = (t, a, b, s) => { if (t <= a || t >= b) return [0, 0]; const u = (t - a) / (b - a), e = Math.pow(1 - u, 1.6) * sm(0, .12, u) * s, w = (t - a) / 1000 * 6.28 / .82; return [Math.sin(w) * .5 * e, Math.sin(w * .9 + .6) * .18 * e]; };
    hk.tune = q => { const {k, t} = now; if (o.rm) return q; if (k === 'pass') { q.t = t + 215; if (q.plate) q.plate = [1, cl((t - 140) / 920), q.plate[2]]; delete q.drop; q.sw = swing(t, 860, 2280, .75); }
      else if (k === 'press') { const p = t - HIT; q.sheet = null; q.over = null; q.wet = 0; q.rm = o.TK * 1.16; q.sw = swing(t, HIT, 1680, .9); q.ink = p < 0 ? [0, 0, 0, 0] : p >= 890 ? rest.ink : [.12 + .87 * (1 - Math.pow(1 - cl((p - 60) / 640), 2)), 1 - sm(380, 890, p), Math.exp(-Math.max(0, p - 130) / 170), 1]; q.rg = p < 0 ? 0 : S.r * W * mx(o.TK, 1.35, FIN.E.out2(cl((p - 60) / 300))); if (q.mv) { q.mv = {...q.mv, y: q.mv.y * 1.5, x: p > 0 ? 2.4 * jolt(t, HIT, 70) * Math.sin(p / 15) : 0}; } }
      else if (k === 'tally') q.sw = swing(t, 120, 1700, .35);
      else if (k === 'home' && q.a != null && q.q < 1 && q.q > 0) { /* 软布面：外沿慢半拍才跟过来 */ const b = -Math.min(q.a - 3, 58 * Math.sin(Math.PI * cl(1 - q.q))) * (1 - sm(120, 168, q.a)); q.bend = b * K.RAD; q.curl = b < -1 && q.a < 100 ? 1 : 0; q.drop = [0, 1, 2].map(() => [0, 1 - sm(42, 78, q.a)]) /* 露在外面的照片边，趁甩起来那一下收掉 */; if (q.leaf) q.leaf = {...q.leaf, k: -q.bend / B.Z.H}; }
      return q; };
    for (const k of ['open', 'pass', 'press', 'tally', 'home']) { const f = me[k]; me[k] = (t, a) => { now.k = k; now.t = t; const p = t - HIT; if (k === 'press' && !o.rm && p > 0 && p < 900) drift(D, dust, t, B); else dust.style.display = 'none'; if (k === 'pass' && !o.rm) root.style.setProperty('--cr', sm(500, 900, t).toFixed(3)); else root.style.removeProperty('--cr'); if (k === 'pass' && !o.rm) cue('pass2', t, [[1805, () => snd('tick', {v: .35})], [1965, () => snd('knock', {v: .45})]]); return f(t, a); }; } }

  const X = {lay, bag, film, print: RED, seal: {kind: 0}, paint: (T, Z, kit, film) => { if (!X.fs) { X.fs = make(kit.LIB); X.vs = bendVS(kit.VS); } return paint(T, Z, kit, film); }, fs: null, vs: null, mesh, light, card, front, over, at, REST: rest, LONG, SH: [.20, .205, .12], PG: [.78, .68, .47]};
  return X;
})();

/* 纪念卡：一枚真的邮票。【seal】
   KCARD.prep(T) → 上一屏就把版做好；KCARD.show(T, {back})：一整屏
   凭什么一眼是城瘾：面值就是你走了多少分钟（走了 52 分钟，这枚邮票面值 52 分）；底下连着一条边纸，边纸上的三个色标是你掷出的三颗二十面骰，一块版印一颗。
   做法：封面在显卡里分成五块版——黄、红、蓝三块网点版（各偏一点点），一块墨版（只压线和最暗处，刻线跟着形体弯）。整张只有一处箔：面值那个数，单色淡金，手一倾才扫过一道光。
   版存成连续调的小图，网点和刻线到画的时候才算，放多大都清楚。纸是一张会弯的网格，有厚度；灯和影子照 DESK 的常数。
   背面的手写照旧（字体、墨色、排法和 keep.js 一样），只换纸和光。 */
const KCARD = (() => {
  const SW = 280, SH = 392, PIT = 14, TAB = 62, AR = [14, 14, 214, 364], PW = 900, PH_ = 1531;
  const VQ = `#version 300 es
  in vec2 a; out vec2 v; void main(){ v = a*.5+.5; gl_Position = vec4(a,0.,1.); }`;
  const HD = `#version 300 es
  precision highp float; precision highp sampler2D; in vec2 v; out vec4 o;
  float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
  float fb(vec2 p){ return ns(p)*.5+ns(p*2.03+17.)*.27+ns(p*4.1+5.)*.15+ns(p*8.3+9.)*.08; }
  float lu(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
  `;
  /* 一、把照片收成色块：四个扇区里取最匀的那个，边还是利的 */
  const FK = HD + `uniform sampler2D S; uniform vec2 px; uniform int R;
  void main(){ vec3 A=vec3(0.); float W=0.,r=float(R);
    for(int k=0;k<8;k++){ float t=float(k)*.7854; vec2 c0=vec2(cos(t),sin(t))*r*.62; vec3 m=vec3(0.),q=vec3(0.); float n=0.;
      for(int i=0;i<16;i++){ float a=float(i)*2.39996,d=sqrt((float(i)+.5)/16.); vec3 c=textureLod(S,v+(c0+vec2(cos(a),sin(a))*d*r*.62)*px,0.).rgb; float w=exp(-d*d*1.4); m+=c*w; q+=c*c*w; n+=w; }
      m/=n; q=abs(q/n-m*m); float e=sqrt(q.r+q.g+q.b),w=1./(1.+pow(e*48.,8.)); w=max(w,1e-7); A+=m*w; W+=w; }
    o=vec4(A/W,1.); }`;
  /* 二、分版。o0：黄 红 蓝 墨；o1：箔、箔的光晕、形体（很糊的明暗）、轮廓线 */
  const FP = HD.replace('out vec4 o;', 'layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;') + `uniform sampler2D S; uniform vec2 px; uniform mat3 M; uniform vec3 lv; uniform float sat,nt;
  vec3 tone(vec3 c){ c=pow(clamp((c-lv.x)/(lv.y-lv.x),0.,1.),vec3(lv.z)); float l=lu(c); c=mix(vec3(l),c,sat); return clamp(c,0.,1.); }
  float L(vec2 p,float d){ return lu(tone(textureLod(S,p,d).rgb)); }
  float ring(vec2 p,float r){ float s=0.; for(int i=0;i<8;i++){ float a=float(i)*.7854; s+=L(p+vec2(cos(a),sin(a))*r*px,0.); } return s/8.; }
  void main(){ vec3 c0=textureLod(S,v,0.).rgb,c=tone(c0); float l=lu(c);
    /* 小图的暗部有压缩留下的方块：暗处的颜色先化开，明暗只化开一半 */
    { vec3 m=vec3(0.); float n=0.; for(int i=0;i<28;i++){ float a=float(i)*2.39996,r=sqrt((float(i)+.5)/28.)*30.; vec3 z=textureLod(S,v+vec2(cos(a),sin(a))*r*px,2.5).rgb; float w=exp(-r*r/420.)*exp(-pow(lu(z-c0)*13.,2.)); m+=z*w; n+=w; } vec3 b=tone(m/max(n,1e-4)); float bl=lu(b),d=smoothstep(.55,.25,l); vec3 ch=b-bl; c=clamp(mix(c,vec3(mix(l,bl,.7))+ch,d),0.,1.); l=lu(c); }
    /* 夜里的画：灯和灯照到的地方是暖的，正中只剩一点点黄，不是纸白 */
    float gw=L(v,4.)*.4+L(v,5.2)*.35+L(v,6.2)*.25; if(nt>.5){ float w=smoothstep(.42,.95,l)*.55+smoothstep(.35,.8,gw)*.45; c*=mix(vec3(1.),vec3(1.05,.87,.52),w*(1.-.2*smoothstep(.86,1.,l))); c=min(c,vec3(1.)); }
    vec3 q=clamp(M*-log(max(c,vec3(.03))),0.,1.); float k=smoothstep(.2,.02,l); q*=1.-.12*k;
    float dg=ring(v,1.2)*.5+l*.5-ring(v,3.6), key=smoothstep(.03,.12,-dg)*smoothstep(.72,.3,l);
    o0=vec4(q,k); o1=vec4(gw,l,L(v,4.5)*.5+L(v,5.5)*.3+L(v,6.5)*.2,key); }`;

  /* 三、底：从封面里取的一个深色，背后一团光；邮票挡住的地方暗下去 */
  const FG = HD + `uniform sampler2D DK; uniform vec2 res; uniform float has; uniform vec3 c0;
  void main(){ vec2 p=vec2(v.x,1.-v.y)*res; vec3 c=has>.5?texture(DK,vec2(v.x,1.-v.y)).rgb:c0; float r=length((p-res*vec2(.18,.12))/res.y); if(has<.5) c*=mix(1.22,.5,smoothstep(.05,1.02,r));
    o=vec4(c+(h1(gl_FragCoord.xy)-.5)/200.,1.); }`;
  /* 影子：把纸顺着光投到桌面上。哪一角离桌面高，那一角的影子就远、就散 */
  const VS = `#version 300 es
  in vec2 a; uniform mat3 R; uniform vec3 pos; uniform vec2 res; uniform float sc,th; uniform vec4 bd,cn; out vec2 v; out float z_;
  void main(){ vec2 e=vec2(110.); v=a*(vec2(${SW}.,th)+2.*e)-e; vec2 q=(v-vec2(${SW}.,th)*.5)*vec2(1.,-1.); vec2 ax=vec2(cos(bd.y),sin(bd.y)); float u=dot(q,ax)/150.,w=dot(q,vec2(-ax.y,ax.x))/190.; float cq=max(0.,dot(q,cn.xy)-cn.z); vec3 p=R*vec3(q,bd.x*(u*u-.35)+bd.z*u*w+cn.w*cq*cq)*sc; float z=max(0.,p.z+pos.z); z_=z;
    vec2 s=p.xy+vec2(LX,LY)*z+vec2(pos.x-res.x*.5,res.y*.5-pos.y); gl_Position=vec4(s*2./res,0.,1.); }`.replace('LX', (-DESK.L[0] / DESK.L[2]).toFixed(4)).replace('LY', (DESK.L[1] / DESK.L[2]).toFixed(4));
  const FS = HD.replace('in vec2 v;', 'in vec2 v; in float z_;') + `uniform float th,sc,al; void main(){ float b=(1.5+z_*.85)/sc,k=.52/(1.+z_/46.)+.2*exp(-z_/5.); vec2 e=min(v,vec2(${SW}.,th)-v); vec2 m=smoothstep(-b*.62,b*.62,e-2.); float edge=smoothstep(110.,70.,max(-min(e.x,e.y),0.)); o=vec4(0.,0.,0.,m.x*m.y*k*1.25*al*edge); }`;

  /* 四、纸 */
  const VC = `#version 300 es
  in vec2 a; uniform mat3 R; uniform vec3 pos; uniform vec2 res; uniform float dz,sc,th; uniform vec4 bd,cn; out vec2 v; out vec3 wN,wT,wB,wP;
  void main(){ v=a*vec2(${SW}.,th); vec2 q=(a-.5)*vec2(${SW}.,-th);
    vec2 ax=vec2(cos(bd.y),sin(bd.y)); float u=dot(q,ax)/150., w=dot(q,vec2(-ax.y,ax.x))/190.; float cq=max(0.,dot(q,cn.xy)-cn.z); float z=bd.x*(u*u-.35)+bd.z*u*w+bd.w*w*w*w+cn.w*cq*cq;
    vec2 g=ax*(2.*bd.x*u+bd.z*w)/150.+vec2(-ax.y,ax.x)*(bd.z*u+3.*bd.w*w*w)/190.+cn.xy*2.*cn.w*cq;
    vec3 n=normalize(vec3(-g,1.)); vec3 p=vec3(q,z)+n*dz; wN=R*n; wT=R*normalize(vec3(1.,0.,g.x)); wB=R*normalize(vec3(0.,1.,g.y)); p=R*p*sc+vec3(pos.x-res.x*.5,res.y*.5-pos.y,pos.z); wP=p;
    float D=1150.; gl_Position=vec4(p.xy*2./res*D,0.,D-p.z); }`;
  const FC = HD.replace('in vec2 v;', 'in vec2 v; in vec3 wN,wT,wB,wP;') + `
  uniform sampler2D P0,P1,TX,BK; uniform vec3 iY,iR,iB,iK,pap,gum,hnd,fT; uniform int mode; uniform float hole,seed,th; uniform vec4 on; uniform vec2 of[4]; uniform float onF,onT,al;
  const vec4 A=vec4(${AR.map(x => x.toFixed(1)).join(',')});
  /* 外形：一圈真的半圆，四角各留一个完整的齿 */
  float sil(vec2 p){ vec2 h=vec2(${SW / 2}.,th*.5),q=p-h; vec2 e=abs(q)-h; float st=step(p.y,th-3.); float tooth=(ns(p*2.6+seed)-.5)*.5+(ns(p*7.)-.5)*.35; float d=max(e.x,e.y)+max(0.,tooth)*st;
    vec2 c=(floor(p/${PIT}.)+.5)*${PIT}.; float r=min(length(vec2(p.x-c.x,p.y)),length(vec2(p.x-c.x,p.y-${SH}.))); r=min(r,min(length(vec2(p.x,p.y-c.y)),length(vec2(p.x-${SW}.,p.y-c.y))));
    return max(d,(4.05-r)*hole+(1.-hole)*-9.); }
  vec2 ro(vec2 p,float a){ float c=cos(a),s=sin(a); return vec2(c*p.x-s*p.y,s*p.x+c*p.y); }
  float fw;
  float dotS(vec2 p,float a,float per,float d){ vec2 q=ro(p,a)*6.28318/per; float x=.5+.25*(cos(q.x)+cos(q.y)),t=mix(1.02,-.02,smoothstep(0.,1.,d)*.35+d*.65),w=max(fw*2.2/per,.05); return mix(d,smoothstep(t-w,t+w,x)*step(.02,d),smoothstep(.6,.2,fw/per)); }
  float qz(float d,float n){ float x=d*n,w=max(fwidth(x)*.8,.06),f=floor(x); return mix((f+smoothstep(.5-w,.5+w,x-f))/n,d,.62); }
  float inA(vec2 p){ vec2 a=smoothstep(-fw*.6,fw*.6,p-A.xy)*smoothstep(-fw*.6,fw*.6,A.xy+A.zw-p); return a.x*a.y; }
  vec2 uA(vec2 p){ return clamp((p-A.xy)/A.zw,.001,.999); }
  /* 雕刻线：线距不变，粗细是明暗；形体把线推弯 */
  float ln(float ph,float w,float per){ float t=abs(fract(ph)-.5)*2.,e=max(fw/per*1.6,.03); return mix(w,smoothstep(t-e,t+e,w),smoothstep(.75,.42,fw/per)); }
  float eng(vec2 p){ vec2 u=uA(p); vec4 b=texture(P1,u); float k=texture(P0,u).a; float jit=(ns(p*.9)-.5)*.1, f=b.b;
    float a=ln(dot(p,vec2(.29,.957))/.98+f*8.,clamp(k*1.1-.05+jit*step(.05,k),0.,1.),.98), c=ln(dot(p,vec2(.83,-.558))/1.1-f*6.,clamp((k-.6)*1.6+jit,0.,1.),1.1);
    return max(max(a,c),b.a*.9)*inA(p); }
  float env(vec3 r){ float a=r.x*.84-r.y*.54; return .2+.16*(r.y*.5+.5)+1.3*smoothstep(.13,.02,abs(a-.46))+.4*smoothstep(.07,.0,abs(a-.66))+.3*smoothstep(.4,.0,abs(a+.7)); }
    void main(){ fw=max(length(dFdx(v)),length(dFdy(v)))*.75; vec2 p=v; float d=sil(p),ed=1.-smoothstep(-fw*.7,fw*.7,d); if(ed<.003) discard;
    vec3 N=normalize(wN),V=normalize(vec3(0.,0.,1150.)-wP); bool face=dot(N,V)>0.; if(!face) N=-N; vec3 L=vec3(${DESK.L[0]},${-DESK.L[1]},${DESK.L[2]});
    if(mode==1){ float l=.62+.3*dot(normalize(N*.4+vec3(0.,.3,.2)),L); o=vec4(pap*l*(.86+.2*ns(p*3.)),1.)*ed*al; return; }
    /* 纸：纤维横七竖八，压过光，还是有起伏 */
    float f1=ns(ro(p,.5)*vec2(.55,4.2)),f2=ns(ro(p,-.7)*vec2(.6,4.8)+40.),f3=ns(ro(p,1.7)*vec2(.5,3.9)+80.),gr=ns(p*2.4)*.6+ns(p*5.3)*.4; float fib=(f1*f1+f2*f2+f3*f3)/1.1; vec2 e=vec2(.45,0.);
    #define HT(q) (ns(ro(q,.5)*vec2(.55,4.2))+ns(ro(q,-.7)*vec2(.6,4.8)+40.)+ns((q)*2.2)*1.3)
    float h0=HT(p); vec2 gp=vec2(HT(p+e.xy)-h0,HT(p+e.yx)-h0); vec2 big=vec2(ns(p*.035+3.)-.5,ns(p*.035+9.)-.5)*.05; vec3 col; float gls=0.; vec3 n=normalize(N+(wT*gp.x-wB*gp.y)*-.026+wT*big.x+wB*big.y); vec3 foilC=vec3(0.); float fm=0.;
    if(face){ col=pap*(1.-.045*fib+.03*(gr-.5)); float mot=.93+.14*fb(p*.12+seed)-.05*fib, sp=smoothstep(.80,.9,ns(p*1.9+seed*3.)*.6+ns(p*4.7)*.42)*.6;
      vec2 a=p+of[0],b=p+of[1],c=p+of[2],k=p+of[3];
      float y=dotS(a,.02,1.08,qz(texture(P0,uA(a)).r,6.))*inA(a)*on.x, r=dotS(b,1.31,1.08,qz(texture(P0,uA(b)).g,6.))*inA(b)*on.y, u=dotS(c,.26,1.08,qz(texture(P0,uA(c)).b,6.))*inA(c)*on.z;
      float g=eng(k)*on.w, g2=eng(k+vec2(-.32,-.38))*on.w; vec2 tu=vec2(1./${SW}.,1./th); vec3 T3=texture(TX,p*tu).rgb; float tx=T3.r*onT;
      if(p.y>${SH}.){ vec3 ta=texture(TX,a*tu).rgb,tb=texture(TX,b*tu).rgb,tc=texture(TX,c*tu).rgb; float z=floor((p.x-9.)/50.); y=max(y,max(ta.b,dotS(a,.02,1.08,ta.g)*step(abs(z),.5))*on.x); r=max(r,max(tb.b,dotS(b,1.31,1.08,tb.g)*step(abs(z-1.),.5))*on.y); u=max(u,max(tc.b,dotS(c,.26,1.08,tc.g)*step(abs(z-2.),.5))*on.z); tx=max(tx,T3.b*on.w); }
      col*=mix(vec3(1.),iY,y*mot*(1.-sp)*.96); col*=mix(vec3(1.),iR,r*mot*(1.-sp*.9)*.94); col*=mix(vec3(1.),iB,u*mot*(1.-sp)*.95); g=max(g,tx); col=mix(col,iK*(.75+.6*(1.-mot)+col*.35),g*(.95-.12*sp));
      gls=.05*g*smoothstep(.55,1.,texture(P0,uA(k)).a+tx); float rel=(g-max(g2,tx)); n=normalize(n+(wT*-.5+wB*.6)*rel*.16);
      /* 箔：只有面值那个数。先压凹，再贴一层淡金；平放时是沉的金，一倾才扫过一道亮 */
      float m=p.y<${SH}.?T3.g*onF:0.; m*=1.-.4*smoothstep(.8,.92,ns(p*3.1+7.)*.62+ns(p*8.)*.4);
      if(m>.01){ vec2 wr=vec2(ns(p*.22+2.)-.5,ns(p*.22+31.)-.5)*.05+vec2(ns(p*1.3)-.5,ns(p*1.3+9.)-.5)*.03; vec3 nf=normalize(N+wT*wr.x+wB*wr.y),R=reflect(-V,nf); float E=env(R); vec2 gm=vec2(texture(TX,(p+vec2(.5,0.))*tu).g-T3.g,texture(TX,(p+vec2(0.,.5))*tu).g-T3.g);
        vec3 met=fT*(.62+.75*E)+vec3(1.,.93,.74)*smoothstep(.5,1.4,E)*.5; met*=1.-clamp(dot(gm,vec2(.6,.75))*1.5,-.5,.5); col=mix(col,met,m*.97); fm=m*.97; }
    } else { vec2 b=vec2(${SW}.-p.x,p.y); float s=smoothstep(.62,.8,fb(p*.04+seed)*.75+ns(p*.02+4.)*.25); col=gum*(1.-.03*fib+.025*(gr-.5)); col=mix(col,col*vec3(.978,.955,.915),s*.6);
      /* 正面只在墨最厚的地方透过来一点点，边是化开的 */
      float tk=0.,tw=0.; for(int i=0;i<24;i++){ float a=float(i)*2.39996,r=sqrt(float(i)+.5)*1.15; vec2 z=p+vec2(cos(a),sin(a))*r; float w=exp(-r*r/14.); tk+=smoothstep(.45,1.,textureLod(P0,uA(z),1.5).a)*inA(z)*w; tw+=w; } col*=1.-.045*tk/tw*on.w;
      float ik=texture(BK,b*vec2(1./${SW}.,1./th)).r,in1=textureLod(BK,b*vec2(1./${SW}.,1./th),2.5).r,de=mix(1.,.95,smoothstep(.4,.9,in1))-.04*fib; vec2 bu=vec2(1./${SW}.,1./th); vec2 pr=vec2(textureLod(BK,(b+vec2(.7,0.))*bu,1.).r-textureLod(BK,(b-vec2(.7,0.))*bu,1.).r,textureLod(BK,(b+vec2(0.,.7))*bu,1.).r-textureLod(BK,(b-vec2(0.,.7))*bu,1.).r); col=mix(col,hnd*(.9+.2*fb(p*.3)),ik*clamp(de,0.,1.)); /* 笔压进纸里；背胶薄薄一层亮，起伏很缓 */ n=normalize(N+(n-N)*.6+(wT*-pr.x-wB*pr.y)*.22+wT*(ns(p*.03+1.)-.5)*.03+wB*(ns(p*.03+21.)-.5)*.03); gls=-(1.-.9*ik)*(.92+.16*ns(p*.5)); }
    float df=max(0.,dot(n,L)); vec3 lit=col*(.52+.74*df)*vec3(1.,.992,.975); vec3 R2=reflect(-V,n); float E2=env(R2); if(gls<0.){ float a=R2.x*.84-R2.y*.54; lit=lit*.965-gls*(.075*exp(-pow((a-.2)/.13,2.))+.16*exp(-pow((a-.46)/.06,2.)))*vec3(1.,.985,.95); } else lit+=gls*max(0.,E2-.24)*vec3(1.,.985,.95);
    lit=mix(lit,col*(.8+.32*df),fm); /* 边上一线：纸的断口更白，下缘暗 */
    float rim=smoothstep(-1.1,-.1,d); lit*=1.-.1*rim*(1.-df); lit+=rim*.03; o=vec4(min(lit,vec3(1.)),1.)*ed*al; }`;

  let G = null; const memo = new Map();
  const sh = (g, t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error('kcard: ' + g.getShaderInfoLog(x)); return x; };
  const prog = (g, vs, fs) => { const p = g.createProgram(); g.attachShader(p, sh(g, g.VERTEX_SHADER, vs)); g.attachShader(p, sh(g, g.FRAGMENT_SHADER, fs)); g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost()) throw new Error('kcard: ' + g.getProgramInfoLog(p)); const u = {}, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const k = g.getActiveUniform(p, i).name; u[k.replace('[0]', '')] = g.getUniformLocation(p, k); } return {p, u}; };
  const tex = (g, w, hh, src, mip) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); src ? g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src) : g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, hh, 0, g.RGBA, g.UNSIGNED_BYTE, null); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR); if (mip && src) g.generateMipmap(g.TEXTURE_2D); return t; };
  const cnv = (w, hh) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; return c; }, pic = s => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('图没读到 ' + s)); i.src = s; });

  /* ---------- 看一眼封面：亮不亮，最出挑的颜色是哪个，底色取什么 ---------- */
  const lum = c => c[0] * .299 + c[1] * .587 + c[2] * .114;
  function read(im) { const w = 72, hh = 94, c = cnv(w, hh), x = c.getContext('2d', {willReadFrequently: true}); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, w, hh); const d = x.getImageData(0, 0, w, hh).data, px = [], ls = []; for (let i = 0; i < d.length; i += 4) { const p = [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255]; px.push(p); ls.push(lum(p)); } const s = ls.slice().sort((a, b) => a - b), q = u => s[Math.floor(u * (s.length - 1))], lo = q(.012) * .8, hi = Math.max(lo + .3, q(.985)), mid = clamp((q(.5) - lo) / (hi - lo), .08, .8), gam = clamp(Math.log(.47) / Math.log(mid), .62, 1.12), night = q(.5) < .36, sat = night ? 1.42 : 1.2, ton = p => { const e = p.map(v => Math.pow(clamp((v - lo) / (hi - lo), 0, 1), gam)), l = lum(e); return e.map(v => clamp(l + (v - l) * sat, 0, 1)); };
    /* 白天的画：最浓、占得不多不少的那一种颜色烫箔；夜里的画：灯烫箔 */
    const bins = Array.from({length: 24}, () => ({n: 0, a: 0, b: 0, c: 0, rgb: [0, 0, 0]})), dk = [0, 0, 0]; let dn = 0; px.forEach((p, i) => { const e = ton(p), a = e[0] - e[1], b = (e[0] + e[1]) / 2 - e[2], m = Math.hypot(a, b); if (m > .34) { const k = bins[Math.floor((Math.atan2(b, a) / Math.PI * .5 + 1) % 1 * 24)]; k.n++; k.a += a; k.b += b; k.c += m; e.forEach((v, j) => { k.rgb[j] += v; }); } if (ls[i] < q(.35)) { dn++; p.forEach((v, j) => { dk[j] += v; }); } });
    let best = null; bins.forEach(k => { const f = k.n / px.length; if (f < .015) return; const sc = Math.pow(k.c / k.n, 2.2) * Math.min(1, f / .03) * (f > .3 ? .3 : 1); if (!best || sc > best.sc) best = {sc, a: k.a / k.n, b: k.b / k.n, rgb: k.rgb.map(v => v / k.n), f}; });
    const deep = dk.map(v => v / dn), dl = lum(deep) || .1, tint = deep.map(v => clamp(.5 + (v / dl - 1) * 1.1, .12, 1.2)), tl = lum(tint);
    const nt = night || !best; let X = 0, Y = 0, M = 0; px.forEach((p, i) => { const e = ton(p), w_ = nt ? Math.max(0, lum(p.map(v => clamp((v - lo) / (hi - lo), 0, 1))) - .84) : Math.max(0, .2 - Math.hypot(e[0] - e[1] - best.a, (e[0] + e[1]) / 2 - e[2] - best.b)); X += w_ * (i % w + .5) / w; Y += w_ * (Math.floor(i / w) + .5) / hh; M += w_; });
    return {lo, hi, gam, sat, night: nt, best, bg: tint.map(v => v / tl), cx: M ? X / M : .5, cy: M ? Y / M : .4}; }
  const inv3 = m => { const [a, b, c, d, e, f, g, h_, i] = m, A = e * i - f * h_, B = -(d * i - f * g), C = d * h_ - e * g, k = 1 / (a * A + b * B + c * C); return [A, -(b * i - c * h_), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h_ - b * g), a * e - b * d].map(v => v * k); };
  const INK = {y: [.965, .775, .2], r: [.87, .25, .34], b: [.1, .37, .6], k: [.075, .07, .12]};

  /* ================= 另外三个世界：不是换色，是换一种做法的实物 =================
     星尘：玻璃底版，银像涂在玻璃上，边是磨的，字是刻的。末日：冲压铁皮牌，两色油墨，字是钢印，漆掉了露铁。赛博：热敏票，一排加热头打的黑点，上下是撕口。
     每样自己的画幅、外形、软硬；转、翻、影子还是同一套 */
  const SANS = '"PingFang SC","Noto Sans SC","Helvetica Neue",sans-serif';
  const MAT = {paper: {ar: AR, flat: [-1.2, .35, .8, .4], n: 7, dz: .26, soft: 1}, stardust: {ar: [0, 0, 280, 0], flat: [0, 0, 0, 0], n: 9, dz: .5, soft: 0}, survival: {ar: [16, 38, 248, 250], flat: [.5, .5, .5, .3], n: 7, dz: .34, soft: .08}, cyber: {ar: [13, 116, 254, 190], flat: [-4.5, 1.5, .8, .5], n: 2, dz: .22, soft: 1.3}};
  const mat = T => MAT[T.look] || MAT.paper, area = T => { const a = mat(T).ar; return a[3] ? a : [a[0], a[1], a[2], tall(T)]; };
  const RR = (r, x) => `float sil(vec2 p){ vec2 h=vec2(${SW / 2}.,th*.5),e=abs(p-h)-h+${r}; return min(max(e.x,e.y),0.)+length(max(e,0.))-${r}${x || ''}; }`;
  const SIL = {stardust: RR('4.5'), survival: `float rr_(vec2 p){ vec2 h=vec2(${SW / 2}.,th*.5),e=abs(p-h)-h+15.; return min(max(e.x,e.y),0.)+length(max(e,0.))-15.; } float sil(vec2 p){ return max(rr_(p),6.2-length(p-vec2(${SW / 2}.,20.))); }`,
    cyber: `float sil(vec2 p){ float z=abs(fract(p.x/5.)-.5)*2.*4.2+(ns(vec2(p.x*.9,seed))-.5)*1.1; return max(max(-p.x,p.x-${SW}.),max(z-p.y,p.y-th+z)*.76); }`};
  const EDGE = {stardust: 'float rm=smoothstep(3.2,.4,-d); o=vec4(vec3(.26,.44,.43)*(.5+.9*max(0.,dot(normalize(vec3(-.4,.6,.5)),L))),mix(.035,.8,rm))*ed*al;', survival: 'o=vec4(vec3(.42,.43,.43)*(.55+.5*ns(p*.8)),1.)*ed*al;', cyber: 'o=vec4(vec3(.80,.81,.80),1.)*ed*al;'};
  const TOP = `float in_=-d; vec2 ee=vec2(.6,0.); vec2 gd=vec2(sil(p+ee.xy)-sil(p-ee.xy),sil(p+ee.yx)-sil(p-ee.yx)); gd/=max(length(gd),1e-3); vec3 gw3=wT*gd.x-wB*gd.y; vec2 tu=vec2(1./${SW}.,1./th),b=vec2(${SW}.-p.x,p.y); vec3 T3=texture(TX,p*tu).rgb,col; vec4 q1=texture(P1,uA(p)); vec3 n=N; float ia=inA(p),al2=1.,ik=texture(BK,b*tu).r;
    #define TG(q,c) (textureLod(TX,(q)*tu,1.4).c)
    vec2 tg=vec2(TG(p+vec2(.8,0.),r)+TG(p+vec2(.8,0.),g)+TG(p+vec2(.8,0.),b)-TG(p-vec2(.8,0.),r)-TG(p-vec2(.8,0.),g)-TG(p-vec2(.8,0.),b),TG(p+vec2(0.,.8),r)+TG(p+vec2(0.,.8),g)+TG(p+vec2(0.,.8),b)-TG(p-vec2(0.,.8),r)-TG(p-vec2(0.,.8),g)-TG(p-vec2(0.,.8),b));
`;
  const BODY = {
    stardust: `float emu=smoothstep(-.8,.8,in_-6.5-3.5*ns(p*.05+seed)-1.6*ns(p*.3)); emu*=smoothstep(-1.,1.,length(p-vec2(${SW}.,th))-25.-7.*ns(p*.12+3.)); float bv=smoothstep(3.6,3.,in_); vec3 sp=vec3(0.);
      float ls=pow(clamp(q1.g,0.,1.),1.3)*(1.+(ns(p*7.)-.5)*.16);
      if(face){ float sh=1.-.8*smoothstep(th-170.,th-70.,p.y); sh*=1.-.72*smoothstep(1.,.35,length((p-vec2(224.,46.))/vec2(96.,66.))); ls*=sh; vec3 ag=mix(vec3(.014,.02,.042),vec3(.80,.87,.98),clamp(ls,0.,1.)); ag+=vec3(.10,.07,.0)*ls*(1.-ls)*1.2; col=mix(vec3(.045,.07,.085),ag,emu); al2=mix(.2,.97,emu);
        float fr=max(T3.r,T3.b*.86); col=mix(col,vec3(.90,.94,1.)*(.92+.08*ns(p*5.)),fr); al2=max(al2,fr); n=normalize(N+(wT*tg.x-wB*tg.y)*.12);
        float m=T3.g; if(m>.01){ vec3 nf=normalize(N+wT*(ns(p*.2)-.5)*.05+wB*(ns(p*.2+9.)-.5)*.05-(wT*tg.x-wB*tg.y)*.2); float E=env(reflect(-V,nf)); vec3 me=vec3(.80,.85,.94)*(.78+.6*E); col=mix(col,min(me,vec3(1.)),m); al2=max(al2,m); }
      } else { col=mix(vec3(.045,.07,.085),vec3(.05,.062,.10)+vec3(.10,.12,.16)*ls*.7,emu)*(.94+.12*fb(p*.5)); al2=mix(.2,.98,emu); col=mix(col,hnd*(.93+.07*ns(p*3.)),ik); al2=max(al2,ik); }
      n=normalize(n+gw3*bv*1.1); float E=env(reflect(-V,n)),fz=.045+.9*pow(1.-max(0.,dot(n,V)),5.); vec3 r0=reflect(-V,N); float aa=r0.x*.84-r0.y*.54; sp=vec3(.86,.94,1.)*(E*fz*(face?1.:.45)+.05*smoothstep(.034,.03,abs(aa-.055))*(face?1.:.3)+bv*(.05+.5*pow(max(0.,dot(n,L)),2.)));
      o=vec4(min(col*al2*(.62+.6*max(0.,dot(N,L)))+sp,vec3(1.)),max(al2,bv*.75))*ed*al;`,
    survival: `float a1=exp(-pow((in_-2.6)/1.7,2.)),a2=exp(-pow((in_-8.)/1.7,2.)); vec2 dn=vec2(ns(p*.018+seed)-.5,ns(p*.018+40.+seed)-.5)*.16; float sd=face?1.:-1.; n=normalize(N+gw3*(a1-a2)*.6*sd+wT*dn.x+wB*dn.y);
      float up=max(T3.r,max(T3.g,T3.b)), wearN=fb(p*.13+seed)*.62+ns(p*.9+7.)*.2+ns(p*3.1)*.12, ch=wearN+.42*exp(-in_/5.)+.10*a1+.05*up, chip=smoothstep(.80,.815,ch), ring=smoothstep(.765,.80,ch)*(1.-chip);
      float sx=ns(ro(p,.62)*vec2(.018,2.6)+seed),sy=ns(ro(p,-1.1)*vec2(.02,3.1)+90.); float scr=max(smoothstep(.90,.95,sx)*smoothstep(.5,.62,ns(p*.03+5.)),smoothstep(.92,.96,sy)*smoothstep(.5,.65,ns(p*.035+25.))); chip=max(chip,scr*.75);
      if(face){ vec3 pt=vec3(.125,.155,.135)*(.9+.2*fb(p*.22)); float t=dotS(p,.36,1.7,clamp(pow(q1.g,1.05)*1.05,0.,1.)),oc=smoothstep(.5,.86,q1.r)*dotS(p,1.2,1.7,clamp(q1.r,0.,1.)); vec3 im=mix(vec3(.035,.042,.038),vec3(.74,.70,.57),t); im=mix(im,vec3(.86,.50,.15),oc*(1.-.75*smoothstep(.8,1.,q1.g))*.8); col=mix(pt,im,ia); col=mix(col,vec3(.80,.77,.66),max(T3.r,T3.b)); n=normalize(n-(wT*tg.x-wB*tg.y)*.34); chip=max(chip*(1.-.75*max(T3.r,T3.b)),T3.g); ring*=1.-up;
      } else { col=vec3(.165,.20,.185)*(.9+.2*fb(p*.3)); n=normalize(n+(wT*tg.x-wB*tg.y)*.30); col=mix(col,hnd*(.95+.05*ns(p*2.)),ik*(1.-.12*smoothstep(.6,.8,ns(p*2.2)))); chip*=1.-ik; ring*=1.-ik; }
      col=mix(col,vec3(.27,.135,.06)*(.7+.6*ns(p*2.3)),ring*.85); float df=max(0.,dot(n,L)); vec3 nb=normalize(n+(wT*.35+wB*.2)*(ns(ro(p,.2)*vec2(.12,5.))-.5)*.16); float E=env(reflect(-V,nb)); vec3 st=vec3(.60,.62,.63)*(.42+.55*df+.75*E); vec3 lit=col*(.42+.9*df)+max(0.,E-.24)*.12*vec3(1.,.98,.93)+vec3(.5)*pow(max(0.,dot(n,normalize(L+V))),26.)*.16; lit=mix(lit,min(st,vec3(1.)),chip); o=vec4(min(lit,vec3(1.)),1.)*ed*al;`,
    cyber: `float df0=0.; vec3 pa=vec3(.925,.93,.915)*(1.-.03*ns(p*vec2(.8,3.))-.02*fb(p*.6)); col=pa; vec2 big=vec2(ns(p*.02+3.)-.5,ns(p*.02+9.)-.5)*.07; n=normalize(N+wT*big.x+wB*big.y); float blk=0.;
      /* 加热头：横竖 0.9 一格，8×8 抖动，只有打和不打 */
      const float C=.9; float cov=0.; for(int j=0;j<2;j++) for(int i=0;i<2;i++){ vec2 pp=p+(vec2(float(i),float(j))-.5)*fw*.7; vec2 ce=floor(pp/C); vec2 uu=uA((ce+.5)*C); float g=textureLod(P1,uu,1.).g; g=clamp(pow(g,.92)*1.08+.0,0.,1.); ivec2 m=ivec2(mod(ce,8.)); int x=m.x^m.y,y=m.y; float th8=(float(((x&1)<<5)|((y&1)<<4)|((x&2)<<2)|((y&2)<<1)|((x&4)>>1)|((y&4)>>2))+.5)/64.; cov+=step(g,th8)*.25; }
      float dead=1.-.85*step(abs(p.x-203.4),.45); if(face){ blk=max(cov*ia,max(T3.r,max(T3.g,T3.b)))*dead; blk*=.90+.1*ns(vec2(p.x*1.1,p.y*.05))-.10*smoothstep(.6,.9,ns(p*.05+seed)); col=mix(pa,vec3(.085,.08,.115),blk); }
      else { col=vec3(.90,.905,.885)*(1.-.035*ns(p*vec2(.8,3.))); float t=0.; for(int i=0;i<12;i++){ float a=float(i)*2.4,r=sqrt(float(i)+.5)*1.1; vec2 z=p+vec2(cos(a),sin(a))*r; t+=max((1.-textureLod(P1,uA(z),3.).g)*inA(z),textureLod(TX,z*tu,2.).r+textureLod(TX,z*tu,2.).g)/12.; } col*=1.-.07*t; col=mix(col,hnd,ik*.95); }
      float df=max(0.,dot(n,L)); vec3 r1=reflect(-V,n); float a3=r1.x*.84-r1.y*.54; vec3 lit=col*(.5+.77*df)+(.02+.05*blk)*exp(-pow((a3-.46)/.12,2.)); lit*=1.-.10*smoothstep(3.,0.,in_)*(1.-df); o=vec4(min(lit,vec3(1.)),1.)*ed*al;`};
  /* 三种实物的着色器都从纸那份里拆出来拼：外形换掉，主函数换掉，中间的网点、刻线、灯共用 */
  const FCX = (k, th) => { const a = FC.indexOf('/* 外形'), b = FC.indexOf('vec2 ro(vec2 p,float a)'), m = FC.indexOf('void main(){'), e = FC.indexOf('if(mode==1){'), A = MAT[k].ar.map(x => x.toFixed(1)); if (!MAT[k].ar[3]) A[3] = 'th'; return FC.slice(0, a).replace(/const vec4 A=vec4\([^)]*\);/, `#define A vec4(${A.join(',')})`) + SIL[k] + FC.slice(b, m) + FC.slice(m, e) + `if(mode==1){ ${EDGE[k]} return; }` + TOP + BODY[k] + ' }'; };

  /* ---------- 字：名字竖排在右边的白边里，面值在它底下 ---------- */
  const SERIF = '"Songti SC","Noto Serif SC","STSong",serif', K_ = 4.5, tall = T => SH + (T.dice.length ? TAB : 0), leaf = T => { const c = cnv(SW * K_, Math.round(tall(T) * K_)), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.scale(K_, K_); x.lineJoin = x.lineCap = 'round'; return [c, x]; };
  const hexa = (x, cx, cy, R, r) => { const P = (k, q) => [cx + Math.sin(k * Math.PI / 3) * q, cy - Math.cos(k * Math.PI / 3) * q], o = [0, 1, 2, 3, 4, 5].map(k => P(k, R)), t = [0, 2, 4].map(k => P(k, R * r)), L = a => { x.beginPath(); a.forEach((p, j) => j ? x.lineTo(...p) : x.moveTo(...p)); }; L([...o, o[0], o[1]]); x.stroke(); L([...t, t[0], t[1]]); x.stroke(); [[0, 0], [1, 0], [5, 0], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [5, 2]].forEach(([a, b]) => { L([o[a], t[b]]); x.stroke(); }); return [o, t]; };
  const FACE = {
    /* 玻璃底版：走过的路刻成一片星座，名字刻在底边，分钟是一片镜面银 */
    stardust(T, x, H) { const f = (z, w) => `${w} ${z}px ${SANS}`; x.fillStyle = x.strokeStyle = '#f00'; x.textAlign = 'right'; x.font = f(15, 500); x.fillText('分', 260, 62); x.fillStyle = '#0f0'; x.font = f(60, 300); x.fillText(String(T.mins), 240, 62);
      const xs = T.stops.map(s => s.x), ys = T.stops.map(s => s.y), a = Math.min(...xs), b = Math.min(...ys), k = Math.min(112 / Math.max(1, Math.max(...xs) - a), 128 / Math.max(1, Math.max(...ys) - b)), p = T.stops.map(s => [138 + (112 - (Math.max(...xs) - a) * k) / 2 + (s.x - a) * k, 226 + (128 - (Math.max(...ys) - b) * k) / 2 + (s.y - b) * k]); x.fillStyle = '#f00'; x.lineWidth = .7; x.globalAlpha = .8; p.forEach((q, i) => { if (!i) return; const o = p[i - 1], d = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1, u = 6 / d; if (d < 14) return; x.beginPath(); x.moveTo(o[0] + (q[0] - o[0]) * u, o[1] + (q[1] - o[1]) * u); x.lineTo(q[0] - (q[0] - o[0]) * u, q[1] - (q[1] - o[1]) * u); x.stroke(); }); x.globalAlpha = 1; p.forEach((q, i) => { const r = i === p.length - 1 ? 9 : 5.5; for (let j = 0; j < 4; j++) { x.save(); x.translate(...q); x.rotate(j * Math.PI / 4); const z = j % 2 ? r * .55 : r * 1.25; x.beginPath(); x.moveTo(-z, 0); x.lineTo(0, -.75); x.lineTo(z, 0); x.lineTo(0, .75); x.fill(); x.restore(); } x.beginPath(); x.arc(...q, r * .27, 0, 7); x.fill(); });
      x.textAlign = 'left'; let fs = 27; do { x.font = f(fs, 300); if (x.measureText(T.name).width <= 236) break; fs -= .5; } while (fs > 15); const y = H - 26; x.fillText(T.name, 20, y); T.dice.slice(0, 3).forEach((d, i) => { const cx = 41 + i * 50, cy = y - 58; x.strokeStyle = '#f00'; x.lineWidth = .8; hexa(x, cx, cy, 21, .72); x.textAlign = 'center'; x.font = f(12.5, 600); x.fillText(String(d.v), cx, cy + 3.4); x.textAlign = 'left'; }); },
    /* 铁皮牌：名字和点数是钢印，分钟那两个数磨到见铁 */
    survival(T, x, H) { const f = (z, w) => `${w} ${z}px ${SANS}`; x.fillStyle = '#f00'; x.textAlign = 'left'; let fs = 28; do { x.font = f(fs, 700); if (x.measureText(T.name).width <= 242) break; fs -= .5; } while (fs > 15); x.fillText(T.name, 18, 323); const y = H - 26, no = !T.dice.length; x.textAlign = 'right'; x.font = f(18, 700); x.fillText('分', 262, y); x.fillStyle = '#0f0'; x.font = f(no ? 40 : 74, 700); x.fillText(String(T.mins), 240, y); x.textAlign = 'center'; T.dice.slice(0, 3).forEach((d, i) => { const cx = 38 + i * 43, cy = H - 48; x.strokeStyle = '#00f'; x.lineWidth = 1.7; x.beginPath(); for (let k = 0; k < 7; k++) { const a = k * Math.PI / 3; x[k ? 'lineTo' : 'moveTo'](cx + Math.sin(a) * 19, cy - Math.cos(a) * 19); } x.stroke(); x.fillStyle = '#f00'; x.font = f(17, 700); x.fillText(String(d.v), cx, cy + 6.2); }); },
    /* 热敏票：先打一个最大的数，再打画，再打名字；点数反白，右下是这一趟自己的条码 */
    cyber(T, x, H) { const f = (z, w) => `${w} ${z}px ${SANS}`; x.textAlign = 'left'; x.fillStyle = '#0f0'; let vs = 116; const v = String(T.mins); do { x.font = f(vs, 800); if (x.measureText(v).width <= 212) break; vs -= 1; } while (vs > 40); x.fillText(v, 8, 102); const w = x.measureText(v).width; x.fillStyle = '#f00'; x.font = f(30, 800); x.fillText('分', 16 + w, 102); let fs = 32; do { x.font = f(fs, 800); if (x.measureText(T.name).width <= 252) break; fs -= .5; } while (fs > 15); x.fillText(T.name, 13, 346);
      x.textAlign = 'center'; const cy = H - 48; T.dice.slice(0, 3).forEach((d, i) => { const cx = 33 + i * 45; x.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; x[k ? 'lineTo' : 'moveTo'](cx + Math.sin(a) * 21, cy - Math.cos(a) * 21); } x.closePath(); x.fillStyle = '#f00'; x.fill(); x.fillStyle = '#000'; x.font = f(18, 800); x.fillText(String(d.v), cx, cy + 6.6); }); if (T.dice.length) { x.fillStyle = '#f00'; let q = 158, z = T.seed % 9973 || 7; while (q < 264) { z = (z * 137 + 71) % 9973; const b = .9 * (1 + z % 3); if (q + b > 266) break; x.fillRect(q, cy - 21, b, 42); q += b + .9 * (1 + (z >> 3) % 3); } } }};
  function front(T) { if (FACE[T.look]) { const [c, x] = leaf(T); x.textBaseline = 'alphabetic'; FACE[T.look](T, x, tall(T)); return c; } const [c, x] = leaf(T), X = 253, top = AR[1], bot = AR[1] + AR[3]; x.fillStyle = '#f00'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    const v = String(T.mins); let vs = 40; do { x.font = `700 ${vs}px ${SERIF}`; if (x.measureText(v).width <= 39) break; vs -= .5; } while (vs > 13); x.font = `700 15px ${SERIF}`; x.fillText('分', X, bot - 1.6); x.font = `700 ${vs}px ${SERIF}`; x.fillStyle = '#0f0'; x.fillText(v, X, bot - 20); x.fillStyle = '#f00';
    const n = [...T.name], room = bot - 20 - vs - 22 - top, fs = Math.min(24, room / (n.length * 1.17)); x.font = `700 ${fs}px ${SERIF}`; n.forEach((ch, i) => x.fillText(ch, X, top + fs * (.87 + i * 1.17)));
    /* 边纸：三颗骰子是三块版的色标，正中那一面留白印点数；右边一个套准用的十字圈 */
    if (T.dice.length) { const cy = SH + 31, R = 22; T.dice.slice(0, 3).forEach((d, i) => { const cx = AR[0] + R + i * 50, P = (k, r) => [cx + Math.sin(k * Math.PI / 3) * r, cy - Math.cos(k * Math.PI / 3) * r], o = [0, 1, 2, 3, 4, 5].map(k => P(k, R)), t = [0, 2, 4].map(k => P(k, R * .66)), f = (a, g) => { x.fillStyle = `rgb(0,${Math.round(g * 255)},0)`; x.beginPath(); a.forEach((p, j) => j ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.fill(); x.strokeStyle = '#000'; x.lineWidth = .8; x.stroke(); };
      f([o[5], o[0], t[0]], .55); f([o[0], o[1], t[0]], .82); f([o[1], t[0], t[1]], .95); f([o[1], o[2], t[1]], 1); f([o[2], o[3], t[1]], 1); f([o[3], t[1], t[2]], 1); f([o[3], o[4], t[2]], .82); f([o[4], o[5], t[2]], .6); f([o[5], t[2], t[0]], .42);
      const s = String(d.v), fs = s.length > 1 ? 15.5 : 17; x.fillStyle = '#f00'; x.font = `700 ${fs}px ${SERIF}`; x.fillText(s, cx, cy + fs * .36); });
      x.strokeStyle = '#00f'; x.lineWidth = .8; const rx = 253; x.beginPath(); x.arc(rx, cy, 6, 0, 7); x.moveTo(rx - 10, cy); x.lineTo(rx + 10, cy); x.moveTo(rx, cy - 10); x.lineTo(rx, cy + 10); x.stroke(); }
    return c; }
  /* 背面的手写：位置、字号、斜度、深浅都照 keep.js 的 back() */
  const PEN = {paper: [39, 49, 80], stardust: [233, 237, 247], survival: [240, 237, 224], cyber: [18, 32, 63]};
  async function rear(T) { const [c, x] = leaf(T), k = T.look, W = SW, H = SH;
    const inkOf = async (q, w, hh, hi, lo) => { if (!q || !q.t) return null; const fs = ECHO.INK.fit(q, w, hh, hi, lo); let m = null; try { m = await ECHO.INK.img(q, {fs, w}); } catch (e) {} const mg = m ? Math.abs(parseFloat(m.style.margin)) || 0 : 0; if (!m) return null; const z = m.getContext('2d'); z.setTransform(1, 0, 0, 1, 0, 0); z.globalCompositeOperation = 'source-in'; z.fillStyle = '#fff'; z.fillRect(0, 0, m.width, m.height); return {m, w: parseFloat(m.style.width), h: parseFloat(m.style.height), mg}; };
    try { await document.fonts.load('22px Rub', T.date); } catch (e) {} const top = k === 'survival' ? 62 : 54, s = 28, end = k === 'cyber' ? 256 : H - 40; x.save(); x.translate(s, top); x.rotate(-.022); x.font = '21px Rub'; x.fillStyle = '#fff'; x.globalAlpha = .92; x.fillText(T.date, 0, 0); x.lineWidth = 1.1; x.strokeStyle = '#fff'; x.globalAlpha = .7; x.beginPath(); x.moveTo(-2, 11); x.quadraticCurveTo(70, 8, W - s * 2 - 8, 12); x.stroke(); x.restore(); x.globalAlpha = 1;
    const main = T.said || (T.end && T.end.last ? {t: T.end.last.replace(/^——/, '')} : null), side = T.said && T.side && T.side.t !== T.said.t ? T.side : null, room = end - top - 30, a = await inkOf(main, W - s * 2, side ? room * .62 : room * .9, 36, 17), b = side ? await inkOf(side, W - s * 2, room * .34, 22, 14) : null; let q = top + 30;
    if (a) { const full = a.h - a.mg * 2, by = b ? b.h - b.mg * 2 + 14 : 0; q += Math.max(0, (room - full - by) * .3); x.save(); x.translate(s, q); x.rotate(-.016); x.drawImage(a.m, -a.mg, -a.mg, a.w, a.h); x.restore(); q += full + 14; } if (b) { x.save(); x.translate(s, q); x.rotate(-.01); x.globalAlpha = .82; x.drawImage(b.m, -b.mg, -b.mg, b.w, b.h); x.restore(); }
    return c; }

  /* ---------- 画布和版 ---------- */
  function engine() { if (G) return G; const cv = cnv(2, 2), g = cv.getContext('webgl2', {alpha: false, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance'}); if (!g) return null; const q = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, q); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const nx = 24, ny = 32, a = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = (u, v) => a.push(u / nx, v / ny); p(i, j); p(i + 1, j); p(i, j + 1); p(i + 1, j); p(i + 1, j + 1); p(i, j + 1); } const m = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, m); g.bufferData(g.ARRAY_BUFFER, new Float32Array(a), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
    const an = g.getExtension('EXT_texture_filter_anisotropic'); G = {cv, g, quad: q, mesh: m, n: a.length / 2, an, fk: prog(g, VQ, FK), fp: prog(g, VQ, FP), bg: prog(g, VQ, FG), sd: prog(g, VS, FS), cds: {}}; return G; }
  const card = (E, k) => E.cds[k] || (E.cds[k] = prog(E.g, VC, MAT[k] && k !== 'paper' ? FCX(k) : FC));
  const keyOf = T => [T.id, T.cover, T.name, T.mins, JSON.stringify(T.dice), T.said && T.said.t, T.side && T.side.t, T.date, T.look, T.pal].join('|');
  /* 离开这一屏就放掉：这张卡的四张贴图、桌面、画布的像素。显卡环境留着，下次进来不用重编 */
  function free(T, B) { B.use--; G.use--; setTimeout(() => { const {g, cv} = G; if (B.use < 1) { memo.delete(keyOf(T)); [B.p0, B.p1, B.tx, B.bk].forEach(t => g.deleteTexture(t)); } if (G.use < 1) { G.desk && g.deleteTexture(G.desk); G.desk = G.dk = null; cv.remove(); cv.width = cv.height = 2; } }, 480); /* 等这一屏淡完 */ }
  async function plates(T) { const E = engine(); if (!E) return null; const {g} = E, key = keyOf(T); if (memo.has(key)) return memo.get(key);
    const job = (async () => { const [im] = await Promise.all([pic(T.cover)]); const c = cnv(PW, PH_), x = c.getContext('2d'), Q = area(T), r = Q[2] / Q[3], iw = im.naturalWidth, ih = im.naturalHeight, w = Math.min(iw, ih * r), hh = w / r; x.imageSmoothingQuality = 'high'; const I = read(im), ox = clamp(I.cx * iw - w / 2, 0, iw - w), oy = clamp(I.cy * ih - hh / 2, 0, ih - hh); x.drawImage(im, ox, oy, w, hh, 0, 0, PW, PH_); 
      const fb = g.createFramebuffer(), use = (P, w_, h_, outs) => { g.useProgram(P.p); g.bindFramebuffer(g.FRAMEBUFFER, fb); [0, 1].forEach(i => g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + i, g.TEXTURE_2D, outs[i] || null, 0)); g.drawBuffers(outs.map((_, i) => g.COLOR_ATTACHMENT0 + i)); g.viewport(0, 0, w_, h_); g.disable(g.BLEND); g.bindBuffer(g.ARRAY_BUFFER, E.quad); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); }, src = t => { g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t); }, tri = () => g.drawArrays(g.TRIANGLES, 0, 3), mip = t => { g.bindTexture(g.TEXTURE_2D, t); g.generateMipmap(g.TEXTURE_2D); };
      let s = tex(g, 0, 0, c), a = tex(g, PW, PH_), b = tex(g, PW, PH_, null, 1); const small = iw < 700; use(E.fk, PW, PH_, [a]); src(s); g.uniform2f(E.fk.u.px, 1 / PW, 1 / PH_); g.uniform1i(E.fk.u.R, small ? 7 : 3); tri(); use(E.fk, PW, PH_, [b]); src(a); g.uniform1i(E.fk.u.R, small ? 4 : 1); tri(); mip(b);
      const p0 = tex(g, PW, PH_, null, 1), p1 = tex(g, PW, PH_, null, 1); use(E.fp, PW, PH_, [p0, p1]); src(b); const D = k => INK[k].map(v => -Math.log(v)), [y, r_, u] = ['y', 'r', 'b'].map(D); g.uniform2f(E.fp.u.px, 1 / PW, 1 / PH_); g.uniformMatrix3fv(E.fp.u.M, true, inv3([y[0], r_[0], u[0], y[1], r_[1], u[1], y[2], r_[2], u[2]])); g.uniform3f(E.fp.u.lv, I.lo, I.hi, I.gam); g.uniform1f(E.fp.u.sat, I.sat); g.uniform1f(E.fp.u.nt, I.night ? 1 : 0); tri();
      mip(p0); mip(p1); const tx = tex(g, 0, 0, front(T), 1), bk = tex(g, 0, 0, await rear(T), 1); [tx, bk, p0, p1].forEach(t => { g.bindTexture(g.TEXTURE_2D, t); E.an && g.texParameterf(g.TEXTURE_2D, E.an.TEXTURE_MAX_ANISOTROPY_EXT, 8); }); [s, a, b].forEach(t => g.deleteTexture(t)); g.deleteFramebuffer(fb); g.bindFramebuffer(g.FRAMEBUFFER, null);
      return {p0, p1, tx, bk, I, look: T.look, th: tall(T), pen: (PEN[T.look] || PEN.paper).map(v => v / 255), seed: T.seed % 97}; })(); memo.set(key, job); job.catch(() => memo.delete(key)); return job; }

  const FLAT = [-1.2, .35, .8, .4], CN = [.62, .785, 118, .00058];   /* 平放在桌上，只有右上那个角微微离开 */
  /* ---------- 画一帧。o：{x,y,s,rx,ry,rz（弧度）,bend,…} ---------- */
  const rot = (rx, ry, rz) => { const [a, b] = [Math.sin(rx), Math.cos(rx)], [c, d] = [Math.sin(ry), Math.cos(ry)], [e, f] = [Math.sin(rz), Math.cos(rz)]; /* Rx·Ry·Rz，列主序 */ return [d * f, b * e + a * c * f, a * e - b * c * f, -d * e, b * f - a * c * e, a * f + b * c * e, c, -a * d, b * d]; };
  function draw(E, B, W, H, dpr, o) { const {g} = E, lk = MAT[B.look] ? B.look : 'paper', C_ = card(E, lk), u = C_.u, w = Math.round(W * dpr), hh = Math.round(H * dpr); if (E.cv.width !== w || E.cv.height !== hh) { E.cv.width = w; E.cv.height = hh; } g.viewport(0, 0, w, hh); g.disable(g.BLEND); g.useProgram(E.bg.p); const b = E.bg.u, R_ = rot(o.rx, o.ry, o.rz), bd = o.bd || FLAT, cn = o.cn || CN; g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, E.desk || B.tx); g.uniform1i(b.DK, 0); g.uniform1f(b.has, E.desk ? 1 : 0); g.uniform3fv(b.c0, B.I.bg.map(v => v * .16)); g.uniform2f(b.res, W, H); g.bindBuffer(g.ARRAY_BUFFER, E.quad); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.drawArrays(g.TRIANGLES, 0, 3);
    { const q = E.sd.u; g.useProgram(E.sd.p); g.enable(g.BLEND); g.blendFuncSeparate(g.ZERO, g.ONE_MINUS_SRC_ALPHA, g.ZERO, g.ONE); g.uniformMatrix3fv(q.R, false, R_); g.uniform3f(q.pos, o.x, o.y, o.z || 0); g.uniform2f(q.res, W, H); g.uniform1f(q.sc, o.s); g.uniform1f(q.th, B.th); g.uniform1f(q.al, 1); g.uniform4fv(q.bd, bd); g.uniform4fv(q.cn, cn); g.bindBuffer(g.ARRAY_BUFFER, E.mesh); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.drawArrays(g.TRIANGLES, 0, E.n); }
    g.useProgram(C_.p); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); [B.p0, B.p1, B.tx, B.bk].forEach((t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); }); ['P0', 'P1', 'TX', 'BK'].forEach((n, i) => g.uniform1i(u[n], i)); g.uniform3fv(u.iY, INK.y); g.uniform3fv(u.iR, INK.r); g.uniform3fv(u.iB, INK.b); g.uniform3fv(u.iK, INK.k); g.uniform3f(u.pap, .985, .975, .945); g.uniform3f(u.gum, .93, .905, .835); g.uniform3fv(u.hnd, B.pen); g.uniform1f(u.th, B.th); g.uniform3f(u.fT, .69, .47, .17); g.uniform1f(u.hole, 1); g.uniform1f(u.seed, B.seed); g.uniform4f(u.on, 1, 1, 1, 1); g.uniform2fv(u.of, [.5, -.22, -.42, .3, .2, .46, 0, 0]); g.uniform1f(u.onF, 1); g.uniform1f(u.onT, 1); g.uniform1f(u.al, 1); g.uniformMatrix3fv(u.R, false, R_); g.uniform3f(u.pos, o.x, o.y, o.z || 0); g.uniform2f(u.res, W, H); g.uniform1f(u.sc, o.s); g.uniform4fv(u.bd, bd); g.uniform4fv(u.cn, cn);
    g.bindBuffer(g.ARRAY_BUFFER, E.mesh); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); const fr = Math.cos(o.ry) * Math.cos(o.rx) > 0 ? 1 : -1, N = MAT[lk].n; g.uniform1i(u.mode, 1); for (let i = N; i > 0; i--) { g.uniform1f(u.dz, -fr * i * MAT[lk].dz); g.drawArrays(g.TRIANGLES, 0, E.n); } g.uniform1i(u.mode, 0); g.uniform1f(u.dz, 0); g.drawArrays(g.TRIANGLES, 0, E.n); }

  const prep = T => plates(T).catch(e => (console.error(e), null));
  async function desk(T, W, H) { const E = G, k = [T.cover, T.look, T.pal, W, H].join('|'); if (E.dk === k) return; const c = await DESK.paint(T, W, H, 2); E.desk && E.g.deleteTexture(E.desk); E.desk = tex(E.g, 0, 0, c); E.dk = k; }
  async function show(T, o = {}) { clearLayers(); setLook(S.fam, S.pal); const el = screen('kd-scr'), B = await plates(T), E = G, W = ph().offsetWidth, H = ph().offsetHeight; if (!B) return; B.use = (B.use || 0) + 1; E.use = (E.use || 0) + 1; await desk(T, W, H); if (!el.isConnected) return free(T, B);
    const k = Math.min(W / 390 * 1.14, (H - 104 - 54) / (B.th * 1.09)); E.cv.className = 'kd-c'; el.append(E.cv); const st = {x: W * .49, y: (104 + H - 64) / 2, z: 5, s: k, rx: .02, ry: -.025, rz: -.05, bd: mat(T).flat, cn: mat(T).soft ? CN : [0, 0, 0, 0]}, paint = () => draw(E, B, W, H, Math.min(3, devicePixelRatio || 1), st); paint();
    const M = hold(el, st, paint, {W, flat: mat(T).flat, soft: mat(T).soft, say: f => el.setAttribute('aria-label', f ? `纪念邮票背面。${T.date}。${T.said ? '你写的：' + T.said.t : T.end ? T.end.last : ''}` : `纪念邮票：${T.name}，面值 ${T.mins} 分${T.dice.length ? '，掷出 ' + T.dice.map(d => d.v).join('、') : ''}`)}); el._cleanup = () => { M.stop(); if (KCARD.cur && KCARD.cur.el === el) KCARD.cur = null; free(T, B); };
    KCARD.cur = {st, paint, T, B, el, M}; return KCARD.cur; }

  /* ---------- 拿在手里：手指拖着转，松手看速度。轻轻一拨翻一面，猛的翻一圈半，拨到一半没劲就放回去 ---------- */
  const PI = Math.PI, REST = {ry: -.025, rx: .02}, LOW = 5;
  function hold(el, st, paint, o) {
    /* a：转到哪（弧度，不含歪着的那一点），v：转速；p：前后仰；l：离桌面；w：纸被甩弯多少 */
    let a = 0, v = 0, p = 0, pv = 0, l = LOW, lv = 0, w = 0, wv = 0, sx = 0, sv = 0, goal = 0, g = null, raf = 0, last = 0, live = true, face = 0; const x0 = st.x, y0 = st.y, tl = {x: 0, y: 0}, still = () => DICE.still();
    const put = () => { const c = Math.cos(a); st.ry = a + REST.ry * (g ? .6 : 1) * (Math.cos(a) >= 0 ? 1 : -1) * Math.abs(c) + tl.x; st.rx = REST.rx + p + tl.y; st.z = l; st.x = x0 + sx; st.y = y0 - (l - LOW) * .1; { const u = clamp((l - LOW) / 40, 0, 1); const F = o.flat, q = o.soft; st.bd = [F[0] - (5 * u + w) * q, F[1] + clamp(p * .8, -.3, .3), F[2] + 3 * u * q, F[3] + 2 * u * q]; st.cn = [CN[0] * (c < 0 ? -1 : 1), CN[1], CN[2], CN[3] * (c < 0 ? -1 : 1) * (1 - .8 * u) * q]; } const f = c < 0 ? 1 : 0; if (f !== face) { face = f; vibrate(6); } paint(); };
    const step = dt => { const n = Math.max(1, Math.round(dt / .004)), h_ = dt / n; for (let i = 0; i < n; i++) { if (!g) { const K = 62, C = 2 * .56 * Math.sqrt(K); v += (-K * (a - goal) - C * v) * h_; a += v * h_; pv += (-90 * p - 11 * pv) * h_; p += pv * h_; sv += (-80 * sx - 12 * sv) * h_; sx += sv * h_; } const lift = LOW + 150 * Math.abs(Math.sin(a)) + (g ? 34 : 0); lv += (150 * (lift - l) - 20 * lv) * h_; l += lv * h_; const bend = clamp(v * 2.6, -30, 30); wv += (210 * (bend - w) - 13 * wv) * h_; w += wv * h_; } };
    const calm = () => !g && Math.abs(a - goal) < .0015 && Math.abs(v) < .004 && Math.abs(p) < .001 && Math.abs(l - LOW) < .15 && Math.abs(w) < .06 && Math.abs(sx) < .05;
    const tick = n => { raf = 0; if (!live) return; const dt = Math.min(.034, (n - last) / 1000 || .016); last = n; if (g) { const q = g.q; while (q.length > 2 && n - q[0].t > 90) q.shift(); v = q.length > 1 ? (q[q.length - 1].a - q[0].a) / Math.max(.012, (n - q[0].t) / 1000) : 0; } step(dt); if (calm()) { a = goal = Math.round(goal / PI) * PI; a %= 2 * PI; goal = a; v = w = 0; put(); return; } put(); kick(); };
    const kick = () => { if (!raf && live) { if (performance.now() - last > 80) last = performance.now(); raf = requestAnimationFrame(tick); } };
    const settle = () => { goal = Math.round((a + clamp(v, -26, 26) * .2) / PI) * PI; o.say(Math.abs(Math.round(goal / PI)) % 2); if (still()) { a = goal; v = 0; } kick(); }, flip = d => { const to = goal + (d || 1) * PI; if (still()) { a = goal = to; o.say(Math.abs(Math.round(to / PI)) % 2); put(); return; } v = (d || 1) * 9; goal = to; o.say(Math.abs(Math.round(to / PI)) % 2); kick(); };
    const dn = e => { if (g) return; try { el.setPointerCapture(e.pointerId); } catch (_) {} g = {id: e.pointerId, x: e.clientX, y: e.clientY, a, p, sx, t: performance.now(), m: 0, q: [{t: performance.now(), a}], k: el.getBoundingClientRect().width / o.W || 1}; kick(); };
    const mv = e => { if (!g || e.pointerId !== g.id) return; const dx = (e.clientX - g.x) / g.k, dy = (e.clientY - g.y) / g.k; g.m = Math.max(g.m, Math.hypot(dx, dy)); a = g.a + dx * .0118; p = clamp(g.p + dy * .0042, -.42, .42); sx = g.sx + dx * .05; g.q.push({t: performance.now(), a}); kick(); };
    const up = e => { if (!g || e.pointerId !== g.id) return; const n = performance.now(), q = g.q.filter(z => n - z.t < 90), tap = g.m < 7 && n - g.t < 320; v = q.length > 1 ? (q[q.length - 1].a - q[0].a) / Math.max(.016, (n - q[0].t) / 1000) : 0; const r = el.getBoundingClientRect(), side = e.clientX - r.left > r.width / 2 ? 1 : -1; g = null; if (tap && e.type === 'pointerup') { goal = Math.round(a / PI) * PI; flip(side); } else settle(); };
    el.addEventListener('pointerdown', dn); el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.tabIndex = 0; el.setAttribute('role', 'button'); o.say(0); el.addEventListener('keydown', e => { if (/^(Enter| |ArrowRight|ArrowLeft)$/.test(e.key)) { e.preventDefault(); flip(e.key === 'ArrowLeft' ? -1 : 1); } });
    const ori = e => { if (still() || e.gamma == null) return; tl.x = clamp((e.gamma || 0) / 90, -.22, .22); tl.y = clamp(((e.beta || 45) - 45) / 160, -.16, .16); kick(); }; addEventListener('deviceorientation', ori);
    put(); return {flip, step(ms) { step(ms / 1000); put(); }, get s() { return {a, v, p, l, w, goal, held: !!g}; }, stop() { live = false; cancelAnimationFrame(raf); removeEventListener('deviceorientation', ori); }}; }
  return {prep, show, plates, _rear: rear, get gl() { return G; }};
})();

/* 抽卡的卡面：四种真材料。【seal】DRAW.bake 调它，出来的东西和原来一样：{base 背面, soft 正面, gloss:[3] 三个角度的反光, ratio 字的对比度, avg}
   先算一张起伏，再按 DESK 那盏灯打光；三张反光是同一片起伏在灯偏左、正中、偏右时的亮处，手感那边只管换它们的透明度。
   纸本：布面精装，凹下去的框和烫金；星尘：黑卡纸，斜切口露出白芯，压银；末世：灰板配给卡，角磨秃了露出一层层纸芯；城市：电路板做的卡，铜线埋在漆下面 */
const CFACE = (() => {
  const N = new Float32Array(65536); { let s = 7771; for (let i = 0; i < 65536; i++) { s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0; N[i] = ((s ^ s >>> 14) >>> 0) / 4294967296; } }
  const ns = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = i & 255, b = i + 1 & 255, c = (j & 255) << 8, d = (j + 1 & 255) << 8; return (N[c + a] * (1 - u) + N[c + b] * u) * (1 - v) + (N[d + a] * (1 - u) + N[d + b] * u) * v; }, fb = (x, y) => ns(x, y) * .55 + ns(x * 2.1 + 7, y * 2.1 + 3) * .3 + ns(x * 4.3 + 1, y * 4.3 + 9) * .15;
  const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, sm = (a, b, v) => { v = cl((v - a) / (b - a)); return v * v * (3 - 2 * v); }, mx = (a, b, u) => a + (b - a) * u, m3 = (a, b, u) => [mx(a[0], b[0], u), mx(a[1], b[1], u), mx(a[2], b[2], u)], fr = v => v - Math.floor(v);
  const lin = v => { v = cl(v / 255); return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }, lum = c => .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2]);
  /* 图里最浓的那个颜色，当这张卡的染料 */
  function dye(img, C, make) { const c = make(24, 32), x = c.getContext('2d'); let q = C.acc; if (img) { x.drawImage(img, 0, 0, 24, 32); const d = x.getImageData(0, 0, 24, 32).data; const r = [0, 0, 0]; let w = 0; for (let i = 0; i < d.length; i += 4) { const a = Math.max(d[i], d[i + 1], d[i + 2]), b = Math.min(d[i], d[i + 1], d[i + 2]), k = Math.pow((a - b) / 255, 1.6) * (a > 30 ? 1 : .2) + 1e-4; r[0] += d[i] * k; r[1] += d[i + 1] * k; r[2] += d[i + 2] * k; w += k; } q = r.map(v => v / w); } const a = Math.max(...q), b = Math.min(...q), l = a || 1, s = (a - b) / l, k = Math.max(1, .5 / Math.max(.12, s)); return q.map(v => cl((1 - (1 - v / l) * k), .06, 1)); }
  /* 材料：w、h 是卡的宽高；d 是离边多远；m 是压上去的图案（字和框） → {z 起伏, c 颜色, g 反光, mt 金属} */
  const MAT = {
    paper: {r: 9, text: '#2b1d12', col: y => y.map(v => 24 + v * 92), back(x, y, d, m, q, o) { const p = 1.55, wx = x + (ns(x * .05, y * .4) - .5) * .9, wy = y + (ns(x * .4 + 9, y * .05) - .5) * .9, i = Math.floor(wx / p), j = Math.floor(wy / p), u = fr(wx / p) - .5, v = fr(wy / p) - .5, ov = (i + j) & 1, slub = ns(i * .9 + 3, wy * .045) - .5, slb2 = ns(wx * .045, j * .9 + 8) - .5, warp = Math.sqrt(Math.max(0, .25 - u * u)) * (1 + slub * .7), weft = Math.sqrt(Math.max(0, .25 - v * v)) * (1 + slb2 * .7), z0 = ov ? warp * (1.15 - 1.2 * v * v) : weft * (1.15 - 1.2 * u * u), th = ov ? slub : slb2, wear = sm(7, .5, d + (fb(x * .12, y * .12) - .5) * 9), c = m3(o.map(t => t * (.86 + th * .5 + z0 * .34)), [176, 160, 132], wear * .42), g = m.f; if (m.p > 0) { const f = (.66 + .34 * sm(.24, .5, z0 + ns(x * .7, y * .7) * .25)); return {z: z0 * (1 - m.p * .72) * .62 - m.p * .55 + g * .05, c: m3(c.map(t => t * (1 - .12 * m.p)), [196, 150, 74], g * f), g: .05 + g * .9 * f, mt: g * f}; } return {z: z0 * .62, c, g: .05, mt: 0}; },
      front(x, y, d, m) { const a = ns(x * .16 + y * .5, y * .16 - x * .5), b = ns(x * .5 - y * .2 + 30, y * .55 + x * .2), f = ns(x * 1.3, y * 1.3), t = fb(x * .02 + 5, y * .02), e = sm(12, 0, d + (fb(x * .07 + 4, y * .07) - .5) * 14); return {z: (a + b) * .42 + f * .22 - m.p * .5, c: [238 - 13 * t - 26 * e, 227 - 15 * t - 34 * e, 203 - 20 * t - 48 * e].map(v => v * (.972 + .05 * f)), g: .03, mt: 0}; }, core: [205, 188, 156], corn: [150, 128, 96]},
    stardust: {r: 14, text: '#f2f0ea', col: y => y.map(v => 11 + v * 17), back(x, y, d, m, q, o) { const t = ns(x * .8, y * .8) * .5 + ns(x * .28 + 7, y * .28) * .5, c = o.map(v => v * (.86 + .3 * t)), g = m.f, gr = Math.sin(m.r * 5.6) * .5 + .5; return {z: t * .42 - m.p * .5 + g * gr * .12, c: m3(c, [214, 220, 232], g * .92), g: .06 + g, mt: g}; }, front(x, y, d, m, q, o) { const t = ns(x * .8, y * .8) * .5 + ns(x * .28 + 7, y * .28) * .5; return {z: t * .42 - m.p * .4, c: o.map(v => v * (.86 + .3 * t)), g: .06, mt: 0}; }, core: [236, 234, 226], corn: [198, 197, 192], bevel: 1},
    survival: {r: 7, text: '#17120d', col: y => y.map(v => 104 + v * 46), back(x, y, d, m, q, o) { const a = ns(x * .12 + y * .7, y * .1), b = ns(x * .7, y * .13 + x * .06 + 20), k = ns(x * 1.6, y * 1.6), spk = sm(.84, .93, ns(x * .55 + 50, y * .55)), st = fb(x * .018 + 3, y * .018 + 8), rg = Math.abs(st - .52), stain = sm(.05, .0, rg) * .5 + sm(.52, .62, st) * .28, cr = Math.abs((x * .34 + y - q.h * .63) + (ns(x * .06, 3) - .5) * 9), fold = Math.exp(-cr * cr / 2.2), wr = sm(15, 2, Math.hypot(Math.max(0, 17 - Math.min(x, q.w - x)), Math.max(0, 17 - Math.min(y, q.h - y))) > 17 ? 0 : 16) * 0 + sm(6.5, .2, d + (fb(x * .1 + 9, y * .1) - .5) * 11); let c = o.map((v, i) => v * [1, .95, .84][i] * (.86 + .2 * a + .12 * k)); c = m3(c, [70, 58, 42], spk * .5 + stain * .34); c = m3(c, [214, 204, 180], cl(fold * .62 + wr * .72)); const pt = m.f * sm(.2, .5, ns(x * .42 + 4, y * .42) * .5 + k * .32 + a * .24 - fold * .7); return {z: (a + b) * .36 + k * .24 - fold * .9 - wr * .5 + pt * .1, c: m3(c, [28, 25, 22], pt * .9), g: .04 + pt * .05, mt: 0}; }, front(x, y, d, m, q, o) { return MAT.survival.back(x, y, d, {p: m.p, f: 0, r: m.r}, q, o); }, core: [196, 180, 148], corn: [138, 120, 92]},
    cyber: {r: 5, text: '#f4f7f2', col: y => y.map(v => 9 + v * 44), back(x, y, d, m, q, o) { const wv = Math.sin(x * 2.5) * Math.sin(y * 2.5), t = m.t, c = o.map(v => v * (.92 + .06 * wv)), pad = m.f; return {z: wv * .07 + t * .62 + pad * .5 - m.v * .9, c: m3(m3(c, o.map((v, i) => v * 1.45 + [16, 15, 6][i]), t * .75), [222, 178, 92], pad), g: .3 + pad * .6, mt: pad, gl: .3}; }, front(x, y, d, m, q, o) { return MAT.cyber.back(x, y, d, {p: 0, f: 0, r: 0, t: m.t * .55, v: 0}, q, o); }, core: [198, 186, 120], corn: [120, 108, 62]}};
  /* 压上去的图案：红=压下去的面，绿=箔或漆，蓝=铜线 */
  function art(look, w, hh, make, fb_, D, sd) { const c = make(w * D, hh * D), x = c.getContext('2d'), cx = w / 2, cy = hh / 2, u = w / 273; x.scale(D, D); x.globalCompositeOperation = 'lighter'; x.lineJoin = x.lineCap = 'round'; const P = '#f00', F = '#0f0', T = '#00f', rr = (a, r) => { x.beginPath(); x.roundRect(a, a, w - a * 2, hh - a * 2, r); }, word = (col, fs, y) => { x.fillStyle = col; x.font = `600 ${fs}px ${fb_}`; x.textAlign = 'center'; x.textBaseline = 'middle'; [...'城印'].forEach((ch, i) => x.fillText(ch, cx + (i - .5) * fs * 1.34, y)); };
    if (look === 'paper') { x.strokeStyle = P; x.lineWidth = 4.2 * u; rr(15 * u, 4); x.stroke(); x.strokeStyle = F; x.lineWidth = 1.1 * u; rr(15 * u, 4); x.stroke(); x.lineWidth = .7 * u; rr(20 * u, 2); x.stroke(); x.fillStyle = P; x.beginPath(); x.ellipse(cx, cy, 74 * u, 74 * u, 0, 0, 7); x.fill(); x.strokeStyle = F; for (let k = 0; k < 3; k++) { x.lineWidth = [.6, .5, .6][k] * u; for (let j = 0; j < 2; j++) { x.beginPath(); for (let i = 0; i <= 720; i++) { const a = i / 720 * Math.PI * 2, r = (66 - k * 3 + (5 - k) * Math.cos(a * (18 + k * 6) + j * Math.PI)) * u; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.stroke(); } } word(P, 37 * u, cy); word(F, 37 * u, cy); }
    if (look === 'stardust') { x.strokeStyle = F; for (let i = 1; i < 9; i++) { x.lineWidth = .5 * u; x.setLineDash(i % 2 ? [] : [1.2 * u, 3.4 * u]); x.beginPath(); x.arc(cx, cy, (58 + i * i * 1.5 + i * 8) * u, 0, 7); x.stroke(); } x.setLineDash([]); const r = rng(sd); for (let i = 0; i < 90; i++) { const a = r() * 6.283, q = (60 + r() * 190) * u, X = cx + Math.cos(a) * q, Y = cy + Math.sin(a) * q, z = (.4 + r() * r() * r() * 3.4) * u; if (X < 14 || X > w - 14 || Y < 14 || Y > hh - 14) continue; x.fillStyle = F; x.beginPath(); for (let k = 0; k < 8; k++) { const b = k * Math.PI / 4, e = k % 2 ? z * .34 : z * (z > 1.6 * u ? 2 : 1); x[k ? 'lineTo' : 'moveTo'](X + Math.cos(b) * e, Y + Math.sin(b) * e); } x.fill(); } word(P, 37 * u, cy); word(F, 37 * u, cy); }
    if (look === 'survival') { word(F, 46 * u, cy); x.fillStyle = F; x.save(); x.globalCompositeOperation = 'destination-out'; [...'城印'].forEach((_, i) => x.fillRect(cx + (i - .5) * 46 * u * 1.34 - 1.4 * u, cy - 30 * u, 2.8 * u, 60 * u)); x.restore(); x.fillRect(26 * u, cy - 46 * u, w - 52 * u, 3 * u); x.fillRect(26 * u, cy + 43 * u, w - 52 * u, 3 * u); const r = rng(sd); for (let i = 0, a = 26 * u; a < w - 30 * u; i++) { const t = (1.5 + (r() * 3 | 0) * 1.6) * u; x.fillRect(a, hh - 58 * u, t, 24 * u); a += t + (1.6 + (r() * 3 | 0) * 1.5) * u; } }
    if (look === 'cyber') { const r = rng(sd), g = 9 * u; x.strokeStyle = T; x.lineWidth = 2.1 * u; for (let i = 0; i < 34; i++) { let X = Math.round((r() * w) / g) * g, Y = Math.round((r() * hh) / g) * g, a = (r() * 8 | 0) * Math.PI / 4; const p = [[X, Y]]; for (let k = 0; k < 4; k++) { const n = (2 + r() * 7 | 0) * g * (a % (Math.PI / 2) ? 1.414 : 1); X += Math.cos(a) * n; Y += Math.sin(a) * n; p.push([X, Y]); a += (r() > .5 ? 1 : -1) * Math.PI / 4; } x.globalCompositeOperation = 'source-over'; x.strokeStyle = '#000'; x.lineWidth = 6 * u; x.beginPath(); p.forEach((q, k) => x[k ? 'lineTo' : 'moveTo'](...q)); x.stroke(); x.strokeStyle = T; x.lineWidth = 2.1 * u; x.stroke(); for (const q of [p[0], p[4]]) { x.fillStyle = '#000'; x.beginPath(); x.arc(...q, 4.6 * u, 0, 7); x.fill(); x.fillStyle = F; x.beginPath(); x.arc(...q, 3.1 * u, 0, 7); x.fill(); x.fillStyle = P; x.beginPath(); x.arc(...q, 1.3 * u, 0, 7); x.fill(); } } x.fillStyle = '#000'; x.fillRect(cx - 62 * u, cy - 34 * u, 124 * u, 68 * u); x.globalCompositeOperation = 'lighter'; word(F, 40 * u, cy); for (let i = 0; i < 11; i++) { x.fillStyle = F; x.fillRect(24 * u + i * (w - 48 * u) / 11, hh - 30 * u, (w - 48 * u) / 11 - 4 * u, 30 * u); } }
    return x.getImageData(0, 0, c.width, c.height).data; }
  function bake(img, look, C, w, hh, make) {
    const D = 2, W = Math.round(w * D), H = Math.round(hh * D), M = MAT[look] || MAT.paper, tint = M.col(dye(img, C, make)), fbn = getComputedStyle(ph()).getPropertyValue('--fb') || 'serif', A = art(look, w, hh, make, fbn, D, FIN.hash(look + Math.round(tint[0] * 9 + tint[1]))), R = M.r * w / 273 + (look === 'stardust' ? 8 : 0), T3 = 3.2, Q = {w, h: hh}, L0 = DESK.L, Ls = [-.42, 0, .42].map(a => { const v = [L0[0] + a, L0[1], L0[2]], hv = [v[0], v[1], v[2] + 1], l = Math.hypot(...hv); return hv.map(t => t / l); });
    const G = [0, 1, 2].map(() => make(W, H)), I = G.map(c => c.getContext('2d').createImageData(W, H)), side = (fn, gl) => { const Z = new Float32Array(W * H), S_ = new Array(W * H), c = make(W, H), x = c.getContext('2d'), im = x.createImageData(W, H), o = im.data;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i, X = (i + .5) / D, Y = (j + .5) / D, ex = Math.max(R - Math.min(X, w - X), 0), ey = Math.max(R - Math.min(Y, hh - Y), 0), d = R - Math.hypot(ex, ey) + Math.min(0, 0) + (ex || ey ? 0 : Math.min(X, w - X, Y, hh - Y) - R), q = k * 4, f = fn(X, Y, d, {p: A[q] / 255, f: A[q + 1] / 255, t: A[q + 2] / 255, v: A[q] / 255, r: Math.hypot(X - w / 2, Y - hh / 2)}, Q, tint); S_[k] = f; f.d = d; let z = f.z; if (M.bevel) z -= sm(T3 * 1.3, 0, d) * 2.4; else z -= sm(1.8, 0, d) * 1.1; Z[k] = z; }
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i, f = S_[k], zx = (Z[j * W + Math.min(W - 1, i + 1)] - Z[j * W + Math.max(0, i - 1)]) * .5 * D, zy = (Z[Math.min(H - 1, j + 1) * W + i] - Z[Math.max(0, j - 1) * W + i]) * .5 * D, l = Math.hypot(zx, zy, 1), n = [-zx / l, -zy / l, 1 / l], df = Math.max(0, n[0] * L0[0] + n[1] * L0[1] + n[2] * L0[2]), X = i / W, Y = j / H, fall = 1.12 - .3 * (X * .45 + Y * .75); let c3 = f.c, q = k * 4;
        /* 切口：斜切的露出白芯，直切的只在右边、下边看得见一线纸芯 */
        if (M.bevel) c3 = m3(c3, M.core, sm(T3, T3 - .7, f.d) * .96); else { const lo = (i / D > w - R || j / D > hh - R) ? 1 : .35, layer = .82 + .3 * ns((f.d) * 2.6, 3); c3 = m3(c3, M.corn.map(v => v * layer), sm(1.7, .7, f.d + (ns(i * .05, j * .05) - .5) * .5) * lo); }
        const a = (.4 + .95 * df) * fall * (1 - .3 * f.mt); for (let t = 0; t < 3; t++) o[q + t] = c3[t] * a; o[q + 3] = 255;
        if (gl) for (let m = 0; m < 3; m++) { const hv = Ls[m], s = Math.max(0, n[0] * hv[0] + n[1] * hv[1] + n[2] * hv[2]), e = f.mt > .3 ? 26 : 14, u = X * .8 + Y * .45, band = Math.exp(-Math.pow((u - .28 - m * .28) / .2, 2)), v = Math.pow(s, e) * f.g * (.35 + 1.15 * band), dd = I[m].data, cc = f.mt > .3 ? m3(f.c, [255, 252, 244], .55) : [255, 250, 240]; dd[q] = cc[0]; dd[q + 1] = cc[1]; dd[q + 2] = cc[2]; dd[q + 3] = cl(v) * 235; } }
      x.putImageData(im, 0, 0); return c; };
    const base = side(M.back, 1), soft = side(M.front, 0); I.forEach((im, m) => G[m].getContext('2d').putImageData(im, 0, 0));
    /* 量字：正面字压着的那一块，最不利的 2% */
    const tx = M.text.match(/\w\w/g).map(v => parseInt(v, 16)), tl = lum(tx), p = soft.getContext('2d').getImageData(W * .1, H * .22, W * .8, H * .56).data, r = []; for (let i = 0; i < p.length; i += 44) { const b = lum([p[i], p[i + 1], p[i + 2]]); r.push((Math.max(b, tl) + .05) / (Math.min(b, tl) + .05)); } r.sort((a, b) => a - b); return {base, soft, gloss: G, text: M.text, ratio: r[r.length * .02 | 0], avg: 0, plain: 1, r: M.r * w / 273}; }
  return {bake, text: k => (MAT[k] || MAT.paper).text};
})();

/* 真实地图：真城市的一张俯瞰图，你走到哪亮到哪。【map】
   图是离线画好的（proto/run/rmap/make.py），手机上只有一块 WebGL 画布：两张底图、一条光带、车灯、灯牌、阿蓬、雨。
   RMAP.prep(T)            提前备好图，返回 Promise；重复调不重复下
   RMAP.show(T, {back})    一整屏。返回键 / Esc：倒着放 0.6 秒再调 back()
   RMAP.rest(T)            最后那一幕（桌上那块亮着的城）的画布，先 await prep(T)；RMAP.rest.box 是那块城在画布里的位置 {x,y,w,h}（CSS 像素），RMAP.rest.at(i) 是第 i 站灯牌的位置
   RMAP.make(root, T, o)   只要画面：{ms, frame(t), live(n), end(), free()}，给「走完」接 */
const RMAP = (() => {
  const DIR = 'assets/rmap/', MS = 4000, KEY = T => (T && T.map) || 'demo', cache = {}, E = FIN.E, seg = FIN.seg, mix = FIN.mix;
  const pic = src => new Promise(r => { const i = new Image(); i.onload = () => (i.decode ? i.decode().catch(() => 0) : Promise.resolve()).then(() => r(i)); i.onerror = () => r(null); i.src = src; });
  const script = src => new Promise(r => { const s = document.createElement('script'); s.src = src; s.onload = s.onerror = () => r(); document.head.append(s); });
  /* 哪几套主题已经有图；没有的先用城市那套。纸本已经重渲成北在上，高低图单独一张；另外三套重渲以后再合回公用的 */
  const LOOKS = ['cyber', 'stardust', 'paper', 'survival'], look = T => LOOKS.includes(T.look) ? T.look : 'cyber';
  const prep = T => { const k = KEY(T) + '-' + look(T); return cache[k] || (cache[k] = (async () => { const [, ...im] = await Promise.all([script(DIR + k + '.meta.js'), pic(DIR + k + '-0.webp'), pic(DIR + k + '-1.webp'), pic(DIR + k + '-2.webp'), pic(DIR + k + '-3.webp'), pic(DIR + (['paper', 'survival'].includes(look(T)) ? k : KEY(T)) + '-z.webp'), FIN.petReady(['walkr', 'walks', 'walkb', 'walkf', 'cheer', 'idle'])]); return {m: (window.RMAPDATA || {})[k], dark: im[0], lit: im.slice(1, 4), z: im[4]}; })()); };

  /* 四套是四种材料：line 0 车灯光带 1 细银线 2 红铅笔 3 雪地脚印；air 0 没有 1 雨 2 雪；cars 路上有没有车；dim 顶上压暗多少（标题要读得清） */
  const CONF = {cyber: {line: 0, air: 1, cars: 1, dim: 1, wet: 1, pet: [1, 1, 1], ink: '#fff', road: null, glow: [1, .72, .42]}, stardust: {mark: [1, .86, .60], line: 1, air: 0, cars: 0, dim: .8, wet: .45, pet: [.92, .98, 1.12], ink: '#fff', road: [1, .84, .58], glow: [.55, .7, 1]}, paper: {mark: [.72, .13, .10], line: 2, air: 0, cars: 0, dim: 0, wet: 0, pet: [1.55, 1.5, 1.3], ink: '#2a1a16', road: [.72, .13, .10], glow: [0, 0, 0]}, survival: {mark: [1, .66, .32], line: 3, air: 2, cars: 0, dim: .7, wet: 0, pet: [1.05, 1.08, 1.12], ink: '#fff', road: [.13, .17, .25], glow: [1, .6, .3]}};

  /* ---------- 路线：图上的位置、走到第几毫秒在哪 ---------- */
  function path(m, n) {
    let p = []; for (let i = 0; i < m.route.length; i += 2) p.push([m.route[i], m.route[i + 1]]); const N = p.length, a = m.H / m.W;
    for (let k = 0; k < 3; k++) p = p.map((q, i) => i && i < N - 1 ? [(p[i - 1][0] + q[0] * 2 + p[i + 1][0]) / 4, (p[i - 1][1] + q[1] * 2 + p[i + 1][1]) / 4] : q);   // 拐角收圆
    const at = s => { const f = clamp(s, 0, 1) * (N - 1), i = Math.min(N - 2, Math.floor(f)), v = f - i; return [mix(p[i][0], p[i + 1][0], v), mix(p[i][1], p[i + 1][1], v), mix(m.scale[i], m.scale[i + 1], v)]; };
    const stops = n === m.stopAt.length ? m.stopAt.slice() : Array.from({length: n}, (_, i) => n < 2 ? 0 : i / (n - 1));
    /* 镜头跟的不是脚，是前后一大段的平均：拐弯时不甩 */
    const M = 121, soft = Array.from({length: M}, (_, j) => { let x = 0, y = 0, w = 0; for (let k = -10; k <= 14; k++) { const q = at(j / (M - 1) + k * .012), g = Math.exp(-Math.pow((k - 2) / 7, 2)); x += q[0] * g; y += q[1] * g; w += g; } return [x / w, y / w]; }), eye = s => { const f = clamp(s, 0, 1) * (M - 1), i = Math.min(M - 2, Math.floor(f)), v = f - i; return [mix(soft[i][0], soft[i + 1][0], v), mix(soft[i][1], soft[i + 1][1], v)]; };
    /* 每段的时间：长的多给，但不按比例，短的也看得清；到站停一下 */
    const A = 420, B = MS - 960, w = stops.slice(1).map((s, i) => .35 + Math.sqrt(s - stops[i])), sum = w.reduce((x, y) => x + y, 0) || 1, dwell = Math.min(110, 700 / n), T0 = [A]; w.forEach(q => T0.push(T0[T0.length - 1] + (B - A) * q / sum));
    const s = t => { if (t <= A) return stops[0] || 0; for (let i = 1; i < n; i++) if (t < T0[i]) return mix(stops[i - 1], stops[i], (u => u * u * (3 - 2 * u))(clamp((t - T0[i - 1] - dwell / 2) / (T0[i] - T0[i - 1] - dwell), 0, 1))); return stops[n - 1]; };
    let ul = 0; for (let i = 1; i < N; i++) ul += Math.hypot(p[i][0] - p[i - 1][0], (p[i][1] - p[i - 1][1]) * a); return {p, N, a, at, eye, stops, s, T0, A, B, m100: clamp(110 * ul / Math.max(1, m.len), .05, .2)};
  }

  /* ---------- 每站的图摆哪边：不压路线、不压别的站、不压阿蓬，也不出边 ---------- */
  function place(P, n, W, k, bw, bh) { const mw = W * k, mh = W * k * P.a, q = P.stops.map(e => { const a = P.at(e); return [a[0] * mw, a[1] * mh]; }), rt = P.p.filter((_, i) => i % 2 === 0).map(a => [a[0] * mw, a[1] * mh]), D = []; for (const [cx, cy, c] of [[1, 0, 0], [-1, 0, 0], [1, .62, .6], [-1, .62, .6], [1, -.62, .6], [-1, -.62, .6], [0, 1, 2.4], [0, -1, 3], [1.5, 0, 2.6], [-1.5, 0, 2.6], [1.5, .9, 3.4], [-1.5, .9, 3.4], [1.5, -.9, 3.4], [-1.5, -.9, 3.4]]) D.push([cx * (bw / 2 + 10), cx === 0 ? cy * (bh / 2 + 11) : cy * (bh / 2 + 6), c]);
    const last = q[n - 1], pet = [last[0] - 27, last[1] - 66, last[0] + 27, last[1] + 4], hit = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])), rc = (i, d) => [q[i][0] + d[0] - bw / 2, q[i][1] + d[1] - bh / 2, q[i][0] + d[0] + bw / 2, q[i][1] + d[1] + bh / 2], pick = q.map(() => D[0]);
    const cost = (i, d) => { const r = rc(i, d); let c = d[2]; const out = Math.max(0, 7 - r[0]) + Math.max(0, r[2] - mw + 7) + Math.max(0, 7 - r[1]) + Math.max(0, r[3] - mh + 7); c += out * 3; for (const a of rt) if (a[0] > r[0] - 3 && a[0] < r[2] + 3 && a[1] > r[1] - 3 && a[1] < r[3] + 3) c += .55; for (let j = 0; j < n; j++) if (j !== i) { c += hit(r, rc(j, pick[j])) * .05; const a = q[j]; if (a[0] > r[0] - 8 && a[0] < r[2] + 8 && a[1] > r[1] - 8 && a[1] < r[3] + 8) c += 9; } return c + hit(r, pet) * .05; };
    for (let it = 0; it < 6; it++) for (let i = n - 1; i >= 0; i--) { let b = null; for (const d of D) { const c = cost(i, d); if (!b || c < b[0]) b = [c, d]; } pick[i] = b[1]; } return pick.map((d, i) => ({x: d[0] / bw, y: d[1] / bw, r: rc(i, d).map((v, j) => v / k)})); }

  /* ---------- 哪儿什么时候亮：离走过的路近的先亮，越远越晚；连成一片，不分段 ---------- */
  function wave(P) { const w = 128, hh = Math.round(w * P.a), d = new Uint8Array(w * hh * 4), q = []; for (let i = 0; i < P.N; i += 3) q.push([P.p[i][0], P.p[i][1] * P.a, i / (P.N - 1)]); for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const u = (x + .5) / w, v = (y + .5) / w; let a = 9, b = 9; for (const [px, py, s] of q) { const e = Math.hypot(u - px, v - py), c = s + e * .9; if (c < a) a = c; if (e < b) b = e; } const o = (y * w + x) * 4; d[o] = Math.min(255, a * 102); d[o + 1] = Math.min(255, b * 255); d[o + 3] = 255; } return {w, h: hh, d}; }

  /* ---------- 灯牌：那一站的图，厚边、有灯；站名是牌子上的字 ---------- */
  const CW = 384, CP = 288, CN = 76, CH = CP + CN;
  /* 图没到时每一站的纸色；PAGE 是信纸要压到多深，写了的主题才压 */
  const SLIP = ['#e9d3a4', '#e3cba0', '#edd9b2', '#dfc89c'], PAGE = {cyber: '#f0cf96'};
  /* 是不是一整张信纸：到处一样亮，几乎没有明暗 */
  const plain = im => { if (im._pl != null) return im._pl; const c = h('canvas', {width: 12, height: 12}), x = c.getContext('2d'); x.drawImage(im, 0, 0, 12, 12); const d = x.getImageData(0, 0, 12, 12).data; let s = 0, q = 0; for (let i = 0; i < 576; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; s += l; q += l * l; } s /= 144; return im._pl = s > 150 && Math.sqrt(Math.max(0, q / 144 - s * s)) < 24; };
  async function boards(T, lk) {
    const n = T.stops.length, cols = 4, rows = Math.ceil(n / cols), c = h('canvas', {width: cols * CW, height: Math.max(1, rows) * CH}), x = c.getContext('2d'), av = [], out = {c, cols, rows: Math.max(1, rows), av, v: 0}, slow = new Promise(r => setTimeout(r, 900)), pics = T.stops.map(s => s.pic ? pic(s.pic) : Promise.resolve(null));
    for (let i = 0; i < n; i++) { const s = T.stops[i], X = i % cols * CW, Y = (i / cols | 0) * CH; let im = null; const tint = () => { let col = [1, .8, .55]; if (im) { const q = h('canvas', {width: 1, height: 1}), y = q.getContext('2d'); y.drawImage(im, 0, 0, 1, 1); const d = y.getImageData(0, 0, 1, 1).data, m = Math.max(d[0], d[1], d[2], 1); col = [d[0] / m, d[1] / m, d[2] / m]; } av[i] = col; }, one = (show = 1) => { x.save(); x.translate(X, Y); x.beginPath(); x.rect(0, 0, CW, CH); x.clip();
      const draw = (a, b, w, hh) => { x.fillStyle = SLIP[i % SLIP.length]; x.fillRect(a, b, w, hh); if (im && show) { const k = Math.max(w / im.width, hh / im.height); x.save(); x.beginPath(); x.rect(a, b, w, hh); x.clip(); x.globalAlpha = show; x.drawImage(im, a + w / 2 - im.width * k / 2, b + hh / 2 - im.height * k / 2, im.width * k, im.height * k); if (PAGE[lk] && plain(im)) { /* 一整张信纸：缩小了字会糊成一片灰，把纸压深、字压黑 */ x.globalCompositeOperation = 'multiply'; x.drawImage(im, a + w / 2 - im.width * k / 2, b + hh / 2 - im.height * k / 2, im.width * k, im.height * k); x.fillStyle = PAGE[lk]; x.fillRect(a, b, w, hh); } x.restore(); } }, r = rng(FIN.hash(s.name));
      if (lk === 'paper') { /* 邮票：真的半圆齿孔，贴在纸上，影子往右下 */
        const m = 14, w = CW - m * 2 - 6, hh = CP - m * 2 - 6, nx = 13, ny = 9, q = 7.2; x.save(); x.shadowColor = 'rgba(40,22,10,.55)'; x.shadowBlur = 11; x.shadowOffsetX = 5; x.shadowOffsetY = 7; const f = new Path2D(); f.moveTo(m, m); for (let j = 0; j < nx; j++) { const c = m + w * (j + .5) / nx; f.lineTo(c - q, m); f.arc(c, m, q, Math.PI, 0, true); } f.lineTo(m + w, m); for (let j = 0; j < ny; j++) { const c = m + hh * (j + .5) / ny; f.lineTo(m + w, c - q); f.arc(m + w, c, q, -Math.PI / 2, Math.PI / 2, true); } f.lineTo(m + w, m + hh); for (let j = nx - 1; j >= 0; j--) { const c = m + w * (j + .5) / nx; f.lineTo(c + q, m + hh); f.arc(c, m + hh, q, 0, Math.PI, true); } f.lineTo(m, m + hh); for (let j = ny - 1; j >= 0; j--) { const c = m + hh * (j + .5) / ny; f.lineTo(m, c + q); f.arc(m, c, q, Math.PI / 2, -Math.PI / 2, true); } f.closePath(); x.fillStyle = '#f7efdd'; x.fill(f); x.restore(); x.save(); x.clip(f); for (let j = 0; j < 500; j++) { x.fillStyle = r() < .5 ? 'rgba(120,90,50,.07)' : 'rgba(255,255,255,.2)'; x.fillRect(r() * CW, r() * CP, 1 + r() * 9, .8); } x.restore(); draw(m + 21, m + 21, w - 42, hh - 42); x.fillStyle = 'rgba(247,226,186,.16)'; x.fillRect(m + 21, m + 21, w - 42, hh - 42); }
      else if (lk === 'survival') { /* 木板牌：旧木头，顶上压着雪 */
        const g = x.createLinearGradient(0, 0, 0, CP); g.addColorStop(0, '#6d5238'); g.addColorStop(1, '#33251a'); x.fillStyle = g; x.beginPath(); x.roundRect(5, 22, CW - 10, CP - 28, 3); x.fill(); for (let j = 0; j < 190; j++) { x.fillStyle = r() < .6 ? 'rgba(16,9,4,.22)' : 'rgba(220,180,130,.09)'; x.fillRect(5 + r() * (CW - 60), 22 + r() * (CP - 30), 20 + r() * 90, 1.4); } draw(27, 44, CW - 54, CP - 72); const l = x.createRadialGradient(CW * .82, 40, 10, CW * .7, CP * .4, CW * .85); l.addColorStop(0, 'rgba(255,190,104,.42)'); l.addColorStop(.5, 'rgba(60,44,40,.10)'); l.addColorStop(1, 'rgba(8,12,24,.46)'); x.fillStyle = l; x.fillRect(27, 44, CW - 54, CP - 72);
        [[14, 32], [CW - 14, 32], [14, CP - 16], [CW - 14, CP - 16]].forEach(([a, b]) => { x.fillStyle = '#17110c'; x.beginPath(); x.arc(a, b, 4, 0, 7); x.fill(); }); x.fillStyle = '#e9f0f9'; x.beginPath(); x.moveTo(0, 32); for (let j = 0; j <= 24; j++) x.lineTo(j / 24 * CW, 8 + 7 * Math.sin(j * .9 + i) * r() + (j === 0 || j === 24 ? 12 : 0)); for (let j = 24; j >= 0; j--) x.lineTo(j / 24 * CW, 28 + r() * 8 * (1 + Math.sin(j * 1.7 + i))); x.closePath(); x.fill(); }
      else { const sd = lk === 'stardust', g = x.createLinearGradient(0, 0, CW, CP); if (sd) { g.addColorStop(0, '#f3dfb4'); g.addColorStop(.3, '#a98a55'); g.addColorStop(1, '#3a2c17'); } else { g.addColorStop(0, '#59606e'); g.addColorStop(.35, '#20242d'); g.addColorStop(1, '#0a0c11'); } x.fillStyle = g; x.beginPath(); x.roundRect(3, 3, CW - 6, CP - 6, sd ? 5 : 12); x.fill(); const e = sd ? 11 : 15; draw(e, e, CW - e * 2, CP - e * 2);
        const l = x.createRadialGradient(CW / 2, CP * .5, CP * .15, CW / 2, CP * .5, CW * .62); l.addColorStop(0, sd ? 'rgba(255,226,168,.26)' : 'rgba(255,240,214,.20)'); l.addColorStop(1, 'rgba(8,8,20,.34)'); x.fillStyle = l; x.fillRect(e, e, CW - e * 2, CP - e * 2); if (!sd) { x.strokeStyle = 'rgba(255,246,224,.95)'; x.lineWidth = 2.5; x.beginPath(); x.roundRect(13, 13, CW - 26, CP - 26, 6); x.stroke(); } }
      /* 站名：一行，字数多就小一点 */
      { const pp = lk === 'paper', ff = pp ? '"Songti SC","STSong",serif' : '"PingFang SC",sans-serif', t = s.name.replace(/\s*·\s*/g, '·'); let f = 50; x.font = `800 ${f}px ${ff}`; f = Math.min(f, f * (CW - 26) / x.measureText(t).width); x.font = `800 ${f}px ${ff}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = pp ? 'rgba(244,232,206,1)' : 'rgba(0,0,0,.9)'; x.shadowBlur = 12; x.fillStyle = pp ? '#2a1a16' : '#fff'; for (let j = 0; j < (pp ? 5 : 2); j++) x.fillText(t, CW / 2, CP + CN / 2); } x.restore(); };
      /* 图到了才出现；等过 0.9 秒还没到，先用这一站的纸色，到了再淡进来 */
      const got = pics[i], ok = await Promise.race([got, slow]); im = ok || null; tint(); one();
      if (ok === undefined) got.then(async q => { if (!q) return; im = q; tint(); for (let v = 1; v <= 6; v++) { x.clearRect(X, Y, CW, CH); one(v / 6); out.v++; await new Promise(r => setTimeout(r, 40)); } }); }
    return out;
  }
  /* 水名、几条主路名：顺着真的方向躺在地上 */
  /* 地上的字：江名和几条主路，沿着路写。贴图只存黑白字形，画的时候再收边，拉近也不糊 */
  function labels(m, P, W, lk, AV) { const k = 1024 / W, c = h('canvas', {width: 1024, height: Math.min(2048, Math.round(1024 * P.a))}), x = c.getContext('2d'), CW2 = c.width, CH2 = c.height, ff = lk === 'paper' ? '"Songti SC","STSong",serif' : '"PingFang SC",sans-serif', used = []; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
    const put = (q, u, v, an, size) => { x.save(); x.translate(u * CW2, v * CH2); x.rotate(an); x.scale(1, .86); x.font = `700 ${size * k}px ${ff}`; x.fillText(q, 0, 0); x.restore(); };
    (m.water || []).forEach(w => { const [a, b, c2, d] = w.p, g = [...w.t], n = g.length, vert = Math.abs((d - b) * P.a) > Math.abs(c2 - a); let an = vert ? 0 : Math.atan2((d - b) * P.a, c2 - a), rev = false; if (Math.abs(an) > Math.PI / 2) { an += an > 0 ? -Math.PI : Math.PI; rev = true; } if (vert && d < b) rev = true; g.forEach((q, i) => { const u = (rev ? n - 1 - i : i) / Math.max(1, n - 1); put(q, mix(a, c2, u), mix(b, d, u), an, vert ? 16 : 13); }); });
    /* 主路：每个名字挑最直最长的一截，避开站和别的字 */
    const by = {}; m.roads.forEach(r => { (by[r[1]] = by[r[1]] || []).push(r); }); const st = P.stops.map(e => P.at(e)), want = Object.entries(by).map(([t, l]) => [t, l, l.reduce((a, r) => a + r[2].length, 0) * (l[0][0] < 2 ? 2 : 1)]).sort((a, b) => b[2] - a[2]).slice(0, 14); let left = 6;
    for (const [t, l] of want) { if (!left) break; const g = [...t], n = g.length, sz = 9.5, gap = sz * 1.5; let best = null; for (const r of l) { const p = r[2], pt = []; let len = 0; for (let i = 0; i < p.length; i += 2) { if (i) len += Math.hypot((p[i] - p[i - 2]) * W, (p[i + 1] - p[i - 1]) * W * P.a); pt.push([len, p[i] * W, p[i + 1] * W * P.a]); } const need = gap * (n - 1); if (len < need + 4) continue; const at = q => { let i = 1; while (i < pt.length - 1 && pt[i][0] < q) i++; const A = pt[i - 1], B = pt[i], f = (q - A[0]) / Math.max(1e-6, B[0] - A[0]); return [mix(A[1], B[1], f), mix(A[2], B[2], f), Math.atan2(B[2] - A[2], B[1] - A[1])]; };
        for (let o = 2; o + need <= len; o += 8) { const q = g.map((_, i) => at(o + i * gap)); if (q.some(e => e[0] < 14 || e[0] > W - 14 || e[1] < 165 || e[1] > W * P.a - 24 || AV.some(r => e[0] > r[0] - 7 && e[0] < r[2] + 7 && e[1] > r[1] - 7 && e[1] < r[3] + 7))) continue; let near = 99; q.forEach(e => { st.forEach(z => { near = Math.min(near, Math.hypot(e[0] - z[0] * W, e[1] - z[1] * W * P.a) - 14); }); used.forEach(z => { near = Math.min(near, Math.hypot(e[0] - z[0], e[1] - z[1]) - 22); }); }); if (near < 8) continue; const bend = Math.abs(q[0][2] - q[n - 1][2]), sc = Math.min(near, 40) - bend * 30 - Math.abs(q[0][0] / W - .5) * 10; if (!best || sc > best[0]) best = [sc, q]; } }
      if (!best) continue; let q = best[1]; const an = q[n >> 1][2], up = Math.abs(Math.sin(an)) > .74, flip = up ? q[n - 1][1] < q[0][1] : q[n - 1][0] < q[0][0]; if (flip) q = q.slice().reverse(); q.forEach((e, i) => { let a = e[2]; if (up) { a = a > 0 ? a - Math.PI / 2 : a + Math.PI / 2; } else if (flip) a += Math.PI; while (a > Math.PI / 2) a -= Math.PI; while (a < -Math.PI / 2) a += Math.PI; put(g[i], e[0] / W, e[1] / (W * P.a), a, sz); used.push(e); }); left--; }
    return c; }

  /* ---------- 画布 ---------- */
  const PRE = 'precision highp float;\n', VW = 'uniform vec2 S;uniform vec4 V;uniform vec3 R;uniform float A;\nvec2 im(vec2 q){return vec2(S.x*.5+(q.x-V.x)*S.x*V.z,V.w+(q.y-V.y)*S.x*V.z*A);}\nvec4 out3(vec2 p,float z){vec3 q=vec3(p.x-S.x*.5,p.y-V.w,z);float c=cos(R.y),s=sin(R.y);q=vec3(q.x*c+q.z*s,q.y,-q.x*s+q.z*c);c=cos(R.x);s=sin(R.x);q=vec3(q.x,q.y*c-q.z*s,q.y*s+q.z*c);float w=1.-q.z/1100.;vec2 o=vec2(q.x,q.y)+vec2(S.x*.5,V.w)*w;return vec4(o.x/S.x*2.-w,w-o.y/S.y*2.,0.,w);}\n';
  const GLS = {
    city: [PRE + VW + 'attribute vec2 a;uniform vec4 B;varying vec2 t,g;varying vec2 px;void main(){t=a;g=vec2(a.x,mix(B.x,B.y,a.y));vec2 p=im(g);px=p;gl_Position=out3(p,0.);}',
      PRE + 'varying vec2 t,g;varying vec2 px;uniform sampler2D L,D,Z,F;uniform vec4 H;uniform vec4 K;uniform vec2 S;uniform vec3 Q;uniform float SS;\nfloat h1(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}\nfloat n1(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}\nvoid main(){vec3 z=texture2D(Z,g).rgb;float gr=smoothstep(.55,.95,z.b);vec2 w=vec2(n1(vec2(g.x*420.,g.y*700.-H.z*1.7))-.5,0.)*gr*.0011;vec3 l;if(SS>0.){vec2 e=vec2(SS,SS*3.*.4613);l=(texture2D(L,t+w+vec2(-e.x,-e.y)*.25).rgb+texture2D(L,t+w+vec2(e.x,-e.y)*.25).rgb+texture2D(L,t+w+vec2(-e.x,e.y)*.25).rgb+texture2D(L,t+w+vec2(e.x,e.y)*.25).rgb)*.25;}else l=texture2D(L,t+w).rgb;\nvec3 d=texture2D(D,g).rgb;vec2 f=texture2D(F,g).rg;float a=f.x*2.5,r=f.y;float x=H.x-a-h1(floor(g*vec2(92.,200.)))*.035;float k=smoothstep(0.,.045,x)*(1.-smoothstep(H.y*.45,H.y,r));float pop=exp(-pow((x-.02)*26.,2.))*step(0.,x)*(1.-smoothstep(H.y*.45,H.y,r));k*=.93+.07*n1(vec2(H.z*2.,g.y*60.));\nvec3 c;if(K.z>.5){vec2 q=vec2(g.x,g.y*Q.x);float n=n1(q*9.)*.50+n1(q*23.+7.)*.28+n1(q*61.+3.)*.15+n1(q*170.)*.07;float ks=K.w/.12;float y=min(H.x-a,(K.w-r)*1.3)+(n-.5)*.15*ks;float wet=smoothstep(-.075,.0,y);float kk=smoothstep(-.012,.030,y);float dry=smoothstep(.02,.34,H.x-a);float rim=smoothstep(-.012,.012,y)*(1.-smoothstep(.012,.050,y))*(1.-.65*dry);vec2 o=vec2(n1(q*11.)-.5,n1(q*11.+50.)-.5)*.0045*vec2(1.,3.);vec3 bl=(texture2D(L,clamp(t+o,0.,1.)).rgb+texture2D(L,clamp(t-o.yx*vec2(.33,3.),0.,1.)).rgb+texture2D(L,clamp(t+o*vec2(-.8,.6),0.,1.)).rgb)*.3333;float pl=dot(d,vec3(.333));bl=mix(vec3(dot(bl,vec3(.333))),bl,1.7);vec3 wash=d*mix(vec3(1.),clamp(bl/vec3(.86,.80,.69),0.,1.12),.75);vec3 dd=d*(1.-.10*wet*(1.-kk));c=mix(dd,mix(wash,l,smoothstep(.0,.085,y)),kk);c*=1.-rim*vec3(.17,.20,.22);c*=1.+(n1(q*90.)-.5)*.10*kk*(1.-dry);}else c=mix(d,l,k)+l*pop*.55;c*=H.w;c*=mix(1.,smoothstep(-.02,.30,px.y/S.y)*.62+.38,K.x);\n'
      + 'if(K.y>0.){vec2 q=(g-.5)*vec2(1.,Q.x);vec2 b=vec2(.5,.5*Q.x)-Q.y;vec2 e=abs(q)-b;float m=length(max(e,0.))+min(max(e.x,e.y),0.)-Q.y;float aa=Q.z;float al=1.-smoothstep(-aa,aa,m);float ed=smoothstep(-aa*7.,-aa*1.2,m);float li=dot(normalize(q+1e-4),normalize(vec2(-.6,-.8)));c=K.z>.5?mix(c,c*(.90+.16*smoothstep(-.2,.9,li)),ed*K.y):mix(c,c*.6+vec3(.95,.97,1.)*(.18+.62*smoothstep(-.1,.9,li)),ed*K.y);gl_FragColor=vec4(c*mix(1.,al,K.y),mix(1.,al,K.y));}else gl_FragColor=vec4(c,1.);}'],
    road: [PRE + VW + 'attribute vec4 a;attribute vec2 b;uniform float w;varying vec3 v;varying vec2 g;void main(){v=vec3(a.z,a.w,b.x);vec2 p=im(a.xy);vec2 q=im(a.xy+b*.01);vec2 d=normalize(q-p+vec2(1e-5));p+=vec2(-d.y,d.x)*a.z*w;g=vec2((p.x-S.x*.5)/(S.x*V.z)+V.x,(p.y-V.w)/(S.x*V.z*A)+V.y);gl_Position=out3(p,1.);}',
      PRE + 'varying vec3 v;varying vec2 g;uniform sampler2D Z;uniform vec4 H;uniform vec3 C;uniform vec2 G;uniform float M;float h1(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5453);}\nfloat n1(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}\nvoid main(){float s=v.y,x=v.x,b=H.x-s;if(b<-.004)discard;float oc=mix(.30,1.,smoothstep(.35,.9,texture2D(Z,g).b));float t=s*G.x;float on=smoothstep(-.004,.002,b);\nif(M>2.5){float st=t/7.5,i=floor(st),f=fract(st)-.5,sd=mod(i,2.)*2.-1.;vec2 q=vec2((x-sd*.20)*1.0,f*.95);q.x+=q.y*sd*.12;float a=length(q*vec2(9.5,4.6)*vec2(1.+.3*smoothstep(.0,.3,q.y),1.));float ft=1.-smoothstep(.62,1.,a);float rim=smoothstep(.75,1.05,a)*(1.-smoothstep(1.05,1.6,a));float tr=exp(-x*x*9.)*.20*(.6+.8*n1(vec2(t*.3,x*6.)));float vis=mix(.5,1.,smoothstep(.35,.9,texture2D(Z,g).b));float k=on*vis*H.y;float al=clamp(ft*.86+tr,0.,.9)*k;gl_FragColor=vec4(C*al+vec3(.75,.84,.98)*rim*.34*k*(1.-ft),al);return;}\nif(M>1.5){float w=(n1(vec2(t*.16,1.))-.5)*.20+(n1(vec2(t*.6,4.))-.5)*.06;float pr=.72+.5*n1(vec2(t*.05,7.));float e=abs(x-w);float ln=1.-smoothstep(.11*pr,.20*pr,e);float e2=abs(x-w*.4+.10-.12*sin(t*.02));ln=max(ln,(1.-smoothstep(.06,.15,e2))*.62);float gr=.55+.65*n1(gl_FragCoord.xy*.42)*n1(gl_FragCoord.xy*.13+9.)*1.7;float vs=smoothstep(.35,.9,texture2D(Z,g).b);float ds=smoothstep(.10,.18,abs(fract(t/8.)-.5));float al=clamp(ln*gr,0.,.93)*on*H.y*mix(.62*ds,1.,vs);gl_FragColor=vec4(C*al,al);return;}\nif(M>.5){float hd=exp(-max(b,0.)*G.x/60.);float l=exp(-x*x*150.)*.55+exp(-x*x*9.)*(.05+.55*hd);gl_FragColor=vec4(mix(C,vec3(1.),.35)*l*on*oc*H.y,0.);return;}\nfloat y=0.;for(int i=0;i<3;i++){float f=float(i);float o=(sin(t*.021+f*2.1)*.5+sin(t*.047+f*4.)*.3)*.22+(f-1.)*.11;y+=exp(-pow((x-o)*G.y*(1.+f*.25),2.))*(.95-.22*f);}float halo=exp(-x*x*5.5)*.30;float hd=exp(-max(b,0.)*G.x/70.);vec3 c=C*(halo*(.75+2.2*hd))+mix(C,vec3(1.,.97,.92),clamp(.62+hd,0.,1.))*y*(.62+1.2*hd);gl_FragColor=vec4(c*on*oc*H.y,clamp(y*.35,0.,.6)*on*oc*H.y);}'],
    spr: [PRE + VW + 'attribute vec3 a;attribute vec2 u;attribute vec4 c;attribute vec4 m;varying vec2 t,g,o;varying vec4 k,n;void main(){t=u;k=c;n=m;o=m.zw;vec2 p=a.xy;g=vec2((p.x-S.x*.5)/(S.x*V.z)+V.x,(p.y-V.w)/(S.x*V.z*A)+V.y);gl_Position=out3(p,a.z);}',
      PRE + 'varying vec2 t,g,o;varying vec4 k,n;uniform sampler2D T,P,Z;uniform vec3 fw,rt,up;uniform float tv,ez,A;\nfloat nearer(){float r=texture2D(Z,g).r;float z=r*r*300.;vec3 d=fw+rt*((2.*g.x-1.)*tv/A)+up*((1.-2.*g.y)*tv);return (ez-z)/max(1e-3,-d.z);}\nvoid main(){float md=n.x;vec2 q=t*2.-1.;if(md<.5){float e=exp(-dot(q,q)*4.5)-.011;gl_FragColor=vec4(k.rgb*max(e,0.)*k.a,0.);}\nelse if(md<1.5){float vis=smoothstep(.45,.8,texture2D(Z,o).b);float e=exp(-q.x*q.x*7.)*smoothstep(1.,.1,abs(t.y*1.25-.25))*exp(-max(0.,t.y-.2)*2.6);float co=exp(-(q.x*q.x*3.+pow((t.y-.2)*6.,2.))*3.);gl_FragColor=vec4((k.rgb*e*.8+vec3(1.)*co*.9*max(k.r,k.b)*vec3(1.,k.g*.9+.1,k.b*.9+.1))*k.a*vis,0.);}\nelse if(md<2.5){vec4 c=texture2D(T,t);gl_FragColor=vec4(c.rgb*k.rgb,c.a)*k.a;}\nelse if(md<3.5){vec4 c=vec4(0.);for(int i=-3;i<=3;i++){float f=float(i);c+=texture2D(T,t+vec2(f*n.z,abs(f)*n.w));}c/=7.;float gr=smoothstep(.5,.95,texture2D(Z,g).b);gl_FragColor=vec4(c.rgb*k.rgb*k.a*(.35+.65*gr),0.);}\nelse if(md<4.5){vec4 c=texture2D(P,t);float oc=mix(smoothstep(-9.,-3.,nearer()-n.y),1.,max(smoothstep(.93,.74,t.y),n.z));float rim=smoothstep(.0,.9,1.-t.y);vec3 b=c.rgb*mix(vec3(.50,.44,.50),vec3(.74,.80,1.04),rim)*k.rgb;gl_FragColor=vec4(b,c.a)*k.a*oc;}\nelse if(md>5.5){float r=length(q),an=atan(q.y,q.x),wb=n.z>1.5&&n.z<2.5?.045*sin(an*2.+n.w)+.012*sin(an*5.+n.w*3.):0.;float aa=.05;float rg=smoothstep(aa,-aa,abs(r-.74-wb)-(n.y>1.5?.05:.10));float ds=smoothstep(aa,-aa,r-.42-wb);float sh=smoothstep(1.,.55,length(q-vec2(.10,.14)));float f=n.y>1.5?0.:ds*n.y;float bd=smoothstep(aa,-aa,r-.72);vec3 base=n.z>1.5&&n.z<2.5?vec3(.97,.93,.82):n.z>2.5?vec3(.10,.13,.20):vec3(.05,.05,.09);float ba=n.y>1.5?0.:bd*.82;float al=max(max(rg,f),ba);vec3 c=mix(base,k.rgb,max(rg,f));float a2=al*k.a;gl_FragColor=vec4(c*a2,max(a2,sh*.28*k.a*(n.y>1.5?0.:1.)));}\nelse {vec4 c=texture2D(P,t);float oc=smoothstep(.5,.9,texture2D(Z,g).b);gl_FragColor=vec4(c.rgb*k.rgb,c.a*.5)*k.a*oc;}}'],
    lab: [PRE + VW + 'attribute vec2 a;varying vec2 t,px;void main(){t=a;px=im(a);gl_Position=out3(im(a),1.);}', PRE + 'varying vec2 t,px;uniform vec2 S;uniform sampler2D T;uniform vec4 o;void main(){float a=texture2D(T,t).a;vec2 e=vec2(.0017,.0008);float b=(texture2D(T,t+e).a+texture2D(T,t-e).a+texture2D(T,t+vec2(e.x,-e.y)).a+texture2D(T,t+vec2(-e.x,e.y)).a)*.25;float w=mix(.34,.12,o.y);float f=smoothstep(.5-w,.5+w,a);float hl=smoothstep(0.,.75,max(a,b))*.62;vec3 c=o.z>.5?mix(vec3(.95,.90,.78),vec3(.15,.10,.09),f):mix(vec3(.02,.04,.09),vec3(1.,.97,.91),f);vec2 tq=abs(px-vec2(S.x*.5,o.w))-vec2(S.x*.5-20.,22.);float al=max(f*.92,hl)*o.x*smoothstep(0.,14.,max(tq.x,tq.y));gl_FragColor=vec4(c*al,al);}'],
    desk: [PRE + 'attribute vec2 a;varying vec2 t;void main(){t=a;gl_Position=vec4(a.x*2.-1.,1.-a.y*2.,0.,1.);}', PRE + 'varying vec2 t;uniform sampler2D T;uniform vec4 B;uniform vec2 S;uniform vec4 o;uniform vec3 C;\nfloat rr(vec2 p,vec2 b,float r){vec2 e=abs(p)-b+r;return length(max(e,0.))+min(max(e.x,e.y),0.)-r;}\nvoid main(){vec3 c=texture2D(T,t).rgb;vec2 p=t*S-B.xy;float a=rr(p-vec2(6.,9.),B.zw,16.),b=rr(p-vec2(20.,30.),B.zw,20.);float s=(1.-smoothstep(-6.,12.,a))*.62;s=max(s,(1.-smoothstep(-34.,58.,b))*.55);c*=1.-s*o.x;float g=rr(p,B.zw,16.);c+=C*exp(-max(g,0.)/46.)*.16*o.y;gl_FragColor=vec4(c,1.);}'],
    rain: [PRE + 'attribute vec2 a;varying vec2 t;void main(){t=a;gl_Position=vec4(a.x*2.-1.,1.-a.y*2.,0.,1.);}', PRE + 'varying vec2 t;uniform vec2 S;uniform vec2 o;float h1(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}\nfloat ly(vec2 p,float w,float l,float v,float s){p.x+=p.y*.07;float c=floor(p.x/w);float r=h1(vec2(c,s));float y=p.y/l-o.x*v*(.8+.4*r)+r*17.;float i=floor(y),f=fract(y);float k=h1(vec2(c,i+s));float x=abs(fract(p.x/w)-.2-.6*h1(vec2(i,c+s)))*w;return step(k,.34)*smoothstep(.62,0.,x)*smoothstep(0.,.35,f)*smoothstep(.42,.36,f);}\nfloat sn(vec2 p,float c,float v,float sz,float s){p+=vec2(o.x*v*1.5,-o.x*v*.55);p.x+=sin(p.y*.012+o.x*.7+s)*14.;vec2 i=floor(p/c),f=fract(p/c)-.5;float r=h1(i+s);vec2 q=(vec2(h1(i+s+3.),h1(i+s+7.))-.5)*.7;vec2 d=(f-q)*c;d=vec2(d.x*.82+d.y*.35,d.y*1.0-d.x*.25);d.x*=.62;return step(r,.62)*smoothstep(sz,sz*.25,length(d))*(.5+.5*h1(i+s+1.));}\nuniform float M;void main(){vec2 p=t*S;if(M>1.5){float a=sn(p,26.,46.,1.3,1.)*.55+sn(p,46.,86.,2.1,5.)*.7+sn(p,105.,170.,4.6,9.)*.42;gl_FragColor=vec4(vec3(.90,.94,1.)*a*o.y,a*.6*o.y);return;}float a=ly(p,15.,250.,3.3,3.)*.20+ly(p,8.,140.,4.6,9.)*.11;gl_FragColor=vec4(vec3(.80,.88,1.)*a*o.y,0.);}']};
  function gl0(cv) { const g = cv.getContext('webgl', {alpha: false, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false}); if (!g) return null; const pr = {};
    for (const k in GLS) { const p = g.createProgram(); GLS[k].forEach((s, i) => { const o = g.createShader(i ? g.FRAGMENT_SHADER : g.VERTEX_SHADER); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) console.error('rmap ' + k + (i ? ' 片' : ' 顶'), g.getShaderInfoLog(o)); g.attachShader(p, o); }); g.linkProgram(p); const u = {}, a = {}; for (let i = 0, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i < n; i++) { const q = g.getActiveUniform(p, i).name; u[q] = g.getUniformLocation(p, q); } for (let i = 0, n = g.getProgramParameter(p, g.ACTIVE_ATTRIBUTES); i < n; i++) { const q = g.getActiveAttrib(p, i).name; a[q] = g.getAttribLocation(p, q); } pr[k] = {p, u, a}; }
    return {g, pr}; }

  /* ---------- 一屏 ---------- */
  function make(root, T, o = {}) {
    const W = o.W || ph().offsetWidth, H = o.H || ph().offsetHeight, dpr = Math.min(3, window.devicePixelRatio || 1), cv = h('canvas', {width: Math.round(W * dpr), height: Math.round(H * dpr)}), ti = h('h2', {class: 'rm-t', text: T.name}), cr = h('div', {class: 'rm-c', text: '© OpenStreetMap 贡献者'}); root.append(cv, ti, cr);
    root.setAttribute('role', 'group'); root.setAttribute('aria-label', T.name + '，走过 ' + T.stops.map(s => s.name).join('、'));
    if (o.film) ti.remove(); const film = o.film; let fz = null, look1 = null, rise = 0;
    const X = gl0(cv), n = T.stops.length, still = DICE.still(); let D = null, P = null, B = null, dead = false, tex = {}, buf = {}, cars = [], bn = 0, cf = null, last = 0, clock = 0, tilt = {x: 0, y: 0, vx: 0, vy: 0, gx: 0, gy: 0}, dive = {i: -1, u: 0, to: 0}, acc = [1, .5, .3], pc = h('canvas', {width: 480, height: 508}), ready = null; const lk = look(T), Q = film && film.ink ? {...CONF[lk], road: film.ink, mark: film.ink} : CONF[lk]; root.dataset.rm = lk;
    if (!X) { root.classList.add('rm-no'); return {ms: MS, frame() {}, live() {}, end() {}, free() {}, ready: Promise.resolve()}; }
    const g = X.g, pr = X.pr, up = (k, src, w, hh) => { const t = tex[k] || (tex[k] = g.createTexture()); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); if (w) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, hh, 0, g.RGBA, g.UNSIGNED_BYTE, src); else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); return t; }, bind = (i, t) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); };
    { const v = getComputedStyle(ph()).getPropertyValue('--acc').trim(), m = /^#([0-9a-f]{6})$/i.exec(v); if (m) acc = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255); }
    const pal = DECK(T);
    ready = (async () => { D = await prep(T); if (dead || !D.m) return; P = path(D.m, n); if (film) { /* 走完停在哪：上下正好是护照那两页的上下沿 */ const v = film.n.map(e => { const d = [0, e, 0].map((q, i) => q - D.m.eye[i]), k = a => a[0] * d[0] + a[1] * d[1] + a[2] * d[2]; return (1 - k(D.m.up) / k(D.m.fw) / D.m.tv) / 2; }).sort((a, b) => a - b); fz = {z: Math.max(1, H / ((v[1] - v[0]) * .985 * W * P.a)), y: (v[0] + v[1]) / 2, x: 0}; const X_ = P.p.map(e => e[0]), hw = .5 / fz.z; fz.x = clamp((Math.min(...X_) + Math.max(...X_)) / 2 + .012, hw, 1 - hw); } B = await boards(T, lk); if (dead) return; g.activeTexture(g.TEXTURE0);
      up('dark', D.dark); D.lit.forEach((im, i) => up('lit' + i, im)); up('z', D.z); const w = wave(P); up('wave', w.d, w.w, w.h); up('board', B.c); BW = bw(); PL = place(P, n, W, box().k, BW, BW * CP / CW); if (film) FP_ = seats(); up('lab', labels(D.m, P, W, lk, (FP_ || PL).map(e => e.r))); up('pet', pc); up('desk', await DESKP(T, W, H, pal)); if (dead) return;
      buf.q = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, buf.q); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
      const r = []; for (let i = 0; i < P.N; i++) { const a = P.p[Math.max(0, i - 2)], b = P.p[Math.min(P.N - 1, i + 2)], l = Math.hypot(b[0] - a[0], (b[1] - a[1]) * P.a) || 1, s = i / (P.N - 1); for (const e of [-1, 1]) r.push(P.p[i][0], P.p[i][1], e, s, (b[0] - a[0]) / l, (b[1] - a[1]) / l); } buf.r = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, buf.r); g.bufferData(g.ARRAY_BUFFER, new Float32Array(r), g.STATIC_DRAW); buf.rn = P.N * 2;
      buf.s = g.createBuffer(); const R = rng(T.seed || 7), rs = Q.cars ? D.m.roads.filter(q => q[0] < 3 && q[2].length > 10) : []; let tot = rs.reduce((a, q) => a + q[2].length, 0); for (const q of rs) { const k = Math.max(1, Math.round(q[2].length / tot * 210 * (q[0] < 2 ? 1.3 : .8))); for (let i = 0; i < k; i++) cars.push({q: q[2], n: q[2].length / 2, a: R(), v: (.7 + R() * .6) * (q[0] < 2 ? 1 : .6), d: R() < .5 ? 1 : -1, l: (1.6 + (R() * 2 | 0) * 2.8) * (q[0] < 2 ? 1 : .7), b: .6 + R() * .5}); } })();

    /* 镜头：先远远看见一座没亮的城，跟着脚走，走完推远成桌上的一块 */
    const hd = () => FIN.hand(), box = () => { const top = 156, bot = 34, k = Math.min((W - 44) / W, (H - top - bot) / (W * P.a)); return {k, cy: top + (H - top - bot) / 2}; };
    const cam = t => { const s = P.s(t), e = P.eye(s), Z = 2.25, a = seg(t, 60, P.A + 260, E.io), b = seg(t, P.B - 60, MS, E.io), bx = box(), k0 = Math.max(1, H / (W * P.a)) * 1.0; if (film) { bx.k = fz.z; bx.cy = H / 2; } const cy_ = film ? fz.y : .5, cx_ = film ? fz.x : .5; let z = mix(film ? 1.55 : k0, Z, a), x = mix(film ? .3 : .5, e[0], a), y = mix(film ? .43 : .5, e[1], a); /* film：起点对着街区，不对着江面 */ const hw = .5 / z, hh = H / (2 * W * z * P.a); x = clamp(x, hw, 1 - hw); y = clamp(y, hh, 1 - hh); let py = H / 2; if (b > 0) { const lz = Math.exp(mix(Math.log(z), Math.log(bx.k), b)); const f = (1 / lz - 1 / z) / (1 / bx.k - 1 / z); x = mix(x, cx_, f); y = mix(y, cy_, f); py = mix(py, bx.cy, b); z = lz; }
      if (film) { if (rise > 0) { /* 刚从故事里升起来：先贴着最后一站，再升到看得见整座城 */ const q = P.at(P.stops[n - 1]), z1 = 6, lz = Math.exp(mix(Math.log(z), Math.log(z1), rise)), f = (1 / lz - 1 / z) / (1 / z1 - 1 / z), w2 = .5 / z1, h2 = H / (2 * W * z1 * P.a); x = mix(x, clamp(q[0], w2, 1 - w2), f); y = mix(y, clamp(q[1], h2, 1 - h2), f); z = lz; } return {x, y, z, py, b: 0, s, a, ...look1}; }
      if (dive.u > 0) { const q = P.at(P.stops[dive.i]), u = E.io(dive.u), z1 = 2.6, lz = Math.exp(mix(Math.log(z), Math.log(z1), u)), f = (1 / lz - 1 / z) / (1 / z1 - 1 / z), w2 = .5 / z1, h2 = H / (2 * W * z1 * P.a); x = mix(x, clamp(q[0], w2, 1 - w2), f); y = mix(y, clamp(q[1] - .03, h2, 1 - h2), f); z = lz; py = mix(py, H / 2, u); return {x, y, z, py, b: b * (1 - u), s, a}; }
      return {x, y, z, py, b, s, a}; };
    const V = {}; let dv = new Float32Array(400 * 6 * 13), dn = 0;
    const quad = (x, y, w, hh, z0, z1, u0, v0, u1, v1, c, m) => { const p = [[x, y, u0, v0, z0], [x + w, y, u1, v0, z0], [x, y + hh, u0, v1, z1], [x + w, y + hh, u1, v1, z1]]; for (const i of [0, 1, 2, 2, 1, 3]) { const q = p[i]; dv.set([q[0], q[1], q[4], q[2], q[3], c[0], c[1], c[2], c[3], m[0], m[1], m[2], m[3]], dn); dn += 13; } };
    const sx = u => W / 2 + (u - V.x) * W * V.z, sy = v => V.py + (v - V.y) * W * V.z * P.a;
    const use = k => { const p = pr[k]; g.useProgram(p.p); const u = p.u; u.S && g.uniform2f(u.S, W, H); u.V && g.uniform4f(u.V, V.x, V.y, V.z, V.py); u.R && g.uniform3f(u.R, V.rx, V.ry, 0); u.A && g.uniform1f(u.A, P.a); return p; }, full = p => { g.bindBuffer(g.ARRAY_BUFFER, buf.q); g.enableVertexAttribArray(p.a.a); g.vertexAttribPointer(p.a.a, 2, g.FLOAT, false, 0, 0); };
    const bw = c => { let md = 9; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const a = P.at(P.stops[i]), b = P.at(P.stops[j]); md = Math.min(md, Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]) * P.a / .95)); } const w = clamp(md * W * .92, 34, 62); return w; }; let BW = 0, PL = null;

    /* 整条结尾里邮票摆哪：走着看和停下来看各挑一个位置（离站点多少像素）。不压阿蓬，不压别的站和别的邮票，不出屏幕；挑的时候把真的镜头走一遍 */
    let FP_ = null; const petH = z => film ? mix(82, 150, clamp((z - fz.z) / (2.25 - fz.z), 0, 1)) : mix(74, 150, clamp((z - .75) / 1.5, 0, 1)), petX = (x, hh) => film ? mix(x, clamp(x, hh * .46 + 4, W - hh * .46 - 4), clamp((2.1 - V.z) / .5, 0, 1)) : x, tagA = z => film ? clamp((z - 1.6) / .45, 0, 1) : 1;
    function seats() { const pos = (c, q) => [W / 2 + (q[0] - c.x) * W * c.z, c.py + (q[1] - c.y) * W * c.z * P.a], size_ = z => { const nr = clamp((z - .8) / 1.4, 0, 1), w = BW * mix(1, 2.15, nr); return [w, w * CP / CW, w * CN / CW * (tagA(z) > 0 ? 1.1 : 0)]; }, hit_ = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])), rect = (p, d, s) => [p[0] + d[0] - s[0] / 2, p[1] + d[1] - s[1] / 2, p[0] + d[0] + s[0] / 2, p[1] + d[1] + s[1] / 2 + s[2]], petR = (p, z) => { const q = petH(z), x = z < 1.6 ? clamp(p[0], q * .46 + 4, W - q * .46 - 4) : p[0]; return [x - q * .46, p[1] - q * .95, x + q * .46, p[1] + 8]; }, off = r => Math.max(0, 10 - r[0]) + Math.max(0, r[2] - W + 10) + Math.max(0, 96 - r[1]) + Math.max(0, r[3] - H + 34);
      const opts = (s, g) => { const L = [], v = s[1] / 2; for (const x of [-1, 1]) for (const r of [g, g + 16, g + 34]) for (const y of [-1.5, -1.05, -.6, -.1, .4, .9, 1.4]) L.push([x * (s[0] / 2 + r), y * s[1]]); for (const x of [-.7, -.35, 0, .35, .7]) for (const y of [18, 34]) L.push([x * s[0], v + y]); return L; }, st = P.stops.map(e => P.at(e)), near = [], cm = cam(MS), se = size_(cm.z);
      for (let i = 0; i < n; i++) { const S_ = size_(2.25), T_ = []; for (let t = P.T0[i] - 60; t <= P.T0[i] + (i === n - 1 ? 60 : 380); t += 40) { const c = cam(t); T_.push([pos(c, st[i]), petR(pos(c, P.at(P.s(t))), c.z), st.map(q => pos(c, q)), c]); } let b = null; for (const d of opts(S_, 14)) { let c = Math.hypot(...d) * .02; for (const [p, pr_, Q_, cc] of T_) { const r = rect(p, d, S_); c += hit_(r, pr_) * .05 + off(r) * 1.5; Q_.forEach((q, j) => { if (q[0] > r[0] - 14 && q[0] < r[2] + 14 && q[1] > r[1] - 12 && q[1] < r[3] + 12) c += 3; if (j < i) c += hit_(r, rect(q, near[j], S_)) * .02; }); } if (!b || c < b[0]) b = [c, d]; } near.push(b[1]); }
      const Q_ = st.map(q => pos(cm, q)), rt = P.p.filter((_, i) => i % 2 === 0).map(q => pos(cm, q)), pe = petR(Q_[n - 1], cm.z), O = opts(se, 13), end = Q_.map(() => O[0]), cost = (i, d) => { const r = rect(Q_[i], d, se); let c = Math.hypot(...d) * .06 + off(r) * 3 + hit_([r[0] - 4, r[1] - 4, r[2] + 4, r[3] + 4], pe) * .2; for (const a of rt) if (a[0] > r[0] - 4 && a[0] < r[2] + 4 && a[1] > r[1] - 4 && a[1] < r[3] + 4) c += .7; Q_.forEach((q, j) => { if (j === i) return; c += hit_([r[0] - 4, r[1] - 4, r[2] + 4, r[3] + 4], rect(q, end[j], se)) * .08; if (q[0] > r[0] - 10 && q[0] < r[2] + 10 && q[1] > r[1] - 10 && q[1] < r[3] + 10) c += 9; }); return c; };
      for (let it = 0; it < 6; it++) for (let i = n - 1; i >= 0; i--) { let b = null; for (const d of O) { const c = cost(i, d); if (!b || c < b[0]) b = [c, d]; } end[i] = b[1]; }
      return end.map((d, i) => { const r = rect(Q_[i], d, se), U = [r[0], r[2]].map(x => ((x - W / 2) / cm.z + cm.x * W)), Y = [r[1], r[3]].map(y => (y - cm.py) / cm.z + cm.y * W * P.a); return {near: near[i], end: d, r: [U[0], Y[0], U[1], Y[1]]}; }); }

    function draw(t, nw) {
      if (!P || !buf.s || dead || g.isContextLost()) return; clock = nw; const c = cam(t); V.x = c.x; V.y = c.y; V.z = c.z; V.py = c.py; V.b = c.b; V.rx = tilt.x * c.b + .10 * c.b; V.ry = tilt.y * c.b; const s = c.s, end = c.b, wt = nw / 1000, walk = t > P.A * .3;
      if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); } g.viewport(0, 0, cv.width, cv.height); g.disable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.clearColor(.04, .06, .11, 1); g.clear(g.COLOR_BUFFER_BIT);
      const bx = box(), sw = W * V.z / 2, sh = W * V.z * P.a / 2;
      if (end > .001 || sw < W / 2) { const p = use('desk'); bind(0, tex.desk); g.uniform1i(p.u.T, 0); g.uniform4f(p.u.B, W / 2, V.py, sw, sh); g.uniform4f(p.u.o, 1, end, 0, 0); g.uniform3f(p.u.C, ...Q.glow); full(p); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); }
      /* 城 */
      { const p = use('city'), all = seg(t, P.B - 40, MS - 40, E.out2), st0 = seg(t, P.A - 330, P.A), hh = t < P.A ? mix(-.05, s + .10, st0) : s + .10; bind(1, tex.dark); bind(2, tex.z); bind(3, tex.wave); g.uniform1i(p.u.L, 0); g.uniform1i(p.u.D, 1); g.uniform1i(p.u.Z, 2); g.uniform1i(p.u.F, 3); g.uniform4f(p.u.H, mix(hh, 2.7, all), mix(.15, lk === 'cyber' ? .62 : 2.2, all), wt, 1); g.uniform4f(p.u.K, (1 - end) * Q.dim, end, Q.line === 2 ? 1 : 0, P.m100); g.uniform3f(p.u.Q, P.a, lk === 'paper' ? .006 : .032, .8 / (W * V.z)); g.uniform1f(p.u.SS, V.z * W * dpr < 1500 ? 1 / (V.z * W * dpr) : 0); full(p); for (let i = 0; i < 3; i++) { bind(0, tex['lit' + i]); g.uniform4f(p.u.B, i / 3, (i + 1) / 3, 0, 0); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); } }
      /* 名字：只在看全城的时候 */
{ const p = use('lab'); bind(0, tex.lab); g.uniform1i(p.u.T, 0); g.uniform4f(p.u.o, 1, clamp((V.z - 1) / 1.2, 0, 1), lk === 'paper' ? 1 : 0, end > .5 ? -999 : 124); full(p); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); }
      /* 光带 */
      if (walk) { const p = use('road'); g.uniform1f(p.u.w, mix(9, 17, clamp((V.z - .8) / 1.4, 0, 1))); g.uniform4f(p.u.H, s, 1, wt, 0); g.uniform3f(p.u.C, ...(Q.road || acc)); g.uniform1f(p.u.M, Q.line); g.uniform2f(p.u.G, D.m.len, 9); bind(0, tex.z); g.uniform1i(p.u.Z, 0); g.bindBuffer(g.ARRAY_BUFFER, buf.r); g.enableVertexAttribArray(p.a.a); g.enableVertexAttribArray(p.a.b); g.vertexAttribPointer(p.a.a, 4, g.FLOAT, false, 24, 0); g.vertexAttribPointer(p.a.b, 2, g.FLOAT, false, 24, 16); g.drawArrays(g.TRIANGLE_STRIP, 0, buf.rn); }
      dn = 0; const X0 = -40, X1 = W + 40, Y0 = -60, Y1 = H + 60;
      /* 车：湿路上每盏灯都拖着一道 */
      const kc = clamp(V.z, .7, 2.3); for (const q of cars) { let a = (q.a + (still ? 0 : wt * q.v * .55 / q.n)) % 1; if (q.d < 0) a = 1 - a; const f = a * (q.n - 1), i = Math.min(q.n - 2, f | 0), v = f - i, u0 = q.q[i * 2], v0 = q.q[i * 2 + 1], u1 = q.q[i * 2 + 2], v1 = q.q[i * 2 + 3]; let dx = (u1 - u0) * q.d, dy = (v1 - v0) * P.a * q.d; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const m = q.l / 620, u = mix(u0, u1, v) - dy * m, w = mix(v0, v1, v) + dx * m / P.a, x = sx(u), y = sy(w); if (x < X0 || x > X1 || y < Y0 || y > Y1 || u < 0.01 || u > .99 || w < .01 || w > .99) continue; const to = dy > -.15, col = to ? [1, .92, .78, q.b * 1.05] : [1, .10, .06, q.b * .95], ww = 3.1 * kc, hh = (to ? 13 : 10) * kc; quad(x - ww, y - hh * .2, ww * 2, hh, .5, .5, 0, 0, 1, 1, col, [1, 0, u, w]); }
      /* 灯牌和阿蓬：远的先画 */
      const it = [], NZ = clamp((V.z - .8) / 1.4, 0, 1); for (let i = 0; i < n; i++) { const q = P.at(P.stops[i]); it.push({i, q, y: q[1]}); } const me = P.at(s); if (T.pet && !look1) it.push({pet: 1, q: me, y: me[1] + .004}); it.sort((a, b) => a.y - b.y);
      /* 每站一个圆记，躺在路上：没到是空的，到了填满；阿蓬脚下那一圈就是“我在这儿” */
      const rc = Q.mark || acc.map(v => v * .75 + .25), sty = Q.line, rr = mix(6.5, 12, clamp((V.z - .8) / 1.4, 0, 1)); for (let i = 0; i < n; i++) { const q = P.at(P.stops[i]), x = sx(q[0]), y = sy(q[1]), f = still ? 1 : clamp((t - P.T0[i] + (i ? 60 : 140)) / 160, 0, 1), k = rr * (1 + .5 * Math.sin(Math.PI * f)); quad(x - k, y - k * .83, k * 2, k * 1.66, 0, 0, 0, 0, 1, 1, [rc[0], rc[1], rc[2], 1], [6, f, sty, i * 1.7]); }
      if (walk) { const x = sx(me[0]), y = sy(me[1]), u = still ? .35 : wt * .55 % 1; for (const b of [0, 1]) { const k = rr * (b ? 1.9 + u * 1.5 : 1.9); quad(x - k, y - k * .83, k * 2, k * 1.66, 0, 0, 0, 0, 1, 1, [rc[0], rc[1], rc[2], b ? (1 - u) * .7 : .95], [6, 2, sty, 0]); } }
      for (const e of it) { const x = sx(e.q[0]), y = sy(e.q[1]);
        if (e.pet) { if (rise > 0) continue; const hh = petH(V.z), w = hh * 480 / 508, ap = 1, fin = t >= P.B - 30, q2 = P.at(Math.min(1, s + .012)), dx = q2[0] - me[0], dy = (q2[1] - me[1]) * P.a, mv = !fin && Math.hypot(dx, dy) > 1e-4; let cl = 'walkb'; if (Math.abs(dx) > Math.abs(dy) * 1.1) cl = dx > 0 ? 'walkr' : 'walkl'; else if (dy > 0) cl = 'walkf'; if (fin) cl = nw - (V.t1 || 0) < 1e9 && t < MS + 1400 && !V.sat ? 'cheer' : 'idle'; const flip = cl === 'walkl'; FIN.pet(pc, flip ? 'walkr' : cl, still ? 0 : fin ? nw : t * 1.35); if (pc._f !== V.pf) { V.pf = pc._f; g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tex.pet); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, pc); }
          const px2 = petX(x, hh), wx = D.m, dd = dep(e.q[0], e.q[1]); const u0 = flip ? 1 : 0, u1 = flip ? 0 : 1, foot = .955; quad(px2 - w * .42, y - 6, w * .84, hh * .22, 0, 0, 0, 0, 1, 1, [-.0, 0, 0, 0], [0, 0, 0, 0]); quad(px2 - w / 2, y - 2, w, hh * .7 * ap, 0, 0, u0, foot, u1, .02, [.55, .55, .7, .30 * ap * Q.wet], [5, 0, 0, 0]); quad(px2 - w / 2, y - hh * foot * ap, w, hh * ap, 26 * end, 0, u0, 0, u1, 1, [...Q.pet, 1], [4, dd, fin ? 1 : 0, 0]); continue; }
        const i = e.i, t0 = P.T0[i] + (i ? -60 : -140), a = t - t0; if (a <= 0) continue; const on = still ? 1 : E.spring(clamp(a / 620, 0, 1), 6.2, 12), fl = Q.wet < .4 ? 1 : a < 90 ? .2 : a < 130 ? 1.2 : a < 175 ? .35 : a < 240 ? 1.15 : 1, near = clamp((V.z - .8) / 1.4, 0, 1), w = BW * mix(1, 2.15, near), pw = w, ph2 = w * CP / CW, nh = w * CN / CW * near, leg = w * (lk === 'paper' ? .03 : .16), C = B.cols, R2 = B.rows, cu = i % C / C, cv2 = (i / C | 0) / R2, du = 1 / C, dvp = CP / CH / R2, dvn = CN / CH / R2, lift = lk === 'paper' ? 0 : 30 * end, col = B.av[i], o1 = mix(1, 1.42, near), fb = FP_ && FP_[i], kb = fb ? seg(t, P.B - 60, MS, E.io) : 0, X1_ = fb ? x + mix(fb.near[0], fb.end[0], kb) : x + PL[i].x * w * o1, Y1_ = (fb ? y + mix(fb.near[1], fb.end[1], kb) : y + PL[i].y * w) + ph2 / 2 + leg, /* 碰到屏幕边就淡掉，不留半张 */ ea = fb && !look1 ? clamp((Math.min(X1_ - w / 2, W - X1_ - w / 2, Y1_ - leg - ph2, H - Y1_ + leg /* 牌子的腿出去一点不要紧 */ - nh) + 10) / 16, 0, 1) : 1; if (ea <= 0) continue;
        { const x = X1_, y = Y1_, hh = ph2 * on, top = y - leg - hh; quad(x - w * 1.5, y - w * .55, w * 3, w * 1.5, 0, 0, 0, 0, 1, 1, [col[0] * .9 + .1, col[1] * .9 + .1, col[2] * .9 + .1, .52 * fl * (lk === 'paper' ? 0 : lk === 'survival' ? .5 : 1)], [0, 0, 0, 0]);
        quad(x - pw / 2, y + leg * .5, pw, ph2 * 1.15 * on, 0, 0, cu + .012, cv2 + dvp * .97, cu + du - .012, cv2 + .01, [1, 1, 1, .34 * fl * Q.wet], [3, 0, du * .035, dvp * .05]);
        if (lk !== 'paper') for (const q of [-.3, .3]) quad(x + q * w - .8, y - leg - 1, 1.6, leg + 1, lift * .3, 0, cu + du * .5, cv2 + dvp * .006, cu + du * .501, cv2 + dvp * .008, [.5, .5, .6, 1], [2, 0, 0, 0]);
        quad(x - pw / 2, top, pw, hh, lift, lift * .3, cu, cv2, cu + du, cv2 + dvp, [fl, fl, fl, ea], [2, 0, 0, 0]); if (nh > 2) quad(x - pw / 2, y - leg * .2 + ph2 * .04, pw, w * CN / CW, 0, 0, cu, cv2 + dvp, cu + du, cv2 + dvp + dvn, [1, 1, 1, (fb ? tagA(V.z) * ea : near) * clamp(a / 160, 0, 1)], [2, 0, 0, 0]); } }
      { const p = use('spr'); g.bindBuffer(g.ARRAY_BUFFER, buf.s); g.bufferData(g.ARRAY_BUFFER, dv.subarray(0, dn), g.DYNAMIC_DRAW); const st = (k, q, of) => { const a = p.a[k]; if (a == null || a < 0) return; g.enableVertexAttribArray(a); g.vertexAttribPointer(a, q, g.FLOAT, false, 52, of * 4); }; st('a', 3, 0); st('u', 2, 3); st('c', 4, 5); st('m', 4, 9); if (B.v !== V.bv) { V.bv = B.v; if (B.v) up('board', B.c); } bind(0, tex.board); bind(1, tex.pet); bind(2, tex.z); g.uniform1i(p.u.T, 0); g.uniform1i(p.u.P, 1); g.uniform1i(p.u.Z, 2); const m = D.m; g.uniform3f(p.u.fw, ...m.fw); g.uniform3f(p.u.rt, ...m.rt); g.uniform3f(p.u.up, ...m.up); g.uniform1f(p.u.tv, m.tv); g.uniform1f(p.u.ez, m.eye[2]); g.drawArrays(g.TRIANGLES, 0, dn / 13); }
      /* 雨：只落在城里，推远以后就停在那块里头，不下到桌上 */
      const air = (1 - end) * (film ? 1 - seg(t, P.B - 420, MS - 40) /* 停下来以前雪和雨先收住，交给护照的那张图里没有，接过去才不跳 */ : 1); if (Q.air && !still && air > .02) { const p = use('rain'); g.uniform1f(p.u.M, Q.air); g.uniform2f(p.u.o, wt, air); full(p); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); }
      if (root.isConnected) ph().classList.toggle('light-sb', lk === 'paper' && end < .45);
      /* 纸本：字先是墨，纸推远以后字落在桌上，换成纸色 */
      if (lk === 'paper') { const e = seg(end, .35, .8, E.io), q = Math.round(e * 20); if (q !== ti._q) { ti._q = q; ti.style.color = `rgb(${mix(42, 251, e) | 0},${mix(26, 240, e) | 0},${mix(22, 216, e) | 0})`; ti.style.textShadow = e > .5 ? '0 1px 14px rgba(0,0,0,.4)' : ''; } }
    }
    const dep = (u, v) => { const m = D.m, d = [0, 1, 2].map(i => m.fw[i] + m.rt[i] * (2 * u - 1) * m.tv / P.a + m.up[i] * (1 - 2 * v) * m.tv); return m.eye[2] / -d[2]; };
    /* 手：拨着看。松手带着劲晃回来；点灯牌就近看那一站 */
    const live = nw => { const dt = Math.min(.05, (nw - (last || nw)) / 1000); last = nw; if (!tilt.on) { for (const k of ['x', 'y']) { const q = 'v' + k; tilt[q] += (-(tilt[k] - (tilt['g' + k] || 0)) * 70 - tilt[q] * 7.5) * dt; tilt[k] += tilt[q] * dt; } } dive.u = clamp(dive.u + (dive.to - dive.u > 0 ? 1 : -1) * (dive.u === dive.to ? 0 : dt / .52), 0, 1); };
    const hit = (x, y) => { let b = -1, bd = 34; for (let i = 0; i < n; i++) { const q = P.at(P.stops[i]), d = Math.min(Math.hypot(sx(q[0]) - x, sy(q[1]) - y), Math.hypot(sx(q[0]) + PL[i].x * BW - x, sy(q[1]) + PL[i].y * BW - y)); if (d < bd) { bd = d; b = i; } } return b; };
    /* 给护照的那一张：停下来那一刻的整张图，左右都画全，不带宠物。v 是它在底图里从哪到哪 */
    const plate = () => { rise = 0; const z = fz.z, w = Math.round(W * z * dpr), c = h('canvas', {width: w, height: cv.height}), x = c.getContext('2d'), hw = .5 / z; for (const q of [hw, 1 - hw]) { look1 = {x: q}; draw(MS, MS); x.drawImage(cv, Math.round((q - hw) * W * z * dpr), 0); } look1 = null; const hh = H / (2 * W * z * P.a); return {c, v: [fz.y - hh, fz.y + hh], z, x: fz.x, y: fz.y, a: P.a, m: D.m}; };
    /* 停下来时宠物在屏幕上哪儿（脚底的中点）、多高 */ const petAt = () => { rise = 0; draw(MS, MS); const q = P.at(1); const hh = petH(V.z); return {x: petX(sx(q[0]), hh), y: sy(q[1]), h: hh}; };
    const free = () => { if (dead) return; dead = true; root.isConnected && ph().classList.remove('light-sb'); for (const k in tex) g.deleteTexture(tex[k]); ['q', 'r', 's'].forEach(k => buf[k] && g.deleteBuffer(buf[k])); const e = g.getExtension('WEBGL_lose_context'); e && e.loseContext(); cv.width = cv.height = 1; };
    return {ms: MS, ready, plate, petAt, sx, sy, set rise(v) { rise = v; }, cv, tilt, dive, hit, free, live, W, H, frame: (t, nw) => draw(t, nw == null ? t : nw), end: () => draw(MS, MS), get P() { return P; }, get late() { return B ? B.v : 0; } /* 有照片迟到过几次 */, V, at: i => { const q = P.at(P.stops[i]); return {x: sx(q[0]) + PL[i].x * BW, y: sy(q[1]) + PL[i].y * BW, w: BW, h: BW * CP / CW}; }, box: () => { const b = box(); return {x: W / 2 - W * b.k / 2, y: b.cy - W * b.k * P.a / 2, w: W * b.k, h: W * b.k * P.a}; }};
  }
  /* 桌面：有公用的就用公用的 */
  function DECK() { return null; }
  function DESKP(T, W, H) { if (typeof DESK === 'object' && DESK.paint) { const r = DESK.paint(T, W, H, 2); if (r) return r; } const c = h('canvas', {width: W, height: H}), x = c.getContext('2d'), a = x.createRadialGradient(W * .2, H * .12, 0, W * .4, H * .5, H * .9); a.addColorStop(0, '#1d3a5f'); a.addColorStop(.5, '#10233f'); a.addColorStop(1, '#081223'); x.fillStyle = a; x.fillRect(0, 0, W, H); return c; }

  let cur = null;
  function show(T, o = {}) {
    if (cur) cur.kill(); clearLayers(); setLook(S.fam, S.pal); const sc = screen('rm-scr'), el = h('div', {class: 'rm-l'}); sc.append(el); const m = make(el, T); let t = 0, l = 0, raf = 0, dead = false, back = null, t0 = performance.now();
    const me = cur = {m, el, get t() { return t; }, set t(v) { t = v; }, kill() { if (dead) return; dead = true; cancelAnimationFrame(raf); removeEventListener('keydown', key); m.free(); if (cur === me) cur = null; }, hold: false}; sc._cleanup = me.kill;
    const f = n => { if (dead) return; raf = requestAnimationFrame(f); const dt = Math.min(50, n - (l || n)); l = n; if (me.hold || !m.P) return; if (back) { const u = clamp((n - back.at) / 600, 0, 1); t = back.t * (1 - E.io(u)); m.dive.u *= .8; m.frame(t, n); if (u >= 1) { me.kill(); o.back && o.back(); } return; } if (DICE.still()) t = MS; else t = Math.min(MS + 1500, t + dt); m.live(n); m.frame(Math.min(t, MS), n); if (t > MS + 1400) m.V.sat = 1; }; raf = requestAnimationFrame(f);
    const leave = () => { if (back) return; if (m.dive.to) { m.dive.to = 0; return; } if (!o.back) return; back = {at: performance.now(), t: Math.min(t, MS)}; }, key = e => { if (e.key === 'Escape') leave(); }; addEventListener('keydown', key); me.leave = leave;
    let d = null; const pt = e => { const b = el.getBoundingClientRect(), k = el.offsetWidth / b.width; return [(e.clientX - b.left) * k, (e.clientY - b.top) * k]; };
    el.addEventListener('pointerdown', e => { const [x, y] = pt(e); d = {x, y, x0: x, y0: y, n: performance.now(), mv: 0, edge: x < 22}; m.tilt.on = 1; try { el.setPointerCapture(e.pointerId); } catch (_) {} });
    el.addEventListener('pointermove', e => { if (!d) return; const [x, y] = pt(e), n = performance.now(), dt = Math.max(8, n - d.n) / 1000, k = 1 / 520, tx = clamp(-(y - d.y0) * k, -.42, .42), ty = clamp((x - d.x0) * k, -.42, .42); m.tilt.vx = (tx - m.tilt.x) / dt * .5; m.tilt.vy = (ty - m.tilt.y) / dt * .5; m.tilt.x = tx; m.tilt.y = ty; d.mv = Math.max(d.mv, Math.hypot(x - d.x0, y - d.y0)); d.n = n; d.x = x; });
    const upp = e => { if (!d) return; const q = d; d = null; m.tilt.on = 0; if (q.edge && q.x - q.x0 > 60) return leave(); if (q.mv < 8) { if (t < MS) { t = MS - .4; return; } if (m.dive.to) { m.dive.to = 0; return; } const i = m.hit(q.x0, q.y0); if (i >= 0) { m.dive.i = i; m.dive.u = Math.max(.001, m.dive.u); m.dive.to = 1; vibrate(8); } } }; el.addEventListener('pointerup', upp); el.addEventListener('pointercancel', () => { d = null; m.tilt.on = 0; });
    return me;
  }
  /* 最后那一幕 */
  function rest(T) { const el = h('div'), m = make(el, T), c = h('canvas', {width: m.cv.width, height: m.cv.height}); c.done = m.ready.then(() => { m.end(); c.getContext('2d').drawImage(m.cv, 0, 0); rest.box = m.box(); const at = T.stops.map((_, i) => m.at(i)); rest.at = i => at[i]; m.free(); return c; }); return c; }
  return {prep, show, rest, make, MS, LEAD: 620, get cur() { return cur; }};
})();
/* 走完的第一段：故事那一页贴在最后一站上，镜头升起来，看见整座城；路线从第一站亮到最后一站；停下来时上下正好是护照那两页的边，下一段从这一帧接着退。【pass】 */
FIN.scene('map', {async build(r, T, c) {
  const {seg, E} = FIN, el = h('div', {class: 'rm-l'}); r.append(el); await BOOK2.prep(T, 1); const span = await BOOK2.span(T), m = make_(el), UP = 980, src = typeof SCR !== 'undefined' && SCR; function make_(e) { return RMAP.make(e, T, {film: {n: span.n, ink: span.ink}}); } await m.ready; c.map = m;
  /* 故事最后一屏原样搬过来，盖在地图上 */ let pg = null; if (src && src.isConnected && !c.rm) { pg = h('div', {class: 'rm-s'}); const q = src.cloneNode(true), a = [src, ...src.querySelectorAll('*')], b = [q, ...q.querySelectorAll('*')], ca = src.querySelectorAll('canvas'), cb = q.querySelectorAll('canvas'); q.querySelectorAll('video,audio').forEach(e => e.removeAttribute('autoplay')); ca.forEach((e, i) => { try { cb[i].getContext('2d').drawImage(e, 0, 0); } catch (_) {} }); pg.append(q); el.append(pg); a.forEach((e, i) => { if (e.scrollTop) b[i].scrollTop = e.scrollTop; }); }
  const s = {free: m.free, light: false, frame(t, D) { if (!m.P) return; s.light = T.look === 'paper' && (c.rm || t > UP * .42); if (c.rm) { r.style.opacity = seg(t, 0, D * .5); m.frame(RMAP.MS, RMAP.MS); return; } const u = E.io(seg(t, 0, UP)); m.rise = 1 - u; m.frame(clamp(t - RMAP.LEAD, 0, RMAP.MS), t);
    if (pg) { pg.style.visibility = u >= 1 ? 'hidden' : ''; if (u < 1) { const q = m.P.at(m.P.stops[T.stops.length - 1]), k = m.V.z / 6, z = k * (1 - seg(u, .55, .96)); pg.style.transform = `translate3d(${(m.sx(q[0]) - c.W / 2 + pg._x * k).toFixed(2)}px,${(m.sy(q[1]) - c.H / 2 + pg._y * k).toFixed(2)}px,0) scale(${Math.max(.001, z).toFixed(4)})`; pg.style.borderRadius = (34 * seg(u, 0, .2)).toFixed(1) + 'px'; } } }, get _() { return pg; }, start: pg && (() => { m.rise = 1; m.frame(0, 0); const q = m.P.at(m.P.stops[T.stops.length - 1]); pg._x = c.W / 2 - m.sx(q[0]); pg._y = c.H / 2 - m.sy(q[1]); })()}; return s;
}});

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
 if(step==='side')S.run.mid={n:20,total:20,ok:true};if(last)Object.assign(S.run,{mid:{n:20,total:20,ok:true},side:1});
 if(step==='fin'||step==='out'){FIN.off=step==='fin';S.run.end={n:17,total:21,ok:true};S.ending=RUN.tail(g.chapters.find(x=>x.end),true);S.inEnding=true;finale();FIN.off=0;paint();return}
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
