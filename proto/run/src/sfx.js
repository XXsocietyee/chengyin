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
