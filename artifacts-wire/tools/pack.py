# 把 scene/* 的成品改成线上用的名字，顺手出包里的小底图和湿面。用法：pack.py <成品目录> <look>
import sys,os,json,shutil,hashlib,glob
from PIL import Image
src,look=sys.argv[1:3]; root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../..')
up=os.path.join(root,'artifacts-wire/upload'); bag=os.path.join(root,'chengyinhub-xcx/pages/playrun/components/scene-pic/bag')
j=json.load(open(src+'/scene.json')); L=j['layers']; L={l['name']:l for l in L} if isinstance(L,list) else L
for pal in ('default','red','yellow','blue','white'):
    s='' if pal=='default' else '-'+pal
    if not os.path.exists(f'{src}/far{s}.webp'): continue
    c=Image.new('RGB',(1400,3100))
    for n in ('far','mid','near'):
        shutil.copyfile(f'{src}/{n}{s}.webp',f'{up}/{look}-{pal}-{n}.webp')
        i=Image.open(f'{src}/{n}{s}.webp').convert('RGBA'); c.paste(i,(L[n]['x'],L[n]['y']),i)
    shutil.copyfile(f'{src}/story-{pal}.webp',f'{up}/{look}-{pal}-story.webp')
    c.resize((28,62),Image.LANCZOS).save(f'{bag}/{look}-{pal}.jpg',quality=82)
m=Image.open(src+'/mask.webp').convert('L').resize((350,775),Image.LANCZOS)
if m.getextrema()[1]>40:
    a=Image.new('RGBA',m.size,(255,255,255,0)); a.putalpha(m); a.save(f'{bag}/{look}-wet.webp',quality=40,alpha_quality=55,method=6)
