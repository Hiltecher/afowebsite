# hands.py : poses people beyond what their animation gives them, and puts things in their hands. Loaded by kit.py.
# Every bone's x runs along it. A hand's y is where its palm faces, and its z runs across the palm: towards the thumb on the right, away from it on the left.
# So bending a finger is turning it about its own z, on either hand. Positions here are the animation's own: he looks along -y, and his right is -x.
import numpy as np,math,bpy,people
F,RT,UP=np.array([0,-1.,0]),np.array([-1.,0,0]),np.array([0,0,1.])
unit=lambda v:np.asarray(v,float)/np.linalg.norm(v)
def about(ax,deg): x,y,z=unit(ax); c,s=math.cos(math.radians(deg)),math.sin(math.radians(deg)); C=1-c; return np.array([[c+x*x*C,x*y*C-z*s,x*z*C+y*s],[y*x*C+z*s,c+y*y*C,y*z*C-x*s],[z*x*C-y*s,z*y*C+x*s,c+z*z*C]])
def onto(a,b):
    a,b=unit(a),unit(b); v=np.cross(a,b); s=np.linalg.norm(v); return np.eye(3) if s<1e-7 else about(v,math.degrees(math.atan2(s,a@b)))
class Pose:
    def __init__(s,av,out):
        s.av,s.m,s.pts=av,out,{}; s.kids={b:[] for b in av['order']}
        for b in av['order']:
            p=av['par'][b]
            while p: s.kids[p].append(b); p=av['par'][p]
        s.kids['Bip01 Neck']=[b for b in s.kids['Bip01 Neck'] if b=='Bip01 Head' or b in s.kids['Bip01 Head']]          # the arms hang from the neck in these skeletons: turning a head leaves them where they are
        s.palm={}
    at=lambda s,b:s.m['Bip01 '+b][:3,3]; ax=lambda s,b,i:s.m['Bip01 '+b][:3,i]
    def turn(s,b,R):          # turn a bone and all it carries about its own joint
        b='Bip01 '+b; o=s.m[b][:3,3].copy()
        for k in[b,*s.kids[b]]: M=s.m[k].copy(); M[:3,:3]=R@M[:3,:3]; M[:3,3]=o+R@(M[:3,3]-o); s.m[k]=M
    def lean(s,fwd=0,side=0,twist=0):          # the back, shared between its bones
        for b in('Spine','Spine1','Spine2'): s.turn(b,about(RT,-fwd/3)@about(F,side/3)@about(UP,twist/3))
    def face(s,yaw=0,nod=0,tilt=0):          # the head: yaw to his left, nod down, tilt to a shoulder
        for b in('Neck','Head'): s.turn(b,about(UP,yaw/2)@about(RT,-nod/2)@about(F,tilt/2))
    sees=lambda s,b:s.m['Bip01 '+b][:3,:3]@s.av['rs']['Bip01 '+b][:3,:3].T@F          # where a bone of the face points
    def gaze(s,d=F,most=22):          # the eyes, as far as eyes go
        for b in('REye','LEye'):
            if 'Bip01 '+b in s.m: R=onto(s.sees(b),d); a=math.degrees(math.acos(np.clip((np.trace(R)-1)/2,-1,1))); x=np.array([R[2,1]-R[1,2],R[0,2]-R[2,0],R[1,0]-R[0,1]]); a>.5 and s.turn(b,about(x,min(a,most)))
    def look(s,d=F,k=1.,level=.8):          # the head turned to look along d
        c=s.sees('Head'); g=unit(c*(1-k)+unit(d)*k); R=onto(c,g); a=math.degrees(math.acos(np.clip((np.trace(R)-1)/2,-1,1)))
        if a>.1: x=unit([R[2,1]-R[1,2],R[0,2]-R[2,0],R[1,0]-R[0,1]]); s.turn('Neck',about(x,a/2)); s.turn('Head',about(x,a/2))
        up=s.ax('Head',0); f=s.sees('Head'); w=unit(UP-f*(UP@f)); s.turn('Head',about(f,math.degrees(math.atan2(np.cross(up,w)@f,up@w))*level))
    def reach(s,side,wrist,x,palm,elbow=None):          # the arm: its wrist to a point, the hand along x with its palm facing palm, the elbow towards elbow
        U,A,H=(f'{side} {b}' for b in('UpperArm','Forearm','Hand')); S=s.at(U); l1=np.linalg.norm(s.at(A)-S); l2=np.linalg.norm(s.at(H)-s.at(A)); v=np.asarray(wrist)-S; d=np.linalg.norm(v)
        if d>l1+l2-.004: print('too far',side,round(d-l1-l2,3)); d=l1+l2-.004
        v=unit(v); e=np.asarray(elbow if elbow is not None else -UP+(RT if side=='R' else -RT)*.35-F*.25,float); e=unit(e-v*(e@v)); c=(l1*l1+d*d-l2*l2)/(2*l1*d); E=S+v*l1*c+e*l1*math.sqrt(max(0,1-c*c)); s.turn(U,onto(s.ax(U,0),E-S)); s.turn(A,onto(s.ax(A,0),S+v*d-s.at(A)))
        x=unit(x); y=np.asarray(palm,float); y=unit(y-x*(y@x)); G=np.stack([x,y,np.cross(x,y)],1); f=s.ax(A,0); a,b=s.ax(A,1),G[:,1]; a=a-f*(a@f); b=b-f*(b@f); t=math.degrees(math.atan2(np.cross(unit(a),unit(b))@f,unit(a)@unit(b)))          # half the wrist's roll goes to the forearm, or the sleeve would wring
        s.turn(A,about(f,t*.55)); s.turn(H,G@np.linalg.inv(people.norm(s.m['Bip01 '+H])))
    def frame(s,side): M=s.m[f'Bip01 {side} Hand']; q=1 if side=='R' else -1; R=people.norm(M).copy(); R[:,2]*=q; return M[:3,3],R          # x out along the fingers, y out of the palm, z towards the thumb
    def loc(s,side,p): o,R=s.frame(side); return o+R@np.asarray(p,float)
    def bend(s,side,i,*a):
        for j,t in enumerate(a): b=f'{side} Finger{i}'+('' if j==0 else str(j)); s.turn(b,about(s.ax(b,2),t))
    def straight(s,side):          # fingers back in line with the hand first, whatever the animation did
        for i in(1,2,3,4):
            for j in range(3): b=f'{side} Finger{i}'+('' if j==0 else str(j)); o,R=s.frame(side); w=R[:,0]+R[:,2]*(.10,.03,-.04,-.12)[i-1]; s.turn(b,onto(s.ax(b,0),w)); z=s.m[f'Bip01 {side} Hand'][:3,2]; b0=s.ax(b,2); f=s.ax(b,0); a=b0-f*(b0@f); c=z-f*(z@f); s.turn(b,about(f,math.degrees(math.atan2(np.cross(unit(a),unit(c))@f,unit(a)@unit(c)))))
    def thumb(s,side,*P):          # the thumb's joints and tip towards points in the hand's own frame
        for b,p in zip(('0','01','02'),P): b=f'{side} Finger{b}'; s.turn(b,onto(s.ax(b,0),s.loc(side,p)-s.at(b)))
    def hold(s,side,r=.0115,off=.0145,thick=.0105):          # a fist round a handle of radius r. Each joint bends until its part of the finger touches it
        s.straight(side); o,R=s.frame(side); K=np.mean([R.T@(s.at(f'{side} Finger{i}')-o) for i in(1,2,3,4)],0); c=np.array([K[0]-.002,off+r]); d=r+thick
        for i in(1,2,3,4):
            for j in range(3):
                b=f'{side} Finger{i}'+('' if j==0 else str(j)); ln=.021 if j==2 else np.linalg.norm(s.at(f'{side} Finger{i}{j+1}')-s.at(b)); z=s.ax(b,2).copy()
                p=(R.T@(s.at(b)-o))[:2]; v=R.T@s.ax(b,0); v=unit(v[:2]); best=0
                for a in range(0,100 if j else 88):
                    q=math.radians(a); w=np.array([v[0]*math.cos(q)-v[1]*math.sin(q),v[0]*math.sin(q)+v[1]*math.cos(q)]); e=[np.linalg.norm(p+w*ln*t-c) for t in(.35,.6,.85,1.)]
                    if min(e)<d: break
                    best=a
                s.turn(b,about(z,best))
        zt=K[2]+.031; s.thumb(side,(.052,.022,zt+.004),(c[0]-.012,c[1]+d*.86,zt),(c[0]+.022,c[1]+d*.95,zt-.006)); s.palm[side]=(c[0],c[1],K[2])
        s.pts[side+'c']=s.loc(side,(c[0],c[1],K[2])); s.axes(side)
    def axes(s,side):
        o,R=s.frame(side)
        for n,i in(('x',0),('y',1),('z',2)): s.pts[side+n]=s.pts[side+'c']+R[:,i]
    def plate(s,side,t=.008,edge=.052,curl=(6,10,8)):          # something flat on the fingers with the thumb over its edge
        s.straight(side); [s.bend(side,i,*curl) for i in(1,2,3,4)]; y=.0125; o,R=s.frame(side); s.thumb(side,(edge-.008,y+t+.012,.040),(edge+.020,y+t+.0115,.034),(edge+.050,y+t+.009,.028)); s.pts[side+'c']=s.loc(side,(edge,y+t/2,0)); s.axes(side)
    def handle(s,side,c,u,x,r=.0115,**k):          # take hold of a handle at c that runs along u, thumb end first. x: roughly where the hand comes from
        u=unit(u); x=np.asarray(x,float); x=unit(x-u*(x@u)); y=np.cross(u,x)*(1 if side=='R' else -1); w=np.asarray(c)-x*.09-y*.026
        for n in range(5):
            s.reach(side,w,x,y,**k)
            if n<3: f=s.ax(side+' Forearm',0); f=f-u*(f@u); x=unit(x+f*1.5); y=np.cross(u,x)*(1 if side=='R' else -1)          # the wrist as straight as the handle lets it be
            s.hold(side,r); w=w+(np.asarray(c)-s.pts[side+'c'])
    def press(s,side,c,x,palm,**k):          # a flat hand against something: c is where the palm's middle touches it
        x,palm=unit(x),unit(palm); s.reach(side,np.asarray(c)-x*.085-palm*.0175,x,palm,**k); s.straight(side); [s.bend(side,i,2,5,4) for i in(1,2,3,4)]; s.thumb(side,(.048,.007,.050),(.075,.010,.060),(.100,.011,.062)); s.pts[side+'c']=np.asarray(c); s.axes(side)
    def far(s,side,w): S=s.at(side+' UpperArm'); return np.linalg.norm(np.asarray(w)-S)-np.linalg.norm(s.at(side+' Forearm')-S)-np.linalg.norm(s.at(side+' Hand')-s.at(side+' Forearm'))
    def rest(s,side,t=.72,inward=12):          # a hand lying on the thigh of the same side
        a,b=s.at(f'{side} Thigh'),s.at(f'{side} Calf'); v=unit(b-a); p=a+(b-a)*t; q=s.skin(); n=[i for i,g in enumerate(s.av['g']) if g in(f'Bip01 {side} Thigh','Bip01 Spine','Bip01 Pelvis')]; m=(s.av['w'][:,n].sum(1)>.5)&(np.linalg.norm(q[:,:2]-p[:2],axis=1)<.05); top=q[m,2].max() if m.any() else p[2]+.08
        flat=unit([v[0],v[1],0]); x=about(UP,inward*(-1 if side=='R' else 1))@flat; w=np.array([p[0],p[1],top+.034])-x*.085
        if s.far(side,w)>-.012 and t>.3: return s.rest(side,t-.04,inward)
        slope=np.clip(-v[2],-.3,.5); x=unit(x-UP*slope*.6); s.reach(side,w,x,-UP,elbow=-UP*.6+(RT if side=='R' else -RT)*.6-F*.4); s.straight(side); [s.bend(side,i,10+2*i,16,10) for i in(1,2,3,4)]
    def skin(s):
        rs=s.av['rs']; v=np.c_[s.av['co'],np.ones(len(s.av['co']))]; o=np.zeros_like(v)
        for i,gn in enumerate(s.av['g']):
            if gn in s.m: o+=s.av['w'][:,i:i+1]*(v@(s.m[gn]@np.linalg.inv(rs[gn])).T)
        return o[:,:3]
EDIT=[None]
def pose(av,anim,frame):          # as people.pose, with a chance to change the bones before the skin goes on
    A=people.A; norm=people.norm; new=people.load(people.R+f'Animations/all_animations_max_motextr_static/{anim}.max.fbx'); arm=next(o for o in new if o.type=='ARMATURE'); bpy.context.scene.frame_set(frame); bpy.context.view_layer.update(); W=A(arm.matrix_world); P={b.name:W@A(b.matrix) for b in arm.pose.bones}; out={}
    M4=lambda r,p:np.block([[r,np.asarray(p).reshape(3,1)],[np.zeros((1,3)),np.ones((1,1))]]); rs={b:M4(norm(av['rest'][b]),av['rest'][b][:3,3]) for b in av['order']}; av['rs']=rs
    for b in av['order']:
        p=av['par'][b]
        if p is None: M=M4(norm(P[b]),P[b][:3,3])
        else:
            M=M4(norm(P[b]),[0,0,0]) if b in P else out[p]@np.linalg.inv(rs[p])@rs[b]; off=rs[p][:3,:3].T@(rs[b][:3,3]-rs[p][:3,3]); M[:3,3]=out[p][:3,3]+out[p][:3,:3]@off
        out[b]=M
    for o in new: bpy.data.objects.remove(o)
    s=Pose(av,out)
    if EDIT[0]: EDIT[0](s)
    s.pts.update(head=s.at('Head'),hip=s.at('Pelvis'),L=s.at('L Hand'),R=s.at('R Hand')); people.HANDS=dict(s.pts); return s.skin()
people.pose=pose
