"""python3 sheet.py 出图 列 格宽 左目录 右目录 毫秒,.. 左名 右名"""
import sys,os
from PIL import Image,ImageDraw,ImageFont
o,cols,cw,A,B,ts,na,nb=sys.argv[1:9];cols=int(cols);cw=int(cw);ts=ts.split(',')
F=ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',26);f2=ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',20)
g=lambda d,t:Image.open(f'{d}/{t}.png').convert('RGB')
im=g(B,ts[0]);ch=round(cw*im.height/im.width);R=-(-len(ts)//cols);bw=cw*2+4;S=Image.new('RGB',((bw+14)*cols,(ch+66)*R),(28,28,28));D=ImageDraw.Draw(S)
for i,t in enumerate(ts):
    x,y=i%cols*(bw+14),i//cols*(ch+66)
    D.text((x+4,y+2),(str(int(t))+' 毫秒') if t.isdigit() else t,font=F,fill=(255,220,90));D.text((x+4,y+36),na,font=f2,fill=(230,230,230));D.text((x+cw+8,y+36),nb,font=f2,fill=(150,230,255))
    for j,d in enumerate((A,B)):S.paste(g(d,t).resize((cw,ch),Image.LANCZOS),(x+j*(cw+4),y+62))
q=88
while True:
    S.save(o,quality=q)
    if os.path.getsize(o)<590000 or q<45:break
    q-=5
print(o,S.size,q,os.path.getsize(o))
