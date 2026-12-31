// 掷骰的画布放哪种页面：'here' 故事页自己，'page' 整屏的普通页面。
// 手机上一律 'here'。真机测出 Skyline 拿不到画布、业主也点了头，才把 TRY 打开，让每台手机自己试。
const TRY = false;
const KEY = 'dice-canvas-ok';

// page 是故事页。TRY 打开后故事页里要有 <canvas id="diceTry" type="webgl">，1×1
function pick(page, { device = wx.getDeviceInfo(), sdk = wx.getAppBaseInfo().SDKVersion, tryOut = TRY, ms = 1500 } = {}) {
  if (!isSkyline(page)) return Promise.resolve('here');
  if (device.platform === 'devtools') return Promise.resolve('page'); // 模拟器的 Skyline 不给画布
  if (!tryOut || wx.getStorageSync(KEY) === sdk) return Promise.resolve('here');
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve('page'), ms);
    page.createSelectorQuery().select('#diceTry').node().exec((res) => {
      clearTimeout(timer);
      const ok = !!(res && res[0] && res[0].node);
      if (ok) wx.setStorageSync(KEY, sdk); // 只记成的，没成下次再试
      resolve(ok ? 'here' : 'page');
    });
  });
}

function isSkyline(page) { return page.renderer === 'skyline'; }

module.exports = { pick, isSkyline };
