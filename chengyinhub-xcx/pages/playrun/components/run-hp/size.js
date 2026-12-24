// run-hp 占多大，设计像素。心看得见的长 HEART，小图四边留给光和影子，所以框是 BOX。index.wxss 照这几个数写。
const BOX = 34, HEART = 21.4, SIDE = 6, GAP = 5, FONT = 17, MOST = 6;   // SIDE：框里心外面的空；名字最多占 MOST 个字宽
const wide = (s) => Array.from(String(s)).reduce((w, c) => w + (c.charCodeAt(0) < 256 ? 0.68 : 1), 0) * FONT;
/** 整个多宽，宁可算宽一点；数字按两位以内 */
const width = (name, max) => Math.ceil(BOX - SIDE + Math.min(wide(name), MOST * FONT) + GAP + wide(`${max}/${max}`));
module.exports = { BOX, HEART, FONT, width };
