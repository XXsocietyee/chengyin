// 按 pages/play/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
/**
 * pages/play/utils/reading-motion.js —— 阅读面动效档的 JS 镜像(2026-11-21 业主「动画和间距可以快一点、
 * 小一点,读得快的人会着急」)。
 *
 * style/tokens.wxss 的 --cy-motion-read-* 在 JS 里读不到,计时器(setTimeout 链、逐帧解码)只能各留一份;
 * 两处漂移、以及阅读面任何一处超出 CAPS,由 tests/unit/reading-pace-1121.test.js 判红。
 * 规则:
 *   · 读者在等的东西(正文显形、章节门、结局、完成页)一律走本组,不写字面长时长;
 *   · 点一下即走完(页面 skipReveal / 章节门 onTap),动画中途从不拦点击;
 *   · 减弱动态 = 立即(各处已有的 reducedMotion 分支照旧)。
 */
const READ_RISE_MS = 180;
const READ_STAGGER_MS = 40;
const READ_CHAR_MS = 12;
const READ_TRANSITION_MS = 320;
module.exports = { READ_RISE_MS, READ_STAGGER_MS, READ_CHAR_MS, READ_TRANSITION_MS };
