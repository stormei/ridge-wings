"""Top-ledge flap scale and thin contour-following pointer, fitted to the Me photo."""
import bpy, bmesh, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def rebuild_flap_index():
    label=bpy.data.objects['Flap selector | detent scale backing']
    liner=bpy.data.objects['Port | fitted console liner']
    tree=BVHTree.FromPolygons([liner.matrix_world@v.co for v in liner.data.vertices],[list(p.vertices) for p in liner.data.polygons])
    # Separate the number strip from the lower pictogram row in the existing
    # atlas. Keep the pictograms on the upright fascia and reuse the artwork.
    cut_v=1-80/210;cut_z=.5335+.021*cut_v
    bm=bmesh.new();bm.from_mesh(label.data);bm.transform(label.matrix_world)
    bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),dist=1e-7,plane_co=Vector((0,0,cut_z)),plane_no=Vector((0,0,1)),clear_outer=True,clear_inner=False)
    uv_layer=bm.loops.layers.uv.active
    vertices=[];faces=[];uvs=[]
    for face in bm.faces:
        indices=[];coordinates=[]
        for loop in face.loops:
            indices.append(len(vertices));vertices.append(loop.vert.co.copy());coordinates.append(tuple(loop[uv_layer].uv))
        faces.append(tuple(indices));uvs.append(coordinates)
    bm.free()
    offset=len(vertices);columns=5;rows=32
    for j in range(rows+1):
        u=j/rows;y=1.241-.128*u
        for i,x in enumerate([.2665,.2675,.2695,.2725,.2749]):
            hit,normal,index,distance=tree.ray_cast(Vector((x,y,.65)),Vector((0,0,-1)),.15)
            z=hit.z if hit is not None else .557
            vertices.append((x,y,z+.00022))
    for j in range(rows):
        for i in range(columns-1):
            face=(offset+j*columns+i,offset+(j+1)*columns+i,offset+(j+1)*columns+i+1,offset+j*columns+i+1)
            faces.append(face)
            coordinates=[]
            for index in face:
                p=Vector(vertices[index]);coordinates.append(((1.241-p.y)/.128,cut_v+(p.x-.2665)/.0084*(1-cut_v)))
            uvs.append(coordinates)
    label_height_min=min(p[2] for p in vertices[offset:])
    data=bpy.data.meshes.new('Flap scale | top ledge and upright pictograms');data.from_pydata(vertices,[],faces);data.materials.append(label.data.materials[0])
    uv=data.uv_layers.new(name='Printed flap scale')
    for polygon,coordinates in zip(data.polygons,uvs):
        polygon.use_smooth=True
        for index,coordinate in zip(polygon.loop_indices,coordinates):uv.data[index].uv=coordinate
    data.transform(label.matrix_world.inverted());label.data=data
    # Keep the black lower elbow. The white section has exactly one 90-degree
    # bend over the panel edge, followed by a straight tapered index above
    # the flap scale. No intermediate shoulder bend or curved return.
    bend_radius=.0008;travel_y=(1.1175,1.2365)
    path=[];widths=[];white=[]
    def add_point(x,z,width,is_white=False):
        path.append(Vector((x,1.1855,z)));widths.append(width);white.append(is_white)
    add_point(.242,.5347,.010)
    add_point(.250,.5347,.009)
    add_point(.2582,.5347,.007)
    for step in range(1,7):
        angle=step*math.pi/12
        add_point(.2582+bend_radius*math.sin(angle),.5355-bend_radius*math.cos(angle),.007)
    for z,width in [(.540,.0068),(.545,.0063),(.5495,.0058)]:
        add_point(.259,z,width)
    for z in [.551,.553,.555,.5577]:
        add_point(.259,z,.0054,True)
    for step in range(1,7):
        angle=step*math.pi/12
        add_point(.2598-bend_radius*math.cos(angle),.5577+bend_radius*math.sin(angle),.0054,True)
    for step in range(1,15):
        t=step/14
        add_point(.2598+.014*t,.5585,.0054*(1-t)+.0008*t,True)
    vertices=[];faces=[];slots=[];thickness=.0012
    for i,point in enumerate(path):
        tangent=(path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized();normal=tangent.cross(Vector((0,1,0))).normalized()
        for side,edge in [(-1,-1),(-1,1),(1,1),(1,-1)]:vertices.append(point+normal*(side*thickness*.5)+Vector((0,edge*widths[i]*.5,0)))
    for j in range(len(path)-1):
        for k in range(4):faces.append((j*4+k,j*4+(k+1)%4,(j+1)*4+(k+1)%4,(j+1)*4+k));slots.append(int(white[j]))
    faces.extend([(3,2,1,0),tuple((len(path)-1)*4+i for i in range(4))]);slots.extend([0,1])
    arm=bpy.data.objects['Port | flap lever bent arm'];materials=list(arm.data.materials)
    data=bpy.data.meshes.new('Flap selector | thin formed blade');data.from_pydata(vertices,[],faces)
    for material in materials:data.materials.append(material)
    for polygon,slot in zip(data.polygons,slots):polygon.material_index=slot;polygon.use_smooth=True
    bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
    data.transform(arm.matrix_world.inverted());arm.data=data
    for modifier in list(arm.modifiers):arm.modifiers.remove(modifier)
    bevel=arm.modifiers.new('Formed pointer edge radius','BEVEL');bevel.width=.00014;bevel.segments=3
    grip=bpy.data.objects['Port | black flap handle']
    satin=grip.data.materials[0].copy();satin.name='AS33 flap | soft satin moulded grip'
    shader=next(n for n in satin.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Roughness'].default_value=.49
    grip.data.materials[0]=satin;arm.data.materials[0]=satin
    return {'bladeThicknessM':thickness,'armBendCount':2,'whitePointerBendCount':1,'whitePointerBendDegrees':90,'whitePointerTopZM':.5585,'blackArmBendDegrees':90,'blackArmBendRadiusM':bend_radius,'pointerDirection':'one white elbow over panel, straight tip above flap label','flapTravelYM':travel_y,'numberStripSurface':'upper ledge','numberStripX':[.2665,.2749],'numberStripEdgeShiftM':.0015,'numberStripMinZM':label_height_min,'atlasCutV':cut_v}
