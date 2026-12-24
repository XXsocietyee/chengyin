"""python3 ship.py <工作目录> <clean.exr> <occ.exr|-> <sky.npy> <artifacts-scene> <份：all|default|并排|其余>
出：场景-原、并排、两张局部、成品（三层、五种配色、故事底、tiny、scene.json）。活的东西（宠物、骰子、影子、骰子的光）只进并排。"""
import sys,os,io,json,numpy as np; from exr import *; from cam import *; from ground import vn,ss; from PIL import Image,ImageDraw; from scipy.ndimage import gaussian_filter as gf,zoom; from scipy.spatial import ConvexHull
root,cl,oc,sk,dst,what=sys.argv[1:7]; EXPO=2.35; os.makedirs(dst+'/成品',exist_ok=True); HY=HOR*S
def curve(a): a=np.maximum(a,0); a=np.clip((a*(2.51*a+.03))/(a*(2.43*a+.59)+.14),0,1); return np.where(a<=.0031308,a*12.92,1.055*np.maximum(a,1e-6)**(1/2.4)-.055)
def srgb2lin(a): return np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
c=load(cl); base=rgb(c,'Combined'); A=c['ViewLayer.Combined.A'][...,None]; h,w=A.shape[:2]; assert (w,h)==(OW,OH),(w,h)
Z=np.where(c['ViewLayer.Depth.Z']>5e3,900,c['ViewLayer.Depth.Z']); y,x=np.mgrid[:h,:w].astype(np.float32); yc=y/S; xc=x/S-MX
up=np.maximum(HOR+7.5*((xc-W/2)/223)**2-yc,0); side=(1.18-.36*xc/W)[...,None]; hc=np.array([.150,.178,.225])
f=np.clip((1-np.exp(-np.maximum(Z-34,0)/260))*.62,0,.62)[...,None]                       # 远处薄尘：匀的，不带一段一段的亮斑
txt=np.exp(-(np.abs((xc-W/2)/215)**4+np.abs((yc-782)/88)**4))[...,None]                     # 字底下再安静一档
vg=(1-.40*ss(.36,.84,np.hypot((x/w-.5)*.9,(y/h-.45))))[...,None]*(1-.05*ss(.62,.86,y/h))[...,None]
def ground(col):
    g=col*np.array([1.10,1.,.88])*EXPO*(1+.95*np.exp(-((xc-W/2)/185)**2-((yc-505)/175)**2))[...,None]      # 宠物和骰子脚下亮一档，往四边自然落下去
    m=.055; g=np.where(g>0,m*(np.maximum(g,0)/m)**1.10,0)   # 中间调往下压，边上的亮留着
    lo=gf(g,(7,7,0)); g=g+np.maximum(g-lo,0)*.30*ss(1750,2150,y)[...,None]*(1-.6*txt)      # 近处石子朝光那一边再亮一点
    g=g*(1-.33*txt)+gf(g,(5,5,0))*txt*.10; return g*(1-f)+hc*.30*side*f
sky=np.zeros_like(base); s=np.load(sk); sky[:len(s)]=s; sky=sky*((1-.70*np.exp(-up/14))*ss(2,26,up))[...,None]*2.1+hc*side*(np.exp(-up/4.5)*.30+np.exp(-up/26)*.055)[...,None]
def fin(l,grain=.0045,seed=1):
    b=np.maximum(l-.6,0); l=(l+gf(b,(8,8,0))*.3+gf(b,(34,34,0))*.1)*vg; a=curve(l*.62); n=gf(np.random.default_rng(seed).normal(size=(h,w)),.6); return np.clip(a+(n/n.std()*grain)[...,None],0,1)
A2=A*(yc>HOR-8)[...,None]; whole=lambda g,gr=.0045:fin(g*A2/np.maximum(A2,1e-3)*A2+sky*(1-A2),gr)
u8=lambda a:Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)); G=ground(base/np.maximum(A,1e-3)); full=whole(G)
if what in('all','并排','default'): u8(full).save(dst+'/场景-原.jpg',quality=94,subsampling=0)
if what in('all','并排') and oc!='-':
    d=root+'/now2/'; T='@3.128205.png'; g=lambda n:Image.open(d+n+T).convert('RGBA'); o=load(oc); lum=np.array([.2126,.7152,.0722]); a0=gf((base@lum),1.6); a1=gf((rgb(o,'Combined_sun')@lum),1.6); sh=np.clip((a1+.0015)/(a0+.0015),0,1.05)
    J=json.load(open(d+'dice.json')); dn=np.array(J[0]); cx,cd=dn[:,0].mean(),dn[:,1].mean(); X=(xc-W/2)/F*Z; D=Z                        # 影子：离骰子越远越淡越虚，长度收一半
    fade=np.zeros_like(sh); blur=np.zeros_like(sh)
    for (px_,pd),L in (((cx,cd),4.8),((RIV[0],RIV[1]),6.),((PET[0],PET[1]),7.5)):
        r=np.hypot(X-px_,(D-pd)*.8); k=1-ss(L*.35,L,r); fade=np.maximum(fade,k); blur=np.where(k>0,np.maximum(blur,ss(L*.25,L*.9,r)),blur)
    sh=sh*(1-blur)+gf(sh,9)*blur; sh=1-(1-np.minimum(sh,1))*fade
    lit=(rgb(o,'Combined_die')*.75+rgb(o,'Combined_riv')*.95)
    im=u8(whole(G*sh[...,None]+lit*EXPO*(1-f))).crop((90,0,1310,2712)).convert('RGBA'); im.alpha_composite(g('pet')); m=Image.new('L',(3660,8136),0)
    for v in J[::-1]:
        pt=np.array([((W/2+a*F/b)*S*3,(HOR+(EYE-z)*F/b)*S*3) for a,b,z in v]); ImageDraw.Draw(m).polygon([tuple(p) for p in pt[ConvexHull(pt).vertices]],fill=255)
    a=np.array(g('dice')); a[...,3]=np.minimum(a[...,3],np.array(m.resize((1220,2712),Image.LANCZOS))); im.alpha_composite(Image.fromarray(a)); im.alpha_composite(g('arrow')); im.alpha_composite(g('text')); im=im.convert('RGB'); im.save(root+'/新.png')
    old=Image.open(d+'now@3.png').convert('RGB').resize((780,1734),Image.LANCZOS); q=Image.new('RGB',(1584,1734),(20,20,22)); q.paste(old,(0,0)); q.paste(im.resize((780,1734),Image.LANCZOS),(804,0)); q.save(dst+'/并排.jpg',quality=94,subsampling=0)
    im.crop((160,1752,1060,2652)).save(dst+'/局部-近.jpg',quality=95,subsampling=0); im.crop((320,20,1220,920)).save(dst+'/局部-天.jpg',quality=95,subsampling=0); im.crop((320,640,1220,1540)).save(dst+'/局部-远.jpg',quality=95,subsampling=0)
# ---------- 成品
Y1,Y2,Y3=1500,1660,1760; TOP=int(HY)-26; FEND=int(HY)+110     # 近层从 Y1 软到 Y2 全实；中层一直铺到 Y3；远层在地平线下面多留一截
clean=whole(G,.0015); off=ss(2860,2920,y)[...,None]; clean=clean*(1-off)+gf(clean,(3.2,3.2,0))*off;   # 屏外那圈（错开也看不到）软一点，省字节
def flatc(a,keep=.85):      # 地的颜色分量抹平（只慢慢变），细节全在明暗里：压缩时不出红绿点
    Yc=(a@np.array([.299,.587,.114]))[...,None]; gm=ss(HY+12,HY+70,y)[...,None]; return np.clip(a*(1-gm)+(np.sqrt(Yc**2+.030**2)+gf(a-Yc,(40,40,0))*keep)*gm,0,1)
clean=flatc(clean)
far=fin(sky*(1-0)+0,.0022); far[int(HY)+40:]=far[int(HY)+40]; far=np.where((up>0)[...,None],far,np.maximum(far,0))
if what=='white':
    lum=np.array([.2126,.7152,.0722]); Yg=(base/np.maximum(A,1e-3))@lum; med=np.median(Yg[int(HY)+200:]); r=Yg/med; r=r*(1-f[...,0]*.9)+1.15*f[...,0]*.9; g_=np.clip(.775*np.maximum(r,1e-3)**.40,0,1); g_=np.where(g_>.80,.80+(g_-.80)*.62,g_); t_=txt[...,0]; g_=g_*(1-.45*t_)+(.80+.35*(g_-.80))*.45*t_
    sl=gf(s@lum,(1.2,1.2)); sn=np.zeros((h,w),np.float32); sn[:len(sl)]=np.clip(sl/np.percentile(sl,97),0,1.3)**.6; s_=.835+.105*sn; s_=s_*(1-np.exp(-up/40))+.915*np.exp(-up/40)     # 天是很浅的灰，银河只剩淡淡一道
    lo_=gf(g_,3.); k_=.36*ss(1300,1700,y); g_=g_*(1-k_)+lo_*k_   # 近处细碎的明暗收三成，留住石子和影子
    tint=np.array([.985,.992,1.]); n_=gf(np.random.default_rng(2).normal(size=(h,w)),.6)*.0025; a1=A2[...,0]; far=np.clip((s_+n_)[...,None]*tint,0,1); far[int(HY)+40:]=far[int(HY)+40]; clean=np.clip(((g_*a1+s_*(1-a1))+n_)[...,None]*tint,0,1); u8(clean).save(root+'/白.png')
amid=A2[...,0].copy(); amid[int(HY)+60:]=1; mid=np.where((amid>.02)[...,None],(clean-far*(1-amid[...,None]))/np.maximum(amid[...,None],.02),0); mid=np.clip(mid,0,1); near_a=ss(Y1,Y2,y)
SK={'red':((1.,.81,.79),(.060,.016,.024)),'yellow':((1.,.93,.75),(.050,.040,.012)),'blue':((.88,.98,.91),(.012,.030,.024))}
def pal(a,p):
    if p=='default': return a
    Y=(a@np.array([.2126,.7152,.0722]))[...,None]
    if p=='white': return a          # 白色那种不是调色：高太阳另渲一张，下面单独做
    t,l=SK[p]; return np.clip((a*.6+Y*.4)*np.array(t)*1.04+np.array(l)*(1-Y),0,1)
def webp(rgb_,al,box,kb,path,lo=5,hi=92):
    im=u8(rgb_[box[1]:box[3],box[0]:box[2]]); 
    if al is not None: im.putalpha(u8(al[box[1]:box[3],box[0]:box[2]]))
    b=None
    while lo<=hi:
        q=(lo+hi)//2; t=io.BytesIO(); im.save(t,'WEBP',quality=q,method=6,alpha_quality=80,use_sharp_yuv=False)
        if len(t.getvalue())<=kb*1000: b=(q,t.getvalue()); lo=q+1
        else: hi=q-1
    if b is None: raise SystemExit(path+' 压不进 %d KB'%kb)
    open(path,'wb').write(b[1]); print(os.path.basename(path),'质量',b[0],'%.0f KB'%(len(b[1])/1000)); return Image.open(io.BytesIO(b[1])).convert('RGBA')
B=dict(far=(0,0,w,FEND),mid=(0,TOP,w,Y3),near=(0,Y1,w,h)); KB=dict(far=32,mid=88,near=138); fd=dst+'/成品/'
INK=dict(default=(242,242,240),white=(17,19,24),red=(255,244,245),blue=(242,244,239),yellow=(255,251,239))
def one(p):
    n='' if p=='default' else '-'+p; R={}; P=flatc(pal(clean,p),0. if p in('default','white') else .85); b_=gf(P,(1.3,1.3,0)); hf=P-b_; t=.011; P=np.where((y>HY+12)[...,None],b_+np.sign(hf)*np.maximum(np.abs(hf)-t,0)*1.06,P)      # 只滤掉幅度很小的杂点，石子的边留着
    M=np.where((y>HY+12)[...,None],P,pal(mid,p))
    for k,(a,al) in dict(far=(pal(far,p),None),mid=(M,amid),near=(P,near_a)).items(): R[k]=webp(a,al,B[k],KB[k],fd+k+n+'.webp')
    q=Image.new('RGBA',(w,h)); [q.alpha_composite(R[k],(0,B[k][1])) for k in ('far','mid','near')]; q=np.array(q); d=np.abs(q[...,:3].astype(int)-(P*255+.5).astype(int)); print(p,'叠回去和整张差：平均 %.2f，最大不透明缺口 %d'%(d.mean(),255-q[...,3].min())); Image.fromarray(q[...,:3]).save(root+'/叠-%s.png'%p); return q
def story(p):
    a=pal(gf(clean,(1.1,1.1,0)),p); m=a.mean((0,1)); 
    if p=='white': a=.90-(.90-a)*.62; a=np.maximum(a,.58)      # 坑和石子的影子留住，字的对比仍够
    else: a=(a*.50+gf(a,(60,60,0))*.10); a=np.minimum(a,.30)
    a=flatc(a,0. if p in('default','white') else .85); webp(a,None,(0,0,w,h),118,fd+'story-%s.webp'%p); r=np.array(Image.open(fd+'story-%s.webp'%p).convert('RGB'))/255.; Yb=srgb2lin(r)@np.array([.2126,.7152,.0722]); Yi=float(srgb2lin(np.array(INK[p])/255.)@np.array([.2126,.7152,.0722])); e=np.max(Yb) if Yi>.5 else np.min(Yb); print('story',p,'最差一个像素的对比 %.1f'%((max(Yi,e)+.05)/(min(Yi,e)+.05)))
if what in('all','default'):
    q=one('default'); t=Image.fromarray(q[...,:3]).resize((24,round(24*h/w)),Image.LANCZOS); t.save(fd+'tiny.jpg',quality=70,optimize=True); print('tiny',os.path.getsize(fd+'tiny.jpg'))
    story('default')
    json.dump(dict(canvas=[w,h],scale='1 个 css 点 = %.4f 像素（屏宽 390 时）；画布上边对齐，左右各多 90 像素，屏底以下多 388 像素'%S,horizon=round(HY,1),layers={k:dict(file=k+'.webp',x=0,y=B[k][1],w=w,h=B[k][3]-B[k][1],shift=v) for k,v in dict(far=4,mid=8,near=12).items()},order=['far','mid','near'],light=dict(from_='左，略偏前',azimuth=16,elevation=18,dir=[round(float(v),3) for v in (np.cos(np.radians(16))*np.cos(np.radians(18)),np.sin(np.radians(16))*np.cos(np.radians(18)),-np.sin(np.radians(18)))],axes='光走的方向：x 右，y 往远处，z 上',color='#CCE3FF',shadow='往右、略往远处；长度按骰子高的 1.5 倍画，越远越淡越虚'),light_white=dict(azimuth=16,elevation=40,color='#CCE3FF',shadow='白色那种太阳高，影子短，约骰子高的 0.6 倍，灰 #6A6C70 左右、边清楚'),palettes=['default','white','red','blue','yellow'],naming='<层>-<配色>.webp，default 不带后缀；story-<配色>.webp'),open(fd+'scene.json','w'),ensure_ascii=False,indent=1)
if what in('all','其余'):
    [one(p) for p in ('red','blue','yellow')]; [story(p) for p in ('red','blue','yellow')]
if what=='white': KB.update(far=20,mid=88,near=150); one('white'); story('white')
