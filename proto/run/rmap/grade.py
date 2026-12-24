"""真实地图 3/3：显影。五层光按主题调配，加雾、灯的光晕、胶片的明暗，出暗、亮两张。"""
import numpy as np,cv2,json
CH=18
def load(f,w,h):
    a=np.memmap(f,np.float16,'r',shape=(h,w,CH));g=lambda i:a[...,i].astype(np.float32);return a[...,:15].astype(np.float32).reshape(h,w,5,3),g(15),g(16),g(17)
def aces(x):return np.clip((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0,1)
def blur(x,s):
    k=max(1,int(s/3));
    if k>1:
        h,w=x.shape[:2];y=cv2.resize(x,(max(2,w//k),max(2,h//k)),interpolation=cv2.INTER_AREA);y=cv2.GaussianBlur(y,(0,0),s/k,borderType=cv2.BORDER_REPLICATE);return cv2.resize(y,(w,h),interpolation=cv2.INTER_CUBIC)
    return cv2.GaussianBlur(x,(0,0),s,borderType=cv2.BORDER_REPLICATE)
def stars(shape,lamps,k,size,only=None):
    """看得见的灯头，各点一个小亮点"""
    h,w=shape;im=np.zeros((h,w,3),np.float32)
    for x,y,v,kd,r,g,b,D in lamps:
        if not v or (only is not None and int(kd) not in only) or not(1<x<w-2 and 1<y<h-2):continue
        c=np.array([r,g,b])/max(r,g,b);i,j=int(y),int(x);fx,fy=x-j,y-i;p=k*(size**2)
        for a,b2,q in((0,0,(1-fx)*(1-fy)),(0,1,fx*(1-fy)),(1,0,(1-fx)*fy),(1,1,fx*fy)):im[i+a,j+b2]+=c*p*q
    return im
def fog(c,dep,near,far,col,k):
    f=np.clip((dep-near)/(far-near),0,1)[...,None]**1.4*k;return c*(1-f)+np.asarray(col,np.float32)*f
def grade(c,exp,sat=1.0,lift=(0,0,0),tint=(1,1,1)):
    c=aces(np.maximum(0,c*exp*np.asarray(tint,np.float32)));l=(c*[.25,.66,.09]).sum(-1,keepdims=True);c=np.clip(l+(c-l)*sat,0,1);c=c**(1/2.2);return np.clip(c+np.asarray(lift,np.float32)*(1-c)**3,0,1).astype(np.float32)
def despeck(L):
    """蒙特卡洛的孤点：比周围一圈都亮很多的压下去"""
    for i in range(L.shape[2]):
        c=L[:,:,i];l=c.max(-1);m=cv2.medianBlur(l,5);k=np.where(l>m*2.2+.02,(m*1.4+.012)/np.maximum(l,1e-6),1)
        if i in(0,1):L[:,:,i]=c*k[...,None]
        else:
            e=cv2.medianBlur(l,3);k=np.where(l>e*3.5+.05,(e*1.6+.02)/np.maximum(l,1e-6),1);L[:,:,i]=c*k[...,None]
    return L
def smooth(L):
    """光线追踪剩下的细颗粒：每层压到 0～1 再做保边平滑，边线和窗格留着"""
    for i,(k,sc) in enumerate(((.03,.10),(.12,.07),(.15,.07),(.2,.05),(.2,.05))):
        a=L[:,:,i]/(L[:,:,i]+k);a=cv2.bilateralFilter(a,5,sc,1.5);L[:,:,i]=k*a/np.maximum(1e-4,1-a)
    return L
def rain(L,dep,lamps,W=(1.5,.95,1.1,.9,.95),exp=1.3,lampk=30,glow=1.0):
    h,w=dep.shape;S=w/1536;c=sum(L[:,:,i]*W[i] for i in range(5));c=c+stars((h,w),lamps,lampk*W[1],S,{1,4})
    loc=blur(c,150*S);b=.050*blur(c,1.8*S+.3)+.022*blur(c,8*S)+.020*blur(c,30*S)+.022*blur(c,110*S)   # 雨雾把灯光晕开
    c=c*.93+b*glow;c=fog(c,dep,dep.min()*1.05,dep.max(),loc.mean((0,1))*.10+np.array([.012,.017,.030]),.62)+loc*.012
    return grade(c,exp,1.22,(.010,.016,.034),(.98,.97,1.06))
def dusk(L,dep,lamps,exp=1.5):
    """同一座城，灯还没亮：只剩天光、几扇窗、车尾灯"""
    h,w=dep.shape;S=w/1536;c=L[:,:,0]*1.45+L[:,:,1]*.012+L[:,:,2]*.035+L[:,:,3]*.010+L[:,:,4]*.34;c=c*.93+.05*blur(c,6*S)+.03*blur(c,60*S);c=fog(c,dep,dep.min()*1.05,dep.max(),[.010,.016,.030],.5);return grade(c,exp,.92,(.006,.011,.026),(.92,1,1.12))
def sky_stars(h,w,L,dep):
    """停了灯的夜里，静水里映得出真的星星：只在水面上，疏密随机，有亮有暗"""
    r=np.random.RandomState(5);im=np.zeros((h,w,3),np.float32);wat=(L[:,:,0].sum(-1)<.022)&(cv2.blur(L[:,:,0].sum(-1),(max(9,int(w/40)),max(9,int(w/40))))<.020);n=int(900);ys,xs=r.randint(2,h-3,n),r.randint(2,w-2,n);m=r.pareto(1.35,n)*.035+.012;S=w/1536
    for y,x,k in zip(ys,xs,m):
        if wat[y,x]:im[y,x]=np.array([[.8,.9,1.2],[1.1,.95,.8],[.9,.95,1.1]][r.randint(3)])*min(k,1.1)*S*S*3.2
    im=cv2.GaussianBlur(im,(0,0),sigmaX=.55*S+.25,sigmaY=1.0*S+.3);return im
def moon(L,dep,lamps,on=1):
    """星尘：全城停了灯，只有月亮；走过的那几条街自己亮着。江面静，映得出星星"""
    h,w=dep.shape;S=w/1536;c=L[:,:,0]*1.0+L[:,:,4]*.05;c=c*np.array([.86,.96,1.18],np.float32)
    if on:
        k=L[:,:,1]+stars((h,w),lamps,16,S,{4});k=k*np.array([1.0,.93,.86],np.float32)*.42;c=c+k*.95+.05*blur(k,3*S+.3)+.04*blur(k,16*S)+.045*blur(k,60*S)
    ck=np.where(L[:,:,4].sum(-1,keepdims=True)>2.2,L[:,:,4],0)*.30;c=c+ck+.16*blur(ck,3*S+.3)+.12*blur(ck,14*S)+.10*blur(ck,46*S)
    c=fog(c,dep,dep.min()*1.05,dep.max(),[.007,.012,.028],.55)+sky_stars(h,w,L,dep);return grade(c,3.3,1.12,(.010,.014,.036),(.96,1,1.08))
def storm(L,dep,lamps,on=1):
    """末世：大雪停电。天光发灰，路线上是一盏盏马灯，雪把光兜住"""
    h,w=dep.shape;S=w/1536;c=L[:,:,0]*1.0+L[:,:,4]*.35
    if on:
        k=L[:,:,1]*np.array([1,.62,.34],np.float32)*.075+stars((h,w),lamps,26,S,{4});hd=lamps.copy();hd[:,2]=(lamps[:,2]==0)&(lamps[:,3]==4);kh=stars((h,w),hd,40,S,{4});c=c+blur(kh,2.2*S+.2)*1.3+.5*blur(kh,7*S);c=c+k+.06*blur(k,3*S+.3)+.035*blur(k,12*S)
    f=.02+.60*np.clip((dep-dep.min())/(dep.max()-dep.min())-.12,0,1)[...,None]**1.5;c=np.maximum(c-.006,0)*1.12;c=c*(1-f)+np.array([.040,.052,.074],np.float32)*f
    return grade(c,4.3,.80,(.030,.042,.064),(.98,1,1.05))
CTX={}   # make.py 放进来：路线（米）、名楼
def engrave(L,dep,lamps,on=1):
    """纸本：真街道刻成的老鸟瞰图。墨线从真轮廓来，明暗用排线；路线两旁画细，远处减线减色；颜色是手涂的，顺着屋顶的边走笔，留白边"""
    h,w=dep.shape;S=w/2048;cls=L[:,:,1,0].round();kind=L[:,:,1,1].round();N=L[:,:,2];idh=L[:,:,3,0];z=L[:,:,3,1];win=L[:,:,3,2];X,Y,ang=L[:,:,4,0],L[:,:,4,1],L[:,:,4,2];lum=(L[:,:,0]*[.3,.6,.1]).sum(-1);yy,xx=np.mgrid[0:h,0:w].astype(np.float32)
    hide=(cls==34)&(kind!=1)&((idh*7919)%1>.5);hide=cv2.dilate(hide.astype(np.uint8),np.ones((3,3),np.uint8))>0
    if hide.any():
        _,lb=cv2.distanceTransformWithLabels(hide.astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL);iy,ix=np.nonzero(~hide);src=np.zeros(lb.max()+1,np.int64);src[lb[iy,ix]]=iy*w+ix;q=src[lb[hide]];L.reshape(h*w,5,3)[np.flatnonzero(hide)]=L.reshape(h*w,5,3)[q];dep=dep.copy();dep[hide]=dep.reshape(-1)[q];cls=L[:,:,1,0].round();kind=L[:,:,1,1].round();N=L[:,:,2];idh=L[:,:,3,0];z=L[:,:,3,1];win=L[:,:,3,2];X,Y,ang=L[:,:,4,0],L[:,:,4,1],L[:,:,4,2];lum=(L[:,:,0]*[.3,.6,.1]).sum(-1)
    nz_=lambda s,k:cv2.resize(np.random.RandomState(k).rand(max(2,int(h/s)),max(2,int(w/s))).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC)
    gx=lambda a:np.maximum(np.abs(a-np.roll(a,1,1)),np.abs(a-np.roll(a,1,0)))
    boat=cls==38;water=((cls==2)&(kind==1));wall=(kind==2)&~boat;roof=(kind==3)&~boat;tree=kind==4;mark=(cls==42)|(cls==43)
    # 离走过的路多远（米）：眼睛该看的地方画足
    R=np.array(CTX.get('route',[[0,0]]),np.float32);x0,y0=-1400,-1700;m=np.full((1000,860),255,np.uint8);cv2.polylines(m,[np.int32((R-[x0,y0])/4)],False,0,1);far=cv2.distanceTransform(m,cv2.DIST_L2,5)*4;far=cv2.remap(far,((X-x0)/4).astype(np.float32),((Y-y0)/4).astype(np.float32),cv2.INTER_LINEAR,borderValue=900);foc=np.clip(1-(far-125-50*(nz_(120*S,2)-.5))/170,0,1);foc=foc*foc*(3-2*foc);foc=np.where(mark,np.maximum(foc,.9),foc);foc=cv2.GaussianBlur(foc.astype(np.float32),(0,0),5*S)
    # 墨线：外轮廓粗，折角细
    sil=np.clip(gx(np.minimum(dep,9e3))/11-.3,0,1);fold=np.clip(gx(N).sum(-1)*1.7,0,1);idb=np.clip(gx(idh)*2.2-.05,0,1)*(~tree)
    sm=cv2.dilate(((cls==34)|(cls==40)).astype(np.uint8),np.ones((3,3),np.uint8))>0;curve=(cls==43)&(np.abs(N[...,2]-.5)>.02);fold=np.where(curve,fold*.12,fold)
    big=cv2.dilate(cv2.morphologyEx((water|boat).astype(np.uint8),cv2.MORPH_OPEN,np.ones((max(3,int(40*S)),)*2,np.uint8)),np.ones((max(3,int(14*S)),)*2,np.uint8))>0
    shore=cv2.morphologyEx((water|boat).astype(np.uint8),cv2.MORPH_GRADIENT,np.ones((3,3),np.uint8))*(~boat);road=.5*(gx(((kind==1)&((cls==1)|(cls==4)|(cls==5)))*1.)>.5)
    e=np.maximum(np.maximum(fold*.8,idb*.9),np.maximum(sil,road));e=np.where(sm,e*.45,e);e=np.where(tree,np.clip(e*.5,0,.55),e);heavy=cv2.GaussianBlur(cv2.dilate(sil.astype(np.float32),np.ones((2,2),np.uint8)),(0,0),.7*S+.2)
    ink=(cv2.GaussianBlur(e.astype(np.float32),(0,0),.6*S+.2)*1.15+heavy*.35*foc)*(.75+.45*nz_(26*S,1))*(.26+.74*foc);ink=np.maximum(ink,cv2.GaussianBlur(shore.astype(np.float32),(0,0),.8*S)*np.where(big,1.1,.12+.5*foc))
    # 排线：迎光留白，背光才刻；远处只留最暗的
    dk=np.clip(1-lum/np.where(roof,.30,np.where(wall,.30,.20)),0,1);dk=np.where((kind==1)&(cls!=3),dk*.24,np.where(kind==1,dk*.6,dk));dk=np.clip(dk-(1-foc)*.36,0,1);wob=nz_(70*S,2)*8*S;p=6.4*S;ha=np.abs(((yy+xx*.55+wob)/p)%1-.5)*2;hv=np.abs((z/1.45)%1-.5)*2;hb=np.abs(((yy-xx*.8+wob)/(p*1.15))%1-.5)*2
    a=np.where(wall,hv,ha);t=np.clip(dk*1.15-.30,0,.85);hat=np.clip((t-a+.12)/.24,0,1)*(t>.02);hat=np.maximum(hat,np.clip((np.clip(dk*1.5-1.0,0,.7)-hb+.1)/.2,0,1));hat=np.where(cls==43,hat*.6,hat);hat=np.where(tree,np.clip((dk-.40)*1.6,0,.8)*(nz_(3.4*S,4)>.5),hat)*(~water)
    # 江：贴岸五六圈，越往外越疏越断，江心什么都没有；船不起圈
    wb=(water|(cv2.dilate(boat.astype(np.uint8),np.ones((5,5),np.uint8))>0)).astype(np.uint8);d=cv2.distanceTransform(wb,cv2.DIST_L2,5)/S+(nz_(170*S,5)-.5)*7;wl=np.zeros((h,w),np.float32)
    for k,at in enumerate((7,16,28,44,65,93)):wl=np.maximum(wl,np.clip(1-np.abs(d-at)/(1.15-.07*k),0,1)*(.80-.10*k)*(nz_(46*S,50+k)>.10+.13*k))
    wl=cv2.GaussianBlur(wl,(0,0),.45*S+.15)*water
    paper=np.array([.930,.880,.775],np.float32)*(1+.04*(nz_(300*S,6)-.5)+.045*(nz_(2.2*S,7)-.5)+.045*(nz_(18*S,8)-.5))[...,None]
    # 手涂的颜色：每片屋顶一种，顺着长边一笔笔；笔没涂到边，朝光那侧留一道纸白
    wash=np.ones((h,w,3),np.float32);bnd=(np.maximum(np.maximum(idb,sil),fold*(~curve))>.34)|(~(roof|wall));di=cv2.distanceTransform((~bnd).astype(np.uint8),cv2.DIST_L2,5)/S;sh=int(round(2*S));di=np.roll(np.roll(di,-sh,1),-sh,0);ac=-np.sin(ang)*X+np.cos(ang)*Y;al=np.cos(ang)*X+np.sin(ang)*Y
    def n2(u,v,k):
        T=np.random.RandomState(k).rand(256,256).astype(np.float32);T=np.tile(T,(2,2));return cv2.remap(T,(u%256).astype(np.float32),(v%256).astype(np.float32),cv2.INTER_LINEAR)
    br=n2(ac*.62,al*.045,11)*.62+n2(ac*.21+40,al*.02,12)*.38;fillm=np.clip((di-1.6-3.0*n2(al*.11,ac*.11+idh*90,13))/1.6,0,1);dry=np.clip((br-.10)*5,0,1)   # 干笔：偶尔露出一丝纸
    st=(.62+.55*br)*(.55+.45*dry)*fillm*(.16+.84*foc)
    def put(m,c,k):
        nonlocal wash;wash*=1-np.clip(k*m,0,1)[...,None]*(1-np.array(c,np.float32))
    for m,c in((roof&(idh<.40),(.86,.56,.43)),(roof&(idh>=.40)&(idh<.62),(.91,.78,.52)),(roof&(idh>=.62)&(idh<.80),(.68,.76,.75)),(roof&(idh>=.80),(.88,.80,.70))):put(m&~mark,c,st)
    put(cls==34,(.90,.80,.66),.9+0*br);put(wall&~mark,(.95,.86,.72),(.75+.35*br)*np.clip(di/2.5,0,1)*(.2+.8*foc));cu=cls==42;put(cu,(.42,.66,.56),.75+.4*br);put((cls==43)&(N[...,2]>.52),(.95,.83,.58),.85+0*br);put((cls==43)&(N[...,2]<=.52),(.98,.92,.80),.8+0*br);redm=(cls==43)&(L[:,:,0,0]>L[:,:,0,1]*1.9);put(redm,(.80,.36,.28),.9+0*br)
    soft=lambda m,s:cv2.GaussianBlur(m.astype(np.float32),(0,0),s*S+.2);put(soft(tree|((cls==3)&(kind==1)),2.2)*(.35+.65*foc),(.70,.77,.55),.70+.45*nz_(60*S,14))
    # 江色：贴岸深、往江心淡，淡到只剩纸
    wd=np.clip(1-d/430,0,1);put(soft(water,1.4)*np.where(big,1,.25+.5*foc)*(.10+.90*wd**1.25),(.50,.69,.71),.92+.16*nz_(260*S,15)+.10*(nz_(22*S,16)-.5));put(boat&(kind==3),(.80,.48,.38),.8+0*br)
    c=paper*wash;I=np.array([.175,.125,.115],np.float32);wn=np.where(wall,win*.60*(.10+.90*foc),0);clock=(cls==43)&wall;wn=np.where(clock,np.clip(win*1.9,0,.97),wn)
    ln=np.maximum(np.clip(ink,0,1),np.maximum(hat*.60*(.35+.65*foc),wn));ln=np.maximum(ln,wl*.60);ln*=.84+.28*nz_(5*S,20);ln=np.clip(ln,0,1)[...,None]
    if not on:   # 还没走到：铅笔稿，纸上只有灰线，没有颜色
        gr=.62+.55*nz_(1.7*S,21);c=paper.copy();I=np.array([.40,.37,.345],np.float32);ln=np.clip(np.maximum(np.clip(ink,0,1)*.62,np.maximum(hat*.26*foc,wn*.34)),0,1);ln=np.maximum(ln,wl*.30);ln=np.clip(ln*gr,0,1)[...,None]
    c=c*(1-ln)+I*ln
    for ax,at in((1,.5),(0,.25),(0,.5),(0,.75)):   # 折痕：折线一边亮一边暗，交点磨破一点
        v=(xx/w-at)*w if ax else (yy/h-at)*h;v=v+(nz_(200*S,30+int(at*9)+ax)-.5)*3*S;q=1-.15*np.exp(-(v/(2.0*S))**2)-.06*np.clip(1-v/(120*S),0,1)*(v>0)+.05*np.exp(-((v+4*S)/(3*S))**2);c=c*q[...,None];wear=(np.exp(-(v/(2.2*S))**2)*np.clip((nz_(9*S,40+ax)*nz_(60*S,44+ax)-.42)*4,0,1))[...,None];c=c*(1-.5*wear)+np.array([.95,.91,.82],np.float32)*.5*wear
    vg=1-.13*np.clip(np.hypot((xx/w-.5)*1.1,(yy/h-.5))*1.7-.55,0,1);c=c*vg[...,None];return np.clip(c,0,1).astype(np.float32)
LOOKS={'paper':dict(wx=3,lit=engrave,dark=lambda L,d,l:engrave(L,d,l,0)),'cyber':dict(wx=0,lit=rain,dark=dusk),'stardust':dict(wx=1,lit=moon,dark=lambda L,d,l:moon(L,d,l,0)),'survival':dict(wx=2,lit=storm,dark=lambda L,d,l:storm(L,d,l,0))}
def save(f,c,q=92):cv2.imwrite(f,(np.clip(c[...,::-1],0,1)*255+np.random.RandomState(1).rand(*c.shape)-.5).round().clip(0,255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,q])
