const table = require('./table.js');
const { lookOf, palOf } = require('../core/look.js');

// 颜色和材质只从这里取。页面色 + 骰子三色 + 骰子里的光。
const OK = '#22b455';
const NO = '#ff3b30';
const LAMP = {
  stardust: { kind: 0, glow: '#cfe0ff', ok: '#3dff86', no: '#ff4a3d', luckGlow: '#ffd766' },
  paper: { kind: 1, glow: '#ffb45c', ok: '#6fe07a', no: '#ff5238', luckGlow: '#ffc64a' },
  survival: { kind: 2, glow: '#ff7a2a', ok: '#4dff8a', no: '#ff3a22', luckGlow: '#ffb325' },
  cyber: { kind: 3, glow: '#7fe6ff', ok: '#35ff9a', no: '#ff3b52', luckGlow: '#ffcb2e' },
};
// 幸运面：1～4 颗一颗比一颗暖，满 5 颗才是金
const LUCK = {
  stardust: ['#b98a7c', '#d28d6c', '#ea9358', '#ff9c4a', '#ffd257'],
  paper: ['#b0826a', '#c9835a', '#e0854a', '#f58c42', '#f0bd4a'],
  survival: ['#b27f6c', '#cf7f58', '#ea8044', '#ff8636', '#ffbe32'],
  cyber: ['#b88492', '#d8867e', '#f28a66', '#ff9552', '#ffc926'],
};
const CRIT = '#ffc233';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function lum(hex) {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function mix(a, b, t) {
  const to = rgb(b);
  const hex = rgb(a).map((v, i) => Math.round(v + (to[i] - v) * t).toString(16).padStart(2, '0'));
  return `#${hex.join('')}`;
}

function skin(look, pal) {
  const l = lookOf(look);
  const p = palOf(pal);
  const c = table[l][p];
  return { ...c, ...LAMP[l], look: l, pal: p, luck: LUCK[l], crit: CRIT, good: OK, bad: NO };
}

// 写到组件根节点 style 上，wxss 里用 var(--pr-ink) 这些
function skinVars(look, pal) {
  const c = table[lookOf(look)][palOf(pal)];
  return ['bg', 'ink', 'mute', 'acc', 'acc2', 'card', 'popc', 'ctl', 'dim', 'glass', 'line']
    .map((k) => `--pr-${k}:${c[k]}`)
    .concat([`--pr-die:${c.die[0]}`, `--pr-die-ink:${c.die[1]}`, `--pr-die-edge:${c.die[2]}`])
    .join(';');
}

module.exports = { skin, skinVars, lum, contrast, mix, rgb };
