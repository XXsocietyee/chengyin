/* 一个会动的宠物：现在是哪个动作、第几帧、叠化到哪。纯逻辑，不碰 wx，不碰画布。
   const a = createActor({ clock, sheets, reduced, fade });  fade 换动作叠化多少毫秒，不写是 140；掷骰那一场网页是直接换，传 0
   a.act('cheer', 900)   做 900 毫秒回待机；不写就一直做。第三个参数 {flip} 左右翻；{from:'sleep'} 正在睡才换
   a.pose('cheer', 5)    定在第 5 帧，下一次 act 解除
   a.warm(['walk'])      接下来要用的图，有空位才先取
   a.rest()              不在场：什么都不画，只留 warm 的图
   const s = a.step()    每次画之前调一次，把 s 交给 painter.paint
   s = { name, frame, flip, prev:{name,frame,flip}|null, mix:0..1 }；name 为 null 表示还没有任何图可画；一张都没到、包里那张在，就是 STILL
   a.key()               和上次一样就不用重画
   图最多两张：在放的一张，加上正要换过去的（或正在淡出的）一张。新图没到，旧动作接着放。
   一张都还没到的时候，最先要的那一张不扔：动作换得比图到得快，扔了重取就一直看不见它。
   sheets 不传时当作所有图都在（测试用）。clock 返回毫秒，页面隐藏时应当停住。 */
const { CLIP, FADE, frameAt, STILL, EYES } = require('./clips.js');
const KEEP = 2, SOON = 40, IN = 120;

function createActor(opt) {
  const o = opt || {}, clock = o.clock || Date.now, sheets = o.sheets || null;
  let reduced = !!o.reduced, fade = o.fade == null ? FADE : o.fade, want = 'idle', wantFlip = false, fix = null, eye = 0, end = 0, warm = [];
  let cur = null, prev = null, first = null, t0 = 0, fade0 = 0, mix = 1, asked = 0, born = null;   // asked：什么时候叫它换的，图现成的就从那一刻算起，不晚一格；born：头一回画出来是什么时候

  const posed = () => fix != null && cur && cur.name === want && cur.flip === wantFlip;
  const frameNow = now => (posed() ? fix : eye && cur.name === 'idle' ? eye : frameAt(cur.name, now - t0, reduced));
  /* 从定住的那一帧接着放，不跳回第 0 帧 */
  function unfix(now) { if (posed()) t0 = now - (fix + .01) * 1000 / CLIP[cur.name].fps; fix = null; }
  const known = name => (CLIP[name] ? name : 'idle');

  function act(name, ms, x) {
    if (x && x.from && x.from !== want) return; const now = clock(), f = !!(x && x.flip), n = known(name); unfix(now); if (n !== want || f !== wantFlip) asked = now;
    want = n; wantFlip = f; end = ms > 0 ? now + ms : 0;
  }
  function pose(name, frame, x) {
    const now = clock(), n = known(name), f = !!(x && x.flip); unfix(now); if (n !== want || f !== wantFlip) asked = now;
    want = n; wantFlip = f; end = 0; fix = Math.max(0, Math.min(CLIP[n].n - 1, frame | 0));
  }
  function step(at) {
    const now = at == null ? clock() : at;
    if (end && now >= end) act('idle');
    if (prev && (reduced || now - fade0 >= fade)) prev = null;
    let target = want, flip = wantFlip;
    if (target && sheets && sheets.failed(target)) { target = 'idle'; flip = false; }
    // 角宠和宠物模式缺帧只借待机，给目标保留一个加载位。
    if (o.idleFirst && target && sheets && !sheets.ready(target)) {
      prev = first = null;
      if (!sheets.ready('idle')) {
        sheets.keep(target === 'idle' ? ['idle'] : ['idle', target]);
        cur = null;
        if (o.standIn && sheets.still && sheets.still()) return last = { name: STILL, frame: 0, flip: wantFlip, prev: null, mix: 1 };
        return last = { name: null, frame: 0, flip: false, prev: null, mix: 1 };
      }
      if (!cur || cur.name !== 'idle') { cur = { name: 'idle', flip: false }; t0 = now; }
    }
    if (cur || !target) first = null; else if (!first || sheets && sheets.failed(first.name)) first = { name: target, flip };
    const come = first && sheets && !sheets.ready(target) && sheets.ready(first.name); if (come) { target = first.name; flip = first.flip; }
    if (target && !prev && (!cur || cur.name !== target || cur.flip !== flip) && (!sheets || sheets.ready(target))) {
      if (cur && !reduced && fade) prev = { name: cur.name, frame: last.frame, flip: cur.flip };
      const bare = !cur && last.name === STILL; if (bare && target !== 'idle' && !reduced && fade) prev = { name: STILL, frame: 0, flip: last.flip };
      cur = { name: target, flip }; t0 = fade0 = !bare && now - asked < SOON ? asked : now; if (bare && target === 'idle') t0 -= (EYES + .01) * 1000 / CLIP.idle.fps;
    }
    if (sheets) sheets.keep([cur && cur.name, prev && prev.name !== STILL && prev.name, !cur && first && first.name, target, o.idleFirst && target && 'idle'].concat(warm).filter((n, i, l) => n && l.indexOf(n) === i).slice(0, KEEP));
    mix = prev ? Math.min(1, Math.max(0, (now - fade0) / fade)) : 1;
    last = cur ? { name: cur.name, frame: frameNow(now), flip: cur.flip, prev, mix } : want && sheets && sheets.still && sheets.still() ? { name: STILL, frame: 0, flip: wantFlip, prev: null, mix: 1 } : { name: null, frame: 0, flip: false, prev: null, mix: 1 };
    if (born == null && last.name) born = now; if (born != null && !reduced && fade && now - born < IN) last.alpha = (now - born) / IN;   // 头一回出来是淡进来的，不蹦出来
    return last;
  }
  let last = { name: null, frame: 0, flip: false, prev: null, mix: 1 };

  return {
    act, pose, step,
    /* 待机定在第几帧（只剩 1 时抬眼看那颗心）；0 照常。换过去也叠一下 */
    stare(f) { if (f === eye) return; if (cur && cur.name === 'idle' && !prev && !reduced && fade) { prev = { name: 'idle', frame: last.frame, flip: cur.flip }; fade0 = clock(); } eye = f; },
    warm(names) { warm = (names || []).slice(); },
    rest() { want = null; wantFlip = false; fix = null; end = 0; cur = prev = first = null; },
    setReduced(v) { reduced = !!v; }, setFade(v) { fade = v == null ? FADE : v; },
    get want() { return want; },
    get busy() { return end > clock(); },
    get posed() { return fix != null; },
    get state() { return last; },
    key() { return last.name + last.frame + (last.flip ? 'f' : '') + '|' + (last.prev ? last.prev.name + last.mix.toFixed(2) : '') + (last.alpha == null ? '' : last.alpha.toFixed(2)); }
  };
}
module.exports = { createActor };
