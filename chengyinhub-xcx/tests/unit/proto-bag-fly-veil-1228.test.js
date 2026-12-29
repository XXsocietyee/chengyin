'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const WXML = path.join(__dirname, '../../pages/playkit/components/proto-bag/index.wxml');
const WXSS = path.join(__dirname, '../../pages/playkit/components/proto-bag/index.wxss');

test('proto-bag 飞入层（非圣诞）在落定/盖印/飞向背包期间有淡幕垫底，防止「收」和站名压在正文上重影', () => {
  const wxml = fs.readFileSync(WXML, 'utf8');
  const wxss = fs.readFileSync(WXSS, 'utf8');

  assert.match(
    wxml,
    /class="pb-fly[^"]*is-dim/,
    'pb-fly 在非圣诞飞入时应挂 is-dim 控制淡幕'
  );
  assert.match(
    wxml,
    /!fly\.carol.*pb-fly__veil|pb-fly__veil.*!fly\.carol/,
    '淡幕 pb-fly__veil 必须排除圣诞颂歌（!fly.carol）'
  );
  assert.match(
    wxss,
    /\.pb-fly__veil\s*\{[^}]*opacity:\s*0;[^}]*transition:\s*opacity\s+0\.36s\s+linear/,
    '淡幕应复用现有的 0.36s linear 透明度过渡，不新加动画'
  );
  assert.match(
    wxss,
    /\.pb-fly\.is-dim\s+\.pb-fly__veil\s*\{[^}]*opacity:\s*0?\.\d+/,
    'is-dim 时淡幕应显出以压住底层正文'
  );
});
