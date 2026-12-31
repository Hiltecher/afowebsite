import json,numpy as np,math
def cam(L,az=35,el=9,fov=18,w=1600,h=760):
    D=f'web/{L}/idx.npz'; P=np.load(D)['p'].astype(float); lo,hi=P.min(0),P.max(0); mid=(lo+hi)/2; Q=P[::9]
    a,e=math.radians(az),math.radians(el); d=np.array([math.sin(a)*math.cos(e),math.sin(e),math.cos(a)*math.cos(e)]); rt=np.array([math.cos(a),0,-math.sin(a)]); up=np.cross(d,rt); t=math.tan(math.radians(fov/2)); A=w/h; look=mid.copy(); far=14
    for n in range(12):
        c=look+d*far; v=Q-c; z=-(v@d); x=(v@rt)/z/t/A; y=(v@up)/z/t; x0,x1,y0,y1=x.min(),x.max(),y.min(),y.max(); look=look+rt*((x0+x1)/2*far*t*A)+up*(((y0+y1)/2-.02)*far*t); far=max(4.2,far*(1+.8*(max((x1-x0)/2,(y1-y0)/2)/.94-1)))
    c=look+d*far; return dict(cam=c,far=far,look=look,floor=lo[1],mid=mid,x=(x0,x1),y=(y0,y1))
if __name__=='__main__':
    for L in('l1','l2'): print(L,cam(L))
