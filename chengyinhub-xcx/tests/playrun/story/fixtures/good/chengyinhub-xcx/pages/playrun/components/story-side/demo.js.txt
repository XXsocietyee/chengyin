const { states, said } = require('../../core/sample.js');
const d = { title: '纸条上的规矩', lines: ['纸条是上一任看店的人留的。'], gift: '你在登记簿上添了一行：{pet}，已领走。', state: 'idle', said: null };
const w = (kind, title) => ({ data: { title: '', lines: [], gift: '', state: 'idle', way: { kind, k: '第二章', title } } });
module.exports = states({ 入口: { data: d }, 打开中: { data: Object.assign({}, d, { state: 'opening' }) }, 做完: { data: Object.assign({}, d, { state: 'done', said }) }, 下一章: w('next', '簿子上的名字'), 进结局: w('end', '进入结局'), 收尾: w('fin', '收下最后一张签') });
module.exports.drive = (c, a) => c.onScroll(a);
