"""算地面起伏、石子位置，存成 npz。起伏全是真几何：网格按屏幕疏密铺，近处一格约 1.3 像素。"""
import sys,numpy as np
from cam import *
M=__name__=='__main__'; out=sys.argv[1] if M else ''; Q=float(sys.argv[2]) if M and len(sys.argv)>2 else 1.   # Q=1 大图，.4 小图
rng=np.random.default_rng(7)
def hsh(ix,iy,s):
    a=(ix.astype(np.int64)*374761393+iy.astype(np.int64)*668265263+s*982451653)&0xffffffff
    a=((a^(a>>13))*1274126177)&0xffffffff; a=(a^(a>>16))*2246822519&0xffffffff
    return ((a^(a>>13))&0xffffff)/0xffffff
def vn(x,y,s):
    ix=np.floor(x);iy=np.floor(y);fx=x-ix;fy=y-iy;ix=ix.astype(np.int64);iy=iy.astype(np.int64)
    u=fx*fx*fx*(fx*(fx*6-15)+10);v=fy*fy*fy*(fy*(fy*6-15)+10)
    a=hsh(ix,iy,s);b=hsh(ix+1,iy,s);c=hsh(ix,iy+1,s);d=hsh(ix+1,iy+1,s)
    return ((a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v)*2-1
def rot(x,y,a): c,s=np.cos(a),np.sin(a); return x*c-y*s,x*s+y*c
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def flat(x,d):   # 三个落点附近压平
    k=np.ones_like(x)
    for (cx,cd),r in ((PET,5.),(RIV,3.6),(DIE,2.8)): k*=1-.88*np.exp(-(((x-cx)**2+(d-cd)**2)/(r*r))**1.5)
    return k
# 坑：小的多大的少。近处手摆几个，构图用
cr=[(-4.6,21.5,1.5,.9),(4.6,18.6,.95,.9),(-3.1,12.2,.5,.7),(9.6,46,3.6,.8),(-14,54,6.2,.9),(5,74,8.5,.9),(-30,96,13,1),(38,120,17,1),(-6,150,16,.9),(60,210,30,1),(-75,230,34,1)]
for r0,n in ((.22,170),(.45,70),(1.,45),(2.2,40)):
    for _ in range(n):
        d=8+np.sqrt(rng.random())*(70 if r0<1 else 190); x=(rng.random()-.5)*d*.95; r=r0*(1+rng.random()**2)
        if min(np.hypot(x-p[0],d-p[1])-q for p,q in ((PET,4.5),(RIV,3.2),(DIE,2.4)))>r*1.4: cr.append((x,d,r,.35+.6*rng.random()))
GAP=lambda d:np.minimum(d*d*.55/(EYE*F*S)/1.,d*.0065)   # 一行网格在地上有多深；比它细的起伏不算，免得坑壁起竖纹、影子起锯齿
def craters(x,d,lo):
    h=np.zeros_like(x)
    for i,(cx,cd,r,k) in enumerate(cr):
        if r<6*GAP(cd): continue
        m=(np.abs(x-cx)<2.4*r)&(np.abs(d-cd)<2.4*r)
        if not m.any(): continue
        X=x[m]-cx;D=d[m]-cd; a=np.arctan2(D,X); q=np.hypot(X,D)/r*(1+.07*np.sin(a*2+i)+.05*np.sin(a*3+i*2.3)+.03*np.sin(a*7+i))
        bowl=np.where(q<1,-(1-q**2.4),0)*.24; rim=.075*np.exp(-((q-1.02)/.2)**2)+.03*np.exp(-np.maximum(q-1,0)*2.6)*(q>1)
        h[m]+=r*k*(bowl+rim)*(1 if r<5 else .62)
    return h
def height(x,d,fine=None):
    f=flat(x,d); h=np.zeros_like(x)
    for i,(L,a) in enumerate(((55,.95),(23,.42),(9.5,.17),(4.1,.085),(1.9,.05))):
        X,Y=rot(x,d,.7+i*1.3); w=ss(12,60,d) if L>20 else f if L>3 else (.35+.65*f)
        n=vn(X/L+3.1*i,Y/L,i); h+=a*w*(n if i%2 else 1-2*np.abs(n))
    h+=craters(x,d,0)*(.25+.75*f)
    if fine is not None:      # 细砂：一直细到两个像素，太细的不算，远处自然变软
        L=.9
        for i in range(9):
            X,Y=rot(x,d,.4+i*1.9); w=ss(1.8,3.6,L/np.maximum(fine,GAP(d)*1.1)); patch=.55+.45*vn(x/(L*9)+i,d/(L*9),40+i)
            if (w>0).any(): n=vn(X/L,Y/L,20+i); h+=L*.044*w*patch*(n if i%2 else (1-2*np.abs(n)))
            L*=.55
    # 远处慢慢抬到视高，地平线正好落在原来那条线上；再按横向弯下去，就是小星球那一点弧
    far=ss(60,520,d); h=h*(1-.35*far)+far*(EYE-.35)
    th=x/d*F; h-=(7.5*(th/223)**2)*d/F*ss(40,520,d)
    return h
if __name__=='__main__':
    sx=np.arange(-40,OW+41,1.35/Q); y0=2.2; ys=[]; y=y0   # y：地平线往下几个输出像素
    ymax=OH-HOR*S+70
    while y<ymax: ys.append(y); y+=min((.55 if y<560 else min(1.3,.55+(y-560)*.002))/Q,y*.0065)
    d=(EYE*F*S/np.array(ys))[::-1]; d=np.concatenate([d[d<520],[520.,560,620]])
    x=((sx/S-MX-W/2)/F)[None,:]*d[:,None]; D=np.repeat(d[:,None],len(sx),1); fine=D/(F*S)/Q
    h=height(x,D,fine); ny,nx=h.shape; h[-2]-=8; h[-1]-=40
    co=np.stack([x,D,h],-1).reshape(-1,3).astype(np.float32); print('网格',ny,nx,ny*nx)
    # 石子：真实大小分布，屏幕上不到 1.5 像素的不放
    P=[];R=[]; s=.0095
    while s<.42:
        dm=min(170,s*F*S*Q/1.35); s2=s*1.5
        if dm>8.2:
            area=.40*(dm*dm-64); cov=.36 if s<.02 else .20 if s<.03 else .085 if s<.08 else .028 if s<.16 else .008
            n=int(min(900000,cov*area/(.8*(s*1.22)**2))); dd=np.sqrt(64+rng.random(n)*(dm*dm-64)); xx=(rng.random(n)-.5)*.80*dd; ss_=s*(1.5**rng.random(n))
            # 成片：有的地方密，有的地方只剩细砂
            c=vn(xx/3.1,dd/3.1,70)+.6*vn(xx/1.1+9,dd/1.1,71); keep=rng.random(n)<np.where(ss_<.03,np.clip(.6+.7*c,.35,1),np.clip(.42+.95*c,.05,1))*(1-.75*(ss_>.03)*np.exp(-(((xx-DIE[0])**2+(dd-DIE[1]+.4)**2)/9.)))
            if s>.05: keep&=flat(xx,dd)>.45+.4*(s>.12)
            P.append(np.stack([xx,dd],-1)[keep]);R.append(ss_[keep])
        s=s2
    big=[(-5.1,17.2,.62),(-5.9,19.4,.34),(4.35,14.6,.40),(5.2,16.2,.7),(5.9,15.7,.28),(-3.7,11.4,.24),(-9.5,34,1.05),(-11,36.5,.6),(-8.6,31.8,.4),(12.2,43,1.3),(13.8,41,.7),(-19,62,2.),(-22,66,1.2),(20,72,2.1),(9,60,.9),(1.5,58,.6),(34,108,3.),(-44,125,3.6),(8,120,2.),(-14,100,1.7)]
    P.append(np.array([b[:2] for b in big]));R.append(np.array([b[2] for b in big])); nb=len(big)
    P=np.concatenate(P);R=np.concatenate(R).astype(np.float32); z=height(P[:,0],P[:,1],None); sink=np.where(R>.2,.22,.12)*R
    n=len(R); print('石子',n)
    rot_=rng.random((n,3))*6.283; rot_[:,:2]=np.where(R[:,None]>.2,rot_[:,:2]*.08,rot_[:,:2])
    sc=R[:,None]*(.75+.5*rng.random((n,3)))*.5; sc[:,2]*=.8
    np.savez(out,co=co,nx=nx,ny=ny,p=np.concatenate([P,(z+sc[:,2]-sink)[:,None]],1).astype(np.float32),rot=rot_.astype(np.float32),sc=sc.astype(np.float32),idx=rng.integers(0,28,n).astype(np.int32),tone=rng.random(n).astype(np.float32))
