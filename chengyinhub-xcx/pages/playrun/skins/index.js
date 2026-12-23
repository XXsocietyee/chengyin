const table = require('./table.js');
const { lookOf, palOf } = require('../core/look.js');
const { rgb, lum, contrast, mix } = require('./color.js');
const { OK, NO, CRIT, LAMP, LUCK, dieResult, dieLook, luckTone, dieFlat } = require('./die.js');
const { material } = require('./material.js');
const { choiceSkin } = require('./choice.js');

// 颜色和材质只从这里取。用法见同目录 README.md。
function skin(look, pal) {
  const l = lookOf(look);
  const p = palOf(pal);
  const c = table[l][p];
  return {
    ...c,
    ...LAMP[l],
    look: l,
    pal: p,
    luck: LUCK[l],
    crit: CRIT,
    good: OK,
    bad: NO,
    ...material(l, c),
    dieOk: dieResult(c.die, true),
    dieNo: dieResult(c.die, false),
  };
}

const PAGE = ['bg', 'ink', 'mute', 'acc', 'acc2', 'card', 'popc', 'ctl', 'dim', 'glass', 'line'];
const MATERIAL = {
  ui: 'ui', face: 'face', brush: 'brush', 'go-face': 'goFace', r: 'r', rs: 'rs', 'go-r': 'goR',
  'go-shadow': 'goShadow', go: 'go', 'go-ink': 'goInk', sub: 'sub', 'sub-ink': 'subInk',
  strong: 'strong', gold: 'gold', veil: 'veil',
};

function flatVars(name, die) {
  const f = dieFlat(die);
  return [`--pr-${name}-a:${f.a}`, `--pr-${name}-b:${f.b}`, `--pr-${name}-n:${f.ink}`, `--pr-${name}-l:${f.line}`];
}

// 写到组件根节点 style 上，wxss 里用 var(--pr-ink) 这些
function skinVars(look, pal) {
  const s = skin(look, pal);
  return PAGE.map((k) => `--pr-${k}:${s[k]}`)
    .concat([`--pr-die:${s.die[0]}`, `--pr-die-ink:${s.die[1]}`, `--pr-die-edge:${s.die[2]}`])
    .concat(Object.keys(MATERIAL).map((k) => `--pr-${k}:${s[MATERIAL[k]]}`))
    .concat(flatVars('d', s.die), flatVars('dy', s.dieOk), flatVars('dx', s.dieNo))
    .join(';');
}

module.exports = { skin, skinVars, lum, contrast, mix, rgb, dieResult, dieLook, luckTone, dieFlat, choiceSkin };
