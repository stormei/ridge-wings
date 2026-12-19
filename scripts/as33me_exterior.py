"""Revision 15 exterior. Work on the simulator master in Blender, in metres."""
from pathlib import Path
import math
import copy

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from as33me_cabin_relief import attribute


def exterior_pilot(scene, output):
    # The original seated MakeHuman fitting includes a head and torso. Keep
    # its reduced exterior silhouette separate from the animated close-up rig.
    source = Path(__file__).resolve().parents[1]/'aircraft/as33-me/AS33-Me-fixed-pilot.glb'
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.import_scene.gltf(filepath=str(source))
    parts = list(bpy.context.selected_objects)
    crew = bpy.data.collections.new('Me | Exterior pilot')
    scene.collection.children.link(crew)
    for part in parts:
        assert part.type == 'MESH'
        # Lower the crown clear of the canopy, retaining the foot position.
        for v in part.data.vertices:
            v.co.z -= .042 * min(1., max(0., (v.co.z-.49)/.36))
        bpy.context.view_layer.objects.active = part
        mod = part.modifiers.new('Exterior detail', 'DECIMATE')
        mod.ratio = .23 if len(part.data.polygons)>2000 else .55
        bpy.ops.object.modifier_apply(modifier=mod.name)
    def finish(name, color, roughness):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bs = m.node_tree.nodes['Principled BSDF']
        bs.inputs['Base Color'].default_value = (*color,1)
        bs.inputs['Roughness'].default_value = roughness
        return m
    lens = finish('Pilot | smoke lenses', (.012,.023,.035), .14)
    band = finish('Pilot | charcoal frames', (.029,.032,.039), .38)
    web = finish('Pilot | shoulder straps', (.065,.078,.109), .84)
    def piece(mat, center, size, angle=0):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, location=center)
        o = bpy.context.object
        o.scale = size
        o.rotation_euler.z = angle
        for f in o.data.polygons:
            f.use_smooth = True
        o.data.materials.append(mat)
        parts.append(o)
    shirt = next(o for o in parts if 'Tee and jeans' in o.name)
    cloth = BVHTree.FromPolygons([v.co for v in shirt.data.vertices],
                                 [f.vertices[:] for f in shirt.data.polygons])
    for side in (-1,1):
        piece(lens,(side*.035,1.55,.837),(.033,.009,.022),side*.31)
        piece(band,(side*.067,1.587,.843),(.004,.041,.004),-side*.14)
        # Fit each edge of the webbing to the actual shirt. Wrap the
        # top back across the shoulder towards the head restraint.
        points,faces = [],[]
        for z in np.linspace(.526,.725,25):
            x = side*(.023+.079*min(1,(z-.526)/.135))
            for dx in (-.022,0,.022):
                hit = cloth.ray_cast((x+dx,1.29,z),(0,1,0))[0]
                # Cross the lap above the trouser folds. Rays at knee
                # height would hit the leg or the back of the shirt.
                chest = hit.y if hit else 1.43
                y = np.interp(z,[.526,.59,.618,.643],[1.348,1.363,1.38,chest])
                points.append((x+dx,y-.008,z+.004))
        for y,z in [(1.54,.748),(1.59,.753),(1.68,.732),(1.79,.681)]:
            points.extend((x+dx,y,z) for dx in (-.022,0,.022))
        for i in range(0,len(points)-3,3):
            for j in (i,i+1):
                faces.append((j,j+1,j+4,j+3))
        strap = bpy.data.meshes.new('Shoulder harness')
        strap.from_pydata(points,[],faces)
        for face in strap.polygons:
            face.use_smooth = True
        obj = bpy.data.objects.new('Shoulder harness',strap)
        scene.collection.objects.link(obj)
        obj.data.materials.append(web)
        parts.append(obj)
    piece(band,(0,1.34,.53),(.046,.016,.029))
    piece(band,(0,1.544,.845),(.019,.003,.003))
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        crew.objects.link(o)
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    pilot = bpy.context.object
    pilot.name = 'Me | Exterior pilot'
    bpy.ops.export_scene.gltf(filepath=str((output/'AS33-Me-exterior-pilot.glb').resolve()),
        use_selection=True, export_format='GLB', export_animations=False, export_cameras=False)
    pilot.select_set(False)



def image(name, rgb, color=False):
    h,w,_ = rgb.shape
    im = bpy.data.images.new(name, width=w, height=h, alpha=False)
    im.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
    rgba = np.ones((h,w,4),dtype='f')
    rgba[:,:,:3] = rgb
    im.pixels.foreach_set(rgba.ravel())
    im.update()
    im.pack()
    return im


def polish():
    # Periodic 160 mm mould tile. Low-frequency form error and short,
    # much finer polishing strokes have independent directions.
    a = np.arange(1024, dtype='f')*(2*np.pi/1024)
    x,y = np.meshgrid(a,a)
    warp = np.sin(x+2*y)+.7*np.cos(3*x-y)
    swirl = np.sin(158*x+33*y+9*warp)*np.maximum(0,np.sin(3*x-4*y))**6
    # Crossing finishing passes interrupt the longer mould ripples.
    # They change the reflected lobe only, never the diffuse colour.
    cross = np.sin(51*x-112*y+6*warp)*np.maximum(0,np.cos(2*x+5*y))**8
    relief = .42*warp+.032*np.sin(17*y-9*x+warp)+.0031*swirl+.0025*cross
    dy,dx = [np.roll(relief,-1,i)-np.roll(relief,1,i) for i in (0,1)]
    normal = image('Me | lacquer 1024',np.stack([.5-dx,.5-dy,1.-dx*dx-dy*dy],axis=2))
    # glTF stores clear-coat roughness in green. Average 2x2 texels to
    # keep hairline changes stable on the smaller scalar map.
    gloss = .82+.046*warp+.063*np.sin(4*y-x+warp)+.078*(swirl**2+cross**2)
    gloss = np.clip(gloss.reshape(512,2,512,2).mean(axis=(1,3)),.66,1)
    white = np.ones_like(gloss)
    return normal,image('Me | polish roughness',np.stack([white,gloss,white],axis=2))


def flecks():
    # Sparse, millimetre sized impacts on a two metre strip. White outside
    # the leading edge, including the entire border for bilinear filtering.
    rgb = np.ones((128,2048,3),dtype='f')
    rng = np.random.default_rng(33)
    for i in range(34):
        x,y = rng.integers(8,2040),int(np.clip(rng.normal(56,9),12,115))
        yy,xx = np.mgrid[-5:6,-5:6]
        spot = np.exp(-((xx+.32*yy)**2+yy**2*rng.uniform(.14,1.1))*rng.uniform(.65,2.6))
        rgb[y-5:y+6,x-5:x+6] -= spot[:,:,None]*np.array([.46,.51,.56])*rng.uniform(.36,1)
    return image('Me | leading edge residue',rgb,True)


def contacts(scene):
    # Only permanent joint lips cast a contact term. Moving doors, lids
    # and the canopy must never leave a baked silhouette on adjacent skin.
    pts,faces = [],[]
    for obj in scene.objects:
        if obj.type!='MESH' or not any(s in obj.name.lower() for s in (
            'wing root tape','lid outline','hinge • seal','stabilizer saddle',
            'outer rebate','canopy seal','canopy mating ledge')):
            continue
        offset = len(pts)
        pts.extend(obj.matrix_world@v.co for v in obj.data.vertices)
        faces.extend([offset+i for i in f.vertices] for f in obj.data.polygons)
    return BVHTree.FromPolygons(pts,faces)


def author_exterior(scene, doc, body, view, output):
    scene.frame_set(1)
    tree = contacts(scene)
    lacquer,polish_roughness = polish()
    residue = flecks()
    def embed(im):
        doc['images'].append(dict(name=im.name,mimeType='image/png',bufferView=view(bytes(im.packed_file.data))))
        doc['textures'].append(dict(source=len(doc['images'])-1))
        return len(doc['textures'])-1
    normal = embed(lacquer)
    polish_map = embed(polish_roughness)
    marks = embed(residue)
    surfaces = {}
    for i,record in enumerate(doc['materials']):
        name = record['name']
        if name=='Me | optical acrylic | formed':
            # Clear, neutral sheet. Retain the master IOR and the physical
            # thickness used by the two-interface composite in flight.
            bs = next(n for n in bpy.data.materials[name].node_tree.nodes if n.type=='BSDF_PRINCIPLED')
            pbr = record['pbrMetallicRoughness']
            bs.inputs['Base Color'].default_value = pbr['baseColorFactor'] = [.991,.995,.996,1]
            bs.inputs['Roughness'].default_value = pbr['roughnessFactor'] = .028
            continue
        if name.endswith(' | gloss'):
            role = 'panel' if 'baked finish' in name else 'shell'
        elif name.startswith(('AS 33 ivory sealing tape','Me skin | tape margin','Me skin | edge of tape')):
            role = 'tape'
        elif name.startswith('Aircraft tyre'):
            role = 'tyre'
        elif name.startswith(('Me skin | flexible seals','AS33 interior | compressible canopy seal','Bay door | shaded rebate','Me skin | airbrake')):
            role = 'joint'
        else:
            continue
        surfaces[i] = role
        mat = bpy.data.materials[name]
        bs = next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        pbr = record['pbrMetallicRoughness']
        mat['exteriorFinish'] = role
        record.setdefault('extras',{})['exteriorFinish'] = role
        if role in ('shell','panel'):
            coat = record['extensions']['KHR_materials_clearcoat']
            bs.inputs['Coat Weight'].default_value = coat['clearcoatFactor'] = .82
            bs.inputs['Coat Roughness'].default_value = coat['clearcoatRoughnessFactor'] = .076 if role=='panel' else .064
            if role=='panel':
                # Keep the existing packed occlusion and roughness variation.
                pbr['roughnessFactor'] = .82
                rough = bs.inputs['Roughness']
                if rough.is_linked:
                    gain = mat.node_tree.nodes.new('ShaderNodeMath')
                    gain.operation = 'MULTIPLY'
                    gain.inputs[1].default_value = .82
                    mat.node_tree.links.new(rough.links[0].from_socket,gain.inputs[0])
                    mat.node_tree.links.new(gain.outputs[0],rough)
                pbr['baseColorFactor'] = [.901,.895,.879,1]
                bs.inputs['Base Color'].default_value = pbr['baseColorFactor']
                coat['clearcoatNormalTexture'] = dict(index=normal,scale=.18,texCoord=1)
                coat['clearcoatRoughnessTexture'] = dict(index=polish_map,texCoord=1)
                nt = mat.node_tree
                nm = nt.nodes.new('ShaderNodeNormalMap')
                nm.inputs['Strength'].default_value = .18
                tex = nt.nodes.new('ShaderNodeTexImage')
                tex.image = lacquer
                uv = nt.nodes.new('ShaderNodeUVMap')
                uv.uv_map = next(o.data.uv_layers[1].name for o in scene.objects if 'Inner panel • AS 33' in o.name)
                nm.uv_map = uv.uv_map
                nt.links.new(uv.outputs['UV'],tex.inputs['Vector'])
                nt.links.new(tex.outputs['Color'],nm.inputs['Color'])
                nt.links.new(nm.outputs['Normal'],bs.inputs['Coat Normal'])
                film = nt.nodes.new('ShaderNodeTexImage')
                film.image = polish_roughness
                channels = nt.nodes.new('ShaderNodeSeparateColor')
                multiply = nt.nodes.new('ShaderNodeMath')
                multiply.operation = 'MULTIPLY'
                multiply.inputs[1].default_value = coat['clearcoatRoughnessFactor']
                nt.links.new(uv.outputs['UV'],film.inputs['Vector'])
                nt.links.new(film.outputs['Color'],channels.inputs['Color'])
                nt.links.new(channels.outputs['Green'],multiply.inputs[0])
                nt.links.new(multiply.outputs[0],bs.inputs['Coat Roughness'])
            else:
                bs.inputs['Roughness'].default_value = pbr['roughnessFactor'] = .184
        elif role=='tape':
            bs.inputs['Roughness'].default_value = pbr['roughnessFactor'] = .37
    # Store a separate material variant only on the two pairs of leading
    # edges. Flight selects its optional colour map before GPU upload.
    variants = {}
    for node in doc['nodes']:
        if 'mesh' not in node:
            continue
        obj = scene.objects.get(node['name'])
        if not obj or obj.type!='MESH':
            continue
        mesh = obj.data
        primitives = doc['meshes'][node['mesh']]['primitives']
        if not any(p['material'] in surfaces for p in primitives):
            continue
        lookup = KDTree(len(mesh.vertices))
        data = mesh.color_attributes.new(name='Me contact',type='FLOAT_COLOR',domain='POINT')
        wear = mesh.attributes.new('Me handling','FLOAT','POINT')
        data = mesh.color_attributes['Me contact']
        for v in mesh.vertices:
            lookup.insert(v.co,v.index)
            world = obj.matrix_world@v.co
            # A tight contact at the lip, with a soft shoulder into the
            # adjacent skin. Keep the bright upper face of the tape clear.
            dist = tree.find_nearest(world,.064)[3]
            occlusion = 1.
            if dist is not None:
                lip = max(0,1-dist/.014)**2
                shoulder = (1-dist/.064)**2
                occlusion -= (.21*lip+.15*shoulder)*(.42 if 'tape' in obj.name.lower() else 1.)
            data.data[v.index].color = (occlusion,occlusion,occlusion,1)
            wear.data[v.index].value = (.55+.45*math.sin(71*world.z+23*world.x))*max(0,1-abs(world.y-1.58)/.28)
        lookup.balance()
        edge = 'panel • AS 33' in obj.name
        if edge:
            # Project along the airfoil at each span station in local metres.
            leading = {}
            for v in mesh.vertices:
                k = round(v.co.x,3)
                if k not in leading or v.co.y<leading[k].y:
                    leading[k] = v.co.copy()
            def coord(v):
                nose = leading[round(v.co.x,3)]
                distance = math.hypot(v.co.z-nose.z,v.co.y-nose.y)
                return (v.co.x*.5, .5+min(.48,distance*8))
            coords = [coord(v) for v in mesh.vertices]
            layer = mesh.uv_layers.new(name='Me leading edge')
            for loop in mesh.loops:
                u,v = coords[loop.vertex_index]
                layer.data[loop.index].uv = (u,1-v)
            data,wear = mesh.color_attributes['Me contact'],mesh.attributes['Me handling']
        for p in primitives:
            index = p['material']
            if index not in surfaces:
                continue
            role = surfaces[index]
            # Wing binding can split one primitive into two index ranges.
            # Keep the original accessors but attach each finish independently.
            attrs = p['attributes'] = p['attributes'].copy()
            xyz = attribute(doc,body,attrs['POSITION'],3).copy()
            mapping = [lookup.find(Vector((x,-z,y))) for x,y,z in xyz]
            assert max(m[2] for m in mapping)<.0001, obj.name
            ids = [m[1] for m in mapping]
            def store(name,values,kind,byte=False):
                array = np.array(values,dtype='f')
                if byte:
                    array = np.rint(array*255).astype('u1')
                acc = dict(bufferView=view(array.tobytes()),count=len(ids),type=kind,componentType=5121 if byte else 5126)
                if byte:
                    acc['normalized'] = True
                doc['accessors'].append(acc)
                attrs[name] = len(doc['accessors'])-1
            assert 'COLOR_0' not in attrs
            store('COLOR_0',[data.data[j].color[:3] for j in ids],'VEC3')
            if role=='tyre' or 'Canopy surround' in obj.name or 'rail heel' in obj.name:
                if role=='tyre':
                    for v in mesh.vertices:
                        wear.data[v.index].value = .5+.35*math.sin(v.co.x*73+v.co.y*31)+.15*math.cos(v.co.z*185)
                store('_WEAR',[wear.data[j].value for j in ids],'SCALAR',True)
            if edge and role=='panel':
                assert 'TEXCOORD_2' not in attrs
                store('TEXCOORD_2',[coords[j] for j in ids],'VEC2')
                if index not in variants:
                    variant = copy.deepcopy(doc['materials'][index])
                    variant['name'] += ' | leading edge'
                    variant['pbrMetallicRoughness']['baseColorTexture'] = dict(index=marks,texCoord=2)
                    variants[index] = len(doc['materials'])
                    doc['materials'].append(variant)
                p['material'] = variants[index]
    residue.use_fake_user = True
    exterior_pilot(scene,output)
