"""Blender background bake. After -- pass the game GLB and output .bin path.

Use packed vertex order and glTF coordinates, converted to mm. The red channel
measures local contact visibility. Green measures access to the sky through
the clear canopy, including two diffuse bounces. The remaining channels hold
indirect light and its red/blue bias. Per-vertex RG holds sky and indirect.
"""
import sys, math, json, re, struct, gzip, time, hashlib
from pathlib import Path
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

src, dst = map(Path,sys.argv[sys.argv.index('--')+1:])
raw=src.read_bytes()
length=struct.unpack_from('<I',raw,12)[0]
g=json.loads(raw[20:20+length])
nodes=g['nodes']
parents={j:i for i,n in enumerate(nodes) for j in n.get('children',[])}
def matrix(i):
    n=nodes[i]
    x,y,z,w=n.get('rotation',(0,0,0,1))
    m=Matrix.LocRotScale(Vector(n.get('translation',(0,0,0))),Quaternion((w,x,y,z)),Vector(n.get('scale',(1,1,1))))
    return matrix(parents[i]) @ m if i in parents else m
def data(i,n):
    a=g['accessors'][i]
    b=g['bufferViews'][a['bufferView']]
    assert 'byteStride' not in b
    return np.frombuffer(raw,dtype={5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1'}[a['componentType']],
        count=n*a['count'],offset=28+length+b.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n)
def unit(x):
    return x/max(1e-9,x.length)
moving=re.compile(r'^(Airspeed hand|Variometer hand|Toggle lever|CU34 throttle|Valve (switch|tip)|Selector (grip|pointer)|Gear (lever|slider)|Recline (pull|link)|Adjustment (knob|lever)|Yellow release|Tow rod|Flap (handgrip|lever)|Airbrake handle|Trim (knob|paddle)|Green trim|Brake elbow|White index|Joystick|Emergency stop|CU34 breaker tongue|Switch plate|Release bar)')
points=[];faces=[];receivers={};reflectance=[]
# Receiver tiles are independent to preserve the shadow under each raised lip.
# Rectangles in the 1280 x 1024 visibility atlas include a 2 mm guard band.
tiles={
 'Carbon instrument board':(0,0,2),
 'LX9070 fascia':(784,0,2),
 'lx9070':(784,368,2),
 'speed':(0,730,4),'mechanical':(252,730,4),'vario':(504,730,4),
 'ACD57 fascia':(1020,0,3),'acd57':(1020,200,4),
 'CU34 faceplate':(1020,375,2),'cu34-lcd':(1020,610,4)
}
for i,n in enumerate(nodes):
    if 'mesh' not in n:continue
    name=n['name']
    cabin=name.startswith('R2 ')
    if not cabin and not re.search('canopy|frame|sill|fuselage|coaming|sidewall',name,re.I):continue
    if name.startswith('R2 Glass |'):continue
    mat=matrix(i)
    rot=mat.to_3x3()
    for p in g['meshes'][n['mesh']]['primitives']:
        m=g['materials'][p['material']]
        if m.get('alphaMode')=='BLEND' or 'KHR_materials_transmission' in m.get('extensions',{}) or 'acrylic' in m['name'].lower():continue
        v=data(p['attributes']['POSITION'],3)
        verts=[(mat @ Vector(q))*1000 for q in v]
        if cabin:
            key=name[3:]
            # A multi-material mesh loads as one child per primitive.
            if len(g['meshes'][n['mesh']]['primitives'])>1:
                key+=' / '+m['name']
            normals=[unit(rot@Vector(q)) for q in data(p['attributes']['NORMAL'],3)]
            receivers[key]=(verts,normals,v)
            if moving.search(key) or m['name'].startswith('R2 | Print ') and key not in tiles:continue
        tris=data(p['indices'],1).astype('int32').reshape(-1,3)
        # Linear diffuse reflectance, averaged where base colour is textured.
        pbr=m.get('pbrMetallicRoughness',{})
        rgb=pbr.get('baseColorFactor',[1.,1.,1.,1.])[:3]
        if 'baseColorTexture' in pbr:
            rgb=(.091,.115,.142) if 'Upholstery' in name else (.043,.046,.051)
        diffuse=max(.04,1-pbr.get('metallicFactor',1))
        reflectance.extend([(min(.83,sum(rgb)/3)*diffuse,(rgb[0]-rgb[2])*diffuse)]*len(tris))
        faces.extend((tris+len(points)).tolist());points.extend(verts)
print('Occluders',len(faces),'triangles, receivers',len(receivers),flush=True)
tree=BVHTree.FromPolygons(points,faces,all_triangles=True)
ray=tree.ray_cast
def sphere(n):
    for i in range(n):
        a=i*2.39996323
        y=(i+.5)*2/n-1
        r=math.sqrt(1-y*y)
        yield Vector((math.cos(a)*r,y,math.sin(a)*r))
def hemisphere(normal,count=48):
    tangent=unit(normal.orthogonal());other=normal.cross(tangent)
    for j in range(count):
        a=j*2.39996323
        r=math.sqrt((j+.5)/count)
        d=normal*math.sqrt(1-r*r)+(tangent*math.cos(a)+other*math.sin(a))*r
        yield d,0.12+max(0,d.y)*1.5
# Cache Lambertian radiance at each hit triangle centre, separately for both
# sides of thin shells. A depth-two entry gathers daylight from the first
# reflector and radiance from one additional reflector. No direct sun baked.
from functools import lru_cache
@lru_cache(None)
def diffuse_at(index,reverse,depth):
    a,b,c=(points[i] for i in faces[index])
    normal=unit((b-a).cross(c-a))
    if reverse:normal.negate()
    origin=(a+b+c)/3+normal*.08
    sky=indirect=tint=0.
    for d,k in hemisphere(normal,12):
        _,n,i,_=ray(origin,d,1800.)
        if i is None:sky+=k
        elif depth>1:
            lum,bias=diffuse_at(i,n.dot(d)>0,depth-1)
            indirect+=lum;tint+=bias
    rho,bias=reflectance[index]
    flux=(sky+indirect)/12
    return rho*flux,bias*flux+rho*tint/12

def trace(origin,dirs,total):
    contact=light=indirect=tint=weight=0.
    for d,k,cosine in dirs:
        _,n,index,distance=ray(origin,d,1800.)
        weight+=cosine
        if index is None:light+=k
        else:
            if distance<42:contact+=(1-distance/42)**2
            lum,bias=diffuse_at(index,n.dot(d)>0,2)
            indirect+=cosine*lum;tint+=cosine*bias
    return 1-contact/len(dirs),light/total,indirect/weight,tint/weight
W,H=1280,1024
atlas=np.zeros((H,W,4),dtype='f4');atlas[:,:,:2]=1
meta={'version':2,'bounces':2,'format':'rgba16f+rg16unorm','size':[W,H],'source':hashlib.sha256(raw).hexdigest(),'planes':{},'vertices':{}}
t0=time.time()
normal=Vector((0,.157,-1)).normalized()
dirs=[(d,k,1.) for d,k in hemisphere(normal)];total=sum(k for d,k,c in dirs)
for key,(x,y,r) in tiles.items():
    verts,_,local=receivers[key]
    v=np.array(verts)
    depth=np.max(-v[:,2]+.157*(v[:,1]-610))
    lo=v[:,:2].min(axis=0)-2
    w,h=np.ceil((v[:,:2].max(axis=0)+2-lo)*r).astype(int)
    assert x+w<=W and y+h<=H
    origin=Vector((lo[0],lo[1],.157*(lo[1]-610)-depth))+normal*.12
    dx=Vector((1/r,0,0));dy=Vector((0,1/r,.157/r))
    tile=atlas[y:y+h,x:x+w]
    for j in range(h):
        row=origin+dy*(j+.5)
        for i in range(w):tile[j,i]=trace(row+dx*(i+.5),dirs,total)
    # Small separable reconstruction filter reduces finite sample noise.
    for axis in [0,1]:
        a=np.pad(tile,((1,1),(1,1),(0,0)),mode='edge')
        tile[:]=(.5*a+.25*np.roll(a,1,axis)+.25*np.roll(a,-1,axis))[1:-1,1:-1]
    meta['planes'][key]=[x,y,int(w),int(h),r,*[round(float(val),5) for val in (local[:,:2].min(axis=0)*1000-2)]]
    print(key,w,h,tile.mean(axis=(0,1)),round(time.time()-t0,2),flush=True)
samples=list(sphere(96));values=[]
for name,(verts,normals,local) in receivers.items():
    if name in tiles:continue
    meta['vertices'][name]=[len(values),len(verts)]
    for p,n in zip(verts,normals):
        weights=[(d,max(0,d.dot(n))*(.16+max(0,d.y)*1.5),d.dot(n)) for d in samples if d.dot(n)>.02]
        if not weights:values.append((.5,0));continue
        _,sky,bounce,_=trace(p+n*.28,weights,sum(k for d,k,c in weights))
        # Estimate the broad return from the open cockpit above the
        # sill. At the edges of nested thin shells a hemisphere launched
        # from the outside of the skin can otherwise see a sealed cavity.
        # Confine the correction to the trim. Leave contact and sky alone.
        if name.startswith(('Hood cheek','Sill return','Sill welt','Formed liner','Canopy lining / R2 | Lining underside')):
            height=min(1.,max(0.,(p.y-270.)/310.))
            opening=.32+.68*height
            # Slightly more reflected light toward the lower edge of
            # the cheek where it meets the sunlit face of the rail.
            if name.startswith('Hood cheek'):
                opening=1.-.72*min(1.,max(0.,(p.y-567.)/59.))
            floor=.128 if name.startswith(('Hood cheek','Sill welt')) else .083
            bounce=max(bounce,floor*opening*(1.-sky)**2)
        values.append((sky,bounce))
meta['samples']=len(values)
print('Diffuse cache',diffuse_at.cache_info(),'peak indirect',atlas[:,:,2].max(),flush=True)
header=json.dumps(meta,separators=(',',':')).encode()
pixels=atlas.astype('<f2').tobytes()
vertex_data=np.rint(np.clip(values,0,1)*65535).astype('<u2').tobytes()
dst.write_bytes(gzip.compress(struct.pack('<I',len(header))+header+pixels+vertex_data,compresslevel=7,mtime=0))
print('Done',len(values),'vertex samples',dst.stat().st_size,'bytes',round(time.time()-t0,2),flush=True)
