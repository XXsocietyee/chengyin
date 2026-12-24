// 慢放连拍：node strip.js <前缀> [主题] [点数] [甩法 横,竖 | tap] [晚几毫秒] [宽] [高] [哪一步]。从出手到停每 60 毫秒一格，拼成一张；自己推时间，和机器快慢无关。CUT=从第几格,到第几格；DPR 清晰度；MS 每格几毫秒；WEBM=1 出 0.4 倍速的片子
const L = require('../check/lib'), fs = require('fs'), {execFileSync} = require('child_process');
const MS = +(process.env.MS || 60);
const [,, out, look = 'stardust', n = 14, V = 'tap', late = 0, w = 390, h = 844, step = 'start'] = process.argv;
(async () => {
  const pg = await L.open({js: __dirname + '/../site/run.js', w: +w, h: +h, look, n: +n, dpr: +(process.env.DPR || 1), step, seed: +(process.env.SEED || 7)}); await pg.run(1500);
  await pg.evaluate(([v, l, n]) => { DICE.late = l; DICE.force = n; DICE.cur.cast(v); }, [V === 'tap' ? null : V.split(',').map(Number), +late, +n]);
  const [A, Z] = (process.env.CUT || '0,400').split(',').map(Number); if (A) await pg.evaluate(([k, ms]) => { for (let i = 0; i < k; i++) __adv(ms / 4, 4); }, [A, MS]);
  const dir = out + '-f'; fs.mkdirSync(dir, {recursive: true}); let end = 0; const T = [];
  for (let i = A; i < Z; i++) { const f = `${dir}/${String(i).padStart(3, '0')}.png`; await pg.screenshot({path: f}); const s = await pg.evaluate(() => { const c = DICE.cur, b = c.die.body, a = b.at2(); return {st: c.st, lift: +b.lift.toFixed(2), x: a.x | 0, y: a.y | 0, r: a.r | 0, m: c.die.log && c.die.log.flicks}; }); T.push(s); if (s.st !== 'roll' && ++end > 3) break; await pg.evaluate(ms => { __adv(ms / 4, 4); return new Promise(r => __rt(r, 1)); }, MS); }
  fs.writeFileSync(out + '.json', JSON.stringify(T)); console.log(out, T.length, '格', T.map((s, i) => `${Math.round((i + A) * MS)}:${s.lift}/${s.x},${s.y},${s.r}`).join(' ')); if (pg.errs.length) console.log('报错', pg.errs); await L.done();
  if (process.env.WEBM) return execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(1000 / MS * .4), '-start_number', String(A), '-i', dir + '/%03d.png', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '34', '-pix_fmt', 'yuv420p', out + '.webm']);   // 0.4 倍速
  execFileSync('python3', ['-c', `import glob,sys
from PIL import Image,ImageDraw
F=sorted(glob.glob(sys.argv[1]+'/*.png'));c=12;W=int(sys.argv[4])
I=[Image.open(f).convert('RGB') for f in F];H=int(I[0].height*W/I[0].width);S=Image.new('RGB',(c*W,-(-len(I)//c)*H))
for i,(m,f) in enumerate(zip(I,F)):
  m=m.resize((W,H),Image.LANCZOS);ImageDraw.Draw(m).text((6,H-14),str(int(f.split('/')[-1][:3])*int(sys.argv[3])),fill=(255,80,80));S.paste(m,(i%c*W,i//c*H))
S.save(sys.argv[2]+'.jpg',quality=86)`, dir, out, String(Math.round(MS)), String(Math.min(390, w * (process.env.DPR || 1) / 2))]);
})();
