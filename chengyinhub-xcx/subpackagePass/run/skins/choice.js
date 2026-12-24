const { row } = require('./row.js');
const { lookOf, palOf, choiceStyle } = require('../core/look.js');
const { mix } = require('./color.js');
const { material } = require('./material.js');

// 选择题两种样子的颜色和材质。哪个主题用哪一种由 choiceStyle 定。
// 灯管颜色跟配色走，和主题强调色不是一回事
const NEON = { default: '#ff4a63', red: '#ffb03a', yellow: '#ff6a3d', blue: '#ff4f8b', white: '#ff5a4a' };

// 圆形句号：整屏只有两种颜色，答对就翻到下一张底。网页 7-dot.js 的 gr() 和 play.js 的 PACK()
const DOT = {
  stardust: (c, ink) => ({
    font: 'Helvetica Neue,Helvetica,PingFang SC,sans-serif',
    weight: 600,
    stroke: 0,
    slats: 0,
    chip: false,
    spring: [1, 0.72],
    grounds: [{ b: ink, f: c.bg }, { b: c.bg, f: ink }],
    stop: ink,
  }),
  survival: (c) => {
    const hot = c.light ? '#d9480f' : '#ff6b1a';
    const slab = c.light ? { b: '#23282a', f: '#eef0ea' } : { b: '#dde0d6', f: '#141819' };
    return {
      font: 'DIN Condensed,Arial Narrow,Avenir Next Condensed,PingFang SC,sans-serif',
      weight: 700,
      stroke: 0.055, // 字外面再描一圈，粗细是字号的这么多倍
      slats: 9, // 圆由几条横闸拼成
      chip: true, // 字上有崩漆
      spring: [1.5, 1.15],
      grounds: [{ b: hot, f: '#141819' }, slab],
      stop: hot,
    };
  },
};

// 竹简：几句话叠成一张。sheet 简面，ink 字，mark 站住时的金或灯管，wire 两道缝，pad 手指下的影子
const SLIP = {
  paper: (c, m) => ({
    sheet: c.light ? mix(c.bg, '#fffdf4', 0.62) : mix(c.bg, '#ffffff', 0.1),
    mark: m.gold,
    wire: m.gold,
    pad: '#5d7f96',
    padSize: 52,
    spring: [110, 17],
  }),
  cyber: (c, m, pal) => ({
    sheet: mix('#101219', c.bg, 0.3),
    mark: NEON[pal],
    wire: '#7fd4ff',
    pad: '#ffffff',
    padSize: 26,
    spring: [620, 30],
  }),
};

// grounds[0] 是做题时的底，[1] 是答对翻过去的，再往后两张轮着用
function choiceSkin(look, pal, dice) {
  const l = lookOf(look);
  const p = palOf(pal);
  const c = row(look, pal, dice);
  const m = material(l, c);
  const style = choiceStyle(l);
  if (style === 'choice-dot') return { style, light: c.light, ...DOT[l](c, m.strong) };
  return { style, light: c.light, bg: c.bg, ink: m.strong, font: m.face, brush: m.brush, ...SLIP[l](c, m, p) };
}

module.exports = { choiceSkin };
