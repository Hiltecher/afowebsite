# room.py tall|wide samples scale out [passes] : inside the motorhome, facing the wall with everything on it.
# Needs the finished outside picture's two passes (OUTSIDE, or final/outside) for the view through the door, so the truck out there wears the same paint.
import sys; from kit import *
T=sys.argv[1]=='tall'; SPP,SC,OUT=int(sys.argv[2]),float(sys.argv[3]),sys.argv[4]; PASS=sys.argv[5] if len(sys.argv)>5 else 'AW'; OUTSIDE=os.environ.get('OUTSIDE','final/outside')
CAM=(0,-2.2,1.42)
if T: shoot(1024,1280,SC,SPP,60.5,CAM,shift_y=-.091); N0,N1,C0,C1,D0,D1,K0,K1,LX,MX,PX,E0,E1=-.61,-.21,-.135,.135,.235,.90,-1.2,.175,-.325,-.045,.112,-1.2,1.2
else: shoot(1760,800,SC,SPP,22,CAM,shift_y=-.033); N0,N1,C0,C1,D0,D1,K0,K1,LX,MX,PX,E0,E1=-.86,-.46,-.32,-.04,.62,1.28,-.98,.52,-.55,-.08,.27,-2.2,2.2
paint=painted('paint',.36,.3); wall=noisy(mat('wall',.20,.4),.32,.5,2); white=mat('white',.52,.3,coat=.4); dark=mat('dark',.03,.38,coat=.2); trim=mat('trim',.011,.4); rub=mat('rub',.012,.7); steel=mat('steel',.55,.26,1); led=mat('led',1,e=7); niche=mat('niche',.085,.5); scr=mat('scr',.004,.12); card=mat('card',.62,.55); ink=mat('ink',.30,.6); grid=mat('grid',.52,.6); blind=mat('blind',.02,.45); glow=mat('glow',.7,.4,e=.85); soft=mat('soft',.35,.5,e=.42); foam=mat('foam',.014,.95); wood=mat('wood',(.17,.095,.05),.42); leather=mat('leather',.02,.4)
# the wall, with the niche, the doorway and the window cut out of it
NZ0,NZ1,DZ=1.20,1.64,1.80; nic=rounded(N0,N1,NZ0,NZ1,.035); dor=rounded(D0,D1,.05,DZ,.10); win=rounded(-1.74,-1.02,1.04,1.63,.05); holes=[nic,dor]+([] if T else[win]); Y=0
sheet(holes,[(E0,0),(E1,0),(E1,2.2),(E0,2.2)],0,.09,wall,.002)
# the paint on it: a slanted plane that ends behind the calendar
cut=(-.16,.10) if T else(-.36,-.12); L0=E0 if T else -.95
sheet([nic],[(L0,.3),(cut[0]-.12,.3),(cut[1],1.9),(L0,1.9)],-.003,.002,paint); w=.018
for d in(.03,): sheet([],[(cut[0]-.12+d,.3),(cut[0]-.12+d+w,.3),(cut[1]+d+w,1.9),(cut[1]+d,1.9)],-.003,.002,trim)
for x in np.arange(-1.8,2,.6):
    x=x+(.0 if T else .25)
    if not any(a-.02<x<b+.02 for a,b in((D0,D1),(-1.74,-1.02) if not T else(9,9))) and not N0-.02<x<N1+.02: box(x-.002,x+.002,-.0045,-.001,.3,1.85,trim)
# the niche, lit all round its edge
box(N0-.03,N1+.03,.29,.30,NZ0-.03,NZ1+.03,niche); box(N0-.03,N0-.0,.03,.30,NZ0-.03,NZ1+.03,niche); box(N1,N1+.03,.03,.30,NZ0-.03,NZ1+.03,niche); box(N0-.03,N1+.03,.03,.30,NZ0-.03,NZ0,niche); box(N0-.03,N1+.03,.03,.30,NZ1,NZ1+.03,niche)
def ring(P0,P1,y0,y1,m): n=len(P0); return mesh([(x,y0,z) for x,z in P0]+[(x,y0,z) for x,z in P1]+[(x,y1,z) for x,z in P1]+[(x,y1,z) for x,z in P0],[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+[(n+i,n+(i+1)%n,2*n+(i+1)%n,2*n+i) for i in range(n)]+[(3*n+i,2*n+i,2*n+(i+1)%n,3*n+(i+1)%n) for i in range(n)]+[(3*n+i,3*n+(i+1)%n,(i+1)%n,i) for i in range(n)],m)
g=lambda a:rounded(N0-a,N1+a,NZ0-a,NZ1+a,.035+a); ring(g(.002),g(.012),-.008,.02,led); ring(g(.012),g(.026),-.012,.01,trim)
cx=(N0+N1)/2; area((cx,.12,NZ1-.01),(cx,.16,NZ0),2.4,.34,.12); box(cx-.12,cx+.12,.09,.25,NZ0,NZ0+.012,trim,.004)
# the locker over it all, in the team's paint: its name goes here
box(E0,E1,-.35,0,1.80,2.2,trim); W_=.62; x0=-.31-W_*4
for k in range(9): a=x0+k*W_; box(a+.004,a+W_-.004,-.372,-.35,1.806,2.2,paint,.006); box(a+W_/2-.05,a+W_/2+.05,-.385,-.372,1.822,1.832,steel,.003)
box(E0,E1,-.345,-.325,1.794,1.801,led); box(E0,E1,-.374,-.352,1.797,1.8035,led)
area((0,-.30,1.79),(0,-.16,.8),13 if T else 24,abs(E1-E0)*.8,.06); area((0,-.04,1.79),(0,-.0,.8),3 if T else 6,abs(E1-E0)*.8,.03)
# the calendar: the page writes the next race on it
CZ0,CZ1=1.16,1.62; box(C0,C1,-.014,-.006,CZ0,CZ1,card,.002); box(C0,C1,-.016,-.013,CZ1-.085,CZ1,dark); box(C0+.05,C1-.05,-.024,-.010,CZ1-.012,CZ1+.014,trim,.004);
h=(CZ1-.085-CZ0)
for i in range(1,7): x=C0+.016+(C1-C0-.032)*i/7; box(x-.0006,x+.0006,-.0152,-.0138,CZ0+.016,CZ0+.12,grid)
for j in range(6): z=CZ0+.016+j*.0208; box(C0+.016,C1-.016,-.0152,-.0138,z-.0006,z+.0006,grid)
# the doorway, open on the paddock
g=lambda a:rounded(D0-a,D1+a,.05-a,DZ+a,.10+a); ring(g(-.012),g(.03),-.016,.0,rub); ring(g(.03),g(.036),-.010,.0,steel); ring(g(-.012),g(.03),-.0,.10,rub)
rod((D0+.0,-.075,1.02),(D0+.0,-.075,1.42),.011,steel); [rod((D0,-.075,z),(D0-.0,-.01,z),.008,steel) for z in(1.04,1.40)]
def view():          # the outside picture as a wall of light, seen as if from the camera's own place
    d=2.2+1.3; w=2*d*18/30; h=w/1.6; f=30/36*1600; hy=.5+math.tan(math.radians(3.2))*f/1000; mid=.575 if T else .655; X=(D0+min(D1,.6545 if T else 9))/2*d/2.2; x0=X-w*mid; z1=CAM[2]+h*hy; return x0,x0+w,z1-h,z1,1.3
x0,x1,z0,z1,yb=view(); ims={}
from scipy.ndimage import gaussian_filter
for k in 'AW':
    a=np.load(f'{OUTSIDE}_{k}.npy').astype(np.float32); s=a.shape[1]/1600; a=np.stack([gaussian_filter(a[...,i],2.2*s) for i in range(3)],-1); a=np.minimum(a,6); h_,w_=a.shape[:2]; im=bpy.data.images.new('v'+k,w_,h_,float_buffer=True); im.colorspace_settings.name='Non-Color'; q=np.ones((h_,w_,4),np.float32); q[...,:3]=a[::-1]; im.pixels.foreach_set(q.ravel()); im.update(); ims[k]=im
o=picture('afo.png',[(x0,yb,z0),(x1,yb,z0),(x1,yb,z1),(x0,yb,z1)],alpha=False,e=1.7); vt=next(n for n in o.data.materials[0].node_tree.nodes if n.type=='TEX_IMAGE'); vt.image=ims['A']; o.visible_diffuse=False; bsdf(o.data.materials[0]).inputs['Specular IOR Level'].default_value=0
box(D0-.3,D1+.4,.10,1.05,.0,.55,noisy(mat('step',.06,.4,.6),.3,.5,4)); box(D0-.3,D1+.4,1.03,1.055,.545,.553,mat('led2',1,e=1.6))
area(((D0+D1)/2+.2,1.0,1.7),((D0+D1)/2-.4,-1,.8),16,.9,1.2,(.80,.88,1))
# the desk
DY=-.50; box(K0,K1,DY,-.001,.725,.76,white,.004); box(K0-.002,K1+.004,DY-.012,DY+.004,.695,.762,paint,.003); box(K0,K1-.02,DY+.05,-.001,0,.70,dark); box(K0,K1,DY+.04,DY+.05,.688,.694,led)
# the laptop: its screen stays black, the page puts the car on it
def tip(c,deg): a=math.radians(deg); return lambda x,y,z:V3(c[0]+x,c[1]+y*math.cos(a)+z*math.sin(a),c[2]-y*math.sin(a)+z*math.cos(a))
SW,SH=.36,.2225; by=-.235; box(LX-SW/2,LX+SW/2,by-.235,by,.7605,.774,dark,.004); box(LX-SW/2+.025,LX+SW/2-.025,by-.125,by-.03,.7735,.7748,trim); box(LX-.05,LX+.05,by-.215,by-.14,.7735,.7746,trim,.002)
for r in range(5): [box(LX-SW/2+.03+c*.0231,LX-SW/2+.03+c*.0231+.0195,by-.047-r*.0185,by-.047-r*.0185+.0150,.7748,.7762,dark) for c in range(13)]
f=tip((LX,by,.776),13); box(-SW/2,SW/2,-.004,.004,0,SH,dark,.004,fn=f); sw,sh=.336,.189; box(-sw/2,sw/2,-.0050,-.0042,.018,.018+sh,scr,fn=f); SCR=[f(a,-.0051,b) for a,b in((-sw/2,.018+sh),(sw/2,.018+sh),(-sw/2,.018))]
# the microphone, on a short stand, with our cube on it
my=-.34; k=1.12; M=lambda z:.76+z*k; bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=.044*k,depth=.012,location=(MX,my,.767)); bpy.context.object.data.materials.append(trim); d=bpy.context.object.modifiers.new('b','BEVEL'); d.width=.003; d.segments=2
rod((MX,my,.77),(MX,my,M(.075)),.006,steel); rod((MX,my,M(.07)),(MX,my,M(.185)),.0135*k,trim,32); ball((MX,my,M(.215)),.0265*k,foam,(1,1,1.18)); rod((MX,my,M(.186)),(MX,my,M(.192)),.021*k,steel,32)
c_=.029*k; zc=M(.135); q=math.radians(24); f=lambda x,y,z:V3(MX+x*math.cos(q)-y*math.sin(q),my+x*math.sin(q)+y*math.cos(q),zc+z); box(-c_,c_,-c_,c_,-c_,c_,white,.003,fn=f); im=bpy.data.images.load('afo.png'); r=im.size[1]/im.size[0]*.021*k
for s in(0,1): e=c_+.0004; g_=(lambda a,b:f(a,-e,b)) if s==0 else(lambda a,b:f(-e,-a,b)); picture('afo.png',[g_(a,b) for a,b in((-.021*k,-r),(.021*k,-r),(.021*k,r),(-.021*k,r))],k=.012)
# the phone, on a little stand, with the feed on it
pw,ph,py=.088,.182,-.36; f=tip((PX,py,.785),16); box(PX-.04,PX+.04,py-.035,py+.075,.7605,.770,steel,.004); box(-.03,.03,.006,.012,-.018,.10,steel,.003,fn=f); box(-.04,.04,-.016,.012,-.012,-.004,steel,.003,fn=f); box(-pw/2,pw/2,-.005,.004,0,ph,trim,.007,fn=f); box(-pw/2+.004,pw/2-.004,-.0062,-.0052,.004,ph-.004,mat('ps',.05,.2,e=.10),fn=f)
for z,hh in((.112,.054),(.052,.054),(.012,.034)): box(-pw/2+.010,pw/2-.010,-.0070,-.0062,z,z+hh,soft,fn=f); box(-pw/2+.015,-pw/2+.026,-.0076,-.0070,z+hh-.016,z+hh-.005,paint if z==.112 else glow,fn=f); [box(-pw/2+.030,-pw/2+.030+l,-.0076,-.0070,z+hh-.009-i*.009,z+hh-.0055-i*.009,glow,fn=f) for i,l in enumerate((.034,.022))]
box(-pw/2+.010,pw/2-.010,-.0070,-.0062,ph-.014,ph-.0105,glow,fn=f); PHONE=[f(a,-.006,b) for a in(-pw/2,pw/2) for b in(0,ph)]
if not T:
    # the window with its blinds down, a bench under it, a jacket hook, a mug and a notebook
    g=lambda a:rounded(-1.74-a,-1.02+a,1.04-a,1.63+a,.05+a); ring(g(-.006),g(.024),-.014,.03,rub); box(-1.76,-1.0,.05,.052,1.02,1.65,mat('sky',.02,.6,e=.10,ec=(.55,.65,1)))
    for z in np.arange(1.06,1.63,.03): fb=tip((-1.38,.02,z),-35); box(-.36,.36,-.014,.014,-.0012,.0012,blind,fn=fb)
    box(-2.2,-1.03,-.55,-.0,.0,.40,dark); box(-2.2,-1.035,-.56,-.0,.40,.52,leather,.025); box(-2.2,-1.035,-.13,-.0,.53,.92,leather,.03); box(-2.2,-1.03,-.57,-.55,.36,.375,led)
    rod((1.52,0,1.56),(1.52,-.05,1.56),.01,steel); ball((1.52,-.055,1.56),.016,steel)
    # two passes on the hook, one with the team's ribbon
    for x,l,m,yy in((1.49,.40,paint,-.030),(1.555,.30,dark,-.018)):
        for s_ in(1,-1): mesh([V3(1.52+s_*.004,yy-.02,1.555),V3(1.52+s_*.004+.016*s_,yy-.02,1.56),V3(x+s_*.040+.012*s_,yy,1.555-l*.55),V3(x+s_*.028,yy,1.555-l*.55),V3(x+.006*s_+.010*s_,yy,1.555-l),V3(x+.006*s_-.004*s_,yy,1.555-l)],[(0,1,2,3),(3,2,4,5)],m)
        box(x-.008,x+.008,yy-.003,yy+.003,1.555-l-.022,1.555-l+.004,steel); box(x-.042,x+.042,yy-.003,yy,1.555-l-.145,1.555-l-.02,white,.003); box(x-.042,x+.042,yy-.0036,yy-.003,1.555-l-.052,1.555-l-.02,m); box(x-.030,x+.002,yy-.0036,yy-.003,1.555-l-.10,1.555-l-.062,ink); [box(x-.030,x+w_,yy-.0036,yy-.003,1.555-l-.112-i*.012,1.555-l-.107-i*.012,ink) for i,w_ in enumerate((.026,.010))]
    rod((.40,-.2,.76),(.40,-.2,.85),.040,white,48); rod((.40,-.2,.8505),(.40,-.2,.851),.036,wood,48); bpy.ops.mesh.primitive_torus_add(major_radius=.024,minor_radius=.006,location=(.446,-.2,.805),rotation=(math.pi/2,0,0)); bpy.context.object.data.materials.append(white); bpy.context.object.data.shade_smooth()
    f=lambda x,y,z,q=math.radians(-9):V3(-.27+x*math.cos(q)-y*math.sin(q),-.30+x*math.sin(q)+y*math.cos(q),z); box(-.055,.055,-.08,.08,.7605,.772,trim,.003,fn=f); box(.035,.040,-.08,.08,.7722,.7726,paint,fn=f)
# the light in the room
area((0,-2.6,1.9),(0,0,1.45),16 if T else 34,1.6 if T else 3.6,.8,(1,.97,.93)); area((LX+.1,-.7,1.7),(LX+.12,-.25,.76),3.2,.5,.3,(1,.86,.68),110)
if not T: area((.1,-.7,1.7),(.1,-.25,.76),3,.7,.3,(1,.86,.68),110)
world((.05,.05,.055))
cor=lambda x0,x1,y,z0,z1:[(a,y,b) for a in(x0,x1) for b in(z0,z1)]; ce=(D0+min(D1,.70 if T else 9)); X1=min(D1,.6545) if T else D1
at=dict(plate=boxed(*cor(-.60 if T else -1.45,.60 if T else 1.45,-.372,1.84,2.02)),niche=boxed(*cor(N0,N1,0,NZ0,NZ1)),shelf=boxed(*cor(N0,N1,.16,NZ0,NZ0+.012)),calls=boxed(*cor(C0,C1,-.014,CZ0,CZ1)),door=boxed(*cor(D0,X1,0,.80,DZ)),laptop=boxed(*cor(LX-SW/2,LX+SW/2,by-.235,.77,.774),*cor(LX-SW/2,LX+SW/2,by+.05,.78,.99)),mic=boxed(*cor(MX-.05,MX+.05,my,.76,M(.25))),phone=boxed(*PHONE),
 screen=matrix(*SCR,960,540),calendar=matrix((C0,-.0165,CZ1),(C1,-.0165,CZ1),(C0,-.0165,CZ0),140,238))
for k in PASS: vt.image=ims[k]; render(OUT,k,at)
