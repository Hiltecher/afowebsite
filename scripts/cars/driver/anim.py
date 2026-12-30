# The driver moving, as layers per frame: plates.py's scene, posed again for every frame in one go. MOVE=a..d OUT=<folder> anim.py <height> <samples>
import sys, math, os, time
MOVE=os.environ.get('MOVE'); N=22
ease=lambda x:(lambda x:x*x*(3-2*x))(min(1,max(0,x)))
# pose, where the camera ends up round him, where it starts, how far he bends at first; the helmet: turn and nod at the start, turn at the end (radians, as seen from the camera; minus is his face to the left of the picture)
MOVES={
 'a':dict(pose='crossed',end=4,go=58,bend=9,turn=-74,nod=24,to=5),     # left of the screen: looks away to the outside, turns in
 'b':dict(pose='crossed',end=-14,go=-58,bend=9,turn=74,nod=24,to=-5),    # right of the screen: the same the other way
 'c':dict(pose='hips',end=6,go=9,bend=11,turn=-6,nod=34,to=4),           # head down, then up
 'd':dict(pose='gloves',end=-8,go=-6,bend=9,turn=6,nod=36,to=-4),        # looks at his gloves, then up
}
def at(m,i):
    v=MOVES[m]; t=i/(N-1); side=m in'ab'; b=ease((t-.10)/.90); h=ease(t/.72) if side else ease((t-.12)/.75); nod=ease((t-.25)/.75) if side else ease((t-.10)/.72)
    return dict(yaw=v['end']+v['go']*(1-b),lean=v['bend']*(1-ease((t-.05)/.95)),hy=math.radians(v['turn']*(1-h)+v['to']*h),hx=math.radians(v['nod']*(1-nod)+3*nod))
if __name__=='__main__':
    H,SPP=sys.argv[1],sys.argv[2]; OUT0=os.environ['OUT']; src=open('plates_t.py').read(); part=os.environ.get('PART','0/1').split('/'); left=float(os.environ.get('LIMIT',560)); t0=time.time(); import scene
    for i in range(int(part[0]),N,int(part[1])):
        o=f'{OUT0}/{i:02d}'
        if os.path.exists(o+'/helmet.json'): continue
        if time.time()-t0>left: print('stopped at',i); break
        s=at(MOVE,i); v=MOVES[MOVE]; base=scene.POSES[v['pose']]; keep=dict(base); base['yaw']=s['yaw']; base['lean']=keep.get('lean',0)+s['lean']
        os.environ.update(POSE=v['pose'],OUT=o,DY='0',DL='0'); sys.argv=['plates_t.py',H,SPP]; exec(compile(src,'plates_t.py','exec'),{'__name__':'x'}); base.clear(); base.update(keep)
    print('done',MOVE,len([1 for i in range(N) if os.path.exists(f'{OUT0}/{i:02d}/helmet.json')]))
