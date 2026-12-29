'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launch, openPage, SITE } = require('../../../scripts/dice-shot/browser');

function pageFor(t) {
  const root = path.resolve(__dirname, '../../..');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'attempts-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const name of ['pages', 'style', 'components', 'behaviors', 'utils']) {
    fs.symlinkSync(path.join(root, name), path.join(dir, name), 'dir');
  }
  const tool = path.join(dir, 'scripts/dice-shot');
  fs.cpSync(path.join(root, 'scripts/dice-shot'), tool, { recursive: true });
  const host = path.join(dir, 'host');
  fs.mkdirSync(host);
  const write = (name, body) => fs.writeFileSync(path.join(host, name), body);
  const usingComponents = {};
  for (const name of ['hidden', 'pricepair', 'estimate', 'qa', 'barter', 'mixer']) {
    usingComponents['cy-playkit-' + name] = '/pages/playkit/components/playkit-' + name + '/index';
  }
  write('index.json', JSON.stringify({ component: true, usingComponents }));
  write('index.wxss', '@import "/style/tokens.wxss";');
  write('index.js', 'Component({data:{modern:true},properties:{show:Boolean,look:String,kit:Object}})');
  write('index.wxml', `
    <cy-playkit-hidden wx:if="{{kit.type==='hidden'}}" show="{{show}}" art="crafted {{look}}"
      title="{{kit.title}}" max-tries="{{kit.maxTries}}" used="{{kit.attempts}}" limit-seconds="{{kit.seconds}}" />
    <cy-playkit-qa wx:elif="{{kit.type==='qa'}}" mode="type" art="crafted {{look}}" show="{{show}}" title="{{kit.title}}" max-tries="{{4}}" attempts="{{1}}" />
    <cy-playkit-barter wx:elif="{{kit.type==='barter'}}" art="crafted {{look}}" show="{{show}}" title="{{kit.title}}" max-tries="{{4}}" attempts="{{1}}" />
    <cy-playkit-estimate wx:elif="{{kit.type==='estimate'}}" art="crafted {{look}}" show="{{show}}" title="{{kit.title}}" max-tries="{{4}}" attempts="{{1}}" />
    <cy-playkit-mixer wx:elif="{{kit.type==='mixer'}}" art="crafted {{look}}" show="{{show}}" title="{{kit.title}}" max-tries="{{4}}" attempts="{{1}}" />
    <cy-playkit-pricepair wx:else show="{{show}}" title="{{kit.title}}"
      max-tries="{{kit.maxTries}}" attempts="{{kit.attempts}}" />`);
  write('demo.js', `
    const stage = (type,seconds=0) => ({component:true,props:{kit:{type,title:'找出标记',maxTries:4,attempts:1,seconds}}});
    module.exports = {scenes:{hidden:stage('hidden'),timed:stage('hidden',90),pricepair:stage('pricepair'),qa:stage('qa'),estimate:stage('estimate'),barter:stage('barter'),mixer:stage('mixer')}};`);
  return require(path.join(tool, 'page')).buildPage(host, true).html;
}

test('整屏剩余次数与题干左对齐，四点分开且保留失手记录', async t => {
  const html = pageFor(t);
  const browser = await launch();
  t.after(() => browser.close());
  const failures = [];
  for (const [w, h] of [[320, 568], [360, 780], [390, 844], [430, 932]]) {
    const view = await openPage(browser, { w, h, scale: 1, mounts: { '/host': html, '/fs': '/' } });
    try {
      await view.page.goto(SITE + '/host');
      for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
        for (const scene of ['hidden', 'timed', 'pricepair', 'qa', 'estimate', 'barter', 'mixer']) {
          const issues = await view.page.evaluate(async config => {
            await window.SHOT.open(config);
            await window.SHOT.to(2200);
            const rect = el => el.getBoundingClientRect();
            const label = document.querySelector('.st__tries-t');
            const dots = [...document.querySelectorAll('.st__tries-dot')].map(rect);
            const title = rect(document.querySelector('.gk__t, .bt__title, .tag-question'));
            const timer = document.querySelector('.st__limit');
            const errors = [];
            if (Math.abs(rect(label).left - title.left) > 1 || title.left < 12) errors.push('左边距');
            if (parseFloat(getComputedStyle(label).fontSize) < 14) errors.push('字号');
            const top = parseFloat(getComputedStyle(document.querySelector('.st')).getPropertyValue('--pk-top'));
            if (title.top < top - 1) errors.push('题干被顶栏遮住');
            if (rect(label).bottom > title.top || (timer && rect(timer).bottom > rect(label).top)) errors.push('上下重叠');
            if (dots.length !== 4 || document.querySelectorAll('.st__tries-dot--used').length !== 1) errors.push('失手数');
            if (dots.some((d, i) => d.left <= (i ? dots[i-1] : rect(label)).right || d.right > config.w)) errors.push('点间距');
            return errors;
          }, { w, h, look, scene, pal: 'default', pet: 'peng' });
          if (issues.length) failures.push([w, look, scene, ...issues]);
        }
      }
      assert.deepEqual(view.errors, []);
    } finally { await view.close(); }
  }
  assert.deepEqual(failures, []);
});
