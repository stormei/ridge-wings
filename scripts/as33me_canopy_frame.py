"""Visible AS33 mating frame reconstruction.

Native seal/glazing paths fix the seat location. The manufacturer handle
close-up and real Me video at 03:34 guide the visible cross sections. Revision-56 curved handle strips were rejected.
These are fitted simulator dimensions, not production or concealed mechanisms.
"""
import bpy,bmesh,math
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree

def frame_mesh(name,vertices,faces,material,parent=None):
    mesh=bpy.data.meshes.new(name+' | closed quad loft');mesh.from_pydata(vertices,[],faces)
    mesh.materials.append(material)
    bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(mesh);bm.free()
    for polygon in mesh.polygons:polygon.use_smooth=True
    obj=bpy.data.objects.new(name,mesh);bpy.context.scene.collection.objects.link(obj)
    if parent:obj.parent=parent
    obj.matrix_world=Matrix.Identity(4)
    return obj

def seat_path(source,count=128):
    points=[source.matrix_world@v.co for v in source.data.vertices]
    edges=[(points[e.vertices[0]],points[e.vertices[1]]) for e in source.data.edges]
    centre=Vector((0,(min(p.y for p in points)+max(p.y for p in points))*.5,0))
    path=[]
    for j in range(count):
        a=math.tau*j/count;radial=Vector((math.cos(a),math.sin(a),0));normal=Vector((-radial.y,radial.x,0));hits=[]
        for first,second in edges:
            sa=(first-centre).dot(normal);sb=(second-centre).dot(normal)
            if sa*sb<=0 and abs(sa-sb)>1e-10:
                p=first.lerp(second,sa/(sa-sb))
                if (p-centre).dot(radial)>.02:hits.append(p)
        if not hits:raise RuntimeError('Missing native seat section '+str(j))
        lo=min((p-centre).dot(radial) for p in hits);hi=max((p-centre).dot(radial) for p in hits)
        p=centre+radial*((lo+hi)*.5);p.z=(min(q.z for q in hits)+max(q.z for q in hits))*.5
        path.append(p)
    return path

def seat_loft(name,path,profile,material,parent=None):
    vertices=[];faces=[];count=len(path);steps=len(profile)
    for j,p in enumerate(path):
        tangent=(path[(j+1)%count]-path[(j-1)%count]).normalized()
        a=math.tau*j/count;radial=Vector((-math.cos(a),-math.sin(a),0));projected=radial-tangent*radial.dot(tangent);projected.normalize()
        front=max(0,min(1,(.75-p.y)/.15))
        inward=(radial*front+projected*(1-front)).normalized()
        up=(Vector((0,0,1))*front+tangent.cross(inward)*(1-front)).normalized()
        for r,h in profile:
            if 'moulded mating' in name:h-=.0065*front*max(0,min(1,(r-.006)/.005))
            vertices.append(p+inward*r+up*h)
    for j in range(count):
        for k in range(steps):faces.append((j*steps+k,j*steps+(k+1)%steps,((j+1)%count)*steps+(k+1)%steps,((j+1)%count)*steps+k))
    return frame_mesh(name,vertices,faces,material,parent)

def frame_health(obj):
    bm=bmesh.new();bm.from_mesh(obj.data)
    result={'nonManifoldEdges':sum(not e.is_manifold for e in bm.edges),'zeroAreaFaces':sum(f.calc_area()<1e-14 for f in bm.faces)}
    bm.free();obj.data.calc_loop_triangles();result['triangles']=len(obj.data.loop_triangles)
    return result

def rebuild_canopy_frame(parts,extras):
    hinge=bpy.data.objects['Forward canopy hinge'];old=bpy.data.objects['Canopy inner perimeter frame'];gasket=bpy.data.objects['Canopy gasket']
    fixed_path=seat_path(gasket);path=fixed_path
    mat=old.data.materials[0]
    # A moulded satin frame rather than reflective rail alloy.
    shader=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Roughness'].default_value=.55;shader.inputs['Metallic'].default_value=0
    profile=[(.002,.004),(.007,.0035),(.027,.0035),(.030,.005),(.030,.009),(.028,.0115),(.020,.0115),(.010,.0075)]
    profile=[(r+.004,h) for r,h in profile]
    candidate=seat_loft('Canopy frame | moulded mating section',path,profile,mat,hinge)
    # Fair the inboard edge over the existing asymmetric lining. This is
    # sub-centimetre seating clearance, not an extension toward the dashboard.
    wall_trees=[]
    for name in ['Port | fitted console liner','Starboard | fitted console liner']:
        wall=bpy.data.objects[name];wall_trees.append(BVHTree.FromPolygons([wall.matrix_world@v.co for v in wall.data.vertices],[list(f.vertices) for f in wall.data.polygons]))
    lifts=[];steps=len(profile)
    for j in range(len(path)):
        lift=0.0
        for vertex in candidate.data.vertices[j*steps:(j+1)*steps]:
            p=vertex.co
            if .70<p.y<1.30:
                for tree in wall_trees:
                    hit,normal,index,distance=tree.ray_cast(p+Vector((0,0,.04)),Vector((0,0,-1)),.08)
                    if hit is not None:lift=max(lift,min(.009,max(0,hit.z+.0008-p.z)))
        lifts.append(lift)
    fair_lifts=[max(lifts[(j-1)%len(path)],lifts[j],lifts[(j+1)%len(path)]) for j in range(len(path))]
    for j,lift in enumerate(fair_lifts):
        for k,vertex in enumerate(candidate.data.vertices[j*steps:(j+1)*steps]):vertex.co.z+=lift*max(0,min(1,(profile[k][0]-.002)/.005))
    for iteration in range(5):
        affected=set()
        for edge in candidate.data.edges:
            a,b=[candidate.data.vertices[i].co for i in edge.vertices];delta=b-a
            if delta.length<2e-5:continue
            for tree in wall_trees:
                hit,normal,index,distance=tree.ray_cast(a+delta.normalized()*1e-5,delta.normalized(),delta.length-2e-5)
                if hit is not None:
                    for i in edge.vertices:affected.add(i//steps)
        if not affected:break
        for j in affected:
            fair_lifts[j]+=.0012
            for k,vertex in enumerate(candidate.data.vertices[j*steps:(j+1)*steps]):vertex.co.z+=.0012*max(0,min(1,(profile[k][0]-.002)/.005))
    candidate.data.update()
    glass=bpy.data.objects['Canopy • faired acrylic']
    glass_tree=BVHTree.FromPolygons([glass.matrix_world@v.co for v in glass.data.vertices],[list(f.vertices) for f in glass.data.polygons])
    drops=[]
    for j in range(len(path)):
        drop=0.0
        for k in range(steps):
            p=candidate.data.vertices[j*steps+k].co
            q=candidate.data.vertices[((j+1)%len(path))*steps+k].co
            r=candidate.data.vertices[j*steps+(k+1)%steps].co
            samples=[p,p.lerp(q,.25),p.lerp(q,.5),p.lerp(q,.75),p.lerp(r,.5)]
            for point in samples:
                hit,normal,index,distance=glass_tree.ray_cast(Vector((point.x,point.y,0)),Vector((0,0,1)),1.5)
                if hit is not None:drop=max(drop,point.z-hit.z+.0012)
        drops.append(max(0,drop))
    fair_drops=[max(drops[(j-1)%len(path)],drops[j],drops[(j+1)%len(path)]) for j in range(len(path))]
    for j,drop in enumerate(fair_drops):
        for vertex in candidate.data.vertices[j*steps:(j+1)*steps]:vertex.co.z-=drop
    candidate.data.update()
    old.data=candidate.data
    for modifier in list(old.modifiers):old.modifiers.remove(modifier)
    bpy.data.objects.remove(candidate,do_unlink=True)
    if old not in parts:parts.append(old)
    white=bpy.data.materials.new('AS33 interior | canopy mating ledge gelcoat');white.use_nodes=True
    p=next(n for n in white.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value=(.70,.72,.71,1);p.inputs['Roughness'].default_value=.42
    ledge_profile=[(-.002,-.006),(-.002,-.011),(.002,-.014),(.022,-.014),(.026,-.012),(.027,-.008),(.024,-.0055),(.002,-.0055)]
    ledge_profile=[(r,h-.0015) for r,h in ledge_profile]
    ledge=seat_loft('Canopy interface | fixed mating ledge',fixed_path,ledge_profile,white)
    for j,drop in enumerate(fair_drops):
        for vertex in ledge.data.vertices[j*len(ledge_profile):(j+1)*len(ledge_profile)]:vertex.co.z-=drop
    ledge.data.update()
    ledge['as33AttachTo']='Canopy gasket';extras.append(ledge)
    seal_profile=[(.006+.004*math.cos(k*math.tau/8),-.0015+.0053*math.sin(k*math.tau/8)) for k in range(8)]
    seal=seat_loft('Canopy frame | continuous weather seal',fixed_path,seal_profile,gasket.data.materials[0])
    for j,drop in enumerate(fair_drops):
        for vertex in seal.data.vertices[j*8:(j+1)*8]:vertex.co.z-=drop
    gasket.data=seal.data;bpy.data.objects.remove(seal,do_unlink=True)
    if gasket not in parts:parts.append(gasket)
    report={'referencePhoto':'https://www.alexander-schleicher.de/wp-content/uploads/2020/05/AS-33-007-Detail-Haubengriffe-WEB.jpg',
            'referenceVideo':'https://www.youtube.com/watch?v=kljXAk5-f2k&t=214s',
            'method':'Native seat-path sections and closed quad frame loft; native compact catch carriers retained',
            'limits':'Visible cross sections and strip contours are photo-fitted estimates. Native hinge, latch pivots, glazing and panel positions retained. Concealed mechanisms not reconstructed.',
            'frame':frame_health(old),'fixedLedge':frame_health(ledge),'seal':frame_health(gasket),'strips':{},'stripContacts':[],'dashboardMoved':False,'maximumLocalSeatingLiftM':max(fair_lifts),'maximumGlazingSeatingDropM':max(fair_drops)}
    # Revision 57: curved handle-to-fascia extensions rejected.
    # Preserve the native compact catch carriers; no gap filler.
    report['stripsRemoved']=True
    report['stripContacts']=[]
    return report
