/* 给种子的随机数（mulberry32），同一个种子永远同一串。种子怎么收拾由叫的人定，这里原样用。 */
module.exports = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
