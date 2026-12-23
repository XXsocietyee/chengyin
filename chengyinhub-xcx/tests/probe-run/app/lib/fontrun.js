// 字体试验：每种来源各装一次，量普通文字、二维画布、离屏画布、WebGL 贴字。两张页面共用。
const TINY = require('./tiny.js');

const BASE = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/fonts-1/';
const HAND = '等她来拿';
const WIDE = '1111WWWW'; // 看普通文字换没换：两种字体的宽度不一样
const S = 48;
const fs = wx.getFileSystemManager();
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const within = (p, ms) => Promise.race([p, wait(ms).then(() => { throw new Error(`等了 ${ms / 1000} 秒`); })]);
const ask = (fn, o) => new Promise((ok, no) => { fn({ ...o, success: ok, fail: (e) => no(new Error(e.errMsg)) }); });

const got = {}; // 同一个文件只下一次
const down = (file) => { got[file] = got[file] || pull(file); return got[file]; };
const pull = (file) => ask(wx.downloadFile.bind(wx), { url: BASE + file }).then((r) => {
  if (r.statusCode !== 200) throw new Error(`下载回 ${r.statusCode}`);
  return r.tempFilePath;
});
const keep = async (file) => {
  const to = `${wx.env.USER_DATA_PATH}/${file}`;
  await ask(fs.copyFile.bind(fs), { srcPath: await down(file), destPath: to });
  return to;
};
const read64 = async (file) => {
  const r = await ask(fs.readFile.bind(fs), { filePath: await down(file), encoding: 'base64' });
  return `data:font/woff2;charset=utf-8;base64,${r.data}`;
};
const tinyFile = async (ext) => {
  const to = `${wx.env.USER_DATA_PATH}/tiny.${ext}`;
  await ask(fs.writeFile.bind(fs), { filePath: to, data: TINY[ext], encoding: 'base64' });
  return to;
};
const data = (ext) => `data:font/${ext};charset=utf-8;base64,${TINY[ext]}`;
const MS = 'ma-shan-zheng.woff2';
const WK = 'lxgw-wenkai.woff2';
const BOTH = ['webview', 'native'];

// 小字体只有四个字，普通文字用眼睛看
const ALL = [
  { id: 'A', name: '毛笔，正式地址', get: () => BASE + MS },
  { id: 'B', name: '文楷，正式地址', get: () => BASE + WK },
  { id: 'C', name: '毛笔，下载成临时文件', get: () => down(MS) },
  { id: 'D', name: '毛笔，下载后存起来', get: () => keep(MS) },
  { id: 'E', name: '毛笔，下载后读成代码', get: () => read64(MS) },
  { id: 'F', name: '小字体代码 ttf', get: () => data('ttf'), tiny: 1 },
  { id: 'G', name: '小字体代码 woff', get: () => data('woff'), tiny: 1 },
  { id: 'H', name: '小字体代码 woff2', get: () => data('woff2'), tiny: 1 },
  { id: 'I', name: '小字体代码 ttf，只给画布', get: () => data('ttf'), scopes: ['native'], tiny: 1 },
  { id: 'J', name: '小字体代码 ttf，三样都写', get: () => data('ttf'), scopes: ['webview', 'native', 'skyline'], tiny: 1 },
  { id: 'K', name: '小字体 ttf 文件', get: () => tinyFile('ttf'), tiny: 1 },
  { id: 'L', name: '小字体 ttf 文件，只给画布', get: () => tinyFile('ttf'), scopes: ['native'], tiny: 1 },
  { id: 'M', name: '毛笔，正式地址，只给画布', get: () => BASE + MS, scopes: ['native'] },
  { id: 'N', name: '毛笔读成代码，webview 加 skyline', get: () => read64(MS), scopes: ['webview', 'skyline'] },
  { id: 'O', name: '文楷读成代码，webview 加 skyline', get: () => read64(WK), scopes: ['webview', 'skyline'] },
];
const ONLY = ['M', 'N', 'O']; // 只量还没定的；要全量就清空
const CASES = ONLY.length ? ALL.filter((c) => ONLY.includes(c.id)) : ALL;

// 一块画布上写四个字，回像素指纹
function print(canvas, font) {
  canvas.width = 240; canvas.height = 72;
  const x = canvas.getContext('2d');
  x.clearRect(0, 0, 240, 72);
  x.fillStyle = '#000';
  x.font = font;
  x.fillText(HAND, 8, 54);
  const px = x.getImageData(0, 0, 240, 72).data;
  let n = 0;
  let h = 7;
  for (let i = 3; i < px.length; i += 4) if (px[i] > 128) { n += 1; h = (h * 31 + i) % 1000000007; }
  return { n, h, px };
}
// 三种写法里有一种和系统字不一样就算用上
function drawn(canvas, family) {
  const base = print(canvas, `${S}px sans-serif`);
  if (!base.n) return '画布没写出字';
  const ways = { 裸写: family, 引号: `"${family}"`, 带后备: `${family}, sans-serif` };
  const on = Object.keys(ways).filter((k) => { const r = print(canvas, `${S}px ${ways[k]}`); return r.n && r.h !== base.h; });
  return on.length ? `用上了（${on.join('、')}）` : '没用上';
}
// 离屏画布写字 → 贴到 WebGL → 读回来，和离屏画布上的一样多才算
function pasted(gl, canvas, family) {
  const want = print(canvas, `${S}px "${family}"`);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const px = new Uint8Array(240 * 72 * 4);
  gl.readPixels(0, 0, 240, 72, gl.RGBA, gl.UNSIGNED_BYTE, px);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fb);
  gl.deleteTexture(tex);
  let n = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] > 128) n += 1;
  return Math.abs(n - want.n) < 40 && n ? '贴得上' : `贴不上（${n} 对 ${want.n}）`;
}

const nodes = (page, ids) => new Promise((resolve) => {
  const q = page.createSelectorQuery();
  ids.forEach((id) => q.select(`#${id}`).fields({ node: true, size: true }));
  q.exec(resolve);
});

module.exports = {
  CASES,
  data: { rows: CASES.map((c) => ({ id: c.id, name: c.name, text: '', fam: '' })), hand: HAND, wide: WIDE, step: 'run', wideOff: 0 },

  async run(where) {
    const tag = where === 'Skyline' ? 'S' : 'W';
    const out = [];
    await wait(500);
    const [cv, glv, off] = await within(nodes(this, ['cv', 'gl', 'w0']), 4000).catch(() => []);
    const screen = cv && cv.node;
    const gl = glv && glv.node && glv.node.getContext('webgl');
    const base = off ? off.width : 0;
    for (let i = 0; i < CASES.length; i += 1) {
      const c = CASES[i];
      const family = `Probe${tag}${c.id}`;
      const line = [];
      const t = Date.now();
      try {
        const src = await within(Promise.resolve(c.get()), 45000);
        const got = Date.now() - t;
        await within(ask(wx.loadFontFace.bind(wx), { family, source: `url("${src}")`, global: true, scopes: c.scopes || BOTH }), 45000);
        line.push(`装上了，取 ${got} 毫秒、装 ${Date.now() - t - got} 毫秒`);
      } catch (e) { line.push(`没装上：${String(e.message).slice(0, 120)}`); }
      await new Promise((r) => { this.setData({ [`rows[${i}].fam`]: family }, r); });
      await wait(600);
      try {
        const [w] = await within(nodes(this, [`w${c.id}`]), 3000);
        line.push(c.tiny ? '普通文字看图' : `普通文字${Math.abs(w.width - base) > 2 ? '用上了' : '没用上'}（宽 ${Math.round(w.width)} 对 ${Math.round(base)}）`);
      } catch (e) { line.push('普通文字量不到'); }
      try { line.push(`画布${screen ? drawn(screen, family) : '拿不到'}`); } catch (e) { line.push(`画布出错 ${e.message}`); }
      try {
        const o = wx.createOffscreenCanvas({ type: '2d', width: 240, height: 72 });
        line.push(`离屏画布${drawn(o, family)}`);
        line.push(gl ? pasted(gl, o, family) : 'WebGL 拿不到');
      } catch (e) { line.push(`离屏画布出错 ${e.message}`); }
      const text = line.join('；');
      out.push(`${c.id} ${c.name}：${text}`);
      this.setData({ [`rows[${i}].text`]: text });
    }
    return `【${where}】\n${out.join('\n')}`;
  },
};
