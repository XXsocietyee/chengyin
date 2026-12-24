"""天：NASA/Goddard SVS Deep Star Maps 2020（8K 等距柱状）。python3 sky.py <出.npy> <缩放> <star.png> [预览亮度] [转角]
视角比地面宽一点（焦距除 WIDE），正好一个贴图像素对一个屏幕像素，不放大。云光和星分开：云光去掉星点，亮星按原来的位置、颜色、亮度重新点清楚。"""
import sys,numpy as np; from cam import *; from PIL import Image; from scipy.ndimage import map_coordinates as mc,median_filter,gaussian_filter as gf,maximum_filter,uniform_filter
Image.MAX_IMAGE_PIXELS=None; out=sys.argv[1]; q=float(sys.argv[2]); WIDE=1.5; roll=np.radians(float(sys.argv[5]) if len(sys.argv)>5 else 100)
C0=(1226/1600,532/800); AT=(.80,.44)       # 图上银河中心在哪；放到画面哪里（千像素）
m=(np.array(Image.open(sys.argv[3]).convert('RGB'),np.float32)/255)**2.2; mh,mw=m.shape[:2]
h=int(HOR*S+60); w=OW; y,x=np.mgrid[:h,:w].astype(np.float64); f=F*S/WIDE; u=(x-AT[0]*1000)/f; v=-(y-AT[1]*1000)/f; c,s=np.cos(roll),np.sin(roll); u,v=u*c-v*s,u*s+v*c
lo,la=C0[0]*2*np.pi,(.5-C0[1])*np.pi; fw=np.array([np.cos(la)*np.cos(lo),np.cos(la)*np.sin(lo),np.sin(la)]); rt=np.array([-np.sin(lo),np.cos(lo),0]); up=np.array([-np.sin(la)*np.cos(lo),-np.sin(la)*np.sin(lo),np.cos(la)])
d=fw+u[...,None]*rt+v[...,None]*up; d/=np.linalg.norm(d,axis=-1,keepdims=True); X=(np.arctan2(d[...,1],d[...,0])%(2*np.pi))/(2*np.pi)*mw-.5; Y=(.5-np.arcsin(d[...,2])/np.pi)*mh-.5
a=np.stack([mc(m[...,i],[Y,X],order=1,mode='wrap') for i in range(3)],-1).astype(np.float32); print('一个屏幕像素对几个贴图像素 %.2f'%np.hypot(np.diff(X[h//2]),np.diff(Y[h//2]))[600:900].mean())
dif=np.stack([gf(median_filter(np.minimum(a[...,i],np.percentile(a[...,i],99.5)),7),.9) for i in range(3)],-1); fine=np.stack([gf(np.clip(a[...,i]-dif[...,i],-.004,.010),.6) for i in range(3)],-1)
# 颜色压到冷灰蓝，留一点暖；对比拉开，暗带看得清
Yl=dif.mean(-1,keepdims=True); col=dif/np.maximum(Yl,1e-5); col=np.clip(1+(col-1)*.5,0,3)*np.array([.82,.97,1.26]); L=Yl/np.percentile(Yl,99); L=np.clip(L-.03,0,None)**1.18
img=col*L*.108+np.maximum(fine-.0007,0)*1.2*np.array([.9,1,1.15])
r=np.maximum(a-dif,0); g=r.mean(-1); pk=(g==maximum_filter(g,7))&(g>.05); fl=np.stack([uniform_filter(r[...,i],5)*25 for i in range(3)],-1)[pk]; yy,xx=np.nonzero(pk); t=fl.mean(-1); k=np.argsort(-t)[:70]; print('星',len(t),'留',len(k)); P=np.zeros_like(img); B=np.zeros_like(img)
for j,i in enumerate(k):
    cc=fl[i]/max(t[i],1e-6); cc=np.clip(1+(cc-1)*1.3,.4,1.8); e=(max(12,(t[i]/t[k[0]])**1.2*120) if j<12 else min(.55,.18+(t[i]/t[k[12]])*.35)); (B if j<9 else P)[yy[i],xx[i]]+=cc*e
img=img+gf(P,(1.,1.,0))+gf(B,(1.35,1.35,0))*.8+gf(B,(3.6,3.6,0))*.15+gf(B,(15,15,0))*.05
if q!=1: img=np.stack([np.array(Image.fromarray(img[...,i].astype(np.float32)).resize((int(w*q),int(h*q)),Image.BOX)) for i in range(3)],-1)
np.save(out,img.astype(np.float32))
if len(sys.argv)>4:
    a=img*float(sys.argv[4]); a=a*(1+a/9)/(1+a); Image.fromarray((np.clip(a,0,1)**(1/2.2)*255).astype(np.uint8)).save(out+'.png')
