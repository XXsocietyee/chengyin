// 真组件要的 data：tests/playrun/passport-samples.js 的样例，图的地址换成能取到的
const S = require('../chengyinhub-xcx/tests/playrun/passport-samples.js');
const fix = (t) => JSON.parse(JSON.stringify(t).replace(/"\/(?:\.\.\/assets|images)\/([^"]+)"/g, (a, p) => `"https://sample/${/^covers/.test(p) ? p : 'covers/official-20-chapters/9915114.jpg'}"`));
const scene = (name) => ({ component: true, props: { show: true, data: { trips: [fix(S.sample(name).trip)], seen: true, actions: [] } }, assets: { 'https://sample/': '/@sample/' }, app: { globalData: { statusBarHeight: 47, navBarHeight: 44 } }, wx: {}, steps: [] });
module.exports = { scenes: { 全有: scene('全有'), 半路: scene('半路') } };
