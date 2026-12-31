# A HANS device made to sit on this suit: two legs down the chest, a yoke over the shoulders, a raised collar behind the neck, and a tether each side.
import numpy as np, bpy, bmesh, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
def hans(suit,HC,helh,mat_carbon,mat_strap,mat_metal,wide=1.0):
    dg=bpy.context.evaluated_depsgraph_get(); e=suit.evaluated_get(dg); me=e.to_mesh(); T=BVHTree.FromPolygons([v.co.copy() for v in me.vertices],[p.vertices[:] for p in me.polygons]); S=bpy.context.scene
    nx=.0; ny=-.012                                   # the middle of the neck, z up and facing -y here
    def ground(x,y):
        h=T.ray_cast(Vector((x,y,1.6)),Vector((0,0,-1)),1.2)[0]; return h.z if h else 1.0
    # plan of the inner edge: down one leg, round the back of the neck, up the other
    def plan(t,off):                                  # t from -1 (his right leg's tip) to 1 (his left leg's tip); off is how far out from the inner edge
        s=1 if t>=0 else -1; u=abs(t); r=.070+off
        if u<.5: a=u/.5*math.pi/2; return s*r*math.sin(a)*1.0, ny+.030+(.070+off*.9)*math.cos(a)*1.0
        k=(u-.5)/.5; return s*(r+.004*k*0-.010*k), ny+.030-.130*k
    NT,NO=160,10; W=.043; bm=bmesh.new(); g=[]
    for i in range(NT+1):
        t=-1+2*i/NT; u=abs(t); row=[]; tip=max(0,(u-.93)/.07)
        for j in range(NO+1):
            f=j/NO; o=W*f; o=W/2+(o-W/2)*(1-.55*tip**2)          # rounded leg ends
            x,y=plan(t,o); z=ground(x,y); 
            lift=.013+.004*math.sin(f*math.pi)
            back=max(0,1-u/.42); z=z+lift+back**.8*.020
            row.append([x,y,z])
        g.append(row)
    G=np.array(g); G0=G[...,2].copy()
    for _ in range(60): # smooth along the leg so it bridges the folds, and never sinks in
        H=G[...,2].copy(); H[1:-1]=(G[:-2,:,2]+2*G[1:-1,:,2]+G[2:,:,2])/4; H[:,1:-1]=(H[:,:-2]+2*H[:,1:-1]+H[:,2:])/4; G[...,2]=np.maximum(H,G0-.002)
    # the collar: a wall from the inner edge, tallest behind the neck, leaning back
    wall=[]; NW=8
    for i in range(NT+1):
        t=-1+2*i/NT; u=abs(t); h=.098*max(0,1-(u/.60)**2.2); row=[]
        for j in range(1,NW+1):
            f=j/NW; x,y=plan(t,-.004-.002*f+.016*f*f*(1-u)); row.append([x,y,G[i,0,2]+h*f+.0005])
        wall.append(row[::-1])
    A=np.concatenate([np.array(wall),G],1); A[...,0]*=wide; vs=[[bm.verts.new(p) for p in r] for r in A]
    for i in range(NT):
        for j in range(A.shape[1]-1): bm.faces.new([vs[i][j],vs[i+1][j],vs[i+1][j+1],vs[i][j+1]])
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); m=bpy.data.meshes.new('hans'); bm.to_mesh(m); bm.free(); m.shade_smooth(); o=bpy.data.objects.new('hans',m); S.collection.objects.link(o)
    q=o.modifiers.new('t','SOLIDIFY'); q.thickness=.0105; q.offset=0; q=o.modifiers.new('b','BEVEL'); q.width=.0022; q.segments=3; q.limit_method='ANGLE'; q.angle_limit=math.radians(50); q=o.modifiers.new('s','SUBSURF'); q.levels=q.render_levels=1; m.materials.append(mat_carbon); out=[o]
    # tethers: from the collar's sides to the posts on the helmet
    for s in(1,-1):
        i=round((s*.20+1)/2*NT); p=Vector(A[i,1]); k=helh/.262; b=Vector((s*.080*k,HC[1]+.040,HC[2]-.055*k)); d=(b-p).normalized(); sd=d.cross(Vector((s,0,0))).normalized()*.010; nrm=d.cross(sd).normalized()*.0012
        bm=bmesh.new(); v=[bm.verts.new(c+a_*sd+n*nrm) for c in(p,b) for n in(-1,1) for a_ in(-1,1)]
        for f in((0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)): bm.faces.new([v[x] for x in f])
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces); m=bpy.data.meshes.new('strap'); bm.to_mesh(m); bm.free(); o=bpy.data.objects.new('strap',m); S.collection.objects.link(o); m.materials.append(mat_strap); out.append(o)
    e.to_mesh_clear(); return out
