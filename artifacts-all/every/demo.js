// 看图用的样例：真的 any.js 把故事页的 data 整理成护照的数据，真的 run-passport 组件画出来。站名、字、图都是编的
const any = require('../../chengyinhub-xcx/subpackagePass/run-passport/lib/any.js');
const NAMES = ['旧书店', '失物招领处', '老邮局', '钟楼', '河边长椅', '唱片行', '末班车站', '照相馆'], PICS = [13512, 14313, 13612, 13212, 14411, 14712], pic = (i) => `https://sample/99${PICS[i % 6]}.jpg`;
const node = (i, more) => ({ nodeId: i + 1, chapterId: 1, name: `${i + 1} · ${NAMES[i]}`, lat: 31.2 + i / 500, lng: 121.4 + i / 700, done: true, doneAt: Date.UTC(2026, 11, 23, 5, 10 + i * 17), picUrl: i % 3 ? '' : pic(i), imgUrl: pic(i + 1), ...more });
const nodes = (n, more = () => ({})) => NAMES.slice(0, n).map((_, i) => node(i, more(i)));
const BAG = { items: [{ id: 'a', name: '旧雨伞', image: pic(0) }, { id: 'b', name: '黄铜钥匙', image: '' }, { id: 'c', name: '半张车票', image: pic(2) }], clues: [{ id: 'd', name: '线索', content: '伞柄上刻着一个「安」字' }] };
const page = (more) => ({ mode: 1, allDone: true, topicName: '最后一件失物', topicCover: pic(5), chapterCards: [], nodes: nodes(6), themeBag: BAG, ...more });
const REPORT = { completedAt: '2026-12-23 15:40:00', rewards: { nodes: [{ nodeId: 1, status: 'claimed', reward: '到店券:一杯热茶' }, { nodeId: 2, status: 'pending', reward: '老板留的一张明信片' }] } }, ENDING = '伞还了回去，雨也停了。';
// 每一类一场。走到一半的 allDone 是 false，后面的站没做
const KIND = {
  城市: page(), 城市一半: page({ allDone: false, nodes: nodes(7, (i) => (i > 2 ? { done: false, doneAt: null, picUrl: '' } : {})) }),
  自由: page({ mode: 2, topicName: '样例街区', nodes: nodes(5), themeBag: {} }), 自由一半: page({ mode: 2, allDone: false, topicName: '样例街区', nodes: nodes(5, (i) => (i > 1 ? { done: false, doneAt: null, picUrl: '' } : {})), themeBag: {} }),
  老场次: page({ nodes: nodes(4, () => ({ doneAt: null, picUrl: '', imgUrl: '', lat: 0, lng: 0 })), themeBag: {}, topicCover: '' }),
};
const ticket = { title: '最后一件失物', sub: '城市定向', tag: '已通关', go: '查看记录', image: pic(5) };
const scene = (kind, seen) => { const d = KIND[kind], open = !d.allDone, trip = any.tripOf(d, { id: kind, half: open, ending: kind === '老场次' ? '' : ENDING, report: open || kind === '老场次' ? null : REPORT, badges: open || kind === '老场次' ? [] : [{ name: '样例章', img: pic(3) }], minutes: open || kind === '老场次' ? undefined : 150, score: kind === '城市' ? 460 : undefined, best: kind === '城市' ? 520 : undefined });
  return { component: true, props: { show: true, data: { trips: [trip], seen, actions: seen && !open ? [{ type: 'share', text: '分享' }, { type: 'route', text: '回到路线' }] : [], ticket: open ? undefined : ticket, road: { ok: true } } }, assets: { 'https://sample/': '/@sample/' }, app: { globalData: { statusBarHeight: 47, navBarHeight: 44 } }, steps: [] }; };
const scenes = {}; Object.keys(KIND).forEach((k) => { scenes[`${k}-再进`] = scene(k, true); if (KIND[k].allDone) scenes[`${k}-刚走完`] = scene(k, false); });
module.exports = { scenes };
