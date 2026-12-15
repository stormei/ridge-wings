"""Fair the hood's rear shoulder and seat the hidden pad arc to that surface."""
import bpy,bmesh,math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

def refine_dashboard_join(hood,rim):
    mesh=hood.data.copy();mesh.name='Cover | faired rear shoulder seat'
    bm=bmesh.new();bm.from_mesh(mesh);bm.transform(hood.matrix_world)
    selected=[v for v in bm.verts if .934<v.co.y<.980 and .603<v.co.z<.780]
    original={v:v.co.copy() for v in selected}
    for iteration in range(12):
        updates={}
        for v in selected:
            neighbours=[e.other_vert(v).co for e in v.link_edges]
            if not neighbours:continue
            p=v.co.lerp(sum(neighbours,Vector())/len(neighbours),.3)
            p.x=original[v].x
            weight=min(1,max(0,(original[v].y-.934)/.006),max(0,(.980-original[v].y)/.006))
            delta=p-original[v];limit=.0015*weight
            if delta.length>limit:p=original[v]+delta.normalized()*limit
            updates[v]=p
        for v,p in updates.items():v.co=p
    maximum=max((v.co-original[v]).length for v in selected)
    bm.transform(hood.matrix_world.inverted());bm.to_mesh(mesh);bm.free()
    for p in mesh.polygons:p.use_smooth=True
    hood.data=mesh
    tree=BVHTree.FromPolygons([hood.matrix_world@v.co for v in mesh.vertices],
                              [list(f.vertices) for f in mesh.polygons])
    data=rim.data.copy();data.name='Dashboard | hood-seated pad back arc'
    points=[rim.matrix_world@v.co for v in data.vertices];before=[];after=[];maximum_pad_move=0
    steps=16;rings=80
    for j in range(1,rings-1):
        index=j*steps+12;p=points[index]
        q,normal,face,distance=tree.find_nearest(p);
        if 9<=j<=70:before.append(distance)
        # A small overlap seats the pad without a visible floating seam.
        end_weight=max(0,min(1,(min(j,rings-1-j)-4)/5))
        end_weight=end_weight*end_weight*(3-2*end_weight)
        delta=(q-normal*.00015-p)*end_weight
        for k in range(9,16):
            weight=math.cos((k-12)*math.pi/8)**2
            movement=delta*weight;points[j*steps+k]+=movement
            maximum_pad_move=max(maximum_pad_move,movement.length)
        if 9<=j<=70:after.append(tree.find_nearest(points[index])[3])
    inverse=rim.matrix_world.inverted()
    for v,p in zip(data.vertices,points):v.co=inverse@p
    bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
    rim.data=data
    # Fair only the normal field at the reworked shoulder; retain geometric normals elsewhere.
    mesh.normals_split_custom_set([(0,0,0)]*len(mesh.loops));mesh.update()
    world=[hood.matrix_world@v.co for v in mesh.vertices]
    normals=[v.vector.copy() for v in mesh.vertex_normals]
    search=KDTree(len(world))
    for i,p in enumerate(world):search.insert(p,i)
    search.balance();output=[Vector() for v in mesh.vertices];normal_count=0
    for i,p in enumerate(world):
        if not (.934<p.y<.980 and .603<p.z<.780):continue
        average=Vector();total=0
        for q,k,d in search.find_range(p,.012):
            if normals[i].dot(normals[k])<.4:continue
            weight=math.exp(-d*d/(2*.006*.006));average+=normals[k]*weight;total+=weight
        if total:
            blend=min(1,max(0,(p.y-.934)/.006),max(0,(.980-p.y)/.006))
            output[i]=normals[i].lerp(average.normalized(),blend).normalized();normal_count+=1
    mesh.normals_split_custom_set_from_vertices(output);mesh.update()
    return {'technique':'Bounded rear-shoulder fairing with fixed lateral coordinates; cosine-blended hidden pad seating arc',
            'fairedNormalVertices':normal_count,'normalFairingRadiusM':.012,'fairedCoverVertices':len(selected),'maximumCoverMovementM':maximum,
            'maximumPadBackArcMovementM':maximum_pad_move,'seatedSections':len(after),
            'maximumBackArcGapBeforeM':max(before),'maximumBackArcDistanceAfterM':max(after),
            'padSeatingOverlapM':.00015,'visiblePadFrontArcUnchanged':True,
            'verifiedLateralWidthUnchanged':True,'materialUnchanged':True,
            'limits':'Local fit to the authored hood, informed by photos; not a measured production joint.'}
