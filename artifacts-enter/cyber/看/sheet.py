# python3 sheet.py 输出.jpg 一行几对 每格高 目录 毫秒,毫秒…   左网页右小程序
import sys;from PIL import Image,ImageDraw
o,n,h,d,ts=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4],[int(float(t)) for t in sys.argv[5].split(',')]
P=[[Image.open(f'{d}/{t:05d}-{k}.png').convert('RGB') for k in 'wm'] for t in ts];w=P[0][0].width*h//P[0][0].height;cw,ch=2*w+14,h+22
C=Image.new('RGB',(cw*n,ch*-(-len(ts)//n)),(58,58,58));D=ImageDraw.Draw(C)
for i,(t,p) in enumerate(zip(ts,P)):
    x,y=i%n*cw,i//n*ch
    for j,m in enumerate(p):C.paste(m.resize((w,h),Image.LANCZOS),(x+j*(w+3),y+20))
    D.text((x+4,y+4),f'{t} ms',fill=(255,255,255))
for q in(88,80,72,64,56,48):
    C.save(o,quality=q)
    import os
    if os.path.getsize(o)<590000:break
print(o,C.size,os.path.getsize(o))
