# tunnel.py l1|l2 samples scale out : AFO's wind tunnel, from the spot the cars' "right" pictures are taken from
import sys; sys.path.insert(0,__import__('os').path.dirname(__file__)); import bpy,math,json,numpy as np
from mathutils import Matrix
bpy.ops.wm.read_factory_settings(use_empty=True)
import people; from cam import cam
L,SPP,SC,OUT=sys.argv[1],int(sys.argv[2]),float(sys.argv[3]),sys.argv[4]; K=cam(L); az,el=35,9
W,H=1760,820; CW=900; CH=CW*760/1600; CX=665; CY=322; MX=CX+CW/2; f=(CH/2)/math.tan(math.radians(9)); fl=K['floor']
S=bpy.context.scene; S.render.engine='CYCLES'; S.cycles.samples=SPP; S.cycles.use_denoising=True; S.cycles.max_bounces=7; S.cycles.sample_clamp_indirect=6; S.cycles.caustics_reflective=False
S.render.resolution_x=int(W*SC); S.render.resolution_y=int(H*SC); S.view_settings.view_transform='Raw'
b3=lambda p:np.array([p[0],-p[2],p[1]-fl]); C=b3(K['cam']); LK=b3(K['look'])
c=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',c); S.collection.objects.link(co); S.camera=co; co.location=C; co.rotation_euler=(math.radians(90-el),0,math.radians(az)); c.sensor_fit='HORIZONTAL'; c.sensor_width=36; c.lens=36*f/W; c.shift_y=((CY+CH/2)-H/2)/W; c.shift_x=(W/2-MX)/W
U=np.array([math.cos(math.radians(az)),math.sin(math.radians(az)),0]); V=np.array([-U[1],U[0],0]); O=np.array([LK[0],LK[1],0])
P=lambda u,v,z=0:O+U*u+V*v+np.array([0,0,z])
R3=np.array(co.rotation_euler.to_matrix())
def px(p):
    q=R3.T@(np.asarray(p)-C); return [float(MX+q[0]/-q[2]*f),float(CY+CH/2-q[1]/-q[2]*f)]
def mat(n,col,r=.5,m=0,e=0,coat=0):
    k=bpy.data.materials.new(n); k.use_nodes=True; b=k.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*(col if isinstance(col,tuple) else (col,)*3),1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=m; b.inputs['Coat Weight'].default_value=coat
    if e: b.inputs['Emission Color'].default_value=(1,1,1,1); b.inputs['Emission Strength'].default_value=e
    return k
PM=[]; paint=mat('paint',.8,.42); PM.append(paint.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
white=mat('white',.42,.6); grey=mat('grey',.2,.5); dark=mat('dark',.04,.42); trim=mat('trim',.03,.4); steel=mat('steel',.55,.28,1); chestm=mat('chest',.07,.3,.3,coat=.6); rub=mat('rub',.012,.7); led=mat('led',1,e=14); scr=mat('scr',.02,.12,e=.0); glow=mat('glow',.3,.3,e=.9); line=mat('line',.7,.4); ceil=mat('ceil',.42,.8); shut=mat('shut',.24,.45,.4); board=mat('board',.8,.25); ink=mat('ink',.06,.5); rim=mat('rim',.05,.3,.9)
def bump(k,scale,w,h):
    nt=k.node_tree; b=nt.nodes['Principled BSDF']; t=nt.nodes.new('ShaderNodeTexBrick'); t.inputs['Scale'].default_value=1; t.inputs['Brick Width'].default_value=w; t.inputs['Row Height'].default_value=h; t.inputs['Mortar Size'].default_value=.006; t.inputs['Color1'].default_value=t.inputs['Color2'].default_value=(1,1,1,1); t.inputs['Mortar'].default_value=(0,0,0,1)
    uv=nt.nodes.new('ShaderNodeUVMap'); nt.links.new(uv.outputs[0],t.inputs['Vector']); bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.5; bp.inputs['Distance'].default_value=.01; nt.links.new(t.outputs['Color'],bp.inputs['Height']); nt.links.new(bp.outputs[0],b.inputs['Normal'])
bump(white,1,.44,.215); bump(paint,1,.44,.215)
quads=[]
floor=mat('floor',.075,.13,coat=.3); nt=floor.node_tree; b=nt.nodes['Principled BSDF']; nz=nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=1.7; nz.inputs['Detail'].default_value=8; rr=nt.nodes.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value=.1; rr.inputs['To Max'].default_value=.3; tc=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'],nz.inputs['Vector']); nt.links.new(nz.outputs['Fac'],rr.inputs['Value']); nt.links.new(rr.outputs['Result'],b.inputs['Roughness'])

Q=lambda x,y,z:np.array([x,y,z])       # x across the tunnel, y down it (the car's nose is at -y), z up
def mesh(v,F,m,smooth=False,uvs=None):
    me=bpy.data.meshes.new('m'); me.from_pydata([tuple(p) for p in v],[],F); me.materials.append(m); o=bpy.data.objects.new('m',me); S.collection.objects.link(o)
    if smooth: me.shade_smooth()
    return o
def box(r0,r1,s0,s1,z0,z1,m,bev=0,fn=None):
    fn=fn or Q; v=[(x,y,z) for x in(r0,r1) for y in(s0,s1) for z in(z0,z1)]; F=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]; me=bpy.data.meshes.new('b'); me.from_pydata([tuple(fn(*p)) for p in v],[],F); me.materials.append(m); o=bpy.data.objects.new('b',me); S.collection.objects.link(o)
    if bev: d=o.modifiers.new('v','BEVEL'); d.width=bev; d.segments=2
    return o
def noisy(k,lo,hi,sc=1.6):
    nt=k.node_tree; b=nt.nodes['Principled BSDF']; nz=nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=sc; nz.inputs['Detail'].default_value=9; rr=nt.nodes.new('ShaderNodeMapRange'); rr.inputs['From Min'].default_value=.3; rr.inputs['From Max'].default_value=.7; rr.inputs['To Min'].default_value=lo; rr.inputs['To Max'].default_value=hi; tc=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'],nz.inputs['Vector']); nt.links.new(nz.outputs['Fac'],rr.inputs['Value']); nt.links.new(rr.outputs['Result'],b.inputs['Roughness'])
conc=mat('conc',.12,.3,coat=.5); noisy(conc,.07,.24); panel=mat('panel',.36,.36,.35); noisy(panel,.24,.46); metal=mat('metal',.1,.34,.75); noisy(metal,.25,.45,2.5); cream=mat('cream',.5,.6); carpet=mat('carpet',.035,.95); wood=mat('wood',(.22,.085,.035),.45); bell=mat('bell',.55,.34,.1); chrome=mat('chrome',.7,.12,1); blade=mat('blade',.05,.35,.5); down=mat('down',1,e=30); led3=mat('led3',1,e=6); leather=mat('leather',.03,.35); green=mat('green',(.02,.5,.1),.5); green.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value=(.02,.6,.12,1); green.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=1.2
glass=bpy.data.materials.new('glass'); glass.use_nodes=True; nt=glass.node_tree; nt.nodes.clear(); o_=nt.nodes.new('ShaderNodeOutputMaterial'); mx=nt.nodes.new('ShaderNodeMixShader'); tr=nt.nodes.new('ShaderNodeBsdfTransparent'); tr.inputs[0].default_value=(.93,.95,.95,1); gl=nt.nodes.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value=.02; lw=nt.nodes.new('ShaderNodeFresnel'); lw.inputs[0].default_value=1.35; nt.links.new(lw.outputs[0],mx.inputs[0]); nt.links.new(tr.outputs[0],mx.inputs[1]); nt.links.new(gl.outputs[0],mx.inputs[2]); nt.links.new(mx.outputs[0],o_.inputs[0])
neon=mat('neon',.8,.4); NE=neon.node_tree.nodes['Principled BSDF']; PM.append(NE.inputs['Base Color']); NE.inputs['Emission Color'].default_value=(1,1,1,1)
core=mat('core',1,e=3.2)
XW,YB,XR=-4.2,6.4,5.2; Y0,Y1=-3.7,3.5; ZT=4.0; XC=-7.3
# the tunnel: floor, walls in panels, a sloped edge into the ceiling
box(XC-.2,XR,-12,YB+4,-.06,0,conc)
box(XW-.12,XW,Y1,YB,0,3.4,panel); box(XW-.12,XW,-9,Y0,0,3.4,metal); box(XW-.12,XW,Y0,Y1,2.62,3.4,metal); box(XR,XR+.1,-12,YB,0,ZT,panel)
mesh([Q(XW,-9,3.4),Q(XW,YB,3.4),Q(XW+.75,YB,ZT),Q(XW+.75,-9,ZT)],[(0,1,2,3)],metal); box(XW+.75,XR,-5.5,YB,ZT,ZT+.1,panel)
for y in np.arange(Y0,YB+.1,1.2): box(XW-.001,XW+.004,y-.006,y+.006,2.62,3.4,trim)
for y in(4.6,5.6): box(XW-.001,XW+.004,y-.006,y+.006,0,3.4,trim)
for z in(1.05,2.1): box(XW-.001,XW+.004,Y1,YB,z-.006,z+.006,trim)
for y in np.arange(-4,YB,1.6): box(XW+.75,XR,y-.006,y+.006,ZT-.004,ZT,trim)
box(XW,XW+.03,-9,YB,2.625,2.685,neon); box(XW+.03,XW+.032,-9,YB-.1,2.648,2.662,core)
# back wall with a round opening, as a ring of panels around the fan
zc,R0,R1=1.86,1.38,1.92; NS=96
ring=[]; 
def back(m):
    v=[];F=[]
    for k in range(NS):
        a=2*math.pi*k/NS; c_,s_=math.cos(a),math.sin(a); v.append(Q(R1*.97*c_,YB,zc+R1*.97*s_)); t=min((XR/c_ if c_>1e-6 else XW/c_ if c_<-1e-6 else 9e9),((ZT-zc)/s_ if s_>1e-6 else -zc/s_ if s_<-1e-6 else 9e9)); v.append(Q(t*c_,YB,zc+t*s_))
    for k in range(NS): j=(k+1)%NS; F.append((2*k,2*k+1,2*j+1,2*j))
    return mesh(v,F,m)
back(panel)
for x in(-3.1,-2.15): box(x-.006,x+.006,YB-.004,YB,0,ZT,trim)
for z in(1.05,2.1,3.15): box(XW,-1.75 if abs(z-zc)<1.2 else XR,YB-.004,YB,z-.006,z+.006,trim)
def spin(prof,m,n=NS,smooth=True):
    v=[Q(r*math.cos(2*math.pi*k/n),y,zc+r*math.sin(2*math.pi*k/n)) for k in range(n) for r,y in prof]; L_=len(prof); F=[(k*L_+i,k*L_+i+1,((k+1)%n)*L_+i+1,((k+1)%n)*L_+i) for k in range(n) for i in range(L_-1)]; return mesh(v,F,m,smooth)
lip=[(R1,YB)]+[(R1-(R1-R0)*(1-math.cos(t)),YB-.62*math.sin(t)) for t in np.linspace(0,math.pi,18)][:0]
arc=[(R0+.27+.27*math.cos(t),YB-.42*math.sin(t)-.12) for t in np.linspace(0,math.pi,22)]
spin([(R1,YB+.02)]+arc,bell); spin([(R0,YB-.12),(R0,YB-.02)],paint); spin([(R0,YB-.02),(R0,YB+.05)],neon); spin([(R0-.004,YB+.006),(R0-.004,YB+.024)],core); spin([(R0,YB+.05),(R0,YB+.14)],trim); spin([(R0,YB+.14),(R0,YB+2.6)],metal); spin([(R0,YB+2.6),(.01,YB+2.6)],mat('back',.5,.6))
for k in range(24):
    a=2*math.pi*k/24; v=[]; 
    for r,y in arc:
        for d in(-.005,.005): v.append(Q((r)*math.cos(a+d/r),y-.003,zc+r*math.sin(a+d/r)))
    mesh(v,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(arc)-1)],grey)
# spinner, blades and a wire guard
spin([(.001,YB-.42)]+[(.34*math.sin(t),YB-.42*math.cos(t)) for t in np.linspace(.12,math.pi/2,16)]+[(.34,YB+.5)],chrome); spin([(.345,YB+.02),(.345,YB+.1)],paint)
for k in range(18):
    a=2*math.pi*k/18+.1; v=[]
    for r in np.linspace(.33,R0-.03,10):
        tw=math.radians(62-36*(r-.33)/(R0-.36)); ch=.17+.05*math.sin(math.pi*(r-.33)/(R0-.36))
        for e_ in(-1,-.33,.33,1): off=e_*ch; t_=off*math.cos(tw); v.append(Q(r*math.cos(a+t_/r),YB+.3+off*math.sin(tw)+.03*e_*e_,zc+r*math.sin(a+t_/r)))
    mesh(v,[(4*i+j,4*i+j+1,4*i+j+5,4*i+j+4) for i in range(9) for j in range(3)],blade,True)
for r in(.62,.95,1.24): bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=.008,major_segments=96,location=Q(0,YB+.02,zc),rotation=(math.pi/2,0,0)); bpy.context.object.data.materials.append(steel); bpy.context.object.data.shade_smooth()
for k in range(8):
    a=2*math.pi*k/8+.2; bpy.ops.mesh.primitive_cylinder_add(radius=.012,depth=R0-.3,location=Q((R0+.3)/2*math.cos(a),YB+.02,zc+(R0+.3)/2*math.sin(a)),rotation=(0,math.pi/2-a,0)); bpy.context.object.data.materials.append(steel)
# a door by the corner and its sign
box(XW-.01,XW+.05,3.95,4.92,0,2.14,bell); box(XW+.05,XW+.06,4.02,4.85,.02,2.07,grey); box(XW+.06,XW+.066,4.66,4.74,1.15,1.75,dark); box(XW+.06,XW+.1,4.1,4.13,.9,1.2,steel); box(XW,XW+.05,4.28,4.6,2.24,2.40,green,.006)
# floor: the turntable the car stands on, belts under the wheels, lines in the team's colour
def disc(r0,r1,z,m,n=128):
    v=[Q(r*math.cos(2*math.pi*k/n),r*math.sin(2*math.pi*k/n),z) for k in range(n) for r in(r0,r1)]; mesh(v,[(2*k,2*k+1,2*((k+1)%n)+1,2*((k+1)%n)) for k in range(n)],m)
tt=mat('tt',.055,.22,.6,coat=.3); noisy(tt,.13,.3,2.2); disc(0.001,3.05,.002,tt); disc(3.05,3.08,.003,trim); disc(2.85,2.89,.004,trim); disc(2.89,2.94,.004,neon); disc(2.909,2.921,.0055,core); disc(2.94,2.98,.004,trim)
for k in range(72):
    a=2*math.pi*k/72; l_=.12 if k%6 else .24; d_=np.array([math.cos(a),math.sin(a)]); n_=np.array([-d_[1],d_[0]])*(.006 if k%6 else .012); r1,r0=2.82,2.82-l_; mesh([Q(*(d_*r1+n_),.004),Q(*(d_*r1-n_),.004),Q(*(d_*r0-n_),.004),Q(*(d_*r0+n_),.004)],[(0,1,2,3)],line)
belt=mat('belt',.012,.55)
for s in(1,-1):
    box(*sorted((s*.52,s*1.02)),-2.35,2.35,.003,.006,belt); [box(*sorted((s*.52,s*1.02)),y,y+.02,.006,.010,dark) for y in np.arange(-2.3,2.3,.11)]
    for e in(.49,1.02): box(*sorted((s*e,s*(e+.03))),-2.38,2.38,.003,.012,steel)
    for y in(-1.0,1.0): pass
    box(*sorted((s*3.3,s*3.42)),-12,YB,0,.003,paint); box(*sorted((s*3.48,s*3.51)),-12,YB,0,.003,line)
# arms that hold the wheels, on the far side
for y in(-1.45,1.35):
    box(-3.0,-.95,y-.035,y+.035,.30,.37,trim,.02); box(-3.25,-2.95,y-.2,y+.2,0,.5,dark,.03); box(-3.23,-2.97,y-.18,y+.18,.5,.52,paint)
# the control room behind the glass
box(XC-.1,XC,Y0-1,Y1,0,2.75,cream); box(XC,XW-.12,Y1-.08,Y1,0,2.75,cream); box(XC,XW-.12,Y0-1,Y0-.9,0,2.75,cream); box(XC,XW-.1,Y0-1,Y1,2.66,2.75,ceil); box(XC,XW-.12,Y0-1,Y1,0,.03,carpet)
for z0,z1,m in((1.02,1.34,paint),(1.40,1.46,ink),(1.52,1.60,paint)): box(XC,XC+.006,Y0-1,Y1-.08,z0,z1,m); box(XC,XW-.13,Y1-.086,Y1-.08,z0,z1,m)
box(XC,XC+.02,Y0-1,Y1-.08,.03,.16,trim)
box(-6.55,-5.65,Y1-.1,Y1-.08,.03,2.1,trim); box(-6.48,-5.72,Y1-.13,Y1-.1,.03,2.04,wood); box(-5.86,-5.8,Y1-.17,Y1-.13,.95,1.0,steel)
for y in(Y0,-1.38,.92,Y1-.06): box(XW-.14,XW+.02,y,y+.09,0,2.62,trim)
box(XW-.14,XW+.03,Y0,Y1,0,.13,trim); box(XW-.14,XW+.03,Y0,Y1,2.5,2.62,trim); mesh([Q(XW-.06,Y0,.13),Q(XW-.06,Y1,.13),Q(XW-.06,Y1,2.5),Q(XW-.06,Y0,2.5)],[(0,1,2,3)],glass)
for y in(-2.6,.1,2.5): box(-6.1,-5.5,y-.35,y+.35,2.645,2.66,led3)
# signs: over the glass, and on the control room wall
box(XW,XW+.02,1.55,3.45,2.80,3.32,trim); box(XW+.02,XW+.026,1.57,3.43,2.82,3.30,paint); box(XC,XC+.03,1.45,2.55,1.02,1.82,trim); box(XC+.03,XC+.036,1.47,2.53,1.04,1.80,paint)
quads.append(dict(k='wall',size=(1.7,.42),q=[px(Q(XW+.03,y,z)) for y,z in((1.65,3.27),(3.35,3.27),(3.35,2.85),(1.65,2.85))]))
quads.append(dict(k='wall',size=(.96,.6),q=[px(Q(XC+.04,y,z)) for y,z in((1.52,1.72),(2.48,1.72),(2.48,1.12),(1.52,1.12))]))
# desks and screens
box(XC+.05,-6.45,-3.1,1.0,.72,.75,dark,.005); [box(a,a+.05,b_,b_+.05,.03,.72,dark) for a in(XC+.1,-6.52) for b_ in(-3.05,-1.1,.92)]
rng=np.random.default_rng(5); tint=[(.25,.6,1),(.3,.9,.6),(1,.75,.3)]
gl_=[]
for t in tint: k=mat('g',tuple(.4*c for c in t),.4); b=k.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value=(*t,1); b.inputs['Emission Strength'].default_value=2.2; gl_.append(k)
for y in(-2.7,-2.05,-1.0,-.35,.3):
    box(-6.98,-6.95,y,y+.58,.92,1.26,dark,.006); box(-6.95,-6.948,y+.015,y+.565,.935,1.245,scr); box(-7.02,-6.96,y+.26,y+.32,.75,.95,dark)
    for k in range(5): z=.96+k*.055; a=y+.04; m=gl_[rng.integers(3)]; [box(-6.948,-6.946,a+j*.05,a+j*.05+.036,z,z+.012+.03*rng.random(),m) for j in range(int(4+7*rng.random()))]
def chair(p):
    x,y=p[0],p[1]; box(x-.26,x+.24,y-.25,y+.25,.43,.50,leather,.03); box(x+.2,x+.28,y-.24,y+.24,.5,1.02,leather,.035); box(x-.02,x+.02,y-.02,y+.02,.08,.43,steel); [box(-.3,.3,-.02,.02,.05,.08,steel,.008,fn=lambda a,b,z,t=t:Q(x+a*math.cos(t)-b*math.sin(t),y+a*math.sin(t)+b*math.cos(t),z)) for t in(0,1.26,2.51)]
    for s in(1,-1): box(x-.18,x+.2,y+s*.27-.02,y+s*.27+.02,.66,.69,leather,.008)
quads_=quads
def who(name,anim,frame,x,y,look,logo=(),**k):
    d=np.array([look[0],look[1],0.]); t=math.degrees(math.atan2(d[0],-d[1])); o,rest,co,hand=people.person(name,anim,frame,(x,y,.03),t,PM,**k)
    for side in logo:
        back_=side=='back'; m=(np.abs(rest[:,0])<.15)&(rest[:,2]>1.1)&(rest[:,2]<1.48)&((rest[:,1]>.02) if back_ else (rest[:,1]<-.04)); X=np.c_[rest[m,0],rest[m,2],np.ones(m.sum())]; M=np.linalg.lstsq(X,co[m],rcond=None)[0]; x0,x1,z0,z1=((.115,-.115,1.41,1.28) if back_ else (-.125,-.03,1.40,1.34)); quads.append(dict(k=side,size=(abs(x1-x0),abs(z1-z0)),q=[px(np.array([a,b,1])@M) for a,b in((x0,z0),(x1,z0),(x1,z1),(x0,z1))]))
    return o,rest,co,hand,d
def tablet(w,side='R'):
    _,_,_,hand,d=w; h=hand[side]; to=hand['head']-h; to/=np.linalg.norm(to); d=d/np.linalg.norm(d); x=np.cross(d,[0,0,1.]); y=np.cross(to,x); y/=np.linalg.norm(y); c=h+d*.05+to*.03; fn=lambda a,b,z:c+x*a+y*b+to*z
    return [box(-.13,.13,-.09,.09,-.006,.006,dark,.004,fn=fn),box(-.12,.12,-.08,.08,.006,.007,glow,fn=fn)]
a=who('Male_Adult_16','m_sit_table_idle_neutral_01',40,-6.05,-2.0,(-1,0)); chair(a[3]['hip'])
a=who('Female_Adult_17','f_sit_table_idle_neutral_01',40,-6.05,.3,(-1,-.1),waist=.93); chair(a[3]['hip'])
who('Male_Adult_11','m_work_table',50,-6.0,-.95,(-1,.35),['back'])
tablet(who('Male_Adult_09','m_cell_phone_textmessage',60,-5.0,2.2,(.35,1)))
who('Female_Adult_01','f_gestic_talk_neutral_01',60,-5.0,2.98,(.6,-1),['front'],waist=.93)
json.dump(dict(W=W,H=H,CW=CW,CX=CX,CY=CY,quads=quads),open(OUT+'.json','w'))
# the car: only its shadow and reflection
Zp=np.load(f'web/{L}/idx.npz'); p=Zp['p'].astype(float); q=np.c_[p[:,0],-p[:,2],p[:,1]-fl]; me=bpy.data.meshes.new('car'); me.from_pydata(q.tolist(),[],Zp['i'].reshape(-1,3).tolist()); car=bpy.data.objects.new('car',me); S.collection.objects.link(car); me.materials.append(mat('car',.05,.35)); car.visible_camera=False
# more on the walls: vents, a duct along the ceiling edge
for x in(-3.6,-2.65):
    box(x-.3,x+.3,YB-.03,YB-.005,.28,.78,trim,.01); [box(x-.27,x+.27,YB-.05,YB-.028,.33+k*.06,.355+k*.06,metal) for k in range(7)]
for x in(-3.13,-2.18): [box(x-.03,x-.018,YB-.012,YB-.004,z,z+.012,steel) for z in(.12,.95,1.15,2.0,2.2,3.05)]
bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=.17,depth=12,location=Q(XW+.98,1,ZT-.26),rotation=(math.pi/2,0,0)); bpy.context.object.data.materials.append(metal); bpy.context.object.data.shade_smooth()
for y in np.arange(-4,6.3,1.5): bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=.185,depth=.05,location=Q(XW+.98,y,ZT-.26),rotation=(math.pi/2,0,0)); bpy.context.object.data.materials.append(trim)
# a trolley with a screen, and an engineer with the readings
box(-3.55,-2.95,5.25,5.75,.12,.86,chestm,.02); box(-3.58,-2.92,5.22,5.78,.86,.90,steel,.006); [box(-3.5,-3.0,5.238,5.25,z,z+.16,dark,.004) for z in(.16,.34,.52,.68)]; box(-3.5,-3.0,5.42,5.46,.98,1.3,dark,.008); box(-3.48,-3.02,5.416,5.42,1.0,1.28,scr); [box(-3.45+k*.05,-3.415+k*.05,5.412,5.416,1.04,1.06+.16*abs(math.sin(k*1.3)),gl_[k%3]) for k in range(8)]
tablet(who('Male_Adult_13','m_cell_phone_textmessage',60,-2.05,4.9,(.35,-1),['front'],sleeve=.72))
json.dump(dict(W=W,H=H,CW=CW,CX=CX,CY=CY,quads=quads),open(OUT+'.json','w'))
# the AFO mark on the floor
def decal(path,x,y,w,ang,k=.55):
    im=img_=bpy.data.images.load(path); h=w*im.size[1]/im.size[0]; m=mat('decal',k,.3); nt=m.node_tree; b=nt.nodes['Principled BSDF']; t=nt.nodes.new('ShaderNodeTexImage'); t.image=im; nt.links.new(t.outputs['Alpha'],b.inputs['Alpha']); a=math.radians(ang); ex=np.array([math.cos(a),math.sin(a)]); ey=np.array([-ex[1],ex[0]]); c_=np.array([x,y]); v=[Q(*(c_+ex*i_*w/2+ey*j_*h/2),.0035) for i_,j_ in((-1,-1),(1,-1),(1,1),(-1,1))]; o=mesh(v,[(0,1,2,3)],m); uv=o.data.uv_layers.new(name='uv')
    for q_,p_ in zip(uv.data,((0,0),(1,0),(1,1),(0,1))): q_.uv=p_
decal('afo.png',-1.2,-3.72,1.35,18)
# lights
for x,y in((-1.6,-.6),(-1.6,3.4),(1.6,-.6),(1.6,3.4),(3.4,3.4)): box(x-.45,x+.45,y-.3,y+.3,ZT-.012,ZT-.002,led)
def area(loc,rot,e,sx,sy,spread=180):
    l=bpy.data.lights.new('f','AREA'); l.energy=e; l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; l.spread=math.radians(spread); o=bpy.data.objects.new('f',l); o.location=loc; o.rotation_euler=rot; S.collection.objects.link(o); o.visible_glossy=False; o.visible_camera=False
def spot(loc,to,e,size=75,soft=.08,blend=.8):
    l=bpy.data.lights.new('s','SPOT'); l.energy=e; l.spot_size=math.radians(size); l.spot_blend=blend; l.shadow_soft_size=soft; o=bpy.data.objects.new('s',l); d=np.array(to)-np.array(loc); o.location=loc; o.rotation_euler=(math.atan2(math.hypot(d[0],d[1]),-d[2]),0,math.atan2(d[0],-d[1])+math.pi if 0 else math.atan2(-d[0],d[1])); S.collection.objects.link(o); o.visible_glossy=False
area(Q(.1,.1,3.9),(0,0,0),190,1.8,4.2,110)                       # the pool of light on the car
area(Q(2.4,-6.5,3.2),(math.radians(62),0,math.radians(18)),45,4,2)
for y in(-2.9,-1.6,-.3,1.9): spot(Q(XC+.75,y,2.6),Q(XC,y,1.4),42,80,.05)   # washes down the control room wall
area(Q(-5.9,-.4,2.6),(0,0,0),26,1.4,6)
area(Q(0,YB+2.4,zc),(math.radians(-90),0,0),260,2.4,2.4)           # behind the blades
for y in(-2.6,-.5,5.05):
    bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=.09,depth=.04,location=Q(XW+.42,y,3.70),rotation=(0,math.radians(141),0)); bpy.context.object.data.materials.append(down); spot(Q(XW+.5,y,3.6),Q(XW,y,2.9),200)
for x in(-2.9,): spot(Q(x,YB-.9,3.85),Q(x,YB,2.0),240,70)
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.012,.012,.015,1)
S.render.image_settings.file_format='OPEN_EXR'; S.render.image_settings.color_depth='32'; S.render.image_settings.color_mode='RGBA'; S.cycles.transparent_max_bounces=12
# G is the light of the team's strips alone, so it can have a colour of its own
passes=(('A',0.,0),('W',.8,7),('G',.8,7)) if len(sys.argv)<6 else [q for q in(('A',0.,0),('W',.8,7),('G',.8,7)) if q[0] in sys.argv[5]]
for k,v,glow_ in passes:
    for s in PM: s.default_value=(v,v,v,1)
    NE.inputs['Emission Strength'].default_value=glow_
    if k=='G':
        for l in bpy.data.lights: l.energy=0
        for m in bpy.data.materials:
            b=m.node_tree and m.node_tree.nodes.get('Principled BSDF')
            if b and m is not neon: b.inputs['Emission Strength'].default_value=0
        w.node_tree.nodes['Background'].inputs[1].default_value=0
    S.render.filepath=f'{OUT}_b{k}.exr'; bpy.ops.render.render(write_still=True); im=bpy.data.images.load(S.render.filepath); w_,h_=im.size; a=np.empty(w_*h_*4,np.float32); im.pixels.foreach_get(a); np.save(f'{OUT}_b{k}.npy',a.reshape(h_,w_,4)[::-1])
