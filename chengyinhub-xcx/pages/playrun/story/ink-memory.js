// 玩家亲手写过的话在本机的那一份：字号、断行、每个字停多久、写完接的正文。字以服务器的为准，这里只记样子。
// 按 用户、主题、局号 三样分开，少一样就不读不写。只有开了掷骰的那一局会用到。
//   createInkMemory(who, storage)   who() → { user, topic } 或 null；storage 默认 wx
//   put(run, stop, said)            写完一站（支线 stop = 0）记下来
//   all(run) → { 站号: [said] }
const KEY = 'cy_dice_ink_v1';
const MAX = { runs: 12, stops: 40, steps: 12, text: 200, after: 12, para: 600, size: 60000 };

const list = (v) => (Array.isArray(v) ? v : []);
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** 一句话收成能存的样子。字太长就整句不要：存半句以后对不上，不如按默认断行 */
function tidy(q) {
  if (!plain(q) || typeof q.text !== 'string' || !q.text.trim() || q.text.length > MAX.text) return null;
  const fs = Number(q.fs);
  return {
    text: q.text,
    fs: fs >= 12 && fs <= 60 ? fs : 0,
    lines: list(q.lines).filter((l) => typeof l === 'string' && l).slice(0, MAX.text),
    dwell: str(q.dwell, MAX.para).replace(/\D/g, ''),
    after: list(q.after).filter((t) => typeof t === 'string' && t).slice(0, MAX.after).map((t) => str(t, MAX.para)),
  };
}
const stopOf = (v) => (v !== null && v !== '' && Number.isInteger(+v) && +v >= 0 ? String(+v) : '');

function createInkMemory(who, storage) {
  const box = () => storage || (typeof wx === 'undefined' ? null : wx);
  let at = '', mine = {};   // 手上这一局。存不下的时候，这一次打开期间还在

  function keyOf(run) {
    const w = run && run.enabled && who ? who() : null;
    const id = w ? [w.user, w.topic, run.sessionId] : [];
    return id.length && id.every((x) => x !== null && x !== undefined && String(x) !== '') ? JSON.stringify(id.map(String)) : '';
  }
  function read() {
    try { return list(box().getStorageSync(KEY)).filter((r) => plain(r) && typeof r.k === 'string' && plain(r.s)); } catch (e) { return []; }
  }
  function open(run) {
    const k = keyOf(run);
    if (k === at) return k;
    at = k; mine = {};
    const hit = k && read().find((r) => r.k === k);
    if (hit) Object.keys(hit.s).forEach((n) => { const said = list(hit.s[n]).map(tidy).filter(Boolean); if (stopOf(n) && said.length) mine[n] = said; });
    return k;
  }
  function save(k) {
    let all = [{ k, s: mine }].concat(read().filter((r) => r.k !== k)).slice(0, MAX.runs);   // 最近写过的排前面
    while (all.length > 1 && JSON.stringify(all).length > MAX.size) all = all.slice(0, -1);
    try { box().setStorageSync(KEY, all); } catch (e) { /* 存不下：这一次还在，下次按默认断行 */ }
  }
  return {
    put(run, stop, said) {
      const n = stopOf(stop), v = list(said).map(tidy).filter(Boolean).slice(-MAX.steps);
      if (!n || !v.length) return;
      const k = open(run);
      if (!k || (!mine[n] && Object.keys(mine).length >= MAX.stops)) return;
      mine = { ...mine, [n]: v };
      save(k);
    },
    all(run) { return open(run) ? mine : {}; },
  };
}

module.exports = { createInkMemory, KEY, MAX };
