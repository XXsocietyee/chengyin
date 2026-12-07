/* ===== Music.
   1. Theme music: each theme's own track (assets/audio/bgm-<id>.mp3) loops under the story while 音乐 is on; it ducks
      under narration and pauses while a music game is playing.
   2. musicPlayer(): the one player component — play / pause, a waveform that fills as it plays, tap the waveform to
      seek, elapsed / total time. Used by 听歌识曲 (listen, then choose what you heard), 治愈音乐角, and any audio block.
      If a file is missing it plays a short synthesised phrase instead, so the component always works offline. ===== */
const BGM = {a: null, id: null, vol: .45, duck: 1, hold: 0, t: 0};
function bgmApply() { if (BGM.a) { try { BGM.a.volume = clamp(BGM.vol * BGM.duck * (SND.muted ? 0 : 1), 0, 1); } catch (e) {} } }
function bgmStart() { if (!S || !SND.music) return; const id = S.g.id; if (BGM.a && BGM.id === id) { if (BGM.a.paused && !BGM.hold) BGM.a.play().catch(() => {}); return; }
  bgmStop(true); const a = new Audio('assets/audio/bgm-' + id + '.mp3'); a.loop = true; a.preload = 'auto'; BGM.a = a; BGM.id = id; BGM.duck = 0; bgmApply();
  a.addEventListener('error', () => { if (BGM.a === a) { BGM.a = null; BGM.id = null; } });
  a.play().then(() => { clearInterval(BGM.t); BGM.t = setInterval(() => { BGM.duck = Math.min(1, BGM.duck + .05); bgmApply(); if (BGM.duck >= 1) clearInterval(BGM.t); }, 90); }).catch(() => {}); }
function bgmStop(now) { const a = BGM.a; if (!a) return; BGM.a = null; BGM.id = null; clearInterval(BGM.t); if (now) { a.pause(); return; } let v = a.volume; const t = setInterval(() => { v -= .05; if (v <= 0) { clearInterval(t); a.pause(); } else { try { a.volume = v; } catch (e) { clearInterval(t); a.pause(); } } }, 60); }
function bgmDuck(on) { BGM.duck = on ? .35 : 1; bgmApply(); }
function bgmHold(on) { BGM.hold += on ? 1 : -1; BGM.hold = Math.max(0, BGM.hold); if (!BGM.a) return; if (BGM.hold) BGM.a.pause(); else if (SND.music) BGM.a.play().catch(() => {}); }

const fmtT = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
function musicPlayer(o) {
  o = o || {}; const N = 46, r = rng([...(o.title || o.src || 'm')].reduce((a, c) => a + c.charCodeAt(0), 7));
  const bars = Array.from({length: N}, (_, i) => { const b = h('i'); b.style.setProperty('--h', (22 + Math.abs(Math.sin(i * .5 + r() * 2)) * 50 + r() * 28).toFixed(0) + '%'); return b; });
  const wave = h('button', {class: 'mpl__wave', 'aria-label': '播放进度，点一下跳到那里'}, bars), cur = h('span', {text: '0:00'}), tot = h('span', {text: fmtT(o.dur || 24)});
  const btn = h('button', {class: 'mpl__play', 'aria-label': '播放'});
  const el = h('div', {class: 'mplayer'}, btn, h('div', {class: 'mpl__b'}, h('div', {class: 'mpl__t'}, h('b', {text: o.title || '听这一段'}), o.sub ? h('span', {text: o.sub}) : null), wave, h('div', {class: 'mpl__time'}, cur, tot)));
  let a = null, dur = o.dur || 24, pos = 0, playing = false, last = 0, synth = null, held = false, heard = false;
  if (o.src) { a = new Audio(o.src); a.preload = 'metadata'; a.addEventListener('loadedmetadata', () => { if (isFinite(a.duration) && a.duration > 0) { dur = a.duration; tot.textContent = fmtT(dur); } }); a.addEventListener('ended', () => stop(true)); a.addEventListener('error', () => { a = null; }); }
  /* fallback: a gentle pentatonic phrase, different for every title */
  const synthPlay = from => { const ac = sndCtx(); if (!ac) return; const g = ac.createGain(); g.gain.value = .9; g.connect(SND.master); const scale = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33], q = rng(N + (o.title || '').length * 31), t0 = ac.currentTime; let t = 0; const nodes = [];
    while (t < dur) { const hz = scale[Math.floor(q() * scale.length)] * (q() < .2 ? .5 : 1), len = [.3, .3, .6, .45][Math.floor(q() * 4)]; if (t >= from) { const osc = ac.createOscillator(), e = ac.createGain(); osc.type = 'triangle'; osc.frequency.value = hz; const s = t0 + (t - from); e.gain.setValueAtTime(0, s); e.gain.linearRampToValueAtTime(.16, s + .03); e.gain.exponentialRampToValueAtTime(.0005, s + len * 1.6); osc.connect(e); e.connect(g); osc.start(s); osc.stop(s + len * 1.7); nodes.push(osc); } t += len; }
    synth = {stop() { nodes.forEach(n => { try { n.stop(); } catch (e) {} }); try { g.disconnect(); } catch (e) {} }}; };
  const paint = () => { const k = clamp(pos / dur, 0, 1), at = Math.floor(k * N); bars.forEach((b, i) => { b.classList.toggle('on', i < at); b.classList.toggle('at', playing && i === at); }); cur.textContent = fmtT(pos); };
  const loop = now => { if (!playing || !el.isConnected) { if (playing) stop(); return; } if (a) pos = a.currentTime; else { pos += (now - last) / 1000; last = now; if (pos >= dur) return stop(true); } paint(); requestAnimationFrame(loop); };
  const play = () => { if (playing) return; playing = true; heard = true; btn.classList.add('on'); btn.setAttribute('aria-label', '暂停'); if (!held) { held = true; bgmHold(true); } if (SND.ambGain) try { SND.ambGain.gain.linearRampToValueAtTime(.12, AC.currentTime + .3); } catch (e) {}
    if (a) { a.currentTime = pos; a.play().catch(() => { a = null; synthPlay(pos); }); } else synthPlay(pos); last = performance.now(); requestAnimationFrame(loop); o.onPlay && o.onPlay(); };
  const stop = ended => { playing = false; btn.classList.remove('on'); btn.setAttribute('aria-label', '播放'); if (a) a.pause(); if (synth) { synth.stop(); synth = null; } if (held) { held = false; bgmHold(false); } if (SND.ambGain) try { SND.ambGain.gain.linearRampToValueAtTime(.3, AC.currentTime + .6); } catch (e) {}
    if (ended) { pos = 0; o.onEnd && o.onEnd(); } paint(); };
  btn.onclick = e => { e.stopPropagation(); sndCtx(); playing ? stop() : play(); };
  wave.onclick = e => { e.stopPropagation(); const rc = wave.getBoundingClientRect(); pos = clamp((e.clientX - rc.left) / rc.width, 0, .98) * dur; if (playing) { if (a) a.currentTime = pos; else { synth && synth.stop(); synthPlay(pos); last = performance.now(); } } paint(); };
  el.stop = () => stop(); el.heard = () => heard; paint(); return el;
}
/* theme music follows the 音乐 switch and the chapter */
const _sndSetMusic = sndSet; sndSet = function (key, v) { _sndSetMusic(key, v); if (key === 'music') { if (v && S && SCR && SCR.querySelector('.rd')) bgmStart(); else bgmStop(); } };
const _narrateDuck = narrate; narrate = function (text, onEnd) { bgmDuck(true); const r = _narrateDuck(text, () => { bgmDuck(false); onEnd && onEnd(); }); const s0 = r.stop; r.stop = () => { bgmDuck(false); s0(); }; return r; };
const _openChapterBgm = openChapter;
openChapter = function () { _openChapterBgm.apply(this, arguments); const scr = SCR; if (!scr || !scr.querySelector('.rd')) return; if (SND.music) setTimeout(() => { if (SCR === scr) bgmStart(); }, 1200);
  const c0 = scr._cleanup; scr._cleanup = () => { c0 && c0(); if (!SCR || !SCR.querySelector('.rd')) bgmStop(); }; };

/* games that use the player */
KIT.music = function (box, d, api) { const p = musicPlayer({src: d.audio, title: '听这一段', sub: '可以反复听，听完再选'}); box.append(p); KIT.qaPick(box, {...d, lead: null}, {ok: (...a) => { p.stop(); api.ok(...a); }, bad: (...a) => api.bad(...a), done: (...a) => { p.stop(); api.done(...a); }}); };
KIT_LABEL.musiccorner = '治愈音乐角'; KIT_GROUPS[2][1].push('musiccorner');
DEMO.musiccorner = () => ({title: '在长椅上坐一会儿，听完这一段再走', audio: 'assets/audio/quiz-fanhua.mp3', name: '弄堂午后'});
KIT.musiccorner = function (box, d, api) { const go = sbtn('继续', () => { p.stop(); api.done('听过《' + (d.name || '这一段') + '》'); }, 'pri w', true); const p = musicPlayer({src: d.audio, title: d.name || '这一段', sub: '治愈音乐角', onPlay: () => { go.disabled = false; }}); box.append(p, h('div', {class: 'sub c', text: '按下播放就可以继续；音乐会一直陪你走到下一站。'}), btnRow(go)); };
