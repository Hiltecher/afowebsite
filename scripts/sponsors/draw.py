from lib import *
L=[]  # id, name, side, what, bg, ink, accent, svg (uses currentColor for ink and var(--a) for accent)
A='var(--a,currentColor)'
def add(id,name,side,what,bg,ink,acc,s): L.append(dict(id=id,name=name,side=side,what=what,bg=bg,ink=ink,acc=acc,svg=s))
def join(*b): return (min(x[0] for x in b),min(x[1] for x in b),max(x[2] for x in b),max(x[3] for x in b))
def pad(b,p=0): return (b[0]-p,b[1]-p,b[2]+p,b[3]+p)

# ---------- Showmen ----------
# RAKKET: a slash right through it
d,b,pos=text('RAKKET','saira-extra-condensed',900,200,0,0,3,12)
x0,y0,x1,y1=b
def at(x): return y1-34-(x-x0)/(x1-x0)*62
U=f'M{x0-60} {y0-20}H{x1+90}V{at(x1+90)-4:.1f}L{x0-60} {at(x0-60)-4:.1f}z'; D=f'M{x0-60} {y1+20}H{x1+90}V{at(x1+90)+4:.1f}L{x0-60} {at(x0-60)+4:.1f}z'
defs=f'<clipPath id="rk1"><path d="{U}"/></clipPath><clipPath id="rk2"><path d="{D}"/></clipPath>'
e,eb,_=text('ENERGY','saira-extra-condensed',800,46,x1-22,y1+54,18,12,anchor='r')
bar=poly([(x0-8,y1+23),(eb[0]-20,y1+23),(eb[0]-26.5,y1+54),(x0-14.5,y1+54)])
add('rakket','Rakket','show','Energy drink','#0b0b0b','#ffffff','#d8ff1a',svg((x0-18,y0-4,x1+6,y1+58),f'<g clip-path="url(#rk1)">{P(d)}</g><g clip-path="url(#rk2)" transform="translate(-5 0)">{P(d,A)}</g>{P(bar,A)}{P(e)}',defs))

# MISRULE: blackletter
d,b,_=text('Misrule','pirata-one',400,230,0,0,1)
star=lambda cx,cy,R,r:poly([pt(cx,cy,R if i%2==0 else r,-90+45*i) for i in range(8)])
t,tb,_=text('LONDON  ·  NO SAINTS','archivo',700,22,(b[0]+b[2])/2,b[3]+44,9,anchor='m')
add('misrule','Misrule','show','Streetwear','#e9e4d8','#111111','#c3161c',svg(pad(join(b,tb),6),P(d)+P(t,A)))

# HEXFALL: a hexagon with an H in it, and half of it has dropped
R=88; w=R*math.cos(math.radians(30)); cx=w
def half(s,dy): 
    q=lambda x,y:(cx+s*x,y+dy); g=4
    return poly([q(g,-R+g*.58),q(w,-R/2),q(w,R/2),q(g,R-g*.58),q(g,15),q(24,15),q(24,46),q(44,34),q(44,-34),q(24,-46),q(24,-15),q(g,-15)])
mk=P(half(-1,-13))+P(half(1,13),A)
d,b,_=text('HEXFALL','goldman',700,112,2*w+38,40,3)
add('hexfall','Hexfall','show','Gaming gear','#16092b','#ffffff','#a259ff',svg((-4,-R-16,b[2]+4,R+16),mk+P(d)))

# VAUREL: a perfume house. The A has no bar.
s='V\u039bUREL'
f='bodoni-moda'; d1,b1,_=text('V',f,500,150,0,0); 
# build A by turning the V over
out=[];X=0
def put(ch,x):
    global X
    d,b,p=text(ch,f,500,150,x,0); return d,b,p
d,b,_=put('V',0); out.append(P(d)); vb=b; X=b[2]+2
h=vb[3]-vb[1]; out.append(f'<g transform="translate({X+vb[2]:.1f} {vb[1]+vb[3]:.1f}) rotate(180)">{P(d)}</g>'); X+=vb[2]-vb[0]+18
for c in 'UREL':
    d,b,p=text(c,f,500,150,0,0); dx=X-b[0]; d,b,p=text(c,f,500,150,dx,0); out.append(P(d)); X=b[2]+22
xr=X-22; t,tb,_=text('PARFUMS  PARIS','jost',400,24,xr/2,56,13,anchor='m')
add('vaurel','Vaurel','show','Fragrance','#120d0c','#f0cdb6','#f0cdb6',svg((-4,vb[1]-6,xr+4,62),''.join(out)+P(t)))

# JUMPCUT: sneakers
d,b,_=text('jumpcut','unbounded',900,110,170,0,-5,10)
s1=poly([(0,2),(52,-98),(88,-98),(36,2)]); s2=poly([(56,-22),(108,-122),(144,-122),(92,-22)])
add('jumpcut','Jumpcut','show','Sneakers','#ff5a1f','#ffffff','#111111',svg((-4,-126,b[2]+4,max(b[3],6)+4),P(s1)+P(s2,A)+P(d)))

# MAD MERCY: hot sauce. A chilli with a halo.
arc=lambda i,n,amt:amt*(1-((i-(n-1)/2)/((n-1)/2))**2)
d1,b1,_=text('MAD','bowlby-one',400,118,0,0,2,anchor='m'); d2,b2,_=text('MERCY','bowlby-one',400,118,0,106,2,anchor='m')
chil='M-78 -182C-70 -206 -34 -210 -22 -190C-2 -158 40 -146 96 -158C70 -120 -6 -108 -50 -134C-74 -148 -86 -164 -78 -182z'
stem='M-66 -196C-78 -206 -88 -222 -84 -238L-70 -240C-70 -226 -60 -214 -44 -207C-52 -206 -60 -202 -66 -196z'
shine='M-60 -176C-52 -160 -30 -146 -6 -140C-30 -138 -62 -150 -66 -168z'
halo='<ellipse cx="-22" cy="-244" rx="50" ry="13" fill="none" stroke="var(--a,currentColor)" stroke-width="9" transform="rotate(-10 -22 -244)"/>'
t,tb,_=text('HOT SAUCE','archivo',800,30,0,154,12,anchor='m')
add('madmercy','Mad Mercy','show','Hot sauce','#d31a12','#ffffff','#ffcf24',svg((b2[0]-8,-268,b2[2]+8,160),halo+P(chil,A)+P(stem)+P(shine,'var(--bg,transparent)','opacity=".35"')+P(d1)+P(d2)+P(t,A)))

# TREMR: headphones. The E is a level meter.
fn='sora'; d1,b1,_=text('TR',fn,800,150,0,0,4); y0,y1=b1[1],b1[3]; H=y1-y0; X=b1[2]+16; bh=H*.235; g=(H-3*bh)/2
bars=''.join(P(f'M{X:.1f} {y0+i*(bh+g):.1f}h{w_-bh/2:.1f}a{bh/2:.1f} {bh/2:.1f} 0 0 1 0 {bh:.1f}h-{w_-bh/2:.1f}z',A) for i,w_ in enumerate((92,58,112)))
d2,b2,_=text('MR',fn,800,150,X+122,0,4)
add('tremr','Tremr','show','Headphones','#1d2bff','#ffffff','#4dffd2',svg((b1[0]-4,y0-4,b2[2]+4,y1+4),P(d1)+bars+P(d2)))

# BIARRO: sunglasses, a hot summer
d,b,_=text('Biarro','yellowtail',400,230,0,0,0)
sun=''; cx,cy,R=b[2]-20,b[1]+44,64
import itertools
stripes=''.join(f'<rect x="{cx-R}" y="{cy-R+o}" width="{2*R}" height="{hh}"/>' for o,hh in ((0,66),(73,12),(92,9),(108,7)))
defs=f'<clipPath id="bsun">{stripes}</clipPath>'
sun=f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="{A}" clip-path="url(#bsun)"/>'
sw=f'M{b[0]+30} {b[3]+18}C{b[0]+220} {b[3]-4} {b[2]-160} {b[3]-6} {b[2]+30} {b[3]-24}C{b[2]-150} {b[3]+10} {b[0]+230} {b[3]+16} {b[0]+30} {b[3]+18}z'
t,tb,_=text('EYEWEAR','jost',600,28,b[2]+30,b[3]+30,12,anchor='r')
add('biarro','Biarro','show','Sunglasses','#0c5c66','#fff3dc','#ff7a59',svg((b[0]-4,cy-R-4,max(b[2],cx+R)+6,b[3]+36),sun+P(d)+P(sw)+P(t),defs))

# ORO BRUTO: jewellery. A rough stone, cut on one side.
c=(0,0); ring=[(-58,-20),(-30,-62),(22,-68),(60,-28),(54,26),(12,64),(-40,48)]; inn=[(-26,-10),(0,-34),(28,-12),(18,20),(-14,22)]
pol=[(0,1,1,0),(1,2,2,1),(2,3,2,2),(3,4,3,2),(4,5,3,3),(5,6,4,3),(6,0,0,4)]
fac=''; op=[1,.72,.5,.86,.42,.66,.9]
for (a,b_,i,j),o in zip(pol,op): fac+=P(poly([ring[a],ring[b_],inn[i],inn[j]]),'currentColor',f'opacity="{o}"')
fac+=P(poly(inn),'currentColor','opacity=".78"')
d,b,_=text('ORO BRUTO','syncopate',700,74,96,27,4)
add('orobruto','Oro Bruto','show','Jewellery','#0a0a0a','#e6b84a','#e6b84a',svg((-62,-72,b[2]+4,68),fac+P(d)))

# SLICKS: hair. The word is the back of a comb.
d,b,_=text('SLICKS','racing-sans-one',400,150,0,0,4)
x0,y0,x1,y1=b; X0,X1=x0-34,x1+34; body=f'M{X0+24} {y0-26}H{X1-24}Q{X1} {y0-26} {X1} {y0-2}V{y1+24}H{X0}V{y0-2}Q{X0} {y0-26} {X0+24} {y0-26}z'
n=33; tw=(X1-X0)/(2*n-1); teeth=''.join(f'M{X0+2*i*tw:.1f} {y1+23}h{tw:.1f}v{74 if 0<i<n-1 else 78}q{-tw/2:.1f} 6 {-tw:.1f} 0z' for i in range(n))
add('slicks','Slicks','show','Hair wax','#ffd9e4','#0f3b3a','#ff3f6e',svg((X0-2,y0-28,X1+2,y1+110),f'<path fill-rule="evenodd" fill="currentColor" d="{body} {d}"/>'+P(teeth)))

# ---------- Sportsmen ----------
# AUBRECHT: watches. An A inside a minute track.
mk=''
for i in range(60):
    five=i%5==0; a=-90+6*i
    if i==0: continue
    xa,ya=pt(0,0,72,a); xb,yb=pt(0,0,58 if five else 65,a); mk+=S(f'M{xa:.1f} {ya:.1f}L{xb:.1f} {yb:.1f}',5 if five else 1.8)
mk+=P('M-9 -73H9L0 -56z')
al,ab,_=text('A','marcellus',400,84,0,29,0,anchor='m'); mk+=P(al)
d,b,_=text('AUBRECHT','marcellus',400,104,0,186,13,anchor='m'); t_,tb,_=text('GENÈVE  1874','marcellus',400,30,0,234,12,anchor='m')
add('aubrecht','Aubrecht','sport','Watchmaker','#0b1a33','#e8d5a9','#e8d5a9',svg((b[0]-4,-78,b[2]+4,240),mk+P(d)+P(t_)))

# CALDERMERE: a private bank. Hills over a lake.
hill='M-92 0L-38 -78L-12 -42L22 -96L92 0z'; 
def refl(o): return ''
lines=''.join(f'<rect x="{-w_}" y="{y}" width="{2*w_}" height="5"/>' for w_,y in ((80,12),(62,24),(44,36),(26,48),(10,60)))
d,b,_=text('Caldermere','libre-caslon-display',400,138,136,14,0); t,tb,_=text('PRIVATE BANK','jost',400,28,b[0]+3,62,12)
add('caldermere','Caldermere','sport','Private bank','#4a0f1f','#f6ead9','#f6ead9',svg((-94,-100,b[2]+4,68),P(hill)+f'<g fill="currentColor">{lines}</g>'+P(d)+P(t)))

# WINSLADE & ROWE: tailors. A needle through the ampersand.
d,b,_=text('Winslade','playfair-display',500,120,0,0,0,st='italic'); a,ab,_=text('&','playfair-display',400,120,b[2]+26,0,0,st='italic'); r_,rb,_=text('Rowe','playfair-display',500,120,ab[2]+26,0,0,st='italic')
Y=48; nd=f'M{b[0]} {Y}C{b[0]+150} {Y-18} {b[0]+280} {Y+18} {ab[0]} {Y}'
needle=f'M{ab[0]+6} {Y-5}L{rb[2]-6} {Y-1.500}L{rb[2]+4} {Y}L{rb[2]-6} {Y+1.500}L{ab[0]+6} {Y+5}Q{ab[0]-4} {Y} {ab[0]+6} {Y-5}z M{ab[0]+10} {Y-1.500}h26v3h-26z'
t,tb,_=text('TAILORS  ·  LONDON','jost',400,26,(b[0]+rb[2])/2,96,13,anchor='m')
add('winslade','Winslade & Rowe','sport','Tailors','#23262b','#f2efe8','#f2efe8',svg((b[0]-6,min(b[1],ab[1])-4,rb[2]+8,102),P(d)+P(a)+P(r_)+S(nd,2.6)+f'<path fill-rule="evenodd" fill="currentColor" d="{needle}"/>'+P(t)))

# TRELOAR: luggage. A case that is a T.
case=f'M-50 -44h100a12 12 0 0 1 12 12v84a12 12 0 0 1 -12 12h-100a12 12 0 0 1 -12 -12v-84a12 12 0 0 1 12 -12z M-44 -24v18h34v52h20v-52h34v-18z'
hand='M-24 -46v-10a10 10 0 0 1 10 -10h28a10 10 0 0 1 10 10v10'
d,b,_=text('TRELOAR','josefin-sans',600,112,100,42,15)
add('treloar','Treloar','sport','Luggage','#b4622b','#fff6ea','#fff6ea',svg((-66,-74,b[2]+4,68),f'<path fill-rule="evenodd" fill="currentColor" d="{case}"/>'+S(hand,9)+P(d)))

# FONTAVERA: mineral water. A peak inside a drop.
drop='M0 -92C30 -44 58 -14 58 22A58 58 0 0 1 -58 22C-58 -14 -30 -44 0 -92z'
defs=f'<clipPath id="fvd"><path d="{drop}"/></clipPath>'
mk=S(drop,6)+f'<g clip-path="url(#fvd)">{P("M-70 60L-22 -6L-4 16L20 -20L74 60V90H-70z")}</g>'
d,b,_=text('Fontavera','cormorant-garamond',600,140,86,40,1,st='italic'); t,tb,_=text('ACQUA MINERALE NATURALE','jost',500,20,b[0]+8,80,7)
add('fontavera','Fontavera','sport','Mineral water','#e9f5fb','#0a4a7d','#0a4a7d',svg((-62,-98,b[2]+6,86),mk+P(d)+P(t),defs))

# SOLENNE: airline. Three feathers of a tail.
def feather(x,y,s,o=1): return P(f'M{x} {y}C{x+58*s} {y-8*s} {x+104*s} {y-46*s} {x+128*s} {y-104*s}C{x+134*s} {y-48*s} {x+104*s} {y+4*s} {x+40*s} {y+12*s}z',A if o<1 else 'currentColor')
mk=feather(0,-26,1)+feather(20,8,.82,.5)+feather(40,36,.64)
d,b,_=text('SOLENNE','tenor-sans',400,110,166,40,14); t,tb,_=text('AIRWAYS','jost',400,26,b[0]+4,84,18)
add('solenne','Solenne','sport','Airline','#0d2a5c','#ffffff','#f3b23c',svg((-4,-134,b[2]+4,90),mk+P(d)+P(t)))

# DERMELIS: skincare
mk='<circle r="46" fill="none" stroke="currentColor" stroke-width="7"/><circle cx="17" cy="-17" r="17" fill="var(--a,currentColor)"/>'
d,b,_=text('dermelis','urbanist',500,140,76,38,-1); t,tb,_=text('LABORATOIRES','urbanist',600,22,b[0]+4,78,10)
add('dermelis','Dermelis','sport','Skincare','#f6f8f7','#123c3a','#26b39b',svg((-52,-74,b[2]+4,84),mk+P(d)+P(t)))

# KESSELBACH: tools
hx=hexa(0,0,84,0); K=f'M-30 -40H-10V-8L18 -40H44L10 -2L46 40H20L-10 4V40H-30z'
d,b,_=text('KESSELBACH','archivo',900,96,108,20,-2); t,tb,_=text('WERKZEUGE SEIT 1921','archivo',600,30,110,64,7.4)
add('kesselbach','Kesselbach','sport','Precision tools','#ffc60a','#141414','#141414',svg((-86,-76,b[2]+4,76),f'<path fill-rule="evenodd" fill="currentColor" d="{hx} {K}"/>'+P(d)+P(t)))

# SOMNELL: sleep. The o is a moon.
d1,b1,_=text('s','quicksand',600,170,0,0); d2,b2,_=text('o','quicksand',600,170,0,0); ow=b2[2]-b2[0]; r=ow/2; X=b1[2]+14+r; cy=(b2[1]+b2[3])/2
moon=f'<path fill="{A}" d="M{X+r*.32:.1f} {cy-r*.947:.1f}A{r:.1f} {r:.1f} 0 1 0 {X+r*.947:.1f} {cy+r*.32:.1f}A{r*.8:.1f} {r*.8:.1f} 0 0 1 {X+r*.32:.1f} {cy-r*.947:.1f}z"/>'
d3,b3,_=text('mnell','quicksand',600,170,X+r+4,0)
add('somnell','Somnell','sport','Mattresses','#1e1b4b','#efeaff','#ffd98a',svg((b1[0]-4,b3[1]-4,b3[2]+4,max(b1[3],b3[3])+4),P(d1)+moon+P(d3)))

# TORREVIA: coffee. A tower with steam.
tow='M-30 64V-6H-38V-34H-24V-22H-9V-34H9V-22H24V-34H38V-6H30V64z M-9 64V38a9 9 0 0 1 18 0v26z'
st=S('M-12 -50c-10 -12 10 -18 0 -32M12 -50c-10 -12 10 -18 0 -32',6,'stroke-linecap="round"',A)
d,b,_=text('Torrevia','oleo-script',700,150,64,36,0); t,tb,_=text('CAFFÈ TORINO','jost',500,25,b[0]+6,78,13)
add('torrevia','Torrevia','sport','Coffee','#2b1710','#fbeedb','#e23b2e',svg((-44,-92,b[2]+4,84),f'<path fill-rule="evenodd" fill="currentColor" d="{tow}"/>'+st+P(d)+P(t)))

import json; json.dump(L,open('logos.json','w'))
def card(l): return f'<div class=c style="background:{l["bg"]};color:{l["ink"]};--a:{l["acc"]};--bg:{l["bg"]}">{l["svg"]}</div>'
open('view.html','w').write('<style>body{margin:0;background:#444;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px}.c{height:230px;display:grid;place-items:center}.c svg{max-width:78%;max-height:62%;width:auto;height:auto;min-width:50%}</style>'+''.join(card(l) for l in L))
