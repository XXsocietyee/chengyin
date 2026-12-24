# 把 scene/* 的成品改成线上用的名字，顺手出包里的小底图和湿面。用法：pack.py <成品目录> <look>
import sys,os,json,shutil,hashlib,glob
from PIL import Image, ImageFilter
src,look=sys.argv[1:3]; root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../..')
up=os.environ.get('UP') or os.path.join(root,'artifacts-wire/upload'); bag=os.path.join(root,'chengyinhub-xcx/pages/playrun/components/scene-pic/bag')
j=json.load(open(src+'/scene.json')); L=j['layers']; L={l['name']:l for l in L} if isinstance(L,list) else L
tab={}
def put(f,pal,n):
    h=hashlib.sha256(open(f,'rb').read()).hexdigest()[:8]; tab.setdefault(pal,[]).append(h); shutil.copyfile(f,f'{up}/{look}-{pal}-{n}-{h}.webp')   # 名字带指纹，和组长的对照表一样取法
for pal in ('default','red','yellow','blue','white'):
    s='' if pal=='default' else '-'+pal
    if not os.path.exists(f'{src}/far{s}.webp'): continue
    c=Image.new('RGB',(1400,3100))
    for n in ('far','mid','near'):
        put(f'{src}/{n}{s}.webp',pal,n)
        i=Image.open(f'{src}/{n}{s}.webp').convert('RGBA'); c.paste(i,(L[n]['x'],L[n]['y']),i)
    put(f'{src}/story-{pal}.webp',pal,'story')
    if (look,pal)!=('survival','white'): Image.open(f'{src}/story-{pal}.webp').convert('RGB').resize((18,40),Image.BOX).filter(ImageFilter.GaussianBlur(.9)).save(f'{bag}/{look}-{pal}-s.webp',quality=70,method=6)   # 故事底的小图，没到时先垫着
    c.resize((24,53),Image.BOX).filter(ImageFilter.GaussianBlur(1.1)).save(f'{bag}/{look}-{pal}.webp',quality=88,method=6)
def tone(pal):   # 故事底头顶那一条、地平线那一片的平均色：顶栏淡影和 Skyline 盖字用
    i=Image.open(f'{src}/story-{pal}.webp').convert('RGB'); return [list(i.crop((90,int(2712*a),1310,int(2712*b))).resize((1,1),Image.BOX).getpixel((0,0))) for a,b in ((.055,.125),(.2,.5))]
m=os.path.exists(src+'/mask.webp') and Image.open(src+'/mask.webp').convert('L').resize((175,388),Image.LANCZOS)   # 星尘没有湿的地方
if m:
    a=Image.new('RGBA',m.size,(255,255,255,0)); a.putalpha(m); a.save(f'{bag}/{look}-wet.webp',quality=10,alpha_quality=12,method=6)
print(look,json.dumps({k:[' '.join(v)]+tone(k) for k,v in tab.items()}))
