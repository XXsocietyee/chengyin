/* 末世进场的钟，毫秒。照网页 in-survival.js 6cf2ad97：
   HAND 前后两半交接；NEAR 看见阿蓬、开始走近；WAIT 等骰子停在哪儿；OPEN 底下换成真的掷骰屏；LAND 镜头停稳；GONE 掷骰屏打开以后第几毫秒这一层让开；SWAP 票从纸上那张换成路上那张；TEAR 纸开始撕 */
const HAND = 2640, NEAR = 2400, WAIT = 3120, LAND = 4420, OPEN = LAND - 350, GONE = [700, 840], MS = OPEN + GONE[1], SWAP = [2060, 2160], TEAR = 1240;
/* 盖布那张湿纸：几时露头，几时盖满，几时开始离开，几时走完。FULL 之间底下什么都不用画 */
const WET = [HAND - 230, HAND - 30, HAND + 40, HAND + 260];
module.exports = {HAND, NEAR, WAIT, LAND, OPEN, GONE, MS, SWAP, TEAR, WET};
