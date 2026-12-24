"""在 join-1222/run 里跑 python3 build.py → site/index.html + site/q.js + site/run-*.js。宠物模式原文件不改，只在后面接上题和掷骰。"""
import os,re,shutil
J=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));r=lambda p:open(os.path.join(J,p)).read();has=lambda p:os.path.exists(os.path.join(J,p))
# 场景图（scene.js、scene.json、scene.css）跟着 skin.js、stage.css 一起进来：单独一行，和别组改的那几行长的不打架
_r=r;r=lambda p:(('const SCENE_DATA='+_r('run/src/scene.json').replace('\n','')+';\n'+_r('run/src/scene.js')) if p=='run/src/skin.js' else '')+_r(p)+(_r('run/src/scene.css') if p=='run/src/stage.css' else '')
import sys
FIN=('core','stamp','map','keep','seal','pass','tally','morph-paper','morph-stardust','morph-survival','morph-cyber','wallet','draw','dream','dream-a','dream-b','dream-c','dream-c-any','dream-d','dream-e','fly-stardust','fly-paper','fly-survival','fly-cyber','in-stardust','in-cyber','in-paper','in-survival','book','book-stardust','book-cyber','book-survival','book-hand','badge','sticker','kcard','rmap','join');FJ=('core','stamp','land','land-paper','land-stardust','land-survival','land-cyber','map','keep','seal','tally','pass','wallet','morph','morph-paper','morph-stardust','morph-survival','morph-cyber','draw','hook','desk','dream','dream-a','dream-b','dream-c','dream-c-any','dream-d','dream-e','fly-stardust','fly-paper','fly-survival','fly-cyber','in-stardust','hole-a','in-cyber','in-paper','in-survival','in-wire','badge','sticker','peel','book-time','book-bg','book-hand','book','book-stardust','book-cyber','book-survival','kcard','rmap','sheet')
ONE=sys.argv[1] if len(sys.argv)>1 else None;OUT='run/w/'+ONE if ONE else 'run/site'
"""python3 build.py match → 只带 match 那份 pet.js 的单独一页，在 run/w/match，互不影响"""
if ONE:
    os.makedirs(os.path.join(J,OUT),exist_ok=True)
    for n in os.listdir(os.path.join(J,'run/site')):
        if n not in('q.js','run.css','run.js','index.html') and not os.path.lexists(os.path.join(J,OUT,n)):os.symlink(os.path.join('../../site',n),os.path.join(J,OUT,n))
ks='spell order match sorting story choice image'.split();extra=[f'kinds/choice/play/{f}' for f in('0-face.js','7-dot.js') if has(f'kinds/choice/play/{f}')]
core=r('kit/core.js').replace('  function tell(s, d)','  JN.tell = function (s, d) { tell(s, d); };\n  function tell(s, d)')
core=core.replace("openChapter(); tell(s, d); JN.at(); };","openChapter(); JN.tell(s, d); JN.at(); };");assert 'JN.tell = function' in core
js='window.FS='+r('kit/data.json')+';\nwindow.JNST='+r('kit/story.json')+';\n'+core+r('kit/entry.js')+r('kit/mat.js')+r('kit/play.js')+r('kit/street.js')+''.join(r(f'kinds/{k}/kind.js')+'\n' for k in ks)+''.join(r(p)+'\n' for p in extra)
css=r('kit/core.css')+r('kit/play.css')+''.join(r(f'kinds/{k}/kind.css') for k in ks if has(f'kinds/{k}/kind.css'))+(r('kinds/choice/play/play.css') if has('kinds/choice/play/play.css') else '')+r('kit/panel.css')+r('run/src/run.css')+''.join(r(f'run/src/{n}.css') for n in('die','duel','win','echo','stage','guide','hp'))+''.join(r(f'run/src/fin/{n}.css') for n in FIN)+''.join(r(f'kinds/{k}/pet.css') for k in ks if (not ONE or k==ONE) and has(f'kinds/{k}/pet.css'))+r('run/src/bubble.css')
# 实心图形的材质：和小程序 run-points/engine 里的两份一字不差，换新版直接整份盖过来
solid='const SOLIDM=(()=>{const M={},require=n=>M[n];'+''.join("(()=>{const module={exports:{}};"+r('run/src/solid/'+n)+(';Object.assign(module.exports,{GEM,mix})' if n=='solid.js' else '')+f";M['./{n}']=module.exports}})();" for n in('glyph.js','solid.js'))+"return{...M['./glyph.js'],...M['./solid.js']}})();\n"
# 宠物的话怎么量、怎么断行、怎么拆句：小程序 core 的 measure.js、lines.js 原样抄来（src/talk，一个字节不改）
solid+='const TALKING=(()=>{const M={},R=n=>M[n];'+''.join('{const module={exports:{}},require=R;(()=>{'+r(f'run/src/talk/{n}.js')+'})();M["./'+n+'.js"]=module.exports}\n' for n in('measure','lines'))+'return{...M["./measure.js"],...M["./lines.js"]}})();\n'
# 骰子落得重：数和颗粒和小程序 run-duel/engine/thud.js 是同一份，一个字节不改；画法在 thud.js
solid+='const THUDN=(()=>{const module={exports:{}};(()=>{'+r('run/src/thud/core.js')+'})();return module.exports})();\n'
w=lambda n,t:open(os.path.join(J,OUT,n),'w').write(t)
w('q.js',js);w('run.css',css);w('run.js','const REFS='+r('run/src/refs.json')+';\n'+solid+''.join(r('run/src/'+f)+'\n' for f in('hp.js','sfxmap.js','sfx.js','packs.js','ends.js','mock.js','skin.js','thud.js','die.js','win.js','letter.js','guide.js','dice.js','scroll.js','run.js','split.js','open.js','echo.js','stage.js','steps.js','feel.js','buddy.js','dot.js','ball.js','quiz.js','bubble.js'))+''.join(r(f'kinds/{k}/pet.js')+'\n' for k in ks if (not ONE or k==ONE) and has(f'kinds/{k}/pet.js'))+''.join(r(f'run/src/fin/{n}.js')+'\n' for n in FJ)+r('run/src/panel.js')+'\n'+r('run/src/fin/join.js'))
s=r('run/src/base.html')
# 立体字和骰子的声音也走 SFX（只改这一页自己那份 play3d.js，宠物模式的原文件不动）
P3=os.path.join(J,'run/site/play3d.js');q3=open(P3).read()
if 'window.SFX' not in q3:
    assert q3.count('const tone = (f, d, vol) => { if (SND.muted) return;')==1;open(P3,'w').write(q3.replace('const tone = (f, d, vol) => { if (SND.muted) return;','const tone = (f, d, vol) => { if (window.SFX) return SFX.tone(f, d, vol); if (SND.muted) return;'))
a=s.index('<script>boot = function');b=s.index('</script>',s.index('<script src="review.js">'))+9
s=s[:a]+'<script src="q.js"></script>\n<script>boot = function () { chrome(); }; boot();</script>\n<script src="run.js"></script>'+s[b:]
s=s.replace('<link rel="stylesheet" href="hands.css">','<link rel="stylesheet" href="hands.css"><link rel="stylesheet" href="run.css">')
s=s.replace('(pointer:coarse) and (max-width:520px)','(max-width:1px)')
s=re.sub(r'<title>.*?</title>','<title>题从故事里长出来</title>\n<meta name="claude:search" content="城瘾的玩法样子集，一页看全：一个从开局掷骰玩到结局的短故事，加上选择、选图、选字、排序、连线、分类、剧情选择七种题。四套主题，带宠物阿蓬，每一步都能写意见，也能自己写一题。">',s,count=1)
import hashlib
for f in('q.js','run.js','run.css','play3d.js'): s=s.replace(f'"{f}"',f'"{f}?{hashlib.md5(open(os.path.join(J,OUT,f),"rb").read()).hexdigest()[:6]}"')
w('index.html',s);print(len(s),len(js),extra)
