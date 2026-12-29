'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launch, openPage, SITE } = require('../../../scripts/dice-shot/browser');

const root = path.resolve(__dirname, '../../..');

// 在临时目录提供 demo，实际题面和输入栏仍从小程序源码编译。
function build(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-dock-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const name of ['pages', 'style', 'components', 'behaviors', 'utils']) {
    fs.symlinkSync(path.join(root, name), path.join(dir, name), 'dir');
  }
  const tool = path.join(dir, 'scripts/dice-shot');
  fs.cpSync(path.join(root, 'scripts/dice-shot'), tool, { recursive: true });
  const host = path.join(dir, 'host');
  fs.mkdirSync(host);
  const write = (file, body) => fs.writeFileSync(path.join(host, file), body);
  write('index.json', JSON.stringify({
    component: true, usingComponents: { 'cy-playkit-qa': '/pages/playkit/components/playkit-qa/index' },
  }));
  write('index.js', 'Component({properties:{show:Boolean, look:String, title:String}})');
  write('index.wxss', '@import "/style/tokens.wxss";');
  write('index.wxml', `<cy-playkit-qa show="{{show}}" art="crafted {{look}}" title="{{title}}"
    mode="type" hint-on="{{true}}" />`);
  write('demo.js', `module.exports = { scenes: {
    short: { component: true, props: { title: '写下标记的颜色' } },
    long: { component: true, props: { title: '看一眼小卡片上的标记，写下第二个标记的颜色' } }
  } };`);
  return require(path.join(tool, 'page')).buildPage(host, true).html;
}

test('打字题的提示不被固定输入栏挡住，题签与题干保持分离', async t => {
  const html = build(t);
  const browser = await launch();
  t.after(() => browser.close());
  const failures = [];
  for (const [w, h] of [[320, 568], [360, 780], [390, 844], [430, 932]]) {
    const view = await openPage(browser, { w, h, scale: 1, mounts: { '/host': html, '/fs': '/' } });
    try {
      await view.page.goto(SITE + '/host');
      for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
        for (const scene of ['short', 'long']) {
          const errors = await view.page.evaluate(async config => {
            await window.SHOT.open(config);
            await window.SHOT.to(2200);
            const box = selector => document.querySelector(selector).getBoundingClientRect();
            const title = box('.tag-question'), tag = box('.luggage'), hint = box('.qa__hint');
            const dock = box('.qa__entry'), button = box('.qa__entry .g-btn');
            const issues = [];
            if (!(tag.height > 0 && title.bottom <= tag.top + 1 && tag.bottom <= hint.top + 1)) issues.push('题签重叠');
            if (!(hint.height > 0 && hint.bottom <= dock.top + 1)) issues.push('提示被挡', hint.bottom, dock.top);
            if (button.bottom > config.h - (config.h >= 800 ? 34 : 0) + 1) issues.push('确认出屏');
            return issues;
          }, { w, h, look, scene, pal: 'default', pet: 'peng' });
          if (errors.length) failures.push([w, look, scene, ...errors]);
        }
      }
      assert.deepEqual(view.errors, []);
    } finally {
      await view.close();
    }
  }
  assert.deepEqual(failures, []);
});
