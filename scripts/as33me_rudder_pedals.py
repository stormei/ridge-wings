"""Visible AS33 pedal plates and supports, fitted to native rudder pivots.

Reference: Schleicher close-up reproduced in Nordic Gliding, April 2023.
Dimensions are fitted simulator geometry, not maintenance dimensions.
"""
import bpy, bmesh, math
from mathutils import Vector

def rebuild_pedals(parts, extras):
    report={'reference':'https://nordicgliding.com/wp-content/uploads/2023/04/33-008-Detail-Pedal-scaled-1.jpg',
            'dimensions':'Fitted to native cockpit and animation pivots; concealed cable and adjustment mechanism not asserted',
            'plates':{},'movingAnchors':{},'fixedPivots':{},'plateSupportAnchors':{}}
    collection=bpy.data.collections.get('Authoring | rudder pedal surfaces')
    if collection is None:
        collection=bpy.data.collections.new('Authoring | rudder pedal surfaces');bpy.context.scene.collection.children.link(collection)
    def material(name,colour,rough,metal=0):
        mat=bpy.data.materials.new(name);mat.use_nodes=True
        node=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        node.inputs['Base Color'].default_value=(*colour,1);node.inputs['Roughness'].default_value=rough;node.inputs['Metallic'].default_value=metal
        return mat
    edge=material('AS33 pedals | dark laminate edge',(.025,.029,.030),.48)
    alloy=material('AS33 pedals | satin machined alloy',(.32,.35,.37),.31,.82)
    bracket=material('AS33 pedals | coated formed support',(.035,.043,.048),.42,.55)
    bush=material('AS33 pedals | bronze pivot bearing',(.32,.21,.075),.38,.70)
    laminate=bpy.data.objects['Pedal | tread plate'].data.materials[0].copy();laminate.name='AS33 pedals | red black woven laminate'
    shader=next(n for n in laminate.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Roughness'].default_value=.37;shader.inputs['Coat Weight'].default_value=.18;shader.inputs['Coat Roughness'].default_value=.28
    noise=laminate.node_tree.nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=850;noise.inputs['Detail'].default_value=2
    bump=laminate.node_tree.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.10;bump.inputs['Distance'].default_value=.00010
    laminate.node_tree.links.new(noise.outputs['Fac'],bump.inputs['Height']);laminate.node_tree.links.new(bump.outputs['Normal'],shader.inputs['Normal'])
    def put(obj,vertices,faces,materials,slots=None):
        data=bpy.data.meshes.new(obj.name+' | shaped surface');data.from_pydata(vertices,[],faces);data.update()
        for mat in materials:data.materials.append(mat)
        for i,p in enumerate(data.polygons):p.use_smooth=True;p.material_index=slots[i] if slots else 0
        bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
        uv=data.uv_layers.new(name='Laminate weave at physical scale')
        for loop in data.loops:
            p=data.vertices[loop.vertex_index].co;uv.data[loop.index].uv=(p.x/.008,p.z/.008)
        data.transform(obj.matrix_world.inverted());obj.data=data
        for mod in list(obj.modifiers):obj.modifiers.remove(mod)
        return obj
    def path(name,points):
        data=bpy.data.curves.new(name,'CURVE');data.dimensions='3D';data.resolution_u=8
        spline=data.splines.new('NURBS');spline.points.add(len(points)-1)
        for p,co in zip(spline.points,points):p.co=(*co,1)
        spline.order_u=min(3,len(points));spline.use_endpoint_u=True
        guide=bpy.data.objects.new(name,data);collection.objects.link(guide);bpy.context.view_layer.update()
        evaluated=guide.evaluated_get(bpy.context.evaluated_depsgraph_get());mesh=evaluated.to_mesh();result=[v.co.copy() for v in mesh.vertices];evaluated.to_mesh_clear()
        guide.hide_render=True;guide.hide_set(True);return result
    def sweep(obj,points,rx,ry,mat):
        centres=path('NURBS guide | '+obj.name,points);verts=[];faces=[];steps=12
        for j,c in enumerate(centres):
            tangent=(centres[min(j+1,len(centres)-1)]-centres[max(0,j-1)]).normalized()
            across=Vector((1,0,0));across=(across-tangent*across.dot(tangent)).normalized();other=tangent.cross(across).normalized()
            for k in range(steps):
                a=k/steps*math.tau;verts.append(c+across*(rx*math.cos(a))+other*(ry*math.sin(a)))
        for j in range(len(centres)-1):
            for k in range(steps):faces.append((j*steps+k,j*steps+(k+1)%steps,(j+1)*steps+(k+1)%steps,(j+1)*steps+k))
        faces.extend([tuple(reversed(range(steps))),tuple((len(centres)-1)*steps+k for k in range(steps))])
        put(obj,verts,faces,[mat]);return obj
    def detail(name,parent):
        obj=bpy.data.objects.new(name,bpy.data.meshes.new(name));bpy.context.scene.collection.objects.link(obj);obj['as33AttachTo']=parent;extras.append(obj);return obj
    def cylinder(name,centre,radius,length,mat,parent=None,existing=None):
        obj=existing if existing else detail(name,parent);verts=[];faces=[];steps=32
        # Turned shaft with shoulders and eased edges, along native transverse X.
        for x,r in [(-length/2,radius*.86),(-length/2+.0005,radius),(length/2-.0005,radius),(length/2,radius*.86)]:
            for k in range(steps):
                a=k/steps*math.tau;verts.append(Vector(centre)+Vector((x,r*math.cos(a),r*math.sin(a))))
        for j in range(3):
            for k in range(steps):faces.append((j*steps+k,j*steps+(k+1)%steps,(j+1)*steps+(k+1)%steps,(j+1)*steps+k))
        faces.extend([tuple(reversed(range(steps))),tuple(3*steps+k for k in range(steps))]);put(obj,verts,faces,[mat]);return obj
    for side in [-1,1]:
        suffix='' if side==-1 else '.001';cx=side*.080;cy=.744;cz=.354
        plate=bpy.data.objects['Pedal | tread plate'+suffix];arm=bpy.data.objects['Pedal | bent arm'+suffix]
        verts=[];faces=[];slots=[];rows=20;cols=16;count=(rows+1)*(cols+1)
        for rear in [False,True]:
            for j in range(rows+1):
                v=j/rows
                width=.029+.010*math.exp(-((v-.88)/.18)**2)-.003*math.exp(-((v-.42)/.20)**2)-.006*abs(2*v-1)**12
                for i in range(cols+1):
                    u=i/cols*2-1
                    h=.024+.139*v-.014*u*v**6+.006*abs(u)**8*(1-v)**10-.009*abs(u)**8*v**10
                    y=cy+.026-.22*h-.0030*(1-u*u)*math.sin(math.pi*v)
                    verts.append((cx+side*u*width,y-(.0032 if rear else 0),cz+h))
        for rear in [False,True]:
            off=count*int(rear)
            for j in range(rows):
                for i in range(cols):
                    a=off+j*(cols+1)+i;f=(a,a+1,a+cols+2,a+cols+1);faces.append(tuple(reversed(f)) if rear else f);slots.append(1 if rear else 0)
        boundary=list(range(cols+1))+[j*(cols+1)+cols for j in range(1,rows+1)]+[rows*(cols+1)+i for i in reversed(range(cols))]+[j*(cols+1) for j in reversed(range(1,rows))]
        # Authored edge rings avoid bevel artifacts on a thin curved laminate.
        rings=[boundary]
        for t in [.20,.50,.80]:
            ring=[]
            for k,a in enumerate(boundary):
                front=Vector(verts[a]);rear=Vector(verts[count+a])
                tangent=Vector(verts[boundary[(k+1)%len(boundary)]])-Vector(verts[boundary[k-1]])
                outward=tangent.cross(rear-front).normalized()*side
                ring.append(len(verts));verts.append(front.lerp(rear,t)+outward*(.00035*math.sin(math.pi*t)))
            rings.append(ring)
        rings.append([count+a for a in boundary])
        for one,two in zip(rings,rings[1:]):
            for k in range(len(boundary)):
                n=(k+1)%len(boundary);faces.append((one[k],one[n],two[n],two[k]));slots.append(1)
        put(plate,verts,faces,[laminate,edge],slots)
        parts.append(plate)
        sweep(arm,[(cx,cy,cz),(cx,cy+.010,cz+.017),(cx,cy+.014,cz+.032),(cx,cy+.007,cz+.055),(cx,cy+.002,cz+.080)],.006,.0035,bracket);parts.append(arm)
        brace=detail('Pedal | swept outer return '+str(side),arm.name)
        sweep(brace,[(cx,cy+.017,cz+.031),(cx+side*.025,cy+.020,cz+.029),(cx+side*.037,cy+.020,cz+.040),(cx+side*.038,cy+.012,cz+.065),(cx+side*.027,cy,cz+.091)],.0035,.0035,bracket)
        cylinder('Pedal | moving bearing sleeve '+str(side),(cx,cy,cz),.0085,.021,bracket,arm.name)
        for sign in [-1,1]:
            cylinder('Pedal | bronze bearing lip '+str(side)+' '+str(sign),(cx+sign*.011,cy,cz),.0072,.002,bush,arm.name)
        cylinder('Pedal | plate mounting cross shaft '+str(side),(cx,cy+.013,cz+.030),.004,.068,alloy,arm.name)
        # Two small captive fasteners on the rear support, not decorative face screws.
        for sign in [-1,1]:cylinder('Pedal | lower captive nut '+str(side)+' '+str(sign),(cx+sign*.035,cy+.013,cz+.030),.0055,.003,alloy,arm.name)
        pin=bpy.data.objects['Pedal | lower cross pin '+str(side)]
        cylinder(pin.name,(cx,cy,cz),.005,.048,alloy,existing=pin);parts.append(pin)
        # Local fixed bearing cheeks meet the retained native transverse pivot.
        for sign in [-1,1]:
            cheek=detail('Pedal | fixed pivot cheek '+str(side)+' '+str(sign),pin.name)
            sweep(cheek,[(cx+sign*.018,cy+.008,cz-.037),(cx+sign*.018,cy+.004,cz-.018),(cx+sign*.018,cy,cz)],.003,.007,bracket)
        report['plates'][plate.name]={'thicknessM':.0032,'technique':'Concave quad face, eased perimeter, asymmetric toe flare','vertices':len(plate.data.vertices)}
        report['movingAnchors'][arm.name]=[cx,cy+.013,cz+.030]
        report['plateSupportAnchors'][plate.name]=[cx,cy+.002,cz+.080]
        report['fixedPivots'][pin.name]=[cx,cy,cz]
    return report
