import math,glob,os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
C={}
def font(n,w=400,st='normal',sub='latin'):
    k=(n,w,st,sub)
    if k not in C: C[k]=TTFont(f'node_modules/@fontsource/{n}/files/{n}-{sub}-{w}-{st}.woff2')
    return C[k]
def text(s,n,w=400,size=100,x=0,y=0,track=0,skew=0,st='normal',sx=1,anchor='l',each=None,kern=None):
    """Outlines. y is the baseline. Returns (path d, x0, x1, ytop, ybottom)."""
    f=font(n,w,st); cm=f.getBestCmap(); gs=f.getGlyphSet(); u=f['head'].unitsPerEm; k=size/u
    adv=[]; 
    for c in s:
        ff,kk=f,k
        g=cm.get(ord(c))
        if g is None:
            ff=font(n,w,st,'latin-ext'); g=ff.getBestCmap()[ord(c)]
        adv.append((ff,g,ff['hmtx'][g][0]*k*sx))
    kern=kern or {}
    W=sum(a for _,_,a in adv)+track*(len(s)-1)+sum(kern.values())
    X=x-(W/2 if anchor=='m' else W if anchor=='r' else 0)
    d=[]; b=[1e9,1e9,-1e9,-1e9]; pos=[]
    for i,(ff,g,a) in enumerate(adv):
        gs=ff.getGlyphSet(); dx,dy,sc=(each(i) if each else (0,0,1))
        t=(k*sx*sc,0,math.tan(math.radians(skew))*k*sc,-k*sc,X+dx,y+dy)
        p=SVGPathPen(gs,ntos=lambda v:f'{v:.1f}'.rstrip('0').rstrip('.')); gs[g].draw(TransformPen(p,t)); d.append(p.getCommands())
        bp=BoundsPen(gs); gs[g].draw(TransformPen(bp,t))
        if bp.bounds: b=[min(b[0],bp.bounds[0]),min(b[1],bp.bounds[1]),max(b[2],bp.bounds[2]),max(b[3],bp.bounds[3])]
        pos.append((X,X+a)); X+=a+track+kern.get(i,0)
    return ' '.join(d),b,pos
P=lambda d,fill='currentColor',extra='':f'<path d="{d}" fill="{fill}"{(" "+extra) if extra else ""}/>'
S=lambda d,w,extra='',c='currentColor':f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" {extra}/>'
def pt(cx,cy,r,a): a=math.radians(a); return cx+r*math.cos(a),cy+r*math.sin(a)
def poly(pts): return 'M'+'L'.join(f'{x:.1f} {y:.1f}' for x,y in pts)+'z'
def hexa(cx,cy,r,rot=-90): return poly([pt(cx,cy,r,rot+60*i) for i in range(6)])
def svg(box,body,defs=''): x0,y0,x1,y1=box; return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:.0f} {y0:.0f} {x1-x0:.0f} {y1-y0:.0f}">{("<defs>"+defs+"</defs>") if defs else ""}{body}</svg>'
