'use strict';
// 指认 → 选图或选择。字段是 pages/play/utils/playkit-questo.js 的 accusationKit 产出的，规则照旧组件 playkit-accusation。
// 纯函数，不判对错：过没过只看服务器给的 outcome。contract.js 把自己的 toList 传进来。
const MOST = 6;
const PICS = 4;                                          // 选图现在只摆得下四张，五六个人走选择
const AGAIN = '还不是这个人，继续调查';                    // 服务器没给话时，照旧组件
const str = (v) => (v == null ? '' : String(v));
const usable = (u) => /^(https:\/\/|\/(?!\/))/.test(str(u));   // 素材编号、http、空的都不能用

module.exports = (toList) => {
  const people = (k) => toList(k.suspects).filter((s) => s && s.id);
  const words = (v) => toList(v).filter((b) => b && b.kind === 'text' && b.text).map((b) => str(b.text)).join('\n');
  const said = (s) => toList(s.testimony).map((t) => str(t && t.text)).filter(Boolean);

  /** 要追加陈述的、开了全队投票的，新画面里没有这两件事，留旧画面 */
  function kindOf(k, dot) {
    const L = people(k);
    if (toList(k.slots).length || k.teamVoteOn || L.length < 2 || L.length > MOST) return '';
    if (!k.noPics && L.length <= PICS && L.every((s) => usable(s.avatar))) return 'image';
    return dot ? 'choice-dot' : 'choice';
  }

  /** 点开看的那几页：选择题先是每个人，然后线索板、开场的图、已经拿到的线索 */
  function pages(k, kind) {
    const who = kind === 'image' ? [] : people(k).map((s) => ({ title: str(s.name), text: [str(s.identity)].concat(said(s).map((t) => `「${t}」`)).filter(Boolean).join('\n'), img: usable(s.avatar) ? s.avatar : '', face: true })).filter((p) => p.text || p.img);
    const board = k.boardImg ? [{ title: '', text: '', img: k.boardImg, alt: str(k.boardAlt) || '线索板' }] : [];
    const open = toList(k.intro).filter((b) => b && b.kind === 'img' && b.img).map((b) => ({ title: '', text: '', img: b.img, alt: str(b.alt) }));
    const got = toList(k.clues).map((c) => ({ title: str(c.name), text: str(c.text), img: str(c.img) }));
    return who.concat(board, open, got).map((p, i) => Object.assign({ k: i }, p));
  }

  function question(k, base) {
    const L = people(k), pic = base.kind === 'image', P = pages(k, base.kind);
    return Object.assign(base, {
      from: 'accusation', q: str(k.title || base.q), body: words(k.intro), judge: true,
      options: L.map((s) => Object.assign({ id: str(s.id), label: str(s.name) }, pic ? { img: s.avatar, alt: str(s.name) } : {})),
      suspects: L.map((s) => ({ id: str(s.id), name: str(s.name), identity: str(s.identity), testimony: said(s), avatar: str(s.avatar) })),
      boardImg: str(k.boardImg), boardAlt: str(k.boardAlt), clues: toList(k.clues).slice(),
      pages: P, file: !P.length ? '' : pic ? '线索' : '档案',
    });
  }

  function receipt(k, fail) {
    const all = k.outcome === 'SOLVED' || k.outcome === 'EARLY', lose = k.outcome === 'FAILED', bad = !k.pending && !all && !lose && (k.outcome === 'WRONG' || !!k.wrongAttempt);
    const text = all || lose ? words(k.screen) || str(k.outcomeLabel) : bad ? [str(k.retryNote) || AGAIN, str(k.closeLine)].filter(Boolean).join('\n') : '';
    return { seq: Number(k.attempts) || 0, ok: all, all, over: !all && (lose || !!k.terminal), text, pick: str(k.lastPick), answer: '', picks: [], answers: [], rule: 0, wrong: null, cool: Number(k.mistakeCooldownSec) || 0, fail };
  }

  /**
   * 指认的 kit 没有 attempts：交过以后 version 变了、又有了结论，才算判了一次。t 由外壳留着，t.wait = 交出去了还没结论。
   * 回 {t, kit}；kit 上补 attempts、finished（收了马上能按「继续」）、noPics（有图取不到，整题走选择）。
   */
  function count(t0, k) {
    const id = [k.sessionId, k.nodeId].join('|'), told = !k.pending && (!!k.outcome || !!k.wrongAttempt);
    let t = t0;
    if (!t || t.id !== id) t = { id, n: told ? 1 : 0, v: k.version, wait: !!k.pending, miss: false, noPics: false };
    else if (k.version !== t.v) { t.v = k.version; if (k.pending) t.wait = true; else if (t.wait && told) { t.n += 1; t.wait = false; } }
    return { t, kit: Object.assign({}, k, { noPics: t.noPics, finished: k.outcome === 'FAILED' }, k.attempts == null ? { attempts: t.n } : {}) };
  }
  return { kindOf, question, receipt, count, pages, usable };
};
