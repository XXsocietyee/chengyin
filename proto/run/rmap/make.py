"""一条命令出图：python3 make.py <路线数据的键> <主题> [--draft]
读 ../site/assets/rmap/<键>.js（街道、楼、水、路线）和 <键>.marks.json（镜头、水名、几处屋顶，可没有），写
  <键>-<主题>-1/2/3.webp 亮的，竖着切三张，单张 2048×1480；<键>-<主题>-0.webp 暗的，一张；<键>-z.webp 每个点有多高、是不是路面；<键>-<主题>.meta.js 路线在图上的位置
中间文件放临时目录，不进仓库。"""
import sys,os,json,subprocess,tempfile,math,numpy as np,cv2
from PIL import Image
from grade import *
H0=os.path.dirname(os.path.abspath(__file__));key,look=sys.argv[1:3];draft='--draft' in sys.argv;keep='--grade' in sys.argv;A=os.path.join(H0,'../site/assets/rmap');T=os.environ.get('RMAP_TMP') or os.path.join(tempfile.gettempdir(),'rmap');os.makedirs(T,exist_ok=True);bn=f'{T}/{key}.bin';K=LOOKS[look];raw=f'{T}/{key}-{K["wx"]}.raw';W,H=(1024,2220) if draft else (2048,4440)
run=lambda *a:subprocess.run([str(x) for x in a],check=True)
if not keep:
    run(sys.executable,f'{H0}/scene.py',f'{A}/{key}.js',key,bn)
    run('cc','-O3','-ffast-math','-march=native','-w',f'{H0}/render.c','-o',f'{T}/render','-lpthread','-lm')
S=json.load(open(bn+'.json'));mk=f'{A}/{key}.marks.json';M=json.load(open(mk)) if os.path.exists(mk) else {}
def view(c,W,H):
    pi,az,tv=math.radians(c['pitch']),math.radians(c['az']),math.tan(math.radians(c['fov']/2));fw=np.array([math.sin(az)*math.cos(pi),math.cos(az)*math.cos(pi),-math.sin(pi)]);eye=np.array([*c['at'],0])-fw*(c['height']/math.sin(pi));rt=np.array([math.cos(az),-math.sin(az),0]);up=np.array([math.sin(az)*math.sin(pi),math.cos(az)*math.sin(pi),math.cos(pi)])
    def pj(p):
        d=np.c_[np.asarray(p,float).reshape(-1,2),np.zeros(len(np.asarray(p).reshape(-1,2)))]-eye;z=np.maximum(1,np.einsum("ij,j->i",d,fw));return np.c_[(np.einsum("ij,j->i",d,rt)/z/(tv*W/H)+1)/2,(1-np.einsum("ij,j->i",d,up)/z/tv)/2]
    return pj,eye,fw,rt,up,tv
R=np.array(S['route'])
def fit():
    """没写镜头就自己摆：顺着路线最长的方向看，八站都进画面中间那一块"""
    c=R.mean(0);w=np.linalg.eigh(np.cov((R-c).T))[1][:,1];best=None
    for az0 in(math.degrees(math.atan2(w[0],w[1])),math.degrees(math.atan2(-w[0],-w[1]))):
        for da in(-14,-7,0,7,14):
            for hz in np.geomspace(260,4200,26):
                cam=dict(at=[float(v) for v in c],height=float(hz),pitch=56,az=az0+da,fov=40);q=view(cam,W,H)[0](R)
                if q[:,0].min()>.14 and q[:,0].max()<.86 and q[:,1].min()>.17 and q[:,1].max()<.86:
                    s=hz*(1 if q[0,1]>q[-1,1] else 1.15)
                    if best is None or s<best[0]:best=(s,cam)
                    break
    return best[1]
C=M.get('cam') or fit();pj,eye,fw,rt,up,tv=view(C,W,H)
if not keep:   # 分段画：一段一分钟以内，段与段之间把机器让出来。RMAP_Q 是排队用的命令，可以不给
    BN=1 if draft else 8;Q=os.environ.get('RMAP_Q','').split()
    with open(raw,'wb') as f:
        for i in range(BN):
            y0,y1=H*i//BN,H*(i+1)//BN;t=f'{raw}.p{i}'
            if not('--resume' in sys.argv and os.path.exists(t) and os.path.getsize(t)==W*(y1-y0)*36):run(*Q,f'{T}/render',bn,t,W,H,3 if draft else 10,os.environ.get('RMAP_T','4'),*C['at'],C['height'],C['pitch'],C['az'],C['fov'],K['wx'],0,y0,W,y1-y0)
            f.write(open(t,'rb').read());os.replace(t+'.lamps',raw+'.lamps');print('段',i+1,'/',BN,flush=True)
        for i in range(BN):os.remove(f'{raw}.p{i}')
L,dep,gm,rm=load(raw,W,H);la=np.fromfile(raw+'.lamps',np.float32).reshape(-1,8);L=L if K['wx']==3 else smooth(despeck(L))
CTX['route']=S['route'];lit=K['lit'](L,dep,la);dark=K['dark'](L,dep,la);im=lambda c:Image.fromarray((np.clip(c,0,1)*255+np.random.RandomState(1).rand(*c.shape).astype(np.float32)-.5).round().clip(0,255).astype(np.uint8))
def webp(img,f,cap):
    for q in(90,86,82,78,74,70,66,60,54,48):
        img.save(f,'WEBP',quality=q,method=6)
        if os.path.getsize(f)<=cap*1000:break
    print(os.path.basename(f),img.size,q,round(os.path.getsize(f)/1000),'KB')
n=3
for i in range(n):webp(im(lit[H*i//n:H*(i+1)//n]),f'{A}/{key}-{look}-{i+1}.webp',400)
webp(im(cv2.resize(dark,(944,2046),interpolation=cv2.INTER_AREA)),f'{A}/{key}-{look}-0.webp',300)
yy,xx=np.mgrid[0:H,0:W].astype(np.float32);d=fw+rt*((2*(xx[...,None]+.5)/W-1)*tv*W/H)+up*((1-2*(yy[...,None]+.5)/H)*tv);d/=np.linalg.norm(d,axis=-1,keepdims=True);z=np.clip(eye[2]+d[...,2]*dep,0,300);zz=cv2.resize(np.dstack([np.sqrt(z/300),rm,gm]).astype(np.float32),(512,1110),interpolation=cv2.INTER_AREA);webp(im(zz),f'{A}/{key}-z.webp',160)
def samp(p,st):
    p=np.asarray(p,float);l=np.r_[0,np.hypot(*np.diff(p,axis=0).T).cumsum()];k=max(2,int(l[-1]/st)+1);t=np.linspace(0,l[-1],k);return np.c_[np.interp(t,l,p[:,0]),np.interp(t,l,p[:,1])],l
r,l=samp(R,4.0);roads=[]
for nm,c,p in S['names']:
    q=samp(p,14)[0];s=pj(q);ok=(s[:,0]>-.05)&(s[:,0]<1.05)&(s[:,1]>-.02)&(s[:,1]<1.02)
    if ok.sum()>4 and c<3:roads.append([c,nm,pj(q[ok]).round(4).ravel().tolist()])
D=lambda p:float(np.linalg.norm(np.r_[p,0]-eye));sc=lambda p:float(1/D(p)*(np.linalg.norm(eye-np.r_[C['at'],0])))
from collections import defaultdict
meta=dict(W=W,H=H,tiles=n,eye=eye.round(2).tolist(),fw=fw.round(6).tolist(),rt=rt.round(6).tolist(),up=up.round(6).tolist(),tv=tv,route=pj(r).round(5).ravel().tolist(),scale=[round(sc(p),3) for p in r],stopAt=[round(float(l[i]/l[-1]),5) for i in S['stopAt']],len=round(float(l[-1])),roads=roads,water=M.get('water',[]),geo=r.round(1).ravel().tolist())
x0,y0,KX=S['at']
for w in meta['water']:
    g=lambda a:((a[0]-x0)*KX,(a[1]-y0)*110540);w['p']=pj([g(w['at']),g(w['to'])]).round(4).ravel().tolist()
if not meta['water']:   # 没人标过水名：顺着河的中线，挑画面里露出最长的一截写上
    src=open(f'{A}/{key}.js').read();rv=json.JSONDecoder().raw_decode(src[src.index('"%s"]='%key)+len(key)+4:])[0].get('rivers',[])
    for name,p in rv:
        q=pj([((a-x0)*KX,(b-y0)*110540) for a,b in samp(p,2e-4)[0]]);ok=(q[:,0]>.07)&(q[:,0]<.93)&(q[:,1]>.22)&(q[:,1]<.95);best=[];cur=[]
        for a,k in zip(q,ok):
            cur=cur+[a] if k else [];best=cur if len(cur)>len(best) else best
        if len(best)<2:continue
        best=np.array(best);l=np.r_[0,np.hypot(np.diff(best[:,0]),np.diff(best[:,1])*H/W).cumsum()];need=min(l[-1],.13*len(name));i,j=np.searchsorted(l,(l[-1]-need)/2),min(len(l)-1,np.searchsorted(l,(l[-1]+need)/2))
        if l[-1]>.06*len(name):meta['water'].append(dict(t=name,p=[*best[i].round(4).tolist(),*best[j].round(4).tolist()]))
    print('水名',[(w['t'],w['p']) for w in meta['water']])
open(f'{A}/{key}-{look}.meta.js','w').write('/* '+'© OpenStreetMap 贡献者（ODbL）。proto/run/rmap/make.py 生成 */\n(window.RMAPDATA=window.RMAPDATA||{})["%s-%s"]=%s;\n'%(key,look,json.dumps(meta,ensure_ascii=False,separators=(',',':'))))
save(f'{T}/{key}-{look}-lit.jpg',lit);save(f'{T}/{key}-{look}-dark.jpg',dark);print('好了',C)
if not os.environ.get('RMAP_KEEP'):   # 几百兆的中间数据，出完图就删
    del L,dep,gm,rm
    for f in(raw,raw+'.lamps',raw+'.cam',bn):os.path.exists(f) and os.remove(f)
