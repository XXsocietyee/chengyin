"""天：程序算的银河、暗带、星云和星（等 NASA 星图到了换掉）。线性，存 npy。python3 sky.py <出> <缩放>"""
import sys,numpy as np; from cam import *; from ground import vn,ss; from scipy.ndimage import gaussian_filter as gf
out=sys.argv[1]; q=float(sys.argv[2]); h=int((HOR*S+60)*q); w=int(OW*q); rng=np.random.default_rng(21)
y,x=np.mgrid[:h,:w].astype(np.float32); x=x/q/1000; y=y/q/1000         # 单位：千像素
def fbm(x,y,s,o=8,r=.55,ridge=0):
    t=0;a=1;n=0
    for i in range(o):
        c,z=np.cos(i*1.1),np.sin(i*1.1); v=vn((x*c-y*z)*2.03**i+i*7.7,(x*z+y*c)*2.03**i+i*3.3,s+i); t=t+a*((1-2*np.abs(v)) if ridge else v); n+=a; a*=r
    return t/n
# 银河从左下的地平线斜着上到右上角
an=np.radians(-38); cx,cy=.78,.46; u=(x-cx)*np.cos(an)+(y-cy)*np.sin(an); v=-(x-cx)*np.sin(an)+(y-cy)*np.cos(an)
wx=fbm(x*2.2,y*2.2,100,7); wy=fbm(x*2.2+9,y*2.2+4,200,7); u1=u+.16*wx; v1=v+.13*wy
core=np.exp(-((u-.05)/.52)**2); wd=.115+.085*core; band=np.exp(-(np.abs(v1)/wd)**1.7)*(.35+.9*core)
cloud=np.clip(.55+1.15*fbm(u1*3.2,v1*5.5,300,9,.58),0,None)**1.7
# 暗带：沿银河拉长的尘，边上有絮
r1=fbm(u1*2.6+wx*.5,v1*7.5+wy*.6,400,9,.56,1); lane=np.exp(-((v1+.018+.05*fbm(u*3,v*0+1,470,4))/(.030+.035*core))**2); lane=np.clip(lane*(.75+1.5*r1)+.8*np.clip(r1-.12,0,1)*band*1.6,0,2.2)
dust=np.exp(-2.6*lane[...,None]*np.array([.72,1.,1.32]))              # 尘挡蓝光多一点，边上就偏暖
mw=(band*cloud)[...,None]*np.array([.60,.66,.80])+ (band**2*core*cloud)[...,None]*np.array([.52,.40,.27])
# 两块看得清形状的星云：一块冷的大丝，一块很淡的暖
def neb(px,py,r,s,k,el):
    X,Y=(x-px)/r,(y-py)/r; a=fbm(X*.8+3,Y*.8,s,9); b=fbm(X*.8,Y*.8+5,s+50,9); X2,Y2=X+1.5*a,(Y+1.5*b)*el; g=np.exp(-(X2**2+Y2**2)*1.25)
    f=fbm(X*1.6+a*2.2,Y*1.6+b*2.2,s+90,10,.6,1); return g*(np.clip(.38+.95*f,0,None)**1.6)*k
n1=neb(1.04,.50,.27,600,1.15,1.3); n2=neb(.25,.30,.20,830,.30,.9)
img=.052*mw*dust+n1[...,None]*np.array([.030,.044,.066])*np.exp(-.9*lane[...,None])+n2[...,None]*np.array([.044,.028,.026])
img+=np.array([.0022,.0028,.0045])*(1+.5*wx[...,None])
# 星：认不出一颗颗的只让银河有砂感；认得出的少，有大有小
def temp(t): return np.stack([.75+.5*t,.86+.12*t,1.25-.62*t],-1)
def stars(n,f0,al,weight,cap):
    P=np.zeros((h,w,3)); X=rng.random(n)*(w-3)+1;Y=rng.random(n)*(h-3)+1; k=rng.random(n)<weight[Y.astype(int),X.astype(int)]; X,Y=X[k],Y[k]; fl=np.minimum(f0*(1-rng.random(len(X)))**(-1/al),cap)*q*q; c=temp(rng.beta(2,2.6,len(X)))*fl[:,None]; ix=X.astype(int);iy=Y.astype(int);a=X-ix;b=Y-iy
    for dx,dy,m in ((0,0,(1-a)*(1-b)),(1,0,a*(1-b)),(0,1,(1-a)*b),(1,1,a*b)): np.add.at(P,(iy+dy,ix+dx),c*m[:,None])
    return P
D=(band*np.clip(cloud,0,1.6)*dust[...,1]); D=D/D.max(); A=h*w/q/q
dim=stars(int(A*.16),.012,1.5,np.clip(D*1.3,0,1),.25); mid=stars(int(A*.00042),.6,1.0,np.clip(.2+D,0,1),9)
def psf(P,s): return gf(P,(s*q,s*q,0))
img+=psf(dim,1.05)+psf(mid,1.15)
big=np.zeros_like(img)
for sx,sy,m,t in ((1.205,.665,150,.12),(.115,.555,85,.75),(.62,.415,46,.3),(1.30,.44,60,.55),(.33,.21,40,.2),(.93,.30,55,.85),(1.02,.735,34,.4),(.735,.10,26,.5),(.05,.33,24,.3),(1.17,.255,22,.25)): big[int(sy*1000*q),int(sx*1000*q)]=temp(np.array(t))*m*q*q
img+=psf(big,1.35)*.80+psf(big,3.6)*.16+psf(big,15)*.05
# 光晕里不加十字；越靠地平线越淡，被薄尘吃掉
np.save(out,img.astype(np.float32))
if len(sys.argv)>3:
    from PIL import Image; a=img*float(sys.argv[3]); a=a*(1+a/9)/(1+a); Image.fromarray((np.clip(a,0,1)**(1/2.2)*255).astype(np.uint8)).save(out+'.png')
