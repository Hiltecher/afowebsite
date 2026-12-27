# outside.py x samples scale out [passes] : the paddock in the evening, between the trucks. The one on the right is the team's.
import sys; from kit import *
SPP,SC,OUT=int(sys.argv[2]),float(sys.argv[3]),sys.argv[4]; PASS=sys.argv[5] if len(sys.argv)>5 else 'AW'
shoot(1600,1000,SC,SPP,30,(-1.4,-5.5,1.62),pan=8,tilt=3.2)
paint=painted('paint',.32,.4); white=mat('white',.62,.32,coat=.4); dark=mat('dark',.022,.4,coat=.3); body=mat('body',.05,.34,coat=.4); trim=mat('trim',.012,.4); steel=mat('steel',.5,.28,1); rub=mat('rub',.014,.75); led=mat('led',1,e=9,ec=(.93,.96,1)); warm=mat('warm',.7,.5,e=1.5,ec=(1,.80,.55)); inside=mat('inside',.45,.55); line=mat('line',.6,.5); conc=noisy(mat('conc',.055,.3),.17,.4,.5); bldg=mat('bldg',.05,.6); win=mat('win',.02,.4,e=.5,ec=(1,.82,.58)); winc=mat('winc',.02,.3,e=.12,ec=(.8,.9,1)); lamp=mat('lamp',1,e=26,ec=(.92,.96,1)); barr=mat('barr',.16,.55); shade=mat('shade',.006,.5)
mesh([V3(x,y,0) for x,y in((-60,-12),(60,-12),(60,70),(-60,70))],[(0,1,2,3)],conc)
def lay(o,deg,flip=1):          # u along a truck's side from its far corner, v into the truck, z up
    a=math.radians(deg); d=np.array([math.sin(a),-math.cos(a),0])*1.; n=np.array([math.cos(a),math.sin(a),0])*flip; o=np.array([*o,0.]); return lambda u,v,z:o+d*u+n*v+np.array([0,0,z])
def flat(fn,P,m,v=-.004): return mesh([fn(u,v,z) for u,z in P],[tuple(range(len(P)))],m)
def truck(fn,L,coat,door=None,wheels=()):
    Z0,Z1=.42,3.95; B=lambda *a,**k:box(*a,fn=fn,**k)
    if door: a,b=door; B(0,a,0,2.5,Z0,Z1,coat); B(b,L,0,2.5,Z0,Z1,coat); B(a,b,0,2.5,2.92,Z1,coat); B(a,b,0,2.5,Z0,.86,dark)
    else: B(0,L,0,2.5,Z0,Z1,coat,.02)
    B(-.02,L,-.03,2.5,Z1,Z1+.07,trim); B(-.02,L,-.05,-.01,Z1-.05,Z1+.0,steel); B(.05,L,-.052,-.02,Z1-.095,Z1-.055,led); B(-.02,L,-.012,.02,Z0-.03,Z0+.08,steel); B(.1,L,.12,2.3,.16,Z0,trim)
    for u in np.arange(1.2,L,1.2):
        if not(door and door[0]-.05<u<door[1]+.05): B(u-.007,u+.007,-.006,.01,Z0+.08,Z1-.1,trim)
    for u in wheels:
        c=fn(u,.28,.5); d=fn(u,-.0,.5)-fn(u,1,.5); rod(c,c+d*.2,.5,rub,48); rod(c+d*.2,c+d*.215,.29,steel,48); rod(c+d*.215,c+d*.24,.1,trim,24)
        B(u-.62,u+.62,.02,.3,.98,1.02,trim)
# ours
T=lay((1.5,8.0),32); truck(T,10,white,(5.3,6.25),(1.25,2.35))
z=lambda k:k
flat(T,[(1.9,.5),(5.3,.5),(5.3,3.84),(.55,3.84)],paint); flat(T,[(5.3,2.92),(6.25,2.92),(6.25,3.84),(5.3,3.84)],paint); flat(T,[(6.25,.5),(10,.5),(10,3.84),(6.25,3.84)],paint); flat(T,[(1.62,.5),(1.78,.5),(.43,3.84),(.27,3.84)],dark)
# its door, open, with steps down
box(5.3,6.25,.9,.95,.86,2.92,inside,fn=T); box(5.3,5.33,0,.95,.86,2.92,inside,fn=T); box(6.22,6.25,0,.95,.86,2.92,inside,fn=T); box(5.3,6.25,0,.95,2.88,2.92,warm,fn=T); box(5.3,6.25,0,.95,.84,.88,dark,fn=T)
for u in(5.27,6.22): box(u,u+.06,-.03,.03,.84,2.95,trim,fn=T)
box(5.27,6.28,-.03,.03,2.90,2.96,trim,fn=T); box(5.55,6.0,.88,.9,1.5,2.4,paint,fn=T)
for k in range(3): z1=.80-k*.26; box(5.3,6.25,-.36-k*.3,-.02-k*.3 if k else 0,z1-.045,z1,steel,fn=T); box(5.3,6.25,-.36-k*.3,-.35-k*.3,z1-.03,z1-.012,led if k==0 else trim,fn=T)
for u in(5.3,6.25): rod(T(u,-.02,1.75),T(u,-1.0,1.05),.018,steel); rod(T(u,-1.0,1.05),T(u,-1.0,0),.018,steel)
# the neighbour, and more beyond
N=lay((-5.0,13),0,-1); truck(N,12,body,None,(1.6,2.8)); im=bpy.data.images.load('afo.png'); h=3.6*im.size[1]/im.size[0]; picture('afo.png',[N(u,-.01,z) for u,z in((8.3,1.45),(4.7,1.45),(4.7,1.45+h),(8.3,1.45+h))],k=.6)
N2=lay((-4.4,22.5),2,-1); truck(N2,8,white); T2=lay((1.2,21.5),14); truck(T2,8.5,body)
# the pit building behind
box(-20,20,30,38,0,7.2,bldg); box(-20.4,20.4,29.2,38,7.2,7.6,trim); box(-20,20,29.95,30,3.3,3.5,led); rng=np.random.default_rng(3)
for k in range(24): x=-19.6+k*1.65; box(x,x+1.4,29.93,30,4.1,6.3,win if rng.random()<.3 else winc if rng.random()<.5 else shade); box(x,x+1.4,29.93,30,.1,2.9,shade if rng.random()<.6 else barr)
# floodlights
for x,y in((-9.5,34),(7.6,27)):
    rod((x,y,0),(x,y,13.2),.13,steel); box(x-1.5,x+1.5,y-.12,y+.12,11.6,14.4,trim)
    for i in range(4):
        for j in range(3): box(x-1.36+i*.7,x-1.36+i*.7+.58,y-.16,y-.12,11.8+j*.88,11.8+j*.88+.7,lamp)
# pennants
def flag(x,y,m,logo=None):
    rod((x,y,0),(x,y,4.4),.025,steel); n=14; v=[]
    for i in range(n+1): t=i/n; w=.09*math.sin(5*t)*t; v+=[V3(x+.04+.78*t,y+w,1.7+.3*t),V3(x+.04+.78*t,y+w,4.3-.35*t*t)]
    mesh(v,[(2*i,2*i+2,2*i+3,2*i+1) for i in range(n)],m,True)
flag(-.35,13.2,paint); flag(-2.5,14.2,white)
# the ground: lines and a barrier
for x in(-3.3,): box(x-.05,x+.05,-12,30,0,.004,line)
for y in(6.2,): box(-3.3,1.6,y-.05,y+.05,0,.004,line)
for k in range(7): box(-3.0+k*.86,-2.2+k*.86,17,17.1,.05,1.05,barr,.02)
# people: the driver and his press officer, a cameraman, someone passing
glow=mat('glow',.3,.3,e=.9); lens=mat('lens',.01,.05,coat=1)
def reads(p):          # a tablet lying on his left hand, thumb over its edge
    p.lean(5); p.reach('L',p.at('Head')+F*.31-UP*.36-RT*.10,RT*.78+F*.45+UP*.12,UP*.80-F*.58,elbow=-UP-RT*.35); p.plate('L'); p.look(unit(F-UP*.55)); p.gaze(unit(F-UP*.9))
a=who('Male_Adult_13','m_idle_neutral_02',20,.28,1.25,(.3,-1),'paint',edit=reads,sleeve=.72); pad(a,'L',.17,.23,.008,trim,glow,None,.010)
b=who('Female_Adult_01','f_gestic_talk_neutral_01',60,1.32,1.75,(-1,-.4),'paint',waist=.93)
c=who('Male_Adult_16','m_idle_neutral_02',20,-1.85,3.3,(.75,-.35),.03,edit=cameraman(7)); camera(c,dark,trim,steel,lens)
who('Male_Adult_14','m_idle_neutral_02',20,-1.35,10.5,(.5,-1)); who('Female_Adult_17','f_gestic_listen_neutral_01',30,-.6,10.2,(-1,-.1),.25,waist=.93)
# light
dusk((.075,.075,.11),(.008,.011,.024)); cool=(.86,.92,1)
area((-9,16,11),(-1,2,0),1500,4,3,cool,120); area((7,-9,8),(1.5,3,1),420,4,3,cool); area((-3.6,-3.5,3.4),(1.2,2.5,1.4),70,2.5,1.5,(1,.95,.88)); area(T(5.77,.4,2.8),T(5.77,-1.5,.2),45,.8,.8,(1,.8,.55)); area((0,24,5),(0,6,1),500,14,2,cool)
W=dict(logo=matrix(T(1.95,-.01,3.25),T(4.75,-.01,3.25),T(1.95,-.01,3.25-2.8*9/16),160,90))
closeups(OUT+'_hand',[(a,'L'),(c,'L'),(c,'R')]) if os.environ.get('CROPS') else render(OUT,PASS,W)
