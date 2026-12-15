"""Offline curved-surface subdivision, with seams welded and hard edges retained."""
import math
import bpy
import bmesh

def refine_curved_mesh(obj,levels=2,preserve_boundary=False,bevel_width=0):
    before=sum(len(p.vertices)-2 for p in obj.data.polygons)
    bm=bmesh.new();bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00001)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    crease=bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge')
    for edge in bm.edges:
        sharp=len(edge.link_faces)==2 and edge.calc_face_angle(0)>math.radians(55)
        edge[crease]=1 if sharp or (preserve_boundary and edge.is_boundary) else 0
        edge.smooth=not sharp
    for face in bm.faces:face.smooth=True
    bm.to_mesh(obj.data);bm.free();obj.data.update()
    bpy.context.view_layer.objects.active=obj
    if bevel_width:
        bevel=obj.modifiers.new('Small physical rim bevel','BEVEL')
        bevel.width=bevel_width;bevel.segments=3;bevel.limit_method='ANGLE'
        bevel.angle_limit=math.radians(45);bevel.use_clamp_overlap=True
        bpy.ops.object.modifier_apply(modifier=bevel.name)
    modifier=obj.modifiers.new('Offline curved-surface quality','SUBSURF')
    modifier.subdivision_type='CATMULL_CLARK';modifier.levels=levels
    modifier.render_levels=levels;modifier.boundary_smooth='PRESERVE_CORNERS'
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    obj['flightline_mesh_quality']='curved-subdivision-v1'
    obj['flightline_source_triangles']=before
    obj['flightline_refined_triangles']=sum(len(p.vertices)-2 for p in obj.data.polygons)
    print(obj.name,before,'->',obj['flightline_refined_triangles'],'triangles')
