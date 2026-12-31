# plates.py <render base> <out base> : turns the two renders (paint black, paint white) into the room picture and the paint mask.
import sys,numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter as G
src,out=sys.argv[1:3]; EX=.95; rnd=np.random.default_rng(1)
def bloom(x):
    s=x.shape[1]/1280; h=np.clip(x-1.2,0,6); return x+sum(k*G(h,r*s) for r,k in((6,.10),(22,.09),(70,.07)))
def tone(x):
    x=np.clip(x*EX,0,None); x=np.where(x<.7,x,.7+.3*(1-np.exp(-(x-.7)/.3))); return np.where(x<=.0031308,12.92*x,1.055*np.power(np.maximum(x,1e-9),1/2.4)-.055)
a,w=(tone(bloom(np.load(f'{src}_{k}.npy').mean(2))) for k in 'AW'); m=np.clip((w-a)/np.maximum(1-a,1e-3),0,1)
q=lambda x,n=1:np.clip(x*255+(rnd.random(x.shape) if n else .5),0,255).astype(np.uint8)   # a touch of noise, so soft light doesn't show steps
A=Image.fromarray(q(a)).resize((1280,692),Image.LANCZOS); M=Image.fromarray(q(m,0)).resize((1280,692),Image.LANCZOS)
A.convert('RGB').save(out+'-room.webp',quality=80,method=6); z=Image.new('L',M.size,0)
Image.merge('RGBA',(z,z,z,M)).save(out+'-paint.avif',quality=78,speed=3)   # AVIF keeps the slow fades on the walls smooth; WebP turns them into steps
