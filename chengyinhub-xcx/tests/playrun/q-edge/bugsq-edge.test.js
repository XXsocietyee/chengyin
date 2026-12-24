'use strict';
// 真机第 51、89 条：没开掷骰的线，剧情题从 25 点起手往右划被安卓当成返回。起笔要在 75 点以外，四套都查。
const { test } = require('node:test');
const A = require('node:assert/strict');
const { kinds, LOOKS, WIDTHS } = require('./starts.js');
const K = kinds();

for (const look of LOOKS) test(`${look}：没开掷骰的剧情题，起笔离左边超过 75，从那儿一口气写完就交`, () => {
  for (const w of WIDTHS) {
    const s = K.story(look, w, false), r = s.m.z.m.o[0], y = r.y + r.lh / 2;
    A.ok(s.left > 75, `${w} ${s.left}`);
    A.equal(s.m.down([s.left, y]), true);
    for (let x = s.left; x < r.lines[0].x + r.L + 10; x += 4) { s.m.move([x, y]); s.c.go(1 / 60); }
    s.c.go(1); s.m.up(); s.c.go(1);
    A.deepEqual(s.got, [{ index: 0 }], `${w}`);
  }
});
