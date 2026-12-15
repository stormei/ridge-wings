"""Run inside Blender to build the cable car prototype used by both cabins."""
import bpy, json, math
from pathlib import Path
from mathutils import Vector

def build_cabin(root):
    verts, faces, finishes = [], [], []
    def ring(z, w, l, cut):
        return [(x,y,z) for x,y in [(-w+cut,-l),(w-cut,-l),(w,-l+cut),(w,l-cut),
                                    (w-cut,l),(-w+cut,l),(-w,l-cut),(-w,-l+cut)]]
    def face(points, material):
        start=len(verts)
        verts.extend(points)
        faces.append(tuple(range(start,len(verts))))
        finishes.append(material)
    def band(a,b,material):
        for i in range(8):
            j=(i+1)%8
            face([a[i],a[j],b[j],b[i]],material)
    base=ring(-6.25,1.49,2.03,.39)
    waist=ring(-5.70,1.73,2.25,.40)
    sill=ring(-5.43,1.76,2.28,.40)
    upper=ring(-3.64,1.68,2.19,.40)
    roof=ring(-3.45,1.56,2.08,.40)
    face(base[::-1],0)
    band(base,waist,0);band(waist,sill,1);band(sill,upper,2);band(upper,roof,0)
    face(roof,0)
    def bar(a,b,width,material):
        a,b=Vector(a),Vector(b)
        axis=(b-a).normalized()
        u=axis.cross(Vector((1,0,0)) if abs(axis.x)<.8 else Vector((0,1,0))).normalized()*width/2
        v=axis.cross(u)
        rings=[[p+u+v,p-u+v,p-u-v,p+u-v] for p in (a,b)]
        for i in range(4):
            j=(i+1)%4
            face([rings[0][i],rings[0][j],rings[1][j],rings[1][i]],material)
    for i in range(8):
        bar(sill[i],upper[i],.085,0)
        j=(i+1)%8
        if (Vector(sill[i])-Vector(sill[j])).length>2:
            bar((Vector(sill[i])+Vector(sill[j]))/2,(Vector(upper[i])+Vector(upper[j]))/2,.075,0)
    for y in [-.85,.85]:
        bar((0,y,-3.45),(.34,0,-1.6),.19,3)
    bar((.34,0,-1.6),(0,0,-.15),.23,3)
    bar((0,-.82,-.12),(0,.82,-.12),.29,0)
    mesh=bpy.data.meshes.new('Romsdalsgondolen cabin')
    mesh.from_pydata(verts,[],faces);mesh.update();mesh.calc_loop_triangles()
    asset=dict(vertices=[[round(v.co.x,3),round(v.co.z,3),round(-v.co.y,3)] for v in mesh.vertices],
               triangles=[[*t.vertices,finishes[t.polygon_index]] for t in mesh.loop_triangles])
    (root/'public/scenery/andalsnes/cabin.json').write_text(json.dumps(asset,separators=(',',':')))
    bpy.data.meshes.remove(mesh)
