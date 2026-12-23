const { states, said } = require('../../core/sample.js');
const die = (kind, total, need, ok, lucky) => ({ kind, n: Math.min(20, total), total, need, ok, lucky: !!lucky });
const dice = [die('start', 12, 11, true), die('mid', 20, 16, true, true), die('end', 14, 22, false)];
const d = { title: '最后一件失物', place: '白塔渡口', date: '2026.12.23', endingName: '她自己来拿', serial: '失物 2101', photo: 'https://img.test/counter.jpg', said, sideSaid: { text: '写上名字' }, closing: '登记簿的最后一行，是她自己签的名。', dice, actions: [{ type: 'share', text: '生成分享卡' }, { type: 'again', text: '再走一条线' }, { type: 'record', text: '看这一趟的记录' }] };
const o = {}; [0, 1, 2, 3].forEach((n) => { o[n + ' 颗'] = { data: Object.assign({}, d, { dice: dice.slice(0, n) }) }; }); o.没写过话 = { data: Object.assign({}, d, { said: null }) };
module.exports = states(o);
