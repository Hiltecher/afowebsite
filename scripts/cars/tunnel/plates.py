# plates.py <render base> <out dir> <l1|l2> : the three renders become the room, a mask of everywhere the team's paint shows, one of the light from its strips, and where the logos go.
import sys,json,numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter as G
base,out,L=sys.argv[1:4]; EX=1.1; J=json.load(open(base+'.json')); W,H=J['W'],J['H']; rnd=np.random.default_rng(1)
def bloom(x): s=x.shape[1]/1760; h=np.clip(x-1.2,0,6); return x+sum(k*G(h,r*s) for r,k in((5,.10),(20,.09),(70,.08)))
def tone(x): x=np.clip(x*EX,0,None); x=np.where(x<.7,x,.7+.3*(1-np.exp(-(x-.7)/.3))); return np.where(x<=.0031308,12.92*x,1.055*np.power(np.maximum(x,1e-9),1/2.4)-.055)
def plate():
    # What is already nearly white stays white: there the sums are all noise, and would leave dark edges.
    # A: the team's paint black, strips off. W: white, strips on. G: the strips' light alone. So W-G is the room with its paint and no glow.
    a,w,g=(np.load(f'{base}_b{k}.npy')[...,:3] for k in 'AWG'); b=lambda x:tone(np.stack([bloom(x[...,i]) for i in range(3)],-1)); A,P,W_=b(a),b(np.maximum(w-g,a)),b(w); f=lambda x,y:np.clip(((y-x)/np.maximum(1-x,1e-3)).mean(-1),0,1)*np.clip((1-x.max(-1))/.3,0,1); strip=np.clip((g.mean(-1)-.8)/1.5,0,1)*np.clip((1-A.max(-1))/.25,0,1); return A,f(A,P)*(1-strip),np.maximum(f(P,np.maximum(W_,P)),strip)   # the strips themselves are all light, whatever they sit on
def img(x,noise=0): x=np.clip(x,0,1)*255; return Image.fromarray(np.clip(x+(rnd.random(x.shape) if noise else .5),0,255).astype(np.uint8)).resize((W,H),Image.LANCZOS)
def mask(m,name): z=Image.new('L',(W,H),0); Image.merge('RGBA',(z,z,z,img(m))).save(f'{out}/{L}-{name}.avif',quality=80,speed=3)
A,m,g=plate(); img(A,1).save(f'{out}/{L}-room.webp',quality=82,method=6); mask(m,'paint'); mask(g,'glow')
# each logo's box, 160 by 90 (the sign's is 270 by 100), as an SVG matrix
out_=[]
for q in J['quads']:
    p=np.array(q['q']); bw,bh=(270,100) if q['k']=='wall' else (160,90); ex=((p[1]-p[0])+(p[2]-p[3]))/2; ey=((p[3]-p[0])+(p[2]-p[1]))/2; pw,ph=q['size']; s=min(pw/bw,ph/bh); ux,uy=ex/pw*s,ey/ph*s; o=p.mean(0)-ux*bw/2-uy*bh/2
    out_.append(dict(on='sign' if q['k']=='wall' else q['k'],m=[round(float(v),4) for v in(*ux,*uy,*o)]))
json.dump(out_,open(f'{out}/{L}.json','w'))
