# plates.py <render base> <out dir> <name> [quality] : one or two renders become a picture for the page and, with two, a mask of everywhere the team's paint shows.
# plates.py at <renders' folder> <out dir> : where everything is in each picture, for the page.
import sys,json,os,io,numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter as G
rnd=np.random.default_rng(1)
def bloom(x): s=x.shape[1]/1760; h=np.clip(x-1.1,0,6); return x+sum(k*np.stack([G(h[...,i],r*s) for i in range(3)],-1) for r,k in((5,.10),(20,.09),(70,.07)))
def tone(x,ex=1.1): x=np.clip(x*ex,0,None); x=np.where(x<.7,x,.7+.3*(1-np.exp(-(x-.7)/.3))); return np.where(x<=.0031308,12.92*x,1.055*np.power(np.maximum(x,1e-9),1/2.4)-.055)
def load(p,ex=1.1): return tone(bloom(np.load(p).astype(np.float32)),ex)
def plate(base,ex=1.1):          # A: the paint black. W: the paint white. What is already nearly white stays white: there the sums are all noise.
    A=load(base+'_A.npy',ex); W=load(base+'_W.npy',ex); m=np.clip(((W-A)/np.maximum(1-A,1e-3)).mean(-1),0,1)*np.clip((1-A.max(-1))/.25,0,1); return A,np.where(m<.012,0,m)
def look(A,m,c): c=np.array(c)/255; return A*(1-m[...,None])+c*m[...,None]          # what the page does with them
im=lambda x,n=0:Image.fromarray(np.clip(x*255+(rnd.random(x.shape) if n else .5),0,255).astype(np.uint8))
if __name__=='__main__' and sys.argv[1]=='at':
    J=lambda n:json.load(open(f'{sys.argv[2]}/{n}.json')); json.dump(dict(tall=J('room-tall'),wide=J('room-wide'),outside=J('outside')),open(f'{sys.argv[3]}/at.json','w'),indent=1); sys.exit()
if __name__=='__main__':
    base,out,name=sys.argv[1:4]; q=int(sys.argv[4]) if len(sys.argv)>4 else 80
    if os.path.exists(base+'_W.npy') and os.path.exists(base+'_A.npy'): A,m=plate(base); z=Image.new('L',im(m).size); Image.merge('RGBA',(z,z,z,im(m))).save(f'{out}/{name}-paint.avif',quality=80,speed=3)
    else: A=load(base+'_A.npy')
    if name=='press': A=A[22:]          # the edge of the ceiling
    im(A,1).save(f'{out}/{name}.webp',quality=q,method=6); print({f:os.path.getsize(f'{out}/{f}')//1024 for f in os.listdir(out) if f.startswith(name)})
