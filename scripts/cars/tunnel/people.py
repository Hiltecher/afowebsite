import bpy,glob,numpy as np,math,os
from mathutils import Matrix
from PIL import Image
R='Microsoft-Rocketbox/Assets/'; TMP='ppltex'; os.makedirs(TMP,exist_ok=True)
A=lambda m:np.array(m)
def load(p):
    old=set(bpy.data.objects); bpy.ops.wm.fbx_import(filepath=p); return [o for o in bpy.data.objects if o not in old]
_av={}
def avatar(name):
    p=glob.glob(R+f'Avatars/Adults/{name}/Export/{name}.fbx')[0]; new=load(p); arm=next(o for o in new if o.type=='ARMATURE'); me=next(o for o in new if o.type=='MESH'); bpy.context.view_layer.update()
    W=A(arm.matrix_world); rest={b.name:W@A(b.matrix_local) for b in arm.data.bones}; par={b.name:b.parent.name if b.parent else None for b in arm.data.bones}; order=[b.name for b in arm.data.bones]
    m=me.data; n=len(m.vertices); co=np.empty(n*3); m.vertices.foreach_get('co',co); co=(A(me.matrix_world)@np.c_[co.reshape(-1,3),np.ones(n)].T).T[:,:3]
    g=[x.name for x in me.vertex_groups]; w=np.zeros((n,len(g)))
    for v in m.vertices:
        for e in v.groups: w[v.index,e.group]=e.weight
    w/=np.maximum(w.sum(1,keepdims=True),1e-9)
    return dict(rest=rest,par=par,order=order,me=me,co=co,g=g,w=w,new=new)
def norm(m):
    r=m[:3,:3]; return r/np.linalg.norm(r,axis=0)
def pose(av,anim,frame):
    new=load(R+f'Animations/all_animations_max_motextr_static/{anim}.max.fbx'); arm=next(o for o in new if o.type=='ARMATURE'); S=bpy.context.scene; S.frame_set(frame); bpy.context.view_layer.update()
    W=A(arm.matrix_world); P={b.name:W@A(b.matrix) for b in arm.pose.bones}; out={}
    for b in av['order']:
        M=np.eye(4); M[:3,:3]=norm(P[b] if b in P else av['rest'][b]); p=av['par'][b]
        if p is None: M[:3,3]=P[b][:3,3]
        else:
            if b not in P: M=out[p]@np.linalg.inv(np.block([[norm(av['rest'][p]),av['rest'][p][:3,3:4]],[np.zeros((1,3)),np.ones((1,1))]]))@np.block([[norm(av['rest'][b]),av['rest'][b][:3,3:4]],[np.zeros((1,3)),np.ones((1,1))]])
            off=norm(av['rest'][p]).T@(av['rest'][b][:3,3]-av['rest'][p][:3,3]); M[:3,3]=out[p][:3,3]+out[p][:3,:3]@off
        out[b]=M
    for o in new: bpy.data.objects.remove(o)
    rs={b:np.block([[norm(av['rest'][b]),av['rest'][b][:3,3:4]],[np.zeros((1,3)),np.ones((1,1))]]) for b in av['order']}
    v=np.c_[av['co'],np.ones(len(av['co']))]; o=np.zeros_like(v)
    for i,gn in enumerate(av['g']):
        if gn in out: o+=av['w'][:,i:i+1]*(v@(out[gn]@np.linalg.inv(rs[gn])).T)
    global HANDS; HANDS={k:np.mean([out[f'Bip01 {k} Finger{i}'][:3,3] for i in(1,2,3,4)]+[out[f'Bip01 {k} Hand'][:3,3]],0) for k in 'LR'}; HANDS['head']=out['Bip01 Head'][:3,3]; HANDS['hip']=out['Bip01 Pelvis'][:3,3]
    return o[:,:3]
def img(path,cs='sRGB'):
    i=bpy.data.images.load(path,check_existing=True); i.colorspace_settings.name=cs; return i
def person(name,anim,frame,loc,turn,paint_mats,waist=.9,trousers=(.012,.013,.016),sleeve=.42,scale=1):
    av=avatar(name); co=pose(av,anim,frame); me=av['me']; m=me.data.copy(); rz=av['co'][:,2].copy()
    base=np.array([co[:,0].mean(),co[:,1].mean(),np.percentile(co[:,2],.2)]); c,s=math.cos(math.radians(turn)),math.sin(math.radians(turn)); mv=lambda p:(p-base)@np.array([[c,s,0],[-s,c,0],[0,0,1]])+np.array(loc); co=mv(co)
    m.vertices.foreach_set('co',co.ravel()); a=m.attributes.new('rz','FLOAT','POINT'); a.data.foreach_set('value',rz); a=m.attributes.new('ax','FLOAT','POINT'); a.data.foreach_set('value',np.abs(av['co'][:,0])); m.update()
    o=bpy.data.objects.new('p_'+name,m); bpy.context.scene.collection.objects.link(o); m.shade_smooth()
    try: m.normals_split_custom_set([(0,0,0)]*len(m.loops))
    except Exception: pass
    for x in av['new']: bpy.data.objects.remove(x)
    T=R+f'Avatars/Adults/{name}/Textures/'
    for k,old in enumerate(list(m.materials)):
        kind='opacity' if 'opac' in old.name else 'head' if 'head' in old.name else 'body'; col=next(iter(glob.glob(T+f'*{kind}_color.tga')),None)
        mt=bpy.data.materials.new(f'{name}_{kind}'); mt.use_nodes=True; nt=mt.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=.55; b.inputs['Specular IOR Level'].default_value=.35
        t=nt.nodes.new('ShaderNodeTexImage'); t.image=img(col); nt.links.new(t.outputs['Color'],b.inputs['Base Color'])
        nn=glob.glob(T+f'*{kind}_normal.tga')
        if nn:
            q=TMP+'/'+os.path.basename(nn[0])[:-4]+'.png'
            if not os.path.exists(q): r_,g_,b_=Image.open(nn[0]).convert('RGB').split(); Image.merge('RGB',(r_,g_.point(lambda v:255-v),b_)).save(q)
            tn=nt.nodes.new('ShaderNodeTexImage'); tn.image=img(q,'Non-Color'); nm=nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value=1.1; nt.links.new(tn.outputs['Color'],nm.inputs['Color']); nt.links.new(nm.outputs['Normal'],b.inputs['Normal'])
        if kind=='opacity': nt.links.new(t.outputs['Alpha'],b.inputs['Alpha'])
        if kind=='body':
            q=TMP+f'/{name}_skin.png'
            if not os.path.exists(q):
                a_=np.asarray(Image.open(col).convert('RGB').resize((1024,1024))).astype(float)/255; r_,g_,b_=a_[...,0],a_[...,1],a_[...,2]; sk=((r_>.36)&(r_-b_>.085)&(r_>g_*1.04)&(g_>b_*.93)).astype(np.uint8)*255
                from PIL import ImageFilter; Image.fromarray(sk).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.GaussianBlur(1.2)).save(q)
            ts=nt.nodes.new('ShaderNodeTexImage'); ts.image=img(q,'Non-Color'); at=nt.nodes.new('ShaderNodeAttribute'); at.attribute_name='rz'
            def math_(op,x,y):
                n=nt.nodes.new('ShaderNodeMath'); n.operation=op
                for i_,v_ in enumerate((x,y)):
                    if isinstance(v_,(int,float)): n.inputs[i_].default_value=v_
                    else: nt.links.new(v_,n.inputs[i_])
                return n.outputs[0]
            cloth=math_('SUBTRACT',1,ts.outputs['Color']); ax=nt.nodes.new('ShaderNodeAttribute'); ax.attribute_name='ax'; hi=math_('GREATER_THAN',at.outputs['Fac'],waist); low=math_('SUBTRACT',1,hi); shoe=1; up=math_('MULTIPLY',hi,math_('LESS_THAN',ax.outputs['Fac'],sleeve))
            pants=nt.nodes.new('ShaderNodeMix'); pants.data_type='RGBA'; pants.inputs[7].default_value=(*trousers,1); nt.links.new(math_('MULTIPLY',low,shoe),pants.inputs[0]); nt.links.new(t.outputs['Color'],pants.inputs[6])
            sh=nt.nodes.new('ShaderNodeMix'); sh.data_type='RGBA'; nt.links.new(math_('MULTIPLY',cloth,up),sh.inputs[0]); nt.links.new(pants.outputs[2],sh.inputs[6]); sh.inputs[7].default_value=(.8,.8,.8,1); nt.links.new(sh.outputs[2],b.inputs['Base Color']); paint_mats.append(sh.inputs[7]); b.inputs['Roughness'].default_value=.75
        m.materials[k]=mt
    return o,av['co'],co,{k:mv(v) for k,v in HANDS.items()}
