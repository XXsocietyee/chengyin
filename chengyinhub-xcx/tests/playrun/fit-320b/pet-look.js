#!/usr/bin/env node
'use strict';
// node tests/playrun/fit-320b/pet-look.js <出图目录>：真外壳、真宠物，选字答错时站哪。只看，不判。
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { buildPage } = require('../../../scripts/dice-shot/page.js');
const { launch } = require('../../../scripts/dice-shot/browser.js');
const { KITS, kit } = require('./spell/demo.js');
const SHELL = path.resolve(__dirname, '../../../pages/playrun/components/q-shell');

(async () => {
  const out = process.argv[2], file = path.join(os.tmpdir(), `pet-${process.pid}.html`), b = await launch();
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(file, buildPage(SHELL).html);
  for (const [w, h] of [[320, 568], [390, 844]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.goto(`file://${file}`);
    for (const name of ['五字', '长句']) {
      const r = await p.evaluate(async (o) => {
        await SHOT.open({ scene: 'walk-spell', look: 'survival', pal: 'default', pet: 'peng', w: o.w, h: o.h });
        const P = SHOT.live;
        P.set(o.kit);
        for (let i = 0; i < 40 && !(P.s.data.area && P.s.selectComponent('.qs__kid') && P.s.selectComponent('.qs__kid').play); i += 1) await SHOT.to(SHOT.t + 100);
        await SHOT.to(SHOT.t + 900);
        P.s._pet({ m: 'bad', nth: 1 }, 0);
        await SHOT.to(SHOT.t + 1500);
        return [P.s.data.q.pool.length, P.s.selectComponent('.qs__pet').data.line];
      }, { w, h, kit: kit(...KITS[name]) });
      await p.screenshot({ path: path.join(out, `pet-${w}-${name}.png`) });
      console.log(w, name, JSON.stringify(r));
    }
    await p.close();
  }
  await b.close();
  fs.unlinkSync(file);
})().catch((e) => { console.error(e); process.exit(1); });
