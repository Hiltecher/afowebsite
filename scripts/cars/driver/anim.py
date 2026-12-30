# The driver moving, as layers per frame (plates.py's scene, posed again for every frame in one go).
#   anim.py render <move> <out folder> <height> <samples>     every frame; carry on where it stopped by running it again
#   anim.py look <move> <out .jpg> <seconds,seconds,...>        a quick grey picture of moments, to get a movement right
import sys, os, time, moves, scene
src=open('plates.py').read()
def shoot(p,out,args,quick=False):
    s=src.replace('lid.visible_camera=False','lid.visible_camera=True') if quick else src; scene.POSES['now']=p; scene.HEADS['now']=('front',0); os.environ.update(POSE='now',OUT=out); sys.argv=['plates.py',*map(str,args)]; exec(compile(s,'plates.py','exec'),{'__name__':'x'})
if __name__=='__main__':
    what,name,out=sys.argv[1:4]
    if what=='render':
        H,SPP=sys.argv[4:6]; left=float(os.environ.get('LIMIT',1e9)); t0=time.time(); n=moves.frames(name)
        for i in range(n):
            o=f'{out}/{i:02d}'
            if os.path.exists(o+'/helmet.json') or time.time()-t0>left: continue
            shoot(moves.pose(moves.at(name,i)),o,(H,SPP))
        print('done',name,sum(os.path.exists(f'{out}/{i:02d}/helmet.json') for i in range(n)),'of',n)
    else:
        import numpy as np; from PIL import Image,ImageDraw; from dress import exr; T=[float(x) for x in sys.argv[4].split(',')]; ims=[]
        for t in T:
            o=moves.at(name,round(t*moves.FPS)); shoot(moves.pose(o),'/tmp/look',(300,5,'key'),True); e=exr('/tmp/look/key.exr'); a=np.clip(e[...,:3]*.55,0,1)**(1/2.2)*e[...,3:]+.12*(1-e[...,3:]); im=Image.fromarray((a.clip(0,1)*255).astype('u1')); ImageDraw.Draw(im).text((5,5),f"{t:.2f}s head {o['turn']:.0f}/{o['nod']:.0f}/{o['tilt']:.0f}",fill='yellow'); import math; W0,H0=im.size; cx,cy=W0/2,H0*.265; r=W0*.17; y,n=math.radians(o['turn']),math.radians(o['nod']); d=ImageDraw.Draw(im); q=(cx+r*math.sin(y)*math.cos(n)*1.25,cy+r*math.sin(n)*1.25); d.line((cx,cy,*q),fill='red',width=4); d.ellipse((q[0]-6,q[1]-6,q[0]+6,q[1]+6),fill='red'); ims.append(im)
        w,h=ims[0].size; c=min(5,len(ims)); S=Image.new('RGB',(w*c,h*-(-len(ims)//c))); [S.paste(m,(i%c*w,i//c*h)) for i,m in enumerate(ims)]; S.save(out)
