"""python3 comp.py <工作目录> <clean.exr> <occ.exr|-> <sky.npy> <出目录>  合成：天＋地＋薄尘＋骰子的光，再叠真的宠物、骰子、气泡、字"""
import sys,json,numpy as np; from exr import *; from cam import *; from ground import vn,ss; from PIL import Image,ImageDraw; from scipy.ndimage import gaussian_filter as gf,zoom
root,cl,oc,sk,dst=sys.argv[1:6]; EXPO=2.85; K=dict(die=1.,riv=1.)
def tone(a):  # 胶片一样的肩和趾
    a=np.maximum(a,0); a=(a*(2.51*a+.03))/(a*(2.43*a+.59)+.14); return np.clip(a,0,1)
def grade(l):
    a=tone(l*.62); a=np.where(a<=.0031308,a*12.92,1.055*np.maximum(a,1e-6)**(1/2.4)-.055); Y=a@np.array([.2126,.7152,.0722]); s=1-Y[...,None]; a=a+np.array([-.004,.000,.010])*s*np.clip(Y[...,None]*8,0,1); return a
def build(c,col):
    h,w=col.shape[:2]; q=w/OW; A=c['ViewLayer.Combined.A'][...,None]; Z=np.where(c['ViewLayer.Depth.Z']>5e3,900,c['ViewLayer.Depth.Z']); y,x=np.mgrid[:h,:w].astype(np.float32); yc=y/q/S; xc=x/q/S-MX
    s=np.load(sk); s=zoom(s,(w/s.shape[1],w/s.shape[1],1),order=1) if s.shape[1]!=w else s; T=np.zeros_like(col); n=min(h,len(s)); T[:n]=s[:n]
    edge=HOR+7.5*((xc-W/2)/223)**2; up=np.maximum(edge-yc,0)
    nz=.65+.55*vn(x/q/260,y/q/50,5)+.3*vn(x/q/90,y/q/22,6); hc=np.array([.155,.195,.27])
    side=1.25-.55*(xc/W)                                        # 光从左边来，尘也是左边亮
    T=T*(1-.75*np.exp(-up/13))[...,None]+hc*(np.exp(-up/7.)*.42+np.exp(-up/30.)*.085)[...,None]*(side*np.clip(nz,.4,1.6))[...,None]
    fog=np.clip((1-np.exp(-np.maximum(Z-30,0)/210))*.85*(.75+.45*nz),0,.8)*(yc>HOR-14); lay=.07*ss(26,60,Z)*np.clip(nz,0,1.5)
    f=np.clip(fog+lay,0,.85)[...,None]; G=col*EXPO; G=G*(1-f)+hc*.42*side[...,None]*f*A
    return G+T*(1-A)*2.1
def finish(l,seed=1):
    h,w=l.shape[:2]; q=w/OW; b=np.maximum(l-.55,0); l=l+gf(b,(9*q,9*q,0))*.35+gf(b,(38*q,38*q,0))*.12
    y,x=np.mgrid[:h,:w].astype(np.float32); r=np.hypot((x/w-.5)*.9,(y/h-.47)*1.0); l=l*(1-.55*ss(.30,.78,r))[...,None]*(1-.34*ss(.70,.86,y/h))[...,None]
    a=grade(l); g=gf(np.random.default_rng(seed).normal(size=(h,w)),.6*max(q,.5)); g/=g.std(); return np.clip(a+(g*.0085)[...,None]*(1-.5*a),0,1)
u8=lambda a:Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8))
c=load(cl); base=rgb(c,'Combined'); L=build(c,base); full=finish(L); u8(full).save(dst+'/场景-原.png')
if oc!='-':
    o=load(oc); P=rgb(o,'Combined_sun'); D=rgb(o,'Combined_die')*K['die']+rgb(o,'Combined_riv')*K['riv']; o['ViewLayer.Combined.A']=c['ViewLayer.Combined.A']; F_=finish(build(o,P+D))
    h,w=F_.shape[:2]; q=w/OW; im=u8(F_).resize((OW,OH),Image.LANCZOS); im=im.crop((90,0,1310,2712)).convert('RGBA'); d=root+'/now/'; T='@3.128205.png'; g=lambda n:Image.open(d+n+T).convert('RGBA')
    pet=g('pet'); im.alpha_composite(pet); dc=g('dice'); J=json.load(open(d+'dice.json')); from scipy.spatial import ConvexHull
    m=Image.new('L',(1220*3,2712*3),0)
    for v in J[::-1]:
        pt=np.array([((W/2+a*F/b)*S*3,(HOR+(EYE-z)*F/b)*S*3) for a,b,z in v]); ImageDraw.Draw(m).polygon([tuple(p) for p in pt[ConvexHull(pt).vertices]],fill=255)
    m=m.resize((1220,2712),Image.LANCZOS); a=np.array(dc); a[...,3]=np.minimum(a[...,3],np.array(m)); im.alpha_composite(Image.fromarray(a)); im.alpha_composite(g('arrow')); im.alpha_composite(g('text')); im=im.convert('RGB'); im.save(dst+'/新.png')
    old=Image.open(d+'now@3.png').convert('RGB').resize((780,1734),Image.LANCZOS); s=Image.new('RGB',(1584,1734),(20,20,22)); s.paste(old,(0,0)); s.paste(im.resize((780,1734),Image.LANCZOS),(804,0)); s.save(dst+'/并排.jpg',quality=92,subsampling=0)
    im.crop((160,1560,1060,2460)).save(dst+'/局部-近.jpg',quality=93,subsampling=0); im.crop((320,560,1220,1460)).save(dst+'/局部-远.jpg',quality=93,subsampling=0)
Image.open(dst+'/场景-原.png').save(dst+'/场景-原.jpg',quality=93,subsampling=0)
