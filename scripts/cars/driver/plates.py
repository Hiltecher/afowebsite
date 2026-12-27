# The driver as layers: light, shine and rim light on plain cloth, and which dot of the suit's paint file shows where. Any suit can then be put on him without the model.
import sys; from scene import *
W_,SPP=int(sys.argv[1]),int(sys.argv[2]); what=sys.argv[3].split(',') if len(sys.argv)>3 else ['key','keys','rim','rims','uv']; OUT=os.environ.get('OUT','out'); os.makedirs(OUT,exist_ok=True); os.makedirs('png',exist_ok=True)
WIDE=float(os.environ.get('WIDE',1.0)); HEL=float(os.environ.get('HEL',.310)); POSE=os.environ.get('POSE','hips'); YAW=POSES[POSE]['yaw']
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene; S.render.engine='CYCLES'; C=S.cycles
d,W,T=pose(POSE); hc=W['HELMET'][:3,3]+np.array([0,.085-.131+HEL/2-.004,.035]); HC=zup(hc[None])[0]
nmS=bpy.data.images.load(os.path.abspath(png('tex/2016_Suit_NM.dds','png/suit_nm.png',True))); nmG=bpy.data.images.load(os.path.abspath(png('tex/2016_Gloves_NM.dds','png/glove_nm.png',True))); [setattr(i.colorspace_settings,'name','Non-Color') for i in(nmS,nmG)]
def mat(kind,nm=None,gid=0):
    m=bpy.data.materials.new(kind); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); N=nt.nodes.new; L=nt.links.new; o=N('ShaderNodeOutputMaterial')
    if kind=='uv':
        u=N('ShaderNodeUVMap'); u.uv_map='uv'; a=N('ShaderNodeVectorMath'); a.operation='ADD'; a.inputs[1].default_value=(0,0,gid); e=N('ShaderNodeEmission'); L(u.outputs[0],a.inputs[0]); L(a.outputs[0],e.inputs[0]); L(e.outputs[0],o.inputs[0]); return m
    if kind=='hold': L(N('ShaderNodeHoldout').outputs[0],o.inputs[0]); return m
    if kind=='black': b=N('ShaderNodeBsdfDiffuse'); b.inputs[0].default_value=(.010,.010,.011,1); L(b.outputs[0],o.inputs[0]); return m
    t=N('ShaderNodeTexImage'); t.image=nm; q=N('ShaderNodeNormalMap'); q.inputs['Strength'].default_value=1.0; L(t.outputs[0],q.inputs['Color'])
    g=N('ShaderNodeNewGeometry'); no=N('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=700; no.inputs['Detail'].default_value=3; L(g.outputs['Position'],no.inputs['Vector']); bp=N('ShaderNodeBump'); bp.inputs['Strength'].default_value=.25; bp.inputs['Distance'].default_value=.0007; L(no.outputs[0],bp.inputs['Height']); L(q.outputs[0],bp.inputs['Normal'])
    if kind=='white': b=N('ShaderNodeBsdfDiffuse'); b.inputs[0].default_value=(.8,.8,.8,1); b.inputs['Roughness'].default_value=.5; L(bp.outputs[0],b.inputs['Normal']); L(b.outputs[0],o.inputs[0]); return m
    b=N('ShaderNodeBsdfAnisotropic'); b.inputs['Roughness'].default_value=.52; L(bp.outputs[0],b.inputs['Normal']); f=N('ShaderNodeFresnel'); f.inputs[0].default_value=1.38; L(bp.outputs[0],f.inputs['Normal']); k=N('ShaderNodeBsdfDiffuse'); k.inputs[0].default_value=(0,0,0,1); x=N('ShaderNodeMixShader'); L(f.outputs[0],x.inputs[0]); L(k.outputs[0],x.inputs[1]); L(b.outputs[0],x.inputs[2]); L(x.outputs[0],o.inputs[0]); return m
M={('suit',k):mat(k,nmS,1) for k in('uv','white','shine')}|{('Gloves',k):mat(k,nmG,2) for k in('uv','white','shine')}; blk=mat('black'); hold=mat('hold'); ob={}
for k,s in(('suit',2),('Gloves',2),('GEO_Driver_FACE',1)):
    q=d.mesh[k]; co=zup(d.posed(k,W,T)); co[:,0]*=WIDE; i=q['i'] if k!='GEO_Driver_FACE' else q['i'][co[q['i'],2].max(1)<HC[2]]; ob[k]=mesh(k,co,i,q['uv'],s,blk)
a=math.radians(YAW); right=np.array([math.cos(a),math.sin(a),0]); back=np.array([-math.sin(a),math.cos(a),0]); up=np.array([0,0,1.]); view=lambda x,y,z:right*x+up*y-back*z
bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,location=HC); lid=bpy.context.object; lid.scale=(.118*HEL/.262,.148*HEL/.262,.130*HEL/.262); lid.rotation_euler=(0,0,math.radians(YAW-{'left':39,'front':8,'right':-39}[HEADS.get(POSE,('left',0))[0]])); lid.visible_camera=False; lid.data.materials.append(blk)
TOP,BOT=float(os.environ.get('TOP',1.505)),float(os.environ.get('BOT',.672)); DIST=4.0; SZ=TOP-BOT
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); S.collection.objects.link(co); S.camera=co; cx=float(os.environ.get('CX',.0)); eye=HC+view(0,.14,DIST); co.location=eye; el=math.atan2(.14,DIST); co.rotation_euler=(math.pi/2-el,0,a); cam.sensor_fit='VERTICAL'; cam.angle_y=2*math.atan(SZ/2/DIST); cam.shift_y=((TOP+BOT)/2-HC[2])/SZ; cam.shift_x=cx/SZ
from hans import hans; bpy.context.view_layer.update()
def carbon(kind):
    m=bpy.data.materials.new('carbon_'+kind); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); N=nt.nodes.new; L=nt.links.new; o=N('ShaderNodeOutputMaterial')
    if kind=='light': b=N('ShaderNodeBsdfDiffuse'); b.inputs[0].default_value=(.014,.014,.015,1); L(b.outputs[0],o.inputs[0]); return m
    g=N('ShaderNodeNewGeometry'); w=N('ShaderNodeTexChecker'); w.inputs['Scale'].default_value=330; L(g.outputs['Position'],w.inputs['Vector']); mr=N('ShaderNodeMapRange'); mr.inputs['To Min'].default_value=.20; mr.inputs['To Max'].default_value=.42; L(w.outputs['Fac'],mr.inputs['Value']); b=N('ShaderNodeBsdfAnisotropic'); L(mr.outputs[0],b.inputs['Roughness']); f=N('ShaderNodeFresnel'); f.inputs[0].default_value=1.65; k=N('ShaderNodeBsdfDiffuse'); k.inputs[0].default_value=(0,0,0,1); x=N('ShaderNodeMixShader'); L(f.outputs[0],x.inputs[0]); L(k.outputs[0],x.inputs[1]); L(b.outputs[0],x.inputs[2]); L(x.outputs[0],o.inputs[0]); return m
def strapm():
    m=bpy.data.materials.new('strap'); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); b=nt.nodes.new('ShaderNodeBsdfDiffuse'); b.inputs[0].default_value=(.02,.02,.022,1); o=nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(b.outputs[0],o.inputs[0]); return m
CB={k:carbon(k) for k in('light','shine')}; HANS=hans(ob['suit'],HC,HEL,CB['light'],strapm(),None) if os.environ.get('HANS','1')=='1' else []
from mathutils import Vector
def sun(v,e,ang):
    l=bpy.data.lights.new('l','SUN'); l.energy=e; l.angle=math.radians(ang); o=bpy.data.objects.new('l',l); S.collection.objects.link(o); o.rotation_euler=Vector(view(*v)).to_track_quat('Z','Y').to_euler(); return o
KEY=[sun((-2,3,2.5),2.9,12),sun((3,1,1.4),.8,30)]; RIM=[sun((-3,1.0,-2.9),2.7,12),sun((3,1.0,-2.3),3.3,12)]
S.world=bpy.data.worlds.new('w'); S.world.use_nodes=True; bg=S.world.node_tree.nodes['Background']; bg.inputs[0].default_value=(1,1,1,1)
HW=float(os.environ.get('AR',1.27)); S.render.resolution_y=W_; S.render.resolution_x=round(W_*HW/8)*8; cam.sensor_fit='VERTICAL'; S.render.film_transparent=True; S.render.image_settings.file_format='OPEN_EXR'; S.render.image_settings.color_depth='32'; S.render.image_settings.color_mode='RGBA'; C.max_bounces=4; C.diffuse_bounces=3
def go(name,mt,key,rim,world,dn=True):
    for k in('suit','Gloves'): ob[k].data.materials[0]=M[k,mt]
    ob['GEO_Driver_FACE'].data.materials[0]=blk if dn else hold
    for h in HANS: h.data.materials[0]=hold if not dn else (CB['shine'] if mt=='shine' and h.name.startswith('hans') else blk if mt=='shine' else CB['light'])
    for l in KEY: l.hide_render=not key
    for l in RIM: l.hide_render=not rim
    bg.inputs[1].default_value=world; C.samples=SPP if dn else 1; C.use_denoising=dn; C.use_adaptive_sampling=dn; C.pixel_filter_type='BLACKMAN_HARRIS' if dn else 'BOX'; C.filter_width=1.4 if dn else .01; S.render.resolution_percentage=100 if dn else 300
    S.render.filepath=f'{OUT}/{name}.exr'; bpy.ops.render.render(write_still=True); print('did',name,flush=True)
for n,a_ in(('key',('white',1,0,.30)),('keys',('shine',1,0,.30)),('rim',('white',0,1,0)),('rims',('shine',0,1,0)),('uv',('uv',0,0,0,False))):
    if n in what: go(n,*a_)
from bpy_extras.object_utils import world_to_camera_view as w2c
S.render.resolution_percentage=100; bpy.context.view_layer.update(); p=w2c(S,co,Vector(HC)); json.dump({'x':p[0],'y':1-p[1],'h':HEL/SZ},open(OUT+'/helmet.json','w')); print('HELMET',p[0],1-p[1],HEL/SZ)
