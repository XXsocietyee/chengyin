// node unit.js：材质和小程序同一份、字、没有描边的心
const fs=require('fs'),assert=require('assert'),cp=require('child_process'),R=__dirname+'/../../src/',src=f=>fs.readFileSync(R+f,'utf8');
for(const f of['solid','glyph'])assert.equal(src('solid/'+f+'.js'),cp.execSync(`git -C ${__dirname} show ${process.env.REF||'origin/dice/dg-points'}:chengyinhub-xcx/pages/playrun/components/run-points/engine/${f}.js`).toString(),f+'.js 和小程序不一样了');
const left=[];for(const f of fs.readdirSync(R).filter(f=>/\.(js|css|html)$/.test(f)))src(f).split('\n').forEach((l,i)=>{const t=l.replace(/\/\*.*?\*\//g,'').replace(/HPX\.on\(\) \? '[^']*' : '[^']*'/g,'');if(/颗心|没心|生命|心碎|掉命/.test(t)&&!/^\s*(\/\*|Stats:)/.test(l))left.push(f+':'+(i+1)+' '+t.match(/.{0,12}(颗心|没心|生命|心碎|掉命).{0,12}/)[0])});assert.deepEqual(left,[]);
assert(!/stroke\(|setLineDash/.test(src('hp.js')+src('dot.js')),'心和球不许描边');assert(!/STAT_IC/.test(src('feel.js')+src('ball.js')),'还有旧的描边图标');console.log('材质一字不差；字都改完；心和球没有描边');
