# Dresses the driver for every team: the suit from their own skins where they made one, else one painted in their colours.
from dress import *; from suitpaint import suit; import sys,json; from glob import glob
O=sys.argv[1]; POSE_=sys.argv[2]; os.makedirs(O,exist_ok=True); only=sys.argv[3:]; K=Kit('hq_'+POSE_); R='./'; A=R+'src/assets/logos/'; col=json.load(open(R+'src/data/season5.json'))['teamColors']; man=json.load(open(R+'src/data/logos.json'))
U='/mnt/user-data/uploads/'; L1=U+'rss_formula_rss_3_v6_2026/skins/'; L2=U+'rss_formula_rss_4_2024/skins/'; AFO=R+'public/afologo.png'
rgb_=lambda h:np.array([int(h[i:i+2],16)/255 for i in(1,3,5)])
def L(c): v=lin(rgb_(c)); return .2126*v[0]+.7152*v[1]+.0722*v[2]
def rim(c): # dark colours still need a light you can see
    v=rgb_(c); k=max(v.max(),1e-3); v=v*max(1,.62/k) if k<.62 else v; v=np.clip(v,0,1); return '#%02x%02x%02x'%tuple((v*255).astype(int))
slug=lambda s:''.join(c if c.isalnum() else '-' for c in s.lower()).strip('-').replace('--','-')
OWN={'Vega Sport GP':(L1+'VGS_DT38/2016_Suit_DIFF.dds',L2+'VGSDDA_YK92/2016_Gloves_diff.dds'),'VSDDA':(L2+'VGSDDA_YK92/2016_Suit_diff.dds',L2+'VGSDDA_YK92/2016_Gloves_diff.dds'),'KV Group':(L1+'KV_90_PST/2016_Suit_DIFF.dds',L1+'KV_90_PST/2016_Gloves_DIFF.dds'),
 'Maryland Simsport':(L1+'MSS_P.Prentic_14/2016_suit_DIFF.dds',L1+'MSS_P.Prentic_14/2016_Gloves_DIFF.dds'),'Kuiper-Darkstar Racing':(L1+'Jacob_KDR_AFO/2016_Suit_diff.dds',L1+'Jacob_KDR_AFO/2016_Gloves_diff.dds'),'Aeron Maserati CF':(L1+'AERON_ELIOT2/2016_suit_diff.dds',L1+'AERON_ELIOT2/2016_gloves_diff.dds'),
 '888 Vauxhall':(L1+'triple8_AngelArevalo_8/2016_Suit_DIFF.dds',None),'Mantis GP':(L2+'Mantis_AFO_21/2016_Suit_DIFF.dds',L2+'Mantis_AFO_21/2016_Gloves_DIFF.dds'),'Clark 7 Motorsport':(L2+'ROKiT CLARK7 MOTORSPORT - 22/2016_Suit_DIFF.dds',L2+'ROKiT CLARK7 MOTORSPORT - 22/2016_Gloves_DIFF.dds'),
 'Prenticality':(L2+'PRENTICALITY - David Xiong/2016_Suit_DIFF.dds',L2+'PRENTICALITY - David Xiong/2016_Gloves_DIFF.dds'),'Inforward Racing':(L2+'1_Inforward_Racing_Jaap/2016_Suit_diff.dds',L2+'1_Inforward_Racing_Jaap/2016_Gloves_diff.dds')}
GL={'Camber Powerhouse':L1+'Camber - Dunk - 11/2016_Gloves_diff.dds','Manthex':L1+'S5_ManthexEsports_37/2016_Gloves_DIFF.dds'}
SHORT={'Camber Powerhouse':'Camber','Banked GP':'Banked','FOX eSports':'FOX','Insideways Racing':'Insideways','Redline Motorsports':'Redline','Mandelbaum Motorsport':'Mandelbaum','Northstar Racing':'Northstar','Redwing Racing':'Redwing','SKY CLAN eSPORTS':'SKY CLAN'}
def paint(n,*a): # the same paint job for every pose
    f=f'painted/{n}.png'; os.makedirs('painted',exist_ok=True)
    if not os.path.exists(f): suit(*a,f)
    return f
dark=L2+'08_carbon/2016_Gloves_diff.dds'; 
def save(im,n): f=f'{O}/{n}-{POSE_}.webp'; im.save(f,quality=80,alpha_quality=85,method=5); print(n,os.path.getsize(f)//1024,flush=True)
def clean(f): # KV's suit still has the name of a driver who left on the belt
    if 'KV_90_PST' not in f: return f
    o='painted/kv-suit.png'; os.makedirs('painted',exist_ok=True); i=Image.open(f).convert('RGB'); i.paste(i.getpixel((900,720)),(643,704,834,738)); i.save(o); return o
for t,c in col.items():
    n='team-'+slug(t)
    if only and n not in only: continue
    if t in OWN: s,g=OWN[t]; save(K.dress(tex(clean(s)),tex(g or dark),rim(c)),n)
    else: save(K.dress(tex(paint(n,c,'ink' if L(c)>.32 else 'white',A+man[t]['file'],man[t].get('colour'),SHORT.get(t,t),AFO)),tex(GL.get(t,dark)),rim(c)),n)
for n,s,g,c in(('frederick-nicholls',L1+'SKY CLAN BMW - FREDERICK/2016_suit_diff.dds',L1+'SKY CLAN BMW - FREDERICK/2016_Gloves_DIFF.dds','#065ef6'),('mason-clark',L1+'SKY CLAN BMW - MASON/2016_suit_diff.dds',L1+'SKY CLAN BMW - FREDERICK/2016_Gloves_DIFF.dds','#065ef6')):
    if not only or n in only: save(K.dress(tex(s),tex(g),c),n)
for n,c in(('afo-l1','#ff0000'),('afo-l2','#00ffb7')):
    if not only or n in only: save(K.dress(tex(paint(n,c if n=='afo-l1' else '#00c990','white' if n=='afo-l1' else 'ink',AFO,None,'AFO',AFO)),tex(dark),c),n)
