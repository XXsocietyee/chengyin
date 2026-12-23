/* 每个状态一份假数据，只用样例主题《最后一件失物》。run 摘自 contract/dice-run/samples.json 的同名状态。 */
const { fromRun, pieces } = require('./model.js');
const { face, value } = require('./draw.js');

const TEXT = '架子顶上轻轻响了一声，有张纸条飘下来，落在阿蓬头上。';
const LAST = '过了很久，对岸传来一声：「听得见。」';
const say = { mid: '砸到我了！要不要看看写的什么？', end: '最后一次，我陪你掷。' };
const MISS = '阿蓬把纸条顶在头上走了两步，一阵风从门缝里进来，纸条飘进了柜子底下。';
const die = (kind, n, need, total, ok, more) => ({ kind, n, need, total, ok, crit: n === 20, lucky: false, luck: 2, bonus: [], canReroll: false, rerolled: false, final: true, ...more });
const RUN = {
  没轮到: { canRoll: '', mid: null, end: null },
  路上可以掷: { canRoll: 'mid', mid: null, end: null },
  '路上没过，问要不要重掷': { canRoll: '', mid: die('mid', 7, 16, 14, false, { final: false, canReroll: true }), end: null },
  路上险胜: { canRoll: '', mid: die('mid', 9, 16, 16, true), end: null },
  路上掷出20: { canRoll: '', mid: die('mid', 20, 16, 20, true), end: null },
  路上落在幸运面: { canRoll: '', mid: die('mid', 1, 16, 1, true, { lucky: true }), end: null },
  '没有幸运，没过就定了': { canRoll: '', mid: die('mid', 2, 16, 9, false, { luck: 0 }), end: null, miss: MISS },
  结尾可以掷: { canRoll: 'end', mid: die('mid', 9, 16, 16, true), end: null },
  圆满: { canRoll: '', mid: die('mid', 9, 16, 16, true), end: die('end', 16, 22, 23, true) },
  遗憾: { canRoll: '', mid: die('mid', 9, 16, 16, true), end: die('end', 3, 22, 10, false) },
};
Object.keys(RUN).forEach((k) => { RUN[k] = { v: 1, enabled: true, pet: 'peng', miss: null, say, ...RUN[k] }; });

const mid = (name, text) => ({ show: true, run: RUN[name], data: fromRun(RUN[name], { kind: 'mid', text: text || TEXT }) || { kind: 'mid', text: text || TEXT, state: '' } });
const end = (name) => ({ show: true, run: RUN[name], data: fromRun(RUN[name], { kind: 'end' }) });

const states = {
  'mid-none': mid('没轮到'),
  'mid-idle': mid('路上可以掷'),
  'mid-opening': mid('路上没过，问要不要重掷'),
  'mid-win': mid('路上险胜'),
  'mid-crit': mid('路上掷出20'),
  'mid-lucky': mid('路上落在幸运面'),
  'mid-lose': mid('没有幸运，没过就定了'),
  'mid-quote': mid('路上可以掷', LAST),
  'end-idle': end('结尾可以掷'),
  'end-win': end('圆满'),
  'end-lose': end('遗憾'),
};

/* scripts/dice-shot 用：只看二十套配色下骰子的四种样子。整行排版由 tests/playrun/m7-e/shots.js 用真模板画 */
const scenes = {
  faces: {
    at: [0],
    mount(env) {
      env.text(pieces(TEXT).map((p) => p.t).join(''), 'left:29px;right:29px;top:60px;font-size:17px;line-height:1.95');
      ['mid-idle', 'mid-win', 'mid-lose', 'mid-lucky'].forEach((k, i) => {
        const f = face(env.look, env.pal, states[k].data.die);
        const v = value(states[k].data.die);
        env.text(v === null ? '' : String(v), `left:${40 + i * 80}px;top:180px;width:40px;height:40px;line-height:40px;text-align:center;font-size:15px;font-weight:800;color:${f.num};background:${f.bg.replace(/"/g, "'")}`);
      });
    },
  },
};

module.exports = { states, scenes, RUN };
