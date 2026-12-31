# The team-colour helmets' paint, for the shape most drivers wear: colour, the logo on the forehead and behind each ear, and the AFO strip on the visor.
import json,os,numpy as np; from PIL import Image,ImageDraw,ImageFont
R='./'; col=json.load(open(R+'src/data/season5.json'))['teamColors']; man=json.load(open(R+'src/data/logos.json')); N=2048
slug=lambda s:''.join(c if c.isalnum() else '-' for c in s.lower()).strip('-').replace('--','-')
lin=lambda c:c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
base=Image.open('p_maryland-simsport-95.png').convert('RGB').resize((N,N),Image.LANCZOS)
def strip():
    w,h=int(.375*N),int(.056*N); s=Image.new('RGB',(w,h),(14,14,15)); d=ImageDraw.Draw(s); f=ImageFont.truetype('/root/.fonts/bsd900.ttf',int(h*.72)); a=Image.open(R+'public/afologo.png').convert('RGBA'); a=a.crop(a.getchannel('A').getbbox()); k=int(h*.62); a=a.resize((round(a.width*k/a.height),k),Image.LANCZOS); t='afoleague.uk'; tw=d.textlength(t,font=f); g=int(h*.35); x=(w-tw)/2; d.text((x,h/2),t,font=f,fill=(235,235,235),anchor='lm'); s.paste(a,(int(x-g-a.width),(h-k)//2),a); s.paste(a,(int(x+tw+g),(h-k)//2),a); return s
ST=strip()
def make(name,c,m):
    im=base.copy(); d=ImageDraw.Draw(im); q=lambda a,b,e,f:(int(a*N),int(b*N),int(e*N),int(f*N)); d.rectangle(q(0,0,1,.4825),fill=c); d.rectangle(q(.37,.4995,.625,1),fill=c); d.rectangle(q(.625,.4995,1,1),fill=(4,4,5)); d.rectangle(q(0,.499,.25,.708),fill=(4,4,5)); im.paste(ST,(int(.625*N),int(.5745*N)))
    if m:
        r=[int(c[i:i+2],16)/255 for i in(1,3,5)]; L=.2126*lin(r[0])+.7152*lin(r[1])+.0722*lin(r[2]); l=Image.open(R+'src/assets/logos/'+m['file']).convert('RGBA'); l=l.crop(l.getchannel('A').getbbox())
        if not m.get('colour'): l=Image.merge('RGBA',[Image.new('L',l.size,v) for v in((18,)*3 if L>.32 else (244,)*3)]+[l.getchannel('A')])
        def put(u,v,W,H,T=1): # sizes in metres: once round is .62 m, the top half of the paint is .33 m tall
            k=min(W/.62/l.width,H/.68/l.height*1); s=min(W/l.width,H/l.height); w,h=round(l.width*s/.62*N),round(l.height*s*T/.68*N); a=l.resize((w,h),Image.LANCZOS); 
            for dx in(0,N,-N): im.paste(a,(int(u*N-w/2+dx),int(v*N-h/2)),a)
        put(.5,float(os.environ.get('CV','.945')),.085,.056,1.7); put(.085,.21,.085,.075); put(.915,.21,.085,.075)
    f=f'p_plain-{name}.png' if name else 'p_plain.png'; im.save(f,compress_level=1); return f
if __name__=='__main__':
    for t,c in col.items(): print(make(slug(t),c,man.get(t)))
    make('','#5a5a5a',None)
