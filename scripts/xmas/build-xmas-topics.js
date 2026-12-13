#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * 圣诞寻树 (Christmas tree hunt) — offline generator, 2026-12-07 prototype → product transfer.
 *
 * Reads the owner-approved prototype data (story.json / trees.json / paths.json, copied into
 * assets/xfer-20261207/xmas/data/) and writes:
 *   1. sql/draft_20261207_xmas_tree_hunt_31_topics.sql      one official topic per walking route (13 since 2026-12-07; the
 *                                                           file name and the 31-slot id range are kept from the first cut)
 *   2. chengyinhub-xcx/subpackageJourney/data/xmas-tree-hunt.js  city → route picker data (GCJ-02 / WGS for hk+mo)
 *   3. chengyinhub-xcx/pages/play/utils/xmas-topics.js        the topic ids (play-page theme gate fallback)
 *   4. assets/xfer-20261207/xmas/CREDITS.md                   every photo's Commons author / licence / source
 *   5. docs/handoff/xfer-20261207-oss-manifest-xmas.json            local path → OSS key (this lane's own file; looks/games lanes have -looks/-games)
 *   6. chengyinhub-xcx/subpackageJourney/pages/xmas/xmas-book.js   the 图鉴 / map extras of every tree of a visible city: [full name, image, paid, shop, one line]
 *   7. sql/draft_20261214_xmas_moments.sql                         chapter moments (story.json chapters[].moments) as an incremental migration on top of the seed
 *
 * To add a tree or a city later (2026-12-08): see scripts/xmas/README.md — edit assets/xfer-20261207/xmas/data/trees.json
 * (and paths.json for a route), drop the photo into assets/xfer-20261207/xmas/img/, run this script, then re-bake the
 * city's map with scripts/xmas/bake-xmas-maps.js.
 *
 * The slotting re-uses the prototype's xmGame (web/src/world/xmasgame.js) one to one:
 *   - the route's trees are walked in route order; trees beyond the photo moments (tree_moments, one per Christmas-tree
 *     passage of the owner's script, 8 since 2026-12-12) become 路过 stops spread over stave one; the last tree is always
 *     the last moment, the others fill the moments by their `rank` (lowest first) and keep route order; a moment without
 *     a tree reads its `alt` paragraph ('' = nothing) and has no stop; a moment's `img` is shown before its `before` paragraph;
 *   - the last stave closes with the choice (a branch kit, ADD_TAG tag.xmas_future / tag.xmas_past);
 *   - the two endings are chapters whose blocks carry the object-form `when` (server ignores the array form).
 *
 * Owner decision 2026-12-07: only this year's (2026) trees. Cities marked "hidden": true in trees.json (哈尔滨 / 天津 /
 * 青岛 / 西安 until each has ≥5 confirmed 2026 trees) stay in the data but are skipped here: no topic, no picker entry,
 * no image. Topics are numbered over the visible routes in file order (T = ID_BASE + 100·k), so the count went
 * 31 → 13 (7 cities) and ids 9920001–9921201 are in use; ID_LAST still closes the 31-slot range reserved for this seed.
 *
 * usage:
 *   node scripts/xmas/build-xmas-topics.js                 # regenerate from the copied data
 *   node scripts/xmas/build-xmas-topics.js --source <web>  # first refresh data + images from the prototype's web/ folder
 *   node scripts/xmas/build-xmas-topics.js --check         # fail if any output would change (CI / test)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const ASSET_DIR = path.join(ROOT, 'assets', 'xfer-20261207', 'xmas');
const DATA_DIR = path.join(ASSET_DIR, 'data');
const IMG_DIR = path.join(ASSET_DIR, 'img');
const OUT_SQL = path.join(ROOT, 'sql', 'draft_20261207_xmas_tree_hunt_31_topics.sql');
const OUT_CLIENT = path.join(ROOT, 'chengyinhub-xcx', 'subpackageJourney', 'data', 'xmas-tree-hunt.js');
const OUT_BOOK = path.join(ROOT, 'chengyinhub-xcx', 'subpackageJourney', 'pages', 'xmas', 'xmas-book.js');
const OUT_ENTRY = path.join(ROOT, 'chengyinhub-xcx', 'subpackageRoam', 'utils', 'xmas-entry.js');
const OUT_TICKET = path.join(ROOT, 'chengyinhub-xcx', 'pages', 'topic', 'utils', 'xmas-ticket.js');
const OUT_PLAY = path.join(ROOT, 'chengyinhub-xcx', 'pages', 'play', 'utils', 'xmas-topics.js');
const OUT_CREDITS = path.join(ASSET_DIR, 'CREDITS.md');
const OUT_MANIFEST = path.join(ROOT, 'docs', 'handoff', 'xfer-20261207-oss-manifest-xmas.json');
const OUT_MOMENTS = path.join(ROOT, 'sql', 'draft_20261214_xmas_moments.sql');

const OSS_BASE = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/';
const OSS_PREFIX = 'upload/xfer-20261207/xmas/';
const SEED_TAG = 'seed_xmas_tree_hunt_20261207';
const MEMBER_ID = 100000;          // platform account (official topics, see migration_seed_official_solo_story_topics_20260823)
const PRICE = '9.90';              // owner decision 2026-12-06: ¥9.9 per route
// owner 2026-12-10: on sale 12.15–1.5. Same shape as the live official paid themes: lifecycle 3 (售票中), fee 0 (platform route),
// selling_started_at / sale_end_at, no start_date (pass valid from purchase, standard refund rule); end_date = last day to play.
const SALE_FROM = '2026-12-15 00:00:00';
const SALE_TO = '2027-01-03 23:59:59';   // owner 2026-12-13: ends 1.3 (most mall trees come down 1.3)
/* fresh id range (31 slots reserved, the visible routes use the first ones): topic T = 9920001 + 100·k (k = 0..30), chapters T+10.., nodes T+20.., templates T+40..
   (the 20 official topics use 9913001–9915151 the same way; nothing in the repo uses 9920001–9923099). */
const ID_BASE = 9920001;
const ID_STEP = 100;
const ID_LAST = ID_BASE + ID_STEP * 31 - 1;
const XM_CPM = 250;                // characters a minute, unhurried reading (prototype XM_CPM)
const SEAT_MIN = 20;               // a stretch of story this long gets a "sit down" line after the stop
/* 2026-12-14 章内时刻(story.json chapters[].moments):不带坐标的故事玩法节点。已上线的站 / 模板 id 按位置排在 T+20.. / T+40..(最多 20),
   新节点不改它们的编号,另起两段:节点 T+60..T+79、模板 T+80..T+99;正文里的位置靠 node 块插在锚点段落之后,游玩顺序靠 sort_id(见 momentsOf)。 */
const MOMENT_NODE = 60;
const MOMENT_TPL = 80;
const MOMENT_TAG = 'seed_xmas_moments_20261214';
const TAG_FUTURE = 'tag.xmas_future';
const TAG_PAST = 'tag.xmas_past';
/* Arthur Rackham's plates for A Christmas Carol (1915, public domain): chapter faces as in the prototype XM_PLATES */
const PLATES = { chapters: ['rk-041', 'rk-079', 'rk-133', 'rk-157', 'rk-187', 'rk-183'], cover: 'rk-107', card: 'rk-079', extra: ['rk-035'] };
const ADCODE = { sh: '310100', hk: '810000', mo: '820000', hrb: '230100', bj: '110100', sz: '440300', gz: '440100', cd: '510100', qd: '370200', tj: '120100', xa: '610100' };
const WGS_CITIES = new Set(['hk', 'mo']);   // Tencent maps draw Hong Kong / Macau without the GCJ-02 offset
const ROUTE_COLOURS = ['#7CC8FF', '#FF8FB1', '#B9A2FF', '#7FE3C4', '#FFB27A', '#E6E9F2'];
const LOOK = { style: 'STARDUST', params: { density: 'NORMAL', drift: 'SLOW', tone: 'WARM' }, transition: 'AUTO', storyFont: 'HAND', palette: 'XMAS' };

/* ------------------------------------------------------------------ helpers */
const ossUrl = (rel) => OSS_BASE + OSS_PREFIX + rel;
/* 2026-12-08: Xiaohongshu photos keep their `xhs/<noteId>-<k>.jpg` name (the lead stages them under img/xhs/); every other image is flat under img/ */
const XHS = (file) => String(file || '').indexOf('xhs/') === 0;
const imgRel = (file) => (XHS(file) ? 'img/' + file : 'img/' + path.basename(file));
const isXhsImg = (im) => !!(im && XHS(im.file));
const plateUrl = (n) => ossUrl('img/' + n + '.jpg');
const short = (t) => (t ? String(t.name).split(' · ')[0] : '');
const hm = (m) => (m >= 90 ? (Math.round(m / 30) / 2) + ' 小时' : m + ' 分钟');
/* the owner's rule (no religious terms in any 圣诞寻树 text) also covers fields the prototype audit does not read
   (a route's start label): such a label falls back to the route's first tree, which is where every route starts */
const RELIGIOUS = /上帝|耶稣|基督|天主|教堂|礼拜堂|祷告|祈祷|天使|魔鬼|主保佑|法水|圣经|弥撒|阿门|谢恩/;
const startName = (r, trees) => (RELIGIOUS.test(r.start.name) ? short(trees[0]) : r.start.name);
const clip = (s, n) => { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

/* WGS-84 → GCJ-02 (the published national offset; same formula every Chinese map SDK documents) */
function wgsToGcj(lng, lat) {
  const a = 6378245.0, ee = 0.00669342162296594323;
  const tLat = (x, y) => { let r = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
    r += (20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2 / 3;
    r += (20 * Math.sin(y * Math.PI) + 40 * Math.sin(y / 3 * Math.PI)) * 2 / 3;
    r += (160 * Math.sin(y / 12 * Math.PI) + 320 * Math.sin(y * Math.PI / 30)) * 2 / 3; return r; };
  const tLng = (x, y) => { let r = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
    r += (20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2 / 3;
    r += (20 * Math.sin(x * Math.PI) + 40 * Math.sin(x / 3 * Math.PI)) * 2 / 3;
    r += (150 * Math.sin(x / 12 * Math.PI) + 300 * Math.sin(x / 30 * Math.PI)) * 2 / 3; return r; };
  let dLat = tLat(lng - 105, lat - 35), dLng = tLng(lng - 105, lat - 35);
  const rad = lat / 180 * Math.PI; let magic = Math.sin(rad); magic = 1 - ee * magic * magic; const sq = Math.sqrt(magic);
  dLat = (dLat * 180) / ((a * (1 - ee)) / (magic * sq) * Math.PI);
  dLng = (dLng * 180) / (a / sq * Math.cos(rad) * Math.PI);
  return [lng + dLng, lat + dLat];
}
const toMap = (cityId, lng, lat) => (WGS_CITIES.has(cityId) ? [lng, lat] : wgsToGcj(lng, lat));
const fix6 = (v) => Number(v).toFixed(6);
const r5 = (v) => Math.round(v * 1e5) / 1e5;

/* Douglas–Peucker in metres (local equirectangular) — keeps the walking line readable at ~10 m */
function simplify(pts, tolM) {
  if (pts.length < 3) return pts.slice();
  const lat0 = pts[0][1] * Math.PI / 180, kx = 111320 * Math.cos(lat0), ky = 110540;
  const P = pts.map(([x, y]) => [x * kx, y * ky]);
  const keep = new Array(pts.length).fill(false); keep[0] = keep[pts.length - 1] = true;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop(); let best = -1, idx = -1;
    const [ax, ay] = P[s], [bx, by] = P[e], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
    for (let i = s + 1; i < e; i++) { const d = Math.abs(dy * P[i][0] - dx * P[i][1] + bx * ay - by * ax) / L; if (d > best) { best = d; idx = i; } }
    if (best > tolM) { keep[idx] = true; stack.push([s, idx], [idx, e]); }
  }
  return pts.filter((_, i) => keep[i]);
}

function sqlStr(v) {
  if (v === null || v === undefined) return 'NULL';
  return "'" + String(v).replace(/\\/g, '\\\\').replace(/'/g, "''") + "'";
}
const sqlJson = (o) => sqlStr(JSON.stringify(o));

/* ------------------------------------------------------------------ inputs */
function refreshFromSource(web) {
  const src = path.join(web, 'src', 'data', 'xmas');
  fs.mkdirSync(DATA_DIR, { recursive: true });
  for (const f of ['story.json', 'trees.json', 'paths.json']) fs.copyFileSync(path.join(src, f), path.join(DATA_DIR, f));
  const trees = visible(JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'trees.json'), 'utf8')));
  const want = new Set(neededImages(trees).map((x) => path.basename(x.file)));
  fs.mkdirSync(IMG_DIR, { recursive: true });
  for (const f of fs.readdirSync(IMG_DIR)) if (!want.has(f)) fs.unlinkSync(path.join(IMG_DIR, f));
  for (const f of want) fs.copyFileSync(path.join(web, 'assets', 'xmas', 'img', f), path.join(IMG_DIR, f));
}

/* the story's illustrations (tree_moments[].img) are published like the plates */
const STORY_FOR_IMAGES = () => JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'story.json'), 'utf8'));

function loadData() {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'));
  /* ghosts.json(Lane B 2026-12-14,可选):early=true 把幽灵二选一挪到第二节末尾,后半程按所选幽灵加条件句;没有这个文件 = 老样子 */
  const ghosts = fs.existsSync(path.join(DATA_DIR, 'ghosts.json')) ? read('ghosts.json') : null;
  return { story: read('story.json'), trees: visible(read('trees.json')), paths: read('paths.json'), ghosts };
}

/* 幽灵提前(ghosts.json early=true):每条加的句子都带对象形 when(HAS_TAG 所选幽灵的标签),服务端按本局标签下发
   (ChapterBlockReadSupport.projectForPlayer),节点之后的句子要等这一站做完才放出来;没选的那个幽灵的话玩家拿不到。 */
const GHOST_KEYS = [['future', 'gf', TAG_FUTURE], ['past', 'gp', TAG_PAST]];
function ghostEarly(data) {
  const g = data.ghosts;
  if (!g || !g.early) return null;
  if (Number(g.afterChapter || 2) !== 2) throw new Error('ghosts.json: afterChapter only supports 2 (the past spirit must have been met)');
  for (const [k, , tag] of GHOST_KEYS) {
    const x = g.ghosts && g.ghosts[k];
    if (!x || x.tag !== tag) throw new Error('ghosts.json: ghosts.' + k + '.tag must be ' + tag);
    if (!x.before || !x.before.any || !x.after || !x.after.any) throw new Error('ghosts.json: ghosts.' + k + ' needs before.any / after.any');
    if (!Array.isArray(x.close) || !x.close.length) throw new Error('ghosts.json: ghosts.' + k + '.close is empty');
    if (!x.pick || !x.pick.title || !x.pick.body) throw new Error('ghosts.json: ghosts.' + k + '.pick needs title / body');
  }
  if (!g.choice || !Array.isArray(g.choice.lines) || !g.choice.lines.length || !g.choice.body) throw new Error('ghosts.json: choice.lines / choice.body missing');
  return g;
}

/* hidden cities (owner 2026-12-07: not enough confirmed 2026 trees yet) are kept in trees.json but never published */
function visible(trees) {
  return Object.assign({}, trees, { cities: trees.cities.filter((c) => !c.hidden) });
}

/* every picture a published topic, the route picker or the 图鉴 points at: every tree of a visible city, city covers, the Rackham plates */
function neededImages(trees) {
  const out = [], seen = new Set();
  const add = (file, meta) => { const b = imgRel(file); if (seen.has(b)) return; seen.add(b); out.push(Object.assign({}, meta || {}, { file: b })); };
  for (const p of PLATES.chapters.concat([PLATES.cover, PLATES.card], PLATES.extra)) add(p + '.jpg', { kind: 'plate', author: 'Arthur Rackham (1867–1939)', license: 'Public domain (published 1915; author died 1939)', src: 'A Christmas Carol, illustrated edition, William Heinemann, London 1915 — scans via Wikimedia Commons (exact file page not recorded by the prototype)' });
  for (const C of STORY_FOR_IMAGES().chapters) for (const m of C.tree_moments || []) if (m.img) add(m.img.file, { kind: 'plate', author: m.img.author, license: m.img.license, src: m.img.src });
  for (const c of trees.cities) {
    for (const b of c.bgs || []) add(b.file, b);
    for (const t of c.trees) if (t.img && t.img.file) add(t.img.file, Object.assign({ tree: t.name }, t.img));
  }
  return out;
}

/* ------------------------------------------------------------------ the route → topic builder (xmGame) */
function buildRoute(data, city, route, k) {
  const st = data.story;
  const T = ID_BASE + ID_STEP * k;
  const byId = new Map(city.trees.map((t) => [t.id, t]));
  const trees = route.stops.map((id) => byId.get(id)).filter(Boolean);
  if (trees.length !== route.stops.length) throw new Error(route.id + ': unknown stop');
  const N = trees.length;
  const moments = []; st.chapters.forEach((C, ci) => (C.tree_moments || []).forEach((m) => moments.push(Object.assign({ ci }, m))));
  const M = moments.length;
  const slot = new Array(M).fill(null);
  const nPass = Math.max(0, N - M), passT = trees.slice(0, nPass), momT = trees.slice(nPass);
  if (momT.length) {
    slot[M - 1] = momT[momT.length - 1];
    const mid = momT.slice(0, -1);
    const pref = [...Array(M - 1).keys()].sort((x, y) => (moments[x].rank || 0) - (moments[y].rank || 0) || x - y).slice(0, mid.length).sort((x, y) => x - y);
    pref.forEach((j, q) => { slot[j] = mid[q]; });
  }
  const chapters = [], nodes = [];
  const early = ghostEarly(data);
  let choiceBlock = null;
  let seq = 0;
  const textBlock = (key, content) => ({ key, type: 'text', content });
  const nodeOf = (t, ci, extra) => {
    const i = nodes.length, id = T + 20 + i, tplId = T + 40 + i;
    if (i >= 20) throw new Error(route.id + ': more than 20 stops');
    const n = Object.assign({ i, id, tplId, ci, tree: t, arrive: st.arrive[i % st.arrive.length], leave: st.leave[i % st.leave.length] }, extra);
    nodes.push(n); return n;
  };
  st.chapters.forEach((C, ci) => {
    const cid = T + 10 + ci, blocks = [];
    let bk = 0;
    const tkey = () => 't' + String(++bk).padStart(3, '0');
    blocks.push({ key: 'plate', type: 'image', url: plateUrl(PLATES.chapters[ci]), altText: '插画：Arthur Rackham，1915' });
    if (ci === 0) {
      blocks.push({ key: 'cap-open', type: 'cap', cap: 'open', content: st.intro.description });
      st.intro.lines.forEach(([, t]) => blocks.push(textBlock(tkey(), t)));
    }
    const late = !!early && ci >= 2;   // 选完幽灵之后的两节
    /* 每个幽灵一句(或几句)条件正文;key = g{f|p}-{位置},与原有 t### / n## 不冲突,原有块的 key 一个都不变(配音按块挂着) */
    const ghostLines = (pos, pick) => GHOST_KEYS.forEach(([k, p, tag]) => {
      const v = pick(early.ghosts[k]);
      (Array.isArray(v) ? v.map((x) => (Array.isArray(x) ? x[1] : x)) : v ? [v] : []).forEach((t, q, a) =>
        blocks.push({ key: p + '-' + pos + (a.length > 1 ? '-' + (q + 1) : ''), type: 'text', content: t, when: { op: 'HAS_TAG', value: tag } }));
    });
    if (late) ghostLines('o' + (ci + 1), (x) => (x.open || {})[String(ci + 1)]);
    const here = moments.map((m, j) => ({ m, j })).filter((x) => x.m.ci === ci);
    const putMoment = (x) => {
      x.m.lines.forEach(([, t]) => blocks.push(textBlock(tkey(), t)));
      const n = nodeOf(slot[x.j], ci, { badge: x.m.badge, badgeNo: x.j + 1 });
      const nk = 'n' + String(n.i + 1).padStart(2, '0');
      if (late) ghostLines('b' + nk, (g) => (g.before[x.m.badge] || g.before.any));
      blocks.push({ key: nk, type: 'node', nodeId: n.id });
      if (late) ghostLines('a' + nk, (g) => (g.after[x.m.badge] || g.after.any));
    };
    const BL = [C.open_lines].concat(C.beat_lines), passAt = {};
    if (ci === 0 && passT.length) passT.forEach((t, q) => { const at = Math.min(BL.length - 1, Math.round((q + 1) * BL.length / (passT.length + 1))); (passAt[at] = passAt[at] || []).push(t); });
    BL.forEach((B, bi) => {
      (passAt[bi] || []).forEach((t) => { const n = nodeOf(t, ci, { passBy: true }); blocks.push({ key: 'n' + String(n.i + 1).padStart(2, '0'), type: 'node', nodeId: n.id }); });
      B.forEach(([, x]) => {
        here.filter((h) => h.m.img && !h.imgDone && x.startsWith(h.m.img.before)).forEach((h) => { h.imgDone = true; blocks.push({ key: 'img' + String(h.j + 1).padStart(2, '0'), type: 'image', url: ossUrl(h.m.img.file), altText: h.m.img.alt }); });
        const hit = here.find((h) => h.m.anchor !== 'END' && !h.done && x.startsWith(h.m.anchor));
        if (hit && !slot[hit.j]) { hit.done = true; if (hit.m.alt) blocks.push(textBlock(tkey(), hit.m.alt)); return; }
        blocks.push(textBlock(tkey(), x));
        if (hit) { hit.done = true; putMoment(hit); }
      });
    });
    here.filter((h) => !h.done).forEach((h) => { if (slot[h.j]) putMoment(h); });
    if (early && ci === 1 && st.choice) {
      /* 选择挪到过去之灵这一节的末尾;节点最后才建(nodeOf 按建的顺序发 id),所以每一站的 id 与老种子一致,选择站仍是最后一个 id */
      early.choice.lines.forEach(([, t], q) => blocks.push({ key: 'gc' + (q + 1), type: 'text', content: t }));
      choiceBlock = { key: null, type: 'node', nodeId: null };
      blocks.push(choiceBlock);
    }
    if (ci === st.chapters.length - 1 && st.choice) {
      /* 原来的「两个幽灵都在等着……你跟谁走？」紧跟最后一站,线上这一块带着配音:幽灵提前后它原地不动(key / 正文 / 配音都不变),
         后面接所选幽灵的那一句,把这个问题答成第二节就做过的选择 */
      st.choice.lines.forEach(([, t]) => blocks.push(textBlock(tkey(), t)));
      if (early) ghostLines('end', (g) => g.close);
      else {
        const n = nodeOf(null, ci, { choice: true });
        blocks.push({ key: 'n' + String(n.i + 1).padStart(2, '0'), type: 'node', nodeId: n.id });
      }
    }
    // 页面按「第一章…」给章节编号,名字里再带「第一节 ·」会印成「第一章 · 第一节 · …」;
    // total_time = 本章朗读时长(秒):没有站的章(三棵树的路线上第三节)不写时长会被页面当成结局藏掉。
    const chars = blocks.reduce((a, x) => a + ((x.type === 'text' || x.type === 'cap') && !x.when ? String(x.content).length : 0), 0);
    chapters.push({ id: cid, sort: ci + 1, name: C.name.replace(/^第[一二三四五六七八九十]+节\s*·\s*/, ''), description: C.description || '', img: plateUrl(PLATES.chapters[ci]), blocks, secs: Math.max(60, Math.round(chars / XM_CPM) * 60) });
  });
  if (choiceBlock) {
    const n = nodeOf(null, 1, { choice: true });
    choiceBlock.key = 'n' + String(n.i + 1).padStart(2, '0');
    choiceBlock.nodeId = n.id;
  }
  /* 走的顺序 = 各章块流里 node 块的顺序(老种子就是建的顺序;幽灵提前后选择站排在第二节末尾):sort_id 与 unlock_after_node_id 按它排 */
  const walk = [];
  chapters.forEach((ch) => ch.blocks.forEach((b) => { if (b.type === 'node') walk.push(nodes.find((n) => n.id === b.nodeId)); }));
  if (walk.length !== nodes.length) throw new Error(route.id + ': node blocks do not cover every stop');
  walk.forEach((n, q) => { n.sort = q + 1; n.after0 = q ? walk[q - 1].id : null; });
  /* the two endings — every block conditioned (object form) so a player only ever reads the ending they chose,
     even if the journey ending config were missing and both chapters showed up as plain chapters */
  const endings = [[st.ending, TAG_FUTURE, st.reward, 4, 'xmas_future'], [st.ending2, TAG_PAST, st.reward2, 5, 'xmas_past']].map(([E, tag, reward, ci, code]) => {
    const when = { op: 'HAS_TAG', value: tag };
    const blocks = [{ key: 'plate', type: 'image', url: plateUrl(PLATES.chapters[ci]), altText: '插画：Arthur Rackham，1915', when }];
    E.lines.forEach(([, t], i) => blocks.push({ key: 'e' + String(i + 1).padStart(3, '0'), type: 'text', content: t, when }));
    if (reward) blocks.push({ key: 'reward', type: 'text', who: reward.seal, content: '收下' + reward.name + '。' + reward.line, when });
    return { id: T + 10 + ci, sort: ci + 1, name: E.name, description: E.description || '', img: plateUrl(PLATES.chapters[ci]), blocks, code, tag, reward };
  });
  /* minutes of story after each stop until the next one: a long stretch gets a "sit down" line right after the stop
     (the server releases blocks after a node only once that node is done — so the line shows when it is useful) */
  const flat = [];
  chapters.forEach((ch) => ch.blocks.forEach((b) => flat.push({ ch, b })));
  endings.slice(0, 1).forEach((ch) => ch.blocks.forEach((b) => flat.push({ ch, b, ending: true })));
  let last = null, acc = 0;
  const closeStretch = () => { if (last) last.after = Math.round(acc / XM_CPM); };
  flat.forEach(({ b, ending }) => { if ((b.type === 'text' || b.type === 'cap') && (!b.when || ending)) acc += String(b.content || '').length; else if (b.type === 'node') { closeStretch(); last = nodes.find((n) => n.id === b.nodeId); acc = 0; } });
  closeStretch();
  for (const ch of chapters) {
    for (let i = ch.blocks.length - 1; i >= 0; i--) {
      const b = ch.blocks[i]; if (b.type !== 'node') continue;
      const n = nodes.find((x) => x.id === b.nodeId);
      if (!n || n.choice || !(n.after >= SEAT_MIN)) continue;
      const eat = n.tree && Array.isArray(n.tree.eat) && n.tree.eat.length ? n.tree.eat[0] : '';
      n.seat = '下面这段故事约 ' + hm(n.after) + (eat ? '，适合在「' + eat + '」坐下来听。' : '，找个暖和的地方坐下来听吧。');
      /* 原型把这句画在走完的站卡上(.xnx__sit),不是故事里的一段:只写进节点的 fragment_text,站卡组件读它 */
    }
  }
  const storyChars = flat.reduce((a, { b, ending }) => a + ((b.type === 'text' || b.type === 'cap') && !ending && !b.when ? String(b.content).length : 0), 0)
    + st.ending.lines.reduce((a, [, t]) => a + t.length, 0);
  const storyMin = Math.round(storyChars / XM_CPM);
  const chapterMoments = momentsOf(st, T, route, trees, chapters, nodes, early);
  return { T, k, city, route, trees, nodes, walk, early: !!early, topicLine: early ? early.choice.topicLine : '', chapters, endings, moments: chapterMoments, storyMin, passCount: nPass, photoCount: nodes.filter((n) => n.badge).length };
}

/* 章内时刻:每个 moment 跟在本章第一段以 anchor 开头的正文后面。返回 { list, chapters }:
   list = 新节点(id / 模板 id / 章 / sort_id / 前置节点 / 模板配置),chapters = 每章插入点(插入前的块序号)与插入后的块。
   sort_id:服务端线性顺序是 章 sort → 节点 sort_id → id(RoutePlayOrder)。时刻取正文里前一个已有站的 sort_id(本章之前没有站就取它前面最近的一站,
   一个都没有取 0),同 sort_id 时 id 更大排在后面 —— 所以时刻排在前一站之后、下一站之前,已有站一行不动。
   集成 2026-12-14:已有站的 sort_id 用 Lane B 的走序(n.sort,选择站挪到第二节末尾后按块流重排),第二节的时刻都在选择站之前;
   幽灵提前时,第三、四节的时刻前后各加所选幽灵一句(ghosts.json ghosts.{future,past}.moments[时刻名].before / after,带 HAS_TAG when;
   没写的时刻不加,不退回 any —— any 是「去找下一棵树」的口吻,放在就地展开的故事玩法前后不对)。 */
function bearingDeg(a, b) {
  const R = Math.PI / 180, la1 = a[1] * R, la2 = b[1] * R, dl = (b[0] - a[0]) * R;
  const y = Math.sin(dl) * Math.cos(la2), x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dl);
  return Math.round((Math.atan2(y, x) / R + 360) % 360) % 360;
}
function momentsOf(st, T, route, trees, chapters, nodes, early) {
  const list = [], out = [];
  const last = trees[trees.length - 1], prev = trees[trees.length - 2] || last;
  const lastName = short(last);
  st.chapters.forEach((C, ci) => {
    const ch = chapters[ci], blocks = ch.blocks.slice(), inserts = [];
    (C.moments || []).forEach((m) => {
      const hits = ch.blocks.map((b, i) => ({ b, i })).filter((x) => x.b.type === 'text' && String(x.b.content).startsWith(m.anchor));
      if (hits.length !== 1) throw new Error(route.id + ' · moment ' + m.id + ': anchor 须在第 ' + (ci + 1) + ' 节正文里恰好出现一次（现在 ' + hits.length + ' 次）');
      inserts.push({ m, after: hits[0].i });
    });
    inserts.sort((x, y) => x.after - y.after);
    inserts.forEach((x) => {
      const j = list.length;
      if (j >= 20) throw new Error(route.id + ': 时刻超过 20 个');
      x.id = T + MOMENT_NODE + j; x.tplId = T + MOMENT_TPL + j; x.key = 'm' + String(j + 1).padStart(2, '0');
      const kit = JSON.parse(JSON.stringify(x.m.kit));
      if (kit.compass) {   // 未来之灵的手指:指向本路线最后一棵树(唯一确定的地点),方位按前一棵树 → 最后一棵树算
        kit.compass.bearing = bearingDeg([prev.lng, prev.lat], [last.lng, last.lat]);
        kit.compass.hint = clip('大致朝着' + lastName + '的方向', 60);
      }
      list.push({ j, id: x.id, tplId: x.tplId, ci, key: x.key, m: x.m, kit, after: x.after });
    });
    // 插入后的块:从后往前插,序号不乱。每个时刻插一组:[所选幽灵的前一句] + node + [后一句](后一句等这个时刻做完才下发)
    inserts.forEach((x) => {
      const late = !!early && ci >= 2, line = (pos) => (!late ? [] : GHOST_KEYS.map(([k, p, tag]) => {
        const t = ((early.ghosts[k].moments || {})[x.m.name] || {})[pos];
        return t ? { key: p + '-' + (pos === 'before' ? 'b' : 'a') + x.key, type: 'text', content: t, when: { op: 'HAS_TAG', value: tag } } : null;
      }).filter(Boolean));
      x.group = line('before').concat([{ key: x.key, type: 'node', nodeId: x.id, locationRequired: false }], line('after'));
    });
    inserts.slice().reverse().forEach((x) => blocks.splice(x.after + 1, 0, ...x.group));
    const choiceAt = blocks.findIndex((b) => b.type === 'node' && (nodes.find((y) => y.id === b.nodeId) || {}).choice);
    if (choiceAt >= 0 && inserts.some((x) => blocks.findIndex((b) => b.key === x.key) > choiceAt)) throw new Error(route.id + ': 第 ' + (ci + 1) + ' 节的时刻必须排在幽灵选择之前');
    /* 被切开的朗读段:voice 挂在章首 / 每站之后第一块正文上,一直读到下一个节点;时刻落在哪一段,哪一段就要重切 */
    const segOf = (at) => { for (let i = at; i >= 0; i--) { const b = ch.blocks[i]; if (b.type === 'node') { const n = nodes.find((y) => y.id === b.nodeId); return n.choice ? '选择' : (n.badge ? '「' + n.badge + '」' : short(n.tree)) + '之后'; } } return '章首'; };
    out.push({ id: ch.id, ci, before: ch.blocks, blocks, inserts: inserts.map((x) => ({ after: x.after, key: x.key, nodeId: x.id, group: x.group, anchor: ch.blocks[x.after].content, seg: segOf(x.after) })) });
  });
  /* 正文顺序走一遍:前一个已有站 → sort_id,前一个节点(已有或时刻)→ unlock_after_node_id */
  let prevStop = null, prevAny = null;
  out.forEach((c) => c.blocks.forEach((b) => {
    if (b.type !== 'node') return;
    const mm = list.find((x) => x.id === b.nodeId);
    if (mm) { mm.sort = prevStop ? prevStop.sort : 0; mm.unlockAfter = prevAny; prevAny = mm.id; return; }
    const n = nodes.find((x) => x.id === b.nodeId); prevStop = n; prevAny = n.id;
  }));
  return { list, chapters: out };
}

/* ------------------------------------------------------------------ facts shown to the player */
function rest(t) {
  const k = t.kind;
  if (k === 'mall' || (k === 'landmark' && /商场|广场|中心|城|汇/.test(t.name))) return '商场 · 洗手间 · 可歇脚';
  if (k === 'hotel') return '酒店大堂 · 可进去暖和';
  if (k === 'market') return '市集 · 有热饮';
  if (k === 'shop') return '小店 · 可以坐坐';
  return '';
}
const isOld = (t) => String(t.season || '').indexOf('2026') !== 0;
function routeFacts(city, r, fr) {
  const paid = fr.filter((t) => t.free === false), old = fr.filter(isOld);
  const indoor = fr.filter((t) => /mall|hotel|shop/.test(t.kind) || /商场|广场|中心/.test(t.name)).length;
  const shortest = Math.min(...city.routes.map((q) => q.km)) === r.km;
  const fit = shortest ? '路最短 · 适合带老人小孩' : indoor / fr.length >= 0.6 ? '室内多 · 好歇脚' : r.km >= 4 ? '路长一些 · 可以分两天走' : '边逛边走';
  const cold = city.id === 'hrb' ? '哈尔滨户外很冷，多在室内歇脚，注意保暖' : city.id === 'qd' ? '海边风大，记得围巾帽子' : '';
  return { paid, old, fit, cold, rest: fr.filter((t) => rest(t)).length };
}
// 业主 2026-12-10:购买页大标题只放主题名,标题上方一行「城市 · 区」(客户端从 address_name 的「…市…区·」前缀读),路线写进介绍开头。
function topicName() { return '圣诞颂歌'; }
const CITY_FULL = { hk: '香港特别行政区', mo: '澳门特别行政区' };
// 港澳地址不带区名:按起点所在区写死;内地从起点那棵树的地址取「…区」
const ROUTE_DISTRICT = { 'hk-a': '中西区', 'hk-b': '湾仔区', 'hk-c': '油尖旺区', 'hk-d': '油尖旺区', 'mo-c': '路氹城', 'mo-d': '路氹城', 'mo-e': '大堂区' };
function routeDistrict(r, trees) {
  if (ROUTE_DISTRICT[r.id]) return ROUTE_DISTRICT[r.id];
  const m = /^(\S{1,5}?区)/.exec(String((trees[0] && trees[0].addr) || ''));
  if (!m) throw new Error('route ' + r.id + ': no district in start address, add it to ROUTE_DISTRICT');
  return m[1];
}
function addressName(city, r, trees) { return (CITY_FULL[city.id] || city.name + '市') + routeDistrict(r, trees) + '·' + startName(r, trees) + '出发'; }
const OLD_CHOICE_LINE = '故事的最后有一个选择：跟哪个幽灵走，决定你读到哪一个结局。';
function topicDescription(story, city, r, b) {
  const f = routeFacts(city, r, b.trees);
  const parts = [];
  parts.push('路线：' + r.name + '\n' + b.trees.map(short).join(' → '));
  parts.push('准备好了吗？在热闹的城市里，一起走进狄更斯的《圣诞颂歌》：吝啬的万斯、马利的鬼魂、三个圣诞幽灵。一路上的圣诞树要你自己找：商场、橱窗、咖啡店里的都算，假树也算。每找到一棵，故事往下讲一段。');
  parts.push('从' + startName(r, b.trees) + '出发' + (r.start.how ? '（' + r.start.how + '）' : '') + '，走路约 ' + r.km + ' 公里、' + hm(r.mins) + '，沿途 ' + b.trees.length + ' 棵树，其中 ' + b.photoCount + ' 处拍照得徽章。');
  parts.push('故事约 ' + hm(b.storyMin) + '，比走路长，可以找个暖和的地方坐下来听；中途可以先退出，改天接着走。');
  if (f.rest) parts.push(f.rest + ' 处可以歇脚、上洗手间、暖和一下。');
  if (city.best_time) parts.push('建议：' + city.best_time + '。');
  if (f.paid.length) parts.push('收费：' + f.paid.map((t) => short(t) + (t.fee ? ' ' + t.fee : '')).join('；') + '。其余免费。');
  if (f.old.length) parts.push(f.old.length + ' 处是往年信息，以现场为准。');
  if (f.cold) parts.push(f.cold + '。');
  parts.push(b.topicLine || OLD_CHOICE_LINE);
  const xhs = b.trees.some((t) => isXhsImg(t.img)), commons = b.trees.some((t) => t.img && !isXhsImg(t.img));
  parts.push(story.credit + ' 插画：Arthur Rackham，1915。' + (!xhs ? '地点照片来自 Wikimedia Commons，作者与许可写在每一站。'
    : '地点照片来自' + (commons ? ' Wikimedia Commons 和' : '') + '小红书笔记，作者与来源写在每一站。'));
  return parts.join('\n');
}
function nodeTexts(city, n) {
  const t = n.tree;
  const tags = [t.free === false ? '需购票' + (t.fee ? ' · ' + t.fee : '') : '免费'];
  if (rest(t)) tags.push(rest(t));
  if (t.lights && t.lights !== 'unknown') tags.push(t.lights);
  if (t.height_m) tags.push('约 ' + t.height_m + ' 米');
  if (isOld(t)) tags.push('往年信息 · 以现场为准');
  const credit = !t.img ? '' : isXhsImg(t.img) ? '照片：' + (t.img.author || '小红书') + ' · ' + t.img.src : '照片：' + (t.img.author || '佚名') + ' / Wikimedia Commons / ' + (t.img.license || '');
  const say = t.say || t.style || '';
  const desc = [say, tags.join(' · '), credit].filter(Boolean).join('\n');
  const tip = t.photo ? '最佳机位' + (t.photo_time ? ' · ' + t.photo_time : '') + '：' + t.photo : '';
  const warm = Array.isArray(t.eat) && t.eat.length ? '顺路暖一暖：' + t.eat.slice(0, 2).join('；') : '';
  return {
    name: t.name,
    description: clip(desc, 1900),
    address: clip(t.addr || t.venue || city.name, 250),
    hook: clip(n.badge ? '拍下这里，得徽章「' + n.badge + '」' : '顺路经过 · 到了就收进图鉴', 120),
    cardLong: clip([tags.join(' · '), tip, warm].filter(Boolean).join('\n'), 300),
    fragment: clip(n.seat || '', 600),
  };
}

/* 选择站的文字与坐标。幽灵提前:选择站不在哪棵树下,坐标 / 地址借它前一站(在哪里都能选);老种子借最后一棵树 */
function choiceTexts(data, b, n) {
  const st = data.story, early = b.early ? ghostEarly(data) : null, fr = b.trees;
  const at = early ? (b.walk[n.sort - 2] || {}).tree || fr[0] : fr[fr.length - 1];
  const [lng, lat] = toMap(b.city.id, at.lng, at.lat);
  return { name: st.choice.title, description: early ? early.choice.body : st.choice.body, address: clip(at.addr || at.venue || b.city.name, 250),
    hook: '这一站在故事里：跟哪个幽灵走？', cardLong: early ? early.choice.cardLong : '在哪里都可以选，选完读结局。', fragment: '', lng, lat,
    rule: early ? early.choice.rule : '在故事里做一个选择，它决定你读到哪一个结局。', config: templateConfig(st, n, early) };
}

/* ------------------------------------------------------------------ SQL */
function templateConfig(story, n, early) {
  if (n.choice) {
    const ch = early ? Object.assign({}, story.choice, { body: early.choice.body }) : story.choice;
    const ends = [[ch.opts[0], 'end_future', 'XMAS_FUTURE', TAG_FUTURE, story.ending], [ch.opts[1], 'end_past', 'XMAS_PAST', TAG_PAST, story.ending2]];
    return { schemaVersion: 1, branch: { enabled: true, startStepId: 'choice',
      steps: [{ id: 'choice', title: ch.title, body: ch.body, terminal: false,
        options: ends.map(([o, next, , tag], q) => ({ id: q === 0 ? 'future' : 'past', label: o.t, nextStepId: next, effects: [{ op: 'ADD_TAG', value: tag }] })) }]
        .concat(ends.map(([o, id, code, , E], q) => {
          /* 幽灵提前:选完还有半程路,终点这一步不能先把结局摘要念出来,换成所选幽灵「陪你走」的一句;outcomeLabel 仍是结局名 */
          const pick = early && early.ghosts[q === 0 ? 'future' : 'past'].pick;
          return { id, title: pick ? pick.title : o.end, body: pick ? pick.body : E.description, terminal: true, outcomeCode: code, outcomeLabel: o.end, options: [] };
        })) } };
  }
  if (!n.badge) return null;   // 路过 stop: arriving is the whole stop, no kit
  const t = n.tree;
  return { schemaVersion: 1, photoCheck: { enabled: true, mode: 'RECORD', title: clip(t.name, 64), cardTitle: clip('圣诞寻树 · ' + n.badge, 64), cardStyle: 'foil',
    shotNote: clip(t.photo || '站到最好的位置，把整棵树拍进来', 120), requirement: clip(story.photoReq, 60),
    maxTries: 3, fallback: 'pass', allowSkip: true, recordSkip: true, keepsake: true, xp: 0 },
  outcomeRules: { version: 1, pass: { reply: n.leave } } };
}

function momentConfig(mm) {
  const cfg = Object.assign({ schemaVersion: 1 }, mm.kit);
  const once = !!cfg.note || !!(cfg.qa && cfg.qa.judge === false);   // 完成型(写一句)与没有对错的选择不配 fail(GameplayOutcomeRules)
  cfg.outcomeRules = { version: 1, pass: { reply: mm.m.reply } };
  if (!once) cfg.outcomeRules.fail = { reply: '幽灵没有停下来等。故事接着往下走。' };
  return cfg;
}
const KIT_RULE = { qa: '听故事，选出答案；可以看提示。', quietHold: '站着别动，安静十秒。', photoCheck: '拍一张照片；拍不了也可以跳过。', note: '写一句话，不超过 40 个字。',
  sort: '把四个场景按先后排好。', shout: '对着手机喊出来。', compass: '举着手机转身，朝它指的方向站定三秒。', hangman: '从字池里选字，拼出名字。' };
const kitOf = (cfg) => Object.keys(KIT_RULE).find((k) => cfg[k] && cfg[k].enabled);

function buildSql(data, routes) {
  const st = data.story;
  const L = [];
  const ids = routes.map((b) => b.T);
  L.push('-- runner: requires=transaction');
  L.push('-- ============================================================================');
  L.push('-- 圣诞寻树：' + routes.length + ' 个官方主题（一条散步路线 = 一个主题），2026-12-07 原型 → 正式数据（草稿，未执行）');
  L.push('--');
  L.push('-- 生成：node scripts/xmas/build-xmas-topics.js（勿手改；改数据请改 assets/xfer-20261207/xmas/data/ 后重新生成）');
  L.push('-- 来源：业主定稿 story.json（序 + 4 节 + 选择 + 2 结局）、trees.json（' + data.trees.cities.length + ' 城 / ' + routes.length + ' 路线；隐藏城市不出）、paths.json。');
  L.push('--');
  L.push('-- 做什么：');
  L.push('--   · cms_topic ' + ids.length + ' 行（id ' + ID_BASE + '–' + (ID_BASE + ID_STEP * (ids.length - 1)) + '，步长 100），member_id=100000 平台自营、topic_type=1、product_type=1、');
  L.push('--     self_play=1、self_play_price=' + PRICE + '、status=0 / user_status=0（未上架）、lifecycle=3 售票中、平台费率 0、开售 ' + SALE_FROM + ' 至 ' + SALE_TO + '（end_date 同售止）、city_code=城市 adcode、');
  L.push('--     look_json=STARDUST + palette XMAS（⚠️ 依赖 looks 线把 XMAS 加进 ThemeLook.java PALETTES 与 theme-look.js；之前客户端按默认配色显示）、');
  L.push('--     journey_story_json 两个结局（tag.xmas_future → 结局一；兜底 → 结局二）、theme_runtime_config_json 结局卡（card/endings）；');
  L.push('--   · product_role 每主题一行 CONTENT/PLATFORM；');
  L.push('--   · cms_topic_chapter 每主题 6 章：4 节故事（blocks：image/cap/text/node）+ 2 结局章（每个块都带对象形 when）；');
  L.push('--   · cms_topic_node + cms_member_template：拍照站 photoCheck.mode=RECORD（徽章 = medal_name），路过站 validation_method=0 无玩法，');
  L.push(routes.some((b) => b.early)
    ? '--     第二节末尾 branch 选择（ADD_TAG tag.xmas_future / tag.xmas_past；节点 id 仍是每条路线最后一个，sort_id / unlock_after 按走的顺序），第三、四节每站前后带 when 的幽灵句（ghosts.json）。坐标：内地 GCJ-02，香港 / 澳门保持 WGS-84。'
    : '--     最后一站 branch 选择（ADD_TAG tag.xmas_future / tag.xmas_past）。坐标：内地 GCJ-02，香港 / 澳门保持 WGS-84。');
  L.push('--   · 图片指向未来 OSS 地址 ' + OSS_BASE + OSS_PREFIX + 'img/…（清单 docs/handoff/xfer-20261207-oss-manifest-xmas.json，须先上传）。');
  L.push('--   · 这些图登记进 app_media_asset（APPROVED，已有就不重复），本种子各行改引用 media-asset:<id>：玩家接口只下发登记过、已审的图（AppMediaReferenceGuard），未登记的地址一律回空。');
  L.push('--');
  L.push('-- 幂等：所有 INSERT 以显式 id + NOT EXISTS 守卫，重放不重复；号段被别的数据占用时守卫让事务失败（不覆盖任何已有行）。');
  L.push('-- 纯 DML，不改表结构。依赖列：look_json（x12）、theme_runtime_config_json / published_theme_runtime_config_json（20261004）、journey_story_json。');
  L.push('--');
  L.push('-- 校验（执行后只读）：');
  L.push('--   SELECT COUNT(*) FROM cms_topic WHERE create_by=\'' + SEED_TAG + '\';                                  -- 期望 ' + routes.length);
  L.push('--   SELECT COUNT(*) FROM cms_topic_chapter WHERE create_by=\'' + SEED_TAG + '\';                          -- 期望 ' + routes.length * 6);
  L.push('--   SELECT COUNT(*) FROM cms_topic_node WHERE create_by=\'' + SEED_TAG + '\' AND (longitude IS NULL OR latitude IS NULL); -- 期望 0');
  L.push('--   SELECT id, name, user_status FROM cms_topic WHERE id BETWEEN ' + ID_BASE + ' AND ' + ID_LAST + ' ORDER BY id;');
  L.push('--');
  L.push('-- 上架（业主审完内容、OSS 上传完成、真机走过之后，执行这一条）：');
  L.push('--   UPDATE cms_topic SET status=1, user_status=1, update_by=\'' + SEED_TAG + '\', update_time=NOW()');
  L.push('--    WHERE id BETWEEN ' + ID_BASE + ' AND ' + ID_LAST + ' AND create_by=\'' + SEED_TAG + '\' AND del_flag=0;');
  L.push('-- ============================================================================');
  L.push('');
  // 事务由 ci/run_migration.py --transaction 包(runner: requires=transaction);文件里不写 START TRANSACTION / COMMIT,
  // 白名单只收 INSERT / UPDATE / 临时表,任一守卫行主键冲突即整段回滚。
  L.push('');
  L.push('-- ---------- 0) 号段守卫：' + ID_BASE + '–' + ID_LAST + ' 里只要有一行不是本种子写的，主键冲突中止 ----------');
  L.push('DROP TEMPORARY TABLE IF EXISTS seed_xmas_guard, seed_xmas_one;');
  L.push('CREATE TEMPORARY TABLE seed_xmas_guard (id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;');
  L.push('INSERT INTO seed_xmas_guard (id) VALUES (1);');
  // 单行行源(代替 DUAL:run_migration --transaction 的 InnoDB 引用检查把 DUAL 当表);守卫表不能同句自读自写,另建一张
  L.push('CREATE TEMPORARY TABLE seed_xmas_one (id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;');
  L.push('INSERT INTO seed_xmas_one (id) VALUES (1);');
  for (const [table] of [['cms_topic'], ['cms_topic_chapter'], ['cms_topic_node'], ['cms_member_template']]) {
    L.push('INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE EXISTS (SELECT 1 FROM ' + table + ' WHERE id BETWEEN ' + ID_BASE + ' AND ' + ID_LAST + ' AND NOT (create_by <=> \'' + SEED_TAG + '\'));');
  }
  L.push('');
  const now = 'NOW()';
  for (const b of routes) {
    const { T, city, route } = b;
    const fr = b.trees;
    const cover = (fr.find((t) => t.img && t.img.file) || {}).img;
    const coverUrl = cover ? ossUrl(imgRel(cover.file)) : ossUrl(imgRel(((city.bgs || [])[0] || {}).file || 'img/' + PLATES.cover + '.jpg'));
    const subtitle = clip(city.name + ' · 走路 ' + route.km + ' 公里 · ' + fr.length + ' 棵树', 100);
    const journey = { schemaVersion: 1, ending: {
      endings: [
        { code: 'xmas_future', title: b.endings[0].name, summary: b.endings[0].description, chapterId: b.endings[0].id, when: [{ op: 'HAS_TAG', value: TAG_FUTURE }] },
        { code: 'xmas_past', title: b.endings[1].name, summary: b.endings[1].description, chapterId: b.endings[1].id, fallback: true },
      ],
      badges: [
        { title: '圣诞寻树 · ' + st.reward.name, when: [{ op: 'HAS_TAG', value: TAG_FUTURE }] },
        { title: '圣诞寻树 · ' + st.reward2.name, fallback: true },
      ] } };
    const runtime = { schemaVersion: 1, capacity: 0,
      endings: [
        { id: 'xmas_future', title: b.endings[0].name, summary: st.reward.name + ' · ' + st.reward.line, when: [{ op: 'HAS_TAG', value: TAG_FUTURE }], success: true, priority: 1 },
        { id: 'xmas_past', title: b.endings[1].name, summary: st.reward2.name + ' · ' + st.reward2.line, fallback: true, success: true },
      ],
      card: { cover: plateUrl(PLATES.card), fields: ['ending', 'story'] } };
    L.push('-- ===== ' + city.name + ' · ' + route.name + '（' + route.id + '，topic ' + T + '）=====');
    L.push('INSERT INTO cms_topic (id, member_id, topic_type, product_type, city_code, name, subtitle, description, address_name,');
    L.push('       total_time, total_mileage, location_count, template_count, img_url, category_ids, is_template, status, user_status,');
    L.push('       merchant_status, self_play, self_play_price, self_play_quota, finish_medal_name, finish_medal_img, lifecycle, del_flag,');
    L.push('       fee_platform_rate, selling_started_at, sale_end_at, end_date,');
    L.push('       look_json, journey_story_json, theme_runtime_config_json, published_theme_runtime_config_json, create_by, create_time)');
    L.push('SELECT ' + [T, MEMBER_ID, 1, 1, sqlStr(ADCODE[city.id]), sqlStr(topicName()), sqlStr(subtitle),
      sqlStr(topicDescription(st, city, route, b)), sqlStr(clip(addressName(city, route, fr), 200)),
      Math.max(route.mins, b.storyMin) * 60, Number(route.km).toFixed(2), b.nodes.length, b.nodes.length, sqlStr(coverUrl), "'0'", 0, 0, 0,
      0, 1, PRICE, 'NULL', sqlStr('圣诞寻树 · ' + city.name), sqlStr(plateUrl(PLATES.cover)), 3, 0,
      "'0.0000'", sqlStr(SALE_FROM), sqlStr(SALE_TO), sqlStr(SALE_TO),
      sqlJson(LOOK), sqlJson(journey), sqlJson(runtime), sqlJson(runtime), sqlStr(SEED_TAG), now].join(', '));
    L.push('  FROM seed_xmas_one WHERE NOT EXISTS (SELECT 1 FROM cms_topic WHERE id=' + T + ');');
    L.push('INSERT INTO product_role (topic_id, slot, entity_type, entity_id, status)');
    L.push("SELECT " + T + ", 'CONTENT', 'PLATFORM', NULL, 1 FROM seed_xmas_one");
    L.push(" WHERE NOT EXISTS (SELECT 1 FROM product_role WHERE topic_id=" + T + " AND slot='CONTENT' AND status=1);");
    for (const ch of b.chapters.concat(b.endings)) {
      const nodeCount = b.nodes.filter((n) => n.ci === ch.sort - 1).length;
      const blocks = ch.blocks;
      L.push('INSERT INTO cms_topic_chapter (id, topic_id, name, description, img_arr, sort_id, total_time, location_count, template_count, required,');
      L.push('       recruit_enabled, max_merchant, terms_mode, atmosphere_preset, blocks, create_by, create_time)');
      L.push('SELECT ' + [ch.id, T, sqlStr(ch.name), sqlStr(ch.description), sqlStr(ch.img), ch.sort, ch.secs || 0, nodeCount, nodeCount, 1, 0, 0, "'TRAFFIC'", "'NIGHT'",
        sqlJson(blocks), sqlStr(SEED_TAG), now].join(', '));
      L.push('  FROM seed_xmas_one WHERE NOT EXISTS (SELECT 1 FROM cms_topic_chapter WHERE id=' + ch.id + ');');
    }
    for (const n of b.nodes) {
      const early = b.early ? ghostEarly(data) : null;
      const cfg = templateConfig(st, n, early);
      const tx = n.choice ? choiceTexts(data, b, n) : nodeTexts(city, n);
      const t = n.tree;
      const [lng, lat] = n.choice ? [tx.lng, tx.lat] : toMap(city.id, t.lng, t.lat);
      const title = n.choice ? '圣诞寻树 · ' + route.id + ' · 选择' : '圣诞寻树 · ' + route.id + ' · ' + String(n.i + 1).padStart(2, '0') + ' ' + short(t);
      L.push('INSERT INTO cms_member_template (id, member_id, title, description, img_url, players, usage_location, required_materials, duration,');
      L.push('       difficulty, is_sync, rule_instructions, validation_method, feedback_text, story_text, medal_name, photo_require_desc,');
      L.push('       advanced_config_json, xp_value, status, publish_status, draft_status, check_status, del_flag, create_by, create_time)');
      L.push('SELECT ' + [n.tplId, MEMBER_ID, sqlStr(clip(title, 255)), sqlStr(clip(tx.description || tx.name, 3900)),
        sqlStr(t && t.img ? ossUrl(imgRel(t.img.file)) : plateUrl(PLATES.chapters[n.ci])), "'不限'", sqlStr(clip(tx.address, 250)), "'手机'", n.choice ? 2 : 8,
        "'入门'", 0, sqlStr(n.choice ? tx.rule : n.badge ? '找到这棵树，站到最好的位置拍一张；拍好就得徽章。拍不了也可以跳过。' : '顺路经过，到了就收进图鉴，不用拍照。'),
        0, sqlStr(n.choice ? '' : n.leave), sqlStr(n.choice ? (early ? early.choice.body : st.choice.body) : n.arrive), sqlStr(n.badge || null),
        sqlStr(n.badge ? st.photoReq : null), cfg ? sqlJson(cfg) : 'NULL', 0, 1, 1, 1, 1, 0, sqlStr(SEED_TAG), now].join(', '));
      L.push('  FROM seed_xmas_one WHERE NOT EXISTS (SELECT 1 FROM cms_member_template WHERE id=' + n.tplId + ');');
      L.push('INSERT INTO cms_topic_node (id, topic_id, chapter_id, name, description, address, longitude, latitude, img_url, template_id,');
      L.push('       checkin_code, status, sort_id, xp_value, hook_text, card_hook_long, fragment_text, unlock_after_node_id, create_by, create_time)');
      L.push('SELECT ' + [n.id, T, T + 10 + n.ci, sqlStr(clip(tx.name, 255)), sqlStr(tx.description), sqlStr(tx.address), sqlStr(fix6(lng)), sqlStr(fix6(lat)),
        sqlStr(t && t.img ? ossUrl(imgRel(t.img.file)) : null), n.tplId, sqlStr(crypto.createHash('md5').update(SEED_TAG + n.id).digest('hex')),
        1, n.sort, 0, sqlStr(tx.hook), sqlStr(tx.cardLong), sqlStr(tx.fragment || null), n.after0 || 'NULL', sqlStr(SEED_TAG), now].join(', '));
      L.push('  FROM seed_xmas_one WHERE NOT EXISTS (SELECT 1 FROM cms_topic_node WHERE id=' + n.id + ');');
    }
    L.push('');
  }
  // 玩家接口只下发登记过、已审的图(AppMediaReferenceGuard):未登记的外链一律回空串,主题封面 / 章节插画 / 站图 / 徽章全空。
  // 与已上线的 20 套官方主题同一做法(applied_20261203_zoucha2_88covers_and_20topic_intros.sql):登记 app_media_asset,
  // 本种子写的列里把地址换成 media-asset:<id>。结局卡封面(theme_runtime_config_json.card.cover)按原样透传,保留地址。
  const imgRe = new RegExp(OSS_BASE.replace(/[.]/g, '\\.') + '(' + OSS_PREFIX + '[A-Za-z0-9_./-]+\\.(?:jpg|jpeg|png))', 'g');
  const keys = [...new Set([...L.join('\n').matchAll(imgRe)].map((m) => m[1]))].sort();
  const assetRef = (k) => "CONCAT('media-asset:', (SELECT id FROM app_media_asset WHERE object_key = " + sqlStr(k) + ' ORDER BY id LIMIT 1))';
  const MEDIA_COLS = [['cms_topic', ['img_url', 'finish_medal_img']], ['cms_topic_chapter', ['img_arr', 'blocks']], ['cms_topic_node', ['img_url']], ['cms_member_template', ['img_url']]];
  L.push('-- ---------- 8) 图片登记为已审媒体(' + keys.length + ' 张),本种子各行改用 media-asset:<id> 引用 ----------');
  for (const k of keys) {
    L.push('INSERT INTO app_media_asset (member_id, object_key, media_type, review_state, version, owner_type, storage_type, public_url, create_time, update_time) SELECT ' +
      MEMBER_ID + ', ' + sqlStr(k) + ", 'IMAGE', 'APPROVED', 0, 'APP', 'OSS', NULL, NOW(), NOW() FROM seed_xmas_one WHERE NOT EXISTS (SELECT 1 FROM app_media_asset WHERE object_key = " + sqlStr(k) + ');');
  }
  for (const k of keys) {
    const url = sqlStr(OSS_BASE + k);
    for (const [table, cols] of MEDIA_COLS) {
      L.push('UPDATE ' + table + ' SET ' + cols.map((c) => c + ' = REPLACE(' + c + ', ' + url + ', ' + assetRef(k) + ')').join(', ') +
        ' WHERE id BETWEEN ' + ID_BASE + ' AND ' + ID_LAST + " AND create_by='" + SEED_TAG + "' AND (" + cols.map((c) => c + ' LIKE ' + sqlStr('%' + k + '%')).join(' OR ') + ');');
    }
  }
  L.push('');
  L.push('-- ---------- 9) 事务内回读：数量与上架状态不对就主键冲突中止 ----------');
  for (const [table, cols] of MEDIA_COLS) {
    L.push('INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE EXISTS (SELECT 1 FROM ' + table + ' WHERE id BETWEEN ' + ID_BASE + ' AND ' + ID_LAST + " AND create_by='" + SEED_TAG + "' AND (" +
      cols.map((c) => c + ' LIKE ' + sqlStr('%' + OSS_BASE + OSS_PREFIX + '%') + ' OR ' + c + " LIKE '%media-asset:''%' OR " + c + " LIKE '%media-asset:\"%'").join(' OR ') + '));');
  }
  const nodeTotal = routes.reduce((a, b) => a + b.nodes.length, 0);
  L.push('INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE (SELECT COUNT(*) FROM cms_topic WHERE id BETWEEN ' + ID_BASE + ' AND ' + ID_LAST + " AND create_by='" + SEED_TAG + "') <> " + routes.length + ';');
  L.push('INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE (SELECT COUNT(*) FROM cms_topic_chapter WHERE id BETWEEN ' + ID_BASE + ' AND ' + ID_LAST + " AND create_by='" + SEED_TAG + "') <> " + routes.length * 6 + ';');
  L.push('INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE (SELECT COUNT(*) FROM cms_topic_node WHERE id BETWEEN ' + ID_BASE + ' AND ' + ID_LAST + " AND create_by='" + SEED_TAG + "' AND longitude IS NOT NULL AND latitude IS NOT NULL) <> " + nodeTotal + ';');
  L.push('INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE (SELECT COUNT(*) FROM cms_member_template WHERE id BETWEEN ' + ID_BASE + ' AND ' + ID_LAST + " AND create_by='" + SEED_TAG + "') <> " + nodeTotal + ';');
  L.push('INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE EXISTS (SELECT 1 FROM cms_topic WHERE id BETWEEN ' + ID_BASE + ' AND ' + ID_LAST + " AND create_by='" + SEED_TAG + "' AND (self_play<>1 OR self_play_price<>" + PRICE + ' OR is_template<>0 OR del_flag<>0));');
  L.push('DROP TEMPORARY TABLE IF EXISTS seed_xmas_guard, seed_xmas_one;');
  L.push('');
  L.push('');
  return L.join('\n');
}

/* 时刻的模板 + 节点两行(带 NOT EXISTS,可重放)。章内时刻迁移草稿与 carry-voice 的上线合并输出共用这一份,保证两条路径写的是同样的行。
   one = 一行的临时表名(调用方建好)。 */
function momentRowsSql(b, one) {
  const L = [], { T, route } = b;
  for (const mm of b.moments.list) {
    const cfg = momentConfig(mm), kit = kitOf(cfg);
    const photo = cfg.photoCheck;
    L.push('INSERT INTO cms_member_template (id, member_id, title, description, img_url, players, usage_location, required_materials, duration,');
    L.push('       difficulty, is_sync, rule_instructions, validation_method, feedback_text, story_text, medal_name, photo_require_desc,');
    L.push('       advanced_config_json, xp_value, status, publish_status, draft_status, check_status, del_flag, create_by, create_time)');
    L.push('SELECT ' + [mm.tplId, MEMBER_ID, sqlStr(clip('圣诞颂歌 · ' + route.id + ' · 时刻 ' + mm.key + ' ' + mm.m.name, 255)), sqlStr(mm.m.hook), 'NULL', "'不限'", "'随处'", "'手机'", 2,
      "'入门'", 0, sqlStr(KIT_RULE[kit]), 0, sqlStr(mm.m.reply), "''", 'NULL', sqlStr(photo ? photo.requirement : null),
      sqlJson(cfg), 0, 1, 1, 1, 1, 0, sqlStr(MOMENT_TAG), 'NOW()'].join(', '));
    L.push('  FROM ' + one + ' WHERE NOT EXISTS (SELECT 1 FROM cms_member_template WHERE id=' + mm.tplId + ');');
    L.push('INSERT INTO cms_topic_node (id, topic_id, chapter_id, name, description, address, longitude, latitude, img_url, template_id,');
    L.push('       checkin_code, status, sort_id, xp_value, hook_text, card_hook_long, fragment_text, unlock_after_node_id, create_by, create_time)');
    L.push('SELECT ' + [mm.id, T, T + 10 + mm.ci, sqlStr(mm.m.name), sqlStr(mm.m.hook), 'NULL', 'NULL', 'NULL', 'NULL', mm.tplId,
      sqlStr(crypto.createHash('md5').update(MOMENT_TAG + mm.id).digest('hex')), 1, mm.sort, 0, sqlStr(mm.m.hook), 'NULL', 'NULL',
      mm.unlockAfter || 'NULL', sqlStr(MOMENT_TAG), 'NOW()'].join(', '));
    L.push('  FROM ' + one + ' WHERE NOT EXISTS (SELECT 1 FROM cms_topic_node WHERE id=' + mm.id + ');');
  }
  return L;
}

/* ------------------------------------------------------------------ 章内时刻:增量迁移(草稿,不执行) */
function buildMomentsSql(data, routes) {
  const L = [];
  const per = routes[0].moments.list.length;
  const total = routes.reduce((a, b) => a + b.moments.list.length, 0);
  L.push('-- runner: requires=transaction');
  L.push('-- ============================================================================');
  L.push('-- 圣诞颂歌 · 章内时刻（Lane A，2026-12-14）：' + routes.length + ' 条路线各加 ' + per + ' 个不带坐标的故事玩法节点（草稿，未执行）');
  L.push('--');
  L.push('-- 生成：node scripts/xmas/build-xmas-topics.js（勿手改；改内容请改 assets/xfer-20261207/xmas/data/story.json 的 chapters[].moments）');
  L.push('-- 设计与逐条文案：docs/delivery/xmas-moments-1213/设计.md');
  L.push('--');
  L.push('-- 做什么：');
  L.push('--   · cms_member_template ' + total + ' 行（id T+80..）：每个时刻的玩法配置（qa / quietHold / photoCheck RECORD / note / sort / shout / compass / hangman）；');
  L.push('--   · cms_topic_node ' + total + ' 行（id T+60..）：经纬度为空 = 故事玩法，sort_id = 正文里前一个已有站的 sort_id（同 sort_id 按 id，排在它后面）；');
  L.push('--   · cms_topic_chapter 4 节故事章：JSON_ARRAY_INSERT 在锚点段落后面插 {"key":"mNN","type":"node","nodeId":…,"locationRequired":false}，');
  L.push('--     其余块原样保留（含 voice 与 media-asset 图片引用），template_count 加上本章时刻数；cms_topic.template_count 同步。');
  L.push('--   已有的站、模板、结局章一行不改，id 不重排。');
  L.push('--');
  L.push('-- 守卫（任一不满足，临时表主键冲突，整段回滚）：');
  L.push('--   · 号段 T+60..T+99 里有不是本迁移写的行；');
  L.push('--   · 某章的块 key 序列既不是插入前、也不是插入后的样子（内容被别处改过：请重新生成再执行）；');
  L.push('--   · 插入前，锚点块的正文与生成器不一致；');
  L.push('--   · 执行后回读：节点 / 模板行数、每章 key 序列与插入后一致。');
  L.push('-- 重放：已插入的章 key 序列 = 插入后，UPDATE 不再命中；INSERT 有 NOT EXISTS。');
  L.push('--');
  L.push('-- ⚠️ 先发小程序再执行：当前线上版本把圣诞主题的每个节点都画成「树」站卡并挂进照片卡，');
  L.push('--    需要本 PR 的 pages/play/utils/xmas-play.js（不带坐标的节点不当树）随版本上线后，再执行本迁移。');
  L.push('-- ⚠️ 朗读音频：时刻插在下面这些段落之后，把所在的 voice 段（章首 / 某站之后那段）切成两半，需要在锚点处重切：');
  for (const c of routes[0].moments.chapters) for (const x of c.inserts) L.push('--     ' + x.key + ' 第' + '一二三四'[c.ci] + '节，接在「' + clip(x.anchor, 24) + '」之后');
  L.push('--   各路线被切开的段（「徽章」之后 = 那一站之后的 voice 段）：');
  for (const b of routes) {
    L.push('--   ' + b.route.id + ' (' + b.T + ')：' + b.moments.chapters.map((c) => '第' + '一二三四'[c.ci] + '节 ' + c.inserts.map((x) => x.key + ' 切' + x.seg).join('、')).join('；'));
  }
  L.push('-- ============================================================================');
  L.push('');
  L.push('DROP TEMPORARY TABLE IF EXISTS xm_moment_guard, xm_moment_one;');
  L.push('CREATE TEMPORARY TABLE xm_moment_guard (id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;');
  L.push('INSERT INTO xm_moment_guard (id) VALUES (1);');
  L.push('CREATE TEMPORARY TABLE xm_moment_one (id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;');
  L.push('INSERT INTO xm_moment_one (id) VALUES (1);');
  const G = (cond) => 'INSERT INTO xm_moment_guard (id) SELECT 1 FROM xm_moment_one WHERE ' + cond + ';';
  const keysOf = (blocks) => sqlStr(JSON.stringify(blocks.map((x) => x.key)));
  L.push('');
  L.push('-- ---------- 0) 号段与章节守卫 ----------');
  for (const b of routes) {
    const T = b.T;
    L.push(G("EXISTS (SELECT 1 FROM cms_topic_node WHERE id BETWEEN " + (T + MOMENT_NODE) + ' AND ' + (T + MOMENT_NODE + 19) + " AND NOT (create_by <=> '" + MOMENT_TAG + "'))"));
    L.push(G("EXISTS (SELECT 1 FROM cms_member_template WHERE id BETWEEN " + (T + MOMENT_TPL) + ' AND ' + (T + MOMENT_TPL + 19) + " AND NOT (create_by <=> '" + MOMENT_TAG + "'))"));
    L.push(G('(SELECT COUNT(*) FROM cms_topic_node WHERE topic_id=' + T + ' AND id BETWEEN ' + (T + 20) + ' AND ' + (T + 39) + ') <> ' + b.nodes.length));
    for (const c of b.moments.chapters) {
      if (!c.inserts.length) continue;
      L.push(G('NOT EXISTS (SELECT 1 FROM cms_topic_chapter WHERE id=' + c.id + ' AND topic_id=' + T + ' AND (JSON_EXTRACT(blocks, \'$[*].key\') = CAST(' + keysOf(c.before) + ' AS JSON) OR JSON_EXTRACT(blocks, \'$[*].key\') = CAST(' + keysOf(c.blocks) + ' AS JSON)))'));
      const anchorOk = c.inserts.map((x) => "JSON_UNQUOTE(JSON_EXTRACT(blocks, '$[" + x.after + "].content')) = " + sqlStr(x.anchor)).join(' AND ');
      L.push(G('EXISTS (SELECT 1 FROM cms_topic_chapter WHERE id=' + c.id + ' AND JSON_EXTRACT(blocks, \'$[*].key\') = CAST(' + keysOf(c.before) + ' AS JSON) AND NOT (' + anchorOk + '))'));
    }
  }
  L.push('');
  for (const b of routes) {
    const { T, route } = b;
    L.push('-- ===== ' + b.city.name + ' · ' + route.name + '（' + route.id + '，topic ' + T + '）=====');
    L.push(...momentRowsSql(b, 'xm_moment_one'));
    for (const c of b.moments.chapters) {
      if (!c.inserts.length) continue;
      /* 从后往前、组内也倒着插到同一个位置 = 每组按顺序落在锚点后面(组 = 幽灵前一句 + node + 幽灵后一句) */
      const args = [].concat(...c.inserts.slice().reverse().map((x) => x.group.slice().reverse().map((g) => "'$[" + (x.after + 1) + "]', CAST(" + sqlStr(JSON.stringify(g)) + ' AS JSON)'))).join(', ');
      L.push('UPDATE cms_topic_chapter SET blocks = JSON_ARRAY_INSERT(blocks, ' + args + '), template_count = IFNULL(template_count, 0) + ' + c.inserts.length + ", update_by='" + MOMENT_TAG + "', update_time=NOW()");
      L.push(' WHERE id=' + c.id + ' AND topic_id=' + T + ' AND JSON_EXTRACT(blocks, \'$[*].key\') = CAST(' + keysOf(c.before) + ' AS JSON);');
    }
    L.push('UPDATE cms_topic SET template_count = ' + (b.nodes.length + b.moments.list.length) + ", update_by='" + MOMENT_TAG + "', update_time=NOW() WHERE id=" + T + ' AND template_count = ' + b.nodes.length + ';');
    L.push('');
  }
  L.push('-- ---------- 9) 事务内回读 ----------');
  for (const b of routes) {
    for (const c of b.moments.chapters) if (c.inserts.length) L.push(G('NOT EXISTS (SELECT 1 FROM cms_topic_chapter WHERE id=' + c.id + ' AND JSON_EXTRACT(blocks, \'$[*].key\') = CAST(' + keysOf(c.blocks) + ' AS JSON))'));
  }
  L.push(G("(SELECT COUNT(*) FROM cms_topic_node WHERE create_by='" + MOMENT_TAG + "' AND longitude IS NULL AND latitude IS NULL AND id BETWEEN " + ID_BASE + ' AND ' + ID_LAST + ') <> ' + total));
  L.push(G("(SELECT COUNT(*) FROM cms_member_template WHERE create_by='" + MOMENT_TAG + "' AND id BETWEEN " + ID_BASE + ' AND ' + ID_LAST + ') <> ' + total));
  L.push('DROP TEMPORARY TABLE IF EXISTS xm_moment_guard, xm_moment_one;');
  L.push('');
  return L.join('\n');
}

/* ------------------------------------------------------------------ client data */
function buildClient(data, routes) {
  const cities = data.trees.cities.map((c) => {
    const rs = routes.filter((b) => b.city.id === c.id);
    const trees = c.trees;   // every tree of the city (prototype xmasCities / xmBook / xmMap count and draw city.trees, on a route or not)
    const tIndex = new Map(trees.map((t, i) => [t.id, i]));
    const bg = (c.bgs || [])[0];
    return {
      id: c.id, name: c.name, blurb: c.blurb || '', best: c.best_time || '', cover: bg ? ossUrl(imgRel(bg.file)) : plateUrl(PLATES.cover),
      trees: trees.map((t) => { const [lng, lat] = toMap(c.id, t.lng, t.lat); return { id: t.id, n: short(t), lng: r5(lng), lat: r5(lat), addr: clip(t.addr || t.venue || '', 24), paid: t.free === false ? 1 : 0 }; }),
      routes: rs.map((b, i) => {
        const r = b.route, f = routeFacts(c, r, b.trees);
        const raw = (data.paths[r.id] && data.paths[r.id].length > 1) ? data.paths[r.id] : [[r.start.lng, r.start.lat]].concat(b.trees.map((t) => [t.lng, t.lat]));
        const line = simplify(raw, 10).map(([x, y]) => toMap(c.id, x, y)).map(([x, y]) => [r5(x), r5(y)]);
        return { id: r.id, topicId: b.T, name: r.name, km: r.km, mins: r.mins, story: b.storyMin, colour: ROUTE_COLOURS[i % ROUTE_COLOURS.length],
          from: startName(r, b.trees), how: r.start.how || '', start: toMap(c.id, r.start.lng, r.start.lat).map(r5), stops: r.stops.map((id) => tIndex.get(id)), photos: b.photoCount,
          fit: f.fit, paid: f.paid.map((t) => short(t) + (t.fee ? ' ' + t.fee : '')), old: f.old.length, rest: f.rest, cold: f.cold, line };
      }),
    };
  }).filter((c) => c.routes.length);
  const body = JSON.stringify({ v: 1, credit: data.story.credit, cover: plateUrl(PLATES.cover), cities });
  return '/* 圣诞寻树 · 城市 → 路线选择数据。由 scripts/xmas/build-xmas-topics.js 生成,勿手改。\n'
    + '   坐标:内地 GCJ-02(腾讯地图口径),香港 / 澳门 WGS-84;路线折线为 OSRM 步行线抽稀到 ~10 m。topicId 与 sql/draft_20261207_xmas_tree_hunt_31_topics.sql 一致。 */\n'
    + 'module.exports = ' + body + '\n';
}

/* 图鉴 + 地图标记的补充:每棵树 [全名, 图片名(没有照片 = ''), 需购票, 小店, 现场一句(点树时的提示)] —— 原型 xmBook / xmMap / 点树 toast */
function buildBook(data) {
  const cities = {};
  for (const c of data.trees.cities) {
    if (!c.routes.length) continue;
    const t = {};
    for (const x of c.trees) t[x.id] = [x.name, x.img && x.img.file ? imgRel(x.img.file).slice(4).replace(/\.jpg$/, '') : '', x.free === false ? 1 : 0, x.kind === 'shop' ? 1 : 0, x.say || ''];
    cities[c.id] = { bt: c.best_time || '', t };
  }
  return '/* 圣诞寻树 · 图鉴与地图标记补充数据:每棵树 [全名, 图片名, 需购票, 小店, 现场一句]。scripts/xmas/build-xmas-topics.js 生成,勿手改。\n'
    + '   图片在 OSS upload/xfer-20261207/xmas/img/<名>.jpg。 */\n'
    + 'module.exports = ' + JSON.stringify({ img: ossUrl('img/'), cities }) + '\n';
}

function buildEntry(data, routes) {
  const trees = data.trees.cities.reduce((n, c) => n + c.trees.length, 0);
  const ids = routes.map((b) => b.T);
  return '/* 圣诞寻树入口卡(官方线路列表):' + routes.length + ' 个主题收成一张卡,任一上架才出现。scripts/xmas/build-xmas-topics.js 生成,勿手改。\n'
    + '   页面本体在 subpackageJourney/pages/xmas(分包之间不能互相 require,这里只放 id 号段与一行字)。 */\n'
    + 'const E = ' + JSON.stringify({ min: Math.min(...ids), max: Math.max(...ids), ids, line: data.trees.cities.length + ' 座城 · ' + trees + ' 棵圣诞树' /* 原型 homeExtras 的读数(座城 / 棵树);漫游红线 R2 不许这个分包对外写「路线」 */, cover: plateUrl(PLATES.cover), url: '/subpackageJourney/pages/xmas/index' }) + '\n'
    + 'const SET = new Set(E.ids.map(String))\n'
    + 'module.exports = { isXmasTopic: (id) => SET.has(String(id)), line: E.line, cover: E.cover, url: E.url, ids: E.ids }\n';
}

/* AU-03:首页票夹(pages/topic 分包)的季节票数据 —— 原型 xmasgame.js homeExtras。分包之间不能互相 require,所以单独一份;
   票只在任一圣诞主题上架(出现在 /api/topic/list)时才该显示,判断用 isXmasTopic。票面由票夹页画。 */
function buildTicket(data, routes) {
  const ids = routes.map((b) => b.T), cs = data.trees.cities, c0 = cs[0], bg = (c0.bgs || [])[0];
  const body = { ids, name: '圣诞寻树', no: 'No.000', lookName: '圣诞 · 限时', city: cs.length + ' 城',
    routeLine: cs.length + ' 座城 · ' + routes.length + ' 条散步路线',
    subtitle: '准备好了吗？在热闹的城市里，一起走进狄更斯的《圣诞颂歌》：吝啬的万斯、马利的鬼魂、三个圣诞幽灵。一路上的圣诞树要你自己找：商场、橱窗、咖啡店里的都算，假树也算。每找到一棵，故事往下讲一段。',
    stats: [[cs.length, '座城'], [cs.reduce((n, c) => n + c.trees.length, 0), '棵树'], ['免费', '多数'], ['圣诞', '外观']],
    live: '12 月限定 · 适合全家一起逛', goLabel: '去选城市', cover: bg ? ossUrl(imgRel(bg.file)) : plateUrl(PLATES.cover), url: '/subpackageJourney/pages/xmas/index' };
  return '/* 圣诞寻树 · 首页票夹的季节票(原型 homeExtras)。scripts/xmas/build-xmas-topics.js 生成,勿手改。 */\n'
    + 'const T = ' + JSON.stringify(body) + '\n'
    + 'const SET = new Set(T.ids.map(String))\n'
    + 'module.exports = Object.assign({ isXmasTopic: (id) => SET.has(String(id)) }, T)\n';
}

function buildPlayTopics(routes) {
  /* compact on purpose (pages/play keeps ≥ 25 KB headroom): badge names once in N, each topic lists [node id − T, name index];
     the module expands it back to { byId: { T: { city, cityName, trees, route, routeName, choice, badges: { nodeId: name } } } } */
  const N = [];
  const raw = {};
  routes.forEach((b) => {
    const bs = [];
    b.nodes.forEach((n) => { if (!n.badge) return; if (N.indexOf(n.badge) < 0) N.push(n.badge); bs.push([n.id - b.T, N.indexOf(n.badge)]); });
    raw[b.T] = [b.city.id, b.city.name, b.city.trees.length, b.route.id, b.route.name, b.nodes[b.nodes.length - 1].id - b.T, bs];
  });
  return '/* 圣诞寻树 ' + routes.length + ' 个主题 id(scripts/xmas/build-xmas-topics.js 生成,勿手改)。\n'
    + '   look 线把 palette XMAS 接进 theme-look.js 之前,玩家页用它认出这些主题(xmas-play.js isXmas 的兜底)。 */\n'
    + 'const N = ' + JSON.stringify(N) + '\n'
    + 'const R = ' + JSON.stringify(raw) + '\n'
    + 'const byId = {}\n'
    + 'Object.keys(R).forEach((k) => { const T = Number(k), [city, cityName, trees, route, routeName, choice, bs] = R[k], badges = {}; bs.forEach(([o, i]) => { badges[T + o] = N[i] }); byId[k] = { city, cityName, trees, route, routeName, choice: T + choice, badges } })\n'
    + 'module.exports = { min: ' + ID_BASE + ', max: ' + ID_LAST + ', card: ' + JSON.stringify(plateUrl(PLATES.card)) + ', byId }\n';
}

function buildCredits(data) {
  const imgs = neededImages(data.trees);
  const L = ['# 圣诞寻树 · 图片来源', '', '由 `scripts/xmas/build-xmas-topics.js` 生成。所有照片按各自许可使用；上架后在每一站的说明里写了作者与许可。', '',
    '| 文件 | 内容 | 作者 | 许可 | 来源 |', '|---|---|---|---|---|'];
  for (const im of imgs) {
    const esc = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|');
    L.push('| ' + [im.file, esc(im.tree || (im.kind === 'plate' ? '《圣诞颂歌》插画' : '城市封面')), esc(im.author || '（未记录）'), esc(im.license || '（未记录）'), esc(im.src || '（未记录）')].join(' | ') + ' |');
  }
  L.push('');
  return L.join('\n');
}

function buildManifest(data) {
  let cur = {};
  try { cur = JSON.parse(fs.readFileSync(OUT_MANIFEST, 'utf8')); } catch (e) { cur = {}; }
  const out = Object.assign({ bucket: 'chengyin-oss', region: 'oss-cn-shanghai', base: OSS_BASE, files: {} }, cur);
  const files = Object.assign({}, out.files || {});   // only this lane's images live here
  Object.keys(files).forEach((k) => { if (k.indexOf('assets/xfer-20261207/xmas/') === 0) delete files[k]; });
  for (const im of neededImages(data.trees)) files['assets/xfer-20261207/xmas/' + im.file] = OSS_PREFIX + im.file;
  out.files = Object.keys(files).sort().reduce((o, k) => { o[k] = files[k]; return o; }, {});
  return JSON.stringify(out, null, 2) + '\n';
}

/* ------------------------------------------------------------------ main */
function build() {
  const data = loadData();
  const routes = [];
  let k = 0;
  for (const c of data.trees.cities) for (const r of c.routes) routes.push(buildRoute(data, c, r, k++));
  return {
    routes,
    files: [
      [OUT_SQL, buildSql(data, routes)],
      [OUT_CLIENT, buildClient(data, routes)],
      [OUT_BOOK, buildBook(data)],
      [OUT_ENTRY, buildEntry(data, routes)],
      [OUT_PLAY, buildPlayTopics(routes)],
      [OUT_TICKET, buildTicket(data, routes)],
      [OUT_CREDITS, buildCredits(data)],
      [OUT_MANIFEST, buildManifest(data)],
      [OUT_MOMENTS, buildMomentsSql(data, routes)],
    ],
  };
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  const si = argv.indexOf('--source');
  if (si >= 0) refreshFromSource(path.resolve(argv[si + 1]));
  const { routes, files } = build();
  const check = argv.includes('--check');
  let stale = 0;
  for (const [f, body] of files) {
    const cur = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
    if (cur === body) continue;
    if (check) { console.error('stale: ' + path.relative(ROOT, f)); stale++; continue; }
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body);
    console.log('wrote ' + path.relative(ROOT, f) + ' (' + Math.round(body.length / 1024) + ' KB)');
  }
  console.log(routes.length + ' routes · ' + routes.reduce((a, b) => a + b.nodes.length, 0) + ' stops · ids ' + ID_BASE + '–' + ID_LAST);
  if (stale) process.exit(1);
}

module.exports = { build, buildRoute, momentConfig, momentRowsSql, MOMENT_NODE, MOMENT_TPL, MOMENT_TAG, loadData, choiceTexts, topicDescription, fix6, OLD_CHOICE_LINE, wgsToGcj, neededImages, ID_BASE, ID_STEP, ID_LAST, SEED_TAG, PRICE, TAG_FUTURE, TAG_PAST, OSS_BASE, OSS_PREFIX };
