# 洗片：加雾、接天、曲线、一点颗粒。 python grade.py <目录> <exr名> <出图名>
import sys,cv2,numpy as np,OpenEXR
from scipy.ndimage import gaussian_filter as gf
def load(S,n):
    ch=OpenEXR.File(f'{S}/{n}.exr',separate_channels=True).channels(); g=lambda e:[v.pixels for k,v in ch.items() if k.endswith(e)][0]
    return np.stack([g('Combined.'+c) for c in 'RGBA'],-1)
def _p(ex,sky,gnd,sat=1.,lift=(0,0,0),hi=(1,1,1),fogk=0.,fogc=(0,0,0)):
    # 五种天色：天和地各一套冷暖，亮处另染一层；fog 是整张蒙的一层雾，近处薄远处厚
    def f(I,y):
        t=np.clip((y-225)/60,0,1)[:,None,None]; c=np.array(sky)*(1-t)+np.array(gnd)*t; L=(I*[.2126,.7152,.0722]).sum(-1,keepdims=True); I=L+(I-L)*sat; h=np.clip(L/.35,0,1); I=I*ex*c*(1-h+h*np.array(hi))+np.array(lift)
        if fogk: k=fogk*np.exp(-np.abs(y-252)/np.where(y<252,260,150))[:,None,None]; I=I*(1-k)+np.array(fogc)*k
        return I
    return f
PAL=dict(default=lambda I,y:I,
 red=_p(1.45,(1.22,.86,.84),(1.10,.95,.92),1.25,hi=(1.18,.92,.74)),
 yellow=_p(1.75,(.92,1.02,1.16),(1.12,1.0,.80),1.12,hi=(1.25,1.06,.72)),
 blue=_p(1.7,(.80,1.0,1.26),(.82,1.0,1.24),.55,hi=(.86,1.0,1.2)),
 white=_p(1.9,(1.0,1.03,1.04),(1.0,1.02,1.02),.35,lift=(.010,.011,.012),fogk=.55,fogc=(.40,.42,.43)))
def develop(S,n,grain=True,pal='default',amp=.0085):
    a=load(S,n); h,w=a.shape[:2]; q=1400/w; k=3.1282/q; sky=np.load(S+'/sky_cam.npy'); sh=int(round((251.7+8)*k)); sky=cv2.resize(sky.astype('f4'),(w,sh),interpolation=cv2.INTER_CUBIC)
    y=(np.arange(h)+.5)/k; x=((np.arange(w)+.5)/k-447.54/2); hz=sky[max(0,int(249*k)-max(1,int(2*k))):int(249*k)].mean(0); hz=gf(hz,(w*.05,0))   # 地平线上的天色，横着匀开，当雾的颜色
    bg=np.empty((h,w,3),'f4'); bg[:]=hz[None]; r=int(246*k); bg[:r]=sky[:r]; t=np.clip((y[r:int(252*k)]-246)/5,0,1)[:,None,None]; bg[r:int(252*k)]=sky[r:int(252*k)]*(1-t)+hz[None]*t
    dd=9.6*619.4325/np.maximum(y-251.7,.12)[:,None]*np.ones((1,w)); fog=1-np.exp(-(np.maximum(dd-30,0)/170)**1.15); fog=fog[...,None]*.97
    al=np.clip(a[...,3:],0,1); I=a[...,:3]*1.0; I=I*(1-fog)+hz[None]*al*fog*.92; I=I+bg*(1-al)
    I=np.maximum(I,0); s=w/1400
    I=PAL[pal](I,y)
    b=sum(gf(np.minimum(I,3),(r_*s,r_*s,0))*c for r_,c in((6,.5),(26,.3),(90,.2))); I=I*.93+b*.07                   # 镜头里的一点散光
    # 上半屏压暗，字才看得清
    v=np.clip((y-20)/230,0,1)[:,None,None]; lo=np.clip((y-430)/330,0,1)[:,None,None]; I*=.50+.36*v**1.5+.42*lo
    ex=1.55; I*=ex; I=I*(1+I/9)/(1+I*.62); L=(I*[.2126,.7152,.0722]).sum(-1,keepdims=True); I=L+(I-L)*1.02
    o=np.where(I<=.0031308,I*12.92,1.055*np.maximum(I,1e-6)**(1/2.4)-.055); o=np.clip(o,0,1); o=o*.985+.18*(o-.35)*o*(1-o)
    if grain: rng=np.random.default_rng(3); g=gf(rng.standard_normal((h,w)),.6*max(s,.4)); g/=g.std(); o=o+g[...,None]*amp*(1-.5*o)
    return np.clip(o,0,1)
if __name__=='__main__':
    S,n,out=sys.argv[1:4]; o=develop(S,n); cv2.imwrite(S+'/'+out,(o[...,::-1]*255).round(),[1,92])
