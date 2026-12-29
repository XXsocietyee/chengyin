/* 正文里那颗骰子：排版、状态、示范的时间。纯函数，不碰 wx，输赢和点数只认传进来的 die。 */

/* ---------- 排版：一个字一格，标点跟着前一个字，骰子跟着最后一格，永远不会单独掉到下一行 ---------- */
const NO_START = '，。、；：！？”’」』）》】〉〕％…—·～,.;:!?)]}%';
const NO_END = '“‘「『（《【〈〔([{';
const JOIN = /^[\u200d\ufe0e\ufe0f\u0300-\u036f\u20e3]|^[\u{1f3fb}-\u{1f3ff}]/u;
const WORD = /^[A-Za-z0-9'’&@#$_\-+/\u00c0-\u024f]$/;
const MAX = 12;   // 一格最多几个字：再长就让它断开，免得撑出屏幕

function pieces(text) {
  const out = [];
  let word = false;
  let hold = false;   // 前一个是左引号、左括号：后面的字接着写
  Array.from(String(text || '')).forEach((ch) => {
    const last = out[out.length - 1];
    if (ch === '\n') { out.push({ t: '', br: true }); word = false; hold = false; return; }
    const w = WORD.test(ch);
    const len = last && !last.br ? Array.from(last.t).length : 0;
    const zwj = len && last.t.slice(-1) === '\u200d';
    const glue = len && (JOIN.test(ch) || zwj || (len < MAX && (hold || (w && word) || NO_START.includes(ch) || (ch === ' ' && last.t.slice(-1) !== ' '))));
    if (glue) last.t += ch;
    else out.push({ t: ch, br: false });
    if (!JOIN.test(ch)) { hold = NO_END.includes(ch); word = w; }
  });
  return out.map((p, i) => ({ i, t: p.t, br: p.br }));
}

/* 句号让位给骰子；引号、叹号、问号、省略号都留着，骰子跟在后面 */
const dropStop = (text) => String(text || '').replace(/\s+$/, '').replace(/。$/, '');

function layout(text, withDie) {
  const all = pieces(withDie ? dropStop(text) : text);
  const last = all[all.length - 1];
  return withDie && last && !last.br ? { head: all.slice(0, -1), tail: last.t } : { head: all, tail: '' };
}

/* ---------- 状态 ---------- */
const KINDS = ['mid', 'end'];
const STATES = ['idle', 'opening', 'done'];
function norm(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const die = d.die && typeof d.die === 'object' ? d.die : null;
  const kind = KINDS.includes(d.kind) ? d.kind : 'mid';
  let state = STATES.includes(d.state) ? d.state : '';
  if (state === 'done' && !die) state = '';   // 说掷完了却没有骰子：不编，只留正文
  return { kind, state, die, lone: !!d.lone, text: String(d.text || ''), miss: String(d.miss || ''), ask: String(d.ask || '') };
}

/* 画面上是哪一种：'' 没有骰子 | idle 能点 | busy 点过了等页面 | hole 藏着、位置留着 | done 点数 */
const slotOf = (d, locked) => (d.state === 'idle' ? (locked ? 'busy' : 'idle') : d.state === 'opening' ? 'hole' : d.state);

/* 只有页面从 opening 改回 idle 才解锁，别的更新都不解 */
const unlocks = (was, now) => was === 'opening' && now === 'idle';

/* 掷完以后要做什么。fresh：就在眼前掷完的，不是重进页面 */
function outcome(d, fresh, reduced) {
  if (d.state !== 'done') return null;
  const miss = d.kind === 'mid' && d.die.ok === false ? d.miss : '';
  const grow = !!miss && fresh && !reduced;
  return { miss, side: d.kind === 'mid' && d.die.ok === true, grow, wait: grow ? GROW.delay + GROW.ms : 0 };
}
const GROW = { delay: 250, ms: 520 };

/* 服务器的一局 → 本组件的 data。没轮到、没有这一掷，回 null，那一段照旧是普通正文 */
function fromRun(run, page) {
  const p = page || {};
  const kind = p.kind === 'end' ? 'end' : 'mid';
  if (!run || run.enabled === false) return null;
  const die = run[kind] || null;
  const ask = (run.say && run.say[kind]) || '';
  const base = { kind, text: p.text || '', ask };
  if (die && die.final) return { ...base, state: 'done', die, miss: (kind === 'mid' && run.miss) || '' };
  if (die) return { ...base, state: 'opening', die: null, miss: '' };   // 还在问要不要重掷：不显示点数，位置留着
  return run.canRoll === kind ? { ...base, state: 'idle', die: null, miss: '' } : null;
}

/* place.afterLine 从 1 数；这一站后面没那么多段，就落在最后一段 */
const lineIndex = (count, afterLine) => (count > 0 ? Math.min(Math.max(1, Math.floor(+afterLine) || 1), count) - 1 : -1);

/* ---------- 示范：照网页 3.4 秒一轮，前七成不动，后三成晃 ---------- */
const HINT = { first: 2380, every: 2380, steps: [[-16, 204], [12, 272], [-5, 272], [0, 272]] };
const HINT_MS = HINT.steps.reduce((s, k) => s + k[1], 0);
/* h = { on: 从什么时候起看得见（看不见为 null）, last: 上一次示范或碰它的时刻（没有为 null） } → 下一次的时刻，不用示范为 null */
function hintAt(h, slot, reduced) {
  if (reduced || slot !== 'idle' || h.on === null) return null;
  return h.last === null ? h.on + HINT.first : Math.max(h.last + HINT.every, h.on);
}

const SEEN = 700;   // 露出来多久才算看见，照网页

/* ---------- 最后一章尽头：跟着手指滚进来 ---------- */
// 起步 -270rpx：390 宽是 140 像素，网页 150；骰子大了一圈，再远滚着转的时候角会贴到屏边，320 宽要留够 8
// 滚进来四成就全亮：玩家常停在这里，半暗着像点不了（12-28 真机）
function rolled(p) {
  const q = Math.max(0, Math.min(1, +p || 0));
  return { x: Math.round((q - 1) * 270), rot: Math.round((q - 1) * 480), op: Math.round((0.25 + Math.min(1, q / 0.4) * 0.75) * 100) / 100 };
}

module.exports = { pieces, dropStop, layout, norm, slotOf, unlocks, outcome, GROW, fromRun, lineIndex, HINT, HINT_MS, hintAt, SEEN, rolled };
