"""python3 render.py <bpy目录> <npz> <输出前缀> <缩放> <采样> <clean|occ|grid> [dice.json pet.png]
clean：空场景；occ：宠物和骰子只挡光、不露脸，骰子的光单独一层。都出线性 exr。"""
import sys; sys.path.insert(0,sys.argv[1])
import bpy,json,math,numpy as np
from mathutils import Vector
from cam import *
_,_,npz,out,q,spp,mode=sys.argv[:7]; q=float(q); spp=int(spp)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'; C=sc.cycles
G=np.load(npz); rng=np.random.default_rng(3)
def mesh(name,co,faces):
    m=bpy.data.meshes.new(name); m.vertices.add(len(co)); m.vertices.foreach_set('co',np.asarray(co,np.float32).ravel()); k=faces.shape[1]
    m.loops.add(faces.size); m.loops.foreach_set('vertex_index',faces.ravel().astype(np.int32)); m.polygons.add(len(faces)); m.polygons.foreach_set('loop_start',np.arange(0,faces.size,k,dtype=np.int32)); m.polygons.foreach_set('loop_total',np.full(len(faces),k,np.int32)); m.update(calc_edges=True); m.shade_smooth(); return m
def obj(name,m,col=None): o=bpy.data.objects.new(name,m); (col or sc.collection).objects.link(o); return o
# ---- 材质
def mat(name,stone):
    m=bpy.data.materials.new(name); m.use_nodes=True; T=m.node_tree; N=T.nodes; L=T.links; b=N['Principled BSDF']
    def n(t,**k):
        o=N.new(t)
        for a,v in k.items():
            if a in o.inputs: o.inputs[a].default_value=v
            else: setattr(o,a,v)
        return o
    geo=n('ShaderNodeNewGeometry'); tc=n('ShaderNodeTexCoord'); P=tc.outputs['Object'] if stone else geo.outputs['Position']
    def noise(s,d=6,r=.6): o=n('ShaderNodeTexNoise',Scale=s,Detail=d,Roughness=r); L.new(P,o.inputs['Vector']); return o.outputs['Fac']
    def ramp(f,*st):
        o=n('ShaderNodeValToRGB'); e=o.color_ramp.elements
        for i,(p,c) in enumerate(st):
            k=e[i] if i<2 else e.new(p); k.position=p; k.color=(*c,1)
        L.new(f,o.inputs[0]); return o.outputs[0]
    def mul(a,c,f=1.):
        o=n('ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY'); o.inputs[0].default_value=f; L.new(a,o.inputs[6]); L.new(c,o.inputs[7]); return o.outputs[2]
    if stone:
        at=n('ShaderNodeAttribute',attribute_type='INSTANCER',attribute_name='tone')
        base=ramp(at.outputs['Fac'],(0,(.020,.021,.024)),(.55,(.045,.046,.050)),(.84,(.066,.066,.067)),(.95,(.095,.090,.083)),(1,(.125,.12,.113)))
        col=mul(base,ramp(noise(3.,8,.65),(.3,(.5,.5,.52)),(.7,(1.35,1.33,1.3))))
        v=n('ShaderNodeTexVoronoi',Scale=9.); L.new(P,v.inputs['Vector']); pit=ramp(v.outputs['Distance'],(.12,(0,0,0)),(.34,(1,1,1)))
        b1=n('ShaderNodeBump',Strength=.55,Distance=.05); L.new(pit,b1.inputs['Height']); b2=n('ShaderNodeBump',Strength=.7,Distance=.05); L.new(noise(14,8,.7),b2.inputs['Height']); L.new(b1.outputs[0],b2.inputs['Normal']); L.new(b2.outputs[0],b.inputs['Normal'])
        b.inputs['Roughness'].default_value=.72; b.inputs['Specular IOR Level'].default_value=.35
    else:
        col=ramp(noise(.33,5,.6),(.30,(.017,.0175,.019)),(.5,(.036,.0365,.039)),(.70,(.068,.067,.067)))
        col=mul(col,ramp(noise(26,4,.7),(.3,(.45,.45,.46)),(.52,(1,1,1)),(.72,(1.7,1.68,1.62))),.9)
        bp=n('ShaderNodeBump',Strength=.5,Distance=.02); L.new(noise(48,3,.7),bp.inputs['Height']); L.new(bp.outputs[0],b.inputs['Normal'])
        b.inputs['Roughness'].default_value=.86; b.inputs['Specular IOR Level'].default_value=.25
    L.new(col,b.inputs['Base Color']); return m
ny,nx=int(G['ny']),int(G['nx']); i=(np.arange(ny-1)[:,None]*nx+np.arange(nx-1)[None]).ravel(); g=obj('地',mesh('地',G['co'],np.stack([i,i+1,i+nx+1,i+nx],-1))); g.data.materials.append(mat('砂',0))
if mode!='grid':
    import bmesh; from mathutils import noise as mn
    hid=bpy.data.collections.new('石'); st=mat('石',1)
    for k in range(28):
        bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=5 if k<10 else 4,radius=1); pl=[(Vector(rng.normal(size=3)).normalized(),.46+.36*rng.random()) for _ in range(17)]; off=Vector(rng.random(3)*50)
        for v in bm.verts:
            p=v.co.copy()
            for nn,dd in pl:
                t=p.dot(nn)-dd
                if t>0: p-=nn*t*.985
            p*=1+.10*mn.fractal(p*1.7+off,.9,2.,5)+.035*mn.fractal(p*6+off,.8,2.,4); v.co=p*1.3
        m=bpy.data.meshes.new('石%02d'%k); bm.to_mesh(m); bm.free(); m.shade_smooth(); m.materials.append(st); obj('石%02d'%k,m,hid)
    pm=bpy.data.meshes.new('点'); n=len(G['p']); pm.vertices.add(n); pm.vertices.foreach_set('co',G['p'].ravel())
    for a,t,f in (('rot','FLOAT_VECTOR','vector'),('sc','FLOAT_VECTOR','vector'),('tone','FLOAT','value'),('idx','INT','value')): pm.attributes.new(a,t,'POINT').data.foreach_set(f,G[a].ravel())
    po=obj('点',pm); T=bpy.data.node_groups.new('撒','GeometryNodeTree'); T.interface.new_socket('G',in_out='INPUT',socket_type='NodeSocketGeometry'); T.interface.new_socket('G',in_out='OUTPUT',socket_type='NodeSocketGeometry'); N=T.nodes; L=T.links
    gi=N.new('NodeGroupInput');go=N.new('NodeGroupOutput');I=N.new('GeometryNodeInstanceOnPoints');ci=N.new('GeometryNodeCollectionInfo');ci.inputs['Collection'].default_value=hid;ci.inputs['Separate Children'].default_value=True;ci.inputs['Reset Children'].default_value=True
    def at(nm,ty): o=N.new('GeometryNodeInputNamedAttribute'); o.data_type=ty; o.inputs['Name'].default_value=nm; return next(s for s in o.outputs if s.enabled)
    L.new(gi.outputs[0],I.inputs['Points']);L.new(ci.outputs[0],I.inputs['Instance']);I.inputs['Pick Instance'].default_value=True;L.new(at('idx','INT'),I.inputs['Instance Index']);e=N.new('FunctionNodeEulerToRotation');L.new(at('rot','FLOAT_VECTOR'),e.inputs[0]);L.new(e.outputs[0],I.inputs['Rotation']);L.new(at('sc','FLOAT_VECTOR'),I.inputs['Scale']);L.new(I.outputs[0],go.inputs[0]); po.modifiers.new('撒','NODES').node_group=T
# ---- 镜头：平视，靠竖直偏移把地平线放上去
cam=bpy.data.cameras.new('镜'); co=obj('镜',cam); sc.camera=co; co.location=(0,0,EYE); co.rotation_euler=(math.pi/2,0,0); fw=F*S
cam.sensor_fit='HORIZONTAL'; cam.sensor_width=36; cam.lens=36*fw/OW; cam.shift_x=0; cam.shift_y=-(OH/2-HOR*S)/OW; cam.clip_end=3000; cam.clip_start=.5
if mode!='grid': cam.dof.use_dof=True; cam.dof.focus_distance=19; cam.dof.aperture_fstop=(cam.lens/1000)/(2*.011)   # 光圈半径 .011
# ---- 光
def sun(az,el,e,c,ang): l=bpy.data.lights.new('日','SUN'); l.energy=e; l.color=c; l.angle=math.radians(ang); o=obj('日',l); a,b=math.radians(az),math.radians(el); v=Vector((-math.cos(a)*math.cos(b),-math.sin(a)*math.cos(b),math.sin(b))); o.rotation_euler=v.to_track_quat('Z','Y').to_euler(); return o
key=sun(16,15.5,6.6,(.80,.89,1.),1.1)
w=bpy.data.worlds.new('天'); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(.50,.60,.82,1); bg.inputs[1].default_value=.085
if mode=='grid':
    for nm,(x,d) in dict(宠=PET,骰=DIE,对=RIV).items():
        me=bpy.data.meshes.new(nm); 
        for a,b in ((.5,.02),(.02,.5)): pass
        r=.12*d/20; m=mesh(nm,[(x-r*4,d-r,.0),(x+r*4,d-r,0),(x+r*4,d+r,0),(x-r*4,d+r,0),(x-r/2,d-r*4,.0),(x+r/2,d-r*4,0),(x+r/2,d+r*4,0),(x-r/2,d+r*4,0)],np.array([[0,1,2,3],[4,5,6,7]])); k=bpy.data.materials.new(nm); k.use_nodes=True; b=k.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value=(1,0,0,1); b.inputs['Emission Strength'].default_value=5; m.materials.append(k); obj(nm,m)
    g.hide_render=True; p=mesh('平',[(-900,5,-.01),(900,5,-.01),(9e4,9e5,-.01),(-9e4,9e5,-.01)],np.array([[0,1,2,3]])); obj('平',p); cam.clip_end=1e6
if mode=='occ':
    import bmesh
    lg=sc.view_layers[0].lightgroups
    for nm in ('sun','die','riv'): lg.add(name=nm)
    key.lightgroup='sun'; w.lightgroup='sun'
    J=json.load(open(sys.argv[7]))
    for nm,v,c,e in (('die',J[0],(1,.90,.78),2.2),('riv',J[1],(.80,.87,1.),2.6)):
        bm=bmesh.new(); [bm.verts.new(p) for p in v]; bmesh.ops.convex_hull(bm,input=bm.verts); m=bpy.data.meshes.new(nm); bm.to_mesh(m); bm.free(); o=obj(nm,m); o.visible_camera=False; o.lightgroup=nm
        k=bpy.data.materials.new(nm); k.use_nodes=True; T=k.node_tree; b=T.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(.03,.03,.03,1); b.inputs['Emission Color'].default_value=(*c,1)
        gg=T.nodes.new('ShaderNodeNewGeometry'); dt=T.nodes.new('ShaderNodeVectorMath'); dt.operation='DOT_PRODUCT'; dt.inputs[1].default_value=(-.25,-.75,.45) if nm=='riv' else (0,-.35,.85); T.links.new(gg.outputs['True Normal'],dt.inputs[0]); mr=T.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value=-.6; mr.inputs[2].default_value=.9; mr.inputs[3].default_value=0; mr.inputs[4].default_value=e*1.6; T.links.new(dt.outputs['Value'],mr.inputs[0]); T.links.new(mr.outputs[0],b.inputs['Emission Strength']); m.materials.append(k)
    # 宠物：照它的轮廓吹成一个鼓的身子，只用来挡光
    from scipy.ndimage import distance_transform_edt as edt; im=bpy.data.images.load(sys.argv[8]); iw,ih=im.size; a=np.array(im.pixels[:],np.float32).reshape(ih,iw,4)[::-1,:,3]>.5; dt=edt(a); k=PET[1]/F*(W/iw); bm=bmesh.new(); left=a.copy(); yy,xx=np.mgrid[:ih,:iw]; c=0
    while c<420 and left.any():
        j=np.argmax(np.where(left,dt,0)); y,x=divmod(j,iw); r=dt[y,x]
        if r<4: break
        left[(yy-y)**2+(xx-x)**2<(r*.62)**2]=False; X=(x*W/iw-W/2)*PET[1]/F; Z=EYE-(y*W/iw-HOR)*PET[1]/F; bmesh.ops.create_icosphere(bm,subdivisions=2,radius=r*k,matrix=__import__('mathutils').Matrix.Translation((X,PET[1]+r*k*.3,Z))); c+=1
    m=bpy.data.meshes.new('宠'); bm.to_mesh(m); bm.free(); o=obj('宠',m); o.visible_camera=False; k=bpy.data.materials.new('毛'); k.use_nodes=True; k.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.5,.13,.02,1); m.materials.append(k); print('宠物球',c)
# ---- 出图
r=sc.render; r.resolution_x=round(OW*q); r.resolution_y=round(OH*q); r.film_transparent=True; C.samples=spp; C.use_adaptive_sampling=True; C.adaptive_threshold=.012; C.max_bounces=3; C.diffuse_bounces=2; C.use_denoising=False; C.sample_clamp_indirect=3; r.threads_mode='FIXED'; r.threads=4; r.use_persistent_data=False; C.pixel_filter_type='BLACKMAN_HARRIS'; C.filter_width=1.4
vl=sc.view_layers[0]; vl.use_pass_z=True; vl.cycles.denoising_store_passes=True
sc.view_settings.view_transform='Standard'; r.image_settings.media_type='MULTI_LAYER_IMAGE'; r.image_settings.file_format='OPEN_EXR_MULTILAYER'; r.image_settings.color_depth='16'; r.image_settings.exr_codec='ZIP'; r.filepath=out
if mode!='grid' : # 只渲地：天那一块是空的，不花时间
    r.use_border=True; r.use_crop_to_border=False; r.border_min_x=0; r.border_max_x=1; r.border_min_y=0; r.border_max_y=1-(HOR*S-30)/OH
import time; t=time.time(); bpy.ops.render.render(write_still=True); print('用时 %.0f 秒'%(time.time()-t))
