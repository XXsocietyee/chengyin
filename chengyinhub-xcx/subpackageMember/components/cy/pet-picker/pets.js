// 五个宠物、面板用到的三套动作、图放在哪。别处要名字也从这里取。
const PETS = [
  { id: 'peng', name: '阿蓬' },
  { id: 'douya', name: '豆芽' },
  { id: 'gudu', name: '咕嘟' },
  { id: 'mashu', name: '麻薯' },
  { id: 'mian', name: '绵绵' },
];
// 图床前缀。换图就换前缀，不覆盖旧文件，免得手机读到旧缓存。
const ART = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/pets5-1/';
// 帧数、帧率和 playrun 的 run-pet/clips.js 一致（那是独立分包，引不过来）。pp：往返播放。
const CLIP = {
  idle: { n: 32, fps: 12, pp: 1 },
  cheer: { n: 14, fps: 15, pp: 0 },
  poke: { n: 20, fps: 18, pp: 0 },
};
const COLS = 8;
const CELL = { w: 360, h: 381 };
const STILL = 12; // idle 第 0～4 帧闭着眼，不动的那张取第 12 帧

const indexOf = (id) => Math.max(0, PETS.findIndex((p) => p.id === id));
const sheet = (id, clip, base) => (base || ART) + id + '/' + clip + '@stage.webp';
const still = (id, tier, base) => (base || ART) + id + '/still@' + (tier || 'stage') + '.webp';

module.exports = { PETS, ART, CLIP, COLS, CELL, STILL, indexOf, sheet, still };
