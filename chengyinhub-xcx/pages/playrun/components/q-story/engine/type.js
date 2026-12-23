'use strict';
// 剧情选择的排字。每个字占一格，印刷体和手写体用同一格，所以能原地变。照搬原型 kinds/story/kind.js。
const HEAD = '，。、；：！？）」』》】”’…—·,.;:!?)]%';   // 不放行首
const TAIL = '（「『《【“‘([';                              // 不放行尾
// 小程序里没有分词，只护住最常见的两字词，别拆到两行
const PAIR = new RegExp('^(自己|什么|怎么|这么|那么|我们|你们|他们|她们|它们|咱们|大家|一个|起来|一起|一直|一样|一下|没有|不要|不是|不会|不能|不用|可以|可是|但是|只是|还是|就是|如果|因为|所以|已经|以前|以后|以为|时候|现在|今天|明天|昨天|晚上|早上|天亮|出来|出去|回来|回去|过来|过去|进来|进去|下来|下去|上来|上去|这里|那里|哪里|这个|那个|知道|觉得|喜欢|旁边|地方|东西|朋友|故事|声音|名字|窗台|纸条|录音|地址|最后|后来|改成|留着|早餐|车站|街角|脚步|影子|时间|告诉|看见|听见|回头|东边|对岸|河岸|门口|怎么|起来|一句|一遍|一眼|一台|一盏|一盘|一张)$');
const isWord = (c) => /[\w'-]/.test(c);
const punct = (c) => HEAD.indexOf(c) >= 0 || TAIL.indexOf(c) >= 0;

const cells = (t, fs, wide) => Array.from(t).map((c) => ({ c, w: c.charCodeAt(0) > 0x2e7f ? fs : wide(c) + (c === ' ' ? 0 : 0.4) }));

// 这里能不能断：0 能，1 会拆开标点或英文单词
const tight = (a, b) => HEAD.indexOf(b) >= 0 || TAIL.indexOf(a) >= 0 || (isWord(a) && isWord(b));

/** 正文：一行排满再换行 */
function flow(cs, W) {
  const out = [];
  let a = 0;
  while (a < cs.length) {
    let b = a;
    let w = 0;
    while (b < cs.length && (b === a || w + cs[b].w <= W)) { w += cs[b].w; b += 1; }
    if (b < cs.length) {
      let z = b;
      while (z > a + 1 && tight(cs[z - 1].c, cs[z].c)) z -= 1;
      if (z > a + 1) b = z;
    }
    out.push([a, b]);
    a = b;
  }
  // 最后一行别只剩一个字
  const n = out.length;
  if (n > 1 && cs.slice(out[n - 1][0]).filter((c) => !punct(c.c)).length < 2) {
    let z = out[n - 1][0] - 1;
    while (z > out[n - 2][0] + 1 && (tight(cs[z - 1].c, cs[z].c) || PAIR.test(cs[z - 1].c + cs[z].c))) z -= 1;
    if (z > out[n - 2][0] + 1) { out[n - 2][1] = z; out[n - 1][0] = z; }
  }
  return out;
}

/** 选项：行数最少，尽量断在标点后面，长短差不多，最后一行不剩一个字 */
function even(cs, W) {
  const n = cs.length;
  const sum = [0];
  const best = [0];
  const from = [0];
  cs.forEach((c, i) => sum.push(sum[i] + c.w));
  for (let i = 1; i <= n; i += 1) {
    best[i] = Infinity;
    for (let j = i - 1; j >= 0; j -= 1) {
      const w = sum[i] - sum[j];
      if (w > W + 0.5 && i - j > 1) break;
      const r = Math.max(0, (W - w) / W);
      let cost = best[j] + 1.1 + r * r * (i === n ? 0.35 : 0.9);
      if (i < n) {
        const a = cs[i - 1].c;
        const b = cs[i].c;
        if (tight(a, b)) cost += 6;
        else if (PAIR.test(a + b) || /[了着过吗呢吧们]/.test(b)) cost += 0.55;
        if (/[，。：；！？—、]/.test(a)) cost -= 0.95;
      } else if (j && cs.slice(j).filter((c) => !punct(c.c)).length < 2) cost += 2;
      if (cost < best[i]) { best[i] = cost; from[i] = j; }
    }
  }
  const L = [];
  for (let i = n; i > 0; i = from[i]) L.unshift([from[i], i]);
  return L;
}

module.exports = { cells, flow, even, punct, HEAD, TAIL };
