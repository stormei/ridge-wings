"""Side controls: restrained polymer, satin metal and conforming printed film.
Reference: FfcccIkrP2Q at 02:35, preserving native control pivots and labels.
"""
import bpy, bmesh, math
from mathutils import Vector

def loft_control_grip(obj,profile,axis,metal_start=None,metal_band=None):
    # Closed elliptical rings preserve the native grip datum and pivot.
    points=[obj.matrix_world@v.co for v in obj.data.vertices]
    centre=Vector(tuple((min(p[i] for p in points)+max(p[i] for p in points))*.5 for i in range(3)))
    if axis is None:
        axis=Vector((1,1,1)).normalized()
        for iteration in range(16):
            direction=Vector()
            for point in points:
                delta=point-centre;direction+=delta*delta.dot(axis)
            axis=direction.normalized()
    axis=Vector(axis).normalized();length=profile[-1][0]
    root=centre-axis*length*.5;u=axis.cross(Vector((0,1,0))).normalized();v=axis.cross(u)
    vertices=[];faces=[];slots=[];steps=40
    # Smoothstep radius interpolation removes the lathed segment shoulders.
    rings=[]
    for j,((a,ra),(b,rb)) in enumerate(zip(profile,profile[1:])):
        for k in range(2):
            t=k/2;w=t*t*(3-2*t);rings.append((a+(b-a)*t,ra+(rb-ra)*w))
    rings.append(profile[-1])
    for distance,radius in rings:
        for i in range(steps):
            angle=i*math.tau/steps
            vertices.append(root+axis*distance+u*(radius*.91*math.cos(angle))+v*(radius*1.08*math.sin(angle)))
    for j in range(len(rings)-1):
        for i in range(steps):
            faces.append((j*steps+i,j*steps+(i+1)%steps,(j+1)*steps+(i+1)%steps,(j+1)*steps+i))
            middle=(rings[j][0]+rings[j+1][0])*.5
            is_metal=(metal_start is not None and middle>=metal_start) or (metal_band is not None and metal_band[0]<=middle<=metal_band[1])
            slots.append(1 if is_metal else 0)
    faces.extend([tuple(reversed(range(steps))),tuple((len(rings)-1)*steps+i for i in range(steps))]);slots.extend([0,1 if metal_start is not None else 0])
    materials=list(obj.data.materials);data=bpy.data.meshes.new(obj.name+' | continuous grip loft');data.from_pydata(vertices,[],faces)
    for mat in materials:data.materials.append(mat)
    for p,slot in zip(data.polygons,slots):p.material_index=slot;p.use_smooth=len(p.vertices)==4
    uv=data.uv_layers.new(name='Grip moulding grain')
    for loop in data.loops:
        ring=loop.vertex_index//steps;angle=loop.vertex_index%steps
        uv.data[loop.index].uv=(angle/steps*4,rings[ring][0]/length*5)
    bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
    data.transform(obj.matrix_world.inverted());obj.data=data
    obj['sidewallGripTechnique']='Closed elliptical loft with softened shoulders'

def side_material(name,colour,roughness,metal=0):
    mat=bpy.data.materials.new('AS33 interior | '+name);mat.use_nodes=True
    shader=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value=(*colour,1)
    shader.inputs['Roughness'].default_value=roughness;shader.inputs['Metallic'].default_value=metal
    shader.inputs['Specular IOR Level'].default_value=.30
    grain=bpy.data.images.get('AS33 interior | fine leather normal')
    if grain and 'grip' in name:
        tex=mat.node_tree.nodes.new('ShaderNodeTexImage');tex.image=grain
        normal=mat.node_tree.nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.075
        mat.node_tree.links.new(tex.outputs['Color'],normal.inputs['Color']);mat.node_tree.links.new(normal.outputs['Normal'],shader.inputs['Normal'])
        image=bpy.data.images.new(name+' | moulding roughness',width=64,height=64);image.colorspace_settings.name='Non-Color'
        pixels=[]
        for y in range(64):
            for x in range(64):
                variation=.018*math.sin(x*1.79+y*2.13)+.012*math.sin(x*.31-y*.43)
                r=max(0,min(1,roughness+variation));pixels.extend((r,r,r,1))
        image.pixels.foreach_set(pixels);image.pack()
        texture=mat.node_tree.nodes.new('ShaderNodeTexImage');texture.image=image
        mat.node_tree.links.new(texture.outputs['Color'],shader.inputs['Roughness'])
    return mat

def refine_sidewalls(parts):
    polymer=side_material('fine satin control grip',(.025,.030,.032),.44)
    blue=side_material('satin blue airbrake grip',(.012,.035,.24),.48)
    yellow=side_material('warm yellow release grip',(.74,.53,.022),.47)
    green=side_material('green trim thumb grip',(.018,.30,.085),.53)
    metal=side_material('satin nickel handle ends',(.44,.47,.48),.33,.78)
    rail=side_material('brushed control guide',(.17,.20,.22),.43,.65)
    recess=side_material('matte control recess',(.017,.022,.025),.82)
    index=side_material('ivory selector index',(.78,.80,.76),.68)
    assignments={
        'Port | black flap handle':[polymer],
        'Port | blue airbrake handle':[blue],
        'Port | yellow tow release':[yellow,metal],
        'Port | flap lever bent arm':[polymer,index],
        'Port | airbrake linkage':[rail],
        'Tow release | sliding wire':[metal],
        'Trim indicator | thumb slider':[green],
        'Trim indicator | guide plate':[recess],
        'Trim indicator | travel slot':[recess],
        'Flap | recessed slide channel':[recess],
        'Flap | recessed slide channel | guide lip':[rail],
        'Airbrake | recessed slide channel':[recess,rail],
        'Airbrake | recessed slide channel | guide lip':[rail],
        'Airbrake | recessed slide channel | guide lip.001':[rail],
    }
    changed=[]
    for name,materials in assignments.items():
        obj=bpy.data.objects.get(name)
        if obj is None or obj.type!='MESH':continue
        obj.data=obj.data.copy();slots=[p.material_index for p in obj.data.polygons]
        obj.data.materials.clear()
        for mat in materials:obj.data.materials.append(mat)
        for p,slot in zip(obj.data.polygons,slots):p.material_index=min(slot,len(materials)-1)
        bm=bmesh.new();bm.from_mesh(obj.data)
        bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.000005)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(obj.data);bm.free()
        if 'handle' in name or 'tow release' in name or 'thumb slider' in name:
            for p in obj.data.polygons:p.use_smooth=True
        else:
            bevel=obj.modifiers.new('Soft control machining edges','BEVEL');bevel.width=.00045;bevel.segments=3
        if name=='Port | black flap handle':
            # The real Me photograph shows an all-black moulded palm grip.
            loft_control_grip(obj,[(0,.004),(.004,.008),(.012,.0106),(.022,.0109),(.032,.0097),(.044,.0102),(.051,.0104),(.053,.0094),(.054,.0094),(.055,.0085)],(-1,.12,.05))
        elif name=='Port | blue airbrake handle':
            loft_control_grip(obj,[(0,.006),(.004,.0092),(.012,.0100),(.026,.0088),(.044,.0084),(.055,.0105),(.061,.011),(.064,.009)],(-.09,.04,-1))
        elif name=='Port | yellow tow release':
            # Preserve the original rotated cable axis; soften the two thumb
            # lobes into a narrow waist and seat the collar in that waist.
            loft_control_grip(obj,[(0,.0018),(.001,.005),(.003,.0073),(.006,.007),(.012,.0051),(.023,.0048),(.025,.006),(.029,.006),(.031,.0048),(.042,.0051),(.048,.007),(.051,.0073),(.053,.005),(.054,.0018)],None,metal_band=(.025,.029))
        parts.append(obj);changed.append(name)
    decals=[]
    for name in ['Flap selector | detent scale backing','Tow release | hook pictogram','Ballast | valve placard']:
        obj=bpy.data.objects.get(name)
        if obj is None:continue
        obj.data=obj.data.copy()
        source=obj.data.materials[0];mat=source.copy();mat.name='AS33 interior | satin printed film | '+name
        shader=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        for link in list(mat.node_tree.links):
            if link.to_node==shader and link.to_socket.name in ['Metallic','Roughness','Normal']:mat.node_tree.links.remove(link)
        shader.inputs['Roughness'].default_value=.73;shader.inputs['Metallic'].default_value=0
        shader.inputs['Specular IOR Level'].default_value=.22
        obj.data.materials.clear();obj.data.materials.append(mat)
        # Keep the source artwork, alpha silhouette, UVs and traced fascia fit.
        for p in obj.data.polygons:p.material_index=0
        parts.append(obj);decals.append(name)
    return {'referenceTimeS':155,'controls':changed,'printedFilms':decals}
