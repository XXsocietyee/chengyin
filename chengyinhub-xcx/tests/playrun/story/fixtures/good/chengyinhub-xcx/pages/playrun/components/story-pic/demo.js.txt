const { states } = require('../../core/sample.js');
const d = { id: 'c1', src: 'https://img.test/counter.jpg', alt: '柜台', seen: false, h: 220 };
module.exports = states({ 未到: { data: d }, 已看过: { data: Object.assign({}, d, { seen: true }) }, 加载失败: { data: Object.assign({}, d, { src: 'https://img.test/missing.jpg' }) }, 减弱动态: { data: d, reduced: true } });
module.exports.drive = (c, a) => c.onScroll(a);
