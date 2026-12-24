// 慢放连拍：node strip.js <前缀> [主题] [点数] [甩法 横,竖 | tap] [晚几毫秒] [宽] [高] [哪一步]。从出手到停每 60 毫秒一格，拼成一张；自己推时间，和机器快慢无关
const L = require('../check/lib'), fs = require('fs'), {execFileSync} = require('child_process');
const [,, out, look = 'stardust', n = 14, V = 'tap', late = 0, w = 390, h = 844, step = 'start'] = process.argv;
(async () => {
  const pg = await L.open({js: __dirname + '/../site/run.js', w: +w, h: +h, look, n: +n, dpr: 1, step, seed: +(process.env.SEED || 7)}); await pg.run(1500);
  await pg.evaluate(([v, l, n]) => { DICE.late = l; DICE.force = n; DICE.cur.cast(v); }, [V === 'tap' ? null : V.split(',').map(Number), +late, +n]);
  const dir = out + '-f'; fs.mkdirSync(dir, {recursive: true}); let end = 0; const T = [];
  for (let i = 0; i < 150; i++) { const f = `${dir}/${String(i).padStart(3, '0')}.png`; await pg.screenshot({path: f}); const s = await pg.evaluate(() => { const c = DICE.cur, b = c.die.body, a = b.at2(); return {st: c.st, lift: +b.lift.toFixed(2), x: a.x | 0, y: a.y | 0, r: a.r | 0, m: c.die.log && c.die.log.flicks}; }); T.push(s); if (s.st !== 'roll' && ++end > 3) break; await pg.evaluate(() => { __adv(15, 4); return new Promise(r => __rt(r, 1)); }); }
  fs.writeFileSync(out + '.json', JSON.stringify(T)); console.log(out, T.length, '格', T.map((s, i) => `${i * 60}:${s.lift}/${s.x},${s.y},${s.r}`).join(' ')); if (pg.errs.length) console.log('报错', pg.errs); await L.done();
  execFileSync('python3', ['-c', `import glob,sys
from PIL import Image,ImageDraw
F=sorted(glob.glob(sys.argv[1]+'/*.png'));c=12;W=195
I=[Image.open(f).convert('RGB') for f in F];H=int(I[0].height*W/I[0].width);S=Image.new('RGB',(c*W,-(-len(I)//c)*H))
for i,m in enumerate(I):
  m=m.resize((W,H),Image.LANCZOS);ImageDraw.Draw(m).text((6,H-14),str(i*60),fill=(255,80,80));S.paste(m,(i%c*W,i//c*H))
S.save(sys.argv[2]+'.jpg',quality=86)`, dir, out]);
})();
