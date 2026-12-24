"""python3 contrast.py 图…（文件名里带 how|win|lose|pts 和 light|dark、外观）：字和它紧挨着的底，最难的那一处也要 4.5
有墨边、暗边的字，挨着的是那道边；没有边的，取字左右那条地面里 5%～95% 最不利的亮度"""
import sys
from PIL import Image
f=lambda v:v/12.92 if v<=.04 else ((v+.055)/1.055)**2.4
L=lambda c:sum(k*f(v/255) for k,v in zip((.2126,.7152,.0722),c))
H=lambda s:tuple(int(s[i:i+2],16) for i in(1,3,5))
con=lambda a,b:(max(a,b)+.05)/(min(a,b)+.05)
def ground(im,y0,y1):
    s=im.width/390;q=sorted(L(im.getpixel((x,y)))for a,b in((26,68),(322,364))for x in range(int(a*s),int(b*s),3)for y in range(int(y0*s),int(y1*s),3));return q[len(q)//20],q[-len(q)//20]
FACE={'paper':{'win':('#d2962f','#1a110a'),'lose':('#cdbb9b','#1a110a')},'survival':{'win':('#d9803c','#120804'),'lose':('#8494a4','#05080c')},'cyber':{'win':('#19c877','#02190f'),'lose':('#b9504c','#0d0304')}}
HOW={('paper','dark'):'#f6dfae',('paper','light'):'#2c1a0c',('survival','dark'):'#ffd2a0',('cyber','dark'):'#b4f4ff'}
bad=0
for p in sys.argv[1:]:
    im=Image.open(p).convert('RGB');look=next(k for k in FACE if k in p);tone='light'if'light'in p else'dark';kind=next(k for k in('how','win','lose','pts')if k in p);r=[]
    if kind=='how':g=ground(im,760,804);c=HOW.get((look,tone));r=[('引导',min(con(L(H(c)),v)for v in g))] if c else []
    elif kind in('win','lose'):
        a,b=FACE[look][kind]
        if (look,tone,kind)==('paper','light','lose'):r=[('大字',min(con(L(H('#2b2018')),v)for v in ground(im,735,795)))]
        else:r=[('大字',con(L(H(a)),L(H(b))))]
        r.append(('比分',con(L(H('#fff6e4')),L(H('#120c08'))) if tone=='dark' else min(con(L(H('#221b15')),v)for v in ground(im,802,824))))
    else:
        g=ground(im,590,640);r=[('数字',min(con(L(H(c)),v)for v in g for c in(('#b23a2e','#94660a','#1d7a45')if tone=='light'else('#ffe3dc','#fff1cf','#e2ffe9'))))]
    for n,v in r:
        bad+=v<4.5;print('过'if v>=4.5 else'不过',look,tone,n,round(v,2),p.split('/')[-1])
sys.exit(bad>0)
