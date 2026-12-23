const table = require('./table.js');
const PLAIN_ACC = { survival: { default: '#A99BFF', blue: '#F2CF63', white: '#185F6D' } };
const { lookOf, palOf } = require('../core/look.js');
const { rgb, lum, contrast, mix } = require('./color.js');
const { OK, NO, CRIT, LAMP, LUCK, dieResult, dieLook, luckTone, dieFlat } = require('./die.js');
const { material } = require('./material.js');
const { choiceSkin } = require('./choice.js');

// 颜色和材质只从这里取。用法见同目录 README.md。
// dice === false：这一局没开掷骰，末世用故事页原来的主色；不传就是掷骰的
function skin(look, pal, dice) {
  const l = lookOf(look);
  const p = palOf(pal);
  const { words, ...c } = table[l][p];
  if (dice === false) c.acc = (PLAIN_ACC[l] || {})[p] || c.acc;
  const m = material(l, c);
  // 对、错、提示当文字写时用：浅底各有加深过的一组，深底就是原来的亮色
  const [goodText, badText, tipText] = words || [OK, NO, m.gold];
  return {
    ...c,
    ...LAMP[l],
    look: l,
    pal: p,
    luck: LUCK[l],
    crit: CRIT,
    good: OK,
    bad: NO,
    goodText,
    badText,
    tipText,
    ...m,
    dieOk: dieResult(c.die, true),
    dieNo: dieResult(c.die, false),
  };
}

const PAGE = ['bg', 'ink', 'mute', 'acc', 'acc2', 'card', 'popc', 'ctl', 'dim', 'glass', 'line'];
const MATERIAL = {
  ui: 'ui', face: 'face', brush: 'brush', 'go-face': 'goFace', r: 'r', rs: 'rs', 'go-r': 'goR',
  'go-shadow': 'goShadow', go: 'go', 'go-ink': 'goInk', sub: 'sub', 'sub-ink': 'subInk',
  strong: 'strong', gold: 'gold', veil: 'veil',
  good: 'goodText', bad: 'badText', tip: 'tipText',
};

function flatVars(name, die) {
  const f = dieFlat(die);
  return [`--pr-${name}-a:${f.a}`, `--pr-${name}-b:${f.b}`, `--pr-${name}-n:${f.ink}`, `--pr-${name}-l:${f.line}`];
}

// 写到组件根节点 style 上，wxss 里用 var(--pr-ink) 这些
function skinVars(look, pal, dice) {
  const s = skin(look, pal, dice);
  return PAGE.map((k) => `--pr-${k}:${s[k]}`)
    .concat([`--pr-die:${s.die[0]}`, `--pr-die-ink:${s.die[1]}`, `--pr-die-edge:${s.die[2]}`])
    .concat(Object.keys(MATERIAL).map((k) => `--pr-${k}:${s[MATERIAL[k]]}`))
    .concat(flatVars('d', s.die), flatVars('dy', s.dieOk), flatVars('dx', s.dieNo))
    .join(';');
}

module.exports = { skin, skinVars, lum, contrast, mix, rgb, dieResult, dieLook, luckTone, dieFlat, choiceSkin };
