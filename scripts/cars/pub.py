# out/<car>/<view>.webp (drawn big) -> the site's sizes, transparent
import os; from PIL import Image
S={'left':(1200,82),'right':(1200,82),'side':(1200,82),'front':(1000,80),'rear':(1200,80),'top':(420,84),'low':(1500,80)}
D='/home/claude/wt-cars/public/cars'; n=0
for c in os.listdir('out'):
    for v,(w,q) in S.items():
        if 'special' in c and v not in ('right','top','low'): continue
        a=f'out/{c}/{v}.webp'; b=f'{D}/{c}/{v}.webp'
        if not os.path.exists(a) or os.path.exists(b) and os.path.getmtime(b)>os.path.getmtime(a): continue
        i=Image.open(a).convert('RGBA'); os.makedirs(f'{D}/{c}',exist_ok=True); i.resize((w,round(i.height*w/i.width)),Image.LANCZOS).save(b,quality=q,method=5); n+=i.width
print(sum(os.path.getsize(os.path.join(r,f)) for r,_,fs in os.walk(D) for f in fs)/1e6,'MB')
