// 掷骰一局的声音，只此一处。现场合成，不带音频文件。叫声音的只用三个：
//   play(name, { step })  step = 升几级，半音一级，最多一个八度
//   mute(on)              关掉，正在响的也停
//   free()                还掉整个声音
// 没有接口、拿不到、报错，都安静地不响，不挡题。加声音只往 SOUNDS 里加一行，四套外观都要写。
//
// 听谁的由故事页说一次：join({ on, look, soft })，三个都是函数：「音频」开着没有、哪套外观、正在念旁白没有。没说过就一声不出。
//
// 频率、第几秒、多响照抄网页 proto/kinds/*/kind.js 里叫 JN.a.tock、JN.a.bell 的地方；质地四套不同，写在 VOICE。

const LOUD = 2;       // 网页的数在手机上太轻，一起放大
const TOP = 0.22;     // 一声最响到这里；四声叠满 0.88，不会破
const MOST = 4;       // 同一刻最多几声
const SOFT = 0.3;     // 正在念旁白时压到几成
const GAP = 0.03;     // 同一个名字隔这么久才响第二次
const LEAD = 0.01;    // 晚这么久出声，留给被顶掉的那一声收尾
const OCTAVE = 12;

// tock 一敲：频率 0.09 秒里掉一半，0.13 秒没了。bell 一响：几个泛音，low 以上的滤掉
const VOICE = {
  paper: { tock: { wave: 'triangle', low: 1800 }, bell: { wave: 'triangle', parts: [1, 2.76], long: 0.9, low: 2200 } },             // 纸和木
  stardust: { tock: { wave: 'sine' }, bell: { wave: 'sine', parts: [1, 2.76, 5.4], long: 2.4 } },                                   // 轻的铃，和网页一样
  survival: { tock: { wave: 'triangle', low: 420 }, bell: { wave: 'triangle', parts: [1], long: 1.1, low: 700 } },                   // 闷的敲击
  cyber: { tock: { wave: 'square', low: 2400 }, bell: { wave: 'sawtooth', parts: [1], long: 0.4, low: 1500 } },                      // 电的短响
};

// 一声 = [哪一种, 频率, 第几秒, 多响]。hiss 是一小把沙沙声，频率是中间那一段；bell 第五个数是短一点的长度
const DONE = [['bell', 392, 0, 0.07], ['bell', 587, 0.09, 0.08], ['bell', 784, 0.19, 0.11]];   // 一次就对
const DONE2 = [['bell', 392, 0, 0.06], ['bell', 523, 0.12, 0.08]];                              // 错过再对
const SOUNDS = {
  paper: {
    touch: [['tock', 260, 0, 0.07], ['hiss', 900, 0, 0.13]],
    snap: [['tock', 210, 0, 0.13], ['tock', 70, 0, 0.34]],
    drag: [['tock', 130, 0, 0.03]],
    right: [['bell', 294, 0.05, 0.08], ['bell', 440, 0.55, 0.05]],
    wrong: [['tock', 170, 0, 0.22], ['tock', 130, 0, 0.16]],
    done: DONE, done2: DONE2,
  },
  stardust: {
    touch: [['bell', 520, 0, 0.025, 0.4]],
    snap: [['tock', 170, 0, 0.13], ['bell', 588, 0.05, 0.06, 0.8]],
    drag: [['tock', 420, 0, 0.03]],                                   // 网页没有，补的
    right: [['bell', 784, 0.05, 0.06], ['bell', 1175, 0.45, 0.04]],
    wrong: [['tock', 110, 0, 0.26], ['tock', 95, 0, 0.2]],
    done: DONE, done2: DONE2,
  },
  survival: {
    touch: [['tock', 120, 0, 0.28]],
    snap: [['tock', 92, 0, 0.34], ['tock', 61, 0, 0.22]],
    drag: [['tock', 380, 0, 0.05]],
    right: [['bell', 392, 0.05, 0.16], ['bell', 587, 0.45, 0.1]],
    wrong: [['tock', 70, 0, 0.5], ['tock', 48, 0, 0.4]],
    done: DONE, done2: DONE2,
  },
  cyber: {
    touch: [['tock', 900, 0, 0.06]],
    snap: [['tock', 1500, 0, 0.1], ['tock', 210, 0, 0.12]],
    drag: [['tock', 1700, 0, 0.03]],
    right: [['tock', 120, 0, 0.3], ['bell', 220, 0.05, 0.07], ['bell', 330, 0.5, 0.04]],
    wrong: [['tock', 90, 0, 0.3]],                                    // 网页还有一声 2400 的，刺耳，不要
    done: DONE, done2: DONE2,
  },
};

// 宠物模式也只听故事页的「音频」，和题目共用音色、旁白压低、并发上限与静音。
const PET = {
  throwBall: [['tock', 620, 0, .08]],
  catchBall: [['bell', 740, 0, .08, .16]],
  ballFloor: [['tock', 200, 0, .09]],
  dieFloor: [['tock', 170, 0, .1]],
  takePart: [['bell', 659, 0, .08, .2], ['bell', 880, .09, .08, .24]],
  dig: [['tock', 100, 0, .07], ['hiss', 260, 0, .08]],
  found: [['bell', 784, 0, .1, .28]],
  rub: [['hiss', 1600, 0, .07]],
  land: [['tock', 120, 0, .1], ['tock', 360, .025, .05]],
  ground: [['tock', 440, 0, .08]],
  lift: [['bell', 520, 0, .08, .16]],
  stamp: [['tock', 92, 0, .15], ['tock', 920, .045, .08]],
  petWin: DONE,
  petLoss: [['tock', 220, 0, .1]],
};

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const quiet = (p) => { if (p && typeof p.catch === 'function') p.catch(() => {}); };

/** @param {Object} [options] wx，不传就用全局的 */
function createSound(options) {
  const source = () => (options && options.wx) || (typeof wx === 'undefined' ? null : wx);
  let host = null, ctx = null, dead = false, off = false, sand = null;
  let live = [];        // 还没响完的 { from, to, out }
  let last = {}, turn = 0;

  function open() {
    if (ctx || dead) return ctx;
    const api = source();
    ctx = (api && typeof api.createWebAudioContext === 'function' && api.createWebAudioContext()) || null;
    dead = !ctx;
    return ctx;
  }

  // 收掉一声：at 那一刻已经没声
  function cut(v, at) {
    const from = Math.max(ctx.currentTime, at - LEAD);
    v.to = at;
    v.out.gain.cancelScheduledValues(0);          // 早先排过要收的，以这一次为准
    v.out.gain.setValueAtTime(1, from);
    v.out.gain.linearRampToValueAtTime(0, at);
  }
  // 从 at 起多一声：哪一刻超过四声，就收掉那一刻响得最久的
  function room(voice) {
    live.push(voice);
    const marks = live.map((v) => v.from).filter((t) => t >= voice.from && t < voice.to).sort((a, b) => a - b);
    marks.forEach((t) => {
      const on = live.filter((v) => v.from <= t && v.to > t).sort((a, b) => a.from - b.from);
      while (on.length > MOST) cut(on.shift(), t);
    });
  }

  function hiss() {
    if (sand) return sand;
    const n = Math.floor(ctx.sampleRate * 0.1);
    sand = ctx.createBuffer(1, n, ctx.sampleRate);
    const x = sand.getChannelData(0);
    for (let i = 0, l = 0; i < n; i += 1) { l = l * 0.6 + (Math.random() * 2 - 1) * 0.4; x[i] = l; }
    return sand;
  }
  function filter(type, f, to) {
    const q = ctx.createBiquadFilter();
    q.type = type; q.frequency.value = f; q.Q.value = 0.7;
    q.connect(to);
    return q;
  }
  // 起来 up 秒，落到没有 long 秒
  function part(node, to, at, v, up, long) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(up ? 0.0001 : v, at);
    if (up) g.gain.exponentialRampToValueAtTime(v, at + up);
    g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    node.connect(g); g.connect(to);
    node.start(at); node.stop(at + long + 0.02);
  }
  function note([kind, hz, after, loud, short], look, rate, soft) {
    const at = ctx.currentTime + LEAD + after, f = hz * rate, q = VOICE[look][kind];
    const out = ctx.createGain();
    out.gain.value = 1;
    out.connect(ctx.destination);
    const wave = (hzOf) => { const o = ctx.createOscillator(); o.type = q.wave; o.frequency.setValueAtTime(hzOf, at); return o; };
    let long = 0.13, end;
    if (kind === 'hiss') {
      const s = ctx.createBufferSource();
      s.buffer = hiss(); long = 0.06; end = s;
      part(s, filter('bandpass', f, out), at, Math.min(TOP, loud * LOUD) * soft, 0, long);
    } else if (kind === 'tock') {
      const to = q.low ? filter('lowpass', q.low, out) : out;
      end = wave(f);
      end.frequency.exponentialRampToValueAtTime(f * 0.5, at + 0.09);
      part(end, to, at, Math.min(TOP, loud * LOUD) * soft, 0, long);
    } else {
      long = short || q.long;
      const to = q.low ? filter('lowpass', q.low, out) : out, share = q.parts.map((_, i) => 1 / (1 + i * 2.6));
      const v = Math.min(TOP / share.reduce((a, b) => a + b, 0), loud * LOUD) * soft;
      q.parts.forEach((m, i) => { const o = wave(f * m); if (!i) end = o; part(o, to, at, v * share[i], 0.008, long / (1 + i)); });
    }
    end.onended = () => { try { out.disconnect(); } catch (e) { /* 已经断了 */ } };
    room({ from: at, to: at + long, out });
  }

  /** @returns {boolean} 这一次有没有响 */
  function play(name, o) {
    if (!host || off) return false;
    try {
      if (!host.on()) return false;
      const look = own(SOUNDS, host.look()) ? host.look() : 'stardust';
      // 同一帧里的和声、快门双响不能被同名节流吞掉。
      const tone = name === 'petTone' && o && o.hz > 0 && o.hz <= 20000 && o.long > 0 && o.long <= 2 && o.loud > 0;
      const notes = tone ? [['bell', o.hz, 0, o.loud, o.long]] :
        own(PET, name) ? PET[name] : own(SOUNDS[look], name) ? SOUNDS[look][name] : null;
      if (!notes || !open()) return false;
      const ticket = ++turn;
      if (ctx.state && ctx.state !== 'running') {
        // iOS 首次点按、来电中断时，恢复可能异步获准或被拒。停钟时不排音，也不占节流窗口。
        const ready = ctx.resume();
        if (ctx.state !== 'running') {
          if (ready && typeof ready.then === 'function') quiet(ready.then(() => {
            if (ticket === turn && ctx.state === 'running') play(name, o);
          }));
          return false;
        }
        quiet(ready);
      }
      const now = ctx.currentTime;
      if (!tone && now - last[name] < GAP) return false;
      last[name] = now;
      live = live.filter((v) => v.to > now);
      const step = Math.min(OCTAVE, Math.max(0, Number((o || {}).step) || 0)), soft = host.soft() ? SOFT : 1;
      notes.forEach((n) => note(n, look, 2 ** (step / 12), soft));
      return true;
    } catch (e) { return false; }
  }

  function hush() {
    turn++;
    try { live.forEach((v) => cut(v, ctx.currentTime + LEAD)); } catch (e) { /* 声音坏了就算了 */ }
    live = [];
  }
  function mute(on) { off = !!on; if (off) hush(); }
  /** 给了 who 的，只有正听着它才还（后开的那一页已经接手就不动） */
  function free(who) {
    if (who && who !== host) return;
    hush();
    const was = ctx;
    host = null; ctx = null; sand = null; dead = false; off = false; last = {};
    try { if (was) quiet(was.close()); } catch (e) { /* 已经关了 */ }
  }
  function join(who) { turn++; host = who; }

  return { play, mute, hush, free, join };
}

module.exports = Object.assign(createSound(), { createSound, SOUNDS, VOICE, TOP, MOST, SOFT });
