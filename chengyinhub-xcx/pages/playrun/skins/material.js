const { mix, rgb } = require('./color.js');

// 字体、圆角、主按钮、七种题共用的几样颜色。值是网页 getComputedStyle 读到的最后生效值。
const UI = '-apple-system,BlinkMacSystemFont,PingFang SC,Helvetica Neue,Noto Sans SC,sans-serif';
const SONG = 'Songti SC,STSong,Noto Serif SC,serif';
// CyWenKai、CyMaShan 是网络字体，没下到就用后面的系统字
const KAI = 'CyWenKai,Kaiti SC,STKaiti,Songti SC,Noto Serif SC,serif';
const BRUSH = `CyMaShan,STKaiti,${UI}`;

// go 主按钮 [底, 字]，sub 次按钮 [底, 字]
const LOOK = {
  stardust: {
    face: UI, goFace: UI, r: '26px', rs: '16px', goR: '999px', goShadow: '0 8px 22px rgba(0,0,0,.28)',
    // 网页的白药丸只放在深色玻璃上；浅底那一套直接放页面上会看不见，换成网页给它的另一对（--gk-hi、--gk-on）
    go: (c) => (c.light ? [c.ink, '#ffffff'] : ['#ffffff', '#0b0b10']),
    sub: (c) => (c.light ? [`rgba(${rgb(c.ink).join(',')},.1)`, c.ink] : ['rgba(255,255,255,.1)', '#ffffff']),
  },
  paper: {
    face: KAI, goFace: SONG, r: '5px', rs: '3px', goR: '2px', goShadow: 'none',
    go: (c) => [c.acc, c.light ? '#fbf6ec' : '#1c1a18'],
    sub: (c) => [`rgba(${rgb(c.ink).join(',')},.09)`, c.ink],
  },
  survival: {
    face: UI, goFace: UI, r: '10px', rs: '6px', goR: '999px', goShadow: '0 8px 20px rgba(0,0,0,.2)',
    go: (c) => (c.light ? ['#1b1f24', '#ffffff'] : ['#ffffff', '#14202b']),
    sub: (c) => [`rgba(${rgb(c.ink).join(',')},.15)`, c.ink],
  },
  cyber: {
    face: UI, goFace: UI, r: '14px', rs: '10px', goR: '10px', goShadow: 'none',
    go: (c) => [c.acc, '#0b0c0f'],
    sub: () => ['#262830', '#f4f5f7'],
  },
};

// 七种题铺在故事上的那层底
function veil(look, c) {
  if (look === 'cyber') return `rgba(${rgb(c.bg).join(',')},.88)`;
  if (look === 'survival') return `rgba(${rgb(c.bg).join(',')},${c.light ? '.65' : '.6'})`;
  return 'transparent';
}

// 纸斑只有纸本有：浅纸上的红章按钮掉白点，黑纸上的金按钮掉黑点
function grain(look, c) {
  if (look !== 'paper') return '';
  return c.light ? 'pr-grain' : 'pr-grain pr-grain--dark';
}

function material(look, c) {
  const m = LOOK[look];
  const [go, goInk] = m.go(c);
  const [sub, subInk] = m.sub(c);
  return {
    ui: UI,
    face: m.face,
    brush: BRUSH,
    goFace: m.goFace,
    r: m.r,
    rs: m.rs,
    goR: m.goR,
    goShadow: m.goShadow,
    go,
    goInk,
    sub,
    subInk,
    strong: c.light ? mix(c.ink, '#0c0a08', 0.55) : mix(c.ink, '#ffffff', 0.25),
    gold: c.light ? '#b8842b' : '#edbb5c',
    veil: veil(look, c),
    grain: grain(look, c),
  };
}

module.exports = { material };
