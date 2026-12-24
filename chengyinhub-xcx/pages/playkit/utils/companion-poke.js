// 陪伴角色被戳时说什么、震多重。浮卡点开才用，和浮卡组件一起放在这个分包；角色是谁由故事页 pages/play/utils/play-companion.js 认。

/* 原型 character.js POKES / POKES_AGAIN / POKES_LOTS,逐字 */
const POKES = {
  cat: ['喵！别戳肚子。', '再戳我就去别家吃饭了。', '……好吧，可以摸一下头。'],
  postman: ['哎哟，信差点掉了。', '慢点慢点，邮包重着呢。', '你手劲儿不小啊。'],
  clock: ['当——！别乱拨我的指针。', '时间可不能这么戳。', '嘀嗒，嘀嗒，还有一会儿。'],
  grandpa: ['哈哈，别闹，画笔要歪了。', '好嘞，爷爷在呢。', '你小时候也这么调皮。'],
  meter: ['警告：请勿触碰带电部件。', '读数 +1。别闹。', '罢工期间，拒绝被戳。'],
};
const POKES_AGAIN = {
  cat: ['喵呜？还来！', '转一圈给你看，满意了吧。'],
  postman: ['哎——转晕了，信还在！', '再戳我就要盖邮戳了。'],
  clock: ['嘀嘀嘀，我被你拨快了！', '当当当！整点都被你戳出来了。'],
  grandpa: ['嘿，小家伙，劲儿还挺大。', '哎哟，老骨头经不起转啊。'],
  meter: ['读数飙升！请停止操作。', '检测到连续触碰 ×2。'],
};
const POKES_LOTS = {
  cat: ['哼，不理你了。', '……就再让你摸一下。'],
  postman: ['好啦好啦，我先送信去了。', '休息一下嘛，邮包都歪了。'],
  clock: ['停——时间被你戳乱了！', '我要闹钟罢工了。'],
  grandpa: ['好了好了，爷爷投降。', '慢点，咱们一起走走看看。'],
  meter: ['过载保护已启动。', '拒绝服务。十秒后再试。'],
};
const TAP_WINDOW_MS = 1800;   // 原型:1.8 秒内再戳算「连戳」
const HAPPY_MS = 1300;        // 原型 expr('happy', 1.3)

/**
 * 第 n 下连戳说哪句(原型 pet3d tap):1 → 头一组轮着说;2 → 「还来」那组;3 → 「不理你了」第一句;
 * 4 → 第二句;5 下以后不再说话(只跳)。服务端给了自己的台词就用服务端的。
 */
function pokeLine(info, n, seq) {
  if (!info) return '';
  const kind = info.kind;
  const pick = (own, table) => (own && own.length ? own : (table[kind] || table.cat));
  if (n <= 1) { const p = pick(info.first, POKES); return p[(seq || 0) % p.length]; }
  if (n === 2) { const p = pick(info.again, POKES_AGAIN); return p[(seq || 0) % p.length]; }
  const p = pick(info.lots, POKES_LOTS);
  if (n === 3) return p[0];
  if (n === 4) return p[1 % p.length];
  return '';
}

/** 连戳的力度:越戳震得越重(原型 vibrate 12 → 14 → [8,40,8] → [6,30,6,30,6]) */
function pokeHaptic(n) {
  if (n <= 1) return 'light';
  if (n === 2) return 'medium';
  return 'heavy';
}

module.exports = { POKES, POKES_AGAIN, POKES_LOTS, TAP_WINDOW_MS, HAPPY_MS, pokeLine, pokeHaptic };
