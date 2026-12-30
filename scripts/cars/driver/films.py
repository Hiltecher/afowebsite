# The short films of the drivers looking up at the camera, for the stream's starting grid (public/overlay/move): bodies per team, helmets per driver.
#   films.py where                       after anim.py has rendered the movements into <A>/m_<move>
#   films.py bodies all|<move> [team-<slug>...]
#   films.py lids [helmet...]            on the shapes the game uses; <A>/lids.json says which shape, which paint and what light
import sys,os,json,subprocess; A=os.environ.get('ANIM','/home/claude/anim'); R=os.environ.get('SITE','/home/claude/wt-hub')+'/'; O=R+'public/overlay/move/'; FPS=30; W,H=880,1000; LID=(540,520) # as drawn on the page
BW,BH=740,840; WIDE=1.2; TALL=.82 # what a body film measures; how wide the renders are for their height; how many metres they show
from PIL import Image; import numpy as np
MOVES=['arms','finger','come-on','thump','clap','hear','salute','glove'] # the order is the one in src/lib/overlay/moves.ts
ASIDE={'hear':.055,'salute':.04,'glove':-.05} # metres the picture moves to his left, to fit an arm that reaches out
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
def frame(m,i): return f'{A}/m_{m}/{i:02d}' if os.path.isdir(f'{A}/m_{m}/{i:02d}') else f'{A}/m_{m}/{i:03d}' # rendered here, or on Mano's PC
def hel(m,i):
    f=frame(m,i); return json.loads(str(np.load(f+'.npz')['helmet'])) if os.path.exists(f+'.npz') else json.load(open(f+'/helmet.json'))
def where(): # where the helmet goes in every frame, for the page
    import moves; j={}
    for m in MOVES:
        j[m]=[]
        for i in range(moves.frames(m)):
            h=hel(m,i); dx,dy=moves.head(moves.at(m,i))[1]; j[m].append([round(((h['x']-.5)*WIDE+(dx-ASIDE.get(m,0))/TALL)*H/W+.5,4),round(h['y']+dy/TALL,4)])
    json.dump({'_readme':'Made by scripts/cars/driver/films.py: the films in public/overlay/move, and where the middle of the helmet is in each frame.','fps':FPS,'w':W,'h':H,'lid':LID,'at':j},open(R+'src/data/overlay-moves.json','w'))
def lids(only):
    from lids import Lids; import moves,functools; from io import BytesIO; jobs=json.load(open(A+'/lids.json')); L=Lids(); HEL=json.load(open(f'{A}/m_{MOVES[0]}/00/helmet.json'))['h']*H
    of=lambda s:MOVES[functools.reduce(lambda h,c:(h*31+ord(c))&0xffffffff,s,7)%len(MOVES)]     # moveFor in src/lib/overlay/moves.ts
    try:
        for id_,(model,paint,glow) in jobs.items():
            m=of(id_); out=O+f'{id_}-{m}.webm'
            if os.path.exists(out) or only and id_ not in only: continue
            fr=[Image.open(BytesIO(b)) for b in L.draw(model,paint,glow,[[0,.05,0]]+[moves.head(moves.at(m,i))[0] for i in range(moves.frames(m))])]; b=fr.pop(0).getbbox(); k=HEL/(b[3]-b[1]); res=[]
            for x in fr: x=x.resize((round(x.width*k),round(x.height*k)),Image.LANCZOS); y=Image.new('RGBA',LID); y.paste(x,((LID[0]-x.width)//2,(LID[1]-x.height)//2)); res.append(y)
            film(res,out,37); print(id_,m,os.path.getsize(out)//1024,flush=True)
    finally: L.close()
def bodies(only,which):
    os.chdir('/home/claude/driver'); sys.path.insert(0,'/home/claude/driver'); from dress import Kit,tex; from looks import looks; from fast import Fast; import moves
    os.makedirs(O,exist_ok=True); L=[x for x in looks() if not only or x[0] in only]
    for m in which:
        todo=[x for x in L if not os.path.exists(O+f'{x[0]}-{m}.webm')]
        for part in (todo[i:i+14] for i in range(0,len(todo),14)):
            T={x[0]:[] for x in part}
            P=[(n,tex(s_),tex(g),c) for n,s_,g,c in part]
            for i in range(moves.frames(m)):
                K=Kit(frame(m,i)); w=K.e['key'].shape[1]; q=K.uv.shape[1]//w; l=(w-BW)//2+round(ASIDE.get(m,0)/TALL*BH); K.e={k:v[:,l:l+BW] for k,v in K.e.items()}; K.uv=K.uv[:,l*q:(l+BW)*q]; F={}
                for n,s_,g,c in P:
                    z=(s_.shape[0],g.shape[0])
                    if z not in F: F[z]=Fast(K,s_,g)
                    T[n].append(Image.fromarray(F[z].dress(s_,g,c)))
            for n in list(T): film(T.pop(n),O+f'{n}-{m}.webm',36); print(n,m,os.path.getsize(O+f'{n}-{m}.webm')//1024,flush=True)
if __name__=='__main__':
    sys.path[:0]=['/home/claude/anim','/home/claude/driver']
    if sys.argv[1]=='where': where()
    if sys.argv[1]=='lids': lids(sys.argv[2:])
    if sys.argv[1]=='bodies': bodies(sys.argv[3:],MOVES if sys.argv[2]=='all' else sys.argv[2].split(','))
