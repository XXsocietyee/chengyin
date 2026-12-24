// 外观的四个代号和五个配色。外面传进来的值先过这里，不认识的落回默认。
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const PALS = ['default', 'red', 'yellow', 'blue', 'white'];

// 选择题的样子由主题定（RULES 第 8 节第 2 条），发布者不能选
const CHOICE = { stardust: 'choice-dot', survival: 'choice-dot', paper: 'choice', cyber: 'choice' };

const lookOf = (v) => (LOOKS.includes(v) ? v : 'stardust');
// 配色后面带 -plain：这个主题没开掷骰，颜色用故事页原来的（见 skins/row.js）。别处一律当原来那个配色
const PLAIN = /-plain$/;
const isPlain = (v) => PLAIN.test(v);
const palOf = (v) => { const p = String(v || '').replace(PLAIN, ''); return PALS.includes(p) ? p : 'default'; };
const choiceStyle = (look) => CHOICE[lookOf(look)];

module.exports = { LOOKS, PALS, lookOf, palOf, isPlain, choiceStyle };
