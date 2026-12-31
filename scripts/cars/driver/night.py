# The night behind two rivals: garage lights, haze and a little smoke, as one see-through white picture. The page gives it the two teams' colours.
import numpy as np, cv2; from PIL import Image, ImageFilter
W,H=720,960
def fog(sc,seed,oct=5):
    r=np.random.default_rng(seed); o=np.zeros((H,W),'f4'); k=1.
    for i in range(oct): g=r.random((max(2,int(H/sc*2**i)+2),max(2,int(W/sc*2**i)+2))).astype('f4'); o+=k*cv2.resize(g,(W,H),interpolation=cv2.INTER_CUBIC); k*=.52
    return (o-o.min())/(o.max()-o.min())
y,x=np.mgrid[0:H,0:W].astype('f4'); x/=W; y/=H; room=Image.open('./src/assets/garage/l1-room.webp').convert('L'); w,h=room.size; room=room.crop((int(w*.20),0,int(w*.80),int(h*.5))); k=H*.72/room.height; room=room.resize((round(room.width*k),round(H*.72)),Image.LANCZOS); a=(room.width-W)//2; room=np.asarray(room.crop((a,0,a+W,room.height)).filter(ImageFilter.GaussianBlur(5))).astype('f4')/255; R=np.zeros((H,W),'f4'); R[:room.shape[0]]=room; R*=np.clip((.70-y)/.25,0,1)
f=fog(400,3); g=fog(270,9); glow=lambda cx,cy,r:np.exp(-(((x-cx)/r)**2+((y-cy)/r*H/W)**2))
v=R*.42+glow(.06,.32,.5)*np.clip(f*1.9-.5,0,1)*.62+glow(.98,.34,.55)*np.clip(f*1.9-.42,0,1.2)*.95+glow(.6,.2,.4)*np.clip(g*2-.7,0,1)*.18
v=np.clip(v,0,1)*np.clip((.95-y)/.35,0,1); v=np.clip(v+np.random.default_rng(1).normal(0,.008,v.shape)*(v>.01),0,1); v=cv2.resize(v,(480,640),interpolation=cv2.INTER_AREA); H,W=640,480; Image.merge('LA',(Image.new('L',(W,H),255),Image.fromarray((v*255).astype('u1')))).convert('RGBA').save('./public/drivers/night.webp',quality=60,alpha_quality=92,method=6)
