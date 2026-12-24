/* 数据归一、一屏放下的预算、背面怎么分、示范什么时候来。都是纯函数。 */
const { petOf } = require('../../core/pet.js');
const { petArt } = require('../../skins/assets-manifest.js');

const text = (v) => (v === null || v === undefined ? '' : String(v).trim());
const list = (v) => (Array.isArray(v) ? v : []);

/* 句子里的 {pet} 换成名字；没有名字就把占位去掉，不把花括号露给玩家 */
const fillPet = (t, name) => text(t).replace(/\{pet\}/g, text(name));

const saidOf = (s, name) => {
  const q = typeof s === 'string' ? { text: s } : s;
  const t = q ? fillPet(q.text, name) : '';
  return t ? Object.assign({}, q, { text: t }) : null;
};
/* 本机记着这一句当时怎么写的，就带上；对不上就只有字 */
const inkOf = (q, inks) => {
  const k = q && inks && inks[q.stop];
  return k && k.text === q.text ? Object.assign({}, q, { fs: k.fs, lines: k.lines, dwell: k.dwell }) : q;
};
/* 结局最后一句：去掉破折号开头 */
const closingOf = (t, name) => fillPet(t, name).replace(/^——/, '').trim();

/* 站在卡上的是谁、哪一格：图的地址和格数只从素材表取；页面给了 img 就用给的 */
const STILL = { cheer: 0, sad: 4 };
function petCell(q, id) {
  if (!q || (!q.img && !q.mood)) return null;
  if (q.img) return q;
  const who = petOf(q.id || id).id;
  const mood = STILL[q.mood] === undefined ? 'cheer' : q.mood;
  const art = petArt(who, mood, 'small');
  const n = Number.isInteger(q.frame) && q.frame >= 0 && q.frame < art.frames ? q.frame : STILL[mood];
  return { id: who, name: q.name, mood, img: art.url, frame: { col: n % art.cols, row: Math.floor(n / art.cols), cols: art.cols, rows: Math.ceil(art.frames / art.cols), w: art.w, h: art.h } };
}

function normalize(data, props) {
  const d = data || {};
  const p = props || {};
  const pet = petCell(d.pet, p.pet);
  const name = text(p.petName) || text(d.pet && d.pet.name) || petOf((d.pet && d.pet.id) || p.pet).name;
  const back = d.back || {};
  return {
    pal: p.pal || 'default',
    kicker: text(d.kicker), take: fillPet(d.take, name),
    title: text(d.title), place: text(d.place), date: text(d.date),
    endingName: text(d.endingName), serial: text(d.serial), photo: text(d.photo),
    said: inkOf(saidOf(d.said, name), d.inks), sideSaid: inkOf(saidOf(d.sideSaid, name), d.inks), closing: closingOf(d.closing, name),
    dice: list(d.dice).filter(Boolean).slice(0, 3),
    actions: list(d.actions).filter((a) => a && a.type && text(a.text)).map((a) => ({ type: a.type, text: text(a.text) })),
    font: text(d.font), pet: pet ? Object.assign({}, pet, { name }) : null,
    back: { map: text(back.map), chapters: list(back.chapters).map(text).filter(Boolean), photos: list(back.photos).map(text).filter(Boolean).slice(0, 3), note: fillPet(back.note, name) },
  };
}

/* ---------- 一屏放下：标题、卡、按钮。top 是状态栏和胶囊以下能用的第一行，bottom 是底部安全区 ---------- */
const HEAD = { kicker: 12, title: 31, gap: 8 };
function fitScreen(o) {
  const w = o.width;
  const h = o.height;
  const top = o.top || 0;
  const n = o.actions || 0;
  const foot = Math.max(12, o.bottom || 0);
  const head = (o.kicker ? HEAD.kicker : 0) + (o.take ? HEAD.title : 0) + (o.kicker && o.take ? HEAD.gap : 0);
  const plan = (pair) => {
    const bh = pair ? 46 : 50;
    const rows = !n ? 0 : pair && n > 1 ? 2 : n;
    const acts = rows ? rows * bh + (rows - 1) * 10 : 0;
    const room = h - top - head - acts - foot;
    /* 标题上、标题和卡、卡和按钮，三道缝至少各 10 */
    const seams = (head ? 1 : 0) + 1 + (rows ? 1 : 0);
    const k = Math.min(w / 390, (w - 48) / 300, (room - seams * 10) / 420);
    return { pair: pair && n > 2, bh, acts, room, seams, k };
  };
  const tall = plan(false);
  const p = tall.k >= Math.min(w / 390, (w - 48) / 300) * 0.96 ? tall : plan(true);
  const k = Math.max(0.3, p.k);
  const cardH = 420 * k;
  const gap = Math.max(0, p.room - cardH) / p.seams;
  const headTop = top + (head ? Math.min(gap, 22) : 0);
  const actsTop = h - foot - p.acts;
  /* 卡居中在标题和按钮之间；胶囊下面不留一大块空 */
  const from = head ? headTop + head : top;
  const cardTop = Math.round(from + (actsTop - from - cardH) / 2);
  return { scale: k, headTop, head, cardTop, cardLeft: (w - 300 * k) / 2, cardW: 300 * k, cardH, actsTop, actsH: p.acts, btnH: p.bh, pair: p.pair, bottom: actsTop + p.acts };
}

/* ---------- 背面：地图、走过的章节、最后一行是支线写过的话或原来的记录 ---------- */
function backPlan(b, hasNote) {
  const n = b.chapters.length;
  const cols = n > 6 ? 2 : 1;
  const rows = Math.ceil(n / cols);
  /* 地图照网页 190 高；章节多了先让地图矮一点 */
  const foot = hasNote || b.photos.length ? 68 : 0;
  const mapH = b.map ? Math.max(80, Math.min(190, (foot ? 304 : 360) - rows * 26)) : 0;
  const chsTop = 16 + (mapH ? mapH + 9 : 0);
  return { cols, chsTop, chapterW: cols === 2 ? 132 : 268, mapH, footTop: chsTop + (rows ? rows * 26 + 1 : 0) };
}

/* ---------- 示范：落稳以后一次，五秒没碰再一次，一碰就停 ---------- */
const HINT = { first: 500, again: 5000, times: 2 };
/* s = { ready: 落稳的时刻, shown: 演过几次, last: 上次演的时刻, touched, reduced } → 还要等几毫秒；不再演返回 -1 */
function hintIn(s, now) {
  if (s.reduced || s.touched || !s.ready || s.shown >= HINT.times) return -1;
  const at = s.shown ? s.last + HINT.again : s.ready + HINT.first;
  return Math.max(0, at - now);
}

/* 读屏念的一整张卡 */
function spoken(d, labels) {
  const say = d.said ? '你写的：' + d.said.text : d.closing;
  return [d.title, say].concat(labels).concat([d.endingName, d.place, d.date, d.serial]).filter(Boolean).join('，');
}

module.exports = { fillPet, petCell, normalize, fitScreen, backPlan, hintIn, HINT, spoken };
