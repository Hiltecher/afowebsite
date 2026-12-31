# kit.py : what the Motorhome's pictures share. Materials, boxes, lights, people, and the passes that let one picture wear every team's paint.
import sys,os,math,json; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','tunnel')); import bpy,numpy as np
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
bpy.ops.wm.read_factory_settings(use_empty=True)
import people,hands
from hands import F,RT,UP,unit
S=bpy.context.scene; PM=[]          # PM: every colour that is the team's paint
def shoot(w,h,sc,spp,lens,loc,pan=0,tilt=0,shift_y=0,shift_x=0):
    S.render.engine='CYCLES'; S.cycles.samples=spp; S.cycles.use_denoising=True; S.cycles.max_bounces=7; S.cycles.sample_clamp_indirect=6; S.cycles.caustics_reflective=False; S.cycles.caustics_refractive=False; S.cycles.transparent_max_bounces=12
    S.render.resolution_x=int(w*sc); S.render.resolution_y=int(h*sc); S.view_settings.view_transform='Raw'; r=S.render.image_settings; r.file_format='OPEN_EXR'; r.color_depth='32'; r.color_mode='RGBA'
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); S.collection.objects.link(o); S.camera=o; o.location=loc; o.rotation_euler=(math.radians(90+tilt),0,math.radians(-pan)); c.sensor_fit='HORIZONTAL'; c.sensor_width=36; c.lens=lens; c.shift_y=shift_y; c.shift_x=shift_x; bpy.context.view_layer.update(); S['wh']=(w,h)
def pct(p): q=world_to_camera_view(S,S.camera,Vector([float(v) for v in p])); return [round(100*q.x,2),round(100-100*q.y,2)]          # where a point lands, in percent of the picture
def boxed(*P): a=np.array([pct(p) for p in P]); return [round(float(v),2) for v in(*a.min(0),*(a.max(0)-a.min(0)))]          # x, y, width, height
def matrix(tl,tr,bl,w,h):          # the SVG matrix that lays a w by h drawing on a flat thing in the picture
    W,H=S['wh']; a,b,c=(np.array(pct(p))*(W/100,H/100) for p in(tl,tr,bl)); return [round(float(v),4) for v in(*((b-a)/w),*((c-a)/h),*a)]
bsdf=lambda k:k.node_tree.nodes['Principled BSDF']
def mat(n,col,r=.5,m=0,e=0,coat=0,ec=(1,1,1)):
    k=bpy.data.materials.new(n); k.use_nodes=True; b=bsdf(k); b.inputs['Base Color'].default_value=(*(col if isinstance(col,tuple) else (col,)*3),1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=m; b.inputs['Coat Weight'].default_value=coat
    if e: b.inputs['Emission Color'].default_value=(*ec,1); b.inputs['Emission Strength'].default_value=e
    return k
def painted(n,r=.4,coat=0): k=mat(n,.8,r,coat=coat); PM.append(bsdf(k).inputs['Base Color']); return k
def noisy(k,lo,hi,sc=1.6):
    nt=k.node_tree; nz=nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=sc; nz.inputs['Detail'].default_value=9; rr=nt.nodes.new('ShaderNodeMapRange')
    for i,v in(('From Min',.3),('From Max',.7),('To Min',lo),('To Max',hi)): rr.inputs[i].default_value=v
    tc=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'],nz.inputs['Vector']); nt.links.new(nz.outputs['Fac'],rr.inputs['Value']); nt.links.new(rr.outputs['Result'],bsdf(k).inputs['Roughness']); return k
V3=lambda x,y,z:np.array([x,y,z],float)
def mesh(v,F,m,smooth=False):
    me=bpy.data.meshes.new('m'); me.from_pydata([tuple(p) for p in v],[],F); me.materials.append(m); o=bpy.data.objects.new('m',me); S.collection.objects.link(o)
    if smooth: me.shade_smooth()
    return o
def box(x0,x1,y0,y1,z0,z1,m,bev=0,fn=None):
    fn=fn or V3; o=mesh([fn(x,y,z) for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)],[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],m)
    if bev: d=o.modifiers.new('v','BEVEL'); d.width=bev; d.segments=3; o.data.shade_smooth(); o.modifiers.new('n','WEIGHTED_NORMAL')
    return o
def rod(a,b,r,m,n=20):
    a,b=Vector(a),Vector(b); d=b-a; bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=r,depth=d.length,location=(a+b)/2); o=bpy.context.object; o.rotation_mode='QUATERNION'; o.rotation_quaternion=d.to_track_quat('Z','Y'); o.data.materials.append(m); o.data.shade_smooth(); d=o.modifiers.new('e','EDGE_SPLIT'); return o
def ball(p,r,m,sq=(1,1,1)): bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,radius=r,location=p); o=bpy.context.object; o.scale=sq; o.data.materials.append(m); o.data.shade_smooth(); return o
def rounded(x0,x1,z0,z1,r,n=8):
    P=[]
    for cx,cz,a0 in((x1-r,z1-r,0),(x0+r,z1-r,90),(x0+r,z0+r,180),(x1-r,z0+r,270)): P+=[(cx+r*math.cos(math.radians(a0+90*i/n)),cz+r*math.sin(math.radians(a0+90*i/n))) for i in range(n+1)]
    return P
def slab(P,y0,y1,m,bev=0):          # a flat outline in x and z, as thick as y0 to y1
    n=len(P); o=mesh([(x,y0,z) for x,z in P]+[(x,y1,z) for x,z in P],[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)],m)
    if bev: d=o.modifiers.new('v','BEVEL'); d.width=bev; d.segments=2; d.limit_method='ANGLE'
    return o
def sheet(holes,outer,y,t,m,bev=0):          # a flat panel in x and z with holes cut in it, t thick, its face at y
    c=bpy.data.curves.new('s','CURVE'); c.dimensions='2D'; c.fill_mode='BOTH'; c.extrude=t/2; c.bevel_depth=bev; c.bevel_resolution=2
    for P in[outer,*holes]:
        s=c.splines.new('POLY'); s.points.add(len(P)-1); s.use_cyclic_u=True
        for q,(x,z) in zip(s.points,P): q.co=(x,z,0,1)
    c.materials.append(m); o=bpy.data.objects.new('s',c); o.rotation_euler=(math.pi/2,0,0); o.location=(0,y+t/2+bev,0); S.collection.objects.link(o); return o
def picture(path,quad,m=None,k=.8,r=.4,alpha=True,e=0):          # a picture on a flat square: corners from bottom left, going round
    im=bpy.data.images.load(path,check_existing=True); m=mat('pic',k,r); nt=m.node_tree; b=bsdf(m); t=nt.nodes.new('ShaderNodeTexImage'); t.image=im
    if alpha: nt.links.new(t.outputs['Alpha'],b.inputs['Alpha'])
    else: b.inputs['Base Color'].default_value=(0,0,0,1); nt.links.new(t.outputs['Color'],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=e
    if alpha and e: b.inputs['Emission Color'].default_value=(1,1,1,1); b.inputs['Emission Strength'].default_value=e
    o=mesh(quad,[(0,1,2,3)],m); uv=o.data.uv_layers.new(name='uv')
    for q_,p_ in zip(uv.data,((0,0),(1,0),(1,1),(0,1))): q_.uv=p_
    return o
def area(loc,to,e,sx,sy,col=(1,1,1),spread=180,seen=False):
    l=bpy.data.lights.new('f','AREA'); l.energy=e; l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; l.spread=math.radians(spread); l.color=col; o=bpy.data.objects.new('f',l); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); S.collection.objects.link(o); o.visible_glossy=seen; o.visible_camera=False; return o
def spot(loc,to,e,size=75,soft=.08,blend=.8,col=(1,1,1)):
    l=bpy.data.lights.new('s','SPOT'); l.energy=e; l.spot_size=math.radians(size); l.spot_blend=blend; l.shadow_soft_size=soft; l.color=col; o=bpy.data.objects.new('s',l); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); S.collection.objects.link(o); o.visible_glossy=False; return o
def world(c,e=1): w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; b=w.node_tree.nodes['Background']; b.inputs[0].default_value=(*c,1); b.inputs[1].default_value=e
def dusk(low,high,top=.35):          # a sky that darkens as it goes up
    world(low); nt=S.world.node_tree; b=nt.nodes['Background']; tc=nt.nodes.new('ShaderNodeTexCoord'); sp=nt.nodes.new('ShaderNodeSeparateXYZ'); r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.interpolation='EASE'; r.color_ramp.elements[0].color=(*low,1); r.color_ramp.elements[1].color=(*high,1); r.color_ramp.elements[1].position=top; nt.links.new(tc.outputs['Generated'],sp.inputs[0]); nt.links.new(sp.outputs[2],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs[0])
# People are Rocketbox avatars (see the README). look: the way they face. shirt: 'paint', a colour, or None for the clothes they came in.
def who(name,anim,frame,x,y,look,shirt=None,z=0,seat=None,trousers=(.012,.013,.016),waist=.9,edit=None,**k):
    hands.EDIT[0]=edit
    d=np.array([look[0],look[1],0.]); t=math.degrees(math.atan2(d[0],-d[1])); mine=[]; n0=set(bpy.data.materials); o,rest,co,hand=people.person(name,anim,frame,(x,y,z),t,mine,trousers=trousers,waist=waist,**k)
    for m in set(bpy.data.materials)-n0:          # skin lets a little light in
        if m.name.startswith(name+'_head'): b=bsdf(m); b.inputs['Subsurface Weight'].default_value=.18; b.inputs['Subsurface Radius'].default_value=(1,.35,.2); b.inputs['Subsurface Scale'].default_value=.008; b.inputs['Roughness'].default_value=.48
    if seat is not None:          # sitting: the hips go to the chair, not the feet to the floor
        up=seat-hand['hip'][2]; c=co+(0,0,up); o.data.vertices.foreach_set('co',c.ravel()); o.data.update(); co=c; hand={a:b+(0,0,up) for a,b in hand.items()}
    if shirt=='paint': PM.extend(mine)
    elif shirt is not None:
        for s in mine: s.default_value=(*(shirt if isinstance(shirt,tuple) else (shirt,)*3),1)
    else:
        for m in set(bpy.data.materials)-n0:
            if not m.name.startswith(name+'_body'): continue
            nt=m.node_tree; b=bsdf(m); t_=next(l.from_node for l in nt.links if l.to_node.type=='MIX' and l.from_node.type=='TEX_IMAGE' and l.to_socket.type=='RGBA'); nt.links.new(t_.outputs['Color'],b.inputs['Base Color'])
    return dict(o=o,rest=rest,co=co,hand=hand,d=d/np.linalg.norm(d),name=name)
def held(w,side):          # the axes of what a hand holds, once it's in the picture: across the fingers, out of the palm, towards the thumb
    h=w['hand']; c=h[side+'c']; X,Y,Z=(h[side+a]-c for a in 'xyz'); return lambda x,y,z:c+X*x+Y*y+Z*z
def pad(w,side,wd,ht,t,back,front,lines=None,r=.006):          # something flat in a hand that did plate(): wd out along the fingers, ht across them
    f=held(w,side); g=lambda x,y,z:f(y*0+x,z,y); box(0,wd,-ht/2,ht/2,-t/2,t/2,back,.002,fn=g); box(r,wd-r,-ht/2+r,ht/2-r,t/2,t/2+.0006,front,fn=g)
    if lines: [box(wd-.018-i*.012-.0016,wd-.018-i*.012,-ht/2+.016,-ht/2+.016+l,t/2+.0006,t/2+.001,lines,fn=g) for i,l in enumerate((.09,.07,.095,.05,.085,.06))]
def camera(w,dark,trim,steel,lens,rec=None):          # a TV camera on its legs, in front of whoever had cameraman() done to him
    h=w['hand']['head']; d=w['d']; s=np.array([d[1],-d[0],0]); g=np.array([h[0],h[1],0])+d*CAMF; z=h[2]+CAMZ; f=lambda x,y,q:g+s*x+d*y+np.array([0,0,q]); W=CAMW
    box(-W,W,-.13,.17,z-.085,z+.075,dark,.014,fn=f); rod(f(0,.17,z),f(0,.33,z),.050,trim,40); rod(f(0,.33,z),f(0,.385,z),.063,trim,40); rod(f(0,.3855,z),f(0,.387,z),.052,lens,40); box(-.014,.014,-.07,.13,z+.115,z+.137,trim,.008,fn=f); [box(-.01,.01,y-.012,y+.012,z+.07,z+.12,trim,fn=f) for y in(-.05,.10)]
    box(-.04,.04,-.175,-.13,z+.0,z+.06,trim,.012,fn=f); box(-.045,.045,-.07,.1,z-.15,z-.085,steel,.01,fn=f); rod(f(0,0,z-.35),f(0,0,z-.15),.022,trim)
    if rec: ball(f(.035,.171,z+.05),.006,rec)
    for k in range(3): q=k*2.094+.5; a=(math.sin(q),math.cos(q)); rod(f(.02*a[0],.02*a[1],z-.2),f(.40*a[0],.40*a[1],0),.016,trim)
CAMF,CAMZ,CAMW=.37,-.105,.058
def cameraman(nod=6,d=None):          # both hands on the camera's sides, eyes over its viewfinder
    def e(p):
        p.lean(6); h0=p.at('Head'); p.look(unit(F-UP*nod/57)); h=p.at('Head'); c=h+F*(CAMF+.035)+UP*(CAMZ-.01)
        for side,q in(('R',1),('L',-1)): p.press(side,c+RT*q*(CAMW+.001),F+UP*.28,-RT*q,elbow=-UP+RT*q*.45)
    return e
def inside(w,o):          # how deep, in millimetres, a person goes into a thing: for checking hands
    from mathutils.bvhtree import BVHTree
    bpy.context.view_layer.update(); t=BVHTree.FromObject(o,bpy.context.evaluated_depsgraph_get()); I=o.matrix_world.inverted(); m=0
    for v in w['o'].data.vertices:
        p=I@v.co; q=t.find_nearest(p,.03)
        if q[0] is None: continue
        def odd(d):
            n=0; a=p.copy()
            while n<20:
                h=t.ray_cast(a,d)
                if h[0] is None: break
                n+=1; a=h[0]+d*1e-5
            return n%2
        if all(odd(Vector(d).normalized()) for d in((.3,.5,.81),(-.7,.2,.4),(.1,-.9,-.3))): m=max(m,(p-q[0]).length*1000)
    return round(m,1)
def closeups(out,L,lens=110,far=1.15):          # CROPS=1: every hand with something in it, from the front and from its side, to be looked at before the finals
    c=S.camera; keep=c.matrix_world.copy(); r=S.render; r.resolution_x=r.resolution_y=500; c.data.shift_x=c.data.shift_y=0; c.data.lens=lens; S.cycles.samples=12
    for i,(w,s) in enumerate(L):
        if os.environ['CROPS']!='1' and str(i) not in os.environ['CROPS'].split(','): continue
        h=w['hand'][s+'c']; d=w['d']; q=np.array([d[1],-d[0],0])*(1 if s=='R' else -1)
        for j,o in enumerate((d*far+UP*.12,d*far*.66+q*far*.66+UP*.3)): c.location=h+o; c.rotation_euler=(Vector(h)-c.location).to_track_quat('-Z','Y').to_euler(); render(f'{out}_{i}{j}','A')
def render(out,passes=None,extra=None):
    json.dump(extra or {},open(out+'.json','w'))
    want=passes or 'AW'
    for k in want:
        for s in PM: s.default_value=(*((0. if k=='A' else .8,)*3),1)
        S.render.filepath=f'{out}_{k}.exr'; bpy.ops.render.render(write_still=True); im=bpy.data.images.load(S.render.filepath); w,h=im.size; a=np.empty(w*h*4,np.float32); im.pixels.foreach_get(a); np.save(f'{out}_{k}.npy',a.reshape(h,w,4)[::-1,:,:3]); os.remove(S.render.filepath)
