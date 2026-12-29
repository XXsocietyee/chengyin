'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launch, openPage, SITE } = require('../../../scripts/dice-shot/browser');

const root = path.resolve(__dirname, '../../..');

// 在临时目录提供 demo，实际画框和顶栏仍从小程序源码编译。
function build(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hidden-frame-'));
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
    component: true, usingComponents: { 'cy-playkit-hidden': '/pages/playkit/components/playkit-hidden/index' },
  }));
  write('index.js', 'Component({properties:{show:Boolean, look:String, seconds:Number}})');
  write('index.wxss', '@import "/style/tokens.wxss";');
  write('index.wxml', `<cy-playkit-hidden show="{{show}}" art="crafted {{look}}" title="找出图里的三样东西"
    max-tries="{{4}}" limit-seconds="{{seconds}}" image-url="/scene.svg" hint-on="{{true}}" />`);
  write('demo.js', `module.exports = { scenes: {
    tries: { component: true },
    timed: { component: true, props: { seconds: 90 } }
  } };`);
  fs.writeFileSync(path.join(dir, 'scene.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"/>');
  return require(path.join(tool, 'page')).buildPage(host, true).html;
}

test('找东西的题干避开剩余次数和计时条，整张图、确认和提示在安全区内', async t => {
  const html = build(t);
  const browser = await launch();
  t.after(() => browser.close());
  const failures = [];
  for (const [w, h] of [[320, 568], [360, 780], [390, 844], [430, 932]]) {
    const view = await openPage(browser, { w, h, scale: 1, mounts: { '/host': html, '/fs': '/' } });
    try {
      await view.page.goto(SITE + '/host');
      for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
        for (const scene of ['tries', 'timed']) {
          const errors = await view.page.evaluate(async config => {
            await window.SHOT.open(config);
            await window.SHOT.to(2200);
            const box = selector => document.querySelector(selector).getBoundingClientRect();
            const top = parseFloat(getComputedStyle(document.querySelector('.st')).getPropertyValue('--pk-top'));
            const title = box('.gk__t'), photo = box('.hd__frame'), confirm = box('.acts .sbtn2'), hint = box('.gk-hint');
            const issues = [];
            if (!(title.top >= top - 1 && title.bottom <= photo.top + 1)) issues.push('题干被遮');
            if (!(photo.width > 0 && Math.abs(photo.width * 4 / 3 - photo.height) < 1)) issues.push('图片比例');
            if (!(photo.bottom <= confirm.top && confirm.bottom <= hint.top)) issues.push('操作重叠');
            if (hint.bottom > config.h - (config.h >= 800 ? 34 : 0) + 1) issues.push('提示出屏');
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
