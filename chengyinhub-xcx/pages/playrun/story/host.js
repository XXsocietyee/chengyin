// 故事页和掷骰之间的先后：什么时候放倒这一页、什么时候让玩家抓骰子、掷完怎么立起来。不碰页面和微信，都由外面传。
// createHost({ clock, api, set, page, reduced })
//   set(patch)  写进页面的 dice.*：on fall stage mid side end ending
//   page        { lock(on) 锁滚动  relay(run) 重铺正文  open(kind) 换成新的一页：start 第一章 | ending 结局  tell(why) 没做成时给玩家看的话 }
const place = require('./place.js');
const die = require('../components/story-die/model.js');

const FALL = 560, RISE = 520, STAGE_OUT = 460, GRACE = 240;

function createHost({ clock, api, set, page, reduced }) {
  let run = null, busy = '', n = 0, waiting = null, live = true, sideState = 'idle';
  let paras = [], chapterId = '', opening = '';

  // 页面那边的动画演完会来说一声；没来也不能卡住
  const until = (dir, ms) => new Promise((ok) => {
    let done = false;
    const end = () => { if (!done) { done = true; waiting = null; ok(live); } };
    waiting = { dir, end };
    clock.wait(reduced ? GRACE : ms + GRACE).then(end);
  });
  const turn = (dir) => { set({ fall: `${dir}#${++n}` }); return until(dir, dir === 'down' ? FALL : RISE); };

  function view() {
    if (!run || !run.enabled) return { on: false, mid: null, side: null, end: null, ending: null };
    const at = place.midAt(run, paras, chapterId), text = at < 0 ? '' : (paras[at].kind === 'text' && paras[at].text) || '';
    const show = (kind, t) => { const d = die.fromRun(run, { kind, text: t }); return d && opening === kind ? { ...d, state: 'opening', die: null, miss: '' } : d; };
    const mid = at < 0 ? null : show('mid', text), won = !!mid && mid.state === 'done' && run.mid.ok;
    return { on: true, run, mid: mid && { at, d: mid }, side: won ? place.sideOf(run, sideState) : null, end: show('end', ''), ending: opening ? null : run.ending };
  }
  const paint = () => set(view());

  function take(next) {
    run = next;
    if (run && run.enabled && run.side && run.side.done) sideState = 'done';
    return run;
  }

  /** 打开掷骰那一屏。from = 正文里那颗小骰子的位置 */
  async function roll(kind, from) {
    if (busy || !live) return false;
    busy = kind; opening = kind;
    page.lock(true);
    paint();
    set({ stage: { show: true, kind, from: from || null, hold: true } });
    if (!(await turn('down'))) return false;
    set({ 'stage.hold': false });
    return true;
  }

  /** 掷骰那一屏演完了 */
  async function rolled(kind) {
    if (!busy || busy === 'out' || !live) return;
    const was = busy;
    busy = 'out';
    set({ 'stage.show': false });   // 它自己淡出，这一页同时立起来
    const still = !run || (was === 'end' ? run.phase !== 'DONE' : was === 'mid' && !(run.mid && run.mid.final));
    opening = was === 'mid' && !still ? 'mid' : '';   // 骰子飞回来以前先不露点数
    if (was === 'first' && run && run.phase === 'PLAY') page.open('start');
    else if (was === 'end' && !still) page.open('ending');
    paint();
    const up = turn('up');
    await Promise.all([up, clock.wait(STAGE_OUT)]);
    if (!live) return;
    opening = ''; busy = '';
    set({ stage: null, fall: '' });
    page.lock(false);
    paint();
    follow();
  }

  /** 服务器说现在就该演的（开局、归零、问重掷），自己打开 */
  function follow() {
    const kind = busy ? '' : place.due(run);
    if (kind) roll(kind, null);
  }

  /** 答完题、走完站以后再问一次服务器 */
  async function refresh() {
    let next;
    try { next = await api.state(); } catch (e) { return null; }   // 没读到：留着上一份，下次再读
    if (!live) return null;
    take(next);
    if (!busy) { page.relay(run); paint(); follow(); }
    return run;
  }

  return {
    refresh,
    run: () => run,
    resumeAt: () => place.resumeAt(run),
    /** 正文重新铺过：骰子跟着换位置 */
    laid(list, chapter) { paras = list || []; chapterId = chapter; if (run) paint(); },
    /** 总控拿到了新的一局状态 */
    onRun(next) { take(next); if (!busy) paint(); else set({ run }); },
    act(type, payload) {
      const p = payload || {};
      if (type === 'open-roll') return roll(p.kind, p.from);
      if (type === 'open-question') { sideState = 'opening'; paint(); return Promise.resolve(true); }
      return Promise.resolve(false);
    },
    /** 支线那道题关上了：做完由服务器说，没做完就还能再点 */
    sideClosed() { if (sideState === 'opening') sideState = 'idle'; return refresh(); },
    stageDone: (e) => rolled((e && e.kind) || busy),
    /** 没掷成、玩家退出来 */
    stageQuit(why) { if (why) page.tell(why); return rolled(busy); },
    fallen(dir) { if (waiting && waiting.dir === dir) waiting.end(); },
    leave() { set({ fall: '' }); },
    free() { live = false; if (waiting) waiting.end(); clock.free(); },
    get busy() { return busy; },
  };
}

module.exports = { createHost, FALL, RISE, STAGE_OUT };
