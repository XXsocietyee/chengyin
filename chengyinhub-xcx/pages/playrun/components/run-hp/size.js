// run-hp 占多大，设计像素。心平时长 26，扣点、加回来的那一下长到 44。小图四边留给光和影子，所以框比心大。index.wxss 照这几个数写。
const BOX = 41, FONT = 17, MOST = 6, SIDE = 2, GAP = 5;   // SIDE：框里心外面的空；名字最多占 MOST 个字宽
const LOSE = 900, GAIN = 700;   // 演一次多少毫秒
const wide = (s) => Array.from(String(s)).reduce((w, c) => w + (c.charCodeAt(0) < 256 ? 0.68 : 1), 0) * FONT;
/** 整个多宽，宁可算宽一点；数字按两位以内 */
const width = (name, max) => Math.ceil(BOX - SIDE + Math.min(wide(name), MOST * FONT) + GAP + wide(`${max}/${max}`));
module.exports = { BOX, FONT, LOSE, GAIN, width };
