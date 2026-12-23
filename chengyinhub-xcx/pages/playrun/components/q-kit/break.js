'use strict';
// 窄屏上的断行，五种题共用。行数最少，先断在标点后面、括号和斜杠前面，不从词中间拆，末行不剩一个字，行尾不留「把」「在」。
// 小程序没有分词：认得的词只有下面这些，别的字与字之间当成「也许能断」，记进 rough，外面可以缩一号再试。
const HEAD = '，。、；：？！）」』》〉】”’…—·,.;:?!)]%';   // 不放行首
const TAIL = '（「『《〈【“‘([';                              // 不放行尾
const WORDS = '自己 什么 怎么 这么 那么 我们 你们 他们 她们 它们 咱们 大家 一个 起来 一起 一直 一样 一下 没有 不要 不是 不会 不能 不用 不想 不说 不知道 可以 可是 但是 只是 还是 就是 如果 因为 所以 已经 以前 以后 以为 时候 现在 今天 明天 昨天 晚上 早上 夜里 天亮 出来 出去 回来 回去 过来 过去 进来 进去 下来 下去 上来 上去 这里 那里 哪里 这个 那个 这些 那些 哪些 这样 那样 这句话 那句话 知道 觉得 喜欢 旁边 地方 东西 朋友 故事 声音 名字 主人 手里 架子 箱子 盒子 抽屉 柜台 窗台 纸条 录音 录音机 录音带 地址 最后 后来 改成 留着 留在 留下 早餐 车站 街角 脚步 影子 时间 日期 告诉 看见 听见 看清 看得清 写在 放在 挂在 压在 回头 东边 西边 对岸 河岸 门口 门外 窗外 一句 一遍 一眼 一台 一盏 一盘 一张 一把 一行 一页 一枚 半张 船票 车票 邮票 硬币 纽扣 明信片 登记簿 失物 手帕 手套 课本 钥匙 雨伞 座钟 收音机 台灯 铜铃 手电 钢笔 照片 信封 老师 老站长 站长 姑娘 小姑娘 孩子 客人 学生 渡口 末班船 阁楼 楼上 楼下 学校 医院 商店 咖啡 公园 广场 城市 房间 打开 关上 找到 找不到 捡到 送回 拿走 带走 写着 写过 写完 说过 磨平 出现 离开 等待 准备 开始 结束 发现 认出 记得 忘记 忘了 害怕 相信 证明 决定 选择 因此 于是 然后 还有 或者 其实 突然 终于 仍然 每次 每天 总是 从来 多年 十一年 分钟 小时 看店 路过 躲雨 有人 别人 真正 可能 应该 必须 需要 重要 东南 西北 左边 右边 上面 下面 里面 外面 前面 后面 对面 中间 蓝色 红色 灰色 黑色 白色'.split(' ');
const DICT = WORDS.reduce((o, w) => { (o[w[0]] = o[w[0]] || []).push(w); return o; }, {});
const SOFT = '的了着过吗呢吧啊们得地';      // 跟着前一个字走
const LEAD = '把在被从给向和与跟对将往比让叫';   // 跟着后一个字走
const has = (s, c) => !!c && s.indexOf(c) >= 0;
const punct = (c) => has(HEAD, c) || has(TAIL, c) || c === '/' || c === ' ';
const word = (c) => /[A-Za-z0-9'%.\-]/.test(c || '');

/** 每个字前面断开要付多少：0 最好，1 说不准是不是词，3 拆了词，20 不行 */
function prices(cs) {
  const n = cs.length;
  const cost = new Array(n + 1).fill(1);
  const edge = new Array(n + 1).fill(false);
  const head = new Array(n + 1).fill(false);
  for (let i = 0; i < n;) {
    const w = (DICT[cs[i]] || []).filter((x) => cs.slice(i, i + x.length).join('') === x).sort((a, b) => b.length - a.length)[0];
    if (!w) { i += 1; continue; }
    edge[i] = edge[i + w.length] = head[i] = true;
    for (let k = 1; k < w.length; k += 1) cost[i + k] = 3;
    i += w.length;
  }
  const open = [];
  const deep = new Array(n + 1).fill(0);      // 在几个字的括号里
  cs.forEach((c, i) => {
    if (has(TAIL, c)) open.push(i);
    else if (has('）」』》〉】”’)]', c) && open.length) { const a = open.pop(); for (let k = a + 1; k <= i; k += 1) deep[k] = Math.max(deep[k], i - a + 1); }
  });
  for (let i = 1; i < n; i += 1) {
    const a = cs[i - 1];
    const b = cs[i];
    if (has(HEAD, b) || has(TAIL, a) || (word(a) && word(b)) || (a === '/' && b === ' ')) cost[i] = 20;
    else if (b === ' ') cost[i] = cs[i + 1] === '/' ? 0 : 0.2;
    else if (a === ' ') cost[i] = b === '/' ? 0 : cs[i - 2] === '/' ? 2.5 : 0.2;
    else if (has(TAIL, b) || b === '/' || /[，。；：！？、…—·,;:!?]/.test(a)) cost[i] = has(LEAD, a) ? 1.6 : 0;
    else if (cost[i] < 3) {
      if (has(HEAD, a)) cost[i] = 0.3;
      else if (has(SOFT, b) || (has('上里中', b) && edge[i] && !head[i])) cost[i] = 2.5;   // 船上、登记簿里
      else if (has(LEAD, a)) cost[i] = edge[i] ? 0.95 : 2.2;
      else if (has(SOFT, a) || has(LEAD, b)) cost[i] = 0.35;
      else if (edge[i]) cost[i] = 0.5;
      if (deep[i]) cost[i] += 0.6;
    }
  }
  return { cost, deep };
}

/**
 * cs 一个一个的字，ws 每个字多宽，W 一行多宽 → { cuts:[[从, 到]…], bad 拆了词或末行只剩一个字, rough 断在说不准的地方几处 }
 * o.hang 收尾的标点可以探出去多少；o.line 多用一行有多贵（默认很贵，行数一定最少）；o.even 各行长短差多少有多要紧
 */
function cuts(cs, ws, W, o) {
  const { hang = 0, line = 40, even = 1 } = o || {};
  const n = cs.length;
  const { cost, deep } = prices(cs);
  const sum = [0];
  ws.forEach((w, i) => sum.push(sum[i] + w));
  const best = [0];
  const from = [0];
  for (let i = 1; i <= n; i += 1) {
    best[i] = Infinity;
    from[i] = i - 1;
    let end = i;
    while (end > 1 && cs[end - 1] === ' ') end -= 1;
    for (let j = i - 1; j >= 0; j -= 1) {
      const a = cs[j] === ' ' && j ? j + 1 : j;
      const w = sum[end] - sum[Math.min(a, end)];
      if (w > W + 0.5 + (has(HEAD, cs[end - 1]) && !has('…—·', cs[end - 1]) ? hang : 0) && i - j > 1) break;
      const r = Math.max(0, (W - w) / W);
      let c = best[j] + line + even * r * r * (i === n ? 0.35 : 0.9);
      if (i < n) c += cost[i] * (cost[i] < 20 && deep[i] && sum[Math.min(n, i + deep[i])] - sum[i] > W * 2 ? 0.8 : 1);
      else if (j && cs.slice(j).filter((x) => !punct(x)).length < 2) c += 6;
      if (c < best[i]) { best[i] = c; from[i] = j; }
    }
  }
  const L = [];
  for (let i = n; i > 0; i = from[i]) L.unshift([from[i], i]);
  let bad = 0;
  let rough = 0;
  L.forEach(([a, b], i) => { if (i) { if (cost[a] > 2) bad += 1; else if (cost[a] >= 1) rough += 1; } if (i && i === L.length - 1 && cs.slice(a, b).filter((x) => !punct(x)).length < 2) bad += 1; });
  return { cuts: L, bad, rough, cost: best[n] || 0 };
}

/** 整句断成几行字。measure(字) → 宽 */
function lines(text, W, measure, o) {
  const out = { L: [], bad: 0, rough: 0 };
  String(text || '').split('\n').forEach((par) => {
    if (!par) return;
    const cs = Array.from(par);
    const r = cuts(cs, cs.map(measure), W, o);
    r.cuts.forEach(([a, b]) => out.L.push(cs.slice(a, b).join('').trim()));
    out.bad += r.bad;
    out.rough += r.rough;
  });
  if (!out.L.length) out.L.push('');
  return out;
}

/** 已经断好的几行断得好不好：{bad 拆了词、末行只剩一个字, rough 说不准的}。「的」在行首不算坏，网页就这么排 */
function rate(L) {
  const { cost } = prices(Array.from(L.join('')));
  const out = { bad: 0, rough: 0 };
  let at = 0;
  L.forEach((s, i) => {
    if (i) { if (cost[at] >= 3) out.bad += 1; else if (cost[at] >= 1 && cost[at] < 2) out.rough += 1; }
    if (i && i === L.length - 1 && Array.from(s).filter((x) => !punct(x)).length < 2) out.bad += 1;
    at += Array.from(s).length;
  });
  return out;
}

const SMALL = 390;      // 比网页窄的屏才用这里的排法，390 照网页
module.exports = { cuts, lines, rate, punct, HEAD, TAIL, SMALL };
