// 状态都来自合同 samples.json，题目和站名是《最后一件失物》
const { nodes, run, sent, item } = require('../story.js');

const art = (h, a, b) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 60"><rect width="80" height="60" fill="hsl(${h},30%,26%)"/><circle cx="${a}" cy="${b}" r="9" fill="hsl(${h + 30},70%,72%)"/><path d="M0 60L26 32 46 50 62 38 80 60z" fill="hsl(${h},28%,16%)"/></svg>`)}`;
const SHOTS = { 0: { picUrl: art(20, 20, 18) }, 1: { picUrl: art(200, 58, 16) }, 3: { picUrl: art(280, 40, 14) }, 4: { picUrl: art(120, 24, 20) } };
const FIVE = ['cake', 'charm', 'ticket', 'plaster', 'tea'];
const six = [1, 2, 3, 4, 5, 6].map((n) => item(n, FIVE[(n - 1) % 5]));
const told = sent([[1, 'image', { optionId: 'c' }], [2, 'spell', { text: '渡口' }], [3, 'order', {}], [4, 'match', { pairs: [] }], [5, 'sorting', { placement: { a: 1, b: 1, c: 1, d: 1 } }], [6, 'choice', { optionId: 'c' }]]);
const words = [{ stop: 3, text: '末班船' }];
// 外壳里补一个标红色：真页面由 app.wxss 给
const at = (props, more) => ({ component: true, host: 'width:100%;height:100%;--cy-color-status-danger:#E5484D', props, at: [], steps: [{ wait: 1500 }, { shot: '好了' }], ...more });

module.exports = {
  scenes: {
    物品: at({ nodes: nodes(3), run: run('背包里有东西', { items: six.slice(0, 5), stat: { hp: 4, sta: 6, luck: 3 } }) }),
    满了: at({ nodes: nodes(7), run: run('走故事', { items: six.concat(item(7, 'charm', 'wait')), stat: { hp: 1, sta: 6, luck: 3 } }) }),
    详情: at({ nodes: nodes(3), run: run('背包里有东西', { items: six.slice(0, 5) }) }, { steps: [{ wait: 1500 }, { tap: '.pb-slot.has' }, { wait: 900 }, { shot: '好了' }] }),
    背包线索: at({ tab: 'clues', nodes: nodes(3, SHOTS), run: run('支线做完') }),
    任务: at({ tab: 'game', nodes: nodes(2), run: run('背包里有东西', { answers: told.slice(0, 2) }) }),
    归零: at({ tab: 'game', nodes: nodes(2), run: run('背包里有东西', { answers: told.slice(0, 2), zero: ['hp'], stat: { hp: 0, sta: 10, luck: 3 } }) }),
    本局线索: at({ open: 'clues', nodes: nodes(3), run: run('支线做完', { answers: told.slice(0, 3), words }) }),
    证据卡: at({ open: 'evidence', nodes: nodes(6, SHOTS), run: run('支线做完') }),
    没有照片: at({ open: 'evidence', nodes: nodes(1), run: run('走故事') }),
    获得: at({ open: '', nodes: nodes(2), run: run('走故事') }, { steps: [{ server: { items: [item(1, 'cake'), item(2, 'charm')], stateVersion: 9 } }, { wait: 900 }, { shot: '第一件' }, { wait: 3300 }, { shot: '第二件' }] }),
  },
};
