// 发布页「画面风格」一键预设(proto-1208 theme 车道):点一下套上一整套协调的外观 ——
// 风格 + 风格参数 + 配色 + 字体 + 文字动效 + 转场 + 章节开场 / 弹窗 / 背包 / 答对记号 + 天气 / 时段 + 开场云层 + 按压 + 陪伴角色。
// 前五套 = 五个官方主题的外观(sql/draft_20261207_theme_fixes.sql D 段 + 原型 data.js EXTRA 的领路角色),后四套 = 每种风格各一套。
// 预设只是作者手里的起点:套上后「高级」里每一项照样能改;官方主题与作者主题用同一套工具。圣诞(XMAS)不在其中。
// 不动作者自己写的内容:每章天气 / 时段(times / weathers)、故事读数(story)保留。
const themeLook = require('../utils/publish/theme-look.js');

const PRESETS = [
  { key: 'cat', label: '一猫三主', look: { style: 'STARDUST', params: { tone: 'WARM' }, palette: 'DEFAULT', storyFont: 'HAND', companion: 'CAT' } },
  { key: 'letter', label: '迟到情书', look: { style: 'PAPER', params: { paper: 'KRAFT' }, palette: 'YELLOW', storyFont: 'SONG', companion: 'POSTMAN' } },
  { key: 'seven', label: '七封信', look: { style: 'PAPER', params: { paper: 'XUAN' }, palette: 'BLUE', storyFont: 'HAND', companion: 'CLOCK' } },
  { key: 'painting', label: '爷爷的画', look: { style: 'SURVIVAL', params: { climate: 'RAIN' }, palette: 'BLUE', storyFont: 'KAI', companion: 'GRANDPA' } },
  { key: 'strike', label: '旧物罢工', look: { style: 'CYBER', params: { neon: 'YELLOW_CYAN' }, palette: 'DEFAULT', storyFont: 'HEI', companion: 'METER' } },
  { key: 'starry', label: '星夜', look: { style: 'STARDUST', params: { density: 'DENSE', drift: 'SLOW', tone: 'COOL' }, palette: 'BLUE', storyFont: 'SONG', textFx: 'gather', tod: 'NIGHT' } },
  { key: 'xuan', label: '宣纸', look: { style: 'PAPER', params: { paper: 'XUAN', grain: 'LIGHT', stamp: 'SEAL' }, palette: 'WHITE', storyFont: 'KAI', textFx: 'ink' } },
  { key: 'snow', label: '雪原', look: { style: 'SURVIVAL', params: { climate: 'SNOW', volatility: 'CALM', edge: 'HP' }, palette: 'BLUE', storyFont: 'HEI', textFx: 'wind', tod: 'DAWN' } },
  { key: 'dusk', label: '黄昏城', look: { style: 'CYBER', params: { neon: 'CYAN_PINK', current: 'HIGH', glitch: 'TRANSITION' }, palette: 'YELLOW', storyFont: 'BOLD', textFx: 'decode' } },
];

/** 预设决定的所有项(不含作者内容 times / weathers / story / map)。 */
const OWNED = ['style', 'params', 'palette', 'storyFont', 'textFx', 'transition', 'gate', 'pop', 'bag', 'answer', 'weather', 'tod', 'press', 'intro', 'companion'];

/** 一套预设完整规范化后的外观(其余项 = 跟随风格 / 默认)。 */
function presetLook(p) { return themeLook.normalizeLook(Object.assign({ transition: 'AUTO' }, p.look)); }

/** 把预设套到现有外观上:预设管的项整组换掉,作者内容(每章天气 / 时段、故事读数、底图)保留。 */
function applyPreset(current, key) {
  const p = PRESETS.find((x) => x.key === key);
  if (!p) return themeLook.normalizeLook(current);
  const cur = themeLook.normalizeLook(current), next = presetLook(p);
  ['times', 'weathers', 'story', 'map'].forEach((k) => { if (cur[k] !== undefined) next[k] = cur[k]; });
  // 末世不收主题级天气(用自己的 climate);每章天气照留
  return themeLook.normalizeLook(next);
}

/** 当前外观正好是哪一套预设(预设管的项全一致);都不是 = ''。 */
function matchPreset(current) {
  const cur = themeLook.normalizeLook(current);
  const pick = (n) => JSON.stringify(OWNED.map((k) => (n[k] === undefined ? null : n[k])));
  const now = pick(cur);
  const hit = PRESETS.find((p) => pick(presetLook(p)) === now);
  return hit ? hit.key : '';
}

module.exports = { PRESETS, OWNED, presetLook, applyPreset, matchPreset };
