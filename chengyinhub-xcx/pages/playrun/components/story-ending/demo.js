// 每个状态一份假数据。只用虚构的样例主题《最后一件失物》。
const said = { text: '抱上录音机，给她送过河去', dwell: '1131124311' };
const take = '收下最后一张签', name = '最后一件失物';
const end = (n, total, ok, more) => Object.assign({ kind: 'end', n, total, need: 22, ok, lucky: false, final: true }, more);
const WIN = ['后来那间屋子改成了早餐铺。窗台上留着一台录音机，每天七点五十，有人在里面说一句：「听得见。」'];
const LOSE = ['走到桥上，天就亮了。十七号的灯灭了，门上挂着锁。', '你把录音机放在门口，补上了那张一直没写的签：', '「阿禾的。不急，等你回来拿。」'];
const LONG = ['八点，车来了，她还没到。你把录音机放在门口的台阶上，底下压着登记簿，翻在她那一页。', '车开出去很远，{pet}还趴在后窗上看。对岸那盏灯亮了一下，又灭了，谁也没有说那是不是她。', '后来每年的这一天，都有人在那间早餐铺的窗台上放一枝水草，水是渡口的，瓶子是失物招领处的。'];
const base = { show: true, look: 'stardust', pal: 'default', reduced: false, pet: 'peng', petName: '' };
const state = (data, more) => Object.assign({}, base, { data: Object.assign({ name, take, said }, data) }, more);

const states = {
  圆满: state({ version: 'whole', lines: WIN, die: end(16, 23, true) }),
  遗憾: state({ version: 'regret', lines: LOSE, die: end(3, 10, false) }),
  圆满幸运: state({ version: 'whole', lines: WIN, die: end(2, 2, true, { lucky: true }) }),
  普通: state({ version: '', lines: ['回去的路上，{pet}走得很慢，一直在听。'], die: null }),
  没写过话: state({ version: 'whole', lines: WIN, die: end(16, 23, true), said: null }),
  最长圆满: state({ version: 'whole', lines: LONG, die: end(16, 23, true), said: { text: '把门留着，灯也留着，录音机就放在窗台上，等她哪天自己想起来，再慢慢走过桥来拿' }, take: '收下《最后一件失物》的纪念' }, { pet: 'mian' }),
  最长遗憾: state({ version: 'regret', lines: LONG, die: end(3, 10, false), said: { text: '把门留着，灯也留着，录音机就放在窗台上，等她哪天自己想起来，再慢慢走过桥来拿' }, take: '收下《最后一件失物》的纪念' }, { pet: 'douya' }),
  重进: state({ version: 'regret', lines: LOSE, die: end(3, 10, false), still: true }),
  减弱动态: state({ version: 'whole', lines: WIN, die: end(16, 23, true) }, { reduced: true }),
  没有结局: Object.assign({}, base, { data: null }),
};

module.exports = { states };
