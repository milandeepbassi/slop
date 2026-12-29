"""Offline bake of tiny golf dioramas. Everything is modeled with procedural geometry."""
import sys, pathlib, random, math, os
ROOT=pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from course import *
import bpy
from mathutils import Vector, Euler
from math import sin,cos,pi,tau,sqrt
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
prefs=bpy.context.preferences.addons['cycles'].preferences
try:
    prefs.compute_device_type='OPTIX'
    prefs.get_devices()
    for d in prefs.devices: d.use=(d.type=='OPTIX')
    sc.cycles.device='GPU'
except: sc.cycles.device='CPU'
sc.cycles.samples=int(os.getenv('GOLF_SAMPLES', '20'))
sc.cycles.max_bounces=5
sc.cycles.diffuse_bounces=3
sc.cycles.glossy_bounces=2
sc.cycles.use_denoising=True
sc.render.resolution_x=int(os.getenv('GOLF_WIDTH','1000'))
sc.render.resolution_y=round(sc.render.resolution_x*1.32)
sc.render.resolution_percentage=100
sc.render.film_transparent=True
sc.render.image_settings.file_format='WEBP'
sc.render.image_settings.color_mode='RGBA'
sc.render.image_settings.quality=89
sc.render.threads_mode='FIXED'
sc.render.threads=4
sc.view_settings.view_transform='Khronos PBR Neutral'
sc.view_settings.exposure=-.74
sc.world=bpy.data.worlds.new('Caribbean morning')
sc.world.use_nodes=True
sky=sc.world.node_tree.nodes['Background']
sky.inputs[0].default_value=(.6,.84,1.0,1)
sky.inputs[1].default_value=.79

def rgba(hex):
    return tuple((int(hex[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
mats={}
def material(name,hex=None,rough=.51):
    if name in mats: return mats[name]
    m=bpy.data.materials.new(name)
    m.use_nodes=True; p=m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value=rgba(hex or name)
    p.inputs['Roughness'].default_value=rough
    p.inputs['Specular IOR Level'].default_value=.31
    mats[name]=m
    return m

def turf(a,b):
    m=material('grass'+a+b,a,.87)
    n=m.node_tree.nodes; L=m.node_tree.links
    p=n['Principled BSDF']
    v=n.new('ShaderNodeTexCoord')
    sep=n.new('ShaderNodeSeparateXYZ')
    L.new(v.outputs['Generated'],sep.inputs[0])
    def math(op,a,b=0):
        nd=n.new('ShaderNodeMath');nd.operation=op
        L.new(a,nd.inputs[0])
        if isinstance(b,(int,float)):nd.inputs[1].default_value=b
        else:L.new(b,nd.inputs[1])
        return nd.outputs[0]
    freq=math('MULTIPLY',sep.outputs['Y'],10.0)
    bands=math('LESS_THAN',math('FRACT',freq),.5)
    noise=n.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value=220
    noise.inputs['Detail'].default_value=3.2
    L.new(v.outputs['Generated'],noise.inputs[0])
    noisy=math('MULTIPLY',math('SUBTRACT',noise.outputs['Fac'],.5),1.8)
    mix=n.new('ShaderNodeMixRGB')
    mix.inputs[1].default_value=rgba(a)
    mix.inputs[2].default_value=rgba(b)
    L.new(math('ADD',bands,noisy),mix.inputs[0])
    L.new(mix.outputs[0],p.inputs[0])
    bump=n.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value=.17
    bump.inputs['Distance'].default_value=.006
    L.new(noise.outputs['Fac'],bump.inputs['Height'])
    L.new(bump.outputs[0],p.inputs['Normal'])
    return m

def obj(name,data,pt=(0,0,0)):
    o=bpy.data.objects.new(name,data);sc.collection.objects.link(o)
    o.location=pt
    return o

def mesh(name,verts,faces,color,bevel=0,smooth=True,pt=(0,0,0),rotation=(0,0,0)):
    m=bpy.data.meshes.new(name)
    m.from_pydata(verts,[],faces)
    m.update()
    if smooth:
        for f in m.polygons:f.use_smooth=True
    o=obj(name,m,pt)
    o.rotation_euler=rotation
    m.materials.append(material(color) if isinstance(color,str) else color)
    if bevel:
        bev=o.modifiers.new('Soft corner','BEVEL')
        bev.width=bevel;bev.segments=4;bev.limit_method='ANGLE';bev.angle_limit=.51
        bev.use_clamp_overlap=False
        wn=o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
        wn.keep_sharp=True;wn.weight=70
    return o

def extrude(name,points,z,height,color,bev=.035):
    n=len(points)
    verts=[(x,y,z+v) for v in [0,height] for x,y in points]
    faces=[tuple(reversed(range(n))),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    return mesh(name,verts,faces,color,bev)
    
def rail(name,points,z,height,width,color,bev=.04):
    verts=[]
    for x,y,nx,ny,r,convex in points:
        for d,dz in [(width,0),(width,height),(0,height),(0,0)]: # front-bottom, front-top, back-top, back-bottom
            verts.append((x-d*nx,y-d*ny,z+dz))
    n=len(points)*4
    faces=[]
    for i in range(0,n,4):
        for j in range(4):
            k=(j+1)%4
            faces.append((i+j,(i+4)%n+j,(i+4)%n+k,i+k))
    return mesh(name,verts,faces,color,bev)
def cylinder(pt,radius,height,color,bev=.035,r2=None,rot=(0,0,0),sides=40):
    if r2==None:r2=radius
    verts=[]
    for r,z in [(radius,-height/2),(r2,height/2)]:
        for j in range(sides):
            a=tau*j/sides
            verts.append((r*cos(a),r*sin(a),z))
    faces=[tuple(reversed(range(sides))),tuple(range(sides,sides*2))]
    for i in range(sides):
        j=(i+1)%sides
        faces.append((i,j,j+sides,i+sides))
    return mesh('Lathe',verts,faces,color,bev,pt=pt,rotation=rot)
def rod(a,b,r,color,r2=None):
    axis=Vector(b)-Vector(a)
    return cylinder((Vector(a)+Vector(b))/2,r,axis.length,color,min(r*.2,.013),r2,axis.to_track_quat('Z','Y').to_euler(),16)
def ball(pt,r,color,rot=(0,0,0),sides=18):
    if type(r) in (int,float): r=(r,r,r)
    seg=sides//2
    verts=[(0,0,-r[2])]
    for row in range(1,seg):
        a=pi*(row/seg-.5)
        for i in range(sides):
            t=i*tau/sides
            verts.append((r[0]*cos(a)*cos(t),r[1]*cos(a)*sin(t),r[2]*sin(a)))
    verts.append((0,0,r[2]))
    faces=[(0,(i+1)%sides+1,i+1) for i in range(sides)]
    for row in range(seg-2):
        for i in range(sides):
            p=1+row*sides+i;q=1+row*sides+(i+1)%sides
            faces.append((p,q,q+sides,p+sides))
    n=1+sides*(seg-2)
    faces += [(n+i,n+(i+1)%sides,len(verts)-1) for i in range(sides)]
    return mesh('Dollop',verts,faces,color,pt=pt,rotation=rot)
def capsule(a,b,r,z,h,c,bev):
    pts=[]
    t0=atan2(b[1]-a[1],b[0]-a[0])
    for j,(x,y) in enumerate([b,a]):
        for i in range(21):
            t=t0+pi*(j+i/20-.5)
            pts.append((x+r*cos(t),y+r*sin(t)))
    return extrude('Bumper',pts,z,h,c,bev)
    
white='FFFAE5';coral='FF3C31';mint='20D886';candy='FF808E';sun='FFB003';navy='073B51';sand='FFD68B'
def flower(x,y,z,r,color):
    for i in range(5):
        a=i*tau/5
        ball((x+cos(a)*r*.58,y+sin(a)*r*.58,z),(.63*r,.41*r,.3*r),color,(0,-.14,a),10)
    ball((x,y,z+.034),(.43*r,.43*r,.4*r),sun,sides=10)
    
def tiny_bush(x,y,z,r):
    for t in range(6):
        a=t*tau/6+random.uniform(0,.3)
        c=random.choice(['278832','57C112','02B872','00A557','57D64A'])
        ball((x+r*.36*cos(a),y+r*.36*sin(a),z+r*.36),(r*.65,r*.26,r*.23),c,(.16,-.68,a),12)
    ball((x,y,z+r*.6),(r*.34,r*.34,r*.5),'95D637',sides=12)
def blooms(x,y,z,r):
    for j in range(5):
        a=j*tau/5
        u=r*.37*cos(a);v=r*.37*sin(a)
        ball((x+u,y+v,z+r*.085),(r*.47,r*.42,r*.36),['219833','66BC22','389919','099B63','93D91C'][j],sides=16)
        if j%2==0: flower(x+u*1.25,y+v*1.25,z+r*.405,.25*r,[coral,candy,white,white,coral][j])
    tiny_bush(x,y,z+r*.105,r*.5)
    
def palm(x,y,z,r):
    # Tailored fronds with a central crease, drooping tips and pinched side lobes.
    def stem(p):
        return (x+r*(.07*sin(pi*p)-.14*p),y+r*.37*p,z+r*(.08+1.42*p))
    for j in range(6): rod(stem(j/6),stem((j+1)/6),r*(.165-.012*j),'D67E31' if j%2 else 'F5A544',r*(.195-.014*j))
    xx,yy,zz=stem(1)
    for j in range(10):
        a=tau*j/7 if j<7 else tau*(j-6.68)/3
        l=r*(1.33+.22*sin(j*1.3)) if j<7 else r*.84
        d=r*(.58 if j<7 else .035); lift=r*(.32 if j<7 else .45)
        verts=[];faces=[]
        for k in range(19):
            p=k/18;u=sin(p*pi)
            h=l*p
            for b in range(-1,2):
                v=b*(u**.72+.015)*.31*r
                if (k==10 or k==14) and b==1 or k==12 and b==-1: v*=.64
                verts.append((xx+cos(a)*h-sin(a)*v,yy+sin(a)*h+cos(a)*v,zz+lift*(1-(1-p*1.6)**2)-d*p**3-.35*abs(v)))
            if k<18:
                for b in range(2):
                    i=3*k+b
                    faces.append((i,i+3,i+4,i+1))
        o=mesh('Palm frond',verts,faces,['6BC50B','26C931','4DBF11','A3CF09','15AA40','1C9620','80D317','8BD519','B4E121','77D131'][j])
        mod=o.modifiers.new('Plump','SOLIDIFY');mod.thickness=.065
        mod=o.modifiers.new('Edges','BEVEL');mod.width=.02;mod.segments=2
    for i in range(3):
        a=tau*i/3
        ball((xx+.15*r*cos(a),yy+.15*r*sin(a),zz-.13*r),.15*r,'B35515')
    blooms(x-.33*r,y-.38*r,z,r*.56)
    tiny_bush(x+.34*r,y-.24*r,z,r*.39)
def parasol(x,y,z,r):
    rod((x,y,z),(x,y,z+1.19*r),r*.055,white)
    for i in range(10):
        v=[];f=[]
        for k in range(5):
            rad=r*(.03+.21*k)
            for j in range(7):
                a=(i+j/6)*tau/10
                v.append((x+rad*cos(a),y+rad*sin(a),z+r*(1.22-.048*k-.012*k*k+.06*sin(pi*j/6))))
            if k:
                for j in range(6):
                    n=(k-1)*7+j;f.append((n,n+7,n+8,n+1))
        o=mesh('Canopy',v,f,white if i%2==0 else coral)
        mod=o.modifiers.new('Trim','SOLIDIFY');mod.thickness=.045
        mod=o.modifiers.new('Rolled edges','BEVEL');mod.width=.018;mod.segments=3
    ball((x,y,z+1.26*r),r*.09,sun)
    for j in range(4):
        a=4.05+j*.49
        ball((x+cos(a)*.78*r,y+sin(a)*.78*r,z+.06*r),(.2*r,.16*r,.12*r),['F5F0D1','FFC74E','D47E49','FFF4D6'][j],sides=12)
    tiny_bush(x+.54*r,y-.49*r,z,.37*r)
def lighthouse(x,y,z,r):
    for i in range(4):
        cylinder((x,y,z+(.15+.3*i)*r),r*(.64-i*.068),.3*r,coral if i%2 else white,.025,r2=r*(.57-i*.068))
    cylinder((x,y,z+1.24*r),.52*r,.15*r,navy)
    cylinder((x,y,z+1.43*r),.33*r,.35*r,'FFF151')
    for j in range(6):
        a=tau*j/6
        cylinder((x+.325*r*cos(a),y+.325*r*sin(a),z+1.43*r),.032,.48*r,navy,.008)
    cylinder((x,y,z+1.76*r),.54*r,.35*r,coral,.025,r2=.095*r)
    ball((x,y,z+2*r),r*.11,navy)
    
def ring(x,y,z,r,c):
    cylinder((x,y,z+.03),r,.16,c,.038)
    cylinder((x,y,z+.1),r*.86,.064,white,.018)
    cylinder((x,y,z+.15),r*.73,.13,c,.041)
    cylinder((x,y,z+.24),r*.48,.095,white,.03)
    ball((x,y,z+.27),(r*.35,r*.35,r*.2),c)
def outer(x,y,r,kind):
    cylinder((x,y,-.567),r*1.05,.42,'DB8640',.12,r2=r*1.09)
    cylinder((x,y,-.374),r*1.07,.41,'FFD992',.135)
    top=-.17
    if kind=='palm':palm(x,y,top,r)
    elif kind=='beach':parasol(x,y,top,r)
    else:blooms(x,y,top,r)
    
def model(index):
    h=holes[index]; d=data[index]
    random.seed(58+index)
    # Every island has a different palette and land features.
    palettes=[
      ('86E735','67D638','14B68B','0EA76E'),
      ('6EE034','4ECC44','F6832D','DC573E'),
      ('8FE82E','72CE17','23BFC8','21A29C'),
      ('5EED66','44D641','FA5773','C92367'),
      ('A9EA29','86DA30','FFAA00','F77423'),
      ('6DEB34','46D531','FF6162','CF344C')]
    a,b,c1,c2=palettes[h['palette']%len(palettes)]
    poly=polygon(h['shape'],h['radius'])
    def proj(off):
        return [(x-off*nx,y-off*ny) for x,y,nx,ny,r,convex in poly]
    extrude('Golden base',proj(.24),-1.02,.75,'FFAB38',.105)
    extrude('Sugar trim',proj(.295),-.54,.27,'FFF4D5',.073)
    extrude('Forest valance',proj(.287),-.39,.285,c2,.065)
    extrude('Turf',proj(.09),-.215,.215,turf(a,b),.023)
    rail('Curb',poly,-.145,.353,.273,white,.055)
    for x,y,r,kind in h['deco']:outer(x,y,r,kind)
    for x,y,r,kind in h['beds']:
        if kind=='buoy':
            ring(x,y,.015,r,coral if index%2 else sun)
        else:
            cylinder((x,y,.075),r,.22,white,.046)
            cylinder((x,y,.18),r*.875,.07,c2,.022)
            if kind=='tower':lighthouse(x,y,.205,r)
            else:blooms(x,y,.2,r)
    for x,y,u,v,r in h['bars']:
        capsule((x,y),(u,v),r,0,.255,c2,.045)
        capsule((x,y),(u,v),r*.87,.214,.112,white,.029)
        for j in range(7):
            t=j/6
            cylinder((x+(u-x)*t,y+(v-y)*t,.331),r*.32,.014,coral if j%2 else sun,.005,sides=16)
    # Pin is animated in the game; the cup itself has a recessed, shaded rim.
    x,y=h['cup']
    cylinder((x,y,.003),.352,.015,'388D25',.005)
    cylinder((x,y,.011),.314,.013,'E9FFAB',.002)
    cylinder((x,y,.016),.288,.012,'153D33',.002)
    cylinder((x,y-.014,.022),.258,.008,'092534',.002)
    # sunlit environment
    sunlit=bpy.data.lights.new('Sun','SUN')
    sunlit.energy=4.6;sunlit.color=(1,.91,.73)
    sunlit.angle=.20
    light=obj('Sun',sunlit,(-6,1,8))
    light.rotation_euler=Vector((.68,-.38,-1)).to_track_quat('-Z','Y').to_euler()
    softbox=bpy.data.lights.new('Bounce','AREA')
    softbox.energy=150;softbox.color=(.66,.86,1);softbox.shape='DISK';softbox.size=8
    fill=obj('Bounce',softbox,(0,-5,6));fill.rotation_euler=Vector((0,4,-6)).to_track_quat('-Z','Y').to_euler()
    cam=d['camera']
    camera=bpy.data.cameras.new('Isometric camera');camera.type='ORTHO';camera.ortho_scale=cam['h']
    aim=Vector((cam['t']*cam['z'],-cam['c']*cam['z'],cam['k']))
    center=Vector((cam['c']*cam['x']+cam['t']*cam['y']/cam['k'],cam['t']*cam['x']-cam['c']*cam['y']/cam['k'],0))
    eye=obj('Camera',camera,center+aim*25)
    eye.rotation_euler=(-aim).to_track_quat('-Z','Y').to_euler();sc.camera=eye
    print('Baking',index,h['title'],'with',len(sc.objects),'objects',flush=True)
    if index==-1:
        for o in list(sc.objects):
            if o.type=='MESH':bpy.data.objects.remove(o,do_unlink=True)
        camera.ortho_scale=2.32
        aim=Vector((1,-1,1.85)).normalized()
        eye.location=Vector((0,0,.39))+aim*12
        eye.rotation_euler=(-aim).to_track_quat('-Z','Y').to_euler()
        sc.render.resolution_x=220
        sc.render.resolution_y=220
        # A friendly rubber duck drifting through the shallows.
        ball((0,.13,.18),(.65,.81,.53),'FFD31C',sides=36)
        ball((0,-.414,.782),(.50,.50,.48),'FFDB12',sides=36)
        ball((0,.78,.372),(.265,.38,.195),'FFCF1A',rot=(.62,0,0),sides=28)
        for side in [-1,1]:
            ball((side*.56,.17,.28),(.18,.49,.24),'FFE121',rot=(.15,0,0),sides=28)
            ball((side*.315,-.805,.877),(.071,.061,.094),'073243',sides=24)
            ball((side*.315,-.846,.92),.022,white)
            ball((side*.384,-.719,.727),(.072,.053,.044),'FF8C24',sides=20)
        ball((0,-.933,.696),(.264,.213,.086),'EE660D',sides=32)
        ball((0,-.922,.756),(.244,.234,.098),'FF9321',sides=32)
        ball((.015,-.195,1.195),(.093,.127,.213),'FFD31A',rot=(-.72,0,0),sides=24)
        sc.render.filepath=str(OUT/'duck.webp')
        bpy.ops.render.render(write_still=True)
    else:
        sc.render.filepath=str(OUT/f'{index+1}.webp')
        bpy.ops.render.render(write_still=True)
    for o in list(sc.objects):bpy.data.objects.remove(o,do_unlink=True)
    for m in list(bpy.data.meshes):bpy.data.meshes.remove(m)
for i in sys.argv[sys.argv.index('--')+1:]:
    model(int(i)-1)
