"""Geometric checks for the evaluated NURBS shell, in native metres."""
import bpy,bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import intersect_ray_tri

def check_nurbs_cover():
    obj=bpy.data.objects['Cover | NURBS laminate shell'];mesh=obj.data;mesh.calc_loop_triangles()
    points=[obj.matrix_world@v.co for v in mesh.vertices];tris=[tuple(t.vertices) for t in mesh.loop_triangles]
    tree=BVHTree.FromPolygons(points,tris,all_triangles=True)
    glass=bpy.data.objects['Canopy • faired acrylic']
    glazing=BVHTree.FromPolygons([glass.matrix_world@v.co for v in glass.data.vertices],[list(f.vertices) for f in glass.data.polygons])
    gaps=[];crossings=0;self_crossings=0
    for p in points:
        hit,normal,index,distance=glazing.ray_cast(Vector((p.x,p.y,0)),Vector((0,0,1)),1.5)
        if hit is not None:gaps.append(hit.z-p.z)
    for edge in mesh.edges:
        a,b=[points[i] for i in edge.vertices];delta=b-a
        if delta.length>2e-5:
            hit,normal,index,distance=glazing.ray_cast(a+delta.normalized()*1e-5,delta.normalized(),delta.length-2e-5)
            if hit is not None:crossings+=1
    for i,j in tree.overlap(tree):
        if i>=j or set(tris[i]).intersection(tris[j]):continue
        found=False
        for first,second in [(tris[i],tris[j]),(tris[j],tris[i])]:
            for k in range(3):
                a=points[first[k]];delta=points[first[(k+1)%3]]-a
                if delta.length<1e-8:continue
                hit=intersect_ray_tri(points[second[0]],points[second[1]],points[second[2]],delta.normalized(),a,True)
                if hit is not None and 1e-6<(hit-a).length<delta.length-1e-6:found=True
        if found:self_crossings+=1
    bm=bmesh.new();bm.from_mesh(mesh)
    report={'nonManifoldEdges':sum(not e.is_manifold for e in bm.edges),'zeroAreaFaces':sum(f.calc_area()<1e-14 for f in bm.faces),
            'minimumVerticalGlazingClearanceM':min(gaps),'canopyEdgeCrossings':crossings,'selfIntersectionPairs':self_crossings,
            'canopySamples':len(gaps),'forwardM':min(p.y for p in points),'rearM':max(p.y for p in points),
            'minimumForwardUndersideM':min(p.z for p in points if abs(p.x)<.13 and p.y<.88)};bm.free()
    control=bpy.data.objects['Cover | editable bicubic NURBS'];control.hide_set(False)
    bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get()
    surface=bpy.data.meshes.new_from_object(control.evaluated_get(deps),depsgraph=deps)
    frame=bpy.data.objects['Canopy inner perimeter frame']
    frame_tree=BVHTree.FromPolygons([frame.matrix_world@v.co for v in frame.data.vertices],[list(f.vertices) for f in frame.data.polygons])
    bm=bmesh.new();bm.from_mesh(surface);boundary=set(v for e in bm.edges if e.is_boundary for v in e.verts)
    distances=[(frame_tree.find_nearest(v.co)[3],list(v.co)) for v in boundary if v.co.y<.82]
    report['edgeFitSamples']=len(distances);report['maximumFrameEdgeDistanceM']=max(d for d,p in distances)
    report['minimumFrameEdgeDistanceM']=min(d for d,p in distances)
    report['worstFramePointM']=max(distances)[1]
    bm.free();control.hide_set(True)
    return report
