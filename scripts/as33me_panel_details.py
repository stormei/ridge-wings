"""Small photo-informed control recess shoulders and conforming panel joints."""
import bpy,bmesh,math
from mathutils import Vector

def refine_panel_details(parts,extras):
    def material(name,color,rough,metal=0):
        m=bpy.data.materials.new(name);m.use_nodes=True
        p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
        return m
    joint=material('AS33 panels | narrow shadow joint',(.022,.028,.029),.88)
    dark=material('AS33 panels | deep control recess',(.011,.016,.018),.83)
    rim=material('AS33 panels | satin rounded recess shoulder',(.052,.063,.067),.57)
    report={'scope':'Thin panel joint lines and rounded recess shoulders based on original cockpit photos; widths and concealed attachments fitted','seams':[],'meshChecks':{}}
    def put(obj,verts,faces,materials,slots=None):
        data=bpy.data.meshes.new(obj.name+' | refined surface');data.from_pydata(verts,[],faces)
        for m in materials:data.materials.append(m)
        for i,f in enumerate(data.polygons):f.use_smooth=True;f.material_index=slots[i] if slots else 0
        bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
        data.transform(obj.matrix_world.inverted());obj.data=data
        for mod in list(obj.modifiers):obj.modifiers.remove(mod)
        bm=bmesh.new();bm.from_mesh(data)
        report['meshChecks'][obj.name]={'nonManifoldEdges':sum(not e.is_manifold for e in bm.edges),'zeroAreaFaces':sum(f.calc_area()<1e-14 for f in bm.faces)};bm.free()
        return obj
    def rounded(a,b,c,d,r,steps=6):
        points=[]
        for x,y,start in [(b-r,d-r,0),(a+r,d-r,math.pi/2),(a+r,c+r,math.pi),(b-r,c+r,math.pi*1.5)]:
            for i in range(steps+1):
                angle=start+i/steps*math.pi/2;points.append((x+r*math.cos(angle),y+r*math.sin(angle)))
        return points
    # One closed cup: a soft shoulder, recessed sidewalls and dark back face.
    obj=bpy.data.objects['Airbrake | recessed slide channel'];verts=[];faces=[];slots=[]
    rings=[(.254,1.0905,1.3135,.5015,.5315,.0048),(.2538,1.0955,1.3085,.506,.527,.0040),(.270,1.097,1.307,.507,.526,.0035),(.272,1.0905,1.3135,.5015,.5315,.0048)]
    for x,a,b,c,d,r in rings:
        for y,z in rounded(a,b,c,d,r):verts.append((x,y,z))
    n=len(verts)//4
    for one,two,slot in [(0,1,1),(1,2,0),(3,0,1)]:
        for k in range(n):faces.append((one*n+k,one*n+(k+1)%n,two*n+(k+1)%n,two*n+k));slots.append(slot)
    faces.extend([tuple(2*n+k for k in range(n)),tuple(reversed([3*n+k for k in range(n)]))]);slots.extend([0,0])
    put(obj,verts,faces,[dark,rim],slots)
    # Rounded ends retain the gear lever's original slot centre and travel.
    obj=bpy.data.objects['Gear selector | recessed slot'];verts=[];faces=[]
    for z,scale in [(.5164,.96),(.5208,1)]:
        for x,y in rounded(-.282,-.271,1.267,1.413,.0052):verts.append((-.2765+(x+.2765)*scale,1.34+(y-1.34)*scale,z))
    n=len(verts)//2
    for k in range(n):faces.append((k,(k+1)%n,n+(k+1)%n,n+k))
    faces.extend([tuple(reversed(range(n))),tuple(n+k for k in range(n))]);put(obj,verts,faces,[dark]);parts.append(obj)
    def seam(name,points,normals,parent,closed=False):
        verts=[];faces=[];count=len(points);half=.00032;depth=.000075
        for i,p in enumerate(points):
            tangent=points[(i+1)%count]-points[(i-1)%count] if closed else points[min(count-1,i+1)]-points[max(0,i-1)]
            tangent.normalize();normal=normals[i].normalized();across=tangent.cross(normal).normalized();centre=p+normal*.00018
            for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]:verts.append(centre+across*(a*half)+normal*(b*depth))
        for i in range(count if closed else count-1):
            j=(i+1)%count
            for k in range(4):faces.append((4*i+k,4*i+(k+1)%4,4*j+(k+1)%4,4*j+k))
        if not closed:faces.extend([(3,2,1,0),tuple(4*(count-1)+k for k in range(4))])
        obj=bpy.data.objects.new(name,bpy.data.meshes.new(name));bpy.context.scene.collection.objects.link(obj);obj['as33AttachTo']=parent;extras.append(obj);put(obj,verts,faces,[joint]);report['seams'].append({'name':name,'widthM':half*2,'points':count})
    # Floor return top edges are already fitted to the side panels. A very
    # narrow joining welt defines the transition without a raised black bar.
    for side,name in [(-1,'Footwell | carpeted side and floor'),(1,'Footwell | carpeted side and floor.001')]:
        o=bpy.data.objects[name];points=[o.matrix_world@o.data.vertices[j*19+18].co for j in range(29)]
        seam('Panel seam | cove upper joint '+str(side),points,[Vector((-side,0,0)) for p in points],name)
    # Trace the actual front perimeter of each shell-conforming rear panel.
    for side in [-1,1]:
        name='Sidewall | curved rear removable panel '+str(side);o=bpy.data.objects[name];cols=8;rows=14
        edge=list(range(cols+1))+[j*(cols+1)+cols for j in range(1,rows+1)]+[rows*(cols+1)+i for i in reversed(range(cols))]+[j*(cols+1) for j in reversed(range(1,rows))]
        points=[o.matrix_world@o.data.vertices[i].co for i in edge]
        seam('Panel seam | rear removable outline '+str(side),points,[Vector((-side,0,0)) for p in points],'Cockpit liner',True)
    return report
