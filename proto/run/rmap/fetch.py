"""真实地图 0/3：只给站点，把街道、楼、水、绿地和沿真街道走的路线都备好。创作者不用动手。
python3 fetch.py <键> "经,纬;经,纬;…" [街道.osm]
给了 .osm 就用它；没给就向 OpenStreetMap 要这一小块（会把这一小块的范围发出去，真路线请用本地街道包）。
出 assets/rmap/<键>.js，再跑 make.py <键> <主题> 就有图。真路线的数据和图不要提交到公开仓库。"""
import sys,os,json,math,heapq,urllib.request,xml.etree.ElementTree as ET,numpy as np
key,st=sys.argv[1:3];st=[tuple(map(float,q.split(','))) for q in st.replace('；',';').split(';') if q.strip()];osm=sys.argv[3] if len(sys.argv)>3 else None
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../site/assets/rmap');lat=sum(p[1] for p in st)/len(st);KX=math.cos(math.radians(lat))*111320;KY=110540
xs,ys=[p[0] for p in st],[p[1] for p in st];pad=900;b=[min(xs)-pad/KX,min(ys)-pad/KY,max(xs)+pad/KX,max(ys)+pad/KY]
# 画面是竖的，路线短的时候也要有足够的城
for i,k,need in((0,KX,2600),(1,KY,2600)):
    g=need/k-(b[i+2]-b[i])
    if g>0:b[i]-=g/2;b[i+2]+=g/2
if not osm:
    osm=os.path.join(os.environ.get('RMAP_TMP','/tmp'),key+'.osm');u='https://api.openstreetmap.org/api/0.6/map?bbox=%.5f,%.5f,%.5f,%.5f'%tuple(b)
    open(osm,'wb').write(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'map-build/1.0'}),timeout=100).read())
r=ET.parse(osm).getroot();bd=r.find('bounds')
if bd is not None:B=[float(bd.get(k)) for k in('minlon','minlat','maxlon','maxlat')];b=[max(b[0],B[0]),max(b[1],B[1]),min(b[2],B[2]),min(b[3],B[3])]
N={n.get('id'):(float(n.get('lon')),float(n.get('lat'))) for n in r.findall('node')};tg=lambda e:{q.get('k'):q.get('v') for q in e.findall('tag')}
W={w.get('id'):([q.get('ref') for q in w.findall('nd') if q.get('ref') in N],tg(w)) for w in r.findall('way')}
num=lambda v:float(''.join(c for c in str(v).split(';')[0] if c in '0123456789.') or 0)
CL=dict(motorway=0,trunk=0,primary=0,secondary=1,tertiary=1,unclassified=2,residential=2,living_street=3,pedestrian=3,service=3,footway=4,path=4,steps=4,cycleway=4);walk=lambda t:t.get('highway','').replace('_link','') in CL and t.get('tunnel') not in('yes','building_passage') and t.get('indoor')!='yes' and num(t.get('layer') or 0)>=0 and not str(t.get('layer','')).startswith('-')
Q=100000;o=[round(b[0]*Q),round(b[1]*Q)]
def enc(p):
    v=[];lx=ly=0
    for x,y in p:
        a,c=round(x*Q)-o[0],round(y*Q)-o[1]
        if v and a==lx and c==ly:continue
        v+=[a-lx,c-ly];lx,ly=a,c
    return v
names=[];roads=[];G={}
def ni(n):
    if not n:return -1
    if n not in names:names.append(n)
    return names.index(n)
D=lambda a,c:math.hypot((a[0]-c[0])*KX,(a[1]-c[1])*KY)
for nd,t in W.values():
    if not walk(t) or len(nd)<2:continue
    c=CL[t['highway'].replace('_link','')];roads.append([c,ni(t.get('name:zh') or t.get('name')),enc([N[k] for k in nd])])
    if t.get('access') in('private','no'):continue
    k=(1.25,1.0,.95,.9,1.0)[c]
    for p,q in zip(nd,nd[1:]):d=D(N[p],N[q])*k;G.setdefault(p,[]).append((q,d));G.setdefault(q,[]).append((p,d))
# 站点贴到最近的路上（只在走得通的那一大片里找），再沿路找最近的走法
seen,best=set(),set()
for k in G:
    if k in seen:continue
    s=[k];c={k}
    while s:
        for q,_ in G[s.pop()]:
            if q not in c:c.add(q);s.append(q)
    seen|=c
    if len(c)>len(best):best=c
snap=[min(best,key=lambda k:D(N[k],p)) for p in st];route=[snap[0]];stopAt=[0]
for a,z in zip(snap,snap[1:]):
    ds,pr,h={a:0},{},[(0,a)]
    while h:
        d,k=heapq.heappop(h)
        if k==z:break
        if d>ds[k]:continue
        for q,w in G[k]:
            if d+w<ds.get(q,1e18):ds[q]=d+w;pr[q]=k;heapq.heappush(h,(d+w,q))
    p=[z]
    while p[-1]!=a:p.append(pr[p[-1]])
    route+=p[::-1][1:];stopAt.append(len(route)-1)
def hgt(t):return round(num(t['height']) if t.get('height') else num(t['building:levels'])*3.3+1 if t.get('building:levels') else 0)
bl=[];green=[];water=[];wl=[];riv={}
def rings(e):
    """关系里的外圈，一段段接起来；缺的那头在画面外，直接连上"""
    s=[W[m.get('ref')][0][:] for m in e.findall('member') if m.get('type')=='way' and m.get('role') in('outer','') and m.get('ref') in W];out=[]
    while s:
        c=s.pop(0);go=True
        while go and c[0]!=c[-1]:
            go=False
            for i,q in enumerate(s):
                if q[0]==c[-1]:c+=q[1:]
                elif q[-1]==c[-1]:c+=q[::-1][1:]
                elif q[-1]==c[0]:c=q[:-1]+c
                elif q[0]==c[0]:c=q[::-1][:-1]+c
                else:continue
                s.pop(i);go=True;break
        out.append([N[k] for k in c])
    return out
GR=lambda t:t.get('leisure') in('park','garden','pitch') or t.get('landuse') in('grass','forest','meadow','flowerbed','recreation_ground') or t.get('natural') in('wood','scrub','grassland');WA=lambda t:t.get('natural')=='water' or t.get('waterway')=='riverbank'
for nd,t in W.values():
    p=[N[k] for k in nd]
    if len(p)<2:continue
    cl=nd[0]==nd[-1]
    if t.get('building') and t.get('building')!='no' and cl and len(p)>3:bl.append([hgt(t),enc(p[:-1])])
    elif WA(t) and len(p)>3:water.append(enc(p))
    elif GR(t) and cl:green.append(enc(p[:-1]))
    if t.get('waterway') in('river','canal') and t.get('tunnel')!='yes':riv.setdefault(t.get('name:zh') or t.get('name') or '',[]).append(p)
for e in r.findall('relation'):
    t=tg(e)
    if t.get('type')!='multipolygon' and not WA(t):continue
    for p in rings(e):
        if len(p)<4:continue
        if t.get('building'):bl.append([hgt(t),enc(p[:-1])])
        elif WA(t):water.append(enc(p))
        elif GR(t):green.append(enc(p[:-1]))
inb=lambda p:b[0]<p[0]<b[2] and b[1]<p[1]<b[3]
# 没有水面、只有一条中线的河，按 40 米宽画
if riv and not water:wl=[[0,enc(p)] for q in riv.values() for p in q];
rivers=[[n,[[round(v,5) for v in p] for p in max((([k for k in q if inb(k)]) for q in l),key=len)]] for n,l in riv.items() if n]
rivers=[q for q in rivers if len(q[1])>1]
out=dict(v=1,fill=1,attr='© OpenStreetMap 贡献者',q=Q,o=o,bbox=[round(v,6) for v in b],route=[[round(v,5) for v in N[k]] for k in route],stops=[[round(v,5) for v in N[k]] for k in snap],stopAt=stopAt,names=names,roads=roads,b=bl,water=water,wl=wl,green=green,rivers=rivers)
f=f'{A}/{key}.js';open(f,'w').write('/* 街道、楼、水面：© OpenStreetMap 贡献者（ODbL）。proto/run/rmap/fetch.py 生成 */\n(window.VMAPDATA=window.VMAPDATA||{})["%s"]=%s;\n'%(key,json.dumps(out,ensure_ascii=False,separators=(',',':'))))
print('站',len(st),'贴到路上最多挪',round(max(D(N[k],p) for k,p in zip(snap,st))),'米；路线',round(sum(D(N[x],N[y]) for x,y in zip(route,route[1:]))),'米',len(route),'点；楼',len(bl),'有高度',sum(q[0]>0 for q in bl),'；路',len(roads),'水',len(water),'绿',len(green),'；河',[q[0] for q in rivers],'；',round(os.path.getsize(f)/1000),'KB')
