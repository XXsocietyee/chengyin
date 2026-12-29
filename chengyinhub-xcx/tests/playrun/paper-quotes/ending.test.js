'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { launch, openPage, SITE } = require('../../../scripts/dice-shot/browser');
const { buildPage } = require('../../../scripts/dice-shot/page');

test('纸本结局没有下载字体时，末句的引号和中文标点仍有墨迹', async t => {
  const { html } = buildPage(path.resolve(__dirname, '../../../pages/playrun/components/story-ending'), true);
  const browser = await launch();
  t.after(() => browser.close());
  for (const [w, h] of [[320, 568], [390, 844]]) {
    const view = await openPage(browser, { w, h, scale: 1, mounts: { '/ending': html, '/fs': '/' } });
    try {
      await view.page.goto(SITE + '/ending');
      const result = await view.page.evaluate(async size => {
        await SHOT.open({ ...size, scene: '圆满', look: 'paper', pal: 'default', pet: 'peng' });
        await SHOT.to(19000);
        const body = document.querySelector('.se--paper .se__body');
        const font = getComputedStyle(body.querySelector('.se__c')).fontFamily;
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.font = '32px ' + font;
        const missing = [...'「」『』，。、；：！？《》（）【】'].filter(ch => {
          const m = ctx.measureText(ch);
          return m.actualBoundingBoxAscent + m.actualBoundingBoxDescent === 0;
        });
        return { text: body.textContent, font, missing };
      }, { w, h });
      assert.match(result.text, /「听得见。」/);
      assert.deepEqual(result.missing, [], w + 'px ' + result.font);
      assert.match(result.font, /CyWenKai.*Noto Serif CJK SC.*serif/);
      assert.deepEqual(view.errors, []);
    } finally { await view.close(); }
  }
});
