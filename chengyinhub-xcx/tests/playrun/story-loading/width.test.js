'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, openPage, SITE } = require('../../../scripts/dice-shot/browser');

test('故事加载时骨架首图与文字条有宽度，返回键留在上面', async t => {
  const root = path.resolve(__dirname, '../../..');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'loading-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const name of ['pages', 'style', 'components', 'behaviors', 'utils']) {
    fs.symlinkSync(path.join(root, name), path.join(dir, name), 'dir');
  }
  const tool = path.join(dir, 'scripts/dice-shot');
  fs.cpSync(path.join(root, 'scripts/dice-shot'), tool, { recursive: true });
  const host = path.join(dir, 'host');
  fs.mkdirSync(host);
  const wxml = fs.readFileSync(path.join(root, 'pages/play/index.wxml'), 'utf8');
  const write = (name, body) => fs.writeFileSync(path.join(host, name), body);
  write('index.wxml', wxml.match(/<view class="play-loading"[^]*?<cy-skeleton[^>]*>\s*<\/view>/)[0]);
  // 将页面作为组件挂载，page 上的尺寸变量要跟到组件根上。
  const tokens = fs.readFileSync(path.join(root, 'style/tokens.wxss'), 'utf8');
  write('index.wxss', '@import "/pages/play/index.wxss";\n' + tokens.replace(/^page/gm, ':host'));
  write('index.json', JSON.stringify({ component: true, usingComponents: { 'cy-skeleton': '/components/cy/skeleton/index' } }));
  write('index.js', 'Component({data:{loading:true,chrome:{backMid:44,contentTop:84},carol:false}})');
  write('demo.js', 'module.exports={scenes:{load:{component:true,props:{}}}}');
  const html = require(path.join(tool, 'page')).buildPage(host, true).html;
  const browser = await launch();
  t.after(() => browser.close());
  for (const [w, h] of [[320, 568], [390, 844]]) {
    const view = await openPage(browser, { w, h, scale: 1, mounts: { '/loading': html, '/fs': '/' } });
    try {
      await view.page.goto(SITE + '/loading');
      const rects = await view.page.evaluate(async size => {
        await SHOT.open({ ...size, scene: 'load', look: 'paper', pal: 'default', pet: 'peng' });
        await SHOT.to(1200);
        const box = sel => document.querySelector(sel).getBoundingClientRect().toJSON();
        return { hero: box('.sk-hero'), line: box('.sk-line'), back: box('.play-back') };
      }, { w, h });
      assert.ok(rects.hero.width > w * 0.7 && rects.hero.right <= w, JSON.stringify(rects));
      assert.ok(rects.line.width > w * 0.4 && rects.line.top >= rects.hero.bottom);
      assert.ok(rects.back.bottom <= rects.hero.top);
      assert.deepEqual(view.errors, []);
    } finally { await view.close(); }
  }
});
