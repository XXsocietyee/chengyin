// 取图和字体。失败给 null，不抛错，组件自己画静止的样子、用系统字体。
// createAssets({ canvas, base, limit, list, wait }) → { image(path), clip(pet, act), drop(path), has(path), give(path), free() }
//   同一张只下一次；同时最多留 limit 张大图，最久没用的先放掉。放掉就把 src 清空：图解开以后在手机的原生内存里，等回收要等很久
//   base  不给就用现有配置里的图片地址
//   list  素材清单 skins/assets-manifest.js（宠物 → 动作 → {files, cell, frames, fps, foot}），没给就是空表
//   wait  多久没下来算失败（毫秒）
const { baseImgUrl } = require('../../../utils/config.js');
const { freeImage } = require('./canvas.js');
const pen = require('../components/q-kit/pen.js');
const woff2 = require('./woff2.js');

function createAssets({ canvas, base = baseImgUrl, limit = 2, list = {}, wait = 15000 }) {
  const held = new Map(); // path → 取图的 Promise，越靠后越新。job.img 是那张图
  let dead = false;

  const quit = (path) => {
    const job = held.get(path);
    held.delete(path);
    if (job && job.quit) job.quit();
  };

  const evict = () => {
    for (const path of [...held.keys()]) {
      if (held.size <= limit) return;
      quit(path);
    }
  };

  const load = (path) => {
    let quitNow = null;
    const job = new Promise((resolve) => {
      let timer = null;
      let img = null;
      const settle = (got) => {
        clearTimeout(timer);
        if (!got) quitNow();
        resolve(got);
      };
      quitNow = () => {
        if (!img) return;
        freeImage(img);
        img = null;
        clearTimeout(timer);
        resolve(null); // 还在等的也别等了
      };
      try {
        img = canvas.createImage();
        timer = setTimeout(() => settle(null), wait);
        img.onload = () => settle(img);
        img.onerror = () => settle(null);
        img.src = base + path;
      } catch (e) {
        settle(null);
      }
    });
    job.quit = quitNow;
    return job;
  };

  const assets = {
    image(path) {
      if (dead) return Promise.resolve(null);
      const old = held.get(path);
      if (old) {
        held.delete(path);
        held.set(path, old);
        return old;
      }
      const got = load(path);
      const job = got.then((img) => {
        if (!img && held.get(path) === job) held.delete(path); // 失败不记住，下次还能再取
        return dead && !job.given ? null : img;
      });
      job.quit = got.quit;
      held.set(path, job);
      evict();
      return job;
    },
    // 清单里这个宠物的这个动作；没有给 null
    clip(pet, act) {
      return (list[pet] && list[pet][act]) || null;
    },
    drop: quit,
    has: (path) => held.has(path),
    // 交出去：图归拿的人放，这里不再管
    give(path) {
      const job = held.get(path) || null;
      held.delete(path);
      if (job) job.given = true;
      return job;
    },
    free() {
      dead = true;
      [...held.keys()].forEach(quit);
    },
  };
  return assets;
}

const fonts = new Map(); // 装过的字体 → 装字体的 Promise

const once = (key, make) => {
  if (!fonts.has(key)) {
    fonts.set(key, make().then((name) => {
      if (!name) fonts.delete(key); // 没装上，下次还能再装
      return name;
    }));
  }
  return fonts.get(key);
};
const registered = new Set();
const hasFace = family => registered.has(family + '|' + rendererNow());
const face = (api, family, source, scopes) => new Promise((resolve) => {
  try {
    api.loadFontFace({
      global: true, family, source: `url("${source}")`, scopes, success: () => {
        if (scopes.includes('webview')) registered.add(family + '|' + (scopes.includes('skyline') ? 'skyline' : 'webview'));
        resolve(family);
      }, fail: () => resolve(null),
    });
  } catch (e) {
    resolve(null);
  }
});
const call = (fn, o) => new Promise((resolve) => {
  try { fn({ ...o, success: (r) => resolve(r || {}), fail: () => resolve(null) }); } catch (e) { resolve(null); }
});
const FONT_DIR = 'dice-font'; // 存在手机里的那份，文件名带大小，换了字体自己就对不上
// 普通文字那份：手机里有就直接读；没有就下，状态不是 200、大小或文件头不对的不用也不存
async function readFont(api, url, path, bytes) {
  const disk = api.getFileSystemManager();
  const on = (name, o) => call((q) => disk[name](q), o);
  const root = api.env && api.env.USER_DATA_PATH;
  const dir = root && bytes ? `${root}/${FONT_DIR}` : '';
  const kept = dir && `${dir}/${bytes}-${path.split('/').pop()}`;
  const good = async (filePath) => {
    // 真机画布直接用原字节；只有普通文字的 Data URL 需要编码。
    const binary = canUnzip(api) && typeof api.arrayBufferToBase64 === 'function';
    const f = await on('readFile', binary ? { filePath } : { filePath, encoding: 'base64' });
    const d = f && f.data;
    if (d instanceof ArrayBuffer) {
      const h = new Uint8Array(d, 0, Math.min(4, d.byteLength));
      return d.byteLength && (!bytes || d.byteLength === bytes) &&
        (!/\.woff2$/.test(path) || String.fromCharCode(...h) === 'wOF2') ? d : null;
    }
    const size = d ? (d.length / 4) * 3 - (d.endsWith('==') ? 2 : d.endsWith('=') ? 1 : 0) : 0;
    return d && (!bytes || size === bytes) && (!/\.woff2$/.test(path) || d.startsWith('d09GM')) ? d : null; // d09GM：文件头 wOF2
  };
  const old = kept && await good(kept);
  if (old) return old;
  const r = await call((q) => api.downloadFile(q), { url });
  const data = r && r.statusCode === 200 && await good(r.tempFilePath);
  if (!data) return null;
  if (kept) {
    await on('mkdir', { dirPath: dir, recursive: true }); // 已经有了会报错，不要紧
    const wrote = await on('copyFile', { srcPath: r.tempFilePath, destPath: kept });
    if (!wrote) await on('unlink', { filePath: kept }); // 存了一半的不留；存不下就下次再下
  }
  return data;
}
const rendererNow = () => {
  const page = typeof getCurrentPages === 'function' && getCurrentPages().pop();
  return page && page.renderer === 'skyline' ? 'skyline' : 'webview';
};

// 画布那份：真机的画布认不到 loadFontFace 装的字体，直接读字体文件里的轮廓，交给 q-kit/pen.js 描。
// woff2 去掉目录就是一段 brotli，存成文件让微信解开（readCompressedFile）。回 true 就是能描了
const canUnzip = (api) => { try { return typeof api.downloadFile === 'function' && typeof api.getFileSystemManager().readCompressedFile === 'function'; } catch (e) { return false; } };
async function outline(api, family, data) {
  const disk = api.getFileSystemManager(), root = api.env && api.env.USER_DATA_PATH;
  if (!data || !root || !canUnzip(api)) return false;
  if (pen.has(family)) return true;
  const on = (name, o) => call((q) => disk[name](q), o);
  const filePath = `${root}/${FONT_DIR}-${family}.br`;
  try {
    const buf = typeof data === 'string' ? api.base64ToArrayBuffer(data) : data;
    const h = woff2.head(buf);
    if (!await on('writeFile', { filePath, data: buf.slice(h.from, h.from + h.size) })) return false;
    const r = await on('readCompressedFile', { filePath, compressionAlgorithm: 'br' });
    if (!r || !r.data || r.data.byteLength !== h.sum) return false;
    pen.add(family, r.data, { at: h.at, glyph: woff2.glyphs(r.data, h.at.glyf) });
    return true;
  } catch (e) {
    return false;
  } finally {
    await on('unlink', { filePath });
  }
}

// 新版读完原字节后让出一帧再编码；旧版文件接口已经编码。两者都把解轮廓留到下一帧。
const yieldFrame = () => new Promise(resolve => setTimeout(resolve, 16));

// 装字体，成了给字体名，失败给 null。普通文字用读成代码的装；画布读轮廓自己描，读不了（老微信、开发者工具）再试网址。
// 回的是画布那一次，那时普通文字也装完了。
// bytes 是文件该有多大，给了才存在手机里。
// skyline 只在 Skyline 页面写：普通页面写了，开发者工具里一直不回。
function loadFont({ family, path, bytes = 0, base = baseImgUrl, api = typeof wx === 'undefined' ? null : wx, renderer = rendererNow() }) {
  if (!path || !api || typeof api.loadFontFace !== 'function') return Promise.resolve(null);
  const url = base + path;
  const file = () => once(`${family}|file`, () => readFont(api, url, path, bytes).catch(() => null));
  const word = once(`${family}|${renderer}`, async () => {
    const data = await file();
    const scopes = renderer === 'skyline' ? ['webview', 'skyline'] : ['webview'];
    if (!data) return null;
    if (typeof data !== 'string') await yieldFrame();
    try {
      const encoded = typeof data === 'string' ? data : api.arrayBufferToBase64(data);
      return face(api, family, `data:font/${path.split('.').pop()};base64,${encoded}`, scopes);
    } catch (e) { return null; }
  });
  const done = once(`${family}|canvas`, async () => {
    const [data] = await Promise.all([file(), word]);
    if (data && canUnzip(api)) await yieldFrame();
    if (await outline(api, family, data).catch(() => false)) return family;
    // 重试轮廓时，已成功注册的全局字体不再重复装。
    return once(`${family}|native`, () => face(api, family, url, ['native']));
  });
  Promise.all([word, done]).then(() => {
    fonts.delete(`${family}|file`);   // 一两兆的字，装完就放掉
    if (!pen.has(family) && canUnzip(api)) fonts.delete(`${family}|canvas`);   // 这回没下到：网址那条路回了「成」也不算数，下次再来
  });
  return done;
}

module.exports = { createAssets, loadFont, canUnzip, hasFace };
