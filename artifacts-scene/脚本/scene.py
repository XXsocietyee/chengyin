# 末世：雨后的旧柏油路。Blender Cycles。没有扫描材质，石子、沥青、裂缝、积水全是真几何。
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
    c1=np.where(m>.02,1-sm(w*.55,w*1.25+.015,e),0)*sm(0,.3,m)
    d2,_=LT.query(np.stack([x+.06*vn(x*6,y*6,51),y+.06*vn(x*6+5,y*6,52)],-1),workers=-1); w2=.10*(1+.75*vn(x*.9,y*.9,53)); c2=1-sm(w2*.55,w2*1.3+.02,d2)
    return np.maximum(c1,c2),np.minimum(e+9*(m<.05),d2)
G=lambda x,y,cx,cy,rx,ry:np.exp(-((x-cx)/rx)**2-((y-cy)/ry)**2)
def base(x,y):
    """路面大起伏，水面在 0；大于 0 是露出来的路面"""
    far=sm(45,90,y); h=.13+.19*fb(x/10.,y/15.,61,2)*(1-.2*far)+.022*fb(x/1.9,y/2.2,64,2)
    h-=.62*G(x,y,.8,25.2,8.5,5.6)+.36*G(x,y,-6,30,5,5)+.35*G(x,y,4.6,20.0,3.0,3.2)+.30*G(x,y,-4.4,12.6,1.5,1.7)
    h-=.30*G(x,y,10,57,13,7)+.32*G(x,y,-15,74,17,8)+.34*G(x,y,14,102,24,10)+.3*G(x,y,-20,135,30,14)
    k=np.maximum.reduce([G(x,y,DIE[0],13.9,3.0,2.4),G(x,y,PET[0],39.6,6,3.4),G(x,y,RIV[0],34.4,2.6,2.4)]); k=np.clip(k*1.6,0,1)
    return h*(1-k)+(.085+.02*fb(x/1.5,y/1.5,66,2))*k
def H(x,y,det=True):
    h=base(x,y); c,e=crack(x,y); h=h-c*(.34+.1*vn(x*3,y*3,71))+.03*np.exp(-(e/.16)**2)*(c<.5)
    if det: h=h+.007*fb(x*3.1,y*3.1,72,3)+.007*fb(x*13,y*13,75,3)
    return h,c
# ---- 场景 ----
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
def road_mat():
    N=Nd('沥青'); p,xyz=paint(N); wet=N.noise(.55,4); g=N.noise(34.,4,r=.7)
    c=N.mix(N.rng(g,.35,.72,0.,1.),C(.0075,.0078,.0085),C(.040,.039,.038)); c=N.mix(N.rng(N.noise(.4,3),.42,.66,0.,.6),c,C(.030,.026,.021)); c=N.mix(N.math('MULTIPLY',p,.85),c,C(.47,.46,.42))
    b=N.n('ShaderNodeBump',{'Strength':.55,'Distance':.022,'Height':N.math('ADD',g,N.math('MULTIPLY',N.noise(95.,2),.5))})
    r=N.rng(wet,.36,.62,.20,.52); s=N.n('ShaderNodeBsdfPrincipled',{'Base Color':c,'Roughness':r,'IOR':1.5,'Normal':b.outputs[0],'Coat Weight':N.rng(wet,.40,.62,1.,.25),'Coat Roughness':.13})
    N.t.links.new(s.outputs[0],N.out.inputs[0]); return N.m
def stone_mat():
    N=Nd('石子'); p,xyz=paint(N); oi=N.n('ShaderNodeObjectInfo').outputs['Random']; tc=N.n('ShaderNodeTexCoord').outputs['Object']
    cr=N.n('ShaderNodeValToRGB',{0:oi}); R=cr.color_ramp; R.interpolation='LINEAR'; E=[(0,(.020,.021,.024)),(.26,(.050,.052,.058)),(.50,(.105,.106,.110)),(.68,(.150,.134,.112)),(.82,(.23,.222,.208)),(.92,(.165,.108,.074)),(1,(.42,.405,.375))]
    while len(R.elements)<len(E): R.elements.new(.5)
    for el,(a,k) in zip(R.elements,E): el.position=a; el.color=C(*k)
    sp=N.noise(9.,5,tc,.7); c=N.mix(N.rng(sp,.38,.66,0.,.75),cr.outputs[0],C(.022,.022,.024)); c=N.mix(N.rng(N.noise(26.,2,tc),.64,.72,0.,.5),c,C(.26,.25,.235))
    c=N.mix(N.math('MULTIPLY',p,.88),c,C(.56,.55,.50)); wet=N.noise(.55,4)
    b=N.n('ShaderNodeBump',{'Strength':.45,'Distance':.03,'Height':sp})
    s=N.n('ShaderNodeBsdfPrincipled',{'Base Color':c,'Roughness':N.rng(sp,.3,.7,.30,.66),'Normal':b.outputs[0],'Coat Weight':N.rng(wet,.42,.66,.95,.12),'Coat Roughness':N.rng(sp,.3,.7,.05,.17)})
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
    Z,_=H(X.ravel(),Y.ravel()); grid('路面',X,Y,Z.reshape(X.shape),road)
    # 水：平面加雨点的涟漪
    wy=np.concatenate([np.arange(HCSS+14,HOR+9,-st*1.0),HOR+9*np.exp(-np.arange(0,40)*.12)]); wd=dcss(wy); WX=xs[None,:]*wd[:,None]/F; WY=np.repeat(wd[:,None],len(xs),1); WZ=.0010*fb(WX*.8,WY*.5,81,2)*sm(80,30,WY)
    for (cx,cy,r,a) in [(-1.9,21.6,1.15,1.),(3.9,24.9,1.9,.8),(-5.3,26.8,1.3,.9),(4.7,19.4,.62,1.),(1.6,28.9,.8,.9),(-6.6,33.,2.1,.7),(-4.3,12.4,.34,.8),(7.6,28.4,.9,.9),(-2.4,29.8,2.0,.5),(8,55,2.6,.8),(12.5,61,1.6,.9),(-13,74,3,.8),(3.2,22.2,.32,1.)]:
        R=np.hypot(WX-cx,WY-cy); lam=.17+.085*r; WZ+=a*.040*lam/.25*np.cos((R-r)/lam*2*np.pi)*np.exp(-((R-r)/(lam*1.35))**2)+a*.016*np.cos((R-r*.45)/lam*2.6*np.pi)*np.exp(-((R-r*.45)/(lam*1.0))**2)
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
            n=fb(x*.35,y*.3,101,3)+.9*np.minimum(cr*2,.5); calm=np.maximum.reduce([G(x,y,0,13.9,2.6,1.9),G(x,y,PET[0],39.,5.5,2.),G(x,y,RIV[0],34,2.6,1.5)]); k=(rng.random(len(p))<np.clip(n*1.15-.50,0,1))&(calm<.4); z=h+s[:,2]*rng.uniform(.55,.9,len(p))
        else:
            k=cr<.12; bare=sm(-.5,.45,fb(x*.5,y*.45,103,3)); z=h-s[:,2]+prot*rng.uniform(.0,1.,len(p))*(.45+.75*bare)
        P.append(np.stack([x,y,z],-1)[k]); Sz.append(s[k]); Zz.append(np.full(k.sum(),1. if loose else .22))
    lay(.36,7,130,.30,.52,.034); lay(.36,7,130,.26,.46,.030); lay(.21,7,90,.17,.32,.030); lay(.21,7,60,.15,.30,.030); lay(.115,7,42,.08,.17,.026); lay(.058,7,24,.035,.09,.020)
    lay(.34,7,80,.12,.40,0,.5,True); lay(.12,7,36,.03,.12,0,.8,True)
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
    su=D.lights.new('云缝','SUN'); su.energy=.52; su.color=(1,.66,.40); su.angle=math.radians(9); so=D.objects.new('云缝',su); az,el=math.radians(24),math.radians(13)
    so.rotation_euler=Vector((math.sin(az)*math.cos(el),math.cos(az)*math.cos(el),math.sin(el))).to_track_quat('Z','Y').to_euler(); col.objects.link(so); so.light_linking.receiver_collection=nw
    if MODE=='with':
        # 骰子和宠物的替身：镜头看不见，只管影子、倒影和光
        def ico(p,r,m):
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=r,location=p,rotation=(.4,.2,.3)); o=bpy.context.object; o.data.materials.append(m); o.visible_camera=False; o.visible_glossy=m.name!='亮骰子'; return o
        N=Nd('黑骰子'); s=N.n('ShaderNodeBsdfPrincipled',{'Base Color':C(.02,.02,.022),'Roughness':.25}); N.t.links.new(s.outputs[0],N.out.inputs[0]); ico(DIE,DIE[2]/.80,N.m)
        ico((RIV[0],RIV[1],RIV[2]),RIV[2]/.82,flat_mat('亮骰子',(1.,.36,.09),1.15))
        l=D.lights.new('骰光','POINT'); l.energy=2300; l.color=(1,.42,.13); l.shadow_soft_size=1.3; lo=D.objects.new('骰光',l); lo.location=(RIV[0]-.6,RIV[1]-3.3,2.3); col.objects.link(lo)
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
        for p,r in [((PET[0],PET[1]+1.4,5.2),(3.1,1.9,4.8)),((PET[0]-1.7,PET[1]+.5,.75),(1.3,1.2,.72)),((PET[0]+1.7,PET[1]+.5,.75),(1.3,1.2,.72))]:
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
