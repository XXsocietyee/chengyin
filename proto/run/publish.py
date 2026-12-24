"""python3 build.py 以后跑 python3 publish.py <目录>：把 site/ 换成网页上的名字。上面那排页签（tabs.html）只有一层壳，四个页签都打开同一个 play.html，不再各带一份代码；「原来那页」是改之前的对照，不归这里管"""
import os,re,shutil,sys
J=os.path.dirname(os.path.abspath(__file__));O=sys.argv[1];os.makedirs(O,exist_ok=True);r=lambda f:open(os.path.join(J,f),encoding='utf8').read();w=lambda f,t:open(os.path.join(O,f),'w',encoding='utf8').write(t)
N={'pet.css':'pet-play.css','hands.css':'hands-play.css','run.css':'run-play.css','run.js':'run-play.js','play3d.js':'play3d-play.js','pet.js':'pet-play.js'};s=r('site/index.html')
for a,b in N.items():
    s,n=re.subn(r'"'+re.escape(a)+r'(\?[0-9a-f]+)?"','"'+b+'"',s);assert n==1,(a,n);t=r('site/'+a)
    w(b,t.replace("'pet/'","'petp/'").replace('`pet/','`petp/').replace('url(pet/','url(petp/'))
w('play.html',s);w('index.html',r('src/tabs.html'))
for f in('q.js','hands.js','kinds.js','legs.js','props.js'):shutil.copy(os.path.join(J,'site',f),O)
