'use strict';
// A-09(2026-12-01 验收):收集册「邮票」段已拥有的邮票是白卡 —— picUrl 原值(相对键 / http 签名链)直接进 <image>。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createRequire } = require('module');

const DIR = path.resolve(__dirname, '../../subpackageP3/pages/stamp-album/index');
const FILE = path.join(DIR, 'index.js');

function mount() {
  let def;
  const requests = [];
  const app = {
    globalData: {}, getUserID: () => 7, sendRequest: (r) => requests.push(r),
    getImgUrl: (p) => (/^https?:/.test(p) ? p.replace(/^http:/, 'https:') : 'https://cdn.example/' + p),
  };
  vm.runInNewContext(fs.readFileSync(FILE, 'utf8'), {
    getApp: () => app, Page: (p) => { def = p; }, require: createRequire(FILE),
    wx: { getWindowInfo: () => ({ windowWidth: 390 }), navigateTo() {} },
  });
  const page = Object.assign({}, def, {
    data: JSON.parse(JSON.stringify(def.data)),
    setData(p, cb) {
      for (const [k, v] of Object.entries(p)) {
        const m = /^items\[(\d+)\]\.(\w+)$/.exec(k);
        if (m) this.data.items[Number(m[1])][m[2]] = v; else this.data[k] = v;
      }
      if (cb) cb();
    },
  });
  page.onLoad();
  return { page, requests };
}

test('邮票图走 app.getImgUrl,不是原值', () => {
  const h = mount();
  h.requests[0].success({ code: 200, data: { total: 2, list: [{ id: 1, picUrl: 'stamp/a.jpg' }, { id: 2, picUrl: 'http://oss/b.jpg' }] } });
  assert.deepEqual(h.page.data.items.map((i) => i.picUrl), ['https://cdn.example/stamp/a.jpg', 'https://oss/b.jpg']);
});

test('图加载失败落占位,不留白卡', () => {
  const h = mount();
  h.requests[0].success({ code: 200, data: { total: 1, list: [{ id: 1, picUrl: 'stamp/a.jpg' }] } });
  h.page.onStampImgError({ currentTarget: { dataset: { idx: 0 } } });
  assert.equal(h.page.data.items[0].broken, true);
  const wxml = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8');
  assert.match(wxml, /<image wx:if="\{\{item\.picUrl && !item\.broken\}\}"[^>]*binderror="onStampImgError"/);
  assert.match(wxml, /<view wx:else class="al-img al-img--missing"><cy-icon name="image"/);
});
