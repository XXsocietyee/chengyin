/* ===== All mini-program game types (pages/publish/utils/publish/node-game-catalog.js), each with the
   mini-program's presentation: inline in the story flow, full screen from an entry card, or a centred pop.
   Right / wrong marks are SweetAlert2's animated icons (MIT) — not drawn here. ===== */
const KIT_FULL = ['album', 'shake', 'react', 'countdown', 'predict', 'random', 'stopwatch', 'hidden'];   /* story-kit-card.js KIT_FULLSCREEN_FROM_CARD */
const KIT_POP = ['branch'];
const KIT_LABEL = {album: '相册', qaText: '文字问答', qaPick: '选项问答', qaShot: '拍照打卡', hangman: '逐字猜词', branch: '分支剧情', sort: '排序', match: '连线', classify: '分类', barter: '以物换物',
  estimate: '猜数字', pricePair: '猜图', hidden: '找东西', predict: '预测', random: '翻卡', profile: '角色建档', note: '留言', mixer: '调音台', objectCard: '拍物成卡', bingo: '九宫格',
  steps: '计步挑战', react: '变色就点', shake: '弹球', quiet: '安静挑战', compass: '罗盘指向', shout: '喊一嗓子', countdown: '倒计时', stopwatch: '精准停表', photoCheck: '拍照审核',
  check: 'D20 三档难度', typeIn: '输入挑战', coin: '抛硬币', dice: '掷骰子', scan: '扫码参与', music: '听歌识曲'};
const KIT_GROUPS = [['问答', ['qaPick', 'qaText', 'music', 'hangman', 'branch']], ['推理', ['sort', 'match', 'classify', 'barter']],
  ['互动', ['estimate', 'pricePair', 'hidden', 'predict', 'random', 'profile', 'note', 'mixer', 'objectCard', 'bingo', 'album']],
  ['挑战', ['steps', 'react', 'shake', 'quiet', 'compass', 'shout', 'countdown', 'stopwatch', 'photoCheck', 'qaShot', 'check', 'typeIn']], ['决定', ['coin', 'dice']], ['营销', ['scan']]];
const modeOf = k => KIT_FULL.includes(k) ? 'full' : KIT_POP.includes(k) ? 'pop' : 'inline';
function kitKey(n) { const t = n.kit.type; if (t === 'qa') return n.kit.audio ? 'music' : 'qaPick'; if (t === 'photo') return 'photoCheck'; return t; }

/* ---------- SweetAlert2 icons ---------- */
function mark(ok, size) { const d = h('div', {class: 'gmark'}); d.classList.add('gmark--d'); d.append(ok ? ditherCheck(size || 56) : ditherCross(size || 56)); return d;
  d.innerHTML = ok ? '<div class="swal2-icon swal2-success swal2-icon-show" style="display:flex"><div class="swal2-success-circular-line-left"></div><span class="swal2-success-line-tip"></span><span class="swal2-success-line-long"></span><div class="swal2-success-ring"></div><div class="swal2-success-fix"></div><div class="swal2-success-circular-line-right"></div></div>'
    : '<div class="swal2-icon swal2-error swal2-icon-show" style="display:flex"><span class="swal2-x-mark"><span class="swal2-x-mark-line-left"></span><span class="swal2-x-mark-line-right"></span></span></div>'; return d; }

/* the same SweetAlert2 mark, drawn small exactly where the option's radio circle was */
function markIn(opt, ok) { const i = opt.querySelector('i, .gmark'); const m = mark(ok, 22); m.classList.add('gmark--in'); i ? i.replaceWith(m) : opt.prepend(m); opt.classList.remove('popback'); void opt.offsetWidth; opt.classList.add('popback'); }

/* ---------- demo content (Shanghai, for the 玩法 panel) ---------- */
const PIC = i => S.route[i % S.route.length].img || S.g.cover;
const DEMO = {
  qaPick: () => ({title: '外滩海关大楼顶上的大钟，每到整点会敲响哪首曲子？', options: [{t: '《东方红》', ok: true, fb: '对，1966 年起换成了《东方红》。'}, {t: '《茉莉花》', fb: '不是这首，再听听。'}, {t: '《威斯敏斯特》钟声', fb: '那是 1927 年最初的报时曲。'}]}),
  qaText: () => ({title: '石库门的“石库”指的是门框的什么材料？打一个字。', answers: ['石'], hint: '门框是用条石做的'}),
  music: () => ({title: '这段出自 1937 年《马路天使》的旋律是？', audio: 'assets/audio/quiz-sijige.mp3', options: [{t: '《四季歌》', ok: true, fb: '耳朵很灵！'}, {t: '《夜上海》', fb: '《夜上海》更轻快一些。'}, {t: '《天涯歌女》', fb: '很接近，同一部电影里的另一首。'}]}),
  hangman: () => ({title: '补出这条老马路的名字', word: '霞飞路', given: [0, 2], pool: '霞飞路淮海南京'.split('')}),
  sort: () => ({title: '按年代从早到晚排好', items: ['外滩开埠 1843', '大世界开业 1917', '国际饭店落成 1934', '东方明珠落成 1994']}),
  match: () => ({title: '把老路名和今天的路名连起来', pairs: [['霞飞路', '淮海中路'], ['静安寺路', '南京西路'], ['福煦路', '延安中路'], ['贝当路', '衡山路']]}),
  classify: () => ({title: '这些建筑各是什么风格？', bins: ['石库门', '新古典', '装饰艺术'], items: [['步高里', 0], ['海关大楼', 1], ['国际饭店', 2], ['建业里', 0], ['和平饭店', 2], ['汇丰银行', 1]]}),
  barter: () => ({title: '用手上的东西换到一张老唱片', start: ['一包桂花糕'], goal: '老唱片', offers: [{give: '一包桂花糕', get: '一把旧钥匙', who: '弄堂口的阿婆'}, {give: '一把旧钥匙', get: '一枚邮票', who: '邮政大楼门卫'}, {give: '一枚邮票', get: '老唱片', who: '唱片店老板'}, {give: '一包桂花糕', get: '一张地图', who: '路过的学生'}]}),
  estimate: () => ({title: '国际饭店落成时，它有多少米高？', min: 20, max: 150, unit: '米', answer: 83.8, tiers: [3, 10, 25]}),
  pricePair: () => ({title: '哪一张是这一章写到的地方？', imgs: [0, 1, 2, 3], answer: 0, pics: (() => { const a = [...new Set([...S.route.map(c => c.img), S.g.cover, ...GAMES.filter(g => g !== S.g).map(g => g.cover)].filter(Boolean))]; return a.slice(0, 4); })()}),
  hidden: () => ({title: '在图里找到藏起来的猫', img: 0, target: [.62, .58], r: .09}),
  predict: () => ({title: '明天下午三点，团长会出现在哪条街？', options: ['永嘉路', '襄阳南路', '建国西路'], due: '明天 15:00 公布'}),
  random: () => ({title: '翻一张，完成卡上的任务', cards: ['找一扇蓝色的门，拍下来', '问一位路人：这条路以前叫什么？', '在梧桐下站一分钟，听听风', '找到一块写着年份的门牌']}),
  profile: () => ({title: '给自己建一份档案', fields: [['你的代号', '比如：夜行者'], ['你最想找回的东西', '比如：一封信'], ['你走路快还是慢', '快 / 慢']]}),
  note: () => ({title: '给下一个走到这里的人留一句话', phrases: ['抬头看屋檐', '慢一点走', '右手边有惊喜', '这里的风很好']}),
  mixer: () => ({title: '这首老歌里，哪一轨被静音了？', tracks: ['钢琴', '小号', '鼓', '人声'], muted: 1}),
  objectCard: () => ({title: '拍下一件老物件，做成能转着看的藏品卡'}),
  bingo: () => ({title: '走到一处点亮一格，连成一线就换奖', cells: ['永嘉路', '慎成里', '嘉澜庭', '襄阳南路', '步高里', '建国西路', '陕西南路', '衡山路', '复兴中路'], lit: [0, 1, 4]}),
  album: () => ({title: '翻一翻这一路的旧照片', imgs: [0, 1, 2, 3]}),
  steps: () => ({title: '在这条路上走够 600 步', target: 600}),
  react: () => ({title: '屏幕一变色就点', rounds: 3}),
  shake: () => ({title: '倾斜手机，让球撞到边缘 6 次', hits: 6}),
  quiet: () => ({title: '在弄堂里保持安静 8 秒', secs: 8}),
  compass: () => ({title: '把手机转向黄浦江的方向（东），对准保持 3 秒', target: 90}),
  shout: () => ({title: '对着空旷的江面喊一嗓子，连续喊满 3 秒', secs: 3}),
  countdown: () => ({title: '一盏灯油烧完之前，找到街角的红色邮筒', secs: 45}),
  stopwatch: () => ({title: '心里默数，在第 10 秒停下', target: 10}),
  photoCheck: () => ({title: '拍下一块写着路名的蓝色路牌', req: '画面里要能看清路名'}),
  qaShot: () => ({title: '拍一张“梧桐”', req: '拍到梧桐树或梧桐叶'}),
  check: () => ({title: '翻过这道矮墙？', attr: ['敏捷', 2], dcs: [['简单', 8], ['中等', 12], ['困难', 16]]}),
  typeIn: () => ({title: '30 秒内照着打出这一行', line: '梧桐深处有人家', secs: 30}),
  coin: () => ({title: '抛一次：正面向左，反面向右', heads: '往左拐进弄堂', tails: '往右沿大路走'}),
  dice: () => ({title: '掷到几，就做第几件事', tasks: ['拍一扇门', '数梧桐树', '买一杯咖啡', '找一只猫', '读一块门牌', '听一首歌']}),
  scan: () => ({title: '扫一扫店门口的码，老板会回你一句话', reply: '“欢迎来到 1930 年的永嘉路。”'}),
  branch: () => ({start: 'a', steps: {a: {title: '门楼下的选择', body: '团长在牌楼下停住，回头看你。', opts: [{t: '跟它进弄堂', next: 'b'}, {t: '目送它离开', next: 'c'}]}, b: {title: '弄堂深处', body: '它跳上一户人家的窗台。', end: true, label: '跟进去'}, c: {title: '各自的路', body: '你们在路口分开。', end: true, label: '目送'}}}),
};

/* ---------- presentation ---------- */
function playGame(key, data, title, onDone, host) {
  const mode = modeOf(key);
  if (mode === 'full') return fullShell(key, data, title, onDone);
  if (mode === 'pop') return popShell(key, data, title, onDone);
  return inlineShell(key, data, title, onDone, host);
}
function gameApi(box, onDone, closeFn) {
  let settled = false;
  return {
    ok(msg, result, inPlace) { if (settled) return; settled = true; vibrate([15, 40, 25]); chime(true); ditherWave(box, typeof LAST_PRESS !== 'undefined' ? LAST_PRESS : null);
      const r = h('div', {class: 'gres ok' + (inPlace ? ' gres--quiet' : '')}, inPlace ? null : mark(true), msg ? h('div', {class: 'gres__t', text: msg}) : null, sbtn('继续', () => { closeFn && closeFn(); onDone({ok: true, result: result || msg}); }, 'pri w'));
      box.append(r); setTimeout(() => r.scrollIntoView && r.scrollIntoView({block: 'nearest', behavior: 'smooth'}), 60); },
    bad(msg, inPlace) { vibrate(60); chime(false); ditherWave(box, typeof LAST_PRESS !== 'undefined' ? LAST_PRESS : null, true); const old = box.querySelector('.gres.bad'); old && old.remove();
      const r = h('div', {class: 'gres bad' + (inPlace ? ' gres--quiet' : '')}, inPlace ? null : mark(false), msg ? h('div', {class: 'gres__t', text: msg}) : null); box.append(r); setTimeout(() => r.classList.add('fade'), 2200); setTimeout(() => r.remove(), 2700); },
    done(result) { if (settled) return; settled = true; closeFn && closeFn(); onDone({ok: true, result}); },
  };
}
function inlineShell(key, data, title, onDone, host) {
  const box = h('div', {class: 'gk gk--inline'}, h('div', {class: 'gk__k', text: KIT_LABEL[key] || key}), title ? h('div', {class: 'gk__t', text: title}) : null);
  host.append(box); const api = gameApi(box, onDone); KIT[key](box, data, api); return box;
}
function fullShell(key, data, title, onDone) {
  const el = h('section', {class: 'gfull'}); ph().insertBefore(el, $('.sb', ph()));
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 500); };
  const box = h('div', {class: 'gk gk--full'}, h('div', {class: 'gk__k', text: KIT_LABEL[key]}), title ? h('div', {class: 'gk__t', text: title}) : null);
  el.append(h('div', {class: 'tophd'}, circleBtn('back', close, '退出这个玩法'), h('div', {class: 'tophd__t', text: KIT_LABEL[key]})), box);
  setTimeout(() => el.classList.add('on'), 30);
  const api = gameApi(box, onDone, close); KIT[key](box, data, api); return el;
}
function popShell(key, data, title, onDone) {
  const w = h('div', {class: 'gpopw'}); const box = h('div', {class: 'gk gk--pop'}); w.append(box); ph().insertBefore(w, $('.sb', ph()));
  const close = () => { w.classList.add('out'); setTimeout(() => w.remove(), 350); };
  setTimeout(() => w.classList.add('on'), 30);
  const api = gameApi(box, onDone, close); KIT[key](box, data, api); return w;
}
/* the mini-program's full-screen entry card that sits in the story */
function entryCard(key, title, open) { return h('button', {class: 'gentry', onclick: open}, h('div', {class: 'gentry__i', text: (KIT_LABEL[key] || '').slice(0, 1)}), h('div', {}, h('b', {text: title || KIT_LABEL[key]}), h('span', {text: KIT_LABEL[key] + ' · 全屏玩法'})), icon('chev')); }

/* ---------- kits ---------- */
/* a QR code as a shop would print it: three finder squares, timing rows, an alignment mark and dense modules on
   white with a quiet zone (it encodes nothing; the old checkerboard read as a placeholder) */
function qrCode(seed) { let s0 = 7; for (const ch of String(seed || '')) s0 = (s0 * 31 + ch.charCodeAt(0)) >>> 0; const r = rng(s0), N = 29; let p = '';
  const inF = (x, y) => (x < 8 && y < 8) || (x >= N - 8 && y < 8) || (x < 8 && y >= N - 8);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let on;
    if (inF(x, y)) { const fx = x < 8 ? x : x - (N - 7), fy = y < 8 ? y : y - (N - 7); if (fx > 6 || fy > 6 || fx < 0 || fy < 0) on = false; else { const m = Math.max(Math.abs(fx - 3), Math.abs(fy - 3)); on = m !== 2; } }
    else if (y === 6 || x === 6) on = (x + y) % 2 === 0;
    else if (x >= N - 9 && x <= N - 5 && y >= N - 9 && y <= N - 5) { const m = Math.max(Math.abs(x - (N - 7)), Math.abs(y - (N - 7))); on = m !== 1; }
    else on = r() < .5;
    if (on) p += `M${x} ${y}h1v1h-1z`; }
  const el = h('div', {class: 'scan2__qr qr', role: 'img', 'aria-label': '店门口的二维码'}); el.innerHTML = `<svg viewBox="-2 -2 ${N + 4} ${N + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${N + 4}" height="${N + 4}" rx="1.4" fill="#fff"/><path d="${p}" fill="#111"/></svg>`; return el; }
const btnRow = (...b) => h('div', {class: 'acts'}, ...b);
const KIT = {
  qaPick(box, d, api) { let pick = -1; const go = sbtn('确认', null, 'pri w', true); const fb = h('div');
    const list = optionList(d.options, i => { pick = i; go.disabled = false; });
    go.onclick = () => { const o = d.options[pick], r = list.children[pick]; if (o.ok) { r.classList.add('yes'); markIn(r, true); list.querySelectorAll('.opt').forEach(x => x.disabled = true); go.remove(); api.ok(o.fb, '答对 · ' + o.t, true); } else { r.classList.remove('sel'); r.classList.add('no'); markIn(r, false); go.disabled = true; pick = -1; d.onBad && d.onBad(); api.bad(o.fb, true); } };
    if (d.lead) box.append(h('div', {class: 'sub', text: d.lead})); box.append(list, fb, btnRow(go)); },
  music(box, d, api) { const a = new Audio(d.audio); let on = false; const disc = h('button', {class: 'vinyl', onclick: () => { on = !on; on ? a.play().catch(() => {}) : a.pause(); disc.classList.toggle('spin', on); }}, h('i'));
    a.addEventListener('ended', () => { on = false; disc.classList.remove('spin'); }); box.append(h('div', {class: 'vinyl__w'}, disc, h('span', {text: '点唱片播放'}))); KIT.qaPick(box, d, api); },
  qaText(box, d, api) { const inp = h('input', {class: 'gin', placeholder: '输入答案'}); const go = sbtn('提交', () => { const v = inp.value.trim(); if (!v) return; if (d.answers.some(a => v.includes(a))) { inp.disabled = true; go.remove(); api.ok('答对了：' + v, v); } else api.bad('不对。提示：' + d.hint); }, 'pri w');
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go.click(); }); box.append(inp, btnRow(go)); },
  hangman(box, d, api) { const chars = d.word.split(''), got = chars.map((c, i) => d.given.includes(i) ? c : ''); const slots = h('div', {class: 'hm'}); const pool = h('div', {class: 'hm__pool'});
    const paint = () => { slots.innerHTML = ''; chars.forEach((c, i) => slots.append(h('div', {class: 'hm__s' + (got[i] ? ' on' : ''), text: got[i] || ''}))); };
    d.pool.forEach(c => pool.append(h('button', {class: 'hm__k', text: c, onclick: e => { const i = got.findIndex(x => !x); if (i < 0) return; if (chars[i] === c) { got[i] = c; e.currentTarget.disabled = true; paint(); if (got.every(Boolean)) api.ok('补全了：' + d.word, d.word); } else { e.currentTarget.classList.add('shake2'); api.bad('第 ' + (i + 1) + ' 格不是「' + c + '」'); } }})));
    paint(); box.append(slots, pool); },
  branch(box, d, api) { const step = sid => { const x = d.steps[sid]; box.innerHTML = ''; box.append(h('div', {class: 'gk__k', text: '分支剧情'}), h('div', {class: 'gk__t', text: x.title}), h('p', {class: 'gk__p', text: x.body}));
      if (x.end) { box.append(btnRow(sbtn('就这样', () => api.done('选择 · ' + (x.label || x.title)), 'pri w'))); if (d.onEnd) d.onEnd(x); return; }
      let pick = -1; const go = sbtn('确认', () => step(x.opts[pick].next), 'pri w', true); box.append(optionList(x.opts, i => { pick = i; go.disabled = false; }), btnRow(go)); };
    step(d.start); },
  sort(box, d, api) { const order = d.items.map((t, i) => i).sort(() => Math.random() - .5); const list = h('div', {class: 'srt'});
    const paint = () => { list.innerHTML = ''; order.forEach((ix, p) => { const row = h('div', {class: 'srt__r'}, h('i', {text: p + 1}), h('span', {text: d.items[ix]}), h('div', {class: 'srt__b'}, h('button', {text: '↑', onclick: () => { if (p > 0) { [order[p - 1], order[p]] = [order[p], order[p - 1]]; paint(); } }}), h('button', {text: '↓', onclick: () => { if (p < order.length - 1) { [order[p + 1], order[p]] = [order[p], order[p + 1]]; paint(); } }}))); list.append(row); }); };
    paint(); box.append(list, btnRow(sbtn('确认顺序', () => { const wrong = order.findIndex((ix, p) => ix !== p); if (wrong < 0) api.ok('顺序全对', '排序全对'); else api.bad('第 ' + (wrong + 1) + ' 条的位置不对'); }, 'pri w'))); },
  match(box, d, api) { const right = d.pairs.map((p, i) => i).sort(() => Math.random() - .5); const links = {}; let sel = null;
    const wrap = h('div', {class: 'mt'}); const L = h('div', {class: 'mt__c'}), R = h('div', {class: 'mt__c'}); const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'mt__svg'); wrap.append(L, svg, R);
    const draw = () => { svg.innerHTML = ''; const b = wrap.getBoundingClientRect(), k = b.width / wrap.offsetWidth; Object.entries(links).forEach(([li, ri]) => { const a = L.children[li].getBoundingClientRect(), c = R.children[right.indexOf(+ri)].getBoundingClientRect(); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); const x1 = (a.right - b.left) / k, y1 = (a.top + a.height / 2 - b.top) / k, x2 = (c.left - b.left) / k, y2 = (c.top + c.height / 2 - b.top) / k; p.setAttribute('d', `M${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`); svg.append(p); }); };
    d.pairs.forEach((p, i) => L.append(h('button', {class: 'mt__i', text: p[0], onclick: e => { sel = i; L.querySelectorAll('.mt__i').forEach(x => x.classList.toggle('sel', x === e.currentTarget)); }})));
    right.forEach(ri => R.append(h('button', {class: 'mt__i', text: d.pairs[ri][1], onclick: () => { if (sel == null) return; Object.keys(links).forEach(k => { if (links[k] === ri) delete links[k]; }); links[sel] = ri; L.children[sel].classList.add('done'); sel = null; L.querySelectorAll('.sel').forEach(x => x.classList.remove('sel')); draw(); }})));
    box.append(wrap, btnRow(sbtn('确认连线', () => { if (Object.keys(links).length < d.pairs.length) return api.bad('还有没连上的'); const bad = Object.entries(links).filter(([l, r]) => +l !== +r).length; bad ? api.bad(bad + ' 条连错了') : api.ok('全部连对', '连线全对'); }, 'pri w'))); setTimeout(draw, 50); },
  classify(box, d, api) { const put = {}; let cur = 0; const item = h('div', {class: 'cls__item'}); const bins = h('div', {class: 'cls__bins'});
    const next = () => { if (cur >= d.items.length) { const bad = d.items.filter((it, i) => put[i] !== it[1]).length; return bad ? (api.bad(bad + ' 条放错了'), cur = 0, Object.keys(put).forEach(k => delete put[k]), next()) : api.ok('全部分对', '分类全对'); } item.textContent = d.items[cur][0]; item.classList.remove('in'); void item.offsetWidth; item.classList.add('in'); };
    d.bins.forEach((b, bi) => bins.append(h('button', {class: 'cls__bin', onclick: e => { if (cur >= d.items.length) return; put[cur] = bi; const c = e.currentTarget.querySelector('em'); c.textContent = +c.textContent + 1; cur++; next(); }}, h('b', {text: b}), h('em', {text: '0'}))));
    next(); box.append(item, bins); },
  barter(box, d, api) { let bag = d.start.slice(); const inv = h('div', {class: 'bt__inv'}), offers = h('div', {class: 'bt__off'});
    const paint = () => { inv.innerHTML = ''; bag.forEach(b => inv.append(h('span', {text: b}))); offers.innerHTML = ''; d.offers.forEach(o => { const can = bag.includes(o.give); offers.append(h('button', {class: 'bt__o' + (can ? '' : ' off'), disabled: !can, onclick: () => { bag.splice(bag.indexOf(o.give), 1); bag.push(o.get); paint(); if (o.get === d.goal) api.ok('换到了' + d.goal, '换到 ' + d.goal); }}, h('small', {text: o.who}), o.give + ' → ' + o.get)); }); };
    box.append(h('div', {class: 'sub', text: '目标：' + d.goal}), h('div', {class: 'sh__h', text: '手上'}), inv, h('div', {class: 'sh__h', text: '可以换'}), offers, btnRow(sbtn('重来', () => { bag = d.start.slice(); paint(); }, ''))); paint(); },
  estimate(box, d, api) { const v = h('b', {class: 'est__v', text: Math.round((d.min + d.max) / 2)}); const r = h('input', {type: 'range', min: d.min, max: d.max, value: Math.round((d.min + d.max) / 2), class: 'est__r'}); r.oninput = () => v.textContent = r.value;
    box.append(h('div', {class: 'est'}, v, h('span', {text: d.unit})), r, btnRow(sbtn('就猜这个', () => { const diff = Math.abs(+r.value - d.answer), tier = d.tiers.findIndex(t => diff <= t); r.disabled = true; api.ok((tier === 0 ? '几乎猜中！' : tier === 1 ? '很接近。' : tier === 2 ? '有点远。' : '差得有点多。') + '答案是 ' + d.answer + ' ' + d.unit, '猜 ' + r.value + d.unit); }, 'pri w'))); },
  pricePair(box, d, api) { const g = h('div', {class: 'pp'}); d.imgs.forEach((ix, i) => g.append(h('button', {class: 'pp__i', onclick: e => { if (i === d.answer) { e.currentTarget.classList.add('yes'); api.ok('就是这里', '猜图正确'); } else { e.currentTarget.classList.add('no'); api.bad('不是这一张'); } }}, h('img', {src: d.pics ? d.pics[i % d.pics.length] : PIC(ix), alt: ''})))); box.append(g); },
  hidden(box, d, api) { const img = h('img', {src: PIC(d.img), alt: '', class: 'hd__img'}); const wrap = h('div', {class: 'hd'}, img); let tries = 0;
    wrap.addEventListener('click', e => { const b = wrap.getBoundingClientRect(); const x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height; const ring = h('i', {class: 'hd__ring', style: {left: x * 100 + '%', top: y * 100 + '%'}}); wrap.append(ring);
      if (Math.hypot(x - d.target[0], y - d.target[1]) < d.r) { ring.classList.add('ok'); api.ok('找到了', '找到目标'); } else { tries++; setTimeout(() => ring.remove(), 700); if (tries === 3) api.bad('提示：在画面右半边'); } });
    box.append(wrap, h('div', {class: 'sub c', text: '点图里你觉得藏着的位置'})); },
  predict(box, d, api) { let pick = -1; const go = sbtn('就选它', () => { api.ok('已记下你的预测 · ' + d.due, '预测 · ' + d.options[pick]); }, 'pri w', true); box.append(optionList(d.options.map(t => ({t})), i => { pick = i; go.disabled = false; }), btnRow(go)); },
  random(box, d, api) { const deck = h('div', {class: 'rd2'}); d.cards.slice(0, 3).forEach((t, i) => { const c = h('button', {class: 'rd2__c', style: {'--i': i}}, h('div', {class: 'rd2__f rd2__back'}, h('span', {text: '城印'})), h('div', {class: 'rd2__f rd2__front'}, h('b', {text: '任务'}), h('p', {text: d.cards[Math.floor(Math.random() * d.cards.length)]})));
      c.onclick = () => { if (deck.classList.contains('drawn')) return; deck.classList.add('drawn'); c.classList.add('pick'); setTimeout(() => api.ok('完成卡上的任务后继续', '翻到：' + c.querySelector('p').textContent), 900); }; deck.append(c); }); box.append(deck, h('div', {class: 'sub c', text: '点一张翻开'})); },
  profile(box, d, api) { const ins = d.fields.map(([l, p]) => h('input', {class: 'gin', placeholder: p})); d.fields.forEach(([l], i) => box.append(h('label', {class: 'pf__l', text: l}), ins[i]));
    box.append(btnRow(sbtn('建档', () => { if (ins.some(x => !x.value.trim())) return api.bad('每一项都填一下'); S.profile = ins.map(x => x.value.trim()); api.ok('档案已建好，后面的故事会用到它', '建档 · ' + S.profile[0]); }, 'pri w'))); },
  note(box, d, api) { const ta = h('textarea', {class: 'gin ta', placeholder: '写一句…', maxlength: 60}); const ph2 = h('div', {class: 'phrases'}, d.phrases.map(t => h('button', {text: t, onclick: () => { ta.value = t; }})));
    box.append(ta, ph2, btnRow(sbtn('留下', () => { if (!ta.value.trim()) return api.bad('写一句再留下'); S.notes.push(ta.value.trim()); api.ok('留在了这里，下一个人会看到', '留言'); }, 'pri w'))); },
  mixer(box, d, api) { let ac = null, nodes = []; const freqs = [261.6, 392, 98, 523.3];
    const play = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); nodes.forEach(n => n.stop()); nodes = []; const t = ac.currentTime; d.tracks.forEach((tr, i) => { if (i === d.muted) return; for (let k = 0; k < 8; k++) { const o = ac.createOscillator(), g = ac.createGain(); o.type = ['triangle', 'square', 'sine', 'sawtooth'][i]; o.frequency.value = freqs[i] * (k % 2 ? 1.25 : 1); g.gain.setValueAtTime(0, t + k * .35); g.gain.linearRampToValueAtTime(.04, t + k * .35 + .02); g.gain.exponentialRampToValueAtTime(.001, t + k * .35 + .3); o.connect(g).connect(ac.destination); o.start(t + k * .35); o.stop(t + k * .35 + .32); nodes.push(o); } }); } catch (e) {} };
    const faders = h('div', {class: 'mx'}, d.tracks.map((tr, i) => h('button', {class: 'mx__t', onclick: e => { if (i === d.muted) { e.currentTarget.classList.add('yes'); api.ok('对，' + tr + '被静音了', '听出 ' + tr); } else { e.currentTarget.classList.add('no'); api.bad(tr + '一直在响'); } }}, h('i', {style: {'--h': (30 + i * 17) + '%'}}), h('span', {text: tr}))));
    box.append(btnRow(sbtn('▶ 播放这一段', play, '')), faders); },
  objectCard(box, d, api) { KIT.photoCheck(box, {...d, req: d.req || '拍一件东西，比如一把钥匙、一张旧票', card: true}, api); },
  bingo(box, d, api) { const g = h('div', {class: 'bg'}); d.cells.forEach((c, i) => g.append(h('button', {class: 'bg__c' + (d.lit.includes(i) ? ' on' : ''), text: c, onclick: e => { e.currentTarget.classList.add('on'); const on = [...g.children].map(x => x.classList.contains('on')); const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]; if (lines.some(l => l.every(k => on[k]))) api.ok('连成一线！奖励已放进背包', '九宫格连线'); }}))); box.append(g, h('div', {class: 'sub c', text: '演示：点一格 = 走到那里'})); },
  album(box, d, api) { let i = 0; const img = h('img', {class: 'al__img', src: PIC(d.imgs[0]), alt: ''}); const n = h('div', {class: 'sub c'}); const paint = () => { img.classList.remove('in'); void img.offsetWidth; img.src = PIC(d.imgs[i]); img.classList.add('in'); n.textContent = (i + 1) + ' / ' + d.imgs.length; };
    paint(); box.append(h('div', {class: 'al'}, img), n, btnRow(sbtn('上一张', () => { i = (i + d.imgs.length - 1) % d.imgs.length; paint(); }, ''), sbtn('下一张', () => { i = (i + 1) % d.imgs.length; paint(); if (i === d.imgs.length - 1) setTimeout(() => api.ok('看完了', '翻完相册'), 600); }, 'pri'))); },
  steps(box, d, api) { let n = 0; const ring = h('div', {class: 'ring', style: {'--p': 0}}, h('b', {text: '0'}), h('span', {text: '/ ' + d.target + ' 步'}));
    box.append(ring, h('div', {class: 'sub c', text: '以微信运动 / 健康的步数为准（演示：自动走）'})); const t = setInterval(() => { if (!box.isConnected) return clearInterval(t); n = Math.min(d.target, n + 23 + Math.floor(Math.random() * 10)); ring.style.setProperty('--p', n / d.target); ring.querySelector('b').textContent = n; if (n >= d.target) { clearInterval(t); api.ok('走够了', d.target + ' 步'); } }, 120); },
  react(box, d, api) { const pad = h('button', {class: 'rx', text: '等它变色'}); let state = 'wait', t0 = 0, round = 0, best = 1e9, tm = 0;
    const arm = () => { state = 'wait'; pad.className = 'rx'; pad.textContent = '等它变色…'; tm = setTimeout(() => { state = 'go'; t0 = performance.now(); pad.className = 'rx go'; pad.textContent = '点！'; }, 900 + Math.random() * 1800); };
    pad.onclick = () => { if (state === 'wait') { clearTimeout(tm); api.bad('太早了'); arm(); return; } if (state !== 'go') return; const ms = Math.round(performance.now() - t0); best = Math.min(best, ms); round++; state = 'done'; pad.className = 'rx'; pad.textContent = ms + ' 毫秒'; if (round >= d.rounds) api.ok('最快 ' + best + ' 毫秒', '反应 ' + best + 'ms'); else setTimeout(arm, 900); };
    box.append(pad); arm(); },
  shake(box, d, api) { const W = 320, H = 400; const cv = h('canvas', {class: 'bs', width: W * 2, height: H * 2}); const x = cv.getContext('2d'); x.scale(2, 2); const b = {x: W / 2, y: H / 2, vx: 0, vy: 0}; let hits = 0, last = 0;
    const cnt = h('div', {class: 'sub c', text: '倾斜手机，或点下面的方向键 · 0 / ' + d.hits});
    const loop = () => { if (!cv.isConnected) return; b.vx += GR.x * .6; b.vy += GR.y * .6 + .05; b.vx *= .99; b.vy *= .99; b.x += b.vx; b.y += b.vy; let hit = false;
      if (b.x < 16 || b.x > W - 16) { b.vx *= -.7; b.x = clamp(b.x, 16, W - 16); hit = true; } if (b.y < 16 || b.y > H - 16) { b.vy *= -.7; b.y = clamp(b.y, 16, H - 16); hit = true; }
      if (hit && performance.now() - last > 250 && Math.hypot(b.vx, b.vy) > 1.5) { last = performance.now(); hits++; vibrate(10); cnt.textContent = '撞到边缘 ' + hits + ' / ' + d.hits; if (hits >= d.hits) api.ok('撞够了 ' + d.hits + ' 次', '弹球 ' + hits); }
      x.clearRect(0, 0, W, H); x.strokeStyle = 'rgba(127,127,127,.4)'; x.lineWidth = 2; x.strokeRect(1, 1, W - 2, H - 2); const g = x.createRadialGradient(b.x - 5, b.y - 5, 2, b.x, b.y, 16); g.addColorStop(0, '#fff'); g.addColorStop(1, getComputedStyle(ph()).getPropertyValue('--acc')); x.fillStyle = g; x.beginPath(); x.arc(b.x, b.y, 16, 0, 6.29); x.fill(); requestAnimationFrame(loop); };
    const nudge = (lab, ax, ay) => h('button', {class: 'bs__btn', text: lab, onclick: () => { b.vx += ax * 7; b.vy += ay * 7; vibrate(6); }});
    box.append(cv, cnt, h('div', {class: 'bs__btns'}, nudge('◀', -1, 0), nudge('▲', 0, -1), nudge('▼', 0, 1), nudge('▶', 1, 0))); requestAnimationFrame(loop); },
  quiet(box, d, api) { const ring = h('div', {class: 'ring', style: {'--p': 0}}, h('b', {text: d.secs}), h('span', {text: '秒'})); const meter = h('div', {class: 'lvl'}, h('i')); let t0 = 0, run = false;
    const tick = () => { if (!run || !box.isConnected) return; const lv = .05 + Math.random() * .12; meter.firstChild.style.width = lv * 100 + '%'; const k = (performance.now() - t0) / 1000 / d.secs; ring.style.setProperty('--p', k); ring.querySelector('b').textContent = Math.max(0, Math.ceil(d.secs * (1 - k))); if (k >= 1) { run = false; api.ok('够安静', '安静 ' + d.secs + ' 秒'); } else requestAnimationFrame(tick); };
    box.append(ring, meter, btnRow(sbtn('开始', e => { run = true; t0 = performance.now(); e.currentTarget.remove(); tick(); }, 'pri w')), h('div', {class: 'sub c', text: '需要麦克风；这里模拟环境音'})); },
  compass(box, d, api) { let hd = 200, hold = 0; const dial = h('div', {class: 'cp'}, h('div', {class: 'cp__rose'}, ...['N', 'E', 'S', 'W'].map((t, i) => h('b', {text: t, style: {transform: `rotate(${i * 90}deg) translateY(-104px) rotate(${-i * 90}deg)`}}))), h('i', {class: 'cp__needle'}), h('em', {class: 'cp__tgt'}));
    const deg = h('div', {class: 'sub c'}); let dragX = null;
    dial.addEventListener('pointerdown', e => { dragX = e.clientX; }); addEventListener('pointerup', () => dragX = null);
    dial.addEventListener('pointermove', e => { if (dragX == null) return; hd = (hd + (e.clientX - dragX) * .8 + 360) % 360; dragX = e.clientX; });
    const loop = () => { if (!box.isConnected) return; dial.querySelector('.cp__rose').style.transform = `rotate(${-hd}deg)`; dial.querySelector('.cp__tgt').style.transform = `rotate(${d.target - hd}deg) translateY(-104px)`; const off = Math.abs(((hd - d.target + 540) % 360) - 180); deg.textContent = '朝向 ' + Math.round(hd) + '° · ' + (off < 10 ? '对准了，保持住' : '按住左转 / 右转，或拖动表盘');
      if (off < 10) { hold += 1 / 60; dial.classList.add('on'); if (hold > 3) { api.ok('对准了，就是这个方向', '罗盘对准'); return; } } else { hold = 0; dial.classList.remove('on'); } requestAnimationFrame(loop); };
    let spin = 0; const turnB = (lab, dir) => { const b = h('button', {class: 'cp__btn', 'aria-label': lab, text: dir < 0 ? '◀ 左转' : '右转 ▶'}); const go = () => { spin = dir; }; const st = () => { spin = 0; }; b.addEventListener('pointerdown', go); b.addEventListener('pointerup', st); b.addEventListener('pointerleave', st); b.addEventListener('click', () => { hd = (hd + dir * 15 + 360) % 360; }); return b; };
    const spinLoop = () => { if (!box.isConnected) return; if (spin) hd = (hd + spin * 1.6 + 360) % 360; requestAnimationFrame(spinLoop); }; requestAnimationFrame(spinLoop);
    box.append(dial, deg, h('div', {class: 'cp__btns'}, turnB('向左转', -1), turnB('向右转', 1)), h('button', {class: 'lnk cp__skip', text: '已经看到它了', onclick: () => api.done('已面向')})); requestAnimationFrame(loop); },
  shout(box, d, api) { const meter = h('div', {class: 'lvl big'}, h('i')); let t = 0, held = false; const btn2 = h('button', {class: 'hold', text: '按住喊'});
    btn2.addEventListener('pointerdown', () => { held = true; }); addEventListener('pointerup', () => held = false);
    const loop = () => { if (!box.isConnected) return; const lv = held ? .7 + Math.random() * .3 : Math.random() * .15; meter.firstChild.style.width = lv * 100 + '%'; t = held ? t + 1 / 60 : Math.max(0, t - 2 / 60); btn2.style.setProperty('--p', t / d.secs); if (t >= d.secs) { api.ok('够响！', '喊满 ' + d.secs + ' 秒'); return; } requestAnimationFrame(loop); };
    box.append(meter, btn2, h('div', {class: 'sub c', text: '需要麦克风；这里按住模拟'})); requestAnimationFrame(loop); },
  countdown(box, d, api) { const lamp = h('div', {class: 'cd'}, h('div', {class: 'cd__oil'}), h('b')); const t0 = performance.now();
    const loop = () => { if (!box.isConnected) return; const k = (performance.now() - t0) / 1000 / d.secs; lamp.style.setProperty('--p', 1 - k); lamp.querySelector('b').textContent = Math.max(0, Math.ceil(d.secs * (1 - k))); if (k >= 1) { api.bad('油烧完了，再来一次'); return; } requestAnimationFrame(loop); };
    box.append(lamp, btnRow(sbtn('找到了', () => api.ok('在油烧完前找到了', '倒计时内完成'), 'pri w'))); requestAnimationFrame(loop); },
  stopwatch(box, d, api) { const disp = h('div', {class: 'swt', text: '0.00'}); let t0 = 0, run = false;
    const tick = () => { if (!run) return; const s = (performance.now() - t0) / 1000; disp.textContent = s < 3 ? s.toFixed(2) : '?.??'; disp.classList.toggle('blind', s >= 3); requestAnimationFrame(tick); };
    const b = h('button', {class: 'hold sw__b', text: '开始', onclick: () => { if (!run) { run = true; t0 = performance.now(); b.textContent = '停'; tick(); return; } run = false; const s = (performance.now() - t0) / 1000; disp.textContent = s.toFixed(2); disp.classList.remove('blind'); const diff = Math.abs(s - d.target); diff < .5 ? api.ok('差 ' + diff.toFixed(2) + ' 秒', '停表 ' + s.toFixed(2)) : (api.bad('差了 ' + diff.toFixed(2) + ' 秒'), b.textContent = '再来一次'); }});
    box.append(disp, b, h('div', {class: 'sub c', text: '目标 ' + d.target + ' 秒 · 3 秒后数字会藏起来'})); },
  /* photo stops: the viewfinder is a rounded card that drops in below the top bar, with a margin on each side, OVER
     the story. Owner 12-06: rounded on all corners with room above it; the shutter, 从相册选 and 跳过拍照 sit in a bar at
     the bottom of the page, not inside the viewfinder. Submitting sends the green wash up the whole screen while the photo is checked (reference: 0lgaKo). */
  photoCheck(box, d, api) { let url = null, closed = false; const xst = S && S.g && S.g.xmas && S.stops.find(x => !x.done && x.n.kit && x.n.kit.title === d.title), demo = (xst && xst.n.tree && xst.n.tree.img && xmImg(xst.n.tree.img)) || PIC(S.ci || 0);
    const inp = h('input', {type: 'file', accept: 'image/*', hidden: true}), img = h('img', {src: demo, alt: ''}), tag = h('span', {class: 'pv__tag', text: '取景中'});
    const ttl = box.querySelector('.gk__t'), title = h('div', {class: 'pvpop__ttl', text: ttl ? ttl.textContent : (d.name || '拍一张')}); if (ttl) ttl.remove(); const kk = box.querySelector('.gk__k'); if (kk) kk.remove();
    const xb = h('button', {class: 'pvpop__x', 'aria-label': '先不拍，回到故事', onclick: () => { close(); api.done('已到达（未拍照）'); }}, icon('close'));
    const card = h('div', {class: 'pvpop__card'}, h('div', {class: 'pv'}, img, h('i', {class: 'pv__c'}), tag), title, xb), wrap = h('div', {class: 'pvpop', role: 'dialog', 'aria-label': '拍照'}, card);
    const home = box.parentNode, mark = document.createComment('pv'); if (home) home.insertBefore(mark, box); wrap.append(box); box.classList.add('pvpop__box');   /* the controls live at the bottom of the page, under the viewfinder (owner 12-06) */ ph().insertBefore(wrap, $('.sb', ph()));
    const close = () => { if (closed) return; closed = true; wrap.classList.remove('on'); setTimeout(() => { if (mark.parentNode) { mark.parentNode.insertBefore(box, mark); mark.remove(); } box.classList.remove('pvpop__box'); wrap.remove(); }, 380); };
    requestAnimationFrame(() => { wrap.classList.add('on'); if (typeof spring2 === 'function' && !(typeof RM !== 'undefined' && RM.matches)) spring2({x: 0, y: 0}, {x: 1, y: 1}, 210, 19, q => { card.style.transform = `translateY(${((1 - q.y) * -105).toFixed(1)}%)`; }).then(() => { card.style.transform = ''; }); });
    const view = card.querySelector('.pv');
    const take = h('button', {class: 'pv__shutter', 'aria-label': '拍照', onclick: () => { url = img.src; view.classList.add('taken'); tag.textContent = '已拍下'; vibrate(12); take.hidden = true; pick.hidden = true; go.hidden = false; again.hidden = false; }}, h('i'));
    const go = sbtn('提交', () => verify(), 'pri'); go.hidden = true;
    const again = sbtn('重拍', () => { view.classList.remove('taken'); tag.textContent = '取景中'; img.src = demo; take.hidden = false; pick.hidden = false; go.hidden = true; again.hidden = true; }, ''); again.hidden = true;
    const pick = h('button', {class: 'lnk', text: '从相册选', onclick: () => inp.click()});
    inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; if (!f) return; img.src = URL.createObjectURL(f); take.click(); });
    const xm = S && S.g && S.g.xmas; const verify = async () => { go.disabled = again.disabled = true; await liquidWash(wrap, typeof LAST_PRESS !== 'undefined' ? LAST_PRESS : null, xm ? '收进圣诞卡' : d.card ? '生成藏品卡' : '审核中');
      S.photos.push({src: url, name: d.name || '照片'}); go.hidden = again.hidden = true;
      if (!xm) box.append(h('div', {class: 'aicard'}, h('b', {text: d.card ? 'AI 生成' : 'AI 参考分 ' + (82 + Math.floor(Math.random() * 14))}), h('span', {text: d.card ? '藏品卡由 AI 根据你的照片生成' : '最终以作者审核为准'})));
      api.ok(xm ? '这棵树收好了' : d.card ? '藏品卡已收进背包' : '通过审核，照片收进证据卡', xm ? '已拍下' : d.card ? '拍物成卡' : '已打卡');
      const cont = box.querySelector('.gres.ok .sbtn2'); if (cont) cont.addEventListener('click', close, true); };
    if (d.req) box.append(h('div', {class: 'sub', text: d.req}));
    box.append(inp, h('div', {class: 'pv__bar'}, pick, again, take, go, sbtn('跳过拍照', () => { close(); api.done('已到达（未拍照）'); }, 'lnk2'))); },
  qaShot(box, d, api) { KIT.photoCheck(box, d, api); },
  check(box, d, api) { const die = h('div', {class: 'd20', text: '20'}); box.append(h('div', {class: 'sub', text: '属性加值：' + d.attr[0] + ' +' + d.attr[1]}), die);
    box.append(h('div', {class: 'acts'}, ...d.dcs.map(([n, dc]) => sbtn(n + ' · DC ' + dc, e => { box.querySelectorAll('.acts .sbtn2').forEach(b => b.disabled = true); die.classList.add('roll'); let k = 0; const it = setInterval(() => { die.textContent = 1 + Math.floor(Math.random() * 20); if (++k > 14) { clearInterval(it); die.classList.remove('roll'); const r = 1 + Math.floor(Math.random() * 20), tot = r + d.attr[1]; die.textContent = r; tot >= dc ? api.ok(r + ' + ' + d.attr[1] + ' = ' + tot + ' ≥ ' + dc + '，成功', 'D20 ' + tot) : api.ok(r + ' + ' + d.attr[1] + ' = ' + tot + ' < ' + dc + '，失败了，但故事继续', 'D20 失败'); } }, 60); }, '')))); },
  typeIn(box, d, api) { const inp = h('input', {class: 'gin', placeholder: d.line}); const bar = h('div', {class: 'lvl'}, h('i')); const t0 = performance.now(); let done = false;
    const loop = () => { if (!box.isConnected || done) return; const k = (performance.now() - t0) / 1000 / d.secs; bar.firstChild.style.width = (1 - k) * 100 + '%'; if (k >= 1) { done = true; api.bad('超时了'); return; } requestAnimationFrame(loop); };
    inp.addEventListener('input', () => { if (inp.value === d.line) { done = true; inp.disabled = true; api.ok('一字不差', '输入完成'); } else inp.classList.toggle('err', !d.line.startsWith(inp.value)); });
    box.append(h('div', {class: 'ti__line', text: d.line}), inp, bar); requestAnimationFrame(loop); },
  coin(box, d, api) { const c = h('div', {class: 'coin'}, h('div', {class: 'coin__f', text: '正'}), h('div', {class: 'coin__b', text: '反'}));
    box.append(c, btnRow(sbtn('抛', e => { e.currentTarget.disabled = true; const heads = Math.random() < .5; c.style.setProperty('--end', (heads ? 1800 : 1980) + 'deg'); c.classList.add('flip'); setTimeout(() => api.ok((heads ? '正面：' + d.heads : '反面：' + d.tails), heads ? '正面' : '反面'), 1700); }, 'pri w'))); },
  dice(box, d, api) { const cube = h('div', {class: 'dice'}, ...[1, 2, 3, 4, 5, 6].map(n => h('div', {class: 'dice__f f' + n}, ...Array.from({length: n}, () => h('i'))))); const rots = {1: [0, 0], 2: [0, -90], 3: [0, 180], 4: [0, 90], 5: [-90, 0], 6: [90, 0]};
    box.append(h('div', {class: 'dice__w'}, cube), btnRow(sbtn('掷', e => { e.currentTarget.disabled = true; const n = 1 + Math.floor(Math.random() * 6), [rx, ry] = rots[n]; cube.style.transform = `rotateX(${rx + 720}deg) rotateY(${ry + 720}deg)`; setTimeout(() => api.ok('掷到 ' + n + '：' + d.tasks[n - 1], '骰子 ' + n), 1600); }, 'pri w'))); },
  scan(box, d, api) { const f = h('div', {class: 'scan2'}, h('i', {class: 'scan2__line'}), qrCode(d.title)); box.append(f, btnRow(sbtn('扫一扫', e => { e.currentTarget.disabled = true; f.classList.add('go'); setTimeout(() => api.ok(d.reply, '扫码'), 1500); }, 'pri w'))); },
};

/* ---------- try any game from the side panel, inside the current story ---------- */
function tryGame(key) {
  if (!S) { startGame(GAMES[PICK], true); }
  if (!SCR || !SCR.querySelector('.rd')) { clearLayers(); openChapter(); }
  const t0 = Date.now(); const wait = () => { if (!(SCR && SCR.querySelector('.rd__end')) && Date.now() - t0 < 6000) return setTimeout(wait, 150); go(); }; setTimeout(wait, 100);
  const go = () => {
    const d = DEMO[key](); const title = d.title; const rd = SCR.querySelector('.rd'), inn = rd.querySelector('.rd__in');
    const card = h('div', {class: 'nx gtry'}); const end = inn.querySelector('.rd__end'); inn.insertBefore(card, end);
    const mode = modeOf(key);
    if (mode === 'inline') { inlineShell(key, d, title, r => { card.classList.add('done'); toast('完成：' + (r.result || KIT_LABEL[key])); }, card); }
    else { card.append(entryCard(key, title, () => playGame(key, d, title, r => toast('完成：' + (r.result || '')))));
      if (mode === 'pop' || mode === 'full') setTimeout(() => card.querySelector('.gentry').click(), 400); }
    rd.scrollTo({top: card.offsetTop - 220, behavior: 'smooth'});
  };
}

/* ---------- the story's own stops use the same presentation ---------- */
function playStop(st, cb) {
  const k = st.n.kit, key = kitKey(st.n), title = k.title || st.n.name;
  const card = SCR && SCR.querySelector(`.nx[data-i="${st.i}"]`);
  const data = k.type === 'qa' ? {...k, onBad: () => { S.wrong++; st._missed = true; }}
    : k.type === 'photo' ? {req: k.note || k.req || '', name: st.n.name}
    : {...k, onEnd: x => { const e = S.g.chapters.find(c => c.end && c.name === x.title); if (e) S.ending = e; S.choices.push(x.label || x.title); }};
  let host = null;
  const done = r => { st.done = true; st.result = r.result || '已完成'; S.si = Math.max(S.si, st.i + 1); S.trace++; if (k.type === 'qa' && !st._missed && !st.hintLv) S.right++;
    const fin = () => { card && card._paint && card._paint(); cb(); };
    if (host) { host.style.height = host.offsetHeight + 'px'; void host.offsetHeight; host.classList.add('out'); setTimeout(() => { host.remove(); card && card.classList.remove('playing'); fin(); }, 420); } else fin(); };
  if (modeOf(key) === 'inline' && card) {
    host = h('div', {class: 'nx__play'}); host.addEventListener('click', e => e.stopPropagation()); card.classList.add('playing'); card.after(host);
    inlineShell(key, data, title, done, host);
    if (st.n.pass) host.dataset.pass = st.n.pass;
    setTimeout(() => { const rd = SCR.querySelector('.rd'); if (rd) { const y = host.getBoundingClientRect().top - rd.getBoundingClientRect().top; const fit = rd.getBoundingClientRect().height / rd.clientHeight; rd.scrollTo({top: rd.scrollTop + y / fit - 200, behavior: 'smooth'}); } }, 80);
  } else if (modeOf(key) === 'inline') popShell(key, data, title, done);
  else playGame(key, data, title, done);
}
const _openStop = openStop;
openStop = function (st, after, arrived) {
  if (!arrived) return _openStop(st, after, arrived);
  if (st.done || S._sheetOpen) return; S._sheetOpen = true;
  playStop(st, () => { S._sheetOpen = false; S.resolve && S.resolve(st); after && after(); });
};
challenge = function (v, st, cb) { v.close(); S._sheetOpen = true; playStop(st, cb); };

/* a correct answer collapses the game: after the colour flash, only the kicker, the right answer (or the result) and
   one sentence stay; the card shrinks to fit (height glides) */
const _gameApiWon = gameApi;
gameApi = function (box, onDone, closeFn) { const api = _gameApiWon(box, onDone, closeFn), ok0 = api.ok;
  api.ok = (msg, result, inPlace) => { ok0(msg, result, inPlace); if (box.classList.contains('gk--full')) return;
    setTimeout(() => { if (!box.isConnected) return; const collapse = () => { if (!box.querySelector('.opt.yes')) { const a = h('div', {class: 'gk-won__a', text: String(result || '完成').replace(/^答对 · /, '')}); const k = box.querySelector('.gk__k'); k ? k.after(a) : box.prepend(a); } box.classList.add('gk-won'); };
      box.classList.add('gk-flash'); typeof morphH === 'function' && !(typeof RM !== 'undefined' && RM.matches) ? morphH(box, collapse) : collapse(); }, 750); };
  return api; };

/* variety at the real stops, from what the route already knows (no new content): the first quiz stop of each chapter
   opens with a compass step — turn to face this place, using the route's real bearing — and photo stops alternate
   between a photo check-in and 拍物成卡 */
const _kitKeyVar = kitKey;
kitKey = function (n) { const k = _kitKeyVar(n); if (k === 'photoCheck' && S) { const st = S.stops.find(x => x.n === n); const photos = S.stops.filter(x => x.n.kit.type === 'photo'); if (st && photos.indexOf(st) % 2 === 1) return 'objectCard'; } return k; };
const _playStopVar = playStop;
playStop = function (st, cb) {
  const firstQa = S.stops.find(x => x.ci === st.ci && x.n.kit.type === 'qa');
  if (firstQa !== st || st._faced || modeOf(kitKey(st.n)) !== 'inline') return _playStopVar(st, cb);
  const card = SCR && SCR.querySelector(`.nx[data-i="${st.i}"]`); if (!card) return _playStopVar(st, cb);
  let bearing = 90; try { const L = cityLayout(S.g), a = routePos(L, routeDist(L, Math.max(0, st.i))), b = L.stopPts[Math.min(st.i + 1, L.stopPts.length - 1)]; bearing = Math.round(((Math.atan2(b.x - a.x, -(b.y - a.y)) * 180 / Math.PI) + 360) % 360); } catch (e) {}
  const host = h('div', {class: 'nx__play'}); card.after(host); card.classList.add('playing');
  inlineShell('compass', {target: bearing}, '先找到它：转身面向「' + st.n.name.slice(0, 12) + '」', () => { st._faced = true; host.classList.add('out'); setTimeout(() => { host.remove(); _playStopVar(st, cb); }, 420); }, host);
};
