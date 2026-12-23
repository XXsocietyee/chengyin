# 离线重绘：按封面版画（360x480）描出各层，出 atlas / tile / ramp。坐标都是封面像素。
import numpy as np, cv2, json, math, sys
from PIL import Image, ImageDraw
from scipy.interpolate import splprep, splev
from scipy.ndimage import gaussian_filter, map_coordinates
import os; OUT=os.path.dirname(os.path.abspath(__file__))+'/'
src=np.asarray(Image.open(OUT+'../cover.jpg').convert('RGB').resize((360,480),3)).astype(np.float32)
rs=np.random.RandomState(101)
INK=(46,37,29,255); CREAM=(247,236,212,255); SS=2
class Lay:
    def __init__(s,x,y,w,h,k):
        s.x,s.y,s.w,s.h,s.k=x,y,w,h,k; s.K=k*SS
        s.im=Image.new('RGBA',(int(w*s.K),int(h*s.K)),(0,0,0,0)); s.d=ImageDraw.Draw(s.im)
    def P(s,pts): return [((a-s.x)*s.K,(b-s.y)*s.K) for a,b in pts]
    def poly(s,pts,c): s.d.polygon(s.P(pts),fill=c)
    def line(s,pts,w,c=INK,taper=0,rough=.0):
        # 刀刻的线：粗细有变化，两头收
        p=np.array(s.P(pts),float); 
        seg=np.hypot(*np.diff(p,axis=0).T); L=np.r_[0,np.cumsum(seg)]
        n=max(2,int(L[-1]/2)); t=np.linspace(0,L[-1],n); xs=np.interp(t,L,p[:,0]); ys=np.interp(t,L,p[:,1]); u=t/max(1e-6,L[-1])
        r=w*s.K/2*np.ones(n)
        if taper: r*=1-taper*(np.abs(u*2-1)**3)
        if rough: r*=1+rough*np.interp(np.arange(n),np.arange(0,n+20,14),rs.randn(len(np.arange(0,n+20,14))))
        for X,Y,R in zip(xs,ys,r):
            R=max(R,.35); s.d.ellipse([X-R,Y-R,X+R,Y+R],fill=c)
    def ell(s,cx,cy,rx,ry,c): a=s.P([(cx-rx,cy-ry),(cx+rx,cy+ry)]); s.d.ellipse([*a[0],*a[1]],fill=c)
    def out(s):
        a=np.asarray(s.im).astype(np.float32)/255; a=a.copy(); a[...,:3]*=a[...,3:]
        H,W=a.shape[0]//SS,a.shape[1]//SS; a=a[:H*SS,:W*SS].reshape(H,SS,W,SS,4).mean((1,3)); return a   # 预乘
def spl(pts,n=300,closed=False,s=0):
    p=np.array(pts,float); 
    if closed: p=np.r_[p,p[:1]]
    tck,_=splprep(p.T,s=s,per=closed,k=min(3,len(p)-1)); return np.array(splev(np.linspace(0,1,n),tck)).T.tolist()
z3=lambda L:[(85+a/14,245+b/14) for a,b in L]
S={}   # 名字 → (数组, 封面坐标框)
def put(n,l): S[n]=(l.out(),[l.x,l.y,l.w,l.h])

# ---- 猫（身子；两只耳朵单独）
c=Lay(98,254,66,72,11)
body=spl(z3([(290,1040),(250,960),(230,850),(235,740),(255,640),(290,560),(335,480),(395,418),(465,375),(540,353),(610,352),(660,366),(702,384)]),160)
head=spl(z3([(702,384),(725,345),(770,308),(830,282),(880,276),(930,290),(975,308),(1015,347),(1040,400),(1050,450),(1053,500),(1036,545),(1000,575),(930,603)]),120)
chest=spl(z3([(930,603),(925,660),(905,725),(872,788),(842,820)]),50)
paw=spl(z3([(842,820),(880,828),(876,858),(826,890),(772,886)]),40)
bot=spl(z3([(772,886),(740,960),(690,1020),(640,1045),(560,1052),(480,1058),(390,1066),(290,1040)]),80)
c.poly(body+head+chest+paw+bot,CREAM); keep=c.im.getchannel('A').copy()
# 空摺：压出来的毛，几乎看不见
for i in range(520):
    a=rs.rand()*2*math.pi; r=math.sqrt(rs.rand()); x=127+24*r*math.cos(a); y=296+25*r*math.sin(a); th=math.atan2(y-296,(x-127))+math.pi/2+rs.randn()*.2; l=1.2+rs.rand()*1.6
    c.line([(x,y),(x+math.cos(th)*l,y+math.sin(th)*l)],.11,(226,208,178,255))
c.im.putalpha(keep)
c.d=ImageDraw.Draw(c.im)
sh=spl(z3([(300,1030),(262,950),(246,850),(262,740),(300,840),(330,960),(400,1040)]),60,True); c.poly(sh,(238,223,194,255))
hq=spl(z3([(575,632),(630,602),(690,596),(733,632),(760,692),(773,770),(770,850),(750,930),(720,990),(672,1033),(600,1052),(500,1056)]),140)
c.poly(z3([(772,770),(770,850),(750,930),(772,886),(842,820),(872,788),(800,800)]),(236,220,190,255))
c.line(body,.95,taper=.4,rough=.1); c.line(head,.75,taper=.4,rough=.12); c.line(chest,.7,taper=.5); c.line(paw,.8,taper=.3); c.line(hq,1.05,taper=.75,rough=.08)
c.line(spl(z3([(842,822),(800,838),(772,852)]),20),.6,taper=.5); c.line(spl(z3([(860,850),(838,872)]),10),.4)
c.line(spl(z3([(706,418),(738,391),(772,381),(797,396)]),30),.62,taper=.8)
for a,b in [((1005,425),(1046,436)),((1000,470),(1050,476)),((1002,515),(1048,512)),((985,550),(1025,545)),((990,448),(1022,452))]: c.line(z3([a,b]),.42,taper=.7)
tail=spl(z3([(318,1066),(325,1010),(362,985),(420,984),(470,1000),(488,1040),(462,1072),(410,1092),(350,1088)]),60,True); c.poly(tail,(138,132,116,255)); c.line(tail+tail[:1],.45,(70,62,50,255))
for a,b in [((380,935),(398,960)),((410,950),(432,995)),((446,975),(470,1005)),((488,975),(470,1015)),((345,975),(352,1010)),((372,1010),(365,1070)),((410,1010),(408,1078)),((446,1020),(440,1072))]: c.line(z3([a,b]),.55,(52,44,36,255),taper=.6)
put('cat',c)
c=Lay(143,250,16,20,12); e1=z3([(845,288),(862,235),(884,196),(893,250),(890,290)]); c.poly(e1,CREAM); c.line(e1[:4],.55,taper=.3); put('earL',c)
c=Lay(143,250,16,20,12); e2=z3([(864,296),(905,232),(955,160),(944,235),(934,312)]); c.poly(e2,CREAM); c.poly(z3([(925,240),(948,185),(940,240),(930,300),(915,300)]),(232,205,180,255)); c.line(e2,.62,taper=.2); c.line(z3([(934,312),(918,346)]),.5,taper=.5); put('earR',c)

# ---- 毛巾和碗
z2=lambda L:[(a/5,240+b/5) for a,b in L]
c=Lay(237,338,82,98,7); W=(236,243,236,255); BL=(176,203,214,255); NV=(28,40,92,255)
sh=z2([(1250,590),(1330,565),(1440,533),(1465,560),(1500,560),(1505,610),(1430,640),(1350,665),(1325,690),(1340,760),(1335,850),(1332,935),(1305,955),(1290,945),(1265,920),(1240,905),(1212,870),(1208,840),(1225,780),(1235,650)])
c.poly(spl(sh,220,True,s=1.2),W)
c.poly(z2([(1240,640),(1275,600),(1290,700),(1255,860),(1230,850),(1222,800)]),BL); c.poly(z2([(1300,640),(1430,590),(1500,590),(1500,612),(1350,664),(1318,690)]),BL); c.poly(z2([(1285,790),(1308,780),(1306,930),(1286,935)]),BL)
c.poly(z2([(1218,752),(1312,676),(1310,745),(1212,806)]),NV)
for y in (0,.33,.66): 
    for i in range(5):
        a=1225+i*17; b=790-i*13.5-y*50+14; c.line(z2([(a,b),(a+9,b-7)]),.7,(210,224,230,255))
c.line(spl(sh,220,True,s=1.2),.55,rough=.15)
for L in ([(1275,596),(1262,690)],[(1420,560),(1330,600),(1300,650),(1290,690)],[(1500,585),(1400,600),(1330,650),(1312,690)],[(1255,800),(1258,850),(1240,905)],[(1290,780),(1284,860),(1290,940)],[(1315,745),(1308,850),(1312,930)],[(1212,842),(1262,836),(1268,860)]): c.line(spl(z2(L),40),.42,taper=.6)
put('towel',c)
c=Lay(296,336,32,34,9); 
b=spl(z2([(1497,520),(1540,503),(1590,505),(1632,522),(1626,580),(1600,625),(1565,642),(1528,630),(1506,590)]),160,True); c.poly(b,NV)
for i in range(70):
    a=rs.rand()*6.28; r=rs.rand()**.5; x=(1565+58*r*math.cos(a))/5; y=240+(580+50*r*math.sin(a))/5; c.line([(x,y),(x+rs.randn()*.8,y+rs.randn()*.8)],.5,(196,212,226,255))
c.poly(spl(z2([(1497,520),(1540,504),(1590,505),(1632,522),(1590,545),(1540,546)]),100,True),(240,238,222,255)); c.line(spl(z2([(1497,520),(1540,546),(1590,545),(1632,522)]),50),.5); c.line(b+b[:1],.6); put('bowl',c)

# ---- 红签、落款：字从原图放大后重新描边
def label(n,x0,y0,x1,y1,k,red2=None):
    r=src[y0:y1,x0:x1]; big=cv2.resize(r,None,fx=k,fy=k,interpolation=cv2.INTER_CUBIC); lum=big[...,0]
    lum=cv2.bilateralFilter(np.clip(lum,0,255).astype(np.float32),9,40,k*.6); lum=gaussian_filter(lum,k*.13)
    th=(132 if n=='sign' else 172); ink=np.clip((th-lum)/18,0,1)[...,None]; red=np.array([214,48,36.]) if red2 is None else np.array(red2,float)
    base=np.ones_like(big)*red
    if n=='seal2':
        g=gaussian_filter(big[...,1],k*.5)[...,None]; base=base*(1-np.clip((g-75)/40,0,1))+np.array([226,98,78.])*np.clip((g-75)/40,0,1)
    m=np.zeros(big.shape[:2]);p=int(k*.5); m[p:-p,p:-p]=1; ink=ink*m[...,None];  a=base*(1-ink)+np.array([42,26,22.])*ink; m=gaussian_filter(m,.8)[...,None]
    S[n]=(np.concatenate([a/255*m,m],2).astype(np.float32),[x0,y0,x1-x0,y1-y0])
label('seal1',319,3,340,96,6); label('seal2',271,13,319,64,6); label('sign',325,366,348,444,6)

# ---- 裙板上的麻雀纹：实的、勾线的
def emb(n,solid):
    c=Lay(-14,-11,28,23,7); col=(240,232,212,255)
    f=(lambda p:(c.poly(p,col))) if solid else (lambda p:c.line(p+p[:1],.75,(214,210,200,255),rough=.1))
    def arc(r0,r1,a0,a1,cx=0,cy=2):
        t=np.linspace(a0,a1,24); return [(cx+r1*math.cos(q),cy+r1*math.sin(q)*.95) for q in t]+[(cx+r0*math.cos(q),cy+r0*math.sin(q)*.95) for q in t[::-1]]
    f(arc(6.8,11.3,-2.18,-.96)); f(arc(5.4,12.2,-3.05-.35,-2.42)); f(arc(5.4,12.2,-.72,.26)); f(arc(3.1,6.0,-2.75,-.39)); f(arc(0,2.6,0,6.28,0,1.5) if not solid else arc(0,2.4,0,6.28,0,2)); f([(-2.4,5.6),(2.4,5.6),(0,8.9)]); put(n,c)
emb('emb1',1); emb('emb2',0)
# 地上的纸包和簪子
c=Lay(44,420,60,50,6)
for i in range(4):
    a=z2([(238-i*4,925+i*42),(262,922+i*42),(470-i*24,1000+i*34),(500-i*30,1022+i*32),(485-i*30,1056+i*30),(430-i*26,1040+i*32),(236,972+i*40)]); c.poly(a,(243,234,213,255)); c.line(a+a[:1],.4)
    c.line(z2([(300+i*10,945+i*40),(255+i*8,985+i*38)]),.7,(120,60,50,255))
for x,y,r in ((425,945,30),(415,1035,24),(345,1062,22),(290,1090,20),(262,1106,20)):
    for q in range(14):
        a=q/14*6.28; c.line(z2([(x,y),(x+r*math.cos(a),y+r*math.sin(a))]),.5,(168,44,38,255) if q%3 else (238,226,206,255))
    c.ell(x/5,240+y/5,1.4,1.4,(110,30,28,255))
c.line(z2([(425,950),(418,990)]),.5); put('pins',c)

# ---- 富士
c=Lay(60,155,160,42,7); L=[(66,196),(84,189),(100,184.5),(112,178.5),(122,171.5),(130,165.5),(134,163)]; R=[(151,163),(157,167),(166,174),(176,180),(190,185),(206,190),(218,196)]
top=[(134,163),(138,162.6),(143,163.2),(147,162.5),(151,163)]; sl=spl(L,80)+top+spl(R,80); c.poly(sl+[(218,197),(66,197)],(246,236,208,255))
for i in range(46):
    u=rs.rand(); sd=rs.choice([-1,1]); x=143+sd*(6+u*46); y0=np.interp(x,[p[0] for p in sl],[p[1] for p in sl])+1; l=(3+rs.rand()*9)*(.4+u*.6); c.line([(x,y0+.5),(x+sd*l*.9,y0+l*.72)],.22,(206,204,196,255),taper=.8)
c.line(sl,.5,(66,58,52,255),rough=.12); put('fuji',c)

# ---- 远山＋树丛（一长条，左右能接）；树丛是一笔一笔的
GR=(126,119,106,255)
def scrib(c,x,y,r,n,col=(38,34,28,255),w=.42):
    for i in range(n):
        a=rs.rand()*6.28; q=r*rs.rand()**.6; X=x+q*math.cos(a)*1.25; Y=y+q*math.sin(a)*.75; b=rs.rand()*6.28; l=.7+rs.rand()*1.1
        c.line(spl([(X,Y),(X+math.cos(b)*l,Y+math.sin(b)*l*.7),(X+math.cos(b+1.3)*l*1.7,Y+math.sin(b+1.3)*l)],7),w,col)
c=Lay(0,178,340,38,5.9); t=np.linspace(0,340,700); w=2*math.pi/340
hy=189-2.2*np.sin(t*w*5+.6)-1.5*np.sin(t*w*11)-.7*np.sin(t*w*23+2)
c.poly(list(zip(t,hy))+[(340,216),(0,216)],(122,121,118,255)); c.line(list(zip(t,hy)),.45,(60,56,52,255),rough=.2)
for i in range(40):
    x=rs.rand()*340; y=np.interp(x,t,hy)+.6; c.line([(x,y),(x+2.4+rs.rand()*3,y+2+rs.rand()*3)],.25,(74,72,70,255),taper=.8)
ty=195-1.6*np.sin(t*w*7+2)-1.4*np.sin(t*w*17)-5.5*np.clip(np.sin(t*w*2-1.9),0,1); c.poly(list(zip(t,ty))+[(340,216),(0,216)],GR)
for i in range(210):
    x=rs.rand()*340; T=np.interp(x,t,ty); y=T+rs.rand()**1.3*(211-T); dark=math.sin(x*w*2-1.9)>.3
    for dx in (-340,0,340):
        if -8<x+dx<348: scrib(c,x+dx,y,3.4,26 if dark else 15,(34,31,26,255) if dark else (58,53,45,255),.5 if dark else .4)
for i in range(120):
    x=(rs.rand()*.32+.33)*340; c.line([(x,208+rs.rand()),(x,214)],.28,(44,40,34,255))
put('trees',c)
# ---- 芦苇垄
c=Lay(0,226,220,28,7); 
for i in range(1500):
    x=rs.rand()*220; h=(5+7*rs.rand())*(1+.35*math.sin(x*2*math.pi/220*3)); y=250+rs.rand()*2; ln=rs.randn()*.28; col=(36,33,28,255) if rs.rand()<.65 else (92,86,72,255)
    for dx in (-220,0,220):
        if -9<x+dx<229: c.line(spl([(x+dx,y),(x+dx+ln*h*.4,y-h*.6),(x+dx+ln*h*1.1+rs.randn()*.3,y-h)],9),.42,col,taper=.7)
put('reed',c)
# ---- 近草
c=Lay(0,0,60,26,9)
for i in range(120):
    x=30+rs.randn()*11; h=9+13*rs.rand(); ln=(x-30)/30+rs.randn()*.16; c.line(spl([(x,26),(x+ln*h*.3,26-h*.6),(x+ln*h,26-h*(1-.2*abs(ln)))],12),.55,[(34,66,52,255),(46,88,68,255),(30,42,34,255)][rs.randint(3)],taper=.8)
put('grass',c)
# ---- 枯树
c=Lay(60,214,44,76,7)
def br(x,y,a,l,w,d):
    X=x+math.cos(a)*l; Y=y+math.sin(a)*l; c.line(spl([(x,y),((x+X)/2+rs.randn()*.4,(y+Y)/2),(X,Y)],14),w,(52,48,40,255))
    if d: [br(X,Y,a+q+rs.randn()*.16,l*(.7+rs.rand()*.18),w*.7,d-1) for q in ((-.42,.36) if d>1 else (-.5,0,.45))]
for x,a in ((78,-1.75),(82,-1.45),(86,-1.2)): br(x,288,a,17,1.1,5)
put('bare',c)
# ---- 田里的人
c=Lay(0,0,30,14,14)
for x,h,b in ((4,9,.3),(9,10,-.2),(13,8.4,.5),(18,9.6,0),(24,8,.4)):
    c.poly(spl([(x-1.4,13),(x-1.7+b,13-h*.5),(x-.8+b,13-h*.74),(x+.8+b,13-h*.74),(x+1.7+b,13-h*.45),(x+1.5,13)],40,True),(44,38,32,255)); c.ell(x+b,13-h*.85,.95,1,(44,38,32,255)); c.line([(x-2.2+b,13-h*.9),(x+2.2+b,13-h*.9)],.5,(44,38,32,255))
put('folk',c)

# ---- 村子
YL=(236,205,98,255)
def thatch(c,pts,col,ridge,dn,n=150,dc=(150,116,44,255)):
    c.poly(pts,col); a=np.array(pts); 
    from matplotlib.path import Path
    P=Path(a); x0,y0=a.min(0); x1,y1=a.max(0); k=0
    while k<n:
        x=x0+rs.rand()*(x1-x0); y=y0+rs.rand()*(y1-y0); u=(x-ridge)/(x1-x0); l=1.5+rs.rand()*3.5; q=(x+u*l*dn,y+l*.8)
        if P.contains_point((x,y)) and P.contains_point(q): c.line([(x,y),q],.24,dc,taper=.7)
        k+=1
    c.line(list(pts)+[pts[0]],.55,rough=.15)
def wall(c,x0,x1,y0,y1,step,dark=(92,70,48,255)):
    c.poly([(x0,y0),(x1,y0),(x1,y0+3.2),(x0,y0+3.2)],(84,68,50,150))
    x=x0
    while x<x1: c.line([(x,y0),(x,y1)],.3,dark,rough=.3); x+=step
    for y in (y0+(y1-y0)*.42,y0+(y1-y0)*.8): c.poly([(x0,y),(x1,y),(x1,y+1.3),(x0,y+1.3)],(116,82,54,255)); c.line([(x0,y),(x1,y)],.25); c.line([(x0,y+1.3),(x1,y+1.3)],.25)
    c.line([(x0,y0),(x0,y1)],.6); c.line([(x1,y0),(x1,y1)],.6)
c=Lay(164,290,90,75,6)
c.poly([(196,322),(244,322),(244,365),(196,365)],(196,178,140,255)); wall(c,196,244,323,365,3.4); thatch(c,[(187,316),(204,303),(231,303.5),(252,320),(249,324),(192,322)],YL,217,1.6,260)
for i in range(14): c.line([(204+i*2,303.6),(206.5+i*2,301.6)],.5)
for i in range(60): x=188+i*1.05; y=np.interp(x,[187,200,249],[316.5,322,323]); c.line([(x,y),(x+rs.randn()*.4,y+1.5+rs.rand())],.35,(120,90,36,255))
put('roofA',c)
c=Lay(160,290,56,60,5); c.poly([(172,309),(204,309),(204,350),(172,350)],(120,116,88,255)); wall(c,172,204,310,350,3.1,(74,70,50,255)); thatch(c,[(166,310),(186,296),(199,296),(211,305),(206,311)],(148,142,96,255),190,1.5,160,(96,90,56,255)); put('roofB',c)
c=Lay(236,270,66,90,6); c.poly([(243,298),(282,296),(282,360),(243,360)],(206,192,160,255)); wall(c,270,282,298,360,3); c.poly([(245,303),(256,303),(256,307.6),(245,307.6)],(250,246,228,255)); c.line([(250.5,303),(250.5,308)],.5); c.line([(243,308.6),(270,308.6)],.7)
for i in range(16): c.line([(243.5+i*1.7,310),(243.5+i*1.7,330)],.4)
thatch(c,[(240,299),(262,283),(275,277),(285,275.6),(296,284),(280,291),(273,300)],YL,268,-1.2,260); c.line([(262,283),(279,279),(272,299)],.4); c.line([(283,276),(270,288)],.4); put('hut0',c)
c=Lay(222,280,100,70,5)
for (x,y,r,n) in [(292,291,7,70),(284,297,6,60),(300,287,8,80),(310,288,8,80),(280,304,4,40),(236,318,7,70),(244,320,6,60),(230,315,4,30),(312,296,8,70),(298,297,7,60)]:
    for q in range(10): a=q*.63; c.ell(x+r*.8*math.cos(a),y+r*.5*math.sin(a),r*.45,r*.3,(32,66,48,255))
    c.ell(x,y,r,r*.55,(32,66,48,255)); scrib(c,x,y,r,n,(16,32,26,255),.5); scrib(c,x,y-1,r,n//3,(66,110,80,255),.35)
put('pine',c)
c=Lay(244,290,100,90,4); thatch(c,[(246,334),(290,305),(316,293),(340,306),(344,380),(262,380)],(128,82,66,255),300,-1.4,40)
for i in range(26):
    y=300+i*3; x0=np.interp(y,[293,305,334],[316,290,246]); c.line([(x0+1,y),(343,y+4)],.36,(74,44,36,255),rough=.4)
put('roofC',c)
# ---- 田尽头的屋（坐标是世界单位，窗洞 36×54，中心在 0,0）
c=Lay(-62,-72,124,112,8)
c.poly([(-42,-34),(42,-34),(42,38),(-42,38)],(226,208,170,255))
for i in range(900):
    x=-42+rs.rand()*84; y=-34+rs.rand()*72; c.line([(x,y),(x+rs.randn()*1.2,y+rs.randn()*.4)],.12,(204,182,140,255))
for x in (-41,-22.5,22.5,41): c.poly([(x-1.6,-36),(x+1.6,-36),(x+1.6,38),(x-1.6,38)],(134,84,56,255)); c.line([(x-1.6,-36),(x-1.6,38)],.3); c.line([(x+1.6,-36),(x+1.6,38)],.3)
for y in (-31,31): c.poly([(-42,y-1.6),(42,y-1.6),(42,y+1.6),(-42,y+1.6)],(150,96,64,255)); c.line([(-42,y-1.6),(42,y-1.6)],.3); c.line([(-42,y+1.6),(42,y+1.6)],.3)
thatch(c,[(-58,-31),(-30,-66),(30,-66),(58,-31),(52,-27),(-52,-27)],YL,0,1.5,1100); 
for i in range(26): c.line([(-29+i*2.3,-66),(-27+i*2.3,-69.5)],.7)
for i in range(130): x=-55+i*.85; c.line([(x,-28),(x+rs.randn()*.5,-25.5+rs.rand()*1.6)],.4,(110,82,34,255))
c.poly([(-50,37),(50,37),(54,40),(-54,40)],(74,68,54,255)); put('house',c)
# ---- 雁：四个翅位
for i,f in enumerate((-.9,-.25,.45,.95)):
    c=Lay(-10,-8,20,16,8); k=(40,36,32,255); c.poly(spl([(-8.6,.2),(-5,-.7),(0,-1.1),(4,-.6),(6.5,-.9),(8.6,-1.3),(9.2,-.8),(7,.1),(3.5,1),(-1,1.2),(-5,.7)],80,True),k)
    c.poly(spl([(2.6,-.4),(1.6,f*3.5-1),(-1.2,f*6.8),(-4.4,f*7),(-3,f*3.2),(-1.8,.3)],60,True),k); c.poly(spl([(2.9,-.5),(3.4,f*3-1.2),(2.8,f*5.4-1),(.4,f*5.6-.6),(.9,f*2.4),(.8,.2)],60,True),(66,60,54,255)); put('goose%d'%i,c)
# ---- 屏风的黑缎边：从原图里描出来，上下能接
x0,x1,y0,y1=20,41,96,216; r=src[y0:y1,x0:x1].mean(2); k=7; b=cv2.resize(r,None,fx=k,fy=k,interpolation=cv2.INTER_CUBIC); b=gaussian_filter(b,2.2); m=np.clip((b-gaussian_filter(b,60)+6)/9,0,1)
n=64; a=np.linspace(0,1,n)[:,None]; m[:n]=m[:n]*a+m[-n:]*(1-a); m=m[:-n]; col=np.array([25,27,31.])*(1-m[...,None])+np.array([68,74,82.])*m[...,None]
S['silk']=(np.concatenate([col/255,np.ones_like(col[...,:1])],2).astype(np.float32),[20,96,21,112])


# ================= 从高清扫描 print.jpg 里抠的层（盖掉上面手描的同名层） =================
PR=np.asarray(Image.open(OUT+'../print.jpg').convert('RGB')).astype(np.float32); PK=1365/360
def crop(x0,y0,x1,y1,k=2):   # 封面坐标 → 放大 k 倍的扫描
    a=PR[int(round(y0*PK+109)):int(round(y1*PK+109)),int(round(x0*PK)):int(round(x1*PK))]; b=cv2.resize(a,None,fx=k,fy=k,interpolation=cv2.INTER_LANCZOS4); return np.clip(b+(b-gaussian_filter(b,(1.6,1.6,0)))*.5,0,255)
def add(n,rgb,al,box): S[n]=(np.dstack([rgb/255*al[...,None],al]).astype(np.float32),box)
def cut(n,pts,org,sc,m=2.0,grow=1.1,band=1.6,smooth=True,grab=True):
    P=np.array([(org[0]+a/sc,org[1]+b/sc) for a,b in pts]); x0,y0=P.min(0)-m; x1,y1=P.max(0)+m; rgb=crop(x0,y0,x1,y1); H,W=rgb.shape[:2]; k=PK*2
    q=np.array(spl(P.tolist(),400,True,s=.4) if smooth else P); q=np.stack([(q[:,0]-x0)*k,(q[:,1]-y0)*k],1).astype(np.int32)
    M=np.zeros((H,W),np.uint8); cv2.fillPoly(M,[q],1); E=lambda r:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*int(r*k)+1,)*2)
    if grab:
        g=np.full((H,W),cv2.GC_BGD,np.uint8); g[cv2.dilate(M,E(grow))>0]=cv2.GC_PR_FGD; g[cv2.erode(M,E(band))>0]=cv2.GC_FGD; cv2.grabCut(rgb.astype(np.uint8),g,None,np.zeros((1,65)),np.zeros((1,65)),4,cv2.GC_INIT_WITH_MASK)
        M=((g==1)|(g==3)).astype(np.uint8); M=cv2.morphologyEx(M,cv2.MORPH_OPEN,E(.4)); M=cv2.morphologyEx(M,cv2.MORPH_CLOSE,E(.9))
        c,l,st,_=cv2.connectedComponentsWithStats(M); M=(l==1+st[1:,4].argmax()).astype(np.uint8)
    al=np.clip((gaussian_filter(M.astype(np.float32),2.0)-.42)*4,0,1); return rgb,al,[x0,y0,W/k,H/k]
C0=((95,245),12.89); T0=((236,335),9.86)
rgb,al,b=cut('cat',[(160,490),(240,385),(320,330),(410,322),(470,335),(500,318),(530,322),(560,300),(610,265),(655,250),(735,278),(790,310),(825,360),(838,420),(835,480),(815,515),(740,570),(725,630),(690,710),(665,752),(690,768),(690,800),(640,825),(578,835),(560,870),(520,930),(470,960),(340,972),(300,1005),(240,1022),(180,1005),(130,960),(115,910),(90,860),(75,760),(85,640),(110,570)],*C0,grab=False)
add('cat',rgb,al,b)
rgb,al,b=cut('earR',[(655,285),(700,215),(750,152),(747,210),(735,280),(722,338),(706,334),(690,300)],*C0,smooth=False,grab=False); add('earR',rgb,al,b)
rgb,al,b=cut('earL',[(610,275),(650,210),(690,166),(692,205),(676,248),(655,275)],*C0,smooth=False,grab=False); add('earL',rgb,al,b)
rgb,al,b=cut('towel',[(108,268),(122,240),(150,214),(250,180),(400,148),(490,116),(520,126),(556,168),(622,180),(630,230),(642,276),(560,302),(420,338),(345,372),(324,400),(320,500),(318,590),(328,680),(306,718),(302,918),(255,893),(236,960),(176,908),(172,872),(134,886),(58,820),(50,775),(70,650),(86,520),(98,400)],*T0,smooth=False,grab=False); add('towel',rgb,al,b)
rgb,al,b=cut('bowl',[(779,52),(740,55),(690,64),(645,84),(620,112),(622,170),(634,225),(655,265),(690,298),(722,314),(730,332),(779,336)],*T0,smooth=False,grab=False)
w_=int((236+777/9.86-b[0])*PK*2); rgb=np.concatenate([rgb[:,:w_],rgb[:,:w_][:,::-1]],1); al=np.concatenate([al[:,:w_],al[:,:w_][:,::-1]],1); al[:,w_-14:w_+14]=np.maximum(al[:,w_-14:w_-13],al[:,w_+13:w_+14]); add('bowl',rgb,al,[b[0],b[1],rgb.shape[1]/PK/2,b[3]])
D=1.01942
def disp(x0,y0,x1,y1): return [x0*D/PK,(y0*D-109)/PK,x1*D/PK,(y1*D-109)/PK]
for n,bx in (('seal1',(1187,119,1262,464)),('seal2',(1010,155,1184,346)),('sign',(1213,1470,1289,1756))):
    q=disp(*bx); rgb=crop(*q,1.7); al=np.zeros(rgb.shape[:2],np.float32); al[3:-3,3:-3]=1; al=gaussian_filter(al,1); add(n,rgb,al,[q[0],q[1],q[2]-q[0],q[3]-q[1]])
for n,bx in (('emb1',(204,1442,296,1510)),('emb2',(386,1519,486,1606))):
    q=disp(*bx); rgb=crop(*q); L=rgb.mean(2); al=np.clip((L-75)/90,0,1).astype(np.float32); rgb=np.maximum(rgb,[205,198,180]); add(n,rgb,al,[q[0],q[1],q[2]-q[0],q[3]-q[1]])
q=disp(177,1672,382,1850); rgb=crop(*q); gd=np.abs(rgb-np.array([44,118,98.])).max(2); gd=np.minimum(gd,255); L=rgb.mean(2); fg=((rgb[...,0]>110)|(L<58)).astype(np.uint8); fg=cv2.morphologyEx(fg,cv2.MORPH_CLOSE,np.ones((9,9),np.uint8)); fg=cv2.morphologyEx(fg,cv2.MORPH_OPEN,np.ones((3,3),np.uint8)); c_,l_,st,_=cv2.connectedComponentsWithStats(fg); fg=np.isin(l_,[i for i in range(1,c_) if st[i,4]>260]).astype(np.float32)
add('pins',rgb,np.clip((gaussian_filter(fg,1.3)-.4)*4,0,1),[q[0],q[1],q[2]-q[0],q[3]-q[1]])
q=disp(84,300,151,880); rgb=crop(*q,1.4); n_=80; a_=np.linspace(0,1,n_)[:,None,None]; rgb[:n_]=rgb[:n_]*a_+rgb[-n_:]*(1-a_); rgb=rgb[:-n_]; add('silk',rgb,np.ones(rgb.shape[:2],np.float32),[20.4,96,20.6,112])
# 远山树丛、赶庙会的人：窗棂挡住的几条，用右边一段接着画
POST=[(97,107.6),(136.6,147.4),(176.6,187.2),(216.6,227.4),(256.6,267)]
def unpost(x0,y0,x1,y1,d=12.5):
    k=PK*2; a=crop(x0,y0,x1+16,y1); W=int((x1-x0)*k)
    for p,q in POST:
        i,j=int((p-x0)*k),int((q-x0)*k); sh_=int(d*k); f_=10
        if j<0 or i>W: continue
        i=max(i,0); m=np.zeros(a.shape[1],np.float32); m[i:j]=1; m=np.clip(gaussian_filter(m,3)*2,0,1)[None,:,None]; src_=np.roll(a,-sh_,1); a=a*(1-m)+src_*m
    return a[:,:W]
x0,x1,y0,y1=71,290,178,215; a=unpost(x0,y0,x1,y1); mx,mn=a.max(2),a.min(2); gray=((mx-mn)<38)&(mx<172); H,W=gray.shape
g=cv2.morphologyEx(gray.astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3),np.uint8)); c_,l_,st,_=cv2.connectedComponentsWithStats(g); g=(l_==1+st[1:,4].argmax()); top=np.where(g.any(0),g.argmax(0),H//5).astype(float); top=np.minimum(top,9*PK*2+18)
from scipy.ndimage import median_filter
rd=(a[...,0]-a[...,2]>34)[...,None]; a=np.where(rd,np.minimum(a.mean(2,keepdims=True)*.5,60)*np.array([1,.95,.86]),a); tm=median_filter(top,9); al=np.clip(np.arange(H)[:,None]-tm[None]+1,0,1).astype(np.float32); add('trees',a,al,[x0,y0,x1-x0,y1-y0])
x0,x1,y0,y1=80,290,226,252.5; a=unpost(x0,y0,x1,y1); L=a.mean(2); al=np.clip((92-L)/34,0,1).astype(np.float32); a=np.minimum(a,[62,56,48]); fade=np.ones(L.shape[0]); fade[:10]=np.linspace(0,1,10); al*=fade[:,None]; add('crowd',a,al,[x0,y0,x1-x0,y1-y0])
# 三棵田里的灌木（窗棂之间完整的那棵）
x0,x1,y0,y1=187.6,217,270,304; a=crop(x0,y0,x1,y1); L=a.mean(2); al=np.clip((62-L)/20,0,1).astype(np.float32); h_,w2=al.shape; yy,xx=np.mgrid[0:h_,0:w2]; al*=np.clip((h_*.80-(yy))/16,0,1); al*=np.clip(np.minimum(xx,w2-xx)/8,0,1); add('bush',np.minimum(a,[40,52,44]),al,[x0,y0,x1-x0,y1-y0])
S.pop('reed'); S.pop('folk')

# ---- 装进 2048×2048
pad=6; uv={}
ROOM=['bush','cat','earL','earR','towel','bowl','seal1','seal2','sign','emb1','emb2','pins','silk','goose0','goose1','goose2','goose3']
def pack(order,HM):
    sk_=np.zeros(512,int); o={}
    for n in order:
        h,w=S[n][0].shape[:2]; c=-(-(w+pad*2)//4); X=[(sk_[i:i+c].max(),i) for i in range(0,512-c+1)]; y,x=min(X); sk_[x:x+c]=y+h+pad*2; o[n]=(x*4,y)
    return sk_.max(),o
for pg,names,HM in ((0,ROOM,1024),(1,[n for n in S if n not in ROOM],2048)):
    base=sorted(names,key=lambda n:-S[n][0].shape[0]); best=None
    for t in range(1500):
        r_=np.random.RandomState(t); od=sorted(base,key=lambda n:base.index(n)+r_.randn()*(0 if t==0 else 2.5)); q=pack(od,HM)
        if best is None or q[0]<best[0]: best=q
        if best[0]<=HM: break
    print('page',pg,best[0],HM); assert best[0]<=HM
    AT=np.zeros((HM,2048,4),np.float32)
    for n,(x,y) in best[1].items():
        a,b=S[n]; h,w=a.shape[:2]; AT[y+pad:y+pad+h,x+pad:x+pad+w]=a
        if n in(): AT[y+pad:y+pad+h,x:x+pad]=a[:,-pad:]; AT[y+pad:y+pad+h,x+pad+w:x+w+2*pad]=a[:,:pad]
        if n=='silk': AT[y:y+pad,x+pad:x+pad+w]=a[-pad:]; AT[y+pad+h:y+h+2*pad,x+pad:x+pad+w]=a[:pad]
        uv[n]=[pg,*[round((x+pad)/2048,5),round((y+pad)/HM,5),round(w/2048,5),round(h/HM,5)],*[round(float(v),2) for v in b]]
    al=AT[...,3:]; rgb=np.where(al>.003,AT[...,:3]/np.maximum(al,.003),0); f=AT[...,:3]
    for s_ in (1.5,4,10):
        bf=gaussian_filter(f,(s_,s_,0)); bw=gaussian_filter(al,(s_,s_,0)); rgb=np.where((al<.02)&(rgb.sum(2,keepdims=True)==0)&(bw>2e-3),bf/np.maximum(bw,1e-4),rgb)
    im=Image.fromarray((np.clip(np.concatenate([rgb,al],2),0,1)*255+.5).astype(np.uint8)); im.save(OUT+('room','land')[pg]+'.webp',quality=82,alpha_quality=90,method=6,exact=True)

# ---- 纹理砖：R 田垄的墨线，G 木纹，B 纸纹；都能四方连续
N=1024; 
def noise(sx,sy,seed): return (lambda q:(q-q.mean())/q.std())(gaussian_filter(np.random.RandomState(seed).randn(N,N),(sy,sx),mode='wrap'))
f=Image.new('L',(N*2,N*2),0); d=ImageDraw.Draw(f)
for i in range(30):
    y=(i+.5+rs.randn()*.2)*N*2/30; x=-100
    ph=rs.rand(3)*6.28
    while x<N*2+100:
        l=80+rs.rand()*420; q=np.arange(x,x+l,10); yy=y+7*np.sin(q*2*math.pi/(N*2)*2+ph[0])+4*np.sin(q*2*math.pi/(N*2)*5+ph[1])
        for w,o in ((rs.randint(2,7),0),): 
            for dx in (-2*N,0,2*N): d.line([(a+dx,b) for a,b in zip(q,yy)],fill=150+rs.randint(100),width=int(w))
        x+=l+rs.rand()*60
for i in range(2600):
    x,y=rs.rand(2)*N*2; h=6+rs.rand()*16
    for dx in (-2*N,0,2*N): d.line([(x+dx,y),(x+dx+rs.randn()*4,y-h)],fill=120+rs.randint(130),width=rs.randint(2,5))
R=np.asarray(f.resize((N,N),1)).astype(float)
warp=noise(180,40,3)*7; yy,xx=np.mgrid[0:N,0:N]; rings=np.sin((yy/N*2*math.pi*22)+warp)*.5+.5; g=rings**3*.5+noise(60,.8,4)*.09+.25; g=np.clip(g,0,1)*200+20
p=noise(.8,.8,5)*7+noise(9,.9,6)*6+noise(1,10,7)*5+noise(50,50,8)*5+128
Image.fromarray(np.stack([R,g,np.clip(p,0,255)],2).astype(np.uint8)).save(OUT+'tile.webp',quality=72,method=6)

# ---- 天色：取原图窗格之间每一行的中位数，雁、窗棂不算
cols=np.r_[108:136,148:176,188:216,228:256]; ramp=[]
for y in range(0,187):
    r=src[y,cols]; lum=r.sum(1); q=r[lum>=np.percentile(lum,45)]; ramp.append(np.median(q,0))
ramp=np.array(ramp); 
for y in range(118,164): ramp[y]=np.nan     # 横档和雪顶挡住的几行，两头接过去
ok=~np.isnan(ramp[:,0]); red=np.array([[250,226,196],[246,190,158],[238,120,92],[226,62,44],[214,40,30]],float)
for i,yv in enumerate((154,163,171,179,186)): ramp[yv]=red[i]; ok[yv]=True
ok[164:187]=False
for yv in (154,163,171,179,186): ok[yv]=True
ramp=np.stack([gaussian_filter(np.interp(np.arange(187),np.where(ok)[0],ramp[ok,i]),1.6) for i in range(3)],1)
top=np.array([[12,20,58],[15,30,82],[24,58,122],[60,112,166],[128,172,192],[184,208,204],[222,226,210]],float); ty_=[0,9,20,32,46,62,84]
for y in range(84): ramp[y]=[np.interp(y,ty_,top[:,i]) for i in range(3)]
ramp=np.stack([gaussian_filter(ramp[:,i],3,mode='nearest') for i in range(3)],1)
sk=[ramp[min(186,int(i*187/32))].round().astype(int).tolist() for i in range(32)]
json.dump({'uv':uv,'sky':sk},open(OUT+'atlas.json','w'),separators=(',',':'))
for n in ('room.webp','land.webp','tile.webp','atlas.json'): print(n,os.path.getsize(OUT+n))
