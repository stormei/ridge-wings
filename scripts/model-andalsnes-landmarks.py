"""Run in Blender. Author local-metre meshes at the centres of their mapped outlines."""
import bpy, json, math, random
from mathutils import Vector
from pathlib import Path

root = Path(globals().get('project_root',Path.cwd()))
folder = root/'public/scenery/andalsnes'
rows = json.loads((folder/'buildings.json').read_text())['buildings']
by_id = {b['id']:b for b in rows}
assets = {}
collection = bpy.data.collections.new('Åndalsnes architecture')
bpy.context.scene.collection.children.link(collection)
palette = dict(glass='48606a', frame='c6c9c4', stone='aaa9a2', timber='dfdbce', sash='f5efe0',
               slate='514e50', red='944b42', iron='454a49', brass='ad9050', copper='638782')
rng = random.Random(615452027)

def footprint(key):
    global verts, faces, colors, outline, center
    verts, faces, colors = [], [], []
    p=by_id[key]['p']
    center=[sum(q[i] for q in p)/len(p) for i in range(2)]
    outline=[Vector(((lon-center[0])*111320*math.cos(math.radians(center[1])),(lat-center[1])*111320)) for lon,lat in p]

def face(points,color):
    faces.append(list(range(len(verts),len(verts)+len(points))))
    verts.extend([tuple(p) for p in points])
    colors.append(palette.get(color,color))

def ring(walk,h):
    return [Vector((p.x,p.y,h)) for p in walk]

def join(a,b,material):
    for i in range(len(a)):
        j=(i+1)%len(a)
        face([a[i],a[j],b[j],b[i]],material)

def pane(a,b,h0,h1,width=.55):
    length=(b-a).length
    if length<1.6:return
    along=(b-a).normalized()
    normal=Vector((along.y,-along.x))
    # Both windings occur in OSM. Offsets always point out of the footprint.
    if sum(p.x*outline[(i+1)%len(outline)].y-p.y*outline[(i+1)%len(outline)].x for i,p in enumerate(outline))<0:normal=-normal
    n=max(1,round(length/3.1))
    for i in range(n):
        mid=a+(b-a)*((i+.5)/n)
        def rect(w,lo,hi,c,depth):
            ends=[mid-along*w+normal*depth,mid+along*w+normal*depth]
            face(ring(ends,lo)+ring(ends[::-1],hi),c)
        w=length/n*width/2
        rect(w+.09,h0-.09,h1+.09,'sash',.04)
        rect(w,h0,h1,'glass',.065)
        rect(.035,h0,h1,'sash',.085)

def finish(key):
    mesh=bpy.data.meshes.new(by_id[key]['name'])
    mesh.from_pydata(verts,[],faces);mesh.update()
    obj=bpy.data.objects.new(mesh.name,mesh);collection.objects.link(obj)
    obj['osm_way']=key
    lookup={}
    for poly,color in zip(mesh.polygons,colors):
        if color not in lookup:
            mat=bpy.data.materials.get('Rauma '+color) or bpy.data.materials.new('Rauma '+color)
            rgb=[int(color[i:i+2],16)/255 for i in (0,2,4)]
            linear=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb]
            mat.diffuse_color=(*linear,1)
            mat.use_nodes=True
            bsdf=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
            bsdf.inputs['Base Color'].default_value=(*linear,1)
            lookup[color]=len(mesh.materials);mesh.materials.append(mat)
        poly.material_index=lookup[color]
    mesh.calc_loop_triangles()
    assets[str(key)]=dict(v=[[round(x,3) for x in v] for v in verts],
        colors=list(lookup),tri=[[*t.vertices,t.material_index] for t in mesh.loop_triangles])
    obj.location=((center[0]-7.69)*111320*math.cos(math.radians(62.566)),(center[1]-62.566)*111320,by_id[key].get('groundM',0))
    return obj

# Climbing centre. A glazed plinth carries a folded panel envelope and an
# asymmetric 30 m peak at the quay end. Dimensions along plan come from OSM.
footprint(615452027)
a,b,c,d=[outline[i] for i in [0,1,3,4]]
def loc(u,v,z):
    p=a.lerp(d,u).lerp(b.lerp(c,u),v)
    return Vector((p.x,p.y,z))
def panel(p,q,r,depth=0):
    if depth:
        l,m,n=(p+q)/2,(q+r)/2,(r+p)/2
        for pts in [(p,l,n),(l,q,m),(n,m,r),(l,m,n)]:panel(*pts,depth-1)
    else:
        k=rng.choice([93,100,107,111,117,122])
        face([p,q,r],'%02x%02x%02x'%(k,k+2,k+1))
stations=[(0,6,6,7),(.36,8,8,9),(.57,11,12,14),(.78,17,19,25),(1,23,18,30)]
for (u,h,j,r),(v,H,J,R) in zip(stations,stations[1:]):
    for side,k,K in [(0,h,H),(1,j,J)]:
        face([loc(u,side,-.6),loc(v,side,-.6),loc(v,side,3.6),loc(u,side,3.6)],'glass')
        for t in range(5):
            s=u+(v-u)*t/5
            face([loc(s,side+(.002 if side else -.002),0),loc(s+.002,side+(.002 if side else -.002),0),loc(s+.002,side+(.002 if side else -.002),3.6),loc(s,side+(.002 if side else -.002),3.6)],'iron')
        lo,hi=loc(u,side,3.6),loc(v,side,3.6)
        p,q=loc(u,side,k),loc(v,side,K)
        panel(lo,hi,q,3);panel(lo,q,p,3)
        x,y=loc(u,.62,r),loc(v,.62,R)
        panel(p,q,y,2);panel(p,y,x,2)
for u,h,j,r in [stations[0],stations[-1]]:
    p,q=loc(u,0,h),loc(u,1,j)
    face([loc(u,0,-.6),loc(u,1,-.6),loc(u,1,3.6),loc(u,0,3.6)],'glass')
    panel(loc(u,0,3.6),loc(u,1,3.6),q,3);panel(loc(u,0,3.6),q,p,3);panel(p,q,loc(u,.62,r),2)
finish(615452027)

footprint(257284666)
nave=outline[:8];mid=sum(nave,Vector((0,0)))/8
join(ring(nave,-.6),ring(nave,6),'red')
for i,p in enumerate(nave):
    pane(p,nave[(i+1)%8],1.7,4.7,.46)
def scaled(size,z):return ring([mid+(p-mid)*size for p in nave],z)
join(scaled(1.04,6),scaled(.27,10.4),'slate')
join(scaled(.26,10.4),scaled(.25,13.7),'red')
for size,z,size2,z2 in [(.29,13.7,.34,14.3),(.34,14.3,.32,15.2),(.32,15.2,.17,16.1),(.17,16.1,.035,17.5),(.035,17.5,.008,19)]:
    join(scaled(size,z),scaled(size2,z2),'iron')
porch=[outline[i] for i in [0,7,8,9]]
join(ring(porch,-.6),ring(porch,4),'red')
ridge=[(porch[i]+porch[j])/2 for i,j in [(0,1),(3,2)]]
top=ring(ridge,6.1);e=ring(porch,4)
for ids in [(0,3,1,0),(1,2,1,0)]:face([e[ids[0]],e[ids[1]],top[1],top[0]] ,'slate')
face([e[2],e[3],top[1]],'red')
finish(257284666)

footprint(201594692)
join(ring(outline,-.6),ring(outline,7.4),'timber')
for i,p in enumerate(outline):
    for lo,hi in [(1.1,2.7),(4.6,6.3)]:pane(p,outline[(i+1)%len(outline)],lo,hi,.52)
# Hipped main block and lower end volumes.
face(ring(outline,7.4),'slate')
p=[outline[i] for i in [3,8,9,10]]
edges=ring(p,7.42);left=(p[0]+p[3])/2;right=(p[1]+p[2])/2
peak=ring([left.lerp(right,.15),right.lerp(left,.15)],10.25)
for pts in [[edges[0],edges[1],peak[1],peak[0]],[edges[1],edges[2],peak[1]],[edges[2],edges[3],peak[0],peak[1]],[edges[3],edges[0],peak[0]]]:face(pts,'slate')
finish(201594692)
(folder/'landmark-meshes.json').write_text(json.dumps(assets,separators=(',',':')))
print('Exported',[(k,len(v['tri'])) for k,v in assets.items()])
