"""Small, local surface fairing; fascia, canopy seat and material stay fixed."""
import bpy, bmesh, math
from mathutils import Vector

def polish_cover(obj):
    mesh=obj.data.copy()
    mesh.name='Cover | faired shoulder transitions'
    bm=bmesh.new();bm.from_mesh(mesh);bm.transform(obj.matrix_world)
    selected=[v for v in bm.verts if .85<v.co.y<.934 and .615<v.co.z<.79]
    original={v:v.co.copy() for v in selected}
    for iteration in range(8):
        positions={}
        for v in selected:
            neighbours=[e.other_vert(v).co for e in v.link_edges]
            if not neighbours:continue
            p=v.co.lerp(sum(neighbours,Vector())/len(neighbours),.35)
            p.y=original[v].y
            delta=p-original[v]
            if delta.length>.00125:p=original[v]+delta.normalized()*.00125
            positions[v]=p
        for v,p in positions.items():v.co=p
    bm.normal_update()
    edges=[e for e in bm.edges if len(e.link_faces)==2 and
           all(.852<v.co.y<.932 and .619<v.co.z<.788 for v in e.verts)
           and e.calc_face_angle()>math.radians(30)]
    count=len(edges)
    if edges:
        bmesh.ops.bevel(bm,geom=edges,offset=.0008,segments=3,
                        affect='EDGES',clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.transform(obj.matrix_world.inverted());bm.to_mesh(mesh);bm.free()
    for p in mesh.polygons:p.use_smooth=True
    obj.data=mesh
    return {'technique':'Bounded 1.25 mm Laplacian fairing and 0.8 mm three-segment shoulder fillets',
            'fairedVertices':len(selected),'filletedEdges':count,
            'fasciaAndRimUnchanged':True,'canopySeatUnchanged':True,
            'materialUnchanged':True}
