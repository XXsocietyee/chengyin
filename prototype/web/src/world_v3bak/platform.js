/* ===== Platform layer: what the app adds, what the mini-program falls back to ===== */

/* ---------- notifications ---------- */
function notify(app, title, body, onTap) {
  const nb = h('div', {class: 'nb' + (P.mp ? ' wx' : '')}, h('div', {class: 'nb__i', text: P.mp ? '微' : '城'}),
    h('div', {class: 'nb__b'}, h('div', {class: 'nb__h'}, h('span', {text: app}), h('span', {text: '现在'})), h('div', {class: 'nb__t', text: title}), h('div', {class: 'nb__s', text: body})));
  ph().append(nb); requestAnimationFrame(() => requestAnimationFrame(() => nb.classList.add('on')));
  const close = () => { nb.classList.remove('on'); setTimeout(() => nb.remove(), 600); };
  nb.addEventListener('click', () => { close(); onTap && onTap(); });
  setTimeout(close, onTap ? 8000 : 3200);
  return nb;
}

/* ---------- Apple Watch beside the phone (app) ---------- */
function buildWatch() {
  const side = $('#side'); if (!side) return;
  const w = h('div', {class: 'watch', id: 'watch'}, h('div', {class: 'watch__t', text: '9:41'}),
    h('div', {class: 'watch__s', id: 'wS'}, h('div', {class: 'watch__arrow', text: '◎'}), h('div', {class: 'watch__l', text: '城印'}), h('div', {class: 'watch__d', text: '走起来时，转弯会轻敲手腕'})));
  side.prepend(w);
}
function watchSay(arrow, l, d, tap) {
  const s = $('#wS'); if (!s) return; s.innerHTML = '';
  s.append(h('div', {class: 'watch__arrow', text: arrow}), h('div', {class: 'watch__l', text: l}), h('div', {class: 'watch__d', text: d}));
  const w = $('#watch'); w.style.setProperty('--acc', getComputedStyle(ph()).getPropertyValue('--acc'));
  if (tap) { w.classList.remove('tap'); void w.offsetWidth; w.classList.add('tap'); }
}

/* ---------- app: pocket walk — Live Activity on the lock screen, taps at turns, wake on arrival ---------- */
function lockWalk(st, onArrive) {
  const lk = h('div', {class: 'lock fade-in'}); const bg = h('div', {class: 'lock__bg'}); bg.style.backgroundImage = `url(${S.route[st.ci].img || S.g.cover})`;
  const min = st.min; let left = min * 60;
  const la = h('div', {class: 'la'},
    h('div', {class: 'la__r'}, h('div', {}, h('div', {class: 'la__k', text: '城印 · ' + S.g.name}), h('div', {class: 'la__t', text: '前往 ' + st.n.name})), h('div', {class: 'la__m'}, h('span', {}, min + ':00'), h('small', {text: '剩余步行'}))),
    h('div', {class: 'la__bar'}, h('b', {style: {width: '0%'}}), h('i', {style: {left: '0%'}})),
    h('div', {class: 'la__s'}, h('span', {text: '♪ 正在朗读第' + chapterNo(st.ci) + '章'}), h('span', {text: '第 ' + (st.i + 1) + '/' + S.stops.length + ' 站'})));
  lk.append(bg, h('div', {class: 'lock__time'}, h('small', {text: '12月4日 星期五'}), h('b', {text: '9:41'})), la, h('div', {class: 'lock__hint', text: '手机放兜里也行 · 转弯时手表会轻敲'}));
  ph().append(lk); DI.off();
  watchSay('↑', '直行', st.n.name.slice(0, 8));
  const total = left; const turnAt = Math.round(total * .5);
  let turned = false;
  const tk = setInterval(() => {
    left = Math.max(0, left - 6);
    const k = 1 - left / total; la.querySelector('.la__bar b').style.width = k * 100 + '%'; la.querySelector('.la__bar i').style.left = k * 100 + '%';
    la.querySelector('.la__m span').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
    if (!turned && left <= turnAt) { turned = true; const dir = st.i % 2 ? '右' : '左'; watchSay(dir === '左' ? '↰' : '↱', dir + '转', '30 米后 · ' + st.n.name.slice(0, 6), true); vibrate([40, 80, 40]); notify('城印', dir + '转', '30 米后' + dir + '转，再走 ' + Math.ceil(left / 60) + ' 分钟'); }
    if (left <= 0) { clearInterval(tk); watchSay('●', '已到达', st.n.name.slice(0, 8), true);
      notify('城印 · 已到达', st.n.name, arrivalLine(), () => { lk.classList.add('fade-out'); setTimeout(() => lk.remove(), 450); onArrive(); });
      lk.querySelector('.lock__hint').textContent = '点通知解锁，故事接着讲'; }
  }, 260);
  lk.addEventListener('dblclick', () => { clearInterval(tk); lk.remove(); });
}

/* ---------- app: raise the phone at a turn → AR arrow on the ground + theme guide ---------- */
function arTurn(st) {
  const dir = st.i % 2 ? 'right' : 'left';
  const ar = h('div', {class: 'ar fade-in ' + dir}); const cam = h('div', {class: 'ar__cam'}); cam.style.backgroundImage = `url(${S.route[st.ci].img || S.g.cover})`;
  const ground = h('div', {class: 'ar__ground'}, h('i', {class: 'ar__chev'}), h('i', {class: 'ar__chev'}), h('i', {class: 'ar__chev'}));
  const guide = h('div', {class: 'ar__guide'}); guide.style.setProperty('--gx', dir === 'left' ? '-110px' : '110px'); guide.innerHTML = guideSVG(S.ex.guide);
  const safe = h('div', {class: 'ar__safe'}, h('div', {}, '抬头看路', h('small', {text: '箭头会在下一个路口再出现'})));
  ar.append(cam, ground, guide, h('div', {class: 'ar__panel'}, h('b', {text: (dir === 'left' ? '左转' : '右转') + ' · 进入 ' + st.n.name.slice(0, 10)}), h('span', {text: '约 30 米 · 还剩 ' + st.min + ' 分钟 · ' + {cat: '团长在前面带路', plane: '纸飞机在前面拐弯', steps: '跟着雨里的脚印', chevron: '跟着霓虹箭头'}[S.ex.guide]})),
    safe, h('button', {class: 'pill ar__x', text: '放下手机', onclick: () => { ar.classList.add('fade-out'); setTimeout(() => ar.remove(), 450); }}));
  ph().append(ar); vibrate([30, 60, 30]); watchSay(dir === 'left' ? '↰' : '↱', dir === 'left' ? '左转' : '右转', '30 米', true);
  setTimeout(() => { if (ar.isConnected) safe.classList.add('on'); }, 6500);
  safe.addEventListener('click', () => { ar.remove(); });
}
function guideSVG(k) {
  const a = 'var(--acc)';
  if (k === 'cat') return `<svg viewBox="0 0 80 80" width="80" height="80"><path d="M20 62c0-14 8-24 20-24s20 10 20 24z" fill="${a}"/><circle cx="40" cy="32" r="14" fill="${a}"/><path d="M28 24l-2-14 10 8zM52 24l2-14-10 8z" fill="${a}"/><path d="M60 58c10-2 12-12 8-18" stroke="${a}" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="30" y="58" width="7" height="6" rx="2" fill="#fff"/></svg>`;
  if (k === 'plane') return `<svg viewBox="0 0 80 80" width="80" height="80"><path d="M6 40l66-26-18 52-12-18z" fill="#fff" stroke="${a}" stroke-width="2"/><path d="M42 48l30-34" stroke="${a}" stroke-width="2"/></svg>`;
  if (k === 'steps') return `<svg viewBox="0 0 80 80" width="80" height="80"><g fill="${a}" opacity=".9"><ellipse cx="28" cy="58" rx="7" ry="11"/><ellipse cx="52" cy="34" rx="7" ry="11"/><circle cx="24" cy="44" r="3"/><circle cx="56" cy="20" r="3"/></g></svg>`;
  return `<svg viewBox="0 0 80 80" width="80" height="80"><path d="M16 50l24-24 24 24" stroke="${a}" stroke-width="9" fill="none" style="filter:drop-shadow(0 0 8px ${a})"/></svg>`;
}

/* ---------- app: people in the same theme right now (opt-in, fuzzed) ---------- */
function playersSheet(m) {
  const w = h('div', {class: 'sheetw'}); const sh = h('div', {class: 'sheet'});
  sh.append(h('div', {class: 'sheet__grab'}), h('h3', {text: '正在玩《' + S.g.name + '》的人'}), h('p', {text: '只显示到街区（约 200 米），同一站时才显示精确位置。你可以随时隐身。'}));
  const chs = ['第一章', '第一章', '第二章', '第三章'];
  NICKS.slice(0, 4).forEach((n, i) => {
    const row = h('div', {class: 'plr'}, h('div', {class: 'plr__a', style: {background: n[1]}, text: n[0][0]}),
      h('div', {class: 'plr__b'}, h('b', {text: n[0]}), h('span', {text: chs[i] + ' · 约 ' + (150 + i * 120) + ' 米'})),
      h('button', {text: '叮', onclick: () => { chime(true, i % 2 ? .8 : -.8); toast('向 ' + n[0] + ' 叮了一声'); }}),
      i < 2 ? h('button', {text: '私信', style: {marginLeft: '6px'}, onclick: () => chatWith(sh, n)}) : null);
    sh.append(row);
  });
  sh.append(h('button', {class: 'sbtn', text: '发起比赛：谁先到下一站', onclick: () => { w.remove(); race(); }}),
    h('button', {class: 'sbtn s', text: '我隐身', onclick: () => { w.remove(); toast('已隐身：别人看不到你，你也看不到实时位置'); }}));
  w.append(sh); w.addEventListener('click', e => { if (e.target === w) w.remove(); }); ph().append(w);
}
function chatWith(sh, n) {
  sh.innerHTML = ''; sh.append(h('div', {class: 'sheet__grab'}), h('h3', {text: n[0]}), h('p', {text: '同玩一条线的好友 · 只在本局可见'}));
  const log = h('div', {class: 'chat'}, h('div', {text: '你也在找那只猫吗哈哈'}), h('div', {text: '我在第二站，红砖拱廊那里光线超好'}));
  const replies = ['冲！我在你前面一个路口', '你答第二题了吗，别告诉我答案', '到了叫我，一起拍今昔对照', '好嘞'];
  const inp = h('input', {placeholder: '发消息…', style: {flex: 1, height: '40px', borderRadius: '20px', border: 0, padding: '0 14px', background: '#2c2c2e', color: '#fff', font: '15px var(--ui)'}});
  const send = () => { const t = inp.value.trim(); if (!t) return; log.append(h('div', {class: 'me', text: t})); inp.value = ''; log.scrollTop = 1e6; setTimeout(() => { log.append(h('div', {text: replies[Math.floor(Math.random() * replies.length)]})); log.scrollTop = 1e6; }, 900); };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
  sh.append(log, h('div', {style: {display: 'flex', gap: '8px'}}, inp, h('button', {class: 'pill', text: '发送', onclick: send})));
}
function race() {
  const st = S.next();
  const bar = h('div', {class: 'racebar'}, '🏁 ', h('span', {}, '比赛：谁先到 ', h('b', {text: st ? st.n.name.slice(0, 8) : '下一站'}), ' · 小林 领先 40 米'));
  (SCR || ph()).append(bar); setTimeout(() => bar.querySelector('span').lastChild.textContent = ' · 你追上了！', 4000);
}
function spatialPing(L, k) {
  const s = L.stopPts[k], here = L.stopPts[S.si]; const ang = Math.atan2(s.y - here.y, s.x - here.x); const pan = clamp(Math.cos(ang), -1, 1);
  chime(true, pan); toast('🎧 声音从' + (pan < -.3 ? '左前方' : pan > .3 ? '右前方' : '正前方') + '传来：' + S.ex.char.n + '在那边等你（AirPods 头部追踪）');
}

/* ---------- mini-program: hand-off + one-time subscription ---------- */
function mpHandoff(st) {
  const w = h('div', {class: 'sheetw'}); const sh = h('div', {class: 'sheet light'});
  sh.append(h('div', {class: 'sheet__grab'}), h('h3', {text: '步行到 ' + st.n.name}), h('p', {text: st.n.addr}),
    h('div', {style: {fontSize: '13px', lineHeight: 1.7, color: '#444', margin: '-4px 0 8px'}, text: '小程序会调用微信的位置能力，交给你手机上的地图 App 做步行导航。走到后回到城印，下滑抵达。'}),
    h('button', {class: 'sbtn g', text: '打开地图导航', onclick: () => { w.remove(); toast('（演示）已打开地图 App · 步行 ' + st.min + ' 分钟'); }}),
    h('button', {class: 'sbtn s', text: '取消', onclick: () => w.remove()}));
  w.append(sh); w.addEventListener('click', e => { if (e.target === w) w.remove(); }); ph().append(w);
}
function mpSubscribe(st, onArrive) {
  const w = h('div', {class: 'sheetw'}); const sh = h('div', {class: 'sheet light wxauth'});
  sh.append(h('div', {class: 'wxauth__h'}, h('i'), '城印 申请'), h('div', {style: {fontSize: '17px', fontWeight: 700, marginBottom: '6px'}, text: '发送以下 1 条消息'}),
    h('div', {class: 'wxauth__row'}, h('span', {text: '到达提醒：走到 ' + st.n.name.slice(0, 10) + ' 时提醒我'}), h('i')),
    h('div', {class: 'wxbtns'}, h('button', {text: '拒绝', onclick: () => w.remove()}), h('button', {class: 'g', text: '允许', onclick: () => { w.remove(); simulateMpWalk(st, onArrive); }})));
  w.append(sh); ph().append(w);
}
function simulateMpWalk(st, onArrive) {
  toast('（演示）你锁屏走过去……', 1600);
  setTimeout(() => notify('服务通知', '城印 · 到达提醒', '你已到达 ' + st.n.name + '，点开继续故事', () => onArrive()), 2200);
}

/* ---------- character page (swipe left): AI speaks in character, code keeps the facts ---------- */
let SAMPLE = null, SAMPLE_TRIED = false;
async function sampleFn() { if (SAMPLE_TRIED) return SAMPLE; SAMPLE_TRIED = true; try { SAMPLE = window.claude && window.claude.use ? await window.claude.use('sample') : null; } catch (e) { SAMPLE = null; } return SAMPLE; }
function buildAI(pg, ch, back) {
  const c = S.ex.char, kind = charKind(S.g); pg.classList.add('aipg');
  const stage = charStage(kind); stage.voice = S.voice;
  const log = h('div', {class: 'ai__log'}); const sugs = h('div', {class: 'ai__sugs'});
  const inp = h('input', {id: 'ai-in-' + S.g.id, placeholder: '跟' + c.n + '说点什么…', maxlength: 80});
  const voiceBtn = h('button', {class: 'ai__voice' + (S.voice ? ' on' : ''), 'aria-label': '角色语音', onclick: () => { S.voice = !S.voice; stage.voice = S.voice; voiceBtn.classList.toggle('on', S.voice); voiceBtn.textContent = S.voice ? '🔊' : '🔈'; if (S.voice) ttsFn().then(t => { if (!t) toast('这里放不了语音，文字照常显示'); }); }}, S.voice ? '🔊' : '🔈');
  const send = t => { t = (t || inp.value).trim(); if (!t) return; inp.value = ''; say(t); };
  pg.append(h('div', {class: 'ai__who'}, h('div', {}, h('div', {class: 'ai__n', text: c.n}), h('div', {class: 'ai__d', text: c.d + ' · 点它会有反应'})), voiceBtn, h('button', {class: 'pill', text: '回到故事', onclick: back})),
    stage.el, log, sugs, h('div', {class: 'ai__in'}, inp, h('button', {text: '↑', 'aria-label': '发送', onclick: () => send()})), h('div', {class: 'ai__note', text: '角色只用你已读到的内容聊天，不会告诉你答案'}));
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
  c.sugs.forEach(s2 => sugs.append(h('button', {text: s2, onclick: () => send(s2)})));
  pg._stage = stage; pg._said = false;
  S.chat.slice(-4).forEach(m => bubble(log, m.t, m.me));
  async function say(t) {
    bubble(log, t, true); S.chat.push({me: true, t}); stage.react('hop');
    let out = null; const sm = await sampleFn();
    if (sm) {
      const read = [...document.querySelectorAll('.rd .ln.in')].map(n => n.textContent).join('\n').slice(-1400);
      const locked = S.stops.filter(s => !s.done && s.n.kit.type === 'qa').map(s => s.n.kit.options.find(o => o.ok)).filter(Boolean).map(o => o.t);
      if (S.pov && !S.caseDone) locked.push(S.pov.q.options.find(o => o.ok).t);
      const prompt = `${c.persona}\n玩家正在玩城市漫游故事《${S.g.name}》（${S.g.city}）。下面是玩家目前已经读到的故事内容，只能基于这些内容和常识聊天：\n---\n${read || S.g.desc}\n---\n规则：1. 永远保持角色口吻，用中文，50 字以内，口语化，可以带一个小动作描写（用括号）。2. 绝不说出或暗示任何谜题答案，也不剧透后面的情节。3. 如果玩家问答案，就俏皮地拒绝，鼓励他走到现场去看。\n最近对话：\n${S.chat.slice(-6).map(m => (m.me ? '玩家：' : c.n + '：') + m.t).join('\n')}\n请只输出${c.n}的下一句回复。`;
      try { const r = await sm(prompt, {modelTier: 'quick', cache: false}); out = (r && r.text || '').trim().replace(/^["“]|["”]$/g, ''); if (locked.some(a => a && out.includes(a))) out = null; } catch (e) { out = null; }
    }
    if (!out) { await sleep(500); out = c.fb[S.chat.length % c.fb.length]; }
    S.chat.push({me: false, t: out}); await stage.say(out); bubble(log, out, false);
  }
}
function bubble(log, t, me) { const m = h('div', {class: 'msg' + (me ? ' me' : '')}); m.append(t); log.append(m); while (log.children.length > 4) log.firstChild.remove(); log.scrollTop = 1e6; }
function aiOpened(pg) { if (!pg._said) { pg._said = true; const st = S.next(); pg._stage.say(S.chat.length ? '你回来啦。' + (st ? '下一站是' + st.n.name + '，我在那儿等你。' : '') : S.ex.char.open, {react: 'hop'}); if (!S.chat.length) S.chat.push({me: false, t: S.ex.char.open}); } }

/* ---------- finale: your world is the souvenir ---------- */
function finale() {
  DI.set(S.g.name, '完成');
  const el = screen(); const cv = h('canvas', {class: 'world'}); el.append(cv);
  const w = new World(cv, S.fam, {img: S.g.cover, mode: 'final'}); w.trace(S.traceMax, S.traceMax); w.trShow = S.trace; w.start(); el._cleanup = () => w.stop();
  if (S.fam === 'cyber') el.append(h('div', {class: 'scan'}));
  const end = S.ending || S.g.chapters.find(c => c.end);
  const text = end ? end.blocks.filter(b => b.k === 'text').map(b => b.text).join('\n\n') : '';
  const mins = Math.max(1, Math.round((Date.now() - S.t0) / 60000));
  const world = {stardust: '你点亮的星座', paper: '盖满印章的信', survival: '你种回来的花园', cyber: '你点亮的街区'}[S.fam];
  const fin = h('div', {class: 'fin'}); const c = h('div', {class: 'fin__c'});
  c.append(h('div', {class: 'fin__k', text: '通关 · ' + S.g.name + ' · ' + world}), h('div', {class: 'fin__t', text: end ? end.name.replace(/^结局 · /, '') : '完成'}), h('div', {class: 'fin__b', text: text.slice(0, 260) + (text.length > 260 ? '…' : '')}),
    h('div', {class: 'stats'}, h('div', {}, h('b', {text: S.trace + '/' + S.traceMax}), h('span', {text: '点亮'})), h('div', {}, h('b', {text: S.stops.length}), h('span', {text: '站'})), h('div', {}, h('b', {text: S.photos.length}), h('span', {text: '今昔对照'})), h('div', {}, h('b', {text: S.hints}), h('span', {text: '提示'}))));
  if (S.photos.length) { const ps = h('div', {class: 'pair'}); S.photos.slice(0, 2).forEach(p => ps.append(h('div', {}, h('img', {src: p.src}), h('span', {text: p.name.slice(0, 8)})))); c.append(ps); }
  const acts = h('div', {class: 'fin__acts'});
  if (P.mp) acts.append(h('button', {text: '生成分享卡 · 发朋友圈', onclick: shareCard}));
  else acts.append(h('button', {text: '存到相册', onclick: () => toast('（演示）已存到“照片”·今昔对照 ' + S.photos.length + ' 组')}), h('button', {class: 's', text: '添加到主屏幕小组件', onclick: widgetPreview}));
  acts.append(h('button', {class: 's', text: '再走一条线', onclick: () => showHome()}));
  c.append(acts); fin.append(c); el.append(fin);
  chime(true);
}
function shareCard() {
  const w = h('div', {class: 'sheetw'}); const sh = h('div', {class: 'sheet light', style: {textAlign: 'center'}});
  sh.append(h('div', {class: 'sheet__grab'}), h('div', {class: 'sharecard'}, h('img', {src: S.g.cover}), h('div', {}, h('div', {style: {textAlign: 'left'}}, h('b', {text: S.g.name}), '我点亮了 ' + S.trace + ' 处 · ' + S.g.city), h('i'))),
    h('p', {style: {marginTop: '14px'}, text: '不剧透的分享卡：朋友扫码直接从第一站开始'}), h('button', {class: 'sbtn g', text: '保存图片', onclick: () => { w.remove(); toast('（演示）长按图片即可保存'); }}));
  w.append(sh); w.addEventListener('click', e => { if (e.target === w) w.remove(); }); ph().append(w);
}
function widgetPreview() {
  const w = h('div', {class: 'sheetw'}); const sh = h('div', {class: 'sheet', style: {textAlign: 'center'}});
  sh.append(h('div', {class: 'sheet__grab'}), h('h3', {text: '主屏幕小组件'}), h('p', {text: '每天一句“这一天的上海”，和你的世界一起长大'}),
    h('div', {class: 'widget'}, h('img', {src: S.g.card}), h('div', {text: '今天 · ' + S.ex.year + ' 年的这一天\n' + S.g.name})), h('button', {class: 'sbtn', text: '添加小组件', onclick: () => { w.remove(); toast('（演示）已添加'); }}));
  w.append(sh); w.addEventListener('click', e => { if (e.target === w) w.remove(); }); ph().append(w);
}
