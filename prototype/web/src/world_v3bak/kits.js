/* ===== Arrival + kits: you answer by handling objects in the world ===== */
function layer(cls) { const el = h('div', {class: cls}); ph().insertBefore(el, $('.sb', ph())); return el; }
function fitK() { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fit')) || 1; }
function local(e, el) { const r = (el || ph()).getBoundingClientRect(); const k = fitK(); return {x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k}; }

/* arrival: the place first, then the challenge */
function arrive(st, done) {
  vibrate([30, 60, 30]);
  if (P.app) { notify('城印 · 已到达', st.n.name, arrivalLine()); watchSay('●', '已到达', st.n.name.slice(0, 8), true); }
  const ch = S.route[st.ci]; const el = layer('arr scr fade-in');
  const img = h('img', {class: 'arr__img', src: ch.img || S.g.cover, alt: ''});
  el.append(img, h('div', {class: 'arr__shade'}));
  if (S.fam === 'cyber') el.append(h('div', {class: 'scan'}));
  const c = h('div', {class: 'arr__c'});
  c.append(h('div', {class: 'arr__k', text: '第 ' + (st.i + 1) + ' 站 · 已到达'}), h('div', {class: 'arr__t', text: st.n.name}), h('div', {class: 'arr__a', text: st.n.addr}));
  if (st.n.story) c.append(h('div', {class: 'arr__s', text: st.n.story}));
  /* traces left here by earlier players */
  const notes = h('div', {class: 'notes'}); const r = rng(+st.nid);
  const seed = [0, 1].map(i => ({t: NOTE_PHRASES[Math.floor(r() * NOTE_PHRASES.length)], ago: ['昨天', '3 天前', '上周', '2 小时前'][Math.floor(r() * 4)]}));
  seed.forEach(n => notes.append(h('div', {class: 'note'}, h('i'), '“' + n.t + '”', h('small', {text: '前人 · ' + n.ago}))));
  const leave = h('button', {class: 'pill', style: {marginTop: '10px'}, text: '在这里留一句', onclick: () => {
    leave.remove(); const ps = h('div', {class: 'phrases'}, NOTE_PHRASES.slice(0, 6).map(t => h('button', {text: t, onclick: () => { ps.remove(); S.notes.push(t); notes.append(h('div', {class: 'note'}, h('i', {style: {background: 'var(--acc)'}}), '“' + t + '”', h('small', {text: '你 · 刚刚'}))); toast('留在了这里，下一个走到这儿的人会看到'); }})));
    c.append(ps); }});
  c.append(notes, leave);
  el.append(c);
  const go = () => { el.classList.add('fade-out'); setTimeout(() => el.remove(), 460); runKit(st, done); };
  const label = {qa: '开始答题', photo: '拍今昔对照', branch: '做个选择'}[st.n.kit.type];
  const acts = h('div', {class: 'arr__acts'}, btn(label, go, 'pri'), btn('先看看地图', () => mapPopup()));
  c.append(acts);
  el.prepend(h('div', {class: 'tophd'}, circleBtn('back', () => { el.classList.add('fade-out'); setTimeout(() => el.remove(), 460); }, '返回故事'), h('div', {class: 'tophd__t', text: '第 ' + (st.i + 1) + ' 站 · 已到达'})));
  if (S.fam === 'survival') { c.style.opacity = 0; c.style.pointerEvents = 'none'; fogWipe(el, () => { c.style.transition = 'opacity .8s'; c.style.opacity = 1; c.style.pointerEvents = ''; }, '擦开起雾的玻璃，看清这里'); }
}
function arrivalLine() { return {stardust: '星尘落定，故事在等你', paper: '信到了，拆开看看', survival: '雨小了，进来避一避', cyber: '信号锁定，罢工现场就在眼前'}[S.fam]; }

/* fogged glass: wipe with a finger until ~55% is clear (survival) */
function fogWipe(host, onClear, label) {
  const cv = h('canvas', {class: 'fogc'}); host.append(cv);
  const W = 390, H = 844, dpr = 1; cv.width = W; cv.height = H; const x = cv.getContext('2d');
  const paint = a => { x.globalCompositeOperation = 'source-over'; x.fillStyle = `rgba(206,218,216,${a})`; x.fillRect(0, 0, W, H); };
  const fg = x.createLinearGradient(0, 0, 0, H); fg.addColorStop(0, 'rgba(214,224,222,.9)'); fg.addColorStop(1, 'rgba(190,204,202,.82)'); x.fillStyle = fg; x.fillRect(0, 0, W, H);
  const rr = rng(11); x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 260; i++) { const r0 = .6 + rr() * 2.4; x.fillStyle = `rgba(0,0,0,${.35 + rr() * .5})`; x.beginPath(); x.arc(rr() * W, rr() * H, r0, 0, 6.28); x.fill(); }
  for (let i = 0; i < 9; i++) { const sx = rr() * W, sy = rr() * H * .6, l = 80 + rr() * 260; x.lineWidth = 2 + rr() * 3; x.strokeStyle = 'rgba(0,0,0,.6)'; x.beginPath(); x.moveTo(sx, sy); for (let y = 0; y < l; y += 10) x.lineTo(sx + Math.sin(y * .05) * 2, sy + y); x.stroke(); }
  x.globalCompositeOperation = 'source-over'; x.fillStyle = 'rgba(40,52,52,.6)'; x.font = '600 15px -apple-system,sans-serif'; x.textAlign = 'center'; x.fillText(label || '擦开玻璃', W / 2, H / 2); x.font = '500 12px -apple-system,sans-serif'; x.fillText('用手指在玻璃上来回擦', W / 2, H / 2 + 24);
  let down = false, last = null, cleared = false, timer = 0;
  const wipe = (p) => { x.globalCompositeOperation = 'destination-out'; x.lineCap = 'round'; x.lineWidth = 64; x.beginPath(); x.moveTo((last || p).x, (last || p).y); x.lineTo(p.x, p.y); x.stroke(); last = p; };
  cv.addEventListener('pointerdown', e => { down = true; last = null; cv.setPointerCapture(e.pointerId); wipe(local(e, cv)); });
  cv.addEventListener('pointermove', e => { if (down || e.pointerType === 'mouse' && e.buttons) wipe(local(e, cv)); else if (e.pointerType === 'mouse') { last = null; } });
  cv.addEventListener('pointerup', () => { down = false; last = null; check(); });
  cv.addEventListener('pointermove', () => { clearTimeout(timer); timer = setTimeout(check, 200); });
  function check() { if (cleared) return; const d = x.getImageData(0, 0, W, H).data; let clear = 0; for (let i = 3; i < d.length; i += 64) if (d[i] < 60) clear++; if (clear / (d.length / 64) > .55) { cleared = true; vibrate(20); cv.style.transition = 'opacity 1s'; cv.style.opacity = 0; setTimeout(() => cv.remove(), 1000); onClear(); } }
  /* fog creeps back slowly */
  const regrow = setInterval(() => { if (!cv.isConnected || cleared) return clearInterval(regrow); x.globalCompositeOperation = 'source-over'; x.fillStyle = 'rgba(206,218,216,.012)'; x.fillRect(0, 0, W, H); }, 120);
  return cv;
}

function runKit(st, done) {
  const k = st.n.kit; const fin = res => { st.done = true; S.si = Math.max(S.si, st.i + 1); verdict(st, res).then(() => done && done()); };
  if (k.type === 'qa') answerKit(st, fin);
  else if (k.type === 'photo') rephoto(st, fin);
  else choiceKit(st, fin);
}
async function verdict(st, res) {
  if (res && res.scored) { S.trace++; S.right++; }
  if (S.world) S.world.trace(S.trace, S.traceMax);
  const k = {stardust: '一颗星亮了', paper: '盖章 · 通过', survival: '花开了一朵', cyber: 'NODE ONLINE'}[S.fam];
  await pop({emb: emblem('ok'), k, t: st.n.name, b: st.n.pass || (res && res.label) || '这一站走完了。', go: '下滑 · 继续上路', auto: 0});
  const nx = S.next(); if (nx && P.app) DI.set('→ ' + nx.n.name.slice(0, 7), nx.min + ' 分');
}

/* hints: one look-specific object, never past the next ladder step */
function hintBtn(st, host, onUse) {
  const lab = {stardust: '☄ 彗星', paper: '放大镜', survival: '油灯', cyber: 'PING'}[S.fam];
  let lv = 0; const hs = st.n.hints || [];
  const b = h('button', {class: 'pill', text: lab + ' · 提示', onclick: () => {
    if (!hs.length) { toast('这一站没有提示'); return; }
    const hh = hs[Math.min(lv, hs.length - 1)]; lv++; S.hints++;
    if (S.fam === 'survival') { S.lamp = Math.max(.25, S.lamp - .2); if (S.lampEl) S.lampEl.style.setProperty('--l', S.lamp); }
    onUse && onUse(lv);
    pop({k: '提示 ' + Math.min(lv, hs.length) + '/' + hs.length + (S.fam === 'survival' ? ' · 灯油 -20%' : ''), t: lab, b: hh.text, go: '知道了'});
  }});
  const tools = h('div', {class: 'kit__tools'}, b); host.append(tools); return tools;
}
function kitShell(st, lead) {
  const el = layer('kit scr fade-in');
  const cv = h('canvas', {class: 'world'}); el.append(cv);
  const w = new World(cv, S.fam, {img: S.route[st.ci].img || S.g.cover, mode: 'kit', chapter: st.ci}); w.trace(S.trace, S.traceMax); w.start();
  if (S.fam === 'cyber') el.append(h('div', {class: 'scan'}));
  const q = h('div', {class: 'kit__q'}, h('div', {class: 'kit__k', text: st.i < 0 ? '合案 · ' + st.n.name : '第 ' + (st.i + 1) + ' 站 · ' + st.n.name}), h('div', {class: 'kit__t', text: st.n.kit.title}), lead ? h('div', {class: 'kit__lead', text: lead}) : null);
  el.append(q);
  if (st.n.kit.audio) { const a = new Audio(st.n.kit.audio); const b = h('button', {class: 'pill', style: {marginTop: '10px', pointerEvents: 'auto'}, text: S.fam === 'cyber' ? '▶ 调到这个频道' : '▶ 放一段唱片', onclick: () => { a.paused ? (a.play(), b.textContent = 'Ⅱ 暂停') : (a.pause(), b.textContent = '▶ 继续听'); }}); q.append(b); el._audio = a; }
  const close = () => { el._audio && el._audio.pause(); w.stop(); el.classList.add('fade-out'); setTimeout(() => el.remove(), 460); };
  return {el, w, close};
}

/* ---------- QA → four world objects ---------- */
function answerKit(st, fin) {
  const k = st.n.kit; const help = {stardust: '点一块陨石，或把它甩进星球', paper: S.key === 'paper-kraft' ? '点一枚火漆印，封上这封信' : '点一枚印章，盖到信封上', survival: '点住正确的那颗雨滴，别让它滑走', cyber: '点一块霓虹牌，或从插头拉线过去'}[S.fam];
  const {el, close} = kitShell(st, k.lead);
  el.append(h('div', {class: 'tophd'}, circleBtn('back', () => close(), '返回故事'), h('div', {class: 'tophd__t', text: st.n.name})));
  el.append(h('div', {class: 'kit__help', text: help}));
  let comet = null;
  hintBtn(st, el, lv => { if (S.fam === 'stardust' && lv >= 2) comet && comet(); });
  const opts = k.options.map((o, i) => ({...o, i}));
  let first = true, solved = false;
  const judge = (o, node) => new Promise(res => {
    if (o.ok) { solved = true; vibrate([20, 40, 60]); chime(true); res(true); }
    else { first = false; S.wrong++; vibrate(80); chime(false); pop({emb: emblem('bad'), k: {stardust: '烧毁在大气层', paper: '退回 · 地址不对', survival: '它滑走了', cyber: 'SHORT CIRCUIT'}[S.fam], t: '再想想', b: o.fb, go: '再来一次'}).then(() => res(false)); }
  });
  const win = o => setTimeout(() => { close(); fin({scored: true, label: o.fb}); }, 900);
  if (S.fam === 'stardust') meteors();
  else if (S.fam === 'survival') drops();
  else if (S.fam === 'paper') stamps();
  else wires();

  function meteors() {
    const planet = h('div', {class: 'planet'}); el.append(planet);
    const slots = [[20, 330], [205, 300], [30, 470], [210, 450]];
    const P0 = {x: 195, y: 844 - 150 + 40};
    opts.forEach((o, i) => {
      const m = h('div', {class: 'obj met'}, h('div', {class: 'obj__t', text: o.t}));
      m.style.left = slots[i][0] + 'px'; m.style.top = slots[i][1] + 'px'; m.style.animationDelay = (-i * 1.3) + 's'; el.append(m);
      let sx, sy, ox, oy, moved = false, hist = [];
      m.addEventListener('pointerdown', e => { if (solved) return; m.setPointerCapture(e.pointerId); const p = local(e); sx = p.x; sy = p.y; ox = m.offsetLeft; oy = m.offsetTop; moved = false; hist = [{...p, t: performance.now()}]; m.classList.add('drag'); });
      m.addEventListener('pointermove', e => { if (sx == null) return; const p = local(e); if (Math.hypot(p.x - sx, p.y - sy) > 6) moved = true; m.style.left = ox + p.x - sx + 'px'; m.style.top = oy + p.y - sy + 'px'; hist.push({...p, t: performance.now()}); if (hist.length > 6) hist.shift(); });
      m.addEventListener('pointerup', e => { if (sx == null) return; sx = null; m.classList.remove('drag'); const p = local(e);
        const a = hist[0], b = hist[hist.length - 1], dt = Math.max(1, b.t - a.t), vy = (b.y - a.y) / dt;
        const cx = m.offsetLeft + m.offsetWidth / 2, cy = m.offsetTop + m.offsetHeight / 2;
        if (!moved || vy > .5 || Math.hypot(cx - P0.x, cy - P0.y) < 230) launch(m, o, cx, cy);
        else { m.style.transition = 'left .5s, top .5s'; m.style.left = slots[i][0] + 'px'; m.style.top = slots[i][1] + 'px'; setTimeout(() => m.style.transition = '', 520); } });
    });
    comet = () => { const ok = opts.findIndex(o => o.ok); const tg = el.querySelectorAll('.met')[ok]; if (!tg) return; const c = h('div', {class: 'comet'}); c.style.left = '-160px'; c.style.top = '200px'; el.append(c);
      const tx = tg.offsetLeft + 60, ty = tg.offsetTop + 30; c.animate([{transform: 'translate(0,0) rotate(20deg)'}, {transform: `translate(${tx + 160}px,${ty - 200}px) rotate(20deg)`, offset: .7}, {transform: `translate(${tx + 400}px,${ty - 120}px) rotate(-10deg)`, opacity: 0}], {duration: 2200, easing: 'ease-in-out'}).onfinish = () => c.remove(); };
    function launch(m, o, cx, cy) {
      m.classList.add('fly'); m.style.left = (P0.x - 75) + 'px'; m.style.top = (P0.y - 160) + 'px';
      const tr = h('div', {class: 'trail'}); const ang = Math.atan2(P0.y - 120 - cy, P0.x - cx); Object.assign(tr.style, {left: cx - 120 + 'px', top: cy + 'px', width: '120px', transform: `rotate(${ang}rad)`}); el.append(tr); setTimeout(() => tr.remove(), 800);
      setTimeout(async () => {
        if (o.ok) { m.classList.add('gone'); planet.classList.add('lit', 'hit'); const cr = h('div', {class: 'crater'}); cr.style.left = '200px'; cr.style.top = '120px'; planet.append(cr); await judge(o); win(o); }
        else { m.classList.remove('fly'); m.classList.add('burn'); planet.classList.add('hit'); setTimeout(() => planet.classList.remove('hit'), 500); await judge(o); m.remove(); }
      }, 650);
    }
  }

  function drops() {
    const fog = h('div', {style: {position: 'absolute', inset: 0, zIndex: 2, background: 'radial-gradient(ellipse at 50% 55%,rgba(206,218,216,.05),rgba(206,218,216,.35))', pointerEvents: 'none'}}); el.append(fog);
    const lanes = [[18, 0], [212, 115], [18, 230], [212, 345]];
    const objs = opts.map((o, i) => {
      const d = h('div', {class: 'obj drop'}, h('div', {class: 'ring'}), h('div', {class: 'obj__t', text: o.t}));
      d.style.left = lanes[i][0] + 'px'; el.append(d);
      const ob = {d, o, y: 240 + lanes[i][1], sp: 18, hold: false, p: 0, gone: false}; return ob;
    });
    let last = performance.now();
    const tick = now => { if (!el.isConnected) return; const dt = Math.min(.05, (now - last) / 1000); last = now;
      objs.forEach(ob => { if (ob.gone) return; if (ob.hold) { ob.p = Math.min(1, (now - ob.h0) / 800); ob.d.style.setProperty('--p', ob.p); if (ob.p >= 1) { ob.hold = false; commit(ob); } }
        else { ob.p = Math.max(0, ob.p - dt * 2); ob.d.style.setProperty('--p', ob.p); if (!solved) ob.y += ob.sp * dt; if (ob.y > 700) ob.y -= 460; }
        ob.d.style.top = ob.y + 'px'; });
      requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    objs.forEach(ob => {
      ob.d.addEventListener('pointerdown', e => { if (solved || ob.gone) return; ob.d.setPointerCapture(e.pointerId); ob.hold = true; ob.h0 = performance.now(); vibrate(8); });
      const up = () => { if (ob.hold && !ob.gone && !solved) { ob.hold = false; commit(ob); } ob.hold = false; }; ob.d.addEventListener('pointerup', up); ob.d.addEventListener('pointercancel', () => { ob.hold = false; });
    });
    async function commit(ob) {
      if (ob.busy) return; ob.busy = true;
      if (ob.o.ok) { ob.d.classList.add('keep'); await judge(ob.o); win(ob.o); }
      else { ob.gone = true; ob.d.classList.add('run'); await judge(ob.o); ob.busy = false; }
    }
  }

  function stamps() {
    const env = h('div', {class: 'env'}, h('div', {class: 'env__box', text: '盖在这里'}), h('div', {class: 'env__addr', text: '寄：' + st.n.name}));
    el.append(env); env.style.top = '48%';
    const slots = S.key === 'paper-kraft' ? [[48, 548], [232, 548], [48, 676], [232, 676]] : [[22, 590], [210, 590], [22, 700], [210, 700]];
    opts.forEach((o, i) => {
      const s = h('div', {class: 'obj stamp' + (S.key === 'paper-kraft' ? ' wax' : '')}, h('div', {class: 'obj__t', text: o.t}));
      s.style.left = slots[i][0] + 'px'; s.style.top = slots[i][1] + 'px'; el.append(s);
      let sx, sy, ox, oy, moved;
      s.addEventListener('pointerdown', e => { if (solved) return; s.setPointerCapture(e.pointerId); const p = local(e); sx = p.x; sy = p.y; ox = s.offsetLeft; oy = s.offsetTop; moved = false; s.classList.add('drag'); });
      s.addEventListener('pointermove', e => { if (sx == null) return; const p = local(e); if (Math.hypot(p.x - sx, p.y - sy) > 6) moved = true; s.style.left = ox + p.x - sx + 'px'; s.style.top = oy + p.y - sy + 'px'; });
      s.addEventListener('pointerup', async () => { if (sx == null) return; sx = null; s.classList.remove('drag');
        const er = env.getBoundingClientRect(), sr = s.getBoundingClientRect(); const over = sr.left + sr.width / 2 > er.left && sr.left + sr.width / 2 < er.right && sr.top + sr.height / 2 > er.top - 30 && sr.top + sr.height / 2 < er.bottom + 30;
        if (!moved || over) {
          s.style.transition = 'left .35s, top .35s'; s.style.left = (195 - 74) + 'px'; s.style.top = (env.offsetTop - 30) + 'px';
          await sleep(380); s.classList.add('press'); vibrate(30); await sleep(220);
          const imp = h('div', {class: 'imp' + (S.key === 'paper-kraft' ? ' wax' : '') + (o.ok ? '' : ' bad'), text: o.t}); env.append(imp);
          s.style.left = slots[i][0] + 'px'; s.style.top = slots[i][1] + 'px'; setTimeout(() => { s.classList.remove('press'); s.style.transition = ''; }, 400);
          if (o.ok) { await judge(o); win(o); } else { s.classList.add('used'); await judge(o); setTimeout(() => imp.remove(), 300); }
        } else { s.style.transition = 'left .4s, top .4s'; s.style.left = slots[i][0] + 'px'; s.style.top = slots[i][1] + 'px'; setTimeout(() => s.style.transition = '', 420); } });
    });
  }

  function wires() {
    const cols = ['#19f0ff', '#ff3df2', '#ffe14d', '#7CFF6B'];
    const signs = opts.map((o, i) => { const s = h('div', {class: 'obj sign'}, h('div', {class: 'obj__t', text: o.t})); s.style.setProperty('--nc', cols[i]); s.style.left = (i % 2 ? 60 : 30) + 'px'; s.style.top = 300 + i * 92 + 'px'; s.style.animationDelay = (-i * .9) + 's'; el.append(s); return s; });
    const ns = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('class', 'wire'); const path = document.createElementNS(ns, 'path'); svg.append(path); el.append(svg);
    const plug = h('div', {class: 'plug', text: 'PLUG'}); el.append(plug);
    const P0 = {x: 195, y: 844 - 86 - 28};
    const draw = p => path.setAttribute('d', `M${P0.x} ${P0.y} C ${P0.x} ${P0.y - 120}, ${p.x} ${p.y + 120}, ${p.x} ${p.y}`);
    let drag = false;
    const hit = p => signs.findIndex(s => !s.classList.contains('dead') && p.x > s.offsetLeft && p.x < s.offsetLeft + s.offsetWidth && p.y > s.offsetTop && p.y < s.offsetTop + s.offsetHeight);
    plug.addEventListener('pointerdown', e => { if (solved) return; drag = true; plug.setPointerCapture(e.pointerId); draw(P0); });
    plug.addEventListener('pointermove', e => { if (!drag) return; const p = local(e); draw(p); const i = hit(p); signs.forEach((s, j) => s.classList.toggle('hot', j === i)); });
    plug.addEventListener('pointerup', e => { if (!drag) return; drag = false; const i = hit(local(e)); signs.forEach(s => s.classList.remove('hot')); if (i < 0) { path.setAttribute('d', ''); return; } connect(i); });
    signs.forEach((s, i) => s.addEventListener('click', () => { if (!solved && !s.classList.contains('dead')) connect(i); }));
    async function connect(i) { const s = signs[i]; draw({x: s.offsetLeft + s.offsetWidth / 2, y: s.offsetTop + s.offsetHeight}); const o = opts[i];
      if (o.ok) { s.classList.add('on'); await judge(o); win(o); }
      else { s.classList.add('dead'); path.style.stroke = '#ff3d3d'; await judge(o); path.setAttribute('d', ''); path.style.stroke = ''; } }
  }
}

/* ---------- branch → choice objects you hold to commit ---------- */
function choiceKit(st, fin) {
  const k = st.n.kit; const {el, close} = kitShell(st);
  el.querySelector('.kit__q').remove();
  el.append(h('div', {class: 'tophd'}, circleBtn('back', () => close(), '返回故事'), h('div', {class: 'tophd__t', text: st.n.name})));
  const kind = {stardust: 'planet', paper: 'env', survival: 'lantern', cyber: 'line'}[S.fam];
  const verb = {stardust: '点一颗星球，飞过去', paper: '点一封信，拆开它', survival: '点一盏灯，点亮它', cyber: '点一条线路，出发'}[S.fam];
  const pal = [['#ffcf7a', '#c0587a'], ['#9fd8ff', '#4b5bd6'], ['#b8f5c8', '#2f8f6b']];
  const neon = ['#19f0ff', '#ff3df2', '#ffe14d'];
  el.append(h('div', {class: 'kit__help', text: verb}));
  let sid = k.start; const trail = [];
  render();
  function render() {
    el.querySelectorAll('.step,.chs').forEach(n => n.remove());
    const s = k.steps[sid]; if (!s) { close(); fin({scored: false}); return; }
    el.append(h('div', {class: 'step'}, h('div', {class: 'kit__k', text: '第 ' + (st.i + 1) + ' 站 · ' + st.n.name}), h('div', {class: 'step__t', text: s.title}), h('div', {class: 'step__b', text: s.body})));
    if (s.end) {
      const ending = S.g.chapters.find(c => c.end && c.name === s.title); if (ending) S.ending = ending;
      S.choices.push(s.label || s.title);
      const box = h('div', {class: 'chs'}, h('button', {class: 'pill', style: {height: '44px', padding: '0 22px'}, text: '就这样 · 继续', onclick: () => { close(); fin({scored: false, label: s.label}); }})); el.append(box); return;
    }
    const box = h('div', {class: 'chs'}); el.append(box);
    s.opts.forEach((o, i) => {
      const c = h('div', {class: 'ch ch--' + kind}, h('div', {class: 'ch__o'}, h('div', {class: 'ch__ring'})), h('div', {class: 'ch__t', text: o.t}));
      c.style.setProperty('--c1', kind === 'line' ? neon[i % 3] : pal[i % 3][0]); c.style.setProperty('--c2', pal[i % 3][1]);
      c.setAttribute('role', 'button'); c.tabIndex = 0;
      c.addEventListener('click', () => { if (c.classList.contains('picked') || c.classList.contains('fade')) return; c.style.setProperty('--p', 1); pick(c, o); });
      box.append(c);
    });
  }
  async function pick(c, o) { vibrate([10, 30, 50]); chime(true); c.classList.add('picked'); [...c.parentElement.children].forEach(x => x !== c && x.classList.add('fade')); trail.push(o.t); await sleep(700); sid = o.next; render(); }
}

/* ---------- photo → rephotography: line up the old photo with today ---------- */
function rephoto(st, fin) {
  const k = st.n.kit; const ch = S.route[st.ci]; const src = ch.img || S.g.cover;
  const el = layer('rp scr fade-in');
  const now = h('img', {class: 'rp__now', src, alt: '今天的街景'}); const old = h('img', {class: 'rp__old', src, alt: '老照片'});
  el.append(now, old, h('div', {class: 'rp__frame'}));
  if (S.fam === 'cyber') el.append(h('div', {class: 'scan'}));
  const r = rng(+st.nid); let dx = (r() < .5 ? -1 : 1) * (60 + r() * 50), dy = (r() < .5 ? -1 : 1) * (70 + r() * 60);
  const set = () => { old.style.setProperty('--dx', dx + 'px'); old.style.setProperty('--dy', dy + 'px'); const m = clamp(1 - Math.hypot(dx, dy) / 150, 0, 1); el.style.setProperty('--m', m); ml.lastChild.textContent = Math.round(m * 100) + '%'; shut.classList.toggle('ready', m > .9); if (m > .9 && !ready) { ready = true; vibrate(15); } if (m <= .9) ready = false; };
  let ready = false;
  const top = h('div', {class: 'rp__top'}, h('b', {text: k.title || st.n.name}), h('span', {text: '拖动老照片，把它的边缘对上今天的街景'}));
  const ml = h('div', {class: 'rp__ml'}, h('span', {text: '对齐度'}), h('span', {text: '0%'}));
  const shut = h('button', {class: 'shutter', 'aria-label': '拍摄'});
  const pick = h('input', {type: 'file', accept: 'image/*', hidden: true});
  pick.addEventListener('change', () => { const f = pick.files && pick.files[0]; if (f) { now.src = URL.createObjectURL(f); toast('用你的照片作为“今天”'); } });
  el.append(top, ml, h('div', {class: 'rp__meter'}, h('b')),
    h('div', {class: 'rp__bar'}, h('button', {class: 'rp__side', text: '用我拍的', onclick: () => pick.click()}), shut, h('div', {class: 'rp__side', text: k.req ? k.req.slice(0, 14) + '…' : ''})), pick, h('div', {class: 'rp__flash'}));
  hintBtn(st, el); el.querySelector('.kit__tools').style.top = (P.mp ? 96 : 56) + 'px';
  set();
  let sx = null, ox, oy;
  old.addEventListener('pointerdown', e => { old.setPointerCapture(e.pointerId); const p = local(e); sx = p; ox = dx; oy = dy; });
  old.addEventListener('pointermove', e => { if (!sx) return; const p = local(e); dx = ox + p.x - sx.x; dy = oy + p.y - sx.y; set(); });
  old.addEventListener('pointerup', () => { sx = null; if (ready) { dx = 0; dy = 0; old.style.transition = 'transform .25s'; set(); setTimeout(() => old.style.transition = '', 260); } });
  if (S.fam === 'survival') fogWipe(el, () => {}, '先擦开玻璃上的雾');
  shut.addEventListener('click', async () => {
    if (!ready) { toast('还没对上，再挪一挪老照片'); return; }
    el.querySelector('.rp__flash').classList.add('go'); vibrate(25); chime(true);
    S.photos.push({src: now.src, name: st.n.name});
    await sleep(500);
    const pair = h('div', {class: 'pair'}, h('div', {}, h('img', {src}), h('span', {text: '老照片'})), h('div', {}, h('img', {src: now.src}), h('span', {text: '今天'})));
    el.classList.add('fade-out'); setTimeout(() => el.remove(), 460);
    await pop({emb: emblem('ok'), k: '今昔对照 · 已收进纪念册', t: k.cardTitle || st.n.name, b: '真实版本里，左边会是这个位置的档案老照片。你站的地方，就是当年拍照的人站过的地方。', extra: pair, go: '收下'});
    fin({scored: true, label: k.cardTitle});
  });
}

/* ---------- sound ---------- */
let AC = null;
function chime(ok, pan) {
  try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const t = AC.currentTime;
    const notes = ok ? [523.25, 659.25, 783.99] : [311.13, 233.08];
    notes.forEach((f, i) => { const o = AC.createOscillator(), g = AC.createGain(); const p = AC.createStereoPanner ? AC.createStereoPanner() : null;
      o.type = S && S.fam === 'cyber' ? 'square' : 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + i * .09); g.gain.linearRampToValueAtTime(.12, t + i * .09 + .02); g.gain.exponentialRampToValueAtTime(.001, t + i * .09 + .6);
      if (p) { p.pan.value = pan || 0; o.connect(g).connect(p).connect(AC.destination); } else o.connect(g).connect(AC.destination); o.start(t + i * .09); o.stop(t + i * .09 + .7); });
  } catch (e) {}
}

/* ---------- combine the perspectives: link the clues in time order, then answer ---------- */
function combineKit(after) {
  const pv = S.pov; const st = {i: -1, ci: pv.ci, nid: 'case', n: {name: pv.title, hints: [{text: '按时间先后：先出发的地方，再路过的地方，最后停下的地方。'}], kit: {type: 'qa', title: pv.q.title, lead: pv.q.lead, options: pv.q.options}}};
  const {el, close} = kitShell(st, '按时间先后，依次点亮三条线索');
  el.querySelector('.kit__t').textContent = pv.ask;
  el.append(h('div', {class: 'tophd'}, circleBtn('back', () => close(), '返回故事'), h('div', {class: 'tophd__t', text: '合案'})));
  const ns = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('class', 'wire'); el.append(svg);
  const spots = [[30, 300], [200, 420], [40, 560]]; const picked = [];
  const clues = pv.order.map(id => S.clues.find(c => c.id === id) || pv.povs.find(p => p.clue.id === id).clue).sort(() => .5 - Math.random());
  const cards = clues.map((c, i) => { const d = h('button', {class: 'clue', style: {left: spots[i][0] + 'px', top: spots[i][1] + 'px'}}, h('i', {text: c.av || '?'}), h('span', {text: c.time}), h('b', {text: c.t})); d._c = c; el.append(d); return d; });
  const link = () => { svg.innerHTML = ''; for (let i = 1; i < picked.length; i++) { const a = picked[i - 1], b = picked[i]; const l = document.createElementNS(ns, 'path'); const ax = a.offsetLeft + a.offsetWidth / 2, ay = a.offsetTop + a.offsetHeight / 2, bx = b.offsetLeft + b.offsetWidth / 2, by = b.offsetTop + b.offsetHeight / 2; l.setAttribute('d', `M${ax} ${ay} Q ${(ax + bx) / 2 + 40} ${(ay + by) / 2}, ${bx} ${by}`); svg.append(l); } };
  cards.forEach(d => d.addEventListener('click', async () => {
    if (picked.includes(d)) return; picked.push(d); d.classList.add('on'); d.dataset.n = picked.length; link(); vibrate(10); chime(true);
    if (picked.length === cards.length) {
      const ok = picked.every((p, i) => p._c.id === pv.order[i]);
      if (!ok) { S.wrong++; vibrate(80); chime(false); cards.forEach(c => c.classList.add('shake')); await pop({emb: emblem('bad'), k: '时间对不上', t: '再排一次', b: '三个主人说的时间是 ' + pv.povs.map(p => p.clue.time).join('、') + '。按先后连起来。', go: '重新连'}); picked.length = 0; cards.forEach(c => { c.classList.remove('on', 'shake'); delete c.dataset.n; }); svg.innerHTML = ''; return; }
      await pop({emb: emblem('ok'), k: '合案', t: '线索连上了', b: pv.deduce, go: '回答案子'});
      close(); answerKit(st, () => { S.caseDone = true; S.trace++; S.right++; if (S.world) S.world.trace(S.trace, S.traceMax); pop({emb: emblem('ok'), k: '破案', t: pv.title, b: pv.deduce, go: '继续读'}).then(() => after && after()); });
    }
  }));
}
