"""Shared course geometry. Game units are metres, X right, Y up the fairway."""
import math, json, pathlib
from math import sin, cos, pi, atan2, hypot
ROOT = pathlib.Path(__file__).resolve().parent
OUT = ROOT.parent.parent / "public" / "games" / "putt"

# A succession of short par 1–3 holes. Raised beds, bumpers and curbs collide.
def strip(w=2.35,l=4.48):
    return [(-w,-l),(w,-l),(w,l),(-w,l)]
def hole(title, par, tee, cup, shape=None, beds=(), bars=(), sand=(), deco=(), yaw=17, radius=.63, palette=0):
    return dict(title=title,par=par,tee=tee,cup=cup,shape=shape or strip(),beds=beds,bars=bars,sand=sand,deco=deco,yaw=yaw,radius=radius,palette=palette)
holes = [
    hole('Palm Bay',2,(-.04,-3.24),(.14,3.12),shape=strip(2.24),
        beds=[(-1.52,1.35,.68,'flora'),(1.62,-1.02,.66,'flora')],
        deco=[(-3.09,2.58,1.02,'palm'),(3.12,-3.36,.94,'beach'),(-1.10,4.98,.63,'flora'),(-2.86,-.38,.60,'flora')], yaw=19),
    hole('Roundabout',2,(-.6,-3.42),(.76,3.2),beds=[(-.05,.08,.91,'buoy'),(1.85,1.9,.5,'flora'),(-1.85,-2.1,.5,'flora')],
        deco=[(-3.34,2.65,1.11,'beach'),(3.46,-3.53,.90,'palm'),(-2.11,4.95,.53,'flora')],yaw=17,palette=1),
    hole('Dogleg',2,(1.42,-3.52),(-1.42,3.5),
        shape=[(.56,-4.55),(2.65,-4.55),(2.65,1.21),(-.56,1.21),(-.56,4.55),(-2.65,4.55),(-2.65,-1.20),(.56,-1.20)],
        beds=[(-2.15,-.70,.48,'flora'),(2.18,.73,.46,'flora')],
        deco=[(-3.52,2.14,1.02,'palm'),(.22,2.85,.82,'beach'),(-.11,-3.3,.72,'flora')],yaw=26,palette=2),
    hole('Twin Pines',3,(.84,-3.4),(-.74,3.56),
        beds=[(.12,1.52,.83,'flora'),(-.33,-1.4,.81,'flora')],
        bars=[(-2.09,.23,-1.42,.23,.22),(1.45,.3,2.16,.3,.21)],
        deco=[(-3.03,2.95,.82,'beach'),(3.41,-1.78,.84,'palm'),(-3.04,-.84,.65,'flora')],yaw=14,palette=3),
    hole('Lemon Twist',3,(-.8,-3.47),(.9,3.38),
        shape=strip(2.26),
        bars=[(-2.05,-1.47,.51,-1.47,.24),(-.44,1.52,2.05,1.52,.24)],
        deco=[(-3.09,2.58,1.01,'palm'),(3.08,-3.15,.92,'beach'),(2.8,-.64,.61,'flora')], yaw=18, palette=4),
    hole('Coral Club',3,(.02,-3.47),(.18,3.55),
        beds=[(.48,-1.98,.42,'buoy'),(-1.1,-.84,.54,'buoy'),(1.25,.52,.53,'buoy'),(-.49,1.72,.51,'buoy'),(-.04,.12,.41,'buoy')],
        deco=[(-3.14,2.48,.93,'beach'),(3.39,-2.99,.86,'palm'),(-3.02,-.78,.74,'flora')],yaw=19,palette=5),
    hole('Switchback',3,(1.75,-3.29),(-1.7,3.28),
        shape=[(-.3,-4.42),(2.86,-4.42),(2.86,1.24),(.11,1.24),(.11,4.45),(-2.87,4.45),(-2.87,-1.36),(-.3,-1.36)],
        bars=[(-.18,-1.12,1.56,-1.12,.21),(-1.48,1.07,.01,1.07,.21)],
        deco=[(-3.71,2.43,.94,'palm'),(.93,3.12,.91,'beach'),(-1.07,-3.44,.78,'flora')], yaw=30,palette=0),
    hole('Lighthouse',3,(-1.18,-3.43),(1.12,3.43),
        bars=[(-2.22,-1.74,-.22,-2.27,.19),(.22,2.26,2.22,1.7,.19)],
        beds=[(0,0,.87,'tower')],deco=[(-3.19,2.66,.98,'palm'),(3.16,-2.84,.93,'beach')],yaw=15,palette=1),
    hole('Sunset Bend',3,(.76,-3.49),(-.96,3.51),
        shape=[(-1.66,-4.58),(2.68,-4.58),(2.68,.9),(1.65,.9),(1.65,4.58),(-2.52,4.58),(-2.52,-.84),(-1.66,-.84)],
        beds=[(-.67,-2.03,.59,'flora'),(1.64,-1.93,.45,'buoy'),(.62,1.75,.69,'flora'),(-1.89,1.7,.49,'buoy')],
        bars=[(-.95,.24,.95,-.24,.22)],
        deco=[(-3.35,3.32,.91,'beach'),(3.75,-3.31,.94,'palm'),(2.18,2.14,.58,'flora'),(-2.17,-2.38,.57,'flora')],yaw=22,palette=4)
]
def polygon(poly,radius):
    pts=[]
    for i,(px,py) in enumerate(poly):
        ax,ay=poly[i-1];bx,by=poly[(i+1)%len(poly)]
        va=complex(ax-px,ay-py)
        vb=complex(bx-px,by-py)
        # Orthogonal path. A turn shorter than twice the radius gets a smaller fillet.
        r=min(abs(va)*.49,abs(vb)*.49,radius)
        ua,ub=va/abs(va), vb/abs(vb)
        center=complex(px,py)+r*(ua+ub)
        for j in range(10):
            a=pi*.5*j/9
            p=center-r*(ub*cos(a)+ua*sin(a))
            n=ub*cos(a)+ua*sin(a)
            turn=(ua.conjugate()*ub).imag
            pts.append((p.real,p.imag,n.real*(1 if turn<0 else -1),n.imag*(1 if turn<0 else -1),r,turn<0))
    return pts

def build_data():
    out=[]
    for h in holes:
        poly=polygon(h['shape'],h['radius'])
        yaw=h['yaw']*pi/180
        e=59*pi/180
        t=sin(yaw); c=cos(yaw)
        p=[(x*c+y*t, (x*t-y*c)*sin(e)) for x,y,*_ in poly]
        xmin,xmax = min(x for x,y in p)-.47, max(x for x,y in p)+.47
        ymin,ymax = min(y for x,y in p)-.52, max(y for x,y in p)+.84
        cx=(xmin+xmax)*.5;cy=(ymin+ymax)*.5
        width=max(xmax-xmin+.42,(ymax-ymin+.38)/1.24)*1.15
        height=width*1.32
        camera=dict(t=t,c=c,k=sin(e),z=cos(e),x=cx,y=cy,w=width,h=height)
        out.append({**{k:v for k,v in h.items() if k not in ['shape','deco','radius','palette','yaw']},
                    'poly':[[round(x,4),round(y,4)] for x,y,*_ in poly], 'camera':{k:round(v,7) for k,v in camera.items()}})
    return out
data=build_data()
if __name__ == '__main__':
    (OUT/'courses.js').write_text('// Collision outlines and orthographic projections for the nine islands.\nconst COURSES = '+json.dumps(data,separators=(',',':'))+';\n',encoding='utf-8')
    for h,desc in zip(holes,data):
        print(h['title'], desc['camera'])
