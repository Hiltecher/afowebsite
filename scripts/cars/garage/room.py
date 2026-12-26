# usage: room.py l1|l2 samples scale out ; writes A (paint black) and W (paint white) linear npy
import bpy,sys,json,math,numpy as np
L,SPP,SC,OUT=sys.argv[1],int(sys.argv[2]),float(sys.argv[3]),sys.argv[4]
V={'l1':dict(cam=(0,-6.13557,.880648),far=6.0111,z0=.0074932,up=.065),'l2':dict(cam=(0,-5.19471,.737988),far=5.19683,z0=-.01007587,up=.06)}[L]
W,H=1280,692; CW=820; CH=CW*633/1000; CX=(W-CW)/2; CY=128   # where the car picture sits
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
S.render.engine='CYCLES'; S.cycles.samples=SPP; S.cycles.use_denoising=True; S.cycles.max_bounces=7; S.cycles.sample_clamp_indirect=6; S.cycles.caustics_reflective=False
S.render.resolution_x=int(W*SC); S.render.resolution_y=int(H*SC); S.view_settings.view_transform='Raw'
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); S.collection.objects.link(co); S.camera=co
co.location=(V['cam'][0],V['cam'][1],V['cam'][2]-V['up']); co.rotation_euler=(math.radians(85),0,0)
f=(CH/2)/math.tan(math.radians(9)); cam.sensor_fit='HORIZONTAL'; cam.sensor_width=36; cam.lens=36*f/W
cam.shift_x=0; cam.shift_y=((CY+CH/2)-H/2)/W   # picture centre is CY+CH/2 down the frame
cam.clip_end=200
def mat(n,c,r=.5,m=0,e=0,coat=0):
    k=bpy.data.materials.new(n); k.use_nodes=True; b=k.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*(c if isinstance(c,tuple) else (c,)*3),1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=m; b.inputs['Coat Weight'].default_value=coat
    if e: b.inputs['Emission Color'].default_value=(1,1,1,1); b.inputs['Emission Strength'].default_value=e
    return k
paint=mat('paint',.8,.38); trim=mat('trim',.03,.4); white=mat('white',.6,.5); dark=mat('dark',.045,.42); steel=mat('steel',.55,.28,1); red=mat('chest',.09,.3,.3,coat=.6); rub=mat('rubber',.012,.7); led=mat('led',1,e=16); led2=mat('led2',1,e=6); led3=mat('led3',1,e=10); ceil=mat('ceil',.06,.7); line=mat('line',.7,.4); scr=mat('scr',.06,.12,e=.1); rim=mat('rim',.05,.3,.9)
floor=mat('floor',.085,.16,coat=.2); nt=floor.node_tree; b=nt.nodes['Principled BSDF']
nz=nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=2.2; nz.inputs['Detail'].default_value=8; rr=nt.nodes.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value=.12; rr.inputs['To Max'].default_value=.3; tc=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'],nz.inputs['Vector']); nt.links.new(nz.outputs['Fac'],rr.inputs['Value']); nt.links.new(rr.outputs['Result'],b.inputs['Roughness'])
def box(x0,x1,y0,y1,z0,z1,m,bev=0):
    v=[(x,y,z) for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)]; me=bpy.data.meshes.new('b'); me.from_pydata(v,[],[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]); o=bpy.data.objects.new('b',me); S.collection.objects.link(o); me.materials.append(m)
    if bev: d=o.modifiers.new('v','BEVEL'); d.width=bev; d.segments=2
    return o
B=11.6; X=3.45; Z=2.95; F=-3.2      # back wall, half width, ceiling, door
me=box(-9,9,-14,B,-.05,0,floor)
box(-X,X,B,B+.1,0,Z,trim); [box(s*X,s*(X+.1),F,B,0,Z,trim) for s in(1,-1)]; box(-X,X,F,B,Z,Z+.1,ceil)
# painted panels, a dark gap between each, a dark kick plate and a white rail
n=6; w=2*X/n
for i in range(n): box(-X+i*w+.015,-X+(i+1)*w-.015,B-.04,B,.16,2.62,paint,.008)
m=9; w=(B-F)/m
for s in(1,-1):
    for i in range(m): box(*sorted((s*(X-.04),s*X)),F+i*w+.015,F+(i+1)*w-.015,.16,2.62,paint,.008)
    box(*sorted((s*(X-.055),s*X)),F,B-.05,2.66,2.7,led2)
    box(*sorted((s*(X-.05),s*X)),F,B,2.74,Z,dark)
box(-X,X,B-.055,B,2.66,2.7,led2); box(-X,X,B-.05,B,2.74,Z,dark)
# ceiling: light strips running the length, cross beams
for x in(-2.35,-.8,.8,2.35): box(x-.09,x+.09,F+.4,4.2,Z-.05,Z-.01,led); box(x-.09,x+.09,4.6,B-.7,Z-.05,Z-.01,led3)
for y in np.arange(F+.6,B,1.55): box(-X,X,y-.05,y+.05,Z-.16,Z-.055,trim)
# painted floor: a coloured lane each side with a white edge
for s in(1,-1): box(*sorted((s*1.5,s*1.68)),-14,B-1.4,0,.002,paint); box(*sorted((s*1.71,s*1.74)),-14,B-1.4,0,.002,line)
box(-1.74,1.74,B-1.4,B-1.36,0,.002,line)
def chest(x0,x1,y0,y1,h,face):
    box(x0,x1,y0,y1,.09,h,red,.02); box(x0-.02,x1+.02,y0-.02,y1+.02,h,h+.035,steel,.008); nd=5
    for k in range(nd):
        z=.12+(h-.14)*k/nd; dz=(h-.14)/nd
        if face=='y':
            box(x0+.03,x1-.03,y0-.012,y0,z+.012,z+dz-.012,dark,.004); box(x0+.12,x1-.12,y0-.035,y0-.014,z+dz-.055,z+dz-.035,steel)
        else:
            s=face; xf=x0 if s>0 else x1; a,b_=sorted((xf,xf-s*.012)); box(a,b_,y0+.03,y1-.03,z+.012,z+dz-.012,dark,.004); a,b_=sorted((xf-s*.014,xf-s*.035)); box(a,b_,y0+.12,y1-.12,z+dz-.055,z+dz-.035,steel)
for x in(-3.2,-2.1): chest(x,x+1.02,B-.75,B-.1,.98,'y')
def wheel(x,y,z,r=.335,wd=.32,ax='z'):
    rot=(0,0,0) if ax=='z' else (0,math.pi/2,0)
    for R,h,mm in((r,wd,rub),(r*.66,wd+.012,rim),(r*.2,wd+.03,steel)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=R,depth=h,location=(x,y,z),rotation=rot); o=bpy.context.object; o.data.materials.append(mm); d=o.modifiers.new('v','BEVEL'); d.width=.035 if mm is rub else .006; d.segments=4; d.limit_method='ANGLE'
        for p in o.data.polygons: p.use_smooth=True
    bpy.ops.mesh.primitive_torus_add(major_radius=r*.82,minor_radius=.006,location=(x,y,z+(wd/2 if ax=='z' else 0)),rotation=rot); bpy.context.object.data.materials.append(line)
for x in(2.05,2.82):
    for k in range(4): wheel(x+.02*math.sin(k*3),B-.6,.17+k*.33)
# side benches and wheel racks further forward, screens on arms
for s in(1,-1):
    chest(*sorted((s*(X-.05),s*(X-.62))),7.2,8.9,.95,s)
    chest(*sorted((s*(X-.05),s*(X-.62))),5.2,6.9,.95,s)
    for y in(7.5,8.3): box(*sorted((s*(X-.12),s*(X-.16))),y-.3,y+.3,1.35,1.75,scr,.01)
for k in range(3): wheel(-2.6,9.6,.17+k*.33)
wheel(2.75,9.7,.17); wheel(2.75,9.7,.5)
# the car: seen only through its shadow and its reflection
P=np.load(f'web/{L}/idx.npz'); p=P['p'].astype(np.float32); ix=P['i']
q=np.c_[p[:,0],-p[:,2],p[:,1]-V['z0']-V['up']]; me=bpy.data.meshes.new('car'); me.from_pydata(q.tolist(),[],ix.reshape(-1,3).tolist()); o=bpy.data.objects.new('car',me); S.collection.objects.link(o); me.materials.append(mat('car',.05,.35)); o.visible_camera=False
# daylight-ish fill from the pit lane, behind the camera
l=bpy.data.lights.new('f','AREA'); l.energy=38; l.size=7; l.size_y=2.5; l.shape='RECTANGLE'; lo=bpy.data.objects.new('f',l); lo.location=(0,-11,3.6); lo.rotation_euler=(math.radians(72),0,0); S.collection.objects.link(lo); lo.visible_glossy=False
wd=bpy.data.worlds.new('w'); S.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(.01,.01,.012,1)
S.render.image_settings.file_format='OPEN_EXR'; S.render.image_settings.color_depth='32'
for k,v in(('A',0.0),('W',.8)):
    paint.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(v,v,v,1); S.render.filepath=f'{OUT}_{k}.exr'; bpy.ops.render.render(write_still=True)
    im=bpy.data.images.load(f'{OUT}_{k}.exr'); w_,h_=im.size; a=np.empty(w_*h_*im.channels,np.float32); im.pixels.foreach_get(a); np.save(f'{OUT}_{k}.npy',a.reshape(h_,w_,im.channels)[::-1,:,:3])
