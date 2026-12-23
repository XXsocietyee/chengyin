/* 字号和行距先缩，再把前面的句子还给故事流 */
const rows = (t, fs, W) => Math.max(1, Math.ceil(t.length * fs / (W - fs)));
function plan(lines, W, H, extra) {
  const room = H - extra, use = lines.slice(), head = [];
  for (;;) {
    for (let fs = 20; fs >= 15; fs--) for (let gap = 18; gap >= 6; gap -= 4) if (use.reduce((n, t) => n + rows(t, fs, W) * fs * 1.7 + gap, 0) <= room) return { fs, gap, lines: use, head };
    if (use.length < 2) return { fs: 15, gap: 6, lines: use, head }; head.push(use.shift());
  }
}
module.exports = { plan };
