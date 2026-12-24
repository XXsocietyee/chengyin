'use strict';
// 宠物的图：下好存手机里、断了重取、没到先画包里那张
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const PET = path.join(ROOT, 'pages/playrun/components/run-pet');
const { createStore } = require(path.join(PET, 'store.js')), { still } = require(path.join(PET, 'still.js'));
const { createSheets } = require(path.join(PET, 'sheets.js'));
const { createActor } = require(path.join(PET, 'actor.js'));
const { STILL, EYES, CLIP } = require(path.join(PET, 'clips.js'));
const { petArt } = require(path.join(ROOT, 'pages/playrun/skins/assets-manifest.js'));
const { PETS } = require(path.join(ROOT, 'pages/playrun/core/pet.js'));

const URL_A = petArt('peng', 'idle', 'stage').url;

function webp(size) {
  const v = new DataView(new ArrayBuffer(12));
  v.setUint32(0, 0x52494646);
  v.setUint32(4, size - 8, true);
  v.setUint32(8, 0x57454250);
  return v.buffer;
}

// 假手机。net(第几次) → { at: 几毫秒下完, tick: 每几毫秒来一点, never, code, short: 只下了一半 }
function phone(net, files = new Map()) {
  let now = 0;
  let jobs = [];
  const log = [];
  const clock = {
    setTimeout: (fn, ms) => { const j = { t: now + ms, fn }; jobs.push(j); return j; },
    clearTimeout: (j) => { jobs = jobs.filter((x) => x !== j); },
  };
  const disk = {
    readFile: ({ filePath, success, fail }) => (files.has(filePath) ? success({ data: files.get(filePath).head }) : fail()),
    getFileInfo: ({ filePath, success, fail }) => (files.has(filePath) ? success({ size: files.get(filePath).size }) : fail()),
    mkdir: ({ success }) => success(),
    copyFile: ({ srcPath, destPath, success }) => { files.set(destPath, files.get(srcPath)); success(); },
    unlink: ({ filePath, success }) => { files.delete(filePath); success(); },
  };
  const api = {
    env: { USER_DATA_PATH: 'usr' },
    getFileSystemManager: () => disk,
    downloadFile({ url, success, fail }) {
      const n = log.push({ url, t: now });
      const how = net(n, url);
      let dead = false;
      let heard = () => {};
      const end = (fn, v) => { if (!dead) { dead = true; fn(v); } };
      for (let t = how.tick; how.tick && t < (how.at || 60000); t += how.tick) clock.setTimeout(() => !dead && heard({ progress: 1 }), t);
      if (!how.never) {
        clock.setTimeout(() => {
          files.set(`tmp${n}`, { head: webp(5000), size: how.short ? 2000 : 5000 });
          end(success, { statusCode: how.code || 200, tempFilePath: `tmp${n}` });
        }, how.at);
      }
      return { abort: () => end(fail, {}), onProgressUpdate: (f) => { heard = f; } };
    },
  };
  const flush = async () => { for (let i = 0; i < 30; i += 1) await null; };
  const run = async (ms) => {
    const end = now + ms;
    await flush();
    for (;;) {
      const j = jobs.filter((x) => x.t <= end).sort((a, b) => a.t - b.t)[0];
      if (!j) break;
      jobs = jobs.filter((x) => x !== j);
      now = Math.max(now, j.t);
      j.fn();
      await flush();
    }
    now = end;
  };
  return { api, clock, files, log, run, now: () => now, store: createStore(api, clock) };
}

test('下过一次就存着：几处一起要只下一份，下次打开也不再下', async () => {
  const p = phone(() => ({ at: 2600 }));
  const all = [p.store.get(URL_A), p.store.get(URL_A), p.store.get(URL_A)];
  await p.run(3000);
  const got = await Promise.all(all);
  assert.equal(new Set(got).size, 1);
  assert.match(got[0], /^usr\/dice-pet\/.*peng-idle-stage\.webp$/);
  assert.equal(p.log.length, 1);
  const again = phone(() => assert.fail('又下了一次'), p.files);
  assert.equal(await again.store.get(URL_A), got[0]);
});

test('4 秒一点都没下来就重取，最多三次', async () => {
  const p = phone(() => ({ never: true }));
  let got;
  p.store.get(URL_A).then((v) => { got = v; });
  await p.run(3900);
  assert.equal(p.log.length, 1);
  await p.run(1000);
  assert.equal(p.log.length, 2);
  await p.run(60000);
  assert.equal(p.log.length, 3);
  assert.equal(got, null);
});

test('第二次成了就用第二次的；只下了一半的不算', async () => {
  for (const first of [{ never: true }, { at: 500, short: true }, { at: 500, code: 502 }]) {
    const p = phone((n) => (n === 1 ? first : { at: 1000 }));
    let got;
    p.store.get(URL_A).then((v) => { got = v; });
    await p.run(8000);
    assert.ok(got);
    assert.equal(p.log.length, 2);
  }
});

test('慢但一直在下的不断开：九秒也等得到', async () => {
  const p = phone(() => ({ at: 9000, tick: 700 }));
  let got;
  p.store.get(URL_A).then((v) => { got = v; });
  await p.run(9500);
  assert.ok(got);
  assert.equal(p.log.length, 1);
});

test('提前下：开局那几张一次两张，叫几遍都只下一轮', async () => {
  const p = phone(() => ({ at: 1000 }));
  p.store.warm('peng', 'open');
  p.store.warm('peng', 'open');
  await p.run(500);
  assert.equal(p.log.length, 2);
  await p.run(9000);
  p.store.warm('peng', 'open');
  await p.run(5000);
  assert.equal(p.log.length, 10);
  assert.equal(p.store.size, 10);
  assert.ok(p.log.some((x) => x.url === URL_A));
});

// 一块屏：真的取图、真的动作机。每 50 毫秒走一步，记下看见的是哪一张
async function screen(p, acts, ms) {
  const loader = () => {
    const im = { width: 0, height: 0 };
    let src = '';
    Object.defineProperty(im, 'src', { get: () => src, set(v) { src = v; if (v) p.clock.setTimeout(() => { if (src === v && im.onload) im.onload(); }, 10); } });
    return im;
  };
  const sheets = createSheets({ clock: p.now, loader, resolve: (pet, name, tier) => petArt(pet, name, tier).url, pet: 'peng', tier: 'stage', store: p.store, still: still('peng') });
  const actor = createActor({ clock: p.now, sheets });
  const seen = [];
  for (let t = 0; t < ms; t += 50) {
    acts.filter(([at]) => at === t).forEach(([, ...a]) => actor.act(...a));
    const s = actor.step();
    seen.push({ t, name: s.name, frame: s.frame, prev: s.prev && s.prev.name });
    await p.run(50);
  }
  return { seen, sheets };
}

test('图没到先画包里那张，不空着；到了从同一帧接着放', async () => {
  const p = phone(() => ({ at: 2600 }));
  const { seen } = await screen(p, [], 4000);
  assert.ok(seen.slice(1).every((x) => x.name), '有空着的时候');
  assert.equal(seen[2].name, STILL);
  const first = seen.find((x) => x.name === 'idle');
  assert.ok(first.t <= 2800);
  assert.equal(first.frame, EYES);
});

test('说话那张先到：和包里那张叠化过去', async () => {
  const p = phone(() => ({ at: 1500 }));
  const { seen } = await screen(p, [[0, 'talk', 1900]], 3000);
  assert.equal(seen.find((x) => x.name === 'talk').prev, STILL);
});

test('三次都没下来：一直站着，不空着，也不一直重取', async () => {
  const p = phone(() => ({ never: true }));
  const { seen } = await screen(p, [], 40000);
  assert.ok(seen.slice(1).every((x) => x.name === STILL));
  assert.equal(p.log.length, 3);
});

test('下过以后再进来：马上就是真的，不再下', async () => {
  const p = phone(() => ({ at: 2600 }));
  await screen(p, [], 3000);
  const n = p.log.length;
  const { seen } = await screen(p, [], 1000);
  assert.ok(seen.find((x) => x.name === 'idle').t <= 100);
  assert.equal(p.log.length, n);
});

test('阿蓬这张在包里，不到 16 KB；另外四只的在线上，包里不带', () => {
  assert.equal(CLIP.idle.still, EYES);
  for (const id of Object.keys(PETS)) {
    if (id !== 'peng') { assert.match(still(id), /^https:/); assert.ok(!fs.existsSync(path.join(ROOT, `pages/playrun/components/run-pet/still/${id}.webp`)), id); continue; }
    const file = path.join(ROOT, still(id));
    assert.ok(fs.statSync(file).size < 16 * 1024, file);
  }
});
