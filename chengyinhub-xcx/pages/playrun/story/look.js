// 掷骰这一局里故事页的样子：后面那层底图、正文两头、那一页倒下和立起时跟着动的几样。页面只叫这几下：
//   laid()     正文铺好了      view()  总控换了一场
//   fall(v)    那一页要倒（down#n）、要立（up#n）、直接还原（空）
//   rise()     立起来的是新的一页（开局的第一章、结局）：标题先到，正文过一会儿才写
//   top()      头顶那一条的平均色，底图还没画好是 null（顶栏淡影用，见 utils/dice-bar.js）
//   free()     离开页面
const ground = require('./ground.js');
const { createBackdrop } = require('./backdrop.js');
const { createAir } = require('./air.js');
const { createBank } = require('./bank.js'), BACK = createBank(4), AIR = createBank(3);   // 跨页留着
const { edges } = require('./page-edges.js');
const CARD = require('../components/story-next/look.js');
const { skin } = require('../skins/index.js');
const standard = require('../components/run-pet/body.js').bezier(.4, 0, .2, 1); // --cy-ease-standard

const TILT = 560;       // 倒下去多久，同 page-fall.js 的 DOWN
const LAND = 0.58;      // 末世倒到这里落地
const TITLE = 280;      // 标题到了以后多久写正文
const RISE = 2600;      // 这么久以内章首入场不再从黑里浮出来
const PET_LOW = 26;     // 宠物落回屏底时离底多少，同 play/utils/dice-pet.js 的 LOW
const AGAIN = [80, 700, 1700, 3400];   // 控件自己会晚到，多量几次
const TOPS = ['.fx-story__compass', '.theme-story-hud', '.fx-story__acts', '.net-bar', '.play-timebar', '.dice-lost'];   // 后三样是顶栏下面的提示条：正文从它下面开始

// 量完正文才量宠物。任何一步没有回话，free 都能断开页面。
function readEdges(job) { return r => job.read?.(r); }
function readPet(job, r) { return p => job.put?.(r || [], p || []); }

function createLook({ world, page }) {
  // 正文只挂一层 story-air，Skyline 也用渐隐节点收边，不需要另一层的云带裁图。
  const air = createAir({ world, page, bank: AIR });
  const back = createBackdrop({ world, page, ground, then: air.sync, bank: BACK });
  let timers = [], again = [], flat = false, dead = false;
  const sq = ['paper', 'cyber'].includes(page.data.dice.look) ? 3 : CARD.RAD[page.data.dice.look] || 19;
  page._diceSet({ bg: skin(page.data.dice.look, page.data.dice.pal).bg, card: `${CARD.vars(CARD.tint(page.data.dice.look, page.data.dice.pal))};--nr:${sq}px;--ng:${sq > 9 ? 22 : Math.min(5, sq)}px` });   // 大地图底下那张卡，和下一站那张同一身料子
  const later = (list, fn, ms) => list.push(setTimeout(fn, ms));
  const still = () => !!page.data.reducedMotion;
  /* 雨和雪照网页的密度。页面换天气、重读时自己会来取（play-look.js），这里只换眼前这一批 */
  page._diceDots = (kind) => ground.dots(world, kind);
  if (['pour', 'rain', 'snow'].includes(page.data.wfxKind)) page.setData({ wfxDots: page._diceDots(page.data.wfxKind) }, () => { if (page._skyDots) page._skyDots(); });

  // 正文暂时被整页盖住，角宠撤下不能把原来的读点挤出滚动范围。
  const covered = () => !page.data.sky && (page.data.themeBackpackOpen || ['pet', 'book', 'ball'].includes(page.data.dice.scene));
  let pending, foot, scrollTimer;
  // WebView 的原生 animated 没有曲线参数。用同一个起点按经过的时间取值，避免逐帧取整累积误差。
  function scrollTold(box, from, top, last, ms) {
    const to = Math.min(top, box.scrollHeight - box.height), start = Date.now();
    if (!(to > from)) return;
    const step = () => {
      const d = page.data;
      if (dead || page._themeHidden || page._storyTouching || last.touch !== page._storyTouchAt ||
          page._quizLast !== last || !last.current() || !d.chapterFull || d.dice.scene !== 'story' ||
          d.dice.lock || d.storyMap || d.themeBackpackOpen || page._chapterReadCursor) return;
      const t = still() ? 1 : (Date.now() - start) / ms;
      page._storyTo(box.node, { top: Math.round(from + (to - from) * standard(t)), animated: false });
      if (t < 1) scrollTimer = setTimeout(step, 16);
    };
    step();
  }
  // 回执已经把正在读的选择变成完成站。弹球退下前换好，普通续写仍在露出后接。
  function replacing() {
    const d = page.data;
    if (d.sky || !d.chapterFull || page._chapterReadCursor || page._shownChapterId !== String(d.chapter?.id)) return false;
    return d.chapterParas.some(p => p.told && p.kind !== 'stopdone' && d.nodes.some(n =>
      n.done && !n.locked && String(n.chapterId) === page._shownChapterId && String(n.nodeId) === String(p.nodeId)));
  }
  function defer(replace) {
    const d = page.data, id = d.chapter?.id;
    pending = null;
    if (replace && d.dice.scene === 'ball' && !d.themeBackpackOpen) return false;
    if (!covered() || !d.chapterFull || !d.chapterParas.length || page._chapterReadCursor ||
        page._shownChapterId !== String(id)) return false;
    pending = { id, run: page._routeState?.sessionId };
    return true;
  }
  function view() {
    if (covered()) foot = page.data.dice.edge;
    remeasure();
    const job = pending;
    if (!job || covered() || page.data.dice.scene !== 'story') return;
    // 先露出原文，再按最新进度接下去。期间重进、换章或已有更新就作废。
    wx.nextTick(() => {
      if (dead || page._playDisposed || pending !== job || covered() || page.data.dice.scene !== 'story') return;
      pending = null;
      if (page.data.chapterFull && page.data.chapter?.id === job.id && page._routeState?.sessionId === job.run &&
          !page._chapterReadCursor) page.openChapterFull(true);
    });
  }

  /* ---------- 正文两头 ---------- */
  function put(rects, pet) {
    if (dead) return;
    const d = page.data, box = rects[0];
    if (!box || !box.height || !d.dice.on) return;
    const big = d.navMap && !(d.playKit && d.playKit.kit);   // 小地图展开时网页也不算它
    const pill = !!(d.walkPill && d.walkPill.voice && d.themeBgmOn && !(d.playKit && d.playKit.show));
    // 宠物会坐到章名旁边，往下读才回到屏底：底下只按它落回屏底时的高度留，不然多垫出一整屏空白
    const shown = pet.filter((r) => r && r.width > 0 && r.height > 0);
    // 续玩首帧角宠没挂时，不能把原来的垫底压成 47px，等读点定住再按实测收。
    if (!d.sky && d.enterIn?.short && !d.dice.floor && !shown.length && !d.dice.edge) return;
    const off = shown.length ? box.top + box.height - PET_LOW - Math.max(...shown.map((r) => r.bottom)) : 0;
    const drop = off > PET_LOW ? off : 0;   // 已经在屏底、只差几像素的，照量到的
    const floating = d.modern && !d.sky && !big && box.width && d.chrome?.contentTop != null
    const e = edges({ page: box, tops: rects.slice(big || floating ? 2 : 1), bottoms: shown.map((r) => Object.assign({}, r, { top: r.top + drop, bottom: r.bottom + drop })), pill });
    // 左上 dc-mini 晚于正文挂上，先留同样的 115.38rpx，提示条更高时仍按实测。
    if (floating)
      e.top = Math.max(e.top, Math.round(d.chrome.contentTop + box.width * 115.38 / 750 + 3));
    if (covered()) foot = d.dice.edge;
    else if (d.sky || d.dice.scene !== 'story' || shown.length) foot = null;
    if (foot) e.bottom = foot.bottom;
    air.ends(d.dice.scene === 'story' ? { top: e.top, bottom: 0 } : e);   // 故事页底下只淡一小条；正文垫多高照旧按宠物算
    page._diceSet({ edge: { top: e.top, bottom: e.bottom } }); follow();   // WebView 由 index.wxss 的 is-edge 抠，Skyline 由 story-veil 盖
  }
  /** Skyline 盖两头的纸跟着正文滚；页面的共享变量量过一次才有 */
  function follow() {
    if (!page._sky || !page._skyTop) return;
    page.selectAllComponents('.dice-veil').forEach((v) => { if (v.follow) v.follow({ top: page._skyTop, gx: page._skyGx, gy: page._skyGy }); });
  }
  function measure() {
    if (dead || page._playDisposed || !page.data.chapterFull || page.data.dice.scene === 'quiz') return;   // 题盖着的时候宠物和听读不在，量了也不算数：留着原来的，飞回来那一刻底下就是收好的
    const q = page.createSelectorQuery();
    q.select('.chfull').boundingClientRect();
    TOPS.forEach((s) => q.select(s).boundingClientRect());
    q.exec(readEdges(job));
  }
  const job = { put, read: readPage };
  function readPage(r) {
    const stage = page.selectComponent('#diceStage'), pet = stage && stage.selectComponent && stage.selectComponent('#pet');
    if (!pet || page.data.dice.scene !== 'story' || !pet.createSelectorQuery) { put(r || [], []); return; }
    pet.createSelectorQuery().select('.rp__hit').boundingClientRect().select('.rp__fold').boundingClientRect().exec(readPet(job, r));
  }
  function remeasure() {
    if (dead) return;
    again.splice(0).forEach(clearTimeout);
    AGAIN.forEach((ms) => later(again, measure, ms));
  }

  /* ---------- 倒下、立起 ---------- */
  function street(go) {
    if (page.data.dice.look !== 'cyber' || !page.data.lookCityVideo || still()) return;
    const v = wx.createVideoContext('pw-cityv', page);
    if (go) v.play(); else v.pause();
  }
  function land() {
    const duel = page.selectComponent('#diceStage');
    const g = duel && duel.selectComponent('#run-duel') && duel.selectComponent('#run-duel').selectComponent('#pet');
    // 网页 stage.js:109 的 ripple(0,-28,1)、ripple(-3,-34,.6)，按 run-duel/engine/pet-port.js 换成屏幕上的远近
    if (g && g.ripple) { g.ripple({ x: 0, near: 0.49, v: 1 }); g.ripple({ x: -0.27, near: 0.4, v: 0.6 }); }
    page.onDiceFeel({ detail: { name: 'press' } });
  }

  return {
    laid() { if (!dead) { back.sync(); remeasure(); } },
    view, defer, replacing, scrollTold,
    toldAfter(n) {
      const last = page._quizLast, d = page.data;
      if (last?.before === n && d.allDone && !d.sky && !d.carol && d.dice.on && !page._chapterReadCursor &&
          d.chapterParas.some(p => p.kind === 'stopdone' && String(p.nodeId) === last.nodeId)) return last;
    },
    // 只保住当前视口，续写直接占这段空间，不在末尾累加。
    floor() {
      if (!page.data.sky && page._storyTop > 0) return { 'dice.floor': Math.ceil(page._storyTop + page.data.dice.h) };
    },
    top: () => back.top,
    fall(v) {
      if (dead) return;
      const down = String(v).startsWith('down');
      if (down === flat) return;
      flat = down;
      street(!down);
      if (down && back.mid) page._diceSet({ tone: `rgb(${back.mid.join(',')})` });   // Skyline 盖字用的颜色
      if (down && page.data.dice.look === 'survival' && !still()) later(timers, () => { if (flat) land(); }, TILT * LAND);
    },
    rise() {
      if (dead || still()) return;
      page._dicePageLate = true;
      page._diceSet({ rise: true });
      later(timers, () => { page._dicePageLate = false; page.measureChapter(); }, TITLE);
      later(timers, () => page._diceSet({ rise: false }), RISE);
    },
    free() {
      if (dead) return;
      dead = true;
      clearTimeout(scrollTimer);
      job.read = job.put = null;
      timers.splice(0).concat(again.splice(0)).forEach(clearTimeout);
      page._dicePageLate = false;
      page._diceDots = null;
      back.free();
      air.free();
    },
  };
}

// 票夹预烘和正文共用同一份文件，导出没回调也要还画布。
function prepare(world, look, weather) {
  return new Promise(resolve => {
    const done = url => { clearTimeout(timer); back.free(); resolve(url); };
    const back = createBackdrop({ world, ground, bank: BACK, preview: { look, weather, done } });
    const timer = setTimeout(done, 1200);
    back.sync();
  });
}

module.exports = { createLook, TITLE, prepare };
