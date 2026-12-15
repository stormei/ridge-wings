"""Independent quad-loft cover candidate; the original hood remains preserved.
The fascia and instruments are separate objects and are never modified here.
"""
import bpy,bmesh,math,bisect,json,struct
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import intersect_ray_tri

def extend_dashboard_cover(parts):
    source=bpy.data.objects['Instrument panel and coaming'];root_y=.936
    original=[source.matrix_world@v.co for v in source.data.vertices]
    bm=bmesh.new();bm.from_mesh(source.data);bm.transform(source.matrix_world)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-6)
    boundary=[e for e in bm.edges if e.is_boundary]
    if boundary:bmesh.ops.holes_fill(bm,edges=boundary,sides=0)
    boundary=[e for e in bm.edges if e.is_boundary]
    if boundary:bmesh.ops.triangle_fill(bm,edges=boundary,use_beauty=True)
    slivers=[f for f in bm.faces if sum(e.is_boundary for e in f.edges)>=2 and any(len(e.link_faces)>2 for e in f.edges)]
    if slivers:bmesh.ops.delete(bm,geom=slivers,context='FACES_ONLY')
    loose=[v for v in bm.verts if not v.link_faces]
    if loose:bmesh.ops.delete(bm,geom=loose,context='VERTS')
    bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),dist=1e-7,plane_co=Vector((0,root_y,0)),plane_no=Vector((0,1,0)),clear_inner=True,clear_outer=False)
    # Fair a tiny inherited bevel fold on the new candidate's rear join only.
    corners=[v for v in bm.verts if abs(v.co.y-root_y)<1e-6 and abs(v.co.x)>.17 and .61<v.co.z<.66]
    corner_original={v:v.co.copy() for v in corners}
    for iteration in range(8):
        positions={}
        for v in corners:
            neighbours=[e.other_vert(v) for e in v.link_edges if abs(e.other_vert(v).co.y-root_y)<1e-6]
            if neighbours:
                p=v.co.lerp(sum((n.co for n in neighbours),Vector())/len(neighbours),.5);delta=p-corner_original[v]
                if delta.length>.0015:p=corner_original[v]+delta.normalized()*.0015
                positions[v]=p
        for v,p in positions.items():v.co=p
    unseen={e for e in bm.edges if e.is_boundary};first=next(iter(unseen));unseen.remove(first)
    start=first.verts[0];current=first.verts[1];loop=[start,current]
    while current!=start:
        options=[e for e in current.link_edges if e in unseen]
        if not options:break
        e=options[0];unseen.remove(e);current=e.other_vert(current)
        if current!=start:loop.append(current)
    if unseen:raise RuntimeError('Rear hood join contains more than one boundary')
    best=max((v.co.z,-abs(v.co.x),i) for i,v in enumerate(loop))[2];loop=loop[best:]+loop[:best]
    if loop[5].co.x<loop[0].co.x:loop=[loop[0]]+list(reversed(loop[1:]))
    lengths=[0]
    for a,b in zip(loop,loop[1:]+loop[:1]):lengths.append(lengths[-1]+(a.co-b.co).length)
    fractions=[d/lengths[-1] for d in lengths]
    def sample(t):
        i=min(len(loop)-1,max(0,bisect.bisect_right(fractions,t)-1));u=(t-fractions[i])/(fractions[i+1]-fractions[i])
        return loop[i].co.lerp(loop[(i+1)%len(loop)].co,u)
    steps=96;rows=28;profile=[sample(i/steps) for i in range(steps)];join=[]
    for p in profile:q=p.copy();q.y=root_y-.001;join.append(bm.verts.new(q))
    # Arc-length zipper joins the retained rear geometry to uniform quad rings.
    i=0;j=0
    while i<len(loop) or j<steps:
        a=fractions[i+1] if i<len(loop) else 2;b=(j+1)/steps if j<steps else 2
        if abs(a-b)<1e-8:bm.faces.new((loop[i%len(loop)],loop[(i+1)%len(loop)],join[(j+1)%steps],join[j%steps]));i+=1;j+=1
        elif a<b:bm.faces.new((loop[i%len(loop)],loop[(i+1)%len(loop)],join[j%steps]));i+=1
        else:bm.faces.new((loop[i%len(loop)],join[(j+1)%steps],join[j%steps]));j+=1
    frame=bpy.data.objects['Canopy inner perimeter frame'];fp=[frame.matrix_world@v.co for v in frame.data.vertices]
    frame_edges=[(fp[e.vertices[0]],fp[e.vertices[1]]) for e in frame.data.edges]
    frametree=BVHTree.FromPolygons(fp,[list(f.vertices) for f in frame.data.polygons])
    centreline=[]
    for a,b in frame_edges:
        if a.x*b.x<=0 and abs(a.x-b.x)>1e-9:
            p=a.lerp(b,-a.x/(b.x-a.x))
            if p.y<.6:centreline.append((p.y,p.z))
    inner_front=max(centreline)[0];front=inner_front+.001
    glass=bpy.data.objects['Canopy • faired acrylic'];gp=[glass.matrix_world@v.co for v in glass.data.vertices]
    glass_tree=BVHTree.FromPolygons(gp,[list(f.vertices) for f in glass.data.polygons])
    def smooth(t):
        t=max(0,min(1,t));return t*t*t*(t*(t*6-15)+10)
    fitted_points=[];previous=join
    for row in range(1,rows+1):
        y=(root_y-.001)+(front-(root_y-.001))*row/rows
        width_weight=smooth((root_y-y)/.10);height_weight=smooth((root_y-y)/.04);hits=[]
        for a,b in frame_edges:
            if (a.y-y)*(b.y-y)<=0 and abs(a.y-b.y)>1e-9:hits.append(a.lerp(b,(y-a.y)/(b.y-a.y)))
        right=min((abs(p.x),p.z) for p in hits if p.x>0);left=min((abs(p.x),p.z) for p in hits if p.x<0)
        # A shared centre height keeps the two halves continuous at the nose.
        edge_z=(right[1]+left[1])*.5-.0005
        top,n,index,d=glass_tree.ray_cast(Vector((0,y,0)),Vector((0,0,1)),1.5)
        crown=min(.764-(.94-y)*.12,top.z-.035);new=[]
        for k in range(steps):
            theta=math.tau*k/steps;sign=1 if math.sin(theta)>=0 else -1
            width=(right[0] if sign>0 else left[0])-.00075;u=abs(math.sin(theta));x=sign*width*u
            base=edge_z+(max(.585,edge_z)-edge_z)*(1-u*u)
            roof=max(base+.003,edge_z+.003+(crown-edge_z-.003)*max(0,1-u*u)**1.25)
            top,n,index,d=glass_tree.ray_cast(Vector((x,y,0)),Vector((0,0,1)),1.5)
            if top is None:raise RuntimeError('Cover section outside closed canopy')
            roof=min(roof,top.z-.0015);base=min(base,roof-.003)
            z=base+(roof-base)*(.5+.5*math.cos(theta))
            p=profile[k].copy();p.x=p.x*(1-width_weight)+x*width_weight;p.y=y;p.z=p.z*(1-height_weight)+z*height_weight
            new.append(bm.verts.new(p))
            if width_weight>.999 and k in [steps//4,3*steps//4]:fitted_points.append(p.copy())
        for k in range(steps):bm.faces.new((previous[k],previous[(k+1)%steps],new[(k+1)%steps],new[k]))
        previous=new
    bm.faces.new(tuple(reversed(previous)));bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    mesh=bpy.data.meshes.new('Cover | continuous canopy-fitted quad loft');bm.transform(source.matrix_world.inverted());bm.to_mesh(mesh);bm.free()
    obj=bpy.data.objects.new('Cover | canopy-fitted quad shell',mesh);bpy.context.scene.collection.objects.link(obj)
    obj.parent=source.parent;obj.matrix_world=source.matrix_world;obj['as33ReplaceName']=source.name;obj['source_geometry_preserved']=source.name
    source.hide_render=True;source.hide_set(True)
    source_path=Path(__file__).resolve().parents[1]/'aircraft/discus2c-rebuild/discus2c-rebuilt.glb'
    raw=source_path.read_bytes();doc=json.loads(raw[20:20+struct.unpack_from('<I',raw,12)[0]])
    material_profile=next(m for m in doc['materials'] if m['name']=='RB | Satin black');pbr=material_profile['pbrMetallicRoughness']
    mat=bpy.data.materials.new(material_profile['name']);mat.use_nodes=True;shader=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value=tuple(pbr['baseColorFactor']);shader.inputs['Roughness'].default_value=pbr['roughnessFactor'];shader.inputs['Metallic'].default_value=pbr['metallicFactor'];shader.inputs['Specular IOR Level'].default_value=.5
    mesh.materials.append(mat)
    for f in mesh.polygons:f.use_smooth=True
    uv=mesh.uv_layers.new(name='Cover physical coordinates')
    for loop in mesh.loops:
        p=obj.matrix_world@mesh.vertices[loop.vertex_index].co;uv.data[loop.index].uv=(p.y/.035,p.x/.035)
    from as33me_cover_polish import polish_cover
    polish_report=polish_cover(obj);mesh=obj.data
    parts.append(obj);mesh.calc_loop_triangles();pts=[obj.matrix_world@v.co for v in mesh.vertices];tris=[tuple(t.vertices) for t in mesh.loop_triangles]
    cover_tree=BVHTree.FromPolygons(pts,tris,all_triangles=True);self_crossings=0
    for i,j in cover_tree.overlap(cover_tree):
        if i>=j or set(tris[i]).intersection(tris[j]):continue
        found=False
        for first,second in [(tris[i],tris[j]),(tris[j],tris[i])]:
            for k in range(3):
                a=pts[first[k]];delta=pts[first[(k+1)%3]]-a
                if delta.length<1e-8:continue
                hit=intersect_ray_tri(pts[second[0]],pts[second[1]],pts[second[2]],delta.normalized(),a,True)
                if hit is not None and 1e-6<(hit-a).length<delta.length-1e-6:found=True
        if found:self_crossings+=1
    crossings=0
    for e in mesh.edges:
        a,b=[pts[i] for i in e.vertices];delta=b-a
        if delta.length>2e-5:
            hit,n,index,d=glass_tree.ray_cast(a+delta.normalized()*1e-5,delta.normalized(),delta.length-2e-5)
            if hit is not None:crossings+=1
    clearances=[]
    for p in pts:
        if p.y>=root_y:continue
        hit,n,index,d=glass_tree.ray_cast(Vector((p.x,p.y,0)),Vector((0,0,1)),1.5)
        if hit is not None:clearances.append(hit.z-p.z)
    bm=bmesh.new();bm.from_mesh(mesh);edge_distances=[frametree.find_nearest(p)[3] for p in fitted_points]
    report={'reference':'https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0250.jpg','technique':'Uniform arc-length quad loft with retained rear join, closed nose cap and independent upper/lower sections','candidateObject':obj.name,'originalObjectPreserved':source.name,'quadRows':rows,'sectionVertices':steps,'materialSource':'aircraft/discus2c-rebuild/discus2c-rebuilt.glb','materialProfile':material_profile,'edgeFitSamples':len(edge_distances),'maximumFrameEdgeDistanceM':max(edge_distances),'minimumFrameEdgeDistanceM':min(edge_distances),'canopyEdgeCrossings':crossings,'selfIntersectionPairs':self_crossings,'nativeFrameFrontM':inner_front,'nativeFrameOuterFrontM':min(p.y for p in fp),'forwardM':min(p.y for p in pts),'rearM':max(p.y for p in pts),'previousForwardM':min(p.y for p in original),'canopySamples':len(clearances),'minimumVerticalGlazingClearanceM':min(clearances),'pedalEnvelopeHalfWidthM':.13,'minimumForwardUndersideM':min(p.z for p in pts if p.y<.88 and abs(p.x)<.13),'nonManifoldEdges':sum(not e.is_manifold for e in bm.edges),'zeroAreaFaces':sum(f.calc_area()<1e-14 for f in bm.faces),'parent':obj.parent.name,'limits':'Frame template is native model geometry; no measured production section claimed.'};bm.free()
    report['surfacePolish']=polish_report
    return report
