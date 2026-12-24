# 末世：雨后的旧柏油路。Blender Cycles。路面是 Poly Haven asphalt_02 扫描（颜色、置换、粗糙），裂缝、积水、碎石是真几何。
# 用法 python scene.py <目录> <缩小几倍> <采样> <clean|with|grid> <输出名>
import bpy,sys,time,math,numpy as np
from scipy.spatial import cKDTree
S,q,SPP,MODE,OUT=sys.argv[1],float(sys.argv[2]),int(sys.argv[3]),sys.argv[4],sys.argv[5]
F,HOR,EYE=float(sys.argv[6]) if len(sys.argv)>6 else 619.4325,251.7,9.6
K=3.1282; WCSS,HCSS=1400/K,3100/K; rng=np.random.default_rng(20)
DIE=(0,14.12,1.63); RIV=(5.51,34.06,2.18); PET=(-2.53,39.06)
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# ---- 噪声 ----
def vn(x,y,s):
    xi=np.floor(x).astype(np.int64); yi=np.floor(y).astype(np.int64); fx=x-xi; fy=y-yi; u=fx*fx*fx*(fx*(fx*6-15)+10); v=fy*fy*fy*(fy*(fy*6-15)+10)
    def g(i,j):
        n=(i*374761393+j*668265263+s*2147483647)&0xffffffff; n=((n^(n>>13))*1274126177)&0xffffffff; a=((n^(n>>16))&0xffff)/65536*2*np.pi
        return np.cos(a)*(x-i)+np.sin(a)*(y-j)
    return 1.5*((g(xi,yi)*(1-u)+g(xi+1,yi)*u)*(1-v)+(g(xi,yi+1)*(1-u)+g(xi+1,yi+1)*u)*v)
def fb(x,y,s,o=4):
    r=0;a=1
    for i in range(o): r=r+a*vn(x*2.03**i+i*17.3,y*2.03**i-i*9.1,s+i); a*=.5
    return r
# ---- 裂缝：旧路面的龟裂（泰森多边形的边）加两条长缝 ----
cg=np.arange(-60,61); CP=np.stack(np.meshgrid(cg*2.7,np.arange(0,60)*2.7),-1).reshape(-1,2).astype(float); CP+=rng.uniform(-1.15,1.15,CP.shape); CT=cKDTree(CP)
def walk(p,a,n,st,j):
    P=[p]
    for i in range(n): a+=rng.normal(0,j); a*=.995; P.append((P[-1][0]+math.sin(a)*st,P[-1][1]+math.cos(a)*st))
    return np.array(P)
LONG=[walk((3.6,6.5),-.05,900,.06,.10),walk((-7.5,17.),1.25,330,.06,.12),walk((3.9,17.8),1.0,240,.06,.13),walk((-3.0,8.0),-.7,130,.05,.14)]
LT=cKDTree(np.concatenate(LONG))
def crack(x,y):
    wx=x+.35*fb(x*.8,y*.8,31,3)+.10*fb(x*4,y*4,35,2); wy=y+.35*fb(x*.8+40,y*.8,32,3)+.10*fb(x*4+9,y*4,36,2)
    d,_=CT.query(np.stack([wx,wy],-1),k=2,workers=-1); e=(d[:,1]-d[:,0])*.5
    m=sm(.10,.42,fb(x*.13+3.1,y*.09+1.7,41,2)+.28*np.exp(-((x-4)/2.6)**2-((y-11)/4)**2)); w=.055*m*(1+.8*vn(x*2,y*2,44))
    c1=np.where(m>.02,1-sm(w*.15,w*1.5+.03,e+.022*fb(x*17,y*17,45,2)),0)*sm(0,.3,m)
    d2,_=LT.query(np.stack([x+.06*vn(x*6,y*6,51),y+.06*vn(x*6+5,y*6,52)],-1),workers=-1); w2=.10*(1+.75*vn(x*.9,y*.9,53)); c2=1-sm(w2*.10,w2*1.45+.03,d2+.030*fb(x*15,y*15,46,2))
    return np.maximum(c1,c2),np.minimum(e+9*(m<.05),d2)
G=lambda x,y,cx,cy,rx,ry:np.exp(-((x-cx)/rx)**2-((y-cy)/ry)**2)
def base(x,y):
    """路面大起伏，水面在 0；大于 0 是露出来的路面"""
    far=sm(45,90,y); h=.13+.19*fb(x/10.,y/15.,61,2)*(1-.2*far)+.022*fb(x/1.9,y/2.2,64,2)
    h-=.62*G(x,y,.8,25.2,8.5,5.6)+.36*G(x,y,-6,30,5,5)+.35*G(x,y,4.6,20.0,3.0,3.2)+.30*G(x,y,-4.4,12.6,1.5,1.7)
    h-=.30*G(x,y,10,57,13,7)+.32*G(x,y,-15,74,17,8)+.34*G(x,y,14,102,24,10)+.3*G(x,y,-20,135,30,14)
    k=np.maximum.reduce([G(x,y,DIE[0],13.9,3.0,2.4),G(x,y,PET[0],39.6,6,3.4),G(x,y,RIV[0],34.4,2.6,2.4)]); k=np.clip(k*1.6,0,1)
    return h*(1-k)+(.085+.02*fb(x/1.5,y/1.5,66,2))*k
def H(x,y,det=True,full=False):
    h=base(x,y); c,e=crack(x,y); h=h-c*(.20+.06*vn(x*3,y*3,71)+.05*fb(x*14,y*14,73,2))+.03*np.exp(-(e/.16)**2)*(c<.5)
    m=blend(x,y); far=sm(130,55,y); h=h+AMP*far*(scan(x,y,LAY[0])*(1-m)+scan(x,y,LAY[1])*m)
    return (h,c,m,e) if full else (h,c)
# ---- 扫描的置换：和材质里同一套铺法 ----
from scipy.ndimage import map_coordinates
DISP=np.load(S+'/tex/disp.npy'); LAY=[(16.,math.radians(17),.31,.12),(14.3,math.radians(-64),.07,.55)]   # 一块铺多大、转多少、错开多少
def uvof(x,y,l): s,a,u,v=l; c,n=math.cos(a),math.sin(a); return (c*x-n*y)/s+u,(n*x+c*y)/s+v
def scan(x,y,l):
    u,v=uvof(x,y,l); return map_coordinates(DISP,[((1-v)%1)*4096-.5,(u%1)*4096-.5],order=1,mode='grid-wrap')-.62
def blend(x,y): return sm(-.10,.10,fb(x/4.2,y/6.,131,3)+.12*vn(x*3,y*3,133))
AMP=.21     # 扫描置换拉多高
# ---- 场景 ----
if MODE=='mask':
    # 水面遮罩：每个像素落在水平面哪一点，那里的路面比水面低多少
    w,h=int(1400/q),int(3100/q); k=K/q; yy=(np.arange(h)+.5)/k; xx=(np.arange(w)+.5)/k-WCSS/2; o=np.zeros((h,w),'f4'); r=np.where(yy>HOR+4)[0]; d=(EYE*F/(yy[r]-HOR))[:,None]*np.ones((1,w)); z,_=H((xx[None]*d/F).ravel(),d.ravel()); o[r]=sm(.004,-.022,z).reshape(d.shape)*sm(HOR+4,HOR+22,yy[r])[:,None]; np.save(S+'/'+OUT+'.npy',o); sys.exit()
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; col=sc.collection; D=bpy.data
def add(n,me,mat=None):
    o=D.objects.new(n,me); col.objects.link(o)
    if mat: me.materials.append(mat)
    return o
def grid(n,X,Y,Z,mat):
    h,w=X.shape; me=D.meshes.new(n); me.vertices.add(h*w); me.vertices.foreach_set('co',np.stack([X,Y,Z],-1).astype('f4').ravel())
    i=np.arange(h*w).reshape(h,w); f=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4); m=len(f)
    me.loops.add(m*4); me.loops.foreach_set('vertex_index',f.ravel().astype('i4')); me.polygons.add(m); me.polygons.foreach_set('loop_start',np.arange(0,m*4,4,dtype='i4')); me.update(); me.polygons.foreach_set('use_smooth',np.ones(m,bool)); return add(n,me,mat)
class Nd:
    def __init__(s,name):
        s.m=D.materials.new(name); s.m.use_nodes=True; s.t=s.m.node_tree; s.t.nodes.clear(); s.out=s.n('ShaderNodeOutputMaterial')
    def n(s,k,inp=None,**a):
        x=s.t.nodes.new(k)
        for i,v in a.items(): setattr(x,i,v)
        for i,v in (inp or {}).items(): s.set(x,i,v)
        return x
    def set(s,x,i,v):
        if hasattr(v,'links') and hasattr(v,'is_output'): s.t.links.new(v,x.inputs[i])
        else: x.inputs[i].default_value=v
    def math(s,op,a,b=0.,c=0.,cl=False): x=s.n('ShaderNodeMath',{0:a,1:b,2:c},operation=op,use_clamp=cl); return x.outputs[0]
    def noise(s,sc_,det=3,vec=None,r=.55): x=s.n('ShaderNodeTexNoise',{'Scale':sc_,'Detail':det,'Roughness':r}); s.set(x,'Vector',vec if vec is not None else s.pos); return x.outputs[0]
    def rng(s,v,a,b,c,d): x=s.n('ShaderNodeMapRange',{0:v,1:a,2:b,3:c,4:d},interpolation_type='SMOOTHSTEP'); return x.outputs[0]
    def mix(s,f,a,b): x=s.n('ShaderNodeMix',{0:f,6:a,7:b},data_type='RGBA'); return x.outputs[2]
C=lambda *a:(*a,1.)
def paint(N):
    """褪掉的路线：一条白线，磨花了。返回遮罩"""
    N.pos=N.n('ShaderNodeNewGeometry').outputs['Position']; xyz=N.n('ShaderNodeSeparateXYZ',{0:N.pos}); x=xyz.outputs[0]
    e=N.math('MULTIPLY',N.math('SUBTRACT',N.noise(1.6,4),.5),.34); u=N.math('ABSOLUTE',N.math('ADD',N.math('ADD',x,3.45),e)); u=N.math('ADD',u,N.math('MULTIPLY',N.math('SUBTRACT',N.noise(11.,4,r=.75),.5),.30)); s=N.rng(u,.70,.76,1.,0.)
    w=N.math('ADD',N.math('ADD',N.math('MULTIPLY',N.noise(.33,2),.62),N.math('MULTIPLY',N.noise(2.6,4,r=.65),.42)),N.math('MULTIPLY',N.noise(13.,4,r=.75),.46)); return N.math('MULTIPLY',s,N.rng(w,.72,.80,0.,1.)),xyz
IM={}
def img(N,f,l,srgb):
    if f not in IM: IM[f]=D.images.load(S+'/tex/'+f); IM[f].colorspace_settings.name='sRGB' if srgb else 'Non-Color'
    s,a,u,v=l; c,n=math.cos(a)/s,math.sin(a)/s; X=N.n('ShaderNodeSeparateXYZ',{0:N.pos}).outputs
    U=N.math('ADD',N.math('SUBTRACT',N.math('MULTIPLY',X[0],c),N.math('MULTIPLY',X[1],n)),u); V=N.math('ADD',N.math('ADD',N.math('MULTIPLY',X[0],n),N.math('MULTIPLY',X[1],c)),v)
    x=N.n('ShaderNodeTexImage',{0:N.n('ShaderNodeCombineXYZ',{0:U,1:V}).outputs[0]},interpolation='Cubic'); x.image=IM[f]; return x.outputs[0]
def road_mat():
    N=Nd('沥青'); p,xyz=paint(N); at=lambda k:N.n('ShaderNodeAttribute',attribute_name=k).outputs['Fac']; m,crk,low=at('m'),at('crk'),at('low')
    two=lambda f,s:N.mix(m,img(N,f,LAY[0],s),img(N,f,LAY[1],s))
    c=two('asphalt_02_diff_4k.jpg',True); hgt=two('asphalt_02_disp_4k.exr',False); ro=two('asphalt_02_rough_4k.jpg',False)
    c=N.n('ShaderNodeBrightContrast',{0:c,1:.0,2:.10}).outputs[0]
    # 第二种柏油：大块铺，带轮胎印和油渍，乘上去打散重复
    mu=N.n('ShaderNodeVectorMath',{0:img(N,'aerial.jpg',(47.,math.radians(38),.22,.41),True),1:(6.913,7.492,6.775)},operation='MULTIPLY').outputs[0]; c=N.n('ShaderNodeMix',{0:.80,6:c,7:mu},data_type='RGBA',blend_type='MULTIPLY',clamp_result=False).outputs[2]
    # 湿：低处深、亮；高处半干
    wet=N.math('MAXIMUM',low,N.rng(N.noise(.5,4),.44,.60,0.,.85)); c=N.mix(wet,N.mix(.5,c,C(.05,.05,.052)),N.n('ShaderNodeMix',{0:1.,6:c,7:C(.50,.51,.54)},data_type='RGBA',blend_type='MULTIPLY').outputs[2])
    # 漆：石子尖上先磨掉，坑里还留着
    pt=N.math('MULTIPLY',p,N.rng(hgt,.60,.80,1.,.42)); pc=N.mix(.30,C(.62,.61,.56),c); c=N.mix(N.math('MULTIPLY',pt,.92),c,pc)
    c=N.mix(N.rng(crk,.12,.6,0.,1.),c,N.mix(N.rng(N.noise(30.,4,r=.7),.40,.68,0.,1.),C(.007,.0068,.0066),C(.060,.057,.052)))
    c=N.mix(N.math('MULTIPLY',at('sub'),.90),c,C(.007,.0075,.008))
    b=N.n('ShaderNodeBump',{'Strength':.75,'Distance':AMP*.55,'Height':hgt})
    fa=N.math('MULTIPLY',N.rng(xyz.outputs[1],16.,46.,0.,1.),N.math('SUBTRACT',1.,N.math('MULTIPLY',low,.55))); r=N.math('ADD',N.math('SUBTRACT',N.math('MULTIPLY',ro,.80),N.math('MULTIPLY',wet,.30)),N.math('MULTIPLY',fa,.28)); s=N.n('ShaderNodeBsdfPrincipled',{'Base Color':c,'Roughness':r,'IOR':1.5,'Normal':b.outputs[0],'Specular IOR Level':N.math('SUBTRACT',.5,N.math('MULTIPLY',fa,.30)),'Coat Weight':N.math('MULTIPLY',N.math('MULTIPLY',wet,.95),N.math('SUBTRACT',1.,N.math('MULTIPLY',fa,.88))),'Coat Roughness':.13})
    N.t.links.new(s.outputs[0],N.out.inputs[0]); return N.m
def stone_mat():
    N=Nd('石子'); p,xyz=paint(N); oi=N.n('ShaderNodeObjectInfo').outputs['Random']; tc=N.n('ShaderNodeTexCoord').outputs['Object']
    cr=N.n('ShaderNodeValToRGB',{0:oi}); R=cr.color_ramp; R.interpolation='LINEAR'; E=[(0,(.020,.021,.024)),(.26,(.050,.052,.058)),(.50,(.105,.106,.110)),(.68,(.150,.134,.112)),(.82,(.23,.222,.208)),(.92,(.165,.108,.074)),(1,(.42,.405,.375))]
    while len(R.elements)<len(E): R.elements.new(.5)
    for el,(a,k) in zip(R.elements,E): el.position=a; el.color=C(*k)
    sp=N.noise(9.,5,tc,.7); c=N.mix(N.rng(sp,.38,.66,0.,.75),cr.outputs[0],C(.022,.022,.024)); c=N.mix(N.rng(N.noise(26.,2,tc),.64,.72,0.,.5),c,C(.26,.25,.235))
    c=N.mix(N.math('MULTIPLY',p,.88),c,C(.56,.55,.50)); wet=N.noise(.55,4)
    b=N.n('ShaderNodeBump',{'Strength':.45,'Distance':.03,'Height':sp})
    s=N.n('ShaderNodeBsdfPrincipled',{'Base Color':c,'Roughness':N.rng(sp,.3,.7,.30,.66),'Normal':b.outputs[0],'Coat Weight':N.rng(wet,.42,.66,.55,.05),'Coat Roughness':N.rng(sp,.3,.7,.16,.34)})
    N.t.links.new(s.outputs[0],N.out.inputs[0]); return N.m
def water_mat():
    N=Nd('水'); f=N.n('ShaderNodeFresnel',{'IOR':1.42}); lp=N.n('ShaderNodeLightPath'); g=N.n('ShaderNodeBsdfAnisotropic',{'Color':C(1,1,1),'Roughness':.012}); t=N.n('ShaderNodeBsdfTransparent',{'Color':C(.60,.63,.62)})
    m=N.n('ShaderNodeMixShader',{0:N.math('MULTIPLY',f.outputs[0],N.math('SUBTRACT',1.,lp.outputs['Is Shadow Ray'])),1:t.outputs[0],2:g.outputs[0]}); N.t.links.new(m.outputs[0],N.out.inputs[0]); return N.m
def flat_mat(n,c,e):
    N=Nd(n); s=N.n('ShaderNodeEmission',{'Color':C(*c),'Strength':e}); N.t.links.new(s.outputs[0],N.out.inputs[0]); return N.m
# 镜头
cam=D.cameras.new('c'); co=D.objects.new('c',cam); col.objects.link(co); sc.camera=co; co.location=(0,0,EYE); co.rotation_euler=(math.pi/2,0,0)
cam.sensor_fit='HORIZONTAL'; cam.sensor_width=36; cam.lens=F/WCSS*36; cam.shift_y=-(HCSS/2-HOR)/WCSS; cam.clip_end=5000; cam.clip_start=.1
def dcss(y): return EYE*F/(y-HOR)
t0=time.time()
if MODE=='grid':
    m=flat_mat('r',(1,0,0),1)
    for x,y in [(DIE[0],DIE[1]),(RIV[0],RIV[1]),PET]:
        for dx,dy in [(.6,.03),(.03,.6)]:
            bpy.ops.mesh.primitive_plane_add(size=2,location=(x,y,0)); o=bpy.context.object; o.scale=(dx,dy*(y/14),1); o.data.materials.append(m)
    bpy.ops.mesh.primitive_plane_add(size=2,location=(0,2505,0)); o=bpy.context.object; o.scale=(3000,2495,1); o.data.materials.append(flat_mat('g',(.05,.05,.05),1))
else:
    road,stone=road_mat(),stone_mat()
    # 路面：照屏幕的疏密撒点，近处一点对应出图两三个像素
    st=max(2.2,q*1.1)/K; ys=np.concatenate([np.arange(HCSS+14,HOR+9,-st),HOR+9*np.exp(-np.arange(0,40)*.12)]); xs=np.arange(-WCSS/2-16,WCSS/2+16,st); dd=dcss(ys); X=xs[None,:]*dd[:,None]/F; Y=np.repeat(dd[:,None],len(xs),1)
    Z,cr,mm,ed=H(X.ravel(),Y.ravel(),full=True); g=grid('路面',X,Y,Z.reshape(X.shape),road)
    for nm,v in (('sub',sm(.03,-.16,base(X.ravel(),Y.ravel()))),('m',mm),('crk',np.clip(cr*1.3,0,1)),('low',sm(.21,.0,base(X.ravel(),Y.ravel())+.03*fb(X.ravel()*1.3,Y.ravel()*1.3,141,3)))): g.data.attributes.new(nm,'FLOAT','POINT').data.foreach_set('value',v.astype('f4'))
    # 水：平面加雨点的涟漪
    wy=np.concatenate([np.arange(HCSS+14,HOR+9,-st*1.0),HOR+9*np.exp(-np.arange(0,40)*.12)]); wd=dcss(wy); WX=xs[None,:]*wd[:,None]/F; WY=np.repeat(wd[:,None],len(xs),1); WZ=.0010*fb(WX*.8,WY*.5,81,2)*sm(80,30,WY)
    # 每一滴：一道清楚的外圈，里面一两道弱的，四周不匀；大小、新旧都不一样
    # 雨点：每滴两三圈，外圈宽而浅，四周不匀；有两对叠在一起
    for (cx,cy,r,a) in [(-5.0,27.2,1.5,.8),(-3.7,25.9,.72,1.),(3.9,24.0,1.25,.8),(5.0,23.1,.5,1.),(8.0,28.9,1.2,.6),(9,56,1.9,.8),(-12,74,2.6,.8)]:
        R=np.hypot(WX-cx,WY-cy); th=np.arctan2(WY-cy,WX-cx); lam=.20+.16*r; un=np.clip(.62+.40*np.sin(th*1+cx*3)+.22*np.sin(th*3+cy),0,1.2)
        for d_,g_,w_ in ((0,1.,1.),(1.05*lam,.55,.75),(2.0*lam,.25,.6)):
            q_=r-d_
            if q_>.08: WZ+=a*g_*un*.017*lam/.25*np.cos((R-q_)/(lam*w_)*2*np.pi)*np.exp(-((R-q_)/(lam*w_*.62))**2)
    W=grid('水',WX,WY,WZ,water_mat())
    # 石子
    rocks=D.collections.new('石头')
    for i in range(14):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5,radius=1); o=bpy.context.object; me=o.data; v=np.empty(len(me.vertices)*3,'f4'); me.vertices.foreach_get('co',v); v=v.reshape(-1,3); n=rng.normal(size=(15,3)); n/=np.linalg.norm(n,axis=1,keepdims=True); dist=rng.uniform(.62,1.0,15)
        r=dist/np.maximum(v@n.T,.05); r=-np.log(np.exp(-r*16).sum(1))/16; v=v*np.minimum(r,1.35)[:,None]; v*=1+.035*fb(v[:,0]*2.6+i*7,v[:,1]*2.6+v[:,2]*1.9,90,4)[:,None]; v/=np.abs(v).max(0)[None]; me.vertices.foreach_set('co',v.ravel()); me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),bool)); me.materials.append(stone)
        for c in o.users_collection: c.objects.unlink(o)
        rocks.objects.link(o)
    def cells(c,y0,y1,keep=1.):
        out=[]
        ys_=np.arange(y0,y1,c)
        for y in ys_: w=y*WCSS/2/F*1.05+.6; xs_=np.arange(-w,w,c); out.append(np.stack([xs_,np.full_like(xs_,y)],-1))
        p=np.concatenate(out); p+=rng.uniform(-.5,.5,p.shape)*c; return p[rng.random(len(p))<keep]
    P,Sz,Zz=[],[],[]
    def lay(c,y0,y1,s0,s1,prot,keep=1.,loose=False):
        p=cells(c,y0,y1,keep); x,y=p.T; h,cr=H(x,y,False); s=rng.uniform(0,1,len(p))**1.5*(s1-s0)+s0; s=np.stack([s*rng.uniform(.8,1.25,len(s)),s*rng.uniform(.75,1.1,len(s)),s*rng.uniform(.6,.85,len(s))],-1)*.5
        if loose:
            n=fb(x*.35,y*.3,101,3)+.9*np.minimum(cr*2,.5); calm=np.maximum.reduce([G(x,y,0,13.9,2.6,1.9),G(x,y,PET[0],39.,5.5,2.),G(x,y,RIV[0],34,2.6,1.5)]); k=(rng.random(len(p))<np.clip(n*1.15-.36,0,1))&(calm<.4); z=h+s[:,2]*rng.uniform(.55,.9,len(p))
        else:
            k=cr<.12; bare=sm(-.5,.45,fb(x*.5,y*.45,103,3)); z=h-s[:,2]+prot*rng.uniform(.0,1.,len(p))*(.45+.75*bare)
        P.append(np.stack([x,y,z],-1)[k]); Sz.append(s[k]); Zz.append(np.full(k.sum(),1. if loose else .22))
    lay(.17,20,80,.09,.21,.060); lay(.30,44,150,.18,.36,.075)
    lay(.36,7,80,.10,.36,0,.32,True); lay(.13,7,40,.04,.13,0,.65,True); lay(.06,7,22,.02,.06,0,.6,True)
    def rubble(c,y0,y1,s0,s1,keep):
        p=cells(c,y0,y1,keep); x,y=p.T; h,cr=H(x,y); k=cr>.22; s=rng.uniform(s0,s1,len(p)); s=np.stack([s,s*rng.uniform(.65,1.,len(s)),s*rng.uniform(.5,.85,len(s))],-1)*.5
        P.append(np.stack([x,y,h+s[:,2]*rng.uniform(-.1,.8,len(p))],-1)[k]); Sz.append(s[k]); Zz.append(np.ones(k.sum()))
    rubble(.10,7,60,.07,.17,.8); rubble(.05,7,34,.03,.08,.9); rubble(.026,7,18,.014,.036,.9)
    P,Sz,Zz=map(np.concatenate,(P,Sz,Zz)); n=len(P); rot=np.stack([rng.normal(0,1,n)*Zz,rng.normal(0,1,n)*Zz,rng.uniform(0,6.283,n)],-1)
    me=D.meshes.new('点'); me.vertices.add(n); me.vertices.foreach_set('co',P.astype('f4').ravel())
    for nm,a in (('rot',rot),('sz',Sz)): me.attributes.new(nm,'FLOAT_VECTOR','POINT').data.foreach_set('vector',a.astype('f4').ravel())
    o=add('石子',me); ng=D.node_groups.new('撒',"GeometryNodeTree"); ng.interface.new_socket('G',in_out='INPUT',socket_type='NodeSocketGeometry'); ng.interface.new_socket('G',in_out='OUTPUT',socket_type='NodeSocketGeometry')
    A=ng.nodes.new; L=ng.links.new; gi,go=A('NodeGroupInput'),A('NodeGroupOutput'); ip=A('GeometryNodeInstanceOnPoints'); ci=A('GeometryNodeCollectionInfo'); ci.inputs[0].default_value=rocks; ci.inputs['Separate Children'].default_value=True; ci.inputs['Reset Children'].default_value=True
    ip.inputs['Pick Instance'].default_value=True; ri=A('FunctionNodeRandomValue'); ri.data_type='INT'; [setattr(x,'default_value',v) for x,v in zip([x for x in ri.inputs if x.type=='INT'],(0,13))]
    def at(nm): x=A('GeometryNodeInputNamedAttribute'); x.data_type='FLOAT_VECTOR'; x.inputs[0].default_value=nm; return x.outputs[0]
    L(gi.outputs[0],ip.inputs['Points']); L(ci.outputs[0],ip.inputs['Instance']); L([x for x in ri.outputs if x.enabled][0],ip.inputs['Instance Index']); L(at('rot'),ip.inputs['Rotation']); L(at('sz'),ip.inputs['Scale']); L(ip.outputs[0],go.inputs[0]); o.modifiers.new('撒','NODES').node_group=ng
    print('石子',n,'路面点',X.size,round(time.time()-t0,1),flush=True)
    # 云缝里漏出来的那一束：低、暖、软，和天上橙光同一个方向；不直接照进水里
    from mathutils import Vector
    nw=D.collections.new('不照水'); nw.objects.link(W); nw.collection_objects[0].light_linking.link_state='EXCLUDE'
    su=D.lights.new('云缝','SUN'); su.energy=.44; su.color=(1,.66,.40); su.angle=math.radians(9); so=D.objects.new('云缝',su); az,el=math.radians(24),math.radians(13)
    so.rotation_euler=Vector((math.sin(az)*math.cos(el),math.cos(az)*math.cos(el),math.sin(el))).to_track_quat('Z','Y').to_euler(); col.objects.link(so); so.light_linking.receiver_collection=nw
    if MODE=='with':
        # 骰子和宠物的替身：镜头看不见，只管影子、倒影和光
        def ico(p,r,m):
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=r,location=p,rotation=(.4,.2,.3)); o=bpy.context.object; o.data.materials.append(m); o.visible_camera=False; o.visible_glossy=m.name!='亮骰子'; return o
        N=Nd('黑骰子'); s=N.n('ShaderNodeBsdfPrincipled',{'Base Color':C(.02,.02,.022),'Roughness':.25}); N.t.links.new(s.outputs[0],N.out.inputs[0]); ico((DIE[0]-.03,DIE[1]+.05,1.17),1.36,N.m)
        ico((RIV[0],RIV[1],RIV[2]),RIV[2]/.82,flat_mat('亮骰子',(1.,.36,.09),1.15))
        l=D.lights.new('骰光','POINT'); l.energy=1250; l.color=(1,.42,.13); l.shadow_soft_size=1.3; lo=D.objects.new('骰光',l); lo.location=(RIV[0]-.5,RIV[1]-2.9,1.7); col.objects.link(lo)
        lo.light_linking.receiver_collection=nw
        import json
        def card(nm,d,st):
         im=D.images.load(S+'/'+nm+'.png'); b=json.load(open(S+'/'+nm+'.json')); u=d/F
         x0,x1=(b['x0']-195)*u,(b['x1']-195)*u; foot=b['foot']; zt=(foot-b['y0'])*u; zb=(foot-b['y1'])*u
         me=D.meshes.new(nm); me.from_pydata([(x0,d,zb),(x1,d,zb),(x1,d,zt),(x0,d,zt)],[],[(0,1,2,3)]); uv=me.uv_layers.new(); [setattr(uv.data[i],'uv',a) for i,a in enumerate([(0,0),(1,0),(1,1),(0,1)])]
         N=Nd(nm); t=N.n('ShaderNodeTexImage'); t.image=im; e=N.n('ShaderNodeEmission',{'Color':t.outputs[0],'Strength':st}); tr=N.n('ShaderNodeBsdfTransparent'); mx=N.n('ShaderNodeMixShader',{0:t.outputs[1],1:tr.outputs[0],2:e.outputs[0]}); N.t.links.new(mx.outputs[0],N.out.inputs[0])
         o=add(nm,me,N.m); o.visible_camera=False
        card('pet_card',PET[1],.95); card('riv_card',RIV[1],1.25)
        N=Nd('身子'); s=N.n('ShaderNodeBsdfPrincipled',{'Base Color':C(.45,.12,.02),'Roughness':1.}); N.t.links.new(s.outputs[0],N.out.inputs[0])
        for p,r in [((PET[0],PET[1]+1.4,4.6),(3.4,2.2,4.5)),((PET[0]-1.6,PET[1]+.35,.62),(1.65,1.35,.60)),((PET[0]+1.6,PET[1]+.35,.62),(1.65,1.35,.60))]:
            bpy.ops.mesh.primitive_uv_sphere_add(radius=1,location=p); o=bpy.context.object; o.scale=r; o.data.materials.append(N.m); o.visible_camera=False; o.visible_glossy=False
    # 天
    Q=np.load(S+'/sky_env.npy')[::-1]; h,w,_=Q.shape; im=D.images.new('天',w,h,float_buffer=True); im.colorspace_settings.name='Linear Rec.709'; im.pixels.foreach_set(np.concatenate([Q,np.ones((h,w,1),'f4')],-1).astype('f4').ravel()); im.pack()
    wd_=D.worlds.new('w'); sc.world=wd_; wd_.use_nodes=True; t=wd_.node_tree; bg=t.nodes['Background']; e=t.nodes.new('ShaderNodeTexEnvironment'); e.image=im; mp=t.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,0,-math.pi/2); tc=t.nodes.new('ShaderNodeTexCoord'); t.links.new(tc.outputs[0],mp.inputs[0]); t.links.new(mp.outputs[0],e.inputs[0]); t.links.new(e.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=1.
    if '--dof' in sys.argv: cam.dof.use_dof=True; cam.dof.focus_distance=19; cam.dof.aperture_fstop=36/WCSS*F/1000/(2*.035)*1.0
import os
if os.environ.get('CROP'):
    a=[float(v) for v in os.environ['CROP'].split(',')]; rr=sc.render; rr.use_border=True; rr.use_crop_to_border=False; ox=(WCSS-390)/2; rr.border_min_x,rr.border_max_x=(a[0]+ox)/WCSS,(a[2]+ox)/WCSS; rr.border_max_y,rr.border_min_y=1-a[1]/HCSS,1-a[3]/HCSS
r=sc.render; r.engine='CYCLES'; r.resolution_x=int(1400/q); r.resolution_y=int(3100/q); r.resolution_percentage=100; r.film_transparent=MODE!='grid'
cy=sc.cycles; cy.device='CPU'; cy.samples=SPP; cy.use_adaptive_sampling=True; cy.adaptive_threshold=.02; cy.max_bounces=6; cy.diffuse_bounces=2; cy.glossy_bounces=3; cy.transparent_max_bounces=8; cy.sample_clamp_indirect=4; cy.sample_clamp_direct=12; cy.caustics_reflective=False; cy.caustics_refractive=False; cy.use_denoising=MODE!='grid'; cy.denoiser='OPENIMAGEDENOISE'; r.threads_mode='AUTO'; r.use_persistent_data=False
vl=sc.view_layers[0]; vl.use_pass_z=True; vl.use_pass_position=False
r.image_settings.media_type='MULTI_LAYER_IMAGE' if hasattr(r.image_settings,'media_type') else r.image_settings.media_type
r.image_settings.file_format='OPEN_EXR_MULTILAYER'; r.image_settings.color_depth='32'; r.filepath=S+'/'+OUT+'.exr'
bpy.ops.render.render(write_still=True); print('渲完',round(time.time()-t0,1),flush=True)
