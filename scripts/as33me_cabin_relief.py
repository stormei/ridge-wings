"""Author the R15 simulator trim and pilot fit in Blender, preserving GLB indices and skin bindings."""
import bpy
import hashlib
import json
import math
import struct
import numpy as np
from pathlib import Path
from mathutils import Vector


def attribute(doc, blob, index, width):
    a = doc['accessors'][index]
    view = doc['bufferViews'][a['bufferView']]
    assert 'byteStride' not in view
    dtype = {5121:'u1', 5123:'<u2', 5125:'<u4', 5126:'<f4'}[a['componentType']]
    return np.frombuffer(blob, dtype, count=width*a['count'],
                         offset=view.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,width)


def positions(doc, blob, primitive, mesh, order, *, keep_normals=False):
    # Blender Z up to glTF Y up. Leave discontinuous export normals on hard edges.
    attr = primitive['attributes']
    xyz = attribute(doc, blob, attr['POSITION'], 3)
    normals = attribute(doc, blob, attr['NORMAL'], 3)
    for i, j in enumerate(order):
        v = mesh.vertices[j]
        xyz[i] = v.co.x, v.co.z, -v.co.y
        if keep_normals:
            continue
        n = v.normal
        direction = Vector((n.x, n.z, -n.y))
        if direction.dot(Vector(normals[i])) > .80:
            normals[i] = direction
    a = doc['accessors'][attr['POSITION']]
    a.update(min=xyz.min(0).tolist(), max=xyz.max(0).tolist())


def fit_grip(mesh, doc, blob, prim):
    # The grip joint is the first influence. Lock the pads and nails to
    # it but let the transition travel through the skin of the wrist.
    weights = attribute(doc,blob,prim['attributes']['WEIGHTS_0'],4)
    joints = attribute(doc,blob,prim['attributes']['JOINTS_0'],4)
    assert weights.dtype==np.uint16
    grip = mesh.attributes.new('grip_weight','FLOAT','POINT')
    for i,v in enumerate(mesh.vertices):
        if joints[i,0]!=1:
            continue
        t = max(0.,min(1.,(1.35-v.co.y)/.08))
        lock = t*t*(3-2*t)
        w = float(weights[i,0])/65535.
        grip.data[i].value = w+(1.-w)*lock
        value = round(grip.data[i].value*65535)
        weights[i,:2] = (value,65535-value)


def fit_hand(v, normal, left, nail):
    # Rest-space metacarpal ridges taper into the existing fingers. Preserve
    # silhouettes around the grip, under the palm and at the cuff.
    x,y,z = v.co
    up = max(0.,normal.z)
    if nail:
        v.co += normal*(.00016+.00008*up)
    elif left:
        across = x+.31*(y-1.29)
        for centre in (.101,.122,.143,.164):
            u = (across-centre)/.008
            joint = math.exp(-u*u-((y-1.289)/.014)**2)
            tendon = math.exp(-2*u*u-((y-1.332)/.043)**2)
            v.co.z += up*(.00145*joint+.00062*tendon)
    else:
        ridge = math.exp(-((y-1.213)/.028)**2)
        v.co.x -= .00115*max(0.,-normal.x)*ridge*math.cos(306*(z-.46))


def fair_skin(mesh, finish, seams, faces, normals):
    # Relax skin on a welded working surface. Leave the actual UVs,
    # nail silhouettes, joint weights and open wrist boundary untouched.
    roots = np.arange(len(finish))
    for group in seams.values():
        roots[group] = group[0]
    tri = roots[faces]
    tri = tri[(finish[tri]==0).all(axis=1)]
    edges = np.sort(np.concatenate([tri[:,[0,1]],tri[:,[1,2]],tri[:,[2,0]]]),axis=1)
    edges, counts = np.unique(edges,axis=0,return_counts=True)
    i,j = np.concatenate([edges,edges[:,::-1]]).T
    degree = np.bincount(i,minlength=len(finish))
    free = degree>0
    free[edges[counts!=2]] = False
    xyz = np.array([tuple(v.co) for v in mesh.vertices],dtype=float)
    start = xyz.copy()
    for amount in (.42,-.26,.38):
        adjacent = np.zeros_like(xyz)
        np.add.at(adjacent,i,xyz[j])
        xyz[free] += amount*(adjacent[free]/degree[free,None]-xyz[free])
    shift = xyz-start
    xyz = start + shift*np.minimum(1.,.00048/np.maximum(1.e-10,np.linalg.norm(shift,axis=1)))[:,None]
    for v in mesh.vertices:
        if free[roots[v.index]]:
            v.co = xyz[roots[v.index]]
    # Average area normals across UV splits before transferring them to
    # glTF. Preserve intentional hard borders at the nail plates and cuff.
    a,b,c = xyz[tri].transpose(1,0,2)
    face = np.cross(b-a,c-a)
    smooth = np.zeros_like(xyz)
    for k in range(3):
        np.add.at(smooth,tri[:,k],face)
    smooth = smooth[roots][:,[0,2,1]] * (1,1,-1)
    smooth /= np.maximum(1.e-12,np.linalg.norm(smooth,axis=1))[:,None]
    use = free[roots] & ((smooth*normals).sum(axis=1)>.25)
    normals[use] = smooth[use]


def flex_grip(mesh, finish):
    # Bake a control-driven curl target. Each finger turns about its
    # proximal joint, easing into the distal pad. The thumb opposes the
    # index finger. Include the nail plates in the same deformation.
    delta = mesh.attributes.new('stick_curl','FLOAT_VECTOR','POINT')
    for v,kind in zip(mesh.vertices,finish):
        if kind not in (0,10):
            continue
        x,y,z = v.co
        thumb = z>.504 and y>1.204 and x>.002
        if thumb:
            t = min(1.,max(0.,(x-.002)/.022))*min(1.,(y-1.204)/.018)
            px,py,angle = .008,1.241,-.045
        else:
            t = min(1.,max(0.,(1.213-y)/.028))*min(1.,max(0.,(x+.025)/.032))
            # Blend between phalanges at the webbing. A hard nearest-
            # finger selection used to leave a ridge across the palm.
            finger = min(3.,max(0.,(z-.456)/.020))
            i = min(2,int(finger))
            w = (finger-i)**2*(3.-2.*(finger-i))
            angles = (.032,.038,.045,.052)
            px,py = -.004-.0013*finger,1.177+.0014*finger
            distal = min(1.,max(0.,(x-.004)/.017))
            angle = (angles[i]*(1.-w)+angles[i+1]*w)*(1.+.14*distal)
        turn = angle*t*t*(3-2*t)
        a,b = math.cos(turn)-1.,math.sin(turn)
        motion = Vector((a*(x-px)-b*(y-py),b*(x-px)+a*(y-py),0.))
        if motion.length>.00235:
            motion.length = .00235
        delta.data[v.index].vector = motion
    return np.array([(d.vector.x,0.,-d.vector.y) for d in delta.data],dtype='<f4')


def pilot_fit(path):
    # Keep a true editable source in the master, independent of the assembled
    # hierarchy. The fitted GLB provides seam splits, rig and original UVs.
    raw = path.read_bytes()
    n = struct.unpack_from('<I',raw,12)[0]
    doc = json.loads(raw[20:20+n])
    blob = bytearray(raw[28+n:])
    collection = bpy.data.collections.new('R15 | pilot tailoring source')
    bpy.context.scene.collection.children.link(collection)
    collection.hide_render = collection.hide_viewport = True
    for node in doc['nodes']:
        name = node.get('name','')
        if name not in ('PF RightGrip','PF LeftRest','PF Indigo','PF FlightBlue','PF NordicJeans','PF Stitches'):
            continue
        prim = doc['meshes'][node['mesh']]['primitives'][0]
        attrs = prim['attributes']
        coords = attribute(doc,blob,attrs['POSITION'],3)
        ids = attribute(doc,blob,attrs['_SURFACE'],4)
        divisor = np.iinfo(ids.dtype).max if ids.dtype.kind=='u' else 1
        finish = np.rint(ids[:,1]*(16./divisor)).astype(int)
        faces = attribute(doc,blob,prim['indices'],1).reshape(-1,3)
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([(x,-z,y) for x,y,z in coords],[],faces.tolist())
        mesh.update()
        collection.objects.link(bpy.data.objects.new(name,mesh))
        surface = mesh.attributes.new('finish','INT','POINT')
        # Use the source's smooth normals. Blender's split UV islands have
        # separate local normals that can pull a shared edge apart.
        normals = attribute(doc,blob,attrs['NORMAL'],3)
        seams = {}
        for v, kind in zip(mesh.vertices,finish):
            nx,ny,nz = normals[v.index]
            normal = Vector((nx,-nz,ny))
            seams.setdefault((kind,*coords[v.index]),[]).append(v.index)
            surface.data[v.index].value = int(kind)
            x,y,z = v.co
            if name.endswith(('Grip','Rest')):
                # Settle fingertips onto the thigh, with the nail plates following
                # the same rest pose. Retain the wrist and the cuff attachment.
                if kind in (0,10):
                    if name.endswith('Rest'):
                        v.co.z -= .0049*min(1.,max(0.,(1.382-y)/.105))
                    elif y<1.252:
                        # Close the distal pads slightly toward the grip axis.
                        t = min(1.,(1.252-y)/.038)
                        v.co.x *= 1.-.035*t
                        v.co.y += (.0013*t)
                    fit_hand(v, normal,name.endswith('Rest'),kind==10)
                elif kind==2:
                    # Sleeve gathers against the ribbed cuff.
                    cuff = 1.414 if name.endswith('Rest') else 1.355
                    t = (y-cuff)/.057
                    gather = math.sin(218*y+49*x)+.38*math.sin(358*y-76*x+43*z)
                    v.co += normal*(.00189*math.exp(-t*t)*gather)
            else:
                # Compressed folds over the knees and shallow indentation at
                # the resting palm. Include the Euroglide stitch overlay.
                fold = math.exp(-((y-1.14)/.096)**2)
                v.co.z += .00145*fold*math.sin(193*y+42*abs(x))*max(0.,normal.z)
                if x>0:
                    v.co.z -= .0041*math.exp(-((x-.129)/.055)**2-((y-1.31)/.072)**2)*max(0.,normal.z)
        for group in seams.values():
            if len(group)>1:
                centre = sum((mesh.vertices[i].co for i in group),Vector()) / len(group)
                for i in group:
                    mesh.vertices[i].co = centre
        if name.endswith(('Grip','Rest')):
            fair_skin(mesh,finish,seams,faces,normals)
        mesh.update()
        if name=='PF RightGrip':
            fit_grip(mesh,doc,blob,prim)
            curl = flex_grip(mesh,finish)
            grip_attributes = attrs
        positions(doc,blob,prim,mesh,range(len(mesh.vertices)),keep_normals=True)
        for group in seams.values():
            if len(group)>1:
                assert np.all(coords[group] == coords[group[0]])
                if name=='PF RightGrip':
                    assert np.all(curl[group] == curl[group[0]])
    assert len(collection.objects)==6
    # Append only after releasing all NumPy views on the GLB.
    blob = blob + curl.tobytes()
    doc['bufferViews'].append(dict(buffer=0,byteOffset=len(blob)-curl.nbytes,byteLength=curl.nbytes,target=34962))
    doc['accessors'].append(dict(bufferView=len(doc['bufferViews'])-1,componentType=5126,count=len(curl),type='VEC3'))
    grip_attributes['_FLEX'] = len(doc['accessors'])-1
    doc['buffers'][0]['byteLength'] = len(blob)
    header = json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
    header += b' '*(-len(header)%4)
    result = struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(blob),len(header),b'JSON')+header+struct.pack('<I4s',len(blob),b'BIN\0')+blob
    path.write_bytes(result)
    return hashlib.sha256(result).hexdigest()


def leather(material, target, doc, view):
    # Repeatable two-scale pebble grain. Both maps use the existing upholstery UVs.
    N = 1024
    rng = np.random.default_rng(3315)
    h = np.zeros((N,N),dtype='f')
    for size,weight in [(128,.70),(256,.23),(512,.07)]:
        a = rng.normal(size=(size,size)).astype('f')
        p = np.arange(N)*size/N
        i = p.astype(int)
        f = p-i
        f = f*f*(3-2*f)
        for axis in (0,1):
            t = f[:,None] if axis==0 else f
            a = a.take(i,axis)*(1-t)+a.take((i+1)%size,axis)*t
        h += weight*a
    h = np.tanh(1.3*h)
    dx,dy = [np.roll(h,1,k)-np.roll(h,-1,k) for k in (1,0)]
    normal = np.stack([.142*dx,.142*dy,np.ones_like(h)],-1)
    normal = .5+.5*normal/np.linalg.norm(normal,axis=2,keepdims=True)
    orm = np.stack([np.ones_like(h),.56-.078*h,np.zeros_like(h)],-1)
    tree = material.node_tree
    bs = tree.nodes['Principled BSDF']
    for slot,values in [('Normal',normal),('Roughness',orm)]:
        im = bpy.data.images.new('R15 | leather '+slot,width=N,height=N,alpha=False)
        im.colorspace_settings.name='Non-Color'
        rgba = np.ones((N,N,4),'f')
        rgba[:,:,:3] = values
        im.pixels.foreach_set(rgba.ravel())
        im.update()
        im.pack()
        tex = tree.nodes.new('ShaderNodeTexImage')
        tex.image = im
        tex.location = (-720, -400 if slot=='Normal' else -720)
        channel = tree.nodes.new('ShaderNodeNormalMap' if slot=='Normal' else 'ShaderNodeSeparateColor')
        channel.location = (tex.location.x+350,tex.location.y)
        tree.links.new(tex.outputs['Color'],channel.inputs['Color'])
        tree.links.new(channel.outputs['Normal' if slot=='Normal' else 'Green'],bs.inputs[slot])
        doc['images'].append(dict(bufferView=view(bytes(im.packed_file.data)),mimeType='image/png',name=im.name))
        doc['textures'].append(dict(source=len(doc['images'])-1))
        index = len(doc['textures'])-1
        if slot=='Normal':
            target['normalTexture'] = dict(index=index)
        else:
            target['pbrMetallicRoughness'].update(roughnessFactor=1.,metallicRoughnessTexture=dict(index=index))


def shape_latch(doc,blob,node,mesh):
    # Use the existing rolled cross sections. Preserve the printed
    # face below the shoulder and the clearance between paired levers.
    order = {(v.co.x,v.co.z,-v.co.y):v.index for v in mesh.vertices}
    centre = (min(p[0] for p in order)+max(p[0] for p in order))*.5
    for v in mesh.vertices:
        x,y,z = v.co
        if 'paddle' in node['name']:
            t = min(1.,max(0.,(z-.583)/.01475))
            v.co.x -= (x-centre)*.135*t**3
            v.co.y += .00066*math.sin(math.pi*t)
        else:
            # Recess the backing shoe and roll the rubber lip below it.
            v.co.x += math.copysign(.00065 if 'shoe' in node['name'] else .00021,x)
            if 'lip' in node['name']:
                v.co.z -= .0004
    mesh.update()
    for prim in doc['meshes'][node['mesh']]['primitives']:
        coords = attribute(doc,blob,prim['attributes']['POSITION'],3)
        indices = [order[tuple(point)] for point in coords]
        positions(doc,blob,prim,mesh,indices)


def author_relief(doc,blob,view,folder):
    scene = bpy.context.scene
    assert not scene.get('r15_tailored')
    for node in doc['nodes']:
        name = node.get('name','')
        if name.startswith(('interior Canopy catch | paddle','R2 Latch shoe','R2 Latch lower lip')):
            shape_latch(doc,blob,node,scene.objects[name].data)
            continue
        if not name.startswith(('R2 Upholstery panel','R2 Quilted port pocket','R2 Starboard pocket leather',
                                'R2 Mirror bezel','R2 Flap handgrip','R2 Airbrake handle','R2 Port moulded sill return')):
            continue
        mesh = scene.objects[name].data
        p = doc['meshes'][node['mesh']]['primitives'][0]
        xyz = attribute(doc,blob,p['attributes']['POSITION'],3)
        if name=='R2 Mirror bezel':
            # The GLB flattens this mounting transform into the vertex positions.
            frame = scene.objects[name].matrix_world
            inverse = frame.inverted()
            for v in mesh.vertices:
                v.co.x *= 1.062
                v.co.z *= 1.044
            mesh.update()
            for i,(x,y,z) in enumerate(xyz):
                local = inverse @ Vector((x,-z,y))
                local.x *= 1.062
                local.z *= 1.044
                point = frame @ local
                xyz[i] = point.x,point.z,-point.y
            doc['accessors'][p['attributes']['POSITION']].update(min=xyz.min(0).tolist(),max=xyz.max(0).tolist())
            del xyz
            continue
        # The exporter duplicates vertices along UV seams and caps.
        def key(x,y,z):
            return tuple(round(1e6*float(c)) for c in (x,y,z))
        lookup = {key(v.co.x,v.co.z,-v.co.y):v.index for v in mesh.vertices}
        order = [lookup[key(*point)] for point in xyz]
        for v in mesh.vertices:
            x,y,z = v.co
            if 'Upholstery' in name:
                # The five longitudinal lines span a single stitched panel.
                # Keep shared borders coincident and sink the load-bearing zones.
                crown = (0.,.52,1.,.52,0.)[v.index%5]
                load = math.exp(-((abs(x)-.113)/.071)**2-((y-1.41)/.24)**2)
                crease = math.cos(143*y+31*abs(x))*math.exp(-((y-1.36)/.19)**2)
                v.co.z += crown*(.0042-.0091*load+.0021*crease)*math.exp(-((y-1.31)/.46)**4)
            elif 'pocket' in name:
                port = x>0
                # Follow the diagonal tucks and ease the foam into the upper piping.
                t = min(1.,max(0.,(z-(.350 if port else .354))/(.078 if port else .063)))
                phase = (y-(1.034 if port else 1.145)-.046*t)/(.062 if port else .060)
                # Pin the two rows next to each stitched edge so the loft
                # cannot obscure the separate piping or the trim thread.
                profile = (0.,0.,.72,1.,0.,0.,0.)[v.index%7]
                loft = profile*math.sin(math.pi*phase)**2
                v.co.x += (-1 if port else 1)*.0044*loft
            elif 'sill' in name:
                # Round off the inside shoulder without moving the rail slot.
                if v.index%10 in (1,2):
                    v.co.x += .00055
                    v.co.z -= .00028
            elif 'Flap' in name:
                v.co.z = .479+(z-.479)*(1+.12*math.exp(-((x-.222)/.014)**2))
            else:
                v.co.x += .00068*math.sin(278*(z-.37))*math.sin(math.pi*min(1.,max(0.,(z-.368)/.076)))
        mesh.update()
        positions(doc,blob,p,mesh,order)
        del xyz
    targets = {m['name']:m for m in doc['materials']}
    for label,rough in [('Graphite leather',.56),('Port | rail moulding',.329),
                        ('Starboard | satin composite',.35),('Inner sill satin charcoal',.46),
                        ('Flap | moulded grip',.28),('Airbrake | deep blue',.33)]:
        name = 'R2 | '+label
        mat = bpy.data.materials[name]
        bs = mat.node_tree.nodes['Principled BSDF']
        target = targets[name]
        bs.inputs['Roughness'].default_value = rough
        target['pbrMetallicRoughness']['roughnessFactor'] = rough
        if label=='Graphite leather':
            color = (.024,.037,.057,1.)
            bs.inputs['Base Color'].default_value = color
            target['pbrMetallicRoughness']['baseColorFactor'] = color
            leather(mat,target,doc,view)
    scene['r15_tailored'] = True
    scene['pilot_glb_sha256'] = pilot_fit(Path(folder)/'AS33-Me-pilot-fit.glb')
