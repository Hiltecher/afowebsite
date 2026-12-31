# press.py x samples scale out : what whoever is being asked sees from behind the press pen's table. Nobody's paint here, so one pass.
import sys; from kit import *
SPP,SC,OUT=int(sys.argv[2]),float(sys.argv[3]),sys.argv[4]
shoot(1600,1000,SC,SPP,34,(0,0,1.40),tilt=-3.2)
dark=mat('dark',.022,.5); trim=mat('trim',.011,.4); steel=mat('steel',.45,.3,1); blk=mat('blk',.008,.9); carpet=mat('carpet',.03,.92); wall=noisy(mat('wall',.03,.5),.4,.6,2); red=mat('red',(.42,.012,.018),.45); cloth=mat('cloth',.02,.9); led=mat('led',1,e=9,ec=(.95,.97,1)); chair=mat('chair',.03,.45); foam=mat('foam',.012,.95); white=mat('white',.62,.4); paper=mat('paper',.7,.7); glow=mat('glow',.3,.3,e=.8,ec=(.8,.9,1)); rec=mat('rec',(.8,.01,.01),.4,e=5,ec=(1,.03,.02)); lens=mat('lens',.01,.05,coat=1)
im=bpy.data.images.load('afo.png'); AR=im.size[1]/im.size[0]
YB=6.4
box(-8,8,-2,YB+.1,-.06,0,carpet); box(-8,8,YB,YB+.1,0,4.2,wall); box(-8,8,-2,YB,3.6,3.7,blk)
for s in(-1,1): box(s*4.6-.05,s*4.6+.05,-2,YB,0,4,wall)
# the wall: our mark on slanted panels, a red one among them
sl=.36
for k in range(-5,6):
    x=k*1.02; P=[(x-.49-sl/2,.25),(x+.49-sl/2,.25),(x+.49+sl/2,3.05),(x-.49+sl/2,3.05)]; slab(P,YB-.05,YB-.0,red if k in(-3,2) else mat(f'pan{k}',.05,.42)); 
    for j,z in enumerate((.95,2.35)):
        w=.62; h=w*AR; xx=x+(z-1.65)/2.8*sl; picture('afo.png',[(xx-w/2,YB-.054,z-h/2),(xx+w/2,YB-.054,z-h/2),(xx+w/2,YB-.054,z+h/2),(xx-w/2,YB-.054,z+h/2)],k=.55)
box(-5.4,5.4,YB-.07,YB-.02,3.12,3.16,led)
# lights on stands, square ones, and a bar of them above
def panel(x,y,z,tx,e=14,w=.52):
    d=np.array([-x*.35+tx,-y,-(z-1.2)]); d/=np.linalg.norm(d); s=np.cross([0,0,1.],-d); s/=np.linalg.norm(s); u=np.cross(-d,s); c=np.array([x,y,z]); f=lambda a,b,q:c+s*a+u*b+d*q
    box(-w/2-.03,w/2+.03,-w/2-.03,w/2+.03,-.06,0,trim,.008,fn=f); m=mat('pl',1,e=e,ec=(.95,.97,1)); n=3; q=w/n
    for i in range(n):
        for j in range(n): box(-w/2+i*q+.012,-w/2+(i+1)*q-.012,-w/2+j*q+.012,-w/2+(j+1)*q-.012,0,.004,m,fn=f)
    for s_ in(-1,1): box(s_*(w/2+.03)-.008,s_*(w/2+.03)+.008,-w/2,w/2+.0,.0,.16,trim,fn=f)
    rod((x,y+.05,0.5),(x,y+.05,z-w/2),.016,steel); [rod((x,y+.05,.75),(x+.42*math.cos(a),y+.05+.42*math.sin(a),0),.011,steel) for a in(.5,2.6,4.7)]
    area(c+d*.05,c+d*3,120,w,w,(.95,.97,1))
panel(-1.98,5.0,2.36,.0); panel(2.1,5.2,2.42,0)
# the people. Whoever is being asked is where the camera is.
to=lambda x,y,a=0:(-x+a,-y); SHOW=[]
def seat(w):
    p=w['hand']['hip']; d=-w['d']; s=np.array([-d[1],d[0],0]); f=lambda x,y,z:np.array([p[0],p[1],0])+s*x+d*y+np.array([0,0,z]); h=p[2]-.10; box(-.23,.23,-.32,.16,h-.045,h,chair,.015,fn=f); box(-.22,.22,.19,.22,h+.10,h+.46,chair,.012,fn=f); [rod(f(x,y,-.06),f(x*.9,y*.9,h-.04),.011,steel) for x in(-.2,.2) for y in(-.28,.16)]
def sit(n,x,y,an,fr,edit,floor=0,a=0,shirt=None,**k): w=who(n,an,fr,x,y,to(x,y,a),shirt,seat=.50+floor,edit=edit,**k); seat(w); return w
def eyes(p,x=0,nod=0,tilt=0,k=1.): p.look(F+RT*x-UP*nod,k); p.turn('Head',hands.about(F,tilt)); p.gaze()
def notes(p,side='L',up=.10,t=.60):          # a pad held over the knee
    q=1 if side=='R' else -1; a,b=p.at(side+' Thigh'),p.at(side+' Calf'); c=a+(b-a)*t+UP*up
    while p.far(side,c)>-.02 and t>.2: t-=.03; c=a+(b-a)*t+UP*up
    p.reach(side,c,-RT*q*.72+F*.55+UP*.30,UP*.70-F*.72,elbow=-UP*.5+RT*q*.75-F*.3); p.plate(side)
def recorder(p,side='R',f=.43,z=-.30,x=.12): q=1 if side=='R' else -1; h=p.at('Head'); p.handle(side,h+F*f+UP*z+RT*q*x,unit(F*.52+UP*.86),F*.5+UP*.5-RT*q*.6,elbow=-UP+RT*q*.5)
shell=mat('shell',.30,.3,.6)
def pocket(w,side,m=None): f=held(w,side); q=box(-.0125,.0125,-.0095,.0095,-.045,.105,shell,.004,fn=f); box(-.009,.009,.0095,.0100,.055,.095,glow,fn=f); ball(f(0,.0095,.038),.0028,rec); SHOW.append((w,side)); print('>> in the hand',w['name'],inside(w,q))
def paperpad(w,side='L'): pad(w,side,.145,.21,.007,trim,paper,ink2); SHOW.append((w,side))
ink2=mat('ink2',.12,.6)
def e1(p): p.lean(9,-3); notes(p,up=.23,t=.5); p.rest('R'); eyes(p,.02,.04,-4)
def e2(p): p.lean(4); eyes(p,.0,.02,3,.75)
def e3(p): p.lean(20,2); recorder(p); p.rest('L',.66); eyes(p,0,.02,4)
w=sit('Female_Adult_14',-1.10,2.42,'f_sit_chair_idle_neutral_01',40,e1); paperpad(w)
sit('Male_Adult_12',.20,2.58,'m_sit_chair_gestic_thoughtful',185,e2)
w=sit('Male_Adult_14',1.15,2.5,'m_sit_chair_idle_neutral_01',40,e3); pocket(w,'R')
# the one who is asking: on his feet in the second row, left of the middle
def ask(p): p.lean(3); eyes(p,0,.0,-3); u=unit(F*-.40+UP*.9-RT*.05); m=p.at('Head')+F*.165+UP*.008; p.handle('R',m-u*.145,u,-RT*.6+F*.6+UP*.3,elbow=-UP+RT*.42+F*.30); p.straight('L'); [p.bend('L',i,14+3*i,22,14) for i in(1,2,3,4)]
r=who('Male_Adult_02','m_gestic_talk_neutral_02',100,-.50,3.30,to(-.50,3.30),None,edit=ask)
def e4(p): p.lean(7,3); notes(p,up=.16); p.rest('R',.68); p.look(F*.9+RT*.55-UP*.05); p.gaze(F*.8+RT*.6)          # she has turned to hear the question
def e5(p): p.lean(12,-2); p.rest('L',.7); p.rest('R',.6); eyes(p,.05,.05,-5)
w=sit('Female_Adult_09',.62,3.4,'f_sit_chair_idle_neutral_02',30,e4); paperpad(w)
sit('Business_Male_07',-1.05,3.65,'m_sit_chair_idle_neutral_02',30,e5)
def e6(p): p.lean(5,4); p.rest('L',.7); p.rest('R',.7); eyes(p,-.12,.0,6)
sit('Male_Adult_11',1.10,3.72,'m_sit_chair_idle_neutral_01',90,e6)
for n,x,y,q in(('Male_Adult_07',-1.72,4.75,7),('Male_Adult_20',1.95,4.6,9),('Male_Adult_04',.30,4.9,5)): w=who(n,'m_idle_neutral_02',20,x,y,to(x,y),edit=cameraman(q)); camera(w,dark,trim,steel,lens,rec); SHOW+=[(w,'L'),(w,'R')]
who('Business_Male_04','m_idle_neutral_02',20,-.98,5.0,to(-.98,5.0),edit=lambda p:eyes(p,.1,.02,3)); who('Female_Adult_07','f_gestic_listen_neutral_01',30,1.10,5.05,to(1.10,5.05),edit=lambda p:eyes(p,.3,.0,-4))
# the microphone he holds: its axis is his fist's
def cube(c,u,h,ang=0):          # our mark on every side of a block, u is the way the microphone points
    u=np.array(u)/np.linalg.norm(u); s_=np.cross(u,[math.sin(ang),1.,.2]); s_/=np.linalg.norm(s_); t_=np.cross(u,s_)
    if t_[1]>0: s_,t_=-s_,-t_
    f=lambda x,y,z:np.array(c)-s_*x-t_*y+u*z; box(-h,h,-h,h,-h,h,white,.003,fn=f); w=h*.76
    for g in(lambda a,b:f(a,-h-.0005,b),lambda a,b:f(h+.0005,a,b),lambda a,b:f(-h-.0005,-a,b)): picture('afo.png',[g(a,b) for a,b in((-w,-w*AR),(w,-w*AR),(w,w*AR),(-w,w*AR))],k=.012)
f=held(r,'R'); q=rod(f(0,0,-.065),f(0,0,.125),.0115,trim,32); ball(f(0,0,.148),.026,foam); cube(f(0,0,.084),f(0,0,1)-f(0,0,0),.024); SHOW.insert(0,(r,'R')); print('>> in the hand',r['name'],inside(r,q))
# the microphones on the table in front of you
def tablemic(x,y,top,tilt,ang):
    b=V3(x,y,.80); t=V3(x+tilt,y-.05,top); u=(t-b)/np.linalg.norm(t-b); rod(b,t-u*.12,.006,steel); rod(t-u*.13,t-u*.01,.0115,trim,32); ball(t,.022,foam); cube(t-u*.055,u,.021,ang); box(x-.05,x+.05,y-.05,y+.05,.78,.80,trim,.006)
box(-1.4,1.4,.45,1.1,.745,.78,cloth,.006); box(-1.4,1.4,1.06,1.1,0,.75,cloth)
for q in((-.285,.92,1.135,.02,.3),(-.205,.95,1.10,.0,-.2),(.265,.93,1.115,-.02,-.35)): tablemic(*q)
# light: most of it comes from behind, from the panels. In front there is one soft lamp, high on the left, aimed at whoever is asking
area((-2.3,.2,3.0),(-.3,3.2,1.3),40,1.0,1.0,(1,.95,.89)); area((1.9,-.4,2.3),(.6,2.8,1.1),9,1.6,1.0,(.82,.9,1)); spot((-1.3,.7,3.3),(-.50,3.25,1.45),62,20,.12,.9,(1,.95,.90))
for x,y in((-1.9,4.5),(-.6,5.4),(.7,5.4),(2.0,4.6)): spot((x,y,3.45),(x*.42,2.7,1.1),95,58,.12,.9,(.93,.96,1))
for x in(-3,0,3): spot((x,YB-1.0,3.5),(x,YB,1.6),52,80,.1)
world((.012,.013,.016))
closeups(OUT+'_hand',SHOW) if os.environ.get('CROPS') else render(OUT,'A',{})
