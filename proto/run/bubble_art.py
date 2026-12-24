"""气泡的两种毛糙边：纸本的撕边、末世的掉漆边。python3 run/bubble_art.py 把小图写进 run/src/bubble.css 的两行标记之间。
九宫格 280×92，四角各 20，中间拉伸（接着铺会在接缝露细线）；够宽，拉到 90～270 都不变样；最外 2 是留给毛边的。形状 a 四角圆，其余哪个字母哪个角是尖的。"""
import math,os,random,urllib.parse
P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'src/bubble.css');N=92;NW=280;C=20;O=2
SH={'a':(18,18,18,18),'br':(18,18,5,18),'tr':(18,5,18,18),'bl':(18,18,18,5),'tl':(5,18,18,18)}
def ring(rad,ins,seed,amp,step=3.2):
    """沿圆角方框走一圈，每一点往里外抖；中段两头的抖动归零，接起来不断"""
    r=random.Random(seed);a=O+ins;b=N-a;c=NW-a;tl,tr,br,bl=[max(1.5,q-ins) for q in rad];pts=[]
    def side(p,q,nx,ny):
        n=max(1,round(math.hypot(q[0]-p[0],q[1]-p[1])/step))
        for i in range(n):
            t=i/n;x=p[0]+(q[0]-p[0])*t;y=p[1]+(q[1]-p[1])*t;u=x if ny else y;k=min(1,min(abs(u-C),abs(u-((NW if ny else N)-C)))/4);d=r.uniform(-amp,amp)*k;pts.append((x+nx*d,y+ny*d))
    def arc(cx,cy,R,s):
        n=max(2,round(R*1.57/step))
        for i in range(n):
            t=s+math.pi/2*i/n;d=R+(r.uniform(-amp,amp) if i and R>4 else 0);pts.append((cx+math.cos(t)*d,cy+math.sin(t)*d))
    side((a+tl,a),(c-tr,a),0,-1);arc(c-tr,a+tr,tr,-math.pi/2);side((c,a+tr),(c,b-br),1,0);arc(c-br,b-br,br,0);side((c-br,b),(a+bl,b),0,1);arc(a+bl,b-bl,bl,math.pi/2);side((a,b-bl),(a,a+tl),-1,0);arc(a+tl,a+tl,tl,math.pi);return pts
f=lambda v:('%.1f'%v).rstrip('0').rstrip('.')
path=lambda p,z='Z':'M'+'L'.join(f(x)+' '+f(y) for x,y in p)+z
uri=lambda w,h,s:'url("data:image/svg+xml,'+urllib.parse.quote(f"<svg xmlns='http://www.w3.org/2000/svg' width='{w}' height='{h}' viewBox='0 0 {w} {h}'>{s}</svg>",safe=" ='/:.,-")+'")'
GR=lambda a,b:f"<linearGradient id='g' x2='0' y2='1'><stop stop-color='{a}'/><stop offset='.8' stop-color='{b}'/></linearGradient>"
def paper(rad,s):
    r=random.Random(7);fl=''.join('M%s %sl%s %s'%(f(r.uniform(8,270)),f(r.uniform(8,76)),f(r.uniform(-5,5)),f(r.uniform(-2.5,2.5))) for _ in range(30))
    return uri(NW,N,GR('#4f3722','#412c1a')+f"<path fill='#d3b183' d='{path(ring(rad,0,s,1.15,4))}'/><path fill='url(#g)' d='{path(ring(rad,1.7,s+1,.8,4))}'/><path stroke='#5e4327' stroke-width='.7' d='{fl}'/>")
def iron(rad,s):
    r=random.Random(5);st=''.join('M%s %sh%s'%(f(r.uniform(6,220)),f(r.uniform(8,70)),f(r.uniform(14,52))) for _ in range(12));p=ring(rad,1.3,s,.22,5);chips='';n=len(p);i=r.randint(3,8)
    while i<n-2:   # 磕掉的地方：长短不一，几处挨着，其余是整条
        k=r.choice((1,1,1,2,3));q=p[i:i+k+1];chips+=path(q,'');i+=k+r.choice((2,3,9,14,20))
    return uri(NW,N,GR('#3a4042','#272c2d')+f"<path fill='url(#g)' d='{path(ring(rad,.4,s+1,.2,8))}'/><path stroke='#4c5456' stroke-opacity='.5' stroke-width='.7' d='{st}'/><path fill='#57290f' fill-opacity='.8' d='M3 74q7-6 10 1t9 3q14 1 22 6l-1 6H20Q5 90 3 74ZM258 3q17 0 19 17-6 5-8-2t-9-4q-11-3-24-11ZM120 3h34q-5 5-13 4t-21-4Z'/><path fill='none' stroke='#f2aa70' stroke-width='2.1' stroke-linejoin='round' d='{path(p)}'/><path fill='none' stroke='#3a2114' stroke-width='2.3' d='{chips}'/>")
out=[]
for look,fn in(('paper',paper),('survival',iron)):out.append('.phone[data-look=%s]{'%look+';'.join(f'--bi-{k}:{fn(v,11+i*5)}' for i,(k,v) in enumerate(SH.items()))+'}')
tp="<path fill='#d3b183' d='M1 3.800L4 5.300 5.300 7.600 7.500 8.800 8.800 11.300 11.200 13.600 13 11.500 14.600 9.200 17 7.400 18.300 5 21 3.800Z'/><path fill='#412c1a' d='M1 0V3.200L5.200 4.700 6.600 6.700 8.700 8 9.900 10.300 11.100 11.500 12.200 10.300 13.500 8.200 15.800 6.500 17 4.500 21 3.200V0Z'/>"
ti="<path fill='#272c2d' d='M1 0V3L3.500 4 11 11.600 18.500 4 21 3V0Z'/><path fill='none' stroke='#f2aa70' stroke-width='2.1' stroke-linejoin='round' d='M1.300 2.700L11 12.300 20.700 2.700'/><path stroke='#3a2114' stroke-width='2.3' d='M14.600 8.700L16.800 6.600'/>"
out+=['.phone[data-look=paper]{--bi-t:'+uri(22,14,tp)+'}','.phone[data-look=survival]{--bi-t:'+uri(22,14,ti)+'}']
s=open(P).read();A='/* 小图：bubble_art.py 写的，别手改 */\n';B='/* 小图完 */';i=s.index(A)+len(A);open(P,'w').write(s[:i]+'\n'.join(out)+'\n'+s[s.index(B):]);print(sum(map(len,out)))
