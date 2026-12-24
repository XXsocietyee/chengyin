/* 用 WebGL 那颗还是放图这一颗。不碰 wx：存取、换画布由外面给。
   换过去的四种情况：none 没有 WebGL 或建不起来，error 画的时候出错，lost 上下文丢了，slow 前几十帧太慢。
   换了就记住，这台手机下次直接用放图的。拿到真机数字改了阈值，把 KEY 的号加一，旧记录就作废。 */
const SLOW_MS = 40;    // 平均一帧超过这么多毫秒算慢。真机上 WebGL 是 61 帧，这条只留给老手机
const WARM = 6;        // 头几帧在编着色器，不算
const FRAMES = 45;     // 量多少帧
const GAP = 400;       // 两帧隔这么久是切到后台了，不算
const KEY = 'pr-die-1';

/* {store: {get(k), set(k, v)}, onSwap(why)}。kind：'gl' | 'film' */
function createPick({store, onSwap} = {}) {
  let last = null, n = 0, sum = 0;
  let saved = ''; try { saved = store && store.get(KEY) || ''; } catch (e) { saved = ''; }
  let kind = /^film/.test(saved) ? 'film' : 'gl', why = kind === 'film' ? saved.slice(5) || 'saved' : '', off = false, known = saved === 'gl', on = false, clock = null, id = null;
  const save = v => { try { if (store) store.set(KEY, v); } catch (e) { /* 存不下就下次再量 */ } };
  const stop = () => { if (clock && id != null) clock.caf(id); id = null; };
  const fail = w => { if (off || kind === 'film') return; kind = 'film'; why = w; stop(); save('film:' + w); if (onSwap) onSwap(w); };
  return {
    get kind() { return kind; }, get why() { return why; },
    /* 交给 createScene 的 onLost */
    lost: () => fail('lost'),
    none: () => fail('none'),
    hear(f) { onSwap = f; },
    /* 有自己的循环的（run-duel）不给 watch 时钟，每帧把真实间隔交进来 */
    count(d) {
      if (off || !on || known || kind === 'film') return; if (d >= 0 && d < GAP && ++n > WARM) sum += d;
      if (n >= WARM + FRAMES) { if (sum / FRAMES > SLOW_MS) return fail('slow'); known = true; save('gl'); }
    },
    /* 场景建好以后叫：没建起来就换；建起来了就开始量，画的时候抛错也接住。骰子照样往前走，不会停在半路 */
    watch(scene, c) {
      if (off || kind === 'film') return kind; if (!scene || !scene.gl) { fail('none'); return kind; }
      const draw = scene.draw; let dead = false; scene.draw = () => { if (dead) return; try { draw(); } catch (e) { dead = true; fail('error'); } };
      if (known) return kind;
      stop(); on = true; last = null; n = sum = 0; if (!c) return kind; clock = c; const me = this;
      const loop = () => {
        id = null; if (off || kind === 'film') return; const t = clock.now(), d = last == null ? -1 : t - last; last = t;
        me.count(d); if (known || kind === 'film') return;
        id = clock.raf(loop);
      };
      id = clock.raf(loop); return kind;
    },
    free() { off = true; stop(); }
  };
}
module.exports = {createPick, SLOW_MS, WARM, FRAMES, GAP, KEY};
