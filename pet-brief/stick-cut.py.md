# 用现成的宠物图做贴纸：模切白边 + 亮面 + 一角卷起。python3 cut.py
from PIL import Image, ImageFilter, ImageDraw; import numpy as np
Z=1120
def blur(a,r): return np.asarray(Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(r)),float)/255
def grow(m,r):
    im=Image.fromarray((m*255).astype('uint8'))
    while r>0: k=min(r,6); im=im.filter(ImageFilter.MaxFilter(2*k+1)); r-=k
    return np.asarray(im,float)/255
def shrink(m,r): return 1-grow(1-m,r)
def fill(m):   # 里面的洞都填上：真贴纸只有一条外圈
    im=Image.fromarray((m*255).astype('uint8')); ImageDraw.floodfill(im,(0,0),128); return (np.asarray(im)!=128).astype(float)
def ss(a,b,x): x=np.clip((x-a)/(b-a),0,1); return x*x*(3-2*x)
def die(rgba,edge=24):
    a=rgba[:,:,3]; m=(blur(a,3)>.42).astype(float); m=shrink(grow(m,30),30); m=grow(m,edge); m=(blur(m,11)>.5).astype(float); m=shrink(grow(m,22),22); m=(blur(m,9)>.5).astype(float); m=fill(m)
    return ss(.32,.68,blur(m,1.6)), m
def flat(rgba):
    """平的贴纸：白底 + 宠物 + 亮面。返回 预乘前的 RGBA"""
    al,m=die(rgba); a=rgba[:,:,3:4]; paper=np.full(rgba.shape[:2]+(3,),.985); y,x=np.mgrid[0:Z,0:Z]/Z
    con=blur(np.roll(np.roll(rgba[:,:,3],7,0),4,1),7)[:,:,None]*.13; paper=paper*(1-con*np.array([.55,.7,.9])*1.2)          # 图压在白边上那一点点影
    c=paper*(1-a)+rgba[:,:,:3]*a
    ins=blur(m,5); bev=ss(.5,.98,ins)[:,:,None]; gy,gx=np.gradient(blur(m,4)); lit=np.clip((-gx*.6-gy*.8)*-1,-.06,.06)*3.2; c=c+lit[:,:,None]*.8          # 模切边的厚度：迎光亮，背光暗
    t=x*.62+y*1.0; g=(np.exp(-((t-.52)/.085)**2)*.17+np.exp(-((t-.68)/.022)**2)*.10)*ss(.55,1,blur(m,14)); c=1-(1-np.clip(c,0,1))*(1-g[:,:,None]); c=c*(1-.035*ss(.7,1.5,t))[:,:,None]    # 塑料膜反光，斜着一宽一窄
    return np.dstack([np.clip(c,0,1),al])
def samp(img,X,Y):
    X=np.clip(X,0,Z-1.001); Y=np.clip(Y,0,Z-1.001); i=X.astype(int); j=Y.astype(int); u=(X-i)[...,None]; v=(Y-j)[...,None]
    return (img[j,i]*(1-u)+img[j,i+1]*u)*(1-v)+(img[j+1,i]*(1-u)+img[j+1,i+1]*u)*v
def peel(f,ang=48,deep=120,r=44):
    """卷角：沿 ang 方向最外面 deep 像素绕半径 r 的圆柱卷起来；卷过顶的地方看见的是背面"""
    n=np.array([np.cos(np.radians(ang)),np.sin(np.radians(ang))]); y,x=np.mgrid[0:Z,0:Z].astype(float); s=x*n[0]+y*n[1]; s0=s[f[:,:,3]>.5].max()-deep; u=s-s0
    pm=f.copy(); pm[:,:,:3]*=pm[:,:,3:4]; at=lambda d:samp(pm,x+(d-u)*n[0],y+(d-u)*n[1]); out=np.where((u<=0)[...,None],pm,0)
    k=np.clip(u/r,0,1); th=np.arcsin(k); up=(u>0)&(u<r); F=at(r*th); F[:,:,:3]*=(1-.34*k**2+.10*np.exp(-((k-.45)/.16)**2))[...,None]; out=np.where(up[...,None],F,out)
    # 背面：圆柱过顶以后；再往回是平的背面
    B=np.where((u>=0)[...,None],at(r*(np.pi-th)),at(np.pi*r-u)); w=np.where(u>=0,k,0); ba=B[:,:,3]*(u<r)*((np.pi*r-np.minimum(u,0))<=deep+2+0*u) if False else B[:,:,3]*(u<r)
    back=np.array([.965,.962,.955])*(1-.20*w**1.6+0*u)[...,None]*(1-.10*np.exp(-((np.minimum(u,0)+0)/18.)**2)*(u<0))[...,None]
    sh=blur(np.roll(np.roll(ba,9,0),-3,1),10)*.34*(out[:,:,3]>0)*(u<r*.8); out[:,:,:3]*=(1-sh)[...,None]                       # 翘起来的角落在自己身上的影
    o=np.dstack([back*ba[...,None],ba]); out=o+out*(1-ba[...,None])
    lift=blur(np.roll(np.roll(np.where(u>-6,f[:,:,3],0)*0+np.where((u>-10)&(u<r*1.05),f[:,:,3],0),14,0),8,1),15)*.42; base=blur(np.roll(np.roll(np.where(u<=0,f[:,:,3],0),5,0),2,1),6)*.26   # 落在纸上的影：贴着的地方薄，翘的地方厚而散
    d=np.clip(np.maximum(lift,base),0,.5); A=out[:,:,3]+d*(1-out[:,:,3]); return np.dstack([out[:,:,:3]/np.maximum(A,1e-4)[...,None],A])
def save(o,p,h=None,box=None):
    im=Image.fromarray((np.clip(o,0,1)*255+.5).astype('uint8'),'RGBA'); im=im.crop(box) if box else im
    im=im.resize((round(im.width*h/im.height),h),Image.LANCZOS) if h else im; im.save(p,quality=90,method=6); return im
