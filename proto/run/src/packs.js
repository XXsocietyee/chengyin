/* 每条路线一份。发布者填的就是这张表：三个数、阿蓬三句话、线索、支线（几段字 + 一道题）、尾声、归零以后撞回几点 HP。
   结局没掷过的那一版在 ends.js。
   after = 第几站之后，那一段的最后一个句号变成骰子。没填的路线用 '*'。 */
const RUNS = {
  '*': {need: 11, mid: 16, end: 22, after: 3, say: '掷到 11，我给你看样东西。', clue: '', ask: '那边好像有东西，要不要看看？', miss: '阿蓬绕了一圈回来，什么也没找着。', name: '', side: '', q: null, gift: '', win: '', lose: ''}
};
Object.defineProperty(RUNS, 'LEAD', {value: '跟我摇骰子\n决定你的点数', writable: true});
