"""同一块城，给别的画面用：米制的城（进游戏的飞行）和细线（护照）。
python3 city.py <键>  → assets/rmap/<键>-city.json、<键>-lines.json
楼高、水面、道路取自 scene.py，和底图是同一套。只有本地平面坐标，不写经纬度，也不写原点在哪。"""
import sys,os,json,math,subprocess,numpy as np,cv2
f1=lambda v:int(round(v)) if abs(v-round(v))<.05 else round(float(v),1)
fl=lambda p:[f1(v) for v in np.asarray(p,float).ravel()]
def thin(p,e,closed=False):
    q=cv2.approxPolyDP(np.asarray(p,np.float32).reshape(-1,1,2),e,closed).reshape(-1,2);return q if len(q)>=(3 if closed else 2) else np.asarray(p,float)
def cut(p,b,closed):
    """按这一块的边裁；线会断成几截"""
    x0,y0,x1,y1=b;p=[tuple(map(float,q)) for q in p]
    if closed:
        for ax,v,s in((0,x0,1),(0,x1,-1),(1,y0,1),(1,y1,-1)):
            o=[]
            for i,q in enumerate(p):
                r=p[i-1];a,c=(r[ax]-v)*s,(q[ax]-v)*s
                if (a<0)!=(c<0):t=a/(a-c);o.append((r[0]+(q[0]-r[0])*t,r[1]+(q[1]-r[1])*t))
                if c>=0:o.append(q)
            p=o
            if not p:return []
        return [p]
    out=[];cur=[]
    for a,c in zip(p,p[1:]):
        t0,t1=0.,1.;dx,dy=c[0]-a[0],c[1]-a[1]
        for k,q in((-dx,a[0]-x0),(dx,x1-a[0]),(-dy,a[1]-y0),(dy,y1-a[1])):
            if k==0:
                if q<0:t1=-1
            elif k<0:t0=max(t0,q/k)
            else:t1=min(t1,q/k)
        if t0>=t1:
            if len(cur)>1:out.append(cur)
            cur=[];continue
        if not cur:cur=[(a[0]+dx*t0,a[1]+dy*t0)]
        cur.append((a[0]+dx*t1,a[1]+dy*t1))
        if t1<1:out.append(cur);cur=[]
    if len(cur)>1:out.append(cur)
    return out
def dump(g,out):
    d,P,B,ll=g['d'],g['P'],g['B'],g['ll'];b=(g['X0'],g['Y0'],g['X1'],g['Y1']);MK={m['b']:m for m in g['MK']};raw=np.array(d['route'],float);route=ll(raw);stops=ll(np.array(d['stops'],float));L=np.r_[0,np.hypot(*np.diff(route,axis=0).T).cumsum()]
    names=[];ni=lambda n:-1 if not n else (names.append(n) or len(names)-1) if n not in names else names.index(n)
    bl=[]
    for i,(h,p,A,c) in enumerate(B):
        k=2 if i>=g['NB'] else 0 if g['kn'][i] else 1
        q=[f1(h),k,fl(thin(p,.35,True))]
        if i in MK and MK[i]['type']!='raise':q.append(MK[i]['type'])
        bl.append(q)
    roads=[[c,round(g['HW'][c]*2,1),ni(n),fl(thin(s,.4))] for c,n,p in g['roads'] if not g['under'].search(n) for s in cut(p,b,False)]
    water=[fl(thin(s,.6,True)) for w in d.get('water',[]) for s in cut(P(w),b,True)]+[]
    canal=[fl(thin(s,.6)) for w in d.get('wl',[]) if isinstance(w[1],list) for s in cut(P(w[1]),b,False)]
    green=[fl(thin(s,1.,True)) for w in d.get('green',[]) for s in cut(P(w),b,True)]
    head={'说明':'一小块真实的城，给画面用。单位都是米；原点在路线的中间附近，改路线也不动；x 向东，y 向北，楼往上是高。所有坐标都是平铺的 [x,y,x,y,…]，不含经纬度。路线和站是沿真实街道编的示范线，不是线上任何一条。','来源':'© OpenStreetMap 贡献者（ODbL）；用在画面里要在角上写「© OpenStreetMap 贡献者」',
      'bounds':'[最西,最南,最东,最北]','route':'走的折线','len':'路线长','stops':'每站 [x,y]，按先后','stopAt':'每站是 route 的第几个点（从 0 起）','stopLen':'走到每站时一共走了多少米',
      'b':'楼：[高, 高度怎么来的（0 有记录 1 估的 2 整栋都是推测的）, 底面轮廓（首尾不重复，逆时针）, 名楼样式（只有名楼有）]','roads':'路：[等级 0 主干 1 次干 2 支路 3 小路 4 步道, 路宽, 路名在 names 里的序号（没名字 -1）, 中线]','names':'路名','water':'水面轮廓，已按边裁掉外面','canal':'只有中线的小河，按 16 米宽画','green':'绿地轮廓','flip':'false：北在上，照坐标直接画（屏幕上 y 朝下，只把 y 取反），第 1 站在上、江在右。以前写过 true，作废'}
    o=dict([('_',head),('v',1),('bounds',fl(b)),('len',f1(L[-1])),('route',fl(route)),('stops',[fl(p) for p in stops]),('stopAt',d['stopAt']),('stopLen',[f1(L[i]) for i in d['stopAt']]),('names',names),('b',bl),('roads',roads),('water',water),('canal',canal),('green',green),('flip',False)])
    # ---- 细线：并排的两条车道、碎段都并成一条，河岸连成长线 ----
    lines=[];done={};ln=lambda p:float(np.hypot(*np.diff(np.asarray(p),axis=0).T).sum())
    segs={}
    for c,n,p in g['surf']:
        if c>3 or (c==3 and not n):continue
        segs.setdefault((n or '',c if not n else -1),[]).append((c,[tuple(np.round(q,1)) for q in p]))
    for (n,_),v in segs.items():
        cl=min(c for c,_ in v);v=[q for _,q in v];ch=[]
        while v:
            c=v.pop(0);go=True
            while go:
                go=False
                for i,q in enumerate(v):
                    if q[0]==c[-1]:c=c+q[1:]
                    elif q[-1]==c[-1]:c=c+q[::-1][1:]
                    elif q[-1]==c[0]:c=q[:-1]+c
                    elif q[0]==c[0]:c=q[::-1][:-1]+c
                    else:continue
                    v.pop(i);go=True;break
            ch.append(c)
        ch.sort(key=lambda p:-ln(p));kept=np.zeros((0,2))
        for c in ch:
            s,_=g['dens'](np.array(c),3.);ok=np.ones(len(s),bool)
            if n and len(kept):ok=np.array([np.hypot(*(kept-q).T).min()>(40 if cl==0 else 20) for q in s])
            i=0
            while i<len(s):
                if not ok[i]:i+=1;continue
                j=i
                while j<len(s) and ok[j]:j+=1
                q=np.array(c) if i==0 and j==len(s) else s[i:j]
                if len(q)>1 and ln(q)>(24 if n else 45):
                    for z in cut(q,b,False):lines.append([cl,ni(n),fl(thin(z,.8))])
                i=j
            kept=np.r_[kept,s]
    wm=cv2.resize(g['watm'],None,fx=.25,fy=.25,interpolation=cv2.INTER_AREA);wm=cv2.morphologyEx(np.pad(wm,1),cv2.MORPH_CLOSE,np.ones((5,5),np.uint8));sh=[];h,w=wm.shape
    for c in cv2.findContours(wm,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE)[0]:
        c=c.reshape(-1,2)
        if len(c)<90:continue
        e=(c[:,0]<=2)|(c[:,0]>=w-3)|(c[:,1]<=2)|(c[:,1]>=h-3)
        if e.any():k=int(np.argmax(e));c=np.roll(c,-k,0);e=np.roll(e,-k)
        else:c=np.r_[c,c[:1]];e=np.zeros(len(c),bool)
        i=0
        while i<len(c):
            if e[i]:i+=1;continue
            j=i
            while j<len(c) and not e[j]:j+=1
            if j-i>40:
                q=(c[i:j]-.5)+[b[0],b[1]];m=9;z=np.pad(q,((m//2,m//2),(0,0)),'edge') if not np.allclose(q[0],q[-1]) else np.r_[q[-m//2+1-1:-1],q,q[1:m//2+1]];z=np.stack([np.convolve(z[:,k],np.ones(m)/m,'valid') for k in(0,1)],1);sh.append(fl(thin(z,.6)))
            i=j
    hd={k:head[k] for k in('说明','来源','bounds','route','len','stops','stopAt','stopLen','names')};hd.update(streets='街道细线，按路名连成长线，双向车道并成一条：[等级 0 最粗 … 3 最细, 路名序号, 折线]',shore='水岸线，长折线，不沿画面的边走',flip='false：北在上，照坐标直接画（屏幕上 y 朝下，只把 y 取反），第 1 站在上、江在右。以前写过 true，作废')
    q=dict([('_',hd)]+[(k,o[k]) for k in('v','bounds','len','route','stops','stopAt','stopLen')]+[('names',names),('streets',lines),('shore',sh),('flip',False)])
    for n,x in((out+'-city.json',o),(out+'-lines.json',q)):
        t=json.dumps(x,ensure_ascii=False,separators=(',',':'));open(n,'w').write(t.replace('},"v":1','},\n"v":1',1)+'\n');print(os.path.basename(n),round(len(t.encode())/1000),'KB')
    print('楼',len(bl),'高度',[sum(q[1]==k for q in bl) for k in(0,1,2)],'路',len(roads),'水',len(water),'绿',len(green),'；细线：街',len(lines),'岸',len(sh),'；路线',o['len'],'米',len(stops),'站')
if __name__=='__main__':
    k=sys.argv[1];D=os.path.dirname(os.path.abspath(__file__));A=D+'/../site/assets/rmap/'+k
    subprocess.run([sys.executable,D+'/scene.py',A+'.js',k,os.devnull],env=dict(os.environ,RMAP_CITY=A),check=True)
