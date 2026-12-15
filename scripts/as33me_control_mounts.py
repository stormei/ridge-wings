"""Visible AS33 control installation, fitted to the Me left-console photograph.
The concealed aircraft control circuit is deliberately not dimensioned here.
"""
import bpy, bmesh, math
from mathutils import Vector

def fitting_material(name,colour,roughness,metal=0):
    mat=bpy.data.materials.new('AS33 interior | '+name);mat.use_nodes=True
    shader=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value=(*colour,1);shader.inputs['Roughness'].default_value=roughness;shader.inputs['Metallic'].default_value=metal
    return mat

def control_box(vertices,faces,slots,minimum,maximum,slot=0):
    offset=len(vertices)
    for x,y,z in [(0,0,0),(1,0,0),(1,1,0),(0,1,0),(0,0,1),(1,0,1),(1,1,1),(0,1,1)]:
        vertices.append((minimum[0]+x*(maximum[0]-minimum[0]),minimum[1]+y*(maximum[1]-minimum[1]),minimum[2]+z*(maximum[2]-minimum[2])))
    for face in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:faces.append(tuple(offset+i for i in face));slots.append(slot)

def control_cylinder(vertices,faces,slots,start,end,radius,slot=0,steps=24):
    start,end=Vector(start),Vector(end);axis=(end-start).normalized();u=axis.cross(Vector((0,0,1)))
    if u.length<.01:u=axis.cross(Vector((0,1,0)))
    u.normalize();v=axis.cross(u);offset=len(vertices)
    for point in [start,end]:
        for i in range(steps):vertices.append(point+radius*(u*math.cos(i*math.tau/steps)+v*math.sin(i*math.tau/steps)))
    for i in range(steps):faces.append((offset+i,offset+(i+1)%steps,offset+steps+(i+1)%steps,offset+steps+i));slots.append(slot)
    faces.extend([tuple(offset+i for i in reversed(range(steps))),tuple(offset+steps+i for i in range(steps))]);slots.extend([slot,slot])

def install_control_mesh(obj,vertices,faces,slots,materials):
    data=bpy.data.meshes.new(obj.name+' | fitted mechanism');data.from_pydata(vertices,[],faces)
    for material in materials:data.materials.append(material)
    for polygon,slot in zip(data.polygons,slots):polygon.material_index=slot
    bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
    data.transform(obj.matrix_world.inverted());obj.data=data
    for modifier in list(obj.modifiers):obj.modifiers.remove(modifier)
    bevel=obj.modifiers.new('Small fitting edge breaks','BEVEL');bevel.width=.00025;bevel.segments=2

def add_control_detail(name,vertices,faces,slots,materials,parent,extras):
    obj=bpy.data.objects.new(name,bpy.data.meshes.new(name));bpy.context.scene.collection.objects.link(obj)
    install_control_mesh(obj,vertices,faces,slots,materials);obj['as33AttachTo']=parent;extras.append(obj)
    return obj

def rebuild_control_mounts(parts,extras):
    steel=fitting_material('airbrake polished guide rail',(.42,.46,.48),.27,.82)
    sleeve=fitting_material('airbrake sliding sleeve',(.07,.085,.09),.43,.65)
    shadow=fitting_material('control channel shadow',(.009,.013,.016),.87)
    rim=fitting_material('control channel edge',(.045,.057,.064),.55,.28)
    # Opening through the fitted liner: split at the real installation's
    # slot boundary so the rail is visible through an actual aperture.
    liner=bpy.data.objects['Port | fitted console liner'];liner.data=liner.data.copy()
    bm=bmesh.new();bm.from_mesh(liner.data);bm.transform(liner.matrix_world)
    for coordinate,axis in [(1.092,1),(1.312,1),(.503,2),(.530,2)]:
        point=Vector();point[axis]=coordinate;normal=Vector();normal[axis]=1
        bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),dist=.0000001,plane_co=point,plane_no=normal,clear_inner=False,clear_outer=False)
    removed=[f for f in bm.faces if 1.092<f.calc_center_median().y<1.312 and .503<f.calc_center_median().z<.530 and .245<f.calc_center_median().x<.285]
    bmesh.ops.delete(bm,geom=removed,context='FACES_ONLY')
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
    bm.transform(liner.matrix_world.inverted());bm.to_mesh(liner.data);bm.free()
    # The fixed trough and rail are attached to the fixed track. The sleeve
    # and neck are attached to the original animated airbrake carriage.
    vertices=[];faces=[];slots=[]
    for lo,hi,slot in [((.268,1.092,.503),(.273,1.312,.530),0),((.254,1.092,.503),(.270,1.312,.505),1),((.254,1.092,.528),(.270,1.312,.530),1),((.254,1.092,.505),(.270,1.096,.528),1),((.254,1.308,.505),(.270,1.312,.528),1)]:control_box(vertices,faces,slots,lo,hi,slot)
    install_control_mesh(bpy.data.objects['Airbrake | recessed slide channel'],vertices,faces,slots,[shadow,rim])
    for name,z in [('Airbrake | recessed slide channel | guide lip',.505),('Airbrake | recessed slide channel | guide lip.001',.528)]:
        vertices=[];faces=[];slots=[];control_cylinder(vertices,faces,slots,(.254,1.096,z),(.254,1.308,z),.00065)
        install_control_mesh(bpy.data.objects[name],vertices,faces,slots,[rim])
    vertices=[];faces=[];slots=[]
    control_cylinder(vertices,faces,slots,(.246,1.096,.517),(.246,1.308,.517),.0025)
    add_control_detail('Airbrake | exposed longitudinal guide rail',vertices,faces,slots,[steel],'Port airbrake track mount',extras)
    vertices=[];faces=[];slots=[]
    for y in [1.098,1.306]:control_cylinder(vertices,faces,slots,(.245,y,.517),(.270,y,.517),.004,0,20)
    add_control_detail('Airbrake | guide end retainers',vertices,faces,slots,[sleeve],'Port airbrake track mount',extras)
    vertices=[];faces=[];slots=[]
    control_cylinder(vertices,faces,slots,(.246,1.147,.517),(.246,1.171,.517),.0058,1,32)
    control_cylinder(vertices,faces,slots,(.246,1.159,.517),(.2215,1.159,.509),.0038,0,24)
    install_control_mesh(bpy.data.objects['Port | airbrake linkage'],vertices,faces,slots,[steel,sleeve])
    # Raised slider shoe seats the existing trim knob inside a shallow channel.
    vertices=[];faces=[];slots=[]
    control_box(vertices,faces,slots,(.256,1.325,.4179),(.264,1.403,.4193))
    control_box(vertices,faces,slots,(.255,1.325,.4193),(.256,1.403,.422))
    control_box(vertices,faces,slots,(.264,1.325,.4193),(.265,1.403,.422))
    install_control_mesh(bpy.data.objects['Trim indicator | travel slot'],vertices,faces,slots,[shadow])
    vertices=[];faces=[];slots=[];control_box(vertices,faces,slots,(.255,1.358,.4205),(.265,1.370,.423))
    add_control_detail('Trim | sliding indicator shoe',vertices,faces,slots,[sleeve],'Cockpit trim indicator',extras)
    # Manufacturer's close-up: dark polished moulded paddles carry separate
    # red/white printed faces; both stay on their original independent pivots.
    paddle_material=fitting_material('canopy catch polished moulding',(.013,.017,.02),.32)
    shader=next(n for n in paddle_material.node_tree.nodes if n.type=='BSDF_PRINCIPLED');shader.inputs['Coat Weight'].default_value=.12;shader.inputs['Coat Roughness'].default_value=.25
    for obj in list(bpy.context.scene.objects):
        if obj.type!='MESH':continue
        if obj.name.startswith('Canopy catch | paddle'):
            obj.data=obj.data.copy();obj.data.materials.clear();obj.data.materials.append(paddle_material)
            for polygon in obj.data.polygons:polygon.material_index=0;polygon.use_smooth=True
            parts.append(obj)
        elif obj.name.startswith('Canopy catch | coloured pictogram'):
            obj.data=obj.data.copy();material=obj.data.materials[0].copy();material.name='AS33 interior | satin printed film | '+obj.name
            shader=next(n for n in material.node_tree.nodes if n.type=='BSDF_PRINCIPLED');shader.inputs['Roughness'].default_value=.56;shader.inputs['Metallic'].default_value=0
            obj.data.materials.clear();obj.data.materials.append(material);parts.append(obj)
    return {'linerFacesRemoved':len(removed),'railRadiusM':.0025,'railStart':[.246,1.096,.517],'railEnd':[.246,1.308,.517],'gripNeckEnd':[.2215,1.159,.509],'railFixedParent':'Port airbrake track mount','neckMovingParent':'Airbrake carriage','confidence':'Visible installation fitted to real AS33 Me photograph; concealed control runs and dimensions unverified'}
