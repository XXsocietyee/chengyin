// 真组件要的 data：tests/playrun/passport-samples.js 的样例，图的地址换成能取到的
const S = require('../chengyinhub-xcx/tests/playrun/passport-samples.js');
const fix = (t) => JSON.parse(JSON.stringify(t).replace(/"\/(?:\.\.\/assets|images)\/([^"]+)"/g, (a, p) => `"https://sample/${/^covers/.test(p) ? p : 'covers/official-20-chapters/9915114.jpg'}"`));
const { ending } = S.sample('最长').trip, ACTIONS = [{ type: 'share', text: '分享' }, { type: 'again', text: '再走一条线' }, { type: 'record', text: '这一趟的记录' }];
const scene = (name, more, data) => ({ component: true, props: { show: true, data: { trips: [{ ...fix(S.sample(name).trip), ...more }], seen: true, actions: name === '半路' ? [] : ACTIONS, ...data } }, assets: { 'https://sample/': '/@sample/' }, app: { globalData: { statusBarHeight: 47, navBarHeight: 44 } }, wx: {}, steps: [] });
module.exports = { scenes: { 全有: scene('全有'), 半路: scene('半路'), 最长句: scene('全有', { ending }), 头一回: scene('全有', { ending }, { seen: false, wait: false, ticket: { title: '最后一件失物', sub: '城市定向', tag: '已通关', go: '再走一次' } }) } };
