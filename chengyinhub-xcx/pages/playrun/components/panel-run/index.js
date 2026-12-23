// 把一局掷骰变成现有面板认得的样子。数都是服务器给的，没给的那一格不出
const { petOf } = require('../../core/pet.js');
const { statRows } = require('./_stub-stat.js');

const GRADED = ['choice', 'image', 'spell', 'order', 'match', 'sorting', 'estimate']; // 合同第 3 节：有对错的题
const KEEP = { paper: 'paper', stardust: 'token', survival: 'pin', cyber: 'ticket' };
const text = (v) => (v ? String(v).trim() : '');
const plain = (v) => text(v).replace(/^\s*\d+\s*[·.、]\s*/, '');

// 结局的名字：按服务器定的结局代码找；这条线没有结局章，就写这一版的第一句
function endingOf(run, endings) {
  const e = run.ending;
  if (!e) return '';
  const hit = e.endingId && endings.find((x) => x && x.title && x.code === e.endingId);
  return hit ? text(hit.title).replace(/^结局\s*·\s*/, '') : text((e.lines || [])[0]);
}

// 这一趟
function recap(v, run, src) {
  const { nodes, endings, sec, km, kind, achievements } = src;
  const t = run.tally;
  const scored = nodes.some((n) => n.puzzleScore !== null && n.puzzleScore !== undefined);
  const graded = run.answers.filter((a) => GRADED.includes(a.kind)).length;
  const shots = nodes.filter((n) => n.picUrl).length;
  const got = nodes.filter((n) => n.done && !n.skipped && n.completionMode !== 'SKIPPED');
  const chips = [
    t && graded && t.first >= graded ? '全程一次答对' : '',
    run.stat && run.stat.hp >= run.caps.hp ? '生命值全满' : '',
    shots ? `拍了 ${shots} 张` : '',
    ...(achievements || []).map((a) => text(a && (a.name || a.title || a))),
  ].filter((c, i, all) => c && all.indexOf(c) === i);
  const dice = [run.start, run.mid, run.end].filter((d) => d && d.final);
  return { ...v,
    score: scored ? v.score : null,
    line: scored ? v.line : '',
    facts: [
      t && { v: `${t.act}/${nodes.length}`, k: '走过的站' },
      text(km) && { v: text(km), k: '公里' },
      sec > 0 && v.facts.find((f) => f.k === '分钟'),
      t && { v: `${t.first}`, k: '一次答对' },
    ].filter(Boolean),
    dice: dice.length ? { dice } : null,
    ending: endingOf(run, endings),
    chips, noChips: !chips.length,
    stamps: v.stamps.replace(/\d+ \/ \d+$/, `${got.length} / ${nodes.length}`),
    keepKind: KEEP[kind] || '',
    keeps: KEEP[kind] && got.length ? got.map((n, k) => ({ k, t: plain(n.name).slice(0, 12) })) : null };
}

// 我的游玩记录
function record(v, run, { nodes }) {
  const t = run.tally;
  const mine = { 站: t && `完成 ${t.act} / ${nodes.length} 站`, 答: t && `一次答对 ${t.first} 题 · 答错 ${t.wrong} 次` };
  return { ...v, rows: v.rows.map((r) => (r.i in mine ? { ...r, t: mine[r.i] } : r)).filter((r) => r.t) };
}
const sheet = (kind, v, run, src) => ({ recap, record }[kind] || ((x) => x))(v, run, src);

// 提示：只有现在该去的那一站能换
function hint(run, nodeId) {
  const { now, nodeId: here } = run.road;
  if (!now || `${here}` !== `${nodeId}`) return null;
  const gift = run.gifts.some((g) => g.stop === now && g.k === 'hint' && g.n > 0);
  return { stop: now, swaps: run.swaps, pet: gift ? petOf(run.pet).name : '', luck: run.stat ? run.stat.luck : 0 };
}
// 下一条提示的按钮。免不免费看服务器标的（row.dice），手机不推
const pay = (rows, h) => rows.map((row) => {
  const { pay: _p, luck: _l, ...r } = row;
  if (!h) return r;
  if (r.state === 'free' && r.dice) return { ...r, pay: h.pet ? `${h.pet}换来的，免费` : '免费' };
  return r.state === 'cost' && !r.answer ? { ...r, luck: { off: h.luck < 1 } } : r;
});
// 这一站现在能拿几分
const score = (raw) => (raw && raw.scoreState !== 'NOT_SCORED' && Number.isFinite(raw.netScore) ? `${raw.netScore} 分` : '');

// 我的状态
function char(run, { names, total, actions }) {
  const t = run.tally;
  const rows = statRows(run, names);
  const seen = {};
  return {
    attributes: rows.map((r) => ({ stateKey: r.key, label: r.name, value: r.value, max: r.max, percent: r.max ? (r.value / r.max) * 100 : 0 })),
    kinds: ['hp', 'sta', 'luck'],
    prog: { done: t ? t.act : 0, total, right: t ? t.first : null },
    facts: [
      Number.isFinite(actions) && { v: `${actions}`, k: '行动次数' },
      t && { v: `${t.act}/${total}`, k: '走过的站' },
      t && { v: `${t.first}`, k: '一次答对' },
    ].filter(Boolean),
    // 面板拿字当 wx:key，同一句出现第二次时垫一个看不见的字
    log: (run.log || []).slice(0, 4).map((l) => { seen[l.text] = (seen[l.text] || 0) + 1; return l.text + '\u200b'.repeat(seen[l.text] - 1); }),
  };
}

module.exports = { sheet, hint, pay, score, char };
