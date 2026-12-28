// 盖章前后那几个跨页的画面：停着的时候把翻得到的先备好，翻不到的放掉。显卡里同时最多 MOST 张。只有数，不画、不碰 wx。
const MOST = 4;

/* book BOOK.md 的那本。tick(at, dir)：停在第 at 个跨页、上一下往 dir 翻的（1 往后，-1 往前），一次只备一张。
   sheets 前面各站几个，第 sheets 个是盖章；接着 tail() 个得到的、数、路线卡；再是清点。here 真：走到一半的书，没有盖章，那个位置是最近走过的站，也照样备、照样放，开书时已经备好。
   ready(i)：第 i 个跨页能不能翻出来；盖章、清点一直在。stale(i) 图到齐了，停着的时候重画。on() 有一张换好了 */
function createStock(book, on = () => {}, tail = () => 0, here = false) {
  const n = book.sheets || 0, ours = (i) => (i >= 0 && i < n) || ((here || i !== n) && i >= n && i <= n + tail()), have = new Set(here ? [n] : []), old = new Set(), bad = new Map(); // bad：画坏了几回，三回就不再试
  let job = null, displaced = false, redo = null, first = true, off = false, peak = 0;
  // 先是这一页，再是接着翻的那边，再是回头的那边；还装得下就多备一张，连着翻不用等
  const near = (at, d) => [at, at + d, at - d, at + 2 * d].filter(ours).slice(0, MOST);
  const drop = (i) => { have.delete(i); book.drop(i); };
  return {
    get busy() { return !!job; }, get peak() { return peak; }, get held() { return [...have]; },
    ready: (i) => !ours(i) || have.has(i),
    stale(i) { bad.delete(i); if (have.has(i) || job === i + 1) old.add(i); },
    // 路线卡插在清点之前：旧页号不能再翻。正在画的那张等画完再放。
    insert(i) {
      for (const k of have) if (k >= i) drop(k);
      for (const k of old) if (k >= i) old.delete(k);
      for (const k of bad.keys()) if (k >= i) bad.delete(k);
      if (job > i) displaced = true;
    },
    // most：这会儿最多备几张，等盖章的时候整图还都占着，少备一张
    tick(at, d, most = MOST) {
      if (job || off || !(n + tail() || here)) return;
      const want = near(at, d).slice(0, most);
      if (first) { first = false; for (let i = 0; i < n; i += 1) if (!want.includes(i)) book.drop(i); } // 开场连翻的那几张，用完了
      [...have].forEach((i) => { if (!want.includes(i)) drop(i); });
      const i = want.find((k) => !have.has(k) && !(bad.get(k) > 2)), again = i === undefined ? want.find((k) => have.has(k) && old.has(k)) : undefined, k = i === undefined ? again : i;
      if (k === undefined) { // 清点那一页要重排：别的都备好了、人还没翻到它
        if (!redo || at > n + tail()) return; const { said } = redo; redo = null; job = -1; Promise.resolve().then(() => !off && book.again(said)).catch(() => {}).then(() => { job = null; if (!off) on(n); }); return;
      }
      if (again !== undefined && have.size === MOST) { const far = want[want.length - 1]; if (far !== k) drop(far); } // 换画的时候新旧两张都在
      old.delete(k); job = k + 1; peak = Math.max(peak, have.size + 1);
      Promise.resolve().then(() => !off && book.load(k)).then(() => { if (!off) have.add(k); }, () => { if (!off && !have.has(k)) bad.set(k, (bad.get(k) || 0) + 1); }).then(() => {
        if (displaced) { displaced = false; have.delete(k); bad.delete(k); if (!off) book.drop(k); }
        job = null; if (!off) on(k);
      });
    },
    // 清点那一页结局那句要换（路线卡到了，写在那边）：停着的时候重排
    again(said) { redo = book.again ? { said } : null; },
    off() {
      off = true; redo = null; old.clear(); bad.clear();
      have.forEach(drop);
    },
  };
}

module.exports = { createStock, MOST };
