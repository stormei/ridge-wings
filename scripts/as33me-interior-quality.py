"""Seat, restraint, liner and canopy finish pass, observed at 02:03 in FfcccIkrP2Q.
Exports per-material replacement surfaces and parent-bound seam/hardware meshes.
"""
import bpy, bmesh, math, json, random, sys, struct
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT=Path(__file__).resolve().parents[1]/'aircraft/as33-me'
WORK=ROOT/'authoring/interior-quality';WORK.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'authoring/reference-quality/AS33-Me-reference-quality.blend'))
scene=bpy.context.scene;scene.frame_set(0);bpy.context.view_layer.update()
parts=[];extras=[]
source_materials={o.name:[m.name for m in o.data.materials if m] for o in scene.objects if o.type=='MESH'}
# Blender adds numeric suffixes to shared material datablocks on import. Patch
# metadata uses the canonical material names in the runtime aircraft instead.
base_bytes=(ROOT/'AS33-Me-electric.glb').read_bytes()
base_doc=json.loads(base_bytes[20:20+struct.unpack_from('<I',base_bytes,12)[0]])
for node in base_doc['nodes']:
    if 'mesh' in node:
        source_materials[node['name']]=list(dict.fromkeys(base_doc['materials'][p['material']]['name'] for p in base_doc['meshes'][node['mesh']]['primitives']))

def material(name,color,rough,metal=0):
    m=bpy.data.materials.new('AS33 interior | '+name);m.use_nodes=True
    p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    return m

cloth=material('grey woven seat insert',(.24,.248,.253),.91)
bolster=material('charcoal padded seat binding',(.032,.040,.046),.66)
webbing=material('graphite restraint webbing',(.055,.061,.058),.86)
lining=material('fine grain graphite sidewall',(.045,.057,.066),.66)
insert=material('moulded removable sidewall panel',(.145,.15,.15),.8)
frame=material('satin canopy inner frame',(.12,.135,.14),.38,.15)
rubber=material('compressible canopy seal',(.016,.020,.019),.86)
steel=material('brushed restraint and sill hardware',(.32,.35,.36),.36,.78)
buckle=material('satin rotary buckle housing',(.065,.075,.080),.5,.45)
thread=material('grey upholstery topstitch',(.23,.24,.22),.89)
dark=material('recessed fastener drive',(.012,.016,.018),.83)

random.seed(331)
def normal_texture(name,woven):
    image=bpy.data.images.new(name,width=128,height=128);image.colorspace_settings.name='Non-Color'
    pixels=[]
    for y in range(128):
        for x in range(128):
            a=.045*math.sin(x*math.pi/4) if woven else random.uniform(-.028,.028)
            b=.035*math.sin(y*math.pi/4) if woven else random.uniform(-.028,.028)
            pixels.extend((.5+a,.5+b,1,1))
    image.pixels.foreach_set(pixels);image.pack();return image
weave=normal_texture('AS33 interior | woven fibre normal',True)
grain=normal_texture('AS33 interior | fine leather normal',False)
for m in [cloth,bolster,webbing,lining,insert]:
    nodes=m.node_tree.nodes;p=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    if m in [cloth,bolster,webbing]:
        p.inputs['Specular IOR Level'].default_value=.28
        p.inputs['Sheen Weight'].default_value=.06 if m==cloth else .035
        p.inputs['Sheen Roughness'].default_value=.85
        # Export a low-energy cloth lobe; a full base-colour sheen washes out
        # the weave at grazing angles in the glTF physical material.
        p.inputs['Sheen Tint'].default_value=tuple(c*.12 for c in p.inputs['Base Color'].default_value[:3])+(1,)
    tex=nodes.new('ShaderNodeTexImage');tex.image=weave if m in [cloth,bolster,webbing] else grain
    normal=nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.15 if m in [cloth,bolster,webbing] else .12
    m.node_tree.links.new(tex.outputs['Color'],normal.inputs['Color']);m.node_tree.links.new(normal.outputs['Normal'],p.inputs['Normal'])

def tubes(name,segments,radius,mat,parent):
    verts=[];faces=[];sides=4 if radius<.0003 else 6
    for a,b in segments:
        a,b=Vector(a),Vector(b);axis=(b-a).normalized()
        if (b-a).length<1e-7:continue
        u=axis.cross(Vector((0,0,1)))
        if u.length<.01:u=axis.cross(Vector((1,0,0)))
        u.normalize();v=axis.cross(u);off=len(verts)
        for p in [a,b]:
            for i in range(sides):verts.append(p+radius*(u*math.cos(i*2*math.pi/sides)+v*math.sin(i*2*math.pi/sides)))
        for i in range(sides):faces.append((off+i,off+(i+1)%sides,off+sides+(i+1)%sides,off+sides+i))
        faces.extend([tuple(off+i for i in reversed(range(sides))),tuple(off+sides+i for i in range(sides))])
    if not verts:return
    data=bpy.data.meshes.new(name);data.from_pydata(verts,[],faces);data.materials.append(mat)
    obj=bpy.data.objects.new(name,data);scene.collection.objects.link(obj);obj['as33AttachTo']=parent
    for p in data.polygons:p.use_smooth=len(p.vertices)==4
    extras.append(obj);return obj

def sew_path(name,path,normals,parent,double=False):
    import bisect
    lengths=[0]
    for a,b in zip(path,path[1:]):lengths.append(lengths[-1]+(b-a).length)
    if lengths[-1]<.004:return
    def sample(s):
        index=min(len(path)-2,max(0,bisect.bisect_right(lengths,s)-1))
        distance=lengths[index+1]-lengths[index]
        t=(s-lengths[index])/max(1e-9,distance)
        return path[index].lerp(path[index+1],t),normals[index].lerp(normals[index+1],t).normalized()
    segments=[];s=.0007;pitch=.0055 if double else .006
    while s<lengths[-1]-.001:
        a,n=sample(s);b,_=sample(min(lengths[-1],s+.0032));lateral=(b-a).normalized().cross(n).normalized()
        for offset in [-.001,.001] if double else [0]:segments.append((a+lateral*offset,b+lateral*offset))
        s+=pitch
    return tubes(name,segments,.00020,thread,parent)

def stitch_boundary(obj):
    bm=bmesh.new();bm.from_mesh(obj.data);bm.verts.ensure_lookup_table()
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00002);bm.verts.ensure_lookup_table();bm.normal_update()
    edges=[e for e in bm.edges if (len(e.link_faces)==2 and e.link_faces[0].material_index!=e.link_faces[1].material_index) or (len(e.link_faces)==1 and e.link_faces[0].material_index==0)]
    graph={};positions={};normals={};normal_matrix=obj.matrix_world.to_3x3().inverted().transposed()
    centre=sum((obj.matrix_world@v.co for v in bm.verts),Vector())/len(bm.verts)
    for e in edges:
        for a,b in [(e.verts[0],e.verts[1]),(e.verts[1],e.verts[0])]:
            graph.setdefault(a.index,[]).append(b.index)
            normals[a.index]=(normal_matrix@a.normal).normalized()
            positions[a.index]=obj.matrix_world@a.co+normals[a.index]*.00045
            if obj.name=='Adjustable headrest':
                # Sew just inside the cloth face rather than burying the seam
                # in the dark boxing junction after subdivision.
                inward=centre-positions[a.index];inward-=normals[a.index]*inward.dot(normals[a.index])
                positions[a.index]+=inward.normalized()*.0025
    unused={tuple(sorted((e.verts[0].index,e.verts[1].index))) for e in edges};paths=[]
    while unused:
        a,b=next(iter(unused));unused.remove(tuple(sorted((a,b))));path=[positions[a],positions[b]];ns=[normals[a],normals[b]];cur=b
        for _ in range(len(edges)):
            candidates=[v for v in graph[cur] if tuple(sorted((cur,v))) in unused]
            if not candidates:break
            nxt=candidates[0];unused.remove(tuple(sorted((cur,nxt))));path.append(positions[nxt]);ns.append(normals[nxt]);cur=nxt
        paths.append((path,ns))
    bm.free()
    for index,(path,ns) in enumerate(paths):sew_path('Interior topstitch | '+obj.name+' '+str(index),path,ns,obj.name,obj.name in ['Seat cushion','Reclined seat back','Adjustable headrest'])

def uv_finish(obj):
    uv=obj.data.uv_layers[0] if obj.data.uv_layers else obj.data.uv_layers.new(name='Interior fibre scale')
    for loop in obj.data.loops:
        p=obj.matrix_world@obj.data.vertices[loop.vertex_index].co
        uv.data[loop.index].uv=(p.y*75,p.x*75) if obj.name.startswith('Lap harness') else (p.x*75,(p.y if 'cushion' in obj.name.lower() else p.z)*75)

sys.path.insert(0,str(Path(__file__).resolve().parent))
from as33me_seat_shape import rebuild_seat, mesh as replace_mesh, authoring_collection
from as33me_textile import build_textile
textile_maps=build_textile(bpy,WORK,cloth,(.145,.160,.175))+build_textile(bpy,WORK,webbing,(.043,.048,.046),webbing=True)
shell=material('moulded seat and console shell',(.035,.043,.048),.77)
seat_parts=rebuild_seat(bpy.data.objects,cloth,bolster,shell,lining,dark)
for obj in seat_parts:
    uv_finish(obj)
    if obj.name in ['Seat cushion','Reclined seat back']:stitch_boundary(obj)
    parts.append(obj)
head=bpy.data.objects['Adjustable headrest']
stitch_boundary(head)
for detail in extras:
    if detail.get('as33AttachTo')==head.name:detail.name='Interior headrest double topstitch'
hide_names=['Seat side bolster seam 1','Seat side bolster seam -1','Seat | bolster thread','Cushion inset | stitched welt','Cushion inset | stitched welt.001','Backrest | insert piping','Backrest | insert piping.001']
for name in hide_names:
    obj=bpy.data.objects.get(name)
    if obj:obj.hide_render=True;obj.hide_set(True)

def seat_tree(name):
    o=bpy.data.objects[name]
    return BVHTree.FromPolygons([o.matrix_world@v.co for v in o.data.vertices],[list(p.vertices) for p in o.data.polygons])
backtree=seat_tree('Reclined seat back');pantree=seat_tree('Seat cushion')
vertices=[];polygons=[]
for name in ['Reclined seat back','Seat cushion']:
    o=bpy.data.objects[name];offset=len(vertices);vertices.extend(o.matrix_world@v.co for v in o.data.vertices)
    polygons.extend([offset+i for i in p.vertices] for p in o.data.polygons)
restrainttree=BVHTree.FromPolygons(vertices,polygons)
fit_checks={}
def contact(tree,p,n,offset=.002):
    hit,normal,index,distance=tree.ray_cast(p+n*.25,-n,.6)
    return hit+n*offset if hit is not None else p

def nurbs_drape(name,centres,normal,surface):
    curve=bpy.data.curves.new(name+' | NURBS centreline','CURVE');curve.dimensions='3D';curve.resolution_u=4
    spline=curve.splines.new('NURBS');controls=centres[::4]
    if (controls[-1]-centres[-1]).length>1e-7:controls.append(centres[-1])
    spline.points.add(len(controls)-1)
    for point,position in zip(spline.points,controls):point.co=(*position,1)
    spline.order_u=4;spline.use_endpoint_u=True
    guide=bpy.data.objects.new('NURBS drape | '+name,curve);authoring_collection().objects.link(guide)
    bpy.context.view_layer.update();evaluated=guide.evaluated_get(bpy.context.evaluated_depsgraph_get());sample=evaluated.to_mesh()
    result=[]
    for vertex in sample.vertices:
        p=vertex.co.copy();floor=contact(surface,p,normal,.0018)
        result.append(floor if (p-floor).dot(normal)<0 else p)
    evaluated.to_mesh_clear();guide.hide_render=True;guide.hide_set(True)
    return result if len(result)>3 else centres

def ribbon(obj,centres,width,normal,surface):
    centres=nurbs_drape(obj.name,centres,normal,surface)
    verts=[];faces=[];stitches=[];rings=len(centres);across=5
    sides=[]
    for i,p in enumerate(centres):
        tangent=(centres[min(i+1,rings-1)]-centres[max(0,i-1)]).normalized()
        lateral=tangent.cross(normal).normalized()
        if sides and lateral.dot(sides[-1])<0:lateral=-lateral
        sides.append(lateral)
    top=[]
    for i,centre in enumerate(centres):
        row=[];t=i/(rings-1)
        twist=(.080 if 'Shoulder' in obj.name else .11)*math.sin(math.pi*t)*math.sin(math.pi*(t+.18))
        lateral=sides[i]*math.cos(twist)+normal*math.sin(twist)
        for j in range(across):
            u=j/(across-1)*2-1
            point=centre+lateral*(width*.5*u)+normal*(.0004*(1-u*u))
            floor=contact(surface,point,normal,.0017)
            if (point-floor).dot(normal)<0:point=floor
            row.append(point)
        top.append(row)
    for side in [0,1]:
        for i,centre in enumerate(centres):
            for j in range(across):
                verts.append(top[i][j]-normal*(side*.00135))
    for side in range(2):
        off=side*rings*across
        for i in range(rings-1):
            for j in range(across-1):
                f=(off+i*across+j,off+i*across+j+1,off+(i+1)*across+j+1,off+(i+1)*across+j)
                faces.append(f if side==0 else tuple(reversed(f)))
    for i in range(rings-1):
        for j in [0,across-1]:faces.append((i*across+j,(i+1)*across+j,rings*across+(i+1)*across+j,rings*across+i*across+j))
    for i in [0,rings-1]:faces.append(tuple([i*across+j for j in range(across)]+[rings*across+i*across+j for j in reversed(range(across))]))
    data=bpy.data.meshes.new(obj.name+' | draped restraint');data.from_pydata(verts,[],faces)
    bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
    data.transform(obj.matrix_world.inverted());obj.data=data
    for p in data.polygons:p.use_smooth=True
    clearances=[]
    for v in data.vertices:
        world=obj.matrix_world@v.co;hit,n,index,distance=surface.find_nearest(world)
        if hit is not None:clearances.append((world-hit).dot(n))
    fit_checks[obj.name]={'minimumPaddingClearanceM':min(clearances),'maximumPaddingDistanceM':max(clearances)}
    for side in [-1,1]:
        for i,(a,b) in enumerate(zip(centres,centres[1:])):
            start=(top[i][0].lerp(top[i][1],.32) if side<0 else top[i][3].lerp(top[i][4],.68))+normal*.00045
            end=top[i+1][0].lerp(top[i+1][1],.32) if side<0 else top[i+1][3].lerp(top[i+1][4],.68)
            direction=(end-start).normalized()
            stitches.append((start,start+direction*min(.0036,(b-a).length*.6)))
    tubes('Interior harness edge stitching | '+obj.name,stitches,.00025,thread,obj.name)

for sign in [-1,1]:
    N=Vector((0,-.83,.56)).normalized();centres=[]
    for i in range(49):
        t=i/48
        bend=(.010 if sign<0 else -.007)*math.sin(math.pi*t)**2
        p=Vector((sign*(.114*(1-t)+.036*t)+bend,1.685*(1-t)+1.50*t,.764*(1-t)+.45*t))
        centre=contact(restrainttree,p,N,.0018+.0008*math.sin(math.pi*t)**2)
        if t>.72:
            w=(t-.72)/.28;w=w*w*(3-2*w)
            anchor=contact(pantree,Vector((sign*.026,1.52,.45)),Vector((0,0,1)),.0022)
            centre=centre.lerp(anchor,w);floor=contact(restrainttree,centre,N,.0018)
            if (centre-floor).dot(N)<0:centre=floor
        centres.append(centre)
    for _ in range(3):
        previous=[p.copy() for p in centres]
        for i in range(1,len(centres)-1):
            p=previous[i]*.6+(previous[i-1]+previous[i+1])*.2;floor=contact(restrainttree,p,N,.0018)
            centres[i]=floor if (p-floor).dot(N)<0 else p
    ribbon(bpy.data.objects['Shoulder harness '+str(sign)],centres,.038,N,restrainttree)
    centres=[];N=Vector((0,0,1))
    for i in range(33):
        t=i/32;p=Vector((sign*(.20*(1-t)+.036*t),1.49*(1-t)+1.52*t-(.020 if sign<0 else .026)*math.sin(math.pi*t),.45))
        centres.append(contact(pantree,p,N,.0018+.0008*math.sin(math.pi*t)**2))
    ribbon(bpy.data.objects['Lap harness '+str(sign)],centres,.038,N,pantree)

def turned_buckle(name,centre,profile):
    obj=bpy.data.objects[name];verts=[];faces=[];steps=96
    for radius,z in profile:
        for i in range(steps):
            a=i*math.tau/steps;verts.append(centre+Vector((radius*math.cos(a),radius*math.sin(a),z)))
    for j in range(len(profile)):
        for i in range(steps):faces.append((j*steps+i,j*steps+(i+1)%steps,((j+1)%len(profile))*steps+(i+1)%steps,((j+1)%len(profile))*steps+i))
    replace_mesh(obj,verts,faces,[0]*len(faces),[buckle])
turned_buckle('Harness quick-release body',Vector((-.036,1.47,.44144547)),[(.00015,-.004),(.0205,-.004),(.022,-.0028),(.022,.0028),(.0215,.0041),(.019,.0043),(.0185,.0036),(.00015,.0036)])
turned_buckle('Rotary buckle face',Vector((-.036,1.47,.44644547)),[(.00015,-.0028),(.0173,-.0028),(.018,-.0021),(.018,.0019),(.0174,.0026),(.0158,.0027),(.00015,.0027)])

for obj in list(scene.objects):
    if obj.type!='MESH' or obj in parts or obj in extras or obj.name in hide_names:continue
    name=obj.name
    mat=None
    if name=='Adjustable headrest':mat=cloth
    elif name.startswith(('Shoulder harness','Lap harness')):mat=webbing
    elif name.startswith(('Harness quick-release','Rotary buckle face')):mat=buckle
    elif name=='Rotary release grip':mat=steel
    elif name.startswith(('Shoulder adjuster','Lap belt tongue')):mat=steel
    elif name.startswith(('Shoulder belt guide surround','Shoulder webbing | recessed guide throat')):mat=dark
    elif name.startswith('Seat side bolster seam') or name=='Seat | bolster thread':mat=bolster
    elif name=='Canopy gasket':mat=rubber
    elif name=='Canopy inner perimeter frame':mat=frame
    elif name=='Cockpit liner':mat=lining
    if mat:
        obj.data=obj.data.copy()
        if name.startswith(('Shoulder adjuster','Shoulder harness | folded','Shoulder belt guide surround','Shoulder webbing | recessed guide throat')):
            centre=sum((obj.matrix_world@Vector(v) for v in obj.bound_box),Vector())/8;N=Vector((0,-.83,.56)).normalized()
            delta=contact(backtree,centre,N,.006)-centre
            local=obj.matrix_world.inverted().to_3x3()@delta
            for v in obj.data.vertices:v.co+=local
        elif name.startswith(('Lap belt tongue','Harness quick-release','Rotary buckle face','Rotary release grip')):
            centre=sum((obj.matrix_world@Vector(v) for v in obj.bound_box),Vector())/8
            datum=Vector((centre.x,centre.y,.44144547));anchor=datum.copy();anchor.y=1.52
            if name.startswith(('Harness quick-release','Rotary')):anchor.x=0
            delta=contact(pantree,anchor,Vector((0,0,1)),.005)-datum
            local=obj.matrix_world.inverted().to_3x3()@delta
            for v in obj.data.vertices:v.co+=local
        obj.data.materials.clear();obj.data.materials.append(mat)
        for p in obj.data.polygons:p.material_index=0
        if mat in [cloth,webbing,lining]:uv_finish(obj)
        if mat==steel:
            bevel=obj.modifiers.new('Soft machined hardware edges','BEVEL');bevel.width=.00035;bevel.segments=3
        if name=='Canopy inner perimeter frame':
            bevel=obj.modifiers.new('Bonded frame edge radius','BEVEL');bevel.width=.00055;bevel.segments=3
        parts.append(obj)
    elif name in ['Port | fitted console liner','Starboard | fitted console liner']:
        obj.data=obj.data.copy();indices=[p.material_index for p in obj.data.polygons]
        obj.data.materials.clear();obj.data.materials.append(lining);obj.data.materials.append(insert)
        for p,i in zip(obj.data.polygons,indices):p.material_index=i
        uv_finish(obj)
        bevel=obj.modifiers.new('Liner soft edge breaks','BEVEL');bevel.width=.0006;bevel.segments=3
        parts.append(obj)

from as33me_shell_panels import conform_side_panels
panel_fit_report=conform_side_panels(extras,parts)

from as33me_sidewall_finish import refine_sidewalls
sidewall_report=refine_sidewalls(parts)
from as33me_ergonomic_grips import rebuild_ergonomic_grips
ergonomic_report=rebuild_ergonomic_grips()
from as33me_control_mounts import rebuild_control_mounts
mechanism_report=rebuild_control_mounts(parts,extras)
from as33me_panel_details import refine_panel_details
panel_detail_report=refine_panel_details(parts,extras)
from as33me_flap_index import rebuild_flap_index
flap_index_report=rebuild_flap_index()
from as33me_stick import rebuild_stick
stick_report=rebuild_stick(parts,extras,hide_names)
from as33me_rudder_pedals import rebuild_pedals
pedal_report=rebuild_pedals(parts,extras)
from as33me_pedal_structure import rebuild_pedal_structure
pedal_report['structure']=rebuild_pedal_structure(extras)
for obj_name,stem in [('Flap selector | detent scale backing','flap-placards'),('Tow release | hook pictogram','tow-release-placard')]:
    obj=bpy.data.objects[obj_name]
    image=bpy.data.images.load(str(ROOT/'authoring'/(stem+'-refined.png')),check_existing=False);image.pack()
    for node in obj.data.materials[0].node_tree.nodes:
        if node.type=='TEX_IMAGE' and node.image:node.image=image
sidewall_report['decalArtwork']='Vector strokes refined and rasterized at twice source resolution'


# Refresh bounds after moving source hardware geometry to the new seat.
for obj in parts:obj.data.update()
bpy.context.view_layer.update()
# Small captive heads and a release-direction engraving, without brand artwork.
body=bpy.data.objects['Harness quick-release body'];corners=[body.matrix_world@Vector(v) for v in body.bound_box];centre=sum(corners,Vector())/8
slots=[]
for sign in [-1,1]:
    p=centre+Vector((0,sign*.0195,.00435))
    bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.00105,depth=.00032,location=p)
    o=bpy.context.object;o.name='Buckle | recessed captive seat';o.data.materials.append(dark);o['as33AttachTo']=body.name;extras.append(o)
    bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.00076,depth=.00042,location=p+Vector((0,0,.00016)))
    o=bpy.context.object;o.name='Buckle | captive satin screw';o.data.materials.append(steel);o['as33AttachTo']=body.name;extras.append(o)
    slots.append((p+Vector((-.00055,0,.00040)),p+Vector((.00055,0,.00040))))
tubes('Buckle | recessed screw slots',slots,.00012,dark,body.name)
face=bpy.data.objects['Rotary buckle face'];corners=[face.matrix_world@Vector(v) for v in face.bound_box];c=sum(corners,Vector())/8;c.z=max(p.z for p in corners)+.00011
mark=material('inlaid buckle release index',(.25,.27,.28),.78);arc=[]
for i in range(17):
    a=-math.pi*.65+i/16*math.pi*.65;arc.append(c+Vector((.012*math.cos(a),.012*math.sin(a),0)))
engraving=list(zip(arc,arc[1:]));end=arc[-1];engraving.extend([(end,end+Vector((-.0018,-.0017,0))),(end,end+Vector((.0011,-.0021,0)))])
tubes('Buckle | engraved release direction',engraving,.00014,mark,face.name)

# A second narrow lip makes the static seal read separately from the moving
# canopy frame. Use the existing gasket sections to place its small sill heads.
gasket=bpy.data.objects['Canopy gasket'];points=[gasket.matrix_world@v.co for v in gasket.data.vertices]
for sign in [-1,1]:
    screws=[];slots=[]
    for y in [1.04,1.30,1.56]:
        candidates=[p for p in points if p.x*sign>.15 and abs(p.y-y)<.018]
        if not candidates:continue
        p=max(candidates,key=lambda p:p.z).copy();p.z+=.001
        # Shallow shouldered heads with narrow recessed slots.
        bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=.0027,depth=.0013,location=p)
        o=bpy.context.object;o.name='Interior sill fastener';o.data.materials.append(steel);o['as33AttachTo']='Canopy gasket';extras.append(o)
        slots.append((p+Vector((-.0017,0,.00072)),p+Vector((.0017,0,.00072))))
    tubes('Interior sill recessed drives '+str(sign),slots,.00024,dark,'Canopy gasket')

from as33me_nurbs_cover import rebuild_nurbs_cover,seat_rim_on_cover
dashboard_cover_report=rebuild_nurbs_cover(parts)
from as33me_dashboard_rim import rebuild_dashboard_rim
dashboard_rim_report=rebuild_dashboard_rim(parts)
hood=next(o for o in parts if o.get('as33ReplaceName')=='Instrument panel and coaming')
dashboard_rim_report['join']=seat_rim_on_cover(hood,bpy.data.objects['Instrument hood | padded upper lip'])
from as33me_nurbs_cover_checks import check_nurbs_cover
dashboard_cover_report.update(check_nurbs_cover())
from as33me_canopy_frame import rebuild_canopy_frame
canopy_frame_report=rebuild_canopy_frame(parts,extras)
dashboard_cover_report.update(check_nurbs_cover())
from as33me_photographic_finish import photographic_finish
photographic_report=photographic_finish(parts,str(WORK))

# Keep the complete editable assembly, including the actual canopy hinge.
scene['as33_seat_shape_revision']=57
scene['as33_interior_reference']='FfcccIkrP2Q 02:03: grey inserts, charcoal webbing, metal adjusters, dark liner and canopy seals'
bpy.ops.object.select_all(action='DESELECT')
for obj in parts+extras:obj.select_set(True)
bpy.ops.wm.save_as_mainfile(filepath=str(WORK/'AS33-Me-interior-quality.blend'))
deps=bpy.context.evaluated_depsgraph_get();exports=[];targets=[];boxing_details=[]
visibility=bpy.data.objects.new('Seat shape | superseded trim',None);scene.collection.objects.link(visibility);visibility['as33HideNames']=[n for n in hide_names if bpy.data.objects.get(n)];exports.append(visibility)
for obj in parts:
    target_name=obj.get('as33ReplaceName',obj.name)
    data=bpy.data.meshes.new_from_object(obj.evaluated_get(deps),preserve_all_data_layers=True,depsgraph=deps);data.transform(obj.matrix_world)
    # Each glTF primitive is patched in place, keeping multi-material groups,
    # children and animation pivots intact.
    for slot in sorted({p.material_index for p in data.polygons}):
        copydata=data.copy();bm=bmesh.new();bm.from_mesh(copydata)
        bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index!=slot],context='FACES')
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
        bm.to_mesh(copydata);bm.free();mat=data.materials[slot];copydata.materials.clear();copydata.materials.append(mat)
        for p in copydata.polygons:p.material_index=0
        export=bpy.data.objects.new('interior '+obj.name+' slot '+str(slot),copydata);scene.collection.objects.link(export)
        if slot<len(source_materials[target_name]):
            export['as33ReplaceName']=target_name;export['as33MaterialSlot']=slot
            export['as33SourceMaterial']=source_materials[target_name][slot]
            if obj.name=='Instrument hood | padded upper lip':export['as33SourceMaterialAliases']=['AS33 quality | Dashboard | fine-grained crash pad | interior AO.001']
            if target_name=='Instrument panel and coaming':export['as33SourceMaterialAliases']=['AS33 quality | Dashboard | graphite anti-glare moulding | interior AO.002']
            targets.append({'name':target_name,'slot':slot})
        else:
            # Additional upholstery boxing stays bound to the native headrest.
            export['as33AttachTo']=obj.name;boxing_details.append(export.name)
        exports.append(export)
for obj in extras:
    data=bpy.data.meshes.new_from_object(obj.evaluated_get(deps),preserve_all_data_layers=True,depsgraph=deps);data.transform(obj.matrix_world)
    export=bpy.data.objects.new('detail '+obj.name,data);scene.collection.objects.link(export);export['as33AttachTo']=obj['as33AttachTo'];exports.append(export)
bpy.ops.object.select_all(action='DESELECT')
for obj in exports:obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'AS33-Me-interior-quality.glb'),export_format='GLB',use_selection=True,export_apply=True,export_animations=False,export_extras=True)
checks={};seat_checks={}
for obj in parts:
    if obj.name.startswith(('Shoulder harness ','Lap harness ')) and '|' not in obj.name:
        bm=bmesh.new();bm.from_mesh(obj.data)
        checks[obj.name]={'nonManifoldEdges':sum(not e.is_manifold for e in bm.edges),'zeroAreaFaces':sum(f.calc_area()<1e-14 for f in bm.faces),'volumeM3':bm.calc_volume(signed=True)};bm.free()
    if obj.name in ['Seat cushion','Reclined seat back','Adjustable headrest','Port | black flap handle','Port | blue airbrake handle']:
        bm=bmesh.new();bm.from_mesh(obj.data)
        points=[obj.matrix_world@v.co for v in obj.data.vertices]
        seat_checks[obj.name]={'euler':len(bm.verts)-len(bm.edges)+len(bm.faces),'nonManifoldEdges':sum(not e.is_manifold for e in bm.edges),'zeroAreaFaces':sum(f.calc_area()<1e-14 for f in bm.faces),'min':[min(p[i] for p in points) for i in range(3)],'max':[max(p[i] for p in points) for i in range(3)]};bm.free()
pan_console_overlap=seat_tree('Seat cushion').overlap(seat_tree('Stick | fixed gaiter mounting tunnel'))
report={'seatConsoleIntersectingFacePairs':len(pan_console_overlap),'pedals':pedal_report,'revision':57,'reference':'https://www.youtube.com/watch?v=FfcccIkrP2Q&t=123s','targets':targets,'added':[o.name for o in extras]+boxing_details,'harnessChecks':checks,'harnessFitChecks':fit_checks,'surfaceTechniques':{'padding':'Catmull-Clark quad lofts with saved editable cages','restraints':'Cubic endpoint NURBS drape guides'},'seatShapeChecks':seat_checks,'flapIndex':flap_index_report,'stick':stick_report,'ergonomicGrips':ergonomic_report,'controlMounts':mechanism_report,'sidewallFinish':sidewall_report,'sidewallShellFit':panel_fit_report,'panelDetails':panel_detail_report,'canopyFrame':canopy_frame_report,'dashboardCover':dashboard_cover_report,'dashboardRim':dashboard_rim_report,'photographicFinish':photographic_report,'textileMaps':textile_maps,'triangles':sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in exports if o.type=='MESH')}
report['dashboardWidthAudit']=json.loads((ROOT/'authoring/research/dashboard-width-audit.json').read_text())
(WORK/'interior-report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report),flush=True)
