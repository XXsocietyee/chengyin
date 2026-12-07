/* ===== Characters that move and talk (AI mode, poke reactions, optional voice) ===== */
const CHAR_SVG = {
  cat: `<svg viewBox="0 0 200 230" class="chr chr--cat"><ellipse class="chr__shadow" cx="100" cy="222" rx="62" ry="7"/><g class="chr__body">
    <path class="chr__tail" d="M146 184 C192 178 196 128 170 110" stroke="#e08a40" stroke-width="15" fill="none" stroke-linecap="round"/>
    <ellipse cx="100" cy="172" rx="60" ry="46" fill="#f0a35a"/><ellipse cx="100" cy="186" rx="31" ry="27" fill="#ffe6c8"/>
    <ellipse cx="76" cy="212" rx="17" ry="10" fill="#f0a35a"/><ellipse cx="124" cy="212" rx="17" ry="10" fill="#fff"/>
    <g class="chr__head"><path class="chr__ear l" d="M56 74 L64 26 L94 58 Z" fill="#f0a35a"/><path class="chr__ear r" d="M144 74 L136 26 L106 58 Z" fill="#f0a35a"/>
      <path d="M64 36 L70 60 L84 56 Z M136 36 L130 60 L116 56 Z" fill="#f7b9a8"/>
      <ellipse cx="100" cy="90" rx="54" ry="46" fill="#f0a35a"/><path d="M100 46 v15 M87 48 v11 M113 48 v11" stroke="#d27a32" stroke-width="5" stroke-linecap="round"/>
      <ellipse cx="70" cy="106" rx="9" ry="6" fill="#f7a9a0" opacity=".7"/><ellipse cx="130" cy="106" rx="9" ry="6" fill="#f7a9a0" opacity=".7"/>
      <g class="chr__eyes"><ellipse cx="80" cy="86" rx="7.5" ry="10" fill="#2a1a10"/><ellipse cx="120" cy="86" rx="7.5" ry="10" fill="#2a1a10"/><circle cx="82.5" cy="82" r="2.6" fill="#fff"/><circle cx="122.5" cy="82" r="2.6" fill="#fff"/></g>
      <path d="M95 100 h10 l-5 6 z" fill="#e0607a"/>
      <path class="chr__mc" d="M91 110 q9 7 18 0" stroke="#5a2a1a" stroke-width="2.6" fill="none" stroke-linecap="round"/><ellipse class="chr__mo" cx="100" cy="113" rx="7" ry="6" fill="#7a2c2c"/>
      <path d="M58 98 h-22 M58 104 h-20 M142 98 h22 M142 104 h20" stroke="#fff" stroke-width="1.6" opacity=".8"/></g></g></svg>`,
  postman: `<svg viewBox="0 0 200 230" class="chr chr--postman"><ellipse class="chr__shadow" cx="100" cy="222" rx="56" ry="7"/><g class="chr__body">
    <rect x="48" y="128" width="104" height="94" rx="34" fill="#5a4632"/><path d="M60 140 L140 214" stroke="#3a2b1c" stroke-width="8"/><rect x="118" y="168" width="40" height="34" rx="6" fill="#8a5a34"/><circle cx="138" cy="185" r="5" fill="#c9a14a"/>
    <g class="chr__arm"><rect x="150" y="140" width="16" height="44" rx="8" fill="#5a4632"/><rect x="150" y="168" width="34" height="24" rx="2" fill="#fbf4e2" transform="rotate(-12 167 180)"/><circle cx="172" cy="178" r="5" fill="#b0301f"/></g>
    <g class="chr__head"><circle cx="100" cy="92" r="42" fill="#f1d2b0"/>
      <path d="M56 78 Q100 26 144 78 Z" fill="#33445a"/><rect x="50" y="74" width="100" height="10" rx="5" fill="#26334a"/><circle cx="100" cy="62" r="7" fill="#c9a14a"/>
      <path d="M78 94 h10 M112 94 h10" stroke="#3a2b1c" stroke-width="3" stroke-linecap="round"/>
      <g class="chr__eyes"><ellipse cx="83" cy="102" rx="4" ry="5" fill="#2a1a10"/><ellipse cx="117" cy="102" rx="4" ry="5" fill="#2a1a10"/></g>
      <ellipse cx="72" cy="114" rx="7" ry="4" fill="#e8a38a" opacity=".6"/><ellipse cx="128" cy="114" rx="7" ry="4" fill="#e8a38a" opacity=".6"/>
      <path d="M82 118 q18 -8 36 0 q-18 6 -36 0z" fill="#6b4f35"/>
      <path class="chr__mc" d="M93 126 q7 4 14 0" stroke="#7a3a2a" stroke-width="2.4" fill="none" stroke-linecap="round"/><ellipse class="chr__mo" cx="100" cy="128" rx="6" ry="5" fill="#7a2c2c"/></g></g></svg>`,
  clock: `<svg viewBox="0 0 200 230" class="chr chr--clock"><ellipse class="chr__shadow" cx="100" cy="222" rx="50" ry="7"/><g class="chr__body">
    <path d="M60 46 L100 8 L140 46 Z" fill="#1d2838"/><rect x="56" y="44" width="88" height="160" rx="6" fill="#ece5d3" stroke="#1d2838" stroke-width="3"/>
    <g class="chr__pend"><line x1="100" y1="150" x2="100" y2="190" stroke="#1d2838" stroke-width="3"/><circle cx="100" cy="194" r="9" fill="#b0301f"/></g>
    <g class="chr__head"><circle cx="100" cy="98" r="40" fill="#fbf8ef" stroke="#1d2838" stroke-width="4"/>
      <g stroke="#1d2838" stroke-width="2.4"><path d="M100 62 v7 M100 127 v7 M64 98 h7 M129 98 h7"/></g>
      <g class="chr__hand-h"><line x1="100" y1="98" x2="100" y2="76" stroke="#1d2838" stroke-width="4" stroke-linecap="round"/></g>
      <g class="chr__hand-m"><line x1="100" y1="98" x2="120" y2="98" stroke="#1d2838" stroke-width="2.6" stroke-linecap="round"/></g>
      <g class="chr__eyes"><ellipse cx="86" cy="92" rx="4" ry="5.5" fill="#1d2838"/><ellipse cx="114" cy="92" rx="4" ry="5.5" fill="#1d2838"/></g>
      <path class="chr__mc" d="M91 112 q9 6 18 0" stroke="#1d2838" stroke-width="2.6" fill="none" stroke-linecap="round"/><ellipse class="chr__mo" cx="100" cy="114" rx="6" ry="5" fill="#b0301f"/></g></g></svg>`,
  grandpa: `<svg viewBox="0 0 200 230" class="chr chr--grandpa"><ellipse class="chr__shadow" cx="100" cy="222" rx="58" ry="7"/><g class="chr__body">
    <path d="M44 222 Q46 140 100 134 Q154 140 156 222 Z" fill="#4b5a52"/><path d="M100 136 v86" stroke="#36423c" stroke-width="3"/>
    <g class="chr__arm"><path d="M150 170 L178 120" stroke="#6b4a2a" stroke-width="5" stroke-linecap="round"/><path d="M176 112 l6 12 l-8 2 z" fill="#111"/><circle cx="150" cy="172" r="10" fill="#ecc9a4"/></g>
    <g class="chr__head"><circle cx="100" cy="92" r="42" fill="#ecc9a4"/><path d="M60 84 Q62 50 100 48 Q138 50 140 84 Q128 66 100 66 Q72 66 60 84 Z" fill="#f4f1ea"/>
      <path d="M74 84 h14 M112 84 h14" stroke="#f4f1ea" stroke-width="4" stroke-linecap="round"/>
      <g class="chr__eyes"><ellipse cx="82" cy="96" rx="3.6" ry="4.6" fill="#2a1a10"/><ellipse cx="118" cy="96" rx="3.6" ry="4.6" fill="#2a1a10"/></g>
      <circle cx="82" cy="96" r="11" fill="none" stroke="#333" stroke-width="2.4"/><circle cx="118" cy="96" r="11" fill="none" stroke="#333" stroke-width="2.4"/><path d="M93 96 h14" stroke="#333" stroke-width="2.4"/>
      <path d="M70 112 Q100 160 130 112 Q118 124 100 124 Q82 124 70 112 Z" fill="#f4f1ea"/>
      <path class="chr__mc" d="M92 118 q8 4 16 0" stroke="#6b3a2a" stroke-width="2.4" fill="none" stroke-linecap="round"/><ellipse class="chr__mo" cx="100" cy="120" rx="6" ry="4.6" fill="#6b2a2a"/></g></g></svg>`,
  meter: `<svg viewBox="0 0 200 230" class="chr chr--meter"><ellipse class="chr__shadow" cx="100" cy="222" rx="54" ry="7"/><g class="chr__body">
    <path d="M100 206 C100 226 150 220 170 226" stroke="#19f0ff" stroke-width="4" fill="none" opacity=".6"/>
    <g class="chr__head"><rect x="40" y="40" width="120" height="168" rx="14" fill="#14142a" stroke="#19f0ff" stroke-width="3"/>
      <circle cx="100" cy="98" r="40" fill="#07070f" stroke="#2c2c55" stroke-width="3"/><path d="M68 108 A34 34 0 0 1 132 108" stroke="#ffe14d" stroke-width="2" fill="none" stroke-dasharray="2 5"/>
      <g class="chr__needle"><line x1="100" y1="112" x2="100" y2="72" stroke="#ff3df2" stroke-width="3" stroke-linecap="round"/></g><circle cx="100" cy="112" r="5" fill="#ff3df2"/>
      <g class="chr__eyes"><rect x="70" y="146" width="16" height="7" rx="2" fill="#ffe14d"/><rect x="114" y="146" width="16" height="7" rx="2" fill="#ffe14d"/></g>
      <g class="chr__eq" fill="#19f0ff"><rect x="82" y="172" width="5" height="10"/><rect x="90" y="170" width="5" height="12"/><rect x="98" y="168" width="5" height="14"/><rect x="106" y="170" width="5" height="12"/><rect x="114" y="172" width="5" height="10"/></g>
      <text x="100" y="196" text-anchor="middle" font-family="monospace" font-size="10" fill="#19f0ff" opacity=".7">kWh · 1984</text></g></g></svg>`,
};
const CHAR_KIND = {'9914601': 'cat', '9913301': 'postman', '9913601': 'clock', '9914001': 'grandpa', '9914301': 'meter'};
const CHAR_VOICE = {cat: 'airy', postman: 'buttery', clock: 'glassy', grandpa: 'rounded', meter: 'glassy'};
const POKES = {cat: ['喵！别戳肚子。', '再戳我就去别家吃饭了。', '……好吧，可以摸一下头。'], postman: ['哎哟，信差点掉了。', '慢点慢点，邮包重着呢。', '你手劲儿不小啊。'],
  clock: ['当——！别乱拨我的指针。', '时间可不能这么戳。', '嘀嗒，嘀嗒，还有一会儿。'], grandpa: ['哈哈，别闹，画笔要歪了。', '好嘞，爷爷在呢。', '你小时候也这么调皮。'], meter: ['警告：请勿触碰带电部件。', '读数 +1。别闹。', '罢工期间，拒绝被戳。']};
/* repeated taps escalate: 2nd tap → POKES_AGAIN, 3rd+ → POKES_LOTS */
const POKES_AGAIN = {cat: ['喵呜？还来！', '转一圈给你看，满意了吧。'], postman: ['哎——转晕了，信还在！', '再戳我就要盖邮戳了。'],
  clock: ['嘀嘀嘀，我被你拨快了！', '当当当！整点都被你戳出来了。'], grandpa: ['嘿，小家伙，劲儿还挺大。', '哎哟，老骨头经不起转啊。'], meter: ['读数飙升！请停止操作。', '检测到连续触碰 ×2。']};
const POKES_LOTS = {cat: ['哼，不理你了。', '……就再让你摸一下。'], postman: ['好啦好啦，我先送信去了。', '休息一下嘛，邮包都歪了。'],
  clock: ['停——时间被你戳乱了！', '我要闹钟罢工了。'], grandpa: ['好了好了，爷爷投降。', '慢点，咱们一起走走看看。'], meter: ['过载保护已启动。', '拒绝服务。十秒后再试。']};
function charKind(g) { return CHAR_KIND[g.id] || 'cat'; }
function charEl(kind) { const d = h('div', {class: 'chrw'}); d.innerHTML = CHAR_SVG[kind] || CHAR_SVG.cat; return d; }

let TTS = null, TTS_TRIED = false;
async function ttsFn() { if (TTS_TRIED) return TTS; TTS_TRIED = true; try { TTS = window.claude && window.claude.use ? await window.claude.use('tts') : null; } catch (e) { TTS = null; } return TTS; }

/* a stage: the character idles, wanders, reacts to pokes and lip-syncs its lines */
function charStage(kind) {
  const stage = h('div', {class: 'cstage'}); const bub = h('div', {class: 'cbub'}); const ch = charEl(kind); const actor = h('div', {class: 'cactor'}, ch);
  stage.append(bub, actor);
  let x = 0, face = 1, busy = 0, tid = 0;
  const wander = () => { if (!stage.isConnected) return; if (!busy) { const nx = clamp(x + (Math.random() < .5 ? -1 : 1) * (30 + Math.random() * 50), -90, 90); face = nx < x ? -1 : 1; x = nx; actor.classList.add('walk'); actor.style.transform = `translateX(${x}px)`; ch.style.transform = `scaleX(${face})`; setTimeout(() => actor.classList.remove('walk'), 1300); } tid = setTimeout(wander, 5000 + Math.random() * 4000); };
  tid = setTimeout(wander, 3500);
  const api = {
    el: stage, voice: false,
    async say(text, o) {
      busy++; bub.classList.add('on'); bub.textContent = ''; actor.classList.add('talking');
      const speak = api.voice ? ttsFn().then(t => t && t.speak(text, {voice: CHAR_VOICE[kind], language: 'zh-CN'}).catch(() => {})) : null;
      for (let i = 0; i < text.length; i++) { if (!stage.isConnected) break; bub.textContent = text.slice(0, i + 1); await sleep(/[，。！？、,.!?]/.test(text[i]) ? 140 : 42); }
      actor.classList.remove('talking'); busy--;
      if (speak) await speak;
      if (o && o.react) api.react(o.react);
    },
    react(kind2) { actor.classList.remove('hop', 'shake'); void actor.offsetWidth; actor.classList.add(kind2 || 'hop'); setTimeout(() => actor.classList.remove('hop', 'shake'), 700); },
  };
  let taps = 0, tapT = 0; actor.addEventListener('click', () => { const now = Date.now(); taps = now - tapT < 1800 ? taps + 1 : 1; tapT = now; api.react(taps > 2 ? 'shake' : 'hop'); vibrate(taps > 2 ? [8, 40, 8] : 10); const p = (taps === 1 ? POKES : taps === 2 ? POKES_AGAIN : POKES_LOTS)[kind] || POKES[kind]; if (taps < 5) api.say(p[Math.floor(Math.random() * p.length)]); });
  return api;
}
