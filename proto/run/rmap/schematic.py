"""护照用的简图：python3 schematic.py demo → assets/rmap/demo-schematic.json。取自 <键>-lines.json，只留江、几条主街和路线。"""
import sys,os,json,numpy as np
k=sys.argv[1];A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../site/assets/rmap/'+k);l=json.load(open(A+'-lines.json'))
MAIN=['中山东一路','中山东二路','北京东路','四川中路','延安东路','河南中路'];Q=lambda p:np.array(p,float).reshape(-1,2);LN=lambda p:float(np.hypot(*np.diff(p,axis=0).T).sum());fl=lambda p:[round(float(v),1) for v in p.ravel()]
st=[]
for i,n in enumerate(MAIN):
    v=sorted((Q(p) for c,m,p in l['streets'] if m>=0 and l['names'][m]==n),key=lambda p:-LN(p));p=v.pop(0)
    while True:   # 同一条街断开的，头尾相距 80 米以内就接上
        c=[(np.hypot(*(p[a]-q[b])),a,b,j) for j,q in enumerate(v) for a in(0,-1) for b in(0,-1) if LN(q)>200 and np.hypot(*(q[-1-b]-p[-1-a]))>np.hypot(*(p[0]-p[-1]))+100]   # 接上要更长，不许折回来
        if not c or min(c)[0]>80:break
        _,a,b,j=min(c);q=v.pop(j);q=q if (b==0)==(a==-1) else q[::-1];p=np.r_[p,q] if a==-1 else np.r_[q,p]
    st.append([0 if i<2 else 1,i,fl(p)])
# 江：长岸线里属于大江的那几截；支流只留口子上 60 米
R=Q(l['route']);mouth=R[0]-[60,0];sh=[]
for p in l['shore']:
    p=Q(p)
    if LN(p)<600:continue
    ok=((p[:,0]>mouth[0])|(p[:,1]<mouth[1]-250))&~((p[:,1]>930)&(p[:,0]<480));i=0
    while i<len(p):
        if not ok[i]:i+=1;continue
        j=i
        while j<len(p) and ok[j]:j+=1
        if j-i>1 and LN(p[i:j])>250:sh.append(p[i:j])
        i=j
h=dict(l['_']);h['说明']='护照用的简图：只留江、六条主街和路线，去掉了小街、支流和楼。'+h['说明'];h['streets']='主街：[等级, 路名序号, 折线]';h['shore']='江的岸线'
o={**l,'_':h,'names':MAIN,'streets':st,'shore':[fl(p) for p in sh]};t=json.dumps(o,ensure_ascii=False,separators=(',',':'));open(A+'-schematic.json','w').write(t.replace('},"v":1','},\n"v":1',1)+'\n')
print(round(len(t.encode())/1000,1),'KB');[print(MAIN[s[1]],round(LN(Q(s[2]))),Q(s[2])[0],Q(s[2])[-1],'最大跳',round(float(np.hypot(*np.diff(Q(s[2]),axis=0).T).max()))) for s in st];[print('岸',len(p),round(LN(p)),p[0],p[-1],p.min(0),p.max(0)) for p in sh]
print('字段一样',list(o)==list(l),'路线没变',all(o[z]==l[z] for z in('bounds','len','route','stops','stopAt','stopLen','flip')),'出处',o['_']['来源'])
