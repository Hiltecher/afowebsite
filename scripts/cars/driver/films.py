# The short films of the drivers looking up at the camera, for the stream's starting grid (public/overlay/move): bodies per team, helmets per driver.
#   films.py bodies [team-<slug>...]    after anim.py has rendered the four movements into <A>/m_a ... m_d
#   films.py lids                       helmets, on the shapes the game uses (jobs from lids())
import sys,os,json,subprocess; A=os.environ.get('ANIM','/home/claude/anim'); R=os.environ.get('SITE','/home/claude/wt-hub')+'/'; O=R+'public/overlay/move/'; FPS=22; N=22; W,H=1200,1000; LID=(540,520) # as drawn on the page
from PIL import Image; import numpy as np
def film(frames,out,q):
    w,h=frames[0].size; p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgba','-s',f'{w}x{h}','-r',str(FPS),'-i','-','-c:v','libvpx-vp9','-pix_fmt','yuva420p','-crf',str(q),'-b:v','0','-auto-alt-ref','0','-g','30','-row-mt','1','-cpu-used','2','-deadline','good',out],stdin=subprocess.PIPE)
    for f in frames: p.stdin.write(full(f).tobytes())
    p.stdin.close(); assert p.wait()==0,out
def full(f): # the film loses its see-through edges to black unless the colour runs on underneath
    a=np.asarray(f).copy(); al=a[...,3]; small=f.resize((f.width//8,f.height//8),Image.BOX); s=np.asarray(small).astype(float); c=s[...,:3]; w=s[...,3:]/255
    for _ in range(6):
        k=w.copy(); cc=c*w
        for d,x in((1,0),(-1,0),(1,1),(-1,1)): k=k+np.roll(w,d,x)*.5; cc=cc+np.roll(c*w,d,x)*.5
        n=np.where(k>0,cc/np.maximum(k,1e-6),0); c=np.where(w>.5,c,n); w=np.maximum(w,(k>.05)*.6)
    big=np.asarray(Image.fromarray(c.clip(0,255).astype('u1')).resize(f.size,Image.BILINEAR)); a[...,:3]=np.where(al[...,None]>40,a[...,:3],big); return a
def where(): # where the helmet goes, for the page
    j={m:[[round(v,5) for v in (lambda h:(h['x'],h['y']))(json.load(open(f'{A}/m_{m}/{i:02d}/helmet.json')))] for i in range(N)] for m in 'abcd'}; json.dump({'_readme':'Made by scripts/cars/driver/films.py: the films in public/overlay/move, and where the middle of the helmet is in each frame.','frames':N,'fps':FPS,'w':W,'h':H,'lid':LID,'at':j},open(R+'src/data/overlay-moves.json','w'))
def lids(only):
    from lids import Lids; import anim,hashlib; from io import BytesIO; jobs=json.load(open(A+'/lids.json')); L=Lids(); HEL=json.load(open(A+'/m_a/00/helmet.json'))['h']*H
    kind=lambda s:__import__('functools').reduce(lambda h,c:(h*31+ord(c))&0xffffffff,s,7)%2     # moveFor in src/lib/overlay/moves.ts
    try:
        for id_,(model,paint,glow) in jobs.items():
            ms='ab' if kind(id_) else 'cd'
            if only and id_ not in only: continue
            if all(os.path.exists(O+f'{id_}-{m}.webm') for m in ms): continue
            fr=[Image.open(BytesIO(b)) for b in L.draw(model,paint,glow,[[s['hy'],s['hx']] for m in ms for s in (anim.at(m,i) for i in range(N))])]
            for j,m in enumerate(ms):
                f=fr[j*N:(j+1)*N]; b=f[-1].getbbox(); k=HEL/(b[3]-b[1]); out=[]
                for x in f: x=x.resize((round(x.width*k),round(x.height*k)),Image.LANCZOS); y=Image.new('RGBA',LID); y.paste(x,((LID[0]-x.width)//2,(LID[1]-x.height)//2)); out.append(y)
                film(out,O+f'{id_}-{m}.webm',37)
            print(id_,ms,[os.path.getsize(O+f'{id_}-{m}.webm')//1024 for m in ms],flush=True)
    finally: L.close()
def bodies(only,moves='abcd'):
    os.chdir('/home/claude/driver'); sys.path.insert(0,'/home/claude/driver'); from dress import Kit,tex; from looks import looks
    os.makedirs(O,exist_ok=True); L=[x for x in looks() if not only or x[0] in only]
    for m in moves:
        todo=[x for x in L if not os.path.exists(O+f'{x[0]}-{m}.webm')]
        if not todo: continue
        T={x[0]:[] for x in todo}
        for i in range(N):
            K=Kit(f'{A}/m_{m}/{i:02d}')
            for n,s,g,c in todo: T[n].append(K.dress(tex(s),tex(g),c))
        for n in T: film(T[n],O+f'{n}-{m}.webm',36); print(n,m,os.path.getsize(O+f'{n}-{m}.webm')//1024,flush=True)
if __name__=='__main__':
    if sys.argv[1]=='where': where()
    if sys.argv[1]=='lids': sys.path[:0]=['/home/claude/anim','/home/claude/driver']; lids(sys.argv[2:])
    if sys.argv[1]=='bodies': bodies(sys.argv[3:],sys.argv[2])
