// 宠物图：五个宠物同一套规格。换图用新前缀，不覆盖旧的；地址只写在这里。
// 地上的小东西
const PROP_BASE = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/ground-1/';
const PET_BASE = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/pets5-1/';
const COLS = 8;
const CELL = { stage: [360, 381], small: [240, 254] };
// 阿蓬这六个动作会把手伸出去或甩开，窄格子会把手切掉一条，所以用方格；脚的位置和个头不变
const WIDE = { base: PET_BASE.replace('pets5-1', 'pets5-2'), acts: { peng: ['talk', 'walk', 'walkr', 'walks', 'sniff', 'cheer'] }, cell: { stage: [420, 420], small: [280, 280] } };
const FRAMES = {
  idle: 32,
  walk: 16,
  walkr: 16,
  walkf: 16,
  walkb: 16,
  walks: 16,
  walkq: 16,
  sniff: 24,
  cheer: 14,
  sad: 16,
  sleep: 16,
  talk: 24,
  poke: 20,
};

// petArt('mian', 'walk', 'small') → { url, cols, w, h, frames }；不动的样子用 petStill
function petArt(pet, action, size = 'stage') {
  const wide = (WIDE.acts[pet] || []).includes(action), [w, h] = (wide ? WIDE.cell : CELL)[size];
  return { url: `${wide ? WIDE.base : PET_BASE}${pet}/${action}@${size}.webp`, cols: COLS, w, h, frames: FRAMES[action] };
}
const petStill = (pet) => `${PET_BASE}${pet}/still@small.webp`;

const FONT_BASE = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/';
// 字体：name 是注册用的名字；file 接在 FONT_BASE 后面。由 tools/run-assets/fonts.py 切出
const fonts = [
  { name: 'CyMaShan', files: [{ file: 'fonts-1/ma-shan-zheng.woff2', chars: 3645, bytes: 1597628 }] },
  { name: 'CyWenKai', files: [{ file: 'fonts-1/lxgw-wenkai.woff2', chars: 3666, bytes: 815452 }] },
];

module.exports = { PET_BASE, WIDE, FRAMES, petArt, petStill, PROP_BASE, FONT_BASE, fonts };
