// 故事页烘好的图，路径跨页留着：同一套外观、同一种天气，再进来直接用，不重烘。
// 每次新烘就是一个新文件名，手机的图片缓存按文件名记，进出一次就多留几张整屏图。
const urls = (v) => (JSON.stringify(v).match(/"(?:wxfile|https?):\/\/[^"]+"/g) || []).map((s) => JSON.parse(s));

/** most  最多留几套，旧的先走 */
function createBank(most) {
  const kept = new Map();
  return {
    get: (key) => kept.get(key),
    set(key, v) { kept.delete(key); kept.set(key, v); if (kept.size > most) kept.delete(kept.keys().next().value); },
    drop(key) { kept.delete(key); },
    /** 文件都在 → yes；少一张 → 这一套不要了，no */
    here(v, no, yes) {
      const fs = wx.getFileSystemManager && wx.getFileSystemManager(), end = (ok) => { if (!ok) kept.forEach((q, k) => { if (q === v) kept.delete(k); }); const f = ok ? yes : no; if (f) f(); };
      if (!fs || !fs.access) { end(true); return; }
      Promise.all(urls(v).map((path) => new Promise((ok, bad) => fs.access({ path, success: ok, fail: bad })))).then(() => end(true), () => end(false));
    },
  };
}

module.exports = { createBank };
