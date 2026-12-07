/* ===== Walk mode: headphones on, phone in the pocket (both builds).
   Between stops the chapter is read aloud, an ambience for the look plays underneath, and a soft ping panned left or
   right points toward the next stop. Arrival is a sound and a haptic; only then does the stop's task appear. After
   the stop the walk resumes. Everything is synthesised on the device (Web Speech + Web Audio), so it works offline.
   The screen is dark and still on purpose: it is a companion to the sound, and it saves battery. ===== */
const SND = {muted: false, master: null, amb: null, ambGain: null, voice: false, music: true};
try { const sv = JSON.parse(localStorage.getItem('cy_snd') || '{}'); if (typeof sv.voice === 'boolean') SND.voice = sv.voice; if (typeof sv.music === 'boolean') SND.music = sv.music; } catch (e) {}
/* 旁白 / 音乐: two switches, top right of every chapter and of walk mode; the choice is remembered */
const AUD_IC = {voice: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4z"/><path class="w" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" fill="none" stroke-width="1.8" stroke-linecap="round"/><path class="x" d="M4 4l16 16" fill="none" stroke-width="2" stroke-linecap="round"/></svg>',
  music: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17.5V6.2l10-2v10.6" fill="none" stroke-width="1.8" stroke-linejoin="round"/><circle cx="6.6" cy="17.6" r="2.6"/><circle cx="16.6" cy="15" r="2.6"/><path class="x" d="M4 4l16 16" fill="none" stroke-width="2" stroke-linecap="round"/></svg>'};
function audioSwitch() { const mk = (key, label) => { const b = h('button', {class: 'audsw__b' + (SND[key] ? ' on' : ''), 'data-k': key, 'aria-pressed': String(!!SND[key]), 'aria-label': label, onclick: e => { e.stopPropagation(); sndSet(key, !SND[key]); toast(label + (SND[key] ? '：开' : '：关'), 1100); }}); b.innerHTML = AUD_IC[key]; return b; };
  return h('div', {class: 'audsw', role: 'group', 'aria-label': '声音'}, mk('voice', '旁白'), mk('music', '音乐')); }
function sndSet(key, v) { SND[key] = v; try { localStorage.setItem('cy_snd', JSON.stringify({voice: SND.voice, music: SND.music})); } catch (e) {}
  document.querySelectorAll('.audsw__b[data-k="' + key + '"]').forEach(b => { b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v)); });
  if (key === 'music') { if (v && S && SCR && SCR.querySelector('.rd')) { sndCtx(); ambience(ambienceFor()); } else ambienceStop(); }
  if (key === 'voice') { if (!v) { try { speechSynthesis.cancel(); } catch (e) {} stopReading(); } else if (!document.querySelector('.walk:not(.out)')) readAloud(); } }
/* reading view with 旁白 on: the story is read from the paragraph you are looking at, and the page follows it */
let READ = null;
function stopReading() { if (READ) { READ.stop(); READ = null; } document.querySelectorAll('.ln.reading').forEach(l => l.classList.remove('reading')); }
function readAloud() { stopReading(); if (!SND.voice || !SCR) return; const scr = SCR, rd = scr.querySelector('.rd'); if (!rd) return; sndCtx();
  const pick = () => { const pr = rd.getBoundingClientRect(); return [...rd.querySelectorAll('.rd__in .ln')].find(l => { if (l._read || l.closest('[hidden]')) return false; const r = l.getBoundingClientRect(); return r.height && r.bottom > pr.top + pr.height * .22; }); };
  const step = () => { if (!SND.voice || SCR !== scr || document.querySelector('.walk:not(.out)')) return; const l = pick(); if (!l) return; const card = [...rd.querySelectorAll('.nx')].find(c => c._st && !c._st.done && !c.closest('[hidden]'));
    if (card && !(l.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING)) return;   /* wait at an unfinished stop */
    l._read = true; l.classList.add('reading'); const fit = rd.getBoundingClientRect().height / rd.clientHeight; rd.scrollTo({top: rd.scrollTop + (l.getBoundingClientRect().top - rd.getBoundingClientRect().top) / fit - rd.clientHeight * .38, behavior: 'smooth'});
    READ = narrate(l.getAttribute('aria-label') || l.textContent, () => { l.classList.remove('reading'); setTimeout(step, 350); }); };
  setTimeout(step, 400); }
function sndCtx() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); if (!SND.master) { SND.master = AC.createGain(); SND.master.gain.value = SND.muted ? 0 : 1; SND.master.connect(AC.destination); } return AC; } catch (e) { return null; } }
function sndNoise(kind) { const ac = AC, n = ac.sampleRate * 3, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let last = 0;
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (kind === 'brown') { last = (last + .02 * w) / 1.02; d[i] = last * 3.2; } else d[i] = w; }
  const s = ac.createBufferSource(); s.buffer = b; s.loop = true; return s; }
/* one ambience per look / weather, built from filtered noise and a few sine partials */
function ambience(kind) {
  const ac = sndCtx(); if (!ac) return; ambienceStop();
  const out = ac.createGain(); out.gain.value = 0; out.connect(SND.master); const nodes = [];
  const layer = (src, type, freq, q, gain, lfoHz, lfoAmt) => { const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || .7; const g = ac.createGain(); g.gain.value = gain; src.connect(f); f.connect(g); g.connect(out); src.start(); nodes.push(src);
    if (lfoHz) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = lfoHz; lg.gain.value = lfoAmt; l.connect(lg); lg.connect(f.frequency); l.start(); nodes.push(l); } };
  const tone = (hz, gain, trem) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = hz; g.gain.value = gain; o.connect(g); g.connect(out); o.start(); nodes.push(o);
    if (trem) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = trem; lg.gain.value = gain * .6; l.connect(lg); lg.connect(g.gain); l.start(); nodes.push(l); } };
  if (kind === 'rain') { layer(sndNoise('white'), 'highpass', 1400, .5, .09); layer(sndNoise('brown'), 'lowpass', 220, .7, .5); }
  else if (kind === 'wind') { layer(sndNoise('brown'), 'bandpass', 420, .9, .7, .13, 220); layer(sndNoise('white'), 'bandpass', 2600, 2, .012, .09, 900); }
  else if (kind === 'sand') { layer(sndNoise('brown'), 'bandpass', 600, .6, .9, .2, 320); layer(sndNoise('white'), 'highpass', 3000, .5, .03); }
  else if (kind === 'city') { layer(sndNoise('brown'), 'lowpass', 300, .7, .8, .05, 80); layer(sndNoise('white'), 'bandpass', 900, .4, .012); }
  else if (kind === 'room') { layer(sndNoise('brown'), 'lowpass', 500, .7, .28); layer(sndNoise('white'), 'highpass', 5000, .5, .006, .3, 1200); }
  else { tone(110, .05, .07); tone(164.81, .035, .11); tone(220, .025, .05); layer(sndNoise('white'), 'bandpass', 5200, 3, .004, .04, 1500); }
  out.gain.linearRampToValueAtTime(.55, ac.currentTime + 2.5); SND.amb = nodes; SND.ambGain = out;
}
function ambienceStop() { if (!SND.amb) return; const g = SND.ambGain, ns = SND.amb; SND.amb = null; try { g.gain.cancelScheduledValues(AC.currentTime); g.gain.linearRampToValueAtTime(0, AC.currentTime + .8); } catch (e) {} setTimeout(() => ns.forEach(n => { try { n.stop(); } catch (e) {} }), 900); }
function ambienceFor() { if (S.fam === 'survival') return {storm: 'rain', snow: 'wind', clear: 'wind', sand: 'sand', fog: 'room'}[WEATHER_OF[S.pal] || 'storm'] || 'rain'; return {paper: 'room', cyber: 'city', stardust: 'pad'}[S.fam] || 'pad'; }
/* direction by ear: a soft two-partial ping, panned toward the stop, brighter when you are close */
function dirPing(pan, near) { const ac = sndCtx(); if (!ac) return; const t = ac.currentTime, p = ac.createStereoPanner ? ac.createStereoPanner() : null; if (p) { p.pan.value = clamp(pan, -1, 1); p.connect(SND.master); }
  [[near ? 1046.5 : 783.99, .07], [near ? 1568 : 1174.66, .03]].forEach(([hz, v]) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + .9); o.connect(g); g.connect(p || SND.master); o.start(t); o.stop(t + 1); }); }
function sndMute(m) { SND.muted = m; if (SND.master) SND.master.gain.value = m ? 0 : 1; if (m && window.speechSynthesis) speechSynthesis.cancel(); }

/* narration: on-device speech; if the device has no voice, the caption simply advances at reading pace */
/* narration: a Claude voice when the page is opened on claude.ai (tts capability), else the device voice; if neither
   speaks, the caption simply advances at reading pace */
let NTTS = null; try { if (window.claude && claude.use) claude.use('tts').then(t => { NTTS = t; }).catch(() => {}); } catch (e) {}
function narrate(text, onEnd) {
  let done = false; const fin = () => { if (done) return; done = true; clearTimeout(tm); onEnd && onEnd(); };
  const est = Math.max(1800, text.length * 230); let tm = setTimeout(fin, est + 2500);
  const device = () => { try { if (!window.speechSynthesis) throw 0; const u = new SpeechSynthesisUtterance(text); u.lang = 'zh-CN'; u.rate = 1; u.onend = fin; u.onerror = () => { clearTimeout(tm); tm = setTimeout(fin, est); }; speechSynthesis.speak(u); } catch (e) { clearTimeout(tm); tm = setTimeout(fin, est); } };
  if (SND.muted || !SND.voice) { clearTimeout(tm); tm = setTimeout(fin, est); }
  else { if (SND.ambGain) try { SND.ambGain.gain.linearRampToValueAtTime(.3, AC.currentTime + .4); } catch (e) {}
    if (NTTS) { clearTimeout(tm); tm = setTimeout(fin, est * 2 + 4000); NTTS.speak(text.slice(0, 2000), {voice: 'rounded', rate: 1}).then(fin, err => { if (done) return; if (err && (err.code === 'not_granted' || err.code === 'busy' || err.code === 'rate_limited')) { NTTS = err.code === 'not_granted' ? null : NTTS; device(); } else fin(); }); }
    else device(); }
  return {stop() { done = true; clearTimeout(tm); try { NTTS && NTTS.stop(); } catch (e) {} try { speechSynthesis.cancel(); } catch (e) {} }, est};
}

function openWalk() {
  if (!S || !SCR || !SCR.querySelector('.rd')) return; document.querySelectorAll('.walk').forEach(x => x.remove());
  const rd = SCR.querySelector('.rd'), inn = rd.querySelector('.rd__in'); S._walkOn = true; sndCtx(); stopReading(); if (!SND.voice) sndSet('voice', true); stopReading(); if (SND.music && !SND.amb) ambience(ambienceFor());
  const card = [...inn.querySelectorAll('.nx')].find(c => c._st && !c._st.done && !c.closest('[hidden]')), st = card && card._st;
  const grp = card ? card.closest('.grp') : [...inn.querySelectorAll('.grp')].filter(g => !g.hidden).pop();
  const lines = [...(grp ? grp.querySelectorAll('.ln') : [])].filter(l => !card || (l.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING)).map(l => l.getAttribute('aria-label') || l.textContent).filter(t => t && t.trim());
  const legM = st ? st.m : 0; let i = 0, cur = null, playing = true, t0 = performance.now(), arrived = false, bear = 0;
  const arrow = h('div', {class: 'walk__arrow', 'aria-hidden': 'true'}); arrow.innerHTML = '<svg viewBox="0 0 100 100"><path d="M50 8 L84 84 L50 66 L16 84 Z"/></svg>';
  const dist = h('b', {class: 'walk__m', text: st ? String(legM) : '—'}), unit = h('span', {text: st ? '米' : ''});
  const next = h('div', {class: 'walk__next', text: st ? '下一站 · ' + st.n.name : '这一章的路走完了'}), turn = h('div', {class: 'walk__turn'});
  const cap = h('div', {class: 'walk__cap', 'aria-live': 'polite'});
  const playB = h('button', {class: 'walk__play', 'aria-label': '暂停', onclick: () => { playing = !playing; playB.classList.toggle('paused', !playing); playB.setAttribute('aria-label', playing ? '暂停' : '继续'); if (!playing) { cur && cur.stop(); } else say(); }});
  const again = h('button', {class: 'walk__s', text: '重听', onclick: () => { cur && cur.stop(); i = Math.max(0, i - 1); playing = true; playB.classList.remove('paused'); say(); }});
  const skip = h('button', {class: 'walk__s', text: '下一段', onclick: () => { cur && cur.stop(); playing = true; playB.classList.remove('paused'); nextLine(); }});
  const mute = audioSwitch();
  const arr = h('div', {class: 'walk__arr', hidden: true});
  const close = quiet => { cur && cur.stop(); clearInterval(tick); el.classList.add('out'); setTimeout(() => el.remove(), 450); if (!quiet) S._walkOn = false; };
  const el = h('section', {class: 'walk', 'aria-label': '边走边听'},
    h('div', {class: 'walk__top'}, h('button', {class: 'walk__back', text: '看全文', onclick: () => close()}), h('div', {class: 'walk__ttl', text: '第' + chapterNo(S.ci) + '章 · 边走边听'}), mute),
    h('div', {class: 'walk__mid'}, arrow, h('div', {class: 'walk__d'}, dist, unit), next, turn), cap,
    h('div', {class: 'walk__ctl'}, again, playB, skip), arr);
  ph().insertBefore(el, $('.sb', ph())); requestAnimationFrame(() => el.classList.add('on'));
  const L = cityLayout(S.g);
  const prog = () => lines.length ? clamp((i + clamp((performance.now() - t0) / ((cur && cur.est) || 4000), 0, 1)) / lines.length, 0, 1) : 1;
  const tick = setInterval(() => { if (!el.isConnected) return clearInterval(tick); if (arrived || !st) return;
    const p = playing ? prog() : (i / Math.max(1, lines.length)), m = Math.round(legM * (1 - p)); dist.textContent = String(m);
    try { const g = guidance(L, p); turn.textContent = g.turn === '到达' ? (m > 30 ? '沿这条路一直走' : '前方就是') : (g.toTurn > 0 ? g.toTurn + ' 米后' : '') + g.turn + (g.street && g.street !== '前方' ? ' · ' + g.street : ''); } catch (e) {}
    bear = Math.sin(performance.now() / 2600) * 28 * (1 - p * .6); arrow.style.setProperty('--a', bear.toFixed(1) + 'deg');
    if (P.app && typeof DI !== 'undefined') DI.set('↑ ' + st.n.name.slice(0, 6), m + ' 米'); }, 250);
  let pingT = 0; const pinger = () => { if (!el.isConnected) return; if (!arrived && st && playing) dirPing(Math.sin(bear * Math.PI / 180) * 1.4, prog() > .75); pingT = setTimeout(pinger, 2200 + (1 - prog()) * 2600); }; pingT = setTimeout(pinger, 1800);
  const say = () => { if (!el.isConnected || !playing) return; if (i >= lines.length) return arrive(); cap.textContent = lines[i]; cap.classList.remove('in'); void cap.offsetWidth; cap.classList.add('in'); t0 = performance.now(); cur = narrate(lines[i], () => { if (playing && el.isConnected) nextLine(); }); };
  const nextLine = () => { i++; say(); };
  const arrive = () => { if (arrived) return; arrived = true; clearTimeout(pingT); dist.textContent = st ? '0' : '—'; el.classList.add('arrived'); chime(true, 0); vibrate([30, 60, 30]);
    arr.hidden = false; arr.innerHTML = ''; if (st) { next.textContent = st.n.name; turn.textContent = '你到了'; }
    if (st) { cap.textContent = '到了。抬头看看：' + st.n.name; narrate('到了。' + st.n.name + '。'); arr.append(h('div', {class: 'walk__arr-k', text: '到了 · 第 ' + (st.i + 1) + ' 站'}), h('div', {class: 'walk__arr-t', text: st.n.name}),
        sbtn('开始这一站', () => { close(true); rd.scrollTo({top: card.offsetTop - 160}); setTimeout(() => openStop(st, () => { if (S._walkOn) setTimeout(() => { if (SCR && SCR.querySelector('.rd') && !S._leaving) openWalk(); }, 900); }, true), 350); }, 'pri w')); }
    else { cap.textContent = '这一章的路走完了。'; arr.append(h('div', {class: 'walk__arr-t', text: '这一章走完了'}), sbtn('回到故事', () => { close(); rd.scrollTo({top: rd.scrollHeight, behavior: 'smooth'}); }, 'pri w')); } };
  setTimeout(say, 700);
}
/* the way in: a pill at the bottom of every chapter */
const _openChapterWalk = openChapter;
openChapter = function () { _openChapterWalk.apply(this, arguments); const scr = SCR; if (!scr || !scr.querySelector('.rd')) return;
  const hd = scr.querySelector('.tophd'); if (P.app && hd && !hd.querySelector('.audsw')) hd.append(audioSwitch());
  if (SND.music) setTimeout(() => { if (SCR === scr) { sndCtx(); ambience(ambienceFor()); } }, 1500);
  if (SND.voice && !S._walkOn) setTimeout(() => { if (SCR === scr) readAloud(); }, 4200);
  const c0 = scr._cleanup; scr._cleanup = () => { c0 && c0(); ambienceStop(); stopReading(); try { speechSynthesis.cancel(); } catch (e) {} };
  const pill = h('button', {class: 'walkpill', onclick: () => openWalk()}, h('i', {'aria-hidden': 'true'}), h('span', {text: '边走边听'})); scr.append(pill); setTimeout(() => pill.classList.add('on'), 3200);
  /* reading down tucks it into a small round button in the corner; scrolling back up (or reaching the end) opens it
     again — like Safari's toolbar (owner, 12-05) */
  { const rd = scr.querySelector('.rd'); if (rd) { let last = rd.scrollTop, acc = 0; rd.addEventListener('scroll', () => { const y = rd.scrollTop, d = y - last; last = y;
      acc = Math.sign(d) === Math.sign(acc) ? acc + d : d; const end = y + rd.clientHeight >= rd.scrollHeight - 40;
      if (end || y < 40 || acc < -24) pill.classList.remove('min'); else if (acc > 24) pill.classList.add('min'); }, {passive: true}); } }
  if (S._walkOn) setTimeout(() => { if (SCR === scr) openWalk(); }, 3600); };

/* mini-program: 旁白 and 音乐 live inside 更多 (the tools sheet), as in the real mini-program */
const _openToolsAud = openTools;
openTools = function () { _openToolsAud.apply(this, arguments); setTimeout(() => { const b = [...document.querySelectorAll('.sh .sh__b')].pop(); if (!b || b.querySelector('.audrow')) return;
    const row = (key, label, sub) => { const sw = h('button', {class: 'audrow__sw' + (SND[key] ? ' on' : ''), role: 'switch', 'aria-checked': String(!!SND[key]), 'aria-label': label, onclick: () => { sndSet(key, !SND[key]); sw.classList.toggle('on', SND[key]); sw.setAttribute('aria-checked', String(!!SND[key])); }}, h('i')); return h('div', {class: 'audrow__r'}, h('div', {}, h('b', {text: label}), h('span', {text: sub})), sw); };
    const box = h('div', {class: 'audrow'}, row('music', '背景音乐', '这条线自己的音乐和环境声'), row('voice', '旁白', '把故事读给你听')); if (P.app) box.remove(); const top = b.querySelector('.sh__top'); if (P.mp) (top ? top.after(box) : b.prepend(box));
    if (typeof playersSheet === 'function' && !b.querySelector('.toolrow--ppl')) { const r = h('button', {class: 'toolrow--ppl', onclick: () => { const sh = b.closest('.shw'); sh && sh.remove(); playersSheet(); }}, h('b', {text: '同路的人'}), h('span', {text: '正在走这条线的人 · 打个招呼'})); (P.mp ? box : (top || b.firstChild)).after(r); } }, 30); };

/* owner decision 2026-12-05: the UI has no sound effects. Narration and theme music are content and stay; answer
   chimes and the direction ping are removed, and a light haptic stands in for them. */
chime = function (ok) { try { vibrate(ok ? 10 : 30); } catch (e) {} };
dirPing = function () {};

/* 更多: the remaining tools the mini-program's menu has */
const _openToolsMore = openTools;
openTools = function () { _openToolsMore.apply(this, arguments); setTimeout(() => { const b = [...document.querySelectorAll('.sh .sh__b')].pop(); if (!b || b.querySelector('.toolx')) return; S.tl = S.tl || {paused: false, trail: true, remind: true};
    const tog = (k, label, sub) => { const sw = h('button', {class: 'audrow__sw' + (S.tl[k] ? ' on' : ''), role: 'switch', 'aria-checked': String(!!S.tl[k]), 'aria-label': label, onclick: () => { S.tl[k] = !S.tl[k]; sw.classList.toggle('on', S.tl[k]); sw.setAttribute('aria-checked', String(S.tl[k])); }}, h('i')); return h('div', {class: 'audrow__r'}, h('div', {}, h('b', {text: label}), h('span', {text: sub})), sw); };
    const row = (label, sub, fn) => h('button', {class: 'toolrow--ppl', onclick: () => { const sh = b.closest('.shw'); sh && sh.remove(); fn(); }}, h('b', {text: label}), h('span', {text: sub}));
    const box = h('div', {class: 'toolx'},
      row(S.tl.paused ? '继续这一局' : '暂停这一局', S.tl.paused ? '计时从暂停处接着走' : '计时停下，进度保留', () => { S.tl.paused = !S.tl.paused; toast(S.tl.paused ? '已暂停，计时停下' : '继续，计时接着走'); }),
      row('切换章节', '第' + chapterNo(S.ci) + '章 · 共 ' + S.route.length + ' 章', () => pop({k: '切换章节', t: '跳到哪一章？', cls: 'pop--list', acts: S.route.map((c, i) => ['第' + chapterNo(i) + '章　' + c.name, i, i === S.ci ? '' : 'ghost'])}).then(v => { if (typeof v === 'number' && v !== S.ci) { S.ci = v; S.si = S.stops.findIndex(s => s.ci === v); chapterGate(v, () => openChapter()); } })),
      row('旅程手记', (S.notes.length + S.photos.length) + ' 条 · 照片、留言和路过的站', () => recapSheet()),
      row('我的权益 · 入场码', '这条线附带的优惠和入场凭证', () => pop({k: '我的权益', t: '入场码', b: '（演示）出示给店员扫一下即可。这条线暂时没有可用的优惠券。'})),
      tog('trail', '自动记录足迹', '走过的路线画进手记'), tog('remind', '到点提醒', '快到下一站时轻震一下'));
    const anchor = b.querySelector('.audrow') || b.querySelector('.toolrow--ppl'); anchor ? anchor.after(box) : b.append(box); }, 40); };
