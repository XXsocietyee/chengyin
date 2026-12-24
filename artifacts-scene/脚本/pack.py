# 拆成远中近三层，压 webp。python pack.py <目录> <空场景exr> <输出目录> <配色...>
import sys,io,json,cv2,numpy as np
from PIL import Image
from grade import develop
S,N,O=sys.argv[1:4]; K=3.1282; HOR=251.7; W,H=1400,3100; ramp=lambda a,b:np.clip((np.arange(H)/K-a)/(b-a),0,1)
sm=lambda t:t*t*(3-2*t)
FAR=(0,int(330*K)); MID=(int(256*K),int(690*K)); NEAR=(int(590*K),H); AM=sm(ramp(258,282)); AN=sm(ramp(594,634))
def enc(im,q,**k): b=io.BytesIO(); im.save(b,'WEBP',quality=q,method=6,**k); return b.getvalue()
def layer(o,r,a,q):
    c=(o[r[0]:r[1]]*255).round().astype('u1')
    if a is not None: c=np.dstack([c,np.repeat((a[r[0]:r[1]]*255).round().astype('u1')[:,None],W,1)])
    return enc(Image.fromarray(c),q,**({} if a is None else {'alpha_quality':100,'exact':True}))
def fit(f,lim,hi=90):
    lo=12
    while hi-lo>1: m=(lo+hi)//2; lo,hi=(m,hi) if len(f(m))<=lim else (lo,m)
    return f(lo),lo
lin=lambda v:np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4)
lum=lambda o:(lin(o)*[.2126,.7152,.0722]).sum(-1)
INK=dict(default=(228,231,233),red=(243,227,224),yellow=(255,242,220),blue=(234,240,230),white=(255,255,255))
for pal in sys.argv[4:]:
    o=develop(S,N,pal=pal,amp=.0035); sfx='' if pal=='default' else '-'+pal
    far,qf=fit(lambda q:layer(o,FAR,None,q),34000,92)
    rest,q=fit(lambda q:layer(o,MID,AM,q)+layer(o,NEAR,AN,q),258000-len(far)); L={'far':far,'mid':layer(o,MID,AM,q),'near':layer(o,NEAR,AN,q)}
    for k,v in L.items(): open(f'{O}/{k}{sfx}.webp','wb').write(v)
    # 叠回去和整张比
    d=[np.array(Image.open(io.BytesIO(v)).convert('RGBA')).astype('f4')/255 for v in L.values()]; c=np.zeros((H,W,3)); c[FAR[0]:FAR[1]]=d[0][...,:3]
    for z,r in ((d[1],MID),(d[2],NEAR)): c[r[0]:r[1]]=c[r[0]:r[1]]*(1-z[...,3:])+z[...,:3]*z[...,3:]
    print(pal,{k:len(v) for k,v in L.items()},sum(map(len,L.values())),'质量',qf,q,'差(0-255) 平均',round(np.abs(c-o).mean()*255,2))
    cv2.imwrite(f'{S}/pk_{pal}.png',(c[...,::-1]*255).round())
    # 故事页的底：同一个地方，更平更暗
    ink=lum(np.array(INK[pal])/255.); cap=(ink+.05)/6.2-.05; Lm=lum(o)[...,None]; b=lin(o); m=cv2.GaussianBlur(Lm.astype('f4'),(0,0),60)[...,None]; t=(m*.55+Lm*.45)*.62; t=cap*(1-np.exp(-t/cap)); g=b*(t/np.maximum(Lm,1e-4)); gl=(g*[.2126,.7152,.0722]).sum(-1,keepdims=True); g=np.clip(gl+(g-gl)*.8,0,1); g=np.where(g<=.0031308,g*12.92,1.055*np.maximum(g,1e-9)**(1/2.4)-.055)
    st,qs=fit(lambda q:enc(Image.fromarray((np.clip(g,0,1)*255).round().astype('u1')),q),118000,88); open(f'{O}/story-{pal}.webp','wb').write(st); x=lum(np.array(Image.open(io.BytesIO(st)).convert('RGB'))/255.); print('  故事底',len(st),'质量',qs,'最差对比',round((ink+.05)/(x.max()+.05),2)); cv2.imwrite(f'{S}/st_{pal}.png',(g[...,::-1]*255).round())
    if pal=='default':
        b=io.BytesIO(); Image.fromarray((o*255).round().astype('u1')).resize((24,53),Image.LANCZOS).save(b,'JPEG',quality=70,optimize=True); open(O+'/tiny.jpg','wb').write(b.getvalue()); print('  tiny',len(b.getvalue()))
        M=np.load(S+'/mask.npy').astype('f4'); M=cv2.morphologyEx(M,cv2.MORPH_OPEN,np.ones((13,13))); n,l,st_,_=cv2.connectedComponentsWithStats((M>.5).astype('u1')); keep=np.isin(l,[i for i in range(1,n) if st_[i][4]>9000]); M=cv2.GaussianBlur(M*cv2.dilate(keep.astype('f4'),np.ones((9,9))),(0,0),5); mk,qm=fit(lambda q:enc(Image.fromarray((M*255).round().astype('u1')).convert('L'),q),15000,95); open(O+'/mask.webp','wb').write(mk); print('  mask',len(mk),qm)
        json.dump({'w':W,'h':H,'scale':K,'horizon':round(HOR*K,1),'crop':{'x':90,'y':0,'w':1220,'h':2712},'layers':{'far':{'x':0,'y':FAR[0],'w':W,'h':FAR[1]-FAR[0],'shift':3},'mid':{'x':0,'y':MID[0],'w':W,'h':MID[1]-MID[0],'shift':7},'near':{'x':0,'y':NEAR[0],'w':W,'h':NEAR[1]-NEAR[0],'shift':12}},'mask':{'x':0,'y':0,'w':W,'h':H},'light':{'azimuth':24,'elevation':13,'color':'#ffd6aa','ambient':'#4a5568','note':'azimuth: degrees right of straight ahead, light comes from behind the scene toward the viewer'},'palettes':['default','white','red','blue','yellow']},open(O+'/scene.json','w'),indent=1)
