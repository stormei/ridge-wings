"""Photo-informed visible footwell and guides, fitted to the native simulator pivots.
Concealed floor height and underside are not confirmed production dimensions.
"""
import bpy, bmesh, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def rebuild_pedal_structure(extras):
    tub=bpy.data.objects['Cockpit liner'];floor=bpy.data.objects['Cockpit | continuous carpet floor']
    tubtree=BVHTree.FromPolygons([tub.matrix_world@v.co for v in tub.data.vertices],[list(p.vertices) for p in tub.data.polygons])
    floortree=BVHTree.FromPolygons([floor.matrix_world@v.co for v in floor.data.vertices],[list(p.vertices) for p in floor.data.polygons])
    report={'scope':'Photo-informed curved footwell and compact longitudinal guides; hidden underside and exact adjustment layout remain unverified',
            'tubParent':tub.name,'floorParent':floor.name,'contacts':[],'feet':[],'aftFloorContacts':[],'guideContacts':[]}
    def surface(tree,x,y):
        p,n,i,d=tree.ray_cast(Vector((x,y,.50)),Vector((0,0,-1)),.45)
        if p is None:raise RuntimeError('Pedal support misses cockpit surface at '+str((x,y)))
        return p.z
    def material(name,colour,rough,metal=0):
        m=bpy.data.materials.new(name);m.use_nodes=True;p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        p.inputs['Base Color'].default_value=(*colour,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal;return m
    cover=material('AS33 pedals | moulded grey footwell',(.145,.15,.15),.79)
    metal=material('AS33 pedals | formed bearing feet',(.045,.055,.061),.43,.6)
    fastener=material('AS33 pedals | captive tray fasteners',(.29,.32,.34),.37,.8)
    source=bpy.data.materials.get('AS33 interior | fine grain graphite sidewall')
    if source:
        cover=source.copy();cover.name='AS33 pedals | moulded grey footwell'
        node=next(n for n in cover.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        node.inputs['Base Color'].default_value=(.145,.15,.15,1);node.inputs['Roughness'].default_value=.79
    def make(name,vertices,faces,mats,parent,slots=None):
        data=bpy.data.meshes.new(name);data.from_pydata(vertices,[],faces);data.update()
        for mat in mats:data.materials.append(mat)
        for i,p in enumerate(data.polygons):p.use_smooth=True;p.material_index=slots[i] if slots else 0
        bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
        uv=data.uv_layers.new(name='Fine grain at physical scale')
        for loop in data.loops:
            p=data.vertices[loop.vertex_index].co;uv.data[loop.index].uv=(p.x/.06,p.y/.06)
        obj=bpy.data.objects.new(name,data);bpy.context.scene.collection.objects.link(obj);obj['as33AttachTo']=parent;extras.append(obj);return obj
    def grid_shell(name,top,bottom,cols,rows,mats,parent):
        verts=top+bottom;count=len(top);faces=[];slots=[]
        for back in [False,True]:
            off=count*int(back)
            for j in range(rows):
                for i in range(cols):
                    a=off+j*(cols+1)+i;f=(a,a+1,a+cols+2,a+cols+1);faces.append(tuple(reversed(f)) if back else f);slots.append(min(int(back),len(mats)-1))
        edge=list(range(cols+1))+[j*(cols+1)+cols for j in range(1,rows+1)]+[rows*(cols+1)+i for i in reversed(range(cols))]+[j*(cols+1) for j in reversed(range(1,rows))]
        for k,a in enumerate(edge):b=edge[(k+1)%len(edge)];faces.append((a,b,count+b,count+a));slots.append(len(mats)-1)
        return make(name,verts,faces,mats,parent,slots)
    # Photo confirms a continuous grey curved footwell and compact guides.
    # Its height and underside are fitted to native pivots, not surveyed data.
    def footwelltop(x,y):
        u=abs(x)/.185
        z=.294+.060*u**3
        t=max(0,min(1,(y-.84)/.15));t=t*t*(3-2*t)
        z=z*(1-t)+(surface(floortree,max(-.12,min(.12,x)),.99)+.06*max(0,u**3-(.12/.185)**3))*t
        nose=max(0,min(1,(y-.650)/.055));nose=nose*nose*(3-2*nose)
        return (surface(tubtree,x,y)+.004)*(1-nose)+z*nose
    top=[];bottom=[];cols=36;rows=28
    for j in range(rows+1):
        y=.650+.340*j/rows
        for i in range(cols+1):
            x=(2*i/cols-1)*.185
            top.append((x,y,footwelltop(x,y)))
            bottom.append((x,y,footwelltop(x,y)-.005))
    grid_shell('Pedal | structure curved footwell insert',top,bottom,cols,rows,[cover],tub.name)
    report['floorStatus']='Visible curved grey finish supported by manufacturer photo; thin panel nose joins existing tub; floor height and hidden attachments fitted to native cockpit, unverified'
    for side in [-1,1]:
        cx=side*.080
        for y in [.650]:
            z=surface(tubtree,cx,y);report['contacts'].append({'side':side,'pointM':[cx,y,z],'insertM':.001})
        report['aftFloorContacts'].append([cx,.99,surface(floortree,cx,.99)])
        top=[];bottom=[];cols=8;rows=20
        for j in range(rows+1):
            t=j/rows;y=.690+.190*t
            width=.008-.0015*abs(2*t-1)**8
            for i in range(cols+1):
                u=i/cols*2-1;x=cx+u*width
                top.append((x,y,.3075+.0085*math.sqrt(max(0,1-u*u))))
                bottom.append((x,y,footwelltop(x,y)-.001))
        grid_shell('Pedal | structure compact longitudinal guide '+str(side),top,bottom,cols,rows,[metal],tub.name)
        report['guideContacts'].append({'side':side,'floorM':[cx,.744,footwelltop(cx,.744)],'bearingM':[cx,.752,.316]})
        # Compact transverse shoe bridges the two bearing feet to the guide.
        verts=[];faces=[];steps=32
        for z,scale in [(.299,.88),(.301,1),(.3145,1),(.316,.88)]:
            for k in range(steps):
                angle=k/steps*math.tau;c=math.cos(angle);s=math.sin(angle)
                x=cx+.030*math.copysign(abs(c)**.45,c)*scale;y=.752+.018*math.copysign(abs(s)**.45,s)*scale
                verts.append((x,y,max(z,footwelltop(x,y)-.001) if z<.302 else z))
        for ring in range(3):
            for k in range(steps):faces.append((ring*steps+k,ring*steps+(k+1)%steps,(ring+1)*steps+(k+1)%steps,(ring+1)*steps+k))
        faces.extend([tuple(reversed(range(steps))),tuple(3*steps+k for k in range(steps))])
        make('Pedal | structure compact cross support '+str(side),verts,faces,[metal],tub.name)
        for sign in [-1,1]:
            x=cx+sign*.018;y=.752;verts=[];faces=[];steps=24
            # Rounded, flattened mounting flange underneath each formed cheek.
            for z,scale in [(.3145,.88),(.3152,1),(.3193,1),(.320,.88)]:
                for k in range(steps):
                    a=k/steps*math.tau;c=math.cos(a);s=math.sin(a)
                    verts.append((x+.008*math.copysign(abs(c)**.45,c)*scale,y+.014*math.copysign(abs(s)**.45,s)*scale,z))
            for ring in range(3):
                for k in range(steps):faces.append((ring*steps+k,ring*steps+(k+1)%steps,(ring+1)*steps+(k+1)%steps,(ring+1)*steps+k))
            faces.extend([tuple(reversed(range(steps))),tuple(3*steps+k for k in range(steps))])
            parent='Pedal | lower cross pin '+str(side)
            make('Pedal | structure bearing foot '+str(side)+' '+str(sign),verts,faces,[metal],parent)
            report['feet'].append({'pin':parent,'cheek':'Pedal | fixed pivot cheek '+str(side)+' '+str(sign),'contactM':[x,y,.316]})
            for fore in [-1,1]:
                yy=y+fore*.010;verts=[];faces=[];steps=16
                for z,r in [(.3195,.0027),(.3203,.0027),(.321,.0023)]:
                    for k in range(steps):a=k/steps*math.tau;verts.append((x+r*math.cos(a),yy+r*math.sin(a),z))
                for ring in range(2):
                    for k in range(steps):faces.append((ring*steps+k,ring*steps+(k+1)%steps,(ring+1)*steps+(k+1)%steps,(ring+1)*steps+k))
                faces.extend([tuple(reversed(range(steps))),tuple(2*steps+k for k in range(steps))])
                make('Pedal | structure foot fastener '+str(side)+' '+str(sign)+' '+str(fore),verts,faces,[fastener],parent)
    report['meshChecks']={}
    for obj in extras:
        if not obj.name.startswith('Pedal | structure'):continue
        bm=bmesh.new();bm.from_mesh(obj.data)
        report['meshChecks'][obj.name]={'nonManifoldEdges':sum(not e.is_manifold for e in bm.edges),'zeroAreaFaces':sum(f.calc_area()<1e-14 for f in bm.faces)};bm.free()
    return report
