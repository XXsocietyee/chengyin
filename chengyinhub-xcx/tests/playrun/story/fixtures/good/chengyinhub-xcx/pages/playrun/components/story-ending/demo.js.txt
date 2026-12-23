const { states, said } = require('../../core/sample.js');
const die = (o) => Object.assign({ kind: 'end', n: 13, total: 21, need: 22, ok: true, lucky: false }, o), take = '收下最后一张签', name = '她自己来拿';
module.exports = states({
  圆满: { data: { said, name, lines: ['七点五十，有人推门进来。', '她先蹲下去，摸了摸{pet}。'], version: 'whole', die: die(), take } },
  遗憾: { data: { said, name, lines: ['八点，车来了，她还没到。', '车开出去很远，{pet}还趴在后窗上看。'], version: 'regret', die: die({ total: 14, ok: false }), take } },
  没掷过: { data: { said, name, lines: ['七点五十，有人推门进来。'], version: '', die: null, take } },
  没写过话: { data: { said: null, name, lines: ['七点五十，有人推门进来。'], version: 'whole', die: die(), take } },
});
