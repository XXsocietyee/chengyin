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
TXT=lambda x,d:np.exp(-(np.abs((x*F/d)/170)**4+np.abs((d-9.7)/1.75)**4))   # 字底下那块：压平、少石头
LFT=lambda x,d:np.exp(-(((x+4.7)/2.3)**2+((d-20.5)/3.6)**2)**2)             # 近骰子左边那块：只留细砂
# 坑：小的多大的少。近处手摆几个，构图用
cr=[(4.6,18.6,.95,.9),(5.6,24.5,1.1,.6),(9.6,46,3.6,.8),(-14,54,6.2,.9),(5,74,8.5,.9),(-30,96,13,1),(38,120,17,1),(-6,150,16,.9),(60,210,30,1),(-75,230,34,1)]
for r0,n in ((.22,170),(.45,70),(1.,45),(2.2,40)):
    for _ in range(n):
        d=8+np.sqrt(rng.random())*(70 if r0<1 else 190); x=(rng.random()-.5)*d*.95; r=r0*(1+rng.random()**2)
        if min(np.hypot(x-p[0],d-p[1])-q for p,q in ((PET,4.5),(RIV,3.2),(DIE,2.4)))>r*1.4 and max(TXT(x,d),LFT(x,d))<.15: cr.append((x,d,r,.35+.6*rng.random()))
GAP=lambda d:np.minimum(d*d*.55/(EYE*F*S)/1.,d*.0032)   # 一行网格在地上有多深；比它细的起伏不算，免得坑壁起竖纹、影子起锯齿
def craters(x,d,lo):
    h=np.zeros_like(x)
    for i,(cx,cd,r,k) in enumerate(cr):
        if r<6*GAP(cd): continue
        m=(np.abs(x-cx)<2.4*r)&(np.abs(d-cd)<2.4*r)
        if not m.any(): continue
        X=x[m]-cx;D=d[m]-cd; a=np.arctan2(D,X); ca,sa=np.cos(a),np.sin(a); q=np.hypot(X,D)/r*(1+.16*vn(ca*1.1+i*3.7,sa*1.1+i,30)+.07*vn(ca*2.9+i,sa*2.9+i*1.9,31)+.05*vn(X/r*4+i,D/r*4,32))
        bowl=np.where(q<1,-(1-q**2.4),0)*.24; rim=.075*np.exp(-((q-1.02)/.2)**2)+.03*np.exp(-np.maximum(q-1,0)*2.6)*ss(.72,1.12,q)
        h[m]+=r*k*(bowl+rim)*(1 if r<5 else .62)
    return h
# 扫描材质：真高低。(文件, 一张铺多宽, 转角, 挪, 高低倍数)
SC={'gravel':(5.5,.62,3.3,.105),'gravelly_sand':(9.5,-1.05,7.1,.34),'sand_03':(15.,2.2,1.7,.20)}; PY={}
def uv(n,x,d): t,a,o,_=SC[n]; X,Y=rot(x,d,a); return X/t+o,Y/t+o*.37
def scan(n,x,d,foot):     # foot：每一行地上多大一格；按它取对应的缩小层，远处自然变软
    if n not in PY:
        import os; v=np.load(os.environ['MAT']+'/'+n+'.npy').astype(np.float32); lo_,hi=np.percentile(v,[.05,99.95]); v=np.clip(v,lo_,hi); v=v-v.mean(); P=[v]
        while len(v)>8: v=(v[::2,::2]+v[1::2,::2]+v[::2,1::2]+v[1::2,1::2])/4; P.append(v)
        PY[n]=P
    t,_,_,k=SC[n]; U,V=uv(n,x,d); lev=np.clip(np.log2(np.maximum(foot*4096/t,1)),0,len(PY[n])-1.001); out=np.zeros(x.shape,np.float32)
    for L in range(int(lev.min()),int(lev.max())+2):
        w=np.clip(1-np.abs(lev-L),0,1); m=w>0
        if not m.any() or L>=len(PY[n]): continue
        T=PY[n][L]; N=len(T); a=(U[m]%1)*N-.5; b=((-V[m])%1)*N-.5; i=np.floor(a).astype(int); j=np.floor(b).astype(int); fa=a-i; fb=b-j; g=lambda q,p:T[q%N,p%N]
        out[m]+=w[m]*((g(j,i)*(1-fa)+g(j,i+1)*fa)*(1-fb)+(g(j+1,i)*(1-fa)+g(j+1,i+1)*fa)*fb)
    return out*k
def masks(x,d):          # 哪儿是碎石，哪儿是砂，哪儿掺小石子
    qx=x+1.3*vn(x/2.1,d/2.1,72)+.35*vn(x/.6,d/.6,74); qd=d+1.3*vn(x/2.1+7,d/2.1,73)+.35*vn(x/.6,d/.6+5,75)
    a=.8*vn(qx/7.7,qd/6.1,170)+.5*vn(qx/2.9,qd/2.6,171)+.22*vn(x/.5,d/.5,172); b=.8*vn(qx/6.3+4,qd/8.1,173)+.45*vn(qx/2.2,qd/2.7,174)
    a=a-.75*np.exp(-(((x-DIE[0])/3.6)**2+((d-DIE[1]+1.6)/3.4)**2)**1.5)-.35*np.exp(-((x-1.)/7)**2-((d-36)/6)**2)-.9*TXT(x,d)-.22*(1-ss(10,15,d))-.9*LFT(x,d); b=b+.5*TXT(x,d)+.4*LFT(x,d); g=ss(-.05,.30,a-.02); s=ss(-.15,.30,b-.05)
    U,V=uv('gravelly_sand',x,d); px_,py_=(U%1)*4096,((-V)%1)*4096                    # 那张扫描里有几根小树枝，星球上不该有：盖掉
    for cx,cy,r_ in ((680,150,190),(560,1640,200)): s=np.maximum(s,1-ss(r_,r_*1.5,np.hypot(px_-cx,py_-cy)))
    return g,s                # g：碎石占多少；s：剩下的里头平砂占多少
def height(x,d,fine=None):
    f=flat(x,d); h=np.zeros_like(x)
    for i,(L,a) in enumerate(((55,.95),(23,.42),(9.5,.15),(4.1,.05))):
        X,Y=rot(x,d,.7+i*1.3); w=ss(12,60,d) if L>20 else f if L>3 else (.35+.65*f)
        wx=.45*vn(X/L*.8+31,Y/L*.8,80+i); wy=.45*vn(X/L*.8,Y/L*.8+17,90+i); n=ss(4,9,L/GAP(d))*vn(X/L+3.1*i+wx,Y/L+wy,i)+.45*ss(4,9,L/2.1/GAP(d))*vn(X/L*2.1+wy,Y/L*2.1+wx,60+i); h+=a*w*n*.85
    h+=craters(x,d,0)*(.25+.75*f)
    if fine is not None:
        foot=np.maximum(fine,GAP(d)*.7); G_,S_=masks(x,d); H=[scan(n,x,d,foot) for n in ('gravel','gravelly_sand','sand_03')]; calm=1-.45*TXT(x,d)-.2*LFT(x,d); h=h+calm*(G_*(H[0]+.02)+(1-G_)*((1-S_)*H[1]+S_*H[2]))
        h=h+scan('sand_03',x*.31+40,d*.31,foot*.31)*1.3*(.3+.7*f)*calm      # 同一张砂放大三倍多当脚印大小的起伏
    # 远处慢慢抬到视高，地平线正好落在原来那条线上；再按横向弯下去，就是小星球那一点弧
    far=ss(60,520,d); h=h*(1-.35*far)+far*(EYE-.35)
    th=x/d*F; h-=(7.5*(th/223)**2)*d/F*ss(40,520,d)
    return h
if __name__=='__main__':
    sx=np.arange(-40,OW+41,1.0/Q); y0=2.2; ys=[]; y=y0   # y：地平线往下几个输出像素
    ymax=OH-HOR*S+70
    while y<ymax: ys.append(y); y+=min((.55 if y<560 else min(1.3,.55+(y-560)*.002))/Q,y*.0032)
    d=(EYE*F*S/np.array(ys))[::-1]; d=np.concatenate([d[d<520],[520.,560,620]])
    x=((sx/S-MX-W/2)/F)[None,:]*d[:,None]; D=np.repeat(d[:,None],len(sx),1); fine=D/(F*S)/Q
    h=height(x,D,fine); G_,S_=masks(x,D); ny,nx=h.shape; h[-2]-=8; h[-1]-=40
    co=np.stack([x,D,h],-1).reshape(-1,3).astype(np.float32); print('网格',ny,nx,ny*nx)
    # 石子：真实大小分布，屏幕上不到 1.5 像素的不放
    P=[];R=[]; s=.0095
    while s<1.9:
        dm=min(430,s*F*S*Q/1.35); s2=s*1.5
        if dm>8.2:
            area=.40*(dm*dm-64); cov=.07 if s<.03 else .05 if s<.08 else .028 if s<.16 else .008 if s<.45 else .005
            n=int(min(900000,cov*area/(.8*(s*1.22)**2))); dd=np.sqrt(64+rng.random(n)*(dm*dm-64)); xx=(rng.random(n)-.5)*.80*dd; ss_=s*(1.5**rng.random(n))
            # 成片：有的地方密，有的地方只剩细砂
            qx=xx+1.6*vn(xx/2.3,dd/2.3,72)+.5*vn(xx/.7,dd/.7,74); qd=dd+1.6*vn(xx/2.3+7,dd/2.3,73)+.5*vn(xx/.7,dd/.7+5,75); c=.75*vn(qx/7.3,qd/5.1,70)+.45*vn(qx/2.6+9,qd/2.2,71)+.3*vn(xx/.9,dd/.9,76)+.2*vn(xx/.33,dd/.33,77); keep=rng.random(n)<np.where(ss_<.03,np.clip(.62+.55*c,.3,1),np.clip(.42+.75*c,.07,1))*(1-.75*(ss_>.03)*np.exp(-(((xx-DIE[0])**2+(dd-DIE[1]+.4)**2)/9.)))
            if s>.05: keep&=flat(xx,dd)>.45+.4*(s>.12)
            if s>.42: keep&=(dd>42)&(rng.random(n)<ss(40,120,dd))
            keep&=rng.random(n)>np.clip(.88*TXT(xx,dd)+(.9 if s>.03 else .5)*LFT(xx,dd),0,1)
            P.append(np.stack([xx,dd],-1)[keep]);R.append(ss_[keep])
        s=s2
    big=[(4.35,14.6,.40),(5.2,16.2,.7),(5.9,15.7,.28),(-9.5,34,1.05),(-11,36.5,.6),(-8.6,31.8,.4),(12.2,43,1.3),(13.8,41,.7),(-19,62,2.),(-22,66,1.2),(20,72,2.1),(9,60,.9),(1.5,58,.6),(34,108,3.),(-44,125,3.6),(8,120,2.),(-14,100,1.7)]
    P.append(np.array([b[:2] for b in big]));R.append(np.array([b[2] for b in big])); nb=len(big)
    P=np.concatenate(P);R=np.concatenate(R).astype(np.float32); z=height(P[:,0],P[:,1],None); sink=np.where(R>.2,.22,.12)*R
    n=len(R); print('石子',n)
    rot_=rng.random((n,3))*6.283; rot_[:,:2]=np.where(R[:,None]>.2,rot_[:,:2]*.08,rot_[:,:2])
    sc=R[:,None]*(.75+.5*rng.random((n,3)))*.5; sc[:,2]*=.8
    np.savez(out,mg=G_.astype(np.float32).ravel(),ms=S_.astype(np.float32).ravel(),co=co,nx=nx,ny=ny,p=np.concatenate([P,(z+sc[:,2]-sink)[:,None]],1).astype(np.float32),rot=rot_.astype(np.float32),sc=sc.astype(np.float32),idx=rng.integers(0,28,n).astype(np.int32),tone=rng.random(n).astype(np.float32))
