"""python3 sheet.py 出图.jpg 列宽 左目录,右目录 毫秒,毫秒…  每格左网页右小程序；只给一个目录就只排那一边"""
import sys,glob,os
from PIL import Image,ImageDraw
out,cw,dirs,ts=sys.argv[1],int(sys.argv[2]),sys.argv[3].split(','),[int(t) for t in sys.argv[4].split(',')];cols=int(sys.argv[5]) if len(sys.argv)>5 else 7
def get(d,t):
    f=[x for x in glob.glob(d+'/*.png') if x.endswith('%05d.png'%t)];return Image.open(f[0]).convert('RGB') if f else None
n=len(dirs);im0=get(dirs[-1],ts[-1]);ch=round(cw*im0.height/im0.width);rows=-(-len(ts)//cols);W=(cw*n+8)*cols;S=Image.new('RGB',(W,(ch+20)*rows),(40,40,40));D=ImageDraw.Draw(S)
for i,t in enumerate(ts):
    x,y=i%cols*(cw*n+8),i//cols*(ch+20);D.text((x+4,y+4),'%d ms  '%t+(sys.argv[6] if len(sys.argv)>6 else 'web | mp' if n>1 else ''),fill=(255,220,90))
    for j,d in enumerate(dirs):
        m=get(d,t)
        if m:S.paste(m.resize((cw,ch),Image.LANCZOS),(x+j*cw,y+18))
q=88
while True:
    S.save(out,quality=q)
    if os.path.getsize(out)<590000 or q<40:break
    q-=6
print(out,S.size,os.path.getsize(out))
