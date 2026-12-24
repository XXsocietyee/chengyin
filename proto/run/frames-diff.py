"""两个目录里同名的图逐张比。python3 frames-diff.py 甲 乙 [列最差几张] [--sheet 图.jpg]
差 = 三个颜色里差最多的那个，0～255；sheet 把最差那一张拼成 甲｜乙｜差（放大 4 倍）"""
import sys,os,numpy as np
from PIL import Image,ImageChops
A=[a for a in sys.argv[1:] if not a.startswith('--')];sh=None
if '--sheet' in sys.argv: sh=sys.argv[sys.argv.index('--sheet')+1];A.remove(sh)
a,b=A[:2];top=int(A[2]) if len(A)>2 else 5;R=[];fa,fb=set(os.listdir(a)),set(os.listdir(b));fs=sorted(f for f in fa&fb if f.endswith(('png','jpg')))
op=lambda p:Image.open(p).convert('RGB')
for f in fs:
    x,y=[np.asarray(op(d+'/'+f)).astype(int) for d in(a,b)]
    if x.shape!=y.shape: sys.exit(f+' 大小不一样')
    d=abs(x-y);R.append((f,int(d.max()),d.mean(),(d.max(2)>8).mean()*100))
if not R: sys.exit('没有同名的图')
print(f'{os.path.basename(a)} 对 {os.path.basename(b)}：{len(R)} 格，一模一样 {sum(r[1]==0 for r in R)}；平均差最多 {max(r[2] for r in R):.3f}，单点最多 {max(r[1] for r in R)}，差过 8 的点最多占 {max(r[3] for r in R):.2f}%'+(f'；只有一边有 {len(fa^fb)} 张' if fa^fb else ''))
W=sorted(R,key=lambda r:-r[2])[:top]
for r in W:
    if r[1]: print(f'   {r[0]}  平均 {r[2]:.3f}  最多 {r[1]}  占 {r[3]:.2f}%')
if sh:
    x,y=op(a+'/'+W[0][0]),op(b+'/'+W[0][0]);w,h=x.size;o=Image.new('RGB',(w*3,h));o.paste(x,(0,0));o.paste(y,(w,0));o.paste(ImageChops.difference(x,y).point(lambda v:min(255,v*4)),(2*w,0));o.save(sh)
