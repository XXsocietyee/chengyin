/* 宠物的图先下到手机里，掷骰、宠物模式、题目、故事角落共用这一份，下过的不再下。
   store.get(地址)     → Promise<手机里的地址>；三次都没下来给 null。同一张不管谁要、要几次，只下一份，要的人走了也接着下完
   store.path(地址)    现在就在手机里的给地址，没有给空
   store.warm(宠物, 'open' | 'story')  先下着：开局那几张，或故事里接下来用得到的。一次两张，不和正要用的抢
   4 秒一点都没下来算没回来，断掉重取，最多三次。还在一点点下的不断：一张五百 KB，信号差的时候 4 秒本来就下不完，断了等于白下。 */
const { petArt, petStill } = require('../../skins/assets-manifest.js');
const { idOf } = require('./pets.js');
const DIR = 'dice-pet', QUIET = 4000, TRIES = 3, PAUSE = 500, LANES = 2;
const LIST = {   // 先后就是先用到的先下。开局那几张是掷骰一趟真用到的，和掷骰组对过
  open: ['idle', 'walk', 'talk', 'poke', 'sniff', 'walkr', 'walkf', 'cheer', 'sad'].map(a => [a, 'stage']).concat([['idle', 'small']]),
  story: [['idle', 'small'], ['walk', 'small'], ['talk', 'small']].concat(Object.keys(require('./clips.js').CLIP).map(a => [a, 'stage']))
};

function createStore(api, clock) {
  const { setTimeout: later, clearTimeout: stop } = clock || { setTimeout, clearTimeout }, wait = ms => new Promise(r => later(r, ms));
  const kept = new Map(), going = new Map(), told = new Set(), queue = []; let busy = 0;
  const disk = () => (api && api.getFileSystemManager && api.getFileSystemManager()) || null, root = () => (api.env && api.env.USER_DATA_PATH) || '';
  const on = (fs, name, q) => new Promise(r => { try { fs[name]({ ...q, success: v => r(v || {}), fail: () => r(null) }); } catch (e) { r(null); } });
  /* 换图用新前缀，所以文件名带前缀就不会拿到旧的 */
  const pathOf = url => `${root()}/${DIR}/${url.split('/').slice(-3).join('-').replace('@', '-')}`;
  /* 下全了没有：开头 12 个字节里写着整份多大，和文件对得上才算 */
  async function whole(fs, filePath) {
    const [head, st] = await Promise.all([on(fs, 'readFile', { filePath, position: 0, length: 12 }), on(fs, 'getFileInfo', { filePath })]);
    if (!head || !head.data || !st || head.data.byteLength < 12) return false; const v = new DataView(head.data);
    return v.getUint32(0) === 0x52494646 && v.getUint32(8) === 0x57454250 && v.getUint32(4, true) + 8 === st.size;
  }
  /* 下一次。安静了 QUIET 就断掉 */
  const once = url => new Promise(done => {
    let t = null, task = null; const end = r => { stop(t); done(r); }, watch = () => { stop(t); t = later(() => { end(null); if (task && task.abort) task.abort(); }, QUIET); };
    watch(); try { task = api.downloadFile({ url, success: end, fail: () => end(null) }); if (task && task.onProgressUpdate) task.onProgressUpdate(watch); } catch (e) { end(null); }
  });
  async function fetch(fs, url) {
    const path = pathOf(url); if (root() && await whole(fs, path)) return path;
    for (let i = 0; i < TRIES; i++) {
      if (i) await wait(PAUSE); const r = await once(url); if (r && r.statusCode >= 400 && r.statusCode < 500) return null;   // 没有这张图，再要也没有
      if (!r || r.statusCode !== 200 || !await whole(fs, r.tempFilePath)) continue;
      if (!root()) return r.tempFilePath; await on(fs, 'mkdir', { dirPath: `${root()}/${DIR}`, recursive: true });   // 已经有了会报错，不要紧
      return await on(fs, 'copyFile', { srcPath: r.tempFilePath, destPath: path }) ? path : r.tempFilePath;   // 存不下就这一次用临时的
    }
    return null;
  }
  function get(url) {
    if (kept.has(url)) return Promise.resolve(kept.get(url)); if (going.has(url)) return going.get(url); const fs = disk(); if (!fs) return Promise.resolve(url);
    const job = fetch(fs, url).catch(() => null).then(p => { going.delete(url); if (p) kept.set(url, p); return p; }); going.set(url, job); return job;
  }
  function next() { while (busy < LANES && queue.length) { busy++; get(queue.shift()).then(() => { busy--; next(); }); } }
  return {
    get, path: url => kept.get(url) || '', forget(url) { const p = kept.get(url), fs = disk(); kept.delete(url); if (p && fs) on(fs, 'unlink', { filePath: p }); },
    warm(pet, when) {
      if (require('../../../../utils/t9').is('F')) return;
      const id = idOf(pet), k = id + when; if (told.has(k) || !disk()) return; told.add(k);
      const urls = LIST[when].map(([a, tier]) => petArt(id, a, tier).url);
      if (id !== 'peng') urls.splice(2, 0, petStill(id));
      const add = list => {
        for (const u of list) if (!kept.has(u) && !going.has(u) && !queue.includes(u)) queue.push(u);
        next();
      };
      add(urls.slice(0, 2));
      later(() => add(urls.slice(2)), 1200);
    },
    get size() { return kept.size; }
  };
}
module.exports = { createStore, store: createStore(typeof wx === 'undefined' ? null : wx) };
