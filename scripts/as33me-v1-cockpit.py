"""Flightline AS 33 Me 1.2. Run Blender on the 1.0 FLIGHT scene in a staging area.
After -- pass its packed flight GLB and the output directory. The release
archive is never needed. Mesh coordinates in this scene are metres, Z up.
"""
import bpy, bmesh, math, sys, json, struct, re, hashlib
import numpy as np
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree

src,out=map(Path,sys.argv[sys.argv.index('--')+1:])
assert hashlib.sha256(src.read_bytes()).hexdigest()=='eb5afb18f0cbecc496e8997009a1c87509d7714dddb0c61e5018eed77354c913', 'Expected the 1.0 flight GLB'
assert out.resolve() not in (src.resolve().parent,Path(bpy.data.filepath).resolve().parent), 'Use a separate staging directory'
s=bpy.context.scene
s.frame_set(1)
assert s['as33me_release'].startswith('D-KLME v1.0')
changed=[]
def objects(prefix):
    return [o for o in s.objects if o.type=='MESH' and o.name.startswith('R2 '+prefix)]
def mat(name):
    return bpy.data.materials['R2 | '+name]

# Two fixed, rolled inner seals close the bright band of exposed laminate.
# Use the existing tub stations and leave space above for the hinged rim.
def make_seal(base,port):
    sign=1 if port else -1
    stride=5 if port else 6
    stations=np.array([list(v.co*1000) for v in base.data.vertices])[::stride]
    # measured from the underside of the liner, including the latch bridge
    levels=[(750,528),(850,539),(950,550),(1000,553),(1050,556),
            (1100,559),(1150,562),(1200,566),(1300,576),(1400,591),
            (1500,609),(1600,633),(1650,652),(1700,675)]
    verts=[]; faces=[]
    for x,y,z in stations[2:22]:
        top=np.interp(y,*zip(*levels))
        # Keep the crown inboard of the canopy rebate and fixed guide screws.
        w=abs(x)
        cx=w-np.interp(y,[750,950,1050,1150,1300,1600,1700],[20,26,29,33,38,34,26])
        # measured inner face of the moving canopy carrier, with clearance
        carrier=np.interp(y,[750,800,850,900,950,1000,1050,1150,1200,1300,1400,1500,1600,1650,1700],
                           [222,231,239,247,254,260,274,278,275,278,279,276,272,267,261])
        cx=min(cx,carrier-15)
        lo=z-.8
        h=max(4,top-lo)
        row=[(w-8,lo),(w-21,lo),(w-22,lo+1.6),(cx+1,lo+h*.64),
             (cx,top-4.4),(cx+.6,top-2.0),(cx+2.5,top-.35),
             (cx+6,top),(cx+9,top-.5),(cx+10,top-3),(w-8,lo+h*.25)]
        n=len(row)
        start=len(verts)
        verts.extend([(sign*a*.001,y*.001,b*.001) for a,b in row])
        if start:
            for j in range(n):
                k=(j+1)%n
                faces.append((start-n+j,start-n+k,start+k,start+j))
    faces.extend([tuple(range(n)),tuple(range(start,start+n))])
    name='R2 Sill welt '+('port' if port else 'starboard')
    m=bpy.data.meshes.new(name)
    m.from_pydata(verts,[],faces);m.update()
    bm=bmesh.new();bm.from_mesh(m);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(m);bm.free()
    for f in m.polygons:f.use_smooth=len(f.vertices)==4
    o=bpy.data.objects.new(name,m)
    base.users_collection[0].objects.link(o)
    m.materials.append(mat('Anodized charcoal'))
    changed.append(o)
    return o

seals=[make_seal(s.objects['R2 Sill return'+suffix],i==0) for i,suffix in enumerate(['','.001'])]
# Ease the return into the hood. Keep the glazing and the paddle recesses fixed.
lining=s.objects['R2 Canopy lining']
for i,v in enumerate(lining.data.vertices):
    j=i%8;x,y,z=v.co*1000
    if j<3 or not 1000<y<1620:continue
    taper=np.interp(y,[1000,1045,1098,1110,1186,1206,1310,1470,1620],[0,1,.35,0,0,.32,1,.75,0])
    v.co.x+=math.copysign(.0042*taper,x)
    if j>=6:v.co.z-=.002*taper
lining.data.update();changed.append(lining)

# Face the liner and bulkhead into the cockpit so hemisphere sampling
# traces incoming light from the pilot side of the double-sided shells.
for key in ('R2 Formed liner','R2 Toe board'):
    obj=s.objects[key]
    obj.data.flip_normals()
    obj.data.update()
    changed.append(obj)

# The movable rim has six vertices across each section. Retain the
# polished outer lip and paint only the inboard return along the sill.
rim=s.objects['Canopy surround | AS33 interior | satin canopy inner frame.001']
assert len(rim.data.vertices)==224*6 and len(rim.data.materials)==1
rim.data.materials.append(mat('Soft touch'))
for face in rim.data.polygons:
    x,y,z=face.center
    if .78<y<1.76 and face.index%10 in range(2,8) and abs(x)>.19:
        face.material_index=1
rim.data.update()
changed.append(rim)

# Compress the inner cushions between sewn pleats and introduce a gentle
# crown on the outside panels, keeping the shared seam vertices coincident.
for o in objects('Upholstery panel'):
    m=o.data
    assert len(m.vertices)==49*5
    for i,v in enumerate(m.vertices):
        row,col=divmod(i,5)
        if col in (0,4) or row in (0,48): continue
        u=[0,.12,.42,.76,1][col]
        a=math.sin(u*math.pi)
        tuck=math.sin(row*math.pi/4)**2
        span=min(1,row/4,(48-row)/4)
        lift=span*a*(.0024*tuck-.0011+.0005*math.sin(row*1.9+u*6))
        v.co+=v.normal*lift
    m.update();changed.append(o)

# Small chamfers at the finger end of controls and on the fastener crowns.
# Preserve drive axes, encoder indicator lines and the lateral flutes.
for o in list(s.objects):
    if not o.name.startswith('R2 ') or o.type!='MESH':continue
    knob=re.match(r'R2 (Selector grip|ACD57 (outer|inner) knob|CU34 OK wheel|LX9070 .* wheel)',o.name)
    hardware=re.match(r'R2 (Recessed screw|Fastener|CU34 screw head|Lining washer)',o.name)
    if not (knob or hardware):continue
    mesh=o.data
    assert not mesh.uv_layers
    bm=bmesh.new();bm.from_mesh(mesh)
    bm.normal_update()
    direction=Vector((0,1,.157)).normalized() if knob else None
    caps=[f for f in bm.faces if len(f.verts)>=8]
    if not caps:bm.free();continue
    # Exclude open annular lips from chamfering.
    if knob:
        edge_face=max(caps,key=lambda f:f.calc_center_median().dot(direction))
    else:
        edge_face=max(caps,key=lambda f:f.calc_center_median().z if 'washer' in o.name else f.calc_center_median().y)
    bevel=bmesh.ops.bevel(bm,geom=list(edge_face.edges),offset=.00024 if knob else .000105,
                          segments=2,affect='EDGES',clamp_overlap=True)
    for f in bevel['faces']:f.smooth=True
    bm.normal_update();bm.to_mesh(mesh);bm.free();mesh.update()
    changed.append(o)

# Double the circumferential samples on turned hardware. Split only along
# rings, keep cap faces planar and interpolate the existing Contact layer.
turns=('Selector ferrule','Selector socket','Button cap','Button ferrule',
       'Button rim','Button seat','Toggle washer')
for part in turns:
    for o in objects(part):
        mesh=o.data
        assert not mesh.uv_layers and mesh.users==1
        bm=bmesh.new();bm.from_mesh(mesh)
        count={'Selector ferrule':32,'Button ferrule':24,'Toggle washer':16}.get(part,20)
        vertices=list(bm.verts)
        rings=[vertices[i:i+count] for i in range(0,len(vertices),count)]
        mids={}
        for ring in rings:
            centre=sum((v.co for v in ring),Vector())/len(ring)
            assert max((v.co-centre).length for v in ring)-min((v.co-centre).length for v in ring)<.0003, o.name
            for a,b in zip(ring,ring[1:]+ring[:1]):
                edge=bm.edges.get((a,b))
                assert edge,o.name
                new,mid=bmesh.utils.edge_split(edge,a,.5)
                mid.co=centre+(mid.co-centre)/math.cos(math.pi/count)
                for f in edge.link_faces:
                    if len(f.verts)<=6:mids.setdefault(f,[]).append(mid)
        for f,(a,b) in mids.items():
            new,_=bmesh.utils.face_split(f,a,b)
            new.smooth=f.smooth=True
        bm.normal_update();bm.to_mesh(mesh);bm.free();mesh.update()
        changed.append(o)

# The two dark infills were absorbing light twice, once in Contact and
# again in the daylight bake. Use the actual rail finish with a contact
# gradient toward the hood edge. Retain the hinge and all vertex positions.
for o in objects('Hood cheek'):
    o.data.materials[0]=mat('Slate moulding')
    contact=o.data.color_attributes['Contact']
    for v in contact.data:
        grey=min(.84,.23+.94*v.color[0])
        v.color=(grey,grey,grey,1)
    changed.append(o)

# Real material properties are shared between Blender and the packed variant.
finish={
 'Canopy lining':(.074,.079,.086,.77,0),
 'Panel | powdercoat':(.016,.018,.021,.56,.08),
 'Panel | cut bevel':(.113,.122,.13,.31,.76),
 'Panel | black turned alloy':(.012,.014,.016,.38,.66),
 'Panel | knurled phenolic':(.010,.011,.013,.47,.025),
 'Switchgear | ribbed polymer':(.012,.013,.015,.52,0),
 'Switchgear | turned nickel':(.325,.315,.29,.37,.86),
 'Compass | stove black':(.010,.011,.013,.45,.16),
 'Stick | switch elastomer':(.010,.012,.014,.82,0),
 'Graphite leather':(.015,.019,.025,.57,0),
 'Slate moulding':(.032,.037,.043,.63,0),
 'Titanium':(.136,.143,.15,.395,.81),
 'Nickel':(.31,.30,.28,.355,.85),
}
for key,(r,h,b,rough,metal) in finish.items():
    bs=mat(key).node_tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value=(r,h,b,1)
    bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
for key,value in [('Seat | tailored leather',.14),('Stick | black hide',.09),('Glare shield | charcoal flock',.22)]:
    bs=mat(key).node_tree.nodes['Principled BSDF']
    bs.inputs['Sheen Weight'].default_value=value

# Flight-only silkscreen corrections. Work in the existing image grid,
# keeping all UVs, alpha and physical dimensions. The origin here is top left.
prints={}
for key in ['remote-face','conversion','klme','cu34-main','cu34-start','wipers','stop','main-bus','reserve-bus','info-card']:
    im=bpy.data.images[key+'.png']
    w,h=im.size
    buf=np.empty((h,w,4),dtype='f')
    im.pixels.foreach_get(buf.ravel())
    rgb=buf[::-1,:,:3]
    if key=='remote-face':
        assert (w,h)==(1200,1200)
        # Screw centres in the print are at x=279 and 921. Put the
        # legends between the screw heads and Fn, leaving both clear.
        for x0,x1,dx in [(142,226,207),(958,1058,-208)]:
            source=rgb[192:295,x0:x1]
            rgb[192:295,x0+dx:x1+dx]=source
            source[:]=rgb[35:138,x0:x1]
        # Only a sliver of the old up arrow cleared the two adjacent
        # sockets. Fit a compact mark in their 0.7 mm gap.
        rgb[337:410,550:650]=rgb[337:410,25:125]
        for i in range(13):
            rgb[411+i,600-i:601+i]=rgb[542,431]
    else:
        # Preserve the hairlines when the panel is minified in the pilot view.
        ink=-1 if key=='info-card' else 1
        a=rgb*ink
        inked=np.maximum.reduce([a,np.roll(a,1,0),np.roll(a,-1,0),np.roll(a,1,1),np.roll(a,-1,1)])
        rgb[:]=ink*(a+(.56 if key in ['info-card','conversion'] else .29)*(inked-a))
    im.pixels.foreach_set(buf.ravel())
    im.update()
    im.pack()
    prints[key]=bytes(im.packed_file.data)
    assert prints[key].startswith(b'\x89PNG')

def tree(obs):
    points=[];faces=[];tags=[]
    for o in obs:
        o.data.calc_loop_triangles()
        start=len(points)
        points.extend([o.matrix_world@v.co for v in o.data.vertices])
        for f in o.data.loop_triangles:
            faces.append(tuple(i+start for i in f.vertices));tags.append(o.name)
    return BVHTree.FromPolygons(points,faces,all_triangles=True),tags
def contacts(a,b):
    return set((a[1][i],b[1][j]) for i,j in a[0].overlap(b[0]))
s.frame_set(1)
latches=[o for o in s.objects if o.type=='MESH' and o.name.startswith('interior Canopy catch |')]
hood=[o for o in s.objects if o.type=='MESH' and (o.name.startswith(('Canopy surround','Canopy •','Me canopy | white bond','R2 Latch','R2 Hood cheek','R2 Glare hood')) or o==lining)]
fixed=tree(seals)
hits=set()
for frame in range(1,83):
    s.frame_set(frame)
    overlaps=contacts(fixed,tree(hood+latches))
    if overlaps: print('intersections at',frame,overlaps)
    hits.update(overlaps)
    if frame<=19:hits.update(contacts(tree([lining]),tree(latches)))
s.frame_set(1)
print('Motion overlaps',hits,flush=True)
assert not hits
print('Edited meshes',len(changed),[x.name for x in changed],flush=True)


# Author a tileable 2x2 twill at 1.4 mm per bundle. No directional lighting
# in the base colour. The direction mask shares the roughness texture's red
# channel, so the runtime can orient the lobe without a fourth texture fetch.
N=512
a=(np.arange(N,dtype='f')+.5)/N*40
u,v=np.meshgrid(a,a)
u=u+.018*np.sin(v*np.pi*.25)+.009*np.sin(v*np.pi*.8)
v=v+.016*np.cos(u*np.pi*.2)+.012*np.sin(u*np.pi*.85)
warp=(np.floor(u)-np.floor(v))%4<2
t=np.where(warp,u%1,v%1)
run=np.where(warp,(v-np.floor(u)+1)%4,(u-np.floor(v))%4)
arch=np.sin(np.pi*t).clip(0,1)**.39
high=arch*(.64+.36*np.sin(.5*np.pi*run).clip(0,1)**.6)
filament=np.cos(t*np.pi*8+.21*np.sin(run*np.pi))
# Low-amplitude yarn and resin variation. Integer frequencies wrap at
# the tile edges. Direction stays separate in the red channel.
wave=np.pi/20
resin=(.48*np.sin(wave*(2*u+v))+.32*np.cos(wave*(u-3*v))+
       .20*np.sin(wave*(7*u-5*v)))
tow=np.where(warp,np.sin(wave*13*np.floor(u)),np.cos(wave*17*np.floor(v)))
val=(22+high*(np.where(warp,31.,13.)+2.35*tow)+1.35*filament*arch).astype('f')/255
relief=high*(.30+.035*tow+.032*resin)+filament*arch*.009
dy,dx=[(np.roll(relief,-1,j)-np.roll(relief,1,j))*.5 for j in (0,1)]
colors=np.stack([val*.987,val,val*1.014],axis=-1)
normal=np.stack([.5-dx*.56,.5-dy*.56,1.-(dx**2+dy**2)*.35],axis=-1)
orm=np.stack([np.where(warp,.97,.03),.52-high*np.where(warp,.153,.070)+filament*.013+.036*resin+.018*tow,0*u],axis=-1)
textures={}
def packed(name,array,color):
    # Blender's float RGB input uses scene-linear values. Non-Colour data
    # is packed verbatim and stays linear in GLTFLoader.
    im=bpy.data.images.new('Me 1.2 '+name,width=N,height=N,alpha=False,float_buffer=False)
    im.colorspace_settings.name='sRGB' if color else 'Non-Color'
    rgba=np.ones((N,N,4),dtype='f')
    rgba[:,:,:3]=array
    im.pixels.foreach_set(rgba.ravel());im.update();im.pack()
    data=bytes(im.packed_file.data)
    assert data.startswith(b'\x89PNG')
    textures[name]=data
    return im
board=mat('Panel carbon | clear resin')
nt=board.node_tree;bs=nt.nodes['Principled BSDF']
bs.inputs['Coat Weight'].default_value=.235
bs.inputs['Coat Roughness'].default_value=.32
bs.inputs['Anisotropic'].default_value=.32
coords=nt.nodes.new('ShaderNodeTexCoord');coords.location=(-1200,0)
scale=nt.nodes.new('ShaderNodeVectorMath');scale.operation='SCALE'
scale.inputs['Scale'].default_value=8;scale.location=(-990,0)
nt.links.new(coords.outputs['UV'],scale.inputs[0])
for key,array,name in [('carbon',colors,'Base Color'),('bundle',normal,'Normal'),('weave',orm,'Roughness')]:
    tex=nt.nodes.new('ShaderNodeTexImage');tex.location=(-760,400-450*len(textures))
    tex.image=packed(key,array,key=='carbon')
    nt.links.new(scale.outputs['Vector'],tex.inputs['Vector'])
    result=tex.outputs['Color']
    if name=='Normal':
        nm=nt.nodes.new('ShaderNodeNormalMap');nm.location=(-390,-200)
        nt.links.new(result,nm.inputs['Color']);result=nm.outputs['Normal']
    if name=='Roughness':
        channel=nt.nodes.new('ShaderNodeSeparateColor');channel.location=(-390,-510)
        nt.links.new(result,channel.inputs[0]);result=channel.outputs['Green']
    nt.links.new(result,bs.inputs[name])
s['as33me_cabin_finish']='daylight 2'
s['as33me_release']='D-KLME v1.2 • Flightline'
s['base_flight_glb_sha256']=hashlib.sha256(src.read_bytes()).hexdigest()
s['cockpit_v12_changed']=json.dumps([o.name for o in changed])
assert not any(i for i in bpy.data.images if i.source=='FILE' and not i.packed_file)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str((out/'AS33-Me-electric.blend').resolve()),compress=True,copy=True)

# Write edited meshes directly from the Blender scene. Keep the independent
# glTF animation tracks, KHR extensions, pivots and the packed exterior intact.
raw=src.read_bytes()
l=struct.unpack_from('<I',raw,12)[0]
g=json.loads(raw[20:20+l]);body=bytearray(raw[28+l:])
assert g['asset']['extras']['version']=='1.0'
mats={m['name']:i for i,m in enumerate(g['materials'])}
nodes={n['name']:n for n in g['nodes']}
def view(data):
    body.extend(b'\0'*(-len(body)%4))
    g['bufferViews'].append(dict(buffer=0,byteOffset=len(body),byteLength=len(data)))
    body.extend(data)
    return len(g['bufferViews'])-1
def accessor(rows,kind):
    arr=np.array(rows,dtype='<u2' if kind=='SCALAR' else '<f4')
    a=dict(bufferView=view(arr.tobytes()),count=len(arr),componentType=5123 if kind=='SCALAR' else 5126,type=kind)
    if kind=='VEC3':
        a.update(min=arr.min(axis=0).tolist(),max=arr.max(axis=0).tolist())
    g['accessors'].append(a)
    return len(g['accessors'])-1
def y_up(v):return (v[0],v[2],-v[1])
def primitive(m,slot):
    p=[];norm=[];uv=[];rgb=[];index=[];unique={}
    color=m.color_attributes.get('Contact')
    for tri in m.loop_triangles:
        if tri.material_index!=slot:continue
        for j in tri.loops:
            v=m.loops[j].vertex_index
            n=y_up(m.corner_normals[j].vector)
            st=tuple(m.uv_layers.active.data[j].uv) if m.uv_layers.active else None
            c=tuple(color.data[v if color.domain=='POINT' else j].color) if color else None
            key=(v,n,st,c)
            if key not in unique:
                unique[key]=len(p)
                p.append(y_up(m.vertices[v].co));norm.append(n)
                if c:rgb.append(c)
                if st:uv.append((st[0],1-st[1]))
            index.append(unique[key])
    assert 0<len(p)<65535 and np.isfinite(p).all()
    att=dict(POSITION=accessor(p,'VEC3'),NORMAL=accessor(norm,'VEC3'))
    if uv:att['TEXCOORD_0']=accessor(uv,'VEC2')
    if rgb:att['COLOR_0']=accessor(rgb,'VEC4')
    return dict(attributes=att,indices=accessor(index,'SCALAR'),material=mats[m.materials[slot].name])
for o in changed:
    m=o.data;m.calc_loop_triangles()
    prim=[primitive(m,i) for i in range(len(m.materials))]
    if o in seals:
        g['scenes'][g.get('scene',0)]['nodes'].append(len(g['nodes']))
        g['nodes'].append(dict(name=o.name,mesh=len(g['meshes'])))
        g['meshes'].append(dict(name=o.name,primitives=prim))
    else:
        idx=nodes[o.name]['mesh']
        assert sum(n.get('mesh')==idx for n in g['nodes'])==1
        g['meshes'][idx]['primitives']=prim
for key,(r,h,b,rough,metal) in finish.items():
    m=g['materials'][mats['R2 | '+key]]
    m['pbrMetallicRoughness'].update(baseColorFactor=[r,h,b,1],roughnessFactor=rough,metallicFactor=metal)
for image in g['images']:
    if image.get('name') in prints:
        image['bufferView']=view(prints[image['name']])
        image['mimeType']='image/png'
def texture(name):
    data=textures[name]
    g['images'].append(dict(name='Me 1.2 '+name,bufferView=view(data),mimeType='image/png'))
    g['textures'].append(dict(source=len(g['images'])-1))
    return dict(index=len(g['textures'])-1,extensions={'KHR_texture_transform':{'scale':[8,8]}})
mb=g['materials'][mats[board.name]]
mb['normalTexture']=texture('bundle')
mb['pbrMetallicRoughness'].update(baseColorTexture=texture('carbon'),metallicRoughnessTexture=texture('weave'),metallicFactor=0)
mb['extensions']={'KHR_materials_clearcoat':dict(clearcoatFactor=.235,clearcoatRoughnessFactor=.32)}
for extension in ['KHR_texture_transform','KHR_materials_clearcoat']:
    if extension not in g['extensionsUsed']:g['extensionsUsed'].append(extension)
g['asset']['extras']['cabinFinish']='daylight 2'
g['asset']['extras']['version']='1.2'
g['scenes'][0]['name']='AS 33 Me · D-KLME · Flightline 1.2'
triangles=sum(g['accessors'][p['indices']]['count']//3 for n in g['nodes'] if 'mesh' in n for p in g['meshes'][n['mesh']]['primitives'])
print('Packed triangles',triangles,flush=True)
assert triangles+1282<=350000
body.extend(b'\0'*(-len(body)%4));g['buffers'][0]['byteLength']=len(body)
js=json.dumps(g,separators=(',',':'),ensure_ascii=False).encode()
js+=b' '*(-len(js)%4)
(out/'AS33-Me-electric-v1.glb').write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(body),len(js),b'JSON')+js+struct.pack('<I4s',len(body),b'BIN\0')+body)
