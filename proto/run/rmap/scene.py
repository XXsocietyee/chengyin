"""真实地图 1/3：把街道、楼、水、绿地变成一座能打光的城。
python3 scene.py <数据.js> <键> <出.bin>。数据格式见 assets/rmap/demo.js；换一条路线只换数据。
楼用真轮廓、真高度，没有高度的按左邻右舍和占地估；路灯、店面、招牌、行道树、车都沿真街道放。"""
import sys,os,re,json,math,struct,numpy as np,cv2
src,key,out=sys.argv[1:4];MARK=os.path.splitext(src)[0]+'.marks.json';s=open(src).read();i=s.index('"%s"]='%key)+len(key)+4;d=json.JSONDecoder().raw_decode(s[i:].lstrip('='))[0]
rng=np.random.RandomState(7);o,q=d['o'],d['q'];R0=np.array(d['route'],float);lat0,lon0=R0[:,1].mean(),R0[:,0].mean()
y0=(R0[:,1].max()+R0[:,1].min())/2;x0=(R0[:,0].max()+R0[:,0].min())/2;x0,y0=d.get('c',(x0,y0));K=math.cos(math.radians(y0))*111320;N=110540   # 有 c 就用它当原点：改路线时楼和镜头不跟着挪
ll=lambda a:np.c_[(a[:,0]-x0)*K,(a[:,1]-y0)*N]
def P(a):a=np.array(a,float).reshape(-1,2).cumsum(0);return ll((a+o)/q)
bb=ll(np.array([d['bbox'][:2],d['bbox'][2:]],float));X0,Y0=np.floor(bb[0]);X1,Y1=np.ceil(bb[1])
G=.25;GW,GH=int((X1-X0)/G),int((Y1-Y0)/G);px=lambda p,g=G:np.round(np.c_[(p[:,0]-X0)/g,(p[:,1]-Y0)/g]*16).astype(np.int32)
fill=lambda im,p,v:cv2.fillPoly(im,[px(p)],int(v),cv2.LINE_8,4)
def line(im,p,v,w):cv2.polylines(im,[px(p)],False,int(v),max(1,int(round(w/G))),cv2.LINE_8,4)
names=d['names'];nm=lambda r:names[r[1]] if isinstance(r[1],int) and 0<=r[1]<len(names) else ''
GND,ASP,WAT,GRN,WHT,YEL,PRO,LAN=range(8)
mat=np.zeros((GH,GW),np.uint8);watm=np.zeros((GH,GW),np.uint8)
for g in d.get('green',[]):fill(mat,P(g),GRN)
for w in d.get('water',[]):fill(watm,P(w),1)
for w in d.get('wl',[]):
    if isinstance(w[0],(int,float)) and isinstance(w[1],list):line(watm,P(w[1]),1,8)
# 路：地下的不画，高架单独抬起来
under=re.compile('隧道|通道|停车场|枢纽');HW={0:5.2,1:5.6,2:4.6,3:2.4,4:1.5}
roads=[(r[0],nm(r),P(r[2])) for r in d['roads']];surf=[r for r in roads if not under.search(r[1]) and '高架' not in r[1]];elev=[r for r in roads if '高架' in r[1]]
def dens(p,st):
    L=np.r_[0,np.hypot(*np.diff(p,axis=0).T).cumsum()];n=max(1,int(L[-1]/st));t=(np.arange(n)+.5)*L[-1]/n;x=np.c_[np.interp(t,L,p[:,0]),np.interp(t,L,p[:,1])];k=np.clip(np.searchsorted(L,t)-1,0,len(p)-2);e=p[k+1]-p[k];return x,e/np.maximum(1e-6,np.hypot(*e.T))[:,None]
for c,n,p in surf:
    if c==4:line(mat,p,LAN,HW[4]*2)
for c,n,p in surf:
    if c==3:line(mat,p,LAN,HW[3]*2)
rd=np.zeros((GH,GW),np.uint8)
for c,n,p in surf:
    if c<3:line(rd,p,1,HW[c]*2)
rd=cv2.morphologyEx(rd,cv2.MORPH_CLOSE,np.ones((17,17),np.uint8));mat[rd>0]=ASP
bridge=watm&rd;brd=cv2.dilate(bridge,np.ones((13,13),np.uint8))&watm
mat[(watm>0)&(brd==0)]=WAT;foot=np.zeros_like(rd)
for c,n,p in surf:
    if c in(3,4):line(foot,p,1,4)
mat[(watm>0)&(brd==0)&(foot>0)]=PRO
# 岸边的步道
dw=cv2.distanceTransform((mat!=WAT).astype(np.uint8),cv2.DIST_L2,3)*G;mat[(dw>0)&(dw<9)&((mat==GND))]=PRO
# 地上的线
cen=np.zeros_like(rd)
for c,n,p in surf:
    if c<3:cen[tuple(np.clip(((dens(p,.5)[0]-[X0,Y0])/G).astype(int),0,[GW-1,GH-1]).T[::-1])]=1
edge=cv2.distanceTransform(rd,cv2.DIST_L2,5)*G
for c,n,p in surf:
    if c>=3:continue
    x,t=dens(p,3.0);nrm=np.c_[-t[:,1],t[:,0]]
    for off,dash in(((0,0),) if c==2 else ((0,1),(2.9,1),(-2.9,1))):
        for k in range(len(x)):
            if dash and k%3:continue
            a=x[k]+nrm[k]*off;b=a+t[k]*(3.0 if not dash else 3.4);line(mat,np.array([a,b]),YEL if (off==0 and c==2) else WHT,.25)
# 路口：斑马线
nodes={}
for ri,(c,n,p) in enumerate(surf):
    if c>=3:continue
    for a in p:nodes.setdefault((round(a[0]),round(a[1])),set()).add(n or ri)
cross=[k for k,v in nodes.items() if len(v)>1]
for c,n,p in surf:
    if c>=3 or len(p)<2:continue
    x,t=dens(p,1.0)
    for a in cross:
        dd=np.hypot(*(x-a).T);k=int(dd.argmin())
        if dd[k]>2:continue
        for sg in(-1,1):
            j=k+sg*11
            if not 0<=j<len(x):continue
            nr=np.array([-t[j][1],t[j][0]]);w=HW[c]
            for e in np.arange(-w+.5,w-.4,1.0):
                a0=x[j]+nr*e;line(mat,np.array([a0-t[j]*1.7,a0+t[j]*1.7]),WHT,.5)
mat[(edge<=0)&((mat==WHT)|(mat==YEL))]=GND;mat[(watm>0)&(brd==0)&(mat!=PRO)]=WAT
# ---- 楼 ----
def area(p):x,y=p.T;return .5*(np.dot(x,np.roll(y,-1))-np.dot(y,np.roll(x,-1)))
def inside(p,pt):
    x,y=pt;r=False;j=len(p)-1
    for i in range(len(p)):
        if (p[i,1]>y)!=(p[j,1]>y) and x<(p[j,0]-p[i,0])*(y-p[i,1])/(p[j,1]-p[i,1])+p[i,0]:r=not r
        j=i
    return r
B=[]
for h,a in d['b']:
    p=P(a)
    if len(p)>1 and np.hypot(*(p[0]-p[-1]))<.05:p=p[:-1]
    if len(p)<3:continue
    A=area(p)
    if A<0:p=p[::-1];A=-A
    if A<12:continue
    B.append([float(h or 0),p,A,p.mean(0)])
C=np.array([b[3] for b in B]);H=np.array([b[0] for b in B]);kn=H>0
for i,b in enumerate(B):
    if b[0]:continue
    dd=np.hypot(*(C-C[i]).T);m=kn&(dd<150)&(H<45);base=np.median(H[m]) if m.sum()>2 else 18
    b[0]=float(np.clip((7+min(1,b[2]/700)*1.0*(base-4)+max(0,math.log10(max(1,b[2]/900)))*9)*rng.uniform(.82,1.2),5,48))
MK=json.load(open(MARK)).get('marks',[]) if os.path.exists(MARK) else []
def which(m):pt=ll(np.array([m['at']],float))[0];return int(np.argmin([0 if inside(b[1],pt) else np.hypot(*(b[3]-pt))+30 for b in B]))
NOROOF=set()
for m in MK:
    m['b']=which(m);NOROOF.add(m['b'])
    if m.get('h'):B[m['b']][0]=float(m['h'])
# 街道数据里没画楼的街区：沿街补几排普通的楼，不然整块空着。只补空的，标着是推测的，不动真有的楼
def infill():
    g=1.;w,hh=int((X1-X0)/g),int((Y1-Y0)/g);rs=lambda m:cv2.resize(m.astype(np.uint8),(w,hh),interpolation=cv2.INTER_AREA);p1=lambda p:np.round(np.c_[p[:,0]-X0,p[:,1]-Y0]*16).astype(np.int32)
    bd=np.zeros((hh,w),np.uint8)
    for b in B:cv2.fillPoly(bd,[p1(b[1])],1,cv2.LINE_8,4)
    cov=cv2.blur(bd.astype(np.float32),(171,171));no=cv2.dilate(rs(rd),np.ones((9,9)))|cv2.dilate(rs(watm),np.ones((61,61)))|cv2.dilate(rs(mat==GRN),np.ones((5,5)))|cv2.dilate(bd,np.ones((15,15)))|(cov>.09).astype(np.uint8)
    for c,n,p in surf:
        if c>2:cv2.polylines(no,[p1(p)],False,1,7 if c==3 else 4,cv2.LINE_8,4)
    k=0
    for c,n,p in sorted(surf,key=lambda r:r[0]):
        if c>3 or len(p)<2:continue
        base=rng.choice([9,12,15,18]) if c>1 else rng.choice([15,18,24])
        for row in range(4):
            for sg in(1,-1):
                x,t=dens(p,30 if row%2 else 26)
                for a,b in zip(x,t):
                    if rng.rand()<.12:continue
                    l,dp=rng.uniform(15,23),rng.uniform(11,14);off=HW[c]+5+dp/2+row*24;m=a+np.array([-b[1],b[0]])*sg*off;tt=b*l/2;nn=np.array([-b[1],b[0]])*dp/2;q=np.array([m-tt-nn,m+tt-nn,m+tt+nn,m-tt+nn]);bb0=p1(q)
                    if q[:,0].min()<X0+3 or q[:,1].min()<Y0+3 or q[:,0].max()>X1-3 or q[:,1].max()>Y1-3:continue
                    u0,v0=(q.min(0)-[X0,Y0]).astype(int);u1,v1=(q.max(0)-[X0,Y0]).astype(int)+1;mk=np.zeros((v1-v0+1,u1-u0+1),np.uint8);cv2.fillPoly(mk,[bb0-np.array([u0,v0])*16],1,cv2.LINE_8,4)
                    if (no[v0:v1+1,u0:u1+1]&mk).any():continue
                    cv2.fillPoly(no,[p1(m+(q-m)*1.35)],1,cv2.LINE_8,4);B.append([float(base+rng.choice([0,0,3,-3])),q,area(q),q.mean(0)]);k+=1
    print('补的楼',k)
NB=len(B)
if d.get('fill'):infill()
if os.environ.get('RMAP_CITY'):import city;city.dump(globals(),os.environ['RMAP_CITY']);sys.exit()
riv=np.zeros_like(watm);big=max(d['water'],key=lambda w:abs(area(P(w))));fill(riv,P(big),1);droad=np.zeros((GH//4,GW//4),np.uint8)+1;dneo=droad.copy();small=lambda p:tuple(np.clip(((p-[X0,Y0])).astype(int),0,[GW//4-1,GH//4-1]).T[::-1])
for c,n,p in surf:
    if c<3:droad[small(dens(p,1)[0])]=0
    if re.search('南京|福州路|四川中路|九江|汉口|广东路',n):dneo[small(dens(p,1)[0])]=0
driv=cv2.distanceTransform((cv2.resize(riv,(GW//4,GH//4),interpolation=cv2.INTER_NEAREST)==0).astype(np.uint8),cv2.DIST_L2,5);droad=cv2.distanceTransform(droad,cv2.DIST_L2,5);dneo=cv2.distanceTransform(dneo,cv2.DIST_L2,5);at=lambda m,p:float(m[small(np.array([p]))][0])
bm=np.zeros((GH,GW),np.uint8)
for b in B:fill(bm,b[1],1)
OLD,HOUSE,OFFICE,TOWER,ROOFBOX,CAR,SIGN,DECK,BOAT,TRUSS,TANK,SCREEN,COPPER,STONE,UMB=range(15)
prisms=[];edges=[];lights=[];balls=[]
def prism(p,z0,z1,ty,col=(.3,.3,.3),flag=0,ed=None,seed=None):
    a=area(p)
    if a<0:p=p[::-1]
    e0=len(edges);u=0;c=p.mean(0);w=np.linalg.eigh(np.cov((p-c).T)+np.eye(2)*1e-6)[1][:,1]
    for i in range(len(p)):
        a,b=p[i],p[(i+1)%len(p)];L=math.hypot(*(b-a));edges.append((a[0],a[1],b[0],b[1],u,L,len(prisms),(ed[i] if ed else 0)));u+=L
    prisms.append((z0,z1,ty,flag,e0,len(edges)-e0,rng.randint(1<<30) if seed is None else seed,col[0],col[1],col[2],c[0],c[1],w[0],w[1],0,0));return len(prisms)-1
def box(c,t,l,w):n=np.array([-t[1],t[0]]);c=np.asarray(c);return np.array([c-t*l/2-n*w/2,c+t*l/2-n*w/2,c+t*l/2+n*w/2,c-t*l/2+n*w/2])
def light(p,z,col,I,rad,kind):lights.append((p[0],p[1],z,rad,col[0]*I,col[1]*I,col[2]*I,kind))
SHOP=np.array([[1,.72,.42],[1,.86,.66],[.86,.94,1],[1,.62,.34],[1,.8,.55]]);NEON=np.array([[1,.10,.16],[1,.16,.42],[.12,.55,1],[.08,.9,.95],[1,.45,.08],[.62,.2,1],[.15,1,.5],[1,.78,.2]])
free=lambda p:(0<=int((p[1]-Y0)/G)<GH and 0<=int((p[0]-X0)/G)<GW and bm[int((p[1]-Y0)/G),int((p[0]-X0)/G)]==0)
for bi_,(h,p,A,c) in enumerate(B):
    dr=at(driv,c);east=driv is not None and c[0]>250 and dr<900 and riv[int(np.clip((c[1]-Y0)/G,0,GH-1)),int(np.clip((c[0]-120-X0)/G,0,GW-1))]
    ty=TOWER if h>58 else OLD if (dr<175 and A>260 and not east and h<62) else HOUSE if (A<330 and h<19) else OFFICE
    if ty==OFFICE and rng.rand()<.3:ty=OLD
    tone=rng.uniform(.75,1.15);col={OLD:(.50,.45,.38),HOUSE:(.36,.30,.27) if rng.rand()<.6 else (.42,.41,.40),OFFICE:(.40,.39,.38) if rng.rand()<.6 else (.33,.27,.23),TOWER:(.24,.27,.31)}[ty];col=tuple(v*tone for v in col)
    flood=1 if ty==OLD and dr<150 and not east else 2 if ty==OLD and rng.rand()<.25 else 0;ed=[]
    for i in range(len(p)):
        a,b=p[i],p[(i+1)%len(p)];L=math.hypot(*(b-a));f=0
        if L>4:
            t=(b-a)/L;n=np.array([t[1],-t[0]]);m=(a+b)/2;r=at(droad,m+n*3);ne=at(dneo,m+n*3);ok=free(m+n*3)
            if ok and r<16:f=1 if rng.rand()<(.85 if ne<20 else .55) else 0
            elif ok and r<40 and rng.rand()<.16:f=1
            if f and flood==1 and rng.rand()<.6:f=0
            if f:
                hot=ne<22;cnt=max(1,int(L/8));
                for k in range(cnt):
                    pt=a+t*L*(k+.5)/cnt+n*1.3
                    if hot and rng.rand()<.6 or rng.rand()<.2:cc=NEON[rng.randint(len(NEON))]*.8+.12;I=rng.uniform(50,150)
                    else:cc=SHOP[rng.randint(len(SHOP))];I=rng.uniform(40,120)
                    light(pt,3.4,cc,I,26,2)
                    if (rng.rand()<(.5 if hot else .10)) and h>9:       # 竖招牌，伸出墙外
                        z0=rng.uniform(4.6,7);z1=min(h-.5,z0+rng.uniform(4,11))
                        if z1-z0>2.5:cn=NEON[rng.randint(len(NEON))];q0=a+t*L*(k+.2)/cnt+n*1.1;prism(box(q0,n,1.5,.35),z0,z1,SIGN,cn);light(q0+n*1.2,(z0+z1)/2,cn,rng.uniform(60,150),32,2)
        ed.append(f|(2 if free((a+b)/2+(np.array([(b-a)[1],-(b-a)[0]])/max(L,.1))*2) else 0))
    seed=rng.randint(1<<30);prism(p,0,h,ty,col,flood,ed,seed);top=h;pp=p
    if A>700 and h>16 and rng.rand()<.55 and ty!=HOUSE and bi_ not in NOROOF:       # 往里收一层
        qq=c+(p-c)*rng.uniform(.6,.8)
        if all(inside(p,v) for v in qq):top=h+rng.uniform(3.4,8);prism(qq,h,top,ty,col,flood,None,seed+1);pp=qq
    if ty==HOUSE:continue
    e=p[(np.hypot(*(np.roll(p,-1,0)-p).T)).argmax()];k=int((np.hypot(*(np.roll(p,-1,0)-p).T)).argmax());t=p[(k+1)%len(p)]-p[k];t=t/max(1e-6,math.hypot(*t));mn,mx=pp.min(0),pp.max(0);Ap=abs(area(pp))
    for _ in range(int(min(90,Ap/34))):
        pt=rng.uniform(mn,mx);u=rng.rand();l,w,zh=((rng.uniform(4,8),rng.uniform(3,5),rng.uniform(2.4,3.6)) if u<.18 else (rng.uniform(1.4,3.4),rng.uniform(1,2),rng.uniform(.8,1.7)));bx=box(pt,t,l,w)
        if all(inside(pp,v) for v in bx):g=rng.uniform(.3,.72);prism(bx,top,top+zh,ROOFBOX,(g,g,g*1.02),1)
    if rng.rand()<.35 and Ap>200:
        pt=rng.uniform(mn,mx);a=np.arange(8)*math.pi/4;tk=pt+np.c_[np.cos(a),np.sin(a)]*1.6
        if all(inside(pp,v) for v in tk):prism(tk,top,top+3,TANK,(.4,.38,.36))
    if h>30 and rng.rand()<.3:prism(box(c,np.array([1.,0]),.5,.5),top,top+rng.uniform(6,14),ROOFBOX,(.4,.4,.4))
    if ty!=TOWER and h>20 and A>500 and rng.rand()<.16:     # 楼顶大屏
        k=int(np.hypot(*(np.roll(p,-1,0)-p).T).argmax());a,b=p[k],p[(k+1)%len(p)];L=math.hypot(*(b-a));t=(b-a)/L;n=np.array([t[1],-t[0]]);w=min(L*.7,22);prism(box((a+b)/2-n*1.6,t,w,.8),h+1.2,h+1.2+w*.36,SCREEN,NEON[rng.randint(len(NEON))])
# ---- 认得出的屋顶 ----
def ring(c,t,r,n,ph=0):a=np.arange(n)*2*math.pi/n+ph+math.atan2(t[1],t[0]);return np.asarray(c)+np.c_[np.cos(a),np.sin(a)]*r
def stack(c,t,parts,ty,col,seed,ph=math.pi/4):
    """一摞同心的块：parts = [(半径,高,边数,标记)]，同一个种子，画线时算一整座"""
    z=stack.z
    for r,dz,n,fl in parts:prism(ring(c,t,r,n,ph if n==4 else 0),z,z+dz,ty,col,fl,None,seed);z+=dz
    stack.z=z
for m in MK:
    h,p,A,c=B[m['b']];k=m.get('k',1);sd=1000+m['b']*7;e=np.roll(p,-1,0)-p;l=np.hypot(*e.T);j=int((e[:,1]/np.maximum(.1,l)*np.minimum(l,18)).argmax());mid=(p[j]+p[(j+1)%len(p)])/2;t=e[j]/l[j];n=np.array([t[1],-t[0]]);at0=mid-n*m.get('in',9);stack.z=h;ST=(.52,.46,.38);CU=(.12,.30,.21)
    if m['type']=='clock':
        stack(at0,t,[(10.5*k,9*k,4,0),(8.6*k,7*k,4,0),(8.2*k,9*k,4,9),(8.9*k,1.2*k,4,0),(6.4*k,5*k,4,0),(4.6*k,4*k,4,0),(2.8*k,4*k,4,0)],STONE,ST,sd);stack(at0,t,[(1.5*k,3*k,8,0),(.6*k,7*k,6,0)],STONE,ST,sd)
    elif m['type']=='dome':
        stack(at0,t,[(15*k,5*k,4,0),(11.4*k,6*k,16,0),(12.2*k,1*k,16,0)],STONE,ST,sd);R=11*k;zb=stack.z
        for a in range(16):
            f0,f1=a/16*math.pi/2,(a+1)/16*math.pi/2;i=prism(ring(at0,t,R*math.cos((f0+f1)/2),24),zb+R*math.sin(f0)*.95,zb+R*math.sin(f1)*.95,STONE,(.55,.49,.40),7,None,sd);prisms[i]=prisms[i][:14]+(zb,R)
        stack.z=zb+R*.95;stack(at0,t,[(2*k,3*k,8,0),(.6*k,4*k,6,0)],STONE,ST,sd)
    elif m['type'] in('pyramid','roof'):
        w=m.get('w',11);pyr=m['type']=='pyramid';stack(at0,t,[(w*1.32,4,4,0),(w*1.22,6,4,0)] if pyr else [(w*1.5,3,4,0)],STONE,ST,sd);zb=stack.z;N1=26;Ht=20 if pyr else 8
        for a in range(N1):
            q=1-(a+.5)/N1;i=prism(ring(at0,t,(.5+(w-.5)*q)*1.3 if pyr else (w*.35+w*.65*q**1.8)*1.45,4,math.pi/4),zb+a*Ht/N1,zb+(a+1)*Ht/N1,COPPER,CU,8,None,sd+1);prisms[i]=prisms[i][:14]+(zb,math.atan2(w,Ht))
        stack.z=zb+Ht;stack(at0,t,[(.5,4,6,0)],COPPER,CU,sd+1)
    elif m['type']=='step':
        for q,dz in((.80,8),(.58,6),(.34,5)):prism(c+(p-c)*q,stack.z,stack.z+dz,OLD,(.36,.25,.20),0,None,sd);stack.z+=dz
    elif m['type']=='signal':
        stack.z=0;stack(c,np.array([1.,0]),[(4.2*k,3,12,0)],STONE,ST,sd);stack(c,np.array([1.,0]),[(3.1*k,5,12,5+(a&1)) for a in range(6)],STONE,ST,sd);stack(c,np.array([1.,0]),[(4.2*k,1,12,0),(2.2*k,4,12,0),(.4,12,6,0)],STONE,ST,sd)
    print('名楼',m['name'],m['b'],round(h),round(stack.z),np.round(at0 if m['type'] not in('step','signal') else c))
# ---- 高架 ----
for c,n,p in elev:
    for k in range(len(p)-1):
        e=p[k+1]-p[k];L=math.hypot(*e)
        if L>1:prism(box((p[k]+p[k+1])/2,e/L,L+1.5,8.6),8.6,10.6,DECK,(.2,.2,.2))
    x,t=dens(p,30)
    for a,b in zip(x,t):light(a+np.array([-b[1],b[0]])*3.8,18,(1,.62,.30),900,46,1)
# ---- 外白渡桥一类跨河的桥：两道钢桁架，按名字认 ----
tr={}
for c,n,p in surf:
    if '外白渡桥' in n and c<3:tr.setdefault(n,[]).append(p)
for n,ps in tr.items():
    a=np.vstack(ps);inw=[v for p in ps for v in dens(p,2)[0] if watm[int(np.clip((v[1]-Y0)/G,0,GH-1)),int(np.clip((v[0]-X0)/G,0,GW-1))]]
    if len(inw)<8:continue
    v=np.array(inw);c=v.mean(0);w=np.linalg.eigh(np.cov((v-c).T))[1][:,1];s1=(v-c)@w;c=c+w*(s1.max()+s1.min())/2;L=min(110,np.ptp(s1)+6);nr=np.array([-w[1],w[0]]);wd=np.abs((v-c)@nr).max()+HW[1]+.6
    for sg in(-1,1):prism(box(c+nr*sg*wd,w,L,.6),0,13,TRUSS,(.5,.5,.52))
    for u in np.linspace(-L/2,L/2,13):
        for sg in(-1,1):light(c+w*u+nr*sg*(wd-1.2),1.4,(1,.18,.30),170,20,2)
    print('桥',n,np.round(c),round(L),round(wd*2,1))
# ---- 路灯、树、车 ----
def ground(p):
    i,j=int((p[1]-Y0)/G),int((p[0]-X0)/G);return mat[i,j] if 0<=i<GH and 0<=j<GW else WAT
seen={}
def far(tag,p,r):
    k=(tag,int(p[0]//r),int(p[1]//r))
    for a in(-1,0,1):
        for b in(-1,0,1):
            for v in seen.get((tag,k[1]+a,k[2]+b),()):
                if math.hypot(v[0]-p[0],v[1]-p[1])<r:return False
    seen.setdefault(k,[]).append(p);return True
lampn=0;RD=np.vstack([dens(ll(R0),4)[0],ll(R0)]);near=lambda p:float(np.hypot(*(RD-p).T).min())
# 路线自己走的那几条街，灯一定要够：没有灯的小路补上
def route_lamps():
    x,t=dens(ll(R0),19)
    for k,(a,b) in enumerate(zip(x,t)):
        nr=np.array([-b[1],b[0]])*(1 if k%2 else -1)
        for off in(3.2,2.2,5,1.2):
            pt=a+nr*off
            if free(pt) and ground(pt)!=WAT:
                if far('lamp',pt,13):light(pt,6.4,np.array([1,.58,.25]),430*rng.uniform(.9,1.1),34,4)
                break
# 雪夜的马灯：沿路线一盏接一盏，隔 20 米，靠一边放，路中间留给脚印；只有雪夜用（第 5 类）
_x,_t=dens(ll(R0),20);_nr=np.c_[-_t[:,1],_t[:,0]]
for a,b in zip(_x,_nr):light(a+b*3.4,2.4,np.array([1,.58,.25]),190,17,5)
for c,n,p in sorted(surf,key=lambda r:r[0]):
    st,hh,I,rad=(26,10,1150,48) if c<2 else (24,8,760,42) if c==2 else (22,4.6,190,24);x,t=dens(p,st)
    for k,(a,b) in enumerate(zip(x,t)):
        nr=np.array([-b[1],b[0]])
        for sg in((1,-1) if c<2 else ((1,) if k%2 else (-1,))):
            for off in(HW[c]+.9,HW[c]+3,HW[c]+6,HW[c]+9):
                pt=a+nr*sg*off
                if free(pt) and ground(pt) not in(ASP,WAT,WHT,YEL):break
            else:continue
            if not far('lamp',pt,16 if c<3 else 13):continue
            warm=np.array([1,.56,.22]) if rng.rand()<.82 else np.array([1,.80,.58]);lp=pt-nr*sg*min(2.2,off*.5);light(lp,hh,warm,I*rng.uniform(.8,1.2),rad,4 if near(lp)<24 else 1);lampn+=1
route_lamps()
def tree(pt,r):
    z=rng.uniform(4.6,6.4)*r/3
    for _ in range(9):
        a,b=rng.uniform(0,6.28),rng.rand()**.5*r*.75;balls.append((pt[0]+math.cos(a)*b,pt[1]+math.sin(a)*b,z+rng.uniform(-.3,.45)*r,r*rng.uniform(.34,.55)))
for c,n,p in surf:
    if c>2 or rng.rand()<.12:continue
    x,t=dens(p,9)
    for a,b in zip(x,t):
        for sg in(1,-1):
            pt=a+np.array([-b[1],b[0]])*sg*(HW[c]+2.0)
            if rng.rand()<.62 and free(pt) and ground(pt) in(GND,GRN) and far('tree',pt,6):tree(pt,rng.uniform(2.3,3.4))
gy,gx=np.where(mat[::28,::28]==GRN)
for a,b in zip(gy,gx):
    pt=np.array([X0+b*7+rng.uniform(-3,3),Y0+a*7+rng.uniform(-3,3)])
    if rng.rand()<.75 and free(pt) and ground(pt)==GRN and far('tree',pt,4.6):tree(pt,rng.uniform(2.6,4.4))
CARC=[(.02,.02,.024),(.02,.02,.024),(.03,.032,.038),(.20,.20,.21),(.34,.34,.34),(.07,.075,.085),(.11,.02,.02),(.02,.035,.08),(.05,.16,.15),(.05,.16,.15)];cars=0
for c,n,p in surf:
    if c>2:continue
    x,t=dens(p,8.5)
    for a,b in zip(x,t):
        for lane in((1.5,4.2) if c<2 else (2.2,)):
            for sg in(1,-1):
                if rng.rand()>(.30 if c<2 else .16):continue
                nr=np.array([-b[1],b[0]]);pt=a-nr*sg*lane+b*rng.uniform(-2,2);f=b*sg
                if ground(pt) not in(ASP,WHT,YEL) or not far('car',pt,5.6):continue
                cc=CARC[rng.randint(len(CARC))];prism(box(pt,f,4.5,1.85),.35,.95,CAR,cc,1);prism(box(pt-f*.25,f,2.4,1.6),.95,1.5,CAR,cc,2);cars+=1
                light(pt+f*5.2,.9,(1,.93,.82),16,13,3);light(pt-f*3.2,.8,(1,.05,.03),7,8,3)
# ---- 打伞的人：江边、路线两旁、热闹的街 ----
UC=[(.02,.02,.025),(.02,.02,.025),(.05,.06,.09),(.45,.45,.46),(.40,.05,.05),(.05,.12,.30),(.45,.33,.06),(.30,.10,.22),(.06,.22,.20)];um=0
def person(pt):
    global um
    if free(pt) and ground(pt) in(GND,PRO,LAN,WHT) and far('um',pt,.9):r=rng.uniform(.5,.66);prism(pt+np.c_[np.cos(np.arange(7)*.8976),np.sin(np.arange(7)*.8976)]*r,1.75,2.02,UMB,UC[rng.randint(len(UC))]);prism(box(pt,np.array([1.,0]),.42,.3),0,1.7,ROOFBOX,(.05,.05,.06));um+=1
RP=ll(R0);x,t=dens(RP,3.2)
for a,b in zip(x,t):
    for _ in range(2):
        if rng.rand()<.5:person(a+np.array([-b[1],b[0]])*rng.choice([-1,1])*rng.uniform(1.5,8))
gy,gx=np.where(mat[::24,::24]==PRO)
for a,b in zip(gy,gx):
    if rng.rand()<.34:
        q0=np.array([X0+b*6+rng.uniform(-3,3),Y0+a*6+rng.uniform(-3,3)])
        for _ in range(rng.randint(1,4)):person(q0+rng.normal(0,1.3,2))
for c,n,p in surf:
    if c!=2 or not len(p):continue
    x,t=dens(p,7)
    for a,b in zip(x,t):
        if rng.rand()<.55:person(a+np.array([-b[1],b[0]])*rng.choice([-1,1])*rng.uniform(5.6,8.6))
print('伞',um)
# ---- 船 ----
wy,wx=np.where(cv2.erode(cv2.resize(riv,(GW//4,GH//4),interpolation=cv2.INTER_NEAREST),np.ones((61,61),np.uint8))>0)
if len(wy):
    for _ in range(26):
        k=rng.randint(len(wy));pt=np.array([X0+wx[k],Y0+wy[k]],float)
        if not far('boat',pt,170):continue
        a=rng.uniform(1.2,1.9);t=np.array([math.cos(a),math.sin(a)]);n=np.array([-t[1],t[0]]);L=rng.uniform(26,48);W=L*.2;hull=np.array([pt-t*L/2-n*W/2,pt+t*L*.3-n*W/2,pt+t*L/2,pt+t*L*.3+n*W/2,pt-t*L/2+n*W/2]);cn=NEON[rng.randint(len(NEON))]
        prism(hull,0,2,BOAT,(.5,.5,.5),1);prism(pt+(hull-pt)*[.78,.78],2,4.6,BOAT,cn,2);prism(pt+(hull-pt)*.6,4.6,7,BOAT,cn,2)
        for u in(-.4,-.1,.2,.45):light(pt+t*L*u+n*(W/2+1.5),3.2,cn*.6+.4,190,38,2);light(pt+t*L*u-n*(W/2+1.5),3.2,cn*.6+.4,190,38,2)
def w(f,a,ty):a=np.asarray(a,ty);f.write(struct.pack('<i',len(a)));f.write(a.tobytes())
with open(out,'wb') as f:
    f.write(struct.pack('<4f2i',X0,Y0,X1,Y1,GW,GH));f.write(mat.tobytes());w(f,prisms,np.float32);w(f,edges,np.float32);w(f,lights,np.float32);w(f,balls,np.float32)
    # 种子要整数，单独存
    f.write(np.asarray([p[6] for p in prisms],np.int32).tobytes())
R=ll(R0);json.dump({'at':[x0,y0,K],'route':R.round(2).tolist(),'marks':[[m['name'],*[float(v) for v in B[m['b']][3]]] for m in MK],'stopAt':d['stopAt'],'names':[[n,c,p.round(1).tolist()] for c,n,p in surf if n and c<3]},open(out+'.json','w'),ensure_ascii=False)
print('范围',X0,Y0,X1,Y1,'楼',len(B),'体块',len(prisms),'边',len(edges),'灯',len(lights),'路灯',lampn,'树叶团',len(balls),'车',cars)
