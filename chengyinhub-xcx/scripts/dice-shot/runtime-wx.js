// 假的 wx。只有下面写了的；别的一调就报错写清名字，并且让这次截图算失败。
window.makeWx = function makeWx(R, query) {
  'use strict';
  const { vt, W, H, safe } = R;
  const store = new Map();
  const live = new Set();
  const later = (fn, ...a) => { if (fn) Promise.resolve().then(() => fn(...a)); };
  const ok = (o, res) => { const r = { errMsg: 'ok', ...res }; if (o && (o.success || o.complete || o.fail)) { later(o.success, r); later(o.complete, r); return undefined; } return Promise.resolve(r); };
  const no = (o, msg) => { const r = { errMsg: msg }; if (o && (o.fail || o.complete || o.success)) { later(o.fail, r); later(o.complete, r); return undefined; } return Promise.reject(r); };
  const win = () => ({ windowWidth: W, windowHeight: H, screenWidth: W, screenHeight: H, pixelRatio: 2, statusBarHeight: safe.top, screenTop: 0, safeArea: { left: 0, right: W, top: safe.top, bottom: H - safe.bottom, width: W, height: H - safe.bottom - safe.top } });
  const dev = { brand: 'devtools', model: 'dice-shot', system: 'iOS 18.0', platform: 'ios', benchmarkLevel: 40 };
  const base = { SDKVersion: '3.18.2', version: '8.0.60', language: 'zh_CN', theme: 'dark' };
  const noted = (name) => (o) => { R.log.calls.push({ t: Math.round(vt.now()), name, o: o && JSON.parse(JSON.stringify(o)) }); return ok(o); };

  const MAX = 1365;
  function dressCanvas(c, dir) {
    c.requestAnimationFrame = (fn) => vt.raf(fn);
    c.cancelAnimationFrame = (id) => vt.caf(id);
    c.createImage = () => R.image(dir);
    c.createImageData = (w, h) => new ImageData(w, h);
    c.createPath2D = (p) => new Path2D(p);
    live.add(c);
    return c;
  }
  R.canvas = (type, def) => {
    if (type !== '2d' && type !== 'webgl' && type !== 'webgl2') throw R.nope(`<canvas type="${type}"> 截图工具没实现`);
    const c = dressCanvas(document.createElement('canvas'), def.pack.dir);
    const get = c.getContext.bind(c);
    c.getContext = (t, o) => { if (t !== type) throw R.nope(`${def.name} 的 <canvas type="${type}"> 去要了 ${t}`); return (c.ctx = get(t, o)); };
    c.who = def.name;
    return c;
  };
  R.dropCanvas = (c) => { live.delete(c); if (c.ctx && c.ctx.getExtension) { const x = c.ctx.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } };
  R.checkCanvas = () => {
    live.forEach((c) => { if (c.who && c.isConnected && !(c.clientWidth && c.clientHeight)) R.warn(`${c.who} 的画布没有大小（${c.clientWidth}×${c.clientHeight}），什么都看不见`); });
    live.forEach((c) => { if (c.who && (c.width > MAX || c.height > MAX)) R.nope(`${c.who} 的画布 ${c.width}×${c.height}，微信单边最多 ${MAX}`); });
    const on = [...live].filter((c) => c.who && c.isConnected && c.width > 1).length;
    if (on > 2) R.warn(`同屏 ${on} 块画布，约定最多两块`);
  };

  // 传感器这类：on 登记、off 取消、start / stop 只应一声；数据由场景的 { emit: [名字, 数据] } 给
  const BUS = ['DeviceMotionChange', 'AccelerometerChange', 'GyroscopeChange', 'CompassChange', 'WindowResize', 'MemoryWarning', 'KeyboardHeightChange', 'NetworkStatusChange', 'AppShow', 'AppHide', 'UserCaptureScreen'];
  R.emit = (name, data) => {
    const k = name.replace(/^on/, '');
    if (!BUS.includes(k)) throw new Error(`截图工具没有 ${name} 这种消息`);
    const list = [...(R.bus.get(k) || [])];
    if (!list.length) throw new Error(`没有人在听 wx.on${k}`);
    list.forEach((fn) => fn(data));
  };

  /* 看得见多少：每一格算一次 */
  R.look = () => R.eyes.forEach((e) => e());
  function observer(comp, opt = {}) {
    const inst = comp && comp.__inst;
    const steps = opt.thresholds || [0];
    let frame = () => ({ left: 0, top: 0, right: W, bottom: H });
    let eye = null;
    const io = {
      relativeTo(sel, m = {}) { frame = () => { const e = R.find(inst || R.root, sel)[0]; return e ? grow(R.rect(e), m) : null; }; return io; },
      relativeToViewport(m = {}) { frame = () => grow({ left: 0, top: 0, right: W, bottom: H }, m); return io; },
      observe(sel, cb) {
        const last = new Map();
        eye = () => {
          const all = R.find(inst || R.root, sel);
          (opt.observeAll ? all : all.slice(0, 1)).forEach((e) => {
            const f = frame();
            if (!f) return;
            const b = R.rect(e);
            const x = { left: Math.max(b.left, f.left), top: Math.max(b.top, f.top), right: Math.min(b.right, f.right), bottom: Math.min(b.bottom, f.bottom) };
            const cut = x.right < x.left || x.bottom < x.top;
            const w = cut ? 0 : x.right - x.left;
            const h = cut ? 0 : x.bottom - x.top;
            const area = b.width * b.height;
            const r = area ? (w * h) / area : cut ? 0 : 1;
            const was = last.has(e) ? last.get(e) : (opt.initialRatio || 0);
            const lv = (v) => steps.filter((s) => (s === 0 ? v > 0 : v >= s)).length;
            if (last.has(e) && lv(r) === lv(was)) { last.set(e, r); return; }
            const first = !last.has(e);
            last.set(e, r);
            if (first && lv(r) === lv(was) && !cut && r === 0) return;
            cb.call(comp, { id: e.id || '', dataset: e.ds || {}, intersectionRatio: r, intersectionRect: { left: x.left, top: x.top, right: x.left + w, bottom: x.top + h, width: w, height: h }, boundingClientRect: b, relativeRect: f, time: vt.now() });
          });
        };
        R.eyes.add(eye);
      },
      disconnect() { R.eyes.delete(eye); },
    };
    return io;
  }
  const grow = (r, m) => ({ left: r.left - (m.left || 0), top: r.top - (m.top || 0), right: r.right + (m.right || 0), bottom: r.bottom + (m.bottom || 0) });

  const fake = R.fake = {
    env: { USER_DATA_PATH: 'wxfile://usr' },
    getWindowInfo: win,
    getSystemInfoSync: () => ({ ...win(), ...dev, ...base }),
    getSystemInfo: (o) => ok(o, { ...win(), ...dev, ...base }),
    getDeviceInfo: () => ({ ...dev }),
    getAppBaseInfo: () => ({ ...base }),
    getSystemSetting: () => ({ deviceOrientation: 'portrait' }),
    getMenuButtonBoundingClientRect: () => ({ width: 87, height: 32, left: W - 94, right: W - 7, top: safe.top + 4, bottom: safe.top + 36 }),
    canIUse: (s) => s.split('.')[0] in fake,
    nextTick: (fn) => later(fn),
    createSelectorQuery: () => query(null),
    createIntersectionObserver: observer,
    createOffscreenCanvas(a, b, c) {
      const o = a && typeof a === 'object' ? a : { width: a, height: b, type: c };
      const cv = dressCanvas(document.createElement('canvas'), PACK.demoDir);
      cv.width = o.width || 300; cv.height = o.height || 150;
      if (cv.width > MAX || cv.height > MAX) R.nope(`离屏画布 ${cv.width}×${cv.height}，微信单边最多 ${MAX}`);
      return cv;
    },
    getImageInfo(o) { const im = R.image(PACK.demoDir); return new Promise((res, rej) => { im.onload = () => { const p = ok(o, { width: im.naturalWidth, height: im.naturalHeight, path: o.src, type: 'png', orientation: 'up' }); if (p) p.then(res); }; im.onerror = () => { const p = no(o, `getImageInfo:fail ${o.src}`); if (p) p.catch(rej); }; im.src = o.src; }); },
    canvasToTempFilePath(o) {
      const c = o.canvas;
      if (!c) throw R.nope('wx.canvasToTempFilePath 要给 canvas（旧的 canvasId 没实现）');
      const { x = 0, y = 0, width = c.width, height = c.height } = o;
      const t = document.createElement('canvas');
      t.width = o.destWidth || width; t.height = o.destHeight || height;
      t.getContext('2d').drawImage(c, x, y, width, height, 0, 0, t.width, t.height);
      let url;
      try { url = t.toDataURL(o.fileType === 'jpg' ? 'image/jpeg' : 'image/png', o.quality); } catch (e) { return no(o, `canvasToTempFilePath:fail ${e.message}`); }
      return ok(o, { tempFilePath: url });
    },
    getFileSystemManager: () => null,   // 没有手机里的文件：取图的直接用网址
    getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''),
    setStorageSync: (k, v) => { store.set(k, JSON.stringify(v)); },
    removeStorageSync: (k) => { store.delete(k); },
  };
  ['vibrateShort', 'vibrateLong', 'showToast', 'hideToast', 'showModal', 'navigateTo', 'navigateBack', 'redirectTo', 'reLaunch', 'switchTab', 'previewImage', 'reportEvent', 'setKeepScreenOn'].forEach((k) => { fake[k] = noted(k); });
  ['DeviceMotionListening', 'Accelerometer', 'Gyroscope', 'Compass'].forEach((k) => { fake[`start${k}`] = noted(`start${k}`); fake[`stop${k}`] = noted(`stop${k}`); });
  BUS.forEach((k) => {
    fake[`on${k}`] = (fn) => { if (!R.bus.has(k)) R.bus.set(k, new Set()); R.bus.get(k).add(fn); };
    fake[`off${k}`] = (fn) => { if (fn) (R.bus.get(k) || new Set()).delete(fn); else R.bus.delete(k); };
  });
  return new Proxy(fake, {
    get(t, k) {
      if (k in t || typeof k === 'symbol') return t[k];
      if (k === 'worklet') { R.warn('有代码看了 wx.worklet；截图按 WebView 走（this.renderer 是 webview）'); return undefined; }
      return () => { throw R.nope(k === 'request' ? '组件不许自己发请求（wx.request），要问服务器就发 act' : `wx.${String(k)} 截图工具没实现；要用就在 demo.js 的场景里写 wx: { ${String(k)}() {…} }，或者加到 runtime-wx.js`); };
    },
    set(t, k) { throw R.nope(`不许改 wx.${String(k)}`); },
  });
};
