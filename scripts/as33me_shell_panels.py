"""Photo-informed cockpit panels conforming to the native fuselage tub.

Trim depth and panel boundaries are fitted; no measured factory sections claimed.
"""
import bpy,bmesh,math
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def conform_side_panels(extras,parts):
    tub=bpy.data.objects['Cockpit liner']
    tree=BVHTree.FromPolygons([tub.matrix_world@v.co for v in tub.data.vertices],[list(p.vertices) for p in tub.data.polygons])
    report={'reference':'https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0252.jpg','rearReference':'https://www.alexander-schleicher.de/wp-content/uploads/2020/05/AS-33-IMG_4282-WEB.jpg','scope':'Curved lower console panels and thin rear removable panels fitted to native fuselage tub; local control mounting lands retained. Panel boundaries and trim thickness are fitted, not factory measurements.','panels':{},'rearContacts':[],'floorJoins':[]}
    rim=bpy.data.objects['Canopy gasket']
    rimpoints=[rim.matrix_world@v.co for v in rim.data.vertices]
    rimedges=[(rimpoints[e.vertices[0]],rimpoints[e.vertices[1]]) for e in rim.data.edges]
    sillcache={}
    def canopy_limit(side,y):
        key=(side,round(y,7))
        if key not in sillcache:
            heights=[]
            for a,b in rimedges:
                if (a.y-y)*(b.y-y)<=0 and abs(a.y-b.y)>1e-9:
                    t=(y-a.y)/(b.y-a.y);x=a.x+(b.x-a.x)*t
                    if x*side>.15:heights.append(a.z+(b.z-a.z)*t)
            if not heights:raise RuntimeError('Missing canopy sill section '+str(key))
            sillcache[key]=max(heights)-.0005
        return sillcache[key]
    report['canopyEdgeClearanceM']=.0005
    report['canopyHeightCorrections']={}
    report['longitudinalTransitions']={}
    def smooth(t):
        t=max(0,min(1,t));return t*t*t*(t*(t*6-15)+10)
    def shell_hit(side,y,z):
        p,n,i,d=tree.ray_cast(Vector((0,y,z)),Vector((side,0,0)),.4)
        if p is None:
            for dz in [.004,.010,.020,.035,.055]:
                p,n,i,d=tree.ray_cast(Vector((0,y,z-dz)),Vector((side,0,0)),.4)
                if p is not None:
                    p.z=z;break
        if p is None:raise RuntimeError('No tub section '+str((side,y,z)))
        if n.x*side>0:n=-n
        return p,n
    for side,name in [(1,'Port | fitted console liner'),(-1,'Starboard | fitted console liner')]:
        obj=bpy.data.objects[name];obj.data=obj.data.copy()
        bm=bmesh.new();bm.from_mesh(obj.data)
        long=[e for e in bm.edges if (obj.matrix_world.to_3x3()@(e.verts[0].co-e.verts[1].co)).length>.022]
        bmesh.ops.subdivide_edges(bm,edges=long,cuts=2,use_grid_fill=True)
        bm.to_mesh(obj.data);bm.free()
        inverse=obj.matrix_world.inverted();shifts=[];depths=[];stations=[]
        original_top=max((obj.matrix_world@v.co).z for v in obj.data.vertices);lowered=[]
        for v in obj.data.vertices:
            p=obj.matrix_world@v.co;old=p.copy();x=abs(p.x)
            # Stretch only the unoccupied ends, leaving every control land fixed.
            # The trim becomes a thin shell return rather than a capped console box.
            nose=smooth((1.025-p.y)/.059)
            aft=smooth((p.y-1.53)/.074)
            p.y+=-.186*nose+.256*aft
            fade=max(nose,aft)
            wall=.305-.021*max(0,min(1,(1.25-p.y)/.29))
            hit,n=shell_hit(side,p.y,p.z);outer=abs(hit.x)
            depth=max(0,wall-x)
            # Thin compound-curved trim instead of a broad shelf projecting
            # toward the seat. The local fascia remains for existing controls.
            fitted=outer-((.003+.022*(1-math.exp(-depth/.018)))*(1-fade)+(.00015+.00015*min(1,depth/.03))*fade)
            if side>0:
                trim_land=.0065*math.exp(-((p.y-1.365)/.055)**6)*math.exp(-((p.z-.418)/.025)**4)
                fitted-=trim_land*smooth(depth/.020)
            lower=1-smooth((p.z-.485)/.050)
            outboard=smooth((x-(wall-.018))/.014)
            weight=max(lower,outboard,fade)
            protect=0
            if side>0:
                along=smooth((p.y-1.045)/.035)*(1-smooth((p.y-1.33)/.035))
                protect=along*smooth((p.z-.485)/.015)*(1-smooth((x-.277)/.012))
            if side<0:
                vent=math.hypot(p.y-1.166,p.z-.50)
                protect=max(protect,1-smooth((vent-.035)/.035))
                ballast=max(abs(p.y-1.121)/.032,abs(p.z-.455)/.055)
                protect=max(protect,1-smooth((ballast-.65)/.65))
                gear=smooth((p.y-1.225)/.030)*(1-smooth((p.y-1.43)/.030))
                gear*=smooth((p.z-.490)/.015)*(1-smooth((p.z-.536)/.015))
                protect=max(protect,gear)
                for y,z in [(1.42,.516),(1.49,.495)]:
                    r=math.hypot(p.y-y,p.z-z);protect=max(protect,1-smooth((r-.014)/.025))
            # Retain mounting lands on the inboard face, blending the outside
            # perimeter into the fuselage regardless of the mounting pocket.
            protect*=smooth(depth/.016)
            weight*=1-protect
            p.x=side*(x+(fitted-x)*weight)
            # Compress the upper 45 mm smoothly, preserving the wall profile
            # while tapering every upper edge below the real local sill.
            limit=canopy_limit(side,p.y);excess=max(0,original_top-limit)
            dz=excess*smooth((p.z-(original_top-.045))/.045)
            p.z-=dz
            if fade>0:
                endpoint,n=shell_hit(side,p.y,p.z)
                inset=.00015+.00015*min(1,depth/.03)
                p.x=p.x*(1-fade)+side*(abs(endpoint.x)-inset)*fade
            lowered.append(dz);v.co=inverse@p
            shifts.append((p-old).length)
            if lower>.999 and protect<.01 and .99<p.y<1.59:
                depths.append(outer-abs(p.x))
        # Source trim has split material seams. Weld and triangulate before
        # export so conforming the thin returns cannot leave collapsed facets.
        bm=bmesh.new();bm.from_mesh(obj.data)
        bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-7)
        bmesh.ops.triangulate(bm,faces=list(bm.faces))
        bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.calc_area()<1e-13],context='FACES_ONLY')
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(obj.data);bm.free()
        for mod in list(obj.modifiers):
            if mod.type=='BEVEL':obj.modifiers.remove(mod)
        obj.data.update()
        for poly in obj.data.polygons:
            poly.use_smooth=True
            centre=obj.matrix_world@poly.center
            if centre.y<.88 or centre.y>1.76:poly.material_index=0
        obj.data.update()
        # Discard normals imported for the former flat console surfaces.
        obj.data.normals_split_custom_set([(0.,0.,0.)]*len(obj.data.loops))
        # Give the curved walls physical Y/Z grain mapping; X/Z mapping on
        # nearly vertical walls stretched the original grain into streaks.
        for index,mat in enumerate(list(obj.data.materials)):
            finish=mat.copy();finish.name=mat.name+' | curved panel finish'
            for node in finish.node_tree.nodes:
                if node.type=='NORMAL_MAP':node.inputs['Strength'].default_value=.035
            obj.data.materials[index]=finish
        uv=obj.data.uv_layers.active
        normal_matrix=obj.matrix_world.to_3x3().inverted().transposed()
        for poly in obj.data.polygons:
            normal=normal_matrix@poly.normal
            for loop_index in poly.loop_indices:
                point=obj.matrix_world@obj.data.vertices[obj.data.loops[loop_index].vertex_index].co
                uv.data[loop_index].uv=(point.y/.025,(point.x if abs(normal.z)>abs(normal.x) else point.z)/.025)
        report['canopyHeightCorrections'][name]=max(lowered)
        pts=[obj.matrix_world@v.co for v in obj.data.vertices]
        joins=[]
        for end in [min(p.y for p in pts),max(p.y for p in pts)]:
            points=[p for p in pts if abs(p.y-end)<1e-5]
            offsets=[abs(shell_hit(side,p.y,p.z)[0].x)-abs(p.x) for p in points]
            joins.append({'stationM':end,'maximumShellInsetM':max(offsets),'minimumShellInsetM':min(offsets),'vertices':len(points)})
        report['longitudinalTransitions'][name]={'frontM':min(p.y for p in pts),'rearM':max(p.y for p in pts),'ends':joins,'controlIntervalUnstretchedM':[1.025,1.53]}
        report['panels'][name]={'vertices':len(obj.data.vertices),'maximumCorrectionM':max(shifts),'lowerShellOffsetMinM':min(depths),'lowerShellOffsetMaxM':max(depths),'shellSamples':len(depths)}
    # Closed cubic cove returns connect the panel's actual lower edge to
    # the continuous floor perimeter, replacing the old angular carpet boxes.
    floor=bpy.data.objects['Cockpit | continuous carpet floor']
    floortree=BVHTree.FromPolygons([floor.matrix_world@v.co for v in floor.data.vertices],[list(p.vertices) for p in floor.data.polygons])
    cove_material=bpy.data.materials['AS33 interior | fine grain graphite sidewall'].copy()
    cove_material.name='AS33 interior | smooth grey footwell cove'
    shader=next(n for n in cove_material.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value=(.145,.15,.15,1);shader.inputs['Roughness'].default_value=.83
    for n in cove_material.node_tree.nodes:
        if n.type=='NORMAL_MAP':n.inputs['Strength'].default_value=.035
    for side,name in [(-1,'Footwell | carpeted side and floor'),(1,'Footwell | carpeted side and floor.001')]:
        panel=bpy.data.objects['Port | fitted console liner' if side>0 else 'Starboard | fitted console liner']
        paneltree=BVHTree.FromPolygons([panel.matrix_world@v.co for v in panel.data.vertices],[list(p.vertices) for p in panel.data.polygons])
        obj=bpy.data.objects[name];verts=[];faces=[];top=[];back=[];rows=28;cols=18
        for j in range(rows+1):
            y=.978+.372*j/rows;floor_y=min(y,1.289)
            p,n,i,d=floortree.ray_cast(Vector((.05*side,floor_y,.60)),Vector((0,0,-1)),.5)
            if p is None:raise RuntimeError('No native floor '+str(y))
            floor_z=p.z+.04225*max(0,y-1.289)
            lo=.05;hi=.22
            for k in range(16):
                mid=(lo+hi)/2
                p,n,i,d=floortree.ray_cast(Vector((mid*side,floor_y,.60)),Vector((0,0,-1)),.5)
                if p is None:hi=mid
                else:lo=mid
            floor_x=lo-.0004
            wall=None
            for k in range(200):
                z=.36+k*.001
                p,n,i,d=paneltree.ray_cast(Vector((0,y,z)),Vector((side,0,0)),.4)
                if p is not None:
                    p,n,i,d=paneltree.ray_cast(Vector((0,y,z+.003)),Vector((side,0,0)),.4)
                    if p is not None:wall=p;break
            if wall is None:raise RuntimeError('No panel lower join '+str((side,y)))
            wall_x=abs(wall.x);wall_z=wall.z
            p0=Vector((floor_x,floor_z+.00015));p3=Vector((wall_x,wall_z))
            p1=p0+Vector(((wall_x-floor_x)*.55228475,0));p2=p3-Vector((0,(wall_z-floor_z)*.55228475))
            curve=[]
            for i in range(cols+1):
                t=i/cols;curve.append((1-t)**3*p0+3*(1-t)**2*t*p1+3*(1-t)*t*t*p2+t**3*p3)
            for i,p in enumerate(curve):
                tangent=(curve[min(cols,i+1)]-curve[max(0,i-1)]).normalized()
                normal=Vector((-tangent.y,tangent.x))
                top.append((side*p.x,y,p.y));q=p-normal*.003;back.append((side*q.x,y,q.y))
            if j in [2,7,14,21]:
                report['floorJoins'].append({'side':side,'floorM':[side*floor_x,y,floor_z],'panelM':list(wall)})
        verts=top+back;count=len(top)
        for rear in [False,True]:
            off=count*int(rear)
            for j in range(rows):
                for i in range(cols):
                    a=off+j*(cols+1)+i;f=(a,a+1,a+cols+2,a+cols+1);faces.append(tuple(reversed(f)) if rear else f)
        edge=list(range(cols+1))+[j*(cols+1)+cols for j in range(1,rows+1)]+[rows*(cols+1)+i for i in reversed(range(cols))]+[j*(cols+1) for j in reversed(range(1,rows))]
        for k,a in enumerate(edge):b=edge[(k+1)%len(edge)];faces.append((a,b,count+b,count+a))
        data=bpy.data.meshes.new(name+' | compound curved floor return');data.from_pydata(verts,[],faces);data.materials.append(cove_material)
        bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
        for f in data.polygons:f.use_smooth=True
        uv=data.uv_layers.new(name='Physical footwell grain')
        for loop in data.loops:
            p=data.vertices[loop.vertex_index].co;uv.data[loop.index].uv=(p.y/.025,p.x/.025)
        data.transform(obj.matrix_world.inverted());obj.data=data
        for mod in list(obj.modifiers):obj.modifiers.remove(mod)
        parts.append(obj)
        bm=bmesh.new();bm.from_mesh(data)
        report.setdefault('floorMeshChecks',{})[name]={'nonManifoldEdges':sum(not e.is_manifold for e in bm.edges),'zeroAreaFaces':sum(f.calc_area()<1e-14 for f in bm.faces)};bm.free()
    lining=bpy.data.materials['AS33 interior | fine grain graphite sidewall']
    panelmat=lining.copy();panelmat.name='AS33 interior | removable shell-conforming rear panel'
    shader=next(n for n in panelmat.node_tree.nodes if n.type=='BSDF_PRINCIPLED');shader.inputs['Base Color'].default_value=(.105,.116,.118,1);shader.inputs['Roughness'].default_value=.78
    screw=bpy.data.materials['AS33 interior | brushed restraint and sill hardware']
    def make(name,verts,faces,material):
        data=bpy.data.meshes.new(name);data.from_pydata(verts,[],faces);data.materials.append(material)
        for f in data.polygons:f.use_smooth=True
        uv=data.uv_layers.new(name='Panel fine grain')
        for loop in data.loops:
            p=data.vertices[loop.vertex_index].co;uv.data[loop.index].uv=(p.y/.06,p.z/.06)
        bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
        obj=bpy.data.objects.new(name,data);bpy.context.scene.collection.objects.link(obj);obj['as33AttachTo']=tub.name;extras.append(obj);return obj
    for side in [-1,1]:
        verts=[];faces=[];cols=8;rows=14;count=(cols+1)*(rows+1)
        for back in [False,True]:
            for j in range(rows+1):
                t=j/rows
                for i in range(cols+1):
                    u=i/cols*2-1;y=1.56+.37*t+.006*abs(u)**8*(1-2*t)
                    z=(.47+.025*t)*(1-(u+1)/2)+(.57+.23*t)*(u+1)/2
                    z+=.004*(1-u*u)*abs(2*t-1)**8
                    p,n=shell_hit(side,y,z);verts.append(p+n*(-.0003 if back else .0020))
        for back in [False,True]:
            off=count*int(back)
            for j in range(rows):
                for i in range(cols):
                    a=off+j*(cols+1)+i;f=(a,a+1,a+cols+2,a+cols+1);faces.append(tuple(reversed(f)) if back else f)
        edge=list(range(cols+1))+[j*(cols+1)+cols for j in range(1,rows+1)]+[rows*(cols+1)+i for i in reversed(range(cols))]+[j*(cols+1) for j in reversed(range(1,rows))]
        for k,a in enumerate(edge):b=edge[(k+1)%len(edge)];faces.append((a,b,count+b,count+a))
        make('Sidewall | curved rear removable panel '+str(side),verts,faces,panelmat)
        for y,z in [(1.585,.495),(1.65,.605),(1.80,.69),(1.90,.75),(1.90,.53)]:
            p,n=shell_hit(side,y,z);report['rearContacts'].append({'side':side,'tubM':list(p),'frontM':list(p+n*.002)})
            axis=Vector((0,1,0));axis=(axis-n*axis.dot(n)).normalized();other=n.cross(axis);verts=[];faces=[];steps=16
            for depth,r in [(.0018,.0027),(.0024,.003),(.0030,.0024)]:
                for k in range(steps):
                    a=k/steps*math.tau;verts.append(p+n*depth+axis*r*math.cos(a)+other*r*math.sin(a))
            for ring in range(2):
                for k in range(steps):faces.append((ring*steps+k,ring*steps+(k+1)%steps,(ring+1)*steps+(k+1)%steps,(ring+1)*steps+k))
            faces.extend([tuple(reversed(range(steps))),tuple(2*steps+k for k in range(steps))])
            make('Sidewall | rear panel captive head '+str(side)+' '+str(y),verts,faces,screw)
    report['rearMeshChecks']={}
    for obj in extras:
        if not obj.name.startswith('Sidewall |'):continue
        bm=bmesh.new();bm.from_mesh(obj.data)
        report['rearMeshChecks'][obj.name]={'nonManifoldEdges':sum(not e.is_manifold for e in bm.edges),'zeroAreaFaces':sum(f.calc_area()<1e-14 for f in bm.faces)};bm.free()
    return report
