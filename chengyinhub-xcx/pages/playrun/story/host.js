// 故事页这一侧：总控（run-stage）说到哪一场了，这里定那一页什么时候倒、什么时候立、骰子和支线放在哪一段。
// 不发请求、不算规则、不碰微信。createHost({ set, page })
//   set(patch)  写进页面的 dice.*
//   page.tell(name, payload)  跟总控说话          page.lay()     开局完了，轮到正文（第一次）
//   page.up()    掷骰的画面在屏上了               page.stuck(do) 开局还没出来就卡住了，do 是那条提示上的按钮
//   page.restart() 换了一局，从开局重新走
//   page.paras() page.prior() 现在铺着的正文、前几章 [{ id, items }]   page.chapterId()
//   page.rise()  接下来立起来的是新的一页：标题先到
//   page.tale({ over, replace, lines, stand, shown })  讲结局（over：走完重进，从最后一屏、护照退回来的，正文还没铺过），要铺了叫 stand，铺好了叫 shown：replace 只留原来的图；lines 是最后一屏放不下、要先读的几段   page.ending() 主题名、收尾那几样
//                                 page.finish()  打开原来的记录面板
//   page.after()  结局讲完、点了收下；page.after('map')  路线图走完了；page.after('passport')  护照演完了。接着去哪在 pages/play/utils/play-order.js
//   page.look() 主题   page.kid(sel) 页面上的组件，不给 sel 就是总控，没有是 null   page.pill(min) 听读收成小圆、展开   page.playing() 正文里正开着小游戏
//   page.who()   { user, topic }，本机的笔迹按它分开存；没登录、换了人是 null
//   page.way(wait) 章底下一章的名字   page.next(from) 进下一章   page.miss(run) page.tellMiss(name) 还差哪一站，都在 way.js
//   page.home(said, cb)  支线那句写好了：把故事停到那一块，量出它在屏幕上哪里 → cb({x,y,w})       page.still()  减弱动态开着
//   page.sideFrom(cb)  支线那几行现在在屏幕上哪里 → cb([…])，进题过场从这些字里长出来   page.asks() 这条路上有几站是有对错的题   page.walked() 眼前这一章的站都走完了
//   page.heard({ k, lit, ms })  正文里哪一句声音、哪个念头开始出了
//   page.hud()   刚做完、服务器还没回话的那一站：{ id, sum 走过几站, near 离再下一站多远 }，顶上先照它写；没有是 null
//   page.tilt()  重新听手机倾斜                    page.off()     这个主题这一局不掷了
//   其余 page.share save login update leave hint toast：玩家点了哪个就叫哪个
//   page.again(这一局) 再开一局，回成没成；page.why() 没成的原因；page.visit(state) 这一场换到普通页面演
const { createAgain } = require('./again.js');
const place = require('./place.js');
const die = require('../components/story-die/model.js');
const { headOf } = require('./ending-text.js');
const { createInkMemory } = require('./ink-memory.js');
const { loadFonts } = require('../core/fonts.js');
const { createQuake } = require('../core/quake.js');
const { pillRest } = require('./page-edges.js');
const hand = require('./hand.js');

const DOWN = ['open', 'points', 'duel'];          // 那一页倒成地面
const VEIL = ['ending', 'map', 'passport', 'book', 'pet'];           // 那一页先收起
const READ = ['story', 'read', 'off'];            // 玩家在读
const LOOK_MS = 240;                              // 隔这么久看一眼宠物在不在说话

function createHost({ set, page }) {
  let dead = false, openT = 0;
  const shaker = createQuake((quake) => set({ quake }));
  let run = null, ball = false, scene = 'boot', step = '', opening = '', side = 'idle', down = false, ready = false, n = 0, told = false, asking = false, sent = '{}', touched = 0;
  let wrote = {};   // 这次打开写过的：站号 → 几句。服务器那份还没来、本机存不下的时候也有
  let bow = '';   // 最后一掷收场时后面接的那一样到哪一步了，见 run-stage/engine/flow.js 的 bow
  let taleing = false;   // 结局还在铺：这时候点的都不算，不然正文还停在旧的那一页就往下走了
  let veil = false, hold = false, holdT = 0, out = false;   // 支线的题开着，故事收起 | 那句话还在往回飞，正文里的先不出 | 支线那几行已经飞成题了，正文里的先空着
  const ink = createInkMemory(page.who), look = page.look ? page.look() : 'stardust', kid = (id) => !dead && page.kid && page.kid(id);
  const swipe = hand.createSwipe(hand.wide), rest = pillRest((min) => { if (kid()) page.pill(min); });
  let font = '', kai = '', spoke = '', watch = 0;
  // 手写字体装好了才把名字给页面：回声、支线、进题的过场照这个名字画
  loadFonts(look).then((list) => { font = list.includes('CyMaShan') ? 'CyMaShan' : ''; kai = list.includes('CyWenKai') ? 'CyWenKai' : ''; if (kid() && run) set({ font, kai }); });

  const canReview = () => scene === 'read' && step === 'over' && run && run.phase === 'DONE' && run.end && run.end.final;
  function paint() {
    if (dead) return;
    if (!run || !run.enabled) { set({ mid: null, side: null, past: null, end: null, echo: null, way: null, walked: '', sum: 0, near: null }); return; }
    const paras = page.paras(), prior = page.prior(), inks = Object.assign({}, wrote, ink.all(run)), asks = page.asks ? page.asks() : 0, last = place.inksOf(run, inks), sig = JSON.stringify(last);
    if (sig !== sent) { sent = sig; set({ 'page.ending.inks': last }); }
    const at = place.midAt(run, paras, page.chapterId(), page.spot());
    if (run.canRoll === 'mid') page.spot(at);   // 掷完还在这里
    const draw = (kind, text) => {
      const d = die.fromRun(run, { kind, text });
      if (kind === 'end' && d && canReview()) return { ...d, review: true };
      if (d && d.state === 'opening' && opening !== kind) return { ...d, state: 'idle' };   // 还没答要不要重掷就回来了：那颗要在，点了接着问
      return d && opening === kind ? { ...d, state: 'opening', die: null, miss: '' } : d;
    };
    const mid = at < 0 ? null : draw('mid', paras[at].kind === 'text' ? paras[at].text : place.leadOf(run, prior));
    if (mid && paras[at].kind !== 'text') mid.lone = true;   // 跟过来的那句挂在不是正文的一段后面：左右边自己让
    // 掷完已经读到后面的章：骰子和支线留在前几章里原来那一段
    const old = at < 0 ? place.pastAt(run, prior, page.spot()) : null, was = old && draw('mid', old.item.kind === 'text' ? old.item.text : '');
    const won = [mid, was].some((d) => !!d && d.state === 'done') && run.mid.ok;
    const own = won && run.side ? Object.assign(place.sideOf(run, side, inks, asks), hold ? { hold } : null, out ? { out } : null) : null;
    const echo = {};
    prior.reduce((a, c) => a.concat(c.items || []), paras).forEach((x) => { if (x.kind === 'stopdone') echo[x.nodeId] = place.echoOf(run, x, inks, asks); });
    const early = page.miss && page.miss(run), hud = page.hud && page.hud();
    set({ font, kai, sum: hud && hud.sum || 0, near: hud && hud.near || null, walked: page.walked && page.walked() ? '本章走完' : '', way: (page.way && page.way(!!mid && mid.state !== 'done')) || null, mid: mid && { at, d: mid }, side: mid && own ? { at, d: own } : null, past: was && { c: old.c, k: old.k, d: was, side: own }, end: draw('end', '') || (early ? { kind: 'end', text: '', ask: '', state: opening === 'end' ? 'opening' : 'idle', die: null, miss: '', early } : null), echo });
  }

  /** 宠物的话太长、压到听读那颗了：听读先让开，说完再回来（网页 stage.js:125） */
  function listen() {
    clearTimeout(watch);
    if (dead) return;
    if (scene !== 'story' || !kid()) { spoke = ''; set({ tall: false }); return; }
    const pet = kid().selectComponent && kid().selectComponent('#pet'), line = (pet && pet.data.line) || '', pill = kid('#walkPill');
    if (line + !!pill !== spoke) { spoke = line + !!pill; hand.covers(pet, pill).then((tall) => { if (kid() && line + !!pill === spoke) set({ tall }); }); }
    watch = setTimeout(listen, LOOK_MS);
  }
  const fall = (dir) => { n += 1; set({ fall: `${dir}#${n}` }); };

  function view(v) {
    if (dead) return;
    const was = scene, balled = ball;
    scene = v.scene;
    if (scene !== 'quiz') asking = false;
    if (scene !== 'read') taleing = false;
    if (scene !== 'quiz' || v.step === 'leave' || v.step === 'back') fold(false);
    if (scene !== 'quiz' || v.step === 'leave') out = false;
    const said = (at, now) => at === 'ending' && now === 'solo' && !!run && (run.echo || []).length > 0;   // 单写那句话的时候顶栏收着，写完淡回来
    if (scene !== 'quiz' && scene !== 'story' && (was !== scene || step !== v.step)) set({ fold: said(scene, v.step) ? 'in' : said(was, step) ? 'out' : '' });
    step = v.step;
    // 合上护照回到正文时才还原返回钮。回票夹仍由原来的退场接手。
    if (was === 'passport' && scene === 'read' && step === 'over') set({ gone: false });
    ball = scene === 'ball' || (scene === 'quiz' && step === 'ball');
    if (balled && !ball) set({ quiet: false });
    if (scene === 'boot') { if (v.notice && v.notice.do && !ready) page.stuck(v.notice.do); return; }
    page.up();
    opening = scene === 'duel' ? v.kind : '';
    const last = scene === 'duel' && step === 'leave' && v.kind === 'end' && !!(run && run.end && run.end.final);   // 最后一掷收场，后面是结局：旧的那一页不再立起来
    if (scene === 'duel' && v.kind === 'end' && !step) page.tell('tale-early');   // 这一页会在骰子底下先铺结局
    const next = last && v.tale || '';
    if (next === 'wait' && !told) {   // 骰子还在屏上，故事页就在底下把结局铺好，铺好了才收场。铺的时候是藏着的
      told = taleing = true; down = false; bow = next;
      set({ fall: '', veil: true });
      page.tale({ over: false, stand: () => { taleing = false; }, shown: () => page.tell('tale-laid'), replace: !!run.ending.replace, lines: headOf(run, page.ending(), { pet: run.pet }) });
    }
    if (next === 'text' && bow === 'wait') { page.rise(); fall('up'); }
    bow = next;
    const flat = DOWN.includes(scene) && (step !== 'leave' || last && (!next || next === 'ink'));
    if (flat && !down && ready) { down = true; fall('down'); }   // 开局时故事页还没露过，没有哪一页可倒
    const first = !ready && !flat;
    const tale = scene === 'read' && !told, up = !flat && down;
    if (first) { ready = true; page.lay(); }
    if (up) { down = false; if (VEIL.includes(scene)) set({ fall: '' }); else if (!tale) fall('up'); }
    set({ veil: veil || VEIL.includes(scene) || (tale && !up) || next === 'wait' || next === 'last', lock: !READ.includes(scene) && !(scene === 'quiz' && step === 'leave'), scene });   // 题淡掉就能点、能滚，不等成品图飞完
    paint();
    if (balled && !ball) page.tilt();
    listen();
    if (tale) { told = taleing = true; page.tale({ over: step === 'over', stand: () => { taleing = false; if (up) { page.rise(); fall('up'); } }, shown: up ? null : () => set({ veil: false }),   // 结局那一章铺好了才立起来、才露出来，不先露出旧的一页
      replace: !!run.ending.replace, lines: headOf(run, page.ending(), { pet: run.pet }) }); }
  }

  const again = createAgain(page, (state) => { const book = kid() && kid().selectComponent && kid().selectComponent('#run-passport'); if (book && book.waiting) book.waiting('again', state); });
  const PAGE = {
    visit: (p) => page.visit(p.state),
    'die-idle': () => { opening = ''; paint(); },
    off: () => page.off(),
    kitaction: (p) => page.quiz('kitaction', p),
    'question-done': (p) => { ink.put(run, p.stop, p.stop && wrote[p.stop] || p.said); if (p.stop) page.quiz('done', p); else { land(p); closed(p); } paint(); },
    written: (p) => { if (!asking && scene === 'quiz') { ink.put(run, 0, p.said); paint(); page.home(p.said, (home) => { if (scene === 'quiz' && !asking) page.tell('question-update', { home }); }); } },
    'question-closed': (p) => (p.stop ? page.quiz('close', p) : closed(p)),
    'question-fallback': (p) => (p.stop ? page.quiz('fallback', p) : closed(p)),
    ink: () => { if (asking) page.quiz('ink'); else if (scene === 'quiz') { out = true; fold(true); set({ veil }); paint(); } },   // 过场第一帧画好了：那几行同一拍收掉，别的淡出
    read: (p) => { if (asking) page.quiz('read', p); },
    up: () => { if (asking) page.quiz('up'); else if (scene === 'quiz') { fold(true); set({ veil }); } },
    fallback: () => (asking ? page.quiz('fallback') : page.tell('question-close')),
    quiet: (p) => set({ quiet: !!p.on }),
    shake: () => { if (scene === 'story' && !asking && !page.still()) shaker.go(); },
    drift: () => {},   // 那句话往故事里走：故事页等结局铺好了再露（view 里的 shown）
    share: (p) => page.share(p.path),
    save: (p) => page.save(p.path),
    'share-failed': () => page.toast('没画好，再试一次'),
    again: () => again(run),
    record: () => page.finish(),
    'tale-done': () => page.after(),
    'map-done': () => page.after('map'),
    'passport-done': () => page.after('passport'),
    'pet.hint': () => page.hint(),
    hint: () => (asking ? page.quiz('hint') : page.hint()),
    login: () => page.login(),
    update: () => page.update(),
    leave: () => page.leave(),
  };
  /** 支线的题画出来了，正文和顶栏淡掉；关掉、飞回来的时候淡回来（网页 kit/core.js open、done、leave） */
  function fold(on) { if (veil === on) return; veil = on; set({ fold: on ? 'in' : 'out' }); }
  /** 飞着的是那张成品图，到了才换成正文里的字。没有图、减弱动态就不飞 */
  function land(p) {
    clearTimeout(holdT); hold = !!p.image && !page.still();
    if (hold) holdT = setTimeout(() => { hold = false; paint(); }, 560);
  }
  function closed({ stop }) { if (stop === 0 && side === 'opening') { side = 'idle'; paint(); } }

  return {
    free() {
      dead = true;
      clearTimeout(watch); clearTimeout(holdT); clearTimeout(openT);
      rest.free(); shaker.free(); swipe.drop();
      run = null; wrote = {}; side = 'idle';
    },
    view,
    run(next) {
      if (run && next && run.sessionId && next.sessionId && run.sessionId !== next.sessionId) { ready = told = down = taleing = false; bow = ''; wrote = {}; run = next; set({ fall: '' }); page.restart(); }   // 别的手机又开了一局：从开局重新走，不留在故事页
      run = next; paint();
    },
    page(type, payload) { if (!dead && Object.prototype.hasOwnProperty.call(PAGE, type)) PAGE[type](payload || {}); },
    paint,
    /** 主线的一站是第几站：现在该去的，或者走过的。这一份状态里没有就是 0 */
    stopOf(nodeId) {
      if (!run || !run.enabled) return 0;
      if (String(run.road.nodeId) === String(nodeId) && run.road.now) return run.road.now;
      const a = run.answers.find((x) => String(x.nodeId) === String(nodeId));
      return a ? a.stop : 0;
    },
    quiz(p) { asking = true; page.tell('question', p); },
    /** 骰子、支线、下一章这几个组件要做的事 */
    act(type, payload) {
      if (dead) return;
      if (type === 'book') { if (canReview()) page.tell('book'); return; }
      const p = payload || {};
      if (type === 'far') { set({ far: !!p.on }); return; }
      if (type === 'next') { page.next(p.from); return; }
      if (type === 'heard') { page.heard(p); return; }
      const early = type === 'open-roll' && p.kind === 'end' && page.miss && page.miss(run);
      if (early) { opening = 'end'; paint(); page.tellMiss(early); clearTimeout(openT); openT = setTimeout(() => { opening = ''; paint(); }, 60); return; }   // 骰子只认 opening → idle 才放开
      if (type === 'open-roll') { opening = p.kind; paint(); page.tell('open-roll', p); }
      if (type === 'mid-seen') page.tell('mid-seen');
      if (type === 'item') page.tell('act', { op: 'item', args: p });
      if (type === 'heal-open') page.tell('heal');
      if (type === 'written') { ink.put(run, p.stop, p.said); wrote[p.stop] = p.said; paint(); }   // 题还盖着，故事底下先摆成写过的那一句
      if (type === 'open-question') { side = 'opening'; paint(); const go = (from) => { if (!dead && side === 'opening') page.tell('question', from && from.length ? { stop: 0, from } : { stop: 0 }); }; if (page.sideFrom) page.sideFrom(go); else go(); }
    },
    wait: () => taleing,
    /** 章末那一下点在结局章上：讲完了，轮到最后一屏；从护照回来的再点，就再看护照 */
    tail() {
      if (scene !== 'read') return false;
      page.tell(step === 'over' ? 'memento' : 'ending-bottom');
      return true;
    },
    /** 正文滚到哪了 */
    scroll(y) { if (scene === 'quiz') rest.at(y); else rest.scroll(y); },   // 题盖着的时候是自己在底下挪位置
    /** 手指按下、抬起。pane 是哪一面收到的：story 正文，pet 总控那一层 */
    hand(e, pane) {
      if (e.type === 'touchstart') touched = Date.now();
      const pm = scene === 'pet' && kid() && kid().selectComponent('#run-pet-mode');
      if (scene !== pane || (e.touches || []).length > 1) { swipe.drop(); return; }
      if (e.type === 'touchstart') { if ((pane === 'story' && page.playing()) || (pm && (pm.data.face === 'play' || (pm.touch && pm.touch.on)))) swipe.drop(); else swipe.down(e); return; }
      const to = swipe.up(e);
      if (pane === 'story' && to === 'left') page.tell('pet-open');
      if (pm && to === 'right') page.petClose();
    },
    /** 掷完结尾以前，原来的通关先别出来 */
    holds: () => !run || run.phase !== 'DONE' || scene !== 'off',
    /** 正文已经铺着了（换成按钮版以后又拿到了骰子） */
    laid() { ready = true; },
    /** 手指最后一次按下是什么时候 */
    touched: () => touched,
    showing: () => scene !== 'boot',
    ready: () => ready,
    /** 写的那句后面接的结局，正文行里铺 */
    after: (nodeId) => (run && run.enabled ? place.endOf(run, nodeId, Object.assign({}, wrote, ink.all(run))) : []),
    resumeAt: () => place.resumeAt(run),
  };
}

module.exports = { createHost };
