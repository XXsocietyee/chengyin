/* 结局的先后和计时。纯状态机：时间由外面传进来，事件从返回值里拿。
   时刻表照网页 echo.js 的 epilogue / INK.live，单位毫秒：
     0 只有背景 → 900 落笔 → 写「字数 × 190」，最短 1500、最长 5200 → 停 2400 → 那句话往上走、淡掉
   网页滑 2600 走 634 像素，走过 440 那句话就淡完了（1496 毫秒），后面的路是故事流的，所以这里到 1496 就让开。 */
const LEAD = 900, SOON = 60, HOLD = 2400, AWAY = 1496, FADE_AT = 652, OUT = 440;
const HINT_MS = 5000;     // 自己接手以后五秒没动，示范一次
const REST_MS = 600;      // 到底以后停过这么久，再往上推一下也算收下（原型 way）
const GUARD = 27000;      // 总控等满 30 秒就当组件坏了，停着不动也得在那以前让开
/* 上面那段路的曲线（网页是三次缓入缓出，按滑动距离算），误差不到百分之一 */
const MOVE = 'var(--cy-ease-ending-off)', FADE = 'var(--cy-ease-ending-dim)';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* soon：接在骰子收场后面的，上一屏还没淡完就落笔，不再等那 900（12-24 真机：整屏空黑 0.8 秒） */
/* o = { soon, solo, write: 写多久, stop: 写到几成算写完, reveal: 最后几行出完要多久, reduced } */
function timeline(o) {
  if (o.reduced) return { lead: 0, write: 0, stop: 0, hold: GUARD, drift: 0, reveal: 0 };
  return { lead: o.soon ? SOON : LEAD, write: o.solo ? o.write || 0 : 0, stop: o.stop == null ? 1 : o.stop, hold: HOLD, drift: AWAY, reveal: o.reveal || 0 };
}

/* 手指推着走：y = 推了多远。那句话跟着走，慢三分之一；推过 40 开始淡，440 淡完（echo.js 的 move） */
const follow = (y, H) => ({ dy: -0.68 * y * ((H || 844) / 844), a: clamp(1 - (y - 40) / 400, 0, 1) });

/* o = { tl, solo, last, still } → 一次演出。每个动作返回事件名数组：drift done memento */
function create(o) {
  const tl = o.tl, s = { at: '', cut: false, ready: false, took: false, hint: 0, wrote: false, y: 0, ms: 0 };
  let t0 = 0, leaveAt = null, readyAt = null, hintAt = null, mine = false;
  const end = o.last ? 'last' : 'gone';

  const settle = (now, out) => { if (mine) { out.push('drift'); mine = false; } s.ready = true; readyAt = now; hintAt = null; out.push('done'); };
  function leave(now, out) {
    s.ms = Math.round(tl.drift * (1 - s.y / OUT));   // 已经推开一段的，只走剩下的
    s.at = end; leaveAt = null; hintAt = null;
    if (s.ready) return;
    mine = true;
    readyAt = now + s.ms + (o.last ? tl.reveal : 0);
    if (readyAt <= now) settle(now, out);
  }
  function finish(now, out) {
    s.cut = true; s.wrote = true;
    if (s.at === 'solo') { s.y = OUT; leave(now, out); }
    if (!s.ready) settle(now, out);
  }
  return {
    s,
    start(now) {
      const out = [];
      t0 = now;
      if (o.still) { s.at = end; s.cut = true; s.wrote = true; settle(now, out); return out; }
      if (o.solo) { s.at = 'solo'; leaveAt = now + tl.lead + tl.write * tl.stop + tl.hold; } else { s.at = end; readyAt = now + (o.last ? tl.reveal : 0); }
      return out.concat(this.tick(now));
    },
    tick(now) {
      const out = [];
      if (s.at === 'solo' && leaveAt !== null && now >= leaveAt) leave(now, out);
      if (s.at === end && !s.ready && readyAt !== null && now >= readyAt) settle(now, out);
      if (hintAt !== null && now >= hintAt && s.at === 'solo') { s.hint++; hintAt = now + HINT_MS; }
      return out;
    },
    /* 下一次要看表的时刻；没有就是 null */
    due() {
      const a = [s.at === 'solo' ? leaveAt : null, s.at === end && !s.ready ? readyAt : null, s.at === 'solo' ? hintAt : null].filter((v) => v !== null);
      return a.length ? Math.min.apply(null, a) : null;
    },
    /* 写到哪里 0→1；还没落笔是 -1，什么都不画（没写成的那几个字也不能先露出来） */
    ink(now) { const p = s.wrote || !tl.write ? 1 : (now - t0 - tl.lead) / tl.write; return p < 0 ? -1 : Math.min(1, p); },
    /* 切到后台 ms 那么久：写到哪、停了多久都从切走那一刻接着算。已经在往下一屏走的不顺延：那是样式在走，后台照样走完 */
    nap(ms) { if (s.at !== 'solo') return; t0 += ms; if (leaveAt !== null) leaveAt += ms; if (hintAt !== null) hintAt += ms; },
    /* 手碰到了：自己不再往下带，以玩家为准。写还接着写 */
    touch(now) { if (s.at === 'solo') { leaveAt = o.last ? null : Math.max(now, t0 + GUARD); hintAt = now + HINT_MS; } return []; },
    /* 手指推到 y（往上为正） */
    pull(y, now) {
      const out = [];
      if (s.at !== 'solo') return out;
      s.y = clamp(y, 0, OUT);
      if (s.y > 360) s.wrote = true;
      if (s.y >= OUT) leave(now, out);
      return out;
    },
    tap(now) { const out = []; if (!s.ready || s.at === 'solo') finish(now, out); return out; },
    swipe(up, now) {
      const out = [];
      if (up && s.at === 'solo') leave(now, out);
      else if (up && s.at === 'last' && s.ready && now - readyAt > REST_MS) return this.take(now);
      else if (!up && s.at === 'last' && o.solo && s.ready) { s.at = 'solo'; s.cut = true; s.wrote = true; s.y = 0; }
      return out;
    },
    take(now) {
      const out = [];
      if (s.took || !o.last) return out;
      if (!s.ready) finish(now, out);
      s.took = true; hintAt = null; out.push('memento');
      return out;
    },
  };
}

module.exports = { LEAD, SOON, HOLD, AWAY, FADE_AT, OUT, HINT_MS, REST_MS, GUARD, MOVE, FADE, timeline, follow, create };
