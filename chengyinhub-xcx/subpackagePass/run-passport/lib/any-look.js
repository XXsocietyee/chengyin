'use strict';
// 线路的外观 → 护照的一套和配色。现有的外观一个不漏列在这里（取值同 pages/play/utils/theme-look.js 的 STYLES、PALETTES、XMAS）。
// 每项是 [look, pal]。没配过外观的老主题故事页就是星尘，护照也用星尘。
const PALS = ['DEFAULT', 'BLUE', 'RED', 'YELLOW', 'WHITE'];
const five = (look) => Object.fromEntries(PALS.map((p) => [p, [look, p.toLowerCase()]]));
const TABLE = {
  STARDUST: { ...five('stardust'), XMAS: ['stardust', 'blue'] }, // 圣诞是星尘的第六种配色，护照没有这一档，用最近的松绿
  PAPER: five('paper'),
  SURVIVAL: five('survival'),
  CYBER: five('cyber'),
};

// look 是 normalizeLook 的结果（{style, palette}），也认空的
function passLook(look) {
  const { style, palette } = look || {}, row = TABLE[String(style || '').toUpperCase()] || TABLE.STARDUST;
  const [l, p] = row[String(palette || '').toUpperCase()] || row.DEFAULT;
  return { look: l, pal: p };
}

module.exports = { TABLE, passLook };
