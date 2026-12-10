// 判定在屏上留够了,故事才自己往下接(车道 VERDICT,2026-12-10)。
//
// 原型(web/src/world/games.js gameApi.ok):判对 = 抖点波 1050ms + 绿勾 700ms 显出 + 一句话,750ms 起卡收成
// 「眉标 + 答案 + 结果行」并闪一圈绿(gkFlash 900ms);这张卡一直留着,玩家按「继续」才走。
// 小程序这边回执一到 0.9 秒就 continueStoryGame —— 卡被整块收走(playKit.kit = null),勾还没显完就没了,
// 业主看到的就是「答对后卡收成空条 / 一片空白」。按不按「继续」归 FLOW 车道;这里只保证判定先被看见:
// 至少留到收起 + 闪圈走完(750 + 900),再留够读那一句的时间 —— 取原型判错那行的寿命 2700ms(games.js api.bad)。
// 减弱动态一样要留:省掉的是动画,不是这句话。
const WON_MS = 750;
const FLASH_MS = 900;
const HOLD_MS = 2700;

/** 判对回执到了之后,过多久才允许自动接回故事(ms) */
function advanceDelay() { return HOLD_MS; }

module.exports = { advanceDelay, HOLD_MS, WON_MS, FLASH_MS };
