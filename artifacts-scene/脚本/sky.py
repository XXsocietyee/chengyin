# 天：自己算的低云。一层有厚度的云，逐条光线走进去累加，远处被雾吃掉，云缝里漏一点橙光。
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
rng=np.random.default_rng(7); N=96
def tile(s):
    a=rng.standard_normal((N,N,N)); a=gaussian_filter(a,s,mode='wrap'); return ((a-a.mean())/a.std()).astype('f4')
T=[tile(3.2),tile(3.2),tile(3.0)]
def n3(p,k): return map_coordinates(T[k],[(p[...,i]*8)%N for i in range(3)],order=1,mode='grid-wrap')
def fbm(p,oc=5):
    v=0;a=1.;s=0
    for i in range(oc): v=v+a*n3(p*(2.03**i)+i*3.7,i%3); s+=a*a; a*=.52
    return v/np.sqrt(s)
AZ=np.radians(11); GL=np.array([np.sin(AZ),np.cos(AZ)])       # 云缝在正前偏右 11 度
def sky(D,steps=44):
    D=D/np.linalg.norm(D,axis=-1,keepdims=True); el=np.maximum(D[...,2],0.004); az=np.arctan2(D[...,0],D[...,1])
    B,TH=1.0,.55; t0=B/el; dt=TH/np.maximum(el,.05)/steps
    trans=np.ones(el.shape,'f4'); L=np.zeros(el.shape,'f4'); W=np.zeros(el.shape,'f4')
    for i in range(steps):
        t=t0+dt*(i+.5); P=D*t[...,None]; P=P*np.array([.55,.40,1.3]); h=(i+.5)/steps
        w=fbm(P*.5+11,2)*.35; d=fbm(P+w[...,None],6)
        dens=np.clip(d*.75+.55-1.3*h*(h>.0)*.35-(1-h)**6*1.0,0,2.2)
        ds=dens*TH/steps*7.5; a=1-np.exp(-ds)
        lit=.16+.95*h**1.6                                      # 越往上越亮：天光从云顶透下来
        L+=trans*a*lit; W+=trans*a*np.clip(1.1-dens,0,1); trans*=np.exp(-ds)
    v=L+trans*1.05
    cold=np.stack([.050+.105*v,.064+.128*v,.088+.158*v],-1)*.92
    # 远处的雾
    deg=np.degrees(np.arcsin(np.clip(D[...,2],-1,1))); f=np.exp(-np.maximum(deg,0)/3.6)[...,None]
    haze=np.array([.085,.104,.130]); c=cold*(1-f)+haze*f
    # 云缝里的橙光：贴着地平线，压得很扁，被云的厚薄打断
    da=np.degrees(np.arctan2(np.sin(az-AZ),np.cos(az-AZ)))
    g=np.exp(-(da/15)**2)*np.exp(-((deg-1.9)/2.1)**2); g2=np.exp(-(da/26)**2)*np.exp(-(np.maximum(deg,0)/7.5)**1.4)
    br=np.clip(.25+.95*W+.6*trans,0,1.4)
    c=c+g[...,None]*br[...,None]*np.array([.98,.40,.115])*.85+g2[...,None]*np.array([.30,.125,.045])*.32
    # 头顶和身后：普通阴天，柔一点
    return np.where(D[...,2:3]<0,haze*.35,c).astype('f4')
if __name__=='__main__':
    import sys,cv2,os; S=sys.argv[1]; q=int(sys.argv[2]) if len(sys.argv)>2 else 2
    F=float(sys.argv[3]) if len(sys.argv)>3 else 619.4325; HOR=251.7; k=3.1282/q
    w,h=int(1400/q),int((HOR+8)*k)
    x=((np.arange(w)+.5)/k-447.54/2); y=HOR-(np.arange(h)+.5)/k; X,Y=np.meshgrid(x,y)
    I=sky(np.stack([X,np.full_like(X,F),Y],-1)); np.save(S+'/sky_calc.npy',I)
    W2=1536; a=(np.arange(W2)+.5)/W2*2*np.pi-np.pi; e=np.pi/2-(np.arange(W2//2)+.5)/(W2//2)*np.pi
    A,E=np.meshgrid(a,e); D=np.stack([np.sin(A)*np.cos(E),np.cos(A)*np.cos(E),np.sin(E)],-1); Q=sky(D,24); np.save(S+'/env_calc.npy',Q)
    f=lambda v:(np.clip(v*1.5/(1+v*.5),0,1)**(1/2.2)*255)[...,::-1]
    cv2.imwrite(S+'/sky.jpg',cv2.resize(f(I),(700,int(700*h/w)))); cv2.imwrite(S+'/env.jpg',f(Q)); print(I.mean((0,1)),I.max())
