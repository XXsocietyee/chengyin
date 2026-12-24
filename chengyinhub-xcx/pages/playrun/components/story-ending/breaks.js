/* 单独一屏的那句话断在哪，照网页 echo.js 的 INK.wrap 逐条算：行数最少，尽量断在标点后面，长短差不多，不把一个词拆开，最后不剩一个字。
   网页靠 Intl.Segmenter 认词。微信里没有它的机器，用下面这张常用词表顶上，多数句子断得一样，不是全部。 */
const NOHEAD = '，。、；：！？）」』》】…—·,.;:!?)%”’', NOTAIL = '（「『《【(“‘', SOFT = '的了着吗呢吧啊么';
const WORDS = '录音机 登记簿 明信片 自己 什么 怎么 这么 那么 我们 你们 他们 她们 它们 大家 一个 一起 一直 一样 一下 没有 不要 不是 不会 不能 可以 可是 但是 只是 还是 就是 如果 因为 所以 已经 以前 以后 以为 时候 现在 今天 明天 昨天 晚上 早上 起来 出来 出去 回来 回去 过来 过去 进来 进去 下来 下去 上来 上去 这里 那里 哪里 这儿 那儿 哪天 这个 那个 知道 觉得 喜欢 旁边 地方 东西 朋友 故事 声音 名字 窗台 纸条 慢慢 门口 告诉 写上 天亮 天亮了 老板 书店 旧书店 早餐 早餐铺 房间 那间 屋子 回家 等着 忘了 亮着 还在 里面 外面 改成 走得 一句 一台 台阶 窗台上 水草 瓶子'.split(' ');
const NUM = '零一二三四五六七八九十百千两点半';   // 挨着的数（七点五十、十七）是一个词

/* 哪些位置是一个词的开头 */
function starts(text) {
  const cs = Array.from(text), at = {};
  let cut = false;
  try {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      let n = 0;
      for (const q of new Intl.Segmenter('zh', { granularity: 'word' }).segment(text)) { at[n] = 1; n += Array.from(q.segment).length; }
      cut = true;
    }
  } catch (e) { /* 没有就用词表 */ }
  for (let i = 0; i < cs.length;) {
    const w = WORDS.filter((x) => cs.slice(i, i + x.length).join('') === x).sort((p, q) => q.length - p.length)[0], n = w ? w.length : 1;
    if (!cut) at[i] = 1; else if (w) { at[i] = 1; for (let k = 1; k < n; k++) delete at[i + k]; }   // 认词的机器拆开的常用词（旧书店、天亮了）也并回去
    i += n;
  }
  for (let i = 1; i < cs.length; i++) if (NUM.indexOf(cs[i]) >= 0 && NUM.indexOf(cs[i - 1]) >= 0) delete at[i];
  return at;
}

/* w = 每个字的宽；seg 不传就现认；line = 多一行算多贵 */
function breaks(text, w, W, seg, line = 1.1) {
  const cs = Array.from(text), n = cs.length, sum = [0], best = [0], from = [0], word = seg || starts(text);
  w.forEach((v, i) => sum.push(sum[i] + v));
  for (let i = 1; i <= n; i++) {
    best[i] = 1e9; from[i] = i - 1;
    for (let j = i - 1; j >= 0; j--) {
      const d = sum[i] - sum[j];
      if (d > W + 0.5) break;
      const r = (W - d) / W, a = cs[i - 1], b = cs[i];
      let c = best[j] + line + r * r * 0.9;
      if (i < n) {
        if (!word[i]) c += 2.2;
        if (SOFT.indexOf(b) >= 0) c += 0.55;
        if (NOHEAD.indexOf(b) >= 0 || NOTAIL.indexOf(a) >= 0 || (/\w/.test(b) && /\w/.test(a))) c += 6;
        if (i > 1 && i - j > 1 && /[，。：；！？]/.test(cs[i - 2])) c += 0.6;
        if (/[，。：；！？—、]/.test(a)) c -= 0.7;
      } else if (j && cs.slice(j, i).filter((q) => NOHEAD.indexOf(q) < 0 && NOTAIL.indexOf(q) < 0).length < 3) c += 4;   // 末行不剩一两个字
      if (c < best[i]) { best[i] = c; from[i] = j; }
    }
  }
  const o = [];
  for (let i = n; i > 0; i = from[i]) o.unshift(cs.slice(from[i], i).join(''));
  return o;
}

/* 最大能用多大的字：宽 width、高 height 里放得下。→ { fs, lines } */
function fit(measure, text, o) {
  const seg = starts(text), at = (fs) => breaks(text, Array.from(text).map((c) => (c.charCodeAt(0) > 0x2e7f ? fs : measure(c, fs) + (c === ' ' ? 0 : 0.4))), o.width, seg);
  for (let fs = o.max; fs > o.min; fs--) { const lines = at(fs); if (lines.length * fs * 1.42 <= o.height) return { fs, lines }; }
  return { fs: o.min, lines: at(o.min) };
}

module.exports = { breaks, fit, starts, WORDS };
