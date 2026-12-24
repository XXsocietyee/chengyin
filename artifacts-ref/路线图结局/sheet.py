"""总览：python3 sheet.py <星尘> → 总览-星尘.jpg，一段一段排，每格下面写毫秒"""
import sys,glob,os
from PIL import Image,ImageDraw,ImageFont
F='/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
f=ImageFont.truetype(F,15);g=ImageFont.truetype(F,24);n=sys.argv[1];segs=sys.argv[3].split(',') if len(sys.argv)>3 else ['路线图开场','第一章开场','结局','结局坏','路线图结尾'];w,h,c=130,289,14;rows=[]
for s in segs:
    a=sorted(glob.glob(f'{n}-{s}-?????.jpg'))
    if a: rows.append((s,a))
H=sum(40+-(-len(a)//c)*(h+24) for _,a in rows);im=Image.new('RGB',(c*(w+6),H),(40,40,44));d=ImageDraw.Draw(im);y=0
for s,a in rows:
    d.text((8,y+6),f'{n} {s} {len(a)} 张',font=g,fill='white');y+=40
    for i,p in enumerate(a):
        q=Image.open(p);assert q.size==(780,1734),(p,q.size);x=(i%c)*(w+6);yy=y+i//c*(h+24);im.paste(q.resize((w,h)),(x,yy));d.text((x+36,yy+h+2),p[-9:-4],font=f,fill='#ddd')
    y+=-(-len(a)//c)*(h+24)
im.save(sys.argv[2] if len(sys.argv)>2 else f'总览-{n}.jpg',quality=88);print(n,im.size,[(s,len(a)) for s,a in rows])
