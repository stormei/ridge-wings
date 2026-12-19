"""D-KLME simulator finish. Apply to Revision 15 after authoring the carbon maps."""
import bpy


def finish_cabin(gltf):
    materials = {m['name']: m for m in gltf['materials']}

    def surface(label):
        name = 'R2 | ' + label
        tree = bpy.data.materials[name].node_tree
        inputs = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs
        return tree, inputs, materials[name]

    # Match the resin over the weave, keeping the grain and its UVs independent.
    _, bs, panel = surface('Panel carbon | clear resin')
    bs['Coat Weight'].default_value = .64
    bs['Coat Roughness'].default_value = .185
    panel['extensions']['KHR_materials_clearcoat'].update(
        clearcoatFactor=bs['Coat Weight'].default_value,
        clearcoatRoughnessFactor=bs['Coat Roughness'].default_value)

    for label, roughness, metal in [('Panel | powdercoat', .58, 0),
                                   ('LX9070 | painted surround', .52, 0),
                                   ('Switchgear | turned nickel', .206, .90),
                                   ('Canopy handle | graphite rolled rim', .245, 0),
                                   ('Canopy handle | white enamel', .295, 0),
                                   ('Canopy handle | red enamel', .29, 0),
                                   ('Canopy lining', .69, 0),
                                   ('Lining underside', .63, 0),
                                   ('Soft touch', .57, 0),
                                   ('Panel | knurled phenolic', .44, 0),
                                   ('Stick | switch elastomer', .67, 0),
                                   ('Panel | black turned alloy', .36, .53)]:
        _, bs, target = surface(label)
        bs['Roughness'].default_value = roughness
        bs['Metallic'].default_value = metal
        target['pbrMetallicRoughness'].update(roughnessFactor=bs['Roughness'].default_value,
                                              metallicFactor=bs['Metallic'].default_value)

    # Pale facing under the canopy rim catches ground light. Keep the
    # adjacent seal dark so the frame has a distinct contact line.
    for label, rgba in [('Lining underside', (.205,.19,.161,1.)),
                        ('Canopy lining', (.166,.16,.147,1.)),
                        ('Canopy handle | graphite rolled rim', (.005,.006,.007,1.))]:
        _, bs, target = surface(label)
        bs['Base Color'].default_value = rgba
        target['pbrMetallicRoughness']['baseColorFactor'] = rgba

    # Thin transparent return strips are a distinct material from the formed
    # sheet. Carry nominal optical path lengths into the flight shader.
    for name,thickness,ior,rough in [('Me | polished acrylic edge',.003,1.49,.043),
                                     ('Me | polycarbonate guide',.005,1.58,.069)]:
        mat = bpy.data.materials[name]
        inputs = mat.node_tree.nodes['Principled BSDF'].inputs
        inputs['Transmission Weight'].default_value = .97
        inputs['Metallic'].default_value = 0
        inputs['Roughness'].default_value = rough
        inputs['IOR'].default_value = ior
        mat['path_metres'] = thickness
        materials[name].setdefault('extras',{}).update(pathMetres=thickness,ior=ior)
        materials[name]['pbrMetallicRoughness'].update(metallicFactor=0,roughnessFactor=rough)
    for name,rough in [('Me | stainless fixings',.175),('11 | Satin nickel',.235)]:
        bpy.data.materials[name].node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=rough
        materials[name]['pbrMetallicRoughness']['roughnessFactor']=rough

    # Scale the hide maps, retaining their spatial variation. The metalness
    # channel in these packed ORM images is unused on dielectric substrates.
    for label, factor in [('Seat | tailored leather', .94), ('Stick | black hide', .88),
                          ('Tub | moulded slate', 1.)]:
        tree, bs, target = surface(label)
        pbr = target['pbrMetallicRoughness']
        metal = bs['Metallic']
        for link in list(metal.links):
            tree.links.remove(link)
        metal.default_value = 0
        pbr['metallicFactor'] = metal.default_value
        if factor < 1:
            rough = bs['Roughness']
            multiply = tree.nodes.new('ShaderNodeMath')
            multiply.operation = 'MULTIPLY'
            multiply.label = 'Hide polish'
            multiply.location = (rough.node.location.x - 195, rough.node.location.y - 410)
            multiply.inputs[1].default_value = factor
            tree.links.new(rough.links[0].from_socket, multiply.inputs[0])
            tree.links.new(multiply.outputs[0], rough)
            pbr['roughnessFactor'] = multiply.inputs[1].default_value

    # Slate receives a separate two-bounce bake. Keep the seams from its
    # authored AO, reducing broad darkening in areas hidden from the sky.
    tree, bs, liner = surface('Tub | moulded slate')
    base = bs['Base Color']
    ao = base.links[0].from_node
    assert ao.type == 'MIX_RGB' and ao.blend_type == 'MULTIPLY'
    ao.inputs[0].default_value = .56
    liner['occlusionTexture']['strength'] = ao.inputs[0].default_value
    tint = tree.nodes.new('ShaderNodeMixRGB')
    tint.label = 'Slate under canopy'
    tint.blend_type = 'MULTIPLY'
    tint.location = (ao.location.x, ao.location.y + 200)
    tint.inputs[0].default_value = 1.
    tint.inputs[2].default_value = (1., .96, .70, 1.)
    tree.links.new(ao.outputs[0], tint.inputs[1])
    tree.links.new(tint.outputs[0], base)
    liner['pbrMetallicRoughness']['baseColorFactor'] = list(tint.inputs[2].default_value)
    _, bs, carpet = surface('Carpet')
    bs['Base Color'].default_value = (.009, .012, .016, 1.)
    carpet['pbrMetallicRoughness']['baseColorFactor'] = list(bs['Base Color'].default_value)
    bpy.context.scene['as33me_cabin_finish'] = 'R15 daylight'


def tune_cabin_response(gltf):
    """Apply the final roughness after relief and leather nodes have been built."""
    materials = {m['name']: m for m in gltf['materials']}

    def surface(label):
        mat = bpy.data.materials['R2 | ' + label]
        bs = mat.node_tree.nodes['Principled BSDF']
        return bs.inputs, materials[mat.name]

    # Keep the blue-channel resin modulation centred on the GLB's scalar
    # roughness. The linked Multiply Add overrides the socket in Blender.
    bs, panel = surface('Panel carbon | clear resin')
    coat = bs['Coat Roughness']
    resin = coat.links[0].from_node
    assert resin.operation == 'MULTIPLY_ADD'
    coat.default_value = .208
    resin.inputs[1].default_value = .164
    resin.inputs[2].default_value = coat.default_value - .5 * resin.inputs[1].default_value
    panel['extensions']['KHR_materials_clearcoat']['clearcoatRoughnessFactor'] = coat.default_value
    panel.setdefault('extras', {})['resinVariation'] = resin.inputs[1].default_value

    # Polished grip, matte cushion and textured controls retain their
    # original albedo, normals, UVs and local wear patterns.
    for label, value in [('Stick | black hide', .79), ('Seat | tailored leather', .97),
                         ('Panel | powdercoat', .625), ('LX9070 | painted surround', .485),
                         ('Soft touch', .635), ('Panel | knurled phenolic', .395),
                         ('Switchgear | ribbed polymer', .415), ('Stick | switch elastomer', .715)]:
        bs, target = surface(label)
        roughness = bs['Roughness']
        if roughness.is_linked:
            scale = roughness.links[0].from_node
            assert scale.label == 'Hide polish' and scale.operation == 'MULTIPLY', label
            roughness = scale.inputs[1]
        roughness.default_value = value
        target['pbrMetallicRoughness']['roughnessFactor'] = roughness.default_value
