import io
src=open('draw.py').read().split("import json; json.dump")[0]; exec(src)
KEEP={'biarro','slicks','caldermere','somnell'}; old={l['id']:l for l in L if l['id'] in KEEP}; L.clear()
def mid(b): return (b[0]+b[2])/2
def under(s,f,w,size,b,y,track,anchor='m',skew=0):
    return text(s,f,w,size,mid(b) if anchor=='m' else b[0] if anchor=='l' else b[2],y,track,skew,anchor=anchor)
def fit(s,f,w,size,b,y,inset=0,skew=0):
    """Set a line so that it is exactly as wide as the word above it."""
    d,q,_=text(s,f,w,size,0,0,0,skew); W=(b[2]-b[0])-2*inset; tr=(W-(q[2]-q[0]))/(len(s)-1); d,q,_=text(s,f,w,size,b[0]+inset,y,tr,skew); return d,q

# DUNK ENERGY DRINKS: a slash right through it
d,b,pos=text('DUNK','saira-extra-condensed',900,215,0,0,4,12); x0,y0,x1,y1=b
at=lambda x:y1-38-(x-x0)/(x1-x0)*62
U=f'M{x0-60} {y0-20}H{x1+90}V{at(x1+90)-4:.1f}L{x0-60} {at(x0-60)-4:.1f}z'; D=f'M{x0-60} {y1+20}H{x1+90}V{at(x1+90)+4:.1f}L{x0-60} {at(x0-60)+4:.1f}z'
defs=f'<clipPath id="dk1"><path d="{U}"/></clipPath><clipPath id="dk2"><path d="{D}"/></clipPath>'
Y0,Y1=y1+16,y1+70; plate=poly([(x0-8,Y0),(x1-14,Y0),(x1-25,Y1),(x0-19,Y1)]); e,eb=fit('ENERGY DRINKS','saira-extra-condensed',800,46,(x0-19,0,x1-14,0),Y1-10.5,17,12)
add('dunk','Dunk Energy Drinks','show','Energy drinks','#0b0b0b','#ffffff','#d8ff1a',svg((x0-22,y0-4,x1+6,Y1+4),f'<g clip-path="url(#dk1)">{P(d)}</g><g clip-path="url(#dk2)" transform="translate(-5 0)">{P(d,A)}</g>{P(plate,A)}{P(e,"var(--bg,#0b0b0b)")}',defs))

# SESLI STREETWEAR: blackletter
d,b,_=text('Sesli','pirata-one',400,250,0,0,2); t,tb=fit('STREETWEAR','archivo',800,34,b,b[3]+52,4)
add('sesli','Sesli Streetwear','show','Streetwear','#e9e4d8','#111111','#c3161c',svg(pad(join(b,tb),6),P(d)+P(t,A)))

# XIONG GAMING: an X cut out of a hexagon, half of it lit
R=88; w=R*math.cos(math.radians(30)); cx=w
hexL=poly([(cx,-R),(cx-w,-R/2),(cx-w,R/2),(cx,R)]); hexR=poly([(cx,-R),(cx+w,-R/2),(cx+w,R/2),(cx,R)])
X_=lambda s:poly([(cx-s*46-13,-50),(cx-s*46+17,-50),(cx+s*46+13,50),(cx+s*46-17,50)])
mk=P(hexL)+P(hexR,A)+P(poly([(cx-52,-48),(cx-20,-48),(cx+52,48),(cx+20,48)]),'var(--bg,#16092b)')+P(poly([(cx+52,-48),(cx+20,-48),(cx-52,48),(cx-20,48)]),'var(--bg,#16092b)')
d,b,_=text('XIONG','goldman',700,122,2*w+36,22,4); t,tb=fit('GAMING GEAR','goldman',400,33,b,72,2)
add('xiong','Xiong Gaming','show','Gaming gear','#16092b','#ffffff','#a259ff',svg((-4,-R-4,b[2]+6,R+4),mk+P(d)+P(t,A)))

# GROSSI PARFUMS
d,b,_=text('GROSSI','bodoni-moda',500,158,0,0,12); t,tb=fit('EAU DE PARFUM','jost',400,27,b,62,70)
ln=f'<rect x="{b[0]:.0f}" y="51" width="52" height="2.500" fill="currentColor"/><rect x="{b[2]-52:.0f}" y="51" width="52" height="2.500" fill="currentColor"/>'
add('grossi','Grossi Parfums','show','Fragrance','#120d0c','#f0cdb6','#f0cdb6',svg((b[0]-6,b[1]-6,b[2]+6,70),P(d)+ln+P(t)))

# SIMSEK SNEAKERS
d,b,_=text('simsek','unbounded',900,112,172,0,-5,10); s1=poly([(0,38),(70,-98),(108,-98),(38,38)]); s2=poly([(62,6),(132,-130),(170,-130),(100,6)])
t,tb,_=text('SNEAKERS','unbounded',700,30,b[0]+2,46,17,10)
add('simsek','Simsek Sneakers','show','Sneakers','#ff5a1f','#ffffff','#111111',svg((-4,-134,b[2]+6,52),P(s1)+P(s2,A)+P(d)+P(t,A)))

# ORDOÑEZ HOT SAUCE: the tilde is a chilli
d,b,pos=text('ORDONEZ','bowlby-one',400,128,0,0,3); nx=(pos[4][0]+pos[4][1])/2; ty=b[1]-26
chil=f'M{nx-56} {ty-24}C{nx-44} {ty-40} {nx-18} {ty-36} {nx-6} {ty-20}C{nx+8} {ty-2} {nx+34} {ty-2} {nx+70} {ty-22}C{nx+56} {ty+14} {nx+4} {ty+22} {nx-26} {ty+8}C{nx-46} {ty-1} {nx-62} {ty-12} {nx-56} {ty-24}z'
stem=f'M{nx-50} {ty-31}C{nx-62} {ty-36} {nx-72} {ty-48} {nx-72} {ty-60}L{nx-60} {ty-63}C{nx-58} {ty-52} {nx-50} {ty-44} {nx-36} {ty-38}C{nx-42} {ty-37} {nx-47} {ty-35} {nx-50} {ty-31}z'
t,tb=fit('HOT SAUCE','bowlby-one',400,50,b,b[3]+60,66)
bars=''.join(f'<rect x="{x}" y="{b[3]+37:.0f}" width="50" height="9" fill="{A}"/>' for x in (round(b[0]),round(b[2]-50)))
add('ordonez','Ordoñez Hot Sauce','show','Hot sauce','#d31a12','#ffffff','#ffcf24',svg((b[0]-6,ty-70,b[2]+6,b[3]+68),P(d)+P(chil,A)+P(stem)+P(t,A)+bars))

# BADU HEADPHONES
mk=S('M-58 16V-6A58 58 0 0 1 58 -6V16',13)+''.join(f'<rect x="{x}" y="4" width="30" height="58" rx="13" fill="{A}"/>' for x in (-76,46))
lv=''.join(f'<rect x="{-26+i*13}" y="{8-h/2:.0f}" width="7" height="{h}" rx="3.500" fill="currentColor"/>' for i,h in enumerate((20,44,62,34,16)))
d,b,_=text('badu','sora',800,168,108,34,-3); t,tb=fit('HEADPHONES','sora',600,29,b,78,4)
add('badu','Badu Headphones','show','Headphones','#1d2bff','#ffffff','#4dffd2',svg((-82,b[1]-6,b[2]+6,84),mk+lv+P(d)+P(t,A)))

# AIELLO JEWELLERY: a rough stone, cut on one side
d,b,_=text('AIELLO','syncopate',700,96,98,14,8); t,tb=fit('FINE JEWELLERY','jost',400,30,b,60,2)
add('aiello','Aiello Jewellery','show','Jewellery','#0a0a0a','#e6b84a','#e6b84a',svg((-62,-72,b[2]+6,70),fac+P(d)+P(t)))
# (the stone's facets come from the old drawing)
L += [old['biarro'],old['slicks']]

# ---------- Sportsmen ----------
mk=''
for i in range(1,60):
    five=i%5==0; a_=-90+6*i; xa,ya=pt(0,0,72,a_); xb,yb=pt(0,0,58 if five else 65,a_); mk+=S(f'M{xa:.1f} {ya:.1f}L{xb:.1f} {yb:.1f}',5 if five else 1.8)
mk+=P('M-9 -73H9L0 -56z'); al,ab,_=text('N','marcellus',400,78,0,28,0,anchor='m'); mk+=P(al)
d,b,_=text('NICHOLLS','marcellus',400,112,0,192,12,anchor='m'); t,tb=fit('WATCHMAKERS','marcellus',400,32,b,244,78)
add('nicholls','Nicholls Watchmakers','sport','Watches','#0b1a33','#e8d5a9','#e8d5a9',svg((b[0]-4,-78,b[2]+4,250),mk+P(d)+P(t)))

# LITTLETON TAILORS: the thread runs under the name into a needle
d,b,_=text('Littleton','playfair-display',500,150,0,0,0,st='italic'); X=b[0]; Xn=b[2]-150; Y=40
th=f'M{X+4} {Y}C{X+120} {Y-20} {X+250} {Y+20} {Xn} {Y}'
needle=f'M{Xn+6} {Y-5.500}L{b[2]-4} {Y-1.500}L{b[2]+8} {Y}L{b[2]-4} {Y+1.500}L{Xn+6} {Y+5.500}Q{Xn-5} {Y} {Xn+6} {Y-5.500}z M{Xn+10} {Y-1.700}h28v3.400h-28z'
t,tb=fit('BESPOKE TAILORS','jost',500,31,b,96,22)
add('littleton','Littleton Tailors','sport','Tailors','#23262b','#f2efe8','#f2efe8',svg((b[0]-6,b[1]-4,b[2]+12,104),P(d)+S(th,3)+f'<path fill-rule="evenodd" fill="currentColor" d="{needle}"/>'+P(t)))

# VAN DOORN LUGGAGE: a cabin case
case='M-40 -42h80a13 13 0 0 1 13 13v84a13 13 0 0 1 -13 13h-80a13 13 0 0 1 -13 -13v-84a13 13 0 0 1 13 -13z M-32 -24v74h7v-74z M-12 -24v74h7v-74z M5 -24v74h7v-74z M25 -24v74h7v-74z'
mk=f'<path fill-rule="evenodd" fill="currentColor" d="{case}"/>'+S('M-22 -44V-82H22V-44',8,'stroke-linejoin="round"')+P('M-42 70h20v10h-20zM22 70h20v10h-20z')
d,b,_=text('VAN DOORN','josefin-sans',600,112,86,28,11); t,tb=fit('LUGGAGE','josefin-sans',600,34,b,76,118)
ln=''.join(f'<rect x="{x:.0f}" y="62" width="94" height="3" fill="currentColor"/>' for x in (b[0],b[2]-94))
add('vandoorn','Van Doorn Luggage','sport','Luggage','#b4622b','#fff6ea','#fff6ea',svg((-57,-90,b[2]+4,84),mk+P(d)+P(t)+ln))

# AREVALO MINERAL WATER: a peak inside a drop
drop='M0 -92C30 -44 58 -14 58 22A58 58 0 0 1 -58 22C-58 -14 -30 -44 0 -92z'; defs=f'<clipPath id="avd"><path d="{drop}"/></clipPath>'
mk=S(drop,6)+f'<g clip-path="url(#avd)">{P("M-70 60L-22 -6L-4 16L20 -20L74 60V90H-70z")}</g>'
d,b,_=text('Arevalo','cormorant-garamond',700,165,84,36,1,st='italic'); t,tb=fit('NATURAL MINERAL WATER','jost',500,26,b,80,4)
add('arevalo','Arevalo Mineral Water','sport','Mineral water','#e9f5fb','#0a4a7d','#0a4a7d',svg((-62,-98,b[2]+6,88),mk+P(d)+P(t),defs))

# MANO AIRLINES: three feathers of a tail
mk=feather(0,-26,1)+feather(20,8,.82,.5)+feather(40,36,.64)
d,b,_=text('MANO','tenor-sans',400,134,166,22,18); t,tb=fit('AIRLINES','jost',500,38,b,78,3)
add('mano','Mano Airlines','sport','Airline','#0d2a5c','#ffffff','#f3b23c',svg((-4,-134,b[2]+6,86),mk+P(d)+P(t)))

# PRENTIĆ GYMWEAR: the accent is the mark
d,b,pos=text('PRENTIC','archivo',900,128,0,0,-3,9); cx_=(pos[6][0]+pos[6][1])/2+16; top=b[1]
ac=poly([(cx_-14,top-12),(cx_+16,top-48),(cx_+50,top-48),(cx_+12,top-12)])
t,tb=fit('GYMWEAR','archivo',700,36,b,58,96,9)
def rule(x,w_): return P(poly([(x+3,36),(x+w_+3,36),(x+w_,52),(x,52)]),A)
add('prentic','Prentić Gymwear','sport','Gymwear','#f4f4f1','#101010','#19a974',svg((b[0]-6,top-54,b[2]+6,66),P(d)+P(ac,A)+P(t)+rule(b[0],72)+rule(b[2]-80,72)))

# SYLDATK TOOLS: a nut on a spanner
hx=hexa(0,0,84,0); s_,sb,_=text('S','archivo',900,112,0,0,0,anchor='m'); s_,sb,_=text('S','archivo',900,112,0,-(sb[1]+sb[3])/2,0,anchor='m')
d,b,_=text('SYLDATK','archivo',900,118,106,30,-2); t,tb=fit('PRECISION TOOLS','archivo',700,34,b,76,2)
add('syldatk','Syldatk Tools','sport','Tools','#ffc60a','#141414','#141414',svg((-88,-76,b[2]+4,82),P(hx)+P(s_,'var(--bg,#ffc60a)')+P(d)+P(t)))

# BOZZON COFFEE: a cup with steam
cup='M-50 -8H34V20A34 34 0 0 1 0 54H-16A34 34 0 0 1 -50 20z'; mk=P(cup)+S('M34 0H42A17 17 0 0 1 42 34H32',8)+P('M-58 62H44v8H-58z')
st=S('M-26 -22c-11 -14 11 -20 0 -36M-4 -22c-11 -14 11 -20 0 -36M18 -22c-11 -14 11 -20 0 -36',6,'stroke-linecap="round"',A)
d,b,_=text('Bozzon','oleo-script',700,168,82,30,0); t,tb=fit('COFFEE ROASTERS','jost',600,30,b,76,4)
add('bozzon','Bozzon Coffee','sport','Coffee','#2b1710','#fbeedb','#e23b2e',svg((-62,b[1]-6,b[2]+4,84),mk+st+P(d)+P(t)))
L += [old['caldermere'],old['somnell']]
for l in L: l['name']=dict(biarro='Biarro Eyewear',slicks='Slicks Hair Wax',caldermere='Caldermere Private Bank',somnell='Somnell Mattresses').get(l['id'],l['name'])
import json; json.dump(L,open('logos.json','w'))
print(len(L))
