# check.py <move> <helmet film> <out.jpg> <t,..>: grey body with the real helmet over it, as the page draws it, with the edges of both half screens
import sys,os,json,math,numpy as np,subprocess; m,lid,out,ts=sys.argv[1:5]; J=json.load(open('views.json')).get(m,{}); top,bot=J.get('top',1.5),J.get('bottom',.68); os.environ.update(TOP=str(top),BOT=str(bot),AR='1.2')
import anim,moves; from dress import exr; from PIL import Image,ImageDraw
f='/home/claude/wt-hub/public/overlay/move/'+lid; raw=subprocess.check_output(['ffmpeg','-loglevel','error','-c:v','libvpx-vp9','-i',f,'-f','rawvideo','-pix_fmt','rgba','-']); L=np.frombuffer(raw,'u1').reshape(-1,520,540,4); H=500; TALL=top-bot; ims=[]
for t in ts.split(','):
    i=round(float(t)*30); o=moves.at(m,i); anim.shoot(moves.pose(o),'/tmp/look',(H,4,'key')); e=exr('/tmp/look/key.exr'); a=np.dstack([np.clip(e[...,:3]*.6,0,1)**(1/2.2),e[...,3:]]); b=Image.fromarray((a.clip(0,1)*255).astype('u1')); im=Image.new('RGBA',b.size,(60,20,30,255)); im.alpha_composite(b)
    h=json.load(open('/tmp/look/helmet.json')); dx,dy=moves.head(o)[1]; k=H/1000*(.82/TALL); q=Image.fromarray(L[min(i,len(L)-1)]).resize((round(540*k),round(520*k)),Image.LANCZOS); x=(h['x']-.5)*b.width+dx/TALL*H+b.width/2; y=(h['y']+dy/TALL)*H; im.alpha_composite(q,(round(x-q.width/2),round(y-q.height/2)))
    d=ImageDraw.Draw(im); c=b.width/2+J.get('aside',0)/TALL*H; p=H/1000; [d.line((c+v*p,0,c+v*p,H),fill=col,width=2) for v,col in((-434,'cyan'),(366,'cyan'),(-366,'yellow'),(434,'yellow'))]; d.text((8,8),t,fill='white'); ims.append(im.convert('RGB'))
S=Image.new('RGB',(sum(i.width for i in ims),H)); x=0
for i in ims: S.paste(i,(x,0)); x+=i.width
S.save(out)
