'use strict';
/* 护照的样例玩家，四套画和测试都用这一份。只用《最后一件失物》，人和字都是编的。
   sample(名字) → {run, play, trip}：play 是故事页给的样子，trip 是 model.passport 的结果；
   open(名字, draw) → 书 open(o) 要的 {trip, photos, pages, line, items, clues, said}。draw(url) 把图读好或画好回来，不给就是全没有图。
   PICS 里是仓库里自己的章节封面，占位用，没有人物、没有别家界面；地址都从小程序根目录算起。 */
const M = require('../../pages/playrun/components/run-passport/model.js');

const PICS = [13512, 14313, 13612, 13212, 14411, 14712].map((n) => `/../assets/covers/official-20-chapters/99${n}.jpg`);
const SITE = '/images/home-route-free-placeholder.jpg', CHAPTER = '/images/home-route-city-placeholder.jpg', COVER = '/../assets/covers/official-20-chapters/9915114.jpg';
const NAMES = ['旧书店', '失物招领处', '老邮局', '钟楼', '河边长椅', '唱片行', '末班车站', '照相馆', '天桥', '修表铺', '花店', '码头'];
const LONG = '旧城区第三失物招领处分部', LONGITEM = '写着名字的旧雨伞一把', SAID = '你把它还给了那个一直在等的人。门关上以后，灯还亮着，桌上多了一张没有署名的车票，日期写的是明天，背面只有一句谢谢你。';
const THINGS = ['旧雨伞', '黄铜钥匙', '半张车票', '怀表', '口琴', '蓝色围巾', '照片底片', '玻璃弹珠', '信封', '发条', '书签', '船票'];
const CLUES = ['伞柄上刻着一个「安」字', '钥匙开不了这条街上的任何一扇门', '车票的背面写着：别等我'];

const stop = (i, more) => ({ nodeId: i + 1, name: `${i + 1} · ${NAMES[i]}`, latitude: 31.2 + i / 500, longitude: 121.4 + i / 700, done: true, doneAt: Date.UTC(2026, 11, 23, 5, 10 + i * 17), ...more });
const stops = (n, more = () => ({})) => Array.from({ length: n }, (_, i) => stop(i, more(i)));
const thing = (n, image = () => '') => THINGS.slice(0, n).map((name, i) => ({ id: i + 1, name, image: image(i) }));
const mine = (i) => ({ picUrl: PICS[i % PICS.length], imgUrl: SITE, chapterImg: CHAPTER });

// 盖章后面那几页的样例：数、得到的、路线卡。路线卡的图拿章节封面占位
const SUM = { km: 1.3, minutes: 112, score: 640, best: 720, hp: 4, stamina: 7, luck: 3 };   // HP 最多 5，体力最多 10，幸运最多 5
const GOT = { badges: ['拾光者', '雨夜归人', '守信的人'].map((name, i) => ({ name, image: i < 2 ? PICS[3 + i] : '' })), rewards: [{ name: '热饮券', kind: 'coupon', taken: true }, { name: '明信片一张', kind: 'item', taken: false }] };
const CARD = { url: COVER, title: '最后一件失物' };

const PLAY = {
  全有: { sum: SUM, got: GOT, card: CARD, cover: COVER, ending: '伞还了回去，雨也停了。', bag: { items: thing(5, (i) => (i % 2 ? '' : PICS[i])), clues: CLUES }, nodes: stops(6, mine) },
  没拍: { sum: { km: 1.3, minutes: 98 }, cover: COVER, ending: '伞还了回去，雨也停了。', bag: { items: thing(3), clues: CLUES.slice(0, 1) }, nodes: stops(6, (i) => (i % 3 === 0 ? { imgUrl: SITE } : i % 3 === 1 ? { chapterImg: CHAPTER } : {})) },
  全无: { nodes: stops(5, () => ({ doneAt: null })) },              // 没有图、东西、线索、时刻
  九站: { cover: COVER, ending: '伞还了回去，雨也停了。', bag: { items: thing(8, (i) => (i < 4 ? PICS[i] : '')), clues: CLUES }, nodes: stops(9, mine) },
  十二站: { cover: COVER, ending: '伞还了回去，雨也停了。', bag: { items: thing(12), clues: CLUES }, nodes: stops(12, (i) => (i % 2 ? { imgUrl: SITE } : mine(i))) },
  一站: { cover: COVER, bag: { items: thing(1), clues: [] }, nodes: stops(1, mine) },
  补齐: { sum: { ...SUM, steps: 6420 }, got: { ...GOT, badgeTotal: 8, cards: [{ name: '旧书店的老板', image: PICS[5] }, { name: '守夜人', image: PICS[2] }] }, card: CARD, cover: COVER, ending: '伞还了回去，雨也停了。', bag: { items: [...thing(4, (i) => (i % 2 ? '' : PICS[i])), { id: 9, missed: true }, { id: 10, missed: true }], clues: CLUES }, nodes: stops(6, mine) },   // 服务器以后会补的四样都有：步数、徽章总数、卡、没拾到的
  半路: { open: true, sum: { km: 1.4, minutes: 41 }, cover: COVER, bag: { items: thing(2, (i) => PICS[i]), clues: CLUES.slice(0, 1) }, nodes: [...stops(4, mine), ...stops(7).slice(4).map((n) => ({ ...n, done: false, doneAt: null }))] },   // 走了四站，还有三站
  最空: { nodes: stops(1, () => ({ doneAt: null })) },              // 一站，别的都没有
  最长: { sum: { km: 128.4, minutes: 718, score: 1280, best: 1280, hp: 5, stamina: 10, luck: 5 }, got: { badges: Array.from({ length: 8 }, () => ({ name: LONGITEM })), rewards: Array.from({ length: 6 }, (_, i) => ({ name: LONGITEM, kind: 'item', taken: i % 2 > 0 })) }, card: { url: COVER, title: LONG }, cover: COVER, ending: SAID, bag: { items: thing(12).map((q) => ({ ...q, name: LONGITEM })), clues: [SAID] }, nodes: stops(12, (i) => ({ ...mine(i), name: `${i + 1} · ${LONG}` })) },
};
const RUN = {
  enabled: true, sessionId: 'sample', card: { serial: 'CY-2612-0042', completedAt: '2026-12-23 15:40:00' }, road: { over: true },
  start: { n: 14, ok: true }, mid: { n: 7, ok: false }, end: { n: 20, ok: true, crit: true },
};

function sample(name) {
  const bare = name === '最空' || name === '全无', run = { ...RUN, sessionId: `sample-${name}`, echo: bare ? [] : [{ stop: 2, text: '我把伞撑开，里面是干的。' }] };
  if (name === '半路') Object.assign(run, { card: null, start: null, mid: null, end: null });
  const play = { topicName: '最后一件失物', ...PLAY[name] };
  return { run, play, trip: M.passport(run, play) };
}
function open(name, draw = () => null) {
  const { trip } = sample(name), kept = new Map(), got = (u) => { if (!kept.has(u)) kept.set(u, draw(u)); return kept.get(u); };
  const photos = trip.photos.slice(0, 2).filter((p) => got(p.url));
  return { trip: { ...trip, photos }, photos: photos.map((p) => got(p.url)), ...M.contents(trip, got) };
}

module.exports = { names: Object.keys(PLAY), sample, open, PICS, SITE, CHAPTER, COVER };
