"""Editable NURBS spine and subdivision control cages for the AS33 stick."""
import bpy, bmesh, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def rebuild_stick(parts, extras, hide_names):
    collection=bpy.data.collections.get('Authoring | stick NURBS and control cages')
    if collection is None:
        collection=bpy.data.collections.new('Authoring | stick NURBS and control cages')
        bpy.context.scene.collection.children.link(collection)
    report={'technique':'NURBS centreline, Catmull-Clark quad lofts and swept seam curves','cages':{},'guides':[]}
    def nurbs(name,points,radius=0):
        data=bpy.data.curves.new(name,'CURVE');data.dimensions='3D';data.resolution_u=16
        spline=data.splines.new('NURBS');spline.points.add(len(points)-1)
        for p,co in zip(spline.points,points):p.co=(*co,1)
        spline.order_u=min(4,len(points));spline.use_endpoint_u=True
        data.bevel_depth=radius;data.bevel_resolution=2;data.use_fill_caps=True
        obj=bpy.data.objects.new(name,data);collection.objects.link(obj);return obj
    def loft(name,rings,steps=16,level=2,slot=None):
        obj=bpy.data.objects[name];vertices=[];faces=[];slots=[]
        for ring in rings:vertices.extend(ring)
        for j in range(len(rings)-1):
            for i in range(steps):
                faces.append((j*steps+i,j*steps+(i+1)%steps,(j+1)*steps+(i+1)%steps,(j+1)*steps+i))
                slots.append((0 if j==0 else 1) if slot=='grip' else (1 if j>=3 else 0) if slot=='housing' else 0)
        faces.extend([tuple(reversed(range(steps))),tuple((len(rings)-1)*steps+i for i in range(steps))]);slots.extend([slots[0],slots[-1]])
        data=bpy.data.meshes.new(name+' | editable quad loft');data.from_pydata(vertices,[],faces)
        for mat in obj.data.materials:data.materials.append(mat)
        for p,index in zip(data.polygons,slots):p.material_index=index;p.use_smooth=True
        uv=data.uv_layers.new(name='Stick surface UV')
        for polygon in data.polygons:
            seam=any(data.loops[i].vertex_index%steps==0 for i in polygon.loop_indices) and any(data.loops[i].vertex_index%steps==steps-1 for i in polygon.loop_indices)
            for i in polygon.loop_indices:
                vertex=data.loops[i].vertex_index;u=vertex%steps
                uv.data[i].uv=((steps if seam and u==0 else u)/steps,vertex//steps/(len(rings)-1))
        bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
        data.transform(obj.matrix_world.inverted());obj.data=data
        for modifier in list(obj.modifiers):obj.modifiers.remove(modifier)
        modifier=obj.modifiers.new('Editable ergonomic surface | Catmull-Clark','SUBSURF');modifier.levels=level;modifier.render_levels=level
        if obj not in parts:parts.append(obj)
        report['cages'][name]={'vertices':len(data.vertices),'quadFaces':sum(len(p.vertices)==4 for p in data.polygons),'subdivisionLevel':level}
        return obj
    # The NURBS guide drives the changing lean of the grip. Preserve its
    # evaluated centreline and the visible quad cage in the editable .blend.
    spine=nurbs('Stick authoring | NURBS palm spine',[(.008,1.239,.491),(.009,1.241,.511),(.011,1.247,.536),(.013,1.253,.561),(.014,1.263,.589),(.015,1.268,.614)])
    bpy.context.view_layer.update();evaluated=spine.evaluated_get(bpy.context.evaluated_depsgraph_get());sample=evaluated.to_mesh()
    centres=[v.co.copy() for v in sample.vertices];evaluated.to_mesh_clear()
    if len(centres)<2:raise RuntimeError('NURBS stick spine did not evaluate')
    report['guides'].append(spine.name);spine.hide_render=True;spine.hide_set(True)
    profile=[(.0135,.014),(.015,.016),(.018,.020),(.0205,.023),(.021,.024),(.0205,.024),(.020,.0225),(.0195,.020),(.019,.019),(.020,.0185),(.019,.017),(.016,.014)]
    rings=[];seam=[]
    for j,(rx,ry) in enumerate(profile):
        t=j/(len(profile)-1);centre=centres[round(t*(len(centres)-1))];ring=[]
        for i in range(24):
            angle=i*math.tau/24;c=math.cos(angle);s=math.sin(angle)
            # A soft thumb saddle and asymmetric palm crown replace the
            # uniform inherited oval. No disconnected intersecting lobes.
            saddle=1-.12*math.exp(-((t-.74)/.13)**2)*max(0,c)**4
            x=rx*c*saddle;y=ry*s
            x+=.0013*math.exp(-((t-.40)/.20)**2)-.0008*math.exp(-((t-.75)/.12)**2)
            x+=.0012*math.exp(-((t-.62)/.10)**2)*max(0,c)**3
            y-=.0011*math.sin(math.pi*t)*max(0,-s)**3
            ring.append(centre+Vector((x,y,0)))
        rings.append(ring)
        seam.append(ring[8]+Vector((.0001,.0003,0)))
    grip=loft('Stick | waisted leather handgrip',rings,24,slot='grip')
    bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get();evaluated=grip.evaluated_get(deps);surface=evaluated.to_mesh()
    tree=BVHTree.FromPolygons([grip.matrix_world@v.co for v in surface.vertices],[list(p.vertices) for p in surface.polygons]);evaluated.to_mesh_clear()
    seam=[tree.find_nearest(p)[0]+tree.find_nearest(p)[1]*.00020 for p in seam]
    hide_names.append('Stick grip | sewn seam')
    bpy.data.objects['Stick grip | sewn seam'].hide_render=True
    bpy.data.objects['Stick grip | sewn seam'].hide_set(True)
    for side in [-1,1]:
        points=[p+Vector((side*.00055,0,0)) for p in seam]
        curve=nurbs('Stick | NURBS leather seam '+str(side),points,.00016)
        curve.data.materials.append(bpy.data.objects['Stick grip | sewn seam'].data.materials[0])
        curve['as33AttachTo']='Stick roll pivot';extras.append(curve);report['guides'].append(curve.name)
    thread=bpy.data.materials.new('AS33 stick | fine grey leather lacing');thread.use_nodes=True
    shader=next(n for n in thread.node_tree.nodes if n.type=='BSDF_PRINCIPLED');shader.inputs['Base Color'].default_value=(.11,.115,.12,1);shader.inputs['Roughness'].default_value=.88
    data=bpy.data.curves.new('Stick leather | diagonal seam stitches','CURVE');data.dimensions='3D';data.bevel_depth=.00011;data.bevel_resolution=1;data.use_fill_caps=True
    for j in range(27):
        t=(j+.5)/27*(len(seam)-1);index=min(int(t),len(seam)-2);p=seam[index].lerp(seam[index+1],t-index)
        tangent=(seam[index+1]-seam[index]).normalized();hit,surface_normal,index,distance=tree.find_nearest(p);across=tangent.cross(surface_normal).normalized()
        for handed in [-1,1]:
            spline=data.splines.new('POLY');spline.points.add(1)
            for point,side in zip(spline.points,[-1,1]):
                hit,normal,index,distance=tree.find_nearest(p+across*(side*.0011)+tangent*(side*.00065*handed))
                point.co=(*(hit+normal*.00027),1)
    stitch=bpy.data.objects.new('Stick | fitted diagonal leather stitches',data);collection.objects.link(stitch);data.materials.append(thread);stitch['as33AttachTo']='Stick roll pivot';extras.append(stitch)
    # Remote front and shell share the existing button plane and retain all
    # button/legend placements, pitch/roll parents and functional names.
    origin=Vector((.015,1.2738,.6128));normal=Vector((0,.89,.456)).normalized();up=Vector((0,-normal.z,normal.y));right=Vector((1,0,0))
    def remote_ring(depth,scale):
        ring=[]
        for i in range(24):
            a=i*math.tau/24;c=math.cos(a);s=math.sin(a)
            u=math.copysign(abs(c)**.55,c)*.0215*(1+.04*s)
            v=math.copysign(abs(s)**.65,s)*.027
            ring.append(origin+right*(u*scale)+up*(v*scale)+normal*depth)
        return ring
    loft('Stick | rounded remote head',[remote_ring(d,s) for d,s in [(-.005,.88),(-.003,.98),(.0025,1),(.0037,1),(.0039,.985)]],24,1)
    loft('Stick | remote housing and perimeter seal',[remote_ring(d,s) for d,s in [(-.012,.79),(-.011,.9),(-.006,1.01),(.0015,1.025),(.0028,1.025),(.0029,1.01)]],24,1,'housing')
    # Individually turned elastomer caps and seating gaskets, retaining the
    # original button identities, centres and functional layout.
    report['buttons']=[]
    button_names=['Stick | remote button']+['Stick | remote button.'+str(i).zfill(3) for i in range(1,6)]
    button_datums=[(0,-.0001018,.00551046),(.01196,.005898,.00479606),(-.01196,.005898,.00479606),(0,.0158975,.00459205),(.00828,-.0121012,.00479612),(-.00828,-.0121012,.00479612)]
    for name,(u,v,radius) in zip(button_names,button_datums):
        centre=origin+right*u+up*v;central=name=='Stick | remote button'
        if central:radius*=.92
        profile=[(.0028,1),(.0034,1),(.0041,.99),(.0043,.92),(.0055,.91),(.0060,.88),(.0066 if central else .00615,.83 if central else .86),(.0060 if central else .0061,.30)]
        button_rings=[]
        for j,(depth,scale) in enumerate(profile):
            ring=[]
            for i in range(24):
                a=i*math.tau/24;r=radius*scale*(1+(.018*math.cos(12*a) if central and j>=4 else 0))
                ring.append(centre+right*(r*math.cos(a))+up*(r*math.sin(a))+normal*depth)
            button_rings.append(ring)
        button=loft(name,button_rings,24,1,'grip')
        for slot in range(2):
            mat=bpy.data.materials.new('AS33 stick | '+('button seating gasket' if slot==0 else 'tactile button cap'));mat.use_nodes=True
            shader=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
            for link in list(shader.inputs['Base Color'].links):mat.node_tree.links.remove(link)
            for input_name in ['Normal','Roughness','Metallic']:
                for link in list(shader.inputs[input_name].links):mat.node_tree.links.remove(link)
            shader.inputs['Metallic'].default_value=0
            colour=.009 if slot==0 else .030
            shader.inputs['Base Color'].default_value=(colour,colour*1.04,colour*1.07,1);shader.inputs['Roughness'].default_value=.78 if slot==0 else .69
            button.data.materials[slot]=mat
        report['buttons'].append({'name':name,'radiusM':radius,'centreUVM':[u,v],'centralConcaveHat':central,'topDepthM':.0066 if central else .00615})
    def detail(name,vertices,faces,mat):
        data=bpy.data.meshes.new(name);data.from_pydata(vertices,[],faces);data.materials.append(mat)
        obj=bpy.data.objects.new(name,data);collection.objects.link(obj);obj['as33AttachTo']='Stick roll pivot';extras.append(obj)
        return obj
    metal=bpy.data.materials.new('AS33 stick | satin remote fasteners');metal.use_nodes=True
    shader=next(n for n in metal.node_tree.nodes if n.type=='BSDF_PRINCIPLED');shader.inputs['Base Color'].default_value=(.24,.25,.26,1);shader.inputs['Metallic'].default_value=.75;shader.inputs['Roughness'].default_value=.43
    ink=bpy.data.materials.new('AS33 stick | recessed screw drives');ink.use_nodes=True
    shader=next(n for n in ink.node_tree.nodes if n.type=='BSDF_PRINCIPLED');shader.inputs['Base Color'].default_value=(.006,.007,.008,1);shader.inputs['Roughness'].default_value=.8
    # Supersede the inherited fasteners so the face has four screws, rather
    # than retaining the old ones underneath the new shell.
    for obj in list(bpy.data.objects):
        if obj.name.startswith(('Remote | countersunk screw','Remote | screw drive')):
            hide_names.append(obj.name);obj.hide_render=True;obj.hide_set(True)
    for u,v in [(-.0155,.019),(.0155,.019),(-.0165,-.0045),(.0165,-.0045)]:
        centre=origin+right*u+up*v;vertices=[];faces=[]
        for depth,radius in [(.0038,.0016),(.0043,.00165),(.0046,.00135)]:
            for i in range(16):
                a=i*math.tau/16;vertices.append(centre+right*(radius*math.cos(a))+up*(radius*math.sin(a))+normal*depth)
        for j in range(2):
            for i in range(16):faces.append((j*16+i,j*16+(i+1)%16,(j+1)*16+(i+1)%16,(j+1)*16+i))
        faces.append(tuple(32+i for i in range(16)));detail('Stick | inset remote screw '+str(u)+' '+str(v),vertices,faces,metal)
        vertices=[];faces=[]
        for axis,other in [(right,up),(up,right)]:
            k=len(vertices)
            for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]:vertices.append(centre+normal*.00462+axis*(a*.0010)+other*(b*.00017))
            faces.append((k,k+1,k+2,k+3))
        detail('Stick | cross recess '+str(u)+' '+str(v),vertices,faces,ink)
    marking=bpy.data.materials.new('AS33 stick | matte navigation markings');marking.use_nodes=True
    shader=next(n for n in marking.node_tree.nodes if n.type=='BSDF_PRINCIPLED');shader.inputs['Base Color'].default_value=(.72,.74,.72,1);shader.inputs['Roughness'].default_value=.8
    nav=report['buttons'][0];centre=origin+right*nav['centreUVM'][0]+up*nav['centreUVM'][1]+normal*.0042
    for direction,across in [(right,up),(-right,up),(up,right),(-up,right)]:
        p=centre+direction*.0068
        detail('Stick | navigation direction '+str(tuple(direction)),[p+direction*.0009,p-direction*.0006+across*.00065,p-direction*.0006-across*.00065],[(2,1,0)],marking)
    ptt=report['buttons'][5];centre=origin+right*ptt['centreUVM'][0]+up*ptt['centreUVM'][1]+normal*.0063
    ring=[centre+right*(.00055*math.cos(i*math.tau/16))+up*(.00055*math.sin(i*math.tau/16)) for i in range(16)]
    detail('Stick | PTT tactile centre pip',ring,[tuple(reversed(range(16)))],bpy.data.objects['Stick | remote button.005'].data.materials[1])
    report['fastenerCount']=4;report['navigationMarkings']=4;report['leatherStitches']=54
    # Rear trim-release assembly. Retain the native two object identities and
    # their shared pitch/roll parent; the hidden trim cable is not invented.
    support=nurbs('Stick authoring | NURBS trim-release support',[(.006,1.239,.549),(.006,1.229,.548),(.006,1.222,.543),(.006,1.2185,.535),(.006,1.218,.529)])
    bpy.context.view_layer.update();evaluated=support.evaluated_get(bpy.context.evaluated_depsgraph_get());sample=evaluated.to_mesh();path=[v.co.copy() for v in sample.vertices];evaluated.to_mesh_clear()
    support.hide_render=True;support.hide_set(True);report['guides'].append(support.name)
    rings=[]
    for j in range(10):
        i=round(j/9*(len(path)-1));p=path[i];tangent=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized();side=Vector((1,0,0));thick=tangent.cross(side).normalized()
        # A broader inserted root fairs into the exposed flattened stem.
        width=.0034*(1-j/9)+.0023*(j/9);depth=.00135*(1-j/9)+.0010*(j/9)
        rings.append([p+side*(width*math.cos(k*math.tau/16))+thick*(depth*math.sin(k*math.tau/16)) for k in range(16)])
    arm=loft('Stick | trim release paddle arm',rings,16,1)
    arm.data.materials[0]=metal
    rings=[]
    for z,rx,ry,cy in [(.5125,.003,.0028,1.222),(.514,.0055,.0037,1.2215),(.519,.0065,.004,1.221),(.526,.007,.004,1.2214),(.533,.0067,.0035,1.222),(.537,.0055,.003,1.2235),(.5395,.0035,.0025,1.2244),(.5403,.0031,.0018,1.2248)]:
        ring=[]
        for k in range(16):
            a=k*math.tau/16;c=math.cos(a);s=math.sin(a)
            hollow=1-.12*math.exp(-((z-.526)/.008)**2)*max(0,-s)**4
            ring.append(Vector((.006+rx*math.copysign(abs(c)**.85,c),cy-.005+ry*math.copysign(abs(s)**.70,s)*hollow,z)))
        rings.append(ring)
    paddle=loft('Stick | trim trigger pad',rings,16,1)
    green=bpy.data.materials.new('AS33 stick | green trim-release overmould');green.use_nodes=True
    shader=next(n for n in green.node_tree.nodes if n.type=='BSDF_PRINCIPLED');shader.inputs['Base Color'].default_value=(.012,.25,.045,1);shader.inputs['Roughness'].default_value=.56
    paddle.data.materials[0]=green
    report['rearTrimRelease']={'support':'NURBS swept flattened alloy arm with wider inserted root','paddle':'closed subdivision overmould with flatter finger face and tapered insertion neck','parent':'Stick roll pivot','armPadContactM':[.006,1.218,.529],'gripRootM':[.006,1.239,.549],'dimensions':'fitted to existing visible installation; rear dimensions not measured'}
    # The user requested the original fabric gaiter: leave its source mesh,
    # UVs and material untouched. Only the grip and remote are remodeled.
    report['gaiter']='Original source fabric and geometry preserved'
    grip=bpy.data.objects['Stick | waisted leather handgrip'];leather=grip.data.materials[1].copy();leather.name='AS33 stick | soft anthracite palm leather'
    shader=next(n for n in leather.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    # The inherited colour atlas contains shadows baked for the old grip.
    # Retain its normal map, but use a neutral leather reflectance on the new
    # UV loft instead of projecting those obsolete dark patches onto it.
    for link in list(shader.inputs['Base Color'].links):leather.node_tree.links.remove(link)
    for node in leather.node_tree.nodes:
        if node.type=='GROUP':
            for socket in node.inputs:
                if socket.name=='Occlusion':
                    for link in list(socket.links):leather.node_tree.links.remove(link)
                    socket.default_value=1
    shader.inputs['Base Color'].default_value=(.048,.052,.055,1);shader.inputs['Roughness'].default_value=.63
    for link in list(shader.inputs['Roughness'].links):leather.node_tree.links.remove(link)
    uv_node=leather.node_tree.nodes.new('ShaderNodeUVMap');uv_node.uv_map='Stick surface UV'
    grain_mapping=leather.node_tree.nodes.new('ShaderNodeMapping');grain_mapping.inputs['Scale'].default_value=(6,6,1)
    leather.node_tree.links.new(uv_node.outputs['UV'],grain_mapping.inputs['Vector'])
    for node in leather.node_tree.nodes:
        if node.type=='NORMAL_MAP':
            node.inputs['Strength'].default_value=.28
            for link in list(node.inputs['Color'].links):
                if link.from_node.type=='TEX_IMAGE':leather.node_tree.links.new(grain_mapping.outputs['Vector'],link.from_node.inputs['Vector'])
    grip.data.materials[1]=leather
    head=bpy.data.objects['Stick | rounded remote head'];face=bpy.data.materials.new('AS33 stick | matte remote fascia');face.use_nodes=True
    shader=next(n for n in face.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    for link in list(shader.inputs['Base Color'].links):face.node_tree.links.remove(link)
    for input_name in ['Normal','Roughness','Metallic']:
        for link in list(shader.inputs[input_name].links):face.node_tree.links.remove(link)
    shader.inputs['Metallic'].default_value=0
    shader.inputs['Base Color'].default_value=(.060,.065,.069,1);shader.inputs['Roughness'].default_value=.72
    head.data.materials[0]=face
    for name,checks in report['cages'].items():
        obj=bpy.data.objects[name];bm=bmesh.new();bm.from_mesh(obj.data)
        checks['nonManifoldEdges']=sum(not e.is_manifold for e in bm.edges)
        checks['zeroAreaFaces']=sum(f.calc_area()<1e-14 for f in bm.faces)
        checks['euler']=len(bm.verts)-len(bm.edges)+len(bm.faces);bm.free()
    report['reference']='AS33 manufacturer cockpit and Nordic Gliding Me cockpit photographs; hidden dimensions not measured'
    return report
