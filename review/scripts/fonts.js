'use strict';
// 复验手写字体的地址：QROOT=仓库 node fonts.js。真的 fonts.js、assets.js，假的只有微信下载接口。打印的只是素材文件的相对路径和前缀对不对。
const path = require('path'), R = path.resolve(process.env.QROOT || path.join(__dirname, '../..'), 'chengyinhub-xcx/pages/playrun'); const got = []; let r = 'webview', down = 0;
global.getCurrentPages = () => [{ renderer: r }]; global.wx = { loadFontFace: (o) => { got.push(o); o.success(); }, downloadFile: (o) => { down += 1; got.push({ family: '下载', source: o.url, scopes: [] }); o.success({ tempFilePath: 't' }); }, getFileSystemManager: () => ({ readFile: (o) => o.success({ data: 'QUJD' }) }) };
const M = require(path.join(R, 'skins/assets-manifest.js')), { loadFonts } = require(path.join(R, 'core/fonts.js'));
(async () => {
  console.log('FONT_BASE 有：' + !!M.FONT_BASE, 'PROP_BASE 有：' + !!M.PROP_BASE, '回来：' + JSON.stringify(await loadFonts('paper'))); await new Promise((f) => setImmediate(f));
  got.filter((o) => /^https|^url\("https/.test(o.source)).forEach((o) => { const u = o.source.replace(/^url\("|"\)$/g, ''); console.log(o.family, '前缀是 FONT_BASE：' + (!!M.FONT_BASE && u.indexOf(M.FONT_BASE) === 0), '后面：' + u.split('/').slice(-2).join('/')); });
  const d0 = down; r = 'skyline'; await loadFonts('paper'); await new Promise((f) => setImmediate(f)); console.log('普通页装过再进 Skyline 页，又下载几次：' + (down - d0)); let b = ''; try { b = require(path.join(R, 'components/run-pet-mode/art.js')); console.log('地上的东西不给 art 也有地址：' + JSON.stringify(Object.keys(b))); } catch (e) { console.log('这条分支没有 run-pet-mode/art.js'); }
})();
