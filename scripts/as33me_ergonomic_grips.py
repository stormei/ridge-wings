"""Asymmetric subdivision grip cages, fitted to the photographed Me controls."""
import bpy, bmesh, math
from mathutils import Vector

def ergonomic_grip(obj,kind):
    black=kind=='palm'
    # Fixed neutral datums keep the reshaping independent from prior bounds.
    centre=Vector((.2138,1.1848,.5366) if black else (.2215,1.1597,.47972))
    axis=Vector((-1,.12,.05) if black else (-.09,.04,-1)).normalized()
    profile=([(0,.004),(.004,.008),(.010,.011),(.017,.0118),(.024,.0102),(.031,.0091),(.039,.0112),(.046,.0126),(.051,.0115),(.054,.009),(.055,.006)] if black else
             [(0,.0048),(.004,.008),(.010,.0096),(.018,.0095),(.028,.0090),(.038,.0088),(.048,.0095),(.056,.0113),(.061,.0108),(.064,.0075),(.065,.003)])
    length=profile[-1][0];root=centre-axis*length*.5
    u=axis.cross(Vector((0,1,0))).normalized();v=axis.cross(u)
    steps=12;vertices=[];faces=[]
    for distance,radius in profile:
        t=distance/length
        sweep=v*((.0022 if black else .0008)*math.sin(math.pi*t))
        for i in range(steps):
            angle=i*math.tau/steps;c=math.cos(angle);s=math.sin(angle)
            if black:
                # A low palm crown, broad fore/aft pad and one thumb saddle.
                transverse=.76*radius*c
                longitudinal=1.55*radius*s
                longitudinal*=1-.30*math.exp(-((t-.46)/.23)**2)*max(0,s)**4
                transverse+=.0009*math.sin(math.pi*t)**2*max(0,c)**2
            else:
                # Rounded oval/rectangle section, curved back and a shallow
                # continuous finger hollow; the heel prevents hand slip.
                transverse=radius*math.copysign(abs(c)**.86,c)
                longitudinal=radius*1.12*math.copysign(abs(s)**.86,s)
                transverse*=1-.08*math.exp(-((t-.46)/.29)**2)*max(0,c)**4
                longitudinal+=.0011*math.sin(math.pi*t)**2
            vertices.append(root+axis*distance+sweep+u*transverse+v*longitudinal)
    for j in range(len(profile)-1):
        for i in range(steps):faces.append((j*steps+i,j*steps+(i+1)%steps,(j+1)*steps+(i+1)%steps,(j+1)*steps+i))
    faces.extend([tuple(reversed(range(steps))),tuple((len(profile)-1)*steps+i for i in range(steps))])
    data=bpy.data.meshes.new(obj.name+' | ergonomic quad cage');data.from_pydata(vertices,[],faces)
    data.materials.append(obj.data.materials[0])
    for polygon in data.polygons:polygon.use_smooth=True
    uv=data.uv_layers.new(name='Moulding grain')
    for polygon in data.polygons:
        angular=[data.loops[i].vertex_index%steps for i in polygon.loop_indices];seam=0 in angular and steps-1 in angular
        for i in polygon.loop_indices:
            vertex=data.loops[i].vertex_index;angle=vertex%steps
            uv.data[i].uv=((steps if seam and angle==0 else angle)/steps*4,profile[vertex//steps][0]/length*5)
    bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
    data.transform(obj.matrix_world.inverted())
    collection=bpy.data.collections.get('Authoring | ergonomic grip cages')
    if collection is None:
        collection=bpy.data.collections.new('Authoring | ergonomic grip cages');bpy.context.scene.collection.children.link(collection)
    cage=obj.copy();cage.data=data;cage.name='Ergonomic cage | '+obj.name
    collection.objects.link(cage)
    for modifier in list(cage.modifiers):cage.modifiers.remove(modifier)
    modifier=cage.modifiers.new('Asymmetric palm and finger contours','SUBSURF');modifier.levels=2;modifier.render_levels=2
    # Light fairing removes local rings from the control-station spacing,
    # retaining the thumb saddle and attachment shoulder.
    fair=cage.modifiers.new('Moulded surface fairing','SMOOTH');fair.factor=.22;fair.iterations=3
    bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get()
    obj.data=bpy.data.meshes.new_from_object(cage.evaluated_get(deps),preserve_all_data_layers=True,depsgraph=deps)
    for modifier in list(obj.modifiers):obj.modifiers.remove(modifier)
    obj['sidewallGripTechnique']='Asymmetric Catmull-Clark ergonomic cage, level 2'
    cage.hide_render=True;cage.hide_set(True)
    return {'kind':kind,'datum':list(centre),'cage':cage.name,'subdivisionLevel':2}

def rebuild_ergonomic_grips():
    return {name:ergonomic_grip(bpy.data.objects[name],kind) for name,kind in [('Port | black flap handle','palm'),('Port | blue airbrake handle','finger')]}
