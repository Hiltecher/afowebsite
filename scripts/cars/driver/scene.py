import numpy as np, bpy, math, sys, os, json; from PIL import Image
from drv import *
Image.MAX_IMAGE_PIXELS=None
CURL=lambda *k:{f:[75,160,195] for f in k}; SOFT=lambda a:{f:[a,a*2.1,a*2.8] for f in('Index','Middle','Ring','Pinkie')}; ALL=('Index','Middle','Ring','Pinkie')
# Where each wrist goes (x to his left, y up, z forward), which way the elbow points, where the hand points and where its back faces.
# yaw: how far round the camera is. twist, lean, side: his chest. clav: shoulders up (+) and forward. head: which helmet picture, and how far it tilts.
POSES={
 'hips':dict(yaw=25,twist=0,wrist={'L':(.225,.735,.10),'R':(-.225,.735,.10)},pole={'L':(1,.0,-.45),'R':(-1,.0,-.45)},hand={'L':(-.70,-.60,.35),'R':(.70,-.60,.35)}),
 'crossed':dict(yaw=-12,twist=0,lean=-3,clav={'L':(3,12),'R':(4,14)},wrist={'L':(-.060,.840,.172),'R':(.062,.872,.226)},pole={'L':(.9,-1,-.15),'R':(-.9,-1,-.15)},hand={'L':(-.86,.16,-.46),'R':(.84,.14,-.50)},back={'L':(-.35,.40,.9),'R':(.45,.45,.8)},fingers={'L':SOFT(14),'R':SOFT(17)}),
 'one':dict(yaw=20,twist=-4,lean=-2,side=2,clav={'L':(0,0),'R':(5,8)},wrist={'L':(.225,.735,.10),'R':(-.285,1.030,.235)},pole={'L':(1,.0,-.45),'R':(-.55,-1,-.1)},hand={'L':(-.70,-.60,.35),'R':(.14,1,.06)},back={'R':(-.55,.05,-.85)},fingers={'R':{'Index':[0,3,5],**CURL('Middle','Ring','Pinkie'),'Thumb':(.75,.45,.45)}}),
 'relaxed':dict(yaw=-27,twist=0,wrist={'L':(.285,.545,.10),'R':(-.300,.55,.07)},pole={'L':(.5,0,-1),'R':(-.5,0,-1)},hand={'L':(-.02,-.97,.22),'R':(.02,-.97,.20)}),
 'thumb':dict(yaw=22,twist=5,clav={'L':(0,0),'R':(2,8)},wrist={'L':(.285,.545,.10),'R':(-.205,.865,.315)},pole={'L':(.5,0,-1),'R':(-.7,-1,-.2)},hand={'L':(-.02,-.97,.22),'R':(.55,.22,.80)},back={'R':(-.80,.12,.58)},fingers={'R':{**CURL(*ALL),'Thumb':(-.05,1,.05)}}),
 'fist':dict(yaw=-20,twist=-6,lean=-3,side=-3,clav={'L':(9,6),'R':(-2,0)},wrist={'L':(.330,1.085,.215),'R':(-.225,.735,.10)},pole={'L':(.8,-1,-.15),'R':(-1,.0,-.45)},hand={'L':(-.22,.97,.05),'R':(.70,-.60,.35)},back={'L':(-.12,.05,1)},fingers={'L':{**{f:[78,166,205] for f in ALL},'Thumb':[(-.034,.782,-.623),(-.573,.706,-.417),(-.784,.554,.279)]}}),
 'lead':dict(yaw=17,twist=0,lean=-2,wrist={'L':(.235,.690,.115),'R':(-.300,.545,.06)},pole={'L':(.9,.0,-.75),'R':(-.6,0,-1)},hand={'L':(-.55,-.80,.30),'R':(.04,-.97,.20)},fingers={'R':SOFT(16),'L':SOFT(12)}),
 'shadow':dict(yaw=-134,twist=float(os.environ.get('TW',12)),lean=float(os.environ.get('LN',-1)),wrist={'L':(.300,.560,.03),'R':(-.315,.565,.05)},pole={'L':(.6,0,-1),'R':(-.8,0,-1)},hand={'L':(-.02,-.97,.22),'R':(.02,-.96,.26)},fingers={'R':SOFT(18),'L':SOFT(18)}),
 'aside':dict(yaw=-79,twist=6,lean=-1,wrist={'L':(.300,.560,.05),'R':(-.305,.565,.08)},pole={'L':(.6,0,-1),'R':(-.7,0,-1)},hand={'L':(-.02,-.97,.22),'R':(.02,-.96,.26)},fingers={'R':SOFT(18),'L':SOFT(18)}),
 'gloves':dict(yaw=12,twist=3,lean=2,clav={'L':(1,9),'R':(1,9)},wrist={'L':(.055,.835,.300),'R':(-.085,.800,.275)},pole={'L':(1,-.7,-.2),'R':(-1,-.7,-.2)},hand={'L':(-.70,.42,.45),'R':(.88,.20,.30)},back={'L':(.35,.75,.45),'R':(-.35,.45,.85)},fingers={'L':SOFT(10),'R':SOFT(26)}),
}
KID={'L':{'Thumb':['HAND_L_Thumb1','HAND_L_Thumb2','HAND_L_Thumb3'],**{f:[f'HAND_{f}{i}' for i in(1,2,3)] for f in('Index','Middle','Ring','Pinkie')}},'R':{'Thumb':['HAND_R_Thumb1','HAND_R_Thumb2','HAND_R_Thumb3'],**{f:[f'HAND_{f}{i}' for i in(4,5,6)] for f in('Index','Middle','Ring','Pinkie')}}}
def frame(f,u): # an orthonormal frame from a direction and roughly what is up from it
    f=np.array(f,float); f/=np.linalg.norm(f); u=np.array(u,float); u=u-f*(u@f); u/=np.linalg.norm(u); return np.stack([f,u,np.cross(f,u)],1)
def pose(name):
    d=Driver(); W0,_=d.world(); h={k:W0[k][:3,3].copy() for k in d.order}; p=POSES[name]; t={}
    now=lambda:d.world(t)
    rot=lambda T,k:T[k][:3,:3] if k else np.eye(3)
    def settle(b,C): _,T=now(); t[b]=rot(T,d.par[b]).T@C                       # give a bone this turn, counted from how the model was made
    def aim(b,ch,to,extra=None): W,T=now(); settle(b,turn(W[ch][:3,3]-W[b][:3,3],to)@rot(T,b))
    t['RIG_Cest']=R((0,1,0),p.get('twist',0)+1e-6)@R((1,0,0),p.get('lean',0)+1e-6)@R((0,0,1),p.get('side',0)+1e-6)
    for k,s_ in(('L',1),('R',-1)):
        up_,fw=p.get('clav',{}).get(k,(0,0)); t['RIG_Clave_'+k]=R((0,0,1),s_*up_+1e-6)@R((0,1,0),-s_*fw+1e-6)
        arm,fore,end,hand=('RIG_Arm_'+k,'RIG_ForeArm_'+k,'RIG_ForeArm_END_'+k,'RIG_HAND_'+k); W,T=now(); C=rot(T,'RIG_Cest'); piv=W['RIG_Cest'][:3,3]
        S=W[arm][:3,3]; a=np.linalg.norm(h[fore]-h[arm]); b=np.linalg.norm(h[hand]-h[fore]); tg=np.array(p['wrist'][k],float); v=tg-S; D=min(np.linalg.norm(v),(a+b)*.998); v/=np.linalg.norm(v)
        x=(a*a-b*b+D*D)/(2*D); y=math.sqrt(max(a*a-x*x,0)); pl=np.array(p['pole'][k],float); pl=pl-v*(pl@v); pl/=np.linalg.norm(pl); E=S+v*x+pl*y; aim(arm,fore,E-S); aim(fore,hand,S+v*D-E)
        mid,idx,pk=(h[KID[k][f][0]] for f in('Middle','Index','Pinkie')); f0=mid-h[hand]; bk=np.cross(f0,idx-pk)*(1 if k=='L' else -1); bk=bk if bk[1]>0 else -bk; F0=frame(f0,bk); W,T=now()
        if k in p.get('back',{}): G=frame(p['hand'][k],p['back'][k])@F0.T
        else: G=turn(rot(T,hand)@f0,p['hand'][k])@rot(T,hand)
        # the wrist's roll is shared out along the forearm, so the sleeve doesn't wring
        ax=W[hand][:3,3]-W[fore][:3,3]; ax/=np.linalg.norm(ax); Q=G@rot(T,hand).T; w=(Q[2,1]-Q[1,2],Q[0,2]-Q[2,0],Q[1,0]-Q[0,1]); tr=np.clip((np.trace(Q)-1)/2,-1,1); an=math.acos(tr); n=np.array(w)/(2*math.sin(an)+1e-9); tw=math.degrees(2*math.atan2(math.sin(an/2)*(n@ax),math.cos(an/2)))
        settle(fore,R(ax,tw*.35)@rot(T,fore)); _,T=now(); settle(end,R(ax,tw*.40)@rot(T,end)); settle(hand,G)
        for fn,want in p.get('fingers',{}).get(k,{}).items():
            for i,b_ in enumerate(KID[k][fn]):
                ch=KID[k][fn]; f=G@F0[:,0]; u=G@F0[:,1]
                if fn=='Thumb': tgt=np.array(want[i] if np.ndim(want)==2 else want,float)   # one way for the whole thumb, or one for each joint
                else: an=math.radians(want[i]); tgt=f*math.cos(an)-u*math.sin(an)
                W,T=now(); cur=W[ch[i+1]][:3,3]-W[b_][:3,3] if i<2 else rot(T,b_)@(h[b_]-h[ch[i-1]]); settle(b_,turn(cur,tgt)@rot(T,b_))
        leg=turn(h['RIG_Shin_'+k]-h['RIG_Leg_'+k],(.10*s_,-1,.03)); t['RIG_Leg_'+k]=leg; t['RIG_Shin_'+k]=turn(h['RIG_Hill_'+k]-h['RIG_Shin_'+k],leg.T@np.array((.05*s_,-1,-.03)))
    W,T=now(); return d,W,T
zup=lambda v:np.stack([v[:,0],-v[:,2],v[:,1]],1)
def mesh(name,co,i,uv,sub,mat):
    me=bpy.data.meshes.new(name); me.from_pydata(co.tolist(),[],i.tolist()); u=me.uv_layers.new(name='uv'); vi=np.empty(len(me.loops),int); me.loops.foreach_get('vertex_index',vi); u.data.foreach_set('uv',np.c_[uv[vi,0],1-uv[vi,1]].ravel()); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    import bmesh; bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-4); bmesh.ops.join_triangles(bm,faces=bm.faces,angle_face_threshold=math.radians(40),angle_shape_threshold=math.radians(40),cmp_uvs=True); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free(); me.shade_smooth()
    if sub: s=o.modifiers.new('s','SUBSURF'); s.levels=s.render_levels=sub; s.uv_smooth='PRESERVE_BOUNDARIES'
    me.materials.append(mat); return o
def png(f,out,nm=False,size=None):
    if os.path.exists(out): return out
    a=Image.open(f).convert('RGB')
    if nm: r,g,b=a.split(); a=Image.merge('RGB',(r,g.point(lambda v:255-v),b))
    a.save(out,compress_level=1); return out
def cloth(name,diff,nm,rough=.8,nstr=1.0,detail=None):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; N=nt.nodes.new; L=nt.links.new
    t=N('ShaderNodeTexImage'); t.image=bpy.data.images.load(os.path.abspath(diff)); L(t.outputs[0],b.inputs['Base Color'])
    n=N('ShaderNodeTexImage'); n.image=bpy.data.images.load(os.path.abspath(nm)); n.image.colorspace_settings.name='Non-Color'; q=N('ShaderNodeNormalMap'); q.inputs['Strength'].default_value=nstr; L(n.outputs[0],q.inputs['Color']); L(q.outputs[0],b.inputs['Normal'])
    b.inputs['Roughness'].default_value=rough; b.inputs['Specular IOR Level'].default_value=.22; b.inputs['Sheen Weight'].default_value=.05
    return m
# Which way the head faces in the picture, and how far it tilts, in degrees clockwise.
HEADS={'lead':('front',2),'shadow':('back',0),'aside':('right',-2),'hips':('left',-3),'crossed':('front',4),'one':('front',-7),'relaxed':('right',2),'thumb':('left',5),'fist':('front',6),'gloves':('left',4)}
